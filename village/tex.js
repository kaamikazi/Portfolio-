/* Painted textures for the market village. Every surface is a 128 px tile that covers 4 metres, made here pixel by pixel.
   A tile holds a multiplier for the colour of the thing it is on: 128 leaves it alone. Darks lean violet and lights lean warm,
   which is most of what makes the village look painted. */
import * as T from './three.module.min.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, ss = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hash = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// value noise; give a period to make it wrap
export const noise = (x, y, s = 0, p = 0) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), w = n => p ? ((n % p) + p) % p : n; return mix(mix(hash(w(i), w(j), s), hash(w(i + 1), w(j), s), a), mix(hash(w(i), w(j + 1), s), hash(w(i + 1), w(j + 1), s), a), b); };
export const fbm = (x, y, o = 3, s = 0, p = 0) => { let v = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { v += noise(x, y, s + i, p) * a; n += a; a *= .5; x *= 2; y *= 2; p *= 2; } return v / n; };
export const rgb = c => Array.isArray(c) ? c : [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255);

const N = 128;
// nearest and second nearest point of a wrapping scatter of n by m points
const cells = (u, v, n, m, s, jit = .9) => { const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const ci = ((i + p) % n + n) % n, cj = ((j + q) % m + m) % m, dx = i + p + .5 + (hash(ci, cj, s) - .5) * jit - x, dy = j + q + .5 + (hash(ci, cj, s + 1) - .5) * jit - y, d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; id = hash(ci, cj, s + 2); } else if (d < b) b = d; } return [a, b, id]; };
// laid courses: rows of blocks, each row shifted; gives the distance to the nearest joint and the block's own number
const courses = (x, y, h, w, s, vary = 0) => { const rows = Math.round(N / h), r = Math.floor(y / h) % rows, n = Math.round(N / w), off = hash(r, 7, s) * w, k = ((x + off) / w) % n, i = Math.floor(k), e = j => (hash(((j % n) + n) % n, r, s + 3) - .5) * vary; let a = i + e(i), b = i + 1 + e(i + 1), id = i; if (k < a) { b = a; a = i - 1 + e(i - 1); id = i - 1; } else if (k > b) { a = b; b = i + 2 + e(i + 2); id = i + 1; } return { l: (k - a) * w, r: (b - k) * w, t: y % h, b: h - y % h, id: hash(((id % n) + n) % n, r, s + 5) }; };

