#!/usr/bin/env node
/* Export scenes as seamless 60-second MP4 loops. Needs Node and ffmpeg.
   node build.js && node render.js     every scene, into ./loops
   node render.js isekai broom           whole sets or single scenes
   Options: --out=DIR  --scale=3 (1440x810)  --fps=15  --crf=30   --jobs=4
   Each job is its own process, so --jobs=4 suits a 4-core machine.
   Finished files are skipped, so a stopped export picks up where it left off. */
const fs = require('fs'), path = require('path'), { spawn } = require('child_process');
globalThis.self = globalThis; require('./fantasy-scenes.js');
const { list, renderer, W, H, SECS } = globalThis.FantasyScenes;

const args = process.argv.slice(2), want = args.filter(a => !a.startsWith('--'));
const opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const out = opt('out', path.join(__dirname, 'loops')), scale = +opt('scale', 3), fps = +opt('fps', 15), crf = opt('crf', 30), jobs = +opt('jobs', 4);
const todo = list.filter(s => !want.length || want.includes(s.set) || want.includes(s.id)).filter(s => !fs.existsSync(path.join(out, s.id + '.mp4')));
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
if (jobs > 1) { // hand each worker its own share of the list
  const share = Array.from({ length: jobs }, (_, i) => todo.filter((_, k) => k % jobs === i).map(s => s.id)).filter(a => a.length);
  for (const ids of share) spawn(process.execPath, [__filename, ...ids, '--jobs=1', `--out=${out}`, `--scale=${scale}`, `--fps=${fps}`, `--crf=${crf}`], { stdio: 'inherit' }).on('close', c => { if (c) process.exitCode = 1; });
} else (async () => { while (todo.length) await one(todo.shift().id); })().catch(e => { console.error(e.message); process.exit(1); });
