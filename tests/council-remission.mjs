import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { createGame, effectiveTax, endTurn, order } from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';
import { exportSaveJson, importSaveJson } from '../dist/save.js';

test('旱灾朝议只免本季赋税，读档、易主及次季沿用各自税制', () => {
  const g = createGame(generateWorld({ size: 32, nations: 4, seed: 6144 }), { player: 0, victory: 'sandbox' });
  g.turn = 6;
  const city = g.world.countries[0].capital;
  g.provinces[city].tax = 2;
  g.provinces[city].disaster = { kind: '旱灾', remaining: 1 };
  const decision = storyDecision(g);
  assert.match(decision.id, /^drought-/);
  const result = order(g, { type: 'storyChoice', event: decision.id, choice: 'remit' });
  assert.ok(result.ok, result.message);
  const loaded = importSaveJson(exportSaveJson(g));
  assert.equal(effectiveTax(loaded, city), 0);
  loaded.world.regions[city].owner = 1;
  assert.equal(effectiveTax(loaded, city), 2);
  endTurn(g);
  assert.equal(effectiveTax(g, city), 2);
  assert.equal(g.nations[0].edicts.find(e => e.id === 'edict-drought').remaining, 3);
});
