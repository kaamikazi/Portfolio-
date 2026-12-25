// The palm: a giant's stone hand lies open in an autumn forest. Rain has filled it, a tree has rooted in it,
// and the water runs out between two fingers into the stream below.
const E = require('./engine.js'); const { W, H, S, C, N, hash, rng, mix, clamp, ss, noise, fbm, norm, BAYER, B4, buffer, copy, put, Sun, solid, smin, capsule, Leaves, hex } = E;
const RAMP = [
  ['0a1a2c', '0c2836', '113a3e', '195240', '27703a', '3f9234', '6cb236', 'a5d04a'], // 0 grass
  ['0a1c2e', '0d2f3b', '14463f', '1d6340', '358237', '5ca33a', '93c246', 'd2e070'], // 1 leaf
  ['0a1828', '0c2834', '10393e', '174e40', '22683c', '3a8638', '69a83c', 'a8cc54'], // 2 pine
  ['2a1828', '4c2428', '7c3a20', 'ab5a1e', 'd58428', 'f0ac3e', 'fccf66', 'fff0a8'], // 3 gold
  ['2a1226', '541a2a', '8c2230', 'c23430', 'e8523c', 'fb7c54', 'ffae7c', 'ffd8a8'], // 4 red
  ['0a1222', '141e34', '22304a', '364862', '53687e', '7c919e', 'adbdbc', 'e4e8d8'], // 5 stone
  ['221a2a', '3a2830', '5a3a36', '7e5140', 'a26c4c', 'c48c60', 'dcb080', 'f2d6a8'], // 6 earth
  ['06202f', '083040', '0c4656', '14626c', '24868a', '4cb0a6', '94dac4', 'e8fcec'], // 7 water
  ['1c1220', '34202a', '4e2e30', '6c4038', '8a5642', 'a87250', 'c69266', 'e2b886'], // 8 bark
  ['3a3048', '6a5a70', '9c8c98', 'c4b8b8', 'e2dcd0', 'f6f2e4', 'fffdf4', 'ffffff'], // 9 white
  ['2c1a30', '5a2030', '963028', 'd05024', 'f07c2c', 'ffa63e', 'ffd068', 'fff0b0']  // 10 orange
].map(r => r.map(hex)), GRASS = 0, LEAF = 1, PINE = 2, GOLD = 3, RED = 4, STONE = 5, EARTH = 6, WATER = 7, BARK = 8, WHITE = 9, ORANGE = 10;
const sun = new Sun([-.66, .60, .34]);
const segd = (x, z, P) => { let b = 1e9, at = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, h = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * h, z - az - dz * h); if (d < b) { b = d; at = i + h; } } return [b, at]; };
const curve = (P, n = 9) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } o.push(P.at(-1)); return o; };
// the lie of the land
const PATH = curve([[-20, 392], [60, 372], [118, 392], [176, 424], [246, 436], [322, 430], [396, 402], [446, 366], [506, 344], [566, 312], [612, 282], [670, 270]]);
const STREAM = curve([[386, 226], [404, 238], [430, 246], [452, 262], [500, 282], [512, 320], [488, 356], [500, 396], [540, 430], [556, 480], [560, 560]]);
const POND = [462, 268, 40, 24];
const HX = 292, HZ = 262, K = 1.18; // the hand
const wob = (x, z) => (fbm(x * .06, z * .06, 3, 3) - .5);
const pathD = (x, z) => segd(x + wob(x, z) * 9, z + wob(z, x) * 9, PATH)[0], streamD = (x, z) => segd(x + wob(x, z) * 14, z + wob(z, x) * 14, STREAM)[0], pondD = (x, z) => { const a = Math.atan2((z - POND[1]) / POND[3], (x - POND[0]) / POND[2]); return Math.hypot((x - POND[0]) / POND[2], (z - POND[1]) / POND[3]) - 1 - (noise(Math.cos(a) * 1.3 + 9, Math.sin(a) * 1.3 + 9) - .5) * .42; };
const handR = (x, z) => Math.hypot((x - HX) / 1.0, (z - HZ + 12) / 1.15);
const GH = 700, gz0 = -120, hgt = new Float32Array(W * GH), kind = new Uint8Array(W * GH), wet = new Float32Array(W * GH);
const ground = (x, z) => (fbm(x * .011, z * .011, 1, 4) - .5) * 30 + ss(110, -60, z) * 40 + ss(150, 0, x) * 8;
for (let j = 0; j < GH; j++) for (let x = 0; x < W; x++) { const z = j + gz0, sd = streamD(x, z), pd = pondD(x, z); let h = ground(x, z); const flat = ground(462, 268) - 5; const near = Math.max(ss(34, 8, sd), ss(1.0, .05, pd)); h = mix(h, Math.min(h, flat + 5), near * .9); const water = sd < 6.5 || pd < 0; const q = pathD(x, z); if (q < 9) h -= ss(9, 3, q) * 1.6; const k = j * W + x; if (water) { h = Math.min(h, flat); wet[k] = Math.max(ss(0, 5, 6.5 - sd), ss(0, .55, -pd)); kind[k] = WATER; } else kind[k] = q < 5.4 + (hash(x, z, 7) - .5) * 2 ? EARTH : GRASS; hgt[k] = h; }
const hAt = (x, z) => hgt[clamp(Math.round(z) - gz0, 0, GH - 1) * W + clamp(Math.round(x), 0, W - 1)];

