import { MC } from "./engine.js";

const $ = (id) => document.getElementById(id);
const canvas = $("map"), ctx = canvas.getContext("2d");
const KINDS = [
  { k: 0, id: "village", label: "Villages", icon: "\u{1F3D8}\uFE0F", color: "#e8b04a", on: true },
  { k: 1, id: "portal", label: "Ruined portals", icon: "\u{1F300}", color: "#a46cf0", on: true },
  { id: "stronghold", label: "Strongholds", icon: "\u{1F441}\uFE0F", color: "#5ee08a", on: true, special: true },
  { id: "spawn", label: "Spawn", icon: "\u{1F3E0}", color: "#ffffff", on: true, special: true },
  { k: 10, id: "outpost", label: "Outposts", icon: "\u{1F5E1}\uFE0F", color: "#d96b5f", on: false },
  { k: 9, id: "mansion", label: "Mansions", icon: "\u{1F3DA}\uFE0F", color: "#8a5a3c", on: false },
  { k: 8, id: "monument", label: "Monuments", icon: "\u{1F531}", color: "#4fc3d9", on: false },
  { k: 11, id: "city", label: "Ancient cities", icon: "\u{1F480}", color: "#46c1c9", on: false },
  { k: 12, id: "trial", label: "Trial chambers", icon: "\u{1F5DD}\uFE0F", color: "#d9a35f", on: false },
  { k: 2, id: "desert", label: "Desert temples", icon: "\u{1F3DC}\uFE0F", color: "#e0c070", on: false },
  { k: 3, id: "jungle", label: "Jungle temples", icon: "\u{1F33F}", color: "#58b85c", on: false },
  { k: 4, id: "hut", label: "Witch huts", icon: "\u{1F9D9}", color: "#6a8a4a", on: false },
  { k: 5, id: "igloo", label: "Igloos", icon: "\u{1F9CA}", color: "#bfe3f5", on: false },
  { k: 7, id: "wreck", label: "Shipwrecks", icon: "\u{1F6A2}", color: "#9a7b55", on: false },
  { k: 6, id: "ruin", label: "Ocean ruins", icon: "\u{1F3FA}", color: "#6aa6d6", on: false },
];
const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k]));
const SCALES = [1, 4, 16, 64, 256];
const TS = 64, CELL = 2048;

const st = { seed: "0", ver: "1.21", cx: 0, cz: 0, bpp: 4, epoch: 0, spawn: [0, 0] };
let tiles = new Map(), structs = new Map(), strongholds = [], summary = null;
let dirty = true, W = 0, H = 0, dpr = 1, hits = [];

const worker = new Worker("worker.js", { type: "module" });

// ---------- seed handling ----------
function javaHash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return h; }
function parseSeed(t) {
  t = t.trim(); if (!t) return randomSeed();
  if (/^-?\d+$/.test(t)) { try { return BigInt.asIntN(64, BigInt(t)).toString(); } catch (e) {} }
  return String(javaHash(t));
}
function randomSeed() { const a = new BigUint64Array(1); crypto.getRandomValues(a); return BigInt.asIntN(64, a[0]).toString(); }

function setWorld(seed, ver, keepView) {
  st.seed = seed; st.ver = ver; st.epoch++;
  tiles.forEach((v) => v.bmp && v.bmp.close && v.bmp.close()); tiles = new Map(); structs = new Map(); strongholds = []; summary = null;
  $("seed").value = seed; $("ver").value = ver;
  worker.postMessage({ t: "seed", epoch: st.epoch, seed, mc: MC[ver] });
  if (!keepView) { st.cx = 0; st.cz = 0; st.bpp = 4; }
  closePop(); renderSheet(); dirty = true;
}

