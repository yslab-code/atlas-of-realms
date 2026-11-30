import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn, order } from '../dist/rules.js';
import { analyzeThreatLinks, findReliefSource } from '../dist/supply-view.js';
import { tutorialDebrief } from '../dist/stories.js';

test('v6.1.0: analyzeThreatLinks 准确识别行军/围城威胁及断供下游省区与商路', () => {
  const w = generateWorld({ scenario: 'tutorial', seed: 8 });
  // Player owns 0, 1, 2, 6, 7; nation 1 owns 3, 4, 5. Give 3 to player so 7 depends on 3!
  w.regions[3].owner = 0;
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  g.wars = [{ a: 0, b: 1, since: 1 }];
  g.treaties.push({ a: 0, b: 1, kind: 'trade', remaining: 4 });
  g.trades.push({ buyer: 0, seller: 1, resource: 'grain', amount: 10, remaining: 4, route: [0, 3, 4, 5], via: [], blocked: null });
  // Enemy army marching toward gate 3 (石门关)
  g.nations[1].armies = [{ id: 0, region: 4, troops: 88, target: 3, against: 0, defending: false }];

  const links = analyzeThreatLinks(g, 0);
  assert.equal(links.length, 1);
  assert.equal(links[0].target, 3);
  assert.equal(links[0].from, 4);
  assert.equal(links[0].troops, 88);
  assert.equal(links[0].kind, 'march');
  assert.ok(links[0].atRiskSupply.includes(7), '若失石门关(3)，丰仓(7)将断供');
  assert.equal(links[0].atRiskTrades, 1, '应计入经过石门关的 1 条商约');

  // Siege threat also detected
  g.nations[1].armies = [{ id: 0, region: 4, troops: 64, target: null, defending: false, sieging: 3 }];
  const siegeLinks = analyzeThreatLinks(g, 0);
  assert.equal(siegeLinks.length, 1);
  assert.equal(siegeLinks[0].kind, 'siege');
});

test('v6.1.0: findReliefSource 区分通路畅通粮源与断路阻塞点', () => {
  const w = generateWorld({ scenario: 'tutorial', seed: 8 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  // Region 7 (丰仓) is cut off by region 3 (石门关, owner 1)
  g.provinces[7].food = 5;
  const blocked = findReliefSource(g, 7, 0);
  assert.equal(blocked.open, false);
  assert.ok(blocked.blocks.includes(3), '石门关未通行时应指出 3 为阻断点');

  // Open passage/ownership -> finds nearest surplus province
  w.regions[3].owner = 0;
  const gOpen = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  gOpen.provinces[7].food = 5;
  gOpen.provinces[1].food = 80;
  const open = findReliefSource(gOpen, 7, 0);
  assert.equal(open.open, true);
  assert.ok(open.route.length >= 2);
  assert.ok(open.source >= 0);

  // Flood on gate blocks relief route
  gOpen.provinces[3].disaster = { kind: '洪水', remaining: 2 };
  const flooded = findReliefSource(gOpen, 7, 0);
  assert.equal(flooded.open, false);
  assert.ok(flooded.blocks.includes(3), '洪水阻断时应指出受灾阻断点');
});

test('v6.1.0: 《石门粮道》双路线复盘与深度局首季具体国报', () => {
  // Route A: diplomatic passage
  const gDip = createGame(generateWorld({ scenario: 'tutorial', seed: 8 }), { player: 0, story: 'tutorial', disaster: 0 });
  gDip.nations[0].relations[1] = gDip.nations[1].relations[0] = 55;
  assert.ok(order(gDip, { type: 'treaty', partner: 1, kind: 'passage' }).ok);
  endTurn(gDip);
  assert.equal(gDip.outcome, 'victory');
  const dDip = tutorialDebrief(gDip);
  assert.ok(dDip && dDip.routeLabel.includes('缔约通粮'));
  assert.ok(dDip.altHint.includes('强攻夺关'));

  // Route B: military capture
  const gMil = createGame(generateWorld({ scenario: 'tutorial', seed: 8 }), { player: 0, story: 'tutorial', disaster: 0 });
  assert.ok(order(gMil, { type: 'dispatch', army: 0, target: 3, amount: 90, confirmHostile: true }).ok);
  endTurn(gMil);
  endTurn(gMil);
  assert.equal(gMil.outcome, 'victory');
  const dMil = tutorialDebrief(gMil);
  assert.ok(dMil && dMil.routeLabel.includes('据关转运'));
  assert.ok(dMil.altHint.includes('通行'));

  // Deep mode opening report is concrete
  const gDeep = createGame(generateWorld({ size: 32, nations: 4, seed: 1024 }), { player: 0, playstyle: 'deep', victory: 'score' });
  assert.ok(gDeep.report[0].includes('开国') && gDeep.report[0].includes('接壤'), `首季国报应含开国与接壤态势: ${gDeep.report[0]}`);
});

test('v6.1.0: 首页分级主推、冒烟兼容、精简 mapbar 与地图威胁绘制回归检查', () => {
  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('快速征服 · 生成随机世界'), '需保留生成随机世界按钮文案供冒烟测试');
  assert.ok(uiSrc.includes("'继续 · ' + last.world.countries[last.player].name"), '有存档时需主推继续按钮');
  assert.ok(uiSrc.includes("'入门推演 · 石门粮道'"), '无存档新玩家需主推石门粮道');
  assert.ok(uiSrc.includes('crisis-bar'), '省区底栏需包含危机应对条');
  assert.ok(
    uiSrc.includes('<select id="map-layer" aria-label="地图视图">${opts(Object.entries(layerLabels), mapLayer)}</select>${button(\'图例\''),
    '局内 mapbar 应移除重复的地形/势力切换按钮',
  );
  assert.equal(uiSrc.includes('guide-card'), false, '应移除占屏的新政指引静态卡片');

  const mapSrc = fs.readFileSync(new URL('../src/atlas-map.ts', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes('analyzeThreatLinks') && mapSrc.includes('findReliefSource'));
  assert.ok(mapSrc.includes("'缺粮'") && mapSrc.includes("'关隘'") && mapSrc.includes("'粮源'"));
});
