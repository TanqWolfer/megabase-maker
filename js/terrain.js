/* Megabase Maker - terrain: a height model for each setting (hills, lakeside, mountain cliff, sky islands, cave),
 * painting it as rock / soil / water, and shaping the ground (flat pads with retaining walls or natural banks).
 * The front of every site faces south (+z); mountains and lakes sit to the north. */
'use strict';

function makeNoise2(seed) {
  const rng = makeRng(seed), p = new Uint8Array(512), a = [];
  for (let i = 0; i < 256; i++) a.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = a[i & 255];
  const gx = new Float32Array(16), gz = new Float32Array(16);
  for (let i = 0; i < 16; i++) { gx[i] = Math.cos(i * Math.PI / 8); gz[i] = Math.sin(i * Math.PI / 8); }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const gr = (h, x, z) => gx[h & 15] * x + gz[h & 15] * z;
  return (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, X = xi & 255, Z = zi & 255;
    const u = fade(xf), v = fade(zf);
    const aa = p[p[X] + Z], ab = p[p[X] + Z + 1], ba = p[p[X + 1] + Z], bb = p[p[X + 1] + Z + 1];
    const l1 = gr(aa, xf, zf) + u * (gr(ba, xf - 1, zf) - gr(aa, xf, zf));
    const l2 = gr(ab, xf, zf - 1) + u * (gr(bb, xf - 1, zf - 1) - gr(ab, xf, zf - 1));
    return (l1 + v * (l2 - l1)) * 1.4;
  };
}
function fbm(n, x, z, oct) {
  let s = 0, a = 1, f = 1, t = 0;
  for (let i = 0; i < (oct || 3); i++) { s += a * n(x * f + i * 17.3, z * f - i * 9.1); t += a; a *= 0.5; f *= 2.03; }
  return s / t;
}
const smooth01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// surface kinds
const SURF = { grass: 0, rock: 1, sand: 2, gravel: 3, snow: 4, podzol: 5, moss: 6 };

class Terrain {
  constructor(sx, sz, setting) {
    this.sx = sx; this.sz = sz; this.setting = setting;
    const n = sx * sz;
    this.top = new Int16Array(n).fill(-1);   // highest ground block (-1: open void)
    this.bot = new Int16Array(n);            // lowest ground block (floating islands)
    this.water = new Int16Array(n).fill(-1); // water surface, -1 when dry
    this.mat = new Uint8Array(n);            // surface kind (SURF)
    this.claim = new Uint8Array(n);          // shaped by the builder: blending leaves it alone
    this.cfloor = null; this.cceil = null;   // cave: cavern floor and ceiling per column (-1 outside the cavern)
    this.base = 0; this.sea = -1;
  }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.sx && z < this.sz; }
  ix(x, z) { return z * this.sx + x; }
  inCave(x, z) { return !!this.cfloor && this.inb(x, z) && this.cfloor[z * this.sx + x] >= 0; }
  // the block people stand on: cavern floor inside the cave, otherwise the ground surface (-1 = nothing)
  stand(x, z) {
    if (!this.inb(x, z)) return -1;
    const i = z * this.sx + x;
    return this.cfloor && this.cfloor[i] >= 0 ? this.cfloor[i] : this.top[i];
  }
  setStand(x, z, y) {
    if (!this.inb(x, z)) return;
    const i = z * this.sx + x;
    if (this.cfloor && this.cfloor[i] >= 0) this.cfloor[i] = y; else { this.top[i] = y; if (this.water[i] >= 0 && this.water[i] <= y) this.water[i] = -1; }
  }
  wet(x, z) { return this.inb(x, z) && this.water[z * this.sx + x] >= 0; }
  ceilAt(x, z) { return this.cceil && this.inb(x, z) ? this.cceil[z * this.sx + x] : 9999; }
  maxTop() { let m = 0; for (let i = 0; i < this.top.length; i++) m = Math.max(m, this.top[i], this.water[i]); return m; }
}

