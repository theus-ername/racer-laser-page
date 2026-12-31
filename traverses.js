// The marks across the road for the laser: at even steps of the way, fixed in the world, whatever the player does.
// Each one is the cut of the game's own faces by an upright plane (travers.js), at its exact place: it follows the dome, the slope and the borders of the road.
// It is worked out once, the first time it comes near, and kept.
import { deck } from './travers.js'; import { thin } from './contours.js';
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const REACH = 1100, MOST = 9; // how far ahead, along the way; and how many marks at most
export class Traverses {
  constructor(d, outline, slicer, limit = null) { // limit: where the ground begins to hold a craft back (limites.js)
    this.limit = limit; this.slow = limit?.slow; this.d = d; this.slicer = slicer; this.step = 0; this.stations = []; this.strips = [];
    const n = outline.length / 12; this.P = Array.from({ length: n }, (_, i) => [outline[i * 12], outline[i * 12 + 1], outline[i * 12 + 2]]);
    // The way is a set of strips. The count goes on from one strip to the next: both ways of a fork start with the same count, so their marks start together.
    for (let i = 0; i < n; i++) { if (!i || outline[i * 12 + 11]) this.strips.push({ first: i, last: i }); else this.strips.at(-1).last = i; }
    const P = this.P; for (const s of this.strips) { const from = this.strips.filter(e => e.long !== undefined && far(P[e.last], P[s.first]) < 12).sort((a, b) => far(P[a.last], P[s.first]) - far(P[b.last], P[s.first]))[0]; s.start = from ? from.start + from.long : 0; s.run = [0]; for (let i = s.first + 1; i <= s.last; i++) s.run.push(s.run.at(-1) + far(P[i], P[i - 1])); s.long = s.run.at(-1); }
    for (const s of this.strips) s.next = this.strips.filter(e => far(P[s.last], P[e.first]) < 12);
  }
  // Another step: the places change, nothing is cut yet.
  pace(step) {
    if (step === this.step) return; this.step = step; this.stations = []; const P = this.P;
    this.strips.forEach((s, strip) => { if (!(s.long > 1)) return; let i = 0; for (let k = Math.ceil(s.start / step); k * step < s.start + s.long; k++) {
      const u = k * step - s.start, left = s.long - u; if (s.next.some(e => { const on = Math.ceil(e.start / step) * step - e.start; return Math.abs(e.start - s.start - s.long) > 1 && left + on < step / 2; })) continue; // where the count starts afresh, at the line or where two ways meet, two marks would nearly touch
      while (i + 2 < s.run.length && s.run[i + 1] <= u) i++; const a = s.first + i, b = a + 1, t = (u - s.run[i]) / (s.run[i + 1] - s.run[i] || 1), back = P[Math.max(s.first, a - 1)], ahead = P[Math.min(s.last, b + 1)], f0 = unit(P[b].map((v, k) => v - back[k])), f1 = unit(ahead.map((v, k) => v - P[a][k]));
      let rank = 0; for (let v = k; rank < 5 && v % 2 === 0; v /= 2) rank++; // its place in the map's own measure: every second mark, every fourth...
      this.stations.push({ id: `${strip}/${k}`, strip, rank, at: a, u: t * (s.run[i + 1] - s.run[i]), p: P[a].map((v, k) => v + (P[b][k] - v) * t), f: unit(f0.map((v, k) => v + (f1[k] - v) * t)), line: undefined }); } });
  }
  // The road cut at a place: its bed, as segments from the left border to the right one. Seen from low down a hump hides the border: the widest view of the same bed is the right one.
  bed(place, f, S, U, any = false) { // any: every ground one can drive on, not only what looks like the road
    const d = this.d, L = this.slicer.cut(place, f, S, U), y = this.slicer.upright(L, 0), floor = y.filter(h => h[0] < 9).sort((a, b) => b[0] - a[0])[0]; if (!floor) return null;
    const roof = y.filter(h => h[0] > floor[0] + 8).sort((a, b) => a[0] - b[0])[0], high = roof ? roof[0] - floor[0] : 60, role = k => any ? 1 : d.pieces[d.owner[k]].role || 0; let bed = [], wide = 0;
    for (const h of [6, 14, 28]) { if (h > 6 && h > high * .6) break; const O = [0, floor[0] + Math.min(h, high / 2)], b = deck(this.slicer.around(L, O), O, role).bed.filter(s => [s[0], s[1]].every(v => Math.hypot(v[0] - O[0], v[1] - O[1]) < 399)) /* a face seen edge on has no true end (travers.js cuts it at 400) */, w = b.length ? b.at(-1)[1][0] - b[0][0][0] : 0; if (w > wide * 1.02) { bed = b; wide = w; } } return wide >= 14 ? { place, bed, wide, floor: floor[0] } : null;
  }
  // The mark stops where the ground begins to slow a craft down, as the borders do.
  trim(cut, S, U) {
    const at = p => [0, 1, 2].map(k => cut.place[k] + S[k] * p[0] + U[k] * p[1]), slow = p => this.slow(...at(p)); if (slow([0, cut.floor])) return; // a short cut over slow ground stays a way
    for (const way of [1, -1]) {
      const mid = cut.bed.findIndex(s => s[0][0] <= 1e-6 && s[1][0] >= -1e-6 && (way < 0 || s[1][0] > 1e-6)); if (mid < 0) return; let stop = null;
      for (let i = mid; i >= 0 && i < cut.bed.length && !stop; i += way) { const s = cut.bed[i], a = way > 0 ? s[0] : s[1], b = way > 0 ? s[1] : s[0], n = Math.max(1, Math.ceil(Math.abs(b[0] - a[0]) / 3)), of = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; let last = 0; for (let k = 0; k <= n; k++) { const p = of(k / n); if (p[0] * way < 0 || !slow(p)) { last = k / n; continue; } let lo = last, hi = k / n; for (let q = 0; q < 5; q++) { const m = (lo + hi) / 2; if (slow(of(m))) hi = m; else lo = m; } stop = { i, p: of(hi) }; break; } }
      if (!stop) continue; const s = cut.bed[stop.i]; if (way > 0) { cut.bed.splice(stop.i + 1); cut.bed[stop.i] = [s[0], stop.p, s[2]]; } else { cut.bed.splice(0, stop.i); cut.bed[0] = [stop.p, s[1], s[2]]; }
    }
  }
  // The mark itself: { x, up, p: points from the left border to the right one, own: the piece under each segment, over: points of other strips that cross it }, or null where there is no road.
  line(q) {
    if (q.line !== undefined) return q.line; const d = this.d, f = unit([q.f[0], q.f[1], Math.max(-.7, Math.min(.7, q.f[2]))]), S = unit(cross(f, [0, 0, 1])), U = cross(S, f), near = m => this.bed(q.p.map((v, k) => v + f[k] * m), f, S, U); let cut = near(0);
    if (!cut || cut.wide < 60) for (const m of [-6, 6]) { const c = near(m); if (c && c.wide > 1.5 * (cut?.wide || 0)) cut = c; } // right on the seam of two meshes a cut may stop short: a hand further it is whole
    if (cut && this.slow) { const w = this.limit.beside(q.p, q.at)?.w; if (w && (w[0] !== null || w[1] !== null)) { const wide = this.bed(cut.place, f, S, U, true), halves = b => { const L = [], R = []; for (const s of b.bed) { if (s[1][0] <= 0) L.push(s); else if (s[0][0] >= 0) R.push(s); else { const y = s[0][1] + (s[1][1] - s[0][1]) * (-s[0][0] / (s[1][0] - s[0][0])); L.push([s[0], [0, y], s[2]]); R.push([[0, y], s[1], s[2]]); } } return [L, R]; }; if (wide) { const a = halves(cut), b = halves(wide); if (Math.abs(wide.floor - cut.floor) < 1 && a[0].length && a[1].length && b[0].length && b[1].length) cut = { ...cut, bed: [...w[0] !== null ? b[0] : a[0], ...w[1] !== null ? b[1] : a[1]] }; } } this.trim(cut, S, U); } /* on the sides where the engine sets the limit, the mark goes to it */
    if (!cut || !cut.bed.length) return q.line = null; const { place, bed } = cut, world = p => [0, 1, 2].map(k => place[k] + S[k] * p[0] + U[k] * p[1]), p = [], own = []; for (let i = 0; i < bed.length;) { const o = d.owner[bed[i][2]]; let j = i; const run = [bed[i][0]]; while (j < bed.length && d.owner[bed[j][2]] === o) run.push(bed[j++][1]); const kept = thin(run, .1); /* the road is domed: no more than a tenth of a unit is lost */ if (!p.length) p.push(kept[0]); for (const v of kept.slice(1)) { p.push(v); own.push(o); } i = j; }
    const line = { x: world([0, cut.floor]), up: U, p: p.map(world), own, over: [] };
    // Where two ways share one road, the first strip marks it for both: its middle line crosses this mark.
    const a = line.p[0], b = line.p.at(-1), side = v => (b[0] - a[0]) * (v[1] - a[1]) - (b[1] - a[1]) * (v[0] - a[0]); for (let s = 0; s < q.strip; s++) { const { first, last, next } = this.strips[s]; if (next.includes(this.strips[q.strip])) continue; for (let i = first; i < last; i++) { const c = this.P[i], e = this.P[i + 1], m = side(c), n = side(e); if (m > 0 === n > 0) continue; const t = m / (m - n), v = c.map((w, k) => w + (e[k] - w) * t), l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, on = ((v[0] - a[0]) * (b[0] - a[0]) + (v[1] - a[1]) * (b[1] - a[1])) / l; if (on > 0 && on < 1 && Math.abs(v[2] - line.x[2]) < 25) line.over.push(i); } }
    return q.line = line;
  }
  // The same cut beyond the borders of the road: what one sees from above the middle, to the left and to the right, drawn with few straight strokes. [{ p: world points, own }], kept once worked out.
  rib(q) {
    if (q.rib) return q.rib; const line = this.line(q); q.rib = []; if (!line) return q.rib; const d = this.d, f = unit([q.f[0], q.f[1], Math.max(-.7, Math.min(.7, q.f[2]))]), S = unit(cross(f, [0, 0, 1])), U = cross(S, f), L = this.slicer.cut(line.x, f, S, U), roof = this.slicer.upright(L, 0).filter(h => h[0] > 8).sort((a, b) => a[0] - b[0])[0], O = [0, roof ? Math.min(45, roof[0] * .45) : 45], R = this.slicer.around(L, O), flat = p => { const v = p.map((x, k) => x - line.x[k]); return [v[0] * S[0] + v[1] * S[1] + v[2] * S[2], v[0] * U[0] + v[1] * U[1] + v[2] * U[2]]; }, a = flat(line.p[0])[0], b = flat(line.p.at(-1))[0], world = p => [0, 1, 2].map(k => line.x[k] + S[k] * p[0] + U[k] * p[1]);
    const out = s => s && Math.hypot(s[0][0] - O[0], s[0][1] - O[1]) < 300 && Math.hypot(s[1][0] - O[0], s[1][1] - O[1]) < 300 && ((s[0][0] + s[1][0]) / 2 < a + 1 || (s[0][0] + s[1][0]) / 2 > b - 1 || (s[0][1] + s[1][1]) / 2 > O[1]); const N = R.length; let start = R.findIndex(s => !out(s)); if (start < 0) return q.rib; let run = null; const runs = [];
    for (let i = 1; i <= N; i++) { const s = R[(start + i) % N]; if (!out(s)) { run = null; continue; } const last = run?.at(-1)[1]; if (!run || Math.hypot(s[0][0] - last[0], s[0][1] - last[1]) > 25) runs.push(run = []); run.push(s); } // a step of the rock is one line; a gap to what lies far behind is not
    for (const r of runs) { const p = [r[0][0]]; for (const s of r) { const e = p.at(-1); if (Math.hypot(s[0][0] - e[0], s[0][1] - e[1]) > 1) p.push(s[0]); p.push(s[1]); } const kept = thin(p, 7); let long = 0; for (let i = 1; i < kept.length; i++) long += Math.hypot(kept[i][0] - kept[i - 1][0], kept[i][1] - kept[i - 1][1]); if (long < 25) continue; const near = v => { let best = r[0], e = 1e9; for (const s of r) { const m = Math.hypot((s[0][0] + s[1][0]) / 2 - v[0], (s[0][1] + s[1][1]) / 2 - v[1]); if (m < e) { e = m; best = s; } } return d.owner[best[2]]; }; q.rib.push({ p: kept.map(world), own: kept.slice(1).map((v, i) => near([(v[0] + kept[i][0]) / 2, (v[1] + kept[i][1]) / 2])) }); }
    return q.rib;
  }
  // Those of the ways ahead, the nearest first. way: how far each point of the way is, Infinity where one does not go (lecture.js).
  ahead(way, eye, step) {
    this.pace(step); const reach = Math.max(REACH, step * 1.5), out = []; for (const q of this.stations) { if (!(Math.min(way[q.at], way[q.at + 1]) < reach + 400) || far(q.p, eye) > reach) continue; /* either end of its stretch: the points of the way are far apart, and the mark just before the craft lies past the last one */ const line = this.line(q); if (!line || line.over.some(i => way[i] < Infinity)) continue; const d = far(line.x, eye); if (d <= reach) out.push({ q, line, d }); }
    return out.sort((a, b) => a.d - b.d).map(m => ({ ...m, fade: Math.min(1, (reach - m.d) / 150) }));
  }
}
