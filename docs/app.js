import { MC } from "./engine.js";
import { sprite } from "./icons.js";

const $ = (id) => document.getElementById(id);
const canvas = $("map"), ctx = canvas.getContext("2d");

const KINDS = [
  { k: 0, id: "village", label: "Villages", one: "Village", color: "#e8b04a", on: true },
  { k: 1, id: "portal", label: "Ruined portals", one: "Ruined portal", color: "#b07cf5", on: true },
  { id: "stronghold", label: "Strongholds", one: "Stronghold", color: "#5ee08a", on: true, special: true },
  { id: "spawn", label: "Spawn", one: "World spawn", color: "#ffffff", on: true, special: true },
  { id: "slime", label: "Slime chunks", one: "Slime chunk", color: "#7dff7d", on: false, special: true, layer: true },
  { k: 10, id: "outpost", label: "Outposts", one: "Pillager outpost", color: "#e0685c", on: false },
  { k: 9, id: "mansion", label: "Mansions", one: "Woodland mansion", color: "#a5704a", on: false },
  { k: 8, id: "monument", label: "Monuments", one: "Ocean monument", color: "#4fc3d9", on: false },
  { k: 11, id: "city", label: "Ancient cities", one: "Ancient city", color: "#46c1c9", on: false },
  { k: 12, id: "trial", label: "Trial chambers", one: "Trial chambers", color: "#e0a45f", on: false },
  { k: 2, id: "desert", label: "Desert temples", one: "Desert temple", color: "#e0c070", on: false },
  { k: 3, id: "jungle", label: "Jungle temples", one: "Jungle temple", color: "#58b85c", on: false },
  { k: 4, id: "hut", label: "Witch huts", one: "Witch hut", color: "#8a6ad0", on: false },
  { k: 5, id: "igloo", label: "Igloos", one: "Igloo", color: "#bfe3f5", on: false },
  { k: 7, id: "wreck", label: "Shipwrecks", one: "Shipwreck", color: "#b08a5a", on: false },
  { k: 15, id: "treasure", label: "Buried treasure", one: "Buried treasure", color: "#e0b04a", on: false },
  { k: 17, id: "well", label: "Desert wells", one: "Desert well", color: "#6ab0e0", on: false },
  { k: 6, id: "ruin", label: "Ocean ruins", one: "Ocean ruin", color: "#6aa6d6", on: false },
];
const KBY = Object.fromEntries(KINDS.map((k) => [k.id, k]));
const KBYK = Object.fromEntries(KINDS.filter((k) => k.k !== undefined).map((k) => [k.k, k]));
const FIND_ORDER = ["village", "portal", "stronghold", "outpost", "mansion", "monument", "city", "trial", "desert", "jungle", "hut", "igloo", "wreck", "ruin", "treasure", "well"];
const TS = 64, CELL = 2048;
const SCALES = [1, 4, 16, 64, 256];

const st = { seed: "0", ver: "1.21", cx: 0, cz: 0, bpp: 4, epoch: 0, spawn: [0, 0], hl: -1 };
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
  tiles.forEach((v) => v.bmp && v.bmp.close()); tiles = new Map(); inflight = new Set(); structs = new Map(); pendS = new Set(); strongholds = []; summary = null; target = null; slime = null; slimePend = false; tileQueue = [];
  find.rows = {}; find.origin = null; find.biome = null;
  $("seed").value = seed; $("ver").value = ver;
  idleTile.length = 0;
  for (const w of pool) { w.postMessage({ t: "seed", epoch: st.epoch, seed, mc: MC[ver], role: w.role }); if (w.role === "tile") idleTile.push(w); }
  if (!keepView) { st.cx = 0; st.cz = 0; st.bpp = 2; }
  pendingView = keepView; anim = null; closePop(); renderPanel(); dirty = true; lastView = "";
}

