/* Megabase Maker - the composer: the building program, placement on the terrain (scored against slope, water,
 * distance and the setting), the path network (routes with stairs, bridges over water, gorges and the sky),
 * outdoor plots and perimeter walls. */
'use strict';

/* ---------- the program: which buildings a base gets ---------- */
// W: width across the front, D: depth, F: floors. Rooms fill the floors from the ground up.
const WING_TYPES = {
  keep: { W: 19, D: 19, F: 3, rooms: ['kitchen', 'lounge', 'master', 'guest'] },
  workshop: { W: 17, D: 17, F: 2, rooms: ['workshop', 'annex'] },
  arcane: { W: 17, D: 17, F: 3, rooms: ['library', 'brewing', 'enchanting'] },
  trade: { W: 19, D: 29, F: 2, rooms: ['trading', 'trading'] },
  portal: { W: 15, D: 17, F: 2, rooms: ['portal', 'vault'] },
  green: { W: 21, D: 19, F: 1, rooms: ['greenhouse'] },
  annex: { W: 17, D: 19, F: 2, rooms: ['annex', 'gallery'] },
  guest: { W: 17, D: 17, F: 2, rooms: ['guest', 'lounge'] },
  smelt: { W: 17, D: 17, F: 2, rooms: ['workshop', 'annex'] },
};
const ROOM_FEATURE = { kitchen: 'kitchen', master: 'bedrooms', guest: 'bedrooms', workshop: 'workshop', library: 'library', brewing: 'brewing', enchanting: 'enchanting', trading: 'trading', portal: 'portal', vault: 'vault', greenhouse: 'greenhouse' };

// rooms for the extra storeys of bigger bases
const FILL_ROOMS = { keep: ['guest', 'library', 'lounge'], workshop: ['annex', 'gallery'], arcane: ['library', 'gallery'], trade: ['trading', 'trading'], portal: ['vault', 'gallery'],
  annex: ['annex', 'gallery'], guest: ['guest', 'lounge'], smelt: ['annex', 'workshop'] };
function makeProgram(styleKey, Z, F, sizeKey) {
  const enchantUp = (styleKey === 'fantasy' || styleKey === 'organic') && F.enchanting;
  const roomOk = r => !(r === 'enchanting' && enchantUp) && (!ROOM_FEATURE[r] || F[ROOM_FEATURE[r]]);
  const sc = (Z.scale || 1) * ((STYLES[styleKey] && STYLES[styleKey].wingScale) || 1), xf = Z.extraFloors || 0, odd = v => { v = Math.round(v); return v % 2 ? v : v + 1; };
  const order = ['keep', 'workshop', 'arcane', 'trade', 'portal', 'green', 'annex', 'guest', 'smelt', 'annex', 'guest', 'annex', 'guest', 'annex', 'trade', 'guest', 'annex', 'smelt'];
  const wings = [], used = {};
  for (const t of order) {
    if (wings.length >= Z.wings) break;
    const spec = WING_TYPES[t];
    let rooms = spec.rooms.filter(roomOk);
    if (t === 'trade' && rooms.length) rooms = sizeKey === 'medium' ? ['trading'] : rooms;
    if (!rooms.length) continue;
    if ((t === 'annex' || t === 'guest') && used[t] && wings.length < Z.wings) rooms = t === 'annex' ? ['annex', 'lounge'] : (F.bedrooms ? ['guest', 'gallery'] : ['lounge', 'gallery']);
    used[t] = (used[t] || 0) + 1;
    const base = Math.min(spec.F, rooms.length);
    rooms = rooms.slice(0, base);
    if (t !== 'green') for (const r of (FILL_ROOMS[t] || ['lounge', 'gallery']).filter(roomOk).slice(0, xf)) rooms.push(r);
    while (t !== 'green' && rooms.length < base + xf) rooms.push(F.bedrooms ? 'guest' : 'lounge');
    wings.push({ type: t, nameKey: t, W: odd(spec.W * sc), D: odd(spec.D * sc), F: rooms.length, rooms });
  }
  return { wings, enchantUp };
}

