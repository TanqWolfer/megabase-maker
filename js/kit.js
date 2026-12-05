/* Megabase Maker - building kit: block helpers, local frames, facades, windows, roofs, towers, stairs, bridges, lamps, trees */
'use strict';

/* ---------- block state helpers ---------- */
const _blkCache = new Map();
function blk(n) {
  let r = _blkCache.get(n);
  if (r !== undefined) return r;
  if (n.indexOf('[') >= 0) r = n;
  else if (/_leaves$/.test(n)) r = S(n, { distance: 1, persistent: 'true' });
  else if (/(_log|crimson_stem|warped_stem|_wood|_hyphae|^basalt|^polished_basalt|_pillar|^deepslate)$/.test(n) || n === 'hay_block' || n === 'bone_block') r = S(n, { axis: 'y' });
  else if (/_slab$/.test(n)) r = S(n, { type: 'bottom', waterlogged: 'false' });
  else r = n;
  _blkCache.set(n, r);
  return r;
}
const stairsSt = (n, facing, half) => S(n, { facing, half: half || 'bottom', shape: 'straight', waterlogged: 'false' });
const slabSt = (n, type) => S(n, { type: type || 'bottom', waterlogged: 'false' });
const lanternSt = (n, hanging) => S(n || 'lantern', { hanging: hanging ? 'true' : 'false', waterlogged: 'false' });
const chestSt = (n, facing, type) => S(n || 'chest', { facing, type: type || 'single', waterlogged: 'false' });
const facingSt = (n, facing) => S(n, { facing });
const axisSt = (n, axis) => S(n, { axis });
const trapSt = (wood, facing, half, open) => S(wood + '_trapdoor', { facing, half: half || 'bottom', open: open ? 'true' : 'false', powered: 'false', waterlogged: 'false' });
const AXIS_OF = { north: 'z', south: 'z', east: 'x', west: 'x' };
const ROT_OF = { south: 0, west: 4, north: 8, east: 12 }; // standing sign / banner rotation that faces a direction

function mixPick(rng, v) {
  if (typeof v === 'string') return v;
  let tot = 0;
  for (const e of v) tot += e[1];
  let r = rng.next() * tot;
  for (const e of v) { r -= e[1]; if (r < 0) return e[0]; }
  return v[v.length - 1][0];
}
// palette role -> block state (weighted mixes give weathered, varied walls)
function pm(ctx, P, role) { const v = P[role]; return blk(mixPick(ctx.rng, v === undefined ? role : v)); }
function baseName(v) { return typeof v === 'string' ? v : v[0][0]; }
// stairs / slab / wall variant of a full block, when the game has one
function shapedOf(n, kind) {
  const m = { stone_bricks: 'stone_brick', mossy_stone_bricks: 'mossy_stone_brick', deepslate_bricks: 'deepslate_brick', deepslate_tiles: 'deepslate_tile', polished_blackstone_bricks: 'polished_blackstone_brick', bricks: 'brick', quartz_block: 'quartz', end_stone_bricks: 'end_stone_brick', prismarine_bricks: 'prismarine_brick', nether_bricks: 'nether_brick', red_nether_bricks: 'red_nether_brick' };
  const ok = /^(stone_bricks|mossy_stone_bricks|cobblestone|mossy_cobblestone|deepslate_bricks|deepslate_tiles|polished_deepslate|cobbled_deepslate|blackstone|polished_blackstone|polished_blackstone_bricks|bricks|andesite|polished_andesite|diorite|polished_diorite|granite|polished_granite|sandstone|smooth_sandstone|quartz_block|smooth_quartz|prismarine|prismarine_bricks|dark_prismarine|end_stone_bricks|nether_bricks|red_nether_bricks|stone|(waxed_)?(exposed_|weathered_|oxidized_)?cut_copper|(oak|spruce|birch|jungle|acacia|dark_oak|crimson|warped)_planks)$/;
  if (!ok.test(n)) return null;
  if (kind === 'wall' && /^(polished_andesite|polished_diorite|polished_granite|smooth_quartz|quartz_block|dark_prismarine|prismarine_bricks|stone|smooth_sandstone|.*cut_copper|.*_planks)$/.test(n)) return null;
  if (kind === 'stairs' && n === 'stone') return 'stone_stairs';
  const b = m[n] || n.replace(/_planks$/, '');
  return b + '_' + kind;
}

/* ---------- context ---------- */
function makeCtx(g, seed) {
  const ctx = { g, rng: makeRng(seed), counts: {}, noLight: new Uint8Array(g.sx * g.sy * g.sz), lit: new Uint8Array(g.sx * g.sz), T: null };
  ctx.count = (k, n) => { ctx.counts[k] = (ctx.counts[k] || 0) + (n === undefined ? 1 : n); };
  return ctx;
}
function markNoLight(ctx, x0, y0, z0, x1, y1, z1, v) {
  const g = ctx.g;
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
    if (g.inb(x, y, z)) ctx.noLight[g.idx(x, y, z)] |= v || 1;
}
// keep a box clear of furniture (doorways, landings, walkways); also flush-light only
function reserve(ctx, x0, y0, z0, x1, y1, z1) { markNoLight(ctx, x0, y0, z0, x1, y1, z1, 6); }
const isReserved = (ctx, x, y, z) => ctx.g.inb(x, y, z) && (ctx.noLight[ctx.g.idx(x, y, z)] & 4) !== 0;
// columns the lighting pass is allowed to light (the base and its grounds, not the wild hills around it)
function markLit(ctx, x0, z0, x1, z1) {
  const g = ctx.g;
  for (let z = Math.max(0, Math.min(z0, z1)); z <= Math.min(g.sz - 1, Math.max(z0, z1)); z++)
    for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(g.sx - 1, Math.max(x0, x1)); x++) ctx.lit[z * g.sx + x] = 1;
}

/* ---------- local frame: u runs across the front, v runs from the front wall to the back ---------- */
class Frame {
  constructor(g, x0, z0, x1, z1, front) {
    this.g = g; this.front = front; this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1;
    const ex = x1 - x0 + 1, ez = z1 - z0 + 1;
    if (front === 'north') { this.ox = x0; this.oz = z0; this.ux = 1; this.uz = 0; this.vx = 0; this.vz = 1; this.W = ex; this.D = ez; }
    else if (front === 'south') { this.ox = x1; this.oz = z1; this.ux = -1; this.uz = 0; this.vx = 0; this.vz = -1; this.W = ex; this.D = ez; }
    else if (front === 'east') { this.ox = x1; this.oz = z0; this.ux = 0; this.uz = 1; this.vx = -1; this.vz = 0; this.W = ez; this.D = ex; }
    else { this.ox = x0; this.oz = z1; this.ux = 0; this.uz = -1; this.vx = 1; this.vz = 0; this.W = ez; this.D = ex; }
  }
  X(u, v) { return this.ox + u * this.ux + v * this.vx; }
  Z(u, v) { return this.oz + u * this.uz + v * this.vz; }
  dir(d) { return d === 'front' ? this.front : d === 'back' ? OPP[this.front] : d === 'right' ? CW[this.front] : d === 'left' ? CCW[this.front] : d; }
  axis(d) { return AXIS_OF[this.dir(d)]; }
  set(u, y, v, st) { this.g.set(this.X(u, v), y, this.Z(u, v), st); }
  get(u, y, v) { return this.g.get(this.X(u, v), y, this.Z(u, v)); }
  isAir(u, y, v) { return this.g.isAir(this.X(u, v), y, this.Z(u, v)); }
  setIfAir(u, y, v, st) { this.g.setIfAir(this.X(u, v), y, this.Z(u, v), st); }
  fill(u0, y0, v0, u1, y1, v1, st) {
    const xa = this.X(u0, v0), xb = this.X(u1, v1), za = this.Z(u0, v0), zb = this.Z(u1, v1);
    this.g.fill(Math.min(xa, xb), Math.min(y0, y1), Math.min(za, zb), Math.max(xa, xb), Math.max(y0, y1), Math.max(za, zb), st);
  }
  // the four walls of ring r (0 = outermost): calls fn(u, v, outwardDir, side, t, len)
  ring(r, fn) {
    const W = this.W, D = this.D;
    for (let u = r; u <= W - 1 - r; u++) { fn(u, r, 'front', 'front', u, W); fn(u, D - 1 - r, 'back', 'back', u, W); }
    for (let v = r + 1; v <= D - 2 - r; v++) { fn(r, v, 'left', 'left', v, D); fn(W - 1 - r, v, 'right', 'right', v, D); }
  }
}

function doorAt(ctx, x, y, z, facing, wood, hinge) {
  const n = wood + '_door', base = { facing, hinge: hinge || 'left', open: 'false', powered: 'false' };
  ctx.g.set(x, y, z, S(n, Object.assign({ half: 'lower' }, base)));
  ctx.g.set(x, y + 1, z, S(n, Object.assign({ half: 'upper' }, base)));
}
function bedAt(ctx, x, y, z, facing, color) {
  const n = color + '_bed', d = DIRS[facing];
  ctx.g.set(x, y, z, S(n, { facing, occupied: 'false', part: 'foot' }));
  ctx.g.set(x + d[0], y, z + d[2], S(n, { facing, occupied: 'false', part: 'head' }));
  ctx.count('beds');
}
function chestPairAt(ctx, x1, y, z1, x2, z2, facing, n) {
  const c = DIRS[CW[facing]];
  const firstIsLeft = (x2 - x1 === c[0] && z2 - z1 === c[2]);
  ctx.g.set(x1, y, z1, chestSt(n, facing, firstIsLeft ? 'left' : 'right'));
  ctx.g.set(x2, y, z2, chestSt(n, facing, firstIsLeft ? 'right' : 'left'));
  ctx.count('chests', 2);
}
function chestRun(ctx, x, y, z, dx, dz, len, facing, n) {
  let i = 0;
  for (; i + 1 < len; i += 2) chestPairAt(ctx, x + dx * i, y, z + dz * i, x + dx * (i + 1), z + dz * (i + 1), facing, n);
  if (i < len) { ctx.g.set(x + dx * i, y, z + dz * i, chestSt(n, facing, 'single')); ctx.count('chests'); }
}
function wallSignAt(ctx, x, y, z, facing, lines, wood) { ctx.g.sign(x, y, z, S((wood || 'spruce') + '_wall_sign', { facing, waterlogged: 'false' }), lines); }
function signAt(ctx, x, y, z, rotation, lines, wood) { ctx.g.sign(x, y, z, S((wood || 'spruce') + '_sign', { rotation, waterlogged: 'false' }), lines); }
function signLines(name) {
  const words = name.split(' '), lines = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + ' ' + w).length > 15) lines.push(w); else lines[lines.length - 1] = cur ? cur + ' ' + w : w;
  }
  return lines.length >= 3 ? lines.slice(0, 4) : ['', ...lines, ''].slice(0, 4);
}