const base = buffer(), leaves = new Leaves(), R = rng(11), shade = new Float32Array(W * GH);
const G0 = hAt(HX, HZ + 40) - 6;
// ---- the hand, in its own space: the wrist towards the viewer, fingers away from the viewer and curling up ----
const FING = [ // root x, root z, length, thick, spread, curl
  [-41, -48, 1.02, 14.5, -.20, .62], [-13, -57, 1.18, 15.5, -.05, .50], [15, -55, 1.08, 14.8, .09, .56], [40, -44, .86, 12.6, .26, .74]].map(([x, z, l, r, sp, cu], i) => { const P = [[x, 21, z]]; let a = .16, p = P[0]; for (const [q, k] of [[36, 0], [27, 1], [20, 1]]) { a += k * cu + .1; const d = [Math.sin(sp) * Math.cos(a), Math.sin(a), -Math.cos(sp) * Math.cos(a)], L = q * l; p = p.map((v, j) => v + d[j] * L); P.push(p); } return { P, r, cut: i === 2 ? 1 : 0 }; });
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
const stone = (lvl, k = 0) => (x, y, z, n) => moss(x, y, z, n, lvl) ? [GRASS, (fbm(x * .3, z * .3, 0, 2) - .5) * 2 + .5] : [STONE, k + (fbm(x * .09, y * .16, z * .09, 4) - .5) * 2.6 + (hash(x, y, z) - .5) * .5];
solid(base, sun, { f: hand, c: [HX, G0 + 30, HZ - 6], r: 165, paint: stone(.56, .15) });
// the pool in the palm
const POOLY = G0 + 23.5 * K, inPool = (x, z) => { const a = (x - HX) / K, b = (z - HZ) / K; return Math.hypot(a / 1.18 - 3, (23.5 - 44) * 1.12, (b + 7) / 1.02) < 31.5; };
for (let z = HZ - 60; z < HZ + 60; z += .6) for (let x = HX - 70; x < HX + 80; x++) if (inPool(x, z)) { const a = (x - HX) / K, b = (z - HZ) / K, e = 1 - Math.hypot(a / 1.18 - 3, (b + 7) / 1.02) / 24; put(base, x, POOLY, z, 0, 1, 0, WATER, clamp(e, 0, 1)); base.glow; }
// ---- loose rocks ----
const rock = (x, z, r, seed, sq = .7, lvl = .55) => { const y = hAt(x, z) + r * sq * .35, q = seed * 13.7, A = rng(seed), pl = Array.from({ length: 7 }, () => { const a = A() * 6.28, b = A() * 1.7 - .5; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), .62 + A() * .34]; }); solid(base, sun, { c: [x, y, z], r: r * 1.35, paint: stone(lvl, A() * .8 - .3), f: (X, Y, Z) => { const a = (X - x) / r, b = (Y - y) / (r * sq), c = (Z - z) / r; let d = Math.hypot(a, b, c) - 1; for (const p of pl) d = Math.max(d, a * p[0] + b * p[1] + c * p[2] - p[3]); return (d + (fbm(X * .14 + q, Y * .14, Z * .14, 3) - .5) * .28) * r * sq * .8; } }); };
const ROCKS = [];
for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + R() * .2, x = POND[0] + Math.cos(a) * (POND[2] + 5 + R() * 4), z = POND[1] + Math.sin(a) * (POND[3] + 5 + R() * 3); if (streamD(x, z) > 9) ROCKS.push([x, z, 3 + R() * 4]); }
for (const [x, z, r] of [[206, 338, 13], [224, 352, 9], [192, 350, 7], [372, 356, 6], [430, 356, 5], [408, 176, 12], [424, 188, 7], [170, 226, 10], [156, 238, 6], [548, 226, 17], [570, 240, 11], [532, 238, 7], [90, 300, 8], [612, 340, 9], [600, 352, 5], [440, 420, 7], [120, 428, 6], [330, 442, 5], [262, 436, 4]]) ROCKS.push([x, z, r]);
for (let i = 0; i < 60; i++) { const x = R() * W, z = 100 + R() * 380, s = streamD(x, z); if (s > 6 && s < 15) ROCKS.push([x, z, 2 + R() * 2.6]); }
ROCKS.forEach(([x, z, r], i) => rock(x, z, r, i + 5, .62 + hash(i, 1, 2) * .3));
// the fingertip that broke off, lying in the grass
{ const yy = hAt(404, 346) + 9; solid(base, sun, { c: [404, yy, 346], r: 34, paint: stone(.5, .1), f: (X, Y, Z) => { let d = capsule(X, Y, Z, [390, yy, 352], [420, yy - 2, 338], 14, 11.5); d = Math.max(d, -(X - 389) * .9 + (Z - 352) * .42 - 3 - noise(Y * .4, Z * .4) * 4); return d + (fbm(X * .1, Y * .1, Z * .1, 4) - .5) * 3 + ss(.03, 0, cracks(X, Y, Z)) * 1.6; } }); }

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
broad(132, 268, 66, RED); broad(560, 200, 60, GOLD); pine(498, 196, 92, GOLD); pine(516, 206, 74, GOLD); broad(608, 392, 70, RED);
for (let i = 0; i < 260; i++) { const x = R() * W, z = R() * 520 - 20; if (free(x, z) > -4 && R() < .5) bush(x, z, 3 + R() * 4.5, R() < .16 ? GOLD : R() < .1 ? RED : LEAF); }
for (const [x, z] of [[-44, 12], [-30, 44], [34, 34], [48, 4], [-6, 52], [14, -44], [-92, -38], [-20, 78], [20, 88]]) { const X = HX + x * K, Z = HZ + z * K; let y = G0 + 110; while (y > G0 - 10 && hand(X, y, Z) > .5) y -= .5; if (y > G0) bush(X, Z, 4 + R() * 4, R() < .3 ? GOLD : LEAF, y - 1); }
// vines hanging from the fingers
for (const g of FING) for (let v = 0; v < 3; v++) { const a = g.P[1 + (v % 2)], x0 = HX + (a[0] + (R() - .5) * 16) * K, z0 = HZ + (a[2] + 4) * K; let y = G0 + a[1] * K; for (let L = 10 + R() * 22, k = 0; k < L; k += .8) { let Z = z0 + 40; while (Z > z0 - 40 && hand(x0 + Math.sin(k * .3 + v) * 1.6, y - k, Z) > .6) Z -= .5; if (Z > z0 - 38) for (let j = 0; j < 2; j++) leaf(x0 + Math.sin(k * .3 + v) * 1.6 + (R() - .5) * 3, y - k, Z + .8, -.2, .5, .8, LEAF, (R() - .5) * 2, 1, .2, R() * 6); } }
// grass blades, flowers and fallen leaves
for (let i = 0; i < 26000; i++) { const x = R() * W, z = R() * 600 - 40, k = clamp(Math.round(z) - gz0, 0, GH - 1) * W + (x | 0); if (kind[k] !== GRASS) continue; const y = hgt[k], n = fbm(x * .03, z * .03, 6, 3); if (n > .47) { const h = 1 + R() * 2.4; leaf(x, y + h, z, -.2, .95, .2, GRASS, 1.1 + (R() - .5) * 1.8, 1, .35, R() * 6); if (h > 2) leaf(x, y + h - 1.4, z, 0, .9, .3, GRASS, -.2, 1, .1, 0); } else if (R() < .05) leaf(x, y + 2, z, 0, 1, 0, R() < .6 ? WHITE : ORANGE, .5, 1, .3, R() * 6); }
for (const [x, z, r] of TREES) { const a = x | 0, near = leaves.a; for (let i = 0; i < r * 2.4; i++) { const t = R() * 6.28, q = Math.pow(R(), .6) * r * 1.7, X = x + Math.cos(t) * q, Z = z + Math.sin(t) * q; for (let j = -1; j < 2; j++); if (X < 0 || X >= W) continue; const k = clamp(Math.round(Z) - gz0, 0, GH - 1) * W + (X | 0), c = fbm(x * .013 + 3, z * .013 + 70, 9, 2); if (c > .55 || R() < .1) if (kind[k] !== WATER) leaf(X, hgt[k] + .8, Z, 0, 1, 0, R() < .7 ? GOLD : RED, (R() - .5) * 2, 1, 0, 0); } }
// soft dark under the trees, the hand and the rocks
for (const [x, z, r] of [...TREES, ...ROCKS.map(r => [r[0], r[1], r[2] * 1.4])]) { const q = r * 1.5 + 3; for (let j = Math.floor(z - q); j < z + q; j++) for (let i = Math.max(0, Math.floor(x - q)); i < Math.min(W, x + q); i++) { const k = (j - gz0) * W + i; if (k < 0 || k >= shade.length) continue; const d = Math.hypot(i - x, j - z) / q; if (d < 1) shade[k] = Math.min(1.6, shade[k] + (1 - d) * .9); } }
leaves.bake();

