/* Megabase Maker - 3D preview: texture atlas, chunked voxel mesher with ambient occlusion, orbit camera, picking, cut-away */
'use strict';

const FACES = [ // dir, normal, 4 corners (unit cube) CCW from outside, uv from local position
  { d: 'east', n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], uv: p => [1 - p[2], p[1]], shade: 0.78 },
  { d: 'west', n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uv: p => [p[2], p[1]], shade: 0.78 },
  { d: 'up', n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], uv: p => [p[0], 1 - p[2]], shade: 1.0 },
  { d: 'down', n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uv: p => [p[0], p[2]], shade: 0.55 },
  { d: 'south', n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uv: p => [p[0], p[1]], shade: 0.88 },
  { d: 'north', n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], uv: p => [1 - p[0], p[1]], shade: 0.88 },
];
const OPPF = [1, 0, 3, 2, 5, 4];
const AXIS = [0, 0, 1, 1, 2, 2];
const PLANE = [[1, 2], [1, 2], [0, 2], [0, 2], [0, 1], [0, 1]]; // the two in-plane axes of each face
const FULL = [0, 0, 16, 16];
const AO_LEVELS = [0.5, 0.68, 0.84, 1];
const CHUNK = 32;
const texKey = t => typeof t === 'string' ? t : JSON.stringify(t);
function dropArray() { this.array = null; } // free the copy in memory once the GPU has the buffer
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

class Atlas {
  constructor() {
    this.size = 1024; this.cell = 18; this.per = Math.floor(this.size / this.cell);
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = this.size;
    this.ctx = this.canvas.getContext('2d');
    this.slots = new Map();
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.magFilter = THREE.NearestFilter; this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
    this.dirty = false;
  }
  // returns [u0, v0, u1, v1] for a tile key, painting it on first use
  uv(key) {
    let s = this.slots.get(key);
    if (s) return s;
    const i = this.slots.size;
    if (i >= this.per * this.per) return this.uv('noise:ff00ff');
    const x = (i % this.per) * this.cell, y = Math.floor(i / this.per) * this.cell;
    const px = paintTile(key);
    const img = this.ctx.createImageData(18, 18);
    for (let yy = 0; yy < 18; yy++) for (let xx = 0; xx < 18; xx++) {
      const sx = Math.min(15, Math.max(0, xx - 1)), sy = Math.min(15, Math.max(0, yy - 1));
      const si = (sy * 16 + sx) * 4, di = (yy * 18 + xx) * 4;
      img.data[di] = px[si]; img.data[di + 1] = px[si + 1]; img.data[di + 2] = px[si + 2]; img.data[di + 3] = px[si + 3];
    }
    this.ctx.putImageData(img, x, y);
    const S2 = this.size;
    s = [(x + 1) / S2, 1 - (y + 17) / S2, (x + 17) / S2, 1 - (y + 1) / S2];
    this.slots.set(key, s); this.dirty = true;
    return s;
  }
}

// One render layer of one chunk: quads in growable typed arrays, copied to exact size for the GPU.
class MeshBuf {
  constructor() { this.n = 0; this.cap = 0; this.grow(8192); }
  grow(cap) {
    const p = new Float32Array(cap * 12), u = new Float32Array(cap * 8), c = new Uint8Array(cap * 12), f = new Uint8Array(cap);
    if (this.n) { p.set(this.p.subarray(0, this.n * 12)); u.set(this.u.subarray(0, this.n * 8)); c.set(this.c.subarray(0, this.n * 12)); f.set(this.f.subarray(0, this.n)); }
    this.p = p; this.u = u; this.c = c; this.f = f; this.cap = cap;
  }
  quad(P, UV, C, flip) {
    if (this.n === this.cap) this.grow(this.cap * 2);
    const q = this.n++, p = this.p, u = this.u, c = this.c;
    let o = q * 12, t = q * 8;
    for (let k = 0; k < 4; k++, o += 3, t += 2) {
      p[o] = P[k][0]; p[o + 1] = P[k][1]; p[o + 2] = P[k][2];
      c[o] = c[o + 1] = c[o + 2] = (C[k] * 255 + 0.5) | 0;
      u[t] = UV[k][0]; u[t + 1] = UV[k][1];
    }
    this.f[q] = flip ? 1 : 0;
  }
  geometry() {
    const n = this.n, g = new THREE.BufferGeometry();
    const idx = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6);
    for (let q = 0, i = 0; q < n; q++, i += 6) {
      const b = q * 4;
      if (this.f[q]) { idx[i] = b + 1; idx[i + 1] = b + 2; idx[i + 2] = b + 3; idx[i + 3] = b + 1; idx[i + 4] = b + 3; idx[i + 5] = b; }
      else { idx[i] = b; idx[i + 1] = b + 1; idx[i + 2] = b + 2; idx[i + 3] = b; idx[i + 4] = b + 2; idx[i + 5] = b + 3; }
    }
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 8), 2).onUpload(dropArray));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 12), 3, true).onUpload(dropArray));
    g.setIndex(new THREE.BufferAttribute(idx, 1).onUpload(dropArray));
    g.computeBoundingSphere();
    g.attributes.position.onUpload(dropArray);
    return g;
  }
}

