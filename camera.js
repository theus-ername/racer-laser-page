// One camera for both displays. The engine's own chase camera skims the ground; on a tall glass a bend then shrinks to a thin band.
// The raised view keeps the engine's heading and roll, climbs above the pod, and looks into the bend like a driver does.
import { LOST, holder, ROW, SEAT } from './rig.js';
import { bend } from './vivant.js';
export const HIGH = { up: 62, back: 36, ahead: 58, into: .6 };
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// Where the road goes from here: the turn over the next stretch (degrees, positive to the left) and a point `reach` further on.
export function roadAhead(o, [x, y, z], span = 420, reach = 95) {
  const n = o.length / 12; let best = 0, d = 1e18;
  for (let i = 0; i < n; i++) { const e = (o[i * 12] - x) ** 2 + (o[i * 12 + 1] - y) ** 2 + 4 * (o[i * 12 + 2] - z) ** 2; if (e < d) { d = e; best = i; } }
  let i = best, run = 0, turn = 0, last = null, point = null;
  while (i + 1 < n && !o[(i + 1) * 12 + 11] && run < span) {
    const a = i * 12, b = a + 12, t = [o[b] - o[a], o[b + 1] - o[a + 1]], l = Math.hypot(...t); i++; if (l < 1e-3) continue;
    if (!point && run + l >= reach) { const u = (reach - run) / l; point = [0, 1, 2].map(k => o[a + k] + (o[b + k] - o[a + k]) * u); }
    if (last && run > 20) turn += Math.atan2(last[0] * t[1] - last[1] * t[0], last[0] * t[0] + last[1] * t[1]); last = t; run += l;
  }
  return { index: best, turn: turn * 180 / Math.PI, point };
}
export class HighCamera {
  constructor(sim, outline) { this.sim = sim; this.outline = outline; this.k = 1; this.yaw = 0; }
  view(raw, o = HIGH) {
    const out = raw.slice(), F = [raw[3], raw[4], raw[5]], U = [raw[6], raw[7], raw[8]], R = [raw[0], raw[1], raw[2]], pod = [raw[25], raw[26], raw[27]], arm = U.map((v, i) => v * o.up - F[i] * o.back), long = Math.hypot(...arm), dir = unit(arm);
    const free = this.sim._web_raycast(...pod.map((v, i) => v + dir[i] * 2), ...dir, long + 4), want = free < 0 ? 1 : Math.max(.08, Math.min(1, (free - 1) / long)); this.k += (want - this.k) * (want < this.k ? .4 : .04); // the engine's own ray keeps it under roofs
    const p = roadAhead(this.outline, pod).point, to = p ? p.map((v, i) => v - pod[i]) : F, bend = p ? Math.atan2(dot(to, R), Math.max(1, dot(to, F))) : 0; this.yaw += (Math.max(-.75, Math.min(.75, bend * o.into)) - this.yaw) * .07;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), G = F.map((v, i) => v * c + R[i] * s), at = pod.map((v, i) => v + (U[i] * o.up - G[i] * o.back) * this.k), look = pod.map((v, i) => v + G[i] * o.ahead), f = unit(look.map((v, i) => v - at[i])), r = unit(cross(f, U)), u = cross(r, f);
    out.set([...r, ...f, ...u, ...at]); return out;
  }
}
// View 5: the far camera of the game, view 4, moved straight back along its own sight. Same heading, same tilt, the craft at the same place in the picture, only smaller. Never through rock nor under the ground.
export const FAR = 14; // units behind view 4
export class FarCamera {
  constructor(sim) { this.sim = sim; this.k = null; }
  view(raw, dt) {
    const F = [raw[3], raw[4], raw[5]], e = [raw[9], raw[10], raw[11]], free = this.sim._web_raycast(...e, -F[0], -F[1], -F[2], FAR + 3), want = free < 0 ? FAR : Math.max(0, Math.min(FAR, free - 2.5));
    this.k = this.k === null ? want : Math.min(want, this.k + 30 * dt); // a rock behind: at once closer, gently back
    const out = raw.slice(), at = e.map((v, i) => v - F[i] * this.k), low = this.sim._web_raycast(at[0], at[1], at[2] + 6, 0, 0, -1, 9); if (low >= 0 && low < 8.5) at[2] += 8.5 - low; out.set(at, 9); return out;
  }
}
// Behind the craft, the camera of the game stands where its own craft asked for it. The close one cut a third of the largest ones off: their engines swing wide, their cockpit hangs low. Here it steps back along its own
// sight, just enough to have the whole craft in the picture, driver and all, and never through rock. It goes at once and comes back slowly: nothing pumps.
export const FRAME = { x: .9, y: .66, most: 30, there: .16, home: 1.6 }; // share of a 4:3 picture the craft may fill, in half-widths; the furthest it may step back; seconds to go, and to come back
const guard = m => m.guard ??= (() => { const best = new Map(), D = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) D.push([x, y, z]); for (let i = 0; i < m.tris.length; i += 3) { const b = m.bind[i / 3]; D.forEach((d, k) => { const v = m.tris[i] * d[0] + m.tris[i + 1] * d[1] + m.tris[i + 2] * d[2], q = b * 32 + k, w = best.get(q); if (!w || v > w.v) best.set(q, { v, b, p: [m.tris[i], m.tris[i + 1], m.tris[i + 2]] }); }); } const seen = new Set(); return [...best.values()].filter(q => { const k = q.b + '/' + q.p.join(); return !seen.has(k) && seen.add(k); }).map(q => [q.b, ...q.p]); })(); // the points that stick out most, bone by bone
export class BackCamera {
  constructor(sim) { this.sim = sim; this.s = 0; }
  // row: the bones of one's own craft as they were shown last, with what the page adds to them; hold: not a time to look at it
  view(raw, model, row, dt, hold = false) {
    const F = [raw[3], raw[4], raw[5]], e = [raw[9], raw[10], raw[11]]; if (!hold && model?.bind && !raw[15]) {
      const k = Math.tan(raw[12] * Math.PI / 360), lost = row[LOST], away = b => lost && (b < 5 ? b : holder(model.joints, b)), P = [0, 3, 6].map(o => [raw[16 + o], raw[17 + o], raw[18 + o]]); let want = 0;
      for (const [b, x, y, z] of guard(model)) { if (lost && lost >> away(b) & 1) continue; const o = b * 12, a = [0, 1, 2].map(i => x * row[o + i] + y * row[o + 3 + i] + z * row[o + 6 + i] + row[o + 9 + i]), w = [0, 1, 2].map(i => raw[25 + i] + a[0] * P[0][i] + a[1] * P[1][i] + a[2] * P[2][i] - e[i]), X = w[0] * raw[0] + w[1] * raw[1] + w[2] * raw[2], Y = w[0] * F[0] + w[1] * F[1] + w[2] * F[2], Z = w[0] * raw[6] + w[1] * raw[7] + w[2] * raw[8]; want = Math.max(want, Math.abs(X) / (k * FRAME.x) - Y, Math.abs(Z) / (k * FRAME.y) - Y); }
      want = Math.min(FRAME.most, want); if (this.fresh !== false || dt > .2) { this.s = want; this.fresh = false; } else this.s += (want - this.s) * (1 - Math.exp(-dt / (want > this.s ? FRAME.there : FRAME.home)));
    }
    if (this.s < .02) return raw; const free = this.sim._web_raycast(...e, -F[0], -F[1], -F[2], this.s + 3), s = free < 0 ? this.s : Math.max(0, Math.min(this.s, free - 2.5)); this.k = Math.min(s, (this.k ?? s) + 30 * dt); /* a rock behind: it comes out of it gently */ const out = raw.slice(), at = e.map((v, i) => v - F[i] * this.k), low = this.sim._web_raycast(at[0], at[1], at[2] + 6, 0, 0, -1, 9); if (low >= 0 && low < 8.5) at[2] += 8.5 - low; out.set(at, 9); return out;
  }
}
// From the instant a craft dies until it is back on the track: a view from behind, further and further away, high enough to see how far the pieces go. It starts where the last picture was, follows what is left of the
// craft as it slides on, turns a little around it, and never goes through rock. Then it comes down to the craft again, or cuts if that is too far.
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), soft = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), away = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const WAKE = { far: 92, up: .46, slow: 1.1, turn: .16, reach: 900, back: .7 }; // units behind at the end, height as a share of it, seconds to get there, radians a second around, how far from the crash the look may follow, seconds to come down
export class WreckCamera {
  constructor(sim) { this.sim = sim; this.on = false; this.home = 0; }
  // raw: the picture of the engine; last: the one shown before; pieces: where the blocks of this craft are; way: the speed it had. Returns raw itself when there is nothing to do.
  view(raw, last, dead, pieces, way, dt) {
    if (dead && !this.on) { if (!last) return raw; const l = Math.hypot(way[0], way[1]), f = l > 30 ? [way[0] / l, way[1] / l] : unit([last[19], last[20], 0]); this.on = true; this.t = 0; this.k = 1; this.pace = 0; this.heart = [last[25], last[26], last[27]]; this.from = [last[9], last[10], last[11]]; this.sight = [last[3], last[4], last[5]]; this.way = Math.atan2(f[1], f[0]); this.look = this.heart.slice(); }
    if (!dead && this.on) { this.on = false; this.home = away(this.eye || this.from, [raw[9], raw[10], raw[11]]) < 260 ? 1 : 0; } if (!this.on && !this.home) return raw;
    const out = raw.slice(); let eye, f; if (this.on) {
      this.t += dt; const near = pieces.filter(p => away(p, this.heart) < WAKE.reach), mid = k => { const l = near.map(p => p[k]).sort((a, b) => a - b); return l[l.length >> 1]; }, heart = near.length ? [0, 1, 2].map(mid) : this.look, goal = near.length ? near.reduce((a, b) => away(b, heart) < away(a, heart) ? b : a) : heart; /* the one in the middle: a single engine that shoots away does not take the camera along */ { const far = away(goal, this.look), go = Math.min(far * (1 - Math.exp(-dt / .45)), this.pace = Math.min((this.pace ?? 0) + 14 * dt, 4.6 * dt * 60)); if (far > 1e-3) this.look = mix(this.look, goal, go / far); } /* it sets off gently and never runs: what goes faster gets away */ const u = 1 - Math.exp(-this.t / WAKE.slow), d = 18 + (WAKE.far - 18) * u, a = this.way + WAKE.turn * this.t, arm = [-Math.cos(a) * d, -Math.sin(a) * d, d * WAKE.up + 3], long = Math.hypot(...arm), dir = unit(arm), foot = [this.look[0], this.look[1], this.look[2] + 5];
      const free = this.sim._web_raycast(...foot, ...dir, long + 4), want = free < 0 ? 1 : Math.max(.12, Math.min(1, (free - 3) / long)); this.k += (want - this.k) * (want < this.k ? Math.min(1, dt * 14) : Math.min(1, dt * 2)); const there = foot.map((v, i) => v + arm[i] * this.k), floor = this.sim._web_raycast(there[0], there[1], there[2] + 20, 0, 0, -1, 60); if (floor >= 0 && floor < 23) there[2] += 23 - floor; // never skims the ground
      const e = soft(this.t / .55); eye = mix(this.from, there, e); if (e >= 1 && this.eye) { const far = away(eye, this.eye), most = 6.5 * dt * 60; if (far > most) eye = mix(this.eye, eye, most / far); } /* over a ledge, past a rock: it glides there, it does not leap */ f = unit(mix(this.sight, unit(this.look.map((v, i) => v - eye[i])), e)); this.eye = eye; this.f = f; out[15] = 0;
    } else { this.home = Math.max(0, this.home - dt / WAKE.back); const e = soft(this.home); eye = mix([raw[9], raw[10], raw[11]], this.eye, e); f = unit(mix([raw[3], raw[4], raw[5]], this.f, e)); if (e > .02) out[15] = 0; }
    const lean = this.on ? soft(this.t / .55) : 1 - soft(this.home), up = this.on ? [0, 0, 1] : unit(mix([0, 0, 1], [raw[6], raw[7], raw[8]], lean)), r = unit(cross(f, up)), u = cross(r, f); out.set([...r, ...f, ...u, ...eye]); return out;
  }
}
// Around the craft, from wherever one likes, while the autopilot flies it. The angles are those of the craft's own way, softened: it turns in a bend without shaking the picture. Never through rock.
export const CLOSE = .35; export const ORBIT = { yaw: .7, pitch: .32, far: 46 }, SLED = { yaw: .22, pitch: .27, far: 17 }; // SLED: behind a cockpit that has lost its engines and slides on the ground, too low for the camera of the race
export const TILT = [-1.3, 1.45], LENS = [18, fieldAngle(300)], ABOVE = 1.7; // how far the free view may dive and climb; its angle, in degrees; what stays between it and the ground
// Percent scales the width seen at a fixed distance. It never makes a perspective
// angle cross 180 degrees, which would invert the picture.
export function fieldAngle(percent, base = 100) { return 360 / Math.PI * Math.atan(Math.tan(base * Math.PI / 360) * percent / 100); }
export function fieldPercent(angle, base = 100) { return 100 * Math.tan(angle * Math.PI / 360) / Math.tan(base * Math.PI / 360); }

