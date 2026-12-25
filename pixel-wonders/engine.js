// A small software renderer for pixel art that is built from real shapes: every leaf is a point with its own direction,
// the sun casts true shadows, and each pixel ends on a short hand-picked colour ramp through an ordered dither.
// One world unit is one pixel. The camera looks down from the front: x goes right, y up, z towards the viewer.
const W = 640, H = 360, S = .79, C = .613, N = W * H;
const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const noise = (x, y, z = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w); const h = (a, b, c) => hash(X + a, Y + b, Z + c), l = c => mix(mix(h(0, 0, c), h(1, 0, c), u), mix(h(0, 1, c), h(1, 1, c), u), v); return w ? mix(l(0), l(1), w) : l(0); };
const fbm = (x, y, z = 0, o = 4) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); t += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 5; z *= 2.03; } return s / t; };
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const BAYER = (() => { let m = [[0]]; for (let k = 0; k < 3; k++) { const n = m.length, r = Array.from({ length: n * 2 }, () => Array(n * 2)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = m[y][x] * 4; r[y][x] = v; r[y][x + n] = v + 2; r[y + n][x] = v + 3; r[y + n][x + n] = v + 1; } m = r; } return new Float32Array(m.flat().map(v => (v + .5) / 64 - .5)); })();
const B4 = (() => { const b = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; return new Float32Array(b.map(v => (v + .5) / 16 - .5)); })();

// what the camera sees at each pixel: depth, direction, material and a nudge along the material's ramp
const buffer = () => ({ d: new Float32Array(N).fill(-1e9), n: new Float32Array(N * 3), m: new Uint8Array(N), o: new Float32Array(N), glow: new Float32Array(N) });
const copy = (a, b) => { a.d.set(b.d); a.n.set(b.n); a.m.set(b.m); a.o.set(b.o); a.glow.set(b.glow); };
const put = (G, x, y, z, nx, ny, nz, m, o, w = 1, h = 1) => { const sx = Math.floor(x - w / 2 + .5), sy = Math.floor(z * S - y * C - h / 2 + .5), d = z * C + y * S; for (let j = 0; j < h; j++) { const q = sy + j; if (q < 0 || q >= H) continue; for (let i = 0; i < w; i++) { const p = sx + i; if (p < 0 || p >= W) continue; const k = q * W + p; if (d < G.d[k]) continue; G.d[k] = d; G.n[k * 3] = nx; G.n[k * 3 + 1] = ny; G.n[k * 3 + 2] = nz; G.m[k] = m; G.o[k] = o; G.glow[k] = 0; } } };

// the sun's own view of the scene; anything nearer to the sun hides what lies behind it
class Sun {
  constructor(dir, cx = W / 2, cz = 250, R = 520) { this.L = norm(dir); this.u = norm(cross([0, 1, 0], this.L)); this.v = cross(this.L, this.u); this.R = R; this.Q = R * 2; this.c = [cx, 0, cz]; this.base = new Float32Array(this.Q * this.Q).fill(-1e9); this.map = new Float32Array(this.Q * this.Q); }
  at(x, y, z) { x -= this.c[0]; z -= this.c[2]; const { L, u, v, R } = this; return [x * u[0] + y * u[1] + z * u[2] + R, x * v[0] + y * v[1] + z * v[2] + R, x * L[0] + y * L[1] + z * L[2]]; }
  put(M, x, y, z, w = 2) { x -= this.c[0]; z -= this.c[2]; const { L, u, v, R, Q } = this, a = Math.floor(x * u[0] + z * u[2] + R - w / 2 + .5), b = Math.floor(x * v[0] + y * v[1] + z * v[2] + R - w / 2 + .5), d = x * L[0] + y * L[1] + z * L[2]; if (a < 0 || b < 0 || a + w > Q || b + w > Q) return; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = (b + j) * Q + a + i; if (d > M[k]) M[k] = d; } }
  // 1 in full sun, 0 in shade, steps between at an edge
  lit(x, y, z, bias = 2.2) { x -= this.c[0]; z -= this.c[2]; const { L, u, v, R, Q, map } = this, a = x * u[0] + z * u[2] + R - .5, b = x * v[0] + y * v[1] + z * v[2] + R - .5, d = x * L[0] + y * L[1] + z * L[2] + bias, i = a | 0, j = b | 0; if (i < 0 || j < 0 || i >= Q - 1 || j >= Q - 1) return 1; const k = j * Q + i; return ((map[k] < d) + (map[k + 1] < d) + (map[k + Q] < d) + (map[k + Q + 1] < d)) / 4; }
}

