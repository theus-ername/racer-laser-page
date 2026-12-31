import { xboxInput, BoostHold } from './xbox-controls.js';
import { heliosLaser } from './laser-helios.js'; import { light, profile, setProfile, PROFILES } from './mode.js'; import { gauges, reading } from './jauges.js';
import createSim from './sim.js';
import { Scene3D } from './render3d.js';
import { Track } from './track.js';
import { Decor } from './decor.js';
import { guides } from './guides.js';
import { HighCamera, FarCamera, BackCamera, WreckCamera, OrbitCamera, CockpitCamera, pilotFrame, fieldAngle, fieldPercent, SLED, TILT } from './camera.js'; import { Board } from './panneau.js'; import { poses, fit, ROW } from './rig.js';
import { Vectrex } from './vectrex.js';
import { Party } from './net.js'; import { Host, join as reach_, possible } from './liaison.js';
import { GAME_FILES as WANTED, MOST, fingerprint, pack } from './shared.js';
import { VectorView } from './vector.js';
import { Sosci } from './sosci.js';
import { Controls, ACTIONS, PAD, readMap } from './controls.js';
import { Hud } from './hud.js'; import { signs } from './signes.js';
import { readDisplay } from './display.js';
import { write } from './filet.js';
import { loadModels, roster, share } from './pods.js'; import { readDrivers, manned } from './equipage.js'; import { readCast } from './figurants.js'; import { Arrivee, LEVELS } from './arrivee.js';
import { Effects, FX, COLORS, NAMES, DENSITY, wrecks, hits } from './effects.js'; import { load as dials, tune as calibrate, follow, PALETTE, ink, paint as tint, hex, unhex } from './reglages.js'; import { additions } from './ajouts.js'; import { Sol } from './sol.js'; import { landscape } from './horizon.js'; import { across } from './travers.js'; import { keep, recall, forget, keepSounds, recallSounds } from './memoire.js'; import { Son } from './son.js'; import { allowed, MAP } from './bruitages.js'; import { findEdges } from './contours.js';

const $ = id => document.getElementById(id);
const S = { phase: 0, timer: 1, racers: 2, laps: 3, lap: 4, time: 5, rank: 6, finished: 7, speed: 8, progress: 9, offset: 10, height: 11, boost: 12, charge: 13, temp: 14, turn: 15, dead: 16, invincible: 17, boosting: 18, wall: 19, damage: 20, braking: 21, maxSpeed: 22, pods: 24 };
const STEP = 1 / 60, INTRO = 5, BEHIND = [1, 2]; // BEHIND: the views of the game that show one's own craft from behind
const files = {};          // path -> Uint8Array
let party = null, host = null /* the room this page holds for the others */, roomsAvailable = false, far = false /* no server here: from computer to computer */, addresses = [], names = []; // addresses: where other computers find this server; names: the 23 pilots
let race = null;           // { sim, state, outline, trail, ... }
let paused = false, busy = false, scene = null, style = localStorage.getItem('style') || 'vecteur'; // vecteur, polygones or plan
const controls = new Controls(), hud = new Hud($('hud'));
let high = localStorage.getItem('vue') === 'haute', beam = null; // the raised view, shared by the screen and the beam
try { scene = new Scene3D(document.getElementById('gl')); } catch (e) { console.warn(e); if (style === 'polygones') style = 'vecteur'; }
const vector = new VectorView($('vec')); let forLaser = null; // the drawing of the laser alone, made the first time a laser and a full screen are wanted together
const seen_ = () => light() ? 'vecteur' : style; // « Rendu Helios » is a drawing in lines, whatever the screen shows otherwise
const laserView = () => { forLaser ??= new VectorView(null, { laser: true }); return forLaser; };

// ---------- files ----------
function showFiles() {
  $('files').replaceChildren(...Object.entries(WANTED).map(([name, path]) => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
    a.textContent = name; b.textContent = files[path] ? 'prêt' : 'à fournir'; li.className = files[path] ? 'ok' : ''; li.append(a, b); return li;
  }));
  const ready = Object.values(WANTED).every(p => files[p]);
  $('files').hidden = ready;
  $('start').disabled = $('check').disabled = !ready || busy || !!party;
  $('create').disabled = $('join').disabled = !ready || busy || !!party || !roomsAvailable && !far;
  return ready;
}
let keysFile = null, touched = false; // the player's own key settings, kept with the files; touched: a folder has been given since the page opened
async function takeFiles(list) {
  let found = 0; touched = true;
  for (const f of list) {
    const path = WANTED[f.name.toLowerCase()];
    if (path) { files[path] = new Uint8Array(await f.arrayBuffer()); found++; }
    if (f.name.toLowerCase() === 'current_control.map') { keysFile = new Uint8Array(await f.arrayBuffer()); const m = readMap(new TextDecoder('latin1').decode(keysFile)); if (m) controls.use(m); }
  }
  const heard = await takeSounds(list), ready = showFiles();
  if (ready) await fillPods();
  if (ready) { message('Prêt à lancer'); const kept = await keep({ files: { ...files }, map: keysFile }); $('quit').hidden = !kept; if (kept) open_(); status((kept ? 'Fichiers prêts, et retenus dans ce navigateur : la prochaine fois, le lien suffit.' : 'Fichiers prêts.') + (heard ? ` ${heard} sons trouvés.` : son.ready ? '' : ' Aucun son trouvé : ils sont dans data/wavs/22K.'), 'ok'); }
  else status(found ? 'Il manque encore des fichiers.' : 'Aucun fichier attendu ici. Choisis le dossier qui contient SWEP1RCR.EXE et data.', 'bad');
}
// The sounds: Sounds.map, and the files of data/wavs/22K that web/bruitages.js names. Nothing else is read, and the music never.
const elsewhere = p => /(^|\/)(11k|music)(\/|$)/i.test(p);
const give = kit => { son.load(kit.map, kit.files); if (race?.sim) { son.equip(race.sim); son.open(); } }; // they may come after the race has begun
async function takeSounds(list) {
  let map = null; const wavs = []; for (const f of list) { const n = f.name.toLowerCase(); if (n === MAP) map = f; else if (allowed(n) && !elsewhere(f.webkitRelativePath || '')) wavs.push(f); } if (!map || !wavs.length) return 0;
  const bytes = async f => new Uint8Array(await f.arrayBuffer()), kit = { map: await bytes(map), files: [] }; for (let i = 0; i < wavs.length; i += 40) kit.files.push(...await Promise.all(wavs.slice(i, i + 40).map(async f => [f.name.toLowerCase(), await bytes(f)]))); give(kit); await keepSounds(kit); return kit.files.length;
}
// Back on a computer that has already been given the folder: the game is ready at once.
async function remembered() {
  const kit = await recall(); if (!kit?.files || touched || !Object.values(WANTED).every(p => kit.files[p])) return;
  Object.assign(files, kit.files); if (kit.map) { keysFile = kit.map; const m = readMap(new TextDecoder('latin1').decode(kit.map)); if (m) controls.use(m); }
  const left = localStorage.getItem('depart') === 'sans réponse' && !sessionStorage.getItem('ici'); $('quit').hidden = false; showFiles(); await fillPods(); if (!race) { status('Fichiers retrouvés dans ce navigateur.', 'ok'); message('Prêt à lancer'); } recallSounds().then(k => { if (k?.map && !son.ready) give(k); else if (!son.ready && !race) status('Fichiers retrouvés. Pour entendre la course, choisis le dossier du jeu encore une fois : ses sons n’avaient pas été lus.', 'ok'); showSound(); }); open_(); if (left) goodbye('Le jeu est resté dans ce navigateur', 'La dernière fois, la page a été fermée sans choisir. On le garde ?');
}
// Leaving. A browser never lets a page show its own window when its tab is closed, so the question has a button; if the tab goes without an answer, it comes back at the next visit.
const open_ = () => { sessionStorage.setItem('ici', '1'); if (localStorage.getItem('depart') !== 'toujours') localStorage.setItem('depart', 'sans réponse'); }; // a reload is not a departure: this tab remembers it is here
function goodbye(title, text) { $('byetitle').textContent = title; $('byetext').textContent = text; $('byealways').checked = localStorage.getItem('depart') === 'toujours'; if (!$('bye').open) $('bye').showModal(); }
async function leave() { heliosLaser.lock(false); if (party) leaveRoom(true); race = null; paused = false; if (scope?.ctx) { await scope.stop(); $('scopesend').textContent = 'Envoyer le signal audio'; $('scopestate').textContent = 'Envoi arrêté.'; $('scopestats').textContent = ''; } if (beam?.sending) beam.stop(); }
$('quit').onclick = async () => { $('quit').blur(); await leave(); message('À bientôt'); const size = (Object.values(files).reduce((n, f) => n + f.length, 0) + [...son.files.values()].reduce((n, f) => n + f.length, 0)) / 1e6; goodbye('Vas-tu rejouer aujourd’hui ?', `Le jeu est gardé dans ce navigateur (${size.toFixed(0)} Mo).`); };
$('byekeep').onclick = () => { localStorage.setItem('depart', $('byealways').checked ? 'toujours' : 'gardé'); $('bye').close(); status('Jeu gardé : le lien suffira.', 'ok'); };
$('byedrop').onclick = async () => { $('bye').close(); await leave(); if (!await forget()) { status("Le jeu n'a pas pu être supprimé. Ferme les autres onglets du jeu, puis recommence.", 'bad'); return; }
  localStorage.removeItem('depart'); for (const p of Object.values(WANTED)) delete files[p]; son.load(null, []); keysFile = null; hud.signs = scopeHud.signs = null; $('folder').value = ''; $('quit').hidden = true; showFiles(); message('Choisis le dossier du jeu'); status('Jeu supprimé de ce navigateur.', 'ok'); };
