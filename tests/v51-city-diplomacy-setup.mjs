import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  checkCityUpgrade,
  cityTierName,
  coalitionTargets,
  createGame,
  diplomaticStatus,
  embassyContactBonus,
  endTurn,
  fiscalOutlook,
  hasPact,
  isGame,
  order,
  previewBuildingImpact,
  previewOrder,
  provinceFood,
  recoverLegacyState,
  reputation,
} from '../dist/rules.js';
import { analyzeDiplomacy } from '../dist/diplomacy.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.1: 开局多国 AI 难度覆写与多种开局外交关系预设真实生效', () => {
  const w = generateWorld({ size: 32, nations: 5, seed: 1024 });
  const g = createGame(w, {
    player: 0,
    playstyle: 'deep',
    aiDifficulty: 'normal',
    disaster: 0,
    difficultyOverrides: { 1: 'expert', 2: 'hard', 3: 'easy' },
    initialRelations: { 1: 'rival', 2: 'alliance', 3: 'trade', 4: 'marriage' },
  });
  assert.equal(g.nations[1].leader.difficulty, 'expert');
  assert.equal(g.nations[2].leader.difficulty, 'hard');
  assert.equal(g.nations[3].leader.difficulty, 'easy');
  assert.equal(g.nations[4].leader.difficulty, undefined);

  assert.ok(atWar(g, 0, 1), '预设宿敌应直接进入交战');
  assert.equal(g.nations[0].relations[1], 10);
  assert.ok(hasPact(g, 0, 2, ['alliance']), '2号国应预设同盟');
  assert.ok(hasPact(g, 0, 3, ['trade']), '3号国应预设通商');
  assert.ok(hasPact(g, 0, 4, ['marriage']), '4号国应预设和亲');
  assert.equal(diplomaticStatus(g, 0, 4), '和亲');

  // Remove single country override without affecting others
  issue(g, { type: 'setDifficulty', difficulty: 'normal', nation: 2, clear: true });
  assert.equal(g.nations[2].leader.difficulty, undefined);
  assert.equal(g.nations[1].leader.difficulty, 'expert');
});

