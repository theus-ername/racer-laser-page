// The green sheet over the starting line, turned into a sign: the time of the race in the middle, the lap on the left, the place on the right, written in light. The sheet itself is no longer there to hide anything:
// only its frame and its letters are drawn, and one sees through. It follows the gate wherever the game moves it, and reads the right way round from both sides.
import { strokes, ROWS } from './filet.js'; import { Track } from './track.js';
const GREEN = [.1, 1, .25], FAR = 1100, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], clamp = v => Math.max(0, Math.min(1, v));
export const clock = t => { const c = Math.floor(t * 100 + 1e-4), m = Math.floor(c / 6000), s = (c % 6000 / 100).toFixed(2); return m ? `${m}:${s.padStart(5, '0')}` : s; }; // 40.64, then 1:05.20
export class Board {
  constructor(decor) { // the gate is the same on every track: one flat green sheet between two engines
    this.piece = decor.pieces.find(p => { if (p.branch !== 8 || p.count !== 2) return false; const c = [0, 1, 2].map(k => (decor.ink[p.first * 4 + k] + decor.ink[p.first * 4 + 4 + k]) / 2); return c[1] > .4 && c[0] < .2 && c[2] < .2; }) || null; if (!this.piece) return; this.piece.sign = true; // decor.js no longer shows it
    const T = decor.tris, o = this.piece.first * 9; this.corners = []; for (let i = 0; i < 18; i += 3) { const p = [T[o + i], T[o + i + 1], T[o + i + 2]]; if (!this.corners.some(q => len(sub(p, q)) < .2)) this.corners.push(p); }
  }
  // Its lines in the world, for whoever stands at eye. time in seconds; lap and laps; place among racers.
  lines(eye, { time, lap, laps, place, racers }) {
    const p = this.piece; if (!p?.on || this.corners.length !== 4) return []; const m = p.now ? Track.delta(p) : null, C = this.corners.map(q => m ? [0, 1, 2].map(k => q[0] * m[k] + q[1] * m[4 + k] + q[2] * m[8 + k] + m[12 + k]) : q), mid = [0, 1, 2].map(k => C.reduce((s, q) => s + q[k] / 4, 0)), far = len(sub(mid, eye)); if (far > FAR) return [];
    const D = C.slice(1).map(q => sub(q, C[0])).sort((a, b) => len(a) - len(b)), rise = D[0][2] < 0 ? D[0].map(v => -v) : D[0], high = len(rise), U = unit(rise); let R = unit(D[1]); const wide = len(D[1]), out = cross(R, U); if (dot(out, sub(mid, eye)) > 0) R = R.map(v => -v); /* right, for this eye: up x towards it */ const at = (x, y) => [0, 1, 2].map(k => mid[k] + R[k] * x + U[k] * y);
    const w = clamp((FAR - far) / 300), L = [], put = (q, w, k = 0) => L.push({ p: q.map(([x, y]) => at(x, y)), c: GREEN, w, k, on: -1, sign: true }), X = wide / 2, Y = high / 2, say = (text, x, y, cap, w) => { const s = strokes(text), z = cap / ROWS; for (const r of s.runs) { const stop = r.length === 2 && r[0][0] === r[1][0] && r[0][1] === r[1][1]; put((stop ? [[r[0][0] - .35, r[0][1]], [r[0][0] + .35, r[0][1]]] : r).map(([a, b]) => [x + (a - s.width / 2) * z, y - b * z]), w); } }; // a full stop is a point: give it a little width
    put([[-X, Y], [X, Y]], .8 * w); put([[-X, -Y], [X, -Y]], .8 * w); const small = clamp((270 - far) / 90); const fit = (text, room, cap) => Math.min(cap, room / Math.max(1, strokes(text).width) * ROWS), T = clock(time), A = `${lap}/${laps}`, B = place > 0 ? `${place}/${racers}` : '', far_ = fit(T, wide * .9, high * .88), near_ = fit(T, wide * .4, high * .66), tall = far_ + (near_ - far_) * small; say(T, 0, -tall / 2, tall, w); // from afar the time alone, as large as the sheet; nearer, the lap on its left and the place on its right, as large as there is room for, without a word
    if (small) { const cap = Math.min(fit(A, wide * .23, high * .66), B ? fit(B, wide * .23, high * .66) : 1e9), at = wide * .355; say(A, -at, -cap / 2, cap, small); if (B) say(B, at, -cap / 2, cap, small); }
    return L;
  }
}
