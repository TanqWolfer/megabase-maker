/* Megabase Maker - furnished rooms, the central storage hall (sorter-ready) and the auto smelter */
'use strict';

function workstation(n, facing) {
  switch (n) {
    case 'lectern': return S(n, { facing, has_book: 'false', powered: 'false' });
    case 'blast_furnace': case 'smoker': case 'furnace': return S(n, { facing, lit: 'false' });
    case 'loom': case 'stonecutter': case 'anvil': return S(n, { facing });
    case 'grindstone': return S(n, { face: 'floor', facing });
    case 'barrel': return S(n, { facing: 'up', open: 'false' });
    case 'composter': return S(n, { level: 0 });
    case 'brewing_stand': return S(n, { has_bottle_0: 'false', has_bottle_1: 'false', has_bottle_2: 'false' });
    case 'bell': return S(n, { attachment: 'floor', facing, powered: 'false' });
    case 'campfire': case 'soul_campfire': return S(n, { facing, lit: 'true', signal_fire: 'false', waterlogged: 'false' });
    default: return n;
  }
}

// Room palette taken from a building's palette
function roomTheme(P, styleKey) {
  return { wood: P.wood, lantern: P.lantern || 'lantern', lightBlock: baseName(P.light), carpet: P.carpet, accent: baseName(P.accent),
    innerWall: baseName(P.inner), base: baseName(P.plinth), key: styleKey, bed: P.bed };
}

/* A room: fr is a Frame whose front wall holds the room's door, yf the floor block, fh the storey height.
 * u runs across the door wall, v runs from the door wall into the room, h is the height above the floor.
 * Furniture never lands on reserved cells (doorways, stair landings). */
function roomFrame(ctx, fr, yf, fh, doorU) {
  const g = ctx.g;
  const free = (x, y, z) => g.inb(x, y, z) && !isReserved(ctx, x, y, z);
  const R = {
    w: fr.W, d: fr.D, f: yf, IN: fr.dir('back'), OUT: fr.dir('front'), E: fr.dir('right'), Wd: fr.dir('left'),
    doorU: doorU === undefined ? fr.W >> 1 : doorU, cu: (fr.W - 1) >> 1,
  };
  const at = (u, h, v) => [fr.X(u, v), yf + 1 + h, fr.Z(u, v)];
  R.set = (u, h, v, st) => { const [x, y, z] = at(u, h, v); if (u >= 0 && v >= 0 && u < R.w && v < R.d && free(x, y, z)) g.set(x, y, z, st); };
  R.air = (u, h, v) => { const [x, y, z] = at(u, h, v); return g.isAir(x, y, z); };
  R.fill = (u0, h0, v0, u1, h1, v1, st) => {
    for (let v = Math.min(v0, v1); v <= Math.max(v0, v1); v++) for (let u = Math.min(u0, u1); u <= Math.max(u0, u1); u++)
      for (let h = Math.min(h0, h1); h <= Math.max(h0, h1); h++) R.set(u, h, v, st);
  };
  R.floor = (u, v, st) => { const [x, y, z] = at(u, 0, v); if (free(x, y, z)) g.set(x, yf, z, st); };
  R.ceil = (u, v, st) => { const [x, , z] = at(u, 0, v); g.set(x, yf + fh, z, st); };
  R.chests = (u, h, v, du, dv, len, facing, n) => {
    const dx = du * fr.ux + dv * fr.vx, dz = du * fr.uz + dv * fr.vz;
    const [x0, y, z0] = at(u, h, v);
    let i = 0;
    for (; i + 1 < len; i += 2) {
      const xa = x0 + dx * i, za = z0 + dz * i, xb = xa + dx, zb = za + dz;
      if (free(xa, y, za) && free(xb, y, zb)) chestPairAt(ctx, xa, y, za, xb, zb, facing, n);
      else for (const [xx, zz] of [[xa, za], [xb, zb]]) if (free(xx, y, zz)) { g.set(xx, y, zz, chestSt(n, facing)); ctx.count('chests'); }
    }
    if (i < len) { const xx = x0 + dx * i, zz = z0 + dz * i; if (free(xx, y, zz)) { g.set(xx, y, zz, chestSt(n, facing)); ctx.count('chests'); } }
  };
  R.bed = (u, h, v, facing, color) => {
    const [x, y, z] = at(u, h, v), d = DIRS[facing];
    if (free(x, y, z) && free(x + d[0], y, z + d[2])) bedAt(ctx, x, y, z, facing, color);
  };
  R.noLight = (u0, h0, v0, u1, h1, v1) => {
    const [xa, ya, za] = at(u0, h0, v0), [xb, yb, zb] = at(u1, h1, v1);
    markNoLight(ctx, Math.min(xa, xb), Math.min(ya, yb), Math.min(za, zb), Math.max(xa, xb), Math.max(ya, yb), Math.max(za, zb), 1);
  };
  R.sign = (u, h, v, facing, lines) => {
    const [x, y, z] = at(u, h, v), b = DIRS[OPP[facing]];
    const behind = stName(g.get(x + b[0], y, z + b[2]));
    if (behind === 'air' || /glass|pane|bars|door|sign|lantern/.test(behind) || !g.isAir(x, y, z) || !free(x, y, z)) return;
    wallSignAt(ctx, x, y, z, facing, lines, R.wood);
  };
  R.carpet = n => {
    for (let v = 0; v < R.d; v++) for (let u = 0; u < R.w; u++) {
      const [x, y, z] = at(u, 0, v);
      if (g.isAir(x, y, z) && !ctx.noLight[g.idx(x, y, z)] && !g.isAir(x, y - 1, z)) g.set(x, y, z, n);
    }
  };
  R.lights = step => {
    const ku = Math.max(1, Math.round((R.w - 1) / step)), kv = Math.max(1, Math.round((R.d - 1) / step));
    for (let i = 0; i < ku; i++) for (let j = 0; j < kv; j++)
      R.ceil(Math.round((i + 0.5) * R.w / ku - 0.5), Math.round((j + 0.5) * R.d / kv - 0.5), blk(ctx.T.lightBlock));
  };
  R.wood = ctx.T ? ctx.T.wood : 'spruce';
  return R;
}

