// Copied from Rémy's bench, vectrex/{trace,calibrage,clip}.js at ce217b1, by banc/prendre.mjs. Do not edit here.
/* Strokes made into a beam this console can follow. Everything here was tuned on Rémy's Vectrex through a
   camera, on 26 December 2026: vectrex/profils/ tells how. x and y in half-widths of the glass, 192 kHz. */
/* Runs are strokes already in order: { p: [[x, y], ...], cost: length of each piece, l: its light, long: their sum }.
   Fast jumps in the dark, a short rest on arrival, one speed when lit. `pace`: that speed, per sample. `spare`: what
   following the light will add to each run (see nette). `least`: samples given to the shortest, or they end before their light comes. `hz`: fewest and most pictures per second. */
function suite(runs, { pace = 0.012, jump = 0.05, rest = 5, spare = 9, least = 2, hz = [42, 110], rate = 192000 } = {}) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), out = [],
    jumps = runs.map(({ p }, i) => { const d = far(runs.at(i - 1).p.at(-1), p[0]); return d < 1e-6 ? 0 : rest + Math.ceil(d / jump); }), dark = jumps.reduce((a, b) => a + b, 0), lit = runs.reduce((m, s) => m + s.long, 0), more = runs.reduce((m, s) => m + spare + Math.max(0, least - s.long / pace), 0);
  // A light drawing comes round more often, a rich one is drawn faster.
  const n = Math.min(rate / hz[0], Math.max(rate / hz[1], dark + more + lit / pace)), speed = lit / (n - dark - more);
  if (!(speed > 0 && speed < 0.06)) return null;
  runs.forEach(({ p, cost, l, long }, i) => {
    if (jumps[i]) {
      const from = runs.at(i - 1).p.at(-1), m = jumps[i] - rest;
      for (let j = 1; j < jumps[i]; j++) { const u = Math.min(1, j / m); out.push(from[0] + (p[0][0] - from[0]) * u, from[1] + (p[0][1] - from[1]) * u, 0); }
    }
    const m = Math.max(least, Math.round(long / speed));
    for (let j = 0, k = 0, past = 0; j <= m; j++) {
      const at = (j / m) * long;
      while (k < cost.length - 1 && at > past + cost[k]) past += cost[k++];
      const u = cost[k] ? Math.min(1, (at - past) / cost[k]) : 1;
      out.push(p[k][0] + (p[k + 1][0] - p[k][0]) * u, p[k][1] + (p[k + 1][1] - p[k][1]) * u, l[k]);
    }
  });
  return Object.assign(Float32Array.from(out), { vitesse: speed });
}
/* Any drawing, as strokes { l: light, p: [[x, y], ...] }: the nearest next. A piece drawn twice by its stroke goes
   twice as fast: the same light as the rest. */
function trace(strokes, how) {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), todo = strokes.filter((s) => s.p.length > 1), runs = [];
  for (let at = [-1, 1]; todo.length; ) {
    let best = 0, back = false, d = 9;
    todo.forEach(({ p }, i) => [p[0], p[p.length - 1]].forEach((q, k) => { if (far(at, q) < d - 1e-9) (d = far(at, q)), (best = i), (back = !!k); }));
    const [s] = todo.splice(best, 1), p = back ? s.p.slice().reverse() : s.p, name = (i) => [p[i], p[i + 1]].map((q) => q.map((v) => v.toFixed(4)).join()).sort().join(" "), times = {};
    for (let i = 0; i < p.length - 1; i++) times[name(i)] = (times[name(i)] || 0) + 1;
    const cost = p.slice(1).map((q, i) => far(p[i], q) / times[name(i)]);
    runs.push({ p, cost, l: cost.map(() => s.l ?? 1), long: cost.reduce((a, b) => a + b, 0) });
    at = p[p.length - 1];
  }
  const out = suite(runs, how);
  if (!out) throw Error(`trop de traits : ${runs.length}`);
  return out;
}


/* Fits a picture to the glass of one Vectrex. A picture is given in half-widths of the screen:
   x from -1 to 1 across, y up, the same length both ways, so a circle stays a circle.
   Out come the two wires, -1 to 1. First the way up (`sens`, tried one by one on the
   tube), then size, lean, nine points that bend the whole picture (`points`), and twenty-five
   that move only what is around them (`fins`). */
/* The glass. Size: an original overlay, 164 x 209 mm (gamingdiy.com, and a museum's record).
   Corners and bulging sides: measured on the linearity chart of the service manual, page 18. */
const ECRAN = { large: 164, haut: 209, coin: 12, flanc: 0.061, voute: 0.035 };
const NEUF = [-1, 0, 1].flatMap((v) => [-1, 0, 1].map((u) => [u, v]));
const FINS = [-1, -0.5, 0, 0.5, 1].flatMap((v) => [-1, -0.5, 0, 0.5, 1].map((u) => [u, v])), finOf = ([u, v]) => Math.round((v + 1) * 2) * 5 + Math.round((u + 1) * 2);
/* The eight ways to turn and mirror a picture; the last four lay it on its side, for swapped wires.
   [a, b, c, d]: x' = ax + by, y' = cx + dy. */
