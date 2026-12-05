/* Megabase Maker - ornate detail kit for the megabase types.
 * Facade dressing for towers (plinths, pilasters, string courses, dentils, cornices), flared spires, the citadel that
 * wraps the storage hall inside the main building with tiers and turrets on top, serpent statues, sculpted pillars with
 * hanging pods, arcaded ring walkways on piers, cables, islets and reefs. Everything works on the kit K from archetypes.js. */
'use strict';

// the side of a cell that faces the point (cx, cz): stairs placed outside a wall face it so their tall side backs onto the wall
function ornFace(x, z, cx, cz) {
  const dx = cx - x, dz = cz - z;
  return Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'east' : 'west') : (dz > 0 ? 'south' : 'north');
}
const ornStairs = P => baseName(P.trimStairs || 'stone_brick_stairs');
const ornSlab = P => baseName(P.trimSlab || P.trimStairs && String(baseName(P.trimStairs)).replace(/_stairs$/, '_slab') || 'stone_brick_slab');

/* ---------- facade dressing for a tower from archTower ----------
 * A ring of relief just outside the wall: a plinth with a flared step, pilasters lined up with the window fins,
 * a ledge at every floor, dentils and a cornice under the top. Openings (doors, balcony gaps) are left clear. */
function ornDress(K, t, o) {
  o = o || {};
  const P = K.P, { cx, cz, y0, yT } = t, shape = t.shape || 'round', h = Math.max(1, yT - y0);
  if (Math.max(t.r0, t.r1) < 3) return;
  const rad = y => t.r0 + (t.r1 - t.r0) * ((y - y0) / h);
  const dist = (dx, dz) => shape === 'square' ? Math.max(Math.abs(dx), Math.abs(dz)) : shape === 'oct' ? Math.max(Math.abs(dx), Math.abs(dz), (Math.abs(dx) + Math.abs(dz)) / 1.38) : Math.hypot(dx, dz);
  const E = Math.ceil(Math.max(t.r0, t.r1)) + 3, stN = ornStairs(P), slN = ornSlab(P), lv = new Set(t.levels);
  const pc = o.pc || 4, pil = o.pil || 'frame';
  for (let y = y0; y <= yT; y++) {
    const rr = rad(y), N = Math.max(8, Math.round(rr * 6.28 / 3));
    for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
      const d = dist(dx, dz);
      if (d <= rr + 0.45 || d > rr + 1.45) continue;
      const x = cx + dx, z = cz + dz;
      if (!K.g.inb(x, y, z) || !K.air(x, y, z)) continue;
      // the wall cell behind: if it is open here (a door, a balcony gap), leave the front clear
      const k = rr / Math.max(0.01, d), wx = cx + Math.round(dx * k), wz = cz + Math.round(dz * k);
      if (y > y0 && K.air(wx, y, wz)) continue;
      const face = ornFace(x, z, cx, cz), col = Math.round((Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI) * N);
      let m = null;
      if (y === y0) m = K.m(P.plinth ? 'plinth' : 'trim');
      else if (y === y0 + 1) { if (!K.air(wx, y0 + 2, wz)) m = stairsSt(stN, face, 'bottom'); }
      else if (y === yT) m = K.m('trim');
      else if (y === yT - 1) m = stairsSt(stN, face, 'top');
      else if (y === yT - 2 && h > 10) m = col % 2 === 0 ? stairsSt(stN, face, 'top') : null;
      else if (lv.has(y)) m = slabSt(slN, 'top');
      else if (col % pc === 0) m = K.m(pil);
      if (m) K.set(x, y, z, m);
    }
  }
}

/* ---------- roofs ---------- */
// a concave spire that flares out over the wall, banded, with pinnacles round its foot and a finial
function ornFlare(K, cx, cz, rT, y, o) {
  o = o || {};
  const P = K.P, hS = Math.round(o.h || (rT * 3.2 + 5)), R0 = rT + 1.3, stN = baseName(P.roofStairs || P.trimStairs || 'stone_brick_stairs');
  K.taper(cx, cz, R0, 0, y + 1, y + hS, K.r('roof'), { thick: 1.3, ease: t => 1 - Math.pow(1 - t, 1.8), wallFn: (x, yy) => ((yy - y) % 6 === 4 && o.band !== false ? K.m(o.bandM || 'accent') : K.m('roof')) });
  // the flared lip
  for (let dz = -Math.ceil(R0) - 2; dz <= Math.ceil(R0) + 2; dz++) for (let dx = -Math.ceil(R0) - 2; dx <= Math.ceil(R0) + 2; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > R0 + 0.45 && d <= R0 + 1.45) K.setIfAir(cx + dx, y + 1, cz + dz, stairsSt(stN, ornFace(cx + dx, cz + dz, cx, cz), 'bottom'));
  }
  // pinnacles
  const np = rT >= 7 ? 8 : rT >= 4 ? 4 : 0;
  for (let i = 0; i < np; i++) {
    const a = (i + 0.5) / np * Math.PI * 2, px = cx + Math.round(Math.cos(a) * (rT + 0.2)), pz = cz + Math.round(Math.sin(a) * (rT + 0.2)), ph = 3 + (rT >> 2);
    K.box(px, y + 1, pz, px, y + ph, pz, K.m('frame'));
    K.set(px, y + ph + 1, pz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }));
  }
  // finial
  const top = y + hS;
  K.box(cx, top + 1, cz, cx, top + 2, cz, K.b(baseName(P.light)));
  K.box(cx, top + 3, cz, cx, top + 4 + (rT >> 2), cz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }));
  return top + 5 + (rT >> 2);
}

/* ---------- serpent statue ----------
 * a body that coils up from the ground or the sea, thickest in the middle, with a dorsal crest, a head with jaws,
 * horns and glowing eyes, looking out along angle o.look */
