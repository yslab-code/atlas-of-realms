// Out-of-game persistence: Hall of Fame, Achievements, first-season guide state, and in-game Codex.
import { cityTierName, classifyOutcome, isPlayerVictory, seat, seasonName, type EndingOutcome, type Game } from './rules.js';

export interface HallEntry {
  id: string;
  nation: string;
  mode: string;
  ending: string;
  outcome?: EndingOutcome;
  turn: number;
  seasonLabel: string;
  regions: number;
  owned: number;
  difficulty: string;
  recordedAt: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  badge: string;
}

export interface ChallengeBestRecord {
  turns: number;
  grade: string;
  recordedAt: string;
}

export interface MetaStore {
  hall: HallEntry[];
  achievements: Record<string, string>;
  guideDismissed: boolean;
  challengeBest?: Record<string, ChallengeBestRecord>;
  completedSeasonRecords?: true;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const metaKey = 'atlas.meta.v1';

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'first_win', title: '初定天下', desc: '在任意模式达成一次胜利或剧本终章', badge: '鼎' },
  { id: 'trade_king', title: '商贯四海', desc: '商贸胜利或单局积累 600 金以上国库', badge: '商' },
  { id: 'flood_master', title: '治水安澜', desc: '水利科技达到 4 级且境内修筑 3 座堤防', badge: '水' },
  { id: 'grand_city', title: '大城名都', desc: '将任意本国城池升阶至最高「名城」并获授城印', badge: '印' },
  { id: 'bloodless', title: '不战而屈', desc: '拥有至少 1 个附庸国或连续 3 条现役盟约', badge: '盟' },
  { id: 'reformer', title: '变法图强', desc: '同时切换国策并承行朝廷国诏令政局跃升', badge: '法' },
  { id: 'coalition', title: '纵横捭阖', desc: '成功签署合纵约或完成一次境外离间/策反', badge: '纵' },
  { id: 'hard_win', title: '高难破局', desc: '在「困难」或「极难」强度下赢得一局自由推演', badge: '雄' },
  { id: 'grand_map', title: '四百八十州', desc: '在 320 区及以上大版图推演至第 5 年以上', badge: '舆' },
  { id: 'story_clear', title: '史卷终章', desc: '通关任意一部历史/平行故事剧本', badge: '史' },
  { id: 'pop_boom', title: '人丁兴旺', desc: '本国实控总人口突破 10,000 人', badge: '民' },
  { id: 'tech_master', title: '格物致知', desc: '农桑/水利/军备/工商业任两线科技达到 5 级', badge: '学' },
  { id: 'peaceful_rise', title: '和气致祥', desc: '未曾主动宣战而赢取一局自由推演胜利', badge: '和' },
  { id: 'famine_broker', title: '救荒奇货', desc: '在灾荒高价期或断粮警报中经商路交割粮食', badge: '谷' },
  { id: 'siege_breaker', title: '解围名将', desc: '阵前击破围城/牵制敌军，扭转战局', badge: '解' },
  { id: 'challenge_master', title: '十二季百战通', desc: '通关至少 4 项十二季战役挑战并留名战绩', badge: '挑' },
];

