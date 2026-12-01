// Orders from the government systems are previewed and committed through the rules API.
import {
  atWar,
  checkCityUpgrade,
  CITY_SEALS,
  CITY_TIERS,
  cityTierName,
  coalitionTargets,
  difficultyNames,
  effectiveDifficulty,
  ensureLeaders,
  leaderIntentSummary,
  legionKindDesc,
  legionKindNames,
  nationStage,
  previewBuildingImpact,
  previewOrder,
  provinceFood,
  researchItems,
  researchEffects,
  seat,
  tradeUnitPrice,
  traitDescription,
  treatyNames,
  diplomaticStatus,
  personality,
  provinceStanceNames,
  reputation,
  researchForecast,
  tradeRoute,
  type Game,
  type Action,
  type LegionKind,
  type NationPolicies,
  type Pact,
  type Building,
  type CitySeal,
  type Focus,
  type ProvinceStance,
  type Resource,
} from './rules.js';
import { analyzeDiplomacy, diplomaticProfile, warScore } from './diplomacy.js';
import { activeStoryLandmarks } from './stories.js';
import { talentRoster } from './portraits.js';
import { esc, opts } from './ui-parts.js';
export type GovernmentSection =
  | '治理'
  | '国策'
  | '工程'
  | '赈济'
  | '条约'
  | '谋略'
  | '贸易'
  | '军团'
  | '科技'
  | '人才';
type Pair = readonly [string | number, string];
const select = (
  label: string,
  key: string,
  list: Pair[],
  val?: string | number,
) => `<label>${label}<select name="${key}">${opts(list, val)}</select></label>`;
const number = (
  label: string,
  key: string,
  val: number,
  min: number,
  max?: number,
) =>
  `<label>${label}<input type="number" step="1" name="${key}" value="${val}" min="${min}" ${max === undefined ? '' : 'max="' + max + '"'}></label>`;
const form = (heading: string, body: string, id: string, submit = '确认下令') =>
  `<form data-form="${id}" class="card"><h3>${heading}</h3>${body}<p class="previewline" aria-live="polite"></p><button type="submit" class="primary">${submit}</button></form>`;
const levels: Pair[] = [
  [0, '0 级'],
  [1, '1 级'],
  [2, '2 级'],
  [3, '3 级'],
];
const construction: Record<Building, string> = {
  warehouse: '粮仓（+70~90仓容，45金18物）',
  school: '学校（+1研究与育才，45金18物）',
  market: '市场（增税与物资产出，45金18物）',
  levee: '堤防（拦洪峰保河田，45金18物）',
  fort: '关城（守城+12，守军+8%，35金45物）',
  post: '驿站（+1金+25仓容，邻省余粮调拨，30金35物）',
  farm: '农庄（产粮基数 +8%/级，35金20物，村镇起）',
  barracks: '兵营（募兵省金 8%/级，40金30物，县城起）',
  embassy: '行人馆（反策反+6，接触+4，40金20物，重镇起）',
};
const focuses: Record<Focus, string> = {
  civil: '民政',
  science: '学术',
  military: '军务',
};

