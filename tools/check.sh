#!/bin/sh
# The server waits for real connections and timeouts. It can do
# that while Blood builds. Leave every core free for the rides.
set -eu
cd "$(dirname "$0")/.."
begin=$(date +%s)

# A checkout without the maps would skip the rides at the resorts.
for map in public/resorts/rusutsu.bin public/resorts/hirafu.bin; do
    if [ ! -s "$map" ]; then
        echo "The resort tests need $map" >&2
        exit 1
    fi
done

(cd live && cargo test --locked) &
server=$!
status=0
BLOOD_NO_VERDICT_CACHE=1 bun run wasm || status=$?
wait "$server" || status=$?
if [ "$status" -ne 0 ]; then exit "$status"; fi

bun run verify
echo "Blood, the server and the rides passed in $(($(date +%s) - begin)) s."