export const CODEX_SECTIONS: readonly { title: string; items: readonly [string, string][] }[] = [
  {
    title: '七阶城池与升阶',
    items: [
      ['递进路线', '村落 → 村镇 → 县城 → 重镇 → 府城 → 都会 → 名城，须逐级营造不可跨阶。'],
      ['解锁门槛', '村镇解锁农庄 1 级；县城解锁兵营 1 级与官作姿态；重镇解锁行人馆 1 级；府城自动统筹大区余粮；都会可请迁都；名城获授四大永久城印之一。'],
      ['四大城印', '「粮济四方」驿站邻拨上限 +4、「百货通衢」实交商约季增 2 金、「边关柱石」固守额外 +5 城防、「文教之乡」助育才学席进度 +1。'],
    ],
  },
  {
    title: '九类工程与地方姿态',
    items: [
      ['基础六工', '粮仓扩仓容、堤防拦上游洪峰、学校提研究育才、市场增金与物资、关城加城防、驿站联通邻省自动调粮。'],
      ['三类进阶', '农庄按级提升 +8% 产粮基数；兵营每级减征兵金耗 8%；行人馆防策反 +6 并提升外派接触成功率。'],
      ['地方姿态', '「劝农」需农庄 ≥1 级，大幅增收与人口；「官作」需市场 ≥1 级，以余粮炼制稀缺物资；「备荒」增仓容 40 且减灾 25%。'],
    ],
  },
  {
    title: '四季国策与朝廷国诏',
    items: [
      ['四大国策', '军制（常备/轮戍/全民征兵）、取士（荐举/科举/军功）、商贸（自由/保粮/重商）、边疆（直辖/羁縻/军屯），依战和与存粮实时调整。'],
      ['税率与民心', '0 级免税养民心人口；1 级平税稳健发展；2~3 级重税增金但压制民心与人口成长。省内特例可覆盖大区与全国方针。'],
      ['跨季国诏', '朝议大变法、丰年休养等诏令跨季生效 4~6 季，直接作用于全国收成、战力、税入与研究进度。'],
    ],
  },
  {
    title: '外交、谋略与胜负条件',
    items: [
      ['深度外交', '通商、通行、结盟、和亲、合纵制强、附庸纳贡及最后通牒施压。撕毁现约将损国家信誉并波及贸易路线。'],
      ['秘使谍战', '外派离间可大幅压低两邻国交情；策反非首府边城需 3 季（第 2 季守方将获细作预警，可及时「查访反制」）。'],
      ['粮道补给', '军团优先走国都连通的本国/通行粮道取国粮；粮道中断时就地从驻地粮仓取粮，断粮将导致战力折损。'],
    ],
  },
];

function defaultStore(): Store | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readMeta(store = defaultStore()): MetaStore {
  const empty: MetaStore = { hall: [], achievements: {}, guideDismissed: false, completedSeasonRecords: true };
  if (!store) return empty;
  try {
    const raw = store.getItem(metaKey);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<MetaStore>;
    const best = parsed.challengeBest ?? {};
    if (!parsed.completedSeasonRecords) {
      // Earlier records used the turn counter after it advanced to the next season.
      for (const record of Object.values(best)) {
        if (record && Number.isSafeInteger(record.turns)) record.turns = Math.max(1, record.turns - 1);
      }
    }
    return {
      completedSeasonRecords: true,
      hall: Array.isArray(parsed.hall) ? parsed.hall.slice(0, 30) : [],
      achievements:
        parsed.achievements && typeof parsed.achievements === 'object' && !Array.isArray(parsed.achievements)
          ? parsed.achievements
          : {},
      guideDismissed: Boolean(parsed.guideDismissed),
      challengeBest:
        parsed.challengeBest && typeof parsed.challengeBest === 'object' && !Array.isArray(parsed.challengeBest)
          ? parsed.challengeBest
          : {},
    };
  } catch {
    return empty;
  }
}

function writeMeta(meta: MetaStore, store = defaultStore()) {
  if (!store) return;
  try {
    store.setItem(metaKey, JSON.stringify(meta));
  } catch {}
}

export function isGuideDismissed(store = defaultStore()): boolean {
  return readMeta(store).guideDismissed;
}

export function dismissGuide(store = defaultStore()) {
  const meta = readMeta(store);
  if (meta.guideDismissed) return;
  meta.guideDismissed = true;
  writeMeta(meta, store);
}

