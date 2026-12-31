// One colour for each family of the beam, track by track: the game's own hue for it, moved only as far as it takes to be told from the others at a glance.
// The road keeps the colours it has (teintes.js), the craft and the effects theirs.
const hsv = c => { const M = Math.max(...c), m = Math.min(...c), d = M - m; let h = 0; if (d > 1e-6) h = M === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : M === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; return [h * 60, M ? d / M : 0, M]; }, rgb = (h, s, v) => [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))); });
export const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }; export const hueOf = c => hsv(c)[0];
const mean = (faces, ink) => { const t = [0, 0, 0]; let n = 0; for (const f of faces) { const c = [ink[f * 4], ink[f * 4 + 1], ink[f * 4 + 2]], [, s, v] = hsv(c), w = .1 + s * v; for (let k = 0; k < 3; k++) t[k] += c[k] * w; n += w; } return n ? t.map(v => v / n) : null; };
const APART = 48;
// roads: colours of the borders along the way; walls, things, ground: faces of each family; far: colours of the horizon
export function families({ ink, roads, walls, things, ground, far }) {
  const taken = [], road = roads.length ? mean(roads.map((_, i) => i), Float32Array.from(roads.flatMap(c => [...c, 1]))) : [.4, .8, 1]; taken.push(hsv(road)[0]);
  const put = (c, own, s, v) => { let h = c ? hsv(c)[1] > .06 ? hsv(c)[0] : own : own; for (let d = 0; d <= 180; d += 4) { const a = [h + d, h - d].map(x => (x + 360) % 360).find(x => taken.every(t => hueGap(t, x) >= APART)); if (a !== undefined) { h = a; break; } } taken.push(h); return rgb(h, s, v); };
  const wall = put(mean(walls, ink), 130, .72, .95), thing = put(mean(things, ink), 45, .55, 1), soil = put(mean(ground, ink), 90, .6, .7), back = far.length ? mean(far.map((_, i) => i), Float32Array.from(far.flatMap(c => [...c, 1]))) : null; return { road, wall, thing, ground: soil, far: put(back, 270, .5, .6), gate: road.map(v => v + (1 - v) * .45) };
}