function ornSerpent(K, x0, y0, z0, o) {
  o = o || {};
  const H = o.H || 30, R = o.R || 8, rb = o.r || 2.6, turns = o.turns || 1.25, a0 = o.a0 || 0, look = o.look === undefined ? a0 : o.look;
  const body = o.body || 'accent', belly = o.belly || 'trim', crest = o.crest || 'frame', N = Math.max(40, Math.round(H * 2));
  const pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, th = a0 + t * turns * Math.PI * 2, rad = o.Rfn ? o.Rfn(t, y0 + H * Math.pow(t, 1.1)) : R * (1 - 0.8 * t);
    let x = x0 + Math.cos(th) * rad, z = z0 + Math.sin(th) * rad;
    const y = y0 + H * Math.pow(t, 1.1);
    // the neck leans out towards where it looks
    const lean = Math.max(0, (t - 0.75) / 0.25);
    x += Math.cos(look) * lean * R * 0.9; z += Math.sin(look) * lean * R * 0.9;
    pts.push([x, y, z, rb * (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.78 * t)))]);
  }
  const scale = (x, y, z) => (o.ifAir && !K.air(x, y, z) ? null : (x * 3 + y * 5 + z * 7) % 5 === 0 ? K.m(belly) : K.m(body));
  for (let i = 1; i < pts.length; i++) K.tube(pts[i - 1], pts[i], pts[i - 1][3], null, { r1: pts[i][3], caps: true, wallFn: scale });
  // crest along the back
  for (let i = 3; i < pts.length - 4; i += 3) {
    const p = pts[i], len = Math.max(1, Math.round(p[3] * 0.8));
    for (let k = 1; k <= len; k++) K.setIfAir(Math.round(p[0]), Math.round(p[1] + p[3]) + k, Math.round(p[2]), K.m(crest));
  }
  // head
  const e = pts[pts.length - 1], hr = Math.max(2, rb * 1.15), hx = Math.cos(look), hz = Math.sin(look);
  const snout = [e[0] + hx * hr * 2.6, e[1] + 0.6, e[2] + hz * hr * 2.6];
  K.tube([e[0], e[1], e[2]], snout, hr, null, { r1: hr * 0.55, caps: true, wallFn: scale });
  K.tube([e[0], e[1] - hr * 0.7, e[2]], [snout[0] + hx, snout[1] - hr * 1.2, snout[2] + hz], hr * 0.6, null, { r1: hr * 0.35, caps: true, wallFn: () => K.m(belly) });
  for (const s of [-1, 1]) {
    const px = -hz * s, pz = hx * s;
    K.set(Math.round(e[0] + hx * hr * 0.8 + px * hr * 0.9), Math.round(e[1] + hr * 0.5), Math.round(e[2] + hz * hr * 0.8 + pz * hr * 0.9), K.b(o.eye || 'sea_lantern'));
    K.tube([e[0] + px * hr * 0.6, e[1] + hr * 0.7, e[2] + pz * hr * 0.6], [e[0] - hx * hr * 2.2 + px * hr * 1.2, e[1] + hr * 2.6, e[2] - hz * hr * 2.2 + pz * hr * 1.2], 0.9, K.m(crest), { r1: 0.3, caps: true });
  }
  return { top: Math.round(e[1] + hr * 3), box: [Math.round(x0 - R - 4), y0, Math.round(z0 - R - 4), Math.round(x0 + R + 4), Math.round(e[1] + hr * 3), Math.round(z0 + R + 4)] };
}

/* ---------- sculpted pillar ----------
 * a square beam that climbs in right-angle steps, branching into arms, framed at the edges with glowing inlay on its
 * faces; pods hang from the arm ends on chains */
function ornGlyph(K, x, y, z, o) {
  o = o || {};
  const w = o.w || 1, H = o.H || 40, r = K.rng, frame = o.frame || 'frame', inlay = o.inlay || 'glassBlock', glow = o.glow || baseName(K.P.light);
  const seg = (a, b) => {
    const ax = Math.min(a[0], b[0]) - w, bx = Math.max(a[0], b[0]) + w, ay = Math.min(a[1], b[1]) - w, by = Math.max(a[1], b[1]) + w, az = Math.min(a[2], b[2]) - w, bz = Math.max(a[2], b[2]) + w;
    const axis = a[0] !== b[0] ? 0 : a[2] !== b[2] ? 2 : 1;
    for (let yy = ay; yy <= by; yy++) for (let zz = az; zz <= bz; zz++) for (let xx = ax; xx <= bx; xx++) {
      const c = [xx, yy, zz], u = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
      const du = Math.abs(c[u[0]] - a[u[0]]), dv = Math.abs(c[u[1]] - a[u[1]]), along = c[axis];
      let m;
      if (du === w && dv === w) m = K.m(frame);
      else if (du === w || dv === w) m = along % 7 === 0 ? K.b(glow) : K.m(inlay);
      else m = K.m(frame);
      K.set(xx, yy, zz, m);
    }
  };
  const dir = o.dir === undefined ? r.int(0, 3) : o.dir, D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let p = [x, y, z], ends = [];
  const h1 = Math.round(H * (0.35 + 0.15 * r.next()));
  let q = [x, y + h1, z]; seg(p, q); p = q;
  // two arms out to either side, each turning upwards
  for (const sgn of [1, -1]) {
    const d = D[(dir + (sgn > 0 ? 0 : 2)) % 4], out = Math.round(H * (0.12 + 0.1 * r.next())), up = Math.round(H * (0.2 + 0.25 * r.next()));
    const a1 = [p[0] + d[0] * out, p[1], p[2] + d[1] * out]; seg(p, a1);
    const a2 = [a1[0], a1[1] + up, a1[2]]; seg(a1, a2);
    const tip = Math.round(out * 0.5), a3 = [a2[0] - d[0] * tip, a2[1], a2[2] - d[1] * tip]; seg(a2, a3);
    ends.push([a2[0] + d[0] * (w + 1), a2[1] - w - 1, a2[2] + d[1] * (w + 1)]);
  }
  q = [x, y + H, z]; seg(p, q);
  K.set(x, y + H + w + 1, z, K.b(glow));
  // hanging pods
  for (const e of ends) if (o.pods !== false) ornPod(K, e[0], e[1], e[2], r.int(3, 7), o);
  return { top: y + H + w + 1 };
}
// a pod on a chain: an upside-down cone with a glowing rim
function ornPod(K, x, y, z, len, o) {
  o = o || {};
  for (let k = 0; k < len; k++) K.set(x, y - k, z, S('chain', { axis: 'y', waterlogged: 'false' }));
  const yt = y - len, R = o.podR || 2;
  K.disc(x, yt, z, R, K.b(baseName(K.P.light)));
  K.taper(x, z, R, 0, yt - 1, yt - R * 2 - 1, K.m(o.podM || 'frame'));
}

