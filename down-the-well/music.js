// The music is written while you play: every land has its own four chords and its own tune, made up a phrase at a time.
// A phrase is said, said again, answered, and said once more, so that a made-up tune still sounds like it remembers itself.
'use strict';
const Music = (() => {
  const MOODS = {
    farm: { beat: .92, root: 50, scale: [0, 2, 3, 5, 7, 9, 10], chords: [0, 5, 2, 4], busy: .34, high: 12, voice: 'soft', pad: .5 },
    valley: { beat: .62, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 4, 5, 3], busy: .62, high: 12, voice: 'reed', pad: .62 },
    snow: { beat: .84, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], chords: [0, 5, 2, 6], busy: .42, high: 24, voice: 'glass', pad: .8 },
    ice: { beat: .78, root: 40, scale: [0, 1, 3, 5, 7, 8, 10], chords: [0, 5, 1, 6], busy: .4, high: 24, voice: 'glass', pad: .9 },
    sea: { beat: .74, root: 43, scale: [0, 2, 4, 5, 7, 9, 10], chords: [0, 3, 6, 3], busy: .5, high: 24, voice: 'soft', pad: .8 },
    stars: { beat: 1.1, root: 48, scale: [0, 2, 4, 6, 7, 9, 11], chords: [0, 1, 0, 1], busy: .5, high: 24, voice: 'glass', pad: 1 },
    home: { beat: .58, root: 48, scale: [0, 2, 4, 5, 7, 9, 11], chords: [0, 3, 4, 0, 5, 3, 4, 0], busy: .72, high: 12, voice: 'reed', pad: .7 },
  };
  const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647, tone = (M, d) => { const n = M.scale.length, o = Math.floor(d / n); return M.root + M.scale[d - o * n] + o * 12; };
  // eight beats of tune: steps of the scale, or rests
  const phrase = (M, r, last) => { const out = []; let d = [4, 7, 9][r() * 3 | 0]; for (let i = 0; i < 8; i++) { const strong = i % 4 === 0; if (strong || r() < M.busy) { out.push([i + (!strong && r() < .22 ? .5 : 0), d, strong ? 1 : .72]); d += [-2, -1, -1, 1, 1, 2, 3][r() * 7 | 0]; d = Math.max(2, Math.min(11, d)); } } if (last) out.push([7.5, 7, .7]); return out; };
  // everything heard in one bar of eight beats: [beat, note, loudness, length in beats, kind]
  const bar = (mood, n, seed) => { const M = MOODS[mood], c = M.chords[n % M.chords.length], part = n % 4, verse = n >> 2, r = rnd(((seed * 97 + (verse >> 1) * 13 + (part === 2 ? 5 : 0) + 7) * 7919) % 2147483646 + 1), N = []; 
    for (const [i, k] of [[0, 1], [2, .7], [4, .8]]) N.push([0, tone(M, c + i) + (c > 3 ? 0 : 12), k * M.pad, 8.6, 'pad']); N.push([0, tone(M, c) - (c > 3 ? 12 : 0), .8, 6, 'low']);
    if (verse % 4 === 3) { N.push([2, tone(M, c + 4) + 12, .4, 3, M.voice], [5, tone(M, c + 2) + 12, .35, 3, M.voice]); return N; } // a verse to breathe
    const near = d => { const t = [0, 2, 4].map(i => (c + i) % 7); let best = d; for (let q = 0; q < 3; q++) { if (t.includes((d + q) % 7)) { best = d + q; break; } if (d - q >= 0 && t.includes((d - q) % 7)) { best = d - q; break; } } return best; };
    for (const [b, d, v] of phrase(M, r, part === 3)) N.push([b, tone(M, b % 4 === 0 ? near(d) : d) + M.high, v * .8, 2.4, M.voice]); if (verse % 2) for (let i = 0; i < 8; i++) if (i % 2 || i === 4) N.push([i + .02, tone(M, c + [0, 4, 7, 2, 4, 7, 2, 9][i]), .26, 1.6, 'soft']); return N; };
  // one note, on any audio machine
  const play = (ac, out, t, midi, vol, len, kind) => { const f = 440 * 2 ** ((midi - 69) / 12), v = ac.createGain(), wave = (type, k, g, det = 0) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = f * k; o.detune.value = det; a.gain.value = g; o.connect(a).connect(v); o.start(t); o.stop(t + len + 1.4); return a.gain; }; v.connect(out);
    if (kind === 'pad') { v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol * .03, t + len * .3); v.gain.setValueAtTime(vol * .03, t + len * .62); v.gain.linearRampToValueAtTime(0, t + len + 1.2); wave('triangle', 1, .8, -5); wave('triangle', 1, .8, 6); wave('sine', 2, .16); return; }
    if (kind === 'low') { v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol * .085, t + .05); v.gain.exponentialRampToValueAtTime(.0006, t + len); wave('sine', 1, 1); wave('triangle', 2, .16); return; }
    const up = kind === 'reed' ? .045 : .008, top = vol * (kind === 'glass' ? .036 : kind === 'reed' ? .05 : .055); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(top, t + up); v.gain.exponentialRampToValueAtTime(.0005, t + len + 1);
    if (kind === 'glass') { wave('sine', 1, 1); wave('sine', 2.76, .26).setTargetAtTime(0, t, .22); wave('sine', 5.4, .1).setTargetAtTime(0, t, .1); } else if (kind === 'reed') { wave('triangle', 1, .9); wave('sine', 2, .28); wave('sine', 3, .1).setTargetAtTime(0, t, .3); } else { wave('sine', 1, 1); wave('sine', 2, .3).setTargetAtTime(0, t, .25); wave('sine', 4, .1).setTargetAtTime(0, t, .08); } };
  // a room for it to sound in: two echoes that feed each other
  const room = (ac, out) => { const into = ac.createGain(), wet = ac.createGain(), soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 2100; wet.gain.value = .34; into.connect(out); into.connect(soft); const a = ac.createDelay(2), b = ac.createDelay(2), fa = ac.createGain(), fb = ac.createGain(); a.delayTime.value = .37; b.delayTime.value = .53; fa.gain.value = .46; fb.gain.value = .46; soft.connect(a); a.connect(fa).connect(b); b.connect(fb).connect(a); a.connect(wet); b.connect(wet); wet.connect(out); return into; };
  let bus = null, mood = '', n = 0, at = 0, seed = 1, level = 0;
  return { MOODS, bar, play, room,
    // called every frame: which mood it should be, and how loud
    tick(ac, out, want, loud) { if (!ac || ac.state !== 'running') return; if (!bus) { level = ac.createGain(); level.gain.value = 0; level.connect(out); bus = room(ac, level); seed = 1 + (Date.now() % 9999); } const now = ac.currentTime; level.gain.setTargetAtTime(want === mood ? loud : 0, now, want === mood ? 1.6 : .7);
      if (want !== mood && (!mood || now > at - 1.2 || level.gain.value < .06)) { mood = want; n = 0; at = Math.max(now + .8, mood ? now + .8 : at); } if (!mood || want !== mood) return; if (at < now - 1) at = now + .2; if (at - now > 1) return; const M = MOODS[mood]; for (const [b, midi, v, len, kind] of bar(mood, n, seed)) play(ac, bus, at + b * M.beat + (kind === 'pad' ? 0 : Math.random() * .018), midi, v, len * M.beat, kind); at += 8 * M.beat; n++; } };
})();
if (typeof module !== 'undefined') module.exports = Music;
