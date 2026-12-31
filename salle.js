// A room for up to twelve players: who sits where, who launches, and the one simulation everybody's copy must agree with. It runs in room.mjs, or in the browser of whoever opened the room (salle-worker.js): it only knows lines that send and close.
import { MOST, PULSES, createRoom, stepRoom, hashOf } from './shared.js';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PATIENCE = 40000; // how long a race waits for the slowest computer
const some = n => crypto.getRandomValues(new Uint8Array(n)), hex = n => Array.from(some(n), b => b.toString(16).padStart(2, '0')).join('');
export const code5 = () => Array.from(some(5), b => ALPHABET[b % ALPHABET.length]).join('');
// How each one sees the race (web/mode.js): told to the others, never imposed on them.
const RENDERS = ['html', 'duo', 'helios', 'sosci', 'vectrex', 'oscillo'], render = v => RENDERS.includes(v) ? v : undefined;
export const int = (v, min, max, or) => Number.isInteger(v) && v >= min && v <= max ? v : or;
// A room has twelve seats. Whoever sits when the race is launched gets a slot in it, in seat order; whoever comes later waits for the next one.
// The first seat taken leads: that person picks the track and launches, and may start again or change track in the middle of a race. If they go, the next seat leads.
const asked = o => ({ track: int(o.track, 0, 24, 0), racers: int(o.racers, 2, 12, 2), laps: int(o.laps, 1, 5, 1), rivals: int(o.rivals, 0, 3, 1), allure: [[40, 160], [0, 200], [0, 300]].map(([a, b], k) => int(o.allure?.[k], a, b, 100)) });
export class Room {
  // house: { createSim, files, rooms, frame }, what every room of a place shares; code: one's own, or one that is free
  constructor(house, code) {
    this.house = house; do this.code = code || code5(); while (!code && house.rooms.has(this.code));
    this.seats = Array(MOST).fill(null); this.settings = {}; this.plan = null; this.round = 0; this.reset('attente'); house.rooms.set(this.code, this);
  }
  reset(state) { clearTimeout(this.timer); clearTimeout(this.late); this.state = state; this.sim = null; this.crew = []; this.input = []; this.pulse = []; this.history = []; this.hashes = new Map(); this.results = null; this.firstAt = undefined; }
  get here() { return this.seats.filter(p => p?.ws); }
  get lead() { return this.seats.findIndex(p => p?.ws); }
  tell(p, m) { if (p?.ws?.readyState === 1) p.ws.send(typeof m === 'string' || m instanceof Uint8Array ? m : JSON.stringify(m)); }
  all(m) { const s = m instanceof Uint8Array ? m : JSON.stringify(m); for (const p of this.here) this.tell(p, s); }
  racing(m) { for (const p of this.crew) this.tell(p, m); } // only those who take part follow the race
  presence() { this.all({ t: 'people', lead: this.lead, plan: this.plan, people: this.seats.flatMap((p, seat) => p ? [{ seat, here: !!p.ws, pilot: p.pilot, rendu: p.rendu, slot: this.crew.indexOf(p), ready: !!p.ready }] : []) }); }
  describe(p) { return { t: 'room', code: this.code, seat: this.seats.indexOf(p), token: p.token, state: this.state, round: this.round, slot: this.crew.indexOf(p), seats: this.crew.map(q => this.seats.indexOf(q)), ...this.settings }; }
  enter(ws, token, pilot, rendu) {
    let seat = token ? this.seats.findIndex(p => p?.token === token) : -1;
    if (seat < 0) seat = this.seats.findIndex(p => !p);
    if (seat < 0) seat = this.seats.findIndex(p => !p.ws && (this.state === 'finie' || !this.crew.includes(p))); // someone who left, and is not awaited in the race
    if (seat < 0) return null;
    if (this.seats[seat]?.token !== token) this.seats[seat] = null;
    const p = this.seats[seat] ??= { token: hex(12) };
    p.ws?.close(4001, 'autre onglet'); p.ws = ws; p.ready = false; p.pilot = pilot; p.rendu = rendu; p.gone = 0; clearTimeout(this.closing);
    this.tell(p, this.describe(p)); this.presence(); return p;
  }
  async launch(o) {
    const crew = this.here; if (crew.length < 2) return;
    for (const [i, p] of this.seats.entries()) if (p && !p.ws) this.seats[i] = null; // a new race starts without those who left
    this.reset('chargement'); const round = ++this.round; this.crew = crew; this.input = crew.map(() => 0); this.pulse = crew.map(() => 0); for (const p of crew) p.ready = false;
    this.plan = asked(o); this.settings = { ...this.plan, racers: Math.max(crew.length, this.plan.racers), pilots: crew.map(p => p.pilot), turn: (round - 1) % crew.length };
    for (const p of crew) this.tell(p, this.describe(p)); this.presence();
    this.late = setTimeout(() => this.maybeStart(true), PATIENCE);
    try { const sim = await createRoom(this.house.createSim, this.house.files, this.settings, 0); if (round !== this.round || this.state !== 'chargement') return; this.sim = sim; this.start0 = hashOf(sim); this.maybeStart(); }
    catch (e) { console.error(e); if (round !== this.round) return; this.reset('attente'); this.all({ t: 'refus', message: "Le serveur n'a pas pu charger ce circuit." }); this.presence(); }
  }
  onReady(p, hash) {
    p.ready = hash; this.presence();
    if (this.state === 'chargement') return this.maybeStart();
    this.tell(p, this.packet(0)); if (this.results) this.tell(p, this.results); // someone who comes back replays the race so far
  }
  maybeStart(late) {
    if (this.state !== 'chargement') return; if (!this.sim) return late && (this.late = setTimeout(() => this.maybeStart(true), 1000));
    for (const p of this.crew) if (p.ready && p.ready !== this.start0) { this.tell(p, { t: 'error', message: "Ta simulation n'est pas la même que celle du serveur." }); p.ws?.close(4004, 'simulation'); p.ready = false; }
    if (!late && this.crew.some(p => p.ws && !p.ready)) return;
    clearTimeout(this.late); if (!this.crew.some(p => p.ready)) { this.reset('attente'); return this.presence(); }
    this.state = 'course'; this.all({ t: 'go' }); this.t0 = performance.now(); this.tick();
  }
  packet(from) { const n = this.crew.length, b = new Uint8Array(4 + (this.history.length - from) * 4 * n), v = new DataView(b.buffer); v.setUint32(0, from, true); let o = 4; for (let i = from; i < this.history.length; i++) for (const bits of this.history[i]) { v.setUint32(o, bits, true); o += 4; } return b; }
  tick() {
    if (this.state !== 'course') return;
    const due = Math.min(Math.floor((performance.now() - this.t0) / this.house.frame) - this.history.length, 6), from = this.history.length;
    if (due >= 6) this.t0 = performance.now() - (this.history.length + 6) * this.house.frame; // the machine slept: carry on instead of racing to catch up
    for (let i = 0; i < due; i++) {
      const bits = this.input.map((b, k) => (b | this.pulse[k]) >>> 0); this.pulse.fill(0);
      const p = stepRoom(this.sim, bits); this.history.push(bits);
      if (!p) { this.finish('interrompue'); break; }
      if (this.history.length % 60 === 0) this.hashes.set(this.history.length, hashOf(this.sim));
      const r = this.read(); if (r.every(x => x.finished || this.lost(this.crew[x.slot]))) { this.finish('terminée', r); break; }
      const first = r.find(x => x.finished); if (first) { this.firstAt ??= this.history.length; if (this.history.length - this.firstAt > 90 * 60) { this.finish('délai dépassé', r); break; } } else this.firstAt = undefined;
      if (this.history.length > 20 * 60 * 60) { this.finish('trop longue', r); break; }
    }
    if (this.history.length > from) this.racing(this.packet(from));
    if (this.results) { this.all(this.results); return this.presence(); }
    this.timer = setTimeout(() => this.tick(), Math.max(1, this.t0 + (this.history.length + 1) * this.house.frame - performance.now()));
  }
  lost(p) { return !p.ws && this.history.length - p.gone > 20 * 60; } // away for more than twenty seconds of race: nobody waits for them at the finish
  read() { const p = this.sim._web_results() >> 2, h = this.sim.HEAPF32; return this.crew.map((q, i) => ({ slot: i, seat: this.seats.indexOf(q), finished: !!h[p + 4 * i], time: h[p + 4 * i] ? +h[p + 4 * i + 1].toFixed(3) : null, lap: h[p + 4 * i + 2], place: h[p + 4 * i + 3] })); }
  finish(reason, r = this.read()) {
    this.state = 'finie'; const rank = x => x.place > 0 ? x.place : 99 /* the game gives no place behind the starting line */, order = [...r].sort((a, b) => b.finished - a.finished || (a.finished ? a.time - b.time : b.lap - a.lap) || rank(a) - rank(b));
    this.results = { t: 'finish', reason, frames: this.history.length, hash: hashOf(this.sim), order };
  }
  onCheck(p, f, hash) { const mine = this.hashes.get(f); if (mine && mine !== hash) { console.warn(`${this.code}: divergence du joueur ${this.seats.indexOf(p) + 1} à l'image ${f}`); this.tell(p, { t: 'desync', f }); } }
  onInput(p, b) { const slot = this.crew.indexOf(p); if (slot < 0 || this.state !== 'course') return; this.input[slot] = (b & ~PULSES) >>> 0; this.pulse[slot] |= b & PULSES; }
  leave(p, ws) {
    if (p.ws !== ws) return; const slot = this.crew.indexOf(p);
    p.ws = null; p.ready = false; p.gone = this.history.length; if (slot >= 0) this.input[slot] = 0; else this.seats[this.seats.indexOf(p)] = null; // outside a race a seat is free at once
    this.presence(); if (this.state === 'chargement') this.maybeStart();
    if (!this.here.length) this.closing = setTimeout(() => { this.reset('fermée'); this.house.rooms.delete(this.code); }, 60000);
  }
}

