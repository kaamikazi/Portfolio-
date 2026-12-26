/* The shape of the valley: ground height, water, what the ground is made of, and where feet can go.
   +x is down-right on the screen, +z is down-left, so "far away" is towards -x -z. The square is around 0,0 and the river runs along z. */
import { clamp, mix, ss, fbm, noise } from './tex.js';

export const R = 66, HALF = 47;                       // the ground reaches R; the traveller stays inside HALF
export const riverX = z => 15.5 + Math.sin(z * .085) * 1.6 + ss(26, 44, z) * -8;
export const riverW = z => 4.1 + Math.sin(z * .21 + 1) * .5 + ss(-18, -14, z) * ss(-8, -13, z) * .9;
const lake = (x, z) => Math.hypot((x - 5) / 25, (z - 51) / 16.5) + (fbm(x * .09, z * .09, 2, 5) - .5) * .22;
export const cliffZ = x => -20.5 + (fbm(x * .11, 3.3, 2, 61) - .5) * 5 * ss(5, 12, Math.abs(x - 1.8));
export const level = z => z < -21 ? 3.9 : z < -19.3 ? mix(3.9, -2.5, ss(-21, -19.4, z)) : z < 11.4 ? -2.5 : z < 13 ? mix(-2.5, -3.6, ss(11.4, 12.8, z)) : -3.6;

export const height = (x, z) => {
  const west = -34 + (fbm(z * .1, 1.7, 2, 63) - .5) * 9;
  let h = (fbm(x * .06, z * .06, 3, 3) - .5) * 1.5 * ss(13, 26, Math.hypot(x + 3, z - 1)) + (noise(x * .5, z * .5, 9) - .5) * .12;
  h += ss(cliffZ(x) + .9, cliffZ(x) - .9, z) * 5.2 + ss(-40, -58, z) * 5 * fbm(x * .08, z * .08, 2, 13);        // the high ground
  h += ss(west + 1, west - 1, x) * 2.6 * ss(-22, -16, z) + ss(-50, -64, x) * 4;                                       // a step up to the west
  h += ss(38.5, 40.5, x + (fbm(z * .13, 8, 2, 65) - .5) * 8) * 1.8 * ss(3, 9, Math.abs(z - 4)) + ss(52, 64, x) * 3;   // and one to the east
  h -= ss(24, 40, z) * 2.6 * ss(-34, -22, x) * ss(38, 28, x);                                                         // falling to the lake
  if (x > -.4 && x < 4 && z > -23.4 && z < -13) h = mix(0, 5.2, clamp((-13.6 - z) / 9.2));                              // the great stair
  const l = lake(x, z); if (l < 1.25) h = Math.min(h, mix(-5.2, h, ss(.86, 1.14, l)));
  if (z < 45) { const d = Math.abs(x - riverX(z)) - riverW(z), bed = level(z) - 1.7; h = mix(bed + ss(-3, 0, d) * .6, h, ss(-.1, 1.25 + noise(x * .4, z * .4, 21) * .7, d)); }
  return h; };

// height of the water over a place, or null
export const water = (x, z) => { if (z < 46 && Math.abs(x - riverX(z)) < riverW(z) + 2.2) return level(z); return lake(x, z) < 1.2 ? -3.6 : null; };

// roads, as chains of points with a half width
const roads = [[1.7, [-46, -3], [-36, -2.5], [-29, -1], [-20, 1.5], [-12, 1], [-3, 1], [6, 3.6], [11, 4], [24, 4], [33, 4.5], [47, 4]], [1.6, [1.8, -13], [1.4, -7], [-3, 1]], [1.4, [1.8, -23], [0, -27], [-8, -29.5], [-19, -29], [-30, -33], [-46, -34]], [1.4, [0, -27], [9, -32], [15, -32.6], [22, -32], [31, -31], [46, -34]], [1.4, [-6, 3], [-8, 12], [-7, 20], [-4, 28], [-3, 37]], [1.2, [-8, 13], [-18, 16], [-28, 14], [-33, 20], [-31, 32]], [1.2, [24, 4], [27, 12], [31, 18], [29, 28]], [1.2, [26, 4], [27, -4], [29, -9]], [1, [-24, .6], [-27, -7], [-27, -13]]];
const seg = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
export const road = (x, z) => { let d = 9; for (const [w, ...P] of roads) for (let i = 0; i < P.length - 1; i++) d = Math.min(d, seg(x, z, P[i], P[i + 1]) - w); return d; };
// earth, flagstones, crops, sand: how much of each is showing
export const field = { x: -30, z: 25, w: 9, d: 7 }, field2 = { x: 33, z: 26, w: 8, d: 8 };
export const ground = (x, z) => { const d = road(x, z), q = Math.hypot((x + 3.6) / 10.5, (z - 1) / 7.6), n = (fbm(x * .5, z * .5, 2, 31) - .5) * .9, m = (fbm(x * .22, z * .22, 2, 33) - .5) * .7; const paved = ss(1.02, .82, q + m * .5) * .95; const inF = f => ss(.6, 0, Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.d / 2)); return [clamp(Math.max(ss(1.1, -.5, d + n), ss(1.55, .95, q + m), inF(field), inF(field2))), paved, Math.max(inF(field), inF(field2)), water(x, z) !== null ? ss(.75, .15, height(x, z) - water(x, z)) : 0]; };

