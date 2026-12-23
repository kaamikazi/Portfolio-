/* Pixel scenes: four looping, dithered pixel-art scenes drawn entirely in code.
   Usage: PixelScenes.mount(canvas, 'tide' | 'lanterns' | 'rain' | 'kite')
   Every scene is a pure function of t in [0,1), so it loops without a seam. */
(() => {
  const W = 320, H = 240, N = W * H, TAU = Math.PI * 2;

  // ---------- maths ----------
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
  const fract = v => v - Math.floor(v);
  const mod = (a, n) => ((a % n) + n) % n;
  const hash = (x, y = 0) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  };
  const rng = s => () => hash(s++, 77);
  // value noise; the lattice repeats every `p` cells in x so scrolling noise can loop
  const noise = (x, y, p = 4096) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy);
    const a = mod(xi, p), b = mod(xi + 1, p);
    return mix(mix(hash(a, yi), hash(b, yi), fx), mix(hash(a, yi + 1), hash(b, yi + 1), fx), fy);
  };
  const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 5) * .15;

  // ---------- colour ----------
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const pack = (r, g, b) => (255 << 24 | b << 16 | g << 8 | r) >>> 0;
  const C = h => pack(...rgb(h));
  const ramp = (stops, n = 15) => {
    const s = stops.map(rgb);
    return Uint32Array.from({ length: n }, (_, i) => {
      const p = i / (n - 1) * (s.length - 1), k = Math.min(p | 0, s.length - 2), f = p - k;
      return pack(...[0, 1, 2].map(c => Math.round(mix(s[k][c], s[k + 1][c], f))));
    });
  };
  // 8x8 Bayer matrix for ordered dithering
  const BAYER = new Float32Array(64);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    let v = 0;
    for (let b = 0; b < 3; b++) v |= ((x ^ y) >> b & 1) << (5 - 2 * b) | (y >> b & 1) << (4 - 2 * b);
    BAYER[y * 8 + x] = (v + .5) / 64;
  }

  // ---------- surface ----------
  class Surface {
    constructor() {
      this.px = new Uint32Array(N);      // final colours
      this.V = new Float32Array(N);      // brightness, 0 to 1
      this.M = new Uint8Array(N);        // material (which ramp)
      this.S = new Float32Array(N);      // shadow, 0 to 1
    }
    resolve(ramps) {
      const { px, V, M } = this;
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const r = ramps[M[i]], n = r.length - 1;
        px[i] = r[clamp(V[i] * n + BAYER[(y & 7) * 8 + (x & 7)], 0, n) | 0];
      }
    }
    put(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) this.px[y * W + x] = c; }
    blend(x, y, c, a) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
      const i = y * W + x, p = this.px[i]; a = Math.min(a, 1);
      this.px[i] = pack(mix(p & 255, c & 255, a), mix(p >> 8 & 255, c >> 8 & 255, a), mix(p >> 16 & 255, c >> 16 & 255, a));
    }
    glow(x, y, r, c, a) {
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const d = Math.hypot(i, j) / r; if (d < 1) this.blend(x + i, y + j, c, a * (1 - d) ** 2);
      }
    }
  }
  const mark = (buf, x, y, v = 1) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H) { const i = y * W + x; if (buf[i] < v) buf[i] = v; }
  };
  // tapered line; cb gets the pixel, its side (-1 to 1) and its distance along the line
  const stroke = (x0, y0, x1, y1, w0, w1, cb) => {
    const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))), flat = Math.abs(dx) > Math.abs(dy);
    for (let i = 0; i <= n; i++) {
      const k = i / n, w = Math.max(1, Math.round(mix(w0, w1, k))), x = x0 + dx * k, y = y0 + dy * k;
      for (let j = 0; j < w; j++) {
        const o = j - (w - 1) / 2, s = w > 1 ? o / ((w - 1) / 2) : 0;
        flat ? cb(x, y + o, s, k) : cb(x + o, y, s, k);
      }
    }
  };

  // ---------- things that stand up: drawn once upright, once lying down as a shadow ----------
  // a part is [u0,h0,u1,h1,w0,w1,[dark,mid,light]] with u sideways and h up from the feet
  const stand = (g, x, y, parts, k = 1, light = -1) => {
    for (const [u0, h0, u1, h1, w0, w1, c] of parts)
      stroke(x + u0 * k, y - h0 * k, x + u1 * k, y - h1 * k, w0 * k, w1 * k, (a, b, s) => g.put(a, b, s * light > .4 ? c[2] : s * light < -.4 ? c[0] : c[1]));
  };
  const cast = (buf, x, y, parts, k, sx, sy, v = 1) => {
    const L = Math.hypot(sx, sy), nx = -sy / L, ny = sx / L;
    for (const [u0, h0, u1, h1, w0, w1] of parts) {
      const f = (u, h) => [x + h * k * sx + u * k * Math.abs(nx) * 1.1, y + h * k * sy + u * k * ny * .5];
      const [a, b] = f(u0, h0), [c, d] = f(u1, h1);
      stroke(a, b, c, d, w0 * k, w1 * k, (p, q) => { mark(buf, p, q, v); mark(buf, p + 1, q, v); });
    }
  };
  const tones = (...h) => h.map(C);
  const SKIN = tones('#9c5a4e', '#d98f6c', '#ffc894'), HAIR = tones('#2a1d30', '#3d2a3a', '#6b4440');

  const person = (ph, o) => {
    const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU), st = o.stride ?? 3.2, d = o.dir ?? 1, bob = Math.abs(c) * .7;
    const hip = 10 + bob, sh = 17.5 + bob, lean = (o.lean ?? .6) * d;
    const arm = (a, b) => [[lean, sh - .5, lean + a[0], a[1] + bob, 1.6, 1.3, o.top], [lean + a[0], a[1] + bob, lean + b[0], b[1] + bob, 1.3, 1.2, o.hand ?? SKIN]];
    return [
      ...(o.back ?? arm([-s * 2.6 * d - 1, 13.5], [-s * 4 * d, 11])),
      [-.6, hip, -s * st * d, Math.max(0, c * 1.8), 2, 1.6, o.legs], [.6, hip, s * st * d, Math.max(0, -c * 1.8), 2, 1.6, o.legs],
      [-s * st * d, Math.max(0, c * 1.8), (-s * st + 1) * d, Math.max(0, c * 1.8), 1, 1, o.shoes], [s * st * d, Math.max(0, -c * 1.8), (s * st + 1) * d, Math.max(0, -c * 1.8), 1, 1, o.shoes],
      [0, hip - 1, lean, sh, 4.2, 4, o.top],
      [lean, sh, lean * 1.3, sh + 1.5, 1.6, 1.6, SKIN],
      [lean * 1.4, sh + 1.6, lean * 1.5, sh + 5, 3.4, 3.4, SKIN],
      [lean * 1.3 - .3 * d, sh + 4, lean * 1.4 - .3 * d, sh + 5.8, 4, 3, o.hair ?? HAIR],
      ...(o.scarf ? [[lean - .5, sh + .6, lean + .5, sh + .6, 2, 2, o.scarf], [lean - d, sh + .5, lean - 5 * d, sh + 1 + s, 1.6, 1.2, o.scarf]] : []),
      ...(o.front ? o.front(lean, sh) : arm([s * 2.6 * d + 1, 13.5], [s * 4 * d, 11]))
    ];
  };
  const dog = (ph, d, c) => {
    const s = Math.sin(ph * TAU) * 2.4, b = Math.abs(Math.cos(ph * TAU));
    return [
      [-3 * d, 4 + b, (-3 - s) * d, 0, 1.3, 1, c], [3 * d, 4 + b, (3 + s) * d, 0, 1.3, 1, c], [-2.4 * d, 4 + b, (-2.4 + s) * d, 0, 1.3, 1, c], [2.6 * d, 4 + b, (2.6 - s) * d, 0, 1.3, 1, c],
      [-3.6 * d, 5 + b, 3.6 * d, 5.4 + b, 3, 3.2, c], [3.6 * d, 6 + b, 5.4 * d, 8.4 + b, 2.4, 2.6, c], [5 * d, 8.6 + b, 7.6 * d, 8 + b, 3, 1.6, c],
      [4.6 * d, 10 + b, 4.4 * d, 8.6 + b, 1.2, 1, [c[0], c[0], c[0]]], [-4 * d, 6 + b, (-7 - s * .3) * d, 9 + b, 1.2, 1, [c[2], c[2], c[2]]]
    ];
  };
  const tree = (seed, size, spread, c) => {
    const r = rng(seed), parts = [], tips = [];
    const grow = (u, h, a, len, w, n) => {
      const u1 = u + Math.sin(a) * len, h1 = h + Math.cos(a) * len;
      parts.push([u, h, u1, h1, w, w * .7, c]);
      if (n === 0) return tips.push([u1, h1]);
      const kids = n > 2 || r() > .4 ? 2 : 3;
      for (let i = 0; i < kids; i++) grow(u1, h1, a + (i / (kids - 1) - .5) * spread * (.7 + r() * .7) + (r() - .5) * .3, len * (.68 + r() * .22), w * .66, n - 1);
      if (n < 4) tips.push([u1, h1]);
    };
    grow(0, 0, (r() - .5) * .2, size, size * .17, 6);
    return { parts, tips };
  };
  const tuft = (g, x, y, n, h, cols, seed, sway = 0) => {
    for (let i = 0; i < n; i++) {
      const a = hash(seed, i) * 2 - 1, l = h * (.55 + hash(i, seed) * .6);
      stroke(x + a * n * .4, y, x + a * n * .55 + a * l * .35 + sway * l * .12, y - l, 1, 1, (p, q, s, k) => g.put(p, q, cols[Math.min(cols.length - 1, k * cols.length | 0)]));
    }
  };

  // =====================================================================
  const scenes = {};

  // ---------- Low tide ----------
  scenes.tide = {
    secs: 16,
    ramps: [
      ramp(['#51406e', '#84597a', '#b97877', '#dc9c7c', '#f2c08c', '#fcdca6', '#ffeec4'], 17),
      ramp(['#33305c', '#54466f', '#83627f', '#b18487', '#d9ab94', '#f6d3ac'], 15),
      ramp(['#1c2a58', '#26467a', '#356f93', '#579da4', '#92c8b4', '#d8e6c4', '#fff6dc'], 17)
    ],
    init() {
      const s = { D: new Float32Array(N), T: new Float32Array(N), F: new Float32Array(N), S0: new Float32Array(N) };
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        s.D[i] = x * .42 + y * .907 - 142 + (noise(x * .018, y * .018) - .5) * 26;
        s.T[i] = (fbm(x * .03, y * .05) - .5) * .22 + (hash(x, y) > .985 ? -.16 : hash(x, y) < .012 ? .14 : 0);
        s.F[i] = fbm(x * .075 + 40, y * .1);
      }
      s.at = (x, y) => s.D[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
      s.fence = Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [mix(196, 330, k), mix(246, 158, k) + Math.sin(k * 5) * 4, 15 + hash(i, 3) * 5, (hash(i, 8) - .5) * 4]; });
      s.wood = tones('#4a3350', '#8a5f60', '#e0ab84');
      for (const [x, y, h, l] of s.fence) cast(s.S0, x, y, [[0, 0, l, h, 3, 3, 0]], 1, 1.5, .62);
      for (let i = 1; i < 9; i++) { const a = s.fence[i - 1], b = s.fence[i]; for (const f of [.45, .8]) stroke(a[0] + a[2] * f * 1.5, a[1] + a[2] * f * .62, b[0] + b[2] * f * 1.5, b[1] + b[2] * f * .62, 1, 1, (p, q) => mark(s.S0, p, q)); }
      s.grass = Array.from({ length: 34 }, (_, i) => [mix(214, 322, hash(i, 21)), 0, 6 + hash(i, 5) * 8, i]).map(a => { a[1] = mix(262, 188, (a[0] - 196) / 134) + hash(a[3], 9) * 34; return a; }).sort((a, b) => a[1] - b[1]);
      for (const [x, y, h, i] of s.grass) for (let j = 0; j < 4; j++) stroke(x + j - 2, y, x + j * 2 - 2 + h * 1.4, y + h * .6 - j, 1, 1, (p, q) => mark(s.S0, p, q, .7));
      s.shells = Array.from({ length: 26 }, (_, i) => [hash(i, 51) * W, hash(i, 52) * H, i]).filter(p => s.at(p[0], p[1]) > 24);
      // path the walker takes, and one footprint per step
      s.path = k => [mix(-60, 372, k), mix(212, 30, k) + Math.sin(k * 9) * 6];
      s.steps = Array.from({ length: 64 }, (_, i) => { const k = (i + .5) / 64, p = s.path(k), side = i % 2 ? 2 : -2; return { k, x: p[0] + side * .5, y: p[1] + side * .8 }; });
      s.pawSteps = Array.from({ length: 90 }, (_, i) => { const k = (i + .5) / 90; const p = s.path(k); return { k, x: p[0] + 16 + Math.sin(k * 40) * 3, y: p[1] + 11 + Math.sin(k * 25) * 5 }; });
      for (const f of [...s.steps, ...s.pawSteps]) { // when does the sea reach this print?
        const d = s.at(f.x, f.y); f.life = .8;
        for (let a = .01; a < .8; a += .005) if (scenes.tide.reach(f.x, f.y, f.k + a) > d) { f.life = a; break; }
      }
      return s;
    },
    reach(x, y, t) {
      const a = (x * .907 - y * .42) * .0012, p = fract(t * 3 + a), q = p < .32 ? smooth(0, .32, p) : 1 - smooth(.32, 1, p);
      return q * (26 + 10 * Math.sin(Math.floor(mod(t * 3 + a, 3)) * 2.4 + 1)) - 8;
    },
    draw(g, t, s) {
      const { V, M, S } = g; S.set(s.S0);
      const pos = s.path(t), ph = t * 32, K = 1.35;
      const kid = person(ph, { dir: 1, legs: tones('#27315c', '#3b4d80', '#6f7fae'), shoes: SKIN, top: tones('#a63a44', '#e0604e', '#ffa070'), hair: HAIR, scarf: tones('#c9b48c', '#fff0cc', '#ffffff') });
      const pup = [pos[0] + 22 + Math.sin(t * TAU * 4) * 7, pos[1] + 12 + Math.sin(t * TAU * 3) * 5], pupParts = dog(t * 58, 1, tones('#54362f', '#96603f', '#e8b070'));
      cast(S, pos[0], pos[1], kid, K, 1.5, .62); cast(S, pup[0], pup[1], pupParts, 1.15, 1.5, .62);
      const birds = [[0, 0], [-22, 12], [-13, -17]].map(([a, b], i) => { const k = fract(t * 1 + .3); return [mix(390, -90, k) + a, mix(20, 150, k) + b, Math.sin(t * TAU * 26 + i)]; });
      for (const [x, y, f] of birds) for (const d of [-1, 1]) stroke(x + 70, y + 48, x + 70 + d * 8, y + 45 - f * 2, 2, 1, (p, q) => mark(S, p, q, .8));
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const d = s.D[i], F = s.F[i], e = this.reach(x, y, t) + (F - .5) * 11;
        if (d < e) { // water
          M[i] = 2;
          const deep = clamp((e - d) / 120), sw = Math.sin(d * .17 + F * 5 - t * TAU * 6), film = smooth(26, 0, e - d);
          let v = .56 - deep * .42 + sw * .045 + film * .12 + (noise(x * .09 + sw * .3, y * .22) - .5) * .1;
          const crest = Math.sin(d * .105 + F * 4 - t * TAU * 3);
          if (crest > .9 && F > .44) v += .34 * (1 - deep);
          if (e - d < 2.2) v = 1; else if (e - d < 5 && F > .48) v = .86;
          else if (e - d < 46 && Math.abs(noise(x * .1 + 7, y * .13 - F * 2) - .5) < .055 * (1 - (e - d) / 50)) v += .26;
          v += smooth(170, 20, x + y * 1.2) * .16;
          V[i] = v - S[i] * .1;
        } else {
          const wet = d < 27 + (F - .5) * 14; M[i] = wet ? 1 : 0;
          V[i] = wet ? .68 + s.T[i] * .5 - clamp((27 - d) / 50) * .28 - S[i] * .36 + (d - e < 3 ? -.12 : 0)
            : .66 + s.T[i] + smooth(30, 130, d) * .1 - S[i] * .42 - smooth(120, 190, d) * .1;
        }
      }
      for (const [list, big] of [[s.steps, 1], [s.pawSteps, 0]]) for (const f of list) {
        const a = mod(t - f.k, 1); if (a > f.life) continue;
        const fade = 1 - smooth(f.life - .1, f.life, a);
        for (let j = 0; j < (big ? 3 : 1); j++) { const i = Math.round(f.y) * W + Math.round(f.x) + j; if (f.x > 0 && f.x < W - 4 && f.y > 0 && f.y < H - 2) { if (M[i] !== 2) { V[i] -= .34 * fade; V[i + W] += .13 * fade; } } }
      }
      g.resolve(this.ramps);
      for (const [x, y, i] of s.shells) { g.put(x, y, C(i % 3 ? '#fff4dc' : '#f0887a')); g.put(x + 1, y, C(i % 3 ? '#f6d3ac' : '#ffc0a0')); g.put(x + 1, y + 1, C('#84597a')); g.put(x + 2, y + 1, C('#84597a')); }
      for (let i = 1; i < 9; i++) { const a = s.fence[i - 1], b = s.fence[i]; for (const f of [.45, .8]) stroke(a[0] + a[3] * f, a[1] - a[2] * f, b[0] + b[3] * f, b[1] - b[2] * f, 1, 1, (p, q, z, k) => g.put(p, q + Math.sin(k * Math.PI) * 1.6, s.wood[1])); }
      for (const [x, y, h, l] of s.fence) stand(g, x, y, [[0, 0, l, h, 3, 3, s.wood]]);
      for (const [x, y, h, i] of s.grass) tuft(g, x, y, 7, h, tones('#5c5560', '#8f7f5c', '#cdb06c', '#f6dc94'), i, Math.sin(t * TAU * 4 + x * .05) + .6);
      stand(g, pup[0], pup[1], pupParts, 1.15); stand(g, pos[0], pos[1], kid, K);
      for (const [x, y, f] of birds) { for (const d of [-1, 1]) { stroke(x, y, x + d * 5, y - 2 - f * 2, 2, 1, (p, q) => g.put(p, q, C('#fff8e6'))); stroke(x + d * 5, y - 2 - f * 2, x + d * 9, y - f * 3, 1, 1, (p, q) => g.put(p, q, C('#8a7a96'))); } g.put(x, y + 1, C('#e8c8a8')); }
      for (let i = 0; i < 70; i++) { // sun on the water
        const x = hash(i, 71) * 210, y = hash(i, 72) * 120, tw = Math.sin((t * (4 + i % 5) + hash(i, 73)) * TAU);
        if (s.at(x, y) < -28 && tw > .55) { g.put(x, y, C('#fffbe8')); if (tw > .85) { g.put(x - 1, y, C('#ffe2b0')); g.put(x + 1, y, C('#ffe2b0')); } }
      }
    }
  };

  // ---------- Lantern night ----------
  scenes.lanterns = {
    secs: 18,
    ramps: [
      ramp(['#080c26', '#0f1638', '#1b2452', '#332c69', '#5f3a78', '#a04e74', '#dc7560', '#f8ac62', '#ffe09a'], 24),
      ramp(['#091522', '#102a34', '#1c4541', '#3c6a4a', '#7d8d50', '#c9b45e', '#f8e29a'], 15)
    ],
    init() {
      const s = { P: new Float32Array(N), pads: [], T: new Float32Array(N) };
      const r = rng(400);
      const place = (cx, cy, n, sp) => { for (let i = 0, tries = 0; i < n && tries < 400; tries++) { const a = r() * TAU, d = Math.sqrt(r()) * sp, p = [cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * .8, 5 + r() * 8, r() * TAU]; if (s.pads.every(q => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.5) > (p[2] + q[2]) * .98)) { s.pads.push(p); i++; } } };
      place(34, 206, 17, 62); place(296, 34, 14, 50); place(250, 222, 6, 28);
      for (let i = 0; i < N; i++) s.T[i] = fbm((i % W) * .02, (i / W | 0) * .035) - .5;
      s.floats = Array.from({ length: 12 }, (_, i) => ({ k: i / 12 + hash(i, 5) * .05, off: (hash(i, 6) - .5) * 150, s: .8 + hash(i, 7) * .5, n: i }));
      s.reeds = Array.from({ length: 30 }, (_, i) => [262 + hash(i, 31) * 66, 236 + hash(i, 32) * 14, 26 + hash(i, 33) * 46, hash(i, 34)]);
      s.flies = Array.from({ length: 15 }, (_, i) => [hash(i, 61) * W, hash(i, 62) * H, hash(i, 63), 1 + i % 3]);
      return s;
    },
    draw(g, t, s) {
      const { V, M } = g, bob = Math.sin(t * TAU * 3), bx = 158 + Math.sin(t * TAU) * 5, by = 132 + Math.cos(t * TAU) * 2.5, ang = -.36 + Math.sin(t * TAU * 2) * .03;
      const ca = Math.cos(ang), sa = Math.sin(ang), at = (u, v) => [bx + u * ca - v * sa, by + (u * sa + v * ca) * .82];
      const lamp = at(37, 0); lamp[1] -= 19;
      const fl = s.floats.map(f => { const k = fract(f.k + t), x = mix(-46, 366, k), y = mix(196, 38, k) + f.off + Math.sin((k * 2 + f.k) * TAU) * 7; const side = f.off - 14, push = Math.max(0, 46 - Math.abs(side)) * Math.exp(-(((x - bx) / 70) ** 2)); return { x, y: y + (side < 0 ? -push : push), r: f.s, n: f.n }; });
      const lights = [[lamp[0] - 3, lamp[1] + 21, 46, .92], ...fl.map(f => [f.x, f.y + 2, 20 * f.r, .7 + .05 * Math.sin((t * 14 + f.n * .37) * TAU)])];
      // light field at half resolution, looked up per pixel
      const HW = W / 2, HH = H / 2, LF = s.LF ??= new Float32Array(HW * HH); LF.fill(0);
      for (const [a, b, r, p] of lights) for (let j = 0, i = 0; j < HH; j++) {
        const dy = (j * 2 - b) * 1.35, yy = dy * dy;
        for (let k = 0; k < HW; k++, i++) { const dx = k * 2 - a, q = 1 / (1 + (dx * dx + yy) / (r * r)); LF[i] += p * q * Math.sqrt(Math.sqrt(q)); }
      }
      const lit = (x, y) => LF[clamp(y / 2 + .5 | 0, 0, HH - 1) * HW + clamp(x / 2 + .5 | 0, 0, HW - 1)];
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const w = noise(x * .06 + s.T[i] * 4 + t * 24, y * .2, 24) - .5, rip = Math.sin(y * .75 + w * 7 + s.T[i] * 20 + t * TAU * 8);
        const L = lit(x + w * 14, y + rip * 1.6), moon = Math.exp(-(((x - 78 + w * 26) / 26) ** 2)) * smooth(120, 0, y) * .2;
        M[i] = 0;
        V[i] = .13 + s.T[i] * .16 + w * .05 + Math.min(L, 1) * (.72 + rip * .07) + moon * (rip > .1 ? 1 : .3);
        // rings spreading from the hull
        const d = Math.hypot(x - bx, (y - by) * 1.7), ring = Math.sin(d * .3 - t * TAU * 9);
        if (ring > .9 && d < 104) V[i] += .06 * smooth(104, 44, d);
      }
      const pad = (x, y, r, a) => {
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          const X = Math.round(x + i), Y = Math.round(y + j * .66), d = Math.hypot(i, j) / r; if (d > 1 || X < 0 || Y < 0 || X >= W || Y >= H) continue;
          let da = Math.abs(mod(Math.atan2(j, i) - a + Math.PI, TAU) - Math.PI); if (da < .3 && d > .15) continue;
          const o = Y * W + X, vein = Math.abs(Math.sin(Math.atan2(j, i) * 4)) < .16;
          M[o] = 1; V[o] = .26 + Math.min(lit(X, Y), 1) * .62 + (d > .84 ? .11 : 0) - (vein ? .07 : 0) + (i - j) / r * -.03;
        }
      };
      s.pads.forEach(([x, y, r, a], i) => pad(x + Math.sin(t * TAU * 2 + i) * .9, y + Math.cos(t * TAU * 2 + i * 2) * .6, r, a + Math.sin(t * TAU + i) * .06));
      g.resolve(this.ramps);
      // koi, visible where light reaches the water
      for (let k = 0; k < 5; k++) {
        const dir = k % 2 ? 1 : -1, base = (t * dir * (1 + (k > 2)) + k * .21) * TAU, rx = 66 + k * 12, ry = 36 + k * 5, pal = [['#ff7a3c', '#ffd8a8'], ['#fff0d8', '#ff6a3c'], ['#ffb050', '#fff0c8']][k % 3].map(C);
        let a = base;
        for (let j = 0; j < 22; j++) {
          const vx = -Math.sin(a) * rx, vy = Math.cos(a) * ry, sp = Math.hypot(vx, vy), nx = -vy / sp, ny = vx / sp; // unit normal to the path
          const wob = Math.sin(j * .3 - t * TAU * 20) * j * .1, x = 160 + Math.cos(a) * rx + nx * wob, y = 134 + Math.sin(a) * ry + ny * wob;
          a -= dir * 1.05 / sp;
          const w = j < 4 ? 1 + j * .5 : j < 17 ? 2.7 - (j - 4) * .18 : (j - 16) * .6;
          if (M[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] === 1) continue;
          const al = clamp(lit(x, y) * 1.3 + .22, 0, .92), patch = (j > 5 && j < 9) || (j > 12 && j < 15);
          for (let q = -w; q <= w; q += .5) g.blend(x + nx * q, y + ny * q, pal[patch ? 1 : 0], al * .7);
          if (j === 6) for (const q of [-4, 4]) { g.blend(x + nx * q, y + ny * q, pal[0], al * .7); g.blend(x + nx * q * .8, y + ny * q * .8, pal[0], al * .7); }
        }
      }
      // water lilies
      for (const i of [1, 5, 9, 18, 22, 27, 33]) { const p = s.pads[i]; if (!p) continue; const l = clamp(.35 + lit(p[0], p[1]) * .9); const c = pack(mix(90, 255, l), mix(70, 190, l), mix(130, 200, l)), c2 = pack(mix(140, 255, l), mix(120, 236, l), mix(170, 224, l)); for (let a = 0; a < 7; a++) stroke(p[0], p[1] - 1, p[0] + Math.cos(a / 7 * TAU) * 4, p[1] - 2 + Math.sin(a / 7 * TAU) * 2.4 - 1, 2, 1, (x, y, z, k) => g.put(x, y, k > .5 ? c2 : c)); g.put(p[0], p[1] - 2, C('#ffd860')); }
      // boat, stacked slice by slice
      const slice = (h, L, B, f) => { for (let v = -B; v <= B; v += .5) for (let u = -L; u <= L; u += .5) { const e = B * (1 - Math.abs(u / L) ** 2.6); if (Math.abs(v) > e) continue; const c = f(u, v, e - Math.abs(v)); if (c) { const p = at(u, v); g.put(p[0], p[1] - h - bob * .6, c); } } };
      const wood = ['#2a1a34', '#4a2a3c', '#7a4440', '#b86c48', '#f0a860', '#ffd890'].map(C);
      for (let h = 0; h < 7; h++) slice(h, 38 + h * .9, 11 + h * .45, (u, v, e) => e < 1.4 ? wood[h < 5 ? (h > 2 ? 2 : 1) : (u > 6 ? 5 : u > -16 ? 4 : 3)] : h === 1 ? wood[(Math.round(v) & 3) === 0 ? 1 : u > 12 ? 3 : 2] : h === 4 && (Math.abs(u + 14) < 3 || Math.abs(u - 16) < 3) ? wood[u > 0 ? 4 : 3] : 0);
      // rower leaning out with a lantern
      const seat = at(-13, 0), sy = seat[1] - 5 - bob * .6, coat = tones('#2c3a66', '#5a6a98', '#ffc88c'), hat = tones('#7a4a3c', '#d09a5c', '#ffe8a8');
      stand(g, seat[0], sy, [[0, 0, 7, 1, 4, 3, tones('#1c1c3c', '#33345c', '#8a6470')], [0, 0, 2, 11, 7, 5, coat], [2, 12, 3, 15, 4, 4, SKIN], [2, 9, 9, 7, 2.4, 2, coat], [9, 7, 12, 7, 2, 2, SKIN]], 1, 1);
      for (let j = 0; j < 5; j++) for (let i = -2 - j * 1.6; i <= 2 + j * 1.6; i++) g.put(seat[0] + 3 + i, sy - 20 + j, hat[i > 2 ? 2 : i > -4 ? 1 : 0]);
      const oar = at(-20, 12), oar2 = at(-44, 34); stroke(oar[0], oar[1] - 8, oar2[0], oar2[1], 1.4, 1.4, (x, y) => g.put(x, y, wood[3])); stroke(oar2[0], oar2[1], oar2[0] - 8, oar2[1] + 5, 4, 3, (x, y, z) => g.put(x, y, wood[z < 0 ? 3 : 2]));
      const foot = at(37, 0); stroke(foot[0], foot[1] - 5 - bob * .6, foot[0], lamp[1] - 6, 1, 1, (x, y) => g.put(x, y, wood[2])); stroke(foot[0], lamp[1] - 6, foot[0] - 5, lamp[1] - 7, 1, 1, (x, y) => g.put(x, y, wood[3]));
      const lan = (x, y, r, big) => {
        const w = Math.round((big ? 3.6 : 3) * r), h = Math.round((big ? 8 : 7) * r);
        g.glow(x, y - h / 2, Math.round(13 * r * (big ? 1.5 : 1)), C('#ffb45c'), .55);
        for (let j = 0; j < h; j++) for (let i = -w; i <= w; i++) { const e = Math.abs(i) / w, k = j / h; g.put(x + i, y - j, C(j === 0 || j === h - 1 ? '#b0483c' : e > .85 ? '#f08a48' : k < .62 && e < .5 ? '#fffbe0' : e < .6 ? '#ffe49a' : '#ffc064')); }
      };
      for (const f of [...fl].sort((a, b) => a.y - b.y)) { for (let i = -5; i <= 5; i++) g.put(f.x + i, f.y + 1, C('#6a3048')); for (let j = 3; j < 15; j += 2) { const w = Math.round(3 - j * .14 + Math.sin(j + t * TAU * 10 + f.n)); for (let i = -w; i <= w; i++) g.blend(f.x + i + Math.sin(j * .9 + t * TAU * 8) * 1.3, f.y + j, C('#ffe49a'), .75 - j * .04); } lan(f.x, f.y, f.r, 0); }
      lan(lamp[0] - 5, lamp[1] + 2 - bob * .6, 1, 1);
      for (const [x, y, h, k] of s.reeds) { const sw = Math.sin(t * TAU * 2 + k * 6) * 2 + (k - .5) * 12; stroke(x, y, x + sw, y - h, 2, 1, (p, q, z, a) => g.put(p, q, C(a > .55 ? '#1f3a48' : '#0c1a2c'))); if (k > .55) stroke(x + sw, y - h, x + sw * 1.1, y - h - 8, 3, 3, (p, q, z) => g.put(p, q, C(z < -.3 ? '#a8604c' : '#4a2c3c'))); }
      for (const [x, y, k, n] of s.flies) { const a = smooth(.1, 1, Math.sin((t * n * 2 + k) * TAU)), p = x + Math.sin((t * n + k) * TAU) * 16, q = y + Math.sin((t * n * 2 + k) * TAU) * 9; g.glow(p, q, 5, C('#d8ff8c'), a * .5); if (a > .2) g.put(p, q, C('#f8ffd0')); }
    }
  };

  // ---------- Wait for green ----------
  scenes.rain = {
    secs: 16,
    ramps: [
      ramp(['#0d1128', '#171d3c', '#252d54', '#3a4470', '#5a6188', '#8c8194', '#cfa088', '#ffd08a', '#fff0c4'], 24),
      ramp(['#1a1836', '#2c294c', '#474066', '#6a5c7c', '#94798a', '#c99c8c', '#ffd49a', '#fff2cc'], 20),
      ramp(['#3a4066', '#5c648c', '#8890ac', '#b8b8c4', '#e4d8c8', '#fff4d8'], 14)
    ],
    A: -.42,
    init() {
      const s = { U: new Float32Array(N), Q: new Float32Array(N), T: new Float32Array(N), P: new Float32Array(N), M0: new Uint8Array(N), V0: new Float32Array(N) };
      const c = Math.cos(this.A), n = Math.sin(this.A);
      s.at = (u, v) => [160 + u * c - v * n, 122 + u * n + v * c];
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const dx = x - 160, dy = y - 122, u = dx * c + dy * n, v = -dx * n + dy * c;
        s.U[i] = u; s.Q[i] = v; s.T[i] = fbm(x * .03, y * .05) - .5;
        const road = Math.abs(v) < 58, z = Math.abs(u - 14) < 27 && Math.abs(v) < 51 && mod(v + 4.5, 17) < 9.5, worn = fbm(x * .14, y * .14) > .3;
        s.P[i] = road ? smooth(.56, .66, fbm(x * .022 + 3, y * .04 + 11)) : smooth(.62, .7, fbm(x * .03 + 30, y * .05)) * .8;
        let val = road ? .17 + (hash(x, y) - .5) * .045 : .3 + (hash(x, y) - .5) * .03;
        if (road && Math.abs(v) < 1.2 && Math.abs(u - 14) > 38 && mod(u, 26) < 15) { s.M0[i] = 2; val = .3; }
        else if (road && Math.abs(Math.abs(u - 14) - 34) < 1.6 && Math.abs(v) < 52) { s.M0[i] = 2; val = .3; }
        else if (z && worn) { s.M0[i] = 2; val = .42; }
        else if (!road) { s.M0[i] = 1; const e = Math.abs(v) - 58; if (e < 1.5) val = .56; else if (e < 4.5) val = v < 0 ? .2 : .42; else { const row = Math.floor(e / 11); if (mod(e, 11) < 1 || mod(u + (row & 1) * 9, 18) < 1) val -= .09; else val += (hash(row, Math.floor((u + (row & 1) * 9) / 18)) - .5) * .06; } }
        s.V0[i] = val + s.T[i] * .1;
      }
      s.lamps = [[s.at(74, -70), 0], [s.at(-58, 72), 1], [s.at(-74, -70), 0], [s.at(108, 72), 1]].map(([p]) => p);
      s.pool = new Float32Array(N);
      for (const [a, b] of s.lamps) for (let i = 0; i < N; i++) { const dx = i % W - a - 6, dy = ((i / W | 0) - b) * 1.3; s.pool[i] += .74 / (1 + (dx * dx + dy * dy) / 1300) ** 1.6; }
      s.drops = Array.from({ length: 240 }, (_, i) => [hash(i, 81), hash(i, 82), hash(i, 83), 10 + i % 7]);
      return s;
    },
    draw(g, t, s) {
      const { V, M, S } = g; S.fill(0); M.set(s.M0);
      // car rolls up, waits for the crossing to clear, drives on
      const cu = t < .16 ? mix(-430, -72, 1 - (1 - t / .16) ** 2) : t < .66 ? -72 : mix(-72, 330, smooth(.66, .98, t) ** 1.2);
      const going = t < .16 || t > .66, car = [cu, 29];
      const walkV = (a, b, d0, d1) => mix(a, b, clamp((t - d0) / (d1 - d0)));
      const people = [
        { p: s.at(12, walkV(-135, 190, .04, .85)), c: ['#7a1c34', '#c8323c', '#f45c48', '#ff9a70'], ph: t * 20, r: 14, top: tones('#2c2c50', '#48486c', '#8a7a88') },
        { p: s.at(26, walkV(190, -140, 0, .8)), c: ['#7a5020', '#d08a2c', '#f8bc48', '#ffe690'], ph: t * 20 + .3, r: 12, top: tones('#38304c', '#6a4c5c', '#b08078') },
        { p: s.at(mix(-190, 200, fract(t + .15)), -84), c: ['#161c3c', '#2a3560', '#465488', '#8088ac'], ph: t * 22, r: 14, top: tones('#1a1c38', '#2c3054', '#50587c') },
        { p: s.at(mix(215, -220, fract(t + .55)), 86), c: ['#14403c', '#1f645a', '#34907a', '#80c8a0'], ph: t * 22 + .5, r: 13, top: tones('#1a1c38', '#2c3054', '#50587c') }
      ].sort((a, b) => a.p[1] - b.p[1]);
      const heads = [[...s.at(cu + 34, 21)], [...s.at(cu + 34, 37)]], tail = s.at(cu - 36, 29);
      const ca = Math.cos(this.A), sa = Math.sin(this.A);
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const w = noise(x * .1, y * .12) - .5, P = s.P[i]; let L = s.pool[i];
        for (const [a, b] of s.lamps) { if (y <= b - 6 || y > b + 74 || Math.abs(x - a - 7) > 16) continue; const rx = x - a - 7 + w * 9; L += .55 * Math.exp(-rx * rx / 16) * smooth(74, 0, y - b) * (.35 + P) * (Math.sin(y * .9 + w * 8 + t * TAU * 6) > -.2 ? 1 : .35); }
        const du = s.U[i] - cu - 36, dv = s.Q[i] - 29;
        if (du > 0 && du < 190 && Math.abs(dv) < 110) { const sp = 11 + du * .22; for (const o of [-8, 8]) L += .66 * Math.exp(-(((dv - o) / sp) ** 2)) * smooth(190, 0, du) * smooth(-2, 12, du); }
        V[i] = s.V0[i] + L * (M[i] === 2 ? .8 : .62) + (P ? P * (.07 + w * .12) : 0);
      }
      const sh = (cx, cy, rx, ry, a) => { for (let j = -ry; j <= ry; j++) for (let i = -rx; i <= rx; i++) if ((i / rx) ** 2 + (j / ry) ** 2 < 1) { const X = Math.round(cx + i), Y = Math.round(cy + j); if (X >= 0 && Y >= 0 && X < W && Y < H) V[Y * W + X] -= a; } };
      for (const p of people) sh(p.p[0] + 3, p.p[1] + 3, p.r, p.r * .55, .13);
      for (let v = -17; v <= 17; v += .6) for (let u = -38; u <= 38; u += .6) { const q = s.at(cu + u, 29 + v), X = Math.round(q[0] + 2), Y = Math.round(q[1] + 4); if (X >= 0 && Y >= 0 && X < W && Y < H) { S[Y * W + X] = 1; } }
      for (let i = 0; i < N; i++) if (S[i]) V[i] = Math.min(V[i], .06);
      // ripples where drops land
      for (const [a, b, c0, n] of s.drops) {
        const cyc = t * n + c0, m = Math.floor(mod(cyc, n)), f = fract(cyc), x = fract(a + hash(m, a * 999 | 0)) * W, y = fract(b + hash(m, b * 999 | 0)) * H;
        if (f > .35) { const r = (f - .35) * 9 + .5, al = 1 - (f - .35) / .65; for (let q = 0; q < 14; q++) { const X = Math.round(x + Math.cos(q / 14 * TAU) * r), Y = Math.round(y + Math.sin(q / 14 * TAU) * r * .6); if (X >= 0 && Y >= 0 && X < W && Y < H) V[Y * W + X] += .15 * al; } }
      }
      g.resolve(this.ramps);
      // reflections of umbrellas in the wet road
      for (const p of people) for (let j = 2; j < 20; j++) { const w = p.r * .7 * Math.sin((j - 1) / 20 * Math.PI) + Math.sin(j * 1.7 + t * TAU * 8) * 1.6; if (j % 3 === 2) continue; for (let i = -w; i <= w; i++) g.blend(p.p[0] + i, p.p[1] + j, C(p.c[1]), .26 * (1 - j / 24)); }
      const drawCar = () => {
        const box = (h, u0, u1, v0, v1, f, rd = 3) => { for (let v = v0; v <= v1; v += .5) for (let u = u0; u <= u1; u += .5) { const eu = Math.min(u - u0, u1 - u), ev = Math.min(v - v0, v1 - v); if (eu < rd && ev < rd && Math.hypot(rd - eu, rd - ev) > rd) continue; const c = f(u, v, eu, ev); if (c) { const q = s.at(cu + u, 29 + v); g.put(q[0], q[1] - h, c); } } };
        const b = ['#10203c', '#1c3a5c', '#2f6280', '#58949c', '#a8ccb8'].map(C), gl = ['#0c1228', '#1c2a4c', '#4c6488', '#a4b4bc'].map(C);
        for (let h = 0; h < 10; h++) box(h, -36, 36, -15, 15, (u, v, eu, ev) => h < 3 ? (Math.abs(Math.abs(u) - 23) < 6 ? C('#080a18') : b[0]) : h < 9 ? (eu < 1 && u > 0 && Math.abs(Math.abs(v) - 9) < 4 && h > 3 && h < 8 ? C('#fffbe0') : eu < 1 && u < 0 && Math.abs(Math.abs(v) - 10) < 4 && h > 4 && h < 8 ? C(going ? '#c03040' : '#ff5048') : b[h > 6 ? 2 : 1]) : ev < 1.2 || eu < 1.2 ? b[4] : Math.abs(v) < .4 && u > 14 ? b[2] : b[3], 5);
        for (let h = 10; h < 18; h++) box(h, -26 + (h - 10) * .8, 15 - (h - 10) * 1.1, -13 + (h - 10) * .25, 13 - (h - 10) * .25, (u, v, eu, ev) => h < 17 ? (Math.abs(u + 5) < 1.2 && ev < 1 ? b[1] : eu < 1.4 && u > 0 ? gl[(v + h) % 9 < 2 ? 3 : 2] : gl[(u + h) % 14 < 2 ? 2 : 1]) : ev < 1 || eu < 1 ? b[4] : b[3], 3);
        for (const q of heads) g.glow(q[0] + 1, q[1] - 5, 12, C('#fff0b0'), .7);
        for (const o of [19, 39]) { const q = s.at(cu - 36, o); g.glow(q[0], q[1] - 6, going ? 6 : 10, C('#ff4a48'), going ? .4 : .75); }
        // rain bouncing on the roof
        for (let i = 0; i < 16; i++) { const m = Math.floor(t * 90 + i * 7), q = s.at(cu - 30 + hash(m, i) * 60, 16 + hash(i, m) * 26); g.put(q[0], q[1] - 11 - hash(i, 2) * 6, C('#c8d4dc')); }
      };
      const folk = p => {
        const { p: [x, y], r, c } = p, parts = person(p.ph, { dir: 1, stride: 2.8, legs: tones('#14162c', '#232844', '#484c6c'), shoes: tones('#0c0c1c', '#181a30', '#30344c'), top: p.top });
        stand(g, x, y, parts, 1.1, 1);
        const uy = y - 27 + Math.abs(Math.cos(p.ph * TAU)), col = c.map(C);
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          const a = Math.atan2(j, i) + .2, seg = fract(a / TAU * 8), edge = r * (.9 + .1 * Math.abs(seg - .5) * 2), d = Math.hypot(i, j); if (d > edge) continue;
          const lift = (1 - (d / r) ** 2) * 5, li = Math.cos(a + 2.1) * (d / r), rib = Math.min(seg, 1 - seg) * d < .55 && d > 2;
          g.put(x + i, uy + j * .68 - lift, rib ? col[Math.max(0, (li > .25 ? 2 : li > -.4 ? 1 : 0))] : col[li > .45 ? 3 : li > -.15 ? 2 : 1]);
        }
        g.put(x, uy - 6, col[3]); g.put(x, uy - 7, C('#e8e0d8'));
        for (let i = 0; i < 6; i++) { const m = Math.floor(t * 100 + i * 5); g.put(x + (hash(m, i) - .5) * r * 1.8, uy - 4 + (hash(i, m) - .5) * r - 1, C('#dfe6ec')); }
      };
      let done = false; const carY = s.at(cu, 29)[1];
      for (const p of people) { if (!done && p.p[1] > carY + 6) { drawCar(); done = true; } folk(p); } if (!done) drawCar();
      for (const [x, y] of s.lamps) {
        stroke(x, y, x, y - 58, 3, 2, (a, b, z) => g.put(a, b, C(z > 0 ? '#4c5478' : '#141834'))); stroke(x - 1, y - 58, x + 8, y - 61, 2, 2, (a, b) => g.put(a, b, C('#2a3054')));
        stroke(x - 2, y, x + 2, y, 3, 3, (a, b) => g.put(a, b, C('#141834')));
        g.glow(x + 8, y - 57, 24, C('#ffc070'), .6); stroke(x + 5, y - 58, x + 11, y - 58, 3, 3, (a, b, z) => g.put(a, b, C(z < 0 ? '#2a3054' : '#fff6d0')));
      }
      for (const [a, b, c0, n] of s.drops) { const cyc = t * n + c0, m = Math.floor(mod(cyc, n)), f = fract(cyc); if (f < .35) { const x = fract(a + hash(m, a * 999 | 0)) * W, y = fract(b + hash(m, b * 999 | 0)) * H, up = (1 - f / .35) * 90; for (let j = 0; j < 9; j++) g.blend(x + (up + j) * .16, y - up - j, C('#c8d4ee'), .66 - j * .05); } }
    }
  };

  // ---------- First kite ----------
  scenes.kite = {
    secs: 16,
    ramps: [
      ramp(['#1f2c50', '#29475c', '#3c6858', '#648a52', '#9dab54', '#d6c864', '#f8e694', '#fff8cc'], 22),
      ramp(['#3c3054', '#64485c', '#946a5c', '#c8986c', '#ecc88c', '#fff0c0'], 15)
    ],
    init() {
      const s = { B: new Float32Array(N), M0: new Uint8Array(N), S0: new Float32Array(N), K: new Float32Array(N) };
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const pc = 236 - x * .32 + Math.sin(x * .021 + .6) * 22 - 14, d = Math.abs(y - pc) + (noise(x * .2, y * .2) - .5) * 5;
        s.M0[i] = d < 8 ? 1 : 0;
        const col = Math.floor(hash(x, 5) * 7), bl = hash(x, Math.floor((y + col) / 6)), tip = mod(y + col, 6) / 6;
        s.B[i] = d < 8 ? .62 + (hash(x, y) - .5) * .12 - (Math.abs(d - 4) < 1.2 ? .09 : 0) : .46 + (fbm(x * .02, y * .035) - .5) * .28 + (bl - .5) * .15 + (bl > .6 ? (.5 - tip) * .13 : 0);
        s.K[i] = d;
      }
      s.tree = tree(903, 27, 1.05, tones('#3a2440', '#6a4048', '#d08858'));
      s.t2 = tree(77, 22, 1.1, tones('#3a2440', '#6a4048', '#d08858'));
      s.trees = [[14, 252, s.tree, 1], [84, 268, s.t2, .95]];
      s.leaves = [];
      for (const [x, y, tr, k] of s.trees) {
        cast(s.S0, x, y, tr.parts, k, 1.28, -.92, .9);
        tr.tips.forEach(([u, h], i) => { for (let j = 0; j < 5; j++) { const a = hash(i, j) * TAU, d = hash(j, i) * 8, U = u + Math.cos(a) * d, Hh = h + Math.sin(a) * d; s.leaves.push([x + U * k, y - Hh * k, hash(i * 7 + j, 3), i]); const L = Math.hypot(1.28, .92), sx = x + Hh * k * 1.28 + U * k * .64, sy = y - Hh * k * .92 + U * k * .4; for (let q = 0; q < 5; q++) mark(s.S0, sx + (hash(q, i + j) - .5) * 5, sy + (hash(i + j, q) - .5) * 4, .85); } });
      }
      s.leaves.sort((a, b) => a[1] - b[1]);
      s.flowers = Array.from({ length: 150 }, (_, i) => { const c = i % 9; return [mix(hash(c, 41) * W, hash(i, 42) * W, .3), mix(hash(c, 43) * H, hash(i, 44) * H, .3), i]; }).filter(f => !s.M0[(f[1] | 0) * W + (f[0] | 0)]);
      s.blow = Array.from({ length: 34 }, (_, i) => [hash(i, 91), hash(i, 92), hash(i, 93), 2 + i % 2]);
      return s;
    },
    draw(g, t, s) {
      const { V, M, S } = g; S.set(s.S0); M.set(s.M0);
      const kiteAt = q => [206 + Math.sin(q * TAU) * 50 + Math.sin(q * TAU * 3) * 8, 58 + Math.sin(q * TAU * 2) * 26 + Math.cos(q * TAU) * 7];
      const [kx, ky] = kiteAt(t), prev = kiteAt(t - .02), sway = clamp((kx - prev[0]) / 7, -1, 1);
      const px = 142 + Math.sin(t * TAU) * 10, py = 162 + Math.sin(t * TAU * 2) * 4, K = 1.35;
      const shadowAt = q => { const [a, b] = kiteAt(q); return [a + 24, b + 88 - (b - 58) * .5]; };
      const ks = shadowAt(t), dp = shadowAt(t - .035), dq = shadowAt(t - .045), dirD = dp[0] >= dq[0] ? 1 : -1;
      dp[0] -= dirD * 10; dp[1] += 9;
      const hand = [px + 7 * K, py - 25 * K];
      const kid = person(t * 24, { dir: 1, stride: 2.4, lean: -1.4 - sway, legs: tones('#2c2c58', '#4a5488', '#98a0b8'), shoes: tones('#7a2c3c', '#d84c44', '#ff9070'), top: tones('#a8782c', '#f0b83c', '#fff090'), scarf: tones('#8a2c44', '#d84850', '#ff8a70'),
        front: (l, h) => [[l, h - .5, l + 4, h + 1, 1.8, 1.5, tones('#a8782c', '#f0b83c', '#fff090')], [l + 4, h + 1, 7, 25, 1.4, 1.2, SKIN]], back: [[-1.4 - sway, 17, 3, 18, 1.6, 1.4, tones('#a8782c', '#d89c34', '#f0b83c')], [3, 18, 6, 23, 1.3, 1.2, SKIN]] });
      const pup = dog(t * 52, dirD, tones('#8a6a78', '#ecd8c0', '#fffbe8'));
      cast(S, px, py, kid, K, 1.28, -.92); cast(S, dp[0], dp[1], pup, 1.15, 1.28, -.92);
      const kite = (cx, cy, f, z = 1) => { const a = .5 + sway * .5, c = Math.cos(a), n = Math.sin(a); for (let v = -13; v <= 19; v += .5) { const w = v < 0 ? 10 * (1 + v / 13) : 10 * (1 - v / 19); for (let u = -w; u <= w; u += .5) f(cx + (u * c - v * n) * z, cy + (u * n + v * c) * z, u, v); } return (v) => [cx - v * n * z, cy + v * c * z]; };
      kite(ks[0], ks[1], (x, y) => mark(S, x, ks[1] + (y - ks[1]) * .6, .85), .9);
      for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const a = noise((x + y * .55) * .03 - t * 24, (y - x * .35) * .011 + 3, 12), b = noise((x + y * .4) * .07 - t * 48, y * .05, 24), gust = smooth(.52, .9, a) * .17 + (b - .5) * .09;
        V[i] = s.B[i] + (M[i] ? 0 : gust) - S[i] * (M[i] ? .34 : .3) + smooth(330, 0, x + (H - y)) * .1 - smooth(120, 0, y) * .05;
      }
      g.resolve(this.ramps);
      for (const [x, y, i] of s.flowers) { const dx = Math.sin(t * TAU * 6 + x * .04) > .3 ? 1 : 0, c = i % 9 % 3; g.put(x, y + 1, C('#3c6858')); g.put(x + dx, y, C(['#fff8e0', '#ff8a70', '#e8a8d8'][c])); if (i % 2) g.put(x + dx + 1, y, C(['#ffe08c', '#d84c50', '#b478b8'][c])); }
      for (let i = 0; i < 70; i++) { const x = hash(i, 11) * W, y = hash(i, 12) * H; if (s.K[(y | 0) * W + (x | 0)] < 9) continue; const lit = S[(y | 0) * W + (x | 0)] < .3; tuft(g, x, y, 4, 6, lit ? tones('#648a52', '#b8bc5c', '#f8e694') : tones('#29475c', '#3c6858', '#648a52'), i, Math.sin(t * TAU * 5 + x * .04 + y * .02) * 1.5 + 1.5); }
      stand(g, dp[0], dp[1], pup, 1.15); stand(g, px, py, kid, K);
      // string, kite, tail
      const sag = 9 + Math.sin(t * TAU * 4) * 3; stroke(hand[0], hand[1], kx, ky, 1, 1, (x, y, z, k) => g.blend(x, y + Math.sin(k * Math.PI) * sag, C('#fffbe8'), .8));
      const tailAt = kite(kx, ky, (x, y, u, v) => g.put(x, y, C(Math.abs(u) < .5 || Math.abs(v) < .5 ? '#fff0c8' : u < 0 ? (v < 0 ? '#ff8458' : '#e84c50') : (v < 0 ? '#d83c54' : '#9c2c58'))));
      let [tx, ty] = tailAt(19);
      for (let j = 0; j < 30; j++) { const x = tx - j * .5 * sway * 1.6 - j * .55 + Math.sin(j * .33 - t * TAU * 12) * j * .16, y = ty + j * .95; g.put(x, y, C('#fff0c8')); if (j % 7 === 5) { const c = C(j % 2 ? '#ffd860' : '#ff8458'); for (const d of [-1, 1]) { g.put(x + d, y, c); g.put(x + d * 2, y - 1, c); g.put(x + d * 2, y + 1, c); g.put(x + d * 2, y, c); } } }
      // foreground trees
      for (const [x, y, tr, k] of s.trees) stand(g, x, y, tr.parts, k);
      const LC = ['#7a2c48', '#b84044', '#e06a3c', '#f89c44', '#ffcc60', '#fff0a0'].map(C);
      for (const [x, y, r, i] of s.leaves) { const o = Math.sin(t * TAU * 5 + x * .06 + i) > .35 ? 1 : 0, b = clamp(1 + r * 3.4 + (x < 40 ? .5 : 0) | 0, 0, 5); g.put(x + o, y, LC[b]); g.put(x + o + 1, y, LC[Math.max(0, b - 1)]); g.put(x + o, y + 1, LC[Math.max(0, b - 1)]); g.put(x + o + 1, y + 1, LC[Math.max(0, b - 2)]); if (r > .5) g.put(x + o - 1, y, LC[b]); }
      for (const [a, b, c, n] of s.blow) { const k = fract(t * n + a), x = mix(-20, 350, k), y = b * 260 - k * 60 + Math.sin((k * 3 + c) * TAU) * 9, f = Math.sin((k * 9 + c) * TAU); g.put(x, y, LC[2 + (c * 4 | 0)]); g.put(x + 1, y + (f > 0 ? 1 : 0), LC[2 + (c * 4 | 0)]); if (f > .4) g.put(x, y + 1, LC[1 + (c * 3 | 0)]); if (y + 26 < H) g.blend(x + 14, y + 22, C('#29475c'), .45); }
    }
  };

  // ---------- player ----------
  const mount = (canvas, id, { fps = 20, autoplay = true, start = .4, onframe } = {}) => {
    const sc = scenes[id], g = new Surface(), ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H; canvas.style.imageRendering = 'pixelated';
    const img = ctx.createImageData(W, H), out = new Uint32Array(img.data.buffer), state = sc.init();
    let t = start, playing = autoplay, seen = true, last = 0;
    const render = v => { t = mod(v, 1); sc.draw(g, t, state); out.set(g.px); ctx.putImageData(img, 0, 0); onframe?.(t); };
    const tick = now => {
      requestAnimationFrame(tick);
      if (!playing || !seen) { last = now; return; }
      const dt = now - last; if (dt < 1000 / fps - 2) return;
      last = now; render(t + Math.min(dt, 200) / 1000 / sc.secs);
    };
    new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }).observe(canvas);
    render(t); requestAnimationFrame(tick);
    return { render, get playing() { return playing; }, set playing(v) { playing = v; }, secs: sc.secs };
  };
  self.PixelScenes = { mount, names: Object.keys(scenes), W, H };
})();
