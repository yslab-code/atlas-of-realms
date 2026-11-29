import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  createGame,
  effectiveTax,
  endTurn,
  fiscalOutlook,
  order,
  previewBuildingImpact,
  previewOrder,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { createGovernanceSample } from '../dist/challenges.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.0: 第五章河东与西关争粮案——双分支后果、河桥断路替案与危机解除免弹', () => {
  const base = createGovernanceSample();
  const poor = base.world.regions.find((r) => r.name === '河东');
  const front = base.world.regions.find((r) => r.name === '西关');
  assert.ok(poor && front);

  const dec = storyDecision(base);
  assert.ok(dec && dec.id.startsWith('dilemma-'));
  assert.equal(dec.options.length, 3);
  assert.ok(dec.options.some((o) => o.id === 'dual'));
  assert.ok(dec.detail && dec.detail.includes('主办'));

  // Branch A: 开仓赈民 (relief) vs Branch B: 先保边军 (army)
  const gRelief = snap(base);
  const gArmy = snap(base);
  issue(gRelief, { type: 'storyChoice', event: dec.id, choice: 'relief' });
  issue(gArmy, { type: 'storyChoice', event: dec.id, choice: 'army' });

  // Advance to next season & winter
  endTurn(gRelief);
  endTurn(gArmy);
  assert.ok(gRelief.provinces[poor.id].food > gArmy.provinces[poor.id].food, '赈民分支河东存粮应高于保军分支');
  assert.ok(gArmy.provinces[front.id].food > gRelief.provinces[front.id].food, '保军分支西关军储应高于赈民分支');
  assert.ok(gRelief.chronicleLog?.length >= 1, '御案批复与执行应记入本纪');

  // Blocked supply route -> never offers impossible "deliver 24 grain", switches to remit / neighbor
  const gBlocked = snap(base);
  gBlocked.provinces[poor.id].disaster = { kind: '洪水', remaining: 2 };
  const decBlocked = storyDecision(gBlocked);
  assert.ok(decBlocked && decBlocked.title.includes('河桥已断'));
  assert.equal(decBlocked.options[0].id, 'remit');
  issue(gBlocked, { type: 'storyChoice', event: decBlocked.id, choice: 'remit' });
  assert.equal(gBlocked.provinces[poor.id].tax, 0, '断路替案应实际生效缓征');

  // If crisis was already resolved on the map, dilemma does not falsely fabricate a crisis
  const gSolved = snap(base);
  gSolved.provinces[poor.id].food = 90;
  const decSolved = storyDecision(gSolved);
  assert.ok(!decSolved || !decSolved.id.startsWith('dilemma-'), '危机解除后不应强行制造只能救一边的选项');
});

test('v5.0: 任官适任度对照与调离退还未用额度（不追回已送达）', () => {
  const base = createGovernanceSample();
  const poor = base.world.regions.find((r) => r.name === '河东');
  const highTalent = base.nations[0].talents[0]; // skill 5 civil
  const lowTalent = base.nations[0].talents[2]; // skill 2 military

  const gHigh = snap(base);
  const gLow = snap(base);
  issue(gHigh, { type: 'appoint', talent: highTalent.id, role: 'governor', target: poor.id });
  issue(gLow, { type: 'appoint', talent: lowTalent.id, role: 'governor', target: poor.id });

  const decH = storyDecision(gHigh);
  const decL = storyDecision(gLow);
  issue(gHigh, { type: 'storyChoice', event: decH.id, choice: 'relief' });
  issue(gLow, { type: 'storyChoice', event: decL.id, choice: 'relief' });

  endTurn(gHigh);
  endTurn(gLow);
  const mHigh = gHigh.mandates.find((m) => m.kind === 'relief_commission');
  const mLow = gLow.mandates.find((m) => m.kind === 'relief_commission');
  assert.equal(mHigh.delivered, 24, '高适任地方官应当季一次送足 24 粮');
  assert.equal(mHigh.status, 'completed');
  assert.ok(mLow.delivered < 24 && mLow.status === 'active', '低适任地方官应分两季缓缓送达');

  // Reassigning lowTalent away refunds remaining reservedGrain without clawing back delivered grain
  const grainBeforeRefund = gLow.nations[0].grain;
  const foodBeforeRefund = gLow.provinces[poor.id].food;
  const remainingEscrow = mLow.reservedGrain;
  assert.ok(remainingEscrow > 0);
  issue(gLow, { type: 'appoint', talent: lowTalent.id, role: 'idle', target: -1 });
  assert.equal(gLow.nations[0].grain, grainBeforeRefund + remainingEscrow, '调离守令未用额度应退回国仓');
  assert.equal(gLow.provinces[poor.id].food, foodBeforeRefund, '已送达粮食不得追回');
  assert.equal(mLow.status, 'revoked');
});

test('v5.0: 四季灾区缓征到期恢复原税率继承，边臣留税与收权、工程实效预览', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'score', disaster: 0 });
  const own = w.regions.filter((r) => r.owner === 0);
  const target = own[0];
  issue(g, { type: 'areaTax', macro: target.macro, tax: 2 });
  assert.equal(effectiveTax(g, target.id), 2);

  // 4-season tax remission
  const remitPreview = previewOrder(g, { type: 'taxRemission', region: target.id, seasons: 4 });
  assert.ok(remitPreview.ok && remitPreview.message.includes('减收'));
  issue(g, { type: 'taxRemission', region: target.id, seasons: 4 });
  assert.equal(effectiveTax(g, target.id), 0);

  for (let i = 0; i < 4; i++) endTurn(g);
  assert.equal(effectiveTax(g, target.id), 2, '缓征四季期满应自动恢复原大区/省级税率继承');
  const remitM = g.mandates.find((m) => m.kind === 'tax_remission');
  assert.equal(remitM.status, 'completed');
  assert.ok(remitM.actualRemittedGold > 0);

  // Frontier retention + fiscalOutlook parity + revoke
  issue(g, { type: 'frontierRetention', region: target.id, grant: true });
  assert.equal(g.provinces[target.id].retainedTax, true);
  const out = fiscalOutlook(g, 0);
  const g0 = g.nations[0].gold,
    gr0 = g.nations[0].grain;
  endTurn(g);
  assert.equal(g.nations[0].gold - g0, out.gold, '边臣留税下收支预估须与实际结算完全一致');
  assert.equal(g.nations[0].grain - gr0, out.grain);

  issue(g, { type: 'frontierRetention', region: target.id, grant: false });
  assert.equal(g.provinces[target.id].retainedTax, false);

  // Building impact preview: surplus warehouse vs empty warehouse + levee sunny honesty + school cap
  g.provinces[target.id].food = 160;
  const whGain = previewBuildingImpact(g, 0, target.id, 'warehouse');
  assert.ok(!whGain.worth.includes('多留 0'), '盈余仓容不足时应显示真实多留粮数');
  g.provinces[target.id].food = 0;
  g.provinces[target.id].population = 400;
  const whZero = previewBuildingImpact(g, 0, target.id, 'warehouse');
  assert.ok(whZero.worth.includes('多留 0'), '空仓扩建不得把新增容量虚报为产粮');

  const leveeSunny = previewBuildingImpact(g, 0, target.id, 'levee');
  assert.ok(leveeSunny.worth.includes('减灾 0'), '晴季不得虚构已发生的减灾收益');
});