// ---- where feet can go ----
const C = .4, N = Math.ceil(HALF * 2 / C); export const decks = [], solid = new Uint8Array(N * N);
const ix = v => Math.floor((v + HALF) / C), at = i => (i + .5) * C - HALF;
export const walkY = (x, z) => { for (const d of decks) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) return d.y(x, z); return height(x, z); };
export const deck = (x0, x1, z0, z1, y) => decks.push({ x0, x1, z0, z1, y });
// boxes and rounds that block the way; a little wider than they look, for shoulders
export const block = (x, z, w, d, pad = .22) => { for (let j = ix(z - d / 2 - pad); j <= ix(z + d / 2 + pad); j++) for (let i = ix(x - w / 2 - pad); i <= ix(x + w / 2 + pad); i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.abs(at(i) - x) < w / 2 + pad && Math.abs(at(j) - z) < d / 2 + pad) solid[j * N + i] = 1; };
export const round = (x, z, r, pad = .22) => { for (let j = ix(z - r - pad); j <= ix(z + r + pad); j++) for (let i = ix(x - r - pad); i <= ix(x + r + pad); i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(at(i) - x, at(j) - z) < r + pad) solid[j * N + i] = 1; };
export const settle = () => { const Y = new Float32Array(N * N), W = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i), z = at(j), k = j * N + i; let y = null; for (const d of decks) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) { y = d.y(x, z); break; } if (y === null) { y = height(x, z); const w = water(x, z); if (w !== null && y < w + .12) W[k] = 1; } Y[k] = y; }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, y = Y[k]; if (W[k] || Math.max(Math.abs(Y[k + 1] - y), Math.abs(Y[k + N] - y), Math.abs(Y[k - 1] - y), Math.abs(Y[k - N] - y)) > .52) solid[k] = 1; } };
export const free = (x, z) => { const i = ix(x), j = ix(z); return i > 0 && j > 0 && i < N - 1 && j < N - 1 && !solid[j * N + i]; };
export const nearFree = (x, z, r = 4) => { if (free(x, z)) return [x, z]; let b = null, bd = 1e9; const i0 = ix(x), j0 = ix(z), k = Math.ceil(r / C); for (let j = j0 - k; j <= j0 + k; j++) for (let i = i0 - k; i <= i0 + k; i++) { const X = at(i), Z = at(j), d = Math.hypot(X - x, Z - z); if (d < bd && free(X, Z)) { bd = d; b = [X, Z]; } } return b; };
const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .15); for (let i = 0; i <= n; i++) if (!free(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n))) return false; return true; };
// shortest way by A*, then pulled straight
export const way = (sx, sz, tx, tz) => { const s = nearFree(sx, sz), t = nearFree(tx, tz, 7); if (!s || !t) return []; if (clear(s, t)) return [t]; const S = ix(s[1]) * N + ix(s[0]), E = ix(t[1]) * N + ix(t[0]), ex = E % N, ez = E / N | 0, cost = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), heap = [[0, S]]; cost[S] = 0; let best = S, bh = 1e9;
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; }, pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
  while (heap.length) { const [, k] = pop(); if (k === E) { best = E; break; } const x = k % N, z = k / N | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const X = x + p, Z = z + q; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const n = Z * N + X; if (solid[n] || p && q && (solid[z * N + X] || solid[Z * N + x])) continue; const c = cost[k] + (p && q ? 1.414 : 1); if (c < cost[n] - 1e-4) { cost[n] = c; from[n] = k; const h = Math.hypot(ex - X, ez - Z); if (h < bh) { bh = h; best = n; } push([c + h, n]); } } }
  const P = []; for (let k = best; k >= 0; k = from[k]) P.push([at(k % N), at(k / N | 0)]); P.reverse(); const out = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 40); while (j > i + 1 && !clear(P[i], P[j])) j--; out.push(P[j]); i = j; } if (best === E && out.length) out[out.length - 1] = t; return out; };
