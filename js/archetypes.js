/* Megabase Maker - megabase archetypes.
 * Each archetype is its own generator with its own layout, silhouette and structure: floating islands, an arcology,
 * a city in a shaft, a world tree, a temple complex, a mountain hold, an ocean base, a steampunk town, alien spires,
 * a mushroom realm, a dome colony, an industrial plant and a ring habitat. They share a toolkit of 3D shapes and
 * modules (towers with furnished floors, decks, bridges, tubes) and the sorter-ready storage hall from the classic
 * generator. The seed drives every choice: how many structures, where they stand, how big and what shape. */
'use strict';

/* ---------- sizes ---------- */
// site: width of the build area; s: scale for structures
const ARCH_SIZE = {
  medium: { site: 150, s: 0.62, k: 1 },
  large: { site: 206, s: 0.9, k: 1.7 },
  massive: { site: 300, s: 1.38, k: 4.2 },
  colossal: { site: 560, s: 2.0, k: 14 },
};

/* ---------- toolkit ---------- */
function makeKit(g, ctx, P, rng, A) {
  const K = { g, ctx, P, rng, A, districts: [], notes: [], guard: [], roomQ: [], roomI: 0, lamp: A.lamp || 'post' };
  const res = (m, x, y, z) => typeof m === 'function' ? m(x, y, z) : m;
  const guarded = (x, y, z) => { for (const b of K.guard) if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) return true; return false; };
  K.m = role => pm(ctx, K.P, role);
  K.r = role => () => pm(ctx, K.P, role); // a material that re-rolls its mix for every block
  K.b = name => blk(name);
  K.set = (x, y, z, m) => {
    if (!g.inb(x, y, z) || (K.guard.length && guarded(x, y, z))) return;
    const st = res(m, x, y, z);
    if (st) g.set(x, y, z, st);
  };
  K.setIfAir = (x, y, z, m) => { if (g.inb(x, y, z) && g.isAir(x, y, z)) K.set(x, y, z, m); };
  K.get = (x, y, z) => g.get(x, y, z);
  K.air = (x, y, z) => g.isAir(x, y, z);
  K.box = (x0, y0, z0, x1, y1, z1, m) => {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) K.set(x, y, z, m);
  };
  K.clear = (x0, y0, z0, x1, y1, z1) => K.box(x0, y0, z0, x1, y1, z1, 'air');
  // a shell box: walls (and optional floor / roof) of material m, inside cleared
  K.shellBox = (x0, y0, z0, x1, y1, z1, m, o) => {
    o = o || {};
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const edge = x === x0 || x === x1 || z === z0 || z === z1, cap = (y === y0 && o.floor) || (y === y1 && o.roof);
      if (edge || cap) K.set(x, y, z, edge && !cap && o.wall ? o.wall : m);
      else if (o.clear !== false) K.set(x, y, z, 'air');
    }
  };
  K.disc = (cx, y, cz, r, m) => { for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (Math.hypot(dx, dz) <= r + 0.45) K.set(cx + dx, y, cz + dz, m); };
  K.ring2 = (cx, y, cz, r0, r1, m) => { for (let dz = -r1 - 1; dz <= r1 + 1; dz++) for (let dx = -r1 - 1; dx <= r1 + 1; dx++) { const d = Math.hypot(dx, dz); if (d <= r1 + 0.45 && d > r0 - 0.55) K.set(cx + dx, y, cz + dz, m); } };
  // cylinder / tapered cylinder. o.thick: hollow shell of that thickness; o.inner: material inside (default untouched); o.wallFn(x,y,z,ang) overrides the wall block
  K.taper = (cx, cz, r0, r1, y0, y1, m, o) => {
    o = o || {};
    const R = Math.max(r0, r1);
    for (let y = y0; y <= y1; y++) {
      const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0), r = r0 + (r1 - r0) * (o.ease ? o.ease(t) : t);
      for (let dz = -Math.ceil(R) - 1; dz <= Math.ceil(R) + 1; dz++) for (let dx = -Math.ceil(R) - 1; dx <= Math.ceil(R) + 1; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > r + 0.45) continue;
        const shell = !o.thick || d > r + 0.45 - o.thick;
        if (shell) K.set(cx + dx, y, cz + dz, o.wallFn ? o.wallFn(cx + dx, y, cz + dz, Math.atan2(dz, dx), t) : m);
        else if (o.inner) K.set(cx + dx, y, cz + dz, o.inner);
      }
    }
  };
  K.cyl = (cx, cz, r, y0, y1, m, o) => K.taper(cx, cz, r, r, y0, y1, m, o);
  // ellipsoid; o.thick hollow; o.inner; o.y0 / o.y1 clip; o.bump(x,y,z) adds to the normalised radius test
  K.ell = (cx, cy, cz, rx, ry, rz, m, o) => {
    o = o || {};
    const ya = Math.max(cy - ry - 1, o.y0 === undefined ? -1e9 : o.y0), yb = Math.min(cy + ry + 1, o.y1 === undefined ? 1e9 : o.y1);
    const mn = Math.min(rx, ry, rz);
    for (let y = ya; y <= yb; y++) for (let z = cz - rz - 1; z <= cz + rz + 1; z++) for (let x = cx - rx - 1; x <= cx + rx + 1; x++) {
      const p = o.pow || 2;
      const q = Math.pow(Math.abs((x - cx) / (rx + 0.45)) ** p + Math.abs((y - cy) / (ry + 0.45)) ** p + Math.abs((z - cz) / (rz + 0.45)) ** p, 1 / p) + (o.bump ? o.bump(x, y, z) : 0);
      if (q > 1) continue;
      if (o.ifAir && !g.isAir(x, y, z)) continue;
      if (!o.thick || q > 1 - o.thick / mn) K.set(x, y, z, o.wallFn ? o.wallFn(x, y, z) : m);
      else if (o.inner) K.set(x, y, z, o.inner);
    }
  };
  K.sphere = (cx, cy, cz, r, m, o) => K.ell(cx, cy, cz, r, r, r, m, o);
  // torus around a vertical axis (axis 'y'), or standing up (axis 'x' / 'z')
  K.torus = (cx, cy, cz, R, r, m, o) => {
    o = o || {};
    const ax = o.axis || 'y', E = Math.ceil(R + r + 1);
    for (let a = -E; a <= E; a++) for (let b = -E; b <= E; b++) for (let c = -Math.ceil(r) - 1; c <= Math.ceil(r) + 1; c++) {
      // (a, b) span the plane of the ring, c is along its axis
      const d = Math.hypot(Math.hypot(a, b) - R, c);
      if (d > r + 0.45 || (o.thick && d <= r + 0.45 - o.thick)) continue;
      const [x, y, z] = ax === 'y' ? [cx + a, cy + c, cz + b] : ax === 'x' ? [cx + c, cy + a, cz + b] : [cx + a, cy + b, cz + c];
      if (o.half && y < cy) continue;
      K.set(x, y, z, o.wallFn ? o.wallFn(x, y, z) : m);
    }
  };
  // a round tube between two points; o.thick hollow, o.inner material inside, r1 tapers the end radius
  K.tube = (a, b, r, m, o) => {
    o = o || {};
    const r1 = o.r1 === undefined ? r : o.r1, R = Math.max(r, r1) + 1;
    const [ax, ay, az] = a, [bx, by, bz] = b, dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz || 1;
    for (let y = Math.floor(Math.min(ay, by) - R); y <= Math.ceil(Math.max(ay, by) + R); y++)
      for (let z = Math.floor(Math.min(az, bz) - R); z <= Math.ceil(Math.max(az, bz) + R); z++)
        for (let x = Math.floor(Math.min(ax, bx) - R); x <= Math.ceil(Math.max(ax, bx) + R); x++) {
          let t = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / L2;
          if (t < 0 || t > 1) { if (!o.caps) continue; t = clamp(t, 0, 1); }
          const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t, rr = r + (r1 - r) * t;
          const d = Math.hypot(x - px, y - py, z - pz);
          if (d > rr + 0.45) continue;
          if (!o.thick || d > rr + 0.45 - o.thick) K.set(x, y, z, o.wallFn ? o.wallFn(x, y, z, t) : m);
          else if (o.inner) K.set(x, y, z, o.inner);
        }
  };
  // a chain of tubes through points (a bent limb, a branch, a spire)
  K.limb = (pts, r0, r1, m, o) => {
    let len = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); seg.push(d); len += d; }
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const ra = r0 + (r1 - r0) * (acc / len); acc += seg[i - 1];
      const rb = r0 + (r1 - r0) * (acc / len);
      K.tube(pts[i - 1], pts[i], ra, m, Object.assign({}, o, { r1: rb, caps: true }));
    }
  };
  K.line = (a, b, m) => {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]), 1);
    for (let i = 0; i <= n; i++) K.set(Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n), Math.round(a[2] + (b[2] - a[2]) * i / n), m);
  };
  K.lightAt = (x, y, z) => K.set(x, y, z, K.b(baseName(K.P.light)));
  K.lantern = (x, y, z, hang) => K.setIfAir(x, y, z, lanternSt(K.P.lantern, !!hang));
  K.hangLantern = (x, y, z, len) => { for (let k = 0; k < len; k++) K.setIfAir(x, y - k, z, S('chain', { axis: 'y', waterlogged: 'false' })); K.setIfAir(x, y - len, z, lanternSt(K.P.lantern, true)); };
  K.lit = (x0, z0, x1, z1) => markLit(ctx, x0, z0, x1, z1);
  K.district = d => { K.districts.push(d); return d; };
  K.note = s => K.notes.push(s);
  return K;
}

/* ---------- rooms: a programme of furnished rooms handed out to towers and modules ---------- */
const ARCH_ROOMS = ['kitchen', 'master', 'library', 'workshop', 'enchanting', 'brewing', 'trading', 'greenhouse', 'guest', 'lounge', 'portal', 'vault', 'gallery', 'annex',
  'guest', 'lounge', 'library', 'gallery', 'annex', 'guest', 'workshop', 'gallery', 'lounge', 'annex'];
function roomProgram(F) {
  const once = new Set(['enchanting', 'portal', 'vault', 'kitchen', 'master']);
  const seen = new Set();
  return ARCH_ROOMS.filter(r => {
    if (ROOM_FEATURE[r] && !F[ROOM_FEATURE[r]]) return false;
    if (once.has(r)) { if (seen.has(r)) return false; seen.add(r); }
    return true;
  });
}
function nextRoom(K) {
  const q = K.roomQ;
  if (!q.length) return 'lounge';
  const t = q[K.roomI % q.length];
  K.roomI++;
  // after the first pass only the repeatable rooms come round again
  if (K.roomI > q.length && /^(enchanting|portal|vault|kitchen|master)$/.test(t)) return nextRoom(K);
  return t;
}
// furnish one storey of a rectangle (x0..x1, z0..z1, floor block at y); returns the note or null
function furnish(K, x0, z0, x1, z1, y, fh, front, type) {
  if (x1 - x0 < 8 || z1 - z0 < 8) return null;
  type = type || nextRoom(K);
  if (!ROOM_TYPES[type]) return null;
  const fr = new Frame(K.g, x0, z0, x1, z1, front || 'south');
  K.ctx.T = roomTheme(K.P, K.A.roomKey || 'modern'); K.ctx.curP = K.P;
  try {
    const R = roomFrame(K.ctx, fr, y, fh, fr.W >> 1);
    const note = ROOM_TYPES[type].build(K.ctx, R);
    return { type, name: ROOM_TYPES[type].name, note };
  } catch (e) { return null; }
}

/* ---------- a tower with floors, a spiral stair, windows, balconies, furnished rooms and a cap ----------
 * o: y0, h, r, r1 (top radius), shape 'round' | 'square' | 'oct', fh, wall, glass, frame (roles), windows 'band' | 'grid' | 'slit' | 'full',
 * balc (every n floors), cap 'dome' | 'spire' | 'deck' | 'antenna' | 'garden' | 'cone' | 'crown' | 'none', rooms (bool), title */
function archTower(K, cx, cz, o) {
  const g = K.g, P = K.P, y0 = o.y0, h = Math.max(8, Math.round(o.h)), yT = y0 + h, fh = o.fh || 6;
  const r0 = o.r, r1 = o.r1 === undefined ? o.r : o.r1, shape = o.shape || 'round';
  const rad = y => r0 + (r1 - r0) * ((y - y0) / h);
  const dist = (dx, dz) => shape === 'square' ? Math.max(Math.abs(dx), Math.abs(dz)) : shape === 'oct' ? Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) / 1.38) : Math.hypot(dx, dz);
  const wallM = o.wall || 'wall', glassM = o.glass || 'glassBlock', frameM = o.frame || 'frame', winKind = o.windows || 'band';
  const E = Math.ceil(Math.max(r0, r1)) + 4;
  const levels = [];
  for (let y = y0; y <= yT; y++) {
    const rr = rad(y), k = Math.floor((y - y0) / fh), hy = (y - y0) % fh, floorY = hy === 0;
    if (floorY) levels.push(y);
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
      const d = dist(dx, dz);
      if (d > rr + 0.45) continue;
      const x = cx + dx, z = cz + dz, edge = d > rr - 0.55;
      if (floorY || y === yT) { K.set(x, y, z, edge ? K.m(frameM) : (Math.max(Math.abs(dx), Math.abs(dz)) <= 1 && y < yT ? null : K.m(y === yT ? 'floor2' : 'floor'))); continue; }
      if (!edge) { K.set(x, y, z, 'air'); continue; }
      const ang = Math.atan2(dz, dx), col = Math.round((ang + Math.PI) / (2 * Math.PI) * Math.max(8, Math.round(rr * 6.28 / 3)));
      let glass = false;
      if (winKind === 'band') glass = hy >= 1 && hy <= fh - 2 && col % 4 !== 0;
      else if (winKind === 'full') glass = hy >= 1 && col % 6 !== 0;
      else if (winKind === 'grid') glass = (hy === 2 || hy === 3) && col % 2 === 0;
      else if (winKind === 'slit') glass = hy >= 2 && hy <= 3 && col % 4 === 0;
      // tall windows with a pointed head: the top row keeps only the middle column of each bay
      else if (winKind === 'arch') { const b = col % 4; glass = b !== 0 && hy >= 2 && hy <= fh - 2 && !(hy === fh - 2 && b !== 2); }
      const fin = (winKind === 'band' || winKind === 'arch') && col % 4 === 0;
      K.set(x, y, z, glass ? K.m(glassM) : fin ? K.m(frameM) : K.m(wallM));
    }
    // ceiling lights
    if (floorY && y > y0 && rr >= 4) for (const [ax, az] of [[2, 2], [-2, -2], [2, -2], [-2, 2]]) K.set(cx + ax, y, cz + az, K.b(baseName(P.light)));
  }
  // stair core
  const stairN = o.stairs || shapedOf(baseName(P.floor2), 'stairs') || 'stone_brick_stairs';
  const path = spiralStair(K.ctx, cx, cz, y0, yT, stairN, K.m('floor2'), K.b(baseName(P.frame)));
  openAbove(K.ctx, path, yT);
  for (const y of levels) reserve(K.ctx, cx - 2, y + 1, cz - 2, cx + 2, y + 3, cz + 2);
  // doors at the bottom
  for (const dir of o.doors || ['south']) {
    const d = DIRS[dir], rr = rad(y0 + 1);
    for (let k = Math.floor(rr) - 1; k <= Math.ceil(rr) + 1; k++) {
      const x = cx + d[0] * k, z = cz + d[2] * k;
      if (dist(x - cx, z - cz) > rr + 0.45 || dist(x - cx, z - cz) <= rr - 0.55) continue;
      K.set(x, y0 + 1, z, 'air'); K.set(x, y0 + 2, z, 'air'); K.set(x, y0 + 3, z, 'air');
    }
  }
  // balconies
  if (o.balc) for (let i = o.balc; i < levels.length - 1; i += o.balc) {
    const y = levels[i], rr = rad(y), out = o.balcOut || 2;
    for (let dz = -E - out; dz <= E + out; dz++) for (let dx = -E - out; dx <= E + out; dx++) {
      const d = dist(dx, dz);
      if (d <= rr + 0.45 || d > rr + out + 0.45) continue;
      K.set(cx + dx, y, cz + dz, K.m('trim'));
      if (d > rr + out - 0.55) K.setIfAir(cx + dx, y + 1, cz + dz, K.b(baseName(P.rail)));
    }
    for (const dir of ['north', 'south', 'east', 'west']) {
      const d = DIRS[dir], k = Math.round(rr);
      for (let kk = k - 1; kk <= k + 1; kk++) { const x = cx + d[0] * kk, z = cz + d[2] * kk; if (dist(x - cx, z - cz) > rr - 0.55) { K.set(x, y + 1, z, 'air'); K.set(x, y + 2, z, 'air'); } }
    }
  }
  // facade relief: plinth, pilasters, ledges, dentils, cornice
  if (o.dress !== false && typeof ornDress === 'function') ornDress(K, { cx, cz, y0, yT, r0, r1, shape, levels }, { pil: o.pil });
  // furnished rooms: the square inside the walls, clear of the stair
  const notes = [];
  if (o.rooms !== false) levels.forEach((y, i) => {
    if (y >= yT - 3) return;
    const rr = rad(y + 2), a = shape === 'square' ? Math.floor(rr) - 1 : Math.floor(rr * 0.7) - 1;
    if (a < 4) return;
    const n = furnish(K, cx - a, cz - a, cx + a, cz + a, y, fh, 'south');
    if (n) notes.push({ floor: i, name: n.name, note: n.note });
  });
  // cap
  let top = yT;
  const rT = Math.max(1, Math.round(r1));
  const cap = o.cap || 'deck';
  if (cap === 'flare') top = ornFlare(K, cx, cz, rT, yT, { h: o.spireH });
  else if (cap === 'cupola') {
    const dTop = domeRoof(K.ctx, cx, cz, rT, yT + 1, K.m('roof'), [1, Math.max(1, Math.round(rT * 0.45)), K.m(glassM)]);
    const lr = Math.max(1, Math.round(rT * 0.25));
    K.cyl(cx, cz, lr, dTop - 1, dTop + 3, null, { wallFn: (x, y, z) => ((x + z) % 2 ? K.m(glassM) : K.m(frameM)) });
    top = ornFlare(K, cx, cz, lr, dTop + 3, { h: lr * 3 + 4, band: false });
  } else if (cap === 'dome') top = domeRoof(K.ctx, cx, cz, rT, yT + 1, K.m('roof'), o.glassDome ? [1, Math.max(1, rT - 2), K.m(glassM)] : null);
  else if (cap === 'spire' || cap === 'cone') {
    const hS = Math.round(rT * (cap === 'spire' ? 3.2 : 1.6));
    K.taper(cx, cz, rT + 0.5, 0, yT + 1, yT + hS, K.r('roof'));
    K.set(cx, yT + hS + 1, cz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }));
    top = yT + hS + 1;
  } else if (cap === 'antenna') {
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) { const d = dist(dx, dz); if (d <= rT + 0.45 && d > rT - 0.55) K.set(cx + dx, yT + 1, cz + dz, K.b(baseName(P.rail))); }
    const hA = Math.round(8 + rT * 2.2);
    K.box(cx, yT + 1, cz, cx, yT + hA, cz, K.b('iron_bars'));
    for (let y = yT + 4; y < yT + hA; y += 4) K.set(cx, y, cz, K.b('end_rod'));
    K.set(cx, yT + hA + 1, cz, S('end_rod', { facing: 'up' }));
    top = yT + hA + 1;
  } else if (cap === 'garden') {
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
      const d = dist(dx, dz);
      if (d > rT + 0.45) continue;
      if (d > rT - 0.55) K.set(cx + dx, yT + 1, cz + dz, K.b(baseName(P.rail)));
      else if (d > 1.5 && K.rng.chance(0.2)) K.set(cx + dx, yT + 1, cz + dz, K.rng.pick(P.flowers || ['poppy']));
    }
    if (rT >= 4) treeAt(K.ctx, cx + Math.round(rT / 2), yT + 1, cz, K.rng.pick(P.trees || ['oak']));
    top = yT + 8;
  } else if (cap === 'crown') {
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
      const d = dist(dx, dz);
      if (d > rT + 0.45 || d <= rT - 0.55) continue;
      const ang = Math.atan2(dz, dx), spike = Math.round(3 + 3 * Math.abs(Math.sin(ang * 3)));
      K.box(cx + dx, yT + 1, cz + dz, cx + dx, yT + spike, cz + dz, K.m('trim'));
    }
    top = yT + 6;
  } else if (cap === 'deck') {
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) { const d = dist(dx, dz); if (d <= rT + 0.45 && d > rT - 0.55) K.set(cx + dx, yT + 1, cz + dz, K.b(baseName(P.rail))); }
    top = yT + 1;
  }
  const box = [cx - E, y0, cz - E, cx + E, top, cz + E];
  K.lit(cx - E - 3, cz - E - 3, cx + E + 3, cz + E + 3);
  return { cx, cz, y0, top, yT, levels, notes, box, r0, r1, shape };
}
function towerDistrict(K, t, title, kind, extra) {
  return K.district({ key: 'tower', title, kind: kind || (t.levels.length + ' floors'), box: t.box, cut: t.y0 + 5,
    items: (extra || []).concat(t.notes.map(n => (n.floor ? 'Floor ' + (n.floor + 1) : 'Ground floor') + ' - ' + n.name + ': ' + n.note)),
    levels: t.levels.slice(0, -1).filter((y, i) => i < 10).map((y, i) => ({ label: i ? 'Floor ' + (i + 1) : 'Ground', y, cut: y + 4 })) });
}

/* ---------- decks, walkways, bridges ---------- */
// a round or square deck with a railing; o.under: taper beneath it (floating look) of that depth; o.light
function archDeck(K, cx, y, cz, r, o) {
  o = o || {};
  const sq = o.square, P = K.P;
  const inside = (dx, dz) => sq ? Math.max(Math.abs(dx), Math.abs(dz)) <= r : Math.hypot(dx, dz) <= r + 0.45;
  const edge = (dx, dz) => sq ? Math.max(Math.abs(dx), Math.abs(dz)) === r : Math.hypot(dx, dz) > r - 0.55;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (!inside(dx, dz)) continue;
    K.set(cx + dx, y, cz + dz, edge(dx, dz) ? K.m(o.edge || 'trim') : K.m(o.floor || 'floor2'));
    if (edge(dx, dz) && o.rail !== false) K.setIfAir(cx + dx, y + 1, cz + dz, K.b(baseName(P.rail)));
  }
  if (o.under) K.taper(cx, cz, r - 1, 1, y - 1, y - o.under, K.r(o.underMat || 'found'), { ease: t => Math.sqrt(t) });
  for (let a = 0; a < 6; a++) {
    const ang = a / 6 * Math.PI * 2, rr = Math.max(1, r - 2);
    K.set(cx + Math.round(Math.cos(ang) * rr), y, cz + Math.round(Math.sin(ang) * rr), K.b(baseName(P.light)));
  }
  K.lit(cx - r - 2, cz - r - 2, cx + r + 2, cz + r + 2);
}
// walkway from (x0,z0,y0) to (x1,z1,y1), width 2*hw+1. kind 'deck' | 'rope' | 'tube' | 'covered'; sag sinks the middle
function archWalk(K, x0, z0, y0, x1, z1, y1, hw, kind, o) {
  o = o || {};
  const P = K.P, len = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0)));
  const ux = (x1 - x0) / len, uz = (z1 - z0) / len, px = -uz, pz = ux;
  const sag = o.sag || 0;
  let lastH = null;
  const deckM = kind === 'rope' ? K.b((P.wood || 'spruce') + '_planks') : K.m(o.floor || 'floor2');
  for (let i = 0; i <= len; i++) {
    const t = i / len, cx = x0 + ux * i, cz = z0 + uz * i;
    const hh = Math.round(y0 + (y1 - y0) * t - sag * Math.sin(Math.PI * t));
    for (let s = -hw - 1; s <= hw + 1; s++) {
      const x = Math.round(cx + px * s), z = Math.round(cz + pz * s), side = Math.abs(s) === hw + 1;
      if (!side) { K.set(x, hh, z, deckM); for (let k = 1; k <= (kind === 'tube' || kind === 'covered' ? 3 : 2); k++) K.set(x, hh + k, z, 'air'); }
      if (kind === 'tube') {
        if (side) { K.set(x, hh, z, K.m('frame')); for (let k = 1; k <= 3; k++) K.set(x, hh + k, z, K.m(o.glass || 'glassBlock')); }
        K.set(x, hh + 4, z, side || i % 6 === 0 ? K.m('frame') : K.m(o.glass || 'glassBlock'));
        if (!side) K.set(x, hh - 1, z, K.m('frame'));
      } else if (kind === 'covered') {
        if (side) { K.set(x, hh, z, K.m('trim')); K.set(x, hh + 1, z, K.b(baseName(P.fence))); if (i % 4 === 0) { K.set(x, hh + 2, z, K.b(baseName(P.fence))); K.set(x, hh + 3, z, K.b(baseName(P.fence))); } }
        K.set(x, hh + 4, z, K.m('roof'));
      } else if (side) {
        K.set(x, hh, z, kind === 'rope' ? K.b((P.wood || 'spruce') + '_planks') : K.m('trim'));
        K.set(x, hh + 1, z, K.b(kind === 'rope' ? (P.wood || 'spruce') + '_fence' : baseName(P.rail)));
      }
    }
    if (i % 8 === 4 && kind !== 'tube') { const x = Math.round(cx + px * (hw + 1)), z = Math.round(cz + pz * (hw + 1)); K.set(x, hh + 2, z, lanternSt(P.lantern, false)); }
    if (i % 7 === 3 && kind === 'tube') K.set(Math.round(cx), hh + 4, Math.round(cz), K.b(baseName(P.light)));
    // a step where the height jumps
    if (lastH !== null && hh > lastH + 1) K.set(Math.round(cx - ux), lastH + 1, Math.round(cz - uz), deckM);
    lastH = hh;
  }
  K.lit(Math.min(x0, x1) - hw - 2, Math.min(z0, z1) - hw - 2, Math.max(x0, x1) + hw + 2, Math.max(z0, z1) + hw + 2);
}

/* ---------- the storage hall, shared with the classic generator ----------
 * key: the classic style its trim follows; the hall is the module from megabase.js (sorter room, chest walls, mezzanine, smelters) */
function archHall(K, cx, cz, y, o) {
  o = o || {};
  const Z = K.A.Z;
  const st = { key: o.key || 'modern', roofs: { hall: 'flat' }, bay: o.bay || 5, tower: o.tower || 'square', buttress: false, overgrowth: 0, names: {} };
  const L = { style: st, setting: 'hills', F: K.A.F };
  const bx0 = Math.round(cx - Z.hallW / 2), bz0 = Math.round(cz - Z.hallL / 2);
  const M = { bx0, bx1: bx0 + Z.hallW - 1, bz0, bz1: bz0 + Z.hallL - 1, y, P: o.P || K.P, window: o.window || 'band', title: o.title || 'Storage Hall' };
  const R = 4;
  M.box = [M.bx0 - R - 3, y - 9, M.bz0 - 2, M.bx1 + R + 3, y + 34, M.bz1 + 2];
  K.clear(M.box[0], y - 9, M.box[2], M.box[3], y + 30, M.box[5]);
  K.ctx.T = roomTheme(M.P, st.key); K.ctx.curP = M.P;
  buildHall(K.ctx, L, M);
  M.door = [Math.round((M.bx0 + M.bx1) / 2), M.bz1 + 1];
  K.guard.push([M.box[0], y - 9, M.box[2], M.box[3], M.top + 1, M.bz1 + 1]);
  K.lit(M.box[0] - 2, M.box[2] - 2, M.box[3] + 2, M.box[5] + 2);
  const H = M.H;
  K.hall = M;
  K.district({
    key: 'hall', title: M.title, kind: 'Storage hall', box: [M.bx0, y - 8, M.bz0, M.bx1, M.top, M.bz1], cut: y + 7,
    items: [
      fmtInt(K.ctx.storageChests || 0) + ' chests in labelled double-chest walls and shelf islands',
      'Sorter-ready: every chest wall has a service corridor behind it for hoppers',
      'Mezzanine galleries with more chest walls, reached by the corner stair turrets',
      K.A.F.smelter ? 'Auto smelters: ' + (H.furnaces || 0) + ' hopper-fed furnaces either side of the back door' : null,
      'Entrance: drop-off chests that feed the sorter room, an ender chest and a shulker unloading row',
      'Sorter room underneath (8 blocks deep) for your item sorter',
    ].filter(Boolean),
    levels: [{ label: 'Sorter room', y: y - 8, cut: y - 2 }, { label: 'Hall floor', y, cut: y + 7 }, { label: 'Mezzanine', y: y + 8, cut: y + 15 }],
  });
  return M;
}
// unguard the hall's front so an entrance can be laid
function hallApron(K, M, len, w, y, mat) {
  const [dx, dz] = M.door;
  for (let z = dz; z <= dz + len; z++) for (let x = dx - w; x <= dx + w; x++) { K.set(x, y, z, mat || K.m('plaza')); for (let k = 1; k <= 4; k++) K.set(x, y + k, z, 'air'); }
  for (let z = dz + 2; z <= dz + len; z += 5) for (const x of [dx - w - 1, dx + w + 1]) lampPost(K.ctx, K.P, K.lamp, x, y + 1, z);
}

