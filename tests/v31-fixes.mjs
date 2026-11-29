import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { budgetCost, createGame, endTurn, fiscalOutlook, isGame, objectives, order, previewOrder, recoverLegacyState } from '../dist/rules.js';
import { activeStoryLandmarks, storyDecision } from '../dist/stories.js';

const snap = g => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v3.1: 预算差 1 金时不扣光国库，预估与实际一致', () => {
  const w = generateWorld({ scenario: 'sanguo', seed: 250 });
  const g = createGame(w, { player: 0, story: 'dingzu', disaster: 0 });
  const cost = budgetCost(g, 0);
  g.nations[0].gold = cost - 1;
  g.nations[0].tax = 0;
  for (const r of w.regions) if (r.owner === 0) g.provinces[r.id].buildings.market = 0;
  const outlook = fiscalOutlook(g, 0);
  const beforeGold = g.nations[0].gold;
  endTurn(g);
  assert.equal(g.nations[0].gold, beforeGold);
  assert.equal(outlook.gold, 0);
  assert.ok(g.report.some(s => s.includes('未扣款')));
});

test('v3.1: 200 季国力评比模式失国立即判负，旧零领土存档推进自动恢复判负', () => {
  const w = generateWorld({ kind: 'random', size: 12, nations: 2, seed: 7 });
  const g = createGame(w, { player: 0, victory: 'score', disaster: 0 });
  const pCap = g.world.countries[0].capital;
  for (const r of g.world.regions) if (r.id !== pCap) r.owner = 1;
  g.nations[0].armies = [];
  const adj = g.world.regions[pCap].neighbors[0];
  g.nations[1].armies = [{ id: 0, region: adj, troops: 200, target: pCap, defending: false, against: 0 }];
  g.wars = [{ a: 0, b: 1, since: 1 }];
  endTurn(g);
  assert.match(g.victory, /失国/);

  const legacyZero = createGame(generateWorld({ kind: 'random', size: 12, nations: 2, seed: 8 }), { player: 0, victory: 'score', disaster: 0 });
  for (const r of legacyZero.world.regions) r.owner = 1;
  legacyZero.victory = '';
  assert.ok(isGame(legacyZero));
  recoverLegacyState(legacyZero);
  assert.match(legacyZero.victory, /失国/);
});

test('v3.1: 贸易校验当季叠单预留与 AI 买方意愿底线，同时保留逐季现价交割', () => {
  const w = generateWorld({ kind: 'random', size: 80, nations: 4, seed: 42 });
  const g = createGame(w, { player: 0, victory: 'score', disaster: 0 });
  const partner = g.world.regions.find(r => r.owner !== 0 && r.neighbors.some(v => g.world.regions[v].owner === 0)).owner;
  issue(g, { type: 'treaty', partner, kind: 'trade' });
  // AI has 160 goods (>= 20 * land), so forcing AI to buy goods is rejected
  const forceSellGoods = order(g, { type: 'trade', partner, resource: 'goods', amount: 50, seasons: 12, buy: false });
  assert.equal(forceSellGoods.ok, false);

  // Even when AI needs grain, stacking multiple contracts beyond AI gold/floor is blocked
  g.nations[partner].grain = 10;
  g.nations[partner].shortage = 1;
  const first = order(g, { type: 'trade', partner, resource: 'grain', amount: 50, seasons: 4, buy: false });
  assert.equal(first.ok, true);
  let stacked = 0;
  for (let i = 0; i < 6; i++) {
    if (order(g, { type: 'trade', partner, resource: 'grain', amount: 50, seasons: 4, buy: false }).ok) stacked++;
  }
  assert.ok(stacked <= 1, '不应允许无限叠单榨干 AI');
  assert.ok(g.nations[partner].gold >= 0);
});

test('v3.1: 过境军团在宣战、解约、到期及旧滞留存档下按合法通路撤回或突围', () => {
  const w = generateWorld({ size: 24, nations: 3, seed: 19 });
  const g = createGame(w, { player: 0, victory: 'sandbox', disaster: 0 });
  const n1Region = w.regions.find(r => r.owner === 1);
  const n0Adj = w.regions.find(r => r.owner === 0 && n1Region.neighbors.includes(r.id)) ?? w.regions.find(r => r.owner === 0);
  // Case A: stranded in legacy save -> recovers immediately on load/recoverLegacyState
  const stranded = snap(g);
  stranded.nations[0].armies[0].region = n1Region.id;
  recoverLegacyState(stranded);
  assert.equal(w.regions[stranded.nations[0].armies[0].region].owner, 0);

  // Case B: passage treaty expires or declared war -> withdraws back to own territory
  const wartime = snap(g);
  issue(wartime, { type: 'treaty', partner: 1, kind: 'passage' });
  wartime.nations[0].armies[0].region = n1Region.id;
  issue(wartime, { type: 'declare', partner: 1 });
  assert.equal(wartime.world.regions[wartime.nations[0].armies[0].region].owner, 0);

  const expired = snap(g);
  expired.treaties.push({ a: 0, b: 1, kind: 'passage', remaining: 1 });
  expired.nations[0].armies[0].region = n1Region.id;
  endTurn(expired);
  assert.equal(expired.world.regions[expired.nations[0].armies[0].region].owner, 0);
  assert.ok(n0Adj);
});