const SENS = [[1, 0, 0, 1], [-1, 0, 0, -1], [-1, 0, 0, 1], [1, 0, 0, -1], [0, 1, -1, 0], [0, -1, 1, 0], [0, 1, 1, 0], [0, -1, -1, 0]];
const turned = (s, [x, y]) => [s[0] * x + s[1] * y + 0, s[2] * x + s[3] * y + 0];
const REGLAGES = { // name, start, least, most
  all: ["Échelle générale", 1, 0.5, 1],
  cx: ["Position ↔", 0, -0.5, 0.5], cy: ["Position ↕", 0, -0.5, 0.5], w: ["Largeur", 0.78, 0.3, 1], h: ["Hauteur", 1, 0.3, 1],
  turn: ["Rotation", 0, -10, 10], lean: ["Penché", 0, -0.2, 0.2],
  large: ["Écran : largeur (mm)", ECRAN.large, 100, 250], haut: ["Écran : hauteur (mm)", ECRAN.haut, 100, 250], coin: ["Écran : arrondi des coins (mm)", ECRAN.coin, 0, 70],
  flanc: ["Écran : bombé des côtés", ECRAN.flanc, 0, 0.15], voute: ["Écran : bombé haut et bas", ECRAN.voute, 0, 0.15],
  elan: ["Z : coup de pouce au départ", 0.8, 0, 2],
  tot: ["Z : allumer plus tôt (µs)", 0, -400, 600], tard: ["Z : éteindre plus tard (µs)", 0, -400, 600],
  net: ["Z : fin de trait nette (µs)", 20, 0, 100], dep: ["Z : départ retenu (µs)", 20, 0, 100],
};
const PULL = 0.25;
/* Anything missing or out of range goes back to its start: a saved file is not trusted. */
function calibrage(from) {
  const c = {}, near = (v, a, b, start) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : start);
  for (const [k, [, start, a, b]] of Object.entries(REGLAGES)) c[k] = near(from?.[k], a, b, start);
  c.points = NEUF.map((_, i) => [0, 1].map((k) => near(from?.points?.[i]?.[k], -PULL, PULL, 0)));
  c.fins = FINS.map((_, i) => [0, 1].map((k) => near(from?.fins?.[i]?.[k], -PULL, PULL, 0)));
  c.sens = SENS.find((s) => String(s) === String(from?.sens)) || SENS[0];
  c.flipX = !!from?.flipX;
  c.flipY = !!from?.flipY;
  return c;
}
/* How much each of five points in a row weighs at t: a smooth curve through them (Catmull-Rom). */
function five(t) {
  const p = Math.min(4, Math.max(0, (t + 1) * 2)), i = Math.min(3, Math.floor(p)), f = p - i, w = [0, 0, 0, 0, 0],
    put = (n, v) => (n < 0 ? ((w[0] += 2 * v), (w[1] -= v)) : n > 4 ? ((w[4] += 2 * v), (w[3] -= v)) : (w[n] += v));
  put(i - 1, (-f * f * f + 2 * f * f - f) / 2);
  put(i, (3 * f * f * f - 5 * f * f + 2) / 2);
  put(i + 1, (-3 * f * f * f + 4 * f * f + f) / 2);
  put(i + 2, (f * f * f - f * f) / 2);
  return w;
}
function warp(c) {
  const thirds = (t) => [(t * (t - 1)) / 2, 1 - t * t, (t * (t + 1)) / 2], cos = Math.cos((c.turn * Math.PI) / 180), sin = Math.sin((c.turn * Math.PI) / 180), k = c.large / c.haut;
  return (x, y) => {
    const [u, v] = turned(c.sens, [x, y * k]), U = thirds(u), V = thirds(v), P = five(u), Q = five(v);
    let a = u * c.w + v * c.lean, b = v * c.h;
    for (let i = 0; i < 9; i++) {
      const near = U[i % 3] * V[(i / 3) | 0];
      a += near * c.points[i][0];
      b += near * c.points[i][1];
    }
    for (let i = 0; i < 25; i++) {
      const near = P[i % 5] * Q[(i / 5) | 0];
      if (near) (a += near * c.fins[i][0]), (b += near * c.fins[i][1]);
    }
    if (c.flipX) a = -a;
    if (c.flipY) b = -b;
    return [(a * cos - b * sin + c.cx) * c.all, (a * sin + b * cos + c.cy) * c.all];
  };
}
/* Pulls the point seen at `at` on the glass (-1 to 1 both ways) by (dx, dy) half-screens. */
function pulled(c, at, dx, dy) {
  const i = finOf(turned(c.sens, at)), [u, v] = turned(c.sens, [dx, dy]), fins = c.fins.slice();
  fins[i] = [fins[i][0] + u * c.w + v * c.lean, fins[i][1] + v * c.h];
  return calibrage({ ...c, fins });
}
/* The light and the beam do not come out together: on this tube the light is slower to come than to go.
   Each lit stretch starts `tot` and ends `tard` microseconds apart from its place; the picture is a loop. */
