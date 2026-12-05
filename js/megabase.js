/* Megabase Maker - the generator: the program, placement, ground shaping, every building, the path and bridge
 * network, the grounds, lighting, and a guide to what is where. */
'use strict';

const PLAZA_DEPTH = { medium: 13, large: 15, massive: 19 };
const TOWER_CAP = { modern: 'deck', fantasy: 'cone', organic: 'cone', industrial: 'deck', evolving: 'spire' };
const CHIMNEY_MAT = { fantasy: [['cobbled_deepslate', 60], ['deepslate_bricks', 40]], organic: [['cobblestone', 60], ['mossy_cobblestone', 40]], industrial: 'bricks', evolving: [['cobblestone', 50], ['bricks', 50]] };
const WING_ERAS = [0, 1, 1, 2, 1, 2, 0, 2, 1, 2, 1, 2, 1];

function paletteFor(style, era) {
  const P = Object.assign({}, style.P);
  let win = style.window;
  if (style.eras && era !== undefined) { const E = style.eras[clamp(era, 0, style.eras.length - 1)]; Object.assign(P, E.P); win = E.window || win; }
  return { P, window: win };
}
function frameOf(g, M) { return new Frame(g, M.x0, M.z0, M.x1, M.z1, M.front); }
// world-space test for the cells of a frame from ring r inwards
function interiorOf(fr, r) {
  const xa = fr.X(r, r), xb = fr.X(fr.W - 1 - r, fr.D - 1 - r), za = fr.Z(r, r), zb = fr.Z(fr.W - 1 - r, fr.D - 1 - r);
  const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb), z0 = Math.min(za, zb), z1 = Math.max(za, zb);
  return (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
}
function blockFoot(L, x0, z0, x1, z1, margin) {
  for (let z = Math.max(0, z0 - margin); z <= Math.min(L.gz - 1, z1 + margin); z++) for (let x = Math.max(0, x0 - margin); x <= Math.min(L.gx - 1, x1 + margin); x++) {
    const j = z * L.gx + x, inside = x >= x0 && x <= x1 && z >= z0 && z <= z1;
    L.blocked[j] = Math.max(L.blocked[j], inside ? 2 : 1);
  }
}
// a door port: stub cells running out from the door cell on the front edge
function makePort(front, x, z, y, len) {
  const d = DIRS[front], px = Math.abs(d[2]), pz = Math.abs(d[0]);
  const stub = [];
  for (let k = 1; k <= Math.max(3, len || 3); k++) stub.push([x + d[0] * k, z + d[2] * k]);
  return { out: stub[stub.length - 1], stub, wide: [[0, 0], [px, pz], [-px, -pz]], y };
}
// a port for a door R cells from the centre of a module: the stub runs past the footprint and its margin
function centrePort(M, cx, cz, R, y) {
  const f = M.front, d = DIRS[f];
  const edge = f === 'north' ? cz - M.z0 : f === 'south' ? M.z1 - cz : f === 'east' ? M.x1 - cx : cx - M.x0;
  return makePort(f, cx + d[0] * R, cz + d[2] * R, y, edge - R + 3);
}
// a door through a tower wall at distance R from the centre, towards dir
function towerDoor(ctx, P, cx, cz, R, y, dir) {
  const d = DIRS[dir], x = cx + d[0] * R, z = cz + d[2] * R;
  ctx.g.fill(x - d[0], y + 1, z - d[2], x - d[0], y + 2, z - d[2], 'air');
  doorAt(ctx, x, y + 1, z, OPP[dir], P.wood, 'left');
  ctx.g.set(x, y, z, pm(ctx, P, 'floor2'));
  reserve(ctx, Math.min(x, x - 2 * d[0]), y + 1, Math.min(z, z - 2 * d[2]), Math.max(x, x - 2 * d[0]), y + 2, Math.max(z, z - 2 * d[2]));
  return [x, z];
}
// walk out of a spiral stair at level Y towards dir until inside(x, z) says the far side is reached
function tunnelOut(ctx, P, path, Y, dir, inside, maxLen) {
  const g = ctx.g, d = DIRS[dir];
  let best = null, bp = -1e9;
  for (const [x, h, z] of path) if (h === Y) { const pr = x * d[0] + z * d[2]; if (pr > bp) { bp = pr; best = [x, z]; } }
  if (!best) return false;
  let [x, z] = best;
  for (let k = 0; k < (maxLen || 10); k++) {
    x += d[0]; z += d[2];
    if (inside(x, z)) { reserve(ctx, x, Y + 1, z, x + d[0], Y + 2, z + d[2]); return true; }
    g.fill(x, Y + 1, z, x, Y + 2, z, 'air');
    g.set(x, Y, z, pm(ctx, P, 'floor2'));
    reserve(ctx, x, Y + 1, z, x, Y + 2, z);
  }
  return false;
}

/* ---------- the storage hall ---------- */
function buildHall(ctx, L, M) {
  const g = ctx.g, st = L.style, P = M.P, y = M.y;
  const fr = new Frame(g, M.bx0, M.bz0, M.bx1, M.bz1, 'south');
  const W = fr.W, D = fr.D, c = (W - 1) >> 1, fh = 16;
  const H = { fr, P, y, F: 1, fh, window: M.window, bay: st.bay + 1, hall: true, door: { u: c, w: 5, tall: 3 }, timber: false, jetty: false, porch: false };
  M.H = H; M.fr = fr;
  buildHallBasement(ctx, H);
  const top = buildShell(ctx, H);
  H.top = top;
  // the nave is open to the roof, except under a flat roof
  const roofKind = st.roofs.hall, flat = roofKind === 'flat' || L.setting === 'cave' && roofKind !== 'sawtooth' && false;
  if (!flat && roofKind !== 'sawtooth') fr.fill(2, top, 2, W - 3, top, D - 3, 'air');
  // mezzanine galleries along both sides, on corbels
  for (const [a, b, inner, face] of [[2, 7, 7, fr.dir('left')], [W - 8, W - 3, W - 8, fr.dir('right')]]) {
    fr.fill(a, y + 8, 2, b, y + 8, D - 3, pm(ctx, P, 'floor'));
    for (let v = 2; v <= D - 3; v++) fr.set(inner, y + 7, v, stairsSt(baseName(P.trimStairs), face, 'top'));
  }
  // roof
  const axis = AXIS_OF[fr.dir('back')], x0 = Math.min(fr.X(0, 0), fr.X(W - 1, D - 1)), x1 = Math.max(fr.X(0, 0), fr.X(W - 1, D - 1));
  const z0 = Math.min(fr.Z(0, 0), fr.Z(W - 1, D - 1)), z1 = Math.max(fr.Z(0, 0), fr.Z(W - 1, D - 1));
  const planes = [fr.Z(0, 1), fr.Z(0, D - 2)];
  let roofTop = top;
  const RP = st.key === 'organic' ? Object.assign({}, P, { roof: [['mossy_cobblestone', 70], ['moss_block', 30]], roofStairs: P.roofAltStairs, roofSlab: P.roofAltSlab }) : P;
  if (roofKind === 'flat' || L.setting === 'cave' && roofKind !== 'sawtooth' && W > 40) {
    flatRoof(ctx, Object.assign({}, H, { top }), 'glass');
    for (let v = 3; v <= D - 4; v++) for (let u = c - 2; u <= c + 2; u++) fr.set(u, top, v, blk(baseName(P.glassBlock || 'glass')));
    roofTop = top + 1;
  } else if (roofKind === 'sawtooth') {
    roofTop = sawtoothRoof(ctx, P, x0 - 1, z0 - 1, x1 + 1, z1 + 1, top, axis === 'z' ? 'x' : 'z', interiorOf(fr, 2));
  } else {
    const kind = L.setting === 'cave' ? 'barrel' : roofKind === 'steep' && W >= 27 ? 'gambrel' : roofKind;
    roofTop = profileRoof(ctx, RP, x0, z0, x1, z1, top, axis, kind, 1, { gables: { planes, inset: 1, mat: P.wall }, finial: st.key === 'modern' ? null : blk(baseName(P.fence)) });
    // rose window in the front gable
    if (st.key === 'fantasy' || st.key === 'evolving' || st.key === 'organic') {
      const cy = top + 6, rr = W >= 27 ? 4 : 3;
      for (let dy = -rr; dy <= rr; dy++) for (let du = -rr; du <= rr; du++) {
        const d = Math.hypot(du, dy), u = c + du;
        const cur = fr.get(u, cy + dy, 1);
        if (d > rr + 0.45 || cur === 'air' || /stairs|slab/.test(cur)) continue;
        fr.set(u, cy + dy, 1, d > rr - 0.6 ? pm(ctx, P, 'trim') : blk(baseName(P.glassBlock || 'glass')));
      }
    }
    // the organic longhouse: a glass end wall towards the water
    if (st.key === 'organic') for (let u = 2; u <= W - 3; u++) for (let yy = y + 3; yy < top + 8; yy++) { const cur = fr.get(u, yy, D - 2); if (cur !== 'air' && !/stairs|slab/.test(cur) && !/chest|hopper|furnace/.test(cur)) fr.set(u, yy, D - 2, blk(baseName(P.glassBlock || 'glass'))); }
  }
  // corner stair turrets: from the sorter room up past the eaves, with doors at all three levels
  const round = st.tower === 'round', R = round ? 3 : 2;
  const RES = { east: 1, south: 2, west: 3, north: 0 };
  const insideHall = (x, z) => { for (let u = 2; u <= W - 3; u++) for (const v of [3, 4, 5]) if (fr.X(u, v) === x && fr.Z(u, v) === z) return true; return false; };
  M.turrets = [];
  for (const side of ['left', 'right']) {
    const uC = side === 'left' ? -(R + 1) : W + R, cx = fr.X(uC, 4), cz = fr.Z(uC, 4);
    const toHall = side === 'left' ? fr.dir('right') : fr.dir('left');
    const y0 = y - 8 - RES[toHall], yT = top + 7;
    const TP = Object.assign({}, P, { floor2: P.floor2 });
    const t = round ? roundTower(ctx, TP, cx, cz, R, y0, yT, { cap: TOWER_CAP[st.key] === 'spire' ? 'cone' : TOWER_CAP[st.key] === 'deck' ? 'deck' : 'cone', steep: 2, plinth: false })
      : squareTower(ctx, TP, cx - 2, cz - 2, 5, y0, yT, { cap: st.key === 'modern' ? 'deck' : st.key === 'industrial' ? 'deck' : st.key === 'evolving' ? 'spire' : 'hip' });
    for (const Y of [y - 8, y, y + 8]) tunnelOut(ctx, P, t.path, Y, toHall, insideHall, 8);
    M.turrets.push({ cx, cz, top: t.top });
  }
  // back door to the yard behind
  cutOpening(ctx, H, 'back', c, y, 2, 3, true);
  // the interior
  ctx.T = roomTheme(P, st.key); ctx.curP = P;
  buildHallInterior(ctx, H, { smelter: L.F.smelter });
  // industrial: a gantry crane across the nave
  if (st.key === 'industrial') {
    const v = (D >> 1) % 6 === 0 ? (D >> 1) + 3 : D >> 1;
    for (let u = 1; u <= W - 2; u++) fr.set(u, y + 15, v, blk('polished_andesite'));
    for (let yy = y + 12; yy <= y + 14; yy++) fr.set(c, yy, v, S('chain', { axis: 'y', waterlogged: 'false' }));
    fr.set(c, y + 11, v, 'iron_block');
  }
  // buttresses along the long walls
  if (st.buttress || st.key === 'evolving') {
    for (const v of H.pilV) {
      if (v < 9 || v > D - 3) continue;
      for (const side of ['left', 'right']) {
        const u = side === 'left' ? -1 : W, out = fr.dir(side);
        buttress(ctx, P, fr.X(u, v), fr.Z(u, v), out, y, 12, 2);
      }
    }
  }
  // banners either side of the entrance, the name over the door
  const out = fr.dir('front');
  for (const u of [c - 5, c + 5]) for (const yy of [y + 9, y + 10]) {
    const behind = fr.get(u, yy, 1);
    if (fr.isAir(u, yy, 0) && isFullSolid(behind) && !/glass/.test(behind)) { fr.set(u, yy, 0, S(P.banner + '_wall_banner', { facing: out })); break; }
  }
  { const x = fr.X(c, -1), z = fr.Z(c, -1); if (g.isAir(x, y + 7, z)) wallSignAt(ctx, x, y + 7, z, out, signLines(M.title), P.wood); }
  M.top = Math.max(roofTop, ...M.turrets.map(t => t.top));
  overgrow(ctx, M.bx0, y, M.bz0, M.bx1, top, M.bz1, st.overgrowth * 0.6);
  return M;
}

// the second room of a split storey
const PARTNER = { kitchen: 'lounge', lounge: 'gallery', master: 'guest', guest: 'lounge', library: 'gallery', brewing: 'library', enchanting: 'library', workshop: 'annex',
  annex: 'gallery', trading: 'trading', portal: 'vault', vault: 'gallery', gallery: 'lounge' };