const paint = {
  // 0 plain: a brushed wash
  flat: (x, y, u, v) => .5 + (fbm(u * 6, v * 6, 3, 1, 6) - .5) * .22,
  // 1 roof shingles, big and uneven, with a dark lip under each
  shingle: (x, y, u, v) => { const wob = (noise(u * 16, v * 8, 4, 16) - .5) * 5, q = courses(x, (y + wob + N) % N, 16, 15, 11, .5); let c = .5 + (q.id - .5) * .3 + (fbm(u * 10, v * 24, 2, 5, 10) - .5) * .2; const edge = Math.min(q.l, q.r); if (q.b < 2.2) c -= .24; else if (q.b < 4.2) c += .09; if (q.t < 2.6) c -= .1; if (edge < 1) c -= .16; else if (q.l < 2) c += .05; return c; },
  // 2 cut stone in courses
  stone: (x, y, u, v) => { const q = courses(x, y, 16, 25, 21, .55), e = Math.min(q.l, q.r, q.t, q.b) + (noise(u * 32, v * 32, 8, 32) - .5) * 1.8; let c = .5 + (q.id - .5) * .22 + (fbm(u * 12, v * 12, 3, 9, 12) - .5) * .28; if (e < .9) c = .27; else if (q.b < 2.6 || q.l < 2.4) c += .1; else if (q.t < 2.4 || q.r < 2.4) c -= .07; return c; },
  // 3 planks laid side by side
  plank: (x, y, u, v) => { const r = Math.floor(y / 9.15), t = y % 9.15, id = hash(r, 3, 31), j = (x + id * 128) % 64; let c = .5 + (id - .5) * .22 + (noise(u * 7 + id * 7, v * 64, 32, 0) - .5) * .22; if (t < 1.1) c = .25; else if (t < 2.2) c += .08; if (j < 1) c -= .18; if ((j > 3 && j < 5 || j > 60 && j < 62) && t > 4 && t < 6) c -= .15; return c; },
  // 4 one timber: long grain
  wood: (x, y, u, v) => .5 + (noise(u * 6, v * 40, 41, 0) - .5) * .3 + (noise(u * 3, v * 12, 42, 0) - .5) * .16,
  // 5 lime plaster, patched and stained
  plaster: (x, y, u, v) => { const a = fbm(u * 5, v * 5, 4, 51, 5), [p, q] = cells(u + a * .06, v, 6, 5, 53); let c = .5 + (a - .5) * .3; if (q - p < .028 && a > .5) c -= .12; if (fbm(u * 9, v * 9, 2, 57, 9) > .69) c -= .09; return c; },
  // 6 flagstones
  flag: (x, y, u, v) => { const w = .012, a = u + (noise(u * 20, v * 20, 61, 20) - .5) * w, b = v + (noise(u * 20, v * 20, 62, 20) - .5) * w, [p, q, id] = cells(a, b, 5, 5, 63, .72), e = q - p; let c = .52 + (id - .5) * .22 + (fbm(u * 14, v * 14, 3, 66, 14) - .5) * .26; if (e < .05) c = .24; else if (e < .1) c += .07; return c; },
  // 7 cliff rock: broad brush facets
  rock: (x, y, u, v) => { const w = (fbm(u * 6, v * 6, 2, 71, 6) - .5) * .16, [p, q, id] = cells(u + w, v + w, 6, 5, 73, 1), [a, , jd] = cells(u - w, v + w * 2, 14, 11, 77, 1); let c = .48 + (id - .5) * .32 + (jd - .5) * .16 + (.5 - p) * .1; if (q - p < .045) c -= .16; if (a < .16 && jd > .7) c += .1; return c; },
  // 8 turf: short strokes
  turf: (x, y, u, v) => { const [p, , id] = cells(u, v * 1, 30, 17, 81, 1), a = fbm(u * 5, v * 5, 3, 83, 5); return .47 + (a - .5) * .3 + (id > .72 ? .13 * (1 - p) : id < .2 ? -.12 * (1 - p) : 0); },
  // 9 trodden earth with pebbles and dropped petals
  earth: (x, y, u, v) => { const a = fbm(u * 6, v * 6, 4, 91, 6), [p, , id] = cells(u, v, 26, 26, 93, 1); let c = .47 + (a - .5) * .44; if (id > .8 && p < .3) c += .2; else if (id < .14 && p < .34) c -= .16; return c; },
  // 10 cloth
  cloth: (x, y, u, v) => .52 + (fbm(u * 8, v * 8, 2, 101, 8) - .5) * .13 + ((x + y & 1) - .5) * .02,
  // 11 straw
  straw: (x, y, u, v) => { const n = noise(u * 44, v * 9, 111, 0); return .5 + (n - .5) * .5 + (fbm(u * 6, v * 6, 2, 113, 6) - .5) * .2; },
};
export const L = Object.fromEntries(Object.keys(paint).map((k, i) => [k, i]));

export const surfaces = () => { const names = Object.values(paint), d = new Uint8Array(N * N * 4 * names.length); let i = 0;
  for (const f of names) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = clamp(f(x, y, x / N, y / N)), k = (c - .5) * 1.7, w = k > 0 ? [1.06, 1.0, .86] : [1.06, 1.0, .72]; for (let q = 0; q < 3; q++) d[i++] = clamp((.5 + k * .5 * w[q]) * 255 | 0, 0, 255); d[i++] = 255; }
  const t = new T.DataArrayTexture(d, N, N, names.length); t.format = T.RGBAFormat; t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.NearestFilter; t.minFilter = T.NearestMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };

