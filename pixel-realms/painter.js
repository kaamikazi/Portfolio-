// paints frames away from the page, so scrolling stays smooth on phones. painter.js?large paints the 640 x 360 scenes
const big = location.search === '?large';
if (big) globalThis.PX_SIZE = [640, 360];
importScripts('engine.js', 'beasts.js', 'build.js', ...(big ? ['craft.js', 'legends-1.js', 'legends-2.js', 'legends-3.js', 'folk.js', 'home.js', 'life-1.js', 'life-2.js', 'life-3.js', 'life-4.js'] : ['realms-1.js', 'realms-2.js', 'realms-3.js', 'realms-4.js']));
let id = '', draw = null;
onmessage = ({ data }) => { if (data.id !== id) { id = data.id; draw = Px.renderer(id); } const f = draw(data.t); postMessage({ id, buf: f.buffer }, [f.buffer]); };
postMessage({ ready: true });