/* ---------- a chain or cable between two points ---------- */
function ornCable(K, a, b) {
  const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]), dz = Math.abs(b[2] - a[2]);
  const axis = dy >= dx && dy >= dz ? 'y' : dx >= dz ? 'x' : 'z';
  const n = Math.max(dx, dy, dz, 1);
  for (let i = 0; i <= n; i++) K.setIfAir(Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n), Math.round(a[2] + (b[2] - a[2]) * i / n), S('chain', { axis, waterlogged: 'false' }));
}

/* ---------- arcaded ring walkway ----------
 * a deck of width 2w+1 around (cx, cz) at radius R and height y, with balustrades and lamps, carried on piers with arches
 * between them down to the ground or sea floor. gaps: list of angles where the ring is left open */
function ornRingWalk(K, cx, cz, R, y, w, o) {
  o = o || {};
  const P = K.P, N = Math.max(16, Math.round(R * 6.28)), bay = o.bay || 9, archH = o.archH || Math.min(9, Math.round(bay * 0.8));
  const gaps = o.gaps || [], gapW = o.gapW || 0;
  const inGap = a => gaps.some(g => { let d = Math.abs(a - g) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return d * R < gapW; });
  const E = Math.ceil(R + w) + 2;
  for (let dz = -E; dz <= E; dz++) for (let dx = -E; dx <= E; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > R + w + 0.45 || d <= R - w - 0.55) continue;
    const x = cx + dx, z = cz + dz, a = Math.atan2(dz, dx);
    if (inGap(a)) continue;
    const col = Math.round((a + Math.PI) / (Math.PI * 2) * N), edge = d > R + w - 0.55 || d <= R - w + 0.45, mid = Math.abs(d - R) < 0.5;
    K.set(x, y, z, edge ? K.m('trim') : mid ? K.m(o.inlay || 'accent') : K.m(o.floor || 'floor2'));
    for (let k = 1; k <= 4; k++) if (!edge) K.set(x, y + k, z, 'air');
    if (edge) {
      K.set(x, y + 1, z, col % bay === 0 ? K.m('frame') : K.b(baseName(P.rail)));
      if (col % bay === 0) K.set(x, y + 2, z, lanternSt(P.lantern, false));
      // the arcade under the deck: piers, a solid frieze and arches between the piers
      const ph = col % bay, depth = ph <= 1 ? 999 : Math.round(2 + archH * (1 - Math.sin(Math.PI * (ph - 1) / (bay - 1))));
      for (let k = 1; k <= depth; k++) {
        const yy = y - k;
        if (yy < 1) break;
        const s = stName(K.get(x, yy, z));
        if (s !== 'air' && s !== 'water' && !/kelp|seagrass|coral/.test(s)) break;
        K.set(x, yy, z, k <= 1 ? K.m('trim') : ph <= 1 ? K.m('frame') : K.m(o.wallM || 'wall'));
      }
    } else K.set(x, y - 1, z, K.m('trim'));
  }
  K.lit(cx - E, cz - E, cx + E, cz + E);
}

/* ---------- the citadel: the storage hall wrapped inside the main building ----------
 * M is the hall from archHall. A rounded bastion (a superellipse) is built around it with a dressed facade, a grand
 * gate in front of the hall door, a gallery between the hall and the outer wall, a roof terrace on top, stair turrets
 * up to the terrace, corner towers, and tiers of round towers rising from the terrace with turrets around them.
 * o: { y0 base (default the hall floor), foot: 'piles'|'solid'|'none', tiers, turrets, cap, garden } */