// One player's line, from the first word to the last. house also has: print, the fingerprint everybody must share; most, how many rooms at once; met, told of each arrival.
// Returns { take(data), gone() }: what the line hears, text or four bytes of controls, and its end.
export function attend(ws, house) {
  let room = null, me = null; const say = m => ws.send(JSON.stringify(m)), { rooms, print } = house;
  return {
    gone: () => room?.leave(me, ws),
    take: data => {
      if (typeof data !== 'string') { if (room && data.byteLength === 4) room.onInput(me, new DataView(data.buffer ?? data, data.byteOffset ?? 0, 4).getUint32(0, true)); return; }
      let m; try { m = JSON.parse(data); } catch { return ws.close(4000, 'message'); }
      if (m?.t === 'ping') return say({ t: 'pong', at: m.at });
      if (!room && (m?.t === 'create' || m?.t === 'join')) {
        if (m.print !== print) return say({ t: 'error', message: 'Tes fichiers du jeu ne sont pas les mêmes que ceux du serveur, ou la page est à recharger.' });
        if (m.t === 'create' && rooms.size >= (house.most ?? 8)) return say({ t: 'error', message: 'Toutes les salles sont prises.' });
        const r = m.t === 'create' ? new Room(house, house.code) : rooms.get(String(m.code).toUpperCase());
        if (!r) return say({ t: 'error', message: "Cette salle n'existe pas." });
        const p = r.enter(ws, typeof m.token === 'string' ? m.token : null, int(m.pilot, 0, 22, 0), render(m.rendu));
        if (!p) return say({ t: 'error', message: 'Cette salle est déjà complète.' });
        room = r; me = p; house.met?.(r.code, r.seats.indexOf(p) + 1); return;
      }
      if (!room || me.ws !== ws) return;
      if (m?.t === 'ready' && typeof m.hash === 'string' && m.round === room.round && room.crew.includes(me)) room.onReady(me, m.hash);
      else if (m?.t === 'check' && Number.isInteger(m.f)) room.onCheck(me, m.f, m.hash);
      else if (m?.t === 'pod') { me.pilot = int(m.pilot, 0, 22, 0); room.presence(); }
      else if (m?.t === 'rendu') { me.rendu = render(m.rendu); room.presence(); }
      else if (m?.t === 'plan' && room.seats.indexOf(me) === room.lead) { room.plan = asked(m); room.presence(); }
      else if (m?.t === 'launch' && room.seats.indexOf(me) === room.lead) room.launch(m);
    }
  };
}
