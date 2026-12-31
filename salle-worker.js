// The room of a page opened on the web: it lives with whoever made it, on a thread of its own, so that a tab in the background keeps the race at its pace. Lines come and go by number; the page carries them (liaison.js).
import createSim from './sim.js'; import { attend } from './salle.js';
let house = null; const lines = new Map();
onmessage = ({ data: m }) => {
  if (m.t === 'house') { house = { createSim, files: m.files, print: m.print, code: m.code, rooms: new Map(), frame: 1000 / 60, most: 1 }; return; }
  if (m.t === 'open') { const ws = { readyState: 1, send(d) { if (this.readyState === 1) postMessage({ n: m.n, d }); }, close(code) { if (this.readyState !== 1) return; this.readyState = 3; postMessage({ n: m.n, bye: code || 1000 }); const l = lines.get(m.n); lines.delete(m.n); l?.gone(); } }; lines.set(m.n, attend(ws, house)); lines.get(m.n).ws = ws; return; }
  const l = lines.get(m.n); if (!l) return; if (m.t === 'gone') { l.ws.readyState = 3; lines.delete(m.n); l.gone(); } else l.take(m.d);
};
