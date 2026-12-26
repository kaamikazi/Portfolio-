/* The shape of the valley: ground height, water, what the ground is made of, and where feet can go.
   +x is down-right on the screen, +z is down-left, so "far away" is towards -x -z. The square is around 0,0 and the river runs along z. */
import { clamp, mix, ss, fbm, noise } from './tex.js';
import { feet } from './feet.js';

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
export const { decks, solid, walkY, deck, block, round, settle, free, nearFree, way } = feet(HALF, height, water);
