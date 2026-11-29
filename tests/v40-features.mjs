import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { atWar, createGame, endTurn, fiscalOutlook, isGame, order, personality, previewOrder, tradeUnitPrice } from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { planFront } from '../dist/strategy.js';

const snap = g => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('P1: 奇偶季反转结算顺序使对称互攻均衡，不再单边压倒', () => {
  let oddWins0 = 0, evenWins0 = 0;
  for (let seed = 1; seed <= 40; seed++) {
    for (const startTurn of [1, 2]) {
      const w = generateWorld({ scenario: 'tutorial', seed });
      const g = createGame(w, { player: 0, disaster: 0 });
      g.turn = startTurn;
      for (const r of g.world.regions) r.owner = r.id < 4 ? 0 : 1;
      for (const p of g.provinces) p.food = 100;
      g.nations[0].grain = 500;
      g.nations[1].grain = 500;
      g.nations[0].armies = [{ id: 0, region: 2, troops: 90, target: 4, defending: false, against: 1 }];
      g.nations[1].armies = [{ id: 0, region: 4, troops: 90, target: 2, defending: false, against: 0 }];
      g.world.regions[2].terrain = '平原';
      g.world.regions[4].terrain = '平原';
      if (!g.world.regions[2].neighbors.includes(4)) {
        g.world.regions[2].neighbors.push(4);
        g.world.regions[4].neighbors.push(2);
      }
      g.wars = [{ a: 0, b: 1, since: 1 }];
      endTurn(g);
      if (g.world.regions[4].owner === 0) {
        if (startTurn === 1) oddWins0++; else evenWins0++;
      }
    }
  }
  assert.ok(evenWins0 > 25 && oddWins0 < 10, `奇偶季反转后先手轮换应平衡: oddWins0=${oddWins0}, evenWins0=${evenWins0}`);
});

test('P1: 遣使修好有成本与冷却，盟军协防与关城/驿站/动态物资价生效', () => {
  const w = generateWorld({ size: 24, nations: 4, seed: 33 });
  const g = createGame(w, { player: 0, victory: 'sandbox', disaster: 0 });
  const rel0 = g.nations[0].relations[1];
  issue(g, { type: 'gift', partner: 1, resource: 'goods', amount: 40 });
  assert.ok(g.nations[0].relations[1] > rel0);
  assert.equal(order(g, { type: 'gift', partner: 1, resource: 'gold', amount: 30 }).ok, false, '4季冷却期内应拒签');

  const cap = w.countries[0].capital;
  issue(g, { type: 'build', region: cap, building: 'fort' });
  issue(g, { type: 'build', region: cap, building: 'post' });
  assert.equal(g.provinces[cap].buildings.fort, 1);
  assert.equal(g.provinces[cap].buildings.post, 1);

  // Goods dynamic price responds to scarcity & surplus
  const highPrice = (() => {
    const s = snap(g);
    s.nations[1].goods = 5;
    s.wars = [{ a: 0, b: 2, since: 1 }];
    return tradeUnitPrice(s, 0, 1, 'goods');
  })();
  const lowPrice = (() => {
    const s = snap(g);
    s.nations[1].goods = 1200;
    s.nations[0].goods = 500;
    return tradeUnitPrice(s, 0, 1, 'goods');
  })();
  assert.ok(highPrice > lowPrice, `物资动态价格异常: high=${highPrice}, low=${lowPrice}`);
});

