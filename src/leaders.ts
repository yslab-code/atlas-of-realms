import type { Game } from './rules.js';

export type Difficulty = 'easy' | 'normal' | 'hard' | 'expert';
export type ConductStyle = '守诺' | '务实';
export type LeaderArchetype = '纵横' | '机会' | '改革';
export type LeaderGoalKind = 'conquer' | 'defend' | 'trade_route' | 'ally' | 'recover';

export interface LeaderGoal {
  kind: LeaderGoalKind;
  targetRegion?: number;
  targetNation?: number;
  since: number;
  reason: string;
}

export interface LeaderProfile {
  name: string;
  title: string;
  style: ConductStyle;
  archetype?: LeaderArchetype;
  difficulty?: Difficulty;
  goal?: LeaderGoal;
  intent: string;
  intentDetail?: string;
}

export interface PublicObservation {
  /** Provinces where an army has already departed (movedSteps > 0) and is visibly marching toward a region. */
  visibleApproaches: Map<number, { fromNation: number; troops: number; region: number }[]>;
  /** Total visible troops stationed in each province (summed publicly without leaking unmoved targets). */
  provinceTroops: Int32Array;
  /** Total visible troops per nation. */
  nationTroops: Int32Array;
  /** Nations currently close to territory victory in quick mode (>=45% regions or streak>=1). */
  nearVictoryNations: number[];
  /** Currently blocked active trades. */
  blockedTrades: Game['trades'];
}

const TITLES = ['侯', '君', '公', '伯'] as const;
const SURNAMES = '姬姜嬴芈子风田魏韩赵陈沈陆顾周秦燕齐楚宋郑';
const GIVEN = '宁衡昭安远修景宣文敬成桓惠武元平肃康';

const HISTORIC_LEADERS: Record<string, string[]> = {
  changping: [
    '赵孝成王·赵丹',
    '秦昭襄王·嬴则',
    '魏安釐王·魏圉',
    '韩桓惠王·韩然',
    '齐王·田建',
    '楚考烈王·熊元',
    '燕武成王·姬完',
  ],
  sanguo: ['汉帝·刘禅', '魏大将军·司马师', '吴太傅·诸葛恪'],
};

export const difficultyNames: Record<Difficulty, string> = {
  easy: '简单',
  normal: '普通',
  hard: '困难',
  expert: '极难',
};

