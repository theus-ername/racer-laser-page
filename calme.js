// The far silhouettes are read anew from each depth picture, and each reading differs a little: they trembled, thirty times more than a wall. But a cliff stands still in the world. So each one is remembered where it stands, in three dimensions, and shown from there; what is read afterwards only corrects it gently.
const FAR = 110, TOL = .024, RATE = .14, HOLD = 7, GROW = .07, LEAST = .07; // nearer than FAR the shape itself turns too fast; TOL: how far apart two readings of one outline may be; RATE: share of the difference corrected at each picture; HOLD: pictures during which one that is no longer read stays, fading; GROW: how much an end may grow or shrink from one picture to the next; LEAST: shortest new outline
const closest = (p, q) => { let e = 1e9, at = 0, o = p[0]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], dx = p[i][0] - a[0], dy = p[i][1] - a[1], m = dx * dx + dy * dy || 1e-12, u = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / m)), x = a[0] + dx * u, y = a[1] + dy * u, d = (x - q[0]) ** 2 + (y - q[1]) ** 2; if (d < e) { e = d; at = i - 1 + u; o = [x, y]; } } return { at, o, e: Math.sqrt(e) }; };
const samples = (p, step = .025) => { const out = [p[0]]; for (let i = 1; i < p.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / step)); for (let k = 1; k <= n; k++) out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n]); } return out; };
const length = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
// The nearest of several lines.
const among = (lines, q) => { let r = null; for (const s of lines) { if (q[0] < s.box[0] - TOL * 2 || q[0] > s.box[2] + TOL * 2 || q[1] < s.box[1] - TOL * 2 || q[1] > s.box[3] + TOL * 2) continue; const c = closest(s.p, q); if (!r || c.e < r.e) { r = c; r.s = s; } } return r; };
const boxed = s => { const b = [9, 9, -9, -9]; for (const [x, y] of s.p) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return { ...s, box: b, of: s }; };
// The first part of a line, up to a length.
const start = (p, l) => { const out = [p[0]]; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (d >= l) { const u = l / d; out.push(p[i].map((v, k) => p[i - 1][k] + (v - p[i - 1][k]) * u)); break; } out.push(p[i]); l -= d; } return out; };
export class Steady {
  constructor(mine = s => (s.group === 'laser-crete' || s.group === 'laser-danger') && (s.d || 0) > FAR, name = 'silhouette', rate = () => RATE) { this.mine = mine; this.name = name; this.rate = rate; this.memory = []; this.count = 0; } // mine: which lines it looks after; rate: how fast one that stands so far away is corrected
  // One picture: its lines, and the camera it was seen from.
  pass(strokes, view, { lift = 0, zoom = 1, tall = .75 } = {}) {
    const v = view, k = Math.tan(v[12] * Math.PI / 360) / zoom, X = 1.02, Y = tall * 1.02;
    const world = (x, y, w) => { const a = x * k * w, c = (y - lift) * k * w; return [0, 1, 2].map(j => v[9 + j] + v[j] * a + v[3 + j] * w + v[6 + j] * c); };
    const glass = q => { const r = [q[0] - v[9], q[1] - v[10], q[2] - v[11]], w = r[0] * v[3] + r[1] * v[4] + r[2] * v[5]; return [(r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / (w * k), (r[0] * v[6] + r[1] * v[7] + r[2] * v[8]) / (w * k) + lift, w]; };
    const eye = [v[9], v[10], v[11]]; if (this.eye && Math.hypot(...eye.map((q, j) => q - this.eye[j])) > 90) this.memory = []; this.eye = eye; // another place altogether
    const mine = this.mine, out = strokes.filter(s => !mine(s)), fresh = strokes.filter(mine).sort((a, b) => b.p.length - a.p.length);
    const read = fresh.map(boxed), next = [], depth = (q, s) => q[2] > 0 ? 1 / q[2] : s.d;
    // What is remembered, seen from here, held against everything that is read now: however the reading was cut into lines, an outline stays the same one.
    for (const m of this.memory) {
      let P = m.w.map(glass); if (P.some(q => q[2] < 25) || P.every(q => Math.abs(q[0]) > X || Math.abs(q[1]) > Y)) continue;
      const inside = q => Math.abs(q[0]) < X - .02 && Math.abs(q[1]) < Y - .02, S = samples(P).filter(inside), on = S.filter(q => (among(read, q)?.e ?? 9) < TOL).length / (S.length || 1);
      if (on > .45) {
        m.age = Math.max(0, m.age - 2); const votes = new Map(); // corrected gently towards what is read, wherever it is read
        P = P.map(q => { const c = among(read, q); if (!c || c.e > TOL * 1.6) return q; votes.set(c.s.of, (votes.get(c.s.of) || 0) + 1); const k = this.rate(m.s.d || 0); return [q[0] + (c.o[0] - q[0]) * k, q[1] + (c.o[1] - q[1]) * k, q[2]]; });
        for (const back of [0, 1]) { if (back) P.reverse(); let bare = 0; for (const q of samples(P)) { if ((among(read, q)?.e ?? 9) < TOL || !inside(q)) break; bare += .025; } if (bare > .03) { const l = length(P) - Math.min(GROW, bare); P.reverse(); P = l > .04 ? start(P, l) : P; P.reverse(); } if (back) P.reverse(); } // an end that is hidden now draws back
        const s = [...votes].sort((x, y) => y[1] - x[1])[0]?.[0]; if (s) m.s = this.dress(m.s, s);
      } else if (++m.age > HOLD) continue;
      P = within(P, X, Y, .12)[0]; if (!P) continue; /* what has left the picture is forgotten */ m.P = P; m.box = boxed({ p: P }).box; m.p = P; next.push(m);
    }
    // Two memories of one outline: the longer stays.
    next.sort((a, b) => length(b.P) - length(a.P)); for (let i = next.length - 1; i > 0; i--) { const S = samples(next[i].P); let n = 0; for (const q of S) if ((among(next.slice(0, i), q)?.e ?? 9) < TOL * .8) n++; if (n > .7 * S.length) next.splice(i, 1); }
    // What nothing remembered covers: the continuation of an outline, that grows, or a new one.
    for (const s of read) {
      let run = []; const runs = [], pts = []; for (let i = 0; i < s.p.length; i++) { if (i) { const a = s.p[i - 1], b = s.p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .03); for (let k = 1; k < n; k++) pts.push([...a.map((v, j) => v + (b[j] - v) * k / n), false]); } pts.push([...s.p[i], true]); }
      for (const q of pts) { if ((among(next, q)?.e ?? 9) > TOL) run.push(q); else { if (run.length > 1) runs.push(run); run = []; } } if (run.length > 1) runs.push(run);
      for (const r of runs) {
        const line = r.filter((q, i) => q.at(-1) || !i || i === r.length - 1).map(q => [q[0], q[1], q.length > 3 ? depth(q, s) : s.d]), l = length(line); let host = null, e = TOL * 2.2, how = 0;
        for (const m of next) for (const end of [0, 1]) for (const mine of [0, 1]) { const a = end ? m.P.at(-1) : m.P[0], b = mine ? line.at(-1) : line[0], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < e && Math.abs(Math.log(a[2] / b[2])) < .5 && onward(end ? m.P : [...m.P].reverse(), mine ? [...line].reverse() : line)) { e = d; host = m; how = end * 2 + mine; } }
        if (host) { const add = start(how & 1 ? [...line].reverse() : line, GROW); if (how & 2) host.P = [...host.P, ...add]; else host.P = [...add.reverse(), ...host.P]; host.box = boxed({ p: host.P }).box; host.p = host.P; }
        else if (l > LEAST) next.push({ id: ++this.count, age: 0, s: { ...s.of }, P: line, p: line, box: boxed({ p: line }).box });
      }
    }
    for (const m of next) { m.P = m.P.filter((q, i) => !i || i === m.P.length - 1 || Math.hypot(q[0] - m.P[i - 1][0], q[1] - m.P[i - 1][1]) > .005); if (m.P.length > 14) m.P = lean(m.P); m.w = m.P.map(q => world(...q)); within(m.P, .995, tall, 0).forEach((p, i) => { if (length(p) > .02) out.push({ ...m.s, id: this.name + '/m' + m.id + (i ? '.' + i : ''), intensity: (m.s.intensity ?? 1) * (1 - m.age / (HOLD + 1)), p: p.map(q => [q[0], q[1]]) }); }); }
    this.memory = next; return out;
  }
  // Near ones have the colour of the walls, far ones that of the horizon. The same outline does not jump from one to the other: it changes family only well past the border, and its colour slides.
  dress(o, s) { const stay = o.group !== s.group && s.d > 880 && s.d < 1250, base = stay ? o : s, mix = (x, y, u) => x + (y - x) * u; return { ...base, d: mix(o.d, s.d, .3), c: o.c && base.c ? base.c.map((q, j) => mix(o.c[j], q, .05)) : base.c, intensity: mix(o.intensity ?? 1, s.intensity ?? 1, .12) }; }
}
// Points that hardly bend the line go, the least useful first.
function lean(P) { P = [...P]; while (P.length > 4) { let best = -1, e = .0035; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], b = P[i + 1], d = Math.abs((b[0] - a[0]) * (P[i][1] - a[1]) - (b[1] - a[1]) * (P[i][0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9); if (d < e) { e = d; best = i; } } if (best < 0) break; P.splice(best, 1); } return P; }
// The pieces of a line inside the picture, and a margin around it; the longest first.
function within(P, X, Y, more) {
  const out = []; let run = null; X += more; Y += more; const close = () => { if (run?.length > 1) out.push(run); run = null; };
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; let lo = 0, hi = 1; for (const [k, m] of [[0, X], [1, Y]]) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-12) { if (Math.abs(a[k]) > m) hi = -1; continue; } const u = (-m - a[k]) / d, v = (m - a[k]) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } if (hi <= lo) { close(); continue; } const at = u => a.map((v, k) => v + (b[k] - v) * u); if (lo > 0) close(); if (!run) run = [at(lo)]; run.push(at(hi)); if (hi < 1) close(); }
  close(); return out.sort((a, b) => length(b) - length(a));
}
// Does a line go on from the end of another, without folding back over it?
function onward(P, line) { const d = (p, i, j) => { const x = p[j][0] - p[i][0], y = p[j][1] - p[i][1], l = Math.hypot(x, y) || 1e-9; return [x / l, y / l]; }, a = d(P, Math.max(0, P.length - 2), P.length - 1), b = d(line, 0, line.length - 1); return a[0] * b[0] + a[1] * b[1] > -.35; }
// Everything that stands still and is read from a picture has its memory: the far outlines, the doors, and what one can run into. A thing close by turns as one passes, so it is corrected faster.
export function memories() {
  const near = d => Math.min(.5, RATE + 16 / Math.max(30, d)), all = [new Steady(), new Steady(s => s.group === 'laser-porte' && (s.d || 0) > 45, 'porte', near), new Steady(s => s.group === 'laser-objet' && !s.moving && (s.d || 0) > 90, 'objet', near)];
  return { all, pass: (strokes, view, o) => all.reduce((l, m) => m.pass(l, view, o), strokes) };
}
