/* Pixel scenes: 200 looping, dithered pixel-art scenes drawn entirely in code.
   Ten settings with twenty variations each, from 'shore-1' to 'sea-20'.
   Usage: PixelScenes.mount(canvas, 'lake-7'), or by nickname: 'tide', 'lanterns', 'rain', 'kite'
   Every scene is a pure function of t in [0,1), 60 seconds long, so it loops without a seam:
   anything periodic runs a whole number of cycles per loop, and anything that comes and goes does so off screen. */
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
    // colour grade for the time of day: lift, gain, gamma and desaturation
    grade(m) {
      if (!m || !m.hi) return;
      m.lut ??= [0, 1, 2].map(c => Float32Array.from({ length: 256 }, (_, i) => m.lo[c] + (m.hi[c] - m.lo[c]) * (i / 255) ** (m.g ?? 1)));
      const [R, G, B] = m.lut, d = m.d ?? 0, px = this.px;
      for (let i = 0; i < N; i++) {
        const p = px[i]; let r = p & 255, g = p >> 8 & 255, b = p >> 16 & 255;
        if (d) { const l = r * .3 + g * .59 + b * .11; r += (l - r) * d; g += (l - g) * d; b += (l - b) * d; }
        px[i] = (255 << 24 | B[b | 0] << 16 | G[g | 0] << 8 | R[r | 0]) >>> 0;
      }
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

  const tri = h => { const c = rgb(h), m = (t, k) => pack(...c.map((v, i) => Math.round(mix(v, t[i], k)))); return [m([38, 22, 66], .45), C(h), m([255, 240, 190], .42)]; };
  const pick = (a, i) => a[mod(i | 0, a.length)];
  const SKINS = ['#d98f6c', '#b06a4c', '#8a5040', '#e8ac84'].map(tri), HAIRS = ['#3d2a3a', '#6b4034', '#1c1a2c', '#c08a48', '#a8503c', '#b8b0b8'].map(tri);
  const CLOTH = ['#e0604e', '#f0b83c', '#3f8f8a', '#4a62a8', '#e88aa0', '#f0e4cc', '#7c4a8c', '#58905a', '#d8783c', '#2f3c64'].map(tri);
  const PANTS = ['#3b4d80', '#54405c', '#6a5a50', '#2c3450', '#8a7c78'].map(tri);

  const person = (ph, o) => {
    const s = Math.sin(ph * TAU), c = Math.cos(ph * TAU), st = o.stride ?? 3.2, d = o.dir ?? 1, bob = Math.abs(c) * .7, skin = o.skin ?? SKIN;
    const hip = 10 + bob, sh = 17.5 + bob, lean = (o.lean ?? .6) * d;
    const arm = (a, b) => [[lean, sh - .5, lean + a[0], a[1] + bob, 1.6, 1.3, o.top], [lean + a[0], a[1] + bob, lean + b[0], b[1] + bob, 1.3, 1.2, skin]];
    return [
      ...(o.back ?? arm([-s * 2.6 * d - 1, 13.5], [-s * 4 * d, 11])),
      ...(o.pack ? [[lean - 3 * d, sh - 5, lean - 3 * d, sh, 3, 3.4, o.pack]] : []),
      [-.6, hip, -s * st * d, Math.max(0, c * 1.8), 2, 1.6, o.legs], [.6, hip, s * st * d, Math.max(0, -c * 1.8), 2, 1.6, o.legs],
      [-s * st * d, Math.max(0, c * 1.8), (-s * st + 1) * d, Math.max(0, c * 1.8), 1, 1, o.shoes], [s * st * d, Math.max(0, -c * 1.8), (s * st + 1) * d, Math.max(0, -c * 1.8), 1, 1, o.shoes],
      ...(o.skirt ? [[lean * .3, hip + 1, 0, 5 + bob, 4, 7, o.skirt]] : []),
      [0, hip - 1, lean, sh, 4.2, 4, o.top],
      [lean, sh, lean * 1.3, sh + 1.5, 1.6, 1.6, skin],
      [lean * 1.4, sh + 1.6, lean * 1.5, sh + 5, 3.4, 3.4, skin],
      [lean * 1.3 - .3 * d, sh + 4, lean * 1.4 - .3 * d, sh + 5.8, 4, 3, o.hair ?? HAIR],
      ...(o.long ? [[lean - 1.4 * d, sh + 5, lean - 1.8 * d, sh - 1, 2, 2, o.hair]] : []),
      ...(o.brim ? [[lean - 3.6, sh + 4.6, lean + 4.4, sh + 4.6, 1.2, 1.2, o.brim], [lean - 1.6, sh + 5.6, lean + 2, sh + 5.6, 2, 2, o.brim]] : []),
      ...(o.scarf ? [[lean - .5, sh + .6, lean + .5, sh + .6, 2, 2, o.scarf], [lean - d, sh + .5, lean - 5 * d, sh + 1 + s, 1.6, 1.2, o.scarf]] : []),
      ...(o.board ? [[lean - 9 * d, 11, lean + 9 * d, 14, 3, 3, o.board]] : []),
      ...(o.balloon ? [[lean + 3 * d, 13, lean + 1 + s, 34, 1, 1, tones('#fff0dc', '#fff0dc', '#fff0dc')], [lean + 1 + s, 35, lean + 1 + s, 41, 5, 5, o.balloon], [lean + 1 + s, 37, lean + 1 + s, 40, 7, 7, o.balloon]] : []),
      ...(o.front ? o.front(lean, sh) : arm([s * 2.6 * d + 1, 13.5], [s * 4 * d, 11]))
    ];
  };
  // a random passer-by; returns a description that person() can draw
  const folk = (r, kind = 'mild') => {
    const o = { skin: pick(SKINS, r() * 4), hair: pick(HAIRS, r() * 6), top: pick(CLOTH, r() * 10), legs: pick(PANTS, r() * 5), shoes: pick(PANTS, r() * 5), k: r() < .22 ? 1 : 1.3 + r() * .12, stride: 2.8 + r() * .8, long: r() < .4 };
    const e = r();
    if (r() < .35) o.skirt = pick(CLOTH, r() * 10);
    if (kind === 'cold') { o.scarf = pick(CLOTH, r() * 10); if (r() < .6) o.hair = pick(CLOTH, r() * 10); if (r() < .3) o.pack = pick(CLOTH, r() * 10); }
    else if (e < .2) o.brim = tri('#e8c070'); else if (e < .4) o.pack = pick(CLOTH, r() * 10); else if (e < .52) o.balloon = pick(CLOTH, r() * 5);
    else if (e < .66 && kind === 'beach') o.board = pick(CLOTH, r() * 10);
    if (kind === 'beach' && r() < .5) o.shoes = o.skin;
    return o;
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

  const DOGS = ['#96603f', '#ecd8c0', '#3a3444', '#d89c54', '#b8a8a0'].map(tri);
  const bike = (ph, d, o) => {
    const ring = (u) => Array.from({ length: 10 }, (_, i) => [u + Math.cos(i / 10 * TAU) * 4.6, 5 + Math.sin(i / 10 * TAU) * 4.6, u + Math.cos((i + 1) / 10 * TAU) * 4.6, 5 + Math.sin((i + 1) / 10 * TAU) * 4.6, 1, 1, tones('#2a2440', '#2a2440', '#6a6078')]);
    const s = Math.sin(ph * TAU) * 2, c = Math.cos(ph * TAU) * 2, f = o.pack ?? CLOTH[2];
    return [...ring(-7 * d), ...ring(7 * d), [-7 * d, 5, -2 * d, 12, 1.2, 1.2, f], [-2 * d, 12, 5.5 * d, 12, 1.2, 1.2, f], [5.5 * d, 13, 7 * d, 5, 1.2, 1.2, f], [0, 5, -2 * d, 12, 1.2, 1.2, f],
      [-2 * d, 13, (1.5 + s * .4) * d, 9 + c * .5, 2, 1.8, o.legs], [(1.5 + s * .4) * d, 9 + c * .5, s * d, 5 + c, 1.8, 1.4, o.legs],
      [-2 * d, 13, 1 * d, 20, 4, 3.8, o.top], [1 * d, 19, 5.5 * d, 14.5, 1.6, 1.3, o.top], [1.6 * d, 21.5, 1.8 * d, 25, 3.4, 3.4, o.skin], [1.3 * d, 24.6, 1.5 * d, 26.4, 4, 3, o.hair]];
  };
  const sheep = (ph, d) => { const s = Math.sin(ph * TAU) * 1.3, w = tones('#a8a0b4', '#f0e8dc', '#fffdf0'), b = tones('#241c30', '#3c3044', '#6a5868'); return [[-3 * d, 4, (-3 + s) * d, 0, 1.2, 1, b], [3 * d, 4, (3 - s) * d, 0, 1.2, 1, b], [-4.2 * d, 6, 4 * d, 6, 3.4, 3.4, w], [-3.2 * d, 6, 3 * d, 6, 5.4, 5.4, w], [-2 * d, 6.4, 1.8 * d, 6.4, 7, 7, w], [4.4 * d, 7.4, 6.6 * d, 6.4, 3, 2.4, b]]; };
  const deer = (ph, d) => { const s = Math.sin(ph * TAU) * 2.2, c = tri('#a06c4c'); return [[-4 * d, 9, (-4 + s) * d, 0, 1.4, 1, c], [4 * d, 9, (4 - s) * d, 0, 1.4, 1, c], [-3.4 * d, 9, (-3.4 - s) * d, 0, 1.4, 1, c], [3.6 * d, 9, (3.6 + s) * d, 0, 1.4, 1, c], [-4.6 * d, 11, 4.4 * d, 11.4, 4.6, 4.4, c], [4.4 * d, 12, 7 * d, 18, 2.6, 2, c], [7 * d, 19, 10 * d, 18, 2.6, 1.6, c], [6.6 * d, 20, 5 * d, 26, 1, 1, HAIRS[1]], [5.8 * d, 23, 8.4 * d, 26, 1, 1, HAIRS[1]], [-5 * d, 12, -6 * d, 11, 2, 1, [c[2], c[2], c[2]]]]; };
  const camel = (ph, d, load) => { const s = Math.sin(ph * TAU) * 2.4, c = tri('#c08c58'); return [[-5 * d, 10, (-5 + s) * d, 0, 1.6, 1.2, c], [5 * d, 10, (5 - s) * d, 0, 1.6, 1.2, c], [-4 * d, 10, (-4 - s) * d, 0, 1.6, 1.2, c], [4.4 * d, 10, (4.4 + s) * d, 0, 1.6, 1.2, c], [-6 * d, 12, 6 * d, 12, 5, 5, c], [-1 * d, 14, -.4 * d, 18, 6, 2.4, c], [6 * d, 12, 9 * d, 12, 3, 2.6, c], [9 * d, 12, 10 * d, 19, 2.4, 2, c], [10 * d, 20, 13 * d, 19, 2.6, 1.8, c], [-6.4 * d, 13, -7.4 * d, 8, 1, 1, c], [-3.6 * d, 13, 2.6 * d, 13, 6, 6, load], [-3 * d, 10, 2 * d, 10, 1, 1, [load[2], load[2], load[2]]]]; };

  // ---------- still scenery, recorded once as a list of pixels ----------
  const sprite = (x, y, fn) => {
    const m = new Map(); x = Math.round(x); y = Math.round(y);
    fn({ put(a, b, c) { m.set((Math.round(b) + 2048) * 4096 + Math.round(a) + 2048, c); } });
    return { x, y, d: [...m].map(([k, c]) => [k % 4096 - 2048, Math.floor(k / 4096) - 2048, c]) };
  };
  const show = (g, s, sway = 0) => { for (const [x, y, c] of s.d) g.put(sway ? x + Math.round(sway * (s.y - y) / 40) : x, y, c); };
  const castSprite = (buf, s, sx, sy, v = 1) => {
    const L = Math.hypot(sx, sy), a = Math.abs(sy / L) * 1.1, b = sx / L * .5;
    for (const [x, y] of s.d) { const h = s.y - y, u = x - s.x; if (h < 0) continue; const p = s.x + h * sx + u * a, q = s.y + h * sy + u * b; mark(buf, p, q, v); mark(buf, p + 1, q, v); mark(buf, p, q + 1, v); }
  };
  const LEAF = { autumn: ['#7a2c48', '#b84044', '#e06a3c', '#f89c44', '#ffcc60', '#fff0a0'], cherry: ['#7a3c6c', '#b85c88', '#e488a4', '#f8b4bc', '#ffdcd8', '#fff6ee'], green: ['#1c3c4c', '#2c5c50', '#4a8450', '#80ac54', '#c0cc68', '#f0eca0'], gold: ['#6a4440', '#a87038', '#d8a03c', '#f4cc54', '#ffe88c', '#fffbd0'], teal: ['#16304c', '#1e505c', '#2f7c70', '#5ca888', '#a4d0a0', '#e4f4c8'] };
  for (const k in LEAF) LEAF[k] = LEAF[k].map(C);
  const BARK = tones('#3a2440', '#6a4048', '#d08858');
  const leafTree = (x, y, seed, size, col, sparse = 5) => sprite(x, y, g => {
    const tr = tree(seed, size, 1.1, BARK); stand(g, x, y, tr.parts); if (!col) return;
    const l = []; tr.tips.forEach(([u, h], i) => { for (let j = 0; j < sparse; j++) { const a = hash(i, j + seed) * TAU, d = hash(j + seed, i) * size * .3; l.push([x + u + Math.cos(a) * d, y - h - Math.sin(a) * d, hash(i * 7 + j, 3)]); } });
    const lo = Math.min(...l.map(p => p[0])), hi = Math.max(...l.map(p => p[0]));
    l.sort((a, b) => a[1] - b[1]).forEach(([p, q, r]) => { const b = clamp(1.2 + r * 3 + (1 - (p - lo) / (hi - lo)) * 1.6 | 0, 0, 5); for (const [i, j, e] of [[0, 0, 0], [1, 0, 0], [0, 1, 1], [1, 1, 1], [-1, 0, 0]]) g.put(p + i, q + j, col[Math.max(0, b - e)]); });
  });
  const pine = (x, y, h, seed, c, snow) => sprite(x, y, g => {
    stroke(x, y, x, y - 5, 3, 3, (a, b, s) => g.put(a, b, BARK[s < 0 ? 1 : 0]));
    for (let i = 3; i <= h; i++) {
      const f = i / h, tier = fract(f * (h > 45 ? 6 : 4.5)), w = (1 - f) * h * .3 * (1.15 - tier * .55) + .6;
      for (let u = -Math.round(w); u <= w; u++) { const n = hash(x + u * 3, i + seed) * .7, l = -u / (w + 1) + n - tier * .5; const white = snow && tier > .45 && hash(u + seed, i) < .3 + tier * .7 && l > -.6; g.put(x + u, y - i + Math.abs(u) * .22, white ? (l > .1 ? snow[2] : snow[1]) : c[l > .55 ? 2 : l > -.2 ? 1 : 0]); }
    }
  });
  const rock = (x, y, r, seed, c = tones('#40385c', '#75688a', '#c8aca4')) => sprite(x, y, g => { for (let j = -r; j <= r * .55; j++) for (let i = -r * 1.3; i <= r * 1.3; i++) { const e = r * (.75 + noise(i / (Math.hypot(i, j) + .1) * 1.2 + 9, j / (Math.hypot(i, j) + .1) * 1.2 + 9 + seed * 5) * .5), d = Math.hypot(i / 1.25, j < 0 ? j : j * 1.8); if (d > e) continue; const l = (-i * .6 - j) / r + (hash(x + i | 0, y + j | 0) - .5) * .5; g.put(x + i, y + j, c[l > .45 ? 2 : l > -.25 ? 1 : 0]); } });
  const palm = (x, y, h, seed) => sprite(x, y, g => {
    const b = (hash(seed, 1) - .5) * 26, tx = x + b, ty = y - h, c = tones('#1c4450', '#3c7c58', '#b0c060');
    for (let i = 0; i <= h; i++) { const k = i / h, px = x + b * k * k; for (let j = -1; j <= 1; j++) g.put(px + j, y - i, C(i % 4 === 0 ? '#5a3c4c' : j < 0 ? '#d8a878' : j ? '#7a5058' : '#a87868')); }
    for (let a = 0; a < 9; a++) { const an = a / 9 * TAU + hash(seed, 2), L = h * (.5 + hash(seed, a + 5) * .14); let q = [tx, ty]; for (let i = 1; i <= 14; i++) { const k = i / 14, p = [tx + Math.cos(an) * L * k, ty + Math.sin(an) * L * .5 * k - Math.sin(k * 2.2) * 7 + k * k * 12]; stroke(q[0], q[1], p[0], p[1], 2, 2, (m, n) => g.put(m, n, c[Math.sin(an) > .2 ? 1 : 2])); if (i > 2) for (const d of [-1, 1]) stroke(p[0], p[1], p[0] - Math.cos(an) * 3 + d * Math.sin(an) * 3, p[1] + 4 * (1 - k * .5), 1, 1, (m, n) => g.put(m, n, c[d > 0 ? 0 : 1])); q = p; } }
    for (const i of [-2, 1]) stroke(tx + i, ty + 2, tx + i + 1, ty + 2, 2, 2, (m, n) => g.put(m, n, C('#7a4438')));
  });
  // box with walls and a lid; at(u,v) maps the footprint to the screen
  const slab = (g, at, h0, h1, u0, u1, v0, v1, side, top) => {
    for (let h = h0; h < h1; h++) {
      for (let u = u0; u <= u1; u += .7) for (const v of [v0, v1]) { const c = side(u, v, h, 0), p = c && at(u, v); if (c) g.put(p[0], p[1] - h, c); }
      for (let v = v0; v <= v1; v += .7) for (const u of [u0, u1]) { const c = side(u, v, h, 1), p = c && at(u, v); if (c) g.put(p[0], p[1] - h, c); }
    }
    for (let v = v0; v <= v1; v += .6) for (let u = u0; u <= u1; u += .6) { const c = top(u, v, Math.min(u - u0, u1 - u), Math.min(v - v0, v1 - v)), p = c && at(u, v); if (c) g.put(p[0], p[1] - h1, c); }
  };
  const frame = (x, y, a, sq = 1) => { const c = Math.cos(a), s = Math.sin(a); return (u, v) => [x + u * c - v * s, y + (u * s + v * c) * sq]; };
  // small open boat, used for rowing boats, canoes and boats pulled up on the sand
  const hull = (g, at, L, B, H1, c, lift = 0) => {
    for (let h = 0; h < H1; h++) for (let v = -B - 2; v <= B + 2; v += .5) for (let u = -L - 2; u <= L + 2; u += .5) {
      const LL = L + h * .5, e = (B + h * .3) * (1 - Math.abs(u / LL) ** 2.6), d = e - Math.abs(v); if (d < 0) continue;
      const k = d < 1.4 ? c[h < H1 - 2 ? (h > 2 ? 2 : 1) : (u > L * .2 ? 5 : 4)] : h === 1 ? c[(Math.round(v) & 3) === 0 ? 1 : 2] : h === H1 - 3 && (Math.abs(u + L * .37) < 2 || Math.abs(u - L * .42) < 2) ? c[4] : 0;
      if (k) { const p = at(u, v); g.put(p[0], p[1] - h - lift, k); }
    }
  };
  const hue6 = h => { const [d, m, l] = tri(h); const t = (a, b, k) => pack(...[0, 8, 16].map(s => Math.round(mix(a >> s & 255, b >> s & 255, k)))); return [t(d, C('#181030'), .5), d, t(d, m, .5), m, l, t(l, C('#ffffff'), .4)]; };
  const WOOD = ['#2a1a34', '#4a2a3c', '#7a4440', '#b86c48', '#f0a860', '#ffd890'].map(C);

  // ---------- light and weather ----------
  const MOOD = {
    gold: { n: 'Golden hour' },
    noon: { n: 'Clear midday', lo: [0, 4, 14], hi: [246, 255, 255], g: .9 },
    dawn: { n: 'Pink dawn', lo: [44, 22, 66], hi: [255, 226, 232], g: 1.05 },
    dusk: { n: 'Violet dusk', lo: [22, 12, 62], hi: [236, 172, 196], g: 1.18, dark: 1 },
    grey: { n: 'Overcast', lo: [28, 36, 52], hi: [220, 230, 236], g: 1, d: .4 },
    moon: { n: 'Moonlit', lo: [8, 12, 46], hi: [136, 178, 232], g: 1.25, d: .35, dark: 1 },
    storm: { n: 'Stormy', lo: [10, 28, 44], hi: [182, 220, 214], g: 1.12, d: .25 },
    ember: { n: 'Red sunset', lo: [50, 10, 38], hi: [255, 192, 136], g: 1.08 }
  };
  const birds = (r, n = 1) => {
    const f = Array.from({ length: n }, () => ({ t0: r(), y: 20 + r() * 150, d: r() < .5 ? 1 : -1, s: r() * 60 - 30, m: 2 + r() * 5 | 0 }));
    const each = (t, cb) => { for (const b of f) { const k = mod(t - b.t0, 1) / .2; if (k > 1) continue; for (let i = 0; i < b.m; i++) cb(mix(-70, 390, b.d > 0 ? k : 1 - k) - Math.ceil(i / 2) * 15 * b.d, b.y + b.s * k + Math.ceil(i / 2) * (i % 2 ? 9 : -9), Math.sin(t * TAU * 90 + i)); } };
    return {
      shade: (S, t) => each(t, (x, y, f) => { for (const d of [-1, 1]) stroke(x + 60, y + 44, x + 60 + d * 8, y + 41 - f * 2, 2, 1, (p, q) => mark(S, p, q, .7)); }),
      draw: (g, t) => each(t, (x, y, f) => { for (const d of [-1, 1]) { stroke(x, y, x + d * 5, y - 2 - f * 2, 2, 1, (p, q) => g.put(p, q, C('#fff8e6'))); stroke(x + d * 5, y - 2 - f * 2, x + d * 9, y - f * 3, 1, 1, (p, q) => g.put(p, q, C('#8a7a96'))); } g.put(x, y + 1, C('#e8c8a8')); })
    };
  };
  const snowfall = (g, t, n, c = C('#ffffff')) => { for (let i = 0; i < n; i++) { const v = 5 + i % 5, y = fract(hash(i, 62) + t * v) * 260 - 10, x = mod(hash(i, 61) * 340 + y * .25 + Math.sin((t * (7 + i % 4) + hash(i, 3)) * TAU) * 7, 340) - 10; i % 9 ? g.blend(x, y, c, .85) : g.glow(x, y, 4, c, .75); } };
  const drift = (g, t, n, cols, up = .22) => { for (let i = 0; i < n; i++) { const v = 5 + i % 4, k = fract(t * v + hash(i, 91)), x = mix(-20, 350, k), y = hash(i, 92) * 280 - k * 320 * up + Math.sin((k * 3 + hash(i, 93)) * TAU) * 9, f = Math.sin((k * 9 + hash(i, 94)) * TAU), c = cols[1 + hash(i, 95) * (cols.length - 2) | 0]; g.put(x, y, c); g.put(x + 1, y + (f > 0 ? 1 : 0), c); if (f > .4) g.put(x, y + 1, cols[0]); } };
  const flies = (g, t, n, c = '#d8ff8c') => { for (let i = 0; i < n; i++) { const m = 3 + i % 4, k = hash(i, 63), a = smooth(.1, 1, Math.sin((t * m * 3 + k) * TAU)), x = hash(i, 61) * W + Math.sin((t * m + k) * TAU) * 16, y = hash(i, 62) * H + Math.sin((t * m * 2 + k) * TAU) * 9; g.glow(x, y, 5, C(c), a * .5); if (a > .2) g.put(x, y, C('#f8ffd0')); } };
  const smoke = (g, src, t, n, life, c, a) => { for (let i = 0; i < n; i++) { const k = fract(i / n + t * Math.round(1 / life)), age = k * life, p = src(t - age); if (p) g.glow(p[0] + k * 26 + Math.sin(k * 7 + i) * 3, p[1] - k * 34, Math.round(3 + k * 9), c, a * (1 - k) * smooth(0, .1, k)); } };
  const clouds = (x, y, t, s) => noise(x * .012 - t * 8 + s, y * .017 + s, 8) * .58 + noise(x * .03 - t * 20, y * .042 + s, 20) * .28 + noise(x * .072 - t * 48, y * .1, 48) * .14;

  // people (or anything) who cross the picture: evenly spread through the loop, off screen at both ends
  const crew = (r, n, dur, make) => Array.from({ length: n }, (_, i) => ({ t0: (i + r() * .5) / n, dur, d: r() < .5 ? 1 : -1, ...make(i) }));
  const active = (list, t) => list.flatMap(a => { const k = mod(t - a.t0, 1) / a.dur; return k < 1 ? [{ a, k: a.d > 0 ? k : 1 - k, w: k }] : []; });
  // draw a list of [y, fn] back to front
  const inOrder = l => l.sort((a, b) => a[0] - b[0]).forEach(i => i[1]());

  const LIGHTS = [ // night ramps, from dark water or road to lamplight
    ['Violet', ['#080c26', '#0f1638', '#1b2452', '#332c69', '#5f3a78', '#a04e74', '#dc7560', '#f8ac62', '#ffe09a']],
    ['Emerald', ['#04121c', '#082230', '#0f3844', '#1a5454', '#3c7858', '#8c9c54', '#dcbc5c', '#ffe08a', '#fff6c8']],
    ['Crimson', ['#10081c', '#200e30', '#381840', '#5c224c', '#90344c', '#c85848', '#f08c50', '#ffc070', '#ffeab0']],
    ['Sapphire', ['#070e30', '#0e1c4e', '#16326e', '#244f8c', '#4478a4', '#80a4ac', '#d0c49c', '#ffe09a', '#fff6d0']],
    ['Smoky', ['#0e0e1c', '#1a1a2c', '#2a2a40', '#444056', '#6c5a68', '#a4806c', '#dcac74', '#ffd890', '#fff4cc']]
  ];

  // pair every variation number with a feature (v % B) and a mood so that no pairing repeats within a family
  const moodFor = (v, A, B, step) => ((v / B | 0) * step + v % B) % A;

  const families = {};
  // =====================================================================
  // Each family takes a variation number (0 to 19) and returns { name, ramps, flip, init(), draw(g, t, state) }

  // ---------- shore ----------
  families.shore = v => {
    const r = rng(1000 + v * 97), moods = ['gold', 'noon', 'dawn', 'ember', 'grey', 'dusk', 'storm', 'moon'], mood = MOOD[moods[moodFor(v, 8, 5, 3)]];
    const decor = pick(['fence', 'parasols', 'palms', 'rocks', 'boats'], v), what = { fence: 'with a dune fence', parasols: 'with parasols', palms: 'under palms', rocks: 'with rock pools', boats: 'with beached boats' }[decor];
    const sands = [['#51406e', '#84597a', '#b97877', '#dc9c7c', '#f2c08c', '#fcdca6', '#ffeec4'], ['#5a5480', '#8c7c98', '#b8a4ac', '#dcc8bc', '#f2e4cc', '#fff4e0', '#fffcf0'], ['#1c1a34', '#2c2a48', '#40405c', '#585870', '#787484', '#a09494', '#d0bca8'], ['#5c3c6c', '#945880', '#c87c8c', '#e8a098', '#f8c4b0', '#ffdcc8', '#fff0e0']];
    const wets = [['#33305c', '#54466f', '#83627f', '#b18487', '#d9ab94', '#f6d3ac'], ['#3a4470', '#5c6488', '#8488a0', '#aca8b4', '#d0c8c4', '#f0e8d8'], ['#10122a', '#1a1e3a', '#282c4a', '#3c4058', '#5c5c70', '#8c8488'], ['#40305c', '#684470', '#985c80', '#c08090', '#e0a8a4', '#fcd0bc']];
    const seas = [['#1c2a58', '#26467a', '#356f93', '#579da4', '#92c8b4', '#d8e6c4', '#fff6dc'], ['#14406c', '#1a6890', '#2494a8', '#4cc0b8', '#90e0c8', '#d4f4dc', '#ffffff'], ['#182444', '#243c60', '#34587c', '#507c98', '#84a8b4', '#c4d4d0', '#ffffff']];
    const sd = v === 0 ? 0 : v * 3 % 4, tilt = v === 0 ? .434 : .22 + r() * .34, off = v === 0 ? 142 : 104 + r() * 44, nx = Math.sin(tilt), ny = Math.cos(tilt), SX = 1.5, SY = .62, waves = 11 + v % 4;
    const reach = (x, y, t) => { const a = mod(t * waves + (x * ny - y * nx) * .0012, waves), p = a - Math.floor(a), q = p < .32 ? smooth(0, .32, p) : 1 - smooth(.32, 1, p); return q * (18 + 20 * hash(Math.floor(a), v + 5)) - 8; };
    return {
      name: `${mood.n}, shore ${what}`, flip: v % 2 === 1, ramps: [ramp(sands[sd], 17), ramp(wets[sd], 15), ramp(pick(seas, v), 17)],
      init() {
        const s = { D: new Float32Array(N), T: new Float32Array(N), F: new Float32Array(N), S0: new Float32Array(N), items: [], decals: [] };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          s.D[i] = x * nx + y * ny - off + (noise(x * .018 + v * 7, y * .018) - .5) * 26;
          s.T[i] = (fbm(x * .03 + v, y * .05) - .5) * .22 + (hash(x, y) > .985 ? -.16 : hash(x, y) < .012 ? .14 : 0);
          s.F[i] = fbm(x * .075 + 40 + v, y * .1);
        }
        s.at = (x, y) => s.D[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)];
        const pos = (x, d) => [x, (off + d - x * nx) / ny], add = (sp, back) => { castSprite(s.S0, sp, SX, SY); s.items.push(sp); };
        const grassy = (n, x0, x1, d0) => { for (let i = 0; i < n; i++) { const p = pos(mix(x0, x1, r()), d0 + r() * 46); s.decals.push([p[0], p[1], 6 + r() * 8, i]); } };
        if (decor === 'fence') {
          const f = Array.from({ length: 13 }, (_, i) => { const p = pos(mix(150, 350, i / 12), 112 + Math.sin(i * .7) * 5); return [...p, 15 + r() * 5, r() * 4 - 2]; });
          add(sprite(260, 230, g => { }), 0);
          for (const [x, y, h, l] of f) cast(s.S0, x, y, [[0, 0, l, h, 3, 3, 0]], 1, SX, SY);
          for (let i = 1; i < 13; i++) { const a = f[i - 1], b = f[i]; for (const q of [.45, .8]) stroke(a[0] + a[2] * q * SX, a[1] + a[2] * q * SY, b[0] + b[2] * q * SX, b[1] + b[2] * q * SY, 1, 1, (p, z) => mark(s.S0, p, z)); }
          s.items.push(sprite(260, 236, g => { const w = tones('#4a3350', '#8a5f60', '#e0ab84'); for (let i = 1; i < 13; i++) { const a = f[i - 1], b = f[i]; for (const q of [.45, .8]) stroke(a[0] + a[3] * q, a[1] - a[2] * q, b[0] + b[3] * q, b[1] - b[2] * q, 1, 1, (p, z, _, k) => g.put(p, z + Math.sin(k * Math.PI) * 1.6, w[1])); } for (const [x, y, h, l] of f) stand(g, x, y, [[0, 0, l, h, 3, 3, w]]); }));
          grassy(34, 200, 330, 118);
        } else if (decor === 'parasols') {
          for (let i = 0; i < 7; i++) {
            const p = pos(20 + i * 48 + r() * 16, 74 + r() * 74), [x, y] = p, a = tri(pick(['#e0604e', '#3f8f8a', '#f0b83c', '#4a62a8', '#e88aa0'], i + v)), b = tones('#b8a0b0', '#fff0dc', '#ffffff'), R = 13 + r() * 4;
            add(sprite(x, y, g => { stroke(x, y, x + 2, y - 24, 1, 1, (m, n) => g.put(m, n, C('#fff0dc'))); for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) { const d = Math.hypot(j, k); if (d > R) continue; const an = Math.atan2(j, k), se = Math.floor((an / TAU + 1) * 10) % 2, l = Math.cos(an + 2.2) * d / R; g.put(x + 2 + k, y - 24 + j * .62 - (1 - (d / R) ** 2) * 6, (se ? a : b)[l > .35 ? 2 : l > -.35 ? 1 : 0]); } }));
            const tw = frame(x + 14, y + 12, -tilt + (r() - .5) * .5, .8), c = pick(CLOTH, r() * 10); for (let u = -11; u <= 11; u += .5) for (let w = -4.5; w <= 4.5; w += .5) { const q = tw(u, w); s.decals.push(['px', q[0], q[1], Math.abs(u) > 8 && Math.abs(u) < 10 ? b[1] : c[w < -3 ? 2 : 1]]); }
            if (i % 2) { const o = folk(r, 'beach'), q = tw(0, 0); s.items.push(sprite(q[0], q[1] + 3, g => stand(g, q[0], q[1], [[-7, 0, 1, 1, 2.4, 2.6, o.skin], [0, 1, 5, 1.6, 4, 4, o.top], [6, 2, 9, 2.6, 3, 3, o.skin], [8, 3, 10, 3, 3, 2.6, o.hair]]))); }
          }
        } else if (decor === 'palms') { for (let i = 0; i < 5; i++) { const p = pos(120 + i * 48 + r() * 20, 84 + r() * 70); add(palm(p[0], p[1], 38 + r() * 24, v * 9 + i)); } grassy(24, 120, 330, 100); }
        else if (decor === 'rocks') { for (let i = 0; i < 17; i++) { const p = pos(r() * W, i < 11 ? -70 + r() * 90 : 60 + r() * 90); add(rock(p[0], p[1], 4 + r() * 10, i + v, i % 3 ? undefined : tones('#38344c', '#5e5c70', '#a8a098'))); } }
        else { for (let i = 0; i < 3; i++) { const p = pos(90 + i * 88 + r() * 24, 76 + r() * 40), c = hue6(pick(['#d84c44', '#3f8f8a', '#f0e4cc', '#4a62a8', '#f0b83c'], i + v)), at = frame(p[0], p[1], .5 + r() * .7, .8); for (let u = -24; u <= 24; u++) for (let w = -8; w <= 8; w++) if (Math.abs(w) < 9 * (1 - Math.abs(u / 25) ** 2.4)) { const q = at(u, w); mark(s.S0, q[0] + 8, q[1] + 4); } s.items.push(sprite(p[0], p[1] + 6, g => hull(g, at, 24, 8, 7, c))); } grassy(20, 100, 330, 124); }
        s.shells = Array.from({ length: 26 }, (_, i) => [r() * W, r() * H, i]).filter(p => s.at(p[0], p[1]) > 24);
        for (const g of s.decals) if (g[0] !== 'px') for (let j = 0; j < 4; j++) stroke(g[0] + j - 2, g[1], g[0] + j * 2 - 2 + g[2] * 1.4, g[1] + g[2] * .6 - j, 1, 1, (p, q) => mark(s.S0, p, q, .7));
        s.crew = crew(r, 5, .3, i => { const o = folk(r, 'beach'), lane = 20 + r() * 26, wob = r() * 9, dog = v === 0 && i === 2 || r() < .4 ? pick(DOGS, r() * 5) : 0, twin = r() < .3 ? folk(r, 'beach') : 0; if (v === 0 && i === 2) { o.top = CLOTH[0]; o.scarf = CLOTH[5]; o.board = o.balloon = o.skirt = o.brim = o.pack = 0; } return { o, dog, twin, path: k => { const x = mix(-60, 384, k), p = pos(x, lane + Math.sin(k * 9 + wob) * 6); return p; } }; });
        s.prints = [];
        for (const a of s.crew) for (const [n, big, du, dv] of [[62, 1, 0, 0], ...(a.dog ? [[90, 0, 18, 12]] : []), ...(a.twin ? [[62, 1, -9, 8]] : [])]) for (let i = 0; i < n; i++) {
          const k = (i + .5) / n, p = a.path(a.d > 0 ? k : 1 - k), f = { x: p[0] + du * a.d + (i % 2 ? 1 : -1), y: p[1] + dv + (i % 2 ? 1.6 : -1.6) + (big ? 0 : Math.sin(k * 40) * 4), t: a.t0 + k * a.dur, big, life: .55 };
          const d = s.at(f.x, f.y); for (let q = .004; q < .55; q += .004) if (reach(f.x, f.y, f.t + q) > d) { f.life = q; break; } s.prints.push(f);
        }
        s.birds = birds(r, 3); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0);
        const who = active(s.crew, t).flatMap(({ a, k, w }) => { const p = a.path(k), l = [[p, person(w * 32, { ...a.o, dir: a.d }), a.o.k]]; if (a.twin) l.push([[p[0] - 9 * a.d, p[1] + 8], person(w * 32 + .4, { ...a.twin, dir: a.d }), a.twin.k]); if (a.dog) l.push([[p[0] + (18 + Math.sin(w * 40) * 6) * a.d, p[1] + 12 + Math.sin(w * 28) * 4], dog(w * 60, a.d, a.dog), 1.15]); return l; });
        for (const [p, parts, k] of who) cast(S, p[0], p[1], parts, k, SX, SY);
        s.birds.shade(S, t);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const d = s.D[i], F = s.F[i], e = (d < 45 ? reach(x, y, t) : 0) + (F - .5) * 11;
          if (d < e) {
            M[i] = 2;
            const deep = clamp((e - d) / 120), sw = Math.sin(d * .17 + F * 5 - t * TAU * 23), film = smooth(26, 0, e - d);
            let q = .56 - deep * .42 + sw * .045 + film * .12 + (noise(x * .09 + sw * .3, y * .22) - .5) * .1;
            const crest = Math.sin(d * .105 + F * 4 - t * TAU * waves); if (crest > .9 && F > .44) q += .34 * (1 - deep);
            if (e - d < 2.2) q = 1; else if (e - d < 5 && F > .48) q = .86;
            else if (e - d < 46 && Math.abs(noise(x * .1 + 7, y * .13 - F * 2) - .5) < .055 * (1 - (e - d) / 50)) q += .26;
            V[i] = q + smooth(170, 20, x + y * 1.2) * .16 - S[i] * .1;
          } else {
            const wet = d < 27 + (F - .5) * 14; M[i] = wet ? 1 : 0;
            V[i] = wet ? .68 + s.T[i] * .5 - clamp((27 - d) / 50) * .28 - S[i] * .36 + (d - e < 3 ? -.12 : 0) : .66 + s.T[i] + smooth(30, 130, d) * .1 - S[i] * .42 - smooth(120, 190, d) * .1;
          }
        }
        for (const f of s.prints) { const a = mod(t - f.t, 1); if (a > f.life || f.x < 1 || f.x > W - 5 || f.y < 1 || f.y > H - 3) continue; const fade = 1 - smooth(f.life - .05, f.life, a), i = Math.round(f.y) * W + Math.round(f.x); for (let j = 0; j < (f.big ? 3 : 1); j++) if (M[i + j] !== 2) { V[i + j] -= .34 * fade; V[i + j + W] += .13 * fade; } }
        g.resolve(this.ramps);
        for (const [x, y, i] of s.shells) { g.put(x, y, C(i % 3 ? '#fff4dc' : '#f0887a')); g.put(x + 1, y, C(i % 3 ? '#f6d3ac' : '#ffc0a0')); g.put(x + 1, y + 1, C('#84597a')); }
        const items = s.items.map(p => [p.y, () => show(g, p)]);
        for (const d of s.decals) if (d[0] === 'px') g.put(d[1], d[2], d[3]); else items.push([d[1], () => tuft(g, d[0], d[1], 7, d[2], tones('#5c5560', '#8f7f5c', '#cdb06c', '#f6dc94'), d[3], Math.sin(t * TAU * 15 + d[0] * .05) + .6)]);
        for (const [p, parts, k] of who) items.push([p[1], () => stand(g, p[0], p[1], parts, k)]);
        inOrder(items); s.birds.draw(g, t);
        for (let i = 0; i < 80; i++) { const x = hash(i, 71) * W, y = hash(i, 72) * H, tw = Math.sin((t * (15 + i % 9) + hash(i, 73)) * TAU); if (s.at(x, y) < -28 && tw > .55) { g.put(x, y, C('#fffbe8')); if (tw > .85) { g.put(x - 1, y, C('#ffe2b0')); g.put(x + 1, y, C('#ffe2b0')); } } }
        g.grade(mood);
      }
    };
  };

  // ---------- lake at night ----------
  families.lake = v => {
    const r = rng(3000 + v * 97), [tone, stops] = LIGHTS[moodFor(v, 5, 4, 2)], focus = pick(['boat', 'swans', 'jetty', 'lilies'], v), count = v === 0 ? 12 : 7 + r() * 11 | 0;
    const glowC = pick(['#ffb45c', '#ff9a7c', '#ffd070', '#ffb45c'], v), pads = [[34, 206, 17, 62], [296, 34, 14, 50], [250, 222, 6, 28]].map(p => v === 0 ? p : [r() * W, r() < .5 ? 24 + r() * 30 : 190 + r() * 40, 7 + r() * 13 | 0, 34 + r() * 34]).concat(focus === 'lilies' ? [[110 + r() * 100, 90 + r() * 60, 26, 84]] : []);
    const kois = v === 0 ? 5 : 2 + r() * 6 | 0, tall = r() < .5;
    return {
      name: `${tone} lake with ${focus === 'boat' ? 'a rowing boat' : focus === 'swans' ? 'two swans' : focus === 'jetty' ? 'a jetty' : 'water lilies'}`, flip: v % 2 === 1,
      ramps: [ramp(stops, 24), ramp(['#091522', '#102a34', '#1c4541', '#3c6a4a', '#7d8d50', '#c9b45e', '#f8e29a'], 15)],
      init() {
        const s = { pads: [], T: new Float32Array(N) }, q = rng(400 + v * 50);
        const free = (x, y) => focus === 'lilies' || focus === 'swans' ? true : focus === 'jetty' ? Math.abs(x - 150) > 40 || y < 90 : Math.hypot(x - 158, (y - 132) * 1.4) > 72;
        for (const [cx, cy, n, sp] of pads) for (let i = 0, tries = 0; i < n && tries < 400; tries++) { const a = q() * TAU, d = Math.sqrt(q()) * sp, p = [cx + Math.cos(a) * d * 1.4, cy + Math.sin(a) * d * .8, 5 + q() * 8, q() * TAU]; if (free(p[0], p[1]) && s.pads.every(o => Math.hypot(p[0] - o[0], (p[1] - o[1]) * 1.5) > (p[2] + o[2]) * .98)) { s.pads.push(p); i++; } }
        for (let i = 0; i < N; i++) s.T[i] = fbm((i % W) * .02 + v * 3, (i / W | 0) * .035) - .5;
        s.floats = Array.from({ length: count }, (_, i) => ({ k: i / count + q() * .05, off: [(q() - .5) * 150, (q() - .5) * 150], s: .8 + q() * .5, n: i }));
        s.reeds = Array.from({ length: 30 }, (_, i) => [262 + q() * 66, 236 + q() * 14, 26 + q() * 46, q()]); return s;
      },
      draw(g, t, s) {
        const { V, M } = g, bob = Math.sin(t * TAU * 11), bx = 158 + Math.sin(t * TAU * 3) * 5, by = 132 + Math.cos(t * TAU * 4) * 2.5, ang = -.36 + Math.sin(t * TAU * 7) * .03, at = frame(bx, by, ang, .82);
        const lamp = focus === 'boat' ? [at(37, 0)[0], at(37, 0)[1] - 19] : focus === 'jetty' ? [172, 116] : null;
        const fl = s.floats.map(f => { const c = f.k + t * 2, k = fract(c), off = f.off[Math.floor(mod(c, 2))], x = mix(-46, 366, k), side = off - 14, keep = focus === 'swans' || focus === 'lilies' ? 0 : Math.max(0, 46 - Math.abs(side)) * Math.exp(-(((x - bx) / 70) ** 2)); return { x, y: mix(196, 38, k) + off + Math.sin((k * 2 + f.k) * TAU) * 7 + (side < 0 ? -keep : keep), r: f.s, n: f.n }; });
        const lights = [...(lamp ? [[lamp[0] - 3, lamp[1] + 21, 46, .92]] : []), ...fl.map(f => [f.x, f.y + 2, 20 * f.r, .7 + .05 * Math.sin((t * 53 + f.n * .37) * TAU)])];
        const HW = W / 2, HH = H / 2, LF = s.LF ??= new Float32Array(HW * HH); LF.fill(0); // light at half resolution
        for (const [a, b, r, p] of lights) for (let j = 0, i = 0; j < HH; j++) { const dy = (j * 2 - b) * 1.35, yy = dy * dy; for (let k = 0; k < HW; k++, i++) { const dx = k * 2 - a, q = 1 / (1 + (dx * dx + yy) / (r * r)); LF[i] += p * q * Math.sqrt(Math.sqrt(q)); } }
        const lit = (x, y) => LF[clamp(y / 2 + .5 | 0, 0, HH - 1) * HW + clamp(x / 2 + .5 | 0, 0, HW - 1)];
        const swan = [0, 1].map(i => { const f = q => { const a = (q * (2 + i) + i * .5) * TAU; return [160 + Math.cos(a) * (52 + i * 16) + Math.sin(a * 2) * 12, 128 + Math.sin(a) * (30 + i * 10)]; }, p = f(t), q = f(t + .002); return { x: p[0], y: p[1], d: q[0] > p[0] ? 1 : -1 }; });
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const w = noise(x * .06 + s.T[i] * 4 + t * 80, y * .2, 40) - .5, rip = Math.sin(y * .75 + w * 7 + s.T[i] * 20 + t * TAU * 27), L = lit(x + w * 14, y + rip * 1.6), moon = Math.exp(-(((x - 78 + w * 26) / 26) ** 2)) * smooth(120, 0, y) * .2;
          M[i] = 0; V[i] = .13 + s.T[i] * .16 + w * .05 + Math.min(L, 1) * (.72 + rip * .07) + moon * (rip > .1 ? 1 : .3);
          if (focus === 'boat' || focus === 'swans') for (const p of focus === 'boat' ? [{ x: bx, y: by }] : swan) { const dx = x - p.x, dy = (y - p.y) * 1.7, d = Math.sqrt(dx * dx + dy * dy); if (d < 104 && Math.sin(d * .3 - t * TAU * 31) > .9) V[i] += .06 * smooth(104, focus === 'boat' ? 44 : 14, d); }
        }
        s.pads.forEach(([x0, y0, r, a0], n) => {
          const x = x0 + Math.sin(t * TAU * 7 + n) * .9, y = y0 + Math.cos(t * TAU * 7 + n * 2) * .6, a = a0 + Math.sin(t * TAU * 3 + n) * .06;
          for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = Math.round(x + i), Y = Math.round(y + j * .66), d = Math.hypot(i, j) / r; if (d > 1 || X < 0 || Y < 0 || X >= W || Y >= H) continue; const da = Math.abs(mod(Math.atan2(j, i) - a + Math.PI, TAU) - Math.PI); if (da < .3 && d > .15) continue; const o = Y * W + X; M[o] = 1; V[o] = .26 + Math.min(lit(X, Y), 1) * .62 + (d > .84 ? .11 : 0) - (Math.abs(Math.sin(Math.atan2(j, i) * 4)) < .16 ? .07 : 0) + (i - j) / r * -.03; }
        });
        g.resolve(this.ramps);
        for (let k = 0; k < kois; k++) {
          const dir = k % 2 ? 1 : -1, rx = 66 + k * 12, ry = 36 + k * 5, pal = [['#ff7a3c', '#ffd8a8'], ['#fff0d8', '#ff6a3c'], ['#ffb050', '#fff0c8']][k % 3].map(C); let a = (t * dir * (3 + k % 3) + k * .21) * TAU;
          for (let j = 0; j < 22; j++) {
            const vx = -Math.sin(a) * rx, vy = Math.cos(a) * ry, sp = Math.hypot(vx, vy), nx = -vy / sp, ny = vx / sp, wob = Math.sin(j * .3 - t * TAU * 67) * j * .1, x = 160 + Math.cos(a) * rx + nx * wob, y = 134 + Math.sin(a) * ry + ny * wob; a -= dir * 1.05 / sp;
            const w = j < 4 ? 1 + j * .5 : j < 17 ? 2.7 - (j - 4) * .18 : (j - 16) * .6; if (M[clamp(Math.round(y), 0, H - 1) * W + clamp(Math.round(x), 0, W - 1)] === 1) continue;
            const al = clamp(lit(x, y) * 1.3 + .22, 0, .92), patch = (j > 5 && j < 9) || (j > 12 && j < 15); for (let q = -w; q <= w; q += .5) g.blend(x + nx * q, y + ny * q, pal[patch ? 1 : 0], al * .7);
            if (j === 6) for (const q of [-4, 4]) { g.blend(x + nx * q, y + ny * q, pal[0], al * .7); g.blend(x + nx * q * .8, y + ny * q * .8, pal[0], al * .7); }
          }
        }
        s.pads.forEach((p, i) => { if (i % 5 !== 1) return; const l = clamp(.35 + lit(p[0], p[1]) * .9), c = pack(mix(90, 255, l), mix(70, 190, l), mix(130, 200, l)), c2 = pack(mix(140, 255, l), mix(120, 236, l), mix(170, 224, l)); for (let a = 0; a < 7; a++) stroke(p[0], p[1] - 1, p[0] + Math.cos(a / 7 * TAU) * 4, p[1] - 3 + Math.sin(a / 7 * TAU) * 2.4, 2, 1, (x, y, z, k) => g.put(x, y, k > .5 ? c2 : c)); g.put(p[0], p[1] - 2, C('#ffd860')); });
        const coat = pick(['#5a6a98', '#a05058', '#4f8878', '#8c6a9c'], v).toString(), hat = tones('#7a4a3c', '#d09a5c', '#ffe8a8');
        const sitter = (x, y) => { stand(g, x, y, [[0, 0, 7, 1, 4, 3, tones('#1c1c3c', '#33345c', '#8a6470')], [0, 0, 2, 11, 7, 5, tri(coat)], [2, 12, 3, 15, 4, 4, SKIN], [2, 9, 9, 7, 2.4, 2, tri(coat)], [9, 7, 12, 7, 2, 2, SKIN]], 1, 1); for (let j = 0; j < 5; j++) for (let i = -2 - j * 1.6; i <= 2 + j * 1.6; i++) g.put(x + 3 + i, y - 20 + j, hat[i > 2 ? 2 : i > -4 ? 1 : 0]); };
        const lan = (x, y, r, big) => { const w = Math.round((big ? 3.6 : 3) * r), h = Math.round((big ? 8 : 7) * r); g.glow(x, y - h / 2, Math.round(13 * r * (big ? 1.5 : 1)), C(glowC), .55); for (let j = 0; j < h; j++) for (let i = -w; i <= w; i++) { const e = Math.abs(i) / w, k = j / h; g.put(x + i, y - j, C(j === 0 || j === h - 1 ? '#b0483c' : e > .85 ? '#f08a48' : k < .62 && e < .5 ? '#fffbe0' : e < .6 ? '#ffe49a' : '#ffc064')); } };
        if (focus === 'boat') {
          hull(g, at, 38, 11, 7, WOOD, bob * .6); const seat = at(-13, 0); sitter(seat[0], seat[1] - 5 - bob * .6);
          const oar = at(-20, 12), oar2 = at(-44, 34); stroke(oar[0], oar[1] - 8, oar2[0], oar2[1], 1.4, 1.4, (x, y) => g.put(x, y, WOOD[3])); stroke(oar2[0], oar2[1], oar2[0] - 8, oar2[1] + 5, 4, 3, (x, y, z) => g.put(x, y, WOOD[z < 0 ? 3 : 2]));
          const foot = at(37, 0); stroke(foot[0], foot[1] - 5 - bob * .6, foot[0], lamp[1] - 6, 1, 1, (x, y) => g.put(x, y, WOOD[2])); stroke(foot[0], lamp[1] - 6, foot[0] - 5, lamp[1] - 7, 1, 1, (x, y) => g.put(x, y, WOOD[3]));
        } else if (focus === 'jetty') {
          const j = frame(150, 128, 1.42, .95); for (const u of [4, 40, 76, 112]) for (const w of [-12, 12]) { const p = j(u, w); stroke(p[0], p[1] + 6, p[0], p[1] - 9, 3, 3, (x, y, z) => g.put(x, y, WOOD[z < 0 ? 2 : 1])); }
          slab(g, j, 3, 6, 0, 130, -12, 12, () => WOOD[1], (u, w, eu) => { const l = lit(...j(u, w)); return mod(u, 6) < 1 ? WOOD[1] : WOOD[clamp(1.4 + l * 3.4 + hash(Math.floor(u / 6), 4) * .7 | 0, 1, 5)]; });
          sitter(142, 128); for (let y = 0; y < 12; y++) g.put(172, 122 - y, WOOD[2]);
        }
        for (const f of fl.sort((a, b) => a.y - b.y)) { for (let i = -5; i <= 5; i++) g.put(f.x + i, f.y + 1, C('#6a3048')); for (let j = 3; j < 15; j += 2) { const w = Math.round(3 - j * .14 + Math.sin(j + t * TAU * 37 + f.n)); for (let i = -w; i <= w; i++) g.blend(f.x + i + Math.sin(j * .9 + t * TAU * 29) * 1.3, f.y + j, C('#ffe49a'), .75 - j * .04); } lan(f.x, f.y, f.r, 0); }
        if (focus === 'swans') for (const { x, y, d } of swan.sort((a, b) => a.y - b.y)) { const l = clamp(.4 + lit(x, y)), c = [.5, .78, 1].map(k => pack(mix(70, 255, l * k), mix(76, 244, l * k), mix(124, 232, l * k))); for (let j = 2; j < 9; j += 2) for (let i = -8; i <= 8; i++) g.blend(x + i + Math.sin(j + t * TAU * 31), y + j + 1, c[1], .3 - j * .03); stand(g, x, y, [[-9 * d, 5, 6 * d, 3, 5, 8, c], [-12 * d, 7, -8 * d, 5, 2, 4, c], [-6 * d, 7, 3 * d, 6, 3, 3, [c[1], c[2], c[2]]], [6 * d, 5, 9 * d, 10, 3, 2.4, c], [9 * d, 10, 7 * d, 16, 2.4, 2.4, c], [7 * d, 17, 9 * d, 17, 3, 3, c], [10 * d, 16.5, 12 * d, 16, 1.4, 1, tones('#e07038', '#ff9040', '#ffc060')]], 1.15); }
        if (lamp) lan(lamp[0] - (focus === 'boat' ? 5 : 0), lamp[1] + 2 - (focus === 'boat' ? bob * .6 : 0), 1, 1);
        if (tall || v === 0) for (const [x, y, h, k] of s.reeds) { const sw = Math.sin(t * TAU * 7 + k * 6) * 2 + (k - .5) * 12; stroke(x, y, x + sw, y - h, 2, 1, (p, q, z, a) => g.put(p, q, C(a > .55 ? '#1f3a48' : '#0c1a2c'))); if (k > .55) stroke(x + sw, y - h, x + sw * 1.1, y - h - 8, 3, 3, (p, q, z) => g.put(p, q, C(z < -.3 ? '#a8604c' : '#4a2c3c'))); }
        flies(g, t, 15, pick(['#d8ff8c', '#ffe08c', '#a8f0ff'], v));
      }
    };
  };

  // ---------- street crossing ----------
  families.street = v => {
    const r = rng(5000 + v * 97), [tone, st] = LIGHTS[moodFor(v, 5, 4, 2)], sky = pick(['rain', 'snow', 'petals', 'rain'], v), A = v === 0 ? -.42 : (r() < .5 ? -1 : 1) * (.2 + r() * .32), zu = v === 0 ? 14 : r() * 50 - 25, wide = v === 0 ? 58 : 48 + r() * 14;
    const stops = [...st]; if (tone === 'Violet') stops.splice(0, 9, '#0d1128', '#171d3c', '#252d54', '#3a4470', '#5a6188', '#8c8194', '#cfa088', '#ffd08a', '#fff0c4');
    const c = Math.cos(A), n = Math.sin(A), at = (u, w) => [160 + u * c - w * n, 122 + u * n + w * c], shops = v % 4 > 1, bulb = pick(['#ffc070', '#ffc070', '#ffa0a8', '#bfe4ff'], v);
    const UMB = [['#7a1c34', '#c8323c', '#f45c48', '#ff9a70'], ['#7a5020', '#d08a2c', '#f8bc48', '#ffe690'], ['#161c3c', '#2a3560', '#465488', '#8088ac'], ['#14403c', '#1f645a', '#34907a', '#80c8a0'], ['#5c2c5c', '#94508c', '#cc84b4', '#f8c4dc'], ['#6c6c8c', '#a4a4bc', '#dcd8dc', '#ffffff'], ['#1c4c74', '#2c7ca4', '#5cb0c8', '#b0e4e4']];
    const CAR = ['#2f6280', '#a83c48', '#c89838', '#5c5c78', '#58805c', '#c8b8a8'];
    return {
      name: `${tone} street in ${sky === 'petals' ? 'blossom season' : `the ${sky}`}${shops ? ', with shops' : ''}`, flip: v % 2 === 1,
      ramps: [ramp(stops, 24), ramp(['#1a1836', '#2c294c', '#474066', '#6a5c7c', '#94798a', '#c99c8c', '#ffd49a', '#fff2cc'], 20), ramp(['#3a4066', '#5c648c', '#8890ac', '#b8b8c4', '#e4d8c8', '#fff4d8'], 14)],
      init() {
        const s = { U: new Float32Array(N), Q: new Float32Array(N), T: new Float32Array(N), P: new Float32Array(N), M0: new Uint8Array(N), V0: new Float32Array(N), pool: new Float32Array(N) };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const dx = x - 160, dy = y - 122, u = dx * c + dy * n, w = -dx * n + dy * c; s.U[i] = u; s.Q[i] = w; s.T[i] = fbm(x * .03 + v, y * .05) - .5;
          const road = Math.abs(w) < wide, z = Math.abs(u - zu) < 27 && Math.abs(w) < wide - 7 && mod(w + 4.5, 17) < 9.5, worn = fbm(x * .14, y * .14) > .3;
          s.P[i] = (road ? smooth(.56, .66, fbm(x * .022 + 3 + v, y * .04 + 11)) : smooth(.62, .7, fbm(x * .03 + 30, y * .05 + v)) * .8) * (sky === 'petals' ? .3 : 1);
          let q = road ? .17 + (hash(x, y) - .5) * .045 : .3 + (hash(x, y) - .5) * .03;
          if (road && Math.abs(w) < 1.2 && Math.abs(u - zu) > 38 && mod(u, 26) < 15) { s.M0[i] = 2; q = .3; } else if (road && Math.abs(Math.abs(u - zu) - 34) < 1.6 && Math.abs(w) < wide - 6) { s.M0[i] = 2; q = .3; } else if (z && worn) { s.M0[i] = 2; q = .42; }
          else if (!road) { s.M0[i] = 1; const e = Math.abs(w) - wide; if (e < 1.5) q = .56; else if (e < 4.5) q = w < 0 ? .2 : .42; else { const row = Math.floor(e / 11); if (mod(e, 11) < 1 || mod(u + (row & 1) * 9, 18) < 1) q -= .09; else q += (hash(row, Math.floor((u + (row & 1) * 9) / 18)) - .5) * .06; } }
          if (sky === 'snow' && (!road || Math.abs(Math.abs(w) - 29) > 9 + s.T[i] * 40)) { const a = road ? .3 : .8; if (fbm(x * .06, y * .08 + v) < a) { s.M0[i] = 2; q = (road ? .3 : .42) + s.T[i] * .3; } }
          s.V0[i] = q + s.T[i] * .1;
        }
        const g0 = wide + 13; s.lamps = [at(zu + 60, -g0), at(zu - 72, g0), at(zu - 88, -g0), at(zu + 94, g0)];
        for (const [a, b] of s.lamps) for (let i = 0; i < N; i++) { const dx = i % W - a - 6, dy = ((i / W | 0) - b) * 1.3; s.pool[i] += .74 / (1 + (dx * dx + dy * dy) / 1300) ** 1.6; }
        if (shops) for (let i = 0; i < N; i++) if (s.Q[i] < 0) s.pool[i] += .42 * Math.exp(-(((s.Q[i] + wide + 52) / 17) ** 2));
        s.shop = shops ? sprite(160, -400, g => { for (let k = -5; k < 5; k++) { const col = tri(pick(['#c8463c', '#3f8f8a', '#d89c3c', '#4a62a8', '#8c4a7c'], k + v + 5)), wh = tones('#a898b4', '#f0e4d4', '#fff8ec'); for (let u = k * 52 + 3; u < k * 52 + 49; u += .6) { const se = Math.floor(mod(u, 52) / 6) % 2 ? col : wh; for (let w = 0; w < 16; w += .6) { const p = at(u, -wide - 74 + w); g.put(p[0], p[1] - 20 + w * .3, se[w < 5 ? 2 : 1]); } for (let h = 0; h < 5; h++) { const p = at(u, -wide - 58); if (h < 3 || mod(u, 6) > 1 && mod(u, 6) < 5) g.put(p[0], p[1] - 15 + h, se[0]); } for (let h = 0; h < 12; h++) { const p = at(u, -wide - 66); g.put(p[0], p[1] - h, C(mod(u, 13) < 1.4 || h < 2 ? '#3a2440' : h > 8 ? '#ffd890' : '#ffb860')); } } } }) : null;
        const ped = () => { const o = folk(r, 'cold'); o.board = o.balloon = 0; return { o, c: pick(UMB, r() * 7), r: 12 + r() * 2.5, none: sky === 'petals' && r() < .75 }; };
        s.pass = Array.from({ length: 4 }, (_, i) => ({ car: hue6(pick(CAR, v === 0 && i === 2 ? 0 : i * 2 + v + r() * 2)), folk: Array.from({ length: v === 0 && i === 2 ? 2 : 1 + r() * 4 | 0 }, (_, j) => ({ ...ped(), d: j % 2 ? -1 : 1, u: zu + (j - 1.2) * 13 + r() * 6, lag: r() * .05 })) }));
        if (v === 0) { s.pass[2].folk[0].c = UMB[0]; s.pass[2].folk[1].c = UMB[1]; }
        s.crew = crew(r, 7, .3, () => ({ ...ped(), lane: r() < .5 ? -1 : 1, e: 24 + r() * 10 }));
        s.drops = Array.from({ length: 240 }, (_, i) => [hash(i, 81), hash(i, 82), hash(i, 83), 38 + i % 23]); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g, wet = sky === 'rain'; S.fill(0); M.set(s.M0);
        const q4 = t * 4, pass = s.pass[Math.floor(mod(q4, 4))], q = fract(q4), cu = zu + (q < .16 ? mix(-444, -86, 1 - (1 - q / .16) ** 2) : q < .66 ? -86 : mix(-86, 340, smooth(.66, .98, q) ** 1.2)), going = q < .16 || q > .66, cv = wide / 2, B = pass.car;
        const people = [...pass.folk.map(f => { const k = clamp((q - f.lag) / .84), w = f.d > 0 ? mix(-150, 210, k) : mix(210, -160, k); return { ...f, p: at(f.u, w), ph: q * 20 + f.lag * 9 }; }), ...active(s.crew, t).map(({ a, k, w }) => ({ ...a, p: at(mix(-272, 280, k), a.lane * (wide + a.e)), ph: w * 34 }))].sort((a, b) => a.p[1] - b.p[1]);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const w = noise(x * .1, y * .12) - .5, P = s.P[i]; let L = s.pool[i];
          if (wet) for (const [a, b] of s.lamps) { if (y <= b - 6 || y > b + 74 || Math.abs(x - a - 7) > 16) continue; const rx = x - a - 7 + w * 9; L += .55 * Math.exp(-rx * rx / 16) * smooth(74, 0, y - b) * (.35 + P) * (Math.sin(y * .9 + w * 8 + t * TAU * 23) > -.2 ? 1 : .35); }
          const du = s.U[i] - cu - 36, dv = s.Q[i] - cv; if (du > 0 && du < 190 && Math.abs(dv) < 110) { const sp = 11 + du * .22; for (const o of [-8, 8]) L += .66 * Math.exp(-(((dv - o) / sp) ** 2)) * smooth(190, 0, du) * smooth(-2, 12, du); }
          V[i] = s.V0[i] + L * (M[i] === 2 ? .7 : .62) + (P && wet ? P * (.07 + w * .12) : 0);
        }
        for (const p of people) { const R = p.none ? 7 : p.r; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j < R * R) { const X = Math.round(p.p[0] + 3 + i), Y = Math.round(p.p[1] + 3 + j * .55); if (X >= 0 && Y >= 0 && X < W && Y < H) V[Y * W + X] -= .13; } }
        if (cu > -300) for (let w = -17; w <= 17; w += .6) for (let u = -38; u <= 38; u += .6) { const p = at(cu + u, cv + w); mark(S, p[0] + 2, p[1] + 4); }
        for (let i = 0; i < N; i++) if (S[i]) { V[i] = Math.min(V[i], .06); M[i] = 0; }
        const spot = (a, b, c0, k) => { const cy = t * k + c0, m = Math.floor(mod(cy, k)); return [fract(cy), fract(a + hash(m, a * 999 | 0)) * W, fract(b + hash(m, b * 999 | 0)) * H]; };
        if (wet) for (const [a, b, c0, k] of s.drops) { const [f, x, y] = spot(a, b, c0, k); if (f > .35) { const rr = (f - .35) * 9 + .5, al = 1 - (f - .35) / .65; for (let j = 0; j < 14; j++) { const X = Math.round(x + Math.cos(j / 14 * TAU) * rr), Y = Math.round(y + Math.sin(j / 14 * TAU) * rr * .6); if (X >= 0 && Y >= 0 && X < W && Y < H) V[Y * W + X] += .15 * al; } } }
        g.resolve(this.ramps);
        if (s.shop) show(g, s.shop);
        if (wet) for (const p of people) for (let j = 2; j < 20; j++) { const w = p.r * .7 * Math.sin((j - 1) / 20 * Math.PI) + Math.sin(j * 1.7 + t * TAU * 31) * 1.6; if (j % 3 !== 2) for (let i = -w; i <= w; i++) g.blend(p.p[0] + i, p.p[1] + j, C(p.c[1]), .26 * (1 - j / 24)); }
        const drawCar = () => {
          if (cu < -260 || cu > 300) return;
          const box = (h, u0, u1, v0, v1, f, rd, solid) => { for (let w = v0; w <= v1; w += .5) for (let u = u0; u <= u1; u += .5) { const eu = Math.min(u - u0, u1 - u), ev = Math.min(w - v0, v1 - w); if (!solid && eu > rd && ev > 2 || eu < rd && ev < rd && Math.hypot(rd - eu, rd - ev) > rd) continue; const p = at(cu + u, cv + w); g.put(p[0], p[1] - h, f(u, w, eu, ev)); } };
          const gl = ['#0c1228', '#1c2a4c', '#4c6488', '#a4b4bc'].map(C), white = C('#fffbe0');
          for (let h = 0; h < 10; h++) box(h, -36, 36, -15, 15, (u, w, eu, ev) => h < 3 ? (Math.abs(Math.abs(u) - 23) < 6 ? C('#080a18') : B[0]) : h < 9 ? (eu < 1 && u > 0 && Math.abs(Math.abs(w) - 9) < 4 && h > 3 && h < 8 ? white : eu < 1 && u < 0 && Math.abs(Math.abs(w) - 10) < 4 && h > 4 && h < 8 ? C(going ? '#c03040' : '#ff5048') : B[h > 6 ? 2 : 1]) : ev < 1.2 || eu < 1.2 ? B[4] : Math.abs(w) < .4 && u > 14 ? B[2] : B[3], 5, h === 9);
          for (let h = 10; h < 18; h++) box(h, -26 + (h - 10) * .8, 15 - (h - 10) * 1.1, -13 + (h - 10) * .25, 13 - (h - 10) * .25, (u, w, eu, ev) => h < 17 ? (Math.abs(u + 5) < 1.2 && ev < 1 ? B[1] : eu < 1.4 && u > 0 ? gl[mod(w + h, 9) < 2 ? 3 : 2] : gl[mod(u + h, 14) < 2 ? 2 : 1]) : ev < 1 || eu < 1 ? B[4] : sky === 'snow' && eu > 3 && ev > 2 ? C('#e8ecf4') : B[3], 3, h === 17);
          for (const o of [-8, 8]) { const p = at(cu + 34, cv + o); g.glow(p[0] + 1, p[1] - 5, 12, C('#fff0b0'), .7); } for (const o of [-10, 10]) { const p = at(cu - 36, cv + o); g.glow(p[0], p[1] - 6, going ? 6 : 10, C('#ff4a48'), going ? .4 : .75); }
          if (wet) for (let i = 0; i < 16; i++) { const m = Math.floor(t * 900 + i * 7) % 900, p = at(cu - 30 + hash(m, i) * 60, cv - 13 + hash(i, m) * 26); g.put(p[0], p[1] - 11 - hash(i, 2) * 6, C('#c8d4dc')); }
        };
        const walk = p => {
          const { p: [x, y], r: R, c: cc } = p; stand(g, x, y, person(p.ph, { ...p.o, dir: (p.lane ? p.d * c : p.d * -n) >= 0 ? 1 : -1, stride: 2.8 }), p.none ? 1.25 : 1.1, 1); if (p.none) return;
          const uy = y - 27 + Math.abs(Math.cos(p.ph * TAU)), col = cc.map(C);
          for (let j = -Math.ceil(R); j <= R; j++) for (let i = -Math.ceil(R); i <= R; i++) { const a = Math.atan2(j, i) + .2, seg = fract(a / TAU * 8), d = Math.hypot(i, j); if (d > R * (.9 + .1 * Math.abs(seg - .5) * 2)) continue; const li = Math.cos(a + 2.1) * (d / R), rib = Math.min(seg, 1 - seg) * d < .55 && d > 2; g.put(x + i, uy + j * .68 - (1 - (d / R) ** 2) * 5, rib ? col[li > .25 ? 2 : li > -.4 ? 1 : 0] : col[li > .45 ? 3 : li > -.15 ? 2 : 1]); }
          g.put(x, uy - 6, col[3]); g.put(x, uy - 7, C('#e8e0d8'));
          if (wet) for (let i = 0; i < 6; i++) { const m = Math.floor(t * 900 + i * 5) % 900; g.put(x + (hash(m, i) - .5) * R * 1.8, uy - 5 + (hash(i, m) - .5) * R, C('#dfe6ec')); }
        };
        const cy = at(cu, cv)[1]; inOrder([...people.map(p => [p.p[1], () => walk(p)]), [clamp(cy, -40, 280) + 6, drawCar]]);
        for (const [x, y] of s.lamps) { stroke(x, y, x, y - 58, 3, 2, (a, b, z) => g.put(a, b, C(z > 0 ? '#4c5478' : '#141834'))); stroke(x - 1, y - 58, x + 8, y - 61, 2, 2, (a, b) => g.put(a, b, C('#2a3054'))); stroke(x - 2, y, x + 2, y, 3, 3, (a, b) => g.put(a, b, C('#141834'))); g.glow(x + 8, y - 57, 24, C(bulb), .6); stroke(x + 5, y - 58, x + 11, y - 58, 3, 3, (a, b, z) => g.put(a, b, C(z < 0 ? '#2a3054' : '#fff6d0'))); }
        if (wet) for (const [a, b, c0, k] of s.drops) { const [f, x, y] = spot(a, b, c0, k); if (f < .35) { const up = (1 - f / .35) * 90; for (let j = 0; j < 9; j++) g.blend(x + (up + j) * .16, y - up - j, C('#c8d4ee'), .66 - j * .05); } }
        else if (sky === 'snow') snowfall(g, t, 190); else drift(g, t, 70, LEAF.cherry);
      }
    };
  };

  // ---------- meadow ----------
  families.meadow = v => {
    const r = rng(7000 + v * 97), mood = MOOD[pick(['gold', 'noon', 'dawn', 'ember', 'dusk', 'grey', 'gold', 'moon'], v + (v / 8 | 0) * 3)], act = pick(['kite', 'sheep', 'bikes', 'balloons'], v), act2 = { kite: 'a kite', sheep: 'a flock of sheep', bikes: 'cyclists', balloons: 'hot-air balloons' }[act];
    const kind = v === 0 ? 'green' : pick(['lavender', 'poppy', 'green', 'straw', 'teal'], v + (v / 5 | 0)), leaf = v === 0 ? 'autumn' : { lavender: 'green', poppy: 'green', green: 'cherry', straw: 'autumn', teal: 'gold' }[kind];
    const grass = { green: ['#1f2c50', '#29475c', '#3c6858', '#648a52', '#9dab54', '#d6c864', '#f8e694', '#fff8cc'], lavender: ['#241c50', '#3c2c6c', '#5c4890', '#8468a8', '#a88cb8', '#ccb4c0', '#f0dcc4', '#fff4dc'], poppy: ['#1f2c50', '#2c4c54', '#446c4c', '#74904c', '#a8b058', '#dcc86c', '#f8e694', '#fff8cc'], straw: ['#40305c', '#6c4c60', '#986c58', '#c49454', '#e0b85c', '#f4d880', '#fff0b0', '#fffbd8'], teal: ['#142848', '#1c4860', '#2c6c70', '#4c9078', '#84b080', '#c4d08c', '#f0ecb0', '#fffbdc'] }[kind];
    const fieldName = { green: 'Green', lavender: 'Lavender', poppy: 'Poppy', straw: 'Straw', teal: 'Dewy' }[kind];
    const slope = v === 0 ? .32 : .1 + r() * .4, y0 = v === 0 ? 222 : 150 + r() * 70, bend = v === 0 ? .6 : r() * 6, pathY = x => y0 - x * slope + Math.sin(x * .021 + bend) * 22, KC = pick([['#ff8458', '#e84c50', '#d83c54', '#9c2c58'], ['#8fd0e0', '#4c94c0', '#3c70a8', '#2c4884'], ['#ffe07c', '#f4b43c', '#e08c34', '#a85c34'], ['#d8a4e0', '#a868bc', '#804894', '#54306c']], v / 4 | 0).map(C);
    return {
      name: `${fieldName} meadow with ${act2}, ${mood.n.toLowerCase()}`, flip: v % 2 === 1, ramps: [ramp(grass, 22), ramp(['#3c3054', '#64485c', '#946a5c', '#c8986c', '#ecc88c', '#fff0c0'], 15)],
      init() {
        const s = { B: new Float32Array(N), M0: new Uint8Array(N), S0: new Float32Array(N), K: new Float32Array(N) };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const d = Math.abs(y - pathY(x)) + (noise(x * .2, y * .2) - .5) * 5; s.M0[i] = d < 8 ? 1 : 0; s.K[i] = d;
          const col = Math.floor(hash(x, 5) * 7), bl = hash(x, Math.floor((y + col) / 6)), tip = mod(y + col, 6) / 6, row = kind === 'lavender' ? Math.sin((y + x * .5) * .42) * .1 : 0;
          s.B[i] = d < 8 ? .62 + (hash(x, y) - .5) * .12 - (Math.abs(d - 4) < 1.2 ? .09 : 0) : .46 + row + (fbm(x * .02 + v, y * .035) - .5) * .28 + (bl - .5) * .15 + (bl > .6 ? (.5 - tip) * .13 : 0);
        }
        const spots = v === 0 ? [[14, 252, 903, 27], [84, 268, 77, 21]] : Array.from({ length: 1 + r() * 3 | 0 }, (_, i) => [r() < .6 ? r() * 110 - 10 : 230 + r() * 80, 236 + r() * 34, r() * 900 | 0, 17 + r() * 11]);
        s.trees = spots.map(([x, y, sd, k]) => leafTree(x, y, sd, k, LEAF[leaf], 5)).sort((a, b) => a.y - b.y); for (const tr of s.trees) castSprite(s.S0, tr, 1.28, -.92, .9);
        s.flowers = Array.from({ length: kind === 'poppy' ? 520 : 150 }, (_, i) => { const c = i % 9; return [mix(hash(c, 41 + v) * W, hash(i, 42) * W, kind === 'poppy' ? .5 : .3), mix(hash(c, 43 + v) * H, hash(i, 44) * H, kind === 'poppy' ? .5 : .3), i]; }).filter(f => s.K[clamp(f[1] | 0, 0, H - 1) * W + clamp(f[0] | 0, 0, W - 1)] > 9);
        s.kid = folk(r); if (v === 0) Object.assign(s.kid, { top: CLOTH[1], scarf: CLOTH[0], skirt: 0, brim: 0, pack: 0, balloon: 0, skin: SKINS[0], hair: HAIRS[0], long: false, legs: PANTS[0] }); s.pup = pick(DOGS, v === 0 ? 1 : r() * 5);
        s.flock = Array.from({ length: 16 }, () => [r() * 74 - 37, r() * 62 - 31, r()]);
        s.crew = act === 'kite' ? [] : crew(r, act === 'bikes' ? 9 : 4, act === 'bikes' ? .17 : .36, () => ({ o: folk(r), bike: act === 'bikes', dog: r() < .3 ? pick(DOGS, r() * 5) : 0 }));
        s.air = Array.from({ length: 5 }, (_, i) => ({ t0: i / 5 + r() * .08, y: 20 + r() * 150, k: .75 + r() * .5, c: tri(pick(['#e0604e', '#4a62a8', '#f0b83c', '#3f8f8a', '#e88aa0', '#7c4a8c'], i + v)), c2: tri(pick(['#f0e4cc', '#f0b83c', '#f0e4cc', '#e0604e'], i)) }));
        s.birds = birds(r, 3); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0);
        const things = []; // [x, y, parts, scale]
        const kiteAt = q => [206 + Math.sin(q * TAU * 5) * 34 + Math.sin(q * TAU * 13) * 18, 58 + Math.sin(q * TAU * 9) * 20 + Math.cos(q * TAU * 4) * 13], [kx, ky] = kiteAt(t), prev = kiteAt(t - .005), sway = clamp((kx - prev[0]) / 6, -1, 1), px = 142 + Math.sin(t * TAU * 3) * 14, py = 162 + Math.sin(t * TAU * 5) * 5, K = 1.35;
        const shadowAt = q => { const [a, b] = kiteAt(q); return [a + 24, b + 88 - (b - 58) * .5]; }, ks = shadowAt(t);
        if (act === 'kite') {
          const dp = shadowAt(t - .011), dq = shadowAt(t - .014), dd = dp[0] >= dq[0] ? 1 : -1, tp = s.kid.top;
          things.push([px, py, person(t * 90, { ...s.kid, dir: 1, stride: 2.4, lean: -1.4 - sway, front: (l, h) => [[l, h - .5, l + 4, h + 1, 1.8, 1.5, tp], [l + 4, h + 1, 7, 25, 1.4, 1.2, s.kid.skin]], back: [[-1.4 - sway, 17, 3, 18, 1.6, 1.4, tp], [3, 18, 6, 23, 1.3, 1.2, s.kid.skin]] }), K], [dp[0] - dd * 10, dp[1] + 9, dog(t * 195, dd, s.pup), 1.15]);
        } else for (const { a, k, w } of active(s.crew, t)) { const x = mix(-40, 360, k), y = pathY(x); things.push([x, y, a.bike ? bike(w * 40, a.d, a.o) : person(w * 36, { ...a.o, dir: a.d }), a.bike ? 1.25 : a.o.k]); if (a.dog && !a.bike) things.push([x + (18 + Math.sin(w * 30) * 8) * a.d, y + 8, dog(w * 64, a.d, a.dog), 1.15]); }
        if (act === 'sheep') { const at = q => [150 + Math.sin(q * TAU) * 78, 104 + Math.sin(q * TAU * 2 + v) * 30], [cx, cy] = at(t), d = at(t + .003)[0] > cx ? 1 : -1; for (const [u, w, h] of s.flock) things.push([cx + u + Math.sin((t * 5 + h) * TAU) * 9, cy + w + Math.cos((t * 4 + h) * TAU) * 7, sheep(t * 70 + h, d), 1.2]); const a = t * TAU * 6; things.push([cx + Math.cos(a) * 66, cy + Math.sin(a) * 48, dog(t * 210, Math.sin(a) < 0 ? 1 : -1, DOGS[2]), 1.15]); }
        for (const [x, y, p, k] of things) cast(S, x, y, p, k, 1.28, -.92);
        const kite = (cx, cy, f, z = 1) => { const a = .5 + sway * .5, c = Math.cos(a), n = Math.sin(a); for (let j = -13; j <= 19; j += .5) { const w = j < 0 ? 10 * (1 + j / 13) : 10 * (1 - j / 19); for (let u = -w; u <= w; u += .5) f(cx + (u * c - j * n) * z, cy + (u * n + j * c) * z, u, j); } return j => [cx - j * n * z, cy + j * c * z]; };
        if (act === 'kite') kite(ks[0], ks[1], (x, y) => mark(S, x, ks[1] + (y - ks[1]) * .6, .85), .9);
        const air = act === 'balloons' ? s.air.flatMap(b => { const k = mod(t - b.t0, 1) / .52; return k < 1 ? [{ ...b, x: mix(-50, 370, k), Y: b.y + Math.sin(k * 7) * 8 - k * 14 }] : []; }) : [];
        for (const b of air) for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) if (i * i + j * j < 400 * b.k * b.k) mark(S, b.x + 62 + i, b.Y + 78 + j * .6, .85);
        s.birds.shade(S, t);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const a = noise((x + y * .55) * .03 - t * 84, (y - x * .35) * .011 + 3, 12), b = noise((x + y * .4) * .07 - t * 168, y * .05, 24), gust = smooth(.52, .9, a) * .17 + (b - .5) * .09;
          V[i] = s.B[i] + (M[i] ? 0 : gust) - S[i] * (M[i] ? .34 : .3) + smooth(330, 0, x + (H - y)) * .1 - smooth(120, 0, y) * .05;
        }
        g.resolve(this.ramps);
        const FC = kind === 'poppy' ? [['#ff6a50', '#d03844'], ['#ff8060', '#c83040'], ['#e84848', '#a82c40']] : [['#fff8e0', '#ffe08c'], ['#ff8a70', '#d84c50'], ['#e8a8d8', '#b478b8']];
        for (const [x, y, i] of s.flowers) { const dx = Math.sin(t * TAU * 23 + x * .04) > .3 ? 1 : 0, c = FC[i % 9 % 3]; g.put(x, y + 1, C('#3c6858')); g.put(x + dx, y, C(c[0])); if (i % 2 || kind === 'poppy') g.put(x + dx + 1, y, C(c[1])); if (kind === 'poppy') g.put(x + dx, y - 1, C(c[0])); }
        const tc = i => this.ramps[0][i];
        for (let i = 0; i < 70; i++) { const x = hash(i, 11 + v) * W, y = hash(i, 12 + v) * H, o = (y | 0) * W + (x | 0); if (s.K[o] < 9) continue; tuft(g, x, y, 4, 6, S[o] < .3 ? [tc(9), tc(13), tc(18)] : [tc(3), tc(6), tc(9)], i, Math.sin(t * TAU * 19 + x * .04 + y * .02) * 1.5 + 1.5); }
        inOrder(things.map(([x, y, p, k]) => [y, () => stand(g, x, y, p, k)]));
        if (act === 'kite') {
          const sag = 9 + Math.sin(t * TAU * 15) * 3; stroke(px + 7 * K, py - 25 * K, kx, ky, 1, 1, (x, y, z, k) => g.blend(x, y + Math.sin(k * Math.PI) * sag, C('#fffbe8'), .8));
          const tail = kite(kx, ky, (x, y, u, j) => g.put(x, y, Math.abs(u) < .5 || Math.abs(j) < .5 ? C('#fff0c8') : KC[u < 0 ? (j < 0 ? 0 : 1) : (j < 0 ? 2 : 3)])), [tx, ty] = tail(19);
          for (let j = 0; j < 30; j++) { const x = tx - j * .8 * sway - j * .55 + Math.sin(j * .33 - t * TAU * 45) * j * .16, y = ty + j * .95; g.put(x, y, C('#fff0c8')); if (j % 7 === 5) { const c = j % 2 ? C('#ffd860') : KC[0]; for (const d of [-1, 1]) { g.put(x + d, y, c); g.put(x + d * 2, y - 1, c); g.put(x + d * 2, y + 1, c); g.put(x + d * 2, y, c); } } }
        }
        for (const tr of s.trees) show(g, tr, Math.sin(t * TAU * 17 + tr.x) * .9);
        for (const b of air.sort((a, c) => a.Y - c.Y)) { const R = 21 * b.k; for (let j = -R; j <= R * 1.35; j++) { const w = j < R * .35 ? Math.sqrt(Math.max(0, R * R - j * j)) : mix(R * .94, 4, (j - R * .35) / R); for (let i = -w; i <= w; i++) { const a = Math.asin(clamp(i / (w + .5), -1, 1)), se = Math.floor((a + 9) * 2.2) % 2, l = -i / R * .7 - j / R * .5 + (hash(i | 0, j | 0) - .5) * .25; g.put(b.x + i, b.Y + j, (se ? b.c : b.c2)[l > .4 ? 2 : l > -.35 ? 1 : 0]); } } for (const d of [-3, 3]) stroke(b.x + d, b.Y + R * 1.3, b.x + d * .8, b.Y + R * 1.3 + 7, 1, 1, (x, y) => g.put(x, y, C('#4a2a3c'))); for (let j = 0; j < 5; j++) for (let i = -4; i <= 4; i++) g.put(b.x + i, b.Y + R * 1.3 + 7 + j, C(i < -1 ? '#d89858' : j % 2 ? '#8a5444' : '#a46c4c')); }
        s.birds.draw(g, t); drift(g, t, leaf === 'green' ? 8 : 30, LEAF[leaf]); g.grade(mood); if (mood.dark) flies(g, t, 18);
      }
    };
  };

  // ---------- snow ----------
  families.snow = v => {
    const r = rng(9000 + v * 97), mood = MOOD[pick(['gold', 'moon', 'dawn', 'noon', 'dusk', 'grey', 'ember'], moodFor(v, 7, 3, 3))], what = pick(['cabin', 'pond', 'deer'], v), sub = { cabin: 'cabin in the pines', pond: 'skaters on a pond', deer: 'deer among the pines' }[what], heavy = r() * 150 + 30, PX = 130 + r() * 60, PY = 92 + r() * 18, RX = 104 + r() * 26, RY = 58 + r() * 12;
    const lane = what === 'pond' ? 210 + r() * 12 : 176 + r() * 34, inc = (r() - .3) * (what === 'pond' ? .06 : .3), pathAt = k => { const x = mix(-46, 366, k); return [x, lane - (x - 160) * inc + Math.sin(x * .03 + v) * 9]; };
    return {
      name: `${mood.n} snow, ${sub}`, flip: v % 2 === 1, ramps: [ramp(['#2a2c60', '#454c86', '#6c78ac', '#9ca8cc', '#ccd0dc', '#f4e8dc', '#fffaf0'], 20), ramp(['#1c2450', '#343e70', '#545e8c', '#7c84a4', '#a8a8b8', '#d8ccc8', '#fff4ec'], 20)],
      init() {
        const s = { B: new Float32Array(N), M0: new Uint8Array(N), S0: new Float32Array(N), items: [] };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const a = Math.atan2((y - PY) / RY, (x - PX) / RX), e = Math.hypot((x - PX) / RX, (y - PY) / RY) - (noise(Math.cos(a) * 1.3 + 9, Math.sin(a) * 1.3 + 9 + v * 5) - .5) * .5, ice = what === 'pond' && e < 1;
          s.M0[i] = ice ? 1 : 0; s.B[i] = ice ? .46 + (fbm(x * .012 + y * .012, (x - y) * .05 + v) - .5) * .34 + (Math.abs(noise(x * .05, y * .06 + v) - .5) < .012 ? .12 : 0) - (e > .95 ? .18 : 0) : .74 + (fbm(x * .018 + v, y * .034) - .5) * .42 + (hash(x, y) > .99 ? .16 : 0) + (what === 'pond' && e < 1.07 ? .14 : 0);
        }
        const c = tones('#16304c', '#2c5c5c', '#7c9a78'), white = tones('#8890b8', '#ccd4e4', '#fffaf0'), add = p => { castSprite(s.S0, p, 1.35, -.72); s.items.push(p); };
        s.home = [96 + r() * 90, 122 + r() * 20]; s.night = !!mood.dark;
        const clear = (x, y) => { const k = (x + 46) / 412; if (Math.abs(y - pathAt(k)[1]) < 15) return false; if (what === 'pond') return Math.hypot((x - PX) / RX, (y - PY) / RY) > 1.16; if (what === 'cabin') return Math.abs(x - s.home[0]) > 52 || y < s.home[1] - 32 || y > s.home[1] + 48; return Math.hypot((x - 160) / 120, (y - 118) / 52) > 1; };
        for (let i = 0; i < 34; i++) { const x = r() * 340 - 10, y = 30 + r() * 240; if (clear(x, y) && s.items.every(p => Math.hypot(p.x - x, (p.y - y) * 1.6) > 24)) add(pine(x, y, 34 + r() * 32, i + v, c, white)); }
        if (what !== 'cabin') for (let i = 0; i < 2; i++) { const x = r() < .5 ? r() * 50 : 270 + r() * 50, y = 220 + r() * 30; if (clear(x, y)) add(leafTree(x, y, r() * 900 | 0, 20, 0)); }
        if (what === 'cabin') { const [x, y] = s.home, at = frame(x, y, -.3, .8), wall = ['#3a2440', '#5c3844', '#8c5848', '#b87c54'].map(C), sn = white;
          s.win = [at(-16, 14), at(14, 14)].map(p => [p[0], p[1] - 11]); s.chim = at(16, -4); s.chim[1] -= 44;
          const cab = sprite(x, y + 18, g => { slab(g, at, 0, 20, -30, 30, -15, 15, (u, w, h, f) => f ? wall[h % 4 === 0 ? 0 : 1] : w > 0 && Math.abs(u) < 5 && h < 15 ? wall[Math.abs(u) > 4 ? 3 : 0] : wall[h % 4 === 0 ? 1 : 2], () => 0);
            for (let k = -34; k <= 34; k += .5) { const ridge = at(k, 0), L = at(k, -20), R = at(k, 21); stroke(ridge[0], ridge[1] - 38, L[0], L[1] - 17, 1, 1, (a, b) => g.put(a, b, sn[0])); }
            for (let k = -34; k <= 34; k += .5) { const ridge = at(k, 0), R = at(k, 21); stroke(ridge[0], ridge[1] - 38, R[0], R[1] - 17, 1, 1, (a, b, _, q) => g.put(a, b, q > .96 ? sn[0] : hash(a | 0, b | 0) > .93 ? sn[1] : sn[2])); }
            for (const e of [-30, 30]) for (let w = -15; w <= 15; w += .5) { const p = at(e, w), h = 18 + (1 - Math.abs(w) / 18) * 17; if (e < 0) for (let j = 18; j < h; j++) g.put(p[0], p[1] - j, wall[j % 4 === 0 ? 0 : 1]); }
            slab(g, frame(s.chim[0], s.chim[1] + 14, -.3, .8), 0, 13, -4, 4, -3, 3, (u, w, h, f) => C(f ? '#54384c' : h % 4 === 0 ? '#6c4854' : '#94645c'), () => sn[2]); }); add(cab); }
        s.crew = crew(r, 4, .4, () => ({ o: folk(r, 'cold'), dog: r() < .45 ? pick(DOGS, r() * 5) : 0, sled: r() < .35 ? folk(r, 'cold') : 0 }));
        s.prints = s.crew.flatMap(a => Array.from({ length: 74 }, (_, i) => { const k = (i + .5) / 74, p = pathAt(a.d > 0 ? k : 1 - k); return [p[0] + (i % 2 ? 1 : -1), p[1] + (i % 2 ? 2 : -2), a.t0 + k * a.dur, a.sled]; }));
        s.sk = Array.from({ length: 1 + (v + r() * 2 | 0) % 3 }, (_, i) => ({ o: folk(r, 'cold'), a: 2 + i, b: 3 + i * 2, f: r() * 6, q: 7 + i })); s.herd = Array.from({ length: 5 }, () => [r() * 6, 16 + r() * 60, r() * 30, 1 + r() * 2 | 0]); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0); const acts = [];
        const skAt = (k, q) => [PX + (Math.sin((q * k.a + k.f) * TAU) * .62 + Math.sin(q * k.q * TAU) * .2) * RX, PY + (Math.sin((q * k.b + k.f) * TAU) * .56 + Math.cos(q * k.q * TAU) * .18) * RY];
        if (what === 'pond') for (const k of s.sk) { const p = skAt(k, t), n = skAt(k, t + .002), d = n[0] > p[0] ? 1 : -1; acts.push([p[0], p[1], person(t * 40 + k.f, { ...k.o, dir: d, stride: 4.4, lean: 1.6, front: (l, h) => [[l, h - .5, l + 5 * d, h - 1 + Math.sin(t * TAU * 23) * 2, 1.6, 1.3, k.o.top]], back: [[l0(d), 17, -6 * d, 16 - Math.sin(t * TAU * 23) * 2, 1.6, 1.3, k.o.top]] }), 1.3]); }
        if (what === 'deer') for (const [a, rad, h, m] of s.herd) { const f = q => [160 + Math.sin(q * TAU * m + a) * (40 + rad), 112 + Math.cos(q * TAU * (m + 1) + a * 2) * (14 + h * .8)], p = f(t), n = f(t + .002); acts.push([p[0], p[1], deer(t * 60 + a, n[0] > p[0] ? 1 : -1), 1.15]); }
        for (const { a, k, w } of active(s.crew, t)) { const p = pathAt(k); acts.push([p[0], p[1], person(w * 37, { ...a.o, dir: a.d }), a.o.k]); if (a.dog) acts.push([p[0] + (19 + Math.sin(w * 30) * 7) * a.d, p[1] + 9, dog(w * 66, a.d, a.dog), 1.15]); if (a.sled) { const o = a.sled, d = a.d; acts.push([p[0] - 27 * d, p[1] + 1, [[-9 * d, 1, 8 * d, 1, 2, 2, CLOTH[0]], [8 * d, 1, 11 * d, 4, 1, 1, CLOTH[0]], [10 * d, 3, 24 * d, 11, 1, 1, HAIRS[0]], [-3 * d, 3, 4 * d, 3, 3, 2.4, o.legs], [-3 * d, 3, -2 * d, 10, 4.4, 4, o.top], [-2 * d, 11, -1.8 * d, 14, 3.4, 3.4, o.skin], [-2 * d, 14, -2 * d, 16, 4, 3, o.hair]], 1.15]); } }
        for (const [x, y, p, k] of acts) cast(S, x, y, p, k, 1.35, -.72);
        for (let i = 0; i < N; i++) V[i] = s.B[i] - S[i] * (M[i] ? .24 : .34);
        const carve = (x, y, q) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H - 1) V[y * W + x] += q; };
        for (const [x, y, t0, sl] of s.prints) { const a = mod(t - t0, 1); if (a > .72) continue; const f = 1 - smooth(.45, .72, a); for (let j = 0; j < 3; j++) { carve(x + j, y, -.32 * f); carve(x + j, y + 1, .1 * f); } if (sl) for (const w of [-4, 4]) for (let j = -3; j < 3; j++) carve(x + j, y + w, -.2 * f); }
        if (what === 'pond') for (const k of s.sk) { let q = skAt(k, t); for (let j = 1; j < 170; j++) { const p = skAt(k, t - j * .0022), f = .3 * (1 - j / 170); stroke(q[0], q[1], p[0], p[1], 1, 1, (x, y) => { carve(x, y, f); if (j % 26 < 18) carve(x, y + 3, f * .8); }); q = p; } }
        g.resolve(this.ramps);
        inOrder([...s.items.map(p => [p.y, () => show(g, p)]), ...acts.map(([x, y, p, k]) => [y, () => stand(g, x, y, p, k)])]);
        g.grade(mood);
        if (what === 'cabin') { const lit = s.night || v % 2 === 0; for (const [x, y] of s.win) { for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) g.put(x + i, y + j - i * .24, C(Math.abs(i) === 4 || Math.abs(j) === 4 || i === 0 ? '#4a2c40' : lit ? (j < 0 ? '#ffe49a' : '#ffb85c') : '#7c90b0')); if (lit) { g.glow(x, y, 26, C('#ffb45c'), .5); g.glow(x + 2, y + 24, 22, C('#ffb45c'), .32); } } smoke(g, () => s.chim, t, 14, 1 / 9, C(s.night ? '#a8a4c8' : '#fff4ec'), .5); }
        snowfall(g, t, heavy);
      }
    };
  };
  const l0 = d => -.4 * d;

  // ---------- river ----------
  families.river = v => {
    const r = rng(11000 + v * 97), mood = MOOD[pick(['noon', 'gold', 'dawn', 'grey', 'dusk', 'ember', 'moon'], v)], leaf = pick(['green', 'autumn', 'cherry', 'gold', 'teal'], v), craft = pick(['canoes', 'paper boats', 'ducks', 'log rafts'], v + (v / 4 | 0)), arch = r() < .5, A = (.25 + r() * .4) * (r() < .5 ? 1 : -1), half = 40 + r() * 16, ba = r() * 90 - 45, f1 = r() * 6;
    const c = Math.cos(A), n = Math.sin(A), bend = a => Math.sin(a * .018 + f1) * 15, at = (a, b) => [160 + a * c - (b + bend(a)) * n, 120 + a * n + (b + bend(a)) * c], bw = pick([WOOD, hue6('#c04848'), hue6('#9c98a8')], v), rise = arch ? 13 : 0, deckH = b => 7 + rise * Math.cos(clamp(Math.abs(b) / (half + 14)) * Math.PI / 2);
    const land = { green: ['#1c2c4c', '#2a4c58', '#44704c', '#789450', '#b0b45c', '#e4d47c', '#fff4bc'], autumn: ['#33264c', '#5c3c50', '#885c48', '#b88848', '#dcb45c', '#f4d888', '#fff4c8'], cherry: ['#20304c', '#34545c', '#547c58', '#8ca464', '#c4c480', '#f0dcac', '#fff4dc'], gold: ['#2c2c4c', '#4c4c50', '#74704c', '#a8984c', '#d8c05c', '#f4e08c', '#fff8c8'], teal: ['#142844', '#1c4858', '#2c6c68', '#4c9474', '#88b480', '#c8d490', '#f4f0b8'] }[leaf];
    const wat = pick([['#142c54', '#1e4c74', '#30748c', '#5ca0a0', '#9cc8b4', '#dcecd4', '#ffffff'], ['#143c48', '#1c5c5c', '#308474', '#64ac88', '#a8d0a0', '#e4f0cc', '#ffffff'], ['#28346c', '#3c5490', '#5c80b0', '#8cacc8', '#bcd0dc', '#ecf0f0', '#ffffff']], v / 2 | 0);
    return {
      name: `${mood.n} river with ${craft}, ${leaf} trees`, flip: false, ramps: [ramp(land, 20), ramp(wat, 18), ramp(['#4a3a5c', '#80607c', '#b48c84', '#dcbc98', '#f8e4b8'], 12)],
      init() {
        const s = { A: new Float32Array(N), B: new Float32Array(N), G: new Float32Array(N), S0: new Float32Array(N), items: [], M0: new Uint8Array(N), wake: new Float32Array(N) };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const dx = x - 160, dy = y - 120, a = dx * c + dy * n, b = -dx * n + dy * c - bend(a); s.A[i] = a; s.B[i] = b;
          const e = Math.abs(b) - half + (noise(x * .07, y * .07 + v) - .5) * 12, pth = Math.abs(a - ba) < 7 + (noise(x * .2, y * .2) - .5) * 5;
          s.M0[i] = e < 0 ? 1 : e < 6 || pth ? 2 : 0; const col = hash(x, 5) * 7 | 0, bl = hash(x, Math.floor((y + col) / 6)); s.G[i] = e < 0 ? e : e < 6 ? .42 + e * .07 + (hash(x, y) - .5) * .12 : pth ? .66 + (hash(x, y) - .5) * .14 : .5 + (fbm(x * .02 + v, y * .035) - .5) * .4 + (bl - .5) * .15;
        }
        const add = p => { castSprite(s.S0, p, 1.2, .72); s.items.push(p); };
        for (let i = 0; i < 9; i++) { const a = r() * 380 - 190, b = (r() < .5 ? -1 : 1) * half * (.68 + r() * .24); if (Math.abs(a - ba) < 26) continue; const p = at(a, b), R = 4 + r() * 6; add(rock(p[0], p[1], R, i + v)); for (let k = 0; k < N; k++) { const da = s.A[k] - a, db = s.B[k] - b; if (da > -R && da < 46 && Math.abs(Math.abs(db) - (R + da * .14)) < 1.6 + da * .02) s.wake[k] = Math.max(s.wake[k], .5 * (1 - da / 46)); } }
        for (let i = 0; i < 90 && s.items.length < 22; i++) { const a = r() * 420 - 210, b = (r() < .5 ? -1 : 1) * (half + 18 + r() * 90), p = at(a, b); if (p[0] < -10 || p[0] > 330 || p[1] < 10 || p[1] > 275 || Math.abs(a - ba) < 24 || s.items.some(q => Math.hypot(q.x - p[0], (q.y - p[1]) * 1.5) < 34)) continue; if (p[1] > at(a, half)[1] - 8 || p[1] < at(a, -half)[1] - 6) add(r() < .72 ? leafTree(p[0], p[1], r() * 900 | 0, 10 + r() * 6, LEAF[leaf], 4) : r() < .5 ? rock(p[0], p[1], 5 + r() * 5, i) : pine(p[0], p[1], 34 + r() * 18, i, tones('#16304c', '#2c5c50', '#88a864'))); }
        for (let b = -half - 14; b <= half + 14; b += .6) for (let u = -9; u <= 9; u += .6) { const p = at(ba + u, b - bend(ba + u) + bend(ba)), h = deckH(b); mark(s.S0, p[0] + h * 1.2, p[1] + h * .72); }
        s.crew = crew(r, 6, .26, () => ({ o: folk(r), dog: r() < .3 ? pick(DOGS, r() * 5) : 0 }));
        s.boats = Array.from({ length: craft === 'ducks' ? 7 : 5 }, (_, i) => ({ k: i / 5 + r() * .06, b: (r() - .5) * half * .66, c: hue6(pick(['#d84c44', '#3f8f8a', '#f0b83c', '#4a62a8', '#e88aa0'], i + v)), o: folk(r), w: r() * .6 - .3 })); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0);
        const ppl = active(s.crew, t).flatMap(({ a, k, w }) => { const f = (off, u) => { const b = mix(-215, 215, k) + off, p = at(ba + u, b - bend(ba + u) + bend(ba)), h = Math.abs(b) < half + 14 ? deckH(b) : 7 * smooth(half + 30, half + 14, Math.abs(b)); return [p[0], p[1], h, b]; }, dir = (a.d * -n) >= 0 ? 1 : -1; return [[f(0, a.d * 3), person(w * 42, { ...a.o, dir }), a.o.k], ...(a.dog ? [[f(15 * a.d, a.d * 3 + 3), dog(w * 70, dir, a.dog), 1.15]] : [])]; });
        for (const [p, parts, k] of ppl) cast(S, p[0] + p[2] * 1.2, p[1] + p[2] * .72, parts, k, 1.2, .72);
        const fl = s.boats.map(b => { const k = fract(b.k + t * 2), a = mix(-235, 235, k), B = b.b + Math.sin((k * 2 + b.k) * TAU) * 5, p = at(a, B), q = at(a + 4, B); return { ...b, x: p[0], y: p[1], a: Math.atan2(q[1] - p[1], q[0] - p[0]) + b.w * Math.sin((t * 9 + b.k) * TAU), l: a, B }; });
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const m = M[i]; if (m !== 1) { V[i] = s.G[i] - S[i] * .32 + (m ? 0 : (noise((x + y) * .05 - t * 96, y * .03, 16) - .5) * .1); continue; }
          const a = s.A[i], b = s.B[i], e = -s.G[i], w = noise(a * .04 - t * 60, b * .13, 20), w2 = noise(a * .09 - t * 135, b * .3 + w * 2, 45);
          let q = .3 + w * .22 + (w2 - .5) * .16 + smooth(14, 0, e) * .1; if (e < 2.5 + w2 * 3) q = .9; if (w2 > .8 && w > .5) q += .24; if (s.wake[i]) q += s.wake[i] * (w2 > .42 ? 1 : .25); V[i] = q - S[i] * .16;
        }
        for (const f of fl) for (let j = 0; j < 34; j++) for (const d of [-1, 1]) { const p = at(f.l - j * 1.4, f.B + d * (3 + j * .32)), X = Math.round(p[0]), Y = Math.round(p[1]); if (craft !== 'log rafts' && X >= 0 && Y >= 0 && X < W && Y < H && M[Y * W + X] === 1) V[Y * W + X] += .22 * (1 - j / 34); }
        g.resolve(this.ramps);
        const boat = f => {
          const { x, y, c: cc, o } = f; if (x < -40 || x > 360) return;
          if (craft === 'canoes') { const F = frame(x, y, f.a, .85); hull(g, F, 25, 6, 6, cc); const p = F(-3, 0), d = Math.cos(f.a) > 0 ? 1 : -1, st = Math.sin((t * 40 + f.k) * TAU); stand(g, p[0], p[1] - 4, [[0, 0, 4 * d, 1, 3, 2.4, o.legs], [0, 1, 1.4 * d, 9, 4.6, 4.2, o.top], [1.4 * d, 10, 1.6 * d, 13.5, 3.4, 3.4, o.skin], [1.4 * d, 13, 1.6 * d, 15, 4, 3, o.brim ?? o.hair], [1 * d, 8, 7 * d, 7 + st, 1.6, 1.4, o.top]], 1.15); stroke(p[0] + (7 - st * 3) * d, p[1] - 13, p[0] + (9 + st * 5) * d, p[1] + 9, 1.4, 1.4, (a, b) => g.put(a, b, C('#e8c08c'))); }
          else if (craft === 'paper boats') { const d = Math.cos(f.a) > 0 ? 1 : -1, w = tones('#a8a4c4', '#e8e4ec', '#ffffff'); stand(g, x, y, [[-7, 1, 7, 1, 2, 2, w], [-9, 4, 9, 4, 3, 3, w], [-10, 5, 10, 5, 1, 1, [w[2], w[2], w[2]]], [0, 5, 0, 13, 9, 1, [cc[1], cc[3], cc[4]]], [d, 13, d, 14, 1, 1, w]], 1.15); }
          else if (craft === 'ducks') { const d = Math.cos(f.a) > 0 ? 1 : -1, n = 1 + (f.k * 40 | 0) % 4; for (let i = n; i >= 0; i--) { const z = i ? .62 : 1, X = x - i * 10 * d, Y = y + Math.sin(t * TAU * 31 + i) * 1 + i * 1.6, cq = i ? tones('#a87840', '#e8c060', '#fff0a0') : f.k * 10 % 1 < .5 ? tones('#5c4048', '#947060', '#d8b490') : tones('#706c84', '#b8b0b8', '#f0ece4'); stand(g, X, Y, [[-5 * d, 3, 4 * d, 2.6, 5, 5, cq], [-6 * d, 5, -8 * d, 7, 2, 1, cq], [4 * d, 5, 5 * d, 10, 3, 3.4, i ? cq : f.k * 10 % 1 < .5 ? cq : tones('#143c40', '#2c7058', '#64b484')], [6 * d, 9, 9 * d, 8.4, 1.6, 1, tones('#c07030', '#f0a040', '#ffd070')]], z * 1.2); } }
          else { const F = frame(x, y, f.a, .85); for (let k = -2; k <= 2; k++) slab(g, (u, w) => F(u, w + k * 5), 0, 3, -21, 21, -2, 2, (u, w, h, e) => WOOD[e ? 3 : 1], (u, w, eu) => WOOD[eu < 2 ? 4 : w < 0 ? 4 : 3]); const p = F(-6, 0), d = Math.cos(f.a) > 0 ? 1 : -1; stand(g, p[0], p[1] - 3, person(.1, { ...o, dir: d, stride: 1.6 }), 1.2); stroke(p[0] + 6 * d, p[1] - 34, p[0] - 9 * d, p[1] + 14, 1.3, 1.3, (a, b) => g.put(a, b, C('#d8a868'))); }
        };
        const bridge = () => { const L = half + 14, F = (u, b) => at(ba + u, b - bend(ba + u) + bend(ba)), rail = u => { for (let b = -L; b <= L; b += .5) { const p = F(u, b), h = deckH(b); g.put(p[0], p[1] - h - 10, bw[4]); g.put(p[0], p[1] - h - 9, bw[2]); g.put(p[0], p[1] - h - 5, bw[3]); if (mod(b + L, 11) < 1.2) for (let j = 0; j < 12; j++) g.put(p[0], p[1] - h - j, bw[mod(b, 1) < .5 ? 4 : 2]); } }; const back = n > 0 ? 1 : -1; rail(n * 9 > 0 ? -9 : 9); for (let b = -L; b <= L; b += .5) for (let u = -9; u <= 9; u += .5) { const p = F(u, b), h = deckH(b); if (Math.abs(u) > 8.4) for (let j = 1; j < 5; j++) g.put(p[0], p[1] - h + j, bw[1]); g.put(p[0], p[1] - h, bw[mod(b, 5) < .8 ? 1 : 3 + (hash(Math.floor(b / 5), v) > .6 ? 1 : 0)]); } for (const [p, parts, k] of ppl.filter(q => Math.abs(q[0][3]) < L + 8).sort((a, b) => a[0][1] - b[0][1])) stand(g, p[0], p[1] - p[2], parts, k); rail(back * 9); };
        const bY = at(ba, 0)[1]; for (const f of fl.sort((a, b) => a.y - b.y)) boat(f);
        inOrder([...s.items.map(p => [Math.abs(s.B[clamp(p.y, 0, H - 1) * W + clamp(p.x, 0, W - 1)]) < half ? p.y - 60 : p.y, () => show(g, p, Math.sin(t * TAU * 13 + p.x) * .5)]), [bY, bridge], ...ppl.filter(q => Math.abs(q[0][3]) >= half + 22).map(([p, parts, k]) => [p[1], () => stand(g, p[0], p[1] - p[2], parts, k)])]);
        drift(g, t, leaf === 'green' || leaf === 'teal' ? 10 : 34, LEAF[leaf], .1); g.grade(mood); if (mood.dark) flies(g, t, 20);
      }
    };
  };

  // ---------- railway through farmland ----------
  families.rail = v => {
    const r = rng(13000 + v * 97), mood = MOOD[pick(['gold', 'moon', 'noon', 'dusk', 'dawn', 'grey', 'ember', 'storm'], moodFor(v, 8, 3, 3))], loco = pick(['steam', 'express', 'freight'], v), A = (.2 + r() * .4) * (r() < .5 ? 1 : -1), fa = r() * 1.2 - .6, cw = 70 + r() * 40, ch = 50 + r() * 30, off = r() * 50 - 25;
    const c = Math.cos(A), n = Math.sin(A), at = (u, w) => [160 + u * c - (w + off) * n, 120 + u * n + (w + off) * c], cols = pick(['#a83c48', '#3f7f8a', '#c89038', '#4a5c98', '#5c8058', '#d8ccb8', '#7c4a78'], v + (v / 7 | 0)), body = hue6(cols), night = !!mood.dark || mood === MOOD.storm;
    const crops = [['#1c2c4c', '#2a4c58', '#44704c', '#789450', '#b0b45c', '#e4d47c', '#fff4bc'], ['#4a3860', '#805860', '#b48050', '#dca850', '#f4cc68', '#ffe898', '#fff8cc'], ['#2c1c40', '#483050', '#704c58', '#987060', '#c09874', '#e4c498', '#fff0cc'], ['#241c50', '#3c2c6c', '#5c4890', '#8468a8', '#a88cb8', '#ccb4c0', '#f0dcc4'], ['#143048', '#1c5058', '#30745c', '#5c9c60', '#a0bc68', '#dcdc84', '#fff8c0'], ['#3c4038', '#747038', '#b4a430', '#e4d03c', '#f8e86c', '#fff8a8', '#ffffdc']];
    return {
      name: `${mood.n} ${loco} train through the fields`, flip: false, ramps: [...crops.map(q => ramp(q, 18)), ramp(['#2a2440', '#4c4058', '#786470', '#a89088', '#d8c0a4', '#fff0d0'], 12)],
      init() {
        const s = { G: new Float32Array(N), M0: new Uint8Array(N), S0: new Float32Array(N), items: [], C: new Float32Array(N) }, cf = Math.cos(fa), sf = Math.sin(fa);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const dx = x - 160, dy = y - 120, u = dx * c + dy * n, w = -dx * n + dy * c - off, p = dx * cf + dy * sf + (noise(x * .02, y * .02) - .5) * 14 + 900, q = -dx * sf + dy * cf + (noise(x * .02 + 9, y * .02) - .5) * 14 + 900, cy = Math.floor(q / ch), px = p + (cy % 2) * cw * .4, cx = Math.floor(px / cw), id = hash(cx * 7 + v * 31, cy), e = Math.min(mod(px, cw), cw - mod(px, cw), mod(q, ch), ch - mod(q, ch));
          const T = (fbm(x * .03, y * .05) - .5) * .24 + (hash(x, y) - .5) * .1; s.C[i] = 1;
          if (Math.abs(w) < 13) { s.M0[i] = 6; s.C[i] = 0; s.G[i] = Math.abs(w) > 11 ? .36 : Math.abs(Math.abs(w) - 5) < .8 ? .98 : Math.abs(w) < 8.5 && mod(u, 6) < 2.4 ? .2 : .5 + (hash(x, y) - .5) * .3; }
          else if (e < 2.4) { s.M0[i] = 0; s.G[i] = .24 + T; } else { const m = Math.floor(id * 6); s.M0[i] = m; const dir = fract(id * 17) < .5 ? p : q; s.G[i] = .52 + T + (mod(dir, m === 2 || m === 3 ? 6 : 4) < (m === 2 ? 2.6 : 1.6) ? -.13 : .03) + (fract(id * 31) - .5) * .12; }
        }
        const add = p => { castSprite(s.S0, p, 1.35, .8); s.items.push(p); }, leaf = pick(['green', 'autumn', 'gold', 'cherry'], v / 2 | 0);
        for (let i = 0; i < 120 && s.items.length < 20; i++) { const x = r() * 330 - 5, y = 20 + r() * 250, w = -(x - 160) * n + (y - 120) * c - off; if (Math.abs(w) < 24 || w > 0 && w < 60 && y < 200 + w || s.items.some(q => Math.hypot(q.x - x, q.y - y) < 24)) continue; add(r() < .7 ? leafTree(x, y, r() * 900 | 0, 8 + r() * 5, LEAF[r() < .7 ? leaf : 'green'], 4) : sprite(x, y, g => { const h = tones('#8c5c50', '#d8a04c', '#ffe090'); for (let j = -5; j <= 5; j++) for (let k = -6; k <= 6; k++) if (Math.hypot(j, k * .8) < 5) g.put(x + k, y - 4 + j, h[Math.hypot(j + 1, k + 2) < 3 ? 2 : j > 2 ? 0 : 1]); })); }
        if (v % 3 === 1) { const p = [60 + r() * 200, 60 + r() * 20]; if (Math.abs(-(p[0] - 160) * n + (p[1] - 120) * c - off) < 50) p[1] = 215; s.mill = p; add(sprite(p[0], p[1], g => { for (let h = 0; h < 32; h++) { const w = 8 - h * .12; for (let k = -w; k <= w; k++) g.put(p[0] + k, p[1] - h, C(h > 27 ? '#8c4048' : k < -2 ? '#fff4e0' : k < 3 ? '#e0d0c4' : '#9c8c9c')); } })); }
        s.trains = Array.from({ length: 4 }, (_, i) => ({ t0: i / 4 + r() * .05, d: i % 2 ? -1 : 1, n: loco === 'freight' ? 6 : 4 + r() * 2 | 0, sp: loco === 'express' ? 2 : 1 })); s.birds = birds(r, 3); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0); const LEN = 62, glowW = [], posts = [];
        const head = (tr, q) => { const k = mod(q - tr.t0, 1) / .23; return k <= 1 ? mix(-230, 230 + tr.n * LEN, k) : null; };
        const cars = s.trains.flatMap(tr => { const h = head(tr, t); return h === null ? [] : Array.from({ length: tr.n }, (_, i) => ({ u: (h - i * LEN) * tr.d, i, tr })).filter(o => Math.abs(o.u) < 250); });
        for (const o of cars) for (let u = -29; u <= 29; u += .8) for (let w = -9; w <= 9; w += .8) { const p = at(o.u + u, w); mark(S, p[0] + 10, p[1] + 6); mark(S, p[0] + 17, p[1] + 10); }
        s.birds.shade(S, t);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) V[i] = s.G[i] + s.C[i] * (noise((x + y * .5) * .04 - t * 84, y * .02, 12) - .5) * .16 - S[i] * .32;
        g.resolve(this.ramps);
        const freight = ['#a8584c', '#4c7480', '#c89c4c', '#6c6484', '#6c8858'].map(hue6);
        const drawCar = o => {
          const F = (u, w) => at(o.u + u, w), front = o.i === 0, d = o.tr.d, steam = loco === 'steam' && front, B = loco === 'freight' && !front ? freight[(o.i * 3 + v) % 5] : steam ? hue6('#4c4c68') : body, hh = steam ? 11 : 15, dark = C('#14122a');
          slab(g, F, 0, hh, -29, 29, -8.5, 8.5, (u, w, h, f) => { if (h < 3) return Math.abs(Math.abs(u) - 19) < 6 ? C(h ? '#3c3850' : '#1c1a30') : dark; if (loco !== 'freight' && !steam && !f && h > 7 && h < 12) return mod(u + 29, 9) > 2.4 ? C(night ? '#ffe08c' : '#3c5478') : B[2]; if (f && front && u * d > 0 && h > 6 && h < 12 && !steam) return C(night ? '#ffe8a8' : '#5c7c9c'); return B[h === 6 || h === 13 ? 4 : f ? 2 : loco === 'freight' && mod(u, 7) < 1 ? 1 : 2]; },
            (u, w, eu, ew) => steam ? (ew < 3 ? B[1] : Math.abs(u * d + 19) < 9 ? body[ew < 4 ? 2 : 3] : mod(u, 13) < 1.4 ? C('#d8a850') : B[ew < 5 ? 2 : ew < 7 ? 4 : 3]) : loco === 'freight' && !front && o.i % 2 ? (ew < 1.6 || eu < 1.6 ? B[4] : pick(['#4c3848', '#c8a060', '#5c5468'].map(C), o.i + (hash(u * 2 | 0, w * 2 | 0) > .8 ? 1 : 0))) : ew < 1.2 || eu < 1.2 ? B[4] : mod(u, 19) < 1 ? B[2] : Math.abs(w) < 2 && mod(u + 5, 19) < 7 ? B[2] : B[3]);
          if (steam) { slab(g, F, 11, 19, Math.min(-28 * d, -11 * d), Math.max(-28 * d, -11 * d), -8.5, 8.5, (u, w, h, f) => h > 13 && h < 17 && (f || mod(u, 8) > 2) ? C(night ? '#ffd880' : '#3c5478') : body[2], (u, w, eu, ew) => body[eu < 1.2 || ew < 1.2 ? 4 : 3]); const p = F(20 * d, 0); for (let h = 11; h < 19; h++) for (let k = -2.4; k <= 2.4; k++) g.put(p[0] + k, p[1] - h, C(h > 16 ? '#d8a850' : k < 0 ? '#6c6884' : '#2a2844')); }
          if (night && !steam && loco !== 'freight') for (const u of [-18, 0, 18]) glowW.push([...F(u, 9)]); if (front) posts.push([...F(29 * d, 0), d]);
        };
        inOrder([...cars.map(o => [at(o.u, 0)[1] + 8, () => drawCar(o)]), ...s.items.map(p => [p.y, () => show(g, p, Math.sin(t * TAU * 13 + p.x) * .5)])]);
        if (s.mill) for (let a = 0; a < 4; a++) { const an = (a / 4 + t * 7) * TAU, x = s.mill[0] - 2, y = s.mill[1] - 27; stroke(x, y, x + Math.cos(an) * 23, y + Math.sin(an) * 23, 1, 1, (p, q) => g.put(p, q, C('#5c3c4c'))); for (let k = 6; k < 23; k++) for (let w = 1; w < 6; w++) g.put(x + Math.cos(an) * k - Math.sin(an) * w, y + Math.sin(an) * k + Math.cos(an) * w, C((k + w) % 4 === 0 ? '#b8a0a0' : '#fff8e8')); }
        s.birds.draw(g, t); g.grade(mood);
        if (loco === 'steam') for (const tr of s.trains) for (let i = 0; i < 46; i++) { const age = i / 46 * .1 + mod(-t, .1 / 46), h = head(tr, t - age); if (h === null) continue; const k = age / .1, p = at((h + 20) * tr.d, 0); g.glow(p[0] + k * 46 + Math.sin(i * 3.1) * 0, p[1] - 22 - k * 42, 5 + k * 15 | 0, C(night ? '#b4b0d0' : '#fffaf0'), .75 * (1 - k)); }
        for (const [x, y] of glowW) { g.glow(x, y + 4, 22, C('#ffc870'), .4); } if (night) for (const [x, y, d] of posts) { g.glow(x, y - 6, 14, C('#fff0b0'), .9); for (let j = 1; j < 9; j++) g.glow(x + c * d * j * 9, y + n * d * j * 9, 7 + j * 2, C('#ffe8a0'), .3 * (1 - j / 9)); }
        if (mood === MOOD.storm) for (let i = 0; i < 160; i++) { const k = fract(t * (44 + i % 17) + hash(i, 4)), x = hash(i, 5) * 380, y = hash(i, 6) * 60 - 40 + k * 280; for (let j = 0; j < 8; j++) g.blend(x - j * .2, y + j, C('#c8d8e8'), .45); }
      }
    };
  };

  // ---------- camp in a clearing ----------
  families.camp = v => {
    const r = rng(15000 + v * 97), tv = moodFor(v, 5, 4, 2), ground = pick([['#0b1028', '#141c3a', '#22304a', '#3c4850', '#6c5c50', '#a87850', '#dc9c54', '#ffc870', '#fff0b0'], ['#081420', '#0e2430', '#183c40', '#305848', '#64704c', '#a48850', '#dcac58', '#ffd078', '#fff4b8'], ['#140c28', '#241638', '#40264c', '#683c54', '#985450', '#c87850', '#f0a058', '#ffc878', '#fff0b8'], ['#0c1434', '#182650', '#2c406c', '#4c5c7c', '#7c7478', '#b48c70', '#e0ac6c', '#ffd084', '#fff4c0'], ['#101018', '#1e1e2a', '#34343c', '#54504c', '#80684c', '#b0844c', '#dca854', '#ffd074', '#fff0b4']], tv);
    const kind = pick(['tents', 'van', 'lake', 'tents'], v), snowy = v % 4 === 3, FX = 150 + r() * 30, FY = 128 + r() * 20, nTent = kind === 'van' ? 1 : 1 + r() * 3 | 0, nCamp = 2 + r() * 2.9 | 0;
    return {
      name: `${pick(['Blue', 'Green', 'Plum', 'Clear', 'Smoky'], tv)} night camp ${kind === 'van' ? 'with a camper van' : kind === 'lake' ? 'by a lake' : snowy ? 'in the snow' : 'in the pines'}`, flip: v % 2 === 1,
      ramps: [ramp(snowy ? pick([['#10183c', '#202c5c', '#3c4c80', '#6470a0', '#9890b0'], ['#0c2438', '#184050', '#306870', '#5c9490', '#94aca0'], ['#241444', '#3c2464', '#604484', '#8c6ca0', '#b490ac'], ['#102450', '#204080', '#4068a8', '#7090c0', '#a4a4bc'], ['#1c1c30', '#34344c', '#585870', '#84808c', '#b0a098']], tv).concat(['#d0a89c', '#f4c48c', '#ffe4a8', '#fff8d8']) : ground, 24), ramp(['#060a20', '#0c1636', '#182850', '#2c3c68', '#5c4c70', '#a86860', '#f0a058', '#ffe098'], 22)],
      init() {
        const s = { G: new Float32Array(N), M0: new Uint8Array(N), items: [], S0: new Float32Array(N), fall: new Float32Array(N) };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const w = kind === 'lake' && x + (H - y) * -.9 + (noise(x * .03, y * .03 + v) - .5) * 40 < -62 + v % 3 * 14; s.M0[i] = w ? 1 : 0; const dx = x - FX, dy = (y - FY) * 1.35; s.fall[i] = 1 / (1 + (dx * dx + dy * dy) / 3000) ** 1.5; s.G[i] = .15 + (fbm(x * .025 + v, y * .04) - .5) * (snowy ? .14 : .2) + (hash(x, Math.floor((y + hash(x, 1) * 6) / 5)) - .5) * .06;
        }
        const water = (x, y) => s.M0[clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1)] === 1, add = p => { s.items.push(p); for (const [x, y] of p.d) { const h = p.y - y, u = x - p.x, a = Math.atan2(p.y - FY, p.x - FX); if (h >= 0) mark(s.S0, p.x + Math.cos(a) * h * 1.3 - Math.sin(a) * u, p.y + (Math.sin(a) * h * 1.3 + Math.cos(a) * u) * .7, .8); } };
        s.tents = [];
        for (let i = 0; i < nTent; i++) { const a = kind === 'van' ? 2.6 : -2.5 + i * 1.25 + r() * .3, x = FX + Math.cos(a) * 76, y = FY + Math.sin(a) * 52, col = tri(pick(['#d8783c', '#3f8f8a', '#c84c50', '#d8a83c', '#5c70a8'], i + v)); s.tents.push([x, y]);
          add(sprite(x, y + 9, g => { const ax = [26, -9], R = q => [x - 10 + ax[0] * q, y - 17 + ax[1] * q], L = q => [x - 26 + ax[0] * q, y - 3 + ax[1] * q], B = q => [x + 6 + ax[0] * q, y + 8 + ax[1] * q]; for (let q = 1; q >= 0; q -= .015) { const a = R(q), b = L(q), c = B(q); stroke(a[0], a[1], b[0], b[1], 1, 1, (m, n) => g.put(m, n, col[0])); stroke(a[0], a[1], c[0], c[1], 1, 1, (m, n, _, k) => g.put(m, n, col[k > .92 ? 0 : k < .08 ? 2 : 1])); } const a = R(0), b = L(0), c = B(0); for (let k = 0; k <= 1; k += .02) stroke(a[0], a[1], mix(b[0], c[0], k), mix(b[1], c[1], k), 1, 1, (m, n) => g.put(m, n, Math.abs(k - .5) < .2 ? C('#ffcf78') : k < .5 ? col[1] : col[2])); })); }
        if (kind === 'van') { const x = FX - 52, y = FY - 46, F = frame(x, y, -.2, .8), b = hue6(pick(['#e0604e', '#3f8f8a', '#f0b83c', '#5c80b8'], v / 3 | 0)), w = tones('#a8a0b4', '#f0e4d4', '#fff8ec'); s.van = [F(-10, 14), F(14, 14)]; add(sprite(x, y + 14, g => slab(g, F, 0, 25, -34, 34, -13, 13, (u, q, h, f) => h < 5 ? (Math.abs(Math.abs(u) - 21) < 5 && !f ? C(Math.abs(Math.abs(u) - 21) < 2 && h > 1 ? '#b8b0b8' : '#14122a') : h < 3 ? 0 : b[1]) : h < 13 ? b[f ? 2 : 3] : h > 14 && h < 22 && (f ? Math.abs(q) < 10 : mod(u + 34, 17) > 3) ? C('#ffd484') : w[f ? 0 : 1], (u, q, eu, eq) => eu < 1.2 || eq < 1.2 ? w[2] : Math.abs(eu - 20) < 1 ? w[0] : w[1]))); }
        const near = tones('#142434', '#2c4840', '#b08850'), far = tones('#080e20', '#101c30', '#1e3040'), white = tones('#3c4878', '#8088b0', '#ffe0b0');
        for (let i = 0; i < 160 && s.items.length < 36; i++) { const a = r() * TAU, d = 1 + r() * 1.1, x = FX + Math.cos(a) * 128 * d, y = FY + Math.sin(a) * 92 * d + 16; if (x < -20 || x > 340 || y < 12 || y > 300 || water(x, y) || s.items.some(p => Math.hypot(p.x - x, (p.y - y) * 1.6) < 21) || s.tents.some(p => Math.hypot(p[0] - x, p[1] - y) < 36) || kind === 'van' && Math.hypot(x - FX + 52, y - FY + 46) < 50) continue; add(pine(x, y, 40 + r() * 34, i + v, d < 1.35 && y < FY + 90 ? near : far, snowy ? white : null)); }
        s.camp = Array.from({ length: nCamp }, (_, i) => { const a = .25 + i / nCamp * 2.7 + (r() - .5) * .3, x = FX + Math.cos(a) * 35, y = FY + 4 + Math.sin(a) * 24, d = x < FX ? 1 : -1, o = folk(r, 'cold'); return { x, y, d, o, f: r() }; }); s.dog = r() < .6 ? pick(DOGS, r() * 5) : 0; return s;
      },
      draw(g, t, s) {
        const { V, M } = g, fl = .92 + .05 * Math.sin(t * TAU * 173) + .04 * Math.sin(t * TAU * 277 + 1) + .03 * Math.sin(t * TAU * 71); M.set(s.M0);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const L = s.fall[i] * fl * (1 - s.S0[i] * .6); if (M[i]) { const w = noise(x * .06 + t * 60, y * .2, 20) - .5, rip = Math.sin(y * .75 + w * 7 + t * TAU * 29); const gl = Math.exp(-(((x - FX * .32 + y * .1 + w * 30) / 30) ** 2)); V[i] = .16 + w * .1 + L * (.8 + rip * .3) + gl * (rip > .3 ? .16 : .02); } else V[i] = s.G[i] + L * .84;
        }
        for (const c of s.camp) { const a = Math.atan2(c.y - FY, c.x - FX); for (let j = 4; j < 30; j++) for (let w = -4; w <= 4; w++) { const X = Math.round(c.x + Math.cos(a) * j - Math.sin(a) * w), Y = Math.round(c.y + (Math.sin(a) * j + Math.cos(a) * w) * .7); if (X >= 0 && Y >= 0 && X < W && Y < H) V[Y * W + X] -= .045 * (1 - j / 34); } }
        g.resolve(this.ramps);
        for (let i = 0; i < 90; i++) { const x = hash(i, 11 + v) * W, y = hash(i, 12 + v) * H, o = (y | 0) * W + (x | 0); if (s.M0[o] || snowy || Math.hypot(x - FX, y - FY) < 26) continue; const q = V[o] * 23 | 0, R = this.ramps[0]; tuft(g, x, y, 4, 5, [R[clamp(q - 1, 0, 23)], R[clamp(q + 1, 0, 23)], R[clamp(q + 4, 0, 23)]], i, Math.sin(t * TAU * 11 + x) * .8); }
        const fire = () => {
          for (let a = 0; a < 11; a++) { const x = FX + Math.cos(a / 11 * TAU) * 12, y = FY + Math.sin(a / 11 * TAU) * 7; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 6) g.put(x + i, y + j, C(j < 0 ? '#a88478' : '#4c4054')); }
          for (const [a, b, c, d] of [[-8, 2, 7, -3], [-7, -3, 8, 2], [-2, 4, 2, -5]]) stroke(FX + a, FY + b, FX + c, FY + d, 3, 3, (x, y, z) => g.put(x, y, C(z < 0 ? '#b8683c' : '#4c2838')));
          g.glow(FX, FY - 8, 46, C('#ff9c4c'), .5 * fl);
          for (let h = 0; h < 26; h++) { const w = (h < 5 ? 4 + h * .5 : 6.5 * (1 - (h - 5) / 21)) * (.8 + .3 * Math.sin(t * TAU * 211 + h * .5)), x = FX + Math.sin(t * TAU * 137 - h * .34) * h * .16 + Math.sin(t * TAU * 89 - h * .2) * h * .1; for (let i = -w; i <= w; i++) { const e = Math.abs(i) / (w + .5) + h / 34; g.put(x + i, FY - 1 - h, C(e < .42 ? '#fffbd8' : e < .68 ? '#ffe078' : e < .95 ? '#ffac44' : '#f06c3c')); } }
          for (let i = 0; i < 16; i++) { const k = fract(t * (17 + i % 7) + hash(i, 5)); g.blend(FX + (hash(i, 6) - .5) * 14 + Math.sin((k * 2 + hash(i, 7)) * TAU) * 6 + k * 12, FY - 14 - k * 62, C(k < .5 ? '#ffe08c' : '#ff8c4c'), 1 - k); }
        };
        const sit = c => { const { d, o, f, x, y } = c, n = Math.sin((t * 9 + f) * TAU) * .8, warm = q => d > 0 ? [q[0], q[1], q[2]] : q; for (let j = 0; j < 4; j++) for (let i = -7; i <= 7; i++) g.put(x + i, y - j + 1, C(j === 3 ? '#a86c48' : '#54343c')); stand(g, x, y - 2, [[0, 1, 5 * d, 3, 3, 2.6, o.legs], [5 * d, 3, 5.4 * d, -2, 2.2, 2, o.legs], [0, 1, (1 + n * .4) * d, 10, 5, 4.4, warm(o.top)], [(1 + n * .4) * d, 11, (1.3 + n * .5) * d, 15, 3.6, 3.6, o.skin], [(1 + n * .4) * d, 14.4, (1.2 + n * .5) * d, 17, 4.2, 3, o.hair], [(1 + n * .4) * d, 8.6, 7 * d, 8 + n, 1.8, 1.5, o.top], ...(f < .5 ? [[7 * d, 8 + n, 17 * d, 9 + n, 1, 1, tones('#8a5c44', '#8a5c44', '#c89468')], [16 * d, 9 + n, 18 * d, 9 + n, 2.4, 2.4, tones('#d8c0b0', '#fff4e4', '#ffffff')]] : [])], 1.15, d > 0 ? 1 : -1); };
        inOrder([...s.items.map(p => [p.y, () => show(g, p, Math.sin(t * TAU * 11 + p.x) * .4)]), [FY + 4, fire], ...s.camp.map(c => [c.y, () => sit(c)]), ...(s.dog ? [[FY + 6, () => stand(g, FX - 50, FY + 6, [[-5, 2.4, 5, 2.4, 4.4, 4.4, s.dog], [4, 5.4 + Math.sin(t * TAU * 12) * .5, 8, 6, 4, 2.6, s.dog], [4, 9, 4.4, 7, 1.4, 1.2, [s.dog[0], s.dog[0], s.dog[0]]], [6, 1, 9, .6, 1.4, 1.2, s.dog], [-5, 2, -9, 1 + Math.max(0, Math.sin(t * TAU * 40)) * 2, 1.4, 1, s.dog]], 1.2, 1)]] : [])]);
        for (const [x, y] of s.tents) g.glow(x - 10, y - 2, 20, C('#ffc870'), .4); if (s.van) for (const [x, y] of s.van) g.glow(x, y - 16, 20, C('#ffd080'), .38);
        smoke(g, () => [FX, FY - 30], t, 12, 1 / 9, C('#9c98b4'), .16); if (snowy) snowfall(g, t, 90, C('#e8e4f4')); else flies(g, t, 20);
      }
    };
  };

  // ---------- desert ----------
  families.desert = v => {
    const r = rng(17000 + v * 97), mood = MOOD[pick(['gold', 'ember', 'dawn', 'noon', 'dusk', 'moon'], moodFor(v, 6, 4, 5))], extra = pick(['ruins', 'cacti', 'an oasis', 'rocks'], v), riders = pick(['Camel train', 'Riders and dogs', 'Walkers'], v), A = r() * .5 - .1, gap = 46 + r() * 30, wob = .7 + r() * .9, ox = 60 + r() * 200, oy = 50 + r() * 60;
    const sand = pick([['#4a2c54', '#803f54', '#b85c50', '#e08850', '#f4b468', '#ffdc94', '#fff4c8'], ['#4c3464', '#885478', '#c07c84', '#e4a48c', '#f8cca4', '#ffe8c8', '#fffaec'], ['#401c40', '#702c44', '#a44440', '#cc6440', '#e88c50', '#fcb870', '#ffe0a0'], ['#4c4870', '#7c7890', '#aca4a8', '#d4c8b8', '#ece0c8', '#fcf4e0', '#ffffff']], v + (v / 4 | 0) * 2);
    const c = Math.cos(A), n = Math.sin(A), lane = 150 + r() * 30, pathAt = k => { const x = mix(-80, 400, k); return [x, lane - (x - 160) * .16 + Math.sin(x * .017 + v) * 16]; };
    return {
      name: `${riders} near ${extra}, ${mood.n.toLowerCase()}`, flip: v % 2 === 1, ramps: [ramp(sand, 22), ramp(['#143050', '#1c5468', '#34847c', '#74b490', '#c4dca8', '#fffbe0'], 14), ramp(['#1c2c4c', '#2a4c58', '#44704c', '#789450', '#b0b45c', '#e4d47c'], 14)],
      init() {
        const s = { G: new Float32Array(N), S0: new Float32Array(N), M0: new Uint8Array(N), items: [], R: new Float32Array(N) };
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const a = x * c + y * n, b = -x * n + y * c, f = b / gap + noise(a * .011 + v, b * .004) * wob * 1.8 + Math.sin(a * .016 + v) * .3 + 9, k = fract(f), id = hash(Math.floor(f), v), cr = .66 + noise(a * .02, Math.floor(f) * 5) * .16, lee = k > cr;
          s.G[i] = (lee ? .3 + (k - cr) * .9 : .56 + (k / cr) ** 1.6 * .3) + (id - .5) * .08 + (hash(x, y) - .5) * .04; s.R[i] = lee ? 0 : Math.sin(b * .9 + noise(x * .05, y * .05) * 11) * .035;
          if (extra === 'an oasis') { const e = Math.hypot((x - ox) / 44, (y - oy) / 22) + (noise(x * .06, y * .08) - .5) * .4; if (e < 1) { s.M0[i] = 1; s.G[i] = .34 + e * .3; s.R[i] = 0; } else if (e < 1.5) { s.M0[i] = 2; s.G[i] = .52 + (hash(x, Math.floor(y / 4)) - .5) * .24 - (e - 1) * .1; s.R[i] = 0; } }
        }
        const add = p => { castSprite(s.S0, p, 1.6, .6); s.items.push(p); }, clear = (x, y) => Math.abs(y - pathAt((x + 80) / 480)[1]) > 22, stone = tones('#6c4860', '#c08c78', '#ffdca8');
        if (extra === 'an oasis') for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + r(), x = ox + Math.cos(a) * 56, y = oy + 4 + Math.sin(a) * 28; if (clear(x, y)) add(palm(x, y, 24 + r() * 16, i + v)); }
        for (let i = 0; i < (extra === 'an oasis' ? 5 : 40) && s.items.length < 14; i++) { const x = r() * W, y = 30 + r() * 215; if (!clear(x, y) || s.items.some(p => Math.hypot(p.x - x, p.y - y) < 34)) continue;
          if (extra === 'cacti' && r() < .75) { const h = 16 + r() * 14, q = tones('#1c4450', '#3c7858', '#a8bc68'); add(sprite(x, y, g => stand(g, x, y, [[0, 0, 0, h, 4, 4, q], [0, h * .4, -6, h * .4, 3, 3, q], [-6, h * .4, -6, h * .75, 3, 3, q], [0, h * .55, 6, h * .55, 3, 3, q], [6, h * .55, 6, h * .95, 3, 3, q]]))); }
          else if (extra === 'ruins' && r() < .8) { const h = 8 + r() * 26, wd = 3 + r() * 1.5; add(sprite(x, y, g => { for (let j = 0; j < h; j++) for (let k = -wd - (j < 3 || j > h - 3 ? 1.4 : 0); k <= wd + (j < 3 || j > h - 3 ? 1.4 : 0); k++) if (j < h - 2 || hash(k | 0, i) > .35) g.put(x + k, y - j, stone[mod(j, 7) === 0 ? 0 : k < -1 ? 2 : k < 2 ? 1 : 0]); })); if (r() < .5) add(rock(x + 14, y + 6, 4, i, stone)); }
          else add(rock(x, y, 4 + r() * (extra === 'rocks' ? 13 : 5), i + v, tones('#5c3858', '#a86c64', '#f0b888'))); }
        s.crew = crew(r, riders === 'Walkers' ? 4 : 3, .52, () => { const m = riders === 'Camel train' ? 3 + r() * 3 | 0 : 2 + r() * 2 | 0; return { l: Array.from({ length: m }, (_, i) => ({ o: Object.assign(folk(r), { balloon: 0, brim: r() < .6 ? tri('#e8c070') : 0, scarf: pick(CLOTH, r() * 10) }), kind: riders === 'Camel train' ? (i ? 'camel' : 'man') : riders === 'Walkers' ? 'man' : i % 2 ? 'dog' : 'camel', load: pick(CLOTH, r() * 10), f: r(), dog: pick(DOGS, r() * 5) })) }; });
        s.prints = s.crew.flatMap(a => Array.from({ length: 96 }, (_, i) => { const k = (i + .5) / 96, p = pathAt(a.d > 0 ? k : 1 - k); return [p[0], p[1] + (i % 2 ? 1.6 : -1.6), a.t0 + k * a.dur]; })); s.birds = birds(r, 3); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0);
        const acts = active(s.crew, t).flatMap(({ a, k, w }) => a.l.flatMap((e, i) => { const q = k - a.d * i * .068; if (q < 0 || q > 1) return []; const p = pathAt(q); return [[p[0], p[1] + (e.f - .5) * 3, e.kind === 'camel' ? [...camel(w * 38 + e.f, a.d, e.load), ...(e.f > .35 ? [[-1 * a.d, 18, -.6 * a.d, 25, 4, 3.6, e.o.top], [-.5 * a.d, 26, -.4 * a.d, 29, 3.2, 3.2, e.o.skin], [-.6 * a.d, 28.6, -.4 * a.d, 31, 4, 3, e.o.top], [-1 * a.d, 19, 1.6 * a.d, 13, 2, 1.6, e.o.legs]] : [])] : e.kind === 'dog' ? dog(w * 90 + e.f, a.d, e.dog) : person(w * 58 + e.f, { ...e.o, dir: a.d }), e.kind === 'man' ? e.o.k : 1.2]]; }));
        for (const [x, y, p, k] of acts) cast(S, x, y, p, k, 1.6, .6); s.birds.shade(S, t);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const w = noise((x + y * .3) * .05 - t * 96, y * .12, 24); V[i] = s.G[i] - S[i] * .34 + (M[i] === 1 ? Math.sin(y * .9 + w * 9 + t * TAU * 21) * .07 + (w > .8 ? .2 : 0) : M[i] ? (w - .5) * .14 : s.R[i] + smooth(.7, .95, w) * .09); }
        for (const [x, y, t0] of s.prints) { const a = mod(t - t0, 1); if (a > .46 || x < 1 || x > W - 4 || y < 1 || y > H - 3) continue; const f = 1 - smooth(.18, .46, a), i = Math.round(y) * W + Math.round(x); for (let j = 0; j < 2; j++) { V[i + j] -= .26 * f; V[i + j + W] += .09 * f; } }
        g.resolve(this.ramps); inOrder([...s.items.map(p => [p.y, () => show(g, p, extra === 'an oasis' ? Math.sin(t * TAU * 13 + p.x) * .6 : 0)]), ...acts.map(([x, y, p, k]) => [y, () => stand(g, x, y, p, k)])]);
        s.birds.draw(g, t); for (let i = 0; i < 46; i++) { const k = fract(t * (12 + i % 7) + hash(i, 5)), x = mix(-20, 340, k), y = hash(i, 6) * H + Math.sin(k * 9 + i) * 5; for (let j = 0; j < 7; j++) g.blend(x + j, y + j * .15, C('#fff0c8'), .1 + j * .03); }
        g.grade(mood); if (mood.dark) flies(g, t, 6, '#ffe0a0');
      }
    };
  };

  // ---------- open sea ----------
  families.sea = v => {
    const r = rng(19000 + v * 97), mood = MOOD[pick(['noon', 'gold', 'dawn', 'dusk', 'storm', 'ember', 'moon', 'grey'], moodFor(v, 8, 4, 3))], life = pick(['whales', 'sailing boats', 'manta rays', 'dolphins'], v + (v / 4 | 0)), land = pick(['islands', 'a lighthouse', 'open water', 'a reef'], v), sx = r() * 90, sy = r() * 90, lvl = land === 'open water' ? .4 : land === 'a reef' ? .13 : 0, light = land === 'a lighthouse';
    const wat = pick([['#0c3468', '#125c8c', '#1c88a4', '#40b4b4', '#84dcc4', '#d0f4dc', '#ffffff'], ['#141e4c', '#1e3a74', '#2c6494', '#4c94a8', '#88c4b8', '#d4ecd0', '#ffffff'], ['#0c3c4c', '#125c64', '#1f8478', '#4cac8c', '#94d0a4', '#dcf0c8', '#ffffff'], ['#28245c', '#403c84', '#5c60a4', '#8490b8', '#b4bccc', '#e8e4e0', '#ffffff']], v / 2 | 0);
    return {
      name: `${mood.n} sea, ${life}${land === 'open water' ? '' : ` and ${land}`}`, flip: v % 2 === 1, ramps: [ramp(wat, 20), ramp(['#51406e', '#8c6480', '#c89488', '#ecc49c', '#fce4b8', '#fff8dc'], 14), ramp(['#1c2c4c', '#2a4c58', '#3c7050', '#6c9450', '#a8b45c', '#e4d47c'], 14)],
      init() {
        const s = { D: new Float32Array(N), F: new Float32Array(N), M0: new Uint8Array(N), S0: new Float32Array(N), items: [] }, isl = land === 'open water' ? [] : [[40 + r() * 60, 40 + r() * 50, 50 + r() * 22], [230 + r() * 70, 170 + r() * 50, 56 + r() * 26], ...(r() < .6 ? [[250 + r() * 50, 30 + r() * 30, 26 + r() * 16]] : [])]; s.isl = isl;
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { let h = -1; for (const [a, b, q] of isl) h = Math.max(h, 1 - Math.hypot(x - a, (y - b) * 1.25) / q); h += (fbm(x * .022 + sx, y * .028 + sy) - .5) * 1.1 - lvl; s.D[i] = h; s.F[i] = fbm(x * .06 + sx, y * .09); s.M0[i] = h > .34 ? 2 : h > .16 ? 1 : 0; }
        const at = (x, y) => s.D[clamp(y | 0, 0, H - 1) * W + clamp(x | 0, 0, W - 1)], add = p => { castSprite(s.S0, p, 1.2, .7); s.items.push(p); };
        for (let i = 0; i < 400 && s.items.length < 22; i++) { const x = r() * W, y = r() * H; if (at(x, y) > .3 && !s.items.some(p => Math.hypot(p.x - x, (p.y - y) * 1.5) < 17)) add(r() < .75 ? palm(x, y, 18 + r() * 14, i) : rock(x, y, 4 + r() * 4, i)); }
        if (light) { let best = [240, 190]; for (let i = 0, m = -9; i < 300; i++) { const x = 60 + r() * 200, y = 90 + r() * 130; if (at(x, y) > m) { m = at(x, y); best = [x, y]; } } s.tower = best; const [x, y] = best; add(sprite(x, y, g => { for (let h = 0; h < 52; h++) { const w = 8.5 - h * .075, red = Math.floor(h / 10) % 2; for (let k = -w; k <= w; k++) { const c = red ? tones('#8c3448', '#d8504c', '#ff9474') : tones('#a49cb4', '#f0e8e0', '#ffffff'); g.put(x + k, y - h + Math.sqrt(1 - (k / (w + .1)) ** 2) * 3, c[k < -w * .3 ? 2 : k < w * .45 ? 1 : 0]); } } for (let k = -7; k <= 7; k++) { g.put(x + k, y - 51, C('#2c2848')); g.put(x + k, y - 52, C('#54486c')); } for (let h = 53; h < 60; h++) for (let k = -4; k <= 4; k++) g.put(x + k, y - h, C(Math.abs(k) === 4 ? '#3c3454' : '#ffe8a0')); for (let h = 0; h < 5; h++) for (let k = -5 + h; k <= 5 - h; k++) g.put(x + k, y - 60 - h, C(k < 0 ? '#e86454' : '#983c4c')); })); }
        s.boats = Array.from({ length: life === 'sailing boats' ? 7 : 3 }, (_, i) => { const d = r() < .5 ? 1 : -1; return { t0: i / (life === 'sailing boats' ? 7 : 3) + r() * .06, d, y: 26 + r() * 190, sl: r() * 70 - 35, dur: .5 + r() * .1, c: hue6(pick(['#c84848', '#f0e4cc', '#4a62a8', '#3f8f8a', '#8c5c48'], i + v)), sail: r() < .55 ? tones('#b0a8c4', '#f8f0e4', '#ffffff') : pick(CLOTH, r() * 10) }; });
        s.pod = Array.from({ length: { whales: 2, 'manta rays': 5, dolphins: 6, 'sailing boats': 0 }[life] }, (_, i) => ({ t0: life === 'dolphins' ? (i % 3) * .012 + (i / 3 | 0) * .5 : i / { whales: 2, 'manta rays': 5 }[life] + r() * .06, d: life === 'dolphins' ? 1 : r() < .5 ? 1 : -1, y: life === 'dolphins' ? 70 + (i / 3 | 0) * 80 + (i % 3) * 17 : 40 + r() * 150, sl: r() * 60 - 30, f: r(), k: .8 + r() * .4 })); s.birds = birds(r, 4); return s;
      },
      draw(g, t, s) {
        const { V, M, S } = g; S.set(s.S0); M.set(s.M0);
        // a boat keeps to one side of each island and bends its lane around the shore
        const around = (x, lane) => { let y = lane(x); for (const [a, b, q] of s.isl) { const side = lane(a) < b ? -1 : 1, e = (x - a) / (q * 1.45); if (Math.abs(e) >= 1) continue; const need = Math.sqrt(1 - e * e) * (q * .88 + 14) - 10, d = side * (y - b); y = b + side * (d + need + Math.sqrt((d - need) ** 2 + 60)) / 2; } return y; };
        const boatAt = (b, q) => { const k = mod(q - b.t0, 1) / b.dur; if (k > 1) return null; const x = mix(-60, 380, b.d > 0 ? k : 1 - k); return [x, around(x, X => b.y + b.sl * (X / W - .5) + Math.sin(X * .015 + b.t0 * 9) * 6)]; };
        const fleet = s.boats.flatMap(b => { const p = boatAt(b, t); return p ? [{ b, p }] : []; });
        for (const { p, b } of fleet) for (let j = 0; j < 24; j++) for (let i = -9; i <= 9; i++) if (Math.abs(i) < j * .4) mark(S, p[0] + 26 - j * .4 + i, p[1] + 14 - j * .4 + 4, .9);
        s.birds.shade(S, t);
        for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
          const m = M[i], h = s.D[i], cl = smooth(.56, .74, clouds(x - 40, y - 34, t, v * 3)) * .13;
          if (m) { V[i] = (m === 1 ? .66 + (hash(x, y) - .5) * .1 + (h - .16) * .7 : .5 + (s.F[i] - .5) * .5 + (hash(x, y) - .5) * .12) - S[i] * .32 - cl; continue; }
          const F = s.F[i], sw = noise(x * .05 + t * 40, y * .13 + F * 2, 20), w2 = Math.sin(y * .5 + x * .16 + sw * 8 - t * TAU * 25), dep = clamp((.16 - h) / .75), pulse = Math.sin(h * 34 + F * 7 + t * TAU * 14);
          let q = .74 - Math.sqrt(dep) * .56 + (sw - .5) * .12 + w2 * .022; if (land === 'a reef' && dep < .6 && F > .52) q -= .15 * (1 - dep); if (h > .125 + F * .03) q = .97; else if (h > .02 && pulse > .84) q += .26; if (sw > .8 && w2 > .55) q += .2 + (mood === MOOD.storm ? .2 : 0); V[i] = q - S[i] * .12 - cl;
        }
        for (const { b } of fleet) { let i = 0; for (let j = 4; j < 60; j++) { const p = boatAt(b, t - j * .0011); if (!p) break; for (const d of [-1, 1]) { const X = Math.round(p[0]), Y = Math.round(p[1] + d * (1 + j * .24)), o = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && !M[o]) { V[o] += .36 * (1 - j / 60); if (j < 26 && hash(j, d + 2) > .3) V[clamp(o - d * W, 0, N - 1)] += .2 * (1 - j / 26); } } i++; } }
        g.resolve(this.ramps);
        for (const a of s.pod) {
          const dur = life === 'dolphins' ? .3 : .42, k = mod(t - a.t0, 1) / dur; if (k > 1) continue; const f = q => { const x = mix(-90, 410, a.d > 0 ? q : 1 - q); return [x, around(x, X => a.y + a.sl * (X / W - .5) + Math.sin(X * .02 + a.f * 6) * 8)]; }, p = f(k), z = f(k + .01), an = Math.atan2(z[1] - p[1], z[0] - p[0]), F = frame(p[0], p[1], an, .85), ink = C(pick(['#0c2448', '#101c44', '#0c3040', '#1c1c48'], v / 2 | 0));
          const dot = (u, w, c, al) => { const q = F(u, w), X = Math.round(q[0]), Y = Math.round(q[1]); if (X >= 0 && Y >= 0 && X < W && Y < H && !s.M0[Y * W + X]) g.blend(X, Y, c, al); };
          if (life === 'whales') { const K = 1.25 * a.k, up = smooth(.3, .9, Math.sin(k * TAU * 3)); const seen = new Set(), P = (u, w, c, al) => { const q = F(u, w), key = Math.round(q[0]) * 999 + Math.round(q[1]); if (!seen.has(key)) { seen.add(key); dot(u, w, c, al); } }; for (let u = -40; u <= 30; u += .6) { const wag = Math.sin(t * TAU * 24 + u * .06) * Math.max(0, -u - 8) * .1, wd = u > -34 ? 9.5 * Math.sqrt(Math.max(0, 1 - ((u - 6) / 25) ** 2)) + (u < 0 ? 5 * (1 + u / 40) * .5 : 0) : 2 + (-34 - u) * 1.9; for (let w = -wd; w <= wd; w += .6) P(u * K, (w + wag) * K, ink, .5 + up * .28); } for (const d of [-1, 1]) for (let j = 0; j < 14; j++) for (let w = 0; w < 5; w += .6) P((10 - j * .9 - w) * K, d * (7 + j) * K, ink, .45 + up * .2); if (up > .3) for (let u = -14; u < 26; u += 1.3) dot(u * K, Math.sin(u) * 1.2 - 3, C('#8cb4c4'), up * .5); const bl = fract(k * 6); if (up > .1 && bl < .5) { const q = F(20 * K, 0); for (let j = 0; j < 40; j++) { const e = hash(j, 7), h = 34 * bl * 2 * e; g.blend(q[0] + (hash(j, 8) - .5) * h * .8, q[1] - h * (1.4 - bl), C('#ffffff'), .9 * (1 - bl * 2)); } } }
          else if (life === 'manta rays') { const fl = Math.sin(t * TAU * 34 + a.f * 6), K = 1.1 * a.k; const seen = new Set(); for (let w = -20; w <= 20; w += .6) { const e = Math.abs(w) / 20, bend = fl * e * e * 5; for (let u = -11 * (1 - e) - e * 4; u <= 9 * (1 - e) ** .8; u += .6) { const q = F((u - e * 5 + bend) * K, w * K), key = Math.round(q[0]) * 999 + Math.round(q[1]); if (seen.has(key)) continue; seen.add(key); dot((u - e * 5 + bend) * K, w * K, e > .9 || (u > 2 && Math.abs(Math.abs(w) - 4) < 1.5) ? C('#a8c4cc') : ink, .72); } } for (let u = -34; u < -10; u++) dot(u * K, Math.sin(u * .2 + t * TAU * 34) * 1.5, ink, .7); }
          else { const j = fract(k * 7 + a.f * .3), hop = j < .55 ? Math.sin(j / .55 * Math.PI) : 0, d = a.d, X = p[0], Y = p[1]; if (hop > .02 && !(s.M0[clamp(Y | 0, 0, H - 1) * W + clamp(X | 0, 0, W - 1)])) { const tl = Math.cos(j / .55 * Math.PI) * 5, c = tones('#3c4870', '#6c88a8', '#d0e0e4'), h = hop * 17; g.glow(X, Y + 3, 9, ink, .5); stand(g, X, Y - h, [[-9 * d, 2 - tl, 0, 4, 2, 5, c], [0, 4, 8 * d, 3 + tl, 5, 3, c], [8 * d, 3 + tl, 12 * d, 1 + tl, 2, 1.4, c], [0, 6, -3 * d, 10, 3, 1, c], [-9 * d, 2 - tl, -13 * d, 4 - tl, 1.4, 3, c]]); if (hop < .5) for (let i = 0; i < 12; i++) g.put(X + (hash(i, 3) - .5) * 18 + (j < .3 ? -6 : 6) * d, Y + 2 - hash(i, 4) * 7 * hop * 2, C('#ffffff')); } else { dot(0, 0, ink, .5); for (let u = -8; u < 8; u += .7) for (let w = -2; w <= 2; w += .8) dot(u, w, ink, .22); } }
        }
        const boat = ({ b, p: [x, y] }) => { const p2 = boatAt(b, t + .002) ?? [x + b.d, y], an = Math.atan2(p2[1] - y, p2[0] - x), F = frame(x, y, an, .8), sw = Math.sin(t * TAU * 27 + b.t0 * 40) * 1.4; hull(g, F, 19, 6, 6, b.c); const m = F(2, 0), mx = m[0], my = m[1] - 5; stroke(mx, my, mx + sw, my - 38, 1, 1, (a, c) => g.put(a, c, C('#5c3c4c'))); for (let h = 3; h < 37; h++) { const q = 1 - h / 37, bl = Math.sin(h / 37 * Math.PI) * 3; for (let i = 0; i < 17 * q + bl; i++) g.put(mx + sw * h / 38 - b.d * (i + 1), my - h + i * .16, b.sail[i < 2 ? 2 : h % 9 === 0 ? 0 : i > 13 * q ? 2 : 1]); for (let i = 0; i < 11 * q + bl * .5; i++) g.put(mx + sw * h / 38 + b.d * (i + 1), my - h * .86 + i * .3, tones('#a098bc', '#e4dce0', '#ffffff')[i < 3 ? 0 : 1]); } };
        inOrder([...s.items.map(p => [p.y, () => show(g, p, Math.sin(t * TAU * 13 + p.x) * .5)]), ...fleet.map(f => [f.p[1], () => boat(f)])]);
        s.birds.draw(g, t); const white = C(mood === MOOD.storm ? '#c0ccd4' : '#ffffff');
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = smooth(.6, .8, clouds(x, y, t, v * 3)) * 1.1 * 8 + BAYER[(y & 7) * 8 + (x & 7)] - .5 | 0; if (a > 0) g.blend(x, y, white, a / 8 * .72); }
        g.grade(mood);
        if (light) { const [x, y] = s.tower, a = t * TAU * 6, dk = mood.dark || mood === MOOD.storm ? 1 : .4; g.glow(x, y - 56, 16, C('#ffe8a0'), .9); for (const o of [0, Math.PI]) for (let j = 8; j < 230; j += 1) { const w = 2 + j * .13; for (let k = -w; k <= w; k += 1) g.blend(x + Math.cos(a + o) * j - Math.sin(a + o) * k, y - 56 + (Math.sin(a + o) * j + Math.cos(a + o) * k) * .7, C('#fff0b8'), .3 * dk * (1 - j / 230) * (1 - Math.abs(k) / (w + 1))); } }
        if (mood === MOOD.storm) for (let i = 0; i < 170; i++) { const k = fract(t * (44 + i % 17) + hash(i, 4)), x = hash(i, 5) * 380, y = hash(i, 6) * 60 - 40 + k * 280; for (let j = 0; j < 8; j++) g.blend(x - j * .25, y + j, C('#d0dce8'), .45); }
      }
    };
  };

  // ---------- catalogue and player ----------
  const NICK = { tide: 'shore-1', lanterns: 'lake-1', rain: 'street-1', kite: 'meadow-1' }, COUNT = 20;
  const list = Object.keys(families).flatMap(f => Array.from({ length: COUNT }, (_, i) => ({ id: `${f}-${i + 1}`, family: f, name: families[f](i).name })));
  list[0].name = 'Low tide'; list.find(s => s.id === 'lake-1').name = 'Lantern night'; list.find(s => s.id === 'street-1').name = 'After you'; list.find(s => s.id === 'meadow-1').name = 'First kite';

  // renderer(id) draws any moment of a scene into a plain Uint32Array of W x H pixels
  const renderer = id => {
    const [f, n] = (NICK[id] ?? id).split('-'), sc = families[f](n - 1), g = new Surface(), state = sc.init(), out = new Uint32Array(N);
    return t => { sc.draw(g, mod(t, 1), state); if (!sc.flip) { out.set(g.px); return out; } for (let y = 0; y < H; y++) for (let x = 0, a = y * W, b = a + W - 1; x < W; x++) out[a + x] = g.px[b - x]; return out; };
  };
  const mount = (canvas, id, { fps = 15, autoplay = true, start = .1, onframe } = {}) => {
    const draw = renderer(id), ctx = canvas.getContext('2d'); canvas.width = W; canvas.height = H; canvas.style.imageRendering = 'pixelated';
    const img = ctx.createImageData(W, H), out = new Uint32Array(img.data.buffer); let t = start, playing = autoplay, seen = true, last = 0, alive = true;
    const render = v => { t = mod(v, 1); out.set(draw(t)); ctx.putImageData(img, 0, 0); onframe?.(t); };
    const tick = now => { if (!alive) return; requestAnimationFrame(tick); if (!playing || !seen) { last = now; return; } const dt = now - last; if (dt < 1000 / fps - 2) return; last = now; render(t + Math.min(dt, 200) / 1000 / SECS); };
    const io = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; }); io.observe(canvas); render(t); requestAnimationFrame(tick);
    return { render, stop() { alive = false; io.disconnect(); }, get playing() { return playing; }, set playing(v) { playing = v; }, secs: SECS };
  };
  const SECS = 60;
  globalThis.PixelScenes = { mount, renderer, list, W, H, SECS };
})();
