// Hand-drawn vector icons, drawn on a 24x24 grid centred on (0,0). No emoji, no font dependency.
const W = "#ffffff";
const G = {
  village(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-8.5, 0); c.lineTo(0, -7.5); c.lineTo(8.5, 0); c.closePath(); c.fill(); c.fillRect(-5.5, 0, 11, 7.5); c.fillStyle = "#6b4a1e"; c.fillRect(-1.6, 2.6, 3.2, 4.9); },
  portal(c) { c.fillStyle = "#2a1450"; rr(c, -6, -8.5, 12, 17, 1.5); c.fill(); c.lineWidth = 1.6; c.strokeStyle = W; c.stroke(); c.fillStyle = "#c58cff"; c.fillRect(-3, -5.5, 6, 11); c.fillStyle = "#e9d0ff"; c.fillRect(-1.6, -4, 1.6, 6); },
  stronghold(c) { c.fillStyle = "#14402b"; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); c.lineWidth = 1.8; c.strokeStyle = W; c.stroke(); c.fillStyle = "#6dffa8"; c.beginPath(); c.arc(0, 0, 3.6, 0, 7); c.fill(); c.fillStyle = "#14402b"; c.beginPath(); c.arc(0, 0, 1.4, 0, 7); c.fill(); },
  spawn(c) { c.fillStyle = W; c.beginPath(); c.arc(0, -2.5, 6, Math.PI, 0); c.quadraticCurveTo(6, 3, 0, 10); c.quadraticCurveTo(-6, 3, -6, -2.5); c.fill(); c.fillStyle = "#222"; c.beginPath(); c.arc(0, -2.5, 2.3, 0, 7); c.fill(); },
  outpost(c) { c.fillStyle = W; c.fillRect(-3.2, -2, 6.4, 11); c.fillRect(-6, -8, 12, 6); c.fillStyle = "#3a1d1d"; c.fillRect(-4.2, -8, 2, 2.6); c.fillRect(-1, -8, 2, 2.6); c.fillRect(2.2, -8, 2, 2.6); c.fillRect(-1.2, 3, 2.4, 6); },
  mansion(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-10, -1); c.lineTo(0, -9); c.lineTo(10, -1); c.closePath(); c.fill(); c.fillRect(-8, -1, 16, 9.5); c.fillStyle = "#4a2d18"; c.fillRect(-1.8, 3, 3.6, 5.5); c.fillRect(-6.2, 1.5, 2.6, 2.6); c.fillRect(3.6, 1.5, 2.6, 2.6); },
  monument(c) { c.strokeStyle = W; c.lineWidth = 2; c.lineCap = "round"; c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 9); c.moveTo(-5.5, -7); c.lineTo(-5.5, -1); c.quadraticCurveTo(-5.5, 3, 0, 3); c.quadraticCurveTo(5.5, 3, 5.5, -1); c.lineTo(5.5, -7); c.stroke(); c.fillStyle = W; tri(c, 0, -10.5, 2.8, 3); tri(c, -5.5, -9, 2.4, 2.8); tri(c, 5.5, -9, 2.4, 2.8); },
  city(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-7, 9); c.lineTo(-7, -1); c.arc(0, -1, 7, Math.PI, 0); c.lineTo(7, 9); c.closePath(); c.fill(); c.fillStyle = "#07303a"; c.beginPath(); c.moveTo(-3.6, 9); c.lineTo(-3.6, 0); c.arc(0, 0, 3.6, Math.PI, 0); c.lineTo(3.6, 9); c.closePath(); c.fill(); },
  trial(c) { c.fillStyle = W; rr(c, -7.5, -7.5, 15, 15, 2.5); c.fill(); c.fillStyle = "#4b2e10"; c.beginPath(); c.arc(0, -1.5, 2.8, 0, 7); c.fill(); c.fillRect(-1.2, -1, 2.4, 6); },
  desert(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-10, 8); c.lineTo(0, -8.5); c.lineTo(10, 8); c.closePath(); c.fill(); c.strokeStyle = "#8c6b20"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-4.5, 2); c.lineTo(4.5, 2); c.moveTo(-2.4, -2); c.lineTo(2.4, -2); c.stroke(); },
  jungle(c) { c.fillStyle = W; c.fillRect(-9, 3.5, 18, 5); c.fillRect(-6.2, -1.8, 12.4, 5.3); c.fillRect(-3.2, -7, 6.4, 5.2); },
  hut(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-4.8, 3); c.lineTo(0.5, -9); c.lineTo(5, 3); c.closePath(); c.fill(); rr(c, -9.5, 3, 19, 4.2, 2); c.fill(); c.fillStyle = "#3d2a5a"; c.fillRect(-4.8, 0.4, 9.8, 1.7); },
  igloo(c) { c.fillStyle = W; c.beginPath(); c.arc(0, 4, 8.5, Math.PI, 0); c.closePath(); c.fill(); c.fillRect(-8.5, 4, 17, 4); c.fillStyle = "#4b6a80"; c.beginPath(); c.arc(0, 8, 2.8, Math.PI, 0); c.fill(); },
  wreck(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-10, 1.5); c.lineTo(10, 1.5); c.lineTo(6.5, 8); c.lineTo(-6.5, 8); c.closePath(); c.fill(); c.fillRect(-0.9, -8, 1.8, 10); c.beginPath(); c.moveTo(1.2, -7.5); c.lineTo(7, -2); c.lineTo(1.2, -2); c.closePath(); c.fill(); },
  ruin(c) { c.fillStyle = W; c.fillRect(-8, -1, 4.2, 10); c.fillRect(-1.8, -6, 4.2, 15); c.fillRect(4.5, 2, 4, 7); c.fillStyle = "#1f4d73"; c.fillRect(-8, -1, 4.2, 1.8); c.fillRect(4.5, 2, 4, 1.8); },
  treasure(c) { c.fillStyle = W; rr(c, -8, -4, 16, 12, 2); c.fill(); c.beginPath(); c.arc(0, -4, 8, Math.PI, 0); c.fill(); c.fillStyle = "#7a4a12"; c.fillRect(-8, -1, 16, 1.6); c.fillRect(-1.6, -2, 3.2, 5); },
  well(c) { c.fillStyle = W; rr(c, -8, -2, 16, 10, 2); c.fill(); c.fillStyle = "#3b93c9"; c.fillRect(-5, 0, 10, 4); c.fillStyle = W; c.fillRect(-8, -8, 2.4, 7); c.fillRect(5.6, -8, 2.4, 7); c.fillRect(-8, -9, 16, 2.4); },
  fortress(c) { c.fillStyle = "#c9a0a0"; c.fillRect(-8, -1, 16, 9); c.fillRect(-8, -7, 4, 6); c.fillRect(-2, -7, 4, 6); c.fillRect(4, -7, 4, 6); c.fillStyle = "#3a1416"; c.fillRect(-1.6, 3, 3.2, 5); c.fillRect(-6, 1, 2.4, 2.4); c.fillRect(3.6, 1, 2.4, 2.4); },
  bastion(c) { c.fillStyle = W; c.beginPath(); c.moveTo(-8, 8); c.lineTo(-8, -3); c.lineTo(-4, -8); c.lineTo(4, -8); c.lineTo(8, -3); c.lineTo(8, 8); c.closePath(); c.fill(); c.fillStyle = "#2a2430"; c.fillRect(-5.5, -3, 11, 11); c.fillStyle = "#f5c542"; c.fillRect(-2.4, 0, 4.8, 4.8); },
  endcity(c) { c.fillStyle = "#e6d9ff"; c.fillRect(-4, -3, 8, 12); c.fillRect(-7, 3, 14, 6); c.fillRect(-5.5, -8, 11, 5.5); c.fillStyle = "#b46be0"; c.fillRect(-3, -6.5, 6, 2.4); c.fillRect(-1.2, 5, 2.4, 4); },
  gateway(c) { c.lineWidth = 3.2; c.strokeStyle = "#6a3f9a"; c.beginPath(); c.arc(0, 0, 6.2, 0, 7); c.stroke(); c.lineWidth = 1.6; c.strokeStyle = W; c.beginPath(); c.arc(0, 0, 6.2, 0, 7); c.stroke(); c.fillStyle = "#cfa8ff"; c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); },
  exit(c) { c.fillStyle = "#14101c"; rr(c, -8.5, -2, 17, 10.5, 2); c.fill(); c.lineWidth = 1.8; c.strokeStyle = W; c.stroke(); c.fillStyle = "#7a2fd0"; c.beginPath(); c.ellipse(0, 3.5, 4.2, 2.6, 0, 0, 7); c.fill(); c.fillStyle = W; c.beginPath(); c.moveTo(0, -9.5); c.quadraticCurveTo(4.6, -4.5, 0, -1); c.quadraticCurveTo(-4.6, -4.5, 0, -9.5); c.fill(); },
  mineshaft(c) { c.strokeStyle = W; c.lineWidth = 2.2; c.lineCap = "round"; c.beginPath(); c.moveTo(-3.4, -8); c.lineTo(-3.4, 8); c.moveTo(3.4, -8); c.lineTo(3.4, 8); c.stroke(); c.lineWidth = 2.4; c.strokeStyle = "#c58a4a"; c.beginPath(); for (const y of [-6, -1.5, 3, 7.5]) { c.moveTo(-6.6, y); c.lineTo(6.6, y); } c.stroke(); },
  trail(c) { c.fillStyle = W; c.fillRect(-8, 5, 16, 3.5); c.fillRect(-6.5, -2, 4, 7.5); c.fillRect(2.5, -4, 4, 9.5); c.fillStyle = "#6b4a2a"; c.fillRect(-6.5, 0.2, 4, 1.4); c.fillRect(2.5, -1.6, 4, 1.4); c.fillRect(-1, 1, 3, 4.4); },
  portal_n(c) { G.portal(c); },
  egate(c) { G.gateway(c); },
  slime(c) { c.fillStyle = "#7dff7d"; rr(c, -7, -7, 14, 14, 3); c.fill(); c.fillStyle = "#154d15"; c.fillRect(-4, -3, 2.6, 2.6); c.fillRect(1.4, -3, 2.6, 2.6); c.fillRect(-2, 2, 4, 1.6); },
};
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function tri(c, x, y, w, h) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.lineTo(x - w, y + h); c.closePath(); c.fill(); }

const cache = new Map();
// Round badge sprite: dark disc, coloured ring, white glyph.
export function sprite(id, color, size, dpr = 1) {
  const key = id + size + "@" + dpr; if (cache.has(key)) return cache.get(key);
  const px = Math.ceil((size + 4) * dpr); const cv = document.createElement("canvas"); cv.width = cv.height = px;
  const c = cv.getContext("2d"); c.translate(px / 2, px / 2); const sc = (size * dpr) / 26; c.scale(sc, sc);
  c.shadowColor = "rgba(0,0,0,.5)"; c.shadowBlur = 3 * sc; c.fillStyle = "#12161d"; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill(); c.shadowBlur = 0;
  c.lineWidth = 2; c.strokeStyle = color; c.stroke();
  c.save(); c.scale(0.78, 0.78); (G[id] || G.village)(c); c.restore();
  cache.set(key, cv); return cv;
}
export const hasGlyph = (id) => !!G[id];
