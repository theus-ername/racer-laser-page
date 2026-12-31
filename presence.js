// Nothing in the scenery comes or goes at once. A stroke that appears rises to its light in a few pictures, one that blinks never gets there, and a stroke that only changed its name, as when two lines join, keeps the light it had.
// It remembers the picture before, so it must see every picture, in order: it stands where they come together, after the threads that draw them.
const RISE = 1 / 9, FALL = 1 / 4, EASE = .22, /* a change of light is followed, not copied */ CELL = .05, NEAR = .016;
const SLOW = new Set(['jour', 'veine', 'tache', 'coupe', 'ciel']); // pictures on the walls take their time: one that only flashes by is never seen
export const LOOSE = new Set(['jour', 'porte', 'veine', 'tache', 'coupe', 'ciel', 'fil', 'contour', 'pli', 'teinte', 'bord', 'fuite', 'lisere', 'neon', 'barre', 'sol']), steady = g => LOOSE.has(g); // the scenery only: craft, display and road come at once
export class Presence {
  constructor() { this.was = new Map(); this.grid = new Map(); this.first = true; }
  // strokes of a picture -> how much of its light each one may show
  of(strokes) {
    const now = new Map(), grid = new Map(), out = new Float32Array(strokes.length), key = (x, y) => Math.floor(x / CELL) * 4096 + Math.floor(y / CELL); strokes.forEach((s, i) => { if (!steady(s.group)) { out[i] = 1; return; } const old = this.was.get(s.id); let v = old ? old.v : this.first ? 1 : this.kin(s); v = Math.min(1, v + (SLOW.has(s.group) ? RISE / 2 : RISE)); const want = s.intensity ?? s.i ?? 1, g = old && old.g !== undefined ? old.g + (want - old.g) * EASE : want; out[i] = v * v * (3 - 2 * v) * (want > .01 ? Math.min(1.6, g / want) : 1); now.set(s.id, { v, g, gone: 0 }); this.lay(grid, key, s, v); });
    for (const [id, o] of this.was) if (!now.has(id) && o.v > FALL) now.set(id, { v: o.v - FALL, g: o.g, gone: o.gone + 1 }); // one that comes straight back has lost little
    this.was = now; this.grid = grid; this.first = false; return out;
  }
  lay(grid, key, s, v) { const p = s.p; for (let i = 1; i < p.length; i++) { const [x, y] = p[i - 1], dx = p[i][0] - x, dy = p[i][1] - y, l = Math.hypot(dx, dy); if (l < 1e-5) continue; const n = Math.max(1, Math.ceil(l / CELL * 1.5)), e = [x, y, dx / l, dy / l, l, v]; let last = NaN; for (let k = 0; k <= n; k++) { const q = key(x + dx * k / n, y + dy * k / n); if (q === last) continue; last = q; (grid.get(q) || grid.set(q, []).get(q)).push(e); } } }
  // What stood there in the picture before: the light of the line this one lies on, along most of its length.
  kin(s) {
    const p = s.p; let all = 0, got = 0; for (let i = 1; i < p.length; i++) { const [x, y] = p[i - 1], dx = p[i][0] - x, dy = p[i][1] - y, l = Math.hypot(dx, dy); if (l < 1e-5) continue; const n = Math.max(1, Math.min(6, Math.ceil(l / .06))); for (let k = 0; k < n; k++) { const u = (k + .5) / n, a = x + dx * u, b = y + dy * u, X = Math.floor(a / CELL), Y = Math.floor(b / CELL); let best = 0; for (let m = X - 1; m <= X + 1; m++) for (let j = Y - 1; j <= Y + 1; j++) for (const e of this.grid.get(m * 4096 + j) || []) { if (e[5] <= best || Math.abs(e[2] * dx + e[3] * dy) < .94 * l) continue; const t = Math.max(0, Math.min(e[4], (a - e[0]) * e[2] + (b - e[1]) * e[3])); if (Math.hypot(a - e[0] - e[2] * t, b - e[1] - e[3] * t) < NEAR) best = e[5]; } all += l / n; got += best * l / n; } }
    return all ? Math.max(0, got / all - RISE) : 0;
  }
}
