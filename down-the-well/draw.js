// Draws the game. Every pixel first gets a depth, a direction and a material: from the baked forest, the ground as it is dug now,
// the water as it runs now, carried things, or live shapes. Then one pass lights them all.
// One world unit is two art pixels. x goes right, y up, z towards the viewer.
'use strict';
const I = WORLD.info, { S, C } = I, MAXW = 1284, MAXH = 724, MAXP = 26, MAXC = 76, MAXG = 28, PW = LAND.W * 2, PH = LAND.H * 2;
const M = { GRASS: 0, LEAF: 1, PINE: 2, GOLD: 3, RED: 4, STONE: 5, EARTH: 6, WATER: 7, BARK: 8, WHITE: 9, ORANGE: 10, CLOAK: 11, SKIN: 12, GLOW: 13, FUR: 14, HIDDEN: 15 };
const RAMPS = ['0a1a2c0c2836113a3e19524027703a3f92346cb236a5d04a', '0a1c2e0d2f3b14463f1d63403582375ca33a93c246d2e070', '0a18280c283410393e174e4022683c3a863869a83ca8cc54',
  '2a18284c24287c3a20ab5a1ed58428f0ac3efccf66fff0a8', '2a1226541a2a8c2230c23430e8523cfb7c54ffae7cffd8a8', '0a1222141e3422304a36486253687e7c919eadbdbce4e8d8',
  '221a2a3a28305a3a367e5140a26c4cc48c60dcb080f2d6a8', '06202f0830400c465614626c24868a4cb0a694dac4e8fcec', '1c122034202a4e2e306c40388a5642a87250c69266e2b886',
  '3a30486a5a709c8c98c4b8b8e2dcd0f6f2e4fffdf4ffffff', '2c1a305a2030963028d05024f07c2cffa63effd068fff0b0', '3b3350635468917a7ec2a894e6d0a8f7e8c0fff6daffffff',
  '3a20305c3038864840b06a50d08c66e8ac80f8cca0ffe6c4', '7a2c1cb04a18e07018ff9828ffbe48ffdc78fff2b4ffffe8', '0a2444103a6218588028809c48aab884d0d0c0ece6f2fffc', '6a7a8a6a7a8a8a94988a9498b8b8aab8b8aad8d0b8d8d0b8'];

// the farm lies under rain: the same colours with most of the warmth washed out, but for lamps, cloth and skin
const RAIN = RAMPS.map((r, j) => { let o = ''; const k = { 10: 0, 13: 0, 3: .34, 4: .18, 11: .25, 12: .25, 14: .4 }[j] ?? .66, q = j === 10 || j === 13 ? 1 : .82; for (let i = 0; i < 8; i++) { const c = [0, 2, 4].map(n => parseInt(r.substr(i * 6 + n, 2), 16)), l = c[0] * .3 + c[1] * .59 + c[2] * .11; o += c.map((v, n) => Math.min(255, Math.round((v + (l * [.74, .92, 1.12][n] + [6, 8, 14][n] - v) * k) * q)).toString(16).padStart(2, '0')).join(''); } return o; });

// up in the snow: cold blue hollows and white tops; the ORANGE row becomes the dragon's hide
const SNOW = Object.assign([...RAMPS], { 0: '101c3c1c2f5c30497f4c6ca47496c4a4bfddd3e2effbfdfa', 1: '0a1a2e0f2a3c173d4b22545c33706e558f889fc4c4f0f8f6', 2: '0a1a2e0f2a3c173d4b22545c33706e558f889fc4c4f0f8f6', 3: '2a1a304c2a3c7c4440ab6a3cd49448f0bc68fcdc94fff4cc', 5: '0c143018224a2835623e4e7e5c6e9c8494b8b0bed4e6eef4', 6: '1a18342a26483e38564e567874698e968aa8bcb0c2e2dae0', 7: '06203a0834500c4c68146a84268ca050b2bc98d8dae0f8f6', 8: '141a30261f3640303f5c42487e5c54a48068caaa88eed8ba', 10: '1c10303a184864245a943a62c05a66e08870f4bc8cfff0c4', 14: '0a2444103a6218588028809c48aab884d0d0c0ece6f2fffc' }); // row 14 is ice

const COMMON = `#version 300 es
precision highp float; precision highp int;
const float S = ${S}, C = ${C}, DMIN = ${I.DMIN.toFixed(1)}, DSTEP = ${I.DSTEP};
const vec3 L = vec3(${I.L.map(v => v.toFixed(5))});
float hash(ivec3 p) { uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(p.z) * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) >> 8) / 16777216.; }
float noise(vec3 p) { vec3 f = floor(p), u = p - f; ivec3 i = ivec3(f); u = u * u * (3. - 2. * u);
  return mix(mix(mix(hash(i), hash(i + ivec3(1,0,0)), u.x), mix(hash(i + ivec3(0,1,0)), hash(i + ivec3(1,1,0)), u.x), u.y), mix(mix(hash(i + ivec3(0,0,1)), hash(i + ivec3(1,0,1)), u.x), mix(hash(i + ivec3(0,1,1)), hash(i + ivec3(1,1,1)), u.x), u.y), u.z); }
float fbm(vec3 p) { return (noise(p) * 8. + noise(p * 2.03 + 17.) * 4. + noise(p * 4.1 + 5.) * 2.) / 14.; }
float thin(vec3 p) { float a = noise(p); vec3 g = vec3(noise(p + vec3(.08, 0, 0)), noise(p + vec3(0, .08, 0)), noise(p + vec3(0, 0, .08))) - a; return abs(a - .5) / (length(g) / .08 + .12); } // distance to the crack, so it stays a line
vec2 fold(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.y < 0. ? (1. - abs(n.zx)) * vec2(n.x < 0. ? -1. : 1., n.z < 0. ? -1. : 1.) : n.xz; }
vec3 unfold(vec2 e) { vec3 n = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (n.y < 0.) n.xz = (1. - abs(n.zx)) * vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.); return normalize(n); }
`;
const OUT = `layout(location=0) out vec4 g0; layout(location=1) out vec4 g1;
void emit(float d, vec3 n, float m, float lit, float o, float glow) { float v = clamp(floor((d - DMIN) / DSTEP + .5), 0., 65535.); g0 = vec4(fold(n) * .5 + .5, (o + 6.) / 12., glow); g1 = vec4(floor(v / 256.) / 255., mod(v, 256.) / 255., (m * 8. + floor(lit * 4. + .5)) / 255., 1.); gl_FragDepth = 1. - v / 65535.; }
`;
const QUAD = `#version 300 es
in vec2 q; uniform vec4 box; void main() { gl_Position = vec4(mix(box.xy, box.zw, q) * 2. - 1., 0., 1.); }`;

