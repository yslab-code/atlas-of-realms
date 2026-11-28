// Explain one concrete route using the same terrain and treaty checks as quarterly settlement.
import { hasPact, openEdge, seat, supplyRoute, type Game } from './rules.js';

export function describeSupply(
  g: Game,
  target: number,
): { text: string; blocks: number[] } {
  const regions = g.world.regions,
    origin = seat(g, g.player);
  if (origin < 0) return { text: '国内已无可用的供粮起点。', blocks: [] };
  if (origin === target) return { text: '本国供粮起点。', blocks: [] };
  const open = supplyRoute(g, g.player, origin, target);
  if (open.length)
    return { text: '补给通路畅通，经过 ' + open.length + ' 区。', blocks: [] };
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
