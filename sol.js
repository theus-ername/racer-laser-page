// The ground one sees. The engine's rays meet the ground of its collisions, and on some tracks that is as much as one unit above or below the one that is drawn: whoever lies on it seems to float, or sinks into the road.
// d: the scene (decor.js). Its flat faces are sorted by squares once; after that a question costs a few triangles.
const CELL = 24, STEEP = .35, UP = 1.9, DOWN = 2.6; // squares; how steep a face may be and still be ground; how far above and below the engine's own ground it is looked for
export class Sol {
  constructor(d) {
    const T = this.tris = d.tris, many = new Map(), key = this.key = (x, y) => x * 65536 + y; for (const p of d.pieces) { if (p.clear || p.sign || !p.count) continue; for (let f = p.first; f < p.first + p.count; f++) { const o = f * 9, ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2], a = uy * vz - uz * vy, b = uz * vx - ux * vz, c = ux * vy - uy * vx; if (Math.abs(c) < STEEP * Math.hypot(a, b, c) || Math.abs(c) < 1e-6) continue;
      const x0 = Math.floor(Math.min(T[o], T[o + 3], T[o + 6]) / CELL), x1 = Math.floor(Math.max(T[o], T[o + 3], T[o + 6]) / CELL), y0 = Math.floor(Math.min(T[o + 1], T[o + 4], T[o + 7]) / CELL), y1 = Math.floor(Math.max(T[o + 1], T[o + 4], T[o + 7]) / CELL); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = key(x, y), l = many.get(k); l ? l.push(f) : many.set(k, [f]); } } } this.many = many;
  }
  // z: the height of the engine's ground there. Returns { z, n }, or null where nothing is drawn near it.
  at(x, y, z) {
    const T = this.tris, L = this.many.get(this.key(Math.floor(x / CELL), Math.floor(y / CELL))); if (!L) return null; let best = -1e9, at = -1; for (const f of L) { const o = f * 9, ax = T[o], ay = T[o + 1], az = T[o + 2], bx = T[o + 3] - ax, by = T[o + 4] - ay, cx = T[o + 6] - ax, cy = T[o + 7] - ay, D = bx * cy - by * cx, u = ((x - ax) * cy - (y - ay) * cx) / D; if (u < -1e-5 || u > 1.00001) continue; const v = (bx * (y - ay) - by * (x - ax)) / D; if (v < -1e-5 || u + v > 1.00001) continue; const h = az + (T[o + 5] - az) * u + (T[o + 8] - az) * v; if (h > z + UP || h < z - DOWN || h <= best) continue; best = h; at = o; }
    if (at < 0) return null; const ux = T[at + 3] - T[at], uy = T[at + 4] - T[at + 1], uz = T[at + 5] - T[at + 2], vx = T[at + 6] - T[at], vy = T[at + 7] - T[at + 1], vz = T[at + 8] - T[at + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) * (n[2] < 0 ? -1 : 1); return { z: best, n: n.map(q => q / l) };
  }
}
