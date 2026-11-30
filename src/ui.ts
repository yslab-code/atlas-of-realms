// Menu, scenario setup, city-to-city dispatch, diplomatic cards, mandates, save/load, and panels.
import { generateWorld, type World, type WorldOptions } from './world.js';
import {
  atWar,
  checkCityUpgrade,
  CITY_SEALS,
  cityTierName,
  classifyOutcome,
  coalitionTargets,
  computeEndingRating,
  createGame,
  difficultyNames,
  effectiveDifficulty,
  endTurn,
  ensureLeaders,
  expansionFrictionSummary,
  extractKeyTurningPoints,
  fiscalOutlook,
  hasPact,
  leaderIntentSummary,
  objectives,
  order,
  personality,
  populationOutlook,
  previewBuildingImpact,
  previewCombat,
  previewOrder,
  provinceFood,
  provinceOutlook,
  provinceStanceNames,
  recoverLegacyState,
  reputation,
  seasonName,
  supplyRoute,
  traitDescription,
  treatyNames,
  diplomaticStatus,
  type Action,
  type Building,
  type ChallengeId,
  type Difficulty,
  type Game,
  type InitialRelation,
  type Options,
  type Pact,
  type Playstyle,
  type ProvinceStance,
  type Resource,
  type SeasonEvent,
} from './rules.js';
import { analyzeDiplomacy } from './diplomacy.js';
import { CHALLENGES, createChallenge, inspectQuickOpening, isValidQuickOpening } from './challenges.js';
import { activeStoryLandmarks, storyDecision, tutorialDebrief } from './stories.js';
import { esc, button, opts, names, stat } from './ui-parts.js';
import { talentDossier, bindAppointment } from './portraits.js';
import { analyzeThreatLinks, describeSupply, findReliefSource } from './supply-view.js';
import { haptic, playCue, setWarMood, soundControls, soundSeason } from './audio.js';
import { AtlasMap, paint, type MapCue, type MapLayer } from './atlas-map.js';
import {
  deleteSaveSlot,
  exportSaveJson,
  importSaveJson,
  listSaveSlots,
  loadSaveSlot,
  save,
  savedGames,
  saveToSlot,
} from './save.js';
import {
  ACHIEVEMENTS,
  CODEX_SECTIONS,
  dismissGuide,
  evaluateAchievements,
  isGuideDismissed,
  readMeta,
  recordVictoryHall,
} from './meta.js';
import { renderGovernment, type GovernmentSection } from './government.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const hud = $('hud'),
  panel = $('panel'),
  dock = $('dock'),
  modal = $<HTMLDialogElement>('modal'),
  stage = $('stage');

const sources = `<h3>海陆与疆域</h3><p>海陆轮廓引用 Natural Earth 公有领域数据。历史疆域引用 Seshat Cliopatria（CC BY 4.0），经裁切、栅格化与战略区概化。航路和省界供游戏推演使用。</p><p class="hint">历史剧本的后续政局由本局规则推演，平行改编及自由模式使用虚构势力。</p><details><summary>资料地址与许可</summary><p>Natural Earth · naturalearthdata.com<br>Seshat Cliopatria · github.com/Seshat-Global-History-Databank/cliopatria<br>知识共享署名 4.0 · creativecommons.org/licenses/by/4.0/</p></details><div class="actions">${button('完整资料与许可', 'full-credits')}</div>`;

const stories = {
  jiuchuan: ['九川春秋', '断漕、开关、会盟，三章继承同一国家。'],
  changping: ['长平前夜', '公元前 260 年，赵国能否撑过上党的粮运危机？'],
  dingzu: ['鼎足山河', '公元 250 年，在汉中补给、蜀中人口与吴国盟约之间取舍。'],
  duhai: ['渡海之约', '在海峡、河渡或山口，重新接通两地的贸易与救援。'],
} as const;
type StoryId = keyof typeof stories | 'tutorial';
const storyTitle = (id: StoryId) => (id === 'tutorial' ? '石门粮道' : stories[id][0]);

const worlds = {
  random: '随机世界',
  east: '架空东方',
  asia: '亚洲',
  europe: '欧洲',
  china: '中国历史地理',
  global: '全球',
  parallel: '平行宇宙',
};
type Kind = keyof typeof worlds;

const seasons = {
  unity: '疆域/统一胜利',
  trade: '商贸胜利',
  score: '200 季综合国力',
  sandbox: '无期限沙盒',
};

const layerLabels: Record<MapLayer, string> = {
  political: '政治',
  terrain: '地形',
  diplomacy: '外交',
  supply: '补给',
  economy: '经济',
  stability: '稳定',
};

let scene: 'home' | 'preview' | 'game' = 'home',
  world: World,
  game: Game | null = null,
  selected = -1,
  tab = '',
  savedTab: GovernmentSection = '治理',
  mapLayer: MapLayer = 'political',
  targetingArmyId: number | null = null,
  draftArmyId: number | null = null,
  draftTarget: number | null = null,
  draftAmount = 0,
  transferPreset: { from?: number; to?: number } = {};

let lookupFilter = '全部',
  lookupPage = 0,
  lookupText = '';
const filters = ['全部', '缺粮', '受灾', '港口', '前线'];

let chosenStory: StoryId | undefined,
  adapted = false,
  playstyle: Playstyle = 'quick',
  aiDifficulty: Difficulty = 'normal',
  difficultyOverrides: Record<number, Difficulty> = {},
  initialRelations: Record<number, InitialRelation> = {},
  setupDiffOpen = false,
  setupDipOpen = false,
  player = 0,
  mode: Options['victory'] = 'unity',
  kind: Kind = 'random',
  style: 'continent' | 'islands' = 'continent',
  size = 32,
  nations = 4,
  ratio = 0.55,
  disaster = 1,
  seed = 0;

let enabled = false,
  wasEnabled = false,
  changes: Partial<Record<Resource, number>> = {},
  draft: Game | null = null,
  savedDispatchContext: { selected: number; draftTarget: number | null; draftAmount: number } | null = null;

const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0],
  map = new AtlasMap($<HTMLCanvasElement>('atlas'), pick);

let toastTimer = 0;
let replayTimer = 0;
let briefTimer = 0;
let undoStack: string[] = [];
let seasonBrief: SeasonEvent[] = [];
let replayTab: 'map' | 'chart' = 'map';
let hallFilter: 'all' | 'victory' = 'all';
type UiScale = 'compact' | 'normal' | 'large';
const uiScaleKey = 'atlas.ui.scale.v1';
let uiScale: UiScale = (() => {
  try {
    const v = localStorage.getItem(uiScaleKey);
    return v === 'compact' || v === 'large' ? v : 'normal';
  } catch {
    return 'normal';
  }
})();
function applyUiScale(scale: UiScale) {
  uiScale = scale;
  document.documentElement.dataset.uiScale = scale;
  try {
    localStorage.setItem(uiScaleKey, scale);
  } catch {}
}
applyUiScale(uiScale);

function pushUndo(g: Game) {
  undoStack.push(JSON.stringify(g));
  if (undoStack.length > 12) undoStack.shift();
}

function eventIcon(kind: SeasonEvent['kind'] | 'story') {
  const mapIcon: Record<string, { bg: string; glyph: string }> = {
    battle: { bg: '#8f3025', glyph: '战' },
    capture: { bg: '#b6691b', glyph: '克' },
    diplomacy: { bg: '#2d624d', glyph: '使' },
    governance: { bg: '#3e6270', glyph: '政' },
    move: { bg: '#4e5d52', glyph: '行' },
    story: { bg: '#7b4c28', glyph: '诏' },
  };
  const info = mapIcon[kind] ?? mapIcon.governance;
  return `<span class="ev-badge" style="background:${info.bg}">${info.glyph}</span>`;
}
export function toast(text: string) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('show'), 3200);
}

function persist() {
  if (!game) return false;
  try {
    save(game);
    return true;
  } catch (e) {
    toast('存档写入失败，请检查设备可用空间。' + (e instanceof Error ? e.message : ''));
    return false;
  }
}

function dialog(title: string, body: string, tag = '万国舆图') {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = 0;
  }
  modal.innerHTML = `<div class="dialoghead">${title === '暂停推演' ? brandMark : ''}<div><small>${esc(tag)}</small><h2>${esc(title)}</h2></div>${button('×', 'close-dialog', 'close')}</div><div class="scroll">${body}</div>`;
  if (!modal.open) {
    if (modal.showModal) modal.showModal();
    else modal.setAttribute('open', '');
  }
}

function closeDialog() {
  if (replayTimer) {
    clearInterval(replayTimer);
    replayTimer = 0;
  }
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
  if (savedDispatchContext && scene === 'game' && game) {
    selected = savedDispatchContext.selected;
    draftTarget = savedDispatchContext.draftTarget;
    draftAmount = savedDispatchContext.draftAmount;
    savedDispatchContext = null;
    map.highlight(selected);
    syncDraftOverlay();
    renderDock();
  }
}

