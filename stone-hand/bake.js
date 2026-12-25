// Bakes the stone hand clearing for the game: node bake.js   (writes world.js, and preview pictures into ./preview)
// It is the scene from ../pixel-wonders/palm.js drawn at twice the size. The colours are not baked: every pixel keeps its depth,
// direction, material and whether the sun can reach it, so the game can light the clearing live.
// The little finger and its broken tip are left out here; the game draws them, because they move.
const E = require('../pixel-wonders/engine.js'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { S, C, hash, rng, mix, clamp, ss, noise, fbm, norm, cross, smin, capsule } = E;
const Z2 = 2, W = 640, H = 360, PW = W * Z2, PH = H * Z2, PN = PW * PH; // W and H are world units, PW and PH are pixels

const buffer = () => ({ d: new Float32Array(PN).fill(-1e9), n: new Float32Array(PN * 3), m: new Uint8Array(PN), o: new Float32Array(PN) });
const put = (G, x, y, z, nx, ny, nz, m, o, w = 1, h = 1) => { const sx = Math.floor(x * Z2 - w / 2 + .5), sy = Math.floor((z * S - y * C) * Z2 - h / 2 + .5), d = z * C + y * S; for (let j = 0; j < h; j++) { const q = sy + j; if (q < 0 || q >= PH) continue; for (let i = 0; i < w; i++) { const p = sx + i; if (p < 0 || p >= PW) continue; const k = q * PW + p; if (d < G.d[k]) continue; G.d[k] = d; G.n[k * 3] = nx; G.n[k * 3 + 1] = ny; G.n[k * 3 + 2] = nz; G.m[k] = m; G.o[k] = o; } } };

// the sun's own view of the scene; anything nearer to the sun hides what lies behind it
class Sun {
  constructor(dir, cx = W / 2, cz = 250, R = 520) { this.L = norm(dir); this.u = norm(cross([0, 1, 0], this.L)); this.v = cross(this.L, this.u); this.R = R * Z2; this.Q = this.R * 2; this.c = [cx, 0, cz]; this.base = new Float32Array(this.Q * this.Q).fill(-1e9); }
  at(x, y, z) { x -= this.c[0]; z -= this.c[2]; const { L, u, v, R } = this; return [(x * u[0] + y * u[1] + z * u[2]) * Z2 + R, (x * v[0] + y * v[1] + z * v[2]) * Z2 + R, x * L[0] + y * L[1] + z * L[2]]; }
  put(x, y, z, w = 2) { const [A, B, d] = this.at(x, y, z), { Q, base } = this, a = Math.floor(A - w / 2 + .5), b = Math.floor(B - w / 2 + .5); if (a < 0 || b < 0 || a + w > Q || b + w > Q) return; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const k = (b + j) * Q + a + i; if (d > base[k]) base[k] = d; } }
  lit(x, y, z, bias = 2.2) { const [A, B, D] = this.at(x, y, z), { Q, base } = this, i = Math.floor(A - .5), j = Math.floor(B - .5), d = D + bias; if (i < 0 || j < 0 || i >= Q - 1 || j >= Q - 1) return 1; const k = j * Q + i; return ((base[k] < d) + (base[k + 1] < d) + (base[k + Q] < d) + (base[k + Q + 1] < d)) / 4; }
}
// solid shapes given as a distance function: drawn once for the camera and once for the sun
const solid = (G, sun, { f, c, r, m, paint }) => {
  const e = .22, grad = (x, y, z) => norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]), [cx, cy, cz] = c, SX = cx, SY = cz * S - cy * C, D = cz * C + cy * S;
  for (let q = Math.max(0, Math.floor((SY - r) * Z2)); q < Math.min(PH, (SY + r) * Z2); q++) for (let p = Math.max(0, Math.floor((SX - r) * Z2)); p < Math.min(PW, (SX + r) * Z2); p++) { const X = (p + .5) / Z2, Y = (q + .5) / Z2, k = q * PW + p; if ((X - SX) ** 2 + (Y - SY) ** 2 > r * r) continue; let d = D + r, hit = false; const lo = Math.max(D - r, G.d[k]); for (let i = 0; i < 200 && d > lo; i++) { const y = d * S - Y * C, z = Y * S + d * C, v = f(X, y, z); if (v < .06) { hit = true; break; } d -= Math.max(.09, v * .75); } if (!hit) continue; const y = d * S - Y * C, z = Y * S + d * C, n = grad(X, y, z), [M, o] = paint ? paint(X, y, z, n) : [m, 0]; G.d[k] = d; G.n.set(n, k * 3); G.m[k] = M; G.o[k] = o; }
  const [a, b, dc] = sun.at(cx, cy, cz), { L, u, v, Q, R } = sun, rr = r * Z2;
  for (let j = Math.max(0, Math.floor(b - rr)); j < Math.min(Q, b + rr); j++) for (let i = Math.max(0, Math.floor(a - rr)); i < Math.min(Q, a + rr); i++) { const A = (i + .5 - R) / Z2, B = (j + .5 - R) / Z2; if ((i + .5 - a) ** 2 + (j + .5 - b) ** 2 > rr * rr) continue; let d = dc + r; const k = j * Q + i, lo = Math.max(dc - r, sun.base[k]); for (let s = 0; s < 140 && d > lo; s++) { const w = f(A * u[0] + B * v[0] + d * L[0] + sun.c[0], A * u[1] + B * v[1] + d * L[1], A * u[2] + B * v[2] + d * L[2] + sun.c[2]); if (w < .08) { sun.base[k] = d; break; } d -= Math.max(.15, w * .8); } }
};
// leaves: at this size each one becomes a small cluster
const leaves = { n: 0, add(x, y, z, nx, ny, nz, m, o, size, sway) { leaves.n++; const many = size > 1 ? 4 : 3, big = sway || size > 1; for (let i = 0; i < many; i++) { const a = i ? .62 : 0, q = 1 + (R2() < (size > 1 ? .62 : .3)), X = x + (R2() - .5) * 2 * a, Y = y + (R2() - .5) * 2 * a, Z = z + (R2() - .5) * 2 * a; put(base, X, Y, Z, nx + (R2() - .5) * .3, ny, nz + (R2() - .5) * .3, m, o + (R2() - .5) * .7, big ? q : 1, big ? q : 1); sun.put(X, Y, Z, 2); } } };
const GRASS = 0, LEAF = 1, PINE = 2, GOLD = 3, RED = 4, STONE = 5, EARTH = 6, WATER = 7, BARK = 8, WHITE = 9, ORANGE = 10;
const base = buffer(), R = rng(11), R2 = rng(23);
const sun = new Sun([-.66, .60, .34]);
const segd = (x, z, P) => { let b = 1e9, at = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, h = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * h, z - az - dz * h); if (d < b) { b = d; at = i + h; } } return [b, at]; };
const curve = (P, n = 9) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } o.push(P.at(-1)); return o; };
// the lie of the land
const PATH = curve([[-20, 392], [60, 372], [118, 392], [176, 424], [246, 436], [322, 430], [396, 402], [446, 366], [506, 344], [566, 312], [612, 282], [670, 270]]);
const STREAM = curve([[344, 214], [364, 219], [386, 226], [404, 238], [430, 246], [452, 262], [500, 282], [512, 320], [488, 356], [500, 396], [540, 430], [556, 480], [560, 560]]);
const POND = [462, 268, 40, 24];
const HX = 292, HZ = 262, K = 1.18; // the hand
const wob = (x, z) => (fbm(x * .06, z * .06, 3, 3) - .5);
const pathD = (x, z) => segd(x + wob(x, z) * 9, z + wob(z, x) * 9, PATH)[0], streamD = (x, z) => segd(x + wob(x, z) * 14, z + wob(z, x) * 14, STREAM)[0], pondD = (x, z) => { const a = Math.atan2((z - POND[1]) / POND[3], (x - POND[0]) / POND[2]); return Math.hypot((x - POND[0]) / POND[2], (z - POND[1]) / POND[3]) - 1 - (noise(Math.cos(a) * 1.3 + 9, Math.sin(a) * 1.3 + 9) - .5) * .42; };
const handR = (x, z) => Math.hypot((x - HX) / 1.0, (z - HZ + 12) / 1.15);
const gz0 = -120, GW = W * Z2, GD = 700 * Z2, // the land, on a grid as fine as the pixels
   hgt = new Float32Array(GW * GD), kind = new Uint8Array(GW * GD), wet = new Float32Array(GW * GD), cell = (x, z) => clamp(Math.floor((z - gz0) * Z2), 0, GD - 1) * GW + clamp(Math.floor(x * Z2), 0, GW - 1);
