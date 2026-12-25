/* node render.js <film> <folder for frames> [from] [to] [passes] [width]   draws frames; anything already drawn is skipped.
   node render.js <film> <folder> still 0,96,200 [passes] [width]           a few single frames to look at. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [, , film, dir, a = '0', b = '', sub = '4', w = '1920'] = process.argv, root = path.join(__dirname, '..'), W = +w, H = Math.round(W * 9 / 16); fs.mkdirSync(dir, { recursive: true });
const srv = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u === '/films3d/x.html') { r.setHeader('content-type', 'text/html'); return r.end('<body></body>'); } const p = path.join(root, path.normalize(u)); if (!p.startsWith(root) || !fs.existsSync(p)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', p.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); r.end(fs.readFileSync(p)); }).listen(0, async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await br.newPage(); let bad = 0;
  pg.on('console', m => { const t = m.text(); if (!t.includes('GL Driver')) console.log(t.slice(0, 1500)); if (m.type() === 'error' && !t.includes('404')) bad = 1; }); pg.on('pageerror', e => { console.log('ERROR', e.stack.slice(0, 1200)); bad = 1; });
  try {
    await pg.goto(`http://localhost:${srv.address().port}/films3d/x.html`); let t0 = Date.now();
    const N = await pg.evaluate(async ([film, W, H, sub]) => { const { Film } = await import('./film.js'); window.F = new Film(W, H, sub); return F.load(film); }, [film, W, H, +sub]); console.log('built in', Date.now() - t0, 'ms,', N, 'frames');
    const list = a === 'still' ? b.split(',').map(Number) : Array.from({ length: (+b || N + 24) - +a }, (_, i) => +a + i);
    for (const i of list) { const f = path.join(dir, (a === 'still' ? 's' : 'f') + String(i).padStart(4, '0') + '.jpg'); if (a !== 'still' && fs.existsSync(f)) continue; t0 = Date.now(); const d = await pg.evaluate(i => F.shot(i), i); fs.writeFileSync(f + '.part', Buffer.from(d.split(',')[1], 'base64')); fs.renameSync(f + '.part', f); if (a === 'still' || i % 12 === 0) console.log(i, Date.now() - t0, 'ms'); if (bad) break; }
  } catch (e) { console.log('FAILED', e.message.slice(0, 1200)); bad = 1; }
  await br.close(); srv.close(); process.exit(bad);
});
