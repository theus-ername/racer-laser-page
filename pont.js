// The direct link with Pont Helios, the app that holds the laser: each sweep goes to it by itself, over this computer only. It answers when a sweep starts, and says how the box and the laser are. Lighting the laser is done there, by hand, never from here.
const URL_ = 'ws://127.0.0.1:8766', MAGIC = 0x314c4852;
export class Pont {
  constructor({ started, state, closed }) { this.started = started; this.state = state; this.closed = closed; }
  open(wait = 1500) { return new Promise((ok, no) => { const ws = new WebSocket(URL_), late = setTimeout(() => { ws.onclose = null; ws.close(); no(new Error('Pont Helios ne répond pas.')); }, wait); ws.binaryType = 'arraybuffer';
    ws.onopen = () => { clearTimeout(late); this.ws = ws; ws.onclose = () => { if (this.ws !== ws) return; this.ws = null; this.closed?.(); }; ok(this); }; ws.onclose = () => { clearTimeout(late); no(new Error('Pont Helios n’est pas ouvert.')); };
    ws.onmessage = ({ data }) => { let m; try { m = JSON.parse(data); } catch { return; } if (m.t === 'tour') this.started?.(m.at, performance.now()); else if (m.t === 'etat') this.state?.(m); }; }); }
  // The same messages as the sound output takes: a sweep, or null for darkness.
  postMessage(m) { const ws = this.ws; if (!ws || ws.readyState !== 1) return; if (!m) { ws.send('stop'); return; } if (ws.bufferedAmount > 40000) return; /* never let old pictures pile up */ const n = m.points.length / 5, b = new ArrayBuffer(16 + n * 20); new Uint32Array(b, 0, 4).set([MAGIC, Math.round(m.pps), n, m.continuous ? 1 : 0]); new Float32Array(b, 16).set(m.points); ws.send(b); }
  async close() { const ws = this.ws; this.ws = null; if (ws) { ws.onclose = null; try { ws.send('stop'); } catch {} ws.close(); } }
}
// A page from the web must be allowed to reach an app of this computer: the browser asks, once, and only its user can answer. 'granted', 'prompt' or 'denied'.
export const allowed = async () => { if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return 'granted'; for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch {} return 'granted'; };
// Opens the app if it is installed; the browser asks first.
export const launch = () => { const a = document.createElement('a'); a.href = 'pont-helios://ouvrir'; a.click(); };