/* ---------- bays: pilaster positions along a wall of length L (ring-1 cells run 1..L-2) ---------- */
function bays(L, bay) {
  const span = L - 3, n = Math.max(1, Math.round(span / bay)), out = [];
  for (let i = 0; i <= n; i++) out.push(1 + Math.round(i * span / n));
  return out;
}

/* ---------- the shell of a rectangular building ----------
 * M: { fr, P, y, F (floors), fh, window, bay, timber, jetty, blind:Set(side), front door {u, w}, hall }
 * Floor k has its floor block at y + k*fh. The walls run from y to y + F*fh. */
function buildShell(ctx, M) {
  const fr = M.fr, P = M.P, W = fr.W, D = fr.D, F = M.F, fh = M.fh, y0 = M.y;
  const top = y0 + F * fh;
  const plane = k => (M.jetty && k >= 1 && F >= 2) ? 0 : 1;
  const timberK = k => M.timber && k >= 1;
  const pilU = bays(W, M.bay), pilV = bays(D, M.bay);
  M.pilU = pilU; M.pilV = pilV;
  const isPil = (side, t) => (side === 'front' || side === 'back' ? pilU : pilV).includes(t);
  // interior air, floors, walls
  for (let k = 0; k < F; k++) {
    const p = plane(k), yk = y0 + k * fh;
    fr.fill(p + 1, yk + 1, p + 1, W - 2 - p, yk + fh - 1, D - 2 - p, 'air');
    const fl = k === 0 ? pm(ctx, P, M.groundFloor || 'floor') : pm(ctx, P, 'floor');
    fr.fill(p, yk, p, W - 1 - p, yk, D - 1 - p, fl);
    const tk = timberK(k);
    fr.ring(p, (u, v, out, side, t, len) => {
      const corner = (t === p || t === len - 1 - p);
      const post = corner || (isPil(side, t) && (p === 1 || (t !== 1 && t !== len - 2)));
      for (let y = yk; y < yk + fh; y++) {
        let st;
        if (tk) {
          if (post) st = blk(baseName(P.tframe));
          else if (y === yk) { const bn = baseName(P.beam); st = /(_log|_wood|_stem|_pillar)$/.test(bn) ? axisSt(bn, AXIS_OF[fr.dir(side === 'front' || side === 'back' ? 'right' : 'back')]) : blk(bn); }
          else st = pm(ctx, P, 'wall2');
        } else st = (y === yk && k > 0 && M.bands !== false) ? pm(ctx, P, 'trim') : pm(ctx, P, 'wall');
        fr.set(u, y, v, st);
      }
    });
  }
  // roof deck / attic floor
  const pt = plane(F - 1);
  fr.fill(pt, top, pt, W - 1 - pt, top, D - 1 - pt, pm(ctx, P, 'floor'));
  fr.ring(pt, (u, v) => fr.set(u, top, v, pm(ctx, P, 'trim')));
  // outer decoration ring (only where the wall plane is ring 1)
  for (let k = 0; k < F; k++) {
    if (plane(k) !== 1) continue;
    const yk = y0 + k * fh, nextJetty = k + 1 < F && plane(k + 1) === 0;
    fr.ring(0, (u, v, out, side, t, len) => {
      const corner = t === 0 || t === len - 1;
      const back = OPP[fr.dir(out)];
      if (corner || isPil(side, t)) {
        const pil = M.timber && k > 0 ? blk(baseName(P.tframe)) : blk(baseName(P.frame));
        fr.fill(u, yk, v, u, yk + fh - 1, v, pil);
        if (k === 0) fr.set(u, yk, v, pm(ctx, P, 'plinth'));
        return;
      }
      if (k === 0) {
        fr.set(u, yk, v, pm(ctx, P, 'plinth'));
        fr.set(u, yk + 1, v, stairsSt(baseName(P.trimStairs), back, 'bottom'));
      } else if (M.bands !== false) fr.set(u, yk, v, stairsSt(baseName(P.trimStairs), back, 'top'));
      if (nextJetty) fr.set(u, yk + fh - 1, v, stairsSt(baseName(P.trimStairs), back, 'top'));
    });
  }
  // windows
  for (let k = 0; k < F; k++) {
    const p = plane(k), yk = y0 + k * fh;
    for (const side of ['front', 'back', 'left', 'right']) {
      if (M.blind && M.blind.has(side + k)) continue;
      const pils = side === 'front' || side === 'back' ? pilU : pilV;
      for (let i = 0; i + 1 < pils.length; i++) {
        const a = pils[i] + 1, b = pils[i + 1] - 1;
        if (b < a) continue;
        if (k === 0 && side === 'front' && M.door && M.door.u >= a - 1 && M.door.u <= b + 1) continue;
        windowAt(ctx, M, side, p, a, b, yk, k);
      }
    }
  }
  if (M.door) frontDoor(ctx, M);
  return top;
}

// position of a wall cell: side, plane ring p, along-wall t
function wallUV(fr, side, p, t) {
  if (side === 'front') return [t, p];
  if (side === 'back') return [t, fr.D - 1 - p];
  if (side === 'left') return [p, t];
  return [fr.W - 1 - p, t];
}
function outerOf(fr, side, u, v) { // the ring cell just outside (u, v) on that side
  if (side === 'front') return [u, v - 1];
  if (side === 'back') return [u, v + 1];
  if (side === 'left') return [u - 1, v];
  return [u + 1, v];
}

function windowAt(ctx, M, side, p, a, b, yk, k) {
  const fr = M.fr, P = M.P, fh = M.fh, out = fr.dir(side), back = OPP[out];
  const bw = b - a + 1;
  const type = M.window;
  let ww, r0, r1;
  if (type === 'band') { ww = bw; r0 = 1; r1 = fh - 2; }
  else if (type === 'grid') { ww = Math.min(bw, bw >= 5 ? 3 : bw); r0 = 1; r1 = Math.min(fh - 2, 4); }
  else if (type === 'small') { ww = bw >= 4 ? 2 : 1; r0 = 2; r1 = 3; }
  else if (type === 'tall') { ww = bw >= 4 ? 2 : 1; r0 = 1; r1 = Math.min(fh - 2, 4); }
  else { ww = bw >= 5 ? 3 : bw >= 3 ? 2 : 1; r0 = 2; r1 = Math.min(fh - 2, 4); } // arched
  // the storage hall: tall windows on the end walls, a clerestory above the mezzanine on the long walls
  if (M.hall && fh > 6) { r0 = side === 'left' || side === 'right' ? Math.min(fh - 4, 12) : 2; r1 = fh - 2; }
  const s = a + Math.floor((bw - ww) / 2);
  const glass = blk(baseName(P.glass));
  const along = side === 'front' || side === 'back' ? 'u' : 'v';
  const cellAt = t => wallUV(fr, side, p, t);
  for (let t = s; t < s + ww; t++) {
    const [u, v] = cellAt(t);
    for (let r = r0; r <= r1; r++) fr.set(u, yk + r, v, glass);
    if (type === 'arched' && ww >= 2 && (t === s || t === s + ww - 1) && (ww === 2 || ww === 3)) {
      // pointed top: the outer columns stop one row lower under an upside-down stair
      const away = t === s ? (along === 'u' ? fr.dir('left') : fr.dir('front')) : (along === 'u' ? fr.dir('right') : fr.dir('back'));
      fr.set(u, yk + r1, v, stairsSt(baseName(P.trimStairs), away, 'top'));
    }
    if (p === 1) {
      const [ou, ov] = outerOf(fr, side, u, v);
      if (type === 'arched' || type === 'tall') fr.set(ou, yk + r0 - 1, ov, stairsSt(baseName(P.trimStairs), back, 'top'));
      else if (type === 'grid') { fr.set(ou, yk + r0 - 1, ov, slabSt(baseName(P.trimSlab), 'top')); fr.set(ou, yk + r1 + 1, ov, slabSt(baseName(P.trimSlab), 'bottom')); }
      else if (type === 'small') fr.set(ou, yk + r0 - 1, ov, ctx.rng.chance(0.5) ? blk(baseName(P.hedge || 'oak_leaves')) : blk('flowering_azalea_leaves'));
    }
  }
  if (type === 'arched' && ww === 3) { const [u, v] = cellAt(s + 1); fr.set(u, yk + r1 + 1, v, glass); }
  // shutters beside small windows
  if (type === 'small' && p === 1) {
    for (const t of [s - 1, s + ww]) {
      if (t < a - 1 || t > b + 1) continue;
      const [u, v] = cellAt(t), [ou, ov] = outerOf(fr, side, u, v);
      for (let r = r0; r <= r1; r++) if (fr.isAir(ou, yk + r, ov)) fr.set(ou, yk + r, ov, trapSt(M.P.wood, out, 'bottom', true));
    }
  }
}

