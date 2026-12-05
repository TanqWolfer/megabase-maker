/* Megabase Maker - block states, colours, render models and item names */
'use strict';

const DIRS = { north: [0, 0, -1], south: [0, 0, 1], east: [1, 0, 0], west: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0] };
const HORIZ = ['north', 'east', 'south', 'west'];
const CW = { north: 'east', east: 'south', south: 'west', west: 'north' };
const CCW = { north: 'west', west: 'south', south: 'east', east: 'north' };
const OPP = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };

/* ---------- block state strings ---------- */
// Internal states look like "oak_stairs[facing=north,half=bottom]" (namespace added on export).
function S(name, props) {
  if (!props) return name;
  const keys = Object.keys(props).filter(k => props[k] !== undefined && props[k] !== null && props[k] !== '');
  if (!keys.length) return name;
  keys.sort();
  return name + '[' + keys.map(k => k + '=' + props[k]).join(',') + ']';
}

const _psCache = new Map();
function parseState(st) {
  let r = _psCache.get(st);
  if (r) return r;
  const i = st.indexOf('[');
  if (i < 0) r = { name: st, props: {} };
  else {
    const props = {};
    const body = st.slice(i + 1, st.lastIndexOf(']'));
    if (body) for (const kv of body.split(',')) {
      const j = kv.indexOf('=');
      if (j > 0) props[kv.slice(0, j).trim()] = kv.slice(j + 1).trim();
    }
    r = { name: st.slice(0, i), props };
  }
  if (_psCache.size > 60000) _psCache.clear();
  _psCache.set(st, r);
  return r;
}
function stName(st) { const i = st.indexOf('['); return shortName(i < 0 ? st : st.slice(0, i)); }
function withProps(st, extra) { const p = parseState(st); return S(p.name, Object.assign({}, p.props, extra)); }
function fullName(n) { return n.indexOf(':') >= 0 ? n : 'minecraft:' + n; }
function shortName(n) { return n.startsWith('minecraft:') ? n.slice(10) : n; }

/* ---------- colours (approximate average texture colours) ---------- */
const DYES = ['light_blue', 'light_gray', 'white', 'orange', 'magenta', 'yellow', 'lime', 'pink', 'gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const DYE_ORDER = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const DYE_COLORS = {
  wool: ['e9ecec', 'f07613', 'bd44b3', '3aafd9', 'f8c527', '70b919', 'ed8dac', '3e4447', '8e8e86', '158991', '792aac', '35399d', '724728', '546d1b', 'a12722', '141519'],
  concrete: ['cfd5d6', 'e06100', 'a9309f', '2389c7', 'f1af15', '5ea918', 'd5658e', '36393d', '7d7d73', '157788', '64209c', '2c2e8f', '603b1f', '495b24', '8e2020', '080a0f'],
  terracotta: ['d1b2a1', 'a15325', '95576c', '706c8a', 'ba8523', '677534', 'a14e4e', '392a23', '876a61', '575b5b', '764656', '4a3b5b', '4d3323', '4c532a', '8f3d2e', '251610'],
  glass: ['f4f8f9', 'd87f33', 'b24cd8', '6699d8', 'e5e533', '7fcc19', 'f27fa5', '4c4c4c', '999999', '4c7f99', '7f3fb2', '334cb2', '664c33', '667f33', '993333', '191919'],
};
function dyeHex(family, dye) { return '#' + DYE_COLORS[family][DYE_ORDER.indexOf(dye)]; }