// solid shapes given as a distance function: drawn once for the camera and once for the sun
const solid = (G, sun, { f, c, r, m, paint }) => {
  const e = .35, grad = (x, y, z) => norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]), [cx, cy, cz] = c, SX = cx, SY = cz * S - cy * C, D = cz * C + cy * S;
  for (let q = Math.max(0, Math.floor(SY - r)); q < Math.min(H, SY + r); q++) for (let p = Math.max(0, Math.floor(SX - r)); p < Math.min(W, SX + r); p++) { const X = p + .5, Y = q + .5, k = q * W + p; if ((X - SX) ** 2 + (Y - SY) ** 2 > r * r) continue; let d = D + r, hit = false; const lo = Math.max(D - r, G.d[k]); for (let i = 0; i < 160 && d > lo; i++) { const y = d * S - Y * C, z = Y * S + d * C, v = f(X, y, z); if (v < .08) { hit = true; break; } d -= Math.max(.12, v * .75); } if (!hit) continue; const y = d * S - Y * C, z = Y * S + d * C, n = grad(X, y, z), [M, o] = paint ? paint(X, y, z, n) : [m, 0]; G.d[k] = d; G.n.set(n, k * 3); G.m[k] = M; G.o[k] = o; G.glow[k] = 0; }
  const [a, b, dc] = sun.at(cx, cy, cz), { L, u, v, Q, R } = sun;
  for (let j = Math.max(0, Math.floor(b - r)); j < Math.min(Q, b + r); j++) for (let i = Math.max(0, Math.floor(a - r)); i < Math.min(Q, a + r); i++) { const A = i + .5 - R, B = j + .5 - R; if ((i + .5 - a) ** 2 + (j + .5 - b) ** 2 > r * r) continue; let d = dc + r; const k = j * Q + i, lo = Math.max(dc - r, sun.base[k]); for (let s = 0; s < 120 && d > lo; s++) { const w = f(A * u[0] + B * v[0] + d * L[0] + sun.c[0], A * u[1] + B * v[1] + d * L[1], A * u[2] + B * v[2] + d * L[2] + sun.c[2]); if (w < .1) { sun.base[k] = d; break; } d -= Math.max(.2, w * .8); } }
};
const smin = (a, b, k) => { const h = clamp(.5 + .5 * (b - a) / k); return mix(b, a, h) - k * h * (1 - h); };
const capsule = (x, y, z, a, b, ra, rb) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)); return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - mix(ra, rb, h); };

// leaves: one row per leaf, moved by the wind each frame
class Leaves {
  constructor() { this.a = []; }
  add(x, y, z, nx, ny, nz, m, o, size, sway, ph) { this.a.push(x, y, z, nx, ny, nz, m, o, size, sway, ph); }
  bake() { this.f = new Float32Array(this.a); this.a = null; this.n = this.f.length / 11; }
  // t runs from 0 to 1 over the loop
  draw(G, sun, t) { const f = this.f, w = Math.PI * 2, M = sun.map; for (let i = 0; i < f.length; i += 11) { const s = f[i + 9], g = s ? (Math.sin(w * t * 5 - f[i] * .021 + f[i + 2] * .013) * .6 + Math.sin(w * t * 13 + f[i + 10] - f[i] * .05) * .4) * s : 0, x = f[i] + g, y = f[i + 1] + (s ? Math.sin(w * t * 17 + f[i + 10]) * s * .25 : 0), z = f[i + 2] + g * .3, q = f[i + 8]; put(G, x, y, z, f[i + 3], f[i + 4], f[i + 5], f[i + 6], f[i + 7], q > 2 ? 3 : q > 1 ? 2 : 1, q > 1 ? 2 : 1); sun.put(M, x, y, z, 2); } }
}
const hex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
module.exports = { W, H, S, C, N, hash, rng, mix, clamp, ss, noise, fbm, norm, cross, BAYER, B4, buffer, copy, put, Sun, solid, smin, capsule, Leaves, hex };
