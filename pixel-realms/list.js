// id, name, page colour, darker colour, accent, width, height: each page colour comes from the scene's own palette
const LEGENDS = [
  ['siege', 'The night the dragon came to Saltmere', '#142044', '#0c1430', '#ffa830'],
  ['stag', 'The stag that carries the autumn', '#5c1c34', '#38203c', '#fcc878'],
  ['titan', 'The mountain that woke up', '#1a3040', '#10282c', '#d4dc7c'],
  ['skyport', 'The harbour above the clouds', '#2c4c90', '#14385c', '#ffcc94'],
  ['undercity', 'The hall where the gold still runs', '#38182c', '#180c18', '#ffb438'],
  ['whale', 'The whale that brings the rain', '#48387e', '#2c2a68', '#fcd098'],
  ['market', 'The night the lanterns are let go', '#1e2458', '#141840', '#ffd878'],
  ['phoenix', 'The bird that burned the winter down', '#10244c', '#0a1638', '#ffcc50'],
].map(r => [...r, 640, 360]);
const REALMS = [
  ['keep', 'The dragon at Harrow Keep', '#43265c', '#2a1b47', '#ffb27a'],
  ['turtle', 'The town that walks', '#3e4a80', '#2b3464', '#fcd9a0'],
  ['isles', 'Islands the wind forgot', '#1b549f', '#143f7c', '#ffd8d8'],
  ['kraken', 'The ship the deep wanted', '#163844', '#0c2430', '#ffac80'],
  ['mushrooms', 'Where the forest keeps its lamps', '#0e4450', '#0a2a3e', '#ffc868'],
  ['falls', 'The city under the waterfalls', '#1a5668', '#14384c', '#ffe070'],
  ['library', 'The library with no last page', '#4c3448', '#2c1e30', '#f8d488'],
  ['moon', 'The tower that keeps the moon', '#182a66', '#101a44', '#ffd870'],
  ['citadel', 'The black citadel', '#4c121a', '#220a14', '#fcb030'],
  ['inn', 'The inn at the end of the pass', '#1f3176', '#141c4c', '#90e0a0'],
  ['sword', 'The sword no one could lift', '#1c4a38', '#10302c', '#e8ec80'],
  ['bones', 'Where the last dragon lay down', '#2c5476', '#1b3a55', '#ffe2a0'],
].map(r => [...r, 480, 270]);
