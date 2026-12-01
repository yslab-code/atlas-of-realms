import test from 'node:test';
import assert from 'node:assert/strict';
import { createChallenge, CHALLENGES, advanceChallenge, challengeObjectives } from '../dist/challenges.js';
import { createGame, endTurn, order } from '../dist/rules.js';
import { generateWorld } from '../dist/world.js';
import { planFront } from '../dist/strategy.js';
import { recordChallengeBest, readMeta } from '../dist/meta.js';

function playToEnding(g) {
  for (let i = 0; i < 12 && !g.victory; i++) endTurn(g);
  return g.outcome;
}

test('七道战役用世界种子重试时还原同一开局', () => {
  for (const { id } of CHALLENGES) {
    for (const g of [createChallenge(id), createChallenge(id, 9001)]) {
      assert.deepEqual(createChallenge(id, g.world.seed), g, id);
    }
  }
});

test('守西关默认局势需要决策，调京畿援兵可取胜并记录实际完成季数', () => {
  const idle = createChallenge('challenge_hold');
  assert.equal(playToEnding(idle), 'defeat');
  const g = createChallenge('challenge_hold');
  assert.ok(order(g, { type: 'move', army: 1, target: 3 }).ok);
  assert.equal(playToEnding(g), 'victory');
  assert.equal(g.turn, 4);
  let raw = null;
  const store = { getItem: () => raw, setItem: (_, v) => { raw = v; } };
  recordChallengeBest(g, '甲', store);
  assert.equal(readMeta(store).challengeBest.challenge_hold.turns, 3);
  const legacy = JSON.parse(raw);
  delete legacy.completedSeasonRecords;
  legacy.challengeBest.challenge_hold.turns = 4;
  raw = JSON.stringify(legacy);
  assert.equal(readMeta(store).challengeBest.challenge_hold.turns, 3);
  assert.equal(readMeta(store).challengeBest.challenge_hold.turns, 3);
  raw = null;
  g.modified = true;
  recordChallengeBest(g, '甲', store);
  assert.equal(raw, null);
});

test('休整一次后不可在同季反复补充军心或立即重新出征', () => {
  const g = createChallenge('challenge_underdog');
  const a = g.nations[0].armies[1];
  const before = a.morale;
  assert.ok(order(g, { type: 'retreat', army: a.id }).ok);
  assert.equal(a.morale, before + 4);
  assert.equal(order(g, { type: 'retreat', army: a.id }).ok, false);
  assert.equal(order(g, { type: 'move', army: a.id, target: 3 }).ok, false);
  assert.equal(a.morale, before + 4);
  endTurn(g);
  assert.ok(order(g, { type: 'retreat', army: a.id }).ok);
});

test('小国逆袭强敌会进军，首季双路夺城路线仍可通关', () => {
  const idle = createChallenge('challenge_underdog');
  endTurn(idle);
  assert.ok(idle.nations[1].armies.some(a => a.target !== null || a.actedTurn === 1));
  assert.equal(playToEnding(idle), 'defeat');
  const g = createChallenge('challenge_underdog');
  assert.ok(order(g, { type: 'move', army: 0, target: 2 }).ok);
  assert.ok(order(g, { type: 'move', army: 1, target: 6 }).ok);
  endTurn(g);
  assert.equal(g.outcome, 'victory');
});

test('公开行军威胁治所时邻城预备队实际回防', () => {
  for (const diff of ['easy', 'normal', 'hard', 'expert']) {
    const w = generateWorld({ scenario: 'tutorial', seed: 310 });
    w.countries[1].capital = 0;
    w.countries[0].capital = 5;
    for (const r of w.regions) r.owner = [0, 1, 3].includes(r.id) ? 1 : 0;
    const g = createGame(w, { player: 0, playstyle: 'deep', aiDifficulty: diff, victory: 'sandbox' });
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.nations[0].armies = [{ id: 0, region: 6, target: 0, troops: 150, movedSteps: 1, against: 1, defending: false }];
    g.nations[1].armies = [{ id: 0, region: 1, target: null, troops: 180, defending: true }];
    planFront(g, 1);
    assert.equal(g.nations[1].leader.goal.kind, 'defend', diff);
    assert.equal(g.nations[1].armies[0].target, 0, diff);
  }
});

test('新府过冬不把已易主邻城的粮储算入本国胜利', () => {
  const g = createChallenge('challenge_prefecture');
  g.turn = 4;
  g.provinces[0].cityTier = 4;
  g.world.regions[1].owner = 1;
  g.provinces[0].food = g.provinces[1].food = 90;
  assert.equal(challengeObjectives(g)[1].current, 0);
  advanceChallenge(g);
  assert.equal(g.victory, '');
});
