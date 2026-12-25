// Draws the clearing. Every pixel first gets a depth, a direction and a material (baked, or worked out from live shapes),
// then one pass lights them all: sun, cloud, shadows of moving things, and a short colour ramp through an ordered dither.
// One world unit is two art pixels. x goes right, y up, z towards the viewer.
'use strict';
const I = WORLD.info, { S, C } = I, MAXW = 1284, MAXH = 724, MAXP = 26, MAXC = 24;
const M = { GRASS: 0, LEAF: 1, PINE: 2, GOLD: 3, RED: 4, STONE: 5, EARTH: 6, WATER: 7, BARK: 8, WHITE: 9, ORANGE: 10, CLOAK: 11, SKIN: 12, GLOW: 13, FUR: 14, HIDDEN: 15 };
const RAMPS = ['0a1a2c0c2836113a3e19524027703a3f92346cb236a5d04a', '0a1c2e0d2f3b14463f1d63403582375ca33a93c246d2e070', '0a18280c283410393e174e4022683c3a863869a83ca8cc54',
  '2a18284c24287c3a20ab5a1ed58428f0ac3efccf66fff0a8', '2a1226541a2a8c2230c23430e8523cfb7c54ffae7cffd8a8', '0a1222141e3422304a36486253687e7c919eadbdbce4e8d8',
  '221a2a3a28305a3a367e5140a26c4cc48c60dcb080f2d6a8', '06202f0830400c465614626c24868a4cb0a694dac4e8fcec', '1c122034202a4e2e306c40388a5642a87250c69266e2b886',
  '3a30486a5a709c8c98c4b8b8e2dcd0f6f2e4fffdf4ffffff', '2c1a305a2030963028d05024f07c2cffa63effd068fff0b0', '3b3350635468917a7ec2a894e6d0a8f7e8c0fff6daffffff',
  '3a20305c3038864840b06a50d08c66e8ac80f8cca0ffe6c4', '7a2c1cb04a18e07018ff9828ffbe48ffdc78fff2b4ffffe8', '30182c54283080402cac5c30d08040e8a45cf8c888ffe8bc', '6a7a8a6a7a8a8a94988a9498b8b8aab8b8aad8d0b8d8d0b8'];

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

// the baked clearing, with the wind in its leaves
const WORLD_FS = COMMON + OUT + `uniform highp sampler2D A, B; uniform ivec2 cam; uniform float time; uniform vec2 wind;
void main() { ivec2 p = clamp(ivec2(gl_FragCoord.xy) + cam, ivec2(0), ivec2(1279, 719)), s = p; vec2 w = vec2(p);
  float gust = length(wind), a = sin(time * 1.5 - w.x * .011 + w.y * .017) * .6 + sin(time * 3.7 + w.x * .06 + w.y * .041) * .45, b = sin(time * 6. + w.x * .19 - w.y * .13);
  vec2 off = vec2(a * (1.1 + gust * 1.6) + b * (.35 + gust * .5) - wind.x * 1.7, b * .5 * (.6 + gust) - wind.y * .9);
  int m = int(texelFetch(A, p, 0).b * 255. + .5) >> 3; ivec2 t = clamp(p + ivec2(floor(off * (m == 0 ? .55 : 1.) + .5)), ivec2(0), ivec2(1279, 719)); int mt = int(texelFetch(A, t, 0).b * 255. + .5) >> 3;
  if (m <= 4 && mt <= 4 && (m == 0) == (mt == 0)) s = t;
  vec3 c = texelFetch(A, s, 0).rgb * 255., e = texelFetch(B, s, 0).rgb; float k = floor(c.b + .5), v = floor(c.r + .5) * 256. + floor(c.g + .5);
  g0 = vec4(e, 0.); g1 = vec4(c.rg / 255., k / 255., 1.); gl_FragDepth = 1. - v / 65535.; }`;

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

// single points: leaves in the air, falling water, flowers, fish, birds, dust
const POINT_VS = COMMON + `in vec4 pos; in vec4 mat; uniform ivec2 cam; uniform vec2 view; flat out float d; flat out vec4 vm;
void main() { float w = pos.w; vec2 tl = floor(vec2(pos.x, pos.z * S - pos.y * C) * 2. - w * .5 + .5) - vec2(cam); d = pos.z * C + pos.y * S; vm = mat; float v = clamp((d - DMIN) / DSTEP, 0., 65535.); gl_Position = vec4((tl + w * .5) / view * 2. - 1., 1. - v / 65535. * 2., 1.); gl_PointSize = w; }`;
const POINT_FS = COMMON + OUT + `flat in float d; flat in vec4 vm; void main() { emit(d, vec3(-.25, .8, .5), vm.x, vm.z, vm.y, vm.w); }`;