// ---- the ground, as the camera sees it ----
for (let q = 0; q < H; q++) for (let p = 0; p < W; p++) { const k = q * W + p; let d = (q * S - gz0) , y, z, hit = 0; d = (q + .5) * C / S * 1 + 0; // depth where the ray meets y = 0, then search around it
  let dd = ((q + .5) * C + 70) / S; for (; dd > -400; dd -= .8) { y = dd * S - (q + .5) * C; z = (q + .5) * S + dd * C; if (z < gz0) break; if (y <= hgt[clamp(Math.floor(z) - gz0, 0, GH - 1) * W + p]) { hit = 1; break; } } if (!hit || dd < base.d[k]) continue; const g = clamp(Math.floor(z) - gz0, 1, GH - 2) * W + p, m = kind[g], l = hgt[g - (p > 0 ? 1 : 0)], r = hgt[g + (p < W - 1 ? 1 : 0)], u = hgt[g - W], b = hgt[g + W], n = m === WATER ? [0, 1, 0] : norm([(l - r) * .6, 1, (u - b) * .6]); base.d[k] = dd; base.n.set(n, k * 3); base.m[k] = m;
  base.o[k] = m === WATER ? wet[g] : m === EARTH ? (fbm(p * .16, z * .16, 1, 3) - .5) * 2.4 + (hash(p, z, 3) < .05 ? 1.6 : 0) - shade[g] * .6 : (fbm(p * .035, z * .035, 4, 3) - .5) * 3 + (noise(p * .55, z * .5, 2) - .5) * 1.1 - shade[g]; }