/* ---------- ground ---------- */
// kind: 'plains' | 'mountain' | 'ocean' | 'none' | 'solid'; returns { top (Int16Array), sea, kind }
function archGround(K, kind, o) {
  const g = K.g, gx = g.sx, gz = g.sz, top = new Int16Array(gx * gz).fill(-1);
  if (kind === 'none') return { top, sea: -1, kind, gx };
  const n1 = makeNoise2(K.A.seed * 3 + 11), n2 = makeNoise2(K.A.seed * 7 + 5);
  const base = o.base, amp = o.amp === undefined ? 4 : o.amp, sea = o.sea === undefined ? -1 : o.sea;
  for (let z = 0; z < gz; z++) for (let x = 0; x < gx; x++) {
    let h = base + amp * fbm(n1, x / 48, z / 48, 3);
    if (kind === 'mountain') {
      const zf = o.face, t = clamp((zf - z) / (o.ramp || 30), 0, 1);
      h += t * o.height * (0.85 + 0.15 * fbm(n2, x / 20, z / 20, 2)) + (t > 0 && t < 1 ? 3 * fbm(n2, x / 6, z / 6, 2) : 0);
    }
    if (kind === 'ocean') h = sea - o.depth + 4 * fbm(n2, x / 30, z / 30, 3) + (o.shelf ? Math.max(0, o.shelf(x, z)) : 0);
    top[z * gx + x] = Math.max(1, Math.round(h));
  }
  const surf = o.surface || 'grass_block', sub = o.sub || 'dirt', rock = o.rock || [['stone', 80], ['andesite', 10], ['tuff', 6], ['gravel', 4]];
  for (let z = 0; z < gz; z++) for (let x = 0; x < gx; x++) {
    const t = top[z * gx + x];
    for (let y = 0; y <= Math.min(t, g.sy - 1); y++) {
      let st;
      if (y === 0) st = 'bedrock';
      else if (y === t) st = kind === 'ocean' ? (t < sea - 6 ? mixPick(K.rng, [['sand', 50], ['gravel', 30], ['clay', 20]]) : 'sand') : (kind === 'mountain' && t > o.snowline ? 'snow_block' : y < sea + 2 && sea > 0 ? 'sand' : mixPick(K.rng, typeof surf === 'string' ? [[surf, 1]] : surf));
      else if (y > t - 4) st = kind === 'ocean' ? 'sand' : mixPick(K.rng, typeof sub === 'string' ? [[sub, 1]] : sub);
      else st = y < 10 ? 'deepslate' : mixPick(K.rng, rock);
      g.set(x, y, z, blk(st));
    }
    if (sea > 0) for (let y = t + 1; y <= sea; y++) g.set(x, y, z, 'water');
  }
  K.natural = g.data.slice();
  return { top, sea, kind, gx };
}
// trees, grass and flowers on open ground away from the build
function archNature(K, G, dens, kinds, o) {
  o = o || {};
  const g = K.g, gx = g.sx, gz = g.sz, r = K.rng, P = K.P;
  const before = g.data.slice();
  for (let z = 3; z < gz - 3; z++) for (let x = 3; x < gx - 3; x++) {
    if (K.ctx.lit[z * gx + x]) continue;
    let y = G.top[z * gx + x];
    if (y < 1 || y >= g.sy - 14) continue;
    const s = stName(g.get(x, y, z));
    if (!/grass_block|podzol|moss_block|mycelium|sand|snow_block|end_stone/.test(s) || !g.isAir(x, y + 1, z)) continue;
    const roll = r.next();
    if (roll < dens && /grass|podzol|moss/.test(s)) treeAt(K.ctx, x, y + 1, z, r.pick(kinds));
    else if (roll < dens + (o.flowers === undefined ? 0.02 : o.flowers) && /grass|moss/.test(s)) g.set(x, y + 1, z, r.pick(P.flowers || ['poppy']));
    else if (roll < dens + 0.05 && /grass|podzol/.test(s)) g.set(x, y + 1, z, 'fern');
  }
  if (K.natural) for (let i = 0; i < g.data.length; i++) if (g.data[i] !== before[i] && K.natural[i] === before[i]) K.natural[i] = g.data[i];
}
const groundAt = (G, x, z) => { const t = G.top[z * G.gx + x]; return t === undefined ? -1 : t; };

/* ---------- names ---------- */
function archName(rng, a, b) { return rng.pick(a) + ' ' + rng.pick(b); }

/* ---------- small pieces ---------- */
function flatten(K, G, x0, z0, x1, z1, y, mat, fill) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!K.g.inb(x, 0, z)) continue;
    const t = G.top[z * K.g.sx + x];
    for (let yy = y + 1; yy <= Math.max(t, y + 1) + 2; yy++) K.set(x, yy, z, 'air');
    for (let yy = Math.min(t, y - 1); yy < y; yy++) K.set(x, yy, z, fill || K.m('found'));
    K.set(x, y, z, mat || K.m('plaza'));
  }
}
function cropPatch(K, x0, z0, x1, z1, y) {
  const crops = [S('wheat', { age: 7 }), S('carrots', { age: 7 }), S('potatoes', { age: 7 }), S('beetroots', { age: 3 })];
  let n = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const edge = x === x0 || x === x1 || z === z0 || z === z1;
    if (edge) { K.set(x, y, z, K.m('trim')); continue; }
    if ((x - x0) % 5 === 0) { K.set(x, y, z, 'water'); continue; }
    K.set(x, y, z, S('farmland', { moisture: 7 }));
    K.set(x, y + 1, z, crops[Math.floor((z - z0) / 4) % 4]); n++;
  }
  return n;
}
function gear(K, cx, cy, cz, R, axis, m) {
  for (let a = -R - 2; a <= R + 2; a++) for (let b = -R - 2; b <= R + 2; b++) {
    const d = Math.hypot(a, b), ang = Math.atan2(b, a);
    const tooth = Math.cos(ang * Math.max(6, Math.round(R * 1.4))) > 0.3;
    const on = (d <= R + 0.45 && d > R - 1.3) || (tooth && d > R + 0.45 && d <= R + 1.6) || d <= 1.2 || (Math.abs(a) < 0.6 || Math.abs(b) < 0.6) && d < R;
    if (!on) continue;
    const [x, y, z] = axis === 'x' ? [cx, cy + a, cz + b] : [cx + a, cy + b, cz];
    K.set(x, y, z, m);
  }
}

/* =====================================================================================================
 * The archetypes. Each: name, short, blurb, swatch, family (for the history: "don't repeat the family"),
 * build(K, A) where A = { size, s, site, Z, F, seed, rng } and K is a kit on the grid. build returns
 * { name, groundY, ground (G) } and fills K.districts / K.notes.
 * ===================================================================================================== */
/* ---------- 1. floating islands ---------- */
function islandMass(K, cx, cz, rx, rz, yTop, depth, o) {
  o = o || {};
  const n = makeNoise2(K.A.seed + cx * 31 + cz * 17), r = K.rng;
  const cols = [];
  for (let z = cz - rz - 3; z <= cz + rz + 3; z++) for (let x = cx - rx - 3; x <= cx + rx + 3; x++) {
    const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 + 0.22 * fbm(n, x / 9, z / 9, 2);
    if (q > 1) continue;
    const t = Math.sqrt(Math.max(0, 1 - q));
    const bot = Math.round(yTop - 2 - depth * Math.pow(t, 0.7) - 3 * Math.abs(fbm(n, x / 5 + 9, z / 5, 2)));
    const top = yTop + (o.flat ? 0 : Math.round(1.5 * t * (1 + fbm(n, x / 14 + 3, z / 14, 2))));
    for (let y = bot; y <= top; y++) {
      if (K.A.size !== 'massive' && q < 0.7 && y > bot + 2 && y < top - 3) continue;
      let st;
      if (y === top) st = o.surface || 'grass_block';
      else if (y > top - 3) st = 'dirt';
      else st = mixPick(r, [['stone', 55], ['andesite', 14], ['tuff', 10], ['cobblestone', 6], ['coal_ore', 3], ['iron_ore', 3], ['gravel', 5], ['calcite', 4]]);
      K.set(x, y, z, blk(st));
    }
    cols.push([x, z, bot, top]);
    // hanging things under the rim
    if (q > 0.55 && r.chance(0.09)) { const len = r.int(2, 7); for (let k = 1; k <= len; k++) K.setIfAir(x, bot - k, z, k === len ? S('pointed_dripstone', { thickness: 'tip', vertical_direction: 'down', waterlogged: 'false' }) : r.chance(0.5) ? 'hanging_roots' : S('vine', { north: 'true' })); }
  }
  return cols;
}
function waterfall(K, x, yTop, z, len) { for (let y = yTop; y > yTop - len; y--) K.set(x, y, z, 'water'); }

const ARCHETYPES = {
  skyislands: {
    name: 'Floating archipelago', short: 'Sky islands', family: 'sky', swatch: ['#7cc0e8', '#6aa84f', '#e8ebe8'],
    palettes: [
      { base: 'organic', P: { wall: [['stone_bricks', 60], ['mossy_stone_bricks', 25], ['andesite', 15]], roof: 'dark_oak_planks', frame: 'stripped_spruce_log', light: 'shroomlight', glassBlock: 'light_blue_stained_glass', glass: 'light_blue_stained_glass_pane' } },
      { base: 'modern', P: { wall: [['calcite', 60], ['smooth_quartz', 40]], roof: 'cyan_terracotta', frame: 'polished_andesite', light: 'sea_lantern', glassBlock: 'white_stained_glass', glass: 'white_stained_glass_pane' } },
      { base: 'fantasy', P: { wall: [['purpur_block', 50], ['end_stone_bricks', 50]], roof: 'purpur_block', frame: 'purpur_pillar', light: 'end_rod', glassBlock: 'magenta_stained_glass', glass: 'magenta_stained_glass_pane', trim: 'end_stone_bricks', trimStairs: 'end_stone_brick_stairs', trimSlab: 'end_stone_brick_slab', floor2: 'end_stone_bricks', rail: 'end_stone_brick_wall' } },
    ],
    colossal: { site: 700, k: 20 },
    sy: s => Math.round(200 + 40 * s),
    names: [['Cloudreach', 'Skyhaven', 'Aerie', 'Driftholm', 'Windfall', 'Zephyr'], ['Archipelago', 'Isles', 'Reach', 'Heights']],
    blurb: 'A sky citadel on the main island with the storage hall inside its walls, tiers of towers and flared spires above, ringed by floating islands of towers, farms and gardens, linked by sagging rope bridges and waterfalls into the void.',
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1;
      const yMain = Math.round(g.sy * 0.42);
      const rx = Math.ceil(Z.hallW / 2) + 20 + r.int(0, 6), rz = Math.ceil(Z.hallL / 2) + 18 + r.int(0, 6);
      islandMass(K, c, c, rx, rz, yMain, Math.round(22 + 26 * s), { flat: true });
      const hall = archHall(K, c, c - 3, yMain + 1, { key: K.A.roomKey, tower: 'round', title: archName(r, ['Cloudhold', 'Skyvault', 'Windspire', 'Aerie'], ['Stores', 'Storage Hall', 'Treasury']) });
      ornCitadel(K, hall, { title: archName(r, ['Cloudspire', 'Skycrown', 'Zenith', 'Aether', 'Halcyon'], ['Citadel', 'Palace', 'Keep']), shape: r.pick(['round', 'round', 'oct']) });
      // satellites
      const kinds = ['observatory', 'farm', 'mage', 'habitat', 'garden', 'habitat', 'shrine', 'farm', 'mage', 'observatory', 'garden'];
      for (let i = kinds.length - 1; i > 0; i--) { const j = r.int(0, i); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
      const nSat = Math.round((3 + 5 * s + r.int(0, 2)) * A.m);
      const isl = [{ x: c, z: c, rx, rz, y: yMain, main: true }];
      for (let i = 0, tries = 0; i < nSat && tries < 400 * A.tm; tries++) {
        const ang = r.next() * Math.PI * 2, dist = (Math.max(rx, rz) + 18 + r.next() * (g.sx * 0.42 - Math.max(rx, rz) - 18));
        const ir = Math.round(9 + r.next() * 8 * s + 4), x = Math.round(c + Math.cos(ang) * dist), z = Math.round(c + Math.sin(ang) * dist);
        if (x - ir < 6 || z - ir < 6 || x + ir > g.sx - 7 || z + ir > g.sz - 7) continue;
        if (isl.some(o => Math.hypot(o.x - x, o.z - z) < Math.max(o.rx, o.rz) + ir + 10)) continue;
        const y = yMain + r.int(-14, 22);
        islandMass(K, x, z, ir, Math.round(ir * (0.8 + r.next() * 0.4)), y, Math.round(ir * 1.6 + 6));
        isl.push({ x, z, rx: ir, rz: ir, y, kind: kinds[i % kinds.length] });
        i++;
      }
      // floating rocks with no buildings
      for (let i = 0; i < 4 + Math.round(6 * s); i++) {
        const x = r.int(10, g.sx - 10), z = r.int(10, g.sz - 10), rr = r.int(3, 6);
        if (isl.some(o => Math.hypot(o.x - x, o.z - z) < Math.max(o.rx, o.rz) + rr + 6)) continue;
        islandMass(K, x, z, rr, rr, yMain + r.int(-30, 30), rr * 2);
      }
      // what stands on each satellite
      for (const I of isl) {
        if (I.main) continue;
        const y = I.y + 1, rr = I.rx;
        if (I.kind === 'observatory') {
          const t = archTower(K, I.x, I.z, { y0: y, h: 20 + 18 * s, r: Math.min(rr - 2, 7), shape: 'round', windows: 'slit', cap: 'dome', glassDome: true, balc: 2 });
          towerDistrict(K, t, 'Star Observatory', null, ['A glass dome on top for watching the sky']);
        } else if (I.kind === 'mage') {
          const t = archTower(K, I.x, I.z, { y0: y, h: 26 + 26 * s, r: Math.min(rr - 2, 6), r1: Math.min(rr - 2, 6) - 1, shape: 'oct', windows: 'slit', cap: 'spire', balc: 3 });
          towerDistrict(K, t, 'Wizard Spire', null, ['A tall octagonal spire']);
        } else if (I.kind === 'habitat') {
          const n2 = rr >= 12 ? 2 : 1;
          for (let k = 0; k < n2; k++) {
            const ox = n2 === 2 ? (k ? 5 : -5) : 0;
            const t = archTower(K, I.x + ox, I.z + (k ? 3 : -2), { y0: y, h: 14 + 10 * s + k * 6, r: Math.min(rr - 3, 6), shape: 'square', windows: 'grid', cap: 'cone', balc: 2 });
            towerDistrict(K, t, k ? 'Island Lodge' : 'Island House');
          }
        } else if (I.kind === 'farm') {
          const a = Math.min(rr - 3, 10);
          const n = cropPatch(K, I.x - a, I.z - a, I.x + a, I.z + a, I.y);
          K.district({ key: 'plot', title: 'Floating Farm', kind: 'Farm', box: [I.x - a, I.y - 2, I.z - a, I.x + a, I.y + 6, I.z + a], items: [n + ' crops with water channels'] });
          K.lit(I.x - a, I.z - a, I.x + a, I.z + a);
        } else if (I.kind === 'garden') {
          for (let k = 0; k < 3; k++) treeAt(K.ctx, I.x + r.int(-rr + 4, rr - 4), I.y + 2, I.z + r.int(-rr + 4, rr - 4), r.pick(['azalea', 'birch', 'oak']));
          archDeck(K, I.x, I.y + 2, I.z, 4, { square: false });
          K.district({ key: 'plot', title: 'Hanging Garden', kind: 'Garden', box: [I.x - rr, I.y - 2, I.z - rr, I.x + rr, I.y + 10, I.z + rr], items: ['Trees, a gazebo deck and lanterns'] });
        } else {
          // shrine: a nether portal on a plinth
          archDeck(K, I.x, I.y + 1, I.z, 5, { square: true });
          K.box(I.x - 2, I.y + 2, I.z, I.x + 2, I.y + 6, I.z, 'obsidian'); K.box(I.x - 1, I.y + 3, I.z, I.x + 1, I.y + 5, I.z, 'air');
          K.district({ key: 'plot', title: 'Portal Shrine', kind: 'Shrine', box: [I.x - 5, I.y, I.z - 5, I.x + 5, I.y + 7, I.z + 5], items: ['An obsidian nether portal frame on a deck'] });
        }
        K.lit(I.x - rr, I.z - rr, I.x + rr, I.z + rr);
        // a waterfall off some islands
        if (r.chance(0.35)) waterfall(K, I.x + rr - 1, I.y, I.z, 30);
      }
      // bridges: each satellite to its nearest neighbour nearer the centre
      const sorted = isl.slice(1).sort((a, b) => Math.hypot(a.x - c, a.z - c) - Math.hypot(b.x - c, b.z - c));
      const linked = [isl[0]];
      for (const I of sorted) {
        let best = linked[0], bd = 1e9;
        for (const J of linked) { const d = Math.hypot(J.x - I.x, J.z - I.z) - J.rx - I.rx; if (d < bd) { bd = d; best = J; } }
        const ang = Math.atan2(I.z - best.z, I.x - best.x);
        const ax = Math.round(best.x + Math.cos(ang) * (best.rx - 2)), az = Math.round(best.z + Math.sin(ang) * (best.rz - 2));
        const bx = Math.round(I.x - Math.cos(ang) * (I.rx - 2)), bz = Math.round(I.z - Math.sin(ang) * (I.rz - 2));
        archWalk(K, ax, az, best.y + 1, bx, bz, I.y + 1, 1, 'rope', { sag: Math.min(6, Math.round(Math.hypot(bx - ax, bz - az) / 9)) });
        linked.push(I);
      }
      K.lit(c - rx, c - rz, c + rx, c + rz);
      waterfall(K, c - rx + 2, yMain, c + 5, 40);
      K.note('Paste it high in the sky: the islands float, linked by rope bridges. ' + (isl.length - 1) + ' islands around the main one.');
      return { groundY: yMain + 1, sky: true };
    },
  },

  /* ---------- 2. arcology ---------- */
  arcology: {
    name: 'Futuristic arcology', short: 'Arcology', family: 'future', swatch: ['#e8ebe8', '#5ab0d8', '#3a3d42'],
    palettes: [
      { base: 'modern', P: {} },
      { base: 'modern', P: { wall: 'black_concrete', frame: 'polished_blackstone', glassBlock: 'cyan_stained_glass', glass: 'cyan_stained_glass_pane', glassAlt: 'light_blue_stained_glass', light: 'sea_lantern', floor2: 'polished_blackstone', trim: 'smooth_quartz' } },
      { base: 'modern', P: { wall: [['white_concrete', 60], ['light_gray_concrete', 40]], frame: 'waxed_cut_copper', glassBlock: 'light_blue_stained_glass', glass: 'light_blue_stained_glass_pane', glassAlt: 'glass', trim: 'waxed_cut_copper', trimStairs: 'waxed_cut_copper_stairs', trimSlab: 'waxed_cut_copper_slab', light: 'sea_lantern' } },
    ],
    colossal: { kc: 14 },
    sy: s => Math.round(92 + 126 * s),
    names: [['Nexus', 'Helix', 'Zenith', 'Aurora', 'Vanta', 'Meridian', 'Solaris', 'Lumen'], ['Arcology', 'Spires', 'Towers', 'District']],
    blurb: 'A dressed glass-and-concrete podium holding the storage hall, with a cluster of towers, halo rings round the main spire, sky bridges, a landing pad, and a fountain and sculptures on the front plaza.',
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z;
      const G = archGround(K, 'plains', { base: 22, amp: 3, surface: 'grass_block' });
      const y = 24, c = g.sx >> 1;
      // podium around the hall
      const pw = Math.round(Z.hallW / 2 + 14 + 6 * s), pl = Math.round(Z.hallL / 2 + 10 + 4 * s);
      const px0 = c - pw, px1 = c + pw, pz0 = c - pl - 10, pz1 = c + pl - 10;
      flatten(K, G, px0 - 12, pz0 - 12, px1 + 12, pz1 + 22, y, K.r('plaza'));
      const hall = archHall(K, c, Math.round((pz0 + pz1) / 2), y, { key: 'modern', title: archName(r, ['Nexus', 'Helix', 'Zenith', 'Aurora', 'Vanta', 'Meridian'], ['Archive', 'Storage Core', 'Vault']) });
      const pH = 24;
      for (let yy = y; yy <= y + pH; yy++) for (let z = pz0; z <= pz1; z++) for (let x = px0; x <= px1; x++) {
        const edge = x === px0 || x === px1 || z === pz0 || z === pz1;
        if (yy === y + pH) { K.set(x, yy, z, edge ? K.m('trim') : K.m('plaza')); continue; }
        if (yy === y + 12 && !edge) { K.set(x, yy, z, K.m('floor')); continue; }
        if (!edge) { if (yy > y) K.set(x, yy, z, 'air'); continue; }
        const along = (x + z) % 5, band = (yy - y) % 12;
        K.set(x, yy, z, band === 0 || along === 0 ? K.m('frame') : band >= 2 && band <= 8 ? K.m('glassBlock') : K.m('wall'));
      }
      // podium entrances and inner rooms between the hall and the podium wall
      for (const yy of [y, y + 12]) {
        furnish(K, px0 + 2, pz0 + 2, hall.box[0] - 2, pz0 + 2 + Math.min(18, (pz1 - pz0) >> 1), yy, 11, 'east');
        furnish(K, hall.box[3] + 2, pz0 + 2, px1 - 2, pz0 + 2 + Math.min(18, (pz1 - pz0) >> 1), yy, 11, 'west');
      }
      K.clear(hall.door[0] - 3, y + 1, pz1, hall.door[0] + 3, y + 6, pz1);
      hallApron(K, hall, pz1 - hall.door[1] + 18, 3, y, K.m('plaza'));
      // dressed pilasters and cornices round the podium
      ornDressBox(K, px0, pz0, px1, pz1, y, y + pH, { step: 5, band: 12 });
      // stairs up to the podium roof at the front corners
      for (const x of [px0 + 3, px1 - 3]) { K.clear(x - 1, y + 1, pz1 + 1, x + 1, y + 5, pz1 + 1); for (let k = 0; k < pH; k++) { K.set(x, y + 1 + k, pz1 + 1 + k, stairsSt(baseName(K.P.trimStairs), 'north')); K.set(x, y + k, pz1 + 1 + k, K.m('frame')); } }
      // a fountain and sculpted pillars on the front plaza
      ornFountain(K, c, y, pz1 + 13, 5);
      for (const sg of [-1, 1]) {
        const gx = Math.round(c + sg * pw * 0.45), gz = pz1 + 12;
        const gl = ornGlyph(K, gx, y, gz, { H: Math.round(28 + 18 * s), w: 1, frame: 'frame', inlay: 'glassBlock', dir: 0 });
        K.lit(gx - 14, gz - 8, gx + 14, gz + 8);
        if (sg < 0) K.district({ key: 'plot', title: 'Plaza Sculptures', kind: 'Sculpture', box: [gx - 12, y, gz - 6, gx + 12, gl.top, gz + 6], items: ['A pair of sculpted pillars with lit pods and a fountain on the front plaza'] });
      }
      // the towers on the podium roof
      const yR = y + pH;
      const nT = clamp(Math.round((1 + 2.6 * s + r.next() * 1.6) * A.m), 1, 7);
      const layout = r.pick(['cluster', 'line', 'arc']);
      const towers = [];
      const shapes = ['round', 'square', 'oct', 'round', 'oct'];
      for (let i = 0; i < nT; i++) {
        const main = i === 0;
        let tx, tz;
        if (layout === 'line') { tx = Math.round(px0 + 10 + (px1 - px0 - 20) * (nT === 1 ? 0.5 : i / (nT - 1))); tz = Math.round((pz0 + pz1) / 2 + r.int(-6, 6)); }
        else if (layout === 'arc') { const a = Math.PI * (0.15 + 0.7 * (nT === 1 ? 0.5 : i / (nT - 1))); tx = Math.round(c - Math.cos(a) * pw * 0.7); tz = Math.round(pz0 + 8 + Math.sin(a) * pl * 0.6); }
        else { const a = r.next() * Math.PI * 2, d = main ? 0 : pw * 0.55 + r.next() * 6; tx = Math.round(c + Math.cos(a) * d); tz = Math.round((pz0 + pz1) / 2 + Math.sin(a) * d * 0.8); }
        tx = clamp(tx, px0 + 8, px1 - 8); tz = clamp(tz, pz0 + 8, pz1 - 8);
        const rr = Math.round((main ? 10 : 7) + r.next() * 3 * s), hh = Math.round((main ? 90 : 40 + r.next() * 50) * s + 20);
        if (yR + hh + 28 >= g.sy) continue;
        if (towers.some(t => Math.hypot(t.cx - tx, t.cz - tz) < t.r0 + rr + 6)) continue;
        const shape = main ? r.pick(shapes) : shapes[(i + r.int(0, 4)) % shapes.length];
        const taper = r.chance(0.5) ? Math.max(5, rr - r.int(2, 4)) : rr;
        const t = archTower(K, tx, tz, { y0: yR, h: hh, r: rr, r1: taper, shape, windows: r.pick(['band', 'full', 'band']), glass: r.chance(0.5) ? 'glassBlock' : 'glassAlt', frame: 'frame', wall: 'wall', cap: main ? r.pick(['antenna', 'spire', 'garden']) : r.pick(['garden', 'deck', 'dome', 'antenna']), balc: r.pick([3, 4, 5]), fh: 6, doors: ['south', 'north', 'east', 'west'] });
        t.r0 = rr; towers.push(t);
        towerDistrict(K, t, main ? archName(r, ['Apex', 'Zenith', 'Helix', 'Prism', 'Halcyon'], ['Tower', 'Spire']) : archName(r, ['North', 'East', 'West', 'Garden', 'Lumen', 'Vista', 'Echo'], ['Tower', 'Residences', 'Labs', 'Spire']));
        // a ring deck high on the main tower and a landing pad
        if (main) {
          const yd = t.levels[Math.floor(t.levels.length * 0.6)] || yR + 30;
          for (let dz = -rr - 7; dz <= rr + 7; dz++) for (let dx = -rr - 7; dx <= rr + 7; dx++) { const d = Math.hypot(dx, dz); if (d > rr + 1.5 && d <= rr + 6.45) { K.set(tx + dx, yd, tz + dz, d > rr + 5.5 ? K.m('trim') : K.m('floor2')); if (d > rr + 5.5) K.setIfAir(tx + dx, yd + 1, tz + dz, K.b(baseName(K.P.rail))); } }
          K.taper(tx, tz, rr + 6, rr + 1, yd - 1, yd - 6, K.r('frame'), { thick: 1 });
          // floating halo rings round the tower, held by spokes
          for (const [f, dR] of [[0.82, 9], [0.45, 12]]) {
            const yh = (t.levels[Math.floor(t.levels.length * f)] || yR + 40) + 3, Rh = rr + dR;
            if (yh >= t.yT - 4) continue;
            K.torus(tx, yh, tz, Rh, 1.2, K.m('trim'), { wallFn: (xx, yy, zz) => (Math.round(Math.atan2(zz - tz, xx - tx) * Rh) % 6 === 0 ? K.b(baseName(K.P.light)) : K.m('trim')) });
            for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; K.tube([tx + Math.cos(a) * (rr - 1), yh - 3, tz + Math.sin(a) * (rr - 1)], [tx + Math.cos(a) * (Rh - 0.5), yh, tz + Math.sin(a) * (Rh - 0.5)], 0.8, K.m('frame')); }
          }
          const ang = r.next() * Math.PI * 2, R2 = rr + 16, lx = Math.round(tx + Math.cos(ang) * R2), lz = Math.round(tz + Math.sin(ang) * R2);
          const yl = t.levels[Math.floor(t.levels.length * 0.35)] || yR + 20;
          archDeck(K, clamp(lx, 12, g.sx - 12), yl, clamp(lz, 12, g.sz - 12), 9, { floor: 'padMark' });
          archWalk(K, tx, tz, yl, clamp(lx, 12, g.sx - 12), clamp(lz, 12, g.sz - 12), yl, 2, 'deck');
          K.district({ key: 'pad', title: 'Landing Pad', kind: 'Pad', box: [lx - 9, yl - 2, lz - 9, lx + 9, yl + 3, lz + 9], items: ['A cantilevered landing pad off the main tower'] });
        }
      }
      // sky bridges between towers at random heights
      for (let i = 1; i < towers.length; i++) {
        const a = towers[0], b = towers[i];
        const yb = Math.min(a.yT, b.yT) - 6 - r.int(0, 3) * 6;
        const yy = yR + Math.max(1, Math.round((yb - yR) / 6)) * 6;
        if (yy <= yR + 6) continue;
        archWalk(K, a.cx, a.cz, yy, b.cx, b.cz, yy, 1, 'tube');
      }
      // grounds: water channels and trees around the podium
      for (let z = pz1 + 6; z <= pz1 + 20; z += 7) for (const x of [px0 - 6, px1 + 6]) treeAt(K.ctx, x, y + 1, z, r.pick(['birch', 'azalea']));
      // outlying towers on the plaza around the podium, bridged to the nearest tower
      const opl = archPlacer(K, 8);
      opl.add(px0 - 14, pz0 - 14, px1 + 14, pz1 + 24);
      const nO = Math.round((A.k - 1) * 4 + r.int(0, 1));
      for (let i = 0; i < nO; i++) {
        const rr = r.int(6, Math.round(7 + 2 * A.kc)), at = opl.find(2 * rr + 5, 2 * rr + 5, 8, 8, g.sx - 8, g.sz - 8, 7);
        if (!at) continue;
        const tx = at[0] + rr + 2, tz = at[1] + rr + 2, hh = 6 * Math.round((30 + r.next() * 60 * s) / 6);
        if (y + hh + 26 >= g.sy) continue;
        flatten(K, G, tx - rr - 3, tz - rr - 3, tx + rr + 3, tz + rr + 3, y, K.r('plaza'));
        const t = archTower(K, tx, tz, { y0: y, h: hh, r: rr, shape: r.pick(shapes), windows: r.pick(['band', 'full']), cap: r.pick(['garden', 'deck', 'dome', 'antenna']), balc: r.pick([3, 4]), fh: 6, doors: ['south', 'north', 'east', 'west'] });
        towerDistrict(K, t, archName(r, ['Outer', 'Park', 'Harbor', 'Riverside', 'Cedar', 'Nova'], ['Tower', 'Residences', 'Offices']));
        const b = towers.reduce((m, q) => !m || Math.hypot(q.cx - tx, q.cz - tz) < Math.hypot(m.cx - tx, m.cz - tz) ? q : m, null);
        if (b) { const lv = t.levels.filter(l => b.levels.includes(l) && l > yR + 5); if (lv.length) archWalk(K, tx, tz, lv[lv.length - 1], b.cx, b.cz, lv[lv.length - 1], 1, 'tube'); }
        towers.push(t); t.r0 = rr;
      }
      K.lit(px0 - 12, pz0 - 12, px1 + 12, pz1 + 22);
      archNature(K, Object.assign(G, { gx: g.sx }), 0.004, ['birch', 'oak', 'azalea']);
      K.note('The podium roof is a public plaza; ' + towers.length + (towers.length === 1 ? ' tower stands' : ' towers stand') + ' on it, linked by glass sky bridges.');
      return { groundY: y, ground: G };
    },
  },
};

