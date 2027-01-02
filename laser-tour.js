// The round of each sweep, one after the other: what was drawn the time before keeps its place, its light and its order. Eight milliseconds of work: in a race it has a thread to itself (laser-planner.js), so that the full picture on the screen stays even.
import { planLaser } from './laser-plan.js';
import { follow } from './suite.js';
import { turn } from './xyrgb.js';
// How much shorter the steps of a jump are, for a round that many times longer. Measured on recorded races.
const gentle = r => r < 1.2 ? 1 - (r - 1) * 2.25 : Math.max(.33, .55 - (r - 1.2) * .5);
export class Rounds {
  constructor() { this.last = null; }
  // o: { points, timing, now }; fresh: nothing of before counts any more
  // stretch: how many points the round is given in the end, when that is more than what its lines were chosen for. The same lines, drawn more slowly: mirrors follow better, and the picture comes round less often.
  next(strokes, { points, timing, now, fresh, stretch = 0 }) {
    if (fresh) this.last = null; const last = this.last, old = last?.path, at = follow(strokes, old);
    strokes.forEach((l, i) => { l.born = at[i] >= 0 ? old[at[i]].born ?? now - 200 : old ? now : now - 200; const up = Math.min(1, .3 + (now - l.born) / 130); l.i = (l.i ?? 1) * up; if (l.level !== undefined) l.level *= up; }); // a line that was not there comes up in a tenth of a second
    let sweep = planLaser(strokes, points, { ...timing, previous: last?.selected, order: old, pace: last?.planned }); const planned = sweep.step;
    if (stretch > points) { const slow = turn(sweep.selected, stretch, { ...timing, corner: stretch > points * 1.1 ? Math.min(1, timing.corner) : timing.corner, jump: timing.jump && timing.jump * gentle(stretch / points) /* the jumps have their share of the time won: a mirror thrown less hard is at rest when the light comes on */, order: sweep.path, pace: last?.out.length === stretch * 5 ? last.step : undefined }); if (slow.lines === sweep.lines) sweep = { ...sweep, ...slow, offered: sweep.offered }; }
    sweep.planned = planned; this.last = sweep; const data = sweep.out;
    for (const k of [0, data.length - 5]) data.fill(0, k + 2, k + 5);
    sweep.lit = 0; for (let i = 0; i < data.length; i += 5) sweep.lit += Number(data[i + 2] + data[i + 3] + data[i + 4] > 0);
    return sweep;
  }
}
