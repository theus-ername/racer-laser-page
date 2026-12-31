// The display of the laser, and of the laser only: a bar for the boost with its ball, and an engine when it is damaged or about to blow up. Nothing else: each point spent here is taken from the road.
// Same glass as the strokes of the race: x from -1 to 1, y from -.75 to .75. Lines that touch are drawn in one go, without going dark.
// Centreline of the default HTML interface.svg boost gauge, sampled for the laser.
const bar = [[1307,1080],[1350,1080],[1370.319,1077.976],[1407.845,1062.4],[1437.424,1032.845],[1452.98,995.319],[1453,977],[1449.295,948.195],[1438.552,923.156],[1421.335,902.373],[1399.208,886.338],[1373,876.5]]
  .map(([x, y]) => [.96 + (x - 1453) * .4 / 203.5, -.64 + (1080 - y) * .4 / 203.5]);
const BALL = { x: bar.at(-1)[0], y: -.198, r: .036, sides: 8 }, ENGINE = { y: -.48, half: .055, at: [-.92, -.72] };
const distances = [0];
for (let i = 1; i < bar.length; i++) distances.push(distances.at(-1) + Math.hypot(bar[i][0] - bar[i - 1][0], bar[i][1] - bar[i - 1][1]));
const YELLOW = [1, .8, 0], RED = [1, .06, .03], ORANGE = [1, .38, 0], clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
export const HURT = .15, HOT = 20; // after a crash the game gives a craft back with a tenth of damage: that is not news. HOT: what is left of a boost, out of 100, when the engines are about to catch fire
const line = (id, p, c, level) => ({ id: 'jauge/' + id, p, c, i: level, level, gauge: true, priority: 20000, category: 'interface' });
const ball = Array.from({ length: BALL.sides + 1 }, (_, k) => { const a = -Math.PI / 2 + 2 * Math.PI * k / BALL.sides; return [BALL.x + Math.cos(a) * BALL.r, BALL.y + Math.sin(a) * BALL.r]; });
const engine = (x, critical) => {
  const { y, half: r } = ENGINE;
  return critical
    ? [[x - r, y - r], [x + r, y + r], [x, y], [x - r, y + r], [x + r, y - r]]
    : [[x - r, y], [x + r, y]];
};
// How full the bar is, and what it tells: on the way to the speed the boost asks for, charging, ready, then what is left before the engines burn.
export function gauge({ speed, top, status, charge, temp, boosting }) {
  if (boosting) return { fill: clamp(temp / 100), ready: true, hot: temp < HOT };
  if (status === 2) return { fill: 1, ready: true, hot: false };
  return { fill: clamp(status === 1 ? charge : speed / (top * .75 || 1)), ready: false, hot: false, charging: status === 1 };
}
// o: gauge()'s input, and parts: [damage, burning] of the six engine parts, left top middle bottom then right; lost: one bit for each engine part that is gone. now: milliseconds, for what blinks
export function gauges(o, now = 0) {
  if (!o || o.dead) return [];
  const g = gauge(o), beat = now % 320 < 160 ? 1 : .4, out = [], full = g.ready ? RED : YELLOW;
  const length = distances.at(-1), cut = length * g.fill, short = .014;
  const level = (g.hot ? beat : 1) * (g.ready || g.charging ? .95 : .6);
  if (cut <= short) out.push(line('reste', bar, YELLOW, .25));
  else if (length - cut <= short) out.push(line('plein', bar, full, level));
  else {
    const i = distances.findIndex(d => d > cut);
    const t = (cut - distances[i - 1]) / (distances[i] - distances[i - 1]);
    const point = bar[i - 1].map((v, axis) => v + t * (bar[i][axis] - v));
    const rest = cut === distances[i - 1] ? bar.slice(i - 1) : [point, ...bar.slice(i)];
    out.push(line('plein', [...bar.slice(0, i), ...(cut === distances[i - 1] ? [] : [point])], full, level));
    out.push(line('reste', rest, YELLOW, .25));
  }
  out.push(line('bille', ball, full, .95));
  for (const side of [0, 1]) {
    const parts = (o.parts || []).slice(side * 3, side * 3 + 3), worst = Math.max(0, ...parts.map(p => p[0])), burning = parts.some(p => p[1]), soon = g.hot || worst > .9; if (!burning && !soon && worst <= HURT) continue;
    out.push(line('moteur' + side, engine(ENGINE.at[side], burning || soon || worst > .7), burning || soon || worst > .7 ? RED : worst > .4 ? ORANGE : YELLOW, burning || soon ? .7 + .3 * beat : 1));
  }
  return out;
}
// What the race says of one's own craft: S, the places in its state; fx, its row of what drives the effects (rig.c, web_fx).
export const reading = (s, S, fx) => ({ speed: s[S.speed], top: s[S.maxSpeed], status: s[S.boost], charge: s[S.charge], temp: s[S.temp], boosting: !!s[S.boosting], dead: !!s[S.dead], parts: fx ? [0, 1, 2, 3, 4, 5].map(k => [fx[14 + k], !!(fx[8 + k] & 8)]) : [] });
