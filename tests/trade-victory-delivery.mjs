import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, endTurn, objectives, order } from '../dist/rules.js';
import { exportSaveJson, importSaveJson } from '../dist/save.js';
import { generateWorld } from '../dist/world.js';

const start = (seed = 1, size = 32, nations = 2) =>
  createGame(generateWorld({ seed, size, nations }), { player: 0, victory: 'trade', disaster: 0 });

function issue(g, action, actor = g.player) {
  const result = order(g, action, actor);
  assert.ok(result.ok, result.message);
}

const purchase = (seasons, extra = {}) => ({
  type: 'trade', partner: 1, buy: true, resource: 'goods', amount: 2, seasons, ...extra,
});

test('普通难度 50 个双国开局，零交割十二季不会达成商贸胜利', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const g = start(seed);
    for (let season = 1; season <= 12 && !g.victory; season++) {
      endTurn(g);
      assert.ok(!g.seasonEvents.some(e => e.subkind === 'trade' && e.amount > 0));
      assert.equal(g.streak, 0, 'seed ' + seed);
      if (seed === 1 && season === 8) {
        for (const text of ['连通区域枢纽', '覆盖三个大区']) {
          const goal = objectives(g).find(o => o.text === text);
          assert.ok(goal.current >= goal.target);
        }
      }
    }
    assert.notEqual(g.victory, '商贸胜利', 'seed ' + seed);
  }
});

test('同季两份商约只计一季，八季实际交割触发胜利，中途导入存档不改变结算', () => {
  const live = start();
  issue(live, { type: 'treaty', kind: 'trade', partner: 1 });
  issue(live, purchase(8));
  issue(live, { type: 'trade', partner: 1, buy: false, resource: 'grain', amount: 1, seasons: 8 });
  for (let season = 1; season <= 4; season++) {
    endTurn(live);
    assert.equal(live.seasonEvents.filter(e => e.subkind === 'trade' && e.amount > 0).length, 2);
    assert.equal(live.streak, season);
  }
  const restored = importSaveJson(exportSaveJson(live));
  for (let season = 5; season <= 8; season++) {
    for (const g of [live, restored]) {
      endTurn(g);
      assert.equal(g.streak, season);
      assert.equal(g.lastPlayerDeliveryTurn, season);
      assert.equal(g.victory, season === 8 ? '商贸胜利' : '');
    }
  }
  assert.equal(exportSaveJson(live), exportSaveJson(restored));
});

test('已签约但限价未成交会中断连续纪录，卖粮成交可重新起算', () => {
  const g = start();
  issue(g, { type: 'treaty', kind: 'trade', partner: 1 });
  issue(g, purchase(2));
  for (let i = 0; i < 2; i++) endTurn(g);
  assert.equal(g.streak, 2);
  issue(g, purchase(1, { maxPrice: 1 }));
  endTurn(g);
  assert.ok(g.report.some(s => s.includes('高于限价')));
  assert.equal(g.streak, 0);
  issue(g, { type: 'trade', partner: 1, buy: false, resource: 'grain', amount: 1, seasons: 1 });
  endTurn(g);
  assert.ok(g.seasonEvents.some(e => e.subkind === 'trade' && e.actorNation === g.player && e.amount === 1));
  assert.equal(g.streak, 1);
});

test('外国间成交即使商路过境也不计为本国交割', () => {
  const g = start(1, 32, 3);
  for (const c of g.world.countries.slice(1)) issue(g, { type: 'treaty', kind: 'trade', partner: c.id });
  issue(g, { type: 'treaty', kind: 'trade', partner: 2 }, 1);
  issue(g, { type: 'trade', partner: 2, buy: true, resource: 'goods', amount: 2, seasons: 1, via: [3] }, 1);
  const { route } = g.trades[0];
  endTurn(g);
  assert.ok(route.some(r => g.world.regions[r].owner === g.player));
  assert.ok(route.every(r => g.provinces[r].deeds.lastTradeTurn === 1));
  assert.equal(g.streak, 0);
  assert.equal(g.lastPlayerDeliveryTurn, 0);
});

test('旧档未验证的连通季数重新起算，已经达成的历史结局保留', () => {
  const old = start();
  old.turn = 8;
  old.streak = 7;
  delete old.lastPlayerDeliveryTurn;
  const resumed = importSaveJson(exportSaveJson(old));
  assert.equal(objectives(resumed).at(-1).current, 0);
  issue(resumed, { type: 'treaty', kind: 'trade', partner: 1 });
  issue(resumed, purchase(1));
  endTurn(resumed);
  assert.equal(resumed.streak, 1);
  assert.equal(resumed.victory, '');
  old.victory = '商贸胜利';
  old.streak = 8;
  const finished = importSaveJson(exportSaveJson(old));
  assert.equal(finished.streak, 8);
  assert.equal(finished.victory, '商贸胜利');
});