/* ---------- layout context and terrain statistics ---------- */
function makeLayout(T, S, m, rng, style, setting, F) {
  const gx = T.sx, gz = T.sz, n = gx * gz;
  return {
    T, S, m, gx, gz, rng, style, setting, F, placed: [], islands: [],
    taken: new Uint8Array(n), net: new Uint8Array(n), netY: new Int16Array(n).fill(-1), blocked: new Uint8Array(n),
    roads: [], bridges: [], lamps: [],
  };
}
function satBuild(L) {
  const { T, gx, gz } = L, W1 = gx + 1, n = W1 * (gz + 1);
  const sH = new Float64Array(n), sH2 = new Float64Array(n), sV = new Int32Array(n), sW = new Int32Array(n), sC = new Int32Array(n);
  for (let z = 0; z < gz; z++) {
    let rH = 0, rH2 = 0, rV = 0, rW = 0, rC = 0;
    for (let x = 0; x < gx; x++) {
      const i = z * gx + x, h = T.stand(x, z);
      if (h >= 0) { rH += h; rH2 += h * h; rV++; }
      if (T.water[i] >= 0) rW++;
      if (!T.cfloor || T.cfloor[i] >= 0) rC++;
      const j = (z + 1) * W1 + x + 1;
      sH[j] = sH[j - W1] + rH; sH2[j] = sH2[j - W1] + rH2; sV[j] = sV[j - W1] + rV; sW[j] = sW[j - W1] + rW; sC[j] = sC[j - W1] + rC;
    }
  }
  L.sat = { sH, sH2, sV, sW, sC, W1 };
}
function satTaken(L) {
  const { gx, gz, taken } = L, W1 = gx + 1, s = new Int32Array(W1 * (gz + 1));
  for (let z = 0; z < gz; z++) { let r = 0; for (let x = 0; x < gx; x++) { r += taken[z * gx + x]; const j = (z + 1) * W1 + x + 1; s[j] = s[j - W1] + r; } }
  L.satT = s;
}
function rsum(a, W1, x0, z0, x1, z1) { return a[(z1 + 1) * W1 + x1 + 1] - a[z0 * W1 + x1 + 1] - a[(z1 + 1) * W1 + x0] + a[z0 * W1 + x0]; }
function rectStats(L, x0, z0, x1, z1) {
  const s = L.sat, W1 = s.W1, n = (x1 - x0 + 1) * (z1 - z0 + 1);
  const v = rsum(s.sV, W1, x0, z0, x1, z1), sh = rsum(s.sH, W1, x0, z0, x1, z1), sh2 = rsum(s.sH2, W1, x0, z0, x1, z1);
  const mean = v ? sh / v : 0;
  return { n, valid: v, mean, sd: v ? Math.sqrt(Math.max(0, sh2 / v - mean * mean)) : 0, water: rsum(s.sW, W1, x0, z0, x1, z1), cave: rsum(s.sC, W1, x0, z0, x1, z1) };
}
const inRect = (r, x, z) => x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3];
function frontStrip(x0, z0, x1, z1, front, depth) {
  if (front === 'south') return [x0, z1 + 1, x1, z1 + depth];
  if (front === 'north') return [x0, z0 - depth, x1, z0 - 1];
  if (front === 'east') return [x1 + 1, z0, x1 + depth, z1];
  return [x0 - depth, z0, x0 - 1, z1];
}
function markTaken(L, x0, z0, x1, z1, v) {
  for (let z = Math.max(0, z0); z <= Math.min(L.gz - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(L.gx - 1, x1); x++) L.taken[z * L.gx + x] = v === undefined ? 1 : v;
}
// a height for the pad under a rect: the mean, or a low percentile on cliffs (cut into the slope rather than fill)
function padHeight(L, x0, z0, x1, z1, pct) {
  const hs = [];
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const h = L.T.stand(x, z); if (h >= 0) hs.push(h); }
  if (!hs.length) return L.T.base;
  hs.sort((a, b) => a - b);
  return hs[Math.min(hs.length - 1, Math.floor(hs.length * (pct === undefined ? 0.5 : pct)))];
}

/* ---------- scored placement ----------
 * M: { W, D, gap, fclear, band:[a,b] (fraction of the site from the plaza), high, edge, cluster, waterOk, needH, front, prefer(x,z,st) } */
function placeRect(L, M) {
  const { S, m, rng, T } = L;
  const step = S >= 200 ? 3 : 2, edge = M.margin === undefined ? 6 : M.margin;
  let best = null, bs = -1e9;
  const pc = L.pc || [m + S / 2, m + S / 2];
  const others = L.placed.filter(p => p.kind === 'building');
  for (const orient of M.orients || [0, 1]) {
    const ex = orient ? M.D : M.W, ez = orient ? M.W : M.D;
    for (let z0 = m + edge; z0 + ez - 1 <= m + S - 1 - edge; z0 += step) for (let x0 = m + edge; x0 + ex - 1 <= m + S - 1 - edge; x0 += step) {
      const x1 = x0 + ex - 1, z1 = z0 + ez - 1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      const front = M.front || (orient ? (pc[0] > cx ? 'east' : 'west') : (pc[1] > cz ? 'south' : 'north'));
      if (M.front && ((orient === 1) !== (front === 'east' || front === 'west'))) continue;
      const g = M.gap;
      if (rsum(L.satT, L.gx + 1, Math.max(0, x0 - g), Math.max(0, z0 - g), Math.min(L.gx - 1, x1 + g), Math.min(L.gz - 1, z1 + g))) continue;
      const fs = frontStrip(x0, z0, x1, z1, front, M.fclear || 1);
      if (fs[0] < 0 || fs[1] < 0 || fs[2] >= L.gx || fs[3] >= L.gz) continue;
      if (M.fclear && rsum(L.satT, L.gx + 1, fs[0], fs[1], fs[2], fs[3])) continue;
      const st = rectStats(L, x0, z0, x1, z1);
      if (st.valid < st.n) continue;
      if (T.cfloor && st.cave < st.n) continue;
      if (st.water > st.n * (M.waterOk || 0.02)) continue;
      if (M.needH && T.cceil) {
        let lo = 1e9;
        for (const [sx, sz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [cx | 0, cz | 0], [cx | 0, z0], [cx | 0, z1], [x0, cz | 0], [x1, cz | 0]]) lo = Math.min(lo, T.ceilAt(sx, sz) - T.stand(sx, sz));
        if (lo < M.needH) continue;
      }
      let s = -(M.flat || 3) * st.sd;
      const d = Math.hypot(cx - pc[0], cz - pc[1]) / S;
      if (M.band) s -= 60 * Math.max(0, M.band[0] - d, d - M.band[1]);
      if (M.high) s += M.high * st.mean;
      if (M.edge) s += M.edge * 12 * d;
      if (M.target) s -= (M.pull || 0.6) * Math.hypot(cx - M.target[0], cz - M.target[1]);
      const fst = rectStats(L, fs[0], fs[1], fs[2], fs[3]);
      if (fst.valid) s -= 2 * Math.max(0, Math.abs(fst.mean - st.mean) - 2) + 30 * fst.water / fst.n;
      if (M.cluster && others.length) {
        let nd = 1e9;
        for (const p of others) nd = Math.min(nd, Math.max(p.x0 - x1, x0 - p.x1, p.z0 - z1, z0 - p.z1, 0));
        s -= M.cluster * Math.max(0, nd - (M.gap + 9));
      }
      if (M.prefer) s += M.prefer(cx, cz, st, x0, z0, x1, z1);
      s += rng.next() * (M.jitter === undefined ? 5 : M.jitter);
      if (s > bs) { bs = s; best = { x0, z0, x1, z1, front, orient, st }; }
    }
  }
  return best;
}
function commit(L, M, r) {
  Object.assign(M, { x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, front: r.front });
  markTaken(L, r.x0, r.z0, r.x1, r.z1);
  if (M.fclear) { const fs = frontStrip(r.x0, r.z0, r.x1, r.z1, r.front, M.fclear); markTaken(L, fs[0], fs[1], fs[2], fs[3]); }
  L.placed.push(M);
  satTaken(L);
  return M;
}