test('v5.1: 七阶城池递进校验、三类新工程、府城大区统筹、迁都与四大名城城印', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', disaster: 0, victory: 'sandbox' });
  const own = w.regions.filter((r) => r.owner === 0);
  const town = own.find((r) => r.id !== w.countries[0].capital && !r.hub && !r.port) ?? own[0];
  const rid = town.id;

  // Force clean village baseline (tier 0)
  g.provinces[rid].cityTier = 0;
  g.provinces[rid].morale = 54;
  g.provinces[rid].deeds = {
    stableHistory: [0],
    reliefSeasons: 0,
    tradeSeasons: 0,
    defenseSeasons: 0,
    garrisonStreak: 0,
    schoolSeasons: 0,
  };
  g.nations[0].gold = 2000;
  g.nations[0].goods = 800;
  g.nations[0].armies[0].region = rid;
  g.nations[0].armies[0].troops = 400; // guard test city cleanly against neighbor raids

  // Blocked tier-0 -> tier-1 when morale < 55 & unstable, and blocked from building farm yet
  assert.equal(previewOrder(g, { type: 'build', region: rid, building: 'farm' }).ok, false, '村落不可直建农庄');
  assert.equal(previewOrder(g, { type: 'upgradeCity', region: rid }).ok, false, '未达村镇门槛应拦截');

  // Meet Tier 1 (村镇)
  g.provinces[rid].morale = 68;
  g.provinces[rid].deeds.stableHistory = [1, 1, 1, 1, 1, 1, 1, 1];
  issue(g, { type: 'upgradeCity', region: rid });
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 1);
  assert.equal(cityTierName(g, rid), '村镇');

  // Tier 1 allows farm lv1 (boosts harvest!), blocks barracks lv1 until county (tier 2)
  assert.equal(previewOrder(g, { type: 'build', region: rid, building: 'barracks' }).ok, false, '村镇不可直建兵营');
  const baseHarvest = provinceFood(g, rid).harvest;
  issue(g, { type: 'build', region: rid, building: 'farm' });
  assert.ok(provinceFood(g, rid).harvest > baseHarvest, '农庄应实际提高省区产粮');
  const farmPrev = previewBuildingImpact(g, 0, rid, 'farm');
  assert.ok(farmPrev.summary.includes('收成基数'));

  // Tier 1 -> 2 (县城) requires >=1 building lv1 (satisfied by farm lv1)
  issue(g, { type: 'upgradeCity', region: rid });
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 2);

  // Build barracks lv1 & check reduced recruitment gold cost (8% savings)
  issue(g, { type: 'build', region: rid, building: 'barracks' });
  const popBeforeRec = g.provinces[rid].population;
  const goldBeforeRec = g.nations[0].gold;
  if (popBeforeRec >= 300) {
    issue(g, { type: 'recruit', region: rid, amount: 50 });
    assert.equal(goldBeforeRec - g.nations[0].gold, 46, '1级兵营募兵50人应由50金减至46金');
  }

  // Tier 2 -> 3 (重镇): needs 2 classes of buildings lv2+, consecutive 2 stable seasons
  assert.equal(checkCityUpgrade(g, 0, rid).ok, true);
  issue(g, { type: 'upgradeCity', region: rid });
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 3);

  // Build warehouse lv1 (total 3 classes, 3 levels) -> Tier 3 -> 4 (府城, 2 seasons)
  issue(g, { type: 'build', region: rid, building: 'warehouse' });
  issue(g, { type: 'build', region: rid, building: 'embassy' });
  const borderForeign = own
    .flatMap((x) => x.neighbors.map((v) => w.regions[v].owner))
    .find((o) => o !== 0);
  if (town.neighbors.some((v) => w.regions[v].owner === borderForeign)) {
    assert.equal(embassyContactBonus(g, 0, borderForeign), 4, '接壤行人馆应提供 +4 接触修正');
  }
  issue(g, { type: 'upgradeCity', region: rid });
  endTurn(g);
  assert.ok(g.provinces[rid].cityUpgrade, '升府应历时 2 季');
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 4);

  // Tier 4 Prefecture auto-coordinates macro area food when another province in same macro lacks grain
  const macroPeer = own.find((r) => r.id !== rid && r.macro === town.macro);
  if (macroPeer) {
    g.provinces[rid].food = 180;
    g.provinces[macroPeer.id].food = 2;
    g.provinces[macroPeer.id].disaster = null;
    endTurn(g);
    assert.ok(
      g.report.some((line) => line.includes('府城统筹')) || g.provinces[macroPeer.id].food > 2,
      '府城应统筹大区余粮',
    );
  }

  // Tier 4 -> 5 (都会) + relocateCapital
  issue(g, { type: 'upgradeCity', region: rid });
  endTurn(g);
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 5);
  assert.equal(cityTierName(g, rid), '都会');

  if (rid !== g.world.countries[0].capital) {
    issue(g, { type: 'relocateCapital', region: rid });
    assert.equal(g.world.countries[0].capital, rid, '迁都后国都应切换为新都会');
    assert.equal(cityTierName(g, rid), '都城', '都会设为国都后显示为都城');
  }

  // Tier 5 -> 6 (名城) with Granary seal ('granary')
  issue(g, { type: 'build', region: rid, building: 'farm' }); // lv2 farm
  g.provinces[rid].morale = 75;
  g.provinces[rid].deeds.stableHistory = [1, 1, 1, 1, 1, 1, 1, 1];
  assert.equal(previewOrder(g, { type: 'upgradeCity', region: rid, seal: 'granary' }).ok, false, '未达 4 季助邻事功不得封名城');
  g.provinces[rid].deeds.reliefSeasons = 4;
  issue(g, { type: 'upgradeCity', region: rid, seal: 'granary' });
  endTurn(g);
  endTurn(g);
  endTurn(g);
  assert.equal(g.provinces[rid].cityTier, 6);
  assert.equal(g.provinces[rid].citySeal, 'granary');
  assert.ok(previewBuildingImpact(g, 0, rid, 'post').summary.includes('12'), '粮济四方城印应使1级驿站邻拨上限 +4 → 12');
});

