import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  createGame,
  endTurn,
  isGame,
  objectives,
  order,
  recoverLegacyState,
} from '../dist/rules.js';
import {
  createChallenge,
  createQuickSample,
  inspectQuickOpening,
  recommendedQuickSeeds,
} from '../dist/challenges.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.0: 四道十二季挑战——提前胜、实走粮道与到期缺项诊断', () => {
  // 1. 夺关通粮：夺关后未送粮不胜，实送 ≥10 粮后立即结案
  const passG = createChallenge('challenge_pass');
  issue(passG, { type: 'dispatch', army: 0, target: 3, amount: 125, confirmHostile: true });
  endTurn(passG);
  assert.equal(passG.world.regions[3].owner, 0, '应已夺取东关');
  assert.equal(passG.victory, '', '只攻下关城尚未送粮时不应提前胜');
  assert.ok(objectives(passG)[1].text.includes('还差此步'));
  issue(passG, { type: 'transfer', from: 0, to: 7, amount: 15 });
  endTurn(passG);
  assert.match(passG.victory, /挑战成功.*夺取东关/);

  // 2. 守住西关：和谈结束战争后连续两季有粮守关提前胜；临时停战不提前胜
  const holdPeace = createChallenge('challenge_hold');
  holdPeace.nations[0].relations[1] = holdPeace.nations[1].relations[0] = 55;
  issue(holdPeace, { type: 'treaty', partner: 1, kind: 'peace', indemnity: 20 });
  endTurn(holdPeace);
  assert.equal(holdPeace.victory, '');
  endTurn(holdPeace);
  assert.match(holdPeace.victory, /挑战成功/);

  const holdFail = createChallenge('challenge_hold');
  for (let i = 0; i < 12 && !holdFail.victory; i++) {
    holdFail.nations[0].armies = []; // lose gate
    endTurn(holdFail);
  }
  assert.match(holdFail.victory, /期限已至.*未竟项/);

  // 3. 粮通两岸：通商后 4 季购入 ≥60 粮提前胜
  const tradeG = createChallenge('challenge_trade');
  issue(tradeG, { type: 'treaty', partner: 1, kind: 'trade' });
  issue(tradeG, { type: 'trade', partner: 1, resource: 'grain', buy: true, amount: 16, seasons: 4 });
  for (let i = 0; i < 4; i++) endTurn(tradeG);
  assert.match(tradeG.victory, /挑战成功.*64 粮/);

  // 4. 新府过冬：升设府城完工后两城同冬足粮即胜
  const prefG = createChallenge('challenge_prefecture');
  issue(prefG, { type: 'upgradeCity', region: 0 });
  for (let i = 0; i < 6 && !prefG.victory; i++) {
    if (prefG.provinces[1].food < 15) prefG.provinces[1].food = 25;
    if (prefG.provinces[0].food < 15) prefG.provinces[0].food = 25;
    endTurn(prefG);
  }
  assert.match(prefG.victory, /挑战成功.*晋升府城|挑战成功.*冬储充裕/);
});

test('v5.0: 第 8.3 节 14 区固定样局多策略验证与推荐快速小图种子检验', () => {
  for (const seed of recommendedQuickSeeds) {
    const w = generateWorld({ size: 32, nations: 4, seed });
    const opening = inspectQuickOpening(w, 0);
    assert.ok(opening.neighborCount >= 2, `种子 ${seed} 应至少接壤 2 邻国`);
    assert.ok(opening.contestedSpot.length > 0);
  }

  const sample = createQuickSample();
  // Strategy A: military dispatch against weak neighbor
  const sAttack = snap(sample);
  const enemyAdj = sAttack.world.regions.find(
    (r) => r.owner !== 0 && r.neighbors.some((v) => sAttack.world.regions[v].owner === 0),
  );
  const partner = enemyAdj.owner;
  const homeAdj = sAttack.world.regions[enemyAdj.neighbors.find((v) => sAttack.world.regions[v].owner === 0)];
  if (sAttack.nations[0].armies[0].region !== homeAdj.id) {
    sAttack.nations[0].armies[0].region = homeAdj.id;
  }
  issue(sAttack, { type: 'dispatch', army: 0, target: enemyAdj.id, amount: 75, confirmHostile: true });
  for (let i = 0; i < 4; i++) endTurn(sAttack);

  // Strategy B: diplomatic gift + passage/trade + economic build
  const sDip = snap(sample);
  issue(sDip, { type: 'gift', partner, resource: 'gold', amount: 25 });
  issue(sDip, { type: 'treaty', partner, kind: 'trade' });
  issue(sDip, { type: 'build', region: sDip.world.countries[0].capital, building: 'warehouse' });
  for (let i = 0; i < 4; i++) endTurn(sDip);

  assert.notEqual(
    sAttack.world.regions.filter((r) => r.owner === 0).length + sAttack.treaties.length,
    sDip.world.regions.filter((r) => r.owner === 0).length + sDip.treaties.length,
  );
  assert.ok(sDip.nations[0].gold !== sAttack.nations[0].gold);
});

