import { recall } from './memoire.js';
import { readDrivers, seated } from './equipage.js';
import { heliosLaser } from './laser-helios.js';
// The bench: one craft over a plain corridor, another one that runs into it when asked (chocs.js), a dial for every effect, every accident on a button, a camera that turns around. Same models, rig, effects, wrecks (wreck.c) and renderers as in a race;
// only what the game would say is made up here (states, movements, walls). No game file is needed.
import { loadModels } from './pods.js'; import { balls, Duel, KINDS, AFTER, outcome, part } from './chocs.js'; import { additions } from './ajouts.js'; import { pieces } from './usure.js'; import { compose, homes, BONES, ROW, RAW, PARTS, TAIL, posed } from './rig.js'; import { Effects, FX, DENSITY, wrecks, hits } from './effects.js'; import { VectorView } from './vector.js';
import { FAMILIES } from './cascade.js'; import { TABLE, SET, MOST, STEP as NOTCH, usual, plain, save, reset, read, text, tune, follow, PALETTE, COLORS, ink, paint, hex, unhex } from './reglages.js'; import createSim from './sim.js';
const $ = id => document.getElementById(id), TOP = 500 /* its top speed, as an ordinary craft of the race */, WALL = 46, STEP = 200, [baseModels, sim] = await Promise.all([loadModels(async f => (await fetch('modeles/' + f)).text()), createSim({ print() {}, printErr() {} })]); let Scene3D = null; try { ({ Scene3D } = await import('./render3d.js')); } catch (e) { console.warn(e); }
let models = baseModels;
const savedGame = await recall();
if (savedGame?.files) {
  try {
    const reader = await createSim({ print() {}, printErr() {} });
    reader.FS.mkdirTree('/data/lev01');
    for (const [path, bytes] of Object.entries(savedGame.files)) reader.FS.writeFile(path, bytes);
    if (reader._web_load() === 0) {
      const drivers = readDrivers(reader);
      models = baseModels.map(model => seated(model, drivers[model.pilote]));
    }
  } catch (error) { console.error('Pilotes du banc', error); }
}
for (const m of models) m.home = homes(m.joints.home); $('pod').replaceChildren(...models.map((m, i) => new Option(m.nom, i))); sim._web_lab_reset(); tune(sim);
const whole = () => ({ out: 0, spun: 0, spin: 0, ramp: 0, since: 0, gone: 0, hurt: new Float32Array(6), kick: [0, 0], roll: 0, rolls: 0 }); // what a shock can do to either craft, before anything has happened
const s = { t: 0, x: 0, y: 0, yaw: .7, up: .34, far: 26, boost: 0, heat: 100, rest: 0, lit: 1, flame: 0, fire: [0, 0], ...whole(), aside: 0, fan: 0, eye: null, stand: null }, o = { on: false, model: null, x: 0, y: 0, v: 0, fan: 0, ...whole(), stand: null, duel: null, over: 0, told: '' }, rot = (a, x, y, z) => { const c = Math.cos(a), n = Math.sin(a), k = 1 - c; return [c + x * x * k, x * y * k + z * n, x * z * k - y * n, y * x * k - z * n, c + y * y * k, y * z * k + x * n, z * x * k + y * n, z * y * k - x * n, c + z * z * k]; }, times = (a, b) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]));
// ground at 0, two walls, and a low block every 200 units on the left: the same as in lab.c, for the small pieces that only the page moves
const ray = (o, d, range) => { let best = null; const hit = (t, n) => { if (t > 1e-4 && t <= range && (!best || t < best.t)) best = { t, n, p: o.map((v, k) => v + d[k] * t) }; }; if (d[2]) hit(-o[2] / d[2], [0, 0, 1]); if (d[0]) for (const w of [-WALL, WALL]) { const t = (w - o[0]) / d[0], z = o[2] + d[2] * t; if (z < 26) hit(t, [-Math.sign(w), 0, 0]); }
  const near = Math.round(o[1] / STEP); for (const j of [near - 1, near, near + 1]) { const B = [[-34, -22], [j * STEP + 60, j * STEP + 84], [0, 9]]; for (let k = 0; k < 3; k++) if (d[k]) for (const e of [0, 1]) { const t = (B[k][e] - o[k]) / d[k], p = o.map((v, q) => v + d[q] * t); if (d[k] * (e ? 1 : -1) < 0 && [0, 1, 2].every(q => q === k || p[q] > B[q][0] && p[q] < B[q][1])) { const n = [0, 0, 0]; n[k] = e ? 1 : -1; hit(t, n); } } } return best; };