/* ---------- the sky: a constellation of islands at different heights, each linked to its parent ---------- */
function placeSky(L, M, parents) {
  const { rng, m, S } = L;
  let best = null, bs = -1e9;
  for (const I of parents) for (const side of ['north', 'south', 'east', 'west']) for (let k = 0; k < 6; k++) {
    const gap = rng.int(9, 15), horiz = side === 'east' || side === 'west';
    const ex = horiz ? M.D : M.W, ez = horiz ? M.W : M.D; // the front faces the parent
    let x0, z0;
    if (side === 'south') { z0 = I.z1 + gap; x0 = rng.int(I.x0 - ex + 8, I.x1 - 7); }
    else if (side === 'north') { z0 = I.z0 - gap - ez + 1; x0 = rng.int(I.x0 - ex + 8, I.x1 - 7); }
    else if (side === 'east') { x0 = I.x1 + gap; z0 = rng.int(I.z0 - ez + 8, I.z1 - 7); }
    else { x0 = I.x0 - gap - ex + 1; z0 = rng.int(I.z0 - ez + 8, I.z1 - 7); }
    const x1 = x0 + ex - 1, z1 = z0 + ez - 1;
    if (x0 < m + 8 || z0 < m + 8 || x1 > m + S - 9 || z1 > m + S - 9) continue;
    const pad = M.fclear || 3;
    let clash = false;
    for (const J of L.islands) if (x0 - pad - 7 <= J.x1 && x1 + pad + 7 >= J.x0 && z0 - pad - 7 <= J.z1 && z1 + pad + 7 >= J.z0) { clash = true; break; }
    if (clash) continue;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    let s = -0.35 * Math.hypot(cx - L.pc[0], cz - L.pc[1]) + rng.next() * 12 + (I.main ? 10 : 0) + (side === 'north' ? 4 : 0);
    if (M.edge) s += 0.5 * Math.hypot(cx - L.pc[0], cz - L.pc[1]);
    if (s > bs) bs = s, best = { x0, z0, x1, z1, front: OPP[side], parent: I };
  }
  if (!best) return null;
  Object.assign(M, { x0: best.x0, z0: best.z0, x1: best.x1, z1: best.z1, front: best.front });
  const pad = 3, fc = M.fclear || 3;
  const I = { x0: best.x0 - pad, z0: best.z0 - pad, x1: best.x1 + pad, z1: best.z1 + pad, pad: 2, hills: true, parent: best.parent, members: [M] };
  if (best.front === 'north') I.z0 -= fc; else if (best.front === 'south') I.z1 += fc; else if (best.front === 'east') I.x1 += fc; else I.x0 -= fc;
  I.y = clamp(best.parent.y + rng.int(-3, 3), L.T.base - 8, L.T.base + 8);
  M.y = I.y; M.island = I;
  L.islands.push(I);
  L.placed.push(M);
  return M;
}

