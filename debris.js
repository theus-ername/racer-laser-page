// Pieces that leave a craft and live on their own: cut out of the last pose on the screen, then moved as rigid bodies against the track, with the engine's own rays.
// Only for the eyes: the race never reads any of this.
import { posed, holder, BONES, CORE } from './rig.js';
export const PHYSICS = { gravity: 74, bounce: .46, grip: .34, air: .06, spinAir: .25, rest: 4 }; // in the game's units, a craft being about 20 long
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const axes = (m, o = 0) => [[m[o], m[o + 1], m[o + 2]], [m[o + 3], m[o + 4], m[o + 5]], [m[o + 6], m[o + 7], m[o + 8]]], put = (q, M, x) => [0, 1, 2].map(k => x[k] + q[0] * M[0][k] + q[1] * M[1][k] + q[2] * M[2][k]);
export const place = (q, m) => [0, 1, 2].map(k => m[9 + k] + q[0] * m[k] + q[1] * m[3 + k] + q[2] * m[6 + k]); // a point through 12 matrix floats
const square = M => { const F = unit(M[1]), R = unit(cross(F, M[2])), U = cross(R, F); return [R, F, U]; };
// One bone of a craft in the world: its axes, and where it carries the origin of the model (not the joint: see Effects.joint).
export function boneAt(pod, row, b) { const P = axes(pod), B = axes(row, b * 12), t = [row[b * 12 + 9], row[b * 12 + 10], row[b * 12 + 11]], M = B.map(r => [0, 1, 2].map(k => r[0] * P[0][k] + r[1] * P[1][k] + r[2] * P[2][k])); return { M, x: put(t, P, [pod[9], pod[10], pod[11]]) }; }
export const bonesOf = (model, e) => new Set([e, ...(model.joints?.flaps || []).filter(f => f[1] === e).map(f => f[0])]);
// Which large piece of a lost engine may come off at the first shock.
const CHUNK = { Anakin: (p, z, b) => /Ailettes/.test(p) ? 'ailette' + b : '', Sebulba: (p, z) => /Pince_|Pinces_avant|Levre_|Charniere_/.test(p) ? z > 0 ? 'pince haute' : 'pince basse' : '' /* a claw takes its lip and its hinge along */, Aldar_Beedo: p => /Tuyere_1/.test(p) ? 'tuyère 1' : /Tuyere_2/.test(p) ? 'tuyère 2' : '', Ben_Quadinaros: (p, z, b, y) => /Couronne|Pointe|Corps_3/.test(p) || /_Moteur$/.test(p) && y > 6.75 ? 'couronne' : '' /* one hiding body for the whole engine: its front part belongs to the crown */ };
// Everything a set of bones carries, where the screen last showed it. Returns world lines and faces, each with the name of its chunk.
export function cutOut(model, row, pod, bones) {
  const s = posed(model, row), m = pod, chunk = CHUNK[model.fichier] || (() => ''), at0 = b => (model.joints.at[holder(model.joints, b)] || [0, 0, 0])[2] * model.scale, lines = [], faces = [];
  s.runs.forEach((r, j) => { const w = model.runs[j].w; if (w[0][3]) return; // the current is not a solid, and a cable has a life of its own (cables.js)
    if (!w.every(q => bones.has(q[0]))) return; const n = r.p.length, z = model.runs[j].p.reduce((a, q) => a + q[2], 0) / n - at0(w[0][0]), y = model.runs[j].p.reduce((a, q) => a + q[1], 0) / n; lines.push({ p: r.p.map(q => place(q, m)), c: r.c, chunk: chunk(r.piece, z, w[0][0], y) }); });
  for (let i = 0; i < s.tris.length; i += 9) { const b = model.bind[i / 3]; if (!bones.has(b)) continue; const z = (model.tris[i + 2] + model.tris[i + 5] + model.tris[i + 8]) / 3 - at0(b), y = (model.tris[i + 1] + model.tris[i + 4] + model.tris[i + 7]) / 3; faces.push({ p: [0, 3, 6].map(k => place([s.tris[i + k], s.tris[i + k + 1], s.tris[i + k + 2]], m)), c: model.skin.slice(i / 3, i / 3 + 3), chunk: chunk(model.tags[i / 9], z, b, y) }); }
  return { lines, faces };
}
let count = 0;
export class Body {
  constructor({ lines, faces }, M, v, w, reach) { // M: its axes at birth; v, w: speed of its middle and how it turns
    this.id = ++count; this.M = square(M); this.v = v; this.w = w; this.age = 0; this.still = 0; this.hits = []; this.shocks = 0; this.reach = reach; this.asleep = false; this.shape(lines, faces);
  }
  shape(lines, faces, keepSpeed) {
    const all = [...lines.flatMap(l => l.p), ...faces.flatMap(f => f.p)], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], o = all[0]; for (const p of all) this.M.forEach((a, k) => { const d = dot(sub(p, o), a); lo[k] = Math.min(lo[k], d); hi[k] = Math.max(hi[k], d); });
    const mid = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), x = put(mid, this.M, o); if (keepSpeed && this.x) this.v = add(this.v, cross(this.w, sub(x, this.x))); this.x = x; this.half = [0, 1, 2].map(k => Math.max(.15, (hi[k] - lo[k]) / 2));
    const [a, b, c] = this.half, q = p => { const d = sub(p, x); return this.M.map(m => dot(d, m)); }; this.I = [(b * b + c * c) / 3, (a * a + c * c) / 3, (a * a + b * b) / 3]; const r = this.r = Math.max(.15, Math.min(a, b, c) * .85); this.balls = [[0, 0, 0]];
    [a, b, c].forEach((h, k) => { if (h > r * 1.35) for (const s of [-1, 1]) { const p = [0, 0, 0]; p[k] = s * (h - r); this.balls.push(p); } });
    this.runs = lines.map(l => { const p = l.p.map(q); let long = 0; for (let i = 1; i < p.length; i++) long += len(sub(p[i], p[i - 1])); return { p, c: l.c, long, size: long, piece: l.chunk, chunk: l.chunk }; }).sort((m, n) => n.size - m.size); this.tris = new Float32Array(faces.flatMap(f => f.p.flatMap(q))); this.skin = faces.flatMap(f => f.c); this.names = faces.map(f => f.chunk); this.full = 0; this.holds = null; this.veil = null; this.core = [];
  }
  get matrix() { return [...this.M[0], ...this.M[1], ...this.M[2], ...this.x]; }
  point(q) { return put(q, this.M, this.x); }
  turn(u) { const l = this.M.map((m, k) => dot(u, m) / this.I[k]); return [0, 1, 2].map(k => l[0] * this.M[0][k] + l[1] * this.M[1][k] + l[2] * this.M[2][k]); } // inverse inertia
  spin(h) { this.M = square(this.M.map(a => add(a, cross(this.w, a), h))); }
  shock(c, n) { // one contact: c from the middle to the touching point, n out of the surface
    const s = add(this.v, cross(this.w, c)), vn = dot(s, n); if (vn >= 0) return 0; const hard = -vn, e = hard > 26 ? PHYSICS.bounce : hard > 7 ? PHYSICS.bounce * .5 : 0, arm = d => 1 + dot(d, cross(this.turn(cross(c, d)), c)), j = (1 + e) * hard / arm(n); this.v = add(this.v, n, j); this.w = add(this.w, this.turn(cross(c, n)), j);
    const t = add(s, n, -vn), slide = len(t); if (slide > 1e-3) { const d = t.map(v => -v / slide), f = Math.min(PHYSICS.grip * j, slide / arm(d)); this.v = add(this.v, d, f); this.w = add(this.w, this.turn(cross(c, d)), f); }
    return hard;
  }
  step(dt, ray) {
    this.age += dt; this.hits.length = 0; if (this.asleep) return; this.v[2] -= PHYSICS.gravity * dt; const a = Math.exp(-PHYSICS.air * dt), b = Math.exp(-PHYSICS.spinAir * dt); this.v = this.v.map(v => v * a); this.w = this.w.map(v => v * b); const top = len(this.w); if (top > 16) this.w = this.w.map(v => v * 16 / top);
    let left = dt, touched = false; const from = this.x.slice();
    for (let turn = 0; turn < 5 && left > 1e-5; turn++) { // to the next contact, answer it, go on with what is left of the frame
      let t = 1, met = null; for (const q of this.balls) { const p = this.point(q), c = sub(p, this.x), d = add(this.v, cross(this.w, c)).map(v => v * left), l = len(d); if (l < 1e-4) continue; const u = d.map(v => v / l), h = ray(p, u, l + this.r * 4); if (!h) continue; let n = h.n; if (dot(n, u) > 0) n = n.map(v => -v); const cos = -dot(n, u); if (cos < 1e-3) continue; const s = Math.max(0, (h.t - this.r / cos) / l); if (s < t) { t = s; met = { c, n }; } }
      const go = left * t; this.x = add(this.x, this.v, go); this.spin(go); left -= go; if (!met) break; touched = true; const c = add(met.c, met.n, -this.r), hard = this.shock(c, met.n); if (hard > 6) { this.shocks++; this.hits.push({ p: add(this.x, c), n: met.n, hard }); } this.x = add(this.x, met.n, .004);
    }
    for (const q of this.balls) { const p = this.point(q), h = ray([p[0], p[1], p[2] + this.r], [0, 0, -1], this.r * 2.2); if (!h || Math.abs(h.n[2]) < .2) continue; const n = h.n[2] < 0 ? h.n.map(v => -v) : h.n, depth = this.r - (h.t - this.r) * n[2]; if (depth > 0) { this.x = add(this.x, n, depth * .6); touched = true; const c = add(sub(p, this.x), n, -this.r), hard = this.shock(c, n); if (hard > 6) { this.shocks++; this.hits.push({ p: add(this.x, c), n, hard }); } this.w = this.w.map(v => v * (1 - 1.6 * dt)); this.v = this.v.map(v => v * (1 - .9 * dt)); } }
    for (let k = 0; k < 3; k++) { // last word: its middle never goes through anything
      const way = sub(this.x, from), far = len(way); if (far < 1e-3) break; const h = ray(from, way.map(v => v / far), far); if (!h) break; let n = h.n; if (dot(n, way) > 0) n = n.map(v => -v); touched = true; const vn = dot(this.v, n); if (vn < 0) this.v = add(this.v, n, -vn * (1 + PHYSICS.bounce)); this.x = k < 2 ? add(h.p, n, Math.min(this.r, h.t * .5 + .02)) : from.slice();
    }
    this.touching = touched; this.still = touched && len(this.v) < PHYSICS.rest && len(this.w) < .9 ? this.still + dt : 0; if (this.still > .35) { this.asleep = true; this.v = [0, 0, 0]; this.w = [0, 0, 0]; }
  }
  // Small parts that come off at a shock: a few lines that hold together, never its largest ones, with the faces they carry. What is left does not move, and two fifths of its lines stay to the end.
  // share: of all its lines, how much may go; size: about how much line in each part. Returns the parts, in its own axes.
  shed(share, size, random) {
    const all = this.runs.reduce((s, r) => s + r.long, 0), out = [], mid = r => r.mid ??= r.p.reduce((s, p) => add(s, p, 1 / r.p.length), [0, 0, 0]); this.full ||= all; let room = Math.min(share * this.full, all - .4 * this.full); if (room <= 0) return out;
    if (!this.holds) { const T = this.tris, R = this.runs, n = R.length, K = new Float64Array(n * 9); R.forEach((r, i) => K.set([...mid(r), ...r.p[0], ...r.p[r.p.length >> 1]], i * 9)); this.holds = this.names.map((_, i) => { const o = i * 9, x = (T[o] + T[o + 3] + T[o + 6]) / 3, y = (T[o + 1] + T[o + 4] + T[o + 7]) / 3, z = (T[o + 2] + T[o + 5] + T[o + 8]) / 3; let best = 0, d = 1e9; for (let k = 0; k < K.length; k += 3) { const a = K[k] - x, b = K[k + 1] - y, c = K[k + 2] - z, l = a * a + b * b + c * c; if (l < d) { d = l; best = k; } } return R[Math.floor(best / 9)]; }); } // the line each face goes with
    let small = this.runs.filter(r => r.long < .14 * this.full); while (room > .5) { if (small.length < 2) break; const at = mid(small[Math.floor(random() * small.length)]), goal = Math.min(room, size * (.4 + 1.2 * random())), near = small.map(r => { const m = mid(r); return [Math.hypot(m[0] - at[0], m[1] - at[1], m[2] - at[2]), r]; }).sort((a, b) => a[0] - b[0]); let got = 0, n = 0; while (n < near.length && got < goal && (!n || near[n][0] < this.reach * .35)) got += near[n++][1].long; out.push(near.slice(0, n).map(q => q[1])); small = near.slice(n).map(q => q[1]); room -= Math.max(got, .5); }
    if (!out.length) return out; const away = new Set(out.flat()), stay = this.holds.map(r => !away.has(r)), T = [], K = []; stay.forEach((on, i) => { if (!on) { if (this.e) for (let k = 0; k < 9; k++) this.core.push(this.tris[i * 9 + k] * (k % 3 === 1 ? 1 : CORE)); return; } /* what has come off hides nothing any more; only the heart of an engine, thinner, still does (rig.js has the same for a craft) */ for (let k = 0; k < 9; k++) T.push(this.tris[i * 9 + k]); K.push(...this.skin.slice(i * 3, i * 3 + 3)); }); this.runs = this.runs.filter(r => !away.has(r)); this.tris = new Float32Array(T); this.veil = Float32Array.from([...T, ...this.core]); this.skin = K; this.names = this.names.filter((_, i) => stay[i]); this.holds = this.holds.filter((_, i) => stay[i]); return out;
  }
  // The first hard shock frees its chunks: they start exactly where they were.
  split(random) {
    const names = [...new Set([...this.runs.map(r => r.chunk), ...this.names])].filter(Boolean); if (!names.length) return []; const M = this.M, x = this.x, v = this.v, w = this.w, out = [], W = p => put(p, M, x), lines = k => this.runs.filter(r => r.chunk === k).map(r => ({ p: r.p.map(W), c: r.c, chunk: '' })), faces = k => this.names.flatMap((n, i) => n === k ? [{ p: [0, 3, 6].map(j => W([this.tris[i * 9 + j], this.tris[i * 9 + j + 1], this.tris[i * 9 + j + 2]])), c: this.skin.slice(i * 3, i * 3 + 3), chunk: '' }] : []);
    for (const k of names) { const l = lines(k), f = faces(k); if (!l.length) continue; const b = new Body({ lines: l, faces: f }, M, v.slice(), w.slice(), this.reach), c = sub(b.x, x), o = unit(add(c, [0, 0, .6])); b.v = add(add(v, cross(w, c)), o, 14 + 22 * random()); b.w = add(w, [random() - .5, random() - .5, random() - .5], 14); b.piece = k; b.chunk = true; out.push(b); }
    const l = lines(''), f = faces(''); if (l.length && out.length) this.shape(l, f, true); return out;
  }
}
// The engine that has just gone. before: the pose shown last; earlier: the one before, for the speed it had.
export function detach({ model, e, also = [], before, earlier, dt, side, random, kick = 1 }) {
  const a = boneAt(earlier.pod, earlier.row, e), b = boneAt(before.pod, before.row, e), w = [0, 1, 2].reduce((s, k) => add(s, cross(a.M[k], b.M[k]), .5 / dt), [0, 0, 0]), v = sub(b.x, a.x).map(q => q / dt), cut = cutOut(model, before.row, before.pod, new Set([e, ...also].flatMap(q => [...bonesOf(model, q)]))), body = new Body(cut, b.M, [0, 0, 0], w, model.reach), P = axes(before.pod);
  body.v = add(v, cross(w, sub(body.x, b.x))); body.piece = 'réacteur'; body.e = e; const push = add(add([0, 0, 0], P[0], side * (6 + 5 * random()) * kick), P[2], (5 + 5 * random()) * kick); body.v = add(body.v, push); // away from the craft, and up
  body.w = add(add(add(body.w, P[0], (random() - .5) * kick), P[1], side * (.5 + random()) * kick), P[2], (random() - .5) * kick); return body;
}