async function walk(entry, out) {
  if (entry.isFile) { const n = entry.name.toLowerCase(); if (WANTED[n] || n === 'current_control.map' || n === MAP || allowed(n)) out.push(await new Promise((y, n) => entry.file(y, n))); return; }
  if (elsewhere(entry.name)) return; const reader = entry.createReader();
  for (;;) { const part = await new Promise((y, n) => reader.readEntries(y, n)); if (!part.length) break; for (const e of part) await walk(e, out); }
}
$('folder').addEventListener('change', e => takeFiles(e.target.files));
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', async e => {
  e.preventDefault(); document.body.classList.remove('drop');
  const entries = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry()).filter(Boolean), out = [];
  for (const entry of entries) await walk(entry, out);
  takeFiles(out);
});

// ---------- simulation ----------
const LOAD_ERRORS = { '-1': 'EXE introuvable.', '-2': "Ce fichier EXE n'est pas lisible.", '-3': "Cette version de l'EXE n'est pas prise en charge (version GOG attendue)." };
async function newRace(track, racers, laps, demo, pilot = +$('hull').value || 0, rivals = +$('rivals').value, pace = allure) {
  const log = [];
  const sim = await createSim({ print: t => log.push(t), printErr: t => log.push(t) });
  sim.FS.mkdirTree('/data/lev01');
  // canOwn=false copies the bytes: the originals stay intact for the next race
  for (const [path, bytes] of Object.entries(files)) sim.FS.writeFile(path, bytes);
  let e = sim._web_load(); sim._web_hud_mode(+$('repere').value);
  if (e) throw new Error(LOAD_ERRORS[e] || `Chargement refusé (${e}).`);
  sim._web_set_pilot(pilot); sim._web_set_rivals(rivals); pace.forEach((v, k) => sim._web_set_pace(k, v / 100));
  e = sim._web_start(track, racers, laps, demo);
  if (e) throw new Error(`La course n'a pas démarré (${e}).`);
  const n = sim._web_outline_count(), p = sim._web_outline() >> 2;
  return { sim, log, track, scenery: new Track(sim), outline: sim.HEAPF32.slice(p, p + n * 12), count: n, state: null, trail: [], acc: 0, cost: 0 };
}
let spread = localStorage.getItem('ecart') === 'modele' ? 0 : 1; // where the engines stand: as far apart as in the game, which its movements need, or as in the files
let troupe = null, busyness = localStorage.getItem('arrivee') in LEVELS ? localStorage.getItem('arrivee') : 'animee'; // the people of the arrival, from the player's own files, and how many of them
let fleet = null; // the craft: models drawn by Rémy, and which competitor flies which
const models = loadModels(async f => { const r = await fetch('modeles/' + f); if (!r.ok) throw new Error('Modèle absent : ' + f); return r.text(); }); models.catch(fail);
function dress(r) { r.fleet = fleet; r.troupe = troupe; r.sim._web_hud_mode(+$('repere').value); const p = r.sim._web_pods() >> 2; r.pods = r.sim.HEAPF32.slice(p, p + 96); fit(r.sim, r.fleet, r.pods); r.guides = guides(r); r.decor = new Decor(r.sim).sort(r.outline, r.count, (o, d, range) => { const p = r.sim._web_ray(o[0], o[1], o[2], d[0], d[1], d[2], range) >> 2, H = r.sim.HEAPF32; return H[p] < 0 ? null : { p: [H[p + 1], H[p + 2], H[p + 3]] }; }); r.board = new Board(r.decor); r.decor.update(0, 0, 0); r.decor.at = -1; if (scene) scene.troupe = troupe; scene?.setTrack(r.decor, r.pods, r.fleet); enliven(r); if (r.view) { r.view = null; look(r); } }
// The effects of a race and what surrounds its track. They read the engine and never answer it.
$('rivals').value = localStorage.getItem('rivaux') ?? '1'; $('rivals').onchange = e => { localStorage.setItem('rivaux', e.target.value); e.target.blur(); };
// How fast they go, in per cent of the game's own: alone it changes at once, in the middle of a race; in a room it is the one who launches who decides, for the next race.
let allure = [100, 100, 100]; try { const kept = JSON.parse(localStorage.getItem('allure')); if (Array.isArray(kept) && kept.length === 3 && kept.every(Number.isFinite)) allure = kept; } catch {}
for (const i of document.querySelectorAll('[data-allure]')) { const k = +i.dataset.allure, put = () => { i.value = allure[k]; i.nextElementSibling.textContent = allure[k] + ' %'; i.closest('label').className = allure[k] === 100 ? '' : 'moved'; }; i.oninput = () => { allure[k] = +i.value; put(); localStorage.setItem('allure', JSON.stringify(allure)); if (race && !race.net) race.sim._web_set_pace(k, allure[k] / 100); }; i.ondblclick = () => { i.value = 100; i.oninput(); i.onchange(); }; i.onchange = () => { if (party) { announce(); showRoom(); } i.blur(); }; put(); }
let numbers = localStorage.getItem('numeros') !== '0'; // the places written over the rivals
let density = DENSITY[localStorage.getItem('effets')] ?? DENSITY.normal, horizon = localStorage.getItem('horizon') !== '0';
function enliven(r) {
  const sim = r.sim, ray = (o, d, range) => { const p = sim._web_ray(o[0], o[1], o[2], d[0], d[1], d[2], range) >> 2, H = sim.HEAPF32; return H[p] < 0 ? null : { t: H[p], p: [H[p + 1], H[p + 2], H[p + 3]], n: [H[p + 4], H[p + 5], H[p + 6]] }; };
  dials(); r.effects = new Effects(r.fleet, r.pods, ray, { density, colors: PALETTE, sol: r.decor.sol ??= new Sol(r.decor) }); { const now = hits(sim, 1e9, 1e9); r.effects.serial = now.last; r.effects.blown = now.blown; } calibrate(sim); /* the dials of the bench. In a room the engine keeps the flight of the pieces the same for all */ r.around ??= landscape({ outline: r.outline, count: r.count, planet: sim._web_planet(), air: r.decor.air }); r.seen = sim._web_frame(); scene?.setAround(r.around, () => across(r.decor, r.outline)); people(r);
}
const people = r => { const ray = r.effects.ray; r.arrivee = troupe && r.board?.corners ? new Arrivee({ ray, outline: r.outline, count: r.count, gate: r.board.corners, troupe, track: r.track, level: LEVELS[busyness], decor: r.decor }) : null; };
function look(r) { // the camera and the pods after a step, from the engine or from above
  const v = r.sim._web_view() >> 2; r.before = r.view; r.view = new Float32Array(r.fleet ? 160 + ROW * 12 : 160); r.view.set(r.sim.HEAPF32.subarray(v, v + 160)); if (r.fleet) r.view.set(poses(r.sim, r.fleet, r.pods, spread), 160);
  if (high && !cockpit) r.view = beam?.shown ? (r.camera ??= new HighCamera(r.sim, r.outline)).view(r.view) /* the tall glass of the Vectrex keeps the raised view */ : (r.distant ??= new FarCamera(r.sim)).view(r.view, Math.max(0, (r.sim._web_frame() - (r.seen ?? 0)) * STEP)); else if (!cockpit && r.fleet && BEHIND.includes(r.sim._web_camera())) { const last = r.before?.length === r.view.length ? r.before : r.view; r.view = (r.stand ??= new BackCamera(r.sim)).view(r.view, r.fleet.models[r.fleet.skins[Math.max(0, r.pods[0])] ?? 0], last.subarray(160, 160 + ROW), Math.max(0, (r.sim._web_frame() - (r.seen ?? 0)) * STEP), !!r.state?.[S.dead]); } else r.stand = null;
  if (r.effects) { const now = r.sim._web_frame(), count = r.state?.[S.racers] || 1, dt = (now - r.seen) * STEP, fell = wrecks(r.sim); r.effects.crew.write(r.view, count); r.view = (r.farewell ??= new WreckCamera(r.sim)).view(r.view, r.before, !!r.state?.[S.dead] && !r.state[S.finished] && r.sim.HEAPF32[(r.sim._web_fx(r.sim._web_slot()) >> 2) + 7] !== 2 /* a cockpit alone, taken back to the track: nothing to look at from afar */, fell.filter(w => w.craft === 0 && !w.spent && w.age < 12).map(w => w.x), r.effects.crafts[0].v || [0, 0, 0], Math.max(0, dt)); if (around && !r.farewell.on) r.view = (r.orbit ??= Object.assign(new OrbitCamera(r.sim), { lens: +localStorage.getItem('champ') || null })).view(r.view, r.before, Math.max(0, dt), null, (pilotFrame(r.view, r.effects.model(r.who || 0), r.who || 0)?.head || r.effects.cabin(r.view, r.who || 0)), r.who || 0); else r.orbit = null; if (r.orbit) r.orbit.close = Math.max(.35, (pilotFrame(r.view, r.effects.model(r.who || 0), r.who || 0)?.radius || .2) * 1.65); const sled = !around && !r.farewell.on && r.effects.fallen.of(0); if (sled) r.view = (r.sled ??= new OrbitCamera(r.sim, SLED)).view(r.view, r.before, Math.max(0, dt), sled.x); else r.sled = null; if (dt > 0) { r.seen = now; r.effects.step(dt, r.view, r.sim.HEAPF32.subarray(r.sim._web_fx(r.sim._web_slot()) >> 2, (r.sim._web_fx(r.sim._web_slot()) >> 2) + FX * 12), count, fell, hits(r.sim, r.effects.serial, r.effects.blown)); if (r.arrivee) r.effects.trample(r.arrivee.step(dt, r.view, count, i => r.effects.model(i), i => r.effects.crafts[i].gone, Math.max(1, (r.state?.[S.lap] ?? 0) + 1)), troupe); } else r.effects.again(r.view, count); if (cockpit && !r.farewell.on && !sled) r.view = (r.cockpit ??= new CockpitCamera()).view(r.view, r.effects.model(0)); r.effects.plain = light(); r.fx = r.effects.draw(r.view); r.fx.around = horizon; r.fx.crowd = r.arrivee?.draw(r.view) || []; if (r.board && r.state) r.fx.lines.push(...r.board.lines([r.view[9], r.view[10], r.view[11]], { time: r.state[S.time], lap: Math.min(r.state[S.laps], Math.max(1, r.state[S.lap] + 1)), laps: r.state[S.laps], place: r.state[S.rank], racers: r.state[S.racers] })); r.fxLaser = null; if (heliosLaser.apart) { r.fxLaser = { ...r.fx, ...r.effects.sketch(r.view) }; r.fxLaser.lines.push(...r.fx.lines.filter(l => l.sign)); } const me = r.sim._web_slot(); r.hunters = new Set(r.effects.crafts.flatMap((c, k) => c.state?.[29] ? [k === 0 ? me : k <= me ? k - 1 : k] : [])); } r.before ??= r.view;
}
const shown = (i, n) => i >= n - (style === 'polygones' ? 2 : 1); // of several steps between two pictures only the last is seen; the polygons slide between the last two
function step(r, n, show = true) {
  const p = r.sim._web_step(n);
  if (!p) throw new Error('Le pod a disparu de la simulation.');
  r.state = r.sim.HEAPF32.slice(p >> 2, (p >> 2) + 24 + 12 * 8);
  if (show) { look(r); hear(r); }
  return r.state;
}
const hear = r => { if (r === race && r.view) { son.pace = r.net ? 1 : pace; son.frame(r.sim, r.view, r.pods?.[0] ?? -1); } };
async function start() {
  if (busy) return; heliosLaser.lock(true); son.silence(); son.open();
  setBusy(true); race = null; paused = false; message('Chargement du circuit…');
  await new Promise(requestAnimationFrame);
  try {
    // Let the autopilot drive a player race. The engine's demonstration mode
    // uses spectator viewports rather than the player's chase camera.
    const automatic = +$('driver').value === 1;
    const t0 = performance.now(), r = await newRace(+$('track').value, +$('racers').value, +$('laps').value, 0);
    if (automatic) r.sim._web_input_bits(pack({ auto: true }));
    son.equip(r.sim); while (step(r, 1)[S.phase] === INTRO); // the fly-by is simulated but not shown
    dress(r); await Promise.all([vector.prepare(r), heliosLaser.apart && laserView().prepare(r)]);
    r.last = performance.now(); race = r;
    setAuto(automatic, false);
    status(`Course chargée en ${((r.last - t0) / 1000).toFixed(2)} s.`, 'ok'); message('');
    document.activeElement.blur(); $('view').scrollIntoView({ block: 'nearest' });
  } catch (e) { heliosLaser.lock(false); fail(e); }
  setBusy(false);
}
function prepare(sim, track) { // everything the page needs around a simulation that is ready to run
  const n = sim._web_outline_count(), p = sim._web_outline() >> 2, r = { sim, track, scenery: new Track(sim), outline: sim.HEAPF32.slice(p, p + n * 12), count: n, state: null, trail: [], acc: 0, cost: 0 };
  dress(r); vector.prepare(r); if (heliosLaser.apart) laserView().prepare(r); r.last = performance.now(); return r;
}
function take(r, p, show = true) { // copies the state out of the simulation after a step
  r.state = r.sim.HEAPF32.slice(p >> 2, (p >> 2) + 24 + 12 * 8);
  if (show) { look(r); hear(r); } return r.state;
}

