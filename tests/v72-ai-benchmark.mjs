import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  createGame,
  endTurn,
  isGame,
  order,
  publicObservation,
} from '../dist/rules.js';
import { planDiplomacy, planFront } from '../dist/strategy.js';

test('v7.2: 防御同盟与合纵的宣战联防响应（含教学期隔离）', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7201, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  // Nation 1 & Nation 2 are formally allied; both well supplied
  g.nations[2].grain = 200;
  g.nations[2].armies[0].troops = 80;
  g.treaties.push({ a: 1, b: 2, kind: 'alliance', remaining: 12 });

  const relBefore = g.nations[2].relations[1];
  // Player (0) declares war on Nation 1 -> Nation 2 must respond via alliance
  const decl = order(g, { type: 'declare', partner: 1 });
  assert.ok(decl.ok, decl.message);
  assert.equal(atWar(g, 0, 1), true);
  assert.equal(atWar(g, 2, 0), true, '防御同盟国应在被宣战时自动参战驰援');
  assert.ok(g.nations[2].relations[1] > relBefore, '践约参战应提升盟友交情');
  assert.ok(g.report.some((line) => line.includes('盟约响应') || line.includes('践约')), '国报应记录盟友践约参战');

  // Tutorial scenario keeps call-to-arms skipped while story active
  const tut = createGame(w, { player: 0, story: 'tutorial', disaster: 0 });
  tut.treaties.push({ a: 1, b: 2, kind: 'alliance', remaining: 12 });
  tut.nations[2].grain = 200;
  tut.nations[2].armies[0].troops = 80;
  assert.ok(order(tut, { type: 'declare', partner: 1 }).ok);
  assert.equal(atWar(tut, 0, 1), true);
  assert.equal(atWar(tut, 2, 0), false, '教学期不应意外拉入无关同盟参战');
});

test('v7.2: AI recover 与 ally 目标激活及外交响应', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7202, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0, aiDifficulty: 'hard' });
  // Trigger 'recover' goal on Nation 1 via low grain
  g.nations[1].grain = 20;
  g.wars = [{ a: 1, b: 2, since: 1 }];
  planFront(g, 1);
  assert.equal(g.nations[1].leader?.goal?.kind, 'recover', '低粮危机时应激活 recover 战略目标');
  assert.ok(publicObservation(g, 1).nationTroops[1] >= 0);

  // Trigger 'ally' goal when another nation is near victory and peaceful
  const gAlly = createGame(generateWorld({ size: 24, nations: 4, seed: 7203, disasters: 0 }), {
    player: 0,
    playstyle: 'quick',
    victory: 'unity',
    disaster: 0,
    aiDifficulty: 'hard',
  });
  const regions = gAlly.world.regions;
  const capitals = new Set(gAlly.world.countries.map(c => c.capital));
  assert.deepEqual([regions[0].owner, regions[11].owner], [1, 2]);
  assert.ok(regions[0].neighbors.includes(11), '两国须保持外交接壤');
  const needed = Math.ceil(regions.length * 0.45) - regions.filter(r => r.owner === 3).length;
  for (const r of regions.filter(r => r.owner !== 3 && !capitals.has(r.id) && r.id !== 0 && r.id !== 11).slice(0, needed)) {
    r.owner = 3;
  }
  gAlly.nations[1].grain = 400;
  gAlly.nations[1].gold = 300;
  gAlly.nations[1].relations[2] = gAlly.nations[2].relations[1] = 85;
  gAlly.treaties = [];
  gAlly.turn = 2;
  assert.ok(publicObservation(gAlly, 1).nearVictoryNations.includes(3));
  planFront(gAlly, 1);
  assert.equal(gAlly.nations[1].leader.goal.kind, 'ally');
  assert.equal(gAlly.nations[1].leader.goal.targetNation, 3);
  planDiplomacy(gAlly, 1);
  assert.ok(gAlly.treaties.some(t => t.a === 1 && t.b === 2 && t.kind === 'coalition' && t.against === 3));
  assert.ok(isGame(gAlly));
});

test('v7.2: 多随机种子无头 AI 压力跑盘（3 种子 × 40 季）保持稳定与活跃', () => {
  const t0 = Date.now();
  let totalCaptures = 0;
  for (const [seed, diff] of [
    [7210, 'normal'],
    [7211, 'hard'],
    [7212, 'expert'],
  ]) {
    const w = generateWorld({ size: 32, nations: 4, seed });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', aiDifficulty: diff });
    for (let i = 0; i < 40; i++) {
      const prevOwners = g.world.regions.map((r) => r.owner);
      endTurn(g);
      for (const r of g.world.regions) {
        if (r.owner !== prevOwners[r.id]) totalCaptures++;
      }
    }
    assert.equal(isGame(g), true, `种子 ${seed} (${diff}) 40 季后状态应保持合法`);
    // AI should have progressed at least some research or buildings
    const aiTechSum = g.nations.slice(1).reduce((s, n) => s + n.tech.reduce((a, b) => a + b, 0), 0);
    assert.ok(aiTechSum > 0, `种子 ${seed} AI 应稳定推进科技研究`);
  }
  const elapsed = Date.now() - t0;
  assert.ok(totalCaptures >= 1, `多局高难 AI 对局应产生疆域争夺 (总易主 ${totalCaptures})`);
  assert.ok(elapsed < 8000, `120 季跑盘耗时应在合理范围 (${elapsed}ms)`);
});