function partnerRoom(type, F) {
  let p = PARTNER[type];
  if (p === 'guest' && !F.bedrooms) p = 'lounge';
  if (p === 'library' && !F.library) p = 'gallery';
  if (p === 'vault' && !F.vault) p = 'gallery';
  return p;
}

/* ---------- wings: one furnished room per floor (two on big wings), a switchback stair beside a partition ---------- */
function buildWing(ctx, L, M) {
  const g = ctx.g, st = L.style, P = M.P, fh = 6, y = M.y;
  const fr = frameOf(g, M), W = fr.W, D = fr.D, F = M.F;
  const du = F >= 2 ? Math.round((5 + W - 3) / 2) : W >> 1;
  const B = { fr, P, y, F, fh, window: M.window, bay: st.bay, timber: st.jetty, jetty: st.jetty && F >= 2, door: { u: du, w: 2 } };
  M.fr = fr; M.B = B;
  const top = buildShell(ctx, B);
  B.top = top; M.top = top;
  for (const o of M.openings || []) cutOpening(ctx, B, o.side, o.t, o.y, 3, 3, false);
  if (F >= 2) {
    const stairN = shapedOf(baseName(P.floor), 'stairs') || baseName(P.trimStairs);
    const steps = [];
    for (let k = 0; k + 1 < F; k++) {
      const yk = y + k * fh, even = k % 2 === 0, u = even ? 3 : 2, v0 = even ? 2 : 9;
      flight(ctx, fr.X(u, v0), yk, fr.Z(u, v0), even ? fr.dir('back') : fr.dir('front'), fh, stairN, 1);
      for (let i = 1; i <= fh; i++) { const v = even ? v0 + i : v0 - i; steps.push([u, v, yk + i]); }
    }
    for (let v = 3; v <= 8; v++) for (let yy = y + 1; yy < top; yy++) if ((yy - y) % fh !== 0) fr.set(4, yy, v, pm(ctx, P, 'inner'));
    const fence = blk(baseName(P.fence));
    for (const [u, v, h] of steps) for (const nu of [2, 3]) {
      if (nu === u) continue;
      const x = fr.X(nu, v), z = fr.Z(nu, v);
      if (g.isAir(x, h + 1, z) && g.isAir(x, h, z) && !isReserved(ctx, x, h + 1, z)) g.set(x, h + 1, z, fence);
    }
    for (let k = 0; k < F; k++) for (const v of [2, 9]) {
      const xa = fr.X(2, v), xb = fr.X(5, v), za = fr.Z(2, v), zb = fr.Z(5, v), yk = y + k * fh;
      reserve(ctx, Math.min(xa, xb), yk + 1, Math.min(za, zb), Math.max(xa, xb), yk + 2, Math.max(za, zb));
    }
  }
  ctx.T = roomTheme(P, st.key); ctx.curP = P;
  M.notes = [];
  const ua = F >= 2 ? 5 : 2, front = F >= 2 ? fr.dir('left') : fr.dir('front');
  // big wings get two rooms per storey (front and back) with a partition between them; the stair corridor serves both
  const split = F >= 2 && W - 2 - ua >= 16 && D - 4 >= 22, vm = (2 + D - 3) >> 1;
  const roomAt = (k, va, vb, type) => {
    if (!type || !ROOM_TYPES[type]) return;
    const xa = fr.X(ua, va), xb = fr.X(W - 3, vb), za = fr.Z(ua, va), zb = fr.Z(W - 3, vb);
    const rf = new Frame(g, Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb), front);
    const R = roomFrame(ctx, rf, y + k * fh, fh, F >= 2 ? rf.W - 1 : du - 2);
    const note = ROOM_TYPES[type].build(ctx, R);
    M.notes.push({ floor: k, type, name: ROOM_TYPES[type].name, note });
  };
  for (let k = 0; k < F; k++) {
    const type = M.rooms[k], yk = y + k * fh;
    if (!split) { roomAt(k, 2, D - 3, type); continue; }
    const du2 = (ua + W - 3) >> 1;
    for (let u = ua; u <= W - 3; u++) for (let h = 1; h < fh; h++) fr.set(u, yk + h, vm, Math.abs(u - du2) <= 1 && h <= 3 ? 'air' : pm(ctx, P, h === fh - 1 ? 'trim' : 'inner'));
    { const xa = fr.X(du2 - 1, vm - 2), xb = fr.X(du2 + 1, vm + 2), za = fr.Z(du2 - 1, vm - 2), zb = fr.Z(du2 + 1, vm + 2); reserve(ctx, Math.min(xa, xb), yk + 1, Math.min(za, zb), Math.max(xa, xb), yk + 3, Math.max(za, zb)); }
    roomAt(k, 2, vm - 1, type);
    roomAt(k, vm + 1, D - 3, partnerRoom(type, L.F));
  }
  // roof
  const x0 = M.x0, z0 = M.z0, x1 = M.x1, z1 = M.z1, axis = AXIS_OF[fr.dir('back')];
  const kind = M.roof || st.roofs.wing;
  let rt = top;
  if (kind === 'flat') { flatRoof(ctx, Object.assign({}, B, { top }), st.key === 'modern' ? 'glass' : 'parapet'); rt = top + 2; }
  // modern wings: a glass penthouse on the roof, flush with the front and left walls, its roof slab
  // cantilevered over an L-shaped terrace; the stair carries on up through the roof into it
  if (st.key === 'modern' && kind === 'flat' && F >= 2 && W >= 17 && D >= 19) {
    const pu1 = W - 7, pv1 = D - 7, yt = top + 6;
    const sN = shapedOf(baseName(P.floor), 'stairs') || baseName(P.trimStairs);
    const k = F - 1, even = k % 2 === 0, su = even ? 3 : 2, sv = even ? 2 : 9;
    flight(ctx, fr.X(su, sv), y + k * fh, fr.Z(su, sv), even ? fr.dir('back') : fr.dir('front'), fh, sN, 1);
    for (let v = 1; v <= pv1; v++) for (let u = 1; u <= pu1; u++) {
      const ue = u === 1 || u === pu1, ve = v === 1 || v === pv1;
      if (!ue && !ve) { fr.fill(u, top + 1, v, u, yt - 1, v, 'air'); continue; }
      const pil = (ue && ve) || (ue ? v : u) % 5 === 0;
      for (let yy = top + 1; yy < yt; yy++) fr.set(u, yy, v, pil ? blk(baseName(P.frame)) : blk(baseName(P.glass)));
    }
    // openings onto the terrace
    const ou = (2 + pu1) >> 1, ov = (2 + pv1) >> 1;
    fr.fill(ou, top + 1, pv1, ou + 1, top + 3, pv1, 'air'); fr.fill(pu1, top + 1, ov, pu1, top + 3, ov + 1, 'air');
    // the roof slab with flush lights, out over the terrace on thin columns
    for (let v = 0; v <= pv1 + 2; v++) for (let u = 0; u <= pu1 + 2; u++) fr.set(u, yt, v, u % 4 === 2 && v % 4 === 2 && u < pu1 && v < pv1 ? blk(baseName(P.light)) : blk(baseName(P.beam)));
    for (const [u, v] of [[pu1 + 2, 1], [pu1 + 2, pv1 + 2], [1, pv1 + 2]]) fr.fill(u, top + 1, v, u, yt - 1, v, blk(baseName(P.frame)));
    for (let u = 0; u <= pu1 + 2; u++) fr.set(u, yt + 1, pv1 + 2, blk(baseName(P.rail)));
    for (let v = 0; v <= pv1 + 2; v++) fr.set(pu1 + 2, yt + 1, v, blk(baseName(P.rail)));
    // terrace: planters in the far corner, a pair of loungers by the door
    for (const [u, v] of [[W - 3, D - 3], [W - 4, D - 3], [W - 3, D - 4]]) { fr.set(u, top + 1, v, blk('smooth_quartz')); fr.set(u, top + 2, v, blk(u === W - 3 && v === D - 3 ? 'flowering_azalea_leaves' : baseName(P.hedge))); }
    for (const du of [0, 1]) fr.set(ou + du, top + 1, pv1 + 3, stairsSt(baseName(P.trimStairs), fr.dir('back'), 'bottom'));
    markNoLight(ctx, Math.min(fr.X(1, 1), fr.X(pu1, pv1)), top + 1, Math.min(fr.Z(1, 1), fr.Z(pu1, pv1)), Math.max(fr.X(1, 1), fr.X(pu1, pv1)), yt, Math.max(fr.Z(1, 1), fr.Z(pu1, pv1)), 2);
    M.penthouse = true;
    rt = yt + 1;
  }
  else if (kind === 'sawtooth') rt = sawtoothRoof(ctx, P, x0, z0, x1, z1, top, axis === 'z' ? 'x' : 'z', interiorOf(fr, B.jetty ? 1 : 2));
  else if (kind === 'glass') rt = profileRoof(ctx, Object.assign({}, P, { roof: P.glassBlock || 'glass' }), x0, z0, x1, z1, top, axis, 'barrel', 0, { stairs: baseName(P.trimStairs), slab: baseName(P.trimSlab), ridge: 'block' });
  else {
    const p = B.jetty ? 0 : 1;
    const planes = axis === 'z' ? [fr.Z(0, p), fr.Z(0, D - 1 - p)] : [fr.X(0, p), fr.X(0, D - 1 - p)];
    const RP = st.key === 'organic' && M.moss ? Object.assign({}, P, { roof: [['mossy_cobblestone', 65], ['moss_block', 35]], roofStairs: P.roofAltStairs, roofSlab: P.roofAltSlab }) : P;
    rt = profileRoof(ctx, RP, x0, z0, x1, z1, top, axis, kind, 1, { gables: { planes, inset: p, mat: st.jetty ? P.wall2 : P.wall }, finial: blk(baseName(P.fence)) });
  }
  if (CHIMNEY_MAT[st.key] && kind !== 'glass' && !L.T.cfloor && (M.chimney || M.rooms.some(r => r === 'kitchen' || r === 'lounge' || r === 'workshop'))) {
    rt = Math.max(rt, chimney(ctx, CHIMNEY_MAT[st.key], fr.X(W - 4, D - 4), fr.Z(W - 4, D - 4), top, 2));
  }
  if (F >= 2 && st.key !== 'industrial' && W >= 17) {
    const pils = B.pilU;
    if (pils && pils.length >= 3) { const t = (pils[pils.length - 2] + pils[pils.length - 1]) >> 1; balcony(ctx, B, 'front', t, y + fh, 3); }
  }
  M.top = rt;
  overgrow(ctx, x0, y, z0, x1, top, z1, st.overgrowth);
  return M;
}