/* ---------- height models ---------- */
function genTerrain(setting, gx, gz, m, S, seed) {
  const T = new Terrain(gx, gz, setting);
  const n1 = makeNoise2(seed * 7 + 1), n2 = makeNoise2(seed * 7 + 2), n3 = makeNoise2(seed * 7 + 3);
  const rng = makeRng(seed * 31 + 5), ph = rng.next() * 6.28, ph2 = rng.next() * 6.28;
  const c = m + S / 2;
  const each = fn => { for (let z = 0; z < gz; z++) for (let x = 0; x < gx; x++) fn(x, z, z * gx + x); };

  if (setting === 'hills') {
    T.base = 16; T.sea = 14;
    each((x, z, i) => {
      let h = 16 + 6.5 * fbm(n1, x / 72, z / 72, 3) + 2 * fbm(n2, x / 21, z / 21, 2);
      // a river winding along the north edge of the site
      const zr = m + S * 0.08 + 6 * Math.sin(x / 43 + ph) + 3 * Math.sin(x / 15 + ph2);
      const d = Math.abs(z - zr), wR = 3.5 + 1.5 * (fbm(n3, x / 30, 3, 2) + 1);
      if (d < wR) { h = 11 + Math.min(2, d * 0.5); T.water[i] = 14; T.mat[i] = SURF.gravel; }
      else if (d < wR + 7) { const t = smooth01((d - wR) / 7); h = lerp(15, h, t); if (d < wR + 2) T.mat[i] = SURF.sand; }
      // boulder outcrops
      const o = fbm(n3, x / 23, z / 23, 2);
      if (o > 0.42 && d > wR + 3) { h += Math.round((o - 0.42) * 12); T.mat[i] = SURF.rock; }
      else if (T.mat[i] === 0 && fbm(n2, x / 13 + 40, z / 13, 2) > 0.38) T.mat[i] = SURF.podzol;
      T.top[i] = Math.round(h);
    });
  } else if (setting === 'lake') {
    T.base = 16; T.sea = 15;
    const lcx = m + S * 0.52, lcz = m + S * 0.27, rx = S * 0.34, rz = S * 0.25;
    const ri = Math.max(12, S * 0.085), icx = lcx + rx * 0.08, icz = lcz - rz * 0.05;
    T.island = { x: Math.round(icx), z: Math.round(icz), r: ri };
    each((x, z, i) => {
      const h0 = 17 + 3.5 * fbm(n1, x / 60, z / 60, 3) + 1.2 * fbm(n2, x / 18, z / 18, 2);
      const ang = Math.atan2(z - lcz, x - lcx);
      const wob = 1 + 0.14 * fbm(n3, Math.cos(ang) * 2.2 + 5, Math.sin(ang) * 2.2 + 5, 2);
      const e = Math.hypot((x - lcx) / (rx * wob), (z - lcz) / (rz * wob));
      let h = h0;
      if (e < 1) { h = 15 - (1 + Math.round(6 * Math.min(1, (1 - e) * 2.2))); T.mat[i] = fbm(n2, x / 9, z / 9, 1) > 0.2 ? SURF.gravel : SURF.sand; }
      else if (e < 1.32) { const t = smooth01((e - 1) / 0.32); h = lerp(14.6, h0, t); if (h < 17) T.mat[i] = SURF.sand; }
      const di = Math.hypot(x - icx, z - icz) / (ri * (1 + 0.12 * fbm(n2, x / 12, z / 12, 2)));
      if (di < 1.35) { const t = smooth01((1.35 - di) / 0.5); const hi = lerp(12, 17.5 + 1.5 * (1 - di), t); if (hi > h) { h = hi; T.mat[i] = h < 16 ? SURF.sand : SURF.grass; } }
      T.top[i] = Math.round(h);
      if (T.top[i] < 15) T.water[i] = 15;
    });
  } else if (setting === 'cliff') {
    T.base = 14; T.sea = -1;
    const L = [14, 25, 36, 50];
    const gxr = m + S * 0.17; // the gorge
    T.gorge = { x: Math.round(gxr) };
    each((x, z, i) => {
      const t = (m + S - z) / S; // 0 at the south edge, 1 at the north edge
      const wig = k => 0.045 * fbm(n1, x / 38 + k * 11, k * 7, 2);
      const e1 = 0.36 + wig(1), e2 = 0.57 + wig(2), e3 = 0.78 + wig(3);
      let h = L[0] + 1.6 * fbm(n2, x / 30, z / 30, 2);
      const step = (e, a, b) => { const s = smooth01((t - e) * S / 3.2 + 0.5); return lerp(a, b, s); };
      h += step(e1, 0, L[1] - L[0]) + step(e2, 0, L[2] - L[1]) + step(e3, 0, L[3] - L[2]);
      h += 1.5 * fbm(n3, x / 26, z / 26, 2);
      if (t > e3) h += Math.min(16, (t - e3) * S * 0.28) * (0.6 + 0.4 * fbm(n1, x / 20, z / 20, 2));
      // the gorge: a deep cut running north from the lowland
      const gc = gxr + 3 * Math.sin(z / 23 + ph);
      const gd = Math.abs(x - gc), gw = 5 + 1.5 * (fbm(n2, 3, z / 25, 2) + 1);
      if (t > e1 - 0.05 && gd < gw + 3) {
        const floorH = L[0] - 3 + Math.max(0, (t - e1) * 10);
        const s = smooth01((gd - gw) / 3);
        h = lerp(floorH, h, s);
        if (gd < gw - 1) T.water[i] = Math.round(floorH) + 1;
      }
      T.top[i] = Math.round(h);
      if (h > L[3] + 8) T.mat[i] = SURF.snow;
    });
  } else if (setting === 'cave') {
    T.base = 12; T.sea = -1;
    T.cfloor = new Int16Array(gx * gz).fill(-1); T.cceil = new Int16Array(gx * gz).fill(-1);
    const sh = { x: Math.round(c), z: Math.round(m + S * 0.86), r: 7 };
    T.shaft = sh;
    const lk = { x: m + S * 0.24, z: m + S * 0.26, rx: S * 0.15, rz: S * 0.11 };
    each((x, z, i) => {
      const surf = 12 + 62 + 3.5 * fbm(n1, x / 50, z / 50, 3) + 1.5 * fbm(n2, x / 17, z / 17, 2);
      T.top[i] = Math.round(surf);
      const ang = Math.atan2(z - c, x - c);
      const wob = 1 + 0.08 * fbm(n3, Math.cos(ang) * 2 + 9, Math.sin(ang) * 2 + 9, 2);
      // a rounded square: more floor than a circle, still no straight walls
      const ex = Math.abs(x - c) / ((S / 2 + 3) * wob), ez = Math.abs(z - c) / ((S / 2 + 3) * wob);
      const e = Math.pow(Math.pow(ex, 2.6) + Math.pow(ez, 2.6), 1 / 2.6);
      if (e < 1) {
        let fl = 12 + Math.round(1.2 * fbm(n2, x / 30, z / 30, 2));
        const el = Math.hypot((x - lk.x) / lk.rx, (z - lk.z) / lk.rz);
        if (el < 1) { fl = 12 - 1 - Math.round(3 * Math.min(1, (1 - el) * 2)); T.water[i] = 12; }
        // a dome with a broad high middle, so tall buildings fit well out towards the walls
        let ceil = fl + Math.round(20 + 38 * Math.sqrt(Math.max(0, 1 - e * e * e * e)) + 3 * fbm(n1, x / 14, z / 14, 2));
        ceil = Math.min(ceil, T.top[i] - 6);
        T.cfloor[i] = fl; T.cceil[i] = ceil;
      }
      if (Math.hypot(x - sh.x, z - sh.z) <= sh.r + 0.4 * fbm(n2, x / 5, z / 5, 1)) { if (T.cfloor[i] < 0) { T.cfloor[i] = 12; } T.cceil[i] = T.top[i] + 1; }
    });
  } else { // sky: islands are made once the buildings are placed
    T.base = 48; T.sea = -1;
  }
  return T;
}