const corridor = y => { const L = [], c = [.42, .47, .54], a = Math.floor(y / STEP) - 2, put = (p, w = .6) => L.push({ p, c, w, k: 1, on: -1 }); for (let j = a; j < a + 7; j++) { const Y = j * STEP; for (const x of [-WALL, WALL]) { put([[x, Y, 0], [x, Y + STEP, 0]], .8); put([[x, Y, 26], [x, Y + STEP, 26]], .8); for (let q = 0; q < 4; q++) put([[x, Y + q * 50, 0], [x, Y + q * 50, 26]], .35); } for (let q = 0; q < 8; q++) for (const x of [-15, 15]) put([[x, Y + q * 25, .05], [x, Y + q * 25 + 9, .05]], .6); const [u, v, w, z] = [-34, -22, Y + 60, Y + 84]; for (const h of [0, 9]) put([[u, w, h], [v, w, h], [v, z, h], [u, z, h], [u, w, h]], .8); for (const [p, q] of [[u, w], [v, w], [v, z], [u, z]]) put([[p, q, 0], [p, q, 9]], .8); } return L; };
const decor = { tris: new Float32Array([0, 0, -9e4, 1, 0, -9e4, 0, 1, -9e4]), ink: new Float32Array([.2, .2, .2, 1]), owner: new Uint16Array(1), air: { far: 3000, fog: null, sky: null }, shown: new Uint8Array(1), moved: [], pieces: [{ first: 0, count: 1, lo: [0, 0, -9e4], hi: [1, 1, -9e4], clear: false, facing: false }], pack() { return { tris: this.tris, ink: this.ink, owner: this.owner, air: this.air, pieces: this.pieces }; } };
const vector = new VectorView($('vec')), scene = Scene3D && new Scene3D($('gl')); let model, fleet, pods, effects, view, last, fx = null, before = null, blows = [], lens = 0, met = null;
const heal = () => { sim._web_lab_reset(); effects.serial = 0; Object.assign(s, whole(), { aside: 0, wait: 0 }); Object.assign(o, whole()); blows = []; effects.gerbes.all.length = effects.gerbes.taps.length = effects.gerbes.landed.length = 0; effects.cascade.clear(); effects.fuses.length = effects.bodies.length = effects.bursts.length = 0; effects.shards.clear(); for (const b of effects.pool) b.live = false; for (const c of effects.crafts) Object.assign(c, effects.blank()); effects.cables.on.fill(0); effects.shards.taps.length = 0; before = null; };
async function choose() {
  model = models[+$('pod').value]; o.model = models[+$('autre').value]; o.on = false; o.duel = null; fleet = { models, skins: Object.assign([], { [model.pilote]: +$('pod').value, [o.model.pilote]: +$('autre').value }) }; pods = new Float32Array(96); pods[0] = model.pilote; pods[8] = o.model.pilote; effects = new Effects(fleet, pods, ray, { density: DENSITY[$('densite').value], style: $('style').value, colors: PALETTE }); heal();
  const four = model.joints.at.length > 3, names = four ? ['droit bas', 'gauche bas', 'droit haut', 'gauche haut'] : ['droit', 'gauche']; $('moteurs').replaceChildren(...names.map((n, i) => { const b = document.createElement('button'); b.textContent = 'Arracher le ' + n; b.onclick = () => lose(s, i + 1); return b; }));
  await vector.prepare({ decor, outline: new Float32Array(24), guides: { sides: [[], []], posts: [], rungs: [], rails: [] }, pods, fleet, around: null }); scene?.setTrack(decor, pods, fleet);
}
function aim(dt = 0) { // around the craft, or around what has come off it: right, forward, up, place
  const follow = $('suivre').value, b = follow === 'debris' && effects.bodies.find(b => b.e && !b.chunk), near = follow === 'choc' && o.on && Math.hypot(o.x - s.x, o.y - s.y) < 90, want = b ? [b.x[0], b.x[1], Math.max(3, b.x[2])] : near ? [(s.x + o.x) / 2, (s.y + o.y) / 2, 7] : [s.x * .6, s.y, 7]; s.eye = s.eye && dt < .2 && Math.hypot(...want.map((v, k) => v - s.eye[k])) < 400 && b ? s.eye.map((v, k) => v + (want[k] - v) * Math.min(1, .35 + dt * 8)) : want; const e_ = s.eye;
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw), e = Math.cos(s.up), h = Math.sin(s.up), F = [-c * e, -n * e, -h], l = Math.hypot(F[0], F[1]), R = [F[1] / l, -F[0] / l, 0], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; view.set([...R, ...F, ...U, e_[0] + c * e * s.far, e_[1] + n * e * s.far, Math.max(.8, e_[2] + h * s.far)], 0); view[12] = 62; view[13] = 1; view[14] = 6000;
}
// Throws one part of a craft as it stood in the last picture. c: ours (s) or the other (o); e: 0 the cockpit, else an engine.
const kind = c => c === s ? model : c.model;
function throwOff(c, e, torn, keep = 1) {
  const h = c.stand, m = kind(c), H = sim.HEAPF32, at = sim._web_lab_in() >> 2, T = +$('poussee').value / 100; H.set([...h.pod.slice(0, 12), ...h.v.map(v => v * keep), ...h.w, ...m.home[e], ...m.home[0]], at); const r = Math.random; return sim._web_lab_throw(c === s ? 0 : 1, e, m.pilote, torn ? 85 + 125 * (s.hot ? 1.35 : T) : 0, torn ? 3 + 3.5 * r() : .8 + 2.2 * r(), torn ? 6 + 5 * r() : 13 + 7 * r(), torn ? 5 + 5 * r() : 10 + 9 * r());
}
function lose(c, e) { if (c.gone || c.out >> e & 1 || !c.stand) return; throwOff(c, e, true); c.out |= 1 << e; const four = kind(c).joints.at.length > 3, side = e % 2, gone = four ? c.out >> (side ? 1 : 2) & 1 && c.out >> (side ? 3 : 4) & 1 : 1; if (gone && !c.spun) { c.spun = side ? 1 : 2; c.since = c.spin = c.ramp = 0; } } // with four engines it flies on until a whole side is gone
function whirl() { if (!$('vrille').checked || s.spun || s.gone || !s.stand) return; const side = s.out & 20 ? 2 : 1; for (const e of model.joints.at.length > 3 ? [side, side + 2] : [side]) lose(s, e); } // the box alone makes it spin, for as long as it is ticked: it tears off what it takes, and starts again if the craft has blown up meanwhile
function blow(c = s) { if (c.gone || !c.stand) return; for (let e = 0; e < kind(c).joints.at.length; e++) if (!e || !(c.out >> e & 1)) throwOff(c, e, false, .15); c.gone = .001; }
// The other craft: it takes its place, waits half a second, and comes.
function clash() {
  heal(); s.kick = [0, 0]; const row = m => { const raw = new Float32Array(RAW), out = new Float32Array(ROW); for (let b = 0; b < 5; b++) raw.set([1, 0, 0, 0, 1, 0, 0, 0, 1], b * 12); for (let f = 0; f < PARTS.length; f++) raw.set([1, 0, 0, 0, 1, 0, 0, 0, 1], 60 + f * 9); compose(m, raw, 0, out, 0, 1); return out; };
  o.duel = new Duel(balls(model, row(model)), balls(o.model, row(o.model)), $('genre').value, +$('force').value); o.on = true; o.over = 0; o.stand = null; met = null; lens = 0; effects.crafts[1] = effects.blank(); before = null;
}
function leave() { o.on = false; o.duel = null; o.stand = null; before = null; }
// What the engine would tell of the shock, and what it does to both.
function answer(h) {
  const x = [s.x + h.x[0], s.y + h.x[1], 7.5 + h.x[2]], v = s.stand.v, end = outcome(h.force, $('suites').value); met = x; blows.push({ craft: 0, wall: false, n: h.n, force: h.force / 2.4, x: x.map((q, k) => q + h.n[k] * 5) });
  for (const [c, ball, way] of [[s, h.mine, 1], [o, h.theirs, -1]]) { const hit = part(ball); c.kick = [c.kick[0] + way * h.n[0] * h.force * .3, c.kick[1] + way * h.n[1] * h.force * .3]; c.rolls += way * (h.n[0] || .4) * Math.min(5, h.force / 45); if (hit >= 0) { c.hurt[hit] = Math.min(1, c.hurt[hit] + end.hurt); if (!h.rub) c.hurt[hit % 3 ? hit - 1 : hit + 1] += end.hurt * .4; } if (end.engine) lose(c, ball.e || 1 + (Math.random() < .5 ? 1 : 0)); if (end.all) blow(c); }
  o.told = `${Math.round(h.force)}, ${{ frole: 'frôlement', abime: 'dégâts', arrache: 'réacteur arraché', explose: 'explosion' }[end.how]}`;
}
// What the engine would give for one craft: engines that lean and shake, flaps that open, a cockpit that drags; then the spin when a side is gone (same speeds as swrRace_AnimateSpinoutEngines). w: how it turns, -1 to 1; back: it comes the other way.
function body(c, i, w, dt, v, back = false) {
  if (c.spun && !c.gone) { c.since += dt; c.ramp = Math.min(1, c.ramp + dt * .5); c.spin += dt * c.ramp; if (c.since > 2.6 && !(c === s && $('vrille').checked)) blow(c); } c.rolls += (-c.roll * 30 - c.rolls * 4) * dt; c.roll += c.rolls * dt;
  const m = kind(c), lean = times(rot(-w * .5 + c.roll, 0, 1, 0), rot(-w * .16, 0, 0, 1)), P = back ? times(lean, rot(Math.PI, 0, 0, 1)) : lean, pod = [...P, c.x, c.y, 7.5 + .3 * Math.sin(s.t * 2 + i * 2)], raw = new Float32Array(RAW), dir = c.spun === 1 ? -1 : 1, set = (b, R, d) => { raw.set(R, b * 12); raw.set(d, b * 12 + 9); }, shake = k => .16 * Math.sin(s.t * (7.5 + k * .8) + k + i); view.set(pod, 16 + i * 12);
  const roll = w * .3, open = Math.max(0, w) * .52, close = Math.max(0, -w) * .52; for (let b = 1; b < 5; b++) set(b, times(rot(c.spun && c.spun !== (b % 2 ? 1 : 2) ? dir * c.spin * 6.28 : 0, 0, 1, 0), rot(roll, 0, 1, 0)), [0, 0, shake(b)]); set(0, times(rot(c.spun ? dir * c.spin * 10.4 : 0, dir * .447, .894, 0), rot(-w * .1, 0, 0, 1)), [w * -1.6, -.5 * Math.abs(w), shake(5) * .5]); PARTS.forEach((q, f) => raw.set(rot(q === 0x2e ? -close : q >= 0x20 ? open : close, 1, 0, 0), 60 + f * 9)); c.fan = (c.fan + dt * SET.turbines.vitesse * (.7 + .007 * Math.abs(v))) % (2 * Math.PI); raw[TAIL] = c === s ? s.lit : 1; raw[TAIL + 4] = c.fan; compose(m, raw, 0, view, 160 + i * ROW, 1);
  const was = c.stand, fast = k => Math.max(-900, Math.min(900, (pod[9 + k] - was.pod[9 + k]) / dt)); c.stand = { pod, v: was && dt ? [fast(0), c === s ? v : fast(1), Math.max(-60, Math.min(60, fast(2)))] : [0, v, 0], w: was && dt ? (() => { const o = [0, 0, 0]; for (let k = 0; k < 9; k += 3) { const a = was.pod.slice(k, k + 3), b = pod.slice(k, k + 3); o[0] += a[1] * b[2] - a[2] * b[1]; o[1] += a[2] * b[0] - a[0] * b[2]; o[2] += a[0] * b[1] - a[1] * b[0]; } return o.map(q => q * .5 / dt); })() : [0, 0, 0] };
}
function world(dt) {
  s.t += dt; if (s.rest > 0) { if ((s.rest -= dt) <= 0) s.heat = 100; } else s.heat = Math.min(100, s.heat + (s.boost ? -13 : 9) * dt); if (s.heat <= 0) { s.heat = 0; s.rest = 1.4; } s.hot = s.boost && s.rest <= 0 ? 1 : 0; /* it heats as Anakin's does, ends, and starts again as long as the button is down */ const busy = o.on && !s.spun, aim_ = s.gone ? 0 : +$('vitesse').value * ($('allure').checked && !s.spun && !busy ? s.t % 7 < 3.6 ? 1.15 : s.t % 7 < 4.6 ? 1 : .25 : 1) * (s.hot ? 1.3 : 1) * (model.joints.at.length > 3 && s.out && !s.spun ? .87 : 1), was_ = s.v ?? aim_, v = s.v = s.gone ? 0 : was_ + Math.max(-430 * dt, Math.min(190 * dt, aim_ - was_)), w = $('bouge').checked && !s.spun && !busy ? Math.sin(s.t * 1.1) + (s.out && !s.spun ? .3 * (s.out & 10 ? 1 : -1) : 0) : 0; const ebb = Math.exp(-2.2 * dt); s.kick = s.kick.map(q => q * ebb); s.y += (v + (s.gone ? 0 : Math.max(-v, s.kick[1]))) * dt; s.x = Math.max(-36, Math.min(36, s.x + ((s.aside || w * 9) - s.x) * Math.min(1, dt * (busy && len2(s.kick) > 4 ? .4 : 3)) + s.kick[0] * dt)); view = new Float32Array(160 + ROW * 12);
  if (s.gone) { s.gone += dt; if (s.gone > 5 && !o.on) { Object.assign(s, whole(), { aside: 0 }); sim._web_lab_fade(); } } body(s, 0, w, dt, v);
  if (o.on) {
    const D = o.duel, h = D.step(dt); if (h && s.stand) { o.x = s.x + D.rel[0]; o.y = s.y + D.rel[1]; answer(h); if (!h.rub && $('loupe').checked) lens = 1.6; } if (D.soon && $('loupe').checked) lens = Math.max(lens, .5); if (D.met) o.over += dt; if (o.gone) o.gone += dt; else { o.x = Math.max(-37, Math.min(37, s.x + D.rel[0])); o.y = s.y + D.rel[1]; D.rel[0] = o.x - s.x; } o.v = v + D.go[1]; body(o, 1, 0, dt, o.v, D.back);
    if (o.over > 5.5 || D.t > 9) { if ($('boucle').checked) clash(); else if (o.over > 7 || o.gone > 5 || D.far > 500) leave(); }
  }
  effects.tow.push = s.gone || s.spun ? null : [w * 260 * Math.min(1.2, v / 420), dt ? (v - was_) / dt : 0, 45 * Math.sin(s.t * 2.7) * Math.min(1, v / 300)]; // what the race would make it feel: turns, thrust and brakes, bumps
  aim(dt);
  const st = new Float32Array(FX * 12), T = +$('poussee').value / 100, put = (c, i, hot, v) => { const q = i * FX; st.set([Math.abs(v), T, T, hot, 0, c.gone ? 0 : c.spun, c.spun ? 1 : 0, c.gone ? 1 : 0], q); st.set(c.hurt, q + 14); st[q + 36] = c.hurt.reduce((a, b) => a + b, 0); st[q + 21] = c === s ? s.heat : 100; st[q + 32] = TOP; st[q + 26] = st[q + 27] = 1; st[q + 30] = c.gone ? 0 : c.out; for (let k = 0; k < 6; k++) if (c.hurt[k] > .6) st[q + 8 + k] = 8; }; put(s, 0, s.hot, v); if (o.on) put(o, 1, 0, o.v); if (s.fire[0]) st[9] = 8; if (s.fire[1]) st[12] = 8; st[20] = s.flame ? 1 : 0; return st;
}
const len2 = a => Math.hypot(a[0], a[1]);
const meter = { fps: 0, phy: 0, des: 0, all: 0 }, ease = (k, v) => { meter[k] += (v - meter[k]) * .08; };
function step(dt) {
  if (dt <= 0) return; whirl(); const a = performance.now(); sim._web_lab_step(dt); const b = performance.now(); state = world(dt); const told = hits(sim, effects.serial); told.blows = blows; blows = []; effects.step(dt, view, state, o.on ? 2 : 1, wrecks(sim), told); ease('phy', b - a + effects.cables.time);
}
let state = null;
function show() {
  const w = $('vec').clientWidth || innerWidth - 350, h = $('vec').clientHeight || innerHeight, poly = $('rendu').value === 'polygones' && scene; $('vec').hidden = !!poly; $('gl').hidden = !poly; if (!view) return; const a = performance.now(), d = (effects.plain = $('laser-effets')?.checked ?? false, effects.draw(view)); ease('des', performance.now() - a); fx = { ...d, lines: [...d.lines, ...corridor(s.eye ? s.eye[1] : s.y)], around: false };
  if (poly) scene.render(before?.length === view.length ? before : view, view, 1, o.on ? 2 : 1, main.clientWidth, main.clientHeight, fx); else vector.draw(view, o.on ? 2 : 1, w, h, false, fx); before = view; heliosLaser.update(poly ? null : vector.last, [], [!!s.gone, !o.on || !!o.gone]); const n = vector.last?.strokes; meter.all = poly ? 0 : n?.length || 0;
}
const main = document.querySelector('main'), hold = (id, get, set) => { const b = $(id); b.onclick = () => { set(get() ? 0 : 1); b.setAttribute('aria-pressed', !!get()); }; }; hold('boost', () => s.boost, v => { s.boost = v; if (v) { s.heat = 100; s.rest = 0; } }); hold('courant', () => s.lit, v => s.lit = v); hold('flamme', () => s.flame, v => s.flame = v); hold('feug', () => s.fire[0], v => s.fire[0] = v); hold('feud', () => s.fire[1], v => s.fire[1] = v);
const shove = (x, y, z) => { const n = sim.HEAPF32[sim._web_debris() >> 2]; if (n) sim._web_lab_shove(n - 1, x, y, z); };
$('mur').onclick = () => { const e = [1, 3, 2, 4].find(e => e < model.joints.at.length && !(s.out >> e & 1)); if (!e || s.gone) return; lose(s, e); shove(e % 2 ? 230 : -230, 0, 12); }; // thrown at the wall
$('heurt').onclick = () => { const e = [1, 2, 3, 4].filter(e => e < model.joints.at.length && !(s.out >> e & 1)); if (e.length < 2 || s.gone) return blow(); lose(s, e[0]); shove(-150, 0, 6); lose(s, e[1]); shove(150, 0, 0); }; // two engines into each other
$('tout').onclick = () => blow(s); $('remettre').onclick = () => { $('vrille').checked = false; heal(); }; $('vrille').onchange = () => { s.since = 0; }; /* no longer ticked: it ends as in a race, 2.6 s later */ $('pas').onclick = () => { $('temps').value = '0'; step(1 / 60); show(); };
// explosions, where they are asked for, going along with the craft so that one has the time to see them
const boom = (power, x, n) => effects.burst(x, [0, (s.v || 0) * .85, 0], power, n), high = () => +$('hauteur').value; for (const b of document.querySelectorAll('[data-boum]')) b.onclick = () => boom(+b.dataset.boum, [s.x + 9, s.y + 16, Math.max(.4, high())], high() < 2 ? [0, 0, 1] : [0, 0, 0]);
$('boum-mur').onclick = () => boom(.6, [WALL - .5, s.y + 26, Math.max(1, Math.min(24, high()))], [-1, 0, 0]); $('boum-moteur').onclick = () => { const e = [1, 3, 2, 4].find(e => e < model.joints.at.length && !(s.out >> e & 1)); if (!e || s.gone) return; lose(s, e); const n = sim.HEAPF32[sim._web_debris() >> 2]; if (n) sim._web_lab_bang(n - 1); }; $('boum-deux').onclick = () => { if (!o.on) clash(); o.duel.wait = 0; for (let k = 0; k < 90 && !o.duel.met; k++) step(1 / 60); blow(s); blow(o); };
// pieces of every size, let go from the height above: each throws up as many stars as it is large
// The fireworks, one family after the other: in the air; on the ground, harder and harder; and the whole chain, an explosion whose stars and splinters come down and each open theirs.
$('famille').append(...FAMILIES.map(([k, name]) => new Option(name, k))); let blows_ = 0; const ahead = z => [s.x + 9, s.y + 18, z], going = () => [0, (s.v || 0) * .85, 0];
$('feu-air').onclick = () => effects.cascade.over(ahead(Math.max(6, high())), going(), 1.1, Math.max(6, high()), 0, +$('famille').value); $('feu-sol').onclick = () => { const k = blows_++ % 3; effects.cascade.burst(ahead(.1), [0, 0, 1], [.35, .9, 1.8][k], [.2, .6, 1][k], +$('famille').value || -1); }; /* a splinter, a part, an engine */ $('feu-chaine').onclick = () => { effects.burst(ahead(Math.max(5, high())), going(), 1, [0, 0, 1]); for (let k = 0; k < 6; k++) effects.strike([s.x + 9 + 14 * Math.cos(k), s.y + 22 + 14 * Math.sin(k), .1], [0, 0, 1], going(), 15 + 14 * k, 1, .4 + .7 * k); };
for (const b of document.querySelectorAll('[data-chute]')) b.onclick = () => { const size = +b.dataset.chute, v = [0, (s.v || 0) * .97, -18]; if (size === 3) { const e = [1, 3, 2, 4].find(e => e < model.joints.at.length && !(s.out >> e & 1)); if (!e || s.gone) return; lose(s, e); shove(0, 0, -60); return; } const W = pieces(model), order = W.list.map((q, i) => [q.size, i + 1]).sort((a, b) => a[0] - b[0]), id = order[size === 2 ? order.length - 1 : Math.floor(order.length * .6)][1], runs = size ? model.runs.filter((r, i) => W.runs[i] === id).map(r => ({ c: r.c, p: r.p })) : [{ c: model.runs[0].c, p: [[0, 0, 0], [.5, .2, .1], [.7, -.1, .3]] }], all = runs.flatMap(r => r.p), mid = [0, 1, 2].map(k => all.reduce((a, p) => a + p[k], 0) / all.length), at = [s.x + 8, s.y + 18, Math.max(1.5, high())]; effects.shards.burst([{ runs: runs.map(r => ({ c: r.c, p: r.p.map(p => p.map((q, k) => q - mid[k] + at[k])) })), x: at, v, w: [2, 1, 0] }], at.map((q, k) => q - (k === 2 ? 1 : 0)), effects.density, { force: .05, by: 'whole' }); };
$('autre').replaceChildren(...models.map((m, i) => new Option(m.nom, i))); $('autre').value = models.findIndex(m => /Sebulba/.test(m.nom)); $('genre').replaceChildren(...Object.entries(KINDS).map(([k, t]) => new Option(t, k))); $('genre').value = 'cote'; $('suites').replaceChildren(...Object.entries(AFTER).map(([k, t]) => new Option(t, k)));
const tell = (id, unit = '') => { const put = () => $(id + '-o').textContent = $(id).value + unit; $(id).addEventListener('input', put); put(); }; tell('force'); tell('hauteur'); $('lancer').onclick = () => { if ($('suivre').value !== 'choc') $('suivre').value = 'choc'; s.far = Math.max(s.far, 38); clash(); }; $('arreter').onclick = leave; const extras = () => additions($('ajouts'), () => { tune(sim); dials(false); });
$('autre').onchange = $('pod').onchange = $('style').onchange = choose; $('densite').onchange = e => { effects.density = DENSITY[e.target.value]; };
// ---- the dials
const fold = JSON.parse(sessionStorage.getItem('ouverts') || '["flammes"]');
function dials(more = true) {
  effects?.dye(PALETTE); if (more) extras(); $('reglages').replaceChildren(...TABLE.map(([k, name, own, inks = {}]) => {
    const box = document.createElement('details'), top = document.createElement('summary'), b = document.createElement('b'), mark = document.createElement('i'); box.open = fold.includes(k); box.ontoggle = () => { const i = fold.indexOf(k); if (box.open && i < 0) fold.push(k); if (!box.open && i >= 0) fold.splice(i, 1); sessionStorage.setItem('ouverts', JSON.stringify(fold)); }; b.textContent = name; const dots = document.createElement('span'); dots.className = 'pastilles'; top.append(b, dots, mark); box.append(top);
    const tell = () => { const n = Object.entries(SET[k]).filter(([d, v]) => v !== usual(k, d)).length + Object.keys(inks).filter(c => PALETTE[c]).length; dots.replaceChildren(...Object.keys(inks).map(c => Object.assign(document.createElement('i'), { style: `background:${hex(ink(c))}` }))); mark.textContent = n ? `${n} réglé${n > 1 ? 's' : ''}` : ''; }, rows = Object.entries(own).map(([d, label]) => { const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); i.type = 'range'; i.min = 0; i.max = MOST; i.step = NOTCH; i.dataset.effet = `${k}.${d}`; const put = () => { i.value = SET[k][d]; o.textContent = (+SET[k][d]).toFixed(2); l.className = SET[k][d] !== usual(k, d) ? 'moved' : ''; }; i.oninput = () => { const v = Math.abs(i.value - 1) < .03 ? 1 : +(+i.value).toFixed(2); SET[k][d] = v; put(); tell(); save(); tune(sim); extras(); }; i.ondblclick = () => { SET[k][d] = usual(k, d); put(); tell(); save(); tune(sim); }; l.append(Object.assign(document.createElement('span'), { textContent: label, style: 'flex:1' }), i, o); put(); return l; });
    const wells = Object.entries(inks).map(([c, label]) => { const l = document.createElement('label'), i = document.createElement('input'), one = document.createElement('button'), put = () => { i.value = hex(ink(c)); l.className = PALETTE[c] ? 'teinte moved' : 'teinte'; one.disabled = !PALETTE[c]; }; i.type = 'color'; i.dataset.couleur = c; i.oninput = () => { paint(c, unhex(i.value)); put(); tell(); effects.dye(PALETTE); }; one.textContent = 'Défaut'; one.title = 'Revenir à la couleur par défaut'; one.onclick = e => { e.preventDefault(); paint(c, COLORS[c]); put(); tell(); effects.dye(PALETTE); }; l.append(Object.assign(document.createElement('span'), { textContent: 'Couleur : ' + label.toLowerCase(), style: 'flex:1' }), one, i); put(); return l; });
    const row = document.createElement('div'), back = document.createElement('button'); row.className = 'row'; back.textContent = 'Remettre ce groupe par défaut'; back.onclick = () => { reset(k); tune(sim); dials(); }; row.append(back); box.append(...wells, ...rows, row); tell(); return box; }));
}
const note = t => { $('note').textContent = t; clearTimeout(note.t); note.t = setTimeout(() => $('note').textContent = '', 5000); };
$('origine').onclick = () => { reset(); tune(sim); dials(); note('Tout est revenu à tes valeurs par défaut.'); };
$('n64').onclick = () => { plain(); tune(sim); dials(); note('Tout est à 1 : comme l’original.'); };
$('copier').onclick = async () => { const t = text(); try { await navigator.clipboard.writeText(t); note('Réglages et couleurs copiés.'); } catch { note(t); } };
$('coller').onclick = async () => { try { const all = JSON.parse(await navigator.clipboard.readText()); reset(); read(all); save(); tune(sim); dials(); note('Réglages appliqués.'); } catch { note('Le presse-papiers ne contient pas de réglages.'); } };
dials(); follow(() => { tune(sim); dials(); });
let grab = null; main.onpointerdown = e => { grab = [e.clientX, e.clientY]; main.setPointerCapture(e.pointerId); }; main.onpointermove = e => { if (!grab) return; s.yaw -= (e.clientX - grab[0]) * .006; s.up = Math.max(-.2, Math.min(1.5, s.up + (e.clientY - grab[1]) * .005)); grab = [e.clientX, e.clientY]; }; main.onpointerup = () => grab = null; main.addEventListener('wheel', e => { e.preventDefault(); s.far = Math.max(6, Math.min(240, s.far * Math.exp(e.deltaY * .001))); }, { passive: false });
await choose(); let acc = 0, told = 0; const loop = now => { requestAnimationFrame(loop); const real = Math.min(.1, (now - (last ?? now)) / 1000); if (real > 0) ease('fps', 1 / real); last = now; if ($('orbite').checked) s.yaw += real * .5; const slow = lens > 0 && +$('temps').value === 1; if (slow) lens -= real; const pace = slow ? .16 : +$('temps').value; if (pace === 1) { acc += real; while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; } } else if (pace > 0) step(real * pace); if (!view) step(1 / 60); else aim(real); show();
  if (now - told > 250) { told = now; const n = sim.HEAPF32[sim._web_debris() >> 2]; $('m-fps').textContent = meter.fps.toFixed(0); $('m-phy').textContent = meter.phy.toFixed(3) + ' ms'; $('m-des').textContent = meter.des.toFixed(2) + ' ms'; $('m-corps').textContent = n + effects.bodies.filter(b => !b.link).length; $('m-liens').textContent = effects.stats.links; $('m-traits').textContent = `${effects.stats.lines} sur ${Math.round(effects.room * SET.budget.taux * 1.5)}`; $('m-tout').textContent = meter.all || '–'; $('m-etoiles').textContent = `${effects.gerbes.all.filter(b => b.kind < 2).length} + ${effects.gerbes.all.filter(b => b.kind === 2).length} + ${effects.stats.cascade || 0}`; $('m-choc').textContent = o.told || '–'; } }; requestAnimationFrame(loop);
window.essais = { s, o, clash, leave, step, show, get effects() { return effects; }, get view() { return view; }, vector, scene, lose, blow, heal, world, sim, SET, PALETTE, meter }; // for tests

// Reproducible live inspection of every supplied model through the real output.
$('audit-pods').onclick = async () => {
  $('audit-pods').disabled = true;
  $('laser-clean').click();
  $('boucle').checked = false;
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  for (let i=0;i<models.length;i++) {
    $('pod').value = i;
    await choose();
    $('audit-state').textContent = (i+1)+'/12 · '+models[i].nom+' · intact';
    await pause(900);
    lose(s,1);
    if (model.joints.at.length > 3) lose(s,3);
    $('audit-state').textContent = (i+1)+'/12 · '+models[i].nom+' · vrille';
    await pause(1800);
    blow(s);
    $('audit-state').textContent = (i+1)+'/12 · '+models[i].nom+' · destruction et débris';
    await pause(2500);
  }
  $('audit-state').textContent = '12/12 · séquence terminée';
  $('audit-pods').disabled = false;
};
