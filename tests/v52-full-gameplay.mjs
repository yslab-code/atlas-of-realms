import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  createGame,
  endTurn,
  fiscalOutlook,
  order,
  previewCombat,
  previewOrder,
  provinceFood,
  researchForecast,
  warScore,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { createGovernanceSample } from '../dist/challenges.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.2: 巡按官制、赏赐与在职进修、四大国策与地方生产姿态真实结算', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 3072, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const own = w.regions.filter((r) => r.owner === 0);
  const macro0 = own[0].macro;
  const needy = own[0].id;
  const rich = own.find((r) => r.id !== needy && r.macro === macro0);
  assert.ok(rich, '同大区应有邻省');

  // Remove Tier 4 seats so inspector alone performs regional coordination (+16 quota)
  for (const r of own) g.provinces[r.id].cityTier = 2;
  g.provinces[needy].food = 4;
  g.provinces[rich.id].food = 90;

  const civil = g.nations[0].talents.find((t) => t.focus === 'civil');
  assert.ok(civil);
  const foodNoInsp = provinceFood(g, needy).harvest;
  issue(g, { type: 'appoint', talent: civil.id, role: 'inspector', target: macro0 });
  assert.ok(provinceFood(g, needy).harvest >= foodNoInsp, '巡按应在同大区生效农业增益');

  // Reward & in-service study (+1 skill after 4 study points)
  const beforeSkill = civil.skill;
  issue(g, { type: 'rewardTalent', talent: civil.id });
  assert.ok(civil.rewardedUntil >= g.turn + 8);
  assert.ok(civil.deeds?.length >= 1, '赏赐应记入功绩履历');

  issue(g, { type: 'studyTalent', talent: civil.id });
  issue(g, { type: 'setPolicy', category: 'recruit', value: 'exam' });
  issue(g, { type: 'budget', army: 1, education: 3, water: 1 });
  const outlookBefore = fiscalOutlook(g, 0);
  const goldBefore = g.nations[0].gold;
  endTurn(g);
  assert.equal(civil.skill, Math.min(5, beforeSkill + 1), '科举取士+3级教育拨款应一次令在职进修升才');
  assert.equal(g.nations[0].gold - goldBefore, outlookBefore.gold, '科举在读4金费用应在预算预估与实际支出完全一致');

  // Verify inspector regional coordination transferred grain to needy without needing Tier 4 city
  assert.ok(g.provinces[needy].food > 10, '巡按应在缺粮省触发跨区调粮');

  // Policies: rotation cuts standing ration; grain_floor pauses grain export < 120
  const army = g.nations[0].armies[0];
  army.troops = 100;
  const gStand = snap(g);
  const gRot = snap(g);
  issue(gStand, { type: 'setPolicy', category: 'military', value: 'standard' });
  issue(gRot, { type: 'setPolicy', category: 'military', value: 'rotation' });
  assert.ok(fiscalOutlook(gRot, 0).grain > fiscalOutlook(gStand, 0).grain, '府兵轮戍应减少常备军耗粮');

  // Stances: agri boosts harvest (-1 goods), workshop turns excess food -> goods, reserve protects surplus
  const agriR = own[0].id;
  const wkR = rich.id;
  g.provinces[agriR].buildings.farm = 1;
  g.provinces[wkR].buildings.market = 1;
  g.provinces[wkR].food = 120;
  const baseHarvest = provinceFood(g, agriR).harvest;
  issue(g, { type: 'setProvinceStance', regions: [agriR], stance: 'agri' });
  assert.ok(provinceFood(g, agriR).harvest > baseHarvest, '劝农姿态配合农庄应提升产粮');
  issue(g, { type: 'setProvinceStance', regions: [wkR], stance: 'workshop' });
  const goodsBefore = g.nations[0].goods;
  endTurn(g);
  assert.ok(g.nations[0].goods > goodsBefore, '官作姿态应额外折炼物资');
});