function openReplay(initialIdx?: number) {
  if (!game) return;
  const g = game;
  const snaps = g.historySnapshots?.length
    ? g.historySnapshots
    : [{ year: 1 + Math.floor((g.turn - 1) / 4), turn: g.turn, owners: g.world.regions.map((r) => r.owner), headline: '当前疆域态势' }];
  const turningPoints = extractKeyTurningPoints(g, 5);
  const nearestSnapIdx = (turn: number) => {
    let bestIdx = 0,
      bestDist = Infinity;
    snaps.forEach((s, i) => {
      const dist = Math.abs(s.turn - turn);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    return bestIdx;
  };
  const tpAnchors = turningPoints.map((tp, i) => ({ tp, num: i + 1, snapIdx: nearestSnapIdx(tp.turn) }));
  let idx = initialIdx !== undefined ? Math.max(0, Math.min(snaps.length - 1, initialIdx)) : snaps.length - 1;
  const milestoneListHtml = tpAnchors.length
    ? `<div class="card"><b>关键转折本纪</b>${tpAnchors
        .map(
          ({ tp, num, snapIdx }) =>
            `<p class="hint"><button type="button" class="replay-tp-link" data-replay-jump-map="${snapIdx}"><b>${num}. 第${tp.year}年${tp.season} · ${esc(tp.title)}</b></button>：${esc(tp.text)}</p>`,
        )
        .join('')}</div>`
    : '';
  const anchorPinsHtml =
    tpAnchors.length && snaps.length > 1
      ? `<div class="replay-anchors" aria-label="关键转折时间锚点">${tpAnchors
          .map(({ tp, num, snapIdx }) => {
            const pct = (snapIdx / (snaps.length - 1)) * 100;
            return `<button type="button" class="replay-pin" style="left:${pct.toFixed(1)}%" data-replay-jump="${snapIdx}" title="第${tp.year}年${tp.season} · ${esc(tp.title)}">${num}</button>`;
          })
          .join('')}</div>`
      : '';
  dialog(
    '疆域与国力本纪',
    `<div class="tabs">${button('疆域变迁', 'replay-tab-map', replayTab === 'map' ? 'on' : '')}${button('国力曲线', 'replay-tab-chart', replayTab === 'chart' ? 'on' : '')}</div>` +
      (replayTab === 'chart'
        ? `<div class="replay-wrap"><canvas id="replay-canvas" class="replay-canvas chart-canvas" width="440" height="250"></canvas><p class="hint">绿：我方省数 ｜ 朱红：最强他国省数 ｜ 琥珀：我军兵力 ｜ 靛青：国粮+国库（点数字或条目跳回该年地图）</p>${milestoneListHtml}</div>`
        : `<div class="replay-wrap"><canvas id="replay-canvas" class="replay-canvas" width="440" height="250"></canvas><p id="replay-caption" class="hint"></p><p id="replay-year-log" class="hint"></p><div class="actions"><button type="button" id="replay-prev">上一帧</button><button type="button" id="replay-play" class="primary">自动播放</button><button type="button" id="replay-next">下一帧</button></div>${anchorPinsHtml}<input type="range" id="replay-slider" min="0" max="${Math.max(0, snaps.length - 1)}" value="${idx}" aria-label="回放时间轴"></div>`),
    '舆图本纪',
  );
  const canvas = $<HTMLCanvasElement>('replay-canvas');
  if (replayTab === 'chart') {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#f6f0de';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const padL = 36,
      padR = 16,
      padT = 18,
      padB = 26;
    const cw = canvas.width - padL - padR,
      ch = canvas.height - padT - padB;
    ctx.strokeStyle = '#d3cbb3';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (ch * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + cw, y);
      ctx.stroke();
    }
    const pts = snaps.map((s) => {
      const owned = s.stats?.land ?? s.owners.filter((o) => o === g.player).length;
      let maxOther = s.stats?.topLand ?? 0;
      if (!s.stats) {
        const counts = new Map<number, number>();
        for (const o of s.owners) counts.set(o, (counts.get(o) ?? 0) + 1);
        for (const c of counts.values()) if (c > maxOther) maxOther = c;
      }
      return {
        year: s.year,
        turn: s.turn,
        land: owned,
        topLand: maxOther,
        troops: s.stats?.troops ?? 0,
        treasury: (s.stats?.gold ?? 0) + (s.stats?.grain ?? 0),
      };
    });
    const maxLand = Math.max(g.world.regions.length, ...pts.map((p) => p.topLand), 1);
    const maxTroops = Math.max(100, ...pts.map((p) => p.troops));
    const maxTreas = Math.max(100, ...pts.map((p) => p.treasury));
    const drawSeries = (color: string, valOf: (p: (typeof pts)[number]) => number, maxV: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const x = padL + (pts.length <= 1 ? cw / 2 : (i / (pts.length - 1)) * cw);
        const y = padT + ch - Math.max(0, Math.min(1, valOf(p) / maxV)) * ch;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };
    drawSeries('#b04637', (p) => p.topLand, maxLand);
    drawSeries('#2e6b4f', (p) => p.land, maxLand);
    if (pts.some((p) => p.troops > 0)) drawSeries('#c2852b', (p) => p.troops, maxTroops);
    if (pts.some((p) => p.treasury > 0)) drawSeries('#3b6a7a', (p) => p.treasury, maxTreas);
    const hitDots: { x: number; y: number; snapIdx: number }[] = [];
    if (tpAnchors.length && pts.length >= 1) {
      const minTurn = pts[0].turn;
      const maxTurn = Math.max(minTurn + 1, pts[pts.length - 1].turn);
      tpAnchors.forEach(({ tp, num, snapIdx }, idxTp) => {
        const ratio = pts.length <= 1 ? 0.5 : Math.max(0, Math.min(1, (tp.turn - minTurn) / (maxTurn - minTurn)));
        const tx = padL + ratio * cw;
        const cyDot = padT + 8 + (idxTp % 2) * 12;
        hitDots.push({ x: tx, y: cyDot, snapIdx });
        ctx.save();
        ctx.strokeStyle = 'rgba(158, 107, 43, 0.58)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(tx, padT);
        ctx.lineTo(tx, padT + ch);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#9e6b2b';
        ctx.beginPath();
        ctx.arc(tx, cyDot, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9eb';
        ctx.font = '700 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(num), tx, cyDot + 3);
        ctx.restore();
      });
    }
    ctx.fillStyle = '#3d4f47';
    ctx.font = '11px sans-serif';
    ctx.fillText(`第${pts[0].year}年`, padL, canvas.height - 8);
    ctx.fillText(`第${pts[pts.length - 1].year}年`, canvas.width - 54, canvas.height - 8);
    ctx.fillText(`领土(${pts[pts.length - 1].land}/${g.world.regions.length})`, padL + 4, padT + 11);
    canvas.onclick = (ev) => {
      const rect = canvas.getBoundingClientRect();
      const cx = ((ev.clientX - rect.left) * canvas.width) / Math.max(1, rect.width);
      const cy = ((ev.clientY - rect.top) * canvas.height) / Math.max(1, rect.height);
      const hit = hitDots.find((d) => Math.hypot(cx - d.x, cy - d.y) <= 13);
      if (hit) {
        replayTab = 'map';
        openReplay(hit.snapIdx);
      }
    };
    modal.querySelectorAll<HTMLElement>('[data-replay-jump-map]').forEach((el) => {
      el.onclick = () => {
        replayTab = 'map';
        openReplay(Number(el.dataset.replayJumpMap));
      };
    });
    return;
  }
  const slider = $<HTMLInputElement>('replay-slider');
  const caption = $('replay-caption');
  const yearLogEl = $('replay-year-log');
  const playBtn = $<HTMLButtonElement>('replay-play');
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const r of g.world.regions) for (const [x, y] of r.polygon) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const spanX = Math.max(1e-6, maxX - minX), spanY = Math.max(1e-6, maxY - minY);
  const drawFrame = (i: number) => {
    idx = Math.max(0, Math.min(snaps.length - 1, i));
    slider.value = String(idx);
    const s = snaps[idx];
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#97b2a8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const pad = 12, uw = canvas.width - pad * 2, uh = canvas.height - pad * 2;
    const scale = Math.min(uw / spanX, uh / spanY);
    const ox = (canvas.width - spanX * scale) / 2 - minX * scale;
    const oy = (canvas.height - spanY * scale) / 2 - minY * scale;
    for (const r of g.world.regions) {
      if (!r.polygon.length) continue;
      ctx.beginPath();
      r.polygon.forEach(([px, py], k) => {
        const cx = ox + px * scale, cy = oy + py * scale;
        if (k === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.closePath();
      const owner = s.owners[r.id] ?? r.owner;
      ctx.fillStyle = owner === g.player ? '#3f6d52' : paint(owner);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34,53,47,0.45)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    const playerCount = s.owners.filter((o) => o === g.player).length;
    caption.textContent = `第 ${s.year} 年（第 ${s.turn} 季）｜我方领地 ${playerCount}/${g.world.regions.length} 省｜${s.headline}`;
    const yrEvents = (g.chronicleLog ?? []).filter((e) => e.year === s.year).slice(-2);
    yearLogEl.textContent = yrEvents.length
      ? '当年本纪：' + yrEvents.map((e) => `${e.season}·${e.title}`).join('；')
      : '当年政局平稳。';
  };
  slider.oninput = () => drawFrame(Number(slider.value));
  modal.querySelectorAll<HTMLElement>('[data-replay-jump]').forEach((el) => {
    el.onclick = () => drawFrame(Number(el.dataset.replayJump));
  });
  $<HTMLButtonElement>('replay-prev').onclick = () => drawFrame(idx - 1);
  $<HTMLButtonElement>('replay-next').onclick = () => drawFrame(idx + 1);
  playBtn.onclick = () => {
    if (replayTimer) {
      clearInterval(replayTimer);
      replayTimer = 0;
      playBtn.textContent = '自动播放';
      return;
    }
    if (idx >= snaps.length - 1) idx = -1;
    playBtn.textContent = '暂停播放';
    replayTimer = window.setInterval(() => {
      if (idx + 1 >= snaps.length) {
        clearInterval(replayTimer);
        replayTimer = 0;
        playBtn.textContent = '自动播放';
        return;
      }
      drawFrame(idx + 1);
    }, 650);
  };
  drawFrame(idx);
}

function openSaveManager() {
  const slots = listSaveSlots();
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const slotCards = Array.from({ length: 6 }, (_, i) => {
    const sid = `slot${i + 1}`;
    const m = slotMap.get(sid);
    return `<div class="card"><b>存档位 ${i + 1}${m ? ` · ${esc(m.label)}` : ' · 空'}</b><p class="hint">${m ? `${esc(m.modeLabel)} · 领地 ${m.regionsCount}/${m.totalRegions} 省${m.modified ? ' · 曾启用修改器' : ''}` : '可保存独立战局，与自动存档互不覆盖'}</p><div class="actions">${game ? button(m ? '覆盖写入' : '写入此槽', 'slot-save-' + sid, 'primary') : ''}${m ? button('读取', 'slot-load-' + sid) + button('删除', 'slot-del-' + sid) : ''}</div></div>`;
  }).join('');
  const xferHtml = `<div class="card"><h3>存档备份导入 / 导出</h3><p class="hint">可导出本局 JSON 备份文件，换设备或重装后从文件恢复进度。</p><div class="actions">${game ? button('导出当前战局 JSON', 'export-save', 'primary') : ''}${button('从文件导入存档', 'import-save-file')}</div><details><summary>或粘贴 JSON 文本恢复</summary><textarea id="import-json-text" rows="3" placeholder="粘贴导出的存档 JSON..."></textarea><div class="actions">${button('校验并读取', 'import-save-text')}</div></details><input type="file" id="import-save-input" accept="application/json,.json" hidden></div>`;
  dialog('多槽存档管理', `${xferHtml}${slotCards}`, '档案室');
}

function openCodex(section: 'codex' | 'ach' | 'hall' = 'codex') {
  const meta = readMeta();
  const unlockedCount = ACHIEVEMENTS.filter((a) => meta.achievements[a.id]).length;
  const tabsHtml = `<div class="tabs">${button('治国典章', 'codex-tab-codex', section === 'codex' ? 'on' : '')}${button(`成就 (${unlockedCount}/${ACHIEVEMENTS.length})`, 'codex-tab-ach', section === 'ach' ? 'on' : '')}${button(`荣誉殿堂 (${meta.hall.length})`, 'codex-tab-hall', section === 'hall' ? 'on' : '')}</div>`;
  let body = '';
  if (section === 'codex') {
    body = CODEX_SECTIONS.map(
      (sec) =>
        `<div class="card"><h3>${esc(sec.title)}</h3><dl class="map-key">${sec.items
          .map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`)
          .join('')}</dl></div>`,
    ).join('');
  } else if (section === 'ach') {
    body = ACHIEVEMENTS.map((a) => {
      const done = Boolean(meta.achievements[a.id]);
      return `<div class="card ${done ? 'edict-card' : ''}"><b>${done ? '✓ ' : ''}[${esc(a.badge)}] ${esc(a.title)}</b><p class="hint">${esc(a.desc)}${done ? ' · 已达成' : ' · 未解锁'}</p></div>`;
    }).join('');
  } else {
    const visibleHall =
      hallFilter === 'victory'
        ? meta.hall.filter((h) => !h.outcome || h.outcome === 'victory')
        : meta.hall;
    const filterBar = `<div class="actions">${button(`全部战绩 (${meta.hall.length})`, 'hall-filter-all', hallFilter === 'all' ? 'on' : '')}${button('仅看凯旋', 'hall-filter-victory', hallFilter === 'victory' ? 'on' : '')}</div>`;
    body = visibleHall.length
      ? filterBar +
        visibleHall
          .map((h) => {
            const outLabel = h.outcome === 'defeat' ? '未竟' : h.outcome === 'rank' ? '评比' : '凯旋';
            return `<div class="card ${h.outcome === 'defeat' ? '' : 'edict-card'}"><b>${esc(h.nation)} · ${esc(h.mode)} · ${outLabel}</b><p>${esc(h.ending)}</p><p class="hint">${esc(h.seasonLabel)}（${h.turn} 季） · 领地 ${h.owned}/${h.regions} 省 · ${esc(difficultyNames[h.difficulty as Difficulty] ?? h.difficulty)}</p></div>`;
          })
          .join('')
      : filterBar + '<div class="card"><p class="hint">尚无符合筛选的战绩记录。完成一局统一、商贸、挑战或故事结局后将自动载入本殿。</p></div>';
  }
  dialog('典章与战绩殿堂', `${tabsHtml}${body}`, '万国舆图');
}

function openSwitchCountry() {
  if (!game) return;
  const g = game;
  const freshWorld = generateWorld(g.world.options);
  const list = freshWorld.countries.map((c) => [
    c.id,
    `${c.name}${c.id === g.player ? '（原执政）' : ''} · 原始开局 ${freshWorld.regions.filter((r) => r.owner === c.id).length} 省`,
  ] as const);
  dialog(
    '按原始开局换国重开',
    `<div class="card"><label>选择新执政国家（还原种子 #${g.world.seed} 第 1 季初始疆界）<select id="switch-country-id">${opts(list, g.player)}</select></label><p class="hint">以同一世界舆图（${esc(worlds[g.world.kind])} · ${freshWorld.regions.length} 区）的原始开局重新推演。</p><div class="actions">${button('按原始开局重开', 'confirm-switch-country', 'primary')}${button('从当前局势另开沙盒', 'switch-country-current')}${button('取消', 'close-dialog')}</div></div>`,
    '舆图推演',
  );
}

function openSwitchCountryCurrent() {
  if (!game) return;
  const g = game;
  const list = g.world.countries
    .filter((c) => g.world.regions.some((r) => r.owner === c.id))
    .map((c) => [
      c.id,
      `${c.name}${c.id === g.player ? '（当前）' : ''} · 当前实控 ${g.world.regions.filter((r) => r.owner === c.id).length} 省`,
    ] as const);
  dialog(
    '从当前局势另开沙盒',
    `<div class="card"><label>选择接管国家（沿用当前第 ${g.turn} 季疆界，转为无期限沙盒）<select id="switch-country-current-id">${opts(list, g.player)}</select></label><p class="hint">保留当前各省归属，以无期限「深度治国 · 沙盒」重新起算兵粮与外交。</p><div class="actions">${button('以此疆界开启沙盒', 'confirm-switch-country-current', 'primary')}${button('返回按原始开局换国', 'switch-country')}${button('取消', 'close-dialog')}</div></div>`,
    '沙盒推演',
  );
}

function shell(title: string, content: string, tag = '政务院') {
  panel.classList.toggle('report', tab === '国报');
  panel.hidden = false;
  panel.innerHTML = `<div class="panelhead"><div><small>${esc(tag)}</small><h2>${esc(title)}</h2></div>${button('×', 'close-panel', 'close')}</div><div class="scroll">${content}</div>`;
}

const brandMark =
  '<svg class="brand-mark" aria-hidden="true" focusable="false" viewBox="0 0 72 72"><use href="#atlas-sigil" width="72" height="72"/></svg>';
const menuIcons: Record<string, string> = {
  continue: 'M8 5v14l11-7z',
  tutorial: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20 M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z',
  'home-story': 'M3 5l5-1 4 2 4-2 5 1v13l-5-1-4 2-4-2-5 1z M12 6v13',
  'home-random':
    'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19z M2.5 12h19 M12 2.5c-5.6 4.9-5.6 14.1 0 19 5.6-4.9 5.6-14.1 0-19z',
  'home-preset': 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
};

function home() {
  scene = 'home';
  stage.className = '';
  tab = '';
  game = null;
  draft = null;
  savedDispatchContext = null;
  panel.hidden = dock.hidden = true;
  if (modal.close) modal.close();
  else modal.removeAttribute('open');
  hud.className = 'home';
  let last: Game | null = null;
  try {
    const s = savedGames();
    last = s.current ?? s.previous;
  } catch {}
  const entries: [string, string, string, string][] = last
    ? [
        [
          '继',
          '继续 · ' + last.world.countries[last.player].name + ' · ' + seasonName(last),
          (last.modified ? '曾启用修改器 · ' : '') + '接续上次书案推演进度',
          'continue',
        ],
        ['舆', '快速征服 · 生成随机世界', '小图分兵争地，交友抢关两季定胜', 'home-random'],
        ['图', '深度治国 · 选择预设地图', '郡县王朝任官朱批，跨年治水赈民', 'home-preset'],
        ['故', '故事模式', '扮演剧本人物，面对既定地缘抉择', 'home-story'],
      ]
    : [
        ['教', '入门推演 · 石门粮道', '5分钟上手：借道通商或派军夺关救济京畿', 'tutorial'],
        ['舆', '快速征服 · 生成随机世界', '小图分兵争地，交友抢关两季定胜', 'home-random'],
        ['图', '深度治国 · 选择预设地图', '郡县王朝任官朱批，跨年治水赈民', 'home-preset'],
        ['故', '故事模式', '扮演剧本人物，面对既定地缘抉择', 'home-story'],
      ];
  hud.innerHTML = `<div class="landing"><div class="brand-lockup">${brandMark}<div><h1>万国舆图</h1><p class="strap">单人大战略 · 四季国政</p></div></div><div class="entries">${entries.map(([, name, desc, id], i) => `<button class="entry ${!i ? 'primary' : ''}" data-do="${id}" data-testid="${id}"><span class="entry-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${menuIcons[id]}"/></svg></span><span><b>${name}</b><small>${desc}</small></span><i>›</i></button>`).join('')}</div><div class="homefoot">${button('十二季挑战', 'tutorial-menu')}${button('存档管理', 'save-manager')}${button('典章与战绩', 'codex-hall')}${button('图源', 'credits')}${button('声音', 'audio-settings')}</div></div>`;
}

function storiesMenu() {
  dialog(
    '选择故事',
    Object.entries(stories)
      .map(
        ([k, s]) =>
          `<button class="entry" style="width:100%;margin:.4rem 0" data-do="story-${k}"><em><span>卷</span></em><span><b>${s[0]}</b><small>${s[1]}</small></span><i>›</i></button>`,
      )
      .join(''),
    '故事模式',
  );
}

function tutorialMenu() {
  dialog(
    '入门推演与十二季挑战',
    `<button class="entry primary" style="width:100%;margin:.35rem 0" data-do="tutorial"><em><span>教</span></em><span><b>石门粮道（基础教学）</b><small>八区两国，练习签约通商与派兵夺关</small></span><i>›</i></button>` +
      '<h3>战役挑战（十二季题）</h3>' +
      CHALLENGES.map(
        (c) =>
          `<button class="entry" style="width:100%;margin:.35rem 0" data-do="challenge-${c.id}"><em><span>战</span></em><span><b>${esc(c.title)}</b><small>${esc(c.subtitle)} · ${esc(c.goalSummary)}</small></span><i>›</i></button>`,
      ).join(''),
    '入门推演',
  );
}

function openSetup(id: StoryId | undefined, preset = false) {
  chosenStory = id;
  adapted = false;
  player = 0;
  difficultyOverrides = {};
  seed = id
    ? id === 'tutorial'
      ? 8
      : id === 'jiuchuan'
        ? 913
        : id === 'changping'
          ? 260
          : id === 'dingzu'
            ? 250
            : 718
    : preset
      ? 1024
      : 1024;
  playstyle = id ? 'story' : preset ? 'deep' : 'quick';
  kind = preset ? 'east' : 'random';
  style = 'continent';
  size = preset ? 160 : 32;
  nations = preset ? 12 : 4;
  ratio = 0.55;
  disaster = 1;
  aiDifficulty = 'normal';
  difficultyOverrides = {};
  initialRelations = {};
  setupDiffOpen = false;
  setupDipOpen = false;
  mode = id ? 'sandbox' : preset ? 'score' : 'unity';
  enabled = false;
  wasEnabled = false;
  changes = {};
  closeDialog();
  generate();
}

function generate() {
  const scenario: WorldOptions['scenario'] =
    chosenStory && !adapted
      ? (
          {
            jiuchuan: 'jiuchuan',
            changping: 'changping',
            dingzu: 'sanguo',
            duhai: 'crossing',
            tutorial: 'tutorial',
          } as const
        )[chosenStory]
      : undefined;
  const historicalKind: Kind =
    chosenStory === 'changping' || chosenStory === 'dingzu'
      ? 'china'
      : chosenStory === 'jiuchuan'
        ? 'east'
        : 'parallel';
  world = generateWorld({
    kind: scenario ? historicalKind : kind,
    style,
    size,
    nations,
    landRatio: ratio,
    disasters: disaster,
    seed,
    scenario,
  });
  player = Math.min(player, world.countries.length - 1);
  scene = 'preview';
  stage.className = 'preview';
  hud.className = '';
  dock.hidden = true;
  map.setWorld(world, 0.35);
  map.setLayer(mapLayer);
  map.highlight(world.countries[player].capital);
  drawSetup();
}

function drawSetup() {
  const locked = !!chosenStory && !adapted;
  panel.classList.remove('report');
  hud.innerHTML = `<div class="top">${button('‹ 书案', 'home')}<strong>${chosenStory ? storyTitle(chosenStory) : playstyle === 'quick' ? '快速征服 · ' + worlds[kind] : '深度治国 · ' + worlds[kind]}</strong><span class="time">${world.regions.length} 区 · ${world.countries.length} 国</span>${button('资源修改器', 'setup-editor')}${button('开始推演', 'start-game', 'next')}</div><div class="mapbar">${button(mapLayer === 'terrain' ? '地形图' : '势力图', 'layer')}${button('−', 'zoom-out')}${button('＋', 'zoom-in')}</div>`;
  const setting =
    chosenStory && chosenStory !== 'tutorial'
      ? `<label>故事世界<select id="adapt">${opts(
          [
            ['false', '原版世界'],
            ['true', '平行改编 · 架空故事'],
          ],
          String(adapted),
        )}</select></label>`
      : '';
  const playCfg = chosenStory
    ? ''
    : `<div class="grid"><label>玩法模式<select id="playstyle">${opts(
        [
          ['quick', '快速征服（15-25分钟 · 两季控六成）'],
          ['deep', '深度治国（郡县任官 · 朱批跨年）'],
        ],
        playstyle,
      )}</select></label><label>全体对手强度<select id="ai-difficulty">${opts(
        Object.entries(difficultyNames),
        aiDifficulty,
      )}</select></label></div>`;
  const settings = locked
    ? ''
    : `<div class="grid"><label>底图<select id="kind">${opts(Object.entries(worlds), kind)}</select></label><label data-random-only ${kind === 'random' ? '' : 'hidden'}>地形样式<select id="style">${opts(
        [
          ['continent', '大陆'],
          ['islands', '群岛'],
        ],
        style,
      )}</select></label><label>战略区<select id="size">${opts(
        [
          [32, '32 区（快速小图）'],
          [80, '80 区'],
          [160, '160 区'],
          [320, '320 区'],
          [480, '480 区'],
        ],
        size,
      )}</select></label><label>国家数<input id="nations" type="number" min="2" max="32" value="${nations}"></label><label data-random-only ${kind === 'random' ? '' : 'hidden'}>陆地比例<select id="ratio">${opts(
        [
          [0.3, '30%'],
          [0.45, '45%'],
          [0.55, '55%'],
          [0.7, '70%'],
          [0.85, '85%'],
        ],
        ratio,
      )}</select></label><label>灾害频率<select id="disaster">${opts(
        [
          [0, '关闭'],
          [1, '正常'],
          [2, '频繁'],
        ],
        disaster,
      )}</select></label></div><label>世界种子<input type="number" min="0" max="4294967295" id="seed" value="${world.seed}"></label><div class="actions">${button('应用设置', 'apply-map')}${button('随机种子', 'reroll')}${button('一键随机', 'random-settings')}${button('复制种子', 'copy-seed')}</div>`;
  const openingNote = !chosenStory ? inspectQuickOpening(world, player).summary : '';
  const validIds = new Set(world.countries.map((c) => c.id));
  for (const k of Object.keys(difficultyOverrides)) if (!validIds.has(+k) || +k === player) delete difficultyOverrides[+k];
  for (const k of Object.keys(initialRelations)) if (!validIds.has(+k) || +k === player) delete initialRelations[+k];
  const otherCountries = world.countries.filter((c) => c.id !== player);
  const overrideEntries = Object.entries(difficultyOverrides)
    .map(([k, v]) => [+k, v] as const)
    .filter(([nid]) => nid !== player && world.countries[nid]);
  const overrideChips = overrideEntries
    .map(
      ([nid, lvl]) =>
        `<span class="setup-chip">${esc(world.countries[nid].name)} · ${esc(difficultyNames[lvl])}<button type="button" data-do="rm-override-${nid}" aria-label="移除${esc(world.countries[nid].name)}难度设置">×</button></span>`,
    )
    .join('');
  const rivalControl =
    !chosenStory && otherCountries.length > 0
      ? `<details class="card" data-setup-box="diff"${setupDiffOpen ? ' open' : ''}><summary>国别 AI 难度设置（已单独设置 ${overrideEntries.length} 国）</summary>${overrideChips ? `<div class="actions">${overrideChips}</div>` : ''}<div class="grid"><label>目标国家<select id="override-nation">${opts(
          otherCountries.map((c) => [c.id, c.name + (difficultyOverrides[c.id] ? '（' + difficultyNames[difficultyOverrides[c.id]] + '）' : '')]),
        )}</select></label><label>该国强度<select id="override-level">${opts(Object.entries(difficultyNames), aiDifficulty)}</select></label></div><div class="actions">${button('添加/更新该国难度', 'set-override')}${overrideEntries.length ? button('一键清除全部', 'clear-overrides') : ''}</div></details>`
      : '';
  const relNames: Record<InitialRelation, string> = {
    alliance: '开局同盟（关系 76）',
    trade: '开局通商（关系 58）',
    marriage: '开局和亲（关系 66，限1国）',
    rival: '宿敌交战（关系 10）',
  };
  const relEntries = Object.entries(initialRelations)
    .map(([k, v]) => [+k, v] as const)
    .filter(([nid]) => nid !== player && world.countries[nid]);
  const relChips = relEntries
    .map(
      ([nid, rel]) =>
        `<span class="setup-chip">${esc(world.countries[nid].name)} · ${esc(relNames[rel].split('（')[0])}<button type="button" data-do="rm-rel-${nid}" aria-label="移除${esc(world.countries[nid].name)}关系预设">×</button></span>`,
    )
    .join('');
  const dipControl =
    !locked && otherCountries.length > 0
      ? `<details class="card" data-setup-box="dip"${setupDipOpen ? ' open' : ''}><summary>开局外交关系预设（可选，已设 ${relEntries.length} 国）</summary>${relChips ? `<div class="actions">${relChips}</div>` : ''}<div class="grid"><label>外国势力<select id="preset-rel-nation">${opts(
          otherCountries.map((c) => [c.id, c.name + (initialRelations[c.id] ? '（' + relNames[initialRelations[c.id]].split('（')[0] + '）' : '')]),
        )}</select></label><label>开局关系<select id="preset-rel-kind">${opts(Object.entries(relNames))}</select></label></div><div class="actions">${button('添加/更新关系预设', 'set-preset-rel')}${relEntries.length ? button('清除关系预设', 'clear-preset-rels') : ''}</div><p class="hint">可同时预设多个同盟、通商、和亲或宿敌交战国，不局限于单国宿敌。</p></details>`
      : '';

  panel.hidden = false;
  panel.innerHTML = `<div class="panelhead"><div><small>${chosenStory ? '故事模式' : playstyle === 'quick' ? '快速征服' : '深度治国'}</small><h2>开局舆图</h2></div></div><div class="scroll">${playCfg}${setting}${settings}<label>执政国家<select id="country">${opts(
    (locked ? world.countries.slice(0, 1) : world.countries).map((c) => [c.id, c.name]),
    player,
  )}</select></label>${!chosenStory ? `<label>胜利条件<select id="win">${opts(Object.entries(seasons), mode)}</select></label>` : ''}${openingNote ? `<p class="card hint">${esc(openingNote)}</p>` : ''}${rivalControl}${dipControl}<p class="hint">${locked ? '原版剧本已指定开局势力。' : '可点选地图上的省区选择所属国家。'}${enabled ? ' 已启用资源修改器。' : ''}</p></div>`;
}

function readSetup() {
  if ($('playstyle')) playstyle = $<HTMLSelectElement>('playstyle').value as Playstyle;
  if ($('ai-difficulty')) aiDifficulty = $<HTMLSelectElement>('ai-difficulty').value as Difficulty;
  if ($('kind')) {
    kind = $<HTMLSelectElement>('kind').value as Kind;
    style = $<HTMLSelectElement>('style').value as typeof style;
    size = +$<HTMLSelectElement>('size').value;
    nations = Math.max(2, Math.min(32, Math.round(+$<HTMLInputElement>('nations').value || 24)));
    ratio = +$<HTMLSelectElement>('ratio').value;
    disaster = +$<HTMLSelectElement>('disaster').value;
    seed = Number($<HTMLInputElement>('seed').value) >>> 0;
  }
}

function initial() {
  return createGame(world, {
    player,
    story: chosenStory,
    adapted,
    victory: mode,
    disaster: disaster / 2,
    playstyle: chosenStory ? 'story' : playstyle,
    aiDifficulty,
    difficultyOverrides,
    initialRelations,
  });
}

function begin() {
  const g = initial();
  if (wasEnabled || enabled || Object.keys(changes).length) {
    order(g, { type: 'modifier', enabled: true });
    for (const [k, v] of Object.entries(changes))
      order(g, { type: 'edit', resource: k as Resource, value: v! });
    if (!enabled) order(g, { type: 'modifier', enabled: false });
  }
  adopt(g);
  persist();
}

function adopt(g: Game) {
  recoverLegacyState(g);
  game = g;
  undoStack = [];
  seasonBrief = [];
  clearTimeout(briefTimer);
  targetingArmyId = null;
  draftArmyId = null;
  draftTarget = null;
  draftAmount = 0;
  savedDispatchContext = null;
  transferPreset = {};
  lookupFilter = '全部';
  lookupText = '';
  lookupPage = 0;
  scene = 'game';
  stage.className = '';
  tab = g.story || g.challengeId ? '任务' : g.playstyle === 'quick' ? '' : '国报';
  selected = -1;
  dock.hidden = true;
  closeDialog();
  map.setWorld(g.world);
  map.setLayer(mapLayer);
  map.setDraftOverlay(null);
  refresh();
}

function openGame(previous = false) {
  try {
    const saves = savedGames(),
      g = previous ? saves.previous : (saves.current ?? saves.previous);
    if (!g) {
      toast('未找到可读取的存档');
      return;
    }
    adopt(g);
  } catch {
    toast('无法读取本机存档');
  }
}

function currentStationaryArmy(g: Game, regionId: number) {
  const armies = g.nations[g.player].armies
    .filter((a) => a.region === regionId && a.target === null && a.troops > 0)
    .sort((a, b) => b.troops - a.troops);
  if (!armies.length) return null;
  return armies.find((a) => a.id === draftArmyId) ?? armies[0];
}

function syncDraftOverlay() {
  if (!game || selected < 0 || game.world.regions[selected]?.owner !== game.player) {
    map.setDraftOverlay(null);
    return;
  }
  const army = currentStationaryArmy(game, selected);
  if (!army) {
    map.setDraftOverlay(null);
    return;
  }
  draftArmyId = army.id;
  const friendlyReach: number[] = [];
  const hostileReach: number[] = [];
  const passageReach: number[] = [];
  for (const nb of game.world.regions[selected].neighbors) {
    const o = game.world.regions[nb].owner;
    if (o === game.player) friendlyReach.push(nb);
    else if (atWar(game, game.player, o)) hostileReach.push(nb);
    else if (hasPact(game, game.player, o, ['passage', 'alliance'])) passageReach.push(nb);
    else hostileReach.push(nb);
  }
  let previewRoute: number[] | undefined;
  if (draftTarget !== null && draftTarget !== selected) {
    const check = previewCombat(game, game.player, army.id, draftTarget, draftAmount || army.troops);
    if (check.route.length >= 2) previewRoute = check.route;
  }
  map.setDraftOverlay({
    source: selected,
    target: draftTarget ?? undefined,
    friendlyReach,
    hostileReach,
    passageReach,
    previewRoute,
  });
}

function openDiplomacyCard(partnerId: number, focusRegionId?: number) {
  if (!game || partnerId === game.player) return;
  ensureLeaders(game);
  const g = game,
    n = g.nations[g.player],
    other = g.nations[partnerId],
    c = g.world.countries[partnerId];
  if (!c || !other) return;
  const leader = other.leader!;
  const intent = leaderIntentSummary(g, partnerId);
  const diffLabel = difficultyNames[effectiveDifficulty(g, partnerId)];
  const status = diplomaticStatus(g, g.player, partnerId);
  const war = atWar(g, g.player, partnerId);
  const contracts = g.treaties.filter(
    (t) => (t.a === g.player && t.b === partnerId) || (t.b === g.player && t.a === partnerId),
  );
  const cTargets = coalitionTargets(g, g.player);
  const defaultAgainst = cTargets[0]?.nation;
  const kinds: Pact[] = war
    ? ['truce', 'peace']
    : ['trade', 'passage', 'alliance', 'marriage', ...(cTargets.length ? (['coalition'] as Pact[]) : []), 'vassal'];
  const analyses = kinds.map((k) => ({
    kind: k,
    ...analyzeDiplomacy(g, g.player, partnerId, k, focusRegionId, k === 'coalition' ? defaultAgainst : undefined),
  }));
  const giftPreview = previewOrder(g, { type: 'gift', partner: partnerId, resource: 'gold', amount: 25 });
  const declarePreview = previewOrder(g, { type: 'declare', partner: partnerId });
  const breakPreview = previewOrder(g, { type: 'breakPact', partner: partnerId });
  const allyContract = contracts.find((t) => t.kind === 'alliance' && !t.dissolving);
  const subsidyPreview = !war ? previewOrder(g, { type: 'subsidy', partner: partnerId, amount: 20, seasons: 4 }) : null;

  const contractLine = contracts.length
    ? contracts
        .map(
          (t) =>
            `${treatyNames[t.kind]}（余 ${t.remaining} 季${t.dissolving ? '，下季解盟' : t.kind === 'truce' ? '，期满复战' : t.kind === 'peace' ? '，结束战争' : ''}）`,
        )
        .join(' · ')
    : '暂无生效条约';

  const actionButtons = analyses
    .map((a) => {
      const action: Action =
        a.kind === 'coalition' && defaultAgainst !== undefined
          ? { type: 'treaty', partner: partnerId, kind: a.kind, against: defaultAgainst }
          : { type: 'treaty', partner: partnerId, kind: a.kind };
      const p = previewOrder(g, action);
      const co = a.counterOffer;
      const coBtn = co
        ? (() => {
            const coAct: Action = {
              type: 'treaty',
              partner: partnerId,
              kind: a.kind,
              indemnity: co.indemnity,
              ...(a.kind === 'coalition' && defaultAgainst !== undefined ? { against: defaultAgainst } : {}),
            };
            const cp = previewOrder(g, coAct);
            return ` <button type="button" class="counter-btn" data-do="dip-counter-${partnerId}-${a.kind}-${co.indemnity}" ${cp.ok ? '' : 'disabled'} title="${esc(cp.message)}">${esc(co.label)}</button>`;
          })()
        : '';
      return `<div class="diplomacy-row"><button type="button" class="${a.willing && p.ok ? 'primary' : ''}" data-do="dip-treaty-${partnerId}-${a.kind}" ${p.ok ? '' : 'disabled'}>${esc(treatyNames[a.kind])}</button><small>${esc(a.summary)}${a.routeHint ? ' · ' + esc(a.routeHint) : ''}${coBtn}</small></div>`;
    })
    .join('');

  const canDirectAttack =
    selected >= 0 &&
    g.world.regions[selected]?.owner === g.player &&
    focusRegionId !== undefined &&
    !contracts.length &&
    !!currentStationaryArmy(g, selected);

  dialog(
    `${c.name}国书`,
    `<div class="card"><h3>${esc(leader.name)} · ${esc(personality(g, partnerId))} · ${esc(leader.style)} · ${esc(diffLabel)}</h3><p><b>近况：</b>${esc(intent.headline)}</p><p class="hint">关系 ${n.relations[partnerId]} · 己方信誉 ${reputation(n)} · 状态：${esc(status)} · 条约：${esc(contractLine)}</p><details><summary>查看往来与详账</summary><p class="hint">${esc(intent.detail)}</p></details></div>` +
      `<div class="diplomacy-list">${actionButtons}</div>` +
      `<div class="actions">` +
      `<button type="button" data-do="dip-gift-${partnerId}" ${giftPreview.ok ? '' : 'disabled'} title="${esc(giftPreview.message)}">赠 25 金修好</button>` +
      (subsidyPreview
        ? `<button type="button" data-do="dip-subsidy-${partnerId}" ${subsidyPreview.ok ? '' : 'disabled'} title="${esc(subsidyPreview.message)}">资助 20金×4季</button>`
        : '') +
      (allyContract ? `<button type="button" data-do="dip-dissolve-${partnerId}">和平协商解盟</button>` : '') +
      (contracts.length
        ? `<button type="button" data-do="dip-break-${partnerId}" ${breakPreview.ok ? '' : 'disabled'} title="${esc(breakPreview.message)}">强行解约</button>`
        : `<button type="button" class="danger" data-do="dip-declare-${partnerId}" ${declarePreview.ok ? '' : 'disabled'} title="${esc(declarePreview.message)}">正式宣战</button>`) +
      (canDirectAttack
        ? `<button type="button" class="danger" data-do="dip-attack-${partnerId}-${focusRegionId}">宣战并出征${esc(g.world.regions[focusRegionId].name)}</button>`
        : '') +
      `</div>`,
    '外交国书',
  );
}

function selectRegionResolved(id: number) {
  if (!game) return;
  if (scene === 'preview') {
    if (!chosenStory || adapted) {
      player = world.regions[id].owner;
      map.highlight(id);
      drawSetup();
    }
    return;
  }
  if (targetingArmyId !== null) {
    const armyId = targetingArmyId;
    const moveAction: Action = { type: 'move', army: armyId, target: id };
    const check = previewOrder(game, moveAction);
    const targetName = game.world.regions[id].name;
    const ownerName = game.world.countries[game.world.regions[id].owner].name;
    dialog(
      '确认行军目的地',
      `<div class="card"><h3>第 ${armyId + 1} 军 → ${esc(targetName)}（${esc(ownerName)}）</h3><p class="previewline">${esc(check.message)}</p></div><div class="actions">${check.ok ? `<button type="button" class="primary" data-do="confirm-march" data-army="${armyId}" data-target="${id}">确认出征</button>` : ''}${button('重选目标', 'close-dialog')}${button('退出选点', 'cancel-targeting')}</div>`,
      '军务',
    );
    return;
  }

  // City-to-City flow: if an owned city A with a stationary army is already selected, tapping another city B drafts dispatch or opens Diplomatic Card!
  if (
    selected >= 0 &&
    selected !== id &&
    game.world.regions[selected]?.owner === game.player
  ) {
    const army = currentStationaryArmy(game, selected);
    const targetRegion = game.world.regions[id];
    const targetOwner = targetRegion.owner;
    if (army) {
      if (targetOwner === game.player || atWar(game, game.player, targetOwner)) {
        const routeCheck = previewCombat(game, game.player, army.id, id, army.troops);
        if (routeCheck.route.length >= 2) {
          draftArmyId = army.id;
          draftTarget = id;
          draftAmount = Math.max(1, Math.min(army.troops, Math.ceil(army.troops * 0.5)));
          syncDraftOverlay();
          renderDock();
          return;
        }
      } else {
        // Peaceful/treatied foreign city -> open Diplomatic Card without declaring war!
        savedDispatchContext = { selected, draftTarget, draftAmount };
        openDiplomacyCard(targetOwner, id);
        return;
      }
    }
  }

  selected = id;
  draftTarget = null;
  draftArmyId = null;
  map.highlight(id);
  syncDraftOverlay();
  renderDock();
}

function pick(id: number, clientX?: number, clientY?: number) {
  if (scene === 'preview') {
    selectRegionResolved(id);
    return;
  }
  if (scene === 'game' && game) {
    if (clientX !== undefined && clientY !== undefined && targetingArmyId === null) {
      const nearby = map.findNearbyRegions(clientX, clientY);
      if (nearby.length > 1) {
        dialog(
          '就近省区选择',
          `<p class="hint">此区域城点密集，请选择拟点选的目标：</p><div class="list">${nearby
            .slice(0, 5)
            .map((rid) => {
              const r = game!.world.regions[rid];
              return `<button type="button" class="rowbtn" data-do="pick-exact-${rid}"><b>${esc(r.name)}</b><small>${esc(game!.world.countries[r.owner].name)} · ${esc(r.terrain)}</small></button>`;
            })
            .join('')}</div>`,
          '舆图点选',
        );
        return;
      }
    }
    selectRegionResolved(id);
  }
}

function locate(id: number) {
  if (!game || !game.world.regions[id]) return;
  selected = id;
  draftTarget = null;
  draftArmyId = null;
  map.focus(id);
  syncDraftOverlay();
  renderDock();
}

function renderDock() {
  if (!game || selected < 0) {
    dock.hidden = true;
    stage.classList.remove('hasdock');
    map.setDraftOverlay(null);
    return;
  }
  const g = game,
    r = g.world.regions[selected],
    p = g.provinces[selected],
    c = g.world.countries[r.owner];
  stage.classList.add('hasdock');
  dock.hidden = false;

  // City-to-City Dispatch Bar mode when draftTarget is active on an owned city
  if (r.owner === g.player && draftTarget !== null && draftTarget !== selected) {
    const army = currentStationaryArmy(g, selected);
    if (army) {
      const amt = Math.max(1, Math.min(army.troops, draftAmount || army.troops));
      draftAmount = amt;
      const dst = g.world.regions[draftTarget];
      const dstOwner = g.world.countries[dst.owner].name;
      const combat = previewCombat(g, g.player, army.id, draftTarget, amt);
      const foreign = dst.owner !== g.player;
      const needDeclare = foreign && !atWar(g, g.player, dst.owner);
      const dispatchPreview = previewOrder(g, {
        type: 'dispatch',
        army: army.id,
        target: draftTarget,
        amount: amt,
        confirmHostile: true,
      });
      const pctBtn = (pct: number, label: string) => {
        const val = Math.max(1, Math.min(army.troops, Math.round((army.troops * pct) / 100)));
        return `<button type="button" data-do="draft-pct-${val}" class="${amt === val ? 'on' : ''}">${label}</button>`;
      };
      dock.innerHTML = `<div class="panelhead"><div><small>城到城出令 · ${esc(r.name)} → ${esc(dst.name)}（${esc(dstOwner)}）</small><h3>出征 ${amt} / 留守 ${army.troops - amt} 人</h3></div>${button('‹ 返回', 'clear-draft', 'close')}</div><div class="scroll dispatch-bar"><p class="previewline"><b>${esc(combat.verdict)}</b> · ${combat.eta} 季 · 粮耗 ${combat.rationPerSeason}/季（共${combat.totalRation}）｜${esc(combat.primaryReason)}<br><small>${esc(combat.generalNote)}${combat.syncNote ? ' · ' + esc(combat.syncNote) : ''}</small></p><div class="tabs">${pctBtn(25, '25%')}${pctBtn(50, '50%')}${pctBtn(75, '75%')}${pctBtn(100, '100%')}</div><input type="range" id="draft-slider" min="1" max="${army.troops}" value="${amt}" aria-label="出征人数"><div class="actions">${`<button type="button" class="primary" data-do="confirm-dispatch" ${dispatchPreview.ok ? '' : 'disabled'}>${needDeclare ? '宣战并派兵' : '派兵'}</button>`}${button('取消草案', 'clear-draft')}</div>${!dispatchPreview.ok ? `<p class="hint danger">${esc(dispatchPreview.message)}</p>` : ''}</div>`;
      return;
    }
    draftTarget = null;
  }

  const food = provinceFood(g, selected);
  const access = describeSupply(g, selected);
  const ownArmies = r.owner === g.player ? g.nations[g.player].armies.filter((a) => a.region === r.id && a.troops > 0) : [];
  const stationaryArmies = ownArmies.filter((a) => a.target === null);
  const pendingArmies = ownArmies.filter((a) => a.target !== null && !(a.movedSteps && a.movedSteps > 0));
  const marchingArmies = ownArmies.filter((a) => a.target !== null && (a.movedSteps ?? 0) > 0);
  const activeArmy = currentStationaryArmy(g, selected);

  const forces = g.nations.flatMap((nation, id) =>
    nation.armies
      .filter((a) => a.region === r.id && a.troops > 0)
      .map((a) => {
        const destination =
          a.target === null
            ? '驻守'
            : ((a.movedSteps ?? 0) > 0 ? '在途往 ' : '待发往 ') + g.world.regions[a.target].name;
        return esc(g.world.countries[id].name) + ' · 第' + (a.id + 1) + '军 ' + a.troops + ' 兵 · ' + esc(destination);
      }),
  );
  const totalOwn = ownArmies.reduce((s, a) => s + a.troops, 0);
  const dispatchable = stationaryArmies.reduce((s, a) => s + a.troops, 0);
  const pendingTotal = pendingArmies.reduce((s, a) => s + a.troops, 0);

  const bImpact =
    r.owner === g.player
      ? previewBuildingImpact(g, g.player, selected, 'warehouse').summary
      : '';
  const lastDef = p.lastDefense
    ? `上次守城（第${p.lastDefense.turn}季）：${p.lastDefense.won ? '守稳' : '失守'}（关城防 +${p.lastDefense.fortBonus}）`
    : '';
  const fieldNotes = [
    ...forces,
    ...(pendingTotal > 0 ? [`本城可派 ${dispatchable} / 待发 ${pendingTotal} / 驻地总计 ${totalOwn}`] : []),
    ...(food.garrison ? ['驻军辎重占每季口粮 ' + food.garrison] : []),
    ...(food.balance < 0 ? ['预计缺粮 ' + Math.ceil(-food.balance)] : []),
    ...(lastDef ? [lastDef] : []),
    ...(activeStoryLandmarks(g).includes(r.id) ? ['本章任务地标'] : []),
  ];

  const pendingChips = pendingArmies
    .map(
      (a) =>
        `<span class="pending-chip">待发 → ${esc(g.world.regions[a.target!].name)} (${a.troops}人) <button type="button" data-do="edit-pending-${a.id}" title="修改待发目标或兵力">改令</button> <button type="button" data-do="cancel-pending-${a.id}" title="撤回此待发令">撤回</button></span>`,
    )
    .join('');

  const armySwitch =
    stationaryArmies.length > 1
      ? `<div class="tabs">${stationaryArmies.map((a) => `<button type="button" data-do="pick-army-${a.id}" class="${activeArmy?.id === a.id ? 'on' : ''}">第${a.id + 1}军(${a.troops})</button>`).join('')}</div>`
      : '';

  const reliefPreview = r.owner === g.player ? previewOrder(g, { type: 'relief', regions: [selected] }) : null;
  const recruitPreview = r.owner === g.player ? previewOrder(g, { type: 'recruit', region: selected, amount: 40 }) : null;
  const recruit80Preview = r.owner === g.player ? previewOrder(g, { type: 'recruit', region: selected, amount: 80 }) : null;
  const cityUpCheck = r.owner === g.player && !p.cityUpgrade && (p.cityTier ?? 0) < 6 ? checkCityUpgrade(g, g.player, selected) : null;
  const quickBtn = (label: string, id: string, check: { ok: boolean; message: string } | null, cls = '') =>
    `<button type="button" data-do="${id}" data-testid="${id}"${cls ? ` class="${cls}"` : ''}${check && !check.ok ? ' disabled' : ''}${check ? ` title="${esc(check.message)}"` : ''}>${esc(label)}</button>`;
  const quickBuildsHtml =
    r.owner === g.player
      ? `<div class="actions quick-builds">${(['farm', 'warehouse', 'market', 'fort'] as Building[])
          .map((b) => {
            const lbl = ({ farm: '+农庄', warehouse: '+粮仓', market: '+市场', fort: '+关城' } as Record<string, string>)[b];
            const chk = previewOrder(g, { type: 'build', region: selected, building: b });
            return quickBtn(`${lbl}(${p.buildings[b] ?? 0})`, `quick-build-${b}-${selected}`, chk);
          })
          .join('')}${cityUpCheck?.ok ? button('升阶' + cityUpCheck.nextName, 'quick-upgrade-' + selected, 'primary') : ''}</div>`
      : '';

  const stanceControl =
    r.owner === g.player
      ? `<label class="stance-wrap">姿态 <select class="stance-select" data-dock-stance="${selected}">${opts(Object.entries(provinceStanceNames), p.stance ?? 'normal')}</select></label>`
      : '';
  const enemySiegeArmy =
    r.owner !== g.player && atWar(g, g.player, r.owner)
      ? g.nations[g.player].armies
          .filter((a) => a.troops > 0 && a.target === null && g.world.regions[a.region]?.neighbors.includes(selected))
          .sort((a, b) => b.troops - a.troops)[0]
      : undefined;
  const enemySiegeCheck = enemySiegeArmy
    ? previewOrder(g, { type: 'siege', army: enemySiegeArmy.id, target: selected })
    : null;
  const quickControls =
    r.owner === g.player
      ? `${armySwitch}${pendingChips ? `<div class="actions">${pendingChips}</div>` : ''}` +
        (activeArmy ? `<p class="hint">直接点另一座城即可分兵往该城或打开国书。</p>` : '') +
        quickBuildsHtml +
        `<div class="actions quick-actions">${stanceControl}${quickBtn('赈济本区(30粮)', 'quick-relief', reliefPreview)}${quickBtn('募兵 40', 'quick-recruit', recruitPreview)}${quickBtn('募兵 80', 'quick-recruit80', recruit80Preview)}${button('调粮至此', 'quick-transfer-to')}${button('从本区调出', 'quick-transfer-from')}${button('营建本区', 'go-local')}${ownArmies.map((a) => button('第' + (a.id + 1) + '军选点行军', 'target-army-' + a.id) + (a.target !== null ? button((a.movedSteps ?? 0) > 0 ? '驻防' : '撤令', ((a.movedSteps ?? 0) > 0 ? 'defend-army-' : 'cancel-pending-') + a.id) : a.sieging !== undefined ? button('停围驻防', 'defend-army-' + a.id) : a.troops > 20 ? button('复员' + Math.min(20, a.troops), 'demob-army-' + a.id) : '')).join('')}</div>`
      : `<div class="actions">${button('打开国书 · 与' + c.name + '交涉', 'open-diplomacy-' + c.id, 'primary')}${enemySiegeArmy ? quickBtn('围守削城', 'siege-city-' + selected, enemySiegeCheck) : ''}${button('进入外交总览', 'go-diplomacy')}</div>`;

  const out = provinceOutlook(g, selected);
  const popDeltaNote =
    out.popDelta !== 0
      ? `<small class="${out.popDelta > 0 ? 'delta-up' : 'delta-down'}"> ${out.popDelta > 0 ? '+' : '−'}${Math.abs(out.popDelta)}/季</small>`
      : '';
  const popStat = `<div class="stat"><small>人口</small><b>${esc(p.population)}</b>${popDeltaNote}<small class="hint">${esc(out.popReason)}</small></div>`;
  const statDelta = (k: string, val: number, d: number, unit = '') =>
    `<div class="stat"><small>${esc(k)}</small><b>${esc(val)}${esc(unit)}</b>${d !== 0 ? `<small class="${d > 0 ? 'delta-up' : 'delta-down'}"> ${d > 0 ? '+' : '−'}${Math.abs(d)}/季</small>` : ''}</div>`;
  const subvertWarnBanner =
    r.owner === g.player && p.buildingLog?.subvertWarned
      ? `<div class="warn-banner"><b>⚠ 细作预警：</b>外使潜图${esc(r.name)}！${button('查访反制(25金)', 'quick-counter-' + selected, 'danger')}</div>`
      : '';
  const threat = r.owner === g.player ? analyzeThreatLinks(g, g.player).find((t) => t.target === selected) : undefined;
  let threatBanner = '';
  if (threat) {
    const reachCand = g.nations[g.player].armies
      .filter((a) => a.troops > 0 && a.target === null && a.region !== selected)
      .map((a) => previewCombat(g, g.player, a.id, selected, Math.ceil(a.troops * 0.5)))
      .filter((chk) => chk.route.length >= 2)
      .sort((a, b) => a.eta - b.eta || a.totalRation - b.totalRation)[0];
    const reinforceLabel = reachCand ? `调近军驰援（${reachCand.eta}季·耗${reachCand.totalRation}粮）` : '调近军驰援（无近军）';
    const reliefInfo = findReliefSource(g, selected, g.player);
    const reliefLabel =
      reliefInfo.open && reliefInfo.source >= 0
        ? `紧急调粮（${g.world.regions[reliefInfo.source].name}存${g.provinces[reliefInfo.source].food}）`
        : '紧急调粮（需借道/购粮）';
    const foeWar = atWar(g, g.player, threat.enemyNation);
    const dipCost = analyzeDiplomacy(g, g.player, threat.enemyNation, foeWar ? 'peace' : 'truce');
    const dipLabel = dipCost.willing
      ? `遣使交涉（${foeWar ? '可议和' : '可停战'}）`
      : dipCost.counterOffer
        ? `遣使交涉（附礼${dipCost.counterOffer.indemnity}金）`
        : `遣使交涉（暂拒差${Math.max(1, dipCost.threshold - dipCost.score)}分）`;
    const tradeShortcut = !reliefInfo.open ? button('去外交购粮', 'go-trade') : '';
    threatBanner = `<div class="crisis-bar"><b>⚔ 边情危机：</b>${esc(g.world.countries[threat.enemyNation]?.name ?? '敌军')} ${threat.troops} 兵${threat.kind === 'siege' ? '正在围守削防' : '正逼近本城'}${threat.atRiskSupply.length || threat.atRiskTrades ? `（失守将影响 ${threat.atRiskSupply.length} 城供粮${threat.atRiskTrades ? `、${threat.atRiskTrades} 路商约` : ''}）` : ''}。<div class="actions">${button(reinforceLabel, 'crisis-reinforce-' + selected, 'primary')}${button(reliefLabel, 'quick-transfer-to')}${tradeShortcut}${button(dipLabel, 'open-diplomacy-' + threat.enemyNation)}</div></div>`;
  }
  const reliefHint =
    r.owner === g.player && (p.food < 12 || food.balance < 0 || p.disaster)
      ? `<p class="hint"><b>粮道诊察：</b>${esc(findReliefSource(g, selected, g.player).text)}</p>`
      : '';
  const tierText = cityTierName(g, selected);
  const sealBadge = p.citySeal ? ` · <span class="seal-badge">${esc(CITY_SEALS[p.citySeal].name)}印</span>` : '';
  const siegeNote = p.siegeDamage ? ` · <span class="danger">城防受围削损 ${p.siegeDamage}/2 层</span>` : '';
  dock.innerHTML = `<div class="panelhead"><div><small><span class="swatch" style="background:${paint(c.id)}"></span>${esc(c.name)} · ${esc(r.terrain)}${r.port ? ' · 港口' : ''}${r.hub ? ' · 枢纽' : ''} · ${esc(tierText)}${sealBadge}${p.retainedTax ? ' · 留税守边' : ''}${siegeNote}</small><h3>${esc(r.name)}</h3></div>${button('×', 'close-dock', 'close')}</div><div class="scroll">${subvertWarnBanner}${threatBanner}<div class="grid">${popStat}${statDelta('存粮', p.food, out.foodDelta)}${stat('预计产粮', food.harvest)}${stat('预计口粮消耗', food.intake)}${statDelta('民心', p.morale, out.moraleDelta)}${stat('预计税入', out.taxGold + ' 金/季')}${stat('税级', food.tax + ' 级 · ' + (p.tax >= 0 ? '省级特例' : g.nations[r.owner].areaTaxes?.[r.macro] !== undefined ? '大区方针' : '全国方针'))}</div>${fieldNotes.length ? '<div class="field-notes">' + fieldNotes.join('<br>') + '</div>' : ''}${reliefHint}<p class="hint">${p.disaster ? esc(p.disaster.kind) + ' · 余 ' + p.disaster.remaining + ' 季' : '灾情平稳'}　${esc(access.text)}<br>粮仓 ${p.buildings.warehouse}　堤防 ${p.buildings.levee}　学校 ${p.buildings.school}　市场 ${p.buildings.market}　关城 ${p.buildings.fort ?? 0}　驿站 ${p.buildings.post ?? 0}　农庄 ${p.buildings.farm ?? 0}　兵营 ${p.buildings.barracks ?? 0}　行人馆 ${p.buildings.embassy ?? 0}${bImpact ? '<br>' + esc(bImpact) : ''}</p>${access.blocks
    .filter((id) => id !== selected)
    .slice(0, 3)
    .map((id) => button('定位阻断 · ' + g.world.regions[id].name, 'loc-' + id))
    .join('')}${quickControls}</div>`;

  if (marchingArmies.length && !pendingArmies.length && activeArmy) {
    syncDraftOverlay();
  }
}

function refresh() {
  if (!game) return;
  const g = game,
    n = g.nations[g.player];
  setWarMood((g.wars ?? []).some((w) => w.a === g.player || w.b === g.player));
  const outlook = fiscalOutlook(g, g.player);
  const popOut = populationOutlook(g, g.player);
  const popSigned = (popOut.delta >= 0 ? '+' : '−') + Math.abs(popOut.delta);
  const popChip = `<span><i>人口</i> ${esc(popOut.total)}<small class="net" aria-label="全国人口预计净变动 ${popSigned}">${popSigned}/季</small></span>`;
  const net = (k: Resource) => {
    if (k !== 'gold' && k !== 'grain') return '';
    const amount = outlook[k];
    const signed = (amount >= 0 ? '+' : '−') + Math.abs(amount);
    return (
      '<small class="net" aria-label="每季预计净变动 ' +
      signed +
      '" title="按当前政策、驻军与商约估算">' +
      signed +
      '/季</small>'
    );
  };
  const alerts = (storyDecision(g) ? 1 : 0) + g.offers.length;
  const tabLabel = (t: string) => (t === '国报' && alerts > 0 ? '国报 · ' + alerts : t);
  const todos: { label: string; doId: string; warn?: boolean }[] = [];
  if (g.story?.id === 'tutorial' && !g.story.ended && g.story.landmarks.length >= 3) {
    const [city, gate, source] = g.story.landmarks;
    const open = supplyRoute(g, g.player, city, source).length > 0;
    if (selected < 0) todos.push({ label: `① 点${g.world.regions[city]?.name ?? '京畿'}查缺粮`, doId: `loc-${city}`, warn: true });
    else if (!open) todos.push({ label: `② 借道或夺${g.world.regions[gate]?.name ?? '石门关'}`, doId: `loc-${gate}`, warn: true });
    else todos.push({ label: '③ 推进待粮抵京', doId: 'next-turn' });
  }
  const topThreat = analyzeThreatLinks(g, g.player)[0];
  if (topThreat) {
    const tName = g.world.regions[topThreat.target]?.name ?? '边关';
    todos.push({ label: `⚔ 敌逼:${tName}`, doId: `loc-${topThreat.target}`, warn: true });
  }
  const subvertHit = g.world.regions.find((rg) => rg.owner === g.player && g.provinces[rg.id]?.buildingLog?.subvertWarned);
  if (subvertHit) todos.push({ label: `⚠ 细作:${subvertHit.name}`, doId: `loc-${subvertHit.id}`, warn: true });
  if (storyDecision(g)) todos.push({ label: '📜 待批御案', doId: 'tab-国报', warn: true });
  if (g.ambitionOffers?.length && !g.ambition) todos.push({ label: '🎯 议定方略', doId: 'tab-任务' });
  if (g.offers.length) todos.push({ label: `✉ 来使(${g.offers.length})`, doId: 'tab-外交' });
  const hungryReg = g.world.regions.find((rg) => rg.owner === g.player && (g.provinces[rg.id]?.disaster || g.provinces[rg.id]?.food < 12));
  if (hungryReg) todos.push({ label: `🌾 急赈:${hungryReg.name}`, doId: `loc-${hungryReg.id}` });
  const upReg = g.world.regions.find((rg) => rg.owner === g.player && !g.provinces[rg.id]?.cityUpgrade && (g.provinces[rg.id]?.cityTier ?? 0) < 6 && checkCityUpgrade(g, g.player, rg.id).ok);
  if (upReg) todos.push({ label: `⬆ 可升阶:${upReg.name}`, doId: `loc-${upReg.id}` });
  const idleTalent = n.talents.some((t) => t.role === 'idle');
  if (idleTalent && todos.length < 4) todos.push({ label: '👤 任用闲才', doId: 'todo-talents' });
  const todoHtml = todos.length
    ? `<div class="todo-strip" aria-label="本季待办">${todos
        .slice(0, 4)
        .map((td) => `<button type="button" class="todo-chip${td.warn ? ' warn' : ''}" data-do="${esc(td.doId)}">${esc(td.label)}</button>`)
        .join('')}</div>`
    : '';
  const briefHtml = seasonBrief.length
    ? `<div class="season-brief" role="region" aria-label="本季要闻"><div class="brief-head"><b>本季要闻</b>${button('×', 'close-brief', 'close')}</div>${seasonBrief
        .map(
          (ev) =>
            `<div class="brief-item">${eventIcon(ev.kind)}<span><b>${esc(ev.title)}</b>${ev.delta ? ` <small class="delta-up">[${esc(ev.delta)}]</small>` : ''}</span>${ev.region !== undefined ? `<button type="button" data-do="loc-${ev.region}">定位</button>` : ''}</div>`,
        )
        .join('')}</div>`
    : '';
  const undoBtn = `<button type="button" data-do="undo" data-testid="undo"${undoStack.length ? '' : ' disabled'} title="撤销本季上一步内政/调令">撤销</button>`;
  const banner =
    targetingArmyId !== null
      ? `<div class="target-banner"><span>正在为第 ${targetingArmyId + 1} 军选定行军目的地：请点击地图省区</span>${button('取消选点', 'cancel-targeting')}</div>`
      : '';
  hud.className = '';
  hud.innerHTML = `<div class="top"><b>${esc(g.world.countries[g.player].name)}</b><span class="time">${esc(seasonName(g))}　·　${g.turn} 季</span><div class="stores">${(Object.keys(names) as Resource[]).map((k) => `<span><i>${names[k]}</i> ${esc(n[k])}${net(k)}</span>`).join('')}${popChip}</div>${undoBtn}${button('暂停', 'pause')}${button('下一季 ›', 'next-turn', 'next')}</div><nav class="tools" aria-label="国家事务">${['国报', '政务', '外交', '军务', '学府', '任务', '查找'].map((t) => `<button type="button" data-do="tab-${t}" data-testid="tab-${t}" class="${t === tab ? 'active' : ''}">${esc(tabLabel(t))}</button>`).join('')}</nav>${todoHtml}${banner}${briefHtml}<div class="mapbar"><select id="map-layer" aria-label="地图视图">${opts(Object.entries(layerLabels), mapLayer)}</select>${button('图例', 'legend')}${button('全图', 'fit')}${button('−', 'zoom-out')}${button('＋', 'zoom-in')}</div>`;
  renderPanel();
  syncDraftOverlay();
  renderDock();
  map.setGame(g);
}

function envoys(g: Game) {
  return g.offers
    .map(
      (o) =>
        `<div class="card"><h3>${esc(g.world.countries[o.from].name)}来使</h3><p>${esc(o.label)}　答复期限为第 ${o.expires} 季。</p><div class="actions">${button('接受', 'accept-' + o.id, 'primary')}${button('婉拒', 'reject-' + o.id)}</div></div>`,
    )
    .join('');
}

function decisionCard(g: Game) {
  const event = storyDecision(g);
  if (!event) return '';
  return (
    '<article class="card memorial"><small>' +
    eventIcon('story') +
    ' 待批御案</small><h3>' +
    esc(event.title) +
    '</h3><p>' +
    esc(event.text) +
    '</p>' +
    event.options
      .map(
        (o) =>
          '<button class="decision" data-do="story-choice" data-event="' +
          esc(event.id) +
          '" data-choice="' +
          esc(o.id) +
          '"><b>' +
          esc(o.label) +
          '</b><small>' +
          esc(o.effect) +
          '</small></button>',
      )
      .join('') +
    (event.detail
      ? `<details class="memorial-detail"><summary>查看详情（账目与粮道）</summary><p class="hint">${esc(event.detail)}</p></details>`
      : '') +
    '</article>'
  );
}

function renderPanel() {
  if (!game || !tab) {
    panel.hidden = true;
    return;
  }
  const g = game;
  if (tab === '国报') {
    const foreign = g.forecast
      .map(
        (f) =>
          `<button class="rowbtn" data-do="loc-${f.region}">${esc(g.world.regions[f.region].name)} · ${esc(f.kind)}预警 <span>⌖</span></button>`,
      )
      .join('');
    const majors = (g.seasonEvents ?? []).filter((e) => e.major);
    const activeMandates = (g.mandates ?? []).filter((m) => m.status === 'active');
    const mandatesHtml = activeMandates.length
      ? '<h3>在办旨令</h3>' +
        activeMandates
          .map((m) => {
            const exec = g.nations[g.player].talents.find((t) => t.id === m.executorTalentId);
            const rName = g.world.regions[m.regionId]?.name ?? '';
            return `<div class="card"><b>${esc(m.title)}</b><p class="hint">${exec ? '执行：' + esc(exec.name) + ' · ' : ''}目标：${esc(rName)} · 第 ${m.expiresTurn} 季到期<br>${esc(m.summary ?? '')}</p>${m.kind === 'frontier_retention' ? `<button type="button" data-do="revoke-retention-${m.regionId}">收回留税</button>` : ''}</div>`;
          })
          .join('')
      : '';
    const chronicle = (g.chronicleLog ?? []).slice(-6).reverse();
    const chronicleHtml = chronicle.length
      ? '<details class="card"><summary>本纪（跨年政事录 · ' +
        chronicle.length +
        ' 条）</summary>' +
        (g.historySnapshots?.length ? `<div class="actions">${button('疆域变迁回放', 'open-replay')}</div>` : '') +
        chronicle
          .map(
            (e) =>
              `<div class="reportline"><b>第${e.year}年${e.season} · ${esc(e.title)}</b><br>${esc(e.text)} ${e.regions
                .slice(0, 2)
                .map((rid) => button(g.world.regions[rid]?.name ?? '', 'loc-' + rid))
                .join(' ')}</div>`,
          )
          .join('') +
        '</details>'
      : g.historySnapshots?.length
        ? `<div class="actions">${button('疆域变迁回放', 'open-replay')}</div>`
        : '';
    const majorHtml = majors.length
      ? '<h3>重要战果</h3>' +
        majors
          .map(
            (e) =>
              `<div class="card"><b>${eventIcon(e.kind)} ${esc(e.title)}</b><p>${esc(e.summary)}</p>${e.factors?.length ? `<small class="hint">${esc(e.factors.join(' · '))}</small>` : ''}${e.region !== undefined ? ` <button type="button" data-do="loc-${e.region}">定位</button>` : ''}</div>`,
          )
          .join('')
      : '';
    const edicts = (g.nations[g.player].edicts ?? []).filter((e) => e.remaining > 0);
    const edictsHtml = edicts.length
      ? '<h3>生效中的国诏</h3>' +
        edicts
          .map(
            (e) =>
              `<div class="card edict-card"><b>${esc(e.label)}</b> <small>余 ${e.remaining} 季</small><p class="hint">${esc(
                [
                  e.harvestPct ? `农产 ${e.harvestPct > 0 ? '+' : ''}${Math.round(e.harvestPct * 100)}%` : '',
                  e.taxPct ? `税入 ${e.taxPct > 0 ? '+' : ''}${Math.round(e.taxPct * 100)}%` : '',
                  e.popGrowthPct ? `人口 ${e.popGrowthPct > 0 ? '+' : ''}${(e.popGrowthPct * 100).toFixed(1)}%/季` : '',
                  e.moraleDelta ? `民心 ${e.moraleDelta > 0 ? '+' : ''}${e.moraleDelta}/季` : '',
                  e.combatPct ? `战力 ${e.combatPct > 0 ? '+' : ''}${Math.round(e.combatPct * 100)}%` : '',
                  e.researchBonus ? `研究 +${e.researchBonus}/季` : '',
                  e.recruitDiscountPct ? `募兵省 ${Math.round(e.recruitDiscountPct * 100)}%` : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              )}</p></div>`,
          )
          .join('')
      : '';
    const fric = expansionFrictionSummary(g);
    const fricHtml = fric.items.length
      ? `<details class="card"><summary>扩张摩擦与治理负担（${fric.items.length} 项）</summary><ul>${fric.items.map((it) => `<li class="hint">${esc(it)}</li>`).join('')}</ul></details>`
      : '';
    shell(
      '季度国报',
      `<div class="tabs mobile-subtabs">${button('季度国报', 'tab-国报', 'on')}${button('推演任务', 'tab-任务')}</div>${decisionCard(g)}${envoys(g)}${majorHtml}${edictsHtml}${mandatesHtml}${fricHtml}<div class="section">${g.report.length ? g.report.map((s) => `<div class="reportline">${esc(s)}</div>`).join('') : '本季国政平稳。'}</div>${chronicleHtml}${foreign ? '<h3>灾害预警</h3><div class="list">' + foreign + '</div>' : ''}`,
      '第 ' + g.turn + ' 季',
    );
    return;
  }
  if (tab === '任务') {
    const os = objectives(g);
    const supplyNotes = new Map<number, string>();
    const landmark = (id: number) => {
      const link = button(g.world.regions[id].name, 'loc-' + id);
      if (!g.story) return link;
      if (!supplyNotes.has(id)) supplyNotes.set(id, describeSupply(g, id).text);
      return '<div class="landmark">' + link + ' <small>' + esc(supplyNotes.get(id)) + '</small></div>';
    };
    const modeLabel = g.challengeId
      ? CHALLENGES.find((c) => c.id === g.challengeId)?.title ?? '十二季挑战'
      : g.story
        ? storyTitle(g.story.id)
        : g.playstyle === 'quick'
          ? '快速征服 · 胜利目标'
          : '胜利条件';
    const subMeta = g.story
      ? `<div class="card"><h3>${g.story.adapted ? '平行改编 · 架空故事' : '原版世界'}　·　第 ${g.story.chapter} 章</h3><p>${g.story.adapted ? '故事目标已按本局地理重新选取。' : g.story.id === 'tutorial' ? '恢复粮道，可与邻国签约或派军控制关隘。' : esc(stories[g.story.id as keyof typeof stories]?.[1] ?? '')}　期限为第 ${g.story.deadline} 季。</p></div>`
      : g.challengeId
        ? `<div class="card"><h3>十二季战役挑战</h3><p>${esc(CHALLENGES.find((c) => c.id === g.challengeId)?.goalSummary ?? '')}（当前第 ${g.turn} / 12 季）</p></div>`
        : '';
    const streakNote =
      !g.story && !g.challengeId
        ? `<p>${esc(seasons[g.mode])}　连续达标 ${g.playstyle === 'quick' && g.mode === 'unity' ? (g.conquestStreaks?.[g.player] ?? g.streak) + ' / 2' : g.streak + ' / 8'} 季${g.completedAmbitions ? ` · 已成阶段方略 ${g.completedAmbitions} 项` : ''}。</p>`
        : '';
    const ambitionOfferHtml =
      !g.story && !g.challengeId && !g.ambition && g.ambitionOffers?.length
        ? `<div class="card edict-card"><h3>朝廷阶段方略（二选一）</h3><p class="hint">依当前国势拟定中短期目标，达成可获国库、民心或国诏奖赏。</p>${g.ambitionOffers
            .map(
              (o) =>
                `<button type="button" class="decision" data-do="pick-ambition-${esc(o.id)}"><b>${esc(o.title)}</b><small>${esc(o.desc)} · 奖：${esc(o.rewardLabel)}</small></button>`,
            )
            .join('')}</div>`
        : '';

    shell(
      modeLabel,
      `<div class="tabs mobile-subtabs">${button('季度国报', 'tab-国报')}${button('推演任务', 'tab-任务', 'on')}</div>${decisionCard(g)}${ambitionOfferHtml}${subMeta}${g.victory || g.story?.ending ? '<div class="card"><h3>结局</h3><p>' + esc(g.story?.ending || g.victory) + '</p></div>' : ''}${os.map((o) => `<div class="card"><h3>${esc(o.text)}</h3><span>${o.current} / ${o.target}</span><progress max="${Math.max(1, o.target)}" value="${o.current}"></progress><div class="actions">${o.regions.map(landmark).join('')}</div></div>`).join('')}${streakNote}`,
      '推演目标',
    );
    return;
  }
  if (tab === '查找') {
    shell(
      '查找省区',
      `<label>地名或国家名<input id="lookup" type="search" value="${esc(lookupText)}" placeholder="输入地名或国家名"></label><div class="tabs lookup-filters">${filters.map((f) => button(f, 'filter-' + f, f === lookupFilter ? 'on' : '')).join('')}</div><div id="matches" class="list"></div>`,
      '舆图索引',
    );
    search(lookupText);
    return;
  }
  const sections: Record<string, GovernmentSection[]> = {
    政务: ['治理', '国策', '工程', '赈济'],
    外交: ['条约', '谋略', '贸易'],
    军务: ['军团'],
    学府: ['科技', '人才'],
  };
  const sets = sections[tab];
  if (!sets) return;
  if (!sets.includes(savedTab)) savedTab = sets[0];
  shell(
    tab,
    `${tab === '政务' || tab === '学府' ? `<div class="tabs mobile-subtabs">${button('朝廷政务', 'tab-政务', tab === '政务' ? 'on' : '')}${button('学府人才', 'tab-学府', tab === '学府' ? 'on' : '')}</div>` : ''}<div class="tabs">${sets.map((s) => button(s, 'section-' + s, s === savedTab ? 'on' : '')).join('')}</div>${tab === '外交' ? envoys(g) : ''}<div id="government"></div>`,
    '国家事务',
  );
  renderGovernment(
    $('government'),
    g,
    savedTab,
    selected,
    (a) => perform(a),
    locate,
    (id) => {
      const talent = g.nations[g.player].talents.find((t) => t.id === id);
      if (!talent) return;
      dialog('人物任命', talentDossier(g, talent, selected), '学府');
      bindAppointment(modal, g, talent, (a) => {
        closeDialog();
        perform(a);
      });
    },
    (armyId) => {
      targetingArmyId = armyId;
      tab = '';
      refresh();
      toast('请点击地图上的目标省区');
    },
    transferPreset,
  );
}

function search(q: string) {
  if (!game) return;
  const g = game;
  const list = g.world.regions
    .filter((r) => {
      if (!(r.name + g.world.countries[r.owner].name).includes(q.trim())) return false;
      if (lookupFilter === '港口') return r.port;
      if (lookupFilter === '受灾') return !!g.provinces[r.id].disaster;
      if (lookupFilter === '缺粮') return provinceFood(g, r.id).balance < 0;
      if (lookupFilter === '前线')
        return r.neighbors.some((id) => {
          const other = g.world.regions[id].owner;
          return atWar(g, r.owner, other) && !hasPact(g, r.owner, other, ['truce']);
        });
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  const pageSize = 24,
    pages = Math.ceil(list.length / pageSize);
  lookupPage = Math.max(0, Math.min(lookupPage, pages - 1));
  $('matches').innerHTML = list.length
    ? list
        .slice(lookupPage * pageSize, (lookupPage + 1) * pageSize)
        .map(
          (r) =>
            `<button class="rowbtn" data-do="loc-${r.id}"><b>${esc(r.name)}</b><small>${esc(g.world.countries[r.owner].name)}</small></button>`,
        )
        .join('') +
      '<div class="actions">' +
      (lookupPage ? button('上一页', 'lookup-prev') : '') +
      '<small>第 ' +
      (lookupPage + 1) +
      ' / ' +
      pages +
      ' 页 · ' +
      list.length +
      ' 区</small>' +
      (lookupPage + 1 < pages ? button('下一页', 'lookup-next') : '') +
      '</div>'
    : '<p>未找到匹配省区。</p>';
}

function perform(a: Action) {
  if (!game) return;
  const snap = JSON.stringify(game);
  const r = order(game, a);
  if (r.ok) {
    undoStack.push(snap);
    if (undoStack.length > 12) undoStack.shift();
    if (a.type === 'declare' || a.type === 'ultimatum') {
      playCue('war');
      haptic('heavy');
    } else if (a.type === 'upgradeCity' || a.type === 'relocateCapital') {
      playCue('upgrade');
      haptic('medium');
    } else if (a.type === 'treaty' || a.type === 'answer' || a.type === 'subsidy') {
      playCue('treaty');
      haptic('light');
    } else {
      playCue('seal');
    }
    persist();
    refresh();
  } else {
    playCue('error');
    haptic('light');
  }
  toast(r.message);
}

function next() {
  if (!game) return;
  const before = game.victory || game.story?.ending;
  const oldDecision = storyDecision(game)?.id;
  draftTarget = null;
  undoStack = [];
  endTurn(game);
  soundSeason(game.turn);
  const evs = game.seasonEvents ?? [];
  const cues: MapCue[] = [];
  let hasCapture = false,
    hasBattle = false,
    hasDisaster = false;
  for (const ev of evs) {
    if (ev.region === undefined) continue;
    const isDisaster = ev.title.includes('洪水') || ev.title.includes('旱灾') || ev.title.includes('风暴');
    const kind: MapCue['kind'] =
      ev.kind === 'capture'
        ? 'capture'
        : ev.kind === 'battle'
          ? 'battle'
          : isDisaster
            ? 'disaster'
            : ev.delta
              ? 'upgrade'
              : 'diplomacy';
    if (kind === 'capture') hasCapture = true;
    if (kind === 'battle') hasBattle = true;
    if (kind === 'disaster') hasDisaster = true;
    cues.push({
      kind,
      region: ev.region,
      from: ev.from,
      label: ev.delta ?? ev.title.slice(0, 6),
    });
  }
  if (cues.length) map.triggerCues(cues);
  if (hasCapture) {
    playCue('upgrade');
    haptic('heavy');
  } else if (hasBattle) {
    playCue('battle');
    haptic('medium');
  } else if (hasDisaster) {
    playCue('alert');
    haptic('light');
  }
  seasonBrief = evs.filter((e) => e.major).slice(0, 3);
  clearTimeout(briefTimer);
  if (seasonBrief.length) {
    briefTimer = window.setTimeout(() => {
      seasonBrief = [];
      if (scene === 'game') {
        const box = hud.querySelector('.season-brief');
        if (box) box.remove();
      }
    }, 10000);
  }
  const newlyUnlocked = evaluateAchievements(game);
  persist();
  tab = game.playstyle === 'quick' && !game.offers.length && !game.victory ? '' : '国报';
  refresh();
  const result = game.victory || game.story?.ending;
  if (result && !before) {
    recordVictoryHall(game, result);
    const outcome = classifyOutcome(game);
    const heading =
      outcome === 'defeat'
        ? '推演终结 · 未竟'
        : outcome === 'rank'
          ? '两百季国力评比'
          : game.challengeId
            ? '挑战成功'
            : game.story
              ? '史卷终章'
              : '推演凯旋';
    const debrief = game.story?.id === 'tutorial' ? tutorialDebrief(game) : null;
    const debriefHtml = debrief
      ? `<div class="card edict-card"><b>${esc(debrief.routeLabel)}</b><p>${esc(debrief.detail)}</p><table class="debrief-table"><thead><tr><th>维度</th><th>本局实绩</th><th>另一路线对照</th></tr></thead><tbody>${debrief.rows.map((row) => `<tr><td>${esc(row.metric)}</td><td>${esc(row.actual)}</td><td>${esc(row.alt)}</td></tr>`).join('')}</tbody></table><p class="hint">${esc(debrief.altHint)}</p></div>`
      : '';
    const rating = !debrief ? computeEndingRating(game) : null;
    const ratingHtml = rating
      ? `<div class="card edict-card rating-card"><b>综合评定：${esc(rating.grade)}等 · ${esc(rating.title)}</b><p class="hint">${esc(rating.epitaph)}</p></div>`
      : '';
    const turnsLog = !debrief ? extractKeyTurningPoints(game, 3) : [];
    const turningHtml = turnsLog.length
      ? `<div class="card"><b>本局关键转折</b>${turnsLog
          .map((tp) => `<p class="hint">· 第${tp.year}年${tp.season}：<b>${esc(tp.title)}</b>（${esc(tp.text)}）</p>`)
          .join('')}</div>`
      : '';
    const actionsHtml = game.challengeId
      ? button('重试本挑战', 'retry-challenge', outcome === 'defeat' ? 'primary' : '') +
        button('继续经营', 'close-dialog', outcome === 'defeat' ? '' : 'primary') +
        button('疆域回放', 'open-replay') +
        button('返回书案', 'to-title')
      : game.story
        ? button(debrief ? '换条路线再试石门粮道' : '重开本剧本', 'retry-story', outcome === 'defeat' || debrief ? 'primary' : '') +
          button('继续经营', 'close-dialog', outcome === 'defeat' || debrief ? '' : 'primary') +
          button('疆域回放', 'open-replay') +
          button('返回书案', 'to-title')
        : button('继续经营', 'close-dialog', 'primary') +
          button('疆域回放', 'open-replay') +
          button('按原始开局换国', 'switch-country') +
          button('从当前局势另开沙盒', 'switch-country-current') +
          (game.playstyle === 'quick' ? button('换国/开新局', 'to-title') : '');
    dialog(heading, '<p>' + esc(result) + '</p>' + ratingHtml + debriefHtml + turningHtml + '<div class="actions">' + actionsHtml + '</div>');
  } else if (game.story && storyDecision(game)?.id && storyDecision(game)?.id !== oldDecision) {
    dialog('待批奏议', decisionCard(game), '中书');
  } else if (newlyUnlocked.length) {
    toast(`达成新成就：${newlyUnlocked.map((a) => a.title).join('、')}`);
  }
}

function pause() {
  if (!game) return;
  let older: Game | null = null;
  try {
    older = savedGames().previous;
  } catch {}
  const freeGame = !game.story && !game.challengeId;
  const others = game.world.countries.filter((c) => c.id !== game!.player && game!.world.regions.some((r) => r.owner === c.id));
  const pausedOverrides = others.filter((c) => game!.nations[c.id]?.leader?.difficulty);
  const overrideChipHtml = pausedOverrides
    .map((c) => {
      const d = game!.nations[c.id].leader!.difficulty!;
      return `<span class="setup-chip">${esc(c.name)} · ${esc(difficultyNames[d])}<button type="button" data-do="pause-rm-override-${c.id}" aria-label="清除${esc(c.name)}难度覆写">×</button></span>`;
    })
    .join('');
  const diffSection = freeGame
    ? `<div class="card"><label>全体对手强度（下一规划轮生效）<select id="pause-diff">${opts(Object.entries(difficultyNames), game.aiDifficulty ?? 'normal')}</select></label><div class="actions">${button('应用全局强度', 'apply-pause-diff')}${pausedOverrides.length ? button('清除全部单国覆写', 'clear-pause-overrides') : ''}</div>${others.length ? `<details><summary>单独调整某国 AI 难度（已设 ${pausedOverrides.length} 国）</summary>${overrideChipHtml ? `<div class="actions">${overrideChipHtml}</div>` : ''}<div class="grid"><label>目标国家<select id="pause-override-nation">${opts(others.map((c) => [c.id, c.name]))}</select></label><label>该国强度<select id="pause-override-level">${opts(Object.entries(difficultyNames), game.aiDifficulty ?? 'normal')}</select></label></div><div class="actions">${button('设为该国强度', 'apply-pause-nation-diff')}</div></details>` : ''}</div>`
    : '';
  dialog(
    '暂停推演',
    `<div class="card"><h3>${esc(game.world.countries[game.player].name)}　·　${esc(seasonName(game))}</h3><p>${game.story ? storyTitle(game.story.id) : game.challengeId ? '十二季挑战' : game.playstyle === 'quick' ? '快速征服' : '深度治国'}　${game.modified ? '曾启用修改器' : '常规存档'}</p></div>${diffSection}<div class="actions">${button('继续推演', 'close-dialog', 'primary')}${button('立即保存', 'save')}${button('存档管理', 'save-manager')}${button('疆域回放', 'open-replay')}${button('典章与战绩', 'codex-hall')}${game.challengeId ? button('重试本挑战', 'retry-challenge') : game.story ? button('重开本剧本', 'retry-story') : button('按原始开局换国', 'switch-country')}${button('资源修改器', 'editor')}${button('声音', 'audio-settings')}${button('返回书案', 'to-title')}</div>${older ? `<p class="hint">上一份存档 · ${esc(older.world.countries[older.player].name)}　${esc(seasonName(older))}　${older.modified ? '曾启用修改器' : ''}</p>${button('读取上一份', 'recover')}` : ''}<p class="hint">每次下令与换季会轮换两份本机存档，另可在存档管理中多槽备份与导入导出。</p>`,
  );
}

function editor(setup: boolean) {
  if (setup) {
    draft = initial();
    if (enabled || Object.keys(changes).length) {
      order(draft, { type: 'modifier', enabled: true });
      for (const [k, v] of Object.entries(changes))
        order(draft, { type: 'edit', resource: k as Resource, value: v! });
      order(draft, { type: 'modifier', enabled });
    }
  }
  const g = setup ? draft : game;
  if (!g) return;
  const n = g.nations[g.player];
  dialog(
    '资源修改器',
    `<div class="sides"><b>${g.modifier ? '已开启' : '已关闭'}</b>${button(g.modifier ? '关闭修改器' : '开启修改器', 'flip-editor')}</div><p class="hint">开启会标记存档。关闭后保留已确认的数值。</p>${
      g.modifier
        ? `<div class="grid"><label>资源<select id="res">${opts(Object.entries(names), 'gold')}</select></label><label>操作<select id="op">${opts(
            [
              ['set', '设定为'],
              ['add', '增加'],
              ['sub', '减少'],
            ],
            'set',
          )}</select></label></div><label>数值<input id="val" type="number" min="0" step="1" value="${n.gold}"></label><p id="edit-preview" class="previewline"></p>${button('确认修改', 'apply-edit', 'primary')}`
        : ''
    }`,
  );
  editPreview();
}

function editValue() {
  const g = scene === 'preview' ? draft : game;
  if (!g || !$('res')) return;
  const res = $<HTMLSelectElement>('res').value as Resource,
    old = g.nations[g.player][res],
    val = $<HTMLInputElement>('val').valueAsNumber,
    op = $<HTMLSelectElement>('op').value;
  return {
    res,
    old,
    value: op === 'add' ? old + val : op === 'sub' ? old - val : val,
    valid:
      Number.isSafeInteger(val) &&
      val >= 0 &&
      (() => {
        const nextVal = op === 'add' ? old + val : op === 'sub' ? old - val : val;
        return Number.isSafeInteger(nextVal) && nextVal >= 0 && nextVal <= 999999999;
      })(),
  };
}

function editPreview() {
  const x = editValue();
  if (x)
    $('edit-preview').textContent =
      names[x.res] + '　' + x.old + ' → ' + (x.valid ? x.value : '请输入非负整数');
}

function back() {
  if (modal.open) {
    closeDialog();
    return true;
  }
  if (scene === 'preview') {
    home();
    return true;
  }
  if (scene === 'game') {
    if (targetingArmyId !== null) {
      targetingArmyId = null;
      refresh();
      return true;
    }
    if (draftTarget !== null) {
      draftTarget = null;
      syncDraftOverlay();
      renderDock();
      return true;
    }
    if (tab) {
      tab = '';
      refresh();
      return true;
    }
    if (selected >= 0) {
      selected = -1;
      draftArmyId = null;
      map.highlight(-1);
      map.setDraftOverlay(null);
      renderDock();
      return true;
    }
    pause();
    return true;
  }
  return false;
}

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-do]');
  if (!b) return;
  const id = b.dataset.do!;
  if (id === 'story-choice' && game) {
    if (modal.open) closeDialog();
    perform({ type: 'storyChoice', event: b.dataset.event!, choice: b.dataset.choice! });
    return;
  }
  if (id === 'legend') {
    const viewTips: Record<MapLayer, string> = {
      political: '按各国疆域染色；六阶以上名城带「城印」徽标。',
      terrain: '显示平原/河谷/山地/林野与大河走势，助判防洪与农政。',
      diplomacy: '绿系盟好、赤红交战、橙黄警戒，直观辨明近邻立场。',
      supply: '显示京畿直通粮道与断道孤岛区，判别补给通阻。',
      economy: '按人口、集市与城阶亮暗区分赋税与商路富庶度。',
      stability: '按民心与灾情示警，赤色示动荡或欠收告急。',
    };
    dialog(
      '舆图图例',
      `<p class="hint">当前视图：<b>${esc(layerLabels[mapLayer])}</b> —— ${esc(viewTips[mapLayer])}</p><div class="actions">${button('恢复全图视图', 'fit')}</div><dl class="map-key"><dt>⚑　军团</dt><dd>深绿牌为本国（含可派兵力），诸国各用本色胶囊标出兵力。点选省区查明细。</dd><dt>⇢　城到城路线与合围</dt><dd>绿实线往己方城，红虚线往敌城，蓝点线示合法借道；两路以上各 ≥20% 同抵敌城享 <b>多路合围 +12%</b>，围守削城可拆至多 2 层关城。</dd><dt>⚠　细作与名城朱印</dt><dd>边城细作潜图将于次季示警；升至 6 阶授「太仓/通商/砥柱/书院」名城朱印。</dd><dt>!　粮荒</dt><dd>朱红叹号标出本季存粮与收成不足以支付消耗的省区。</dd><dt>◆　任务</dt><dd>金色菱形标出本章或本挑战关键地标。</dd></dl>`,
      '舆图',
    );
    return;
  }
  if (id.startsWith('filter-')) {
    lookupFilter = id.slice(7);
    lookupPage = 0;
    renderPanel();
    return;
  }
  if (id === 'lookup-next' || id === 'lookup-prev') {
    lookupPage += id === 'lookup-next' ? 1 : -1;
    search(lookupText);
    panel.querySelector('.scroll')?.scrollTo(0, 0);
    return;
  }
  if (id === 'close-dialog') {
    closeDialog();
    return;
  }
  if (id === 'audio-settings') {
    const scaleCard = `<div class="card"><label>界面字号缩放<select data-ui-scale>${opts([['compact', '紧凑（小屏适中）'], ['normal', '标准'], ['large', '放大（高分屏护眼）']], uiScale)}</select></label></div>`;
    dialog('声音与显示', soundControls() + scaleCard);
    return;
  }
  if (id === 'undo' && game) {
    const prev = undoStack.pop();
    if (!prev) {
      toast('暂无可撤销的本季指令');
      return;
    }
    try {
      const restored = JSON.parse(prev) as Game;
      recoverLegacyState(restored);
      game = restored;
      draftTarget = null;
      playCue('undo');
      haptic('light');
      persist();
      refresh();
      toast('已撤销上一步指令');
    } catch {
      toast('撤销快照损坏，未能回退');
    }
    return;
  }
  if (id === 'close-brief') {
    seasonBrief = [];
    clearTimeout(briefTimer);
    refresh();
    return;
  }
  if (id === 'dismiss-guide') {
    dismissGuide();
    refresh();
    return;
  }
  if (id === 'todo-talents') {
    tab = '学府';
    savedTab = '人才';
    refresh();
    return;
  }
  if (id === 'save-manager') {
    openSaveManager();
    return;
  }
  if (id === 'codex-hall') {
    openCodex('codex');
    return;
  }
  if (id.startsWith('codex-tab-')) {
    const sub = id.slice(10) as 'codex' | 'ach' | 'hall';
    openCodex(sub);
    return;
  }
  if (id === 'hall-filter-all' || id === 'hall-filter-victory') {
    hallFilter = id === 'hall-filter-victory' ? 'victory' : 'all';
    openCodex('hall');
    return;
  }
  if (id.startsWith('replay-tab-')) {
    replayTab = id.slice(11) === 'chart' ? 'chart' : 'map';
    openReplay();
    return;
  }
  if (id.startsWith('slot-save-') && game) {
    const sid = id.slice(10);
    try {
      const m = saveToSlot(sid, game);
      playCue('seal');
      haptic('light');
      openSaveManager();
      toast(`已写入：${m.label}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : '写入存档槽位失败');
    }
    return;
  }
  if (id.startsWith('slot-load-')) {
    const sid = id.slice(10);
    const loaded = loadSaveSlot(sid);
    if (!loaded) {
      toast('读取槽位存档失败或档案已损坏');
      return;
    }
    adopt(loaded);
    persist();
    toast(`已读取存档：${loaded.world.countries[loaded.player].name}`);
    return;
  }
  if (id.startsWith('slot-del-')) {
    deleteSaveSlot(id.slice(9));
    openSaveManager();
    toast('已删除该存档槽位');
    return;
  }
  if (id === 'export-save' && game) {
    const json = exportSaveJson(game);
    const filename = `atlas-${game.world.countries[game.player].name}-t${game.turn}.json`;
    if (window.AtlasNative?.exportSave) {
      window.AtlasNative.exportSave(filename, json);
    } else {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('已导出战局存档文件');
    }
    return;
  }
  if (id === 'import-save-file') {
    if (window.AtlasNative?.importSave) {
      window.AtlasNative.importSave();
    } else {
      modal.querySelector<HTMLInputElement>('#import-save-input')?.click();
    }
    return;
  }
  if (id === 'import-save-text') {
    const txt = (modal.querySelector<HTMLTextAreaElement>('#import-json-text')?.value ?? '').trim();
    if (!txt) {
      toast('请先粘贴导出的存档 JSON 文本');
      return;
    }
    try {
      const loaded = importSaveJson(txt);
      adopt(loaded);
      persist();
      toast(`已导入存档：${loaded.world.countries[loaded.player].name}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : '导入失败');
    }
    return;
  }
  if (id === 'full-credits') {
    fetch('./MAP-SOURCES.md')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.text();
      })
      .then((t) => dialog('随包资料与许可', '<pre class="license-text">' + esc(t) + '</pre>'))
      .catch(() => toast('随包资料暂不可读'));
    return;
  }
  if (id === 'credits') {
    dialog('地图来源与许可', sources);
    return;
  }
  if (id === 'home' || id === 'to-title') {
    if (scene === 'game' && !persist()) return;
    home();
    return;
  }
  if (id === 'continue' || id === 'recover') {
    openGame(id === 'recover');
    return;
  }
  if (id === 'home-story') {
    storiesMenu();
    return;
  }
  if (id === 'tutorial-menu') {
    tutorialMenu();
    return;
  }
  if (id.startsWith('challenge-')) {
    const cid = id.slice(10) as ChallengeId;
    closeDialog();
    adopt(createChallenge(cid));
    persist();
    return;
  }
  if (
    id === 'home-random' ||
    id === 'home-preset' ||
    id === 'tutorial' ||
    id.startsWith('story-')
  ) {
    openSetup(
      id === 'tutorial'
        ? 'tutorial'
        : id.startsWith('story-')
          ? (id.slice(6) as StoryId)
          : undefined,
      id === 'home-preset',
    );
    return;
  }
  const syncSetupOpen = () => {
    const d1 = panel.querySelector<HTMLDetailsElement>('[data-setup-box="diff"]');
    const d2 = panel.querySelector<HTMLDetailsElement>('[data-setup-box="dip"]');
    if (d1) setupDiffOpen = d1.open;
    if (d2) setupDipOpen = d2.open;
  };
  if (id === 'set-override') {
    syncSetupOpen();
    setupDiffOpen = true;
    const nid = Number($<HTMLSelectElement>('override-nation')?.value);
    const lvl = $<HTMLSelectElement>('override-level')?.value as Difficulty;
    if (Number.isInteger(nid) && nid !== player) {
      difficultyOverrides[nid] = lvl;
      drawSetup();
      toast('已设 ' + world.countries[nid].name + ' 为 ' + difficultyNames[lvl]);
    }
    return;
  }
  if (id.startsWith('rm-override-')) {
    syncSetupOpen();
    setupDiffOpen = true;
    const nid = Number(id.slice(12));
    delete difficultyOverrides[nid];
    drawSetup();
    toast('已移除 ' + (world.countries[nid]?.name ?? '该国') + ' 单独难度设置');
    return;
  }
  if (id === 'clear-overrides') {
    syncSetupOpen();
    setupDiffOpen = true;
    difficultyOverrides = {};
    drawSetup();
    toast('已清除全部国别难度覆写');
    return;
  }
  if (id === 'set-preset-rel') {
    syncSetupOpen();
    setupDipOpen = true;
    const nid = Number($<HTMLSelectElement>('preset-rel-nation')?.value);
    const rel = $<HTMLSelectElement>('preset-rel-kind')?.value as InitialRelation;
    if (Number.isInteger(nid) && nid !== player && ['alliance', 'trade', 'marriage', 'rival'].includes(rel)) {
      if (rel === 'marriage') {
        for (const [k, v] of Object.entries(initialRelations)) if (v === 'marriage') delete initialRelations[+k];
      }
      initialRelations[nid] = rel;
      drawSetup();
      toast('已预设 ' + world.countries[nid].name + ' 开局关系');
    }
    return;
  }
  if (id.startsWith('rm-rel-')) {
    syncSetupOpen();
    setupDipOpen = true;
    const nid = Number(id.slice(7));
    delete initialRelations[nid];
    drawSetup();
    toast('已移除 ' + (world.countries[nid]?.name ?? '该国') + ' 开局关系预设');
    return;
  }
  if (id === 'clear-preset-rels') {
    syncSetupOpen();
    setupDipOpen = true;
    initialRelations = {};
    drawSetup();
    toast('已清除全部开局关系预设');
    return;
  }
  if (id === 'apply-pause-diff' && game) {
    const lvl = $<HTMLSelectElement>('pause-diff')?.value as Difficulty;
    perform({ type: 'setDifficulty', difficulty: lvl });
    pause();
    return;
  }
  if (id === 'apply-pause-nation-diff' && game) {
    const nid = Number($<HTMLSelectElement>('pause-override-nation')?.value);
    const lvl = $<HTMLSelectElement>('pause-override-level')?.value as Difficulty;
    if (Number.isInteger(nid)) perform({ type: 'setDifficulty', difficulty: lvl, nation: nid });
    pause();
    return;
  }
  if (id.startsWith('pause-rm-override-') && game) {
    const nid = Number(id.slice(18));
    perform({ type: 'setDifficulty', difficulty: game.aiDifficulty ?? 'normal', nation: nid, clear: true });
    pause();
    return;
  }
  if (id === 'clear-pause-overrides' && game) {
    perform({ type: 'setDifficulty', difficulty: game.aiDifficulty ?? 'normal', nation: 'clearAll' });
    pause();
    return;
  }
  if (id === 'start-game') {
    if ($('kind')) {
      const prevKind = kind,
        prevStyle = style,
        prevSize = size,
        prevNations = nations,
        prevRatio = ratio,
        prevSeed = seed;
      readSetup();
      const mapChanged =
        kind !== prevKind ||
        style !== prevStyle ||
        size !== prevSize ||
        nations !== prevNations ||
        ratio !== prevRatio ||
        seed !== prevSeed;
      if (mapChanged) generate();
    } else {
      readSetup();
    }
    begin();
    return;
  }
  if (id === 'random-settings') {
    const roll = (n: number) => rnd() % n;
    seed = rnd();
    kind = 'random';
    size = [32, 80, 160, 320, 480][roll(5)];
    nations = Math.min(size, 2 + roll(31));
    style = roll(2) ? 'continent' : 'islands';
    ratio = [0.3, 0.45, 0.55, 0.7, 0.85][roll(5)];
    disaster = roll(3);
    generate();
    if (!chosenStory && playstyle === 'quick') {
      for (let tries = 0; tries < 16 && !isValidQuickOpening(world, player); tries++) {
        seed = rnd();
        generate();
      }
    }
    return;
  }
  if (id === 'apply-map' || id === 'reroll') {
    readSetup();
    if (id === 'reroll') {
      seed = rnd();
      generate();
      if (!chosenStory && playstyle === 'quick') {
        for (let tries = 0; tries < 16 && !isValidQuickOpening(world, player); tries++) {
          seed = rnd();
          generate();
        }
      }
      return;
    }
    generate();
    return;
  }
  if (id === 'copy-seed') {
    const val = String(world.seed);
    if (navigator.clipboard?.writeText)
      navigator.clipboard.writeText(val).then(
        () => toast('已复制种子 ' + val),
        () => toast('世界种子 ' + val),
      );
    else toast('世界种子 ' + val);
    return;
  }
  if (id === 'layer') {
    mapLayer = mapLayer === 'terrain' ? 'political' : 'terrain';
    map.setLayer(mapLayer);
    scene === 'preview' ? drawSetup() : refresh();
    return;
  }
  if (id === 'fit') {
    map.reset();
    return;
  }
  if (id.startsWith('zoom-')) {
    map.zoom(id === 'zoom-in' ? 1.4 : 1 / 1.4);
    return;
  }
  if (id.startsWith('accept-') || id.startsWith('reject-')) {
    perform({
      type: 'answer',
      offer: Number(id.split('-')[1]),
      accept: id.startsWith('accept-'),
    });
    return;
  }
  if (id === 'pause') {
    pause();
    return;
  }
  if (id === 'save') {
    if (persist()) toast('已保存本季进度');
    return;
  }
  if (id === 'next-turn') {
    next();
    return;
  }
  if (id === 'close-panel') {
    tab = '';
    refresh();
    return;
  }
  if (id === 'close-dock') {
    selected = -1;
    draftTarget = null;
    draftArmyId = null;
    map.highlight(-1);
    map.setDraftOverlay(null);
    renderDock();
    return;
  }
  if (id === 'clear-draft') {
    draftTarget = null;
    syncDraftOverlay();
    renderDock();
    return;
  }
  if (id.startsWith('draft-pct-')) {
    draftAmount = Number(id.slice(10));
    syncDraftOverlay();
    renderDock();
    return;
  }
  if (id === 'confirm-dispatch' && game && selected >= 0 && draftTarget !== null) {
    const army = currentStationaryArmy(game, selected);
    if (army) {
      const target = draftTarget;
      const amt = Math.max(1, Math.min(army.troops, draftAmount || army.troops));
      const snap = JSON.stringify(game);
      const res = order(game, {
        type: 'dispatch',
        army: army.id,
        target,
        amount: amt,
        confirmHostile: true,
      });
      if (res.ok) {
        undoStack.push(snap);
        if (undoStack.length > 12) undoStack.shift();
        playCue('seal');
        haptic('light');
        draftTarget = null;
        persist();
        refresh();
      } else {
        playCue('error');
      }
      toast(res.message);
    }
    return;
  }
  if (id.startsWith('pick-army-')) {
    draftArmyId = Number(id.slice(10));
    syncDraftOverlay();
    renderDock();
    return;
  }
  if (id.startsWith('cancel-pending-')) {
    perform({ type: 'cancelOrder', army: Number(id.slice(15)) });
    return;
  }
  if (id.startsWith('edit-pending-') && game) {
    const aid = Number(id.slice(13));
    const a = game.nations[game.player].armies.find((x) => x.id === aid);
    if (!a || a.target === null) return;
    const g = game;
    const orig = g.nations[g.player].armies
      .filter((x) => x.region === a.region && x.target === null)
      .reduce((s, x) => s + x.troops, a.troops);
    const tOpts = g.world.regions[a.region].neighbors.map((nid) => {
      const rr = g.world.regions[nid];
      return [nid, `${rr.name}（${g.world.countries[rr.owner].name}）`] as const;
    });
    if (!tOpts.some(([tid]) => tid === a.target)) {
      const cur = g.world.regions[a.target];
      tOpts.unshift([a.target, `${cur.name}（${g.world.countries[cur.owner].name}）`] as const);
    }
    dialog(
      `改令 · 第 ${a.id + 1} 军`,
      `<div class="card"><label>目的省区<select id="edit-ord-target">${opts(tOpts, a.target)}</select></label><label>派兵人数（上限 ${orig}）<input id="edit-ord-amount" type="number" min="1" max="${orig}" step="1" value="${a.troops}"></label><div class="actions">${button('确认改令', 'confirm-edit-pending-' + a.id, 'primary')}${button('取消', 'close-dialog')}</div></div>`,
      '城到城改令',
    );
    return;
  }
  if (id.startsWith('confirm-edit-pending-') && game) {
    const aid = Number(id.slice(21));
    const tgt = Number($<HTMLSelectElement>('edit-ord-target')?.value);
    const amt = Number($<HTMLInputElement>('edit-ord-amount')?.value);
    closeDialog();
    perform({ type: 'modifyOrder', army: aid, target: tgt, amount: amt });
    return;
  }
  if (id.startsWith('demob-army-') && game) {
    const aid = Number(id.slice(11));
    const a = game.nations[game.player].armies.find((x) => x.id === aid);
    if (a) perform({ type: 'demobilize', army: aid, amount: Math.min(20, a.troops) });
    return;
  }
  if (id.startsWith('siege-city-') && game) {
    const rid = Number(id.slice(11));
    const cand = game.nations[game.player].armies
      .filter((a) => a.troops > 0 && a.target === null && game!.world.regions[a.region]?.neighbors.includes(rid))
      .sort((a, b) => b.troops - a.troops)[0];
    if (cand) perform({ type: 'siege', army: cand.id, target: rid });
    return;
  }
  if (id.startsWith('pick-ambition-') && game) {
    perform({ type: 'pickAmbition', id: id.slice(14) });
    return;
  }
  if (id.startsWith('crisis-reinforce-') && game) {
    const targetRid = Number(id.slice(17));
    const candidates = game.nations[game.player].armies
      .filter((a) => a.troops > 0 && a.target === null && a.region !== targetRid)
      .map((a) => ({ a, check: previewCombat(game!, game!.player, a.id, targetRid, a.troops) }))
      .filter((item) => item.check.route.length >= 2)
      .sort((x, y) => x.check.eta - y.check.eta || y.a.troops - x.a.troops);
    if (!candidates.length) {
      toast('尚无他城可达驻军可调，可在当地募兵或遣使议和');
      return;
    }
    const picked = candidates[0].a;
    selected = picked.region;
    draftArmyId = picked.id;
    draftTarget = targetRid;
    draftAmount = Math.max(1, Math.min(picked.troops, Math.ceil(picked.troops * 0.5)));
    map.highlight(selected);
    syncDraftOverlay();
    renderDock();
    return;
  }
  if (id === 'open-replay') {
    openReplay();
    return;
  }
  if (id === 'retry-challenge' && game?.challengeId) {
    const cid = game.challengeId;
    const s = game.world.seed;
    closeDialog();
    adopt(createChallenge(cid, s));
    persist();
    toast('已同种子重开本挑战');
    return;
  }
  if (id === 'retry-story' && game?.story) {
    const st = game.story;
    const freshWorld = generateWorld(game.world.options);
    const fresh = createGame(freshWorld, {
      player: game.player,
      story: st.id,
      adapted: st.adapted,
      disaster: game.disasterRate,
      playstyle: 'story',
      aiDifficulty: game.aiDifficulty ?? 'normal',
    });
    closeDialog();
    adopt(fresh);
    persist();
    toast(`已重开剧本「${storyTitle(st.id)}」`);
    return;
  }
  if (id === 'switch-country') {
    openSwitchCountry();
    return;
  }
  if (id === 'switch-country-current') {
    openSwitchCountryCurrent();
    return;
  }
  if (id === 'confirm-switch-country' && game) {
    const newPid = Number($<HTMLSelectElement>('switch-country-id')?.value);
    const freshWorld = generateWorld(game.world.options);
    if (Number.isInteger(newPid) && freshWorld.countries[newPid]) {
      player = newPid;
      const fresh = createGame(freshWorld, {
        player: newPid,
        victory: game.mode,
        disaster: game.disasterRate,
        playstyle: game.playstyle === 'quick' ? 'quick' : 'deep',
        aiDifficulty: game.aiDifficulty ?? 'normal',
      });
      adopt(fresh);
      persist();
      toast(`已按原始开局换乘「${fresh.world.countries[newPid].name}」重新推演`);
    }
    return;
  }
  if (id === 'confirm-switch-country-current' && game) {
    const newPid = Number($<HTMLSelectElement>('switch-country-current-id')?.value);
    if (Number.isInteger(newPid) && game.world.countries[newPid]) {
      const currentWorld: World = JSON.parse(JSON.stringify(game.world));
      const ownedReg = currentWorld.regions.find((r) => r.owner === newPid);
      if (ownedReg) {
        if (currentWorld.regions[currentWorld.countries[newPid].capital]?.owner !== newPid) {
          currentWorld.countries[newPid].capital = ownedReg.id;
        }
        player = newPid;
        const fresh = createGame(currentWorld, {
          player: newPid,
          victory: 'sandbox',
          disaster: game.disasterRate,
          playstyle: 'deep',
          aiDifficulty: game.aiDifficulty ?? 'normal',
        });
        adopt(fresh);
        persist();
        toast(`已从当前疆界接管「${fresh.world.countries[newPid].name}」开启沙盒`);
      }
    }
    return;
  }
  if (id.startsWith('pick-exact-')) {
    const rid = Number(id.slice(11));
    closeDialog();
    selectRegionResolved(rid);
    return;
  }
  if (id.startsWith('open-diplomacy-')) {
    const pid = Number(id.slice(15));
    savedDispatchContext = { selected, draftTarget, draftAmount };
    openDiplomacyCard(pid, selected >= 0 ? selected : undefined);
    return;
  }
  if (id.startsWith('dip-treaty-') && game) {
    const parts = id.split('-');
    const partner = Number(parts[2]),
      kindVal = parts[3] as Pact;
    const against = kindVal === 'coalition' ? coalitionTargets(game, game.player)[0]?.nation : undefined;
    closeDialog();
    perform({ type: 'treaty', partner, kind: kindVal, ...(against !== undefined ? { against } : {}) });
    return;
  }
  if (id.startsWith('dip-counter-') && game) {
    const parts = id.split('-');
    const partner = Number(parts[2]),
      kindVal = parts[3] as Pact,
      indemnity = Number(parts[4]);
    const against = kindVal === 'coalition' ? coalitionTargets(game, game.player)[0]?.nation : undefined;
    closeDialog();
    perform({ type: 'treaty', partner, kind: kindVal, indemnity, ...(against !== undefined ? { against } : {}) });
    return;
  }
  if (id.startsWith('dip-dissolve-')) {
    const partner = Number(id.slice(13));
    closeDialog();
    perform({ type: 'dissolveAlliance', partner });
    return;
  }
  if (id.startsWith('dip-subsidy-')) {
    const partner = Number(id.slice(12));
    closeDialog();
    perform({ type: 'subsidy', partner, amount: 20, seasons: 4 });
    return;
  }
  if (id.startsWith('quick-counter-')) {
    const rid = Number(id.slice(14));
    perform({ type: 'counterSubvert', region: rid });
    return;
  }
  if (id.startsWith('dip-gift-')) {
    const partner = Number(id.slice(9));
    closeDialog();
    perform({ type: 'gift', partner, resource: 'gold', amount: 25 });
    return;
  }
  if (id.startsWith('dip-break-')) {
    const partner = Number(id.slice(10));
    closeDialog();
    perform({ type: 'breakPact', partner });
    return;
  }
  if (id.startsWith('dip-declare-')) {
    const partner = Number(id.slice(12));
    closeDialog();
    perform({ type: 'declare', partner });
    return;
  }
  if (id.startsWith('dip-attack-') && game) {
    const parts = id.split('-');
    const target = Number(parts[3]);
    savedDispatchContext = null;
    closeDialog();
    const army = selected >= 0 ? currentStationaryArmy(game, selected) : null;
    if (army) {
      draftArmyId = army.id;
      draftTarget = target;
      draftAmount = Math.max(1, Math.min(army.troops, Math.ceil(army.troops * 0.5)));
      const snap = JSON.stringify(game);
      const res = order(game, {
        type: 'dispatch',
        army: army.id,
        target,
        amount: draftAmount,
        confirmHostile: true,
      });
      if (res.ok) {
        undoStack.push(snap);
        if (undoStack.length > 12) undoStack.shift();
        playCue('seal');
        haptic('light');
        draftTarget = null;
        persist();
        refresh();
      } else {
        playCue('error');
      }
      toast(res.message);
    }
    return;
  }
  if (id.startsWith('revoke-retention-')) {
    perform({ type: 'frontierRetention', region: Number(id.slice(17)), grant: false });
    return;
  }
  if (id.startsWith('tab-')) {
    const v = id.slice(4);
    tab = tab === v ? '' : v;
    refresh();
    return;
  }
  if (id.startsWith('section-')) {
    savedTab = id.slice(8) as GovernmentSection;
    renderPanel();
    return;
  }
  if (id.startsWith('loc-')) {
    locate(+id.slice(4));
    return;
  }
  if (id === 'go-local' || id === 'go-diplomacy' || id === 'go-trade') {
    tab = id === 'go-local' ? '政务' : '外交';
    savedTab = id === 'go-local' ? '工程' : id === 'go-trade' ? '贸易' : '条约';
    refresh();
    return;
  }
  if (id === 'quick-relief' && selected >= 0) {
    perform({ type: 'relief', regions: [selected] });
    return;
  }
  if (id === 'quick-recruit' && selected >= 0) {
    perform({ type: 'recruit', region: selected, amount: 40 });
    return;
  }
  if (id === 'quick-recruit80' && selected >= 0) {
    perform({ type: 'recruit', region: selected, amount: 80 });
    return;
  }
  if (id.startsWith('quick-build-') && game) {
    const parts = id.slice(12).split('-');
    const building = parts[0] as Building,
      rid = Number(parts[1]);
    if (Number.isInteger(rid)) perform({ type: 'build', region: rid, building });
    return;
  }
  if (id.startsWith('quick-upgrade-') && game) {
    const rid = Number(id.slice(14));
    const chk = checkCityUpgrade(game, game.player, rid);
    if (chk.nextTier === 6) {
      selected = rid;
      tab = '政务';
      savedTab = '工程';
      refresh();
      toast('请在工程页选择四方名城城印后升阶');
    } else {
      perform({ type: 'upgradeCity', region: rid });
    }
    return;
  }
  if ((id === 'quick-transfer-to' || id === 'quick-transfer-from') && selected >= 0) {
    transferPreset = id === 'quick-transfer-to' ? { to: selected } : { from: selected };
    tab = '政务';
    savedTab = '赈济';
    refresh();
    return;
  }
  if (id.startsWith('target-army-')) {
    targetingArmyId = Number(id.slice(12));
    tab = '';
    refresh();
    toast('请点击地图上的目标省区');
    return;
  }
  if (id.startsWith('defend-army-')) {
    perform({ type: 'defend', army: Number(id.slice(12)) });
    return;
  }
  if (id === 'cancel-targeting') {
    targetingArmyId = null;
    closeDialog();
    refresh();
    return;
  }
  if (id === 'confirm-march') {
    const army = Number(b.dataset.army),
      target = Number(b.dataset.target);
    targetingArmyId = null;
    closeDialog();
    perform({ type: 'move', army, target });
    return;
  }
  if (id === 'editor' || id === 'setup-editor') {
    editor(scene === 'preview');
    return;
  }
  if (id === 'flip-editor') {
    const setup = scene === 'preview',
      g = setup ? draft : game;
    if (!g) return;
    order(g, { type: 'modifier', enabled: !g.modifier });
    if (setup) {
      enabled = g.modifier;
      wasEnabled = wasEnabled || enabled;
      drawSetup();
    } else {
      persist();
      refresh();
    }
    editor(setup);
    return;
  }
  if (id === 'apply-edit') {
    const setup = scene === 'preview',
      g = setup ? draft : game,
      x = editValue();
    if (!g || !x) return;
    if (!x.valid) {
      toast('请输入非负整数');
      return;
    }
    const result = order(g, { type: 'edit', resource: x.res, value: x.value });
    if (result.ok) {
      if (setup) changes[x.res] = x.value;
      else {
        persist();
        refresh();
      }
      editPreview();
    }
    const p = $('edit-preview');
    if (p) p.textContent = result.message + '　' + x.old + ' → ' + (result.ok ? x.value : x.old);
    return;
  }
});

