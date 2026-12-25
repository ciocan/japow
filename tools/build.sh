#!/bin/sh
# Check, test and compile the game to web/japow.wasm.
set -eu
cd "$(dirname "$0")/.."
. tools/env.sh
blood check
[ "${1:-}" = fast ] || blood test
blood build japow --emit cdylib --target wasm32-unknown-unknown -o web/japow.wasm
ls -l web/japow.wasm
