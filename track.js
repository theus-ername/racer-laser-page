// The track's collision geometry, split into what never changes and the pieces the engine moves or removes during a race.
const PIECE = 15;
export class Track {
  constructor(sim) { this.sim = sim; this.version = 0; this.build(); }
  read(count, p) { const at = this.sim._web_pieces() >> 2, seen = new Map(), out = new Map(), h = this.sim.HEAPF32; for (let i = 0; i < count; i++) { const o = at + i * PIECE, id = h[o], n = seen.get(id) || 0; seen.set(id, n + 1); p(out, `${id}:${n}`, o, h); } return out; }
  build() {
    const n = this.sim._web_track_build(), t = this.sim._web_track() >> 2;
    this.all = this.sim.HEAPF32.slice(t, t + n * 9);
    this.pieces = this.read(this.sim._web_piece_count(), (out, key, o, h) => out.set(key, { first: h[o + 1], count: h[o + 2], start: h.slice(o + 3, o + PIECE), now: null, moving: false, visible: true }));
    this.version++;
  }
  // Compares the engine's scene with the last frame. A piece that changes once is drawn on its own from then on.
  update() {
    const seen = this.read(this.sim._web_track_pieces(), (out, key, o) => out.set(key, o)), h = this.sim.HEAPF32; let split = false;
    for (const key of seen.keys()) if (!this.pieces.has(key)) return this.build(); // a piece that did not exist at the start
    for (const [key, p] of this.pieces) {
      const o = seen.get(key), visible = o !== undefined; let moved = false;
      if (visible) { const ref = p.now || p.start; for (let j = 0; j < 12; j++) if (Math.abs(h[o + 3 + j] - ref[j]) > 1e-4) { moved = true; break; } }
      if (moved) p.now = h.slice(o + 3, o + PIECE);
      if ((moved || visible !== p.visible) && !p.moving) { p.moving = split = true; }
      p.visible = visible;
    }
    if (split) this.version++;
  }
  part(p) { return this.all.subarray(p.first * 9, (p.first + p.count) * 9); }
  still() { const l = [...this.pieces.values()].filter(p => !p.moving), out = new Float32Array(l.reduce((a, p) => a + p.count * 9, 0)); let at = 0; for (const p of l) { out.set(this.part(p), at); at += p.count * 9; } return out; }
  moving() { return [...this.pieces.values()].filter(p => p.moving); }
  // start pose -> current pose, as a column-major 4x4 (engine rows are the images of the axes)
  static delta(p) {
    const inv = (m) => { const [a, b, c, d, e, f, g, h, i, x, y, z] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C || 1); const r = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, B * k, (a * i - c * g) * k, (c * d - a * f) * k, C * k, (b * g - a * h) * k, (a * e - b * d) * k]; return [...r, -(x * r[0] + y * r[3] + z * r[6]), -(x * r[1] + y * r[4] + z * r[7]), -(x * r[2] + y * r[5] + z * r[8])]; };
    const s = inv(p.start), n = p.now || p.start, out = [];
    for (let r = 0; r < 4; r++) { for (let c = 0; c < 3; c++) out.push(s[r * 3] * n[c] + s[r * 3 + 1] * n[3 + c] + s[r * 3 + 2] * n[6 + c] + (r === 3 ? n[9 + c] : 0)); out.push(r === 3 ? 1 : 0); }
    return out;
  }
  // every triangle as it stands now (tests only)
  current() {
    const out = [...this.still()];
    for (const p of this.moving()) if (p.visible) { const m = Track.delta(p), t = this.part(p); for (let i = 0; i < t.length; i += 3) for (let c = 0; c < 3; c++) out.push(t[i] * m[c] + t[i + 1] * m[4 + c] + t[i + 2] * m[8 + c] + m[12 + c]); }
    return new Float32Array(out);
  }
}