/* ---------- landmarks ---------- */
function buildLandmark(ctx, L, M) {
  const g = ctx.g, st = L.style, P = M.P, y = M.y, cx = (M.x0 + M.x1) >> 1, cz = (M.z0 + M.z1) >> 1, H = M.H;
  const front = M.front, F = L.F;
  M.notes = [];
  if (st.key === 'fantasy') {
    const r = BASE_SIZES[M.size].lmR;
    const t = roundTower(ctx, P, cx, cz, r, y, y + H, { cap: 'cone', steep: 3, fh: 6, finial: S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' }) });
    towerDoor(ctx, P, cx, cz, r, y, front);
    for (const d of HORIZ) if (d !== front) buttress(ctx, P, cx + DIRS[d][0] * (r + 1), cz + DIRS[d][2] * (r + 1), d, y, 14, 3);
    if (L.prog.enchantUp) { enchantRing(ctx, cx, y + H + 1, cz, front); { const od = DIRS[OPP[front]]; g.set(cx + od[0] * 3, y + H + 1, cz + od[2] * 3, workstation('anvil', CW[front])); } M.notes.push('Enchanting room at the top: table and 30 bookshelves (level 30)'); }
    M.top = t.top;
    M.notes.push('Spiral stair inside, slit windows, a cone spire with a lightning rod');
  } else if (st.key === 'organic') {
    const t = giantTree(ctx, P, cx, cz, y, { r: 3, h: H, deckR: M.size === 'medium' ? 5 : 6, bark: 'spruce_wood' });
    towerDoor(ctx, P, cx, cz, 3, y, front);
    if (L.prog.enchantUp) {
      const ex = cx, ez = cz + 3 + 3;
      enchantRing(ctx, ex, t.deckY + 1, ez, 'north');
      g.set(cx + 6, t.deckY + 1, cz, workstation('lectern', 'west'));
      M.notes.push('Enchanting nook on the canopy deck (level 30)');
    }
    M.top = t.top; M.deckY = t.deckY;
    M.notes.push('A hollow giant tree: spiral stair inside the trunk up to a canopy deck');
  } else if (st.key === 'modern') {
    const s = 11, TP = Object.assign({}, P, { wall: P.glassBlock || 'glass', frame: P.frame });
    const x0 = cx - 5, z0 = cz - 5;
    const t = squareTower(ctx, TP, x0, z0, s, y, y + H, { cap: 'deck', fh: 5 });
    towerDoor(ctx, P, cx, cz, 5, y, front);
    // cantilevered decks on alternating sides
    const sides = HORIZ.filter(d => d !== front);
    let k = 0;
    for (let yk = y + 10; yk + 4 < y + H; yk += 10, k++) {
      const d = sides[k % sides.length], dv = DIRS[d], px = Math.abs(dv[2]), pz = Math.abs(dv[0]);
      for (let a = -4; a <= 4; a++) for (let e = 6; e <= 8; e++) {
        const x = cx + dv[0] * e + px * a, z = cz + dv[2] * e + pz * a;
        g.set(x, yk, z, slabSt(baseName(P.trimSlab), 'top'));
        if (e === 8 || Math.abs(a) === 4) g.set(x, yk + 1, z, blk(baseName(P.rail)));
      }
      const wx = cx + dv[0] * 5, wz = cz + dv[2] * 5;
      g.fill(wx, yk + 1, wz, wx, yk + 2, wz, 'air');
    }
    // roof lounge: a pergola and a hot tub
    g.fill(cx - 4, y + H + 4, cz - 4, cx + 4, y + H + 4, cz - 4, slabSt(baseName(P.trimSlab), 'bottom'));
    for (const [dx, dz] of [[-4, -4], [4, -4]]) g.fill(cx + dx, y + H + 1, cz + dz, cx + dx, y + H + 3, cz + dz, blk(baseName(P.frame)));
    for (let dz = 1; dz <= 4; dz++) for (let dx = 1; dx <= 4; dx++) g.set(cx + dx, y + H + 1, cz + dz, dx === 1 || dx === 4 || dz === 1 || dz === 4 ? blk(baseName(P.trim)) : 'water[level=0]');
    M.top = y + H + 5;
    M.notes.push('A glass tower with cantilevered decks every few floors and a roof lounge');
  } else if (st.key === 'industrial') {
    // boiler house at the front, three stacks of different heights behind it, a water tower to the side
    const fr = frameOf(g, M), W = fr.W, D = fr.D;
    const bx = { fr: new Frame(g, Math.min(fr.X(2, 0), fr.X(W - 9, 10)), Math.min(fr.Z(2, 0), fr.Z(W - 9, 10)), Math.max(fr.X(2, 0), fr.X(W - 9, 10)), Math.max(fr.Z(2, 0), fr.Z(W - 9, 10)), front) };
    Object.assign(bx, { P, y, F: 1, fh: 8, window: 'grid', bay: 5, door: { u: bx.fr.W >> 1, w: 2 } });
    const top = buildShell(ctx, bx); bx.top = top;
    sawtoothRoof(ctx, P, bx.fr.x0, bx.fr.z0, bx.fr.x1, bx.fr.z1, top, AXIS_OF[front] === 'z' ? 'x' : 'z');
    const bf = bx.fr;
    for (let u = 2; u <= bf.W - 3; u++) { bf.set(u, y + 1, bf.D - 3, workstation(u % 3 === 0 ? 'smoker' : 'blast_furnace', bf.dir('front'))); }
    chestRun(ctx, bf.X(2, 3), y + 1, bf.Z(2, 3), bf.vx, bf.vz, 4, bf.dir('right'));
    const sx = (u, v) => [fr.X(u, v), fr.Z(u, v)];
    const stacks = [[Math.round(W * 0.38), D - 5, 3, H], [Math.round(W * 0.38) - 7, D - 4, 2, Math.round(H * 0.78)], [Math.round(W * 0.38) + 7, D - 4, 2, Math.round(H * 0.62)]];
    for (const [u, v, r, h] of stacks) { const [x, z] = sx(u, v); smokestack(ctx, P, x, z, r, y, h, P.wall, 'stone_bricks'); }
    const [wx, wz] = sx(W - 4, 6);
    waterTower(ctx, P, wx, wz, y, 14, 3);
    bx.fr = bf;
    M.port = makePort(front, bf.X(bx.door.u, 0), bf.Z(bx.door.u, 0), y);
    M.top = y + H + 1;
    M.notes.push('Boiler house with blast furnaces and smokers, three smoking stacks and a water tower');
    return M;
  } else {
    const s = 11, x0 = cx - 5, z0 = cz - 5;
    const t = squareTower(ctx, P, x0, z0, s, y, y + H, { cap: 'deck', fh: 6 });
    towerDoor(ctx, P, cx, cz, 5, y, front);
    // the endgame flex: a beacon on the roof, on a diamond pyramid in the far corner of the deck
    const bxc = cx + 3, bzc = cz + 3;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) g.set(bxc + dx, y + H + 1, bzc + dz, 'diamond_block');
    g.set(bxc, y + H + 2, bzc, 'beacon');
    for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { g.fill(cx + dx, y + H + 1, cz + dz, cx + dx, y + H + 4, cz + dz, blk(baseName(P.frame))); g.set(cx + dx, y + H + 5, cz + dz, lanternSt(P.lantern, false)); }
    ctx.count('beacons');
    M.top = y + H + 6;
    M.notes.push('Quartz tower of the endgame era with a beacon on the roof');
    void t;
  }
  const d = DIRS[front], R = st.key === 'organic' ? 3 : st.key === 'fantasy' ? BASE_SIZES[M.size].lmR : 5;
  M.port = centrePort(M, cx, cz, R, y);
  return M;
}

/* ---------- watchtowers ---------- */
function buildWatchtower(ctx, L, M) {
  const st = L.style, P = M.P, y = M.y, cx = (M.x0 + M.x1) >> 1, cz = (M.z0 + M.z1) >> 1;
  const cap = TOWER_CAP[st.key], h = M.h;
  let R;
  if (st.tower === 'round') { roundTower(ctx, P, cx, cz, 3, y, y + h, { cap, steep: 2 }); R = 3; }
  else { squareTower(ctx, P, cx - 3, cz - 3, 7, y, y + h, { cap: cap === 'cone' ? 'hip' : cap }); R = 3; }
  if (st.key === 'industrial') { ctx.g.fill(cx, y + h + 1, cz, cx, y + h + 5, cz, 'iron_bars'); ctx.g.set(cx, y + h + 6, cz, S('lightning_rod', { facing: 'up', powered: 'false', waterlogged: 'false' })); }
  towerDoor(ctx, P, cx, cz, R, y, M.front);
  M.port = centrePort(M, cx, cz, R, y);
  M.top = y + h + 8;
  M.notes = [{ note: 'Lookout with a spiral stair to the top' }];
  return M;
}

/* ---------- gatehouse over the main road ---------- */
// (x, z): a cell of the road where it crosses the wall line; outDir: the way out of the base
function buildGatehouse(ctx, L, P, x, z, outDir, y, withTowers) {
  const g = ctx.g, T = L.T, st = L.style, half = 2;
  const along = AXIS_OF[outDir], sgn = DIRS[outDir][0] + DIRS[outDir][2];
  const at = (a, c) => along === 'z' ? [c, a] : [a, c]; // a: along the road, c: across
  const a0 = along === 'z' ? z : x, c0 = along === 'z' ? x : z;
  const castle = st.key !== 'modern' && st.key !== 'industrial';
  const Hg = (L.Z ? L.Z.wall : 7) + 2, big = L.sizeKey && L.sizeKey !== 'medium', tr = big ? 4 : 3;
  const footing = (gx, gz) => { const h = T.stand(gx, gz); if (h >= 0 && h < y) g.fill(gx, h, gz, gx, y - 1, gz, pm(ctx, P, 'found')); };
  // towers either side
  if (withTowers) for (const s of [-1, 1]) {
    const cc = c0 + s * (half + 2 + tr);
    const [tx, tz] = at(a0, cc);
    for (let dz = -tr - 1; dz <= tr + 1; dz++) for (let dx = -tr - 1; dx <= tr + 1; dx++) footing(tx + dx, tz + dz);
    if (st.tower === 'round') roundTower(ctx, P, tx, tz, tr, y, y + Hg + 3, { cap: 'cone', steep: 2 });
    else squareTower(ctx, P, tx - tr, tz - tr, 2 * tr + 1, y, y + Hg + 3, { cap: castle ? (st.key === 'evolving' ? 'spire' : 'battlement') : 'deck' });
  }
  // the gate wall with an archway
  for (let c = c0 - half - 2; c <= c0 + half + 2; c++) for (let a = a0 - 1; a <= a0 + 1; a++) {
    const [gx, gz] = at(a, c);
    footing(gx, gz);
    for (let yy = y; yy <= y + Hg; yy++) {
      const inArch = Math.abs(c - c0) <= half && yy >= y + 1 && yy <= y + 5 + (Math.abs(c - c0) <= 1 ? 1 : 0);
      g.set(gx, yy, gz, inArch ? 'air' : yy === y ? pm(ctx, P, 'plinth') : pm(ctx, P, yy === y + Hg - 2 || (!castle && yy === y + Hg) ? 'trim' : 'wall'));
    }
    if (castle && a !== a0 && (c - c0) % 2 === 0) g.set(gx, y + Hg + 1, gz, pm(ctx, P, 'wall'));
  }
  for (let c = c0 - half; c <= c0 + half; c++) for (let a = a0 - 1; a <= a0 + 1; a++) { const [gx, gz] = at(a, c); g.set(gx, y, gz, pm(ctx, P, 'road')); }
  // banners and lanterns on the outer face
  for (const s of [-1, 1]) {
    const [bx, bz] = at(a0 + 2 * sgn, c0 + s * (half + 1));
    if (g.isAir(bx, y + 6, bz)) g.set(bx, y + 6, bz, S(P.banner + '_wall_banner', { facing: outDir }));
    const [lx, lz] = at(a0 + 2 * sgn, c0 + s * (half + 2));
    wallLantern(ctx, P, lx, y + 5, lz);
    const [ix, iz] = at(a0 - 2 * sgn, c0 + s * (half + 2));
    wallLantern(ctx, P, ix, y + 5, iz);
  }
  markLit(ctx, ...(along === 'z' ? [c0 - 12, a0 - 5, c0 + 12, a0 + 5] : [a0 - 5, c0 - 12, a0 + 5, c0 + 12]));
  ctx.count('gatehouses');
}

/* ---------- mob farm: dark spawning floors on a tall drop shaft, the collection room at its foot ---------- */
const FARM_MAT = { modern: 'black_concrete', fantasy: 'polished_blackstone_bricks', organic: 'mossy_cobblestone', industrial: 'deepslate_tiles', evolving: 'cobblestone' };
function buildMobFarm(ctx, L, M) {
  const g = ctx.g, T = L.T, P = M.P, st = L.style, y = M.y;
  const fr = new Frame(g, M.x0, M.z0, M.x1, M.z1, M.front), W = fr.W, D = fr.D, cu = W >> 1, cv = D >> 1;
  const mat = blk(FARM_MAT[st.key] || 'cobblestone'), post = blk(baseName(P.frame));
  const yS = y + 24, yR = yS + 9; // lowest spawning floor (mobs fall 22 blocks onto the hoppers) and the roof
  const X = (u, v) => fr.X(u, v), Zc = (u, v) => fr.Z(u, v);
  // stilts (none in front of the door)
  for (const [u, v] of [[1, 1], [W - 2, 1], [1, D - 2], [W - 2, D - 2], [cu, D - 2], [1, cv], [W - 2, cv]]) {
    const x = X(u, v), z = Zc(u, v), h = T.stand(x, z);
    g.fill(x, Math.min(h < 0 ? y : h, y), z, x, yS - 1, z, post);
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const uu = u + du, vv = v + dv;
      if (uu < 0 || vv < 0 || uu >= W || vv >= D) continue;
      fr.set(uu, yS - 1, vv, stairsSt(baseName(P.trimStairs), DIR_OF(X(u, v) - X(uu, vv), Zc(u, v) - Zc(uu, vv)), 'top'));
    }
  }
  // the box: three spawning floors with a 3x3 drop hole; water along the walls pushes mobs to it
  for (let k = 0; k < 3; k++) {
    const yf = yS + 3 * k;
    fr.fill(0, yf, 0, W - 1, yf, D - 1, mat);
    fr.fill(cu - 1, yf, cv - 1, cu + 1, yf, cv + 1, 'air');
    fr.fill(1, yf + 1, 1, W - 2, yf + 2, D - 2, 'air');
    for (const r of W >= 25 ? [1, cu - 4] : [1]) fr.ring(r, (u, v) => fr.set(u, yf + 1, v, 'water[level=0]'));
  }
  fr.fill(0, yR, 0, W - 1, yR, D - 1, mat);
  fr.ring(0, (u, v) => { for (let yy = yS; yy <= yR; yy++) fr.set(u, yy, v, mat); fr.set(u, yS, v, pm(ctx, P, 'trim')); fr.set(u, yR, v, pm(ctx, P, 'trim')); });
  markNoLight(ctx, fr.x0, yS, fr.z0, fr.x1, yR - 1, fr.z1, 1);
  const castle = st.key === 'fantasy' || st.key === 'evolving';
  fr.ring(0, (u, v, out, side, t) => {
    if (castle) { fr.set(u, yR + 1, v, pm(ctx, P, 'wall')); if (t % 2 === 0) fr.set(u, yR + 2, v, pm(ctx, P, 'wall')); }
    else fr.set(u, yR + 1, v, blk(baseName(P.rail)));
    if (st.key === 'industrial') fr.set(u, yR - 1, v, (t >> 1) % 2 ? 'yellow_concrete' : 'black_concrete');
  });
  // dressing on the outside: banners for the castle, hanging vines for the organic base
  const sides = [[cu, -1, 'front'], [cu, D, 'back'], [-1, cv, 'left'], [W, cv, 'right']];
  if (st.key === 'fantasy') for (const [u, v, s] of sides) { fr.set(u, yS + 6, v, S(P.banner + '_wall_banner', { facing: fr.dir(s) })); }
  if (st.key === 'organic') fr.ring(0, (u, v, out) => {
    if (ctx.rng.next() > 0.35) return;
    const [du, dv] = out === 'front' ? [0, -1] : out === 'back' ? [0, 1] : out === 'left' ? [-1, 0] : [1, 0];
    const toWall = DIR_OF(X(u, v) - X(u + du, v + dv), Zc(u, v) - Zc(u + du, v + dv));
    const vine = S('vine', { east: toWall === 'east' ? 'true' : 'false', north: toWall === 'north' ? 'true' : 'false', south: toWall === 'south' ? 'true' : 'false', up: 'false', west: toWall === 'west' ? 'true' : 'false' });
    const len = ctx.rng.int(2, 7);
    for (let yy = yR - 1; yy > yR - 1 - len; yy--) if (fr.isAir(u + du, yy, v + dv)) fr.set(u + du, yy, v + dv, vine);
  });
  // the collection room round the foot of the shaft
  const r0 = 4;
  for (let dv = -r0; dv <= r0; dv++) for (let du = -r0; du <= r0; du++) {
    const u = cu + du, v = cv + dv, edge = Math.max(Math.abs(du), Math.abs(dv)) === r0;
    const x = X(u, v), z = Zc(u, v), h = T.stand(x, z);
    if (h >= 0 && h < y) g.fill(x, h, z, x, y - 1, z, pm(ctx, P, 'found'));
    fr.set(u, y, v, pm(ctx, P, edge ? 'plinth' : 'floor'));
    for (let yy = y + 1; yy <= y + 5; yy++) fr.set(u, yy, v, edge ? pm(ctx, P, 'wall') : 'air');
    fr.set(u, y + 6, v, pm(ctx, P, edge ? 'trim' : 'floor'));
  }
  for (const [du, dv] of [[-r0, 0], [r0, 0], [-2, -r0], [2, -r0], [0, r0]]) fr.fill(cu + du, y + 2, cv + dv, cu + du, y + 3, cv + dv, blk(baseName(P.glass)));
  doorAt(ctx, X(cu, cv - r0), y + 1, Zc(cu, cv - r0), fr.dir('back'), P.wood, 'left');
  reserve(ctx, Math.min(X(cu, cv - r0), X(cu, cv - r0 + 2)), y + 1, Math.min(Zc(cu, cv - r0), Zc(cu, cv - r0 + 2)), Math.max(X(cu, cv - r0), X(cu, cv - r0 + 2)), y + 2, Math.max(Zc(cu, cv - r0), Zc(cu, cv - r0 + 2)));
  // the drop shaft, the landing chamber with a slot to hit through, hoppers into chests
  for (let yy = y + 3; yy < yS; yy++) for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++)
    fr.set(cu + du, yy, cv + dv, Math.max(Math.abs(du), Math.abs(dv)) === 2 ? mat : 'air');
  markNoLight(ctx, Math.min(X(cu - 1, cv - 1), X(cu + 1, cv + 1)), y + 3, Math.min(Zc(cu - 1, cv - 1), Zc(cu + 1, cv + 1)), Math.max(X(cu - 1, cv - 1), X(cu + 1, cv + 1)), yS - 1, Math.max(Zc(cu - 1, cv - 1), Zc(cu + 1, cv + 1)), 1);
  const hop = f => S('hopper', { enabled: 'true', facing: f });
  for (let du = -1; du <= 1; du++) {
    fr.set(cu + du, y + 3, cv - 2, slabSt('smooth_stone_slab', 'top'));
    fr.set(cu + du, y + 4, cv - 2, 'glass');
    fr.set(cu + du, y + 2, cv + 1, hop(fr.dir('front')));
    fr.set(cu + du, y + 2, cv, hop(fr.dir('front')));
    fr.set(cu + du, y + 2, cv - 1, hop('down'));
    fr.set(cu + du, y + 1, cv + 1, mat); fr.set(cu + du, y + 1, cv, mat);
  }
  chestRun(ctx, X(cu - 1, cv - 1), y + 1, Zc(cu - 1, cv - 1), fr.ux, fr.uz, 3, fr.dir('front'));
  for (const du of [-3, 3]) fr.set(cu + du, y + 5, cv - 3, lanternSt(P.lantern, true));
  ctx.count('mobFarms');
  M.yS = yS; M.top = yR + 2;
  M.notes = [
    'Three dark spawning floors with water channels, ' + (yS - y) + ' blocks up on stilts',
    'Mobs drop 22 blocks down the shaft and land on hoppers with 1 heart left',
    'Collection room at the foot: hit them through the slab slot, loot runs into the chests',
    'The spawning floors are the only place left dark on purpose',
  ];
  M.port = centrePort(M, X(cu, cv), Zc(cu, cv), r0, y);
  return M;
}

