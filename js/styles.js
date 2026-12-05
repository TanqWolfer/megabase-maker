/* Megabase Maker - architecture styles, settings (where the base stands), sizes, room options and concept presets.
 * Every block named here exists in Minecraft 1.18 and newer. A palette value is a block name or a weighted mix [[name, weight], ...]. */
'use strict';

const DEEP_MIX = [['deepslate_bricks', 58], ['cracked_deepslate_bricks', 12], ['deepslate_tiles', 10], ['cobbled_deepslate', 12], ['polished_deepslate', 8]];
const STONE_MIX = [['stone_bricks', 68], ['mossy_stone_bricks', 14], ['cracked_stone_bricks', 12], ['andesite', 6]];
const COBBLE_MIX = [['cobblestone', 66], ['mossy_cobblestone', 18], ['andesite', 10], ['stone', 6]];
const FOUND_MIX = [['cobblestone', 40], ['mossy_cobblestone', 22], ['stone', 18], ['andesite', 12], ['tuff', 8]];

const STYLES = {
  modern: {
    name: 'Elegant modern', short: 'Modern',
    blurb: 'White volumes stacked at offset levels, deep cantilevered roofs, walls of glass, warm timber and water terraces.',
    swatch: ['#e8ebe8', '#3a3d42', '#9fc9d8'],
    window: 'band', tower: 'square', bridge: 'glass', perimeter: 'glass', lamp: 'bollard', bay: 6, jetty: false, overgrowth: 0.05,
    roofs: { hall: 'flat', wing: 'flat', small: 'flat', tower: 'deck' }, cantilever: true, pool: true, wingScale: 1.1,
    names: { hall: 'Gallery Storage Hall', landmark: 'Sky Tower', keep: 'Residence', workshop: 'Studio Workshop', arcane: 'Library Pavilion', trade: 'Trading Atrium', green: 'Glass Conservatory', portal: 'Portal Court', vault: 'Vault', tower: 'Lookout', gate: 'Entrance Pavilion', annex: 'Overflow Storage', smelt: 'Utility Wing', guest: 'Guest Suites', farm: 'Mob Farm' },
    P: {
      wall: 'white_concrete', wall2: 'white_concrete', clad: 'stripped_spruce_wood', frame: 'gray_concrete', tframe: 'gray_concrete', beam: 'smooth_quartz',
      trim: 'smooth_quartz', trimStairs: 'smooth_quartz_stairs', trimSlab: 'smooth_quartz_slab', plinth: 'polished_deepslate',
      found: [['polished_andesite', 60], ['smooth_stone', 40]], retain: [['polished_andesite', 70], ['smooth_stone', 30]],
      roof: 'smooth_quartz', roofStairs: 'smooth_quartz_stairs', roofSlab: 'smooth_quartz_slab',
      floor: 'birch_planks', floor2: 'smooth_quartz', inner: 'white_concrete', glass: 'glass_pane', glassBlock: 'glass', rail: 'glass_pane',
      fence: 'dark_oak_fence', wallBlock: 'polished_blackstone_wall', wood: 'dark_oak', lantern: 'lantern', light: 'sea_lantern', accent: 'gray_concrete',
      path: [['smooth_stone', 70], ['polished_andesite', 30]], plaza: [['smooth_quartz', 55], ['polished_diorite', 45]], road: 'polished_andesite',
      carpet: 'light_gray_carpet', bed: 'white', banner: 'white', hedge: 'birch_leaves', trees: ['birch', 'azalea', 'birch'],
      flowers: ['white_tulip', 'allium', 'blue_orchid', 'lily_of_the_valley', 'oxeye_daisy', 'azure_bluet'],
    },
  },
  fantasy: {
    name: 'Dark fantasy', short: 'Fantasy',
    blurb: 'Deepslate halls with jettied timber floors, steep tile roofs, round towers with cone spires, curtain walls and lanterns.',
    swatch: ['#46464a', '#2a2a2c', '#c98a3c'],
    window: 'arched', tower: 'round', bridge: 'stone', perimeter: 'curtain', lamp: 'hanging', bay: 5, jetty: true, overgrowth: 0.18,
    roofs: { hall: 'steep', wing: 'steep', small: 'steep', tower: 'cone' }, buttress: true,
    names: { hall: 'Great Storage Hall', landmark: 'The Spire', keep: 'The Keep', workshop: 'Smithy', arcane: 'Arcane Tower', trade: 'Merchant Row', green: 'Glasshouse', portal: 'Portal Shrine', vault: 'Treasury', tower: 'Watchtower', gate: 'Gatehouse', annex: 'Undercroft Stores', smelt: 'Forge Hall', guest: 'Guest Hall', farm: 'Grinder Tower' },
    P: {
      wall: DEEP_MIX, wall2: 'spruce_planks', frame: 'polished_deepslate', tframe: 'dark_oak_log', beam: 'stripped_dark_oak_log',
      trim: 'polished_blackstone', trimStairs: 'polished_blackstone_stairs', trimSlab: 'polished_blackstone_slab', plinth: 'cobbled_deepslate',
      found: [['cobbled_deepslate', 45], ['cobblestone', 20], ['mossy_cobblestone', 15], ['tuff', 12], ['deepslate_bricks', 8]],
      retain: [['cobbled_deepslate', 40], ['deepslate_bricks', 30], ['mossy_cobblestone', 15], ['cobblestone', 15]],
      roof: 'deepslate_tiles', roofStairs: 'deepslate_tile_stairs', roofSlab: 'deepslate_tile_slab',
      floor: 'dark_oak_planks', floor2: 'polished_deepslate', inner: 'spruce_planks', glass: 'gray_stained_glass_pane', glassBlock: 'gray_stained_glass', rail: 'deepslate_brick_wall',
      fence: 'dark_oak_fence', wallBlock: 'deepslate_brick_wall', wood: 'dark_oak', lantern: 'lantern', light: 'glowstone', accent: 'chiseled_deepslate',
      path: [['cobblestone', 45], ['gravel', 25], ['cobbled_deepslate', 20], ['coarse_dirt', 10]], plaza: [['cobbled_deepslate', 45], ['polished_deepslate', 30], ['deepslate_tiles', 25]], road: 'cobblestone',
      carpet: 'red_carpet', bed: 'red', banner: 'red', hedge: 'dark_oak_leaves', trees: ['spruce', 'dark_oak', 'spruce'],
      flowers: ['poppy', 'fern', 'allium', 'lily_of_the_valley', 'fern'],
    },
  },
  organic: {
    name: 'Nature-integrated', short: 'Organic',
    blurb: 'Mossy stone and spruce timber, living roofs, a giant tree at the heart, curving paths, gardens and water everywhere.',
    swatch: ['#6e7a62', '#4f6b2a', '#735531'],
    window: 'small', tower: 'round', bridge: 'rope', perimeter: 'hedge', lamp: 'post', bay: 4, jetty: true, overgrowth: 0.55,
    roofs: { hall: 'gambrel', wing: 'steep', small: 'steep', tower: 'cone' },
    names: { hall: 'Longhouse Stores', landmark: 'The Great Tree', keep: 'Hearth House', workshop: 'Craft Barn', arcane: 'Canopy Study', trade: 'Market Hall', green: 'Greenhouse', portal: 'Portal Grove', vault: 'Root Vault', tower: 'Lookout', gate: 'Gate Lodge', annex: 'Granary', smelt: 'Kiln House', guest: 'Guest Cottage', farm: 'Mob Farm' },
    P: {
      wall: COBBLE_MIX.concat([['mossy_stone_bricks', 14]]), wall2: 'spruce_planks', frame: 'spruce_log', tframe: 'spruce_log', beam: 'stripped_spruce_log',
      trim: 'spruce_planks', trimStairs: 'spruce_stairs', trimSlab: 'spruce_slab', plinth: 'mossy_cobblestone',
      found: FOUND_MIX, retain: [['mossy_cobblestone', 40], ['cobblestone', 35], ['mossy_stone_bricks', 25]],
      roof: 'spruce_planks', roofStairs: 'spruce_stairs', roofSlab: 'spruce_slab', roofAlt: 'mossy_cobblestone', roofAltStairs: 'mossy_cobblestone_stairs', roofAltSlab: 'mossy_cobblestone_slab',
      floor: 'spruce_planks', floor2: 'oak_planks', inner: 'spruce_planks', glass: 'glass_pane', glassBlock: 'glass', rail: 'spruce_fence',
      fence: 'spruce_fence', wallBlock: 'mossy_cobblestone_wall', wood: 'spruce', lantern: 'lantern', light: 'shroomlight', accent: 'moss_block',
      path: [['dirt_path', 55], ['coarse_dirt', 15], ['rooted_dirt', 10], ['gravel', 12], ['mossy_cobblestone', 8]], plaza: [['mossy_stone_bricks', 35], ['stone_bricks', 25], ['mossy_cobblestone', 25], ['moss_block', 15]], road: 'dirt_path',
      carpet: 'green_carpet', bed: 'green', banner: 'green', hedge: 'azalea_leaves', trees: ['oak', 'birch', 'azalea', 'oak', 'spruce'],
      flowers: ['poppy', 'dandelion', 'cornflower', 'oxeye_daisy', 'azure_bluet', 'allium', 'fern', 'red_tulip', 'lily_of_the_valley'],
    },
  },
  industrial: {
    name: 'Industrial', short: 'Industrial',
    blurb: 'Brick and copper works with sawtooth roofs, smokestacks, a water tower, catwalks, rail lines and paved yards.',
    swatch: ['#966153', '#6c9e6b', '#3a3a3e'],
    window: 'grid', tower: 'square', bridge: 'catwalk', perimeter: 'fence', lamp: 'street', bay: 6, jetty: false, overgrowth: 0.06,
    roofs: { hall: 'sawtooth', wing: 'sawtooth', small: 'gable', tower: 'flat' }, grid: true, wingScale: 1.06,
    names: { hall: 'Central Warehouse', landmark: 'The Stacks', keep: 'Quarters', workshop: 'Foundry', arcane: 'Laboratory', trade: 'Exchange', green: 'Hydroponics', portal: 'Portal Gate', vault: 'Strongroom', tower: 'Signal Tower', gate: 'Gatehouse', annex: 'Bulk Depot', smelt: 'Smelting Works', guest: 'Bunkhouse', farm: 'Mob Grinder' },
    P: {
      wall: [['bricks', 92], ['granite', 4], ['polished_granite', 4]], wall2: 'bricks', clad: 'light_gray_concrete', frame: 'bricks', tframe: 'bricks', beam: 'smooth_stone',
      trim: 'stone_bricks', trimStairs: 'stone_brick_stairs', trimSlab: 'smooth_stone_slab', plinth: 'stone_bricks',
      found: [['stone_bricks', 45], ['andesite', 25], ['cobblestone', 20], ['stone', 10]], retain: [['stone_bricks', 60], ['andesite', 20], ['cracked_stone_bricks', 20]],
      roof: 'waxed_weathered_cut_copper', roofStairs: 'waxed_weathered_cut_copper_stairs', roofSlab: 'waxed_weathered_cut_copper_slab',
      roofAlt: 'deepslate_tiles', roofAltStairs: 'deepslate_tile_stairs', roofAltSlab: 'deepslate_tile_slab',
      floor: 'smooth_stone', floor2: 'polished_andesite', inner: 'light_gray_concrete', glass: 'glass_pane', glassBlock: 'glass', rail: 'iron_bars',
      fence: 'iron_bars', wallBlock: 'brick_wall', wood: 'spruce', lantern: 'lantern', light: 'sea_lantern', accent: 'iron_block',
      path: [['polished_andesite', 70], ['andesite', 30]], plaza: [['smooth_stone', 60], ['polished_andesite', 40]], road: [['gray_concrete', 85], ['andesite', 15]],
      carpet: 'gray_carpet', bed: 'blue', banner: 'blue', hedge: 'oak_leaves', trees: ['oak', 'birch'],
      flowers: ['dandelion', 'poppy', 'oxeye_daisy'],
    },
  },
  evolving: {
    name: 'Grown over time', short: 'Evolving',
    blurb: 'A cobble starter house that kept growing: stone-age wings, a deepslate and copper middle era and a quartz endgame tower.',
    swatch: ['#7a7a7a', '#a2834f', '#ece6df'],
    window: 'tall', tower: 'square', bridge: 'covered', perimeter: 'mixed', lamp: 'post', bay: 5, jetty: false, overgrowth: 0.3,
    roofs: { hall: 'steep', wing: 'gable', small: 'gable', tower: 'spire' },
    names: { hall: 'The Big Storage Hall', landmark: 'Endgame Tower', keep: 'Starter House', workshop: 'First Forge', arcane: 'Enchanting Tower', trade: 'Trading Post', green: 'Greenhouse', portal: 'Portal Hut', vault: 'Loot Room', tower: 'Old Lookout', gate: 'Front Gate', annex: 'Overflow Barn', smelt: 'Furnace House', guest: 'Guest House', farm: 'Mob Farm' },
    eras: [
      { window: 'small', P: { wall: COBBLE_MIX, wall2: 'oak_planks', frame: 'oak_log', tframe: 'oak_log', beam: 'stripped_oak_log', trim: 'oak_planks', trimStairs: 'oak_stairs', trimSlab: 'oak_slab', plinth: 'cobblestone',
        roof: 'oak_planks', roofStairs: 'oak_stairs', roofSlab: 'oak_slab', floor: 'oak_planks', floor2: 'cobblestone', inner: 'oak_planks', glass: 'glass_pane', fence: 'oak_fence', wallBlock: 'cobblestone_wall', wood: 'oak', light: 'glowstone', carpet: 'brown_carpet', rail: 'oak_fence' } },
      { window: 'tall', P: { wall: STONE_MIX, wall2: 'spruce_planks', frame: 'spruce_log', tframe: 'spruce_log', beam: 'stripped_spruce_log', trim: 'stone_bricks', trimStairs: 'stone_brick_stairs', trimSlab: 'stone_brick_slab', plinth: 'cobblestone',
        roof: 'spruce_planks', roofStairs: 'spruce_stairs', roofSlab: 'spruce_slab', floor: 'spruce_planks', floor2: 'stone_bricks', inner: 'spruce_planks', glass: 'glass_pane', fence: 'spruce_fence', wallBlock: 'stone_brick_wall', wood: 'spruce', light: 'glowstone', carpet: 'red_carpet', rail: 'stone_brick_wall' } },
      { window: 'arched', P: { wall: DEEP_MIX, wall2: 'dark_oak_planks', frame: 'polished_deepslate', tframe: 'dark_oak_log', beam: 'stripped_dark_oak_log', trim: 'polished_deepslate', trimStairs: 'polished_deepslate_stairs', trimSlab: 'polished_deepslate_slab', plinth: 'cobbled_deepslate',
        roof: 'waxed_exposed_cut_copper', roofStairs: 'waxed_exposed_cut_copper_stairs', roofSlab: 'waxed_exposed_cut_copper_slab', floor: 'dark_oak_planks', floor2: 'polished_deepslate', inner: 'dark_oak_planks', glass: 'glass_pane', fence: 'dark_oak_fence', wallBlock: 'polished_deepslate_wall', wood: 'dark_oak', light: 'shroomlight', carpet: 'cyan_carpet', rail: 'polished_deepslate_wall' } },
      { window: 'tall', P: { wall: [['quartz_bricks', 70], ['smooth_quartz', 30]], wall2: 'quartz_bricks', frame: 'quartz_pillar', tframe: 'quartz_pillar', beam: 'smooth_quartz', trim: 'smooth_quartz', trimStairs: 'smooth_quartz_stairs', trimSlab: 'smooth_quartz_slab', plinth: 'polished_blackstone_bricks',
        roof: 'dark_prismarine', roofStairs: 'dark_prismarine_stairs', roofSlab: 'dark_prismarine_slab', floor: 'birch_planks', floor2: 'smooth_quartz', inner: 'quartz_bricks', glass: 'light_blue_stained_glass_pane', fence: 'birch_fence', wallBlock: 'polished_blackstone_wall', wood: 'birch', light: 'sea_lantern', carpet: 'light_blue_carpet', rail: 'polished_blackstone_wall' } },
    ],
    P: {
      wall: STONE_MIX, wall2: 'spruce_planks', frame: 'spruce_log', tframe: 'spruce_log', beam: 'stripped_spruce_log',
      trim: 'stone_bricks', trimStairs: 'stone_brick_stairs', trimSlab: 'stone_brick_slab', plinth: 'cobblestone',
      found: FOUND_MIX, retain: [['cobblestone', 40], ['stone_bricks', 30], ['mossy_cobblestone', 30]],
      roof: 'spruce_planks', roofStairs: 'spruce_stairs', roofSlab: 'spruce_slab',
      floor: 'spruce_planks', floor2: 'stone_bricks', inner: 'spruce_planks', glass: 'glass_pane', glassBlock: 'glass', rail: 'spruce_fence',
      fence: 'spruce_fence', wallBlock: 'cobblestone_wall', wood: 'spruce', lantern: 'lantern', light: 'glowstone', accent: 'polished_andesite',
      path: [['dirt_path', 50], ['gravel', 25], ['coarse_dirt', 15], ['cobblestone', 10]], plaza: [['cobblestone', 40], ['stone_bricks', 30], ['gravel', 15], ['andesite', 15]], road: 'gravel',
      carpet: 'red_carpet', bed: 'red', banner: 'orange', hedge: 'oak_leaves', trees: ['oak', 'birch', 'spruce', 'oak'],
      flowers: ['poppy', 'dandelion', 'cornflower', 'oxeye_daisy', 'azure_bluet'],
    },
  },
};

