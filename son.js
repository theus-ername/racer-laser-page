// The sound of the race. The engine says which voices are heard, how high, how loud and on which side (sound.c); here they are played, and here alone it is decided which sound card receives them.
// One stereo bus, in an AudioContext of its own: it has nothing in common with the one that carries the drawing to the laser (sosci.js), and it refuses the device the drawing goes to.
import { allowed, musical, readSounds } from './bruitages.js';
const NAME = 24, MOST = 1200, FIELDS = 8, EFFECTS = 211;
const VIRTUAL = /blackhole|soundflower|loopback|ndi|virtual|vb-?audio|cable|aggregate|agrégé|multi-output|sorties? multiples?/i;
const BUILT_IN = /\(built-?in\)|\(intégrée?s?\)|macbook|imac|haut-parleurs? (du |de l.|intern)|internal speaker|built-?in/i, SPEAKER = /haut-parleur|speaker|output|sortie/i;
export const builtIn = devices => { const real = devices.filter(d => d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label && !VIRTUAL.test(d.label)); return real.find(d => BUILT_IN.test(d.label) && SPEAKER.test(d.label)) || real.find(d => BUILT_IN.test(d.label)) || null; };
export const laserOnly = d => /blackhole.*16/i.test(d?.label || ''); // the cable that sosci listens to: its first channels are X and Y