function recale(frame, c, rate = 192000) {
  const n = frame.length / 3, a = Math.round((c.tot * rate) / 1e6), b = Math.round((c.tard * rate) / 1e6);
  if (!a && !b) return frame;
  // Widened, a sample takes the brightest of its neighbours; narrowed, the darkest.
  const wide = a + b >= 0, from = wide ? -b : a, to = wide ? a : -b, out = Float32Array.from(frame), at = (i) => frame[(((i % n) + n) % n) * 3 + 2], beats = (x, y) => (wide ? x >= y : x <= y), line = [];
  let head = 0;
  for (let i = from; i < n + to; i++) {
    while (line.length > head && beats(at(i), at(line[line.length - 1]))) line.pop();
    line.push(i);
    const k = i - to;
    if (k < 0) continue;
    while (line[head] < k + from) head++;
    out[k * 3 + 2] = at(line[head]);
  }
  return out;
}
/* The light comes and goes more slowly than the beam moves: filmed, a stroke ended in a fade, and the shortest
   were over before their light had come. So the beam follows the light: it starts as the light rises (`dep`,
   the time to reach two thirds) and slows down as it dies (`net`, the time to fall to a third). Every millimetre
   then gets the same light, however short the stroke. X and Y never leave the drawing nor go faster than drawn;
   the picture gets longer, but never under 40 times per second. */
function nette(frame, c, rate = 192000, least = 40) {
  const n = frame.length / 3, up = (c.dep * rate) / 1e6, down = (c.net * rate) / 1e6, most = Math.floor(rate / least), lit = (i) => frame[(((i % n) + n) % n) * 3 + 2] > 0;
  let first = -1;
  for (let i = 0; i < n && first < 0; i++) if (lit(i) && !lit(i - 1)) first = i;
  if (first < 0 || (up < 0.3 && down < 0.3)) return frame;
  const rise = up < 0.3 ? 1 : 1 - Math.exp(-1 / up), fall = down < 0.3 ? 0 : Math.exp(-1 / down), after = fall / (1 - fall);
  const at = (s) => { const i = Math.floor(s), u = s - i, a = ((i % n) + n) % n, b = (a + 1) % n; return [0, 1].map((k) => frame[a * 3 + k] * (1 - u) + frame[b * 3 + k] * u); };
  for (let tail = Math.ceil(down * (c.queue ?? 3)); tail >= 0; tail--) {
    const out = [];
    for (let i = first; i < first + n && out.length <= most * 3; ) {
      let end = i;
      while (lit(end + 1) && end + 1 < first + n) end++;
      const z = (s) => frame[(Math.round(s) % n) * 3 + 2];
      let s = i, light = 0;
      out.push(...at(s), z(s));
      while (s + light * after < end - 1e-6) (light += (1 - light) * rise), (s = Math.min(end, s + light)), out.push(...at(s), z(s));
      for (let j = 0; j < tail && s < end - 0.02; j++) (light *= fall), (s = Math.min(end, s + light)), out.push(...at(s), 0);
      while (s < end - 0.02) (s = Math.min(end, s + 1)), out.push(...at(s), 0); // no time to slow down further: never a leap
      for (i = end + 1; i < first + n && !lit(i); i++) out.push(...at(i), 0);
    }
    if (out.length <= most * 3) return Float32Array.from(out);
  }
  return frame;
}
function mapped(frame, c, ready = false) {
  if (!ready) frame = nette(recale(frame, c), c);
  const at = warp(c), out = new Float32Array(frame.length);
  for (let i = 0; i < frame.length; i += 3) {
    const [x, y] = at(frame[i], frame[i + 1]);
    (out[i] = x), (out[i + 1] = y), (out[i + 2] = frame[i + 2]);
  }
  return out;
}
/* The outline of the glass, both axes, a circle of 120 mm (a CD), and a pennant at the top right, in one stroke:
   without Z the beam cannot be put out. A small square marks the point being pulled. */
function mire(c, chosen = -1) {
  const k = c.haut / c.large, round = 60 / (c.large / 2) > 0.95 ? 0.95 : 60 / (c.large / 2), r = Math.min(c.coin / (c.large / 2), 0.9), quarter = (cx, cy, from) => Array.from({ length: 13 }, (_, i) => { const a = from - (i / 12) * (Math.PI / 2); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }),
    bulge = ([x, y]) => [x * (1 - c.flanc * (y / k) ** 2), y * (1 - c.voute * x * x)], side = (a, b) => Array.from({ length: 9 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]),
    edge = (from, corner, to) => [...side(from, corner[0]), ...corner, ...side(corner[12], to)].map(bulge),
    left = [-1, 0], top = [0, k], right = [1, 0], bottom = [0, -k], tl = quarter(r - 1, k - r, Math.PI), tr = quarter(1 - r, k - r, Math.PI / 2), br = quarter(1 - r, r - k, 0), bl = quarter(r - 1, r - k, -Math.PI / 2),
    ring = Array.from({ length: 73 }, (_, i) => { const a = Math.PI - (i / 72) * 2 * Math.PI; return [round * Math.cos(a), round * Math.sin(a)]; });
  let path = [...edge(left, tl, top), ...edge(top, tr, right), ...edge(right, br, bottom), ...edge(bottom, bl, left), ...ring, [0, 0], ...edge(top, tr, right).reverse(), [0, 0.88 * k], [0.16, 0.82 * k], [0, 0.76 * k], [0, 0], ...edge(bottom, bl, left)];
  if (FINS[chosen]) {
    const [u, v] = FINS[chosen], to = [u, v * k], far = (p) => Math.hypot(p[0] - to[0], p[1] - to[1]), at = path.reduce((best, p, i) => (far(p) < far(path[best]) - 1e-9 ? i : best), 0), [x, y] = path[at], e = 0.06;
    path.splice(at + 1, 0, [x + e, y], [x + e, y + e], [x - e, y + e], [x - e, y - e], [x + e, y - e], [x + e, y], [x, y]);
  }
  return path;
}
/* The outline alone: the first stroke of the chart. */
const verre = (c) => mire(c).slice(0, 124);


