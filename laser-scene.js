// Strokes already projected and occluded by the scene renderer.
// Adjacent road surfaces remain useful context when the current lane has no rim.
const GROUPS = new Set([
  'laser-traverse', 'laser-porte', 'laser-crete', 'laser-relief',
  'laser-danger', 'laser-mur', 'laser-objet', 'finish-band', 'fx',
]);

export function roadScene(strokes) {
  return strokes.filter(s =>
    /^pod\/(?:[0-9]|1[01])$/.test(s.group) ||
    s.group === 'rive' && s.longitudinal !== false ||
    s.group === 'route' && s.roadEdge && s.longitudinal !== false ||
    s.group === 'loin' && s.crest ||
    GROUPS.has(s.group)
  );
}