/* ---------- routing: Dijkstra over the ground, with straight bridge jumps across gaps ---------- */
class MinHeap {
  constructor() { this.k = []; this.v = []; }
  push(key, val) {
    const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], last = k.length - 1, lk = k[last], lv = v[last];
    k.pop(); v.pop();
    if (last > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= last) break;
        if (c + 1 < last && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
  get size() { return this.k.length; }
}
// cells a path may not use: building footprints (with a margin), plots, perimeter lines
function blockRect(L, x0, z0, x1, z1, margin, v) {
  for (let z = Math.max(0, z0 - margin); z <= Math.min(L.gz - 1, z1 + margin); z++) for (let x = Math.max(0, x0 - margin); x <= Math.min(L.gx - 1, x1 + margin); x++) L.blocked[z * L.gx + x] = v || 1;
}
function route(L, sx, sz, goal, opt) {
  opt = opt || {};
  const { T, gx, gz, blocked } = L, n = gx * gz;
  const dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), jump = new Uint8Array(n);
  const H = new Int16Array(n);
  for (let i = 0; i < n; i++) H[i] = T.stand(i % gx, (i / gx) | 0);
  const wet = i => T.water[i] >= 0, cave = !!T.cfloor;
  const land = i => H[i] >= 0 && !wet(i) && (!cave || T.cfloor[i] >= 0);
  const noise = L.style.key === 'organic' ? L.curve : null;
  const s0 = sz * gx + sx;
  if (!land(s0)) return null;
  const heap = new MinHeap();
  dist[s0] = 0; heap.push(0, s0);
  const DX = [1, -1, 0, 0], DZ = [0, 0, 1, -1], K = opt.maxJump || 72;
  let found = -1;
  while (heap.size) {
    const i = heap.pop(), di = dist[i];
    if (i !== s0 && goal(i)) { found = i; break; }
    const x = i % gx, z = (i - x) / gx, h = H[i];
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], nz = z + DZ[d];
      if (nx < 1 || nz < 1 || nx >= gx - 1 || nz >= gz - 1) continue;
      const j = nz * gx + nx;
      if (blocked[j] && !goal(j) && !(L.walkMargins && blocked[j] === 1)) continue;
      if (land(j)) {
        const dh = Math.abs(H[j] - h);
        let c = 1 + 2 * dh + (dh > 1 ? 7 * (dh - 1) : 0);
        if (noise) c += noise[j];
        if (prev[i] >= 0 && !jump[i]) { const pi = prev[i]; if ((i - pi) !== (j - i)) c += 0.6; }
        if (di + c < dist[j]) { dist[j] = di + c; prev[j] = i; jump[j] = 0; heap.push(di + c, j); }
      }
      // a bridge: the next cell is a gap (water, void or a drop), land again within K cells
      const gapCell = k => { const jj = k; return !land(jj) || H[jj] < h - 3; };
      if (!gapCell(j)) continue;
      for (let k = 2; k <= K; k++) {
        const bx = x + DX[d] * k, bz = z + DZ[d] * k;
        if (bx < 1 || bz < 1 || bx >= gx - 1 || bz >= gz - 1) break;
        const b = bz * gx + bx;
        if (blocked[b] && !goal(b) && !(L.walkMargins && blocked[b] === 1)) break;
        if (gapCell(b)) continue;
        if (land(b) && Math.abs(H[b] - h) <= Math.max(3, k * 0.6)) {
          // the cell after the landing must be land too, so the bridge lands on solid ground
          const c = 8 + 2.4 * k;
          if (di + c < dist[b]) { dist[b] = di + c; prev[b] = i; jump[b] = 1; heap.push(di + c, b); }
        }
        break;
      }
    }
  }
  if (found < 0) return null;
  const path = [];
  for (let i = found; i >= 0; i = prev[i]) path.push({ x: i % gx, z: (i / gx) | 0, jump: jump[i] === 1 });
  path.reverse();
  return path;
}