/* ---------- the cavern roof rests on great pillars standing wherever the floor is free ---------- */
function cavePillars(ctx, L, P, styleKey, sizeKey) {
  const g = ctx.g, T = L.T, gx = L.gx, rng = ctx.rng;
  const sp = { medium: 24, large: 26, massive: 28 }[sizeKey], r = sizeKey === 'medium' ? 2 : 3;
  const round = styleKey !== 'modern' && styleKey !== 'industrial';
  const dist = (dx, dz) => round ? Math.hypot(dx, dz) : Math.max(Math.abs(dx), Math.abs(dz));
  let n = 0;
  for (let z0 = L.m + sp / 2; z0 < L.m + L.S; z0 += sp) for (let x0 = L.m + sp / 2; x0 < L.m + L.S; x0 += sp) {
    const cx = Math.round(x0 + rng.int(-4, 4)), cz = Math.round(z0 + rng.int(-4, 4));
    if (T.shaft && Math.hypot(cx - T.shaft.x, cz - T.shaft.z) < 18) continue;
    let ok = true, ce = 1e9, fl = -1e9;
    for (let dz = -r - 3; dz <= r + 3 && ok; dz++) for (let dx = -r - 3; dx <= r + 3; dx++) {
      const x = cx + dx, z = cz + dz;
      if (!T.inb(x, z)) { ok = false; break; }
      const j = z * gx + x;
      if (T.cfloor[j] < 0 || L.blocked[j] || L.net[j] || T.claim[j] >= 2) { ok = false; break; }
      if (dist(dx, dz) <= r + 2.45) { ce = Math.min(ce, T.cceil[j]); fl = Math.max(fl, T.cfloor[j]); }
    }
    if (!ok || ce - fl < 14) continue;
    for (let dz = -r - 2; dz <= r + 2; dz++) for (let dx = -r - 2; dx <= r + 2; dx++) {
      const d = dist(dx, dz), x = cx + dx, z = cz + dz, j = z * gx + x;
      if (d > r + 2.45) continue;
      const f0 = T.cfloor[j], c0 = T.cceil[j], tf = towardCentre(dx, dz), cardinal = dx === 0 || dz === 0;
      if (d <= r + 0.45) {
        for (let y = f0; y < c0; y++) {
          const band = (y - fl) % 8 === 0;
          const light = styleKey === 'modern' && cardinal && (y - fl) % 8 === 4 && d > r - 0.55;
          g.set(x, y, z, light ? blk(baseName(P.light)) : pm(ctx, P, band ? 'trim' : 'wall'));
        }
      } else if (d <= r + 1.45) {
        for (let y = f0; y <= fl + 1; y++) g.set(x, y, z, pm(ctx, P, 'plinth'));
        if (cardinal && Math.abs(dx + dz) === r + 1) { g.set(x, fl + 2, z, pm(ctx, P, 'plinth')); g.set(x, fl + 3, z, lanternSt(P.lantern, false)); }
        else g.set(x, fl + 2, z, stairsSt(baseName(P.trimStairs), tf, 'bottom'));
        for (let y = c0 - 3; y < c0; y++) g.set(x, y, z, pm(ctx, P, 'trim'));
        g.set(x, c0 - 4, z, stairsSt(baseName(P.trimStairs), tf, 'top'));
      } else {
        for (let y = c0 - 2; y < c0; y++) g.set(x, y, z, pm(ctx, P, 'trim'));
        g.set(x, c0 - 3, z, stairsSt(baseName(P.trimStairs), tf, 'top'));
      }
      T.claim[j] = Math.max(T.claim[j], 2); L.blocked[j] = Math.max(L.blocked[j], 1);
    }
    markNoLight(ctx, cx - r - 2, fl, cz - r - 2, cx + r + 2, ce, cz + r + 2, 2);
    markLit(ctx, cx - r - 4, cz - r - 4, cx + r + 4, cz + r + 4);
    n++;
  }
  ctx.count('cavePillars', n);
  return n;
}

/* ---------- perimeter walls ---------- */
// A loop of wall on the rect [x0, z0, x1, z1], t cells thick inwards from the line. The top follows the
// ground (smoothed), the wall arches over paths and stops at water and buildings. Castle kinds carry a
// walk behind a parapet that runs through guard towers, with stairs up from the yard beside the gate.
const WALL_SPEC = {
  curtain: { t: [2, 3, 4], walk: true, corbel: true, tower: 'round', every: [0, 44, 40] },
  mixed: { t: [2, 3, 3], walk: true, corbel: false, tower: 'square', every: [0, 48, 42] },
  fence: { t: [2, 2, 3], walk: false, tower: 'square', every: [0, 60, 50] },
  glass: { t: [2, 2, 2], walk: false, tower: 'square', every: [0, 0, 0] },
  hedge: { t: [2, 2, 3], walk: false, tower: 'round', every: [0, 64, 54] },
};
const DIR_OF = (dx, dz) => dx > 0 ? 'east' : dx < 0 ? 'west' : dz > 0 ? 'south' : 'north';
const towardCentre = (dx, dz) => Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? 'west' : 'east') : (dz > 0 ? 'north' : 'south');
// a guard room on the wall walk: solid up to the walk, a room the walk runs through, then a cap
function wallTower(ctx, L, P, cx, cz, r, yb, round, cap) {
  const g = ctx.g, T = L.T;
  const inT = (dx, dz, rr) => round ? Math.hypot(dx, dz) <= rr + 0.45 : Math.max(Math.abs(dx), Math.abs(dz)) <= rr;
  const ring = (dx, dz) => round ? Math.hypot(dx, dz) > r - 0.75 : Math.max(Math.abs(dx), Math.abs(dz)) === r;
  const top = yb + 6;
  for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (!inT(dx, dz, r)) continue;
    const x = cx + dx, z = cz + dz;
    if (!T.inb(x, z)) continue;
    const yg = T.stand(x, z), lo = Math.min(yg < 0 ? yb : yg, yb);
    for (let y = lo; y < yb; y++) g.set(x, y, z, pm(ctx, P, y === yg ? 'plinth' : 'wall'));
    const rg = ring(dx, dz);
    g.set(x, yb, z, pm(ctx, P, rg ? 'trim' : 'plinth'));
    if (rg) {
      const corner = !round && Math.abs(dx) === r && Math.abs(dz) === r;
      for (let y = yb + 1; y < top; y++) g.set(x, y, z, corner ? blk(baseName(P.frame)) : pm(ctx, P, 'wall'));
    } else g.fill(x, yb + 1, z, x, top - 1, z, 'air');
    g.set(x, top, z, pm(ctx, P, rg ? 'trim' : 'floor'));
    const j = z * L.gx + x;
    T.claim[j] = Math.max(T.claim[j], 3); L.blocked[j] = Math.max(L.blocked[j], 1);
  }
  for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) g.fill(cx + dx, yb + 2, cz + dz, cx + dx, yb + 3, cz + dz, round ? 'iron_bars' : blk(baseName(P.glass)));
  g.set(cx, top - 1, cz, lanternSt(P.lantern, true));
  markNoLight(ctx, cx - r, yb, cz - r, cx + r, top, cz + r, 2);
  // corbels under the cap
  const outer = fn => { for (let dz = -r - 1; dz <= r + 1; dz++) for (let dx = -r - 1; dx <= r + 1; dx++) if (inT(dx, dz, r + 1) && !inT(dx, dz, r)) fn(dx, dz); };
  if (cap !== 'deck') outer((dx, dz) => g.set(cx + dx, top, cz + dz, stairsSt(baseName(P.trimStairs), towardCentre(dx, dz), 'top')));
  if (cap === 'cone') {
    const t2 = coneRoof(ctx, P, cx, cz, r + 1, top + 1, 2);
    g.fill(cx, t2, cz, cx, t2 + 1, cz, blk(baseName(P.fence)));
    g.set(cx, t2 + 2, cz, lanternSt(P.lantern, false));
  } else if (cap === 'spire') {
    const t2 = spireRoof(ctx, P, cx - r - 1, cz - r - 1, cx + r + 1, cz + r + 1, top + 1, 3, 1);
    g.fill(cx, t2, cz, cx, t2 + 1, cz, blk(baseName(P.fence)));
  } else if (cap === 'hip') hipRoof(ctx, P, cx - r - 1, cz - r - 1, cx + r + 1, cz + r + 1, top + 1, 1);
  else if (cap === 'deck') {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (inT(dx, dz, r) && ring(dx, dz)) g.set(cx + dx, top + 1, cz + dz, blk(baseName(P.rail)));
  } else { // battlement on the corbelled ring
    let k = 0;
    outer((dx, dz) => { g.set(cx + dx, top + 1, cz + dz, pm(ctx, P, 'wall')); if ((k++ & 1) === 0) g.set(cx + dx, top + 2, cz + dz, pm(ctx, P, 'wall')); });
  }
  ctx.count('wallTowers');
}

