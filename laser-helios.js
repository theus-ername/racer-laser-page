import { wear, SET, save } from './reglages.js';
import { planLaser } from './laser-plan.js';
import { Rounds } from './laser-tour.js';
import { rgb } from './vector.js';
import { light } from './xyrgb.js';
import { profile, setProfile, PROFILES, laserProfile } from './mode.js';
import { Beat } from './cadence.js';
import { Pont, launch, allowed, seenBy } from './pont.js';
import { Film, between } from './glisse.js';
import { memories } from './calme.js';
import { tone } from './lumiere.js';
import { roadScene } from './laser-scene.js';
import { forMirrors } from './miroirs.js';
import { chart, RATE } from './mire.js';

if (!localStorage.getItem('laser-effects-restored-v1')) {
  for (const kind of ['flammes','feu','laterale','arcs']) wear(kind,'jeu');
  for(const kind of ['flammes','boost','arcs','feu']) for(const key of ['taux','intensite','taille']) if(SET[kind] && SET[kind][key]===0) SET[kind][key]=1;
  save(); localStorage.setItem('laser-effects-restored-v1','1');
}
const $ = id => document.getElementById(id);
const button = $('laser20');
const status = $('laser-status');
const budget = $('laser-budget');
const pointInput = $('laser-points');
const hzInput = $('laser-hz');
const rateInput = $('laser-kpps');
const view = $('laser-view');
const source = $('laser-source');
const spacing = $('laser-road-spacing');
if(spacing) spacing.oninput = () => {
  $('laser-road-spacing-value').textContent = spacing.value;
  seen = null;
};
const motion = $('laser-motion');
const canvas = $('laser-preview');
// How fast the mirrors of the projector are thought to be, in kHz; at the far left, nothing is corrected. Too slow a guess spoils the picture, too fast a one only corrects less: it starts on the safe side.
const ahead = $('laser-anticipe'), mirrors = () => ahead && $('laser-miroirs')?.checked !== false && motion?.value === 'line' && +ahead.value >= .8 ? +ahead.value * 1000 : 0;
if (ahead) { const kept = parseFloat(localStorage.getItem('laser-anticipe')); if (kept >= +ahead.min && kept <= +ahead.max) ahead.value = kept; const tell = () => { ahead.nextElementSibling.textContent = mirrors() ? `${(+ahead.value).toFixed(1).replace('.', ',')} kHz` : 'non'; }; ahead.oninput = () => { localStorage.setItem('laser-anticipe', ahead.value); tell(); }; for (const e of [motion, $('laser-miroirs')]) e?.addEventListener('change', tell); tell(); }
// The sweep as it must leave: for a laser, ahead of its mirrors; for an oscilloscope, which has none, as it is. The same sweep is worked out once.
function leaving(s) { const band = direct ? mirrors() : 0, pps = pace(); if (!band) return s.out; if (s.sentFor !== band || s.sentAt !== pps) { s.sent = forMirrors(s.out, pps, { band, even: charted ? 0 : .4 /* corners, where the beam slows down, must not shine */ }); s.sentFor = band; s.sentAt = pps; } return s.sent; }
// The test chart (mire.js) takes the place of the race for as long as it is asked for.
let charted = false; const pace = () => charted ? RATE : config.pps, chartButton = $('laser-mire');
function showChart(on) {
  charted = on; chartButton.textContent = on ? 'Revenir au jeu' : 'Mire de calibrage'; $('laser-mire-aide').hidden = !on; clean = asked; next_ = null; seen = latest = null;
  sweep = null; if (on) { const out = chart(); let lit = 0; for (let i = 0; i < out.length; i += 5) lit += Number(out[i + 2] + out[i + 3] + out[i + 4] > 0); sweep = { out, selected: [], groups: ['mire'], lines: 11, offered: 11, lit, dwell: 0, dark: 1 - lit / (out.length / 5), step: .02 }; } else node?.port.postMessage(null);
  keepAlive(); draw();
}
if (chartButton) chartButton.onclick = () => { chartButton.blur(); showChart(!charted); };
const g = canvas.getContext('2d');
const format = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
const clip = (value, min, max) => Math.min(max, Math.max(min, value));
let config = { pps: 20000, points: 500 };
let context, node, latest, seen, running = false, sweep;
let plannedAt=0, measuredHz=0, lastReport=0;
let direct = false, echo = null; // the link in use is Pont Helios, not the sound; the last picture it sent back
const beat = new Beat(), film = new Film(), steady = memories();

