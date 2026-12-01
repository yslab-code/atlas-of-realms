import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  createGame,
  endTurn,
  isGame,
  order,
  personality,
} from '../dist/rules.js';
import { ensureLeaders } from '../dist/leaders.js';
import { planDiplomacy, planFront } from '../dist/strategy.js';

test('v7.4: 君主三维流派原型与旧档回填（保持三类性格兼容）', () => {
  const w = generateWorld({ size: 24, nations: 6, seed: 7401, disasters: 0 });
  const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
  const archetypes = new Set();
  for (let i = 0; i < g.nations.length; i++) {
    const p = personality(g, i);
    assert.ok(['扩张', '商贸', '守成'].includes(p), 'personality() 必须维持传统三类契约');
    const arch = g.nations[i].leader?.archetype;
    assert.ok(['纵横', '机会', '改革'].includes(arch), `leader.archetype 应为三原型之一，实得 ${arch}`);
    archetypes.add(arch);
  }
  assert.ok(archetypes.size >= 2, '多国开局应自动分布多种流派原型');

  // Legacy backfill check
  delete g.nations[1].leader.archetype;
  ensureLeaders(g);
  assert.ok(['纵横', '机会', '改革'].includes(g.nations[1].leader.archetype));
});

test('v7.4: Ch.11.5 AI 战术响应夹具测试（断粮撤军 / 围城解围 / 偷袭空虚侧翼 / 外交合纵）', () => {
  // Fixture 1: Starving / low-morale AI army issues retreat away from capital
  {
    const w = generateWorld({ size: 16, nations: 2, seed: 7402, disasters: 0 });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
    const cap1 = w.countries[1].capital;
    const exposed = w.regions.find((r) => r.owner === 1 && r.id !== cap1 && r.neighbors.some((v) => w.regions[v].owner === 0));
    assert.ok(exposed, '应存在与敌接壤的非首都己方城池');
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.nations[1].grain = 12;
    g.provinces[exposed.id].food = 2;
    g.nations[1].armies = [{ id: 0, region: exposed.id, troops: 45, morale: 28, target: null, defending: true }];
    g.nations[1].nextArmy = 1;
    planFront(g, 1);
    const arm = g.nations[1].armies[0];
    assert.ok(arm.region !== exposed.id || arm.morale > 28, '低士气/断粮外驻 AI 应触发战术撤军休整');
  }

  // Fixture 2: AI dispatches idle adjacent army to relieve besieged friendly city
  {
    const w = generateWorld({ size: 16, nations: 2, seed: 7403, disasters: 0 });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0 });
    const besiegerPos = w.regions[9], besiegedCity = w.regions[0], reliefSource = w.regions[11];
    assert.deepEqual([besiegerPos.owner, besiegedCity.owner, reliefSource.owner], [0, 1, 1]);
    assert.ok(besiegerPos.neighbors.includes(besiegedCity.id) && reliefSource.neighbors.includes(besiegerPos.id));
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.nations[0].armies = [{ id: 0, region: besiegerPos.id, troops: 35, sieging: besiegedCity.id, target: null, defending: false }];
    g.nations[1].grain = 200;
    g.nations[1].armies = [{ id: 0, region: reliefSource.id, troops: 80, morale: 85, target: null, defending: true }];
    planFront(g, 1);
    assert.equal(g.nations[1].armies[0].target, besiegerPos.id, 'AI 应迎击围城军以解围');
  }

  // Fixture 3: Opportunist ('机会') AI favors undefended exposed flank over fortified defended town
  {
    const w = generateWorld({ size: 16, nations: 4, seed: 7421, disasters: 0 });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0, aiDifficulty: 'hard' });
    g.nations[1].leader.archetype = '机会';
    const r1 = w.regions[10];
    const [weak, guarded] = [6, 13];
    assert.deepEqual([r1.owner, w.regions[weak].owner, w.regions[guarded].owner], [1, 0, 0]);
    assert.ok(r1.neighbors.includes(weak) && r1.neighbors.includes(guarded));
    g.wars = [{ a: 0, b: 1, since: 1 }];
    g.provinces[weak].buildings.fort = 0;
    g.provinces[guarded].buildings.fort = 2;
    g.nations[0].armies = [{ id: 0, region: guarded, troops: 90, target: null, defending: true }];
    g.nations[1].grain = 220;
    g.nations[1].armies = [{ id: 0, region: r1.id, troops: 85, morale: 88, target: null, defending: true }];
    planFront(g, 1);
    assert.equal(g.nations[1].armies[0].target, weak, '「机会」型君主应优先打击无守军的侧翼');
  }

  // Fixture 4: Strategist ('纵横') AI forms diplomatic pact against common threat
  {
    const w = generateWorld({ size: 20, nations: 4, seed: 7405, disasters: 0 });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', disaster: 0, aiDifficulty: 'hard' });
    g.turn = 4;
    g.nations[1].leader.archetype = '纵横';
    g.nations[1].gold = 260;
    const neighbor = w.regions
      .filter((r) => r.owner === 1)
      .flatMap((r) => r.neighbors)
      .map((v) => w.regions[v].owner)
      .find((o) => o !== 1 && o !== 0);
    assert.notEqual(neighbor, undefined, '应有能够联合的第三国');
    g.nations[1].relations[neighbor] = g.nations[neighbor].relations[1] = 64;
    g.wars = [{ a: 1, b: 0, since: 1 }, { a: neighbor, b: 0, since: 1 }];
    planDiplomacy(g, 1);
    const allied = g.treaties.some((t) => (t.a === 1 || t.b === 1) && (t.kind === 'alliance' || t.kind === 'coalition'));
    assert.equal(allied, true, '「纵横」型 AI 在共同威胁下应积极结盟合纵');
  }
});

test('v7.4: 4 种子批量无头 AI 跑盘与 Ch.16.2 P95 <= 500ms 性能基准测试', () => {
  const seeds = [7411, 7412, 7413, 7414];
  let totalTreaties = 0;
  let totalWars = 0;
  for (const s of seeds) {
    const w = generateWorld({ size: 32, nations: 4, seed: s, disasters: 1 });
    const g = createGame(w, { player: 0, playstyle: 'deep', victory: 'sandbox', aiDifficulty: 'normal' });
    for (let t = 0; t < 25; t++) endTurn(g);
    assert.equal(isGame(g), true, `种子 ${s} 跑盘 25 季后仍须结构完整`);
    totalTreaties += g.treaties.length;
    totalWars += g.wars?.length ?? 0;
  }
  assert.ok(totalTreaties + totalWars > 0, '批量跑盘应产生真实的 AI 外交/战争动态');

  // Ch. 16.2 Performance benchmark: 160 regions / 12 nations, 25 turns -> P95 <= 500ms
  const bigWorld = generateWorld({ size: 160, nations: 12, seed: 1602, disasters: 1 });
  const bigGame = createGame(bigWorld, { player: 0, playstyle: 'deep', victory: 'score', aiDifficulty: 'hard' });
  const durations = [];
  for (let t = 0; t < 25; t++) {
    const t0 = performance.now();
    endTurn(bigGame);
    durations.push(performance.now() - t0);
  }
  durations.sort((a, b) => a - b);
  const p95 = durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.95))];
  assert.ok(p95 <= 500, `160区/12国单季结算 P95 应 <= 500ms，实测 ${p95.toFixed(1)}ms`);
});