function boxFaceTex(t, face) {
  if (typeof t === 'string') return t;
  if (t.all) return t.all;
  return t[face] || (face === 'up' || face === 'down' ? (t.up || t.side) : t.side) || t.up;
}

// Is a face rectangle r on side f of a block hidden by its neighbour N?
function covered(N, f, r, layer) {
  if (N.occ) return true;
  const E = N.edges && N.edges[OPPF[f]];
  if (!E) return false;
  for (const e of E) if ((e.layer === 0 || e.layer === layer) && e.r[0] <= r[0] && e.r[1] <= r[1] && e.r[2] >= r[2] && e.r[3] >= r[3]) return true;
  return false;
}

// Shaped blocks: merge boxes that make one straight piece, drop faces hidden inside the block, and note which faces
// touch the cell's sides so neighbours can hide faces that meet them exactly (pane to pane, slab to slab, wall to wall).
function prepBoxes(I, m, atlas) {
  const bs = m.boxes.map(b => {
    const layer = b.layer !== undefined ? b.layer : m.layer;
    const em = !!(b.emissive || (m.emissive && b.emissive !== false && layer === 0 && /^lamp:/.test(boxFaceTex(b.t, 'up'))));
    return { b: b.b.slice(), t: b.t, key: texKey(b.t), layer, em };
  });
  for (let merged = true; merged;) {
    merged = false;
    scan: for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
      const A = bs[i], B = bs[j];
      if (A.key !== B.key || A.layer !== B.layer || A.em !== B.em) continue;
      for (let ax = 0; ax < 3; ax++) {
        const o1 = (ax + 1) % 3, o2 = (ax + 2) % 3;
        if (A.b[o1] !== B.b[o1] || A.b[o1 + 3] !== B.b[o1 + 3] || A.b[o2] !== B.b[o2] || A.b[o2 + 3] !== B.b[o2 + 3]) continue;
        if (A.b[ax + 3] < B.b[ax] || B.b[ax + 3] < A.b[ax]) continue;
        A.b[ax] = Math.min(A.b[ax], B.b[ax]); A.b[ax + 3] = Math.max(A.b[ax + 3], B.b[ax + 3]);
        bs.splice(j, 1); merged = true; break scan;
      }
    }
  }
  I.faces = []; I.edges = [[], [], [], [], [], []];
  for (const B of bs) for (let f = 0; f < 6; f++) {
    const F = FACES[f], a = AXIS[f], pos = F.n[a] > 0 ? B.b[a + 3] : B.b[a], [p0, p1] = PLANE[f];
    const r = [B.b[p0], B.b[p1], B.b[p0 + 3], B.b[p1 + 3]];
    if (r[0] >= r[2] || r[1] >= r[3]) continue;
    const hidden = bs.some(C => C !== B && (C.layer === 0 || C.layer === B.layer) &&
      (F.n[a] > 0 ? C.b[a] <= pos && C.b[a + 3] > pos : C.b[a] < pos && C.b[a + 3] >= pos) &&
      C.b[p0] <= r[0] && C.b[p1] <= r[1] && C.b[p0 + 3] >= r[2] && C.b[p1 + 3] >= r[3]);
    if (hidden) continue;
    const edge = F.n[a] > 0 ? pos >= 16 : pos <= 0;
    if (edge) I.edges[f].push({ r, layer: B.layer });
    const t = atlas.uv(boxFaceTex(B.t, F.d)), lp = [], uv = [];
    for (let k = 0; k < 4; k++) {
      const v = F.v[k], q = [(v[0] ? B.b[3] : B.b[0]) / 16, (v[1] ? B.b[4] : B.b[1]) / 16, (v[2] ? B.b[5] : B.b[2]) / 16];
      const w = F.uv(q);
      lp.push(q); uv.push([t[0] + (t[2] - t[0]) * w[0], t[1] + (t[3] - t[1]) * w[1]]);
    }
    I.faces.push({ f, edge, r, layer: B.layer, lp, uv, col: B.em ? 1 : F.shade });
  }
  if (!I.edges.some(e => e.length)) I.edges = null;
}

