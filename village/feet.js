/* Where feet can go: a grid of small squares over a land, blocked by walls, water and steep ground, with decks to walk on and a way finder. */
import { clamp, mix } from './tex.js';

export const feet = (HALF, height, water) => {
const C = .4, N = Math.ceil(HALF * 2 / C); const decks = [], solid = new Uint8Array(N * N);
const ix = v => Math.floor((v + HALF) / C), at = i => (i + .5) * C - HALF;
const walkY = (x, z) => { for (const d of decks) if (on(d, x, z)) return d.y(x, z); return height(x, z); };
const on = (d, x, z) => d.in ? d.in(x, z) : x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1;
const deck = (x0, x1, z0, z1, y) => decks.push({ x0, x1, z0, z1, y });
// boxes and rounds that block the way; a little wider than they look, for shoulders
const block = (x, z, w, d, pad = .22) => { for (let j = ix(z - d / 2 - pad); j <= ix(z + d / 2 + pad); j++) for (let i = ix(x - w / 2 - pad); i <= ix(x + w / 2 + pad); i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.abs(at(i) - x) < w / 2 + pad && Math.abs(at(j) - z) < d / 2 + pad) solid[j * N + i] = 1; };
const round = (x, z, r, pad = .22) => { for (let j = ix(z - r - pad); j <= ix(z + r + pad); j++) for (let i = ix(x - r - pad); i <= ix(x + r + pad); i++) if (i >= 0 && j >= 0 && i < N && j < N && Math.hypot(at(i) - x, at(j) - z) < r + pad) solid[j * N + i] = 1; };
// settle once when everything stands; call it again after something big has moved, naming what blocks the way now
let base = null; const settle = extra => { if (base) solid.set(base); else base = solid.slice(); extra?.(); const Y = new Float32Array(N * N), W = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i), z = at(j), k = j * N + i; let y = null; for (const d of decks) if (on(d, x, z)) { y = d.y(x, z); break; } if (y === null) { y = height(x, z); const w = water(x, z); if (w !== null && y < w + .12) W[k] = 1; } Y[k] = y; }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i, y = Y[k]; if (W[k] || Math.max(Math.abs(Y[k + 1] - y), Math.abs(Y[k + N] - y), Math.abs(Y[k - 1] - y), Math.abs(Y[k - N] - y)) > .52) solid[k] = 1; } };
const free = (x, z) => { const i = ix(x), j = ix(z); return i > 0 && j > 0 && i < N - 1 && j < N - 1 && !solid[j * N + i]; };
const nearFree = (x, z, r = 4) => { if (free(x, z)) return [x, z]; let b = null, bd = 1e9; const i0 = ix(x), j0 = ix(z), k = Math.ceil(r / C); for (let j = j0 - k; j <= j0 + k; j++) for (let i = i0 - k; i <= i0 + k; i++) { const X = at(i), Z = at(j), d = Math.hypot(X - x, Z - z); if (d < bd && free(X, Z)) { bd = d; b = [X, Z]; } } return b; };
const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / .15); for (let i = 0; i <= n; i++) if (!free(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n))) return false; return true; };
// shortest way by A*, then pulled straight
const way = (sx, sz, tx, tz) => { const s = nearFree(sx, sz), t = nearFree(tx, tz, 7); if (!s || !t) return []; if (clear(s, t)) return [t]; const S = ix(s[1]) * N + ix(s[0]), E = ix(t[1]) * N + ix(t[0]), ex = E % N, ez = E / N | 0, cost = new Float32Array(N * N).fill(1e9), from = new Int32Array(N * N).fill(-1), heap = [[0, S]]; cost[S] = 0; let best = S, bh = 1e9;
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; }, pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return r; };
  while (heap.length) { const [, k] = pop(); if (k === E) { best = E; break; } const x = k % N, z = k / N | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const X = x + p, Z = z + q; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const n = Z * N + X; if (solid[n] || p && q && (solid[z * N + X] || solid[Z * N + x])) continue; const c = cost[k] + (p && q ? 1.414 : 1); if (c < cost[n] - 1e-4) { cost[n] = c; from[n] = k; const h = Math.hypot(ex - X, ez - Z); if (h < bh) { bh = h; best = n; } push([c + h, n]); } } }
  const P = []; for (let k = best; k >= 0; k = from[k]) P.push([at(k % N), at(k / N | 0)]); P.reverse(); const out = []; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 40); while (j > i + 1 && !clear(P[i], P[j])) j--; out.push(P[j]); i = j; } if (best === E && out.length) out[out.length - 1] = t; return out; };
return { decks, solid, walkY, deck, block, round, settle, free, nearFree, way }; };