test('v4.0: 省际调粮受粮道与余粮约束，历史剧本名将开局带实职，国风与预估一致', () => {
  const w = generateWorld({ scenario: 'changping', seed: 260 });
  const g = createGame(w, { player: 0, story: 'changping', disaster: 0 });
  const [cap, front] = g.story.landmarks;
  // Historical appointments
  const lianPo = g.nations[0].talents.find(t => t.name === '廉颇');
  const baiQi = g.nations[1].talents.find(t => t.name === '白起');
  assert.equal(lianPo.role, 'general');
  assert.equal(lianPo.skill, 5);
  assert.equal(baiQi.role, 'general');
  assert.equal(baiQi.skill, 5);

  // Provincial transfer
  g.provinces[cap].food = 80;
  const beforeFront = g.provinces[front].food;
  issue(g, { type: 'transfer', from: cap, to: front, amount: 25 });
  assert.equal(g.provinces[cap].food, 55);
  assert.equal(g.provinces[front].food, beforeFront + 25);

  // Blocked transfer when road flooded
  g.provinces[front].disaster = { kind: '洪水', remaining: 1 };
  assert.equal(previewOrder(g, { type: 'transfer', from: cap, to: front, amount: 10 }).ok, false);

  // Trait fiscal consistency check across all 3 personalities
  for (let seed = 1; seed <= 12; seed++) {
    const fg = createGame(generateWorld({ size: 24, nations: 3, seed }), { player: 0, disaster: 0 });
    const out = fiscalOutlook(fg, 0);
    const g0 = fg.nations[0].gold, gr0 = fg.nations[0].grain;
    endTurn(fg);
    assert.equal(fg.nations[0].gold - g0, out.gold);
    assert.equal(fg.nations[0].grain - gr0, out.grain);
    assert.ok(['扩张', '商贸', '守成'].includes(personality(fg, 0)));
  }
});

test('v4.0: 自由局动态朝议按局势触发且两项选择均可落地推进', () => {
  const w = generateWorld({ size: 80, nations: 5, seed: 77 });
  const g = createGame(w, { player: 0, victory: 'score', disaster: 0 });
  const seen = new Set();
  for (let t = 0; t < 24; t++) {
    const dec = storyDecision(g);
    if (dec) {
      assert.equal(dec.options.length, 2);
      seen.add(dec.id.split('-')[0]);
      const opt = dec.options.find(o => previewOrder(g, { type: 'storyChoice', event: dec.id, choice: o.id }).ok);
      if (opt) issue(g, { type: 'storyChoice', event: dec.id, choice: opt.id });
    }
    endTurn(g);
  }
  assert.ok(seen.size >= 3, '应触发多种不同情境朝议，实际: ' + [...seen].join(','));
  assert.ok(isGame(g));
});

test('v4.0.1: 鼎足敌方名将挂前线军团、被围 AI 照常内政、盟军主动协防', () => {
  const dz = createGame(generateWorld({ scenario: 'sanguo', seed: 250 }), { player: 0, story: 'dingzu', disaster: 0 });
  const dengAi = dz.nations[1].talents.find(t => t.name === '邓艾');
  const luKang = dz.nations[2].talents.find(t => t.name === '陆抗');
  assert.equal(dz.world.regions[dz.nations[1].armies[dengAi.target].region].name, '陈仓');
  assert.equal(dz.world.regions[dz.nations[2].armies[luKang.target].region].name, '武昌');

  // Surrounded AI (at war with all neighbors) still researches and builds
  const w = generateWorld({ size: 24, nations: 3, seed: 51 });
  const sg = createGame(w, { player: 0, victory: 'score', disaster: 0 });
  sg.wars = [{ a: 1, b: 0, since: 1 }, { a: 1, b: 2, since: 1 }];
  sg.nations[1].studying = null;
  sg.nations[1].research = 0;
  for (let t = 0; t < 8; t++) endTurn(sg);
  assert.ok(sg.nations[1].research > 0 || sg.nations[1].tech.some(x => x > 0), '四面受敌 AI 不应跳过内政科研');

  // Allied defense: nation 2 (allied with 0) steps in against nation 1 (at war with 0)
  const ag = createGame(generateWorld({ size: 24, nations: 3, seed: 11 }), { player: 0, victory: 'sandbox', disaster: 0 });
  ag.turn = 6;
  ag.wars = [{ a: 0, b: 1, since: 1 }];
  ag.treaties = [{ a: 0, b: 2, kind: 'alliance', remaining: 20 }];
  ag.nations[2].grain = 300;
  ag.nations[2].armies[0].troops = 180;
  const n2AdjTo1 = ag.world.regions.find(r => r.owner === 2 && r.neighbors.some(v => ag.world.regions[v].owner === 1));
  if (n2AdjTo1) {
    ag.nations[2].armies[0].region = n2AdjTo1.id;
    for (let t = 0; t < 6 && !atWar(ag, 2, 1); t++) { ag.turn++; planFront(ag, 2); }
    assert.ok(atWar(ag, 2, 1), '盟友粮足时应主动协防共同敌国');
  }
});

