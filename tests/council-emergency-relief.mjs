import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernanceSample } from '../dist/challenges.js';
import { order, previewOrder } from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';

test('河东急赈与普通赈济同走粮道，断路可另批平粜，复通只扣一次国粮', () => {
  const g = createGovernanceSample();
  const region = g.world.regions.find(r => r.name === '河东').id;
  const province = g.provinces[region];
  const treasury = g.nations[g.player];
  for (const r of g.world.regions.filter(r => r.owner === g.player)) g.provinces[r.id].food = 20;
  province.food = 1;
  province.morale = 48;
  treasury.shortage = 1;
  assert.equal(treasury.grain, 34);
  const petition = storyDecision(g);
  assert.match(petition.id, /^shortage-/);
  const choose = choice => ({ type: 'storyChoice', event: petition.id, choice });
  const relief = { type: 'relief', regions: [region] };
  assert.ok(previewOrder(g, choose('grain')).ok);

  province.disaster = { kind: '洪水', remaining: 1 };
  const blocked = previewOrder(g, relief);
  assert.match(blocked.message, /粮道中断/);
  assert.equal(storyDecision(g).options.find(o => o.id === 'grain').blockedReason, blocked.message);
  const before = structuredClone(g);
  assert.deepEqual(previewOrder(g, choose('grain')), blocked);
  assert.deepEqual(order(g, choose('grain')), blocked);
  assert.deepEqual(g, before, '旧的可行预览不能绕过新出现的洪水，也不能消耗批准机会');

  const market = structuredClone(g);
  assert.ok(order(market, choose('reserve')).ok);
  assert.equal(market.nations[g.player].grain, 34);
  assert.equal(market.nations[g.player].gold, treasury.gold - 20);
  assert.equal(market.provinces[region].food, 23);
  assert.equal(market.provinces[region].morale, 45);

  province.disaster = null;
  treasury.grain = 29;
  const insufficient = previewOrder(g, relief);
  assert.equal(insufficient.ok, false);
  assert.equal(storyDecision(g).options.find(o => o.id === 'grain').blockedReason, insufficient.message);
  assert.deepEqual(order(g, choose('grain')), insufficient);
  treasury.grain = 34;
  assert.ok(order(g, choose('grain')).ok);
  assert.deepEqual([treasury.grain, province.food, province.morale], [4, 31, 58]);
  assert.equal(order(g, choose('grain')).ok, false, '同季不得重复批复');
});
