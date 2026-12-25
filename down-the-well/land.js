// The lie of the four lands, shared by the baker and the game.
// home: a small farm in the rain, with an old well behind it.
// valley: a high meadow with a lake, a landslide across the old river bed, a dry pond below, and a brook that guards one of the knots.
// snow: high and cold. A dry stream bed runs from one well down to another, and a dragon sleeps curled round the second.
// ice: over the mountains, where no well shines. A lake behind a wall of ice, a ravine, a gate tied shut, and something frozen in.
'use strict';
const LAND = (() => {
  const W = 960, H = 540, D = 740, Z0 = -20; // world units: width, height of the picture, depth of the land, where it starts
  const hash = (x, y, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const noise = (x, y, z = 0) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w); const l = c => mix(mix(hash(X, Y, Z + c), hash(X + 1, Y, Z + c), u), mix(hash(X, Y + 1, Z + c), hash(X + 1, Y + 1, Z + c), u), v); return w ? mix(l(0), l(1), w) : l(0); };
  const fbm = (x, y, z = 0, o = 4) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); t += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 5; } return s / t; };
  const curve = (P, n = 7) => { const o = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [P[Math.max(0, i - 1)], P[i], P[i + 1], P[Math.min(P.length - 1, i + 2)]]; for (let k = 0; k < n; k++) { const t = k / n; o.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } o.push(P.at(-1)); return o; };
  // x, z and the height of the bed
  const RIVER = curve([[300, 262, 14], [350, 282, 13], [404, 312, 12.6], [446, 356, 12.2], [506, 384, 11.6], [566, 398, 6], [626, 436, 1], [700, 476, -2]]), OUTLET = curve([[790, 520, -2], [850, 556, -2.4], [905, 600, -3.4], [985, 640, -5]]);
  const near = (x, z, P) => { let b = 1e9, y = 0; for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1], dx = q[0] - p[0], dz = q[1] - p[1], h = clamp(((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - p[0] - dx * h, z - p[1] - dz * h); if (d < b) { b = d; y = mix(p[2], q[2], h); } } return [b, y]; };
  const LAKE = { seed: 9, x: 236, z: 238, rx: 96, rz: 64, level: 20 }, POND = { x: 738, z: 494, rx: 88, rz: 58, level: 1 }, SLIDE = [530, 390], PLUG = [352, 283];
  // the brook: a spring, a narrow gap a stone can close, a ring of water round an islet, and the hole it drains into. MESA is a rock too tall to jump.
  const SPRING = { seed: 6, x: 652, z: 176, rx: 26, rz: 18, level: 25.5 }, ISLET = { x: 556, z: 200, r: 21 }, GAP = [606, 187], HOLE = [535, 203], MESA = { x: 548, z: 312, r: 13, top: 60 }, BROOK = curve([[640, 178, 21.4], [606, 187, 21.4], [577, 194, 21]]), BED = { x: 486, z: 256 };
  const oval = (x, z, o, s) => { const a = Math.atan2((z - o.z) / o.rz, (x - o.x) / o.rx); return Math.hypot((x - o.x) / o.rx, (z - o.z) / o.rz) - 1 - (noise(Math.cos(a) * 1.4 + s, Math.sin(a) * 1.4 + s) - .5) * .4; };
  const valleyHeight = (x, z) => { const k = ss(470, 660, x + (z - 380) * .35); let h = mix(28, 7, k) + (fbm(x * .011, z * .011, 1, 4) - .5) * mix(13, 12, k) + ss(90, 0, z) * 16, e = 0;
    const l = oval(x, z, LAKE, 9), p = oval(x, z, POND, 4); h = mix(Math.max(h, 25), h, ss(.3, .8, l)); h = l < .22 ? mix(17, h, ss(0, .22, l)) - ss(0, -.7, l) * 15 : h; h = mix(Math.max(h, 6), h, ss(.3, .8, p)); if (p < .25) { h = mix(-3, h, ss(0, .25, p)) - ss(0, -.6, p) * 11; if (p < .02) e = 1; }
    for (const R of [RIVER, OUTLET]) { const [d, y] = near(x + (noise(x * .05, z * .05, 3) - .5) * 9, z + (noise(z * .05, x * .05, 5) - .5) * 9, R); if (d < 60 && l > -.1 && p > -.12) { const bank = R === RIVER && x < 520 ? 24 : y + 6; h = mix(Math.max(h, bank), h, ss(26, 60, d)); h = Math.min(h, mix(y, Math.max(h, bank), ss(6, 23, d))); if (d < 8.5) e = 1; } }
    const g = Math.exp(-((x - SLIDE[0]) ** 2 / 34 ** 2 + (z - SLIDE[1]) ** 2 / 46 ** 2)); h = mix(h, Math.max(h, 25 + (noise(x * .12, z * .12) - .5) * 5), ss(.18, .62, g)); if (g > .4) e = noise(x * .1, z * .1, 8) > .52 ? 1 : 0;
    // level ground for the sleeping hand and the brook
    const flat = Math.max(ss(1.25, .75, Math.hypot((x - BED.x) / 120, (z - BED.z) / 84)), ss(1.2, .85, Math.hypot((x - 604) / 92, (z - 194) / 58))) * ss(8, 40, near(x, z, RIVER)[0]) * ss(.25, .6, l); h = mix(h, 27 + (noise(x * .06, z * .06, 4) - .5) * 1.6, flat);
    const wob = (noise(x * .09, z * .09, 2) - .5) * 3, sp = oval(x, z, SPRING, 6), [bd, by] = near(x + wob, z + wob, BROOK), rd = Math.abs(Math.hypot(x - ISLET.x, z - ISLET.z) + wob * .5 - ISLET.r), hd = Math.hypot(x - HOLE[0], z - HOLE[1]);
    if (sp < 1.6 && bd > 9) h = Math.max(h, mix(28.6, h, ss(.7, 1.6, sp)));
    if (sp < .3) { h = mix(20, h, ss(-.25, .3, sp)); if (sp < .1) e = 1; } if (bd < 12) { h = Math.min(h, mix(by, h, ss(3.5, 11, bd))); if (bd < 7) e = 1; } if (rd < 11) { h = Math.min(h, mix(20.6, h, ss(3, 10, rd))); if (rd < 6.5) e = 1; } if (hd < 7) h = Math.min(h, mix(14, 20.6, ss(1.5, 6, hd)));
    const md = Math.hypot(x - MESA.x, z - MESA.z) + (noise(x * .2, z * .2, 6) - .5) * 5; if (md < MESA.r + 7) { h = mix(MESA.top + (noise(x * .3, z * .3, 9) - .5) * 1.5, h, ss(MESA.r, MESA.r + 5, md)); if (md > MESA.r - 1.5 && md < MESA.r + 5) e = 2; }
    return [h, e]; };
  // ---- home ----
  const PATH = curve([[322, 366], [372, 392], [440, 384], [498, 344], [560, 330], [612, 300], [640, 278]]), WELL = { x: 650, z: 258 }, FIELD = [400, 446, 128, 92];
  const homeHeight = (x, z) => { let h = 22 + (fbm(x * .009, z * .009, 11, 4) - .5) * 14, e = 0; const w = Math.hypot(x - WELL.x, z - WELL.z), [d] = near(x + (noise(x * .06, z * .06, 3) - .5) * 9, z, PATH), y = Math.hypot((x - 322) / 1.3, z - 346); h = mix(h, 27, ss(70, 20, w)); h = mix(h, 22, ss(74, 34, y)); if (d < 7.5) { e = 1; h -= .6; } if (w < 21 + noise(x * .1, z * .1) * 6) e = 1; if (y < 26 + noise(x * .1, z * .1) * 14) e = 1;
    const [fx, fz, fw, fd] = FIELD, q = Math.min(x - fx, fx + fw - x, z - fz, fz + fd - z); if (q > 0) { e = 1; h += Math.sin(z * .9) * .9 * ss(0, 5, q); } return [h, e]; };
  // ---- snow ----
  // the bed falls from the first well to a low place whose bank is broken: there the water runs off into the chasm, until something fills the gap
  const TOP = { x: 296, z: 262 }, LOW = { seed: 3, x: 672, z: 402, rx: 46, rz: 31, level: 9 }, STREAM = curve([[296, 262, 39.5], [322, 246, 37], [362, 240, 34], [402, 256, 30.5], [432, 290, 27], [450, 326, 24.4], [480, 352, 26.2], [514, 382, 20], [548, 412, 14], [592, 418, 9], [640, 408, 5]]), BREAK = curve([[450, 326, 24.4], [434, 344, 24.2], [416, 366, 14], [404, 388, -8]]), LEAK = [434, 344], CHASM = [[346, 406, 0], [430, 398, 0]];
  // the dragon's spine: x, height, z, thickness, from the neck round to the tip of the tail. It leaves an opening to the west.
  const DR = { x: 672, z: 402, rx: 125, rz: 99, y: 11, k: .8 }, on = (a, k, y, r) => [DR.x + DR.rx * k * Math.cos(a * Math.PI / 180), DR.y + y * DR.k, DR.z + DR.rz * k * Math.sin(a * Math.PI / 180), r * DR.k], SPINE = curve([on(97, .84, 19, 11), on(82, .85, 30, 12.5), on(64, .90, 37, 15), on(46, .96, 36, 19), on(28, 1, 32, 26), on(8, 1.01, 31, 34), on(-16, 1.01, 32, 37), on(-46, 1, 32, 38), on(-74, 1, 31, 36), on(-100, 1, 28, 32), on(-122, 1, 22, 25), on(-139, 1.02, 15, 17), on(-149, 1.03, 11, 11.5), on(-156, 1.05, 9, 8), on(-162, 1.06, 7.5, 5), on(-167, 1.08, 6.5, 1.6)], 5);
  // boulders: x, z, size, which one
  const ROCKS = { snow: [[332, 384, 9, 3], [446, 418, 8, 5], [378, 432, 11, 7], [470, 312, 7, 9], [386, 218, 9, 11], [246, 236, 12, 13], [520, 344, 8, 15]], ice: [[300, 366, 10, 4], [424, 352, 8, 6], [250, 470, 12, 8], [352, 462, 8, 10], [668, 462, 10, 12], [782, 356, 9, 14], [752, 500, 12, 16], [592, 212, 11, 18]] };
  // where small feet cannot go
  const SOLID = { home: [], valley: [], snow: ROCKS.snow.map(r => r.slice(0, 3)), ice: ROCKS.ice.map(r => r.slice(0, 3)) };
  // where the dragon's head lies while it sleeps
  const HEAD = on(104, .85, 23, 0);
  const snowHeight = (x, z) => { let h = mix(45, 12, ss(350, 590, x + (z - 300) * .45)) + (fbm(x * .012, z * .012, 21, 4) - .5) * 15 + ss(190, 60, z) * 26 + ss(800, 940, x) * 14, e = 0; const ring = Math.hypot((x - DR.x) / DR.rx, (z - DR.z) / DR.rz), w = Math.hypot(x - TOP.x, z - TOP.z), wx = x + (noise(x * .05, z * .05, 3) - .5) * 7, wz = z + (noise(z * .05, x * .05, 5) - .5) * 7;
    h = mix(h, DR.y + 1 + (noise(x * .05, z * .05, 2) - .5) * 1.6, ss(1.75, 1.3, ring)); h = mix(h, 43.5, ss(66, 34, w)); const l = oval(x, z, LOW, LOW.seed); if (l < .45) { h = mix(3.4, h, ss(-.45, .45, l)); if (l < .06) e = 1; }
    const [c] = near(x + (noise(x * .11, z * .11, 7) - .5) * 9, z + (noise(z * .11, x * .11, 8) - .5) * 9, CHASM); if (c < 46) h = mix(Math.max(h, 30), h, ss(26, 46, c)); if (c < 21) { h = mix(-42, h, ss(9, 17, c)); if (c > 8) e = 2; }
    const [d, y] = near(wx, wz, STREAM), [b, v] = near(wx, wz, BREAK); if (d < 34 && l > 0) { h = mix(Math.max(h, y + 5.5), h, ss(14, 34, d)); h = Math.min(h, mix(y, Math.max(h, y + 5.5), ss(4, 13, d))); if (d < 6.5) e = 1; } if (b < 12) { h = Math.min(h, mix(v, h, ss(3.5, 11, b))); if (b < 6) e = c < 19 ? 2 : 1; }
    return [h, e]; };
  // ---- ice ----
  // the rill leaves the lake over a rock lip under the ice, passes a broken bank too wide for any stone, then a gate, and ends round the frozen well
  const TARN = { seed: 6, x: 286, z: 176, rx: 92, rz: 46, level: 52 }, RILL = curve([[318, 190, 49.6], [346, 199, 49.6], [380, 212, 48.8], [410, 230, 37], [446, 243, 31], [484, 251, 28.2], [522, 257, 26.6], [566, 263, 28.2], [612, 269, 26], [648, 276, 22], [690, 284, 15]]), RAVINE = curve([[40, 436, 0], [150, 430, 0], [260, 414, 0], [370, 406, 0], [480, 412, 0], [600, 420, 0], [720, 410, 0], [840, 418, 0], [930, 410, 0]]), FROST = { seed: 2, x: 708, z: 290, rx: 58, rz: 37, level: 21.4 }, BROKEN = { x: 522, half: 40 }, GATE = [626, 271];
  // what is ice there: x, z, half widths, height over the ground
  const ICE = [[374, 210, 40, 31, 25], [FROST.x, FROST.z, 31, 23, 23], [420, 520, 26, 18, 15], [566, 506, 20, 15, 12], [306, 498, 22, 17, 16], [706, 540, 26, 16, 17], [250, 300, 24, 20, 18], [452, 318, 16, 12, 10]];
  const iceHeight = (x, z) => { const n = (noise(x * .05, z * .05, 3) - .5) * 8, m = (noise(z * .05, x * .05, 5) - .5) * 8, [r] = near(x + n, z + m, RAVINE), north = ss(26, -26, z - 412); let h = mix(16, 27, north) + (fbm(x * .012, z * .012, 41, 4) - .5) * 9 + ss(150, 40, z) * 34 + ss(210, 90, x) * 14 + ss(770, 900, x) * 16, e = 0, ice = 0;
    const l = oval(x, z, TARN, TARN.seed); h = mix(Math.max(h, 60), h, ss(.28, 1.15, l)); if (l < .28) { h = mix(43, 60, ss(-.3, .28, l)); if (l < .1) e = 2; }
    const f = oval(x, z, FROST, FROST.seed); h = mix(Math.max(h, 32), h, ss(.35, 1.1, f)); if (f < .35) { h = mix(14, 32, ss(-.4, .35, f)); if (f < .1) e = 1; }
    const [d, y] = near(x + n * .7, z + m * .7, RILL), bank = y + mix(6, 15, ss(575, 600, x)); if (d < 40 && f > 0) { if (l > .3) h = mix(Math.max(h, bank), h, ss(16, 40, d)); h = Math.min(h, mix(y, Math.max(h, bank), ss(5, 14, d))); if (d < 7.5) e = x < 430 ? 2 : 1; }
    // the broken bank: a wide slope from the rill down to the ravine
    if (z > 254 && z < 400 && r > 20) { const k = ss(BROKEN.half + 16, BROKEN.half - 8, Math.abs(x + n * 1.6 - BROKEN.x) + (noise(x * .09, z * .09, 9) - .5) * 14); if (k > 0) { h = mix(h, Math.min(h, mix(25.8, 13, ss(262, 372, z))), k * ss(254, 262, z)); if (k + (noise(x * .06, z * .035, 8) - .5) * .9 > .62) e = noise(x * .16, z * .1, 6) > .72 ? 2 : 1; h -= k * Math.abs(noise(x * .07, z * .02, 12) - .5) * 5 * ss(262, 290, z); /* the way the lost water takes */ const g = Math.abs(x - mix(488, 522, ss(258, 312, z)) - Math.sin(z * .06) * 6); if (z > 254) { h -= 3.4 * ss(13, 4, g) * ss(252, 266, z); if (g < 9) e = 2; } } }
    if (r < 34) { h = mix(-42, h, ss(18, 27, r)); if (r < 27 && r > 17) e = 2; }
    ICE.forEach(([a, b, c, q, t], i) => { const o = Math.hypot((x - a) / c, (z - b) / q) + (noise(x * .13, z * .13, i) - .5) * .35; if (o < 1) ice = Math.max(ice, i ? t * (1 - o ** 3) * (.86 + noise(x * .2, z * .2, 4) * .3) : Math.max(0, 62 + noise(x * .15, z * .15, 2) * 7 - h) * ss(1, .72, o)); });
    return [h, e, ice]; };
  const make = (place = 'valley') => { const height = { home: homeHeight, valley: valleyHeight, snow: snowHeight, ice: iceHeight }[place]; const h = new Float32Array(W * D), e = new Uint8Array(W * D), ice = place === 'ice' ? new Float32Array(W * D) : null; for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const [a, b, c] = height(i + .5, j + .5 + Z0); h[j * W + i] = a; e[j * W + i] = b; if (ice) ice[j * W + i] = c; } return { h, e, ice }; };
  return { W, H, D, Z0, hash, mix, clamp, ss, noise, fbm, near, BROOK, SPRING, ISLET, GAP, HOLE, MESA, PATH, WELL, FIELD, TOP, LOW, STREAM, BREAK, LEAK, CHASM, DR, SPINE, HEAD, ROCKS, SOLID, TARN, RILL, RAVINE, FROST, BROKEN, GATE, ICE, POOLS: { valley: [LAKE, SPRING], home: [], snow: [], ice: [TARN] }, HOLES: { valley: [HOLE], home: [], ice: RAVINE.filter(p => p[0] > 60 && p[0] < 900).map(p => [p[0], p[1]]), snow: [[362, 405], [388, 402], [412, 400], [428, 398]] },
    // a well whose rim the water reaches: x, z, radius, height of the rim
    RIMS: { valley: [POND.x, POND.z, 9, 2.2], home: null, snow: [LOW.x, LOW.z, 12, LOW.level], ice: [FROST.x, FROST.z, 12, FROST.level] }, RIVER, OUTLET, LAKE, POND, SLIDE, PLUG, oval, make };
})();
if (typeof module !== 'undefined') module.exports = LAND;
