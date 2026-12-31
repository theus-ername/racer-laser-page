// Plays the current picture over and over; the next one takes its place only at the end of a turn. Inputs of sosci: 1 X, 2 Y, 3 red, 4 green, 5 blue. The other channels stay silent.
// At each end of a turn it tells the page, which then plays one step of the race: the sound card beats the time, since it is what sosci follows. It goes on evenly when the window is hidden, or its screen slowed down.
// The page and the sound card do not share a clock: a picture that comes late makes the last one play twice, once, and leaves the next a place in line. From then on each is played once; or twice each, when the screen runs at half the speed.
registerProcessor('feuille', class extends AudioWorkletProcessor {
  constructor() { super(); this.idle = 0; this.now = null; this.line = []; this.at = 0; this.port.onmessage = e => { if (e.data === 'stop') { this.now = null; this.line = []; } else { this.line.push(e.data); if (this.line.length > 4) this.line.splice(0, this.line.length - 2); } }; }
  process(_, [out]) {
    const n = out[0].length; for (let i = 0; i < n; i++) { if (!this.now || this.at >= this.now.length) { if (this.line.length) this.now = this.line.shift(); this.at = 0; if (this.now) this.port.postMessage(this.line.length); }
      if (!this.now) { if (++this.idle % Math.round(sampleRate / 60) === 0) this.port.postMessage(0); continue; } for (let c = 0; c < 5 && c < out.length; c++) out[c][i] = this.now[this.at + c]; this.at += 5; } return true;
  }
});
