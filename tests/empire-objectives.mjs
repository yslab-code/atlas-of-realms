import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceChallenge, challengeObjectives, createChallenge } from '../dist/challenges.js';

function empire(turn) {
  const game = createChallenge('challenge_empire', 842);
  const cities = game.world.regions.filter(r => r.owner === game.player).map(r => game.provinces[r.id]);
  assert.equal(cities.length, 11);
  game.turn = turn;
  game.nations[game.player].gold = 200;
  for (const city of cities) {
    city.food = 30;
    city.morale = 55;
  }
  return { game, cities };
}

test('帝国之困：十一城平均民心 54.91 的任务、败因与胜负一致', () => {
  const { game, cities } = empire(12);
  cities[0].morale = 54;
  const unmet = challengeObjectives(game).filter(o => o.current < o.target);
  assert.equal(unmet.length, 1);
  assert.match(unmet[0].text, /民心/);
  advanceChallenge(game);
  assert.equal(game.outcome, 'defeat');
  assert.match(game.victory, /民心[^（]*（54\.91\/55）/);
});

test('帝国之困：民心恰好 55，只在无饥且达到指定季度时获胜', () => {
  const { game, cities } = empire(7);
  advanceChallenge(game);
  assert.equal(game.victory, '');
  game.turn = 8;
  cities[0].food = 0;
  const unmet = challengeObjectives(game).filter(o => o.current < o.target);
  assert.equal(unmet.length, 1);
  assert.match(unmet[0].text, /饥|粮/);
  advanceChallenge(game);
  assert.equal(game.victory, '');
  cities[0].food = 1;
  assert.ok(challengeObjectives(game).every(o => o.current >= o.target));
  advanceChallenge(game);
  assert.equal(game.outcome, 'victory');
});
