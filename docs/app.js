import { MC } from "./engine.js";
import { sprite } from "./icons.js";
import { parse, describe } from "./finder.js";

const $ = (id) => document.getElementById(id);
const canvas = $("map"), ctx = canvas.getContext("2d");

const KINDS = [
  // Overworld
  { k: 0, id: "village", label: "Villages", one: "Village", short: "Village", color: "#e8b04a", on: true, d: 0 },
  { k: 1, id: "portal", label: "Ruined portals", one: "Ruined portal", short: "Portal", color: "#b07cf5", on: true, d: 0 },
  { id: "stronghold", label: "Strongholds", one: "Stronghold", short: "Stronghold", color: "#5ee08a", on: true, special: true, d: 0 },
  { id: "spawn", label: "Spawn", one: "World spawn", short: "Spawn", color: "#ffffff", on: true, special: true, d: 0 },
  { k: 10, id: "outpost", label: "Outposts", one: "Pillager outpost", short: "Outpost", color: "#e0685c", on: true, d: 0, since: "1.14+" },
  { k: 9, id: "mansion", label: "Mansions", one: "Woodland mansion", short: "Mansion", color: "#a5704a", on: true, d: 0, since: "1.11+" },
  { k: 8, id: "monument", label: "Monuments", one: "Ocean monument", short: "Monument", color: "#4fc3d9", on: true, d: 0 },
  { k: 11, id: "city", label: "Ancient cities", one: "Ancient city", short: "Anc. city", color: "#46c1c9", on: true, d: 0, since: "1.19+" },
  { k: 12, id: "trial", label: "Trial chambers", one: "Trial chambers", short: "Trials", color: "#e0a45f", on: true, d: 0, since: "1.21+" },
  { k: 2, id: "desert", label: "Desert temples", one: "Desert temple", short: "Desert tmpl", color: "#e0c070", on: true, d: 0 },
  { k: 3, id: "jungle", label: "Jungle temples", one: "Jungle temple", short: "Jungle tmpl", color: "#58b85c", on: true, d: 0 },
  { k: 4, id: "hut", label: "Witch huts", one: "Witch hut", short: "Witch hut", color: "#8a6ad0", on: true, d: 0 },
  { k: 5, id: "igloo", label: "Igloos", one: "Igloo", short: "Igloo", color: "#bfe3f5", on: true, d: 0 },
  { k: 7, id: "wreck", label: "Shipwrecks", one: "Shipwreck", short: "Shipwreck", color: "#b08a5a", on: true, d: 0, since: "1.13+" },
  { k: 6, id: "ruin", label: "Ocean ruins", one: "Ocean ruin", short: "Ocean ruin", color: "#6aa6d6", on: false, d: 0, since: "1.13+" },
  { k: 15, id: "treasure", label: "Buried treasure", one: "Buried treasure", short: "Treasure", color: "#e0b04a", on: false, d: 0, max: 10, since: "1.13+" },
  { k: 17, id: "well", label: "Desert wells", one: "Desert well", short: "Well", color: "#6ab0e0", on: false, d: 0, max: 12 },
  { k: 16, id: "mineshaft", label: "Mineshafts", one: "Mineshaft (start chunk)", short: "Mineshaft", color: "#c58a4a", on: false, d: 0, max: 6 },
  { k: 21, id: "trail", label: "Trail ruins", one: "Trail ruins", short: "Trail ruins", color: "#c9a27a", on: false, d: 0, since: "1.20+" },
  { id: "slime", label: "Slime chunks", one: "Slime chunk", short: "Slime", color: "#7dff7d", on: false, special: true, layer: true, d: 0 },
  // Nether
  { k: 13, id: "fortress", label: "Nether fortresses", one: "Nether fortress", short: "Fortress", color: "#e0786c", on: true, d: -1 },
  { k: 14, id: "bastion", label: "Bastion remnants", one: "Bastion remnant", short: "Bastion", color: "#f5c542", on: true, d: -1, since: "1.16+" },
  { k: 18, id: "portal_n", label: "Ruined portals", one: "Ruined portal (Nether)", short: "Portal", color: "#b07cf5", on: true, d: -1, since: "1.16+" },
  // End
  { id: "exit", label: "Exit portal", one: "Exit portal / main island", short: "Main island", color: "#d9c2ff", on: true, special: true, d: 1 },
  { k: 19, id: "endcity", label: "End cities", one: "End city", short: "End city", color: "#e6d9ff", on: true, d: 1, since: "1.9+" },
  { k: 20, id: "gateway", label: "Outer gateways", one: "End gateway (outer ring)", short: "Gateway", color: "#cfa8ff", on: true, d: 1, since: "1.13+" },
  { id: "egate", label: "Dragon gateways", one: "End gateway (opens after the dragon)", short: "Dragon gate", color: "#a47be0", on: true, special: true, d: 1 },
];
const KBY = Object.fromEntries(KINDS.map((k) => [k.id, k]));
const KBYK = Object.fromEntries(KINDS.filter((k) => k.k !== undefined).map((k) => [k.k, k]));
const FIND_BY_DIM = { 0: ["village", "portal", "stronghold", "outpost", "mansion", "monument", "city", "trial", "desert", "jungle", "hut", "igloo", "wreck", "ruin", "treasure", "well", "mineshaft", "trail"], "-1": ["fortress", "bastion", "portal_n"], 1: ["endcity", "gateway"] };
const SUPP = { all: false, set: new Set() };
const supported = (kd) => kd.k === undefined || !SUPP.all || SUPP.set.has(kd.k);
const active = (kd) => kd.d === st.dim && kd.on && supported(kd);
const TS = 64, CELL = 2048;
const SCALES = [1, 4, 16, 64, 256];

const st = { seed: "0", ver: "1.21", cx: 0, cz: 0, bpp: 4, epoch: 0, spawn: [0, 0], hl: -1, dim: 0 };
let gates = [];
let tiles = new Map(), inflight = new Set(), structs = new Map(), pendS = new Set(), strongholds = [], summary = null;
let names = [], palette = null, water = new Uint8Array(256), target = null, slime = null, slimePend = false;
let dirty = true, W = 0, H = 0, dpr = 1, hits = [], anim = null, vel = null;
let tileQueue = [];

// ---------- workers ----------
const cores = navigator.hardwareConcurrency || 4;
const nTile = Math.max(2, Math.min(4, cores - 2));
const pool = []; const idleTile = [];
for (let i = 0; i < 2 + nTile; i++) {
  const w = new Worker("worker.js", { type: "module" }); w.role = i === 0 ? "meta" : i === 1 ? "search" : "tile"; w.onmessage = (ev) => onMsg(w, ev.data); pool.push(w);
}
function pushIdle(w) { if (!idleTile.includes(w)) idleTile.push(w); }
const META = pool[0], SEARCH = pool[1];
const CALC = new Worker("worker.js", { type: "module" }); CALC.onmessage = (ev) => onMsg(CALC, ev.data);
const SEEDW = []; for (let i = 0; i < Math.max(1, Math.min(3, cores - 2)); i++) { const w = new Worker("worker.js", { type: "module" }); w.onmessage = (ev) => onMsg(w, ev.data); SEEDW.push(w); }
let score = null, scoreQ = 0, routeOn = false;
const seedUI = { text: "", id: 0, running: false, results: [], tested: 0, status: "", crit: null, t0: 0 };

// ---------- seed ----------
function javaHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; }
function parseSeed(t) {
  t = t.trim(); if (!t) return randomSeed();
  if (/^-?\d+$/.test(t)) { try { return BigInt.asIntN(64, BigInt(t)).toString(); } catch (e) {} }
  return String(javaHash(t));
}
function randomSeed() { const a = new BigUint64Array(1); crypto.getRandomValues(a); return BigInt.asIntN(64, a[0]).toString(); }

