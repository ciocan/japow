#!/bin/sh
# Check, test and compile both Blood modules.
set -eu
cd "$(dirname "$0")/.."
. tools/env.sh
blood check
[ "${1:-}" = fast ] || (
    # The native ground test builds 164864 nodes on the stack. The usual 8 MiB on a Mac runs out.
    stack=$(ulimit -S -s)
    if [ "$stack" != unlimited ] && [ "$stack" -lt 16384 ]; then ulimit -S -s 16384; fi
    blood test
)
blood build japow --emit cdylib --target wasm32-unknown-unknown -o src/engine/japow.wasm
ls -l src/engine/japow.wasm
(
    cd resort
    blood check
    [ "${1:-}" = fast ] || blood test
    blood build resort --emit cdylib --target wasm32-unknown-unknown -o ../src/engine/resort.wasm
)
ls -l src/engine/resort.wasm
bun tools/layout.ts