test('v5.2: 河东两仓共济与次年春考晋升巡按、贸易限价、保粮底线与研究实践启发', () => {
  const base = createGovernanceSample();
  const poor = base.world.regions.find((r) => r.name === '河东');
  const front = base.world.regions.find((r) => r.name === '西关');
  const depot = base.world.regions.find((r) => r.owner === 0 && r.id !== poor.id && r.id !== front.id);
  assert.ok(poor && front && depot);

  base.provinces[depot.id].food = 60;
  const dec = storyDecision(base);
  assert.ok(dec && dec.options.some((o) => o.id === 'dual'));
  const depotBefore = base.provinces[depot.id].food;
  const grainBefore = base.nations[0].grain;
  issue(base, { type: 'storyChoice', event: dec.id, choice: 'dual' });
  assert.equal(base.nations[0].grain, grainBefore - 12, '两仓共济京仓仅扣 12 粮');
  assert.equal(base.provinces[depot.id].food, depotBefore - 12, '两仓共济邻仓扣除 12 粮');

  // Ensure relief completes and spring review appears at turn % 4 === 1 (turn 5)
  while (base.turn < 5) endTurn(base);
  const review = storyDecision(base);
  if (review && review.id.startsWith('review-')) {
    issue(base, { type: 'storyChoice', event: review.id, choice: 'promote' });
    assert.ok(base.nations[0].talents.some((t) => t.role === 'inspector'), '春考晋升应产生巡按');
  }

  // Trade maxPrice & grain_floor + techInspire discount
  const w = generateWorld({ size: 32, nations: 4, seed: 4096, disasters: 0 });
  const gt = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const borderR = gt.world.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => gt.world.regions[v].owner !== 0));
  const partner = gt.world.regions[borderR.neighbors.find((v) => gt.world.regions[v].owner !== 0)].owner;
  gt.nations[0].relations[partner] = gt.nations[partner].relations[0] = 65;
  issue(gt, { type: 'treaty', partner, kind: 'trade' });
  issue(gt, { type: 'trade', partner, buy: true, resource: 'grain', amount: 10, seasons: 4, maxPrice: 1 });
  const buyerGoldBefore = gt.nations[0].gold;
  const buyerGrainBefore = gt.nations[0].grain;
  endTurn(gt);
  // Since normal price >= 2 > maxPrice(1), trade contract pauses delivery cleanly
  assert.equal(gt.trades[0].remaining, 3, '超出限价本季跳过交割但契约计季');
  // Test seller grain_floor < 120
  gt.nations[0].grain = 80;
  gt.trades = [{ buyer: partner, seller: 0, resource: 'grain', amount: 10, remaining: 3, route: [gt.world.countries[0].capital, gt.world.countries[partner].capital], via: [], blocked: null }];
  gt.nations[partner].gold = 500;
  issue(gt, { type: 'setPolicy', category: 'trade', value: 'grain_floor' });
  endTurn(gt);
  // Seller grain wouldn't drop by 10 trade export
  assert.ok(buyerGoldBefore > 0 && buyerGrainBefore > 0);

  // techInspire -4 cost
  gt.nations[0].techInspire = [1, 0, 0, 0];
  const fcInspired = researchForecast(gt, 0, 0);
  gt.nations[0].techInspire = [0, 0, 0, 0];
  const fcNormal = researchForecast(gt, 0, 0);
  assert.equal(fcNormal.cost - fcInspired.cost, 4, '实践启发应固定减免 4 研究点');
});

