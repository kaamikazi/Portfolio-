/* The six pocket grounds. Each one says how it is lit, what grows on it, and what touch does. */
const GROUNDS = (() => {
  const { TAU, clamp, mix, smooth, rgb, norm, cross, dot } = Ground;
  const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // n points inside a circle, kept apart
  const scatter = (r, n, gap, R = .8, r0 = 0) => { const o = []; for (let k = 0; k < 4000 && o.length < n; k++) { const a = r() * TAU, d = Math.sqrt(mix(r0 * r0, R * R, r())), x = Math.cos(a) * d, z = Math.sin(a) * d; if (o.every(q => Math.hypot(q.x - x, q.z - z) > gap)) o.push({ x, z, k: r(), a: r() * TAU }); } return o; };
  const basis = d => { const x = norm(cross(d, Math.abs(d[2]) > .9 ? [1, 0, 0] : [0, 0, 1])); return [x, cross(x, d)]; };
  const along = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
  // a ring of petals round direction d; e is how far they fold up
  const bloom = (P, p, d, n, e, size, col, ex, turn = 0, shape = 'petal') => { const [X, Z] = basis(d); for (let i = 0; i < n; i++) { const a = turn + i / n * TAU, r = [0, 1, 2].map(k => X[k] * Math.sin(a) + Z[k] * Math.cos(a)), c = Math.cos(e), s = Math.sin(e); P.add(shape, p, r.map((v, k) => d[k] * c - v * s), r.map((v, k) => v * c + d[k] * s), size, col, ex); } };
  const lean = (P, x, z, k) => { const f = P.at(x, z); return norm([f[0] * k, 1, f[1] * k]); };
  const wander = (o, t, dt, sp) => { o.vx += (Math.sin(t * .7 + o.s) * .3 - o.x * .35) * dt * sp; o.vz += (Math.cos(t * .53 + o.s * 1.7) * .3 - o.z * .35) * dt * sp; };

  const firefly = {
    id: 'firefly', name: 'Firefly hour', hint: 'Hold to gather the fireflies. Let go and they scatter.',
    look: { sun: [-.5, .75, -.45], sunC: rgb('#8fb4ff'), sky: rgb('#4a63b8'), k: [1.5, .92, 0, .4], c: ['#08282c', '#1b6350', '#6fc08a', '#2f5f94'].map(rgb), bg: ['#0a1030', '#1c2660', '#3a3f86'].map(rgb), soil: ['#1a1424', '#3b2c3c'].map(rgb) },
    blade: { h: .3, w: .0088, wind: .4, lean: .95, kind: 0, dir: 1.2, pace: .8, seed: 1, gloss: [.35, 40] }, autoHold: t => t % 16 > 10,
    init() { const r = rng(4); return { caps: [[-.4, -.26, .2], [-.14, -.4, .13], [-.62, .02, .11], [.5, .26, .16], [.3, .46, .1], [.66, .02, .09]].map(([x, z, s]) => ({ x, z, s, y: 1, v: 0, g: .4 })), flies: Array.from({ length: 46 }, () => ({ x: (r() - .5) * 1.4, y: .2 + r() * .5, z: (r() - .5) * 1.4, vx: 0, vy: 0, vz: 0, s: r() * 60, r: .55 + r() * .6 })), pull: 0 }; },
    step(P, S, dt) {
      const p = P.ptr, was = S.pull; S.pull = p.down ? Math.min(1, S.pull + dt * 1.4) : 0; const burst = was > .5 && !p.down;
      for (const m of S.caps) { const f = P.at(m.x, m.z), near = P.speed > .3 && Math.hypot(p.x - m.x, p.z - m.z) < m.s * 1.1; if (near) { m.v -= dt * 9; m.g = Math.min(1.6, m.g + dt * 5); } m.v += ((1 - m.y) * 90 - m.v * 5) * dt; m.y = clamp(m.y + m.v * dt, .55, 1.35); m.g += (.35 + Math.min(.6, f[3] * .5) - m.g) * dt * .9; }
      for (const o of S.flies) {
        wander(o, P.t, dt, 1.5); o.vy += ((.3 + .16 * Math.sin(P.t * .8 + o.s * 3)) - o.y) * dt * 1.2;
        if (S.pull) { const a = P.t * 1.6 * (o.s % 2 > 1 ? 1 : -1) + o.s, R = .1 + .13 * (o.s % 1), dx = p.x + Math.cos(a) * R - o.x, dz = p.z + Math.sin(a) * R - o.z, dy = .3 + .14 * Math.sin(a * 1.3 + o.s) - o.y; o.vx += dx * 14 * S.pull * dt; o.vz += dz * 14 * S.pull * dt; o.vy += dy * 12 * dt; }
        if (burst) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz) + .08; if (d < .6) { o.vx += dx / d * 2.2; o.vz += dz / d * 2.2; o.vy += .8; } }
        const k = Math.exp(-2.2 * dt); o.vx *= k; o.vy *= k; o.vz *= k; o.x += o.vx * dt; o.y = Math.max(.1, o.y + o.vy * dt); o.z += o.vz * dt;
      }
    },
    props(P, S) {
      const warm = rgb('#ffd34a'), teal = rgb('#38e8c0');
      for (const m of S.caps) {
        const up = lean(P, m.x, m.z, .3), h = (.13 + m.s * 1.25) * m.y, w = m.s * (1 + (1 - m.y) * .5), top = along([m.x, 0, m.z], up, h * .93); P.add('stem', [m.x, 0, m.z], up, 0, [m.s * 1.3, h, m.s * 1.3], rgb('#e9dcc8'), [6, .5, .1, m.s * 9]); P.add('cap', top, up, m.s * 30, w, rgb(m.s > .12 ? '#e0452f' : '#d9742c'), [1, .35, .6, m.s * 40]);
        P.shade(m.x + .04, m.z + .05, m.s * 1.5, .85); P.press(m.x, m.z + m.s * .5, m.s * 1.5, .55); P.lamp(m.x, m.z, m.s * 3.2, teal, m.g * .5); P.sprite(0, top[0], h * .75, top[2], m.s * 2.3, teal, m.g * .16);
      }
      for (const o of S.flies) { const b = .25 + .75 * smooth(-.2, .7, Math.sin(P.t * (1.1 + o.r) + o.s * 5)) + S.pull * .4; P.sprite(0, o.x, o.y, o.z, .042 * o.r * (1 + b * .5), warm, Math.min(1, b)); P.sprite(0, o.x, o.y, o.z, .15 * o.r, warm, b * .16); P.lamp(o.x, o.z, .22, warm, b * .085 * smooth(.9, .1, o.y)); }
    }
  };

  const clocks = {
    id: 'clocks', name: 'Dandelion clocks', hint: 'Sweep quickly to blow the seeds away.',
    look: { sun: [.55, .8, -.35], sunC: rgb('#ffe2a8'), sky: rgb('#9cc4e8'), k: [2.1, .88, 0, .42], c: ['#0f3218', '#2f7a2c', '#97b93a', '#7a9a3a'].map(rgb), bg: ['#1d5c7a', '#3f95ac', '#a9d8cf'].map(rgb), soil: ['#3a2417', '#7a5233'].map(rgb) },
    blade: { h: .27, w: .0088, wind: .5, lean: 1., kind: 0, dir: .4, seed: 5, gloss: [.22, 40] },
    init() {
      const r = rng(11), heads = scatter(r, 13, .27, .78).map(h => ({ ...h, len: .42 + h.k * .24, R: .085 + h.k * .025, grow: 1, wait: 0, on: new Uint8Array(64).fill(1), lx: (r() - .5) * .3, lz: (r() - .5) * .3 })), dirs = []; for (let i = 0; i < 64; i++) { const y = 1 - (i + .5) / 64 * 1.85, q = Math.sqrt(1 - y * y), a = i * 2.39996; dirs.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
      return { heads, dirs, fly: [], suns: scatter(r, 9, .3, .85).map(h => ({ ...h, s: .055 + h.k * .02 })), r };
    },
    step(P, S, dt) {
      const p = P.ptr;
      for (const h of S.heads) {
        const f = P.at(h.x, h.z), d = Math.hypot(p.x - h.x, p.z - h.z), g = (P.speed > .55 && d < .24 ? P.speed * (1 - d / .3) * (p.auto ? .5 : 1) : 0) + Math.max(0, f[3] - 2.4) * .3; let left = 0; h.tip ??= [h.x, h.len, h.z];
        for (let i = 0; i < 64; i++) if (h.on[i]) { if (h.grow > .95 && S.r() < g * dt * 5) { h.on[i] = 0; const o = S.dirs[i]; if (S.fly.length < 900) S.fly.push({ x: h.tip[0] + o[0] * h.R, y: h.tip[1] + o[1] * h.R, z: h.tip[2] + o[2] * h.R, vx: p.vx * .28 + (S.r() - .5) * .5 + .12, vy: .25 + S.r() * .5, vz: p.vz * .28 + (S.r() - .5) * .5, s: S.r() * 60, a: 1, R: h.R }); } else left++; }
        if (left < 9) { h.wait += dt; if (h.wait > 6) { h.on.fill(1); h.grow = 0; h.wait = 0; } } else h.grow = Math.min(1, h.grow + dt * .3);
      }
      for (const o of S.fly) { const d = Math.hypot(p.x - o.x, p.z - o.z), k = Math.exp(-1.5 * dt); if (P.speed > .3 && d < .3) { o.vx += p.vx * dt * 2.4; o.vz += p.vz * dt * 2.4; o.vy += dt * 1.2; } o.vx += (.16 + Math.sin(P.t * 1.3 + o.s) * .3) * dt; o.vz += Math.cos(P.t * 1.1 + o.s * 2) * .3 * dt; o.vy += (-.06 + Math.sin(P.t * 1.7 + o.s) * .16 - o.vy * .4) * dt; o.vx *= k; o.vz *= k; o.x += o.vx * dt; o.y = Math.max(.12, o.y + o.vy * dt); o.z += o.vz * dt; if (o.y < .14 || Math.hypot(o.x, o.z) > 1.15 || o.y > 1.2) o.a -= dt * .5; } S.fly = S.fly.filter(o => o.a > 0);
    },
    props(P, S) {
      const { x: X, y: Y } = P.cam, white = rgb('#ffffff'), seed = (x, y, z, o, s, a) => { const sx = dot(o, X), sy = dot(o, Y), l = Math.hypot(sx, sy); P.sprite(1, x, y, z, s, white, a, Math.atan2(-sx, sy), .45 + .55 * l); };
      for (const f of S.suns) { const t = P.stalk(f.x, f.z, .2 + f.k * .06, .006, rgb('#5d8f3a')); bloom(P, t.p, t.dir, 13, .25, f.s, rgb('#ffc012'), [3, .5, .1, f.k], 0); bloom(P, along(t.p, t.dir, .006), t.dir, 11, .75, f.s * .7, rgb('#ff9d0a'), [3, .5, .1, f.k], .2); P.shade(f.x, f.z, .09, .5); }
      for (const h of S.heads) { const t = P.stalk(h.x, h.z, h.len, .0068, rgb('#8a9a4c'), [h.lx, h.lz], [6, .5, .2, h.k]); h.tip = along(t.p, t.dir, .008); P.add('ball', h.tip, t.dir, 0, .017, rgb('#7a5a34'), [4, .1, .1, h.k]); bloom(P, t.p, t.dir, 7, -.7, .035, rgb('#5d8f3a'), [3, .3, .1, 0]); const R = h.R * smooth(0, 1, h.grow); if (R > .01) { S.dirs.forEach((o, i) => { if (h.on[i]) seed(h.tip[0] + o[0] * R * .62, h.tip[1] + o[1] * R * .62, h.tip[2] + o[2] * R * .62, o, R * .56, .72); }); } P.shade(h.x + .08, h.z - .03, .12, .35); }
      for (const o of S.fly) { const w = Math.sin(P.t * 2 + o.s) * .3; seed(o.x, o.y, o.z, norm([w - o.vx * .3, 1, -o.vz * .3]), o.R * .6, Math.min(1, o.a) * .95); }
    }
  };

  const reef = {
    id: 'reef', name: 'Anemone', hint: 'Lead the clownfish. Hold to blow bubbles.',
    look: { sun: [.2, .95, -.25], sunC: rgb('#d8fff4'), sky: rgb('#5fb4e6'), k: [1.35, .85, .8, .45], c: ['#2a0a44', '#8a1f78', '#ff7a6a', '#c02f7a'].map(rgb), bg: ['#04324a', '#0b6f86', '#3fc0b4'].map(rgb), soil: ['#4a3a52', '#a58a8c'].map(rgb) },
    blade: { h: .35, w: .0165, wind: .6, lean: .75, kind: 2, dir: 2.2, pace: .75, seed: 8, gloss: [.3, 26], n: .1 }, spring: { k: 9, c: 1.9, spread: 5, rise: .6 }, brush: .26, autoHold: t => t % 9 > 7,
    init() { const r = rng(7); return { fish: [[1, 0], [.72, 1], [.6, 2], [.5, 3], [.42, 4]].map(([s, i]) => ({ s: s * .165, i, x: (r() - .5) * .8, z: (r() - .5) * .8, y: .4 + i * .02, vx: .1, vz: 0, h: [0, 0, 1], w: r() * 9, p: r() * 6 })), bub: [], r, acc: 0 }; },
    step(P, S, dt) {
      const p = P.ptr, L = S.fish[0];
      for (const f of S.fish) {
        const a = P.t * .6 + f.i * 1.26, R = f.i ? .24 + f.i * .035 : .05, tx = (f.i ? mix(p.x, L.x, .45) : p.x) + Math.cos(a) * R, tz = (f.i ? mix(p.z, L.z, .45) : p.z) + Math.sin(a) * R, l = Math.hypot(tx, tz), c = l > .85 ? .85 / l : 1; let ax = tx * c - f.x, az = tz * c - f.z; const d = Math.hypot(ax, az) + 1e-3, want = Math.min(1.1, d * 2.2); ax = ax / d * want - f.vx; az = az / d * want - f.vz; f.vx += ax * dt * 3.2; f.vz += az * dt * 3.2;
        for (const o of S.fish) if (o !== f) { const dx = f.x - o.x, dz = f.z - o.z, q = Math.hypot(dx, dz) + .01, m = (f.s + o.s) * 1.05; if (q < m) { f.vx += dx / q * (m - q) * 14 * dt; f.vz += dz / q * (m - q) * 14 * dt; } }
        f.x += f.vx * dt; f.z += f.vz * dt; const sp = Math.hypot(f.vx, f.vz); f.w += dt * (4 + sp * 16); f.y = .4 + f.i * .024 + Math.sin(P.t * .9 + f.p) * .035; const k = Math.min(1, dt * 5), g = norm([f.h[0] + f.vx / (sp + .1) * k, 0, f.h[2] + f.vz / (sp + .1) * k]); f.h = g; P.push(f.x, f.z, f.vx * dt * 5, f.vz * dt * 5, f.s * 1.5);
      }
      S.acc += dt * (p.down ? 26 : 1.2); while (S.acc > 1) { S.acc--; const at = p.down ? p : { x: (S.r() - .5) * 1.4, z: (S.r() - .5) * 1.4 }; if (S.bub.length < 260) S.bub.push({ x: at.x + (S.r() - .5) * .12, y: .14, z: at.z + (S.r() - .5) * .12, s: .009 + S.r() ** 3 * .035, p: S.r() * 9 }); }
      for (const b of S.bub) { b.y += dt * (.28 + b.s * 7); b.x += Math.sin(P.t * 3 + b.p) * dt * .06; b.z += Math.cos(P.t * 2.6 + b.p) * dt * .06; } S.bub = S.bub.filter(b => b.y < 1.25);
    },
    props(P, S) {
      for (const f of S.fish) {
        const s = f.s, or = rgb(f.i % 2 ? '#ff8a1c' : '#ff6a12'), h = f.h, side = [h[2], 0, -h[0]], wag = Math.sin(f.w) * .32, up = norm([side[0] * wag * .25, 1, side[2] * wag * .25]), pos = [f.x, f.y, f.z], ex = [0, .5, .3, 0]; P.add('ball', pos, up, h, [s * .36, s * .56, s], or, [2, .15, .55, 0]);
        const back = norm([h[0] + side[0] * wag, 0, h[2] + side[2] * wag]); P.add('fin', along(pos, h, -s * .88), up, back, s * .85, or, ex); P.add('fin', along(along(pos, up, s * .42), h, s * .1), norm([h[0] * .9, .5, h[2] * .9]), [-h[0], .4, -h[2]], [s * .7, s * .45, s * .8], or, ex);
        for (const q of [-1, 1]) { const fl = Math.sin(f.w * .8 + q) * .35; P.add('fin', along(along(pos, side, q * s * .3), h, s * .25), up, norm([h[0] - side[0] * q * (.8 + fl), .1, h[2] - side[2] * q * (.8 + fl)]), s * .5, or, ex); } P.shade(f.x, f.z + .05, s * 1.3, .6);
      }
      for (const b of S.bub) P.sprite(2, b.x, b.y, b.z, b.s * smooth(1.25, 1.1, b.y), rgb('#e8fffa'), .85);
    }
  };

  const STONES = [[-.36, -.22, .25, .17], [.44, .3, .17, .12], [.16, -.56, .11, .08]];
  const garden = {
    id: 'garden', name: 'Raked sand', hint: 'Drag to rake. Hold still to draw rings.', sand: 1,
    look: { sun: [-.72, .42, -.4], sunC: rgb('#ffdcb0'), sky: rgb('#b7b4d8'), k: [2.1, .3, 0, .5], c: ['#16381c', '#3f7a2c', '#9cc04a', '#6f9a38'].map(rgb), sandC: ['#c9a98c', '#f2dcc0'].map(rgb), bg: ['#8a4a3a', '#c97a55', '#f2b98a'].map(rgb), soil: ['#5a4034', '#b08a6c'].map(rgb) },
    blade: { h: .075, w: .0075, wind: .1, lean: .25, kind: 4, dir: 0, seed: 2, gloss: [.2, 26], n: 1.3, spots: new Float32Array(STONES.flatMap(([x, z, r]) => [x, z, r * 1.12, .045]).concat([-.62, .5, .07, .05])) }, brush: .16,
    init(P) {
      const r = rng(9), n = 512; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i / n - .5) * 2.2, z = (j / n - .5) * 2.2; let d = 9, m = 0; for (const s of STONES) { const q = Math.hypot(x - s[0], z - s[1]) - s[2]; if (q < d) { d = q; m = s[2]; } } const ring = smooth(m * .95 + .04, m * .8 + .03, d); P.z[j * n + i] = .0052 * (d < 9 && ring > .5 ? Math.cos(d / .042 * TAU) : Math.cos((z + Math.sin(x * 2.2) * .07) / .042 * TAU)); } P.zDirty = true;
      return { r, leaves: scatter(r, 9, .22, .85).map(o => ({ ...o, y: 0, vx: 0, vz: 0, vy: 0, va: 0, s: .062 + o.k * .03, c: ['#d6351f', '#e8622a', '#b3202a', '#f0a02c'][o.k * 4 | 0], tilt: .15 })), next: 4, still: 0 };
    },
    // the rake: five teeth across, turned to follow the stroke
    touch(P, S, dt, p, sp) {
      const n = 512, hit = (x, z) => STONES.some(s => Math.hypot(x - s[0], z - s[1]) < s[2] * 1.1), to = v => (v / 2.2 + .5) * n; S.still = p.down && sp < .12 ? S.still + dt : 0;
      const area = (x0, z0, x1, z1, R, f) => { for (let j = Math.max(0, Math.floor(to(Math.min(z0, z1) - R))); j <= Math.min(n - 1, to(Math.max(z0, z1) + R)); j++) for (let i = Math.max(0, Math.floor(to(Math.min(x0, x1) - R))); i <= Math.min(n - 1, to(Math.max(x0, x1) + R)); i++) { const v = f((i / n - .5) * 2.2, (j / n - .5) * 2.2); if (v) { const q = j * n + i; P.z[q] = mix(P.z[q], v[0], v[1]); } } P.zDirty = true; };
      if (S.still > .25) { const R = Math.min(.34, (S.still - .25) * .2 + .03); area(p.x, p.z, p.x, p.z, R, (x, z) => { const d = Math.hypot(x - p.x, z - p.z); return d < R && [.0055 * Math.cos(d / .042 * TAU), smooth(R, R - .03, d) * .5]; }); return; }
      if ((p.auto || p.down || p.mouse) && sp > .04 && p.last) { const [x0, z0] = p.last, dx = p.x - x0, dz = p.z - z0, l = Math.hypot(dx, dz); if (l < .012) return; if (l < .5 && !hit(p.x, p.z)) { const ux = dx / l, uz = dz / l; area(x0, z0, p.x, p.z, .115, (x, z) => { const a = (x - x0) * ux + (z - z0) * uz; if (a < -.012 || a > l + .004) return 0; const e = (x - x0) * -uz + (z - z0) * ux; return Math.abs(e) < .108 && [.0056 * -Math.cos(e / .042 * TAU) * smooth(.108, .094, Math.abs(e)), 1]; }); } }
      p.last = [p.x, p.z];
    },
    step(P, S, dt) {
      const p = P.ptr; S.next -= dt; if (S.next < 0 && S.leaves.length < 22) { S.next = 5 + S.r() * 5; const k = S.r(); S.leaves.push({ x: (S.r() - .5) * 1.1, z: (S.r() - .5) * 1.1, y: 1.2, vx: 0, vz: 0, vy: 0, va: 1, a: S.r() * 6, k, s: .062 + k * .03, c: ['#d6351f', '#e8622a', '#b3202a', '#f0a02c'][k * 4 | 0], tilt: .8 }); }
      for (const o of S.leaves) { const d = Math.hypot(p.x - o.x, p.z - o.z); if (P.speed > .2 && d < .16 && o.y < .2) { o.vx += p.vx * dt * 7; o.vz += p.vz * dt * 7; o.vy = Math.max(o.vy, Math.min(.6, P.speed * .3)); o.va = (o.k - .5) * 9; } if (o.y > 0) { o.vy -= .55 * dt; o.vy = Math.max(o.vy, -.22); o.vx += Math.sin(P.t * 2 + o.k * 50) * dt * .7; o.vz += Math.cos(P.t * 1.7 + o.k * 50) * dt * .5; } o.y = Math.max(0, o.y + o.vy * dt); const k = Math.exp(-(o.y > 0 ? 1.2 : 7) * dt); o.vx *= k; o.vz *= k; o.va *= k; o.x += o.vx * dt; o.z += o.vz * dt; o.a += o.va * dt; o.tilt += ((o.y > .02 ? .7 : .12) - o.tilt) * dt * 4; } S.leaves = S.leaves.filter(o => Math.hypot(o.x, o.z) < 1.05 || o.y > 0);
    },
    props(P, S) {
      for (const [x, z, r, h] of STONES) { P.add('stone', [x, h * .35, z], [.05, 1, .04], x * 9, [r, h, r * .86], rgb('#8f94a3'), [4, 0, .25, x * 3]); P.shade(x + r * .75, z + r * .45, r * 1.5, .8); P.shade(x, z, r * 1.3, .5); }
      for (const o of S.leaves) { const w = P.t * 3 + o.k * 40; P.add('leaf', [o.x, .024 + o.y, o.z], [Math.sin(w * (o.y > .02)) * o.tilt + .1, 1, Math.cos(w * (o.y > .02) + o.k) * o.tilt], o.a, [o.s, o.s * 1.6, o.s], rgb(o.c), [3, .5, .15, o.k]); P.shade(o.x + .02 + o.y * .5, o.z + .015 + o.y * .3, .07, .55 * smooth(.9, 0, o.y)); }
    }
  };

  const poppies = {
    id: 'poppies', name: 'Poppy rain', hint: 'Hold to bring the rain. Let go and they open.',
    look: { sun: [-.45, .7, -.6], sunC: rgb('#fff0c8'), sky: rgb('#8fb0e0'), k: [2, .85, 0, .42], c: ['#122a1c', '#3c6a34', '#a8a852', '#7a8a50'].map(rgb), bg: ['#2c2a6a', '#5a55a8', '#a99ad6'].map(rgb), soil: ['#33211c', '#6e4a38'].map(rgb) },
    blade: { h: .29, w: .0084, wind: .5, lean: .95, kind: 0, dir: 3.1, seed: 3, gloss: [.18, 40] }, autoHold: t => t % 18 > 11,
    init() { const r = rng(23); return { fl: scatter(r, 22, .22, .86).map(o => ({ ...o, len: .36 + o.k * .18, s: .085 + r() * .035, open: 1, bud: r() < .16, lx: (r() - .5) * .35, lz: (r() - .5) * .35, c: ['#f0301c', '#ff4a22', '#d81f2a', '#ff6a3a'][r() * 4 | 0] })), rain: 0, drops: Array.from({ length: 260 }, () => ({ x: (r() - .5) * 2, y: r() * 1.4, z: (r() - .5) * 2, s: .8 + r() * .5 })), sp: [], wet: Array.from({ length: 150 }, () => { const a = r() * TAU, d = Math.sqrt(r()) * .93; return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: .06 + r() * .12, s: .005 + r() * .007 }; }), damp: 0 }; },
    step(P, S, dt) {
      const p = P.ptr; S.rain += ((p.down ? 1 : 0) - S.rain) * dt * 1.4; S.damp = clamp(S.damp + dt * (S.rain > .4 ? .35 : -.045)); this.look.k[0] = 2 - 1.1 * S.rain; this.look.k[3] = .42 + .12 * S.rain;
      for (const f of S.fl) f.open += ((S.rain > .35 ? .12 : 1.08) - f.open) * dt * (S.rain > .35 ? 1.6 : .5 + f.k * .6);
      const n = S.drops.length * S.rain; for (let i = 0; i < n; i++) { const d = S.drops[i]; d.y -= dt * 2.7 * d.s; d.x += dt * .35; if (d.y < .16) { if (Math.hypot(d.x, d.z) < 1) { P.push(d.x, d.z, (Math.sin(i * 7)) * 1.3, Math.cos(i * 5) * 1.3, .06); if (S.sp.length < 160) S.sp.push({ x: d.x, y: .17, z: d.z, a: 1 }); } d.y = 1.2 + (i * .37 % .3); d.x = Math.sin(i * 12.9 + P.t) * .95 - .2; d.z = Math.cos(i * 78.2 + P.t * 1.3) * .95; } }
      for (const s of S.sp) s.a -= dt * 3.4; S.sp = S.sp.filter(s => s.a > 0);
    },
    props(P, S) {
      for (const f of S.fl) {
        const nod = 1 - f.open, t = P.stalk(f.x, f.z, f.len, .0055, rgb('#6f8a48'), [f.lx * (1 + nod * 2.2), f.lz * (1 + nod * 2.2)], [6, .4, .1, f.k]); P.shade(f.x + .05, f.z + .08, f.s * 1.7, .55);
        if (f.bud) { P.add('ball', along(t.p, t.dir, .02), t.dir, 0, [.018, .032, .018], rgb('#7d9a4e'), [6, .3, .1, f.k]); continue; }
        const e = mix(1.24, .34, clamp(f.open, 0, 1.1)), c = rgb(f.c); const o = clamp(f.open, 0, 1), cup = k => [f.s * k * mix(.62, 1.05, o), f.s * k * mix(1.15, 1, o), f.s * k]; bloom(P, t.p, t.dir, 2, e, cup(1.12), c, [3, .95, .15, f.k], f.a, 'poppy'); bloom(P, along(t.p, t.dir, .004), t.dir, 2, Math.min(1.33, e + .1), cup(1.05), c, [3, .95, .15, f.k + .3], f.a + Math.PI / 2, 'poppy');
        P.add('ball', along(t.p, t.dir, .012), t.dir, 0, [.013, .017, .013], rgb('#3a4a26'), [4, .1, .2, 1]); if (f.open > .4) bloom(P, along(t.p, t.dir, .006), t.dir, 9, .7, .03, rgb('#1c1420'), [0, .1, .1, 0]);
      }
      const cool = rgb('#cfe2ff'), n = S.drops.length * S.rain; for (let i = 0; i < n; i++) { const d = S.drops[i]; if (Math.hypot(d.x, d.z) < 1.02) P.sprite(3, d.x, d.y, d.z, .0032, cool, .6, -.1, 17); }
      for (const s of S.sp) P.sprite(4, s.x, s.y, s.z, .012 + (1 - s.a) * .035, cool, s.a * .7, 0, 1, 1); for (const w of S.wet) if (S.damp > .02) P.sprite(5, w.x, w.y, w.z, w.s * S.damp * 1.5, rgb('#ffffff'), .8);
    }
  };

  const snail = {
    id: 'snail', name: 'Slow barley', hint: 'Lead the snail. The barley stays parted behind it.',
    look: { sun: [.75, .5, -.35], sunC: rgb('#ffc274'), sky: rgb('#c79ab8'), k: [2.2, .85, 0, .42], c: ['#242a10', '#7f7a22', '#f0b45a', '#8f9a34'].map(rgb), bg: ['#5a1f4a', '#a8456a', '#f08a6a'].map(rgb), soil: ['#38201c', '#80503a'].map(rgb) },
    blade: { h: .29, w: .0078, wind: .45, lean: .8, kind: 1, dir: 5.2, seed: 6, gloss: [.4, 26], n: .85 }, spring: { k: 24, c: 3, spread: 5, rise: .055 },
    init() { return { x: -.35, z: .2, h: [1, 0, .2], sp: 0, w: 0, shy: 0, trail: [] }; },
    step(P, S, dt) {
      const p = P.ptr, dx = p.x - S.x, dz = p.z - S.z, d = Math.hypot(dx, dz) + 1e-3, l = Math.hypot(p.x, p.z); S.shy = clamp(S.shy + (p.down && !p.auto && d < .2 ? 3 : -.7) * dt); const k = Math.min(1, dt * 1.3); if (d > .12) S.h = norm([S.h[0] + dx / d * k, 0, S.h[2] + dz / d * k]); const want = l < 1.1 && d > .14 ? .17 * (1 - S.shy) : 0; S.sp += (want - S.sp) * dt * 2; const pulse = .75 + .25 * Math.sin(S.w * 5); S.w += dt * S.sp * 9; S.x += S.h[0] * S.sp * pulse * dt; S.z += S.h[2] * S.sp * pulse * dt; const q = Math.hypot(S.x, S.z); if (q > .78) { S.x *= .78 / q; S.z *= .78 / q; }
      for (const m of [-.18, .04, .26]) P.press(S.x + S.h[0] * m, S.z + S.h[2] * m, .3, 1);
      const L = S.trail.at(-1); if (!L || Math.hypot(L.x - S.x, L.z - S.z) > .035) S.trail.push({ x: S.x, z: S.z, a: 1 }); for (const t of S.trail) t.a -= dt * .045; S.trail = S.trail.filter(t => t.a > 0);
    },
    props(P, S) {
      const h = S.h, side = [h[2], 0, -h[0]], up = [0, 1, 0], out = 1 - S.shy * .55, st = 1 + Math.sin(S.w * 5) * .06, skin = rgb('#c9a184'), K = 1.4, at = (f, y, s = 0) => [S.x + (h[0] * f + side[0] * s) * K, y * K, S.z + (h[2] * f + side[2] * s) * K], big = v => v.map(q => q * K), ex = [4, .35, .7, 1];
      P.add('ball', at(-.01, .032), up, h, big([.055, .036, .2 * st * out]), skin, ex); P.add('ball', at(.15 * out, .058), norm([-h[0] * .6, 1, -h[2] * .6]), h, big([.042, .043, .075]), skin, ex); P.add('ball', at(-.01, .062), up, h, big([.052, .04, .085]), skin, ex);
      const rock = Math.sin(S.w * 5) * .05, tilt = norm([side[0] * rock - h[0] * .18, 1, side[2] * rock - h[2] * .18]); P.add('shell', at(-.03, .16), norm([side[0] * (.42 + rock), 1, side[2] * (.42 + rock)]), h, big([.15, .15, .15]), rgb('#e0702f'), [5, .2, .6, 2]);
      for (const q of [-1, 1]) { const a = at(.185 * out, .085, q * .018), d = norm([h[0] * .7 + side[0] * q * .45, 1 + .1 * Math.sin(P.t * 2 + q), h[2] * .7 + side[2] * q * .45]), L = .085 * out ** 2; P.add('tube', a, d, 0, big([.0085, L, .0085]), skin, ex); P.add('ball', along(a, d, L * K), d, 0, .0155, rgb('#2a1a1c'), [0, 0, 1, 0]); P.add('tube', at(.215 * out, .05, q * .018), norm([h[0] + side[0] * q * .4, .1, h[2] + side[2] * q * .4]), 0, big([.004, .03 * out, .004]), skin, ex); }
      P.shade(S.x - .11, S.z + .08, .3, .75); for (const t of S.trail) P.sprite(0, t.x, .025, t.z, .035, rgb('#ffe7c4'), t.a * .28, 0, 1, 1);
    }
  };
  return [firefly, clocks, reef, garden, poppies, snail];
})();
