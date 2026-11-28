// Rotate two verified snapshots. A failed write leaves the last good generation readable.
import { isGame, type Game } from './rules.js';
const prefix = 'atlas.realm.v1.';
function read(slot: string): Game | null {
  try {
    const raw = localStorage.getItem(prefix + slot);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    return isGame(entry) ? entry : null;
  } catch {
    return null;
  }
}
function slots() {
  const active = localStorage.getItem(prefix + 'current') === 'b' ? 'b' : 'a';
  return [active, active === 'a' ? 'b' : 'a'];
}
export function savedGames() {
  const [active, old] = slots();
  return { current: read(active), previous: read(old) };
}
export function save(g: Game) {
  const [active, inactive] = slots();
  const raw = JSON.stringify(g);
  if (localStorage.getItem(prefix + active) === raw) return;
  const destination = read(active) ? inactive : active;
  localStorage.setItem(prefix + destination, raw);
  if (!read(destination)) throw Error('写入的存档未通过校验');
  localStorage.setItem(prefix + 'current', destination);
}
