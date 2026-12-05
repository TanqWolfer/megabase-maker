/* Megabase Maker - extra builders: geometric shapes and pixel art */
'use strict';

const SHAPES = {
  sphere: 'Sphere', dome: 'Dome', cylinder: 'Cylinder / tower', cone: 'Cone', pyramid: 'Pyramid', torus: 'Ring / torus', arch: 'Arch', spiral: 'Spiral staircase',
};

// opts: shape, radius, height, thickness, hollow, block
function generateShape(opts) {
  const shape = SHAPES[opts.shape] ? opts.shape : 'sphere';
  const r = clamp(Math.round(opts.radius || 8), 1, 96), h = clamp(Math.round(opts.height || 16), 1, 256);
  const t = clamp(Math.round(opts.thickness || 1), 1, 16), hollow = !!opts.hollow;
  const block = S(String(opts.block || 'stone_bricks').trim().replace(/^minecraft:/, '') || 'stone_bricks');
  const D = 2 * r + 1;
  let sx = D, sy = D, sz = D;
  if (shape === 'dome') sy = r + 1;
  if (shape === 'cylinder' || shape === 'cone' || shape === 'spiral') sy = h;
  if (shape === 'pyramid') { sy = r + 1; }
  if (shape === 'torus') { const minor = Math.max(1, Math.round(r / 3)); sx = sz = 2 * (r + minor) + 1; sy = 2 * minor + 1; }
  if (shape === 'arch') { sy = r + 1; sz = Math.max(1, Math.min(h, 64)); }
  const g = new Grid(sx, sy, sz);
  const cx = (sx - 1) / 2, cz = (sz - 1) / 2;
  const inside = (d, R) => d <= R + 0.5 && (!hollow || d > R + 0.5 - t);
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const dx = x - cx, dz = z - cz;
    let on = false;
    if (shape === 'sphere') on = inside(Math.hypot(dx, y - r, dz), r);
    else if (shape === 'dome') on = inside(Math.hypot(dx, y, dz), r);
    else if (shape === 'cylinder') on = inside(Math.hypot(dx, dz), r) || (hollow && y === 0 && Math.hypot(dx, dz) <= r + 0.5);
    else if (shape === 'cone') { const R = r * (1 - y / sy); on = Math.hypot(dx, dz) <= R + 0.5 && (!hollow || Math.hypot(dx, dz) > R + 0.5 - t || y === 0); }
    else if (shape === 'pyramid') { const R = r - y, m = Math.max(Math.abs(dx), Math.abs(dz)); on = m <= R && (!hollow || m > R - t || y === 0); }
    else if (shape === 'torus') { const minor = (sy - 1) / 2, q = Math.hypot(dx, dz) - r; on = inside(Math.hypot(q, y - minor), minor); }
    else if (shape === 'arch') { const d = Math.hypot(dx, y); on = d <= r + 0.5 && d > r + 0.5 - Math.max(t, 1); }
    else if (shape === 'spiral') {
      const d = Math.hypot(dx, dz), a = (Math.atan2(dz, dx) + Math.PI) / (2 * Math.PI);
      if (d <= r + 0.5 && d > r - 0.5) on = true; // outer wall
      else if (d <= 1) on = true; // centre column
      else if (d < r - 0.5) on = Math.floor(a * 16) === (y % 16); // one step per height
    }
    if (on) g.set(x, y, z, block);
  }
  if (shape === 'spiral') { for (let y = 1; y < sy; y += 4) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.set(Math.round(cx + Math.cos(a) * r), y, Math.round(cz + Math.sin(a) * r), 'glass'); } }
  return { grid: g, kind: 'shape', name: SHAPES[shape] + ' r' + r };
}

/* ---------- pixel art ---------- */
const ART_PALETTES = {
  wool: () => DYE_ORDER.map((d, i) => [d + '_wool', '#' + DYE_COLORS.wool[i]]),
  concrete: () => DYE_ORDER.map((d, i) => [d + '_concrete', '#' + DYE_COLORS.concrete[i]]),
  terracotta: () => DYE_ORDER.map((d, i) => [d + '_terracotta', '#' + DYE_COLORS.terracotta[i]]).concat([['terracotta', '#985e43']]),
  natural: () => ['stone', 'andesite', 'diorite', 'granite', 'polished_blackstone', 'deepslate', 'sand', 'red_sand', 'dirt', 'snow_block', 'oak_planks', 'spruce_planks', 'birch_planks', 'dark_oak_planks', 'acacia_planks', 'crimson_planks', 'warped_planks', 'bricks', 'quartz_block', 'prismarine', 'sea_lantern', 'pumpkin', 'melon', 'hay_block', 'obsidian', 'moss_block', 'calcite', 'packed_ice'].map(n => [n, BASE_HEX[n] || colorOf(n)]),
};

function rgb2lab(rgb) {
  const f = v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
  const r = f(rgb[0]), g = f(rgb[1]), b = f(rgb[2]);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const h = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  x = h(x); y = h(y); z = h(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

// imageData: {width, height, data(RGBA)}; opts: palettes[], dither, orientation ('wall' | 'floor')
function generatePixelArt(imageData, opts) {
  const pals = (opts.palettes && opts.palettes.length ? opts.palettes : ['wool', 'concrete']).filter(p => ART_PALETTES[p]);
  const entries = [];
  for (const p of pals) for (const [n, hex] of ART_PALETTES[p]()) { const rgb = hexToRgb(hex); entries.push({ n, rgb, lab: rgb2lab(rgb) }); }
  const { width: W, height: H } = imageData;
  const src = new Float32Array(W * H * 3);
  const alpha = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) { src[i * 3] = imageData.data[i * 4]; src[i * 3 + 1] = imageData.data[i * 4 + 1]; src[i * 3 + 2] = imageData.data[i * 4 + 2]; alpha[i] = imageData.data[i * 4 + 3]; }
  const cache = new Map();
  const nearest = (r, g, b) => {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let e = cache.get(key);
    if (e) return e;
    const lab = rgb2lab([r, g, b]);
    let best = null, bd = 1e18;
    for (const c of entries) { const d = (c.lab[0] - lab[0]) ** 2 + (c.lab[1] - lab[1]) ** 2 + (c.lab[2] - lab[2]) ** 2; if (d < bd) { bd = d; best = c; } }
    cache.set(key, best);
    return best;
  };
  const floor = opts.orientation === 'floor';
  const g = floor ? new Grid(W, 1, H) : new Grid(W, H, 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (alpha[i] < 128) continue;
    const r = clamp(src[i * 3], 0, 255), gg = clamp(src[i * 3 + 1], 0, 255), b = clamp(src[i * 3 + 2], 0, 255);
    const c = nearest(r | 0, gg | 0, b | 0);
    if (floor) g.set(x, 0, y, c.n); else g.set(x, H - 1 - y, 0, c.n);
    if (opts.dither) {
      const er = r - c.rgb[0], eg = gg - c.rgb[1], eb = b - c.rgb[2];
      const push = (xx, yy, f) => { if (xx < 0 || xx >= W || yy >= H) return; const j = (yy * W + xx) * 3; src[j] += er * f; src[j + 1] += eg * f; src[j + 2] += eb * f; };
      push(x + 1, y, 7 / 16); push(x - 1, y + 1, 3 / 16); push(x, y + 1, 5 / 16); push(x + 1, y + 1, 1 / 16);
    }
  }
  return { grid: g, kind: 'pixelart', name: 'Pixel Art ' + W + 'x' + H };
}

const TOOLS_API = { generateShape, generatePixelArt, SHAPES };
