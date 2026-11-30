import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import {
  classifyOutcome,
  createGame,
  endTurn,
  isPlayerVictory,
  order,
  populationOutlook,
  provinceOutlook,
  recoverLegacyState,
} from '../dist/rules.js';
import {
  createChallenge,
  inspectQuickOpening,
  isValidQuickOpening,
  recommendedQuickSeeds,
} from '../dist/challenges.js';
import { evaluateAchievements, readMeta, recordVictoryHall } from '../dist/meta.js';

function memoryStore() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test('v6.0.1: 种子 1-100（32区/4国）无开局即胜，种子 1 均衡连通且快速验收有效', () => {
  const threshold = Math.ceil(32 * 0.6);
  for (let seed = 1; seed <= 100; seed++) {
    const w = generateWorld({ seed, kind: 'random', style: 'continent', size: 32, nations: 4, landRatio: 0.55, disasters: 1 });
    const counts = [0, 0, 0, 0];
    for (const r of w.regions) counts[r.owner]++;
    assert.ok(counts.every((c) => c < threshold), `种子 ${seed} 初始领地不应触及六成线: ${counts}`);
    const info = inspectQuickOpening(w, 0);
    assert.equal(info.balanced, true);
  }
  for (const seed of recommendedQuickSeeds) {
    const w = generateWorld({ seed, kind: 'random', style: 'continent', size: 32, nations: 4, landRatio: 0.55, disasters: 1 });
    assert.equal(isValidQuickOpening(w, 0), true, `推荐快速种子 ${seed} 应通过快速开局验收`);
  }
  const w1 = generateWorld({ seed: 1, kind: 'random', style: 'continent', size: 32, nations: 4, landRatio: 0.55, disasters: 1 });
  const c1 = [0, 0, 0, 0];
  for (const r of w1.regions) c1[r.owner]++;
  assert.ok(Math.max(...c1) <= 12 && Math.min(...c1) >= 4, `种子 1 分布应合理均衡: ${c1}`);
});

test('v6.0.1: 胜负结构化判定——挑战超时、失国、失都、AI抢胜及非榜首不误发胜利成就', () => {
  // 1. Challenge timeout -> defeat, no first_win
  const passTimeout = createChallenge('challenge_pass');
  for (let i = 0; i < 12 && !passTimeout.victory; i++) endTurn(passTimeout);
  assert.match(passTimeout.victory, /期限已至/);
  assert.equal(passTimeout.outcome, 'defeat');
  assert.equal(isPlayerVictory(passTimeout), false);
  const s1 = memoryStore();
  assert.equal(evaluateAchievements(passTimeout, s1).some((a) => a.id === 'first_win'), false);

  // 2. Challenge success -> victory, unlocks first_win
  const passWin = createChallenge('challenge_pass');
  assert.ok(order(passWin, { type: 'dispatch', army: 0, target: 3, amount: 125, confirmHostile: true }).ok);
  endTurn(passWin);
  assert.ok(order(passWin, { type: 'transfer', from: 0, to: 7, amount: 15 }).ok);
  endTurn(passWin);
  assert.equal(passWin.outcome, 'victory');
  assert.equal(isPlayerVictory(passWin), true);
  const s2 = memoryStore();
  assert.equal(evaluateAchievements(passWin, s2).some((a) => a.id === 'first_win'), true);

  // 3. Free game loss (失国) & AI quick conquest win -> defeat, no first_win/hard_win
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const lostG = createGame(w, { player: 0, playstyle: 'deep', victory: 'unity', aiDifficulty: 'hard' });
  for (const r of lostG.world.regions) r.owner = 1;
  endTurn(lostG);
  assert.equal(lostG.outcome, 'defeat');
  assert.equal(isPlayerVictory(lostG), false);
  assert.equal(evaluateAchievements(lostG, memoryStore()).some((a) => a.id === 'first_win' || a.id === 'hard_win'), false);

  const aiWin = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', aiDifficulty: 'hard' });
  for (let i = 0; i < 22; i++) aiWin.world.regions[i].owner = 1;
  aiWin.world.regions[aiWin.world.countries[0].capital].owner = 0;
  endTurn(aiWin);
  endTurn(aiWin);
  assert.equal(aiWin.outcome, 'defeat');
  assert.equal(isPlayerVictory(aiWin), false);
  assert.equal(evaluateAchievements(aiWin, memoryStore()).some((a) => a.id === 'first_win' || a.id === 'hard_win'), false);

  // 4. Story timeout -> defeat, no story_clear / first_win
  const stFail = createGame(generateWorld({ scenario: 'tutorial', seed: 8 }), { player: 0, story: 'tutorial', disaster: 0 });
  for (let i = 0; i < 8 && !stFail.story?.ended; i++) endTurn(stFail);
  assert.equal(stFail.outcome, 'defeat');
  assert.equal(isPlayerVictory(stFail), false);
  assert.equal(evaluateAchievements(stFail, memoryStore()).some((a) => a.id === 'first_win' || a.id === 'story_clear'), false);

  // 5. Score mode rank 2 vs rank 1
  const scoreRank2 = createGame(w, { player: 0, playstyle: 'deep', victory: 'score' });
  scoreRank2.turn = 200;
  scoreRank2.nations[1].gold = 999999;
  endTurn(scoreRank2);
  assert.equal(scoreRank2.outcome, 'rank');
  assert.ok((scoreRank2.endingRank ?? 0) >= 2);
  assert.equal(isPlayerVictory(scoreRank2), false);
  assert.equal(evaluateAchievements(scoreRank2, memoryStore()).some((a) => a.id === 'first_win'), false);

  const scoreRank1 = createGame(w, { player: 0, playstyle: 'deep', victory: 'score' });
  scoreRank1.turn = 200;
  scoreRank1.nations[0].gold = 999999;
  endTurn(scoreRank1);
  assert.equal(scoreRank1.outcome, 'victory');
  assert.equal(scoreRank1.endingRank, 1);
  assert.equal(isPlayerVictory(scoreRank1), true);
  assert.equal(evaluateAchievements(scoreRank1, memoryStore()).some((a) => a.id === 'first_win'), true);

  // 6. Legacy save without outcome field infers correctly
  const legacyDefeat = JSON.parse(JSON.stringify(passTimeout));
  delete legacyDefeat.outcome;
  assert.equal(classifyOutcome(legacyDefeat), 'defeat');
  recoverLegacyState(legacyDefeat);
  assert.equal(legacyDefeat.outcome, 'defeat');
  const sHall = memoryStore();
  recordVictoryHall(legacyDefeat, legacyDefeat.victory, sHall);
  assert.equal(readMeta(sHall).hall[0].outcome, 'defeat');
});

