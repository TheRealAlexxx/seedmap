#include <stdlib.h>
#include <string.h>
#include "generator.h"
#include "finders.h"
#include "util.h"

static Generator g;
static int cur_mc = MC_1_21;
static int cur_dim = 0;
static uint64_t cur_seed = 0;
static unsigned char colors[256][3];
static SurfaceNoise sn, snEnd;
static int ready = 0;

#define EXPORT __attribute__((used, visibility("default")))

EXPORT void sm_init(int mc, int lo, int hi, int dim) {
    if (!ready) { initBiomeColors(colors); ready = 1; }
    cur_mc = mc; cur_dim = dim;
    cur_seed = ((uint64_t)(uint32_t)hi << 32) | (uint32_t)lo;
    setupGenerator(&g, mc, 0);
    applySeed(&g, dim, cur_seed);
    initSurfaceNoise(&sn, DIM_OVERWORLD, cur_seed);
    if (mc >= MC_1_9) initSurfaceNoise(&snEnd, DIM_END, cur_seed);
}

static int *buf = 0; static int bufcap = 0;
EXPORT int *sm_biomes(int scale, int x, int z, int w, int h, int y) {
    Range r = { scale, x, z, w, h, y, 1 };
    size_t need = getMinCacheSize(&g, r.scale, r.sx, r.sy, r.sz);
    if ((int)need > bufcap) { free(buf); buf = malloc(need * sizeof(int)); bufcap = need; }
    if (genBiomes(&g, buf, r) != 0) return 0;
    return buf;
}

EXPORT const char *sm_biome_name(int id) { const char *s = biome2str(cur_mc, id); return s ? s : "unknown"; }
EXPORT int sm_biome_color(int id) {
    if (id < 0 || id > 255) return 0;
    return (colors[id][0] << 16) | (colors[id][1] << 8) | colors[id][2];
}
EXPORT int sm_biome_at(int x, int y, int z) { return getBiomeAt(&g, 1, x, y, z); }

static int *out = 0; static int outcap = 0;
EXPORT int *sm_out(void) { return out; }

/* structures within block rect [x0,x1]x[z0,z1]; writes (x,z) pairs to out; returns count */
EXPORT int sm_structs(int type, int x0, int z0, int x1, int z1, int maxn) {
    if (maxn * 2 > outcap) { free(out); out = malloc(maxn * 2 * sizeof(int)); outcap = maxn * 2; }
    StructureConfig sc;
    if (!getStructureConfig(type, cur_mc, &sc)) return 0;
    if (sc.dim != cur_dim) return 0;
    int rb = sc.regionSize * 16;
    int rx0 = (int)((x0 - 0) / rb) - 1, rx1 = (int)(x1 / rb) + 1;
    int rz0 = (int)(z0 / rb) - 1, rz1 = (int)(z1 / rb) + 1;
    if (x0 < 0) rx0 = -((-x0) / rb) - 2;
    if (z0 < 0) rz0 = -((-z0) / rb) - 2;
    int n = 0;
    for (int rz = rz0; rz <= rz1; rz++)
        for (int rx = rx0; rx <= rx1; rx++) {
            Pos p;
            if (!getStructurePos(type, cur_mc, cur_seed, rx, rz, &p)) continue;
            if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
            if (!isViableStructurePos(type, &g, p.x, p.z, 0)) continue;
            if (type == End_City && !isViableEndCityTerrain(&g, &snEnd, p.x, p.z)) continue;
            if (n >= maxn) return n;
            out[2*n] = p.x; out[2*n+1] = p.z; n++;
        }
    return n;
}

static StrongholdIter shit;
EXPORT void sm_sh_reset(void) { initFirstStronghold(&shit, cur_mc, cur_seed); }
EXPORT int sm_sh_next(void) {
    if (!out) { out = malloc(64*sizeof(int)); outcap = 64; }
    if (nextStronghold(&shit, &g) <= 0) return 0;
    out[0] = shit.pos.x; out[1] = shit.pos.z; return 1;
}
EXPORT int sm_strongholds(int count) {
    if (count * 2 > outcap) { free(out); out = malloc(count * 2 * sizeof(int)); outcap = count * 2; }
    StrongholdIter sh;
    initFirstStronghold(&sh, cur_mc, cur_seed);
    int n = 0;
    while (n < count) {
        if (nextStronghold(&sh, &g) <= 0) break;
        out[2*n] = sh.pos.x; out[2*n+1] = sh.pos.z; n++;
    }
    return n;
}