function hashSeed(seed: number, id: number, salt: number): number {
  let h = (seed ^ Math.imul(id + 1, 0x27d4eb2d) ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

const ARCHETYPES: readonly LeaderArchetype[] = ['纵横', '机会', '改革'];

export function generateLeader(
  seed: number,
  countryId: number,
  countryName: string,
  scenario?: string,
  adapted?: boolean,
): LeaderProfile {
  const historicList = !adapted && scenario ? HISTORIC_LEADERS[scenario] : undefined;
  const h1 = hashSeed(seed, countryId, 17);
  const h2 = hashSeed(seed, countryId, 53);
  const style: ConductStyle = (h2 & 1) === 0 ? '守诺' : '务实';
  const archetype: LeaderArchetype = ARCHETYPES[hashSeed(seed, countryId, 97) % ARCHETYPES.length];
  if (historicList && historicList[countryId]) {
    const full = historicList[countryId];
    const [titlePart] = full.split('·');
    return {
      name: full,
      title: titlePart,
      style: countryId === 1 ? '务实' : style,
      archetype,
      intent: '观望四方局势，整备边防与国储。',
    };
  }
  const titlePrefix = countryName.slice(0, 1) + TITLES[h1 % TITLES.length];
  const personal = SURNAMES[(h1 >>> 4) % SURNAMES.length] + GIVEN[(h1 >>> 12) % GIVEN.length];
  return {
    name: `${titlePrefix}·${personal}`,
    title: titlePrefix,
    style,
    archetype,
    intent: '稳固疆域，权衡周边商路与边备。',
  };
}

export function ensureLeaders(g: Game): void {
  const scenario = g.world.options.scenario;
  const adapted = g.story?.adapted;
  for (let i = 0; i < g.nations.length; i++) {
    const n = g.nations[i];
    if (!n.leader || !n.leader.name) {
      const countryName = g.world.countries[i]?.name ?? `第${i + 1}国`;
      n.leader = generateLeader(g.world.seed, i, countryName, scenario, adapted);
    }
    if (!n.leader.style) {
      n.leader.style = (hashSeed(g.world.seed, i, 53) & 1) === 0 ? '守诺' : '务实';
    }
    if (!n.leader.archetype) {
      n.leader.archetype = ARCHETYPES[hashSeed(g.world.seed, i, 97) % ARCHETYPES.length];
    }
    if (!n.leader.intent) {
      n.leader.intent = '整备军储，观察四邻动向。';
    }
  }
}

export function effectiveDifficulty(g: Game, id: number): Difficulty {
  return g.nations[id]?.leader?.difficulty ?? g.aiDifficulty ?? 'normal';
}

/**
 * Build a strictly public world observation for an AI nation.
 * Unmoved pending orders (`target !== null && !(movedSteps > 0)`) are invisible to all other nations.
 */
export function publicObservation(g: Game, observerId: number): PublicObservation {
  const provinceTroops = new Int32Array(g.provinces.length);
  const nationTroops = new Int32Array(g.nations.length);
  const visibleApproaches = new Map<number, { fromNation: number; troops: number; region: number }[]>();

  for (let nid = 0; nid < g.nations.length; nid++) {
    for (const a of g.nations[nid].armies) {
      if (a.troops <= 0) continue;
      provinceTroops[a.region] += a.troops;
      nationTroops[nid] += a.troops;
      if (nid === observerId) continue;
      // Only armies that have visibly started marching on the map are observable by others.
      if (a.target !== null && (a.movedSteps ?? 0) > 0) {
        const list = visibleApproaches.get(a.target) ?? [];
        list.push({ fromNation: nid, troops: a.troops, region: a.region });
        visibleApproaches.set(a.target, list);
      }
    }
  }

  const totalRegions = g.world.regions.length;
  const ownedCounts = new Int32Array(g.nations.length);
  for (const r of g.world.regions) {
    if (r.owner >= 0 && r.owner < ownedCounts.length) ownedCounts[r.owner]++;
  }
  const nearThreshold = Math.ceil(totalRegions * 0.45);
  const nearVictoryNations: number[] = [];
  for (let nid = 0; nid < g.nations.length; nid++) {
    const streak = g.conquestStreaks?.[nid] ?? 0;
    if (ownedCounts[nid] >= nearThreshold || streak >= 1) {
      nearVictoryNations.push(nid);
    }
  }

  const blockedTrades = g.trades.filter((t) => t.blocked !== null && t.remaining > 0);
  return { visibleApproaches, provinceTroops, nationTroops, nearVictoryNations, blockedTrades };
}

export function leaderIntentSummary(g: Game, id: number): { headline: string; detail: string } {
  ensureLeaders(g);
  const n = g.nations[id];
  const leader = n.leader!;
  const blocked = g.trades.find((t) => (t.buyer === id || t.seller === id) && t.blocked !== null);
  if (blocked && blocked.blocked !== null && g.world.regions[blocked.blocked]) {
    const blockName = g.world.regions[blocked.blocked].name;
    const headline = leader.intent || `商路受阻于${blockName}，正寻绕行或通行`;
    const detail = `处事作风：${leader.style}。近况：往来商队受阻于${blockName}，优先关注通路与补给。`;
    return { headline, detail };
  }
  const goal = leader.goal;
  if (goal) {
    return {
      headline: leader.intent || goal.reason,
      detail:
        leader.intentDetail ||
        `处事作风：${leader.style}（${leader.style === '守诺' ? '看重旧约履约' : '注重实利替代'}）。${goal.reason}`,
    };
  }
  return {
    headline: leader.intent,
    detail: `处事作风：${leader.style}（${leader.style === '守诺' ? '看重旧约履约' : '注重实利替代'}）。`,
  };
}
