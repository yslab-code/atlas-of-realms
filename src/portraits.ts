// The first six plates are dedicated to named story characters. Generated people
// keep their plate across appointments and save/reload without changing the save format.
import {
  aptitude,
  previewOrder,
  talentLoyalty,
  talentStance,
  talentStanceNames,
  type Action,
  type Game,
  type Role,
  type Talent,
} from './rules.js';
import { esc, opts } from './ui-parts.js';

const originals = ['赵胜', '虞卿', '廉颇', '费祎', '谯周', '姜维'];
const discipline = { civil: '民政', science: '学术', military: '军务' };
const position: Record<Role, string> = {
  idle: '待任',
  governor: '地方官',
  inspector: '巡按',
  scholar: '学者',
  general: '将领',
  envoy: '使节',
};

function plate(g: Game, t: Talent) {
  const historic =
    !g.story?.adapted &&
    (g.story?.id === 'dingzu' || g.story?.id === 'changping');
  const known = historic ? originals.indexOf(t.name) : -1;
  if (known >= 0) return known;
  let identity = (g.world.seed ^ t.id ^ g.player) >>> 0;
  for (const character of t.name)
    identity = Math.imul(identity ^ character.charCodeAt(0), 16777619) >>> 0;
  const base = { civil: 6, science: 8, military: 10 }[t.focus];
  return base + (identity % 2);
}
function art(g: Game, t: Talent) {
  const slot = plate(g, t),
    x = ((slot % 4) * 100) / 3,
    y = Math.floor(slot / 4) * 50;
  return `<span class="portrait-plate" aria-hidden="true" style="background-position:${x}% ${y}%"></span>`;
}
function post(g: Game, t: Talent) {
  if (t.role === 'governor')
    return position[t.role] + ' · ' + (g.world.regions[t.target]?.name ?? '');
  if (t.role === 'inspector')
    return position[t.role] + ' · 第 ' + (t.target + 1) + ' 大区';
  if (t.role === 'general')
    return position[t.role] + ' · 第 ' + (t.target + 1) + ' 军';
  if (t.role === 'envoy')
    return position[t.role] + ' · 外派谋略中';
  return position[t.role];
}
export function talentBadgeHtml(g: Game, t: Talent, subtitle?: string) {
  return `<div class="memorial-speaker"><span class="portrait-thumb">${art(g, t)}</span><div><b>${esc(t.name)}</b><small>${discipline[t.focus]} · ${talentStanceNames[talentStance(t)]} · 忠心 ${talentLoyalty(t)}${subtitle ? ' · ' + esc(subtitle) : ''}</small></div></div>`;
}
export function talentRoster(g: Game) {
  const talents = g.nations[g.player].talents;
  if (!talents.length)
    return '<p class="hint">暂无在籍人才。可在学舍培养新人。</p>';
  return `<div class="roster-heading"><h3>在籍人才</h3><small>${talents.length} 人</small></div><div class="talent-roster">${talents
    .map(
      (t) =>
        `<button type="button" class="talent-card" data-inspect-talent="${t.id}" aria-label="查看${esc(t.name)}并任命"><span class="portrait-thumb">${art(g, t)}</span><span class="talent-caption"><b>${esc(t.name)}</b><small>${discipline[t.focus]} · ${talentStanceNames[talentStance(t)]} · ${position[t.role]}</small></span></button>`,
    )
    .join('')}</div>`;
}
export function talentDossier(g: Game, t: Talent, selected: number) {
  const n = g.nations[g.player],
    own = g.world.regions.filter((r) => r.owner === g.player);
  const natural: Role =
    t.focus === 'military'
      ? 'general'
      : t.focus === 'science'
        ? 'scholar'
        : 'governor';
  const role: Role = t.role === 'idle' || t.role === 'envoy' ? natural : t.role;
  const target =
    t.role === 'governor'
      ? t.target
      : (own.find((r) => r.id === selected)?.id ?? own[0]?.id);
  const macroCounts = new Map<number, number>();
  for (const r of own) macroCounts.set(r.macro, (macroCounts.get(r.macro) ?? 0) + 1);
  const macroList = Array.from(macroCounts.entries()).sort((a, b) => a[0] - b[0]);
  const macroTarget =
    t.role === 'inspector'
      ? t.target
      : (own.find((r) => r.id === selected)?.macro ?? macroList[0]?.[0] ?? 0);
  const govApt = aptitude(t, 'governor');
  const mandateNote = govApt >= 4 ? '适任极佳：委办跨季赈务可当季送足并额外安民' : govApt === 3 ? '适任稳健：委办赈务一两季分批送达' : '民政适任偏低：委办赈务需分两季缓送';
  const rewardCheck = previewOrder(g, { type: 'rewardTalent', talent: t.id });
  const studyCheck = previewOrder(g, { type: 'studyTalent', talent: t.id });
  const statusNotes: string[] = [];
  if (t.rewardedUntil && t.rewardedUntil >= g.turn) statusNotes.push(`受赏劝勉中（至第 ${t.rewardedUntil} 季）`);
  if (n.studyingTalent?.talentId === t.id) statusNotes.push(`学舍进修中（${n.studyingTalent.progress} / 4）`);
  const loy = talentLoyalty(t);
  const loyTag = loy >= 80 ? '死忠 · 适任+1' : loy >= 55 ? '信赖' : loy >= 40 ? '平平' : '心存芥蒂 · 适任-1';
  const deedsHtml = t.deeds?.length
    ? `<details class="small"><summary>功绩履历（${t.deeds.length} 条）</summary><ul>${t.deeds.slice(-6).reverse().map((d) => `<li>${esc(d)}</li>`).join('')}</ul></details>`
    : '';
  const ledgerHtml = t.ledger?.length
    ? `<details class="small" open><summary>君臣记账（忠心 ${loy} · ${loyTag}）</summary><ul>${t.ledger.slice(-4).reverse().map((d) => `<li>${esc(d)}</li>`).join('')}</ul></details>`
    : `<p class="hint">忠心：${loy}（${loyTag}）</p>`;
  const stanceLabel = talentStanceNames[talentStance(t)];
  return `<div class="talent-dossier"><figure class="portrait-leaf">${art(g, t)}<figcaption>${plate(g, t) < 6 ? '历史人物 · 艺术演绎' : '本局架空人物'}</figcaption></figure><div class="dossier-facts"><h3>${esc(t.name)}</h3><p>${discipline[t.focus]} · 才能 ${t.skill} · 政见${stanceLabel}${statusNotes.length ? ' · ' + esc(statusNotes.join(' / ')) : ''}</p><p class="hint">${esc(mandateNote)}</p><dl><div><dt>现职</dt><dd>${esc(post(g, t))}</dd></div><div><dt>致仕</dt><dd>第 ${t.retire} 季</dd></div></dl>${ledgerHtml}${deedsHtml}<form class="appointment" data-form="appoint"><label>任命职务<select name="role">${opts(
    [
      ['governor', '地方官'],
      ['inspector', '巡按（大区）'],
      ['scholar', '学者'],
      ['general', '将领'],
      ['idle', '卸任'],
    ],
    role,
  )}</select></label><label data-appointment-target="governor">治理省区<select name="province">${opts(
    own.map((r) => [r.id, r.name]),
    target,
  )}</select></label><label data-appointment-target="inspector">巡按大区<select name="macro">${opts(
    macroList.map(([m, cnt]) => [m, `第 ${m + 1} 大区（${cnt}省）`]),
    macroTarget,
  )}</select></label><label data-appointment-target="general">所领军团<select name="army">${opts(
    n.armies.map((a) => [
      a.id,
      '第 ' + (a.id + 1) + ' 军 · ' + g.world.regions[a.region].name,
    ]),
    t.target,
  )}</select></label><p class="previewline" aria-live="polite"></p><div class="actions"><button type="submit" class="primary">签发任命</button><button type="button" data-reward-talent="${t.id}"${rewardCheck.ok ? '' : ' disabled'} title="${esc(rewardCheck.message)}">赏赐(20金)</button><button type="button" data-study-talent="${t.id}"${studyCheck.ok ? '' : ' disabled'} title="${esc(studyCheck.message)}">学舍进修(25金)</button></div></form></div></div>`;
}
export function bindAppointment(
  host: HTMLElement,
  g: Game,
  t: Talent,
  apply: (a: Action) => void,
) {
  const form = host.querySelector<HTMLFormElement>('.appointment')!;
  function action(): Extract<Action, { type: 'appoint' }> {
    const fields = new FormData(form),
      role = String(fields.get('role')) as Role;
    const field =
      role === 'governor'
        ? 'province'
        : role === 'inspector'
          ? 'macro'
          : role === 'general'
            ? 'army'
            : null;
    const value = field ? fields.get(field) : null;
    return {
      type: 'appoint',
      talent: t.id,
      role,
      target: value === null || value === '' ? -1 : Number(value),
    };
  }
  function preview() {
    const a = action(),
      p = previewOrder(g, a);
    for (const element of form.querySelectorAll<HTMLElement>(
      '[data-appointment-target]',
    ))
      element.hidden = element.dataset.appointmentTarget !== a.role;
    form.querySelector<HTMLElement>('.previewline')!.textContent = p.message;
    form.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled = !p.ok;
  }
  form.addEventListener('change', preview);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const a = action();
    if (previewOrder(g, a).ok) apply(a);
  });
  const rewardBtn = host.querySelector<HTMLButtonElement>(`[data-reward-talent="${t.id}"]`);
  if (rewardBtn) rewardBtn.onclick = () => apply({ type: 'rewardTalent', talent: t.id });
  const studyBtn = host.querySelector<HTMLButtonElement>(`[data-study-talent="${t.id}"]`);
  if (studyBtn) studyBtn.onclick = () => apply({ type: 'studyTalent', talent: t.id });
  preview();
}