const heads = new WeakMap();
export function pilotHead(model) {
  if (!model?.crew) return null;
  if (heads.has(model)) return heads.get(model);
  const j = model.crew, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = j.from * 9; i < model.tris.length; i += 3) {
    const p = Array.from(model.tris.subarray(i, i + 3));
    if (p[2] < j.neck || p[1] > j.at[1] + .4 * j.tall) continue;
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  if (!lo.every(Number.isFinite)) return null;
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  const eyes = [mid[0], lo[1] + .85 * (hi[1] - lo[1]), lo[2] + .62 * (hi[2] - lo[2])];
  // Support of the cockpit roof in the view: the top of the cockpit must
  // stay below the bottom quarter (y = -.375 on the 4:3 drawing).
  const slope = .375 * Math.tan(100 * Math.PI / 360);
  let support = -Infinity;
  for (let i = 0; i < (model.hull ?? j.from) * 9; i += 3) {
    if (model.bind?.[i / 3] !== 0) continue;
    support = Math.max(support, model.tris[i + 2] + slope * model.tris[i + 1]);
  }
  const result = { mid, eyes, support, slope, radius: Math.max(.1, ...hi.map((v, k) => (v - lo[k]) / 2)) }; heads.set(model, result); return result;
}
export function pilotFrame(raw, model, who = 0) {
  const head = pilotHead(model); if (!head) return null;
  const o = 16 + who * 12, row = raw.subarray(160 + who * ROW, 160 + (who + 1) * ROW);
  if (row.length < ROW) return null;
  const live = bend(model.crew, row, SEAT), bone = p => [0, 1, 2].map(k => p[0] * row[k] + p[1] * row[3 + k] + p[2] * row[6 + k] + row[9 + k]);
  const world = p => [0, 1, 2].map(k => raw[o + 9 + k] + p[0] * raw[o + k] + p[1] * raw[o + 3 + k] + p[2] * raw[o + 6 + k]);
  const point = p => world(bone(live ? live.one(p) : p));
  const axis = b => unit([0, 1, 2].map(k => row[b] * raw[o + k] + row[b + 1] * raw[o + 3 + k] + row[b + 2] * raw[o + 6 + k]));
  const localEye = live ? live.one(head.eyes) : head.eyes;
  const cockpitLift = Number.isFinite(head.support) ? Math.max(0, head.support - localEye[2] - head.slope * localEye[1] + .04) : 0;
  return { eye: point(head.eyes), head: point(head.mid), forward: axis(3), up: axis(6), radius: head.radius, cockpitLift };
}
export class CockpitCamera {
  view(raw, model) {
    const seat = pilotFrame(raw, model); if (!seat) return raw;
    const out = raw.slice(), r = unit(cross(seat.forward, seat.up)), u = cross(r, seat.forward);
    out.set([...r, ...seat.forward, ...u, ...seat.eye.map((v, k) => v + seat.up[k] * seat.cockpitLift)]); out[12] = 100; out[13] = .03;
    out[14] = -7; // local first-person marker, carried with the picture to every renderer
    out[15] = 0; // the cockpit and engines remain visible
    return out;
  }
}
export class OrbitCamera {
  constructor(sim, start = ORBIT) { this.sim = sim; Object.assign(this, start); this.k = 1; this.way = null; this.from = null; this.who = 0; this.lens = null; this.usual = 100; this.low = null; }
  // Wider (above 0) or tighter; null: as the game has it.
  zoom(step) { this.lens = step === null ? null : Math.max(LENS[0], Math.min(LENS[1], (this.lens ?? this.usual) * Math.exp(step))); return this.lens ?? this.usual; }
  // The highest ground around a place, seen from `top` down: a slope beside the eye must not cut into the picture either.
  ground(x, y, top) { const at = (a, b) => { const d = this.sim._web_raycast(x + a, y + b, top, 0, 0, -1, 90); return d < 0 ? null : top - d; }, mid = at(0, 0); if (mid === null) return null; let best = mid; for (const [a, b] of [[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]]) { const h = at(a, b); if (h !== null && h > best && h < mid + 3) best = h; /* higher than that it is a wall, not a slope */ } return best; }
  // across, up: how fast to go round, in radians a second; near: closer (above 0) or further away
  steer(across, up, near, dt) { this.yaw += across * dt; this.pitch = Math.max(TILT[0], Math.min(TILT[1], this.pitch + up * dt)); this.far = Math.max(this.close || CLOSE, Math.min(260, this.far * Math.exp(-near * dt))); }
  // heart: what to look at, the craft itself unless told; seat: its cockpit, which the view turns to as it comes near; who: which craft, one's own first. From one to the next it glides if they are close, else it cuts
  view(raw, last, dt, heart = null, seat = null, who = 0) {
    if (who !== this.who) { this.who = who; this.way = null; this.k = 1; } const o = 16 + who * 12, whole = [raw[o + 9], raw[o + 10], raw[o + 11]], pod = heart || (seat ? mix(whole, seat, soft((40 - this.far) / 22)) : whole), F = [raw[o + 3], raw[o + 4]], l = Math.hypot(...F) || 1, to = Math.atan2(F[1] / l, F[0] / l); if (this.way === null) { this.way = to; this.t = 0; this.from = null; if (last && away([last[9], last[10], last[11]], pod) < 320) this.from = { at: [last[9], last[10], last[11]].map((v, k) => v - pod[k]), f: [last[3], last[4], last[5]] }; } let turn = to - this.way; turn -= Math.round(turn / 6.283185) * 6.283185; this.way += turn * (1 - Math.exp(-dt / .5)); this.t += dt;
    const a = this.way + Math.PI + this.yaw, c = Math.cos(this.pitch), under = soft(Math.max(0, -this.pitch) / .5), dir = [Math.cos(a) * c, Math.sin(a) * c, Math.sin(this.pitch)], foot = [pod[0], pod[1], pod[2] + (3 - 2.2 * under) * soft((this.far - 2) / 16)]; this.usual = raw[12];
    // Looking up from below, the ground is no wall: the eye slides along it, closer and closer under the craft. Only what stands in the way at the height of the craft holds it back.
    const flat = this.pitch < 0, reach = flat ? this.far * c : this.far, ray = flat ? [Math.cos(a), Math.sin(a), 0] : dir, margin = Math.min(3, this.far * .08), free = this.sim._web_raycast(...foot, ...ray, reach + margin + .1), want = free < 0 ? 1 : Math.max(.1, Math.min(1, (free - margin) / reach)); this.k += (want - this.k) * (want < this.k ? Math.min(1, dt * 16) : Math.min(1, dt * 2)); let eye = foot.map((v, k) => v + dir[k] * this.far * this.k);
    const here = this.ground(eye[0], eye[1], Math.max(eye[2], foot[2]) + (flat ? 1 : 12)); if (here === null) this.low = null; else { this.low = this.low === null || here > this.low + 6 || here < this.low - 30 ? here : this.low + (here - this.low) * Math.min(1, dt * (here > this.low ? 14 : 5)); eye[2] = Math.max(eye[2], this.low + Math.min(ABOVE, .08 + this.far * .12), here + Math.min(ABOVE, .08 + this.far * .12) * .7); } // never under the map, and no jolt at each stone
    const e = soft(this.t / .7); if (e < 1 && this.from) eye = mix(this.from.at.map((v, k) => v + pod[k]), eye, e); let f = unit(foot.map((v, k) => v - eye[k])); if (e < 1 && this.from) f = unit(mix(this.from.f, f, e)); const r = unit(cross(f, [0, 0, 1])), u = cross(r, f), out = raw.slice(); out.set([...r, ...f, ...u, ...eye]); out[15] = 0; if (this.far < 6) out[13] = .03; if (this.lens !== null) out[12] = this.lens; return out;
  }
}
