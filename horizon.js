// What surrounds the track, drawn for this project: ridges far away that slide against each other, a few things in the sky, nothing on the track itself.
// Never part of the race.
import { add, sub, unit, cross, len } from './debris.js';
const TAU = Math.PI * 2, hash = n => { const s = Math.sin(n * 91.7 + 47.3) * 24634.6345; return s - Math.floor(s); }, wave = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i + k * 31.7) * (1 - u) + hash(i + 1 + k * 31.7) * u; };
const loop = (a, n, k) => { const x = a / TAU * n, i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f), h = j => hash((j % n + n) % n + k * 31.7); return h(i) * (1 - u) + h(i + 1) * u; }; // the same, closed around the horizon
// Skylines, height from 0 to 1 for a direction. In the order of the game's planets; the shapes are inventions, only the kind of ground is respected.
const SKY = [
  { name: 'désert', steps: 150, line: (a, k) => { const m = loop(a, 13, k); return m > .52 ? .5 + .22 * Math.round(loop(a, 40, k + 3) * 2) / 2 : .14 + .16 * loop(a, 26, k + 5); }, disc: [[.9, .34, .030], [1.06, .27, .019]], cloud: 0 }, // flat-topped rocks, dunes, two suns
  { name: 'glace', steps: 130, line: (a, k) => { const m = 1 - Math.abs(loop(a, 21, k) * 2 - 1); return .16 + .84 * m * m; }, disc: [[2.2, .3, .045]], cloud: 3 }, // sharp peaks
  { name: 'océan', steps: 170, line: (a, k) => { const m = loop(a, 34, k), t = Math.floor(a / TAU * 90); return m > .74 && t % 3 === 0 ? .3 + .55 * hash(t + k) : .03; }, disc: [[4.1, .22, .06]], cloud: 5 }, // a flat sea and a few towers
  { name: 'cité suspendue', steps: 200, line: (a, k) => { const t = Math.floor(a / TAU * 74); return hash(t + k * 9) > .55 ? .2 + .7 * hash(t * 3 + k) : .06; }, disc: [[1.7, .42, .075]], cloud: 6 }, // blocks standing in the mist
  { name: 'jungle', steps: 150, line: (a, k) => { const v = Math.max(0, 1 - Math.abs(((a + k) % TAU) - 2.6) * 2.4); return Math.max(.18 + .2 * Math.abs(Math.sin(a * 23 + k * 5)) + .12 * loop(a, 30, k), v > .82 ? .8 : v); }, disc: [[5.2, .36, .035]], cloud: 3 }, // round canopy, one cut volcano
  { name: 'mine', steps: 170, line: (a, k) => { const t = Math.floor(a / TAU * 60), c = hash(t * 7 + k) > .82; return c ? .35 + .5 * hash(t + k) : .1 + .32 * Math.abs(loop(a, 17, k) * 2 - 1); }, disc: [[3.3, .3, .028]], cloud: 4 }, // slag heaps and chimneys
  { name: 'astéroïde', steps: 150, line: (a, k) => .08 + .5 * loop(a, 46, k) ** 2 + .3 * loop(a, 9, k + 4), disc: [[.4, .5, .11], [3.7, .24, .03]], cloud: 0, stars: 46 }, // broken rock under stars
  { name: 'plaine', steps: 130, line: (a, k) => { const t = a / TAU * 38, f = t - Math.floor(t); return .16 + .2 * loop(a, 12, k) + (hash(Math.floor(t) + k * 3) > .7 && f > .25 && f < .75 ? .3 : 0); }, disc: [[2.8, .4, .034]], cloud: 5 }, // rolling ground, wide trees
];
const lift = (c, to = .62) => { const m = Math.max(...c, .02), k = Math.max(1, to / m), g = (c[0] + c[1] + c[2]) / 3; return c.map(v => Math.min(1, (g + (v - g) * 1.25) * k)); };
// What of all that is seen from here: a ridge hides the ridges behind it, and the sky stands behind them all. By direction, nearest first.
export function skyline({ far, sky }, eye) {
  const N = 2400, top = new Float32Array(N).fill(-9), next = new Float32Array(N), bin = a => ((Math.floor(a / TAU * N) % N) + N) % N, look = p => { const l = Math.hypot(p[0], p[1]); return [Math.atan2(p[1], p[0]), Math.atan2(p[2], l)]; };
  const pass = (lines, at, fills) => lines.flatMap(l => { next.set(top); const out = []; let run = null; const flush = () => { if (run?.length > 1) out.push({ ...l, p: run }); run = null; };
    for (let i = 1; i < l.p.length; i++) { const A = l.p[i - 1], B = l.p[i], [a0, e0] = look(at(A)), [a1, e1] = look(at(B)); let d = a1 - a0; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; const n = Math.max(1, Math.ceil(Math.abs(d) / TAU * N * 1.5)); let from = -1; for (let k = 0; k < n; k++) { const u = (k + .5) / n, b = bin(a0 + d * u), e = e0 + (e1 - e0) * u; if (fills && e > next[b]) next[b] = e; if (e >= top[b]) { if (from < 0) from = k / n; } else { if (from >= 0) { put(from, k / n); from = -1; } flush(); } } if (from >= 0) put(from, 1); function put(u, v) { const p = t => t <= 0 ? A : t >= 1 ? B : A.map((x, c) => x + (B[c] - x) * t); if (!run) run = [p(u)]; run.push(p(v)); if (v < 1) flush(); } }
    flush(); if (fills) top.set(next); return out; });
  return { far: pass(far, p => sub(p, eye), true), sky: pass(sky, p => p, false) };
}
export function landscape({ outline: o, count, planet = 0, air = {}, seed = 5 }) {
  const P = SKY[planet] || SKY[0], base = lift(air.sky || air.fog || [.4, .5, .6]), far = [], sky = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], o[i * 12 + k]); hi[k] = Math.max(hi[k], o[i * 12 + k]); }
  const C = lo.map((v, k) => (v + hi[k]) / 2), size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2, floor = lo[2] + (hi[2] - lo[2]) * .3;
  [[4200, 760, .62], [9500, 1750, .42], [21000, 3900, .27]].forEach(([out, high, w], layer) => { const p = [], R = size + out; for (let i = 0; i <= P.steps; i++) { const a = i / P.steps * TAU, h = P.line(a, layer * 7 + seed) * high; p.push([C[0] + Math.cos(a) * R, C[1] + Math.sin(a) * R, floor + h - 40]); }
    const slim = [p[0]]; for (let i = 1; i < p.length - 1; i++) { const A = slim.at(-1), dz = Math.abs(p[i][2] - A[2]) + Math.abs(p[i + 1][2] - p[i][2]); if (dz > high * .02 || i % 5 === 0) slim.push(p[i]); } slim.push(p.at(-1)); far.push({ p: slim, c: base.map(v => v * (1 - .12 * layer)), w, k: 3 }); });
  const dir = (a, e) => [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]; for (const [a, e, r] of P.disc) { const d = dir(a + seed, e), s = unit(cross(d, [0, 0, 1])), u = cross(s, d); sky.push({ p: Array.from({ length: 25 }, (_, i) => add(add(d, s, Math.cos(i / 24 * TAU) * r), u, Math.sin(i / 24 * TAU) * r)), c: lift(base, .8), w: .55, k: 3 }); if (r > .05) sky.push({ p: Array.from({ length: 13 }, (_, i) => add(add(d, s, Math.cos(i / 12 * Math.PI) * r * 1.6), u, (Math.sin(i / 12 * Math.PI) * -.35 + .1) * r)), c: base, w: .35, k: 3 }); }
  for (let i = 0; i < P.cloud; i++) { const a = hash(i + seed) * TAU, e = .17 + .3 * hash(i * 3 + 1), l = .1 + .16 * hash(i * 5 + 2); sky.push({ p: Array.from({ length: 6 }, (_, k) => dir(a + l * (k / 5 - .5), e + .012 * Math.sin(k * 1.3 + i))), c: base, w: .26, k: 3 }); if (i % 2) sky.push({ p: [dir(a - l * .2, e - .025), dir(a + l * .36, e - .022)], c: base, w: .2, k: 3 }); }
  for (let i = 0; i < (P.stars || 0); i++) { const a = hash(i * 1.7) * TAU, e = .1 + 1.1 * hash(i * 2.9 + 4), s = .0022; sky.push({ p: [dir(a - s, e), dir(a + s, e)], c: [.8, .84, .95], w: .3 + .4 * hash(i), k: 3 }); }
  return { name: P.name, far, sky };
}
