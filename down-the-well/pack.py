# Run after bake.js: packs the pictures of every land smaller without changing a single dot, and gives the small things
# that every land needs (things.js) their own file, so the farm can open before the valley has arrived.
import re, base64, io, os
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
D = os.path.dirname(os.path.abspath(__file__)) + '/'
def one(a):
    im = Image.open(io.BytesIO(base64.b64decode(a))); o = io.BytesIO(); im.save(o, 'WEBP', lossless=True, quality=100, method=6, exact=True); w = o.getvalue()
    assert Image.open(io.BytesIO(w)).convert(im.mode).tobytes() == im.tobytes(); return base64.b64encode(w).decode()
if __name__ == '__main__':
    for n in ['valley', 'home', 'snow', 'ice', 'sea']:
        s = open(D + n + '.js').read(); P = re.findall(r'data:image/png;base64,([A-Za-z0-9+/=]+)', s)
        if P:
            with ProcessPoolExecutor(4) as x:
                for p, r in zip(P, x.map(one, P)): s = s.replace('data:image/png;base64,' + p, 'data:image/webp;base64,' + r)
        if n == 'valley' and 'WORLD.info' in s:
            i, j = s.index('WORLD.info'), s.index('WORLD.valley ='); open(D + 'things.js', 'w').write('// Made by bake.js and pack.py: the light, and the things that can be moved (pa, pb).\nwindow.WORLD ||= {};\n' + s[i:j])
            s = '// Made by bake.js and pack.py: depth, material, sun and direction of the valley.\nwindow.WORLD ||= {};\n' + s[j:]
        open(D + n + '.js', 'w').write(s); print(n, round(len(s) / 1e6, 2), 'MB')
