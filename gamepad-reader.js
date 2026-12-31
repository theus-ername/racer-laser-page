// Hardware inspection only. No keyboard events, game actions, physics or rendering.
// Button and axis indices below are the W3C standard mapping, not game bindings.
export const STANDARD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Croix haut', 'Croix bas', 'Croix gauche', 'Croix droite', 'Xbox'];
export const STANDARD_AXES = ['Stick gauche X', 'Stick gauche Y', 'Stick droit X', 'Stick droit Y'];
const finite = (n, lo, hi) => Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0;
export class GamepadReader {
  constructor(source = () => navigator.getGamepads?.() || []) { this.source = source; }
  read() {
    try {
      return Array.from(this.source() || []).filter(p => p?.connected).map(p => ({
        id: p.id, index: p.index, mapping: p.mapping, timestamp: p.timestamp,
        xbox: /xbox|045e|microsoft/i.test(p.id || ''),
        axes: Array.from(p.axes || [], v => finite(v, -1, 1)),
        buttons: Array.from(p.buttons || [], b => ({ value: finite(b.value, 0, 1), pressed: !!b.pressed, touched: !!b.touched })),
      }));
    } catch (e) { this.error = e.message; return []; }
  }
}