/* ---------- more pieces ---------- */
// a doorway 3 wide through a round wall of radius r at height y, toward a direction
function archDoorway(K, cx, cz, r, y, dir) {
  const d = DIRS[dir], px = d[0] === 0 ? 1 : 0, pz = d[2] === 0 ? 1 : 0;
  for (let k = Math.max(0, Math.floor(r) - 1); k <= Math.ceil(r) + 1; k++) for (let w = -1; w <= 1; w++) for (let hh = 1; hh <= 3; hh++)
    K.set(cx + d[0] * k + px * w, y + hh, cz + d[2] * k + pz * w, 'air');
}
// a straight tunnel (carved, floored, lit) between two points at one height
function archTunnel(K, x0, z0, x1, z1, y, hw, h, floor) {
  const len = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0)));
  for (let i = 0; i <= len; i++) {
    const cx = Math.round(x0 + (x1 - x0) * i / len), cz = Math.round(z0 + (z1 - z0) * i / len);
    for (let dz = -hw; dz <= hw; dz++) for (let dx = -hw; dx <= hw; dx++) {
      K.set(cx + dx, y, cz + dz, floor || K.m('floor2'));
      for (let k = 1; k <= h; k++) K.set(cx + dx, y + k, cz + dz, 'air');
    }
    if (i % 6 === 3) K.set(cx, y, cz, K.b(baseName(K.P.light)));
  }
  K.lit(Math.min(x0, x1) - hw - 1, Math.min(z0, z1) - hw - 1, Math.max(x0, x1) + hw + 1, Math.max(z0, z1) + hw + 1);
}
// a box building: frame corners, windowed walls, a furnished room per storey, a ladder between storeys, a parapet
function archHouse(K, x0, z0, x1, z1, y, floors, fh, front, o) {
  o = o || {};
  const yT = y + floors * fh, notes = [];
  const lad = floors > 1 ? [x0 + 1, z0 + 1] : null;
  for (let yy = y; yy <= yT; yy++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1, hy = (yy - y) % fh;
    if (hy === 0 || yy === yT) {
      if (lad && x === lad[0] && z === lad[1] && yy > y && yy < yT) { K.set(x, yy, z, 'air'); continue; }
      K.set(x, yy, z, ex || ez ? K.m(o.frame || 'frame') : K.m(yy === yT ? (o.roofM || 'roof') : 'floor')); continue;
    }
    if (!ex && !ez) { K.set(x, yy, z, 'air'); continue; }
    if (ex && ez) { K.set(x, yy, z, K.m(o.frame || 'frame')); continue; }
    const along = ex ? z - z0 : x - x0;
    const win = hy >= 2 && hy <= fh - 2 && along % 3 !== 0;
    K.set(x, yy, z, win ? K.m(o.glass || 'glassBlock') : K.m(o.wall || 'wall'));
  }
  if (lad) { for (let yy = y + 1; yy < yT; yy++) K.set(lad[0], yy, lad[1], S('ladder', { facing: 'south', waterlogged: 'false' })); reserve(K.ctx, lad[0], y + 1, lad[1], lad[0] + 1, yT - 1, lad[1] + 1); }
  const fd = DIRS[front], mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
  const dx = fd[0] > 0 ? x1 : fd[0] < 0 ? x0 : mx, dz = fd[2] > 0 ? z1 : fd[2] < 0 ? z0 : mz;
  for (let w = -1; w <= 1; w++) for (let h = 1; h <= 3; h++) K.set(dx + (fd[0] === 0 ? w : 0), y + h, dz + (fd[2] === 0 ? w : 0), 'air');
  for (let f = 0; f < floors; f++) {
    const n = furnish(K, x0 + 2, z0 + 2, x1 - 2, z1 - 2, y + f * fh, fh, front);
    if (n) notes.push({ floor: f, name: n.name, note: n.note });
  }
  if (o.parapet !== false) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) K.setIfAir(x, yT + 1, z, K.b(baseName(K.P.rail)));
  K.lit(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  return { notes, box: [x0, y, z0, x1, yT + 1, z1], top: yT + 1, levels: Array.from({ length: floors }, (_, f) => y + f * fh) };
}
function houseDistrict(K, h, title, kind, extra) {
  return K.district({ key: 'wing', title, kind: kind || 'Building', box: h.box, cut: h.box[1] + 5,
    items: (extra || []).concat(h.notes.map(n => (h.levels.length > 1 ? (n.floor ? 'Floor ' + (n.floor + 1) : 'Ground floor') + ' - ' : '') + n.name + ': ' + n.note)),
    levels: h.levels.length > 1 ? h.levels.map((y, i) => ({ label: i ? 'Floor ' + (i + 1) : 'Ground', y, cut: y + 4 })) : undefined });
}
// a stepped pyramid shell (square or round tiers); returns { top, ax, az, tiers }
function archPyramid(K, cx, cz, hx, hz, y0, o) {
  const st = o.step || 6, inset = o.inset || 3, minH = o.min || 5, thick = o.thick || 2, round = o.round;
  let k = 0;
  const inside = (dx, dz, ax, az) => round ? Math.hypot(dx, dz) <= ax + 0.45 : Math.abs(dx) <= ax && Math.abs(dz) <= az;
  const edgeD = (dx, dz, ax, az) => round ? ax + 0.45 - Math.hypot(dx, dz) : Math.min(ax - Math.abs(dx), az - Math.abs(dz));
  while (hx - k * inset >= minH && hz - k * inset >= minH) {
    const ax = hx - k * inset, az = hz - k * inset, ya = y0 + k * st, yb = ya + st - 1;
    const last = hx - (k + 1) * inset < minH || hz - (k + 1) * inset < minH;
    for (let yy = ya; yy <= yb; yy++) for (let dz = -az; dz <= az; dz++) for (let dx = -ax; dx <= ax; dx++) {
      if (!inside(dx, dz, ax, az)) continue;
      const e = edgeD(dx, dz, ax, az);
      const terrace = yy === yb && (last || !inside(dx, dz, ax - inset, az - inset));
      if (e < thick || terrace) K.set(cx + dx, yy, cz + dz, terrace ? (o.terrace ? K.m(o.terrace) : K.m('trim')) : yy === ya && o.band ? K.m(o.band) : K.m('wall'));
    }
    k++;
  }
  return { top: y0 + k * st, ax: hx - (k - 1) * inset, az: hz - (k - 1) * inset, tiers: k };
}
function archObelisk(K, x, y, z, h, cap) {
  K.box(x - 2, y, z - 2, x + 2, y + 1, z + 2, K.m('trim'));
  K.box(x - 1, y + 2, z - 1, x + 1, y + h, z + 1, K.m('frame'));
  K.box(x - 1, y + h + 1, z - 1, x + 1, y + h + 1, z + 1, K.b(cap));
  K.set(x, y + h + 2, z, K.b(cap));
}
function archColumn(K, x, y, z, h) {
  K.set(x, y, z, K.m('trim'));
  K.box(x, y + 1, z, x, y + h, z, K.m('frame'));
  K.set(x, y + h + 1, z, K.m('trim'));
}
// waterfall that hugs whatever surface it runs down, starting in air at (x, y, z) and stepping toward dir until it finds a wall
function archFall(K, x, y, z, yEnd) {
  for (let yy = y; yy > yEnd; yy--) if (K.air(x, yy, z)) K.set(x, yy, z, 'water'); else break;
}
// kelp, seagrass and coral on a seabed
function archSeabed(K, G, dens) {
  const g = K.g, r = K.rng, before = g.data.slice();
  for (let z = 2; z < g.sz - 2; z++) for (let x = 2; x < g.sx - 2; x++) {
    const t = G.top[z * g.sx + x];
    if (t < 1 || t >= G.sea - 2 || stName(g.get(x, t + 1, z)) !== 'water') continue;
    const roll = r.next();
    if (roll < dens) { const h = r.int(3, Math.min(14, G.sea - t - 2)); for (let k = 1; k < h; k++) g.set(x, t + k, z, 'kelp_plant'); g.set(x, t + h, z, 'kelp'); }
    else if (roll < dens * 4) g.set(x, t + 1, z, 'seagrass');
    else if (roll < dens * 4.4 && G.sea - t > 6) g.set(x, t + 1, z, r.pick(['tube_coral_block', 'brain_coral_block', 'bubble_coral_block', 'fire_coral_block', 'horn_coral_block']));
  }
  if (K.natural) for (let i = 0; i < g.data.length; i++) if (g.data[i] !== before[i]) K.natural[i] = g.data[i];
}
// pillars from a deck down to whatever is below
function archPiles(K, x0, z0, x1, z1, y, step, m) {
  for (let z = z0; z <= z1; z += step) for (let x = x0; x <= x1; x += step) {
    for (let yy = y - 1; yy > 0; yy--) {
      const s = stName(K.get(x, yy, z));
      if (s !== 'air' && s !== 'water' && !/kelp|seagrass/.test(s)) break;
      K.set(x, yy, z, m);
    }
  }
}
// a glowing band every n blocks up a limb (alien spires)
const ARCH_GLOW = (K, n, glow, base) => (x, y, z) => (y % n === 0 ? K.b(glow) : K.m(base));