const BASE_HEX = {};
(`stone:7d7d7d cobblestone:7a7a7a mossy_cobblestone:6e7a62 stone_bricks:7a7978 mossy_stone_bricks:737b69
cracked_stone_bricks:777675 chiseled_stone_bricks:787877 smooth_stone:9e9e9e andesite:888888 polished_andesite:848786
diorite:bcbcbc polished_diorite:c1c1c2 granite:95675a polished_granite:9a6b5a deepslate:515155 cobbled_deepslate:4d4d51
polished_deepslate:48484a deepslate_bricks:474748 cracked_deepslate_bricks:434344 deepslate_tiles:363637
cracked_deepslate_tiles:343435 chiseled_deepslate:37373a tuff:6c6d66 calcite:dfe0dc dripstone_block:866b5d
smooth_basalt:48484e basalt:515156 polished_basalt:646466 blackstone:2a2329 polished_blackstone:35303b
polished_blackstone_bricks:302a32 cracked_polished_blackstone_bricks:2c2630 chiseled_polished_blackstone:36313a
gilded_blackstone:3a2c25 obsidian:110c1c crying_obsidian:22093e bedrock:555555
dirt:866043 coarse_dirt:77553b rooted_dirt:90684c podzol:5b3f18 clay:a0a6b3 gravel:837f7e sand:dbcfa3 red_sand:be6621
snow_block:f6fbfb snow:f6fbfb ice:91b7fd packed_ice:8db4fa blue_ice:74a8fd moss_block:596e2d moss_carpet:596e2d
grass_block:6aa84f dirt_path:94793f farmland:51361f soul_sand:513e32 soul_soil:4b3a2f netherrack:6f3534
crimson_nylium:852121 warped_nylium:2b7265 magma_block:8e3f1f end_stone:dbde9e mycelium:6f6265
sandstone:d8cb9b cut_sandstone:d9cd9e smooth_sandstone:e0d6aa chiseled_sandstone:d8ca9b red_sandstone:b5621f
cut_red_sandstone:b8661f smooth_red_sandstone:b5621f
oak_planks:a2834f spruce_planks:735531 birch_planks:c0af79 jungle_planks:a07351 acacia_planks:a85a32
dark_oak_planks:432b14 crimson_planks:653147 warped_planks:2b6963
oak_log:6d5532 spruce_log:3a2611 birch_log:d5d1c4 jungle_log:554419 acacia_log:676157 dark_oak_log:3c2e1a
crimson_stem:5c1a1e warped_stem:3a3b4e stripped_oak_log:b29157 stripped_spruce_log:745a35 stripped_birch_log:c4b07b
stripped_jungle_log:ab8454 stripped_acacia_log:ae5c3b stripped_dark_oak_log:493924 stripped_crimson_stem:893b5b
stripped_warped_stem:3a9a94
oak_leaves:4c7d2b spruce_leaves:3d5f3d birch_leaves:6a8f43 jungle_leaves:3f8a1f acacia_leaves:4f7c22
dark_oak_leaves:3f6b1d azalea_leaves:5d7a2c flowering_azalea_leaves:6f7d48 nether_wart_block:7b0a0a warped_wart_block:177a74
quartz_block:ece6df smooth_quartz:ece6df quartz_pillar:ebe6e0 quartz_bricks:eae5dd chiseled_quartz_block:e7e2da
bricks:966153 nether_bricks:2c1519 red_nether_bricks:450709 cracked_nether_bricks:2a1417 chiseled_nether_bricks:2f171b
prismarine:63a29a prismarine_bricks:63ab9e dark_prismarine:335b4b sea_lantern:cfe3da end_stone_bricks:dadda2
purpur_block:a97ea9 purpur_pillar:ab81ab
iron_block:dcdcdc gold_block:f6d03d diamond_block:62ede4 emerald_block:2acb57 lapis_block:1f438c redstone_block:af1805
coal_block:151515 netherite_block:42393a copper_block:c06c50 cut_copper:bf6b51 exposed_copper:a17e68
exposed_cut_copper:9a7764 weathered_copper:6c9e6b weathered_cut_copper:6d9e6c oxidized_copper:52a284
oxidized_cut_copper:4f9a85 amethyst_block:8562be raw_iron_block:a6876b
glass:d6e8ec tinted_glass:2c2731 glowstone:e6b860 shroomlight:f19d55 redstone_lamp:c07a40 jack_o_lantern:d08a1a
bookshelf:a2834f crafting_table:9c6b3c hay_block:a68b0c pumpkin:c47a12 carved_pumpkin:c47a12 melon:7a9a24 target:e2ccb8
bone_block:e1ddc9 honeycomb_block:e5941e note_block:6b4a35 jukebox:6b4a35 barrel:8a6438 composter:7a5a2e loom:c7a26e
cartography_table:6a4e33 fletching_table:c5b27c smithing_table:3a3a44 lectern:a2834f stonecutter:7d7d7d grindstone:8c8c8c
anvil:444446 chipped_anvil:444446 damaged_anvil:444446 enchanting_table:2a1f33 brewing_stand:8a7a5a cauldron:3b3b3d
water_cauldron:3b3b3d hopper:3d3d3f chest:a0702e trapped_chest:a0702e ender_chest:173332 furnace:7a7a7a
blast_furnace:646466 smoker:6a5a4a beacon:7ce5df lodestone:8a8a8c respawn_anchor:2a1745 shulker_box:8b5f8b
water:3f76e4 lava:d45a12 sugar_cane:8fbf5a wheat:c8a646 carrots:5a9a2a potatoes:5a9a3a beetroots:6a8a3a
nether_wart:8a1a1a lily_pad:2a7a2a fern:5a8a3a poppy:c0281f dandelion:f0d020 blue_orchid:2aa0e0 allium:b070e0
azure_bluet:e0e8ee red_tulip:d0302a orange_tulip:e07a2a white_tulip:e8ecec pink_tulip:e8a0c0 oxeye_daisy:e8e8d8
cornflower:4a6ae0 lily_of_the_valley:f0f0f0 sweet_berry_bush:3a6a2a azalea:5d7a2c flowering_azalea:6f7d48
dead_bush:8a6a3a cactus:5a8a2a red_mushroom:c03a2a brown_mushroom:9a7a5a crimson_fungus:a83a2a warped_fungus:2a8a7a
crimson_roots:8a1a2a warped_roots:2a8a7a amethyst_cluster:a57ae0 torch:ffcf6a soul_torch:7fe3ff lantern:4a4a52
soul_lantern:3a4a52 chain:2f343d iron_bars:6f7275 ladder:9a7a4a end_rod:f0eadc lightning_rod:c06c50 campfire:6a4a2a
soul_campfire:4a3a2a candle:e8dcc8 cake:f0e0d0 flower_pot:7a4430 daylight_detector:bca88a bell:f0c040
coal_ore:7d7d7d iron_ore:7d7d7d copper_ore:7d7d7d gold_ore:7d7d7d redstone_ore:7d7d7d lapis_ore:7d7d7d
diamond_ore:7d7d7d emerald_ore:7d7d7d deepslate_iron_ore:515155 deepslate_coal_ore:515155`)
  .split(/\s+/).forEach(tok => { if (!tok) return; const [k, v] = tok.split(':'); BASE_HEX[k] = '#' + v; });

Object.assign(BASE_HEX, { tall_grass: '#6c9c3c', large_fern: '#5a8c36', vine: '#4f7f2a', pointed_dripstone: '#866b5d',
  tube_coral_block: '#3157d0', brain_coral_block: '#cf5ba0', bubble_coral_block: '#a318a0', fire_coral_block: '#a52530', horn_coral_block: '#d8c23e',
  tube_coral: '#3157d0', brain_coral: '#cf5ba0', bubble_coral: '#a318a0', fire_coral: '#a52530', horn_coral: '#d8c23e', tube_coral_fan: '#3157d0', brain_coral_fan: '#cf5ba0', bubble_coral_fan: '#a318a0', fire_coral_fan: '#a52530', horn_coral_fan: '#d8c23e', sea_pickle: '#6b7d2c',
  short_grass: '#6c9c3c', grass: '#6c9c3c', seagrass: '#2f7d3c', tall_seagrass: '#2f7d3c', kelp: '#3f8a2f', kelp_plant: '#3f8a2f',
  jungle_sapling: '#3f8a1f', acacia_sapling: '#6a7a22', dark_oak_sapling: '#3f6b1d', cherry_sapling: '#e8a4c4', mangrove_propagule: '#5f8a2f',
  wither_rose: '#2a2a1f', torchflower: '#e8952a' });
// newer woods and blocks, so schematics opened from 1.19+ worlds get their real colours
(`mangrove_planks:773636 mangrove_log:54432b stripped_mangrove_log:783a33 mangrove_leaves:4b7a25 mangrove_roots:4b3d26
muddy_mangrove_roots:463b2d cherry_planks:e2b2a8 cherry_log:36202e stripped_cherry_log:d79b95 cherry_leaves:e5acc6
bamboo_planks:c3ad53 bamboo_mosaic:bea64f bamboo_block:7f8d34 stripped_bamboo_block:c0a952 pale_oak_planks:e3d9d4
pale_oak_log:5a5550 stripped_pale_oak_log:f0e4df pale_oak_leaves:9a9b8d mud:3c393d packed_mud:8e6b50 mud_bricks:89684f
tuff_bricks:62675f polished_tuff:616863 chiseled_tuff:5c6159 reinforced_deepslate:52574f sculk:0d1e24
ochre_froglight:f5e9b5 verdant_froglight:e2f0d8 pearlescent_froglight:f0e1e5 resin_block:d9631a resin_bricks:ce5d17`)
  .split(/\s+/).forEach(tok => { if (!tok) return; const [k, v] = tok.split(':'); if (!BASE_HEX[k]) BASE_HEX[k] = '#' + v; });

