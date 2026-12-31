// The race drawn as strokes on the screen: same selection as for the Vectrex, on a glass of the window's shape. Worked out in its own thread.
import { roadpods, slim } from './mode.js'; import { screenGlass, hold } from './strokes.js'; import { Presence } from './presence.js'; import { Oscillo } from './oscillo.js'; import { behind } from './voile.js'; import { light } from './xyrgb.js';
export const rgb = s => s.c || (/^(bord\/|poteau|traverse)/.test(s.group) ? [.31, .56, .52] : [.9, .93, .96]);
const COLOR = s => s.c ? `rgb(${s.c.map(v => Math.round(v * 255))})` : /^(bord\/|poteau|traverse)/.test(s.group) ? '#4f8f84' : '#e6eef4';
export const reach = air => Math.max(6000, air.far * 1.3); // a third further than the game, and never less than 6000 units
// What the page draws: the choice made for sosci, a little richer since a screen has no time to count.
import { peintre } from './peintre.js';
export const PAGE = { lift: 0, short: 4.6, limit: 1100, steady: false, halo: 1.6, fine: 1.35, grain: 1.3, crew: [220, 110], step: 3.2, detail: 1, room: 72, lines: 1100, rough: 1, dots: 1, crowd: 340, rims: true };
const CORES = navigator.hardwareConcurrency || 2, MOST = CORES >= 8 ? 3 : CORES >= 4 ? 2 : 1; // pictures worked out side by side when one thread cannot keep up; the page and the graphics need the rest
// For the laser alone: 500 points a sweep show the outlines and a few details. What the beam could never draw is not worked out: single points of light, sparks under a fiftieth of the picture, the finest lines of the craft.
export const LASER = { dots: 0, spark: .02, crew: [70, 34], cells: 200 };
export class VectorView {
  constructor(canvas) { try { this.light = new Oscillo(canvas); } catch (e) { console.warn('lumière', e.message); } this.over = []; this.sheets = []; this.canvas = canvas; this.crew = []; this.waited = new Set(); this.queue = []; this.huds = new Map(); this.beat = 0; this.lag = 3; this.grip = 1; this.presence = new Presence(); this.at_ = 0; this.per = 1; this.calm = 0; this.waits = []; this.run = 0; this.count = 0; this.ms = +localStorage.getItem('calcul') || 0; }
  // One more thread. Each one holds the whole track and draws whole pictures: the strokes are the same whoever works them out.
  hire() {
    const h = { worker: new Worker(new URL('./beam-worker.js', import.meta.url), { type: 'module' }), idle: false }; this.crew.push(h);
    h.worker.onmessage = ({ data: m }) => { if (m.ready) { if (m.run !== this.run) return; this.painter?.road(m.road); h.idle = true; this.waited.delete(h); if (!this.waited.size) this.ready?.(); return; } h.idle = true; if (m.run !== this.run || m.n <= (this.last?.n || 0)) return; this.arrive(m); this.ms += (m.ms - this.ms) * (this.ms ? .05 : 1); }; // a picture overtaken by a newer one is of no use
    h.worker.onerror = e => { h.idle = true; this.waited.delete(h); if (!this.waited.size) this.ready?.(); console.error('traits', e.message); }; this.brief(h);
  }
  brief(h) { h.idle = false; if (this.track) { this.waited.add(h); h.worker.postMessage({ ...this.track, run: this.run }); this.painter.join(h.worker); } if (this.w) h.worker.postMessage({ t: 'glass', glass: screenGlass(this.w, this.h) }); }
  get wanted() { return this.fresh ? MOST : Math.max(1, Math.min(MOST, Math.ceil((this.ms || 14) / 13))); } // one picture every sixtieth of a second, with a little to spare
  prepare(r) { this.of = r; return new Promise(y => { this.ready = y; this.race(r); }); } // the track's edges are found once, before the start: they must not eat the first second
  race(r) { this.decor = r.decor; this.last = null; this.eye = this.flow = null; this.grip = 1; this.presence = new Presence(); this.fresh = true; this.lag = 3; this.waits.length = 0; this.queue.length = 0; this.huds.clear(); this.waited.clear(); this.run++; this.pace = 16; this.late = false; const decor = { ...r.decor.pack(), helped: true }; this.painter = peintre(r.decor, decor, r.outline); this.track = { t: 'track', warm: { ...PAGE, far: reach(r.decor.air), guides: false, around: false, zoom: 1 }, decor, outline: r.outline, guides: r.guides, pods: r.pods, fleet: r.fleet, around: r.around, troupe: r.troupe }; for (const h of this.crew) this.brief(h); while (this.crew.length < this.wanted) this.hire(); /* the grid is the heaviest place, and its code still cold: every hand at once */ this.fresh = false; if (this.ms) localStorage.setItem('calcul', this.ms.toFixed(1)); }
  draw(view, count, w, h, aids, fx, echo) { this.ask(view, count, w, h, aids, fx, echo); this.show(w, h); }
  // One more moment of the race to work out. echo: { to: a Sosci, lines, sheets }, when the same strokes also go to sosci. What the threads must agree on travels with each picture: as they take turns, one that saw things its own way would make the scenery shake.
  ask(view, count, w, h, aids, fx, echo) {
    if (w < 40 || h < 40) return; w = 800; h = 600; if (this.w !== w || this.h !== h) { this.w = w; this.h = h; for (const c of this.crew) c.worker.postMessage({ t: 'glass', glass: screenGlass(w, h) }); }
    this.beat++; this.huds.set(this.beat, this.over_ ??= { lines: this.over, sheets: this.sheets }); const eye = [view[9], view[10], view[11]], was = this.eye || eye, far_ = echo ? 1 : Math.max(1, Math.round(this.per)), way = eye.map((v, k) => v - was[k]), jump = Math.hypot(...way) > 70, flow = this.flow = !this.flow || jump ? (jump ? [0, 0, 0] : way) : this.flow.map((v, k) => v + (way[k] - v) * .1), move = flow.map(v => v * far_); /* the way made between two pictures as they are seen */ this.eye = eye;
    if (this.count > 90 && this.crew.length < this.wanted) this.hire(); if (view !== this.viewed) { this.viewed = view; this.moment = view.step ?? (this.moment || 0) + 1; } /* which step of the race this is, counted even when no thread is free to draw it */ if (view === this.sent && performance.now() - this.sentAt < 200) return; /* at 120 pictures a second two show the same step: it is drawn once */ const free = this.crew.find(c => c.idle); if (!free) return; free.idle = false; if (echo && free.gate !== echo.to) { free.gate = echo.to; echo.to.gate(free.worker); } if (echo && echo.to.of !== this.of) { echo.to.of = this.of; echo.to.fresh(); }
    this.sent = view; this.sentAt = performance.now(); (this.moments ??= new Map()).set(this.beat, [this.moment, view]);
    free.worker.postMessage({ t: 'frame', screen: true, run: this.run, n: this.beat, seq: ++this.count, scope: echo && { hud: echo.lines, sheets: echo.sheets, terms: echo.to.terms }, view, count, fx, scene: { shown: this.decor.shown, moved: this.decor.moved }, options: { laserRoadSpacing: Number(document.getElementById("laser-road-spacing")?.value)||200, laserGate: roadpods() && (document.getElementById("laser-porte")?.checked ?? false), laserRelief: roadpods() && (document.getElementById("laser-relief")?.checked ?? false), laserCrest: roadpods() && (document.getElementById("laser-crete")?.checked ?? false), laser: slim(), laserRoadOnly: roadpods(), around: fx?.around, far: reach(this.decor.air), zoom: w / h > 4 / 3 ? 4 / 3 / (w / h) : 1, guides: aids, ...PAGE, ...(roadpods() ? { ...LASER, pace: Math.hypot(...flow) * 1000 / Math.max(4, this.pace) /* units a second */ } : {}), beat: this.beat, grip: this.grip, move } }); // the engine's angle is for a 4:3 screen: wider windows show more on the sides
  }
  // One refresh of the screen.
  show(w, h) {
    if (w < 40 || h < 40) return; const now = performance.now(), gap = now - (this.tick || now); this.tick = now; if (gap < 200) this.pace += (gap - this.pace) * .03; if (this.pace > 22) this.late = true; // under 45 pictures a second: never paint the same strokes twice, the graphics chip has enough to do. The light fades with the clock, so it stays as bright
    this.present(); if (this.light && this.last && (!this.late || this.seen !== this.last)) this.glow(w, h);
  }
  // Several threads finish in any order and at any speed. Each picture has its beat, that of the refresh that asked for it, and is shown a fixed number of beats later: time then runs evenly, never twice, never backwards.
  arrive(m) {
    [m.moment, m.view] = this.moments?.get(m.n) || []; if (this.moments) for (const k of this.moments.keys()) { if (k >= m.n - 12) break; this.moments.delete(k); }
    const W = this.waits; W.push(this.beat + 1 - m.n); if (W.length > 150) W.shift(); if (W.length > 40 && !(this.calm = (this.calm + 1) % 20)) { const late = l => W.reduce((a, w) => a + (w > l ? 1 : 0), 0) / W.length; if (this.lag < 3 && late(this.lag) > .04) { this.lag++; W.length = 0; } else if (this.lag > 1 && late(this.lag - 1) < .008) { this.lag--; W.length = 0; } } // the wait suits nearly all pictures, not the slowest one: hands on the controls feel every beat of it
    if (m.long) this.grip = hold(this.grip, m.long, PAGE.room); const Q = this.queue; let i = Q.length; while (i && Q[i - 1].n > m.n) i--; Q.splice(i, 0, m); if (!this.last) this.present();
  }
  present() { // the moment to show goes on by even steps; the small tremors between the clock of the race and that of the screen are not followed
    const Q = this.queue, due = this.beat - this.lag, gone = this.beat - (this.told ?? this.beat); this.told = this.beat; if (gone < 9) this.per += (gone - this.per) * .05; let at = this.at_ + Math.max(1, Math.round(this.per)); if (Math.abs(at - due) > 1) at = due; let m = null; while (Q.length && (Q[0].n <= at || !this.last && !m)) m = Q.shift(); this.at_ = at; if (!m) return; this.last = m; for (const k of this.huds.keys()) if (k < m.n) this.huds.delete(k); if (!this.light) this.paint();
  }
  // The scene and the display in one light, as sosci receives them.
  glow(w, h) {
    const d = devicePixelRatio || 1, now = performance.now(), dt = Math.min(.1, (now - (this.at || now - 16)) / 1000), L = this.light; this.at = now; L.size(Math.round(w * d), Math.round(h * d)); const hud = this.huds.get(this.last.n) || this.over_ || { lines: this.over, sheets: this.sheets }; /* the display of the same moment */ if (this.seen !== this.last || this.shown !== hud) { if (this.seen !== this.last) this.veil = this.presence.of(this.last.strokes); this.seen = this.last; this.shown = hud; this.lines = behind(this.last.strokes.map((s, i) => ({ p: s.p, c: rgb(s), i: light(s) * this.veil[i] })), hud.sheets).concat(hud.lines); } L.paint(this.lines, dt);
  }
  display(lines, sheets) { this.over = lines; this.sheets = sheets; this.over_ = { lines, sheets }; }
  paint() {
    if (!this.last) return;
    const c = this.canvas, d = devicePixelRatio || 1, w = Math.round(this.w * d), h = Math.round(this.h * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'), k = w / 2; g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = 'round';
    for (const s of [...this.last.strokes].sort((a, b) => b.d - a.d)) { const pod = s.group.startsWith('pod/'), glow = s.group === 'fx', back = s.group === 'loin'; g.strokeStyle = COLOR(s); g.globalAlpha = pod ? s.e ?? 1 : s.intensity; g.lineWidth = d * (glow ? 1 + 1.1 * s.intensity : back ? 1 : pod ? 1.1 + 1.1 / (1 + (s.d || 0) / 40) : 1.05 + 1.9 / (1 + (s.d || 0) / 420)); g.beginPath(); s.p.forEach(([x, y], i) => i ? g.lineTo(k + x * k, h / 2 - y * k) : g.moveTo(k + x * k, h / 2 - y * k)); g.stroke(); } g.globalAlpha = 1; // near lines are thicker and brighter
  }
}