const PROFESSIONS = [['lectern', 'Librarian'], ['composter', 'Farmer'], ['blast_furnace', 'Armorer'], ['smithing_table', 'Toolsmith'], ['grindstone', 'Weaponsmith'], ['brewing_stand', 'Cleric'], ['lectern', 'Librarian'], ['cartography_table', 'Cartographer'], ['smoker', 'Butcher'], ['fletching_table', 'Fletcher'], ['loom', 'Shepherd'], ['stonecutter', 'Mason'], ['barrel', 'Fisherman'], ['cauldron', 'Leatherworker'], ['lectern', 'Librarian']];
const GEMS = ['iron_block', 'gold_block', 'lapis_block', 'redstone_block', 'emerald_block', 'diamond_block', 'copper_block', 'amethyst_block'];
const BANNERS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange', 'cyan', 'white', 'black', 'lime', 'magenta', 'light_blue'];

const ROOM_TYPES = {
  enchanting: { name: 'Enchanting Room', build(ctx, R) {
    const { w, d, cu } = R, cv = Math.min(d - 4, Math.max(3, d >> 1));
    R.set(cu, 0, cv, 'enchanting_table');
    for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) {
      if (Math.max(Math.abs(du), Math.abs(dv)) !== 2 || (du === 0 && dv === -2)) continue;
      R.set(cu + du, 0, cv + dv, 'bookshelf'); R.set(cu + du, 1, cv + dv, 'bookshelf');
    }
    R.noLight(cu - 2, 0, cv - 2, cu + 2, 1, cv + 2);
    R.set(1, 0, cv, workstation('anvil', R.E));
    R.set(w - 2, 0, cv, workstation('grindstone', R.OUT));
    R.set(cu, 0, d - 1, workstation('lectern', R.OUT));
    R.chests(w - 3, 0, 0, 1, 0, 2, R.IN);
    R.carpet('purple_carpet'); R.lights(5);
    ctx.count('enchantingTables');
    return 'Table ringed by 15 bookshelves for level 30 enchants, anvil, grindstone';
  } },
  brewing: { name: 'Brewing Lab', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T;
    for (let u = 1; u <= w - 2; u++) R.set(u, 0, d - 1, blk(T.accent));
    for (const u of [2, cu, w - 3]) { R.set(u, 1, d - 1, workstation('brewing_stand')); ctx.count('brewingStands'); }
    R.set(1, 0, d - 3, S('water_cauldron', { level: 3 })); R.set(w - 2, 0, d - 3, S('water_cauldron', { level: 3 }));
    for (let v = 3; v <= d - 3; v++) { R.set(0, 0, v, 'soul_sand'); R.set(0, 1, v, S('nether_wart', { age: 3 })); }
    for (let h = 0; h < 2; h++) R.chests(w - 1, h, 3, 0, 1, Math.min(6, d - 4), R.Wd);
    R.sign(w - 1, 2, 3, R.Wd, ['', 'Ingredients', '', '']); R.sign(w - 1, 2, 7, R.Wd, ['', 'Potions', '', '']);
    R.lights(5);
    return 'Brewing stands, water cauldrons, nether wart beds';
  } },
  workshop: { name: 'Workshop & Forge', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T;
    const row = ['crafting_table', 'crafting_table', 'smithing_table', 'stonecutter', 'loom', 'cartography_table', 'fletching_table', 'grindstone', 'anvil', 'anvil'];
    for (let i = 0; i < row.length && i + 1 <= w - 2; i++) R.set(i + 1, 0, d - 1, workstation(row[i], R.OUT));
    for (let v = 3; v <= 5; v++) R.set(0, 0, v, workstation('blast_furnace', R.E));
    for (let h = 0; h < 2; h++) R.chests(w - 1, h, 3, 0, 1, Math.min(8, d - 5), R.Wd);
    ['Tools', 'Iron', 'Redstone', 'Misc'].forEach((t, i) => R.sign(w - 1, 2, 3 + i * 2, R.Wd, ['', t, '', '']));
    for (let u = cu - 1; u <= cu + 1; u++) for (let v = d - 5; v <= d - 4; v++) R.set(u, 0, v, slabSt(T.wood + '_slab', 'top'));
    R.lights(5);
    return 'Every crafting station, blast furnaces, anvils, tool chests';
  } },
  kitchen: { name: 'Kitchen & Dining', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T, wood = T.wood;
    const back = ['smoker', 'smoker', 'smoker', 'campfire', 'crafting_table', 'composter'];
    for (let u = 1; u <= w - 2; u++) {
      const n = back[u - 1] || 'barrel';
      R.set(u, 0, d - 1, workstation(n, R.OUT));
      if (n === 'barrel') R.set(u, 1, d - 1, workstation('barrel'));
      if (n === 'smoker') ctx.count('smokers');
    }
    const cv = Math.max(3, d >> 1);
    for (let u = 2; u <= w - 3; u++) R.set(u, 0, cv, slabSt(wood + '_slab', 'top'));
    for (let u = 3; u <= w - 4; u += 2) { R.set(u, 0, cv - 1, stairsSt(wood + '_stairs', R.OUT)); R.set(u, 0, cv + 1, stairsSt(wood + '_stairs', R.IN)); }
    R.set(cu, 1, cv, S('cake', { bites: 0 }));
    R.set(2, 1, cv, lanternSt(T.lantern)); R.set(w - 3, 1, cv, lanternSt(T.lantern));
    for (let h = 0; h < 2; h++) R.chests(0, h, 3, 0, 1, 2, R.E);
    R.sign(0, 2, 3, R.E, ['', 'Food', '', '']);
    R.lights(5);
    return 'Smokers, campfire, pantry barrels and a long dining table';
  } },
  library: { name: 'Library', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T;
    for (let v = 1; v < d; v++) for (let h = 0; h <= 2; h++) { R.set(0, h, v, 'bookshelf'); R.set(w - 1, h, v, 'bookshelf'); }
    for (let u = 1; u <= w - 2; u++) if (Math.abs(u - cu) > 1) for (let h = 0; h <= 2; h++) R.set(u, h, d - 1, 'bookshelf');
    for (const v of [4, 8]) if (v < d - 5) for (let u = 2; u <= w - 3; u++) if (Math.abs(u - R.doorU) > 1 && Math.abs(u - cu) > 1) for (let h = 0; h <= 2; h++) R.set(u, h, v, 'bookshelf');
    R.set(cu, 0, d - 1, workstation('lectern', R.OUT));
    for (let u = cu - 1; u <= cu + 1; u++) R.set(u, 0, d - 3, slabSt(T.wood + '_slab', 'top'));
    for (const u of [cu - 1, cu + 1]) R.set(u, 0, d - 4, stairsSt(T.wood + '_stairs', R.OUT));
    R.set(cu, 1, d - 3, lanternSt(T.lantern));
    R.carpet(T.carpet); R.lights(5);
    return 'Floor-to-ceiling bookshelves and a reading table';
  } },
  master: { name: 'Master Bedroom', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T;
    R.bed(cu - 1, 0, d - 2, R.IN, T.bed); R.bed(cu, 0, d - 2, R.IN, T.bed);
    for (const u of [cu - 2, cu + 1]) { R.set(u, 0, d - 1, workstation('barrel')); R.set(u, 1, d - 1, lanternSt(T.lantern)); }
    R.chests(cu - 1, 0, d - 4, 1, 0, 2, R.OUT);
    for (let h = 0; h < 2; h++) R.chests(0, h, 2, 0, 1, 4, R.E);
    R.set(w - 2, 0, 1, 'jukebox'); R.set(w - 2, 0, d - 1, 'potted_azure_bluet'); R.set(1, 0, d - 1, 'potted_poppy');
    R.carpet(T.carpet); R.lights(5);
    return 'Double bed, wardrobe chests, jukebox';
  } },
  guest: { name: 'Bedroom', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T;
    R.bed(1, 0, d - 2, R.IN, T.bed); R.bed(w - 2, 0, d - 2, R.IN, T.bed);
    R.set(cu, 0, d - 1, chestSt('chest', R.OUT)); ctx.count('chests');
    R.set(cu - 1, 0, d - 1, workstation('barrel')); R.set(cu - 1, 1, d - 1, lanternSt(T.lantern));
    R.set(cu + 1, 0, d - 1, 'crafting_table');
    R.carpet(T.carpet); R.lights(5);
    return 'Two beds, a chest and a crafting table';
  } },
  trading: { name: 'Villager Trading Hall', build(ctx, R) {
    const { w, d } = R, T = ctx.T;
    let k = 0;
    const row = (vc, vw, aisle) => {
      for (let u = 0; u < w; u++) {
        if (u % 2 === 0) { R.fill(u, 0, Math.min(vc, vw), u, 2, Math.max(vc, vw), blk(T.innerWall)); continue; }
        if (!R.air(u, 0, vw)) continue;
        const [ws, name] = PROFESSIONS[k++ % PROFESSIONS.length];
        R.set(u, 0, vw, workstation(ws, aisle));
        R.set(u, 2, vc, blk(T.lightBlock)); R.set(u, 2, vw, blk(T.base));
        R.sign(u, 2, vw + (aisle === R.IN ? 1 : -1), aisle, ['', name, '', '']);
        R.noLight(u, 0, Math.min(vc, vw), u, 1, Math.max(vc, vw));
        ctx.count('villagerCells');
      }
    };
    row(d - 1, d - 2, R.OUT);
    if (d >= 10) row(0, 1, R.IN);
    R.lights(5);
    return 'Locked 1x1 villager cells with workstations (bring your own villagers)';
  } },
  portal: { name: 'Nether Portal', build(ctx, R) {
    const { w, d, cu } = R, vP = Math.max(5, d - 4);
    for (let u = cu - 3; u <= cu + 4; u++) for (let v = vP - 4; v <= vP + 1; v++) if (u >= 0 && u < w && v < d) R.floor(u, v, 'polished_blackstone');
    for (let u = cu - 1; u <= cu + 2; u++) {
      const corner = u === cu - 1 || u === cu + 2;
      R.set(u, 0, vP, corner ? 'crying_obsidian' : 'obsidian'); R.set(u, 4, vP, corner ? 'crying_obsidian' : 'obsidian');
    }
    for (let h = 1; h <= 3; h++) { R.set(cu - 1, h, vP, 'obsidian'); R.set(cu + 2, h, vP, 'obsidian'); }
    R.sign(cu - 1, 1, vP - 1, R.OUT, ['', 'Light it with', 'flint & steel', '']);
    R.chests(1, 0, d - 1, 1, 0, 2, R.OUT);
    R.set(w - 2, 0, d - 1, S('ender_chest', { facing: R.OUT, waterlogged: 'false' }));
    R.lights(5);
    ctx.count('portals');
    return 'Obsidian portal frame (light it yourself), ender chest';
  } },
  vault: { name: 'Treasure Vault', build(ctx, R) {
    const { w, d } = R, T = ctx.T;
    let k = 0;
    for (const v of [3, 6]) if (v < d - 3) for (let u = 2; u <= w - 3; u += 2) {
      if (Math.abs(u - R.doorU) <= 1) continue;
      R.set(u, 0, v, blk(T.accent)); R.set(u, 1, v, GEMS[k++ % GEMS.length]);
    }
    for (let h = 0; h < 2; h++) { R.chests(0, h, 2, 0, 1, d - 3, R.E); R.chests(w - 1, h, 2, 0, 1, d - 3, R.Wd); }
    for (let u = 1; u <= w - 2; u++) R.set(u, 0, d - 1, S(DYE_ORDER[u % 16] + '_shulker_box', { facing: 'up' }));
    R.lights(4);
    return 'Display pedestals, chest walls and a shulker box rack';
  } },
  greenhouse: { name: 'Indoor Farm', build(ctx, R) {
    const { w, d } = R, T = ctx.T;
    const crops = [S('wheat', { age: 7 }), S('carrots', { age: 7 }), S('potatoes', { age: 7 }), S('beetroots', { age: 3 })];
    const chans = []; for (let u = 5; u <= w - 2; u += 9) chans.push(u);
    if (!chans.length) chans.push(w >> 1);
    const uMax = Math.min(w - 2, chans[chans.length - 1] + 4);
    for (let u = 1; u <= uMax; u++) for (let v = 3; v <= d - 2; v++) {
      if (chans.includes(u)) { R.floor(u, v, S('water', { level: 0 })); continue; }
      const c = chans.reduce((a, b) => Math.abs(b - u) < Math.abs(a - u) ? b : a);
      if (Math.abs(u - c) % 4 === 2 && (v - 3) % 4 === 2) { R.floor(u, v, blk(T.lightBlock)); continue; }
      R.floor(u, v, S('farmland', { moisture: 7 }));
      R.set(u, 0, v, crops[Math.floor((v - 3) / 3) % 4]);
      ctx.count('cropBlocks');
    }
    for (const c of chans) { R.floor(c, 2, blk(T.accent)); R.floor(c, d - 1, blk(T.accent)); }
    R.set(1, 0, 0, workstation('composter'));
    R.chests(w - 3, 0, 0, 1, 0, 2, R.IN);
    R.lights(5);
    return 'Lit, hydrated crop beds: wheat, carrots, potatoes, beetroot';
  } },
  gallery: { name: 'Map & Banner Gallery', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T, cv = d >> 1;
    let k = 0;
    for (let v = 2; v <= d - 3; v += 3) {
      R.set(0, 2, v, S(BANNERS[k++ % 12] + '_wall_banner', { facing: R.E }));
      R.set(w - 1, 2, v, S(BANNERS[k++ % 12] + '_wall_banner', { facing: R.Wd }));
    }
    for (let u = cu - 1; u <= cu + 1; u++) for (let v = cv; v <= cv + 1; v++) R.set(u, 0, v, 'cartography_table');
    R.set(cu, 0, d - 1, workstation('lectern', R.OUT));
    R.set(1, 0, d - 1, 'lodestone'); R.set(w - 2, 0, d - 1, workstation('bell', R.E));
    R.carpet(T.carpet); R.lights(5);
    return 'Cartography tables, lodestone, banner walls';
  } },
  lounge: { name: 'Lounge & Music Room', build(ctx, R) {
    const { w, d, cu } = R, T = ctx.T, wood = T.wood, v = Math.max(3, d >> 1);
    for (let u = 2; u <= w - 3; u++) R.set(u, 0, d - 2, stairsSt(wood + '_stairs', R.IN));
    for (let u = 3; u <= w - 4; u++) R.set(u, 0, d - 4, slabSt(wood + '_slab', 'top'));
    R.set(cu, 1, d - 4, lanternSt(T.lantern));
    R.set(1, 0, d - 1, 'jukebox'); R.set(w - 2, 0, d - 1, S('note_block', { instrument: 'harp', note: 0, powered: 'false' }));
    R.set(w - 1, 0, v, workstation('campfire', R.Wd));
    R.fill(w - 1, 0, v - 1, w - 1, 3, v - 1, 'bricks'); R.fill(w - 1, 0, v + 1, w - 1, 3, v + 1, 'bricks'); R.fill(w - 1, 2, v, w - 1, 3, v, 'bricks');
    for (let h = 0; h <= 2; h++) for (const vv of [2, 3, 4]) R.set(0, h, vv, 'bookshelf');
    R.set(1, 0, 1, 'potted_fern'); R.set(w - 2, 0, 1, 'potted_azalea_bush');
    R.carpet(T.carpet); R.lights(5);
    return 'Couches, fireplace, jukebox and note block';
  } },
  annex: { name: 'Bulk Storage', build(ctx, R) {
    const { w, d, cu } = R;
    let k = 0;
    const L = ['Bulk Stone', 'Bulk Dirt', 'Bulk Wood', 'Bulk Sand', 'Bulk Glass', 'Bulk Ores', 'Bulk Food', 'Bulk Mob Loot', 'Bulk Misc'];
    for (let h = 0; h < 2; h++) { R.chests(0, h, 1, 0, 1, d - 2, R.E); R.chests(w - 1, h, 1, 0, 1, d - 2, R.Wd); R.chests(1, h, d - 1, 1, 0, w - 2, R.OUT); }
    for (let v = 1; v <= d - 2; v += 2) { R.sign(0, 2, v, R.E, ['', L[k++ % L.length], '', '']); R.sign(w - 1, 2, v, R.Wd, ['', L[k++ % L.length], '', '']); }
    for (let u = 1; u <= w - 2; u += 2) R.sign(u, 2, d - 1, R.OUT, ['', L[k++ % L.length], '', '']);
    R.set(cu, 0, d >> 1, 'crafting_table'); R.set(cu + 1, 0, d >> 1, S('ender_chest', { facing: R.OUT, waterlogged: 'false' }));
    R.lights(5);
    return 'Wall-to-wall double chests for bulk items';
  } },
};