const ORE_SPOTS = { coal_ore: '2a2a2a', deepslate_coal_ore: '2a2a2a', iron_ore: 'd8af93', deepslate_iron_ore: 'd8af93', copper_ore: 'e07a50', gold_ore: 'fcee4b', redstone_ore: 'b00a0a', lapis_ore: '1f4fb5', diamond_ore: '5decf5', emerald_ore: '17dd62' };

const WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'crimson', 'warped', 'mangrove', 'cherry', 'bamboo', 'pale_oak'];

// Resolve the "material" block a shaped block is made from (oak_stairs -> oak_planks).
function materialBase(n) {
  n = n.replace(/^waxed_/, '');
  const m = n.match(/^(.*?)_(stairs|slab|wall|fence_gate|fence|pressure_plate|button)$/);
  if (!m) return n;
  const b = m[1];
  const tries = [b, b + 's', b + '_planks', b + '_block', b.replace(/_brick$/, '_bricks'), b.replace(/_tile$/, '_tiles')];
  for (const t of tries) if (BASE_HEX[t]) return t;
  if (WOODS.includes(b)) return b + '_planks';
  return b;
}

function dyeOf(n) {
  for (const d of DYES) if (n.startsWith(d + '_')) return [d, n.slice(d.length + 1)];
  return null;
}

function colorOf(n) {
  n = n.replace(/^waxed_/, '');
  if (BASE_HEX[n]) return BASE_HEX[n];
  const dy = dyeOf(n);
  if (dy) {
    const [d, rest] = dy;
    if (/^(wool|carpet|bed|banner|wall_banner|candle|shulker_box)$/.test(rest)) return dyeHex('wool', d);
    if (rest === 'concrete') return dyeHex('concrete', d);
    if (rest === 'concrete_powder') { const c = hexToRgb(dyeHex('concrete', d)); return rgbToHex(c[0] * .8 + 50, c[1] * .8 + 50, c[2] * .8 + 50); }
    if (rest === 'terracotta') return dyeHex('terracotta', d);
    if (rest === 'glazed_terracotta') { const c = hexToRgb(dyeHex('terracotta', d)); return rgbToHex(c[0] * 1.2 + 20, c[1] * 1.2 + 20, c[2] * 1.2 + 20); }
    if (/^stained_glass(_pane)?$/.test(rest)) return dyeHex('glass', d);
  }
  if (n === 'terracotta') return '#985e43';
  if (n === 'glass_pane') return BASE_HEX.glass;
  const base = materialBase(n);
  if (base !== n && BASE_HEX[base]) return BASE_HEX[base];
  for (const w of WOODS) if (n.startsWith(w + '_')) return BASE_HEX[w + '_planks'];
  if (n.startsWith('potted_')) return BASE_HEX.flower_pot;
  if (/copper/.test(n)) return BASE_HEX.copper_block;
  if (/deepslate/.test(n)) return BASE_HEX.deepslate;
  if (/stone/.test(n)) return BASE_HEX.stone;
  const h = hashStr(n);
  return rgbToHex(80 + (h & 127), 80 + ((h >> 8) & 127), 80 + ((h >> 16) & 127));
}

function patternFor(n) {
  n = n.replace(/^waxed_/, '');
  if (/_planks$/.test(n)) return 'planks';
  if (/(stone_bricks|deepslate_bricks|blackstone_bricks|end_stone_bricks|prismarine_bricks|quartz_bricks)$/.test(n)) return 'stonebricks';
  if (/bricks$/.test(n)) return 'bricks';
  if (/tiles$/.test(n)) return 'tiles';
  if (/cobble/.test(n)) return 'cobble';
  if (/_ore$/.test(n)) return 'ore';
  if (/(wool|carpet|moss_block)$/.test(n)) return 'wool';
  if (/concrete_powder$/.test(n)) return 'grain';
  if (/concrete$/.test(n)) return 'flat';
  if (/glazed_terracotta$/.test(n)) return 'glazed';
  if (/terracotta$/.test(n)) return 'fine';
  if (/^(iron|gold|diamond|emerald|netherite|lapis|redstone|coal|raw_iron)_block$|copper/.test(n)) return 'metal';
  if (/^(sand|red_sand|gravel|dirt|coarse_dirt|rooted_dirt|soul_sand|soul_soil|clay|podzol|mycelium|netherrack|crimson_nylium|warped_nylium)$/.test(n)) return 'grain';
  if (/^(glowstone|sea_lantern|shroomlight|redstone_lamp|magma_block)$/.test(n)) return 'lamp';
  if (/^(ice|packed_ice|blue_ice)$/.test(n)) return 'ice';
  if (/glass/.test(n)) return 'glass';
  if (/leaves$|wart_block$/.test(n)) return 'leaves';
  if (/^(polished_|smooth_|cut_|chiseled_)|quartz_block|purpur_block|snow_block|calcite|bone_block/.test(n)) return 'polished';
  return 'noise';
}

function tileOf(n) { return patternFor(n) + ':' + colorOf(n).slice(1); }

