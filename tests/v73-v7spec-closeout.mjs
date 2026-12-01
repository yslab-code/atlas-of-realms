import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../dist/world.js';
import {
  createGame,
  endTurn,
  fieldStrength,
  isGame,
  order,
  previewCombat,
} from '../dist/rules.js';
import { CHALLENGES, challengeObjectives, createChallenge } from '../dist/challenges.js';
import { ACHIEVEMENTS, evaluateAchievements, readMeta, recordChallengeBest } from '../dist/meta.js';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('v7.3: 士气/疲劳战斗修正、牵制截粮与战术撤军休整闭环', () => {
  const w = generateWorld({ scenario: 'tutorial', seed: 7301 });
  const g = createGame(w, { player: 0, story: 'tutorial', victory: 'sandbox', disaster: 0 });
  order(g, { type: 'declare', partner: 1 });
  g.nations[0].grain = 260;
  g.nations[1].grain = 260;

  // Locate an enemy city adjacent to region 0 or 2
  const ownBorder = g.world.regions.find(
    (r) => r.owner === 0 && r.neighbors.some((v) => g.world.regions[v].owner === 1),
  );
  assert.ok(ownBorder, '应存在与敌接壤我方省区');
  const enemyTarget = ownBorder.neighbors.find((v) => g.world.regions[v].owner === 1);
  assert.notEqual(enemyTarget, undefined);

  const highMoraleArmy = { id: 0, region: ownBorder.id, troops: 80, morale: 100, fatigue: 0, target: null, defending: true };
  const tiredLowArmy = { id: 1, region: ownBorder.id, troops: 80, morale: 30, fatigue: 3, target: null, defending: true };
  g.nations[0].armies = [highMoraleArmy, tiredLowArmy];
  g.nations[0].nextArmy = 2;

  const strHigh = fieldStrength(g, 0, highMoraleArmy, false, 260, false);
  const strLow = fieldStrength(g, 0, tiredLowArmy, false, 260, false);
  assert.ok(strHigh > strLow, `高昂士气(${strHigh})应高于低士气高疲劳(${strLow})`);

  const pvHigh = previewCombat(g, 0, 0, enemyTarget, 80);
  const pvLow = previewCombat(g, 0, 1, enemyTarget, 80);
  assert.ok(pvHigh.factors.some((f) => f.includes('军心')), '战前预览应列出军心修正');
  assert.ok(pvLow.factors.some((f) => f.includes('疲劳')), '战前预览应列出疲劳惩戒');

  // Harass order drains target food & lowers defender morale on turn settlement
  const foodBefore = g.provinces[enemyTarget].food;
  g.provinces[enemyTarget].food = 40;
  g.nations[1].armies = [{ id: 0, region: enemyTarget, troops: 50, morale: 85, target: null, defending: true }];
  g.nations[1].nextArmy = 1;
  const harRes = order(g, { type: 'harass', army: 0, target: enemyTarget });
  assert.ok(harRes.ok, harRes.message);
  assert.equal(g.nations[0].armies[0].harassing, enemyTarget);

  endTurn(g);
  assert.ok(g.provinces[enemyTarget].food < 40, '牵制截粮应实际消耗敌城存粮');
  assert.ok((g.nations[1].armies[0]?.morale ?? 85) < 85, '牵制截粮应削弱守敌军心');
  assert.ok(foodBefore >= 0);

  // Peace clears harassing
  g.nations[0].relations[1] = g.nations[1].relations[0] = 65;
  const peaceRes = order(g, { type: 'treaty', partner: 1, kind: 'peace' });
  assert.ok(peaceRes.ok, peaceRes.message);
  assert.equal(g.nations[0].armies.find((a) => a.id === 0)?.harassing, undefined, '停战议和后应解除牵制状态');

  // Re-declare & test tactical retreat from exposed border
  const retRes = order(g, { type: 'retreat', army: 0 });
  assert.ok(retRes.ok, retRes.message);
  const aAfterRetreat = g.nations[0].armies.find((a) => a.id === 0);
  assert.equal(aAfterRetreat.defending, true);
  assert.equal(aAfterRetreat.harassing, undefined);
});

