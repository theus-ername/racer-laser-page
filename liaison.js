// Races between computers without a server of ours: the room lives in the browser of whoever makes it, and the others reach it directly, page to page. PeerJS (vendor/, MIT) does the handshake through its public meeting point, which sees a room code and network addresses,
// never the race nor any file of the game; where two networks refuse to meet, its relay carries the controls.
const NAME = 'racer-helios-', PIECE = 16000, WAIT = 20000, RAW = { reliable: true, serialization: 'raw' };
export const possible = () => typeof RTCPeerConnection === 'function' && typeof Worker === 'function';
let lib = null; const peers = () => lib ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./vendor/peerjs.min.js', import.meta.url); s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; no(new Error('La liaison n’a pas pu se charger.')); }; document.head.append(s); });
const FAULTS = { 'peer-unavailable': "Cette salle n'existe pas, ou son créateur est parti.", network: 'Le point de rendez-vous ne répond pas.', 'server-error': 'Le point de rendez-vous ne répond pas.', 'socket-error': 'Le point de rendez-vous ne répond pas.', 'browser-incompatible': 'Ce navigateur ne sait pas relier deux ordinateurs.' }, said = e => FAULTS[e?.type] || 'Impossible de relier les deux ordinateurs.';
// One channel dressed as a WebSocket. Long messages go in pieces: first byte, 1 for text, 2 for the last piece.
class Line {
  constructor(link) { this.link = link; this.readyState = 0; this.parts = []; this.size = 0; link.on('open', () => { if (this.readyState) return; this.readyState = 1; this.onopen?.(); }); link.on('data', d => this.hear(new Uint8Array(d))); link.on('close', () => this.end(1006)); link.on('error', () => this.end(1006)); }
  hear(b) { this.parts.push(b.subarray(1)); this.size += b.length; if (this.size > 2e7) return this.close(1009); if (!(b[0] & 2)) return; const all = new Uint8Array(this.parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of this.parts) { all.set(p, o); o += p.length; } this.parts = []; this.size = 0; this.onmessage?.({ data: b[0] & 1 ? new TextDecoder().decode(all) : all.buffer }); }
  send(d) { if (this.readyState !== 1 || !this.link.open) return; const text = typeof d === 'string', b = text ? new TextEncoder().encode(d) : d instanceof Uint8Array ? d : new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength); for (let o = 0; o === 0 || o < b.length; o += PIECE) { const p = b.subarray(o, o + PIECE), m = new Uint8Array(p.length + 1); m[0] = (text ? 1 : 0) | (o + PIECE >= b.length ? 2 : 0); m.set(p, 1); this.link.send(m); } }
  end(code) { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({ code }); }
  close(code = 1000) { setTimeout(() => this.link.close(), 100); this.end(code); } // what was just said still leaves
}
// Whoever makes the room: its thread, one's own line to it, and a line for each who comes.
export class Host {
  constructor(files, print) { this.files = files; this.print = print; this.count = 0; this.lines = new Map(); }
  async open() {
    const [Peer, { code5 }] = await Promise.all([peers(), import('./salle.js')]);
    for (let k = 0; ; k++) { this.code = code5(); try { await new Promise((ok, no) => { const p = this.peer = new Peer(NAME + this.code), late = setTimeout(() => no({ type: 'network' }), WAIT); p.on('open', () => { clearTimeout(late); ok(); }); p.on('error', e => { clearTimeout(late); no(e); }); }); break; } catch (e) { this.peer.destroy(); if (e.type !== 'unavailable-id' || k > 4) throw new Error(said(e)); } }
    this.peer.on('disconnected', () => { if (!this.over) setTimeout(() => this.over || this.peer.destroyed || this.peer.reconnect(), 3000); }); // those who race do not need the meeting point any more; those still to come do
    this.peer.on('connection', link => { if (this.lines.size > 40) return link.close(); const l = new Line(link); l.onopen = () => this.bind(l); });
    this.worker = new Worker(new URL('./salle-worker.js', import.meta.url), { type: 'module' }); this.worker.postMessage({ t: 'house', files: this.files, print: this.print, code: this.code });
    this.worker.onmessage = ({ data: m }) => { const l = this.lines.get(m.n); if (!l) return; if (m.bye) { this.lines.delete(m.n); l.close(m.bye); } else l.send(m.d); }; return this;
  }
  bind(line) { const n = ++this.count; this.lines.set(n, line); this.worker.postMessage({ n, t: 'open' }); line.onmessage = e => this.worker.postMessage({ n, d: typeof e.data === 'string' ? e.data : new Uint8Array(e.data) }); line.onclose = () => { if (this.lines.delete(n)) this.worker.postMessage({ n, t: 'gone' }); }; }
  // One's own line: no network at all.
  mine() { const bytes = d => typeof d === 'string' ? d : new Uint8Array(d.buffer ?? d, d.byteOffset ?? 0, d.byteLength).slice().buffer, me = { readyState: 0, send: d => { const c = bytes(d); queueMicrotask(() => far.onmessage?.({ data: c })); }, close: () => { if (me.readyState === 3) return; me.readyState = 3; far.onclose?.({}); me.onclose?.({ code: 1000 }); } }, far = { send: d => me.onmessage?.({ data: bytes(d) }), close: code => { if (me.readyState === 3) return; me.readyState = 3; me.onclose?.({ code }); } }; this.bind(far); setTimeout(() => { me.readyState = 1; me.onopen?.(); }); return me; }
  close() { this.over = true; for (const l of [...this.lines.values()]) l.close(); this.lines.clear(); setTimeout(() => this.peer?.destroy(), 200); this.worker?.terminate(); }
}
// Whoever comes in with a code. Looks like a WebSocket that opens a little later.
export function join(code) {
  let line = null, peer = null, done = false; const end = (c, why) => { if (done) return; done = true; clearTimeout(late); me.readyState = 3; setTimeout(() => peer?.destroy(), 200); me.onclose?.({ code: c, why }); }, me = { readyState: 0, send: d => line?.send(d), close: c => { line?.close(c); end(c ?? 1000); } }, late = setTimeout(() => { if (me.readyState === 0) end(4408, said()); }, WAIT);
  peers().then(Peer => { if (done) return; peer = new Peer(); peer.on('error', e => { if (me.readyState !== 1) end(4404, said(e)); }); peer.on('open', () => { const l = new Line(peer.connect(NAME + code, RAW)); l.onopen = () => { if (done) return l.close(); clearTimeout(late); line = l; me.readyState = 1; peer.disconnect(); /* the way is open: the meeting point has done its part */ me.onopen?.(); }; l.onmessage = e => me.onmessage?.(e); l.onclose = e => end(e.code); }); }).catch(e => end(1006, e.message));
  return me;
}
