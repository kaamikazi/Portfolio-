"""Makes the film's sound from nothing: python3 film/sound.py <folder with the clips> <out.wav>. A plucked tune, a flute, the water, the market, birds, crickets, and the steps and bells the render wrote down."""
import sys, json, wave, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000; LEN = 30.0; N = int(SR * LEN); R = np.random.default_rng(4); src, dst = sys.argv[1:3]
SHOTS = [('down', 6), ('stalls', 5), ('fountain', 4), ('bridge', 4.5), ('lake', 4), ('evening', 6.5)]; AT = {}; t = 0
for k, l in SHOTS: AT[k] = t; t += l
dry = np.zeros((N + SR * 4, 2)); wet = np.zeros_like(dry); T = np.arange(N) / SR
def put(s, at, v=1., pan=0., send=.25):
    i = max(0, int(at * SR)); s = s[:len(dry) - i]; st = np.stack([s * np.cos((pan + 1) * np.pi / 4), s * np.sin((pan + 1) * np.pi / 4)], 1) * v; dry[i:i + len(s)] += st; wet[i:i + len(s)] += st * send
def band(x, lo, hi): return sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x, axis=0)
def env(pts): return np.interp(T, *zip(*pts))
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def pluck(m, l=1.8, soft=.5):                       # a string: noise going round a loop that dulls it, then stretched to the exact pitch
    p = SR / hz(m); k = max(2, int(p)); r = (k + .5) / p; n = int(l * SR); w = int(n * r) + 4; b = R.uniform(-1, 1, k + 1); b = np.convolve(b, np.ones(4) / 4, 'same') * soft + b * (1 - soft); out = np.zeros(w + k + 2); out[:k + 1] = b - b.mean()
    for s in range(k + 1, w, k): i = np.arange(s, min(s + k, w)); out[i] = .498 * (out[i - k] + out[i - k - 1])   # one loop at a time, so it stays quick
    x = np.arange(n); out = np.interp(x * r, np.arange(w), out[:w]); return out * np.minimum(1, x / 60) * np.exp(-x / SR * 1.5) * np.minimum(1, (n - x) / 2000)
