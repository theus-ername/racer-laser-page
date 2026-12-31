// When to draw the picture of the next sweep. The screen shows 120 pictures a second and the beam goes round 40 times: with a picture taken at any moment, the world moved on by 17 ms, then 33, then 17. Here one picture is taken for each sweep, always the same time before it starts.
export class Beat {
  constructor() { this.reset(); }
  reset() { this.shift = null; this.start = null; this.last = -1e9; this.seen = null; this.frame = 8.3; this.since = 0; }
  // A sweep started: at `audio` on the clock of the sound, heard of at `now` on the clock of the page. The shortest delay is the true gap between both clocks.
  started(audio, now) { const gap = now - audio; this.shift = this.shift === null || Math.abs(gap - this.shift) > 60 ? gap : Math.min(gap, this.shift + .002); this.start = audio; }
  // Is this picture of the screen the one for the next sweep?
  due(now, turn, live) {
    if (this.seen !== null) { const d = now - this.seen; if (d > 2 && d < 60) this.frame += (d - this.frame) * .05; } this.seen = now; this.since++;
    const old = now - this.last, take = start => { this.last = now; this.since = 0; this.aim = start === undefined ? undefined : start - 30; return true; }; // aim: the moment the picture shows, always as long before the start
    if (!live || this.start === null || this.frame > turn * .45 || now - (this.start + this.shift) > 4 * turn) return old >= Math.min(11, turn * .45) && take(); // no output, or a slow screen: as often as useful
    const from = this.start + this.shift, lead = from + turn * Math.ceil((now + 5 - from) / turn) - now; // time left before the next start one can still reach
    if (old < turn * .5) return false; // this sweep has its picture
    const usual = Math.round(turn / this.frame), early = 15 + this.frame, late = 15 - this.frame; // the same number of screen pictures from one to the next, as long as the lead stays within bounds: the two clocks drift apart slowly
    return lead <= early && (this.since >= usual || lead - this.frame < late) && take(now + lead);
  }
}