test('v5.1: 深度外交——和亲、和平解盟、反提条件、合纵、附庸朝贡与收支预估一致', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', disaster: 0, victory: 'sandbox' });
  g.nations[0].gold = 800;

  // 1. Marriage uniqueness & breach penalty
  g.nations[0].relations[1] = g.nations[1].relations[0] = 60;
  g.nations[0].relations[2] = g.nations[2].relations[0] = 60;
  issue(g, { type: 'treaty', partner: 1, kind: 'marriage' });
  assert.ok(hasPact(g, 0, 1, ['marriage']));
  assert.equal(g.nations[0].relations[1], 68, '和亲成约应关系 +8');
  assert.equal(previewOrder(g, { type: 'treaty', partner: 2, kind: 'marriage' }).ok, false, '每国限一份有效婚约');

  // Breaking marriage imposes major reputation penalty (-22)
  const gBreak = snap(g);
  issue(gBreak, { type: 'breakPact', partner: 1 });
  assert.equal(reputation(gBreak.nations[0]), 38, '撕毁和亲应按重大毁约扣 22 信誉');

  // 2. Peaceful alliance dissolution (0 reputation loss)
  const gAlly = snap(g);
  gAlly.nations[0].relations[2] = gAlly.nations[2].relations[0] = 70;
  issue(gAlly, { type: 'treaty', partner: 2, kind: 'alliance' });
  const trustBefore = reputation(gAlly.nations[0]);
  issue(gAlly, { type: 'dissolveAlliance', partner: 2 });
  assert.equal(reputation(gAlly.nations[0]), trustBefore, '和平协商解盟不应扣信誉');
  endTurn(gAlly);
  assert.equal(hasPact(gAlly, 0, 2, ['alliance']), false, '协商解盟应在下一季初正式解除');

  // 3. Counter-offer when gap <= 24
  const gCo = createGame(w, { player: 0, playstyle: 'deep', disaster: 0 });
  gCo.nations[0].relations[2] = gCo.nations[2].relations[0] = 52; // alliance threshold 62, gap = 10 -> counterOffer 40 gold
  const info = analyzeDiplomacy(gCo, 0, 2, 'alliance');
  assert.equal(info.willing, false);
  assert.ok(info.counterOffer && info.counterOffer.indemnity === 40);
  issue(gCo, { type: 'treaty', partner: 2, kind: 'alliance', indemnity: info.counterOffer.indemnity });
  assert.ok(hasPact(gCo, 0, 2, ['alliance']), '按反提补礼应一次签下同盟');

  // 4. Coalition unlocked by recent >= 3 captures
  gCo.recentCaptures = [
    { nation: 3, turn: 1 },
    { nation: 3, turn: 2 },
    { nation: 3, turn: 2 },
  ];
  assert.ok(coalitionTargets(gCo, 0).some((t) => t.nation === 3));
  gCo.nations[0].relations[1] = gCo.nations[1].relations[0] = 48;
  issue(gCo, { type: 'treaty', partner: 1, kind: 'coalition', against: 3 });
  assert.ok(hasPact(gCo, 0, 1, ['coalition']));

  // 5. Vassal tribute & recurring subsidy + exact fiscalOutlook parity
  const gFin = createGame(w, { player: 0, playstyle: 'deep', disaster: 0, victory: 'sandbox' });
  gFin.nations[0].armies[0].troops = 400;
  gFin.nations[1].armies[0].troops = 50;
  // Give player at least >= partner provinces on gFin.world
  for (const r of gFin.world.regions) if (r.owner === 1 && r.id !== gFin.world.countries[1].capital) r.owner = 0;
  gFin.nations[1].talents = []; // keep vassal bureaucracy stable across fiscalOutlook comparison
  gFin.nations[1].tax = 1;
  gFin.nations[1].budgets = { army: 1, education: 1, water: 0 };
  const vasCap = gFin.world.countries[1].capital;
  gFin.provinces[vasCap].population = 4000;
  gFin.provinces[vasCap].buildings.market = 3;
  gFin.nations[0].relations[1] = gFin.nations[1].relations[0] = 65;
  issue(gFin, { type: 'treaty', partner: 1, kind: 'vassal' });
  assert.equal(diplomaticStatus(gFin, 0, 1), '附庸');
  assert.ok(hasPact(gFin, 0, 1, ['passage', 'trade']), '附庸应自动开放过境与互市');

  gFin.nations[0].relations[2] = gFin.nations[2].relations[0] = 45;
  issue(gFin, { type: 'subsidy', partner: 2, amount: 25, seasons: 3 });

  const out = fiscalOutlook(gFin, 0);
  const startGold = gFin.nations[0].gold,
    startGrain = gFin.nations[0].grain;
  endTurn(gFin);
  assert.equal(gFin.nations[0].gold - startGold, out.gold, '含附庸朝贡与持续资助时，预算净金币应与结算完全一致');
  assert.equal(gFin.nations[0].grain - startGrain, out.grain);
  assert.ok(gFin.report.some((line) => line.includes('附庸朝贡')), '国报应列明附庸纳贡金额');
  assert.equal(gFin.nations[0].relations[2], 47, '受资助国与本国关系应每季 +2');
});

