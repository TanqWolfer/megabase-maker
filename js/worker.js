/* Megabase Maker - builds mega bases away from the page, so the page keeps responding while a big base is made */
'use strict';
importScripts('util.js', 'blocks.js', 'grid.js', 'formats.js', 'styles.js', 'kit.js', 'terrain.js', 'rooms.js', 'composer.js', 'megabase.js', 'ornate.js', 'archetypes.js');

self.onmessage = e => {
  const msg = e.data || {}, id = msg.id;
  try {
    const r = generateMegabase(Object.assign({}, msg.opts, { onStep: label => self.postMessage({ id, step: label }) }));
    const g = r.grid;
    r.grid = { sx: g.sx, sy: g.sy, sz: g.sz, data: g.data, palette: g.palette, tiles: g.tiles };
    const moves = [g.data.buffer];
    if (r.terrain && r.terrain.buffer !== g.data.buffer) moves.push(r.terrain.buffer);
    self.postMessage({ id, result: r }, moves);
  } catch (err) {
    self.postMessage({ id, error: (err && err.message) || String(err) });
  }
};
