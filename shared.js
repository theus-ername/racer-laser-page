// Used by both the page and the room server.
export const GAME_FILES = { // name in the player's folder -> path the simulation opens
  'swep1rcr.exe': '/SWEP1RCR.EXE',
  'out_modelblock.bin': '/data/lev01/out_modelblock.bin',
  'out_textureblock.bin': '/data/lev01/out_textureblock.bin',
  'out_splineblock.bin': '/data/lev01/out_splineblock.bin',
  'out_spriteblock.bin': '/data/lev01/out_spriteblock.bin',
  'default.mat': '/data/default.mat',
};
export const INTRO = 5, PULSES = 0x600; // camera and respawn are one-frame pulses
const byte = v => Math.round(Math.max(-1, Math.min(1, v || 0)) * 127) & 255;
export const pack = c => ((c.thrust ? 1 : 0) | (c.brake ? 2 : 0) | (c.boost ? 4 : 0) | (c.slide ? 8 : 0) | (c.rollLeft ? 16 : 0) | (c.rollRight ? 32 : 0) | (c.repair ? 64 : 0) | (c.special ? 128 : 0) | (c.lookBack ? 256 : 0) | (c.camera ? 512 : 0) | (c.respawn ? 1024 : 0) | (c.lever ? Math.max(1, Math.min(31, Math.round(c.lever * 31))) : 0) << 11 | byte(c.steer) << 16 | (Math.round(Math.max(-1, Math.min(1, c.pitch || 0)) * 63) & 127) << 24 | (c.auto ? 1 << 31 : 0)) >>> 0;
// Same files and same simulation on every machine, or the race cannot be shared. Not a security check.
export function fingerprint(files, wasm) {
  let a = 2166136261, b = 5381;
  for (const bytes of [...Object.values(GAME_FILES).map(p => files[p]), wasm]) { for (let i = 0; i < bytes.length; i++) { a = Math.imul(a ^ bytes[i], 16777619); b = Math.imul(b, 33) + bytes[i] | 0; } a ^= bytes.length; }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
export const MOST = 12; // people in one race: the game's grid has no more places
// Loads a fresh simulation with one pod per person and runs the fly-by; every machine must end on the same hash.
// pilots: whose craft each person flies, one entry per person. turn: who stands first on the grid.
export async function createRoom(createSim, files, { track, racers, laps, rivals = 1, allure = [100, 100, 100], pilots = [0, 0], turn = 0 }, slot) {
  const sim = await createSim({ print() {}, printErr() {} });
  sim.FS.mkdirTree('/data/lev01');
  for (const [path, bytes] of Object.entries(files)) sim.FS.writeFile(path, bytes);
  if (sim._web_load()) throw new Error("Cette version de l'EXE n'est pas prise en charge.");
  sim._web_set_slot(slot); sim._web_set_rivals(rivals); allure.forEach((v, k) => sim._web_set_pace(k, v / 100)); /* the pace of the rivals, in per cent */ new Int32Array(sim.HEAPF32.buffer, sim._web_room_pilots(), MOST).set(pilots);
  const e = sim._web_start_room(track, racers, laps, pilots.length, turn); if (e) throw new Error(`La course n'a pas démarré (${e}).`);
  const idle = pilots.map(() => 0); for (let i = 0; i < 1200; i++) { const p = stepRoom(sim, idle) >> 2; if (!p) throw new Error('Course perdue avant le départ.'); if (sim.HEAPF32[p] !== INTRO) break; }
  if (sim._web_humans() !== pilots.length) throw new Error(`La course ne compte pas ${pilots.length} joueurs.`);
  return sim;
}
// One frame with everybody's controls, in slot order. Returns the state address, 0 when the race is gone.
export function stepRoom(sim, bits) { new Uint32Array(sim.HEAPF32.buffer, sim._web_room_bits(), MOST).set(bits); return sim._web_step_room(); }
export const hashOf = sim => (sim._web_hash() >>> 0).toString(16).padStart(8, '0');