// forest, ground and water
const WORLD_FS = COMMON + OUT + `uniform highp sampler2D A, B, GA, GB, WT; uniform ivec2 cam; uniform float time; uniform vec2 wind;
const ivec2 TOP = ivec2(${PW - 1}, ${PH - 1});
float dep(vec3 c) { return (floor(c.r * 255. + .5) * 256. + floor(c.g * 255. + .5)) * DSTEP + DMIN; }
vec4 water(vec2 q) { q = (q - vec2(0., ${LAND.Z0}.)) * .5 - .5; ivec2 i = ivec2(floor(q)); vec2 f = q - floor(q); vec4 s = vec4(0); float t = 0.; for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); vec4 v = texelFetch(WT, clamp(i + o, ivec2(0), ivec2(${LAND.W / 2 - 1}, ${LAND.D / 2 - 1})), 0); float w = (o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y); if (v.x > -900.) { s += v * w; t += w; } } return t > .02 ? s / t : vec4(-999.); }
void main() { ivec2 p = clamp(ivec2(gl_FragCoord.xy) + cam, ivec2(0), TOP), s = p; vec2 w = vec2(p);
  float a = sin(time * 1.5 - w.x * .011 + w.y * .017) * .6 + sin(time * 3.7 + w.x * .06 + w.y * .041) * .45, b = sin(time * 6. + w.x * .19 - w.y * .13); vec2 off = vec2(a * 1.4 + b * .4, b * .4) * wind.x;
  int m = int(texelFetch(A, p, 0).b * 255. + .5) >> 3; ivec2 t = clamp(p + ivec2(floor(off * (m == 0 ? .6 : 1.) + .5)), ivec2(0), TOP); int mt = int(texelFetch(A, t, 0).b * 255. + .5) >> 3; if (m <= 4 && mt <= 4 && (m == 0) == (mt == 0)) s = t;
  vec4 ga = texelFetch(GA, p, 0), gb = texelFetch(GB, p, 0); vec3 c = texelFetch(A, s, 0).rgb, e = texelFetch(B, s, 0).rgb; float gd = dep(ga.rgb), gk = floor(ga.b * 255. + .5), lit = mod(gk, 8.) / 4., gm = floor(gk / 8.), od = gd, o = gb.b * 12. - 6.; bool dug = ga.a > .5; vec3 n = unfold(gb.rg * 2. - 1.);
  if (m == 31 && !dug) { lit = floor(c.g * 255. + .5) / 4.; if (gm < .5) o = e.b * 12. - 6.; } else if (m != 31 && !dug) lit = 1.;
  if (m != 31 && !(m == 0 && dug)) { float d = dep(c); if (d > gd - 1.) { od = d; float k = floor(c.b * 255. + .5); gm = floor(k / 8.); lit = mod(k, 8.) / 4.; n = unfold(e.rg * 2. - 1.); o = e.b * 12. - 6.; } }
  float Y = (w.y + .5) * .5, X = (w.x + .5) * .5, wd = gd; vec4 q = vec4(-999.); bool wet = false; for (int i = 0; i < 4; i++) { vec4 r = water(vec2(X, Y * S + wd * C)); if (r.x < -900.) break; q = r; wet = true; wd = (r.x + Y * C) / S; }
  if (wet && wd > gd + .08 && wd > od - .4) { float deep = q.x - (gd * S - Y * C); g0 = vec4(clamp(q.zw / 160. + .5, 0., 1.), (clamp(deep / 13., 0., 1.) + 6.) / 12., 0.); float v = clamp(floor((wd - DMIN) / DSTEP + .5), 0., 65535.); if (m != 31 || dug) lit = max(lit, .75); g1 = vec4(floor(v / 256.) / 255., mod(v, 256.) / 255., (56. + floor(lit * 4. + .5)) / 255., 1.); gl_FragDepth = 1. - v / 65535.; return; }
  emit(od, n, gm, lit, o, 0.); }`;

// the shaft of the well as it rushes past: old bricks, then bare rock with light in its cracks, then nothing but stars, then water
const FALL_FS = COMMON + OUT + `uniform ivec2 cam; uniform float fall, deep, time;
void main() { vec2 px = (gl_FragCoord.xy + vec2(cam)) * .5; float R = 150.; vec3 dark = vec3(0, 0, 1); if (abs(px.x) > R - 2.) { emit(-199., dark, 5., 0., -6., 0.); return; }
  float z = -sqrt(R * R - px.x * px.x), y = (z * S - px.y) / C, th = asin(px.x / R) * R, dp = fall - y, k = dp / deep + (noise(vec3(th * .05, dp * .03, 2.)) - .5) * .10, d = max(z * C + y * S, -198.); vec3 n = normalize(vec3(-px.x / R, .15, -z / R)); float lit = clamp(1.15 - k * 3.6, 0., 1.);
  if (k > .82) { float up = (k - .82) / .18; vec3 q = vec3(th * .06, dp * .02 + time, time * .5); g0 = vec4(.5, .5, (mix(-3.4, 3.4, up) + (noise(q) - .5) * 2.4 + 6.) / 12., 1.); g1 = vec4(0., 0., 56. / 255., 1.); gl_FragDepth = 1.; return; }
  if (k > .58) { vec2 c = floor(vec2(th, dp) / 5.); float h = hash(ivec3(c, 3)); vec2 f = fract(vec2(th, dp) / 5.) - vec2(hash(ivec3(c, 4)), hash(ivec3(c, 5))) * .6 - .2; if (h > .86 && max(abs(f.x), abs(f.y)) < (h > .97 ? .2 : .11)) emit(-198., n, 13., 1., 0., .35 + (h - .86) * 4. + sin(time * 3. + h * 90.) * .15); else emit(-199., n, 5., 0., -5. + noise(vec3(th * .02, dp * .012, 9.)) * 3., 0.); return; }
  if (k > .30) { vec3 q = vec3(th, dp, 0.) * .045; float c = thin(q), up = smoothstep(.30, .48, k); if (c < .016 + up * .03 && noise(q * 1.7 + 9.) > .47 - up * .12) { emit(d, n, 13., 1., 0., up * (1. - c * 9.)); return; } emit(d, n, 5., lit, (fbm(q * 3.) - .5) * 5. - up * 1.6, 0.); return; }
  float row = floor(dp / 8.), off = mod(row, 2.) * 8. + hash(ivec3(row, 1, 1)) * 3., col = floor((th + off) / 16.); vec2 f = vec2(fract((th + off) / 16.) * 16., fract(dp / 8.) * 8.); bool gap = f.x < 1. || f.y < 1.; float h = hash(ivec3(col, row, 2)); bool green = noise(vec3(th * .045, dp * .05, 4.)) > .60 + k * .6; n = normalize(n + vec3((h - .5) * .3, (hash(ivec3(col, row, 7)) - .5) * .4, 0.));
  emit(d, n, green && !gap ? 0. : 5., lit, gap ? -2.4 : (h - .5) * 2. + (noise(vec3(th, dp, 0.) * .5) - .5) * 1.2, 0.); }`;