function prepPalette(palette, atlas) {
  return palette.map(st => {
    const m = blockModel(st), pr = parseState(st).props;
    const I = { m, kind: m.kind, occ: m.kind === 'cube' && m.full === true, edges: null, faces: null, cube: null, cross: null };
    if (m.kind === 'cube') {
      const axis = m.axis || pr.axis;
      I.cube = FACES.map(F => {
        let key;
        if (axis === 'x') key = F.d === 'east' || F.d === 'west' ? (m.tex.up || m.tex.all) : (m.tex.side || m.tex.all);
        else if (axis === 'z') key = F.d === 'north' || F.d === 'south' ? (m.tex.up || m.tex.all) : (m.tex.side || m.tex.all);
        else key = faceTex(m.tex, F.d, pr.facing);
        const t = atlas.uv(key);
        return F.v.map(v => { const w = F.uv(v); return [t[0] + (t[2] - t[0]) * w[0], t[1] + (t[3] - t[1]) * w[1]]; });
      });
    } else if (m.kind === 'boxes') {
      prepBoxes(I, m, atlas);
      if (m.cross) I.cross = m.cross.map(c => ({ c, t: atlas.uv(c.t) }));
    }
    return I;
  });
}

// Mesh the columns x0..x1, z0..z1 of the grid into three buffers (opaque, cutout, translucent).
function meshChunk(V, x0, x1, z0, z1, bufs) {
  const { sx, sy, sz, data } = V.grid, info = V.info;
  const idAt = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= sx || y >= sy || z >= sz) ? 0 : data[(y * sz + z) * sx + x];
  const occAt = (x, y, z) => info[idAt(x, y, z)].occ ? 1 : 0;
  const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], UV = [[0, 0], [0, 0], [0, 0], [0, 0]], C = [1, 1, 1, 1];
  const a = [0, 0, 0], b = [0, 0, 0];
  for (let y = 0; y < sy; y++) for (let z = z0; z <= z1; z++) {
    let i = (y * sz + z) * sx + x0;
    for (let x = x0; x <= x1; x++, i++) {
      const id = data[i];
      if (!id) continue;
      const I = info[id], m = I.m;
      if (I.kind === 'cube') {
        const buf = bufs[m.layer];
        for (let f = 0; f < 6; f++) {
          const F = FACES[f], nx = x + F.n[0], ny = y + F.n[1], nz = z + F.n[2];
          const nid = idAt(nx, ny, nz), N = info[nid];
          if (N.occ) continue;
          if (m.cullSame && nid === id) continue;
          if (m.water && N.m.water) continue;
          if (m.layer === 0 && !m.full && N.kind === 'cube' && N.m.layer === 0 && nid === id) continue;
          if (N.edges && covered(N, f, FULL, m.layer)) continue;
          const uvs = I.cube[f];
          for (let k = 0; k < 4; k++) {
            const v = F.v[k];
            P[k][0] = x + v[0]; P[k][1] = y + v[1]; P[k][2] = z + v[2];
            UV[k][0] = uvs[k][0]; UV[k][1] = uvs[k][1];
            if (m.emissive) { C[k] = 1; continue; }
            if (m.layer !== 0) { C[k] = F.shade; continue; }
            // ambient occlusion from the three blocks around this corner on the outside of the face
            a[0] = a[1] = a[2] = b[0] = b[1] = b[2] = 0;
            let ai = 0;
            for (let ax = 0; ax < 3; ax++) { if (F.n[ax]) continue; const s = v[ax] ? 1 : -1; if (ai === 0) a[ax] = s; else b[ax] = s; ai++; }
            const s1 = occAt(nx + a[0], ny + a[1], nz + a[2]), s2 = occAt(nx + b[0], ny + b[1], nz + b[2]);
            const cr = occAt(nx + a[0] + b[0], ny + a[1] + b[1], nz + a[2] + b[2]);
            C[k] = F.shade * AO_LEVELS[s1 && s2 ? 0 : 3 - (s1 + s2 + cr)];
          }
          buf.quad(P, UV, C, C[0] + C[2] < C[1] + C[3]);
        }
        continue;
      }
      if (I.kind !== 'boxes') continue;
      for (const fc of I.faces) {
        if (fc.edge) {
          const F = FACES[fc.f], N = info[idAt(x + F.n[0], y + F.n[1], z + F.n[2])];
          if (N.occ || (N.edges && covered(N, fc.f, fc.r, fc.layer))) continue;
        }
        for (let k = 0; k < 4; k++) {
          P[k][0] = x + fc.lp[k][0]; P[k][1] = y + fc.lp[k][1]; P[k][2] = z + fc.lp[k][2];
          UV[k][0] = fc.uv[k][0]; UV[k][1] = fc.uv[k][1]; C[k] = fc.col;
        }
        bufs[fc.layer].quad(P, UV, C, false);
      }
      if (I.cross) for (const { c, t } of I.cross) {
        const i0 = (c.inset || 0) / 16, i1 = 1 - i0, y0 = c.y0 / 16, y1 = c.y1 / 16, col = c.emissive ? 1 : 0.9;
        const v0 = t[1] + (t[3] - t[1]) * y0, v1 = t[1] + (t[3] - t[1]) * y1;
        for (const [ax, az, bx2, bz] of [[i0, i0, i1, i1], [i0, i1, i1, i0]]) {
          P[0][0] = x + ax; P[0][1] = y + y0; P[0][2] = z + az; P[1][0] = x + bx2; P[1][1] = y + y0; P[1][2] = z + bz;
          P[2][0] = x + bx2; P[2][1] = y + y1; P[2][2] = z + bz; P[3][0] = x + ax; P[3][1] = y + y1; P[3][2] = z + az;
          UV[0][0] = t[0]; UV[0][1] = v0; UV[1][0] = t[2]; UV[1][1] = v0; UV[2][0] = t[2]; UV[2][1] = v1; UV[3][0] = t[0]; UV[3][1] = v1;
          C[0] = C[1] = C[2] = C[3] = col;
          bufs[1].quad(P, UV, C, false);
        }
      }
    }
  }
}

