// One thread prepares the pictures of the walls for all those that draw. It lives as long as its track.
let now = null;
export function peintre(decor, packed, outline) {
  if (now?.of !== decor) { now?.worker.terminate(); const w = new Worker(new URL('./peintre-worker.js', import.meta.url), { type: 'module' }), me = now = { of: decor, worker: w, road: false, crew: new Set(), lost: false }; w.onerror = e => { console.error('peintre', e.message); me.lost = true; for (const h of me.crew) h.postMessage({ t: 'alone' }); }; /* without it, each thread lays its own */ w.postMessage({ t: 'track', decor: packed, outline }); }
  const me = now; return {
    join(h) { if (me.lost) { h.postMessage({ t: 'alone' }); return; } me.crew.add(h); const c = new MessageChannel(); me.worker.postMessage({ t: 'port', port: c.port1 }, [c.port1]); h.postMessage({ t: 'port', port: c.port2 }, [c.port2]); },
    road(r) { if (r && !me.road) { me.road = true; me.worker.postMessage({ t: 'road', road: r }); } } };
}
