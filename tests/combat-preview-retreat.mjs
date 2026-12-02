import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, endTurn, order, previewCombat } from '../dist/rules.js';
import { generateWorld } from '../dist/world.js';

function playBattle(attackers, defenders, retreat, seed = 1024) {
  const g = createGame(generateWorld({ scenario: 'tutorial', seed }), { player: 0, story: 'tutorial', disaster: 0 });
  const army = (id, region, troops) => ({ id, region, troops, target: null, defending: true });
  g.nations[0].armies = [army(0, 0, attackers)];
  g.nations[1].armies = defenders.map((troops, id) => army(id, 3, troops));
  g.world.regions[7].owner = retreat ? 1 : 0;
  const preview = previewCombat(g, 0, 0, 3, attackers);
  const result = order(g, { type: 'dispatch', army: 0, target: 3, amount: attackers, confirmHostile: true });
  assert.ok(result.ok, result.message);
  endTurn(g);
  const battle = g.seasonEvents.find(e => e.region === 3 && e.losses);
  assert.ok(battle);
  for (const [side, band] of [['attacker', preview.expectedAttackerLoss], ['defender', preview.expectedDefenderLoss]]) {
    assert.ok(band[0] <= battle.losses[side] && battle.losses[side] <= band[1], `${side} ${battle.losses[side]} outside ${band}`);
  }
  return { preview, battle };
}

test('同种子190攻70：退入丰仓损31，无退路损70，预估与战报一致', () => {
  for (const [retreat, losses, message] of [[true, 31, /余部撤至丰仓/], [false, 70, /守军无路可退/]]) {
    const { preview, battle } = playBattle(190, [70], retreat, 8);
    assert.equal(battle.kind, 'capture');
    assert.equal(battle.losses.defender, losses);
    assert.deepEqual(preview.expectedDefenderLoss, [losses, losses]);
    assert.match(preview.factors.join(' '), retreat ? /当前退路：丰仓/ : /当前无退路/);
    assert.match(battle.summary, message);
  }
});

test('相持时同时涵盖守住和失城；守住不按无路失城计算', () => {
  assert.deepEqual(playBattle(115, [70], false).preview.expectedDefenderLoss, [23, 70]);
  assert.deepEqual(playBattle(115, [70], true).preview.expectedDefenderLoss, [23, 31]);
  const held = playBattle(30, [1, 69], false);
  assert.equal(held.battle.kind, 'battle');
  assert.deepEqual(held.preview.expectedDefenderLoss, [4, 4]);
});

test('分队退却分别取整，空城守军损耗为零', () => {
  assert.deepEqual(playBattle(190, [35, 35], true).preview.expectedDefenderLoss, [32, 32]);
  assert.deepEqual(playBattle(190, [], false).preview.expectedDefenderLoss, [0, 0]);
});