/* ---------- 3 to 13 ---------- */
Object.assign(ARCHETYPES, {
  undercity: {
    name: 'Underground city', short: 'Undercity', family: 'under', swatch: ['#3b3f46', '#e0a040', '#22252a'],
    blurb: 'A colossal shaft sunk into the rock, with terraces of carved dwellings, bridges to a central stair pillar, guardian heads and crystals on the floor, and caverns branching off. The storage hall is carved at the bottom behind a gate arch.',
    palettes: [
      { base: 'fantasy', P: { light: 'shroomlight' } },
      { base: 'fantasy', P: { wall: [['polished_blackstone_bricks', 68], ['cracked_polished_blackstone_bricks', 14], ['blackstone', 12], ['gilded_blackstone', 6]], trim: 'polished_blackstone', trimStairs: 'polished_blackstone_stairs', trimSlab: 'polished_blackstone_slab', frame: 'polished_basalt', floor2: 'polished_blackstone', rail: 'polished_blackstone_wall', light: 'shroomlight', plaza: [['polished_blackstone', 50], ['polished_blackstone_bricks', 50]] } },
      { base: 'organic', P: { wall: [['stone_bricks', 50], ['mossy_stone_bricks', 30], ['cracked_stone_bricks', 20]], trim: 'polished_andesite', trimStairs: 'polished_andesite_stairs', trimSlab: 'polished_andesite_slab', frame: 'stripped_spruce_log', floor2: 'polished_andesite', rail: 'stone_brick_wall', light: 'glowstone', plaza: [['polished_andesite', 50], ['stone_bricks', 50]] } },
    ],
    sy: s => Math.round(104 + 52 * s),
    names: [['Deepdelve', 'Hollowmere', 'Karak', 'Undermount', 'Grimhollow', 'Duskforge', 'Ironroot'], ['Halls', 'Deep', 'Delve', 'Underhold']],
    setting: 'cave',
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1;
      const surf = g.sy - 18;
      const G = archGround(K, 'plains', { base: surf, amp: 2, surface: 'grass_block', rock: [['stone', 62], ['deepslate', 12], ['andesite', 8], ['tuff', 8], ['granite', 5], ['coal_ore', 3], ['iron_ore', 2]] });
      const yF = 14, Rs = Math.round(20 + 16 * s), fh = 13;
      // the hall, carved into the north wall at the bottom
      const hz = c - Rs + 6 - (Z.hallL >> 1);
      const hall = archHall(K, c, hz, yF, { key: 'fantasy', title: archName(r, ['Deep', 'Under', 'Stone', 'Iron'], ['Vaults', 'Storehall', 'Treasury']) });
      // one shaft with its terraces, stair pillar and rim; the colossal city has several, joined at the bottom
      const shafts = [];
      let mainLevels = [];
      const shaft = (cx, cz, Rs, main) => {
        shafts.push({ cx, cz, Rs });
        // the shaft
        K.cyl(cx, cz, Rs, yF + 1, g.sy - 1, 'air');
        K.disc(cx, yF, cz, Rs, K.r('plaza'));
        // on the bigger sizes the shaft is lined with banded masonry
        if (A.k > 1) K.cyl(cx, cz, Rs + (A.k > 3 ? 2 : 1), yF + 1, surf, null, { thick: A.k > 3 ? 2 : 1, wallFn: (x, y) => (y - yF) % 13 === 12 ? K.m('trim') : K.m('wall') });
        // a pool and fountain ring in the middle of the floor
        const Rp = Math.round(4 + 2 * s);
        K.ring2(cx, yF, cz, Rp + 3, Rp + 6, 'water');
        K.ring2(cx, yF + 1, cz, Rp + 6.5, Rp + 7, K.b(baseName(K.P.rail)));
        // the central stair pillar
        const pillar = archTower(K, cx, cz, { y0: yF, h: surf + 6 - yF, r: Rp, shape: 'oct', windows: 'slit', fh, cap: 'dome', rooms: Rp >= 6, doors: ['south', 'north', 'east', 'west'] });
        towerDistrict(K, pillar, main ? 'Stair Pillar' : archName(r, ['North', 'Lower', 'Iron', 'Deep', 'Old', 'Ember'], ['Pillar', 'Stair', 'Spindle']), pillar.levels.length + ' landings', ['A spiral stair from the shaft floor to the surface, with a bridge to every terrace']);
        // terraces, bridges and carved dwellings
        const rooms = [], levels = [];
        const taken = [main ? [hall.box[0] - 2, hall.box[2] - 2, hall.box[3] + 2, hall.box[5] + 2] : [-99, -99, -98, -98]];
        if (main) mainLevels = levels;
        for (let ly = yF + fh; ly < surf - 6; ly += fh) {
          levels.push(ly);
          for (let dz = -Rs - 1; dz <= Rs + 1; dz++) for (let dx = -Rs - 1; dx <= Rs + 1; dx++) {
            const d = Math.hypot(dx, dz);
            if (d > Rs + 0.45 || d <= Rs - 5.55) continue;
            K.set(cx + dx, ly, cz + dz, K.m('floor2'));
            if (d <= Rs - 2.55) K.set(cx + dx, ly - 1, cz + dz, K.m('trim'));
            if (d <= Rs - 4.55) K.setIfAir(cx + dx, ly + 1, cz + dz, K.b(baseName(K.P.rail)));
          }
          for (const dir of ['north', 'south', 'east', 'west']) {
            const d = DIRS[dir];
            archDoorway(K, cx, cz, Rp, ly, dir);
            archWalk(K, cx + d[0] * (Rp + 1), cz + d[2] * (Rp + 1), ly, cx + d[0] * (Rs - 5), cz + d[2] * (Rs - 5), ly, 1, 'deck');
          }
          const n = Math.round((5 + 5 * s) * A.m), off = r.next() * Math.PI * 2;
          for (let i = 0; i < n; i++) {
            const a = off + i / n * Math.PI * 2 + (r.next() - 0.5) * 0.3, ca = Math.cos(a), sa = Math.sin(a);
            const w = r.pick([13, 13, 15]), dep = r.pick([13, 15, 17]);
            const mx = Math.round(cx + ca * (Rs + dep / 2)), mz = Math.round(cz + sa * (Rs + dep / 2));
            const x0 = mx - (w >> 1), x1 = x0 + w - 1, z0 = mz - (dep >> 1), z1 = z0 + dep - 1;
            if (x0 < 3 || z0 < 3 || x1 > g.sx - 4 || z1 > g.sz - 4) continue;
            if (taken.some(b => x0 <= b[2] + 2 && x1 >= b[0] - 2 && z0 <= b[3] + 2 && z1 >= b[1] - 2) && ly < hall.top + 4) continue;
            if (taken.slice(1).some(b => b.y === ly && x0 <= b[2] + 2 && x1 >= b[0] - 2 && z0 <= b[3] + 2 && z1 >= b[1] - 2)) continue;
            const front = Math.abs(ca) > Math.abs(sa) ? (ca > 0 ? 'west' : 'east') : (sa > 0 ? 'north' : 'south');
            const two = ly + 2 * 6 < surf - 4 && r.chance(0.25 + 0.15 * A.k);
            const h = archHouse(K, x0, z0, x1, z1, ly, two ? 2 : 1, 6, front, { parapet: false });
            const b = [x0, z0, x1, z1]; b.y = ly; taken.push(b);
            // a passage from the door to the ledge
            const fd = DIRS[front], dx = fd[0] > 0 ? x1 : fd[0] < 0 ? x0 : (x0 + x1) >> 1, dz = fd[2] > 0 ? z1 : fd[2] < 0 ? z0 : (z0 + z1) >> 1;
            for (let k = 1; k < 14; k++) {
              const px = dx + fd[0] * k, pz = dz + fd[2] * k;
              if (Math.hypot(px - cx, pz - cz) <= Rs - 2) break;
              for (let w2 = -1; w2 <= 1; w2++) { const qx = px + (fd[0] === 0 ? w2 : 0), qz = pz + (fd[2] === 0 ? w2 : 0); K.set(qx, ly, qz, K.m('floor2')); for (let hh = 1; hh <= 3; hh++) K.set(qx, ly + hh, qz, 'air'); }
            }
            K.lantern(dx + fd[0] * 1 + (fd[0] === 0 ? 2 : 0), ly + 1, dz + fd[2] * 1 + (fd[2] === 0 ? 2 : 0));
            rooms.push(...h.notes.map(nn => nn.name));
            K.lit(x0 - 3, z0 - 3, x1 + 3, z1 + 3);
          }
        }
        K.district({ key: 'wing', title: main ? 'Terraced Shaft' : archName(r, ['Ember', 'Iron', 'Low', 'Echo', 'Glow', 'Copper'], ['Shaft', 'Well', 'Delve']), kind: levels.length + ' terraces', box: [cx - Rs - 18, yF, cz - Rs - 18, cx + Rs + 18, surf, cz + Rs + 18], cut: (levels[0] || yF) + 5,
          items: [rooms.length + ' rooms carved into the rock around the shaft', 'Rooms: ' + Array.from(new Set(rooms)).join(', ')], levels: levels.slice(0, 10).map((y, i) => ({ label: 'Terrace ' + (i + 1), y, cut: y + 5 })) });
        // a waterfall from the rim to the pool
        const wa = r.next() * Math.PI * 2;
        archFall(K, Math.round(cx + Math.cos(wa) * (Rs - 6)), surf + 1, Math.round(cz + Math.sin(wa) * (Rs - 6)), yF);
        // the rim: a wall with lamps and a pavilion ring
        K.ring2(cx, surf + 1, cz, Rs + 0.6, Rs + 2, K.m('trim'));
        K.ring2(cx, surf + 2, cz, Rs + 0.6, Rs + 1.2, K.b(baseName(K.P.rail)));
        for (let k = 0; k < 16; k++) { const a2 = k / 16 * Math.PI * 2; lampPost(K.ctx, K.P, 'post', Math.round(cx + Math.cos(a2) * (Rs + 4)), surf + 1, Math.round(cz + Math.sin(a2) * (Rs + 4))); }
        K.lit(cx - Rs - 6, cz - Rs - 6, cx + Rs + 6, cz + Rs + 6);
      };
      shaft(c, c, Rs, true);
      {
        // a carved gate over the hall door, guardian heads in the shaft and crystals round the pool
        const Rp = Math.round(4 + 2 * s), [dx0, dz0] = hall.door;
        ornArch(K, dx0, yF, dz0 + 2, { W: 5, H: 5, pier: 2, D: 1, face: 'south' });
        const lo = Rp + 7, hi = Rs - 6, dG = (lo + hi) / 2, RG = clamp(Math.floor((hi - lo) / 2 / 1.4), 2, 8);
        const crowns = ['horns', 'band', 'horns', 'band'];
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + i * Math.PI / 2, hx = Math.round(c + Math.cos(a) * dG), hz2 = Math.round(c + Math.sin(a) * dG);
          const face = Math.sin(a) > 0 ? 'south' : 'north';
          const hd = ornHead(K, hx, yF + 1, hz2, { R: RG, face, mat: 'wall', acc: 'trim', plinthM: 'trim', glow: baseName(K.P.light), crown: crowns[i] });
          if (i === 0) K.district({ key: 'plot', title: archName(r, ['Stone', 'Deep', 'Elder', 'Iron'], ['Guardians', 'Wardens', 'Watchers']), kind: 'Statues', box: hd.box, items: ['Four carved heads watching over the shaft floor'] });
        }
        for (const a of [0, Math.PI / 2, Math.PI]) {
          const x = Math.round(c + Math.cos(a) * dG), z = Math.round(c + Math.sin(a) * dG);
          ornCrystal(K, x, yF + 1, z, { H: Math.min(10, 6 + Math.round(3 * s)), n: r.int(3, 5), glow: baseName(K.P.light) });
        }
        K.lit(c - Rs, c - Rs, c + Rs, c + Rs);
      }
      {
        // caverns off the bottom of the shaft
        const kinds = ['farm', 'grotto', 'forge', 'garden'];
        const nCav = Math.min(6, Math.round((2 + 2 * s) * A.m));
        for (let i = 0; i < nCav; i++) {
          const a = Math.PI * (0.1 + 0.8 * (nCav === 1 ? 0.5 : i / (nCav - 1))) + (r.next() - 0.5) * 0.2;
          const rx = Math.round(13 + 6 * s), rz = Math.round(11 + 5 * s), ry = 9;
          const d = Rs + Math.max(rx, rz) + 6, cx = Math.round(c + Math.cos(a) * d), cz = Math.round(c + Math.sin(a) * d);
          if (cx - rx < 4 || cz - rz < 4 || cx + rx > g.sx - 5 || cz + rz > g.sz - 5) continue;
          K.ell(cx, yF + 2, cz, rx, ry, rz, 'air', { y0: yF + 1, bump: (x, y, z) => 0.08 * Math.sin(x * 0.7 + z * 0.4 + y) });
          for (let z = cz - rz; z <= cz + rz; z++) for (let x = cx - rx; x <= cx + rx; x++) if (K.air(x, yF + 1, z) && !K.air(x, yF, z)) K.set(x, yF, z, K.m('plaza'));
          archTunnel(K, Math.round(c + Math.cos(a) * (Rs - 2)), Math.round(c + Math.sin(a) * (Rs - 2)), Math.round(cx - Math.cos(a) * (rx - 3)), Math.round(cz - Math.sin(a) * (rz - 3)), yF, 2, 5);
          const kind = kinds[i % kinds.length];
          let note;
          if (kind === 'farm') { const n = cropPatch(K, cx - rx + 5, cz - rz + 5, cx + rx - 5, cz + rz - 5, yF); note = n + ' crops under glowstone'; for (let z = cz - rz + 5; z <= cz + rz - 5; z += 4) for (let x = cx - rx + 5; x <= cx + rx - 5; x += 4) { for (let y = yF + 12; y > yF + 3; y--) if (!K.air(x, y, z)) { K.set(x, y, z, 'glowstone'); break; } } }
          else if (kind === 'grotto') { for (let k = 0; k < 14; k++) { const x = cx + r.int(-rx + 3, rx - 3), z = cz + r.int(-rz + 3, rz - 3); if (k % 3 === 0) ornCrystal(K, x, yF + 1, z, { H: r.int(5, ry - 1), n: r.int(3, 6) }); else K.limb([[x, yF, z], [x + r.int(-2, 2), yF + r.int(3, 7), z + r.int(-2, 2)]], 1.6, 0.6, 'amethyst_block'); K.setIfAir(x, yF + 1, z + 2, 'amethyst_cluster[facing=up,waterlogged=false]'); } note = 'An amethyst grotto with glowing crystal clusters'; }
          else if (kind === 'forge') { K.ring2(cx, yF, cz, 0, 4, 'lava'); K.ring2(cx, yF + 1, cz, 4.6, 5.2, K.m('trim')); for (let k = 0; k < 6; k++) { const a2 = k / 6 * Math.PI * 2; K.set(Math.round(cx + Math.cos(a2) * 8), yF + 1, Math.round(cz + Math.sin(a2) * 8), k % 2 ? 'anvil[facing=north]' : 'blast_furnace[facing=north,lit=false]'); } note = 'A lava forge with blast furnaces and anvils'; }
          else { for (let k = 0; k < 6; k++) { const x = cx + r.int(-rx + 4, rx - 4), z = cz + r.int(-rz + 4, rz - 4); K.set(x, yF, z, 'moss_block'); treeAt(K.ctx, x, yF + 1, z, 'azalea'); } for (let z = cz - rz; z <= cz + rz; z++) for (let x = cx - rx; x <= cx + rx; x++) if (r.chance(0.3) && K.air(x, yF + 1, z) && !K.air(x, yF, z)) K.set(x, yF, z, 'moss_block'); note = 'A moss garden with azaleas'; }
          K.lit(cx - rx - 1, cz - rz - 1, cx + rx + 1, cz + rz + 1);
          K.district({ key: 'plot', title: { farm: 'Cavern Farm', grotto: 'Crystal Grotto', forge: 'Lava Forge', garden: 'Moss Garden' }[kind], kind: 'Cavern', box: [cx - rx, yF, cz - rz, cx + rx, yF + ry + 2, cz + rz], cut: yF + 6, items: [note] });
        }
      }
      if (A.size === 'colossal') {
        const n = 4 + r.int(0, 2), off = r.next() * Math.PI * 2;
        for (let i = 0; i < n; i++) {
          const a = off + i / n * Math.PI * 2, R2 = Math.round(Rs * (0.62 + 0.2 * r.next())), d = Rs + R2 + 60 + r.int(0, 20);
          const sx = Math.round(c + Math.cos(a) * d), sz = Math.round(c + Math.sin(a) * d);
          if (sx - R2 - 22 < 4 || sz - R2 - 22 < 4 || sx + R2 + 22 > g.sx - 5 || sz + R2 + 22 > g.sz - 5) continue;
          archTunnel(K, Math.round(c + Math.cos(a) * (Rs - 2)), Math.round(c + Math.sin(a) * (Rs - 2)), Math.round(sx - Math.cos(a) * (R2 - 2)), Math.round(sz - Math.sin(a) * (R2 - 2)), yF, 3, 6, K.m('plaza'));
          shaft(sx, sz, R2, false);
        }
      }
      archNature(K, G, 0.01, ['oak', 'spruce', 'birch']);
      K.note('The whole city is underground: a ' + (surf - yF) + '-block shaft with ' + mainLevels.length + ' terraces' + (shafts.length > 1 ? ', and ' + (shafts.length - 1) + ' more shafts joined to it by tunnels at the bottom' : '') + '. Paste it with Replace: All so the rock is carved out.');
      return { groundY: yF, defaultCut: surf - 2, lightMaxY: (x, z) => shafts.some(o => Math.hypot(x - o.cx, z - o.cz) <= o.Rs + 5) ? 1e9 : surf - 3 };
    },
  },

  worldtree: {
    name: 'World tree', short: 'World tree', family: 'tree', swatch: ['#5b4630', '#4f8a2a', '#8bc34a'],
    blurb: 'A giant world tree with ring decks and treehouses round its trunk, a carved dragon coiled up it, seed pods under the canopy and a moon gate, with the storage hall inside a mossy root mound at its foot.',
    palettes: [
      { base: 'organic', P: { bark: [['spruce_wood', 55], ['dark_oak_wood', 30], ['stripped_spruce_wood', 15]], leaves: [['oak_leaves', 45], ['azalea_leaves', 35], ['flowering_azalea_leaves', 20]] } },
      { base: 'organic', P: { bark: [['dark_oak_wood', 60], ['spruce_wood', 25], ['stripped_dark_oak_wood', 15]], leaves: [['dark_oak_leaves', 55], ['oak_leaves', 30], ['azalea_leaves', 15]], light: 'shroomlight' } },
      { base: 'organic', P: { bark: [['birch_wood', 60], ['stripped_birch_wood', 25], ['oak_wood', 15]], leaves: [['birch_leaves', 50], ['flowering_azalea_leaves', 30], ['azalea_leaves', 20]], wood: 'birch', floor: 'birch_planks', trim: 'birch_planks', trimStairs: 'birch_stairs', trimSlab: 'birch_slab', fence: 'birch_fence', rail: 'birch_fence', light: 'shroomlight' } },
    ],
    colossal: { site: 680, k: 18 },
    sy: s => Math.round(110 + 92 * s),
    names: [['Yggr', 'Elderbough', 'Heartwood', 'Silvanthe', 'Oakenhold', 'Rootheart', 'Greywillow'], ['Tree', 'Bough', 'Canopy', 'Grove']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const y0 = 24;
      const G = archGround(K, 'plains', { base: y0 - 1, amp: 3, surface: [['grass_block', 80], ['podzol', 12], ['moss_block', 8]] });
      const Rt = Math.round(8 + 7 * s), Ht = Math.round(62 + 62 * s), Rtop = Math.max(5, Math.round(Rt * 0.5));
      const tx = c + r.int(-6, 6), tz = c + Math.round(Z.hallL * 0.3);
      const bark = () => K.m('bark'), leaf = () => K.m('leaves');
      // hall north of the tree, door facing the trunk
      const hcz = tz - Rt - 12 - (Z.hallL >> 1);
      flatten(K, G, c - (Z.hallW >> 1) - 12, hcz - (Z.hallL >> 1) - 4, c + (Z.hallW >> 1) + 12, tz + Rt + 10, y0 - 1, K.r('path'));
      const hall = archHall(K, c, hcz, y0 - 1, { key: 'organic', title: archName(r, ['Root', 'Hollow', 'Acorn', 'Bark'], ['Stores', 'Storehouse', 'Granary']) });
      // the hall is buried in a mossy root mound, so the stores sit inside the tree's roots
      const mrx = (Z.hallW >> 1) + 10, mrz = (Z.hallL >> 1) + 7, mry = hall.top - y0 + 9, nm = makeNoise2(A.seed + 71);
      K.ell(c, y0 - 1, hcz, mrx, mry, mrz, null, { thick: 3, pow: 2.6, y0, wallFn: () => K.b(mixPick(r, [['dirt', 40], ['rooted_dirt', 30], ['coarse_dirt', 30]])), bump: (x, y, z) => 0.05 * fbm(nm, x / 9, z / 9 + y / 9, 2) });
      K.ell(c, y0 - 1, hcz, mrx + 1, mry + 1, mrz + 1, null, { thick: 1, pow: 2.6, y0, ifAir: true, wallFn: () => K.b(mixPick(r, [['moss_block', 60], ['grass_block', 40]])), bump: (x, y, z) => 0.05 * fbm(nm, x / 9, z / 9 + y / 9, 2) });
      archTunnel(K, c, hall.door[1] + 1, c, hcz + mrz + 3, y0 - 1, 2, 5, K.m('path'));
      for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI; K.set(Math.round(c + Math.cos(t) * 4), y0 + Math.round(Math.sin(t) * 6), hcz + mrz + 1, K.b('stripped_' + (P.wood || 'spruce') + '_log')); }
      for (let k = 0; k < Math.round(12 + 8 * s); k++) { const x = c + r.int(-mrx + 4, mrx - 4), z = hcz + r.int(-mrz + 4, mrz - 4); for (let y = y0 + mry + 3; y > y0; y--) if (!K.air(x, y, z)) { if (/moss|grass/.test(K.get(x, y, z))) { if (r.chance(0.4)) treeAt(K.ctx, x, y + 1, z, 'azalea'); else K.set(x, y + 1, z, r.pick(P.flowers || ['poppy'])); } break; } }
      K.lit(c - mrx - 2, hcz - mrz - 2, c + mrx + 2, hcz + mrz + 4);
      // trunk: a flared base, the hollow trunk (rooms inside), the upper trunk
      const rAt = y => y < y0 + 10 ? Rt + 5 * Math.pow(1 - (y - y0) / 10, 2) : Rt + (Rtop - Rt) * ((y - y0 - 10) / (Ht - 10));
      for (let y = y0 - 2; y <= y0 + Ht; y++) {
        const rr = rAt(Math.max(y0, y));
        for (let dz = -Math.ceil(rr) - 1; dz <= Math.ceil(rr) + 1; dz++) for (let dx = -Math.ceil(rr) - 1; dx <= Math.ceil(rr) + 1; dx++) {
          const ang = Math.atan2(dz, dx), d = Math.hypot(dx, dz), rid = rr + 0.6 * Math.sin(ang * 9 + y * 0.08);
          if (d > rid + 0.45) continue;
          K.set(tx + dx, y, tz + dz, d > rid - 2.6 ? bark() : 'air');
        }
      }
      const inner = Rt - 2, innerTop = Math.max(4, Rtop - 2), hT = Math.round(Ht * 0.7);
      const T = archTower(K, tx, tz, { y0, h: hT, r: inner, r1: inner + (innerTop - inner) * (hT / Ht), shape: 'round', wall: 'bark', windows: 'slit', glass: 'glassBlock', cap: 'none', fh: 7, doors: ['north'] });
      archDoorway(K, tx, tz, Rt + 4, y0, 'north');
      // windows punched through the bark
      for (const y of T.levels) for (let k = 0; k < 6; k++) {
        const a = (k + (y % 2) * 0.5) / 6 * Math.PI * 2, rr = rAt(y + 3);
        for (let d = inner - 0.5; d <= rr + 0.5; d += 0.5) { const x = Math.round(tx + Math.cos(a) * d), z = Math.round(tz + Math.sin(a) * d); K.set(x, y + 2, z, 'air'); K.set(x, y + 3, z, 'air'); }
        K.set(Math.round(tx + Math.cos(a) * (rr - 0.3)), y + 2, Math.round(tz + Math.sin(a) * (rr - 0.3)), K.m('glassBlock'));
        K.set(Math.round(tx + Math.cos(a) * (rr - 0.3)), y + 3, Math.round(tz + Math.sin(a) * (rr - 0.3)), K.m('glassBlock'));
      }
      towerDistrict(K, T, 'Heartwood', T.levels.length + ' floors', ['Rooms inside the hollow trunk, around a spiral stair']);
      // roots
      const nR = Math.round(6 + 4 * s);
      for (let i = 0; i < nR; i++) {
        const a = (i + r.next() * 0.6) / nR * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), L = Rt + 14 + r.int(0, 14) * s;
        const pts = [[tx + ca * (Rt - 1), y0 + 9, tz + sa * (Rt - 1)], [tx + ca * (Rt + 6), y0 + 7, tz + sa * (Rt + 6)], [tx + ca * (L * 0.75), y0 + 2, tz + sa * (L * 0.75)], [tx + ca * L, y0 - 4, tz + sa * L]];
        K.limb(pts, 3 + 1.5 * s, 1.1, bark);
      }
      // two great roots arch over the hall mound
      for (const sd of [-1, 1]) K.limb([[tx + sd * (Rt - 2), y0 + 12, tz - Rt + 2], [c + sd * Math.round(mrx * 0.5), y0 + mry + 3, hcz + Math.round(mrz * 0.3)], [c + sd * Math.round(mrx * 0.8), y0 + Math.round(mry * 0.6), hcz - Math.round(mrz * 0.6)], [c + sd * (mrx + 2), y0 - 3, hcz - mrz - 2]], 2.6 + 1.2 * s, 1.2, bark);
      // branches with leaf canopies
      const nB = Math.round((5 + 5 * s) * A.m), tips = [];
      for (let i = 0; i < nB; i++) {
        const a = (i + r.next() * 0.5) / nB * Math.PI * 2 + 0.4, ca = Math.cos(a), sa = Math.sin(a);
        const hb = y0 + Math.round(Ht * (0.5 + 0.42 * r.next())), L = 18 + r.next() * 22 * s + 6 * s;
        const ex = tx + ca * L, ez = tz + sa * L, ey = hb + L * 0.35 + r.int(-3, 5);
        if (ex < 12 || ez < 12 || ex > g.sx - 13 || ez > g.sz - 13) continue;
        K.limb([[tx, hb, tz], [tx + ca * L * 0.5, hb + L * 0.12, tz + sa * L * 0.5], [ex, ey, ez]], 2.4 + 1.6 * s, 1, bark);
        const R = Math.round(7 + 4 * s + r.int(0, 3)), n2 = makeNoise2(i * 77 + A.seed);
        K.ell(Math.round(ex), Math.round(ey + 2), Math.round(ez), R, Math.round(R * 0.55), R, leaf, { ifAir: true, thick: 3, bump: (x, y, z) => 0.18 * fbm(n2, x / 5, z / 5 + y / 7, 2) });
        tips.push({ x: Math.round(tx + ca * L * 0.55), z: Math.round(tz + sa * L * 0.55), y: Math.round(hb + L * 0.14), a });
        for (let k = 0; k < 3; k++) K.hangLantern(Math.round(ex + r.int(-R + 2, R - 2)), Math.round(ey - 2), Math.round(ez + r.int(-R + 2, R - 2)), r.int(1, 3));
        // glowing seed pods hanging under the canopy
        for (let k = 0; k < 2; k++) { const px = Math.round(ex + r.int(-R + 3, R - 3)), pz = Math.round(ez + r.int(-R + 3, R - 3)); let py = Math.round(ey + 1); while (py > ey - 6 && K.air(px, py, pz)) py--; if (!K.air(px, py, pz)) ornPod(K, px, py - 1, pz, r.int(3, 7), { podM: 'bark', podR: 1 + (s > 1 ? 1 : 0) }); }
      }
      // crown
      const CR = Math.round(14 + 12 * s), n3 = makeNoise2(A.seed + 991);
      K.ell(tx, y0 + Ht + 2, tz, CR, Math.round(CR * 0.6), CR, leaf, { ifAir: true, thick: 3, bump: (x, y, z) => 0.2 * fbm(n3, x / 6, z / 6 + y / 8, 2) });
      // ring decks around the trunk
      const decks = [];
      for (const f of [0.32, 0.56]) {
        const yd = T.levels.reduce((b, y) => Math.abs(y - (y0 + Ht * f)) < Math.abs(b - (y0 + Ht * f)) ? y : b, T.levels[1] || y0 + 14);
        const rr = rAt(yd), W = Math.round(5 + 2 * s);
        for (let dz = -Math.ceil(rr + W) - 1; dz <= Math.ceil(rr + W) + 1; dz++) for (let dx = -Math.ceil(rr + W) - 1; dx <= Math.ceil(rr + W) + 1; dx++) {
          const d = Math.hypot(dx, dz);
          if (d <= rr + 1 || d > rr + W + 0.45) continue;
          K.set(tx + dx, yd, tz + dz, d > rr + W - 0.55 ? K.m('trim') : K.b((P.wood || 'spruce') + '_planks'));
          if (d > rr + W - 0.55) K.setIfAir(tx + dx, yd + 1, tz + dz, K.b(baseName(P.fence)));
        }
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; K.line([tx + Math.cos(a) * (rr + W), yd - 1, tz + Math.sin(a) * (rr + W)], [tx + Math.cos(a) * (rr + 0.5), yd - W - 2, tz + Math.sin(a) * (rr + 0.5)], K.m('bark')); K.lantern(Math.round(tx + Math.cos(a + 0.2) * (rr + W - 1)), yd + 1, Math.round(tz + Math.sin(a + 0.2) * (rr + W - 1))); }
        for (const dir of ['north', 'south', 'east', 'west']) archDoorway(K, tx, tz, rr, yd, dir);
        decks.push({ y: yd, r: rr + W });
        K.lit(tx - rr - W - 2, tz - rr - W - 2, tx + rr + W + 2, tz + rr + W + 2);
      }
      K.district({ key: 'pad', title: 'Ring Decks', kind: 'Decks', box: [tx - Rt - 9, decks[0].y, tz - Rt - 9, tx + Rt + 9, decks[1].y + 2, tz + Rt + 9], items: ['Two railed decks circle the trunk, reached through the trunk rooms'] });
      // treehouses on the lower branches, linked by rope bridges to the upper deck
      let n = 0;
      for (const t of tips.sort((a, b) => a.y - b.y).slice(0, Math.round((2 + 2 * s) * A.k))) {
        const hx = t.x, hz2 = t.z, hy = t.y + 2;
        const h = archTower(K, hx, hz2, { y0: hy, h: 13, r: 5, shape: 'square', wall: 'bark', frame: 'bark', windows: 'grid', cap: 'cone', fh: 6, doors: [] });
        const d = decks[1], da = Math.atan2(hz2 - tz, hx - tx);
        archWalk(K, Math.round(tx + Math.cos(da) * (d.r - 1)), Math.round(tz + Math.sin(da) * (d.r - 1)), d.y, Math.round(hx - Math.cos(da) * 6), Math.round(hz2 - Math.sin(da) * 6), hy, 1, 'rope', { sag: 3 });
        const dir = Math.abs(Math.cos(da)) > Math.abs(Math.sin(da)) ? (Math.cos(da) > 0 ? 'west' : 'east') : (Math.sin(da) > 0 ? 'north' : 'south');
        archDoorway(K, hx, hz2, 5, hy, dir);
        towerDistrict(K, h, 'Treehouse ' + (++n), null, ['A two-storey treehouse out on a branch']);
      }
      // a pond and gardens at the roots
      const px = tx + Rt + 16, pz = tz + 4;
      K.ell(px, y0 - 1, pz, 8, 3, 6, 'water', { y1: y0 - 1 });
      K.ring2(px, y0 - 1, pz, 8.5, 9.5, 'moss_block');
      for (let k = 0; k < 10; k++) { const lx = px + r.int(-6, 6), lz = pz + r.int(-4, 4); if (stName(K.get(lx, y0 - 1, lz)) === 'water' && K.air(lx, y0, lz)) K.set(lx, y0, lz, 'lily_pad'); }
      // a moon gate on the path south of the tree
      const mgz = Math.min(g.sz - 12, tz + Rt + 22);
      flatten(K, G, tx - 8, mgz - 4, tx + 8, mgz + 4, y0 - 1, K.r('path'));
      ornArch(K, tx, y0 - 1, mgz, { W: 7, H: 7, pier: 2, D: 1, face: 'south' });
      K.district({ key: 'plot', title: 'Moon Gate', kind: 'Gate', box: [tx - 8, y0 - 1, mgz - 2, tx + 8, y0 + 18, mgz + 2], items: ['A stone gate on the path to the tree'] });
      hallApron(K, hall, 4, 2, y0 - 1, K.m('path'));
      // a grove of lesser giant trees on the bigger sizes
      const nG = Math.round((A.k - 1) * 2.6);
      for (let i = 0, tries = 0; i < nG && tries < 120 * A.tm; tries++) {
        const a = r.next() * Math.PI * 2, d = 46 * s + 16 + r.next() * 20, x = Math.round(tx + Math.cos(a) * d), z = Math.round(tz + Math.sin(a) * d);
        if (x < 16 || z < 16 || x > g.sx - 17 || z > g.sz - 17) continue;
        if (x + 10 >= hall.box[0] - 4 && x - 10 <= hall.box[3] + 4 && z + 10 >= hall.box[2] - 4 && z - 10 <= hall.box[5] + 6) continue;
        const gy2 = groundAt(G, x, z);
        flatten(K, G, x - 9, z - 9, x + 9, z + 9, gy2, K.r('path'));
        giantTree(K.ctx, P, x, z, gy2 + 1, { r: 3, h: Math.round(30 + 12 * s), deckR: 7, bark: baseName(P.bark), leaves: P.leaves });
        K.lit(x - 12, z - 12, x + 12, z + 12);
        K.district({ key: 'landmark', title: 'Grove Tree ' + (i + 1), kind: 'Giant tree', box: [x - 10, gy2, z - 10, x + 10, gy2 + Math.round(30 + 12 * s) + 10, z + 10], items: ['A lesser giant tree with a stair inside and a deck in its crown'] });
        i++;
      }
      // a wooden dragon coiled round the trunk, built only into open air so it never blocks a door or a deck
      const drb = 2 + 1.1 * s;
      ornSerpent(K, tx, y0 + 2, tz, { H: Math.round(Ht * 0.8), turns: 2.4 + 0.4 * s, r: drb, Rfn: (t, y) => rAt(Math.min(y0 + Ht, Math.max(y0, y))) + drb + 0.8, a0: r.next() * Math.PI * 2, look: r.next() * Math.PI * 2, body: 'dragon', belly: 'dragonSpot', crest: 'dragonCrest', ifAir: true, eye: 'shroomlight' });
      K.district({ key: 'landmark', title: archName(r, ['Elder', 'Moss', 'Root', 'Bark'], ['Wyrm', 'Dragon', 'Serpent']), kind: 'Statue', box: [tx - Rt - 12, y0, tz - Rt - 12, tx + Rt + 12, y0 + Ht, tz + Rt + 12], items: ['A wooden dragon coiled up the trunk'] });
      K.lit(tx - Rt - 20, tz - Rt - 20, tx + Rt + 20, tz + Rt + 20);
      archNature(K, G, 0.012, ['oak', 'birch', 'azalea', 'spruce', 'dark_oak']);
      // fairy rings of mushrooms in the clearings
      for (let k = 0; k < Math.round(4 + 6 * s); k++) { const fx = r.int(10, g.sx - 11), fz = r.int(10, g.sz - 11), fr = r.int(2, 4); if (K.ctx.lit[fz * g.sx + fx]) continue; for (let a = 0; a < 16; a++) { const x = Math.round(fx + Math.cos(a / 16 * Math.PI * 2) * fr), z = Math.round(fz + Math.sin(a / 16 * Math.PI * 2) * fr), y = groundAt(G, x, z); if (K.air(x, y + 1, z) && /grass|podzol|moss/.test(K.get(x, y, z))) { K.set(x, y + 1, z, r.pick(['red_mushroom', 'brown_mushroom'])); if (K.natural) K.natural[g.idx(x, y + 1, z)] = g.data[g.idx(x, y + 1, z)]; } } }
      K.note('The tree is ' + Ht + ' blocks tall with ' + T.levels.length + ' floors inside the trunk; ' + n + ' treehouses sit out on the branches.');
      return { groundY: y0 - 1, ground: G };
    },
  },

  temple: {
    name: 'Ancient temple', short: 'Temple', family: 'ancient', swatch: ['#d8c48a', '#b5651d', '#6b5a3a'],
    blurb: 'A great stepped pyramid with the storage hall in its base, plumed serpent statues at the stair, braziers, an avenue of carved heads ending in a gate arch, an oasis, and smaller pyramids and obelisks around it.',
    palettes: [
      { base: 'organic', label: 'desert', P: { wall: [['sandstone', 45], ['smooth_sandstone', 35], ['cut_sandstone', 20]], trim: 'cut_sandstone', trimStairs: 'sandstone_stairs', trimSlab: 'sandstone_slab', frame: 'chiseled_sandstone', roof: 'smooth_sandstone', roofStairs: 'smooth_sandstone_stairs', roofSlab: 'smooth_sandstone_slab', floor: 'smooth_sandstone', floor2: 'cut_sandstone', plaza: [['smooth_sandstone', 60], ['cut_sandstone', 40]], path: [['sandstone', 60], ['smooth_sandstone', 40]], found: 'sandstone', plinth: 'smooth_sandstone', inner: 'smooth_sandstone', accent: 'orange_terracotta', rail: 'sandstone_wall', wallBlock: 'sandstone_wall', fence: 'birch_fence', wood: 'birch', glass: 'orange_stained_glass_pane', glassBlock: 'orange_stained_glass', light: 'glowstone', gold: 'gold_block', ground: 'desert', carpet: 'orange_carpet' } },
      { base: 'organic', label: 'jungle', P: { wall: [['mossy_stone_bricks', 40], ['stone_bricks', 25], ['mossy_cobblestone', 20], ['cracked_stone_bricks', 15]], trim: 'stone_bricks', trimStairs: 'stone_brick_stairs', trimSlab: 'stone_brick_slab', frame: 'chiseled_stone_bricks', roof: 'mossy_stone_bricks', floor: 'stone_bricks', floor2: 'stone_bricks', plaza: [['mossy_stone_bricks', 50], ['stone_bricks', 50]], path: [['mossy_cobblestone', 50], ['stone_bricks', 50]], rail: 'mossy_stone_brick_wall', wood: 'jungle', fence: 'jungle_fence', light: 'glowstone', gold: 'emerald_block', ground: 'jungle', glassBlock: 'lime_stained_glass', glass: 'lime_stained_glass_pane' } },
      { base: 'organic', label: 'mesa', P: { wall: [['terracotta', 35], ['orange_terracotta', 25], ['red_terracotta', 20], ['white_terracotta', 10], ['brown_terracotta', 10]], trim: 'cut_red_sandstone', trimStairs: 'red_sandstone_stairs', trimSlab: 'red_sandstone_slab', frame: 'chiseled_red_sandstone', roof: 'red_terracotta', floor: 'smooth_red_sandstone', floor2: 'cut_red_sandstone', plaza: [['smooth_red_sandstone', 60], ['cut_red_sandstone', 40]], path: [['red_sandstone', 60], ['smooth_red_sandstone', 40]], rail: 'red_sandstone_wall', wood: 'acacia', fence: 'acacia_fence', light: 'glowstone', gold: 'gold_block', ground: 'mesa', glassBlock: 'red_stained_glass', glass: 'red_stained_glass_pane', carpet: 'orange_carpet' } },
      { base: 'fantasy', label: 'obsidian', P: { wall: [['polished_blackstone_bricks', 65], ['cracked_polished_blackstone_bricks', 20], ['blackstone', 10], ['gilded_blackstone', 5]], trim: 'polished_blackstone', trimStairs: 'polished_blackstone_stairs', trimSlab: 'polished_blackstone_slab', frame: 'chiseled_polished_blackstone', roof: 'polished_blackstone', floor: 'polished_blackstone', floor2: 'polished_blackstone_bricks', plaza: [['polished_blackstone', 60], ['polished_blackstone_bricks', 40]], path: [['blackstone', 60], ['polished_blackstone', 40]], rail: 'polished_blackstone_wall', light: 'shroomlight', gold: 'gold_block', ground: 'basalt', glassBlock: 'purple_stained_glass', glass: 'purple_stained_glass_pane' } },
    ],
    colossal: { site: 740 },
    sy: s => Math.round(96 + 50 * s),
    names: [['Khet', 'Itzal', 'Amun', 'Xochi', 'Nehe', 'Sahu', 'Tepan', 'Ashur'], ['Temple', 'Pyramid', 'Sanctum', 'Necropolis']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const surf = { desert: [['sand', 85], ['sandstone', 10], ['red_sand', 5]], jungle: [['grass_block', 80], ['podzol', 15], ['moss_block', 5]], mesa: [['red_sand', 60], ['terracotta', 20], ['orange_terracotta', 20]], basalt: [['blackstone', 55], ['basalt', 30], ['magma_block', 3], ['soul_soil', 12]] }[P.ground];
      const sub = { desert: 'sandstone', jungle: 'dirt', mesa: [['terracotta', 40], ['orange_terracotta', 30], ['red_terracotta', 30]], basalt: 'blackstone' }[P.ground];
      const G = archGround(K, 'plains', { base: gy, amp: 3, surface: surf, sub });
      const form = r.pick(['ziggurat', 'round', 'meso', 'ziggurat']);
      const st = form === 'meso' ? 5 : 6, inset = form === 'meso' ? 2 : 3;
      const hcz = c - 14 - Math.round(6 * s);
      const hx = Math.ceil(Z.hallW / 2) + 9 + inset * Math.ceil(38 / st), hz = Math.ceil(Z.hallL / 2) + 4 + inset * Math.ceil(38 / st);
      flatten(K, G, c - hx - 8, hcz - hz - 8, c + hx + 8, Math.min(g.sz - 3, hcz + hz + 60), gy, K.r('plaza'));
      const hall = archHall(K, c, hcz, gy, { key: P.ground === 'basalt' ? 'fantasy' : 'organic', title: archName(r, ['Sun', 'Jade', 'Golden', 'Eternal', 'Sacred'], ['Treasury', 'Storehouse', 'Reliquary']) });
      // tomb chambers either side of the hall, inside the pyramid
      const notes = [];
      const sideW = hx - inset * Math.ceil(10 / st) - 3;
      for (const side of [-1, 1]) {
        const xa = side < 0 ? c - sideW : hall.box[3] + 2, xb = side < 0 ? hall.box[0] - 2 : c + sideW;
        if (xb - xa < 12) continue;
        for (let z = hcz - (Z.hallL >> 1); z + 12 <= hcz + (Z.hallL >> 1); z += 15) {
          const h = archHouse(K, xa, z, xb, z + 12, gy, 1, 7, side < 0 ? 'east' : 'west', { parapet: false });
          notes.push(...h.notes);
        }
      }
      if (notes.length) K.district({ key: 'wing', title: 'Tomb Chambers', kind: notes.length + ' rooms', box: [c - hx, gy, hcz - hz, c + hx, gy + 8, hcz + hz], cut: gy + 5, items: notes.map(n => n.name + ': ' + n.note) });
      // the pyramid
      const pyr = archPyramid(K, c, hcz, form === 'round' ? Math.max(hx, hz) : hx, form === 'round' ? Math.max(hx, hz) : hz, gy + 1, { step: st, inset, round: form === 'round', thick: A.size === 'medium' ? 1 : 2, band: 'frame' });
      // grand entrance
      const ez = hcz + (form === 'round' ? Math.max(hx, hz) : hz);
      if (form === 'meso') {
        const H = pyr.top - gy - 1, topZ = hcz + pyr.az;
        for (let i = 0; i <= H; i++) {
          const y = gy + 1 + i, z = topZ + (H - i);
          if (z >= g.sz - 2) continue;
          for (let x = c - 4; x <= c + 4; x++) {
            const side = Math.abs(x - c) === 4;
            for (let yy = gy + 1; yy < y; yy++) K.set(x, yy, z, K.m('wall'));
            K.set(x, y, z, side ? K.m('trim') : stairsSt(baseName(P.trimStairs), 'north'));
            if (!side) for (let k = 1; k <= 3; k++) K.set(x, y + k, z, 'air');
          }
        }
      }
      archTunnel(K, c, hall.door[1] + 1, c, ez + 2, gy, 2, 5, K.m('plaza'));
      for (let y = gy + 1; y <= gy + 8; y++) for (const x of [c - 4, c + 4]) K.set(x, y, ez + 1, K.m('frame'));
      K.box(c - 4, gy + 7, ez + 1, c + 4, gy + 8, ez + 1, K.m('trim'));
      // shrine on top
      const yt = pyr.top, ta = Math.min(pyr.ax, 7), tb = Math.min(pyr.az, 7);
      for (let z = hcz - tb; z <= hcz + tb; z += 2) for (let x = c - ta; x <= c + ta; x += 2) if (Math.abs(x - c) === ta || Math.abs(z - hcz) === tb) archColumn(K, x, yt - 1, z, 5);
      K.box(c - ta, yt + 5, hcz - tb, c + ta, yt + 5, hcz + tb, K.m('trim'));
      K.box(c - ta + 1, yt + 6, hcz - tb + 1, c + ta - 1, yt + 6, hcz + tb - 1, K.m('roof'));
      K.box(c - 1, yt, hcz - 1, c + 1, yt, hcz + 1, 'iron_block');
      K.set(c, yt + 1, hcz, A.F.beacon ? 'beacon' : K.b(P.gold || 'gold_block'));
      if (A.F.beacon) K.box(c - ta + 2, yt + 6, hcz - 1, c + ta - 2, yt + 6, hcz + 1, 'air');
      K.district({ key: 'landmark', title: 'Sky Shrine', kind: 'Landmark', box: [c - ta, yt - 1, hcz - tb, c + ta, yt + 7, hcz + tb], items: [pyr.tiers + ' tiers, ' + (pyr.top - gy) + ' blocks high', A.F.beacon ? 'A beacon in the shrine on top' : 'A golden altar in the shrine on top'] });
      // plumed serpents guard the entrance, their heads looking down the avenue
      const serpM = { body: 'wall', belly: 'gold', crest: 'trim', eye: P.ground === 'basalt' ? 'shroomlight' : 'glowstone' };
      for (const sd of [-1, 1]) {
        const sx = c + sd * 9, sz = ez + 7;
        ornSerpent(K, sx, gy + 1, sz, Object.assign({ H: Math.round(12 + 8 * s), R: Math.round(3 + 1.5 * s), r: 1.6 + 0.8 * s, turns: 1.1, a0: sd > 0 ? 0 : Math.PI, look: Math.PI / 2 }, serpM));
      }
      K.district({ key: 'plot', title: 'Serpent Gate', kind: 'Statues', box: [c - 16, gy, ez + 1, c + 16, gy + 30, ez + 14], items: ['Two plumed serpents coiled either side of the grand entrance'] });
      for (const sd of [-1, 1]) ornBrazier(K, c + sd * 5, gy + 1, ez + 3, { h: 3 });
      // avenue: columns, pools and obelisks
      const aLen = Math.min(g.sz - ez - 10, Math.round(30 + 22 * s));
      for (let z = ez + 3; z <= ez + aLen; z++) for (let x = c - 11; x <= c + 11; x++) {
        const ax = Math.abs(x - c);
        K.set(x, gy, z, ax <= 3 ? K.m('path') : ax >= 5 && ax <= 8 ? 'water' : K.m('plaza'));
        if (ax === 4 || ax === 9) K.set(x, gy, z, K.m('trim'));
      }
      for (let z = ez + 5; z <= ez + aLen; z += 6) for (const x of [c - 10, c + 10]) { archColumn(K, x, gy, z, 6); K.lantern(x, gy + 8, z); }
      archObelisk(K, c - 7, gy + 1, ez + aLen - 2, Math.round(14 + 10 * s), P.gold || 'gold_block');
      archObelisk(K, c + 7, gy + 1, ez + aLen - 2, Math.round(14 + 10 * s), P.gold || 'gold_block');
      // colossal carved heads facing the avenue, and a gate arch where it begins
      const HR = Math.round(4 + 2.4 * s), crown = { jungle: 'band', desert: 'hat', mesa: 'band', basalt: 'horns' }[P.ground] || 'band';
      const heads = [];
      for (let z = ez + 12, i = 0; z + HR * 2 < ez + aLen - 4 && i < (A.size === 'medium' ? 2 : 4); z += Math.round(HR * 3.6), i++) for (const sd of [-1, 1]) {
        const x = c + sd * (13 + Math.ceil(HR * 1.6)), E = Math.ceil(HR * 1.6) + 2;
        if (x - E < 3 || x + E > g.sx - 4) continue;
        flatten(K, G, x - E, z - E, x + E, z + E, gy, K.r('plaza'));
        ornHead(K, x, gy + 1, z, { R: HR, face: sd > 0 ? 'west' : 'east', crown, hatM: 'roof', glow: P.ground === 'basalt' ? 'shroomlight' : 'glowstone' });
        heads.push([x, z]);
      }
      if (heads.length) K.district({ key: 'plot', title: 'Avenue of Heads', kind: 'Statues', box: [c - 30, gy, ez + 6, c + 30, gy + HR * 5, ez + aLen], items: [heads.length + ' colossal carved heads facing the processional avenue'] });
      if (ez + aLen + 4 < g.sz - 3) ornArch(K, c, gy, ez + aLen + 1, { W: 7, H: Math.round(9 + 3 * s), pier: 3, D: 2, face: 'south' });
      K.lit(c - 12, ez, c + 12, ez + aLen + 2);
      K.district({ key: 'plot', title: 'Processional Avenue', kind: 'Avenue', box: [c - 11, gy, ez + 2, c + 11, gy + 26, ez + aLen], items: ['Columns, twin reflecting pools and a pair of obelisks'] });
      // lesser pyramids and obelisks
      const n2 = Math.round((2 + 2.5 * s) * A.k), placed = [[c - hx - 6, hcz - hz - 6, c + hx + 6, ez + aLen + 6], [c - 32, ez, c + 32, ez + aLen + 6]];
      // an oasis in the sand, a lily lake in the jungle
      for (let k = 0; k < (A.size === 'medium' ? 1 : 2); k++) {
        const oR = Math.round(8 + 4 * s), ox = r.int(oR + 8, g.sx - oR - 9), oz = r.int(oR + 8, g.sz - oR - 9);
        if (placed.some(b => ox + oR + 6 >= b[0] && ox - oR - 6 <= b[2] && oz + oR + 6 >= b[1] && oz - oR - 6 <= b[3])) continue;
        placed.push([ox - oR - 4, oz - oR - 4, ox + oR + 4, oz + oR + 4]);
        const no = makeNoise2(A.seed + ox);
        for (let dz = -oR - 4; dz <= oR + 4; dz++) for (let dx = -oR - 4; dx <= oR + 4; dx++) {
          const q = Math.hypot(dx, dz) / oR + 0.25 * fbm(no, (ox + dx) / 6, (oz + dz) / 6, 2), x = ox + dx, z = oz + dz;
          if (q > 1.35) continue;
          const t = groundAt(G, x, z);
          if (q <= 1) { for (let y = gy - 3; y <= t; y++) K.set(x, y, z, y < gy - 2 ? 'sand' : 'water'); if (q < 0.8 && r.chance(0.06)) K.set(x, gy + 1, z, 'lily_pad'); }
          else { K.set(x, t, z, P.ground === 'jungle' ? 'grass_block' : r.chance(0.5) ? 'grass_block' : 'sand'); if (r.chance(0.07)) treeAt(K.ctx, x, t + 1, z, 'jungle'); else if (r.chance(0.12)) K.setIfAir(x, t + 1, z, r.pick(['fern', 'grass'])); }
        }
        K.district({ key: 'plot', title: P.ground === 'jungle' ? 'Lily Lake' : 'Oasis', kind: 'Water', box: [ox - oR, gy - 3, oz - oR, ox + oR, gy + 8, oz + oR], items: ['A pool ringed with palms'] });
      }
      for (let i = 0, tries = 0; i < n2 && tries < 200 * A.tm; tries++) {
        const h2 = r.int(9, Math.round(12 + 6 * s + 3 * (A.k - 1))), x = r.int(h2 + 6, g.sx - h2 - 7), z = r.int(h2 + 6, g.sz - h2 - 7);
        if (placed.some(b => x + h2 + 4 >= b[0] && x - h2 - 4 <= b[2] && z + h2 + 4 >= b[1] && z - h2 - 4 <= b[3])) continue;
        placed.push([x - h2, z - h2, x + h2, z + h2]);
        flatten(K, G, x - h2 - 2, z - h2 - 2, x + h2 + 2, z + h2 + 2, gy, K.r('plaza'));
        if (r.chance(0.75)) {
          const p2 = archPyramid(K, x, z, h2, h2, gy + 1, { step: r.pick([4, 5]), inset: 2, round: form === 'round' && r.chance(0.5), thick: A.k > 3 ? 2 : 1 });
          const h = archHouse(K, x - 5, z - 5, x + 5, z + 5, gy, 1, 6, 'south', { parapet: false, glass: 'wall' });
          archTunnel(K, x, z + 6, x, z + h2 + 1, gy, 1, 3, K.m('plaza'));
          K.set(x, p2.top, z, K.b(P.gold || 'gold_block'));
          houseDistrict(K, h, archName(r, ['Lesser', 'Queen\'s', 'Scribe\'s', 'Priest\'s'], ['Pyramid', 'Tomb']), 'Pyramid');
        } else {
          for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) archObelisk(K, x + dx, gy + 1, z + dz, Math.round(10 + 8 * s), P.gold || 'gold_block');
          K.district({ key: 'plot', title: 'Obelisk Court', kind: 'Monument', box: [x - 6, gy, z - 6, x + 6, gy + 22, z + 6], items: ['Four obelisks around a court'] });
        }
        K.lit(x - h2 - 3, z - h2 - 3, x + h2 + 3, z + h2 + 3);
        i++;
      }
      K.lit(c - hx - 8, hcz - hz - 8, c + hx + 8, hcz + hz + 8);
      if (P.ground === 'jungle') archNature(K, G, 0.02, ['oak', 'dark_oak', 'azalea'], { flowers: 0.03 });
      else if (P.ground === 'desert' || P.ground === 'mesa') for (let i = 0; i < 160 * s; i++) { const x = r.int(3, g.sx - 4), z = r.int(3, g.sz - 4); if (K.ctx.lit[z * g.sx + x]) continue; const y = groundAt(G, x, z); if (/sand/.test(stName(K.get(x, y, z)))) { K.set(x, y + 1, z, r.chance(0.5) ? 'dead_bush' : 'cactus'); if (K.natural) K.natural[g.idx(x, y + 1, z)] = g.data[g.idx(x, y + 1, z)]; } }
      K.note('The pyramid is ' + (pyr.top - gy) + ' blocks high (' + pyr.tiers + ' tiers) and hides the storage hall inside; walk in through the grand entrance on the south face.');
      return { groundY: gy, ground: G };
    },
  },

  cliffhold: {
    name: 'Mountainside citadel', short: 'Cliffside', family: 'mountain', swatch: ['#7d7f80', '#cfd8dc', '#5d7a3a'],
    blurb: 'A mountain face carved into terraces of houses, with a switchback stair, a waterfall, a summit observatory and a sea-stack lookout. The storage hall is cut into the mountain foot behind a gate arch guarded by giant horned heads.',
    palettes: [
      { base: 'fantasy', P: {} },
      { base: 'organic', P: { wall: [['stone_bricks', 55], ['andesite', 20], ['mossy_stone_bricks', 25]] } },
      { base: 'modern', P: { wall: [['calcite', 50], ['smooth_stone', 30], ['polished_diorite', 20]], frame: 'polished_deepslate', trim: 'polished_deepslate', trimStairs: 'polished_deepslate_stairs', trimSlab: 'polished_deepslate_slab', rail: 'polished_deepslate_wall' } },
    ],
    colossal: { site: 740, k: 60, s: 2.5 },
    sy: s => Math.round(108 + 70 * s),
    names: [['Highcrag', 'Stormwatch', 'Greyspire', 'Eagle\'s', 'Frostpeak', 'Thornwall', 'Skyreach'], ['Hold', 'Citadel', 'Cliffs', 'Ascent']],
    setting: 'cliff',
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 20, Hm = g.sy - gy - 30, ramp = Math.round(36 + 10 * s), zf = Math.round(g.sz * 0.58) + Math.round(Z.hallL * 0.2);
      const G = archGround(K, 'mountain', { base: gy, amp: 3, face: zf, ramp, height: Hm, snowline: gy + Hm - 8, rock: [['stone', 70], ['andesite', 12], ['tuff', 8], ['diorite', 5], ['granite', 5]] });
      const gp = gy + 1;
      const hcz = zf - 1 - (Z.hallL >> 1) + 4;
      flatten(K, G, c - (Z.hallW >> 1) - 26, zf - 2, c + (Z.hallW >> 1) + 26, Math.min(g.sz - 4, zf + 34), gp, K.r('plaza'));
      const hall = archHall(K, c, hcz, gp, { key: 'fantasy', title: archName(r, ['Mountain', 'Stone', 'Deep', 'Crag'], ['Vault', 'Storehall', 'Treasury']) });
      hallApron(K, hall, 10, 3, gp, K.m('path'));
      // terraces stepped up the face, linked by switchback stairs cut into the rock
      const big = A.size === 'colossal', fhT = 13, D = big ? 25 : 11, terr = [];
      const capY = new Int16Array(g.sx * g.sz).fill(-1);
      const zFaceAt = y => Math.round(zf - ramp * clamp((y - gy) / Hm, 0, 1));
      const rT = 5, xT = Math.max(12, hall.box[0] - rT - 6), x0 = Math.max(6, xT - rT - 2);
      const pots = ['potted_red_tulip', 'potted_fern', 'potted_azalea_bush', 'potted_oak_sapling'];
      for (let ly = hall.top + 4, i = 0; ly < gy + Hm - 14; ly += fhT, i++) {
        const zF = zFaceAt(ly), front = zF + 3, back = zF - D;
        const span = Math.round((50 + 50 * s * r.next() + 20 * s) * A.k), x1 = Math.min(g.sx - 10, x0 + span);
        for (let z = back; z <= front; z++) for (let x = x0; x <= x1; x++) {
          K.set(x, ly, z, z === front ? K.m('trim') : K.m('plaza'));
          for (let y = ly + 1; y <= ly + 8; y++) K.set(x, y, z, 'air');
          if (z === front) K.set(x, ly + 1, z, K.b(baseName(P.rail)));
        }
        for (let x = x0; x <= x1; x += 6) for (let y = ly - 1; y >= ly - 3; y--) K.setIfAir(x, y, front, K.m('trim'));
        // a masonry retaining wall faces the rock at the back of the terrace
        for (let x = x0; x <= x1; x++) for (let y = ly + 1; y <= ly + 9; y++) for (let z = back - 2; z <= back - 1; z++) if (!K.air(x, y, z)) K.set(x, y, z, y === ly + 9 ? K.m('trim') : K.m('wall'));
        // the stair up to the next terrace, at the west end on even terraces and the east end on odd ones
        const west = i % 2 === 0, dir = west ? 1 : -1, sa = west ? x0 + 1 : x1 - 1;
        const stairX = [Math.min(sa, sa + dir * (fhT + 1)), Math.max(sa, sa + dir * (fhT + 1))];
        const zs = back + 1;
        for (let k = 0; k < fhT; k++) {
          const x = sa + dir * k, y = ly + 1 + k;
          for (let z = zs; z <= zs + 2; z++) {
            for (let yy = ly + 1; yy < y; yy++) K.set(x, yy, z, K.m('found'));
            K.set(x, y, z, k === fhT - 1 ? K.m('plaza') : stairsSt(baseName(P.trimStairs), west ? 'east' : 'west'));
            for (let yy = y + 1; yy <= y + 4; yy++) K.set(x, yy, z, 'air');
          }
        }
        // houses in the back wall, clear of the stair
        const notes = [];
        for (let x = x0 + 3; x + 13 <= x1 - 1; x += 16) {
          if (x + 13 >= stairX[0] - 1 && x <= stairX[1] + 1) continue;
          const two = r.chance(0.3 + 0.12 * A.k);
          const h = archHouse(K, x, back - 13, x + 13, back - 1, ly, two ? 2 : 1, 6, 'south', { parapet: false });
          notes.push(...h.notes);
          if (two) for (let xx = x + 1; xx <= x + 12; xx++) { K.set(xx, ly + 6, back, K.m('trim')); K.set(xx, ly + 6, back + 1, K.m('trim')); K.setIfAir(xx, ly + 7, back + 1, K.b(baseName(P.rail))); }
          for (let xx = x + 2; xx <= x + 11; xx += 4) K.setIfAir(xx, ly + 1, front - 1, r.pick(pots));
        }
        // on the colossal size the terraces are streets, with a second row of houses along the outer edge
        if (big) for (let x = x0 + 5; x + 12 <= x1 - 1; x += 15) {
          if (x + 12 >= stairX[0] - 1 && x <= stairX[1] + 1) continue;
          const h = archHouse(K, x, front - 13, x + 11, front - 3, ly, 1, 6, 'north', { parapet: false });
          notes.push(...h.notes);
        }
        for (let x = x0 + 4; x <= x1 - 2; x += 9) if (x < stairX[0] - 1 || x > stairX[1] + 1) lampPost(K.ctx, P, 'post', x, ly + 1, front - 1);
        terr.push({ ly, x0, x1, zFace: zF, front, back, notes, sa, dir, zs });
        K.lit(x0 - 2, back - 15, x1 + 2, front + 2);
        for (let z = Math.max(0, back - 15); z <= Math.min(g.sz - 1, front + 2); z++) for (let x = Math.max(0, x0 - 2); x <= Math.min(g.sx - 1, x1 + 2); x++) capY[z * g.sx + x] = Math.max(capY[z * g.sx + x], ly + 14);
      }
      // the stair tower from the plaza to the first terrace
      const ly1 = terr.length ? terr[0].ly : gp + 40, zT = (terr.length ? terr[0].front : zFaceAt(ly1) + 3) + rT + 1;
      const tower = archTower(K, xT, zT, { y0: gp, h: ly1 - gp + 7, r: rT, shape: 'round', windows: 'slit', fh: ly1 - gp, cap: r.pick(['cone', 'crown', 'dome']), rooms: false, doors: ['south'] });
      archDoorway(K, xT, zT, rT, ly1, 'north');
      if (zT + rT < zf + 2) archTunnel(K, xT, zT + rT, xT, zf + 3, gp, 1, 3, K.m('path'));
      towerDistrict(K, tower, 'Cliff Stair', 'Stair tower', ['A spiral stair from the plaza up to the first terrace', 'Switchback stairs cut into the rock lead on up the cliff']);
      terr.forEach((t, i) => K.district({ key: 'wing', title: 'Terrace ' + (i + 1), kind: t.notes.length + ' rooms', box: [t.x0, t.ly, t.back - 13, t.x1, t.ly + 13, t.front], cut: t.ly + 5, items: t.notes.map(n => n.name + ': ' + n.note) }));
      // summit observatory; the last terrace's stair keeps climbing until it comes out on the summit
      const sx = c + r.int(-10, 20), sz = Math.max(14, zf - ramp - 26);
      const sy0 = groundAt(G, sx, sz);
      flatten(K, G, sx - 10, sz - 10, sx + 10, sz + 10, sy0, K.r('plaza'));
      const obs = archTower(K, sx, sz, { y0: sy0, h: 22 + Math.round(14 * s), r: 7, shape: 'oct', windows: 'band', cap: 'dome', glassDome: true, balc: 2, doors: ['south', 'west'] });
      towerDistrict(K, obs, 'Summit Observatory', null, ['A domed observatory on the mountain top']);
      if (terr.length) {
        const T = terr[terr.length - 1];
        let x = T.sa + T.dir * (fhT - 1), y = T.ly + fhT;
        for (let k = 0; k < 60 && x > 4 && x < g.sx - 5; k++, x += T.dir, y++) {
          if (groundAt(G, x, T.zs + 1) <= y) break;
          for (let z = T.zs; z <= T.zs + 2; z++) { K.set(x, y, z, stairsSt(baseName(P.trimStairs), T.dir > 0 ? 'east' : 'west')); for (let yy = y + 1; yy <= y + 4; yy++) K.set(x, yy, z, 'air'); }
        }
        archWalk(K, x, T.zs + 1, y, sx, sz + 9, sy0, 1, 'deck');
      }
      // waterfall down the face, east of the terraces
      const wx = Math.min(g.sx - 6, Math.max(...terr.map(t => t.x1), c + 20) + 6);
      for (let y = gy + Hm; y > gp; y--) { let z = zf - ramp - 4; while (z < zf + 4 && !K.air(wx, y, z)) z++; for (let w = 0; w < 3; w++) if (K.air(wx + w, y, z)) K.set(wx + w, y, z, 'water'); }
      K.ell(wx + 1, gp, zf + 6, 6, 2, 4, 'water', { y1: gp });
      // a sea stack with a lookout, linked to a terrace by a rope bridge
      if (terr.length >= 2) {
        const T2 = terr[0], stx = clamp(Math.round((T2.x0 + T2.x1) / 2) + 10, 14, g.sx - 14), stz = Math.min(g.sz - 14, zf + 34 + Math.round(8 * s));
        K.taper(stx, stz, 8, 5, gy - 2, T2.ly, K.r('found'), { wallFn: () => K.b(mixPick(r, [['stone', 60], ['andesite', 20], ['mossy_cobblestone', 20]])) });
        const lk = archTower(K, stx, stz, { y0: T2.ly, h: 14, r: 5, shape: 'round', windows: 'band', cap: 'cone', doors: ['north'] });
        archWalk(K, stx, T2.front + 1, T2.ly, stx, stz - 6, T2.ly, 1, 'rope', { sag: 4 });
        towerDistrict(K, lk, 'Sea-stack Lookout', null, ['A lookout on a rock pillar, reached by a rope bridge from terrace ' + (terr.indexOf(T2) + 1)]);
      }
      // farms on the lowland
      // a lowland village in front of the cliff
      const vpl = archPlacer(K, 6);
      vpl.add(c - (Z.hallW >> 1) - 8, zf - 4, c + (Z.hallW >> 1) + 8, zf + 14);
      vpl.add(xT - rT - 3, zT - rT - 3, xT + rT + 3, zT + rT + 3);
      {
        // a monumental gate before the hall door, flanked by colossal horned heads and braziers
        const [dx0, dz0] = hall.door, RH = Math.round(4 + 3 * s), aH = 8 + Math.round(3 * s);
        const ga = ornArch(K, dx0, gp, dz0 + 3, { W: 7, H: aH, pier: 3, D: 1, face: 'south' });
        K.district({ key: 'plot', title: archName(r, ['Mountain', 'King\'s', 'Storm', 'Giant\'s'], ['Gate', 'Arch', 'Portal']), kind: 'Gate', box: [dx0 - 7, gp, dz0 + 1, dx0 + 7, ga.top, dz0 + 5], items: ['A carved gate arch in front of the storage hall door'] });
        for (const sg of [-1, 1]) {
          const hx = dx0 + sg * (3 + 3 + RH + 5), hz2 = dz0 + RH + 4;
          if (Math.abs(hx - xT) < RH + rT + 6 && Math.abs(hz2 - zT) < RH + rT + 6) continue;
          const hd = ornHead(K, hx, gp, hz2, { R: RH, face: 'south', mat: 'wall', acc: 'trim', plinthM: 'found', glow: baseName(P.light), crown: 'horns' });
          vpl.add(hd.box[0], hd.box[2], hd.box[3], hd.box[5]);
          K.district({ key: 'plot', title: archName(r, ['Mountain', 'Storm', 'Stone', 'Old', 'Frost'], ['King', 'Warden', 'Giant', 'Sentinel']), kind: 'Statue', box: hd.box, items: ['A colossal carved head guarding the gate'] });
        }
        for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) ornBrazier(K, dx0 + sg * 5, gp, dz0 + 8 + k * 6, { h: 3 });
        vpl.add(dx0 - 8, dz0, dx0 + 8, dz0 + 24);
        K.lit(dx0 - 30, dz0, dx0 + 30, dz0 + 40);
      }
      const nV = Math.round(1 + 2.4 * (A.k - 1) + r.int(0, 1));
      for (let i = 0; i < nV; i++) {
        const w = r.pick([13, 15]), at = vpl.find(w, w, 6, zf + 3, g.sx - 6, g.sz - 6, 4);
        if (!at) continue;
        const vy = groundAt(G, at[0] + (w >> 1), at[1] + (w >> 1));
        flatten(K, G, at[0] - 1, at[1] - 1, at[0] + w, at[1] + w, vy, K.r('path'));
        const h = archHouse(K, at[0], at[1], at[0] + w - 1, at[1] + w - 1, vy, r.pick([1, 2]), 6, 'north');
        houseDistrict(K, h, archName(r, ['Mill', 'Smith', 'Shepherd', 'Brewer', 'Mason', 'Weaver'], ['House', 'Cottage', 'Lodge']), 'House');
      }
      const fx = c + (Z.hallW >> 1) + 12;
      if (fx + 16 < g.sx - 4) { const n = cropPatch(K, fx, zf + 8, fx + 16, zf + 24, gp); K.district({ key: 'plot', title: 'Lowland Farm', kind: 'Farm', box: [fx, gp, zf + 8, fx + 16, gp + 3, zf + 24], items: [n + ' crops'] }); K.lit(fx, zf + 8, fx + 16, zf + 24); }
      K.lit(c - (Z.hallW >> 1) - 26, zf - 2, c + (Z.hallW >> 1) + 26, zf + 34);
      archNature(K, G, 0.007, ['spruce', 'oak', 'birch']);
      K.note('The mountain is ' + Hm + ' blocks high with ' + terr.length + ' terraces of houses cut into its face, linked by switchback stairs. Paste it with Replace: All so the rock is carved.');
      return { groundY: gp, ground: G, lightMaxY: (x, z) => capY[z * g.sx + x] >= 0 && Math.hypot(x - sx, z - sz) > 16 ? capY[z * g.sx + x] : 1e9 };
    },
  },

  ocean: {
    name: 'Ocean megabase', short: 'Ocean', family: 'ocean', swatch: ['#2e6f9e', '#e8ebe8', '#57c4c4'],
    blurb: 'A tiered sea citadel with the storage hall inside its walls, turrets and flared spires, an arcaded ring promenade on piers, serpent statues coiling out of the water, sculpted glowing pillars, palm islets and coral reefs, satellite platforms and glass domes on the seabed.',
    palettes: [
      { base: 'modern', P: { wall: 'white_concrete', frame: 'prismarine_bricks', trim: 'dark_prismarine', trimStairs: 'dark_prismarine_stairs', trimSlab: 'dark_prismarine_slab', light: 'sea_lantern', glassBlock: 'light_blue_stained_glass', glass: 'light_blue_stained_glass_pane', found: 'prismarine_bricks', accent: 'prismarine', roof: 'dark_prismarine', floor2: 'smooth_quartz' } },
      { base: 'modern', P: { wall: [['prismarine', 60], ['prismarine_bricks', 40]], accent: 'sea_lantern', frame: 'dark_prismarine', trim: 'prismarine_bricks', trimStairs: 'prismarine_brick_stairs', trimSlab: 'prismarine_brick_slab', light: 'sea_lantern', glassBlock: 'cyan_stained_glass', glass: 'cyan_stained_glass_pane', found: 'dark_prismarine', roof: 'dark_prismarine', floor: 'warped_planks', floor2: 'prismarine_bricks', plaza: [['prismarine_bricks', 60], ['dark_prismarine', 40]] } },
      { base: 'organic', P: { wall: [['spruce_planks', 60], ['stripped_spruce_wood', 40]], accent: 'stripped_spruce_wood', serpent: [['oxidized_cut_copper', 60], ['weathered_cut_copper', 40]], serpentCrest: 'oxidized_copper', serpentSpot: 'sea_lantern', frame: 'stripped_dark_oak_log', trim: 'spruce_planks', light: 'sea_lantern', glassBlock: 'glass', glass: 'glass_pane', found: [['stone_bricks', 60], ['mossy_stone_bricks', 40]], roof: 'dark_oak_planks', plaza: [['spruce_planks', 60], ['dark_oak_planks', 40]], floor2: 'spruce_planks' } },
      { base: 'modern', label: 'atlantis', P: { wall: [['smooth_quartz', 55], ['quartz_bricks', 45]], wall2: 'smooth_sandstone', frame: 'quartz_pillar', trim: 'smooth_quartz', trimStairs: 'smooth_quartz_stairs', trimSlab: 'smooth_quartz_slab', accent: 'warped_planks', roof: [['prismarine_bricks', 70], ['dark_prismarine', 30]], roofStairs: 'prismarine_brick_stairs', light: 'sea_lantern', glassBlock: 'light_blue_stained_glass', glass: 'light_blue_stained_glass_pane', found: [['smooth_sandstone', 60], ['cut_sandstone', 40]], plaza: [['prismarine_bricks', 50], ['prismarine', 30], ['dark_prismarine', 20]], floor2: 'smooth_quartz', rail: 'prismarine_wall', hedge: 'azalea_leaves', serpent: [['warped_wart_block', 45], ['prismarine', 35], ['oxidized_cut_copper', 20]], serpentSpot: 'glowstone', serpentCrest: 'dark_prismarine' } },
    ],
    colossal: { site: 740, k: 44 },
    sy: s => Math.round(150 + 45 * s),
    names: [['Tidewatch', 'Coralis', 'Deepwater', 'Abyssal', 'Saltmarsh', 'Nautilus', 'Pelagos'], ['Station', 'Platform', 'Harbour', 'Atoll']],
    setting: 'lake',
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const sea = 44, n1 = makeNoise2(A.seed + 3);
      const G = archGround(K, 'ocean', { sea, depth: 26, base: sea - 26, shelf: (x, z) => 14 * fbm(n1, x / 40, z / 40, 2) - 4 });
      archSeabed(K, G, 0.02);
      const yd = sea + 3;
      // islets and coral away from the middle
      const Rw0 = Math.round(Math.hypot((Z.hallW >> 1) + 12, (Z.hallL >> 1) + 12)) + 18;
      const islets = ornIslets(K, G, Math.round((3 + 4 * s) * A.kc), (x, z, R) => Math.hypot(x - c, z - c) < Rw0 + R + 26, { maxR: Math.round(10 + 6 * s) });
      ornReef(K, G, Math.round((10 + 16 * s) * A.kc));
      // the podium the citadel stands on: stepped rings down into the sea
      const mz = c - 4, hw = (Z.hallW >> 1) + 12, hl = (Z.hallL >> 1) + 12;
      const bx0 = Math.round(c - Z.hallW / 2), bz0 = Math.round(mz - Z.hallL / 2), pcx = bx0 + (Z.hallW - 1) / 2, pcz = bz0 + (Z.hallL - 1) / 2;
      const qq = (x, z, ex) => Math.pow(Math.abs(x - pcx) / (hw + ex), 4) + Math.pow(Math.abs(z - pcz) / (hl + ex), 4);
      for (let z = Math.floor(pcz - hl - 8); z <= Math.ceil(pcz + hl + 8); z++) for (let x = Math.floor(pcx - hw - 8); x <= Math.ceil(pcx + hw + 8); x++) {
        let top = -1;
        if (qq(x, z, 0) <= 1) top = yd - 1; else if (qq(x, z, 3) <= 1) top = yd - 3; else if (qq(x, z, 6) <= 1) top = sea - 2;
        if (top < 0) continue;
        for (let y = top; y > 0; y--) { const st = stName(K.get(x, y, z)); if (st !== 'air' && st !== 'water' && !/kelp|seagrass|coral|pickle/.test(st)) break; K.set(x, y, z, y >= top - 1 ? K.m('trim') : K.m('found')); }
        if (top === yd - 3) { K.set(x, yd - 2, z, K.b(baseName(P.light))); }
      }
      const hall = archHall(K, c, mz, yd, { key: 'modern', title: archName(r, ['Tidal', 'Harbour', 'Coral', 'Deep'], ['Stores', 'Vaults', 'Treasury']) });
      const cit = ornCitadel(K, hall, { title: archName(r, ['Aquila', 'Tidecrown', 'Pearl', 'Sapphire', 'Leviathan', 'Nereid'], ['Citadel', 'Spire', 'Sanctum', 'Palace']) });
      const Rw = Math.max(cit.rx, cit.rz) + 18 + Math.round(6 * s);
      // arcaded ring walkway on piers, with bridges in from it to the citadel
      ornRingWalk(K, cit.cx, cit.cz, Rw, yd, 2, { bay: 9 });
      K.district({ key: 'plot', title: 'Ring Promenade', kind: 'Walkway', box: [cit.cx - Rw - 3, sea - 6, cit.cz - Rw - 3, cit.cx + Rw + 3, yd + 3, cit.cz + Rw + 3], items: ['An arcaded walkway ' + (2 * Rw + 1) + ' blocks across on piers in the sea'] });
      for (const [dx, dz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
        let ex = cit.cx, ez = cit.cz; while (cit.inS(ex + dx, ez + dz)) { ex += dx; ez += dz; }
        archWalk(K, ex + dx, ez + dz, yd, cit.cx + dx * (Rw - 2), cit.cz + dz * (Rw - 2), yd, 2, 'deck');
        archPiles(K, Math.min(ex, cit.cx + dx * (Rw - 2)) - 2, Math.min(ez, cit.cz + dz * (Rw - 2)) - 2, Math.max(ex, cit.cx + dx * (Rw - 2)) + 2, Math.max(ez, cit.cz + dz * (Rw - 2)) + 2, yd - 1, 4, K.m('frame'));
      }
      // serpent guardians coiled up out of the water between the ring and the citadel
      const nSer = A.size === 'medium' ? 2 : 4;
      for (let i = 0; i < nSer; i++) {
        const a = (i + 0.5) / nSer * Math.PI * 2 + (nSer === 2 ? Math.PI / 4 : 0), dd = Rw + Math.round(10 + 3 * s);
        const sx = Math.round(cit.cx + Math.cos(a) * dd), sz = Math.round(cit.cz + Math.sin(a) * dd);
        const sb = Math.max(2, groundAt(G, sx, sz));
        const ser = ornSerpent(K, sx, sb, sz, { H: Math.round(sea - sb + 26 + 18 * s), R: Math.round(5 + 2 * s), r: 2.2 + 0.9 * s, turns: 1.4, a0: a + Math.PI, look: a + Math.PI * 0.85, body: 'serpent', belly: 'serpentSpot', crest: 'serpentCrest' });
        K.district({ key: 'plot', title: archName(r, ['Leviathan', 'Tide', 'Deep', 'Storm', 'Coral'], ['Serpent', 'Wyrm', 'Guardian']), kind: 'Statue', box: ser.box, items: ['A serpent statue coiling up out of the sea'] });
      }
      // sculpted pillars with hanging pods, out past the ring
      const nGl = A.size === 'medium' ? 2 : Math.round(2 + 2 * A.kc);
      for (let i = 0, tries = 0; i < nGl && tries < 60; tries++) {
        const a = r.next() * Math.PI * 2, dd = Rw + 14 + r.next() * 30 * s, gx2 = Math.round(cit.cx + Math.cos(a) * dd), gz2 = Math.round(cit.cz + Math.sin(a) * dd);
        if (gx2 < 12 || gz2 < 12 || gx2 > g.sx - 13 || gz2 > g.sz - 13) continue;
        if (islets.some(m => Math.hypot(m[0] - gx2, m[1] - gz2) < m[2] + 10)) continue;
        const gb = Math.max(2, groundAt(G, gx2, gz2));
        const gl = ornGlyph(K, gx2, gb, gz2, { H: Math.round(sea - gb + 34 + 22 * s), w: s > 1 ? 2 : 1, frame: 'serpentCrest', inlay: 'glassBlock', dir: r.int(0, 3) });
        K.district({ key: 'plot', title: 'Tide Pillar', kind: 'Sculpture', box: [gx2 - 20, gb, gz2 - 20, gx2 + 20, gl.top, gz2 + 20], items: ['A sculpted pillar rising out of the sea with glowing pods hung from its arms'] });
        i++;
      }
      // satellites
      const kinds = ['lighthouse', 'habitat', 'harbor', 'farm', 'helipad', 'habitat', 'lab'];
      for (let i = kinds.length - 1; i > 0; i--) { const j = r.int(0, i); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
      kinds.unshift('lighthouse');
      const nS = Math.round((3 + 3.5 * s) * A.m), sats = [];
      for (let i = 0, tries = 0; i < nS && tries < 300 * A.tm; tries++) {
        const a = r.next() * Math.PI * 2, R = Math.round(11 + 3 * s + r.int(0, 3)), d = Rw + R + 12 + r.next() * Math.max(30 * s, g.sx * 0.12 * A.kc);
        const x = Math.round(cit.cx + Math.cos(a) * d), z = Math.round(cit.cz + Math.sin(a) * d);
        if (islets.some(m => Math.hypot(m[0] - x, m[1] - z) < m[2] + R + 4)) continue;
        if (x - R < 4 || z - R < 4 || x + R > g.sx - 5 || z + R > g.sz - 5) continue;
        if (sats.some(o => Math.hypot(o.x - x, o.z - z) < o.R + R + 8)) continue;
        if (Math.abs(x - c) < hw + R + 3 && Math.abs(z - mz) < hl + R + 3) continue;
        const kind = kinds[i % kinds.length];
        archDeck(K, x, yd, z, R, { floor: 'plaza', square: kind === 'harbor' || kind === 'farm' });
        archPiles(K, x - R + 1, z - R + 1, x + R - 1, z + R - 1, yd - 1, 5, K.b(baseName(P.found)));
        sats.push({ x, z, R, kind });
        if (kind === 'lighthouse') {
          const t = archTower(K, x, z, { y0: yd, h: Math.round(38 + 22 * s), r: 5, r1: 4, shape: 'round', windows: 'slit', cap: 'dome', glassDome: true, balc: 4, rooms: false, wallFn: null, wall: 'wall' });
          for (let y = yd + 1; y < t.yT; y++) if ((y - yd) % 10 < 5) for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) { const dd = Math.hypot(dx, dz); if (dd <= 5 + 0.45 && dd > 4.45 && !/glass/.test(K.get(x + dx, y, z + dz)) && !K.air(x + dx, y, z + dz)) K.set(x + dx, y, z + dz, 'red_concrete'); }
          K.box(x - 1, t.yT + 1, z - 1, x + 1, t.yT + 2, z + 1, 'sea_lantern');
          towerDistrict(K, t, 'Lighthouse', null, ['A striped lighthouse with a lantern room']);
        } else if (kind === 'habitat' || kind === 'lab') {
          const t = archTower(K, x, z, { y0: yd, h: Math.round(18 + 14 * s), r: Math.min(R - 3, 8), shape: kind === 'lab' ? 'oct' : 'round', windows: 'band', cap: kind === 'lab' ? 'antenna' : 'garden', balc: 2 });
          towerDistrict(K, t, kind === 'lab' ? 'Marine Lab' : 'Sea Habitat');
        } else if (kind === 'farm') {
          const n = cropPatch(K, x - R + 2, z - R + 2, x + R - 2, z + R - 2, yd);
          K.district({ key: 'plot', title: 'Floating Farm', kind: 'Farm', box: [x - R, yd, z - R, x + R, yd + 3, z + R], items: [n + ' crops'] });
        } else if (kind === 'helipad') {
          for (let dz = -R + 3; dz <= R - 3; dz++) for (let dx = -R + 3; dx <= R - 3; dx++) { const dd = Math.hypot(dx, dz); if (dd > R - 5 && dd <= R - 4) K.set(x + dx, yd, z + dz, 'yellow_concrete'); }
          K.box(x - 3, yd, z - 3, x - 2, yd, z + 3, 'yellow_concrete'); K.box(x + 2, yd, z - 3, x + 3, yd, z + 3, 'yellow_concrete'); K.box(x - 1, yd, z, x + 1, yd, z, 'yellow_concrete');
          K.district({ key: 'pad', title: 'Helipad', kind: 'Pad', box: [x - R, yd, z - R, x + R, yd + 2, z + R], items: ['A landing pad marked with an H'] });
        } else {
          // harbour: piers and a boathouse
          for (let k = -1; k <= 1; k++) { const px = x + k * 6; for (let zz = z + R; zz <= Math.min(g.sz - 3, z + R + 14); zz++) { K.set(px, yd - 1, zz, K.b((P.wood || 'spruce') + '_planks')); K.set(px + 1, yd - 1, zz, K.b((P.wood || 'spruce') + '_planks')); if (zz % 4 === 0) { K.set(px - 1, yd, zz, K.b(baseName(P.fence))); K.set(px - 1, yd + 1, zz, lanternSt(P.lantern, false)); } } }
          const h = archHouse(K, x - 7, z - R + 2, x + 7, z - R + 14, yd, 1, 7, 'south');
          houseDistrict(K, h, 'Harbour House', 'Harbour', ['Three piers for boats']);
        }
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 16);
        i++;
      }
      // covered bridges from the main platform to each satellite
      for (const o of sats) {
        const a = Math.atan2(o.z - cit.cz, o.x - cit.cx);
        const sx0 = Math.round(cit.cx + Math.cos(a) * (Rw + 2)), sz0 = Math.round(cit.cz + Math.sin(a) * (Rw + 2));
        archWalk(K, sx0, sz0, yd, Math.round(o.x - Math.cos(a) * (o.R - 1)), Math.round(o.z - Math.sin(a) * (o.R - 1)), yd, 1, r.chance(0.5) ? 'covered' : 'deck');
      }
      // seabed domes and an elevator tube
      const nD = Math.round((1 + 1.6 * s) * A.m), domes = [];
      for (let i = 0, tries = 0; i < nD && tries < 200 * A.tm; tries++) {
        const R = Math.round(10 + 5 * s + r.int(0, 3)), x = r.int(R + 4, g.sx - R - 5), z = r.int(R + 4, g.sz - R - 5);
        if (Math.abs(x - c) < hw + R + 2 && Math.abs(z - mz) < hl + R + 2) continue;
        if (sats.some(o => Math.hypot(o.x - x, o.z - z) < o.R + R + 4) || domes.some(o => Math.hypot(o.x - x, o.z - z) < o.R + R + 6)) continue;
        const yb = Math.min(sea - R - 3, Math.max(4, ...[[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]].map(([dx, dz]) => groundAt(G, x + dx, z + dz))));
        if (yb < 4) continue;
        K.box(x - R, yb, z - R, x + R, yb, z + R, 'air');
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dz) <= R + 0.45) { K.set(x + dx, yb, z + dz, K.m('plaza')); for (let y = yb - 1; y > yb - 6 && y > 0; y--) if (/water|kelp|seagrass|coral/.test(K.get(x + dx, y, z + dz))) K.set(x + dx, y, z + dz, K.m('found')); }
        K.ell(x, yb, z, R, R, R, K.m('glassBlock'), { thick: 1.6, inner: 'air', y0: yb + 1, wallFn: (xx, yy, zz) => ((xx - x) % 5 === 0 || (zz - z) % 5 === 0) ? K.m('frame') : K.m('glassBlock') });
        const what = i % 2 ? 'garden' : 'farm';
        if (what === 'farm') cropPatch(K, x - Math.round(R * 0.6), z - Math.round(R * 0.6), x + Math.round(R * 0.6), z + Math.round(R * 0.6), yb);
        else for (let k = 0; k < 4; k++) treeAt(K.ctx, x + r.int(-R + 5, R - 5), yb + 1, z + r.int(-R + 5, R - 5), r.pick(['azalea', 'oak', 'birch']));
        // elevator: a glass tube with a spiral stair up to a deck at the surface
        const ex = x, ez = z, ytop = yd;
        K.cyl(ex, ez, 3, yb + R - 1, ytop, K.m('glassBlock'), { thick: 1, inner: 'air' });
        spiralStair(K.ctx, ex, ez, yb, ytop, baseName(P.trimStairs), K.m('floor2'), K.b(baseName(P.frame)));
        archDeck(K, ex, ytop, ez, 5, { floor: 'plaza' });
        archDoorway(K, ex, ez, 3, ytop, 'north');
        const nearest = sats.concat([{ x: c, z: mz, R: Math.min(hw, hl) }]).reduce((b, o) => Math.hypot(o.x - ex, o.z - ez) - o.R < Math.hypot(b.x - ex, b.z - ez) - b.R ? o : b);
        const a2 = Math.atan2(nearest.z - ez, nearest.x - ex);
        archWalk(K, Math.round(ex + Math.cos(a2) * 5), Math.round(ez + Math.sin(a2) * 5), ytop, Math.round(nearest.x - Math.cos(a2) * (nearest.R - 1)), Math.round(nearest.z - Math.sin(a2) * (nearest.R - 1)), ytop, 1, 'deck');
        domes.push({ x, z, R });
        K.lit(x - R - 1, z - R - 1, x + R + 1, z + R + 1);
        K.district({ key: 'plot', title: what === 'farm' ? 'Seabed Farm Dome' : 'Seabed Garden Dome', kind: 'Dome', box: [x - R, yb, z - R, x + R, ytop + 2, z + R], cut: yb + 6, items: ['A glass dome on the sea floor, ' + (2 * R + 1) + ' blocks across', 'An elevator tube with a spiral stair up to a deck at the surface'] });
        i++;
      }
      K.note('The base stands in a sea ' + (sea - Array.from(G.top).reduce((m, t) => t > 0 && t < m ? t : m, sea)) + ' blocks deep. Paste it with Replace: All so the water is placed; the seabed domes are dry inside.');
      return { groundY: yd, ground: G };
    },
  },
});