const ground = (x, z) => (fbm(x * .011, z * .011, 1, 4) - .5) * 30 + ss(110, -60, z) * 40 + ss(150, 0, x) * 8;
for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) { const x = (i + .5) / Z2, z = (j + .5) / Z2 + gz0, sd = streamD(x, z), pd = pondD(x, z); let h = ground(x, z); const flat = ground(462, 268) - 5; const near = Math.max(ss(34, 8, sd), ss(1.0, .05, pd)); h = mix(h, Math.min(h, flat + 5), near * .9); const water = sd < 6.5 || pd < 0; const q = pathD(x, z); if (q < 9) h -= ss(9, 3, q) * 1.6; const k = j * GW + i; if (water) { h = Math.min(h, flat); wet[k] = Math.max(ss(0, 5, 6.5 - sd), ss(0, .55, -pd)); kind[k] = WATER; } else kind[k] = q < 5.4 + (hash(i, j, 7) - .5) * 1.6 ? EARTH : GRASS; hgt[k] = h; }
const hAt = (x, z) => hgt[cell(x, z)];

const shade = new Float32Array(GW * GD);
const G0 = hAt(HX, HZ + 40) - 6;
// ---- the hand, in its own space: the wrist towards the viewer, fingers away from the viewer and curling up ----
const FING = [ // root x, root z, length, thick, spread, curl
  [-41, -48, 1.02, 14.5, -.20, .62], [-13, -57, 1.18, 15.5, -.05, .50], [15, -55, 1.08, 14.8, .09, .56], [40, -44, .86, 12.6, .26, .74]].slice(0, 3).map(([x, z, l, r, sp, cu], i) => { const P = [[x, 21, z]]; let a = .16, p = P[0]; for (const [q, k] of [[36, 0], [27, 1], [20, 1]]) { a += k * cu + .1; const d = [Math.sin(sp) * Math.cos(a), Math.sin(a), -Math.cos(sp) * Math.cos(a)], L = q * l; p = p.map((v, j) => v + d[j] * L); P.push(p); } return { P, r, cut: 0 }; });
