import { generateWorld, type World } from './world.js';
import {
  atWar,
  createGame,
  hasPact,
  openEdge,
  provinceFood,
  seat,
  supplyRoute,
  tradeUnitPrice,
  type ChallengeId,
  type Game,
  type Objective,
} from './rules.js';

export interface ChallengeInfo {
  id: ChallengeId;
  title: string;
  subtitle: string;
  goalSummary: string;
  deadline: number;
}

export const CHALLENGES: ChallengeInfo[] = [
  {
    id: 'challenge_pass',
    title: '夺关通粮',
    subtitle: '十二季题 · 分兵夺关再接通粮道',
    goalSummary: '夺取敌方关城后，于控关完整季经该关向目标城实送 ≥10 粮即胜。',
    deadline: 12,
  },
  {
    id: 'challenge_hold',
    title: '守住西关',
    subtitle: '十二季题 · 增援固守或议和定边',
    goalSummary: '击退敌主攻或签和约后，连续两季有粮持关且无敌攻关即胜。',
    deadline: 12,
  },
  {
    id: 'challenge_trade',
    title: '粮通两岸',
    subtitle: '十二季题 · 绕道复航与分季交割',
    goalSummary: '十二季内经通商实购粮食 ≥60 且分布于 ≥4 个季度即胜。',
    deadline: 12,
  },
  {
    id: 'challenge_prefecture',
    title: '新府过冬',
    subtitle: '十二季题 · 升设府城兼保两城过冬',
    goalSummary: '升设府城完工后，府城与邻城在同一个冬季均足粮无饥即胜。',
    deadline: 12,
  },
];

export const recommendedQuickSeeds = [1024, 2024, 6144, 666, 1333];

