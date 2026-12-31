// The bench's collisions (essais.js): another craft comes at ours in a chosen way and at a chosen speed. Which parts meet, where, and how hard, is worked out on the true size of both; what follows is only for the eyes.
// Everything is told from our craft: `rel` is where the other one stands from it, `go` how fast it nears. No game file is needed, and the race never uses this.
import { posed } from './rig.js';
export const KINDS = { frole: 'Frôlement', cote: 'Par le côté', arriere: 'Par l’arrière', biais: 'En biais', face: 'De face' };
export const AFTER = { force: 'Selon la force', abime: 'Pods abîmés', arrache: 'Un réacteur arraché', explose: 'Les deux explosent' };
const len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };
// Where a craft is solid: a few balls along its cockpit and each of its engines, in its own frame. row: its bones, standing still.
export function balls(model, row) {
  const s = posed(model, row), out = []; for (let e = 0; e < model.joints.at.length; e++) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < s.tris.length; i += 3) if (model.bind[i / 3] === e) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.tris[i + k]); hi[k] = Math.max(hi[k], s.tris[i + k]); }
    if (hi[0] < lo[0]) continue; const r = Math.max(.5, Math.min(hi[0] - lo[0], hi[2] - lo[2]) / 2), n = Math.max(2, Math.ceil((hi[1] - lo[1]) / r)); for (let j = 0; j < n; j++) { const u = j / (n - 1); out.push({ e, u: 1 - u, r, x: [(lo[0] + hi[0]) / 2, lo[1] + r + (hi[1] - lo[1] - 2 * r) * u, (lo[2] + hi[2]) / 2] }); }
  } return out;
}
const turned = (p, back) => back ? [-p[0], -p[1], p[2]] : p;
export class Duel {
  constructor(mine, theirs, kind, speed) {
    this.mine = mine; this.theirs = theirs; this.kind = kind; this.speed = speed; this.t = 0; this.back = kind === 'face'; this.hits = 0; this.met = null; this.wait = .5; this.rubs = 0; const wide = Math.max(...mine.map(b => Math.abs(b.x[0]) + b.r)) + Math.max(...theirs.map(b => Math.abs(b.x[0]) + b.r)), C = kind === 'frole' ? 12 : speed;
    const e = mine.find(b => b.e === 1)?.x[0] || 0; this.rel = { frole: [wide + 5, 1.5, 0], cote: [Math.min(38, wide + 16), 2, 0], arriere: [e * .5, -(46 + C * .45), 0], biais: [30, 34 + C * .3, 0], face: [e * .25, 60 + C * .55, 0] }[kind]; this.go = { frole: [-12, 0, 0], cote: [-C, 0, 0], arriere: [0, C, 0], face: [0, -C, 0], biais: unit([-this.rel[0], -this.rel[1] + 6, 0]).map(v => v * C) }[kind]; this.left = 0;
  }
  // The pair of balls that are the deepest into each other, if any.
  touch() { let best = null; for (const a of this.mine) for (const b of this.theirs) { const p = turned(b.x, this.back), d = [0, 1, 2].map(k => a.x[k] - p[k] - this.rel[k]), l = len(d), deep = a.r + b.r - l; if (deep > 0 && (!best || deep > best.deep)) best = { a, b, deep, n: unit(d), x: [0, 1, 2].map(k => a.x[k] - d[k] / (l || 1) * a.r) }; } return best; }
  get far() { return len(this.rel); }
  get soon() { return !this.met && this.wait <= 0 && this.eta < .12; }
  get eta() { const v = len(this.go) || 1; return Math.max(0, (this.far - 8) / v); }
  // One moment. Returns what has just begun: { x, n, force, mine, theirs, rub }, x and n from our craft, n out of the other one.
  step(dt) {
    this.t += dt; if (this.wait > 0) { this.wait -= dt; return null; } let told = null; const l = len(this.go) * dt, parts = Math.max(1, Math.min(200, Math.ceil(l / .4))), h = dt / parts;
    for (let i = 0; i < parts; i++) { for (let k = 0; k < 3; k++) this.rel[k] += this.go[k] * h; if (this.met && this.kind !== 'frole') continue; const q = this.touch(); if (!q) continue;
      const u = unit(this.go), n = unit([0, 1, 2].map(k => q.n[k] * .5 + u[k])), into = Math.max(8, this.go[0] * n[0] + this.go[1] * n[1] + this.go[2] * n[2]); if (!this.met) this.met = q;
      if (this.kind === 'frole') { this.rel[0] += q.deep; this.go = [0, 0, 0]; if (this.rubs <= 0 && this.hits < 10) { this.hits++; this.rubs = .14; told = { x: q.x, n, force: 9 + 9 * ((this.hits * .618) % 1), mine: q.a, theirs: q.b, rub: true }; } if (this.hits >= 10) { this.go = [26, -6, 0]; this.kind = 'fini'; } break; }
      this.hits++; told = { x: q.x, n, force: into, mine: q.a, theirs: q.b, rub: false }; const back = 1.28 * into; this.go = this.go.map((v, k) => v - n[k] * back); break; }
    this.rubs -= dt; if (this.met && this.kind === 'frole' && !this.touch()) this.go[0] = -12; if (this.met) for (let k = 0; k < 3; k++) this.go[k] *= Math.exp(-.8 * dt); return told;
  }
}
// What a shock does to a craft: how much it hurts the part that was struck, whether an engine goes, whether all goes. part: 0 to 5 as the game counts them, left then right, from nose to nozzle.
export const part = b => b.e ? (b.e % 2 ? 3 : 0) + Math.min(2, Math.floor((b.u ?? .5) * 3)) : -1;
export function outcome(force, after) { const how = after === 'force' ? force < 25 ? 'frole' : force < 170 ? 'abime' : force < 330 ? 'arrache' : 'explose' : after; return { how, hurt: how === 'frole' ? .02 : Math.min(.45, .08 + force / 500), engine: how === 'arrache', all: how === 'explose' }; }
