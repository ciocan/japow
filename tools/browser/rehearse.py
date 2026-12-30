#!/usr/bin/env python3
"""Exercise a snapshot of Japow. Run from a development checkout with local dependencies."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import time
from urllib.request import build_opener, ProxyHandler

kit = Path(__file__).resolve().parent
repo = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
if not (repo / "game/ride.blood").is_file() or not (repo / "node_modules").is_dir():
    sys.exit("Pass a Japow checkout with dependencies installed.")
if not (repo / "tools/browser/smoke.mjs").is_file() and not (kit / "smoke.mjs").is_file():
    sys.exit("No local browser runner.")
for port in (4173, 9410, 9411, 4217):
    for addr in ("127.0.0.1", "::1"):
        try:
            with socket.create_connection((addr, port), timeout=.5):
                sys.exit(f"Port {port} is already in use. No services were changed.")
        except OSError:
            pass

out = Path(tempfile.mkdtemp(prefix="japow-rehearsal-")).resolve()
root = out / "snapshot"
root.mkdir()
print("Private report in", out, flush=True)
env = os.environ.copy()
for key in list(env):
    if key.startswith(("CF_", "CLOUDFLARE_", "D1_", "VITE_", "LIVE_", "WRANGLER_")):
        del env[key]
env.pop("JAPOW_WASM", None)
env.update(CLOUDFLARE_SEND_METRICS="false", LIVE_ORIGINS="http://localhost:4173")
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
    report["checks"][name] = {"state": state, "detail": reason}
    (out / "report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(state, name, reason, flush=True)
    return state == "passed"


def job(name, *args, cwd=root):
    with (out / (name + ".log")).open("wb") as stream:
        try:
            status = subprocess.run(args, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT).returncode
        except FileNotFoundError:
            return record(name, "blocked", "Missing " + str(args[0]))
    return record(name, "failed" if status else "passed", str(name) + ".log")


def local_check(url):
    try:
        with http.open(url, timeout=5) as response:
            return response.status == 200
    except OSError:
        return False


@contextlib.contextmanager
def service(name, argv, address):
    with (out / (name + ".log")).open("wb") as log:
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
            yield record(name, "passed" if ready else "failed", name + ".log")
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
                return
    record(name + "/evidence", "failed", "No browser summary")


def snapshot():
    report["revision"] = git("rev-parse", "HEAD").decode().strip()
    base = os.environ.get("JAPOW_BASE", "HEAD")
    report["baseline"] = git("rev-parse", "--verify", base + "^{commit}").decode().strip()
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

def execute():
    files = snapshot()
    if not job("wasm", "bun", "run", "wasm"):
        record("game", "blocked", "The build failed. Do not test stale Wasm.")
        return
    job("parity", "bun", "tools/parity.ts", out / "original.wasm", "src/engine/japow.wasm")
    job("format", "bun", "fmt")
    record("reproducible", "passed" if fingerprint(files) == report["snapshot"] else "failed",
           "Check generated files and formatting against the submitted snapshot.")
    job("verify", "bun", "run", "verify")
    (root / "tools/shots").mkdir(parents=True, exist_ok=True)
    shutil.copy2(kit / "turns.ts", root / "tools/shots/turns.ts")
    job("turns", "bun", "tools/shots/turns.ts", out / "original.wasm")
    if report["baseline"].startswith("6ca4f45") and report["checks"]["turns"]["state"] == "passed":
        baseline_ok = (kit / "reference.csv").read_text() == (root / "tools/shots/turn-reference.csv").read_text()
        record("turn-reference", "passed" if baseline_ok else "failed", "Comparison with the 54 original steering trials")
    live = root / "live"
    job("rust-format", "cargo", "fmt", "--check", cwd=live)
    job("clippy", "cargo", "clippy", "--locked", "--all-targets", "--", "-D", "warnings", cwd=live)
    job("rust-test", "cargo", "test", "--locked", cwd=live)
    pair = job("rust-build", "cargo", "build", "--locked", "--bin", "japow-live", cwd=live)
    db = job("local-db", "bun", "run", "db")
    with service("dev", ["bun", "dev"], "http://localhost:4173/@vite/client") as ready:
        if ready:
            browser("development", "pose", "engine", "work", "run", "about", "long", "gpu", "compute")
            if pair:
                with service("ride-together", [out / "cargo/debug/japow-live"], 9410) as active:
                    if active:
                        browser("two-riders", "together")
            else:
                record("two-riders", "blocked", "Need the local live server")
            browser("gestures", "play", "edge", "course", "resort", "tour")
            if sys.platform == "darwin" and shutil.which("xcrun"):
                job("simulator", "bash", kit / "ios/run.sh", root)
            else:
                record("simulator", "blocked", "Need Xcode with iOS Simulator")
        if "the module was not kept" in (out / "dev.log").read_text(errors="replace"):
            report["notes"].append("Dev could not archive the module. Check the preview and local archive separately.")
    if (root / "public/ios-harness.html").exists() or (root / "public/ios-watch.js").exists():
        record("build", "blocked", "Remove test probes from the isolated copy before bundling.")
        return
    if job("build", "bun", "run", "build"):
        with service("preview", [root / "node_modules/.bin/vite", "preview", "--host", "127.0.0.1"],
                     "http://127.0.0.1:4173/") as ready:
            if ready:
                browser("production", "production", *(["board"] if db else []))
                if not db:
                    record("board", "blocked", "Need local database")
        source = (root / "src/engine/japow.wasm").read_bytes()
        archive = root / ".cloudflare/state/v3/r2"
        match = any(p.stat().st_size == len(source) and p.read_bytes() == source
                    for p in archive.rglob("*") if p.is_file())
        warned = "the module was not kept" in (out / "preview.log").read_text(errors="replace")
        record("archive", "passed" if match and not warned else "failed", "Local R2 module byte comparison")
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
