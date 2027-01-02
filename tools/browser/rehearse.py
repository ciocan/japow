#!/usr/bin/env python3
"""Exercise a snapshot of Japow. Run from a development checkout with local dependencies."""
import base64
import contextlib
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit
from urllib.request import build_opener, ProxyHandler

kit = Path(__file__).resolve().parent
original_rider = "6ca4f45"
repo = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
if not (repo / "game/ride.blood").is_file() or not (repo / "node_modules").is_dir():
    sys.exit("Pass a Japow checkout with dependencies installed.")
if not (repo / "tools/browser/smoke.mjs").is_file() and not (kit / "smoke.mjs").is_file():
    sys.exit("No local browser runner.")


def in_use(port):
    for addr in ("127.0.0.1", "::1"):
        try:
            with socket.create_connection((addr, port), timeout=.5):
                return True
        except OSError:
            pass
    return False


if __name__ == "__main__":
    for port in (4173, 9410, 9411, 4217):
        if in_use(port):
            sys.exit(f"Port {port} is already in use. No services were changed.")

out = Path(tempfile.mkdtemp(prefix="japow-rehearsal-")).resolve()
root = out / "snapshot"
root.mkdir()
print("Private report in", out, flush=True)
env = os.environ.copy()
for key in list(env):
    if key.startswith(("CF_", "CLOUDFLARE_", "D1_", "VITE_", "LIVE_", "WRANGLER_")):
        del env[key]
env.pop("JAPOW_WASM", None)
env.update(CLOUDFLARE_SEND_METRICS="false", BLOOD_NO_VERDICT_CACHE="1", LIVE_ORIGINS="http://localhost:4173")
env["CARGO_TARGET_DIR"] = str(out / "cargo")
report = {"checks": {}, "notes": [], "physicalPhone": "Unverified"}
http = build_opener(ProxyHandler({}))


def git(*args):
    return subprocess.check_output(["git", "-C", repo, *args])


def fingerprint(paths):
    h = hashlib.sha256()
    for path in sorted(paths):
        h.update(str(path.relative_to(root)).encode() + b"\0")
        h.update(hashlib.sha256(path.read_bytes()).digest())
    return h.hexdigest()