/* V6: the clip on a Vectrex. The engine picks the strokes with what a stroke really costs on this console, in a
   picture as tall as its glass; here they become one cycle, calibrated, ready for the guard. Runs in the beam worker. */
/* Lines of the glass, a little inside its edges: the top is where Rémy's picture meets the guard's limit. */
const VERRE = 0.965, HAUT_VERRE = 1.25;
/* This beam is slower than the one made for Sosci: the page's screen shows it with less light, or all turns white. */
const APERCU = 0.3;
/* What the engine is asked for, over the page's own settings: everything it sees, no choice made for lack of time.
   The beam then follows the shortest way (chemin) and finds the time itself (cycle). */
const TOUT = 3; // pictures per second, for the engine's budget only: room for some 3000 strokes
const demande = () => ({ sampleRate: 192000, hz: TOUT, minimumAdaptiveHz: TOUT, adaptive: true, adaptiveFrequency: false, strokeBudget: true, directJumps: true, xyOnly: false, colour: false, invertZ: false, zg: 1, zo: 0, rotation: 0, offsetX: 0, offsetY: 0, dwell: 0, lag: 0, lead: 0, delay: 0, corner: 0, density: 40, adaptiveDensityFloor: 40 });
const SAUT = 10;
/* What Rémy's tube likes best, filmed against every vector of the engine on 26 December 2026. `images`, `plancher`:
   pictures per second, asked and least. `lent`, `vite`: samples for one half-width of stroke, usual and least; `saut`:
   the same for a jump. `repos`, `mini`: samples of rest after a jump, and for the shortest stroke. `dep`, `net`:
   microseconds the beam waits for the light, and slows down with it. `pale`: least light of a stroke. `ecart`:
   millimetres under which lines of the car are one. `taille`, `dx`, `dy`, `tour`: on the glass, over the calibration,
   in per cent, millimetres and degrees. */
const CONSEILS = { images: 30, plancher: 15, vite: 34, lent: 62, saut: 14.7, repos: 2, mini: 7, dep: 9, net: 12, pale: 0.45, ecart: 0.85, chemin: true, taille: 100, dx: 0, dy: 0, tour: 0 };
/* Strokes of the car that run side by side closer than the beam is wide, 0.85 mm, are one line on the glass, only
   brighter: the longest stays. Those kept in the picture before come first, so that none flickers. */
let gardes = new Set();
function eclaircir(paths, mm = CONSEILS.ecart) {
  const ecart = mm / 84.5;
  const cars = [], others = [];
  for (const t of paths) (t.group.startsWith("car/") && t.p.length > 1 ? cars : others).push(t);
  const long = (p) => { let n = 0; for (let i = 1; i < p.length; i++) n += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return n; };
  const sized = cars.map((t) => ({ t, long: long(t.p) })).sort((a, b) => b.long * (gardes.has(b.t.id) ? 1.5 : 1) - a.long * (gardes.has(a.t.id) ? 1.5 : 1)), pieces = [], kept = [];
  for (const { t } of sized) {
    const { p } = t, n = p.length - 1;
    let total = 0, beside = 0;
    for (let k = 1; k <= n; k++) {
      const [ax, ay] = p[k - 1], dx = p[k][0] - ax, dy = p[k][1] - ay, l = Math.hypot(dx, dy);
      if (!l) continue;
      for (const u of [0.17, 0.5, 0.83]) {
        const x = ax + dx * u, y = ay + dy * u;
        total += l;
        for (const q of pieces) {
          if (Math.abs(dx * q.dy - dy * q.dx) > 0.17 * l * q.l) continue; // more than 10 degrees apart
          const v = ((x - q.x) * q.dx + (y - q.y) * q.dy) / (q.l * q.l);
          if (v < -0.02 || v > 1.02 || Math.abs((x - q.x) * q.dy - (y - q.y) * q.dx) > ecart * q.l) continue;
          beside += l;
          break;
        }
      }
    }
    if (total && beside > total * 0.65) continue;
    kept.push(t);
    for (let k = 1; k <= n; k++) { const [x, y] = p[k - 1], dx = p[k][0] - x, dy = p[k][1] - y, l = Math.hypot(dx, dy); if (l > 0.02) pieces.push({ x, y, dx, dy, l }); }
  }
  gardes = new Set(kept.map((t) => t.id));
  // A crumb alone, under 1.5 mm, is a dot.
  const all = others.concat(kept), ends = new Map(), name = (q) => Math.round(q[0] * 500) + "," + Math.round(q[1] * 500);
  for (const { p } of all) for (const q of [p[0], p.at(-1)]) ends.set(name(q), (ends.get(name(q)) || 0) + 1);
  return all.filter((t) => /^(smiley|geant|glyph|tunnel)/.test(t.group) || long(t.p) > 0.018 || ends.get(name(t.p[0])) > 1 || ends.get(name(t.p.at(-1))) > 1);
}
/* The shortest way through the runs: always the nearest end next, drawn from there; then stretches are turned round
   while that shortens the way. The engine orders its strokes for a display that jumps for free: here the beam
   would spend half its time crossing the glass. */
