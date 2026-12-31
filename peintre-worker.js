// Prepares the strokes of the pictures for every thread that draws: once, in the order the race meets them, beside the game and never in its way.
import { Motifs, both, heaven } from './motifs.js';
const ports = [], kept = []; let D = null, road = null, wake_ = null; const say = m => { kept.push(m); for (const p of ports) p.postMessage(m); }, breathe = () => new Promise(r => setTimeout(r));
onmessage = ({ data: m }) => {
  if (m.t === 'port') { ports.push(m.port); for (const k of kept) m.port.postMessage(k); return; } // a thread hired late gets all that is already done
  if (m.t === 'road') { road = m.road; wake_?.(); return; } // which faces are road: known once the first thread has read the track
  if (m.t === 'track') { D = m; work(); }
};
async function work() {
  const { decor: d, outline } = D, M = new Motifs(d, null), order = M.order(outline); if (d.sky) say({ dome: heaven(d.sky) });
  for (const i of order) { if (road) break; d.skins.list[d.skins.skin[i]].motifs; await breathe(); } if (!road) await new Promise(r => { wake_ = r; }); M.road = road;
  let last = performance.now(); for (const i of order) { const l = M.lay(i); if (l.length) say({ i, laid: both(l) }); if (performance.now() - last > 12) { await breathe(); last = performance.now(); } } D = null; postMessage({ done: true });
}