test('v6.0.1: 原始开局换国与挑战重试恢复第 1 季疆界', () => {
  const w0 = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const initialOwners = w0.regions.map((r) => r.owner);
  const g = createGame(w0, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  for (let i = 0; i < 10; i++) endTurn(g);

  // Rebuilding from g.world.options restores exact Turn-1 ownership
  const freshWorld = generateWorld(g.world.options);
  assert.deepEqual(freshWorld.regions.map((r) => r.owner), initialOwners);
  const switched = createGame(freshWorld, { player: 1, victory: g.mode, playstyle: 'quick' });
  assert.equal(switched.turn, 1);
  assert.equal(switched.player, 1);
  assert.deepEqual(switched.world.regions.map((r) => r.owner), initialOwners);

  const ch1 = createChallenge('challenge_pass', 501);
  const chInit = ch1.world.regions.map((r) => r.owner);
  assert.ok(order(ch1, { type: 'dispatch', army: 0, target: 3, amount: 125, confirmHostile: true }).ok);
  endTurn(ch1);
  assert.notDeepEqual(ch1.world.regions.map((r) => r.owner), chInit);
  const chRetry = createChallenge(ch1.challengeId, ch1.world.seed);
  assert.deepEqual(chRetry.world.regions.map((r) => r.owner), chInit);
});

test('v6.0.1: 人口成长平衡、低民心平滑过渡、低人口休养与全局人口预估一致', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 6144, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const own = g.world.regions.filter((r) => r.owner === 0);
  const target = own[0].id;

  // Test morale 35 smooth transition (no 0 cliff)
  g.provinces[target].morale = 35;
  g.provinces[target].tax = 0;
  const outMidLow = provinceOutlook(g, target);
  assert.ok(outMidLow.popDelta > 0, '民心 35 免税应温和增长');
  assert.equal(outMidLow.popReason, '民心尚浅缓增');

  // Test post-war low population recovery
  g.provinces[target].population = 420;
  g.provinces[target].morale = 68;
  g.provinces[target].tax = 1;
  const outRec = provinceOutlook(g, target);
  assert.ok(outRec.popDelta >= 6, `低人口省休养应较快恢复，实际 ${outRec.popDelta}`);
  assert.equal(outRec.popReason, '战后休养恢复');

  // Verify populationOutlook equals sum of provinceOutlook and matches endTurn
  const popOut = populationOutlook(g, 0);
  const expectedTotal = own.reduce((s, r) => s + g.provinces[r.id].population, 0);
  const expectedDelta = own.reduce((s, r) => s + provinceOutlook(g, r.id).popDelta, 0);
  assert.equal(popOut.total, expectedTotal);
  assert.equal(popOut.delta, expectedDelta);

  const beforePops = own.map((r) => g.provinces[r.id].population);
  const expectedDeltas = own.map((r) => provinceOutlook(g, r.id).popDelta);
  endTurn(g);
  own.forEach((r, idx) => {
    assert.equal(g.provinces[r.id].population - beforePops[idx], expectedDeltas[idx], '省区人口预测须与结算完全一致');
  });
});

test('v6.0.1: UI 文本导入 ID 与 HUD 触控透传回归检查', () => {
  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('id="import-json-text"'));
  assert.ok(uiSrc.includes("querySelector<HTMLTextAreaElement>('#import-json-text')"));
  assert.equal(uiSrc.includes('#import-save-text'), false, '不应残留错误的 #import-save-text 选择器');

  const cssSrc = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(cssSrc, /#hud > \.todo-strip \{\s*pointer-events: none;/);
  assert.match(cssSrc, /\.todo-strip > \* \{\s*pointer-events: auto;/);
  assert.match(cssSrc, /#hud > \.tools \{\s*pointer-events: none;/);
});
