// The beam's side of the page: feeds the worker, shows what the tube will draw, and hands pictures to the bench.
import { Track } from './track.js';
export const encode = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) o[i] = Math.round(32767 * Math.max(-1, Math.min(1, i % 3 === 2 ? f[i] : f[i] / 1.25))); return o; }; // the bench's own format: x and y over 1.25, light as is
export class Vectrex {
  constructor(canvas, on) { this.canvas = canvas; this.on = on; this.busy = false; this.sending = false; this.last = null; this.worker = new Worker(new URL('./beam-worker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = e => { if (e.data.ready) return; this.busy = false; this.last = e.data; this.show(); this.give(); on(e.data); }; this.worker.onerror = e => { this.busy = false; console.error('faisceau', e.message); }; }
  race(r) { this.version = -1; this.source = r.scenery; this.worker.postMessage({ t: 'track', still: r.scenery.still(), outline: r.outline, guides: r.guides, pods: r.pods, fleet: r.fleet, troupe: r.troupe }); this.version = r.scenery.version; }
  movers() { const out = []; for (const p of this.source.moving()) if (p.visible) { const m = Track.delta(p), t = this.source.part(p), o = new Float32Array(t.length); for (let i = 0; i < t.length; i += 3) for (let c = 0; c < 3; c++) o[i + c] = t[i] * m[c] + t[i + 1] * m[4 + c] + t[i + 2] * m[8 + c] + m[12 + c]; out.push(o); } return out; }
  draw(view, count, options, fx) {
    if (this.busy) return; this.busy = true; const movers = this.movers();
    if (this.version !== this.source.version) { this.version = this.source.version; this.worker.postMessage({ t: 'track', still: this.source.still(), movers }); }
    this.worker.postMessage({ t: 'frame', view, count, options: { ...options, fx: 0, around: false }, movers, fx });
  }
  show() { // the lit part of the beam's path; jumps are dark, as on the tube
    const c = this.canvas; if (c.hidden) return; const d = devicePixelRatio || 1, w = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'), f = this.last.frame, k = w / 2 / 1.02; g.fillStyle = '#050708'; g.fillRect(0, 0, w, h); g.lineCap = 'round'; g.lineWidth = 1.5 * d; g.strokeStyle = '#bfe9ff';
    for (let level = 1; level <= 4; level++) { g.globalAlpha = .25 * level; g.beginPath(); for (let i = 3; i < f.length; i += 3) { const z = f[i + 2]; if (z > 0 && f[i - 1] > 0 && Math.ceil(z * 4) === level) { g.moveTo(w / 2 + f[i - 3] * k, h / 2 - f[i - 2] * k); g.lineTo(w / 2 + f[i] * k, h / 2 - f[i + 1] * k); } } g.stroke(); } g.globalAlpha = 1;
  }
  // A frozen picture heats the same spots of the tube: after two seconds without movement the bench goes back to its circle.
  moving(on) { const now = performance.now(); if (on) { this.since = now; this.resting = false; return true; } if (now - (this.since ??= now) < 2000) return true; if (!this.resting) { this.resting = true; this.rest(); } return false; }
  rest() { if (this.sending && !this.live) fetch('banc', { method: 'POST', headers: { 'X-Course': '1' }, body: '' }).catch(() => {}); if (this.sending) this.on(null, 'Course arrêtée : cercle sur le banc.'); } // the live link falls back by itself
  // ---- to the bench: every picture on the live link if the bench listens there, else a few a second through its own local link
  start() { this.sending = true; const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/faisceau?role=course`); ws.onmessage = e => { const m = JSON.parse(e.data); this.live = m.bancs; this.on(null); }; ws.onclose = () => { if (this.ws === ws) { this.live = 0; this.sending = false; this.on(null, 'Relais fermé.'); } }; }
  stop() { this.rest(); this.sending = false; const ws = this.ws; this.ws = null; ws?.close(); }
  async give() {
    const now = performance.now(); if (!this.sending || !this.last || this.last.samples > 6400 || now - (this.given || 0) < (this.live ? 15 : 250)) return; this.given = now; const pack = encode(this.last.frame);
    if (this.live) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 1e5) this.ws.send(pack); return; }
    if (this.posting) return; this.posting = true;
    try { const r = await fetch('banc', { method: 'POST', headers: { 'X-Course': '1', 'Content-Type': 'application/octet-stream' }, body: pack }), m = await r.json(); if (!this.live) this.on(null, m.message); } catch { this.on(null, 'Le relais ne répond pas.'); } finally { this.posting = false; }
  }
}
