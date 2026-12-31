// Polygon view of the simulation: the game's visible scene, one flat colour per face taken from its paint and textures, its sharp folds, and the craft. Reads what the engine computed; decides nothing.
import { skyline } from './horizon.js';
import { posed, ROW, LOST, GONE } from './rig.js';
import * as THREE from 'three';
import { LineSegments2 } from './vendor/lines/LineSegments2.js';
import { LineSegmentsGeometry } from './vendor/lines/LineSegmentsGeometry.js';
import { LineMaterial } from './vendor/lines/LineMaterial.js';
import { findEdges } from './contours.js'; import { flick } from './effects.js'; import { stand } from './figurants.js';

const COLORS = { ground: 0x0e1114 };

class Wires { // many short coloured lines rewritten at every picture, in one buffer
  constructor(parent, room, width) { this.room = room; this.g = new LineSegmentsGeometry().setPositions(new Float32Array(room * 6)); this.g.setColors(new Float32Array(room * 6)); this.o = new LineSegments2(this.g, new LineMaterial({ vertexColors: true, linewidth: width, fog: false, depthWrite: false })); this.o.frustumCulled = false; this.o.renderOrder = 5; parent.add(this.o); this.c = new THREE.Color(); }
  put(lines, move) { const p = this.g.attributes.instanceStart.data, q = this.g.attributes.instanceColorStart.data; let n = 0; for (const l of lines) { const c = this.c.setRGB(...l.c, THREE.SRGBColorSpace), w = .45 + .55 * l.w, d = move?.(l) || [0, 0, 0]; for (let i = 1; i < l.p.length && n < this.room; i++, n++) { const a = l.p[i - 1], b = l.p[i], k = n * 6; for (let j = 0; j < 3; j++) { p.array[k + j] = a[j] + d[j]; p.array[k + 3 + j] = b[j] + d[j]; } q.array[k] = q.array[k + 3] = c.r * w; q.array[k + 1] = q.array[k + 4] = c.g * w; q.array[k + 2] = q.array[k + 5] = c.b * w; } } p.needsUpdate = q.needsUpdate = true; this.g.instanceCount = n; this.o.visible = n > 0; }
}
export class Scene3D {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(COLORS.ground); this.scene.fog = new THREE.Fog(COLORS.ground, 500, 2600);
    this.camera = new THREE.PerspectiveCamera(); this.camera.matrixAutoUpdate = false;
    this.track = new THREE.Group(); this.pods = []; this.scene.add(this.track);
    this.mask = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); // hides the lines behind solid ground
    this.veil = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: .45, depthWrite: false }); this.folds = new LineMaterial({ vertexColors: true, linewidth: 1, fog: true });
    for (let i = 0; i < 12; i++) { const pod = new THREE.Group(); pod.matrixAutoUpdate = false; pod.visible = false; this.pods.push(pod); this.scene.add(pod); }
    this.fx = new Wires(this.scene, 5000, 2); this.land = new Wires(this.scene, 5000, 1.4); this.heaven = new THREE.Group(); this.heaven.matrixAutoUpdate = false; this.scene.add(this.heaven); this.sky = new Wires(this.heaven, 1400, 1.4); this.bits = new Map(); this.folk = new Wires(this.scene, 9000, 1.5);
    this.shell = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }); this.wire = new LineMaterial({ vertexColors: true, linewidth: 1.8 });
    this.m = [new THREE.Matrix4(), new THREE.Matrix4()]; this.q = [new THREE.Quaternion(), new THREE.Quaternion()]; this.v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1), new THREE.Vector3()];
  }
  setTrack(decor, pods, fleet) { // one object per piece of scenery: the engine hides, shows and moves them one by one
    this.track.traverse(o => o.geometry?.dispose()); this.track.clear(); this.decor = decor; this.setPods(pods, fleet); const { tris, ink, air } = decor, tone = new Float32Array(tris.length), c = new THREE.Color(), lines = decor.pieces.map(() => [[], []]);
    for (let i = 0; i < tris.length / 9; i++) { c.setRGB(ink[i * 4], ink[i * 4 + 1], ink[i * 4 + 2], THREE.SRGBColorSpace); for (let k = 0; k < 3; k++) { tone[i * 9 + k * 3] = c.r; tone[i * 9 + k * 3 + 1] = c.g; tone[i * 9 + k * 3 + 2] = c.b; } }
    for (const e of findEdges(tris, decor).edges) if (e.border || e.tint > .3 || e.fold > (e.ground ? 17 : 32)) { const l = lines[e.o1], q = c.setRGB(...e.c, THREE.SRGBColorSpace).offsetHSL(0, .05, .12).toArray(); l[0].push(...e.A, ...e.B); l[1].push(...q, ...q); }
    this.parts = decor.pieces.map((p, i) => { const o = new THREE.Group(), g = new THREE.BufferGeometry(), a = p.first * 9, b = a + p.count * 9; o.matrixAutoUpdate = false; g.setAttribute('position', new THREE.BufferAttribute(tris.subarray(a, b), 3)); g.setAttribute('color', new THREE.BufferAttribute(tone.subarray(a, b), 3)); g.computeBoundingSphere(); o.add(new THREE.Mesh(g, p.clear ? this.veil : this.mask)); if (lines[i][0].length && !p.clear) { const l = new LineSegmentsGeometry().setPositions(lines[i][0]); l.setColors(lines[i][1]); const own = p.fragile ? new LineMaterial({ color: 0xffffff, linewidth: 2.2, fog: false }) : null; if (own) o.hot = own; o.add(new LineSegments2(l, own || this.folds)); } this.track.add(o); return o; });
    const tint = v => new THREE.Color().setRGB(...v, THREE.SRGBColorSpace), sky = air.fog ? tint(air.fog) : air.sky ? tint(air.sky) : new THREE.Color(0x0b1016); this.scene.background = air.sky ? tint(air.sky) : sky; this.far = Math.max(6000, air.far * 1.3); this.scene.fog = new THREE.Fog(sky, this.far * .12, this.far);
  }
  setPods(rows, { models, skins }) { // the models as they are: coloured lines, and their hiding faces in the tone of the ground
    this.pods.forEach((pod, i) => { pod.traverse(o => o.geometry?.dispose()); pod.clear(); const m = pod.model = models[skins[Math.max(0, rows[i * 8])] ?? 0], g = new THREE.BufferGeometry(), at = [], ink = []; g.setAttribute('position', new THREE.BufferAttribute(m.tris.slice(), 3)); const coat = new Float32Array(m.tris.length); for (let f = 0; f < m.tris.length / 9; f++) { const t = m.tris, o = f * 9, u = [t[o + 3] - t[o], t[o + 4] - t[o + 1], t[o + 5] - t[o + 2]], v = [t[o + 6] - t[o], t[o + 7] - t[o + 1], t[o + 8] - t[o + 2]], z = Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) || 1), c = new THREE.Color().setRGB(...m.skin.slice(f * 3, f * 3 + 3), THREE.SRGBColorSpace).multiplyScalar(.28 + .4 * z).toArray(); for (let k = 0; k < 3; k++) coat.set(c, o + k * 3); } g.setAttribute('color', new THREE.BufferAttribute(coat, 3)); for (const r of m.runs) { const c = new THREE.Color().setRGB(...r.c, THREE.SRGBColorSpace).toArray(); for (let k = 1; k < r.p.length; k++) { at.push(...r.p[k - 1], ...r.p[k]); ink.push(...c, ...c); } }
      const l = new LineSegmentsGeometry().setPositions(at); l.setColors(ink); pod.add(new THREE.Mesh(g, this.shell), new LineSegments2(l, this.wire)); pod.children.forEach(o => o.frustumCulled = false); }); }
  syncTrack() {
    const { shown, moved } = this.decor; this.parts.forEach((o, i) => { o.visible = !!shown[i]; }); for (const { i, m } of moved) { this.parts[i].matrix.fromArray(m); this.parts[i].matrixWorldNeedsUpdate = true; }
  }
  // engine rows (right, forward, up, position) at offset o; a camera looks along -Z with Y up, a pod keeps the engine axes
  matrix(out, d, o, camera) {
    const [a, b, c] = camera ? [0, 6, 3] : [0, 3, 6], s = camera ? -1 : 1;
    return out.set(d[o + a], d[o + b], s * d[o + c], d[o + 9], d[o + a + 1], d[o + b + 1], s * d[o + c + 1], d[o + 10], d[o + a + 2], d[o + b + 2], s * d[o + c + 2], d[o + 11], 0, 0, 0, 1);
  }
  pose(target, prev, next, o, alpha, camera) { // between two simulation frames, except across a teleport
    const [m0, m1] = this.m, [q0, q1] = this.q, [p0, p1, one, scale] = this.v;
    this.matrix(m0, prev, o, camera).decompose(p0, q0, scale); this.matrix(m1, next, o, camera).decompose(p1, q1, scale);
    if (p0.distanceTo(p1) > 60) { p0.copy(p1); q0.copy(q1); }
    target.compose(p0.lerp(p1, alpha), q0.slerp(q1, alpha), one);
  }
  setAround(a, cut) { this.around = a; this.cut = cut; this.rungs = null; /* worked out when this view is first shown */ this.sky.put(a.sky.map(l => ({ ...l, p: l.p.map(d => d.map(v => v * 3e4)) }))); }
  effects(fx, prev, next, alpha, mine) { // lines of the simulation's last frame, carried along with each craft as it is shown between two frames
    const back = Array.from({ length: 12 }, (_, i) => { const o = 16 + i * 12 + 9, d = [0, 1, 2].map(k => prev[o + k] - next[o + k]); return Math.hypot(...d) > 60 ? [0, 0, 0] : d.map(v => v * (1 - alpha)); }); this.fx.put((fx?.lines || []).filter(l => !(l.on === 0 && mine)).map(l => l.p.length > 1 ? l : { ...l, p: [l.p[0], [l.p[0][0], l.p[0][1], l.p[0][2] + .05]] }), l => l.on >= 0 ? back[l.on] : null);
    if (fx?.beat !== undefined) this.parts?.forEach((o, i) => { if (o.hot && o.visible) o.hot.color.setRGB(...flick(fx.beat, i, 1), THREE.SRGBColorSpace); });
    this.pods.forEach((p, i) => { const f = fx?.flash?.[i] || 0, l = p.children[1]; if (!l) return; const b = l.geometry.attributes.instanceColorStart.data; if (f) { p.ink ??= b.array.slice(); if (f < .22) p.visible = false; const c = this.fx.c; for (let k = 0; k < b.array.length; k += 6) { c.setRGB(...flick(fx.beat, (k / 18 | 0) + i * 40, 1), THREE.SRGBColorSpace); for (const h of [0, 3]) b.array.set([c.r, c.g, c.b], k + h); } b.needsUpdate = true; } else if (p.ink) { b.array.set(p.ink); p.ink = null; b.needsUpdate = true; } });
    this.people(fx?.crowd, [next[9], next[10], next[11]]);
    const here = new Set(), e = [next[9], next[10], next[11]]; for (const b of fx?.debris || []) { here.add(b.id); let o = this.bits.get(b.id); if (!o || o.runs !== b.runs) { if (o) this.drop(b.id); o = new THREE.Group(); o.runs = b.runs; o.matrixAutoUpdate = false; const g = new THREE.BufferGeometry(), c = new THREE.Color(); g.setAttribute('position', new THREE.BufferAttribute(b.tris.slice(), 3)); const tone = new Float32Array(b.tris.length); for (let f = 0; f < b.tris.length / 9; f++) { c.setRGB(...b.skin.slice(f * 3, f * 3 + 3), THREE.SRGBColorSpace).multiplyScalar(.34 + .3 * ((f * 7 % 5) / 5)); for (let k = 0; k < 3; k++) tone.set([c.r, c.g, c.b], f * 9 + k * 3); } g.setAttribute('color', new THREE.BufferAttribute(tone, 3)); const at = [], ink = []; for (const r of b.runs) { c.setRGB(...r.c, THREE.SRGBColorSpace); for (let k = 1; k < r.p.length; k++) { at.push(...r.p[k - 1], ...r.p[k]); ink.push(c.r, c.g, c.b, c.r, c.g, c.b); } } const l = new LineSegmentsGeometry().setPositions(at); l.setColors(ink); o.add(new THREE.Mesh(g, this.shell), new LineSegments2(l, this.wire)); o.children.forEach(q => q.frustumCulled = false); this.bits.set(b.id, o); this.scene.add(o); } this.matrix(o.matrix, b.m, 0, false); o.matrixWorldNeedsUpdate = true; }
    for (const id of [...this.bits.keys()]) if (!here.has(id)) this.drop(id);
    const show = this.around && fx?.around; this.heaven.visible = !!show; if (show) { const A = this.around; this.heaven.matrix.makeTranslation(...e); this.heaven.matrixWorldNeedsUpdate = true; this.land.put([...skyline(A, e).far, ...this.crossings(e)]); } else this.land.put(this.crossings(e));
  }
  // The people at the arrival (arrivee.js), all in one mesh rewritten at every picture: their own faces and colours, and their lines.
  people(crowd, e) {
    const M = this.troupe?.models, ROOM = 26000, FAR = 900; if (!M || !crowd?.length) { if (this.herd) this.herd.visible = false; this.folk.put([]); return; } if (!this.herd) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(ROOM * 9), 3).setUsage(THREE.DynamicDrawUsage)); this.herd = new THREE.Mesh(g, this.shell); this.herd.frustumCulled = false; this.scene.add(this.herd); }
    const P = this.herd.geometry.attributes.position, K = this.herd.geometry.attributes.color, lines = [], c = this.fx.c; let n = 0; for (const [d, a] of crowd.map(a => [Math.hypot(a.x[0] - e[0], a.x[1] - e[1], a.x[2] - e[2]), a]).filter(q => q[0] < FAR).sort((p, q) => p[0] - q[0])) {
      const m = M[a.k]; if (!m || n + m.n > ROOM * 3) continue; const S = stand(m, a), T = S.all(this.corners_?.length === m.n * 3 ? this.corners_ : null); this.corners_ = T; P.array.set(T, n * 3); m.coat ??= (() => { const o = new Float32Array(m.n * 3), t = m.rest; for (let f = 0; f < m.n / 3; f++) { const i = f * 9, u = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], v = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]], z = Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) || 1); c.setRGB(...m.skin.slice(f * 3, f * 3 + 3), THREE.SRGBColorSpace).multiplyScalar(.3 + .45 * z); for (let q = 0; q < 3; q++) o.set([c.r, c.g, c.b], i + q * 3); } return o; })(); K.array.set(m.coat, n * 3); n += m.n;
      if (d < 160) for (const r of m.near.slice(0, d < 60 ? 30 : 14)) lines.push({ p: r.i.map(i => S.corner(i)), c: r.c, w: .8 }); } this.herd.geometry.setDrawRange(0, n); P.needsUpdate = K.needsUpdate = true; this.herd.visible = n > 0; this.folk.put(lines);
  }
  crossings(e) { // the lines across the road, fewer and fewer with distance
    return (this.rungs ??= this.cut?.() || []).flatMap(s => { const far = Math.hypot(...s.x.map((v, k) => v - e[k])), reach = Math.min(3000, (s.ring ? 520 : 300) * 1.5 ** s.rank); return far > reach ? [] : s.parts.filter(q => q.own.every(p => this.decor.shown[p])).map(q => ({ p: q.p, c: q.c[0].map(v => Math.min(1, .3 + v)), w: .6 * Math.min(1, 3 * (1 - far / reach)) })); });
  }
  drop(id) { const o = this.bits.get(id); o.traverse(q => q.geometry?.dispose()); this.scene.remove(o); this.bits.delete(id); }
  bend(pod, prev, next, o, alpha) { // every piece where the engine has it, between two simulation frames
    const row = next.slice(o, o + ROW); if (prev.length === next.length) for (let k = 0; k < ROW; k++) if (Math.abs(prev[o + k] - row[k]) < 3) row[k] = prev[o + k] + (row[k] - prev[o + k]) * alpha;
    const s = posed(pod.model, row, o === 160 && next[14] === -7), [skin, lines] = pod.children; skin.geometry.attributes.position.array.set(s.tris); skin.geometry.attributes.position.needsUpdate = true;
    const b = lines.geometry.attributes.instanceStart.data; let k = 0; for (const r of s.runs) for (let i = 1; i < r.p.length; i++) { b.array.set(r.p[i - 1], k); b.array.set(r.off ? r.p[i - 1] : r.p[i], k + 3); k += 6; } b.needsUpdate = true;
  }
  render(prev, next, alpha, count, width, height, fx) {
    const r = this.renderer, ratio = Math.min(devicePixelRatio || 1, 2);
    if (this.w !== width || this.h !== height || this.r !== ratio) { r.setPixelRatio(ratio); r.setSize(width, height, false); this.w = width; this.h = height; this.r = ratio; }
    // the engine's angle is horizontal, on a 4:3 screen: wider windows show more on the sides, never less in height
    const cam = this.camera, half = Math.tan(next[12] * Math.PI / 360), aspect = width / height;
    cam.fov = 2 * Math.atan(aspect > 4 / 3 ? half * .75 : half / aspect) * 180 / Math.PI; cam.aspect = aspect; cam.near = next[13] < .1 ? .03 : 1; cam.far = fx?.around ? 4e4 : this.far; cam.updateProjectionMatrix();
    this.pose(cam.matrix, prev, next, 0, alpha, true); cam.updateMatrixWorld(true);
    this.pods.forEach((p, i) => { p.visible = i < count && !(i === 0 && next[15]) && !(next[160 + i * ROW + LOST] & GONE); if (p.visible) { this.pose(p.matrix, prev, next, 16 + i * 12, alpha, false); p.matrixWorldNeedsUpdate = true; if (next.length > 160 && p.children.length) this.bend(p, prev, next, 160 + i * ROW, alpha); } });
    this.syncTrack(); this.effects(fx, prev, next, alpha, next[15]);
    r.render(this.scene, cam);
  }
}