/* ---------- laying a route: graded paths with stairs, and bridges for the jumps ---------- */
function smoothHeights(t, y0, y1) {
  const n = t.length, y = t.slice();
  if (y0 !== undefined) y[0] = y0;
  if (y1 !== undefined) y[n - 1] = y1;
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 1; i < n; i++) y[i] = clamp(y[i], y[i - 1] - 1, y[i - 1] + 1);
    if (y1 !== undefined) y[n - 1] = y1;
    for (let i = n - 2; i >= 0; i--) y[i] = clamp(y[i], y[i + 1] - 1, y[i + 1] + 1);
    if (y0 !== undefined) y[0] = y0;
  }
  return y;
}
function layRoute(ctx, L, path, opt) {
  const { T, gx } = L, g = ctx.g, P = opt.P, half = opt.half === undefined ? 1 : opt.half;
  const surf = () => pm(ctx, P, opt.surface || 'path');
  const stairN = opt.stairs || shapedOf(baseName(P.trim), 'stairs') || 'stone_brick_stairs';
  // split into land runs and bridge jumps
  const runs = [];
  let cur = [path[0]];
  for (let i = 1; i < path.length; i++) {
    if (path[i].jump) { runs.push(cur); runs.push({ bridge: [path[i - 1], path[i]] }); cur = [path[i]]; }
    else cur.push(path[i]);
  }
  runs.push(cur);
  // bridge deck heights first: clear of the water below, and the runs ramp to meet them
  const ends = new Map();
  for (const r of runs) if (r.bridge) {
    const [a, b] = r.bridge;
    let lo = -1;
    const ax = a.x === b.x ? 'z' : 'x', dd = Math.sign(ax === 'x' ? b.x - a.x : b.z - a.z);
    for (let k = 1; ; k++) { const x = ax === 'x' ? a.x + dd * k : a.x, z = ax === 'z' ? a.z + dd * k : a.z; if (x === b.x && z === b.z) break; const i = z * gx + x; lo = Math.max(lo, T.water[i] >= 0 ? T.water[i] + 2 : -1); }
    let ya = Math.max(T.stand(a.x, a.z), lo), yb = Math.max(T.stand(b.x, b.z), lo);
    if (a.x === path[0].x && a.z === path[0].z && opt.y0 !== undefined) ya = opt.y0;
    ends.set(a, ya); ends.set(b, yb);
    r.ya = ya; r.yb = yb;
  }
  const out = [];
  for (let ri = 0; ri < runs.length; ri++) {
    const r = runs[ri];
    if (r.bridge) { out.push(r); continue; }
    const t = r.map(c => T.stand(c.x, c.z));
    const y0 = ri === 0 ? opt.y0 : ends.get(r[0]);
    let y1 = ends.get(r[r.length - 1]);
    if (ri === runs.length - 1 && opt.y1 !== undefined) y1 = opt.y1;
    const ys = smoothHeights(t, y0, y1);
    for (let i = 0; i < r.length; i++) {
      const c = r[i], y = ys[i];
      const nb = r[i + 1] || null, pb = r[i - 1] || null;
      const dir = nb ? [nb.x - c.x, nb.z - c.z] : pb ? [c.x - pb.x, c.z - pb.z] : [0, 1];
      const px = -dir[1], pz = dir[0];
      // the climb direction if the next cell is one higher
      let st = null;
      if (pb && ys[i - 1] === y - 1) st = HORIZ.find(d => DIRS[d][0] === c.x - pb.x && DIRS[d][2] === c.z - pb.z);
      else if (nb && ys[i + 1] === y - 1) st = HORIZ.find(d => DIRS[d][0] === c.x - nb.x && DIRS[d][2] === c.z - nb.z);
      for (let k = -half; k <= half; k++) {
        const x = c.x + px * k, z = c.z + pz * k;
        if (!T.inb(x, z)) continue;
        const j = z * gx + x;
        if (L.blocked[j] === 2 || L.net[j]) continue; // building footprints, paths already laid
        const cur = T.stand(x, z);
        if (cur < 0) continue;
        setColumn(ctx, T, x, z, y, null, () => pm(ctx, P, 'found'));
        g.set(x, y, z, st ? stairsSt(stairN, st, 'bottom') : surf());
        for (let yy = y + 1; yy <= Math.max(y + 3, cur + 2); yy++) { const b = g.get(x, yy, z); if (b !== 'air' && !/door|lantern|_bed|chest|_sign|bell/.test(b)) g.set(x, yy, z, 'air'); }
        T.claim[j] = Math.max(T.claim[j], 2);
        L.net[j] = 1; L.netY[j] = y;
      }
      // an edge railing where the side drops away
      if (opt.rail) for (const k of [-half - 1, half + 1]) {
        const x = c.x + px * k, z = c.z + pz * k;
        if (!T.inb(x, z)) continue;
        const j = z * gx + x;
        if (L.net[j] || L.blocked[j]) continue;
        const hs = T.stand(x, z);
        if (hs >= 0 && hs < y - 2 && g.isAir(x, y + 1, z)) { g.set(x, y, z, pm(ctx, P, 'found')); g.set(x, y + 1, z, blk(baseName(P.wallBlock))); T.claim[j] = Math.max(T.claim[j], 1); }
      }
      if (opt.lamps && i % opt.lamps === Math.floor(opt.lamps / 2) && r.length > 6) L.lamps.push({ x: c.x + px * (half + 1), z: c.z + pz * (half + 1), y, side: [px, pz] });
      markLit(ctx, c.x - half - 2, c.z - half - 2, c.x + half + 2, c.z + half + 2);
    }
    r.ys = ys;
    out.push(r);
  }
  // bridges
  for (const r of out) if (r.bridge) {
    const [a, b] = r.bridge, axis = a.x === b.x ? 'z' : 'x';
    const a0 = axis === 'x' ? Math.min(a.x, b.x) : Math.min(a.z, b.z), a1 = axis === 'x' ? Math.max(a.x, b.x) : Math.max(a.z, b.z);
    const c = axis === 'x' ? a.z : a.x;
    const fwd = (axis === 'x' ? b.x - a.x : b.z - a.z) > 0;
    const yA = fwd ? r.ya : r.yb, yB = fwd ? r.yb : r.ya;
    const groundAt = av => { const x = axis === 'x' ? av : c, z = axis === 'x' ? c : av; return T.inb(x, z) ? T.stand(x, z) : -1; };
    bridge(ctx, P, opt.bridge || L.style.bridge, axis, a0, a1, c, yA, yB, 2 * half + 1, groundAt);
    for (let av = a0; av <= a1; av++) for (let k = -half - 2; k <= half + 2; k++) {
      const x = axis === 'x' ? av : c + k, z = axis === 'x' ? c + k : av;
      if (T.inb(x, z)) { T.claim[z * gx + x] = Math.max(T.claim[z * gx + x], 2); L.blocked[z * gx + x] = Math.max(L.blocked[z * gx + x], 1); }
    }
    L.bridges.push({ axis, a0, a1, c, yA, yB });
  }
  return out;
}