function ornCitadel(K, M, o) {
  o = o || {};
  const P = K.P, r = K.rng, A = K.A, g = K.g;
  const cx = (M.bx0 + M.bx1) / 2, cz = (M.bz0 + M.bz1) / 2, icx = Math.round(cx), icz = Math.round(cz);
  const mg = o.margin || 12, rx = (M.bx1 - M.bx0) / 2 + mg, rz = (M.bz1 - M.bz0) / 2 + mg, p = 4;
  const yb = o.y0 === undefined ? M.y : o.y0, Y = M.top + 3;
  const q = (x, z) => Math.pow(Math.abs(x - cx) / rx, p) + Math.pow(Math.abs(z - cz) / rz, p);
  const inS = (x, z) => q(x, z) <= 1;
  const x0 = Math.floor(cx - rx) - 3, x1 = Math.ceil(cx + rx) + 3, z0 = Math.floor(cz - rz) - 3, z1 = Math.ceil(cz + rz) + 3;
  const stN = ornStairs(P), slN = ornSlab(P);
  const per = Math.round(2 * Math.PI * Math.sqrt((rx * rx + rz * rz) / 2)), NB = Math.max(16, Math.round(per / 6));
  const colOf = (x, z) => Math.round((Math.atan2((z - cz) / rz, (x - cx) / rx) + Math.PI) / (2 * Math.PI) * NB * 6);
  const gateW = 3, gateH = 8, isGate = (x, z) => z > cz && Math.abs(x - icx) <= gateW;
  const doorZ = M.door[1];
  // what sits under the citadel
  if (o.foot && o.foot !== 'none') for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!g.inb(x, 0, z) || q(x, z) > 1.08) continue;
    for (let y = yb - 1; y > 0; y--) {
      const s = stName(K.get(x, y, z));
      if (s !== 'air' && s !== 'water' && !/kelp|seagrass|coral/.test(s)) break;
      if (o.foot === 'solid' || (x % 6 === 0 && z % 6 === 0) || q(x, z) > 0.86) K.set(x, y, z, y > yb - 3 ? K.m('trim') : K.m('found'));
    }
  }
  // a moat round the walls, with a bridge to the gate
  if (o.moat) {
    const qm = (x, z, e) => Math.pow(Math.abs(x - cx) / (rx + e), p) + Math.pow(Math.abs(z - cz) / (rz + e), p);
    for (let z = z0 - 12; z <= z1 + 12; z++) for (let x = x0 - 12; x <= x1 + 12; x++) {
      if (!g.inb(x, 0, z) || qm(x, z, 2) <= 1 || qm(x, z, 9) > 1) continue;
      const bank = qm(x, z, 3) <= 1 || qm(x, z, 8) > 1;
      if (z > cz && Math.abs(x - icx) <= 3) { K.set(x, yb - 1, z, K.m('trim')); K.set(x, yb, z, Math.abs(x - icx) === 3 ? K.m('trim') : K.m('floor2')); if (Math.abs(x - icx) === 3) K.set(x, yb + 1, z, K.b(baseName(P.rail))); for (let k = -3; k < -1; k++) K.set(x, yb + k, z, bank ? K.m('wall') : 'water'); continue; }
      for (let k = 1; k <= 3; k++) K.set(x, yb + k, z, 'air');
      if (bank) { for (let k = -4; k <= 0; k++) K.set(x, yb + k, z, K.m(k === 0 ? 'trim' : 'wall')); if (qm(x, z, 8) > 1 && (x + z) % 2 === 0) K.set(x, yb + 1, z, K.b(baseName(P.rail))); }
      else { K.set(x, yb - 4, z, K.m('wall')); for (let k = -3; k <= -1; k++) K.set(x, yb + k, z, 'water'); K.set(x, yb, z, 'air'); }
    }
  }
  // shell, gallery, floors and the roof terrace
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (!g.inb(x, 0, z)) continue;
    const inside = inS(x, z);
    const edge = inside && (!inS(x + 1, z) || !inS(x - 1, z) || !inS(x, z + 1) || !inS(x, z - 1));
    const outer = !inside && (inS(x + 1, z) || inS(x - 1, z) || inS(x, z + 1) || inS(x, z - 1));
    if (!inside && !outer) continue;
    const col = colOf(x, z), bayPos = col % 6, pier = bayPos === 0, face = ornFace(x, z, icx, icz);
    for (let y = yb; y <= Y + 1; y++) {
      const hy = y - yb, gate = isGate(x, z) && hy >= 1 && hy <= gateH - (Math.abs(x - icx) === gateW ? 1 : 0);
      if (outer) {
        if (gate && Math.abs(x - icx) < gateW) continue;
        let m = null;
        if (hy === 0) m = K.m(P.plinth ? 'plinth' : 'trim');
        else if (hy === 1) m = isGate(x, z) ? null : stairsSt(stN, face, 'bottom');
        else if (y === Y) m = K.m('trim');
        else if (y === Y - 1) m = stairsSt(stN, face, 'top');
        else if (y === Y - 2) m = col % 2 ? stairsSt(stN, face, 'top') : null;
        else if (y === Y + 1) m = pier ? K.m('frame') : null;
        else if (pier) m = K.m('frame');
        else if (isGate(x, z) && Math.abs(x - icx) === gateW + 1 && hy <= gateH + 2) m = K.m('frame');
        if (m) K.set(x, y, z, m);
        if (y === Y + 2 && pier && col % 12 === 0) K.set(x, y, z, lanternSt(P.lantern, false));
        continue;
      }
      if (edge) {
        if (gate) { K.set(x, y, z, 'air'); continue; }
        let m;
        if (hy === 0 || y === Y) m = K.m('trim');
        else if (y === Y + 1) m = K.b(baseName(P.rail));
        else if (y >= Y - 3) m = K.m(P.accent ? 'accent' : 'trim');
        else {
          // tall arched windows between the piers
          const wy0 = yb + 4, wy1 = Y - 6;
          const inWin = !pier && bayPos >= 2 && bayPos <= 4 && hy >= 4 && y <= wy1 && !(y === wy1 && bayPos !== 3) && !(y === wy1 - 1 && (bayPos === 2 || bayPos === 4) && false);
          m = inWin ? K.m(o.glass || 'glassBlock') : (bayPos === 1 || bayPos === 5) && hy >= 3 ? K.m(P.wall2 ? 'wall2' : 'wall') : K.m('wall');
          if (y === wy0 - 1 && !pier && bayPos >= 2 && bayPos <= 4) m = K.m('trim');
        }
        K.set(x, y, z, m);
        continue;
      }
      // inside the shell
      if (hy === 0) K.set(x, y, z, K.m('plaza'));
      else if (y === Y) {
        // the roof terrace: paving with inlaid bands that follow the wall, lights set in the bands
        const qv = q(x, z), band = (qv > 0.8 && qv < 0.86) || (qv > 0.45 && qv < 0.5);
        K.set(x, y, z, band ? ((x * 7 + z * 3) % 11 === 0 ? K.b(baseName(P.light)) : K.m(P.accent ? 'accent' : 'trim')) : K.m(o.deck || 'plaza'));
        // planters along the inner band
        if (qv > 0.86 && qv < 0.92 && (x + z) % 3 === 0 && !isGate(x, z)) { K.set(x, y + 1, z, K.b(baseName(P.hedge || 'oak_leaves'))); }
      }
      else if (y === Y - 1) K.set(x, y, z, K.m('trim'));
      else if (y < Y) K.set(x, y, z, 'air');
    }
  }
  // the gate: an arch over the opening, a keystone, lanterns and banners
  const gz = Math.round(cz + rz);
  for (let dx = -gateW; dx <= gateW; dx++) {
    const ah = gateH + 1 - (Math.abs(dx) === gateW ? 1 : 0);
    for (let zz = gz - 1; zz <= gz + 1; zz++) K.set(icx + dx, yb + ah, zz, Math.abs(dx) === gateW ? stairsSt(stN, dx > 0 ? 'west' : 'east', 'top') : K.m('trim'));
  }
  K.set(icx, yb + gateH + 2, gz + 1, K.m(P.accent ? 'accent' : 'frame'));
  for (const s of [-1, 1]) { K.set(icx + s * (gateW + 2), yb + 4, gz + 1, lanternSt(P.lantern, false)); K.set(icx + s * (gateW + 2), yb + 3, gz + 1, K.m('frame')); }
  // the path from the gate to the hall door, with lights
  for (let z = doorZ; z <= gz + 2; z++) for (let x = icx - 2; x <= icx + 2; x++) { K.set(x, yb, z, Math.abs(x - icx) === 2 ? K.m('trim') : K.m('floor2')); for (let k = 1; k <= 5; k++) K.set(x, yb + k, z, 'air'); }
  // lights in the gallery ceiling
  for (let z = z0; z <= z1; z += 5) for (let x = x0; x <= x1; x += 5) if (inS(x, z) && q(x, z) < 0.9 && K.air(x, Y - 2, z)) K.set(x, Y - 1, z, K.b(baseName(P.light)));
  // stair turrets from the gallery up to the terrace, either side of the path
  for (const s of [-1, 1]) {
    const tx = icx + s * 8, tz = Math.round(Math.min(cz + rz - 5, doorZ + 6));
    if (!inS(tx + 3, tz + 3) || !inS(tx - 3, tz - 3)) continue;
    const st = archTower(K, tx, tz, { y0: yb, h: Y - yb, r: 3, shape: 'round', windows: 'slit', cap: 'none', rooms: false, doors: [s > 0 ? 'west' : 'east'], dress: false, fh: Y - yb });
    openAbove(K.ctx, [[tx - 1, Y - 1, tz - 1], [tx + 1, Y - 1, tz + 1], [tx - 1, Y - 2, tz + 1], [tx + 1, Y - 2, tz - 1]], Y);
  }
  // corner towers on the shell
  const corners = [];
  for (const [sx, sz] of o.corners === false ? [] : [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const k = Math.pow(0.5, 1 / p), tx = Math.round(cx + sx * rx * k), tz = Math.round(cz + sz * rz * k), tr = Math.max(4, Math.round(Math.min(rx, rz) * 0.2));
    const t = archTower(K, tx, tz, { y0: Y, h: o.cornerH || Math.round(12 + 6 * A.s + r.int(0, 6)), r: tr, shape: o.cornerShape || 'round', windows: o.cornerShape === 'square' ? 'grid' : 'arch', cap: o.turretCap || 'flare', fh: 6, doors: [sx > 0 ? 'west' : 'east', sz > 0 ? 'north' : 'south'] });
    for (let y = yb; y < Y; y++) for (let dz = -tr - 1; dz <= tr + 1; dz++) for (let dx = -tr - 1; dx <= tr + 1; dx++) {
      const d = Math.hypot(dx, dz), xx = tx + dx, zz = tz + dz;
      if (d > tr + 0.45 || inS(xx, zz) && !(d > tr - 0.55)) continue;
      if (!inS(xx, zz)) K.set(xx, y, zz, (y - yb) % 7 === 6 ? K.m('trim') : K.m('wall'));
    }
    corners.push(t);
    towerDistrict(K, t, archName(r, ['North', 'South', 'East', 'West', 'Dawn', 'Dusk', 'Sea', 'Star'], ['Turret', 'Tower', 'Bastion']), null, ['A corner tower on the citadel wall']);
  }
  // tiers rising from the terrace, each one a dressed round tower with a garden ring on its roof
  const tiers = [];
  let ty = Y, tr = Math.max(7, Math.round(Math.min(rx, rz) * 0.62 + (o.tierBoost || 0)));
  const nT = o.tiers !== undefined ? o.tiers : (A.size === 'medium' ? 2 : A.size === 'large' ? 3 : 4);
  const caps = ['flare', 'cupola', 'flare', 'dome'];
  const topCap = o.cap || caps[r.int(0, caps.length - 1)];
  for (let i = 0; i < nT && tr >= 4; i++) {
    const last = i === nT - 1 || Math.round(tr * 0.72) < 4;
    const floors = last ? r.int(2, 3) : r.int(2, 3) + (i === 0 ? 1 : 0), fh = i === 0 ? 7 : 6;
    const t = archTower(K, icx, icz, { y0: ty, h: floors * fh, r: tr, shape: o.shape || 'round', windows: i % 2 ? 'arch' : 'band', cap: last ? topCap : 'deck', fh, balc: last ? 0 : 0, doors: ['south', 'north', 'east', 'west'] });
    tiers.push(t);
    const nr = Math.round(tr * 0.72);
    if (!last) {
      // garden ring between this tier's wall and the next one
      for (let dz = -tr; dz <= tr; dz++) for (let dx = -tr; dx <= tr; dx++) {
        const d = Math.hypot(dx, dz);
        if (d >= tr - 0.55 || d <= nr + 1.45) continue;
        const x = icx + dx, z = icz + dz;
        if (d > tr - 2.5 && (Math.abs(dx) > 2 && Math.abs(dz) > 2)) { K.set(x, t.yT, z, 'grass_block'); if (r.chance(0.35)) K.set(x, t.yT + 1, z, r.chance(0.5) ? K.b(baseName(P.hedge || 'oak_leaves')) : r.pick(P.flowers || ['poppy'])); }
      }
    }
    ty = t.yT; tr = nr;
    if (last) break;
  }
  // turrets around the first tier
  const nTur = o.turrets === undefined ? (A.size === 'medium' ? 0 : 4) : o.turrets;
  const t0 = tiers[0];
  if (t0 && nTur) for (let i = 0; i < nTur; i++) {
    const a = (i + 0.5) / nTur * Math.PI * 2, tR = Math.max(3, Math.round(t0.r0 * 0.28)), dd = t0.r0 + tR - 1;
    const tx = Math.round(icx + Math.cos(a) * dd), tz = Math.round(icz + Math.sin(a) * dd);
    if (!inS(tx + tR, tz + tR) || !inS(tx - tR, tz - tR)) continue;
    const t = archTower(K, tx, tz, { y0: Y, h: t0.yT - Y + 6 + r.int(0, 6), r: tR, shape: 'round', windows: 'arch', cap: 'flare', fh: 6, rooms: tR >= 5, doors: [ornFace(tx, tz, icx, icz) === 'east' ? 'west' : ornFace(tx, tz, icx, icz) === 'west' ? 'east' : ornFace(tx, tz, icx, icz) === 'north' ? 'south' : 'north'] });
    if (o.cables !== false && tiers.length > 1) ornCable(K, [tx, t.top - 2, tz], [icx + Math.round(Math.cos(a) * (tiers[tiers.length - 1].r0 + 1)), tiers[tiers.length - 1].yT - 1, icz + Math.round(Math.sin(a) * (tiers[tiers.length - 1].r0 + 1))]);
  }
  const top = tiers.length ? tiers[tiers.length - 1].top : Y;
  K.lit(x0 - 2, z0 - 2, x1 + 2, z1 + 2);
  const title = o.title || 'The Citadel';
  K.district({ key: 'landmark', title, kind: 'Citadel', box: [x0, yb, z0, x1, top, z1], cut: Y + 6,
    items: ['The storage hall is inside the citadel, behind the grand gate', 'A gallery runs round the hall under ' + (Y - yb) + '-block arched windows', tiers.length + ' tiers rise from the roof terrace, ' + (o.turrets === 0 ? 'with' : 'with ' + nTur + ' turrets and') + ' 4 corner towers', 'Stair turrets either side of the gate lead up to the terrace'],
    levels: tiers.map((t, i) => ({ label: 'Tier ' + (i + 1), y: t.y0, cut: t.y0 + 5 })) });
  return { cx: icx, cz: icz, rx, rz, Y, yb, top, tiers, corners, inS, gate: [icx, gz] };
}