export function createChallenge(id: ChallengeId, seed = 501): Game {
  if (id === 'challenge_pass') {
    const w = generateWorld({ scenario: 'tutorial', seed });
    w.regions[3].name = '东关';
    w.regions[7].name = '丰仓';
    w.regions[7].owner = 0;
    w.regions[3].owner = 1;
    w.regions[4].owner = 1;
    w.regions[5].owner = 1;
    const g = createGame(w, { player: 0, playstyle: 'challenge', challenge: id, disaster: 0 });
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.nations[0].relations[1] = g.nations[1].relations[0] = 10;
    g.nations[0].grain = 160;
    g.nations[0].gold = 360;
    g.nations[0].armies = [
      { id: 0, region: 0, troops: 125, target: null, defending: true },
      { id: 1, region: 1, troops: 55, target: null, defending: true },
    ];
    g.nations[0].nextArmy = 2;
    g.nations[1].armies = [
      { id: 0, region: 3, troops: 42, target: null, defending: true },
      { id: 1, region: 5, troops: 65, target: null, defending: true },
    ];
    g.nations[1].nextArmy = 2;
    g.provinces[3].buildings.fort = 1;
    g.provinces[0].food = 56;
    g.provinces[7].food = 5;
    g.challengeMeta = { gate: 3, target: 7, minAmount: 10, passDelivered: 0, deadline: 12 };
    g.report = ['【挑战 · 夺关通粮】东关隔断丰仓粮道。可先集中兵力夺取东关，控关后调粮或赈济至少 10 粮入丰仓即胜（限 12 季）。'];
    return g;
  }

  if (id === 'challenge_hold') {
    const w = generateWorld({ scenario: 'tutorial', seed });
    w.regions[3].name = '西关';
    w.regions[3].owner = 0;
    w.regions[4].owner = 1;
    w.regions[5].owner = 1;
    w.regions[7].owner = 1;
    const g = createGame(w, { player: 0, playstyle: 'challenge', challenge: id, disaster: 0 });
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.nations[0].relations[1] = g.nations[1].relations[0] = 18;
    g.nations[0].gold = 320;
    g.nations[0].grain = 180;
    g.provinces[3].buildings.fort = 1;
    g.provinces[3].food = 34;
    g.nations[0].armies = [
      { id: 0, region: 3, troops: 92, target: null, defending: true },
      { id: 1, region: 0, troops: 72, target: null, defending: true },
    ];
    g.nations[0].nextArmy = 2;
    // Main enemy army visibly marching toward West Pass
    g.nations[1].armies = [
      { id: 0, region: 4, troops: 148, target: 3, against: 0, defending: false, originRegion: 5, dispatchedTurn: 1, movedSteps: 1 },
      { id: 1, region: 5, troops: 55, target: null, defending: true },
    ];
    g.nations[1].nextArmy = 2;
    g.challengeMeta = { gate: 3, enemyMain: 1, heldStreak: 0, mainAttackRepelled: 0, deadline: 12 };
    g.report = ['【挑战 · 守住西关】敌军主力正从云渡压向西关。可调京畿援军守关，或凭兵势议和结束战事；击退主攻/和谈后连续两季有粮守关即提前胜（限 12 季）。'];
    return g;
  }

  if (id === 'challenge_trade') {
    const w = generateWorld({ scenario: 'tutorial', seed });
    w.regions[3].owner = 1;
    w.regions[4].owner = 1;
    w.regions[5].owner = 1;
    w.regions[7].owner = 1;
    const g = createGame(w, { player: 0, playstyle: 'challenge', challenge: id, disaster: 0 });
    g.nations[0].relations[1] = g.nations[1].relations[0] = 48;
    g.nations[0].gold = 340;
    g.nations[0].grain = 120;
    g.nations[0].goods = 140;
    g.nations[1].grain = 460;
    const unit = tradeUnitPrice(g, 0, 1, 'grain');
    g.challengeMeta = { partner: 1, tradeGrain: 0, tradeSeasons: 0, deadline: 12 };
    g.report = [
      `【挑战 · 粮通两岸】两岸当前可议通商（现价约 ${unit} 金/粮），亦可先通商再按季购入粮食。十二季内实际购入 ≥60 粮且分布于 ≥4 季即胜（最快第 5 季完约）。`,
    ];
    return g;
  }

  // challenge_prefecture
  const w = generateWorld({ scenario: 'tutorial', seed });
  for (const r of w.regions) r.owner = r.id < 4 ? 0 : 1;
  w.regions[0].name = '河阳重镇';
  w.regions[1].name = '青田';
  const g = createGame(w, { player: 0, playstyle: 'challenge', challenge: id, disaster: 0 });
  g.provinces[0].cityTier = 3;
  g.provinces[0].deeds = { stableHistory: [1, 1, 1], reliefSeasons: 0, tradeSeasons: 0, defenseSeasons: 0, garrisonStreak: 0, schoolSeasons: 0 };
  g.provinces[0].buildings.warehouse = 2;
  g.provinces[0].buildings.market = 1;
  g.provinces[0].morale = 68;
  g.provinces[0].food = 42;
  g.provinces[1].food = 18;
  g.nations[0].gold = 220;
  g.nations[0].goods = 90;
  g.nations[0].grain = 150;
  g.challengeMeta = { town: 0, neighbor: 1, deadline: 12 };
  g.report = ['【挑战 · 新府过冬】河阳重镇已具二类三级工程且民心达标。须核准升设府城（80金35物、工期2季），并使河阳与青田在升府后的同一个冬季均无缺粮（限 12 季）。'];
  return g;
}