function chemin(runs) {
  const n = runs.length;
  if (n < 3) return runs;
  const ax = new Float64Array(n), ay = new Float64Array(n), bx = new Float64Array(n), by = new Float64Array(n);
  runs.forEach(({ p }, i) => ((ax[i] = p[0][0]), (ay[i] = p[0][1]), (bx[i] = p.at(-1)[0]), (by[i] = p.at(-1)[1])));
  const left = Int32Array.from({ length: n }, (_, i) => i), order = new Int32Array(n), flip = new Uint8Array(n);
  let x = -1, y = 1.2, many = n;
  for (let k = 0; k < n; k++) {
    let best = 0, back = 0, d = 1e9;
    for (let j = 0; j < many; j++) {
      const i = left[j], a = (ax[i] - x) ** 2 + (ay[i] - y) ** 2, b = (bx[i] - x) ** 2 + (by[i] - y) ** 2;
      if (a < d) (d = a), (best = j), (back = 0);
      if (b < d) (d = b), (best = j), (back = 1);
    }
    const i = left[best];
    left[best] = left[--many];
    order[k] = i;
    flip[k] = back;
    x = back ? ax[i] : bx[i];
    y = back ? ay[i] : by[i];
  }
  // Ends of the run at place k, in the direction it is drawn.
  const inX = (k) => (flip[k] ? bx : ax)[order[k]], inY = (k) => (flip[k] ? by : ay)[order[k]], outX = (k) => (flip[k] ? ax : bx)[order[k]], outY = (k) => (flip[k] ? ay : by)[order[k]];
  for (let pass = 0, better = true; better && pass < 4; pass++) {
    better = false;
    for (let i = 0; i < n - 2; i++) {
      const x0 = outX(i), y0 = outY(i), here = Math.hypot(inX(i + 1) - x0, inY(i + 1) - y0);
      if (here < 0.05) continue;
      for (let j = i + 1; j < n; j++) {
        const k = (j + 1) % n, now = here + Math.hypot(inX(k) - outX(j), inY(k) - outY(j)), then = Math.hypot(outX(j) - x0, outY(j) - y0) + Math.hypot(inX(k) - inX(i + 1), inY(k) - inY(i + 1));
        if (then > now - 1e-6) continue;
        for (let a = i + 1, b = j; a <= b; a++, b--) {
          const o = order[a], f = flip[a];
          (order[a] = order[b]), (flip[a] = 1 - flip[b]);
          if (a !== b) (order[b] = o), (flip[b] = 1 - f);
        }
        better = true;
        break;
      }
    }
  }
  return Array.from(order, (i, k) => (flip[k] ? { ...runs[i], p: runs[i].p.slice().reverse(), cost: runs[i].cost.slice().reverse(), l: runs[i].l.slice().reverse() } : runs[i]));
}
function cycle(steps, given) {
  const v = { ...CONSEILS, ...given };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), runs = [];
  for (const { p, g, intensity, passes = 1 } of steps) {
    let run = runs.at(-1);
    if (!run || far(run.p.at(-1), p[0]) > 1e-3) runs.push((run = { p: [p[0].slice(0, 2)], cost: [], l: [], long: 0 }));
    for (let i = 1; i < p.length; i++) {
      // The faint, reflections first, are raised: under half of the light, this tube shows nothing of a fast beam.
      const cost = far(p[i - 1], p[i]) / passes;
      if (!(cost > 0)) continue;
      run.p.push(p[i].slice(0, 2));
      run.cost.push(cost);
      run.l.push(Math.max(v.pale, Math.min(1, intensity * (g ? (g[i - 1] + g[i]) / 2 : 1)) ** 0.45));
      run.long += cost;
    }
  }
  let kept = runs.filter((r) => r.long > 0.006), frame = null;
  if (v.chemin) kept = chemin(kept);
  /* First the asked rate, as fast as the light allows; then fewer pictures, down to `plancher`; only then do the
     shortest give way. */
  const how = { jump: 1 / v.saut, rest: v.repos, spare: Math.round((v.dep + 1.5 * v.net) * 0.15), least: v.mini, pace: 1 / v.lent }, fast = 1 / Math.min(v.vite, v.lent), floor = Math.min(v.images, v.plancher), top = Math.max(60, v.images);
  while (kept.length) {
    frame = suite(kept, { ...how, hz: [v.images, top] });
    if (frame && frame.vitesse <= fast) break;
    frame = suite(kept, { ...how, pace: fast, hz: [floor, top] });
    if (frame && frame.vitesse <= fast * 1.001) break;
    // What each costs, to drop at once as many as needed.
    const cost = (r) => how.rest + how.spare + Math.max(how.least, r.long / fast), order = kept.map((r) => r.long).sort((a, b) => a - b), over = kept.reduce((m, r) => m + cost(r), 0) - 192000 / floor;
    let gone = 0, least = order[Math.floor(order.length * 0.04)];
    for (let i = 0; i < order.length && gone < over; i++) (gone += cost({ long: order[i] })), (least = Math.max(least, order[i]));
    kept = kept.filter((r) => r.long > least);
    frame = null;
  }
  // Nothing to show: the beam still runs round a wide circle, dark.
  if (!frame) return { frame: Float32Array.from({ length: 4800 }, (_, i) => { const a = (((i / 3) | 0) / 1600) * 2 * Math.PI; return [0.8 * Math.cos(a), 0.8 * Math.sin(a), 0][i % 3]; }), runs: 0 };
  // A simple drawing leaves time to spare: its beam is slower, so its light is lowered, to spare the tube as well.
  const calm = Math.max(0.4, Math.min(1, frame.vitesse * v.lent));
  if (calm < 1) for (let i = 2; i < frame.length; i += 3) frame[i] *= calm;
  return { frame: nette(frame, { ...v.cal, net: v.net, dep: v.dep, queue: 1.5 }, 192000, floor * 0.92), runs: kept.length };
}
/* Completes the compiled frame: what goes to the console, and the same picture for the page's screen, where 1 is the
   edge of the glass. */
