// Rotate two verified autosave snapshots (v1.a / v1.b), plus multi-slot saves and JSON import/export.
import { isGame, recoverLegacyState, seasonName, type Game } from './rules.js';

export interface SaveSlotMeta {
  id: string;
  label: string;
  nationName: string;
  turn: number;
  seasonLabel: string;
  regionsCount: number;
  totalRegions: number;
  modeLabel: string;
  modified: boolean;
  savedAt: string;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const prefix = 'atlas.realm.v1.';
const slotsMetaKey = 'atlas.realm.v2.slots';
const slotDataPrefix = 'atlas.realm.v2.slot.';
const MAX_SLOTS = 6;

function defaultStore(): Store | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function read(slot: string, store = defaultStore()): Game | null {
  if (!store) return null;
  try {
    const raw = store.getItem(prefix + slot);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    return isGame(entry) ? entry : null;
  } catch {
    return null;
  }
}

function slots(store = defaultStore()) {
  const active = store?.getItem(prefix + 'current') === 'b' ? 'b' : 'a';
  return [active, active === 'a' ? 'b' : 'a'];
}

export function savedGames(store = defaultStore()) {
  const [active, old] = slots(store);
  return { current: read(active, store), previous: read(old, store) };
}

export function save(g: Game, store = defaultStore(), rotatePrevious = true) {
  if (!store) throw Error('设备本地存储不可用');
  const [active, inactive] = slots(store);
  const raw = JSON.stringify(g);
  if (store.getItem(prefix + active) === raw) return;
  if (!isGame(JSON.parse(raw))) throw Error('当前战局未通过存档校验');
  const activeOk = !!read(active, store);
  const destination = rotatePrevious ? (activeOk ? inactive : active) : active;
  store.setItem(prefix + destination, raw);
  if (store.getItem(prefix + destination) !== raw) throw Error('写入的存档未通过校验');
  store.setItem(prefix + 'current', destination);
}

function modeText(g: Game): string {
  if (g.story) return '故事剧本';
  if (g.challengeId) return '十二季挑战';
  return g.playstyle === 'quick' ? '快速征服' : '深度治国';
}

export function listSaveSlots(store = defaultStore()): SaveSlotMeta[] {
  if (!store) return [];
  try {
    const raw = store.getItem(slotsMetaKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m): m is SaveSlotMeta => Boolean(m && typeof m.id === 'string' && typeof m.nationName === 'string'));
  } catch {
    return [];
  }
}

function writeSlotsMeta(list: SaveSlotMeta[], store: Store) {
  const kept = list.slice(0, MAX_SLOTS);
  const evicted = list.slice(MAX_SLOTS);
  for (const item of evicted) store.removeItem(slotDataPrefix + item.id);
  store.setItem(slotsMetaKey, JSON.stringify(kept));
}

export function saveToSlot(slotId: string, g: Game, label?: string, store = defaultStore()): SaveSlotMeta {
  if (!store) throw Error('设备本地存储不可用');
  const cleanId = slotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'slot1';
  if (!isGame(g)) throw Error('当前对局状态异常，未能写入存档');
  const raw = JSON.stringify(g);
  store.setItem(slotDataPrefix + cleanId, raw);
  const nationName = g.world.countries[g.player]?.name ?? '未知国';
  const ownedCount = g.world.regions.filter((r) => r.owner === g.player).length;
  const meta: SaveSlotMeta = {
    id: cleanId,
    label: (label?.trim() || `${nationName} · ${seasonName(g)}`).slice(0, 40),
    nationName,
    turn: g.turn,
    seasonLabel: seasonName(g),
    regionsCount: ownedCount,
    totalRegions: g.world.regions.length,
    modeLabel: modeText(g),
    modified: Boolean(g.modified),
    savedAt: new Date().toISOString(),
  };
  const rest = listSaveSlots(store).filter((s) => s.id !== cleanId);
  writeSlotsMeta([meta, ...rest], store);
  return meta;
}

export function loadSaveSlot(slotId: string, store = defaultStore()): Game | null {
  if (!store) return null;
  try {
    const raw = store.getItem(slotDataPrefix + slotId);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!isGame(entry)) return null;
    recoverLegacyState(entry);
    return entry;
  } catch {
    return null;
  }
}

export function deleteSaveSlot(slotId: string, store = defaultStore()) {
  if (!store) return;
  store.removeItem(slotDataPrefix + slotId);
  writeSlotsMeta(
    listSaveSlots(store).filter((s) => s.id !== slotId),
    store,
  );
}

export function exportSaveJson(g: Game): string {
  return JSON.stringify({ format: 'atlas-of-realms-save', version: 6, game: g });
}

export function importSaveJson(raw: string): Game {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw Error('存档文件不是合法的 JSON 格式');
  }
  const candidate =
    parsed && typeof parsed === 'object' && 'game' in parsed ? (parsed as { game: unknown }).game : parsed;
  if (!isGame(candidate)) throw Error('存档数据结构不完整或版本不受支持');
  recoverLegacyState(candidate);
  return candidate;
}
