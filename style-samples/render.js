/* node render.js [ids...]  ->  <id>.webp, 1600 x 900 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const src = ['lib', 'a', 'b', 'c'].map(f => fs.readFileSync(path.join(__dirname, f + '.js'), 'utf8')).join('\n');
(async () => { const b = await chromium.launch(), ids = process.argv.slice(2);
  await Promise.all(ids.map(async id => { const p = await b.newPage(), T = Date.now(); p.on('pageerror', e => console.log(id, e.message)); try { await p.addScriptTag({ content: src }); const u = await p.evaluate(id => { const g = layer(); STYLES[id](g); return g.canvas.toDataURL('image/webp', .92); }, id); fs.writeFileSync(path.join(__dirname, id + '.webp'), Buffer.from(u.split(',')[1], 'base64')); console.log(id, Date.now() - T, 'ms', fs.statSync(path.join(__dirname, id + '.webp')).size); } catch (e) { console.log(id, 'FAILED', e.message.slice(0, 300)); } })); await b.close(); })();