function buildPerimeter(ctx, L, P, rect, kind, gateAt, Z, sizeKey) {
  const g = ctx.g, T = L.T, gx = L.gx, [x0, z0, x1, z1] = rect;
  const si = sizeKey === 'medium' ? 0 : sizeKey === 'large' ? 1 : 2;
  const spec = WALL_SPEC[kind] || WALL_SPEC.mixed, t = spec.t[si], walk = spec.walk;
  const H = walk ? Z.wall : kind === 'fence' ? Z.wall - 3 : kind === 'glass' ? 5 + si : 3 + si;
  const kw0 = spec.corbel ? 0 : 1, kw1 = t >= 3 ? t - 2 : t - 1; // the walk
  const ch = [];
  for (let x = x0; x < x1; x++) ch.push({ x, z: z0, ix: 0, iz: 1 });
  for (let z = z0; z < z1; z++) ch.push({ x: x1, z, ix: -1, iz: 0 });
  for (let x = x1; x > x0; x--) ch.push({ x, z: z1, ix: 0, iz: -1 });
  for (let z = z1; z > z0; z--) ch.push({ x: x0, z, ix: 1, iz: 0 });
  const N = ch.length, wrap = i => ((i % N) + N) % N, at = i => ch[wrap(i)];
  const corners = [0, x1 - x0, (x1 - x0) + (z1 - z0), 2 * (x1 - x0) + (z1 - z0)];
  const cell = (c, k) => [c.x + c.ix * k, c.z + c.iz * k];
  const inDir = c => DIR_OF(c.ix, c.iz);
  const gateR = si ? 12 : 10;
  const nearGate = gateAt ? (x, z) => Math.abs(x - gateAt[0]) <= gateR && Math.abs(z - gateAt[1]) <= gateR : () => false;
  let gi = -1;
  if (gateAt) { let bd = 1e9; ch.forEach((c, i) => { const d = Math.abs(c.x - gateAt[0]) + Math.abs(c.z - gateAt[1]); if (d < bd) { bd = d; gi = i; } }); }
  const gateDist = i => gi < 0 ? 1e9 : Math.min(wrap(i - gi), wrap(gi - i));
  const col = (x, z, y0, y1, role) => { for (let y = y0; y <= y1; y++) g.set(x, y, z, pm(ctx, P, role)); };
  // columns: 0 wall, 1 wall arched over a path, 2 none
  for (const c of ch) {
    c.base = T.inb(c.x, c.z) ? T.stand(c.x, c.z) : -1;
    c.mode = c.base < 0 || nearGate(c.x, c.z) ? 2 : 0; c.yp = -1;
    for (let k = -1; k <= t && c.mode !== 2; k++) {
      const [x, z] = cell(c, k);
      if (!T.inb(x, z)) { c.mode = 2; break; }
      const j = z * gx + x;
      if (T.water[j] >= 0 || L.blocked[j] === 2) c.mode = 2;
    }
  }
  for (let i = 0; i < N; i++) {
    const c = ch[i];
    if (c.mode === 2) continue;
    for (let d = -1; d <= 1; d++) for (let k = -1; k <= t; k++) {
      const [x, z] = cell(at(i + d), k);
      if (!T.inb(x, z)) continue;
      const j = z * gx + x;
      if (L.net[j]) { c.mode = 1; c.yp = Math.max(c.yp, L.netY[j] >= 0 ? L.netY[j] : T.stand(x, z)); }
    }
  }
  // the top line: smoothed ground plus the wall height
  const top = ch.map((c, i) => {
    if (c.base < 0) return -1;
    let s = 0, n = 0;
    for (let d = -4; d <= 4; d++) { const b = at(i + d).base; if (b >= 0) { s += b; n++; } }
    return clamp(Math.round(s / n) + H, c.base + H - 2, c.base + H + 2);
  });
  // towers at the corners and every so often along the sides; the walk is level through each
  const tr = si ? 4 : 3, towers = [];
  const towerOk = i => {
    if (gateDist(i) < gateR + tr + 4) return false;
    const yb = top[wrap(i)];
    for (let d = -tr - 2; d <= tr + 2; d++) { const c = at(i + d); if (c.mode !== 0 || yb - c.base < 4 || yb - c.base > H + 4) return false; }
    return true;
  };
  for (const ci of corners) if (towerOk(ci)) towers.push({ i: ci, corner: true });
  const every = spec.every[si];
  if (every) for (let s = 0; s < 4; s++) {
    const a = corners[s], len = (s < 3 ? corners[s + 1] : N) - a, n = Math.max(0, Math.round(len / every) - 1);
    for (let q = 1; q <= n; q++) {
      const want = a + Math.round(q * len / (n + 1));
      for (const off of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6]) {
        const i = want + off;
        if (i - a < tr + 10 || a + len - i < tr + 10 || !towerOk(i)) continue;
        towers.push({ i, corner: false }); break;
      }
    }
  }
  if (walk) for (const tw of towers) for (let d = -tr - 2; d <= tr + 2; d++) top[wrap(tw.i + d)] = top[tw.i];
  // gate posts where a path goes through a wall without an arch
  const post = c => {
    const [x, z] = cell(c, 0), j = z * gx + x;
    if (L.net[j]) return;
    const yg = T.stand(x, z), h = Math.min(H, 4);
    const role = kind === 'fence' ? 'frame' : kind === 'glass' ? 'beam' : kind === 'hedge' ? 'tframe' : 'wall';
    for (let k = 0; k < t; k++) { const [xx, zz] = cell(c, k), jj = zz * gx + xx; if (L.net[jj]) continue; const yy = T.stand(xx, zz); col(xx, zz, yy, yy + h, role); }
    g.set(x, yg + h + 1, z, lanternSt(P.lantern, false));
  };
  let built = 0;
  for (let i = 0; i < N; i++) {
    const c = ch[i], yt = top[i];
    if (c.mode === 2) continue;
    const arch = c.mode === 1;
    if (arch && (!walk || yt < c.yp + 6)) { const pv = at(i - 1), nx = at(i + 1); if (pv.mode !== 1 || nx.mode !== 1) post(c); continue; }
    for (let k = 0; k < t; k++) {
      const [x, z] = cell(c, k), j = z * gx + x, yg = T.stand(x, z);
      const lo = arch ? c.yp + 5 : Math.min(yg, c.base);
      if (arch) for (let kk = -1; kk < t; kk++) { const [ax, az] = cell(c, kk); g.fill(ax, c.yp + 1, az, ax, c.yp + 4, az, 'air'); }
      if (walk) {
        for (let y = lo; y < yt; y++) g.set(x, y, z, pm(ctx, P, !arch && y === yg ? 'plinth' : arch && y === lo ? 'trim' : k === 0 && y === yt - 3 ? 'trim' : 'wall'));
        const onWalk = k >= kw0 && k <= kw1;
        g.set(x, yt, z, pm(ctx, P, onWalk ? 'plinth' : 'trim'));
        if (!spec.corbel && k === 0) { g.set(x, yt + 1, z, pm(ctx, P, 'wall')); if (i % 2 === 0) g.set(x, yt + 2, z, pm(ctx, P, 'wall')); if (i % 8 === 0) g.set(x, yt + 3, z, lanternSt(P.lantern, false)); }
        if (t >= 3 && k === t - 1) { g.set(x, yt + 1, z, blk(baseName(P.wallBlock))); if (i % 12 === 6) g.set(x, yt + 2, z, lanternSt(P.lantern, false)); }
        if (onWalk) g.fill(x, yt + 1, z, x, yt + 3, z, 'air');
        markNoLight(ctx, x, lo, z, x, yt + 3, z, 2);
      } else if (kind === 'fence') {
        for (let y = lo; y < yt; y++) g.set(x, y, z, pm(ctx, P, !arch && y === yg ? 'plinth' : 'wall'));
        g.set(x, yt, z, pm(ctx, P, 'trim'));
        if (k === 0) g.fill(x, yt + 1, z, x, yt + 2, z, 'iron_bars');
      } else if (kind === 'glass') {
        if (k === 0) {
          const pillar = i % 6 === 0;
          for (let y = lo; y <= yt; y++) g.set(x, y, z, pillar ? blk(baseName(P.frame)) : y <= c.base + 1 || y === yt ? blk('smooth_quartz') : blk('glass_pane'));
          if (pillar && i % 12 === 0) g.set(x, yt + 1, z, blk(baseName(P.light)));
        } else {
          g.set(x, yg, z, k === t - 1 ? blk('smooth_quartz') : 'grass_block');
          if (k < t - 1 || t === 2) g.set(x, yg + 1, z, blk(i % 3 === 0 ? 'flowering_azalea_leaves' : baseName(P.hedge)));
        }
      } else { // hedge
        g.set(x, yg, z, 'grass_block');
        for (let y = yg + 1; y <= yt; y++) g.set(x, y, z, blk(y === yt && ctx.rng.chance(0.3) ? 'flowering_azalea_leaves' : baseName(P.hedge)));
        if (k === 0 && i % 14 === 0) { g.fill(x, yg + 1, z, x, yt + 1, z, blk(baseName(P.tframe))); g.set(x, yt + 2, z, lanternSt(P.lantern, false)); }
      }
      T.claim[j] = Math.max(T.claim[j], 2); L.blocked[j] = Math.max(L.blocked[j], 1);
    }
    if (walk && spec.corbel) {
      const [x, z] = cell(c, -1);
      g.set(x, yt, z, stairsSt(baseName(P.trimStairs), inDir(c), 'top'));
      g.set(x, yt + 1, z, pm(ctx, P, 'wall'));
      if (i % 2 === 0) g.set(x, yt + 2, z, pm(ctx, P, 'wall'));
      if (i % 8 === 0) g.set(x, yt + 3, z, lanternSt(P.lantern, false));
    }
    if (kind === 'fence' && i % 6 === 0) { // brick piers on the yard side
      const [x, z] = cell(c, t), yg = T.stand(x, z);
      if (yg >= 0 && !L.net[z * gx + x]) { col(x, z, yg, yt, 'frame'); if (i % 12 === 0) g.set(x, yt + 1, z, lanternSt(P.lantern, false)); }
    }
    built++;
  }
  // the walk climbs one block at a time where the top steps
  if (walk) for (let i = 0; i < N; i++) {
    const a = ch[i], b = at(i + 1);
    if (a.mode === 2 || b.mode === 2 || a.ix !== b.ix || a.iz !== b.iz) continue;
    if ((a.mode === 1 && top[i] < a.yp + 6) || (b.mode === 1 && top[wrap(i + 1)] < b.yp + 6)) continue;
    const ya = top[i], yb = top[wrap(i + 1)];
    if (Math.abs(ya - yb) !== 1) continue;
    const lo = ya < yb ? a : b, hi = ya < yb ? b : a, yl = Math.min(ya, yb);
    for (let k = kw0; k <= kw1; k++) { const [x, z] = cell(lo, k); g.set(x, yl + 1, z, stairsSt(baseName(P.trimStairs), DIR_OF(hi.x - lo.x, hi.z - lo.z), 'bottom')); }
  }
  // towers
  const cap = { fantasy: 'cone', organic: 'cone', evolving: 'spire', modern: 'deck', industrial: 'deck' }[L.style.key] || 'battlement';
  for (const tw of towers) {
    const c = ch[tw.i], yb = top[tw.i];
    if (walk) {
      wallTower(ctx, L, P, c.x, c.z, tr, yb, spec.tower === 'round', L.style.key === 'evolving' && !tw.corner ? 'battlement' : cap);
      // doorways where the walk runs in, from both neighbours along the loop
      for (const d of [-1, 1]) for (let s = 1; s <= tr + 1; s++) for (let k = kw0; k <= kw1; k++) {
        const [x, z] = cell(at(tw.i + d * s), k);
        if (Math.abs(x - c.x) <= tr && Math.abs(z - c.z) <= tr) g.fill(x, yb + 1, z, x, yb + 3, z, 'air');
      }
    } else {
      const [cx, cz] = cell(c, 1), yg = T.stand(cx, cz);
      if (yg < 0) continue;
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const h = T.stand(cx + dx, cz + dz); if (h >= 0 && h < yg) col(cx + dx, cz + dz, h, yg - 1, 'found'); }
      if (spec.tower === 'round') roundTower(ctx, P, cx, cz, 3, yg, yg + H + 6, { cap: 'cone', steep: 2 });
      else squareTower(ctx, P, cx - 3, cz - 3, 7, yg, yg + H + 5, { cap: 'deck' });
      towerDoor(ctx, P, cx, cz, 3, yg, inDir(c));
      markLit(ctx, cx - 5, cz - 5, cx + 5, cz + 5);
    }
  }
  // stairs up to the walk on the yard side, one flight either side of the gate
  if (walk && gi >= 0) for (const d of [-1, 1]) {
    for (let tryOff = 0; tryOff < 10; tryOff += 2) {
      const i0 = gi + d * (gateR + 2 + tryOff), c0 = at(i0);
      if (c0.mode !== 0) continue;
      const [sx0, sz0] = cell(c0, t), yg0 = T.stand(sx0, sz0);
      if (yg0 < 0) continue;
      const steps = [];
      let ok = true;
      for (let j = 0; j < 40; j++) {
        const c = at(i0 + d * j), h = yg0 + 1 + j, yt = top[wrap(i0 + d * j)];
        if (c.mode !== 0 || c.ix !== c0.ix || c.iz !== c0.iz) { ok = false; break; }
        const [x, z] = cell(c, t), [x2, z2] = cell(c, t + 1);
        if (!T.inb(x2, z2)) { ok = false; break; }
        const j1 = z * gx + x, j2 = z2 * gx + x2;
        if (L.net[j1] || L.net[j2] || L.blocked[j1] === 2 || L.blocked[j2] === 2 || T.water[j1] >= 0 || T.stand(x, z) > h - 1) { ok = false; break; }
        steps.push({ c, x, z, h });
        if (h >= yt) { ok = h === yt; break; }
      }
      if (!ok || !steps.length) continue;
      for (let s = 0; s < steps.length; s++) {
        const { c, x, z, h } = steps[s], nx = at(i0 + d * (s + 1));
        col(x, z, T.stand(x, z), h - 1, 'wall');
        g.set(x, h, z, stairsSt(baseName(P.trimStairs), DIR_OF(nx.x - c.x, nx.z - c.z), 'bottom'));
        g.fill(x, h + 1, z, x, h + 3, z, 'air');
        const j = z * gx + x; T.claim[j] = Math.max(T.claim[j], 2); L.blocked[j] = Math.max(L.blocked[j], 1);
        reserve(ctx, x, h + 1, z, x, h + 2, z);
      }
      // step off the top of the flight onto the walk
      const last = steps[steps.length - 1];
      for (const cc of [last.c, at(i0 + d * steps.length)]) for (let k = kw1 + 1; k < t; k++) { const [x, z] = cell(cc, k); g.fill(x, last.h + 1, z, x, last.h + 3, z, 'air'); }
      ctx.count('wallStairs');
      break;
    }
  }
  ctx.count('wallLength', built);
  return built;
}