/* ---------- islets and reefs for the sea ---------- */
// sand islands with grass, palms (jungle trees) and rocks; recorded as natural ground. keep(x, z) says where not to put them
function ornIslets(K, G, n, keep, o) {
  o = o || {};
  const g = K.g, r = K.rng, sea = G.sea, before = g.data.slice();
  const made = [];
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
    const R = r.int(5, o.maxR || 16), x = r.int(R + 4, g.sx - R - 5), z = r.int(R + 4, g.sz - R - 5);
    if (keep && keep(x, z, R)) continue;
    if (made.some(m => Math.hypot(m[0] - x, m[1] - z) < m[2] + R + 6)) continue;
    const nz = makeNoise2(K.A.seed + x * 13 + z * 7);
    for (let dz = -R - 3; dz <= R + 3; dz++) for (let dx = -R - 3; dx <= R + 3; dx++) {
      const qq = Math.hypot(dx, dz) / R + 0.3 * fbm(nz, (x + dx) / 7, (z + dz) / 7, 2);
      if (qq > 1.15) continue;
      const xx = x + dx, zz = z + dz, t = G.top[zz * g.sx + xx];
      const h = Math.round(sea + 1 + (1 - qq) * (o.height || 5));
      const top = qq > 1 ? sea - 1 - Math.round((qq - 1) * 10) : h;
      for (let y = Math.max(1, t); y <= top; y++) g.set(xx, y, zz, y === top ? (qq > 0.72 || top <= sea + 1 ? 'sand' : 'grass_block') : y > top - 3 ? 'sand' : mixPick(r, [['stone', 70], ['andesite', 20], ['sandstone', 10]]));
      if (top > t) G.top[zz * g.sx + xx] = top;
      if (qq < 0.6 && top > sea + 1 && r.chance(0.05)) treeAt(K.ctx, xx, top + 1, zz, r.pick(o.trees || ['jungle', 'oak', 'acacia']));
      else if (qq < 0.9 && top > sea && r.chance(0.08)) g.set(xx, top + 1, zz, r.pick(['grass', 'fern', 'dead_bush']));
    }
    // a sea stack on some
    if (r.chance(o.stacks || 0.25)) K.taper(x + r.int(-3, 3), z + r.int(-3, 3), r.int(3, 5), 1, sea, sea + r.int(10, 26), () => K.b(mixPick(r, [['stone', 60], ['andesite', 20], ['tuff', 10], ['mossy_cobblestone', 10]])));
    made.push([x, z, R]);
  }
  if (K.natural) for (let i = 0; i < g.data.length; i++) if (g.data[i] !== before[i]) K.natural[i] = g.data[i];
  return made;
}
// coral gardens: clusters of coral blocks, fans and sea pickles on the shallower sea floor
function ornReef(K, G, n) {
  const g = K.g, r = K.rng, before = g.data.slice();
  const kinds = ['tube', 'brain', 'bubble', 'fire', 'horn'];
  for (let i = 0; i < n; i++) {
    const x = r.int(6, g.sx - 7), z = r.int(6, g.sz - 7), R = r.int(4, 10), kind = r.pick(kinds), k2 = r.pick(kinds);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (Math.hypot(dx, dz) > R || !r.chance(0.45)) continue;
      const xx = x + dx, zz = z + dz, t = G.top[zz * g.sx + xx];
      if (t < 2 || t >= G.sea - 2 || stName(g.get(xx, t + 1, zz)) !== 'water') continue;
      const roll = r.next(), kk = roll < 0.5 ? kind : k2;
      if (roll < 0.4) { const hh = r.int(1, 3); for (let k = 1; k <= hh; k++) g.set(xx, t + k, zz, kk + '_coral_block'); if (stName(g.get(xx, t + hh + 1, zz)) === 'water') g.set(xx, t + hh + 1, zz, S(kk + '_coral', { waterlogged: 'true' })); }
      else if (roll < 0.75) g.set(xx, t + 1, zz, S(kk + '_coral_fan', { waterlogged: 'true' }));
      else if (roll < 0.85) g.set(xx, t + 1, zz, S('sea_pickle', { pickles: String(r.int(1, 4)), waterlogged: 'true' }));
    }
  }
  if (K.natural) for (let i = 0; i < g.data.length; i++) if (g.data[i] !== before[i]) K.natural[i] = g.data[i];
}