/* Sky islands under groups of buildings: each island is a rounded blob around its members with a hanging rocky underside. */
function genSkyIslands(T, islands, seed, depthScale) {
  const n1 = makeNoise2(seed * 13 + 3), n2 = makeNoise2(seed * 13 + 4);
  for (const I of islands) {
    const cx = (I.x0 + I.x1) / 2, cz = (I.z0 + I.z1) / 2;
    const rx = (I.x1 - I.x0) / 2 + I.pad, rz = (I.z1 - I.z0) / 2 + I.pad;
    const R = Math.max(rx, rz), depthMax = Math.min(34, 6 + R * 0.85) * (depthScale || 1);
    for (let z = Math.floor(cz - rz - 4); z <= cz + rz + 4; z++) for (let x = Math.floor(cx - rx - 4); x <= cx + rx + 4; x++) {
      if (!T.inb(x, z)) continue;
      // superellipse keeps the corners of the building area covered
      const ang = Math.atan2(z - cz, x - cx), wob = 1 + 0.1 * fbm(n1, Math.cos(ang) * 2 + I.x0 * 0.01, Math.sin(ang) * 2, 2);
      const nx = Math.abs(x - cx) / (rx * wob), nz = Math.abs(z - cz) / (rz * wob);
      const e = Math.pow(Math.pow(nx, 4) + Math.pow(nz, 4), 1 / 4);
      if (e > 1) continue;
      const i = T.ix(x, z);
      const top = I.y + (e > 0.86 ? -Math.round((e - 0.86) * 8) : 0) + (I.hills ? Math.round(1.2 * Math.max(0, fbm(n2, x / 14, z / 14, 2)) * (1 - e)) : 0);
      const depth = Math.max(3, Math.round(depthMax * Math.pow(1 - e * e, 0.75) + 3 * fbm(n2, x / 7, z / 7, 2)));
      if (T.top[i] >= 0) { T.top[i] = Math.max(T.top[i], top); T.bot[i] = Math.min(T.bot[i], top - depth); }
      else { T.top[i] = top; T.bot[i] = top - depth; }
      T.mat[i] = SURF.grass;
    }
  }
}

