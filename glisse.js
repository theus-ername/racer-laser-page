// The game makes 60 pictures a second and the beam 40 sweeps. Each sweep gets the picture of its own moment, between two pictures of the game: every line slides from where it stood to where it stands.
import { follow } from './suite.js';
const lens = p => { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return L; };
const at = (p, L, s) => { let i = 1; while (i < p.length - 1 && L[i] < s) i++; const d = L[i] - L[i - 1], u = d > 1e-9 ? (s - L[i - 1]) / d : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u]; };
// The point of a line closest to q.
const near = (p, q) => { let e = 1e9, o = p[0]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], dx = p[i][0] - a[0], dy = p[i][1] - a[1], m = dx * dx + dy * dy || 1e-12, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / m)), x = a[0] + dx * u, y = a[1] + dy * u, d = (x - q[0]) ** 2 + (y - q[1]) ** 2; if (d < e) { e = d; o = [x, y]; } } return [o, e]; };
// Where each point of `now` stood on `then`: by its place along the line when both are the same line, else the least move that brings one onto the other (a line cut by a craft or by the edge has other ends, not another place).
export function back(then, now) {
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), a = gap(then[0], now[0]) + gap(then.at(-1), now.at(-1)), b = gap(then[0], now.at(-1)) + gap(then.at(-1), now[0]), old = b < a ? [...then].reverse() : then, A = lens(old), B = lens(now), la = A.at(-1), lb = B.at(-1);
  if (la < 1e-6 || lb < 1e-6) return null;
  if (old.length === now.length || Math.abs(Math.log(la / lb)) < .06) return old.length === now.length ? old : now.map((_, i) => at(old, A, B[i] / lb * la));
  // Slide `now` along until it lies on `then`: three rounds of closest points, one common move.
  let mx = 0, my = 0; const S = []; for (let k = 0; k <= 8; k++) S.push(at(now, B, lb * k / 8));
  for (let r = 0; r < 4; r++) { const M = S.map(q => { const p = [q[0] + mx, q[1] + my], [o, e] = near(old, p); return [o[0] - p[0], o[1] - p[1], e]; }).sort((x, y) => x[2] - y[2]).slice(0, 6); mx += M.reduce((t, m) => t + m[0], 0) / M.length; my += M.reduce((t, m) => t + m[1], 0) / M.length; }
  return now.map(p => [p[0] + mx, p[1] + my]);
}
const mid = l => { const a = [...l].sort((x, y) => x - y); return a[a.length >> 1]; };
// What moves as one body: a craft, the horizon. A line of it that seems to go its own way was taken for another one, and follows the body instead.
const body = s => /^pod\//.test(s.group || '') ? s.group : s.crest || s.group === 'loin' || s.group === 'laser-crete' ? 'horizon' : null;
// The lines of `now`, moved to the moment f between `then` (0) and `now` (1); a little beyond 1 it goes on in the same way. Fire and sparks have no path of their own: they stay as drawn.
export function between(then, now, f) {
  if (!then?.length || Math.abs(f - 1) < .02) return now;
  const k = f - 1, before = then.map(s => ({ ...s, mid: undefined })), idx = follow(now, before), moves = now.map((s, i) => { if (idx[i] < 0 || s.group === 'fx' || s.category === 'débris') return null; const o = back(before[idx[i]].p, s.p); return o && s.p.map((p, j) => [p[0] - o[j][0], p[1] - o[j][1]]); });
  const bodies = new Map(); now.forEach((s, i) => { const b = body(s); if (b && moves[i]) (bodies.get(b) || bodies.set(b, []).get(b)).push(...moves[i]); });
  for (const [b, l] of bodies) bodies.set(b, [mid(l.map(m => m[0])), mid(l.map(m => m[1]))]);
  return now.map((s, i) => { let m = moves[i]; const b = bodies.get(body(s)); if (b) { const room = .004 + .5 * Math.hypot(...b); if (!m || m.some(q => Math.hypot(q[0] - b[0], q[1] - b[1]) > room)) m = s.p.map(() => b); } if (!m || m.some(q => Math.hypot(...q) > .3)) return s;
    if (!b) { const c = [mid(m.map(q => q[0])), mid(m.map(q => q[1]))]; if (m.some(q => Math.hypot(q[0] - c[0], q[1] - c[1]) > .06 + Math.hypot(...c))) return s; } // torn apart: two different lines
    return { ...s, mid: undefined, p: s.p.map((p, j) => [p[0] + m[j][0] * k, p[1] + m[j][1] * k]) }; });
}
// The last steps of the race, each with the time it came at. The race beats evenly, the screen shows it with small tremors: the time kept is that of the even beat.
export class Film {
  constructor(step = 1000 / 60) { this.step = step; this.list = []; this.shift = null; this.seen = 0; }
  add(frame, now, dress = f => f) { // dress: what each step of the race goes through once, in its order
    const m = frame.moment, last = this.list.at(-1);
    if (m === undefined || last && m < last.m) { this.list = [{ m: m ?? 0, frame: dress(frame) }]; this.shift = null; this.x = undefined; this.seen = now; return !last || last.frame !== frame; }
    if (last?.m === m) return false;
    const gap = now - m * this.step; this.shift = this.shift === null || Math.abs(gap - this.shift) > 45 ? gap : this.shift + (gap - this.shift) * .04;
    this.list.push({ m, frame: dress(frame) }); if (this.list.length > 5) this.list.shift(); this.seen = now; return true;
  }
  // The pictures around a moment, and where it stands between them. Past the last one: half a step further at most.
  at(time) {
    const L = this.list, last = L.at(-1); if (!last) return null; if (L.length < 2 || this.shift === null) return { now: last.frame, f: 1 };
    let x = (time - this.shift) / this.step; if (this.x !== undefined && x < this.x && this.x - x < 6) x = this.x; /* time never runs backwards */ let k = 1; while (k < L.length - 1 && L[k].m < x) k++; const a = L[k - 1], b = L[k], f = Math.max(0, Math.min(1.6, (x - a.m) / (b.m - a.m))); this.x = a.m + (b.m - a.m) * f;
    return b.m - a.m > 3 ? { now: last.frame, f: 1 } : { then: a.frame, now: b.frame, f };
  }
}