const SPECIAL_TEX = {
  grass_block: { up: 'grass:6aa84f', side: 'grass_side:866043', down: 'grain:866043' },
  podzol: { up: 'grain:5b3f18', side: 'grain:866043', down: 'grain:866043' },
  mycelium: { up: 'grain:6f6265', side: 'grain:866043', down: 'grain:866043' },
  crimson_nylium: { up: 'grain:852121', side: 'grain:6f3534', down: 'grain:6f3534' },
  warped_nylium: { up: 'grain:2b7265', side: 'grain:6f3534', down: 'grain:6f3534' },
  dirt_path: { up: 'grain:94793f', side: 'grain:866043', down: 'grain:866043' },
  farmland: { up: 'farmland:51361f', side: 'grain:866043', down: 'grain:866043' },
  bookshelf: { up: 'planks:a2834f', down: 'planks:a2834f', side: 'books:a2834f' },
  crafting_table: { up: 'crafting_top:9c6b3c', side: 'crafting_side:8a6a40', down: 'planks:a2834f' },
  furnace: { up: 'polished:7d7d7d', down: 'polished:7d7d7d', side: 'cobble:7a7a7a', front: 'furnace_front:6f6f6f' },
  blast_furnace: { up: 'polished:646466', down: 'polished:646466', side: 'tiles:5a5a5c', front: 'blast_front:58585a' },
  smoker: { up: 'polished:5a4a3a', down: 'polished:5a4a3a', side: 'planks:6a4e33', front: 'smoker_front:5a4a3a' },
  chest: { up: 'chest_top:a0702e', down: 'chest_top:a0702e', side: 'chest_side:a0702e', front: 'chest_front:a0702e' },
  trapped_chest: { up: 'chest_top:a0702e', down: 'chest_top:a0702e', side: 'chest_side:a0702e', front: 'chest_front:a0702e' },
  ender_chest: { up: 'chest_top:1c3a3a', down: 'chest_top:1c3a3a', side: 'chest_side:173332', front: 'chest_front:173332' },
  barrel: { up: 'barrel_top:8a6438', down: 'barrel_top:8a6438', side: 'barrel_side:7a5a36' },
  hay_block: { up: 'hay_top:b0920e', down: 'hay_top:b0920e', side: 'hay:a68b0c' },
  pumpkin: { up: 'pumpkin_top:c47a12', down: 'pumpkin_top:c47a12', side: 'pumpkin:c47a12' },
  carved_pumpkin: { up: 'pumpkin_top:c47a12', down: 'pumpkin_top:c47a12', side: 'pumpkin:c47a12', front: 'jack:c47a12' },
  jack_o_lantern: { up: 'pumpkin_top:c47a12', down: 'pumpkin_top:c47a12', side: 'pumpkin:c47a12', front: 'jack_lit:c47a12' },
  melon: { up: 'melon_top:8a9a2a', down: 'melon_top:8a9a2a', side: 'melon:7a9a24' },
  jukebox: { up: 'jukebox_top:6b4a35', down: 'planks:6b4a35', side: 'planks:6b4a35' },
  note_block: { up: 'planks:6b4a35', down: 'planks:6b4a35', side: 'note:6b4a35' },
  enchanting_table: { up: 'enchant_top:9a2a2a', down: 'noise:1a1420', side: 'enchant_side:2a1f33' },
  cartography_table: { up: 'map:c9b37e', down: 'planks:6a4e33', side: 'planks:6a4e33' },
  fletching_table: { up: 'fletch_top:c5b27c', down: 'planks:c5b27c', side: 'planks:c5b27c' },
  smithing_table: { up: 'smith_top:3a3a44', down: 'planks:4a3a2c', side: 'planks:4a3a2c' },
  loom: { up: 'wool:d8c4a0', down: 'planks:9a7a4a', side: 'planks:9a7a4a' },
  composter: { up: 'composter_top:6a4e2a', down: 'planks:7a5a2e', side: 'planks:7a5a2e' },
  target: { up: 'target:e2ccb8', down: 'target:e2ccb8', side: 'target:e2ccb8' },
  quartz_pillar: { up: 'polished:ece6df', down: 'polished:ece6df', side: 'pillar:ebe6e0' },
  purpur_pillar: { up: 'polished:ab81ab', down: 'polished:ab81ab', side: 'pillar:ab81ab' },
  sandstone: { up: 'flat:dccf9e', down: 'grain:d8cb9b', side: 'sand_side:d8cb9b' },
  red_sandstone: { up: 'flat:b8661f', down: 'grain:b5621f', side: 'sand_side:b5621f' },
  chiseled_sandstone: { up: 'flat:dccf9e', down: 'flat:dccf9e', side: 'chisel:d8ca9b' },
  chiseled_stone_bricks: { up: 'chisel:787877', down: 'chisel:787877', side: 'chisel:787877' },
  chiseled_quartz_block: { up: 'polished:e7e2da', down: 'polished:e7e2da', side: 'chisel:e7e2da' },
  chiseled_polished_blackstone: { up: 'chisel:36313a', down: 'chisel:36313a', side: 'chisel:36313a' },
  basalt: { up: 'rings:5a5a5e', down: 'rings:5a5a5e', side: 'bark:515156' },
  polished_basalt: { up: 'polished:6a6a6c', down: 'polished:6a6a6c', side: 'pillar:646466' },
  respawn_anchor: { up: 'polished:4a2a7a', down: 'polished:2a1745', side: 'noise:2a1745' },
  crying_obsidian: { up: 'ore:22093e:8a3ae8', down: 'ore:22093e:8a3ae8', side: 'ore:22093e:8a3ae8' },
  tnt: { up: 'flat:c04030', down: 'flat:c04030', side: 'flat:c04030' },
  lodestone: { up: 'polished:8a8a8c', down: 'polished:8a8a8c', side: 'tiles:8a8a8c' },
  amethyst_block: { up: 'ice:8562be', down: 'ice:8562be', side: 'ice:8562be' },
  obsidian: { up: 'fine:15101f', down: 'fine:15101f', side: 'fine:15101f' },
};

/* ---------- render models ---------- */
// Coordinates in 1/16 of a block. Each box: {b:[x0,y0,z0,x1,y1,z1], t: tile or {up,down,north,...,side}}
function bx(x0, y0, z0, x1, y1, z1, t) { return { b: [x0, y0, z0, x1, y1, z1], t }; }

// Rotate a box defined for facing "north" to another horizontal facing (about the block centre).
function rotBox(box, facing) {
  if (!facing || facing === 'north' || facing === 'up' || facing === 'down') return box;
  const [x0, y0, z0, x1, y1, z1] = box.b;
  let a, b2;
  if (facing === 'south') { a = [16 - x1, 16 - z1]; b2 = [16 - x0, 16 - z0]; }
  else if (facing === 'east') { a = [16 - z1, x0]; b2 = [16 - z0, x1]; }
  else { a = [z0, 16 - x1]; b2 = [z1, 16 - x0]; } // west
  return { b: [Math.min(a[0], b2[0]), y0, Math.min(a[1], b2[1]), Math.max(a[0], b2[0]), y1, Math.max(a[1], b2[1])], t: box.t, layer: box.layer, emissive: box.emissive };
}

