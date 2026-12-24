// paints frames away from the page, so scrolling stays smooth on phones
importScripts('engine.js', 'beasts.js', 'build.js', 'realms-1.js', 'realms-2.js', 'realms-3.js', 'realms-4.js');
let id = '', draw = null;
onmessage = ({ data }) => { if (data.id !== id) { id = data.id; draw = Px.renderer(id); } const f = draw(data.t); postMessage({ id, buf: f.buffer }, [f.buffer]); };
postMessage({ ready: true });
