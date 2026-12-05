/* Megabase Maker - procedural 16x16 block textures (original pixel art, no game assets) */
'use strict';

// paintTile("planks:a2834f") -> Uint8ClampedArray of 16*16 RGBA
function paintTile(key) {
  const parts = key.split(':');
  const pat = parts[0];
  const c1 = hexToRgb(parts[1] || '888888'), c2 = parts[2] ? hexToRgb(parts[2]) : null;
  const r = mulberry32(hashStr(key));
  const px = new Uint8ClampedArray(16 * 16 * 4);
  const set = (x, y, c, f, a) => {
    if (x < 0 || y < 0 || x > 15 || y > 15) return;
    const i = (y * 16 + x) * 4, k = f === undefined ? 1 : f;
    px[i] = c[0] * k; px[i + 1] = c[1] * k; px[i + 2] = c[2] * k; px[i + 3] = a === undefined ? 255 : a;
  };
  const fillN = (c, amp, a) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c, 1 + (r() - 0.5) * amp, a); };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const border = (c, f) => { for (let i = 0; i < 16; i++) { set(i, 0, c, f); set(i, 15, c, f); set(0, i, c, f); set(15, i, c, f); } };
  const rect = (x0, y0, x1, y1, c, f, a) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c, f, a); };
  const clear = () => px.fill(0);
  const blob = (cx, cy, rad, c, f) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + 0.5) set(cx + x, cy + y, c, f); };
  const planks = (c) => {
    for (let y = 0; y < 16; y++) {
      const board = y >> 2, bf = 0.92 + ((board * 37) % 5) * 0.03;
      for (let x = 0; x < 16; x++) set(x, y, c, (y % 4 === 3 ? 0.72 : bf) * (1 + (r() - 0.5) * 0.08));
    }
    for (let b = 0; b < 4; b++) { const x = (b * 5 + 3) % 16; set(x, b * 4 + 1, c, 0.7); }
  };
  const bricks = (c, mortar, bw, bh) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0;
      const m = y % bh === bh - 1 || (x + off) % bw === bw - 1;
      if (m) set(x, y, mortar, 1 + (r() - 0.5) * 0.06);
      else set(x, y, c, (0.94 + ((row * 7 + Math.floor((x + off) / bw) * 3) % 4) * 0.03) * (1 + (r() - 0.5) * 0.1));
    }
  };
  const cobble = (c) => {
    const pts = []; for (let i = 0; i < 9; i++) pts.push([r() * 16, r() * 16, 0.82 + r() * 0.3]);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let b = 1e9, b2 = 1e9, k = 1;
      for (const p of pts) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) {
        const d = (x - p[0] - ox) ** 2 + (y - p[1] - oy) ** 2;
        if (d < b) { b2 = b; b = d; k = p[2]; } else if (d < b2) b2 = d;
      }
      set(x, y, c, Math.sqrt(b2) - Math.sqrt(b) < 1.1 ? 0.6 : k * (1 + (r() - 0.5) * 0.1));
    }
  };
  const rings = (c, barkC) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (d > 6.6) set(x, y, barkC, 0.8 + r() * 0.15);
      else set(x, y, c, (Math.floor(d) % 2 ? 0.88 : 1.02) * (1 + (r() - 0.5) * 0.05));
    }
  };
  const W = [255, 255, 255], K = [20, 20, 22], cdark = mix(c1, K, 0.45), clight = mix(c1, W, 0.3);

  switch (pat) {
    case 'flat': fillN(c1, 0.05); break;
    case 'fine': fillN(c1, 0.09); break;
    case 'grain': fillN(c1, 0.22); for (let i = 0; i < 10; i++) set(r() * 16 | 0, r() * 16 | 0, c1, 0.75); break;
    case 'polished': fillN(c1, 0.05); for (let i = 0; i < 16; i++) { set(i, 0, c1, 1.12); set(0, i, c1, 1.12); set(i, 15, c1, 0.82); set(15, i, c1, 0.82); } break;
    case 'wool': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, ((x + y) % 4 === 0 ? 0.9 : 1) * (1 + (r() - 0.5) * 0.08)); break;
    case 'planks': planks(c1); break;
    case 'stonebricks': bricks(c1, mix(c1, K, 0.35), 8, 8); break;
    case 'bricks': bricks(c1, [200, 195, 185], 8, 4); break;
    case 'tiles': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 8 === 7 || y % 8 === 7) ? 0.62 : (1 + (r() - 0.5) * 0.12)); break;
    case 'cobble': cobble(c1); break;
    case 'ore': fillN(c1, 0.16); for (let i = 0; i < 4; i++) { const x = 2 + r() * 12 | 0, y = 2 + r() * 12 | 0; set(x, y, c2 || W); set(x + 1, y, c2 || W, 0.85); set(x, y + 1, c2 || W, 0.9); if (r() < 0.6) set(x + 1, y + 1, c2 || W, 1.1); } break;
    case 'metal': fillN(c1, 0.05); border(c1, 0.78); rect(1, 1, 14, 1, c1, 1.15); rect(1, 1, 1, 14, c1, 1.1); for (const [x, y] of [[3, 3], [12, 3], [3, 12], [12, 12]]) set(x, y, c1, 0.75); break;
    case 'lamp': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); set(x, y, mix(c1, W, Math.max(0, 0.45 - d * 0.04)), (x % 5 === 0 || y % 5 === 0) ? 0.85 : 1 + (r() - 0.5) * 0.12); } break;
    case 'ice': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, (x + y * 2) % 11 < 2 ? clight : c1, 1 + (r() - 0.5) * 0.06); break;
    case 'glass': clear(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, 1, 70); border(c1, 0.85); for (let i = 3; i < 7; i++) set(i, 9 - i, W, 1, 150); for (let i = 9; i < 12; i++) set(i, 20 - i, W, 1, 120); for (let i = 0; i < 16; i++) { const j = (i * 4) + 3; px[j] = 255; px[((15 * 16) + i) * 4 + 3] = 255; px[(i * 16) * 4 + 3] = 255; px[(i * 16 + 15) * 4 + 3] = 255; } break;
    case 'leaves': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { if (r() < 0.2) set(x, y, c1, 0, 0); else set(x, y, c1, 0.75 + r() * 0.45); } break;
    case 'water': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, ((x + y * 3 + 40) % 9 < 2 ? 1.25 : 1) * (1 + (r() - 0.5) * 0.08), 175); break;
    case 'grass': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, 0.82 + r() * 0.32); break;
    case 'grass_side': {
      const green = hexToRgb('6aa84f');
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const edge = 3 + ((x * 7 + 3) % 3 === 0 ? 1 : 0) + ((x * 13) % 5 === 0 ? 1 : 0);
        set(x, y, y < edge ? green : c1, (y < edge ? 0.85 + r() * 0.25 : 0.85 + r() * 0.3));
      }
      break;
    }
    case 'farmland': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (y % 4 === 0 ? 0.65 : 1) * (0.85 + r() * 0.3)); break;
    case 'books': {
      planks(hexToRgb('a2834f'));
      const cols = [[150, 40, 35], [40, 70, 140], [50, 110, 50], [120, 85, 40], [110, 50, 110], [170, 140, 60]];
      for (const [y0, y1] of [[2, 6], [9, 13]]) for (let x = 1; x < 15;) {
        const w = 1 + (r() < 0.5 ? 1 : 0), col = cols[r() * cols.length | 0], top = y0 + (r() < 0.3 ? 1 : 0);
        for (let xx = x; xx < Math.min(15, x + w); xx++) for (let y = top; y <= y1; y++) set(xx, y, col, 0.9 + r() * 0.15);
        x += w + (r() < 0.15 ? 1 : 0);
      }
      break;
    }
    case 'crafting_top': planks(c1); border(c1, 0.6); for (let i = 1; i < 15; i++) { set(5, i, c1, 0.7); set(10, i, c1, 0.7); set(i, 5, c1, 0.7); set(i, 10, c1, 0.7); } break;
    case 'crafting_side': planks(c1); rect(3, 3, 5, 8, [110, 110, 115]); rect(4, 9, 4, 12, cdark); rect(10, 4, 12, 5, [150, 150, 155]); rect(11, 6, 11, 12, cdark); break;
    case 'furnace_front': cobble(c1); rect(4, 8, 11, 13, K); rect(4, 3, 11, 4, cdark); for (let x = 5; x < 11; x += 2) set(x, 11, [255, 140, 40], 0.5); break;
    case 'blast_front': bricks(c1, cdark, 8, 8); rect(4, 7, 11, 13, K); rect(3, 6, 12, 6, [150, 150, 155]); break;
    case 'smoker_front': fillN(c1, 0.1); rect(4, 7, 11, 13, K); rect(5, 12, 10, 12, [110, 80, 50]); break;
    case 'chest_top': planks(c1); border(c1, 0.6); break;
    case 'chest_side': planks(c1); border(c1, 0.6); rect(1, 5, 14, 5, c1, 0.55); break;
    case 'chest_front': planks(c1); border(c1, 0.6); rect(1, 5, 14, 5, c1, 0.55); rect(7, 4, 8, 7, [180, 180, 185]); set(7, 6, K); break;
    case 'barrel_top': planks(c1); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d > 7) set(x, y, [70, 70, 75]); else if (d < 2.2) set(x, y, c1, 0.55); } break;
    case 'barrel_side': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 4 === 0 ? 0.75 : 1) * (0.9 + r() * 0.15)); rect(0, 2, 15, 3, [75, 75, 80]); rect(0, 12, 15, 13, [75, 75, 80]); break;
    case 'hay_top': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, 0.8 + r() * 0.35); break;
    case 'hay': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 3 === 0 ? 0.8 : 1) * (0.9 + r() * 0.2)); rect(0, 4, 15, 5, [120, 70, 30]); rect(0, 11, 15, 12, [120, 70, 30]); break;
    case 'pumpkin_top': fillN(c1, 0.1); blob(8, 8, 2, [90, 70, 30]); break;
    case 'pumpkin': case 'jack': case 'jack_lit': {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 4 === 0 ? 0.78 : 1) * (0.92 + r() * 0.12));
      if (pat !== 'pumpkin') {
        const fc = pat === 'jack_lit' ? [255, 220, 90] : [40, 25, 10];
        rect(3, 5, 5, 7, fc); rect(10, 5, 12, 7, fc); rect(3, 10, 12, 11, fc); rect(4, 12, 11, 12, fc);
      }
      break;
    }
    case 'melon_top': fillN(c1, 0.12); blob(8, 8, 3, c1, 0.8); break;
    case 'melon': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 4 < 2 ? 0.82 : 1.08) * (0.94 + r() * 0.1)); break;
    case 'jukebox_top': planks(c1); border(c1, 0.6); rect(3, 7, 12, 8, K); break;
    case 'note': planks(c1); border(c1, 0.6); for (let y = 4; y < 12; y += 2) for (let x = 4; x < 12; x += 2) set(x, y, K); break;
    case 'enchant_top': fillN(c1, 0.08); border([30, 20, 40]); rect(1, 1, 2, 2, [30, 20, 40]); rect(13, 13, 14, 14, [30, 20, 40]); rect(6, 6, 9, 9, [240, 230, 200]); break;
    case 'enchant_side': fillN(c1, 0.15); rect(0, 0, 15, 3, [150, 30, 35]); for (let i = 0; i < 4; i++) set(3 + i * 3, 9 + (i % 2), [200, 90, 255]); break;
    case 'map': fillN(c1, 0.06); border(c1, 0.7); for (let i = 0; i < 18; i++) set(2 + r() * 12 | 0, 2 + r() * 12 | 0, [120, 90, 50]); rect(4, 6, 11, 6, [90, 120, 60]); break;
    case 'fletch_top': planks(c1); for (let i = 2; i < 14; i++) set(i, 15 - i, [240, 240, 235]); for (let i = 3; i < 9; i++) set(i, 13 - i, [200, 60, 50]); break;
    case 'smith_top': fillN(c1, 0.1); border(c1, 1.4); rect(5, 5, 10, 10, c1, 1.3); break;
    case 'composter_top': planks(c1); rect(2, 2, 13, 13, [90, 65, 40]); for (let i = 0; i < 25; i++) set(2 + r() * 12 | 0, 2 + r() * 12 | 0, [60, 90, 30]); break;
    case 'target': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); set(x, y, Math.floor(d / 2) % 2 ? [235, 225, 210] : [200, 40, 40]); } break;
    case 'pillar': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x === 2 || x === 13 ? 0.8 : x === 3 || x === 12 ? 1.08 : 1) * (1 + (r() - 0.5) * 0.05)); break;
    case 'sand_side': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (y < 3 ? 1.08 : y > 12 ? 0.86 : 1) * (1 + (r() - 0.5) * 0.12)); break;
    case 'chisel': fillN(c1, 0.06); border(c1, 0.75); for (let i = 3; i < 13; i++) { set(i, 3, c1, 0.75); set(i, 12, c1, 0.75); set(3, i, c1, 0.75); set(12, i, c1, 0.75); } rect(6, 6, 9, 9, c1, 0.82); break;
    case 'rings': rings(c1, mix(c1, K, 0.35)); break;
    case 'bark': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, ((x * 5 + (y >> 2)) % 7 < 2 ? 0.68 : 1) * (0.88 + r() * 0.24)); break;
    case 'bark2': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) set(x, y, c1, (x % 5 === 0 ? 0.9 : 1) * (0.95 + r() * 0.1)); break;
    case 'glazed': for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.abs(x - y), e = Math.abs(x + y - 15); set(x, y, d < 2 || e < 2 ? clight : (x < 8) !== (y < 8) ? cdark : c1); } break;
    case 'door': planks(c1); for (let y = 0; y < 16; y++) { set(0, y, c1, 0.6); set(15, y, c1, 0.6); } rect(4, 3, 6, 6, c1, 0, 0); rect(9, 3, 11, 6, c1, 0, 0); break;
    case 'trapdoor': planks(c1); border(c1, 0.6); rect(3, 3, 6, 6, c1, 0, 0); rect(9, 3, 12, 6, c1, 0, 0); rect(3, 9, 6, 12, c1, 0, 0); rect(9, 9, 12, 12, c1, 0, 0); break;
    case 'bedhead': fillN(c1, 0.08); rect(2, 1, 13, 6, [240, 240, 236]); break;
    case 'bars': clear(); for (let x = 1; x < 16; x += 5) rect(x, 0, x + 1, 15, c1); rect(0, 0, 15, 1, c1); rect(0, 14, 15, 15, c1); break;
    case 'ladder': clear(); rect(2, 0, 3, 15, c1, 0.85); rect(12, 0, 13, 15, c1, 0.85); for (let y = 2; y < 16; y += 4) rect(2, y, 13, y + 1, c1); break;
    case 'crop': clear(); for (let x = 1; x < 16; x += 2) { const h = 6 + (r() * 8 | 0); for (let y = 16 - h; y < 16; y++) set(x, y, y < 16 - h + 3 ? c1 : [90, 150, 40], 0.85 + r() * 0.3); } break;
    case 'cropx': clear(); for (let i = 0; i < 6; i++) { const x = 1 + i * 2.6 | 0, h = 6 + (r() * 6 | 0); for (let y = 16 - h; y < 16; y++) { set(x, y, c1, 0.8 + r() * 0.4); if (y < 16 - h + 3) set(x + 1, y, c1, 0.9); } } break;
    case 'blades': clear(); for (let i = 0; i < 10; i++) { const x0 = Math.min(15, (i * 1.6 + r() * 1.5) | 0), h = 8 + (r() * 8 | 0), lean = r() < 0.5 ? -1 : 1; for (let y = 16 - h; y < 16; y++) set(Math.max(0, Math.min(15, x0 + (y < 19 - h ? lean : 0))), y, c1, 0.72 + r() * 0.5); } break;
    case 'shulker': fillN(c1, 0.06); border(c1, 0.8); rect(1, 5, 14, 5, c1, 0.62); rect(1, 6, 14, 6, c1, 1.12); break;
    case 'cane': clear(); for (const x of [3, 8, 12]) for (let y = 0; y < 16; y++) { set(x, y, c1, y % 6 === 0 ? 0.7 : 1); set(x + 1, y, c1, 0.85); } break;
    case 'flower': clear(); rect(7, 8, 8, 15, [60, 130, 40]); set(6, 11, [60, 130, 40]); set(9, 12, [60, 130, 40]); blob(7, 5, 3, c1); blob(7, 5, 1, mix(c1, [255, 230, 80], 0.6)); break;
    case 'flame': clear(); for (let y = 2; y < 16; y++) { const w = Math.round((y - 2) * 0.45); for (let x = 7 - w; x <= 8 + w; x++) set(x, y, mix(c1, [255, 250, 200], 1 - Math.abs(x - 7.5) / (w + 1)), 1); } break;
    case 'lily': clear(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - 7.5, y - 7.5); if (d < 7.5 && !(x > 7 && Math.abs(y - 7.5) < 1.2)) set(x, y, c1, 0.85 + r() * 0.3); } break;
    case 'solar': fillN(c1, 0.08); for (let i = 0; i < 16; i += 5) { rect(i, 0, i, 15, [190, 170, 130]); rect(0, i, 15, i, [190, 170, 130]); } break;
    case 'cake': fillN(c1, 0.05); rect(0, 0, 15, 3, [250, 246, 240]); rect(0, 9, 15, 10, [200, 60, 60]); break;
    default: fillN(c1, 0.14);
  }
  return px;
}
