#!/usr/bin/env node
/* Draws one still per scene into ./thumbs (needs ffmpeg). Run after build.js. */
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
globalThis.self = globalThis; require('./fantasy-scenes.js');
const { list, renderer, W, H } = globalThis.FantasyScenes, AT = { keep: .02, forge: .012, slimes: .47, airship: .47 }, out = path.join(__dirname, 'thumbs');
fs.mkdirSync(out, { recursive: true });
for (const { id } of list) spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', '-frames:v', '1', '-quality', '80', path.join(out, id + '.webp')], { input: Buffer.from(renderer(id)(AT[id] ?? .12).buffer.slice(0)), stdio: ['pipe', 'inherit', 'inherit'] });