// a tree, a stone or a house, wherever it stands or hangs now
const PROP_FS = COMMON + OUT + `uniform highp sampler2D A, B; uniform ivec2 cam, tl, from; uniform float push, hot;
void main() { ivec2 q = ivec2(gl_FragCoord.xy) + cam - tl + from; vec3 a = texelFetch(A, q, 0).rgb * 255., b = texelFetch(B, q, 0).rgb; float k = floor(a.b + .5), m = floor(k / 8.); if (m > 30.) discard; float d = (floor(a.r + .5) * 256. + floor(a.g + .5)) * DSTEP + DMIN + push; emit(d, unfold(b.rg * 2. - 1.), m, mod(k, 8.) / 4., b.b * 12. - 6. + hot, 0.); }`;

// live shapes: round-ended limbs and flattened balls, marched towards the viewer's eye
const SHAPE_FS = COMMON + OUT + `uniform ivec2 cam; uniform int count; uniform vec4 pa[${MAXP}], pb[${MAXP}]; uniform vec4 pm[${MAXP}]; uniform vec2 deep; uniform float lit, warm, blend, ghost; uniform int stone; uniform vec4 cutA, cutB; uniform vec3 org; uniform vec4 turn; uniform vec4 nail, nailDir;
float one(int i, vec3 p) { vec4 a = pa[i], b = pb[i]; if (pm[i].z > .5) { vec3 q = p - a.xyz; float k = length(q / b.xyz); return k * (k - 1.) / max(length(q / (b.xyz * b.xyz)), .001); } vec3 u = b.xyz - a.xyz, v = p - a.xyz; float h = clamp(dot(v, u) / max(dot(u, u), .001), 0., 1.); return length(v - u * h) - mix(a.w, b.w, h); }
vec3 local(vec3 p) { p -= org; return vec3(p.x * turn.x + p.z * turn.y, p.y, p.z * turn.x - p.x * turn.y) + turn.z; }
float crack(vec3 q) { return abs(noise(q * .075 + 4.) - .5); }
float map(vec3 p) { float d = 1e9; for (int i = 0; i < count; i++) { float e = one(i, p); float h = clamp(.5 + .5 * (d - e) / blend, 0., 1.); d = d > 1e8 ? e : mix(d, e, h) - blend * h * (1. - h); }
  if (stone == 1) { if (cutA.w > 0.) d = max(d, dot(p - cutB.xyz, cutA.xyz) - noise(p * .45) * 4. * cutB.w); if (d < 4.) { vec3 q = local(p); d += (fbm(q * .13) - .5) * 3.6 + smoothstep(.035, 0., crack(q)) * 1.7; } } return d; }
void main() { vec2 px = (gl_FragCoord.xy + vec2(cam)) * .5; float d = deep.x, v; vec3 p; bool hit = false;
  if (ghost > 0. && (int(gl_FragCoord.x) + int(gl_FragCoord.y) + cam.x + cam.y) % 2 == 1) discard;
  for (int i = 0; i < 72; i++) { p = vec3(px.x, d * S - px.y * C, px.y * S + d * C); v = map(p); if (v < .07) { hit = true; break; } d -= max(.08, v * (stone == 1 ? .7 : .92)); if (d < deep.y) break; } if (!hit) discard;
  if (ghost > 0.) { emit(d, vec3(0, 1, 0), 15., 1., 0., 0.); return; }
  vec2 e = vec2(.25, 0); vec3 n = normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
  int at = 0; float best = 1e9; for (int i = 0; i < count; i++) { float k = one(i, p); if (k < best) { best = k; at = i; } } float m = pm[at].x, o = pm[at].y, glow = 0.;
  if (stone == 1) { vec3 q = local(p); float g = fbm(q * vec3(.09, .15, .09) + 3.); m = 5.; o = (fbm(q * .11) - .5) * 3. + (hash(ivec3(floor(p * 2.))) - .5) * .7 + .25; bool raw = cutA.w > 0. && dot(p - cutB.xyz, cutA.xyz) > -1.5;
    if (raw) o += 1.1; else if (n.y > .5 && fbm(q * .07 + 9.) + (n.y - .75) * .25 > .60 + warm * .3) { m = 0.; o = (g - .5) * 3. + .4; }
    if (nail.w > 0.) { vec3 r = p - nail.xyz; vec3 f = nailDir.xyz, up = normalize(vec3(0, 1, 0) - f * f.y), sd = cross(f, up); float a = dot(r, f) / 7.4, b = dot(r, sd) / 5.8, k = length(vec2(a, b)); if (dot(n, up) > .35 && k < 1.12) { m = 5.; o = k > .95 ? -1.5 : 1.5 - a * .4; } }
    float c = thin(q * .075 + 4.); if (warm > 0. && c < .018 + warm * .034) { m = 13.; glow = warm * (1. - c * 9.); o = 0.; } }
  emit(d, n, m, lit, o, glow); }`;

