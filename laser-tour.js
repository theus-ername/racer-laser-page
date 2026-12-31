// The round of each sweep, one after the other: what was drawn the time before keeps its place, its light and its order. Eight milliseconds of work: in a race it has a thread to itself (laser-planner.js), so that the full picture on the screen stays even.
import { planLaser } from './laser-plan.js';
import { follow } from './suite.js';
export class Rounds {
  constructor() { this.last = null; }
  // o: { points, timing, now }; fresh: nothing of before counts any more
  next(strokes, { points, timing, now, fresh }) {
    if (fresh) this.last = null; const last = this.last, old = last?.path, at = follow(strokes, old);
    strokes.forEach((l, i) => { l.born = at[i] >= 0 ? old[at[i]].born ?? now - 200 : old ? now : now - 200; const up = Math.min(1, .3 + (now - l.born) / 130); l.i = (l.i ?? 1) * up; if (l.level !== undefined) l.level *= up; }); // a line that was not there comes up in a tenth of a second
    const sweep = this.last = planLaser(strokes, points, { ...timing, previous: last?.selected, order: old, pace: last?.step }), data = sweep.out;
    for (const k of [0, data.length - 5]) data.fill(0, k + 2, k + 5);
    sweep.lit = 0; for (let i = 0; i < data.length; i += 5) sweep.lit += Number(data[i + 2] + data[i + 3] + data[i + 4] > 0);
    return sweep;
  }
}
