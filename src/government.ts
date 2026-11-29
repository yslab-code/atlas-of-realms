// Orders from the government systems are previewed and committed through the rules API.
import {
  atWar,
  difficultyNames,
  effectiveDifficulty,
  ensureLeaders,
  leaderIntentSummary,
  previewBuildingImpact,
  previewOrder,
  provinceFood,
  researchItems,
  researchEffects,
  tradeUnitPrice,
  traitDescription,
  treatyNames,
  diplomaticStatus,
  personality,
  reputation,
  tradeRoute,
  type Game,
  type Action,
  type Pact,
  type Building,
  type Focus,
  type Resource,
} from './rules.js';
import { analyzeDiplomacy } from './diplomacy.js';
import { activeStoryLandmarks } from './stories.js';
import { talentRoster } from './portraits.js';
import { esc, opts } from './ui-parts.js';
export type GovernmentSection =
  | '治理'
  | '工程'
  | '赈济'
  | '条约'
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
              ['true', '准留半税自养守军'],
              ['false', '收回中央全额统筹'],
            ],
            g.provinces[local]?.retainedTax ? 'false' : 'true',
          ) +
          '<p class="hint">只授权本地半数税入与本地粮补，不将中央驻军划作私兵。</p>',
        'frontierRetention',
        '颁行边政',
      );
    }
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
      html += form(
        '晋升府城',
        select('拟升重镇', 'region', mine, local) +
          '<p class="hint">需二类工程总计 ≥3 级、民心 ≥62，耗 80 金 35 物，工期 2 季。</p>',
        'upgradeCity',
        '核准升府',
      );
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
    const partners: Pair[] = foreign.map(([v, name]) => [
      v,
      name + ' · ' + diplomaticStatus(g, g.player, +v) + ' · 关系 ' + n.relations[+v],
    ]);
    html =
      '<p class="hint">本国国风：' +
      esc(traitDescription(g, g.player)) +
      '　信誉 ' +
      reputation(n) +
      '。停战期满恢复交战，和谈直接结束战争。赠礼仅增关系，能否签约另依国书分析。</p>';
    html += form(
      '外交提案',
      select('对方国家', 'partner', partners, partner) +
        select('提案', 'kind', Object.entries(treatyNames), 'trade') +
        '<div data-diplomacy-analysis class="hint"></div>' +
        '<div data-peace-terms hidden>' +
        number('向对方赔款（金）', 'indemnity', 0, 0) +
        select('割让沿边省区', 'cede', [[-1, '不割地'], ...mine], -1) +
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
      '战和决断',
      select('对方国家', 'partner', partners, partner) +
        select('国书', 'decision', [
          ['declare', '宣战'],
          ['breakPact', '解除双方条约'],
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
          const intent = leaderIntentSummary(g, nid);
          const diffLabel = difficultyNames[effectiveDifficulty(g, nid)];
          return `<div class="card"><b>${esc(name)} · ${esc(leader?.name ?? '')}</b><br><small>${esc(personality(g, nid))} · ${esc(leader?.style ?? '守诺')} · ${esc(diffLabel)} · ${esc(diplomaticStatus(g, g.player, nid))} · 关系 ${n.relations[nid]} · 信誉 ${reputation(g.nations[nid])}</small><p class="hint">${esc(intent.headline)}</p></div>`;
        })
        .join('');
    html +=
      '<h3>生效中的条约</h3>' +
      g.treaties
        .filter((t) => t.a === g.player || t.b === g.player)
        .map(
          (t) =>
            `<div class="reportline">${esc(countries[t.a === g.player ? t.b : t.a].name)}　${esc(treatyNames[t.kind])}　余 ${t.remaining} 季${t.kind === 'truce' ? '（期满恢复交战）' : t.kind === 'peace' ? '（和约保护期）' : ''}</div>`,
        )
        .join('');
  }
  if (section === '贸易') {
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
            `<div class="card"><p>${esc(countries[t.seller].name)} → ${esc(countries[t.buyer].name)}　${t.resource === 'grain' ? '粮食' : '物资'} ${t.amount}　余 ${t.remaining} 季</p><small>现价每单位 ${tradeUnitPrice(g, t.buyer, t.seller, t.resource)} 金 · ${t.blocked === null ? '线路畅通' : '线路中断'}</small>${t.blocked !== null && regions[t.blocked] ? ` <button type="button" data-target="${t.blocked}">定位断点 · ${esc(regions[t.blocked].name)}</button>` : ''}</div>`,
        )
        .join('');
  }
  if (section === '军团') {
    html = n.armies
      .map((a) => {
        const pending = a.target !== null && !(a.movedSteps && a.movedSteps > 0);
        const gen = n.talents.find((t) => t.role === 'general' && t.target === a.id);
        return `<div class="card"><h3>第 ${a.id + 1} 军　${a.troops} 人${gen ? ` · 主将 ${esc(gen.name)}` : ''}</h3><p>${esc(regions[a.region].name)} · ${a.target !== null ? (pending ? '待发往 ' : '行往 ') + esc(regions[a.target].name) : a.defending ? '驻防中' : '待命'}</p><div class="actions">${pickTarget ? `<button type="button" data-pick-target="${a.id}">地图选点行军</button>` : ''}${pending ? `<button type="button" data-cancel-army="${a.id}">撤回待发令</button>` : a.target !== null ? `<button type="button" data-defend-army="${a.id}">就地停军驻防</button>` : ''}</div></div>`;
      })
      .join('');
    html += form(
      '征募新军',
      select('征募省区', 'region', mine, local) + number('人数', 'amount', 50, 1),
      'recruit',
      '征募',
    );
    if (armyList.length) {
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
      .map(
        (items, i) =>
          `<details class="card"${(n.studying ?? 0) === i ? ' open' : ''}><summary>${lines[i]}　${n.tech[i]} / 6　${n.studying === i ? '在研 · ' : ''}${items[n.tech[i]] ?? '已完成'}</summary><p class="hint">${benefits[i]}<br>${localUse[i]}。</p><ol>${items.map((v, j) => '<li><b>' + (j < n.tech[i] ? '✓ ' : '') + v + '</b> · ' + researchEffects[i][j] + '</li>').join('')}</ol></details>`,
      )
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
    const note =
      '<p class="hint">学校共 ' +
      schools +
      ' 级，每季参与研究最多 6 级、育才最多 4 级。教育拨款另计。</p>';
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
      case 'areaTax':
        return { type: 'areaTax', macro: num('macro'), tax: num('tax') };
      case 'taxRemission':
        return { type: 'taxRemission', region: num('region'), seasons: 4 };
      case 'frontierRetention':
        return { type: 'frontierRetention', region: num('region'), grant: s('grant') === 'true' };
      case 'upgradeCity':
        return { type: 'upgradeCity', region: num('region') };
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
        return { type: s('decision') === 'declare' ? 'declare' : 'breakPact', partner: num('partner') };
      case 'gift':
        return {
          type: 'gift',
          partner: num('partner'),
          resource: s('resource') as 'gold' | 'goods',
          amount: num('amount'),
        };
      case 'treaty': {
        const kind = s('kind') as Pact,
          cede = num('cede');
        return {
          type: 'treaty',
          kind,
          partner: num('partner'),
          ...(kind === 'peace' ? { indemnity: num('indemnity'), ...(cede >= 0 ? { cede } : {}) } : {}),
        };
      }
      case 'trade':
        return {
          type: 'trade',
          partner: num('partner'),
          buy: s('side') === 'buy',
          amount: num('amount'),
          resource: s('resource') as Extract<Resource, 'grain' | 'goods'>,
          via: num('via') < 0 ? [] : [num('via')],
          seasons: num('seasons'),
        };
      case 'recruit':
        return {
          type: 'recruit',
          region: num('region'),
          amount: num('amount'),
        };
      case 'army':
        return s('mission') === 'move'
          ? { type: 'move', army: num('army'), target: num('target') }
          : { type: s('mission') === 'merge' ? 'merge' : 'defend', army: num('army') };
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
    if (f.dataset.form === 'army') {
      const target = f.querySelector('[name="target"]')?.closest('label');
      if (target) target.hidden = a.type !== 'move';
    }
    if (a.type === 'build') {
      const worth = f.querySelector<HTMLElement>('[data-build-worth]');
      if (worth) worth.textContent = previewBuildingImpact(g, g.player, a.region, a.building).worth;
    }
    if (a.type === 'treaty') {
      const box = f.querySelector<HTMLElement>('[data-diplomacy-analysis]');
      if (box) {
        const info = analyzeDiplomacy(g, g.player, a.partner, a.kind, selected >= 0 ? selected : undefined);
        box.textContent = `${info.summary}${info.routeHint ? '｜' + info.routeHint : ''}`;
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
