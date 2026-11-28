# seedmap

A small, fast Minecraft seed map that runs in the browser. Type a seed, pick a version, and see biomes with villages, ruined portals, strongholds and spawn marked. Works on a phone: drag to pan, pinch to zoom, tap a marker for coordinates and a copy-able `/tp`.

Live: https://therealalexxx.github.io/seedmap/

## What it does

- Java Edition seeds, versions 1.8 to 1.21
- Biome map with chunk grid when zoomed in
- Villages, ruined portals, strongholds, spawn, plus outposts, mansions, monuments, temples, ancient cities, trial chambers and more (toggle chips)
- "Seed summary" panel: spawn biome and distance to the nearest village, ruined portal and stronghold. Handy for picking a speedrun or Manhunt seed
- Text seeds work the same way the game does (Java string hash)
- The URL hash keeps seed, version and position, so you can share a spot

## Not done yet

- Bedrock Edition (it generates different worlds from Java, so Java seeds will not match)
- Nether and End
- Searching for seeds by description

## How it works

World generation comes from [cubiomes](https://github.com/Cubitect/cubiomes) (MIT), compiled to WebAssembly with a thin wrapper in `src/wrap.c`. Tiles are generated in a web worker and cached.

Structure positions are the chunk position the game picks, so they can be off by up to a chunk from where the building actually stands.

## Build

`./build.sh` rebuilds `docs/engine.wasm`. Serve `docs/` with any static server, for example `python3 -m http.server -d docs`.

## Licence

MIT. cubiomes is Copyright (c) 2020 Cubitect, also MIT (see `vendor/LICENSE`).