// The lid for a cut-away: top faces of the blocks in layer `cut` that the block above was hiding.
function meshCap(V, cut, bufs) {
  const { sx, sy, sz, data } = V.grid, info = V.info, y = cut;
  if (y < 0 || y >= sy - 1) return;
  const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], UV = [[0, 0], [0, 0], [0, 0], [0, 0]], C = [1, 1, 1, 1];
  const F = FACES[2];
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const id = data[(y * sz + z) * sx + x];
    if (!id) continue;
    const I = info[id], m = I.m, aid = data[((y + 1) * sz + z) * sx + x], N = info[aid];
    if (I.kind === 'cube') {
      const hid = N.occ || (m.cullSame && aid === id) || (m.water && N.m.water) || (m.layer === 0 && !m.full && N.kind === 'cube' && N.m.layer === 0 && aid === id) || (N.edges && covered(N, 2, FULL, m.layer));
      if (!hid) continue;
      for (let k = 0; k < 4; k++) { const v = F.v[k]; P[k][0] = x + v[0]; P[k][1] = y + v[1]; P[k][2] = z + v[2]; UV[k][0] = I.cube[2][k][0]; UV[k][1] = I.cube[2][k][1]; C[k] = 1; }
      bufs[m.layer].quad(P, UV, C, false);
    } else if (I.kind === 'boxes') {
      for (const fc of I.faces) {
        if (fc.f !== 2 || !fc.edge || !(N.occ || (N.edges && covered(N, 2, fc.r, fc.layer)))) continue;
        for (let k = 0; k < 4; k++) { P[k][0] = x + fc.lp[k][0]; P[k][1] = y + fc.lp[k][1]; P[k][2] = z + fc.lp[k][2]; UV[k][0] = fc.uv[k][0]; UV[k][1] = fc.uv[k][1]; C[k] = 1; }
        bufs[fc.layer].quad(P, UV, C, false);
      }
    }
  }
}

