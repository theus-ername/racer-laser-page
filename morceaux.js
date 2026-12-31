// What is left of a craft comes apart by degrees. First whole blocks: the cockpit, each engine; those belong to the race (wreck.c), and lose small parts at every shock and as they slide (Effects.shed). A block that
// has taken too much opens by colour: all its lines of one colour make one light piece. Then every shock, and every stretch of ground it slides on, wears a piece until it breaks in two, three or four, each of which goes
// on in the same way, down to single strokes that break no more. They all bounce off the ground and the walls, slide as on ice, are knocked about by whoever goes by, and are gone 30 seconds after they have left their craft.
// For the eyes only: the race knows nothing of them.
import { add, sub, dot, len, unit } from './debris.js'; import { SET } from './reglages.js'; import { clamp } from './outils.js';
const MOST = 620, STROKE = 2.6, PULL = 74, AIR = .45, SEEN = 460, LINES = 130, BLINK = 1.5, RUB = 300, SMALL = .0017; // pieces on the track at once; length of what breaks no more; fall, air; how far a piece is drawn, and how many lines of them a picture may take; how far a piece slides before that alone breaks it; share of the picture under which one is not drawn
export const lasting = () => 30 * SET.physique.reste; // seconds from the instant something leaves its craft: the same as LASTS in wreck.c
export const long = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]); return l; };
// A line in n parts of the same length: together they are the line itself, corners and all.
export function cut(p, n) {
  const all = long(p); if (n < 2 || all < 1e-6) return [p]; const out = [], step = all / n; let run = [p[0]], gone = 0;
  for (let i = 1; i < p.length; i++) { let a = p[i - 1], l = len(sub(p[i], a)); while (out.length < n - 1 && gone + l >= step - 1e-9) { const k = l > 1e-9 ? (step - gone) / l : 0, q = add(a, sub(p[i], a), k); run.push(q); out.push(run); run = [q]; a = q; l = len(sub(p[i], a)); gone = 0; } run.push(p[i]); gone += l; }
  out.push(run); return out.filter(q => long(q) > 1e-6);
}
const middle = p => { const m = [0, 0, 0]; let all = 0; for (let i = 1; i < p.length; i++) { const l = len(sub(p[i], p[i - 1])) + 1e-9; all += l; for (let k = 0; k < 3; k++) m[k] += (p[i][k] + p[i - 1][k]) / 2 * l; } return all ? m.map(v => v / all) : p[0].slice(); };
// Lines -> n groups that hold together: the ends of the lot, then each line with the end it is nearest to. Lines too long for one group are cut first.
export function sort(runs, n, random) {
  const all = runs.reduce((s, q) => s + long(q.p), 0), bits = runs.flatMap(q => cut(q.p, Math.ceil(long(q.p) / (all / n * 1.15))).map(p => ({ p, c: q.c, m: middle(p) }))); if (bits.length <= n) return bits.map(b => [b]);
  const at = [bits[Math.floor(random() * bits.length)].m]; at[0] = bits.reduce((a, b) => len(sub(b.m, at[0])) > len(sub(a.m, at[0])) ? b : a).m; while (at.length < n) at.push(bits.reduce((a, b) => { const far = q => Math.min(...at.map(x => len(sub(q.m, x)))); return far(b) > far(a) ? b : a; }).m);
  const out = at.map(() => []); for (const b of bits) { let k = 0, d = 1e9; at.forEach((x, i) => { const l = len(sub(b.m, x)); if (l < d) { d = l; k = i; } }); out[k].push(b); } return out.filter(g => g.length);
}
export const hue = c => c.map(v => Math.round(v * 20)).join();
const WAYS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) WAYS.push(unit([x, y, z])); // the corners of a piece: its furthest point each way
export class Shards {
  constructor(random, ray) { this.random = random; this.ray = ray; this.shells = []; this.taps = []; this.broken = 0; this.made = 0; }
  clear() { this.shells.length = 0; }
  get count() { return this.shells.length; }
  // One piece. runs: its lines around its middle x, kept as they are: what turns is M, its three axes. left: seconds before it goes.
  shell(runs, x, v, w, more) {
    const r = this.random, D = SET.desintegration, all = runs.flatMap(q => q.p), hull = all.length < 9 ? all : [...new Set(WAYS.map(d => all.reduce((a, b) => dot(b, d) > dot(a, d) ? b : a)))], R = Math.max(.15, ...hull.map(len)); if (this.shells.length >= MOST) { let k = this.shells.findIndex(s => s.still); this.shells.splice(k < 0 ? 0 : k, 1); }
    for (const q of runs) q.l = long(q.p); const total = runs.reduce((s, q) => s + q.l, 0), last = runs.length === 1 && total <= STROKE / Math.max(.2, D.taux) * 1.45, s = { runs, hull, r: R, long: total, last, x, v, w, M: [1, 0, 0, 0, 1, 0, 0, 0, 1], n: [0, 0, 1], d: -1e9, age: 0, look: 0, hurt: 0, bear: last ? Infinity : (.26 + .62 * r()) * D.solidite, hush: .1, bump: 0, calm: 0, turns: 0, hit: 0, near: 9, fall: 0, still: false, left: lasting(), seed: r() * 1e3, ...more }; this.floor(s); this.shells.push(s); this.made++; return s;
  }
  floor(s) { const x = s.x, h = this.ray?.([x[0], x[1], x[2] + 3], [0, 0, -1], 400); if (!h) { s.d = -1e9; return; } const n = h.n[2] < 0 ? h.n.map(v => -v) : h.n; s.n = n[2] > .35 ? n : [0, 0, 1]; s.d = s.n[0] * x[0] + s.n[1] * x[1] + s.n[2] * (x[2] + 3 - h.t); } // the ground under it, as a plane: it slides down what slopes
  // parts: what comes apart, each with its lines in the world ({ p, c }), its middle, its speed and how it turns. heart: where the shock is; force: how fast it drives the pieces apart; left: seconds they still have.
  // by: 'hue' one piece for each colour, 'whole' in one block, 'near' a few that hold together.
  burst(parts, heart, density = 1, { force = 1, left = lasting(), by = 'hue' } = {}) {
    const D = SET.desintegration, r = this.random; if (!density || !D.taille || left <= 0) return; for (const part of parts) { let groups = [part.runs]; if (by === 'near') { const all = part.runs.reduce((s, q) => s + long(q.p), 0); groups = sort(part.runs, 2 + (r() < .55) + (all > 24 && r() < .5), r); } if (by === 'hue') { const hues = new Map(); for (const l of part.runs) { const k = hue(l.c); if (!hues.has(k)) hues.set(k, []); hues.get(k).push(l); } groups = [...hues.values()]; }
      let j = 0; const lean = r() * 6.283; for (const lines of groups) { // each its own way: spread evenly around the part, a little upwards, and away from the shock
        const x = [0, 0, 0]; let m = 0; for (const l of lines) for (const p of l.p) { for (let k = 0; k < 3; k++) x[k] += p[k]; m++; } for (let k = 0; k < 3; k++) x[k] /= m; const a = lean + j / groups.length * 6.283, up = .15 + .75 * ((j * .618 + r() * .2) % 1), way = unit(add(add([Math.cos(a), Math.sin(a), up], unit(sub(x, heart)), .7), [0, 0, 1], .1)), d = sub(x, part.x), W = part.w; j++;
        this.shell(lines.map(l => ({ p: l.p.map(p => sub(p, x)), c: l.c })), x, add(add(part.v, [W[1] * d[2] - W[2] * d[1], W[2] * d[0] - W[0] * d[2], W[0] * d[1] - W[1] * d[0]], .4), way, (24 + 26 * r()) * force * D.vitesse), add(W.map(q => q * .35), unit([r() - .5, r() - .5, r() - .5]), (2 + 5 * r()) * (.4 + .6 * force)), { left }); } }
  }
  put(s, p) { const M = s.M, x = s.x; return [x[0] + p[0] * M[0] + p[1] * M[3] + p[2] * M[6], x[1] + p[0] * M[1] + p[1] * M[4] + p[2] * M[7], x[2] + p[0] * M[2] + p[1] * M[5] + p[2] * M[8]]; } // a point of it, in the world
  // One contact with a surface: c from its middle to the touching corner, n out of the surface. It bounces, slides and tumbles as a rigid thing would; hardly anything holds it.
  touch(s, cx, cy, cz, n) {
    const v = s.v, w = s.w, [nx, ny, nz] = n, ax = v[0] + w[1] * cz - w[2] * cy, ay = v[1] + w[2] * cx - w[0] * cz, az = v[2] + w[0] * cy - w[1] * cx, into = -(ax * nx + ay * ny + az * nz); if (into <= 0) return; const I = s.r * s.r * .4 + .05, bx = cy * nz - cz * ny, by = cz * nx - cx * nz, bz = cx * ny - cy * nx, j = (1 + (into > 9 ? .58 : into > 4 ? .28 : 0)) * into / (1 + (bx * bx + by * by + bz * bz) / I);
    v[0] += nx * j; v[1] += ny * j; v[2] += nz * j; w[0] += bx * j / I; w[1] += by * j / I; w[2] += bz * j / I; const sx = ax + nx * into, sy = ay + ny * into, sz = az + nz * into, l = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (l > 1e-3) { const dx = -sx / l, dy = -sy / l, dz = -sz / l, ex = cy * dz - cz * dy, ey = cz * dx - cx * dz, ez = cx * dy - cy * dx, f = Math.min(this.grip * j, l / (1 + (ex * ex + ey * ey + ez * ez) / I)); v[0] += dx * f; v[1] += dy * f; v[2] += dz * f; w[0] += ex * f / I; w[1] += ey * f / I; w[2] += ez * f / I; }
    if (into > 6 && s.age - (s.told ?? -1) > .2) { s.told = s.age; this.taps.push([[s.x[0] + cx, s.x[1] + cy, s.x[2] + cz], n, [v[0], v[1], v[2]], s.r, into]); } // whatever it meets, it throws up stars of its own size (gerbes.js)
    if (into > 9 && s.hush <= 0) { s.hurt += Math.min(.9, (into - 4) / 45); s.hit = into; s.hush = .09; }
  }
  move(s, dt) {
    const x = s.x, v = s.v, w = s.w, M = s.M, ice = this.ice; s.near += dt; v[2] -= PULL * dt; const e = Math.exp(-AIR * (s.near < .06 ? ice * ice : 1) * dt); for (let k = 0; k < 3; k++) { v[k] *= e; x[k] += v[k] * dt; }
    let spin = Math.sqrt(w[0] * w[0] + w[1] * w[1] + w[2] * w[2]); if (spin > 1e-3) { const kx = w[0] / spin, ky = w[1] / spin, kz = w[2] / spin; if (spin > 14) { spin = 14; w[0] = kx * 14; w[1] = ky * 14; w[2] = kz * 14; } const a = spin * dt, c = Math.cos(a), n = Math.sin(a), t = 1 - c; for (let i = 0; i < 9; i += 3) { const p = M[i], q = M[i + 1], r = M[i + 2], d = (kx * p + ky * q + kz * r) * t; M[i] = p * c + (ky * r - kz * q) * n + kx * d; M[i + 1] = q * c + (kz * p - kx * r) * n + ky * d; M[i + 2] = r * c + (kx * q - ky * p) * n + kz * d; }
      if ((s.turns = s.turns + 1 & 31) === 0) { const A = unit([M[0], M[1], M[2]]), k = M[3] * A[0] + M[4] * A[1] + M[5] * A[2], B = unit([M[3] - A[0] * k, M[4] - A[1] * k, M[5] - A[2] * k]); s.M = [...A, ...B, A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]]; } }
    const fast = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); if ((s.look -= dt) < 0) { s.look = s.last ? .09 : .06; if (!s.last) s.hurt += s.look / 16; /* it rattles as long as it goes */ this.floor(s); if (fast > 12) { const u = [v[0] / fast, v[1] / fast, v[2] / fast], h = this.ray?.(x, u, fast * .1 + s.r); if (h && Math.abs(h.n[2]) < .6) { const n = dot(h.n, u) > 0 ? h.n.map(q => -q) : h.n; this.touch(s, -n[0] * s.r * .6, -n[1] * s.r * .6, -n[2] * s.r * .6, n); } } }
    const N = s.n, O = s.M; let low = 1e9; for (const p of s.hull) { const h = (p[0] * O[0] + p[1] * O[3] + p[2] * O[6]) * N[0] + (p[0] * O[1] + p[1] * O[4] + p[2] * O[7]) * N[1] + (p[0] * O[2] + p[1] * O[5] + p[2] * O[8]) * N[2]; if (h < low) low = h; }
    const deep = s.d - (x[0] * N[0] + x[1] * N[1] + x[2] * N[2] + low); if (deep > 0) { for (let k = 0; k < 3; k++) x[k] += N[k] * deep; let cx = 0, cy = 0, cz = 0, n = 0; /* every corner that is down, not the lowest alone: it can lie flat */ for (const p of s.hull) { const a = p[0] * O[0] + p[1] * O[3] + p[2] * O[6], b = p[0] * O[1] + p[1] * O[4] + p[2] * O[7], c = p[0] * O[2] + p[1] * O[5] + p[2] * O[8]; if (a * N[0] + b * N[1] + c * N[2] < low + .02 + .07 * s.r) { cx += a; cy += b; cz += c; n++; } } this.touch(s, cx / n, cy / n, cz / n, N); s.near = 0; const slow = Math.max(0, 1 - fast / 6), a = 1 - Math.min(1, (ice * 1.6 + (1 - ice) * (.25 + 7 * slow)) * dt), b = 1 - Math.min(1, (ice * ice * 1.6 + (1 - ice) * (.02 + slow * slow)) * dt); /* once it is slow it lies down, or it would rock from corner to corner for ever */ for (let k = 0; k < 3; k++) w[k] *= a; v[0] *= b; v[1] *= b; if (s.r > .6 && fast > 22 && (s.way = (s.way || 0) + fast * dt) > 150) { s.way = -150 * this.random(); this.taps.push([[x[0] + cx / n, x[1] + cy / n, x[2] + cz / n], N, [v[0], v[1], v[2]], s.r * .5, 9, true]); /* it only slides */ } if (!s.last && fast > 14) { s.hurt += fast * dt / RUB; if (s.hurt >= s.bear) s.hit = Math.min(s.hit, 12); } }
    s.calm = deep > -.15 && fast < 3 && spin < 1.8 ? s.calm + dt : 0; if (s.calm > .2) s.still = true; if (s.d > -1e8) s.fall = 0; else if ((s.fall += dt) > 2) s.left = 0; // over the edge, for good
  }
  // crafts: who goes by, { x, v }, or nothing for one that is away.
  step(dt, crafts = []) {
    if (!this.shells.length) return; const D = SET.desintegration, r = this.random; dt = Math.min(dt, .1); const out = [], here = crafts.filter(c => c && len(c.v) >= 40); const slide = SET.physique.glisse; this.grip = .3 / (1 + 9 * slide); this.ice = 1 / (1 + 7 * slide);
    for (const s of this.shells) { if ((s.left -= dt) <= 0) continue; s.age += dt; s.hush -= dt; s.bump -= dt;
      if (s.bump <= 0 && s.age > .8) for (const c of here) if (Math.abs(c.x[0] - s.x[0]) < 6 && Math.abs(c.x[1] - s.x[1]) < 6 && Math.abs(c.x[2] - s.x[2]) < 5) { const l = len(c.v), go = Math.min(130, l * .35) / l; s.v = [c.v[0] * go + 16 * (r() - .5), c.v[1] * go + 16 * (r() - .5), 12 + 16 * r()]; s.w = unit([r() - .5, r() - .5, r() - .5]).map(v => v * 9); s.still = false; s.calm = 0; s.bump = .5; s.hurt += .4; s.hit = 20; s.look = 0; break; } // knocked away by whoever runs into it
      if (s.still) continue; for (let left = dt; left > 1e-5; left -= 1 / 60) this.move(s, Math.min(left, 1 / 60)); if (s.hurt >= s.bear && s.age > .12) out.push(s); }
    for (const s of out) { const { left } = s; s.left = 0; this.broken++; const hues = new Set(s.runs.map(q => hue(q.c))).size > 1, x = add(s.x, s.n, -s.r * .5); this.burst([{ runs: s.runs.map(q => ({ p: q.p.map(p => this.put(s, p)), c: q.c })), x: s.x, v: s.v, w: s.w }], x, 1, { force: clamp((s.hit + 6) / 60, .16, .8), left, by: hues ? 'hue' : 'near' }); }
    this.shells = this.shells.filter(s => s.left > 0);
  }
  // What fills the most of the picture comes first; the last ones there is room for are pale, so that none appears or goes at once.
  draw(line, eye, lit = () => true) {
    const D = SET.desintegration, show = []; for (const s of this.shells) { const d = Math.hypot(s.x[0] - eye[0], s.x[1] - eye[1], s.x[2] - eye[2]); if (d > SEEN || s.r * D.taille < SMALL * d || s.left < BLINK && !lit(s.seed)) continue; show.push([s, d, s.r / (d + 6) * (s.still ? .7 : 1)]); } show.sort((a, b) => b[2] - a[2]); let used = 0;
    for (const [s, d] of show) { if (used > LINES) break; const w = clamp((d - 4) / 10) /* nothing swells up against the lens */ * clamp((SEEN - d) / 120) * clamp((s.r * D.taille / d - SMALL) / SMALL + .25) * clamp((LINES - used) / 35) * D.intensite; for (const q of s.runs) { if (q.l * D.taille < SMALL * 1.6 * d) continue; used++; line(D.taille === 1 ? q.p.map(p => this.put(s, p)) : q.p.map(p => this.put(s, p.map(v => v * D.taille))), q.c, w, s.still ? 2 : 1); } }
  }
}
