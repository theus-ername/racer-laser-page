// The next way through, as one sign for the laser: a single line up one side, over the top and down the other, or its two walls where the sky is open.
// Rebuilt from the section the game has there (travers.js), once, in the world: the eye may dim it, never move it.
import { thin } from './contours.js';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export function portal(s) { // -> { lines: [[world points]], size }
  if (s.portal !== undefined) return s.portal; const S = cross(s.f, s.up), flat = p => { const v = p.map((x, k) => x - s.x[k]); return [dot(v, S), dot(v, s.up)]; }, world = ([a, b]) => s.x.map((v, k) => v + S[k] * a + s.up[k] * b), walls = s.parts.filter(q => !q.floor).map(q => q.p.map(flat)).filter(p => p.length > 1); if (!walls.length) return s.portal = null;
  const all = walls.flat(), w = Math.max(...all.map(p => p[0])) - Math.min(...all.map(p => p[0])), h = Math.max(...all.map(p => p[1])), size = Math.max(w, h); if (!(size > 10)) return s.portal = null; let lines;
  if (s.gate) { lines = [-1, 1].map(way => walls.filter(p => p.reduce((t, q) => t + q[0], 0) * way > 0).sort((a, b) => b.length - a.length)[0]).filter(Boolean); if (lines.length < 2) return s.portal = null; lines = lines.map(p => p[0][1] <= p.at(-1)[1] ? p : [...p].reverse()); } // both from the ground up: read one way round, the two walls would be tied crosswise
  else { const mid = [all.reduce((t, p) => t + p[0], 0) / all.length, h * .45], N = 28, far = new Array(N).fill(null); // what one sees from the middle, from the left foot round to the right one
    for (const p of walls) for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (size * .02))); for (let k = 0; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], t = (Math.atan2(q[0] - mid[0], q[1] - mid[1]) / Math.PI + 1) / 2, c = Math.min(N - 1, Math.floor(t * N)), l = Math.hypot(q[0] - mid[0], q[1] - mid[1]); if (q[1] > -1 && (!far[c] || l < far[c][0])) far[c] = [l, q]; } }
    const p = far.filter(Boolean).map(f => f[1]); if (p.length < 5) return s.portal = null; lines = [p]; }
  return s.portal = { size, lines: lines.map(p => thin(p, size * .035).map(world)) };
}