def flute(m, l):
    n = int((l + .25) * SR); x = np.arange(n) / SR; f = hz(m) * (1 + .0045 * np.sin(2 * np.pi * 5.1 * x) * np.clip((x - .2) * 3, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR; e = np.clip(x / .09, 0, 1) * np.clip((l + .25 - x) / .25, 0, 1); return (np.sin(ph) + .22 * np.sin(2 * ph) + .06 * np.sin(3 * ph) + band(R.normal(0, 1, n), 1500, 4000) * .05) * e
def tone(f, l, d, parts=((1, 1),)): x = np.arange(int(l * SR)) / SR; return sum(a * np.sin(2 * np.pi * f * r * x) for r, a in parts) * np.exp(-x * d) * np.minimum(1, x * 400)
def drum(f=95, l=.3): x = np.arange(int(l * SR)) / SR; return np.sin(2 * np.pi * (f * x + 14 * (1 - np.exp(-x * 30)) / 30 * 5)) * np.exp(-x * 16)
# the tune: three in a bar, a bar is one second and a half, in G
B = 1.5; q = B / 3
CH = [(43, 59, 62, 67)] * 2 + [(48, 60, 64, 67), (43, 59, 62, 67), (40, 59, 64, 67), (48, 60, 64, 67), (43, 59, 62, 67), (50, 57, 62, 66), (43, 59, 62, 67), (48, 60, 64, 67), (52, 59, 64, 67), (45, 60, 64, 69), (50, 57, 62, 66), (40, 59, 64, 67), (48, 60, 64, 67), (50, 57, 62, 66), (43, 59, 62, 67), (48, 60, 64, 67), (43, 59, 62, 67), (43, 59, 62, 67)]
for b in range(20):
    root, *c = CH[b]; s = b * B; late = b >= 16; v = .5 if b < 2 else .62 if b < 16 else .46
    if s >= 29: break
    put(pluck(root, 2.6, .75), s, v * 1.1, -.1); 
    for i, m in enumerate([c[0], c[1], c[2], c[1], c[2], c[1]] if not late else [c[0], c[1], c[2]]): put(pluck(m, 1.5, .6), s + i * (q / 2 if not late else q) + R.normal(0, .005), v * (.34 if i else .42), .3 - .1 * (i % 3), .35)
    if 4 <= b < 15: put(drum(), s, .3, 0, .1); [put(band(R.normal(0, 1, 2600), 3000, 9000) * np.exp(-np.arange(2600) / 500), s + k * q, .05, .35, .1) for k in (1, 2)]
TUNE = [(3, 0, 74, 1), (3, 1, 79, 1), (3, 2, 81, .5), (3, 2.5, 79, .5), (4, 0, 83, 1.5), (4, 1.5, 81, .5), (4, 2, 79, 1), (5, 0, 76, 1), (5, 1, 79, 1), (5, 2, 76, 1), (6, 0, 74, 2), (6, 2, 74, 1), (7, 0, 78, 1), (7, 1, 81, 1), (7, 2, 78, 1), (8, 0, 79, 1), (8, 1, 83, 1), (8, 2, 86, 1), (9, 0, 84, 1.5), (9, 1.5, 83, .5), (9, 2, 79, 1), (10, 0, 83, 2), (10, 2, 81, 1), (11, 0, 81, 1), (11, 1, 79, 1), (11, 2, 76, 1), (12, 0, 78, 2.6), (13, 0, 79, 1.5), (13, 1.5, 78, .5), (13, 2, 76, 1), (14, 0, 79, 2), (14, 2, 76, 1), (15, 0, 74, 2.7), (16, 0, 71, 1), (16, 1, 74, 1), (16, 2, 79, 1), (17, 0, 76, 2), (17, 2, 74, 1), (18, 0, 74, 1), (18, 1, 71, 1), (18, 2, 69, 1), (19, 0, 67, 3)]
for b, k, m, l in TUNE:
    s = b * B + k * q
    if 8 <= b < 12 or b < 4 or b >= 16: put(pluck(m, 1.9, .35), s, .5 if b < 16 else .4, .12, .5)
    if 4 <= b < 16: put(flute(m, l * q), s, .085, -.25, .6)
# places
nz = lambda: R.normal(0, 1, (N, 2)) * .5
def bed(lo, hi, pts, v): dry[:N] += band(nz(), lo, hi) * env(pts)[:, None] * v
bed(90, 420, [(0, 1), (3.5, .4), (6, .2), (23.5, .25), (26, .4), (30, 1)], .3)
bed(350, 2600, [(0, 0), (4, .05), (11, .06), (11.05, .3), (14.95, .34), (15.05, 1), (19.45, .8), (19.55, .1), (30, .05)], .2)
bed(2400, 7000, [(0, 0), (10.95, .03), (11.05, .45), (14.95, .5), (15.05, .5), (19.45, .4), (19.55, 0), (23.5, 0), (23.6, .12), (27, .02), (30, 0)], .1)
dry[:N] += band(nz(), 250, 1500) * (env([(0, 0), (19.45, 0), (19.55, 1), (23.45, 1), (23.55, 0), (30, 0)]) * (.45 + .55 * np.sin(2 * np.pi * (T - 19.2) / 2.3) ** 2))[:, None] * .22
for i in range(300):                                # voices in the market, no words
    s = R.uniform(4.2, 15) if i < 230 else R.uniform(23.5, 27); f = R.choice([115, 135, 190, 215, 240]) * R.uniform(.9, 1.15); l = R.uniform(.09, .22); x = np.arange(int(l * SR)) / SR; g = np.sign(np.sin(2 * np.pi * f * (x + .1 * x * x * R.uniform(-3, 3)))) * np.sin(np.pi * x / l); put(band(g, R.uniform(350, 600), R.uniform(900, 1700)), s, .03 * np.interp(s, [4.2, 7, 11, 11.1, 15], [.2, 1, 1, .6, .5]), R.uniform(-.9, .9), .8)
for s in [1.4, 2.9, 4.6, 7.3, 9.6, 12.2, 14.1, 17.2, 18.6]:
    f = R.uniform(2700, 3900); p = R.uniform(-.8, .8)
    for i in range(R.integers(2, 6)): x = np.arange(int(.07 * SR)) / SR; put(np.sin(2 * np.pi * (f * x + 5000 * x * x * R.choice([-1, 1]))) * np.sin(np.pi * x / .07), s + i * .12, .022, p, .7)
for s in (20.1, 21.9):
    for i in range(3): x = np.arange(int(.22 * SR)) / SR; ph = 2 * np.pi * np.cumsum(1150 - 420 * x / .22 + 90 * np.sin(x * 60)) / SR; put((np.sin(ph) + .4 * np.sin(2 * ph)) * np.sin(np.pi * x / .22), s + i * .27, .02, .6 - i * .1, .9)
x = np.arange(int(.045 * SR)) / SR
for s in np.arange(23.7, 29.5, .62):
    for i in range(3): put(np.sin(2 * np.pi * 4300 * x) * np.sin(np.pi * x / .045), s + i * .06 + R.normal(0, .008), .012, -.6, .3); put(np.sin(2 * np.pi * 3850 * x) * np.sin(np.pi * x / .045), s + .3 + i * .06, .008, .7, .3)
# steps (1 hard ground, 0 soft) and the goat's bell (2)
GAIN = {'down': lambda t: np.interp(t, [0, 3, 5], [0, .1, .8]), 'stalls': lambda t: 1, 'fountain': lambda t: 1, 'bridge': lambda t: .65, 'lake': lambda t: .8, 'evening': lambda t: np.interp(t, [0, 2, 4], [1, .8, 0])}
for k, _ in SHOTS:
    for t, kind in json.load(open(f'{src}/{k}.json')):
        g = float(GAIN[k](t))
        if t < 0 or g < .02: continue
        if kind == 2: put(tone(2090 * R.uniform(.995, 1.005), .7, 7, ((1, 1), (1.51, .5), (2.7, .3))), AT[k] + t, .035 * g, .1, .5); continue
        n = 5200; w = R.normal(0, 1, n) * np.exp(-np.arange(n) / 700); lo, hi = ((160, 700) if k == 'lake' else (500, 2600)) if kind else (200, 900); put(band(w, lo, hi), AT[k] + t, (.3 if k == 'lake' else .13) * g, 0, .15); put(tone(120 if k != 'lake' else 175, .09, 45), AT[k] + t, .12 * g, 0, .1)
n = int(1.7 * SR); ir = band(R.normal(0, 1, (n, 2)), 200, 6000) * np.exp(-np.arange(n) / SR * 3.6)[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
mix = dry[:N] + fftconvolve(wet, ir, axes=0)[:N] * .8; mix *= env([(0, 0), (.5, 1), (28.2, 1), (29.95, 0), (30, 0)])[:, None]; mix = np.tanh(mix / np.abs(mix).max() * 1.5) ; mix *= .84 / np.abs(mix).max()
with wave.open(dst, 'wb') as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
for k, l in SHOTS: a = mix[int(AT[k] * SR):int((AT[k] + l) * SR)]; print(k, 'rms %.1f dB' % (20 * np.log10(np.sqrt((a ** 2).mean()))))
