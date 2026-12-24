#!/usr/bin/env node
/* Export the worlds as seamless 60-second MP4 loops. Needs Node, ffmpeg and Playwright with Chromium.
   node render.js                 every world, into ./loops, plus ./stills and ./thumbs
   node render.js keep moon       just these
   Options: --out=DIR --fps=15 --secs=60 --crf=24 --jobs=3 --stills   (--stills: pictures only)
   Finished files are skipped. */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { chromium } = require('playwright');
const args = process.argv.slice(2), want = args.filter(a => !a.startsWith('--')), opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const out = opt('out', path.join(__dirname, 'loops')), fps = +opt('fps', 15), secs = +opt('secs', 60), crf = opt('crf', 24), jobs = +opt('jobs', 3), stillsOnly = args.includes('--stills'), span = +opt('span', 1);
const src = ['paint.js', 'glsl.js', 'parts.js', ...fs.readdirSync(__dirname).filter(f => /^worlds-\d+\.js$/.test(f)).sort()].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const ff = (a, buf) => new Promise((ok, no) => { const p = spawn('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: ['pipe', 'inherit', 'inherit'] }); p.on('close', c => c ? no(Error('ffmpeg ' + c)) : ok()); p.stdin.on('error', () => {}); if (buf) p.stdin.end(buf); else ok.p = p; if (!buf) ff.last = p; });
(async () => {
  for (const d of [out, 'stills', 'thumbs']) fs.mkdirSync(path.resolve(__dirname, d), { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async () => { const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.setContent('<body></body>'); await p.addScriptTag({ content: src + `
    self.setup=id=>{const w=WORLDS.find(w=>w.id===id),dr=w.make(),l=layer(),fs=[];for(const s of w.at??[.1,.45,.8]){dr(l,s);fs.push(new Uint8ClampedArray(small(l)[2].data))}const pal=palette(fs,w.k??72,w.care);self.frame=t=>{dr(l,t);return reduce(l,pal,w.dz??5).toDataURL('image/png').split(',')[1]};self.diff=()=>{const a=(frame(0),small(l)[2].data.slice()),b=(frame(1),small(l)[2].data.slice()),c=(frame(1-1/900),small(l)[2].data.slice()),e=(frame(1/900),small(l)[2].data.slice());const m=(x,y)=>{let s=0;for(let i=0;i<x.length;i++)s+=Math.abs(x[i]-y[i]);return +(s/x.length).toFixed(2)};return{ends:m(a,b),lastStep:m(c,a),firstStep:m(a,e)}}}` }); return p; };
  const p0 = await open(), all = await p0.evaluate(() => WORLDS.map(({ id, name }) => ({ id, name }))); await p0.close();
  if (!want.length) fs.writeFileSync(path.join(__dirname, 'list.js'), 'const WORLDS=' + JSON.stringify(all) + ';\n');
  const todo = all.filter(w => !want.length || want.includes(w.id));
  const one = async ({ id }) => { const file = path.join(out, id + '.mp4'), p = await open(); await p.evaluate(id => setup(id), id);
    if (args.includes('--check')) console.log(id, JSON.stringify(await p.evaluate(() => diff())));
    const s = Buffer.from(await p.evaluate(t => frame(t), .12), 'base64');
    await ff(['-f', 'png_pipe', '-i', '-', '-vf', 'scale=1280:720:flags=neighbor', '-c:v', 'libwebp', '-lossless', 1, path.join(__dirname, 'stills', id + '.webp')], s); await ff(['-f', 'png_pipe', '-i', '-', '-c:v', 'libwebp', '-quality', 86, path.join(__dirname, 'thumbs', id + '.webp')], s);
    if (!stillsOnly && !fs.existsSync(file)) { const part = file.replace('.mp4', '.part.mp4'), n = fps * secs, t0 = Date.now(), end = ff(['-f', 'png_pipe', '-framerate', fps, '-i', '-', '-vf', 'scale=1920:1080:flags=neighbor', '-c:v', 'libx264', '-preset', 'medium', '-tune', 'animation', '-crf', crf, '-g', fps * 10, '-threads', 1, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', part]), w = ff.last.stdin;
      const k = 6; for (let f = 0; f < n * span; f += k) { const a = await p.evaluate(ts => ts.map(t => frame(t)), Array.from({ length: Math.min(k, n * span - f) }, (_, i) => (f + i) / n)); for (const x of a) if (!w.write(Buffer.from(x, 'base64'))) await new Promise(r => w.once('drain', r)); }
      w.end(); await end; fs.renameSync(part, file); console.log(id, (fs.statSync(file).size / 1e6).toFixed(1) + ' MB', ((Date.now() - t0) / 1000 | 0) + 's'); }
    await p.close(); };
  await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) await one(todo.shift()); })); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