const TH = [[-50, 18, 22], [-79, 27, -6], [-92, 42, -30], [-95, 58, -46]];
const cracks = (x, y, z) => Math.abs(noise(x * .045 + 4, y * .045, z * .045) - .5);
const hand = (X, Y, Z) => { const x = (X - HX) / K, y = (Y - G0) / K, z = (Z - HZ) / K;
  const qx = Math.abs(x * .98) - 42, qy = Math.abs(y - 13) - 9, qz = Math.abs(z + 2) - 44; let d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 12;
  d = smin(d, capsule(x, y, z, [-34, 23, 26], [-22, 22, 46], 19, 17), 16); d = smin(d, capsule(x, y, z, [38, 22, 0], [33, 20, 44], 14, 17), 14); // the pads
  d = smin(d, capsule(x, y, z, [2, 12, 46], [5, -16, 104], 33, 27), 22); // wrist, sinking into the ground
  let dd = 1e9; for (const g of FING) { let e = 1e9; for (let i = 0; i < 3 - g.cut; i++) { const ra = g.r - i * 1.6, a = g.P[i], b = g.P[i + 1]; e = smin(e, capsule(x, y, z, a, b, ra, ra - 1.3), 3.2); } if (g.cut) { const c = g.P[2], n = norm([.25, 1, -.35]); e = Math.max(e, (x - c[0]) * n[0] + (y - c[1]) * n[1] + (z - c[2]) * n[2] - 4 - noise(x * .4, z * .4) * 5); } dd = Math.min(dd, e); } d = smin(d, dd, 7);
  let t = 1e9; for (let i = 0; i < 3; i++) t = smin(t, capsule(x, y, z, TH[i], TH[i + 1], 18 - i * 2.4, 15.6 - i * 2.4), 4); d = smin(d, t, 11);
  // the hollow of the palm, and the notch where the water leaves
  d = Math.max(d, -(Math.hypot(x / 1.18 - 3, (y - 44) * 1.12, (z + 7) / 1.02) - 31.5)); d = Math.max(d, -capsule(x, y, z, [22, 27, -22], [66, 17, -34], 6.5, 6.5));
  if (d < 6) { // cut lines, joints, worn stone
    const l1 = Math.abs(z - 16 + x * .22 - (x * x) * .006), l2 = Math.abs(Math.hypot(x + 46, z - 34) - 38); if (y > 14 && z > -44) d += ss(1.8, .2, Math.min(l1, l2)) * 1.6;
    d += ss(.03, 0, cracks(x, y, z)) * 2.0 + (fbm(x * .12, y * .12, z * .12, 4) - .5) * 3.4 + ss(.62, .78, noise(x * .16 + 7, y * .16, z * .16)) * 2.2;
    const row = Math.abs(((y * .9 + x * .12 + noise(x * .05, z * .05) * 9) % 13 + 13) % 13 - 6.5); d += ss(1, 0, row) * .7; }
  return d * K; };
