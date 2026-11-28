import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn } from '../dist/rules.js';
import { save, savedGames } from '../dist/save.js';

test('存档轮换保留上季，写满或损坏时仍可读取完整进度', () => {
  const data = new Map();
  let failWrite = false;
  globalThis.localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      if (failWrite) throw new Error('QuotaExceededError');
      data.set(key, value);
    },
  };
  try {
    const g = createGame(generateWorld({ size: 480, nations: 32, seed: 119 }), { player: 0 });
    save(g);
    endTurn(g);
    save(g);
    assert.equal(savedGames().current.turn, 2);
    assert.equal(savedGames().previous.turn, 1);
    failWrite = true;
    endTurn(g);
    assert.throws(() => save(g), /QuotaExceededError/);
    assert.equal(savedGames().current.turn, 2);
    failWrite = false;
    const latest = data.get('atlas.realm.v1.current');
    data.set('atlas.realm.v1.' + latest, '{"truncated":');
    assert.equal(savedGames().current, null);
    assert.equal(savedGames().previous.turn, 1);
    save(g);
    assert.equal(savedGames().current.turn, 3);
    assert.equal(savedGames().previous.turn, 1);
  } finally {
    delete globalThis.localStorage;
  }
});
