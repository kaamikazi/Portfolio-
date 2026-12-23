/* <scene-cover>: the 3D covers, one at a time, moving on every few minutes. It works just like <pixel-cover>.
   minutes="3"            how long each cover stays
   themes="wind moon"     which worlds to use (wind, gild, moon, wall); leave it out for all four
   Anything inside the tag sits on top of the art. The page can read --cover-bg, --cover-ink and --cover-accent.
   If the browser cannot draw 3D, the tag sends a 'coverfail' event. */
import { T, Lens, clamp } from './kit.js';
import { SCENES } from './scenes.js';
// id, name, page background, page text, accent
const LIST = [
  ['wind-1', 'Red sun field', '2a1130', 'ffe9c8', 'ff7a45'],
  ['wind-2', 'The golden grove', '23423e', 'fff6d8', 'fbc934'],
  ['wind-3', 'Duel by moonlight', '0c1534', 'e4eef0', 'ee4a40'],
  ['gild-1', 'The tree of light', '1c2826', 'fff3c4', 'f3c03c'],
  ['gild-2', 'Storm castle', '0e161c', 'e0e4d0', 'ffb84a'],
  ['gild-3', 'City under false stars', '0b0a30', 'ece4fa', 'd49ce0'],
  ['moon-1', 'Hunter’s moon', '140e1c', 'f8dcb8', 'e08848'],
  ['moon-2', 'The lamp bridge', '0e1622', 'dce8e0', 'ffc46a'],
  ['moon-3', 'The white garden', '1e2036', 'f8f0e4', 'ffc878'],
  ['wall-1', 'Over the wall', '3c1e2a', 'fff0c4', 'f0b06e'],
  ['wall-2', 'Forest of giants', '1c3a34', 'fbfad8', 'b4c474'],
  ['wall-3', 'Signal flares', '24406a', 'fff4d8', 'ffb49a']
].map(([id, name, ...page]) => ({ id, world: id.slice(0, 4), name, page })), order = [0, 1, 2].flatMap(k => ['wind', 'gild', 'moon', 'wall'].map(w => LIST.find(c => c.id === w + '-' + (k + 1)))), wait = ms => new Promise(ok => setTimeout(ok, ms));