// ---------- rooms ----------
const TOKEN = 'salle:';
async function enterRoom(hello) {
  if (party || busy) return; son.open();
  const wasm = new Uint8Array(await (await fetch('sim.wasm')).arrayBuffer()); race = null; paused = false; message('Connexion à la salle…'); const print = fingerprint(files, wasm); let dial = null;
  if (!roomsAvailable) { if (hello.t === 'create') { const mine = host = new Host(files, print); try { await mine.open(); } catch (e) { mine.close(); if (host === mine) host = null; message('Prêt à lancer'); status(e.message, 'bad'); return; } dial = () => mine.mine(); } else dial = h => reach_(h.code); }
  party = new Party(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`, { createSim, files, print, dial, on: roomEvent, delay: +new URLSearchParams(location.search).get('retard') || 0 });
  party.open({ ...hello, pilot: +$('hull').value || 0, rendu: profile() }); showRoom(); showFiles();
}
const here = () => (party?.people || []).filter(p => p.here).length;
const lobby = () => message(party.state === 'chargement' ? 'Chargement du circuit…' : party.state === 'course' ? 'Course en cours\ntu seras dans la suivante' : here() > 1 ? `${here()} joueurs dans la salle` : 'En attente des autres joueurs');
function roomEvent(type, m) {
  if (!party) return;
  if (type === 'room') { party.missed = 0; race = null; sessionStorage.setItem(TOKEN + m.code, m.token); history.replaceState(null, '', `#${m.code}`); $('code').value = m.code; if (m.slot >= 0) message('Chargement du circuit…'); else lobby(); }
  else if (type === 'people') { if (!race) lobby(); if (party.leads && !party.told) { party.told = true; announce(); } if (!party.leads) party.told = false; }
  else if (type === 'sim') { son.equip(m); race = prepare(m, party.room.track); race.net = party; }
  else if (type === 'go') { if (race) { document.activeElement.blur(); $('view').scrollIntoView({ block: 'nearest' }); message(''); } else lobby(); }
  else if (type === 'finish') { if (!race) lobby(); }
  else if (type === 'refus') { race = null; status(m.message, 'bad'); lobby(); }
  else if (type === 'error') { status(m.message, 'bad'); leaveRoom(true); return; }
  else if (type === 'closed') { if (far && party.room && !host && (party.missed = (party.missed || 0) + 1) > 5) { status('La salle est fermée : le joueur qui la tenait est parti.', 'bad'); leaveRoom(true); return; } if (party.room && party.state === 'coupé' && !party.gone) { if (!race) message('Connexion perdue, nouvel essai…'); setTimeout(() => party?.room && party.state === 'coupé' && party.open({ t: 'join', code: party.room.code, token: party.room.token, pilot: +$('hull').value || 0, rendu: profile() }), 1000); } else if (!party.room) { status(party.why || 'Le serveur de salles ne répond pas.', 'bad'); leaveRoom(true); return; } }
  showRoom();
}
function leaveRoom(keep) { if (party) { party.gone = true; party.close(); } host?.close(); host = null; party = null; race = null; if (!keep) { history.replaceState(null, '', location.pathname + location.search); status(''); } message('Prêt à lancer'); showRoom(); showFiles(); }
const HOME = 'https://theus-ername.github.io/racer-laser-page/', local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname), roomLink = () => far ? `${local ? HOME : location.origin + location.pathname}#${party.room.code}` : `${/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && addresses[0] || location.origin}${location.pathname}#${party.room.code}`; // « localhost » means nothing to another computer
function showRoom() {
  const m = party?.room; $('room').hidden = !m; $('outside').hidden = !!m; if (!m) return;
  $('room').closest('details').open = true; $('roomcode').textContent = m.code; $('roomlink').textContent = roomLink(); const { state, people = [], leads } = party, idle = state === 'attente' || state === 'finie', first = `Le joueur ${party.lead + 1}`, racing = people.filter(p => p.slot >= 0);
  $('people').replaceChildren(...people.map(p => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'), away = !p.here; a.textContent = `Joueur ${p.seat + 1}${p.seat === m.seat ? ' (toi)' : ''} · ${names[p.pilot] || 'pod ' + (p.pilot + 1)}${PROFILES[p.rendu] ? ' · ' + PROFILES[p.rendu].name : ''}`; b.textContent = away ? 'parti' : idle ? (p.seat === party.lead ? 'lance' : '') : p.slot < 0 ? 'attend' : state === 'chargement' ? (p.ready ? 'prêt' : 'charge') : 'en course'; li.className = away ? 'away' : p.seat === m.seat ? 'ok' : ''; li.append(a, b); return li; }));
  $('roomstate').textContent = state === 'coupé' ? 'Connexion perdue.' : state === 'chargement' ? `Chargement : ${racing.filter(p => p.ready).length} prêts sur ${racing.length}.` : state === 'course' ? (m.slot >= 0 ? `Tu es le joueur ${m.seat + 1}.` : 'Une course est en cours. Tu seras dans la suivante.') : here() < 2 ? `Envoie le lien aux autres joueurs. ${MOST} au plus.` : leads ? (state === 'finie' ? 'Course terminée. Tu peux changer le circuit, puis relancer.' : 'Lance quand tout le monde est là.') : `${state === 'finie' ? 'Course terminée. ' : ''}${first} lance la course.`;
  $('launch').hidden = !leads || state === 'coupé'; $('launch').disabled = here() < 2; const other = m.pilots && +$('track').value !== m.track; $('launch').textContent = state === 'attente' ? 'Lancer la course' : other ? `Passer au circuit ${+$('track').value + 1}` : state === 'finie' ? 'Lancer la suivante' : 'Relancer la course'; // the leader may start again, or change track, at any moment
  const next = party.plan; $('plan').textContent = next ? `${idle ? 'Prochaine course' : 'Course suivante'} : circuit ${next.track + 1}, ${next.laps} tour${next.laps > 1 ? 's' : ''}, ${Math.max(next.racers, here())} concurrents.` : ''; $('mypod').value = $('hull').value;
}
$('create').onclick = () => enterRoom({ t: 'create' });
const plan = () => ({ track: +$('track').value, racers: Math.max(2, +$('racers').value), laps: +$('laps').value, rivals: +$('rivals').value, allure });
const announce = () => { if (party?.leads) party.say({ t: 'plan', ...plan() }); }; // what the leader has in mind, for the others to see
$('launch').onclick = () => { $('launch').blur(); party?.say({ t: 'launch', ...plan() }); };
for (const id of ['track', 'racers', 'laps', 'rivals']) $(id).addEventListener('change', () => { announce(); if (party) showRoom(); });
// A single selector owns the local rendering and its destination previews.
function applyProfile(restoreStyle = true) {
  const p = profile(), audio = p === 'sosci' || p === 'oscillo';
  $('monrendu').textContent = PROFILES[p].name;
  $('style').disabled = p === 'helios';
  $('style').closest('label').hidden = p === 'helios';
  if (restoreStyle) setStyle('vecteur');
  $('helios-options').hidden = !['helios', 'duo'].includes(p);
  $('scope-options').hidden = !audio;
  $('vectrex-options').hidden = p !== 'vectrex';
  if (audio) {
    $('scope-options').open = true;
    $('scopemode').value = p === 'oscillo' ? 'mono' : '';
    tune();
  } else if (scope?.ctx) {
    void scope.stop();
    $('scopesend').textContent = 'Envoyer le signal audio';
    $('scopestate').textContent = 'Envoi arrêté.';
    $('scopestats').textContent = '';
  }
  if ($('scope').checked !== audio) {
    $('scope').checked = audio;
    $('scope').dispatchEvent(new Event('change'));
  }
  const tube = p === 'vectrex';
  if (tube) $('vectrex-options').open = true;
  if ($('beam').checked !== tube) {
    $('beam').checked = tube;
    $('beam').dispatchEvent(new Event('change'));
  }
  if (race) race.display = null;
}
$('profil').addEventListener('change', e => {
  applyProfile();
  party?.say({ t: 'rendu', rendu: profile() });
  e.target.blur();
});
$('mypod').onchange = e => { $('hull').value = e.target.value; $('hull').onchange(e); };
$('hull').onchange = e => { localStorage.setItem('pod', e.target.value); party?.say({ t: 'pod', pilot: +e.target.value || 0 }); $('mypod').value = e.target.value; e.target.blur(); }; // for the next race
$('join').onclick = () => { const code = $('code').value.trim().toUpperCase(); if (code) enterRoom({ t: 'join', code, token: sessionStorage.getItem(TOKEN + code) || undefined }); };
$('code').onkeydown = e => { if (e.key === 'Enter') $('join').click(); };
$('leave').onclick = () => leaveRoom();
$('copy').onclick = async () => { const link = roomLink(); let done = false; try { await navigator.clipboard.writeText(link); done = true; } catch { /* a page without https has no clipboard: the old way still works */ const t = document.createElement('textarea'); t.value = link; document.body.append(t); t.select(); done = document.execCommand('copy'); t.remove(); } status(done ? 'Lien copié.' : link, 'ok'); };
if (location.hash.length > 1) $('code').value = decodeURIComponent(location.hash.slice(1)).toUpperCase().slice(0, 5);
// The rooms open on this server: whoever has no code yet waits here, and joins with one click as soon as one appears.
function showRooms(list) {
  $('waiting').hidden = false; $('waiting').textContent = list.length ? 'Salles ouvertes' : 'Aucune salle ouverte. Elle apparaîtra ici.';
  $('rooms').replaceChildren(...list.map(r => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('button'), full = r.joueurs >= MOST; a.textContent = `${r.code} · ${r.joueurs} joueur${r.joueurs > 1 ? 's' : ''}${r.etat === 'course' || r.etat === 'chargement' ? ' · en course' : ''}`; b.textContent = full ? 'Complète' : 'Rejoindre'; b.disabled = full || $('join').disabled; b.setAttribute('aria-label', `Rejoindre la salle ${r.code}`); b.onclick = () => { $('code').value = r.code; $('join').click(); }; li.append(a, b); return li; }));
}
setInterval(async () => { if (!roomsAvailable || party || document.hidden) return; const m = await fetch('salles').then(r => r.json()).catch(() => null); if (m && !party) showRooms(m.salles || []); }, 2500);
fetch('salles').then(r => r.ok ? r.json() : null).catch(() => null).then(m => { roomsAvailable = !!m; if (m) showRooms(m.salles || []); addresses = m?.adresses || []; far = !m && possible(); if (!m) $('roomhelp').textContent = far ? 'De 2 à 12 joueurs, chacun sur son ordinateur, où qu’il soit. Crée une salle et envoie le lien. Elle tient dans ta page : garde-la ouverte jusqu’à la fin. Chacun a besoin de sa propre copie du jeu, la même version.' : 'Indisponible dans ce navigateur.'; showFiles(); });
addEventListener('beforeunload', e => { if (host && here() > 1) e.preventDefault(); }); // others race in the room this page holds

function netFrames(now) { // plays the frames the server confirmed, two frames behind the newest to absorb jitter
  const n = race.net, r = race; r.acc = Math.min(r.acc + (now - r.last) / 1000, .1); r.last = now;
  if (party.state === 'finie' && !n.waiting && r.state) { const b = bits(); for (let i = 0; r.acc >= STEP; i++) { r.acc -= STEP; const p = n.coast(i ? 0 : b); if (!p) break; take(r, p, shown(0, r.acc < STEP ? 1 : r.acc < 2 * STEP ? 2 : 9)); } return; } // the result is in: the race goes on here
  n.input(bits());
  let want = Math.floor(r.acc / STEP); const waiting = n.waiting;
  if (waiting > 120) want = Math.min(waiting - 2, 600);                    // coming back: replay quickly
  else if (waiting > 6) want = Math.max(want, 1 + (waiting >> 3));         // running late: catch up gently
  want = Math.min(want, party.state === 'finie' ? waiting : Math.max(0, waiting - (r.state ? 1 : 2)));
  r.acc = want ? Math.max(0, r.acc - want * STEP) % STEP : Math.min(r.acc, STEP);
  for (let i = 0; i < want; i++) { const t = performance.now(), p = n.step(); if (!p) break; take(r, p, shown(i, want)); r.cost += (performance.now() - t - r.cost) * .05; }
  if (want && r.state) { r.trail.push([r.state[S.pods], r.state[S.pods + 1]]); if (r.trail.length > 240) r.trail.shift(); }
}

// ---------- solo ----------
async function check() {
  if (busy) return;
  setBusy(true); race = null; message('Auto-contrôle en cours…');
  await new Promise(y => requestAnimationFrame(() => setTimeout(y)));
  try {
    const refs = await (await fetch('references.json')).json(), track = +$('track').value, ref = refs[track];
    const r = await newRace(track, 2, 1, 1, 0, 1, [100, 100, 100]), t0 = performance.now(); r.sim._web_set_spin(0); /* the reference is the game's own rule */
    let s, guard = 0;
    do s = step(r, 600); while (!s[S.finished] && ++guard < 60); r.sim._web_set_spin(1);
    const hash = (r.sim._web_hash() >>> 0).toString(16).padStart(8, '0'), same = hash === ref.empreinte;
    dress(r); await vector.prepare(r);
    r.last = performance.now(); race = r;
    window.lastCheck = { track, time: s[S.time], hash, expected: ref.empreinte, same, ms: Math.round(r.last - t0) };
    status(`${same ? 'Identique à Node' : 'Différent de Node'} : tour IA en ${s[S.time].toFixed(3)} s, empreinte ${hash}${same ? '' : `, attendue ${ref.empreinte}`}.`, same ? 'ok' : 'bad');
  } catch (e) { fail(e); }
  setBusy(false);
}
async function fillPods() { // the 23 competitors, by name and numbers in the player's own file
  try { hud.signs = scopeHud.signs = signs(files['/data/lev01/out_spriteblock.bin']); } catch (e) { console.warn('décompte', e.message); }
  const m = await models, people = roster(files['/SWEP1RCR.EXE']) || Array.from({ length: 23 }, (_, pilot) => ({ pilot, name: '', speed: 520, turn: 95, accel: 2.5, mass: 57 })), was = $('hull').value; fleet = { models: m, skins: share(people, m) }; try { const sim = await createSim({ print() {}, printErr() {} }); sim.FS.mkdirTree('/data/lev01'); for (const [path, bytes] of Object.entries(files)) sim.FS.writeFile(path, bytes); if (!sim._web_load()) { fleet = manned(fleet, readDrivers(sim)); try { troupe = readCast(sim); if (troupe.missing.length) console.warn('arrivée : absents', troupe.missing.join(', ')); } catch (e) { troupe = null; console.warn('arrivée', e?.message); } } } catch (e) { console.warn('pilotes', e?.message); } // the drivers of the game, from the player's own files
  $('hull').replaceChildren(...people.map(p => { const own = m.some(q => q.pilote === p.pilot); return new Option(`${own ? '◆ ' : ''}${p.name || p.pilot + 1} · vitesse ${p.speed.toFixed(0)}, virage ${p.turn.toFixed(0)}`, p.pilot); })); $('hull').value = localStorage.getItem('pod') ?? (was || '0'); $('mypod').replaceChildren(...[...$('hull').options].map(o => o.cloneNode(true))); $('mypod').value = $('hull').value; names = people.map(p => p.name);
}
function fail(e) { console.error(e); race = null; status(e.message || String(e), 'bad'); message('La simulation est arrêtée'); }
function setBusy(b) { busy = b; showFiles(); }
function status(t, c = '') { $('status').textContent = t; $('status').className = c; }
let said = null;
function message(t) { // the same wire letters before and after the race
  if (said === t) return; said = t; const box = $('message'); box.setAttribute('aria-label', t); if (!t) { box.replaceChildren(); return; } const lines = t.split('\n'), H = 40 * lines.length + 20, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.setAttribute('viewBox', `-400 -30 800 ${H}`); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', write(t, 3, 4, 'centre', 40)); svg.append(p); box.replaceChildren(svg);
}
$('start').onclick = start; $('check').onclick = check;

// ---------- controls ----------
let binding = null; // the action waiting for a key
function pause(on = !paused) { if (!race?.state) return; if (race.net) { race.panel = !race.panel; return; } paused = on; race.last = performance.now(); if (paused) document.exitPointerLock?.(); }
// Pause must remain responsive when the simulation itself is paused.
let padPauseHeld = false;
function pollPadPause() {
  const pad = [...(navigator.getGamepads?.() || [])].find(p => p?.connected && p.mapping === 'standard');
  const held = !!pad && xboxInput(pad).pause;
  if (held && !padPauseHeld && race?.state && !binding && !$('bye').open) pause();
  padPauseHeld = held;
  requestAnimationFrame(pollPadPause);
}
requestAnimationFrame(pollPadPause);
addEventListener('keydown', e => {
  if ($('bye').open) return;
  if (binding) { e.preventDefault(); if (e.code !== 'Escape' || binding === 'PAUSE') controls.bind(binding, e.code); binding = null; showKeys(); return; }
  if (!race || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'checkbox' || e.metaKey) return;
  if (e.code === 'F2') { e.preventDefault(); setStyle(); return; } if (e.code === 'F3') { e.preventDefault(); setHigh(!high); return; } if (e.code === 'F6') { e.preventDefault(); setNumbers(!numbers); return; } if (e.code === 'F7') { e.preventDefault(); setSound(son.muted); return; } if (e.code === 'F4') { e.preventDefault(); const q = $('repere'); const order = ['2', '3', '0', '1', '4']; q.value = order[(order.indexOf(q.value) + 1) % 5]; q.onchange({ target: q }); return; }
  if (paused && e.code !== 'Escape' && controls.actionOf(e.code) !== 'PAUSE') return;
  if (around && race.orbit && (/^[ae]$/i.test(e.key || '') || /^Key[AEIOP]$/.test(e.code))) { e.preventDefault(); controls.up(e.code); const key = /^[ae]$/i.test(e.key || '') ? e.key.toUpperCase() : e.code.slice(3); lens(key === 'I' ? null : ['A', 'O'].includes(key) ? .045 : -.045); return; }
  if (around && e.code === 'KeyN') { e.preventDefault(); if (!e.repeat) { another(); race.named = true; } return; }
  const direct = /^Digit([1-7])$/.exec(e.code); if (direct && !controls.actionOf(e.code)) { e.preventDefault(); setCamera([...VIEWS, 'haut', 'libre', 'cockpit'][direct[1] - 1]); return; }
  if (!controls.actionOf(e.code)) return; e.preventDefault(); if (e.repeat) return;
  if (controls.down(e.code) === 'PAUSE') pause();
});
addEventListener('keyup', e => controls.up(e.code)); addEventListener('blur', () => controls.clear());
$('view').addEventListener('pointerdown', e => { if (around || !controls.useMouse || !race?.state || paused) return; if (document.pointerLockElement !== $('view')) { $('view').requestPointerLock?.(); return; } controls.mouse.buttons.add([1, 3, 2, 4, 5][e.button]); }); // the game counts left, right, middle
addEventListener('pointerup', e => controls.mouse.buttons.delete([1, 3, 2, 4, 5][e.button])); $('view').addEventListener('contextmenu', e => controls.useMouse && e.preventDefault());
addEventListener('mousemove', e => { if (around && race?.orbit && e.buttons && e.target === $('view')) { race.orbit.yaw -= e.movementX * .006; race.orbit.pitch = Math.max(TILT[0], Math.min(TILT[1], race.orbit.pitch + e.movementY * .005)); } else if (document.pointerLockElement === $('view')) controls.moved(e); }); $('view').addEventListener('wheel', e => { if (around && race?.orbit) { e.preventDefault(); const d = e.deltaY || e.deltaX; if (e.shiftKey || e.ctrlKey) lens(Math.sign(d) * .05); else race.orbit.steer(0, 0, -Math.sign(d), .12); } }, { passive: false }); $('view').addEventListener('wheel', e => { if (controls.useMouse && race) { e.preventDefault(); controls.mouse.lever = Math.max(0, Math.min(1, controls.mouse.lever - Math.sign(e.deltaY) * .1)); } }, { passive: false });
function showKeys() { $('keys').replaceChildren(...Object.entries(ACTIONS).map(([a, name]) => { const li = document.createElement('li'), t = document.createElement('span'), b = document.createElement('button'); t.textContent = name; b.textContent = binding === a ? 'Appuie sur une touche' : controls.keys[a].map(c => controls.label(c)).join('  '); b.className = binding === a ? 'wait' : ''; b.setAttribute('aria-label', `Changer la touche : ${name}`); b.onclick = () => { binding = binding === a ? null : a; showKeys(); b.blur(); }; li.append(t, b); return li; })); $('keysfrom').textContent = controls.own ? 'Tes touches, modifiées ici.' : controls.map ? 'Lues dans les réglages de ton jeu.' : "Touches d'origine."; }
controls.changed = showKeys; $('keysreset').onclick = () => { binding = null; controls.reset(); }; $('mouse').onchange = e => { controls.useMouse = e.target.checked; e.target.blur(); }; $('pad').textContent = PAD;
// The game's four views, in the order of its own key: behind and close, between the engines, at ground level, behind and far. The one asked for is reached by pressing that key for the player, so a race stays the same for everyone.
const VIEWS = [1, 4, 5, 2]; /* those that show one's own craft from behind: BEHIND, above */ let camera = VIEWS.includes(+localStorage.getItem('camera')) ? +localStorage.getItem('camera') : 1, settle = 0;
let around = false, auto = false, autoBefore = false, cockpit = false; // auto: the autopilot flies, whatever the view; around (key 6): one looks from wherever one likes
function another() { // key N, in that view: the next craft of the race, then one's own again
  const count = Math.min(12, race.state?.[S.racers] || 1); race.who = ((race.who || 0) + 1) % count; race.told_ = performance.now(); race.read = -1; }
function setAuto(on, free = on) { auto = on; around = on && free; if (around) cockpit = false; $('autopilote').checked = on; if (race) { race.who = 0; race.named = false; race.told_ = on ? performance.now() : 0; race.read = -1; } $('camera').value = cockpit ? 'cockpit' : around ? 'libre' : high ? 'haut' : String(camera); if (!around) document.exitPointerLock?.(); }
// The angle of the free view: wider, tighter, or as the game has it. Kept from one race to the next.
function fieldLabel(angle) { return Math.round(fieldPercent(angle)) + ' % · ' + Math.round(angle) + '°'; }
function lens(step) { const v = race.orbit.zoom(step); if (step === null) localStorage.removeItem('champ'); else localStorage.setItem('champ', v); $('champ').value = fieldPercent(v); $('champ').nextElementSibling.textContent = fieldLabel(v); race.lens_ = performance.now(); race.lensed = fieldLabel(v); }
function setCamera(v) { if (v === 'cockpit') { if (around) setAuto(true, false); cockpit = true; setHigh(false); return; } cockpit = false; if (v === 'libre') { if (around) setAuto(false); else { autoBefore = auto; setAuto(true); } return; } if (around) setAuto(true, false); /* another view, the autopilot flies on */ if (v !== 'haut') { camera = +v; localStorage.setItem('camera', camera); } setHigh(v === 'haut'); }
function views(c) { const now = race.sim._web_camera(), t = performance.now(), lag = race.net ? 150 + 2 * race.net.rtt : 40, wanted = high && !cockpit && !beam?.shown ? 2 : camera; /* view 5 stands further back on the line of view 4 */ if (c.camera) { cockpit = false; camera = VIEWS[(VIEWS.indexOf(camera) + 1) % 4]; localStorage.setItem('camera', camera); setHigh(false); settle = t + lag + 100; } else if (now !== wanted && VIEWS.includes(now) && t > settle) { c.camera = true; settle = t + lag; } return c; }
const padBoost = new BoostHold();
const bits = () => { const c = controls.read();
  if (c.padCamera) {
    const order = [...VIEWS, 'haut', 'libre', 'cockpit'];
    const current = cockpit ? 'cockpit' : around ? 'libre' : high ? 'haut' : camera;
    setCamera(order[(order.indexOf(current) + 1) % order.length]);
    if (current === 'libre' && !autoBefore) setAuto(false); // the free view lent the craft to the autopilot: it gives it back
    c.camera = false;
  }
  if (!auto && padBoost.cut(c, !!race?.state?.[S.boosting])) { c.thrust = false; c.lever = 0; }
 if (!auto) return pack(views(c)); /* after the line too: the autopilot has the craft only as long as nobody touches anything (rivals.c) */ if (!around) return pack({ auto: true, camera: views({ camera: c.camera }).camera, respawn: c.respawn }); /* the views of the game, while the autopilot flies */ if (race.orbit) { const now = performance.now(), dt = Math.min(.1, (now - (race.turned_ ?? now)) / 1000); race.turned_ = now; race.orbit.steer(c.steer * 1.9, c.pitch * 1.2, (c.thrust - c.brake) * 1.6 + (c.boost ? 1.6 : 0) - (c.slide ? 1.6 : 0), dt); } if (c.camera) { setAuto(true, false); return pack({ auto: true, camera: views({}).camera }); } return pack({ auto: true, respawn: c.respawn }); },
   sendInput = sim => sim._web_input_bits(bits());

// ---------- drawing ----------
const canvas = $('view'), g = canvas.getContext('2d');
function strips(r, px, py, max) { // polylines through one side of the outline, cut where the wall is missing or jumps
  const o = r.outline; let open = false, lx = 0, ly = 0;
  g.beginPath();
  for (let i = 0; i < r.count; i++) {
    const k = i * 12, dist = px === 0 ? 0 : o[k + px + 3], x = o[k + px], y = o[k + py], cut = o[k + 11] || dist < 0;
    if (cut && dist < 0) { open = false; continue; }
    if (!open || (px === 0 && o[k + 11]) || Math.hypot(x - lx, y - ly) > max) g.moveTo(x, y); else g.lineTo(x, y);
    open = true; lx = x; ly = y;
  }
}
function pod(x, y, fx, fy, size, color) {
  const l = Math.hypot(fx, fy) || 1; fx /= l; fy /= l;
  g.fillStyle = color; g.beginPath(); g.moveTo(x + fx * size, y + fy * size);
  g.lineTo(x - fx * size * .7 - fy * size * .55, y - fy * size * .7 + fx * size * .55); g.lineTo(x - fx * size * .7 + fy * size * .55, y - fy * size * .7 - fx * size * .55); g.fill();
}
// What the laser shows of the display: the boost, and the engines when they suffer.
const dials_ = now => { if (!heliosLaser.gauges || !race?.state || race.state[S.finished]) return []; const at = race.sim._web_fx(race.sim._web_slot()) >> 2; return gauges(reading(race.state, S, race.sim.HEAPF32.subarray(at, at + 39)), now); };
function draw(now) {
  const style = seen_();
  const w = canvas.clientWidth, h = canvas.clientHeight, d = devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  $('hud').hidden = !race?.state; $('hud').style.opacity = vector.light && style === 'vecteur' ? 0 : 1; /* there the display is drawn by the same light as the scene */ $('gl').hidden = style !== 'polygones' || !race?.state; $('vec').hidden = style !== 'vecteur' || !race?.state; $('resume').className = race?.state && (paused || race.panel) ? 'main on' : 'main'; const beaten_ = led() && style === 'vecteur' && race?.state && !race.net && !paused && !race.hold; if (race?.state && !beaten_) showHud(now, w, h); document.body.classList.toggle('racing', !!race?.state && !paused && !race.panel);
  if (!race || !race.state) { heliosLaser.update(null); return; }
  const s = race.state, me = S.pods, x = s[me], y = s[me + 1], fl = Math.hypot(s[me + 3], s[me + 4]) || 1, fx = s[me + 3] / fl, fy = s[me + 4] / fl;
  if (style !== 'plan' || scope?.shown) settle_();
  race.view.step = race.sim._web_frame();
  if (style === 'vecteur') { if (vector.of !== race) { vector.of = race; vector.race(race); } if (beaten_) vector.show(w, h); else vector.draw(race.view, s[S.racers], w, h, $('aids').checked, race.fx, scope?.shown && race.echoed !== race.sim._web_frame() ? echo(race) : null); }
  if (!heliosLaser.active) heliosLaser.update(null);
  else if (heliosLaser.apart) { const v = laserView(); if (v.of !== race) { v.of = race; v.race(race); } v.ask(race.view, s[S.racers], w, h, false, race.fxLaser || race.fx, null); v.present(); heliosLaser.update(v.last, dials_(now)); }
  else heliosLaser.update(vector.last, dials_(now));
  if (style === 'polygones') scene.render(race.before, race.view, paused || race.hold ? 1 : Math.min(1, Math.max(0, race.acc / STEP)), s[S.racers], w, h, race.fx);
  else if (style !== 'vecteur') {
  // heading-up view: the world basis (right, forward) maps to (screen x, -screen y)
  const z = Math.max(.35, 1.1 - s[S.speed] / 900) * Math.min(w, h) / 700;
  g.save(); g.translate(w / 2, h * .72); g.transform(fy * z, -fx * z, -fx * z, -fy * z, 0, 0); g.translate(-x, -y);
  g.lineJoin = 'round'; g.lineWidth = 1.2 / z; g.setLineDash([14, 14]); g.strokeStyle = '#4a5661'; strips(race, 0, 1, 1e9); g.stroke(); g.setLineDash([]);
  g.lineWidth = 2.4 / z; g.strokeStyle = '#dfe7ee'; strips(race, 3, 4, 260); g.stroke(); strips(race, 7, 8, 260); g.stroke();
  g.strokeStyle = 'rgba(255,180,84,.45)'; g.beginPath(); race.trail.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.stroke();
  for (let i = s[S.racers] - 1; i >= 0; i--) { const k = me + i * 8; if (s[k + 7]) pod(s[k], s[k + 1], s[k + 3], s[k + 4], 13, i ? '#6fb7ff' : '#ffb454'); }
  g.restore();
  }
  if (scope?.shown && style !== 'vecteur') { const e = echo(race); scope.draw(race.view, s[S.racers], e.lines, race.fx, e.sheets, race); }
  if (beam?.shown && beam.moving(!paused)) { race.scenery.update(); if (beam.of !== race) { beam.of = race; beam.race(race); } beam.draw(race.view, s[S.racers], undefined, race.fx); }
}
// The display for sosci: a copy of its own, laid out for a 4:3 picture.
function echo(r) {
  r.echoed = r.sim._web_frame(); // a fast screen refreshes twice for one step of the game: once is enough for sosci
  let lines = [], sheets = []; if ($('scopehud').checked && scopeHud.svg && r.say) { const v = r.view, focal = 400 / Math.tan(v[12] * Math.PI / 360), project = p => { const d = [0, 1, 2].map(k => p[k] - v[9 + k]), dot = o => d[0] * v[o] + d[1] * v[o + 1] + d[2] * v[o + 2], y = dot(3); if (y < 1) return null; const x = 400 + focal * dot(0) / y, z = 300 - focal * dot(6) / y; return x > 0 && x < 800 && z > 0 && z < 600 ? { x, y: z, d: Math.hypot(...d) } : null; };
    scopeHud.layout(800, 600); scopeHud.show(r.display, { ...r.say, message: r.say.message.split('\n').slice(0, 4).join('\n'), project }); /* a dozen lines of text would cost the race its own */ lines = scopeHud.lines(); sheets = scopeHud.sheets(); } return { to: scope, lines, sheets };
}
function setStyle(v) { const all = scene ? ['vecteur', 'polygones', 'plan'] : ['vecteur', 'plan']; style = v || all[(all.indexOf(style) + 1) % all.length]; localStorage.setItem('style', style); $('style').value = style; }
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
// The game's own display for this instant. After the line its finish screen plays, then leaves the picture to the race, which goes on.
const REST = 14; // seconds the result stays before the picture is left to the race; the ranking of a room counts them from its own arrival
function showHud(now, w, h) {
  const r = race, s = r.state, n = r.net, resized = hud.layout(w, h); if (!hud.units) return; if (s[S.finished]) r.over ??= now; const past = s[S.finished] ? (now - r.over) / 1000 : -1, after = Math.min(7, past), rest = past > REST, fresh = r.sim._web_frame() !== r.read || !r.display;
  if (fresh) { r.display = readDisplay(r.sim, after); r.read = r.sim._web_frame(); if (r.display) r.display.finish = after >= 0; if (rest && r.display) Object.assign(r.display, { pictures: new Map(), texts: [], dots: [] }); }
  if (fresh && r.display) for (const l of r.display.labels) { const v = r.view, d = [l.at[0] - v[9], l.at[1] - v[10], l.at[2] + 3 - v[11]], far = Math.hypot(...d), was = (r.sight ??= {})[l.slot] ?? 1, open = far > 1500 || far < 30 || r.sim._web_raycast(v[9], v[10], v[11], d[0] / far, d[1] / far, d[2] / far, far - 12) < 0; l.see = r.sight[l.slot] = Math.max(0, Math.min(1, was + (open ? .15 : -.25))); } // the number over a rival goes behind the wall with him
  const note = n?.state === 'coupé' ? 'Connexion perdue\nnouvel essai' : n?.results && now - (r.told ??= now) < REST * 1000 ? podium(n) : paused ? 'Pause' : around && now - (r.lens_ || 0) < 900 ? `Champ de vision ${r.lensed}` : auto && !around && now - (r.told_ || 0) < 1000 ? 'Pilote automatique' : around && now - (r.told_ || 0) < 1000 ? r.named ? names[r.pods[(r.who || 0) * 8]] || '' : 'Pilote automatique\nFlèches : tourner autour, passer dessous\nAccélérer, freiner : distance\nA / E : champ de vision (300 % max)\n1 à 5, 7 : autres caméras\nN : pilote suivant' : ''; if (!fresh && !resized && r.note === note && !high) return; r.note = note;
  const v = r.view, focal = (w / h > 4 / 3 ? h * 4 / 3 : w) / 2 / Math.tan(v[12] * Math.PI / 360), project = p => { const d = [0, 1, 2].map(k => p[k] - v[9 + k]), dot = o => d[0] * v[o] + d[1] * v[o + 1] + d[2] * v[o + 2], y = dot(3); if (y < 1) return null; const x = w / 2 + focal * dot(0) / y, z = h / 2 - focal * dot(6) / y; return x > 0 && x < w && z > 0 && z < h ? { x, y: z, d: Math.hypot(...d) } : null; };
  const say = { me: n?.room?.slot || 0, message: note, numbers, hunters: r.hunters, alarm: s[S.boosting] && !s[S.dead] && s[S.temp] <= 5 ? 2 : 0 }; /* 95 % of the gauge: the engines are about to catch fire. They go from 100, cold, to 0 */ hud.show(r.display, { ...say, project }); message(''); r.say = say; if (vector.light && seen_() === 'vecteur') light() ? vector.display(dials_(now), []) : vector.display(hud.lines(), hud.sheets());
}
function podium({ results, room, leads }) {
  const line = (o, i) => `${i + 1}. ${o.slot === room.slot ? 'Toi' : `Joueur ${o.seat + 1}`} : ${o.finished ? clock(o.time) : 'non arrivé'}`, mine = results.order.findIndex(o => o.slot === room.slot);
  return `${['Victoire', 'Deuxième', 'Troisième'][mine] || `${mine + 1}e`}\n${results.order.map(line).join('\n')}${leads ? '\nÉchap : relancer ou changer de circuit' : ''}`;
}
// While sosci listens, its sound card beats the time: one turn played, one step of the race, one picture asked for. The screen then only shows what is ready, at its own speed, and may be hidden.
let beaten = 0; const led = () => performance.now() - beaten < 150;
function pulse(n) { // n: steps of the race in one turn, one unless the sound card is slow
  beaten = performance.now(); if (!race?.state || race.net || paused || race.hold || seen_() !== 'vecteur') return; sendInput(race.sim); race.last = beaten; race.acc = 0;
  try { const t = performance.now(); let s; for (let i = 0; i < n; i++) s = step(race, 1, shown(i, n)); race.cost += ((performance.now() - t) / n - race.cost) * .05; race.trail.push([s[S.pods], s[S.pods + 1]]); if (race.trail.length > 240) race.trail.shift(); } catch (e) { fail(e); return; }
  const w = canvas.clientWidth, h = canvas.clientHeight; showHud(beaten, w, h); settle_(); if (vector.of !== race) { vector.of = race; vector.race(race); } vector.ask(race.view, race.state[S.racers], w, h, $('aids').checked, race.fx, echo(race));
}
function settle_() { if (race.decor.at === race.sim._web_frame()) return; race.decor.at = race.sim._web_frame(); race.decor.update(race.view[9], race.view[10], race.view[11]); for (const i of race.decor.fallen) { const p = race.decor.pieces[i], a = p.first, b = a + p.count; race.effects?.shatter(findEdges(race.decor.tris.subarray(a * 9, b * 9)).edges.sort((m, n) => n.long - m.long), race.effects.crafts[0].v || [0, 0, 0]); } }
function loop(now) {
  requestAnimationFrame(loop); lastDraw = performance.now();
  if (race?.net) { try { netFrames(now); } catch (e) { fail(e); } }
  else if (race && !paused && !race.hold && !(led() && seen_() === 'vecteur')) {
    race.acc = Math.min(race.acc + (now - race.last) / 1000 * pace, .1); race.last = now;
    const due = race.acc / STEP, n = Math.abs(due - 1) < .75 ? 1 : Math.max(0, Math.round(due)); // one step a refresh, whatever the clock's small tremors: 0 then 2 shows as a jump. A real gap is still made up
    if (n > 0) {
      race.acc -= n * STEP; sendInput(race.sim);
      try {
        const t = performance.now(); let s; for (let i = 0; i < n; i++) s = step(race, 1, shown(i, n)); race.cost += ((performance.now() - t) / n - race.cost) * .05;
        race.trail.push([s[S.pods], s[S.pods + 1]]); if (race.trail.length > 240) race.trail.shift();
      } catch (e) { fail(e); }
    }
  }
  if (!race) { if (son.sim) son.silence(); } else if (paused) son.wake(false);
  draw(now); beat(now);
}
let tally = null; // pictures a second and the work behind them, every second, under « Image »
function beat(now) { if (!race?.state || paused || seen_() !== 'vecteur') { tally = null; return; } tally ??= { at: now, n: 0, busy: 0 }; tally.n++; tally.busy += performance.now() - lastDraw; const s = (now - tally.at) / 1000; if (s < 1) return; $('rythme').textContent = `${(tally.n / s).toFixed(0)} images par seconde · traits calculés en ${vector.ms.toFixed(0)} ms${vector.crew.length > 1 ? `, sur ${vector.crew.length} cœurs` : ''} · page ${(tally.busy / tally.n).toFixed(0)} ms`; tally = null; }
let lastDraw = 0, pace = 1; // pace: slow motion, alone only
// Browsers slow down the timers and stop the animation frames of a tab in the background, but not a worker's clock: use one to keep following the race.
const ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 16)'], { type: 'text/javascript' })));
ticker.onmessage = () => { if (race?.net && performance.now() - lastDraw > 100) try { netFrames(performance.now()); } catch (e) { fail(e); } };
// ---------- sound ----------
// What really receives the drawing outside this screen, at this instant: a device that is only remembered does not count.
const outside = () => scope?.ctx?.state === 'running' ? { name: 'sosci', label: scope.device?.label, deviceId: scope.device?.deviceId } : beam?.sending && beam.ws?.readyState === 1 ? { name: 'Vectrex' } : null;
const son = new Son({ visual: () => outside(), on: () => showSound() }); let said_ = '';
const keepSound = () => localStorage.setItem('son', JSON.stringify({ volume: son.volume, rivals: son.rivals, muted: son.muted, chosen: son.chosen }));
try { const k = JSON.parse(localStorage.getItem('son')) || {}; if (Number.isFinite(k.volume)) son.volume = Math.min(1, Math.max(0, k.volume)); if (Number.isFinite(k.rivals)) son.rivals = Math.min(1.5, Math.max(0, k.rivals)); son.muted = !!k.muted; if (k.chosen?.id) son.chosen = k.chosen; } catch {}
function setSound(on) { son.muted = !on; son.level(); keepSound(); showSound(); }
function showSound() {
  const s = son.state, has = son.ready; $('sonon').checked = !son.muted; $('sonvol').value = Math.round(son.volume * 100); $('sonvol').nextElementSibling.textContent = `${$('sonvol').value} %`; $('sonvoix').value = Math.round(son.rivals * 100); $('sonvoix').nextElementSibling.textContent = `${$('sonvoix').value} %`;
  $('sonfiles').textContent = has ? `${son.files.size} sons de ta copie du jeu, sans musique.` : 'Pas encore de sons : choisis le dossier du jeu, en haut. Ils restent sur cet ordinateur.'; $('sonnames').hidden = !s.unnamed || !navigator.mediaDevices;
  const text = !has ? '' : son.muted ? 'Son coupé.' : !son.ctx ? 'Le son commence avec la course.' : s.text; $('sonstate').textContent = text; $('sonstate').className = has && s.mute && son.ctx && !son.muted ? 'bad' : ''; if (has && son.ctx && s.mute && !son.muted && said_ !== s.text) { said_ = s.text; status(s.text, 'bad'); } if (!s.mute) said_ = '';
  const box = $('sonout'), real = son.devices.filter(d => d.deviceId && d.label && d.deviceId !== 'default' && d.deviceId !== 'communications'), v = outside(), lost = son.chosen && !real.some(d => d.deviceId === son.chosen.id || d.label === son.chosen.label);
  box.replaceChildren(new Option('Haut-parleurs intégrés', ''), ...real.map(d => { const o = new Option(d.label, d.deviceId); if (/blackhole.*16/i.test(d.label) || v && (d.deviceId === v.deviceId || v.label && d.label === v.label)) { o.disabled = true; o.text += ' (réservé au tracé)'; } return o; }), ...(lost ? [new Option(`${son.chosen.label} (absent)`, son.chosen.id)] : [])); box.value = son.chosen ? real.find(d => d.deviceId === son.chosen.id || d.label === son.chosen.label)?.deviceId ?? son.chosen.id : '';
}
$('sonon').onchange = e => { setSound(e.target.checked); e.target.blur(); }; $('sonvol').oninput = e => { son.volume = +e.target.value / 100; son.level(); keepSound(); showSound(); }; $('sonvoix').oninput = e => { son.rivals = +e.target.value / 100; keepSound(); showSound(); };
$('sonout').onchange = e => { const o = e.target.selectedOptions[0]; son.chosen = e.target.value ? { id: e.target.value, label: o.text } : null; keepSound(); son.route(); e.target.blur(); };
$('sonnames').onclick = async e => { e.target.blur(); try { await son.name(); } catch (x) { $('sonstate').textContent = x.name === 'NotAllowedError' ? 'Le navigateur ne nomme les sorties qu’avec l’accord du micro. Rien n’est enregistré.' : x.message; $('sonstate').className = 'bad'; } };
son.route();
// ---------- Vectrex ----------
function setHigh(on) { high = on; if (on) cockpit = false; $('camera').value = cockpit ? 'cockpit' : around ? 'libre' : on ? 'haut' : String(camera); localStorage.setItem('vue', on ? 'haute' : 'moteur'); if (race?.state) { race.view = null; look(race); } }
function vectrexState(m, text) {
  if (m) $('beamstats').textContent = `${m.strokes} traits · ${m.samples} points sur 6400 · ${m.hz.toFixed(0)} images/s · éteint ${(m.dark * 100).toFixed(0)} %`;
  if (text !== undefined || (!m && beam?.sending)) $('benchstate').textContent = text ?? (beam.live ? 'Banc relié en direct.' : 'Envoi au banc par son lien local, 4 images par seconde.');
  $('send').textContent = beam?.sending ? 'Arrêter l’envoi' : 'Envoyer au banc';
}
// ---------- sosci ----------
let scope = null; const scopeHud = new Hud($('hud43'));
function scopeState(m) { if (m && scope.ctx) $('scopestats').textContent = `${m.lines} traits sur ${m.offered} · un point tous les ${(m.step * 50).toFixed(1)} % de l'écran · noir ${(m.dark * 100).toFixed(0)} % · calcul ${m.ms.toFixed(1)} ms`; }
$('scope').onchange = e => { const on = e.target.checked; scope ??= new Sosci($('scopeview'), scopeState); scope.beat = pulse; tune(); scope.shown = on || !!scope.ctx; $('scopeview').hidden = !on; if (scope.shown && !scopeHud.svg) scopeHud.start(); e.target.blur(); };
$('scopesend').onclick = async e => {
  e.target.blur(); scope ??= new Sosci($('scopeview'), scopeState); scope.beat = pulse; tune(); const box = $('scopeout'), tell = (t, bad) => { $('scopestate').textContent = t; $('scopestate').className = bad ? 'bad' : ''; };
  if (scope.ctx) { await scope.stop(); scope.shown = $('scope').checked; $('scopesend').textContent = 'Envoyer le signal audio'; tell('Envoi arrêté.'); $('scopestats').textContent = ''; return; }
  try { if (!navigator.mediaDevices) throw Object.assign(new Error('Le navigateur réserve les sorties audio à localhost et aux pages https. Sur l’ordinateur qui tient la salle, continue ici : '), { ici: `http://localhost${location.port ? ':' + location.port : ''}${location.pathname}${location.search}${location.hash}` }); const list = await scope.devices(), kept = box.value || localStorage.getItem('sosci'); box.replaceChildren(...list.map(d => new Option(d.label, d.deviceId))); const pick = list.find(d => d.deviceId === kept) || list.find(d => /blackhole.*16/i.test(d.label)); if (!pick) throw new Error('BlackHole 16ch est introuvable. Choisis une sortie d’au moins 5 canaux.'); box.value = pick.deviceId; if (!scopeHud.svg) scopeHud.start(); const r = await scope.start(pick); localStorage.setItem('sosci', pick.deviceId); scope.shown = true; $('scopesend').textContent = 'Arrêter l’envoi'; tell(`${pick.label}, ${r.channels} canaux, ${r.rate / 1000} kHz, ${r.hz.toFixed(0)} images par seconde. Règle « Frame Rate » de sosci sur ${r.hz.toFixed(0)}.${r.rate < 90000 ? ' Pour une image plus fine, règle BlackHole sur 192 kHz dans Configuration audio et MIDI.' : ''}`); }
  catch (x) { await scope.stop(); tell(window !== window.top ? 'Pas possible depuis cette page en ligne : elle n’a pas accès aux sorties audio. Ouvre-la hors d’un cadre, depuis GitHub ou ton ordinateur.' : x.name === 'NotAllowedError' ? 'Autorise le micro : le navigateur ne nomme les sorties audio qu’à cette condition. Rien n’est enregistré.' : x.message, true); if (x.ici && window === window.top) { const a = document.createElement('a'); a.href = x.ici; a.textContent = new URL(x.ici).host; $('scopestate').append(a); } }
};
const tune = () => { if (scope) { scope.level = +$('scopesize').value / 100; scope.mono = $('scopemode').value === 'mono'; } localStorage.setItem('sosci-image', JSON.stringify([$('scopesize').value, $('scopemode').value])); };
try { const [size, mode] = JSON.parse(localStorage.getItem('sosci-image')) || []; if (size) { $('scopesize').value = size; $('scopemode').value = mode; } } catch {} $('scopesize').oninput = tune; $('scopemode').onchange = e => { tune(); e.target.blur(); };
$('scopeout').onchange = async () => { localStorage.setItem('sosci', $('scopeout').value); if (scope?.ctx) { await scope.stop(); $('scopesend').textContent = 'Envoyer le signal audio'; $('scopesend').click(); } };
$('ecart').value = spread ? 'jeu' : 'modele'; $('ecart').onchange = e => { spread = e.target.value === 'jeu' ? 1 : 0; localStorage.setItem('ecart', e.target.value); if (race?.state) { race.view = null; look(race); } e.target.blur(); };
const pickFx = Object.entries(DENSITY).find(([, v]) => v === density)?.[0] || 'normal'; $('effets').value = pickFx; $('effets').onchange = e => { density = DENSITY[e.target.value]; localStorage.setItem('effets', e.target.value); if (race?.effects) race.effects.density = density; e.target.blur(); };
$('arrivee').value = busyness; $('arrivee').onchange = e => { busyness = e.target.value; localStorage.setItem('arrivee', busyness); if (race?.effects) people(race); e.target.blur(); };
const setNumbers = on => { numbers = on; $('numeros').checked = on; localStorage.setItem('numeros', on ? '1' : '0'); if (race) race.display = null; }; setNumbers(numbers); $('numeros').onchange = e => { setNumbers(e.target.checked); e.target.blur(); };
$('horizon').checked = horizon; $('horizon').onchange = e => { horizon = e.target.checked; localStorage.setItem('horizon', horizon ? '1' : '0'); if (race?.fx) race.fx.around = horizon; e.target.blur(); };
const paint = () => $('couleurs').replaceChildren(...Object.entries(NAMES).map(([k, name]) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'color'; i.value = hex(ink(k)); i.oninput = () => { tint(k, unhex(i.value)); race?.effects?.dye(PALETTE); }; l.append(name + ' ', i); return l; })); paint();
$('couleursreset').onclick = e => { for (const k of Object.keys(NAMES)) tint(k, COLORS[k]); race?.effects?.dye(PALETTE); paint(); e.target.blur(); };
const extras = () => additions($('ajouts'), () => { if (race?.sim) calibrate(race.sim); }); extras();
follow(() => { race?.effects?.dye(PALETTE); if (race?.sim) calibrate(race.sim); paint(); extras(); }); // the bench is open in another window: what is turned there is seen here at once
$('ralenti').onchange = e => { pace = +e.target.value; e.target.blur(); };
for (const b of document.querySelectorAll('[data-essai]')) b.onclick = () => { b.blur(); if (!race?.state || race.net) { $('essaistate').textContent = race?.net ? 'Pas en party : ces essais changent la course.' : 'Lance une course seul.'; return; } const [what, arg] = b.dataset.essai.split(',').map(Number); race.sim._web_try(0, what, what === 9 ? Math.floor(Math.random() * 6) : arg || 0); $('essaistate').textContent = ''; };
$('autopilote').onchange = e => { setAuto(e.target.checked, false); e.target.blur(); }; { const v = Math.min(fieldAngle(300), +localStorage.getItem('champ') || 100); $('champ').value = fieldPercent(v); $('champ').nextElementSibling.textContent = fieldLabel(v); } $('champ').oninput = e => { const v = fieldAngle(+e.target.value); localStorage.setItem('champ', v); e.target.nextElementSibling.textContent = fieldLabel(v); if (race?.orbit) race.orbit.lens = v; }; $('champ').onchange = e => e.target.blur();
$('camera').value = high ? 'haut' : String(camera); $('camera').onchange = e => { setCamera(e.target.value); e.target.blur(); };
$('beam').onchange = e => { beam ??= new Vectrex($('tube'), vectrexState); beam.shown = e.target.checked; beam.of = null; $('tube').hidden = !beam.shown; $('send').disabled = !beam.shown; if (beam.shown && !high) setHigh(true); if (!beam.shown && beam.sending) beam.stop(); vectrexState(null, ''); e.target.blur(); };
$('send').onclick = e => { if (beam.sending) { beam.stop(); vectrexState(null, ''); } else beam.start(); e.target.blur(); };
for (let i = 0; i < 25; i++) $('track').add(new Option(`Circuit ${i + 1}`, i));
$('style').value = style; $('style').onchange = e => { setStyle(e.target.value); e.target.blur(); }; $('aids').checked = localStorage.getItem('aides') === '1'; $('aids').onchange = e => { localStorage.setItem('aides', e.target.checked ? '1' : ''); e.target.blur(); };
$('resume').onclick = () => { if (race?.net) race.panel = false; else pause(false); $('resume').blur(); };
$('hudfile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const n = await hud.take(f); if (scopeHud.svg) scopeHud.start(); $('hudstate').textContent = `${f.name} : ${n.known} objets reconnus sur ${n.known + n.missing.length}.${n.missing.length ? ` Absents, donc non affichés : ${n.missing.slice(0, 6).join(', ')}${n.missing.length > 6 ? '…' : ''}.` : ''}`; } catch (x) { $('hudstate').textContent = x.message; } };
$('repere').value = localStorage.getItem('repere') ?? '2'; $('repere').onchange = e => { localStorage.setItem('repere', e.target.value); race?.sim._web_hud_mode(+e.target.value); if (race) race.display = null; e.target.blur(); };
$('hudreset').onclick = async () => { await hud.reset(); if (scopeHud.svg) scopeHud.start(); $('hudstate').textContent = "Interface d'origine."; };
applyProfile(localStorage.getItem('profils-image-version') !== '2'); localStorage.setItem('profils-image-version', '2');
showKeys(); hud.start(); message('Choisis le dossier du jeu'); showFiles(); requestAnimationFrame(loop); remembered();
window.bench = { controls, hud, vector, heliosLaser, profile, setProfile, get forLaser() { return forLaser; }, get style() { return style; }, get race() { return race; }, get beam() { return beam; }, get scope() { return scope; }, scopeHud, S, scene, look, son }; // for tests
