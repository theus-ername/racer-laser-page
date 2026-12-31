// The drivers, alive in their seats. In a race the game itself keeps them stiff: their models have no joint there. These motions are ours: the body leans into a bend, is thrown back by a boost and forward by the brakes,
// the head turns first where the craft goes, looks at whoever comes alongside, and on the grid looks about. Only for the eyes: the race knows nothing of it. The angles travel in the bones of the picture (rig.js, SEAT).
import { ROW, SEAT } from './rig.js'; import { noise, clamp } from './outils.js';
const N = 5, H = 1 / 120, FAR = 260, tanh = Math.tanh; // five angles: lean (right), bow (forward), head turned (right), nod (down), tilt (right)
const SPRING = [[8, .5], [8.5, .5], [10, .62], [11, .42], [9, .5]], MOST = [.34, .34, 1.05, .5, .4]; // how stiff, how damped; and how far each may go
export class Crew {
  constructor() { this.x = new Float32Array(12 * N); this.v = new Float32Array(12 * N); this.seen = new Uint8Array(12); this.left = 0; this.t = 0; }
  // pull: how each craft is pushed about, in its own axes (traction.js); jolt: what it has just been hit with, 0 to 1
  step(dt, view, states, FX, count, model, gone, pull, jolt, random) {
    this.t += dt; this.left = Math.min(this.left + dt, .1); const turns = Math.floor(this.left / H + 1e-6); this.left -= turns * H; const X = this.x, V = this.v, t = this.t;
    for (let i = 0; i < 12; i++) {
      const o = i * N, at = 16 + i * 12, m = i < count && !gone(i) ? model(i) : null; if (!m?.crew || Math.hypot(view[at + 9] - view[9], view[at + 10] - view[10], view[at + 11] - view[11]) > FAR) { this.seen[i] = 0; X.fill(0, o, o + N); V.fill(0, o, o + N); continue; } this.seen[i] = 1;
      const q = i * FX, speed = Math.abs(states[q]), top = states[q + 32] || 500, go = clamp(speed / 90), ax = pull[i * 3] * go, ay = pull[i * 3 + 1], az = pull[i * 3 + 2] * go, boost = states[q + 3] ? 1 : 0, bend = tanh(ax / 150), idle = 1 - go;
      let side = 0, near = 34; for (let j = 0; j < count; j++) { if (j === i || gone(j)) continue; const b = 16 + j * 12, d = [0, 1, 2].map(k => view[b + 9 + k] - view[at + 9 + k]), r = d[0] * view[at] + d[1] * view[at + 1] + d[2] * view[at + 2], f = d[0] * view[at + 3] + d[1] * view[at + 4] + d[2] * view[at + 5], l = Math.hypot(...d); if (l < near && Math.abs(f) < 20 && Math.abs(r) > 5) { near = l; side = Math.atan2(r, Math.max(3, f + 6)); } }
      const look = side * clamp(.5 + 1.2 * noise(t * .45, i + 5)) * (1 - .7 * Math.abs(bend)), want = [.24 * bend, -.17 * tanh(ay / 70) - .1 * boost + .07 * clamp(speed / top) + .02 * Math.sin(t * 2.1 + i), .62 * bend * go + look + idle * .75 * noise(t * .55, i + 20), .24 * tanh(-az / 160) + .05 * boost + idle * .16 * noise(t * .8, i + 40), -.16 * bend + idle * .1 * noise(t * .4, i + 60)];
      const hit = jolt(i); if (hit > .004) for (let k = 0; k < N; k++) V[o + k] += (random() - .5) * 26 * Math.min(1, .25 + hit * 3) * MOST[k];
      for (let n = 0; n < turns; n++) for (let k = 0; k < N; k++) { const [w, soft] = SPRING[k]; V[o + k] += ((clamp(want[k], -MOST[k], MOST[k]) - X[o + k]) * w * w - 2 * soft * w * V[o + k]) * H; X[o + k] += V[o + k] * H; const top_ = MOST[k] * 1.25; if (Math.abs(X[o + k]) > top_) { X[o + k] = Math.sign(X[o + k]) * top_; V[o + k] *= -.3; } }
    }
    this.write(view, count);
  }
  write(view, count) { for (let i = 0; i < count; i++) for (let k = 0; k < N; k++) view[160 + i * ROW + SEAT + k] = this.seen[i] ? this.x[i * N + k] : 0; }
}
// J: where he bends (joints(), equipage.js). His hips stay in the seat and his hands on the controls; what is between follows, and the head turns on its neck. Null when he sits straight.
export function bend(J, row, o) {
  const [lean, bow, turn, nod, tilt] = row.subarray ? row.subarray(o, o + N) : row.slice(o, o + N); if (!lean && !bow && !turn && !nod && !tilt) return null; const ct = Math.cos(turn), st = Math.sin(turn), cn = Math.cos(nod), sn = Math.sin(nod), cl = Math.cos(tilt), sl = Math.sin(tilt), [cx, cy] = J.at, up = Math.max(.05, J.neck - J.hip), soft = .1 * J.tall;
  const put = (x, y, z, out, i) => {
    let a = x - cx, b = y - cy, c = z; const out_ = clamp((b - .4 * J.tall) / (.2 * J.tall)) /* some fly lying down, their hands as high as their head */, k = clamp((z - J.neck) / soft + .5) * (1 - out_), h = clamp((z - J.hip) / up), hold = 1 - .9 * (z < J.neck ? clamp((b - .16 * J.tall) / (.22 * J.tall)) : out_);
    if (k > 0) { const d = c - J.neck, b1 = b * cn + d * sn, d1 = d * cn - b * sn, a2 = a * cl + d1 * sl, d2 = d1 * cl - a * sl, a3 = a2 * ct + b1 * st, b3 = b1 * ct - a2 * st; a += (a3 - a) * k; b += (b3 - b) * k; c += (d2 + J.neck - c) * k; }
    const u = lean * h * hold, w = bow * h * hold, d = c - J.hip; out[i] = cx + a + d * Math.sin(u); out[i + 1] = cy + b * Math.cos(w) + d * Math.sin(w); out[i + 2] = J.hip + d * Math.cos(u) * Math.cos(w) - b * Math.sin(w) * h; return out;
  };
  return { one: p => put(p[0], p[1], p[2], [0, 0, 0], 0), all: (T, from) => { for (let i = from; i < T.length; i += 3) put(T[i], T[i + 1], T[i + 2], T, i); } };
}