worker.onmessage = (ev) => {
  const m = ev.data; if (m.epoch !== undefined && m.epoch !== st.epoch) return;
  if (m.t === "tile") {
    const key = `${m.s}|${m.tx}|${m.tz}`;
    const img = new ImageData(new Uint8ClampedArray(m.buf), TS, TS);
    createImageBitmap(img).then((bmp) => {
      if (m.epoch !== st.epoch) { bmp.close(); return; }
      tiles.set(key, { bmp, t: performance.now() }); evict(); dirty = true;
    });
  } else if (m.t === "structs") {
    structs.set(`${m.kind}|${m.cx}|${m.cz}`, m.pts); dirty = true;
  } else if (m.t === "sh") { strongholds.push(m.p); dirty = true; renderSheet(); }
  else if (m.t === "spawn") {
    st.spawn = m.sp; if (!urlViewApplied) { st.cx = m.sp[0]; st.cz = m.sp[1]; } urlViewApplied = false; dirty = true;
  } else if (m.t === "summary") { summary = m; renderSheet(); }
  else if (m.t === "biomeAt") {
    if (m.id === "center") $("biome").textContent = pretty(m.name);
    else if (popFor && popFor.id === m.id) { popFor.biome = pretty(m.name); fillPop(); }
  }
};
let urlViewApplied = false;
function evict() { if (tiles.size > 700) { const arr = [...tiles.entries()].sort((a, b) => a[1].t - b[1].t); for (let i = 0; i < 150; i++) { arr[i][1].bmp.close(); tiles.delete(arr[i][0]); } } }
const pretty = (n) => n.replace(/_/g, " ");

// ---------- view math ----------
const lvl = () => { let s = 1; for (const c of SCALES) if (c <= st.bpp * 2.5) s = c; return s; };
const toScreen = (x, z) => [W / 2 + (x - st.cx) / st.bpp, H / 2 + (z - st.cz) / st.bpp];
const toWorld = (px, py) => [st.cx + (px - W / 2) * st.bpp, st.cz + (py - H / 2) * st.bpp];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3); W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); dirty = true;
}
window.addEventListener("resize", resize);

// ---------- requests ----------
function requestStuff() {
  const [wx0, wz0] = toWorld(0, 0), [wx1, wz1] = toWorld(W, H);
  const jobs = [];
  const s = lvl(), coarse = Math.min(256, s * 4);
  // structures first, they are cheap
  if (st.bpp <= 40) {
    const cx0 = Math.floor(wx0 / CELL), cx1 = Math.floor(wx1 / CELL), cz0 = Math.floor(wz0 / CELL), cz1 = Math.floor(wz1 / CELL);
    for (const kd of KINDS) if (kd.on && kd.k !== undefined)
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++)
        if (!structs.has(`${kd.k}|${cx}|${cz}`)) jobs.push({ k: "structs", kind: kd.k, cx, cz });
  }
  const need = (sc) => {
    const span = TS * sc, out = [];
    for (let tz = Math.floor(wz0 / span); tz <= Math.floor(wz1 / span); tz++)
      for (let tx = Math.floor(wx0 / span); tx <= Math.floor(wx1 / span); tx++)
        if (!tiles.has(`${sc}|${tx}|${tz}`)) out.push({ k: "tile", s: sc, tx, tz, d: Math.hypot((tx + .5) * span - st.cx, (tz + .5) * span - st.cz) });
    return out.sort((a, b) => a.d - b.d).slice(0, 60);
  };
  if (coarse !== s) jobs.push(...need(coarse));
  jobs.push(...need(s));
  worker.postMessage({ t: "want", epoch: st.epoch, jobs });
}

