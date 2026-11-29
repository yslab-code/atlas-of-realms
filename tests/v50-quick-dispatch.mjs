import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import {
  atWar,
  createGame,
  endTurn,
  fiscalOutlook,
  objectives,
  order,
  previewCombat,
  previewOrder,
} from '../dist/rules.js';
import { storyDecision } from '../dist/stories.js';

const snap = (g) => JSON.parse(JSON.stringify(g));
const issue = (g, a, actor = g.player) => {
  const r = order(g, a, actor);
  assert.ok(r.ok, r.message);
  return r;
};

test('v5.0: 城到城连续分兵、主将归属、撤令与原子改令', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  const cap = w.countries[0].capital;
  const ownNeighbors = w.regions[cap].neighbors.filter((id) => w.regions[id].owner === 0);
  // Ensure at least two reachable target regions from capital
  const targets = ownNeighbors.length >= 2 ? ownNeighbors.slice(0, 2) : w.regions[cap].neighbors.slice(0, 2);
  const t1 = targets[0],
    t2 = targets[1];
  const gen = g.nations[0].talents.find((t) => t.focus === 'military');
  issue(g, { type: 'appoint', talent: gen.id, role: 'general', target: 0 });
  assert.equal(g.nations[0].armies[0].troops, 90);

  // Split 45 to t1 (confirmHostile if foreign)
  if (w.regions[t1].owner !== 0) {
    assert.equal(previewOrder(g, { type: 'dispatch', army: 0, target: t1, amount: 45 }).ok, false, '未确认宣战不得自动宣战');
  }
  issue(g, { type: 'dispatch', army: 0, target: t1, amount: 45, confirmHostile: true });
  assert.equal(g.nations[0].armies[0].troops, 45, '母队应余 45 人');
  assert.equal(gen.role, 'general');
  assert.equal(gen.target, 0, '部分派遣主将应留守母队');
  assert.equal(g.nations[0].armies.length, 2);
  const child1 = g.nations[0].armies[1];
  assert.equal(child1.troops, 45);
  assert.equal(child1.parentArmy, 0);

  // Split another 20 to t2 from the same mother army
  issue(g, { type: 'dispatch', army: 0, target: t2, amount: 20, confirmHostile: true });
  assert.equal(g.nations[0].armies[0].troops, 25, '两队领令后本城应剩 25 可派兵力');
  assert.equal(g.nations[0].armies.length, 3);

  // Atomic modifyOrder failure keeps everything unchanged
  const beforeFail = snap(g);
  const badMod = order(g, { type: 'modifyOrder', army: child1.id, target: t1, amount: 9999, confirmHostile: true });
  assert.equal(badMod.ok, false);
  assert.deepEqual(g, beforeFail, '修改失败不得改变原军令、兵员或其余命令');

  // Valid modifyOrder changes child1 amount from 45 to 30 and releases 15 back to mother
  issue(g, { type: 'modifyOrder', army: child1.id, target: t1, amount: 30, confirmHostile: true });
  const motherAfterMod = g.nations[0].armies.find((a) => a.id === 0);
  assert.equal(motherAfterMod.troops, 40);
  const modChild = g.nations[0].armies.find((a) => a.target === t1);
  assert.equal(modChild.troops, 30);

  // Cancel both pending orders -> restores exact 90 troops to mother army 0
  issue(g, { type: 'cancelOrder', army: modChild.id });
  const child2 = g.nations[0].armies.find((a) => a.target === t2);
  issue(g, { type: 'cancelOrder', army: child2.id });
  assert.equal(g.nations[0].armies.length, 1);
  assert.equal(g.nations[0].armies[0].troops, 90);
  assert.equal(gen.target, 0);

  // Full dispatch carries the general along
  const cp = previewCombat(g, 0, 0, t1, 90);
  assert.ok(cp.generalNote.includes('随军'));
  issue(g, { type: 'dispatch', army: 0, target: t1, amount: 90, confirmHostile: true });
  assert.equal(g.nations[0].armies[0].target, t1);
  assert.equal(gen.target, 0);
});

test('v5.0: 多季行军在途不可撤回源城，只可停军原地；预览与合军不凭空加合击倍率', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 2048 });
  const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  const cap = w.countries[0].capital;
  // Find a region 2 hops away
  const hop1 = w.regions[cap].neighbors.find((id) => w.regions[id].owner === 0);
  const hop2 = hop1 !== undefined ? w.regions[hop1].neighbors.find((id) => id !== cap && w.regions[id].owner === 0) : undefined;
  if (hop1 !== undefined && hop2 !== undefined) {
    issue(g, { type: 'dispatch', army: 0, target: hop2, amount: 60, confirmHostile: true });
    const child = g.nations[0].armies[1];
    endTurn(g);
    const moved = g.nations[0].armies.find((a) => a.id === child.id);
    assert.equal(moved.region, hop1);
    assert.equal(moved.movedSteps, 1);
    assert.equal(order(g, { type: 'cancelOrder', army: moved.id }).ok, false, '已推进过的多季军令不可撤回源城');
    issue(g, { type: 'defend', army: moved.id });
    assert.equal(moved.region, hop1, '中止后续路段应保留在实际位置');
    assert.equal(moved.target, null);
  }
  // Two armies targeting same city show async warning instead of combining strength
  const foreign = w.regions.find((r) => r.owner !== 0 && r.neighbors.some((v) => w.regions[v].owner === 0));
  if (foreign) {
    const ownAdj = w.regions[foreign.neighbors.find((v) => w.regions[v].owner === 0)];
    g.nations[0].armies.push({ id: g.nations[0].nextArmy++, region: ownAdj.id, troops: 80, target: foreign.id, against: foreign.owner, defending: false });
    const preview = previewCombat(g, 0, 0, foreign.id, 30);
    assert.ok(preview.syncNote.includes('不叠加合击倍率'));
  }
});

