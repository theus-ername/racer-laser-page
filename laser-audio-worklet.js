registerProcessor('laser-audio', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.at = 0;
    this.port.onmessage = ({ data }) => {
      this.next = data;
      if (!data) this.active = null;
      this.expires = currentFrame + sampleRate * Math.max(.25, data ? 2 * data.points.length / 5 / data.pps : 0);
    };
  }
  process(_, [out]) {
    for (let i = 0; i < out[0].length; i++) {
      if (!this.active || this.at >= this.active.points.length) {
        this.active = currentFrame + i < this.expires ? this.next || this.active : null;
        this.next = null;
        this.at = 0;
        if (this.active) this.port.postMessage((currentFrame + i) / sampleRate); // a sweep starts now: the page draws the next picture for the start after this one
      }
      if (!this.active) continue;
      const { points, pps, continuous } = this.active;
      const at = this.at;
      const next = Math.min(at + 5, points.length - 5);
      const phase = continuous ? (this.phase % sampleRate) / sampleRate : 0;
      out[0][i] = points[at] + (points[next] - points[at]) * phase;
      out[1][i] = points[at + 1] + (points[next + 1] - points[at + 1]) * phase;
      const draw = !continuous || (points[at + 2] + points[at + 3] + points[at + 4] > 0
        && points[next + 2] + points[next + 3] + points[next + 4] > 0);
      if (draw) for (let c = 2; c < 5; c++) {
        out[c][i] = points[at + c] + (points[next + c] - points[at + c]) * phase;
      }
      // Carry the fractional remainder across both blocks and sweeps.
      this.phase += pps;
      while (this.phase >= sampleRate) {
        this.phase -= sampleRate;
        this.at += 5;
      }
    }
    return true;
  }
});
