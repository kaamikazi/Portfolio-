// Remembering the game. A save is one string: it is kept in this browser at once, and now and then in the player's own
// private corner of the page's store, so that a game begun on one device goes on on another. The newest one wins.
'use strict';
const Save = (() => {
  const KEY = 'down-the-well/save', PART = 180000; let cloud = null, last = '', sending = false, waiting = null, slot = 0, sentAt = 0;
  // long rows of whole numbers that hardly change: only the steps between neighbours are written, and a run of equal ones as its length
  const pack = (n, at) => { let s = '', b = []; const put = v => { while (v > 127) { b.push(v & 127 | 128); v >>>= 7; } b.push(v); if (b.length > 8000) { s += String.fromCharCode(...b.splice(0, 7998)); } }; let p = 0, run = 0; for (let i = 0; i < n; i++) { const v = at(i), d = v - p; if (!d) { run++; continue; } if (run) { put(0); put(run); run = 0; } put(d > 0 ? d * 2 : -d * 2 - 1); p = v; } if (run) { put(0); put(run); } return btoa(s + String.fromCharCode(...b)); };
  const unpack = (text, n, set) => { const s = atob(text); let k = 0, i = 0, p = 0; const get = () => { let v = 0, m = 0, c; do { c = s.charCodeAt(k++); v |= (c & 127) << m; m += 7; } while (c & 128); return v >>> 0; }; while (k < s.length && i < n) { const v = get(); if (v) { p += v & 1 ? -(v + 1) / 2 : v / 2; set(i++, p); } else for (let r = get(); r-- && i < n;) set(i++, p); } if (i !== n) throw new Error('the save is not whole'); };
  const local = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  // "when|what": the time first, so that two saves can be compared without reading them
  const when = s => +s.slice(0, s.indexOf('|')) || 0, read = s => { try { const o = JSON.parse(s.slice(s.indexOf('|') + 1)); return o && o.v === 1 ? o : null; } catch { return null; } };
  const send = async () => { if (!cloud || sending || !waiting) return; const s = waiting; waiting = null; sending = true; try { const n = Math.ceil(s.length / PART), to = 1 - slot; for (let i = 0; i < n; i++) await cloud.doc(`part-${to}-${i}`).set({ text: s.slice(i * PART, (i + 1) * PART) }); /* this one last: until it is written the old save stands */ await cloud.doc('save').set({ slot: to, parts: n, at: when(s), length: s.length }); slot = to; sentAt = Date.now(); } catch (e) { if (e?.code === 'invalid_argument' || e?.code === 'revoked' || e?.code === 'not_granted') cloud = null; } sending = false; };
  const S = {
    pack, unpack, get latest() { return last ? read(last) : null; }, get at() { return when(last); },
    // hurry: the page may be closing
    put(o, hurry) { const s = Date.now() + '|' + JSON.stringify(o); last = s; let ok = true; try { localStorage.setItem(KEY, s); } catch { ok = false; } waiting = s; if (hurry || Date.now() - sentAt > 45000) send(); return ok || !!cloud; },
    clear() { last = ''; waiting = null; try { localStorage.removeItem(KEY); } catch {} cloud?.doc('save').set({ slot, parts: 0, at: Date.now(), length: 0 }).catch(() => {}); },
    // looks for a newer save from another device; tell is called if there is one
    async find(tell) { last = local(); try { const [db, user] = await Promise.all([self.claude?.use?.('db'), self.claude?.use?.('user')]), id = await user?.id(); if (!db || !id) return; const mine = db.collection('data/users/' + id), m = await mine.doc('save').get(); if (m.exists) { const { slot: k, parts, at, length } = m.data(); slot = k; if (at > when(last) && parts) { const all = await Promise.all(Array.from({ length: parts }, (_, i) => mine.doc(`part-${k}-${i}`).get())), s = all.map(d => d.data()?.text || '').join(''); if (s.length === length && read(s) && at > when(last)) { last = s; try { localStorage.setItem(KEY, s); } catch {} tell(); } } else if (at > when(last) && !parts && last) { last = ''; try { localStorage.removeItem(KEY); } catch {} tell(); } } cloud = mine; if (waiting) send(); } catch { /* this browser's own save still works */ } } };
  return S;
})();
if (typeof module !== 'undefined') module.exports = Save;