const LIGHT_FS = COMMON + `uniform highp sampler2D G0, G1, ramp; uniform ivec2 cam; uniform float time, all, vein, low; uniform vec4 sun; uniform int casters; uniform vec4 ca[${MAXC}], cb[${MAXC}]; uniform vec3 root; out vec4 col;
float bayer(ivec2 p) { int x = p.x & 7, y = p.y & 7, q = x ^ y, r = 0; r = ((y & 1) << 0 | (q & 1) << 1) << 4 | ((y >> 1 & 1) | (q >> 1 & 1) << 1) << 2 | ((y >> 2 & 1) | (q >> 2 & 1) << 1); return (float(r) + .5) / 64. - .5; }
// how much of the sun comes through the clouds: the gap you steer, and other gaps out over the forest
float sky(vec2 u) { vec2 r = (u - sun.xy) * vec2(1., 1.25); float n = noise(vec3(u * .045 - vec2(time * .25, 0.), time * .12)) * .7 + noise(vec3(u * .12 + time * .2, 3.)) * .3; float mine = smoothstep(9., -9., length(r) - sun.z + (n - .5) * 26.);
  float far = smoothstep(.92, 1.25, length((u - vec2(392., 196.)) / vec2(236., 156.))), gap = smoothstep(.50, .60, noise(vec3(u * .011 - vec2(time * .05, 0.), 7.)) * .7 + noise(vec3(u * .031 - vec2(time * .06, 0.), 1.)) * .3); return max(max(mine, gap * far * .9), all); }
void main() { ivec2 at = ivec2(gl_FragCoord.xy), wp = at + cam; vec4 a = texelFetch(G0, at, 0), b = texelFetch(G1, at, 0); vec2 px = (vec2(wp) + .5) * .5;
  float d = (floor(b.r * 255. + .5) * 256. + floor(b.g * 255. + .5)) * DSTEP + DMIN, k = floor(b.b * 255. + .5); int m = int(k) >> 3; float sh = mod(k, 8.) / 4., o = a.b * 12. - 6.; vec3 n = unfold(a.rg * 2. - 1.), p = vec3(px.x, d * S - px.y * C, px.y * S + d * C);
  float ndl = dot(n, L); bool soft = m <= 4; float lam = max(0., soft ? ndl * .72 + .28 : ndl), cl = mix(low, 1., sky(px));
  if (sh > 0. && m != 15) for (int i = 0; i < casters; i++) { vec3 A = ca[i].xyz, u = cb[i].xyz - A, w = p - A; float uu = dot(u, u) + .001, ul = dot(u, L), uw = dot(u, w), lw = dot(L, w), D = uu - ul * ul, s = clamp(D < .01 ? 0. : (uw - ul * lw) / D, 0., 1.), t = max(s * ul - lw, 0.); s = clamp((uw + t * ul) / uu, 0., 1.); t = max(s * ul - lw, 0.); float r = mix(ca[i].w, cb[i].w, s); if (t > r * .5 && length(w + L * t - u * s) < r * .9) { sh = 0.; break; } }
  float v, dit = bayer(wp);
  if (m == 7) { if (a.a > 0.) v = 3.4 + o + sh * cl; else { float w = sin(p.z * .9 + sin(p.x * .11 + time * .94) * 2. + time * 3.4) + sin(p.x * .33 - p.z * .5 - time * 2.3 + noise(vec3(p.xz * .1, 0.)) * 6.), hi = w > 1.55 ? 2.2 : w < -1.6 ? -.5 : 0.; v = 3.3 - o * 2.6 + sh * cl * 1.3 + hi * (.35 + sh * cl * .75) + (o < .12 ? 1.2 : 0.); } }
  else if (m == 15) v = 5.;
  else { float amb = (.115 + .13 * n.y + .05 * n.x) * (m == 5 ? 1.25 : 1.), k1 = m == 5 ? .78 : m == 0 ? .70 : m == 3 || m == 4 ? .80 : .74; if (m >= 8 && m != 13) { amb += .09; k1 = .66; } v = (amb + k1 * lam * sh * cl) * 7. + o * (.45 + .55 * sh * cl);
    if (m == 5 && vein > 0.) { vec3 q = (p - vec3(${I.HX.toFixed(1)}, ${I.G0.toFixed(3)}, ${I.HZ.toFixed(1)})) / ${I.K.toFixed(2)}; float c = thin(q * .045 + vec3(4., 0., 0.)), r = length(p - root); if (abs(q.x) < 125. && abs(q.z) < 150. && q.y > -4.) { float g = smoothstep(vein, vein - 22., r + noise(q * .1) * 14.); if (c < .032 * g) { m = 13; a.a = g * (1. - c * 14.); } } }
    if (m == 13) v = 1.6 + a.a * 5. + sin(time * 2.2 + p.x * .06 + p.z * .05) * .5; }
  col = vec4(texelFetch(ramp, ivec2(clamp(int(floor(v + dit * .95 + .5)), 0, 7), m), 0).rgb, 1.); }`;