// main entrance on the front wall: a double door with a glass transom and a porch on posts,
// or (wide / tall doors) an open archway framed by piers and a lintel
function frontDoor(ctx, M) {
  const fr = M.fr, P = M.P, y = M.y, D = M.door, out = fr.dir('front');
  const w = D.w || 2, tall = D.tall || 0, du = D.u;
  const u0 = du - (w >> 1), u1 = u0 + w - 1, arch = w > 2 || tall > 0, hTop = arch ? 3 + tall : 2;
  fr.fill(u0, y + 1, 0, u1, y + hTop, 2, 'air');
  fr.fill(u0 - (arch ? 1 : 0), y, -1, u1 + (arch ? 1 : 0), y, 1, pm(ctx, P, 'floor2'));
  if (!arch) {
    for (let u = u0; u <= u1; u++) doorAt(ctx, fr.X(u, 1), y + 1, fr.Z(u, 1), OPP[out], P.wood, w === 2 ? (u === u0 ? 'right' : 'left') : 'left');
    fr.fill(u0, y + 3, 1, u1, y + 3, 1, blk(baseName(P.glass)));
    if (M.porch !== false) {
      const py = y + 4;
      // the posts stand clear of a 3-wide path centred on the door
      fr.fill(u0 - 2, py, -2, u1 + 2, py, 0, slabSt(baseName(P.roofSlab || P.trimSlab)));
      for (const u of [u0 - 2, u1 + 2]) fr.fill(u, y, -2, u, py - 1, -2, blk(baseName(M.porchPost || P.fence)));
      fr.set(du, py - 1, -1, lanternSt(P.lantern, true));
    }
  } else {
    if (w >= 3) {
      fr.set(u0, y + hTop, 1, stairsSt(baseName(P.trimStairs), fr.dir('left'), 'top'));
      fr.set(u1, y + hTop, 1, stairsSt(baseName(P.trimStairs), fr.dir('right'), 'top'));
    }
    for (const u of [u0 - 1, u1 + 1]) fr.fill(u, y, 0, u, y + hTop + 1, 0, blk(baseName(P.frame)));
    fr.fill(u0 - 1, y + hTop + 1, 0, u1 + 1, y + hTop + 1, 0, pm(ctx, P, 'trim'));
    for (const u of [u0 - 1, u1 + 1]) wallLantern(ctx, P, fr.X(u, -1), y + hTop, fr.Z(u, -1));
  }
  const xa = fr.X(u0 - 2, -2), xb = fr.X(u1 + 2, 3), za = fr.Z(u0 - 2, -2), zb = fr.Z(u1 + 2, 3);
  reserve(ctx, Math.min(xa, xb), y + 1, Math.min(za, zb), Math.max(xa, xb), y + hTop, Math.max(za, zb));
}

// an opening through the wall planes at side / along-wall position t (side doors, bridge ends); optional door
function cutOpening(ctx, M, side, t, y, w, h, door) {
  const fr = M.fr, inward = OPP[fr.dir(side)];
  const cells = [];
  for (let i = 0; i < w; i++) {
    const tt = t - (w >> 1) + i;
    for (const p of [0, 1, 2]) {
      const [u, v] = wallUV(fr, side, p, tt);
      for (let yy = y + 1; yy <= y + h; yy++) fr.set(u, yy, v, 'air');
      fr.set(u, y, v, pm(ctx, M.P, 'floor2'));
      cells.push([fr.X(u, v), fr.Z(u, v)]);
    }
    if (door) { const [u, v] = wallUV(fr, side, 1, tt); doorAt(ctx, fr.X(u, v), y + 1, fr.Z(u, v), inward, M.P.wood, i === 0 ? 'right' : 'left'); }
  }
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of cells) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const d = DIRS[inward];
  reserve(ctx, Math.min(x0, x0 + d[0] * 2), y + 1, Math.min(z0, z0 + d[2] * 2), Math.max(x1, x1 + d[0] * 2), y + h, Math.max(z1, z1 + d[2] * 2));
}

/* ---------- stairs ---------- */
// Straight flight: step i (1..n) sits at y + i, i cells along dir from (x, z), w wide (spreading to the right of dir).
// Three blocks of headroom are cleared above every step, cutting through any floor above.
function flight(ctx, x, y, z, dir, n, stairN, w) {
  const g = ctx.g, d = DIRS[dir], sd = DIRS[CW[dir]];
  w = w || 1;
  for (let k = 0; k < w; k++) for (let i = 0; i <= n + 1; i++) {
    const cx = x + d[0] * i + sd[0] * k, cz = z + d[2] * i + sd[2] * k;
    if (i >= 1 && i <= n) { g.set(cx, y + i, cz, stairsSt(stairN, dir, 'bottom')); g.fill(cx, y + i + 1, cz, cx, y + i + 3, cz, 'air'); }
    const yb = i === 0 ? y + 1 : i > n ? y + n + 1 : y + i + 1;
    reserve(ctx, cx, yb, cz, cx, yb + 2, cz);
  }
}
// fence railing along the open edge of a floor next to a stair well (cells that are air with floor below)
function railRun(ctx, cells, y, fence) {
  const g = ctx.g;
  for (const [x, z] of cells) if (g.isAir(x, y, z) && !g.isAir(x, y - 1, z)) g.set(x, y, z, fence);
}

/* ---------- spiral stair around a centre post (3x3 shaft) from y0 up to y1; returns the path [[x, y, z], ...] ---------- */
const SPIRAL = [[0, -1, 'edge', 'east'], [1, -1, 'corner'], [1, 0, 'edge', 'south'], [1, 1, 'corner'], [0, 1, 'edge', 'west'], [-1, 1, 'corner'], [-1, 0, 'edge', 'north'], [-1, -1, 'corner']];
function spiralStair(ctx, cx, cz, y0, y1, stairN, solid, post) {
  const g = ctx.g, path = [];
  g.fill(cx, y0, cz, cx, y1, cz, post);
  let h = y0, i = 7;
  g.set(cx - 1, h, cz - 1, solid); path.push([cx - 1, h, cz - 1]);
  while (h < y1) {
    i = (i + 1) % 8;
    const [dx, dz, kind, f] = SPIRAL[i];
    if (kind === 'edge') { h++; g.set(cx + dx, h, cz + dz, stairsSt(stairN, f, 'bottom')); }
    else g.set(cx + dx, h, cz + dz, solid);
    path.push([cx + dx, h, cz + dz]);
  }
  markNoLight(ctx, cx - 1, y0, cz - 1, cx + 1, y1, cz + 1, 2);
  return path;
}
// open a floor or deck at yTop above the last turns of a spiral so the climber's head clears it
function openAbove(ctx, path, yTop) {
  for (const [x, h, z] of path) if (h >= yTop - 2 && h < yTop) ctx.g.set(x, yTop, z, 'air');
}

/* ---------- roofs ---------- */
function roofProfile(kind, S2) {
  const h = [];
  for (let c = 0; c < S2; c++) {
    const m = Math.min(c, S2 - 1 - c);
    let v;
    if (kind === 'steep') v = 2 * m;
    else if (kind === 'gambrel') { const L1 = Math.max(2, Math.round(S2 * 0.2)); v = m <= L1 ? 2 * m : 2 * L1 + Math.floor((m - L1) * 0.75); }
    else if (kind === 'barrel') { const R = (S2 - 1) / 2; v = Math.round(Math.sqrt(Math.max(0, R * R - (c - R) * (c - R))) * 0.85); }
    else if (kind === 'skillion') v = Math.floor(c / 2);
    else if (kind === 'shallow') v = Math.floor(m / 2);
    else v = m; // gable
    h.push(v);
  }
  return h;
}
// Pitched roof over the box (x0..x1, z0..z1) with eaves `o` beyond it; ridge along `axis`. Returns the ridge height.
function profileRoof(ctx, P, x0, z0, x1, z1, yb, axis, kind, o, opt) {
  opt = opt || {};
  const g = ctx.g;
  const rs = baseName(opt.stairs || P.roofStairs), rb = opt.block || P.roof, rsl = baseName(opt.slab || P.roofSlab);
  const c0 = axis === 'x' ? z0 - o : x0 - o, c1 = axis === 'x' ? z1 + o : x1 + o;
  const a0 = axis === 'x' ? x0 - o : z0 - o, a1 = axis === 'x' ? x1 + o : z1 + o;
  const S2 = c1 - c0 + 1, prof = roofProfile(kind, S2);
  const up = axis === 'x' ? 'south' : 'east', dn = OPP[up];
  const P2 = (a, c) => axis === 'x' ? [a, c] : [c, a];
  let peak = 0;
  for (let i = 0; i < S2; i++) {
    const hc = prof[i], hl = i > 0 ? prof[i - 1] : -1, hr = i < S2 - 1 ? prof[i + 1] : -1;
    peak = Math.max(peak, hc);
    const peakCol = hl < hc && hr < hc;
    const lo = peakCol ? Math.max(0, Math.min(hl, hr)) : Math.min(hc, Math.max(-1, Math.min(hl, hr))) + 1;
    for (let a = a0; a <= a1; a++) {
      const [x, z] = P2(a, c0 + i);
      for (let y = yb + lo; y < yb + hc; y++) g.set(x, y, z, blk(mixPick(ctx.rng, rb)));
      let st;
      if (hr > hc && hl <= hc) st = stairsSt(rs, up, 'bottom');
      else if (hl > hc && hr <= hc) st = stairsSt(rs, dn, 'bottom');
      else if (hl < hc && hr < hc) st = opt.ridge === 'block' ? blk(mixPick(ctx.rng, rb)) : slabSt(rsl, 'bottom');
      else st = blk(mixPick(ctx.rng, rb));
      g.set(x, yb + hc, z, st);
    }
  }
  // gable end walls under the roof, inside the given end planes
  if (opt.gables) {
    for (const ae of opt.gables.planes) {
      for (let i = o + opt.gables.inset; i < S2 - o - opt.gables.inset; i++) {
        const [x, z] = P2(ae, c0 + i);
        for (let y = yb + 1; y < yb + prof[i]; y++) g.set(x, y, z, blk(mixPick(ctx.rng, opt.gables.mat)));
      }
      // a small window in the gable
      const mid = Math.floor(S2 / 2), hm = prof[mid];
      if (hm >= 4) for (let y = yb + Math.max(1, Math.floor(hm / 2) - 1); y <= yb + Math.floor(hm / 2); y++) {
        const [x, z] = P2(ae, c0 + mid); g.set(x, y, z, blk(baseName(P.glass)));
        if (S2 % 2 === 0) { const [x2, z2] = P2(ae, c0 + mid - 1); g.set(x2, y, z2, blk(baseName(P.glass))); }
      }
    }
  }
  // finials at both ridge ends
  if (opt.finial && peak > 1) {
    const mid = prof.indexOf(peak);
    for (const a of [a0, a1]) {
      const [x, z] = P2(a, c0 + mid);
      g.set(x, yb + peak + 1, z, opt.finial);
    }
  }
  return yb + peak;
}

