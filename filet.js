// A wire lettering of our own: every sign is one or a few plain strokes on a grid 4 wide and 6 tall, corners cut like on a vector screen.
// Points are written "xy", strokes are parted by "|". Small letters are drawn as smaller capitals.
export const SIGNS = {
  0: '10 30 41 45 36 16 05 01 10', 1: '11 20 26', 2: '01 10 30 41 42 06 46', 3: '01 10 30 41 42 33 44 45 36 16 05|33 23', 4: '36 30 04 44', 5: '40 00 02 32 43 45 36 16 05', 6: '41 30 10 01 05 16 36 45 44 33 03', 7: '00 40 16', 8: '10 30 41 42 33 13 02 01 10|13 04 05 16 36 45 44 33', 9: '05 16 36 45 41 30 10 01 02 13 43',
  A: '06 02 20 42 46|04 44', B: '03 33 42 41 30 00 06 36 45 44 33', C: '41 30 10 01 05 16 36 45', D: '00 30 41 45 36 06 00', E: '40 00 06 46|03 33', F: '40 00 06|03 33', G: '41 30 10 01 05 16 36 45 43 23', H: '00 06|40 46|03 43', I: '00 06', J: '40 45 36 16 05', K: '00 06|40 03 46', L: '00 06 46', M: '06 00 23 40 46', N: '06 00 46 40',
  O: '10 30 41 45 36 16 05 01 10', P: '06 00 30 41 42 33 03', Q: '10 30 41 45 36 16 05 01 10|34 46', R: '06 00 30 41 42 33 03|23 46', S: '41 30 10 01 02 13 33 44 45 36 16 05', T: '00 40|20 26', U: '00 05 16 36 45 40', V: '00 26 40', W: '00 16 23 36 40', X: '00 46|40 06', Y: '00 23 40|23 26', Z: '00 40 06 46',
  '.': '06 06', ',': '06 07', ':': '02 02|05 05', '/': '30 06', '-': '03 33', '–': '03 43', '+': '03 43|21 25', '·': '03 03', "'": '00 01', '’': '00 01', '!': '00 04|06 06', '?': '01 10 30 41 42 23 24|26 26', '%': '40 06|00 11|35 46', '(': '10 01 05 16', ')': '00 11 15 06', '#': '10 16|30 36|02 42|04 44', ' ': '',
};
const MARKS = { '\u0301': [[1.4, -.9], [2.8, -2]], '\u0300': [[2.6, -.9], [1.2, -2]], '\u0302': [[1, -.9], [2, -2], [3, -.9]], '\u0308': [[1.2, -1.3], [1.2, -1.3], null, [2.8, -1.3], [2.8, -1.3]], '\u0327': [[2, 6], [2.4, 7], [1.6, 7.6]] };
export const GAP = 1.5, CELL = 4 + GAP, ROWS = 6;
export function strokes(text) { // -> list of polylines, base line at y 0 going down, and the width
  const out = []; let x = 0, last = 0, small = 1; for (const c of text.normalize('NFD').replace(/…/g, '...')) {
    if (MARKS[c]) { let run = []; for (const p of MARKS[c]) { if (!p) { out.push(run); run = []; } else run.push([last + p[0] * small, (p[1] - ROWS) * small]); } out.push(run); continue; }
    const up = c.toUpperCase(), s = SIGNS[up]; if (s === undefined) continue; small = up !== c ? .78 : 1; last = x; let w = c === ' ' ? 2.2 : 0; for (const run of s.split('|')) if (run) { const q = run.split(' ').map(p => [+p[0], +p[1]]); for (const p of q) w = Math.max(w, p[0]); out.push(q.map(([a, b]) => [x + a * small, (b - ROWS) * small])); }
    if (/\d/.test(c)) w = 4; x += (w + GAP) * small; } // figures share one width: a running clock must not shake
  return { runs: out, width: Math.max(0, x - GAP * small) };
}
export function write(text, sx, sy, align = 'left', leading = 0) { // -> path data; sx, sy: size of one grid step
  return text.split('\n').map((l, i) => { const { runs, width } = strokes(l), x0 = align === 'left' ? 0 : align === 'right' ? -width * sx : -width * sx / 2; return runs.map(r => 'M' + r.map(([x, y]) => `${(x0 + x * sx).toFixed(1)} ${(y * sy + i * leading).toFixed(1)}`).join('L')).join(''); }).join('');
}
