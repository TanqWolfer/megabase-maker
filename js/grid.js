/* Megabase Maker - voxel grid, drawing helpers and the block-connection pass */
'use strict';

class Grid {
  constructor(sx, sy, sz) {
    this.sx = sx; this.sy = sy; this.sz = sz;
    this.data = new Uint16Array(sx * sy * sz);
    this.palette = ['air'];
    this.index = new Map([['air', 0]]);
    this.tiles = new Map(); // cell index -> tile entity description
  }
  id(st) {
    let i = this.index.get(st);
    if (i === undefined) {
      i = this.palette.length;
      if (i > 65535) throw new Error('Too many different blocks');
      this.palette.push(st); this.index.set(st, i);
    }
    return i;
  }
  inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz; }
  idx(x, y, z) { return (y * this.sz + z) * this.sx + x; } // same order as Litematica: y, then z, then x
  set(x, y, z, st) {
    if (!this.inb(x, y, z)) return;
    const i = this.idx(x, y, z);
    this.data[i] = this.id(st);
    if (this.tiles.size && this.tiles.has(i)) this.tiles.delete(i);
  }
  get(x, y, z) { return this.inb(x, y, z) ? this.palette[this.data[this.idx(x, y, z)]] : 'air'; }
  isAir(x, y, z) { return !this.inb(x, y, z) || this.data[this.idx(x, y, z)] === 0; }
  fill(x0, y0, z0, x1, y1, z1, st) {
    const ax = Math.max(0, Math.min(x0, x1)), bx2 = Math.min(this.sx - 1, Math.max(x0, x1));
    const ay = Math.max(0, Math.min(y0, y1)), by = Math.min(this.sy - 1, Math.max(y0, y1));
    const az = Math.max(0, Math.min(z0, z1)), bz = Math.min(this.sz - 1, Math.max(z0, z1));
    if (ax > bx2 || ay > by || az > bz) return;
    const id = this.id(st);
    for (let y = ay; y <= by; y++) for (let z = az; z <= bz; z++) {
      const row = (y * this.sz + z) * this.sx;
      for (let x = ax; x <= bx2; x++) {
        this.data[row + x] = id;
        if (this.tiles.size) this.tiles.delete(row + x);
      }
    }
  }
  fillIfAir(x0, y0, z0, x1, y1, z1, st) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++)
      for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++)
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++)
          if (this.inb(x, y, z) && this.isAir(x, y, z)) this.set(x, y, z, st);
  }
  setIfAir(x, y, z, st) { if (this.inb(x, y, z) && this.isAir(x, y, z)) this.set(x, y, z, st); }
  sign(x, y, z, st, lines) {
    if (!this.inb(x, y, z)) return;
    this.set(x, y, z, st);
    this.tiles.set(this.idx(x, y, z), { kind: 'sign', lines: (lines || []).slice(0, 4) });
  }
  countBlocks() { let n = 0; const d = this.data; for (let i = 0; i < d.length; i++) if (d[i]) n++; return n; }
  // Drop empty layers at the top; returns this grid or a cropped copy.
  cropTop(minHeight) {
    const layer = this.sx * this.sz;
    let top = -1;
    for (let i = this.data.length - 1; i >= 0; i--) if (this.data[i]) { top = Math.floor(i / layer); break; }
    const h = Math.max(top + 1, minHeight || 1);
    if (h >= this.sy) return this;
    const g = new Grid(this.sx, h, this.sz);
    g.data = this.data.slice(0, h * layer);
    g.palette = this.palette.slice(); g.index = new Map(this.index); g.tiles = this.tiles;
    return g;
  }
  // Counts of each palette entry actually used.
  usage() {
    const c = new Uint32Array(this.palette.length);
    const d = this.data;
    for (let i = 0; i < d.length; i++) c[d[i]]++;
    return c;
  }
}