/* ---------- auto smelter ----------
 * One bank in a building frame: the fuel column at uStart, n furnaces stepping by `along` (+1 / -1 in u),
 * furnaces on row vF facing the front, fuel hoppers behind (vF + 1), output chests in front (vF - 1). */
function smelterBank(ctx, fr, uStart, along, n, vF, yb) {
  const out = fr.dir('front'), chain = along > 0 ? fr.dir('right') : fr.dir('left');
  const H = f => S('hopper', { enabled: 'true', facing: f });
  for (let i = 1; i <= n; i++) {
    const u = uStart + along * i, last = i === n;
    fr.set(u, yb, vF, H(out));
    fr.set(u, yb + 1, vF, S('furnace', { facing: out, lit: 'false' }));
    fr.set(u, yb + 2, vF, H('down'));
    fr.set(u, yb + 3, vF, H(last ? 'down' : chain));
    fr.set(u, yb + 1, vF + 1, H(out));
    fr.set(u, yb + 2, vF + 1, H(last ? 'down' : chain));
    fr.set(u, yb + 3, vF + 1, 'air');
  }
  const d = along * 1;
  chestRun(ctx, fr.X(uStart + along, vF - 1), yb, fr.Z(uStart + along, vF - 1), d * fr.ux, d * fr.uz, n, out);
  chestPairAt(ctx, fr.X(uStart + along, vF), yb + 4, fr.Z(uStart + along, vF), fr.X(uStart + 2 * along, vF), fr.Z(uStart + 2 * along, vF), out);
  fr.set(uStart, yb + 2, vF + 1, H(chain));
  fr.set(uStart, yb + 3, vF + 1, chestSt('chest', out)); ctx.count('chests');
  fr.set(uStart, yb + 1, vF + 1, pm(ctx, ctx.curP, 'trim'));
  fr.set(uStart, yb, vF + 1, pm(ctx, ctx.curP, 'trim'));
  const sgn = (u, y, v, lines) => { const x = fr.X(u, v), z = fr.Z(u, v); if (ctx.g.isAir(x, y, z)) wallSignAt(ctx, x, y, z, out, lines, ctx.T.wood); };
  sgn(uStart, yb + 3, vF, ['', 'Fuel chest', 'behind', '']);
  sgn(uStart + 3 * along, yb + 4, vF, ['Items to', 'smelt go in', 'the chest', 'on top']);
  ctx.count('furnaces', n);
}