function hipRoof(ctx, P, x0, z0, x1, z1, y0, o) {
  const g = ctx.g, rs = baseName(P.roofStairs), rsl = baseName(P.roofSlab);
  x0 -= o; z0 -= o; x1 += o; z1 += o;
  let i = 0;
  for (;; i++) {
    const ax = x0 + i, bx2 = x1 - i, az = z0 + i, bz = z1 - i, y = y0 + i;
    if (ax > bx2 || az > bz) break;
    if (bx2 - ax <= 1 || bz - az <= 1) { g.fill(ax, y, az, bx2, y, bz, blk(mixPick(ctx.rng, P.roof))); g.fill(ax, y + 1, az, bx2, y + 1, bz, slabSt(rsl)); i++; break; }
    for (let x = ax; x <= bx2; x++) { g.set(x, y, az, stairsSt(rs, 'south')); g.set(x, y, bz, stairsSt(rs, 'north')); }
    for (let z = az + 1; z < bz; z++) { g.set(ax, y, z, stairsSt(rs, 'east')); g.set(bx2, y, z, stairsSt(rs, 'west')); }
    if (bx2 - ax >= 2 && bz - az >= 2) {
      for (let x = ax + 1; x <= bx2 - 1; x++) { g.set(x, y, az + 1, blk(mixPick(ctx.rng, P.roof))); g.set(x, y, bz - 1, blk(mixPick(ctx.rng, P.roof))); }
      for (let z = az + 1; z <= bz - 1; z++) { g.set(ax + 1, y, z, blk(mixPick(ctx.rng, P.roof))); g.set(bx2 - 1, y, z, blk(mixPick(ctx.rng, P.roof))); }
    }
  }
  return y0 + i;
}

// steep square spire; step = rise per ring
function spireRoof(ctx, P, x0, z0, x1, z1, y0, step, o) {
  const g = ctx.g;
  x0 -= o; z0 -= o; x1 += o; z1 += o;
  let y = y0;
  for (let i = 0; x0 + i <= x1 - i && z0 + i <= z1 - i; i++) {
    for (let k = 0; k < step; k++, y++) {
      const ax = x0 + i, bx2 = x1 - i, az = z0 + i, bz = z1 - i;
      const last = k === step - 1;
      for (let x = ax; x <= bx2; x++) {
        g.set(x, y, az, last && bx2 - ax > 0 ? stairsSt(baseName(P.roofStairs), 'south') : blk(mixPick(ctx.rng, P.roof)));
        g.set(x, y, bz, last && bx2 - ax > 0 ? stairsSt(baseName(P.roofStairs), 'north') : blk(mixPick(ctx.rng, P.roof)));
      }
      for (let z = az + 1; z < bz; z++) {
        g.set(ax, y, z, last ? stairsSt(baseName(P.roofStairs), 'east') : blk(mixPick(ctx.rng, P.roof)));
        g.set(bx2, y, z, last ? stairsSt(baseName(P.roofStairs), 'west') : blk(mixPick(ctx.rng, P.roof)));
      }
    }
  }
  return y;
}

function coneRoof(ctx, P, cx, cz, r, y0, step) {
  const g = ctx.g, rs = baseName(P.roofStairs);
  let y = y0;
  for (let rr = r; rr >= 0; rr--) for (let k = 0; k < step; k++, y++) {
    for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > rr + 0.45 || d <= rr - 1.15) continue;
      if (rr > 0 && k === step - 1 && d > rr - 0.5) {
        const f = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south');
        g.set(cx + dx, y, cz + dz, stairsSt(rs, f, 'bottom'));
      } else g.set(cx + dx, y, cz + dz, blk(mixPick(ctx.rng, P.roof)));
    }
  }
  return y;
}

function domeRoof(ctx, cx, cz, r, y0, block, glassRows) {
  const g = ctx.g;
  for (let dy = 0; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= r + 0.5 && d > r - 0.7) g.set(cx + dx, y0 + dy, cz + dz, glassRows && dy >= glassRows[0] && dy <= glassRows[1] ? glassRows[2] : block);
  }
  return y0 + r + 1;
}

// sawtooth roof over a box: teeth run along `axis`, glazing faces north / west.
// open(x, z): cells where the roof plane under each tooth is left out, so the teeth are the real roof and light comes in
function sawtoothRoof(ctx, P, x0, z0, x1, z1, yb, axis, open) {
  const g = ctx.g, rs = baseName(P.roofStairs), glass = blk(baseName(P.glass));
  const c0 = axis === 'x' ? z0 : x0, c1 = axis === 'x' ? z1 : x1, a0 = axis === 'x' ? x0 : z0, a1 = axis === 'x' ? x1 : z1;
  const face = axis === 'x' ? 'north' : 'west'; // the glazing faces north / west (soft light)
  const P2 = (a, c) => axis === 'x' ? [a, c] : [c, a];
  const T = 6, n = Math.max(1, Math.floor((c1 - c0 + 1) / T));
  const start = c0 + Math.floor((c1 - c0 + 1 - n * T) / 2);
  for (let c = c0; c <= c1; c++) for (let a = a0; a <= a1; a++) { const [x, z] = P2(a, c); g.set(x, yb, z, blk(mixPick(ctx.rng, P.roof))); }
  for (let t = 0; t < n; t++) {
    const cs = start + t * T;
    for (let a = a0; a <= a1; a++) {
      const edge = a === a0 || a === a1;
      // glazed face: column at cs, rows yb+1..yb+3, capped at yb+4
      for (let y = yb + 1; y <= yb + 3; y++) { const [x, z] = P2(a, cs); g.set(x, y, z, edge ? blk(mixPick(ctx.rng, P.wall)) : glass); }
      { const [x, z] = P2(a, cs); g.set(x, yb + 4, z, blk(mixPick(ctx.rng, P.roof))); }
      for (let d = 1; d <= 5; d++) {
        const hy = yb + 4 - Math.ceil(d * 4 / 5);
        const [x, z] = P2(a, cs + d);
        if (edge) for (let y = yb + 1; y < hy; y++) g.set(x, y, z, blk(mixPick(ctx.rng, P.wall)));
        g.set(x, hy, z, stairsSt(rs, face, 'bottom'));
      }
      if (open && !edge) for (let d = 0; d <= 3; d++) { const [x, z] = P2(a, cs + d); if (open(x, z)) g.set(x, yb, z, 'air'); }
    }
  }
  return yb + 4;
}

// flat roof: parapet / railing, optional cantilevered slab canopy
function flatRoof(ctx, M, style) {
  const fr = M.fr, P = M.P, W = fr.W, D = fr.D, y = M.top;
  const p = M.jetty && M.F >= 2 ? 0 : (M.flatPlane !== undefined ? M.flatPlane : 0);
  if (style === 'glass') {
    fr.ring(p, (u, v) => fr.set(u, y + 1, v, blk(baseName(P.rail))));
    // canopy: a thin slab edge one block beyond the walls
    for (let u = -1; u <= W; u++) for (const v of [-1, D]) fr.set(u, y, v, slabSt(baseName(P.trimSlab), 'top'));
    for (let v = 0; v < D; v++) for (const u of [-1, W]) fr.set(u, y, v, slabSt(baseName(P.trimSlab), 'top'));
  } else if (style === 'parapet') {
    fr.ring(p, (u, v, out, side, t) => { fr.set(u, y + 1, v, pm(ctx, P, 'trim')); });
    fr.ring(p, (u, v) => fr.set(u, y + 2, v, slabSt(baseName(P.trimSlab), 'bottom')));
  } else if (style === 'battlement') {
    fr.ring(p, (u, v, out, side, t) => { fr.set(u, y + 1, v, pm(ctx, P, 'wall')); if (t % 2 === 0) fr.set(u, y + 2, v, pm(ctx, P, 'wall')); });
  } else if (style === 'rail') {
    fr.ring(p, (u, v) => fr.set(u, y + 1, v, blk(baseName(P.rail))));
  }
}

/* ---------- round tower ----------
 * walls y0..yTop, a floor ring every fh around a spiral stair, slit windows, plinth, and a cap:
 * 'cone' (eave corbels + cone), 'battlement' (corbelled parapet), 'dome', 'deck' (railing), 'none'. Doors are cut by the caller. */
