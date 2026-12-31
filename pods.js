// The craft: Rémy's own wire models (web/modeles, OBJ + MTL). Lines ("l") are what is drawn, faces of the groups "Occlusion_..." only hide what is behind them.
// In the files Y is up, Z forward and X to the left; here x right, y forward, z up, in the simulation's units.
import { JOINTS, carry, CORD } from './rig.js'; import { smooth } from './cables.js';
export const SCALE = 16; // the game's own size: its shapes are drawn at 0.016, and the points of these models are its points divided by 1000 (test/pivots.mjs)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function parse(obj, mtl, about = {}) {
  const ink = {}; let m = ''; for (const l of mtl.split(/\r?\n/)) { const w = l.trim().split(/\s+/); if (w[0] === 'newmtl') m = w[1]; else if (w[0] === 'Kd') ink[m] = w.slice(1, 4).map(Number); }
  const V = [], tint = [], groups = new Map(), tris = [], skin = [], bind = [], tags = [], joints = JOINTS[about.fichier] || null, faces = new Map(), file = i => [V[i][0] / SCALE, V[i][1] / SCALE, V[i][2] / SCALE]; let name = '', mat = '';
  for (const l of obj.split(/\r?\n/)) { const w = l.trim().split(/\s+/), id = s => { const i = parseInt(s); return i < 0 ? V.length + i : i - 1; };
    if (w[0] === 'v') { const [x, y, z, ...c] = w.slice(1).map(Number); V.push([-x * SCALE, z * SCALE, y * SCALE]); tint.push(c.length >= 3 ? c : null); }
    else if (w[0] === 'o' || w[0] === 'g') name = w.slice(1).join(' '); else if (w[0] === 'usemtl') mat = w[1];
    else if (w[0] === 'l') { const p = w.slice(1).map(id), key = name + '|' + mat; if (!groups.has(key)) groups.set(key, { c: ink[mat], e: [], name }); for (let i = 1; i < p.length; i++) groups.get(key).e.push([p[i - 1], p[i]]); }
    else if (w[0] === 'f') { const p = w.slice(1).map(id); if (!faces.has(name)) faces.set(name, []); for (let i = 1; i + 1 < p.length; i++) { tris.push(...V[p[0]], ...V[p[i]], ...V[p[i + 1]]); faces.get(name).push([tris.length / 9 - 1, p[0], p[i], p[i + 1]]); skin.push(...(ink[mat] || [.3, .3, .3])); tags.push(name); } } }
  if (joints) for (const [piece, list] of faces) { const w = carry(joints, piece, list.flatMap(([, ...v]) => v.map(file))); list.forEach(([t], k) => { for (let j = 0; j < 3; j++) bind[t * 3 + j] = w[k * 3 + j][0]; }); }
  const runs = []; for (const { c, e, name: piece } of groups.values()) for (const part of joints ? apart(e) : [e]) { const ids = [...new Set(part.flat())], held = joints && new Map(carry(joints, piece, ids.map(file)).map((w, i) => [ids[i], w])); for (const r of trails(part, V)) { const p = r.map(i => V[i]), rgb = c || tint[r[0]] || [.8, .8, .8], top = Math.max(...rgb, .01), lift = Math.max(1, .8 / top); let long = 0, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; p.forEach((q, i) => { if (i) long += dist(q, p[i - 1]); q.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }); runs.push({ p, c: rgb.map(v => Math.min(1, v * lift)), long, size: dist(lo, hi), piece, w: held && r.map(i => held.get(i)) }); } }
  for (const r of runs) if (r.w?.[0][3] === 1 && r.p.length > 1) { if (r.w[0][2] > r.w.at(-1)[2]) { r.p.reverse(); r.w.reverse(); } const q = new Float32Array(CORD * 3), n = r.p.length, e = r.w[0][1]; smooth(r.p.flat(), 0, n, q, 0, CORD); r.p = Array.from({ length: CORD }, (_, k) => k === 0 ? r.p[0] : k === CORD - 1 ? r.p[n - 1] : [q[k * 3], q[k * 3 + 1], q[k * 3 + 2]]); const lo = r.p[0][1], hi = r.p.at(-1)[1]; r.w = r.p.map((p, k) => [0, e, k === 0 ? 0 : k === CORD - 1 ? 1 : Math.max(0, Math.min(1, (p[1] - lo) / (hi - lo))), 1]); } // a cable: always CORD points, from the cockpit to its engine
  runs.sort((a, b) => b.size - a.size); let reach = 0; for (const r of runs) for (const q of r.p) reach = Math.max(reach, Math.abs(q[0]), Math.abs(q[1]) * .6, Math.abs(q[2]));
  return { ...about, runs, tris: new Float32Array(tris), skin, tags, reach, scale: SCALE, joints: joints && { at: joints.at, flaps: joints.flaps, jets: joints.jets, tie: joints.tie, home: joints.home }, bind: joints && Uint8Array.from(bind) }; // skin: the colour of each hiding face, for the polygon view
}
function apart(edges) { // the separate shapes of a group: the three flaps of an engine share one name
  const up = new Map(), top = v => { while (up.has(v) && up.get(v) !== v) v = up.get(v); return v; }; for (const [a, b] of edges) { const x = top(a), y = top(b); up.set(x, x); up.set(y, x); } const out = new Map(); for (const e of edges) { const k = top(e[0]); if (!out.has(k)) out.set(k, []); out.get(k).push(e); } return [...out.values()];
}
function trails(edges, V) { // segments that touch become one line, going as straight as possible, so a pen or a beam lifts less often
  const at = new Map(), left = new Set(edges.map((_, i) => i)); edges.forEach(([a, b], i) => { for (const v of [a, b]) at.set(v, [...(at.get(v) || []), i]); }); const free = v => at.get(v).filter(i => left.has(i)), out = [];
  while (left.size) { const odd = [...at.keys()].find(v => free(v).length % 2), start = odd ?? edges[left.values().next().value][0], run = [start]; for (let v = start, from = null; ;) { const next = free(v); if (!next.length) break; const turn = i => { if (from === null) return 0; const w = edges[i][0] === v ? edges[i][1] : edges[i][0], a = V[v].map((x, k) => x - V[from][k]), b = V[w].map((x, k) => x - V[v][k]); return -(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1); }; const i = next.reduce((p, q) => turn(q) < turn(p) ? q : p); left.delete(i); from = v; v = edges[i][0] === v ? edges[i][1] : edges[i][0]; run.push(v); } out.push(run); }
  return out;
}
// Handling of the 23 competitors and their names, from the player's own program file.
export function roster(exe) {
  const v = new DataView(exe.buffer, exe.byteOffset, exe.byteLength), pe = v.getUint32(0x3c, true), opt = v.getUint16(pe + 20, true), S = []; for (let i = 0; i < v.getUint16(pe + 6, true); i++) { const o = pe + 24 + opt + 40 * i; S.push([0x400000 + v.getUint32(o + 12, true), v.getUint32(o + 16, true), v.getUint32(o + 20, true)]); }
  const at = va => { const s = S.find(([a, n]) => va >= a && va < a + n); return s ? s[2] + va - s[0] : -1; }, text = va => { let p = at(va), s = ''; if (p < 0) return ''; while (exe[p] && s.length < 60) s += String.fromCharCode(exe[p++]); return s.split('~~').pop().replace(/^\/.*\//, '').trim(); };
  const h = at(0x4c2bb0), d = at(0x4c2700); if (h < 0 || d < 0) return null; const f = (p, k) => v.getFloat32(h + 60 * p + 4 * k, true); return Array.from({ length: 23 }, (_, p) => ({ pilot: p, name: [0x14, 0x18].map(o => text(v.getUint32(d + 52 * p + o, true))).filter(Boolean).join(' '), speed: f(p, 4), turn: f(p, 2), accel: f(p, 3), mass: f(p, 12) }));
}
// Which model each competitor flies: its own when there is one, else the one that handles most alike, shared out evenly.
export function share(people, models) {
  const out = people.map(p => models.findIndex(m => m.pilote === p.pilot)), room = Math.ceil(people.length / models.length), used = models.map((_, i) => out.filter(q => q === i).length), far = (p, m) => { const q = people[m.pilote]; return ((p.speed - q.speed) / 125) ** 2 + ((p.turn - q.turn) / 40) ** 2 + ((p.accel - q.accel) / 3) ** 2 + ((p.mass - q.mass) / 40) ** 2; };
  const pairs = people.flatMap(p => out[p.pilot] < 0 ? models.map((m, i) => [far(p, m), p.pilot, i]) : []).sort((a, b) => a[0] - b[0]); for (const [, p, i] of pairs) if (out[p] < 0 && used[i] < room) { out[p] = i; used[i]++; } return out;
}
export async function loadModels(read) { const list = JSON.parse(await read('modeles.json')); return Promise.all(list.map(async m => parse(await read(m.fichier + '.obj'), await read(m.fichier + '.mtl'), m))); }
