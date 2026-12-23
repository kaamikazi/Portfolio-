#!/usr/bin/env node
/* Joins engine, kit and scenes into one file, mosque-scenes.js, that works in a browser and in Node. */
globalThis.self = globalThis;
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const parts = ['engine.js', 'kit.js', ...fs.readdirSync(__dirname).filter(f => /^scenes-\d+\.js$/.test(f)).sort()];
const tail = `
const SETS = { prayer: 'Prayer', world: 'Mosques of the world', life: 'Every day', ramadan: 'Ramadan and Eid', wonder: 'Wondering' };
self.MosqueScenes = { W, H, FPS: Px.FPS, SECS: Px.SECS, sets: SETS, list: SCENES.map(({ id, set, name }) => ({ id, set, name })),
  // renderer(id) returns t => Uint32Array of W x H pixels, for t from 0 up to 1
  renderer(id) { const draw = SCENES.find(s => s.id === id).make(), buf = new Uint32Array(N); return t => { Px.O = buf; buf.fill(0xff000000); draw(fr(t)); return buf; }; } };`;
fs.writeFileSync(path.join(__dirname, 'mosque-scenes.js'), `/* Built by build.js from engine.js, kit.js and scenes-*.js. Edit those, not this. */\n(() => {\n'use strict';\n${parts.map(rd).join('\n')}${tail}\n})();\n`);
console.log(parts.length, 'parts,', fs.statSync(path.join(__dirname, 'mosque-scenes.js')).size, 'bytes');
require('./mosque-scenes.js');
fs.writeFileSync(path.join(__dirname, 'list.js'), 'const SCENES = ' + JSON.stringify(globalThis.MosqueScenes.list).replace(/\},/g, '},\n') + ';\n');