function roundTower(ctx, P, cx, cz, r, y0, yTop, opt) {
  opt = opt || {};
  const g = ctx.g, fh = opt.fh || 6;
  const wallAt = (dx, dz) => { const d = Math.hypot(dx, dz); return d <= r + 0.45 && d > r - 0.75; };
  const inside = (dx, dz) => Math.hypot(dx, dz) <= r - 0.75;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (wallAt(dx, dz)) for (let y = y0; y <= yTop; y++) g.set(cx + dx, y, cz + dz, pm(ctx, P, opt.wall || 'wall'));
    else if (inside(dx, dz)) { g.fill(cx + dx, y0 + 1, cz + dz, cx + dx, yTop, cz + dz, 'air'); g.set(cx + dx, y0, cz + dz, pm(ctx, P, 'floor2')); }
  }
  const slit = opt.slit === undefined ? blk(baseName(P.glass)) : opt.slit;
  for (let yk = y0, k = 0; yk + 3 < yTop; yk += fh, k++) {
    if (yk > y0) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (inside(dx, dz) && Math.max(Math.abs(dx), Math.abs(dz)) > 1) g.set(cx + dx, yk, cz + dz, pm(ctx, P, 'floor'));
    if (r >= 3) g.set(cx + 2, yk, cz, blk(baseName(P.light)));
    if (slit && r >= 3 && yk + 4 < yTop - 1) for (let a = 0; a < 4; a++) {
      const ang = (a + (k % 2) * 0.5) * Math.PI / 2;
      const x = cx + Math.round(Math.cos(ang) * r), z = cz + Math.round(Math.sin(ang) * r);
      if (!wallAt(x - cx, z - cz)) continue;
      for (let y = yk + 2; y <= yk + 4; y++) g.set(x, y, z, slit);
    }
  }
  // deck at the top, then the stair (it climbs into the deck), then the stair well above its last turns
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.hypot(dx, dz) <= r + 0.45) g.set(cx + dx, yTop, cz + dz, pm(ctx, P, wallAt(dx, dz) ? 'trim' : 'floor'));
  const stairN = opt.stairs || shapedOf(baseName(P.floor2), 'stairs') || shapedOf(baseName(P.plinth), 'stairs') || 'stone_brick_stairs';
  const path = spiralStair(ctx, cx, cz, y0, yTop, stairN, pm(ctx, P, 'floor2'), blk(baseName(opt.post || P.frame)));
  openAbove(ctx, path, yTop);
  if (opt.plinth !== false) for (let dz = -r - 1; dz <= r + 1; dz++) for (let dx = -r - 1; dx <= r + 1; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > r + 0.45 && d <= r + 1.45) {
      g.set(cx + dx, y0, cz + dz, pm(ctx, P, 'plinth'));
      const f = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south');
      if (g.isAir(cx + dx, y0 + 1, cz + dz)) g.set(cx + dx, y0 + 1, cz + dz, stairsSt(baseName(P.trimStairs), f, 'bottom'));
    }
  }
  const cap = opt.cap || 'cone';
  let top = yTop;
  const ringOut = fn => { for (let dz = -r - 1; dz <= r + 1; dz++) for (let dx = -r - 1; dx <= r + 1; dx++) { const d = Math.hypot(dx, dz); if (d > r + 0.45 && d <= r + 1.45) fn(dx, dz, Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south')); } };
  if (cap === 'cone') {
    ringOut((dx, dz, f) => g.set(cx + dx, yTop, cz + dz, stairsSt(baseName(P.trimStairs), f, 'top')));
    top = coneRoof(ctx, P, cx, cz, r + 1, yTop + 1, opt.steep || 2);
    g.fill(cx, top, cz, cx, top + 1, cz, blk(baseName(P.fence)));
    g.set(cx, top + 2, cz, opt.finial || lanternSt(P.lantern, false));
    top += 2;
  } else if (cap === 'battlement') {
    ringOut((dx, dz, f) => {
      g.set(cx + dx, yTop - 1, cz + dz, stairsSt(baseName(P.trimStairs), f, 'top'));
      g.set(cx + dx, yTop, cz + dz, pm(ctx, P, 'trim'));
      g.set(cx + dx, yTop + 1, cz + dz, pm(ctx, P, 'wall'));
      if ((dx + dz) % 2 === 0) g.set(cx + dx, yTop + 2, cz + dz, pm(ctx, P, 'wall'));
    });
    top = yTop + 2;
  } else if (cap === 'dome') {
    top = domeRoof(ctx, cx, cz, r, yTop + 1, blk(baseName(P.roof)), opt.glassDome ? [1, Math.max(1, r - 2), blk(baseName(P.glassBlock || 'glass'))] : null);
    g.set(cx, top, cz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }));
  } else if (cap === 'deck') {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (wallAt(dx, dz)) g.set(cx + dx, yTop + 1, cz + dz, blk(baseName(P.rail)));
    top = yTop + 1;
  }
  return { top, path };
}

/* ---------- square tower with a spiral stair; cap 'battlement' | 'deck' | 'hip' | 'spire' | 'none' ---------- */
function squareTower(ctx, P, x0, z0, s, y0, yTop, opt) {
  opt = opt || {};
  const g = ctx.g, x1 = x0 + s - 1, z1 = z0 + s - 1, cx = x0 + (s >> 1), cz = z0 + (s >> 1), fh = opt.fh || 6;
  for (let y = y0; y <= yTop; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    const corner = (x === x0 || x === x1) && (z === z0 || z === z1);
    if (edge) g.set(x, y, z, corner ? blk(baseName(P.frame)) : pm(ctx, P, opt.wall || 'wall'));
    else g.set(x, y, z, y === y0 ? pm(ctx, P, 'floor2') : 'air');
  }
  for (let yk = y0; yk + 3 < yTop; yk += fh) {
    if (yk > y0) {
      for (let z = z0 + 1; z <= z1 - 1; z++) for (let x = x0 + 1; x <= x1 - 1; x++) if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > 1) g.set(x, yk, z, pm(ctx, P, 'floor'));
      g.fill(x0 + 1, yk, z0, x1 - 1, yk, z0, pm(ctx, P, 'trim')); g.fill(x0 + 1, yk, z1, x1 - 1, yk, z1, pm(ctx, P, 'trim'));
      g.fill(x0, yk, z0 + 1, x0, yk, z1 - 1, pm(ctx, P, 'trim')); g.fill(x1, yk, z0 + 1, x1, yk, z1 - 1, pm(ctx, P, 'trim'));
    }
    if (s >= 7) g.set(x0 + 1, yk, z0 + 1, blk(baseName(P.light)));
    if (yk + 4 < yTop - 1) for (const [x, z] of [[cx, z0], [cx, z1], [x0, cz], [x1, cz]]) for (let yy = yk + 2; yy <= yk + 4; yy++) g.set(x, yy, z, blk(baseName(P.glass)));
  }
  g.fill(x0, yTop, z0, x1, yTop, z1, pm(ctx, P, 'trim'));
  const stairN = opt.stairs || shapedOf(baseName(P.floor2), 'stairs') || shapedOf(baseName(P.plinth), 'stairs') || 'stone_brick_stairs';
  const path = spiralStair(ctx, cx, cz, y0, yTop, stairN, pm(ctx, P, 'floor2'), blk(baseName(opt.post || P.frame)));
  openAbove(ctx, path, yTop);
  let top = yTop;
  const cap = opt.cap || 'battlement';
  if (cap === 'battlement') {
    for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) { g.set(x, yTop + 1, z, pm(ctx, P, 'wall')); if ((x - x0) % 2 === 0) g.set(x, yTop + 2, z, pm(ctx, P, 'wall')); }
    for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) { g.set(x, yTop + 1, z, pm(ctx, P, 'wall')); if ((z - z0) % 2 === 0) g.set(x, yTop + 2, z, pm(ctx, P, 'wall')); }
    top = yTop + 2;
  } else if (cap === 'deck') {
    for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) g.set(x, yTop + 1, z, blk(baseName(P.rail)));
    for (let z = z0 + 1; z < z1; z++) for (const x of [x0, x1]) g.set(x, yTop + 1, z, blk(baseName(P.rail)));
    top = yTop + 1;
  } else if (cap === 'hip') top = hipRoof(ctx, P, x0, z0, x1, z1, yTop + 1, 1);
  else if (cap === 'spire') { top = spireRoof(ctx, P, x0, z0, x1, z1, yTop + 1, opt.steep || 3, 1); g.fill(cx, top, cz, cx, top + 1, cz, blk(baseName(P.fence))); top += 2; }
  return { cx, cz, x1, z1, top, path };
}

/* ---------- bridges ----------
 * deck along `axis` from a0 to a1 at cross position c (centre), heights yA at a0 and yB at a1; width w (odd) */