document.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (scene === 'preview' && t.id === 'kind')
    panel.querySelectorAll<HTMLElement>('[data-random-only]').forEach((el) => (el.hidden = t.value !== 'random'));
  if (scene === 'preview' && t.id === 'playstyle') {
    playstyle = t.value as Playstyle;
    if (playstyle === 'quick' && mode === 'score') mode = 'unity';
    drawSetup();
  }
  if (scene === 'preview' && t.id === 'ai-difficulty') {
    aiDifficulty = t.value as Difficulty;
  }
  if (scene === 'preview' && t.id === 'adapt') {
    adapted = t.value === 'true';
    player = 0;
    generate();
  }
  if (t.id === 'country') {
    player = +t.value;
    map.highlight(world.countries[player].capital);
    drawSetup();
  }
  if (t.id === 'disaster') disaster = +t.value;
  if (t.id === 'win') mode = t.value as Options['victory'];
  if (t.id === 'map-layer') {
    mapLayer = t.value as MapLayer;
    map.setLayer(mapLayer);
    refresh();
  }
  if (t.id === 'res' && $('val')) {
    const g = scene === 'preview' ? draft : game;
    if (g) $<HTMLInputElement>('val').value = String(g.nations[g.player][t.value as Resource]);
  }
  if (t.hasAttribute('data-ui-scale')) {
    const v = t.value === 'compact' || t.value === 'large' ? t.value : 'normal';
    applyUiScale(v);
  }
  if (t.id === 'import-save-input' && t.files?.[0]) {
    t.files[0]
      .text()
      .then((txt) => {
        const loaded = importSaveJson(txt);
        adopt(loaded);
        persist();
        toast(`已导入存档：${loaded.world.countries[loaded.player].name}`);
      })
      .catch((err) => toast(err instanceof Error ? err.message : '存档读取失败'));
    t.value = '';
  }
  editPreview();
});

