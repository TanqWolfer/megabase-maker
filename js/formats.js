/* Megabase Maker - NBT, .litematic / .schem / structure .nbt read+write, gzip and zip */
'use strict';

const TAG = { END: 0, BYTE: 1, SHORT: 2, INT: 3, LONG: 4, FLOAT: 5, DOUBLE: 6, BYTE_ARRAY: 7, STRING: 8, LIST: 9, COMPOUND: 10, INT_ARRAY: 11, LONG_ARRAY: 12 };
const nbt = {
  byte: v => ({ t: 1, v }), short: v => ({ t: 2, v }), int: v => ({ t: 3, v }), long: v => ({ t: 4, v: BigInt(v) }),
  float: v => ({ t: 5, v }), double: v => ({ t: 6, v }), str: v => ({ t: 8, v: String(v) }),
  list: (et, arr) => ({ t: 9, et, v: arr }), comp: obj => ({ t: 10, v: obj }),
  intArr: arr => ({ t: 11, v: arr }), longWords: words => ({ t: 12, v: words }), byteArr: u8 => ({ t: 7, v: u8 }),
};

// Supported export targets. Version 6 files load in Litematica for 1.18 through 1.21+;
// the 1.21 builds upgrade older data with Minecraft's own data fixer.
const MC_TARGETS = {
  modern: { label: 'Minecraft 1.20 – 1.21+', dataVersion: 3700, litematicVersion: 6 },
  legacy: { label: 'Minecraft 1.18 – 1.19', dataVersion: 2975, litematicVersion: 6 },
};

/* ---------- binary writer ---------- */
class ByteWriter {
  constructor(cap) { this.buf = new Uint8Array(cap || 65536); this.dv = new DataView(this.buf.buffer); this.pos = 0; }
  ensure(n) {
    if (this.pos + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.pos + n) cap *= 2;
    const nb = new Uint8Array(cap); nb.set(this.buf.subarray(0, this.pos));
    this.buf = nb; this.dv = new DataView(nb.buffer);
  }
  u8(v) { this.ensure(1); this.buf[this.pos++] = v & 255; }
  i16(v) { this.ensure(2); this.dv.setInt16(this.pos, v); this.pos += 2; }
  u16(v) { this.ensure(2); this.dv.setUint16(this.pos, v); this.pos += 2; }
  i32(v) { this.ensure(4); this.dv.setInt32(this.pos, v); this.pos += 4; }
  u32(v) { this.ensure(4); this.dv.setUint32(this.pos, v >>> 0); this.pos += 4; }
  i64(v) { this.ensure(8); this.dv.setBigInt64(this.pos, BigInt.asIntN(64, v)); this.pos += 8; }
  f32(v) { this.ensure(4); this.dv.setFloat32(this.pos, v); this.pos += 4; }
  f64(v) { this.ensure(8); this.dv.setFloat64(this.pos, v); this.pos += 8; }
  bytes(u8) { this.ensure(u8.length); this.buf.set(u8, this.pos); this.pos += u8.length; }
  out() { return this.buf.slice(0, this.pos); }
}

function mutf8(s) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 1 && c <= 0x7f) out.push(c);
    else if (c <= 0x7ff) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

function writeNbt(rootName, rootTag) {
  const w = new ByteWriter(1 << 16);
  const str = s => { const b = mutf8(s); w.u16(b.length); w.bytes(b); };
  const payload = (t, v, et) => {
    switch (t) {
      case 1: w.u8(v); break;
      case 2: w.i16(v); break;
      case 3: w.i32(v); break;
      case 4: w.i64(v); break;
      case 5: w.f32(v); break;
      case 6: w.f64(v); break;
      case 7: w.i32(v.length); w.bytes(v); break;
      case 8: str(v); break;
      case 9: w.u8(v.length ? et : (et || 0)); w.i32(v.length); for (const item of v) payload(et, item); break;
      case 10:
        for (const k of Object.keys(v)) { const tg = v[k]; if (!tg) continue; w.u8(tg.t); str(k); payload(tg.t, tg.v, tg.et); }
        w.u8(0); break;
      case 11: w.i32(v.length); for (const x of v) w.i32(x); break;
      case 12: { const n = v.length >> 1; w.i32(n); for (let i = 0; i < n; i++) { w.u32(v[2 * i + 1]); w.u32(v[2 * i]); } break; }
      default: throw new Error('Bad NBT tag ' + t);
    }
  };
  w.u8(rootTag.t); str(rootName); payload(rootTag.t, rootTag.v, rootTag.et);
  return w.out();
}