// Pictures a second for the laser. The lines stay those chosen for the usual sweep; with fewer pictures they are drawn more slowly, which mirrors follow better, and the eye sees the picture beat more.
const rhythm = $('laser-images'), span = () => Math.min(4095, Math.round(hosted ? Math.max(config.points, config.pps / hosted) : config.points * (+rhythm?.value || 1)));
// Pont Helios has the last word, when it is recent enough to have one: the pictures a second are set there, next to the laser, and followed here as they change.
let hosted = 0; function host(images) { const v = direct && images >= 20 && images <= 60 ? images : 0; if (v === hosted) return; hosted = v; if (rhythm) { rhythm.disabled = !!v; rhythm.nextElementSibling.textContent = v ? `${Math.round(v)} par seconde, réglé dans Pont Helios` : ''; } seen = null; if (!v || performance.now() - lastReport > 250) { lastReport = performance.now(); report(); } }
if (rhythm) { const kept = localStorage.getItem('laser-images'); if ([...rhythm.options].some(o => o.value === kept)) rhythm.value = kept; rhythm.onchange = () => { localStorage.setItem('laser-images', rhythm.value); rhythm.blur(); seen = null; report(); }; }
const timingIds = ['laser-corner', 'laser-endpoint', 'laser-blank-before', 'laser-blank-after'];
function timing() {
  // Mirrors have a mass: short even steps in the dark, a wait at sharp corners only, no dark where two lines touch. Counted in time, so it holds at any rate.
  if ($('laser-miroirs')?.checked) { const k = config.pps / 20000, n = v => Math.max(1, Math.round(v * k)); return { real: true, jump: .11 / k, blankBefore: n(1), blankAfter: n(1), corner: n(2), endpoint: 0 }; }
  return Object.fromEntries(['corner', 'endpoint', 'blankBefore', 'blankAfter'].map((key, i) => [key, clip(Math.round(($(timingIds[i]) ? $(timingIds[i]).valueAsNumber : [0,0,2,1][i]) || 0), 0, 12)]));
}
for (const id of timingIds) if ($(id)) $(id).onchange = () => { seen = sweep = null; report(); };
if ($('laser-miroirs')) $('laser-miroirs').onchange = () => { seen = sweep = null; report(); };
if ($('laser-clean')) $('laser-clean').onclick = () => {
  [1, 0, 2, 1].forEach((value, i) => $(timingIds[i]).value = value);
  preset(500);
};
let replay, samples;
if ($('laser-ab')) $('laser-ab').onclick = () => {
  if (!node) { $('ab-state').textContent = 'Connecte une sortie avant le test.'; return; }
  $('laser-clean').click();
  motion.value = 'line';
  $('lancer').click();
  samples = [[],[]];
  replay = null;
  $('ab-state').textContent = 'Enregistrement du choc…';
};
function report() {
  const { pps, points } = config;
  const stats = sweep ? ` · images calculées ${format.format(measuredHz)} Hz · ${sweep.lines}/${sweep.offered} traits · ${sweep.lit} points allumés · ${sweep.groups.join(' · ')}` : '';
  if ($('laser-timing')) $('laser-timing').textContent = `1 point = ${format.format(1000000 / pps)} µs · dwell inclus dans les ${points} points${sweep ? ` · ${sweep.dwell} points de dwell · ${Math.round(sweep.dark * 100)} % de déplacements éteints` : ''}`;
  budget.textContent = `${format.format(pps / span())} balayages/s × ${span()} points = ${format.format(pps / 1000)} kpps${stats}`;
}