for (let j = 0; j < GH; j++) for (let x = 0; x < W; x++) if (kind[j * W + x] !== WATER) sun.put(sun.base, x + .5, hgt[j * W + x] - 1.5, j + gz0, 2);

// ---- things that move ----
const SPR = {
  deer: ['.a...a....', '..a.a.....', '..aaa.....', '.waab.....', '...bbbbbb.', '...bbbbbbw', '...bcccbb.', '...b.c.b..', '...b.c.b..', '...c.c.c..'],
  graze: ['..........', '..........', '...bbbbbb.', '..bbbbbbbw', '.bbbcccbb.', 'abb.b.c.b.', 'aa..b.c.b.', 'a...c.c.c.'],
  fawn: ['.a.a...', '.aa....', 'waab...', '..bbbb.', '..bwbbw', '..c..c.', '..c..c.'],
  man: ['...yy....', '..yyyy...', '..tnn....', '..tnn....', '.oooog...', '.ooooog..', '.ooooog..', '..ooog...', '..ooo....', '..k.k....', '..k.k....'],
  goat: ['.w.........', 'ww...gg....', '.wwggggww..', '..wwwwwwww.', '..wwwwwww..', '..wsssswws.', '..w.s..w.s.', '..k.k..k.k.'] };
const KEY = { a: [BARK, 1.2], b: [ORANGE, -.2], c: [BARK, .8], w: [WHITE, 0], y: [GOLD, 1.6], t: [BARK, -1], n: [EARTH, 2], o: [RED, -.4], g: [BARK, .3], k: [BARK, -1.6], s: [WHITE, -1.6] };
const sprite = (G, name, x, z, y = hAt(x, z), flip = 0, step = 0) => { const s = SPR[name], h = s.length; s.forEach((row, j) => { [...row].forEach((c, i) => { if (c === '.') return; const [m, o] = KEY[c], X = x + (flip ? row.length - 1 - i : i) - row.length / 2, leg = j >= h - 2, up = (h - 1 - j) / C + (leg && step && (i + step) % 2 ? .9 : 0); put(G, X, y + up, z, -.3, .55, .75, m, o); for (let q = 0; q < 1.7; q += .8) sun.put(sun.map, X, y + (h - 1 - j) * 1.05 + q, z, 1); }); }); };
const alongPath = u => { const n = PATH.length - 1, i = Math.min(n - 1, Math.floor(u * n)), f = u * n - i; return [mix(PATH[i][0], PATH[i + 1][0], f), mix(PATH[i][1], PATH[i + 1][1], f)]; };
const TAU = Math.PI * 2, bird = (t, i) => { const a = (t + i * .031) % 1, k = (a * 1 + .02) % 1; return [mix(-90, W + 90, k) - i * 13 + Math.sin(i * 9) * 8, 118 + Math.sin(k * 5 + i) * 6 + i % 3 * 5, 330 - k * 150 + (i % 2 ? i * 9 : -i * 9)]; };
const drift = Array.from({ length: 110 }, () => ({ x: R() * W, z: R() * 480, h: 20 + R() * 50, p: R(), s: 1 + Math.floor(R() * 2), m: R() < .7 ? GOLD : RED, w: R() * 6 }));
const cloudP = 256, cloud = new Float32Array(cloudP * cloudP); { const pn = (x, y, f) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), h = (a, b) => hash((X + a) % f, (Y + b) % f, f); return mix(mix(h(0, 0), h(1, 0), U), mix(h(0, 1), h(1, 1), U), V); }; for (let y = 0; y < cloudP; y++) for (let x = 0; x < cloudP; x++) { let s = 0, a = .55, tt = 0; for (const f of [3, 6, 12, 24]) { s += a * pn(x / cloudP * f, y / cloudP * f, f); tt += a; a *= .5; } cloud[y * cloudP + x] = ss(.44, .60, s / tt); } }