const MODEL_CACHE = new Map();
// layer: 0 opaque, 1 cutout, 2 translucent
function blockModel(st) {
  let m = MODEL_CACHE.get(st);
  if (!m) { m = compileModel(st); MODEL_CACHE.set(st, m); }
  return m;
}

const LIGHT_BLOCKS = /^(glowstone|sea_lantern|shroomlight|redstone_lamp|jack_o_lantern|beacon|magma_block|lantern|soul_lantern|torch|wall_torch|soul_torch|soul_wall_torch|end_rod|campfire|soul_campfire|candle|.*_candle)$/;
const CROSS_PLANTS = /^(sugar_cane|fern|poppy|dandelion|blue_orchid|allium|azure_bluet|red_tulip|orange_tulip|white_tulip|pink_tulip|oxeye_daisy|cornflower|lily_of_the_valley|sweet_berry_bush|dead_bush|red_mushroom|brown_mushroom|crimson_fungus|warped_fungus|crimson_roots|warped_roots|amethyst_cluster|oak_sapling|birch_sapling|spruce_sapling|jungle_sapling|acacia_sapling|dark_oak_sapling|cherry_sapling|mangrove_propagule|wither_rose|torchflower)$/;
// grass-like plants drawn as crossed blades; short_grass was called grass before Minecraft 1.20.3
const BLADE_PLANTS = /^(tall_grass|large_fern|short_grass|grass|seagrass|tall_seagrass|kelp|kelp_plant|(tube|brain|bubble|fire|horn)_coral(_fan)?|sea_pickle)$/;
const CROPS = /^(wheat|carrots|potatoes|beetroots|nether_wart)$/;

function cubeModel(n, layer, extra) {
  const sp = SPECIAL_TEX[n];
  const t = sp ? Object.assign({}, sp) : { all: tileOf(n) };
  return Object.assign({ kind: 'cube', layer, full: layer === 0, tex: t, emissive: LIGHT_BLOCKS.test(n), name: n }, extra || {});
}

function faceTex(tex, face, facing) {
  if (tex.all) return tex.all;
  if (face === 'up') return tex.up || tex.side;
  if (face === 'down') return tex.down || tex.up || tex.side;
  if (tex.front && facing && face === facing) return tex.front;
  return tex.side;
}

