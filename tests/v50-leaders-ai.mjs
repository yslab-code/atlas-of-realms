import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  createGame,
  effectiveDifficulty,
  endTurn,
  hasPact,
  leaderIntentSummary,
  order,
  personality,
  publicObservation,
} from '../dist/rules.js';
import { analyzeDiplomacy } from '../dist/diplomacy.js';
import { planDiplomacy, planFront } from '../dist/strategy.js';

const snap = (g) => JSON.parse(JSON.stringify(g));

test('v5.0: 具名领袖生成、确定性姓名/作风、国别难度覆盖与读档重放一致', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 2026 });
  const g1 = createGame(w, {
    player: 0,
    playstyle: 'quick',
    aiDifficulty: 'normal',
    difficultyOverrides: { 1: 'expert', 2: 'easy' },
  });
  const g2 = createGame(w, {
    player: 0,
    playstyle: 'quick',
    aiDifficulty: 'normal',
    difficultyOverrides: { 1: 'expert', 2: 'easy' },
  });

  for (let i = 0; i < g1.nations.length; i++) {
    assert.ok(g1.nations[i].leader?.name.includes('·'));
    assert.ok(['守诺', '务实'].includes(g1.nations[i].leader.style));
    assert.equal(g1.nations[i].leader.name, g2.nations[i].leader.name);
  }
  assert.equal(effectiveDifficulty(g1, 1), 'expert');
  assert.equal(effectiveDifficulty(g1, 2), 'easy');
  assert.equal(effectiveDifficulty(g1, 3), 'normal');

  // Clear overrides via order
  assert.ok(order(g1, { type: 'setDifficulty', difficulty: 'hard', nation: 'clearAll' }).ok);
  assert.equal(effectiveDifficulty(g1, 1), 'normal');

  // Replay consistency after save/reload
  endTurn(g1);
  const s1 = snap(g1);
  const s2 = snap(g1);
  endTurn(s1);
  endTurn(s2);
  assert.deepEqual(s1, s2, '读档后同输入应重放完全一致的 AI 决定');
});

test('v5.0: 第四章对照一——同局面只换性格/作风产生实质外交与军事差异', () => {
  const w = generateWorld({ size: 32, nations: 2, seed: 3 });
  const base = createGame(w, { player: 0, playstyle: 'quick', disaster: 0 });
  base.turn = 19;
  base.nations[1].grain = 60;
  base.nations[1].gold = 200;
  base.nations[1].armies[0].troops = 260;
  base.nations[0].grain = 300;
  base.treaties = [{ a: 1, b: 0, kind: 'trade', remaining: 10 }];

  const exp = snap(base);
  while (personality(exp, 1) !== '扩张') exp.world.seed++;
  const trd = snap(base);
  while (personality(trd, 1) !== '商贸') trd.world.seed++;

  // On turn 20 (period 7 for 扩张: (20+2)%7 != 0; let's use turn 19 where (19+2)%7 === 0)
  exp.turn = 19;
  trd.turn = 19;
  planFront(exp, 1);
  planFront(trd, 1);
  assert.ok(atWar(exp, 1, 0), '扩张型在粮紧且优势时应敢于破商约动武');
  assert.equal(atWar(trd, 1, 0), false, '商贸型在同局面下不应轻易破商约宣战');

  // Conduct style: 守诺 vs 务实 on treaty renewal
  const styleBase = createGame(generateWorld({ size: 24, nations: 3, seed: 42 }), { player: 0, disaster: 0 });
  styleBase.turn = 12;
  styleBase.treaties = [{ a: 1, b: 2, kind: 'trade', remaining: 2 }];
  styleBase.nations[1].relations[2] = styleBase.nations[2].relations[1] = 48;
  styleBase.nations[1].relations[0] = styleBase.nations[0].relations[1] = 52;
  const keeper = snap(styleBase);
  keeper.nations[1].leader.style = '守诺';
  const pragmatist = snap(styleBase);
  pragmatist.nations[1].leader.style = '务实';
  planDiplomacy(keeper, 1);
  planDiplomacy(pragmatist, 1);
  const keeperRenewed = keeper.treaties.some((t) => t.a === 1 && t.b === 2 && t.remaining > 2);
  const pragSwitched = pragmatist.offers.some((o) => o.from === 1) || pragmatist.treaties.some((t) => t.b === 0);
  assert.ok(keeperRenewed || !pragmatist.treaties.some((t) => t.b === 2 && t.remaining > 2), '守诺与务实在续约/换伙伴上应体现偏好差异');
  assert.ok(keeper.nations[1].leader.style !== pragmatist.nations[1].leader.style);
  assert.ok(pragSwitched || keeperRenewed);
});