const moss = (x, y, z, n, lvl = .52) => n[1] > .55 && fbm(x * .05 + 3, z * .05, y * .05, 4) + (n[1] - .75) * .25 > lvl;
const stone = (lvl, k = 0) => (x, y, z, n) => moss(x, y, z, n, lvl) ? [GRASS, (fbm(x * .3, z * .3, 0, 2) - .5) * 2 + .5] : [STONE, k + (fbm(x * .09, y * .16, z * .09, 4) - .5) * 2.6 + (hash(x * 2, y * 2, z * 2) - .5) * .7];
solid(base, sun, { f: hand, c: [HX, G0 + 30, HZ - 6], r: 165, paint: stone(.56, .15) });
// the pool in the palm
const POOLY = G0 + 23.5 * K, inPool = (x, z) => { const a = (x - HX) / K, b = (z - HZ) / K; return Math.hypot(a / 1.18 - 3, (23.5 - 44) * 1.12, (b + 7) / 1.02) < 31.5; };
for (let z = HZ - 60; z < HZ + 60; z += .3) for (let x = HX - 70; x < HX + 80; x += .5) if (inPool(x, z)) { const a = (x - HX) / K, b = (z - HZ) / K, e = 1 - Math.hypot(a / 1.18 - 3, (b + 7) / 1.02) / 24; put(base, x, POOLY, z, 0, 1, 0, WATER, clamp(e, 0, 1)); }
// ---- loose rocks ----
const rock = (x, z, r, seed, sq = .7, lvl = .55) => { const y = hAt(x, z) + r * sq * .35, q = seed * 13.7, A = rng(seed), pl = Array.from({ length: 7 }, () => { const a = A() * 6.28, b = A() * 1.7 - .5; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), .62 + A() * .34]; }); solid(base, sun, { c: [x, y, z], r: r * 1.35, paint: stone(lvl, A() * .8 - .3), f: (X, Y, Z) => { const a = (X - x) / r, b = (Y - y) / (r * sq), c = (Z - z) / r; let d = Math.hypot(a, b, c) - 1; for (const p of pl) d = Math.max(d, a * p[0] + b * p[1] + c * p[2] - p[3]); return (d + (fbm(X * .14 + q, Y * .14, Z * .14, 3) - .5) * .28) * r * sq * .8; } }); };
const ROCKS = [];
for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R() * .2, x = POND[0] + Math.cos(a) * (POND[2] + 5 + R() * 4), z = POND[1] + Math.sin(a) * (POND[3] + 5 + R() * 3); if (streamD(x, z) > 9) ROCKS.push([x, z, 3 + R() * 4]); }
for (const [x, z, r] of [[206, 338, 13], [224, 352, 9], [192, 350, 7], [430, 356, 5], [170, 226, 10], [156, 238, 6], [548, 226, 17], [570, 240, 11], [532, 238, 7], [90, 300, 8], [612, 340, 9], [600, 352, 5], [440, 420, 7], [120, 428, 6], [330, 442, 5], [262, 436, 4]]) ROCKS.push([x, z, r]);
for (let i = 0; i < 60; i++) { const x = R() * W, z = 100 + R() * 380, s = streamD(x, z); if (s > 6 && s < 15) ROCKS.push([x, z, 2 + R() * 2.6]); }
ROCKS.forEach(([x, z, r], i) => rock(x, z, r, i + 5, .62 + hash(i, 1, 2) * .3));
// a plank bridge where the path meets the stream
const BR = (() => { let b = 1e9, at = null; for (let z = 300; z < 380; z++) for (let x = 470; x < 540; x++) { const v = pathD(x, z) + streamD(x, z); if (v < b) { b = v; at = [x, z]; } } return at; })(), brY = hAt(BR[0] - 16, BR[1] + 8) + 3;
{ const [bx, bz] = BR, dir = norm([1, 0, -.42]), sd = [-dir[2], 0, dir[0]], box = (x, y, z, a, b, c) => { const p = Math.abs(x) - a, q = Math.abs(y) - b, r = Math.abs(z) - c; return Math.hypot(Math.max(p, 0), Math.max(q, 0), Math.max(r, 0)) + Math.min(Math.max(p, q, r), 0); };
  solid(base, sun, { c: [bx, brY, bz], r: 27, paint: (x, y, z) => { const u = (x - bx) * dir[0] + (z - bz) * dir[2]; return [EARTH, y - brY > 1.4 ? .9 : (hash(Math.floor(u / 3.2), 1, 5) - .5) * 1.8 - (((u % 3.2) + 3.2) % 3.2 < .8 ? 2 : 0) + .5]; }, f: (x, y, z) => { const u = (x - bx) * dir[0] + (z - bz) * dir[2], v = (x - bx) * sd[0] + (z - bz) * sd[2], w = y - brY - 2.2 * (1 - (u / 17) ** 2); let d = box(u, w, v, 17, 1, 6.5); for (const e of [-6.4, 6.4]) { d = Math.min(d, box(u, w - 7.5, v - e, 17, .55, .6)); for (const p of [-16, -5.3, 5.3, 16]) d = Math.min(d, box(u - p, w - 3.6, v - e, .75, 4.6, .75)); } return d; } }); }
