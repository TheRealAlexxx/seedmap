import { loadEngine } from "./engine.js";
import { check, score } from "./finder.js";
let E = null, epoch = 0, MC = 28, seedStr = "0", role = "tile", DIM = 0;
const BY = () => (DIM === -1 ? 64 : DIM === 1 ? 0 : 256);
const TS = 64;
const boot = loadEngine("engine.wasm").then((e) => { E = e; });
const structCache = new Map();
let shActive = false, shCount = 0;

function cellStructs(kind, cx, cz) {
  const key = kind + "|" + cx + "|" + cz; let v = structCache.get(key);
  if (!v) { const x0 = cx * 2048, z0 = cz * 2048; v = E.structs(kind, x0, z0, x0 + 2047, z0 + 2047, 600); structCache.set(key, v); if (structCache.size > 4000) structCache.clear(); }
  return v;
}
function nearest(kind, px, pz, n, maxR) {
  const c0x = Math.floor(px / 2048), c0z = Math.floor(pz / 2048); const found = [];
  const rmax = Math.ceil(maxR / 2048);
  for (let r = 0; r <= rmax; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      for (const p of cellStructs(kind, c0x + dx, c0z + dz)) found.push({ x: p[0], z: p[1], d: Math.hypot(p[0] - px, p[1] - pz) });
    }
    found.sort((a, b) => a.d - b.d);
    if (found.length >= n && found[n - 1].d <= r * 2048) break;
  }
  return found.slice(0, n).map((f) => ({ x: f.x, z: f.z, d: Math.round(f.d) }));
}
function findBiome(id, px, pz, maxR) {
  // spiral over 1024-block tiles at scale 16, pick nearest matching cell
  const span = 1024, c0x = Math.floor(px / span), c0z = Math.floor(pz / span); let best = null;
  const rmax = Math.ceil(maxR / span);
  for (let r = 0; r <= rmax; r++) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const tx = c0x + dx, tz = c0z + dz; const b = E.biomes(16, tx * 64, tz * 64, 64, 64, BY()); if (!b) continue;
      for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) if (b[j * 64 + i] === id) {
        const x = (tx * 64 + i) * 16 + 8, z = (tz * 64 + j) * 16 + 8; const d = Math.hypot(x - px, z - pz);
        if (!best || d < best.d) best = { x, z, d: Math.round(d) };
      }
    }
    if (best && best.d <= r * span) break;
  }
  return best;
}
async function shPump() {
  if (shActive) return; shActive = true;
  while (shActive && shCount < 128) {
    const e0 = epoch; const p = E.shNext();
    if (!p) break; if (e0 !== epoch) break; shCount++; postMessage({ t: "sh", epoch, p });
    await new Promise((r) => setTimeout(r, 0));
  }
  shActive = false;
}
let searchId = 0;
async function runSearch(m) {
  const id = m.id; E.init(m.mc, 0n, 0);
  for (const sc of m.crit.structs) if (!E.supported(sc.k)) { postMessage({ t: "seederr", id, msg: `${sc.label} does not generate in this Minecraft version` }); return; }
  const buf = new BigInt64Array(25);
  while (searchId === id) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < 25; i++) { const r = check(E, m.mc, buf[i], m.crit); if (r) { r.score = score(E, m.mc, buf[i]); postMessage({ t: "seedhit", id, r }); } }
    postMessage({ t: "seedprog", id, n: 25 }); await new Promise((r) => setTimeout(r, 0));
  }
}
onmessage = async (ev) => {
  await boot; const m = ev.data;
  if (m.t === "score") { postMessage({ t: "score", qid: m.qid, r: score(E, m.mc, BigInt(m.seed)) }); return; }
  if (m.t === "seedsearch") { searchId = m.id; runSearch(m); return; }
  if (m.t === "seedstop") { searchId = 0; return; }
  if (m.t === "seed") {
    epoch = m.epoch; MC = m.mc; role = m.role; DIM = m.dim || 0; structCache.clear(); E.init(MC, BigInt(m.seed), DIM);
    if (role === "meta") {
      const names = []; for (let i = 0; i < 256; i++) names.push(E.name(i));
      const cols = []; for (let i = 0; i < 256; i++) cols.push(E.color(i));
      const supp = []; for (let k = 0; k <= 21; k++) if (E.supported(k)) supp.push(k);
      const sp = DIM === 0 ? E.spawn() : [0, 0]; postMessage({ t: "init", epoch, sp, names, cols, supp });
      if (DIM === 0) {
        const R = 2000, sum = {}; for (const k of [0, 1]) sum[k] = E.structs(k, sp[0] - R, sp[1] - R, sp[0] + R, sp[1] + R, 400);
        postMessage({ t: "summary", epoch, sp, sum, biome: E.name(E.biomeAt(sp[0], 256, sp[1])) });
        shActive = false; shCount = 0; E.shReset(); setTimeout(shPump, 0);
      } else if (DIM === 1) postMessage({ t: "gates", epoch, p: E.gateways() });
    }
  } else if (m.t === "tile") {
    if (m.epoch !== epoch) { postMessage({ t: "tile", epoch: m.epoch, s: m.s, tx: m.tx, tz: m.tz, skip: true }); return; }
    const ids = new Uint8Array(TS * TS); let hs = null;
    if (DIM === 0 && m.s === 4 && MC >= 22) {
      const r = E.hmap(m.tx * TS - 1, m.tz * TS - 1, TS + 2, TS + 2);
      if (r) { hs = new Float32Array(r.ys); for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) ids[j * TS + i] = r.ids[(j + 1) * (TS + 2) + i + 1] & 255; }
    }
    if (DIM === 1 && (m.s === 1 || m.s === 4) && MC >= 12) {
      const r = E.endHeight(m.tx * TS - 1, m.tz * TS - 1, TS + 2, TS + 2, m.s);
      const b = E.biomes(m.s, m.tx * TS, m.tz * TS, TS, TS, 0);
      if (r && b) { hs = r; for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) ids[j * TS + i] = r[(j + 1) * (TS + 2) + i + 1] > 0 ? b[j * TS + i] & 255 : 255; }
    }
    else if (DIM === 1 && m.s === 16 && MC >= 12) {
      const W2 = 132, r = E.endHeight(m.tx * 128 - 2, m.tz * 128 - 2, W2, W2, 8);
      const b = E.biomes(16, m.tx * TS, m.tz * TS, TS, TS, 0);
      if (r && b) { hs = new Float32Array((TS + 2) * (TS + 2)); for (let j = 0; j < TS + 2; j++) for (let i = 0; i < TS + 2; i++) hs[j * (TS + 2) + i] = r[(2 * j) * W2 + 2 * i];
        for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) ids[j * TS + i] = hs[(j + 1) * (TS + 2) + i + 1] > 0 ? b[j * TS + i] & 255 : 255; }
    }
    if (!hs) { const b = E.biomes(m.s, m.tx * TS, m.tz * TS, TS, TS, BY()); if (b) for (let i = 0; i < b.length; i++) ids[i] = b[i] & 255; }
    const tr = [ids.buffer]; if (hs) tr.push(hs.buffer);
    postMessage({ t: "tile", epoch, s: m.s, tx: m.tx, tz: m.tz, ids, hs }, tr);
  } else if (m.t === "structs") {
    postMessage({ t: "structs", epoch, kind: m.kind, cx: m.cx, cz: m.cz, pts: cellStructs(m.kind, m.cx, m.cz) });
  } else if (m.t === "slime") {
    const a = E.slime(m.cx0, m.cz0, m.w, m.h); postMessage({ t: "slime", epoch, cx0: m.cx0, cz0: m.cz0, w: m.w, h: m.h, a }, a ? [a.buffer] : []);
  } else if (m.t === "biomeAt") {
    postMessage({ t: "biomeAt", epoch, id: m.id, x: m.x, z: m.z, name: E.name(E.biomeAt(m.x, BY(), m.z)), v: m.k === undefined ? 0 : E.variant(m.k, m.x, m.z), vb: m.k === undefined ? "" : (() => { const v = E.variant(m.k, m.x, m.z) >> 8; return v ? E.name(v - 1) : ""; })() });
  } else if (m.t === "nearest") {
    const out = {}; for (const k of m.kinds) { out[k] = nearest(k, m.x, m.z, m.n || 1, m.maxR || 40000); postMessage({ t: "nearest", epoch, qid: m.qid, kind: k, list: out[k] }); }
    postMessage({ t: "nearestDone", epoch, qid: m.qid });
  } else if (m.t === "findBiome") {
    postMessage({ t: "foundBiome", epoch, qid: m.qid, id: m.id, r: findBiome(m.id, m.x, m.z, m.maxR || 12000) });
  }
};
