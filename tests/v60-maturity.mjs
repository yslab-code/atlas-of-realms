import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  createGame,
  endTurn,
  isGame,
  order,
  recoverLegacyState,
} from '../dist/rules.js';
import {
  deleteSaveSlot,
  exportSaveJson,
  importSaveJson,
  listSaveSlots,
  loadSaveSlot,
  save,
  savedGames,
  saveToSlot,
} from '../dist/save.js';
import {
  ACHIEVEMENTS,
  dismissGuide,
  evaluateAchievements,
  isGuideDismissed,
  readMeta,
  recordVictoryHall,
} from '../dist/meta.js';

function memoryStore() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

test('v6.0: 省政总督托管守住留金留物底线并自动兴建或升阶', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 8001, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  g.nations[0].gold = 260;
  g.nations[0].goods = 140;
  const rSet = order(g, {
    type: 'setAutoGovern',
    enabled: true,
    mode: 'economy',
    reserveGold: 200,
    reserveGoods: 90,
  });
  assert.ok(rSet.ok, rSet.message);

  // Market cost is 45 gold, 18 goods: 260-45 >= 200, 140-18 >= 90 -> executes 1 build then stops at reserve
  endTurn(g);
  assert.ok(g.report.some((line) => line.includes('省政托管：')), '开启托管后季末报告应记录托管成果');
  assert.ok(g.nations[0].gold >= 200 || g.report.some((l) => l.includes('预算')), '应遵守留金底线');
  assert.ok(g.nations[0].goods >= 90, '应遵守留物底线 90 物资');

  // Verify strict block when below reserve
  g.nations[0].gold = 120;
  g.nations[0].goods = 30;
  const beforeMarket = g.world.regions.filter((r) => r.owner === 0).reduce((s, r) => s + g.provinces[r.id].buildings.market, 0);
  endTurn(g);
  const afterMarket = g.world.regions.filter((r) => r.owner === 0).reduce((s, r) => s + g.provinces[r.id].buildings.market, 0);
  assert.equal(afterMarket, beforeMarket, '低于留存底线时托管不得超支建设');
});

test('v6.0: 中高难度 AI 对称接入国策切换、地方姿态、七阶升阶、新工程与高阶谋略', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 8088, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', aiDifficulty: 'expert', disaster: 0 });
  for (let id = 1; id < g.nations.length; id++) {
    g.nations[id].gold = 600;
    g.nations[id].goods = 300;
    g.nations[id].grain = 400;
    g.nations[id].tech = [3, 3, 3, 3];
  }
  for (let t = 0; t < 10; t++) endTurn(g);

  const aiNations = g.nations.slice(1);
  const switchedPolicies = aiNations.some(
    (n) =>
      n.policies &&
      ((n.policies.military && n.policies.military !== 'standard') ||
        (n.policies.recruit && n.policies.recruit !== 'recommend') ||
        (n.policies.trade && n.policies.trade !== 'open') ||
        (n.policies.frontier && n.policies.frontier !== 'direct')),
  );
  assert.ok(switchedPolicies, 'expert AI 应实际切换四类国策之一');

  const upgradedCities = g.world.regions.some(
    (r) => r.owner !== 0 && ((g.provinces[r.id].cityTier ?? 0) >= 1 || Boolean(g.provinces[r.id].cityUpgrade)),
  );
  assert.ok(upgradedCities, 'expert AI 应实际启动或完成城池升阶');

  const builtAdvanced = g.world.regions.some(
    (r) => r.owner !== 0 && ((g.provinces[r.id].buildings.farm ?? 0) > 0 || (g.provinces[r.id].buildings.barracks ?? 0) > 0),
  );
  assert.ok(builtAdvanced, 'expert AI 应兴建农庄或兵营等进阶工程');

  // Easy AI should stay restrained on high-tier policy upgrades
  const gEasy = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', aiDifficulty: 'easy', disaster: 0 });
  for (let t = 0; t < 6; t++) endTurn(gEasy);
  assert.ok(
    gEasy.nations.slice(1).every((n) => !n.policies || Object.keys(n.policies).length === 0),
    'easy AI 不应主动启用高阶国策切换',
  );
});

