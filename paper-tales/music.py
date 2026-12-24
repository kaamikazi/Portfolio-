"""An original music-box lullaby and soft effects for "The moon helps". python3 music.py out.wav"""
import sys, wave, numpy as np
SR, DUR = 44100, 40; N = SR * DUR; rng = np.random.default_rng(7); L, R = np.zeros(N), np.zeros(N)
NOTE = {n: i for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
hz = lambda s: 440 * 2 ** ((NOTE[s[:-1]] + 12 * (int(s[-1]) + 1) - 69) / 12)
def add(x, t, v=1.0, pan=0.0):
    i = int(t * SR); x = x[:max(0, N - i)]; L[i:i + len(x)] += x * v * np.sqrt((1 - pan) / 2); R[i:i + len(x)] += x * v * np.sqrt((1 + pan) / 2)
T = lambda d: np.arange(int(d * SR)) / SR
def box(f, d=2.4):
    t = T(d); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.6) + .42 * np.sin(2 * np.pi * f * 2.003 * t) * np.exp(-t * 4.2) + .2 * np.sin(2 * np.pi * f * 4.07 * t) * np.exp(-t * 9) + .1 * np.sin(2 * np.pi * f * 6.8 * t) * np.exp(-t * 18)) * np.minimum(1, t / .003)
def pad(f, d):
    t = T(d); e = np.minimum(1, t / .7) * np.minimum(1, (d - t) / .8); return sum(np.sin(2 * np.pi * f * k * (1 + c) * t + c * 900) / k ** 2 for k in (1, 2, 3) for c in (-.0016, .0019)) * e * .5
def breath(d, lo=.02):
    x = rng.standard_normal(int(d * SR)); X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= np.exp(-((f - 750) / 520) ** 2); x = np.fft.irfft(X, len(x)); return x / np.abs(x).max() * np.sin(np.pi * np.linspace(0, 1, len(x))) ** 1.5
BEAT = .6; BAR = 3 * BEAT
CH = {'C': ['C3', 'E3', 'G3'], 'Am': ['A2', 'C3', 'E3'], 'F': ['F2', 'A2', 'C3'], 'G': ['G2', 'B2', 'D3'], 'Dm': ['D3', 'F3', 'A3'], 'Em': ['E3', 'G3', 'B3']}
chords = 'C Am F G C Em F G Am F C G F C Dm G C Am F G C C'.split()
tune = ['E5:0 G5:1 C6:2', 'B5:0 A5:1.5 G5:2', 'A5:0 F5:2', 'G5:0 D5:2', 'E5:0 G5:1 C6:2', 'D6:0 B5:1.5 G5:2', 'A5:0 C6:1 A5:2', 'G5:0', 'C6:0 B5:1 A5:2', 'C6:0 A5:1.5 F5:2', 'G5:0 E5:1 G5:2', 'D6:0 B5:2', 'A5:0 C6:1 F6:2', 'E6:0 C6:1.5 G5:2', 'F5:0 A5:1 D6:2', 'B5:0 G5:2', 'E5:0 G5:1 C6:2', 'B5:0 A5:1.5 G5:2', 'A5:0 F5:2', 'D5:0 F5:1 B4:2', 'C5:0 G4:1.5', 'C5:0']
for i, (c, m) in enumerate(zip(chords, tune)):
    t0 = .3 + i * BAR; last = i >= 20
    for k, n in enumerate(CH[c]):
        add(pad(hz(n), BAR + .9), t0, .05, (-.4, 0, .4)[k])
        if not last: add(box(hz(n) * 2, 1.6), t0 + k * BEAT, .085, (-.3, .1, .3)[k])
    for q in m.split():
        n, b = q.split(':'); add(box(hz(n), 2.8), t0 + float(b) * BEAT + rng.uniform(-.006, .008), .23 * (.75 if i > 16 else 1), .12)
def slide(a, b, d, v, t, pan=0):  # a soft rubbery hop
    x = T(d); f = a * (b / a) ** (x / d); add(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * x / d) ** .7, t, v, pan)
for i, t in enumerate((10.2, 11.5, 12.8)): slide(260 + 40 * i, 620 + 60 * i, .3, .12, t + .04, -.4); slide(300, 150, .13, .12, t + 1.28, .3)
for t in (23.7, 24.5, 25.3): slide(320, 760, .26, .1, t)
add(breath(1.0), 9.0, .075); add(breath(2.0), 27.1, .06)
x = T(1.9); f = np.interp(x, [0, .5, 1.1, 1.9], [420, 640, 560, 300]) * (1 + .012 * np.sin(2 * np.pi * 5.5 * x)); ph = 2 * np.pi * np.cumsum(f) / SR; add((np.sin(ph) + .4 * np.sin(2 * ph) + .15 * np.sin(3 * ph)) * np.sin(np.pi * x / 1.9) ** 1.3, 27.1, .05)
for k, n in enumerate(['C6', 'E6', 'G6', 'C7', 'E7']): add(box(hz(n), 1.6), 18.6 + k * .1, .07, -.5 + k * .25)
for k, n in enumerate(['G7', 'E7', 'D7', 'C7', 'A6', 'G6', 'E6', 'D6', 'C6']): add(box(hz(n), 1.3), 20.5 + k * .28, .05, .4 - k * .05)
for k, n in enumerate(['C6', 'G6', 'C7', 'E7', 'G7', 'C7', 'E7']): add(box(hz(n), 2.2), 23.1 + k * .055, .08, (-1) ** k * .4)
for t in np.arange(32.4, 38.6, 3.3): add(breath(1.5), t, .04); add(breath(1.2), t + 1.65, .025)
# crickets, only outdoors
for a, b in ((.4, 6.4), (17.2, 30.1)):
    for t in np.arange(a, b, .62): 
        for k in range(3): z = T(.045); add(np.sin(2 * np.pi * 4300 * z) * np.sin(np.pi * z / .045) ** 2, t + k * .062 + rng.uniform(0, .012), .011, .7 if int(t * 10) % 2 else -.6)
def room(x, s):
    n = int(1.9 * SR); h = np.random.default_rng(s).standard_normal(n) * np.exp(-np.arange(n) / SR * 3.6); H = np.fft.rfft(h); f = np.fft.rfftfreq(n, 1 / SR); h = np.fft.irfft(H / (1 + (f / 2600) ** 2), n); h /= np.sqrt((h ** 2).sum()); M = len(x) + n; return np.fft.irfft(np.fft.rfft(x, M) * np.fft.rfft(h, M), M)[:len(x)]
out = np.stack([L + .3 * room(L, 1), R + .3 * room(R, 2)], 1); t = np.arange(N) / SR; out *= (np.minimum(1, t / .3) * np.minimum(1, (DUR - t) / 1.4))[:, None]; out *= .72 / np.abs(out).max()
with wave.open(sys.argv[1], 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((out * 32767).astype('<i2').tobytes())
print('peak', np.abs(out).max(), 'rms', np.sqrt((out ** 2).mean()))