/* ---------- placing footprints without overlaps ---------- */
function archPlacer(K, margin) {
  const rects = [];
  const P = {
    rects,
    add: (x0, z0, x1, z1) => rects.push([x0, z0, x1, z1]),
    free: (x0, z0, x1, z1, gap) => x0 >= margin && z0 >= margin && x1 < K.g.sx - margin && z1 < K.g.sz - margin && !rects.some(b => x0 <= b[2] + gap && x1 >= b[0] - gap && z0 <= b[3] + gap && z1 >= b[1] - gap),
    // try random spots inside [ax0..ax1] x [az0..az1] for a w x d footprint; returns [x0, z0] or null
    find: (w, d, ax0, az0, ax1, az1, gap, tries) => {
      for (let i = 0; i < (tries || 80); i++) {
        const x0 = K.rng.int(ax0, Math.max(ax0, ax1 - w)), z0 = K.rng.int(az0, Math.max(az0, az1 - d));
        if (P.free(x0, z0, x0 + w - 1, z0 + d - 1, gap === undefined ? 4 : gap)) { P.add(x0, z0, x0 + w - 1, z0 + d - 1); return [x0, z0]; }
      }
      return null;
    },
  };
  return P;
}
// a clock face on the side of a tower: axis 'x' faces east/west, 'z' north/south
function archClock(K, x, y, z, axis, R) {
  for (let a = -R - 1; a <= R + 1; a++) for (let b = -R - 1; b <= R + 1; b++) {
    const d = Math.hypot(a, b);
    if (d > R + 0.45) continue;
    const [xx, zz] = axis === 'x' ? [x, z + a] : [x + a, z];
    const hand = (a === 0 && b >= 0 && b <= R - 1) || (b === 0 && a >= 0 && a <= R - 2);
    K.set(xx, y + b, zz, d > R - 0.55 ? K.m('frame') : hand ? 'black_concrete' : (Math.abs(a) === R - 1 && b === 0) || (Math.abs(b) === R - 1 && a === 0) ? 'black_concrete' : 'white_concrete');
  }
}
// a ring corridor (rectangular section) around (cx, cz) at radius RR, width w, height h, floor at y
function archRing(K, cx, cz, RR, w, y, h) {
  const r0 = RR - w / 2, r1 = RR + w / 2, E = Math.ceil(r1) + 1;
  for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > r1 + 0.45 || d < r0 - 0.45) continue;
    const x = cx + dx, z = cz + dz, wall = d > r1 - 0.55 || d < r0 + 0.55;
    const col = Math.round(Math.atan2(dz, dx) * RR) % 6 === 0;
    for (let yy = y; yy <= y + h; yy++) {
      if (yy === y || yy === y + h) K.set(x, yy, z, wall ? K.m('trim') : K.m(yy === y ? 'floor2' : 'roof'));
      else if (wall) K.set(x, yy, z, col || yy === y + 1 ? K.m('frame') : K.m('glassBlock'));
      else K.set(x, yy, z, 'air');
    }
    if (wall && d > r1 - 0.55) K.setIfAir(x, y + h + 1, z, K.b(baseName(K.P.rail)));
  }
  for (let k = 0, n = Math.round(RR * 6.28 / 9); k < n; k++) { const a = k / n * Math.PI * 2; K.set(Math.round(cx + Math.cos(a) * RR), y + h, Math.round(cz + Math.sin(a) * RR), K.b(baseName(K.P.light))); }
  K.lit(cx - E - 2, cz - E - 2, cx + E + 2, cz + E + 2);
}