EXPORT int sm_spawn(void) {
    if (!out) { out = malloc(64*sizeof(int)); outcap = 64; }
    Pos p = getSpawn(&g);
    out[0] = p.x; out[1] = p.z; return 0;
}

EXPORT int sm_structure_id(int k) {
    switch (k) {
    case 0: return Village; case 1: return Ruined_Portal; case 2: return Desert_Pyramid;
    case 3: return Jungle_Temple; case 4: return Swamp_Hut; case 5: return Igloo;
    case 6: return Ocean_Ruin; case 7: return Shipwreck; case 8: return Monument;
    case 9: return Mansion; case 10: return Outpost; case 11: return Ancient_City;
    case 12: return Trial_Chambers; case 13: return Fortress; case 14: return Bastion;
    case 15: return Treasure; case 16: return Mineshaft; case 17: return Desert_Well;
    case 18: return Ruined_Portal_N; case 19: return End_City; case 20: return End_Gateway; case 21: return Trail_Ruins;
    }
    return -1;
}

static float hbuf[80*80]; static int hids[80*80];
EXPORT int *sm_hmap(int x, int z, int w, int h) {
    if (w > 80 || h > 80) return 0;
    if (mapApproxHeight(hbuf, hids, &g, &sn, x, z, w, h) != 0) return 0;
    if (cur_mc >= MC_1_18) for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) {
        int id = hids[j*w+i];
        if (id == lush_caves || id == dripstone_caves || id == deep_dark) {
            int y = (int)hbuf[j*w+i]; if (y < 64) y = 64;
            hids[j*w+i] = getBiomeAt(&g, 4, x + i, y >> 2, z + j);
        }
    }
    return hids;
}
EXPORT float *sm_hptr(void) { return hbuf; }
static unsigned char slbuf[256*256];
EXPORT unsigned char *sm_slime(int cx0, int cz0, int w, int h) {
    if (w > 256 || h > 256) return 0;
    for (int j = 0; j < h; j++) for (int i = 0; i < w; i++) slbuf[j*w+i] = isSlimeChunk(cur_seed, cx0+i, cz0+j);
    return slbuf;
}

EXPORT int sm_supported(int type) { StructureConfig sc; return getStructureConfig(type, cur_mc, &sc) && sc.dim == cur_dim; }
EXPORT int sm_gateways(void) {
    Pos src[20]; if (cur_mc <= MC_1_12) return 0;
    if (!out || outcap < 80) { free(out); out = malloc(80*sizeof(int)); outcap = 80; }
    getFixedEndGateways(cur_mc, cur_seed, src);
    for (int i = 0; i < 20; i++) {
        out[2*i] = src[i].x; out[2*i+1] = src[i].z;
        Pos d = getLinkedGatewayPos(&g.en, &snEnd, cur_seed, src[i]);
        out[40+2*i] = d.x; out[40+2*i+1] = d.z;
    }
    return 20;
}
static float ebuf[134*134];
/* End surface height for a block rect at 1/scale resolution (scale 1,2,4,8...) */
EXPORT float *sm_endheight(int x, int z, int w, int h, int scale) {
    if (w > 134 || h > 134 || cur_mc < MC_1_9) return 0;
    if (mapEndSurfaceHeight(ebuf, &g.en, &snEnd, x, z, w, h, scale, 0) != 0) return 0;
    return ebuf;
}

/* structure variant at a block position: bit0 abandoned, bit1 giant, bit2 underground, bit3 air pocket, bit4 basement; bits 8+ = biome id + 1 (0 = none) */
EXPORT int sm_variant(int type, int x, int z) {
    StructureVariant sv;
    int bid = getBiomeAt(&g, 1, x, 63, z);
    if (!getVariant(&sv, type, cur_mc, cur_seed, x, z, bid)) return 0;
    return (sv.abandoned) | (sv.giant << 1) | (sv.underground << 2) | (sv.airpocket << 3) | (sv.basement << 4) | ((sv.biome >= 0 ? sv.biome + 1 : 0) << 8);
}