export function challengeObjectives(g: Game): Objective[] {
  const id = g.challengeId;
  const meta = g.challengeMeta ?? {};
  if (!id) return [];
  if (id === 'challenge_pass') {
    const gate = meta.gate ?? 3,
      target = meta.target ?? 7;
    const holdsGate = Number(g.world.regions[gate]?.owner === g.player);
    const connected = Number(holdsGate && supplyRoute(g, g.player, seat(g, g.player), target).includes(gate));
    const delivered = meta.passDelivered ?? 0;
    return [
      { text: `攻克并控制${g.world.regions[gate]?.name ?? '关城'}`, current: holdsGate, target: 1, regions: [gate] },
      {
        text: holdsGate && !delivered ? `经关向${g.world.regions[target]?.name ?? '目标'}实送 ≥10 粮（还差此步）` : `经关向${g.world.regions[target]?.name ?? '目标'}实送 ≥10 粮`,
        current: delivered >= 10 && connected ? 1 : 0,
        target: 1,
        regions: [target],
      },
    ];
  }
  if (id === 'challenge_hold') {
    const gate = meta.gate ?? 3,
      enemy = meta.enemyMain ?? 1;
    const pacified = Number(Boolean(meta.mainAttackRepelled) || !atWar(g, g.player, enemy));
    return [
      { text: '化解敌主攻或达成结束战争和约', current: pacified, target: 1, regions: [gate] },
      { text: '有粮守稳西关连续季度', current: meta.heldStreak ?? 0, target: 2, regions: [gate] },
    ];
  }
  if (id === 'challenge_trade') {
    return [
      { text: '实际购入粮食总量', current: meta.tradeGrain ?? 0, target: 60, regions: [seat(g, g.player)] },
      { text: '实际交割分布季度', current: meta.tradeSeasons ?? 0, target: 4, regions: [] },
    ];
  }
  // challenge_prefecture
  const town = meta.town ?? 0,
    neighbor = meta.neighbor ?? 1;
  const upgraded = Number((g.provinces[town]?.cityTier ?? 0) >= 4);
  const season = (g.turn - 1) % 4;
  const winterReady = Number(
    upgraded &&
      season === 3 &&
      g.provinces[town].food >= 10 &&
      g.provinces[neighbor].food >= 10 &&
      provinceFood(g, town).balance >= 0 &&
      provinceFood(g, neighbor).balance >= 0,
  );
  return [
    { text: `${g.world.regions[town]?.name ?? '重镇'}升为府城`, current: upgraded, target: 1, regions: [town] },
    { text: '升府后两城同冬足粮过冬', current: winterReady, target: 1, regions: [town, neighbor] },
  ];
}

