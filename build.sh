#!/bin/sh
# Rebuilds docs/engine.wasm from the vendored cubiomes sources.
# Needs a C compiler that can target wasm32-wasi (zig cc works: pip install ziglang).
set -e
CC="${CC:-python3 -m ziglang cc}"
$CC -target wasm32-wasi -O2 -mexec-model=reactor -Ivendor -o docs/engine.wasm \
  src/wrap.c vendor/biomes.c vendor/layers.c vendor/biomenoise.c vendor/generator.c \
  vendor/finders.c vendor/noise.c vendor/util.c \
  -rdynamic -Wl,--initial-memory=20971520 -Wl,--max-memory=268435456 -DNDEBUG