// ---------- drawing ----------
function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#1a1d24"; ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = false;
  const [wx0, wz0] = toWorld(0, 0), [wx1, wz1] = toWorld(W, H);
  const s = lvl();
  for (let i = SCALES.length - 1; i >= 0; i--) {
    const sc = SCALES[i]; if (sc < s) break;
    const span = TS * sc, px = span / st.bpp;
    for (let tz = Math.floor(wz0 / span); tz <= Math.floor(wz1 / span); tz++)
      for (let tx = Math.floor(wx0 / span); tx <= Math.floor(wx1 / span); tx++) {
        const t = tiles.get(`${sc}|${tx}|${tz}`); if (!t) continue;
        const [x, y] = toScreen(tx * span, tz * span);
        ctx.drawImage(t.bmp, Math.floor(x), Math.floor(y), Math.ceil(px) + 1, Math.ceil(px) + 1);
      }
  }
  drawGrid(wx0, wz0, wx1, wz1);
  hits = [];
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "16px system-ui, sans-serif";
  const mark = (kd, x, z, label) => {
    const [sx, sy] = toScreen(x, z); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) return;
    ctx.beginPath(); ctx.arc(sx, sy, 13, 0, 7); ctx.fillStyle = "#0b0d11dd"; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = kd.color; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.fillText(kd.icon, sx, sy + 1);
    hits.push({ sx, sy, kd, x, z, label });
  };
  if (st.bpp <= 40) {
    const cx0 = Math.floor(wx0 / CELL), cx1 = Math.floor(wx1 / CELL), cz0 = Math.floor(wz0 / CELL), cz1 = Math.floor(wz1 / CELL);
    for (const kd of KINDS) if (kd.on && kd.k !== undefined)
      for (let cz = cz0; cz <= cz1; cz++) for (let cx = cx0; cx <= cx1; cx++) {
        const pts = structs.get(`${kd.k}|${cx}|${cz}`); if (pts) for (const p of pts) mark(kd, p[0], p[1], kd.label.replace(/s$/, ""));
      }
  }
  if (KIND_BY_ID.stronghold.on) for (const p of strongholds) mark(KIND_BY_ID.stronghold, p[0], p[1], "Stronghold");
  if (KIND_BY_ID.spawn.on) mark(KIND_BY_ID.spawn, st.spawn[0], st.spawn[1], "World spawn");
  $("coords").textContent = `${Math.round(st.cx)}, ${Math.round(st.cz)}`;
}
function drawGrid(wx0, wz0, wx1, wz1) {
  if (st.bpp > 1.6) return;
  const step = 16; // chunk lines
  ctx.strokeStyle = "rgba(255,255,255,.10)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = Math.floor(wx0 / step) * step; x <= wx1; x += step) { const [sx] = toScreen(x, 0); ctx.moveTo(Math.round(sx) + .5, 0); ctx.lineTo(Math.round(sx) + .5, H); }
  for (let z = Math.floor(wz0 / step) * step; z <= wz1; z += step) { const [, sy] = toScreen(0, z); ctx.moveTo(0, Math.round(sy) + .5); ctx.lineTo(W, Math.round(sy) + .5); }
  ctx.stroke();
  // region axis lines at 0
  ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); const [ax, ay] = toScreen(0, 0);
  ctx.moveTo(ax + .5, 0); ctx.lineTo(ax + .5, H); ctx.moveTo(0, ay + .5); ctx.lineTo(W, ay + .5); ctx.stroke();
}

let lastView = "", lastCenterBiome = 0;
function frame() {
  if (dirty) {
    dirty = false; draw();
    const v = `${st.epoch}|${Math.round(st.cx / 8)}|${Math.round(st.cz / 8)}|${st.bpp.toFixed(2)}|${tiles.size}|${structs.size}|${KINDS.map((k) => +k.on).join("")}`;
    if (v !== lastView) { lastView = v; requestStuff(); }
  }
  requestAnimationFrame(frame);
}
setInterval(() => { // center biome + url
  worker.postMessage({ t: "biomeAt", epoch: st.epoch, id: "center", x: Math.round(st.cx), z: Math.round(st.cz) });
  history.replaceState(null, "", `#s=${st.seed}&v=${st.ver}&x=${Math.round(st.cx)}&z=${Math.round(st.cz)}&b=${st.bpp.toFixed(2)}`);
}, 600);

