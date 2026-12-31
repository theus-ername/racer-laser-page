// The thread that works out the rounds of the laser during a race.
import { Rounds } from './laser-tour.js';
const rounds = new Rounds();
onmessage = ({ data: m }) => { const t0 = performance.now(), { out, lines, offered, dwell, dark, groups, selected, step, lit } = rounds.next(m.strokes, m); postMessage({ n: m.n, sweep: { out, lines, offered, dwell, dark, groups, step, lit, selected, ms: performance.now() - t0 } }, []); };
