# Source this: puts Blood and a wasm-capable Clang on the path. Homebrew keeps its Clang out of the way, because a Mac
# has one of its own that cannot make wasm. Anywhere else the ones on the path will do.
export PATH="$HOME/.blood/bin:$PATH"
brew=/opt/homebrew/opt
if [ -x "$brew/llvm/bin/clang" ]; then : "${BLOOD_CC:=$brew/llvm/bin/clang}"; fi
if [ -x "$brew/lld/bin/wasm-ld" ]; then : "${BLOOD_WASM_LD:=$brew/lld/bin/wasm-ld}"; fi
: "${BLOOD_CC:=$(command -v clang)}"
: "${BLOOD_WASM_LD:=$(command -v wasm-ld)}"
export BLOOD_CC BLOOD_WASM_LD
