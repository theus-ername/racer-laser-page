// A picture made of coloured lines -> one turn of a beam with five signals: X, Y, red, green, blue. For sosci and other colour scopes.
// sosci reads its inputs in this order, colours from 0 to 1, and draws brighter where the beam is slower: the speed is kept even, jumps are black.
export const WIRES = 5;
// How bright a stroke is on its way to the beam. What matters stays ahead, but nothing lags far behind: next to a craft at full light, a faint scenery looked switched off. The first fifth is only for what fades in and out.
const lift = i => i < .2 ? i / .2 * .55 : .55 + .45 * ((i - .2) / .8) ** .85;
export const light = s => s.group === 'fx' ? (.1 + .75 * s.intensity) * (s.e ?? 1) /* where flames and stars pile up, each gives less (strokes.js, calm) */ : s.group === 'loin' ? .2 + .2 * s.intensity : s.group === 'ciel' ? .42 : s.group === 'foule' ? .2 + .66 * s.intensity /* small figures pack their lines: at full light they are white spots */ : s.group.startsWith('pod/') ? (s.c ? .8 : .3 + .5 * s.intensity) * Math.max(.62, 1 - Math.max(0, (s.d || 0) - 40) / 420) * (s.e ?? 1) /* a far craft packs its lines into a small spot; and where they crowd together each gives less (strokes.js, even) */ : lift(s.intensity);
const len = p => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
export const turnSize = rate => { const f = Math.round(rate / 60); return f * Math.max(1, Math.ceil(1600 / f)); }; // whole sixtieths of a second, as sosci's own pictures, and at least 1600 points
export function route(lines, from = [0, 0]) { // nearest end next, drawn backwards if that is closer
  const left = lines.map(l => ({ ...l, a: l.p[0], b: l.p[l.p.length - 1] })), out = []; let [x, y] = from;
  while (left.length) { let best = 0, d = 1e9, back = false; for (let i = 0; i < left.length; i++) { const { a, b } = left[i], u = (a[0] - x) ** 2 + (a[1] - y) ** 2, v = (b[0] - x) ** 2 + (b[1] - y) ** 2; if (u < d) { d = u; best = i; back = false; } if (v < d) { d = v; best = i; back = true; } } const l = left[best]; left[best] = left[left.length - 1]; left.pop(); if (back) l.p = [...l.p].reverse(); out.push(l); [x, y] = l.p[l.p.length - 1]; } return out;
}
// A shorter round: any stretch of it turned back, or one line moved elsewhere, as long as that saves dark points.
export function shorten(path, opt, passes = 3) {
  const n = path.length; if (n < 4) return path; const P = path.slice(), a = l => l.p[0], b = l => l.p[l.p.length - 1], w = (p, q) => travel(Math.hypot(p[0] - q[0], p[1] - q[1]), opt) + Math.hypot(p[0] - q[0], p[1] - q[1]) * .5, flip = l => ({ ...l, p: [...l.p].reverse() });
  for (let pass = 0; pass < passes; pass++) { let better = false;
    for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { if (j - i > n - 2) continue; const before = P[(i + n - 1) % n], after = P[(j + 1) % n], old = w(b(before), a(P[i])) + w(b(P[j]), a(after)), now = w(b(before), b(P[j])) + w(a(P[i]), a(after)); if (now < old - .3) { const part = P.slice(i, j + 1).reverse().map(flip); P.splice(i, part.length, ...part); better = true; } }
    if (!better) break; }
  return P;
}
// lines: { p: [[x, y], ...], c: [r, g, b], i: light 0..1, priority }; n: samples of the turn
export function scanOptions(options = {}) {
  const count = (v, fallback) => Math.max(0, Math.min(12, Math.round(Number.isFinite(v) ? v : fallback)));
  return { corner: count(options.corner, 0), endpoint: count(options.endpoint, 0),
    blankBefore: count(options.blankBefore, options.rest ?? 2), blankAfter: count(options.blankAfter, options.rest ?? 2),
    jump: options.jump || .5, coarse: options.coarse || .045, level: options.level ?? .96, real: !!options.real, soft: options.soft ?? .6 }; // real: a path that mirrors with a mass can follow
}
// Points held at a corner: as many as the change of speed asks for. Between two tiny segments the beam is slow already and need not wait; at the end of a long straight line it must.
function rest(a, b, c, opt) {
  const go = (p, q) => { const x = q[0] - p[0], y = q[1] - p[1], w = Math.hypot(x, y), k = Math.max(1, Math.ceil(w / opt.coarse)) * opt.coarse; return [x / k, y / k]; }, u = go(a, b), v = go(b, c), turn = Math.hypot(v[0] - u[0], v[1] - u[1]); // 0 straight on, 1.4 a right angle at full speed, 2 back on itself
  return turn < opt.soft ? 0 : Math.min(opt.corner, Math.ceil(turn * opt.corner / 1.42));
}
export const JOINT = .014; // two ends closer than that are one: the beam goes on without going dark
// Dark points of a jump: enough for the mirrors to start, cross and stop.
export const travel = (d, opt) => d < JOINT ? 0 : opt.blankAfter + opt.blankBefore + Math.max(1, Math.ceil(d / opt.jump));
function sharp(p, i) {
  if (!i || i >= p.length - 1) return false;
  const a = p[i - 1], b = p[i], c = p[i + 1];
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
  const norm = Math.hypot(...u) * Math.hypot(...v);
  return Math.hypot(...u) >= .015 && Math.hypot(...v) >= .015 && (u[0] * v[0] + u[1] * v[1]) / norm < Math.SQRT1_2;
}
export function strokeCost(l, step, options = {}) {
  const opt = scanOptions(options);
  let count = 1 + 2 * opt.endpoint;
  for (let i = 1; i < l.p.length; i++) {
    count += Math.max(1, Math.ceil(Math.hypot(l.p[i][0] - l.p[i - 1][0], l.p[i][1] - l.p[i - 1][1]) / step));
    if (opt.real) { if (i < l.p.length - 1) count += l.kind === 'étoile' ? 0 : rest(l.p[i - 1], l.p[i], l.p[i + 1], opt); } else if (sharp(l.p, i)) count += opt.corner;
  }
  return count;
}
// A laser gives nothing below a certain level, and its brightest line should use all it has: the same order of brightness, from a quarter to full. What is out stays out.
export const glowing = (c, i, fire) => { const m = Math.max(...c), v = m * i; if (v <= .004) return [[0, 0, 0], 0]; const low = fire === 2 ? .4 : fire ? .14 : .26; return [c.map(k => k / m), Math.min(1, low + (1 - low) * Math.min(1, v / .85) ** .9)]; };
import { follow, keepRoute } from './suite.js';
export function turn(lines, n, options = {}) {
  const opt = scanOptions(options), { jump, coarse, level } = opt;
  let list = lines.filter(l => l.p.length > 1).map(l => ({ ...l, long: len(l.p) })).filter(l => l.long > 1e-4).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  const offered = list.length;
  const hop = (a, b) => opt.real ? travel(Math.hypot(a[0] - b[0], a[1] - b[1]), opt) : opt.blankBefore + opt.blankAfter + Math.min(4, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / jump));
  let path, step = coarse, dark = 0; const jumps = path => path.reduce((total, l, i) => total + hop(path[(i + path.length - 1) % path.length].p.at(-1), l.p[0]), 0);
  for (;;) {
    path = route(list); if (opt.real) path = shorten(path, opt); dark = jumps(path);
    // The round of the sweep before is kept as long as it costs little more: each line then comes back at an even pace, instead of flashing as the order is drawn anew.
    if (options.order?.length) { const same = keepRoute(list, options.order, follow(list, options.order)), more = jumps(same); if (opt.real) { const s = shorten(same, opt, 1), c = jumps(s); if (c <= dark + n * .04) { path = s; dark = c; } } else if (more <= dark + n * .05) { path = same; dark = more; } }
    const room = n - dark, all = s => path.reduce((t, l) => t + strokeCost(l, s, opt), 0);
    if (all(coarse) > room) {
      if (!list.length) break;
      list = list.slice(0, Math.max(0, list.length - Math.max(1, Math.ceil(list.length * .1))));
      continue;
    }
    let lo = 1e-3, hi = coarse;
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; all(m) > room ? lo = m : hi = m; }
    step = hi; // the pace of the beam, hence its light, changes by degrees: never faster than the points allow, never slower all at once
    if (options.pace) step = Math.max(hi, Math.min(coarse, options.pace * .96)); break;
  }
  // Few lines leave the beam time to go slowly, and all of them would shine: the light of a line does not depend on how many others there are.
  const gain = Math.max(.5, Math.min(1, (step / coarse) ** .85));
  const out = new Float32Array(n * WIRES); let o = 0, dwell = 0;
  const put = (x, y, r, g, b) => {
    if (o >= n) throw new Error('Dépassement du budget laser');
    const k = WIRES * o++;
    out[k] = Math.max(-1, Math.min(1, x * level)); out[k + 1] = Math.max(-1, Math.min(1, y * level));
    out[k + 2] = r; out[k + 3] = g; out[k + 4] = b;
  };
  path.forEach((l, i) => {
    const e = path[(i + path.length - 1) % path.length].p.at(-1), s = l.p[0];
    const d = Math.hypot(e[0] - s[0], e[1] - s[1]);
    if (opt.real) { // out of the last line, across and into the next one with a gentle start and stop; no dark point where they touch
      if (d >= JOINT) { for (let k = 0; k < opt.blankAfter; k++) put(...e, 0, 0, 0); const t = Math.max(1, Math.ceil(d / jump)); for (let k = 1; k <= t; k++) { const u = k / t, q = u * u * (3 - 2 * u); put(e[0] + (s[0] - e[0]) * q, e[1] + (s[1] - e[1]) * q, 0, 0, 0); } for (let k = 0; k < opt.blankBefore; k++) put(...s, 0, 0, 0); }
    } else {
      const t = Math.min(4, Math.ceil(d / jump));
      for (let k = 0; k < opt.blankAfter; k++) put(...e, 0, 0, 0);
      for (let k = 1; k <= t; k++) put(e[0] + (s[0] - e[0]) * k / t, e[1] + (s[1] - e[1]) * k / t, 0, 0, 0);
      for (let k = 0; k < opt.blankBefore; k++) put(...s, 0, 0, 0);
    }
    let c = l.c || [1, 1, 1], intensity = l.i ?? 1; const least = opt.real ? Math.min(.2, l.level ?? intensity) : 0; if (opt.real && l.level !== undefined) intensity = l.level * gain; else if (opt.real) [c, intensity] = glowing(c, intensity, l.src !== undefined || l.kind === 'étoile' ? 2 /* what burns or blows up is meant to be seen */ : l.group === 'fx');
    const ink = (p, repeats, value) => { for (let k = 0; k < repeats; k++) put(...p, ...c.map(v => v * value)); };
    ink(s, 1 + opt.endpoint, intensity); dwell += opt.endpoint;
    for (let j = 1; j < l.p.length; j++) {
      const a = l.p[j - 1], b = l.p[j], w = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(w / step));
      const even = Math.max(Math.min(least, intensity), intensity * Math.max(.45, Math.min(1, w / k / step)));
      for (let m = 1; m <= k; m++) ink([a[0] + (b[0] - a[0]) * m / k, a[1] + (b[1] - a[1]) * m / k], 1, even);
      const repeats = j === l.p.length - 1 ? opt.endpoint : opt.real ? l.kind === 'étoile' ? 0 /* a spark may have round tips: it is gone in a moment */ : rest(l.p[j - 1], l.p[j], l.p[j + 1], opt) : sharp(l.p, j) ? opt.corner : 0;
      ink(b, repeats, even); dwell += repeats;
    }
  });
  const used = o, z = path.length ? path.at(-1).p.at(-1) : [0, 0];
  while (o < n) put(...z, 0, 0, 0);
  return { out, used, step, gain, path, lines: path.length, offered, dark: dark / n, dwell };
}
