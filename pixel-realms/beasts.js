/* Creatures and people as flat sprites: a few hand-placed shapes, three tones each, posed by the clock. */
const Beasts = (() => {
  const { poly, limb, disc, line, px, spl, clamp, mix, cyc, TAU, sprite, rect } = Px;
  // dragon in side view facing left (flip = -1 faces right); s = body scale, b = wing beat 0..1. r: dark..light body, m: wing dark..light
  const dragon = (x, y, s, b, r, m, o = {}) => {
    const f = o.flip ?? 1, P = a => a.map(([u, v]) => [x + u * s * f, y + v * s]), up = Math.sin(TAU * b), lag = Math.sin(TAU * (b - .16)), bob = -up * .05;
    const wing = (rx, ry, k, near) => { // shoulder, elbow, wrist, then finger tips; membrane scallops between them
      const el = [rx + .20, ry - .34 * up - .10], wr = [rx - .02, ry - .86 * up - .16 + (up < 0 ? .06 : 0)], tips = [[rx + .42, ry - 1.34 * lag - .12], [rx + .86, ry - 1.02 * lag + .02], [rx + 1.08, ry - .56 * lag + .12], [rx + .98, ry - .12 * lag + .16]].map(([a, c]) => [rx + (a - rx) * k, ry + (c - ry) * k]), rt = [rx + .66, ry + .10];
      const E = [rx + (el[0] - rx) * k, ry + (el[1] - ry) * k], Q = [rx + (wr[0] - rx) * k, ry + (wr[1] - ry) * k], dip = (a, c, e = .24) => [mix((a[0] + c[0]) / 2, Q[0], e), mix((a[1] + c[1]) / 2, Q[1], e)];
      const pts = [[rx, ry], E, Q, tips[0], dip(tips[0], tips[1]), tips[1], dip(tips[1], tips[2]), tips[2], dip(tips[2], tips[3]), tips[3], dip(tips[3], rt, .12), rt], c = near ? m : m.slice(0, -1);
      poly(P(pts), c[1]); // alternate panels, then bones
      for (const [a, d, h] of [[tips[0], tips[1], 2], [tips[2], tips[3], 2]]) poly(P([Q, a, dip(a, d), mix2(Q, d, .55)]), c[h] ?? c[1]); poly(P([E, Q, tips[3], dip(tips[3], rt, .12), rt, [rx, ry]]), c[0]); poly(P([E, mix2(E, Q, .55), mix2(Q, tips[3], .86), mix2(rt, tips[3], .5)]), near ? r[1] : c[0]);
      const bone = (a, c2, w0, w1, col) => { const [[X, Y], [Z, T]] = P([a, c2]); limb(X, Y, w0 * s, Z, T, w1 * s, col); };
      for (const q of tips) bone(Q, q, .016, .008, r[near ? 1 : 0]); bone([rx, ry], E, .055, .04, r[near ? 2 : 1]); bone(E, Q, .04, .026, r[near ? 2 : 1]); if (near) { const [[X, Y], [Z, T]] = P([E, Q]); line(X, Y - 1, Z, T - 1, r[3]); } bone(Q, [Q[0] - .10, Q[1] - .07], .016, .004, o.horn ?? r[4]); };
    const mix2 = (a, c, k) => [mix(a[0], c[0], k), mix(a[1], c[1], k)];
    sprite(() => {
      y += bob * s; wing(-.26, -.14, 1.22, false);
      const T = i => Math.sin(TAU * (b - i * .11)) * .05 * i, sp = spl([[-.98, -.50], [-.86, -.58], [-.70, -.54], [-.58, -.36], [-.46, -.14], [-.24, -.02], [.04, .02], [.36, .0], [.66, .05 + T(1)], [.96, .10 + T(2)], [1.24, .06 + T(3)], [1.50, -.04 + T(4)]], 7), n = sp.length, rad = i => { const k = i / (n - 1); return k < .30 ? mix(.070, .105, k / .30) : k < .46 ? mix(.105, .215, (k - .30) / .16) : k < .60 ? mix(.215, .13, (k - .46) / .14) : mix(.13, .012, (k - .60) / .40); };
      // far legs, spikes, tail blade
      const leg = (a, q, c, c2) => { const G = P(q); for (let i = 1; i < G.length; i++) limb(...G[i - 1], a[i - 1] * s, ...G[i], a[i] * s, c); const [X, Y] = G[G.length - 1]; for (const d of [-.05, 0, .05]) { const [[u, v]] = [[X + d * s * f - .03 * s * f, Y + .05 * s]]; line(X + d * s * .6 * f, Y, u, v, c2); } };
      leg([.07, .045, .03], [[-.20, .12], [-.06, .26], [-.20, .34]], r[0], o.horn ?? r[4]); leg([.09, .05, .03], [[.30, .08], [.50, .20], [.58, .33]], r[0], o.horn ?? r[4]);
      const S = P(sp); poly(P([[1.42, 0 + T(4)], [1.56, -.16 + T(4)], [1.76, -.10 + T(4)], [1.60, .02 + T(4)], [1.58, .12 + T(4)]]), m[1]);
      for (let i = 3; i < n - 6; i += 2) { const [X, Y] = S[i], q = rad(i) * s, h = (.05 + .05 * Math.sin(Math.min(1, i / n * 1.3) * Math.PI)) * s; poly([[X - h * .5 * f, Y - q * .8], [X + h * .9 * f, Y - q - h], [X + h * .6 * f, Y - q * .7]], r[1]); }
      for (let i = 1; i < n; i++) limb(...S[i - 1], rad(i - 1) * s, ...S[i], rad(i) * s, (X, Y, k, a, c, q) => { const v = c / q; return v < -.45 ? r[3] : v < .22 ? r[2] : v < .52 ? r[1] : (i / n < .66 ? (((X * f + i) >> 1) % 3 ? o.belly?.[1] ?? r[4] : o.belly?.[0] ?? r[3]) : r[0]); });
      // scale flecks on the flank
      for (let i = 6; i < n - 10; i++) { const [X, Y] = S[i], q = rad(i) * s; if (i % 2) { px(X, Y - q * .15, r[3]); px(X + 1, Y - q * .15, r[1]); } else px(X, Y + q * .1, r[1]); }
      leg([.09, .06, .035], [[-.24, .12], [-.16, .30], [-.32, .37]], r[1], o.horn ?? r[4]); leg([.115, .06, .035], [[.22, .06], [.42, .24], [.52, .38]], r[1], o.horn ?? r[4]);
      // head: brow, long snout, jaw a little open
const j = o.roar ? .13 + .02 * Math.sin(TAU * b * 3) : .05, G = 1.32, H = a => P(a.map(([u, v]) => [u * G - 1.00, v * G - .53])), hn = o.horn ?? r[4], pt = (u, v, c) => { const [[X, Y]] = H([[u, v]]); px(X, Y, c); };
      poly(H([[.05, -.07], [.16, -.12], [.28, -.24], [.44, -.30], [.33, -.17], [.22, -.05], [.12, .00]]), hn); poly(H([[.10, -.04], [.22, -.05], [.33, -.17], [.27, -.05], [.14, .02]]), r[0]); // horns
      poly(H([[.10, .00], [.24, .02], [.34, .10], [.20, .08], [.22, .17], [.08, .10]]), m[1]); // frill
      poly(H([[.10, .04], [.06, .13], [-.04, .11 + j * .5], [-.20, .10 + j], [-.25, .06 + j], [-.18, .055 + j], [-.05, .05 + j * .3], [.02, .02]]), r[1]); if (o.roar) poly(H([[.02, .04], [-.04, .05 + j * .3], [-.16, .055 + j * .9], [-.20, .05]]), o.mouth ?? r[4]);
      poly(H([[.14, .08], [.15, -.03], [.08, -.11], [.00, -.115], [-.06, -.07], [-.15, -.055], [-.24, -.07], [-.30, -.04], [-.31, .02], [-.27, .06], [-.21, .035], [-.10, .045], [.02, .06]]), r[2]); poly(H([[.13, -.04], [.08, -.11], [.00, -.115], [-.06, -.07], [-.15, -.055], [-.24, -.07], [-.30, -.04], [-.22, -.035], [-.12, -.02], [.02, -.05]]), r[3]);
      poly(H([[.10, .05], [.02, .03], [-.08, .02], [-.20, .02], [-.21, .035], [-.10, .045], [.02, .06]]), r[1]); poly(H([[.00, .05], [-.24, .02], [-.21, .035], [-.10, .045]]), r[0]);
      if (s > 30) for (const u of [-.27, -.22, -.16, -.10]) pt(u, .06, hn); poly(H([[.01, -.115], [-.07, -.075], [-.01, -.065], [.06, -.09]]), r[4]); pt(-.01, -.045, o.eye); pt(-.035, -.04, o.eye); pt(-.01, -.03, r[0]); pt(-.27, -.03, r[0]);
      wing(-.08, -.14, 1.32, true);
    }, o.rims);
  };
  // hooded walker seen from behind; h = height in pixels
  const cloak = (x, y, h, c, t, o = {}) => { const g = o.g ?? 1, w = k => cyc(t, 20, k) * h * .03; sprite(() => { rect(x - h * .07, y - h * .14, Math.max(1, h * .06), h * .14, c[0]); rect(x + h * .03, y - h * .14, Math.max(1, h * .06), h * .14, c[0]); poly([[x - h * .07, y - h * .82], [x - h * .17, y - h * .70], [x - h * .20, y - h * .3], [x - h * (.26) + (o.blow ?? -.1) * h + w(.1), y - h * .06], [x - h * .02 + w(.3), y - h * .10], [x + h * .19, y - h * .07], [x + h * .18, y - h * .4], [x + h * .16, y - h * .70], [x + h * .07, y - h * .82]], (X, Y) => { const u = (X - x) / h * g; return u < -.09 ? c[2] : u < .06 ? c[1] : c[0]; }); line(x + h * .02, y - h * .68, x - h * .05 + (o.blow ?? -.1) * h * .4, y - h * .12, c[0]); disc(x, y - h * .87, h * .115, (X, Y) => (X - x) * g < -h * .03 ? c[2] : (X - x) * g < h * .05 ? c[1] : c[0]); poly([[x - h * .11, y - h * .84], [x, y - h * 1.03], [x + h * .11, y - h * .84]], (X) => (X - x) * g < 0 ? c[1] : c[0]); if (o.scarf) for (let i = 0; i < h * .55; i++) { const Y = y - h * .77 + i * .62 + Math.sin(TAU * (t * 24 - i / h * 1.3)) * Math.min(1.7, i * .16), d = Math.round(1.4 + 1.4 * i / (h * .55)); for (let k = 0; k <= d; k++) px(x - i * .8, Y + k, o.scarf[k === 0 ? 1 : 0]); } if (o.staff) { line(x + h * .24, y, x + h * .24, y - h * 1.12, o.staff[0]); disc(x + h * .24, y - h * 1.15, Math.max(1.2, h * .05), o.staff[1]); } }, o.rims); };
  return { dragon, cloak };
})();
if (typeof module === 'object') module.exports = Beasts;