// red-capped mushrooms and a cairn beside the path
for (const [x, z, q] of [[214, 452, 3], [221, 456, 2], [150, 398, 2.4], [470, 336, 2.4], [476, 340, 1.8], [580, 330, 2.6]]) { const y = hAt(x, z); for (let i = 0; i < q * 2; i++) leaves.add(x, y + i, z, 0, .3, .9, 9, -.5, 2, 0, 0); for (let i = 0; i < 90; i++) { const a = R() * 6.28, b = R(), c = Math.sqrt(1 - b * b); leaves.add(x + Math.cos(a) * c * q * 1.3, y + q * 2 + b * q, z + Math.sin(a) * c * q * 1.3, Math.cos(a) * c, b, Math.sin(a) * c, R() < .1 ? 9 : 4, .3, 1, 0, 0); } }
{ let y = hAt(352, 408); for (const q of [5, 4, 3.1, 2.2]) { const c = [352 + (R() - .5) * 1.5, y + q * .5, 408]; solid(base, sun, { c, r: q * 1.5, paint: stone(.8, .6), f: (X, Y, Z) => (Math.hypot(X - c[0], (Y - c[1]) * 1.7, Z - c[2]) - q) * .6 }); y += q * 1.05; } }

// ---- trees ----
const TREES = [], leaf = (...a) => leaves.add(...a);
const trunk = (x, z, y0, h, r, lean = 0, o = 0) => { for (let y = 0; y < h; y += .7) { const k = y / h, q = r * (1 - k * .55) + (k < .12 ? (0.12 - k) * r * 6 : 0), cx = x + lean * k * k * h; for (let a = 0; a < 6.28; a += .8 / Math.max(1, q)) leaf(cx + Math.cos(a) * q, y0 + y, z + Math.sin(a) * q, Math.cos(a), .1, Math.sin(a), BARK, o + (hash(a * 9, y / 3, x) - .5) * 1.4, 1, 0, 0); } };
const pine = (x, z, h, m = PINE, y0 = hAt(x, z)) => { TREES.push([x, z, h * .24]); const r = h * (.235 + R() * .04), tone = R() * .9 - .5; trunk(x, z, y0, h * .94, h * .02 + .7, 0, .9); const tiers = Math.round(h / 7.5);
  for (let i = 0; i < tiers; i++) { const k = i / (tiers - .35), y = h * (.13 + .85 * k), q = r * Math.pow(1 - k, .85) + 1.4, n = Math.max(4, Math.round(5 + q * .42)), a0 = R() * 6.28; for (let b = 0; b < n; b++) { const a = a0 + (b + R() * .5) / n * 6.283, L = q * (.8 + R() * .34), ca = Math.cos(a), sa = Math.sin(a), w = 1.6 + q * .17, c = Math.round(9 + L * 2.3); for (let j = 0; j < c; j++) { const e = Math.pow(R(), .7), o = (R() - .5) * w * 2 * (1 - e * .55), v = R(); leaf(x + ca * L * e - sa * o, y0 + y - e * e * L * .34 + v * 2.2 - Math.abs(o) * .3, z + sa * L * e + ca * o, ca * .5 - sa * o * .12, .74, sa * .5 + ca * o * .12, m, tone + (e - .62) * 2.7 + (v - .5) * 1.8 + (R() - .5) * .9, R() < .42 ? 2 : 1, .2 + k * h * .011, a); } } }
  for (let j = 0; j < 14; j++) leaf(x + (R() - .5) * 2, y0 + h * (.95 + R() * .07), z + (R() - .5) * 2, -.3, .8, .4, m, tone + .6 + R(), 1, .9, 0); };
const crown = (x, y, z, rx, ry, m, tone, n, sway, lowest = -.35) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, b = mix(lowest, 1, Math.pow(R(), .8)), c = Math.sqrt(1 - b * b), j = .8 + R() * .28, nx = Math.cos(a) * c, nz = Math.sin(a) * c; leaf(x + nx * rx * j, y + b * ry * j, z + nz * rx * j, nx * .85, b * .75 + .3, nz * .85, m, tone + b * 1.1 - .4 + (j - .94) * 5 + (R() - .5) * 1.7, R() < .5 ? 2 : 1, sway, a); } };
const broad = (x, z, h, m = LEAF, y0 = hAt(x, z), wide = 1) => { TREES.push([x, z, h * .42]); const tone = R() * .7 - .35, rr = h * .36 * wide, n = 9 + Math.round(rr / 4); trunk(x, z, y0, h * .62, h * .042 + .8, R() * .16 - .08, .5);
  for (let i = 0; i < 5; i++) { const a = R() * 6.28, L = rr * .8; for (let k = 0; k < 1; k += .05) leaf(x + Math.cos(a) * L * k, y0 + h * (.4 + k * .28), z + Math.sin(a) * L * k, 0, .3, .8, BARK, .5, 2, 0, 0); }
  for (let i = 0; i < n; i++) { const a = i * 2.4 + R(), q = Math.sqrt(i / n) * rr, r = rr * (.40 + R() * .16) * (1 - q / rr * .25), cy = y0 + h * .74 + (1 - (q / rr) ** 2) * h * .17 + (R() - .5) * h * .09 - (i % 3 === 2 ? h * .1 : 0); crown(x + Math.cos(a) * q, cy, z + Math.sin(a) * q * .9, r, r * .74, m, tone + (R() - .5) * .7, Math.round(r * r * 2.5 + 30), .5 + h * .008); } };