// the hand: tapering limbs of stone that keep their own grain as they move
const HAND_FS = COMMON + OUT + `uniform ivec2 cam; uniform int count; uniform vec4 pa[${MAXP}], pb[${MAXP}]; uniform vec4 pm[${MAXP}]; uniform float warm; uniform vec3 side, cutN, cutP; uniform vec4 bowl; uniform float brim; int at, kept = 0, keep[${MAXP}];
float limb(int i, vec3 p, out float h) { vec3 u = pb[i].xyz - pa[i].xyz, v = p - pa[i].xyz; h = clamp(dot(v, u) / max(dot(u, u), .001), 0., 1.); return length(v - u * h) - mix(pa[i].w, pb[i].w, h); }
vec3 grain(int i, vec3 p) { vec3 u = normalize(pb[i].xyz - pa[i].xyz), s = normalize(side - u * dot(side, u)), v = p - pa[i].xyz; return vec3(dot(v, u), dot(v, s), dot(v, cross(u, s))) + pm[i].y * 17.; }
float map(vec3 p) { float d = 1e9, best = 1e9, h; at = keep[0]; for (int j = 0; j < kept; j++) { int i = keep[j]; float e = limb(i, p, h), k = pm[i].z; if (e < best) { best = e; at = i; } if (d > 1e8) d = e; else { float t = clamp(.5 + .5 * (d - e) / k, 0., 1.); d = mix(d, e, t) - k * t * (1. - t); } }
  d = max(d, dot(p - cutP, cutN) - noise(p * .3) * 6.); if (bowl.w > 0.) d = max(d, bowl.w - length(p - bowl.xyz)); if (d < 4.) { vec3 q = grain(at, p); d += (fbm(q * .11) - .5) * 3.6 + smoothstep(.035, 0., abs(noise(q * .06 + 4.) - .5)) * 1.8; } return d; }
void main() { vec2 px = (gl_FragCoord.xy + vec2(cam)) * .5; float d = -1e4, end = 1e4, v, h; vec3 p; bool hit = false;
  // only the limbs that pass close to this pixel matter
  for (int i = 0; i < count; i++) { vec3 a = pa[i].xyz, b = pb[i].xyz; vec2 A = vec2(a.x, a.z * S - a.y * C), u = vec2(b.x, b.z * S - b.y * C) - A, w = px - A; float r = max(pa[i].w, pb[i].w) + 7., t = clamp(dot(w, u) / max(dot(u, u), .001), 0., 1.); if (length(w - u * t) > r) continue; float da = a.z * C + a.y * S, db = b.z * C + b.y * S; d = max(d, max(da, db) + r); end = min(end, min(da, db) - r); keep[kept++] = i; }
  if (kept == 0) discard; for (int i = 0; i < 80; i++) { p = vec3(px.x, d * S - px.y * C, px.y * S + d * C); v = map(p); if (v < .08) { hit = true; break; } d -= max(.1, v * .72); if (d < end) break; } 
  if (bowl.w > 0. && brim > -900.) { float w = (brim + px.y * C) / S; vec3 q = vec3(px.x, brim, px.y * S + w * C) - bowl.xyz; float r = length(q); if (r < bowl.w + .6 && (!hit || w > d)) { float dv = clamp(floor((w - DMIN) / DSTEP + .5), 0., 65535.); g0 = vec4(.5, .5, (clamp((bowl.w - r) / 9., .0, 1.) + 6.) / 12., 0.); g1 = vec4(floor(dv / 256.) / 255., mod(dv, 256.) / 255., 60. / 255., 1.); gl_FragDepth = 1. - dv / 65535.; return; } }
  if (!hit) discard;
  int i = at; vec2 e = vec2(.3, -.3); vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); limb(i, p, h); vec3 q = grain(i, p), u = normalize(pb[i].xyz - pa[i].xyz), s = normalize(side - u * dot(side, u)), up = cross(u, s); if (up.y < 0.) up = -up;
  float m = 5., o = (fbm(q * .09) - .5) * 3. + (hash(ivec3(floor(p * 2.))) - .5) * .7 + .35, glow = 0., kind = pm[i].x, L = length(pb[i].xyz - pa[i].xyz);
  if (dot(p - cutP, cutN) > -2.) o += 1.1; else if (kind < .5 && n.y > .45 && fbm(q * .055 + 9.) + (n.y - .75) * .25 > .545) { m = 0.; o = (fbm(q * .2) - .5) * 3. + .6; }
  if (kind > .5 && dot(n, up) > -.2) { float a = h * L; if (kind < 2.5 && (abs(a - L + 1.5) < .55 || abs(a - L - 1.) < .45)) o -= 1.7; if (kind > 1.5) { vec2 r = vec2((a - L * .72) / (L * .42), dot(p - pa[i].xyz, s) / (pb[i].w * .86)); float k = length(r); if (k < 1.1 && dot(n, up) > .25) { m = 5.; o = k > .94 ? -1.6 : 1.7 - r.x * .5; } } }
  float c = thin(q * .06 + 4.); if (m == 5. && c < .012 + warm * .026) { m = 13.; glow = warm * (1. - c * 10.); o = 0.; } emit(d, n, m, 1., o, glow); }`;

// single points: leaves in the air, falling water, flowers, fish, birds, dust
const POINT_VS = COMMON + `in vec4 pos; in vec4 mat; uniform ivec2 cam; uniform vec2 view; flat out float d; flat out vec4 vm;
void main() { float w = pos.w; vec2 tl = floor(vec2(pos.x, pos.z * S - pos.y * C) * 2. - w * .5 + .5) - vec2(cam); d = pos.z * C + pos.y * S; vm = mat; float v = clamp((d - DMIN) / DSTEP, 0., 65535.); gl_Position = vec4((tl + w * .5) / view * 2. - 1., 1. - v / 65535. * 2., 1.); gl_PointSize = w; }`;
const POINT_FS = COMMON + OUT + `flat in float d; flat in vec4 vm; void main() { emit(d, vec3(-.25, .8, .5), vm.x, vm.z, vm.y, vm.w); }`;

// the dragon's skin: scales in rows, plates of bone along its back, wings of thin hide
const SKIN_VS = COMMON + `in vec4 pos; in vec4 mat; in vec2 ext; uniform ivec2 cam; uniform vec2 view; out vec3 P, N; out float u, a, r; flat out float kind;
void main() { P = pos.xyz; N = mat.xyz; u = mat.w; a = ext.x; r = ext.y; kind = pos.w; float v = clamp((P.z * C + P.y * S - DMIN) / DSTEP, 0., 65535.); gl_Position = vec4((vec2(P.x, P.z * S - P.y * C) * 2. - vec2(cam)) / view * 2. - 1., 1. - v / 65535. * 2., 1.); }`;
const SKIN_FS = COMMON + OUT + `in vec3 P, N; in float u, a, r; flat in float kind; uniform float snow, warm;
void main() { vec3 n = normalize(N); float d = P.z * C + P.y * S; if (kind > 1.5) { if (n.y * S + n.z * C < 0.) n = -n; float rib = abs(fract(a + .5) - .5), edge = u; if (snow > .02 && n.y > .5 && fbm(vec3(a * 1.6, u * 5., r)) + (snow - 1.) * .5 > .53) { emit(d, n, 0., 1., .4, 0.); return; } emit(d, n, 10., 1., rib < .09 || u < .04 ? 1.5 : -1.3 + (noise(vec3(a * 5., u * 9., r)) - .5) * 1.3 - u * .4, 0.); return; }
  if (kind > .5) { emit(d, n, 9., 1., u * 1.4 - .9, 0.); return; }
  float row = floor(u), odd = mod(row, 2.) * .5, q = a * r / 5. + odd, c = floor(q); vec2 f = vec2(fract(u), fract(q)) - .5; if (abs(a) > 2.15) { emit(d, n, 9., 1., -1.8 + (fract(u) - .5) * 1.4, 0.); return; }
  if (snow > .02 && n.y > .5 && fbm(vec3(u * .22, a * r * .07, 2.)) + (n.y - .8) * .4 + (snow - 1.) * .5 > .49) { emit(d, n, 0., 1., .3, 0.); return; }
  float big = smoothstep(3., 9., r), e = length(f); emit(d, n, 10., 1., (hash(ivec3(row, c, 3)) - .5) * 1.5 + (e > .47 ? -1.1 * big : .35) - f.x * 1.1 * big + (abs(a) > 1.7 ? .5 : 0.) + warm * .8 * smoothstep(40., 0., u), 0.); }`;
