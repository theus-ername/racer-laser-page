// From one sweep to the next. A line is the same line if it stands at the same place of the picture, whatever its name; it then keeps its turn in the sweep, so that it is lit again after the same time, and a new one comes up instead of flashing.
const family = s => /^pod\//.test(s.group || '') ? s.group : (s.group || s.category || '');
export function middle(p) { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); let s = l / 2; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (s <= d) { const u = d ? s / d : 0; return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u, l]; } s -= d; } return [...p[0], l]; }
// For each line, its place in the sweep before, or -1.
export function follow(lines, before) {
  const out = new Array(lines.length).fill(-1); if (!before?.length) return out; const used = new Uint8Array(before.length), names = new Map(before.map((s, i) => [s.id, i])), M = before.map(s => s.mid ??= middle(s.p));
  lines.forEach((s, i) => { s.mid = middle(s.p); const k = s.id === undefined ? undefined : names.get(s.id); if (k !== undefined && !used[k] && Math.hypot(M[k][0] - s.mid[0], M[k][1] - s.mid[1]) < .3) { out[i] = k; used[k] = 1; } });
  lines.forEach((s, i) => { if (out[i] >= 0) return; let best = -1, e = .1; const f = family(s); for (let k = 0; k < before.length; k++) { if (used[k] || family(before[k]) !== f) continue; const m = M[k], d = Math.hypot(m[0] - s.mid[0], m[1] - s.mid[1]) + .05 * Math.abs(Math.log((m[2] + .02) / (s.mid[2] + .02))); if (d < e) { e = d; best = k; } } if (best >= 0) { out[i] = best; used[best] = 1; } });
  return out;
}
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// The same round as before: known lines in their turn and their direction, new ones where they cost the shortest detour.
export function keepRoute(lines, before, at) {
  const known = lines.map((s, i) => [at[i], s]).filter(q => q[0] >= 0).sort((a, b) => a[0] - b[0]).map(([k, s]) => { const p = before[k].p, a = p[0], b = p.at(-1), same = gap(s.p[0], a) + gap(s.p.at(-1), b) <= gap(s.p[0], b) + gap(s.p.at(-1), a); return same ? { ...s } : { ...s, p: [...s.p].reverse() }; }), out = known;
  for (const [i, s] of lines.entries()) { if (at[i] >= 0) continue; let best = 0, cost = 1e9, back = false; const n = out.length; if (!n) { out.push({ ...s }); continue; } for (let k = 0; k <= n; k++) { const a = out[(k + n - 1) % n].p.at(-1), b = out[k % n].p[0], base = gap(a, b); for (const r of [false, true]) { const x = r ? s.p.at(-1) : s.p[0], y = r ? s.p[0] : s.p.at(-1), c = gap(a, x) + gap(y, b) - base; if (c < cost) { cost = c; best = k; back = r; } } } out.splice(best, 0, back ? { ...s, p: [...s.p].reverse() } : { ...s }); }
  return out;
}