let pendingView = null;
function setWorld(seed, ver, keepView) {
  st.seed = seed; st.ver = ver; st.epoch++;
  tiles.forEach((v) => v.bmp && v.bmp.close()); tiles = new Map(); inflight = new Set(); structs = new Map(); pendS = new Set(); strongholds = []; summary = null; target = null; slime = null; slimePend = false; tileQueue = []; gates = []; SUPP.all = false; score = null; routeOn = false; scoreQ++; CALC.postMessage({ t: "score", qid: scoreQ, seed, mc: MC[ver] });
  find.rows = {}; find.origin = null; find.biome = null;
  $("seed").value = seed; $("ver").value = ver;
  idleTile.length = 0;
  for (const w of pool) { w.postMessage({ t: "seed", epoch: st.epoch, seed, mc: MC[ver], role: w.role, dim: st.dim }); if (w.role === "tile") idleTile.push(w); }
  if (!keepView) { st.cx = 0; st.cz = 0; st.bpp = 2; }
  pendingView = keepView; anim = null; closePop(); renderPanel(); dirty = true; lastView = ""; updateDimUI();
}

// ---------- palette ----------
const RULES = [
  ["nether_wastes", "#8a2f2f"], ["soul_sand_valley", "#6b5a48"], ["crimson_forest", "#b5304a"], ["warped_forest", "#1fa89c"], ["basalt_deltas", "#5e5c68"],
  ["the_end", "#f0ecb4"], ["end_highlands", "#e6e2a0"], ["end_midlands", "#cbc178"], ["small_end_islands", "#4a4268"], ["end_barrens", "#8c85ab"],
  ["deep_frozen_ocean", "#3b5f9e"], ["deep_cold_ocean", "#1f4a8a"], ["deep_lukewarm_ocean", "#23639c"], ["deep_ocean", "#1b3f7c"],
  ["frozen_ocean", "#7ba3dc"], ["cold_ocean", "#2f69b3"], ["lukewarm_ocean", "#3b93c9"], ["warm_ocean", "#45b4cf"], ["ocean", "#2f5fae"],
  ["frozen_river", "#a9d0f0"], ["river", "#4f94dc"], ["snowy_beach", "#efe9d0"], ["stony_shore", "#8d8d88"], ["beach", "#e8dba0"],
  ["eroded_badlands", "#d9822b"], ["wooded_badlands", "#b8683a"], ["badlands", "#cf7a38"], ["desert", "#e2c77b"],
  ["sunflower_plains", "#b4d95c"], ["snowy_plains", "#f0f6f8"], ["plains", "#9ccf5a"], ["ice_spikes", "#bfe6f5"],
  ["windswept_savanna", "#9b9a62"], ["savanna_plateau", "#a8a255"], ["savanna", "#bdb35a"],
  ["flower_forest", "#6aa84f"], ["old_growth_birch_forest", "#5c9e5f"], ["birch_forest", "#6fb56a"], ["dark_forest", "#2a5a2a"], ["forest", "#3f8f3a"],
  ["snowy_taiga", "#5a9a8a"], ["old_growth_pine_taiga", "#2f6a52"], ["old_growth_spruce_taiga", "#2f6a52"], ["taiga", "#2f7a5d"],
  ["bamboo_jungle", "#5ac43a"], ["sparse_jungle", "#6fbf3f"], ["jungle", "#2fa82f"], ["mangrove_swamp", "#6a5a3a"], ["swamp", "#4d6b4a"],
  ["meadow", "#7fcf8f"], ["cherry_grove", "#f2b6d0"], ["grove", "#a6c7b8"], ["snowy_slopes", "#e3eef2"], ["frozen_peaks", "#cfe4f0"],
  ["jagged_peaks", "#dbe4e8"], ["stony_peaks", "#9a9690"], ["windswept_gravelly", "#8a8a80"], ["windswept", "#7d8a6d"],
  ["mushroom", "#b57fb5"], ["lush_caves", "#5fd078"], ["dripstone_caves", "#8a6f5a"], ["deep_dark", "#1a2230"], ["pale_garden", "#a7b3a0"],
];
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const NONOVER = /nether|soul_sand|crimson|warped|basalt|end_|the_end|void|unknown/;
const DIMRE = { 0: (n) => !NONOVER.test(n), "-1": (n) => /nether_wastes|soul_sand|crimson|warped|basalt/.test(n), 1: (n) => /end_|the_end/.test(n) };
let biomeList = [];
function buildPalette(nm, cols) {
  names = nm; palette = new Uint8ClampedArray(256 * 3); water = new Uint8Array(256); biomeList = [];
  for (let i = 0; i < 256; i++) {
    let r = (cols[i] >> 16) & 255, g = (cols[i] >> 8) & 255, b = cols[i] & 255;
    const rule = RULES.find((q) => nm[i].includes(q[0])); if (rule) [r, g, b] = hex(rule[1]);
    palette[i * 3] = r; palette[i * 3 + 1] = g; palette[i * 3 + 2] = b;
    water[i] = /ocean|river/.test(nm[i]) ? 1 : 0;
    if (DIMRE[st.dim](nm[i])) biomeList.push(i);
  }
  const dup = new Set(); biomeList = biomeList.filter((i) => { const n = nm[i]; if (dup.has(n)) return false; dup.add(n); return true; }).sort((a, b) => nm[a].localeCompare(nm[b]));
  palette[255 * 3] = 7; palette[255 * 3 + 1] = 7; palette[255 * 3 + 2] = 13; if (st.dim === 1) names[255] = "void"; const fs = $("fbsel"); fs.innerHTML = biomeList.map((i) => `<option value="${i}">${pretty(nm[i])}</option>`).join("");
}
const pretty = (n) => (n || "").replace(/_/g, " ");

function colorize(t) {
  const out = new Uint32Array(TS * TS), px = new Uint8ClampedArray(out.buffer);
  const { ids, hs } = t, hl = st.hl;
  for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
    const k = j * TS + i, id = ids[k]; let r = palette[id * 3], g = palette[id * 3 + 1], b = palette[id * 3 + 2];
    if (hs && !water[id] && id !== 255) {
      const w = TS + 2, c = (j + 1) * w + i + 1; const dx = hs[c + 1] - hs[c - 1], dz = hs[c + w] - hs[c - w];
      let s = (dx + dz) * 0.018; s = Math.max(-0.3, Math.min(0.3, s)); r *= 1 + s; g *= 1 + s; b *= 1 + s;
    }
    if (hl >= 0 && id !== hl) { r = r * 0.35 + 26 * 0.65; g = g * 0.35 + 29 * 0.65; b = b * 0.35 + 36 * 0.65; }
    px[k * 4] = r; px[k * 4 + 1] = g; px[k * 4 + 2] = b; px[k * 4 + 3] = 255;
  }
  return new ImageData(px, TS, TS);
}
function rebuildBitmaps() { for (const t of tiles.values()) { createImageBitmap(colorize(t)).then((b) => { if (t.bmp) t.bmp.close(); t.bmp = b; dirty = true; }); } }