/* ---------- connection / shape pass (fences, panes, walls, stairs) ---------- */
function finalizeConnections(g) {
  const cls = [];
  const classify = id => {
    let c = cls[id];
    if (c !== undefined) return c;
    const st = g.palette[id];
    const n = stName(st);
    if (n === 'nether_brick_fence') c = 6;
    else if (/_fence$/.test(n)) c = 1;
    else if (/(_stained_glass_pane|^glass_pane|^iron_bars)$/.test(n)) c = 2;
    else if (/_wall$/.test(n)) c = 3;
    else if (/_stairs$/.test(n)) c = 4;
    else if (/_fence_gate$/.test(n)) c = 5;
    else c = isFullSolid(st) ? 9 : 0;
    cls[id] = c;
    return c;
  };
  const { sx, sy, sz, data } = g;
  const idAt = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) ? 0 : data[(y * sz + z) * sx + x];
  const axisOf = d => (d === 'east' || d === 'west') ? 'x' : 'z';
  const gateOk = (nid, d) => {
    const f = parseState(g.palette[nid]).props.facing || 'north';
    return axisOf(f) !== axisOf(d);
  };
  const changes = [];
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const id = data[(y * sz + z) * sx + x];
    if (!id) continue;
    const c = classify(id);
    if (c === 0 || c === 9 || c === 5) continue;
    const st = g.palette[id];
    const p = parseState(st);
    const props = Object.assign({}, p.props);
    if (c === 4) {
      props.shape = stairShape(g, x, y, z, props);
    } else {
      const conn = {};
      for (const d of HORIZ) {
        const v = DIRS[d];
        const nid = idAt(x + v[0], y, z + v[2]);
        const nc = nid ? classify(nid) : 0;
        let ok = false;
        if (c === 1 || c === 6) ok = nc === c || nc === 9 || (nc === 5 && gateOk(nid, d));
        else if (c === 2) ok = nc === 2 || nc === 3 || nc === 9;
        else if (c === 3) ok = nc === 3 || nc === 2 || nc === 9 || (nc === 5 && gateOk(nid, d));
        conn[d] = ok;
      }
      if (c === 3) {
        const aid = idAt(x, y + 1, z);
        const ac = aid ? classify(aid) : 0;
        const tallAbove = ac === 9 || ac === 3;
        for (const d of HORIZ) props[d] = conn[d] ? (tallAbove ? 'tall' : 'low') : 'none';
        const ns = conn.north && conn.south && !conn.east && !conn.west;
        const ew = conn.east && conn.west && !conn.north && !conn.south;
        const postAbove = aid && ac !== 9 && ac !== 3;
        props.up = (!(ns || ew) || postAbove) ? 'true' : 'false';
      } else {
        for (const d of HORIZ) props[d] = conn[d] ? 'true' : 'false';
      }
    }
    const ns = S(p.name, props);
    if (ns !== st) changes.push([(y * sz + z) * sx + x, ns]);
  }
  for (const [i, ns] of changes) data[i] = g.id(ns);
}

function stairShape(g, x, y, z, pr) {
  const f = pr.facing || 'north';
  const half = pr.half || 'bottom';
  const isStair = st => /_stairs$/.test(stName(st));
  const nb = d => { const v = DIRS[d]; return g.get(x + v[0], y, z + v[2]); };
  const axis = d => (d === 'east' || d === 'west') ? 'x' : 'z';
  const canTake = d => {
    const s2 = nb(d);
    if (!isStair(s2)) return true;
    const p2 = parseState(s2).props;
    return (p2.facing || 'north') !== f || (p2.half || 'bottom') !== half;
  };
  const behind = nb(f);
  if (isStair(behind)) {
    const p2 = parseState(behind).props;
    const d2 = p2.facing || 'north';
    if ((p2.half || 'bottom') === half && axis(d2) !== axis(f) && canTake(OPP[d2])) return d2 === CCW[f] ? 'outer_left' : 'outer_right';
  }
  const front = nb(OPP[f]);
  if (isStair(front)) {
    const p3 = parseState(front).props;
    const d3 = p3.facing || 'north';
    if ((p3.half || 'bottom') === half && axis(d3) !== axis(f) && canTake(d3)) return d3 === CCW[f] ? 'inner_left' : 'inner_right';
  }
  return 'straight';
}