/* ---------- upper-level bridges between neighbouring wings ---------- */
function planSkyBridges(L, wings, max) {
  const out = [];
  const sideOf = (M, dir) => { const fr = { front: M.front }; return dir === M.front ? 'front' : dir === OPP[M.front] ? 'back' : dir === CW[M.front] ? 'right' : 'left'; };
  for (let i = 0; i < wings.length && out.length < max; i++) for (let j = i + 1; j < wings.length && out.length < max; j++) {
    const A = wings[i], B = wings[j];
    if (A.F < 2 || B.F < 2 || A.bridged || B.bridged) continue;
    for (const axis of ['x', 'z']) {
      const [a0A, a1A, a0B, a1B] = axis === 'x' ? [A.x0, A.x1, B.x0, B.x1] : [A.z0, A.z1, B.z0, B.z1];
      const [c0A, c1A, c0B, c1B] = axis === 'x' ? [A.z0, A.z1, B.z0, B.z1] : [A.x0, A.x1, B.x0, B.x1];
      const lo = Math.max(c0A, c0B) + 2, hi = Math.min(c1A, c1B) - 2;
      if (hi - lo < 4) continue;
      let first, second, gap;
      if (a1A < a0B) { first = A; second = B; gap = a0B - a1A - 1; } else if (a1B < a0A) { first = B; second = A; gap = a0A - a1B - 1; } else continue;
      if (gap < 4 || gap > 16) continue;
      const dirF = axis === 'x' ? 'east' : 'south';
      const sF = sideOf(first, dirF), sS = sideOf(second, OPP[dirF]);
      if (sF === 'front' || sF === 'left' || sS === 'front' || sS === 'left') continue;
      const yF = first.y + 6, yS = second.y + 6;
      if (Math.abs(yF - yS) > gap * 0.4) continue;
      const c = (lo + hi) >> 1;
      out.push({ first, second, axis, c, sF, sS, yF, yS, gap });
      first.bridged = second.bridged = true;
      break;
    }
  }
  return out;
}