// ---------- worker messages ----------
function onMsg(w, m) {
  if (m.t === "score") { if (m.qid === scoreQ) { score = m.r; if (find.tab === "sum") renderPanel(); dirty = true; } return; }
  if (m.t === "seedhit") { if (m.id === seedUI.id) { seedUI.results.push(m.r); if (seedUI.results.length >= 24) stopSeedSearch("Found 24 seeds. Press Search for more."); updateSeedResults(); } return; }
  if (m.t === "seedprog") { if (m.id === seedUI.id) { seedUI.tested += m.n; updateSeedResults(); } return; }
  if (m.t === "seederr") { if (m.id === seedUI.id) stopSeedSearch(m.msg); return; }
  if (m.epoch !== undefined && m.epoch !== st.epoch) { if (m.t === "tile" && !m.skip) { /* stale */ } if (m.t === "tile") { inflight.delete(`${m.s}|${m.tx}|${m.tz}`); if (w.role === "tile") { pushIdle(w); pumpTiles(); } } return; }
  switch (m.t) {
    case "init": SUPP.all = true; SUPP.set = new Set(m.supp); buildPalette(m.names, m.cols); renderPanel(); st.spawn = m.sp; if (!pendingView) { st.cx = m.sp[0]; st.cz = m.sp[1]; } rebuildBitmaps(); dirty = true; break;
    case "tile": {
      const key = `${m.s}|${m.tx}|${m.tz}`; inflight.delete(key); pushIdle(w);
      if (!m.skip && palette) { const t = { ids: m.ids, hs: m.hs, bmp: null, s: m.s, ts: performance.now() }; tiles.set(key, t); createImageBitmap(colorize(t)).then((b) => { if (m.epoch !== st.epoch) { b.close(); return; } t.bmp = b; dirty = true; }); trimTiles(); }
      pumpTiles(); break;
    }
    case "structs": structs.set(`${m.kind}|${m.cx}|${m.cz}`, m.pts); pendS.delete(`${m.kind}|${m.cx}|${m.cz}`); dirty = true; break;
    case "sh": strongholds.push(m.p); dirty = true; if (find.open) findRowFromStrongholds(); if (find.tab === "find") renderPanel(); break;
    case "gates": gates = m.p; dirty = true; break;
    case "summary": summary = m; if (find.tab === "sum") renderPanel(); break;
    case "slime": slime = { cx0: m.cx0, cz0: m.cz0, w: m.w, h: m.h, a: m.a }; slimePend = false; dirty = true; break;
    case "biomeAt": if (popFor && popFor.id === m.id) { popFor.biome = pretty(m.name); window.__bn = m.name || ""; popFor.vt = variantText(popFor.kd, m.v, m.vb); fillPop(); } break;
    case "nearest": if (m.qid === find.qid) { find.rows[KBYK[m.kind].id] = { list: m.list, i: 0 }; if (find.tab === "find") renderPanel(); } break;
    case "foundBiome": if (m.qid === find.bq) { find.biome = m.r ? { ...m.r, id: m.id } : { none: true, id: m.id }; if (find.tab === "find") renderPanel(); } break;
  }
}
function trimTiles() {
  if (tiles.size > 650) { const arr = [...tiles.entries()].sort((a, b) => a[1].ts - b[1].ts); for (let i = 0; i < 150; i++) { if (arr[i][1].bmp) arr[i][1].bmp.close(); tiles.delete(arr[i][0]); } }
}
function pumpTiles() {
  while (idleTile.length && tileQueue.length) {
    const j = tileQueue.shift(); const key = `${j.s}|${j.tx}|${j.tz}`; if (tiles.has(key) || inflight.has(key)) continue;
    const w = idleTile.pop(); inflight.add(key); w.postMessage({ t: "tile", epoch: st.epoch, s: j.s, tx: j.tx, tz: j.tz });
  }
}

// ---------- view math ----------
const lvl = () => (st.bpp < 0.8 ? 1 : st.bpp < 3.2 ? 4 : st.bpp < 12 ? 16 : st.bpp < 44 ? 64 : 256);
const toScreen = (x, z) => [W / 2 + (x - st.cx) / st.bpp, H / 2 + (z - st.cz) / st.bpp];
const toWorld = (px, py) => [st.cx + (px - W / 2) * st.bpp, st.cz + (py - H / 2) * st.bpp];
function resize() { dpr = Math.min(window.devicePixelRatio || 1, 3); const pr = $("panel").getBoundingClientRect(); W = window.innerWidth; H = Math.max(200, Math.round(pr.top)); canvas.style.height = H + "px"; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); dirty = true; }
window.addEventListener("resize", resize);

function biomeIdAt(x, z) {
  for (const sc of SCALES) {
    const cx = Math.floor(x / sc), cz = Math.floor(z / sc), tx = Math.floor(cx / TS), tz = Math.floor(cz / TS);
    const t = tiles.get(`${sc}|${tx}|${tz}`); if (t) return t.ids[(cz - tz * TS) * TS + (cx - tx * TS)];
  }
  return -1;
}

// ---------- requests ----------
function requestStuff() {
  const m = 0.2; const [ax, az] = toWorld(-W * m, -H * m), [bx, bz] = toWorld(W * (1 + m), H * (1 + m));
  const s = lvl(), coarse = Math.min(256, s * 4);
  if (st.bpp <= 40 && palette) {
    const cx0 = Math.floor(ax / CELL), cx1 = Math.floor(bx / CELL), cz0 = Math.floor(az / CELL), cz1 = Math.floor(bz / CELL);
    for (const kd of KINDS) if (active(kd) && kd.k !== undefined && st.bpp <= (kd.max || 40)) for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = `${kd.k}|${cx}|${cz}`; if (!structs.has(key) && !pendS.has(key)) { pendS.add(key); META.postMessage({ t: "structs", epoch: st.epoch, kind: kd.k, cx, cz }); }
    }
  }
  const need = (sc, x0, z0, x1, z1) => {
    const span = TS * sc, out = [];
    for (let tz = Math.floor(z0 / span); tz <= Math.floor(z1 / span); tz++) for (let tx = Math.floor(x0 / span); tx <= Math.floor(x1 / span); tx++) {
      const key = `${sc}|${tx}|${tz}`; if (!tiles.has(key) && !inflight.has(key)) out.push({ s: sc, tx, tz, d: Math.hypot((tx + .5) * span - st.cx, (tz + .5) * span - st.cz) });
    }
    return out.sort((a, b) => a.d - b.d);
  };
  const [vx0, vz0] = toWorld(0, 0), [vx1, vz1] = toWorld(W, H);
  tileQueue = [];
  if (coarse !== s) tileQueue.push(...need(coarse, vx0, vz0, vx1, vz1).slice(0, 40));
  tileQueue.push(...need(s, vx0, vz0, vx1, vz1).slice(0, 120));
  tileQueue.push(...need(s, ax, az, bx, bz).slice(0, 60));
  pumpTiles();
  if (KBY.slime.on && st.dim === 0 && st.bpp <= 3 && !slimePend) {
    const c0x = Math.floor(vx0 / 16) - 2, c0z = Math.floor(vz0 / 16) - 2, c1x = Math.floor(vx1 / 16) + 2, c1z = Math.floor(vz1 / 16) + 2;
    const have = slime && c0x >= slime.cx0 && c0z >= slime.cz0 && c1x < slime.cx0 + slime.w && c1z < slime.cz0 + slime.h;
    if (!have) { const pad = 12; const w = Math.min(256, c1x - c0x + 1 + pad * 2), h = Math.min(256, c1z - c0z + 1 + pad * 2); slimePend = true; META.postMessage({ t: "slime", epoch: st.epoch, cx0: c0x - pad, cz0: c0z - pad, w, h }); }
  }
}