Object.assign(ARCHETYPES, {
  steampunk: {
    name: 'Steampunk city', short: 'Steampunk', family: 'steam', swatch: ['#9a4a32', '#c87533', '#3a3a3a'],
    blurb: 'A brass citadel holding the storage hall behind a moat and gate, crowned with copper spires and turrets, in a town of boiler towers, a clocktower, gears, pipes and an airship moored to its mast.',
    palettes: [
      { base: 'industrial', P: { wall: [['bricks', 75], ['granite', 10], ['polished_granite', 15]], frame: 'waxed_cut_copper', trim: 'polished_blackstone', trimStairs: 'polished_blackstone_stairs', trimSlab: 'polished_blackstone_slab', roof: 'waxed_weathered_cut_copper', roofStairs: 'waxed_weathered_cut_copper_stairs', roofSlab: 'waxed_weathered_cut_copper_slab', glassBlock: 'brown_stained_glass', glass: 'brown_stained_glass_pane', light: 'shroomlight', copper: 'waxed_cut_copper', rail: 'polished_blackstone_wall' } },
      { base: 'industrial', P: { wall: [['dark_oak_planks', 40], ['bricks', 40], ['stripped_dark_oak_log', 20]], frame: 'waxed_exposed_cut_copper', trim: 'dark_oak_planks', trimStairs: 'dark_oak_stairs', trimSlab: 'dark_oak_slab', roof: 'waxed_oxidized_cut_copper', roofStairs: 'waxed_oxidized_cut_copper_stairs', roofSlab: 'waxed_oxidized_cut_copper_slab', glassBlock: 'orange_stained_glass', glass: 'orange_stained_glass_pane', light: 'glowstone', copper: 'waxed_exposed_cut_copper', rail: 'dark_oak_fence' } },
      { base: 'industrial', P: { wall: [['deepslate_bricks', 60], ['polished_deepslate', 25], ['bricks', 15]], frame: 'waxed_cut_copper', trim: 'polished_deepslate', trimStairs: 'polished_deepslate_stairs', trimSlab: 'polished_deepslate_slab', roof: 'waxed_cut_copper', roofStairs: 'waxed_cut_copper_stairs', roofSlab: 'waxed_cut_copper_slab', glassBlock: 'yellow_stained_glass', glass: 'yellow_stained_glass_pane', light: 'shroomlight', copper: 'waxed_cut_copper', rail: 'polished_deepslate_wall' } },
    ],
    sy: s => Math.round(140 + 86 * s),
    names: [['Cogsworth', 'Brassmoor', 'Gearhaven', 'Steamhollow', 'Ironvale', 'Cinderport', 'Tickwell'], ['Works', 'Town', 'Borough', 'Foundry']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const G = archGround(K, 'plains', { base: gy, amp: 3 });
      const H = Math.round(g.sx * 0.42);
      flatten(K, G, c - H, c - H, c + H, c + H, gy, () => K.m(r.chance(0.7) ? 'path' : 'plaza'));
      const hcz = c - Math.round(Z.hallL * 0.25);
      const hall = archHall(K, c, hcz, gy, { key: 'industrial', title: archName(r, ['Grand', 'Central', 'Union', 'Brass'], ['Depot', 'Stores', 'Exchange']) });
      const cit = ornCitadel(K, hall, { title: archName(r, ['Brass', 'Cogsworth', 'Ironclad', 'Gilded', 'Steamcrown'], ['Exchange', 'Citadel', 'Guildhall', 'Palace']), shape: r.pick(['oct', 'round', 'square']), cap: r.pick(['cupola', 'flare']), turrets: r.pick([4, 6]), moat: true });
      const pl = archPlacer(K, 6);
      pl.add(Math.floor(cit.cx - cit.rx) - 4, Math.floor(cit.cz - cit.rz) - 4, Math.ceil(cit.cx + cit.rx) + 4, Math.ceil(cit.cz + cit.rz) + 8);
      // the clocktower on the square in front of the depot
      const cr = Math.round(6 + 2 * s), ch = Math.round(54 + 46 * s);
      const ctx0 = c + r.int(-8, 8), ctz = Math.ceil(cit.cz + cit.rz) + 10 + cr;
      pl.add(ctx0 - cr - 2, ctz - cr - 2, ctx0 + cr + 2, ctz + cr + 2);
      const clock = archTower(K, ctx0, ctz, { y0: gy, h: ch, r: cr, shape: 'square', windows: 'grid', cap: 'spire', balc: 4, doors: ['north', 'south'] });
      for (const [dx, dz, ax] of [[cr + 1, 0, 'x'], [-cr - 1, 0, 'x'], [0, cr + 1, 'z'], [0, -cr - 1, 'z']]) archClock(K, ctx0 + dx, clock.yT - cr - 2, ctz + dz, ax, cr - 1);
      towerDistrict(K, clock, 'Clocktower', null, ['Four clock faces and a copper spire']);
      // towers around the city
      const n = Math.round((4 + 7 * s) * A.m), towers = [clock];
      for (let i = 0; i < n; i++) {
        const tr = r.int(5, Math.round(6 + 2 * s)), sq = r.chance(0.5);
        const at = pl.find(2 * tr + 5, 2 * tr + 5, c - H + 2, c - H + 2, c + H - 2, c + H - 2, 3);
        if (!at) continue;
        const tx = at[0] + tr + 2, tz = at[1] + tr + 2, th = Math.round(22 + r.next() * 40 * s);
        const t = archTower(K, tx, tz, { y0: gy, h: th, r: tr, shape: sq ? 'square' : 'round', windows: sq ? 'grid' : 'band', cap: r.pick(['dome', 'deck', 'cone', 'antenna', 'dome']), balc: r.pick([2, 3, 0]), doors: ['south', 'north'] });
        towers.push(t);
        towerDistrict(K, t, archName(r, ['Boiler', 'Brass', 'Copper', 'Valve', 'Piston', 'Gauge', 'Coal'], ['Tower', 'House', 'Works', 'Hall']));
        // a gear on one side
        const gyr = gy + Math.round(th * 0.55);
        if (r.chance(0.7)) gear(K, tx + (sq ? tr + 1 : Math.round(tr + 0.6)), gyr, tz, Math.min(5, tr - 1), 'x', K.b(baseName(P.copper)));
        // a chimney
        if (r.chance(0.6)) smokestack(K.ctx, P, tx + (tr > 5 ? 2 : 0), tz - (tr > 5 ? 2 : 0), 1, t.yT + 1, r.int(6, 12), [['bricks', 80], ['polished_blackstone_bricks', 20]], null);
      }
      // pipes and catwalks between neighbouring towers
      for (let i = 1; i < towers.length; i++) {
        const a = towers[i], b = towers.slice(0, i).reduce((m, t) => Math.hypot(t.cx - a.cx, t.cz - a.cz) < Math.hypot(m.cx - a.cx, m.cz - a.cz) ? t : m);
        const dist = Math.hypot(b.cx - a.cx, b.cz - a.cz);
        if (dist > 60) continue;
        const yy = Math.min(a.yT, b.yT) - 4;
        K.limb([[a.cx, yy - 3, a.cz], [(a.cx + b.cx) / 2, yy + 3, (a.cz + b.cz) / 2], [b.cx, yy - 3, b.cz]], 1, 1, K.b(baseName(P.copper)));
        const lv = a.levels.filter(y => b.levels.includes(y) && y > gy + 6);
        if (lv.length) archWalk(K, a.cx, a.cz, lv[lv.length - 1], b.cx, b.cz, lv[lv.length - 1], 1, 'deck');
      }
      // the airship and its mooring mast
      const RX = Math.round(16 + 10 * s), RY = Math.round(7 + 3 * s), ay = g.sy - RY - 6;
      const ax = clamp(c + r.int(-20, 20), RX + 6, g.sx - RX - 7), az = clamp(hall.box[2] - 6, RY + 6, g.sz - RY - 7);
      const stripe = r.pick(['red_wool', 'brown_wool', 'orange_wool']);
      K.ell(ax, ay, az, RX, RY, RY, null, { thick: 1.6, wallFn: (x, y, z) => (Math.abs(x - ax) % 8 < 2 ? K.b(stripe) : K.b('white_wool')) });
      const gy0 = ay - RY - 8, gl = Math.round(RX * 0.55);
      K.box(ax - gl, gy0, az - 3, ax + gl, gy0, az + 3, K.b((P.wood || 'dark_oak') + '_planks'));
      for (let x = ax - gl; x <= ax + gl; x++) for (const z of [az - 3, az + 3]) { K.set(x, gy0 + 1, z, K.m('trim')); K.set(x, gy0 + 2, z, x % 3 === 0 ? K.m('frame') : K.m('glassBlock')); K.set(x, gy0 + 3, z, K.m('trim')); }
      for (let z = az - 3; z <= az + 3; z++) for (const x of [ax - gl, ax + gl]) { K.set(x, gy0 + 1, z, K.m('trim')); K.set(x, gy0 + 2, z, K.m('glassBlock')); K.set(x, gy0 + 3, z, K.m('trim')); }
      K.box(ax - gl, gy0 + 4, az - 3, ax + gl, gy0 + 4, az + 3, K.m('roof'));
      for (const [dx, dz] of [[-gl, -3], [gl, -3], [-gl, 3], [gl, 3], [0, -3], [0, 3]]) for (let y = gy0 + 5; y < ay - RY + 1; y++) K.setIfAir(ax + dx, y, az + dz, K.b(baseName(P.fence)));
      gear(K, ax - RX - 2, ay, az, 3, 'x', K.b(baseName(P.copper)));
      for (const sgn of [-1, 1]) K.box(ax - RX + 2, ay - 1, az + sgn * (RY + 1), ax - RX + 6, ay + 1, az + sgn * (RY + 3), K.m('roof'));
      K.district({ key: 'landmark', title: archName(r, ['The', 'HMS', 'SS'], ['Zephyr', 'Brass Gull', 'Dauntless', 'Vagabond', 'Aurora']), kind: 'Airship', box: [ax - RX - 3, gy0, az - RY - 3, ax + RX, ay + RY, az + RY + 3], items: ['A ' + (2 * RX + 1) + '-block airship with a gondola cabin, moored over the depot', 'Reach it by the mooring mast'] });
      // mast
      const mx = ax + gl + 6, mz = az;
      const mast = archTower(K, mx, mz, { y0: gy, h: gy0 - gy, r: 3, shape: 'square', windows: 'slit', cap: 'deck', rooms: false, doors: ['south'] });
      archWalk(K, mx - 3, mz, gy0, ax + gl, az, gy0, 1, 'deck');
      towerDistrict(K, mast, 'Mooring Mast', null, ['A stair up to the airship gondola']);
      // street lamps
      for (let z = c - H + 4; z <= c + H - 4; z += 12) for (let x = c - H + 4; x <= c + H - 4; x += 12) if (K.air(x, gy + 1, z) && K.air(x, gy + 4, z)) lampPost(K.ctx, P, 'street', x, gy + 1, z);
      K.lit(c - H, c - H, c + H, c + H);
      archNature(K, G, 0.006, ['oak', 'dark_oak']);
      K.note(towers.length + ' towers and a clocktower ' + ch + ' blocks high, linked by catwalks and copper pipes; the airship floats above the depot.');
      return { groundY: gy, ground: G };
    },
  },

  alien: {
    name: 'Alien hive', short: 'Alien', family: 'alien', swatch: ['#a77bb5', '#e9f0b0', '#2b1f35'],
    blurb: 'Curved glowing spires, tentacles coiling out of the ground, glyph pillars with hanging pods, bulb pods on stalks joined by tendril tubes, floating rings and crystal fields. The storage hall is sealed inside a giant pod.',
    palettes: [
      { base: 'fantasy', P: { wall: [['purpur_block', 60], ['purpur_pillar', 15], ['end_stone_bricks', 25]], trim: 'end_stone_bricks', trimStairs: 'end_stone_brick_stairs', trimSlab: 'end_stone_brick_slab', frame: 'purpur_pillar', floor: 'end_stone_bricks', floor2: 'purpur_block', roof: 'purpur_block', glassBlock: 'magenta_stained_glass', glass: 'magenta_stained_glass_pane', light: 'sea_lantern', glow: 'sea_lantern', rail: 'end_stone_brick_wall', plaza: [['end_stone_bricks', 60], ['purpur_block', 40]], ground: 'end' } },
      { base: 'modern', P: { wall: [['prismarine', 50], ['dark_prismarine', 30], ['prismarine_bricks', 20]], trim: 'dark_prismarine', trimStairs: 'dark_prismarine_stairs', trimSlab: 'dark_prismarine_slab', frame: 'warped_hyphae', floor: 'warped_planks', floor2: 'prismarine_bricks', roof: 'dark_prismarine', glassBlock: 'cyan_stained_glass', glass: 'cyan_stained_glass_pane', light: 'sea_lantern', glow: 'shroomlight', rail: 'prismarine_wall', plaza: [['prismarine_bricks', 60], ['dark_prismarine', 40]], ground: 'warped' } },
      { base: 'fantasy', P: { wall: [['red_nether_bricks', 50], ['crimson_hyphae', 25], ['nether_wart_block', 25]], trim: 'red_nether_bricks', trimStairs: 'red_nether_brick_stairs', trimSlab: 'red_nether_brick_slab', frame: 'crimson_hyphae', floor: 'crimson_planks', floor2: 'red_nether_bricks', roof: 'nether_wart_block', glassBlock: 'red_stained_glass', glass: 'red_stained_glass_pane', light: 'shroomlight', glow: 'shroomlight', rail: 'red_nether_brick_wall', plaza: [['red_nether_bricks', 50], ['nether_bricks', 50]], fence: 'crimson_fence', wood: 'crimson', ground: 'crimson' } },
    ],
    sy: s => Math.round(112 + 76 * s),
    names: [['Xyl', 'Vor', 'Ky\'tha', 'Zarn', 'Oolu', 'Thrix', 'Qeth'], ['Hive', 'Spires', 'Nexus', 'Colony', 'Bloom']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const surf = { end: 'end_stone', warped: [['warped_nylium', 80], ['warped_wart_block', 20]], crimson: [['crimson_nylium', 80], ['nether_wart_block', 20]] }[P.ground];
      const sub = { end: 'end_stone', warped: 'netherrack', crimson: 'netherrack' }[P.ground];
      const G = archGround(K, 'plains', { base: gy, amp: 5, surface: surf, sub, rock: P.ground === 'end' ? 'end_stone' : [['netherrack', 70], ['blackstone', 30]] });
      const hcz = c - Math.round(Z.hallL * 0.15);
      flatten(K, G, c - (Z.hallW >> 1) - 16, hcz - (Z.hallL >> 1) - 12, c + (Z.hallW >> 1) + 16, hcz + (Z.hallL >> 1) + 22, gy, K.r('plaza'));
      const hall = archHall(K, c, hcz, gy, { key: 'modern', title: archName(r, ['Brood', 'Core', 'Seed', 'Heart'], ['Chamber', 'Vault', 'Hoard']) });
      // the pod around the hall
      const prx = (Z.hallW >> 1) + 14, prz = (Z.hallL >> 1) + 10, pry = 44;
      K.ell(c, gy, hcz, prx, pry, prz, null, { thick: 2, pow: 4, y0: gy + 1, wallFn: (x, y, z) => (y - gy) % 9 < 2 ? K.m('glassBlock') : (y - gy) % 9 === 2 ? K.b(baseName(P.glow)) : K.m('wall') });
      archTunnel(K, c, hall.door[1] + 1, c, hcz + prz + 2, gy, 2, 5, K.m('plaza'));
      K.limb([[c, gy + pry - 3, hcz], [c + 4, gy + pry + 12, hcz + 2], [c - 2, gy + pry + 26, hcz]], 4, 0.6, ARCH_GLOW(K, 5, P.glow, 'wall'));
      K.district({ key: 'landmark', title: 'Mother Pod', kind: 'Pod', box: [c - prx, gy, hcz - prz, c + prx, gy + pry + 26, hcz + prz], items: ['A sealed shell around the storage hall, banded with glass and light', 'Enter by the tunnel on the south side'] });
      const pl = archPlacer(K, 8);
      pl.add(c - prx - 4, hcz - prz - 4, c + prx + 4, hcz + prz + 24);
      // curved spires
      const nS = Math.round((3 + 5 * s) * A.m);
      for (let i = 0; i < nS; i++) {
        const R = r.int(4, Math.round(6 + 2 * s)), at = pl.find(2 * R + 3, 2 * R + 3, 8, 8, g.sx - 8, g.sz - 8, 6);
        if (!at) continue;
        const x = at[0] + R + 1, z = at[1] + R + 1, h = Math.round(40 + r.next() * 70 * s), a = r.next() * Math.PI * 2, bend = r.int(4, 14);
        K.limb([[x, gy - 2, z], [x + Math.cos(a) * bend * 0.3, gy + h * 0.45, z + Math.sin(a) * bend * 0.3], [x + Math.cos(a) * bend, gy + h * 0.8, z + Math.sin(a) * bend], [x + Math.cos(a) * bend * 0.6, gy + h, z + Math.sin(a) * bend * 0.6]], R, 0.6, ARCH_GLOW(K, 7, P.glow, 'wall'));
        if (r.chance(0.5)) K.torus(Math.round(x + Math.cos(a) * bend * 0.3), gy + Math.round(h * 0.5), Math.round(z + Math.sin(a) * bend * 0.3), R + 4, 1, K.m('trim'));
        K.lit(x - R - 4, z - R - 4, x + R + 4, z + R + 4);
      }
      // tentacle serpents rising out of the ground
      const nTen = A.size === 'medium' ? 2 : Math.round(2 + 1.5 * A.kc);
      for (let i = 0; i < nTen; i++) {
        const R = Math.round(5 + 2 * s), at = pl.find(2 * R + 11, 2 * R + 11, 8, 8, g.sx - 8, g.sz - 8, 6);
        if (!at) continue;
        const x = at[0] + R + 5, z = at[1] + R + 5, a = r.next() * Math.PI * 2;
        const ser = ornSerpent(K, x, gy - 1, z, { H: Math.round(30 + 30 * s), R, r: 2 + 0.8 * s, turns: 1.6, a0: a, look: a + Math.PI, body: 'wall', belly: 'glow', crest: 'trim', eye: baseName(P.glow) });
        K.lit(x - R - 6, z - R - 6, x + R + 6, z + R + 6);
        K.district({ key: 'plot', title: archName(r, ['Xel', 'Vor', 'Thrix', 'Oolu'], ['Tendril', 'Coil', 'Feeler']), kind: 'Sculpture', box: ser.box, items: ['A glowing tentacle coiling up out of the ground'] });
      }
      // glyph pillars with pods hung from their arms
      const nGl = Math.round((2 + 2 * s) * A.m);
      for (let i = 0; i < nGl; i++) {
        const H = Math.round(36 + 30 * s * r.next() + 10 * s), span = Math.round(H * 0.5) + 6, at = pl.find(span, span, 8, 8, g.sx - 8, g.sz - 8, 4);
        if (!at) continue;
        const x = at[0] + (span >> 1), z = at[1] + (span >> 1), y = groundAt(G, x, z);
        const gl = ornGlyph(K, x, y, z, { H, w: s > 1 ? 2 : 1, frame: 'frame', inlay: 'glassBlock', glow: baseName(P.glow), podM: 'wall', dir: r.int(0, 3) });
        K.lit(at[0], at[1], at[0] + span, at[1] + span);
        K.district({ key: 'plot', title: archName(r, ['Signal', 'Lumen', 'Glyph', 'Beacon'], ['Pillar', 'Spire', 'Totem']), kind: 'Sculpture', box: [at[0], y, at[1], at[0] + span, gl.top, at[1] + span], items: ['A sculpted pillar with glowing pods hung from its arms'] });
      }
      // pods on stalks
      const pods = [], nP = Math.round((3 + 3 * s) * A.m);
      for (let i = 0; i < nP; i++) {
        const R = r.int(9, Math.round(10 + 3 * s)), at = pl.find(2 * R + 3, 2 * R + 3, 8, 8, g.sx - 8, g.sz - 8, 8);
        if (!at) continue;
        const x = at[0] + R + 1, z = at[1] + R + 1, yb = gy + r.int(14, Math.round(18 + 22 * s)), yc = yb + R;
        K.cyl(x, z, 2.6, gy, yb + 3, K.m('frame'), { thick: 1, inner: 'air' });
        K.ell(x, yc, z, R, Math.round(R * 0.8), R, null, { thick: 1.6, inner: 'air', wallFn: (xx, yy) => Math.abs(yy - yc - 1) <= 1 ? K.m('glassBlock') : K.m('wall') });
        const yf = yb + 4;
        for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dz) <= R - 1.5 && K.air(x + dx, yf, z + dz)) K.set(x + dx, yf, z + dz, K.m('floor'));
        const path = spiralStair(K.ctx, x, z, gy, yf, baseName(P.trimStairs), K.m('floor2'), K.b(baseName(P.frame)));
        openAbove(K.ctx, path, yf);
        reserve(K.ctx, x - 2, yf + 1, z - 2, x + 2, yf + 3, z + 2);
        archDoorway(K, x, z, 2.6, gy, 'south');
        const a2 = Math.floor((R - 1) * 0.7) - 1, notes = [];
        const n1 = furnish(K, x - a2, z - a2, x + a2, z + a2, yf, 6, 'south');
        if (n1) notes.push(n1.name + ': ' + n1.note);
        for (const [ox, oz] of [[0, 4], [4, 0], [-4, 0]]) K.set(x + ox, yf + Math.round(R * 0.8) + 3, z + oz, K.b(baseName(P.light)));
        pods.push({ x, z, R, yf });
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
        K.district({ key: 'tower', title: archName(r, ['Spore', 'Bulb', 'Seed', 'Egg', 'Lumen'], ['Pod', 'Bloom', 'Cell']), kind: 'Pod', box: [x - R, gy, z - R, x + R, yc + R, z + R], cut: yf + 5, items: ['A bulb on a stalk with a spiral stair inside'].concat(notes), levels: [{ label: 'Stalk', y: gy, cut: gy + 5 }, { label: 'Pod', y: yf, cut: yf + 5 }] });
      }
      // tendril tubes between pods
      for (let i = 1; i < pods.length; i++) {
        const a = pods[i], b = pods[i - 1], ang = Math.atan2(b.z - a.z, b.x - a.x);
        const p0 = [a.x + Math.cos(ang) * (a.R - 2), a.yf + 2, a.z + Math.sin(ang) * (a.R - 2)], p1 = [b.x - Math.cos(ang) * (b.R - 2), b.yf + 2, b.z - Math.sin(ang) * (b.R - 2)];
        K.tube(p0, p1, 2.6, K.m('wall'), { thick: 1.2, inner: 'air', wallFn: (x, y, z, t) => Math.round(t * 40) % 5 === 0 ? K.b(baseName(P.glow)) : K.m('wall') });
        const len = Math.round(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]));
        for (let k = 0; k <= len; k++) { const t = k / Math.max(1, len), x = Math.round(p0[0] + (p1[0] - p0[0]) * t), z = Math.round(p0[2] + (p1[2] - p0[2]) * t), y = Math.round(p0[1] + (p1[1] - p0[1]) * t) - 2; for (let w = -1; w <= 1; w++) K.set(x + (Math.abs(Math.sin(ang)) > 0.5 ? w : 0), y, z + (Math.abs(Math.sin(ang)) > 0.5 ? 0 : w), K.m('floor2')); }
      }
      // floating rings, half-buried arches, crystals
      for (let i = 0; i < Math.round(1 + 2 * s); i++) { const R = r.int(10, 18), x = r.int(R + 8, g.sx - R - 8), z = r.int(R + 8, g.sz - R - 8); K.torus(x, gy + r.int(45, Math.round(50 + 30 * s)), z, R, 1.5, K.m('trim'), { axis: r.pick(['x', 'z']), wallFn: (xx, yy) => yy % 4 === 0 ? K.b(baseName(P.glow)) : K.m('trim') }); }
      for (let i = 0; i < Math.round(2 + 3 * s); i++) { const R = r.int(8, 14), at = pl.find(2 * R + 1, 5, 8, 8, g.sx - 8, g.sz - 8, 3); if (!at) continue; K.torus(at[0] + R, gy, at[1] + 2, R, 2, K.m('wall'), { axis: 'z', half: true, wallFn: (xx, yy) => yy % 6 === 0 ? K.b(baseName(P.glow)) : K.m('wall') }); K.lit(at[0], at[1] - 2, at[0] + 2 * R, at[1] + 6); }
      for (let i = 0; i < Math.round(10 + 16 * s); i++) {
        const x = r.int(6, g.sx - 7), z = r.int(6, g.sz - 7);
        if (!pl.free(x - 3, z - 3, x + 3, z + 3, 0)) continue;
        const y = groundAt(G, x, z);
        if (r.chance(0.5)) ornCrystal(K, x, y, z, { H: r.int(7, Math.round(10 + 8 * s)), shell: baseName(P.glassBlock), core: 'amethyst_block', glow: baseName(P.glow) });
        else for (let k = 0; k < r.int(3, 6); k++) K.limb([[x, y - 1, z], [x + r.int(-4, 4), y + r.int(4, 11), z + r.int(-4, 4)]], 1.6, 0.5, 'amethyst_block');
        K.lit(x - 6, z - 6, x + 6, z + 6);
      }
      K.lit(c - prx - 4, hcz - prz - 4, c + prx + 4, hcz + prz + 24);
      K.note('An alien hive of ' + pods.length + ' pods on stalks and ' + nS + ' glowing spires. The storage hall is sealed inside the Mother Pod.');
      return { groundY: gy, ground: G };
    },
  },

  mushroom: {
    name: 'Mushroom realm', short: 'Mushrooms', family: 'organic', swatch: ['#b23a32', '#ece6d6', '#5d7a3a'],
    blurb: 'A crown of giant mushrooms on a mossy hill, with a great toadstool on top, gill lights and hanging pods. The storage hall is under the hill, with spore towers, fairy rings and toadstool lamps around it.',
    palettes: [
      { base: 'organic', P: { cap: 'red_mushroom_block', stem: 'mushroom_stem', spot: 'mushroom_stem', light: 'shroomlight' } },
      { base: 'organic', P: { cap: 'brown_mushroom_block', stem: 'mushroom_stem', spot: 'brown_mushroom_block', light: 'shroomlight', wood: 'dark_oak', fence: 'dark_oak_fence', floor: 'dark_oak_planks' } },
      { base: 'organic', P: { cap: 'warped_wart_block', stem: 'warped_stem', spot: 'shroomlight', light: 'shroomlight', wood: 'warped', fence: 'warped_fence', floor: 'warped_planks', trim: 'warped_planks', trimStairs: 'warped_stairs', trimSlab: 'warped_slab', rail: 'warped_fence' } },
    ],
    colossal: { site: 740, k: 36 },
    sy: s => Math.round(96 + 50 * s),
    names: [['Spore', 'Toadstool', 'Morel', 'Glimmercap', 'Fungal', 'Puffwood', 'Mycel'], ['Hollow', 'Glade', 'Realm', 'Grove', 'Ring']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const G = archGround(K, 'plains', { base: gy, amp: 3, surface: [['grass_block', 50], ['podzol', 20], ['mycelium', 15], ['moss_block', 15]] });
      const hcz = c - Math.round(Z.hallL * 0.2);
      flatten(K, G, c - (Z.hallW >> 1) - 14, hcz - (Z.hallL >> 1) - 10, c + (Z.hallW >> 1) + 14, hcz + (Z.hallL >> 1) + 14, gy, K.r('path'));
      const hall = archHall(K, c, hcz, gy, { key: 'organic', title: archName(r, ['Burrow', 'Hill', 'Root', 'Mossy'], ['Stores', 'Larder', 'Pantry']) });
      // the hill over the hall, with a round door
      const mrx = (Z.hallW >> 1) + 12, mrz = (Z.hallL >> 1) + 8, mry = 38, n2 = makeNoise2(A.seed + 5);
      K.ell(c, gy, hcz, mrx, mry, mrz, null, { thick: 3, pow: 3, y0: gy + 1, wallFn: () => K.b(mixPick(r, [['dirt', 50], ['rooted_dirt', 20], ['coarse_dirt', 30]])), bump: (x, y, z) => 0.04 * fbm(n2, x / 9, z / 9 + y / 9, 2) });
      K.ell(c, gy, hcz, mrx + 1, mry + 1, mrz + 1, null, { thick: 1, pow: 3, y0: gy + 1, ifAir: true, wallFn: () => K.b(mixPick(r, [['moss_block', 55], ['grass_block', 45]])), bump: (x, y, z) => 0.04 * fbm(n2, x / 9, z / 9 + y / 9, 2) });
      archTunnel(K, c, hall.door[1] + 1, c, hcz + mrz + 3, gy, 2, 4, K.m('path'));
      const dz = hcz + mrz + 1;
      for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI; K.set(Math.round(c + Math.cos(t) * 4), gy + 1 + Math.round(Math.sin(t) * 5), dz, K.b('stripped_' + (P.wood || 'spruce') + '_log')); }
      for (let k = 0; k < Math.round(10 + 8 * s); k++) { const x = c + r.int(-mrx + 6, mrx - 6), z = hcz + r.int(-mrz + 6, mrz - 6); for (let y = gy + mry + 3; y > gy; y--) if (!K.air(x, y, z)) { if (/moss|grass/.test(K.get(x, y, z))) { if (r.chance(0.5)) treeAt(K.ctx, x, y + 1, z, 'azalea'); else K.set(x, y + 1, z, r.pick(P.flowers || ['poppy'])); } break; } }
      // the great glowing mushroom on top of the hill: rooms up its stem, gills of light under its cap
      {
        const sr = Math.round(5 + 1.6 * s), sh = Math.round(24 + 22 * s), y0m = gy + mry - 2, capR = Math.round(15 + 9 * s);
        const st = archTower(K, c, hcz, { y0: y0m, h: sh, r: sr, r1: sr - 1, shape: 'round', wall: 'stem', frame: 'stem', glass: 'glassBlock', windows: 'slit', cap: 'none', fh: 6, dress: false, doors: ['south', 'north', 'east', 'west'] });
        const yc = st.yT;
        K.ell(c, yc + 1, hcz, capR, Math.round(capR * 0.5), capR, null, { thick: 2, y0: yc + 1, wallFn: (x, y, z) => ((x * 7 + z * 13 + y * 5) % 11 === 0 ? K.b(baseName(P.spot)) : K.b(baseName(P.cap))) });
        // gills: radial ribs of stem with light between them, a deck round the top of the stem
        for (let dz = -capR; dz <= capR; dz++) for (let dx = -capR; dx <= capR; dx++) {
          const d = Math.hypot(dx, dz);
          if (d <= sr + 3.5 || d > capR - 1) continue;
          const a = Math.atan2(dz, dx), rib = Math.abs(Math.sin(a * Math.round(capR * 0.9))) < 0.22;
          K.set(c + dx, yc + 1, hcz + dz, rib ? K.b(baseName(P.stem)) : (dx * 3 + dz * 5) % 7 === 0 ? 'shroomlight' : K.b(baseName(P.cap)));
        }
        for (let dz = -sr - 3; dz <= sr + 3; dz++) for (let dx = -sr - 3; dx <= sr + 3; dx++) { const d = Math.hypot(dx, dz); if (d > sr + 0.45 && d <= sr + 3.45) { K.set(c + dx, yc, hcz + dz, K.b((P.wood || 'spruce') + '_planks')); if (d > sr + 2.45) K.setIfAir(c + dx, yc + 1 - 0, hcz + dz, 'air'); } }
        for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, rr = capR * (0.55 + 0.35 * (k % 2)); ornPod(K, Math.round(c + Math.cos(a) * rr), yc, Math.round(hcz + Math.sin(a) * rr), r.int(3, 8), { podM: 'cap', podR: 1 }); }
        towerDistrict(K, st, archName(r, ['Great', 'Elder', 'Moon', 'Glow'], ['Toadstool', 'Cap', 'Mushroom']), null, ['A giant mushroom on the hill, ' + (2 * capR + 1) + ' blocks across, rooms up its stem and glowing gills under its cap']);
        K.lit(c - capR, hcz - capR, c + capR, hcz + capR);
      }
      K.district({ key: 'landmark', title: 'Mossy Hill', kind: 'Hill', box: [c - mrx, gy, hcz - mrz, c + mrx, gy + mry, hcz + mrz], items: ['The storage hall is buried under a hill of moss and azaleas', 'A round wooden door leads in'] });
      const pl = archPlacer(K, 8);
      pl.add(c - mrx - 4, hcz - mrz - 4, c + mrx + 4, hcz + mrz + 10);
      // giant mushrooms
      const caps = [], nM = Math.round((5 + 8 * s) * A.m);
      const capFn = (cx, cz) => (x, y, z) => ((x * 7 + z * 13 + y * 5) % 11 === 0 ? K.b(baseName(P.spot)) : K.b(baseName(P.cap)));
      for (let i = 0; i < nM; i++) {
        const house = i < Math.round((2 + 3 * s) * A.m), R = house ? r.int(13, Math.round(15 + 4 * s)) : r.int(7, 12);
        const at = pl.find(2 * R + 1, 2 * R + 1, 6, 6, g.sx - 6, g.sz - 6, 2);
        if (!at) continue;
        const x = at[0] + R, z = at[1] + R, y0 = groundAt(G, x, z);
        let yT;
        if (house) {
          const sr = 7;
          flatten(K, G, x - sr - 2, z - sr - 2, x + sr + 2, z + sr + 2, y0, K.r('path'));
          const t = archTower(K, x, z, { y0, h: Math.round(20 + r.next() * 24 * s), r: sr, shape: 'round', wall: 'stem', frame: 'stem', windows: 'slit', glass: 'glassBlock', cap: 'none', fh: 6, doors: ['south', 'north'] });
          yT = t.yT;
          towerDistrict(K, t, archName(r, ['Toadstool', 'Cap', 'Spore', 'Gill', 'Puffball'], ['House', 'Lodge', 'Tower']), null, ['Rooms stacked in a hollow mushroom stem']);
          caps.push({ x, z, y: t.levels[Math.max(1, t.levels.length - 2)], R: sr });
        } else {
          yT = y0 + r.int(10, Math.round(14 + 12 * s));
          const lean = r.int(-3, 3);
          K.limb([[x, y0, z], [x + lean, yT, z - lean]], r.int(2, 3), 2, K.b(baseName(P.stem)));
        }
        K.ell(x, yT + 1, z, R, Math.round(R * 0.42), R, null, { thick: 2, y0: yT, wallFn: capFn(x, z) });
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; K.hangLantern(Math.round(x + Math.cos(a) * (R * 0.6)), yT, Math.round(z + Math.sin(a) * (R * 0.6)), r.int(1, 3)); }
        for (let k = 0; k < 4; k++) { const a = r.next() * Math.PI * 2; K.set(Math.round(x + Math.cos(a) * (R - 1)), yT + 1, Math.round(z + Math.sin(a) * (R - 1)), K.b(baseName(P.light))); }
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
      }
      // vine bridges between the mushroom houses
      for (let i = 1; i < caps.length; i++) {
        const a = caps[i], b = caps[i - 1], ang = Math.atan2(b.z - a.z, b.x - a.x);
        const y = Math.min(a.y, b.y);
        archWalk(K, Math.round(a.x + Math.cos(ang) * (a.R + 1)), Math.round(a.z + Math.sin(ang) * (a.R + 1)), y, Math.round(b.x - Math.cos(ang) * (b.R + 1)), Math.round(b.z - Math.sin(ang) * (b.R + 1)), y, 1, 'rope', { sag: 4 });
        for (const t of [a, b]) for (const dir of ['north', 'south', 'east', 'west']) { const d = DIRS[dir]; if (d[0] * Math.cos(ang) + d[2] * Math.sin(ang) > 0.6 || -(d[0] * Math.cos(ang) + d[2] * Math.sin(ang)) > 0.6) archDoorway(K, t.x, t.z, t.R, y, dir); }
      }
      // fairy rings and glowing toadstool lamps
      for (let k = 0; k < Math.round(5 + 8 * s); k++) { const fx = r.int(10, g.sx - 11), fz = r.int(10, g.sz - 11), fr = r.int(3, 5); for (let a = 0; a < 20; a++) { const x = Math.round(fx + Math.cos(a / 20 * Math.PI * 2) * fr), z = Math.round(fz + Math.sin(a / 20 * Math.PI * 2) * fr), y = groundAt(G, x, z); if (y > 0 && K.air(x, y + 1, z) && /podzol|mycelium|moss|grass/.test(K.get(x, y, z))) K.set(x, y + 1, z, r.pick(['red_mushroom', 'brown_mushroom'])); } if (r.chance(0.5)) { const y = groundAt(G, fx, fz); if (y > 0 && K.air(fx, y + 1, fz)) { K.box(fx, y + 1, fz, fx, y + 3, fz, K.b(baseName(P.stem))); K.disc(fx, y + 4, fz, 2, K.b(baseName(P.cap))); K.set(fx, y + 3, fz, 'shroomlight'); } } }
      // small mushrooms, ferns and a pond
      for (let i = 0; i < 300 * s; i++) { const x = r.int(4, g.sx - 5), z = r.int(4, g.sz - 5), y = groundAt(G, x, z); if (K.air(x, y + 1, z) && /podzol|mycelium|moss/.test(K.get(x, y, z))) { K.set(x, y + 1, z, r.pick(['red_mushroom', 'brown_mushroom'])); if (K.natural) K.natural[g.idx(x, y + 1, z)] = g.data[g.idx(x, y + 1, z)]; } }
      K.lit(c - mrx - 4, hcz - mrz - 4, c + mrx + 4, hcz + mrz + 10);
      archNature(K, G, 0.01, ['dark_oak', 'azalea', 'oak'], { flowers: 0.03 });
      K.note(nM + ' giant mushrooms, ' + caps.length + ' of them hollow with rooms inside; the storage hall is under the mossy hill.');
      return { groundY: gy, ground: G };
    },
  },

  domes: {
    name: 'Dome colony', short: 'Domes', family: 'dome', swatch: ['#bfe3f0', '#e8ebe8', '#7a8a96'],
    blurb: 'A ribbed glass dome holding the storage hall, gardens, villas and a fountain, crowned with a lantern spire and ringed by an arcade. Smaller domes for farms, labs, a forest and a pool connect by glass tunnels, with sculptures and solar fields outside.',
    palettes: [
      { base: 'modern', label: 'snow', P: { glassBlock: 'light_blue_stained_glass', glass: 'light_blue_stained_glass_pane', frame: 'white_concrete', ground: 'snow' } },
      { base: 'modern', label: 'desert', P: { wall: [['smooth_sandstone', 60], ['cut_sandstone', 40]], frame: 'cut_sandstone', trim: 'smooth_sandstone', trimStairs: 'smooth_sandstone_stairs', trimSlab: 'smooth_sandstone_slab', glassBlock: 'orange_stained_glass', glass: 'orange_stained_glass_pane', plaza: [['smooth_sandstone', 60], ['sandstone', 40]], ground: 'desert' } },
      { base: 'modern', label: 'meadow', P: { frame: 'gray_concrete', glassBlock: 'glass', glass: 'glass_pane', ground: 'grass' } },
    ],
    colossal: { site: 740, k: 40 },
    sy: s => Math.round(92 + 44 * s),
    names: [['Biosphere', 'Haven', 'Eden', 'Arcadia', 'Solace', 'Halcyon', 'Terrarium'], ['Colony', 'Domes', 'Station', 'Prime']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const surf = { snow: [['snow_block', 85], ['packed_ice', 8], ['stone', 7]], desert: [['sand', 85], ['sandstone', 15]], grass: 'grass_block' }[P.ground];
      const G = archGround(K, 'plains', { base: gy, amp: 3, surface: surf, sub: P.ground === 'desert' ? 'sandstone' : 'dirt' });
      const hcz = c - 4;
      const Rd = Math.round(Math.hypot((Z.hallW >> 1) + 8, (Z.hallL >> 1) + 3, 34)) + 6;
      flatten(K, G, c - Rd - 2, hcz - Rd - 2, c + Rd + 2, hcz + Rd + 2, gy, K.r('plaza'));
      const hall = archHall(K, c, hcz, gy, { key: 'modern', title: archName(r, ['Central', 'Core', 'Prime'], ['Stores', 'Depot', 'Archive']) });
      hallApron(K, hall, 6, 3, gy, K.m('path'));
      // gardens inside the dome
      for (let dz = -Rd; dz <= Rd; dz++) for (let dx = -Rd; dx <= Rd; dx++) {
        const d = Math.hypot(dx, dz), x = c + dx, z = hcz + dz;
        if (d > Rd - 3 || d < 8) continue;
        if (x >= hall.box[0] - 2 && x <= hall.box[3] + 2 && z >= hall.box[2] - 2 && z <= hall.door[1] + 7) continue;
        if (Math.abs(dx) <= 2 || Math.abs(dz - (Z.hallL >> 1)) <= 1) continue;
        K.set(x, gy, z, r.chance(0.08) ? 'moss_block' : 'grass_block');
      }
      const placedV = [];
      // a tiered fountain on the axis in front of the hall
      const fzF = hall.door[1] + 13;
      if (fzF - hcz + 6 < Rd - 6) { ornFountain(K, c, gy, fzF, 5); placedV.push([c, fzF]); }
      for (let i = 0; i < Math.round((3 + 4 * s) * A.m); i++) {
        const a = r.next() * Math.PI * 2, d = r.next() * (Rd - 18) + 6, x = Math.round(c + Math.cos(a) * d), z = Math.round(hcz + Math.sin(a) * d);
        const hy = Math.round(Rd * Math.sqrt(Math.max(0, 1 - ((d + 10) / Rd) ** 2)));
        if (hy < 16) continue;
        if (x + 7 >= hall.box[0] - 3 && x - 7 <= hall.box[3] + 3 && z + 7 >= hall.box[2] - 3 && z - 7 <= hall.door[1] + 8) continue;
        if (placedV.some(p => Math.abs(p[0] - x) < 17 && Math.abs(p[1] - z) < 17)) continue;
        placedV.push([x, z]);
        const h = archHouse(K, x - 6, z - 6, x + 6, z + 6, gy, hy > 22 ? 2 : 1, 6, Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'west' : 'east') : (Math.sin(a) > 0 ? 'north' : 'south'));
        houseDistrict(K, h, archName(r, ['Garden', 'Lake', 'Palm', 'Cedar', 'Sun'], ['Villa', 'House', 'Lodge']), 'Villa');
      }
      for (let i = 0; i < 26 * s; i++) { const a = r.next() * Math.PI * 2, d = 10 + r.next() * (Rd - 16), x = Math.round(c + Math.cos(a) * d), z = Math.round(hcz + Math.sin(a) * d); if (/grass/.test(K.get(x, gy, z)) && K.air(x, gy + 1, z)) treeAt(K.ctx, x, gy + 1, z, r.pick(['oak', 'birch', 'azalea'])); }
      const pa = r.next() * Math.PI * 2, px = Math.round(c + Math.cos(pa) * Rd * 0.6), pz = Math.round(hcz + Math.sin(pa) * Rd * 0.6);
      if (!(px + 8 >= hall.box[0] && px - 8 <= hall.box[3] && pz + 6 >= hall.box[2] && pz - 6 <= hall.door[1] + 6)) K.ell(px, gy, pz, 7, 2, 5, 'water', { y1: gy });
      // the main dome
      const ry = Rd;
      K.ell(c, gy, hcz, Rd, ry, Rd, null, { thick: 1.6, y0: gy + 1, wallFn: (x, y, z) => { const a = Math.atan2(z - hcz, x - c); return Math.abs(Math.sin(a * 9)) < 0.12 || (y - gy) % 9 === 0 ? K.m('frame') : K.m('glassBlock'); } });
      K.ring2(c, gy + 1, hcz, Rd - 0.6, Rd + 0.6, K.m('trim'));
      // a lantern cupola with a flared spire on the crown of the dome
      const rC = Math.round(4 + 2 * s), yC = gy + ry - 1;
      K.cyl(c, hcz, rC, yC, yC + 6, null, { thick: 1, wallFn: (x, y, z) => (y === yC + 6 || Math.abs(Math.sin(Math.atan2(z - hcz, x - c) * 3)) < 0.3 ? K.m('frame') : K.m('glassBlock')) });
      K.ring2(c, yC + 6, hcz, rC - 0.5, rC + 1.5, K.m('trim'));
      const cTop = ornFlare(K, c, hcz, rC, yC + 6, {});
      K.lit(c - Rd - 2, hcz - Rd - 2, c + Rd + 2, hcz + Rd + 2);
      K.district({ key: 'landmark', title: 'Grand Dome', kind: 'Dome', box: [c - Rd, gy, hcz - Rd, c + Rd, gy + ry, hcz + Rd], cut: gy + 12, items: ['A ribbed glass dome ' + (2 * Rd + 1) + ' blocks across over the storage hall, gardens and ' + placedV.length + ' villas'] });
      // satellite domes
      const kinds = ['farm', 'habitat', 'lab', 'forest', 'pool', 'farm', 'habitat'];
      for (let i = kinds.length - 1; i > 0; i--) { const j = r.int(0, i); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
      const nD = Math.round((3 + 3 * s) * A.m), sats = [];
      for (let i = 0, tries = 0; i < nD && tries < 300 * A.tm; tries++) {
        const R = r.int(12, Math.round(14 + 8 * s)), a = r.next() * Math.PI * 2, d = Rd + R + 10 + r.next() * Math.max(20, g.sx * 0.12 * A.kc);
        const x = Math.round(c + Math.cos(a) * d), z = Math.round(hcz + Math.sin(a) * d);
        if (x - R < 6 || z - R < 6 || x + R > g.sx - 7 || z + R > g.sz - 7) continue;
        if (sats.some(o => Math.hypot(o.x - x, o.z - z) < o.R + R + 6)) continue;
        const kind = kinds[i % kinds.length];
        flatten(K, G, x - R - 1, z - R - 1, x + R + 1, z + R + 1, gy, K.r('plaza'));
        let note = '';
        if (kind === 'farm') { const n = cropPatch(K, x - Math.round(R * 0.65), z - Math.round(R * 0.65), x + Math.round(R * 0.65), z + Math.round(R * 0.65), gy); note = n + ' crops under glass'; }
        else if (kind === 'habitat' || kind === 'lab') { const t = archTower(K, x, z, { y0: gy, h: R - 4, r: Math.min(7, R - 5), shape: kind === 'lab' ? 'oct' : 'round', windows: 'band', cap: 'deck', fh: 6 }); note = t.notes.map(n => n.name).join(', ') || 'Rooms'; }
        else if (kind === 'forest') { for (let k = 0; k < 6; k++) treeAt(K.ctx, x + r.int(-R + 4, R - 4), gy + 1, z + r.int(-R + 4, R - 4), r.pick(['oak', 'birch', 'spruce'])); for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dz) < R - 1 && K.air(x + dx, gy + 1, z + dz)) K.set(x + dx, gy, z + dz, 'grass_block'); note = 'A forest under glass'; }
        else { K.ell(x, gy, z, R - 4, 3, R - 4, 'water', { y1: gy }); K.ring2(x, gy, z, R - 3.5, R - 1, K.m('floor2')); note = 'An indoor pool'; }
        K.ell(x, gy, z, R, R, R, null, { thick: 1.6, y0: gy + 1, wallFn: (xx, yy, zz) => (yy - gy) % 7 === 0 || Math.abs(Math.sin(Math.atan2(zz - z, xx - x) * 5)) < 0.15 ? K.m('frame') : K.m('glassBlock') });
        sats.push({ x, z, R });
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
        K.district({ key: 'plot', title: { farm: 'Farm Dome', habitat: 'Habitat Dome', lab: 'Research Dome', forest: 'Forest Dome', pool: 'Pool Dome' }[kind], kind: 'Dome', box: [x - R, gy, z - R, x + R, gy + R, z + R], cut: gy + 6, items: [note] });
        // tunnel to the grand dome
        archWalk(K, Math.round(c + Math.cos(a) * (Rd - 2)), Math.round(hcz + Math.sin(a) * (Rd - 2)), gy, Math.round(x - Math.cos(a) * (R - 2)), Math.round(z - Math.sin(a) * (R - 2)), gy, 1, 'tube');
        i++;
      }
      // an arcaded colonnade ring round the grand dome, open where the tunnels pass under it
      const Rc = Rd + 8;
      ornRingWalk(K, c, hcz, Rc, gy + 9, 1, { bay: 8, archH: 6, gaps: sats.map(o => Math.atan2(o.z - hcz, o.x - c)), gapW: 3 });
      K.district({ key: 'plot', title: 'Colonnade', kind: 'Arcade', box: [c - Rc - 2, gy, hcz - Rc - 2, c + Rc + 2, gy + 11, hcz + Rc + 2], items: ['An arcaded ring ' + (2 * Rc + 1) + ' blocks across round the grand dome, with a walkway on top'] });
      // sculpted pillars out on the grounds
      const keep = sats.concat([{ x: c, z: hcz, R: Rd + 12 }]);
      for (let k = 0, made = 0; k < 40 && made < Math.round(2 + s * A.m); k++) {
        const H = Math.round(24 + 14 * s), span = Math.round(H * 0.5) + 4;
        const x = r.int(span + 6, g.sx - span - 6), z = r.int(span + 6, g.sz - span - 6);
        if (keep.some(o => Math.hypot(o.x - x, o.z - z) < o.R + span)) continue;
        const gl = ornGlyph(K, x, groundAt(G, x, z), z, { H, w: 1, frame: 'frame', inlay: 'glassBlock', dir: r.int(0, 3) });
        keep.push({ x, z, R: span });
        K.lit(x - span, z - span, x + span, z + span);
        K.district({ key: 'plot', title: archName(r, ['Sun', 'Signal', 'Halo', 'Lumen'], ['Pillar', 'Sculpture', 'Totem']), kind: 'Sculpture', box: [x - span, gy, z - span, x + span, gl.top, z + span], items: ['A sculpted pillar with lit pods hung from its arms'] });
        made++;
      }
      // solar fields
      for (let k = 0; k < Math.round(2 + 2 * s); k++) {
        const at = archPlacer(K, 6);
        for (const o of keep) at.add(o.x - o.R - 3, o.z - o.R - 3, o.x + o.R + 3, o.z + o.R + 3);
        const p = at.find(20, 14, 6, 6, g.sx - 6, g.sz - 6, 2);
        if (!p) continue;
        flatten(K, G, p[0], p[1], p[0] + 19, p[1] + 13, gy, K.r('path'));
        for (let z = p[1] + 1; z < p[1] + 13; z += 3) for (let x = p[0] + 1; x < p[0] + 19; x++) { K.set(x, gy + 1, z, K.b(baseName(P.wallBlock))); K.set(x, gy + 2, z, 'daylight_detector[inverted=false,power=0]'); }
        K.lit(p[0], p[1], p[0] + 19, p[1] + 13);
      }
      archNature(K, G, P.ground === 'grass' ? 0.008 : P.ground === 'snow' ? 0.005 : 0, P.ground === 'snow' ? ['spruce'] : ['oak', 'birch']);
      K.note('The Grand Dome is ' + (2 * Rd + 1) + ' blocks across; ' + sats.length + ' smaller domes are joined to it by glass tunnels.');
      return { groundY: gy, ground: G };
    },
  },

  industrial: {
    name: 'Industrial complex', short: 'Industry', family: 'industry', swatch: ['#8a8f94', '#b5652b', '#3a3d42'],
    blurb: 'A sprawling plant: silo rows with catwalks, hyperboloid cooling towers, smokestacks, spherical tanks, pipe racks, conveyors, a rail yard under a gantry crane and an office tower, with the storage hall as the main warehouse.',
    palettes: [
      { base: 'industrial', P: { silo: [['light_gray_concrete', 70], ['iron_block', 10], ['white_concrete', 20]], tank: 'white_concrete', pipe: 'waxed_cut_copper', pipe2: 'iron_block' } },
      { base: 'industrial', P: { silo: [['smooth_stone', 60], ['polished_andesite', 40]], tank: 'iron_block', pipe: 'waxed_exposed_cut_copper', pipe2: 'polished_blackstone' } },
      { base: 'industrial', P: { silo: [['cyan_terracotta', 50], ['light_gray_terracotta', 50]], tank: 'light_gray_concrete', pipe: 'waxed_weathered_cut_copper', pipe2: 'iron_block' } },
    ],
    sy: s => Math.round(96 + 62 * s),
    names: [['Meridian', 'Ironworks', 'Vulcan', 'Atlas', 'Forgeline', 'Steelhaven', 'Cobalt'], ['Works', 'Refinery', 'Plant', 'Complex']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const G = archGround(K, 'plains', { base: gy, amp: 2 });
      const H = Math.round(g.sx * 0.44);
      flatten(K, G, c - H, c - H, c + H, c + H, gy, () => K.m(r.chance(0.6) ? 'road' : 'path'));
      const hx = c - Math.round(H * 0.35), hcz = c - Math.round(Z.hallL * 0.1);
      const hall = archHall(K, hx, hcz, gy, { key: 'industrial', title: archName(r, ['Main', 'Central', 'No. 1'], ['Warehouse', 'Stores', 'Depot']) });
      const cit = ornCitadel(K, hall, { title: archName(r, ['Union', 'Foundry', 'Iron', 'Crown'], ['Exchange', 'Headquarters', 'Works Hall']), tiers: 1, cap: 'deck', turrets: 0, cornerShape: 'square', turretCap: 'antenna', shape: 'square' });
      hallApron(K, { door: [cit.gate[0], cit.gate[1] + 2] }, 8, 3, gy, K.m('road'));
      const pl = archPlacer(K, 6);
      pl.add(Math.floor(cit.cx - cit.rx) - 4, Math.floor(cit.cz - cit.rz) - 4, Math.ceil(cit.cx + cit.rx) + 4, Math.ceil(cit.cz + cit.rz) + 12);
      const feats = [];
      // silo rows
      const rows = Math.round((1 + 1.6 * s) * A.m);
      for (let k = 0; k < rows; k++) {
        const rs = r.int(4, Math.round(5 + s)), n = r.int(3, Math.round(4 + 2 * s)), h = Math.round(24 + r.next() * 18 * s);
        const w = n * (2 * rs + 3), at = pl.find(w + 2, 2 * rs + 6, c - H, c - H, c + H, c + H, 4);
        if (!at) continue;
        const z = at[1] + rs + 2;
        for (let i = 0; i < n; i++) {
          const x = at[0] + 2 + rs + i * (2 * rs + 3);
          K.cyl(x, z, rs, gy + 1, gy + h, null, { thick: 1, inner: 'air', wallFn: (xx, yy) => (yy - gy) % 8 === 0 ? K.m('trim') : K.m('silo') });
          K.taper(x, z, rs, 1, gy + h + 1, gy + h + Math.round(rs * 0.6), K.r('roof'));
          for (let k2 = 0; k2 < h; k2 += 1) K.set(x + rs + 1, gy + 1 + k2, z, S('ladder', { facing: 'east', waterlogged: 'false' }));
        }
        archWalk(K, at[0] + 2 + rs, z, gy + h + Math.round(rs * 0.6) + 1, at[0] + 2 + rs + (n - 1) * (2 * rs + 3), z, gy + h + Math.round(rs * 0.6) + 1, 1, 'deck');
        // conveyor to the warehouse
        archWalk(K, at[0] + 2, z, gy + h - 2, hall.box[3] - 2 < at[0] ? hall.box[3] + 1 : hall.box[0] - 1, clamp(z, hall.bz0 + 4, hall.bz1 - 4), gy + 10, 1, 'covered');
        feats.push(n + ' silos');
        K.district({ key: 'plot', title: 'Silo Row ' + (k + 1), kind: 'Silos', box: [at[0], gy, at[1], at[0] + w, gy + h + rs, at[1] + 2 * rs + 6], items: [n + ' silos, ' + h + ' blocks tall, with a catwalk over their tops and a conveyor to the warehouse'] });
        K.lit(at[0] - 2, at[1] - 2, at[0] + w + 2, at[1] + 2 * rs + 8);
      }
      // cooling towers
      const nC = Math.round((1 + 1.4 * s) * A.m);
      for (let k = 0; k < nC; k++) {
        const R = Math.round(11 + 6 * s), Hc = Math.round(R * 2.6), at = pl.find(2 * R + 3, 2 * R + 3, c - H, c - H, c + H, c + H, 5);
        if (!at) continue;
        const x = at[0] + R + 1, z = at[1] + R + 1;
        K.taper(x, z, R, 0, gy + 1, gy + Hc, null, { thick: 2, inner: 'air', ease: t => 1 - (0.6 + 0.4 * ((t - 0.72) / 0.72) ** 2), wallFn: (xx, yy, zz, ang) => yy <= gy + 4 && Math.round(ang * 8) % 3 === 0 ? 'air' : yy - gy > Hc - 3 ? K.m('trim') : K.b(mixPick(r, [['light_gray_concrete', 70], ['white_concrete', 20], ['smooth_stone', 10]])) });
        K.disc(x, gy, z, Math.round(R * 0.9), 'water');
        K.district({ key: 'landmark', title: 'Cooling Tower ' + (k + 1), kind: 'Cooling tower', box: [x - R, gy, z - R, x + R, gy + Hc, z + R], items: ['A hyperboloid cooling tower ' + Hc + ' blocks high'] });
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
        feats.push('cooling tower');
      }
      // tank farm with pipes
      const tanks = [];
      for (let k = 0; k < Math.round((2 + 3 * s) * A.m); k++) {
        const R = r.int(5, Math.round(6 + 2 * s)), at = pl.find(2 * R + 3, 2 * R + 3, c - H, c - H, c + H, c + H, 3);
        if (!at) continue;
        const x = at[0] + R + 1, z = at[1] + R + 1, yc = gy + R + 5;
        K.sphere(x, yc, z, R, K.m('tank'), { thick: 1.6 });
        for (const [dx, dz] of [[-R + 2, -R + 2], [R - 2, -R + 2], [-R + 2, R - 2], [R - 2, R - 2]]) K.box(x + dx, gy + 1, z + dz, x + dx, yc - 2, z + dz, K.b(baseName(P.wallBlock)));
        tanks.push({ x, z, yc, R });
        K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
      }
      for (let i = 1; i < tanks.length; i++) { const a = tanks[i], b = tanks[i - 1]; K.limb([[a.x, a.yc - a.R + 1, a.z], [a.x, gy + 3, a.z], [b.x, gy + 3, b.z], [b.x, b.yc - b.R + 1, b.z]], 0.9, 0.9, K.m('pipe')); }
      if (tanks.length) K.district({ key: 'plot', title: 'Tank Farm', kind: 'Tanks', box: [Math.min(...tanks.map(t => t.x - t.R)), gy, Math.min(...tanks.map(t => t.z - t.R)), Math.max(...tanks.map(t => t.x + t.R)), gy + 30, Math.max(...tanks.map(t => t.z + t.R))], items: [tanks.length + ' spherical tanks on legs, linked by pipes'] });
      // smokestacks
      for (let k = 0; k < Math.round(2 + 2 * s); k++) { const at = pl.find(9, 9, c - H, c - H, c + H, c + H, 2); if (!at) continue; smokestack(K.ctx, P, at[0] + 4, at[1] + 4, 3, gy + 1, Math.round(40 + 30 * s), [['bricks', 80], ['granite', 20]], 'polished_blackstone_bricks'); K.lit(at[0], at[1], at[0] + 8, at[1] + 8); }
      // pipe rack along the main road
      const rz = Math.min(g.sz - 10, hall.box[5] + 14);
      for (let x = c - H + 4; x <= c + H - 4; x++) {
        if (!pl.free(x, rz - 2, x, rz + 2, 0)) continue;
        if ((x - c) % 8 === 0) { for (const dz of [-2, 2]) K.box(x, gy + 1, rz + dz, x, gy + 7, rz + dz, K.m('frame')); K.box(x, gy + 7, rz - 2, x, gy + 7, rz + 2, K.m('frame')); }
        K.set(x, gy + 8, rz - 1, K.m('pipe')); K.set(x, gy + 8, rz + 1, K.m('pipe2'));
      }
      // rail yard and gantry crane
      const ry = pl.find(70, 16, c - H, c - H, c + H, c + H, 3);
      if (ry) {
        for (let t = 0; t < 3; t++) { const z = ry[1] + 3 + t * 5; for (let x = ry[0]; x < ry[0] + 70; x++) { K.set(x, gy, z, 'gravel'); K.set(x, gy + 1, z, 'rail[shape=east_west]'); } }
        const gx0 = ry[0] + 26;
        for (const x of [gx0, gx0 + 14]) for (const z of [ry[1], ry[1] + 15]) K.box(x, gy + 1, z, x + 1, gy + 22, z + 1, K.m('frame'));
        for (const x of [gx0, gx0 + 1, gx0 + 14, gx0 + 15]) K.box(x, gy + 22, ry[1], x, gy + 23, ry[1] + 15, 'yellow_concrete');
        K.box(gx0 + 2, gy + 23, ry[1] + 6, gx0 + 13, gy + 23, ry[1] + 9, 'yellow_concrete');
        K.box(gx0 + 6, gy + 15, ry[1] + 7, gx0 + 6, gy + 22, ry[1] + 7, S('chain', { axis: 'y', waterlogged: 'false' }));
        K.box(gx0 + 5, gy + 13, ry[1] + 6, gx0 + 7, gy + 14, ry[1] + 8, 'iron_block');
        K.lit(ry[0], ry[1], ry[0] + 70, ry[1] + 16);
        K.district({ key: 'plot', title: 'Rail Yard', kind: 'Rail yard', box: [ry[0], gy, ry[1], ry[0] + 70, gy + 24, ry[1] + 16], items: ['Three tracks under a gantry crane'] });
      }
      // office tower
      const ot = pl.find(17, 17, c - H, c - H, c + H, c + H, 3);
      if (ot) { const t = archTower(K, ot[0] + 8, ot[1] + 8, { y0: gy, h: Math.round(30 + 34 * s), r: 7, shape: 'square', windows: 'band', glass: 'glassBlock', cap: 'antenna', balc: 0, doors: ['south', 'north'] }); towerDistrict(K, t, 'Head Office'); }
      for (let z = c - H + 6; z <= c + H - 6; z += 14) for (let x = c - H + 6; x <= c + H - 6; x += 14) if (K.air(x, gy + 1, z) && K.air(x, gy + 5, z)) lampPost(K.ctx, P, 'street', x, gy + 1, z);
      K.lit(c - H, c - H, c + H, c + H);
      archNature(K, G, 0.004, ['oak', 'birch']);
      K.note('An industrial plant ' + (2 * H) + ' blocks across: ' + feats.join(', ') + ', tanks, smokestacks and a rail yard around the warehouse.');
      return { groundY: gy, ground: G };
    },
  },

  ring: {
    name: 'Halo ring city', short: 'Ring city', family: 'ring', swatch: ['#e8ebe8', '#7ad0ff', '#2a2d33'],
    blurb: 'An original concept: a glass ring habitat raised on pylons around a central hub tower, reached by spoke tubes, with pods hanging off the ring, roof gardens along its top and the storage hall inside the ring.',
    palettes: [
      { base: 'modern', P: {} },
      { base: 'modern', P: { wall: 'light_gray_concrete', frame: 'polished_deepslate', trim: 'polished_deepslate', trimStairs: 'polished_deepslate_stairs', trimSlab: 'polished_deepslate_slab', glassBlock: 'cyan_stained_glass', glass: 'cyan_stained_glass_pane', roof: 'polished_deepslate', floor2: 'polished_deepslate', rail: 'polished_deepslate_wall' } },
      { base: 'modern', P: { wall: 'white_terracotta', frame: 'orange_terracotta', trim: 'smooth_sandstone', trimStairs: 'smooth_sandstone_stairs', trimSlab: 'smooth_sandstone_slab', glassBlock: 'orange_stained_glass', glass: 'orange_stained_glass_pane', roof: 'smooth_sandstone' } },
    ],
    colossal: { site: 740 },
    sy: s => Math.round(112 + 70 * s),
    names: [['Halo', 'Orbis', 'Corona', 'Annulus', 'Circlet', 'Aureole'], ['Ring', 'City', 'Station', 'Prime']],
    build(K, A) {
      const g = K.g, s = A.s, r = A.rng, Z = A.Z, c = g.sx >> 1, P = K.P;
      const gy = 22;
      const G = archGround(K, 'plains', { base: gy, amp: 3 });
      const hubR = Math.round(8 + 3 * s), half = (g.sx >> 1) - 10;
      const RR = clamp(Math.max(hubR + 10 + Z.hallL + 10, Math.round(half * 0.82)), 30, half - 8);
      const w = Math.round(9 + 4 * s), yR = gy + 6 * Math.round((36 + r.int(0, 12)) / 6), hR = 8;
      flatten(K, G, c - RR + 10, c - RR + 10, c + RR - 10, c + RR - 10, gy, K.r('plaza'));
      const hcz = c + hubR + 8 + (Z.hallL >> 1);
      const hall = archHall(K, c, hcz, gy, { key: 'modern', title: archName(r, ['Ring', 'Halo', 'Inner'], ['Stores', 'Archive', 'Vault']) });
      const cit = ornCitadel(K, hall, { title: archName(r, ['Halo', 'Inner', 'Core', 'Lumen'], ['Archive', 'Vault', 'Sanctum']), tiers: 0, turrets: 0, cornerH: Math.max(6, yR - hall.top - 10), turretCap: 'cupola', margin: 10 });
      hallApron(K, { door: [cit.gate[0], cit.gate[1] - 1] }, Math.max(2, Math.round(RR - w / 2 - (cit.gate[1] - c) - 4)), 3, gy, K.m('path'));
      // the hub
      const hub = archTower(K, c, c, { y0: gy, h: Math.round(64 + 54 * s), r: hubR, shape: r.pick(['round', 'oct']), windows: 'full', cap: r.pick(['antenna', 'spire', 'dome']), fh: 6, balc: 5, doors: ['north', 'east', 'west'] });
      towerDistrict(K, hub, 'Hub Tower', null, ['The centre of the ring, joined to it by spoke tubes']);
      // the ring and its pylons
      archRing(K, c, c, RR, w, yR, hR);
      const nPy = Math.round(RR * 6.28 / 22);
      for (let k = 0; k < nPy; k++) { const a = k / nPy * Math.PI * 2, x = Math.round(c + Math.cos(a) * RR), z = Math.round(c + Math.sin(a) * RR); K.cyl(x, z, 2, gy - 2, yR - 1, K.r('frame')); K.limb([[x - Math.cos(a) * 6, gy, z - Math.sin(a) * 6], [x, yR - 6, z]], 1, 1, K.r('trim')); K.limb([[x + Math.cos(a) * 6, gy, z + Math.sin(a) * 6], [x, yR - 6, z]], 1, 1, K.r('trim')); }
      // spokes
      const nSp = r.int(3, Math.round(4 + 4 * s)), off = r.next() * Math.PI * 2;
      for (let k = 0; k < nSp; k++) {
        const a = off + k / nSp * Math.PI * 2;
        if (Math.sin(a) > 0.9) continue;
        archWalk(K, Math.round(c + Math.cos(a) * (hubR - 1)), Math.round(c + Math.sin(a) * (hubR - 1)), yR, Math.round(c + Math.cos(a) * (RR - w / 2 + 1)), Math.round(c + Math.sin(a) * (RR - w / 2 + 1)), yR, 1, 'tube');
      }
      // pods off the outside of the ring
      const nPod = Math.round((4 + 5 * s) * A.m), notes = [];
      for (let k = 0; k < nPod; k++) {
        const a = (k + 0.5) / nPod * Math.PI * 2 + off, dd = RR + w / 2 + 8;
        const x = Math.round(c + Math.cos(a) * dd), z = Math.round(c + Math.sin(a) * dd);
        if (x - 7 < 3 || z - 7 < 3 || x + 7 > g.sx - 4 || z + 7 > g.sz - 4) continue;
        const front = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'west' : 'east') : (Math.sin(a) > 0 ? 'north' : 'south');
        const h = archHouse(K, x - 6, z - 6, x + 6, z + 6, yR, 2, 6, front);
        archPiles(K, x - 5, z - 5, x + 5, z + 5, yR, 5, K.m('frame'));
        const fd = DIRS[front];
        for (let k2 = 7; k2 < 16; k2++) { const px = x + fd[0] * k2, pz = z + fd[2] * k2; for (let ww = -1; ww <= 1; ww++) { const qx = px + (fd[0] === 0 ? ww : 0), qz = pz + (fd[2] === 0 ? ww : 0); if (Math.hypot(qx - c, qz - c) < RR - w / 2 + 1) continue; K.set(qx, yR, qz, K.m('floor2')); for (let hh = 1; hh <= 3; hh++) K.set(qx, yR + hh, qz, 'air'); } }
        notes.push(...h.notes.map(n => n.name));
      }
      K.district({ key: 'wing', title: 'The Ring', kind: 'Ring', box: [c - RR - w, yR, c - RR - w, c + RR + w, yR + hR + 1, c + RR + w], cut: yR + 5, items: ['A glass ring ' + (2 * RR + 1) + ' blocks across on ' + nPy + ' pylons, ' + yR + ' blocks up', nSp + ' spoke tubes to the hub', notes.length + ' rooms in pods off the ring: ' + Array.from(new Set(notes)).join(', ')] });
      // roof gardens on the ring
      for (let k = 0; k < 12; k++) {
        if (r.chance(0.4)) continue;
        const a = k / 12 * Math.PI * 2, x = Math.round(c + Math.cos(a) * RR), z = Math.round(c + Math.sin(a) * RR);
        for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) if (Math.abs(Math.hypot(x + dx - c, z + dz - c) - RR) < w / 2 - 1.5) K.set(x + dx, yR + hR, z + dz, 'grass_block');
        treeAt(K.ctx, x, yR + hR + 1, z, r.pick(['birch', 'azalea', 'oak']));
      }
      // a second, higher ring on bigger seeds
      if (A.k > 1 && r.chance(0.7)) {
        const R2 = Math.round(RR * 0.55), y2 = yR + 6 * r.int(4, 6);
        if (y2 + 10 < hub.yT) {
          archRing(K, c, c, R2, w - 2, y2, 6);
          for (let k = 0; k < 4; k++) { const a = off + 0.4 + k * Math.PI / 2; archWalk(K, Math.round(c + Math.cos(a) * (hubR - 1)), Math.round(c + Math.sin(a) * (hubR - 1)), y2, Math.round(c + Math.cos(a) * (R2 - (w - 2) / 2 + 1)), Math.round(c + Math.sin(a) * (R2 - (w - 2) / 2 + 1)), y2, 1, 'tube'); }
          K.note('A second, smaller ring circles the hub ' + (y2 - yR) + ' blocks above the first.');
        }
      }
      K.lit(c - RR - w, c - RR - w, c + RR + w, c + RR + w);
      archNature(K, G, 0.006, ['birch', 'oak', 'azalea']);
      K.note('The ring is ' + (2 * RR + 1) + ' blocks across and ' + (yR - gy) + ' blocks up, joined to the hub tower by ' + nSp + ' spoke tubes.');
      return { groundY: gy, ground: G };
    },
  },
});

