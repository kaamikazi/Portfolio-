// joins the three source files into pixel-cover.js, the one file a site needs:  node covers/build.js
const fs = require('fs'), r = f => fs.readFileSync(__dirname + '/' + f, 'utf8'), art = (r('engine.js') + r('scenes.js')).replace(/^\s*\/\/.*\n/gm, '');
fs.writeFileSync(__dirname + '/pixel-cover.js', `/* Pixel covers. Use: <script src="pixel-cover.js" defer></script> <pixel-cover minutes="3">Your title</pixel-cover> */\n(() => {\nconst ART = () => {\n${art}\nreturn { Px, COVERS };\n};\nconst { Px, COVERS } = ART(), SOURCE = 'const { Px, COVERS } = (' + ART + ')()';\n${r('element.js')}\n})();\n`);
console.log((fs.statSync(__dirname + '/pixel-cover.js').size / 1024).toFixed(0) + ' KB');
