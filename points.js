// The four fires in loose points of light, where flammes.js draws them in outlines: the jets and their boost, an engine on fire, the side flame, the ball of an explosion. Same places, same sizes, same colours and same dials
// as the outlines, so one can go from one to the other; how many points and how large they are has its own pair of dials (SET.grains). Every point is a formula of the clock: nothing is kept from one picture to the next.
// dots(x, colour, brightness, rank, craft, order, size): order says which go first when there is room for fewer.
import { clamp, hash, noise, mix, hue, TAU } from './outils.js'; import { five } from './flammes.js'; import { SET } from './reglages.js';
const at3 = (x, a, i, b, j, c, k) => [x[0] + a[0] * i + b[0] * j + c[0] * k, x[1] + a[1] * i + b[1] * j + c[1] * k, x[2] + a[2] * i + b[2] * j + c[2] * k];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const burn = (C, u) => u < .35 ? mix(C.coeur, C.feu, u / .35) : u < .6 ? C.feu : mix(C.feu, C.sombre, (u - .6) / .4); // white hot, then the colour of the fire, then dark
// A jet: points that leave the rim, close in on the axis and go out. In boost they are more, faster, and a bright thread runs down the middle. Same length as the outline (flammes.js, jet).
export function jet(dots, C, x, M, [, , , rx, rz, tx, tz, L, , , tail = 1], T, B, t, k, rich, u = 0, on = -1) {
  const F_ = SET.flammes, G = SET.boost, N = SET.grains, b = Math.min(1, B), reach = G.depart + (G.fin - G.depart) * u, ink = B > 0 ? hue(C.boost, C.boostfin, u) : C.boost, glow = F_.intensite * (1 - b) + G.intensite * b, long = L * (F_.taille * (1 - b) + G.taille * b) * (T * 1.15 * (1 - b) + 3.85 * tail * reach * b * (1 + .25 * Math.max(0, B - 1))), pace = F_.vitesse * (1 - b) + G.vitesse * b, wide = F_.largeur, [R, F, U] = M;
  if (long < .05 || !N.taille) return; const n = Math.round((rich >= .8 ? 30 + 20 * T + 40 * b : rich > .3 ? 10 + 10 * b : 3) * N.taux);
  for (let q = 0; q < n; q++) {
    const heart = b > .3 && q % 4 === 3, go = t * pace * (2.1 + 1.5 * hash(q * 2.3 + k) + 1.3 * b) * (heart ? 1.35 : 1) + hash(q * 3.1 + k), turn = Math.floor(go), v = go - turn, a = hash(turn * 1.3 + q * 7.7 + k) * TAU, away = heart ? .2 : .86 + .26 * hash(turn * 2.9 + q) /* around the cone of the nozzle, not inside it */, h = .04 + v * (heart ? 1.1 : .75 + .35 * hash(turn * 4.1 + q)), r = away * (1 + (tx - 1) * Math.min(1, h)) * wide, z = away * (1 + (tz - 1) * Math.min(1, h)) * wide, wag = .12 * h * rx * noise(t * 13 + h * 4, k + q % 5);
    dots(at3(x, R, Math.cos(a) * rx * r + wag, F, -long * h, U, Math.sin(a) * rz * z), heart ? mix(C.lueur, ink, b * (.3 + .5 * u)) : mix(mix(C.lueur, C.propulsion, Math.min(1, v * 3)), ink, b), (.6 + .4 * Math.max(T, b)) * (1 - v) ** .55 * glow, q < n * .4 ? 0 : 1, on, (q * .618) % 1, (3.2 - 1.5 * v) * N.taille);
  }
}
// The balls of fire of flammes.js (`ball`), filled with points instead of flecks and edges: same middle, same axis, same width and length, same turn and slide. n: how many points in this one.
export function ball(dots, C, x, axis, r, h, spin, slide, bright, n, k, glow, on, size) {
  const A = unit(cross(axis, Math.abs(axis[2]) > .9 ? [1, 0, 0] : [0, 0, 1])), E = cross(axis, A); for (let j = 0; j < n; j++) { const v = ((hash(k + j * 1.93) + slide) % 1 + 1) % 1, a = hash(k + j * 3.71 + 5) * TAU + spin, z = Math.cos(v * Math.PI), s = Math.sin(v * Math.PI), w = Math.sqrt(.25 + .75 * hash(k + j * 5.37 + 9)) /* most of them near its skin */, fade = Math.min(1, s * 1.5), u = clamp(1.15 - bright); if (fade < .08) continue;
    dots(at3(x, A, Math.cos(a) * s * r * w, E, Math.sin(a) * s * r * w, axis, z * h), burn(C, clamp(u + .25 * (hash(k + j * 2.3 + 3) - .5))), clamp((.35 + bright) * fade * 1.25) * clamp(bright * 6) * glow, j < n * .4 ? 0 : 1, on, (j * .618) % 1, (2.9 - 1.3 * u) * size); }
}
// An engine on fire, or the side flame. The same arguments as in flammes.js give the same fire.
export function blaze(dots, C, x, way, heat, t, k, rich, size = 1, reach = 20, dial = SET.feu, on = -1) {
  const N = SET.grains; if (!dial.taille || !(dial.intensite > 0) || !N.taille) return; const n = Math.round((26 + 110 * heat) * Math.min(1.3, rich) * Math.min(1.15, .5 + .6 * size * dial.taille) * N.taux / 4); t *= dial.vitesse; size *= dial.taille; reach *= .4 + .6 * dial.taille;
  five(t + k * .37, 3, 1e3, (p, a, i) => ball(dots, C, at3(x, way, p * reach * (.5 + .5 * heat), way, 0, way, 0), way, (1 + 2 * p * p) * size * (.6 + .4 * heat), (10 - 5 * p * p) * size * .42 * (.5 + .5 * heat), t * 4 + i * 2.1, t * .9 + i * .37, a * (1.25 - p) * heat, n, k + i * 7, dial.intensite, on, N.taille), () => 1);
}
// The ball of an explosion: its small column, and the great one of the strong ones. The flash and the ring along the ground are still those of flammes.js.
export function explode(dots, C, x, age, power, k, rich, up = [0, 0, 1]) {
  const E_ = SET.explosions, N = SET.grains, s = Math.cbrt(power) * E_.taille, n = (40 + 170 * Math.min(1, power)) * Math.min(1, .3 + rich) * N.taux / 5; if (!s || !(E_.intensite > 0) || !N.taille) return; age *= Math.max(.2, E_.vitesse); const front = age * 4 / 3, seen = t => clamp(t > front ? 1 - (t - front) * 4 : 1 - (front - t) * 2);
  for (const [scale, life] of power > .3 ? [[1, 2], [3, 2.2]] : [[1.4, 2]]) { const q = scale * s; five(age, 3, life, (t, a, i) => ball(dots, C, at3(x, up, 10 * q * t, up, 0, up, 0), up, (1 + 4 * t * t) * q, (10 - 5 * t * t) * q * .5, age * 6 + i * 1.3 + scale, age * 1.4 + i * .3, Math.min(1, a * 1.5) * (1.3 - t), Math.round(n * (scale === 1 ? .35 : .75)), k + i * 11 + scale, E_.intensite, -1, N.taille), seen); }
}