const frame = t => { // t from 0 to 1, and 1 meets 0
  const G = frame.G ??= buffer(); copy(G, base); sun.map.set(sun.base); leaves.draw(G, sun, t);
  // the traveller and the goat cross once a loop; the deer graze and look up
  const walk = (u, nm, f) => { const [x, z] = alongPath(u); const onB = Math.hypot(x - BR[0], z - BR[1]) < 18; if (x > -8 && x < W + 8) sprite(G, nm, x, z, onB ? brY + 3 : hAt(x, z), f, 1 + Math.floor(t * 240) % 2); }; const u = .02 + t * .96; walk(u, 'man', 0); walk(Math.max(0, u - .035), 'goat', 1);
  const up = Math.sin(t * TAU) > .2; sprite(G, up ? 'deer' : 'graze', 462, 206, undefined, 0); sprite(G, Math.sin(t * TAU + 2.4) > .3 ? 'deer' : 'graze', 486, 196, undefined, 1); sprite(G, 'fawn', 474, 214, undefined, 1); sprite(G, Math.sin(t * TAU + 4) > .5 ? 'deer' : 'graze', 212, 384, undefined, 1);
  // carp in both pools
  const carp = (cx, cz, rx, rz, y, sp, ph, m, o) => { const a = t * TAU * sp + ph, dir = Math.sign(sp); for (let i = 0; i < 8; i++) { const b = a - dir * i * 1.15 / rx, x = cx + Math.cos(b) * rx + Math.sin(a * 3 - i * .7) * i * .13, z = cz + Math.sin(b) * rz, w = i < 1 ? 2 : i < 5 ? 3 : i === 7 ? 3 : 1; put(G, x, y + .6, z, 0, 1, 0, i % 3 === 1 && m === WHITE ? ORANGE : m, o, w, i < 5 ? 2 : 1); } }; carp(HX + 6, HZ - 2, 20, 13, POOLY, 2, 0, WHITE, -.4); carp(HX + 10, HZ + 2, 13, 9, POOLY, -3, 2, ORANGE, .4); const py = hAt(462, 268); carp(462, 268, 24, 12, py, -2, 1, ORANGE, .2); carp(456, 270, 15, 8, py, 3, 4, WHITE, -.4);
  // the water that leaves the palm
  const fy = hAt(388, 226), y1 = POOLY - 2; for (let i = 0; i < 900; i++) { const k = (hash(i, 9, 1) + t * 26) % 1, lane = (hash(i, 3, 3) - .5) * 8, e = Math.min(1, k / .3), g = Math.max(0, (k - .3) / .7), x = HX + (42 + e * 22) * K + g * 12 + (hash(i, 5, 5) - .5) * 1.6, y = mix(mix(y1, y1 - 5, e), fy, Math.min(1, g * g * .85 + g * .15)), z = HZ - 33 * K + lane * (1 + g * .3); put(G, x, y, z, 0, .6, .7, WATER, 38.6 + hash(i, 1, 1) * 2.6 + g, 1, 2); }
  for (let i = 0; i < 60; i++) { const k = (hash(i, 2, 8) + t * 40) % 1, a = hash(i, 4, 4) * 6.28; put(G, 388 + Math.cos(a) * k * 9, fy + 1 + Math.sin(k * 3.14) * 5, 226 + Math.sin(a) * k * 7, 0, 1, 0, WATER, 41, 1, 1); }
  for (const l of drift) { const k = (t * l.s + l.p) % 1, x = (l.x + k * 120 + Math.sin(k * 20 + l.w) * 5) % W, y = hAt(x, l.z) + l.h * (1 - k), z = l.z + Math.sin(k * 14 + l.w) * 5; put(G, x, y, z, Math.sin(k * 60 + l.w) * .6, .8, .4, l.m, .8, Math.sin(k * 50 + l.w) > 0 ? 2 : 1, 1); sun.put(sun.map, x, y, z, 1); }
  const birds = []; for (let i = 0; i < 7; i++) { const [x, y, z] = bird(t, i), f = Math.round(Math.sin(t * TAU * 90 + i * 2) * 2); for (let q = -4; q <= 4; q++) { const yy = y + Math.abs(q) * f * .5; birds.push([x - Math.abs(q) * .5, yy, z + q * 1.25, q]); for (let e = 0; e < 3; e++) sun.put(sun.map, x - Math.abs(q) * .5 + e - 1, yy, z + q * 1.25, 2); } }
  const out = new Uint8Array(N * 3), { L } = sun, T = Math.round(t * cloudP);
  for (let q = 0; q < H; q++) for (let p = 0; p < W; p++) { const k = q * W + p, d = G.d[k], Y = q + .5, y = d * S - Y * C, z = Y * S + d * C, x = p + .5; let m = G.m[k], o = G.o[k], nx = G.n[k * 3], ny = G.n[k * 3 + 1], nz = G.n[k * 3 + 2];
    const cl = 1 - .72 * cloud[((z * .42 + 40 | 0) & 255) * cloudP + ((x * .42 - T + 512 | 0) & 255)], ndl = nx * L[0] + ny * L[1] + nz * L[2], soft = m === LEAF || m === PINE || m === GOLD || m === RED || m === GRASS, lam = soft ? Math.max(0, ndl * .72 + .28) : Math.max(0, ndl), sh = lam > 0 ? sun.lit(x, y, z, soft ? 3 : 2) : 0, dit = BAYER[(q & 7) * 8 + (p & 7)];
    let v;
    if (m === WATER) { if (o >= 30) v = 4.2 + (o - 40) + sh; else { const w = Math.sin(z * .9 + Math.sin(x * .11 + t * TAU * 6) * 2 + t * TAU * 22) + Math.sin(x * .33 - z * .5 - t * TAU * 15 + noise(x * .08, z * .1) * 6), hi = w > 1.62 ? 2.2 : w < -1.6 ? -.5 : 0; v = 3.4 - o * 2.6 + sh * cl * 1.1 + hi * (.35 + sh * .65) + (o < .12 ? 1.2 : 0); } }
    else { const amb = (.10 + .13 * ny + .05 * nx) * (m === STONE ? 1.25 : 1), k1 = m === STONE ? .78 : m === GRASS ? .70 : m === GOLD || m === RED ? .80 : .74; v = (amb + k1 * lam * sh * cl) * 7 + o * (.45 + .55 * sh * cl); }
    const r = RAMP[m], i = clamp(Math.round(v + dit * .95), 0, 7), c = r[i]; out[k * 3] = c[0]; out[k * 3 + 1] = c[1]; out[k * 3 + 2] = c[2]; }
  for (const [x, y, z, w] of birds) { const sx = Math.round(x), sy = Math.round(z * S - y * C); if (sx < 1 || sy < 0 || sx >= W - 1 || sy >= H) continue; for (const e of Math.abs(w) < 2 ? [-1, 0, 1] : [0]) { const k = sy * W + sx + e, c = RAMP[WHITE][Math.abs(w) < 1 ? 5 : 4]; out[k * 3] = c[0]; out[k * 3 + 1] = c[1]; out[k * 3 + 2] = c[2]; } }
  return out; };
module.exports = { frame, W, H, leaves };
