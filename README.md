# seedmap

A small, fast Minecraft seed map that runs in the browser. Type a seed, pick a version, and see biomes with villages, ruined portals, strongholds and spawn marked. Works on a phone: drag to pan, pinch to zoom, tap a marker for coordinates and a copy-able `/tp`.

Live: https://therealalexxx.github.io/seedmap/

## What it does

- Java Edition seeds. Versions: 26.1 / 1.21.2 and newer 1.21.x, 1.21.1, 1.20 down to 1.8
- Biome map with terrain shading (1.18+), chunk grid when zoomed in, drag with momentum, pinch to zoom
- Surface biomes, not cave biomes
- Markers for villages, ruined portals, strongholds, spawn, plus outposts, mansions, monuments, temples, ancient cities, trial chambers, buried treasure, desert wells and more (toggle chips). Slime chunks as an overlay
- Find nearest: closest village, portal, stronghold and so on from the map centre, tap to fly there and pin it with a distance line and arrow
- Find a biome: nearest chunk of a chosen biome
- Highlight a biome on the map
- "Seed summary" panel with a rough Manhunt check (spawn terrain, village, portal and stronghold distance)
- Text seeds work like the game (Java string hash)
- The URL hash keeps seed, version and position, so you can share a spot

## Checked against

Chunkbase for seed -4172144997902289642: village and ruined portal positions match, and the world spawn matches for both 1.21.1 and 26.1. Biome terrain is identical between 1.21.1, 1.21.2, 1.21.9 and 26.1 in that view.

## Not done yet

- Java 26.2 and 26.3 (26.3 adds a new forest biome and changes worldgen, so the map would be wrong there)
- Bedrock Edition (it generates different worlds from Java)
- Nether and End
- Searching for seeds by description

## How it works

World generation comes from [cubiomes](https://github.com/Cubitect/cubiomes) (MIT), compiled to WebAssembly with a thin wrapper in `src/wrap.c`. Tiles are generated in a web worker and cached.

Structure positions are the chunk position the game picks, so they can be off by up to a chunk from where the building actually stands.

## Build

`./build.sh` rebuilds `docs/engine.wasm`. Serve `docs/` with any static server, for example `python3 -m http.server -d docs`.

## Licence

MIT. cubiomes is Copyright (c) 2020 Cubitect, also MIT (see `vendor/LICENSE`).
