import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  createGame,
  endTurn,
  order,
  previewBuildingImpact,
  previewCombat,
  seat,
} from '../dist/rules.js';
import { diplomaticProfile } from '../dist/diplomacy.js';
import { dismissGuide, evaluateAchievements, isGuideDismissed } from '../dist/meta.js';
import { save, savedGames } from '../dist/save.js';
import { getMotionMode, setMotionMode } from '../dist/prefs.js';

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    _data: data,
  };
}

test('v7.0: 存档 rotatePrevious 开关与 AI 缓征/留税到期结算', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7001, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const store = memoryStorage();

  // First save creates current
  save(g, store, true);
  // Intra-turn save(rotatePrevious=false) must NOT clobber previous with turn 1
  g.nations[0].gold = 777;
  save(g, store, false);
  assert.equal(savedGames(store).previous, null);
  assert.equal(savedGames(store).current?.nations[0].gold, 777);

  // Turn advance save(rotatePrevious=true) moves old current -> previous
  g.nations[0].gold = 888;
  save(g, store, true);
  assert.equal(savedGames(store).previous?.nations[0].gold, 777);
  assert.equal(savedGames(store).current?.nations[0].gold, 888);

  // AI nation (1) tax_remission & frontier_retention must tick and expire
  const aiReg = w.regions.find((r) => r.owner === 1);
  assert.ok(aiReg);
  const r1 = order(g, { type: 'taxRemission', region: aiReg.id, seasons: 2 }, 1);
  assert.ok(r1.ok, r1.message);
  const r2 = order(g, { type: 'frontierRetention', region: aiReg.id, grant: true }, 1);
  assert.ok(r2.ok, r2.message);
  endTurn(g);
  endTurn(g);
  const remMandate = g.mandates?.find((m) => m.kind === 'tax_remission' && m.regionId === aiReg.id);
  assert.equal(remMandate?.status, 'completed', 'AI 缓征到期后应自动完成并恢复税率');
  const froMandate = g.mandates?.find((m) => m.kind === 'frontier_retention' && m.regionId === aiReg.id);
  assert.equal(froMandate?.status, 'active');
  assert.equal(froMandate?.delivered, 2);
});

test('v7.0: 同季首次改国策免费、同季复改收 15 金，围城军团不可被合并', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7002, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const n = g.nations[0];
  const g0 = n.gold;

  // First switch in category 'military' on turn 1 is free
  const p1 = order(g, { type: 'setPolicy', category: 'military', value: 'rotation' });
  assert.ok(p1.ok);
  assert.equal(n.gold, g0);

  // Second switch in SAME category on SAME turn charges 15 gold
  const p2 = order(g, { type: 'setPolicy', category: 'military', value: 'conscription' });
  assert.ok(p2.ok);
  assert.equal(n.gold, g0 - 15);

  // Rejects if insufficient gold for repeat flip
  n.gold = 5;
  const pFail = order(g, { type: 'setPolicy', category: 'military', value: 'standard' });
  assert.equal(pFail.ok, false);

  // Sieging army cannot be merged or absorb other armies
  const border = w.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => w.regions[v].owner !== 0));
  assert.ok(border);
  const myReg = border.id;
  const enemyAdj = border.neighbors.find((v) => w.regions[v].owner !== 0);
  assert.ok(enemyAdj !== undefined);
  const enemyOwner = w.regions[enemyAdj].owner;
  n.armies[0].region = myReg;
  n.armies[0].troops = 60;
  order(g, { type: 'declare', partner: enemyOwner });
  const siegeRes = order(g, { type: 'siege', army: n.armies[0].id, target: enemyAdj });
  assert.ok(siegeRes.ok, siegeRes.message);
  n.armies.push({ id: n.nextArmy++, region: myReg, troops: 30, target: null, defending: true });
  const mergeSieging = order(g, { type: 'merge', army: n.armies[0].id });
  assert.equal(mergeSieging.ok, false, '围城中军团不可作为合并主军团');
  const mergeOther = order(g, { type: 'merge', army: n.armies[1].id });
  assert.equal(mergeOther.ok, false, '围城中军团不可被并入他军');
});

