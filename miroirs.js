// Real mirrors have a mass: they arrive late and cut the corners. The sweep that leaves here is not the drawing but what must be asked of the mirrors for the drawing to come out: the same points, in the same order and time, moved a little ahead of every bend.
// It is found by trying: the sweep is played on a model of the mirrors, what they miss is added to what they are asked, and again. The colours leave as late as the mirrors do, so that a line lights up where it starts.
// The model is the one of Pont Helios (pont-helios/src/miroirs.hpp): a damped spring on each axis, with a limited push.
const DAMP = .7, WIDE = .25, STEP = 8e-6;
// How late the mirrors are, in seconds, for movements they can follow.
export const lag = band => 2 * DAMP / (2 * Math.PI * band);
function play(u, n, pps, w, late, y) { // where the mirrors are, `late` seconds after each point was asked for
  const most = (w * WIDE) ** 2, per = Math.max(2, Math.ceil(1 / pps / STEP)), dt = 1 / pps / per, shift = Math.round(late * pps * per), lead = Math.min(n, 60), b = 2 * DAMP * w, k = w * w;
  for (const c of [0, 1]) { let x = u[((n - lead) % n) * 2 + c], v = 0, t = -lead * per; const end = (n - 1) * per + shift;
    for (; t <= end; t++) { const at = t - shift; if (at >= 0 && at % per === 0) y[at / per * 2 + c] = x; const s = ((t % (n * per)) + n * per) % (n * per), i = s / per | 0, f = s / per - i, j = i + 1 < n ? i + 1 : 0, go = u[i * 2 + c] + (u[j * 2 + c] - u[i * 2 + c]) * f; let a = k * (go - x) - b * v; a = a < -most ? -most : a > most ? most : a; v += a * dt; x += v * dt; } }
}
// out: x y r g b for each point, one sweep. band: what the mirrors can follow, in Hz. Answers a new sweep of the same length; the one given is left alone.
export function forMirrors(out, pps, { band = 2200, rounds = 6, gain = .7, far = .15, even = 0, dark = .25, calm = .6 } = {}) {
  const n = out.length / 5; if (n < 8 || !(band > 0)) return out; const w = 2 * Math.PI * band, s = Math.round(lag(band) * pps), late = s / pps, /* colours move by whole points: the path makes up for the rest */ want = new Float64Array(n * 2), u = new Float64Array(n * 2), y = new Float64Array(n * 2), lit = new Uint8Array(n);
  for (let i = 0; i < n; i++) { want[i * 2] = u[i * 2] = out[i * 5]; want[i * 2 + 1] = u[i * 2 + 1] = out[i * 5 + 1]; lit[i] = out[i * 5 + 2] + out[i * 5 + 3] + out[i * 5 + 4] > 0 ? 1 : 0; }
  for (let r = 0; r < rounds; r++) { play(u, n, pps, w, late, y);
    for (let i = 0; i < n; i++) { const g = gain * (lit[i] || lit[(i + 1) % n] ? 1 : dark); /* in the dark only the arrival counts */ for (const c of [0, 1]) { const q = i * 2 + c, p = want[q]; u[q] = Math.max(-1, Math.min(1, Math.max(p - far, Math.min(p + far, u[q] + g * (p - y[q]))))); } }
    // Smoothed each time: the picture is as true, and the mirrors are pushed a fifth less.
    if (calm) for (const c of [0, 1]) { let was = u[(n - 1) * 2 + c], first = u[c]; for (let i = 0; i < n; i++) { const q = i * 2 + c, now = u[q], next = i + 1 < n ? u[q + 2] : first, k = lit[i] ? calm * .25 : calm; u[q] = Math.max(-1, Math.min(1, Math.max(want[q] - far, Math.min(want[q] + far, now + k * ((was + next) / 2 - now) * (Math.hypot(want[i * 2] - want[((i + 1) % n) * 2], want[i * 2 + 1] - want[((i + 1) % n) * 2 + 1]) > 1e-6 ? 1 : .3))))); was = now; } } }
  // A mirror that slows down leaves more light: the corners shine. Where it is slower than it usually is on this picture, the light goes down as much, never under `even` of what it was.
  let dim = null; if (even) { play(u, n, pps, w, late, y); const v = new Float64Array(n), fast = []; for (let i = 0; i < n; i++) { const a = (i + n - 1) % n * 2, b = (i + 1) % n * 2; v[i] = Math.hypot(y[b] - y[a], y[b + 1] - y[a + 1]) / 2; if (lit[i]) fast.push(v[i]); } fast.sort((a, b) => a - b); const usual = fast[fast.length >> 1] || 1; dim = v.map(q => Math.max(even, Math.min(1, q / usual))); }
  const res = new Float32Array(out.length); for (let i = 0; i < n; i++) { const c = (i - s % n + n) % n; res[i * 5] = u[i * 2]; res[i * 5 + 1] = u[i * 2 + 1]; for (let k = 2; k < 5; k++) res[i * 5 + k] = out[c * 5 + k] * (dim ? dim[c] : 1); } return res;
}
