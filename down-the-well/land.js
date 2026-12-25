// The lie of the two lands, shared by the baker and the game.
// home: a small farm in the rain, with an old well behind it.
// valley: a high meadow with a lake, a landslide across the old river bed, a dry pond below, and a brook that guards one of the knots.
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
  const make = (place = 'valley') => { const height = place === 'home' ? homeHeight : valleyHeight; const h = new Float32Array(W * D), e = new Uint8Array(W * D); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const [a, b] = height(i + .5, j + .5 + Z0); h[j * W + i] = a; e[j * W + i] = b; } return { h, e }; };
  return { W, H, D, Z0, hash, mix, clamp, ss, noise, fbm, near, BROOK, SPRING, ISLET, GAP, HOLE, MESA, PATH, WELL, FIELD, POOLS: { valley: [LAKE, SPRING], home: [] }, HOLES: { valley: [HOLE], home: [] }, RIVER, OUTLET, LAKE, POND, SLIDE, PLUG, oval, make };
})();
if (typeof module !== 'undefined') module.exports = LAND;
