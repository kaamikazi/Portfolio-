/* The wood between the well and the market: one long way from left to right, with a brook, a gorge and a ridge to cross.
   Everything is laid out in s (to the right on the screen) and t (towards the viewer), then turned into x and z. */
import { clamp, mix, ss, fbm, noise } from '../village/tex.js';
import { feet } from '../village/feet.js';

const Q = Math.SQRT1_2; export const R = 66, HALF = 47;
export const X = (s, t) => (s + t) * Q, Z = (s, t) => (t - s) * Q, ST = (x, z) => [(x - z) * Q, (x + z) * Q], P = ([s, t]) => [X(s, t), Z(s, t)];
export const CROSS = -6, ELBOW = [-8, CROSS], BROOK = -26, EDGE = 47;
export const gorgeS = t => 3 + Math.sin(t * .13 + .8) * 1.1, brookS = t => BROOK + Math.sin(t * .22) * 1.1;
const cliffT = s => -14.5 + (fbm(s * .1, 2.2, 2, 61) - .5) * 6;
// how high the water stands: the gorge falls from the high ground at the back, the brook only slips over a lip
export const gorgeY = t => t < -16.4 ? 3.3 : t < -14.8 ? mix(3.3, -6.6, ss(-16.4, -14.9, t)) : -6.6, brookY = t => t < -15 ? 4 : t < -13.6 ? mix(4, -.75, ss(-15, -13.7, t)) : -.75;
const near = t => ss(4, 2, Math.abs(t - CROSS));
export const height = (x, z) => { const [s, t] = ST(x, z), back = cliffT(s); let h = (fbm(x * .07, z * .07, 3, 3) - .5) * 1.7 * ss(2, 7, Math.min(Math.abs(road(x, z)), 9)) + (noise(x * .5, z * .5, 9) - .5) * .12;
  h += ss(back + 1.2, back - 1.2, t) * 5 + ss(-22, -36, t) * 5 * fbm(x * .08, z * .08, 2, 13) + ss(-58, -66, s) * 5;     // the high wood behind
  h += ss(18, 34, s + (fbm(t * .1, 4, 2, 65) - .5) * 4) * 4.6;                                                          // up to the ridge
  h -= ss(12, 17, t + (fbm(s * .1, 8, 2, 67) - .5) * 5) * 3.4 + ss(24, 40, t) * 4;                                       // falling away in front
  const g = Math.abs(s - gorgeS(t)), wide = 5.4 + (fbm(t * .3, s > 3 ? 1 : 5, 2, 69) - .5) * 1.4 * (1 - near(t)); h = mix(Math.min(h, gorgeY(t) - 1.5), h, ss(wide - .9, wide + .9, g));
  const b = Math.abs(s - brookS(t)); h = mix(Math.min(h, brookY(t) - .9), h, ss(1.1, 2.5, b));
  const e = EDGE + (fbm(t * .16, 3, 2, 71) - .5) * 3 * ss(4, 9, Math.abs(t - 1)); h -= ss(e - .4, e + 1.6, s) * 34; return h; };
export const water = (x, z) => { const [s, t] = ST(x, z); if (Math.abs(s - gorgeS(t)) < 7.4 && t > -46) return gorgeY(t); if (Math.abs(s - brookS(t)) < 3) return brookY(t); return null; };

export const LINE = [[-52, 0], [-45, 2.6], [-37, -2.6], [-30, -1.4], [-22, 0], [-15, 2.4], [-11, -2.4], [-8.5, CROSS], [15.5, CROSS], [21, -3.4], [28, -1.6], [35, 3], [42, 1.4], [44.5, 5.4], [43, 12], [41, 17]];
const seg = (s, t, [as, at], [bs, bt]) => { const ds = bs - as, dt = bt - at, k = clamp(((s - as) * ds + (t - at) * dt) / (ds * ds + dt * dt)); return Math.hypot(as + ds * k - s, at + dt * k - t); };
export const road = (x, z) => { const [s, t] = ST(x, z); let d = 40; for (let i = 0; i < LINE.length - 1; i++) d = Math.min(d, seg(s, t, LINE[i], LINE[i + 1]) - 1.15); return Math.min(d, Math.hypot(s + 51, t) - 3.6, Math.hypot(s + 14.5, t - 3) - 2.6); };
// earth, old flagstones that are mostly gone, nothing, wet sand
export const ground = (x, z) => { const [s, t] = ST(x, z), d = road(x, z), n = (fbm(x * .5, z * .5, 2, 31) - .5) * 1.5, w = water(x, z), old = ss(.52, .66, fbm(x * .16, z * .16, 2, 35)) * ss(.6, -.8, d + n) + ss(3.9, 2.6, Math.hypot(s + 51, t) + n); return [ss(1, -.5, d + n), clamp(old), 0, w !== null ? ss(.7, .1, height(x, z) - w) : 0]; };
export const { decks, solid, walkY, deck, block, round, settle, free, nearFree, way } = feet(HALF, height, water);