// ---------- palette ----------
const RULES = [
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
let biomeList = [];
function buildPalette(nm, cols) {
  names = nm; palette = new Uint8ClampedArray(256 * 3); water = new Uint8Array(256); biomeList = [];
  for (let i = 0; i < 256; i++) {
    let r = (cols[i] >> 16) & 255, g = (cols[i] >> 8) & 255, b = cols[i] & 255;
    const rule = RULES.find((q) => nm[i].includes(q[0])); if (rule) [r, g, b] = hex(rule[1]);
    palette[i * 3] = r; palette[i * 3 + 1] = g; palette[i * 3 + 2] = b;
    water[i] = /ocean|river/.test(nm[i]) ? 1 : 0;
    if (!NONOVER.test(nm[i])) biomeList.push(i);
  }
  const dup = new Set(); biomeList = biomeList.filter((i) => { const n = nm[i]; if (dup.has(n)) return false; dup.add(n); return true; }).sort((a, b) => nm[a].localeCompare(nm[b]));
  const sel = $("hlsel"); sel.innerHTML = '<option value="-1">Highlight biome: off</option>' + biomeList.map((i) => `<option value="${i}">${pretty(nm[i])}</option>`).join("");
  sel.value = String(st.hl); const fs = $("fbsel"); fs.innerHTML = biomeList.map((i) => `<option value="${i}">${pretty(nm[i])}</option>`).join("");
}
const pretty = (n) => (n || "").replace(/_/g, " ");

function colorize(t) {
  const out = new Uint32Array(TS * TS), px = new Uint8ClampedArray(out.buffer);
  const { ids, hs } = t, hl = st.hl;
  for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
    const k = j * TS + i, id = ids[k]; let r = palette[id * 3], g = palette[id * 3 + 1], b = palette[id * 3 + 2];
    if (hs && !water[id]) {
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
  if (m.epoch !== undefined && m.epoch !== st.epoch) { if (m.t === "tile" && !m.skip) { /* stale */ } if (m.t === "tile") { inflight.delete(`${m.s}|${m.tx}|${m.tz}`); if (w.role === "tile") { pushIdle(w); pumpTiles(); } } return; }
  switch (m.t) {
    case "init": buildPalette(m.names, m.cols); st.spawn = m.sp; if (!pendingView) { st.cx = m.sp[0]; st.cz = m.sp[1]; } rebuildBitmaps(); dirty = true; break;
    case "tile": {
      const key = `${m.s}|${m.tx}|${m.tz}`; inflight.delete(key); pushIdle(w);
      if (!m.skip && palette) { const t = { ids: m.ids, hs: m.hs, bmp: null, s: m.s, ts: performance.now() }; tiles.set(key, t); createImageBitmap(colorize(t)).then((b) => { if (m.epoch !== st.epoch) { b.close(); return; } t.bmp = b; dirty = true; }); trimTiles(); }
      pumpTiles(); break;
    }
    case "structs": structs.set(`${m.kind}|${m.cx}|${m.cz}`, m.pts); pendS.delete(`${m.kind}|${m.cx}|${m.cz}`); dirty = true; break;
    case "sh": strongholds.push(m.p); dirty = true; if (find.open) findRowFromStrongholds(); renderPanel(); break;
    case "summary": summary = m; renderPanel(); break;
    case "slime": slime = { cx0: m.cx0, cz0: m.cz0, w: m.w, h: m.h, a: m.a }; slimePend = false; dirty = true; break;
    case "biomeAt": if (popFor && popFor.id === m.id) { popFor.biome = pretty(m.name); fillPop(); } break;
    case "nearest": if (m.qid === find.qid) { find.rows[KBYK[m.kind].id] = { list: m.list, i: 0 }; renderPanel(); } break;
    case "foundBiome": if (m.qid === find.bq) { find.biome = m.r ? { ...m.r, id: m.id } : { none: true, id: m.id }; renderPanel(); } break;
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
function resize() { dpr = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); dirty = true; }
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
    for (const kd of KINDS) if (kd.on && kd.k !== undefined) for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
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
  if (KBY.slime.on && st.bpp <= 3 && !slimePend) {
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
  if (KBY.slime.on && slime && slime.a && st.bpp <= 3) {
    ctx.fillStyle = "rgba(90,235,90,.42)";
    for (let j = 0; j < slime.h; j++) for (let i = 0; i < slime.w; i++) if (slime.a[j * slime.w + i]) {
      const [x, y] = toScreen((slime.cx0 + i) * 16, (slime.cz0 + j) * 16); const p = 16 / st.bpp;
      if (x < -p || y < -p || x > W || y > H) continue; ctx.fillRect(x, y, p, p);
    }
  }
  drawGrid(wx0, wz0, wx1, wz1);
  hits = [];
  const small = st.bpp > 14, size = small ? 20 : 28;
  const mark = (kd, x, z, label, nodeData) => {
    const [sx, sy] = toScreen(x, z); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) return;
    const sp = sprite(kd.id, kd.color, size, dpr); const o = sp.width / dpr; ctx.drawImage(sp, sx - o / 2, sy - o / 2, o, o);
    hits.push({ sx, sy, kd, x, z, label });
  };
  if (st.bpp <= 40) {
    const cx0 = Math.floor(wx0 / CELL), cx1 = Math.floor(wx1 / CELL), cz0 = Math.floor(wz0 / CELL), cz1 = Math.floor(wz1 / CELL);
    for (const kd of KINDS) if (kd.on && kd.k !== undefined) for (let cz = cz0 - 0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
      const pts = structs.get(`${kd.k}|${cx}|${cz}`); if (pts) for (const p of pts) mark(kd, p[0], p[1], kd.one);
    }
  }
  if (KBY.stronghold.on) for (const p of strongholds) mark(KBY.stronghold, p[0], p[1], "Stronghold");
  if (KBY.spawn.on) mark(KBY.spawn, st.spawn[0], st.spawn[1], "World spawn");
  drawTarget();
  const id = biomeIdAt(st.cx, st.cz); const cs = `${Math.round(st.cx)}, ${Math.round(st.cz)}`; if (cs !== $("coords").textContent) $("coords").textContent = cs;
  const bn = id >= 0 ? pretty(names[id]) : ""; if (bn !== $("biome").textContent) $("biome").textContent = bn;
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
setInterval(() => { history.replaceState(null, "", `#s=${st.seed}&v=${st.ver}&x=${Math.round(st.cx)}&z=${Math.round(st.cz)}&b=${st.bpp.toFixed(2)}`); if (find.open && !find.busy) maybeRefreshFind(); }, 700);

function flyTo(x, z, bpp) {
  const nb = bpp || st.bpp; let dz = 0;
  if (find.open) { const top = $("panel").getBoundingClientRect().top; const fy = (110 + top) / 2; dz = (H / 2 - fy) * nb; }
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
const clamp = (b) => Math.min(150, Math.max(0.2, b));
function zoomAt(f, px, py) { const [wx, wz] = toWorld(px, py); st.bpp = clamp(st.bpp * f); st.cx = wx - (px - W / 2) * st.bpp; st.cz = wz - (py - H / 2) * st.bpp; dirty = true; closePop(); }
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
canvas.addEventListener("dblclick", (e) => { const [wx, wz] = toWorld(e.clientX, e.clientY); flyTo(wx, wz, clamp(st.bpp * 0.5)); });
$("zin").onclick = () => flyTo(st.cx, st.cz, clamp(st.bpp * 0.5)); $("zout").onclick = () => flyTo(st.cx, st.cz, clamp(st.bpp * 2));
$("home").onclick = () => flyTo(st.spawn[0], st.spawn[1], Math.min(st.bpp, 4));
$("share").onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast("Link copied"); } catch (e) { toast("Copy the link from the address bar"); } };

// ---------- popup ----------
let popFor = null;
function tap(px, py) {
  let best = null, bd = 26; for (const h of hits) { const d = Math.hypot(h.sx - px, h.sy - py); if (d < bd) { bd = d; best = h; } }
  const id = "pop" + Math.random(); const [wx, wz] = toWorld(px, py); const bid = biomeIdAt(wx, wz);
  if (best) popFor = { id, x: best.x, z: best.z, label: best.label, kd: best.kd, biome: "", sx: best.sx, sy: best.sy };
  else popFor = { id, x: Math.round(wx), z: Math.round(wz), label: "Location", kd: null, biome: bid >= 0 ? pretty(names[bid]) : "", sx: px, sy: py };
  if (best) META.postMessage({ t: "biomeAt", epoch: st.epoch, id, x: popFor.x, z: popFor.z });
  fillPop();
}
function fillPop() {
  const p = popFor; if (!p) return; const el = $("pop"); el.hidden = false;
  const d = Math.round(Math.hypot(p.x - st.spawn[0], p.z - st.spawn[1]));
  el.innerHTML = `<div class="ph">${p.kd ? '<canvas id="pic" width="30" height="30"></canvas>' : ""}<div><b>${p.label}</b><small>x ${p.x}, z ${p.z}${p.biome ? " &middot; " + p.biome : ""}</small><small>${d} blocks from spawn</small></div></div><div class="pb"><button data-a="tp">Copy /tp</button><button data-a="xz">Copy x z</button><button data-a="pin">${target && target.x === p.x && target.z === p.z ? "Unpin" : "Pin"}</button></div>`;
  if (p.kd) { const c = $("pic").getContext("2d"); const sp = sprite(p.kd.id, p.kd.color, 26, 1); c.drawImage(sp, 0, 0, 30, 30); }
  el.style.left = Math.min(Math.max(p.sx, 120), W - 120) + "px"; el.style.top = Math.max(p.sy, 190) + "px";
}
function closePop() { popFor = null; $("pop").hidden = true; }
$("pop").addEventListener("click", async (e) => {
  const a = e.target.dataset.a; if (!a || !popFor) return;
  if (a === "pin") { if (target && target.x === popFor.x && target.z === popFor.z) target = null; else target = { x: popFor.x, z: popFor.z }; dirty = true; fillPop(); return; }
  const txt = a === "tp" ? `/tp @s ${popFor.x} ~ ${popFor.z}` : `${popFor.x} ${popFor.z}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied " + txt); } catch (err) { toast(txt); }
});
let tt; function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 1800); }

// ---------- chips ----------
function renderChips() {
  $("chips").innerHTML = "";
  for (const kd of KINDS) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (kd.on ? " on" : "");
    const c = document.createElement("canvas"); c.width = c.height = 40; c.style.width = c.style.height = "20px"; c.getContext("2d").drawImage(sprite(kd.id, kd.color, 36, 1), 0, 0, 40, 40);
    b.appendChild(c); b.appendChild(document.createTextNode(kd.label));
    b.onclick = () => { kd.on = !kd.on; b.classList.toggle("on", kd.on); dirty = true; lastView = ""; if (kd.id === "slime") slime = null; }; $("chips").appendChild(b);
  }
}

// ---------- Find / panel ----------
const find = { open: false, tab: "find", rows: {}, origin: null, qid: 0, bq: 0, biome: null, busy: false };
$("sheetbtn").onclick = () => { find.open = !find.open; $("panel").hidden = !find.open; $("sheetbtn").classList.toggle("open", find.open); if (find.open) { refreshFind(); } renderPanel(); };
document.querySelectorAll("#tabs button").forEach((b) => (b.onclick = () => { find.tab = b.dataset.tab; document.querySelectorAll("#tabs button").forEach((x) => x.classList.toggle("on", x === b)); renderPanel(); }));
function maybeRefreshFind() { if (!find.origin) return refreshFind(); const d = Math.hypot(find.origin[0] - st.cx, find.origin[1] - st.cz); if (d > 700 && !anim && !vel && ptrs.size === 0) refreshFind(); }
function refreshFind() {
  if (!palette) return; find.origin = [Math.round(st.cx), Math.round(st.cz)]; find.qid++; find.rows = {}; find.busy = true;
  const kinds = FIND_ORDER.filter((id) => KBY[id].k !== undefined).map((id) => KBY[id].k);
  SEARCH.postMessage({ t: "nearest", epoch: st.epoch, qid: find.qid, kinds, x: find.origin[0], z: find.origin[1], n: 3, maxR: 40000 });
  findRowFromStrongholds(); renderPanel(); setTimeout(() => (find.busy = false), 800);
}
function findRowFromStrongholds() {
  if (!find.origin || !strongholds.length) return; const [ox, oz] = find.origin;
  const list = strongholds.map((p) => ({ x: p[0], z: p[1], d: Math.round(Math.hypot(p[0] - ox, p[1] - oz)) })).sort((a, b) => a.d - b.d).slice(0, 3);
  find.rows.stronghold = { list, i: 0, partial: strongholds.length < 128 };
}
const compass = (dx, dz) => ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][Math.round(((Math.atan2(dz, dx) * 180) / Math.PI + 360) % 360 / 45) % 8];
const fmt = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + " km" : d + " m");
function renderPanel() {
  const el = $("pbody"); if (!find.open) return;
  if (find.tab === "find") {
    const o = find.origin || [Math.round(st.cx), Math.round(st.cz)];
    let h = `<div class="hint">Nearest to map centre (${o[0]}, ${o[1]}). Tap a row to fly there, tap again for the next one.</div>`;
    for (const id of FIND_ORDER) {
      const kd = KBY[id], row = find.rows[id]; const it = row && row.list[row.i];
      const right = row ? (it ? `${fmt(it.d)} <i>${compass(it.x - o[0], it.z - o[1])}</i>${row.list.length > 1 ? ` <em>${row.i + 1}/${row.list.length}</em>` : ""}` : "none in range") : "searching...";
      h += `<button class="frow" data-k="${id}"><span class="fi" data-i="${id}"></span><b>${kd.one}</b><span class="fr">${right}</span></button>`;
    }
    h += `<div class="fbio"><b>Find a biome</b><div><select id="fbsel2"></select><button id="fbgo">Find</button></div>${find.biome ? (find.biome.none ? '<div class="hint">Not found within 12 km.</div>' : `<button class="frow" data-bio="1"><b>${pretty(names[find.biome.id])}</b><span class="fr">${fmt(find.biome.d)} <i>${compass(find.biome.x - o[0], find.biome.z - o[1])}</i></span></button>`) : ""}</div>`;
    el.innerHTML = h;
    el.querySelectorAll(".fi").forEach((s) => { const kd = KBY[s.dataset.i]; const c = document.createElement("canvas"); c.width = c.height = 52; c.style.width = c.style.height = "26px"; c.getContext("2d").drawImage(sprite(kd.id, kd.color, 48, 1), 0, 0, 52, 52); s.appendChild(c); });
    el.querySelectorAll(".frow[data-k]").forEach((b) => (b.onclick = () => {
      const row = find.rows[b.dataset.k]; if (!row || !row.list.length) return; const kd = KBY[b.dataset.k];
      if (target && target.kind === b.dataset.k) row.i = (row.i + 1) % row.list.length; const it = row.list[row.i]; target = { x: it.x, z: it.z, kind: b.dataset.k };
      flyTo(it.x, it.z, Math.min(st.bpp, 6)); renderPanel();
    }));
    const fs = $("fbsel2"); fs.innerHTML = $("fbsel").innerHTML; fs.value = String(find.biomeSel ?? (biomeList[0] ?? 1)); fs.onchange = () => (find.biomeSel = +fs.value);
    $("fbgo").onclick = () => { find.bq++; find.biome = null; find.biomeSel = +fs.value; SEARCH.postMessage({ t: "findBiome", epoch: st.epoch, qid: find.bq, id: +fs.value, x: o[0], z: o[1], maxR: 12000 }); el.querySelector(".fbio").insertAdjacentHTML("beforeend", '<div class="hint">Searching...</div>'); };
    const bb = el.querySelector("[data-bio]"); if (bb) bb.onclick = () => { target = { x: find.biome.x, z: find.biome.z, kind: "biome" }; flyTo(find.biome.x, find.biome.z, Math.min(st.bpp, 8)); };
  } else renderSummary(el);
}
const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]));
function near(list, sp) { let best = null, bd = 1e9; for (const p of list || []) { const d = Math.hypot(p[0] - sp[0], p[1] - sp[1]); if (d < bd) { bd = d; best = p; } } return best ? { p: best, d: Math.round(bd) } : null; }
function renderSummary(el) {
  if (!summary) { el.innerHTML = '<div class="hint">Working it out...</div>'; return; }
  const sp = summary.sp, v = near(summary.sum[0], sp), r = near(summary.sum[1], sp), s = near(strongholds, sp);
  const water = /ocean|river|beach/.test(summary.biome); let score = 0; if (v && v.d <= 400) score++; if (r && r.d <= 400) score++; if (!water) score++; if (s && s.d <= 1600) score++;
  const tag = score >= 4 ? ["Looks good", "good"] : score >= 3 ? ["Decent", "ok"] : ["Meh", "bad"];
  const row = (n, o) => `<div class="srow"><b>${n}</b>${o ? `<span>${fmt(o.d)} <button class="lnk" data-go="${o.p[0]},${o.p[1]}">show</button></span>` : "<span>none within 2 km</span>"}</div>`;
  el.innerHTML = `<div class="srow"><b>Manhunt check</b><span class="tag ${tag[1]}">${tag[0]}</span></div>
  <div class="srow"><b>Spawn</b><span>${sp[0]}, ${sp[1]} &middot; ${pretty(summary.biome)}</span></div>${row("Nearest village", v)}${row("Nearest ruined portal", r)}
  ${s ? row("Nearest stronghold", s) : '<div class="srow"><b>Nearest stronghold</b><span>finding...</span></div>'}
  <div class="srow"><b>Villages / portals within 2 km</b><span>${summary.sum[0].length} / ${summary.sum[1].length}</span></div>
  <div class="hint">Rough guide from spawn. It does not check lava, iron or caves. Java worldgen by cubiomes (MIT). Structure icons mark the chunk the game picks, so the building can sit up to a chunk away.</div>`;
  el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { const [x, z] = b.dataset.go.split(",").map(Number); target = { x, z }; flyTo(x, z, Math.min(st.bpp, 6)); }));
}

// ---------- form ----------
$("seedform").addEventListener("submit", (e) => { e.preventDefault(); $("seed").blur(); setWorld(parseSeed($("seed").value), $("ver").value, false); });
$("ver").addEventListener("change", () => setWorld(st.seed, $("ver").value, true));
$("dice").onclick = () => setWorld(randomSeed(), $("ver").value, false);
$("hlsel").onchange = () => { st.hl = +$("hlsel").value; rebuildBitmaps(); };

// ---------- boot ----------
renderChips(); resize();
const h = new URLSearchParams(location.hash.slice(1));
const initSeed = h.get("s") || "-4172144997902289642", initVer = MC[h.get("v")] ? h.get("v") : "1.21.3";
let keep = false; if (h.get("x") !== null && h.get("b")) { st.cx = +h.get("x") || 0; st.cz = +h.get("z") || 0; st.bpp = clamp(+h.get("b") || 4); keep = true; }
setWorld(parseSeed(initSeed), initVer, keep); pendingView = keep;
requestAnimationFrame(frame);