// its head, marched like the hand. The lower jaw turns; the eye opens; heat shows in the mouth
const HEAD_FS = COMMON + OUT + `uniform ivec2 cam; uniform vec3 org, F, R, U; uniform float size, jaw, eye, heat, snow, look;
float ell(vec3 q, vec3 r) { float k = length(q / r); return k * (k - 1.) / max(length(q / (r * r)), 1e-4); }
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb) { vec3 u = b - a, v = p - a; float h = clamp(dot(v, u) / dot(u, u), 0., 1.); return length(v - u * h) - mix(ra, rb, h); }
float sm(float a, float b, float k) { float h = clamp(.5 + .5 * (a - b) / k, 0., 1.); return mix(a, b, h) - k * h * (1. - h); }
vec3 loc(vec3 p) { p -= org; return vec3(dot(p, F), dot(p, U), dot(p, R)) / size; }
vec3 low(vec3 q) { float c = cos(jaw), s = sin(jaw); vec2 v = q.xy - vec2(3., -4.); return vec3(vec2(v.x * c - v.y * s, v.x * s + v.y * c) + vec2(3., -4.), q.z); }
float under(vec3 q) { q = low(q); float d = cap(q, vec3(2., -5.5, 5.), vec3(27., -8.2, 2.4), 5.2, 3.5); return jaw > .03 ? max(d, q.y + 5.6) : d; }
float skull(vec3 q) { float d = ell(q - vec3(2., 0., 0.), vec3(16., 11., 12.)); d = sm(d, cap(q, vec3(8., -1., 0.), vec3(33., -4.5, 0.), 9., 6.2), 7.); d = sm(d, cap(q, vec3(2., 8.5, 7.), vec3(15., 5.5, 6.), 2.8, 1.6), 1.4); d = sm(d, length(q - vec3(35., .4, 3.2)) - 2.3, 1.4); d = max(d, 1. - length(q - vec3(37., 1., 4.))); if (jaw > .03 && q.x > 0.) d = max(d, -q.y - 6.2); return d; }
float horns(vec3 q) { float d = min(cap(q, vec3(-6., 8., 6.5), vec3(-19., 15., 10.), 4.6, 3.6), min(cap(q, vec3(-19., 15., 10.), vec3(-33., 17., 14.), 3.6, 2.4), cap(q, vec3(-33., 17., 14.), vec3(-44., 24., 15.5), 2.4, .7))); return min(d, min(cap(q, vec3(-8., 0., 10.), vec3(-21., 1., 16.5), 3., .5), cap(q, vec3(-6., -6., 9.), vec3(-16., -9., 14.), 2.4, .5))); }
float map(vec3 p) { vec3 q = loc(p); q.z = abs(q.z); return min(sm(skull(q), under(q), 2.), horns(q)) * size; }
void main() { vec2 px = (gl_FragCoord.xy + vec2(cam)) * .5; float d0 = org.z * C + org.y * S, d = d0 + 52. * size, v; vec3 p; bool hit = false; for (int i = 0; i < 90; i++) { p = vec3(px.x, d * S - px.y * C, px.y * S + d * C); v = map(p); if (v < .07) { hit = true; break; } d -= max(.1, v * .8); if (d < d0 - 52. * size) break; } if (!hit) discard;
  vec2 e = vec2(.25, -.25); vec3 n = normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)), w = loc(p), q = vec3(w.xy, abs(w.z)); float m = 10., o, glow = 0.; float a = skull(q), b = under(q), c = horns(q); vec3 l = low(q);
  o = (hash(ivec3(floor(q / 2.2))) - .5) * 1.5 + .4;
  if (c < min(a, b) + .02) { m = 9.; o = -.4 + sin(q.x * 1.3) * .7; }
  else if (jaw > .03 && ((b < a && l.y > -6.4 && l.x > 5.) || (a <= b && q.y < -5.3 && q.x > 5.))) { bool tooth = q.z > (b < a ? 2.2 : 3.4) && fract(q.x * .3) < .5; if (tooth) { m = 9.; o = 1.; } else if (heat > .1) { m = 13.; glow = .35 + heat * .6 - max(0., q.x - 8.) * .012; o = 0.; } else { m = 4.; o = -2.4; } }
  else if (b < a - .4 && l.y < -8.8) { m = 9.; o = -1.4; }
  else { float r1 = length(vec2((q.x - 9.) / 5.2, (q.y - 5.) / (.8 + 2.6 * eye))), lid = q.y - 4.4 + (q.x - 9.) * (q.x - 9.) * .07; if (q.z > 4.5 && eye > .08 && r1 < 1.3 && q.y < 9.5) { if (r1 > .95) { m = 5.; o = -5.; } else if (abs(q.x - 9.4 - look * 1.6) < .85) { m = 5.; o = -6.; } else { m = 13.; glow = .62; o = 0.; } } else if (q.z > 4.5 && eye <= .08 && abs(q.x - 9.) < 5.4 && abs(lid) < .9) { m = 5.; o = -5.; }
    else if (jaw <= .03 && q.x > 6. && q.z > 2. && abs(q.y + 7. - (q.x - 6.) * -.02) < .7) { m = 5.; o = -4.; } else if (q.x > 30. && q.z > 2.6 && q.z < 4.8 && q.y > .6) { m = 5.; o = -4.; } else if (snow > .02 && n.y > .6 && fbm(q * .11 + 3.) + (n.y - .8) * .4 + (snow - 1.) * .5 > .56) { m = 0.; o = .3; } }
  emit(d, n, m, 1., o, glow); }`;

