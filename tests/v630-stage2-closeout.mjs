import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn, order } from '../dist/rules.js';
import { analyzeThreatLinks } from '../dist/supply-view.js';
import { tutorialDebrief } from '../dist/stories.js';

test('v6.3.0: analyzeThreatLinks 返回精准受威胁商路索引 atRiskTradeIndices', () => {
  const w = generateWorld({ scenario: 'tutorial', seed: 8 });
  w.regions[3].owner = 0;
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  g.wars = [{ a: 0, b: 1, since: 1 }];
  g.trades = [
    { buyer: 0, seller: 1, resource: 'grain', amount: 10, remaining: 4, route: [0, 1, 2], via: [], blocked: null },
    { buyer: 0, seller: 1, resource: 'grain', amount: 12, remaining: 4, route: [0, 3, 4, 5], via: [], blocked: null },
  ];
  g.nations[1].armies = [{ id: 0, region: 4, troops: 80, target: 3, against: 0, defending: false }];

  const links = analyzeThreatLinks(g, 0);
  assert.equal(links.length, 1);
  assert.equal(links[0].atRiskTrades, 1);
  assert.deepEqual(links[0].atRiskTradeIndices, [1]);
});

test('v6.3.0: 《石门粮道》双路线 tutorialDebrief 返回结构化三行代价对照表 rows', () => {
  const gDip = createGame(generateWorld({ scenario: 'tutorial', seed: 8 }), { player: 0, story: 'tutorial', disaster: 0 });
  gDip.nations[0].relations[1] = gDip.nations[1].relations[0] = 55;
  assert.ok(order(gDip, { type: 'treaty', partner: 1, kind: 'passage' }).ok);
  endTurn(gDip);
  const dDip = tutorialDebrief(gDip);
  assert.ok(dDip && dDip.rows.length === 3);
  assert.equal(dDip.rows[0].metric, '动用兵力 / 损耗');
  assert.ok(dDip.rows[0].actual.includes('零损借道'));

  const gMil = createGame(generateWorld({ scenario: 'tutorial', seed: 8 }), { player: 0, story: 'tutorial', disaster: 0 });
  assert.ok(order(gMil, { type: 'dispatch', army: 0, target: 3, amount: 90, confirmHostile: true }).ok);
  endTurn(gMil);
  endTurn(gMil);
  const dMil = tutorialDebrief(gMil);
  assert.ok(dMil && dMil.rows.length === 3);
  assert.ok(dMil.rows[0].actual.includes('强攻夺关'));
});

test('v6.3.0: 危机条同屏比价、脉冲引导、色盲徽标与移动端 <=900px HUD 减法验证', () => {
  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('go-trade') && uiSrc.includes('去外交购粮'));
  assert.ok(uiSrc.includes('调近军驰援（') && uiSrc.includes('紧急调粮（') && uiSrc.includes('遣使交涉（'));
  assert.ok(uiSrc.includes('debrief-table') && uiSrc.includes('恢复全图视图'));
  assert.ok(uiSrc.includes('① 点') && uiSrc.includes('mobile-subtabs'));

  const mapSrc = fs.readFileSync(new URL('../src/atlas-map.ts', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes('atRiskTradeIndices') && mapSrc.includes('#c9521e'));
  assert.ok(mapSrc.includes("'战'") && mapSrc.includes("'盟'") && mapSrc.includes("'断'"));
  assert.ok(mapSrc.includes('pulseTimer') && mapSrc.includes('prefers-reduced-motion: reduce'));

  const cssSrc = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const mIdx = cssSrc.indexOf('@media (max-width: 900px)');
  const mBlock = cssSrc.slice(mIdx, mIdx + 900);
  assert.ok(mBlock.includes('[data-do="tab-任务"]') && mBlock.includes('[data-do="tab-学府"]') && mBlock.includes('display: none'));
  assert.ok(mBlock.includes('.mapbar [data-do="fit"]'));
  assert.equal(mBlock.includes('[data-do="tab-政务"]'), false, '窄屏下政务、军务、查找、图例需保持可见以保手机触达及冒烟测试');
  assert.equal(mBlock.includes('[data-do="tab-军务"]'), false);
  assert.equal(mBlock.includes('[data-do="tab-查找"]'), false);
});