const bush = (x, z, r, m = LEAF, y0 = hAt(x, z)) => { for (let i = 0; i < 3; i++) crown(x + (R() - .5) * r * 1.3, y0 + r * .3, z + (R() - .5) * r, r * (.6 + R() * .3), r * .62, m, R() * .6 - .5, Math.round(r * r * 2 + 12), .25, 0); };
// where trees may stand: thick at the edges, a clearing around the hand
const free = (x, z) => Math.min(pathD(x, z) - 9, streamD(x, z) - 13, (pondD(x, z)) * 30 - 8, handR(x, z) - 150, Math.hypot(x - 404, z - 346) - 30, Math.hypot(x - 552, z - 230) - 26);
const spots = []; const tryAt = (x, z, gap) => free(x, z) > 0 && spots.every(p => Math.hypot(p[0] - x, (p[1] - z)) > (gap + p[2]) / 2) && spots.push([x, z, gap]);
for (let i = 0; i < 9000; i++) { const x = R() * (W + 40) - 20, z = R() * 650 - 60, edge = Math.max(ss(170, 40, z), ss(150, 20, x) * .9, ss(500, 640, x) * .8, ss(420, 500, z)); const g = fbm(x * .012 + 8, z * .012, 2, 3); if (R() < edge * 1.25 - .15 + (g - .5) * .9) tryAt(x, z, 17 + g * 10); }
for (const [x, z, g] of spots) { const c = fbm(x * .0085 + 31, z * .0085, 5, 3), q = R(), warm = fbm(x * .013 + 3, z * .013 + 70, 9, 2); if (z > 418 && x > 170 && x < 470 && R() < .55) continue; if (c > .5) pine(clamp(x, 2, W - 3), z, 62 + R() * 40, warm > .6 && q < .75 ? GOLD : PINE); else broad(clamp(x, 2, W - 3), z, 46 + R() * 22, warm > .6 ? (q < .6 ? GOLD : RED) : warm < .36 && q < .4 ? RED : LEAF); }
// chosen trees: the one in the palm, and a few that frame it
{ const x = HX - 26 * K, z = HZ - 24 * K, y0 = G0 + 22 * K; broad(x, z, 74, GOLD, y0, 1.05); }
broad(132, 268, 66, RED); broad(560, 200, 60, GOLD); pine(500, 180, 92, GOLD); pine(520, 190, 74, GOLD); broad(608, 392, 70, RED);
for (let i = 0; i < 260; i++) { const x = R() * W, z = R() * 520 - 20; if (free(x, z) > -4 && R() < .5) bush(x, z, 3 + R() * 4.5, R() < .16 ? GOLD : R() < .1 ? RED : LEAF); }
for (const [x, z] of [[-44, 12], [-30, 44], [34, 34], [48, 4], [-6, 52], [14, -44], [-92, -38], [-20, 78], [20, 88]]) { const X = HX + x * K, Z = HZ + z * K; let y = G0 + 110; while (y > G0 - 10 && hand(X, y, Z) > .5) y -= .5; if (y > G0) bush(X, Z, 4 + R() * 4, R() < .3 ? GOLD : LEAF, y - 1); }
// vines hanging from the fingers
for (const g of FING) for (let v = 0; v < 3; v++) { const a = g.P[1 + (v % 2)], x0 = HX + (a[0] + (R() - .5) * 16) * K, z0 = HZ + (a[2] + 4) * K; let y = G0 + a[1] * K; for (let L = 10 + R() * 22, k = 0; k < L; k += .8) { let Z = z0 + 40; while (Z > z0 - 40 && hand(x0 + Math.sin(k * .3 + v) * 1.6, y - k, Z) > .6) Z -= .5; if (Z > z0 - 38) for (let j = 0; j < 2; j++) leaf(x0 + Math.sin(k * .3 + v) * 1.6 + (R() - .5) * 3, y - k, Z + .8, -.2, .5, .8, LEAF, (R() - .5) * 2, 1, .2, R() * 6); } }
// grass blades, flowers and fallen leaves
for (let i = 0; i < 60000; i++) { const x = R() * W, z = R() * 600 - 40, k = cell(x, z); if (kind[k] !== GRASS) continue; const y = hgt[k], n = fbm(x * .03, z * .03, 6, 3); if (n > .47) { const h = 1 + R() * 2.4; leaf(x, y + h, z, -.2, .95, .2, GRASS, 1.1 + (R() - .5) * 1.8, 1, .35, R() * 6); if (h > 2) leaf(x, y + h - 1.4, z, 0, .9, .3, GRASS, -.2, 1, .1, 0); } }
for (const [x, z, r] of TREES) { for (let i = 0; i < r * 2.4; i++) { const t = R() * 6.28, q = Math.pow(R(), .6) * r * 1.7, X = x + Math.cos(t) * q, Z = z + Math.sin(t) * q; if (X < 0 || X >= W) continue; const k = cell(X, Z), c = fbm(x * .013 + 3, z * .013 + 70, 9, 2); if (c > .55 || R() < .1) if (kind[k] !== WATER) leaf(X, hgt[k] + .8, Z, 0, 1, 0, R() < .7 ? GOLD : RED, (R() - .5) * 2, 1, 0, 0); } }
// soft dark under the trees, the hand and the rocks
for (const [x, z, r] of [...TREES, ...ROCKS.map(r => [r[0], r[1], r[2] * 1.4])]) { const q = (r * 1.5 + 3) * Z2, cx = x * Z2, cz = (z - gz0) * Z2; for (let j = Math.max(0, Math.floor(cz - q)); j < Math.min(GD, cz + q); j++) for (let i = Math.max(0, Math.floor(cx - q)); i < Math.min(GW, cx + q); i++) { const d = Math.hypot(i - cx, j - cz) / q; if (d < 1) shade[j * GW + i] = Math.min(1.6, shade[j * GW + i] + (1 - d) * .9); } }
console.log('leaves', leaves.n);