const LIGHT_FS = COMMON + `uniform vec4 lamp; uniform highp sampler2D G0, G1, ramp; uniform ivec2 cam; uniform float time; uniform int groups; uniform vec4 cg[${MAXG}]; uniform ivec4 cr[${MAXG}]; uniform vec4 ca[${MAXC}], cb[${MAXC}]; out vec4 col;
float bayer(ivec2 p) { int x = p.x & 7, y = p.y & 7, q = x ^ y, r = 0; r = ((y & 1) << 0 | (q & 1) << 1) << 4 | ((y >> 1 & 1) | (q >> 1 & 1) << 1) << 2 | ((y >> 2 & 1) | (q >> 2 & 1) << 1); return (float(r) + .5) / 64. - .5; }
float sky(vec2 u) { float n = noise(vec3(u * .008 - vec2(time * .035, 0.), 7.)) * .68 + noise(vec3(u * .025 - vec2(time * .05, 0.), 1. + time * .02)) * .32; return smoothstep(.36, .47, n); }
void main() { ivec2 at = ivec2(gl_FragCoord.xy), wp = at + cam; vec4 a = texelFetch(G0, at, 0), b = texelFetch(G1, at, 0); vec2 px = (vec2(wp) + .5) * .5;
  float d = (floor(b.r * 255. + .5) * 256. + floor(b.g * 255. + .5)) * DSTEP + DMIN, k = floor(b.b * 255. + .5); int m = int(k) >> 3; float sh = mod(k, 8.) / 4., o = a.b * 12. - 6.; vec3 n = m == 7 ? vec3(0, 1, 0) : unfold(a.rg * 2. - 1.), p = vec3(px.x, d * S - px.y * C, px.y * S + d * C);
  float ndl = dot(n, L); bool soft = m <= 4; float lam = max(0., soft ? ndl * .72 + .28 : ndl), cl = mix(.46, 1., sky(px));
  if (sh > 0. && m != 15 && lam > 0.) for (int g = 0; g < groups; g++) { vec3 z = cg[g].xyz - p; float q = dot(z, L); if (q < -cg[g].w || dot(z, z) - q * q > cg[g].w * cg[g].w) continue; for (int i = cr[g].x; i < cr[g].x + cr[g].y; i++) { vec3 A = ca[i].xyz, u = cb[i].xyz - A, w = p - A; float uu = dot(u, u) + .001, ul = dot(u, L), uw = dot(u, w), lw = dot(L, w), D = uu - ul * ul; float own = length(w - u * clamp(uw / uu, 0., 1.)); if (cr[g].z == 1 && own < mix(ca[i].w, cb[i].w, .5) * 1.25) break; float s = clamp(D < .01 ? 0. : (uw - ul * lw) / D, 0., 1.), t = max(s * ul - lw, 0.); s = clamp((uw + t * ul) / uu, 0., 1.); t = max(s * ul - lw, 0.); float r = mix(ca[i].w, cb[i].w, s); if (t > r * .5 && length(w + L * t - u * s) < r * .93) { sh = 0.; break; } } if (sh == 0.) break; }
  float v, dit = bayer(wp);
  if (m == 7) { if (a.a > 0.) v = 3.4 + o + sh * cl; else { vec2 f = (a.rg - .5) * 160.; float sp = length(f); vec2 q = p.xz; float r = sin(p.z * .9 + sin(p.x * .11 + time * .94) * 2. + time * 2.2) + sin(p.x * .33 - p.z * .5 - time * 1.8 + noise(vec3(q * .1, 0.)) * 6.), hi = r > 1.55 ? 2. : r < -1.6 ? -.5 : 0.;
      vec2 dir = f / max(sp, .01); float rush = smoothstep(5., 26., sp); if (rush > 0.) { float w = 0., go = min(sp, 70.); for (int i = 0; i < 2; i++) { float ph = fract(time * .9 + float(i) * .5); vec2 z = q - dir * go * (ph - .5) * 1.1; w += noise(vec3(dot(z, dir) * .10, dot(z, vec2(-dir.y, dir.x)) * .42, float(i) * 9.)) * (1. - abs(ph * 2. - 1.)); } hi = mix(hi, w > .62 ? 2.6 : w > .55 ? 1.2 : w < .36 ? -.6 : 0., rush); hi += smoothstep(38., 75., sp) * 1.6; }
      v = 3.2 - o * 2.3 + sh * cl * 1.3 + hi * (.4 + sh * cl * .7) + (o < .10 ? 1.3 : 0.); } }
  else if (m == 15) v = 5.;
  else { float amb = (.115 + .13 * n.y + .05 * n.x) * (m == 5 ? 1.25 : 1.), k1 = m == 5 ? .78 : m == 0 ? .70 : m == 3 || m == 4 ? .80 : .74; if (m >= 8 && m != 13) { amb += .06; k1 = .68; } v = (amb + k1 * lam * sh * cl) * 7. + o * (.45 + .55 * sh * cl); if (m == 13) v = 1.6 + a.a * 5. + sin(time * 2.2 + p.x * .06 + p.z * .05) * .5; }
  if (m == 14 && hash(ivec3(wp, int(time * 1.6))) > .9986) v = 7.;
  if (lamp.w > 0. && m != 13) { vec3 z = lamp.xyz - p; float q = length(z), near = max(0., 1. - q / lamp.w); v += near * near * (1.2 + 2.6 * max(0., dot(n, z / max(q, .1)))); }
  col = vec4(texelFetch(ramp, ivec2(clamp(int(floor(v + dit * .95 + .5)), 0, 7), m), 0).rgb, 1.); }`;

