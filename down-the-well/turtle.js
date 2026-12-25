// The turtle that everybody took for an island. It carries a well on its back, so wherever it swims, that well comes out there.
// Lengths are world units, on its own shell: f forward, r to the right, u up.
'use strict';
const makeTurtle = (groundY, sea) => {
  const { SHELL, W, mix, clamp, ss } = LAND, near = (r, dt) => 1 - Math.exp(-r * dt), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), RF = 62, RR = 50, RU = 27, FLAT = 22;
  // up: 0 asleep, 1 awake. deep: how far its shell sticks out of the water
  const T = { x: SHELL.x, z: SHELL.z, y: 2, yaw: SHELL.yaw, v: 0, up: 0, awake: false, clock: 0, flap: 0, go: null, dir: null, look: 0, breath: 0, moss: 1, ran: 0, turn: null, RF, RR };
  const c = () => Math.cos(T.yaw), s = () => Math.sin(T.yaw); T.world = (f, r) => [T.x + c() * f - s() * r, T.z + s() * f + c() * r]; T.local = (x, z) => { const a = x - T.x, b = z - T.z; return [a * c() + b * s(), b * c() - a * s()]; };
  const dome = (f, r) => { const q = 1 - (f / RF) ** 2 - (r / RR) ** 2; if (q < .13) return -999; const u = RU * Math.sqrt(q), k = clamp(.5 + .5 * (u - FLAT) / 5); return mix(u, FLAT, k) - 5 * k * (1 - k); };
  // the upper side of its shell, for whoever walks there
  T.top = (x, z) => { const d = dome(...T.local(x, z)); return d < 0 ? -999 : T.y + d - .4; };
  T.at = (f, u, r) => { const [x, z] = T.world(f, r); return [x, T.y + u, z]; }; T.nose = () => T.at(mix(56, 98, T.up), mix(-6, 15, T.up), T.look * 9);
  // what lies under its edge: it needs water there
  const EDGE = Array.from({ length: 14 }, (_, i) => [Math.cos(i / 14 * 6.283) * (RF + 2), Math.sin(i / 14 * 6.283) * (RR + 2)]); EDGE.push([88, 0]);
  T.update = (dt, edge) => { T.clock += dt; const x0 = T.x, z0 = T.z, a0 = T.yaw; let want = null, sp = 0;
    if (T.awake) { T.up = Math.min(1, T.up + dt * .3); T.moss += (.3 - T.moss) * near(.5, dt); } if (T.awake && T.up > .8) { if (T.dir) { want = Math.atan2(T.dir[1], T.dir[0]); sp = 74; T.go = null; } else if (T.go) { const a = T.go[0] - T.x, b = T.go[1] - T.z, q = Math.hypot(a, b); if (q < 16) T.go = null; else { want = Math.atan2(b, a); sp = 74 * clamp(q / 60, .3, 1); } } }
    if (want !== null) { const a = wrap(want - T.yaw); T.yaw += clamp(a, -1.5 * dt, 1.5 * dt); sp *= clamp(Math.cos(a) * .8 + .2, .12, 1); T.look += (clamp(a, -.9, .9) - T.look) * near(3, dt); } else T.look += (Math.sin(T.clock * .4) * .5 - T.look) * near(1, dt); T.v += (sp - T.v) * near(sp > T.v ? 1.6 : 1.1, dt); if (T.v < .4) T.v = 0; T.flap += dt * (.9 + T.v * .042);
    T.x += c() * T.v * dt; T.z += s() * T.v * dt; T.hit = false; if (T.awake) { let px = 0, pz = 0, n = 0; for (const [f, r] of EDGE) { const [x, z] = T.world(f, r); if (groundY(x, z) > sea() - 4.5) { px += T.x - x; pz += T.z - z; n++; } } if (n) { const l = Math.hypot(px, pz) || 1, k = Math.min(1, n / 3) * (T.v + 26) * dt; T.x += px / l * k; T.z += pz / l * k; T.v *= Math.exp(-2.4 * dt); T.hit = true; } T.x = clamp(T.x, ...edge[0]); T.z = clamp(T.z, ...edge[1]); }
    if (T.go) { T.wait = (T.wait || 0) + dt; if (!T.mark || Math.hypot(T.mark[0] - T.x, T.mark[1] - T.z) > 10) { T.mark = [T.x, T.z]; T.wait = 0; } if (T.wait > 2.4) T.go = null; } else T.wait = 0;
    const low = Math.max(groundY(T.x, T.z), groundY(...T.world(30, 0)), groundY(...T.world(-30, 0))) + 4, y = T.awake ? mix(2 + T.breath, Math.max(sea() + 1.5 + Math.sin(T.clock * .9) * .7, low), ss(0, .8, T.up)) : 2 + T.breath; T.y += (y - T.y) * near(3.5, dt); T.ran += T.v * dt;
    // everything on its back turns and moves with it
    const da = T.yaw - a0, C = Math.cos(da), N = Math.sin(da); T.carry = p => { const a = p[0] - x0, b = p[1] - z0; return [T.x + a * C - b * N, T.z + a * N + b * C]; }; T.da = da; };
  T.cast = () => [[[...T.at(-22, 2, 0), 38], [...T.at(22, 2, 0), 38]]]; T.pack = () => ({ x: +T.x.toFixed(1), z: +T.z.toFixed(1), yaw: T.yaw, awake: T.awake, moss: +T.moss.toFixed(2) });
  T.unpack = o => { Object.assign(T, o); T.up = o.awake ? 1 : 0; T.go = null; T.v = 0; T.y = o.awake ? sea() + 1.5 : 2; T.update(.001, [[60, W - 60], [40, 700]]); }; T.update(.001, [[60, W - 60], [40, 700]]); return T;
};
if (typeof module !== 'undefined') module.exports = makeTurtle;