// ---- the ground, as the camera sees it ----
for (let q = 0; q < PH; q++) for (let p = 0; p < PW; p++) { const k = q * PW + p, x = (p + .5) / Z2, Y = (q + .5) / Z2; let y, z, hit = 0, dd = (Y * C + 70) / S; for (; dd > -400; dd -= .4) { y = dd * S - Y * C; z = Y * S + dd * C; if (z < gz0) break; if (y <= hAt(x, z)) { hit = 1; break; } } if (!hit || dd < base.d[k]) continue;
  const g = cell(x, z), m = kind[g], n = m === WATER ? [0, 1, 0] : norm([(hAt(x - 1, z) - hAt(x + 1, z)) * .6, 1, (hAt(x, z - 1) - hAt(x, z + 1)) * .6]); base.d[k] = dd; base.n.set(n, k * 3); base.m[k] = m;
  base.o[k] = m === WATER ? wet[g] : m === EARTH ? (fbm(x * .16, z * .16, 1, 3) - .5) * 2.4 + (hash(p, z * 2, 3) < .04 ? 1.4 : 0) - shade[g] * .6 : (fbm(x * .035, z * .035, 4, 3) - .5) * 3 + (noise(x * .9, z * .85, 2) - .5) * 1.2 - shade[g]; }
for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) if (kind[j * GW + i] !== WATER) sun.put((i + .5) / Z2, hgt[j * GW + i] - 1.5, (j + .5) / Z2 + gz0, 2);

// ---- where one can walk: a grid of 2 world units with the height of the ground or the palm, and what is there ----
const NW = W / 2, ND = 260, walk = new Uint8Array(NW * ND), high = new Float32Array(NW * ND), sunny = new Uint8Array(NW * ND);
const handTop = (x, z) => { for (let y = G0 + 62; y > G0 - 4; y -= .7) if (hand(x, y, z) < .4) return y; return -1e9; };
const onBridge = (x, z) => { const dir = norm([1, 0, -.42]), u = (x - BR[0]) * dir[0] + (z - BR[1]) * dir[2], v = -(x - BR[0]) * dir[2] + (z - BR[1]) * dir[0]; return Math.abs(u) < 18 && Math.abs(v) < 5.4 ? brY + 1 + 2.2 * (1 - (u / 17) ** 2) - ss(10, 18, Math.abs(u)) * 3 : 0; };
for (let j = 0; j < ND; j++) for (let i = 0; i < NW; i++) { const x = i * 2 + 1, z = j * 2 + 1, k = j * NW + i; let h = hAt(x, z), c = kind[cell(x, z)] === WATER ? 2 : 1;
  if (streamD(x, z) < 8 || pondD(x, z) < .06) c = 2;
  for (const [a, b, r] of ROCKS) if (r > 3.4 && Math.hypot(x - a, z - b) < r * .95 + 1.5) c = 3;
  for (const [a, b, r] of TREES) if (Math.hypot(x - a, z - b) < 5 + r * .08) c = 4;
  if (Math.hypot(x - 352, z - 408) < 6) c = 3;
  const b = onBridge(x, z); if (b) { c = 1; h = b; }
  if (Math.abs(x - HX) < 150 && Math.abs(z - HZ) < 170) { const t = handTop(x, z); if (t > h + 3) { h = t; c = inPool(x, z) && t < POOLY + 1 ? 2 : 5; if (c === 2) h = POOLY; } else for (const a of [[4, 0], [-4, 0], [0, 4], [0, -4]]) if (c === 1 && !b && handTop(x + a[0], z + a[1]) > h + 6) c = 3; }
  walk[k] = c; high[k] = h; sunny[k] = Math.round(sun.lit(x, h + 9, z, 3) * 4); }