function bridge(ctx, P, kind, axis, a0, a1, c, yA, yB, w, groundAt) {
  const g = ctx.g, half = w >> 1, len = a1 - a0;
  const P2 = (a, cc) => axis === 'x' ? [a, cc] : [cc, a];
  const fwd = axis === 'x' ? 'east' : 'south';
  const rise = yB - yA;
  const yAt = a => yA + (len ? Math.round((a - a0) * rise / len) : 0);
  const deckMat = kind === 'glass' ? 'smooth_quartz' : kind === 'catwalk' ? 'polished_andesite' : kind === 'rope' || kind === 'covered' ? baseName(P.floor) : baseName(P.plinth);
  const deckSt = shapedOf(deckMat, 'stairs') || (kind === 'rope' || kind === 'covered' ? 'spruce_stairs' : 'stone_brick_stairs');
  const deckSlab = shapedOf(deckMat, 'slab') || 'stone_brick_slab';
  // rope bridges sag in the middle
  const sag = kind === 'rope' && !rise ? Math.min(3, Math.floor(len / 10)) : 0;
  const sagAt = a => sag ? Math.round(sag * Math.sin(Math.PI * (a - a0) / Math.max(1, len))) : 0;
  let prevY = yAt(a0);
  for (let a = a0; a <= a1; a++) {
    const y = yAt(a) - sagAt(a);
    const stepUp = y > prevY, stepDown = y < prevY;
    for (let k = -half; k <= half; k++) {
      const [x, z] = P2(a, c + k);
      g.fill(x, y + 1, z, x, y + 4, z, 'air');
      if (kind === 'catwalk') g.set(x, y, z, slabSt('smooth_stone_slab', 'top'));
      else g.set(x, y, z, blk(deckMat));
      if (stepUp) g.set(x, y, z, stairsSt(deckSt, fwd, 'bottom'));
      if (stepDown) { const [px, pz] = P2(a - 1, c + k); g.set(px, prevY, pz, stairsSt(deckSt, OPP[fwd], 'bottom')); }
    }
    // edges: railings / walls / glass
    for (const k of [-half - 1, half + 1]) {
      const [x, z] = P2(a, c + k);
      if (kind === 'stone') { g.set(x, y, z, pm(ctx, P, 'plinth')); g.set(x, y + 1, z, blk(baseName(P.wallBlock))); }
      else if (kind === 'glass') { g.set(x, y, z, blk('smooth_quartz')); g.fill(x, y + 1, z, x, y + 2, z, blk('glass_pane')); g.set(x, y + 3, z, blk('smooth_quartz')); }
      else if (kind === 'covered') { g.set(x, y, z, blk(baseName(P.tframe))); g.set(x, y + 1, z, blk(baseName(P.fence))); if ((a - a0) % 4 === 0) g.fill(x, y + 2, z, x, y + 3, z, blk(baseName(P.tframe))); }
      else if (kind === 'rope') { g.set(x, y + 1, z, blk(baseName(P.fence))); if ((a - a0) % 6 === 3) g.set(x, y + 2, z, lanternSt(P.lantern, false)); }
      else { g.set(x, y, z, 'iron_block'); g.set(x, y + 1, z, 'iron_bars'); }
    }
    if (kind === 'glass') { const [x0b, z0b] = P2(a, c - half - 1), [x1b, z1b] = P2(a, c + half + 1); g.fill(Math.min(x0b, x1b), y + 3, Math.min(z0b, z1b), Math.max(x0b, x1b), y + 3, Math.max(z0b, z1b), (a - a0) % 5 === 2 ? 'sea_lantern' : blk('smooth_quartz')); }
    if (kind === 'covered') {
      const [x0b, z0b] = P2(a, c - half - 2), [x1b, z1b] = P2(a, c + half + 2);
      const ry = y + 4;
      g.set(x0b, ry - 1, z0b, stairsSt(baseName(P.roofStairs), axis === 'x' ? 'south' : 'east', 'bottom'));
      g.set(x1b, ry - 1, z1b, stairsSt(baseName(P.roofStairs), axis === 'x' ? 'north' : 'west', 'bottom'));
      for (let k = -half - 1; k <= half + 1; k++) { const [x, z] = P2(a, c + k); g.set(x, ry, z, Math.abs(k) === half + 1 ? stairsSt(baseName(P.roofStairs), axis === 'x' ? (k < 0 ? 'south' : 'north') : (k < 0 ? 'east' : 'west'), 'bottom') : blk(mixPick(ctx.rng, P.roof))); }
      { const [x, z] = P2(a, c); g.set(x, ry + 1, z, slabSt(baseName(P.roofSlab))); if ((a - a0) % 6 === 3) g.set(x, ry - 1, z, lanternSt(P.lantern, true)); }
    }
    // supports: stone piers on arches, posts for the rest
    const gy = groundAt ? groundAt(a) : -1;
    if (gy >= 0 && gy < y - 1) {
      const pe = kind === 'stone' ? 10 : 7, ph = (a - a0) % pe;
      const pier = ph === 0 && a - a0 > 2 && a1 - a > 2;
      if (kind === 'stone') {
        // arches: the deck thickens towards each pier
        const dd = Math.min(ph, pe - ph) / (pe / 2); // 0 at a pier, 1 mid-span
        const depth = Math.min(y - gy - 1, Math.round(1 + 3 * (1 - dd) * (1 - dd)));
        for (let k = -half - 1; k <= half + 1; k++) {
          const [x, z] = P2(a, c + k);
          if (pier) g.fill(x, gy, z, x, y - 1, z, pm(ctx, P, 'found'));
          else for (let d = 1; d <= depth; d++) g.set(x, y - d, z, pm(ctx, P, 'plinth'));
        }
      } else if (pier && kind !== 'rope') {
        for (const k of [-half - 1, half + 1]) { const [x, z] = P2(a, c + k); g.fill(x, gy + 1, z, x, y - 1, z, kind === 'catwalk' ? 'iron_bars' : blk(baseName(P.tframe || P.frame))); }
      }
    }
    prevY = y;
  }
  const [xa, za] = P2(a0, c - half - 1), [xb, zb] = P2(a1, c + half + 1);
  markNoLight(ctx, Math.min(xa, xb), Math.min(yA, yB) - sag, Math.min(za, zb), Math.max(xa, xb), Math.max(yA, yB) + 3, Math.max(za, zb), 2);
  markLit(ctx, Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb));
  ctx.count('bridges');
}

/* ---------- lamps ---------- */
function lampPost(ctx, P, lamp, x, y, z) {
  const g = ctx.g;
  if (!g.inb(x, y + 3, z)) return;
  if (lamp === 'bollard') { g.set(x, y, z, blk(baseName(P.wallBlock))); g.set(x, y + 1, z, S('end_rod', { facing: 'up' })); }
  else if (lamp === 'street') { g.fill(x, y, z, x, y + 2, z, blk(baseName(P.wallBlock))); g.set(x, y + 3, z, lanternSt(P.lantern, false)); }
  else if (lamp === 'hanging') {
    g.fill(x, y, z, x, y + 3, z, blk(baseName(P.fence)));
    const d = [[1, 0], [0, 1], [-1, 0], [0, -1]][ctx.rng.int(0, 3)];
    if (g.isAir(x + d[0], y + 3, z + d[1]) && g.isAir(x + d[0], y + 2, z + d[1])) { g.set(x + d[0], y + 3, z + d[1], blk(baseName(P.fence))); g.set(x + d[0], y + 2, z + d[1], lanternSt(P.lantern, true)); }
    else g.set(x, y + 4, z, lanternSt(P.lantern, false));
  } else { g.fill(x, y, z, x, y + 1, z, blk(baseName(P.fence))); g.set(x, y + 2, z, lanternSt(P.lantern, false)); }
}
// lantern hanging from a fence bracket on a wall: (x,z) is the cell in front of the wall
function wallLantern(ctx, P, x, y, z) {
  const g = ctx.g;
  if (!g.isAir(x, y, z) || !g.isAir(x, y - 1, z)) return;
  g.set(x, y, z, blk(baseName(P.fence)));
  g.set(x, y - 1, z, lanternSt(P.lantern, true));
}

/* ---------- plants and trees ---------- */
function canPlant(f, below) {
  if (f === 'dead_bush') return /^(sand|red_sand|terracotta|.*_terracotta|dirt|coarse_dirt|podzol)$/.test(below);
  return /^(grass_block|dirt|coarse_dirt|podzol|rooted_dirt|moss_block|mycelium)$/.test(below);
}
function scatterFlowers(ctx, P, x0, z0, x1, z1, p, surf) {
  const g = ctx.g, r = ctx.rng;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!r.chance(p)) continue;
    const y = surf(x, z) + 1;
    if (y <= 0 || !g.isAir(x, y, z) || !g.isAir(x, y + 1, z)) continue;
    const f = r.pick(P.flowers);
    if (canPlant(f, stName(g.get(x, y - 1, z)))) g.set(x, y, z, f);
  }
}

// y = first air block above the ground
function treeAt(ctx, x, y, z, kind) {
  const g = ctx.g, r = ctx.rng;
  if (!g.inb(x, y + 12, z)) return;
  const put = (a, b, c, st) => { if (g.inb(a, b, c) && g.isAir(a, b, c)) g.set(a, b, c, st); };
  const trunk = (log, h, ox, oz) => { for (let i = 0; i < h; i++) g.set(x + (ox || 0), y + i, z + (oz || 0), S(log, { axis: 'y' })); };
  const blob = (cx, cy, cz, rx, ry, leaf) => {
    for (let dy = -ry; dy <= ry; dy++) for (let dz = -rx; dz <= rx; dz++) for (let dx = -rx; dx <= rx; dx++) {
      const d = (dx * dx) / (rx * rx + 0.5) + (dz * dz) / (rx * rx + 0.5) + (dy * dy) / (ry * ry + 0.5);
      if (d <= 1 && (d < 0.75 || r.chance(0.55))) put(cx + dx, cy + dy, cz + dz, typeof leaf === 'function' ? leaf() : leaf);
    }
  };
  if (kind === 'spruce') {
    const h = r.int(8, 12), L = blk('spruce_leaves');
    trunk('spruce_log', h);
    for (let k = 0; k <= h - 3; k++) {
      const rad = k === 0 ? 0 : Math.min(3, 1 + Math.floor(k / 3)) - (k % 2 ? 1 : 0);
      for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (Math.abs(dx) + Math.abs(dz) <= rad + 1) put(x + dx, y + h - k, z + dz, L);
    }
    put(x, y + h + 1, z, L);
  } else if (kind === 'dark_oak') {
    const h = r.int(6, 8), L = blk('dark_oak_leaves');
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) trunk('dark_oak_log', h, ox, oz);
    blob(x, y + h, z, 4, 2, L); blob(x + 1, y + h + 1, z + 1, 3, 2, L);
  } else if (kind === 'azalea') {
    const h = r.int(3, 4);
    trunk('oak_log', h);
    const L = () => blk(r.chance(0.35) ? 'flowering_azalea_leaves' : 'azalea_leaves');
    blob(x, y + h, z, 2, 1, L);
  } else if (kind === 'birch') {
    const h = r.int(6, 8), L = blk('birch_leaves');
    trunk('birch_log', h);
    blob(x, y + h - 1, z, 2, 2, L); put(x, y + h + 1, z, L);
  } else {
    const h = r.int(5, 7), L = blk('oak_leaves');
    trunk('oak_log', h);
    blob(x, y + h - 1, z, 3, 2, L); blob(x + r.int(-1, 1), y + h + 1, z + r.int(-1, 1), 2, 1, L);
  }
  ctx.count('trees');
}

