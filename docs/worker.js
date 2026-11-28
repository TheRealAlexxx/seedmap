import { loadEngine } from "./engine.js";
let E = null, epoch = 0, MC = 28, palette = null;
const TS = 64; // cells per tile edge
const tileCache = new Map(); // not needed in worker beyond dedupe
let queue = []; let shQueue = false; let shCount = 0; let running = false;

const boot = loadEngine("engine.wasm").then((e) => { E = e; });

const RULES = [
  ["deep_frozen_ocean","#3b5f9e"],["deep_cold_ocean","#1f4a8a"],["deep_lukewarm_ocean","#23639c"],["deep_ocean","#1b3f7c"],
  ["frozen_ocean","#7ba3dc"],["cold_ocean","#2f69b3"],["lukewarm_ocean","#3b93c9"],["warm_ocean","#45b4cf"],["ocean","#2f5fae"],
  ["frozen_river","#a9d0f0"],["river","#4f94dc"],["snowy_beach","#efe9d0"],["stony_shore","#8d8d88"],["beach","#e8dba0"],
  ["eroded_badlands","#d9822b"],["wooded_badlands","#b8683a"],["badlands","#cf7a38"],["desert","#e2c77b"],
  ["sunflower_plains","#b4d95c"],["snowy_plains","#f0f6f8"],["plains","#9ccf5a"],["ice_spikes","#bfe6f5"],
  ["windswept_savanna","#9b9a62"],["savanna_plateau","#a8a255"],["savanna","#bdb35a"],
  ["flower_forest","#6aa84f"],["old_growth_birch_forest","#5c9e5f"],["birch_forest","#6fb56a"],["dark_forest","#2a5a2a"],["forest","#3f8f3a"],
  ["snowy_taiga","#5a9a8a"],["old_growth_pine_taiga","#2f6a52"],["old_growth_spruce_taiga","#2f6a52"],["taiga","#2f7a5d"],
  ["bamboo_jungle","#5ac43a"],["sparse_jungle","#6fbf3f"],["jungle","#2fa82f"],["mangrove_swamp","#6a5a3a"],["swamp","#4d6b4a"],
  ["meadow","#7fcf8f"],["cherry_grove","#f2b6d0"],["grove","#a6c7b8"],["snowy_slopes","#e3eef2"],["frozen_peaks","#cfe4f0"],
  ["jagged_peaks","#dbe4e8"],["stony_peaks","#9a9690"],["windswept_gravelly","#8a8a80"],["windswept","#7d8a6d"],
  ["mushroom","#b57fb5"],["lush_caves","#5fd078"],["dripstone_caves","#8a6f5a"],["deep_dark","#1a2230"],["pale_garden","#a7b3a0"],
];
function hex(c) { const n = parseInt(c.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16); }
function ensurePalette() {
  palette = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = E.color(i); const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    palette[i] = (255 << 24) | (b << 16) | (g << 8) | r;
    const nm = E.name(i); const rule = RULES.find((q) => nm.includes(q[0]));
    if (rule) palette[i] = hex(rule[1]);
  }
}
function tile(s, tx, tz) {
  const b = E.biomes(s, tx * TS, tz * TS, TS, TS, 63);
  const out = new Uint32Array(TS * TS);
  if (b) for (let i = 0; i < b.length; i++) out[i] = palette[b[i] & 255];
  return out;
}
async function pump() {
  if (running) return; running = true;
  while (true) {
    const job = queue.shift();
    if (!job) {
      if (shQueue && shCount < 128) {
        const p = E.shNext();
        if (!p) { shQueue = false; }
        else { shCount++; postMessage({ t: "sh", epoch, p }); }
      } else break;
    } else if (job.epoch === epoch) {
      if (job.k === "tile") {
        const px = tile(job.s, job.tx, job.tz);
        postMessage({ t: "tile", epoch, s: job.s, tx: job.tx, tz: job.tz, buf: px.buffer }, [px.buffer]);
      } else if (job.k === "structs") {
        const x0 = job.cx * 2048, z0 = job.cz * 2048;
        const pts = E.structs(job.kind, x0, z0, x0 + 2047, z0 + 2047, 600);
        postMessage({ t: "structs", epoch, kind: job.kind, cx: job.cx, cz: job.cz, pts });
      }
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  running = false;
}
onmessage = async (ev) => {
  await boot; const m = ev.data;
  if (m.t === "seed") {
    epoch = m.epoch; MC = m.mc; queue = [];
    E.init(MC, BigInt(m.seed), 0); ensurePalette();
    const sp = E.spawn();
    postMessage({ t: "spawn", epoch, sp, names: null });
    E.shReset(); shCount = 0; shQueue = true;
    // summary near spawn
    const R = 2000; const sum = {};
    for (const k of [0, 1]) sum[k] = E.structs(k, sp[0] - R, sp[1] - R, sp[0] + R, sp[1] + R, 400);
    postMessage({ t: "summary", epoch, sp, sum, biome: E.name(E.biomeAt(sp[0], 63, sp[1])) });
  } else if (m.t === "want") {
    if (m.epoch !== epoch) return;
    queue = m.jobs.map((j) => ({ ...j, epoch }));
  } else if (m.t === "biomeAt") {
    postMessage({ t: "biomeAt", epoch, id: m.id, x: m.x, z: m.z, name: E.name(E.biomeAt(m.x, 63, m.z)) });
  }
  pump();
};