class SceneCover extends HTMLElement {
  static covers = order; static get observedAttributes() { return ['minutes', 'themes']; }
  connectedCallback() {
    this.live = true; if (this.root) { this.loop(); return; }
    this.root = this.attachShadow({ mode: 'open' }); this.root.innerHTML = `<style>:host{display:block;position:relative;overflow:hidden;height:clamp(260px,37.5vw,720px);background:var(--cover-bg,#111);color:var(--cover-ink,#fff)}canvas{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .8s}canvas.on{opacity:1}div{position:relative;z-index:1;height:100%}div.text{background:linear-gradient(90deg,color-mix(in srgb,var(--cover-bg,#111) 80%,transparent),transparent 52%)}@media(max-width:700px){div.text{background:linear-gradient(0deg,color-mix(in srgb,var(--cover-bg,#111) 92%,transparent),transparent 62%)}}</style><canvas aria-hidden="true"></canvas><div><slot></slot></div>`;
    const box = this.root.querySelector('div'), mark = () => box.classList.toggle('text', !!this.textContent.trim()); this.root.querySelector('slot').addEventListener('slotchange', mark); mark();
    this.cv = this.root.querySelector('canvas'); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.seen = true; this.base = performance.now() - Math.random() * 6e4; this.aim = [0, 0]; this.lean = [0, 0]; this.scale = 1; this.beat = 0; this.touch = matchMedia('(pointer: coarse)').matches;
    this.onmove = e => { const r = this.getBoundingClientRect(); if (e.pointerType !== 'touch' && e.clientY < r.bottom) this.aim = [clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1)]; };
    new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; }).observe(this); new ResizeObserver(() => { this.sized = false; }).observe(this);
    this.cv.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; }); this.cv.addEventListener('webglcontextrestored', () => { this.lost = false; this.sized = false; this.cover = null; this.coming = null; }); this.loop();
  }
  disconnectedCallback() { this.live = false; removeEventListener('pointermove', this.onmove); this.run = null; this.coming = null; this.clear(); this.lens?.dispose(); this.gl?.dispose(); this.gl = this.lens = null; this.cover = null; this.root.querySelector('canvas').classList.remove('on'); }
  attributeChangedCallback() { this.hold = null; }
  clear() { this.now?.K.dispose(); this.now = null; }
  // the next cover is put together a piece at a time while this one is still playing
  build(c) { const b = this.coming = { id: c.id }; b.done = (async () => { const s = await SCENES[c.id](this.touch || this.clientWidth < 700 ? .5 : 1); s.cam = new T.PerspectiveCamera(s.fov, 1, .1, 2500); if (this.coming === b && this.gl) await Promise.race([this.gl.compileAsync(s.K.scene, s.cam), wait(6000)]); if (this.coming !== b) s.K.dispose(); else b.scene = s; })().catch(e => { b.error = e; }); }
  get covers() { const w = (this.getAttribute('themes') || '').split(/[\s,]+/).filter(Boolean), l = order.filter(c => w.includes(c.world)); return l.length ? l : order; }
  get ms() { return Math.max(.05, parseFloat(this.getAttribute('minutes')) || 3) * 60000; }
  // the clock decides which cover is up, so every page of a site shows the same one
  get due() { if (this.hold) { if (Date.now() < this.hold.until) return this.hold.cover; this.hold = null; } const l = this.covers; return l[Math.floor(Date.now() / this.ms) % l.length]; }
  show(id) { const c = order.find(c => c.id === id); if (c) this.hold = { cover: c, until: Date.now() + this.ms }; }
  next() { const l = this.covers; this.show(l[(l.findIndex(c => c.id === this.cover?.id) + 1) % l.length].id); }
  fit() { const w = Math.max(2, this.clientWidth), h = Math.max(2, this.clientHeight), most = this.touch ? 1.1e6 : 2.6e6, r = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / w / h)) * this.scale; this.gl.setPixelRatio(r); this.gl.setSize(w, h, false); this.lens.size(Math.max(2, Math.floor(w * r)), Math.max(2, Math.floor(h * r))); this.sized = true; }
  // the subject sits right of centre on a wide cover, and above the title on a narrow one
  draw(t) { const { K, eye, at, fov, look, cam } = this.now, a = this.clientWidth / Math.max(1, this.clientHeight), wide = clamp((a - 1) / 1.4), P = cam.projectionMatrix.elements, far = Math.hypot(eye[0] - at[0], eye[1] - at[1], eye[2] - at[2]); this.lean = this.lean.map((v, i) => v + (this.aim[i] - v) * .04); const dx = Math.sin(t * .11) * .055 + this.lean[0] * .05, dy = Math.sin(t * .083 + 1) * .016 - this.lean[1] * .018, dz = Math.sin(t * .067 + 2) * .05;
    cam.fov = fov; cam.aspect = a; cam.position.set(eye[0] + dx * far, Math.max(eye[1] + dy * far, eye[1] - .14), eye[2] - dz * far); cam.lookAt(at[0], at[1], at[2]); cam.updateProjectionMatrix(); P[8] = -.36 * wide; P[9] = -.3 * (1 - wide); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
    K.U.px.value = 2 * Math.tan(fov * Math.PI / 360) / this.lens.a.height; K.U.time.value = t; for (const f of K.tick) f(t); K.inv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); if (!(this.beat++ % (this.touch || this.scale < .7 ? 2 : 1))) K.shadows(this.gl); this.lens.draw(K.scene, cam, look, t); }
  async loop() {
    const run = this.run = {}, mine = () => this.live && this.run === run, frame = () => new Promise(ok => { const id = requestAnimationFrame(() => { clearTimeout(k); ok(); }), k = setTimeout(() => { cancelAnimationFrame(id); ok(); }, 500); });
    try { this.gl = new T.WebGLRenderer({ canvas: this.cv, antialias: false, alpha: false }); this.gl.outputColorSpace = T.LinearSRGBColorSpace; this.lens = new Lens(this.gl, this.touch ? 2 : 4); } catch { setTimeout(() => this.dispatchEvent(new CustomEvent('coverfail', { bubbles: true }))); return; }
    addEventListener('pointermove', this.onmove, { passive: true }); let last = 0, slow = 16, n = 0;
    while (mine()) {
      const c = this.due;
      if (this.lost) { await wait(400); continue; }
      if (c.id !== this.cover?.id && this.coming?.id !== c.id && (!this.coming || this.hold)) this.build(c); // a finished clock never interrupts a cover being built; a person's choice does
      const b = this.coming; if (!this.now && b && !b.scene && !b.error) { await wait(50); continue; }
      if (b && (b.scene || b.error)) {
        if (this.now) { this.cv.classList.remove('on'); await wait(this.still ? 0 : 800); if (!mine()) { b.scene?.K.dispose(); return; } this.clear(); } if (!mine() || this.coming !== b) { b.scene?.K.dispose(); continue; }
        this.coming = null; const c = order.find(c => c.id === b.id); try { if (b.error) throw b.error; this.now = b.scene; this.beat = 0; this.fit(); this.draw(this.still ? 14 : (performance.now() - this.base) / 1000); } catch (e) { console.error(e); setTimeout(() => this.dispatchEvent(new CustomEvent('coverfail', { bubbles: true }))); return; }
        this.cover = c; const s = document.documentElement.style; ['bg', 'ink', 'accent'].forEach((k, i) => s.setProperty('--cover-' + k, '#' + c.page[i])); this.cv.classList.add('on'); this.dispatchEvent(new CustomEvent('coverchange', { bubbles: true, detail: c })); n = 0; last = 0;
      } else if (this.now && this.seen && !document.hidden && !this.paused && (!this.still || !this.sized)) {
        if (!this.sized) this.fit(); const t = performance.now(); this.draw(this.still ? 14 : (t - this.base) / 1000);
        // a slow device gets a slightly softer picture instead of a jerky one
        if (last && t - last < 3000) { slow += (Math.min(t - last, 500) - slow) * .06; if ((++n > 50 && slow > 26) || (n > 6 && slow > 90)) { if (this.scale > .45) { this.scale *= slow > 90 ? .67 : .82; this.sized = false; } else this.now.K.thin(); n = 0; slow = 16; } } last = t;
      } else last = 0;
      if (this.still || !this.seen || document.hidden || this.paused) await wait(300); else await frame();
    }
  }
}
customElements.define('scene-cover', SceneCover);