/* ---------- the storage hall interior ----------
 * M: the hall module (fr, W, D, y, P). Cross-section (u): wall 1 | service corridor 2-3 | sorter-ready chest wall 4 |
 * wall aisle | islands | centre aisle | ... mirrored. Mezzanine galleries at y+7 along both sides, reached from the corner stair towers.
 * v: entrance zone 2-6 with the sorter input station, storage zone, back zone with the smelter banks either side of the back door. */
const STORAGE_LABELS = ['Stone', 'Cobblestone', 'Deepslate', 'Dirt & Sand', 'Gravel & Clay', 'Logs', 'Planks', 'Ores', 'Ingots', 'Gems', 'Redstone', 'Food', 'Crops', 'Seeds', 'Mob Drops', 'Bones', 'Nether', 'Quartz', 'End', 'Tools', 'Armor', 'Weapons', 'Potions', 'Brewing', 'Enchanting', 'Dyes', 'Wool', 'Glass', 'Concrete', 'Terracotta', 'Plants', 'Flowers', 'Ocean', 'Ice & Snow', 'Rails', 'Music Discs', 'Maps', 'Fuel', 'Building', 'Decor', 'Shulkers', 'Misc', 'Overflow'];

function hallLayout(W, D) {
  const c = (W - 1) >> 1, A = W - 10;
  const islands = [];
  if (A >= 23) { islands.push([8, 9], [13, 14], [W - 15, W - 14], [W - 10, W - 9]); }
  else if (A >= 13) islands.push([8, 9], [W - 10, W - 9]);
  return { c, islands, zoneF: 6, zoneB: D - 11 };
}