// ---------- input ----------
const ptrs = new Map(); let tapStart = null, pinch0 = null;
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) tapStart = { x: e.clientX, y: e.clientY, t: performance.now() }; else { tapStart = null; pinchInit(); }
});
canvas.addEventListener("pointermove", (e) => {
  if (!ptrs.has(e.pointerId)) { return; }
  const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (ptrs.size === 1) {
    st.cx -= (e.clientX - prev[0]) * st.bpp; st.cz -= (e.clientY - prev[1]) * st.bpp; dirty = true;
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 8) { tapStart = null; closePop(); }
  } else if (ptrs.size === 2 && pinch0) {
    const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    const nb = clamp(pinch0.bpp * pinch0.d / d); const [wx, wz] = pinch0.w;
    st.bpp = nb; st.cx = wx - (mx - W / 2) * nb; st.cz = wz - (my - H / 2) * nb; dirty = true;
  }
});
const endPtr = (e) => {
  ptrs.delete(e.pointerId);
  if (ptrs.size === 1) { pinch0 = null; }
  if (ptrs.size === 0 && tapStart && performance.now() - tapStart.t < 500 && e.type === "pointerup") tap(e.clientX, e.clientY);
  if (ptrs.size === 0) tapStart = null;
};
canvas.addEventListener("pointerup", endPtr); canvas.addEventListener("pointercancel", endPtr);
function pinchInit() {
  const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; pinch0 = { d: Math.max(d, 1), bpp: st.bpp, w: toWorld(mx, my) };
}
const clamp = (b) => Math.min(120, Math.max(0.25, b));
function zoomAt(f, px, py) { const [wx, wz] = toWorld(px, py); st.bpp = clamp(st.bpp * f); st.cx = wx - (px - W / 2) * st.bpp; st.cz = wz - (py - H / 2) * st.bpp; dirty = true; closePop(); }
canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(Math.exp(e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
canvas.addEventListener("dblclick", (e) => zoomAt(0.5, e.clientX, e.clientY));
$("zin").onclick = () => zoomAt(0.6, W / 2, H / 2); $("zout").onclick = () => zoomAt(1 / 0.6, W / 2, H / 2);
$("home").onclick = () => { st.cx = st.spawn[0]; st.cz = st.spawn[1]; dirty = true; closePop(); };
$("share").onclick = async () => {
  const u = location.href; try { await navigator.clipboard.writeText(u); toast("Link copied"); } catch (e) { toast("Copy the address bar link"); }
};

// ---------- popup ----------
let popFor = null;
function tap(px, py) {
  let best = null, bd = 26;
  for (const h of hits) { const d = Math.hypot(h.sx - px, h.sy - py); if (d < bd) { bd = d; best = h; } }
  const id = "pop" + Math.random();
  if (best) popFor = { id, x: best.x, z: best.z, label: best.label, icon: best.kd.icon, biome: "", sx: best.sx, sy: best.sy };
  else { const [x, z] = toWorld(px, py); popFor = { id, x: Math.round(x), z: Math.round(z), label: "Location", icon: "\u{1F4CD}", biome: "", sx: px, sy: py }; }
  worker.postMessage({ t: "biomeAt", epoch: st.epoch, id, x: popFor.x, z: popFor.z });
  fillPop();
}
function fillPop() {
  const p = popFor; if (!p) return; const el = $("pop"); el.hidden = false;
  el.innerHTML = `<b>${p.icon} ${p.label}</b><small>x ${p.x}, z ${p.z}${p.biome ? " &middot; " + p.biome : ""}</small><br><button data-a="tp">Copy /tp</button><button data-a="xz">Copy x z</button>`;
  el.style.left = Math.min(Math.max(p.sx, 90), W - 90) + "px"; el.style.top = Math.max(p.sy, 150) + "px";
}
function closePop() { popFor = null; $("pop").hidden = true; }
$("pop").addEventListener("click", async (e) => {
  const a = e.target.dataset.a; if (!a || !popFor) return;
  const txt = a === "tp" ? `/tp @s ${popFor.x} ~ ${popFor.z}` : `${popFor.x} ${popFor.z}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied " + txt); } catch (err) { toast(txt); }
});
let tt; function toast(m) { const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 1800); }

// ---------- chips ----------
function renderChips() {
  $("chips").innerHTML = ""; for (const kd of KINDS) {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (kd.on ? " on" : ""); b.textContent = `${kd.icon} ${kd.label}`;
    b.onclick = () => { kd.on = !kd.on; b.classList.toggle("on", kd.on); dirty = true; lastView = ""; }; $("chips").appendChild(b);
  }
}

// ---------- manhunt sheet ----------
$("sheetbtn").onclick = () => { const b = $("sheetbody"); b.hidden = !b.hidden; renderSheet(); };
const dist = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]));
function nearest(list, sp) { let best = null, bd = 1e9; for (const p of list || []) { const d = Math.hypot(p[0] - sp[0], p[1] - sp[1]); if (d < bd) { bd = d; best = p; } } return best ? { p: best, d: Math.round(bd) } : null; }
function renderSheet() {
  const el = $("sheetbody"); if (el.hidden) return;
  if (!summary) { el.innerHTML = "<h4>Working it out...</h4>"; return; }
  const sp = summary.sp, v = nearest(summary.sum[0], sp), r = nearest(summary.sum[1], sp), s = nearest(strongholds, sp);
  const water = /ocean|river|beach/.test(summary.biome);
  let score = 0; if (v && v.d <= 400) score++; if (r && r.d <= 400) score++; if (!water) score++; if (s && s.d <= 1600) score++;
  const tag = score >= 4 ? ["Looks good", "good"] : score >= 3 ? ["Decent", "ok"] : ["Meh", "bad"];
  const row = (name, o, extra = "") => `<div class="row"><b>${name}</b>${o ? `<span>${o.d} blocks <button class="lnk" data-go="${o.p[0]},${o.p[1]}">show</button></span>` : `<span>none within 2000${extra}</span>`}</div>`;
  el.innerHTML = `<h4>Seed summary <span class="tag ${tag[1]}">${tag[0]}</span></h4>
  <div class="row"><b>Spawn</b><span>${sp[0]}, ${sp[1]} &middot; ${pretty(summary.biome)}</span></div>
  ${row("Nearest village", v)}${row("Nearest ruined portal", r)}
  ${s ? row("Nearest stronghold", s) : '<div class="row"><b>Nearest stronghold</b><span>finding...</span></div>'}
  <div class="row"><b>Villages / portals within 2000</b><span>${summary.sum[0].length} / ${summary.sum[1].length}</span></div>
  <div class="row"><span style="text-align:left;font-size:12px">Rough guide only. It checks spawn terrain, village, portal and stronghold distance. It does not check lava, iron or cave layout.</span></div>`;
  el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { const [x, z] = b.dataset.go.split(",").map(Number); st.cx = x; st.cz = z; st.bpp = Math.min(st.bpp, 6); dirty = true; }));
}

// ---------- form ----------
$("seedform").addEventListener("submit", (e) => { e.preventDefault(); $("seed").blur(); setWorld(parseSeed($("seed").value), $("ver").value, false); });
$("ver").addEventListener("change", () => setWorld(st.seed, $("ver").value, true));
$("dice").onclick = () => setWorld(randomSeed(), $("ver").value, false);

// ---------- boot ----------
renderChips(); resize();
const h = new URLSearchParams(location.hash.slice(1));
const initSeed = h.get("s") || "-4172144997902289642", initVer = MC[h.get("v")] ? h.get("v") : "1.21";
if (h.get("x") !== null && h.get("b")) { st.cx = +h.get("x") || 0; st.cz = +h.get("z") || 0; st.bpp = clamp(+h.get("b") || 4); urlViewApplied = true; }
setWorld(parseSeed(initSeed), initVer, urlViewApplied);
requestAnimationFrame(frame);