// ---------- drawing ----------
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#1a1d24"; ctx.fillRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
  const [wx0, wz0] = toWorld(0, 0), [wx1, wz1] = toWorld(W, H); const s = lvl();
  for (let i = SCALES.length - 1; i >= 0; i--) {
    const sc = SCALES[i]; if (sc < s) break; const span = TS * sc, px = span / st.bpp;
    for (let tz = Math.floor(wz0 / span); tz <= Math.floor(wz1 / span); tz++) for (let tx = Math.floor(wx0 / span); tx <= Math.floor(wx1 / span); tx++) {
      const t = tiles.get(`${sc}|${tx}|${tz}`); if (!t || !t.bmp) continue; const [x, y] = toScreen(tx * span, tz * span);
      ctx.drawImage(t.bmp, Math.floor(x), Math.floor(y), Math.ceil(px) + 1, Math.ceil(px) + 1);
    }
  }
  if (KBY.slime.on && st.dim === 0 && slime && slime.a && st.bpp <= 3) {
    ctx.fillStyle = "rgba(90,235,90,.42)";
    for (let j = 0; j < slime.h; j++) for (let i = 0; i < slime.w; i++) if (slime.a[j * slime.w + i]) {
      const [x, y] = toScreen((slime.cx0 + i) * 16, (slime.cz0 + j) * 16); const p = 16 / st.bpp;
      if (x < -p || y < -p || x > W || y > H) continue; ctx.fillRect(x, y, p, p);
    }
  }
  drawGrid(wx0, wz0, wx1, wz1);
  hits = [];
  const small = st.bpp > 14, size = small ? 26 : 34;
  const mark = (kd, x, z, label) => {
    const [sx, sy] = toScreen(x, z); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) return;
    const sp = sprite(kd.id, kd.color, size, dpr); const o = sp.width / dpr; ctx.drawImage(sp, sx - o / 2, sy - o / 2, o, o);
    hits.push({ sx, sy, kd, x, z, label, o });
  };
  const cx0 = Math.floor(wx0 / CELL), cx1 = Math.floor(wx1 / CELL), cz0 = Math.floor(wz0 / CELL), cz1 = Math.floor(wz1 / CELL);
  for (const kd of KINDS) if (active(kd) && kd.k !== undefined && st.bpp <= (kd.max || 40)) for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
    const pts = structs.get(`${kd.k}|${cx}|${cz}`); if (pts) for (const p of pts) mark(kd, p[0], p[1], kd.one);
  }
  if (st.dim === 0) { if (KBY.stronghold.on) for (const p of strongholds) mark(KBY.stronghold, p[0], p[1], "Stronghold"); if (KBY.spawn.on) mark(KBY.spawn, st.spawn[0], st.spawn[1], "World spawn"); }
  if (st.dim === 1) { if (KBY.exit.on) mark(KBY.exit, 0, 0, KBY.exit.one); if (KBY.egate.on) for (const g of gates) { mark(KBY.egate, g.x, g.z, "Dragon gateway " + g.n + " (ring)"); mark(KBY.egate, g.lx, g.lz, "Gateway " + g.n + " exit (outer island)"); } }
  if (routeOn && score && score.route && st.dim === 0) drawRoute(score.route);
  // labels under icons, skipping any that would overlap an icon or another label
  if (st.bpp <= 16) {
    const placed = hits.map((h) => [h.sx - h.o / 2, h.sy - h.o / 2, h.o, h.o]); ctx.font = "700 11.5px system-ui"; ctx.textAlign = "center";
    const order = hits.slice().sort((a, b) => Math.hypot(a.sx - W / 2, a.sy - H / 2) - Math.hypot(b.sx - W / 2, b.sy - H / 2));
    for (const h of order) {
      const t = h.kd.short || h.kd.one, w = ctx.measureText(t).width + 8, x = h.sx - w / 2, y = h.sy + h.o / 2 + 1, hh = 16;
      if (x < 2 || x + w > W - 2 || y + hh > H) continue;
      if (placed.some((r) => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + hh > r[1])) continue;
      placed.push([x, y, w, hh]); ctx.fillStyle = "rgba(10,12,16,.78)"; ctx.beginPath(); ctx.roundRect(x, y, w, hh, 5); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.fillText(t, h.sx, y + 12);
    }
  }
  drawTarget();
  const id = biomeIdAt(st.cx, st.cz); const cs = `${Math.round(st.cx)}, ${Math.round(st.cz)}`; if (cs !== $("coords").textContent) $("coords").textContent = cs;
  const ot = st.dim === 0 ? `Nether ${Math.round(st.cx / 8)}, ${Math.round(st.cz / 8)}` : st.dim === -1 ? `Overworld ${Math.round(st.cx * 8)}, ${Math.round(st.cz * 8)}` : ""; if (ot !== $("other").textContent) $("other").textContent = ot;
  const bn = id >= 0 ? pretty(names[id]) : ""; if (bn !== $("biome").textContent) $("biome").textContent = bn;
}
function drawRoute(r) {
  ctx.save(); ctx.lineCap = "round"; ctx.lineWidth = 5;
  for (let i = 0; i < r.s.length - 1; i++) {
    const a = toScreen(r.s[i][0], r.s[i][1]), b = toScreen(r.s[i + 1][0], r.s[i + 1][1]); const wat = r.s[i][2] || r.s[i + 1][2];
    ctx.strokeStyle = "#000a"; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = wat ? "#4fb3ff" : "#ffd24a"; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  ctx.font = "700 12px system-ui"; ctx.textAlign = "center"; const n = r.s.length - 1;
  for (let i = 10; i < n - 3; i += 10) { const [x, y] = toScreen(r.s[i][0], r.s[i][1]); const t = i * 50 >= 1000 ? (i * 50 / 1000).toFixed(1) + " km" : i * 50 + " m"; const w = ctx.measureText(t).width + 10;
    ctx.fillStyle = "#101319e6"; ctx.beginPath(); ctx.roundRect(x - w / 2, y - 10, w, 20, 6); ctx.fill(); ctx.strokeStyle = "#ffd24a"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fillText(t, x, y + 4); }
  const [ex, ey] = toScreen(r.to[0], r.to[1]); const lab = "Stronghold " + (r.d >= 1000 ? (r.d / 1000).toFixed(1) + " km" : r.d + " m"); const lw = ctx.measureText(lab).width + 14;
  ctx.fillStyle = "#14402bf0"; ctx.beginPath(); ctx.roundRect(ex - lw / 2, ey - 46, lw, 22, 7); ctx.fill(); ctx.strokeStyle = "#5ee08a"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.fillText(lab, ex, ey - 31);
  ctx.restore();
}
function fitRoute() {
  const r = score && score.route; if (!r) return; const mx = (r.from[0] + r.to[0]) / 2, mz = (r.from[1] + r.to[1]) / 2;
  const b = Math.max(Math.abs(r.to[0] - r.from[0]) / (W * 0.7), Math.abs(r.to[1] - r.from[1]) / (H * 0.6), 1);
  flyTo(mx, mz, clamp(b));
}
function drawGrid(wx0, wz0, wx1, wz1) {
  if (st.bpp > 1.3) return; ctx.strokeStyle = "rgba(255,255,255,.09)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = Math.floor(wx0 / 16) * 16; x <= wx1; x += 16) { const [sx] = toScreen(x, 0); ctx.moveTo(Math.round(sx) + .5, 0); ctx.lineTo(Math.round(sx) + .5, H); }
  for (let z = Math.floor(wz0 / 16) * 16; z <= wz1; z += 16) { const [, sy] = toScreen(0, z); ctx.moveTo(0, Math.round(sy) + .5); ctx.lineTo(W, Math.round(sy) + .5); }
  ctx.stroke();
}
function drawTarget() {
  if (!target) return; const [tx, ty] = toScreen(target.x, target.z); const d = Math.round(Math.hypot(target.x - st.cx, target.z - st.cz));
  const on = tx > 24 && tx < W - 24 && ty > 120 && ty < H - 120;
  ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
  const pulse = 16 + 5 * Math.sin(performance.now() / 260); ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(tx, ty, pulse, 0, 7); ctx.stroke();
  const label = d >= 1000 ? (d / 1000).toFixed(1) + " km" : d + " m"; const mx = tx, my = ty - 34;
  if (!on) { const a = Math.atan2(ty - H / 2, tx - W / 2), r = Math.min(W, H * .8) / 2 - 34; const ax = W / 2 + Math.cos(a) * r, ay = H / 2 + Math.sin(a) * r;
    ctx.translate(ax, ay); ctx.rotate(a); ctx.fillStyle = "#5ee08a"; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.rotate(-a); ctx.translate(-ax, -ay);
    ctx.font = "700 12px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#000a"; ctx.fillRect(ax - 28, ay + 16, 56, 18); ctx.fillStyle = "#fff"; ctx.fillText(label, ax, ay + 29);
  } else { ctx.font = "700 12px system-ui"; ctx.textAlign = "center"; ctx.fillStyle = "#000a"; const w = ctx.measureText(label).width + 12; ctx.fillRect(mx - w / 2, my - 10, w, 20); ctx.fillStyle = "#fff"; ctx.fillText(label, mx, my + 4); }
  ctx.restore(); dirty = true;
}

let lastView = "";
function frame(now) {
  if (anim) { const k = Math.min(1, (now - anim.t0) / anim.dur), e = 1 - Math.pow(1 - k, 3); st.cx = anim.a.cx + (anim.b.cx - anim.a.cx) * e; st.cz = anim.a.cz + (anim.b.cz - anim.a.cz) * e; st.bpp = Math.exp(Math.log(anim.a.bpp) + (Math.log(anim.b.bpp) - Math.log(anim.a.bpp)) * e); dirty = true; if (k >= 1) anim = null; }
  if (vel) { st.cx -= vel.x * st.bpp * 16; st.cz -= vel.z * st.bpp * 16; vel.x *= 0.93; vel.z *= 0.93; dirty = true; if (Math.hypot(vel.x, vel.z) < 0.02) vel = null; }
  if (dirty) {
    dirty = false; draw();
    const v = `${st.epoch}|${Math.round(st.cx / 16)}|${Math.round(st.cz / 16)}|${st.bpp.toFixed(2)}|${KINDS.map((k) => +k.on).join("")}|${tiles.size}`;
    if (v !== lastView) { lastView = v; requestStuff(); } else if (tileQueue.length && idleTile.length) pumpTiles();
  }
  requestAnimationFrame(frame);
}
setInterval(() => { history.replaceState(null, "", `#s=${st.seed}&v=${st.ver}&d=${st.dim}&x=${Math.round(st.cx)}&z=${Math.round(st.cz)}&b=${st.bpp.toFixed(2)}&l=${KINDS.filter((k) => k.on).map((k) => k.id).join(".")}`); if (find.open && !find.busy) maybeRefreshFind(); if (find.tab === "bio" && ptrs.size === 0 && !anim && !vel) renderPanel(); }, 700);

function flyTo(x, z, bpp) {
  const nb = bpp || st.bpp; let dz = 0;
  anim = { t0: performance.now(), dur: 450, a: { cx: st.cx, cz: st.cz, bpp: st.bpp }, b: { cx: x, cz: z + dz, bpp: nb } }; vel = null; closePop();
}

// ---------- input ----------
const ptrs = new Map(); let tapStart = null, pinch0 = null, lastMove = null;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); anim = null; vel = null;
  if (ptrs.size === 1) { tapStart = { x: e.clientX, y: e.clientY, t: performance.now() }; lastMove = { t: performance.now(), x: 0, z: 0 }; } else { tapStart = null; pinchInit(); }
});
canvas.addEventListener("pointermove", (e) => {
  if (!ptrs.has(e.pointerId)) return; const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) {
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; st.cx -= dx * st.bpp; st.cz -= dy * st.bpp; dirty = true;
    const now = performance.now(), dt = Math.max(1, now - lastMove.t); lastMove = { t: now, x: lastMove.x * 0.6 + (dx / dt) * 0.4, z: lastMove.z * 0.6 + (dy / dt) * 0.4 };
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 8) { tapStart = null; closePop(); }
  } else if (ptrs.size === 2 && pinch0) {
    const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const nb = clamp(pinch0.bpp * pinch0.d / d); const [wx, wz] = pinch0.w; st.bpp = nb; st.cx = wx - (mx - W / 2) * nb; st.cz = wz - (my - H / 2) * nb; dirty = true;
  }
});
const endPtr = (e) => {
  const had = ptrs.has(e.pointerId); ptrs.delete(e.pointerId);
  if (ptrs.size === 1) pinch0 = null;
  if (ptrs.size === 0 && had) {
    if (tapStart && performance.now() - tapStart.t < 500 && e.type === "pointerup") tap(e.clientX, e.clientY);
    else if (lastMove && e.type === "pointerup" && performance.now() - lastMove.t < 60 && Math.hypot(lastMove.x, lastMove.z) > 0.15) vel = { x: lastMove.x, z: lastMove.z };
    tapStart = null;
  }
};
canvas.addEventListener("pointerup", endPtr); canvas.addEventListener("pointercancel", endPtr);
function pinchInit() { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); pinch0 = { d: Math.max(d, 1), bpp: st.bpp, w: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; }
const clamp = (b) => Math.min(st.dim === 1 ? 11 : 150, Math.max(0.2, b));
function zoomAt(f, px, py) { const [wx, wz] = toWorld(px, py); st.bpp = clamp(st.bpp * f); st.cx = wx - (px - W / 2) * st.bpp; st.cz = wz - (py - H / 2) * st.bpp; dirty = true; closePop(); }
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
canvas.addEventListener("dblclick", (e) => { const [wx, wz] = toWorld(e.clientX, e.clientY); flyTo(wx, wz, clamp(st.bpp * 0.5)); });
$("zin").onclick = () => flyTo(st.cx, st.cz, clamp(st.bpp * 0.5)); $("zout").onclick = () => flyTo(st.cx, st.cz, clamp(st.bpp * 2));
$("home").onclick = () => flyTo(st.spawn[0], st.spawn[1], Math.min(st.bpp, 4));
$("snap").onclick = () => {
  const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; const x = c.getContext("2d"); x.drawImage(canvas, 0, 0);
  const s = c.width / W; const dn = st.dim === 0 ? "Overworld" : st.dim === -1 ? "Nether" : "The End";
  const txt = `Seed ${st.seed} · Java ${st.ver} · ${dn} · ${Math.round(st.cx)}, ${Math.round(st.cz)}`;
  let fs = 13; x.font = `600 ${fs * s}px sans-serif`; while (x.measureText(txt).width > c.width - 40 * s && fs > 7) { fs -= 0.5; x.font = `600 ${fs * s}px sans-serif`; } const w = x.measureText(txt).width + 20 * s; x.fillStyle = "rgba(10,14,22,.78)"; x.fillRect(8 * s, c.height - 34 * s, w, 26 * s); x.fillStyle = "#fff"; x.fillText(txt, 18 * s, c.height - 16 * s);
  c.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `seedmap-${st.seed}.png`; a.click(); toast("Picture saved"); }, "image/png");
};
$("share").onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast("Link copied"); } catch (e) { toast("Copy the link from the address bar"); } };