document.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === 'lookup') {
    lookupText = t.value;
    lookupPage = 0;
    search(lookupText);
  }
  if (t.id === 'draft-slider' && game && selected >= 0 && draftTarget !== null) {
    draftAmount = Number(t.value);
    const army = currentStationaryArmy(game, selected);
    if (army) {
      const amt = Math.max(1, Math.min(army.troops, draftAmount));
      const h3 = dock.querySelector('h3');
      if (h3) h3.textContent = `出征 ${amt} / 留守 ${army.troops - amt} 人`;
      const combat = previewCombat(game, game.player, army.id, draftTarget, amt);
      const pv = dock.querySelector('.dispatch-bar .previewline');
      if (pv) {
        pv.innerHTML = `<b>${esc(combat.verdict)}</b> · ${combat.eta} 季 · 粮耗 ${combat.rationPerSeason}/季（共${combat.totalRation}）｜${esc(combat.primaryReason)}<br><small>${esc(combat.generalNote)}${combat.syncNote ? ' · ' + esc(combat.syncNote) : ''}</small>`;
      }
      const btn = dock.querySelector<HTMLButtonElement>('[data-do="confirm-dispatch"]');
      const dp = previewOrder(game, { type: 'dispatch', army: army.id, target: draftTarget, amount: amt, confirmHostile: true });
      if (btn) btn.disabled = !dp.ok;
    }
    syncDraftOverlay();
  }
  if (t.dataset.dockStance !== undefined && game) {
    perform({
      type: 'setProvinceStance',
      regions: [Number(t.dataset.dockStance)],
      stance: t.value as ProvinceStance,
    });
  }
  if (['op', 'res', 'val'].includes(t.id)) editPreview();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.open && back()) e.preventDefault();
});

window.addEventListener('atlas-back', (e) => {
  if (back()) e.preventDefault();
});

window.addEventListener('atlas-save-imported', (e) => {
  const raw = (e as CustomEvent<string>).detail;
  if (!raw) return;
  try {
    const loaded = importSaveJson(raw);
    adopt(loaded);
    persist();
    toast(`已导入存档：${loaded.world.countries[loaded.player].name}`);
  } catch (err) {
    toast(err instanceof Error ? err.message : '导入存档失败');
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && scene === 'game') persist();
});

home();