function configure(points, request) {
  points = Math.round(clip(points, 64, 4095));
  const pps = Math.round(clip(request, 1000, Math.min(65500, points * 240)));
  config = { points, pps };
  pointInput.value = points;
  hzInput.value = Number((pps / points).toFixed(6));
  rateInput.value = pps / 1000;
  seen = sweep = null;
  latest = 0;
  report();
}
pointInput.onchange = () => {
  const points = Math.round(clip(pointInput.valueAsNumber || config.points, 64, 4095));
  configure(points, config.pps);
};
hzInput.onchange = () => configure(config.points, config.points * (hzInput.valueAsNumber || config.pps / config.points));
rateInput.onchange = () => configure(config.points, rateInput.valueAsNumber * 1000 || config.pps);
function preset(points) {
  configure(points, 20000);
  view.value = 'signal';
  view.onchange();
}
$('laser-preset').onclick = () => preset(1000);
$('laser-fast').onclick = () => preset(500);
// What the page shows of the beam. Under « Rendu Helios » it fills the screen; beside the full drawing it is a small picture in a corner, if asked for; on the bench the choice is the reader's.
const inset = $('laser-vignette');
function frame() {
  const p = profile(), corner = !!source && p === 'duo';
  canvas.classList.toggle('coin', corner);
  canvas.hidden = source ? !laserProfile() || (corner ? !inset?.checked || !node : view.value === 'scene') : view.value === 'scene';
  if (context && direct) node.port.watch?.(!canvas.hidden);
  draw();
}
view.onchange = frame;
if (inset) { inset.checked = localStorage.getItem('laser-vignette') === '1'; inset.onchange = () => { localStorage.setItem('laser-vignette', inset.checked ? '1' : '0'); frame(); }; }
if (source) source.onchange = () => { seen = null; };
if (motion) motion.onchange = () => { seen = null; };
report();

async function stop() {
  const active = context;
  host(0); context = node = null;
  seen = null; echo = null;
  if (active) await active.close();
  frame();
}

const other = $('laser-audio');
const labels = () => { button.textContent = waiting ? 'Ne plus attendre Pont Helios' : context && direct ? 'Couper la liaison Helios' : 'Connecter à Pont Helios'; if (other) other.textContent = context && !direct ? 'Arrêter la sortie audio' : 'Signal laser en audio XYRVB'; };
const told = m => { host(m.images); status.textContent = `Pont Helios relié${m.apercu === undefined ? ' (ancienne version, sans aperçu ni Syphon)' : ''} · ${m.helios ? 'boîtier Helios branché' : 'boîtier Helios non branché'} · laser ${m.laser ? 'ALLUMÉ' : 'éteint'}`; };
// The link was there and the app went away, closed or restarted: the page looks for it again by itself, every two seconds, until it is back or the button is pressed. The app always starts with the laser out, and lighting it is done there.
let waiting = 0; const KEPT = 'pont-relie';
function await_() {
  const mine = waiting = Date.now(); status.textContent = 'Pont Helios s’est fermé. Je le relie dès qu’il revient.'; labels();
  (async () => { while (waiting === mine) { await new Promise(r => setTimeout(r, 2000)); if (waiting !== mine) return; if (running || context) continue; running = true; try { await helios(true); waiting = 0; labels(); } catch { } finally { running = false; } } })();
}
async function helios(quiet = false) { // straight to the app that holds the laser; if it is not open, it is asked to open, and waited for
  const pont = new Pont({ started: (at, now) => beat.started(at, now), state: told, picture: b => { const k = seenBy(b); if (k) { echo = { ...k, at: performance.now() }; draw(); } }, closed: () => { host(0); context = node = null; seen = null; echo = null; labels(); frame(); await_(); } });
  if (quiet) { if (await allowed() !== 'granted') throw new Error('pas encore permis'); await pont.open(1200); return linked(pont); }
  const may = await allowed(); if (may === 'denied') throw new Error('Le navigateur bloque l’accès à Pont Helios. Autorise le réseau local pour cette page, à gauche de l’adresse, puis réessaie.'); if (may === 'prompt') status.textContent = 'Le navigateur demande l’accès à ton ordinateur : accepte, c’est pour joindre Pont Helios.';
  try { await pont.open(may === 'prompt' ? 45000 : 1500); } catch { status.textContent = 'Ouverture de Pont Helios…'; launch(); let ok = false; for (let k = 0; k < 16 && !ok; k++) { await new Promise(r => setTimeout(r, 700)); try { await pont.open(1200); ok = true; } catch {} } if (!ok) throw new Error('Pont Helios ne répond pas. Ouvre l’app, puis réessaie.'); }
  linked(pont);
}
function linked(pont) {
  sessionStorage.setItem(KEPT, '1'); if (!laserProfile()) setProfile('duo'); beat.reset(); node = { port: pont }; context = { state: 'running', close: () => pont.close() }; seen = null; direct = true; labels(); frame(); told({ helios: false, laser: false, apercu: 0 });
}
const toggle = want => async () => { // want: the direct link, or the sound; pressing the one in use stops it, pressing the other changes over
  if (waiting) { waiting = 0; sessionStorage.removeItem(KEPT); labels(); status.textContent = 'Je n’attends plus Pont Helios.'; if (want) return; }
  if (running) return; running = true;
  try { const same = context && direct === want; if (context) await stop(); direct = want; labels(); if (same) { sessionStorage.removeItem(KEPT); status.textContent = 'Sortie arrêtée'; return; } await (want ? helios() : sound()); }
  catch (e) { await stop(); labels(); status.textContent = e.message; } finally { running = false; }
};
async function sound() { // the same points as sound, for an oscilloscope
    let devices = await navigator.mediaDevices.enumerateDevices();
    if (!devices.some(d => d.label)) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      devices = await navigator.mediaDevices.enumerateDevices();
    }
    const sink = devices.find(d => d.kind === 'audiooutput' && /blackhole.*16/i.test(d.label) && d.deviceId !== 'default');
    if (!sink) throw new Error('Sortie BlackHole 16ch introuvable.');
    context = new AudioContext({ sinkId: sink.deviceId });
    const output = context.destination;
    if (output.maxChannelCount < 5) throw new Error('Il faut cinq canaux discrets.');
    output.channelCount = Math.min(16, output.maxChannelCount);
    output.channelCountMode = 'explicit';
    output.channelInterpretation = 'discrete';
    await context.audioWorklet.addModule('./laser-audio-worklet.js');
    node = new AudioWorkletNode(context, 'laser-audio', {
      numberOfInputs: 0, outputChannelCount: [output.channelCount], channelInterpretation: 'discrete',
    });
    beat.reset(); node.port.onmessage = ({ data }) => beat.started(data * 1000, performance.now());
    node.connect(output);
    await context.resume();
    seen = null;
    direct = false; if (!laserProfile()) setProfile('duo'); labels(); frame();
    status.textContent = `BlackHole 16ch · XYRVB sur 1–5 · audio à ${context.sampleRate / 1000} kHz`;
}
// The profile of this computer. Going back to the page alone puts the beam out.
if ($('profil')) {
  const box = $('profil'); box.replaceChildren(...Object.entries(PROFILES).map(([k, p]) => new Option(p.name, k))); box.value = PROFILES[localStorage.getItem('profil')] ? localStorage.getItem('profil') : 'html';
  const show = () => { const p = profile(); $('profil-texte').textContent = PROFILES[p].about; document.querySelectorAll('.laser-seul').forEach(e => { e.hidden = !laserProfile(); }); document.querySelectorAll('.apercu-seul').forEach(e => { e.hidden = p !== 'helios'; }); document.querySelectorAll('.vignette-seule').forEach(e => { e.hidden = p !== 'duo'; }); };
  box.addEventListener('change', async () => { localStorage.setItem('profil', profile()); seen = null; show(); if (!laserProfile() && context && !running) { running = true; try { await stop(); labels(); status.textContent = 'Sortie arrêtée'; } finally { running = false; } } frame(); });
  show(); frame();
}
if (sessionStorage.getItem(KEPT)) { direct = true; await_(); status.textContent = 'Je relie Pont Helios…'; } // the page was only reloaded
button.onclick = toggle(true); if (other) other.onclick = toggle(false);

