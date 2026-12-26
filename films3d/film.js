/* Turns a 3D scene into film frames. Every frame is drawn several times with the camera nudged by less than a pixel and
   the clock moved on a little, then averaged: that gives clean edges and real motion blur. Each pass also sits one whole
   pixel over and is lined up again afterwards, because bumps on a surface are worked out for blocks of 2 by 2 pixels.
   Films loop. Big things move on whole turns of the loop; drifting things (grass, dust, mist) are cross-faded at the join. */
import { T, Lens, TAU } from '../fantasy3d/kit.js';
export const FPS = 24;
const FS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = i / b | 0) { f /= b; r += f * (i % b); } return r; };
export class Film {
  constructor(W, H, sub = 4) {
    Object.assign(this, { W, H, sub }); const gl = this.gl = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.outputColorSpace = T.LinearSRGBColorSpace; gl.setPixelRatio(1); gl.setSize(W, H, false);
    const L = this.lens = new Lens(gl, 0); L.a.depthBuffer = true; L.size(W, H); const rt = type => new T.WebGLRenderTarget(W, H, { type, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); this.one = rt(T.HalfFloatType); this.sum = rt(T.HalfFloatType);
    const u = v => ({ value: v }), mk = (f, un, o) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: f, uniforms: un, depthTest: false, depthWrite: false, ...o });
    this.add = mk('varying vec2 u;uniform sampler2D s;uniform float w;uniform vec2 o;void main(){gl_FragColor=vec4(texture2D(s,u-o).rgb*w,1.);}', { s: u(null), w: u(1), o: u(new T.Vector2()) }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
    this.out = mk('varying vec2 u;uniform sampler2D s;uniform vec2 px;uniform float t;void main(){vec3 c=texture2D(s,u).rgb,y=(texture2D(s,u+vec2(px.x,0.)).rgb+texture2D(s,u-vec2(px.x,0.)).rgb+texture2D(s,u+vec2(0.,px.y)).rgb+texture2D(s,u-vec2(0.,px.y)).rgb)*.25;c+=clamp(c-y,-.08,.08)*.35;c+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.008;gl_FragColor=vec4(c,1.);}', { s: u(null), px: u(new T.Vector2(1 / W, 1 / H)), t: u(0) });
    L.nook.fragmentShader = L.nook.fragmentShader.replace('vec3 at(vec2 u){', 'vec3 at(vec2 u){u=(floor(u/px+.25)+.5)*px;'); // read depth from the middle of a pixel, never from the line between two
    const pass = L.pass.bind(L); this.raw = pass; L.pass = (m, to) => pass(m, to || this.one);
    // solid things are laid down as plain depth first, so the costly surfaces are only worked out where they can be seen
    const render = gl.render.bind(gl); gl.render = (sc, cam) => { if (sc !== this.s?.K.scene || gl.getRenderTarget() !== L.a) return render(sc, cam); const hid = [], list = this.solids; sc.traverse(o => { if (o.isMesh && o.visible && !list.has(o)) { o.visible = false; hid.push(o); } }); for (const [o, m] of list) { o.mat0 = o.material; o.material = m; } render(sc, cam); for (const [o] of list) o.material = o.mat0; for (const o of hid) o.visible = true; gl.autoClear = false; render(sc, cam); gl.autoClear = true; };
  }
  async load(name) {
    const s = this.s = await (await import('./' + name + '.js')).default(1); this.cam = new T.PerspectiveCamera(40, this.W / this.H, .1, 3000); this.N = Math.round(s.T * FPS); this.solids = new Map(); const made = new Map(), K = s.K;
    K.scene.traverse(o => { const m = o.material; if (!o.isMesh || m.transparent || m.defines?.CLOTH || !m.vertexShader.includes('attribute vec3 color,ex')) return; if (!made.has(m)) made.set(m, new T.ShaderMaterial({ vertexShader: m.vertexShader, fragmentShader: 'void main(){gl_FragColor=vec4(0.,0.,0.,1.);}', uniforms: m.uniforms, defines: m.defines, side: m.side, colorWrite: false })); this.solids.set(o, made.get(m)); });
    return this.N;
  }
  frame(i, sub = this.sub, shutter = this.s.shutter ?? .55) {
    const { gl, lens, cam, s, W, H } = this, K = s.K; gl.setRenderTarget(this.sum); gl.setClearColor(0, 0); gl.clear();
    for (let k = 0; k < sub; k++) {
      const t = (i + (sub > 1 ? (k + .5) / sub * shutter : 0)) / FPS, v = s.view((t / s.T) % 1 * TAU, t); cam.fov = v.fov; cam.position.set(...v.eye); cam.up.set(Math.sin(v.roll || 0), Math.cos(v.roll || 0), 0); cam.lookAt(...v.at); cam.updateProjectionMatrix(); const P = cam.projectionMatrix.elements; const ox = k & 1, oy = k >> 1 & 1; if (sub > 1) { P[8] += ((halton(k + 1, 2) - .5) * 1.25 + ox) * 2 / W; P[9] += ((halton(k + 1, 3) - .5) * 1.25 + oy) * 2 / H; } this.add.uniforms.o.value.set(ox / W, oy / H); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
      K.U.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) / H; K.U.time.value = t + (s.t0 || 0); for (const f of K.tick) f(t, cam); K.inv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); if (!k || s.moving) K.shadows(gl); K.reflect(gl, cam, W, H); lens.draw(K.scene, cam, s.look, t);
      this.add.uniforms.s.value = this.one.texture; this.add.uniforms.w.value = 1 / sub; gl.autoClear = false; this.raw(this.add, this.sum); gl.autoClear = true;
    }
    this.out.uniforms.s.value = this.sum.texture; this.out.uniforms.t.value = i % 97; this.raw(this.out, null); return gl.domElement;
  }
  shot(i, sub, q = .97) { return this.frame(i, sub).toDataURL('image/jpeg', q); }
}
