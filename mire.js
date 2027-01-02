// The test chart: one sweep that says how fast the mirrors of a projector are.
// Two rows of the same dashes, one drawn to the right, the other to the left, at an even speed. Mirrors that are late push each row its own way: the dashes no longer stand under one another, and by how much tells how late they are.
// « Anticiper les miroirs » corrects it as it does the race: moved until the two rows line up, it is set to the true mirrors. Below, a square, a triangle and a circle, at the speed of the race, to see the corners.
import { lag } from './miroirs.js';
export const POINTS = 500, RATE = 20000, PERIOD = .36, PACE = .02, ROWS = [.44, .3]; // length of a dash and its gap; way for each point along the rows; height of the rows
const FIRST = -.72, DASHES = 4, RUN = .14; // RUN: way in the dark before the first dash and after the last, for the mirrors to get up to speed
export function chart() {
  const P = [], put = (x, y, c) => P.push(x, y, ...c), no = [0, 0, 0], white = [1, 1, 1]; let at = null;
  const go = (x, y, rest = 5) => { if (at) { const d = Math.hypot(x - at[0], y - at[1]), t = Math.max(3, Math.ceil(13 * Math.sqrt(d))); for (let k = 1; k <= t; k++) { const u = k / t, q = u * u * (3 - 2 * u); put(at[0] + (x - at[0]) * q, at[1] + (y - at[1]) * q, no); } } for (let k = 0; k < rest; k++) put(x, y, no); at = [x, y]; };
  const row = (y, way) => { const a = way > 0 ? FIRST - RUN : FIRST + DASHES * PERIOD - PERIOD / 2 + RUN, n = Math.round((DASHES * PERIOD - PERIOD / 2 + 2 * RUN) / PACE); go(a, y, 2); for (let k = 1; k <= n; k++) { const x = a + way * k * PACE, q = (x - FIRST) / PERIOD; put(x, y, q > -1e-6 && q < DASHES && q - Math.floor(q + 1e-6) < .5 + 1e-6 ? white : no); } at = [a + way * n * PACE, y]; };
  const shape = (pts, c, hold = 2) => { go(...pts[0]); put(...pts[0], c); for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .034)); for (let m = 1; m <= k; m++) put(a[0] + (b[0] - a[0]) * m / k, a[1] + (b[1] - a[1]) * m / k, c); if (i < pts.length - 1) for (let m = 0; m < hold; m++) put(...b, c); } at = pts.at(-1); };
  row(ROWS[0], 1); row(ROWS[1], -1);
  shape([[-.66, .06], [-.3, .06], [-.3, -.3], [-.66, -.3], [-.66, .06]], [1, .15, .1]); shape([[-.18, -.3], [0, .06], [.18, -.3], [-.18, -.3]], [.1, 1, .2]); shape(Array.from({ length: 37 }, (_, k) => [.48 - .18 * Math.cos(k / 36 * 2 * Math.PI), -.12 + .18 * Math.sin(k / 36 * 2 * Math.PI)]), [.2, .45, 1], 0);
  const used = P.length / 5; if (used > POINTS - 12) throw new Error('La mire dépasse son budget de points : ' + used); const end = at, home = [P[0], P[1]]; for (let k = 1, t = POINTS - used; k <= t; k++) { const u = Math.min(1, k / (t - 4)), q = u * u * (3 - 2 * u); put(end[0] + (home[0] - end[0]) * q, end[1] + (home[1] - end[1]) * q, no); }
  return Float32Array.from(P);
}
// From a photograph taken without any correction. shift: how far the dashes of the upper row stand ahead of those of the lower one, in its own way, over the length of a dash and its gap. Answers the speed of the mirrors, in Hz.
// Late mirrors leave the light behind the place it was meant for: to the left on the upper row, to the right on the lower one.
export const speedOf = shift => { const late = Math.abs(shift) * PERIOD / 2 / (PACE * RATE); return late > 0 ? lag(1) / late : Infinity; };