test('v5.1: 离间计、带预警的策反流程与查访反制、及 v5.0 旧档迁移', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', disaster: 0, victory: 'sandbox' });
  g.nations[0].gold = 600;

  // 1. Sow discord
  const relBefore = g.nations[2].relations[3];
  issue(g, { type: 'sowDiscord', partner: 2, third: 3, talent: 0 });
  assert.equal(g.nations[0].talents[0].role, 'envoy');
  endTurn(g);
  endTurn(g);
  assert.equal(g.nations[0].talents[0].role, 'idle', '离间完结应释放使节');
  assert.ok(g.nations[2].relations[3] < relBefore - 10, '离间应显著降低目标两国关系');

  // 2. Subvert: gives 1-season warning to defender, then counterSubvert catches spy OR unguarded low-morale flips
  const enemyBorder = w.regions.find(
    (r) =>
      r.owner !== 0 &&
      r.id !== w.countries[r.owner].capital &&
      r.neighbors.some((v) => w.regions[v].owner === 0),
  );
  assert.ok(enemyBorder);
  const gWin = snap(g);
  const defender = enemyBorder.owner;
  gWin.provinces[enemyBorder.id].morale = 25;
  gWin.provinces[enemyBorder.id].buildings.fort = 0;
  gWin.nations[defender].armies = [];
  gWin.nations[0].gold = 500; // keep AI or player ready
  issue(gWin, { type: 'subvert', region: enemyBorder.id, talent: 0 });
  endTurn(gWin); // remaining 3 -> 2
  assert.equal(enemyBorder.owner, defender, '第1季不可无预警盲转');
  endTurn(gWin); // remaining 2 -> 1 (warning turn!)
  assert.equal(gWin.provinces[enemyBorder.id].buildingLog?.subvertWarned, true, '第2季末须向守方发出完整一季预警');

  // Prevent AI from countering inside gWin just to verify capture branch, while testing counterSubvert on branch gDefend
  const gDefend = snap(gWin);
  // Make player control enemyBorder? Or invoke counterSubvert as defender!
  const foil = order(gDefend, { type: 'counterSubvert', region: enemyBorder.id }, defender);
  assert.ok(foil.ok);
  assert.equal(gDefend.operations.length, 0, '查访反制应立即破获在途策反');
  assert.equal(gDefend.nations[0].talents[0].role, 'idle');

  // On gWin, zero defender gold so AI cannot counter, then advance 1 turn to complete subversion
  gWin.nations[defender].gold = 0;
  endTurn(gWin);
  assert.equal(gWin.world.regions[enemyBorder.id].owner, 0, '守方未反制且防备薄弱时策反成事易主');

  // 3. v5.0 Save migration (cityTier=1 -> cityTier=4 & missing 3 new buildings auto-filled)
  const v50Save = createGame(w, { player: 0, playstyle: 'deep', disaster: 0 });
  delete v50Save.cityScale;
  v50Save.provinces[0].cityTier = 1;
  delete v50Save.provinces[0].buildings.farm;
  delete v50Save.provinces[0].buildings.barracks;
  delete v50Save.provinces[0].buildings.embassy;
  assert.ok(isGame(v50Save));
  recoverLegacyState(v50Save);
  assert.equal(v50Save.cityScale, 7);
  assert.equal(v50Save.provinces[0].cityTier, 4, '旧版 v5.0 府城(cityTier=1) 应自动迁移为新体系 4 阶府城');
  assert.equal(v50Save.provinces[0].buildings.farm, 0);
  assert.equal(v50Save.provinces[0].buildings.barracks, 0);
  assert.equal(v50Save.provinces[0].buildings.embassy, 0);
  assert.deepEqual(v50Save, JSON.parse(JSON.stringify(v50Save)), '迁移后必须保持纯 JSON 往返一致');
});