// Keep the beam alive when the renderer reuses a frame or Chrome throttles it. A hidden page has its own timers slowed down to one a second, and Pont Helios goes dark after a quarter of a second
// without a sweep: the laser would blink. The timer of a worker keeps its pace; the last picture then stays still on the wall until the page is seen again.
const keepAlive = () => {
  if (charted && !sweep) return showChart(true); // a setting was changed under it
  if (!context || !node || !sweep || samples || replay) return;
  if (context.state === 'suspended') context.resume().catch(()=>{});
  node.port.postMessage({points:leaving(sweep),pps:pace(),continuous:motion?.value==='line'});
};
try {
  const pulse = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100)'], { type: 'text/javascript' })));
  pulse.onmessage = keepAlive; pulse.onerror = () => { pulse.terminate(); setInterval(keepAlive, 100); };
} catch { setInterval(keepAlive, 100); }
function isLit(frame, k) {
  return frame[k + 2] + frame[k + 3] + frame[k + 4] > 0;
}

function draw() {
  if (canvas.hidden) return;
  const dpr = devicePixelRatio || 1;
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  g.clearRect(0, 0, w, h);
  if (!sweep) return;
  // What Pont Helios says it sends to the laser, as long as it says so; else what is worked out here.
  const back = echo && !mirrors() /* corrected for the mirrors, what leaves is no longer the drawing one will see */ && performance.now() - echo.at < 250, data = back ? echo.out : sweep.out;
  const scale = source ? Math.min(w / 2 / .765, h / 2 / .58) : Math.min(w, h) / 2; // the race fills three quarters of the field of the laser
  const x = k => w / 2 + data[k] * scale;
  const y = k => h / 2 - data[k + 1] * scale;
  const dots = view.value === 'points' && !canvas.classList.contains('coin'), thick = dpr * (canvas.classList.contains('coin') ? 1.5 : 1.8), n = data.length;
  // Lines of one colour and one light are one path: a sweep has some thirty of them. A screen shows a half value as a fifth of the light, a laser as a half: the values are bent back.
  const ink = k => `rgb(${[2, 3, 4].map(c => Math.round(255 * clip(data[k + c], 0, 1) ** .4545)).join(',')})`, runs = [];
  for (let k = 0; k < n; k += 5) {
    if (!isLit(data, k) || charted && !isLit(data, (k + n - 5) % n)) continue; // the dashes of the chart stand where the laser lights them: between two lit points
    const c = ink(k), last = runs.at(-1), from = Math.max(0, k - 5); // the colour of a point is there while the mirrors go to it
    if (dots) { g.fillStyle = c; g.fillRect(x(k) - thick * .6, y(k) - thick * .6, thick * 1.2, thick * 1.2); }
    else if (last && last.end === k - 5) { if (last.c === c) { last.path.lineTo(x(k), y(k)); last.end = k; } else { const path = new Path2D(); path.moveTo(x(k - 5), y(k - 5)); path.lineTo(x(k), y(k)); runs.push({ c, end: k, path }); } }
    else { const path = new Path2D(); path.moveTo(x(from), y(from)); path.lineTo(x(k), y(k)); runs.push({ c, end: k, path }); }
  }
  g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
  for (const [width, alpha] of canvas.classList.contains('coin') ? [[thick, 1]] : [[thick * 4, .16], [thick, 1]]) { g.lineWidth = width; g.globalAlpha = alpha; for (const r of runs) { g.strokeStyle = r.c; g.stroke(r.path); } }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}