/* Sprites: 32 px stamps for leaves, grass, flowers, smoke. Greys take the colour of the plant; flowers bring their own. */
export const S = { leaf: 0, leaf2: 1, needle: 2, grass: 3, grass2: 4, lupin: 5, daisy: 6, poppy: 7, puff: 8, spark: 9, wingA: 10, wingB: 11, wheat: 12, broom: 13, reed: 14, mark: 15, ring: 16, ivy: 17 };
export const sprites = () => { const M = 32, n = 18, d = new Uint8Array(M * M * 4 * n), R = rng(7);
  const put = (l, x, y, c, a = 255) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= M || y >= M) return; const i = (l * M * M + y * M + x) * 4; for (let q = 0; q < 3; q++) d[i + q] = clamp(c[q]) * 255; d[i + 3] = a; }, g = v => [v, v, v];
  // clumps of leaves, lit from above
  for (const l of [0, 1, 17]) for (let k = 0; k < (l === 1 ? 30 : 40); k++) { const a = R() * 6.28, r = Math.sqrt(R()) * 12, x = 16 + Math.cos(a) * r, y = 16 + Math.sin(a) * r * .86, v = .66 + y / 32 * .3 + (R() - .5) * .22, w = 2 + R() * 2, t = R() < .5 ? 1 : -1; for (let i = -w; i <= w; i++) for (let j = 0; j < (Math.abs(i) < w * .6 ? 2 : 1); j++) put(l, x + i, y + j + i * t * .5, g(v + (j ? .1 : 0))); }
  for (let k = 0; k < 26; k++) { const y = 3 + R() * 24, w = (30 - y) * .42 + 2, x = 16 + (R() - .5) * w * 1.4, v = .6 + y / 32 * .35 + (R() - .5) * .2; for (let i = 0; i < 6; i++) put(2, x + (x > 16 ? i : -i), y - i * .5, g(v)), put(2, x + (x > 16 ? i : -i), y - 1 - i * .5, g(v - .12)); }
  const blade = (l, x, h, lean, v) => { for (let y = 0; y < h; y++) { const q = y / h, X = x + lean * q * q; put(l, X, y, g(mix(v - .22, v + .16, q))); if (q < .55) put(l, X + 1, y, g(mix(v - .3, v, q))); } };
  for (let i = 0; i < 9; i++) blade(3, 5 + i * 2.6, 9 + R() * 15, (R() - .5) * 16, .78 + R() * .2); for (let i = 0; i < 6; i++) blade(4, 8 + i * 3, 6 + R() * 9, (R() - .5) * 12, .8 + R() * .2); for (let i = 0; i < 6; i++) blade(14, 9 + i * 2.6, 20 + R() * 11, (R() - .5) * 8, .7 + R() * .2);
  const stem = (l, x, h) => { for (let y = 0; y < h; y++) put(l, x, y, rgb(y % 3 ? '4b6a3c' : '5f8246')); };
  for (const [x, h] of [[10, 25], [17, 30], [23, 21]]) { stem(5, x, h - 4); for (let y = 8; y < h; y++) { const w = (h - y) / h * 3.4 + .4; for (let i = -w; i <= w; i++) if (R() < .8) put(5, x + i, y, rgb(['5a49a8', '7d6cd0', '4a3a8c', '9d90e4'][R() * 4 | 0])); } }
  const flower = (l, x, h, c, m) => { stem(l, x, h); for (const [i, j] of [[-2, 0], [2, 0], [0, 2], [0, -2], [-1, 1], [1, 1], [-1, -1], [1, -1], [-2, 1], [2, -1]]) put(l, x + i, h + j, rgb(c[(i + j & 1)])); for (const [i, j] of [[0, 0], [1, 0], [0, 1]]) put(l, x + i, h + j, rgb(m)); };
  for (const [x, h] of [[7, 14], [15, 21], [24, 12]]) flower(6, x, h, ['f6f2e6', 'd5d2dc'], 'e8b23c'); for (const [x, h] of [[8, 11], [17, 18], [25, 14]]) flower(7, x, h, ['c8442f', 'e0674a'], '5a2430');
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const X = x - 15.5, Y = y - 15.5, r = Math.hypot(X, Y) + (noise(x * .28, y * .28, 5) - .5) * 8; if (r < 13) put(8, x, y, g(clamp(.8 + Y / 34 + (noise(x * .22, y * .22, 9) - .5) * .2)), clamp((13 - r) / 9) * 255); if (Math.hypot(X, Y) < 5) put(9, x, y, g(1), clamp(1 - Math.hypot(X, Y) / 6) * 255); const q = Math.hypot(X, Y * 2); if (q > 11 && q < 14.5) put(16, x, y, g(1)); }
  for (const [l, w] of [[10, 9], [11, 4]]) for (const s of [-1, 1]) for (let i = 0; i < w; i++) for (let j = -4 + i * .3; j < 5 - i * .2; j++) put(l, 16 + s * (i + 1), 16 + j, g(i > w - 2 ? .45 : 1));
  for (let i = 0; i < 7; i++) { const x = 5 + i * 3.6, h = 18 + R() * 9; for (let y = 0; y < h; y++) put(12, x, y, rgb('b08a3c')); for (let y = h - 8; y < h; y++) { put(12, x - 1, y, rgb('d8b252')); put(12, x + (y & 1), y, rgb('f0d27a')); } }
  for (let i = 0; i < 46; i++) { const x = 6 + R() * 20, y = 5 + R() * 20; put(13, x, y - 3, rgb('6c7a3a')); for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) put(13, x + a, y + b, rgb(R() < .5 ? 'e6c04e' : 'c99a34')); }
  for (let y = 0; y < 26; y++) for (let x = 0; x < M; x++) { const X = Math.abs(x - 15.5); if (y < 6 ? X < 3 : X < 2 + (y - 8) * .13 && y > 8) put(15, x, y + 2, g(1)); }
  const t = new T.DataArrayTexture(d, M, M, n); t.format = T.RGBAFormat; t.magFilter = T.NearestFilter; t.minFilter = T.NearestFilter; t.needsUpdate = true; return t; };
