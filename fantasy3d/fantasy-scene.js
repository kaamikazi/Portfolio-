/* <fantasy-scene>: six fantasy worlds in 3D.
   scene="isles"   which one to show first (isles, hoard, whale, tree, knight, gate)
   minutes="3"     move on to the next one every few minutes; leave it out to stay on one
   Anything inside the tag sits on top of the picture. The page can read --cover-bg, --cover-ink and --cover-accent.
   A still picture shows while a scene is being built, and stays if the browser cannot draw 3D ('scenefail' says so). */
import { T, Lens, clamp } from './kit.js';
import { SCENES } from './scenes.js';
// id, name, a line about it, page background, page text, accent
const LIST = [
  ['isles', 'Islands above the clouds', 'A castle on a rock that forgot to fall, and an airship passing by.', '1c3a66', 'fdf3e2', 'ffc46a'],
  ['hoard', 'The dragon’s gold', 'You came for one small cup. It has already opened an eye.', '2c1418', 'ffeccc', 'ffb648'],
  ['whale', 'The whale that carries a village', 'It crosses the bay once a year. The lighthouse stays lit for it.', '0e1844', 'e9efff', 'ffc870'],
  ['tree', 'The lantern tree', 'Somebody lives behind every little window.', '0c2e30', 'eafbe6', 'ffc862'],
  ['knight', 'The knight who stayed on watch', 'He knelt to rest for a moment. The forest grew up around him.', '1f3d2c', 'f8f5dc', 'f4c860'],
  ['gate', 'A door into summer', 'Snow on this side, warm grass on the other. The stag knew the way.', '141f52', 'eef2ff', 'ffc470']
].map(([id, name, about, ...page]) => ({ id, name, about, page })), wait = ms => new Promise(ok => setTimeout(ok, ms)), HERE = new URL('.', import.meta.url).href;