// connect a door to the network: a short level stub from the door, then a route
function connect(ctx, L, M, P, opt) {
  opt = opt || {};
  const T = L.T, port = M.port;
  if (!port) return false;
  const [sx, sz] = port.out;
  // stub: from the door step to the start cell, level with the floor
  for (const [x, z] of port.stub) for (const [ox, oz] of port.wide) {
    const xx = x + ox, zz = z + oz;
    if (!T.inb(xx, zz) || L.blocked[zz * L.gx + xx] === 2) continue;
    setColumn(ctx, T, xx, zz, port.y, pm(ctx, P, 'path'), () => pm(ctx, P, 'found'));
    T.claim[zz * L.gx + xx] = Math.max(T.claim[zz * L.gx + xx], 2);
    markLit(ctx, xx - 2, zz - 2, xx + 2, zz + 2);
  }
  const saved = [];
  for (const [x, z] of port.stub) { const j = z * L.gx + x; saved.push([j, L.blocked[j]]); L.blocked[j] = 0; }
  const sj = sz * L.gx + sx; saved.push([sj, L.blocked[sj]]); L.blocked[sj] = 0;
  const path = route(L, sx, sz, i => L.net[i] === 1, opt);
  for (const [j, v] of saved) L.blocked[j] = v;
  if (!path || path.length < 2) return false;
  const goalI = path[path.length - 1].z * L.gx + path[path.length - 1].x;
  layRoute(ctx, L, path, Object.assign({ P, y0: port.y, y1: L.netY[goalI] >= 0 ? L.netY[goalI] : undefined, half: 1, lamps: 11, rail: true }, opt));
  return true;
}

/* ---------- ground under a placed thing ---------- */
function padFor(ctx, L, M, mode, extra) {
  const T = L.T, P = M.P || L.P, e = extra || {};
  let x0 = M.x0 - 1, z0 = M.z0 - 1, x1 = M.x1 + 1, z1 = M.z1 + 1;
  const fd = e.front === undefined ? 4 : e.front;
  if (M.front === 'south') z1 += fd; else if (M.front === 'north') z0 -= fd; else if (M.front === 'east') x1 += fd; else x0 -= fd;
  shapePad(ctx, T, x0, z0, x1, z1, M.y, { mode, P, claim: 3, surface: e.surface, ring: e.ring, noParapet: e.noParapet });
  markLit(ctx, x0 - 2, z0 - 2, x1 + 2, z1 + 2);
}

