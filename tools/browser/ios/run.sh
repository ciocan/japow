#!/bin/bash
# Test only a private, local dev build. Keep all output outside public/.
set -euo pipefail
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
src=$(cd "$(dirname "$0")" && pwd -P)
root=$(cd "${1:-.}" && pwd -P)
origin=http://localhost:4173
cd "$root"
test -f src/engine/japow.wasm
test -d public
test -f game/ride.blood
for file in ios-watch.js ios-harness.html; do
  if [[ -e public/$file || -L public/$file ]]; then
    echo "An existing public/$file would be overwritten." >&2
    exit 1
  fi
done
curl -fsS --noproxy '*' "$origin/@vite/client" | grep 'createHotContext' >/dev/null
for module in japow resort; do
  curl -fsS --noproxy '*' "$origin/src/engine/$module.wasm" | cmp - "src/engine/$module.wasm"
done
test -d "$DEVELOPER_DIR"
mkdir -p "$root/tools/shots"
out=$(mktemp -d "$root/tools/shots/safari-XXXXXX")
echo "Evidence in $out"
cd "$out"
cp "$src"/{validate.sh,listen.mjs,Ride.swift} .
cp -R "$src/Ride.xcodeproj" .
id=
server=
cleanup() {
  local status=$?
  trap - EXIT INT TERM
  if [[ -n "$server" ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
  fi
  if [[ -n "$id" ]]; then
    xcrun simctl shutdown "$id" >/dev/null 2>&1 || true
    xcrun simctl delete "$id" || status=1
  fi
  for file in ios-watch.js ios-harness.html; do
    if [[ -e "$root/public/$file" && "$out/$file" -ef "$root/public/$file" ]]; then
      rm "$root/public/$file"
    fi
  done
  if [[ "$status" -eq 0 ]]; then
    echo 'All 27 simulator views and the native touch checks passed.'
  else
    echo "Incomplete. Check the logs in $out." >&2
  fi
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Link only fresh files so cleanup never deletes a file another run created.
for file in ios-watch.js ios-harness.html; do
  cp "$src/$file" .
  ln "$file" "$root/public/$file"
  for i in {1..50}; do
    if curl -fs --noproxy '*' -o "$out/check" "$origin/$file" && cmp -s "$out/check" "$file"; then break; fi
    sleep .2
  done
  if ! cmp -s "$out/check" "$file"; then
    echo "The dev server did not return $file." >&2
    exit 1
  fi
  rm "$out/check"
done
runtime=${SIM_RUNTIME:-$(xcrun simctl list runtimes -j | python3 -c '
import json,sys
available=[r for r in json.load(sys.stdin)["runtimes"] if r.get("isAvailable") and ".iOS-" in r["identifier"]]
if not available: sys.exit("Install an iOS Simulator runtime")
print(max(available,key=lambda r:tuple(map(int,r["version"].split("."))))["identifier"])')}
id=$(xcrun simctl create "Japow Safari smoke" com.apple.CoreSimulator.SimDeviceType.iPhone-14 "$runtime")
printf '%s\n' "$id" >udid
printf '%s\n' "$runtime" >runtime
xcrun simctl bootstatus "$id" -b >boot.log 2>&1
xcodebuild -project Ride.xcodeproj -scheme RideUI -derivedDataPath "$PWD/build-ios" \
  -destination 'generic/platform=iOS Simulator' build-for-testing > build-ios.log 2>&1
node listen.mjs >listener.log 2>&1 &
server=$!
for i in {1..100}; do
  kill -0 "$server"
  if [[ -e ready ]]; then break; fi
  sleep .1
done
test -e ready
bash validate.sh