/* ---------- carved stone head ----------
 * a colossal head on a plinth looking towards `face` (north/south/east/west): brow ridge, deep eye sockets (glowing
 * at the back if o.glow), a long nose, a mouth slot, ears, and a crown (o.crown 'band' | 'hat' | 'horns' | 'none') */
function ornHead(K, x, y, z, o) {
  o = o || {};
  const R = o.R || 6, face = o.face || 'south', d = DIRS[face], fx = d[0], fz = d[2], rx = -fz, rz = fx;
  const mat = o.mat || 'wall', acc = o.acc || 'trim', hy = Math.round(R * 1.35), ry = R * 1.35, rw = R * 0.95;
  const plinth = o.plinth === undefined ? Math.round(R * 0.8) : o.plinth;
  // plinth with a cornice
  for (let k = 0; k < plinth; k++) for (let a = -R - 1; a <= R + 1; a++) for (let b = -R - 1; b <= R + 1; b++) K.set(x + a, y + k, z + b, k === plinth - 1 ? K.m(acc) : K.m(o.plinthM || 'found'));
  const cy = y + plinth + hy;
  const E = Math.ceil(R * 1.6) + 2;
  for (let dy = -hy - 1; dy <= hy + 4; dy++) for (let a = -E; a <= E; a++) for (let b = -E; b <= E; b++) {
    // local: u across the face (right), v up, w forward
    const u = a * rx + b * rz, w = a * fx + b * fz, v = dy;
    const q = (u / (R + 0.45)) ** 2 + (v / (ry + 0.45)) ** 2 + (w / (rw + 0.45)) ** 2;
    let m = null;
    const vn = v / ry;
    if (q <= 1) {
      m = K.m(mat);
      // eye sockets
      if (vn > 0.08 && vn < 0.32 && Math.abs(Math.abs(u) - R * 0.38) < R * 0.2 && w > rw * 0.55) m = w > rw * 0.75 ? 'air' : (o.glow ? K.b(o.glow) : K.m(acc));
      // mouth
      if (vn > -0.62 && vn < -0.52 && Math.abs(u) < R * 0.32 && w > rw * 0.7) m = 'air';
    }
    // brow ridge
    if (!m && vn > 0.3 && vn < 0.44 && Math.abs(u) < R * 0.75 && w > 0 && w <= rw + 1.1 && q <= 1.18) m = K.m(acc);
    // nose: a wedge down the middle of the face
    if (!m && vn > -0.4 && vn < 0.3 && Math.abs(u) <= Math.max(1, R * 0.12) && w > 0 && w <= rw + 0.6 + (0.3 - vn) * R * 0.5 && q <= 1.45) m = K.m(mat);
    // ears
    if (!m && Math.abs(vn) < 0.25 && Math.abs(u) > R && Math.abs(u) <= R + 1.4 && Math.abs(w) < R * 0.25) m = K.m(mat);
    // chin and neck down to the plinth
    if (!m && v < -ry * 0.75 && v >= -hy - 1 && Math.abs(u) < R * 0.7 && Math.abs(w) < rw * 0.75) m = K.m(mat);
    // crown
    if (!m && o.crown && o.crown !== 'none') {
      if (o.crown === 'band' && vn > 0.6 && vn < 0.95 && q > 0.9 && q <= 1.25) m = K.m(acc);
      if (o.crown === 'hat' && v > ry * 0.7 && v <= ry + 3 && u * u + w * w <= (R * 0.85) ** 2) m = K.m(o.hatM || 'roof');
      if (o.crown === 'horns') for (const sgn of [-1, 1]) { const hu = u - sgn * R * 0.8, hv = v - ry * 0.55; if (hv > 0 && hv < R * 1.2 && Math.abs(w) < 1.2 && Math.abs(hu - sgn * hv * 0.5) < Math.max(0.8, 1.6 - hv / R)) m = K.m(acc); }
    }
    if (m) K.set(x + a, cy + dy, z + b, m);
  }
  return { top: cy + hy + 4, box: [x - E, y, z - E, x + E, cy + hy + 4, z + E] };
}

