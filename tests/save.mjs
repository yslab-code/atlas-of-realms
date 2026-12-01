import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn, isGame } from '../dist/rules.js';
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
    assert.throws(() => save(g, null), /本地存储不可用/);
    const invalid = structuredClone(g);
    invalid.turn = 0;
    assert.throws(() => save(invalid, globalThis.localStorage, false), /校验/);
    assert.equal(savedGames().current.turn, 1);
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


test('2.0 存档可省略新字段，3.0 的损坏奏议和战事记录不能占用有效槽', () => {
  const g = createGame(generateWorld({scenario:'changping',seed:260}), {player:0, story:'changping'});
  const legacy = structuredClone(g);
  delete legacy.wars;
  delete legacy.story.chronicle;
  for(const n of legacy.nations) delete n.reputation;
  assert.ok(isGame(legacy));
  for (const damage of [
    x=>{x.story.chronicle.choices=null;},
    x=>{x.wars='invalid';},
    x=>{x.nations[0].reputation=-1;},
    x=>{x.forecast=[{region:9999,kind:'洪水'}];},
  ]) {
    const bad=structuredClone(g);
    damage(bad);
    assert.equal(isGame(bad),false);
  }
});
