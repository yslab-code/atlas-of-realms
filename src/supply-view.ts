// Explain one concrete route using the same terrain and treaty checks as quarterly settlement.
import { hasPact, isLongSupply, openEdge, provinceFood, seat, supplyRoute, type Game } from './rules.js';

export interface ThreatLink {
  target: number;
  from: number;
  enemyNation: number;
  troops: number;
  kind: 'march' | 'siege';
  atRiskSupply: number[];
  atRiskTrades: number;
  atRiskTradeIndices: number[];
}

export interface ReliefOption {
  open: boolean;
  source: number;
  route: number[];
  blocks: number[];
  text: string;
}

function reachableOwned(g: Game, actor: number, start: number, blocked = -1): Set<number> {
  const regions = g.world.regions;
  const reached = new Set<number>();
  if (start < 0 || start === blocked || !regions[start]) return reached;
  reached.add(start);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i];
    for (const v of regions[u].neighbors) {
      if (v === blocked || reached.has(v)) continue;
      if (!openEdge(g, u, v)) continue;
      if (!hasPact(g, actor, regions[v].owner, ['passage', 'trade', 'alliance'])) continue;
      reached.add(v);
      queue.push(v);
    }
  }
  return reached;
}

export function analyzeThreatLinks(g: Game, actor = g.player): ThreatLink[] {
  const regions = g.world.regions;
  const map = new Map<
    number,
    { target: number; from: number; enemyNation: number; troops: number; maxSingle: number; kind: 'march' | 'siege' }
  >();
  for (let nid = 0; nid < g.nations.length; nid++) {
    if (nid === actor) continue;
    for (const a of g.nations[nid].armies) {
      if (a.troops <= 0) continue;
      const target =
        a.target !== null && regions[a.target]?.owner === actor
          ? a.target
          : a.sieging !== undefined && regions[a.sieging]?.owner === actor
            ? a.sieging
            : -1;
      if (target < 0) continue;
      const kind: 'march' | 'siege' = a.target === target ? 'march' : 'siege';
      const prev = map.get(target);
      if (!prev) {
        map.set(target, { target, from: a.region, enemyNation: nid, troops: a.troops, maxSingle: a.troops, kind });
      } else {
        prev.troops += a.troops;
        if (a.troops > prev.maxSingle) {
          prev.maxSingle = a.troops;
          prev.from = a.region;
          prev.enemyNation = nid;
          prev.kind = kind;
        }
      }
    }
  }
  if (!map.size) return [];
  const origin = seat(g, actor);
  const baseReach = reachableOwned(g, actor, origin, -1);
  const links: ThreatLink[] = [];
  for (const item of map.values()) {
    const withoutTarget = item.target === origin ? new Set<number>() : reachableOwned(g, actor, origin, item.target);
    const atRiskSupply: number[] = [];
    for (const rid of baseReach) {
      if (rid !== item.target && regions[rid]?.owner === actor && !withoutTarget.has(rid)) {
        atRiskSupply.push(rid);
      }
    }
    const atRiskTradeIndices: number[] = [];
    g.trades.forEach((t, idx) => {
      if ((t.buyer === actor || t.seller === actor) && t.route.includes(item.target)) {
        atRiskTradeIndices.push(idx);
      }
    });
    links.push({
      target: item.target,
      from: item.from,
      enemyNation: item.enemyNation,
      troops: item.troops,
      kind: item.kind,
      atRiskSupply,
      atRiskTrades: atRiskTradeIndices.length,
      atRiskTradeIndices,
    });
  }
  return links.sort(
    (a, b) =>
      b.atRiskSupply.length * 100 +
      b.atRiskTrades * 50 +
      b.troops -
      (a.atRiskSupply.length * 100 + a.atRiskTrades * 50 + a.troops),
  );
}

