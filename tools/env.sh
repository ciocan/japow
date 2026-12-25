# Source this: puts Blood and a wasm-capable Clang on the path.
export PATH="$HOME/.blood/bin:$PATH"
: "${BLOOD_CC:=/opt/homebrew/opt/llvm/bin/clang}"
: "${BLOOD_WASM_LD:=/opt/homebrew/opt/lld/bin/wasm-ld}"
export BLOOD_CC BLOOD_WASM_LD