/* =====================================================================================================
 * The generator: picks a palette variant, sizes the grid, builds the archetype, lights it, and returns the same
 * result object as the classic generator, so the preview, the guide and the exporters work unchanged.
 * ===================================================================================================== */
const ARCH_KEYS = Object.keys(ARCHETYPES);
const ARCH_DEFAULTS = { dragon: [['moss_block', 40], ['stripped_spruce_wood', 30], ['spruce_wood', 30]], dragonSpot: 'shroomlight', dragonCrest: 'flowering_azalea_leaves', serpent: [['prismarine', 55], ['dark_prismarine', 25], ['prismarine_bricks', 20]], serpentSpot: 'sea_lantern', serpentCrest: 'dark_prismarine', bark: [['spruce_wood', 70], ['dark_oak_wood', 30]], leaves: [['oak_leaves', 60], ['azalea_leaves', 40]], stem: 'mushroom_stem', cap: 'red_mushroom_block', spot: 'mushroom_stem', padMark: 'polished_andesite', gold: 'gold_block', copper: 'waxed_cut_copper', glow: 'sea_lantern', silo: 'light_gray_concrete', tank: 'white_concrete', pipe: 'waxed_cut_copper', pipe2: 'iron_block' };
function generateArchetype(opts) {
  const t0 = Date.now();
  const step = typeof opts.onStep === 'function' ? opts.onStep : () => {};
  const key = ARCHETYPES[opts.archetype] ? opts.archetype : 'arcology';
  const AR = ARCHETYPES[key];
  const sizeKey = ARCH_SIZE[opts.size] ? opts.size : 'large';
  const Z = BASE_SIZES[sizeKey], AS = ARCH_SIZE[sizeKey];
  const F = Object.assign({}, ...Object.keys(BASE_FEATURES).map(k => ({ [k]: true })), opts.features || {});
  const seed = (opts.seed >>> 0) || 1;
  const rng = makeRng((Math.imul(seed, 2246822519) ^ hashStr(key)) >>> 0);
  step('Planning the ' + AR.short.toLowerCase());
  const vi = rng.int(0, AR.palettes.length - 1), pal = AR.palettes[vi];
  const P = Object.assign({}, STYLES[pal.base].P, ARCH_DEFAULTS, pal.P);
  if (!pal.P.glassAlt) P.glassAlt = P.glassBlock;
  // some kinds of base need a bigger push than others to fill the colossal site
  const ov = (sizeKey === 'colossal' && AR.colossal) || {};
  if (opts._tune) Object.assign(ov, opts._tune);
  const s = (ov.s || AS.s) * (0.94 + 0.12 * rng.next());
  const site = ov.site || AS.site, gx = site + 20, sy = AR.sy(s);
  const g = new Grid(gx, sy, gx);
  const ctx = makeCtx(g, (seed ^ 0x5bd1e995) >>> 0);
  const A = { size: sizeKey, s, k: ov.k || AS.k, kc: ov.kc || Math.min(ov.k || AS.k, 4.2), tm: sizeKey === 'colossal' ? 5 : 1, m: ov.m || 0.6 + 0.4 * (ov.k || AS.k), site, Z, F, seed, rng, roomKey: pal.base, lamp: STYLES[pal.base].lamp || 'post', key };
  const K = makeKit(g, ctx, P, rng, A);
  K.lamp = 'post';
  // the room programme starts at a different room each seed, so towers are furnished differently
  K.roomQ = roomProgram(F);
  const once = K.roomQ.filter(t => /^(kitchen|master|enchanting|portal|vault)$/.test(t)), rest = K.roomQ.filter(t => !once.includes(t));
  for (let i = rest.length - 1; i > 0; i--) { const j = rng.int(0, i); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  K.roomQ = once.concat(rest);
  step('Building the ' + AR.short.toLowerCase());
  const res = AR.build(K, A) || {};
  step('Lighting every dark corner');
  // raised floors (decks, terraces, roofs) get lights set into the floor; lamp posts only stand on the ground
  const flushFrom = Math.max(1, (res.groundY || 0) + 3) * g.sx * g.sz;
  for (let i = flushFrom; i < ctx.noLight.length; i++) ctx.noLight[i] |= 2;
  lightSweep(ctx, P, 'post', 1, sy - 2, res.lightMaxY ? { maxY: res.lightMaxY } : undefined);
  finalizeConnections(g);
  const out = g.cropTop(1);
  const natural = K.natural || new Uint16Array(g.data.length);
  const nat = natural.length === out.data.length ? natural : natural.subarray(0, out.data.length);
  let buildBlocks = 0;
  for (let i = 0; i < out.data.length; i++) if (out.data[i] && out.data[i] !== nat[i]) buildBlocks++;
  const hc = ctx.counts;
  const notes = K.notes.slice();
  if (AR.setting !== 'cave' && AR.setting !== 'cliff' && key !== 'skyislands') notes.push('The natural ground is included. Paste it with Replace: All so the ground is shaped for you, or turn off "Include natural ground" when you export to keep your own terrain.');
  notes.push('Villagers and animals are not included.');
  if (F.portal) notes.push('Light the nether portal with flint and steel.');
  notes.push('Everything built is lit so mobs cannot spawn (' + fmtInt(hc.autoLights || 0) + ' lights were added to dark spots).');
  const districts = K.districts.slice().sort((a, b) => (a.key === 'hall' ? -1 : 0) - (b.key === 'hall' ? -1 : 0));
  return {
    grid: out, kind: 'megabase', archetype: key, family: AR.family, variant: pal.label || null,
    style: key, styleName: AR.name, setting: AR.setting || 'hills', settingName: AR.short, size: sizeKey, sizeLabel: Z.label, seed,
    name: (opts.name || archName(rng, AR.names[0], AR.names[1])).slice(0, 60), blurb: AR.blurb,
    districts, notes, counts: hc, terrain: nat, buildBlocks, leftOut: [], groundY: res.groundY || 0,
    defaultCut: res.defaultCut || null, ms: Date.now() - t0,
  };
}