function remplir(frame, given) {
  const v = { ...CONSEILS, ...given }, grow = (VERRE * v.taille) / 100, C = Math.cos((v.tour * Math.PI) / 180) * grow, S = Math.sin((v.tour * Math.PI) / 180) * grow;
  const { frame: d, runs } = cycle(frame.steps, v), n = d.length / 3, at = warp(v.cal), sent = new Float32Array(n * 3);
  delete frame.steps;
  Object.assign(frame, { f: new Float32Array(n * 2), z: new Float32Array(n), kind: new Uint8Array(n), intensities: new Float32Array(n), rgb: null, black: 0, lightVaries: true, lightDensity: 62 / VERRE, effectiveHz: 192000 / n, vectrexTraits: runs });
  for (let i = 0; i < n; i++) {
    const x = d[i * 3] * C - d[i * 3 + 1] * S + v.dx / 84.5, y = d[i * 3] * S + d[i * 3 + 1] * C + v.dy / 84.5, z = d[i * 3 + 2], q = at(x, y);
    sent[i * 3] = q[0], sent[i * 3 + 1] = q[1], sent[i * 3 + 2] = z;
    frame.f[i * 2] = x, frame.f[i * 2 + 1] = y, frame.z[i] = z * APERCU, frame.intensities[i] = z, frame.kind[i] = z > 0 ? 1 : 0;
  }
  frame.vectrex = sent;
}


