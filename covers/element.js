/* <pixel-cover>: put it at the top of a page and it plays one cover at a time, moving on every few minutes.
   minutes="3"            how long each cover stays
   themes="wind moon"     which worlds to use (wind, gild, moon, wall); leave it out for all four
   Anything inside the tag sits on top of the art. The page can read --cover-bg, --cover-ink and --cover-accent. */
(() => {
  const list = COVERS.map(({ id, world, name, focus, page }) => ({ id, world, name, focus, page })), order = []; for (let k = 0; k < 3; k++) for (const w of ['wind', 'gild', 'moon', 'wall']) order.push(list.find(c => c.id === `${w}-${k + 1}`));
  // draws frames; runs in a worker so the page never stutters, or right here if workers are blocked
  const painter = () => { const made = new Map(); return (id, t) => { if (!made.has(id)) { while (made.size > 1) made.delete(made.keys().next().value); made.set(id, COVERS.find(c => c.id === id).make()); } const O = new Uint32Array(Px.N); Px.O = O; made.get(id)(t); return O; }; };
  let work = null, wait = new Map(), n = 0; const local = painter();
  const start = () => { try { const w = new Worker(URL.createObjectURL(new Blob([`${SOURCE};const paint=(${painter})();onmessage=e=>{const [n,id,t]=e.data,O=paint(id,t);postMessage([n,O],[O.buffer])}`], { type: 'text/javascript' }))); w.onmessage = e => { wait.get(e.data[0])?.(e.data[1]); wait.delete(e.data[0]); }; w.onerror = e => { e.preventDefault?.(); work = false; for (const f of wait.values()) f(null); wait.clear(); }; return w; } catch { return false; } };
  const frame = async (id, t) => { work ??= start(); if (work) { const O = await new Promise(ok => { const k = n++; wait.set(k, ok); work.postMessage([k, id, t]); setTimeout(() => { if (wait.delete(k)) { work = false; ok(null); } }, 9000); }); if (O) return O; } return local(id, t); };

  class PixelCover extends HTMLElement {
    static covers = order; static get observedAttributes() { return ['minutes', 'themes']; }
    connectedCallback() {
      if (this.root) { this.live = true; this.loop(); return; }
      this.root = this.attachShadow({ mode: 'open' }); this.root.innerHTML = `<style>:host{display:block;position:relative;overflow:hidden;height:clamp(260px,37.5vw,720px);background:#111;color:var(--cover-ink,#fff)}canvas,.own{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;image-rendering:pixelated;opacity:0;transition:opacity 1.6s}canvas.on,.own.on{opacity:1}div{position:relative;z-index:1;height:100%}div.text{background:linear-gradient(90deg,color-mix(in srgb,var(--cover-bg,#111) 88%,transparent),transparent 60%)}@media(max-width:700px){div.text{background:linear-gradient(0deg,color-mix(in srgb,var(--cover-bg,#111) 90%,transparent),transparent 75%)}}@media(prefers-reduced-motion:reduce){canvas,.own{transition:none}}</style><canvas width="640" height="240" aria-hidden="true"></canvas><canvas width="640" height="240" aria-hidden="true"></canvas><div><slot></slot></div>`;
      const box = this.root.querySelector('div'), mark = () => box.classList.toggle('text', !!this.textContent.trim()); this.root.querySelector('slot').addEventListener('slotchange', mark); mark(); this.cv = [...this.root.querySelectorAll('canvas')]; this.top = 0; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.seen = true; this.live = true; this.gap = 1000 / 15; this.base = performance.now(); new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; }).observe(this); this.loop();
    }
    disconnectedCallback() { this.live = false; }
    attributeChangedCallback() { this.hold = null; }
    get covers() { const w = (this.getAttribute('themes') || '').split(/[\s,]+/).filter(Boolean), l = this.all.filter(c => w.includes(c.world)); return l.length ? l : this.all; }
    get ms() { return Math.max(.05, parseFloat(this.getAttribute('minutes')) || 3) * 60000; }
    // the clock decides which cover is up, so every page of a site shows the same one
    get due() { if (this.hold) { if (Date.now() < this.hold.until) return this.hold.cover; this.hold = null; } const l = this.covers; return l[Math.floor(Date.now() / this.ms) % l.length]; }
    show(id) { const c = this.all.find(c => c.id === id); if (c) this.hold = { cover: c, until: Date.now() + this.ms }; }
    next() { const l = this.covers; this.show(l[(l.indexOf(this.cover) + 1) % l.length].id); }
    async draw(c, cv) { const O = await frame(c.id, this.still ? .31 : (performance.now() - this.base) / 60000 % 1); cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(O.buffer), 640, 240), 0, 0); }
    // the person's own pictures, moving GIFs and short videos: [{ id, src, video, y, page: [bg, ink, accent] }], y is the height in percent that stays in view
    get own() { return this.mine || []; }
    set own(l) { const old = this.own, key = c => JSON.stringify([c.id, c.src, c.y, c.page]); this.mine = l.map(c => old.find(o => key(o) === key(c)) || { world: 'mine', name: '', focus: .5, y: 50, ...c }); }
    // extra covers are spread evenly among the built-in ones
    get all() { const l = [...order], x = this.own.filter(c => !c.bad); x.forEach((c, i) => l.splice(Math.round((i + 1) * order.length / (x.length + 1)) + i, 0, c)); return l; }
    async load(c) {
      if (c.loading) return; c.loading = true; let m;
      try {
        if (c.video) { m = document.createElement('video'); m.muted = m.loop = m.playsInline = true; m.preload = 'auto'; m.src = c.src; await new Promise((ok, no) => { m.onloadeddata = ok; m.onerror = no; }); }
        else { m = new Image(); m.src = c.src; await m.decode(); if (this.still) { const v = document.createElement('canvas'); v.width = m.naturalWidth; v.height = m.naturalHeight; v.getContext('2d').drawImage(m, 0, 0); m = v; } }
        m.className = 'own'; m.setAttribute('aria-hidden', 'true'); m.style.objectPosition = `50% ${c.y}%`; m.style.imageRendering = (m.naturalWidth || m.videoWidth || m.width) < 1000 ? 'pixelated' : 'auto'; c.el = m;
      } catch { c.bad = true; }
      c.loading = false;
    }
    drop() { const c = this.cover, m = c?.el; if (m) { c.el = null; m.classList.remove('on'); setTimeout(() => { m.pause?.(); m.remove(); }, 1700); } }
    async loop() {
      const run = this.run = {}; let slow = 0;
      while (this.live && this.run === run) {
        const t0 = performance.now(); let c = this.due;
        // one of the person's own covers loads while the last cover keeps playing
        if (c.src && !c.el) { this.load(c); if (!this.cover) { await new Promise(ok => setTimeout(ok, 60)); continue; } c = this.cover; }
        if (c !== this.cover) {
          if (c.src) { this.root.insertBefore(c.el, this.root.querySelector('div')); c.el.offsetWidth; this.drop(); for (const v of this.cv) v.classList.remove('on'); c.el.classList.add('on'); }
          else { const cv = this.cv[this.top ^= 1]; cv.style.objectPosition = c.focus * 100 + '% 50%'; await this.draw(c, cv); if (this.run !== run) return; this.drop(); cv.classList.add('on'); this.cv[this.top ^ 1].classList.remove('on'); cv.style.zIndex = 0; }
          this.cover = c; const s = document.documentElement.style; ['bg', 'ink', 'accent'].forEach((k, i) => s.setProperty('--cover-' + k, '#' + c.page[i])); this.dispatchEvent(new CustomEvent('coverchange', { bubbles: true, detail: c }));
        }
        else if (!c.src && !this.still && this.seen && !document.hidden && !this.paused) { await this.draw(c, this.cv[this.top]); const d = performance.now() - t0; slow += (d - slow) * .1; this.gap = slow > 60 ? 1000 / 8 : 1000 / 15; }
        if (c.video && c.el) { const go = !this.still && this.seen && !document.hidden && !this.paused; if (go === c.el.paused) go ? c.el.play().catch(() => {}) : c.el.pause(); }
        await new Promise(ok => setTimeout(ok, c.src || this.still || !this.seen || document.hidden || this.paused ? 300 : Math.max(4, this.gap - (performance.now() - t0))));
      }
    }
  }
  customElements.define('pixel-cover', PixelCover);
})();