test('v5.0: 跨版本旧档迁移回归（旧自由临界进度、四部故事与在途状态保持兼容）', () => {
  // 1. Old v4.0 free unity save at streak 6/8 -> stays 'deep' and keeps streak=6 (NOT converted to 2-season quick win!)
  const oldFree = createGame(generateWorld({ size: 32, nations: 4, seed: 1024 }), {
    player: 0,
    victory: 'unity',
    disaster: 0,
  });
  delete oldFree.playstyle;
  delete oldFree.aiDifficulty;
  for (const n of oldFree.nations) delete n.leader;
  for (let i = 0; i < 20; i++) oldFree.world.regions[i].owner = 0;
  oldFree.streak = 6;
  assert.ok(isGame(oldFree));
  recoverLegacyState(oldFree);
  assert.equal(oldFree.playstyle, 'deep');
  assert.equal(oldFree.streak, 6);
  endTurn(oldFree);
  assert.equal(oldFree.streak, 7);
  assert.equal(oldFree.victory, '', '旧自由统一档第 7 季不得被快速 2 季规则提前判胜');
  endTurn(oldFree);
  assert.equal(oldFree.victory, '统一胜利');

  // 2. All 4 stories migrate cleanly mid-chapter
  for (const [scenario, story] of [
    ['jiuchuan', 'jiuchuan'],
    ['changping', 'changping'],
    ['sanguo', 'dingzu'],
    ['crossing', 'duhai'],
  ]) {
    const sg = createGame(generateWorld({ scenario, seed: 260 }), { player: 0, story, disaster: 0 });
    delete sg.playstyle;
    for (const n of sg.nations) delete n.leader;
    assert.ok(isGame(sg));
    recoverLegacyState(sg);
    assert.equal(sg.playstyle, 'story');
    assert.ok(sg.nations.every((n) => !!n.leader?.name));
  }
});

test('v5.0: 三档地图性能基准与存档体积回归（32/4、320/24、480/32）', () => {
  const tiers = [
    { size: 32, nations: 4, turns: 16, maxMedianMs: 25 },
    { size: 320, nations: 24, turns: 12, maxMedianMs: 45 },
    { size: 480, nations: 32, turns: 10, maxMedianMs: 75 },
  ];
  for (const cfg of tiers) {
    const w = generateWorld({ size: cfg.size, nations: cfg.nations, seed: 9317, style: 'islands' });
    const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', aiDifficulty: 'hard' });
    const times = [];
    for (let t = 0; t < cfg.turns; t++) {
      const t0 = performance.now();
      endTurn(g);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)];
    const p95 = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))];
    const bytes = Buffer.byteLength(JSON.stringify(g), 'utf8');
    console.log(`基准 ${cfg.size}区/${cfg.nations}国: 中位 ${median.toFixed(2)}ms, p95 ${p95.toFixed(2)}ms, 存档 ${(bytes / 1024).toFixed(1)}KB`);
    assert.ok(median < cfg.maxMedianMs, `${cfg.size}区换季中位耗时 ${median.toFixed(2)}ms 超过 ${cfg.maxMedianMs}ms`);
    assert.ok(isGame(g));
  }
});