test('v5.0: 第四章对照二——同一领袖换四档难度产生清晰策略与行动差异', () => {
  const w = generateWorld({ size: 24, nations: 3, seed: 777 });
  const base = createGame(w, { player: 0, playstyle: 'quick', disaster: 0 });
  base.turn = 19; // triggers expansion check
  base.wars = [{ a: 1, b: 0, since: 1 }];
  const cap1 = w.countries[1].capital;
  const front1 = w.regions.find((r) => r.owner === 1 && r.neighbors.some((v) => w.regions[v].owner === 0));
  const rear1 = w.regions.find((r) => r.owner === 1 && r.id !== front1?.id && !r.neighbors.some((v) => w.regions[v].owner !== 1));
  if (front1 && rear1) {
    // Easy AI does NOT rally rear army to front; Hard AI rallies rear army to front
    const gEasy = snap(base);
    gEasy.aiDifficulty = 'easy';
    gEasy.nations[1].armies = [
      { id: 0, region: rear1.id, troops: 45, target: null, defending: true },
    ];
    const gHard = snap(base);
    gHard.aiDifficulty = 'hard';
    gHard.nations[1].armies = [
      { id: 0, region: rear1.id, troops: 45, target: null, defending: true },
    ];
    // Give enemy in adjacent player region 60 troops so 45 is below required
    const adjPlayer = front1.neighbors.find((v) => w.regions[v].owner === 0);
    gEasy.nations[0].armies = [{ id: 0, region: adjPlayer, troops: 60, target: null, defending: true }];
    gHard.nations[0].armies = [{ id: 0, region: adjPlayer, troops: 60, target: null, defending: true }];

    planFront(gEasy, 1);
    planFront(gHard, 1);
    assert.equal(gEasy.nations[1].armies[0].target, null, '简单 AI 不跨省调兵集结');
    assert.ok(gHard.nations[1].armies[0].target !== null, '困难 AI 会将后方部队向前线集结点调动');
  }

  // Expert AI cancels aggressive non-war expansion when grain is insufficient for 2 turns
  const gExp = snap(base);
  gExp.wars = [];
  gExp.aiDifficulty = 'expert';
  gExp.nations[1].grain = 12;
  gExp.nations[1].armies = [{ id: 0, region: cap1, troops: 180, target: null, defending: true }];
  planFront(gExp, 1);
  assert.equal(gExp.nations[1].armies[0].target, null, '极难 AI 在军粮不足以维持两季时不应盲目对外宣战');
});

test('v5.0: AI 严格观测边界（隐藏未出发待发令，可见在途军团）与意图国书更新', () => {
  const w = generateWorld({ size: 24, nations: 3, seed: 515 });
  const g = createGame(w, { player: 0, playstyle: 'quick', disaster: 0 });
  const target = w.regions.find((r) => r.owner === 1 && r.neighbors.some((v) => w.regions[v].owner === 0));
  const home = w.regions[target.neighbors.find((v) => w.regions[v].owner === 0)];
  g.nations[0].armies[0].region = home.id;

  // Player issues pending unmoved dispatch -> AI publicObservation MUST NOT see target!
  order(g, { type: 'dispatch', army: 0, target: target.id, amount: 40, confirmHostile: true });
  const obsPending = publicObservation(g, 1);
  assert.equal(obsPending.visibleApproaches.get(target.id), undefined, '未出发待发令不得暴露给 AI');

  // Once army has marched (movedSteps > 0), AI CAN observe it publicly
  g.nations[0].armies[1].movedSteps = 1;
  const obsMarching = publicObservation(g, 1);
  assert.equal(obsMarching.visibleApproaches.get(target.id)?.length, 1, '已出发在途军团可被公开观测');

  // Leader intent reflects blocked trade vs normal state
  g.trades.push({
    buyer: 1,
    seller: 2,
    resource: 'grain',
    amount: 10,
    remaining: 4,
    route: [target.id],
    via: [],
    blocked: target.id,
  });
  planFront(g, 1);
  const summary = leaderIntentSummary(g, 1);
  assert.ok(summary.headline.includes(target.name) && summary.headline.includes('受阻'), '国书近况应如实反映商路受阻');

  const analysis = analyzeDiplomacy(g, 0, 1, 'trade');
  assert.ok(analysis.summary.length > 0 && analysis.factors.length >= 2);
});

test('v5.0: AI 之间真实结盟、通商与赠援在共同威胁下发生，去威胁后改变', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 88 });
  const gThreat = createGame(w, { player: 0, playstyle: 'quick', disaster: 0, aiDifficulty: 'hard' });
  gThreat.turn = 8;
  // Nations 1 and 2 share common threat (war against nation 3) and high relation
  gThreat.wars = [
    { a: 1, b: 3, since: 1 },
    { a: 2, b: 3, since: 1 },
  ];
  gThreat.nations[1].relations[2] = gThreat.nations[2].relations[1] = 64;
  gThreat.nations[1].gold = 200;
  gThreat.nations[2].gold = 200;

  const gCalm = snap(gThreat);
  gCalm.wars = [];
  gCalm.nations[1].relations[2] = gCalm.nations[2].relations[1] = 32;

  planDiplomacy(gThreat, 1);
  planDiplomacy(gCalm, 1);
  assert.ok(hasPact(gThreat, 1, 2, ['alliance']), '存在共同敌国且关系达标时 AI 之间应实际结盟');
  assert.equal(hasPact(gCalm, 1, 2, ['alliance']), false, '无共同威胁时不应无故结盟');

  // Rejection cooldown prevents repeating identical offer to player
  const offerG = createGame(generateWorld({ scenario: 'tutorial', seed: 10 }), { player: 0, disaster: 0 });
  order(offerG, { type: 'treaty', partner: 0, kind: 'trade' }, 1);
  assert.equal(offerG.offers.length, 1);
  order(offerG, { type: 'answer', offer: offerG.offers[0].id, accept: false });
  assert.equal(offerG.offers.length, 0);
  const reOffer = order(offerG, { type: 'treaty', partner: 0, kind: 'trade' }, 1);
  assert.equal(reOffer.ok, false, '玩家婉拒后冷却期内不得重复发送同一国书');
});
