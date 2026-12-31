// Which piece of Rémy's models follows which part of the game's craft, and around which point. The motion comes from the engine (rig.c, web_rig); here are only the joints.
// Bones: 0 cockpit (engine part 5), 1 right engine, 2 left engine, 3 second right, 4 second left (parts 1 to 4), 5 and up the flaps and the fans of this model (volets.js).
// Points in the unit of the files, x right, y forward, z up. Measured on the game's own shapes by test/pivots.mjs, whose points are those of the files, 1000 times larger.
export const BONES = 21, LOST = BONES * 12 + 3, CORDS = BONES * 12 + 4, CORD = 13, DYE = CORDS + 4 * (1 + CORD * 3), WEAR = DYE + 3, SEAT = WEAR + 7, ROW = SEAT + 5, GONE = 1024, PARTS = [0x20, 0x21, 0x22, 0x12, 0x13, 0x14, 0x23, 0x24, 0x15, 0x16, 0x2e, 0x2f, 0x32, 0x33, 0x34], TAIL = 60 + PARTS.length * 9, RAW = TAIL + 5; // per craft in the picture's data: 21 bones x (turn 9, shift 3), then binder, sway right, sway left, engines lost (LOST: one bit each, 1 << bone; GONE: the whole craft), then at CORDS its cables, one for each engine: 1 and its brightness if it is simulated, 0 if not, and CORD points in the frame of the craft (cables.js); at DYE the colour of the cables, plus 1 so that nothing means the one of the model; at WEAR what it has lost and what is coming back (usure.js); at SEAT how its driver bends: lean, bow, then his head: turn, nod, tilt, in radians (vivant.js). PARTS: the game's parts whose turns rig.c gives, in its order
const side = s => p => (s > 0 ? /^(Occlusion_)?R_(?!.*cable)/ : /^(Occlusion_)?L_(?!.*cable)/).test(p);
// jets: nozzles (bone, middle of the rear rim, radius), measured on the models; tie: where the current holds on an engine, and home: where the cockpit and the right engine stand,
// both from the game's own table (swrRacer_PodVisualData), in its units. A race reads that table again from the player's program.
import { pieces, stateOf, blink, bare } from './usure.js'; import { NOUVEAUX_JOINTS } from './rig-nouveaux-modeles.js'; import { VOLETS } from './volets.js'; import { bend } from './vivant.js';
export const JOINTS = {
  ...NOUVEAUX_JOINTS,
  Anakin: { jets: [[1, [.0641, .118, .0149], .030], [2, [-.0591, .118, .0149], .030]], tie: [.55, .14, 0], home: [[0, -4.44, 1.04], [2.32, 5.22, -.44]], at: [[.0027, -.2370, .0604], [.0641, .3340, .0149], [-.0591, .3340, .0149]], bone: p => /Moteur_droit|Ailettes_droites/.test(p) ? 1 : /Moteur_gauche|Ailettes_gauches/.test(p) ? 2 : 0 },
  Sebulba: { jets: [[1, [.0894, -.106, 0], .046], [2, [-.0706, -.106, 0], .046]], tie: [1.52, 1.42, 0], home: [[0, -7, 1.5], [3, 5, 0]], at: [[.0094, -.5239, .0996], [.0894, .2589, 0], [-.0706, .2589, 0]], bone: p => side(1)(p) ? 1 : side(-1)(p) ? 2 : 0 },
  Aldar_Beedo: { jets: [[1, [.2617, -.031, .0627], .055], [1, [.0978, -.031, .1187], .055], [2, [-.2358, -.031, .0627], .055], [2, [-.0718, -.031, .1187], .055]], tie: [3.12, 1.1, 1], home: [[0, -6, 3], [4.5, 6.4, -.6]], at: [[.0136, -.5453, .0645], [.1823, .3196, .0902], [-.1563, .3196, .0902]], bone: p => side(1)(p) ? 1 : side(-1)(p) ? 2 : 0 },
  Ben_Quadinaros: { jets: [[1, [.1511, .045, .0139], .040], [2, [-.1378, .045, .0139], .040], [3, [.1511, .045, .1535], .040], [4, [-.1378, .045, .1535], .040]], tie: [1.04, 1.64, 0], home: [[0, -5.76, 1.9], [2.75, 7.68, -2.22]], at: [[.0008, -.4530, 0], [.1511, .3485, .0079], [-.1378, .3485, .0079], [.1511, .3485, .1475], [-.1378, .3485, .1475]], bone: p => { const e = side(1)(p) ? 1 : side(-1)(p) ? 2 : 0; return e && /upper/.test(p) ? e + 2 : e; } },
};
for (const [name, list] of Object.entries(VOLETS)) JOINTS[name].flaps = list;
// The round nose in the middle of Anakin's turbines turns as fast as their blades, the other way round. [bone, engine, a point of its axis, way, 0, its pieces]
JOINTS.Anakin.flaps = [...VOLETS.Anakin, [19, 1, [.0641, 0, .0149], -1, 0, /Moteur_droit_(nez|p14)$/], [20, 2, [-.0591, 0, .0149], 1, 0, /Moteur_gauche_(nez|p14)$/]];
// The bone that carries a flap or a fan: itself for the others.
export const CORE = .42; // how thick the heart of an engine is, beside its hull
export const holder = (joints, b) => b < 5 ? b : joints.flaps.find(f => f[0] === b)[1];
const near = (p, list) => list.reduce((a, b) => Math.hypot(...b[1].map((v, i) => v - p[i])) < Math.hypot(...a[1].map((v, i) => v - p[i])) ? b : a)[0];
// For the points of one piece, all of one connected shape: the bones that carry each of them, as [bone, other bone, share of the other].
export function carry(joints, piece, points) {
  if (/cable/i.test(piece)) { // from the cockpit to its engine, each end truly fixed
    const y = points.map(p => p[1]), lo = Math.min(...y), hi = Math.max(...y), e = /upper/.test(piece) ? 2 : 0, to = (/^R_|droit/.test(piece) ? 1 : 2) + e; return points.map(p => [0, to, (p[1] - lo) / (hi - lo), 1]);
  }
  if (/Liaison/.test(piece)) { // between two engines; on a craft with four, the game crosses them: low right to high left, high right to low left
    const l = points.reduce((a, b) => b[0] < a[0] ? b : a), r = points.reduce((a, b) => b[0] > a[0] ? b : a), four = joints.at.length > 3, pick = (p, s) => { const list = joints.at.map((at, b) => [b, at]).filter(([b]) => b && (b % 2 ? 1 : -1) === s); return four ? list.reduce((a, b) => Math.abs(b[1][2] - p[2]) < Math.abs(a[1][2] - p[2]) ? b : a)[0] : list[0][0]; }; const a = pick(l, -1), b = pick(r, 1); return points.map(p => [a, b, (p[0] - l[0]) / (r[0] - l[0]), 2]);
  }
  let b = joints.bone(piece); const flaps = (joints.flaps || []).filter(f => f[1] === b), part = /volet_([0-9a-f]{2})/.exec(piece), fans = /turbine/.test(piece) ? flaps.filter(f => !f[4] && !f[5]) : [], own = flaps.find(f => f[5]?.test(piece)); if (own) return points.map(() => [own[0], own[0], 0, 0]);
  if (part) b = flaps.find(f => f[4] === parseInt(part[1], 16))?.[0] ?? b; else if (fans.length) { const mid = [0, 2].map(k => points.reduce((s, p) => s + p[k], 0) / points.length); b = near(mid, fans.map(f => [f[0], [f[2][0], f[2][2]]])); }
  return points.map(() => [b, b, 0, 0]);
}
const mul = (a, b, o = 0) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[o + c] + a[r * 3 + 1] * b[o + 3 + c] + a[r * 3 + 2] * b[o + 6 + c])), turnBack = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
// Engine rows of this instant -> bones ready to use on the points of each model. spread 0: engines where the model has them, 1: as far apart as in the game.
export function poses(sim, fleet, pods, spread = 0) {
  const me = sim._web_slot(), raw = sim.HEAPF32.subarray(sim._web_rig(me) >> 2, (sim._web_rig(me) >> 2) + RAW * 12), out = new Float32Array(ROW * 12);
  for (let i = 0; i < 12; i++) compose(fleet.models[fleet.skins[Math.max(0, pods[i * 8])] ?? 0], raw, i * RAW, out, i * ROW, spread); return out;
}
// One craft: five turns and shifts (cockpit, right, left, second right, second left), the flap turns, five loose values -> its bones.
export function compose(m, raw, r, out, o, spread) {
  const K = m.scale, J = m.joints; for (let b = 0; b < BONES; b++) out[o + b * 12] = out[o + b * 12 + 4] = out[o + b * 12 + 8] = 1; if (!J) return;
  J.at.forEach((at, b) => { const R = raw.subarray(r + b * 12, r + b * 12 + 12), p = o + b * 12, home = m.home?.[b]; out.set(R.subarray(0, 9), p); for (let k = 0; k < 3; k++) { const O = at.map(v => v * K), away = home && spread ? (home[k] - O[k]) * spread : 0; out[p + 9 + k] = R[9 + k] + O[k] + away - (O[0] * R[k] + O[1] * R[3 + k] + O[2] * R[6 + k]); } });
  const turn = raw[r + TAIL + 4], c = Math.cos(turn), n = Math.sin(turn);
  for (const [b, on, h, axes, part] of J.flaps || []) { // about its hinge, or its shaft for a fan, then with its carrier
    const e = out.subarray(o + on * 12, o + on * 12 + 12), Q = part ? mul(mul(turnBack(axes), raw, r + 60 + PARTS.indexOf(part) * 9), axes) : [c, 0, -n * axes, 0, 1, 0, n * axes, 0, c], hk = h.map(v => v * K), s = [0, 1, 2].map(k => hk[k] - (hk[0] * Q[k] + hk[1] * Q[3 + k] + hk[2] * Q[6 + k])), p = o + b * 12; out.set(mul(Q, e), p); for (let k = 0; k < 3; k++) out[p + 9 + k] = s[0] * e[k] + s[1] * e[3 + k] + s[2] * e[6 + k] + e[9 + k];
  }
  out.set(raw.subarray(r + TAIL, r + TAIL + 4), o + BONES * 12);
}
export const homes = ([a, b], two = [1.5, 0, 3]) => { const e = s => [b[0] * s, b[1], b[2]], f = s => e(s).map((q, k) => q + two[k] * (k ? 1 : s)); return [a, e(1), e(-1), f(1), f(-1)]; };
// Tells the engine which model each craft wears, and learns from it where the game itself puts the cockpit and the engines.
export function fit(sim, fleet, pods) {
  const me = sim._web_slot(), F = (p, n) => [...sim.HEAPF32.subarray(p >> 2, (p >> 2) + n)], two = F(sim._web_pod_second(), 3);
  for (const m of fleet.models) if (m.joints) { const v = F(sim._web_pod_visual(m.pilote), 18); m.joints.tie = v.slice(15, 18); const e = s => [v[3] * s, v[4], v[5]], f = s => e(s).map((q, k) => q + two[k] * (k ? 1 : s)); m.home = [v.slice(0, 3), e(1), e(-1), f(1), f(-1)]; }
  for (let i = 0; i < 12; i++) { const m = fleet.models[fleet.skins[Math.max(0, pods[i * 8])] ?? 0], slot = i === 0 ? me : i <= me ? i - 1 : i; if (m.joints) sim._web_rig_pilot(slot, m.pilote, m.joints.at.length - 1); }
}
// The points of a model at this instant, in the craft's own frame. row: its bones, or nothing for the pose of the file.
// Only the driver's head is removed in first person. The cockpit, controls and
// the other drivers keep their original geometry. A separate copy avoids leaks
// into third-person views and into the other computers in a room.
const firstPersonModels = new WeakMap();
function withoutHead(shape) {
  if (!shape.crew) return shape;
  if (firstPersonModels.has(shape)) return firstPersonModels.get(shape);
  const j = shape.crew, head = p => p[2] >= j.neck - .04 * j.tall && p[1] < j.at[1] + .4 * j.tall;
  const tris = shape.tris.slice();
  for (let i = j.from * 9; i < tris.length; i += 9) {
    if (![0, 3, 6].some(k => head(tris.subarray(i + k, i + k + 3)))) continue;
    for (const k of [3, 6]) tris.set(tris.subarray(i, i + 3), i + k);
  }
  const runs = shape.runs.map(r => r.crew && r.p.some(head) ? { ...r, off: true } : r);
  const copy = { ...shape, tris, runs }; firstPersonModels.set(shape, copy); return copy;
}
export function posed(shape, row, firstPerson = false) {
  if (firstPerson) shape = withoutHead(shape);
  if (!row || !shape.bind) return shape;
  const put = (p, w, out, o) => { const [a, b, t, soft] = w; for (let k = 0; k < 3; k++) { const A = p[0] * row[a * 12 + k] + p[1] * row[a * 12 + 3 + k] + p[2] * row[a * 12 + 6 + k] + row[a * 12 + 9 + k]; out[o + k] = t ? A * (1 - t) + (p[0] * row[b * 12 + k] + p[1] * row[b * 12 + 3 + k] + p[2] * row[b * 12 + 6 + k] + row[b * 12 + 9 + k]) * t : A; } if (soft === 1 && b < 3) out[o + 2] -= Math.sin(2 * Math.PI * (1 - t)) * row[BONES * 12 + b]; return out; };
  let T = shape.tris; const B = shape.bind, tris = new Float32Array(T.length), live = shape.crew && row.length > SEAT ? bend(shape.crew, row, SEAT) : null; if (live) { T = T.slice(); live.all(T, shape.crew.from * 9); } for (let i = 0, n = 0; i < tris.length; i += 3, n++) { const o = B[n] * 12, x = T[i], y = T[i + 1], z = T[i + 2]; tris[i] = x * row[o] + y * row[o + 3] + z * row[o + 6] + row[o + 9]; tris[i + 1] = x * row[o + 1] + y * row[o + 4] + z * row[o + 7] + row[o + 10]; tris[i + 2] = x * row[o + 2] + y * row[o + 5] + z * row[o + 8] + row[o + 11]; }
  const lost = row[LOST], away = new Set(lost ? [1, 2, 3, 4].filter(b => lost >> b & 1).flatMap(b => [b, ...shape.joints.flaps?.filter(f => f[1] === b).map(f => f[0]) || []]) : []); if (lost) for (let i = 0; i < tris.length; i += 9) if (away.has(shape.bind[i / 3])) tris.fill(tris[i], i, i + 9);
  let worn = null; if (row.length > WEAR) for (let k = 0; k < 6 && !worn; k++) if (row[WEAR + k] > 0) worn = pieces(shape); let veil = null; if (worn) { const off = id => { const s = stateOf(row, WEAR, id); return s < 0 || s > 0 && !blink(row, WEAR, id); }; for (const P of bare(worn, off)) { if (away.has(P.bone)) continue; /* the whole engine is gone: no heart is left of it */ veil ??= tris.slice(); for (const i of P.faces) { if (P.flap || !P.bone) veil.fill(veil[i * 9], i * 9, i * 9 + 9); else for (let k = i * 9; k < i * 9 + 9; k += 3) { const o = B[k / 3] * 12, a = shape.joints.at[P.bone], ax = a[0] * shape.scale, az = a[2] * shape.scale, x = ax + (T[k] - ax) * CORE, y = T[k + 1], z = az + (T[k + 2] - az) * CORE; for (let q = 0; q < 3; q++) veil[k + q] = x * row[o + q] + y * row[o + 3 + q] + z * row[o + 6 + q] + row[o + 9 + q]; } tris.fill(tris[i * 9], i * 9, i * 9 + 9); } } } // what has come off hides nothing any more where it was: nothing at all for a flap or the cockpit; of an engine the heart is left, a much thinner core around its axis (veil), or one would see right through, as through glass
  const lit = row[BONES * 12], runs = shape.runs.map((r, at) => {
    if (r.off) return r;
    if (worn?.runs[at]) { const s = stateOf(row, WEAR, worn.runs[at]); if (s) { const c = s > 0 && blink(row, WEAR, worn.runs[at]); if (!c) return { ...r, off: true }; r = { ...r, c, glow: 1 }; } }
    if (lost && r.w[0][3] !== 1 && r.w.some(w => away.has(w[0]) || away.has(w[1]))) return { ...r, off: true };
    if (r.w[0][3] === 1) { if (lost && away.has(r.w[0][1])) return { ...r, off: true }; if (row[DYE] >= 1) r = { ...r, c: [row[DYE] - 1, row[DYE + 1] - 1, row[DYE + 2] - 1] }; /* it lets go at the cockpit: all of it stays on the engine */ const o = CORDS + (r.w[0][1] - 1) * (1 + CORD * 3); if (row[o]) return { ...r, p: r.p.map((_, i) => [row[o + 1 + i * 3], row[o + 2 + i * 3], row[o + 3 + i * 3]]), glow: Math.min(1, row[o] - 1), off: false }; }
    let p = (live && r.crew ? r.p.map(live.one) : r.p).map((q, i) => put(q, r.w[i], [0, 0, 0], 0)); if (r.w[0][3] === 2 && lit < 1) { const a = r.w.findIndex(w => w[2] === 0), b = r.w.findIndex(w => w[2] === 1), mid = p[a].map((v, k) => (v + p[b][k]) / 2); p = p.map(q => q.map((v, k) => mid[k] + (v - mid[k]) * lit)); } return { ...r, p, off: r.w[0][3] === 2 && !(lit > 0) }; });
  return { ...shape, tris, veil, runs };
}