export function renderGovernment(
  host: HTMLElement,
  g: Game,
  section: GovernmentSection,
  selected: number,
  run: (a: Action) => void,
  locate: (id: number) => void,
  inspectTalent: (id: number) => void,
  pickTarget?: (armyId: number) => void,
  transferPreset?: { from?: number; to?: number },
) {
  ensureLeaders(g);
  const n = g.nations[g.player],
    regions = g.world.regions,
    countries = g.world.countries,
    own = regions.filter((r) => r.owner === g.player),
    mine = own.map((r) => [r.id, r.name] as Pair),
    all = regions.map(
      (r) => [r.id, countries[r.owner].name + ' · ' + r.name] as Pair,
    ),
    foreign = countries
      .filter((c) => c.id !== g.player && regions.some((r) => r.owner === c.id))
      .map((c) => [c.id, c.name] as Pair);
  const local = own.some((r) => r.id === selected) ? selected : own[0]?.id;
  const partner =
    selected >= 0 && regions[selected]?.owner !== g.player
      ? regions[selected].owner
      : foreign[0]?.[0];
  const armyList = n.armies.map(
    (a) =>
      [
        a.id,
        '第 ' +
          (a.id + 1) +
          ' 军 · ' +
          a.troops +
          ' 人 · ' +
          regions[a.region].name,
      ] as Pair,
  );
  const part = (f: string) => {
    if (f === 'selected') return own.filter((r) => r.id === selected);
    if (f === 'food')
      return own.filter((r) => provinceFood(g, r.id).balance < 0);
    if (f === 'disaster') return own.filter((r) => g.provinces[r.id].disaster);
    if (f.startsWith('area-'))
      return own.filter((r) => r.macro === +f.slice(5));
    return own;
  };
  const filter: Pair[] = [
    ['all', '全国各区'],
    ['selected', '地图选中区'],
    ['disaster', '全部受灾省'],
    ['food', '全部缺粮省'],
    ...[...new Set(own.map((r) => r.macro))].map(
      (i) => ['area-' + i, '第 ' + (i + 1) + ' 大区'] as Pair,
    ),
  ];
  let html = '';
  if (section === '治理') {
    const stg = nationStage(g, g.player);
    html += `<div class="card"><b>国势阶段 · ${esc(stg.stage)}</b><p class="hint">${esc(stg.desc)}；${esc(stg.nextHint)}。</p></div>`;
    const ag = n.autoGovern ?? { enabled: false, mode: 'balanced', reserveGold: 80, reserveGoods: 25 };
    html += form(
      '省政总督托管（每季自动建设）',
      select(
        '托管状态',
        'enabled',
        [
          ['false', '关闭（全手动）'],
          ['true', '开启（守底线自动营造/赈济）'],
        ],
        ag.enabled ? 'true' : 'false',
      ) +
        select(
          '发展偏好',
          'mode',
          [
            ['balanced', '均衡兼顾'],
            ['agri', '重农备荒'],
            ['economy', '商贸兴建'],
            ['defense', '固边强防'],
          ],
          ag.mode,
        ) +
        '<div class="grid">' +
        number('留存金币底线', 'reserveGold', ag.reserveGold, 0, 99999) +
        number('留存物资底线', 'reserveGoods', ag.reserveGoods, 0, 99999) +
        '</div><p class="hint">每季换季时自动执行紧缺赈济/防洪及 1 项达标工程或升阶（名城授印留待手选）。</p>',
      'setAutoGovern',
      '应用托管设置',
    );
    html += form(
      '全国税率',
      select('税级', 'tax', levels, n.tax),
      'tax',
      '调整税率',
    );
    html += form(
      '季度预算',
      '<div class="grid">' +
        select('军政', 'army', levels, n.budgets.army) +
        select('教育', 'education', levels, n.budgets.education) +
        select('水利', 'water', levels, n.budgets.water) +
        '</div>',
      'budget',
      '调整预算',
    );
    html += form(
      '大区税制',
      select(
        '治理大区',
        'macro',
        [...new Set(own.map((r) => r.macro))]
          .sort((a, b) => a - b)
          .map((m) => [
            m,
            '第 ' +
              (m + 1) +
              ' 大区 · ' +
              (n.areaTaxes?.[m] === undefined ? '沿用全国' : n.areaTaxes[m] + ' 级'),
          ]),
      ) + select('长期税级', 'tax', [[-1, '沿用全国'], ...levels], -1),
      'areaTax',
      '保存大区方针',
    );
    html += form(
      '省级税率特例',
      select('调整范围', 'filter', filter) +
        select('税级', 'tax', [[-1, '沿用上级方针'], ...levels], -1),
      'policy',
      '批量调整',
    );
    if (local !== undefined) {
      const jimi = n.policies?.frontier === 'jimi';
      html += form(
        '灾区缓征（四季特例）',
        select('受灾/免征省区', 'region', mine, local) +
          '<p class="hint">批准后免税 4 季，到期自动恢复原大区或省级税例，冬报只计实际免征金数。</p>',
        'taxRemission',
        '试行缓征四季',
      );
      html += form(
        '边疆留税与收权',
        select('边疆省区', 'region', mine, local) +
          select(
            '授权方针',
            'grant',
            [
              ['true', jimi ? '依羁縻准留六成税入（20季）' : '准留半税自养守军（12季）'],
              ['false', '收回中央全额统筹'],
            ],
            g.provinces[local]?.retainedTax ? 'false' : 'true',
          ) +
          `<p class="hint">${jimi ? '当前行羁縻安边：地方留六成税入、民心 +2 与防策反 +12，期满自动收回。' : '只授权本地半数税入与本地粮补（12季期满自动收回），不将中央驻军划作私兵。'}</p>`,
        'frontierRetention',
        '颁行边政',
      );
    }
  }
  if (section === '国策') {
    const pol = n.policies ?? {};
    const edicts = (n.edicts ?? []).filter((e) => e.remaining > 0);
    const edictSummary = edicts.length
      ? '<div class="card edict-card"><b>生效中的朝廷国诏（来自御案批复）</b>' +
        edicts
          .map((e) => {
            const fx = [
              e.harvestPct ? `农产 ${e.harvestPct > 0 ? '+' : ''}${Math.round(e.harvestPct * 100)}%` : '',
              e.taxPct ? `税入 ${e.taxPct > 0 ? '+' : ''}${Math.round(e.taxPct * 100)}%` : '',
              e.popGrowthPct ? `人口 ${e.popGrowthPct > 0 ? '+' : ''}${(e.popGrowthPct * 100).toFixed(1)}%/季` : '',
              e.moraleDelta ? `民心 ${e.moraleDelta > 0 ? '+' : ''}${e.moraleDelta}/季` : '',
              e.combatPct ? `战力 ${e.combatPct > 0 ? '+' : ''}${Math.round(e.combatPct * 100)}%` : '',
              e.researchBonus ? `研究 +${e.researchBonus}/季` : '',
              e.recruitDiscountPct ? `募兵省 ${Math.round(e.recruitDiscountPct * 100)}%` : '',
            ]
              .filter(Boolean)
              .join('、');
            return `<p class="hint">• <b>${esc(e.label)}</b>（余 ${e.remaining} 季）：${esc(fx || '持续生效')}</p>`;
          })
          .join('') +
        '</div>'
      : '';
    const policyForm = (heading: string, key: keyof NationPolicies, current: string, pairs: Pair[], note: string) =>
      form(
        heading,
        `<input type="hidden" name="policy" value="${key}">` +
          select('国策选项', 'value', pairs, current) +
          `<p class="hint">${esc(note)}</p>`,
        'setPolicy-' + key,
        '颁行国策',
      );
    html =
      '<p class="hint">朝廷国策与地方生产姿态将显著左右人口繁衍、税入、科研与军力；可随时依局势改弦更张。</p>' +
      edictSummary +
      policyForm(
        '军制方略',
        'military',
        pol.military ?? 'standard',
        [
          ['standard', '常备募兵（沿用标准军制）'],
          ['rotation', '府兵轮戍（驻粮 -35%，人口成长加速，募兵耗物 +20%）'],
          ['conscription', '全民征兵（募兵省 25%、战力 +8%，驻粮 +20%、民心 -1/季）'],
        ],
        '轮戍适合久守繁衍生息，全民征兵适合战时暴兵速胜。',
      ) +
      policyForm(
        '育才取士',
        'recruit',
        pol.recruit ?? 'recommend',
        [
          ['recommend', '郡县荐举（常规育才）'],
          ['exam', '科举取士（学席/进修 +2/季、研究 +2/季，在读支 4 金）'],
          ['merit', '军功拔擢（全军战力 +4%，胜战助学席 +3、研究 +4）'],
        ],
        '科举可快速量产文官与科研点数，军功制适合连战取才。',
      ) +
      policyForm(
        '粮贸禁例',
        'trade',
        pol.trade ?? 'open',
        [
          ['open', '自由通商（不设国仓出口底线）'],
          ['grain_floor', '保粮底线（各省仓容 +25，国粮 < 120 暂停外销粮契）'],
          ['mercantile', '重商兴利（市集每级 +2 金、商队运费 -35%，农产基数 -6%）'],
        ],
        '保粮防断顿兼增仓容，重商则以微幅让农换取巨额商税暴涨。',
      ) +
      policyForm(
        '边疆政制',
        'frontier',
        pol.frontier ?? 'direct',
        [
          ['direct', '中央直辖（留半税 12 季，上缴五成）'],
          ['jimi', '羁縻安边（留税延至 20 季、地方留六成、民心 +2 与防策反 +12）'],
          ['tuntian', '边疆军屯（≥20人驻军省农产 +15%、驻粮 -25%，市税略减）'],
        ],
        '羁縻重在稳边防渗透，军屯可让前线大军自给自足。',
      ) +
      form(
        '地方生产姿态（全境可调）',
        select(
          '目标省区',
          'region',
          mine.map(([id, name]) => [
            id,
            `${name}（${provinceStanceNames[g.provinces[+id].stance ?? 'normal'].split('（')[0]}）`,
          ]),
          local,
        ) +
          select(
            '生产姿态',
            'stance',
            Object.entries(provinceStanceNames),
            g.provinces[local]?.stance ?? 'normal',
          ) +
          '<p class="hint">劝农大幅提振粮食与人口（税入降两成）；官作每次至多折炼 16 物资；备荒 +40 仓容且减灾 25%。</p>',
        'setProvinceStance',
        '调整姿态',
      );
  }
  if (section === '工程') {
    const lp = local !== undefined ? g.provinces[local] : undefined;
    const logLines: string[] = [];
    if (lp?.buildingLog) {
      if (lp.buildingLog.warehouseSaved)
        logLines.push(`最近仓容多留余粮 ${lp.buildingLog.warehouseSaved}`);
      if (lp.buildingLog.postSent)
        logLines.push(
          `驿站邻拨 ${lp.buildingLog.postSent} 粮（${(lp.buildingLog.postTargets ?? []).join('、')}）`,
        );
      if (lp.buildingLog.leveeBlocked) logLines.push('堤防实绩：拦截上游洪峰');
    }
    if (lp?.lastDefense) {
      logLines.push(
        `第 ${lp.lastDefense.turn} 季守城${lp.lastDefense.won ? '守稳' : '失守'}（关城防 +${lp.lastDefense.fortBonus}）`,
      );
    }
    html =
      form(
        '地方营建',
        select('省区', 'region', mine, local) +
          select('设施', 'building', Object.entries(construction)) +
          '<div class="hint" data-build-worth></div>',
        'build',
        '兴建',
      ) +
      (logLines.length
        ? `<div class="card"><h3>${esc(regions[local].name)}工程实绩</h3><p>${esc(logLines.join('；'))}</p></div>`
        : '');
    if (local !== undefined) {
      const lp = g.provinces[local];
      const tierCheck = checkCityUpgrade(g, g.player, local);
      const sealOpts: Pair[] = (Object.keys(CITY_SEALS) as CitySeal[]).map((k) => [
        k,
        `${CITY_SEALS[k].name}${tierCheck.sealProgress[k].ready ? '（已达标）' : `（${tierCheck.sealProgress[k].progress}）`}`,
      ]);
      html += form(
        '城池晋级与名城立传',
        select(
          '拟升城池',
          'region',
          mine.map(([id, name]) => [id, `${name} · ${cityTierName(g, +id)}`]),
          local,
        ) +
          '<div data-city-status></div>' +
          `<div data-seal-field${tierCheck.nextTier === 6 ? '' : ' hidden'}>${select('授印方向', 'seal', sealOpts, tierCheck.eligibleSeals[0] ?? 'granary')}</div>` +
          (lp?.citySeal
            ? `<p class="hint">已获名城印：「${esc(CITY_SEALS[lp.citySeal].name)}」· ${esc(CITY_SEALS[lp.citySeal].bonus)}</p>`
            : '') +
          `<details class="card"><summary>七阶城级与四项名城事功说明</summary><div class="small">${CITY_TIERS.slice(1)
            .map((t) => `<p><b>${t.name}</b>：${esc(t.requirementText)}（${t.gold}金${t.goods}物/${t.seasons}季）→ ${esc(t.unlockText)}</p>`)
            .join('')}<hr>${(Object.keys(CITY_SEALS) as CitySeal[])
            .map((k) => `<p><b>${CITY_SEALS[k].name}</b>：${esc(CITY_SEALS[k].req)} → ${esc(CITY_SEALS[k].bonus)}</p>`)
            .join('')}</div></details>`,
        'upgradeCity',
        '核准晋级',
      );
      const capitalsEligible = own.filter((r) => (g.provinces[r.id].cityTier ?? 0) >= 5 && r.id !== g.world.countries[g.player].capital);
      if (capitalsEligible.length) {
        html += form(
          '请迁国都（100 金）',
          select('拟迁新都（须已升至都会）', 'region', capitalsEligible.map((r) => [r.id, r.name]), capitalsEligible[0].id) +
            '<p class="hint">迁都后以新都重定京畿粮道与常平补给起点。</p>',
          'relocateCapital',
          '诏准迁都',
        );
      }
    }
  }
  if (section === '赈济') {
    const rich =
      own.slice().sort((a, b) => g.provinces[b.id].food - g.provinces[a.id].food)[0]?.id ?? local;
    const hungry = own.find((r) => provinceFood(g, r.id).balance < 0)?.id ?? local;
    const fromDefault =
      transferPreset?.from !== undefined && own.some((r) => r.id === transferPreset.from)
        ? transferPreset.from
        : rich;
    const toDefault =
      transferPreset?.to !== undefined && own.some((r) => r.id === transferPreset.to)
        ? transferPreset.to
        : hungry;
    html = form(
      '调粮赈济',
      select(
        '受援省份',
        'filter',
        filter,
        local === selected ? 'selected' : 'food',
      ),
      'relief',
      '开仓赈济',
    );
    if (own.length > 1)
      html += form(
        '省际调粮',
        select('调出省区', 'from', mine, fromDefault) +
          select(
            '调入省区',
            'to',
            mine,
            toDefault === fromDefault ? own.find((r) => r.id !== fromDefault)?.id : toDefault,
          ) +
          number('调运数量（1–80）', 'amount', 20, 1, 80),
        'transfer',
        '起运调粮',
      );
  }
  if (section === '条约') {
    if (!foreign.length) {
      html = '<div class="card"><h3>四海无敌</h3><p class="hint">当前天下已无其他存续外国，无须遣使订约。</p></div>';
    } else {
    const partners: Pair[] = foreign.map(([v, name]) => [
      v,
      name + ' · ' + diplomaticStatus(g, g.player, +v) + ' · 关系 ' + n.relations[+v],
    ]);
    const cTargets = coalitionTargets(g, g.player);
    const againstOpts: Pair[] = cTargets.length
      ? cTargets.map((t) => [t.nation, `${t.name}（近夺 ${t.captures} 省 · 占 ${t.land} 区）`])
      : [[-1, '暂无急剧扩张强国（近8季未净夺≥3省）']];
    const borderForeignCities: Pair[] = regions
      .filter((r) => {
        if (r.owner === g.player || seat(g, r.owner) === r.id || countries[r.owner].capital === r.id) return false;
        return r.neighbors.some((nb) => regions[nb].owner === g.player);
      })
      .map((r) => [r.id, `${countries[r.owner].name} · ${r.name}`]);
    html =
      '<p class="hint">本国国风：' +
      esc(traitDescription(g, g.player)) +
      '　信誉 ' +
      reputation(n) +
      '。停战期满恢复交战，和谈直接结束战争；胜方可附索赔或索割边城。和亲互不侵犯 12 季，合纵协防扩张强国，附庸每季纳一成半税入。</p>';
    html += form(
      '外交提案',
      select('对方国家', 'partner', partners, partner) +
        select('提案', 'kind', Object.entries(treatyNames), 'trade') +
        `<div data-against-field hidden>${select('合纵针对强国', 'against', againstOpts, againstOpts[0][0])}</div>` +
        '<div data-diplomacy-analysis class="hint"></div>' +
        number('附赠礼金 / 败方赔款（金，0 为无）', 'indemnity', 0, 0) +
        '<div data-peace-terms hidden>' +
        select('己方割让沿边省区', 'cede', [[-1, '不割地'], ...mine], -1) +
        number('胜方索赔金额（向对方索取金，0 为无）', 'demandGold', 0, 0) +
        select('胜方索割接壤边城', 'demandRegion', [[-1, '不索城'], ...borderForeignCities], -1) +
        '</div>',
      'treaty',
      '派遣使节',
    );
    html += form(
      '遣使修好',
      select('对方国家', 'partner', partners, partner) +
        '<div class="grid">' +
        select('赠礼', 'resource', [
          ['goods', '物资'],
          ['gold', '金钱'],
        ]) +
        number('数量（20–60）', 'amount', 30, 20, 60) +
        '</div>',
      'gift',
      '遣使致礼',
    );
    html += form(
      '战和与解盟决断',
      select('对方国家', 'partner', partners, partner) +
        select('国书', 'decision', [
          ['declare', '宣战'],
          ['dissolveAlliance', '和平协商解盟（不损信誉）'],
          ['breakPact', '强行毁约（损信誉）'],
        ]),
      'foreign-policy',
      '签发国书',
    );
    html +=
      '<h3>列国领袖与近况</h3>' +
      foreign
        .map(([v, name]) => {
          const nid = +v;
          const leader = g.nations[nid].leader;
          const prof = diplomaticProfile(g, g.player, nid);
          const diffLabel = difficultyNames[effectiveDifficulty(g, nid)];
          const ws = atWar(g, g.player, nid) ? warScore(g, g.player, nid) : null;
          return `<div class="card"><b>${esc(name)} · ${esc(leader?.name ?? '')}</b> <small class="seal-badge" style="background:#3e5c52">${esc(prof.attitudeLabel)}</small>${ws !== null ? ` <span class="warscore-badge">战绩 ${ws >= 0 ? '+' : ''}${ws}</span>` : ''}<br><small>${esc(personality(g, nid))} · ${esc(leader?.style ?? '守诺')} · ${esc(diffLabel)} · ${esc(diplomaticStatus(g, g.player, nid))}</small><div class="dip-mini-metrics"><small>关系 ${prof.relation}</small><small>信誉 ${prof.trust}</small><small>威胁 ${prof.threat}</small><small>商利 ${prof.tradeInterest}</small></div><p class="hint">${esc(prof.strategicIntent)}</p></div>`;
        })
        .join('');
    html +=
      '<h3>生效中的条约</h3>' +
      g.treaties
        .filter((t) => t.a === g.player || t.b === g.player)
        .map(
          (t) =>
            `<div class="reportline">${esc(countries[t.a === g.player ? t.b : t.a].name)}　${esc(treatyNames[t.kind])}${t.kind === 'coalition' && t.against !== undefined ? `（防${esc(countries[t.against]?.name ?? '')}）` : ''}${t.kind === 'vassal' ? ((t.lord ?? t.a) === g.player ? '（向我朝贡）' : '（我为附庸）') : ''}　余 ${t.remaining} 季${t.dissolving ? '（已协商下季解盟）' : t.kind === 'truce' ? '（期满恢复交战）' : t.kind === 'peace' ? '（和约保护期）' : ''}</div>`,
        )
        .join('');
    }
  }
  if (section === '谋略') {
    if (!foreign.length) {
      html = '<div class="card"><h3>暂无外使目标</h3><p class="hint">当前已无存续外国。</p></div>';
    } else {
    const partners: Pair[] = foreign.map(([v, name]) => [
      v,
      `${name} · ${diplomaticStatus(g, g.player, +v)} · 关系 ${n.relations[+v]}`,
    ]);
    const idleTalents: Pair[] = n.talents
      .filter((t) => t.role === 'idle')
      .map((t) => [t.id, `${t.name}（${t.focus === 'civil' ? '民政' : t.focus === 'science' ? '学术' : '军务'} · 才${t.skill}）`]);
    const talentOpts: Pair[] = idleTalents.length ? idleTalents : [[-1, '暂无闲置候任人才（请在学府卸任或培养）']];
    const borderEnemyCities: Pair[] = regions
      .filter((r) => {
        if (r.owner === g.player || seat(g, r.owner) === r.id || countries[r.owner].capital === r.id) return false;
        return r.neighbors.some((nb) => regions[nb].owner === g.player);
      })
      .map((r) => [r.id, `${countries[r.owner].name} · ${r.name}（民心 ${g.provinces[r.id].morale}）`]);
    const subvertOpts: Pair[] = borderEnemyCities.length ? borderEnemyCities : [[-1, '暂无接壤的敌方非首府边城']];
    const warnedRegions = own.filter((r) => g.provinces[r.id].buildingLog?.subvertWarned);
    const activeSubs = (g.subsidies ?? []).filter((s) => s.from === g.player || s.to === g.player);
    const myOps = (g.operations ?? []).filter((o) => o.actor === g.player);

    html = '';
    if (warnedRegions.length) {
      html += `<div class="card warn-banner"><b>⚠ 细作预警</b><p>发现外使潜图：${warnedRegions.map((r) => esc(r.name)).join('、')}，请尽速在此「查访反制（25 金）」防失城。</p></div>`;
    }
    html += form(
      '持续资助盟友 / 友邦',
      select('受援国家', 'partner', partners, partner) +
        '<div class="grid">' +
        number('每季资助（10–100 金）', 'amount', 20, 10, 100) +
        number('期限（2–8 季）', 'seasons', 4, 2, 8) +
        '</div>',
      'subsidy',
      '设立资助',
    );
    if (activeSubs.length) {
      html +=
        '<h3>生效中的资助</h3>' +
        activeSubs
          .map(
            (s) =>
              `<div class="card"><p>${esc(countries[s.from].name)} → ${esc(countries[s.to].name)} · 每季 ${s.amount} 金 · 余 ${s.remaining} 季</p>${s.from === g.player ? `<button type="button" data-cancel-subsidy="${esc(s.id)}">终止资助</button>` : ''}</div>`,
          )
          .join('');
    }
    html += form(
      '外使离间（30 金 · 2 季）',
      select('目标国甲', 'partner', partners, partner) +
        select('目标国乙', 'third', partners, partners[1]?.[0] ?? partner) +
        select('派遣闲才', 'talent', talentOpts, talentOpts[0][0]),
      'sowDiscord',
      '密派离间',
    );
    html += form(
      '策反接壤边城（60 金 · 3 季）',
      select('目标非首府边城', 'region', subvertOpts, subvertOpts[0][0]) +
        select('派遣密使', 'talent', talentOpts, talentOpts[0][0]) +
        '<p class="hint">需接壤且非对方都城；第 2 季末将显露预警供守方反制，非一击盲转。</p>',
      'subvert',
      '密遣策反',
    );
    html += form(
      '查访反制（25 金）',
      select(
        '巡防省区',
        'region',
        mine.map(([id, name]) => [id, name + (g.provinces[+id].buildingLog?.subvertWarned ? '〔⚠ 有预警〕' : '')]),
        warnedRegions[0]?.id ?? local,
      ),
      'counterSubvert',
      '查访拿捕',
    );
    html += form(
      '陈兵最后通牒（20 金 · 兵力 ≥ 1.8 倍）',
      select('施压对象', 'partner', partners, partner) +
        select('索求条件', 'region', [[-1, '逼迫称臣纳贡（20 季）'], ...borderEnemyCities], -1) +
        '<p class="hint">以优势兵威施压非盟国（冷却 8 季、信誉 −6）；遭拒将使关系降 15，不自动开战。</p>',
      'ultimatum',
      '陈兵致牒',
    );
    if (myOps.length) {
      html +=
        '<h3>在途外派谋略</h3>' +
        myOps
          .map((o) => {
            const env = n.talents.find((t) => t.id === o.talentId);
            const desc =
              o.kind === 'sowDiscord'
                ? `离间 ${countries[o.targetNation]?.name ?? ''} 与 ${countries[o.thirdNation ?? 0]?.name ?? ''}`
                : `策反 ${regions[o.targetRegion ?? 0]?.name ?? ''}${o.warned ? '（守方已得预警）' : ''}`;
            return `<div class="card"><p><b>${esc(env?.name ?? '使节')}</b> · ${esc(desc)} · 余 ${o.remaining} 季</p><button type="button" data-cancel-op="${esc(o.id)}">召回并中止（不退费）</button></div>`;
          })
          .join('');
    }
    }
  }
  if (section === '贸易') {
    if (!foreign.length) {
      html = '<div class="card"><h3>暂无通商伙伴</h3><p class="hint">当前已无其他存续国家可签订商约。</p></div>';
    } else {
    html = form(
      '订立贸易协议',
      select('贸易伙伴', 'partner', foreign, partner) +
        '<div class="grid">' +
        select('方向', 'side', [
          ['buy', '向对方购买'],
          ['sell', '向对方出售'],
        ]) +
        select('货物', 'resource', [
          ['grain', '粮食'],
          ['goods', '物资'],
        ]) +
        number('每季数量', 'amount', 10, 1) +
        number('持续季度', 'seasons', 4, 1, 12) +
        number('买方限价上限（金/单位，0 为不限）', 'maxPrice', 0, 0) +
        '</div>' +
        select('商路', 'via', [[-1, '自动选路'], ...all], -1),
      'trade',
      '签订协议',
    );
    html +=
      '<h3>正在执行</h3>' +
      g.trades
        .filter((t) => t.buyer === g.player || t.seller === g.player)
        .map(
          (t) =>
            `<div class="card"><p>${esc(countries[t.seller].name)} → ${esc(countries[t.buyer].name)}　${t.resource === 'grain' ? '粮食' : '物资'} ${t.amount}　余 ${t.remaining} 季${t.maxPrice !== undefined ? ` · 限价 ≤ ${t.maxPrice} 金` : ''}</p><small>现价每单位 ${tradeUnitPrice(g, t.buyer, t.seller, t.resource)} 金 · ${t.blocked === null ? '线路畅通' : '线路中断'}</small>${t.blocked !== null && regions[t.blocked] ? ` <button type="button" data-target="${t.blocked}">定位断点 · ${esc(regions[t.blocked].name)}</button>` : ''}</div>`,
        )
        .join('');
    }
  }
  if (section === '军团') {
    html = n.armies
      .map((a) => {
        const pending = a.target !== null && !(a.movedSteps && a.movedSteps > 0);
        const gen = n.talents.find((t) => t.role === 'general' && t.target === a.id);
        const statusStr =
          a.sieging !== undefined
            ? `围守削城中 → ${esc(regions[a.sieging].name)}（防损 ${g.provinces[a.sieging].siegeDamage ?? 0}/2）`
            : a.harassing !== undefined
              ? `牵制截粮中 → ${esc(regions[a.harassing].name)}`
              : a.target !== null
                ? (pending ? '待发往 ' : '行往 ') + esc(regions[a.target].name)
                : a.defending
                  ? '驻防中'
                  : '待命';
        const demobAmt = Math.min(20, a.troops);
        const kLabel = legionKindNames[a.kind ?? 'infantry'];
        const vetStars = (a.veterancy ?? 0) > 0 ? ' ' + '★'.repeat(a.veterancy!) : '';
        const moraleFat = `士气 ${a.morale ?? 80}%${(a.fatigue ?? 0) > 0 ? ` · 疲劳 ${a.fatigue}/3` : ''}`;
        return `<div class="card"><h3>第 ${a.id + 1} 军 · ${esc(kLabel)}${esc(vetStars)}　${a.troops} 人${gen ? ` · 主将 ${esc(gen.name)}` : ''}</h3><p>${esc(regions[a.region].name)} · ${statusStr} · ${moraleFat}</p><div class="actions">${pickTarget ? `<button type="button" data-pick-target="${a.id}">地图选点行军</button>` : ''}${pending ? `<button type="button" data-cancel-army="${a.id}">撤回待发令</button>` : a.target !== null || a.sieging !== undefined || a.harassing !== undefined ? `<button type="button" data-defend-army="${a.id}">就地停军驻防</button>` : a.troops > 20 ? `<button type="button" data-demob-army="${a.id}">复员 ${demobAmt} 人还乡</button>` : ''}<button type="button" data-retreat-army="${a.id}">撤军休整</button></div></div>`;
      })
      .join('');
    html += form(
      '征募新军',
      select('征募省区', 'region', mine, local) +
        '<div class="grid">' +
        select('募兵兵种', 'kind', Object.entries(legionKindNames), 'infantry') +
        number('人数', 'amount', 50, 1) +
        '</div>' +
        `<p class="hint">${Object.values(legionKindDesc).map(esc).join('；')}</p>`,
      'recruit',
      '征募',
    );
    if (armyList.length) {
      html += form(
        '整编换装兵种',
        select('军团', 'army', armyList) + select('目标兵种', 'kind', Object.entries(legionKindNames), 'infantry'),
        'retrainArmy',
        '整编（15金8物）',
      );
      const lead = n.armies[0];
      const marks = new Set(activeStoryLandmarks(g));
      const near = new Set<number>(selected >= 0 ? [selected] : []);
      if (lead) for (const nb of regions[lead.region].neighbors) near.add(nb);
      const front = new Set<number>();
      for (const r of regions) {
        if (
          marks.has(r.id) ||
          (r.owner !== g.player &&
            atWar(g, g.player, r.owner) &&
            r.neighbors.some((v) => regions[v].owner === g.player))
        )
          front.add(r.id);
      }
      const groupHtml = (label: string, list: typeof regions) =>
        list.length
          ? `<optgroup label="${esc(label)}">${opts(
              list.map((r) => [
                r.id,
                (r.owner === g.player ? '本国 · ' : countries[r.owner].name + ' · ') + r.name,
              ] as Pair),
              selected < 0 ? undefined : selected,
            )}</optgroup>`
          : '';
      const nearList = regions.filter((r) => near.has(r.id));
      const frontList = regions.filter((r) => !near.has(r.id) && front.has(r.id));
      const ownRest = own.filter((r) => !near.has(r.id) && !front.has(r.id));
      const foreignRest = regions.filter(
        (r) => r.owner !== g.player && !near.has(r.id) && !front.has(r.id),
      );
      const targetSelect = `<label>目的地<select name="target">${groupHtml('选中与邻近省区', nearList)}${groupHtml('前线与任务地标', frontList)}${groupHtml('本国其他省区', ownRest)}${groupHtml('外国省区', foreignRest)}</select></label>`;
      html += form(
        '军团命令',
        select('军团', 'army', armyList) +
          select('命令', 'mission', [
            ['move', '跨季行军'],
            ['siege', '围城削防'],
            ['harass', '牵制截粮'],
            ['retreat', '战术撤军休整'],
            ['defend', '就地防守'],
            ['merge', '合并同省驻军'],
          ]) +
          targetSelect,
        'army',
        '签发军令',
      );
    }
  }
  if (section === '科技') {
    const lines = ['农政', '水利', '军务', '商贸'];
    const benefits = [
      '每级基础收成 +7%，各省仓容 +8。',
      '每级减轻灾情强度 3.5%。',
      '每级军团战力 +5%，降低行军口粮。',
      '每级单约运量 +15，各省市场每级税入 +1 金。',
    ];
    const riverCount = own.filter((r) => r.river || r.terrain === '河谷').length;
    const marketCount = own.reduce((s, r) => s + g.provinces[r.id].buildings.market, 0);
    const warehouseCount = own.reduce((s, r) => s + g.provinces[r.id].buildings.warehouse, 0);
    const localUse = [
      `本国现有粮仓 ${warehouseCount} 级，可受增收与仓容之利`,
      `本国含河省 ${riverCount} 区，水利可减汛灾并解锁堤防`,
      `本国现有 ${n.armies.length} 支军团，军务直降行驻军粮与地形阻滞`,
      `本国市场 ${marketCount} 级、航路枢纽 ${own.filter((r) => r.port).length} 港，商贸增税并降运费`,
    ];
    html += researchItems
      .map((items, i) => {
        const fc = researchForecast(g, g.player, i);
        const inspired = fc.inspired || Boolean(n.techInspire?.[i]);
        return `<details class="card"${(n.studying ?? 0) === i ? ' open' : ''}><summary>${lines[i]}　${n.tech[i]} / 6　${n.studying === i ? '在研 · ' : ''}${items[n.tech[i]] ?? '已完成'}${inspired ? ' <span class="inspire-badge">实践启发 −4</span>' : ''}</summary><p class="hint">${benefits[i]}<br>${localUse[i]}。${fc.eta !== null ? `预计还需 <b>${fc.eta} 季</b>（每季 +${fc.rate} 点，需 ${fc.cost} 点）。` : '已达本线最高级。'}${fc.highlight ? ' ' + esc(fc.highlight) + '。' : ''}</p><ol>${items.map((v, j) => '<li><b>' + (j < n.tech[i] ? '✓ ' : '') + v + '</b> · ' + researchEffects[i][j] + '</li>').join('')}</ol></details>`;
      })
      .join('');
    html += form(
      '选定研究方向',
      select(
        '方向',
        'line',
        lines.map((s, i) => [i, s + ' · ' + (researchItems[i][n.tech[i]] ?? '已完成')]),
      ),
      'research',
      '启动研究',
    );
  }
  if (section === '人才') {
    const schools = own.reduce((sum, r) => sum + g.provinces[r.id].buildings.school, 0);
    const st = n.studyingTalent ? n.talents.find((t) => t.id === n.studyingTalent!.talentId) : undefined;
    const note =
      '<p class="hint">学校共 ' +
      schools +
      ' 级，每季参与研究最多 6 级、育才最多 4 级。教育拨款另计。' +
      (st && n.studyingTalent ? ` 在职进修中：${esc(st.name)}（${n.studyingTalent.progress} / 4）。` : '') +
      '</p>';
    html =
      talentRoster(g) +
      note +
      (n.schooling
        ? form(
            '在读学席',
            '<p>' + focuses[n.schooling.focus] + ' · 进度 ' + n.schooling.progress + ' / 8</p>',
            'cancelTraining',
            '停办学席',
          )
        : form(
            '开设学舍',
            select('培养方向', 'focus', Object.entries(focuses)),
            'train',
            '开始培养',
          ));
    if (n.retiredHall?.length) {
      html +=
        '<h3>名臣录（致仕功勋）</h3>' +
        n.retiredHall
          .slice()
          .reverse()
          .map(
            (rh) =>
              `<div class="reportline"><b>${esc(rh.name)}</b>（${focuses[rh.focus]}·才${rh.skill}·第${rh.retiredTurn}季致仕）：${esc(rh.deeds.slice(-2).join('；') || '功成身退')}</div>`,
          )
          .join('');
    }
  }
  host.innerHTML = html;
  if (section === '人才') {
    const tabs = host.previousElementSibling;
    const header = host.closest('aside')?.querySelector('.panelhead');
    if (header && tabs?.classList.contains('tabs')) {
      tabs.classList.add('roster-tabs');
      header.insertBefore(tabs, header.querySelector('.close'));
    }
  }
  for (const card of host.querySelectorAll<HTMLButtonElement>('[data-inspect-talent]'))
    card.onclick = () => inspectTalent(Number(card.dataset.inspectTalent));
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-cancel-army]'))
    btn.onclick = () => run({ type: 'cancelOrder', army: Number(btn.dataset.cancelArmy) });
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-defend-army]'))
    btn.onclick = () => run({ type: 'defend', army: Number(btn.dataset.defendArmy) });
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-retreat-army]'))
    btn.onclick = () => run({ type: 'retreat', army: Number(btn.dataset.retreatArmy) });
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-demob-army]'))
    btn.onclick = () => {
      const aid = Number(btn.dataset.demobArmy);
      const a = n.armies.find((x) => x.id === aid);
      if (a) run({ type: 'demobilize', army: aid, amount: Math.min(20, a.troops) });
    };
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-cancel-subsidy]'))
    btn.onclick = () => run({ type: 'cancelSubsidy', id: btn.dataset.cancelSubsidy! });
  for (const btn of host.querySelectorAll<HTMLButtonElement>('[data-cancel-op]'))
    btn.onclick = () => run({ type: 'cancelOperation', id: btn.dataset.cancelOp! });

  function command(f: HTMLFormElement): Action | undefined {
    const data = new FormData(f),
      s = (k: string) => String(data.get(k)),
      num = (k: string) => Number(s(k)),
      ids = () => part(s('filter')).map((r) => r.id);
    switch (f.dataset.form) {
      case 'tax':
        return { type: 'tax', value: num('tax') };
      case 'budget':
        return {
          type: 'budget',
          army: num('army'),
          education: num('education'),
          water: num('water'),
        };
      case 'policy':
        return { type: 'policy', tax: num('tax'), regions: ids() };
      case 'setPolicy-military':
      case 'setPolicy-recruit':
      case 'setPolicy-trade':
      case 'setPolicy-frontier':
        return {
          type: 'setPolicy',
          category: s('policy') as keyof NationPolicies,
          value: s('value'),
        };
      case 'setProvinceStance':
        return {
          type: 'setProvinceStance',
          regions: [num('region')],
          stance: s('stance') as ProvinceStance,
        };
      case 'areaTax':
        return { type: 'areaTax', macro: num('macro'), tax: num('tax') };
      case 'taxRemission':
        return { type: 'taxRemission', region: num('region'), seasons: 4 };
      case 'frontierRetention':
        return { type: 'frontierRetention', region: num('region'), grant: s('grant') === 'true' };
      case 'upgradeCity':
        return {
          type: 'upgradeCity',
          region: num('region'),
          ...(checkCityUpgrade(g, g.player, num('region')).nextTier === 6 && s('seal')
            ? { seal: s('seal') as CitySeal }
            : {}),
        };
      case 'relocateCapital':
        return { type: 'relocateCapital', region: num('region') };
      case 'setAutoGovern':
        return {
          type: 'setAutoGovern',
          enabled: s('enabled') === 'true',
          mode: s('mode') as 'balanced' | 'agri' | 'economy' | 'defense',
          reserveGold: Math.max(0, num('reserveGold')),
          reserveGoods: Math.max(0, num('reserveGoods')),
        };
      case 'build':
        return {
          type: 'build',
          region: num('region'),
          building: s('building') as Building,
        };
      case 'relief':
        return { type: 'relief', regions: ids() };
      case 'transfer':
        return {
          type: 'transfer',
          from: num('from'),
          to: num('to'),
          amount: num('amount'),
        };
      case 'foreign-policy':
        return {
          type: s('decision') === 'declare' ? 'declare' : s('decision') === 'dissolveAlliance' ? 'dissolveAlliance' : 'breakPact',
          partner: num('partner'),
        };
      case 'gift':
        return {
          type: 'gift',
          partner: num('partner'),
          resource: s('resource') as 'gold' | 'goods',
          amount: num('amount'),
        };
      case 'treaty': {
        const kind = s('kind') as Pact,
          cede = num('cede'),
          indemnity = num('indemnity'),
          demandGold = num('demandGold'),
          demandRegion = num('demandRegion'),
          against = num('against');
        return {
          type: 'treaty',
          kind,
          partner: num('partner'),
          ...(indemnity > 0 ? { indemnity } : {}),
          ...(kind === 'coalition' && against >= 0 ? { against } : {}),
          ...(kind === 'peace'
            ? {
                indemnity,
                ...(cede >= 0 ? { cede } : {}),
                ...(demandGold > 0 ? { demandGold } : {}),
                ...(demandRegion >= 0 ? { demandRegion } : {}),
              }
            : {}),
        };
      }
      case 'ultimatum': {
        const reg = num('region');
        return {
          type: 'ultimatum',
          partner: num('partner'),
          demand: reg >= 0 ? 'region' : 'vassal',
          ...(reg >= 0 ? { region: reg } : {}),
        };
      }
      case 'subsidy':
        return { type: 'subsidy', partner: num('partner'), amount: num('amount'), seasons: num('seasons') };
      case 'sowDiscord':
        return { type: 'sowDiscord', partner: num('partner'), third: num('third'), talent: num('talent') };
      case 'subvert':
        return { type: 'subvert', region: num('region'), talent: num('talent') };
      case 'counterSubvert':
        return { type: 'counterSubvert', region: num('region') };
      case 'trade': {
        const mp = num('maxPrice');
        return {
          type: 'trade',
          partner: num('partner'),
          buy: s('side') === 'buy',
          amount: num('amount'),
          resource: s('resource') as Extract<Resource, 'grain' | 'goods'>,
          via: num('via') < 0 ? [] : [num('via')],
          seasons: num('seasons'),
          ...(s('side') === 'buy' && mp > 0 ? { maxPrice: mp } : {}),
        };
      }
      case 'recruit':
        return {
          type: 'recruit',
          region: num('region'),
          amount: num('amount'),
          kind: s('kind') as LegionKind,
        };
      case 'retrainArmy':
        return {
          type: 'retrainArmy',
          army: num('army'),
          kind: s('kind') as LegionKind,
        };
      case 'army': {
        const m = s('mission');
        if (m === 'move') return { type: 'move', army: num('army'), target: num('target') };
        if (m === 'siege') return { type: 'siege', army: num('army'), target: num('target') };
        if (m === 'harass') return { type: 'harass', army: num('army'), target: num('target') };
        if (m === 'retreat') return { type: 'retreat', army: num('army') };
        return { type: m === 'merge' ? 'merge' : 'defend', army: num('army') };
      }
      case 'research':
        return { type: 'research', line: num('line') };
      case 'train':
        return { type: 'train', focus: s('focus') as Focus };
      case 'cancelTraining':
        return { type: 'cancelTraining' };
    }
  }
  function preview(f: HTMLFormElement) {
    const a = command(f);
    if (!a) return;
    const peaceTerms = f.querySelector<HTMLElement>('[data-peace-terms]');
    if (peaceTerms) peaceTerms.hidden = !(a.type === 'treaty' && a.kind === 'peace');
    const againstField = f.querySelector<HTMLElement>('[data-against-field]');
    if (againstField) againstField.hidden = !(a.type === 'treaty' && a.kind === 'coalition');
    if (f.dataset.form === 'army') {
      const target = f.querySelector('[name="target"]')?.closest('label');
      if (target) target.hidden = a.type !== 'move' && a.type !== 'siege' && a.type !== 'harass';
    }
    if (a.type === 'build') {
      const worth = f.querySelector<HTMLElement>('[data-build-worth]');
      if (worth) {
        const imp = previewBuildingImpact(g, g.player, a.region, a.building);
        worth.textContent = imp.summary && imp.worth ? `${imp.summary}（${imp.worth}）` : imp.worth || imp.summary;
      }
    }
    if (a.type === 'upgradeCity') {
      const statusEl = f.querySelector<HTMLElement>('[data-city-status]');
      const sealField = f.querySelector<HTMLElement>('[data-seal-field]');
      const info = checkCityUpgrade(g, g.player, a.region, a.seal);
      if (sealField) sealField.hidden = info.nextTier !== 6;
      if (statusEl) {
        const listHtml = info.items
          .map((item) => `<li class="${item.met ? 'met' : 'unmet'}">${item.met ? '✓' : '✗'} ${esc(item.label)}</li>`)
          .join('');
        statusEl.innerHTML = `<p><b>当前：${esc(cityTierName(g, a.region))}（第 ${info.currentTier + 1}/7 阶）</b>${info.currentTier < 6 ? ` → 拟升 <b>${esc(info.nextName)}</b>` : ''}</p><ul class="tier-checklist">${listHtml}</ul>${info.currentTier < 6 ? `<p class="hint">完工后：${esc(CITY_TIERS[info.nextTier].unlockText)}</p>` : ''}`;
      }
    }
    if (a.type === 'treaty') {
      const box = f.querySelector<HTMLElement>('[data-diplomacy-analysis]');
      if (box) {
        const info = analyzeDiplomacy(g, g.player, a.partner, a.kind, selected >= 0 ? selected : undefined, a.against);
        const factorNote = info.factors.length ? `〔${info.factors.join(' · ')}〕` : '';
        box.textContent = `${info.summary}${factorNote ? ' ' + factorNote : ''}${info.routeHint ? '｜' + info.routeHint : ''}`;
      }
    }
    const p = previewOrder(g, a);
    const detail = f.querySelector<HTMLElement>('.previewline')!;
    let detailText = p.message;
    if (a.type === 'relief' || a.type === 'policy')
      detailText = '覆盖 ' + a.regions.length + ' 区。' + detailText;
    if (a.type === 'trade') {
      const path = tradeRoute(
        g,
        a.buy ? g.player : a.partner,
        a.buy ? a.partner : g.player,
        a.via,
      );
      detailText += path.length
        ? '　' + path.map((i) => regions[i].name).join(' → ')
        : '　暂无连通线路。';
    }
    detail.textContent = detailText;
    f.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled = !p.ok;
  }
  for (const f of host.querySelectorAll<HTMLFormElement>('form')) {
    preview(f);
    f.addEventListener('input', () => preview(f));
    f.addEventListener('change', () => preview(f));
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const a = command(f);
      if (a) run(a);
    });
  }
  for (const b of host.querySelectorAll<HTMLButtonElement>('[data-target]'))
    b.onclick = () => locate(Number(b.dataset.target));
  for (const b of host.querySelectorAll<HTMLButtonElement>('[data-pick-target]'))
    b.onclick = () => pickTarget?.(Number(b.dataset.pickTarget));
}