test('v7.0: 结构化 SeasonEvent、外交画像、战前数值预览与政策对齐边际预览', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 7003, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const border = w.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => w.regions[v].owner !== 0));
  assert.ok(border);
  const cap = border.id;
  const enemyAdj = border.neighbors.find((v) => w.regions[v].owner !== 0);
  assert.ok(enemyAdj !== undefined);
  const foe = w.regions[enemyAdj].owner;

  // Combat preview structural fields
  g.nations[0].armies[0].region = cap;
  const cp = previewCombat(g, 0, g.nations[0].armies[0].id, enemyAdj, g.nations[0].armies[0].troops);
  assert.ok((cp.attackPower ?? 0) > 0 && (cp.defensePower ?? 0) > 0);
  assert.equal(cp.expectedAttackerLoss?.length, 2);
  assert.ok(cp.factors && cp.factors.length > 0);
  assert.ok(cp.uncertaintyNote && cp.uncertaintyNote.includes('±10%'));

  // Diplomatic profile structural fields
  const dp = diplomaticProfile(g, 0, foe);
  assert.ok(dp.relation >= 0 && dp.trust >= 0 && dp.threat >= 0 && dp.tradeInterest >= 0);
  assert.ok(['平淡观望', '兵戎相见', '亲密盟好', '友好而戒备', '互利友邦', '警惕对峙', '重商观望'].includes(dp.attitudeLabel));

  // Policy/stance alignment in previewBuildingImpact
  order(g, { type: 'setPolicy', category: 'trade', value: 'grain_floor' });
  const impWh = previewBuildingImpact(g, 0, cap, 'warehouse');
  assert.ok(impWh.summary.includes('230') || impWh.summary.includes('仓容'));

  order(g, { type: 'setPolicy', category: 'trade', value: 'mercantile' });
  const impMk = previewBuildingImpact(g, 0, cap, 'market');
  assert.ok(impMk.worth.includes('重商') || impMk.summary.includes('金'));

  // Structured war event + tech event
  order(g, { type: 'declare', partner: foe });
  assert.ok(atWar(g, 0, foe));
  assert.ok(g.seasonEvents?.some((e) => e.subkind === 'war' && e.isPlayerInvolved && e.actorNation === 0));

  // Battle event structured fields after combat
  g.nations[0].armies[0].region = cap;
  g.nations[0].armies[0].troops = 140;
  order(g, { type: 'move', army: g.nations[0].armies[0].id, target: enemyAdj });
  endTurn(g);
  const batEv = g.seasonEvents?.find((e) => e.subkind === 'capture' || e.subkind === 'battle');
  assert.ok(batEv, '应记录结构化战斗/夺城事件');
  assert.equal(batEv.turn, 1);
  assert.equal(batEv.isPlayerInvolved, true);
  assert.ok(batEv.losses && typeof batEv.losses.attacker === 'number');

  // MotionMode persistence, guide persistence & coalition achievement guard
  setMotionMode('off');
  assert.equal(getMotionMode(), 'off');
  setMotionMode('full');
  assert.equal(getMotionMode(), 'full');
  const metaStore = memoryStorage();
  assert.equal(isGuideDismissed(metaStore), false);
  dismissGuide(metaStore);
  assert.equal(isGuideDismissed(metaStore), true);
  g.operations = [{ id: 'op-test', actor: 0, kind: 'sowDiscord', talentId: 0, targetNation: 1, thirdNation: 2, remaining: 1, costPaid: 30 }];
  const unlocked = evaluateAchievements(g, metaStore);
  assert.equal(unlocked.some((a) => a.id === 'coalition'), false, '仅在途发起离间不得误颁纵横天下成就');
});

test('v7.0: UI 源码回归约束（预览选国顺序、无 guide-card、CSS 布局规则）', () => {
  const uiSrc = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const cssSrc = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  assert.equal(uiSrc.includes('guide-card'), false, 'src/ui.ts 不得再使用已被禁止的 guide-card');
  const fnSrc = uiSrc.slice(uiSrc.indexOf('function selectRegionResolved'));
  const idxPreview = fnSrc.indexOf("if (scene === 'preview')");
  const idxIfNoGame = fnSrc.indexOf('if (!game) return;');
  assert.ok(idxPreview > 0 && idxIfNoGame > idxPreview, 'selectRegionResolved 须先处理 preview 选国再判 !game');
  assert.ok(cssSrc.includes('.dock-tabs'));
  assert.ok(cssSrc.includes('.dip-bars'));
  assert.ok(cssSrc.includes('.stage-pill'));
});