/* ---------- overgrowth: vines down walls, leaves along eaves ---------- */
function overgrow(ctx, x0, y0, z0, x1, y1, z1, amount) {
  if (amount <= 0) return;
  const g = ctx.g, r = ctx.rng;
  const n = Math.round((x1 - x0 + z1 - z0) * 2 * amount);
  for (let i = 0; i < n; i++) {
    const side = r.int(0, 3);
    const x = side === 0 ? x0 - 1 : side === 1 ? x1 + 1 : r.int(x0, x1);
    const z = side === 2 ? z0 - 1 : side === 3 ? z1 + 1 : r.int(z0, z1);
    const face = side === 0 ? 'east' : side === 1 ? 'west' : side === 2 ? 'south' : 'north';
    const d = DIRS[face];
    let y = r.int(y0 + 3, y1);
    if (!g.inb(x, y, z) || !g.isAir(x, y, z)) continue;
    const wall = g.get(x + d[0], y, z + d[2]);
    if (wall === 'air' || !isFullSolid(wall) || /glass|leaves/.test(wall)) continue;
    const len = r.int(2, 6);
    for (let k = 0; k < len && y - k > y0 && g.isAir(x, y - k, z); k++) {
      const w2 = g.get(x + d[0], y - k, z + d[2]);
      if (k > 0 && (w2 === 'air' || !isFullSolid(w2))) break;
      g.set(x, y - k, z, S('vine', { [face]: 'true' }));
    }
  }
}

/* ---------- lighting pass ----------
 * Simulates block light and adds lights wherever a hostile mob could spawn (light 0 on a solid floor) inside the lit columns.
 * noLight cells: 1 = never place a light here, 2 = only flush floor lights. */
const FUNCTIONAL = /(chest|furnace|smoker|barrel|table|bookshelf|jukebox|note_block|beacon|hopper|loom|composter|lectern|stonecutter|grindstone|anvil|cauldron|_bed|door|sign|_ore$|_block$|obsidian|target|tnt|shulker|farmland|ice$|anchor|lodestone|water|lava|glass|leaves|_slab|_stairs)/;
function lightEmission(n, props) {
  switch (n) {
    case 'glowstone': case 'sea_lantern': case 'shroomlight': case 'lantern': case 'jack_o_lantern': case 'beacon': case 'campfire': case 'lava': return 15;
    case 'torch': case 'wall_torch': case 'end_rod': return 14;
    case 'soul_lantern': case 'soul_torch': case 'soul_wall_torch': case 'soul_campfire': case 'crying_obsidian': return 10;
    case 'ender_chest': case 'enchanting_table': return 7;
    case 'redstone_lamp': return props.lit === 'true' ? 15 : 0;
    case 'magma_block': return 3;
    case 'brewing_stand': return 1;
    default: return 0;
  }
}

// opt.posts(x, z): columns under a roof or ceiling (a cavern) where lamp posts may still stand
function lightSweep(ctx, P, lamp, yMin, yMax, opt) {
  const g = ctx.g, { sx, sy, sz, data } = g, Pal = g.palette;
  const layer = sx * sz;
  const opq = [], emit = [], floorOk = [], pass = [];
  const classify = () => {
    for (let i = opq.length; i < Pal.length; i++) {
      const st = Pal[i], pr = parseState(st), n = stName(st), m = blockModel(st);
      emit[i] = lightEmission(n, pr.props);
      opq[i] = (m.kind === 'cube' && m.full === true) || !!m.stairs || (!!m.slab && m.slab !== 'double');
      floorOk[i] = ((m.kind === 'cube' && m.full === true) || m.slab === 'top') && emit[i] === 0 && !/^(bedrock|barrier|magma_block|water|lava)$/.test(n) && !/leaves$/.test(n);
      pass[i] = i === 0 || (m.kind === 'boxes' && !m.boxes.length && !!m.cross && !/^(wheat|carrots|potatoes|beetroots|nether_wart|sugar_cane)$/.test(n)) || n === 'vine';
    }
  };
  classify();
  const vol = sx * sy * sz;
  const light = new Uint8Array(vol);
  const buckets = []; for (let l = 0; l <= 15; l++) buckets.push([]);
  const run = () => {
    for (let l = 15; l >= 2; l--) {
      const b = buckets[l];
      while (b.length) {
        const i = b.pop();
        if (light[i] !== l) continue;
        const x = i % sx, z = ((i - x) / sx) % sz, y = (i - x - z * sx) / layer;
        const nl = l - 1;
        if (x > 0) { const j = i - 1; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
        if (x < sx - 1) { const j = i + 1; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
        if (z > 0) { const j = i - sx; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
        if (z < sz - 1) { const j = i + sx; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
        if (y > 0) { const j = i - layer; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
        if (y < sy - 1) { const j = i + layer; if (light[j] < nl && !opq[data[j]]) { light[j] = nl; buckets[nl].push(j); } }
      }
    }
  };
  const seed = (i, l) => { if (light[i] < l) { light[i] = l; buckets[l].push(i); } };
  for (let i = 0; i < vol; i++) { const e = emit[data[i]]; if (e) seed(i, e); }
  run();
  const top = Math.min(yMax, sy - 3), bot = Math.max(1, yMin);
  const outdoors = (x, y, z) => { for (let yy = y + 1; yy < sy; yy++) if (opq[data[(yy * sz + z) * sx + x]]) return false; return true; };
  let placed = 0;
  const place = (x, y, z) => {
    const i = (y * sz + z) * sx + x;
    const below = Pal[data[i - layer]];
    const canPost = !(ctx.noLight[i] & 2) && y + 5 < sy && data[i] === 0 && data[i + layer] === 0 && data[i + 2 * layer] === 0 && data[i + 3 * layer] === 0 &&
      (outdoors(x, y, z) || (opt && opt.posts && opt.posts(x, z) && data[i + 4 * layer] === 0 && data[i + 5 * layer] === 0));
    if (canPost) { lampPost(ctx, P, lamp, x, y, z); classify(); for (let k = 0; k <= 4; k++) { const j = i + k * layer; const e = emit[data[j]]; if (e) seed(j, e); } }
    else if (!FUNCTIONAL.test(stName(below))) { if (data[i]) g.set(x, y, z, 'air'); g.set(x, y - 1, z, blk(baseName(P.light))); classify(); seed(i - layer, 15); }
    else if (!(ctx.noLight[i] & 2) && data[i] === 0) { g.set(x, y, z, lanternSt(P.lantern, false)); classify(); seed(i, 15); }
    else return;
    placed++;
    run();
  };
  for (const lattice of [true, false]) {
    for (let z = 1; z < sz - 1; z++) for (let x = 1; x < sx - 1; x++) {
      if (!ctx.lit[z * sx + x]) continue;
      if (lattice && (x % 9 !== 4 || z % 9 !== 4)) continue;
      const yTop = opt && opt.maxY ? Math.min(top, opt.maxY(x, z)) : top;
      for (let y = bot; y <= yTop; y++) {
        const i = (y * sz + z) * sx + x;
        if (light[i] || !pass[data[i]] || !pass[data[i + layer]] || (ctx.noLight[i] & 1)) continue;
        if (!floorOk[data[i - layer]]) continue;
        place(x, y, z);
      }
    }
  }
  ctx.count('autoLights', placed);
}

/* ---------- chimneys, smokestacks, buttresses, balconies, water towers ---------- */
// highest non-air block in a column at or above yFrom (yFrom - 1 when the column is empty)
function topAt(g, x, z, yFrom) {
  let y = g.sy - 1;
  while (y >= yFrom && g.isAir(x, y, z)) y--;
  return y;
}
// chimney column from y0 up through the roof, a lit campfire on top for smoke
function chimney(ctx, mat, x, z, y0, clear) {
  const g = ctx.g;
  const y1 = Math.min(g.sy - 3, topAt(g, x, z, y0) + (clear || 2));
  for (let y = y0; y <= y1; y++) g.set(x, y, z, blk(mixPick(ctx.rng, mat)));
  g.set(x, y1 + 1, z, S('campfire', { facing: 'north', lit: 'true', signal_fire: 'false', waterlogged: 'false' }));
  markNoLight(ctx, x, y0, z, x, y1 + 1, z, 1);
  return y1 + 1;
}

// round brick smokestack: hollow, banded, tapering, with a corbelled crown and a signal campfire for a tall plume
function smokestack(ctx, P, cx, cz, r, y0, h, mat, band) {
  const g = ctx.g, yTop = y0 + h;
  for (let y = y0; y <= yTop; y++) {
    const rr = r >= 3 && y > y0 + h * 0.55 ? r - 1 : r;
    const isBand = band && (y - y0) % 8 === 7;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dz);
      if (d <= rr + 0.45 && d > rr - 0.75) g.set(cx + dx, y, cz + dz, isBand ? blk(band) : blk(mixPick(ctx.rng, mat)));
      else if (d <= rr - 0.75) g.set(cx + dx, y, cz + dz, y <= y0 + 1 ? blk(mixPick(ctx.rng, mat)) : 'air');
      else if (d <= r + 0.45) g.set(cx + dx, y, cz + dz, 'air');
    }
  }
  const rt = r >= 3 ? r - 1 : r;
  for (let dz = -rt - 1; dz <= rt + 1; dz++) for (let dx = -rt - 1; dx <= rt + 1; dx++) {
    const d = Math.hypot(dx, dz);
    if (d <= rt + 0.45 || d > rt + 1.45) continue;
    const f = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south');
    g.set(cx + dx, yTop - 1, cz + dz, stairsSt(baseName(P.trimStairs), f, 'top'));
    g.set(cx + dx, yTop, cz + dz, blk(band || mixPick(ctx.rng, mat)));
  }
  g.set(cx, yTop - 1, cz, blk('hay_block'));
  g.set(cx, yTop, cz, S('campfire', { facing: 'north', lit: 'true', signal_fire: 'true', waterlogged: 'false' }));
  markNoLight(ctx, cx - r, y0, cz - r, cx + r, yTop, cz + r, 1);
  return yTop;
}

// stepped buttress against a wall: (x, z) is the first cell outside the wall, `out` points away from it
function buttress(ctx, P, x, z, out, y0, h, depth) {
  const g = ctx.g, d = DIRS[out], toWall = OPP[out];
  depth = depth || 2;
  for (let k = 0; k < depth; k++) {
    const top = y0 + Math.max(2, Math.round(h * (depth - k) / (depth + 0.6)));
    const cx = x + d[0] * k, cz = z + d[2] * k;
    if (!g.inb(cx, top, cz)) continue;
    for (let y = y0; y < top; y++) g.set(cx, y, cz, pm(ctx, P, y === y0 ? 'plinth' : 'wall'));
    g.set(cx, top, cz, stairsSt(baseName(P.trimStairs), toWall, 'bottom'));
  }
}

// balcony on the outside of a wall at floor height y: a platform two deep on corbels, with a railing
function balcony(ctx, M, side, t, y, w) {
  const fr = M.fr, P = M.P, g = ctx.g, out = fr.dir(side), d = DIRS[out];
  const rail = blk(baseName(P.rail)), plat = slabSt(baseName(P.trimSlab), 'top');
  for (let i = 0; i < w; i++) {
    const [u, v] = wallUV(fr, side, 0, t - (w >> 1) + i);
    const x0 = fr.X(u, v), z0 = fr.Z(u, v);
    for (let k = 0; k <= 2; k++) {
      const x = x0 + d[0] * k, z = z0 + d[2] * k;
      if (k > 0 && !g.isAir(x, y, z)) continue;
      if (k > 0 || g.isAir(x, y, z) || /_stairs/.test(g.get(x, y, z))) g.set(x, y, z, plat);
      if (k > 0 && (k === 2 || i === 0 || i === w - 1)) g.set(x, y + 1, z, rail);
      if (k === 1 && g.isAir(x, y - 1, z)) g.set(x, y - 1, z, stairsSt(baseName(P.trimStairs), OPP[out], 'top'));
    }
  }
}

// water tower: four braced legs and a round tank with a cone roof
function waterTower(ctx, P, cx, cz, y0, h, r) {
  const g = ctx.g, yT = y0 + h, leg = blk('stripped_spruce_log'), brace = blk('spruce_fence');
  for (const [dx, dz] of [[-r + 1, -r + 1], [r - 1, -r + 1], [-r + 1, r - 1], [r - 1, r - 1]]) {
    g.fill(cx + dx, y0, cz + dz, cx + dx, yT - 1, cz + dz, leg);
    g.set(cx + dx, y0, cz + dz, pm(ctx, P, 'plinth'));
  }
  for (let y = y0 + 4; y < yT; y += 5) {
    for (let k = -r + 2; k <= r - 2; k++) for (const s of [-r + 1, r - 1]) { g.setIfAir(cx + k, y, cz + s, brace); g.setIfAir(cx + s, y, cz + k, brace); }
  }
  for (let y = yT; y <= yT + 5; y++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > r + 0.45) continue;
    if (y === yT || d > r - 0.75) g.set(cx + dx, y, cz + dz, y === yT || y === yT + 3 ? blk('waxed_cut_copper') : blk('spruce_planks'));
    else g.set(cx + dx, y, cz + dz, y <= yT + 4 ? 'water[level=0]' : 'air');
  }
  const top = coneRoof(ctx, Object.assign({}, P, { roof: 'waxed_weathered_cut_copper', roofStairs: 'waxed_weathered_cut_copper_stairs' }), cx, cz, r, yT + 6, 1);
  g.set(cx, top, cz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }));
  markNoLight(ctx, cx - r, y0, cz - r, cx + r, top, cz + r, 2);
  return top;
}

