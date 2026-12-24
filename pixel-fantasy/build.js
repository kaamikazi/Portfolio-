#!/usr/bin/env node
/* Joins the engine, kits and scenes into one file, fantasy-scenes.js, that works in a browser and in Node. */
globalThis.self = globalThis;
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const parts = ['engine.js', 'kit.js', 'anime.js', 'world.js', ...fs.readdirSync(__dirname).filter(f => /^scenes-\d+\.js$/.test(f)).sort()];
const tail = `
const SETS = { isekai: 'Another world', classic: 'Old kingdoms' };
// the first set tells one story, so it has its own order
const ORDER = 'door arrive status slimes guild shop party camp elf airship summon throne duel'.split(' '), rank = s => ORDER.includes(s.id) ? ORDER.indexOf(s.id) : 99;
SCENES.sort((a, b) => rank(a) - rank(b));
self.FantasyScenes = { W, H, FPS: Px.FPS, SECS: Px.SECS, sets: SETS, list: SCENES.map(({ id, set, name }) => ({ id, set, name })),
  // renderer(id) returns t => Uint32Array of W x H pixels, for t from 0 up to 1
  renderer(id) { const draw = SCENES.find(s => s.id === id).make(), buf = new Uint32Array(N); return t => { Px.O = buf; buf.fill(0xff000000); draw(fr(t)); return buf; }; } };`;
fs.writeFileSync(path.join(__dirname, 'fantasy-scenes.js'), `/* Built by build.js from engine.js, kit.js, anime.js, world.js and scenes-*.js. Edit those, not this. */\n(() => {\n'use strict';\n${parts.map(rd).join('\n')}${tail}\n})();\n`);
console.log(parts.length, 'parts,', fs.statSync(path.join(__dirname, 'fantasy-scenes.js')).size, 'bytes');
require('./fantasy-scenes.js');
fs.writeFileSync(path.join(__dirname, 'list.js'), 'const SCENES = ' + JSON.stringify(globalThis.FantasyScenes.list).replace(/\},/g, '},\n') + ';\n');
