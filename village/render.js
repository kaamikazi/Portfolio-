/* How the village is drawn: real 3D at a very low resolution, then enlarged with hard pixels.
   1 the sun's shadow map, 2 colour + normals + depth, 3 a pass that inks outlines, lights edges, lays mist and clouds, and grades.
   The camera is fixed at one angle and moves in whole pixels, so the picture never swims. */
import * as T from './three.module.min.js';
import { surfaces, sprites, mix, clamp } from './tex.js';

export const PITCH = 37 * Math.PI / 180, YAW = Math.PI / 4, LAMPS = 10;
const V = T.Vector3;
export const U = { uT: { value: 0 }, uW: { value: 0 }, uSun: { value: new V(-.42, .78, .52).normalize() }, uSunC: { value: new V() }, uSky: { value: new V() }, uLow: { value: new V() }, uEve: { value: 0 }, uL: { value: Array.from({ length: LAMPS }, () => new T.Vector4(0, -99, 0, 0)) }, uSh: { value: null }, uShM: { value: new T.Matrix4() }, uShT: { value: .001 }, uTex: { value: null }, uSpr: { value: null }, uHero: { value: new T.Vector4(0, -99, 0, 0) }, uClear: { value: 0 }, uGhost: { value: 0 }, uDark: { value: 0 } };

const COMMON = `
precision highp float; precision highp sampler2DArray;
uniform float uT, uW, uEve, uShT, uClear, uGhost, uDark; uniform vec3 uSun, uSunC, uSky, uLow; uniform vec4 uL[${LAMPS}], uHero; uniform highp sampler2D uSh; uniform mat4 uShM; uniform sampler2DArray uTex, uSpr;
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fb(vec2 p){ return vn(p)*.55 + vn(p*2.03+7.1)*.29 + vn(p*4.1+3.7)*.16; }
float bay(vec2 p){ ivec2 q = ivec2(p) & 3; int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.y*4+q.x]) + .5) / 16.; }`;

const LIGHT = `
float shade(vec3 P, vec3 N){ vec4 q = uShM * vec4(P + N * uShT * 26., 1.); vec3 s = q.xyz * .5 + .5; if (s.x < 0. || s.y < 0. || s.x > 1. || s.y > 1.) return 1.; float px = 1. / float(textureSize(uSh, 0).x), v = 0.; for (int i = 0; i < 4; i++) { vec2 o = (vec2(i & 1, i >> 1) - .5) * px * 1.3; v += step(s.z - .0011, texture(uSh, s.xy + o).r); } return v * .25; }
vec3 lit(vec3 c, vec3 N, vec3 P, float glow, float soft){
  float b = bay(gl_FragCoord.xy) - .5, nl = dot(N, uSun); float d = smoothstep(-.1 - soft * .5, .62 - soft * .1, nl); d = floor(d * 9. + .5 + b * .3) / 9.;
  float cl = smoothstep(.36, .6, fb(P.xz * .042 + vec2(uT * .011, -uT * .007)) + b * .012); float s = d * shade(P, N) * mix(.45, 1., cl);
  vec3 L = mix(uLow, uSky, N.y * .5 + .5) + uSunC * s;
  for (int i = 0; i < ${LAMPS}; i++) { vec3 q = uL[i].xyz - P; float r = dot(q, q), a = uL[i].w * (1. / (1. + r * .24)) * smoothstep(60., 6., r); if (a > .004) { a *= .45 + .55 * max(0., dot(N, normalize(q))); a = floor(a * 18. + .5 + b * .3) / 18.; L += vec3(1.12, .66, .3) * a; } }
  vec3 o = c * L; vec3 w = glow > .45 && glow < 1. ? vec3(1.05, .68, .30) * (.62 + c.g * .9) : c * vec3(1.35, 1.12, .8); return mix(o, w, clamp(glow * uEve, 0., 1.)); }`;