function compileModel(st) {
  const p = parseState(st);
  const n = shortName(p.name);
  const pr = p.props;
  if (n === 'air' || n === 'cave_air' || n === 'void_air') return { kind: 'air' };
  const mat = tileOf(materialBase(n));
  const em = LIGHT_BLOCKS.test(n);
  const M = (boxes, layer, extra) => Object.assign({ kind: 'boxes', layer: layer || 0, boxes, emissive: em, name: n }, extra || {});

  if (n === 'water') return { kind: 'cube', layer: 2, full: false, tex: { all: 'water:3f76e4' }, water: true, cullSame: true, name: n };
  if (n === 'lava') return { kind: 'cube', layer: 0, full: false, tex: { all: 'lamp:d45a12' }, emissive: true, cullSame: true, name: n };
  if (/glass$/.test(n) && !/pane/.test(n)) return cubeModel(n, 2, { cullSame: true, full: false });
  if (/leaves$/.test(n)) return cubeModel(n, 1, { full: false, cullSame: true });
  if (/^(ice)$/.test(n)) return cubeModel(n, 2, { cullSame: true, full: false });
  if (n === 'beacon') return M([bx(0, 0, 0, 16, 16, 16, 'glass:d6f4f2'), Object.assign(bx(3, 3, 3, 13, 13, 13, 'lamp:7ce5df'), { layer: 0, emissive: true })], 2);

  // slabs, stairs and other shaped families
  if (/_slab$/.test(n)) {
    if (pr.type === 'double') return cubeModel(materialBase(n), 0);
    return M([pr.type === 'top' ? bx(0, 8, 0, 16, 16, 16, mat) : bx(0, 0, 0, 16, 8, 16, mat)], 0, { slab: pr.type || 'bottom' });
  }
  if (/_stairs$/.test(n)) return M(stairBoxes(pr, mat), 0, { stairs: true });
  if (/_carpet$/.test(n)) return M([bx(0, 0, 0, 16, 1, 16, tileOf(n))]);
  if (n === 'dirt_path' || n === 'farmland') return M([bx(0, 0, 0, 16, 15, 16, SPECIAL_TEX[n])]);
  if (/_pressure_plate$/.test(n)) return M([bx(1, 0, 1, 15, 1, 15, mat)]);
  if (/_button$/.test(n)) {
    if (pr.face === 'floor') return M([bx(5, 0, 6, 11, 2, 10, mat)]);
    if (pr.face === 'ceiling') return M([bx(5, 14, 6, 11, 16, 10, mat)]);
    return M([rotBox(bx(5, 6, 14, 11, 10, 16, mat), pr.facing)]);
  }
  if (/(_stained_glass_pane|^glass_pane|^iron_bars)$/.test(n)) {
    const t = n === 'iron_bars' ? 'bars:6f7275' : 'glass:' + colorOf(n).slice(1);
    const boxes = [bx(7, 0, 7, 9, 16, 9, t)];
    if (pr.north === 'true') boxes.push(bx(7, 0, 0, 9, 16, 7, t));
    if (pr.south === 'true') boxes.push(bx(7, 0, 9, 9, 16, 16, t));
    if (pr.west === 'true') boxes.push(bx(0, 0, 7, 7, 16, 9, t));
    if (pr.east === 'true') boxes.push(bx(9, 0, 7, 16, 16, 9, t));
    return M(boxes, n === 'iron_bars' ? 1 : 2, { pane: true });
  }
  if (/_fence_gate$/.test(n)) {
    const b = [bx(0, 5, 7, 2, 16, 9, mat), bx(14, 5, 7, 16, 16, 9, mat)];
    if (pr.open !== 'true') b.push(bx(2, 6, 7, 14, 9, 9, mat), bx(2, 12, 7, 14, 15, 9, mat));
    return M(b.map(x => rotBox(x, pr.facing)));
  }
  if (/_fence$/.test(n)) {
    const b = [bx(6, 0, 6, 10, 16, 10, mat)];
    for (const d of HORIZ) if (pr[d] === 'true') {
      b.push(rotBox(bx(7, 6, 0, 9, 9, 6, mat), d), rotBox(bx(7, 12, 0, 9, 15, 6, mat), d));
    }
    return M(b, 0, { fence: true });
  }
  if (/_wall$/.test(n) && !/_(sign|banner|torch|head|skull)$/.test(n)) {
    const b = [];
    if (pr.up !== 'false') b.push(bx(4, 0, 4, 12, 16, 12, mat));
    for (const d of HORIZ) {
      const v = pr[d];
      if (v === 'low' || v === 'true') b.push(rotBox(bx(5, 0, 0, 11, 14, 8, mat), d));
      else if (v === 'tall') b.push(rotBox(bx(5, 0, 0, 11, 16, 8, mat), d));
    }
    if (!b.length) b.push(bx(4, 0, 4, 12, 16, 12, mat));
    return M(b, 0, { wallBlock: true });
  }
  if (/_door$/.test(n)) {
    let f = pr.facing || 'north';
    if (pr.open === 'true') f = pr.hinge === 'right' ? CCW[f] : CW[f];
    const t = n === 'iron_door' ? 'metal:c8c8c8' : 'door:' + colorOf(n).slice(1);
    return M([rotBox(bx(0, 0, 13, 16, 16, 16, t), f)], 1);
  }
  if (/_trapdoor$/.test(n)) {
    const t = n === 'iron_trapdoor' ? 'metal:c8c8c8' : 'trapdoor:' + colorOf(n).slice(1);
    if (pr.open === 'true') return M([rotBox(bx(0, 0, 13, 16, 16, 16, t), pr.facing)], 1);
    return M([pr.half === 'top' ? bx(0, 13, 0, 16, 16, 16, t) : bx(0, 0, 0, 16, 3, 16, t)], 1);
  }
  if (/_bed$/.test(n)) {
    const c = colorOf(n).slice(1);
    return M([bx(0, 3, 0, 16, 9, 16, { up: (pr.part === 'head' ? 'bedhead:' : 'wool:') + c, side: 'wool:' + c, down: 'planks:a2834f' }), bx(0, 0, 0, 16, 3, 16, 'planks:a2834f')]);
  }
  if (/_wall_sign$/.test(n)) return M([rotBox(bx(0, 4, 14, 16, 12, 16, mat.replace(/^\w+/, 'planks')), pr.facing)]);
  if (/_sign$/.test(n)) {
    const t = mat.replace(/^\w+/, 'planks');
    const r = (+pr.rotation || 0) % 16;
    const across = (r >= 2 && r < 6) || (r >= 10 && r < 14);
    return M([bx(7, 0, 7, 9, 9, 9, t), across ? bx(7, 9, 0, 9, 16, 16, t) : bx(0, 9, 7, 16, 16, 9, t)]);
  }
  if (/_wall_banner$/.test(n)) return M([rotBox(bx(1, 0, 14, 15, 16, 15.5, 'wool:' + colorOf(n).slice(1)), pr.facing)]);
  if (/_banner$/.test(n)) return M([bx(7, 0, 7, 9, 16, 9, 'planks:a2834f'), bx(1, 2, 7.5, 15, 15, 8.5, 'wool:' + colorOf(n).slice(1))]);
  if (/_candle$|^candle$/.test(n)) return M([bx(6, 0, 6, 10, 6, 10, 'wool:' + colorOf(n).slice(1)), Object.assign(bx(7, 6, 7, 9, 8, 9, 'lamp:ffd27a'), { emissive: true })]);
  if (/shulker_box$/.test(n)) { const c = colorOf(n).slice(1); return { kind: 'cube', layer: 0, full: true, tex: { up: 'polished:' + c, down: 'polished:' + c, side: 'shulker:' + c }, name: n }; }
  if (/^potted_/.test(n)) {
    const plant = n.slice(7);
    const pc = colorOf(plant).slice(1);
    return M([bx(5, 0, 5, 11, 6, 11, 'fine:7a4430')], 0, { cross: [{ t: 'flower:' + pc, y0: 4, y1: 14, inset: 4 }] });
  }
  if (CROPS.test(n)) {
    const age = +pr.age || 0;
    const ripe = n === 'nether_wart' ? age >= 3 : age >= 7 || (n === 'beetroots' && age >= 3);
    const c = n === 'wheat' ? (ripe ? 'c8a646' : '5aa02a') : colorOf(n).slice(1);
    const h = n === 'nether_wart' ? 10 : ripe ? 15 : 9;
    return M([], 1, { cross: [{ t: (n === 'wheat' ? 'crop:' : 'cropx:') + c, y0: 0, y1: h, inset: 0 }] });
  }
  if (BLADE_PLANTS.test(n)) return M([], 1, { cross: [{ t: 'blades:' + colorOf(n).slice(1), y0: 0, y1: /^(short_grass|grass|seagrass)$/.test(n) ? 12 : n === 'kelp' ? 14 : 16, inset: 0 }] });
  if (n === 'vine') {
    const t = 'leaves:' + colorOf(n).slice(1), b = [];
    if (pr.north === 'true') b.push(bx(0, 0, 0, 16, 16, 0.8, t));
    if (pr.south === 'true') b.push(bx(0, 0, 15.2, 16, 16, 16, t));
    if (pr.west === 'true') b.push(bx(0, 0, 0, 0.8, 16, 16, t));
    if (pr.east === 'true') b.push(bx(15.2, 0, 0, 16, 16, 16, t));
    if (pr.up === 'true' || !b.length) b.push(bx(0, 15.2, 0, 16, 16, 16, t));
    return M(b, 1);
  }
  if (n === 'pointed_dripstone') {
    // stalagmites point up, stalactites down; the base end is the thick one
    const t = 'noise:' + colorOf(n).slice(1), down = pr.vertical_direction === 'down';
    const th = pr.thickness === 'base' ? [[3, 0, 16]] : pr.thickness === 'middle' ? [[4, 0, 16]] : pr.thickness === 'frustum' ? [[4, 0, 9], [5, 9, 16]] : [[5, 0, 6], [6, 6, 11], [7, 11, 15]];
    return M(th.map(([i, a, b2]) => down ? bx(i, 16 - b2, i, 16 - i, 16 - a, 16 - i, t) : bx(i, a, i, 16 - i, b2, 16 - i, t)));
  }
  if (CROSS_PLANTS.test(n)) return M([], 1, { cross: [{ t: (n === 'sugar_cane' ? 'cane:' : 'flower:') + colorOf(n).slice(1), y0: 0, y1: n === 'sugar_cane' ? 16 : 13, inset: 0 }] });
  if (n === 'lily_pad') return M([bx(0, 0, 0, 16, 1.5, 16, 'lily:2a7a2a')], 1);
  if (n === 'snow') return M([bx(0, 0, 0, 16, 2 * (+pr.layers || 1), 16, 'polished:f6fbfb')]);
  if (n === 'azalea' || n === 'flowering_azalea') return M([bx(1, 4, 1, 15, 16, 15, 'leaves:' + colorOf(n).slice(1)), bx(7, 0, 7, 9, 4, 9, 'bark:6d5532')], 1);

  // torches, lanterns, chains, rods
  if (n === 'torch' || n === 'soul_torch') return M([bx(7, 0, 7, 9, 8, 9, 'bark:7a5a30'), Object.assign(bx(7, 8, 7, 9, 10, 9, 'lamp:' + (n === 'torch' ? 'ffd27a' : '7fe3ff')), { emissive: true })]);
  if (n === 'wall_torch' || n === 'soul_wall_torch') {
    const lt = 'lamp:' + (n === 'wall_torch' ? 'ffd27a' : '7fe3ff');
    return M([rotBox(bx(7, 3, 11, 9, 11, 13, 'bark:7a5a30'), pr.facing), Object.assign(rotBox(bx(7, 11, 10, 9, 13, 12, lt), pr.facing), { emissive: true })]);
  }
  if (n === 'lantern' || n === 'soul_lantern') {
    const glow = 'lamp:' + (n === 'lantern' ? 'ffcf6a' : '7fe3ff');
    if (pr.hanging === 'true') return M([Object.assign(bx(5, 1, 5, 11, 8, 11, glow), { emissive: true }), bx(6, 8, 6, 10, 10, 10, 'metal:3a3a42'), bx(7, 10, 7, 9, 16, 9, 'metal:2f343d')]);
    return M([Object.assign(bx(5, 0, 5, 11, 7, 11, glow), { emissive: true }), bx(6, 7, 6, 10, 9, 10, 'metal:3a3a42')]);
  }
  if (n === 'chain') {
    if (pr.axis === 'x') return M([bx(0, 6.5, 6.5, 16, 9.5, 9.5, 'metal:2f343d')]);
    if (pr.axis === 'z') return M([bx(6.5, 6.5, 0, 9.5, 9.5, 16, 'metal:2f343d')]);
    return M([bx(6.5, 0, 6.5, 9.5, 16, 9.5, 'metal:2f343d')]);
  }
  if (n === 'end_rod' || n === 'lightning_rod') {
    const t = n === 'end_rod' ? 'lamp:f0eadc' : 'metal:c06c50';
    const f = pr.facing || 'up';
    if (f === 'up' || f === 'down') return M([Object.assign(bx(7, 0, 7, 9, 16, 9, t), { emissive: n === 'end_rod' })]);
    return M([Object.assign(rotBox(bx(7, 7, 0, 9, 9, 16, t), f), { emissive: n === 'end_rod' })]);
  }
  if (n === 'campfire' || n === 'soul_campfire') {
    const fire = n === 'campfire' ? 'lamp:ffa030' : 'lamp:7fe3ff';
    return M([bx(1, 0, 1, 15, 4, 15, 'bark:6a4a2a')], 0, { cross: pr.lit === 'false' ? [] : [{ t: 'flame:' + fire.slice(5), y0: 3, y1: 12, inset: 2, emissive: true }] });
  }
  if (n === 'ladder') return M([rotBox(bx(0, 0, 14.5, 16, 16, 16, 'ladder:9a7a4a'), pr.facing)], 1);

  // furniture / workstations
  if (/chest$/.test(n)) {
    const sp = SPECIAL_TEX[n] || SPECIAL_TEX.chest;
    let x0 = 1, x1 = 15, z0 = 1, z1 = 15;
    const f = pr.facing || 'north';
    const partner = pr.type === 'left' ? CW[f] : pr.type === 'right' ? CCW[f] : null;
    if (partner === 'east') x1 = 16; if (partner === 'west') x0 = 0; if (partner === 'south') z1 = 16; if (partner === 'north') z0 = 0;
    const t = { up: sp.up, down: sp.down, side: sp.side };
    t[f] = sp.front;
    return M([bx(x0, 0, z0, x1, 14, z1, t)]);
  }
  if (n === 'hopper') {
    const b = [bx(0, 10, 0, 16, 16, 16, 'metal:3d3d3f'), bx(4, 4, 4, 12, 10, 12, 'metal:3d3d3f')];
    const f = pr.facing || 'down';
    b.push(f === 'down' ? bx(6, 0, 6, 10, 4, 10, 'metal:3d3d3f') : rotBox(bx(6, 4, 0, 10, 8, 4, 'metal:3d3d3f'), f));
    return M(b);
  }
  if (n === 'cauldron' || n === 'water_cauldron') {
    const t = 'metal:3b3b3d';
    const b = [bx(0, 3, 0, 16, 16, 2, t), bx(0, 3, 14, 16, 16, 16, t), bx(0, 3, 2, 2, 16, 14, t), bx(14, 3, 2, 16, 16, 14, t), bx(2, 3, 2, 14, 4, 14, t),
      bx(0, 0, 0, 4, 3, 4, t), bx(12, 0, 0, 16, 3, 4, t), bx(0, 0, 12, 4, 3, 16, t), bx(12, 0, 12, 16, 3, 16, t)];
    if (n === 'water_cauldron') b.push(Object.assign(bx(2, 4, 2, 14, 6 + 3 * (+pr.level || 3), 14, 'water:3f76e4'), { layer: 2 }));
    return M(b);
  }
  if (n === 'enchanting_table') return M([bx(0, 0, 0, 16, 12, 16, SPECIAL_TEX.enchanting_table)]);
  if (n === 'brewing_stand') return M([bx(1, 0, 1, 15, 2, 15, 'polished:6a6a6a'), bx(7, 2, 7, 9, 14, 9, 'lamp:e0c060'), bx(3, 6, 3, 13, 9, 13, 'glass:b0d0e0')], 0);
  if (/anvil$/.test(n)) {
    const f = pr.facing || 'north';
    const b = [bx(2, 0, 2, 14, 4, 14, 'metal:444446'), bx(4, 4, 6, 12, 10, 10, 'metal:444446'), bx(0, 10, 3, 16, 16, 13, 'metal:4a4a4c')];
    return M(b.map(x => rotBox(x, f === 'east' || f === 'west' ? 'east' : 'north')));
  }
  if (n === 'grindstone') {
    const f = pr.facing || 'north';
    return M([bx(2, 0, 6, 4, 8, 10, 'planks:6a4e33'), bx(12, 0, 6, 14, 8, 10, 'planks:6a4e33'), bx(4, 4, 2, 12, 16, 14, 'polished:8c8c8c')].map(x => rotBox(x, f)));
  }
  if (n === 'stonecutter') return M([bx(0, 0, 0, 16, 9, 16, { up: 'metal:9a9a9a', side: 'polished:7d7d7d' }), bx(1, 9, 7.5, 15, 16, 8.5, 'metal:c0c0c0')]);
  if (n === 'lectern') return M([bx(0, 0, 0, 16, 2, 16, 'planks:a2834f'), bx(4, 2, 4, 12, 13, 12, 'planks:8a6a3f'), bx(0, 12, 1, 16, 15, 15, 'planks:a2834f')]);
  if (n === 'cake') return M([bx(1, 0, 1, 15, 8, 15, { up: 'flat:f6efe8', side: 'cake:e8d8c8', down: 'flat:b07a4a' })]);
  if (n === 'flower_pot') return M([bx(5, 0, 5, 11, 6, 11, 'fine:7a4430')]);
  if (n === 'daylight_detector') return M([bx(0, 0, 0, 16, 6, 16, { up: 'solar:2a3a5a', side: 'planks:bca88a' })]);
  if (n === 'bell') return M([bx(4, 4, 4, 12, 13, 12, 'metal:f0c040'), bx(7, 13, 7, 9, 16, 9, 'metal:3a3a3a')]);
  if (n === 'composter') return cubeModel('composter', 0);

  // full cubes
  if (/_log$|_stem$|_wood$|_hyphae$/.test(n)) {
    const side = (n.startsWith('stripped_') ? 'bark2:' : 'bark:') + colorOf(n).slice(1);
    const plank = n.replace(/^stripped_/, '').replace(/_(log|wood)$/, '_planks').replace(/_(stem|hyphae)$/, '_planks');
    const top = /_wood$|_hyphae$/.test(n) ? side : 'rings:' + (BASE_HEX[plank] || colorOf(n)).slice(1);
    return { kind: 'cube', layer: 0, full: true, tex: { up: top, down: top, side }, axis: pr.axis || 'y', name: n };
  }
  const cm = cubeModel(n, 0);
  if (/_ore$/.test(n)) cm.tex = { all: 'ore:' + colorOf(n).slice(1) + ':' + (ORE_SPOTS[n] || 'ffffff') };
  if (pr.axis && SPECIAL_TEX[n]) cm.axis = pr.axis;
  return cm;
}

