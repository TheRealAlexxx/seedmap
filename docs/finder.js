// Plain-words seed search: turns a sentence into a few distance rules, then checks random seeds with cubiomes.
const KINDS = [
  [/ruined portals?|portals?/g, 1, "ruined portal"], [/villages?/g, 0, "village"], [/pillager outposts?|outposts?/g, 10, "outpost"],
  [/woodland mansions?|mansions?/g, 9, "mansion"], [/ocean monuments?|monuments?/g, 8, "monument"], [/desert (?:temples?|pyramids?)/g, 2, "desert temple"],
  [/jungle (?:temples?|pyramids?)/g, 3, "jungle temple"], [/witch huts?|swamp huts?/g, 4, "witch hut"], [/igloos?/g, 5, "igloo"],
  [/shipwrecks?/g, 7, "shipwreck"], [/ocean ruins?/g, 6, "ocean ruin"], [/buried treasures?|treasures?/g, 15, "buried treasure"],
  [/ancient cit(?:y|ies)/g, 11, "ancient city"], [/trial chambers?/g, 12, "trial chambers"], [/desert wells?/g, 17, "desert well"],
  [/strongholds?/g, -1, "stronghold"],
];
const BIOMES = [
  [/cherry/, /cherry_grove/, "cherry grove"], [/mushroom/, /mushroom/, "mushroom fields"], [/flower forest/, /flower_forest/, "flower forest"], [/dark forest/, /dark_forest/, "dark forest"],
  [/birch/, /birch_forest/, "birch forest"], [/jungle(?! temple| pyramid)/, /jungle/, "jungle"], [/savanna/, /savanna/, "savanna"], [/taiga/, /taiga/, "taiga"], [/swamp(?! hut)/, /swamp/, "swamp"],
  [/badlands|mesa/, /badlands/, "badlands"], [/snowy|snow|ice spikes|frozen/, /snowy|frozen|ice_spikes/, "snowy"], [/meadow/, /meadow/, "meadow"], [/mountain|peaks/, /peaks|slopes|windswept|grove/, "mountains"],
  [/desert(?! temple| pyramid| well)/, /^desert$/, "desert"], [/plains/, /plains/, "plains"], [/forest/, /forest/, "forest"],
];
export function parse(text) {
  const t = " " + text.toLowerCase().replace(/[,.;!?]/g, " ") + " "; const notes = []; let used = t;
  const found = [];
  for (const [re, k, label] of KINDS) { re.lastIndex = 0; let m; while ((m = re.exec(t))) { found.push({ i: m.index, k, label, len: m[0].length }); } }
  found.sort((a, b) => a.i - b.i || b.len - a.len);
  const ment = []; let end = -1; for (const f of found) { if (f.i < end) continue; end = f.i + f.len; if (!ment.some((x) => x.k === f.k)) ment.push(f); }
  const manhunt = /manhunt|speedrun|speed run|friendly|beginner|easy start|good start/.test(t);
  let D = 300;
  if (/\b(at|on|right at|right by|beside) (the )?spawn|spawn (right )?(next to|beside|inside|on top of)/.test(t) && !/near spawn/.test(t)) D = 120;
  const w = t.match(/within (\d{2,5})\s*(?:blocks?|m|meters?)?/); if (w) D = Math.min(4000, +w[1]);
  const adjWords = /next to|beside|adjacent|touching|right by|inside|together|each other|connected|merged|nearby each other/.test(t);
  const crit = { structs: [], adj: null, spawnRe: null, spawnLabel: "", land: false, sh: null, notes, text: text.trim() };
  for (const m of ment) {
    if (m.k === -1) { crit.sh = { d: w ? D : 2200, label: "stronghold" }; continue; }
    crit.structs.push({ k: m.k, label: m.label, d: D });
  }
  if (manhunt) {
    for (const [k, label] of [[0, "village"], [1, "ruined portal"]]) if (!crit.structs.some((s) => s.k === k)) crit.structs.push({ k, label, d: 300 });
    crit.land = true; if (!crit.sh) crit.sh = { d: 2200, label: "stronghold" }; notes.push("Manhunt: village and ruined portal near spawn, land spawn, stronghold within 2200 blocks");
  }
  if (adjWords && crit.structs.length >= 2) crit.adj = { a: crit.structs[0], b: crit.structs[1], d: (t.match(/within (\d{2,4}) (?:blocks? )?of each other/) || [0, 150])[1] | 0 };
  if (/spawn/.test(t) || !crit.structs.length) for (const [re, bre, label] of BIOMES) if (re.test(t.replace(/\bspawn\b/g, " "))) { crit.spawnRe = bre; crit.spawnLabel = label; break; }
  if (/no (ocean|water)|not (in )?(the )?(ocean|water)|land spawn|spawn on land|dry/.test(t)) crit.land = true;
  if (!crit.structs.length && !crit.sh && !crit.spawnRe && !crit.land) crit.error = "I could not find anything to search for. Try a sentence like: village next to a ruined portal near spawn.";
  return crit;
}
export function describe(c) {
  const p = [];
  for (const s of c.structs) p.push(`${s.label} within ${s.d} blocks of spawn`);
  if (c.adj) p.push(`${c.adj.a.label} and ${c.adj.b.label} within ${c.adj.d} blocks of each other`);
  if (c.sh) p.push(`stronghold within ${c.sh.d} blocks of spawn`);
  if (c.spawnRe) p.push(`spawn in ${c.spawnLabel}`);
  if (c.land) p.push("spawn on land (not ocean or river)");
  return p;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// returns null or a result object. E is an engine from engine.js, mc the version number.
export function check(E, mc, seed, c) {
  E.init(mc, seed, 0);
  const lists = {};
  for (const s of c.structs) {
    const r = s.d + 560; const l = E.structs(s.k, -r, -r, r, r, 300); if (!l.length) return null; lists[s.k] = l;
  }
  const sp = E.spawn();
  const near = {};
  for (const s of c.structs) {
    let best = null, bd = 1e9; for (const p of lists[s.k]) { const d = dist(p, sp); if (d < bd) { bd = d; best = p; } }
    if (!best || bd > s.d) return null; near[s.k] = { p: best, d: Math.round(bd) };
  }
  if (c.adj) {
    const A = lists[c.adj.a.k].filter((p) => dist(p, sp) <= c.adj.a.d), B = lists[c.adj.b.k].filter((p) => dist(p, sp) <= c.adj.b.d); let ok = null;
    for (const a of A) for (const b of B) { const d = dist(a, b); if (d <= c.adj.d && (!ok || d < ok)) ok = d; }
    if (ok === null) return null; var adjd = Math.round(ok);
  }
  const bn = E.name(E.biomeAt(sp[0], 256, sp[1]));
  if (c.land && /ocean|river/.test(bn)) return null;
  if (c.spawnRe && !c.spawnRe.test(bn)) return null;
  let shd = null;
  if (c.sh) { const sh = E.strongholds(3); let bd = 1e9; for (const p of sh) bd = Math.min(bd, dist(p, sp)); if (bd > c.sh.d) return null; shd = Math.round(bd); }
  const parts = c.structs.map((s) => `${s.label} ${near[s.k].d} m`); if (shd !== null) parts.push(`stronghold ${shd} m`); if (adjd !== undefined) parts.push(`${c.adj.a.label}/${c.adj.b.label} ${adjd} m apart`);
  return { seed: String(BigInt.asIntN(64, BigInt(seed))), spawn: sp, biome: bn.replace(/_/g, " "), parts, first: c.structs.length ? near[c.structs[0].k].p : sp };
}

// ---- Manhunt score (0-100, heuristic) and the route to the nearest stronghold ----
const WATER = /ocean|river/;
const near1 = (list, p) => { let best = null, bd = 1e9; for (const q of list) { const d = dist(q, p); if (d < bd) { bd = d; best = q; } } return best ? { p: best, d: Math.round(bd) } : null; };
const band = (d, steps) => { for (const [lim, pts] of steps) if (d <= lim) return pts; return 0; };
const fm = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + " km" : d + " m");
export function score(E, mc, seed) {
  E.init(mc, seed, 0);
  const sp = E.spawn(), rows = []; let got = 0, avail = 0;
  const add = (name, text, pts, max) => { rows.push({ name, text, pts: Math.round(pts), max }); got += Math.round(pts); avail += max; };
  const na = (name, why) => rows.push({ name, text: why, pts: 0, max: 0, na: true });
  // spawn surroundings
  const bn = E.name(E.biomeAt(sp[0], 256, sp[1])); const B = E.biomes(16, Math.floor(sp[0] / 16) - 24, Math.floor(sp[1] / 16) - 24, 48, 48, 256);
  const nm = new Map(); let wat = 0; for (const id of B) { let w = nm.get(id); if (w === undefined) { w = WATER.test(E.name(id)) ? 1 : 0; nm.set(id, w); } wat += w; }
  const frac = wat / B.length; const inWater = WATER.test(bn);
  add("Spawn", inWater ? `${bn.replace(/_/g, " ")}: you spawn in water` : `${bn.replace(/_/g, " ")}, ${Math.round(frac * 100)}% water within 380 blocks`, inWater ? 0 : 15 * (1 - Math.min(1, frac / 0.6)), 15);
  const R = 1500, v = near1(E.structs(0, sp[0] - R, sp[1] - R, sp[0] + R, sp[1] + R, 400), sp);
  add("Village", v ? fm(v.d) + " from spawn" : "none within 1.5 km", v ? band(v.d, [[150, 15], [300, 12], [600, 7], [1000, 3]]) : 0, 15);
  let pt = null, ptL = [];
  if (E.supported(1)) { ptL = E.structs(1, sp[0] - R, sp[1] - R, sp[0] + R, sp[1] + R, 400); pt = near1(ptL, sp); add("Ruined portal", pt ? fm(pt.d) + " from spawn" : "none within 1.5 km", pt ? band(pt.d, [[200, 15], [400, 12], [800, 7], [1200, 3]]) : 0, 15); }
  else na("Ruined portal", "needs 1.16 or newer");
  if (E.supported(1)) {
    const vl = E.structs(0, sp[0] - 700, sp[1] - 700, sp[0] + 700, sp[1] + 700, 100), pl = ptL.filter((p) => dist(p, sp) <= 700); let best = null;
    for (const a of vl) for (const b of pl) { const d = dist(a, b); if (best === null || d < best) best = d; }
    add("Portal beside village", best !== null && best <= 150 ? `${Math.round(best)} m apart` : best !== null ? `closest pair ${Math.round(best)} m apart` : "no pair near spawn", best !== null && best <= 150 ? 10 : best !== null && best <= 300 ? 5 : 0, 10);
  }
  const shs = E.strongholds(3); const sh = near1(shs, sp);
  add("Stronghold", sh ? fm(sh.d) + " from spawn (nearest of first 3)" : "not found", sh ? band(sh.d, [[1500, 20], [2000, 16], [2500, 11], [3000, 6], [3500, 2]]) : 0, 20);
  let fort = null, bast = null; const np = [sp[0] / 8, sp[1] / 8];
  E.init(mc, seed, -1); const NR = 1200;
  if (E.supported(13)) { fort = near1(E.structs(13, np[0] - NR, np[1] - NR, np[0] + NR, np[1] + NR, 200), np); add("Nether fortress", fort ? fm(fort.d) + " from your nether portal" : "none within 1.2 km", fort ? band(fort.d, [[250, 15], [500, 11], [800, 6], [1200, 2]]) : 0, 15); } else na("Nether fortress", "none in this version");
  if (E.supported(14)) { bast = near1(E.structs(14, np[0] - NR, np[1] - NR, np[0] + NR, np[1] + NR, 200), np); add("Bastion", bast ? fm(bast.d) + " from your nether portal" : "none within 1.2 km", bast ? band(bast.d, [[250, 10], [500, 7], [800, 4], [1200, 1]]) : 0, 10); } else na("Bastion", "needs 1.16 or newer");
  const total = avail ? Math.round((got / avail) * 100) : 0;
  const label = total >= 75 ? "Great" : total >= 55 ? "Good" : total >= 35 ? "Okay" : "Poor";
  // route to nearest stronghold, sampled every 50 blocks, marking water crossings
  let route = null;
  if (sh) {
    E.init(mc, seed, 0); const n = Math.max(1, Math.ceil(sh.d / 50)), s = []; let wsum = 0;
    for (let i = 0; i <= n; i++) { const x = Math.round(sp[0] + (sh.p[0] - sp[0]) * i / n), z = Math.round(sp[1] + (sh.p[1] - sp[1]) * i / n); const w = WATER.test(E.name(E.biomeAt(x, 256, z))) ? 1 : 0; wsum += w; s.push([x, z, w]); }
    route = { from: sp, to: sh.p, d: sh.d, s, water: Math.round((wsum / (n + 1)) * 100), village: v && v.p, portal: pt && pt.p };
  }
  return { total, label, rows, spawn: sp, route, avail: avail < 100 };
}
