// One scale of light for the whole picture. Each family has its place: first where to go, what to avoid and the craft, then what stands around, and the background last. The eye sees green far better than blue: what counts here is
// how bright a line looks, not how strong its signal is, so that a family keeps its place whatever colour a track gives it.
const clear = c => .3 * c[0] + .59 * c[1] + .11 * c[2], clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
// How bright it should look, and the intensity the drawing gives it when it is fully there: below that it is coming or going.
const PLACE = { rive: [.8, .6], 'laser-traverse': [.62, .6], 'laser-porte': [.7, .55], 'laser-mur': [.52, .6], 'laser-danger': [.52, .55], 'laser-relief': [.34, .4], 'laser-crete': [.32, .36], loin: [.3, .3] };
const FIRE = { explosion: [.8, .5], incendie: [.72, .45], flamme: [.7, .9], 'électricité': [.66, .8], 'étoile': [.68, .7], 'fumée': [.32, .5], 'câble': [.45, .8] };
export function tone(s) { // -> { c: its hue at full strength, level: 0 to 1 }
  const c0 = s.c || [1, 1, 1], top = Math.max(...c0, 1e-3), c = c0.map(v => v / top), light = s.intensity ?? 1, d = s.d || 0; let want, full;
  if (/^pod\//.test(s.group || '')) { const mine = s.group === 'pod/0'; want = mine ? .8 : .76 - .24 * clamp((d - 60) / 500); if (!s.envelope && !s.cable && !(s.outline && d > 60)) want *= .72; /* what is drawn inside a craft stays under its outline */ full = .9; }
  else if (s.group === 'fx') [want, full] = FIRE[s.kind] || [.5, .6];
  else if (s.group === 'laser-objet') { want = s.hot ? .86 : .5; full = s.hot ? .8 : .58; }
  else [want, full] = PLACE[s.group] || (s.crest ? PLACE.loin : [.5, .6]);
  if (!/^pod\/|^fx$|^rive$/.test(s.group || '') && !s.hot) want *= 1 - .28 * clamp(d / 1300); // the air between
  const here = clamp(light * (s.e ?? 1) / full) ** .7; let level = clamp(want / clear(c), .3, 1) * here;
  return { c, level: here < .1 ? 0 : Math.max(.2, level) }; // under a fifth a laser shows nothing: out, or seen
}
