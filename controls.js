import { xboxInput, mergeXbox } from './xbox-controls.js';
// Every control of the original game, on the keys of the player's own settings file when the folder has one (data/config/current/current_control.map).
export const ACTIONS = { // name in the game's file -> what the page calls it, and what it does in one frame of controls
  THRUST: 'Accélérer', BRAKE: 'Freiner', TURN_LEFT: 'Tourner à gauche', TURN_RIGHT: 'Tourner à droite', PITCH_DOWN: 'Piquer du nez', PITCH_UP: 'Cabrer', BOOST: 'Boost', SLIDE: 'Déraper',
  ROLL_LEFT: 'Incliner à gauche', ROLL_RIGHT: 'Incliner à droite', REPAIR: 'Réparer (maintenir)', CAMERA_CYCLE: 'Changer de caméra', LOOK_BACK: 'Regarder derrière', SPECIAL: 'Flamme latérale', PAUSE: 'Pause', RESPAWN: 'Détacher les câbles, puis exploser, puis revenir (ajout)',
};
const DEFAULT = { THRUST: ['KeyW', 'Enter'], BRAKE: ['KeyS'], TURN_LEFT: ['ArrowLeft', 'KeyJ', 'Numpad4'], TURN_RIGHT: ['ArrowRight', 'KeyL', 'Numpad6'], PITCH_DOWN: ['ArrowUp', 'KeyI', 'Numpad8'], PITCH_UP: ['ArrowDown', 'KeyK', 'Numpad2'], BOOST: ['ShiftLeft'], SLIDE: ['Space'], ROLL_LEFT: ['KeyA'], ROLL_RIGHT: ['KeyD'], REPAIR: ['KeyR'], CAMERA_CYCLE: ['Backquote', 'ControlLeft'], LOOK_BACK: ['Tab', 'KeyQ'], SPECIAL: ['ControlRight', 'KeyE'], PAUSE: ['Escape'], RESPAWN: ['Backspace'] };
const NAMES = { '~': 'Backquote', LEFT_CTRL: 'ControlLeft', RIGHT_CTRL: 'ControlRight', LEFT_SHIFT: 'ShiftLeft', RIGHT_SHIFT: 'ShiftRight', LEFT_ALT: 'AltLeft', RIGHT_ALT: 'AltRight', TAB: 'Tab', ENTER: 'Enter', RETURN: 'Enter', SPACE: 'Space', ESCAPE: 'Escape', BACKSPACE: 'Backspace', LEFT_ARROW: 'ArrowLeft', RIGHT_ARROW: 'ArrowRight', UP_ARROW: 'ArrowUp', DOWN_ARROW: 'ArrowDown', INSERT: 'Insert', DELETE: 'Delete', HOME: 'Home', END: 'End', PAGE_UP: 'PageUp', PAGE_DOWN: 'PageDown', NUMPAD_ENTER: 'NumpadEnter', ',': 'Comma', '.': 'Period', '/': 'Slash', ';': 'Semicolon', "'": 'Quote', '[': 'BracketLeft', ']': 'BracketRight', '-': 'Minus', '=': 'Equal', '\\': 'Backslash' };
const codeOf = k => NAMES[k] || (/^[A-Z]$/.test(k) ? 'Key' + k : /^\d$/.test(k) ? 'Digit' + k : /^NUMPAD_(\d)$/.test(k) ? 'Numpad' + k.slice(7) : /^F\d+$/.test(k) ? k : null);
export function readMap(text) { // the game's own settings file: keyboard and mouse lines
  const keys = {}, mouse = { buttons: {}, axes: {}, on: false, flipY: false };
  for (const line of text.split(/\r?\n/)) { const w = Object.fromEntries([...line.matchAll(/(\w+)=(\S+)/g)].map(m => [m[1], m[2]])), dev = line.trim().split(/\s/)[0]; if (dev === 'KEYBOARD' && w.KEY && ACTIONS[w.FUNCTION]) { const c = codeOf(w.KEY); if (c) (keys[w.FUNCTION] ||= []).push(c); } if (dev === 'MOUSE') { if (w.BUTTON) mouse.buttons[w.BUTTON] = w.FUNCTION; if (w.AXIS && w.FUNCTION) mouse.axes[w.AXIS] = w.FUNCTION; if (w.AXIS === 'Y' && /FLIP_AXIS/.test(line)) mouse.flipY = true; if (w.ENABLED) mouse.on = w.ENABLED === 'TRUE'; } }
  return Object.keys(keys).length > 5 ? { keys, mouse } : null;
}
const KEEP = 'commandes';
export class Controls {
  constructor() { this.held = new Set(); this.pulse = new Set(); this.mouse = { x: 0, y: 0, lever: 0, buttons: new Set() }; this.useMouse = false; this.labels = null; const kept = JSON.parse(localStorage.getItem(KEEP) || 'null'); this.keys = { ...structuredClone(DEFAULT), ...kept }; this.own = !!kept; this.map = null; navigator.keyboard?.getLayoutMap?.().then(m => { this.labels = m; this.changed?.(); }).catch(() => {}); }
  use(map) { this.map = map; if (!this.own) this.keys = { ...structuredClone(DEFAULT), ...map.keys }; this.changed?.(); }
  reset() { localStorage.removeItem(KEEP); this.own = false; this.keys = { ...structuredClone(DEFAULT), ...this.map?.keys }; this.changed?.(); }
  bind(action, code) { for (const a in this.keys) this.keys[a] = this.keys[a].filter(c => c !== code); this.keys[action] = [code, ...this.keys[action].slice(1)]; this.own = true; localStorage.setItem(KEEP, JSON.stringify(this.keys)); this.changed?.(); }
  label(code) { const named = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Espace', ShiftLeft: 'Maj g.', ShiftRight: 'Maj d.', ControlLeft: 'Ctrl g.', ControlRight: 'Ctrl d.', Enter: 'Entrée', Escape: 'Échap', Backspace: '⌫', Tab: 'Tab' }[code]; return named || this.labels?.get(code)?.toUpperCase() || code.replace(/^Key|^Digit/, '').replace('Numpad', 'Pavé ').replace('Backquote', '²'); }
  actionOf(code) { for (const a in this.keys) if (this.keys[a].includes(code)) return a; return null; }
  down(code) { const a = this.actionOf(code); if (!a) return null; this.held.add(code); if (a === 'CAMERA_CYCLE' || a === 'RESPAWN') this.pulse.add(a); return a; }
  up(code) { this.held.delete(code); } clear() { this.held.clear(); this.mouse.buttons.clear(); }
  on(a) { return this.keys[a].some(c => this.held.has(c)) || (this.useMouse && Object.entries(this.map?.mouse.buttons || { 1: 'THRUST', 2: 'BRAKE', 3: 'SLIDE', 4: 'LOOK_BACK' }).some(([b, f]) => f === a && this.mouse.buttons.has(+b))); }
  moved(e) { this.mouse.x = Math.max(-1, Math.min(1, this.mouse.x + e.movementX / 260)); this.mouse.y = Math.max(-1, Math.min(1, this.mouse.y + (this.map?.mouse.flipY === false ? 1 : -1) * e.movementY / 260)); }
  read() { // one frame of controls, all devices together
    const c = { thrust: this.on('THRUST'), brake: this.on('BRAKE'), boost: this.on('BOOST'), slide: this.on('SLIDE'), rollLeft: this.on('ROLL_LEFT'), rollRight: this.on('ROLL_RIGHT'), repair: this.on('REPAIR'), special: this.on('SPECIAL'), lookBack: this.on('LOOK_BACK'), camera: this.pulse.delete('CAMERA_CYCLE'), respawn: this.pulse.delete('RESPAWN'), lever: 0, steer: this.on('TURN_RIGHT') - this.on('TURN_LEFT'), pitch: this.on('PITCH_DOWN') - this.on('PITCH_UP') };
    if (this.useMouse) { c.steer = c.steer || this.mouse.x; c.pitch = c.pitch || this.mouse.y; c.lever = this.mouse.lever; this.mouse.x *= .9; this.mouse.y *= .9; }
    const p = [...(navigator.getGamepads?.() || [])].find(g => g?.connected && g.mapping === 'standard'); this.pad = !!p; if (!p) { this.padEdges = {}; return c; }
    const input = xboxInput(p); this.padEdges ??= {}; for (const action of ['camera','respawn']) { const held = input[action]; input[action] = held && !this.padEdges[action]; this.padEdges[action] = held; } return mergeXbox(c, input);
  }
}
export const PAD = 'Xbox Racing · commandes vérifiées : RT accélérer progressivement, stick gauche diriger et cabrer, A boost après charge au stick, B frein, stick droit incliner, LB regarder derrière, RB réparer, Y provocation/flamme de Sebulba. Classic et les autres boutons restent non vérifiés et non assignés.';