// ---- write it out ----
const crc = (() => { const T = Int32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; }); return b => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; }; })();
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
const png = (w, h, rgb) => { // each row takes the filter that leaves the smallest numbers
  const rows = []; for (let y = 0; y < h; y++) { let best = null, bs = 1e18; for (const f of [0, 1, 2, 4]) { const r = Buffer.alloc(w * 3 + 1); r[0] = f; let s = 0; for (let i = 0; i < w * 3; i++) { const o = y * w * 3 + i, a = i > 2 ? rgb[o - 3] : 0, b = y ? rgb[o - w * 3] : 0, c = i > 2 && y ? rgb[o - w * 3 - 3] : 0; let p = 0; if (f === 1) p = a; else if (f === 2) p = b; else if (f === 4) { const q = a + b - c, A = Math.abs(q - a), B = Math.abs(q - b), D = Math.abs(q - c); p = A <= B && A <= D ? a : B <= D ? b : c; } const v = rgb[o] - p & 255; r[i + 1] = v; s += v < 128 ? v : 256 - v; } if (s < bs) { bs = s; best = r; } } rows.push(best); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]); };
const b255 = v => clamp(Math.round(v * 255), 0, 255), A = Buffer.alloc(PN * 3), B = Buffer.alloc(PN * 3), DMIN = -200, DSTEP = 1 / 80;
for (let q = 0; q < PH; q++) for (let p = 0; p < PW; p++) { const k = q * PW + p, d = Math.max(base.d[k], DMIN), X = (p + .5) / Z2, Y = (q + .5) / Z2, m = base.m[k], v = Math.round((d - DMIN) / DSTEP); let [nx, ny, nz] = norm([base.n[k * 3], base.n[k * 3 + 1], base.n[k * 3 + 2]]);
  const soft = m <= RED, lit = sun.lit(X, d * S - Y * C, Y * S + d * C, soft ? 3 : 2);
  A[k * 3] = v >> 8; A[k * 3 + 1] = v & 255; A[k * 3 + 2] = m * 8 + Math.round(lit * 4);
  // the direction folds onto a square: two numbers instead of three
  const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz); nx /= s; ny /= s; nz /= s; let a = nx, b = nz; if (ny < 0) { a = (1 - Math.abs(nz)) * (nx < 0 ? -1 : 1); b = (1 - Math.abs(nx)) * (nz < 0 ? -1 : 1); }
  B[k * 3] = b255(a * .5 + .5) & 0xFC; B[k * 3 + 1] = b255(b * .5 + .5) & 0xFC; B[k * 3 + 2] = b255((base.o[k] + 6) / 12) & 0xFE; }
const nav = Buffer.alloc(NW * ND * 3); for (let k = 0; k < NW * ND; k++) { nav.writeInt16LE(Math.round(clamp(high[k], -200, 200) * 100), k * 3); nav[k * 3 + 2] = walk[k] * 8 + sunny[k]; }
const a = png(PW, PH, A), b = png(PW, PH, B);
fs.writeFileSync(path.join(__dirname, 'world.js'), `// Made by bake.js. Two pictures that hold depth, material, sun and direction for each pixel, and the walking grid.\nwindow.WORLD = {\n  info: ${JSON.stringify({ W, H, Z: Z2, S, C, L: sun.L, DMIN, DSTEP, NW, ND, G0, POOLY, HX, HZ, K, POND, BR, brY, pondY: hAt(462, 268), fallY: hAt(388, 226) })},\n  nav: '${nav.toString('base64')}',\n  a: 'data:image/png;base64,${a.toString('base64')}',\n  b: 'data:image/png;base64,${b.toString('base64')}'\n};\n`);
console.log('world.js', (fs.statSync(path.join(__dirname, 'world.js')).size / 1e6).toFixed(1) + ' MB', process.uptime().toFixed(0) + ' s');
if (process.argv[2]) { const col = [[20, 20, 30], [70, 140, 60], [30, 110, 150], [120, 120, 130], [90, 60, 30], [200, 190, 150]], o = Buffer.alloc(NW * ND * 3); for (let k = 0; k < NW * ND; k++) col[walk[k]].forEach((v, i) => o[k * 3 + i] = v * (.5 + sunny[k] / 8)); fs.writeFileSync(path.join(process.argv[2], 'nav.png'), png(NW, ND, o)); }
