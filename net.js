// One player's end of a room: sends key states, receives the controls the server retained for each frame, replays them.
import { createRoom, stepRoom, hashOf } from './shared.js';
export class Party {
  constructor(url, { createSim, files, print, on, delay = 0, dial = null }) { Object.assign(this, { url, createSim, files, print, on, delay, dial }); // dial: another way to the room than a server (liaison.js)
    this.frames = []; this.next = 0; this.rtt = 0; this.sent = -1; this.state = 'connexion'; }
  open(hello) {
    this.hello = hello; const ws = this.ws = this.dial ? this.dial(hello) : new WebSocket(this.url); this.why = null; ws.binaryType = 'arraybuffer';
    const late = f => this.delay ? setTimeout(f, this.delay) : f(); // tests only: one-way delay
    ws.onopen = () => { this.say({ ...hello, print: this.print }); this.pinger = setInterval(() => this.say({ t: 'ping', at: performance.now() }), 1000); };
    ws.onmessage = e => late(() => this.ws === ws && this.receive(e.data));
    ws.onclose = e => { clearInterval(this.pinger); if (this.ws === ws) { this.why = e.why; this.state = 'coupé'; this.on('closed', e.code); } };
  }
  raw(d) { const go = () => this.ws?.readyState === 1 && this.ws.send(d); this.delay ? setTimeout(go, this.delay) : go(); }
  say(m) { this.raw(JSON.stringify(m)); }
  close() { const ws = this.ws; this.ws = null; clearInterval(this.pinger); ws?.close(); }
  async receive(d) {
    if (typeof d !== 'string') { // controls for consecutive frames
      const v = new DataView(d); let f = v.getUint32(0, true);
      if (f > this.frames.length) return; // live frames that overtake the replay: the replay will contain them
      const n = this.room.pilots.length; for (let o = 4; o + 4 * n <= d.byteLength; o += 4 * n, f++) this.frames[f] = Array.from({ length: n }, (_, i) => v.getUint32(o + 4 * i, true)); // one word per player
      return;
    }
    const m = JSON.parse(d);
    if (m.t === 'pong') this.rtt += (performance.now() - m.at - this.rtt) * (this.rtt ? .3 : 1);
    else if (m.t === 'room') { this.room = m; this.state = m.state; this.results = null; if (m.slot >= 0) this.build(m.round); else { this.sim = null; this.frames = []; this.next = 0; } } // slot -1: waiting for the next race
    else if (m.t === 'people') Object.assign(this, { people: m.people, lead: m.lead, plan: m.plan }); else if (m.t === 'refus') this.state = 'attente';
    else if (m.t === 'go') this.state = 'course';
    else if (m.t === 'finish') { this.results = m; this.state = 'finie'; }
    else if (m.t === 'desync') { this.desyncs = (this.desyncs || 0) + 1; if (this.desyncs > 3) { this.on('error', { message: 'Ta simulation diverge de celle du serveur.' }); return this.close(); } this.build(this.room.round); }
    this.on(m.t, m);
  }
  async build(round) { // also the way back after a cut: the server resends every frame and we replay them
    this.sim = null; this.frames = []; this.next = 0; this.results = null; this.sent = -1;
    try { const sim = await createRoom(this.createSim, this.files, this.room, this.room.slot); if (this.room.round !== round) return; this.sim = sim; this.on('sim', sim); this.say({ t: 'ready', round, hash: hashOf(sim) }); }
    catch (e) { this.on('error', { message: e.message }); }
  }
  input(bits) { // pulses are always sent, held keys only when they change
    if (this.state !== 'course' || (bits === this.sent && !(bits & 0x600))) return;
    this.sent = (bits & ~0x600) >>> 0; this.raw(new Uint32Array([bits]));
  }
  get slot() { return this.room?.slot ?? -1; }
  get leads() { return !!this.room && this.lead === this.room.seat; }
  get waiting() { return this.frames.length - this.next; }
  // Once the result is in, nobody has to agree any more: each player's own copy of the race goes on by itself, and only the camera answers.
  coast(bits) { return this.sim ? stepRoom(this.sim, this.room.pilots.map((_, i) => i === this.room.slot ? bits : 0)) : 0; }
  step() { // plays one confirmed frame, returns the state address or 0
    if (!this.sim || !this.waiting) return 0;
    const c = this.frames[this.next++], p = stepRoom(this.sim, c);
    if (this.next % 60 === 0) this.say({ t: 'check', f: this.next, hash: hashOf(this.sim) });
    return p;
  }
}