function buildHallInterior(ctx, M, opt) {
  const g = ctx.g, fr = M.fr, P = M.P, W = fr.W, D = fr.D, y = M.y, T = ctx.T;
  const L = hallLayout(W, D), c = L.c;
  const wood = P.wood;
  const before = ctx.counts.chests || 0;
  let li = 0;
  const label = () => { const i = li++; const k = Math.floor(i / STORAGE_LABELS.length); return STORAGE_LABELS[i % STORAGE_LABELS.length] + (k ? ' ' + (k + 1) : ''); };
  const at = (u, v) => [fr.X(u, v), fr.Z(u, v)];
  const free = (u, yy, v) => { const [x, z] = at(u, v); return !isReserved(ctx, x, yy, z); };
  const setF = (u, yy, v, st) => { if (free(u, yy, v)) fr.set(u, yy, v, st); };
  const sign = (u, yy, v, facing, text) => {
    const [x, z] = at(u, v), b = DIRS[OPP[facing]];
    if (!g.isAir(x, yy, z) || !free(u, yy, v) || g.isAir(x + b[0], yy, z + b[2])) return;
    wallSignAt(ctx, x, yy, z, facing, typeof text === 'string' ? signLines(text) : text, wood);
  };
  const L2R = fr.dir('right'), R2L = fr.dir('left'), FR = fr.dir('front'), BK = fr.dir('back');
  // pair chests along v starting at v0 (even length) at column u, height yy, facing f
  const chestColumn = (u, yy, v0, v1, f) => {
    for (let v = v0; v + 1 <= v1; v += 2) {
      if (!free(u, yy, v) || !free(u, yy, v + 1)) continue;
      const [xa, za] = at(u, v), [xb, zb] = at(u, v + 1);
      chestPairAt(ctx, xa, yy, za, xb, zb, f);
    }
  };

  // service corridors behind the sorter-ready chest walls (both long sides): closed at the front by a wall with a door,
  // running to the back wall, so hoppers and droppers can go in later without touching the hall
  const vS0 = 8, vS1 = D - 3;
  for (const side of [0, 1]) {
    const uW = side ? W - 5 : 4, uC0 = side ? W - 4 : 2, uC1 = side ? W - 3 : 3, face = side ? R2L : L2R;
    for (let v = vS0; v <= vS1; v++) {
      fr.set(uC0, y, v, blk('smooth_stone')); fr.set(uC1, y, v, blk('smooth_stone'));
      fr.fill(uC0, y + 1, v, uC1, y + 7, v, 'air');
    }
    // a top slab right above the chests (a full block there would stop them opening) carries the labels
    for (let v = vS0 - 1; v <= vS1; v++) for (let h = 1; h <= 7; h++) {
      if (h <= 2 && v >= vS0) continue;
      setF(uW, y + h, v, h === 3 ? (v >= vS0 ? slabSt(baseName(P.trimSlab), 'top') : pm(ctx, P, 'trim')) : pm(ctx, P, 'inner'));
    }
    for (let h = 1; h <= 7; h++) for (const u of [uC0, uC1]) setF(u, y + h, vS0 - 1, pm(ctx, P, h === 3 ? 'trim' : 'inner'));
    for (let h = 1; h <= 2; h++) chestColumn(uW, y + h, vS0, vS1 - 1, face);
    for (let v = vS0; v <= vS1 - 1; v += 2) sign(side ? uW - 1 : uW + 1, y + 3, v, face, label());
    // the corridor door, from the entrance zone
    { const [x, z] = at(uC1, vS0 - 1); doorAt(ctx, x, y + 1, z, BK, wood, 'left'); reserve(ctx, x, y + 1, z, x, y + 2, z); }
    sign(side ? uC0 : uC1 - 1, y + 2, vS0 - 2, FR, ['Sorter', 'service', 'corridor', '']);
    // lights in the corridor floor
    for (let v = vS0 + 2; v < vS1; v += 6) fr.set(uC0, y, v, blk(baseName(P.light)));
  }

  // shelf islands in the storage zone, broken by cross aisles
  for (const [ua, ub] of L.islands) {
    let v = 8;
    while (v + 1 <= L.zoneB) {
      const vEnd = Math.min(L.zoneB, v + 9);
      for (let h = 1; h <= 2; h++) { chestColumn(ua, y + h, v, vEnd, R2L); chestColumn(ub, y + h, v, vEnd, L2R); }
      for (let vv = v; vv <= vEnd; vv++) for (const u of [ua, ub]) {
        const [x, z] = at(u, vv);
        if (/chest/.test(g.get(x, y + 1, z))) g.set(x, y + 3, z, slabSt(baseName(P.trimSlab), 'top'));
      }
      for (let vv = v; vv + 1 <= vEnd; vv += 2) { sign(ua - 1, y + 3, vv, R2L, label()); sign(ub + 1, y + 3, vv, L2R, label()); }
      v = vEnd + 4;
    }
  }

  // centre: a long sorting table of barrels and crafting tables for wide halls, or a carpet runner
  if (W - 10 - 2 * (L.islands.length ? 7 : 0) >= 7 || W >= 27) {
    for (let v = 9; v <= L.zoneB - 2; v++) {
      const k = (v - 9) % 6;
      setF(c, y + 1, v, k === 2 ? 'crafting_table' : k === 5 ? 'air' : workstation('barrel'));
      if (k === 0 || k === 4) setF(c, y + 2, v, lanternSt(P.lantern, false));
    }
  }
  for (let v = 2; v <= D - 3; v++) for (let u = c - 1; u <= c + 1; u++) { const [x, z] = at(u, v); if (g.isAir(x, y + 1, z) && free(u, y + 1, v)) g.set(x, y + 1, z, P.carpet); }

  // entrance zone: two drop-off chests whose hoppers point down into the sorter room, an ender chest,
  // crafting tables and a row of shulker boxes for unloading (each with free space above so it can open)
  for (const u of [c - 4, c + 4]) {
    setF(u, y + 1, 4, chestSt('trapped_chest', FR)); ctx.count('chests');
    const [x, z] = at(u, 4); g.set(x, y, z, S('hopper', { enabled: 'true', facing: 'down' }));
    setF(u, y + 2, 4, slabSt(baseName(P.trimSlab), 'top'));
    sign(u, y + 2, 3, FR, ['Drop-off', 'feeds the', 'sorter room', 'below']);
  }
  setF(c - 3, y + 1, 4, 'crafting_table'); setF(c + 3, y + 1, 4, 'crafting_table');
  setF(c - 5, y + 1, 4, S('ender_chest', { facing: FR, waterlogged: 'false' }));
  ['purple', 'cyan', 'lime'].forEach((col, i) => setF(c + 5 + i, y + 1, 4, S(col + '_shulker_box', { facing: 'up' })));

  // back zone: smelter banks either side of the back door
  if (opt.smelter) {
    const room = Math.max(2, c - 7);
    smelterBank(ctx, fr, 5, 1, room - 1, D - 4, y + 1);
    smelterBank(ctx, fr, W - 6, -1, room - 1, D - 4, y + 1);
    M.furnaces = 2 * (room - 1);
  }

  // mezzanine galleries: chest walls against the outer wall, railing on the inner edge, lights in the slab
  const yM = y + 8;
  for (const side of [0, 1]) {
    const uIn = side ? W - 8 : 7, uWall = side ? W - 3 : 2, face = side ? R2L : L2R;
    for (let v = 2; v <= D - 3; v++) {
      const [x, z] = at(uIn, v);
      if (g.get(x, yM, z) !== 'air' && g.isAir(x, yM + 1, z)) g.set(x, yM + 1, z, blk(baseName(P.rail)));
      if (v % 5 === 2) { const [xl, zl] = at(side ? uIn + 1 : uIn - 1, v); if (!/stairs|door/.test(g.get(xl, yM, zl))) g.set(xl, yM, zl, blk(baseName(P.light))); }
    }
    for (let h = 1; h <= 2; h++) chestColumn(uWall, yM + h, 6, D - 4, face);
    for (let v = 6; v <= D - 4; v++) { const [x, z] = at(uWall, v); if (/chest/.test(g.get(x, yM + 1, z))) g.set(x, yM + 3, z, slabSt(baseName(P.trimSlab), 'top')); }
    for (let v = 6; v + 1 <= D - 4; v += 2) sign(side ? uWall - 1 : uWall + 1, yM + 3, v, face, label());
  }

  // chandeliers: chains from the roof line with lanterns down the nave
  const yC = y + 15;
  for (let v = 6; v <= D - 6; v += 6) for (const u of L.islands.length >= 4 ? [c - 6, c, c + 6] : [c]) {
    const [x, z] = at(u, v);
    let yt = yC;
    while (yt < g.sy - 1 && g.isAir(x, yt, z)) yt++;
    if (yt >= g.sy - 1 || yt > yC + 24) continue;
    for (let yy = yt - 1; yy >= y + 12; yy--) g.set(x, yy, z, S('chain', { axis: 'y', waterlogged: 'false' }));
    g.set(x, y + 11, z, lanternSt(P.lantern, true));
    markNoLight(ctx, x, y + 11, z, x, yt, z, 1);
  }

  // directory sign by the entrance
  sign(c - 2, y + 3, 2, BK, ['Storage Hall', 'Walls: sorter', 'ready (hoppers', 'go behind)']);
  M.chests = (ctx.counts.chests || 0) - before;
  ctx.storageChests = (ctx.storageChests || 0) + M.chests;
}