class Viewer {
  constructor(el, opts) {
    this.el = el; this.opts = opts || {};
    this.ok = typeof THREE !== 'undefined' && typeof THREE.OrbitControls === 'function';
    if (this.ok) { try { this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch (e) { this.ok = false; } }
    if (!this.ok) { el.innerHTML = '<div class="viewer-msg">The 3D preview needs WebGL and the three.js library, which did not load. Building and saving still work.</div>'; return; }
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
    this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12; this.controls.screenSpacePanning = true;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.controls.addEventListener('start', () => { this.anim = null; });
    this.atlas = new Atlas();
    const base = { map: this.atlas.tex, vertexColors: true };
    this.mats = [new THREE.MeshBasicMaterial(base), new THREE.MeshBasicMaterial(Object.assign({ alphaTest: 0.5, side: THREE.DoubleSide }, base)),
      new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, side: THREE.DoubleSide }, base))];
    this.chunks = new THREE.Group(); this.caps = new THREE.Group(); this.scene.add(this.chunks, this.caps);
    this.bufs = [new MeshBuf(), new MeshBuf(), new MeshBuf()];
    this.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); this.clipOn = [this.plane]; this.clipOff = [];
    this.hl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), new THREE.LineBasicMaterial({ color: 0xffffff }));
    this.hl.visible = false; this.scene.add(this.hl);
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xf5c443, depthTest: false, transparent: true, opacity: 0.95 }));
    this.outline.renderOrder = 5; this.outline.visible = false; this.scene.add(this.outline);
    this.grid = null; this.cut = null; this.dirty = true; this.job = 0; this.faces = 0;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el);
    this.renderer.domElement.addEventListener('pointermove', e => this.onMove(e));
    this.renderer.domElement.addEventListener('pointerleave', () => { this.hl.visible = false; this.dirty = true; if (this.opts.onHover) this.opts.onHover(null); });
    this.resize();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (this.anim) this.stepAnim();
      if (this.controls.update()) this.dirty = true;
      if (this.dirty) { this.dirty = false; this.renderer.render(this.scene, this.camera); }
    };
    loop();
  }
  setBackground(color) { if (!this.ok) return; this.scene.background = new THREE.Color(color); this.dirty = true; }
  resize() {
    if (!this.ok) return;
    const w = Math.max(10, this.el.clientWidth), h = Math.max(10, this.el.clientHeight);
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dirty = true;
  }
  empty(group) { for (const c of group.children.slice()) { c.geometry.dispose(); group.remove(c); } }
  addMeshes(group) {
    this.bufs.forEach((b, i) => {
      if (!b.n) return;
      const mesh = new THREE.Mesh(b.geometry(), this.mats[i]);
      mesh.renderOrder = i; mesh.matrixAutoUpdate = false;
      group.add(mesh); if (group === this.chunks) this.faces += b.n;
      b.n = 0;
    });
  }
  flushAtlas() { if (this.atlas.dirty) { this.atlas.tex.needsUpdate = true; this.atlas.dirty = false; } }
  // Show a grid. It is meshed a few chunks per frame, nearest the middle first, so the page never locks up.
  // Resolves true when every chunk is drawn, false if another grid replaced it first.
  async setGrid(grid, opts) {
    if (!this.ok) return false;
    opts = opts || {};
    const job = ++this.job, first = !this.grid || opts.resetCamera;
    this.grid = grid; this.faces = 0;
    this.info = prepPalette(grid.palette, this.atlas);
    this.empty(this.chunks); this.outline.visible = false;
    this.cut = opts.cut === undefined || opts.cut === null || opts.cut >= grid.sy - 1 ? null : opts.cut;
    this.applyCut();
    if (this.ground) { this.scene.remove(this.ground); this.ground.geometry.dispose(); }
    const span = Math.max(grid.sx, grid.sz) + 16;
    this.ground = new THREE.GridHelper(span, Math.round(span / 4), 0x667766, 0x445044);
    this.ground.position.set(grid.sx / 2, -0.01, grid.sz / 2); this.ground.material.transparent = true; this.ground.material.opacity = 0.35;
    this.scene.add(this.ground);
    if (first) this.resetView(opts.view || 'iso');
    const list = [];
    for (let z = 0; z < grid.sz; z += CHUNK) for (let x = 0; x < grid.sx; x += CHUNK) list.push([x, z, Math.hypot(x + CHUNK / 2 - grid.sx / 2, z + CHUNK / 2 - grid.sz / 2)]);
    list.sort((p, q) => p[2] - q[2]);
    let t0 = performance.now();
    for (let k = 0; k < list.length; k++) {
      const [x0, z0] = list[k];
      meshChunk(this, x0, Math.min(grid.sx - 1, x0 + CHUNK - 1), z0, Math.min(grid.sz - 1, z0 + CHUNK - 1), this.bufs);
      this.addMeshes(this.chunks);
      if (k < list.length - 1 && performance.now() - t0 > 14) {
        this.flushAtlas(); this.dirty = true;
        if (opts.onProgress) opts.onProgress((k + 1) / list.length);
        await nextFrame();
        if (job !== this.job) return false;
        t0 = performance.now();
      }
    }
    this.flushAtlas(); this.dirty = true;
    if (opts.onProgress) opts.onProgress(1);
    return true;
  }
  // Hide everything above layer y (null shows it all). The clipping plane is instant; only the lid is meshed.
  setCut(y) {
    if (!this.ok || !this.grid) return;
    this.cut = y === null || y === undefined || y >= this.grid.sy - 1 ? null : Math.max(0, y);
    this.applyCut();
  }
  applyCut() {
    this.empty(this.caps);
    if (this.cut === null) this.renderer.clippingPlanes = this.clipOff;
    else {
      this.plane.constant = this.cut + 1.002;
      this.renderer.clippingPlanes = this.clipOn;
      meshCap(this, this.cut, this.bufs);
      this.addMeshes(this.caps); this.flushAtlas();
    }
    this.dirty = true;
  }
  fit(lo, hi, dir) {
    const c = lo.clone().add(hi).multiplyScalar(0.5), R = lo.distanceTo(hi);
    const corners = [];
    for (const x of [lo.x, hi.x]) for (const y of [lo.y, hi.y]) for (const z of [lo.z, hi.z]) corners.push(new THREE.Vector3(x, y, z));
    const cam = this.camera.clone();
    let d = R * 1.5;
    for (let it = 0; it < 6; it++) {
      cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld();
      let m = 0;
      for (const p of corners) { const q = p.clone().project(cam); m = Math.max(m, Math.abs(q.x), Math.abs(q.y)); }
      d *= Math.max(0.3, m / 0.9);
    }
    return { target: c, pos: c.clone().addScaledVector(dir, d) };
  }
  resetView(mode) {
    if (!this.ok || !this.grid) return;
    const g = this.grid, R = Math.max(g.sx, g.sy, g.sz);
    const dir = mode === 'top' ? new THREE.Vector3(0.001, 1, 0.0005) : mode === 'front' ? new THREE.Vector3(-1, 0.25, 0.02)
      : mode === 'south' ? new THREE.Vector3(0.02, 0.12, 1) : new THREE.Vector3(-0.85, 0.75, 0.95);
    dir.normalize();
    this.camera.far = R * 30; this.camera.near = Math.max(0.05, R / 2000); this.camera.updateProjectionMatrix();
    const v = this.fit(new THREE.Vector3(0, 0, 0), new THREE.Vector3(g.sx, g.sy * (g.sy > Math.max(g.sx, g.sz) * 0.6 ? 1 : 0.72), g.sz), dir);
    this.anim = null;
    this.camera.position.copy(v.pos); this.controls.target.copy(v.target); this.controls.update(); this.dirty = true;
  }
  // Fly the camera to a box [x0, y0, z0, x1, y1, z1] (inclusive block coordinates) and outline it.
  focusBox(b, opts) {
    if (!this.ok || !this.grid || !b) return;
    const lo = new THREE.Vector3(b[0], Math.max(0, b[1]), b[2]), hi = new THREE.Vector3(b[3] + 1, Math.min(this.grid.sy, b[4] + 1), b[5] + 1);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    if (dir.y < 0.3 || dir.y > 0.92) dir.set(-0.85, 0.75, 0.95).normalize();
    const v = this.fit(lo, hi, dir);
    this.outline.scale.set(hi.x - lo.x + 0.3, hi.y - lo.y + 0.3, hi.z - lo.z + 0.3);
    this.outline.position.copy(v.target); this.outline.visible = !(opts && opts.outline === false);
    if (opts && opts.instant) { this.anim = null; this.camera.position.copy(v.pos); this.controls.target.copy(v.target); this.controls.update(); }
    else this.anim = { t0: performance.now(), dur: 650, p0: this.camera.position.clone(), q0: this.controls.target.clone(), p1: v.pos, q1: v.target };
    this.dirty = true;
  }
  clearFocus() { if (this.ok && this.outline.visible) { this.outline.visible = false; this.dirty = true; } }
  stepAnim() {
    const A = this.anim, t = Math.min(1, (performance.now() - A.t0) / A.dur), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    this.camera.position.lerpVectors(A.p0, A.p1, e); this.controls.target.lerpVectors(A.q0, A.q1, e);
    this.dirty = true;
    if (t >= 1) this.anim = null;
  }
  // DDA ray march through the grid to find the block under the pointer
  onMove(e) {
    if (!this.grid || !this.opts.onHover) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    const hit = this.pick(ray.ray.origin, ray.ray.direction);
    if (hit) { this.hl.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5); this.hl.visible = true; }
    else this.hl.visible = false;
    this.dirty = true;
    this.opts.onHover(hit, e);
  }
  pick(o, d) {
    const g = this.grid, top = this.cut === null ? g.sy - 1 : Math.min(g.sy - 1, this.cut);
    let tmin = 0, tmax = 1e9;
    const lo = [0, 0, 0], hi = [g.sx, top + 1, g.sz], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(D[a]) < 1e-9) { if (O[a] < lo[a] || O[a] > hi[a]) return null; continue; }
      let t1 = (lo[a] - O[a]) / D[a], t2 = (hi[a] - O[a]) / D[a];
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    }
    if (tmin > tmax) return null;
    const p = O.map((v, a) => v + D[a] * (tmin + 1e-4));
    const c = p.map((v, a) => Math.min(hi[a] - 1, Math.max(0, Math.floor(v))));
    const step = D.map(v => v > 0 ? 1 : -1);
    const tD = D.map(v => Math.abs(1 / (v || 1e-9)));
    const tM = D.map((v, a) => v > 0 ? (c[a] + 1 - p[a]) / v : v < 0 ? (p[a] - c[a]) / -v : 1e9);
    for (let i = 0; i < 3000; i++) {
      if (c[0] < 0 || c[1] < 0 || c[2] < 0 || c[0] >= g.sx || c[1] > top || c[2] >= g.sz) return null;
      const st = g.get(c[0], c[1], c[2]);
      if (st !== 'air') return { x: c[0], y: c[1], z: c[2], state: st };
      const a = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : (tM[1] < tM[2] ? 1 : 2);
      c[a] += step[a]; tM[a] += tD[a];
    }
    return null;
  }
  // PNG of the current view, without the hover box
  async picture() {
    if (!this.ok || !this.grid) return null;
    const hv = this.hl.visible; this.hl.visible = false;
    this.renderer.render(this.scene, this.camera);
    const blob = await new Promise(res => this.renderer.domElement.toBlob(res, 'image/png'));
    this.hl.visible = hv; this.dirty = true;
    return blob;
  }
  // Square snapshot (for the .litematic preview) rendered from the current camera
  snapshot(size) {
    if (!this.ok || !this.grid) return null;
    const rt = new THREE.WebGLRenderTarget(size * 2, size * 2);
    const cam = this.camera.clone(); cam.aspect = 1; cam.updateProjectionMatrix();
    const hv = this.hl.visible, ov = this.outline.visible; this.hl.visible = false; this.outline.visible = false;
    this.renderer.setRenderTarget(rt); this.renderer.render(this.scene, cam); this.renderer.setRenderTarget(null);
    this.hl.visible = hv; this.outline.visible = ov;
    const buf = new Uint8Array(size * size * 16);
    this.renderer.readRenderTargetPixels(rt, 0, 0, size * 2, size * 2, buf);
    rt.dispose();
    const out = new Int32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let r = 0, gg = 0, b = 0;
      for (let k = 0; k < 4; k++) { const i = (((size * 2 - 1 - (y * 2 + (k >> 1))) * size * 2) + x * 2 + (k & 1)) * 4; r += buf[i]; gg += buf[i + 1]; b += buf[i + 2]; }
      out[y * size + x] = (0xff << 24) | ((r >> 2) << 16) | ((gg >> 2) << 8) | (b >> 2);
    }
    this.dirty = true;
    return out;
  }
}