class FantasyScene extends HTMLElement {
  static scenes = LIST; static get observedAttributes() { return ['minutes', 'scene']; }
  connectedCallback() {
    this.live = true; if (this.root) { this.loop(); return; }
    this.root = this.attachShadow({ mode: 'open' }); this.root.innerHTML = `<style>:host{display:block;position:relative;overflow:hidden;height:min(56.25vw,82vh);background:var(--cover-bg,#111);color:var(--cover-ink,#fff)}canvas,img{position:absolute;inset:0;width:100%;height:100%}img{object-fit:cover}canvas{opacity:0;transition:opacity .8s;touch-action:pan-y}canvas.on{opacity:1}div{position:relative;z-index:1;height:100%;pointer-events:none}::slotted(*){pointer-events:auto}div.text{background:linear-gradient(90deg,color-mix(in srgb,var(--cover-bg,#111) 80%,transparent),transparent 52%)}@media(max-width:700px){div.text{background:linear-gradient(0deg,color-mix(in srgb,var(--cover-bg,#111) 92%,transparent),transparent 62%)}}</style><img alt="" hidden><canvas role="img"></canvas><div><slot></slot></div>`;
    const box = this.root.querySelector('div'), mark = () => box.classList.toggle('text', !!this.textContent.trim()); this.root.querySelector('slot').addEventListener('slotchange', mark); mark();
    this.cv = this.root.querySelector('canvas'); this.poster(this.due); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.seen = true; this.base = performance.now() - Math.random() * 6e4; this.aim = [0, 0]; this.lean = [0, 0]; this.scale = 1; this.beat = 0; this.touch = matchMedia('(pointer: coarse)').matches;
    this.onmove = e => { const r = this.getBoundingClientRect(); if (e.pointerType === 'touch' ? e.composedPath().includes(this) : e.clientY < r.bottom) this.aim = [clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1)]; };
    new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; }).observe(this); new ResizeObserver(() => { this.sized = false; }).observe(this);
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); this.cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.sized = false; this.cover = null; this.coming = null; }); this.loop();
  }
  disconnectedCallback() { this.live = false; removeEventListener('pointermove', this.onmove); this.run = null; this.coming = null; this.clear(); this.lens?.dispose(); this.gl?.dispose(); this.gl = this.lens = null; this.cover = null; this.root.querySelector('canvas').classList.remove('on'); }
  attributeChangedCallback(n) { if (n === 'scene') this.want = null; this.since = null; }
  clear() { this.now?.K.dispose(); this.now = null; }
  // the next cover is put together a piece at a time while this one is still playing
  build(c) { const b = this.coming = { id: c.id }; b.done = (async () => { const s = await SCENES[c.id](this.touch || this.clientWidth < 700 ? .5 : 1); s.cam = new T.PerspectiveCamera(s.fov, 1, .1, 2500); if (this.coming === b && this.gl) await Promise.race([this.gl.compileAsync(s.K.scene, s.cam), wait(6000)]); if (this.coming !== b) s.K.dispose(); else b.scene = s; })().catch(e => { b.error = e; }); }
  get ms() { return Math.max(.05, parseFloat(this.getAttribute('minutes')) || 0) * 60000; }
  // with minutes set, the clock decides which scene is up, starting from the chosen one
  get due() { this.want ??= Math.max(0, LIST.findIndex(c => c.id === this.getAttribute('scene'))); if (!this.hasAttribute('minutes')) return LIST[this.want]; this.since ??= Date.now(); return LIST[(this.want + Math.floor((Date.now() - this.since) / this.ms)) % LIST.length]; }
  show(id) { const i = LIST.findIndex(c => c.id === id); if (i < 0) return; this.want = i; this.since = Date.now(); this.poster(LIST[i]); if (this.failed) this.tell(LIST[i]); else if (LIST[i].id !== this.cover?.id) this.cv.classList.remove('on'); else if (!this.coming) this.cv.classList.add('on'); }
  poster(c) { const m = this.root.querySelector('img'); m.src = HERE + 'stills/' + c.id + '.jpg'; m.hidden = false; }
  tell(c, early) { if (!early) this.cover = c; const s = document.documentElement.style; ['bg', 'ink', 'accent'].forEach((k, i) => s.setProperty('--cover-' + k, '#' + c.page[i])); this.cv.setAttribute('aria-label', c.name + '. ' + c.about); this.dispatchEvent(new CustomEvent('scenechange', { bubbles: true, detail: c })); }
  fail(e) { if (e) console.error(e); this.failed = true; this.cv.classList.remove('on'); this.poster(this.due); setTimeout(() => { this.tell(this.due); this.dispatchEvent(new CustomEvent('scenefail', { bubbles: true })); }); }
  next(by = 1) { this.show(LIST[(LIST.indexOf(this.due) + by + LIST.length) % LIST.length].id); }
  fit() { const w = Math.max(2, this.clientWidth), h = Math.max(2, this.clientHeight), most = this.touch ? 1.1e6 : 2.6e6, r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / w / h)) * this.scale; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.lens.size(Math.max(2, Math.floor(w * r)), Math.max(2, Math.floor(h * r))); this.sized = true; }
  // the subject sits right of centre on a wide cover, and above the title on a narrow one
  draw(t) { const { K, eye, at, fov, look, cam } = this.now, a = this.clientWidth / Math.max(1, this.clientHeight), wide = clamp((a - 1) / 1.4), P = cam.projectionMatrix.elements, far = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]); const wideView = Math.min(1.75, Math.max(1, 1.3 / a)); this.lean = this.lean.map((v, i) => v + (this.aim[i] - v) * .04); const dx = Math.sin(t * .11) * .045 + this.lean[0] * .075, dy = Math.sin(t * .083 + 1) * .014 - this.lean[1] * .022, dz = Math.sin(t * .067 + 2) * .05;
    cam.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * wideView) * 180 / Math.PI; cam.aspect = a; cam.position.set(eye[0] + dx * far, Math.max(eye[1] + dy * far, eye[1] - .3), eye[2] - dz * far); cam.lookAt(at[0], at[1], at[2]); cam.updateProjectionMatrix(); if (this.root.querySelector('.text')) { P[8] = -.3 * wide; P[9] = -.3 * (1 - wide); } cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
    K.U.px.value = 2 * Math.tan(cam.fov * Math.PI / 360) / this.lens.a.height; K.U.time.value = t; for (const f of K.tick) f(t); K.inv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); if (!(this.beat++ % (this.touch || this.scale < .7 ? 2 : 1))) K.shadows(this.gl); K.reflect(this.gl, cam, this.lens.a.width, this.lens.a.height); this.lens.draw(K.scene, cam, look, t); }
  async loop() {
    const run = this.run = {}, mine = () => this.live && this.run === run, frame = () => new Promise(ok => { const id = requestAnimationFrame(() => { clearTimeout(k); ok(); }), k = setTimeout(() => { cancelAnimationFrame(id); ok(); }, 500); });
    try { this.gl = new T.WebGLRenderer({ canvas: this.cv, antialias: false, alpha: false }); this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.lens = new Lens(this.gl, this.touch ? 2 : 4); } catch { this.fail(); return; }
    addEventListener('pointermove', this.onmove, { passive: true }); let last = 0, slow = 16, n = 0;
    while (mine()) {
      const c = this.due;
      if (this.lost) { await wait(400); continue; }
      // the choice changed while another scene was being built: drop that one
      if (this.coming && this.coming.id !== c.id) { this.coming.scene?.K.dispose(); this.coming = null; if (this.now && this.cover?.id === c.id) this.cv.classList.add('on'); }
      if (c.id !== this.cover?.id && this.coming?.id !== c.id) { this.poster(c); this.cv.classList.remove('on'); this.build(c); }
      const b = this.coming; if (!this.now && b && !b.scene && !b.error) { await wait(50); continue; }
      if (b && (b.scene || b.error)) {
        if (this.now) { this.cv.classList.remove('on'); await wait(this.still ? 0 : 800); if (!mine()) { b.scene?.K.dispose(); return; } if (this.due.id !== b.id) continue; this.clear(); } if (!mine() || this.coming !== b) { b.scene?.K.dispose(); continue; }
        this.coming = null; const c = LIST.find(c => c.id === b.id); try { if (b.error) throw b.error; this.now = b.scene; this.beat = 0; this.fit(); this.draw(this.still ? 14 : (performance.now() - this.base) / 1000); } catch (e) { this.fail(e); return; }
        this.tell(c); this.cv.classList.add('on'); n = 0; last = 0;
      } else if (this.now && this.seen && !document.hidden && !this.paused && (!this.still || !this.sized)) {
        if (!this.sized) this.fit(); const t = performance.now(); this.draw(this.still ? 14 : (t - this.base) / 1000);
        // a slow device gets a slightly softer picture instead of a jerky one
        if (last && t - last < 3000) { slow += (Math.min(t - last, 500) - slow) * .06; if ((++n > 50 && slow > 26) || (n > 6 && slow > 90)) { if (this.scale > .45) { this.scale *= slow > 90 ? .67 : .82; this.sized = false; } else this.now.K.thin(); n = 0; slow = 16; } } last = t;
      } else last = 0;
      if (this.still || !this.seen || document.hidden || this.paused) await wait(300); else await frame();
    }
  }
}
customElements.define('fantasy-scene', FantasyScene);
