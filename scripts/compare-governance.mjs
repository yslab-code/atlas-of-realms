// From the repository root: npm run build && node scripts/compare-governance.mjs
import assert from 'node:assert/strict';
import { createGovernanceSample } from '../dist/challenges.js';
import { buildingCost, endTurn, order, previewOrder } from '../dist/rules.js';
import { exportSaveJson, importSaveJson } from '../dist/save.js';
import { storyDecision } from '../dist/stories.js';

const seasons = 16;
const reserveGold = 80;
const reserveGoods = 25;
const owned = g => g.world.regions.filter(r => r.owner === g.player);
const newRow = () => ({ commands: 0, shipments: 0, direct: 0, commissioned: 0, automatic: 0, autoOrders: 0, pending: new Set() });

function issue(g, a, row) {
  const receiver = a.type === 'relief' ? a.regions[0] : a.type === 'transfer' ? a.to : undefined;
  const before = receiver === undefined ? 0 : g.provinces[receiver].food;
  const result = order(g, a);
  assert.ok(result.ok, JSON.stringify(a) + ': ' + result.message);
  row.commands++;
  if (a.type === 'storyChoice' && a.choice === 'relief') row.shipments++;
  if (receiver !== undefined) {
    row.shipments++;
    row.direct += g.provinces[receiver].food - before;
  }
}

function manualAction(g) {
  const n = g.nations[g.player];
  const land = owned(g);
  const neediest = [...land].sort((a, b) => g.provinces[a.id].food - g.provinces[b.id].food || a.id - b.id)[0];
  if (!neediest) return;
  if (g.provinces[neediest.id].food < 15) {
    const sources = [...land].sort((a, b) => g.provinces[b.id].food - g.provinces[a.id].food || a.id - b.id);
    for (const r of sources) {
      const transfer = { type: 'transfer', from: r.id, to: neediest.id, amount: 30 };
      if (n.gold > reserveGold && previewOrder(g, transfer).ok) return transfer;
    }
    const relief = { type: 'relief', regions: [neediest.id] };
    if (previewOrder(g, relief).ok) return relief;
  }
  if ((g.turn - 1) % 4 !== 0) return;
  const cost = buildingCost('market');
  if (n.gold - cost.gold < reserveGold || n.goods - cost.goods < reserveGoods) return;
  const markets = [...land].sort((a, b) => Number(b.hub || b.port) - Number(a.hub || a.port) || a.id - b.id);
  for (const r of markets) {
    const build = { type: 'build', region: r.id, building: 'market' };
    if (previewOrder(g, build).ok) return build;
  }
}

function compare(saved, mode) {
  const g = importSaveJson(saved);
  const he = g.world.regions.find(r => r.name === '河东').id;
  const years = [];
  let row = newRow();
  const delivered = () => (g.mandates ?? []).filter(m => m.kind === 'relief_commission' && (m.nation ?? g.player) === g.player)
    .reduce((sum, m) => sum + m.delivered, 0);
  for (let i = 0; i < seasons; i++) {
    const turn = g.turn;
    const n = g.nations[g.player];
    const decision = storyDecision(g);
    if (decision) row.pending.add(decision.id);
    for (const offer of g.offers) row.pending.add(offer.id);
    const before = delivered();
    if (!i && mode === '亲治') {
      issue(g, { type: 'relief', regions: [he] }, row);
    } else if (!i) {
      issue(g, { type: 'appoint', talent: n.talents[0].id, role: 'governor', target: he }, row);
      issue(g, { type: 'storyChoice', event: storyDecision(g).id, choice: 'relief' }, row);
      if (mode === '委任兼托管') issue(g, { type: 'setAutoGovern', enabled: true, mode: 'balanced', reserveGold, reserveGoods }, row);
    } else if (mode !== '委任兼托管') {
      const a = manualAction(g);
      if (a) issue(g, a, row);
    }
    endTurn(g);
    row.commissioned += delivered() - before;
    for (const line of g.report.filter(line => line.startsWith('省政托管：'))) {
      row.autoOrders++;
      const match = /已紧急赈济.+（消耗 (\d+) 粮）/.exec(line);
      if (match) row.automatic += Number(match[1]);
    }
    if (turn % 4 === 0 || i === seasons - 1 || g.victory) {
      const land = owned(g);
      years.push({
        year: Math.ceil(turn / 4), last: turn, commands: row.commands, shipments: row.shipments,
        direct: row.direct, commissioned: row.commissioned, automatic: row.automatic,
        autoOrders: row.autoOrders, pending: row.pending.size,
        gold: n.gold, treasuryGrain: n.grain, goods: n.goods, land: land.length,
        cityGrain: land.reduce((s, r) => s + g.provinces[r.id].food, 0),
        population: land.reduce((s, r) => s + g.provinces[r.id].population, 0),
      });
      row = newRow();
    }
    if (g.victory) break;
  }
  return years;
}

for (const difficulty of ['normal', 'easy']) {
  const initial = createGovernanceSample();
  assert.ok(order(initial, { type: 'setDifficulty', difficulty }).ok);
  const saved = exportSaveJson(initial);
  for (const mode of ['亲治', '委任后亲治', '委任兼托管']) {
    console.log(difficulty, mode);
    console.table(compare(saved, mode));
  }
}
