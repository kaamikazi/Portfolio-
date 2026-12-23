#!/usr/bin/env node
/* Export scenes as seamless 60-second MP4 loops. Needs Node and ffmpeg.
   node render-loops.js                 every scene, into ./loops
   node render-loops.js shore lake-3    whole settings or single scenes
   Options: --out=DIR  --scale=3 (960x720)  --fps=15  --crf=30  --jobs=2
   Finished files are skipped, so a stopped export picks up where it left off. */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
globalThis.self = globalThis; require('./pixel-scenes.js');
const { list, renderer, W, H, SECS } = globalThis.PixelScenes;

const args = process.argv.slice(2), want = args.filter(a => !a.startsWith('--'));
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const out = opt('out', 'loops'), scale = +opt('scale', 3), fps = +opt('fps', 15), crf = opt('crf', 30), jobs = +opt('jobs', 2);
const todo = list.filter(s => !want.length || want.includes(s.family) || want.includes(s.id)).filter(s => !fs.existsSync(path.join(out, s.id + '.mp4')));
fs.mkdirSync(out, { recursive: true });

const one = id => new Promise((done, fail) => {
  const file = path.join(out, id + '.mp4'), part = path.join(out, id + '.part.mp4'), frames = fps * SECS, draw = renderer(id);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', fps, '-i', '-', '-vf', `scale=${W * scale}:${H * scale}:flags=neighbor`,
    '-c:v', 'libx264', '-preset', 'fast', '-tune', 'animation', '-crf', crf, '-g', fps * 10, '-threads', 1, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', part], { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.on('error', fail); ff.stdin.on('error', () => {});
  ff.on('close', code => { if (code) return fail(new Error(`ffmpeg failed on ${id}`)); fs.renameSync(part, file); console.log(id, (fs.statSync(file).size / 1e6).toFixed(1) + ' MB'); done(); });
  let f = 0;
  const next = () => { if (f === frames) return ff.stdin.end(); const p = draw(f++ / frames); ff.stdin.write(Buffer.from(p.buffer.slice(0)), () => setImmediate(next)); };
  next();
});
(async () => { const work = async () => { while (todo.length) await one(todo.shift().id); }; await Promise.all(Array.from({ length: jobs }, work)); })().catch(e => { console.error(e.message); process.exit(1); });
