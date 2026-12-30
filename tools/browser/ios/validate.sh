#!/bin/bash
set -eu
cd "$(dirname "$0")"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
id=$(cat udid)
test -n "$id"

verify() {
  python3 - "$1" <<'PY'
import json
from pathlib import Path
import sys
import time

mode = sys.argv[1]
log = Path(mode + ".log")
deadline = time.monotonic() + 210
while time.monotonic() < deadline:
    if log.exists():
        events = [json.loads(line) for line in log.read_text().splitlines() if line]
        for event in events:
            if event[0] in ("FAIL", "error", "lost") or event[0] == "layout" and event[2]:
                raise RuntimeError(event)
        if events and events[-1][0] == "done":
            break
    time.sleep(.5)
else:
    raise RuntimeError("Incomplete Safari run")

frames = [e for e in events if e[0] == "frame"]
labels = [e[1] for e in frames]
assert all(Path(f"{mode}-{label}.png").stat().st_size > 10000 for label in labels)
assert events[0][0] == "start" and events[0][4] > 0 and events[0][5]
if mode == "native":
    assert labels == ["native-title", "native-riding", "native-resume"], labels
    assert any(e[0] == "input" and e[1] >= 2 and e[2] > 0 and e[3] and e[4] for e in events)
else:
    assert [e[1] for e in events if e[0] == "pass"] == [
        "rusutsu-pair", "rusutsu-exit", "hirafu-pair", "hirafu-exit"
    ]
    assert labels == [
        "title", "run", "carve-toe", "carve-to-heel", "carve-heel", "carve-to-toe",
        "rusutsu-above", "rusutsu-ride", "rusutsu-chair",
        "hirafu-above", "hirafu-ride", "hirafu-chair"
    ], labels
    assert [(e[1], e[3]) for e in events if e[0] == "gap" and 0.20 < e[2] < 0.39] == [
        ("to-heel", 73), ("to-toe", 136)
    ]
    assert [(e[1], e[4]) for e in events if e[0] == "glove" and e[2] < .06 and -.11 < e[3] < .07] == [
        ("toe", 42), ("heel", 110)
    ]
    if mode == "landscape":
        def poses(rows):
            return [e for e in rows if e[0] in ("glove", "gap")]
        first = [json.loads(row) for row in Path("portrait.log").read_text().splitlines() if row]
        assert poses(first) == poses(events), "The pose changed on rotation"
    assert all((e[2] > e[3]) == (mode == "landscape") for e in frames)
print(mode, len(frames), "frames OK")
PY
}

test_ui() {
  xcodebuild -project Ride.xcodeproj -scheme RideUI -derivedDataPath "$PWD/build-ios" \
    -destination "id=$id" -parallel-testing-enabled NO -only-testing:"RideUI/Ride/test$1" \
    test-without-building > "test-$1.log" 2>&1
}

start() {
  xcrun simctl openurl "$id" "http://localhost:4173/ios-harness.html?test=$1"
}

# A newly installed Safari can replace its first tab during startup.
xcrun simctl openurl "$id" "http://localhost:4173/"
sleep 5
xcrun simctl terminate "$id" com.apple.mobilesafari
start portrait
verify portrait
test_ui Landscape
start landscape
verify landscape
test_ui Portrait

# Let Safari finish rotating before asking XCTest to send real touches.
xcrun simctl terminate "$id" com.apple.mobilesafari
start native
end=$((SECONDS + 75))
until grep -q '"frame","native-title"' native.log 2>/dev/null; do
  [ "$SECONDS" -lt "$end" ] || exit 1
  sleep 1
done
sleep 2
test_ui Ride
verify native
