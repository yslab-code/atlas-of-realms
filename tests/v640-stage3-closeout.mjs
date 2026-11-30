import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import {
  computeEndingRating,
  createGame,
  endTurn,
  expansionFrictionSummary,
  generateAmbitionOffers,
  isGame,
  order,
  recoverLegacyState,
  talentLoyalty,
  talentStance,
  talentStanceNames,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { createGovernanceSample } from '../dist/challenges.js';

test('v6.4.0: 安澜保冬严格按冬季校验、节点方略记录里程碑与综合评级计算', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'unity', disaster: 0 });
  g.ambitionOffers = [
    {
      id: 'amb-winter-test',
      kind: 'winter_safe',
      title: '安澜保冬',
      desc: '度过 1 个完整冬季且无缺粮告警',
      target: 1,
      deadline: g.turn + 8,
      regions: [0],
      rewardLabel: '45金、全境民心+4、信誉+5',
    },
    ...generateAmbitionOffers(g).slice(0, 1),
  ];
  assert.ok(order(g, { type: 'pickAmbition', id: 'amb-winter-test' }).ok);

  // Turn 1 (春), Turn 2 (夏), Turn 3 (秋) must NOT complete winter_safe!
  endTurn(g);
  assert.equal(g.ambition?.kind, 'winter_safe');
  assert.equal(g.ambition?.current, 0, '非冬季推进不应误完成安澜保冬');
  endTurn(g);
  assert.equal(g.ambition?.current, 0);
  endTurn(g);
  assert.equal(g.ambition?.kind, 'winter_safe');
  assert.equal(g.ambition?.current, 0);

  // Turn 4 (冬) with all provinces safe completes winter_safe!
  for (const r of g.world.regions.filter((x) => x.owner === 0)) g.provinces[r.id].food = 60;
  endTurn(g);
  assert.equal(g.ambition, undefined, '安然度过冬季后方略达成');
  assert.equal(g.completedAmbitions, 1);

  // Ratings across victory / rank / defeat
  g.victory = '统一胜利';
  g.outcome = 'victory';
  assert.ok(['甲上', '甲', '乙'].includes(computeEndingRating(g).grade));

  g.victory = '两百季国力评比：本国第 2 名。';
  g.outcome = 'rank';
  g.endingRank = 2;
  assert.equal(computeEndingRating(g).grade, '乙');

  g.victory = '失国：最后一座城已失守';
  g.outcome = 'defeat';
  assert.equal(computeEndingRating(g).grade, '丁');
});

test('v6.4.0: 政见倾向、次年追诉/边将抵触必达闭环、扩张摩擦摘要', () => {
  const g = createGovernanceSample();
  const frontR = g.world.regions.find((r) => r.name === '西关');
  const poorR = g.world.regions.find((r) => r.name === '河东');
  assert.ok(frontR && poorR);

  // Stance determinism + legacy fallback
  const t0 = g.nations[0].talents[0];
  const st0 = talentStance(t0);
  assert.ok(talentStanceNames[st0]);
  const copyLegacy = JSON.parse(JSON.stringify(t0));
  delete copyLegacy.stance;
  assert.ok(['agri', 'frontier', 'commerce'].includes(talentStance(copyLegacy)));

  // Choosing army in dilemma logs slighted_relief grievance -> next turn guarantees grievance petition!
  const dec = storyDecision(g);
  assert.ok(dec && dec.id.startsWith('dilemma-'));
  assert.ok(order(g, { type: 'storyChoice', event: dec.id, choice: 'army' }).ok);
  assert.ok(g.pendingGrievances?.some((x) => x.kind === 'slighted_relief' && x.regionId === poorR.id));

  // Assign an idle civil official to poorR, advance 1 turn -> grievance petition fires and dismiss causes resignation
  const idleGov = g.nations[0].talents.find((x) => x.role === 'governor' && x.target === poorR.id) ?? g.nations[0].talents[0];
  if (idleGov.role !== 'governor' || idleGov.target !== poorR.id) {
    order(g, { type: 'appoint', talent: idleGov.id, role: 'governor', target: poorR.id });
    if (g.pendingGrievances?.[0]) g.pendingGrievances[0].talentId = idleGov.id;
  }
  endTurn(g);
  g.councilTurn = undefined;
  const gCard = storyDecision(g);
  assert.ok(gCard && gCard.id.startsWith('grievance-') && gCard.title.includes('请命'), `应触发追诉请命，实际 ${gCard?.id}`);
  assert.ok(order(g, { type: 'storyChoice', event: gCard.id, choice: 'dismiss' }).ok);
  assert.equal(idleGov.role, 'idle', '驳回追诉应令在任守臣乞休退居');
  assert.equal(g.pendingGrievances?.length ?? 0, 0);

  // Revoking frontier retention triggers morale drop & next-turn revoked_retention grievance
  const g2 = createGovernanceSample();
  const frontR2 = g2.world.regions.find((r) => r.name === '西关');
  assert.ok(order(g2, { type: 'frontierRetention', region: frontR2.id, grant: true }).ok);
  const fric1 = expansionFrictionSummary(g2, 0);
  assert.ok(fric1.items.some((it) => it.includes('边臣留税分权')), '国报扩张摩擦应提示边臣留税');
  const moraleBefore = g2.provinces[frontR2.id].morale;
  assert.ok(order(g2, { type: 'frontierRetention', region: frontR2.id, grant: false }).ok);
  assert.equal(g2.provinces[frontR2.id].morale, Math.max(0, moraleBefore - 4));
  assert.ok(g2.pendingGrievances?.some((x) => x.kind === 'revoked_retention'));

  endTurn(g2);
  g2.councilTurn = undefined;
  const rCard = storyDecision(g2);
  assert.ok(rCard && rCard.id.startsWith('grievance-') && rCard.title.includes('边议'), `应触发收回留税阻力，实际 ${rCard?.id}`);
  const loyBefore = talentLoyalty(g2.nations[0].talents[0]);
  assert.ok(order(g2, { type: 'storyChoice', event: rCard.id, choice: 'appease_gold' }).ok);
  assert.equal(g2.pendingGrievances?.length ?? 0, 0);
  assert.ok(loyBefore >= 0 && isGame(recoverLegacyState(g2) || g2));
});

test('v6.4.0: UI 回放进度条时间锚点、综合评级与地图分类型诏标检查', () => {
  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('replay-anchors') && uiSrc.includes('data-replay-jump'));
  assert.ok(uiSrc.includes('data-replay-jump-map') && uiSrc.includes('canvas.onclick'));
  assert.ok(uiSrc.includes('computeEndingRating') && uiSrc.includes('expansionFrictionSummary'));

  const mapSrc = fs.readFileSync(new URL('../src/atlas-map.ts', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes("'赈'") && mapSrc.includes("'免'") && mapSrc.includes("'留'") && mapSrc.includes("'诏'"));

  const portSrc = fs.readFileSync(new URL('../src/portraits.ts', import.meta.url), 'utf8');
  assert.ok(portSrc.includes('talentStanceNames') && portSrc.includes('政见'));
});