// Stairs geometry including inner/outer corner shapes.
function stairBoxes(pr, t) {
  const top = pr.half === 'top';
  const f = pr.facing || 'north';
  const shape = pr.shape || 'straight';
  const base = top ? bx(0, 8, 0, 16, 16, 16, t) : bx(0, 0, 0, 16, 8, 16, t);
  const y0 = top ? 0 : 8, y1 = top ? 8 : 16;
  // quarter boxes keyed by (front/back half, left/right half) relative to facing north
  // facing north: the "step" (tall part) is at the north half (z 0..8).
  const q = (zh, xh) => bx(xh === 'w' ? 0 : 8, y0, zh === 'n' ? 0 : 8, xh === 'w' ? 8 : 16, y1, zh === 'n' ? 8 : 16, t);
  let parts;
  if (shape === 'straight') parts = [bx(0, y0, 0, 16, y1, 8, t)];
  else if (shape === 'outer_left') parts = [q('n', 'w')];
  else if (shape === 'outer_right') parts = [q('n', 'e')];
  else if (shape === 'inner_left') parts = [bx(0, y0, 0, 16, y1, 8, t), q('s', 'w')];
  else parts = [bx(0, y0, 0, 16, y1, 8, t), q('s', 'e')];
  return [base].concat(parts.map(p => rotBox(p, f)));
}