// Where the stereo goes. devices: the outputs the browser names. visual: null when only the screen shows the race, else { name, label, deviceId } of what is really receiving the drawing. chosen: the stereo output picked by hand for that case, or null.
// Answers { id, label, text } or { mute: true, text }. `id` null: the browser's own output, of which nothing is known but its number of channels.
export function choose({ devices, visual, chosen, can }) {
  const outs = devices.filter(d => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'), named = outs.some(d => d.label), home = builtIn(devices), taken = d => !!visual && (visual.deviceId && d.deviceId === visual.deviceId || visual.label && d.label === visual.label), where = visual ? `${visual.name} actif` : 'Écran seul';
  if (!can) return visual ? { mute: true, text: `${where} : ce navigateur ne sait pas choisir la sortie du son. Il est coupé, pour ne pas risquer d’entrer dans le tracé. Ouvre la page dans Chrome.` } : { id: null, label: 'sortie du système', text: `${where} : sortie du système. Ce navigateur ne permet pas d’en choisir une autre.` };
  if (visual && chosen) {
    const d = outs.find(o => o.deviceId === chosen.id) || outs.find(o => o.label && o.label === chosen.label);
    if (!d) return { mute: true, text: `${where} : la sortie stéréo choisie${chosen.label ? `, ${chosen.label},` : ''} est indisponible. Le son est coupé : choisis une autre sortie.` };
    if (taken(d) || laserOnly(d)) return { mute: true, text: `${where} : ${d.label} est réservé au tracé. Le son est coupé : choisis une autre sortie.` };
    return { id: d.deviceId, label: d.label, text: `${where} : ${d.label}.` };
  }
  if (home && !taken(home)) return { id: home.deviceId, label: home.label, text: `${where} : ${home.label}.` };
  if (!named) return { id: null, label: 'sortie du système', guess: true, text: `${where} : sortie du système.` };
  const usual = devices.find(d => d.deviceId === 'default'), plain = usual && outs.find(d => d.label && usual.label.endsWith(d.label)); // a computer without speakers of its own: what its owner listens to, unless that is a cable towards another program
  if (plain && !VIRTUAL.test(plain.label) && !taken(plain)) return { id: plain.deviceId, label: plain.label, text: `${where} : ${plain.label}.` };
  return { mute: true, text: `${where} : aucun haut-parleur intégré trouvé. Le son est coupé : choisis une sortie stéréo.` };
}
// A WAV file of the game: one channel, 16 bits.
export function wav(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), tag = o => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]); if (bytes.length < 44 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null; let rate = 0, at = 0, size = 0;
  for (let o = 12; o + 8 <= bytes.length;) { const n = v.getUint32(o + 4, true); if (tag(o) === 'fmt ') { if (v.getUint16(o + 8, true) !== 1 || v.getUint16(o + 10, true) !== 1 || v.getUint16(o + 22, true) !== 16) return null; rate = v.getUint32(o + 12, true); } if (tag(o) === 'data') { at = o + 8; size = Math.min(n, bytes.length - at) >> 1; break; } o += 8 + n + (n & 1); }
  return rate && size ? { rate, size, read: out => { for (let i = 0; i < size; i++) out[i] = v.getInt16(at + i * 2, true) / 32768; return out; } } : null;
}
// Tells a race which sounds it may ask for, and how long they last. What is not declared here never takes a voice.
export function equip(sim, sounds, files) {
  const H = sim.HEAPF32.buffer, N = new Uint8Array(H, sim._web_sound_names(), MOST * NAME), T = new Float32Array(H, sim._web_sound_seconds(), MOST), write = new TextEncoder(); N.fill(0); T.fill(0); let n = 0;
  sounds.slice(0, MOST).forEach(({ name }, i) => { const f = !musical(i) && allowed(name) && files.get(name), w = f && wav(f); if (!w) return; T[i] = w.size / w.rate; write.encodeInto(name, N.subarray(i * NAME, i * NAME + NAME - 1)); n++; }); return n;
}
export class Son {
  constructor({ visual, on }) {
    this.visual = visual; this.on = on; this.sounds = []; this.files = new Map(); this.buffers = new Map(); this.slots = Array(8).fill(null); this.volume = .7; this.rivals = 1; this.muted = false; this.pace = 1; this.chosen = null; this.devices = []; this.state = { text: '' }; this.heard = 0;
    navigator.mediaDevices?.addEventListener?.('devicechange', () => this.route()); setInterval(() => this.watch(), 250);
  }
  get ready() { return this.sounds.length > 0 && this.files.size > 0; }
  load(map, files) { this.sounds = map ? readSounds(map) : []; this.files = new Map(files); this.buffers.clear(); this.silence(); this.on?.(); }
  equip(sim) { if (this.ready) equip(sim, this.sounds, this.files); }
  // ---- the bus. Two channels and no more, whatever the device offers.
  open() { // from a click: browsers keep a page silent until then
    if (this.ctx || !this.ready) return; const can = 'setSinkId' in AudioContext.prototype, c = this.ctx = new AudioContext({ latencyHint: 'interactive', ...(can ? { sinkId: { type: 'none' } } : {}) }); this.can = can; this.sink = can ? 'none' : null; // to nowhere until its place is known
    c.destination.channelCount = 2; this.bus = c.createChannelMerger(2); this.main = c.createGain(); this.gate = c.createGain(); this.gate.gain.value = 0; const cap = this.cap = c.createDynamicsCompressor(); cap.threshold.value = -4; cap.knee.value = 3; cap.ratio.value = 20; cap.attack.value = .002; cap.release.value = .12; // eight voices at once may be too much for the card: only the peaks are held back
    this.bus.connect(this.main).connect(this.gate).connect(cap).connect(c.destination); this.level(); c.onstatechange = () => this.on?.(); this.route();
  }
  level() { if (this.main) this.main.gain.setTargetAtTime(this.muted ? 0 : this.volume * this.volume, this.ctx.currentTime, .02); }
  buffer(id) { if (this.buffers.has(id)) return this.buffers.get(id); const f = this.files.get(this.sounds[id]?.name), w = f && !musical(id) ? wav(f) : null; let b = null; if (w) { b = this.ctx.createBuffer(1, w.size, w.rate); w.read(b.getChannelData(0)); } this.buffers.set(id, b); return b; }
  // ---- after each step of the race that is shown. view: the camera of the picture; pilot: who one is
  frame(sim, view, pilot) {
    new Float32Array(sim.HEAPF32.buffer, sim._web_sound_ear(), 12).set(view.subarray(0, 12)); this.heard = performance.now(); if (!this.ctx) return; if (sim !== this.sim) { this.silence(); this.sim = sim; } this.wake(true);
    const o = sim._web_sound() >> 2, H = sim.HEAPF32, t = this.ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      const [serial, id, loop, rate, gain, pan, who, left] = H.subarray(o + 1 + i * FIELDS, o + 1 + (i + 1) * FIELDS); let v = this.slots[i]; if (v && v.serial !== serial) { this.end(v); v = this.slots[i] = null; } if (!serial) continue;
      const line = id >= EFFECTS && who >= 2 && who - 2 !== pilot, g = gain * (line ? this.rivals : 1), a = 1 - pan, b = 1 + pan, top = Math.max(1, a, b), speed = Math.max(.02, rate * this.pace); // the game's own law for the sides
      if (!v) { const buffer = this.buffer(id); if (!buffer) continue; const src = this.ctx.createBufferSource(), L = this.ctx.createGain(), R = this.ctx.createGain(); src.buffer = buffer; src.loop = !!loop; src.playbackRate.value = speed; const soft = !!loop; L.gain.value = soft ? 0 : g * a / top; R.gain.value = soft ? 0 : g * b / top; src.connect(L).connect(this.bus, 0, 0); src.connect(R).connect(this.bus, 0, 1); v = this.slots[i] = { serial, id, src, L, R, loop: !!loop }; src.onended = () => { v.over = true; L.disconnect(); R.disconnect(); }; src.start(t, loop ? 0 : Math.max(0, Math.min(buffer.duration - .001, buffer.duration - left))); }
      v.src.playbackRate.setTargetAtTime(speed, t, .012); v.L.gain.setTargetAtTime(g * a / top, t, .015); v.R.gain.setTargetAtTime(g * b / top, t, .015); v.g = g; v.pan = pan; v.who = who; v.rate = rate;
    }
  }
  end(v) { if (v.over) return; const t = this.ctx.currentTime; v.L.gain.cancelScheduledValues(t); v.R.gain.cancelScheduledValues(t); v.L.gain.setTargetAtTime(0, t, .006); v.R.gain.setTargetAtTime(0, t, .006); try { v.src.stop(t + .05); } catch {} }
  silence() { for (let i = 0; i < 8; i++) if (this.slots[i]) { this.end(this.slots[i]); this.slots[i] = null; } this.sim = null; } // the race is left, started again, or replaced
  // Paused: the clock of the bus stops, and every loop goes on later from where it was.
  wake(on) { const c = this.ctx; if (!c || this.awake === on) return; this.awake = on; (on ? c.resume() : c.suspend()).catch(() => { this.awake = undefined; }); }
  watch() { // no step for a while: pause, hidden page, race over or left. And: what the drawing goes to may have started or stopped
    if (!this.ctx) return; if (this.awake && performance.now() - this.heard > 220) { this.wake(false); } const v = this.visual(), now = v ? `${v.name}|${v.deviceId || ''}` : ''; if (now !== this.seen) { this.seen = now; this.route(); }
  }
  // ---- which card. The race and its loops do not know that it changes.
  async list() { try { this.devices = (await navigator.mediaDevices?.enumerateDevices?.() || []).filter(d => d.kind === 'audiooutput'); } catch { this.devices = []; } return this.devices; }
  async name() { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); return this.route(); } // the browser names the outputs only once the microphone is allowed; nothing is recorded
  route() { this.asked = (this.asked || 0) + 1; return this.moving ??= this.move().finally(() => { this.moving = null; }); }
  async move() {
    for (let n = 0; n !== this.asked;) {
      n = this.asked; await this.list(); const c = this.ctx, pick = choose({ devices: this.devices, visual: this.visual(), chosen: this.chosen, can: c ? this.can : typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype }); let mute = !!pick.mute, text = pick.text;
      if (c && this.can) { const to = mute ? 'none' : pick.id ?? ''; if (this.sink !== to || pick.guess) { if (mute || this.sink === 'none' || pick.guess) this.shut(true); try { await c.setSinkId(to === 'none' ? { type: 'none' } : to); this.sink = to; } catch (e) { mute = true; text = `${pick.label || 'La sortie'} ne répond pas (${e.name}). Le son est coupé : choisis une autre sortie.`; try { await c.setSinkId({ type: 'none' }); } catch {} this.sink = 'none'; } c.destination.channelCount = Math.min(2, c.destination.maxChannelCount || 2); } }
      if (c && !mute && pick.id === null && c.destination.maxChannelCount > 2) { mute = true; text = `La sortie du système a ${c.destination.maxChannelCount} canaux : elle porte peut-être le tracé. Le son est coupé. Clique sur « Reconnaître les sorties » pour que la page trouve les haut-parleurs.`; if (this.can) { try { await c.setSinkId({ type: 'none' }); } catch {} this.sink = 'none'; } if (!this.begged) { this.begged = true; setTimeout(() => this.name().catch(() => {}), 0); } } // unknown, and wider than stereo: only then is the question put without a click
      if (c) this.shut(mute); this.state = { text, mute, label: mute ? null : pick.label, unnamed: !this.devices.some(d => d.label), external: !!this.visual() };
    }
    this.on?.();
  }
  shut(on) { this.gate.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, on ? .003 : .02); }
}