// One round asked for, one given back. In a race the work is done by another thread; a round asked for while it is busy waits, and only the latest one.
const rounds = new Rounds(); let planner = null, asked = 0, busy_ = false, next_ = null, clean = 0;
if (source && typeof Worker === 'function') try { planner = new Worker(new URL('./laser-planner.js', import.meta.url), { type: 'module' }); planner.onmessage = ({ data: m }) => { busy_ = false; const n = next_; next_ = null; if (n) hand(n); if (m.n > clean) given(m.sweep); }; planner.onerror = e => { console.error('tour laser', e.message); planner = null; busy_ = false; next_ = null; }; } catch { planner = null; }
const hand = m => { busy_ = true; planner.postMessage(m); };
function ask(strokes, now, gone) {
  const m = { n: ++asked, strokes, points: config.points, stretch: span(), timing: timing(), now, fresh: !sweep };
  if (!planner) return given(rounds.next(strokes, m), gone);
  if (busy_) { m.fresh ||= !!next_?.fresh; next_ = m; } else hand(m);
}
function given(s, gone = []) {
  if (charted) return;
  sweep = s; const now = performance.now();
  if (gone[0]) sweep.groups.push('après destruction · silhouettes ' + sweep.selected.filter(l=>l.category==='véhicule').length + ' · traits de débris ' + sweep.selected.filter(l=>l.category==='débris').length);
  if(plannedAt) measuredHz=measuredHz ? measuredHz*.9 + 1000/(now-plannedAt)*.1 : 1000/(now-plannedAt);
  plannedAt=now;
  if(now-lastReport>250){report();lastReport=now;}
  draw();
  if (replay !== null && replay !== undefined) {
      const t = (performance.now()-replay)/1000;
      $('ab-state').textContent = t>=11.5 ? 'Comparaison terminée' : t%5.75 < .5 || (t%5.75>=3 && t%5.75<3.25) ? 'Repère noir' : t%5.75<3 ? 'Sans dwell' : 'Avec dwell';
      if (t<11.5) return;
      replay = null;
    }
  node?.port.postMessage({ points: leaving(sweep), pps: config.pps, continuous: motion?.value === 'line' });
}