test('v7.3: 治理胜利模式（连达四季）、7项十二季挑战与4项新增策略成就', () => {
  // Governance victory check
  const w = generateWorld({ size: 24, nations: 4, seed: 7302, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'governance', disaster: 0 });
  const n0 = g.nations[0];
  // Expand to >=30% regions (>=8), give 2 prefectures + 1 Tier-6 seal + tech >=12 + morale >=75 + no shortage
  for (let i = 0; i < 8; i++) g.world.regions[i].owner = 0;
  for (const r of g.world.regions) {
    if (r.owner !== 0) continue;
    g.provinces[r.id].morale = 84;
    g.provinces[r.id].food = 60;
  }
  const own0 = g.world.regions.filter((r) => r.owner === 0);
  g.provinces[own0[0].id].cityTier = 6;
  g.provinces[own0[0].id].citySeal = 'commerce';
  g.provinces[own0[1].id].cityTier = 4;
  n0.tech = [3, 3, 3, 3];
  n0.grain = 400;
  n0.gold = 500;

  for (let t = 0; t < 4; t++) endTurn(g);
  assert.match(g.victory, /治理胜利/, '治理指标连续四季达标应触发治理胜利');
  assert.equal(g.outcome, 'victory');

  // All 7 challenges instantiate validly with non-empty objectives
  assert.equal(CHALLENGES.length, 7, '应提供全部 7 项十二季战役挑战');
  for (const ch of CHALLENGES) {
    const cg = createChallenge(ch.id, 501);
    assert.equal(isGame(cg), true, `${ch.id} 应生成结构合法的 Game 状态`);
    const objs = challengeObjectives(cg);
    assert.ok(objs.length >= 2, `${ch.id} 应有明确双指标进度条`);
  }

  // Strategy achievements & challengeBest
  assert.equal(ACHIEVEMENTS.length, 16);
  const store = memoryStore();
  // Peaceful rise + siege breaker + famine broker
  g.feats = { declaredWars: 0, famineBroker: 1, siegeBreaker: 1 };
  const unlocked1 = evaluateAchievements(g, store);
  assert.ok(unlocked1.some((a) => a.id === 'peaceful_rise'), '无主动宣战取胜应获和气致祥');
  assert.ok(unlocked1.some((a) => a.id === 'famine_broker'), '救荒奇货成就应可解锁');
  assert.ok(unlocked1.some((a) => a.id === 'siege_breaker'), '解围名将成就应可解锁');

  for (const ch of CHALLENGES.slice(0, 4)) {
    const cg = createChallenge(ch.id, 501);
    cg.turn = 6;
    cg.victory = '挑战成功：测试通关';
    cg.outcome = 'victory';
    recordChallengeBest(cg, '甲', store);
  }
  const meta = readMeta(store);
  assert.equal(Object.keys(meta.challengeBest ?? {}).length, 4);
  const lastCg = createChallenge('challenge_underdog', 501);
  lastCg.victory = '挑战成功：测试通关';
  lastCg.outcome = 'victory';
  const unlockedMaster = evaluateAchievements(lastCg, store);
  assert.ok(unlockedMaster.some((a) => a.id === 'challenge_master'), '通关 4 项挑战应解锁十二季百战通');
});

test('v7.3: >=31 种独立音效枚举与 UI/地图生命层源码回归约束', () => {
  const uiSrc = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const mapSrc = readFileSync(new URL('../src/atlas-map.ts', import.meta.url), 'utf8');
  const audioSrc = readFileSync(new URL('../src/audio.ts', import.meta.url), 'utf8');

  const cueMatch = audioSrc.match(/export const SOUND_CUES[^=]*=\s*\[([\s\S]*?)\];/);
  assert.ok(cueMatch, 'audio.ts 应导出 SOUND_CUES 列表');
  const cues = [...cueMatch[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.ok(cues.length >= 31, `音效种类应 >= 31，实际 ${cues.length}`);
  assert.equal(new Set(cues).size, cues.length, 'SOUND_CUES 不得存在重复项');

  assert.ok(uiSrc.includes('nation-profile-card'), '开局界面应包含执政国家档案卡');
  assert.ok(uiSrc.includes('data-setup-box="adv"'), '开局高级参数应折叠收拢');
  assert.ok(uiSrc.includes('id="draft-exact"'), '调兵应提供精确数字输入框');
  assert.ok(uiSrc.includes('id="auto-turn-mode"'), '连推应支持多目标模式选择器');
  assert.ok(uiSrc.includes('copy-ending-summary'), '终局战报应支持一键复制摘要');
  assert.equal(uiSrc.includes('guide-card'), false, '继续禁止 guide-card');

  assert.ok(mapSrc.includes('syncAmbientTimer'), 'AtlasMap 应受控调度地图生命层');
  assert.ok(mapSrc.includes("getMotionMode() === 'full'"), '地图生命层仅在完整动效模式下激活');
  assert.ok(mapSrc.includes('this.scale >= 1.15'), '缩小全局视野时应关闭高频环境动画');

  for (const cue of cues) {
    assert.ok(audioSrc.includes(`case '${cue}':`), `audio.ts 须为 ${cue} 提供独立合成分支`);
  }
});

test('v7.3: 战斗当季保留疲劳且翌季静置恢复 + CSS 设计令牌卫生约束', () => {
  const cg = createChallenge('challenge_underdog', 501);
  cg.nations[0].grain = 400;
  cg.nations[0].gold = 400;
  // Attack neighbor region 2 with army 0 (troops 115 at region 1)
  const disp = order(cg, { type: 'dispatch', army: 0, target: 2, amount: 115, confirmHostile: true });
  assert.ok(disp.ok, disp.message);
  endTurn(cg);
  const atk = cg.nations[0].armies.find((a) => a.troops > 0);
  assert.ok(atk, '交锋后应有存续军团');
  assert.ok((atk.fatigue ?? 0) >= 1, `交锋/行军当季末不得直接抵消疲劳，实际 fatigue=${atk.fatigue}`);

  // Quiet supplied rest turn reduces fatigue by 1
  const prevFat = atk.fatigue ?? 0;
  endTurn(cg);
  assert.equal(atk.fatigue ?? 0, Math.max(0, prevFat - 1), '翌季静置后勤充足时应恢复 1 点疲劳');

  const cssSrc = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const uiSrc = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const rootBlocks = cssSrc.match(/^:root\s*\{/gm) ?? [];
  assert.equal(rootBlocks.length, 1, 'style.css 顶层仅应保留唯一一处 :root 声明');
  const rootBody = cssSrc.match(/^:root\s*\{([\s\S]*?)\}/m)?.[1] ?? '';
  const rootVars = new Set([...rootBody.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));
  assert.ok(rootVars.has('--ctrl-h-sm') && rootVars.has('--ctrl-h-md') && rootVars.has('--ctrl-h-lg'));
  assert.ok(rootVars.has('--accent') && rootVars.has('--muted'));
  const declaredVars = new Set([...cssSrc.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));

  for (const src of [cssSrc, uiSrc]) {
    for (const m of src.matchAll(/var\((--[a-zA-Z0-9-]+)\)/g)) {
      assert.ok(declaredVars.has(m[1]), `引用了未定义的 CSS 变量 ${m[1]}`);
    }
  }
});