const VERT = `${COMMON}
#ifdef SPRITE
in vec4 iP; in vec3 iN, iC, iT; out vec3 vT;
#else
in vec3 color; in vec2 mat; flat out vec2 vM; 
#ifdef GROUND
in vec4 aW; out vec4 vG;
#endif
#endif
out vec3 vC, vN, vP; out vec2 vU; out vec3 vV;
void main(){
#ifdef SPRITE
  vec2 q = position.xy; vec3 P = iP.xyz; float s = iP.w, w = sin(uW * 1.7 + P.x * .5 + P.z * .4) * .6 + sin(uW * 3.1 + P.x * 1.3) * .4;
  if (iT.z > .5) { q.y += .5; P.xz += iT.y * w * q.y * s * vec2(.5, -.2); } else { P += iT.y * w * vec3(.5, .22, -.3); float a = (h21(P.xz + P.y) - .5) * 1.6 * step(iT.x, 1.5); q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; }
  vec4 v = viewMatrix * vec4(P, 1.); v.xy += q * s; vP = P + vec3(0., q.y * s * .5, 0.); vN = iN; vC = iC; vT = iT; vU = uv; vV = v.xyz; gl_Position = projectionMatrix * v;
#else
  vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vC = color; vU = uv; vM = mat;
#ifdef GROUND
  vG = aW;
#endif
  vec4 v = viewMatrix * w; vV = v.xyz; gl_Position = projectionMatrix * v;
#endif
}`;
const FRAG = `${COMMON}
#ifndef DEPTH
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; ${LIGHT}
#else
out vec4 oC;
#endif
in vec3 vC, vN, vP; in vec2 vU; in vec3 vV;
#ifdef SPRITE
in vec3 vT;
#else
flat in vec2 vM;
#ifdef GROUND
in vec4 vG;
#endif
#endif
void main(){
#if !defined(DEPTH) && !defined(GROUND) && !defined(WHOLE)
  if (uHero.w > .5 && vP.y > uHero.y + .95) { vec3 h = (viewMatrix * vec4(uHero.x, uHero.y + .7, uHero.z, 1.)).xyz; float r = length((vV.xy - h.xy) * vec2(1., .85)); if (vV.z > h.z + 1.1 && r < 1.6 && bay(gl_FragCoord.xy) > smoothstep(.9, 1.6, r) * 1.0) discard; }
#endif
#ifdef SPRITE
  vec4 t = texture(uSpr, vec3(vU, floor(vT.x + .5)));
#ifdef PUFF
  float al = floor(min(1., t.a * vN.x) * 6. + .5) / 6.; if (al < .05) discard;
#else
  if (t.a < .5) discard;
#endif
#ifndef DEPTH
#ifdef PUFF
  oC = vec4(vC * t.rgb * mix(vec3(1.02, .98, .96), vec3(.5, .47, .66), uEve * vN.y), al); oN = vec4(.5, .5, 1., al);
#else
  oC = vec4(lit(vC * t.rgb, normalize(vN), vP, 0., 1.), 1.); oN = vec4(normalize(vN) * .5 + .5, 0.);
#endif
#else
  oC = vec4(1.);
#endif
#else
#ifndef DEPTH
  vec3 N = normalize(vN);
#ifdef GROUND
  float n = vn(vP.xz * 2.7) * .6 + vn(vP.xz * 7.3) * .4, big = fb(vP.xz * .07 + 4.); vec2 g = vP.xz / 4.;
  vec3 grass = mix(vec3(.37, .45, .27), vec3(.56, .56, .30), smoothstep(.35, .68, big + (n - .5) * .16)); grass = mix(grass, vec3(.27, .37, .28), smoothstep(.52, .3, fb(vP.xz * .16 + 11.) + (n - .5) * .12) * .75); grass *= texture(uTex, vec3(g, 8.)).rgb * 2.;
  vec3 dirt = mix(vec3(.47, .33, .26), vec3(.61, .45, .33), smoothstep(.4, .7, vn(vP.xz * .5) + (n - .5) * .2)) * texture(uTex, vec3(g, 9.)).rgb * 2.; vec3 flag = vec3(.68, .54, .43) * texture(uTex, vec3(g * 1.1, 6.)).rgb * 2.;
  vec3 c = mix(grass, dirt, step(.5, vG.x + (n - .5) * .55)); c = mix(c, flag, step(.52, vG.y + (n - .5) * .5)); c = mix(c, vec3(.36, .27, .25) * texture(uTex, vec3(g * 1.7, 9.)).rgb * 2., step(.6, vG.z)); c = mix(c, vec3(.42, .37, .40) * texture(uTex, vec3(g * 1.4, 9.)).rgb * 2., step(.5, vG.w + (n - .5) * .4));
  float st = N.y + (n - .5) * .16; if (st < .78) { vec2 k = abs(N.x) > abs(N.z) ? vP.zy : vP.xy; c = mix(vec3(.42, .39, .47), vec3(.52, .48, .54), n) * texture(uTex, vec3(k / 4., 7.)).rgb * 2.; }
  oC = vec4(lit(c, N, vP, 0., .4), 1.); oN = vec4(N * .5 + .5, .35);
#else
  if (!gl_FrontFacing) N = -N; vec3 c = vC * texture(uTex, vec3(vU, floor(vM.x + .5))).rgb * 2.; oC = vec4(lit(c, N, vP, max(0., vM.y), 0.), 1.);
#ifdef GHOST
  if (bay(gl_FragCoord.xy) > uGhost * 1.02 - .26 * smoothstep(.5, 1., sin(uT * 1.6 + vP.y * 3.))) discard; oC = vec4((vC * vec3(1.12, .98, .92) + vec3(.05, .01, .02)) * (.55 + .62 * clamp(dot(N, normalize(vec3(.35, .75, .8))), 0., 1.)), 1.); oN = vec4(N * .5 + .5, .6);
#elif defined(WHOLE)
  oN = vec4(N * .5 + .5, .6);
#else
  oN = vec4(N * .5 + .5, vM.y < 0. ? 0. : 1.);
#endif
#endif
#else
  oC = vec4(1.);
#endif
#endif
}`;
const WVERT = `${COMMON}
in vec3 aF; out vec3 vP, vF, vN; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vF = aF; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
// aF: how deep, how steep it falls, how fast it runs
const WFRAG = `${COMMON}
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; ${LIGHT}
in vec3 vP, vF, vN; void main(){
  float run = vF.z, fall = vF.y;
#ifdef SLANT
  vec2 p = vec2(vP.x - vP.z, vP.x + vP.z) * .7071;
#else
  vec2 p = vP.xz;
#endif
  float t = floor(uT * 10.) / 10.; vec2 q = vec2(p.x * 1.3, p.y * .42 - t * run * 1.1);
  float a = fb(q + fb(p * .5 + t * .1) * .7), r = fb(p * .55 + vec2(t * .12, -t * .09)), k = mix(r, a, run * .8);
  vec3 c = mix(vec3(.17, .32, .50), vec3(.30, .52, .69), smoothstep(.3, .72, k)); c = mix(vec3(.30, .55, .62), c, smoothstep(.05, .9, vF.x)); c = mix(c, vec3(.13, .23, .46), smoothstep(1.2, 2.4, vF.x) * .4);
  float streak = step(.67 - run * .05, vn(vec2(p.x * 2.6, p.y * .7 - t * run * 1.6) + a)); c = mix(c, vec3(.60, .80, .92), streak * (.25 + run * .45)); float gl = step(.8, vn(p * 3. + t * .7) * vn(p * 1.1 - t * .3) * 1.5); c = mix(c, vec3(.75, .88, .96), gl * .7 * (1. - run));
  float edge = vF.x + (vn(p * 2.2 + vec2(0., -t * .6)) - .5) * .5 + sin(t * 1.3 + p.x) * .05; float foam = step(edge, .2); foam = max(foam, step(edge, .46) * step(.62, vn(p * 4. - t * .4)));
  float w = vn(vec2(p.x * 3.4, vP.y * .35 + p.y * .2 + t * 3.6)) * .6 + vn(vec2(p.x * 9., vP.y * .8 + t * 5.)) * .4; c = mix(c, mix(vec3(.33, .58, .82), vec3(.93, .97, 1.), step(.44, w)), step(.3, fall)); foam = max(foam, step(.5, fall < .3 ? fall * 3.2 + (vn(p * 3. + vec2(0., -t * 2.)) - .5) : 0.)); c = mix(c, vec3(.93, .96, 1.), foam);
  vec3 L = lit(vec3(1.), vec3(0., 1., 0.), vP, 0., 0.); c = mix(c, (c - .06) * vec3(.42, .50, .62), uDark); oC = vec4(c * mix(L, vec3(1.), .12), 1.); oN = vec4(.5, 1., .5, 0.); }`;
const POST = `${COMMON}
out vec4 o; in vec2 vUv; uniform sampler2D tC, tN; uniform highp sampler2D tD; uniform vec2 uRes, uClip; uniform float uPx, uFar, uFade; uniform vec3 uCam, uR, uUp, uF; uniform vec4 uMid; uniform vec2 uRim; uniform float uHigh; uniform vec3 uTint; 
float dp(ivec2 p){ return uClip.x + texelFetch(tD, clamp(p, ivec2(0), ivec2(uRes) - 1), 0).r * (uClip.y - uClip.x); }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = texelFetch(tC, p, 0).rgb; vec4 n = texelFetch(tN, p, 0); float d = dp(p), l = dp(p - ivec2(1,0)), r = dp(p + ivec2(1,0)), b = dp(p - ivec2(0,1)), t = dp(p + ivec2(0,1)); vec3 N = n.xyz * 2. - 1.;
  float e = max(l + r - 2. * d, b + t - 2. * d), th = .16 + uPx * 2.4, near = smoothstep(.17, .05, uPx); if (n.a > .5 && n.a < .7) c = mix(c, c * vec3(.55, .46, .56), smoothstep(th, th * 2.2, e) * .75);
  else if (n.a > .5) { float ink = smoothstep(th, th * 2.2, e); c = mix(c, c * vec3(.42, .34, .46), ink * mix(.35, .85, near));
    vec4 nr = texelFetch(tN, p + ivec2(1,0), 0), nb = texelFetch(tN, p - ivec2(0,1), 0), nl = texelFetch(tN, p - ivec2(1,0), 0); float hi = 0.; if (abs(b - d) < th && nb.a > .5) hi = max(hi, step(.35, distance(nb.xyz * 2. - 1., N)) * step(nb.y, n.y)); if (abs(r - d) < th && nr.a > .5) hi = max(hi, step(.35, distance(nr.xyz * 2. - 1., N)) * step(nr.x, n.x) * .7); c = mix(c, c * 1.34 + .025, hi * near * (1. - ink)); }
  else if (n.a > .2) c = mix(c, c * vec3(.5, .42, .55), smoothstep(th * 2., th * 4., e) * .6);
  vec2 s = (gl_FragCoord.xy - uRes * .5) * uPx; vec3 O = uCam + uR * s.x + uUp * s.y, G = O + uF * d; bool sky = texelFetch(tD, p, 0).r > .9999; float by = bay(gl_FragCoord.xy) - .5;
  for (int i = 0; i < ${LAMPS}; i++) { if (uL[i].w < .02) continue; vec3 q = uL[i].xyz - O; if (dot(q, uF) > d + 1.4) continue; vec2 z = vec2(dot(q, uR), dot(q, uUp)) - vec2(0.); float g = exp(-length(z) * 1.5) * uL[i].w * uEve; c += vec3(1., .55, .2) * floor(g * 9. + .5 + by * .3) / 9. * .5; }
  // mist lying in the valley, then clouds at a height the camera looks down through
  vec3 mist = mix(vec3(.70, .72, .80), vec3(.27, .27, .46), uEve), cloud = mix(vec3(.90, .90, .95), vec3(.36, .35, .56), uEve), under = mix(vec3(.55, .57, .69), vec3(.17, .17, .33), uEve); mist *= uTint;
  float rim = smoothstep(uRim.x, uRim.y, max(abs(G.x), abs(G.z))), m = smoothstep(.45, .85, fb(G.xz * .05 + vec2(-uT * .03, uT * .018))) * (.10 + .30 * uFar) + rim * .75; if (sky) { c = under * uTint; m = 0.; } c = mix(c, mist, clamp(floor((m + by * .012) * 40. + .5) / 40., 0., .9));
  float k = (uHigh - O.y) / uF.y; if (k > 0. && (sky || k < d)) { vec2 C = (O + uF * k).xz, w = vec2(uT * .016, -uT * .01); float q = fb(C * .042 + w) + .35 * (fb(C * .16 + w * 2.) - .5), out_ = smoothstep(uMid.z, uMid.w, length(C - uMid.xy)), on = max(out_ * (.35 + .65 * uFar), 0.) + uFade; float v = q - mix(1.02, .30, clamp(on, 0., 1.)); if (v > 0.) { float lt = fb((C + vec2(-2.2, 2.6)) * .042 + w) + .35 * (fb((C + vec2(-2.2, 2.6)) * .16 + w * 2.) - .5); vec3 cc = uTint * mix(under, cloud, clamp(floor((.55 + (q - lt) * 5. + v * .9) * 6. + by * .3) / 6., 0., 1.)); c = mix(c, cc, clamp(floor(v * 34. + 1.5) / 5., 0., .97)); } }
  // grade: violet darks, warm lights, a soft corner
  float y = dot(c, vec3(.3, .59, .11)); c = mix(vec3(y), c, .93); c += mix(vec3(.022, .004, .045), vec3(.02, .008, -.02), smoothstep(.1, .75, y)); c = mix(c, c * c * (3. - 2. * c), .14); vec2 q2 = vUv - .5; c *= 1. - dot(q2, q2) * .42; o = vec4(c, 1.); }`;

export class View {
  constructor(canvas) { this.canvas = canvas; const g = this.gl = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false }); g.outputColorSpace = T.LinearSRGBColorSpace; g.toneMapping = T.NoToneMapping; g.autoClear = false; g.setPixelRatio(1); U.uTex.value = surfaces(); U.uSpr.value = sprites();
    this.scene = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 400); const c = Math.cos(PITCH), s = Math.sin(PITCH), q = Math.SQRT1_2; this.f = new V(-c * q, -s, -c * q); this.r = new V(q, 0, -q); this.u = new V().crossVectors(this.r, this.f);
    this.sun = new T.OrthographicCamera(-1, 1, 1, -1, 1, 260); const S = 2048; this.sh = new T.WebGLRenderTarget(S, S, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.sh.depthTexture = new T.DepthTexture(S, S, T.UnsignedIntType); U.uSh.value = this.sh.depthTexture;
    this.rt = new T.WebGLRenderTarget(4, 4, { count: 2, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.rt.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
    const P = this.pu = { tC: { value: this.rt.textures[0] }, tN: { value: this.rt.textures[1] }, tD: { value: this.rt.depthTexture }, uRes: { value: new T.Vector2() }, uClip: { value: new T.Vector2(1, 400) }, uPx: { value: .05 }, uFar: { value: 0 }, uFade: { value: 0 }, uMid: { value: new T.Vector4(20, 25, 43, 72) }, uRim: { value: new T.Vector2(43, 64) }, uHigh: { value: 18 }, uTint: { value: new T.Vector3(1, 1, 1) }, uCam: { value: new V() }, uR: { value: this.r }, uUp: { value: this.u }, uF: { value: this.f } };
    this.post = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: { ...U, ...P }, vertexShader: 'out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: POST, depthTest: false, depthWrite: false })); this.post.frustumCulled = false; this.ps = new T.Scene(); this.ps.add(this.post); this.clear = new T.Color(.5, .5, .6); }
  mat(defines = {}, side = T.DoubleSide) { const o = d => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, vertexShader: VERT, fragmentShader: FRAG, defines: { ...defines, ...d }, side }); const m = o({}); if (defines.PUFF) Object.assign(m, { transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }); m.userData.depth = o({ DEPTH: 1 }); return m; }
  water(defines = {}) { return new T.ShaderMaterial({ defines, glslVersion: T.GLSL3, uniforms: U, vertexShader: WVERT, fragmentShader: WFRAG, side: T.DoubleSide }); }
  size(tall) { const W = innerWidth, H = innerHeight, d = devicePixelRatio || 1; const k = Math.max(1, Math.round(Math.sqrt(W * d * H * d / (this.slow ? 170000 : 285000)))) / d; this.k = k; this.w = Math.ceil(W / k) + 2; this.h = Math.ceil(H / k) + 2; this.gl.setSize(this.w, this.h, false); this.rt.setSize(this.w, this.h); this.canvas.style.width = this.w * k + 'px'; this.canvas.style.height = this.h * k + 'px'; this.pu.uRes.value.set(this.w, this.h); }
  // look at a point with so many metres from top to bottom
  look(x, y, z, tall) { const px = this.px = tall / (this.h - 2), t = new V(x, y, z), a = t.dot(this.r), b = t.dot(this.u), A = Math.round(a / px), B = Math.round(b / px), fx = a / px - A, fy = b / px - B; this.at = t; const c = this.cam; c.position.copy(this.r).multiplyScalar(A * px).addScaledVector(this.u, B * px).addScaledVector(this.f, t.dot(this.f) - 150); c.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(this.r, this.u, this.f.clone().negate())); c.left = -this.w * px / 2; c.right = -c.left; c.top = this.h * px / 2; c.bottom = -c.top; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.canvas.style.transform = `translate(${(-1 - fx) * this.k}px,${(-1 + fy) * this.k}px)`; this.pu.uCam.value.copy(c.position); this.pu.uPx.value = px; this.tall = tall; }
  screen(x, y, z) { const v = new V(x, y, z).project(this.cam); return [(v.x * .5 + .5) * this.w * this.k - this.k, (.5 - v.y * .5) * this.h * this.k - this.k]; }
  ray(X, Y) { const nx = (X + this.k) / (this.w * this.k) * 2 - 1, ny = 1 - (Y + this.k) / (this.h * this.k) * 2; return [this.cam.position.clone().addScaledVector(this.r, nx * this.cam.right).addScaledVector(this.u, ny * this.cam.top), this.f]; }
  draw() { const g = this.gl; if (!this.slow || !(this.n = (this.n + 1 || 1) % 3) || this.was !== this.tall) this.shadow(); this.was = this.tall;
    g.setRenderTarget(this.rt); g.setClearColor(this.clear, 1); g.clear(); g.render(this.scene, this.cam); g.setRenderTarget(null); g.render(this.ps, this.cam); }
  shadow() { const g = this.gl, s = this.sun, reach = clamp(Math.max(this.tall / Math.sin(PITCH) * .62, this.tall * this.w / this.h * .62) + 7, 12, 92), px = reach * 2 / 2048; // the sun's box follows the view in whole shadow pixels
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(U.uSun.value, new V(), new V(0, 1, 0))), X = new V(1, 0, 0).applyQuaternion(q), Y = new V(0, 1, 0).applyQuaternion(q), a = Math.round(this.at.dot(X) / px) * px, b = Math.round(this.at.dot(Y) / px) * px; s.position.copy(X).multiplyScalar(a).addScaledVector(Y, b).addScaledVector(U.uSun.value, this.at.dot(U.uSun.value) + 130); s.quaternion.copy(q); s.left = s.bottom = -reach; s.right = s.top = reach; s.updateProjectionMatrix(); s.updateMatrixWorld(); U.uShM.value.multiplyMatrices(s.projectionMatrix, s.matrixWorldInverse); U.uShT.value = px;
    const back = []; this.scene.traverse(o => { if (!o.isMesh) return; const d = o.material.userData.depth; if (d && !o.userData.flat) { back.push([o, o.material]); o.material = d; } else if (o.visible) { back.push([o, null]); o.visible = false; } }); U.uSh.value = null; g.setRenderTarget(this.sh); g.clear(); g.render(this.scene, s); U.uSh.value = this.sh.depthTexture; for (const [o, m] of back) if (m) o.material = m; else o.visible = true; }
  // any light at all: how much of the lamps, then the sky's, the ground's and the sun's colour
  light(e, sky, low, sun) { U.uEve.value = e; U.uSky.value.set(...sky); U.uLow.value.set(...low); U.uSunC.value.set(...sun); }
  // day to evening
  hour(e) { const m = (a, b, u) => u.value.set(...a.map((v, i) => mix(v, b[i], e))); U.uEve.value = e; m([.64, .62, .74], [.27, .29, .52], U.uSky); m([.54, .48, .56], [.22, .19, .36], U.uLow); m([.70, .58, .36], [.20, .13, .16], U.uSunC); }
}