def record(name, state, reason=""):
    if name in report["checks"]:
        raise ValueError(f"Duplicate check: {name}")
    report["checks"][name] = {"state": state, "detail": reason}
    (out / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(state, name, reason, flush=True)
    return state == "passed"


def job(name, *args, cwd=root, history=False):
    settings = env.copy()
    # Only the comparison tools read the committed players with git
    # archive. Their working files must still come from the snapshot.
    if history:
        settings.update(GIT_DIR=git("rev-parse", "--absolute-git-dir").decode().strip(),
                        GIT_WORK_TREE=str(root), GIT_OPTIONAL_LOCKS="0")
    start = time.monotonic()
    with (out / (name + ".log")).open("xb") as stream:
        try:
            status = subprocess.run(args, cwd=cwd, env=settings, stdout=stream, stderr=subprocess.STDOUT).returncode
        except FileNotFoundError:
            return record(name, "blocked", "Missing " + str(args[0]))
    report.setdefault("seconds", {})[name] = round(time.monotonic() - start, 3)
    return record(name, "failed" if status else "passed", str(name) + ".log")


def local_check(url):
    try:
        with http.open(url, timeout=5) as response:
            return response.status == 200
    except OSError:
        return False


@contextlib.contextmanager
def service(name, argv, address):
    # Another checkout can start a server while the rides or GPU checks run.
    port = urlsplit(address).port if isinstance(address, str) else address
    if in_use(port):
        yield record(name, "blocked", f"Port {port} is already in use")
        return
    with (out / (name + ".log")).open("xb") as log:
        proc = subprocess.Popen(argv, cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            ready = False
            until = time.monotonic() + 120
            while proc.poll() is None and time.monotonic() < until:
                if isinstance(address, str):
                    ready = local_check(address)
                else:
                    try:
                        with socket.create_connection(("127.0.0.1", address), timeout=.5):
                            ready = True
                    except OSError:
                        pass
                if ready:
                    break
                time.sleep(.25)
            yield record(name, "passed" if ready and proc.poll() is None else "failed", name + ".log")
        finally:
            # Only the group created above can be stopped by this invocation.
            if proc.poll() is None:
                os.killpg(proc.pid, signal.SIGTERM)
                try:
                    proc.wait(12)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()


def browser(name, *tasks):
    job(name, "node", "tools/browser/smoke.mjs", *tasks)
    data = (out / (name + ".log")).read_text(errors="replace").splitlines()
    for line in data:
        if line.startswith("Evidence in tools/shots/smoke-"):
            folder = root / line.removeprefix("Evidence in ")
            path = folder / "results.json"
            if path.exists():
                details = json.loads(path.read_text())
                for task in tasks:
                    ok = details.get("checks", {}).get(task, {}).get("passed") is True
                    record(name + "/" + task, "passed" if ok else "failed", str(path.relative_to(out)))
                return folder
    record(name + "/evidence", "failed", "No browser summary")


def snapshot():
    report["revision"] = git("rev-parse", "HEAD").decode().strip()
    base = os.environ.get("JAPOW_BASE", "HEAD")
    report["baseline"] = git("rev-parse", "--verify", "--end-of-options", base + "^{commit}").decode().strip()
    previous = os.environ.get("JAPOW_PREVIOUS")
    if previous:
        commit = git("rev-parse", "--verify", "--end-of-options", previous + "^{commit}").decode().strip()
        report["previous"] = commit
        (out / "previous.wasm").write_bytes(git("show", commit + ":src/engine/japow.wasm"))
    (out / "original.wasm").write_bytes(git("show", report["baseline"] + ":src/engine/japow.wasm"))
    (out / "original-resort.wasm").write_bytes(git("show", report["baseline"] + ":src/engine/resort.wasm"))
    files = []
    for raw in git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split(b"\0"):
        if not raw:
            continue
        path = Path(os.fsdecode(raw))
        source = repo / path
        if not source.is_file() or source.is_symlink() or path.name.startswith((".env", ".dev.vars")):
            continue
        target = root / path
        target.parent.mkdir(exist_ok=True, parents=True)
        shutil.copy2(source, target)
        files.append(target)
    runner = root / "tools/browser/smoke.mjs"
    if not runner.is_file():
        shutil.copy2(kit / runner.name, runner)
        files.append(runner)
    report["snapshot"] = fingerprint(files)
    # Copy dependencies so Vite can never rewrite another checkout's cache.
    shutil.copytree(repo / "node_modules", root / "node_modules", symlinks=True,
                    ignore=shutil.ignore_patterns(".vite", ".cache", ".vite-temp"))
    return files


def open_store(db):
    # The local server has stopped. If SQLite removed the write log on close,
    # read the finished file without asking it to create new files on disk.
    # A log that is still there can hold the latest scores.
    uri = db.as_uri() + "?mode=ro"
    if not db.with_name(db.name + "-wal").exists():
        uri += "&immutable=1"
    return contextlib.closing(sqlite3.connect(uri, uri=True))


def archive(name, service, production=False):
    base = root / ".cloudflare/state/v3"
    source = (root / "src/engine/japow.wasm").read_bytes()
    same = any(p.stat().st_size == len(source) and p.read_bytes() == source
               for p in (base / "r2").rglob("*") if p.is_file())
    log = (out / (service + ".log")).read_text(errors="replace")
    record(name, "passed" if same and "the module was not kept" not in log else "failed",
           "Local R2 module byte comparison")
    # Use the packed synthetic moves, including those that missed
    # the leaderboard. Only the aggregate results leave this check.
    build = hashlib.sha256(source).hexdigest()[:12]
    files = {p.name: p for p in (base / "r2").rglob("*") if p.is_file() and not p.is_symlink()}
    objects = {}
    for db in (base / "r2").rglob("*.sqlite"):
        with open_store(db) as con:
            if con.execute("SELECT 1 FROM sqlite_master WHERE name='_mf_objects'").fetchall():
                for key, blob, size in con.execute(
                    "SELECT key, blob_id, size FROM _mf_objects WHERE key LIKE 'runs/%'"
                ):
                    if blob in files and files[blob].stat().st_size == size:
                        objects[key] = files[blob]
    runs = []
    for db in (base / "d1").rglob("*.sqlite"):
        with open_store(db) as con:
            if not con.execute("SELECT 1 FROM sqlite_master WHERE name='runs'").fetchall():
                continue
            for key, seed, shown, secs, score, metres, how, fox, day in con.execute(
                "SELECT 'runs/' || build || '/' || id, seed, shown, secs, score, metres, how, fox, day FROM runs"
            ):
                if key not in objects or not key.startswith("runs/" + build + "/"):
                    return record(service + "-scores", "failed", "Recording missing or wrong build")
                moves = objects.pop(key).read_bytes()
                runs.append(dict(packed=base64.b64encode(moves).decode(), seed=seed, shown=shown,
                                 seconds=secs, score=score, metres=metres, how=how, foxDay=day if fox else None))
    if not runs or objects:
        return record(service + "-scores", "failed", "R2 and D1 must hold the same nonempty set")
    result = subprocess.run(["bun", "tools/browser/judge.ts"], cwd=root, env=env,
                            input=json.dumps(runs).encode(), capture_output=True)
    if result.returncode:
        return record(service + "-scores", "failed", "Local judge could not confirm all the recordings")
    counts = json.loads(result.stdout)
    ok = counts["accepted"] > 0 and counts["corrected"] == int(production)
    record(service + "-scores", "passed" if ok else "failed", json.dumps(counts))


def equipment(model):
    # The boot and sleeve were cut for the same rider as the 54 reference turns.
    # Take their materials from that mesh even when comparing two later builds.
    rider = out / "kit.wasm"
    report["equipmentBase"] = original_rider
    try:
        rider.write_bytes(git("show", original_rider + ":src/engine/japow.wasm"))
    except subprocess.CalledProcessError:
        return record("model", "blocked", "Need the original rider at " + original_rider)
    return job("model", "bun", "tools/model/convert.ts", Path(model).resolve(),
               root / "tools/shots/kit", rider)


def execute():
    files = snapshot()
    if not job("wasm", "bun", "run", "wasm"):
        record("game", "blocked", "The build failed. Do not test stale Wasm.")
        return
    job("parity", "bun", "tools/parity.ts", out / "original.wasm", "src/engine/japow.wasm")
    if "previous" in report:
        job("current", "bun", "tools/parity.ts", out / "previous.wasm", "src/engine/japow.wasm", "--current")
    job("format", "bun", "fmt")
    record("reproducible", "passed" if fingerprint(files) == report["snapshot"] else "failed",
           "Check generated files and formatting against the submitted snapshot.")
    job("verify", "bun", "run", "verify")
    (root / "tools/shots").mkdir(parents=True, exist_ok=True)
    shutil.copy2(kit / "turns.ts", root / "tools/shots/turns.ts")
    job("turns", "bun", "tools/shots/turns.ts", out / "original.wasm")
    if report["baseline"].startswith(original_rider) and report["checks"]["turns"]["state"] == "passed":
        baseline_ok = (kit / "reference.csv").read_text() == (root / "tools/shots/turn-reference.csv").read_text()
        record("turn-reference", "passed" if baseline_ok else "failed", "Comparison with the 54 original steering trials")
    # These are inputs to the browser checks. Run one ride at a time.
    for name in ("lines", "forces", "fit", "joints", "boards", "gestures",
                 "waves", "chase", "gaps", "air-view", "stopping", "lift-views",
                 "doors", "stations", "visors", "wheels", "walls", "towers"):
        args = [out / "original.wasm"] if name in ("lines", "waves") else []
        job(name, "bun", f"tools/browser/{name}.ts", *args)
    model = os.environ.get("JAPOW_GEAR")
    fitted = equipment(model) if model else False
    if not model:
        report["notes"].append("Optional Bloodshot study omitted. Set JAPOW_GEAR to its GLB.")
    for effect in ("lake", "shutter"):
        job(effect, "node", "tools/browser/stills.mjs", effect, out / effect, history=True)
    if os.environ.get("JAPOW_PROFILE") == "1":
        if job("meter", "node", "tools/browser/meter.mjs", out / "meter",
               root / "tools/shots", report["baseline"], history=True):
            job("timings", "node", "tools/browser/timings.mjs", out / "meter")
    else:
        report["notes"].append("Set JAPOW_PROFILE=1 to compare the cost of each pass with the baseline.")
    live = root / "live"
    job("rust-format", "cargo", "fmt", "--check", cwd=live)
    job("clippy", "cargo", "clippy", "--locked", "--all-targets", "--", "-D", "warnings", cwd=live)
    job("rust-test", "cargo", "test", "--locked", cwd=live)
    pair = job("rust-build", "cargo", "build", "--locked", "--bin", "japow-live", cwd=live)
    db = job("local-db", "bun", "run", "db")
    with service("dev", ["bun", "dev"], "http://localhost:4173/@vite/client") as ready:
        if ready:
            browser("development", "first", "pose", "engine", "work", "run", "about", "updates", "long", "gpu", "compute")
            if db:
                browser("ranking", "ranked")
            browser("controls", "keys", "shortcuts", "practice", "frames", "detail", "moves", "brake", "stops", "audio", "feel", "latency")
            browser("technique", "look", "stance", "carving", "sleeves", "outfit", "hands", "bindings", "deck", "contact", "setup", "rails", "banks")
            browser("camera", "grasp", "sight", "clear", "approach", "choices", "steel", "welcome", "thumbs")
            pictures = browser("snow", "footprint", "sun", "branches", "penumbra", "veil", "wake", "powder", "drift", "study", "lighting", "shafts", "cloth", "hardware", "shine", "crystals", "grooves", "shade", "linear", "grade", "horizon", "clouds")
            blender = os.environ.get("JAPOW_BLENDER")
            if blender and pictures and (pictures / "study.json").is_file():
                job("cycles", blender, "--background", "--factory-startup", "--disable-autoexec",
                    "--python-exit-code", "1", "--python", "tools/browser/study.py", "--", pictures)
            elif blender:
                record("cycles", "blocked", "Need the five still frames")
            else:
                report["notes"].append("Set JAPOW_BLENDER to the Blender executable for the five Cycles renders.")
            browser("mountain", "birds", "grove", "trees", "pillows", "transmission", "crest", "torii", "fence", "lantern", "pools", "farm", "park", "masts", "beams", "scatter", "groomer", "sparks")
            browser("passengers", "aerial", "pylon", "terminal", "grips", "cushions", "sills", "lens", "boarding", "crowd")
            if fitted:
                browser("equipment", "gear")
            elif model:
                record("equipment", "blocked", "Need both converted parts")
            if pair:
                with service("ride-together", [out / "cargo/debug/japow-live"], 9410) as active:
                    if active:
                        browser("two-riders", "together")
            else:
                record("two-riders", "blocked", "Need the local live server")
            browser("routes", "play", "edge", "course", "resort", "tour")
            if sys.platform == "darwin" and shutil.which("xcrun"):
                job("simulator", "bash", root / "tools/browser/ios/run.sh", root)
            else:
                record("simulator", "blocked", "Need Xcode with iOS Simulator")
    if ready:
        archive("development-archive", "dev")
    # Give the preview fresh bindings. It must keep its own module.
    store = root / ".cloudflare/state/v3"
    if store.is_dir():
        store.rename(out / "development-storage")
    db = job("preview-db", "bun", "run", "db")
    if (root / "public/ios-harness.html").exists() or (root / "public/ios-watch.js").exists():
        record("build", "blocked", "Remove test probes from the isolated copy before bundling.")
        return
    if job("build", "bun", "run", "build"):
        with service("preview", [root / "node_modules/.bin/vite", "preview", "--host", "127.0.0.1"],
                     "http://127.0.0.1:4173/") as ready:
            if ready:
                browser("production", "production", *(["board", "stats"] if db else []))
                if not db:
                    record("board", "blocked", "Need local database")
        if ready and db:
            archive("archive", "preview", production=True)
    record("final-files", "passed" if fingerprint(files) == report["snapshot"] else "failed",
           "Check the final files against the submitted snapshot.")


if __name__ == "__main__":
    try:
        execute()
    except Exception as error:
        record("runner", "failed", type(error).__name__)
        raise
    bad = [name for name, check in report["checks"].items() if check["state"] != "passed"]
    print("Physical phone performance remains unverified. The local run cannot certify visual realism.")
    print("Results in", out / "report.json")
    if bad:
        print("Inspect", ", ".join(bad))
        sys.exit(1)
