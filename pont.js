// The direct link with Pont Helios, the app that holds the laser: each sweep goes to it by itself, over this computer only. It answers when a sweep starts, and says how the box and the laser are. Lighting the laser is done there, by hand, never from here.
const URL_ = () => `ws://127.0.0.1:${+localStorage.getItem('pont-port') || 8766}`, MAGIC = 0x314c4852; // another door for the tests, so that they never reach the app that holds the true laser
export class Pont {
  constructor({ started, state, closed, picture }) { this.started = started; this.state = state; this.closed = closed; this.picture = picture; }
  open(wait = 1500) { return new Promise((ok, no) => { const ws = new WebSocket(URL_()), late = setTimeout(() => { ws.onclose = null; ws.close(); no(new Error('Pont Helios ne répond pas.')); }, wait); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { clearTimeout(late); this.ws = ws; ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.closed?.(); }; ok(this); }; ws.onclose = () => { clearTimeout(late); no(new Error('Pont Helios n’est pas ouvert.')); };
    ws.onmessage = ({ data }) => { if (typeof data !== 'string') { this.picture?.(data); return; } let m; try { m = JSON.parse(data); } catch { return; } if (m.t === 'tour') this.started?.(m.at, performance.now()); else if (m.t === 'etat') this.state?.(m); }; }); }
  // The same messages as the sound output takes: a sweep, or null for darkness.
  postMessage(m) { const ws = this.ws; if (!ws || ws.readyState !== 1) return; if (!m) { ws.send('stop'); return; } if (ws.bufferedAmount > 40000) return; /* never let old pictures pile up */ const n = m.points.length / 5, b = new ArrayBuffer(16 + n * 20); new Uint32Array(b, 0, 4).set([MAGIC, Math.round(m.pps), n, m.continuous ? 1 : 0]); new Float32Array(b, 16).set(m.points); ws.send(b); }
  // Asks for what the app really sends to the laser, after its own settings; an older one does not answer.
  watch(on) { if (this.watched === on) return; this.watched = on; if (this.ws?.readyState === 1) this.ws.send(on ? 'apercu 1' : 'apercu 0'); }
  async close() { const ws = this.ws; this.ws = null; if (ws) { ws.onclose = null; try { ws.send('stop'); } catch {} ws.close(); } }
}
// The points as they leave for the laser -> x y r g b, on the scale of the drawing: the size, the light and the mirror settings suit a room and a wall, not a screen.
export function seenBy(b) {
  if (b.byteLength < 24) return null; const u = new Uint32Array(b, 0, 6), f = new Float32Array(b, 0, 6), n = u[1]; if (u[0] !== 0x31564852 || b.byteLength !== 24 + 8 * n) return null;
  const size = Math.max(.01, f[2]), light = Math.max(1 / 255, f[3]), flags = u[4], xy = new Uint16Array(b, 24), c = new Uint8Array(b, 24), out = new Float32Array(n * 5);
  for (let i = 0, o = 0; i < n; i++, o += 5) { let x = (xy[4 * i] / 4095 * 2 - 1) / size, y = (xy[4 * i + 1] / 4095 * 2 - 1) / size; if (flags & 2) y = -y; if (flags & 1) x = -x; if (flags & 4) [x, y] = [y, x]; out[o] = x; out[o + 1] = y; if (c[8 * i + 7]) for (let k = 0; k < 3; k++) out[o + 2 + k] = Math.min(1, c[8 * i + 4 + k] / 255 / light); }
  return { out, pps: u[5] };
}
// A page from the web must be allowed to reach an app of this computer: the browser asks, once, and only its user can answer. 'granted', 'prompt' or 'denied'.
export const allowed = async () => { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return 'granted'; for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch {} return 'granted'; };
// Opens the app if it is installed; the browser asks first.
export const launch = () => { if (localStorage.getItem('pont-port')) return; const a = document.createElement('a'); a.href = 'pont-helios://ouvrir'; a.click(); };
