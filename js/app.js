/* Megabase Maker - page wiring: base builder (in a worker), live 3D preview, district guide, materials list and exports */
'use strict';
{
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = escapeHtml;
  const STORE = 'megabase-maker:v2';
  const HASH = { base: 'mega-base', shape: 'shapes', art: 'pixel-art', open: 'open-file' };
  const PAL_NAMES = { wool: 'Wool', concrete: 'Concrete', terracotta: 'Terracotta', natural: 'Stone, wood and more' };
  const SETTING_SHORT = { hills: 'Hills', lake: 'Lake', cliff: 'Cliff', sky: 'Sky', cave: 'Cave' };
  const C0 = CONCEPTS[0];
  const DEFAULTS = {
    tab: 'base', target: 'modern', ground: true,
    base: { type: '', style: C0.style, setting: C0.setting, size: C0.size, seed: C0.seed, name: C0.name, auto: true, off: [] },
    recent: [],
    shape: { shape: 'sphere', radius: 12, height: 24, thickness: 1, hollow: true, block: 'stone_bricks' },
    art: { width: 64, palettes: ['wool', 'concrete'], dither: true, orientation: 'wall' },
  };
  const opts = JSON.parse(JSON.stringify(DEFAULTS));
  const results = {};
  let current = null, cut = null, focusIx = -1, downloads = null, dlReady = null, matCache = null;
  const inHost = !!(window.claude && typeof window.claude.use === 'function');

  /* ---------- options: merge, check, remember ---------- */
  function merge(into, from) {
    if (!from || typeof from !== 'object') return;
    for (const k of Object.keys(into)) {
      const v = from[k];
      if (v === undefined || v === null) continue;
      if (Array.isArray(into[k])) { if (Array.isArray(v)) into[k] = v.filter(x => typeof x === 'string'); }
      else if (typeof into[k] === 'object') merge(into[k], v);
      else if (typeof v === typeof into[k]) into[k] = v;
    }
  }
  function cleanBlock(s) {
    const v = String(s || '').toLowerCase().trim().replace(/^minecraft:/, '').replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
    return v || 'stone_bricks';
  }
  function sanitize() {
    const b = opts.base, s = opts.shape, a = opts.art;
    if (!HASH[opts.tab]) opts.tab = 'base';
    if (!MC_TARGETS[opts.target]) opts.target = 'modern';
    // no type yet (a first visit, or a page saved before there were types): start on a random kind of base, not the classic village
    opts.recent = opts.recent.filter(k => ARCHETYPES[k]).slice(0, RECENT);
    if (b.type !== 'settlement' && !ARCHETYPES[b.type]) { b.type = pickType(); noteRecent(b.type); b.seed = newSeed(); b.name = ''; b.auto = false; }
    if (!STYLES[b.style]) b.style = C0.style;
    if (!SETTINGS[b.setting]) b.setting = C0.setting;
    if (!BASE_SIZES[b.size]) b.size = C0.size;
    b.seed = clamp(Math.round(b.seed) || 1, 1, 999999);
    b.name = b.name.slice(0, 40);
    b.off = b.off.filter(k => BASE_FEATURES[k]);
    if (!SHAPES[s.shape]) s.shape = 'sphere';
    s.radius = clamp(Math.round(s.radius) || 12, 2, 64);
    s.height = clamp(Math.round(s.height) || 24, 2, 160);
    s.thickness = clamp(Math.round(s.thickness) || 1, 1, 8);
    s.block = cleanBlock(s.block);
    a.width = clamp(Math.round(a.width / 4) * 4 || 64, 16, 256);
    a.palettes = a.palettes.filter(p => ART_PALETTES[p]);
    if (!a.palettes.length) a.palettes = ['wool', 'concrete'];
    if (a.orientation !== 'floor') a.orientation = 'wall';
  }
  function remember() { try { localStorage.setItem(STORE, JSON.stringify(opts)); } catch (e) { /* storage can be switched off */ } }
  function recall() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }

  /* ---------- small helpers ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4200);
  }
  const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dims = g => g.sx + ' × ' + g.sz + ' blocks, ' + g.sy + ' tall';
  function markSeg(sel, attr, val) { for (const b of $$(sel + ' button')) b.setAttribute('aria-checked', String(b.dataset[attr] === val)); }
  function dropZone(el, onFile) {
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', e => {
      e.preventDefault(); el.classList.remove('over');
      const f = e.dataTransfer && e.dataTransfer.files[0];
      if (f) onFile(f);
    });
  }
  function shadeHex(hex, f) { const c = hexToRgb(hex); return rgbToHex(c[0] * f, c[1] * f, c[2] * f); }
  /* ---------- megabase types and the Generate button ---------- */
  const TYPES = Object.assign({}, ARCHETYPES, { settlement: { name: 'Classic village', short: 'Classic', swatch: ['#46464a', '#2a2a2c', '#c98a3c'], blurb: 'The original generator: a village of halls, wings and towers around the storage hall, in one of five styles and five places to build.' } });
  const RECENT = 6;
  const isArch = b => b.type !== 'settlement' && !!ARCHETYPES[b.type];
  function rand32() {
    try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0]; } catch (e) { return Math.floor(Math.random() * 4294967295); }
  }
  const newSeed = () => 1 + (rand32() % 999999);
  // a random type that is not one of the recent ones, and not of the same family as the last one
  function pickType() {
    const recent = opts.recent || [], last = ARCHETYPES[recent[0]];
    let pool = ARCH_KEYS.filter(k => !recent.includes(k) && (!last || ARCHETYPES[k].family !== last.family));
    if (!pool.length) pool = ARCH_KEYS.filter(k => k !== recent[0]);
    return pool[rand32() % pool.length];
  }
  function noteRecent(k) { if (ARCHETYPES[k]) opts.recent = [k].concat(opts.recent.filter(x => x !== k)).slice(0, RECENT); }
  const defaultName = b => isArch(b) ? ARCHETYPES[b.type].name : STYLES[b.style].short + ' ' + titleCase(SETTINGS[b.setting].name.split(' ').pop()) + ' Megabase';
  const conceptOf = b => CONCEPTS.find(c => c.style === b.style && c.setting === b.setting && c.size === b.size && c.seed === b.seed) || null;

  /* ---------- pictures for the pickers ---------- */
  // little isometric house in a style's three colours: walls, roof, door and window
  function isoIcon(sw) {
    return '<svg viewBox="0 0 64 64" aria-hidden="true"><ellipse cx="32" cy="55" rx="25" ry="5" fill="rgba(0,0,0,.18)"/>' +
      '<path d="M10 19 32 30v24L10 43z" fill="' + sw[0] + '"/><path d="M32 30 54 19v24L32 54z" fill="' + shadeHex(sw[0], 0.72) + '"/>' +
      '<path d="M17 46.5 23 49.5v-9l-6-3z" fill="' + shadeHex(sw[2], 0.85) + '"/><path d="M39 41.5 47 37.5v-7l-8 4z" fill="' + sw[2] + '"/>' +
      '<path d="M10 19 32 30 32 2z" fill="' + sw[1] + '"/><path d="M32 30 54 19 32 2z" fill="' + shadeHex(sw[1], 0.68) + '"/>' +
      '<path d="M10.5 18.6 32 2.6" stroke="rgba(255,255,255,.5)" stroke-width="1.4" fill="none"/></svg>';
  }
  const SETTING_ART = {
    hills: '<rect width="64" height="64" rx="5" fill="#bfe0f7"/><path d="M0 40C12 26 24 30 34 38S54 28 64 32V64H0z" fill="#6cbd42"/><path d="M0 50C16 42 30 50 44 46S58 42 64 44V64H0z" fill="#3f8a26"/><path d="M0 58C18 53 38 62 64 55V64H0z" fill="#3f7fd0"/><path d="M45 31h3v6h-3z" fill="#6a4a2f"/><circle cx="46.5" cy="28" r="5" fill="#2f6b1e"/>',
    lake: '<rect width="64" height="64" rx="5" fill="#bfe0f7"/><path d="M0 38H64V64H0z" fill="#3f7fd0"/><path d="M0 46H64" stroke="#6ea6e8" stroke-width="1.5"/><path d="M0 34C8 31 14 33 20 38H0z" fill="#4f9a2c"/><path d="M64 33C56 31 50 34 46 38H64z" fill="#4f9a2c"/><ellipse cx="32" cy="41" rx="9" ry="3" fill="#6cbd42"/><path d="M31 30h2v10h-2z" fill="#6a4a2f"/><circle cx="32" cy="27" r="6" fill="#2f6b1e"/>',
    cliff: '<rect width="64" height="64" rx="5" fill="#bfe0f7"/><path d="M10 64V36h10V24h10V10h14v16h8v12h12V64z" fill="#8a8f96"/><path d="M44 10v16h8v12h12V64H44z" fill="#6d727a"/><path d="M10 36h10v3H10zM20 24h10v3H20zM30 10h14v3H30zM52 38h12v3H52zM44 26h8v3h-8z" fill="#5fae3a"/><path d="M33 4h3v6h-3z" fill="#2a2a2c"/>',
    sky: '<rect width="64" height="64" rx="5" fill="#cfe6fb"/><ellipse cx="48" cy="14" rx="9" ry="3.5" fill="#fff"/><path d="M12 30H44L36 42 29 56 24 42z" fill="#7a5233"/><path d="M12 30H44V34H12z" fill="#5fae3a"/><path d="M46 44H58L54 50 52 56 50 50z" fill="#7a5233"/><path d="M46 44H58V46H46z" fill="#5fae3a"/><path d="M24 22h8v8h-8z" fill="#e8ebe8"/><path d="M23 19 28 15 33 19z" fill="#3a3d42"/>',
    cave: '<rect width="64" height="64" rx="5" fill="#3a3f48"/><path d="M6 64V40Q32 8 58 40V64z" fill="#15181d"/><path d="M20 64V46h8v-6h8v6h8V64z" fill="#46464a"/><path d="M23 50h2v3h-2zM31 44h2v3h-2zM39 50h2v3h-2z" fill="#f5c443"/><path d="M14 30l2 6 2-6zM46 26l2 7 2-7zM30 18l2 5 2-5z" fill="#6d727a"/>',
  };
  const settingIcon = k => '<svg viewBox="0 0 64 64" aria-hidden="true">' + SETTING_ART[k] + '</svg>';
  const CONCEPT_ART = {
    hollowcrest: '<rect width="80" height="50" fill="#3c4268"/><circle cx="64" cy="11" r="5" fill="#f2e2b0"/><path d="M0 50V30h14v-8h12V14h16v10h10v8h14v-4h14v22z" fill="#5b6070"/><path d="M42 14v10h10v8h14v-4h14v22H42z" fill="#474b59"/><path d="M24 14V6h4V2l2-2 2 2v4h4v8z" fill="#26272c"/><path d="M14 22v-6h6v-4h4v10z" fill="#2c2d33"/><path d="M50 24v-5h8v5z" fill="#2c2d33"/><path d="M27 8h2v2h-2zM31 8h2v2h-2zM17 18h2v2h-2zM53 20h2v2h-2z" fill="#f5c443"/><path d="M14 22h12v1H14zM42 24h10v1H42z" fill="#6cbd42" opacity=".7"/>',
    willowmere: '<rect width="80" height="50" fill="#a9d0f6"/><path d="M0 34H80V50H0z" fill="#3f7fd0"/><path d="M0 40H80" stroke="#6ea6e8" stroke-width="1"/><path d="M0 31C14 28 24 30 30 34H0z" fill="#4f9a2c"/><path d="M80 30C66 28 56 31 52 34H80z" fill="#4f9a2c"/><path d="M37 36V18h6v18z" fill="#6a4a2f"/><circle cx="40" cy="14" r="12" fill="#3e7d22"/><circle cx="31" cy="18" r="7" fill="#4f9a2c"/><circle cx="50" cy="17" r="8" fill="#2f6b1e"/><path d="M8 31v-6h8v6zM62 30v-6h8v6z" fill="#b8a07a"/><path d="M7 25l5-4 5 4zM61 24l5-4 5 4z" fill="#5a3d24"/><path d="M16 33h20" stroke="#8a6a40" stroke-width="2"/>',
    meridian: '<rect width="80" height="50" fill="#f3c98f"/><path d="M0 38C20 32 40 36 80 32V50H0z" fill="#6c9e4b"/><path d="M10 40V26l8-5v5l8-5v5l8-5v5l8-5v19z" fill="#966153"/><path d="M10 26l8-5v5l8-5v5l8-5v5l8-5" stroke="#6c9e6b" stroke-width="2" fill="none"/><path d="M50 40V8h6v32z" fill="#7a4a3e"/><path d="M50 12h6v2h-6z" fill="#3a3a3e"/><circle cx="56" cy="5" r="3" fill="#d8d0c8"/><circle cx="62" cy="3" r="2.4" fill="#e6dfd8"/><path d="M60 40V28h14v12z" fill="#3a3a3e"/><path d="M14 32h3v3h-3zM22 32h3v3h-3zM30 32h3v3h-3z" fill="#f5c443"/><path d="M0 42h80" stroke="#55555a" stroke-width="1.5"/>',
  };
  const conceptArt = k => '<svg viewBox="0 0 80 50" aria-hidden="true">' + CONCEPT_ART[k] + '</svg>';

  /* ---------- the builder: in a worker where the browser allows it, otherwise right here ---------- */
  function rehydrate(r) {
    const o = r.grid, g = Object.create(Grid.prototype);
    Object.assign(g, { sx: o.sx, sy: o.sy, sz: o.sz, data: o.data, palette: o.palette, index: new Map(o.palette.map((s, i) => [s, i])), tiles: o.tiles instanceof Map ? o.tiles : new Map() });
    r.grid = g;
    return r;
  }
  const builder = (() => {
    let worker = null, ok = typeof Worker === 'function', seq = 0, job = null;
    function spawn() {
      try {
        worker = new Worker('js/worker.js');
        worker.onmessage = e => onMessage(e.data);
        worker.onerror = e => { if (e && e.preventDefault) e.preventDefault(); giveUp(); };
      } catch (e) { worker = null; ok = false; }
    }
    function giveUp() {
      ok = false;
      if (worker) { worker.terminate(); worker = null; }
      if (job) { const j = job; job = null; runHere(j); }
    }
    function onMessage(m) {
      if (!m || !job || m.id !== job.id) return;
      if (m.step) { job.onStep(m.step); return; }
      const j = job; job = null;
      if (m.error) runHere(j); // try once more on the page; a real fault shows up there too
      else j.resolve(rehydrate(m.result));
    }
    async function runHere(j) {
      await frame();
      if (j.dead) return;
      try { j.resolve(generateMegabase(Object.assign({}, j.opts, { onStep: j.onStep }))); } catch (e) { j.reject(e); }
    }
    return {
      run(o, onStep) {
        return new Promise((resolve, reject) => {
          if (job) { // a newer request replaces the one being built
            const old = job; job = null; old.dead = true;
            old.reject(Object.assign(new Error('replaced'), { replaced: true }));
            if (worker) { worker.terminate(); worker = null; }
          }
          const j = { id: ++seq, opts: o, onStep: onStep || (() => {}), resolve, reject };
          if (ok && !worker) spawn();
          if (ok && worker) { job = j; worker.postMessage({ id: j.id, opts: o }); }
          else runHere(j);
        });
      },
    };
  })();

  /* ---------- 3D preview ---------- */
  const screenEl = $('#screen'), viewEl = $('#view'), tip = $('#tip');
  const HIDE_PROPS = /^(waterlogged|north|south|east|west|up|down|distance|persistent|snowy|powered|occupied|triggered|age|stage|moisture|level|instrument|note|disarmed|attached|in_wall|power|has_book|lit|shape)$/;
  function onHover(hit, e) {
    if (!hit || !e || e.pointerType === 'touch') { tip.hidden = true; return; }
    const p = parseState(hit.state);
    const bits = Object.keys(p.props).filter(k => !HIDE_PROPS.test(k)).slice(0, 3).map(k => k.replace(/_/g, ' ') + ' ' + p.props[k]);
    const b = document.createElement('b'); b.textContent = titleCase(stName(hit.state));
    const s = document.createElement('span'); s.textContent = bits.concat('x ' + hit.x + ', y ' + hit.y + ', z ' + hit.z).join(' · ');
    tip.replaceChildren(b, s); tip.hidden = false;
    const r = screenEl.getBoundingClientRect();
    let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
    if (x + tip.offsetWidth > r.width - 8) x = e.clientX - r.left - tip.offsetWidth - 12;
    if (y + tip.offsetHeight > r.height - 8) y = e.clientY - r.top - tip.offsetHeight - 12;
    tip.style.transform = 'translate(' + Math.max(6, x) + 'px,' + Math.max(6, y) + 'px)';
  }
  const viewer = new Viewer(viewEl, { onHover });
  viewEl.addEventListener('pointerdown', () => screenEl.classList.add('used'), { once: true });
  function syncSky() { if (viewer.ok) viewer.setBackground(getComputedStyle(viewEl).backgroundColor); }

  /* ---------- the busy label: what is being built, then how much of the preview is drawn ---------- */
  const inflight = {}, steps = {};
  let shown = 0, drawP = -1;
  function paintBusy() {
    const el = $('#busy');
    if (inflight[opts.tab]) { $('#busyText').textContent = steps[opts.tab] + '…'; el.classList.remove('prog'); el.classList.add('on'); }
    else if (drawP >= 0 && drawP < 1) { $('#busyText').textContent = 'Drawing the preview'; el.style.setProperty('--p', Math.round(drawP * 100) + '%'); el.classList.add('on', 'prog'); }
    else el.classList.remove('on', 'prog');
  }

  async function display(res) {
    const my = ++shown, prev = current, g = res.grid;
    current = res; matCache = null; focusIx = -1;
    const reset = !prev || prev.kind !== res.kind || prev.grid.sx !== g.sx || prev.grid.sz !== g.sz;
    cut = res.defaultCut != null ? Math.min(res.defaultCut, g.sy - 1) : null;
    const c = $('#cut'); c.max = g.sy - 1; c.value = cut === null ? g.sy - 1 : cut;
    renderStops(); sliceLabel(); renderGuide(); renderMaterials(); renderSummary();
    drawP = 0; paintBusy();
    await viewer.setGrid(g, {
      cut, resetCamera: reset, view: res.kind === 'pixelart' ? (g.sy === 1 ? 'top' : 'south') : 'iso',
      onProgress: p => { if (my === shown) { drawP = p; paintBusy(); } },
    });
    if (my === shown) { drawP = -1; paintBusy(); }
  }

  /* ---------- slicing: level buttons and the layer slider ---------- */
  function levelsOf(d) {
    const seen = new Set();
    return (d && d.levels || []).filter(l => !seen.has(l.label) && seen.add(l.label));
  }
  function stops() {
    if (!current || current.kind !== 'megabase') return [];
    const out = [{ label: 'Everything', cut: null }];
    if (current.defaultCut != null) out.push({ label: 'Cavern', cut: Math.min(current.defaultCut, current.grid.sy - 1) });
    const d = current.districts[focusIx >= 0 ? focusIx : 0], lv = levelsOf(d);
    if (lv.length > 1) for (const l of lv) out.push({ label: l.label, cut: l.cut });
    return out;
  }
  function renderStops() {
    const el = $('#stops'), st = stops();
    el.hidden = !st.length;
    el.innerHTML = st.map(s => '<button type="button" data-cut="' + (s.cut === null ? '' : s.cut) + '">' + esc(s.label) + '</button>').join('');
    sliceLabel();
  }
  function sliceLabel() {
    if (!current) return;
    const g = current.grid;
    $('#cutv').textContent = cut === null ? 'top' : 'y ' + cut + ' of ' + (g.sy - 1);
    for (const b of $$('#stops button')) b.setAttribute('aria-pressed', String((b.dataset.cut === '' ? null : +b.dataset.cut) === cut));
    for (const b of $$('#guide [data-lv]')) b.setAttribute('aria-pressed', String(+b.dataset.go === focusIx && +b.dataset.cut === cut));
  }
  function setCut(v) {
    if (!current) return;
    cut = v === null || v >= current.grid.sy - 1 ? null : Math.max(0, v);
    $('#cut').value = cut === null ? current.grid.sy - 1 : cut;
    sliceLabel(); viewer.setCut(cut);
  }
  let cutRaf = 0;
  $('#cut').addEventListener('input', e => {
    if (!current) return;
    const v = +e.target.value;
    cut = v >= current.grid.sy - 1 ? null : v; sliceLabel();
    if (!cutRaf) cutRaf = requestAnimationFrame(() => { cutRaf = 0; viewer.setCut(cut); });
  });
  $('#stops').addEventListener('click', e => {
    const b = e.target.closest('[data-cut]');
    if (!b) return;
    const v = b.dataset.cut === '' ? null : +b.dataset.cut;
    if (v === null) { viewer.clearFocus(); focusIx = -1; markFocus(); renderStops(); }
    setCut(v);
  });
  $('#views').addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    viewer.clearFocus(); focusIx = -1; markFocus(); renderStops();
    viewer.resetView(b.dataset.view === 'front' && current && current.kind === 'pixelart' ? 'south' : b.dataset.view);
  });

  /* ---------- the guide: districts for a base, facts for everything else ---------- */
  function renderGuide() {
    const r = current;
    if (r.kind === 'megabase') {
      $('#guideTitle').textContent = 'Districts';
      $('#guideSum').textContent = r.districts.length + ' parts around the ' + r.districts[0].title + '. Show me flies the camera there and opens it up.';
      $('#guide').innerHTML = r.districts.map((d, i) => {
        const lv = levelsOf(d);
        return '<section class="dist" data-i="' + i + '"><div class="dh"><h3>' + esc(d.title) + '</h3><span class="kind">' + esc(d.kind) + '</span>' +
          (d.box ? '<button type="button" class="link" data-go="' + i + '">Show me</button>' : '') + '</div>' +
          (lv.length > 1 && d.box ? '<div class="lv">' + lv.map(l => '<button type="button" data-go="' + i + '" data-lv="1" data-cut="' + l.cut + '" aria-pressed="false">' + esc(l.label) + '</button>').join('') + '</div>' : '') +
          '<ul>' + (d.items || []).filter(Boolean).map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></section>';
      }).join('');
    } else {
      $('#guideTitle').textContent = { shape: 'About this shape', pixelart: 'About this picture', file: 'About this file' }[r.kind] || 'About this build';
      $('#guideSum').textContent = '';
      $('#guide').innerHTML = '<dl class="facts">' + (r.facts || []).map(f => '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>').join('') + '</dl>';
    }
    const notes = (r.notes || []).slice();
    if (r.kind === 'megabase' && r.setting !== 'sky' && r.setting !== 'cave' && r.groundY > 0) notes.splice(1, 0, 'The storage hall floor is ' + r.groundY + ' blocks above the bottom of the schematic, so place it that far below the height you want the hall at.');
    $('#notesWrap').hidden = !notes.length;
    $('#notes').innerHTML = notes.map(n => '<li>' + esc(n) + '</li>').join('');
  }
  function markFocus() { for (const s of $$('#guide .dist')) s.setAttribute('aria-current', String(+s.dataset.i === focusIx)); }
  function goTo(i, lvCut) {
    const d = current && current.districts && current.districts[i];
    if (!d || !d.box) return;
    focusIx = i; markFocus(); renderStops();
    viewer.focusBox(d.box, { instant: reduced() });
    setCut(lvCut !== undefined ? lvCut : d.cut != null ? d.cut : null);
    const r = screenEl.getBoundingClientRect();
    if (r.bottom < 60 || r.top > innerHeight - 60) screenEl.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
  }
  $('#guide').addEventListener('click', e => {
    const b = e.target.closest('[data-go]');
    if (b) goTo(+b.dataset.go, b.dataset.lv ? +b.dataset.cut : undefined);
  });

  /* ---------- materials: what you need to gather (natural ground is not counted) ---------- */
  function stackOf(n) {
    if (/(_bed|_bucket|^cake|shulker_box|^saddle|_boat|minecart|^potion|^totem_of_undying)$/.test(n)) return 1;
    if (/(_sign|_banner|^ender_pearl|^egg|^snowball|^armor_stand|^honey_bottle|^bucket)$/.test(n)) return 16;
    return 64;
  }
  function stacksText(c, s) {
    if (s === 1 || c < s) return fmtInt(c);
    const k = Math.floor(c / s), r = c % s;
    return fmtInt(k) + ' × ' + s + (r ? ' + ' + r : '');
  }
  function swatch(n) {
    let c = '#888888';
    try { c = colorOf(n); } catch (e) { /* unknown block */ }
    return /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888';
  }
  function materialRows(r) {
    r = r || current;
    if (r === current && matCache) return matCache;
    const g = r.grid, d = g.data, T = r.terrain || null, per = new Uint32Array(g.palette.length);
    let natural = 0;
    for (let i = 0; i < d.length; i++) { const v = d[i]; if (!v) continue; if (T && T[i] === v) { natural++; continue; } per[v]++; }
    const tot = new Map();
    g.palette.forEach((st, i) => { if (!per[i]) return; for (const [n, k] of itemsFor(st)) tot.set(n, (tot.get(n) || 0) + k * per[i]); });
    const rows = Array.from(tot).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const out = { rows, natural };
    if (r === current) matCache = out;
    return out;
  }
  function renderMaterials() {
    const { rows, natural } = materialRows();
    let total = 0, slots = 0;
    for (const [n, c] of rows) { total += c; slots += Math.ceil(c / stackOf(n)); }
    const boxes = Math.ceil(slots / 27);
    $('#matSum').textContent = fmtInt(total) + (total === 1 ? ' item' : ' items') + ' of ' + fmtInt(rows.length) + (rows.length === 1 ? ' kind' : ' kinds') +
      ', about ' + fmtInt(boxes) + (boxes === 1 ? ' shulker box' : ' shulker boxes') + ' full.' +
      (natural ? ' The ' + fmtInt(natural) + ' blocks of natural ground are not counted.' : '');
    const q = $('#matSearch').value.trim().toLowerCase().replace(/\s+/g, '_');
    const list = q ? rows.filter(x => x[0].includes(q)) : rows;
    $('#matBody').innerHTML = list.length
      ? list.map(([n, c]) => '<tr><td><i style="background:' + swatch(n) + '"></i>' + esc(titleCase(n)) + '</td><td class="num">' + fmtInt(c) + '</td><td class="num">' + stacksText(c, stackOf(n)) + '</td></tr>').join('')
      : '<tr><td colspan="3" class="empty">No block matches “' + esc(q.replace(/_/g, ' ')) + '”.</td></tr>';
  }
  function materialsCsv(r) {
    return 'Item,Count,Stacks\r\n' + materialRows(r).rows.map(([n, c]) => '"minecraft:' + n.replace(/"/g, '') + '",' + c + ',"' + stacksText(c, stackOf(n)).replace(/,/g, '').replace('×', 'x') + '"').join('\r\n') + '\r\n';
  }
  $('#matSearch').addEventListener('input', renderMaterials);
  $('#matCopy').addEventListener('click', async () => {
    if (!current) return;
    try { await navigator.clipboard.writeText(materialsCsv()); toast('Materials list copied.'); }
    catch (e) { toast('Copying is blocked here. Use Save list instead.'); }
  });
  $('#matSave').addEventListener('click', () => { if (current) save(safeName(current.name) + ' - materials.csv', materialsCsv()); });

  function renderSummary() {
    const g = current.grid, base = current.kind === 'megabase';
    $('#vstat').textContent = g.sx + ' × ' + g.sz + ', ' + g.sy + ' tall · ' + fmtInt(base ? current.buildBlocks : g.countBlocks()) + (base ? ' blocks to build' : ' blocks');
    $('#exportName').textContent = current.name;
    $('#dockName').textContent = current.name;
    $('#dockSize').textContent = g.sx + '×' + g.sz + '×' + g.sy;
    $('#groundRow').hidden = !current.terrain;
    exportNote();
  }

  /* ---------- builders for the other tabs ---------- */
  function baseOpts() {
    const b = opts.base, features = {};
    for (const k of Object.keys(BASE_FEATURES)) features[k] = !b.off.includes(k);
    return { archetype: isArch(b) ? b.type : 'settlement', style: b.style, setting: b.setting, size: b.size, seed: b.seed, features, name: b.name.trim() || (isArch(b) ? '' : defaultName(b)) };
  }
  function buildShape() {
    const s = opts.shape, r = generateShape(s), g = r.grid;
    r.name = titleCase(s.block) + ' ' + SHAPES[s.shape].split(' / ')[0].toLowerCase();
    r.facts = [['Shape', SHAPES[s.shape]], ['Size', dims(g)], ['Radius', s.radius + ' blocks']];
    if (s.shape === 'arch') r.facts.push(['Depth', g.sz + ' blocks']);
    if (/^(cylinder|cone|spiral)$/.test(s.shape)) r.facts.push(['Height', g.sy + ' blocks']);
    r.facts.push(['Walls', s.shape === 'spiral' ? 'Outer wall, centre post and one step per layer' : s.shape === 'arch' ? s.thickness + ' thick' : s.hollow ? s.thickness + ' thick, hollow' : 'Solid'],
      ['Block', 'minecraft:' + s.block], ['Blocks used', fmtInt(g.countBlocks())]);
    r.notes = [];
    return r;
  }
  let artSrc = null, artName = 'Sample sunset';
  function sampleArt() {
    const c = document.createElement('canvas'); c.width = 160; c.height = 100;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 72);
    sky.addColorStop(0, '#26306e'); sky.addColorStop(0.55, '#b9507a'); sky.addColorStop(1, '#ffb45c');
    x.fillStyle = sky; x.fillRect(0, 0, 160, 100);
    x.fillStyle = '#ffe9a0'; x.beginPath(); x.arc(104, 60, 17, 0, Math.PI * 2); x.fill();
    const hill = (col, base, amp, f, ph) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, 100);
      for (let i = 0; i <= 160; i += 2) x.lineTo(i, base - amp * Math.sin(i * f + ph) - amp * 0.5 * Math.sin(i * f * 2.3 + ph * 2));
      x.lineTo(160, 100); x.closePath(); x.fill();
    };
    hill('#5d3f74', 64, 8, 0.035, 1); hill('#2f5b3a', 77, 6, 0.05, 2.2); hill('#1c3925', 89, 5, 0.07, 0.4);
    x.fillStyle = '#11251a';
    for (const [px, py, s] of [[20, 86, 10], [29, 88, 8], [131, 90, 11], [141, 92, 8]]) {
      x.beginPath(); x.moveTo(px, py - s * 1.9); x.lineTo(px + s * 0.6, py); x.lineTo(px - s * 0.6, py); x.closePath(); x.fill();
    }
    return c;
  }
  function drawThumb() {
    const t = $('#artThumb'), x = t.getContext('2d');
    const k = Math.min(t.width / artSrc.width, t.height / artSrc.height), w = artSrc.width * k, h = artSrc.height * k;
    x.clearRect(0, 0, t.width, t.height);
    x.drawImage(artSrc, (t.width - w) / 2, (t.height - h) / 2, w, h);
    $('#artCap').textContent = artName === 'Sample sunset' ? 'Sample picture. Drop your own to replace it.' : artName;
  }
  function buildArt() {
    const a = opts.art;
    if (!artSrc) { artSrc = sampleArt(); artName = 'Sample sunset'; drawThumb(); }
    let W = a.width, H = Math.max(1, Math.round(W * artSrc.height / artSrc.width));
    if (H > 256) { W = Math.max(1, Math.round(W * 256 / H)); H = 256; }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(artSrc, 0, 0, W, H);
    const r = generatePixelArt(x.getImageData(0, 0, W, H), a);
    r.name = artName.slice(0, 40) + ' pixel art';
    r.facts = [['Picture', artName], ['Size', W + ' × ' + H + ' blocks'], ['Colours used', String(r.grid.palette.length - 1)],
      ['Block sets', a.palettes.map(p => PAL_NAMES[p]).join(', ')], ['Blending', a.dither ? 'Dithered' : 'Flat colours'],
      ['Built', a.orientation === 'floor' ? 'Flat on the ground' : 'Standing up, facing south']];
    r.notes = a.orientation === 'floor'
      ? ['A map shows 128 × 128 blocks, so a width of 128 fills one map. Build it flat and hold a map over it.']
      : ['Stand on the south side to see the picture the right way round.'];
    return r;
  }
  async function loadImage(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { toast('That file is not a picture.'); return; }
    try {
      let src;
      if (typeof createImageBitmap === 'function') src = await createImageBitmap(file);
      else { src = new Image(); src.src = URL.createObjectURL(file); await src.decode(); }
      if (!src.width || !src.height) throw new Error('empty picture');
      artSrc = src; artName = file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Picture';
      drawThumb(); rebuild('art');
    } catch (e) { toast('Could not read that picture.'); }
  }
  async function openSchematic(file) {
    if (!file) return;
    const err = $('#openErr'); err.hidden = true;
    inflight.open = 1; steps.open = 'Reading ' + file.name; paintBusy(); await frame();
    try {
      const out = await decodeSchematicFile(new Uint8Array(await file.arrayBuffer()), file.name);
      const m = out.meta || {}, g = out.grid, stem = file.name.replace(/\.[^.]+$/, '');
      const res = { grid: g, kind: 'file', name: String(m.name || stem).slice(0, 60) };
      res.facts = [['File', file.name], ['Format', out.format], ['Size', dims(g)], ['Blocks', fmtInt(g.countBlocks())]];
      if (m.name) res.facts.push(['Name', m.name]);
      if (m.author) res.facts.push(['Author', m.author]);
      if (m.description) res.facts.push(['Description', m.description]);
      res.notes = ['Only blocks are read from the file: chest contents, sign text and mobs are not carried over when you convert it.'];
      results.open = res;
      const ok = $('#openName'); ok.textContent = 'Opened ' + file.name + ' (' + out.format + ').'; ok.hidden = false;
      inflight.open = 0; paintBusy();
      if (opts.tab === 'open') display(res);
    } catch (e) {
      inflight.open = 0; paintBusy();
      err.textContent = (e && e.message) || 'Could not read that file.'; err.hidden = false;
    }
  }

  /* ---------- building and tabs ---------- */
  let seq = 0, timer = 0;
  function schedule(tab, ms) { remember(); clearTimeout(timer); timer = setTimeout(() => rebuild(tab), ms === undefined ? 200 : ms); }
  async function rebuild(tab) {
    clearTimeout(timer);
    const my = ++seq;
    inflight[tab] = my;
    steps[tab] = tab === 'base' ? 'Building ' + (opts.base.name.trim() || defaultName(opts.base)) : tab === 'shape' ? 'Shaping' : 'Matching colours to blocks';
    paintBusy();
    try {
      let res;
      if (tab === 'base') res = await builder.run(baseOpts(), s => { if (inflight.base === my) { steps.base = s; paintBusy(); } });
      else { await frame(); if (inflight[tab] !== my) return; res = tab === 'shape' ? buildShape() : buildArt(); }
      if (inflight[tab] !== my) return;
      if (tab === 'base') { res.genName = res.name; res.name = opts.base.name.trim() || (res.archetype ? res.name : defaultName(opts.base)); if (res.archetype) $('#bname').placeholder = res.genName; }
      results[tab] = res; inflight[tab] = 0; paintBusy();
      if (opts.tab === tab || !current) display(res);
    } catch (e) {
      if (e && e.replaced) return;
      if (inflight[tab] === my) inflight[tab] = 0;
      paintBusy(); console.error(e);
      toast('Could not build that: ' + ((e && e.message) || e));
    }
  }
  function tabFromHash() { const h = location.hash.slice(1); return Object.keys(HASH).find(k => HASH[k] === h) || null; }
  function setTab(tab) {
    if (!HASH[tab]) tab = 'base';
    opts.tab = tab; remember();
    for (const b of $$('.tabs button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
    for (const p of $$('.pane')) p.hidden = p.id !== 'pane-' + tab;
    if (location.hash.slice(1) !== HASH[tab]) location.hash = HASH[tab];
    if (results[tab]) { if (results[tab] !== current) display(results[tab]); }
    else if (tab === 'open') { if (!current && !inflight.base) rebuild('base'); }
    else if (!inflight[tab]) rebuild(tab);
    paintBusy();
  }
  addEventListener('hashchange', () => { const t = tabFromHash(); if (t && t !== opts.tab) setTab(t); });
  $('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
  $('.tabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const keys = Object.keys(HASH), i = keys.indexOf(opts.tab);
    const t = keys[(i + (e.key === 'ArrowRight' ? 1 : keys.length - 1)) % keys.length];
    setTab(t); $('.tabs [data-tab="' + t + '"]').focus(); e.preventDefault();
  });

  /* ---------- mega base controls ---------- */
  $('#types').innerHTML = Object.entries(TYPES).map(([k, t]) => '<button type="button" role="radio" class="card" data-type="' + k + '" title="' + esc(t.name) + '">' + isoIcon(t.swatch) + '<span>' + esc(t.short) + '</span></button>').join('');
  $('#concepts').innerHTML = CONCEPTS.map(c => '<button type="button" role="radio" class="concept" data-concept="' + c.key + '">' + conceptArt(c.key) +
    '<span>' + esc(c.name) + '</span><small>' + esc(STYLES[c.style].short + ', ' + SETTING_SHORT[c.setting].toLowerCase()) + '</small></button>').join('');
  $('#styles').innerHTML = Object.entries(STYLES).map(([k, s]) => '<button type="button" role="radio" class="card" data-style="' + k + '">' + isoIcon(s.swatch) + '<span>' + esc(s.short) + '</span></button>').join('');
  $('#settings').innerHTML = Object.keys(SETTINGS).map(k => '<button type="button" role="radio" class="card" data-setting="' + k + '">' + settingIcon(k) + '<span>' + esc(SETTING_SHORT[k] || SETTINGS[k].name) + '</span></button>').join('');
  $('#size').innerHTML = Object.entries(BASE_SIZES).map(([k, z]) => '<button type="button" role="radio" data-size="' + k + '">' + esc(z.label) + '<small>' + esc(z.hint) + '</small></button>').join('');
  $('#features').innerHTML = Object.entries(BASE_FEATURES).map(([k, l]) => '<label class="chk"><input type="checkbox" data-feature="' + k + '"><span>' + esc(l) + '</span></label>').join('');
  function syncBase() {
    const b = opts.base, c = conceptOf(b), T = TYPES[b.type] || TYPES.settlement;
    for (const el of $$('#types [data-type]')) el.setAttribute('aria-checked', String(el.dataset.type === b.type));
    $('#typeName').textContent = T.name; $('#typeBlurb').textContent = T.blurb;
    $('#classicOpts').hidden = isArch(b);
    for (const el of $$('#concepts [data-concept]')) el.setAttribute('aria-checked', String(!!c && el.dataset.concept === c.key));
    $('#conceptBlurb').textContent = c ? c.blurb : 'Your own mix of style, place and size. Pick a concept to go back to one of the designed bases.';
    for (const el of $$('#styles [data-style]')) el.setAttribute('aria-checked', String(el.dataset.style === b.style));
    $('#styleName').textContent = STYLES[b.style].name; $('#styleBlurb').textContent = STYLES[b.style].blurb;
    for (const el of $$('#settings [data-setting]')) el.setAttribute('aria-checked', String(el.dataset.setting === b.setting));
    $('#settingName').textContent = SETTINGS[b.setting].name; $('#settingBlurb').textContent = SETTINGS[b.setting].blurb;
    if (!isArch(b) && b.size === 'colossal') b.size = 'massive';
    $('#size [data-size="colossal"]').hidden = !isArch(b);
    markSeg('#size', 'size', b.size);
    $('#seed').value = b.seed; $('#bname').value = b.name; $('#bname').placeholder = defaultName(b);
    for (const i of $$('#features input')) i.checked = !b.off.includes(i.dataset.feature);
  }
  // a concept's name goes once the base stops being that concept
  function touched() { const b = opts.base; if (b.auto && !conceptOf(b)) { b.name = ''; b.auto = false; } syncBase(); schedule('base', 0); }
  $('#concepts').addEventListener('click', e => {
    const el = e.target.closest('[data-concept]');
    const c = el && CONCEPTS.find(k => k.key === el.dataset.concept);
    if (!c) return;
    Object.assign(opts.base, { style: c.style, setting: c.setting, size: c.size, seed: c.seed, name: c.name, auto: true, off: [] });
    syncBase(); schedule('base', 0);
  });
  $('#generate').addEventListener('click', () => {
    const k = pickType();
    noteRecent(k);
    Object.assign(opts.base, { type: k, seed: newSeed(), name: '', auto: false });
    syncBase(); schedule('base', 0);
  });
  $('#types').addEventListener('click', e => {
    const el = e.target.closest('[data-type]');
    if (!el || el.dataset.type === opts.base.type) return;
    opts.base.type = el.dataset.type; noteRecent(el.dataset.type);
    opts.base.name = ''; opts.base.auto = false;
    syncBase(); schedule('base', 0);
  });
  $('#styles').addEventListener('click', e => { const el = e.target.closest('[data-style]'); if (el && el.dataset.style !== opts.base.style) { opts.base.style = el.dataset.style; touched(); } });
  $('#settings').addEventListener('click', e => { const el = e.target.closest('[data-setting]'); if (el && el.dataset.setting !== opts.base.setting) { opts.base.setting = el.dataset.setting; touched(); } });
  $('#size').addEventListener('click', e => { const el = e.target.closest('[data-size]'); if (el && el.dataset.size !== opts.base.size) { opts.base.size = el.dataset.size; touched(); } });
  $('#seed').addEventListener('change', e => { opts.base.seed = clamp(Math.round(+e.target.value) || 1, 1, 999999); e.target.value = opts.base.seed; touched(); });
  $('#reseed').addEventListener('click', () => { opts.base.seed = newSeed(); if (isArch(opts.base)) opts.base.name = ''; touched(); });
  $('#bname').addEventListener('input', e => {
    const b = opts.base;
    b.name = e.target.value.slice(0, 40); b.auto = false; remember();
    const r = results.base;
    if (r) { r.name = b.name.trim() || (r.archetype ? r.genName : defaultName(b)); if (r === current) renderSummary(); }
  });
  $('#features').addEventListener('change', e => {
    const k = e.target.dataset.feature;
    if (!k) return;
    const off = new Set(opts.base.off);
    if (e.target.checked) off.delete(k); else off.add(k);
    opts.base.off = Array.from(off); schedule('base');
  });

  /* ---------- shape controls ---------- */
  $('#shapeList').innerHTML = Object.entries(SHAPES).map(([k, l]) => '<button type="button" role="radio" data-shape="' + k + '">' + esc(l) + '</button>').join('');
  function syncShape() {
    const s = opts.shape;
    markSeg('#shapeList', 'shape', s.shape);
    for (const [id, key] of [['radius', 'radius'], ['height', 'height'], ['thick', 'thickness']]) { $('#' + id).value = s[key]; $('#' + id + 'v').textContent = s[key]; }
    $('#hollow').checked = s.hollow; $('#block').value = s.block;
    $('#heightRow').hidden = !/^(cylinder|cone|spiral|arch)$/.test(s.shape);
    $('#heightLab').textContent = s.shape === 'arch' ? 'Depth' : 'Height';
    $('#hollowRow').hidden = /^(arch|spiral)$/.test(s.shape);
    $('#thickRow').hidden = s.shape === 'spiral' || (!s.hollow && s.shape !== 'arch');
  }
  $('#shapeList').addEventListener('click', e => {
    const b = e.target.closest('[data-shape]');
    if (!b || b.dataset.shape === opts.shape.shape) return;
    opts.shape.shape = b.dataset.shape; syncShape(); schedule('shape', 0);
  });
  for (const [id, key] of [['radius', 'radius'], ['height', 'height'], ['thick', 'thickness']]) {
    $('#' + id).addEventListener('input', e => { opts.shape[key] = +e.target.value; $('#' + id + 'v').textContent = e.target.value; schedule('shape'); });
  }
  $('#hollow').addEventListener('change', e => { opts.shape.hollow = e.target.checked; syncShape(); schedule('shape', 0); });
  $('#block').addEventListener('change', e => { opts.shape.block = cleanBlock(e.target.value); e.target.value = opts.shape.block; schedule('shape', 0); });

  /* ---------- pixel art controls ---------- */
  function syncArt() {
    const a = opts.art;
    $('#artWidth').value = a.width; $('#artWidthv').textContent = a.width;
    for (const i of $$('#palettes input')) i.checked = a.palettes.includes(i.value);
    $('#dither').checked = a.dither; markSeg('#orient', 'orient', a.orientation);
  }
  $('#artFile').addEventListener('change', e => { loadImage(e.target.files[0]); e.target.value = ''; });
  dropZone($('#artDrop'), loadImage);
  $('#artSample').addEventListener('click', () => { artSrc = sampleArt(); artName = 'Sample sunset'; drawThumb(); rebuild('art'); });
  $('#artWidth').addEventListener('input', e => { opts.art.width = +e.target.value; $('#artWidthv').textContent = e.target.value; schedule('art'); });
  $('#palettes').addEventListener('change', e => {
    const on = $$('#palettes input:checked').map(i => i.value);
    if (!on.length) { e.target.checked = true; toast('Keep at least one set of blocks.'); return; }
    opts.art.palettes = on; schedule('art', 0);
  });
  $('#dither').addEventListener('change', e => { opts.art.dither = e.target.checked; schedule('art', 0); });
  $('#orient').addEventListener('click', e => {
    const b = e.target.closest('[data-orient]');
    if (!b || b.dataset.orient === opts.art.orientation) return;
    opts.art.orientation = b.dataset.orient; syncArt(); schedule('art', 0);
  });

  /* ---------- open a file ---------- */
  $('#openFile').addEventListener('change', e => { openSchematic(e.target.files[0]); e.target.value = ''; });
  dropZone($('#openDrop'), openSchematic);

  /* ---------- saving files ---------- */
  const withGround = r => !r.terrain || opts.ground;
  function exportNote() {
    const ground = current && current.terrain && !opts.ground
      ? ' Natural ground is left out: paste with Replace set to None or With non-air to keep your own ground, then dig out ' + (current.setting === 'cave' ? 'the cavern and its stair.' : 'the rooms that sit below it, such as the sorter room.') : '';
    $('#exportNote').textContent = (downloads ? 'You get a .zip with the schematic, its materials list and paste steps. Unzip it before you copy the file into Minecraft.'
      : inHost ? 'Saving files is not available in this view. Open the page in a browser to download.'
        : 'Saves the schematic straight to your downloads folder.') + ground;
  }
  if (inHost) dlReady = Promise.resolve().then(() => window.claude.use('downloads')).then(d => { downloads = d || null; }, () => { downloads = null; }).then(exportNote);
  async function save(filename, data) {
    if (dlReady) await dlReady;
    if (downloads) {
      try { await downloads.save({ filename, data }); toast('Saved ' + filename); }
      catch (e) {
        const code = e && e.code;
        toast({
          declined: 'Download cancelled.', rate_limited: 'A save is already waiting for you. Try again in a moment.',
          host_unavailable: 'This app cannot save files. Open the page in a browser to download it.', too_large: 'That file is too large to save here.',
        }[code] || 'Could not save the file.');
      }
      return;
    }
    if (inHost) { toast('Saving files is not available in this view.'); return; }
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement('a'); a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Saved ' + filename);
  }
  // the grid to save: everything, or only what was built (natural ground turned to air)
  function exportGrid(r) {
    if (withGround(r)) return r.grid;
    const g = r.grid, out = Object.create(Grid.prototype);
    Object.assign(out, { sx: g.sx, sy: g.sy, sz: g.sz, palette: g.palette, index: g.index, tiles: g.tiles, data: g.data.slice() });
    const d = out.data, T = r.terrain;
    for (let i = 0; i < d.length; i++) if (d[i] && d[i] === T[i]) d[i] = 0;
    return out;
  }
  function describe(r) {
    if (r.kind === 'megabase' && r.archetype) return r.styleName + ' mega base, ' + r.sizeLabel.toLowerCase() + ', seed ' + r.seed + '. Made with Megabase Maker.';
    if (r.kind === 'megabase') return r.styleName + ' mega base, ' + r.settingName.toLowerCase() + ', ' + r.sizeLabel.toLowerCase() + ', seed ' + r.seed + '. Made with Megabase Maker.';
    return r.name + '. Made with Megabase Maker.';
  }
  function howTo(r, file, fmt) {
    const L = ['How to use ' + file, ''], ground = withGround(r);
    if (fmt === 'litematic') L.push('With Litematica',
      '1. Put ' + file + ' in the "schematics" folder inside your .minecraft folder. Make the folder if it is missing.',
      '2. In game press M, choose Load Schematics, pick the file and load it.',
      '3. Move the placement to where you want the build.',
      '4. Survival: open the material list and build along the hologram.',
      ground ? '   Creative: paste it in one go with the paste replace behaviour set to All' + (r.kind === 'megabase' && r.terrain ? ', so the ground is shaped and the rooms below it are dug out.' : '.')
        : '   Creative: paste it with the paste replace behaviour set to None or With non-air so your own ground stays.');
    else L.push('With WorldEdit',
      '1. Put ' + file + ' in config/worldedit/schematics (Fabric or Forge) or plugins/WorldEdit/schematics (on a server).',
      '2. Stand where the bottom north-west corner of the build should go.',
      '3. Run //schem load ' + file.replace(/\.schem$/, '') + ' and then //paste' + (ground ? '' : ' -a (so empty space keeps your own ground)'));
    if (r.notes && r.notes.length) L.push('', 'Notes', ...r.notes.map(n => '- ' + n));
    if (r.kind === 'megabase' && r.districts) L.push('', 'Districts', ...r.districts.map(d => '- ' + d.title + ' (' + d.kind + ')'));
    L.push('', 'Made with Megabase Maker. Not an official Minecraft product.');
    return L.join('\r\n') + '\r\n';
  }
  async function exportAs(fmt, btn) {
    const r = current;
    if (!r || btn.disabled) return;
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Packing…';
    try {
      const preview = fmt === 'litematic' && viewer.ok ? viewer.snapshot(140) : null;
      if (dlReady) await dlReady;
      const stem = safeName(r.name), target = opts.target, grid = exportGrid(r);
      const file = (fmt === 'schem' ? stem.replace(/\s+/g, '_') : stem) + '.' + fmt;
      const bytes = fmt === 'litematic'
        ? await encodeLitematic(grid, { target, name: r.name, author: 'Megabase Maker', description: describe(r), preview })
        : await encodeSchem(grid, { target, name: r.name });
      if (downloads) {
        const te = new TextEncoder();
        await save(stem + ' - ' + fmt + '.zip', makeZip([
          { name: file, data: bytes },
          { name: stem + ' - materials.csv', data: te.encode(materialsCsv(r)) },
          { name: 'How to use.txt', data: te.encode(howTo(r, file, fmt)) },
        ]));
      } else await save(file, bytes);
    } catch (e) { console.error(e); toast('Export failed: ' + ((e && e.message) || e)); }
    btn.disabled = false; btn.textContent = label;
  }
  $('#target').addEventListener('change', e => { opts.target = e.target.value; remember(); });
  $('#ground').addEventListener('change', e => { opts.ground = e.target.checked; remember(); exportNote(); });
  $('#getLite').addEventListener('click', e => exportAs('litematic', e.currentTarget));
  $('#getSchem').addEventListener('click', e => exportAs('schem', e.currentTarget));
  $('#dockGet').addEventListener('click', e => exportAs('litematic', e.currentTarget));
  $('#shot').addEventListener('click', async () => {
    if (!viewer.ok || !current) return;
    const blob = await viewer.picture();
    if (blob) save(safeName(current.name) + '.png', blob); else toast('Could not take the picture.');
  });

  /* ---------- light and dark ---------- */
  const themeWatch = new MutationObserver(syncSky);
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  if (darkQuery.addEventListener) darkQuery.addEventListener('change', syncSky);

  /* ---------- start ---------- */
  const hot = window.claude && window.claude.hot;
  let started = false;
  function start(data) {
    if (started) return;
    started = true;
    merge(opts, recall()); merge(opts, data);
    const h = tabFromHash(); if (h) opts.tab = h;
    sanitize();
    syncBase(); syncShape(); syncArt();
    $('#target').value = opts.target; $('#ground').checked = opts.ground;
    syncSky();
    if (!inHost) exportNote();
    if (hot && typeof hot.snapshot === 'function') { try { hot.snapshot(() => opts); } catch (e) { /* optional */ } }
    setTab(opts.tab);
  }
  if (hot && typeof hot.ready === 'function') {
    try { hot.ready(start); } catch (e) { /* fall back below */ }
    setTimeout(() => start({}), 1500);
  } else start((hot && hot.data) || {});
}