// ---------- popup ----------
let popFor = null;
function tap(px, py) {
  let best = null, bd = 26; for (const h of hits) { const d = Math.hypot(h.sx - px, h.sy - py); if (d < bd) { bd = d; best = h; } }
  const id = "pop" + Math.random(); const [wx, wz] = toWorld(px, py); const bid = biomeIdAt(wx, wz);
  if (best) popFor = { id, x: best.x, z: best.z, label: best.label, kd: best.kd, biome: "", sx: best.sx, sy: best.sy };
  else popFor = { id, x: Math.round(wx), z: Math.round(wz), label: "Location", kd: null, biome: bid >= 0 ? pretty(names[bid]) : "", sx: px, sy: py };
  if (best) META.postMessage({ t: "biomeAt", epoch: st.epoch, id, x: popFor.x, z: popFor.z, k: best.kd.k });
  fillPop();
}
function variantText(kd, v, vb) {
  const o = []; const bn = (vb2 => vb2)(window.__bn || "");
  const b = vb ? pretty(vb) : ""; const biomeTag = { village: { plains: "Plains", desert: "Desert", savanna: "Savanna", snowy_plains: "Snowy", taiga: "Taiga" } };
  if (!kd) return ""; if (kd.id === "village") { if (b) o.push(b[0].toUpperCase() + b.slice(1) + " village"); if (v & 1) o.push("zombie (abandoned)"); }
  else if (kd.id === "portal" || kd.id === "portal_n") { if (v & 2) o.push("giant"); if (v & 4) o.push("underground"); if (v & 8) o.push("air pocket"); }
  else if (kd && kd.id === "wreck") o.push(/beach/.test(bn) ? "Beached shipwreck" : "Ocean shipwreck");
  else if (kd && kd.id === "ruin") o.push(/warm|lukewarm/.test(bn) ? "Warm ocean ruin" : "Cold ocean ruin");
  else if (kd && kd.id === "igloo") { if (v & 16) o.push("has a basement"); }
  return o.join(", ");
}
function fillPop() {
  const p = popFor; if (!p) return; const el = $("pop"); el.hidden = false;
  const d = Math.round(Math.hypot(p.x - st.spawn[0], p.z - st.spawn[1])); const oth = st.dim === 0 ? `Nether ${Math.round(p.x / 8)}, ${Math.round(p.z / 8)}` : st.dim === -1 ? `Overworld ${p.x * 8}, ${p.z * 8}` : "";
  el.innerHTML = `<div class="ph">${p.kd ? '<canvas id="pic" width="30" height="30"></canvas>' : ""}<div><b>${p.label}</b>${p.vt ? `<small class="vt">${p.vt}</small>` : ""}<small>x ${p.x}, z ${p.z}${p.biome ? " &middot; " + p.biome : ""}</small><small>${oth ? oth + " &middot; " : ""}${d} blocks from ${st.dim === 0 ? "spawn" : "0, 0"}</small></div></div><div class="pb"><button data-a="tp">Copy /tp</button><button data-a="xz">Copy x z</button><button data-a="pin">${target && target.x === p.x && target.z === p.z ? "Unpin" : "Pin"}</button></div>`;
  if (p.kd) { const c = $("pic").getContext("2d"); const sp = sprite(p.kd.id, p.kd.color, 26, 1); c.drawImage(sp, 0, 0, 30, 30); }
  el.style.left = Math.min(Math.max(p.sx, 120), W - 120) + "px"; el.style.top = Math.max(p.sy, 190) + "px";
}
function closePop() { popFor = null; $("pop").hidden = true; }
$("pop").addEventListener("click", async (e) => {
  const a = e.target.dataset.a; if (!a || !popFor) return;
  if (a === "pin") { if (target && target.x === popFor.x && target.z === popFor.z) target = null; else target = { x: popFor.x, z: popFor.z }; dirty = true; fillPop(); return; }
  const pre = st.dim === -1 ? "/execute in minecraft:the_nether run tp @s " : st.dim === 1 ? "/execute in minecraft:the_end run tp @s " : "/tp @s "; const txt = a === "tp" ? `${pre}${popFor.x} ~ ${popFor.z}` : `${popFor.x} ${popFor.z}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied " + txt); } catch (err) { toast(txt); }
});
let tt; function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 1800); }

// ---------- panel ----------
const find = { open: false, tab: "layers", rows: {}, origin: null, qid: 0, bq: 0, biome: null, busy: false };
function drawIcon(kd, px) { const c = document.createElement("canvas"); c.width = c.height = px * 2; c.style.width = c.style.height = px + "px"; c.getContext("2d").drawImage(sprite(kd.id, kd.color, px * 2 - 4, 1), 0, 0, px * 2, px * 2); return c; }
function renderLayers(el) {
  const list = KINDS.filter((k) => k.d === st.dim);
  el.innerHTML = '<div class="lbar"><b>Tap to show or hide on the map</b><button data-all="1">All on</button><button data-all="0">All off</button></div><div class="lgrid"></div>';
  const grid = el.querySelector(".lgrid");
  for (const kd of list) {
    const ok = supported(kd); const b = document.createElement("button"); b.type = "button"; b.className = "lt" + (kd.on && ok ? " on" : "") + (ok ? "" : " na");
    b.appendChild(drawIcon(kd, 28)); const t = document.createElement("span"); t.textContent = kd.short; b.appendChild(t);
    if (!ok) { const sm = document.createElement("small"); sm.textContent = kd.since || "n/a"; b.appendChild(sm); }
    else if (kd.max && kd.max < 40) { const sm = document.createElement("small"); sm.textContent = "zoom in"; b.appendChild(sm); }
    b.onclick = () => { if (!ok) { toast(kd.label + " need Minecraft " + (kd.since || "a newer version").replace("+", " or newer")); return; } kd.on = !kd.on; b.classList.toggle("on", kd.on); dirty = true; lastView = ""; if (kd.id === "slime") slime = null; };
    grid.appendChild(b);
  }
  if (st.dim !== 0 && palette) {
    let lh = '<div class="lbar"><b>Biome colours</b></div><div class="legend">';
    for (const i of biomeList) lh += `<span class="lg"><i style="background:rgb(${palette[i * 3]},${palette[i * 3 + 1]},${palette[i * 3 + 2]})"></i>${pretty(names[i])}</span>`;
    if (st.dim === 1) lh += '<span class="lg"><i style="background:#070709;border:1px solid #fff5"></i>void (zoom in)</span>';
    el.insertAdjacentHTML("beforeend", lh + "</div>");
  }
  el.querySelectorAll("[data-all]").forEach((b) => (b.onclick = () => { const v = b.dataset.all === "1"; for (const kd of list) if (supported(kd)) kd.on = v; dirty = true; lastView = ""; renderPanel(); }));
}
let bioKey = "";
function renderBiomes(el) {
  const cnt = new Map(); let tot = 0;
  for (let j = 0; j < 14; j++) for (let i = 0; i < 14; i++) { const [wx, wz] = toWorld(((i + 0.5) / 14) * W, ((j + 0.5) / 14) * H); const id = biomeIdAt(wx, wz); if (id < 0) continue; cnt.set(id, (cnt.get(id) || 0) + 1); tot++; }
  const rows = [...cnt.entries()].sort((a, b) => b[1] - a[1]); const key = rows.map((r) => r[0] + ":" + r[1]).join() + "|" + st.hl;
  if (key === bioKey && el.dataset.tab === "bio") return; bioKey = key; el.dataset.tab = "bio";
  let h = `<div class="hint">Biomes on screen. Tap one to highlight it on the map, tap again to clear.</div>`;
  for (const [id, n] of rows) { const c = `rgb(${palette[id * 3]},${palette[id * 3 + 1]},${palette[id * 3 + 2]})`; h += `<button class="brow${st.hl === id ? " on" : ""}" data-b="${id}"><i style="background:${c}"></i>${pretty(names[id])}<em>${Math.round((n / tot) * 100)}%</em></button>`; }
  if (!rows.length) h += '<div class="hint">Loading...</div>';
  el.innerHTML = h;
  el.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { const id = +b.dataset.b; st.hl = st.hl === id ? -1 : id; rebuildBitmaps(); bioKey = ""; renderPanel(); }));
}
function setTab(t) {
  find.tab = t; find.open = t === "find"; document.querySelectorAll("#tabs button[data-tab]").forEach((x) => x.classList.toggle("on", x.dataset.tab === t));
  $("pbody").dataset.tab = ""; bioKey = ""; if (find.open) refreshFind(); renderPanel();
}
document.querySelectorAll("#tabs button[data-tab]").forEach((b) => (b.onclick = () => { if (document.body.classList.contains("min")) toggleMin(); setTab(b.dataset.tab); }));
function toggleMin() { closePop(); document.body.classList.toggle("min"); setTimeout(() => { resize(); lastView = ""; }, 30); }
$("collapse").onclick = toggleMin;
function updateDimUI() { document.querySelectorAll("#dims button").forEach((b) => b.classList.toggle("on", +b.dataset.dim === st.dim)); document.body.dataset.dim = st.dim; }
function setDim(d) {
  if (d === st.dim) return; const old = st.dim; let cx = st.cx, cz = st.cz, bpp = st.bpp;
  if (old === 0 && d === -1) { cx /= 8; cz /= 8; bpp /= 8; } else if (old === -1 && d === 0) { cx *= 8; cz *= 8; bpp *= 8; } else if (d === 1) { cx = 0; cz = 0; bpp = Math.min(bpp, 4); } else { cx = 0; cz = 0; }
  st.dim = d; st.hl = -1; st.cx = cx; st.cz = cz; st.bpp = clamp(bpp); setWorld(st.seed, st.ver, true); if (find.open) refreshFind();
}
document.querySelectorAll("#dims button").forEach((b) => (b.onclick = () => setDim(+b.dataset.dim)));

function maybeRefreshFind() { if (!find.origin) return refreshFind(); if (target && target.kind && find.rows[target.kind] && Math.hypot(target.x - st.cx, target.z - st.cz) < 150 * Math.max(1, st.bpp)) return; const d = Math.hypot(find.origin[0] - st.cx, find.origin[1] - st.cz); if (d > 700 * (st.dim === -1 ? 0.2 : 1) && !anim && !vel && ptrs.size === 0) refreshFind(); }
function refreshFind() {
  if (!palette) return; find.origin = [Math.round(st.cx), Math.round(st.cz)]; find.qid++; find.rows = {}; find.busy = true; find.stopped = false;
  const kinds = FIND_BY_DIM[st.dim].filter((id) => KBY[id].k !== undefined && supported(KBY[id])).map((id) => KBY[id].k);
  SEARCH.postMessage({ t: "nearest", epoch: st.epoch, qid: find.qid, kinds, x: find.origin[0], z: find.origin[1], n: 40, maxR: st.dim === 0 ? 40000 : 20000 });
  findRowFromStrongholds(); renderPanel(); setTimeout(() => (find.busy = false), 800);
}
function findRowFromStrongholds() {
  if (st.dim !== 0 || !find.origin || !strongholds.length) return; const [ox, oz] = find.origin;
  const list = strongholds.map((p) => ({ x: p[0], z: p[1], d: Math.round(Math.hypot(p[0] - ox, p[1] - oz)) })).sort((a, b) => a.d - b.d).slice(0, 40);
  find.rows.stronghold = { list, i: 0, partial: strongholds.length < 128 };
}
const compass = (dx, dz) => ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][Math.round(((Math.atan2(dz, dx) * 180) / Math.PI + 360) % 360 / 45) % 8];
const fmt = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + " km" : d + " m");
function renderPanel() {
  const el = $("pbody"); const sc = el.scrollTop;
  if (find.tab === "layers") renderLayers(el);
  else if (find.tab === "bio") { if (!palette) return; renderBiomes(el); }
  else if (find.tab === "find") renderFind(el);
  else if (find.tab === "seeds") renderSeeds(el);
  else renderSummary(el);
  if (find.tab !== "bio") el.dataset.tab = find.tab; el.scrollTop = sc;
}
function renderFind(el) {
  const o = find.origin || [Math.round(st.cx), Math.round(st.cz)];
  let h = `<div class="hint">Nearest to map centre (${o[0]}, ${o[1]}). Tap a row to fly there, tap again for the next one (nearest first, up to 40), or use the arrow for the previous.${Object.keys(find.rows).length < FIND_BY_DIM[st.dim].filter((i) => supported(KBY[i])).length && !find.stopped ? ' <button id="fstop" class="fstop">Stop</button>' : ""}</div>`;
  for (const id of FIND_BY_DIM[st.dim]) {
    const kd = KBY[id]; if (!supported(kd)) continue; const row = find.rows[id]; const it = row && row.list[row.i];
    const right = row ? (it ? `${fmt(it.d)} <i>${compass(it.x - o[0], it.z - o[1])}</i>${row.list.length > 1 ? ` <em>${row.i + 1}/${row.list.length}</em>` : ""}` : "none in range") : (find.stopped ? "stopped" : "searching...");
    h += `<div class="fwrap">${row && row.list.length > 1 ? `<button class="fprev" data-p="${id}" aria-label="Previous">&lsaquo;</button>` : ""}<button class="frow" data-k="${id}"><span class="fi" data-i="${id}"></span><b>${kd.one}</b><span class="fr">${right}</span></button></div>`;
  }
  h += `<div class="fbio"><b>Find a biome</b><div><select id="fbsel2"></select><button id="fbgo">Find</button></div>${find.biome ? (find.biome.none ? '<div class="hint">Not found within 12 km.</div>' : `<button class="frow" data-bio="1"><b>${pretty(names[find.biome.id])}</b><span class="fr">${fmt(find.biome.d)} <i>${compass(find.biome.x - o[0], find.biome.z - o[1])}</i></span></button>`) : ""}</div>`;
  el.innerHTML = h;
  el.querySelectorAll(".fi").forEach((s) => s.appendChild(drawIcon(KBY[s.dataset.i], 26)));
  el.querySelectorAll(".fprev").forEach((b) => (b.onclick = () => {
    const row = find.rows[b.dataset.p]; if (!row) return; row.i = (row.i - 1 + row.list.length) % row.list.length; const it = row.list[row.i]; target = { x: it.x, z: it.z, kind: b.dataset.p }; flyTo(it.x, it.z, Math.min(st.bpp, 6)); renderPanel();
  }));
  const fst = $("fstop"); if (fst) fst.onclick = () => { find.qid++; find.stopped = true; renderPanel(); };
  el.querySelectorAll(".frow[data-k]").forEach((b) => (b.onclick = () => {
    const row = find.rows[b.dataset.k]; if (!row || !row.list.length) return;
    if (target && target.kind === b.dataset.k) row.i = (row.i + 1) % row.list.length; const it = row.list[row.i]; target = { x: it.x, z: it.z, kind: b.dataset.k };
    flyTo(it.x, it.z, Math.min(st.bpp, 6)); renderPanel();
  }));
  const fs = $("fbsel2"); fs.innerHTML = $("fbsel").innerHTML; fs.value = String(find.biomeSel ?? (biomeList[0] ?? 1)); if (fs.selectedIndex < 0) fs.selectedIndex = 0; fs.onchange = () => (find.biomeSel = +fs.value);
  $("fbgo").onclick = () => { find.bq++; find.biome = null; find.biomeSel = +fs.value; SEARCH.postMessage({ t: "findBiome", epoch: st.epoch, qid: find.bq, id: +fs.value, x: o[0], z: o[1], maxR: 12000 }); el.querySelector(".fbio").insertAdjacentHTML("beforeend", '<div class="hint">Searching...</div>'); };
  const bb = el.querySelector("[data-bio]"); if (bb) bb.onclick = () => { target = { x: find.biome.x, z: find.biome.z, kind: "biome" }; flyTo(find.biome.x, find.biome.z, Math.min(st.bpp, 8)); };
}
const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]));
function near(list, sp) { let best = null, bd = 1e9; for (const p of list || []) { const d = Math.hypot(p[0] - sp[0], p[1] - sp[1]); if (d < bd) { bd = d; best = p; } } return best ? { p: best, d: Math.round(bd) } : null; }
function renderSummary(el) {
  if (st.dim !== 0) {
    const nether = st.dim === -1;
    el.innerHTML = `<div class="srow"><b>Dimension</b><span>${nether ? "The Nether" : "The End"}</span></div>
    <div class="srow"><b>Seed</b><span>${st.seed}</span></div>
    ${nether ? '<div class="srow"><b>Portal maths</b><span>Nether x,z = Overworld x,z / 8</span></div><div class="hint">The readout over the map shows the matching Overworld spot for the centre of the screen. Nether biomes are shown at height 64. Fortress and bastion icons mark the structure start chunk.</div>' : '<div class="srow"><b>Main island</b><span>centre 0, 0</span></div><div class="srow"><b>Dragon gateways</b><span>20, ring radius 96</span></div><div class="hint">At high zoom the map shows terrain height: black is void. When zoomed out the main island and the void share one biome, so only the exit portal icon marks the main island. Outer gateways and End cities only generate on the outer islands.</div>'}`;
    return;
  }
  renderScore(el);
}

// ---------- form ----------
$("seedform").addEventListener("submit", (e) => { e.preventDefault(); $("seed").blur(); setWorld(parseSeed($("seed").value), $("ver").value, false); });
$("ver").addEventListener("change", () => { if (st.dim === 1 && MC[$("ver").value] < 12) { st.dim = 0; st.cx = 0; st.cz = 0; } st.ver = $("ver").value; setWorld(st.seed, st.ver, true); });
$("dice").onclick = () => setWorld(randomSeed(), $("ver").value, false);

// ---------- boot ----------
resize();
const h = new URLSearchParams(location.hash.slice(1));
st.dim = [0, -1, 1].includes(+h.get("d")) ? +h.get("d") : 0;
if (h.get("l") !== null) { const on = new Set(h.get("l").split(".")); for (const kd of KINDS) kd.on = on.has(kd.id); }
const initSeed = h.get("s") || "-4172144997902289642", initVer = MC[h.get("v")] ? h.get("v") : "1.21.3";
let keep = false; if (h.get("x") !== null && h.get("b")) { st.cx = +h.get("x") || 0; st.cz = +h.get("z") || 0; st.bpp = clamp(+h.get("b") || 4); keep = true; }
setWorld(parseSeed(initSeed), initVer, keep); pendingView = keep;
updateDimUI(); renderPanel();
requestAnimationFrame(frame);

// ---------- Manhunt score ----------
function renderScore(el) {
  if (!score) { el.innerHTML = '<div class="hint">Working out the score...</div>'; return; }
  const sc = score, col = sc.total >= 75 ? "#5ee08a" : sc.total >= 55 ? "#c8e05e" : sc.total >= 35 ? "#e0b04a" : "#e0685c"; const r = sc.route;
  const walk = r ? Math.round(r.d / 5.6 / 60 * 10) / 10 : 0, nether = r ? Math.round((r.d / 8 / 5.6 + 40) / 60 * 10) / 10 : 0;
  let h = `<div class="scorehead"><div class="ring" style="--c:${col};--p:${sc.total}"><b>${sc.total}</b><small>/ 100</small></div><div><div class="slabel" style="color:${col}">${sc.label} Manhunt seed</div><div class="hint">Spawn ${sc.spawn[0]}, ${sc.spawn[1]}. Seed ${st.seed}</div></div></div>`;
  for (const w of sc.rows) h += w.na ? `<div class="srow"><b>${w.name}</b><span>${w.text}</span></div>` : `<div class="srow2"><div><b>${w.name}</b><span>${w.text}</span></div><i class="pts"><u style="width:${Math.round((w.pts / w.max) * 100)}%;background:${w.pts / w.max >= 0.7 ? "#5ee08a" : w.pts / w.max >= 0.35 ? "#e0b04a" : "#e0685c"}"></u><em>${w.pts}/${w.max}</em></i></div>`;
  if (r) h += `<div class="routebox"><b>Route to the nearest stronghold</b><div class="srow"><b>Straight line</b><span>${r.d >= 1000 ? (r.d / 1000).toFixed(2) + " km" : r.d + " m"}</span></div><div class="srow"><b>Water on the way</b><span>${r.water}% of the line</span></div><div class="srow"><b>Sprint on foot</b><span>about ${walk} min</span></div><div class="srow"><b>Via the Nether (portal travel)</b><span>about ${nether} min</span></div><button id="routebtn" class="bigbtn">${routeOn ? "Hide route on map" : "Show route on map"}</button><div class="hint">Yellow line is land, blue is water or river. Labels every 500 m. It is a straight line: it does not know about lava, ravines or mountains. Times assume 5.6 blocks per second and about 40 s at the portals.</div></div>`;
  h += `<div class="hint">How the score works: spawn terrain 15, village 15, ruined portal 15, portal beside village 10, stronghold 20, Nether fortress 15, bastion 10 (rescaled if the version lacks one). It only knows structure positions and surface biomes. It does not check iron, lava lakes, loot or village type, so treat it as a quick filter and not a guarantee.</div>`;
  el.innerHTML = h;
  const rb = $("routebtn"); if (rb) rb.onclick = () => { routeOn = !routeOn; dirty = true; if (routeOn) fitRoute(); renderPanel(); };
}
// ---------- Seed search ----------
const PRESETS = [["Manhunt friendly", "manhunt friendly seed"], ["Village next to portal", "village next to a ruined portal near spawn"], ["Temple + village at spawn", "desert temple and village at spawn"], ["Mansion near spawn", "woodland mansion within 600 blocks"]];
function stopSeedSearch(msg) { for (const w of SEEDW) w.postMessage({ t: "seedstop" }); seedUI.running = false; if (msg) seedUI.status = msg; updateSeedResults(); }
function startSeedSearch() {
  const c = parse(seedUI.text); seedUI.crit = c; stopSeedSearch(); if (c.error) { seedUI.status = c.error; seedUI.results = []; updateSeedResults(); return; }
  seedUI.id++; seedUI.results = []; seedUI.tested = 0; seedUI.running = true; seedUI.status = ""; seedUI.t0 = performance.now();
  for (const w of SEEDW) w.postMessage({ t: "seedsearch", id: seedUI.id, mc: MC[st.ver], crit: c }); updateSeedResults();
}
function renderSeeds(el) {
  if (el.dataset.tab !== "seeds") {
    el.innerHTML = `<div class="hint">Describe the seed you want in plain words. It tests random seeds for the version selected above (${$("ver").selectedOptions[0].textContent}).</div>
    <textarea id="sq" rows="2" placeholder="e.g. village next to a ruined portal near spawn" spellcheck="false"></textarea>
    <div class="chips2">${PRESETS.map((p, i) => `<button data-p="${i}">${p[0]}</button>`).join("")}</div>
    <button id="sgo" class="bigbtn"></button><div id="sunder"></div><div id="sstat" class="hint"></div><div id="sres"></div>`;
    const q = $("sq"); q.value = seedUI.text; q.oninput = () => (seedUI.text = q.value);
    el.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { seedUI.text = PRESETS[+b.dataset.p][1]; q.value = seedUI.text; startSeedSearch(); }));
    $("sgo").onclick = () => (seedUI.running ? stopSeedSearch("Stopped.") : startSeedSearch());
  }
  updateSeedResults();
}
function updateSeedResults() {
  if (find.tab !== "seeds" || !$("sgo")) return; $("sgo").textContent = seedUI.running ? "Stop" : "Search"; $("sgo").classList.toggle("stop", seedUI.running);
  const c = seedUI.crit; $("sunder").innerHTML = c && !c.error ? `<div class="hint">Looking for: ${describe(c).join("; ")}</div>` : "";
  const secs = Math.max(1, Math.round((performance.now() - seedUI.t0) / 1000));
  $("sstat").textContent = seedUI.status || (seedUI.tested ? `Checked ${seedUI.tested.toLocaleString()} seeds${seedUI.running ? " so far" : ""}, ${seedUI.results.length} found${seedUI.running ? ` (${Math.round(seedUI.tested / secs)}/s)` : ""}.` : "");
  const res = seedUI.results.slice().sort((a, b) => b.score.total - a.score.total); const box = $("sres");
  box.innerHTML = res.map((r, i) => `<button class="seedrow" data-i="${i}"><span class="sb" style="background:${r.score.total >= 75 ? "#1e5b36" : r.score.total >= 55 ? "#4a5b1e" : r.score.total >= 35 ? "#5b4f1e" : "#5b2323"}">${r.score.total}</span><span class="sd"><b>${r.seed}</b><small>${r.biome} spawn &middot; ${r.parts.join(" &middot; ")}</small></span></button>`).join("");
  box.querySelectorAll(".seedrow").forEach((b) => (b.onclick = () => { const r = res[+b.dataset.i]; setWorld(r.seed, st.ver, false); setTab("sum"); toast("Loaded seed " + r.seed); }));
}