const SHOW_FS = `#version 300 es
precision highp float; uniform sampler2D T; uniform vec2 out_, frac_; uniform float scale, dim; out vec4 col;
void main() { vec2 u = vec2(gl_FragCoord.x, out_.y - gl_FragCoord.y) / scale + frac_, f = floor(u), e = u - f, r = clamp(e * scale, 0., .5) + clamp((e - 1.) * scale + .5, 0., .5); col = vec4(texture(T, (f + r) / vec2(${MAXW}., ${MAXH}.)).rgb * dim, 1.); }`;

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const program = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); } gl.bindAttribLocation(p, 0, 'q'); gl.bindAttribLocation(p, 1, 'pos'); gl.bindAttribLocation(p, 2, 'mat'); gl.bindAttribLocation(p, 3, 'ext'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  const P = { world: program(QUAD, WORLD_FS), fall: program(QUAD, FALL_FS), shape: program(QUAD, SHAPE_FS), hand: program(QUAD, HAND_FS), prop: program(QUAD, PROP_FS), point: program(POINT_VS, POINT_FS), skin: program(SKIN_VS, SKIN_FS), head: program(QUAD, HEAD_FS), light: program(QUAD, LIGHT_FS), show: program(QUAD, SHOW_FS) };
  const tex = (w, h, data, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (data instanceof Image) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); return t; };
  const fbo = (ts, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (depth) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, MAXW, MAXH); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  const G0 = tex(MAXW, MAXH, null), G1 = tex(MAXW, MAXH, null), T = tex(MAXW, MAXH, null, gl.LINEAR), F = fbo([G0, G1], true), F2 = fbo([T]);
  const [ramp, ramp2, ramp3] = [RAMPS, RAIN, SNOW].map(R => { const rp = new Uint8Array(16 * 8 * 4); R.forEach((r, j) => { for (let i = 0; i < 8; i++) { for (let c = 0; c < 3; c++) rp[(j * 8 + i) * 4 + c] = parseInt(r.substr(i * 6 + c * 2, 2), 16); rp[(j * 8 + i) * 4 + 3] = 255; } }); return tex(8, 16, rp); });
  const quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const MAXPT = 9000, pts = new Float32Array(MAXPT * 8), pv = gl.createVertexArray(), pb = gl.createBuffer(); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pts.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); }
  let sv = null, sb, sn = 0; const skinned = (mesh, index) => { if (!sv) { sv = gl.createVertexArray(); sb = gl.createBuffer(); gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, mesh.byteLength, gl.DYNAMIC_DRAW); for (const [i, n, at] of [[1, 4, 0], [2, 4, 16], [3, 2, 32]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, at); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); sn = index.length; } gl.bindVertexArray(sv); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh); };
  // the picture of the well has one row too bright and a gap in its rim: each borrows from the row above
  const mend = () => { const q = WORLD.props.well, F = gl.createFramebuffer(), row = (t, x, w, y) => { const d = new Uint8Array(w * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, F); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(q.x + x, q.y + y - 1, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, q.x + x, q.y + y, w, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); }; row(PB, 10, 40, 40); for (const t of [PA, PB]) row(t, 27, 5, 37); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(F); };
  const GA = tex(PW, PH, null), GB = tex(PW, PH, null), WT = gl.createTexture(), NW = LAND.W / 2, ND = LAND.D / 2; gl.bindTexture(gl.TEXTURE_2D, WT); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, NW, ND, 0, gl.RGBA, gl.FLOAT, new Float32Array(NW * ND * 4).fill(-999));
  let np = 0, A, B, PA, PB, ink = ramp; const places = {}; const caps = parts => { let b = [1e9, 1e9, -1e9, -1e9, 1e9, -1e9]; parts.forEach((q, i) => { fa.set([...q.a, q.ra], i * 4); fb.set([...q.b, q.rb], i * 4); fm.set([q.kind, q.seed, q.blend, 0], i * 4); for (const [v, r] of [[q.a, q.ra], [q.b, q.rb]]) { const Y = v[2] * S - v[1] * C, D = v[2] * C + v[1] * S, w = r + 4; b = [Math.min(b[0], v[0] - w), Math.min(b[1], Y - w), Math.max(b[2], v[0] + w), Math.max(b[3], Y + w), Math.min(b[4], D - w), Math.max(b[5], D + w)]; } }); return b; }; const bind = (i, t, l) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, i); };
  const fa = new Float32Array(MAXP * 4), fb = new Float32Array(MAXP * 4), fm = new Float32Array(MAXP * 4);
  return {
    gl, load: () => Promise.all([...WORLD.valley, WORLD.pa, WORLD.pb, ...WORLD.home].map(src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }))).then(p => { const t = p.map(i => tex(0, 0, i)); places.valley = [t[0], t[1], ramp]; [, , PA, PB] = t; mend(); places.home = [t[4], t[5], ramp2]; for (const k of ['valley', 'home', 'pa', 'pb']) delete WORLD[k]; }),
    // the snow and the ice come later, while the land before them is being played
    more: k => Promise.all(WORLD[k].map(src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }))).then(p => { places[k] = [tex(0, 0, p[0]), tex(0, 0, p[1]), ramp3]; delete WORLD[k]; }), has: k => !!places[k], use(k) { [A, B, ink] = places[k]; }, inks(rain) { ink = rain ? ramp2 : ramp; },
    ground(a, b, x, y, w, h) { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, PW); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); for (const [t, d] of [[GA, a], [GB, b]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); } for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(k, 0); },
    water(s, y0, y1) { if (y1 < y0) return; gl.bindTexture(gl.TEXTURE_2D, WT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, NW, y1 - y0 + 1, gl.RGBA, gl.FLOAT, s, y0 * NW * 4); },
    // lit: 0 to 1; glow above 0 marks foam on water and light on GLOW
    point(x, y, z, m, o = 0, size = 1, lit = 1, glow = 0) { if (np >= MAXPT) return; pts.set([x, y, z, size, m, o, lit, glow], np++ * 8); },
    // f: camX, camY, scale, time, wind, dim, props [{ pic, x, y, z, hot, cast }], shapes [{ parts, ... }], hand { parts, side, cutN, cutP, warm }
    frame(f) {
      const cw = canvas.width, ch = canvas.height, cx = Math.floor(f.camX), cy = Math.floor(f.camY), vw = Math.min(MAXW, Math.ceil(cw / f.scale) + 2), vh = Math.min(MAXH, Math.ceil(ch / f.scale) + 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, F); gl.viewport(0, 0, vw, vh); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.bindVertexArray(quad);
      let { p, u } = f.fall ? P.fall : P.world; gl.useProgram(p); if (f.fall) { gl.uniform1f(u.fall, f.fall[0]); gl.uniform1f(u.deep, f.fall[1]); } else { bind(0, A, u.A); bind(1, B, u.B); bind(2, GA, u.GA); bind(3, GB, u.GB); bind(4, WT, u.WT); gl.uniform2f(u.wind, ...f.wind); } gl.uniform2i(u.cam, cx, cy); gl.uniform1f(u.time, f.time); gl.uniform4f(u.box, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ({ p, u } = P.shape); gl.useProgram(p); gl.uniform2i(u.cam, cx, cy);
      const cast = []; const group = (parts, soft) => { if (!parts.length || cast.length >= MAXG) return; let c = [0, 0, 0], r = 0; for (const [a, b] of parts) c = c.map((v, i) => v + (a[i] + b[i]) / 2 / parts.length); for (const q of parts) for (const e of q) r = Math.max(r, Math.hypot(e[0] - c[0], e[1] - c[1], e[2] - c[2]) + e[3]); cast.push({ parts, soft, c, r }); };
      for (const s of f.shapes) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, d0 = 1e9, d1 = -1e9; const n = Math.min(MAXP, s.parts.length), mine = [];
        s.parts.slice(0, n).forEach((q, i) => { const e = q.ball; fa.set([q.a[0], q.a[1], q.a[2], q.ra], i * 4); fb.set(e ? [...e, 0] : [q.b[0], q.b[1], q.b[2], q.rb], i * 4); fm.set([q.m, q.o || 0, e ? 1 : 0, 0], i * 4);
          for (const [v, r] of e ? [[q.a, Math.max(...e)]] : [[q.a, q.ra], [q.b, q.rb]]) { const X = v[0], Y = v[2] * S - v[1] * C, D = v[2] * C + v[1] * S, w = r + (s.stone ? 3 : 1); x0 = Math.min(x0, X - w); x1 = Math.max(x1, X + w); y0 = Math.min(y0, Y - w); y1 = Math.max(y1, Y + w); d0 = Math.min(d0, D - w); d1 = Math.max(d1, D + w); }
          if (!q.noShade) mine.push(e ? [[...q.a, Math.min(e[0], Math.max(e[1], 1.6) * 1.6)], [...q.a, Math.min(e[0], Math.max(e[1], 1.6) * 1.6)]] : [[...q.a, q.ra], [...q.b, q.rb]]); });
        group(mine, 0); const bx = [(x0 * 2 - cx) / vw, (y0 * 2 - cy) / vh, (x1 * 2 - cx) / vw, (y1 * 2 - cy) / vh]; if (bx[2] < 0 || bx[3] < 0 || bx[0] > 1 || bx[1] > 1) continue;
        gl.uniform4f(u.box, ...bx); gl.uniform1i(u.count, n); gl.uniform4fv(u.pa, fa); gl.uniform4fv(u.pb, fb); gl.uniform4fv(u.pm, fm); gl.uniform2f(u.deep, d1, d0); gl.uniform1f(u.lit, s.lit ?? 1); gl.uniform1f(u.warm, s.warm || 0); gl.uniform1f(u.blend, s.blend || .8); gl.uniform1i(u.stone, s.stone ? 1 : 0);
        gl.uniform4f(u.cutA, ...(s.cutN || [0, 0, 0]), s.cutN ? 1 : 0); gl.uniform4f(u.cutB, ...(s.cutP || [0, 0, 0]), s.rough ?? 1); gl.uniform3f(u.org, ...(s.org || [0, 0, 0])); gl.uniform4f(u.turn, Math.cos(s.turn || 0), Math.sin(s.turn || 0), s.seed || 0, 0); gl.uniform4f(u.nail, ...(s.nail || [0, 0, 0]), s.nail ? 1 : 0); gl.uniform4f(u.nailDir, ...(s.nailDir || [1, 0, 0]), 0);
        gl.uniform1f(u.ghost, 0); gl.depthFunc(gl.LESS); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (s.ghost) { gl.uniform1f(u.ghost, 1); gl.depthFunc(gl.GREATER); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      }
      if (f.hand) { const s = f.hand; ({ p, u } = P.hand); gl.useProgram(p); const [x0, y0, x1, y1] = caps(s.parts); { const c = s.parts.map(q => [[...q.a, q.ra], [...q.b, q.rb]]); group(c.slice(0, 6), 0); for (let i = 6; i < c.length; i += 3) group(c.slice(i, i + 3), 0); } gl.uniform2i(u.cam, cx, cy); gl.uniform4f(u.box, (x0 * 2 - cx) / vw, (y0 * 2 - cy) / vh, (x1 * 2 - cx) / vw, (y1 * 2 - cy) / vh); gl.uniform1i(u.count, s.parts.length); gl.uniform4fv(u.pa, fa); gl.uniform4fv(u.pb, fb); gl.uniform4fv(u.pm, fm); gl.uniform1f(u.warm, s.warm); gl.uniform3f(u.side, ...s.side); gl.uniform3f(u.cutN, ...s.cutN); gl.uniform3f(u.cutP, ...s.cutP); gl.uniform4f(u.bowl, ...(s.bowl || [0, 0, 0, 0])); gl.uniform1f(u.brim, s.brim ?? -999); gl.depthFunc(gl.LESS); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      if (f.dragon) { const s = f.dragon, h = s.head; for (const c of s.cast) group(c, 0); ({ p, u } = P.skin); gl.useProgram(p); gl.uniform2i(u.cam, cx, cy); gl.uniform2f(u.view, vw, vh); gl.uniform1f(u.snow, s.snow); gl.uniform1f(u.warm, s.heat); gl.depthFunc(gl.LESS); skinned(s.mesh, s.index); gl.drawElements(gl.TRIANGLES, sn, gl.UNSIGNED_SHORT, 0); gl.bindVertexArray(quad);
        let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const x of [-46, 41]) for (const y of [-32, 27]) for (const z of [-18, 18]) { const q = h.at(x, y, z), Y = q[2] * S - q[1] * C; a = Math.min(a, q[0]); c = Math.max(c, q[0]); b = Math.min(b, Y); d = Math.max(d, Y); } a = (a * 2 - cx) / vw; b = (b * 2 - cy) / vh; c = (c * 2 - cx) / vw; d = (d * 2 - cy) / vh;
        if (c > 0 && d > 0 && a < 1 && b < 1) { ({ p, u } = P.head); gl.useProgram(p); gl.uniform2i(u.cam, cx, cy); gl.uniform4f(u.box, a, b, c, d); gl.uniform3f(u.org, ...h.o); gl.uniform3f(u.F, ...h.F); gl.uniform3f(u.R, ...h.R); gl.uniform3f(u.U, ...h.U); gl.uniform1f(u.size, h.size); for (const k of ['jaw', 'eye', 'heat', 'snow', 'look']) gl.uniform1f(u[k], s[k]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      ({ p, u } = P.prop); gl.useProgram(p); bind(0, PA, u.A); bind(1, PB, u.B); gl.uniform2i(u.cam, cx, cy); gl.depthFunc(gl.LESS);
      for (const s of f.props) { const q = WORLD.props[s.pic], tx = Math.round(s.x * 2) + q.ox, ty = Math.round((s.z * S - s.y * C) * 2) + q.oy, a = (tx - cx) / vw, b = (ty - cy) / vh, c = (tx + q.w - cx) / vw, d = (ty + q.h - cy) / vh; if (c < -.3 || d < -.3 || a > 1.1 || b > 1.4) continue; group(s.cast, 1); if (c < 0 || d < 0 || a > 1 || b > 1) continue; gl.uniform4f(u.box, a, b, c, d); gl.uniform2i(u.tl, tx, ty); gl.uniform2i(u.from, q.x, q.y); gl.uniform1f(u.push, s.z * C + s.y * S); gl.uniform1f(u.hot, s.hot || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      if (np) { ({ p, u } = P.point); gl.useProgram(p); gl.depthFunc(gl.LEQUAL); gl.uniform2i(u.cam, cx, cy); gl.uniform2f(u.view, vw, vh); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pts, 0, np * 8); gl.drawArrays(gl.POINTS, 0, np); np = 0; }
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(quad); gl.bindFramebuffer(gl.FRAMEBUFFER, F2); ({ p, u } = P.light); gl.useProgram(p); bind(0, G0, u.G0); bind(1, G1, u.G1); bind(2, ink, u.ramp); gl.uniform4f(u.lamp, ...(f.lamp || [0, 0, 0, 0])); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2i(u.cam, cx, cy); gl.uniform1f(u.time, f.time);
      const qa = new Float32Array(MAXC * 4), qb = new Float32Array(MAXC * 4), qg = new Float32Array(MAXG * 4), qr = new Int32Array(MAXG * 4); let nc = 0, ng = 0; for (const c of cast) { if (nc + c.parts.length > MAXC) continue; qg.set([...c.c, c.r], ng * 4); qr.set([nc, c.parts.length, c.soft, 0], ng++ * 4); for (const [a, b] of c.parts) { qa.set(a, nc * 4); qb.set(b, nc++ * 4); } } gl.uniform1i(u.groups, ng); gl.uniform4fv(u.cg, qg); gl.uniform4iv(u.cr, qr); gl.uniform4fv(u.ca, qa); gl.uniform4fv(u.cb, qb); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); ({ p, u } = P.show); gl.useProgram(p); bind(0, T, u.T); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2f(u.out_, cw, ch); gl.uniform2f(u.frac_, f.camX - cx, f.camY - cy); gl.uniform1f(u.scale, f.scale); gl.uniform1f(u.dim, f.dim); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };
}