/* ---------- binary reader ---------- */
function readNbt(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let p = 0;
  const str = () => {
    const len = dv.getUint16(p); p += 2;
    let s = '';
    const end = p + len;
    while (p < end) {
      const b = u8[p];
      let c;
      if (b < 0x80) { c = b; p++; }
      else if ((b & 0xe0) === 0xc0) { c = ((b & 31) << 6) | (u8[p + 1] & 63); p += 2; }
      else if ((b & 0xf0) === 0xe0) { c = ((b & 15) << 12) | ((u8[p + 1] & 63) << 6) | (u8[p + 2] & 63); p += 3; }
      else { const cp = ((b & 7) << 18) | ((u8[p + 1] & 63) << 12) | ((u8[p + 2] & 63) << 6) | (u8[p + 3] & 63); p += 4; s += String.fromCodePoint(cp); continue; }
      s += String.fromCharCode(c);
    }
    p = end;
    return s;
  };
  const payload = t => {
    switch (t) {
      case 1: return dv.getInt8(p++);
      case 2: { const v = dv.getInt16(p); p += 2; return v; }
      case 3: { const v = dv.getInt32(p); p += 4; return v; }
      case 4: { const v = dv.getBigInt64(p); p += 8; return v; }
      case 5: { const v = dv.getFloat32(p); p += 4; return v; }
      case 6: { const v = dv.getFloat64(p); p += 8; return v; }
      case 7: { const n = dv.getInt32(p); p += 4; const v = u8.slice(p, p + n); p += n; return v; }
      case 8: return str();
      case 9: {
        const et = u8[p++]; const n = dv.getInt32(p); p += 4;
        const arr = new Array(Math.max(0, n));
        for (let i = 0; i < n; i++) arr[i] = payload(et);
        return { et, arr };
      }
      case 10: {
        const o = {};
        for (;;) {
          const tt = u8[p++];
          if (tt === 0) break;
          const k = str();
          const v = payload(tt);
          o[k] = tt === 9 ? { t: 9, et: v.et, v: v.arr } : { t: tt, v };
        }
        return o;
      }
      case 11: { const n = dv.getInt32(p); p += 4; const a = new Int32Array(n); for (let i = 0; i < n; i++) { a[i] = dv.getInt32(p); p += 4; } return a; }
      case 12: {
        const n = dv.getInt32(p); p += 4; const a = new Uint32Array(n * 2);
        for (let i = 0; i < n; i++) { a[2 * i + 1] = dv.getUint32(p); a[2 * i] = dv.getUint32(p + 4); p += 8; }
        return a;
      }
      default: throw new Error('Unknown NBT tag type ' + t + ' at byte ' + p);
    }
  };
  const t = u8[p++];
  if (t !== 10) throw new Error('This file does not start with an NBT compound');
  const name = str();
  return { name, value: payload(10) };
}

