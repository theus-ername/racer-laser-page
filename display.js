// The game's own race display, read from the engine: pictures and texts on its 320 x 240 grid. Nothing is decided here.
export const GRID = { w: 320, h: 240 };
const P = 251, T = 128, D = 190, HEAD = 8, colour = u => ({ r: u & 255, g: u >> 8 & 255, b: u >> 16 & 255, a: (u >>> 24) / 255 });
export function readDisplay(sim, after = -1) {
  const at = sim._web_hud(after) >> 2; if (!at) return null; const f = sim.HEAPF32, i = new Int32Array(f.buffer), u = new Uint32Array(f.buffer), bytes = new Uint8Array(f.buffer);
  const pictures = new Map(), texts = [], dots = [], labels = []; let o = at + HEAD;
  for (let k = 0; k < P; k++, o += 10) if (i[o]) { const w = i[o + 7] * f[o + 3], h = i[o + 8] * f[o + 4], centred = u[o + 6] & 0x1000; pictures.set(k, { x: i[o + 1] - (centred ? w / 2 : 0), y: i[o + 2] - (centred ? h / 2 : 0), w, h, kx: f[o + 3], ky: f[o + 4], ...colour(u[o + 5]) }); }
  const chars = (o + T * 4) * 4; for (let k = 0; k < Math.min(T, i[at]); k++, o += 4) { let s = '', c = chars + k * 128; while (bytes[c] && s.length < 127) s += String.fromCharCode(bytes[c++]); texts.push({ x: i[o], y: i[o + 1], ...colour(u[o + 2]), ...style(s) }); }
  o = (chars + T * 128) >> 2; for (let k = 0; k < Math.min(D, i[at + 1]); k++, o += 3) dots.push([i[o], i[o + 1], i[o + 2]]);
  o = ((chars + T * 128) >> 2) + D * 3; for (let k = 0; k < 12; k++, o += 4) if (i[o]) labels.push({ slot: k, place: i[o], at: [f[o + 1], f[o + 2], f[o + 3]] });
  return { pictures, texts, dots, labels, dial: f[at + 2], heat: f[at + 3], map: f[at + 4], mode: i[at + 5], flag: i[at + 6], racers: i[at + 7] };
}
// The engine's inline codes: ~f<font>, ~c centre, ~r right, ~n new line, ~s shadow, ~o outline. Top and height of each font as measured in the player's file.
const FONTS = [{ top: 0, h: 7 }, { top: 0, h: 14 }, { top: -7, h: 23 }, { top: 0, h: 14 }, { top: 0, h: 5 }, { top: 0, h: 7 }, { top: -7, h: 23 }];
function style(raw) {
  let font = 0, align = 'left', shadow = false; const lines = ['']; for (let k = 0; k < raw.length; k++) { if (raw[k] !== '~') { lines[lines.length - 1] += raw[k]; continue; } const c = raw[++k]; if (c === 'f') font = +raw[++k] || 0; else if (c === 'c') align = 'centre'; else if (c === 'r') align = 'right'; else if (c === 'n') lines.push(''); else if (c === 's') shadow = true; else if (c === 't') lines[lines.length - 1] += '~'; }
  const f = FONTS[font] || FONTS[0]; return { text: lines.map(l => l.replace(/[^\x20-\xff]/g, '').trim()).filter((l, k) => l || k).join('\n'), font, align, shadow, top: f.top, h: f.h };
}
