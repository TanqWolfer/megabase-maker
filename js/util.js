/* Megabase Maker - small shared helpers */
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed) {
  const r = mulberry32(seed);
  return {
    next: r,
    int(a, b) { return a + Math.floor(r() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(r() * arr.length)]; },
    chance(p) { return r() < p; },
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function titleCase(s) {
  return s.replace(/^minecraft:/, '').replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
}

function fmtInt(n) { return Math.round(n).toLocaleString('en-US'); }

function hexToRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r, g, b) {
  const h = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