/* ---------- gzip ---------- */
async function streamBytes(u8, transform) {
  const stream = new Blob([u8]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function gzipBytes(u8) { return streamBytes(u8, new CompressionStream('gzip')); }
async function gunzipIfNeeded(u8) {
  if (u8[0] === 0x1f && u8[1] === 0x8b) return streamBytes(u8, new DecompressionStream('gzip'));
  return u8;
}

/* ---------- shared pieces ---------- */
function compactPalette(grid) {
  const usage = grid.usage();
  const remap = new Int32Array(grid.palette.length).fill(-1);
  const pal = ['air'];
  remap[0] = 0;
  for (let i = 1; i < grid.palette.length; i++) {
    if (!usage[i]) continue;
    if (stName(grid.palette[i]) === 'air') { remap[i] = 0; continue; }
    remap[i] = pal.length; pal.push(grid.palette[i]);
  }
  return { pal, remap, total: grid.data.length - usage[0] };
}

function stateString(st) {
  const p = parseState(st);
  const keys = Object.keys(p.props).sort();
  return fullName(p.name) + (keys.length ? '[' + keys.map(k => k + '=' + p.props[k]).join(',') + ']' : '');
}

function signTag(lines, dv) {
  const L = [0, 1, 2, 3].map(i => String((lines && lines[i]) || '').slice(0, 30));
  if (dv >= 4325) {
    const side = msgs => nbt.comp({ messages: nbt.list(TAG.STRING, msgs), color: nbt.str('black'), has_glowing_text: nbt.byte(0) });
    return { front_text: side(L), back_text: side(['', '', '', '']), is_waxed: nbt.byte(0) };
  }
  const json = s => JSON.stringify({ text: s });
  if (dv >= 3463) {
    const side = msgs => nbt.comp({ messages: nbt.list(TAG.STRING, msgs.map(json)), color: nbt.str('black'), has_glowing_text: nbt.byte(0) });
    return { front_text: side(L), back_text: side(['', '', '', '']), is_waxed: nbt.byte(0) };
  }
  return { Text1: nbt.str(json(L[0])), Text2: nbt.str(json(L[1])), Text3: nbt.str(json(L[2])), Text4: nbt.str(json(L[3])), Color: nbt.str('black'), GlowingText: nbt.byte(0) };
}

function tileList(grid, dv, sponge) {
  const out = [];
  const { sx, sz } = grid;
  for (const [i, te] of grid.tiles) {
    if (!grid.data[i] || te.kind !== 'sign') continue;
    if (!/_sign$/.test(stName(grid.palette[grid.data[i]]))) continue;
    const x = i % sx, z = Math.floor(i / sx) % sz, y = Math.floor(i / (sx * sz));
    const body = signTag(te.lines, dv);
    if (sponge) out.push(Object.assign({ Pos: nbt.intArr([x, y, z]), Id: nbt.str('minecraft:sign') }, body));
    else out.push(Object.assign({ id: nbt.str('minecraft:sign'), x: nbt.int(x), y: nbt.int(y), z: nbt.int(z) }, body));
  }
  return out;
}

function safeName(name) { return (String(name || 'Megabase').replace(/[\\/:*?"<>|]+/g, '').trim() || 'Megabase').slice(0, 60); }

/* ---------- .litematic writer ---------- */
async function encodeLitematic(grid, opts) {
  opts = opts || {};
  const tgt = MC_TARGETS[opts.target || 'modern'];
  const name = safeName(opts.name);
  const { sx, sy, sz } = grid;
  const vol = sx * sy * sz;
  const { pal, remap, total } = compactPalette(grid);
  const bits = Math.max(2, 32 - Math.clz32(pal.length - 1));
  const words = new Uint32Array(Math.ceil(vol * bits / 64) * 2);
  const data = grid.data;
  for (let i = 0; i < vol; i++) {
    const v = remap[data[i]];
    if (v <= 0) continue;
    const bitPos = i * bits;
    const w = Math.floor(bitPos / 32), off = bitPos - w * 32;
    words[w] |= v << off;
    if (off + bits > 32) words[w + 1] |= v >>> (32 - off);
  }
  const palette = pal.map(st => {
    const p = parseState(st);
    const c = { Name: nbt.str(fullName(p.name)) };
    const keys = Object.keys(p.props).sort();
    if (keys.length) { const pp = {}; for (const k of keys) pp[k] = nbt.str(p.props[k]); c.Properties = nbt.comp(pp); }
    return c;
  });
  const now = Date.now();
  const meta = {
    Name: nbt.str(name), Author: nbt.str(opts.author || 'Megabase Maker'), Description: nbt.str(opts.description || ''),
    RegionCount: nbt.int(1), TotalVolume: nbt.int(vol), TotalBlocks: nbt.int(total),
    TimeCreated: nbt.long(now), TimeModified: nbt.long(now),
    EnclosingSize: nbt.comp({ x: nbt.int(sx), y: nbt.int(sy), z: nbt.int(sz) }),
  };
  if (opts.preview && opts.preview.length) meta.PreviewImageData = nbt.intArr(opts.preview);
  const region = {
    Position: nbt.comp({ x: nbt.int(0), y: nbt.int(0), z: nbt.int(0) }),
    Size: nbt.comp({ x: nbt.int(sx), y: nbt.int(sy), z: nbt.int(sz) }),
    BlockStatePalette: nbt.list(TAG.COMPOUND, palette),
    BlockStates: nbt.longWords(words),
    TileEntities: nbt.list(TAG.COMPOUND, tileList(grid, tgt.dataVersion, false)),
    Entities: nbt.list(TAG.COMPOUND, []),
    PendingBlockTicks: nbt.list(TAG.COMPOUND, []),
    PendingFluidTicks: nbt.list(TAG.COMPOUND, []),
  };
  const root = nbt.comp({
    MinecraftDataVersion: nbt.int(tgt.dataVersion),
    Version: nbt.int(tgt.litematicVersion),
    SubVersion: nbt.int(1),
    Metadata: nbt.comp(meta),
    Regions: nbt.comp({ [name]: nbt.comp(region) }),
  });
  return gzipBytes(writeNbt('', root));
}

/* ---------- Sponge .schem (v2, WorldEdit / FAWE) writer ---------- */
async function encodeSchem(grid, opts) {
  opts = opts || {};
  const tgt = MC_TARGETS[opts.target || 'modern'];
  const { sx, sy, sz } = grid;
  const { pal, remap } = compactPalette(grid);
  const w = new ByteWriter(grid.data.length + 1024);
  const data = grid.data;
  for (let i = 0; i < data.length; i++) {
    let v = Math.max(0, remap[data[i]]);
    while (v & ~0x7f) { w.u8((v & 0x7f) | 0x80); v >>>= 7; }
    w.u8(v);
  }
  const palette = {};
  pal.forEach((st, i) => { palette[stateString(st)] = nbt.int(i); });
  const root = nbt.comp({
    Version: nbt.int(2), DataVersion: nbt.int(tgt.dataVersion),
    Width: nbt.short(sx), Height: nbt.short(sy), Length: nbt.short(sz),
    Offset: nbt.intArr([0, 0, 0]), PaletteMax: nbt.int(pal.length), Palette: nbt.comp(palette),
    BlockData: nbt.byteArr(w.out()),
    BlockEntities: nbt.list(TAG.COMPOUND, tileList(grid, tgt.dataVersion, true)),
    Metadata: nbt.comp({ Name: nbt.str(safeName(opts.name)), Author: nbt.str(opts.author || 'Megabase Maker'), Date: nbt.long(Date.now()) }),
  });
  return gzipBytes(writeNbt('Schematic', root));
}

/* ---------- readers ---------- */
function vec3(c) { return { x: c.x.v, y: c.y.v, z: c.z.v }; }
function paletteEntryState(c) {
  const name = shortName(c.Name.v);
  if (!c.Properties) return name;
  const pr = {};
  for (const k in c.Properties.v) pr[k] = c.Properties.v[k].v;
  return S(name, pr);
}
function parseStateString(s) {
  // "minecraft:oak_stairs[facing=north]" -> internal state
  const p = parseState(s);
  return S(shortName(p.name), p.props);
}

async function decodeSchematicFile(u8, fileName) {
  const raw = await gunzipIfNeeded(u8);
  const { name, value: root } = readNbt(raw);
  if (root.Regions) return { grid: decodeLitematic(root), format: 'Litematica', meta: litematicMeta(root) };
  let sch = root;
  if (root.Schematic && root.Schematic.t === 10) sch = root.Schematic.v;
  if (sch.Blocks && sch.Blocks.t === 10) return { grid: decodeSponge(sch, 3), format: 'Sponge schematic v3', meta: {} };
  if (sch.Palette && sch.BlockData) return { grid: decodeSponge(sch, 2), format: 'Sponge schematic v' + (sch.Version ? sch.Version.v : 2), meta: {} };
  if (root.blocks && (root.palette || root.palettes)) return { grid: decodeStructure(root), format: 'Structure block (.nbt)', meta: {} };
  if (sch.Blocks && sch.Data) throw new Error('This is an old MCEdit .schematic (pre-1.13 number IDs). Convert it to .schem with WorldEdit first.');
  throw new Error('Could not recognise "' + (fileName || name) + '". Supported: .litematic, .schem, structure .nbt');
}

function litematicMeta(root) {
  const m = root.Metadata ? root.Metadata.v : {};
  return {
    name: m.Name ? m.Name.v : '', author: m.Author ? m.Author.v : '', description: m.Description ? m.Description.v : '',
    dataVersion: root.MinecraftDataVersion ? root.MinecraftDataVersion.v : null, version: root.Version ? root.Version.v : null,
  };
}

function decodeLitematic(root) {
  const regions = root.Regions.v;
  const regs = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const key of Object.keys(regions)) {
    const r = regions[key].v;
    const pos = vec3(r.Position.v), size = vec3(r.Size.v);
    const ax = Math.abs(size.x), ay = Math.abs(size.y), az = Math.abs(size.z);
    if (!ax || !ay || !az) continue;
    const mx = pos.x + (size.x < 0 ? size.x + 1 : 0), my = pos.y + (size.y < 0 ? size.y + 1 : 0), mz = pos.z + (size.z < 0 ? size.z + 1 : 0);
    regs.push({ mx, my, mz, ax, ay, az, palette: r.BlockStatePalette.v.map(paletteEntryState), words: r.BlockStates.v });
    minX = Math.min(minX, mx); minY = Math.min(minY, my); minZ = Math.min(minZ, mz);
    maxX = Math.max(maxX, mx + ax - 1); maxY = Math.max(maxY, my + ay - 1); maxZ = Math.max(maxZ, mz + az - 1);
  }
  if (!regs.length) throw new Error('The schematic has no regions with blocks');
  const g = new Grid(maxX - minX + 1, maxY - minY + 1, maxZ - minZ + 1);
  if (g.data.length > 200e6) throw new Error('This schematic is too large to preview in the browser');
  for (const r of regs) {
    const bits = Math.max(2, 32 - Math.clz32(r.palette.length - 1));
    const mask = bits >= 32 ? 0xffffffff : (2 ** bits) - 1;
    const ids = r.palette.map(st => stName(st) === 'air' || stName(st) === 'cave_air' || stName(st) === 'void_air' ? 0 : g.id(st));
    const vol = r.ax * r.ay * r.az, layer = r.ax * r.az;
    const words = r.words;
    for (let i = 0; i < vol; i++) {
      const bitPos = i * bits;
      const w = Math.floor(bitPos / 32), off = bitPos - w * 32;
      let v = words[w] >>> off;
      if (off + bits > 32) v |= words[w + 1] << (32 - off);
      v = (v >>> 0) & mask;
      const id = ids[v];
      if (!id) continue;
      const x = i % r.ax, z = Math.floor(i / r.ax) % r.az, y = Math.floor(i / layer);
      g.data[g.idx(r.mx - minX + x, r.my - minY + y, r.mz - minZ + z)] = id;
    }
  }
  return g;
}

function decodeSponge(sch, version) {
  const W = sch.Width.v & 0xffff, H = sch.Height.v & 0xffff, L = sch.Length.v & 0xffff;
  const palC = version === 3 ? sch.Blocks.v.Palette.v : sch.Palette.v;
  const bytes = version === 3 ? sch.Blocks.v.Data.v : sch.BlockData.v;
  const g = new Grid(W, H, L);
  const ids = [];
  for (const k of Object.keys(palC)) {
    const st = parseStateString(k);
    ids[palC[k].v] = /^(air|cave_air|void_air|structure_void)$/.test(stName(st)) ? 0 : g.id(st);
  }
  let p = 0;
  const vol = W * H * L;
  for (let i = 0; i < vol && p < bytes.length; i++) {
    let v = 0, shift = 0, b;
    do { b = bytes[p++]; v |= (b & 0x7f) << shift; shift += 7; } while (b & 0x80);
    g.data[i] = ids[v] || 0;
  }
  return g;
}

function decodeStructure(root) {
  const size = root.size.v;
  const g = new Grid(size[0], size[1], size[2]);
  const palList = root.palette ? root.palette.v : root.palettes.v[0].arr || root.palettes.v[0];
  const ids = palList.map(c => { const st = paletteEntryState(c); return /^(air|structure_void|cave_air)$/.test(stName(st)) ? 0 : g.id(st); });
  for (const b of root.blocks.v) {
    const pos = b.pos.v, id = ids[b.state.v];
    if (id) g.data[g.idx(pos[0], pos[1], pos[2])] = id;
  }
  return g;
}

/* ---------- zip (stored, no compression) ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

function makeZip(files) {
  const enc = new TextEncoder();
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const parts = [], central = [];
  let offset = 0;
  const le = (n, v) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (v >>> (8 * i)) & 255; return a; };
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const head = [le(4, 0x04034b50), le(2, 20), le(2, 0x0800), le(2, 0), le(2, time), le(2, date), le(4, crc), le(4, data.length), le(4, data.length), le(2, name.length), le(2, 0), name];
    const cen = [le(4, 0x02014b50), le(2, 20), le(2, 20), le(2, 0x0800), le(2, 0), le(2, time), le(2, date), le(4, crc), le(4, data.length), le(4, data.length), le(2, name.length), le(2, 0), le(2, 0), le(2, 0), le(2, 0), le(4, 0), le(4, offset), name];
    for (const h of head) { parts.push(h); offset += h.length; }
    parts.push(data); offset += data.length;
    central.push(...cen);
  }
  const cdStart = offset;
  let cdSize = 0;
  for (const c of central) { parts.push(c); cdSize += c.length; }
  parts.push(le(4, 0x06054b50), le(2, 0), le(2, 0), le(2, files.length), le(2, files.length), le(4, cdSize), le(4, cdStart), le(2, 0));
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