// the sorter room under the hall: open floor with columns, lit
function buildHallBasement(ctx, M) {
  const fr = M.fr, P = M.P, W = fr.W, D = fr.D, y = M.y, yb = y - 8;
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) {
    const edge = u <= 1 || v <= 1 || u >= W - 2 || v >= D - 2;
    if (edge) fr.fill(u, yb, v, u, y - 1, v, pm(ctx, P, 'retain'));
    else { fr.set(u, yb, v, pm(ctx, P, 'floor2')); fr.fill(u, yb + 1, v, u, y - 1, v, 'air'); }
  }
  for (let v = 7; v < D - 3; v += 6) for (let u = 6; u < W - 4; u += 6) { fr.fill(u, yb + 1, v, u, y - 1, v, blk(baseName(P.frame))); fr.set(u + 1, y, v, blk(baseName(P.light))); }
  for (let v = 4; v < D - 2; v += 5) for (let u = 4; u < W - 3; u += 5) { const x = fr.X(u, v), z = fr.Z(u, v); if (ctx.g.isAir(x, yb + 1, z)) ctx.g.set(x, yb, z, blk(baseName(P.light))); }
  const x = fr.X(W >> 1, 3), z = fr.Z(W >> 1, 3);
  if (ctx.g.isAir(x, yb + 3, z)) wallSignAt(ctx, x, yb + 3, z, fr.dir('back'), ['Sorter room', 'Run the item', 'stream and', 'filters here'], P.wood);
}