export function advanceChallenge(g: Game): void {
  const id = g.challengeId;
  if (!id || g.victory) return;
  const meta = (g.challengeMeta ??= {});
  const deadline = meta.deadline ?? 12;

  if (id === 'challenge_pass') {
    const gate = meta.gate ?? 3,
      target = meta.target ?? 7;
    if (
      g.world.regions[gate]?.owner === g.player &&
      g.world.regions[target]?.owner === g.player &&
      (meta.passDelivered ?? 0) >= 10 &&
      supplyRoute(g, g.player, seat(g, g.player), target).includes(gate)
    ) {
      g.victory = `挑战成功：夺取${g.world.regions[gate].name}并实送军粮至${g.world.regions[target].name}`;
      g.outcome = 'victory';
      g.report.push(g.victory + '。');
      return;
    }
  } else if (id === 'challenge_hold') {
    const gate = meta.gate ?? 3,
      enemy = meta.enemyMain ?? 1;
    const holdsGate = g.world.regions[gate]?.owner === g.player;
    const hasGuard = g.nations[g.player].armies.some((a) => a.region === gate && a.troops > 0);
    const hasGrain = provinceFood(g, gate).balance >= 0 || g.nations[g.player].grain >= 10;
    const enemyAttackingGate = g.nations[enemy]?.armies.some((a) => a.target === gate && a.troops > 0) ?? false;
    const peaceEnded = !atWar(g, g.player, enemy) && !hasPact(g, g.player, enemy, ['truce']);
    const repelled = Boolean(meta.mainAttackRepelled) || peaceEnded;
    if (holdsGate && hasGuard && hasGrain && !enemyAttackingGate) {
      if (repelled || g.turn >= deadline - 1) {
        meta.heldStreak = (meta.heldStreak ?? 0) + 1;
      }
    } else {
      meta.heldStreak = 0;
    }
    if ((repelled && (meta.heldStreak ?? 0) >= 2) || (g.turn >= deadline && (meta.heldStreak ?? 0) >= 2)) {
      g.victory = `挑战成功：稳守${g.world.regions[gate].name}并化解来犯主力`;
      g.outcome = 'victory';
      g.report.push(g.victory + '。');
      return;
    }
  } else if (id === 'challenge_trade') {
    if ((meta.tradeGrain ?? 0) >= 60 && (meta.tradeSeasons ?? 0) >= 4) {
      g.victory = `挑战成功：${meta.tradeSeasons} 季共购入 ${meta.tradeGrain} 粮，两岸通畅`;
      g.outcome = 'victory';
      g.report.push(g.victory + '。');
      return;
    }
  } else if (id === 'challenge_prefecture') {
    const town = meta.town ?? 0,
      neighbor = meta.neighbor ?? 1;
    const season = (g.turn - 1) % 4;
    if (
      (g.provinces[town]?.cityTier ?? 0) >= 4 &&
      season === 3 &&
      g.provinces[town].food >= 10 &&
      g.provinces[neighbor].food >= 10 &&
      provinceFood(g, town).balance >= 0 &&
      provinceFood(g, neighbor).balance >= 0
    ) {
      g.victory = `挑战成功：${g.world.regions[town].name}升府后两城冬储充裕`;
      g.outcome = 'victory';
      g.report.push(g.victory + '。');
      return;
    }
  }

  if (g.turn >= deadline) {
    const objs = challengeObjectives(g);
    const missing = objs
      .filter((o) => o.current < o.target)
      .map((o) => `${o.text}（${o.current}/${o.target}）`)
      .join('；');
    g.victory = `期限已至（第 ${deadline} 季）：未竟项——${missing || '未能达成挑战条件'}`;
    g.outcome = 'defeat';
    g.report.push(g.victory + '。可同种子再试。');
  }
}

export interface QuickOpeningPreview {
  capitalName: string;
  neighborCount: number;
  contestedSpot: string;
  seaLaneCount: number;
  balanced: boolean;
  maxShare: number;
  warnings: string[];
  summary: string;
}

export function inspectQuickOpening(w: World, player: number): QuickOpeningPreview {
  const capId = w.countries[player]?.capital ?? 0;
  const cap = w.regions[capId];
  const own = w.regions.filter((r) => r.owner === player);
  const counts = new Int32Array(w.countries.length);
  for (const r of w.regions) if (r.owner >= 0 && r.owner < counts.length) counts[r.owner]++;
  const threshold = Math.ceil(w.regions.length * 0.6);
  let maxCount = 0;
  for (const c of counts) if (c > maxCount) maxCount = c;
  const balanced = maxCount < threshold;
  const maxShare = w.regions.length ? maxCount / w.regions.length : 0;

  const neighborOwners = new Set<number>();
  const contested: { id: number; score: number }[] = [];
  const seaSet = new Set(w.seaLanes.flat());
  let seaLaneCount = 0;

  for (const r of own) {
    for (const v of r.neighbors) {
      const nb = w.regions[v];
      if (nb.owner !== player) {
        neighborOwners.add(nb.owner);
        const isSea = w.seaLanes.some(([a, b]) => (a === r.id && b === v) || (b === r.id && a === v));
        if (isSea) seaLaneCount++;
        const score = (nb.hub ? 4 : 0) + (nb.port ? 3 : 0) + (nb.terrain === '山地' ? 2 : 0) + (seaSet.has(nb.id) ? 2 : 0);
        contested.push({ id: nb.id, score });
      }
    }
  }
  contested.sort((a, b) => b.score - a.score);
  const best = contested[0] ? w.regions[contested[0].id] : undefined;
  const warnings: string[] = [];
  if (!balanced) warnings.push('某国开局已达六成胜利线，建议更换种子');
  if (neighborOwners.size < 2) warnings.push('开局仅接壤单一邻国，扩张方向较窄');
  if (!contested.length) warnings.push('暂无直接陆海接壤目标');

  const contestedSpot = best
    ? `${best.name}（${w.countries[best.owner]?.name ?? ''}·${best.terrain}${best.port ? '·渡口' : ''}）`
    : '周边暂无争夺点';
  const summary = `治所${cap?.name ?? ''}，接壤 ${neighborOwners.size} 邻国；推荐首争枢纽：${contestedSpot}` +
    (seaLaneCount ? `；含 ${seaLaneCount} 条跨海航路` : '') +
    (warnings.length ? `（提示：${warnings[0]}）` : '。');

  return {
    capitalName: cap?.name ?? '',
    neighborCount: neighborOwners.size,
    contestedSpot,
    seaLaneCount,
    balanced,
    maxShare,
    warnings,
    summary,
  };
}