test('v6.0: SeasonEvent 含来源与视觉标牌，HistorySnapshot 含多维国力统计且兼容旧档', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 8202, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  const ownReg = g.world.regions.find((r) => r.owner === 0);
  const foeReg = g.world.regions.find((r) => r.owner !== 0 && ownReg.neighbors.includes(r.id));
  assert.ok(ownReg && foeReg);
  const army = g.nations[0].armies.find((a) => a.region === ownReg.id) ?? g.nations[0].armies[0];
  if (army.region !== ownReg.id) army.region = ownReg.id;
  army.troops = 320;
  g.nations[0].grain = 400;
  const rMove = order(g, { type: 'move', army: army.id, target: foeReg.id });
  assert.ok(rMove.ok, rMove.message);
  endTurn(g);

  const battleEv = (g.seasonEvents ?? []).find((e) => e.region === foeReg.id && (e.kind === 'capture' || e.kind === 'battle'));
  assert.ok(battleEv, '交战后应记录 SeasonEvent');
  assert.equal(battleEv.from, ownReg.id, 'SeasonEvent 应携带出发来源省 from');
  assert.ok(typeof battleEv.delta === 'string' && battleEv.delta.length > 0, 'SeasonEvent 应携带短标牌 delta');

  const snap = g.historySnapshots?.[0];
  assert.ok(snap?.stats, 'HistorySnapshot 应记录多维统计数据供国力折线图使用');
  assert.ok(snap.stats.pop > 0 && snap.stats.topLand >= 1);

  // Verify backwards compatibility if stats/autoGovern/from/delta are omitted
  const legacy = JSON.parse(JSON.stringify(g));
  delete legacy.historySnapshots[0].stats;
  delete legacy.seasonEvents[0].from;
  delete legacy.seasonEvents[0].delta;
  delete legacy.nations[0].autoGovern;
  recoverLegacyState(legacy);
  assert.ok(isGame(legacy), '省略 v6.0 可选字段的旧档应通过校验');
});

test('v6.0: 多槽位存档、JSON 导入导出与局外成就/战绩殿堂闭环验证', () => {
  const store = memoryStore();
  const w = generateWorld({ size: 32, nations: 4, seed: 8303 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox' });
  save(g, store);
  assert.equal(savedGames(store).current?.player, 0, '旧双轮换存档键继续兼容');

  const meta1 = saveToSlot('slot1', g, '测试王朝一号', store);
  assert.equal(meta1.id, 'slot1');
  assert.equal(listSaveSlots(store).length, 1);

  const loaded = loadSaveSlot('slot1', store);
  assert.ok(loaded && isGame(loaded));
  assert.equal(loaded.world.seed, 8303);

  const exported = exportSaveJson(g);
  const imported = importSaveJson(exported);
  assert.equal(imported.world.seed, 8303);
  assert.throws(() => importSaveJson('{"bad":true}'), /不完整/);

  deleteSaveSlot('slot1', store);
  assert.equal(listSaveSlots(store).length, 0);

  // Achievements & Hall of Fame
  assert.equal(ACHIEVEMENTS.length, 16);
  g.nations[0].gold = 700;
  g.victory = '疆域胜利：实控六成地区';
  const unlocked = evaluateAchievements(g, store);
  assert.ok(unlocked.some((a) => a.id === 'first_win'));
  assert.ok(unlocked.some((a) => a.id === 'trade_king'));

  recordVictoryHall(g, g.victory, store);
  dismissGuide(store);
  const metaOut = readMeta(store);
  assert.equal(metaOut.hall.length, 1);
  assert.equal(isGuideDismissed(store), true);
});