export function evaluateAchievements(g: Game, store = defaultStore()): AchievementDef[] {
  const meta = readMeta(store);
  const unlockIds: string[] = [];
  const p = g.player;
  const pn = g.nations[p];
  if (!pn) return [];
  const land = g.world.regions.filter((r) => r.owner === p);
  const pop = land.reduce((s, r) => s + (g.provinces[r.id]?.population ?? 0), 0);
  const levees = land.reduce((s, r) => s + (g.provinces[r.id]?.buildings.levee ?? 0), 0);
  const hasGrand = land.some((r) => (g.provinces[r.id]?.cityTier ?? 0) >= 6 && g.provinces[r.id]?.citySeal);
  const treaties = g.treaties.filter((t) => t.a === p || t.b === p);
  const hasWon = isPlayerVictory(g);
  const diff = g.aiDifficulty ?? 'normal';

  const checks: [string, boolean][] = [
    ['first_win', hasWon],
    ['trade_king', (hasWon && g.mode === 'trade') || pn.gold >= 600],
    ['flood_master', pn.tech[1] >= 4 && levees >= 3],
    ['grand_city', hasGrand],
    ['bloodless', treaties.some((t) => t.kind === 'vassal' && t.lord === p) || treaties.filter((t) => t.kind === 'alliance').length >= 3],
    ['reformer', Boolean(pn.edicts?.length && pn.policies && Object.keys(pn.policies).length > 0)],
    ['coalition', treaties.some((t) => t.kind === 'coalition') || Boolean(g.chronicleLog?.some((c) => c.title.includes('策反') || c.title.includes('离间')))],
    ['hard_win', hasWon && !g.story && !g.challengeId && (diff === 'hard' || diff === 'expert')],
    ['grand_map', g.world.regions.length >= 320 && g.turn >= 20],
    ['story_clear', Boolean(g.story && hasWon)],
    ['pop_boom', pop >= 10000],
    ['tech_master', pn.tech.filter((lv) => lv >= 5).length >= 2],
    ['peaceful_rise', hasWon && !g.story && !g.challengeId && (g.feats?.declaredWars ?? 0) === 0],
    ['famine_broker', (g.feats?.famineBroker ?? 0) >= 1],
    ['siege_breaker', (g.feats?.siegeBreaker ?? 0) >= 1],
    ['challenge_master', Object.keys(meta.challengeBest ?? {}).length >= 4],
  ];

  const now = new Date().toISOString();
  for (const [id, ok] of checks) {
    if (ok && !meta.achievements[id]) {
      meta.achievements[id] = now;
      unlockIds.push(id);
    }
  }
  if (unlockIds.length) writeMeta(meta, store);
  return ACHIEVEMENTS.filter((a) => unlockIds.includes(a.id));
}

export function recordChallengeBest(g: Game, grade: string, store = defaultStore()) {
  if (!g.challengeId || g.modified || !isPlayerVictory(g)) return;
  const meta = readMeta(store);
  const best = (meta.challengeBest ??= {});
  const cur = best[g.challengeId];
  const turns = Math.max(1, g.turn - 1);
  if (!cur || turns < cur.turns) {
    best[g.challengeId] = { turns, grade, recordedAt: new Date().toISOString() };
    writeMeta(meta, store);
  }
}

export function recordVictoryHall(g: Game, ending: string, store = defaultStore()) {
  const meta = readMeta(store);
  const key = `${g.world.seed}-${g.player}-${g.turn}-${ending.slice(0, 16)}`;
  if (meta.hall.some((h) => h.id === key)) return;
  const entry: HallEntry = {
    id: key,
    nation: g.world.countries[g.player]?.name ?? '未知国',
    mode: g.story ? '故事剧本' : g.challengeId ? '战役挑战' : g.playstyle === 'quick' ? '快速征服' : '深度治国',
    ending,
    outcome: classifyOutcome(g) ?? 'victory',
    turn: g.turn,
    seasonLabel: seasonName(g),
    regions: g.world.regions.length,
    owned: g.world.regions.filter((r) => r.owner === g.player).length,
    difficulty: g.aiDifficulty ?? 'normal',
    recordedAt: new Date().toISOString(),
  };
  meta.hall = [entry, ...meta.hall].slice(0, 30);
  writeMeta(meta, store);
}

export function summaryForCodexTier(g: Game, regionId: number) {
  return seat(g, g.player) >= 0 ? cityTierName(g, regionId) : '村落';
}