export function isValidQuickOpening(w: World, player: number): boolean {
  const info = inspectQuickOpening(w, player);
  const minNeighbors = w.countries.length >= 3 ? 2 : 1;
  return info.balanced && info.neighborCount >= minNeighbors && info.contestedSpot !== '周边暂无争夺点';
}

/** Fixed 14-region 4-nation sample for verifying multi-strategy viability (Section 8.3). */
export function createQuickSample(): Game {
  const w = generateWorld({ size: 14, nations: 4, seed: 4102, kind: 'random', style: 'continent' });
  const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0, aiDifficulty: 'normal' });
  const neighbors = new Set<number>();
  for (const r of w.regions.filter((x) => x.owner === 0)) {
    for (const v of r.neighbors) {
      const o = w.regions[v].owner;
      if (o !== 0) neighbors.add(o);
    }
  }
  const nIds = [...neighbors];
  if (nIds[0] !== undefined) g.nations[nIds[0]].leader = { name: '燕侯·姬宁', title: '燕侯', style: '务实', intent: '整备兵马，伺机争关' };
  if (nIds[1] !== undefined) g.nations[nIds[1]].leader = { name: '梁君·魏衡', title: '梁君', style: '守诺', intent: '寻觅通商渡口与互市伙伴' };
  return g;
}

/** Fixed governance sample for verifying Hedong/Xiguan grain dilemma & talent aptitude A/B test (Section 5 & 8.3). */
export function createGovernanceSample(): Game {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024, kind: 'random', style: 'continent' });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'score', disaster: 0 });
  g.turn = 3;
  const own = g.world.regions.filter((r) => r.owner === 0);
  const cap = seat(g, 0);
  const poor = own.find((r) => r.id !== cap) ?? own[0];
  const front =
    own.find((r) => r.id !== cap && r.id !== poor.id && r.neighbors.some((v) => g.world.regions[v].owner !== 0)) ??
    own.find((r) => r.id !== cap && r.id !== poor.id)!;
  poor.name = '河东';
  front.name = '西关';
  g.provinces[poor.id].food = 4;
  g.provinces[poor.id].population = 1800;
  g.provinces[front.id].food = 18;
  g.nations[0].grain = 34;
  g.nations[0].armies.push({ id: g.nations[0].nextArmy++, region: front.id, troops: 80, target: null, defending: true });
  // Ensure one high-aptitude civil talent (skill 5) and one low-aptitude talent (skill 2, military)
  g.nations[0].talents[0].skill = 5;
  g.nations[0].talents[0].focus = 'civil';
  g.nations[0].talents[0].role = 'idle';
  g.nations[0].talents[0].target = -1;
  g.nations[0].talents[2].skill = 2;
  g.nations[0].talents[2].focus = 'military';
  g.nations[0].talents[2].role = 'idle';
  g.nations[0].talents[2].target = -1;
  return g;
}

export { openEdge };