/* ---------- painting ---------- */
const ROCK_MIX = [['stone', 52], ['andesite', 18], ['cobblestone', 8], ['tuff', 10], ['gravel', 4], ['mossy_cobblestone', 8]];
const DARK_ROCK = [['stone', 36], ['andesite', 16], ['tuff', 16], ['cobbled_deepslate', 12], ['deepslate', 12], ['gravel', 8]];
function paintTerrain(ctx, T, styleKey) {
  const g = ctx.g, r = ctx.rng, { sx, sz } = T;
  const rockMix = styleKey === 'fantasy' ? DARK_ROCK : ROCK_MIX;
  // rocky faces: wherever the ground drops 3+ blocks to a neighbour
  const steep = new Uint8Array(sx * sz);
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const h = T.top[T.ix(x, z)];
    if (h < 0) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const hn = T.inb(x + dx, z + dz) ? T.top[T.ix(x + dx, z + dz)] : h;
      if (hn >= 0 && h - hn >= 3) { steep[T.ix(x, z)] = 1; break; }
    }
  }
  const stoneId = g.id('stone'), dirt = 'dirt';
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const i = T.ix(x, z), top = T.top[i];
    if (top < 0) continue;
    const bot = Math.max(0, T.bot[i]);
    let mat = T.mat[i];
    if (steep[i] && mat !== SURF.snow) mat = SURF.rock;
    const sky = T.setting === 'sky';
    // bulk rock
    if (top - 4 >= bot) g.fill(x, bot, z, x, top - 4, z, 'stone');
    if (sky) for (let y = bot; y < top - 3; y++) if (r.chance(0.18)) g.set(x, y, z, blk(mixPick(r, rockMix)));
    // soil
    for (let y = Math.max(bot, top - 3); y < top; y++) {
      let st = dirt;
      if (mat === SURF.rock || mat === SURF.snow) st = blk(mixPick(r, rockMix));
      else if (mat === SURF.sand) st = 'sand';
      else if (mat === SURF.gravel) st = y === top - 1 ? 'gravel' : 'dirt';
      g.set(x, y, z, st);
    }
    let s;
    switch (mat) {
      case SURF.rock: s = blk(mixPick(r, rockMix)); break;
      case SURF.sand: s = 'sand'; break;
      case SURF.gravel: s = r.chance(0.3) ? 'clay' : 'gravel'; break;
      case SURF.snow: s = 'snow_block'; break;
      case SURF.podzol: s = r.chance(0.5) ? 'podzol' : 'coarse_dirt'; break;
      case SURF.moss: s = 'moss_block'; break;
      default: s = 'grass_block';
    }
    g.set(x, top, z, s);
    if (T.water[i] > top) g.fill(x, top + 1, z, x, T.water[i], z, 'water[level=0]');
    // under the floating islands: rough rock
    if (sky && bot > 0) g.set(x, bot, z, blk(mixPick(r, rockMix)));
  }
  // the cavern
  if (T.cfloor) {
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const i = T.ix(x, z), f = T.cfloor[i];
      if (f < 0) continue;
      const ce = T.cceil[i];
      g.fill(x, f + 1, z, x, Math.min(ce - 1, g.sy - 1), z, 'air');
      g.fill(x, Math.max(0, f - 2), z, x, f - 1, z, blk(mixPick(r, DARK_ROCK)));
      g.set(x, f, z, r.chance(0.5) ? 'stone' : blk(mixPick(r, [['tuff', 30], ['andesite', 25], ['gravel', 15], ['moss_block', 15], ['coarse_dirt', 15]])));
      if (T.water[i] > f) g.fill(x, f + 1, z, x, T.water[i], z, 'water[level=0]');
      if (ce < T.top[i]) { g.set(x, ce, z, blk(mixPick(r, DARK_ROCK))); if (r.chance(0.5)) g.set(x, ce + 1, z, blk(mixPick(r, DARK_ROCK))); }
    }
  }
  void stoneId;
}

