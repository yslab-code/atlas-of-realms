import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import {
  aptitude,
  createGame,
  endTurn,
  extractKeyTurningPoints,
  generateAmbitionOffers,
  isGame,
  objectives,
  order,
  recoverLegacyState,
  talentLoyalty,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { createGovernanceSample } from '../dist/challenges.js';

test('v6.2.0: 深度自由局阶段方略生成、择定、追踪与达成奖励闭环', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'score', disaster: 0 });
  endTurn(g); // turn becomes 2 -> ambitionOffers generated
  assert.ok(Array.isArray(g.ambitionOffers) && g.ambitionOffers.length === 2, '第 2 季后应生成 2 项阶段方略候选');

  // Force a clear frontier_fort offer & pick it
  const border = g.world.regions.find((r) => r.owner === 0 && r.neighbors.some((v) => g.world.regions[v].owner !== 0));
  assert.ok(border);
  g.ambitionOffers = [
    {
      id: 'amb-fort-test',
      kind: 'frontier_fort',
      title: `固关筑垒（${border.name}）`,
      desc: '筑关驻军测试',
      target: 1,
      deadline: g.turn + 8,
      regions: [border.id],
      rewardLabel: '40物资、4季「边备严整」国诏',
    },
    ...generateAmbitionOffers(g).slice(0, 1),
  ];

  const pickRes = order(g, { type: 'pickAmbition', id: 'amb-fort-test' });
  assert.ok(pickRes.ok, pickRes.message);
  assert.equal(g.ambition?.id, 'amb-fort-test');
  assert.equal(g.ambitionOffers, undefined);
  assert.ok(objectives(g)[0].text.includes('阶段方略'), '激活方略应显示在任务列表首位');

  // Satisfy frontier_fort: >= 1 fort + >= 40 troops stationed
  g.provinces[border.id].buildings.fort = 1;
  g.nations[0].armies.push({ id: g.nations[0].nextArmy++, region: border.id, troops: 45, target: null, defending: true });
  const goodsBefore = g.nations[0].goods;
  endTurn(g);

  assert.equal(g.ambition, undefined, '达成后应清出当前方略槽');
  assert.equal(g.completedAmbitions, 1, '应累计已成阶段方略计数');
  assert.ok(g.nations[0].goods >= goodsBefore + 40, '应发放 40 物资奖励');
  assert.ok(g.nations[0].edicts?.some((e) => e.id === 'edict-amb-fort'), '应颁行边备严整国诏');
  assert.ok(g.chronicleLog?.some((e) => e.title.includes('方略达成')), '应写入本纪');
});

test('v6.2.0: 跨年政务忠心记账、适任实效与忠心过低触发直谏奏折', () => {
  const g = createGovernanceSample();
  const frontR = g.world.regions.find((r) => r.name === '西关');
  const poorR = g.world.regions.find((r) => r.name === '河东');
  assert.ok(frontR && poorR);

  // Assign a general at Xiguan and make sure civil talent is idle/governor
  const gen = g.nations[0].talents[2];
  const frontArmy = g.nations[0].armies.find((a) => a.region === frontR.id);
  assert.ok(frontArmy);
  assert.ok(order(g, { type: 'appoint', talent: gen.id, role: 'general', target: frontArmy.id }).ok);

  const civil = g.nations[0].talents[0];
  const baseApt = aptitude(civil, 'governor');

  // Dilemma chooses army -> civil loses loyalty (-8), general gains loyalty (+10)
  const dec = storyDecision(g);
  assert.ok(dec && dec.id.startsWith('dilemma-'));
  assert.ok(order(g, { type: 'storyChoice', event: dec.id, choice: 'army' }).ok);
  assert.equal(talentLoyalty(civil), 57);
  assert.equal(talentLoyalty(gen), 75);
  assert.ok((civil.ledger?.length ?? 0) >= 1 && civil.ledger[0].includes('未获足额'));

  // Frontier retention grant/revoke updates loyalty & ledger
  assert.ok(order(g, { type: 'frontierRetention', region: frontR.id, grant: true }).ok);
  assert.equal(talentLoyalty(gen), 83);
  assert.equal(aptitude(gen, 'general'), gen.skill + (gen.focus === 'military' ? 1 : 0) + 1, '忠心 >=80 适任度应 +1');
  assert.ok(order(g, { type: 'frontierRetention', region: frontR.id, grant: false }).ok);
  assert.equal(talentLoyalty(gen), 73);

  // Drop civil loyalty below 40 -> aptitude -1 & triggers remonstrance in turn >= 5
  civil.loyalty = 35;
  assert.equal(aptitude(civil, 'governor'), Math.max(1, baseApt - 1), '忠心 <40 适任度应 -1');
  g.turn = 5;
  g.councilTurn = undefined;
  g.councilHistory = { shortage: 5, dilemma: 5 };
  const rem = storyDecision(g);
  assert.ok(rem && rem.id.startsWith('remonstrance-'), `忠心过低应触发直谏奏折，实际: ${rem?.id}`);
  assert.ok(order(g, { type: 'storyChoice', event: rem.id, choice: 'appease' }).ok);
  assert.equal(talentLoyalty(civil), 55, '补拨安抚后忠心应恢复 +20');

  // Reward talent increases loyalty
  assert.ok(order(g, { type: 'rewardTalent', talent: civil.id }).ok);
  assert.equal(talentLoyalty(civil), 67);
});

test('v6.2.0: 关键转折提炼、旧档兼容与回放/档案/地图诏标源码检查', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 2024 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'score' });
  g.chronicleLog = [
    { turn: 2, year: 1, season: '夏', kind: 'mandate', title: '开仓赈民', text: '赈济边境', regions: [0] },
    { turn: 5, year: 2, season: '春', kind: 'building', title: '丹渡晋升府城', text: '营造完竣', regions: [0] },
    { turn: 8, year: 2, season: '冬', kind: 'war', title: '攻克要津', text: '夺下渡口', regions: [1] },
  ];
  const tps = extractKeyTurningPoints(g, 3);
  assert.equal(tps.length, 3);
  assert.equal(tps[0].turn, 2);
  assert.equal(tps[2].turn, 8);

  // Backwards compatibility without Stage 3 fields
  const legacy = JSON.parse(JSON.stringify(g));
  delete legacy.ambition;
  delete legacy.ambitionOffers;
  delete legacy.completedAmbitions;
  for (const t of legacy.nations[0].talents) {
    delete t.loyalty;
    delete t.ledger;
  }
  recoverLegacyState(legacy);
  assert.ok(isGame(legacy));
  assert.equal(talentLoyalty(legacy.nations[0].talents[0]), 65);

  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('关键转折本纪') && uiSrc.includes('replay-year-log') && uiSrc.includes('pick-ambition-'));
  const portSrc = fs.readFileSync(new URL('../src/portraits.ts', import.meta.url), 'utf8');
  assert.ok(portSrc.includes('君臣记账') && portSrc.includes('talentLoyalty'));
  const mapSrc = fs.readFileSync(new URL('../src/atlas-map.ts', import.meta.url), 'utf8');
  assert.ok(mapSrc.includes("'诏'"));
});