test('v5.0: 快速征服 60% 连续两季胜负（玩家胜、AI胜、续玩不重弹）与深度 8 季兼容', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const quick = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  assert.equal(storyDecision(quick), null, '快速征服跳过日常朝议');
  assert.equal(objectives(quick)[0].target, 20, '32区 60% 向上取整为 20');
  assert.equal(objectives(quick)[1].target, 2, '快速征服连续两季达标即胜');

  // Give player 20 regions -> 1 turn not yet victory, drops below 20 resets, 2 consecutive wins
  for (let i = 0; i < 20; i++) quick.world.regions[i].owner = 0;
  for (let i = 20; i < 32; i++) quick.world.regions[i].owner = 1 + (i % 3);
  endTurn(quick);
  assert.equal(quick.victory, '', '达标一季尚未获胜');
  assert.equal(quick.conquestStreaks[0], 1);
  // Drop to 19 -> resets streak
  quick.world.regions[19].owner = 1;
  endTurn(quick);
  assert.equal(quick.conquestStreaks[0], 0);
  // Hold 20 for 2 consecutive seasons -> victory
  for (let i = 0; i < 20; i++) quick.world.regions[i].owner = 0;
  endTurn(quick);
  assert.equal(quick.victory, '');
  endTurn(quick);
  assert.match(quick.victory, /疆域胜利/);
  const savedVictory = quick.victory;
  endTurn(quick);
  assert.equal(quick.victory, savedVictory, '获胜后继续推进不重复覆写');

  // AI reaching 20 regions for 2 seasons also ends competition explicitly
  const aiWin = createGame(generateWorld({ size: 32, nations: 4, seed: 1024 }), { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  for (let i = 0; i < 22; i++) aiWin.world.regions[i].owner = 1;
  for (let i = 22; i < 32; i++) aiWin.world.regions[i].owner = i === 22 ? 0 : 2;
  endTurn(aiWin);
  assert.equal(aiWin.victory, '');
  endTurn(aiWin);
  assert.ok(aiWin.victory.includes(aiWin.world.countries[1].name));

  // Deep unity mode still uses 8-season streak
  const deep = createGame(generateWorld({ size: 32, nations: 4, seed: 1024 }), { player: 0, playstyle: 'deep', victory: 'unity', disaster: 0 });
  for (let i = 0; i < 22; i++) deep.world.regions[i].owner = 0;
  endTurn(deep);
  endTurn(deep);
  assert.equal(deep.victory, '', '深度模式统一胜利仍须连续 8 季');
});

test('v5.0: 第 8.1 节时序契约——多军同城不重复攻击旧城主、战败待发队失守取消进攻', () => {
  const w = generateWorld({ size: 16, nations: 3, seed: 99 });
  const g = createGame(w, { player: 0, playstyle: 'quick', victory: 'unity', disaster: 0 });
  const rTarget = w.regions.find((r) => r.owner === 1 && r.id !== w.countries[1].capital && r.neighbors.some((v) => w.regions[v].owner === 0));
  const rHome = w.regions[rTarget.neighbors.find((v) => w.regions[v].owner === 0)];
  g.nations[1].armies = []; // undefended target
  g.nations[1].gold = 0; // prevent instant AI recruitment during endTurn
  g.nations[0].armies = [
    { id: 0, region: rHome.id, troops: 80, target: rTarget.id, against: 1, defending: false },
    { id: 1, region: rHome.id, troops: 50, target: rTarget.id, against: 1, defending: false },
  ];
  g.wars = [{ a: 0, b: 1, since: 1 }];
  g.turn = 1; // odd: player 0 runs
  endTurn(g);
  assert.equal(g.world.regions[rTarget.id].owner, 0);
  // Both armies should now be in rTarget with combined 0 extra fake battles against nation 0
  const inTarget = g.nations[0].armies.filter((a) => a.region === rTarget.id);
  assert.equal(inTarget.length, 2, '首队夺城后次队应直接进驻，不重复攻城');
  assert.equal(inTarget[1].troops, 50, '次队未重复交战无战损');
  assert.equal(fiscalOutlook(g).gold !== undefined, true);
});