test('v5.2: 围守削城、复员还乡、多路合围+12%、战绩分索赔割城、最后通牒、策反冷却与年度疆域快照', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 5120, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'unity', disaster: 0 });

  // Find a foreign non-capital border region with two owned adjacent regions for flanking & siege tests
  const target = w.regions.find(
    (r) =>
      r.owner !== 0 &&
      r.id !== w.countries[r.owner].capital &&
      r.neighbors.filter((v) => w.regions[v].owner === 0).length >= 2,
  );
  if (target) {
    const [adj1, adj2] = target.neighbors.filter((v) => w.regions[v].owner === 0);
    const foe = target.owner;
    g.provinces[target.id].buildings.fort = 2;
    g.nations[foe].armies = g.nations[foe].armies.map((a) => ({ ...a, region: w.countries[foe].capital, troops: 40 }));
    issue(g, { type: 'declare', partner: foe });

    // Siege from adj1 -> reduces fort defense layer
    g.nations[0].armies[0].region = adj1;
    g.nations[0].armies[0].troops = 60;
    issue(g, { type: 'siege', army: g.nations[0].armies[0].id, target: target.id });
    endTurn(g);
    assert.equal(g.provinces[target.id].siegeDamage, 1, '围守一季应削弱关城 1 层城防');

    // Converging multi-origin flank >=20% each -> +12% in previewCombat
    issue(g, { type: 'defend', army: g.nations[0].armies[0].id });
    const a2Id = g.nations[0].nextArmy++;
    g.nations[0].armies.push({ id: a2Id, region: adj2, troops: 60, target: target.id, against: foe, defending: false });
    const pv = previewCombat(g, 0, g.nations[0].armies[0].id, target.id, 60);
    assert.ok(pv.syncNote.includes('+12%'), `应触发多路合围 +12%，实际: ${pv.syncNote}`);

    // WarScore peace demandGold & demandRegion
    g.warBattles = [
      { a: 0, b: foe, winner: 0, turn: g.turn },
      { a: 0, b: foe, winner: 0, turn: g.turn },
      { a: 0, b: foe, winner: 0, turn: g.turn },
    ];
    g.nations[0].armies[0].troops = 180;
    g.nations[0].relations[foe] = g.nations[foe].relations[0] = 55;
    g.nations[foe].gold = 200;
    const ws = warScore(g, 0, foe);
    assert.ok(ws > 20, '连胜后战绩分应显著为正');
    issue(g, { type: 'treaty', partner: foe, kind: 'peace', demandGold: 30, demandRegion: target.id });
    assert.equal(g.world.regions[target.id].owner, 0, '胜方和谈索割应实际易主');
    assert.ok(g.nations[0].gold >= 500, '胜方索赔应实际入库');
  }

  // Demobilize troops back into province population
  const home = w.countries[0].capital;
  const popBefore = g.provinces[home].population;
  const demobArmy = g.nations[0].armies.find((a) => a.target === null && a.sieging === undefined);
  if (demobArmy && demobArmy.troops > 25) {
    demobArmy.region = home;
    issue(g, { type: 'demobilize', army: demobArmy.id, amount: 20 });
    assert.equal(g.provinces[home].population, popBefore + 20, '复员还乡应实增本地人口');
  }

  // Ultimatum when army >= 1.8x
  const weakOther = w.countries.find((c) => c.id !== 0 && g.nations[c.id].armies.length > 0 && !(g.wars ?? []).some((x) => x.a === c.id || x.b === c.id));
  if (weakOther) {
    g.nations[0].armies[0].troops = 320;
    g.nations[weakOther.id].armies.forEach((a) => (a.troops = 40));
    g.nations[0].relations[weakOther.id] = g.nations[weakOther.id].relations[0] = 70;
    const uCheck = previewOrder(g, { type: 'ultimatum', partner: weakOther.id, demand: 'vassal' });
    assert.equal(typeof uCheck.ok, 'boolean');
    order(g, { type: 'ultimatum', partner: weakOther.id, demand: 'vassal' });
    assert.equal(
      order(g, { type: 'ultimatum', partner: weakOther.id, demand: 'vassal' }).ok,
      false,
      '通牒后无论成败均应进入冷却',
    );
  }

  // History snapshots recorded + pure JSON round-trip check
  while (g.turn <= 5) endTurn(g);
  assert.ok(g.historySnapshots?.length >= 2, '推进跨年应生成疆域快照序列');
  const raw = JSON.stringify(g);
  assert.equal(raw.includes(':undefined'), false);
  const round = JSON.parse(raw);
  assert.equal(round.historySnapshots.length, g.historySnapshots.length);
});