test('v4.0.1: 缺粮、失关、盟约同一场危机下两条路线均可走通并产生不同局势', () => {
  const base = createGame(generateWorld({ size: 80, nations: 5, seed: 88 }), { player: 0, victory: 'score', disaster: 0 });
  base.turn = 6;
  const cap = base.world.countries[0].capital;
  const foreignAdj = base.world.regions.find(r => r.owner !== 0 && r.neighbors.some(v => base.world.regions[v].owner === 0));
  const ownAdj = base.world.regions[foreignAdj.neighbors.find(v => base.world.regions[v].owner === 0)];

  // 1. 缺粮危机双路线
  const gShort = snap(base);
  gShort.provinces[cap].food = 2;
  gShort.nations[0].shortage = 1;
  const dShort = storyDecision(gShort);
  assert.ok(dShort && dShort.id.startsWith('shortage-'));
  const sA = snap(gShort), sB = snap(gShort);
  issue(sA, { type: 'storyChoice', event: dShort.id, choice: 'grain' });
  issue(sB, { type: 'storyChoice', event: dShort.id, choice: 'reserve' });
  assert.ok(sA.provinces[cap].food > sB.provinces[cap].food && sA.nations[0].grain < sB.nations[0].grain);
  endTurn(sA); endTurn(sB);

  // 2. 失关危机双路线
  const gLoss = snap(base);
  gLoss.lostProvince = { region: foreignAdj.id, turn: gLoss.turn, enemy: foreignAdj.owner };
  const dLoss = storyDecision(gLoss);
  assert.ok(dLoss && dLoss.id.startsWith('loss-'));
  const lA = snap(gLoss), lB = snap(gLoss);
  issue(lA, { type: 'storyChoice', event: dLoss.id, choice: 'counter' });
  issue(lB, { type: 'storyChoice', event: dLoss.id, choice: 'hold' });
  const troopsA = lA.nations[0].armies.reduce((s, a) => s + a.troops, 0);
  const troopsB = lB.nations[0].armies.reduce((s, a) => s + a.troops, 0);
  assert.ok(troopsA > troopsB);
  assert.ok((lB.provinces[ownAdj.id].buildings.fort ?? 0) > (lA.provinces[ownAdj.id].buildings.fort ?? 0) || Object.values(lB.provinces).some((p, i) => (p.buildings.fort ?? 0) > (lA.provinces[i].buildings.fort ?? 0)));
  endTurn(lA); endTurn(lB);

  // 3. 盟约危机双路线
  const gAlly = snap(base);
  gAlly.treaties = [{ a: 0, b: 1, kind: 'alliance', remaining: 12 }];
  const dAlly = storyDecision(gAlly);
  assert.ok(dAlly && dAlly.id.startsWith('alliance-'));
  const aA = snap(gAlly), aB = snap(gAlly);
  issue(aA, { type: 'storyChoice', event: dAlly.id, choice: 'aid' });
  issue(aB, { type: 'storyChoice', event: dAlly.id, choice: 'pact' });
  assert.ok(aA.nations[0].relations[1] > aB.nations[0].relations[1]);
  assert.ok(aB.nations[0].gold > aA.nations[0].gold);
  endTurn(aA); endTurn(aB);
});