// stalactites, dripstone, pillars and glowing clusters in the cavern (skipping any cell already built on)
function decorateCave(ctx, T, keepOut) {
  const g = ctx.g, r = ctx.rng;
  if (!T.cfloor) return;
  const drip = (x, y, z, dir, len) => {
    for (let k = 0; k < len; k++) {
      const yy = dir === 'down' ? y - k : y + k;
      if (!g.isAir(x, yy, z)) return;
      const th = k === len - 1 ? 'tip' : k === len - 2 ? 'frustum' : k === 0 ? 'base' : 'middle';
      g.set(x, yy, z, S('pointed_dripstone', { thickness: len === 1 ? 'tip' : th, vertical_direction: dir, waterlogged: 'false' }));
    }
  };
  for (let z = 1; z < T.sz - 1; z++) for (let x = 1; x < T.sx - 1; x++) {
    const i = T.ix(x, z), f = T.cfloor[i];
    if (f < 0 || keepOut(x, z)) continue;
    const ce = T.cceil[i];
    if (ce > T.top[i]) continue;
    const roll = r.next();
    if (roll < 0.012) { // dripstone cone hanging from the ceiling
      const len = r.int(2, 6);
      for (let k = 0; k < Math.min(3, len); k++) for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (k === 0 || (dx === 0 && dz === 0)) { if (g.isAir(x + dx, ce - k, z + dz) && !keepOut(x + dx, z + dz)) g.set(x + dx, ce - k, z + dz, 'dripstone_block'); }
      drip(x, ce - 3, z, 'down', len);
    } else if (roll < 0.03) drip(x, ce - 1, z, 'down', r.int(1, 3));
    else if (roll < 0.042 && T.water[i] < 0) drip(x, f + 1, z, 'up', r.int(1, 3));
    else if (roll < 0.05) { // glowing cluster set into the ceiling
      g.set(x, ce, z, r.chance(0.5) ? 'glowstone' : 'shroomlight');
      if (r.chance(0.5)) g.set(x + 1, ce, z, 'glowstone');
    }
  }
}