/* ---------- outdoor plots ---------- */
const CROP_STATES = [S('wheat', { age: 7 }), S('carrots', { age: 7 }), S('potatoes', { age: 7 }), S('beetroots', { age: 3 })];
function plotFrame(ctx, p) { return new Frame(ctx.g, p.x0, p.z0, p.x1, p.z1, p.front); }
// border around a plot (fence / hedge / wall) with a gate in the middle of the front side
function plotBorder(ctx, p, P, kind) {
  const fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D, mid = W >> 1;
  const fence = blk(baseName(kind === 'hedge' ? P.hedge : P.fence));
  const gateWood = P.wood;
  fr.ring(0, (u, v, out, side) => {
    if (side === 'front' && Math.abs(u - mid) <= 1) {
      if (u === mid) fr.set(u, y + 1, v, S(gateWood + '_fence_gate', { facing: fr.dir('front'), in_wall: 'false', open: 'false', powered: 'false' }));
      else fr.set(u, y + 1, v, blk(baseName(P.fence)));
      return;
    }
    fr.set(u, y + 1, v, kind === 'hedge' ? blk(baseName(P.hedge)) : fence);
    if (kind === 'hedge' && (u + v) % 3) fr.set(u, y + 2, v, blk(baseName(P.hedge)));
  });
  return fr;
}
function cropField(ctx, L, p, P) {
  const fr = plotBorder(ctx, p, P, L.style.key === 'organic' || L.style.key === 'fantasy' ? 'hedge' : 'fence'), y = p.y, W = fr.W, D = fr.D;
  // 9x9 hydrated blocks: water in the middle, farmland around
  let k = 0;
  for (let v0 = 1; v0 + 8 <= D - 2; v0 += 10) for (let u0 = 1; u0 + 8 <= W - 2; u0 += 10) {
    const crop = CROP_STATES[k++ % 4];
    for (let v = 0; v < 9; v++) for (let u = 0; u < 9; u++) {
      if (u === 4 && v === 4) { fr.set(u0 + u, y, v0 + v, 'water[level=0]'); fr.set(u0 + u, y + 1, v0 + v, 'lily_pad'); continue; }
      fr.set(u0 + u, y, v0 + v, S('farmland', { moisture: 7 })); fr.set(u0 + u, y + 1, v0 + v, crop);
      ctx.count('cropBlocks');
    }
    // a scarecrow in one of the corners
    if (k % 2 === 1) { fr.set(u0 + 8, y + 1, v0, 'air'); fr.set(u0 + 8, y + 1, v0, blk(baseName(P.fence))); fr.set(u0 + 8, y + 2, v0, 'hay_block[axis=y]'); fr.set(u0 + 8, y + 3, v0, S('carved_pumpkin', { facing: fr.dir('front') })); }
  }
  fr.set(1, y + 1, 0 + 1, workstation('composter'));
  markNoLight(ctx, p.x0, y + 1, p.z0, p.x1, y + 1, p.z1, 2);
  return 'Hydrated 9x9 fields of wheat, carrots, potatoes and beetroot';
}
function caneFarm(ctx, L, p, P) {
  const fr = plotBorder(ctx, p, P, 'fence'), y = p.y, W = fr.W, D = fr.D;
  for (let u = 1; u <= W - 2; u++) {
    const water = (u - 1) % 3 === 1;
    for (let v = 2; v <= D - 2; v++) {
      if (water) { fr.set(u, y, v, 'water[level=0]'); continue; }
      fr.set(u, y, v, (u + v) % 2 ? 'sand' : 'dirt');
      fr.fill(u, y + 1, v, u, y + 3, v, S('sugar_cane', { age: 0 }));
    }
  }
  markNoLight(ctx, p.x0, y + 1, p.z0, p.x1, y + 3, p.z1, 2);
  ctx.count('caneBlocks', (W - 2) * (D - 3) * 2);
  return 'Sugar cane rows along water channels';
}
function animalPens(ctx, L, p, P) {
  const g = ctx.g, fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D, fence = blk(baseName(P.fence)), wood = P.wood;
  const n = W >= 26 ? 4 : 3, pw = Math.floor((W - 1) / n);
  const names = ['Cows', 'Sheep', 'Pigs', 'Chickens'];
  for (let i = 0; i < n; i++) {
    const a = i * pw, b = i === n - 1 ? W - 1 : (i + 1) * pw;
    for (let u = a; u <= b; u++) { fr.set(u, y + 1, 1, fence); fr.set(u, y + 1, D - 1, fence); }
    for (let v = 1; v <= D - 1; v++) { fr.set(a, y + 1, v, fence); fr.set(b, y + 1, v, fence); }
    const gu = (a + b) >> 1;
    fr.set(gu, y + 1, 1, S(wood + '_fence_gate', { facing: fr.dir('front'), in_wall: 'false', open: 'false', powered: 'false' }));
    // shelter at the back: a slab roof on posts over hay and a water trough
    for (let u = a + 1; u <= b - 1; u++) fr.set(u, y + 4, D - 2, slabSt(baseName(P.roofSlab)));
    for (let u = a + 1; u <= b - 1; u++) fr.set(u, y + 4, D - 3, slabSt(baseName(P.roofSlab)));
    fr.fill(a + 1, y + 1, D - 3, a + 1, y + 3, D - 3, fence);
    fr.fill(b - 1, y + 1, D - 3, b - 1, y + 3, D - 3, fence);
    fr.set(a + 2, y + 1, D - 2, 'hay_block[axis=y]'); fr.set(b - 2, y + 1, D - 2, S('water_cauldron', { level: 3 }));
    const sx = fr.X(gu + 1, 0), sz = fr.Z(gu + 1, 0);
    if (g.isAir(sx, y + 1, sz)) signAt(ctx, sx, y + 1, sz, ROT_OF[fr.dir('front')], ['', names[i], '(bring your', 'own)'], wood);
    ctx.count('pens');
  }
  markNoLight(ctx, p.x0, y + 1, p.z0, p.x1, y + 3, p.z1, 2);
  return n + ' fenced animal pens with shelters, hay and water';
}
function orchard(ctx, L, p, P) {
  const fr = plotBorder(ctx, p, P, 'hedge'), y = p.y, W = fr.W, D = fr.D, r = ctx.rng;
  const kinds = P.trees || ['oak'];
  for (let v = 3; v <= D - 4; v += 5) for (let u = 3; u <= W - 4; u += 5) {
    fr.set(u, y, v, 'grass_block');
    treeAt(ctx, fr.X(u, v), y + 1, fr.Z(u, v), r.pick(kinds));
  }
  for (let v = 1; v <= D - 2; v++) for (let u = 1; u <= W - 2; u++) if (fr.isAir(u, y + 1, v) && r.chance(0.12)) fr.set(u, y + 1, v, r.pick(P.flowers));
  return 'Orchard of fruit trees and flowers';
}
function gardenPlot(ctx, L, p, P) {
  const fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D, r = ctx.rng, hedge = blk(baseName(P.hedge));
  const cu = W >> 1, cv = D >> 1;
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    const edge = u === 0 || v === 0 || u === W - 1 || v === D - 1;
    const axis = Math.abs(u - cu) <= 1 || Math.abs(v - cv) <= 1;
    if (axis) { fr.set(u, y, v, pm(ctx, P, 'path')); continue; }
    if (edge) { fr.set(u, y + 1, v, hedge); continue; }
    fr.set(u, y, v, 'grass_block');
    if ((u + v) % 2 === 0 || r.chance(0.3)) fr.set(u, y + 1, v, r.pick(P.flowers));
  }
  fountain(ctx, P, fr.X(cu, cv), y, fr.Z(cu, cv), L.style.key);
  return 'Walled flower garden with a fountain';
}
function fountain(ctx, P, cx, y, cz, key) {
  const g = ctx.g, rim = shapedOf(baseName(P.trim), 'slab') ? slabSt(shapedOf(baseName(P.trim), 'slab')) : slabSt(baseName(P.trimSlab));
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > 3.45) continue;
    g.set(cx + dx, y - 1, cz + dz, pm(ctx, P, 'plinth'));
    if (d > 2.45) { g.set(cx + dx, y, cz + dz, pm(ctx, P, 'trim')); g.set(cx + dx, y + 1, cz + dz, rim); }
    else g.set(cx + dx, y, cz + dz, 'water[level=0]');
  }
  g.fill(cx, y, cz, cx, y + 2, cz, pm(ctx, P, 'trim'));
  g.set(cx, y + 3, cz, 'water[level=0]');
  g.set(cx, y - 1, cz, baseName(P.light) === 'shroomlight' ? 'glowstone' : blk(baseName(P.light)));
  markNoLight(ctx, cx - 3, y, cz - 3, cx + 3, y + 3, cz + 3, 1);
  ctx.count('fountains');
}
function poolPlot(ctx, L, p, P) {
  const fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D;
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    const edge = u <= 1 || v <= 1 || u >= W - 2 || v >= D - 2;
    if (edge) { fr.set(u, y, v, blk('smooth_quartz')); continue; }
    fr.fill(u, y - 3, v, u, y - 3, v, blk('smooth_quartz'));
    fr.fill(u, y - 2, v, u, y, v, 'water[level=0]');
  }
  for (let v = 2; v <= D - 3; v += 3) for (const u of [2, W - 3]) fr.set(u, y - 3, v, 'sea_lantern');
  for (let u = 3; u <= W - 4; u += 3) { fr.set(u, y + 1, 0, stairsSt('birch_stairs', fr.dir('front'))); }
  // walls of the basin
  for (let v = 1; v <= D - 2; v++) for (const u of [1, W - 2]) fr.fill(u, y - 3, v, u, y - 1, v, blk('smooth_quartz'));
  for (let u = 1; u <= W - 2; u++) for (const v of [1, D - 2]) fr.fill(u, y - 3, v, u, y - 1, v, blk('smooth_quartz'));
  markNoLight(ctx, p.x0, y - 3, p.z0, p.x1, y + 1, p.z1, 2);
  return 'Swimming pool with lit walls and loungers';
}
function pondPlot(ctx, L, p, P) {
  const g = ctx.g, fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D, r = ctx.rng;
  const cu = (W - 1) / 2, cv = (D - 1) / 2;
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    const e = Math.hypot((u - cu) / (cu - 0.5), (v - cv) / (cv - 0.5));
    if (e > 1.05) { if (r.chance(0.15)) fr.set(u, y + 1, v, r.pick(P.flowers)); continue; }
    const dep = e < 0.55 ? 3 : e < 0.85 ? 2 : 1;
    fr.fill(u, y - dep, v, u, y - dep, v, r.chance(0.5) ? 'clay' : 'gravel');
    fr.fill(u, y - dep + 1, v, u, y, v, 'water[level=0]');
    if (e < 0.8 && r.chance(0.06)) fr.set(u, y + 1, v, 'lily_pad');
    if (e > 0.85 && r.chance(0.25)) { fr.set(u, y, v, 'sand'); fr.fill(u, y + 1, v, u, y + 2, v, S('sugar_cane', { age: 0 })); }
  }
  void g;
  markNoLight(ctx, p.x0, y - 3, p.z0, p.x1, y + 2, p.z1, 2);
  return 'Pond with lily pads and reeds';
}
function beaconPlot(ctx, L, p, P, levels) {
  const g = ctx.g, fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D, cu = W >> 1, cv = D >> 1;
  const mats = ['iron_block', 'gold_block', 'emerald_block', 'diamond_block'];
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) fr.set(u, y, v, pm(ctx, P, 'plaza'));
  for (let k = levels; k >= 1; k--) {
    const yy = y + levels - k + 1;
    for (let dv = -k; dv <= k; dv++) for (let du = -k; du <= k; du++) fr.set(cu + du, yy, cv + dv, mats[(levels - k) % 4]);
  }
  fr.set(cu, y + levels + 1, cv, 'beacon');
  for (const [du, dv] of [[-levels - 2, -levels - 2], [levels + 2, -levels - 2], [-levels - 2, levels + 2], [levels + 2, levels + 2]]) lampPost(ctx, P, L.style.lamp, fr.X(cu + du, cv + dv), y + 1, fr.Z(cu + du, cv + dv));
  markNoLight(ctx, p.x0, y + 1, p.z0, p.x1, y + levels + 1, p.z1, 2);
  ctx.count('beacons');
  void g;
  return 'Beacon on a ' + levels + '-level pyramid';
}
function dockPlot(ctx, L, p, P) {
  // a pier from the shore out over the water: planks on log posts, rails, lanterns, a few barrels
  const g = ctx.g, T = L.T, fr = plotFrame(ctx, p), y = p.y, W = fr.W, D = fr.D;
  const plank = blk(baseName(P.floor).match(/planks$/) ? baseName(P.floor) : P.wood + '_planks'), post = blk(P.wood === 'dark_oak' ? 'dark_oak_log' : P.wood + '_log');
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    const x = fr.X(u, v), z = fr.Z(u, v);
    const pier = Math.abs(u - (W >> 1)) <= 1 || (v >= D - 5);
    if (!pier) continue;
    g.set(x, y, z, plank);
    g.fill(x, y + 1, z, x, y + 3, z, 'air');
    if ((u === (W >> 1) - 1 || u === (W >> 1) + 1 || u === 0 || u === W - 1) && v % 4 === 0) {
      const gy = T.inb(x, z) ? T.stand(x, z) : y - 4;
      if (gy < y) g.fill(x, Math.max(0, gy), z, x, y - 1, z, post);
    }
    const edge = v >= D - 5 ? (u === 0 || u === W - 1 || v === D - 1) : (u === (W >> 1) - 1 || u === (W >> 1) + 1);
    if (edge && v > 1) { g.set(x, y + 1, z, blk(baseName(P.fence))); if (v % 6 === 3) g.set(x, y + 2, z, lanternSt(P.lantern, false)); }
  }
  fr.set(1, y + 1, D - 2, workstation('barrel')); fr.set(2, y + 1, D - 2, workstation('barrel'));
  markNoLight(ctx, p.x0, y + 1, p.z0, p.x1, y + 2, p.z1, 2);
  markLit(ctx, p.x0 - 1, p.z0 - 1, p.x1 + 1, p.z1 + 1);
  return 'A pier out over the water';
}