/* ---------- crystal cluster: tilted prisms with a glowing core ---------- */
function ornCrystal(K, x, y, z, o) {
  o = o || {};
  const r = K.rng, n = o.n || r.int(3, 7), H = o.H || 14, shell = o.shell || 'purple_stained_glass', core = o.core || 'amethyst_block', glow = o.glow || 'sea_lantern';
  let top = y;
  for (let i = 0; i < n; i++) {
    const main = i === 0, h = main ? H : Math.round(H * (0.35 + 0.45 * r.next())), a = r.next() * Math.PI * 2, tilt = main ? 0.15 : 0.35 + 0.4 * r.next();
    const bx = x + (main ? 0 : Math.round(Math.cos(a) * (2 + r.int(0, 2)))), bz = z + (main ? 0 : Math.round(Math.sin(a) * (2 + r.int(0, 2))));
    const tx = bx + Math.cos(a) * h * tilt, tz = bz + Math.sin(a) * h * tilt, rb = Math.max(1, (main ? 0.26 : 0.2) * h);
    K.tube([bx, y, bz], [tx, y + h, tz], rb, null, { r1: 0.3, caps: true, wallFn: (xx, yy, zz, t) => {
      const px = bx + (tx - bx) * t, pz = bz + (tz - bz) * t, dd = Math.hypot(xx - px, zz - pz), rr = rb + (0.3 - rb) * t;
      return dd < rr - 1.2 ? (t < 0.75 && (yy % 4 === 0) ? K.b(glow) : K.b(core)) : K.b(shell);
    } });
    top = Math.max(top, y + h + 1);
  }
  return { top, box: [x - 6, y, z - 6, x + 6, top, z + 6] };
}