/* ---------- connection helpers used by the generator's finishing pass ---------- */
function isFullSolid(st) {
  const m = blockModel(st);
  return m.kind === 'cube' && !m.water && m.layer !== 2 || (m.kind === 'cube' && /glass$/.test(m.name || ''));
}

/* ---------- material list: block state -> items ---------- */
function itemsFor(st) {
  const p = parseState(st);
  const n = shortName(p.name);
  const pr = p.props;
  if (/^(air|cave_air|void_air|nether_portal|fire|soul_fire|piston_head|moving_piston|bubble_column)$/.test(n)) return [];
  if (/_bed$/.test(n)) return pr.part === 'head' ? [] : [[n, 1]];
  if (/_door$/.test(n)) return pr.half === 'upper' ? [] : [[n, 1]];
  if (pr.half === 'upper' && /^(tall_grass|large_fern|sunflower|lilac|rose_bush|peony)$/.test(n)) return [];
  if (n === 'tall_seagrass') return pr.half === 'upper' ? [] : [['seagrass', 1]];
  if (n === 'kelp_plant') return [['kelp', 1]];
  if (/_slab$/.test(n)) return [[n, pr.type === 'double' ? 2 : 1]];
  if (n === 'wall_torch') return [['torch', 1]];
  if (n === 'soul_wall_torch') return [['soul_torch', 1]];
  if (/_wall_sign$/.test(n)) return [[n.replace('_wall_sign', '_sign'), 1]];
  if (/_wall_banner$/.test(n)) return [[n.replace('_wall_banner', '_banner'), 1]];
  if (n === 'water') return pr.level && pr.level !== '0' ? [] : [['water_bucket', 1]];
  if (n === 'lava') return pr.level && pr.level !== '0' ? [] : [['lava_bucket', 1]];
  if (n === 'farmland') return [['dirt', 1]];
  if (n === 'wheat') return [['wheat_seeds', 1]];
  if (n === 'carrots') return [['carrot', 1]];
  if (n === 'potatoes') return [['potato', 1]];
  if (n === 'beetroots') return [['beetroot_seeds', 1]];
  if (n === 'water_cauldron') return [['cauldron', 1], ['water_bucket', 1]];
  if (n.startsWith('potted_')) return [['flower_pot', 1], [n.slice(7), 1]];
  if (/candle$/.test(n)) return [[n, +pr.candles || 1]];
  if (n === 'snow') return [['snow', +pr.layers || 1]];
  return [[n, 1]];
}
