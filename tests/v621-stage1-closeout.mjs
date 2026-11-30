import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn } from '../dist/rules.js';
import { isValidQuickOpening } from '../dist/challenges.js';
import { exportSaveJson, importSaveJson } from '../dist/save.js';

test('v6.2.1: 一键随机多组合开局平衡验证与 UI random-settings 接线', () => {
  const configs = [
    { size: 32, nations: 4, style: 'continent', landRatio: 0.55, seed: 77 },
    { size: 80, nations: 6, style: 'islands', landRatio: 0.45, seed: 311 },
    { size: 160, nations: 12, style: 'continent', landRatio: 0.7, seed: 809 },
  ];
  for (const cfg of configs) {
    const w = generateWorld({ kind: 'random', ...cfg });
    assert.equal(isValidQuickOpening(w, 0), true, `配置 ${JSON.stringify(cfg)} 应通过快速开局验收`);
  }
  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  const rsStart = uiSrc.indexOf("if (id === 'random-settings')");
  const rsBlock = uiSrc.slice(rsStart, rsStart + 650);
  assert.ok(rsBlock.includes('isValidQuickOpening'), 'random-settings 须接入快速开局平衡重掷');
  assert.ok(uiSrc.includes('hall-filter-victory') && uiSrc.includes('仅看凯旋'), '荣誉殿堂须支持仅看凯旋筛选');
});

test('v6.2.1: 导出 JSON 文本粘贴往返恢复完整保留季数、玩家与胜负结果', () => {
  const w = generateWorld({ size: 32, nations: 4, seed: 1024 });
  const g = createGame(w, { player: 1, playstyle: 'deep', victory: 'unity', disaster: 0 });
  endTurn(g);
  endTurn(g);
  g.victory = '两百季国力评比：本国第 2 名。';
  g.outcome = 'rank';

  const raw = exportSaveJson(g);
  const pasted = `  ${raw}\n`;
  const restored = importSaveJson(pasted.trim());
  assert.equal(restored.turn, g.turn);
  assert.equal(restored.player, 1);
  assert.equal(restored.world.seed, 1024);
  assert.equal(restored.outcome, 'rank');

  const uiSrc = fs.readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8');
  assert.ok(uiSrc.includes('<textarea id="import-json-text"'));
  assert.ok(uiSrc.includes("querySelector<HTMLTextAreaElement>('#import-json-text')"));
});

test('v6.2.1: style.css 横屏粗指针 40/44px 触区规则位于 410px 覆盖块之后', () => {
  const css = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
  const idx410 = css.indexOf('@media (max-height: 410px) and (orientation: landscape)');
  const idxCoarse410 = css.indexOf('@media (pointer: coarse) and (orientation: landscape) and (max-height: 410px)');
  const idxCoarse411 = css.indexOf('@media (pointer: coarse) and (orientation: landscape) and (min-height: 411px)');
  assert.ok(idx410 >= 0 && idxCoarse410 > idx410 && idxCoarse411 > idxCoarse410);
});
