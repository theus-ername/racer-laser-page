// Driving guides built from the engine's own rays: rails where a pod meets a wall, posts, and markers across the ground.
const POST = 14, EVERY = 60;
export function guides({ sim, outline: o, count }) {
  const rungs = [], rails = [], sides = [[], []], posts = []; let travelled = 0; // sides: the same rails, left then right, each segment with its outline index
  const drop = (x, y, z) => { const d = sim._web_raycast(x, y, z + 6, 0, 0, -1, 80); return d >= 0 ? [x, y, z + 6 - d + .15] : null; };
  for (let i = 0; i < count; i++) {
    const k = i * 12, first = o[k + 11];
    if (first && !i) travelled = EVERY; else if (!first) travelled += Math.hypot(o[k] - o[k - 12], o[k + 1] - o[k - 11], o[k + 2] - o[k - 10]);
    const mark = travelled >= EVERY; if (mark) travelled = 0;
    for (const side of [3, 7]) {
      if (o[k + side + 3] < 0) continue;
      const p = [o[k + side], o[k + side + 1], o[k + side + 2]];
      if (!first && o[k - 12 + side + 3] >= 0) { // cut the rail where the wall jumps away (openings, forks)
        const q = [o[k - 12 + side], o[k - 11 + side], o[k - 10 + side]], along = Math.hypot(o[k] - o[k - 12], o[k + 1] - o[k - 11], o[k + 2] - o[k - 10]);
        if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < along * 2.5 + 40) { rails.push(...q, ...p); sides[side === 3 ? 0 : 1].push(i, ...q, ...p); }
      }
      if (mark) { const post = [p[0], p[1], p[2] - 6, p[0], p[1], p[2] - 6 + POST]; rails.push(...post); posts.push(side === 3 ? 0 : 1, ...post); }
    }
    if (!mark || (o[k + 6] < 0 && o[k + 10] < 0)) continue;
    let last = null;
    for (let j = 0; j <= 8; j++) {
      const f = j / 8, p = drop(o[k + 3] + (o[k + 7] - o[k + 3]) * f, o[k + 4] + (o[k + 8] - o[k + 4]) * f, o[k + 5] + (o[k + 9] - o[k + 5]) * f);
      if (last && p) rungs.push(...last, ...p);
      last = p;
    }
  }
  return { rungs, rails, sides, posts };
}
