import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  computeEndingRating,
  createGame,
  endTurn,
  fieldStrength,
  isGame,
  nationStage,
  order,
  provinceFood,
  recoverLegacyState,
  seat,
  talentLoyalty,
  talentStance,
  warScore,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';

const snap = (g) => JSON.parse(JSON.stringify(g));

test('v7.1: 四大兵种克制、整编、老兵星级与林地机制', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 7101, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const cap = seat(g, 0);
  const n = g.nations[0];
  n.gold = 500;
  n.goods = 300;
  n.grain = 600;

  // Recruit a new cavalry army at cap & retrain to verify retrainArmy
  const a0 = n.armies[0];
  a0.troops = 80;
  const plainReg = w.regions.find((r) => r.terrain === '平原' || r.terrain === '河谷') ?? w.regions[cap];
  const mtnReg = w.regions.find((r) => r.terrain === '山地') ?? w.regions[cap];
  const cavStrPlain = fieldStrength(g, 0, { ...a0, kind: 'cavalry' }, false, 500, false, 0, plainReg.id);
  const infStrPlain = fieldStrength(g, 0, { ...a0, kind: 'infantry' }, false, 500, false, 0, plainReg.id);
  assert.ok(cavStrPlain > infStrPlain, '骑兵在平原/河谷攻势应高于步卒');

  const cavStrMtn = fieldStrength(g, 0, { ...a0, kind: 'cavalry' }, false, 500, false, 0, mtnReg.id);
  const arcStrMtn = fieldStrength(g, 0, { ...a0, kind: 'archer' }, false, 500, false, 0, mtnReg.id);
  assert.ok(arcStrMtn > cavStrMtn, '弓弩在山地战力应显著优于骑兵');

  const vetStr = fieldStrength(g, 0, { ...a0, veterancy: 2 }, false, 500, false, 0, plainReg.id);
  assert.ok(vetStr > infStrPlain, '老兵星级应提升军团实战战力');

  const retrainRes = order(g, { type: 'retrainArmy', army: a0.id, kind: 'archer' });
  assert.ok(retrainRes.ok, retrainRes.message);
  assert.equal(a0.kind, 'archer');

  // Recruit specific kind creates matching army or reinforces same-kind army
  const recNav = order(g, { type: 'recruit', region: cap, amount: 25, kind: 'navy' });
  assert.ok(recNav.ok, recNav.message);
  assert.ok(n.armies.some((a) => a.kind === 'navy' && a.troops === 25));

  // 林地 +1 goods bonus under workshop/agri
  const forest = w.regions.find((r) => r.owner === 0 && r.terrain === '林地');
  if (forest) {
    g.provinces[forest.id].cityTier = 2;
    g.provinces[forest.id].buildings.farm = 1;
    g.provinces[forest.id].buildings.market = 1;
    order(g, { type: 'setProvinceStance', regions: [forest.id], stance: 'agri' });
    // ensure economy increases goods from forest
    const beforeGoods = n.goods;
    endTurn(g);
    assert.ok(n.goods >= beforeGoods);
  }
});

test('v7.1: 宣战目标与夺城战绩计入 warScore，合击二军可顺势进驻增援', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7102, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const border = w.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => w.regions[v].owner !== 0));
  assert.ok(border);
  const cap = border.id;
  const foeRegId = border.neighbors.find((v) => w.regions[v].owner !== 0);
  assert.ok(foeRegId !== undefined);
  const foe = w.regions[foeRegId].owner;

  const decl = order(g, { type: 'declare', partner: foe, goal: 'border' });
  assert.ok(decl.ok, decl.message);
  assert.equal(g.wars?.find((x) => x.a === 0 && x.b === foe)?.goal, 'border');

  const baseWs = warScore(g, 0, foe);
  const n = g.nations[0];
  n.grain = 500;
  n.armies[0].region = cap;
  n.armies[0].troops = 260;
  const second = { id: n.nextArmy++, region: cap, troops: 40, target: null, defending: true };
  n.armies.push(second);

  order(g, { type: 'move', army: n.armies[0].id, target: foeRegId });
  order(g, { type: 'move', army: second.id, target: foeRegId });
  endTurn(g);

  assert.equal(g.world.regions[foeRegId].owner, 0, '主力应当季夺下目标城池');
  assert.equal(second.region, foeRegId, '同期合击第二军应在城池易主后顺势进驻增援，而非中止白跑');
  assert.ok(n.armies[0].veterancy >= 1, '胜战主力应获老兵星级晋升');
  assert.ok(warScore(g, 0, foe) > baseWs, '夺城后 warScore 应明显提升');
});

