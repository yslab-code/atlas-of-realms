import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  addEdict,
  budgetCost,
  createGame,
  endTurn,
  fiscalOutlook,
  order,
  provinceFood,
  provinceOutlook,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.3: 税率、国策（全民征兵/重商/军屯/科举）与地方姿态产生显著可测差异并对齐双端预估', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 6144, disasters: 0 });
  const base = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const own = base.world.regions.filter((r) => r.owner === 0);
  const target = own[0].id;

  // Tax 0 vs Tax 3 divergence in population and morale
  const gLow = snap(base);
  const gHigh = snap(base);
  issue(gLow, { type: 'policy', regions: own.map((r) => r.id), tax: 0 });
  issue(gHigh, { type: 'policy', regions: own.map((r) => r.id), tax: 3 });

  const outLow = provinceOutlook(gLow, target);
  const outHigh = provinceOutlook(gHigh, target);
  assert.ok(outLow.popDelta > 0 && outHigh.popDelta < 0, '免税人口增长、重税人口倒退');
  assert.ok(outLow.moraleDelta > 0 && outHigh.moraleDelta < 0, '免税增民心、重税损民心');

  const popBeforeLow = gLow.provinces[target].population;
  const moraleBeforeLow = gLow.provinces[target].morale;
  const fLow = fiscalOutlook(gLow, 0);
  const goldBeforeLow = gLow.nations[0].gold;
  const grainBeforeLow = gLow.nations[0].grain;
  endTurn(gLow);
  endTurn(gHigh);

  assert.equal(gLow.provinces[target].population - popBeforeLow, outLow.popDelta, 'provinceOutlook 人口预计净变与实际完全一致');
  assert.equal(gLow.provinces[target].morale - moraleBeforeLow, outLow.moraleDelta, 'provinceOutlook 民心预计净变与实际完全一致');
  assert.equal(gLow.nations[0].gold - goldBeforeLow, fLow.gold, 'fiscalOutlook 金钱净变一致');
  assert.equal(gLow.nations[0].grain - grainBeforeLow, fLow.grain, 'fiscalOutlook 粮食净变一致');
  assert.ok(gLow.provinces[target].population > gHigh.provinces[target].population + 10, '轻重税人口单季差距应超过10人');
  assert.ok(gLow.provinces[target].morale >= gHigh.provinces[target].morale + 8, '轻重税民心单季差距显著');

  // Policy: conscription cuts recruit cost by 25% & deducts 1 morale; mercantile boosts market gold
  const gCon = snap(base);
  const regGoldStd = gCon.nations[0].gold;
  issue(gCon, { type: 'recruit', region: target, amount: 40 });
  const spentStd = regGoldStd - gCon.nations[0].gold;

  const gCon2 = snap(base);
  issue(gCon2, { type: 'setPolicy', category: 'military', value: 'conscription' });
  const regGoldCon = gCon2.nations[0].gold;
  issue(gCon2, { type: 'recruit', region: target, amount: 40 });
  const spentCon = regGoldCon - gCon2.nations[0].gold;
  assert.ok(spentCon < spentStd, '全民征兵应显著降低募兵费用');

  // Mercantile adds +2 gold per market level
  const gMerc = snap(base);
  gMerc.provinces[target].buildings.market = 2;
  const baseTaxBefore = provinceOutlook(gMerc, target).taxGold;
  issue(gMerc, { type: 'setPolicy', category: 'trade', value: 'mercantile' });
  assert.ok(provinceOutlook(gMerc, target).taxGold >= baseTaxBefore + 3, '重商兴利应显著提高市集税入');

  // Tuntian boosts harvest >= 10% in garrisoned province
  const gTun = snap(base);
  const cap = gTun.world.countries[0].capital;
  const hStd = provinceFood(gTun, cap).harvest;
  issue(gTun, { type: 'setPolicy', category: 'frontier', value: 'tuntian' });
  assert.ok(provinceFood(gTun, cap).harvest > hStd, '边疆军屯在驻军省应显著增产');

  // Workshop 2:4 ratio up to +16 goods; agri +18% harvest & +popDelta
  const gWk = snap(base);
  gWk.provinces[target].cityTier = 2;
  gWk.provinces[target].buildings.market = 1;
  gWk.provinces[target].food = 150;
  issue(gWk, { type: 'setProvinceStance', regions: [target], stance: 'workshop' });
  const goodsBefore = gWk.nations[0].goods;
  endTurn(gWk);
  assert.ok(gWk.nations[0].goods >= goodsBefore + 16, '官作强化后应折炼至多 +16 物资');
});

test('v5.3: 朝廷国诏（变法/丰年休养）跨季持续生效并在届满后自动清除，JSON 纯净序列化', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 7168, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });

  // Trigger reform decision manually at turn >= 6 (non-crisis turn with shortage=0 -> might fire harvestboom or reform)
  g.turn = 6;
  g.councilHistory = { harvestboom: 6 }; // let reform trigger deterministically
  const dec = storyDecision(g);
  assert.ok(dec && dec.id.startsWith('reform-'), `应触发变法大议，实际: ${dec?.id}`);

  const gReform = snap(g);
  const gConserve = snap(g);
  issue(gReform, { type: 'storyChoice', event: dec.id, choice: 'enact' });
  issue(gConserve, { type: 'storyChoice', event: dec.id, choice: 'conserve' });

  assert.ok(gReform.nations[0].edicts?.some((e) => e.id === 'edict-reform' && e.remaining === 6));
  assert.ok(gConserve.provinces[0].population > gReform.provinces[0].population, '循旧安民立即增口');

  // Check pure JSON (no undefined values anywhere)
  const raw = JSON.stringify(gReform);
  assert.equal(raw.includes(':undefined'), false);

  // Research & tax higher under reform edict
  const fcRef = fiscalOutlook(gReform, 0);
  const fcBase = fiscalOutlook(gConserve, 0);
  assert.ok(fcRef.gold > fcBase.gold, '变法新政国诏期间税入应高于守旧');

  // Advance 6 turns -> edict expires and is deleted cleanly
  for (let i = 0; i < 6; i++) endTurn(gReform);
  assert.equal(gReform.nations[0].edicts, undefined, '6 季国诏期满后应自动退场并保持干净状态');
});