/* ---------- the generator ---------- */
function generateMegabase(opts) {
  // the megabase types (floating islands, arcology, world tree...) have their own generators in archetypes.js
  if (opts.archetype && opts.archetype !== 'settlement' && typeof generateArchetype === 'function') return generateArchetype(opts);
  const t0 = Date.now();
  const step = typeof opts.onStep === 'function' ? opts.onStep : () => {};
  step('Shaping the land');
  const styleKey = STYLES[opts.style] ? opts.style : 'fantasy';
  const style = Object.assign({ key: styleKey }, STYLES[styleKey]);
  const setting = SETTINGS[opts.setting] ? opts.setting : 'hills';
  // the classic village tops out at massive; colossal is for the other kinds of base
  const sizeKey = opts.size === 'colossal' ? 'massive' : BASE_SIZES[opts.size] ? opts.size : 'large';
  const Z = BASE_SIZES[sizeKey];
  const F = Object.assign({}, ...Object.keys(BASE_FEATURES).map(k => ({ [k]: true })), opts.features || {});
  const seed = (opts.seed >>> 0) || 1;
  const rng = makeRng((seed * 2654435761) >>> 0);
  // sky bases spread out over a wider site: islands need gaps between them
  const S = setting === 'sky' ? Math.round(Z.site * { medium: 1.3, large: 1.24, massive: 1.14 }[sizeKey] / 2) * 2 : setting === 'lake' ? Math.round(Z.site * 1.12 / 2) * 2 : setting === 'cave' && sizeKey !== 'medium' ? Math.round(Z.site * 1.08 / 2) * 2 : Z.site, m = 10, gx = S + 2 * m, gz = S + 2 * m;
  const T = genTerrain(setting, gx, gz, m, S, seed);
  const L = makeLayout(T, S, m, rng, style, setting, F);
  L.Z = Z; L.sizeKey = sizeKey;
  // islands are tight: paths may run along the walls of buildings (their keep-clear margin)
  L.walkMargins = setting === 'sky';
  const prog = makeProgram(styleKey, Z, F, sizeKey);
  L.prog = prog;
  const base = paletteFor(style, style.eras ? 1 : undefined);
  L.P = base.P;
  const names = style.names;
  const sky = setting === 'sky', cave = setting === 'cave';
  const terra = F.terraform;
  const padMode = !terra ? 'found' : styleKey === 'organic' ? 'bank' : 'walls';
  if (styleKey === 'organic') {
    const nz = makeNoise2(seed * 5 + 9);
    L.curve = new Float32Array(gx * gz);
    for (let z = 0; z < gz; z++) for (let x = 0; x < gx; x++) L.curve[z * gx + x] = 2.5 * Math.max(0, fbm(nz, x / 13, z / 13, 2) + 0.1);
  }
  if (!sky) satBuild(L);
  satTaken(L);
  const c = m + S / 2;

  step('Laying out the districts');
  /* ---- the hall and its plaza ---- */
  const PD = PLAZA_DEPTH[sizeKey];
  const hallP = paletteFor(style, style.eras ? 2 : undefined);
  const hall = { kind: 'building', role: 'hall', title: names.hall, P: hallP.P, window: hallP.window, W: Z.hallW + 16, D: Z.hallL + PD, gap: 6, fclear: 0, front: 'south', orients: [0], flat: 5 };
  if (sky) {
    hall.x0 = Math.round(c - hall.W / 2); hall.z0 = Math.round(c - hall.D / 2); hall.x1 = hall.x0 + hall.W - 1; hall.z1 = hall.z0 + hall.D - 1; hall.y = T.base;
    L.placed.push(hall);
    const I = { x0: hall.x0 - 5, z0: hall.z0 - 5, x1: hall.x1 + 5, z1: hall.z1 + 5, pad: 3, y: hall.y, main: true, hills: true, members: [hall] };
    L.islands.push(I); hall.island = I;
  } else {
    const target = setting === 'lake' ? [m + S * 0.52, m + S * 0.53 + hall.D / 2] : setting === 'cliff' ? [c + S * 0.1, m + S * 0.62 - Z.hallL / 2 + PD / 2] : cave ? [c, c + S * 0.05] : [c, m + S * 0.47];
    Object.assign(hall, { target, pull: 1.4, needH: 40, margin: 4 });
    const r = placeRect(L, hall);
    if (!r) throw new Error('No room for the storage hall');
    commit(L, hall, r);
    hall.y = padHeight(L, r.x0, r.z0, r.x1, r.z1 - PD, setting === 'cliff' ? 0.3 : 0.5);
    if (T.sea >= 0) hall.y = Math.max(hall.y, T.sea + 1);
  }
  hall.bx0 = hall.x0 + 8; hall.bx1 = hall.bx0 + Z.hallW - 1; hall.bz0 = hall.z0; hall.bz1 = hall.bz0 + Z.hallL - 1;
  const plaza = { kind: 'plaza', x0: hall.x0 + 2, x1: hall.x1 - 2, z0: hall.bz1 + 1, z1: hall.z1, y: hall.y };
  L.pc = [(plaza.x0 + plaza.x1) / 2, (plaza.z0 + plaza.z1) / 2];

  /* ---- the main road from the plaza to the edge of the site (or the cave entrance) ---- */
  let mainRoad = null;
  if (!sky) {
    const sx = Math.round(L.pc[0]), sz = plaza.z1 + 1;
    const goal = cave ? (i => Math.hypot(i % gx - T.shaft.x, ((i / gx) | 0) - T.shaft.z) <= 2) : (i => ((i / gx) | 0) >= m + S - 2);
    blockFoot(L, hall.x0, hall.z0, hall.x1, plaza.z0 - 1, 1);
    mainRoad = route(L, sx, sz, goal, {});
    L.blocked.fill(0);
    if (mainRoad) { for (const p of mainRoad) markTaken(L, p.x - 3, p.z - 3, p.x + 3, p.z + 3); satTaken(L); }
  }

  /* ---- the landmark, the wings, towers, plots ---- */
  const lmD = 2 * (Z.lmR + 4) + 1;
  const lmSize = { fantasy: [lmD, lmD], organic: [23, 23], modern: [19, 19], industrial: [27, 23], evolving: [13, 13] }[styleKey];
  const lmP = paletteFor(style, style.eras ? 3 : undefined);
  const landmark = { kind: 'building', role: 'landmark', title: names.landmark, P: lmP.P, window: lmP.window, W: lmSize[0], D: lmSize[1], gap: 6, fclear: 6, size: sizeKey, band: [0.14, 0.42], high: setting === 'cliff' ? 2.2 : 1.1, flat: 2, needH: 30 };
  if (setting === 'lake' && T.island) {
    const I = T.island;
    landmark.prefer = (x, z) => Math.max(0, 120 - 6 * Math.hypot(x - I.x, z - I.z));
    landmark.band = null; landmark.high = 0.5;
  }
  if (cave) landmark.band = [0.12, 0.36];
  const wingMods = prog.wings.map((w, i) => {
    const pal = paletteFor(style, style.eras ? (w.type === 'keep' ? 0 : WING_ERAS[i % WING_ERAS.length]) : undefined);
    // under the cavern roof pitched roofs go shallow
    const roof = w.type === 'green' ? 'glass' : cave && /steep|gambrel|gable/.test(style.roofs.wing) ? 'shallow' : undefined;
    const roofH = roof === 'glass' ? Math.ceil(w.W * 0.43) : roof === 'shallow' ? Math.ceil(w.W / 4) : style.roofs.wing === 'flat' ? 8 : style.roofs.wing === 'sawtooth' ? 6 : Math.ceil(w.W / 2);
    return { kind: 'building', role: 'wing', type: w.type, title: names[w.nameKey] || titleCase(w.type), P: pal.P, window: pal.window, W: w.W, D: w.D, F: w.F, rooms: w.rooms, gap: 5, fclear: 6,
      band: w.type === 'keep' ? [0.12, 0.32] : [0.1, 0.36], high: w.type === 'keep' ? (setting === 'cliff' ? 1.6 : 0.6) : setting === 'cliff' ? 0.3 : 0, cluster: 0.7, flat: 3,
      needH: 6 * w.F + roofH + (cave ? 5 : 8),
      moss: styleKey === 'organic' && i % 2 === 1, roof };
  });
  const towerMods = [];
  for (let i = 0; i < Z.towers; i++) {
    const h = 18 + rng.int(0, 6) + (sizeKey === 'massive' ? 4 : 0);
    const tm = { kind: 'building', role: 'tower', title: names.tower, P: paletteFor(style, style.eras ? 1 : undefined).P, W: 9, D: 9, gap: 6, fclear: 5, band: [0.26, 0.52], edge: cave ? 0 : 1, high: 0.5, h, needH: cave ? 26 : h + 14, flat: 2 };
    if (setting === 'cliff' && i === 0 && T.gorge) { tm.prefer = x => x < T.gorge.x - 7 ? 90 : -40; tm.band = null; tm.title = 'Gorge Watchtower'; }
    if (setting === 'lake' && i === 0) tm.prefer = (x, z, st, x0, z0, x1, z1) => { const s2 = rectStats(L, x0 - 6, z0 - 6, x1 + 6, z1 + 6); return s2.water > 8 ? 30 : 0; };
    towerMods.push(tm);
  }
  // a mob farm on the outskirts of the bigger bases (a cavern is dark enough already)
  const farmMods = sizeKey !== 'medium' && !cave ? [{ kind: 'building', role: 'farm', title: names.farm || 'Mob Farm', P: paletteFor(style, style.eras ? 3 : undefined).P,
    W: sizeKey === 'massive' ? 25 : 21, D: sizeKey === 'massive' ? 25 : 21, gap: 6, fclear: 6, band: [0.24, 0.5], edge: 1, high: 0.3, needH: 42, flat: 2 }] : [];
  const plotList = [];
  if (F.farms) plotList.push({ type: 'crops', W: 23, D: 23 }, { type: 'cane', W: 15, D: 13 });
  if (F.animals) plotList.push({ type: 'pens', W: sizeKey === 'medium' ? 19 : 25, D: 13 });
  if (setting === 'lake') plotList.push({ type: 'dock', W: 7, D: 22 });
  if (styleKey === 'modern') plotList.push({ type: 'pool', W: 17, D: 11 });
  if (styleKey === 'organic' || styleKey === 'evolving') plotList.push({ type: 'orchard', W: 19, D: 19 });
  if (F.beacon) plotList.push({ type: 'beacon', W: 11, D: 11 });
  plotList.push({ type: 'garden', W: 17, D: 17 });
  if (F.farms) plotList.push({ type: 'crops', W: 23, D: 23 });
  plotList.push({ type: 'pond', W: 15, D: 13 });
  if (F.farms) plotList.push({ type: 'crops', W: 23, D: 23 });
  const plotMods = plotList.slice(0, Z.outdoor).map(p => ({ kind: 'plot', role: 'plot', type: p.type, W: p.W, D: p.D, gap: 4, fclear: 4, band: [0.16, 0.5], flat: 4, P: L.P,
    waterOk: p.type === 'dock' ? 0.85 : 0.02, cluster: 0.3,
    prefer: p.type === 'dock' ? ((x, z, st, x0, z0, x1, z1) => { const w = st.water / st.n; return w > 0.35 && w < 0.8 ? 60 : -200; }) : undefined }));
  const order = [landmark].concat(wingMods.slice(0, 1), towerMods.slice(0, 1), wingMods.slice(1), farmMods, plotMods, towerMods.slice(1));
  const skipped = [];
  for (const M of order) {
    if (sky) { if (!placeSky(L, M, L.islands)) skipped.push(M); continue; }
    let r = placeRect(L, M);
    if (!r && M.band) { M.band = null; r = placeRect(L, M); }
    if (!r && M.gap > 4) { M.gap = 4; r = placeRect(L, M); }
    if (!r) { skipped.push(M); continue; }
    commit(L, M, r);
    const pct = setting === 'cliff' ? 0.3 : 0.5;
    M.y = M.type === 'dock' ? T.sea + 1 : padHeight(L, r.x0, r.z0, r.x1, r.z1, pct);
    if (T.sea >= 0 && M.type !== 'dock') M.y = Math.max(M.y, T.sea + 1);
  }
  const placed = L.placed.filter(p => !skipped.includes(p));
  // no two buildings share a name: repeats take the compass point they stand at
  {
    const seen = new Map();
    for (const p of placed) if (p.title) seen.set(p.title, (seen.get(p.title) || 0) + 1);
    const used = new Set();
    for (const p of placed) {
      if (!p.title || seen.get(p.title) < 2) continue;
      const a = Math.atan2(((p.z0 + p.z1) / 2 - L.pc[1]), ((p.x0 + p.x1) / 2 - L.pc[0]));
      const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
      const dir = ['East', 'Southeast', 'South', 'Southwest', 'West', 'Northwest', 'North', 'Northeast'][k];
      let t = dir + ' ' + p.title.replace(/^The /, '');
      for (let n = 2; used.has(t); n++) t = dir + ' ' + p.title.replace(/^The /, '') + ' ' + ['', '', 'II', 'III', 'IV', 'V'][Math.min(n, 5)];
      used.add(t); p.title = t;
    }
  }
  // landmark height: its full height outdoors, the cavern ceiling underground
  landmark.H = Z.landmarkH;
  if (cave && landmark.x0 !== undefined) {
    let lo = 1e9;
    for (let z = landmark.z0; z <= landmark.z1; z += 2) for (let x = landmark.x0; x <= landmark.x1; x += 2) lo = Math.min(lo, T.ceilAt(x, z) - landmark.y);
    landmark.H = clamp(lo - { fantasy: 3 * Z.lmR + 12, organic: 16, modern: 9, industrial: 6, evolving: 9 }[styleKey], 16, Z.landmarkH);
  }
  for (const t of towerMods) if (cave && t.x0 !== undefined) { let lo = 1e9; for (let z = t.z0; z <= t.z1; z++) for (let x = t.x0; x <= t.x1; x++) lo = Math.min(lo, T.ceilAt(x, z) - t.y); t.h = clamp(lo - 14, 10, t.h); }
  if (sky) genSkyIslands(T, L.islands, seed, { medium: 0.3, large: 0.45, massive: 1 }[sizeKey]);

  /* ---- the grid ---- */
  let yTop = T.maxTop();
  for (const p of placed) {
    const h = p.role === 'hall' ? 52 : p.role === 'landmark' ? p.H + 26 : p.role === 'tower' ? p.h + 14 : p.role === 'farm' ? 38 : p.role === 'wing' ? 6 * p.F + 22 : 8;
    yTop = Math.max(yTop, (p.y || 0) + h);
  }
  const sy = cave ? T.maxTop() + 3 : yTop + 6;
  const g = new Grid(gx, sy, gz);
  const ctx = makeCtx(g, (seed * 7919) >>> 0);
  ctx.T = roomTheme(L.P, styleKey); ctx.curP = L.P;
  paintTerrain(ctx, T, styleKey);
  const inFoot = (x, z) => placed.some(p => x >= p.x0 - 3 && x <= p.x1 + 3 && z >= p.z0 - 3 && z <= p.z1 + 3);
  decorateCave(ctx, T, inFoot);
  // what was there before the build; in the sky nothing was, so the islands count as building
  const natural = sky ? new Uint16Array(g.data.length) : g.data.slice();
  if (cave) { for (let z = 0; z < gz; z++) for (let x = 0; x < gx; x++) if (T.cfloor[z * gx + x] >= 0) ctx.lit[z * gx + x] = 1; }

  /* ---- ground shaping ---- */
  const plazaSurf = () => pm(ctx, L.P, 'plaza');
  shapePad(ctx, T, hall.x0, hall.z0, hall.x1, hall.z1, hall.y, { mode: padMode, P: hall.P, claim: 3, surface: plazaSurf, ring: sky ? 0 : undefined });
  markLit(ctx, hall.x0 - 2, hall.z0 - 2, hall.x1 + 2, hall.z1 + 2);
  for (const p of placed) {
    if (p === hall) continue;
    padFor(ctx, L, p, sky ? 'bank' : padMode, { surface: cave ? (() => pm(ctx, L.P, 'path')) : undefined, ring: sky ? 0 : undefined });
  }

  /* ---- buildings ---- */
  const wingsPlaced = placed.filter(p => p.role === 'wing');
  const skyBridges = planSkyBridges(L, wingsPlaced, { medium: 1, large: 2, massive: 3 }[sizeKey]);
  for (const b of skyBridges) {
    for (const [W, side, yy] of [[b.first, b.sF, b.yF], [b.second, b.sS, b.yS]]) {
      const fr = frameOf(g, W);
      // along-wall position of the bridge centre line
      let t = -1;
      for (let k = 1; k < (side === 'back' ? fr.W : fr.D) - 1; k++) { const [u, v] = wallUV(fr, side, 1, k); const x = fr.X(u, v), z = fr.Z(u, v); if ((b.axis === 'x' ? z : x) === b.c) { t = k; break; } }
      if (t < 2) { b.skip = true; continue; }
      (W.openings = W.openings || []).push({ side, t, y: yy });
      b[W === b.first ? 'tF' : 'tS'] = t;
    }
  }
  step('Building the storage hall');
  buildHall(ctx, L, hall);
  step('Building the wings and towers');
  for (const p of placed) {
    if (p.role === 'wing') {
      buildWing(ctx, L, p);
      p.port = makePort(p.front, p.fr.X(p.B.door.u, 0), p.fr.Z(p.B.door.u, 0), p.y);
    } else if (p.role === 'landmark') buildLandmark(ctx, L, p);
    else if (p.role === 'tower') buildWatchtower(ctx, L, p);
    else if (p.role === 'farm') buildMobFarm(ctx, L, p);
  }
  for (const b of skyBridges) {
    if (b.skip) continue;
    const A = b.first, B = b.second;
    const a0 = b.axis === 'x' ? A.x1 + 1 : A.z1 + 1, a1 = b.axis === 'x' ? B.x0 - 1 : B.z0 - 1;
    bridge(ctx, A.P, styleKey === 'organic' ? 'covered' : style.bridge === 'rope' ? 'covered' : style.bridge, b.axis, a0, a1, b.c, b.yF, b.yS, 3, a => { const x = b.axis === 'x' ? a : b.c, z = b.axis === 'x' ? b.c : a; return T.stand(x, z); });
    ctx.count('skyBridges');
  }

  step('Laying roads and paths');
  /* ---- plaza, roads and paths ---- */
  for (let z = plaza.z0; z <= plaza.z1; z++) for (let x = plaza.x0; x <= plaza.x1; x++) { const j = z * gx + x; L.net[j] = 1; L.netY[j] = plaza.y; }
  for (const p of placed) {
    if (p === hall) { blockFoot(L, hall.x0, hall.z0, hall.x1, plaza.z0 - 1, 2); continue; }
    blockFoot(L, p.x0, p.z0, p.x1, p.z1, p.kind === 'plot' ? 1 : 2);
  }
  fountain(ctx, L.P, Math.round(L.pc[0]), plaza.y, Math.round(L.pc[1]) + 1, styleKey);
  for (const [x, z] of [[plaza.x0 + 1, plaza.z0 + 1], [plaza.x1 - 1, plaza.z0 + 1], [plaza.x0 + 1, plaza.z1 - 1], [plaza.x1 - 1, plaza.z1 - 1]]) lampPost(ctx, L.P, style.lamp, x, plaza.y + 1, z);
  for (const x of [plaza.x0 + 4, plaza.x1 - 4]) for (let z = plaza.z0 + 4; z <= plaza.z1 - 3; z += 4) { g.set(x, plaza.y + 1, z, stairsSt(shapedOf(baseName(L.P.floor), 'stairs') || baseName(L.P.trimStairs), x < L.pc[0] ? 'west' : 'east')); }
  if (mainRoad) {
    const road = layRoute(ctx, L, mainRoad, { P: L.P, y0: plaza.y, half: 2, surface: 'road', lamps: 9, rail: true, stairs: shapedOf(baseName(L.P.plinth), 'stairs') || baseName(L.P.trimStairs) });
    L.road = road;
  }
  const toConnect = placed.filter(p => p !== hall && p.kind !== 'zone').map(p => {
    if (p.kind === 'plot') {
      const fr = frameOf(g, p), u = fr.W >> 1;
      p.port = makePort(p.front, fr.X(u, 0), fr.Z(u, 0), p.y);
    }
    return p;
  }).filter(p => p.port);
  toConnect.sort((a, b) => Math.hypot((a.x0 + a.x1) / 2 - L.pc[0], (a.z0 + a.z1) / 2 - L.pc[1]) - Math.hypot((b.x0 + b.x1) / 2 - L.pc[0], (b.z0 + b.z1) / 2 - L.pc[1]));
  let unconnected = 0;
  for (const p of toConnect) if (!connect(ctx, L, p, L.P, {})) unconnected++;

  /* ---- plots ---- */
  for (const p of placed.filter(q => q.kind === 'plot')) {
    const fn = { crops: cropField, cane: caneFarm, pens: animalPens, orchard, garden: gardenPlot, pool: poolPlot, pond: pondPlot, beacon: (c2, L2, p2, P2) => beaconPlot(c2, L2, p2, P2, sizeKey === 'medium' ? 1 : sizeKey === 'large' ? 2 : 3), dock: dockPlot }[p.type];
    p.note = fn(ctx, L, p, L.P);
    p.title = { crops: 'Farm fields', cane: 'Sugar cane farm', pens: 'Animal pens', orchard: 'Orchard', garden: 'Garden', pool: 'Pool terrace', pond: 'Pond', beacon: 'Beacon', dock: 'Dock' }[p.type];
  }

  step(cave ? 'Digging the stair to the surface' : 'Raising the gate and walls');
  /* ---- the way in: gatehouse and walls, or the stair tower out of the cave ---- */
  let gateNote = null;
  if (cave) {
    const sh = T.shaft, ys = T.cfloor[sh.z * gx + sh.x];
    let surf = 0, n = 0;
    for (let dz = -10; dz <= 10; dz++) for (let dx = -10; dx <= 10; dx++) { const d = Math.hypot(dx, dz); if (d > 8 && d < 11) { surf += T.top[(sh.z + dz) * gx + sh.x + dx]; n++; } }
    const Ys = Math.round(surf / n);
    const t = roundTower(ctx, L.P, sh.x, sh.z, 4, ys, Ys + 8, { cap: TOWER_CAP[styleKey] === 'deck' ? 'deck' : TOWER_CAP[styleKey] === 'spire' ? 'cone' : TOWER_CAP[styleKey], steep: 2 });
    towerDoor(ctx, L.P, sh.x, sh.z, 4, ys, 'north');
    // a ring platform over the shaft at the surface, and the way out
    for (let dz = -11; dz <= 11; dz++) for (let dx = -11; dx <= 11; dx++) {
      const d = Math.hypot(dx, dz), x = sh.x + dx, z = sh.z + dz;
      if (d <= 4.45 || d > 11.45) continue;
      setColumn(ctx, T, x, z, Ys, () => pm(ctx, L.P, 'plaza'), () => pm(ctx, L.P, 'found'));
      if (d > 10.5 && d <= 11.45 && (dx + dz) % 6 === 0) lampPost(ctx, L.P, style.lamp, x, Ys + 1, z);
    }
    g.fill(sh.x - 11, Ys + 1, sh.z - 11, sh.x + 11, Ys + 4, sh.z + 11, 'air');
    const t2 = roundTower(ctx, L.P, sh.x, sh.z, 4, Ys, Ys + 8, { cap: TOWER_CAP[styleKey] === 'deck' ? 'deck' : TOWER_CAP[styleKey] === 'spire' ? 'cone' : TOWER_CAP[styleKey], steep: 2, plinth: true });
    void t2;
    tunnelOut(ctx, L.P, t.path, Ys, 'south', (x, z) => Math.hypot(x - sh.x, z - sh.z) > 4.6, 6);
    markLit(ctx, sh.x - 12, sh.z - 12, sh.x + 12, sh.z + 12);
    gateNote = 'The stair tower in the shaft climbs from the cavern floor to the surface (' + (Ys - ys) + ' blocks)';
    const np = cavePillars(ctx, L, L.P, styleKey, sizeKey);
    if (np) gateNote += '. The cavern roof rests on ' + np + ' great pillars';
  } else if (!sky && mainRoad) {
    const perim = F.perimeter;
    const bb = [1e9, 1e9, -1e9, -1e9];
    for (const p of placed) { bb[0] = Math.min(bb[0], p.x0); bb[1] = Math.min(bb[1], p.z0); bb[2] = Math.max(bb[2], p.x1); bb[3] = Math.max(bb[3], p.z1); }
    const rect = [Math.max(m + 3, bb[0] - 8), Math.max(m + 3, bb[1] - 8), Math.min(m + S - 4, bb[2] + 8), Math.min(m + S - 4, bb[3] + 8)];
    // where the main road crosses the wall line
    let gate = null;
    for (const p of mainRoad) if (p.z === rect[3] || p.x === rect[0] || p.x === rect[2]) { gate = p; break; }
    if (!gate) gate = mainRoad[mainRoad.length - 1];
    const gy = L.netY[gate.z * gx + gate.x] >= 0 ? L.netY[gate.z * gx + gate.x] : T.stand(gate.x, gate.z);
    const gi = mainRoad.indexOf(gate), nb = mainRoad[Math.min(mainRoad.length - 1, gi + 1)], pb = mainRoad[Math.max(0, gi - 1)];
    const ddx = nb.x - pb.x, ddz = nb.z - pb.z;
    const outDir = Math.abs(ddx) > Math.abs(ddz) ? (ddx > 0 ? 'east' : 'west') : (ddz < 0 ? 'north' : 'south');
    buildGatehouse(ctx, L, paletteFor(style, style.eras ? 1 : undefined).P, gate.x, gate.z, outDir, gy, perim);
    if (perim) {
      const kind = { curtain: 'curtain', glass: 'glass', hedge: 'hedge', fence: 'fence', mixed: 'mixed' }[style.perimeter] || 'mixed';
      buildPerimeter(ctx, L, L.P, rect, kind, [gate.x, gate.z], Z, sizeKey);
      gateNote = 'Outer walls with a gatehouse on the main road';
    } else gateNote = 'A gatehouse marks the end of the main road';
  }

  /* ---- grounds: lamps along the paths, trees and flowers in the wild parts ---- */
  for (const lp of L.lamps) {
    const j = lp.z * gx + lp.x;
    if (!T.inb(lp.x, lp.z) || L.net[j] || L.blocked[j] === 2) continue;
    const hs = T.stand(lp.x, lp.z);
    if (hs < 0 || Math.abs(hs - lp.y) > 1 || !g.isAir(lp.x, hs + 1, lp.z) || !g.isAir(lp.x, hs + 4, lp.z)) continue;
    lampPost(ctx, L.P, style.lamp, lp.x, hs + 1, lp.z);
    T.claim[j] = Math.max(T.claim[j], 1);
  }
  const before = g.data.slice();
  const dens = { hills: 0.006, lake: 0.008, cliff: 0.004, sky: 0.01, cave: 0.0 }[setting];
  natureFill(ctx, T, L.P, { trees: dens, flowers: setting === 'cliff' ? 0.008 : 0.014, kinds: L.P.trees, berries: styleKey === 'organic', tall: 0.025 });
  for (let i = 0; i < g.data.length; i++) if (g.data[i] !== before[i]) natural[i] = g.data[i];

  step('Lighting every dark corner');
  /* ---- light, connections, crop ---- */
  lightSweep(ctx, L.P, style.lamp, 1, sy - 2, cave ? { posts: (x, z) => T.inCave(x, z), maxY: (x, z) => T.inCave(x, z) ? T.cceil[z * gx + x] - 1 : -1 } : undefined);
  finalizeConnections(g);
  const out = g.cropTop(1);
  const nat = natural.length === out.data.length ? natural : natural.subarray(0, out.data.length);
  let buildBlocks = 0;
  for (let i = 0; i < out.data.length; i++) if (out.data[i] && out.data[i] !== nat[i]) buildBlocks++;

  /* ---- the guide ---- */
  const districts = [];
  const box = (p, y0, y1) => [p.x0, y0, p.z0, p.x1, y1, p.z1];
  const H = hall.H, hc = ctx.counts;
  districts.push({
    key: 'hall', title: hall.title, kind: 'Storage hall', box: [hall.bx0, hall.y - 8, hall.bz0, hall.bx1, hall.top, hall.bz1], cut: hall.y + 7,
    items: [
      fmtInt(ctx.storageChests || 0) + ' chests in labelled double-chest walls and shelf islands',
      'Sorter-ready: every chest wall has a service corridor behind it for hoppers',
      'Mezzanine galleries with more chest walls, reached by the corner stair turrets',
      L.F.smelter ? 'Auto smelters: ' + (H.furnaces || 0) + ' hopper-fed furnaces either side of the back door' : null,
      'Entrance: drop-off chests that feed the sorter room, an ender chest and a shulker unloading row',
      'Sorter room underneath (8 blocks deep) for your item sorter',
    ].filter(Boolean),
    levels: [{ label: 'Sorter room', y: hall.y - 8, cut: hall.y - 2 }, { label: 'Hall floor', y: hall.y, cut: hall.y + 7 }, { label: 'Mezzanine', y: hall.y + 8, cut: hall.y + 15 }],
  });
  if (placed.includes(landmark)) districts.push({ key: 'landmark', title: landmark.title, kind: 'Landmark', box: box(landmark, landmark.y, landmark.top), items: landmark.notes });
  for (const p of placed.filter(q => q.role === 'wing')) districts.push({
    key: 'wing', title: p.title, kind: p.F + (p.F === 1 ? ' floor' : ' floors'), box: box(p, p.y, p.top), cut: p.y + 5,
    items: p.notes.map(n => (p.F > 1 ? (n.floor === 0 ? 'Ground floor' : 'Floor ' + (n.floor + 1)) + ' - ' : '') + n.name + ': ' + n.note),
    levels: p.notes.map(n => ({ label: n.floor === 0 ? 'Ground' : 'Floor ' + (n.floor + 1), y: p.y + n.floor * 6, cut: p.y + n.floor * 6 + 5 })),
  });
  for (const p of placed.filter(q => q.role === 'farm')) districts.push({ key: 'farm', title: p.title, kind: 'Mob farm', box: box(p, p.y, p.top), items: p.notes,
    levels: [{ label: 'Collection room', y: p.y, cut: p.y + 5 }, { label: 'Spawning floors', y: p.yS, cut: p.yS + 2 }] });
  for (const p of placed.filter(q => q.role === 'tower')) districts.push({ key: 'tower', title: p.title, kind: 'Tower', box: box(p, p.y, p.top), items: ['Spiral stair to a lookout at the top'] });
  for (const p of placed.filter(q => q.kind === 'plot')) districts.push({ key: 'plot', title: p.title, kind: 'Grounds', box: box(p, p.y - 2, p.y + 6), items: [p.note] });
  if (gateNote) districts.push({ key: 'gate', title: cave ? 'Entrance stair' : names.gate, kind: 'Entrance', box: cave ? [T.shaft.x - 12, 0, T.shaft.z - 12, T.shaft.x + 12, out.sy - 1, T.shaft.z + 12] : null, items: [gateNote] });

  const notes = [];
  if (sky) notes.push('Paste it high in the sky: the islands hang in the air, linked by ' + (style.bridge === 'rope' ? 'rope bridges' : 'bridges') + '.');
  else if (cave) notes.push('The cavern sits under a full layer of rock and grass. Paste it with Replace: All so the cave is carved out; the stair tower comes up through the shaft on the surface.');
  else notes.push('The natural ground is included. Paste it with Replace: All so the ground is shaped for you, or turn off "Include natural ground" when you export to keep your own terrain.');
  notes.push('Villagers and animals are not included: bring your own into the trading cells and pens.');
  if (F.portal) notes.push('Light the nether portal with flint and steel.');
  notes.push('Everything built is lit so mobs cannot spawn (' + fmtInt(hc.autoLights || 0) + ' lights were added to dark spots)' + (hc.mobFarms ? ', except the spawning floors of the mob farm.' : '.'));
  if (skipped.length) {
    const PLOT_NAME = { crops: 'a farm field', cane: 'the sugar cane farm', pens: 'the animal pens', orchard: 'the orchard', garden: 'a garden', pool: 'the pool terrace', pond: 'the pond', beacon: 'the beacon', dock: 'the dock' };
    const what = skipped.map(p => p.kind === 'plot' ? PLOT_NAME[p.type] || p.type : p.title);
    notes.push('Left out for lack of room on this site: ' + what.join(', ') + '. Another seed gives a different layout.');
  }
  if (unconnected) notes.push(unconnected + (unconnected === 1 ? ' building has' : ' buildings have') + ' no path to the plaza on this seed.');

  return {
    grid: out, kind: 'megabase', style: styleKey, styleName: style.name, setting, settingName: SETTINGS[setting].name, size: sizeKey, sizeLabel: Z.label, seed,
    name: (opts.name || style.short + ' ' + SETTINGS[setting].name.split(' ').pop() + ' Megabase').slice(0, 60),
    districts, notes, counts: hc, terrain: nat, buildBlocks, leftOut: skipped.map(p => p.title || p.type || p.role), groundY: sky ? hall.y : hall.y,
    defaultCut: cave ? Math.min(out.sy - 1, (hall.top || hall.y + 40) + 2) : null,
    ms: Date.now() - t0,
  };
}