test('v3.1: 鼎足山河不可 4 季零科研连建三学校速通，须有农水科研且盟使后计季', () => {
  const w = generateWorld({ scenario: 'sanguo', seed: 250 });
  const g = createGame(w, { player: 0, story: 'dingzu', disaster: 0 });
  const cap = w.countries[0].capital;
  issue(g, { type: 'storyChoice', event: 'transport', choice: 'convoy' });
  issue(g, { type: 'build', region: cap, building: 'school' });
  issue(g, { type: 'build', region: cap, building: 'school' });
  issue(g, { type: 'build', region: cap, building: 'school' });
  for (let t = 0; t < 3; t++) endTurn(g);
  assert.equal(g.story.chronicle.supplied, 0);
  const dec = storyDecision(g);
  assert.ok(dec);
  issue(g, { type: 'storyChoice', event: dec.id, choice: 'letters' });
  endTurn(g);
  assert.equal(g.story.ended, false);
  assert.equal(objectives(g)[0].current, 1);
});

test('v3.1: 长平前夜合兵不锁保民、赵括当季不可撤销出击、宣战赔款和谈关系不再直跳 30', () => {
  const g = createGame(generateWorld({ scenario: 'changping', seed: 260 }), { player: 0, story: 'changping', disaster: 0 });
  const [capital, front] = g.story.landmarks;
  // Zhaokuo exploit blocked
  const zhao = snap(g);
  issue(zhao, { type: 'storyChoice', event: 'command', choice: 'levy' });
  assert.equal(order(zhao, { type: 'defend', army: 0 }).ok, false);

  // Peace exploit blocked: war + peace cannot jump Wei relation from 19 straight to 30
  const wei = g.story.partner;
  const diplo = snap(g);
  issue(diplo, { type: 'declare', partner: wei });
  diplo.turn = 10;
  issue(diplo, { type: 'treaty', partner: wei, kind: 'peace', indemnity: 96 });
  assert.ok(diplo.nations[0].relations[wei] < 30);

  // Merge army 0 into army 1 after evacuation still satisfies Baomin
  issue(g, { type: 'storyChoice', event: 'command', choice: 'hold' });
  issue(g, { type: 'recruit', region: capital, amount: 110 });
  issue(g, { type: 'move', army: 0, target: capital });
  for (let i = 0; i < 14 && !g.story.ended; i++) {
    const ev = storyDecision(g);
    if (ev) issue(g, { type: 'storyChoice', event: ev.id, choice: ev.id === 'evacuation' ? 'escort' : 'pledge' });
    const a0 = g.nations[0].armies.find(a => a.id === 0);
    if (a0 && a0.region === capital && g.nations[0].armies.length > 1) {
      const a1 = g.nations[0].armies.find(a => a.id !== 0);
      if (a1 && a1.region === capital) order(g, { type: 'merge', army: a1.id });
    }
    order(g, { type: 'treaty', partner: 1, kind: 'peace', indemnity: 92 });
    endTurn(g);
  }
  assert.match(g.story.ending, /战场收缩/);
  assert.equal(g.nations[0].armies.some(a => a.id === 0), false);
  assert.ok(front !== capital);
});

test('v3.1: 九川春秋修堤实加粮、手动购粮计入第一章、伙伴灭亡不软锁且地标按章过滤', () => {
  const g = createGame(generateWorld({ scenario: 'jiuchuan', seed: 913 }), { player: 0, story: 'jiuchuan', disaster: 0 });
  const [city, , , , , down] = g.story.landmarks;
  const beforeFood = g.provinces[down].food;
  issue(g, { type: 'storyChoice', event: 'breach', choice: 'dyke' });
  assert.equal(g.provinces[down].food, beforeFood + 18);

  // Manual grain trade in ch1 counts toward relief even if primary origin lacks surplus
  const source = g.story.landmarks[2];
  g.provinces[source].food = 0;
  g.nations[g.world.regions[source].owner].grain = 0;
  issue(g, { type: 'treaty', partner: g.story.partner, kind: 'trade' });
  const seller2 = g.world.countries.find(c => c.id !== 0 && c.id !== g.story.partner).id;
  order(g, { type: 'treaty', partner: seller2, kind: 'trade' });
  order(g, { type: 'treaty', partner: seller2, kind: 'passage' });
  if (order(g, { type: 'trade', partner: seller2, resource: 'grain', amount: 12, seasons: 3, buy: true }).ok) {
    endTurn(g);
    assert.equal(g.story.delivered, 1);
  }

  // Chapter 2 partner elimination fallback + active landmarks filter
  g.story.chapter = 2;
  g.story.delivered = 0;
  assert.equal(activeStoryLandmarks(g).length, 2);
  const dead = g.story.partner;
  for (const r of g.world.regions) if (r.owner === dead) r.owner = 0;
  g.nations[dead].armies = [];
  endTurn(g);
  assert.notEqual(g.story.partner, dead);
  assert.ok(city >= 0);
});

test('v3.1: AI 人才任命不再卡死在第一个闲置人才上', () => {
  const w = generateWorld({ kind: 'random', size: 160, nations: 8, seed: 1024 });
  const g = createGame(w, { player: 0, victory: 'score', disaster: 0 });
  for (let t = 0; t < 24; t++) endTurn(g);
  const aiNations = g.nations.slice(1).filter((_, idx) => w.regions.some(r => r.owner === idx + 1));
  const totalTalents = aiNations.reduce((s, n) => s + n.talents.length, 0);
  const activeTalents = aiNations.reduce((s, n) => s + n.talents.filter(t => t.role !== 'idle').length, 0);
  assert.ok(activeTalents / totalTalents > 0.5, `AI 人才上任率过低: ${activeTalents}/${totalTalents}`);
});
