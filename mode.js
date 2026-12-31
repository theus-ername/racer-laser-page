// Two ways to draw the race. The full one, for the screen, sosci and the Vectrex: everything there is. The light one, for a laser and its 500 points a sweep: the way, what to avoid, the craft.
// Which one goes where is a profile, chosen on each computer for itself, alone or in a room: whoever holds the laser may keep the full race on the screen, and the others know nothing of any laser.
const $ = id => typeof document === 'undefined' ? null : document.getElementById(id);
export const PROFILES = {
  html: { name: 'HTML · vectoriel complet', about: 'Le rendu vectoriel complet dans le navigateur : décor, pods, effets et interface.' },
  duo: { name: 'HTML + laser Helios', about: 'Le vectoriel complet sur cet écran. Après connexion, Helios reçoit un dessin indépendant, allégé à 500 points, sans interface.' },
  helios: { name: 'Laser · Helios', about: 'Aperçu du tracé simplifié à 500 points, sans interface. La connexion à Pont Helios se lance avec le bouton ci-dessous.' },
  sosci: { name: 'sosci · couleur', about: 'Vectoriel complet et aperçu 4:3 du signal XYRVB. Choisis la sortie audio puis « Envoyer » pour transmettre.' },
  vectrex: { name: 'Vectrex', about: 'Vectoriel complet et aperçu du faisceau Vectrex. Le bouton « Envoyer au banc » lance la transmission.' },
  oscillo: { name: 'Oscilloscope · XY', about: 'Vectoriel complet et aperçu monochrome XY avec intensité. La sortie audio utilise le transport multicanal existant.' },
};
export const profile = () => PROFILES[$('profil')?.value] ? $('profil').value : 'html';
export function setProfile(v) { const p = $('profil'); if (!p || !PROFILES[v] || p.value === v) return; p.value = v; p.dispatchEvent(new Event('change')); }
// Is this screen drawn as for the laser?
export const light = () => profile() === 'helios';
export const laserProfile = () => ['helios', 'duo'].includes(profile());
// The road and the craft alone, read for a laser; the other sources take the full drawing and share out its lines.
export const road = () => $('laser-source')?.value === 'roadpods';
export const roadpods = () => light() && road();
// The bench has no road: its craft and its effects alone are drawn as for the laser.
export const slim = () => roadpods() || (!$('profil') || light()) && !!$('laser-effets')?.checked;