const SHOW_FS = `#version 300 es
precision highp float; uniform sampler2D T; uniform vec2 out_, frac_; uniform float scale, dim; out vec4 col;
void main() { vec2 u = vec2(gl_FragCoord.x, out_.y - gl_FragCoord.y) / scale + frac_, f = floor(u), e = u - f, r = clamp(e * scale, 0., .5) + clamp((e - 1.) * scale + .5, 0., .5); col = vec4(texture(T, (f + r) / vec2(${MAXW}., ${MAXH}.)).rgb * dim, 1.); }`;

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null;
  const program = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); } gl.bindAttribLocation(p, 0, 'q'); gl.bindAttribLocation(p, 1, 'pos'); gl.bindAttribLocation(p, 2, 'mat'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); } return { p, u }; };
  const P = { world: program(QUAD, WORLD_FS), shape: program(QUAD, SHAPE_FS), point: program(POINT_VS, POINT_FS), light: program(QUAD, LIGHT_FS), show: program(QUAD, SHOW_FS) };
  const tex = (w, h, data, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (data instanceof Image) { gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); return t; };
  const fbo = (ts, depth) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); if (depth) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, MAXW, MAXH); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); } gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  const G0 = tex(MAXW, MAXH, null), G1 = tex(MAXW, MAXH, null), T = tex(MAXW, MAXH, null, gl.LINEAR), F = fbo([G0, G1], true), F2 = fbo([T]);
  const rp = new Uint8Array(16 * 8 * 4); RAMPS.forEach((r, j) => { for (let i = 0; i < 8; i++) { for (let c = 0; c < 3; c++) rp[(j * 8 + i) * 4 + c] = parseInt(r.substr(i * 6 + c * 2, 2), 16); rp[(j * 8 + i) * 4 + 3] = 255; } }); const ramp = tex(8, 16, rp);
  const quad = gl.createVertexArray(); gl.bindVertexArray(quad); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const MAXPT = 9000, pts = new Float32Array(MAXPT * 8), pv = gl.createVertexArray(), pb = gl.createBuffer(); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pts.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); }
  let np = 0, A, B; const bind = (i, t, l) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, i); };
  const fa = new Float32Array(MAXP * 4), fb = new Float32Array(MAXP * 4), fm = new Float32Array(MAXP * 4);
  return {
    gl, load: () => Promise.all([WORLD.a, WORLD.b].map(src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }))).then(([a, b]) => { A = tex(0, 0, a); B = tex(0, 0, b); delete WORLD.a; delete WORLD.b; }),
    // lit: 0 to 1; glow above 0 marks foam on water and light on GLOW
    point(x, y, z, m, o = 0, size = 1, lit = 1, glow = 0) { if (np >= MAXPT) return; pts.set([x, y, z, size, m, o, lit, glow], np++ * 8); },
    // f: camX, camY, scale, time, wind [x, z], sun [x, y, radius], all, vein, low, dim, shapes [{ parts, lit, stone, ... }], root
    frame(f) {
      const cw = canvas.width, ch = canvas.height, cx = Math.floor(f.camX), cy = Math.floor(f.camY), vw = Math.min(MAXW, Math.ceil(cw / f.scale) + 2), vh = Math.min(MAXH, Math.ceil(ch / f.scale) + 2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, F); gl.viewport(0, 0, vw, vh); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthFunc(gl.ALWAYS); gl.depthMask(true); gl.bindVertexArray(quad);
      let { p, u } = P.world; gl.useProgram(p); bind(0, A, u.A); bind(1, B, u.B); gl.uniform2i(u.cam, cx, cy); gl.uniform1f(u.time, f.time); gl.uniform2f(u.wind, ...f.wind); gl.uniform4f(u.box, 0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      ({ p, u } = P.shape); gl.useProgram(p); gl.uniform2i(u.cam, cx, cy);
      const cast = [];
      for (const s of f.shapes) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, d0 = 1e9, d1 = -1e9; const n = Math.min(MAXP, s.parts.length);
        s.parts.slice(0, n).forEach((q, i) => { const e = q.ball; fa.set([q.a[0], q.a[1], q.a[2], q.ra], i * 4); fb.set(e ? [...e, 0] : [q.b[0], q.b[1], q.b[2], q.rb], i * 4); fm.set([q.m, q.o || 0, e ? 1 : 0, 0], i * 4);
          for (const [v, r] of e ? [[q.a, Math.max(...e)]] : [[q.a, q.ra], [q.b, q.rb]]) { const X = v[0], Y = v[2] * S - v[1] * C, D = v[2] * C + v[1] * S, w = r + (s.stone ? 3 : 1); x0 = Math.min(x0, X - w); x1 = Math.max(x1, X + w); y0 = Math.min(y0, Y - w); y1 = Math.max(y1, Y + w); d0 = Math.min(d0, D - w); d1 = Math.max(d1, D + w); }
          if (!q.noShade) cast.push(e ? [[...q.a, Math.min(e[0], Math.max(e[1], 1.6) * 1.6)], [...q.a, Math.min(e[0], Math.max(e[1], 1.6) * 1.6)]] : [[...q.a, q.ra], [...q.b, q.rb]]); });
        const bx = [(x0 * 2 - cx) / vw, (y0 * 2 - cy) / vh, (x1 * 2 - cx) / vw, (y1 * 2 - cy) / vh]; if (bx[2] < 0 || bx[3] < 0 || bx[0] > 1 || bx[1] > 1) continue;
        gl.uniform4f(u.box, ...bx); gl.uniform1i(u.count, n); gl.uniform4fv(u.pa, fa); gl.uniform4fv(u.pb, fb); gl.uniform4fv(u.pm, fm); gl.uniform2f(u.deep, d1, d0); gl.uniform1f(u.lit, s.lit ?? 1); gl.uniform1f(u.warm, s.warm || 0); gl.uniform1f(u.blend, s.blend || .8); gl.uniform1i(u.stone, s.stone ? 1 : 0);
        gl.uniform4f(u.cutA, ...(s.cutN || [0, 0, 0]), s.cutN ? 1 : 0); gl.uniform4f(u.cutB, ...(s.cutP || [0, 0, 0]), s.rough ?? 1); gl.uniform3f(u.org, ...(s.org || [0, 0, 0])); gl.uniform4f(u.turn, Math.cos(s.turn || 0), Math.sin(s.turn || 0), s.seed || 0, 0); gl.uniform4f(u.nail, ...(s.nail || [0, 0, 0]), s.nail ? 1 : 0); gl.uniform4f(u.nailDir, ...(s.nailDir || [1, 0, 0]), 0);
        gl.uniform1f(u.ghost, 0); gl.depthFunc(gl.LESS); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (s.ghost) { gl.uniform1f(u.ghost, 1); gl.depthFunc(gl.GREATER); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      }
      if (np) { ({ p, u } = P.point); gl.useProgram(p); gl.depthFunc(gl.LEQUAL); gl.uniform2i(u.cam, cx, cy); gl.uniform2f(u.view, vw, vh); gl.bindVertexArray(pv); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pts, 0, np * 8); gl.drawArrays(gl.POINTS, 0, np); np = 0; }
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(quad); gl.bindFramebuffer(gl.FRAMEBUFFER, F2); ({ p, u } = P.light); gl.useProgram(p); bind(0, G0, u.G0); bind(1, G1, u.G1); bind(2, ramp, u.ramp); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2i(u.cam, cx, cy); gl.uniform1f(u.time, f.time); gl.uniform1f(u.all, f.all); gl.uniform1f(u.vein, f.vein); gl.uniform1f(u.low, f.low); gl.uniform4f(u.sun, ...f.sun, 0); gl.uniform3f(u.root, ...f.root);
      const big = cast.sort((a, b) => b[0][3] - a[0][3]).slice(0, MAXC), qa = new Float32Array(MAXC * 4), qb = new Float32Array(MAXC * 4); big.forEach((c, i) => { qa.set(c[0], i * 4); qb.set(c[1], i * 4); }); gl.uniform1i(u.casters, big.length); gl.uniform4fv(u.ca, qa); gl.uniform4fv(u.cb, qb); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); ({ p, u } = P.show); gl.useProgram(p); bind(0, T, u.T); gl.uniform4f(u.box, 0, 0, 1, 1); gl.uniform2f(u.out_, cw, ch); gl.uniform2f(u.frac_, f.camX - cx, f.camY - cy); gl.uniform1f(u.scale, f.scale); gl.uniform1f(u.dim, f.dim); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };
}