/* ---------- the giant tree: a hollow trunk with a spiral stair, roots, branches, a canopy deck and crown ---------- */
function giantTree(ctx, P, cx, cz, y0, opt) {
  opt = opt || {};
  const g = ctx.g, r = ctx.rng;
  const R = opt.r || 3, H = opt.h || 34, yDeck = y0 + Math.round(H * 0.58), DR = opt.deckR || 6;
  const bark = opt.bark || 'spruce_wood', leafMix = opt.leaves || [['oak_leaves', 50], ['azalea_leaves', 30], ['flowering_azalea_leaves', 20]];
  const wood = () => blk(bark), leaf = () => blk(mixPick(r, leafMix));
  const TP = Object.assign({}, P, { wall: bark, trim: P.floor, floor2: P.floor });
  const tw = roundTower(ctx, TP, cx, cz, R, y0, yDeck, { slit: 'air', plinth: false, cap: 'none', fh: 6, post: bark, stairs: P.wood + '_stairs' });
  // canopy room inside the trunk above the deck, then the solid tapering trunk
  for (let y = yDeck + 1; y <= y0 + H; y++) {
    const rr = y <= yDeck + 4 ? R : y < y0 + H - 5 ? Math.max(1, R - 1) : 1;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > rr + 0.45) continue;
      g.set(cx + dx, y, cz + dz, y <= yDeck + 3 && d <= rr - 0.75 ? 'air' : wood());
    }
  }
  for (const [dx, dz] of [[R, 0], [-R, 0], [0, R], [0, -R]]) g.fill(cx + dx, yDeck + 1, cz + dz, cx + dx, yDeck + 2, cz + dz, 'air');
  g.set(cx, yDeck + 3, cz, lanternSt(P.lantern, true));
  g.set(cx, yDeck + 4, cz, wood());
  // the deck: a plank ring on corbels with a railing
  const rail = blk(baseName(P.fence));
  for (let dz = -R - DR; dz <= R + DR; dz++) for (let dx = -R - DR; dx <= R + DR; dx++) {
    const d = Math.hypot(dx, dz);
    if (d <= R + 0.45 || d > R + DR + 0.45) continue;
    g.set(cx + dx, yDeck, cz + dz, blk(baseName(P.floor)));
    if (d > R + DR - 0.55) g.set(cx + dx, yDeck + 1, cz + dz, rail);
    if (d > R + DR - 1.55 && g.isAir(cx + dx, yDeck - 1, cz + dz)) {
      const f = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south');
      g.set(cx + dx, yDeck - 1, cz + dz, stairsSt(P.wood + '_stairs', f, 'top'));
    }
  }
  markNoLight(ctx, cx - R - DR, yDeck + 1, cz - R - DR, cx + R + DR, yDeck + 1, cz + R + DR, 2);
  // a branch: a line of wood from the trunk outwards and upwards, ending in a leaf cluster
  const blob = (bx, by, bz, rx, ry) => {
    for (let dy = -ry; dy <= ry; dy++) for (let dz = -rx; dz <= rx; dz++) for (let dx = -rx; dx <= rx; dx++) {
      const e = (dx * dx + dz * dz) / (rx * rx + 0.5) + (dy * dy) / (ry * ry + 0.5);
      if (e > 1 || (e > 0.7 && r.chance(0.4))) continue;
      const x = bx + dx, y = by + dy, z = bz + dz;
      if (g.inb(x, y, z) && g.isAir(x, y, z) && y > yDeck + 3) g.set(x, y, z, leaf());
    }
  };
  const branch = (ang, yb, len, rise) => {
    let ex = cx, ez = cz, ey = yb;
    for (let k = R - 1; k <= len; k++) {
      ex = cx + Math.round(Math.cos(ang) * k); ez = cz + Math.round(Math.sin(ang) * k); ey = yb + Math.round(k * rise);
      if (!g.inb(ex, ey, ez)) break;
      g.set(ex, ey, ez, wood());
      if (k > R + 1 && k % 3 === 0) g.set(ex, ey - 1, ez, wood());
    }
    return [ex, ey, ez];
  };
  const nB = opt.branches || 9, phase = r.next() * Math.PI * 2;
  for (let i = 0; i < nB; i++) {
    const ang = phase + i * Math.PI * 2 / nB + (r.next() - 0.5) * 0.4;
    const yb = yDeck + 6 + Math.round((H - (yDeck - y0) - 8) * (i % 3) / 3), len = R + 6 + r.int(0, 5);
    const [ex, ey, ez] = branch(ang, yb, len, 0.45);
    blob(ex, ey + 1, ez, r.int(4, 5), 3);
  }
  for (let i = 0; i < 3; i++) { // two or three low branches below the deck for the silhouette
    const ang = phase + 0.6 + i * 2.1;
    const [ex, ey, ez] = branch(ang, y0 + Math.round(H * 0.32) + i, R + 5, 0.5);
    for (let dy = -1; dy <= 1; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) <= 3 && g.isAir(ex + dx, ey + 1 + dy, ez + dz)) g.set(ex + dx, ey + 1 + dy, ez + dz, leaf());
  }
  blob(cx, y0 + H + 1, cz, R + 8, 5);
  blob(cx + r.int(-3, 3), y0 + H + 5, cz + r.int(-3, 3), R + 4, 3);
  // roots spreading out and down into the ground
  for (let i = 0; i < 8; i++) {
    const ang = phase + i * Math.PI / 4 + (r.next() - 0.5) * 0.3, len = R + r.int(3, 6);
    for (let k = R; k <= len; k++) {
      const x = cx + Math.round(Math.cos(ang) * k), z = cz + Math.round(Math.sin(ang) * k);
      const y = y0 + 2 - Math.round((k - R) * 3 / (len - R + 1));
      g.fill(x, y - 2, z, x, y, z, wood());
    }
  }
  ctx.count('trees');
  return { deckY: yDeck, top: y0 + H + 8, reach: R + DR, path: tw.path };
}

// enchanting setup: table at (cx, y, cz) ringed by two layers of bookshelves with a gap on side `gap`
function enchantRing(ctx, cx, y, cz, gap) {
  const g = ctx.g, gd = DIRS[gap];
  g.set(cx, y, cz, 'enchanting_table');
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== 2) continue;
    if (dx === gd[0] * 2 && dz === gd[2] * 2) continue;
    g.set(cx + dx, y, cz + dz, 'bookshelf'); g.set(cx + dx, y + 1, cz + dz, 'bookshelf');
  }
  markNoLight(ctx, cx - 2, y, cz - 2, cx + 2, y + 1, cz + 2, 1);
  ctx.count('enchantingTables');
}