/* ---------- tiered fountain ---------- */
function ornFountain(K, x, y, z, R, o) {
  o = o || {};
  const P = K.P;
  for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > R + 0.45) continue;
    if (d > R - 0.55) { K.set(x + dx, y, z + dz, K.m('trim')); K.set(x + dx, y + 1, z + dz, slabSt(ornSlab(P), 'bottom')); }
    else { K.set(x + dx, y - 1, z + dz, K.m('trim')); K.set(x + dx, y, z + dz, 'water'); K.set(x + dx, y + 1, z + dz, 'air'); }
  }
  const tiers = R >= 6 ? 3 : 2;
  let yy = y, rr = Math.max(2, Math.round(R * 0.45));
  for (let i = 0; i < tiers; i++) {
    const h = 3;
    K.box(x, yy, z, x, yy + h, z, K.m('frame'));
    yy += h + 1;
    for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) { const d = Math.hypot(dx, dz); if (d > rr + 0.45) continue; K.set(x + dx, yy, z + dz, d > rr - 0.55 ? K.m('trim') : 'water'); if (d <= rr - 0.55) K.set(x + dx, yy - 1, z + dz, K.m('trim')); }
    rr = Math.max(1, rr - 1);
  }
  K.set(x, yy + 1, z, K.b(baseName(P.light)));
  K.set(x, yy + 2, z, 'water');
  for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + Math.PI / 4; K.set(Math.round(x + Math.cos(a) * (R - 1.5)), y - 1, Math.round(z + Math.sin(a) * (R - 1.5)), K.b(baseName(P.light))); }
  K.lit(x - R - 2, z - R - 2, x + R + 2, z + R + 2);
  return yy + 2;
}

/* ---------- monumental arch ----------
 * a gate arch facing along `face`: two piers with pilasters, a round arch, a frieze, a cornice and a keystone */
function ornArch(K, x, y, z, o) {
  o = o || {};
  const P = K.P, W = o.W || 7, H = o.H || 10, pw = o.pier || 3, D = o.D || 2, face = o.face || 'south', d = DIRS[face];
  const axisX = d[2] !== 0; // the arch spans along x when it faces north or south
  const half = Math.floor(W / 2), top = H + half + 4, stN = ornStairs(P);
  for (let v = 0; v <= top; v++) for (let u = -half - pw; u <= half + pw; u++) for (let w = -D; w <= D; w++) {
    const xx = axisX ? x + u : x + w, zz = axisX ? z + w : z + u;
    const inOpen = Math.abs(u) <= half && (v < H || Math.hypot(u, v - H) < half + 0.5);
    if (inOpen && v > 0) { K.set(xx, y + v, zz, 'air'); continue; }
    let m;
    if (v === 0) m = K.m('trim');
    else if (v === top) m = K.m('trim');
    else if (v === top - 1) m = Math.abs(w) === D ? stairsSt(stN, face === 'south' || face === 'north' ? (w > 0 ? 'north' : 'south') : (w > 0 ? 'west' : 'east'), 'top') : K.m('trim');
    else if (v >= top - 3) m = K.m(P.accent ? 'accent' : 'trim');
    else if (Math.abs(u) <= half + 1 && Math.hypot(u, v - H) < half + 1.5 && v >= H) m = K.m('trim');
    else if ((Math.abs(u) === half + pw || Math.abs(u) === half + 1) && Math.abs(w) === D) m = K.m('frame');
    else m = K.m('wall');
    K.set(xx, y + v, zz, m);
  }
  // keystone and lanterns
  const kx = axisX ? x : x + d[0] * (D + 1), kz = axisX ? z + d[2] * (D + 1) : z;
  K.set(kx, y + H + half + 1, kz, K.m(P.accent ? 'accent' : 'frame'));
  for (const s of [-1, 1]) { const lx = axisX ? x + s * (half + 2) : x + d[0] * (D + 1), lz = axisX ? z + d[2] * (D + 1) : z + s * (half + 2); K.set(lx, y + Math.round(H * 0.6), lz, lanternSt(P.lantern, false)); }
  for (const s of [-1, 1]) { const px = axisX ? x + s * (half + 1 + (pw >> 1)) : x, pz = axisX ? z : z + s * (half + 1 + (pw >> 1)); K.set(px, y + top + 1, pz, K.m('frame')); K.set(px, y + top + 2, pz, lanternSt(P.lantern, false)); }
  K.lit(x - half - pw - 2, z - half - pw - 2, x + half + pw + 2, z + half + pw + 2);
  return { top: y + top + 2 };
}

/* ---------- a brazier on a short pillar ---------- */
function ornBrazier(K, x, y, z, o) {
  o = o || {};
  const h = o.h || 3;
  K.box(x, y, z, x, y + h - 1, z, K.m(o.mat || 'frame'));
  K.set(x, y + h, z, S(o.soul ? 'soul_campfire' : 'campfire', { facing: 'north', lit: 'true', signal_fire: 'false', waterlogged: 'false' }));
}

/* ---------- relief on a box: plinth, pilasters every `step`, ledges every `band`, cornice and parapet ---------- */
function ornDressBox(K, x0, z0, x1, z1, y0, y1, o) {
  o = o || {};
  const P = K.P, stN = ornStairs(P), step = o.step || 5, band = o.band || 0;
  const cells = [];
  for (let x = x0 - 1; x <= x1 + 1; x++) { cells.push([x, z0 - 1, 'south']); cells.push([x, z1 + 1, 'north']); }
  for (let z = z0; z <= z1; z++) { cells.push([x0 - 1, z, 'east']); cells.push([x1 + 1, z, 'west']); }
  for (const [x, z, face] of cells) {
    const corner = (x === x0 - 1 || x === x1 + 1) && (z === z0 - 1 || z === z1 + 1);
    const along = face === 'south' || face === 'north' ? x - x0 : z - z0;
    for (let y = y0; y <= y1; y++) {
      if (!K.air(x, y, z)) continue;
      const d = DIRS[face], wx = x + d[0], wz = z + d[2];
      if (y > y0 && K.air(wx, y, wz)) continue;
      let m = null;
      if (y === y0) m = K.m(P.plinth ? 'plinth' : 'trim');
      else if (y === y0 + 1) m = corner ? K.m('frame') : stairsSt(stN, face, 'bottom');
      else if (y === y1) m = K.m('trim');
      else if (y === y1 - 1) m = corner ? K.m('frame') : stairsSt(stN, face, 'top');
      else if (corner || along % step === 0) m = K.m('frame');
      else if (band && (y - y0) % band === 0) m = slabSt(ornSlab(P), 'top');
      if (m) K.set(x, y, z, m);
    }
  }
}