test('v7.1: 政见专长加成、国策忠心联动、高阶托管、国势阶段与名臣录', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 7103, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const cap = seat(g, 0);
  const n = g.nations[0];

  // Governor stance specialty check
  const t0 = n.talents[0];
  t0.stance = 'agri';
  order(g, { type: 'appoint', talent: t0.id, role: 'governor', target: cap });
  const foodAgri = provinceFood(g, cap).harvest;
  t0.stance = 'frontier';
  const foodFront = provinceFood(g, cap).harvest;
  assert.equal(foodAgri, foodFront + 2, '重农守令应稳定带来 +2 基础农产');

  // Policy alignment loyalty shift
  t0.stance = 'agri';
  const loy0 = talentLoyalty(t0);
  order(g, { type: 'setPolicy', category: 'military', value: 'rotation' });
  assert.equal(talentLoyalty(t0), loy0 + 3, '颁行与守令政见相合之国策应 +3 忠心');

  // Upgraded autoGovern honors reserves & performs construction + logs chronicle
  n.gold = 350;
  n.goods = 250;
  order(g, { type: 'setAutoGovern', enabled: true, mode: 'economy', reserveGold: 240, reserveGoods: 180 });
  endTurn(g);
  assert.ok(n.gold >= 240, '托管扣款不得突破留金底线');
  assert.ok(n.goods >= 180, '托管耗物不得突破留物底线');

  // Nation stage & Retired Hall archiving + Ending Rating
  const stg = nationStage(g, 0);
  assert.ok(['立足', '兴国', '称雄', '帝国'].includes(stg.stage));

  const hero = n.talents[1] ?? t0;
  hero.skill = 5;
  hero.deeds = ['第1季：督筑关城', '第2季：平粜安民'];
  hero.retire = g.turn;
  endTurn(g);
  assert.ok(n.retiredHall?.some((r) => r.name === hero.name), '功勋/高才致仕后应入名臣录');

  g.victory = '统一胜利';
  g.outcome = 'victory';
  const rating = computeEndingRating(g);
  assert.ok(rating.epitaph.includes('气象'), '终局评级应包含国势阶段评语');
});

test('v7.1: 6 条状态驱动动态奏折事件与旧存档兼容性', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7104, disasters: 0 });
  const base = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  base.turn = 8;
  // Silence earlier generic petitions via councilHistory so we test each dynamic chain deterministically
  base.councilHistory = {
    loss: 8,
    flood: 8,
    drought: 8,
    frontier: 8,
    retention: 8,
    warlog: 8,
    surplus: 8,
    alliance: 8,
    harvestboom: 8,
    reform: 8,
    plague: 8,
  };

  // 1. hegemoncoalition
  const gHeg = snap(base);
  gHeg.recentCaptures = [
    { nation: 1, turn: 6 },
    { nation: 1, turn: 7 },
    { nation: 1, turn: 8 },
  ];
  assert.ok(storyDecision(gHeg)?.id.startsWith('hegemoncoalition-'));

  // 2. grainwar
  const gGrainWar = snap(base);
  gGrainWar.wars = [{ a: 0, b: 1, since: 5 }];
  gGrainWar.nations[0].grain = 10;
  assert.ok(storyDecision(gGrainWar)?.id.startsWith('grainwar-'));

  // 3. rampart
  const gRampart = snap(base);
  const myBorder = w.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => w.regions[v].owner !== 0));
  assert.ok(myBorder);
  const foeId = w.regions[myBorder.neighbors.find((v) => w.regions[v].owner !== 0)].owner;
  gRampart.provinces[myBorder.id].buildings.fort = 0;
  gRampart.nations[0].relations[foeId] = 20;
  assert.ok(storyDecision(gRampart)?.id.startsWith('rampart-'));

  // 4. convoy
  const gConvoy = snap(base);
  gConvoy.councilHistory.rampart = 8;
  gConvoy.trades.push({ buyer: 0, seller: 1, resource: 'grain', amount: 10, remaining: 3, route: [0, 1], via: [], blocked: null });
  assert.ok(storyDecision(gConvoy)?.id.startsWith('convoy-'));

  // 5. talentrecommend
  const gTal = snap(base);
  gTal.councilHistory.rampart = 8;
  gTal.nations[0].talents = gTal.nations[0].talents.slice(0, 2);
  gTal.nations[0].gold = 80;
  assert.ok(storyDecision(gTal)?.id.startsWith('talentrecommend-'));

  // 6. stabilize
  const gStab = snap(base);
  gStab.councilHistory.rampart = 8;
  gStab.councilHistory.talentrecommend = 8;
  gStab.provinces[seat(gStab, 0)].morale = 40;
  assert.ok(storyDecision(gStab)?.id.startsWith('stabilize-'));

  // Legacy compatibility without kind/veterancy/retiredHall/War.goal
  const legacy = snap(base);
  delete legacy.nations[0].retiredHall;
  for (const a of legacy.nations[0].armies) {
    delete a.kind;
    delete a.veterancy;
  }
  assert.equal(isGame(legacy), true);
  recoverLegacyState(legacy);
  assert.equal(isGame(legacy), true);
});
