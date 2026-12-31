// What stands behind an opaque sheet of the display is not drawn: each stroke is cut where it enters the outline.
export function behind(lines, sheets) {
  for (const S of sheets || []) { const x = S.map(p => p[0]), y = S.map(p => p[1]), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y), n = S.length, inside = (px, py) => { let on = false; for (let i = 0, j = n - 1; i < n; j = i++) if (S[i][1] > py !== S[j][1] > py && px < (S[j][0] - S[i][0]) * (py - S[i][1]) / (S[j][1] - S[i][1]) + S[i][0]) on = !on; return on; }, out = [];
    for (const l of lines) { if (l.p.every(p => p[0] < x0) || l.p.every(p => p[0] > x1) || l.p.every(p => p[1] < y0) || l.p.every(p => p[1] > y1)) { out.push(l); continue; } let run = null; const flush = () => { if (run?.length > 1) out.push({ ...l, p: run }); run = null; };
      for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], b = l.p[i], dx = b[0] - a[0], dy = b[1] - a[1], at = [0, 1]; for (let k = 0, j = n - 1; k < n; j = k++) { const ex = S[k][0] - S[j][0], ey = S[k][1] - S[j][1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-12) continue; const u = ((S[j][0] - a[0]) * ey - (S[j][1] - a[1]) * ex) / d, v = ((S[j][0] - a[0]) * dy - (S[j][1] - a[1]) * dx) / d; if (u > 0 && u < 1 && v >= 0 && v <= 1) at.push(u); } at.sort((p, q) => p - q);
        for (let k = 1; k < at.length; k++) { if (at[k] - at[k - 1] < 1e-7) continue; const m = (at[k] + at[k - 1]) / 2, p = u => [a[0] + dx * u, a[1] + dy * u]; if (inside(...p(m))) { flush(); continue; } if (!run) run = [p(at[k - 1])]; run.push(p(at[k])); } }
      flush(); } lines = out; }
  return lines;
}
