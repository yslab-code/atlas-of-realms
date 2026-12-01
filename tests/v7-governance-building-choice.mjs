import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernanceSample } from '../dist/challenges.js';
import { endTurn, order, previewOrder, seat, supplyRoute } from '../dist/rules.js';
import { exportSaveJson, importSaveJson, loadSaveSlot, saveToSlot } from '../dist/save.js';
import { storyDecision } from '../dist/stories.js';

test('托管能建造带邻拨上限的驿站，也能在育才满额而研究未满时增建学校', () => {
  for (const building of ['post', 'school']) {
    const g = createGovernanceSample();
    const land = g.world.regions.filter(r => r.owner === g.player);
    const target = land[0].id;
    for (const r of land) {
      const p = g.provinces[r.id];
      p.cityTier = 5;
      for (const key of Object.keys(p.buildings)) p.buildings[key] = 3;
      if (building === 'school') p.buildings.school = 0;
    }
    if (building === 'school') {
      g.provinces[land[1].id].buildings.school = 3;
      g.provinces[land[2].id].buildings.school = 1;
    }
    g.provinces[target].buildings[building] = 0;
    g.nations[g.player].grain = 0;
    assert.ok(previewOrder(g, { type: 'build', region: target, building }).ok);
    assert.ok(order(g, { type: 'setAutoGovern', enabled: true, mode: 'economy', reserveGold: 80, reserveGoods: 25 }).ok);
    endTurn(g);
    assert.equal(g.provinces[target].buildings[building], 1);
  }
});

test('半途读档保留赈粮余额，断路不交割；复通补送或撤回退库均只记一次', () => {
  const live = createGovernanceSample();
  const he = live.world.regions.find(r => r.name === '河东').id;
  const governor = live.nations[0].talents[2].id;
  const ledger = g => g.mandates.find(m => m.kind === 'relief_commission');
  const amounts = g => {
    const m = ledger(g);
    return [m.delivered, m.reservedGrain, m.status];
  };
  const route = g => supplyRoute(g, g.player, seat(g, g.player), he);
  assert.ok(order(live, { type: 'appoint', talent: governor, role: 'governor', target: he }).ok);
  assert.ok(order(live, { type: 'storyChoice', event: storyDecision(live).id, choice: 'relief' }).ok);
  assert.deepEqual(amounts(live), [0, 24, 'active']);
  endTurn(live);
  assert.deepEqual(amounts(live), [12, 12, 'active']);
  // Inject only a one-season flood. The routing and recession use the normal season settlement.
  live.provinces[he].disaster = { kind: '洪水', remaining: 1 };
  const data = new Map();
  const store = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  saveToSlot('relief', live, '河东断路', store);
  const slot = loadSaveSlot('relief', store);
  const imported = importSaveJson(exportSaveJson(live));
  for (const g of [live, slot, imported]) {
    assert.ok(g);
    assert.equal(route(g).length, 0);
    endTurn(g);
    assert.deepEqual(amounts(g), [12, 12, 'active']);
    assert.match(ledger(g).summary, /本季未送达/);
    assert.ok(route(g).length > 0, '季末自然退水后道路复通');
  }
  assert.equal(exportSaveJson(slot), exportSaveJson(live));
  assert.equal(exportSaveJson(imported), exportSaveJson(live));
  const revoked = importSaveJson(exportSaveJson(slot));
  const beforeTreasury = revoked.nations[0].grain;
  const beforeHedong = revoked.provinces[he].food;
  const recall = { type: 'appoint', talent: governor, role: 'idle', target: -1 };
  assert.ok(order(revoked, recall).ok);
  assert.deepEqual(amounts(revoked), [12, 0, 'revoked']);
  assert.equal(revoked.provinces[he].food, beforeHedong);
  assert.equal(revoked.nations[0].grain, beforeTreasury + 12);
  order(revoked, recall);
  assert.equal(revoked.nations[0].grain, beforeTreasury + 12, '重复撤回不能再退一次');
  endTurn(revoked);
  assert.deepEqual(amounts(revoked), [12, 0, 'revoked']);
  for (const g of [live, slot, imported]) {
    endTurn(g);
    assert.deepEqual(amounts(g), [24, 0, 'completed']);
    assert.match(ledger(g).summary, /送达赈粮 12/);
    endTurn(g);
    assert.deepEqual(amounts(g), [24, 0, 'completed'], '再次换季不重复结案付款');
  }
  assert.equal(exportSaveJson(slot), exportSaveJson(live));
  assert.equal(exportSaveJson(imported), exportSaveJson(live));
});