/* ---------- ground shaping ---------- */
// Set one column so the ground stands at y: cut what is above, fill what is below.
function setColumn(ctx, T, x, z, y, surface, fill) {
  const g = ctx.g;
  if (!T.inb(x, z)) return;
  const cur = T.stand(x, z), i = T.ix(x, z);
  if (cur < 0) return; // never fill the void
  const cave = T.inCave(x, z);
  if (cur > y) g.fill(x, y + 1, z, x, cave ? Math.min(cur, T.cceil[i] - 1) : cur, z, 'air');
  if (!cave && T.water[i] > y) g.fill(x, y + 1, z, x, T.water[i], z, 'air');
  if (cur < y) {
    const fb = fill || 'dirt';
    if (typeof fb === 'function') { for (let yy = cur + 1; yy < y; yy++) g.set(x, yy, z, fb()); }
    else g.fill(x, cur + 1, z, x, y - 1, z, fb);
  }
  if (surface) g.set(x, y, z, typeof surface === 'function' ? surface() : surface);
  T.setStand(x, z, y);
  if (T.water[i] >= 0 && T.water[i] <= y + 0) T.water[i] = -1;
}

// Flat pad over [x0..x1]x[z0..z1] at height y.
// mode 'walls': retaining walls where the edge drops or rises 2+; 'bank': soft grass banks; 'found': foundation fill, short aprons.
function shapePad(ctx, T, x0, z0, x1, z1, y, o) {
  o = o || {};
  const g = ctx.g, P = o.P, r = ctx.rng;
  const mode = o.mode || 'bank';
  const grass = 'grass_block';
  const fillF = mode === 'found' ? () => pm(ctx, P, 'found') : mode === 'walls' ? () => (r.chance(0.5) ? 'dirt' : 'stone') : 'dirt';
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!T.inb(x, z) || T.stand(x, z) < 0) continue;
    const surf = o.surface ? o.surface : grass;
    setColumn(ctx, T, x, z, y, surf, fillF);
    T.claim[T.ix(x, z)] = Math.max(T.claim[T.ix(x, z)], o.claim || 1);
  }
  const ring = o.ring === undefined ? (mode === 'found' ? 2 : 6) : o.ring;
  if (mode === 'walls') retainEdges(ctx, T, x0, z0, x1, z1, y, P, o);
  blendAround(ctx, T, x0, z0, x1, z1, y, ring, mode === 'walls' ? 1 : 0);
}

// soften the ground around a pad towards its height (only unclaimed columns)
function blendAround(ctx, T, x0, z0, x1, z1, y, ring, keepWallLine) {
  if (ring <= 0) return;
  for (let z = z0 - ring; z <= z1 + ring; z++) for (let x = x0 - ring; x <= x1 + ring; x++) {
    if (!T.inb(x, z) || (x >= x0 && x <= x1 && z >= z0 && z <= z1)) continue;
    const i = T.ix(x, z);
    if (T.claim[i]) continue;
    const cur = T.stand(x, z);
    if (cur < 0) continue;
    const d = Math.max(x0 - x, x - x1, z0 - z, z - z1, 0);
    if (keepWallLine && d <= 1 && Math.abs(cur - y) >= 2) continue;
    const want = Math.round(lerp(y, cur, smooth01((d - 0.5) / ring)));
    if (want === cur || T.wet(x, z) && want < T.water[i]) continue;
    setColumn(ctx, T, x, z, want, 'grass_block', 'dirt');
  }
}