export { CONSEILS, cycle, suite, chemin, warp, mapped, calibrage, verre, nette };
export const CALIBRAGE = {"all": 0.912, "cx": 0.04, "cy": -0.114, "w": 0.794, "h": 1, "turn": -0.3, "lean": 0.012, "large": 169, "haut": 210, "coin": 10, "flanc": 0.084, "voute": 0.018, "elan": 0.8, "tot": 0, "tard": 0, "net": 20, "dep": 20, "points": [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], "fins": [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], "sens": [1, 0, 0, 1], "flipX": true, "flipY": true};
export const GARDE = "/* The last thing before the sound card, when a Vectrex is behind it. Whatever the page asks,\n   what leaves here stays inside MOST, and lights the beam only while it moves. The console's own\n   brightness knob can light the beam without us: so once connected the beam never rests. Between\n   two pictures it runs round a wide circle that slowly breathes, and no picture is smaller than LEAST.\n   1 is the card's full scale: 8.7 V at most on a Studio 1824c (+18 dBu).\n   xy: the size at which the reference cube fills the tube, measured on 26 December 2026 with\n   X and Y on the Main outputs. zVolts: 2.5 V, the top of the console's own brightness signal in the\n   repair manual. By the schematic that is some 12 mA and 0.4 W in Q503 (2SC1921, rated 50 mA and\n   0.6 W); nothing below 0 V, which the input transistor stands only to -5 V or so. A mono cable may\n   bring half of the card's voltage: the share allowed is worked out from the volts measured at the\n   end of the cable, and from the card's 8.7 V as long as nobody measured. step: the furthest X or Y\n   goes in one sample at 192 kHz, centre to edge in 0.1 ms, as the console draws its own strokes. */\nconst MOST = { xy: 0.72, zVolts: 2.5, fixed: 0.1, step: 0.0375 }, LEAST = 0.3, BEEP = 0.05, SOFT = 0.1,\n  shareZ = (full) => MOST.zVolts / Math.min(8.8, Math.max(4.2, Number.isFinite(full) ? full : 8.7));\nclass Garde extends AudioWorkletProcessor {\n  constructor({ processorOptions: { wires, seconds = 60 } }) {\n    super();\n    Object.assign(this, { wires, seconds, frame: null, next: null, i: 0, open: false, reason: \"arrêt\", xy: 0, z: 0, wantXY: 0, wantZ: 0, topZ: 0, floor: 0, fixed: null, volts: 0, left: 0, lit: false, x: 0, y: 0, idle: null, wait: 1, turn: 0, vol: SOFT, wantVol: SOFT, full: 1, mostZ: shareZ(), probe: 0, push: 0, warm: 0 });\n    this.rest();\n    this.port.onmessage = ({ data }) => this.told(data);\n  }\n  rest() {\n    Object.assign(this, { armed: 0, still: 0, ax: 9, ay: 9, count: 0, x0: 9, x1: -9, y0: 9, y1: -9, moving: false, peak: [0, 0, 0], low: [0, 0, 0], dark: 0, seen: 0 });\n  }\n  told(d) {\n    const level = (v, most) => (Number.isFinite(v) ? Math.min(most, Math.max(0, v)) : 0);\n    if (d.frame) this.next = d.frame; // x, y between -1 and 1, light between 0 and 1\n    if (d.idle) {\n      // Where the glass is, on the wires: centre and half-sizes, kept wide and inside the limits.\n      const half = (v) => Math.min(0.9, Math.max(0.45, Number.isFinite(v) ? v : 0.6)), r = [half(d.idle.rx), half(d.idle.ry)], at = (v, k) => Math.min(1 - r[k], Math.max(r[k] - 1, Number.isFinite(v) ? v : 0));\n      this.idle = { rx: r[0] * MOST.xy, ry: r[1] * MOST.xy, cx: at(d.idle.cx, 0) * MOST.xy, cy: at(d.idle.cy, 1) * MOST.xy };\n    }\n    if (\"xy\" in d) this.wantXY = Math.max(MOST.xy * LEAST, level(d.xy, MOST.xy));\n    // Z is taken up or let go without cutting X and Y; always from nothing, and never on their wires.\n    if (\"wireZ\" in d) {\n      this.wires = [this.wires[0], this.wires[1], Number.isInteger(d.wireZ) && !this.wires.slice(0, 2).includes(d.wireZ) ? d.wireZ : -1];\n      this.wantZ = this.z = this.armed = this.beep = this.probe = 0;\n    }\n    // To find the Z socket with headphones: a faint beep instead of the light, a minute at most.\n    // It stays below what lights the tube, and any change of the Z wire ends it.\n    if (\"beep\" in d) this.beep = d.beep && this.wires[2] >= 0 ? 60 * sampleRate : 0;\n    // The general volume, for sockets without a knob: always from SOFT, never below it. `full` is the\n    // volume at which the picture fills the tube.\n    if (\"vol\" in d) this.wantVol = Math.max(SOFT, level(d.vol, 1));\n    if (\"full\" in d) this.full = Math.max(SOFT, level(d.full, 1) || 1);\n    // Below `floor` the tube stays dark: the faintest stroke starts there, and dark stays at zero.\n    if (\"zVolts\" in d) (this.mostZ = shareZ(d.zVolts)), (this.wantZ = this.topZ = this.z = 0);\n    // A steady tenth of full scale on Z for a voltmeter, a minute at most; X and Y keep moving.\n    if (\"probe\" in d) this.probe = d.probe && this.wires[2] >= 0 ? 60 * sampleRate : 0;\n    // The tube's light comes up slowly: 56 % at the start of a stroke, the rest in 0.27 ms, as filmed on\n    // 26 December 2026. `push` adds what is missing, and dies away as the light comes. The steady light\n    // leaves room for it under the ceiling, or a slider set to the top would leave nothing to push with.\n    if (\"push\" in d) this.push = level(d.push, 2);\n    if (\"floor\" in d) this.floor = level(d.floor, this.mostZ);\n    if (\"topZ\" in d) this.topZ = level(d.topZ, this.mostZ);\n    if (\"z\" in d) this.wantZ = level(d.z, this.mostZ);\n    if (d.seconds) this.seconds = Math.min(600, level(d.seconds, 600) || 60);\n    // A fixed voltage on one wire, for a voltmeter: never at the same time as a picture.\n    if (d.fixed && !this.open) this.fixed = { wire: d.fixed.wire, level: level(d.fixed.level, MOST.fixed) }, (this.left = 30 * sampleRate);\n    if (d.open && this.wantXY && this.open) this.left = this.seconds * sampleRate; // already there: asked again, it must not start over\n    else if (d.open && this.wantXY) this.fixed = null, this.rest(), (this.open = true), (this.reason = \"\"), (this.left = this.seconds * sampleRate);\n    if (d.open === false) this.close(\"arrêt\");\n    if (d.stay && this.open) this.left = this.seconds * sampleRate;\n  }\n  close(reason) {\n    this.open = false;\n    this.fixed = null;\n    this.reason = reason;\n  }\n  process(_, [out]) {\n    const n = out[0].length, up = MOST.xy / (1.5 * sampleRate), fade = 1 / (0.03 * sampleRate), round = (2 * Math.PI * 150) / sampleRate, breath = (2 * Math.PI) / (23 * sampleRate), step = (MOST.step * 192000) / sampleRate, warming = 1 - Math.exp(-1 / (265e-6 * sampleRate)), upZ = this.mostZ / (3 * sampleRate), downZ = this.mostZ / (0.002 * sampleRate),\n      put = (wire, at, v) => { if (out[wire]) out[wire][at] = v; }, [wx, wy, wz] = this.wires;\n    for (let j = 0; j < n; j++) {\n      if ((this.open || this.fixed) && --this.left <= 0) this.close(\"minuterie\");\n      const goal = this.fixed ? this.fixed.level : 0;\n      this.volts += Math.max(-MOST.fixed / (0.02 * sampleRate), Math.min(MOST.fixed / (0.05 * sampleRate), goal - this.volts));\n      if (this.fixed) this.lastWire = this.fixed.wire;\n      if (this.volts > 1e-7) {\n        this.xy = this.z = this.x = this.y = 0;\n        this.wait = 1;\n        put(this.lastWire, j, this.volts);\n        continue;\n      }\n      if (this.next && this.i === 0) (this.frame = this.next), (this.next = null);\n      const f = this.frame, k = this.i * 3;\n      let x = f ? f[k] : 0, y = f ? f[k + 1] : 0, light = f ? f[k + 2] : 0;\n      this.i = f ? (this.i + 1) % (f.length / 3) : 0;\n      if (this.open && !(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(light))) this.close(\"signal illisible\");\n      if (!Number.isFinite(x + y + light)) x = y = light = 0;\n\n      // The light goes out first; then the picture melts into the circle, never through a dot.\n      const goalZ = this.open && this.armed >= sampleRate ? Math.min(this.wantZ, this.topZ) : 0;\n      this.z += Math.max(-downZ, Math.min(upZ, goalZ - this.z));\n      if (this.wait >= 1) this.xy = this.open ? this.wantXY : 0;\n      else if (this.open) this.xy += Math.max(-up, Math.min(up, this.wantXY - this.xy));\n      const alone = !this.open && this.z <= 0;\n      this.wait = Math.max(0, Math.min(1, this.wait + (alone ? fade : this.open ? -fade : 0)));\n      x = Math.max(-MOST.xy, Math.min(MOST.xy, x * this.xy));\n      y = Math.max(-MOST.xy, Math.min(MOST.xy, y * this.xy));\n      if (this.wait > 0) {\n        const c = this.idle, size = c ? 0.8 + 0.2 * Math.sin((this.pace = ((this.pace || 0) + breath) % (2 * Math.PI))) : 0, a = (this.turn = (this.turn + round) % (2 * Math.PI)), w = this.wait * this.wait * (3 - 2 * this.wait);\n        x = x * (1 - w) + (c ? c.cx + c.rx * size * Math.cos(a) : 0) * w;\n        y = y * (1 - w) + (c ? c.cy + c.ry * size * Math.sin(a) : 0) * w;\n      }\n      // Never faster than the console's own beam; dark until it has caught up.\n      const late = Math.abs(x - this.x) > step || Math.abs(y - this.y) > step;\n      x = this.x += Math.max(-step, Math.min(step, x - this.x));\n      y = this.y += Math.max(-step, Math.min(step, y - this.y));\n\n      // Moving: over each 25 ms the picture must spread on both axes, or the tube shows a dot or a line.\n      this.x0 = Math.min(this.x0, x), this.x1 = Math.max(this.x1, x), this.y0 = Math.min(this.y0, y), this.y1 = Math.max(this.y1, y);\n      if (++this.count >= sampleRate / 40) {\n        this.moving = this.x1 - this.x0 > MOST.xy * 0.1 && this.y1 - this.y0 > MOST.xy * 0.1;\n        this.count = 0, this.x0 = this.y0 = 9, this.x1 = this.y1 = -9;\n      }\n      this.armed = this.moving ? this.armed + 1 : 0;\n      // A beam held 1 ms at one place is a dot being burnt.\n      if (Math.abs(x - this.ax) + Math.abs(y - this.ay) > MOST.xy * 0.004) (this.still = 0), (this.ax = x), (this.ay = y);\n      else this.still++;\n      const held = this.still > sampleRate / 1000, wanted = light > 0 && this.z > 0;\n      // A smaller picture packs the same light in less room: it gets less of it.\n      const least = Math.min(this.floor, this.z), much = Math.min(1, light) * Math.min(1, this.xy / MOST.xy) * Math.min(1, this.vol / this.full);\n      let z = this.moving && !held && !late && light > 0 ? least + (this.z - least) * much : 0;\n      z = Math.max(0, Math.min((this.mostZ + this.push * Math.min(this.floor, this.mostZ)) / (1 + this.push), this.topZ, z));\n      const lit = z > 0 ? z - Math.min(this.floor, z) : 0;\n      this.warm += (lit - this.warm) * warming;\n      if (z > 0 && lit > this.warm) z = Math.min(this.mostZ, z + this.push * (lit - this.warm));\n      if (this.probe > 0) z = MOST.fixed * Math.min(1, --this.probe / (0.05 * sampleRate));\n      else if (this.beep > 0) {\n        const beat = (--this.beep / sampleRate) % 0.6, soft = beat < 0.3 ? Math.min(1, Math.min(beat, 0.3 - beat) / 0.01) : 0;\n        z = Math.max(0, Math.min(BEEP, BEEP * soft * (0.5 - 0.5 * Math.cos((2 * Math.PI * 440 * this.beep) / sampleRate))));\n      }\n      this.vol += Math.max(-1 / (0.05 * sampleRate), Math.min(1 / (3 * sampleRate), this.wantVol - this.vol));\n      x *= this.vol, y *= this.vol;\n      if (wanted && held) this.dark++;\n      put(wx, j, x), put(wy, j, y), put(wz, j, z);\n      if (x > this.peak[0]) this.peak[0] = x;\n      else if (x < this.low[0]) this.low[0] = x;\n      if (y > this.peak[1]) this.peak[1] = y;\n      else if (y < this.low[1]) this.low[1] = y;\n      if (z > this.peak[2]) this.peak[2] = z;\n    }\n    if ((this.seen += n) >= sampleRate / 10) {\n      this.port.postMessage({ open: this.open, reason: this.reason, fixed: !!this.fixed, xy: this.xy, z: this.z, peak: this.peak, low: this.low, moving: this.moving, lit: this.peak[2] > 0, held: this.dark, vol: this.vol, left: Math.max(0, this.left / sampleRate), beep: this.beep > 0, probe: this.probe > 0, idle: !!this.idle && this.wait >= 1 && !this.fixed });\n      this.seen = this.dark = 0, this.peak = [0, 0, 0], this.low = [0, 0, 0];\n    }\n    return true;\n  }\n}\nGarde.MOST = MOST;\nregisterProcessor(\"garde\", Garde);\n";