const SETTINGS = {
  hills: { name: 'Rolling hills', blurb: 'Grassy hills with a river valley.', icon: 'hills' },
  lake: { name: 'Lakeside', blurb: 'A lake with an island, shallows and a wooded shore.', icon: 'lake' },
  cliff: { name: 'Mountain cliff', blurb: 'A steep mountain face, built up in terraces.', icon: 'cliff' },
  sky: { name: 'Sky islands', blurb: 'Floating islands linked by bridges.', icon: 'sky' },
  cave: { name: 'Cave palace', blurb: 'A huge lit cavern under the ground.', icon: 'cave' },
};

// site: footprint of the whole build area; hall: storage hall size (width x length); wings: buildings around it, scaled by
// `scale` with `extraFloors` more storeys; towers: lookouts; outdoor: farm and garden plots; wall: outer wall height
const BASE_SIZES = {
  medium: { label: 'Medium', hint: 'about 55k to 170k blocks', site: 140, hallW: 23, hallL: 37, wings: 5, scale: 1, extraFloors: 0, towers: 1, outdoor: 4, landmarkH: 36, wall: 7, lmR: 4 },
  large: { label: 'Large', hint: 'about 100k to 300k blocks', site: 196, hallW: 29, hallL: 53, wings: 9, scale: 1.4, extraFloors: 1, towers: 3, outdoor: 6, landmarkH: 50, wall: 9, lmR: 5 },
  massive: { label: 'Massive', hint: 'about 200k to 1M blocks', site: 288, hallW: 37, hallL: 77, wings: 16, scale: 1.75, extraFloors: 2, towers: 5, outdoor: 9, landmarkH: 66, wall: 11, lmR: 6 },
  colossal: { label: 'Colossal', hint: 'about 1M to 3M blocks', site: 288, hallW: 37, hallL: 77, wings: 16, scale: 1.75, extraFloors: 2, towers: 5, outdoor: 9, landmarkH: 66, wall: 11, lmR: 6 },
};

const BASE_FEATURES = {
  smelter: 'Auto smelter', workshop: 'Workshop & forge', enchanting: 'Enchanting room', brewing: 'Brewing lab', library: 'Library',
  kitchen: 'Kitchen & dining', bedrooms: 'Bedrooms', trading: 'Villager trading hall', portal: 'Nether portal', vault: 'Treasure vault',
  greenhouse: 'Indoor farm', farms: 'Farms', animals: 'Animal pens', beacon: 'Beacon', perimeter: 'Outer walls', terraform: 'Shape the ground',
};

const CONCEPTS = [
  { key: 'hollowcrest', name: 'Hollowcrest', style: 'fantasy', setting: 'cliff', size: 'large', seed: 4127,
    blurb: 'A dark citadel climbing a cliff in terraces, crowned by a needle spire.' },
  { key: 'willowmere', name: 'Willowmere', style: 'organic', setting: 'lake', size: 'large', seed: 2290,
    blurb: 'A lake village grown around one giant tree, with plank bridges and gardens.' },
  { key: 'meridian', name: 'Meridian Works', style: 'industrial', setting: 'hills', size: 'large', seed: 815,
    blurb: 'A brick foundry with sawtooth halls, smokestacks, catwalks and a warehouse.' },
];