// retaining walls on the pad edge (pad higher than outside) or the first outside ring (pad cut into a slope)
function retainEdges(ctx, T, x0, z0, x1, z1, y, P, o) {
  const g = ctx.g;
  const rw = () => pm(ctx, P, 'retain');
  const cap = P && P.wallBlock ? blk(baseName(P.wallBlock)) : null;
  for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const inside = x >= x0 && x <= x1 && z >= z0 && z <= z1;
    const edge = inside && (x === x0 || x === x1 || z === z0 || z === z1);
    if (!edge && inside) continue;
    if (!T.inb(x, z)) continue;
    if (edge) {
      // outside neighbour heights: if the land falls away, the pad edge becomes a wall down to it
      let lo = 9999;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx >= x0 && nx <= x1 && nz >= z0 && nz <= z1) continue;
        const h = T.stand(nx, nz);
        if (h >= 0) lo = Math.min(lo, h);
      }
      if (lo < y - 1 && lo !== 9999) {
        for (let yy = lo + 1; yy <= y; yy++) g.set(x, yy, z, rw());
        if (cap && y - lo >= 3 && !(o && o.noParapet)) g.set(x, y + 1, z, cap);
      }
    } else {
      const i = T.ix(x, z);
      if (T.claim[i]) continue;
      const h = T.stand(x, z);
      if (h > y + 1) { for (let yy = y + 1; yy <= h; yy++) g.set(x, yy, z, rw()); T.claim[i] = 1; }
    }
  }
}

// trees and flowers on untouched grass, keeping clear of everything built
function natureFill(ctx, T, P, opt) {
  const g = ctx.g, r = ctx.rng;
  const dens = opt.trees || 0.004, flowers = opt.flowers || 0.03;
  const kinds = opt.kinds || ['oak'];
  for (let z = 3; z < T.sz - 3; z++) for (let x = 3; x < T.sx - 3; x++) {
    const i = T.ix(x, z);
    if (T.claim[i] || T.wet(x, z)) continue;
    const y = T.stand(x, z);
    if (y < 0 || T.inCave(x, z)) continue;
    if (stName(g.get(x, y, z)) !== 'grass_block' || !g.isAir(x, y + 1, z)) continue;
    const roll = r.next();
    if (roll < dens) {
      let ok = true;
      for (let dz = -3; dz <= 3 && ok; dz++) for (let dx = -3; dx <= 3; dx++) if (!T.inb(x + dx, z + dz) || T.claim[T.ix(x + dx, z + dz)]) { ok = false; break; }
      if (ok && g.isAir(x, y + 6, z)) treeAt(ctx, x, y + 1, z, r.pick(kinds));
    } else if (roll < dens + flowers) {
      const f = r.chance(0.35) ? (r.chance(0.5) ? 'fern' : 'sweet_berry_bush[age=3]') : r.pick(P.flowers);
      if (f === 'sweet_berry_bush[age=3]' && !opt.berries) continue;
      g.set(x, y + 1, z, f);
    } else if (roll < dens + flowers + (opt.tall || 0.02)) {
      const tf = r.pick(['tall_grass', 'large_fern', 'tall_grass']);
      if (g.isAir(x, y + 2, z)) { g.set(x, y + 1, z, S(tf, { half: 'lower' })); g.set(x, y + 2, z, S(tf, { half: 'upper' })); }
    }
  }
}