export const heliosLaser = {
  beat,
  get gauges() { return false; }, // The current laser profile dedicates the sweep to the race.
  get active() { return !source || profile() === 'helios' || profile() === 'duo' && !!node; }, // is a beam worked out at all
  get apart() { return profile() === 'duo' && !!node; }, // does it need a drawing of its own, beside the one on the screen
  get last() { return { sweep, echo }; }, // for the tests
  changed: frame,
  lock(locked) {
    for (const id of ['laser-points', 'laser-hz', 'laser-kpps', 'laser-preset', 'laser-fast', 'laser-clean', ...timingIds]) {
      const control = $(id);
      if (control) control.disabled = locked;
    }
  },
  update(frame, hud = [], gone = []) {
    if (charted) return;
    if (!frame) {
      if (seen) node?.port.postMessage(null);
      latest = seen = sweep = null; clean = asked; next_ = null;
      draw();
      return;
    }
    if (!this.active) { if (sweep) { if (seen) node?.port.postMessage(null); latest = seen = sweep = null; clean = asked; next_ = null; draw(); } return; } // nobody looks at a beam: nothing to plan
    const now = performance.now();
    const { pps, points } = config;
    const fresh = film.add(frame, now, f => f.view ? { ...f, strokes: steady.pass(f.strokes, f.view) } : f); // each step of the race, kept with its time
    if (seen === frame && !fresh && now - film.seen > 100) return; // nothing moves any more
    if (!samples && !beat.due(now, 1000 * span() / pps, !!node)) return; // one picture for each sweep, always as old when its sweep starts: the world then moves on evenly
    latest = now;
    seen = frame;
    const roadOnly = source?.value === 'roadpods';
    const shot = samples ? null : film.at(beat.aim ?? now - 12), base = shot ? shot.now : frame;
    const noText = { ...base, strokes: base.strokes.filter(s => !s.finishText && s.group !== 'finish-text') };
    const roadFrame = roadOnly ? { ...noText, strokes: roadScene(noText.strokes) } : noText;
    if (shot?.then) roadFrame.strokes = between(shot.then.strokes.filter(s => s.group !== 'fx'), roadFrame.strokes, shot.f); // the picture of the very moment of this sweep
    const selected = source?.value === 'decor'
      ? roadFrame.strokes.filter(s => !s.group.startsWith('pod/') && s.group !== 'fx')
      : roadFrame.strokes.filter(line => !gone.length || !line.group.startsWith('pod/') || !gone[Number(line.group.split('/')[1])]);
    // Fixed framing prevents the scene from zooming every time an effect or rival enters.
    const extent = source ? 4/3 : 1;
    const strokes = selected.map(s => ({
      ...s, outline: s.outline || /^pod\/\d+\/b/.test(s.id || ''), p: extent > 1 ? s.p.map(([x, y]) => [x / extent, y / extent]) : s.p, c: rgb(s), i: s.cable ? Math.max(.85, light(s)) : light(s),
      priority: /^pod\/\d+\/b/.test(s.id || '') ? 10000 : source?.value === 'scene'
        ? (s.priority || 0) + (s.group.startsWith('pod/') ? 1 : 0)
        : s.group?.startsWith('pod/') ? 2 : s.group === 'fx' ? 1 : 0,
    }));
    {
      for (const line of hud) {
        if (!line.p || line.p.length < 2) continue;
        strokes.push({ i: 1, priority: 1, ...line, c: line.c || [1, 1, 1], p: extent > 1 ? line.p.map(([x, y]) => [x / extent, y / extent]) : line.p, category: 'interface' });
      }
    }
    for (let i = 0; i < selected.length; i++) {
      const id = Number(selected[i].group.split('/')[1]);
      if (selected[i].group.startsWith('pod/') && id >= 12) {
        strokes[i].category = 'débris';
        strokes[i].priority = 1;
        continue;
      }
      strokes[i].category = selected[i].group === 'fx' ? 'effets' : selected[i].group.startsWith('pod/') ? 'véhicule' : 'décor';
    }
    if ($('laser-miroirs')?.checked) for (const l of strokes) if (l.group) Object.assign(l, tone(l)); // one scale of light for the laser
    ask(strokes, now, gone);
    if (samples) {
      for (const corner of [0,1]) {
        const r = planLaser(strokes,500,{corner,endpoint:0,blankBefore:2,blankAfter:1});
        r.out.fill(0,2497);
        samples[corner].push(r);
      }
      if (samples[0].length === 100) {
        const buffer = new Float32Array(230*2500);
        samples.forEach((list,k)=>list.forEach((r,i)=>buffer.set(r.out,(i+(k?130:20))*2500)));
        node.port.postMessage({points:buffer,pps:20000,continuous:true});
        replay = now;
        samples = null;
      }
    }
  },
};
