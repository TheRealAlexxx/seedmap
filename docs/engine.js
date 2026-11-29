// Thin wrapper around the cubiomes WebAssembly build.
export const MC = { "1.21.3": 28, "1.21": 26, "1.20": 25, "1.19": 24, "1.18": 22, "1.17": 21, "1.16": 20, "1.14": 17, "1.12": 15, "1.8": 11 };
export async function loadEngine(src) {
  let mem;
  const imports = { wasi_snapshot_preview1: {
    fd_close: () => 0, fd_fdstat_get: () => 0, fd_seek: () => 0, fd_write: () => 0, proc_exit: () => {},
  } };
  let bytes;
  if (typeof src === "string") bytes = await (await fetch(src)).arrayBuffer(); else bytes = src;
  const { instance } = await WebAssembly.instantiate(bytes, imports);
  const x = instance.exports; mem = x.memory; x._initialize();
  const dec = new TextDecoder();
  const str = (p) => { const u = new Uint8Array(mem.buffer); let e = p; while (u[e]) e++; return dec.decode(u.subarray(p, e)); };
  const split = (seed) => { const s = BigInt.asUintN(64, BigInt(seed)); return [Number(s & 0xffffffffn) | 0, Number(s >> 32n) | 0]; };
  return {
    init(mc, seed, dim = 0) { const [lo, hi] = split(seed); x.sm_init(mc, lo, hi, dim); },
    biomes(scale, bx, bz, w, h, y = 63) {
      const p = x.sm_biomes(scale, bx, bz, w, h, scale === 1 ? y : y >> 2); if (!p) return null;
      return new Int32Array(mem.buffer, p, w * h).slice();
    },
    hmap(bx, bz, w, h) {
      const p = x.sm_hmap(bx, bz, w, h); if (!p) return null;
      const ids = new Int32Array(mem.buffer, p, w * h).slice();
      const hp = x.sm_hptr(); const ys = new Float32Array(mem.buffer, hp, w * h).slice(); return { ids, ys };
    },
    slime(cx0, cz0, w, h) { const p = x.sm_slime(cx0, cz0, w, h); return p ? new Uint8Array(mem.buffer, p, w * h).slice() : null; },
    name: (id) => str(x.sm_biome_name(id)),
    color: (id) => x.sm_biome_color(id),
    structs(kind, x0, z0, x1, z1, max = 2000) {
      const n = x.sm_structs(x.sm_structure_id(kind), x0, z0, x1, z1, max);
      const a = new Int32Array(mem.buffer, x.sm_out(), n * 2); const r = [];
      for (let i = 0; i < n; i++) r.push([a[2 * i], a[2 * i + 1]]); return r;
    },
    strongholds(n = 128) {
      const c = x.sm_strongholds(n); const a = new Int32Array(mem.buffer, x.sm_out(), c * 2); const r = [];
      for (let i = 0; i < c; i++) r.push([a[2 * i], a[2 * i + 1]]); return r;
    },
    supported: (kind) => !!x.sm_supported(x.sm_structure_id(kind)),
    gateways() { const n = x.sm_gateways(); const a = new Int32Array(mem.buffer, x.sm_out(), n * 4); const r = []; for (let i = 0; i < n; i++) r.push({ x: a[2 * i], z: a[2 * i + 1], lx: a[40 + 2 * i], lz: a[41 + 2 * i], n: i + 1 }); return r; },
    endHeight(bx, bz, w, h, sc) { const p = x.sm_endheight(bx, bz, w, h, sc); return p ? new Float32Array(mem.buffer, p, w * h).slice() : null; },
    shReset() { x.sm_sh_reset(); },
    shNext() { if (!x.sm_sh_next()) return null; const a = new Int32Array(mem.buffer, x.sm_out(), 2); return [a[0], a[1]]; },
    spawn() { x.sm_spawn(); const a = new Int32Array(mem.buffer, x.sm_out(), 2); return [a[0], a[1]]; },
    biomeAt: (bx, y, bz) => x.sm_biome_at(bx, y, bz),
    variant: (kind, bx, bz) => x.sm_variant(x.sm_structure_id(kind), bx, bz),
  };
}