export function findReliefSource(g: Game, target: number, actor = g.player): ReliefOption {
  const regions = g.world.regions;
  const origin = seat(g, actor);
  if (origin < 0) return { open: false, source: -1, route: [], blocks: [], text: '国内已无可用的供粮起点。' };
  const candidates: { id: number; route: number[]; food: number }[] = [];
  for (const r of regions) {
    if (r.owner !== actor || r.id === target) continue;
    const p = g.provinces[r.id];
    if (!p || p.food < 30 || provinceFood(g, r.id).balance < 0) continue;
    const route = supplyRoute(g, actor, r.id, target);
    if (route.length >= 2) candidates.push({ id: r.id, route, food: p.food });
  }
  if (candidates.length) {
    candidates.sort((a, b) => a.route.length - b.route.length || b.food - a.food);
    const best = candidates[0];
    return {
      open: true,
      source: best.id,
      route: best.route,
      blocks: [],
      text: `可从${regions[best.id].name}（存粮 ${best.food}）经 ${best.route.length} 区调粮接济。`,
    };
  }
  if (target === origin) {
    return { open: true, source: origin, route: [origin], blocks: [], text: '本国供粮起点（可由国仓赈济）。' };
  }
  const openRoute = supplyRoute(g, actor, origin, target);
  const desc = describeSupply(g, target);
  if (openRoute.length) {
    return { open: true, source: origin, route: openRoute, blocks: [], text: desc.text };
  }
  return { open: false, source: -1, route: [], blocks: desc.blocks, text: desc.text };
}

export function describeSupply(
  g: Game,
  target: number,
): { text: string; blocks: number[] } {
  const regions = g.world.regions,
    origin = seat(g, g.player);
  if (origin < 0) return { text: '国内已无可用的供粮起点。', blocks: [] };
  if (origin === target) return { text: '本国供粮起点。', blocks: [] };
  const open = supplyRoute(g, g.player, origin, target);
  if (open.length) {
    const longWarn = isLongSupply(g, g.player, target) ? '（远线补给 >6 跳：驻军战力 −6%，可升府城缩短统筹距）' : '';
    return { text: '补给通路畅通，经过 ' + open.length + ' 区' + longWarn + '。', blocks: [] };
  }
  const prev = new Int32Array(regions.length);
  prev.fill(-1);
  prev[origin] = origin;
  const queue = [origin];
  for (let i = 0; i < queue.length && prev[target] < 0; i++) {
    const u = queue[i];
    for (const v of regions[u].neighbors)
      if (prev[v] < 0) {
        prev[v] = u;
        queue.push(v);
      }
  }
  if (prev[target] < 0)
    return { text: '都城与目标之间没有陆路或航线。', blocks: [] };
  const path = [target];
  while (path[path.length - 1] !== origin)
    path.push(prev[path[path.length - 1]]);
  path.reverse();
  const problems = new Map<number, string[]>();
  const add = (id: number, reason: string) => {
    const list = problems.get(id) ?? [];
    if (!list.includes(reason)) list.push(reason);
    problems.set(id, list);
  };
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1],
      to = path[i],
      owner = regions[to].owner;
    if (!openEdge(g, from, to)) {
      const floods = [from, to].filter(
        (id) => g.provinces[id].disaster?.kind === '洪水',
      );
      if (floods.length) {
        for (const id of floods) add(id, '洪水阻断道路');
      } else {
        for (const id of [from, to])
          if (g.provinces[id].disaster?.kind === '风暴')
            add(id, '风暴封锁航线');
      }
    }
    if (!hasPact(g, g.player, owner, ['trade', 'passage', 'alliance']))
      add(
        to,
        '缺少与' + g.world.countries[owner].name + '的通行、通商或同盟条约',
      );
  }
  return {
    text:
      '最短候选线受阻。' +
      [...problems]
        .map(([id, items]) => regions[id].name + '（' + items.join('、') + '）')
        .join('，') +
      '。',
    blocks: [...problems.keys()],
  };
}
