// Two ways to draw the race. The full one, for the screen, sosci and the Vectrex: everything there is. The light one, for a laser and its 500 points a sweep: the way, what to avoid, the craft. The light one is on only when asked for, or while Pont Helios is connected.
const $ = id => typeof document === 'undefined' ? null : document.getElementById(id);
export const light = () => !!$('laser-leger')?.checked;
export const roadpods = () => light() && $('laser-source')?.value === 'roadpods';
// The bench has no road: its craft and its effects alone are drawn as for the laser.
export const slim = () => roadpods() || !!$('laser-effets')?.checked;
export function setLight(on) { const c = $('laser-leger'); if (!c || c.checked === on) return; c.checked = on; c.dispatchEvent(new Event('change')); }
