import {riverDrainage,type World} from './world.js';
import {atWar, coalitionTargets, embassyContactBonus, honorTreaties, initializeDiplomacy, negotiate, personality, recordWarCapture, reputation, warScore, type War, type WarGoal} from './diplomacy.js';
import {planFront, desiredArmySize, planDiplomacy} from './strategy.js';
import {difficultyNames, ensureLeaders, effectiveDifficulty, type ConductStyle, type Difficulty, type LeaderGoal, type LeaderProfile} from './leaders.js';
export {atWar, coalitionTargets, diplomaticStatus, embassyContactBonus, personality, reputation, traitDescription, warScore, type War, type WarGoal} from './diplomacy.js';
export {difficultyNames, effectiveDifficulty, ensureLeaders, leaderIntentSummary, publicObservation, type ConductStyle, type Difficulty, type LeaderGoal, type LeaderProfile} from './leaders.js';
import {chronicle, decideStory, advanceStory, makeStory, recordStoryTrade, storyObjectives, type Story, type StoryId} from './stories.js';
import {advanceChallenge, challengeObjectives} from './challenges.js';

export type Resource = 'gold'|'grain'|'goods'|'research';
export type Building = 'warehouse'|'school'|'market'|'levee'|'fort'|'post'|'farm'|'barracks'|'embassy';
export type CitySeal = 'granary'|'commerce'|'bastion'|'academy';
export type ProvinceStance = 'normal'|'agri'|'workshop'|'reserve';
export type Focus = 'civil'|'science'|'military';
export type TalentStance = 'agri'|'frontier'|'commerce';
export type Role = 'idle'|'governor'|'scholar'|'general'|'envoy'|'inspector';
export type Pact = 'truce'|'passage'|'trade'|'alliance'|'peace'|'marriage'|'coalition'|'vassal';
export type InitialRelation = 'alliance'|'trade'|'marriage'|'rival';
export type Victory = 'unity'|'trade'|'governance'|'score'|'sandbox';
export type Playstyle = 'quick'|'deep'|'story'|'challenge';
export type EndingOutcome = 'victory'|'defeat'|'rank';
export type ChallengeId = 'challenge_pass'|'challenge_hold'|'challenge_trade'|'challenge_prefecture'|'challenge_underdog'|'challenge_coalition'|'challenge_empire';
export type AmbitionKind = 'winter_safe'|'trade_streak'|'frontier_fort'|'pop_milestone'|'peace_pact';
export interface StageAmbition {
  id:string;kind:AmbitionKind;title:string;desc:string;
  target:number;current:number;deadline:number;regions:number[];metaId?:number;
  rewardLabel:string;status:'active'|'completed'|'failed';startTurn:number;
}
export interface AmbitionOffer {
  id:string;kind:AmbitionKind;title:string;desc:string;
  target:number;deadline:number;regions:number[];metaId?:number;rewardLabel:string;
}
export interface PoliticalGrievance {
  id:string;kind:'slighted_relief'|'revoked_retention';regionId:number;talentId?:number;turn:number;note:string;
}
export interface Talent {id:number;name:string;focus:Focus;skill:number;role:Role;target:number;retire:number;deeds?:string[];rewardedUntil?:number;loyalty?:number;ledger?:string[];stance?:TalentStance}
export type LegionKind = 'infantry'|'cavalry'|'archer'|'navy';
export interface Army {
  id:number;region:number;troops:number;target:number|null;defending:boolean;against?:number;lockedUntil?:number;
  originRegion?:number;parentArmy?:number;dispatchedTurn?:number;movedSteps?:number;sieging?:number;harassing?:number;
  frontlineTroops?:number;kind?:LegionKind;veterancy?:number;morale?:number;fatigue?:number;actedTurn?:number;
}
// Keep the Changping frontline contingent with the soldiers when formations change size.
function detachTroops(army:Army,count:number){
 const frontline=army.frontlineTroops?Math.round(army.frontlineTroops*count/army.troops):0;
 if(frontline)army.frontlineTroops!-=frontline;
 army.troops-=count;
 return frontline;
}
export interface NationPolicies {
  military?:'standard'|'rotation'|'conscription';
  recruit?:'recommend'|'exam'|'merit';
  trade?:'open'|'grain_floor'|'mercantile';
  frontier?:'direct'|'jimi'|'tuntian';
}
export interface NationalEdict {
  id:string;label:string;remaining:number;
  harvestPct?:number;taxPct?:number;moraleDelta?:number;
  popGrowthPct?:number;combatPct?:number;researchBonus?:number;
  recruitDiscountPct?:number;
}
export type AutoGovernMode = 'balanced'|'agri'|'economy'|'defense';
export interface AutoGovernConfig {enabled:boolean;mode:AutoGovernMode;reserveGold:number;reserveGoods:number}
export interface Nation {
  gold:number;grain:number;goods:number;research:number;tax:number;areaTaxes?:Record<number,number>;
  budgets:{army:number;education:number;water:number};tech:number[];studying:number|null;
  talents:Talent[];armies:Army[];schooling:{focus:Focus;progress:number}|null;
  nextTalent:number;nextArmy:number;relations:number[];shortage:number;reputation?:number;
  giftCooldowns?:Record<number,number>;
  ultimatumCooldowns?:Record<number,number>;
  leader?:LeaderProfile;
  rejectedOffers?:Record<string,number>;
  policies?:NationPolicies;
  policySwitchTurns?:Record<string,number>;
  techInspire?:number[];
  studyingTalent?:{talentId:number;progress:number}|null;
  edicts?:NationalEdict[];
  autoGovern?:AutoGovernConfig;
  retiredHall?:{name:string;focus:Focus;skill:number;deeds:string[];retiredTurn:number}[];
}
export interface CityDeeds {
  stableHistory:number[];
  reliefSeasons:number;lastReliefTurn?:number;
  tradeSeasons:number;lastTradeTurn?:number;
  defenseSeasons:number;lastDefenseTurn?:number;
  garrisonStreak:number;
  schoolSeasons:number;lastSchoolTurn?:number;
}
export interface CityTierSpec {
  tier:number;name:string;gold:number;goods:number;seasons:number;
  minKinds:number;minLevels:number;stableNeeded:number;stableWindow:number;consecutiveStable?:boolean;minMorale:number;
  requirementText:string;unlockText:string;
}
export interface Province {
  population:number;food:number;morale:number;tax:number;buildings:Record<Building,number>;
  disaster:{kind:'洪水'|'旱灾'|'风暴';remaining:number}|null;
  extraRations?:number;
  cityTier?:number;
  citySeal?:CitySeal;
  stance?:ProvinceStance;
  siegeDamage?:number;
  subvertCooldown?:number;
  deeds?:CityDeeds;
  retainedTax?:boolean;
  seasonalExemption?:{turn:number;owner:number};
  cityUpgrade?:{targetTier?:number;remaining:number;seal?:CitySeal};
  lastDefense?:{turn:number;attacker:number;won:boolean;fortBonus:number;losses:number};
  buildingLog?:{turn:number;warehouseSaved?:number;postSent?:number;postTargets?:string[];leveeBlocked?:boolean;marketGold?:number;marketGoods?:number;subvertWarned?:boolean;workshopShifts?:number;workshopGoods?:number};
}
export interface Subsidy {id:string;from:number;to:number;amount:number;remaining:number}
export interface DiplomaticOperation {
  id:string;actor:number;kind:'sowDiscord'|'subvert';talentId:number;
  targetNation:number;thirdNation?:number;targetRegion?:number;remaining:number;costPaid:number;warned?:boolean;
}
export interface Mandate {
  id:string;
  nation?:number;
  kind:'relief_commission'|'tax_remission'|'frontier_retention';
  title:string;
  sponsorTalentId?:number;
  executorTalentId?:number;
  regionId:number;
  altRegionId?:number;
  quota:number;
  delivered:number;
  reservedGrain?:number;
  startTurn:number;
  expiresTurn:number;
  status:'active'|'completed'|'revoked'|'expired';
  reviewed?:boolean;
  savedTax?:number;
  actualRemittedGold?:number;
  summary?:string;
}
export interface ChronicleEntry {
  turn:number;year:number;season:string;
  kind:'mandate'|'policy'|'battle'|'building'|'frontier'|'winter'|'diplomacy';
  title:string;text:string;regions:number[];
}
export type SeasonEventSubkind =
  | 'battle'
  | 'capture'
  | 'siege'
  | 'march'
  | 'disaster'
  | 'upgrade'
  | 'tech'
  | 'diplomacy'
  | 'war'
  | 'treaty'
  | 'ambition'
  | 'mandate'
  | 'talent'
  | 'shortage'
  | 'trade'
  | 'levee'
  | 'realm_fall';
export interface SeasonEvent {
  kind:'battle'|'capture'|'move'|'diplomacy'|'governance';
  subkind?:SeasonEventSubkind;
  turn?:number;
  actorNation?:number;
  targetNation?:number;
  winnerNation?:number;
  isPlayerInvolved?:boolean;
  playerWon?:boolean;
  route?:number[];
  losses?:{attacker:number;defender:number};
  amount?:number;
  major:boolean;title:string;summary:string;region?:number;from?:number;delta?:string;factors?:string[];
}
export interface HistorySnapshot {
  year:number;turn:number;owners:number[];headline:string;
  stats?:{land:number;pop:number;gold:number;grain:number;troops:number;topLand:number;topTroops:number};
}
export interface Treaty {a:number;b:number;kind:Pact;remaining:number;against?:number;lord?:number;dissolving?:boolean}
export interface Trade {buyer:number;seller:number;resource:'grain'|'goods';amount:number;remaining:number;route:number[];via:number[];blocked:number|null;maxPrice?:number}
export interface Game {
  schemaVersion:1;world:World;player:number;turn:number;rng:number;nations:Nation[];provinces:Province[];
  treaties:Treaty[];wars?:War[];trades:Trade[];report:string[];victory:string;mode:Victory;streak:number;
  lastPlayerDeliveryTurn?:number;
  outcome?:EndingOutcome;endingRank?:number;
  modifier:boolean;modified:boolean;story:Story|null;disasterRate:number;forecast:{region:number;kind:'洪水'|'旱灾'|'风暴';upstream?:number}[];
  offers:{id:number;from:number;expires:number;label:string;action:Extract<Action,{type:'treaty'|'trade'}>}[];
  councilHistory?:Record<string,number>;
  lostProvince?:{region:number;turn:number;enemy:number};
  playstyle?:Playstyle;
  aiDifficulty?:Difficulty;
  conquestStreaks?:number[];
  mandates?:Mandate[];
  chronicleLog?:ChronicleEntry[];
  seasonEvents?:SeasonEvent[];
  challengeId?:ChallengeId;
  challengeMeta?:Record<string,number>;
  cityScale?:7;
  subsidies?:Subsidy[];
  operations?:DiplomaticOperation[];
  recentCaptures?:{nation:number;turn:number}[];
  historySnapshots?:HistorySnapshot[];
  warBattles?:{a:number;b:number;winner:number;turn:number}[];
  ambition?:StageAmbition;
  ambitionOffers?:AmbitionOffer[];
  completedAmbitions?:number;
  ambitionCooldown?:number;
  pendingGrievances?:PoliticalGrievance[];
  ambitionMilestones?:string[];
  feats?:{declaredWars?:number;famineBroker?:number;siegeBreaker?:number};
}
export interface Options {
  player:number;story?:StoryId;adapted?:boolean;victory?:Victory;disaster?:number;
  playstyle?:Playstyle;aiDifficulty?:Difficulty;difficultyOverrides?:Record<number,Difficulty>;
  initialRelations?:Record<number,InitialRelation>;challenge?:ChallengeId;
}
export interface Result {ok:boolean;message:string}
export type Action =
  | {type:'storyChoice';event:string;choice:string}
  | {type:'tax';value:number} | {type:'budget';army:number;education:number;water:number}
  | {type:'build';region:number;building:Building} | {type:'relief';regions:number[]} | {type:'transfer';from:number;to:number;amount:number}
  | {type:'policy';regions:number[];tax:number} | {type:'recruit';region:number;amount:number;kind?:LegionKind}
  | {type:'retrainArmy';army:number;kind:LegionKind}
  | {type:'areaTax';macro:number;tax:number}
  | {type:'setPolicy';category:'military'|'recruit'|'trade'|'frontier';value:string}
  | {type:'setProvinceStance';regions:number[];stance:ProvinceStance}
  | {type:'setAutoGovern';enabled:boolean;mode?:AutoGovernMode;reserveGold?:number;reserveGoods?:number}
  | {type:'move';army:number;target:number} | {type:'defend';army:number} | {type:'merge';army:number}
  | {type:'siege';army:number;target:number}
  | {type:'harass';army:number;target:number}
  | {type:'retreat';army:number}
  | {type:'demobilize';army:number;amount:number}
  | {type:'dispatch';army:number;target:number;amount:number;confirmHostile?:boolean}
  | {type:'cancelOrder';army:number}
  | {type:'modifyOrder';army:number;target:number;amount:number;confirmHostile?:boolean}
  | {type:'taxRemission';region:number;seasons?:number}
  | {type:'frontierRetention';region:number;grant:boolean}
  | {type:'upgradeCity';region:number;seal?:CitySeal}
  | {type:'relocateCapital';region:number}
  | {type:'setDifficulty';difficulty:Difficulty;nation?:number|'clearAll';clear?:boolean}
  | {type:'declare';partner:number;goal?:WarGoal} | {type:'breakPact';partner:number} | {type:'dissolveAlliance';partner:number}
  | {type:'ultimatum';partner:number;demand:'region'|'vassal';region?:number}
  | {type:'gift';partner:number;resource:'gold'|'goods';amount:number}
  | {type:'treaty';partner:number;kind:Pact;indemnity?:number;cede?:number;demandGold?:number;demandRegion?:number;against?:number}
  | {type:'trade';partner:number;resource:'grain'|'goods';amount:number;seasons:number;buy:boolean;via?:number[];maxPrice?:number}
  | {type:'subsidy';partner:number;amount:number;seasons:number}
  | {type:'cancelSubsidy';id:string}
  | {type:'sowDiscord';partner:number;third:number;talent:number}
  | {type:'subvert';region:number;talent:number}
  | {type:'counterSubvert';region:number}
  | {type:'cancelOperation';id:string}
  | {type:'research';line:number} | {type:'train';focus:Focus} | {type:'cancelTraining'}
  | {type:'appoint';talent:number;role:Role;target:number}
  | {type:'rewardTalent';talent:number}
  | {type:'studyTalent';talent:number}
  | {type:'modifier';enabled:boolean} | {type:'edit';resource:Resource;value:number}
  | {type:'answer';offer:number;accept:boolean}
  | {type:'pickAmbition';id:string};
export const legionKindNames:Record<LegionKind,string> = {
  infantry:'步卒',cavalry:'骑兵',archer:'弓弩',navy:'水师'
};
export const legionKindDesc:Record<LegionKind,string> = {
  infantry:'中坚步阵：攻打有城防城池战力 +5%，均衡耐用',
  cavalry:'铁骑突阵：平原/河谷攻势 +15%，山地 −12%，常备驻粮 +25%',
  archer:'强弩营阵：固守或山地/林地作战 +14%',
  navy:'楼船水师：涉河港或跨海渡口交战 +18%',
};
export const provinceStanceNames:Record<ProvinceStance,string> = {
  normal:'常业',agri:'劝农（+18%产粮+人口，减1物减2成税）',workshop:'官作（余粮2:4炼物资，最高+16物）',reserve:'备荒（+40仓容减灾25%，减1成税）'
};
export const treatyNames:Record<Pact,string> = {
  truce:'停战',passage:'通行',trade:'通商',alliance:'结盟',peace:'和谈',marriage:'和亲',coalition:'合纵',vassal:'附庸'
};
export const CITY_TIERS:readonly CityTierSpec[] = [
  {tier:0,name:'村落',gold:0,goods:0,seasons:0,minKinds:0,minLevels:0,stableNeeded:0,stableWindow:0,minMorale:0,requirementText:'初始聚落',unlockText:'基础征募、六种基础工程、任官与调粮'},
  {tier:1,name:'村镇',gold:20,goods:8,seasons:1,minKinds:0,minLevels:0,stableNeeded:1,stableWindow:1,minMorale:55,requirementText:'近 1 季安稳、民心 ≥55',unlockText:'出现街市田畴，解锁 1 级农庄'},
  {tier:2,name:'县城',gold:35,goods:15,seasons:1,minKinds:1,minLevels:1,stableNeeded:2,stableWindow:3,minMorale:55,requirementText:'≥1 类工程 ≥1 级、近 3 季 ≥2 季安稳',unlockText:'设立县署，解锁 2 级农庄、1 级兵营'},
  {tier:3,name:'重镇',gold:60,goods:25,seasons:1,minKinds:2,minLevels:2,stableNeeded:2,stableWindow:2,consecutiveStable:true,minMorale:60,requirementText:'≥2 类工程 ≥2 级、连续 2 季安稳、民心 ≥60',unlockText:'筑集镇城垣，解锁 2 级兵营、1 级行人馆'},
  {tier:4,name:'府城',gold:80,goods:35,seasons:2,minKinds:2,minLevels:3,stableNeeded:3,stableWindow:4,minMorale:62,requirementText:'≥2 类工程总 ≥3 级、近 4 季 ≥3 季安稳、民心 ≥62',unlockText:'设大区府署，自动统筹本大区己城余粮，解锁 2 级行人馆'},
  {tier:5,name:'都会',gold:100,goods:45,seasons:2,minKinds:3,minLevels:4,stableNeeded:4,stableWindow:6,minMorale:65,requirementText:'≥3 类工程总 ≥4 级、近 6 季 ≥4 季安稳、民心 ≥65',unlockText:'解锁农庄/兵营/行人馆 3 级、可请迁国都并累积名城事功'},
  {tier:6,name:'名城',gold:160,goods:70,seasons:3,minKinds:3,minLevels:4,stableNeeded:6,stableWindow:8,minMorale:70,requirementText:'符合事功的 2 级工程、近 8 季 ≥6 季安稳、民心 ≥70、达成一项名城事功',unlockText:'地图授永久城印、国史立传并享对应地方特许（每城限授一次）'},
];
export const CITY_SEALS:Record<CitySeal,{name:string;req:string;bonus:string}> = {
  granary:{name:'粮济四方',req:'粮仓或农庄 ≥2 级，且在 4 个不同季从本城向缺粮己城实送 ≥10 粮（源城未缺粮）',bonus:'本城驿站有余粮时，每季邻拨上限额外 +4'},
  commerce:{name:'百货通衢',req:'市场或驿站 ≥2 级，且在 4 个不同季有经本城或起讫本城的商约实际交割',bonus:'每个实交割季度，本城所属国额外入库 2 金（同季只发一次）'},
  bastion:{name:'边关柱石',req:'关城或兵营 ≥2 级，2 个不同季守住来攻或在邻敌交战时连续 4 季驻防 ≥40 且足粮',bonus:'本城固守交战时额外 +5 基础城防（不虚增兵牌人数）'},
  academy:{name:'文教之乡',req:'学校 ≥2 级，且在 4 个不同季守令在任期间本城学校参与全国育才学席',bonus:'守令在任且有学席时，全国学席进度每季额外 +1（全境封顶 +1）'},
};
export const researchItems = [
 ['轮作','选种','精耕','良种圃','复种','常平仓'],['疏渠','堤防工程','量水','分洪','圩田','流域水利'],
 ['军粮转运','整编','驻防','军需署','山地行军','常备军'],['驿路','市集','商队','港务','会票','联运']];
export const researchEffects = [
 ['各季收成提高 7%，各省仓容增加 8。','旱灾额外减免两成收成损失。','平原、河谷的收成额外提高 8%。','每级粮仓再增 20 容量。','秋收额外提高 12%。','缺粮省可从连通的国仓自动补足每季最多 12 粮。'],
 ['每级水利减轻灾情强度 3.5%。','解锁省级堤防；堤防能拦截上游洪峰。','有河省受旱时再减两成产量损失。','洪灾减少一季，洪峰传向下游的概率减半。','有堤防的河地收成再提高 10%。','河省受灾时额外减轻三成灾情强度。'],
 ['各级军务提升军团战力并节省行军粮。','整编使本部战损减轻 8%。','固守本土的军团额外提高 10% 防御。','国都粮道中断时，驻地行粮需求再降 20%。','进攻山地和丘陵时抵消守方地利。','常备军每 56 人耗驻粮 1，原为每 42 人。'],
 ['驿路使免运费的路程增加 2 区。','市场每级额外生产 1 物资。','长途商队每季可多运 20 单位。','含海运路段的商路减免 1 金运费。','会票免除全部长途运费。','同季运量上限再增 30 单位。'],
];
const resources:Resource[]=['gold','grain','goods','research'];
const buildings:Building[]=['warehouse','school','market','levee','fort','post','farm','barracks','embassy'];
export const buildingCost=(b:Building)=>{
 if(b==='fort')return {gold:35,goods:45};
 if(b==='post')return {gold:30,goods:35};
 if(b==='farm')return {gold:35,goods:20};
 if(b==='barracks')return {gold:40,goods:30};
 if(b==='embassy')return {gold:40,goods:20};
 return {gold:45,goods:18};
};
export function buildingMinTier(b:Building,nextLevel:number):number{
 if(b==='farm')return nextLevel<=1?1:nextLevel===2?2:5;
 if(b==='barracks')return nextLevel<=1?2:nextLevel===2?3:5;
 if(b==='embassy')return nextLevel<=1?3:nextLevel===2?4:5;
 return 0;
}
const focuses:Focus[]=['civil','science','military'];
const ok=(message:string):Result=>({ok:true,message});
const no=(message:string):Result=>({ok:false,message});
const int=(n:number,min:number,max:number)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const limit=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
function random(g:Game) {g.rng=(Math.imul(g.rng,1664525)+1013904223)>>>0;return g.rng/4294967296;}
const seasons=['春','夏','秋','冬'];
export function seasonName(g:Game){return '第'+(1+Math.floor((g.turn-1)/4))+'年·'+seasons[(g.turn-1)%4];}
const surnames='陆顾沈林郑李陈唐江薛宋许傅叶杨杜高庄苏钟秦谢闻卢韩陶余吕周方徐柳';
const givenFirst='景云怀安知仲昭季文子明启元长书行静清远思守绍允成';
const givenLast='衡沅实芷昭芒颐秋沐桐川澄岚仪舟宁珩棠原恬晏霖熙之';
function addTalent(n:Nation,focus:Focus,turn:number,seed:number,country:number) {
 const id=n.nextTalent++;
 let hash=seed^Math.imul(country+1,0x27d4eb2d)^Math.imul(id+1,0x9e3779b1);
 hash=Math.imul(hash^(hash>>>16),0x21f0aaad);
 hash=Math.imul(hash^(hash>>>15),0x735a2d97);
 const value=(hash^(hash>>>15))>>>0;
 const prefix=surnames[value%surnames.length]+givenFirst[(value>>>8)%givenFirst.length];
 const name=prefix+givenLast[(value>>>16)%givenLast.length];
 const stances:TalentStance[]=['agri','commerce','frontier'];
 const stance=focus==='military'?'frontier':focus==='science'?'commerce':stances[(value>>>12)%3];
 n.talents.push({id,name:n.talents.some(t=>t.name===name)?name+'·'+(id+1):name,focus,role:'idle',target:-1,skill:2+((value>>>24)%3),retire:turn+56+((value>>>21)%8),stance});
}
const defaultDeeds=(hist:number[]=[]):CityDeeds=>({
 stableHistory:hist,reliefSeasons:0,tradeSeasons:0,defenseSeasons:0,garrisonStreak:0,schoolSeasons:0
});
export function createGame(source:World,options:Options):Game {
 const world:World=JSON.parse(JSON.stringify(source));
 if(!world.countries[options.player])throw Error('开局国家不存在');
 const capitals=new Set(world.countries.map(c=>c.capital));
 const provinces:Province[]=world.regions.map(r=>{
  const initTier=capitals.has(r.id)?3:r.hub?2:r.port?1:0;
  const initHist=initTier>=3?[1,1]:initTier>=1?[1]:[];
  return {population:800+(r.id%11)*53,food:60+r.id%23,morale:68,tax:-1,
   buildings:{warehouse:0,school:0,market:0,levee:0,fort:0,post:0,farm:0,barracks:0,embassy:0},disaster:null,
   cityTier:initTier,deeds:defaultDeeds(initHist)};
 });
 const nations=world.countries.map(c=>{
  const n:Nation={gold:500,grain:350,goods:160,research:24,tax:1,budgets:{army:1,education:1,water:1},tech:[0,0,0,0],studying:null,
   talents:[],armies:[{id:0,region:c.capital,troops:90,target:null,defending:true}],schooling:null,nextTalent:0,nextArmy:1,
   relations:world.countries.map(()=>40),shortage:0};
  for(const focus of focuses)addTalent(n,focus,1,world.seed,c.id);return n;
 });
 const playstyle:Playstyle=options.playstyle??(options.story?'story':options.challenge?'challenge':'deep');
 const playerCapName=world.regions[world.countries[options.player].capital]?.name??world.countries[options.player].name;
 const playerOwned=world.regions.filter(r=>r.owner===options.player);
 const playerPop=playerOwned.reduce((s,r)=>s+provinces[r.id].population,0);
 const adjNeighbors=new Set<string>();
 for(const r of playerOwned)for(const v of r.neighbors)if(world.regions[v].owner!==options.player)adjNeighbors.add(world.countries[world.regions[v].owner].name);
 const firstReport=options.story||options.challenge
  ?['春季国报已送达。点击省区了解供粮与民情。']
  :[`治所${playerCapName}开国（辖 ${playerOwned.length} 省、人口 ${playerPop}），接壤${[...adjNeighbors].slice(0,3).join('、')||'四方'}。先巡视边关存粮与通商路口。`];
 const g:Game={schemaVersion:1,world,player:options.player,turn:1,rng:(world.seed^0x762391)>>>0,nations,provinces,treaties:[],trades:[],
 report:firstReport,victory:'',mode:options.victory??'sandbox',streak:0,modifier:false,modified:false,story:null,
 disasterRate:limit(options.disaster??(world.options.disasters/2),0,1),forecast:[],offers:[],cityScale:7,
 playstyle,aiDifficulty:options.aiDifficulty??'normal',...(options.challenge?{challengeId:options.challenge}:{})};
 if(g.mode==='trade')g.lastPlayerDeliveryTurn=0;
 if(options.story)g.story=makeStory(g,options.story,options.adapted??false);
 initializeDiplomacy(g);
 ensureLeaders(g);
 if(options.difficultyOverrides){
  for(const [k,diff] of Object.entries(options.difficultyOverrides)){
   const nid=Number(k);
   if(g.nations[nid]?.leader)g.nations[nid].leader!.difficulty=diff;
  }
 }
 if(options.initialRelations&&(!g.story||g.story.adapted)){
  for(const [k,rel] of Object.entries(options.initialRelations)){
   const nid=Number(k);
   if(!int(nid,0,g.nations.length-1)||nid===g.player)continue;
   const samePair=(a:number,b:number)=>(a===g.player&&b===nid)||(a===nid&&b===g.player);
   g.wars=(g.wars??[]).filter(w=>!samePair(w.a,w.b));
   g.treaties=g.treaties.filter(t=>!samePair(t.a,t.b));
   if(rel==='rival'){
    g.nations[g.player].relations[nid]=g.nations[nid].relations[g.player]=10;
    (g.wars??=[]).push({a:g.player,b:nid,since:1});
   }else if(rel==='alliance'){
    g.nations[g.player].relations[nid]=g.nations[nid].relations[g.player]=76;
    g.treaties.push({a:g.player,b:nid,kind:'alliance',remaining:20});
   }else if(rel==='trade'){
    g.nations[g.player].relations[nid]=g.nations[nid].relations[g.player]=58;
    g.treaties.push({a:g.player,b:nid,kind:'trade',remaining:12});
   }else if(rel==='marriage'){
    g.treaties=g.treaties.filter(t=>!(t.kind==='marriage'&&(t.a===g.player||t.b===g.player||t.a===nid||t.b===nid)));
    g.nations[g.player].relations[nid]=g.nations[nid].relations[g.player]=66;
    g.treaties.push({a:g.player,b:nid,kind:'marriage',remaining:12});
   }
  }
 }
 if(g.story?.id==='tutorial'){
  const opts=world.options;
  // Only compare runs started on the same map with the same opening diplomacy and AI settings.
  g.story.tutorialOpening=JSON.stringify([world.version,world.seed,opts.kind,opts.style,opts.size,opts.nations,
   opts.landRatio,opts.scenario,g.player,g.mode,g.disasterRate,g.story.adapted,g.aiDifficulty,
   g.nations.map(n=>[n.leader?.difficulty,n.relations]),g.treaties,g.wars]);
 }
 return g;
}
export function isGame(x:unknown):x is Game {
 if(!x||typeof x!=='object')return false;
 const g=x as Game;
 if(!(g.schemaVersion===1&&int(g.turn,1,Number.MAX_SAFE_INTEGER)&&g.world&&Array.isArray(g.world.regions)&&Array.isArray(g.world.countries)
 &&Array.isArray(g.nations)&&g.nations.length===g.world.countries.length&&int(g.player,0,g.nations.length-1)&&Array.isArray(g.provinces)&&g.provinces.length===g.world.regions.length
 &&Array.isArray(g.trades)&&Array.isArray(g.treaties)&&Array.isArray(g.report)&&Array.isArray(g.forecast)&&Array.isArray(g.offers)))return false;
 if(g.lastPlayerDeliveryTurn!==undefined&&!int(g.lastPlayerDeliveryTurn,0,g.turn))return false;
 if(g.wars!==undefined&&(!Array.isArray(g.wars)||!g.wars.every(w=>w&&int(w.a,0,g.nations.length-1)&&int(w.b,0,g.nations.length-1)&&w.a!==w.b&&int(w.since,1,g.turn))))return false;
 const c=g.story?.chronicle;
 if(c!==undefined && (!c || !c.choices || typeof c.choices!=='object' || Array.isArray(c.choices)
   || !Object.values(c.choices).every(v=>typeof v==='string')
   || ![c.volume,c.tradeTurn,c.tradeStreak,c.supplied,c.chapterStart].every(v=>Number.isSafeInteger(v)&&v>=0)))return false;
 if(!g.forecast.every(f=>f&&int(f.region,0,g.provinces.length-1)&&(f.upstream===undefined||int(f.upstream,0,g.provinces.length-1))))return false;
 if(g.councilHistory!==undefined&&(g.councilHistory===null||typeof g.councilHistory!=='object'||Array.isArray(g.councilHistory)||!Object.values(g.councilHistory).every(v=>int(v,0,Number.MAX_SAFE_INTEGER))))return false;
 if(g.lostProvince!==undefined&&(!g.lostProvince||!int(g.lostProvince.region,0,g.provinces.length-1)||!int(g.lostProvince.turn,1,Number.MAX_SAFE_INTEGER)||!int(g.lostProvince.enemy,0,g.nations.length-1)))return false;
 if(g.playstyle!==undefined&&!['quick','deep','story','challenge'].includes(g.playstyle))return false;
 if(g.aiDifficulty!==undefined&&!['easy','normal','hard','expert'].includes(g.aiDifficulty))return false;
 if(g.conquestStreaks!==undefined&&(!Array.isArray(g.conquestStreaks)||!g.conquestStreaks.every(v=>int(v,0,Number.MAX_SAFE_INTEGER))))return false;
 if(g.mandates!==undefined&&(!Array.isArray(g.mandates)||!g.mandates.every(m=>m&&typeof m.id==='string'&&int(m.regionId,0,g.provinces.length-1))))return false;
 if(g.chronicleLog!==undefined&&(!Array.isArray(g.chronicleLog)||!g.chronicleLog.every(e=>e&&typeof e.text==='string')))return false;
 if(g.subsidies!==undefined&&(!Array.isArray(g.subsidies)||!g.subsidies.every(s=>s&&typeof s.id==='string'&&int(s.from,0,g.nations.length-1)&&int(s.to,0,g.nations.length-1))))return false;
 if(g.operations!==undefined&&(!Array.isArray(g.operations)||!g.operations.every(o=>o&&typeof o.id==='string'&&int(o.actor,0,g.nations.length-1))))return false;
 if(g.historySnapshots!==undefined&&(!Array.isArray(g.historySnapshots)||!g.historySnapshots.every(h=>h&&int(h.turn,1,Number.MAX_SAFE_INTEGER)&&Array.isArray(h.owners))))return false;
 if(g.warBattles!==undefined&&(!Array.isArray(g.warBattles)||!g.warBattles.every(b=>b&&int(b.a,0,g.nations.length-1)&&int(b.b,0,g.nations.length-1))))return false;
 if(g.pendingGrievances!==undefined&&(!Array.isArray(g.pendingGrievances)||!g.pendingGrievances.every(gr=>gr&&typeof gr.id==='string'&&int(gr.regionId,0,g.provinces.length-1)&&int(gr.turn,1,Number.MAX_SAFE_INTEGER))))return false;
 if(g.ambitionMilestones!==undefined&&(!Array.isArray(g.ambitionMilestones)||!g.ambitionMilestones.every(m=>typeof m==='string')))return false;
 if(g.feats!==undefined&&(!g.feats||typeof g.feats!=='object'||Array.isArray(g.feats)))return false;
 return g.nations.every(n=>n&&(n.reputation===undefined||int(n.reputation,0,100))&&resources.every(r=>Number.isFinite(n[r]))&&Array.isArray(n.armies)&&Array.isArray(n.tech)&&Array.isArray(n.talents)&&Array.isArray(n.relations)&&!!n.budgets
 &&(n.leader===undefined||(typeof n.leader==='object'&&n.leader!==null&&typeof n.leader.name==='string'))
 &&(n.giftCooldowns===undefined||(n.giftCooldowns!==null&&typeof n.giftCooldowns==='object'&&!Array.isArray(n.giftCooldowns)&&Object.entries(n.giftCooldowns).every(([k,v])=>/^\d+$/.test(k)&&int(v,0,Number.MAX_SAFE_INTEGER))))
 &&(n.edicts===undefined||(Array.isArray(n.edicts)&&n.edicts.every(e=>e&&typeof e.id==='string'&&typeof e.label==='string'&&int(e.remaining,0,100))))
 &&(n.autoGovern===undefined||(!!n.autoGovern&&typeof n.autoGovern.enabled==='boolean'&&['balanced','agri','economy','defense'].includes(n.autoGovern.mode)&&int(n.autoGovern.reserveGold,0,999999)&&int(n.autoGovern.reserveGoods,0,999999)))
 &&(n.areaTaxes===undefined||n.areaTaxes!==null&&typeof n.areaTaxes==='object'&&!Array.isArray(n.areaTaxes)&&Object.entries(n.areaTaxes).every(([k,v])=>/^\d+$/.test(k)&&int(v,0,3))))
 &&g.provinces.every(p=>p&&Number.isFinite(p.population)&&Number.isFinite(p.food)&&!!p.buildings)
 &&g.world.regions.every((r,i)=>r&&r.id===i&&int(r.owner,0,g.nations.length-1)&&Array.isArray(r.neighbors)&&r.neighbors.every(v=>int(v,0,g.provinces.length-1)));
}
export function hasPact(g:Game,a:number,b:number,kinds:Pact[]){
 return a===b||g.treaties.some(t=>((t.a===a&&t.b===b)||(t.a===b&&t.b===a))&&(kinds.includes(t.kind)||(t.kind==='vassal'&&(kinds.includes('passage')||kinds.includes('trade')))));
}
export function addEdict(n:Nation,edict:NationalEdict){
 const clean:NationalEdict={id:edict.id,label:edict.label,remaining:Math.max(1,Math.round(edict.remaining))};
 if(edict.harvestPct)clean.harvestPct=edict.harvestPct;
 if(edict.taxPct)clean.taxPct=edict.taxPct;
 if(edict.moraleDelta)clean.moraleDelta=edict.moraleDelta;
 if(edict.popGrowthPct)clean.popGrowthPct=edict.popGrowthPct;
 if(edict.combatPct)clean.combatPct=edict.combatPct;
 if(edict.researchBonus)clean.researchBonus=edict.researchBonus;
 if(edict.recruitDiscountPct)clean.recruitDiscountPct=edict.recruitDiscountPct;
 const list=(n.edicts??=[]).filter(e=>e.id!==clean.id);
 list.push(clean);
 n.edicts=list;
}
export function edictSum(n?:Nation){
 let harvestPct=0,taxPct=0,moraleDelta=0,popGrowthPct=0,combatPct=0,researchBonus=0,recruitDiscountPct=0;
 for(const e of n?.edicts??[]){
  if(e.remaining<=0)continue;
  harvestPct+=e.harvestPct??0;taxPct+=e.taxPct??0;moraleDelta+=e.moraleDelta??0;
  popGrowthPct+=e.popGrowthPct??0;combatPct+=e.combatPct??0;
  researchBonus+=e.researchBonus??0;recruitDiscountPct+=e.recruitDiscountPct??0;
 }
 return {harvestPct,taxPct,moraleDelta,popGrowthPct,combatPct,researchBonus,recruitDiscountPct};
}
export function cityTierName(g:Game,region:number){
 const p=g.provinces[region],owner=g.world.regions[region]?.owner??-1,tier=Math.max(0,Math.min(6,p?.cityTier??0));
 if(tier===5&&owner>=0&&seat(g,owner)===region)return '都城';
 return CITY_TIERS[tier]?.name??'村落';
}
export interface CityUpgradeCheck{
 ok:boolean;currentTier:number;nextTier:number;nextName:string;gold:number;goods:number;seasons:number;
 items:{label:string;met:boolean}[];eligibleSeals:CitySeal[];sealProgress:Record<CitySeal,{ready:boolean;progress:string}>;
}
function checkCitySeals(g:Game,actor:number,region:number):Record<CitySeal,{ready:boolean;progress:string}>{
 const p=g.provinces[region],d=p.deeds??defaultDeeds(),b=p.buildings;
 const granaryBuild=(b.warehouse??0)>=2||(b.farm??0)>=2;
 const granaryReady=granaryBuild&&d.reliefSeasons>=4;
 const commerceBuild=(b.market??0)>=2||(b.post??0)>=2;
 const commerceReady=commerceBuild&&d.tradeSeasons>=4;
 const bastionBuild=(b.fort??0)>=2||(b.barracks??0)>=2;
 const bastionReady=bastionBuild&&(d.defenseSeasons>=2||d.garrisonStreak>=4);
 const academyBuild=(b.school??0)>=2;
 const academyReady=academyBuild&&d.schoolSeasons>=4;
 return {
  granary:{ready:granaryReady,progress:`送粮助邻 ${d.reliefSeasons}/4 季${granaryBuild?'':'（缺 2 级粮仓或农庄）'}`},
  commerce:{ready:commerceReady,progress:`商约交割 ${d.tradeSeasons}/4 季${commerceBuild?'':'（缺 2 级市场或驿站）'}`},
  bastion:{ready:bastionReady,progress:`守御胜战 ${d.defenseSeasons}/2 季或连戍 ${d.garrisonStreak}/4 季${bastionBuild?'':'（缺 2 级关城或兵营）'}`},
  academy:{ready:academyReady,progress:`在任育才 ${d.schoolSeasons}/4 季${academyBuild?'':'（缺 2 级学校）'}`},
 };
}
export function checkCityUpgrade(g:Game,actor:number,region:number,seal?:CitySeal):CityUpgradeCheck{
 const p=g.provinces[region],n=g.nations[actor],cur=Math.max(0,Math.min(6,p?.cityTier??0));
 if(!p||!n||g.world.regions[region]?.owner!==actor){
  return {ok:false,currentTier:cur,nextTier:cur,nextName:'无',gold:0,goods:0,seasons:0,items:[{label:'须为本国省区',met:false}],eligibleSeals:[],sealProgress:checkCitySeals(g,actor,region)};
 }
 const sealProgress=checkCitySeals(g,actor,region);
 const eligibleSeals=(Object.keys(sealProgress) as CitySeal[]).filter(k=>sealProgress[k].ready);
 if(cur>=6){
  return {ok:false,currentTier:6,nextTier:6,nextName:'已达名城',gold:0,goods:0,seasons:0,items:[{label:'已获名城最高阶，每城限授印一次',met:true}],eligibleSeals,sealProgress};
 }
 const nextTier=cur+1,spec=CITY_TIERS[nextTier],d=p.deeds??defaultDeeds();
 const hist=d.stableHistory.slice(-spec.stableWindow);
 const stableCount=hist.reduce((s,v)=>s+v,0);
 const stableMet=spec.consecutiveStable?(hist.length>=2&&hist[hist.length-1]===1&&hist[hist.length-2]===1):(stableCount>=spec.stableNeeded);
 const builtKinds=Object.values(p.buildings).filter(v=>v>0).length;
 const builtLevels=Object.values(p.buildings).reduce((s,v)=>s+v,0);
 const items:{label:string;met:boolean}[]=[];
 if(spec.minKinds>0)items.push({label:`已建工程 ≥${spec.minKinds} 类（当前 ${builtKinds}）`,met:builtKinds>=spec.minKinds});
 if(spec.minLevels>0)items.push({label:`工程总级数 ≥${spec.minLevels} 级（当前 ${builtLevels}）`,met:builtLevels>=spec.minLevels});
 items.push({label:spec.consecutiveStable?`连续 ${spec.stableNeeded} 季安稳（当前 ${hist.slice(-2).filter(Boolean).length}/2）`:`近 ${spec.stableWindow} 季安稳 ≥${spec.stableNeeded} 季（当前 ${stableCount}）`,met:stableMet});
 items.push({label:`本地民心 ≥${spec.minMorale}（当前 ${p.morale}）`,met:p.morale>=spec.minMorale});
 if(nextTier===6){
  const sealOk=seal?sealProgress[seal]?.ready:eligibleSeals.length>0;
  items.push({label:seal?`「${CITY_SEALS[seal].name}」事功达标（${sealProgress[seal].progress}）`:`达成任一名城城印事功（${eligibleSeals.length}/4）`,met:Boolean(sealOk)});
 }
 const resMet=n.gold>=spec.gold&&n.goods>=spec.goods;
 items.push({label:`经费需 ${spec.gold} 金、${spec.goods} 物资`,met:resMet});
 const upgrading=!p.cityUpgrade;
 if(!upgrading)items.push({label:`当前无在建营署（余 ${p.cityUpgrade!.remaining} 季）`,met:false});
 return {ok:items.every(x=>x.met)&&upgrading,currentTier:cur,nextTier,nextName:spec.name,gold:spec.gold,goods:spec.goods,seasons:spec.seasons,items,eligibleSeals,sealProgress};
}
export function seat(g:Game,n:number){
 const capital=g.world.countries[n].capital;
 return g.world.regions[capital].owner===n?capital:(g.world.regions.find(r=>r.owner===n)?.id??-1);
}
export function openEdge(g:Game,from:number,to:number) {
 const a=g.provinces[from].disaster?.kind,b=g.provinces[to].disaster?.kind;
 if(a==='洪水'||b==='洪水')return false;
 if(a!=='风暴'&&b!=='风暴')return true;
 return !g.world.seaLanes.some(([u,v])=>(u===from&&v===to)||(u===to&&v===from));
}
function path(g:Game,start:number,end:number,pass:(id:number)=>boolean){
 if(start<0||end<0||!g.world.regions[start]||!g.world.regions[end])return [];
 const prev=new Int32Array(g.provinces.length);prev.fill(-1);prev[start]=start;
 const queue=[start];
 for(let i=0;i<queue.length&&prev[end]<0;i++){
  const u=queue[i];for(const v of g.world.regions[u].neighbors)if(prev[v]<0&&pass(v)&&openEdge(g,u,v)){prev[v]=u;queue.push(v);}
 }
 if(prev[end]<0)return [];
 const route=[end];while(route[route.length-1]!==start)route.push(prev[route[route.length-1]]);
 return route.reverse();
}
export function supplyRoute(g:Game,actor:number,start:number,end:number){
 return path(g,start,end,id=>hasPact(g,actor,g.world.regions[id].owner,['passage','trade','alliance']));
}
export function tradeRoute(g:Game,buyer:number,seller:number,via:number[]=[]){
 let start=seat(g,buyer);const route:number[]=[];
 if(start<0||!hasPact(g,buyer,seller,['trade','alliance']))return [];
 for(const dest of [...via,seat(g,seller)]){
  const p=supplyRoute(g,buyer,start,dest);if(!p.length)return [];route.push(...(route.length?p.slice(1):p));start=dest;
 }return route;
}
const costOfStudy=(n:Nation,line:number)=>Math.max(12,20+15*n.tech[line]-(n.techInspire?.[line]?4:0));
export const talentStanceNames:Record<TalentStance,string>={agri:'重农',frontier:'重边',commerce:'重商'};
export function talentStance(t:Talent):TalentStance{
 if(t.stance)return t.stance;
 if(t.focus==='military')return 'frontier';
 if(t.focus==='science')return 'commerce';
 return (['agri','commerce','frontier'] as TalentStance[])[t.id%3];
}
export function talentLoyalty(t:Talent):number{
 return t.loyalty??65;
}
export function adjustTalentLoyalty(t:Talent,delta:number,note?:string){
 t.loyalty=limit(talentLoyalty(t)+delta,0,100);
 if(note){
  (t.ledger??=[]).push(note);
  if(t.ledger.length>4)t.ledger.shift();
 }
}
export function aptitude(t:Talent,role:Role){
 const specialty=role==='governor'||role==='envoy'||role==='inspector'?'civil':role==='scholar'?'science':'military';
 const loy=talentLoyalty(t);
 const loyMod=loy>=80?1:loy<40?-1:0;
 return Math.max(1,(t.focus===specialty?t.skill+1:t.skill)+loyMod);
}
export function rolePower(n:Nation,role:Role,target?:number) {
 return n.talents.filter(t=>t.role===role&&(target===undefined||t.target===target)).reduce((sum,t)=>sum+aptitude(t,role),0);
}
export function inspectorPower(n:Nation,macro:number){
 return rolePower(n,'inspector',macro);
}
export function addTalentDeed(t:Talent,text:string){
 (t.deeds??=[]).push(text);
 if(t.deeds.length>8)t.deeds.shift();
}
export function researchForecast(g:Game,actor:number,line:number){
 const n=g.nations[actor];
 const schools=g.world.regions.reduce((s,r)=>s+(r.owner===actor?g.provinces[r.id].buildings.school:0),0);
 const funded=n.gold>=budgetCost(g,actor);
 const baseRate=baseResearch(n,funded,schools)+rolePower(n,'scholar');
 const rate=Math.max(1,baseRate);
 const cost=costOfStudy(n,line),inspired=Boolean(n.techInspire?.[line]);
 const needed=Math.max(0,cost-n.research);
 const eta=n.tech[line]>=6?0:Math.max(1,Math.ceil(needed/rate));
 const own=g.world.regions.filter(r=>r.owner===actor);
 let highlight='已完成全部六阶研究';
 if(n.tech[line]<6){
  if(line===0){
   const farmCity=own.slice().sort((a,b)=>g.provinces[b.id].population-g.provinces[a.id].population)[0];
   highlight=farmCity?`最受益：${farmCity.name} 等产粮大城`:'提升全境农业产出与仓容';
  }else if(line===1){
   const rCity=own.find(r=>r.river||r.terrain==='河谷');
   highlight=rCity?`最受益：${rCity.name} 等沿河省区`:'本国暂无河地，主要减轻旱灾与风暴';
  }else if(line===2){
   const totalTroops=n.armies.reduce((s,a)=>s+a.troops,0);
   highlight=`现统 ${totalTroops} 兵，直接省军粮并增野战克敌`;
  }else{
   const mSum=own.reduce((s,r)=>s+g.provinces[r.id].buildings.market,0);
   highlight=`本国共有 ${mSum} 级市场，增市税并降远途运费`;
  }
 }
 return {cost,inspired,rate,eta,highlight};
}
export function addChronicle(g:Game,kind:ChronicleEntry['kind'],title:string,text:string,regions:number[]=[]){
 (g.chronicleLog??=[]).push({turn:g.turn,year:1+Math.floor((g.turn-1)/4),season:seasons[(g.turn-1)%4],kind,title,text,regions});
 if(g.chronicleLog.length>120)g.chronicleLog.splice(0,g.chronicleLog.length-120);
}
export function seasonEventPriority(e:SeasonEvent){
 return Number(e.major)*8+Number(!!e.isPlayerInvolved)*4+(e.kind==='capture'?2:e.kind==='battle'?1:0);
}
export function recordSeasonEvent(g:Game,ev:SeasonEvent){
 const list=(g.seasonEvents??=[]);
 const involved=ev.isPlayerInvolved??(ev.actorNation===g.player||ev.targetNation===g.player);
 const event={...ev,turn:ev.turn??g.turn,isPlayerInvolved:involved};
 if(list.length>=28){
  let least=0;
  for(let i=1;i<list.length;i++)if(seasonEventPriority(list[i])<seasonEventPriority(list[least]))least=i;
  if(seasonEventPriority(event)<=seasonEventPriority(list[least]))return;
  list.splice(least,1);
 }
 list.push(event);
}
export interface CombatPreview{
 ok:boolean;
 eta:number;
 rationPerSeason:number;
 totalRation:number;
 localSupply:boolean;
 verdict:'占优'|'相持'|'劣势'|'己方调防';
 primaryReason:string;
 generalNote:string;
 syncNote:string;
 route:number[];
 attackPower?:number;
 defensePower?:number;
 expectedAttackerLoss?:[number,number];
 expectedDefenderLoss?:[number,number];
 factors?:string[];
 uncertaintyNote?:string;
}
export function previewCombat(g:Game,actor:number,armyId:number,target:number,amount?:number):CombatPreview{
 const n=g.nations[actor],army=n?.armies.find(v=>v.id===armyId);
 if(!n||!army||!int(target,0,g.provinces.length-1)||army.region===target){
  return {ok:false,eta:0,rationPerSeason:0,totalRation:0,localSupply:false,verdict:'相持',primaryReason:'未选定有效目标',generalNote:'',syncNote:'',route:[]};
 }
 const send=amount??army.troops;
 const partial=send<army.troops;
 const leadGeneral=n.talents.find(t=>t.role==='general'&&t.target===army.id);
 const generalPower=partial?0:(leadGeneral?aptitude(leadGeneral,'general'):0);
 const generalNote=leadGeneral?(partial?`主将 ${leadGeneral.name} 留守母队，子队独立出征`:`主将 ${leadGeneral.name} 随军统领`):'无专任主将';
 const route=march(g,actor,army,target);
 const stores=armyStores(g,actor,army.region);
 const virtualArmy:Army={...army,troops:send};
 const need=Math.max(1,Math.ceil(ration(n,virtualArmy,generalPower)*(stores.local&&n.tech[2]>=4?.8:1)));
 const eta=Math.max(0,route.length-1);
 const totalRation=eta*need;
 if(route.length<2){
  return {ok:false,eta:0,rationPerSeason:need,totalRation:0,localSupply:stores.local,verdict:'劣势',primaryReason:'道路中断或缺乏通行条约',generalNote,syncNote:'',route};
 }
 const r=g.world.regions[target],owner=r.owner;
 const otherMoving=n.armies.filter(a=>a.id!==army.id&&a.target===target);
 let flankMult=1;
 let syncNote=otherMoving.length?'已有他军盯向此城，若非多路各≥20%同抵则各自结算，不叠加合击倍率':'';
 if(owner!==actor&&eta===1){
  const byOrigin=new Map<number,number>();
  byOrigin.set(army.region,(byOrigin.get(army.region)??0)+send);
  for(const om of otherMoving){
   if(march(g,actor,om,target).length===2)byOrigin.set(om.region,(byOrigin.get(om.region)??0)+om.troops);
  }
  if(byOrigin.size>=2){
   const total=[...byOrigin.values()].reduce((s,v)=>s+v,0);
   if([...byOrigin.values()].every(v=>v>=total*0.2)){
    flankMult=1.12;
    syncNote=`多路合围（${byOrigin.size} 路各 ≥20%）：本季协同攻城 +12%`;
   }
  }
 }
 if(owner===actor){
  return {ok:stores.stock>=need,eta,rationPerSeason:need,totalRation,localSupply:stores.local,verdict:'己方调防',primaryReason:stores.local?'粮道中断，须耗驻地存粮':'己方城池调防补强',generalNote,syncNote,route,factors:[stores.local?'断道取驻地粮':'本国补防'],uncertaintyNote:'友军调防不发生损耗'};
 }
 const defense=g.nations[owner],guard=defense.armies.filter(b=>b.region===target&&b.troops>0);
 const reserve=armyStores(g,owner,target);
 const longSup=isLongSupply(g,actor,army.region);
 const attackerPower=fieldStrength(g,actor,{...virtualArmy,defending:false},false,stores.stock,stores.local,generalPower,target)*flankMult;
 const terrainMod=terrainDefenseMod(n,r);
 const rawFort=g.provinces[target].buildings.fort??0,siegeDmg=g.provinces[target].siegeDamage??0;
 const fort=Math.max(0,rawFort-siegeDmg),noFortPen=rawFort===0?Math.min(10,siegeDmg*5):0;
 const sealBastion=(g.provinces[target].cityTier??0)>=6&&g.provinces[target].citySeal==='bastion'?5:0;
 const defGov=defense.talents.find(t=>t.role==='governor'&&t.target===target);
 const govBastion=defGov&&talentStance(defGov)==='frontier'?3:0;
 const defMoraleMod=defenseMoraleFactor(g.provinces[target].morale);
 const guardsPower=guard.reduce((sum,b)=>sum+fieldStrength(g,owner,b,true,reserve.stock,reserve.local),0);
 const oppBase=(22-noFortPen+fort*12+sealBastion+govBastion+guardsPower*defMoraleMod)*terrainMod;
 const ratio=attackerPower/Math.max(1,oppBase);
 const verdict=ratio>=1.18?'占优':ratio<=0.85?'劣势':'相持';
 const lossRate=n.tech[2]>=2?.92:1,guardLoss=defense.tech[2]>=2?.92:1;
 const oppLow=oppBase*0.9,oppHigh=oppBase*1.1;
 const atkLossLow=attackerBattleLoss(send,attackerPower,oppLow,lossRate);
 const atkLossHigh=attackerBattleLoss(send,attackerPower,oppHigh,lossRate);
 const retreat=retreatDestination(g,target,owner);
 const guardTot=guard.reduce((s,b)=>s+b.troops,0);
 const projectedGuardLoss=(captured:boolean)=>guard.reduce((sum,b)=>sum+defenderBattleLoss(b.troops,captured,retreat,attackerPower,guard.length,guardLoss),0);
 const defLossLow=projectedGuardLoss(attackerPower>=oppLow);
 const defLossHigh=projectedGuardLoss(attackerPower>=oppHigh);
 const aKind=army.kind??'infantry',aMorale=army.morale??80,aFatigue=army.fatigue??0;
 const reasons:string[]=[];
 if(flankMult>1)reasons.push('多路合围+12%');
 if(aKind!=='infantry'||(army.veterancy??0)>0)reasons.push(`${legionKindNames[aKind]}${(army.veterancy??0)>0?`(${army.veterancy}星)`:''}`);
 if(Math.abs(aMorale-80)>=8)reasons.push(`军心${aMorale}%`);
 if(aFatigue>=2)reasons.push(`疲劳−${(aFatigue-1)*5}%`);
 if(longSup)reasons.push('远线补给−6%');
 if(stores.local&&stores.stock<need*2)reasons.push('己军断粮缺补');
 if(fort+govBastion>0)reasons.push(`城防${fort}级${govBastion?'(+重边+3)':''}`);
 else if(siegeDmg>0)reasons.push(`围城已削防(${siegeDmg}层)`);
 if(Math.abs(defMoraleMod-1)>=0.03)reasons.push(`守城民心${defMoraleMod>=1?'+':''}${Math.round((defMoraleMod-1)*100)}%`);
 if(terrainMod>1)reasons.push(`${r.terrain}地利`);
 if(guard.length)reasons.push(`敌守军${guardTot}人`);
 if(guard.length)reasons.push(retreat===undefined?'当前无退路，失城时守军全部折损':`当前退路：${g.world.regions[retreat].name}，失城时余部可撤`);
 if(!reasons.length)reasons.push(verdict==='占优'?'兵力与补给占优':'双方势均');
 return {
  ok:stores.stock>=need,eta,rationPerSeason:need,totalRation,localSupply:stores.local,verdict,
  primaryReason:reasons.slice(0,2).join('、')+'；敌军本季后续调动尚未可知',
  generalNote,syncNote,route,
  attackPower:Math.round(attackerPower),
  defensePower:Math.round(oppBase),
  expectedAttackerLoss:[Math.min(atkLossLow,atkLossHigh),Math.max(atkLossLow,atkLossHigh)],
  expectedDefenderLoss:[Math.min(defLossLow,defLossHigh),Math.max(defLossLow,defLossHigh)],
  factors:reasons,
  uncertaintyNote:'含 ±10% 临阵浮动；敌方当季未落定调兵及跨季耗粮未计入',
 };
}
export function previewBuildingImpact(g:Game,actor:number,region:number,building:Building):{summary:string;worth:string}{
 const n=g.nations[actor],p=g.provinces[region],r=g.world.regions[region];
 if(!n||!p||!r)return {summary:'',worth:''};
 const cur=p.buildings[building]??0;
 if(cur>=3)return {summary:'已达三级上限',worth:'无新增边际收益'};
 if(building==='warehouse'){
  const step=n.tech[0]>=4?90:70;
  const baseCap=135+step*cur+8*n.tech[0]+25*(p.buildings.post??0)+(personality(g,actor)==='守成'?15:0)+(n.policies?.trade==='grain_floor'?25:0)+(p.stance==='reserve'?40:0);
  const nextCap=baseCap+step;
  const bal=provinceFood(g,region).balance;
  const saved=Math.max(0,Math.min(nextCap,bal)-Math.min(baseCap,Math.max(0,bal)));
  return {summary:`仓容 ${baseCap} → ${nextCap}，本季预计多留 ${saved} 粮`,worth:saved>0?`本次收成即可多留 ${saved} 粮`:'当前余粮未触及仓容，本季预计多留 0'};
 }
 if(building==='school'){
  const schools=g.world.regions.reduce((s,x)=>s+(x.owner===actor?g.provinces[x.id].buildings.school:0),0);
  const rCap=schools>=6?'研究贡献已达 6 级上限（新增 +0）':`全境学校研究 ${schools} → ${schools+1} / 6`;
  const tCap=schools>=4?'育才贡献已达 4 级上限（新增 +0）':`育才 ${schools} → ${schools+1} / 4`;
  return {summary:`${rCap}；${tCap}`,worth:schools>=6?'本级研究与育才边际收益均为 0':'可加速科技研究或人才学席'};
 }
 if(building==='market'){
  const edTax=Math.max(0.4,1+edictSum(n).taxPct);
  const stanceMult=p.stance==='agri'?0.8:p.stance==='reserve'?0.9:1;
  const rawGain=1+n.tech[3]+(personality(g,actor)==='商贸'?1:0)+(n.policies?.trade==='mercantile'?2:0);
  const goldGain=Math.max(1,Math.round(rawGain*stanceMult*edTax));
  const goodsGain=n.tech[3]>=2?2:1;
  const payback=Math.ceil(45/Math.max(1,goldGain));
  return {summary:`每季预计增收 +${goldGain} 金、+${goodsGain} 物资`,worth:`仅金币约 ${payback} 季回本，兼产紧缺物资`};
 }
 if(building==='levee'){
  const down=downstreamRegion(g,region);
  const downText=down>=0&&g.world.regions[down]?`并护下游${g.world.regions[down].name}`:'护本省河段';
  const flooding=p.disaster?.kind==='洪水'||g.forecast.some(f=>f.region===region&&f.kind==='洪水');
  return {summary:`拦截上游洪峰，${downText}`,worth:flooding?'当前或下季有洪汛预警，修堤可即时减灾':'当前晴季无洪，仅备后续防汛（本季减灾 0）'};
 }
 if(building==='fort'){
  const baseDef=cur*12,nextDef=(cur+1)*12;
  const last=p.lastDefense?`；上次守城${p.lastDefense.won?'守稳':'失守'}（关城抵消 ${p.lastDefense.fortBonus}）`:'';
  return {summary:`基础城防 ${baseDef} → ${nextDef}，守军系数 +8%/级${last}`,worth:'基础城防与驻军兵员分开计入，无驻军亦可拖延弱敌'};
 }
 if(building==='farm'){
  const minTier=buildingMinTier('farm',cur+1);
  const tierHint=(p.cityTier??0)<minTier?`（需先升至${CITY_TIERS[minTier].name}）`:'';
  const curHarvest=foodBudget(g,region,n,n.gold>=budgetCost(g,actor)).harvest;
  const nextHarvest=Math.max(curHarvest,Math.floor(curHarvest*(1+0.08/(1+(cur*0.08)))));
  const cap=135+(n.tech[0]>=4?90:70)*p.buildings.warehouse+8*n.tech[0]+25*(p.buildings.post??0)+(personality(g,actor)==='守成'?15:0);
  const bal=foodBudget(g,region,n,n.gold>=budgetCost(g,actor)).balance;
  return {summary:`本地收成基数 +${(cur+1)*8}%（秋收增量优先体现）${tierHint}`,worth:r.terrain==='山地'||bal>=cap?`山地或满仓（${bal}/${cap}）时余粮增益受限`:`当前按基数约增产 ${Math.max(1,nextHarvest-curHarvest)} 粮/季`};
 }
 if(building==='barracks'){
  const minTier=buildingMinTier('barracks',cur+1);
  const tierHint=(p.cityTier??0)<minTier?`（需先升至${CITY_TIERS[minTier].name}）`:'';
  const polDisc=(n.policies?.military==='conscription'?0.25:0)+edictSum(n).recruitDiscountPct;
  const discNow=Math.min(0.6,0.08*cur+Math.min(0.45,polDisc));
  const discNext=Math.min(0.6,0.08*(cur+1)+Math.min(0.45,polDisc));
  const cur50=Math.max(1,Math.ceil(50*(1-discNow))),next50=Math.max(1,Math.ceil(50*(1-discNext)));
  return {summary:`本地征募金钱消耗减 ${(cur+1)*8}%（募 50 人耗金 ${cur50} → ${next50}）${tierHint}`,worth:`募 50 人可省 ${Math.max(0,cur50-next50)} 金（不虚产空闲兵员）`};
 }
 if(building==='embassy'){
  const minTier=buildingMinTier('embassy',cur+1);
  const tierHint=(p.cityTier??0)<minTier?`（需先升至${CITY_TIERS[minTier].name}）`:'';
  const adjNames=r.neighbors.filter(v=>g.world.regions[v].owner!==actor).map(v=>g.world.countries[g.world.regions[v].owner].name);
  const uniq=[...new Set(adjNames)];
  return {summary:`所驻城反策反 +${(cur+1)*6}，接壤邻国使节接触 +4（同国不叠加）${tierHint}`,worth:uniq.length?`接壤${uniq.join('、')}，对邻国国书及外派均获 +4 接触修正`:'当前未接壤外国，仅提供本城反策反防卫'};
 }
 const safe=Math.ceil(p.population/48)*2+12;
 const sealExtra=(p.cityTier??0)>=6&&p.citySeal==='granary'?4:0;
 const capPost=(cur+1)*8+sealExtra;
 const spare=Math.max(0,Math.min(capPost,Math.floor(p.food-safe)));
 const needy=r.neighbors.filter(v=>g.world.regions[v].owner===actor&&openEdge(g,region,v)&&g.provinces[v].food<Math.ceil(g.provinces[v].population/48)+6).map(v=>g.world.regions[v].name);
 return {summary:`+1 金、+25 仓容，邻拨上限 ${capPost} 粮`,worth:needy.length&&spare>0?`可向${needy.join('、')}邻拨余粮（当前可拨 ${spare}）`:'本季暂无同时满足余粮与缺粮邻省的调拨（运力上限非实交量）'};
}
function refundGovernorMandate(g:Game,actor:number,talentId:number,newRole:Role,newTarget:number){
 if(!g.mandates?.length)return;
 const n=g.nations[actor];
 const t=n.talents.find(v=>v.id===talentId);
 if(!t)return;
 for(const m of g.mandates){
  if((m.nation??g.player)!==actor)continue;
  if(m.status!=='active'||m.kind!=='relief_commission'||m.executorTalentId!==talentId)continue;
  if(newRole==='governor'&&newTarget===m.regionId)continue;
  const refunded=m.reservedGrain??0;
  if(refunded>0){n.grain+=refunded;m.reservedGrain=0;}
  m.status='revoked';
  const rName=g.world.regions[m.regionId]?.name??'当地';
  m.summary=`${t.name}调离${rName}，未用额度 ${refunded} 粮退回国仓，已送达 ${m.delivered} 粮不追回`;
  brief(g,actor,m.summary+'。');
  addChronicle(g,'mandate',m.title,m.summary,[m.regionId]);
 }
}
export function march(g:Game,actor:number,army:Army,target:number){
 return path(g,army.region,target,id=>id===target||hasPact(g,actor,g.world.regions[id].owner,['passage','alliance']));
}
function bestSupplyHops(g:Game,actor:number,region:number):number{
 const cap=seat(g,actor);
 if(cap<0||region===cap)return region===cap?1:0;
 const capLen=supplyRoute(g,actor,cap,region).length;
 if(capLen===0||capLen<=7)return capLen;
 let best=capLen;
 const macro=g.world.regions[region]?.macro;
 for(const r of g.world.regions){
  if(r.owner===actor&&r.macro===macro&&(g.provinces[r.id]?.cityTier??0)>=4){
   const len=supplyRoute(g,actor,r.id,region).length;
   if(len>0&&len<best)best=len;
  }
 }
 return best;
}
export function isLongSupply(g:Game,actor:number,region:number):boolean{
 return bestSupplyHops(g,actor,region)>7;
}
function terrainDefenseMod(n:Nation,r:World['regions'][number]){
 if(n.tech[2]>=5)return 1;
 if(r.terrain==='山地')return 1.22;
 if(r.terrain==='丘陵'||r.terrain==='林地')return 1.1;
 return 1;
}
function defenseMoraleFactor(morale:number){
 return limit(0.88+(morale/100)*0.22,0.88,1.1);
}
function combatAttackLossRatio(power:number,opp:number,won:boolean){
 const r=power/Math.max(1,opp);
 if(won){
  if(r>=1.25)return 0.22;
  return 0.32-Math.max(0,(r-1)/0.25)*0.10;
 }
 if(r<=0.75)return 0.48;
 return 0.38+Math.max(0,(1-r)/0.25)*0.10;
}
function attackerBattleLoss(troops:number,power:number,opposition:number,rate:number){
 return Math.min(troops,Math.max(1,Math.ceil(combatAttackLossRatio(power,opposition,power>=opposition)*opposition*rate)));
}
function retreatDestination(g:Game,region:number,owner:number){
 const neighbors=g.world.regions[region].neighbors;
 return neighbors.find(v=>g.world.regions[v].owner===owner&&openEdge(g,region,v))??neighbors.find(v=>g.world.regions[v].owner===owner);
}
function defenderBattleLoss(troops:number,captured:boolean,retreat:number|undefined,power:number,unitCount:number,rate:number){
 if(captured)return retreat===undefined?troops:troops-Math.floor(troops*(1-.44*rate));
 return Math.min(troops,Math.ceil(power*.18*rate/unitCount));
}
function ration(n:Nation,a:Army,power=rolePower(n,'general',a.id)){
 const cavMult=a.kind==='cavalry'?1.25:1;
 return Math.max(1,Math.ceil(a.troops*cavMult/(12+n.tech[2]+power)));
}
const standingRation=(a:Army,n:Nation)=>{
 const base=n.tech[2]>=6?56:42;
 const milMult=n.policies?.military==='rotation'?1.54:n.policies?.military==='conscription'?0.83:1;
 const fronMult=n.policies?.frontier==='tuntian'&&a.target===null?1.33:1;
 const cavMult=a.kind==='cavalry'?1.25:1;
 return Math.ceil((a.troops*cavMult)/(base*milMult*fronMult));
};
export function budgetCost(g:Game,actor:number,b=g.nations[actor].budgets,landCount=g.world.regions.filter(r=>r.owner===actor).length){
 return landCount*(b.army+b.water+b.education);
}
const baseResearch=(n:Nation,funded:boolean,schools:number)=>1+(funded?n.budgets.education:0)+Math.min(6,schools)+(n.policies?.recruit==='exam'&&funded?2:0)+edictSum(n).researchBonus;
function scholarEffect(g:Game,actor:number,candidate:Talent){
 const n=g.nations[actor];
 const schools=g.world.regions.reduce((sum,r)=>sum+(r.owner===actor?g.provinces[r.id].buildings.school:0),0);
 const base=baseResearch(n,n.gold>=budgetCost(g,actor),schools);
 const old=n.talents.find(t=>t.role==='scholar');
 const rate=(t?:Talent)=>base+(t?aptitude(t,'scholar'):0);
 const line=n.studying??n.tech.findIndex(level=>level<6);
 const rates='每季研究 '+rate(old)+' → '+rate(candidate)+' 点';
 if(line<0)return rates+'，四线研究均已完成';
 const needed=Math.max(0,costOfStudy(n,line)-n.research);
 function eta(t?:Talent){
  const tenure=t?Math.max(0,t.retire-g.turn+1):0;
  const earned=tenure*rate(t);
  return Math.max(1,needed<=earned?Math.ceil(needed/rate(t)):tenure+Math.ceil((needed-earned)/base));
 }
 return rates+'，'+(n.studying===null?'若选':'在研')+researchItems[line][n.tech[line]]+'预计 '+eta(old)+' → '+eta(candidate)+' 季（按当前预算与学舍）';
}
// Disconnected home garrisons can draw their own province's food until it runs out.
// No grain can be requisitioned from a foreign population through a mere transit treaty.
function armyStores(g:Game,actor:number,region:number) {
 const province=g.provinces[region],nation=g.nations[actor];
 if(supplyRoute(g,actor,seat(g,actor),region).length)
  return {local:false,stock:nation.grain,draw:(amount:number)=>{nation.grain-=amount;}};
 const owned=g.world.regions[region].owner===actor;
 return {local:true,stock:owned?province.food:0,draw:(amount:number)=>{if(owned)province.food-=amount;}};
}
function marchRation(n:Nation,army:Army,local:boolean){
 return Math.max(1,Math.ceil(ration(n,army)*(local&&n.tech[2]>=4?.8:1)));
}
function act(g:Game,a:Action,actor:number,apply:boolean,consent=false):Result {
 const n=g.nations[actor];if(!n||!a)return no('国家或命令不存在');
 const owned=(id:number)=>int(id,0,g.provinces.length-1)&&g.world.regions[id].owner===actor;
 switch(a.type){
 case 'storyChoice':return actor===g.player?decideStory(g,a.event,a.choice,apply):no('仅执政者可批复奏议');
 case 'answer':{
  const offer=g.offers.find(v=>v.id===a.offer);
  if(actor!==g.player||!offer||typeof a.accept!=='boolean')return no('提议已失效');
  const result=a.accept?act(g,offer.action,offer.from,apply,true):ok('已婉拒提议');
  if(apply&&result.ok){
   if(!a.accept){
    const sender=g.nations[offer.from];
    const key=offer.action.type==='treaty'?'treaty:'+offer.action.kind:'trade:'+offer.action.resource+':'+offer.action.buy;
    if(sender)(sender.rejectedOffers??={})[key]=g.turn+6;
   }
   g.offers=g.offers.filter(v=>v.id!==a.offer);
  }
  return result;}
 case 'tax':if(!int(a.value,0,3))return no('税率须在零至三级之间');if(apply)n.tax=a.value;return ok('全国税率设为 '+a.value+' 级');
 case 'areaTax':{
  if(!Number.isSafeInteger(a.macro)||!int(a.tax,-1,3)||!g.world.regions.some(r=>r.macro===a.macro&&r.owner===actor))return no('请选择有本国领土的大区和有效税级');
  if(apply){if(a.tax===-1){if(n.areaTaxes)delete n.areaTaxes[a.macro];}else{(n.areaTaxes??={})[a.macro]=a.tax;}}
  return ok('第 '+(a.macro+1)+' 大区'+(a.tax===-1?'沿用全国税率':'执行 '+a.tax+' 级税率')+'，新占省自动继承，各省特例优先');}
 case 'budget':if(![a.army,a.education,a.water].every(v=>int(v,0,3)))return no('预算须在零至三级之间');
  {const b={army:a.army,education:a.education,water:a.water},cost=budgetCost(g,actor,b);
  if(apply)n.budgets=b;return ok('每省每级 1 金，本季预算共 '+cost+' 金'+(n.gold<cost?'；国库存款不足，本季预算加成暂停':''));}
 case 'policy':case 'relief':{
  if(!Array.isArray(a.regions)||!a.regions.length)return no('请选择本国省区');
  const ids=[...new Set(a.regions)];if(!ids.every(owned))return no('仅可治理本国省区');
  if(a.type==='policy'){if(!int(a.tax,-1,3))return no('无效的税率');if(apply)for(const id of ids)g.provinces[id].tax=a.tax;return ok('已调整 '+ids.length+' 区税制');}
  const capital=seat(g,actor),reachable=ids.filter(id=>supplyRoute(g,actor,capital,id).length);
  const blocked=ids.length-reachable.length;
  if(!reachable.length)return no('国都至受援区的粮道中断，须先恢复通行');
  if(n.grain<reachable.length*30)return no('每个可达区需国粮 30，共需 '+reachable.length*30);
  if(apply){
   n.grain-=reachable.length*30;
   for(const id of reachable){const p=g.provinces[id];p.food+=30;p.morale=Math.min(100,p.morale+4);}
   if(g.challengeId==='challenge_pass'&&actor===g.player&&g.challengeMeta){
    const gate=g.challengeMeta.gate??3,target=g.challengeMeta.target??7;
    if(reachable.includes(target)){
     const rPath=supplyRoute(g,actor,capital,target);
     if(rPath.includes(gate)){
      g.challengeMeta.passDelivered=(g.challengeMeta.passDelivered??0)+30;
      g.report.push('国仓赈粮实走：'+rPath.map(i=>g.world.regions[i].name).join(' → ')+'，运抵 30 粮。');
     }
    }
   }
  }
  return ok('发放国粮 '+reachable.length*30+'，覆盖 '+reachable.length+' 区'+(blocked?'；另有 '+blocked+' 区粮道中断，暂缓发放':''));}
 case 'build':{
  if(!owned(a.region)||!buildings.includes(a.building))return no('请选择本国省区和建筑');
  if(a.building==='levee'&&n.tech[1]<2)return no('堤防工程需要水利二级');
  const p=g.provinces[a.region],b=p.buildings,cur=b[a.building]??0;if(cur>=3)return no('建筑已达三级');
  const minTier=buildingMinTier(a.building,cur+1);
  if((p.cityTier??0)<minTier)return no(`建 ${cur+1} 级需本城先升至${CITY_TIERS[minTier].name}`);
  const cost=buildingCost(a.building);
  if(n.gold<cost.gold||n.goods<cost.goods)return no('建设需 '+cost.gold+' 金、'+cost.goods+' 物资');
  const impact=previewBuildingImpact(g,actor,a.region,a.building);
  if(apply){n.gold-=cost.gold;n.goods-=cost.goods;b[a.building]=cur+1;}
  return ok('消耗 '+cost.gold+' 金、'+cost.goods+' 物资，建筑升至 '+(cur+1)+' 级；'+impact.summary);}
 case 'transfer':{
  if(!owned(a.from)||!owned(a.to)||a.from===a.to||!int(a.amount,1,80))return no('请选择不同的本国起讫省区，调粮数量 1 至 80');
  const route=supplyRoute(g,actor,a.from,a.to);if(!route.length)return no('起讫省区之间粮道受阻，无法调粮');
  const src=g.provinces[a.from],dst=g.provinces[a.to];if(src.food-a.amount<15)return no('调出省须保留至少 15 存粮');
  const post=(src.buildings.post??0)+(dst.buildings.post??0);
  const fee=n.tech[3]>=5?0:Math.max(0,Math.ceil((route.length-1)/3)-Math.min(1,post));
  if(n.gold<fee)return no('调粮运费需 '+fee+' 金');
  if(apply){
   const dstNeed=provinceFood(g,a.to).balance<0||dst.food<Math.ceil(dst.population/48)+6;
   const srcNeed=provinceFood(g,a.from).balance<0;
   n.gold-=fee;src.food-=a.amount;dst.food+=a.amount;
   if(a.amount>=10&&dstNeed&&!srcNeed){
    const d=(src.deeds??=defaultDeeds());
    if(d.lastReliefTurn!==g.turn){d.lastReliefTurn=g.turn;d.reliefSeasons++;}
   }
   if(g.challengeId==='challenge_pass'&&actor===g.player&&g.challengeMeta){
    const gate=g.challengeMeta.gate??3,target=g.challengeMeta.target??7;
    if(a.to===target&&route.includes(gate)){
     g.challengeMeta.passDelivered=(g.challengeMeta.passDelivered??0)+a.amount;
     g.report.push('粮队实走：'+route.map(i=>g.world.regions[i].name).join(' → ')+'，运抵 '+a.amount+' 粮。');
    }
   }
  }
  return ok('经 '+route.length+' 区调粮 '+a.amount+' 至'+g.world.regions[a.to].name+'，运费 '+fee+' 金（'+route.map(i=>g.world.regions[i].name).join(' → ')+'）');}
 case 'recruit':{
  if(!owned(a.region)||!int(a.amount,1,10000))return no('无效的征募地点或人数');
  const kind:LegionKind=a.kind&&['infantry','cavalry','archer','navy'].includes(a.kind)?a.kind:'infantry';
  const p=g.provinces[a.region],edDisc=edictSum(n).recruitDiscountPct;
  const polDisc=(n.policies?.military==='conscription'?0.25:0)+edDisc;
  const discount=Math.min(0.45,polDisc);
  const rotGoods=n.policies?.military==='rotation'?1.2:1;
  const baseGoods=Math.ceil(a.amount/(personality(g,actor)==='扩张'?5:4)*rotGoods);
  const goodsNeed=Math.max(1,Math.ceil(baseGoods*(1-discount)));
  const barracks=p.buildings.barracks??0,goldNeed=Math.max(1,Math.ceil(a.amount*(1-Math.min(0.6,0.08*barracks+discount))));
  if(p.population-a.amount<200||n.gold<goldNeed||n.goods<goodsNeed)return no('征募需要 '+goldNeed+' 金、'+goodsNeed+' 物资，并至少保留 200 平民');
  if(apply){p.population-=a.amount;n.gold-=goldNeed;n.goods-=goodsNeed;
   const army=n.armies.find(v=>v.region===a.region&&v.target===null&&(!a.kind||(v.kind??'infantry')===kind))||(!a.kind?n.armies.find(v=>v.region===a.region&&v.target===null):undefined);
   const recruited=army??{id:n.nextArmy++,region:a.region,troops:0,target:null,defending:true,kind};
   recruited.troops+=a.amount;
   if(actor===g.player&&g.story?.id==='changping'&&!g.story.ended&&a.region===g.story.landmarks[1])recruited.frontlineTroops=(recruited.frontlineTroops??0)+a.amount;
   if(!army)n.armies.push(recruited);}
  return ok('征募'+legionKindNames[kind]+' '+a.amount+' 人，等量人口转入军队（耗 '+goldNeed+' 金'+(barracks?`〔兵营减费 ${barracks*8}%〕`:'')+(discount>0?`〔军制/诏令省费 ${Math.round(discount*100)}%〕`:'')+'、'+goodsNeed+' 物资）');}
 case 'retrainArmy':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army||army.target!==null||army.sieging!==undefined||army.harassing!==undefined)return no('仅可整编驻留中的军团');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可整编');
  if(!['infantry','cavalry','archer','navy'].includes(a.kind))return no('无效兵种');
  const curKind:LegionKind=army.kind??'infantry';
  if(curKind===a.kind)return no(`第 ${army.id+1} 军已为${legionKindNames[a.kind]}`);
  if(n.gold<15||n.goods<8)return no('整编换装需 15 金、8 物资');
  if(apply){n.gold-=15;n.goods-=8;army.kind=a.kind;}
  return ok(`第 ${army.id+1} 军整编为${legionKindNames[a.kind]}（耗 15 金、8 物资；${legionKindDesc[a.kind]}）`);}
 case 'merge':{
  const lead=n.armies.find(v=>v.id===a.army);
  if(!lead||lead.target!==null||lead.sieging!==undefined||lead.harassing!==undefined)return no('请选择驻留的主军团');
  if(lead.lockedUntil!==undefined&&lead.lockedUntil>=g.turn)return no('本季军令已定，下季方可调整');
  const others=n.armies.filter(v=>v.id!==lead.id&&v.region===lead.region&&v.target===null&&v.sieging===undefined&&v.harassing===undefined&&(v.lockedUntil===undefined||v.lockedUntil<g.turn));
  if(!others.length)return no('本省没有其他可合并的驻留军团');
  const soldiers=others.reduce((s,v)=>s+v.troops,0);
  if(apply){
   const ids=new Set(others.map(v=>v.id));lead.troops+=soldiers;
   const frontline=others.reduce((sum,v)=>sum+(v.frontlineTroops??0),0);
   if(frontline)lead.frontlineTroops=(lead.frontlineTroops??0)+frontline;
   n.armies=n.armies.filter(v=>!ids.has(v.id));
   for(const t of n.talents)if(t.role==='general'&&ids.has(t.target)){t.role='idle';t.target=-1;}
  }
  return ok('并入 '+others.length+' 支军团，共 '+soldiers+' 人；主将留任，其余将领归入候任名册');}
 case 'move':case 'defend':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可调整');
  if(a.type==='defend'){
   if(army.target!==null&&!(army.movedSteps&&army.movedSteps>0)&&army.parentArmy!==undefined){
    return act(g,{type:'cancelOrder',army:army.id},actor,apply,consent);
   }
   const wasActive=army.sieging!==undefined||army.harassing!==undefined;
   if(apply){army.target=null;delete army.against;delete army.sieging;delete army.harassing;army.defending=true;delete army.originRegion;delete army.dispatchedTurn;delete army.movedSteps;}
   return ok(army.sieging!==undefined?'已解除围城并就地驻防':army.harassing!==undefined?'已停止牵制并就地驻防':army.movedSteps?'军团在现驻地停军驻防，已行军路程与消耗不退回':wasActive?'已转入驻防':'就地驻防');
  }
  if(!int(a.target,0,g.provinces.length-1)||army.region===a.target)return no('请选择其他地区');
  const owner=g.world.regions[a.target].owner,foreign=owner!==actor;
  if(foreign&&hasPact(g,actor,owner,['truce','peace','alliance','passage','trade','marriage','coalition','vassal']))return no('与目标国有现约，须在外交中明确毁约或宣战');
  const route=march(g,actor,army,a.target);if(!route.length)return no('通路中断，需相邻目标或通行条约');
  const stores=armyStores(g,actor,army.region),need=marchRation(n,army,stores.local),cost=(route.length-1)*need;
  if(stores.stock<need)return no(stores.local?'国都粮道中断，驻地口粮不足以出发':'首季军粮不足');
  const declare=foreign&&!atWar(g,actor,owner);
  if(apply){
   if(declare)negotiate(g,{type:'declare',partner:owner},actor,true);
   delete army.sieging;delete army.harassing;
   army.target=a.target;army.against=owner;army.defending=false;
   army.originRegion=army.region;army.dispatchedTurn=g.turn;army.movedSteps=0;
  }
  return ok('预计 '+(route.length-1)+' 季，军粮约 '+cost+'；'+(stores.local?'本季粮道中断，须取驻地存粮；':'')+
   (declare?'签发即向'+g.world.countries[owner].name+'宣战':foreign?'抵达时遭遇守军':'本国行军')); }
 case 'siege':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可调整');
  if(army.target!==null)return no('请先撤销或中止当前行军令');
  if(!int(a.target,0,g.provinces.length-1)||!g.world.regions[army.region].neighbors.includes(a.target)||!openEdge(g,army.region,a.target))return no('围守仅限道路畅通的相邻敌城');
  const host=g.world.regions[a.target].owner;
  if(host===actor||!atWar(g,actor,host)||hasPact(g,actor,host,['truce']))return no('须与目标城处于正式交战且非停战期');
  const enemyGuard=g.nations[host].armies.filter(b=>b.region===a.target&&b.troops>0).reduce((s,b)=>s+b.troops,0);
  const minReq=Math.max(20,Math.ceil(enemyGuard/2));
  if(army.troops<minReq)return no(`围守削防须投足 ${minReq} 人（20 人与半数守军较高者）`);
  const stores=armyStores(g,actor,army.region),need=marchRation(n,army,stores.local);
  if(stores.stock<need)return no('围城军粮不足（每季需 '+need+' 粮）');
  if(apply){delete army.harassing;army.sieging=a.target;army.defending=false;}
  return ok(`驻军围守${g.world.regions[a.target].name}（每季耗粮 ${need}，季结削弱 1 层城防〔最多 2 层〕）`);}
 case 'harass':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可调整');
  if(army.target!==null)return no('请先撤销或中止当前行军令');
  if(!int(a.target,0,g.provinces.length-1)||!g.world.regions[army.region].neighbors.includes(a.target)||!openEdge(g,army.region,a.target))return no('牵制截粮仅限道路畅通的相邻敌城');
  const host=g.world.regions[a.target].owner;
  if(host===actor||!atWar(g,actor,host)||hasPact(g,actor,host,['truce']))return no('须与目标城处于正式交战且非停战期');
  if(army.troops<20)return no('牵制截粮需至少 20 人轻军出哨');
  const stores=armyStores(g,actor,army.region),need=marchRation(n,army,stores.local);
  if(stores.stock<need)return no('牵制军粮不足（每季需 '+need+' 粮）');
  const drain=Math.min(18,Math.floor(army.troops/4));
  if(apply){delete army.sieging;army.harassing=a.target;army.defending=false;}
  return ok(`游击牵制${g.world.regions[a.target].name}（每季耗粮 ${need}，损敌城存粮至多 ${drain}、降敌守军士气 −6）`);}
 case 'retreat':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可撤军');
  if(army.target!==null&&!(army.movedSteps&&army.movedSteps>0)&&army.parentArmy!==undefined){
   return act(g,{type:'cancelOrder',army:army.id},actor,apply,consent);
  }
  const cap=seat(g,actor);
  const atExposedBorder=army.target===null&&army.sieging===undefined&&army.harassing===undefined&&army.region!==cap&&g.world.regions[army.region].neighbors.some(v=>atWar(g,actor,g.world.regions[v].owner));
  const safeRoute=atExposedBorder&&cap>=0?supplyRoute(g,actor,army.region,cap):[];
  const safeStep=safeRoute.length>=2&&g.world.regions[safeRoute[1]].owner===actor?safeRoute[1]:-1;
  if(apply){
   army.target=null;delete army.against;delete army.sieging;delete army.harassing;army.defending=true;
   delete army.originRegion;delete army.dispatchedTurn;delete army.movedSteps;
   if(safeStep>=0)army.region=safeStep;
   army.lockedUntil=g.turn;
   army.morale=limit((army.morale??80)+4,20,100);
  }
  return ok(safeStep>=0?`敛兵退回${g.world.regions[safeStep].name}休整（不交锋，军心 +4）`:'停止攻围与行军、就地收拢固守休整（军心 +4）');}
 case 'demobilize':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army||army.target!==null||army.sieging!==undefined||army.harassing!==undefined)return no('仅可复员驻防中的军团');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可复员');
  if(!owned(army.region)||!int(a.amount,1,army.troops))return no('复员人数须在 1 至 '+army.troops+' 之间');
  const p=g.provinces[army.region],rName=g.world.regions[army.region].name;
  if(apply){
   p.population=limit(p.population+a.amount,80,12000);
   detachTroops(army,a.amount);
   if(army.troops<=0){
    n.armies=n.armies.filter(v=>v.id!==army.id);
    for(const t of n.talents)if(t.role==='general'&&t.target===army.id){t.role='idle';t.target=-1;}
   }
  }
  return ok(`复员 ${a.amount} 人归入${rName}民户（省去相应常备驻粮）`);}
 case 'dispatch':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，下季方可调整');
  if(army.target!==null)return no('该军团已有待发或行军命令，请先撤销或修改');
  if(!int(a.amount,1,army.troops))return no('派兵人数须在 1 至 '+army.troops+' 之间');
  if(!int(a.target,0,g.provinces.length-1)||army.region===a.target)return no('请选择其他目标城池');
  const owner=g.world.regions[a.target].owner,foreign=owner!==actor;
  if(foreign&&hasPact(g,actor,owner,['truce','peace','alliance','passage','trade','marriage','coalition','vassal']))return no('与'+g.world.countries[owner].name+'有现存条约，须先在国书明确解约或宣战');
  const declare=foreign&&!atWar(g,actor,owner);
  if(declare&&!a.confirmHostile)return no('出兵'+g.world.regions[a.target].name+'将向'+g.world.countries[owner].name+'正式宣战，请确认是否宣战出征');
  const preview=previewCombat(g,actor,army.id,a.target,a.amount);
  if(!preview.route.length)return no('通路中断：需相邻目标或通行条约');
  if(!preview.ok)return no(preview.localSupply?'国都粮道中断，驻地口粮不足以出发':'首季军粮不足（需 '+preview.rationPerSeason+' 粮）');
  const partial=a.amount<army.troops;
  if(apply){
   if(declare)negotiate(g,{type:'declare',partner:owner},actor,true);
   delete army.sieging;delete army.harassing;
   if(!partial){
    army.target=a.target;army.against=owner;army.defending=false;
    army.originRegion=army.region;army.dispatchedTurn=g.turn;army.movedSteps=0;
   }else{
    const frontline=detachTroops(army,a.amount);
    n.armies.push({
     id:n.nextArmy++,region:army.region,troops:a.amount,...(frontline?{frontlineTroops:frontline}:{}),target:a.target,against:owner,defending:false,
     originRegion:army.region,parentArmy:army.id,dispatchedTurn:g.turn,movedSteps:0,
     ...(army.kind?{kind:army.kind}:{}),...(army.veterancy?{veterancy:army.veterancy}:{}),
     ...(army.morale!==undefined?{morale:army.morale}:{}),...(army.fatigue?{fatigue:army.fatigue}:{}),
    });
   }
  }
  const kindLabel=declare?'宣战出征':foreign?'进攻敌城':'调兵赴援';
  return ok(`${kindLabel} ${a.amount} 人往${g.world.regions[a.target].name}，预计 ${preview.eta} 季（首季耗粮 ${preview.rationPerSeason}，共约 ${preview.totalRation}）；${preview.generalNote}`);}
 case 'cancelOrder':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army||army.target===null)return no('该军团没有待发军令');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，不可撤销');
  if((army.movedSteps??0)>0)return no('军团已开始跨季行军，不可撤回源城，请改用「就地驻防」中止后续行程');
  const troops=army.troops,regionName=g.world.regions[army.region].name;
  if(apply){
   if(army.parentArmy!==undefined){
    const mother=n.armies.find(v=>v.id===army.parentArmy&&v.region===army.region&&v.target===null)||
     n.armies.find(v=>v.id!==army.id&&v.region===army.region&&v.target===null);
    if(mother){
     mother.troops+=army.troops;
     if(army.frontlineTroops)mother.frontlineTroops=(mother.frontlineTroops??0)+army.frontlineTroops;
     n.armies=n.armies.filter(v=>v.id!==army.id);
    }else{
     army.target=null;delete army.against;army.defending=true;
     delete army.originRegion;delete army.parentArmy;delete army.dispatchedTurn;delete army.movedSteps;
    }
   }else{
    army.target=null;delete army.against;army.defending=true;
    delete army.originRegion;delete army.dispatchedTurn;delete army.movedSteps;
   }
  }
  return ok(`已撤回${regionName}待发令，释放 ${troops} 人可派兵力`);}
 case 'modifyOrder':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army||army.target===null)return no('没有可修改的待发军令');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季军令已定，不可修改');
  if((army.movedSteps??0)>0)return no('已跨季推进的军团不可按待发令重算，请先就地驻防再重新出令');
  const trial:Game=JSON.parse(JSON.stringify(g));
  const tn=trial.nations[actor];
  const ta=tn.armies.find(v=>v.id===a.army)!;
  let targetArmyId=a.army;
  if(ta.parentArmy!==undefined){
   const mother=tn.armies.find(v=>v.id===ta.parentArmy&&v.region===ta.region&&v.target===null)||
    tn.armies.find(v=>v.id!==ta.id&&v.region===ta.region&&v.target===null);
   if(mother)targetArmyId=mother.id;
  }
  const cRes=act(trial,{type:'cancelOrder',army:a.army},actor,true);
  if(!cRes.ok)return cRes;
  const dRes=act(trial,{type:'dispatch',army:targetArmyId,target:a.target,amount:a.amount,confirmHostile:a.confirmHostile},actor,true);
  if(!dRes.ok)return dRes;
  if(apply){
   g.nations=trial.nations;g.wars=trial.wars;g.treaties=trial.treaties;g.offers=trial.offers;g.report=trial.report;
  }
  return ok('已更新待发军令：'+dRes.message);}
 case 'taxRemission':{
  if(!owned(a.region))return no('请选择本国省区');
  const seasonsCount=a.seasons??4;
  if(!int(seasonsCount,1,8))return no('缓征期限须在 1 至 8 季之间');
  const p=g.provinces[a.region],r=g.world.regions[a.region];
  if((g.mandates??[]).some(m=>m.status==='active'&&m.kind==='tax_remission'&&m.regionId===a.region))return no(r.name+'已在灾区缓征期内');
  const currentTax=effectiveTax(g,a.region);
  const previewBefore=inlandRevenue(g,actor,p.population,p.morale,currentTax,p.buildings.market,n,rolePower(n,'governor',a.region),p.buildings.post??0,inspectorPower(n,r.macro),a.region);
  const previewZero=inlandRevenue(g,actor,p.population,p.morale,0,p.buildings.market,n,rolePower(n,'governor',a.region),p.buildings.post??0,inspectorPower(n,r.macro),a.region);
  const lossPerSeason=Math.max(0,previewBefore-previewZero);
  if(apply){
   const savedTax=p.tax;
   p.tax=0;
   (g.mandates??=[]).push({
    id:`remit-${a.region}-${g.turn}`,nation:actor,kind:'tax_remission',title:`${r.name}灾区缓征`,
    regionId:a.region,quota:seasonsCount,delivered:0,startTurn:g.turn,expiresTurn:g.turn+seasonsCount-1,
    status:'active',savedTax,actualRemittedGold:0,summary:`免征 ${seasonsCount} 季，到期恢复原税制`
   });
   addChronicle(g,'policy',`${r.name}缓征`,
    `诏准${r.name}缓征赋税 ${seasonsCount} 季，预计每季减收约 ${lossPerSeason} 金，期满自动恢复原税例。`,[a.region]);
  }
  return ok(`${r.name}试行缓征 ${seasonsCount} 季，预计本季减收 ${lossPerSeason} 金，期满自动恢复原税例`);}
 case 'setPolicy':{
  const valid:Record<string,string[]>={military:['standard','rotation','conscription'],recruit:['recommend','exam','merit'],trade:['open','grain_floor','mercantile'],frontier:['direct','jimi','tuntian']};
  if(!valid[a.category]?.includes(a.value))return no('无效的国策选项');
  const currentPol=(n.policies as Record<string,string>|undefined)?.[a.category];
  const repeatSwitch=currentPol!==undefined&&currentPol!==a.value&&n.policySwitchTurns?.[a.category]===g.turn;
  const switchCost=repeatSwitch?15:0;
  if(switchCost>0&&n.gold<switchCost)return no(`本季内重复改易同类国策须支 ${switchCost} 金文书改制费`);
  const desc:Record<string,string>={
   standard:'常备募兵：沿用标准军制',
   rotation:'府兵轮戍：驻粮大降 35%，人口自然成长加快，募兵耗物增 20%',
   conscription:'全民征兵：募兵金/物耗减 25%、军团战力 +8%，但常备驻粮 +20%、民心 -1/季',
   recommend:'荐举：沿用基础育才进度',
   exam:'科举定向：每季支出 4 金礼部经费，研究 +2/季，在读学席及进修 +2/季',
   merit:'军功拔擢：全军战力 +4%，每次战斗胜绩令学席 +3、研究 +4',
   open:'自由通商：不设国仓出口底线',
   grain_floor:'保粮底线：各省仓容 +25，国粮 < 120 暂停外销粮约与交割',
   mercantile:'重商兴利：商市每级额外 +2 金、运费 -35%，惟农产基数 -6%',
   direct:'中央直辖：边地按常例 12 季留税半额',
   jimi:'羁縻安边：留税延至 20 季、地方留六成税入、民心 +2 与防策反 +12',
   tuntian:'边疆军屯：20 人以上驻军省农产 +15% 且驻粮降 25%，惟市税略减',
  };
  if(apply){
   if(switchCost>0)n.gold-=switchCost;
   const pol=(n.policies??={});
   (pol as Record<string,string>)[a.category]=a.value;
   (n.policySwitchTurns??={})[a.category]=g.turn;
   if(currentPol!==a.value){
    const likes:Record<TalentStance,string[]>={agri:['tuntian','grain_floor','rotation'],commerce:['mercantile','exam'],frontier:['conscription','merit','jimi']};
    const dislikes:Record<TalentStance,string[]>={agri:['mercantile','conscription'],commerce:['grain_floor','tuntian'],frontier:['rotation']};
    for(const t of n.talents){
     const st=talentStance(t);
     if(likes[st].includes(a.value))adjustTalentLoyalty(t,3,`第${g.turn}季：国策合意 (+3)`);
     else if(dislikes[st].includes(a.value))adjustTalentLoyalty(t,-2,`第${g.turn}季：国策相左 (-2)`);
    }
   }
   if(actor===g.player)addChronicle(g,'policy','调整国策',desc[a.value]??a.value,[]);
  }
  return ok((desc[a.value]??'国策已调整')+(switchCost>0?`（本季复改支 ${switchCost} 金）`:''));}
 case 'setProvinceStance':{
  if(!Array.isArray(a.regions)||!a.regions.length)return no('请选择本国省区');
  const ids=[...new Set(a.regions)];
  if(!ids.every(owned)||!['normal','agri','workshop','reserve'].includes(a.stance))return no('无效的省区或生产方针');
  if(a.stance==='agri'&&!ids.every(rid=>(g.provinces[rid].cityTier??0)>=1&&(g.provinces[rid].buildings.farm??0)>=1)){
   return no('「劝农」须省区达村镇及以上且至少建有 1 级农庄');
  }
  if(a.stance==='workshop'&&!ids.every(rid=>(g.provinces[rid].cityTier??0)>=2&&(g.provinces[rid].buildings.market??0)>=1)){
   return no('「官作」须省区达县城及以上且至少建有 1 级市场');
  }
  if(apply){
   for(const rid of ids){
    if(a.stance==='normal')delete g.provinces[rid].stance;
    else g.provinces[rid].stance=a.stance;
   }
  }
  const extra=a.stance==='agri'&&ids.length===1?`（预计本季减 1 物资，换收成 +18% 与人口繁盛，税入八成）`:'';
  return ok(`已将 ${ids.length} 处省区地方方针设为「${provinceStanceNames[a.stance]}」${extra}`);}
 case 'frontierRetention':{
  if(!owned(a.region))return no('请选择本国边区');
  const p=g.provinces[a.region],r=g.world.regions[a.region],jimi=n.policies?.frontier==='jimi';
  if(a.grant){
   if(p.retainedTax)return no(r.name+'已准边臣留税');
   const dur=jimi?20:12;
   if(apply){
    p.retainedTax=true;
    (g.mandates??=[]).push({
     id:`frontier-${a.region}-${g.turn}`,nation:actor,kind:'frontier_retention',title:`${r.name}${jimi?'羁縻':'边臣'}留税`,
     regionId:a.region,quota:dur,delivered:0,startTurn:g.turn,expiresTurn:g.turn+dur-1,
     status:'active',summary:jimi?'羁縻抚边：留地方六成税入、民心与防策反提升':'留本地半数税入供边防军需，不含中央军私属权'
    });
    addChronicle(g,'frontier',`${r.name}边臣留税`,`准许${r.name}截留地方税入自养边防（${dur} 季）。`,[a.region]);
    for(const t of n.talents){
     const isLoc=(t.role==='governor'&&t.target===a.region)||(t.role==='general'&&n.armies.some(ar=>ar.id===t.target&&ar.region===a.region));
     if(isLoc)adjustTalentLoyalty(t,8,`第${g.turn}季：${r.name}获准留税自养 (+8)`);
    }
   }
   return ok(`准${r.name}${jimi?'依羁縻留六成税入':'边臣留半税'}养守军（期限 ${dur} 季，随时可收回）`);
  }else{
   if(!p.retainedTax)return no(r.name+'当前未行留税');
   if(apply){
    p.retainedTax=false;
    for(const m of g.mandates??[])if(m.status==='active'&&m.kind==='frontier_retention'&&m.regionId===a.region){m.status='revoked';m.summary='中央已收回留税授权，恢复全额统筹';}
    p.morale=limit(p.morale-4,0,100);
    addChronicle(g,'frontier',`${r.name}收回税权`,`收回${r.name}边臣留税权，恢复中央全额征调（地方民心 -4）。`,[a.region]);
    let localTid:number|undefined;
    for(const t of n.talents){
     const isLoc=(t.role==='governor'&&t.target===a.region)||(t.role==='general'&&n.armies.some(ar=>ar.id===t.target&&ar.region===a.region));
     if(isLoc){
      if(localTid===undefined)localTid=t.id;
      adjustTalentLoyalty(t,-10,`第${g.turn}季：${r.name}留税权被收回 (-10)`);
     }
    }
    if(actor===g.player){
     g.pendingGrievances=(g.pendingGrievances??[]).filter(gr=>!(gr.kind==='revoked_retention'&&gr.regionId===a.region));
     g.pendingGrievances.push({
      id:`rev-${a.region}-${g.turn}`,kind:'revoked_retention',regionId:a.region,
      ...(localTid!==undefined?{talentId:localTid}:{}),turn:g.turn,
      note:`第${g.turn}季强行收回${r.name}边臣留税，边防军民心存抵触`,
     });
    }
   }
   return ok(`已收回${r.name}留税授权，恢复中央全额征税与调度`);
  }}
 case 'upgradeCity':{
  if(!owned(a.region))return no('请选择本国省区');
  const p=g.provinces[a.region],r=g.world.regions[a.region];
  if((p.cityTier??0)>=6)return no(r.name+'已晋升为名城（每城限授印一次）');
  if(p.cityUpgrade)return no(r.name+'正在营造中，余 '+p.cityUpgrade.remaining+' 季完工');
  const check=checkCityUpgrade(g,actor,a.region,a.seal);
  const pickedSeal=check.nextTier===6?(a.seal??check.eligibleSeals[0]):undefined;
  if(check.nextTier===6&&a.seal&&!check.eligibleSeals.includes(a.seal))return no(`「${CITY_SEALS[a.seal].name}」事功或前置工程尚未达标`);
  if(!check.ok){
   const firstFail=check.items.find(x=>!x.met)?.label??'尚有未达标条件';
   return no(`升为${check.nextName}尚差：${firstFail}`);
  }
  if(apply){
   n.gold-=check.gold;n.goods-=check.goods;
   p.cityUpgrade={targetTier:check.nextTier,remaining:check.seasons,...(pickedSeal?{seal:pickedSeal}:{})};
   addChronicle(g,'building',`${r.name}请升${check.nextName}`,`${r.name}核准兴建，晋升${check.nextName}${pickedSeal?`（拟授「${CITY_SEALS[pickedSeal].name}」印）`:''}，工期 ${check.seasons} 季。`,[a.region]);
  }
  return ok(`核准${r.name}升为${check.nextName}（耗 ${check.gold} 金、${check.goods} 物资，工期 ${check.seasons} 季${pickedSeal?`，拟授「${CITY_SEALS[pickedSeal].name}」`:''}）`);}
 case 'relocateCapital':{
  if(!owned(a.region))return no('请选择本国省区');
  const p=g.provinces[a.region],r=g.world.regions[a.region];
  if((p.cityTier??0)<5)return no(r.name+'须先升至都会方可请迁国都');
  if(g.world.countries[actor].capital===a.region)return no(r.name+'已是当前国都');
  if(p.disaster)return no(r.name+'正在受灾期间，不宜迁都');
  if(n.gold<100)return no('迁都仪制与营缮需 100 金');
  if(apply){
   n.gold-=100;
   g.world.countries[actor].capital=a.region;
   addChronicle(g,'policy',`定鼎迁都${r.name}`,`诏准自原都迁鼎${r.name}，重定京畿粮道与中枢。`,[a.region]);
  }
  return ok(`迁定国都至${r.name}（耗 100 金，全国常平粮道将以新都为起点重算）`);}
 case 'setDifficulty':{
  if(actor!==g.player)return no('仅玩家可调难度');
  if(a.nation==='clearAll'){
   if(apply)for(const nat of g.nations)if(nat.leader)delete nat.leader.difficulty;
   return ok('已清除全部国别难度覆盖，各国沿用全局设定');
  }
  if(a.nation!==undefined){
   if(!int(a.nation,0,g.nations.length-1)||a.nation===g.player)return no('无效目标国家');
   if(a.clear){
    if(apply&&g.nations[a.nation].leader)delete g.nations[a.nation].leader!.difficulty;
    return ok(`已清除${g.world.countries[a.nation].name}的单独难度覆盖`);
   }
   if(!['easy','normal','hard','expert'].includes(a.difficulty))return no('无效难度');
   if(apply){ensureLeaders(g);g.nations[a.nation].leader!.difficulty=a.difficulty;}
   return ok(g.world.countries[a.nation].name+'难度设为 '+difficultyNames[a.difficulty]+'（下一规划轮生效）');
  }
  if(!['easy','normal','hard','expert'].includes(a.difficulty))return no('无效难度');
  if(apply)g.aiDifficulty=a.difficulty;
  return ok('全体对手强度设为 '+difficultyNames[a.difficulty]+'（下一规划轮生效）');}
 case 'declare':case 'breakPact':case 'dissolveAlliance':case 'ultimatum':case 'treaty':case 'gift':{
  const result=negotiate(g,a,actor,apply,consent);
  if(apply&&result.ok&&a.type!=='gift')for(const trade of g.trades)refreshTradeRoute(g,trade);
  return result;}
 case 'subsidy':{
  if(!int(a.partner,0,g.nations.length-1)||a.partner===actor||seat(g,a.partner)<0)return no('请选择有效受援国');
  if(atWar(g,actor,a.partner))return no('交战国不可签发持续资助');
  if(!int(a.amount,10,100)||!int(a.seasons,2,8))return no('每季资助须为 10 至 100 金，期限 2 至 8 季');
  if(n.gold<a.amount)return no(`国库当前不足支付首季资助 ${a.amount} 金`);
  const partnerName=g.world.countries[a.partner].name;
  if(apply){
   (g.subsidies??=[]).push({id:`sub-${actor}-${a.partner}-${g.turn}`,from:actor,to:a.partner,amount:a.amount,remaining:a.seasons});
   brief(g,actor,`已设立对${partnerName}每季 ${a.amount} 金的持续资助（${a.seasons} 季），季末兑付。`);
  }
  return ok(`每季末向${partnerName}拨付 ${a.amount} 金（共 ${a.seasons} 季，受援期间关系逐季 +2）`);}
 case 'cancelSubsidy':{
  const idx=(g.subsidies??[]).findIndex(s=>s.id===a.id&&s.from===actor);
  if(idx<0)return no('未找到该项本国发起的持续资助');
  const targetName=g.world.countries[g.subsidies![idx].to]?.name??'邻邦';
  if(apply)g.subsidies!.splice(idx,1);
  return ok(`已终止对${targetName}的持续资助`);}
 case 'sowDiscord':{
  if(!int(a.partner,0,g.nations.length-1)||!int(a.third,0,g.nations.length-1)||a.partner===actor||a.third===actor||a.partner===a.third)return no('请选择两个不同的外国');
  if(seat(g,a.partner)<0||seat(g,a.third)<0)return no('目标国已无领土');
  if((g.operations??[]).some(o=>o.actor===actor))return no('本国已有外派谋略进行中（每国同季限一项）');
  const t=n.talents.find(v=>v.id===a.talent&&v.role==='idle');
  if(!t)return no('请选择一名候任（闲置）人才担任使节');
  if(n.gold<30)return no('外派离间需经费 30 金');
  const pName=g.world.countries[a.partner].name,tName=g.world.countries[a.third].name;
  if(apply){
   n.gold-=30;t.role='envoy';t.target=a.partner;
   (g.operations??=[]).push({id:`op-${actor}-${g.turn}-sow`,actor,kind:'sowDiscord',talentId:t.id,targetNation:a.partner,thirdNation:a.third,remaining:2,costPaid:30});
   addChronicle(g,'diplomacy',`遣${t.name}离间${pName}${tName}`,`拨银 30 金遣使离间${pName}与${tName}，预计 2 季回报。`,[]);
  }
  return ok(`遣 ${t.name} 离间${pName}与${tName}（耗 30 金，2 季后大幅降其交情）`);}
 case 'subvert':{
  if(!int(a.region,0,g.provinces.length-1))return no('请选择有效目标城池');
  const r=g.world.regions[a.region],pTarget=g.provinces[a.region],targetOwner=r.owner;
  if(targetOwner===actor)return no('不可策反本国城池');
  if((pTarget.subvertCooldown??0)>g.turn)return no(`${r.name}戒备未消，须待第 ${pTarget.subvertCooldown} 季后方可再遣密使`);
  if(seat(g,targetOwner)===a.region||g.world.countries[targetOwner].capital===a.region)return no('不可策反他国国都');
  if(!r.neighbors.some(v=>g.world.regions[v].owner===actor))return no('仅可策反与本国接壤的他国非首府边城');
  if(hasPact(g,actor,targetOwner,['alliance','marriage','vassal']))return no('与'+g.world.countries[targetOwner].name+'尚有同盟、和亲或附庸现约，不可策反其城');
  if((g.operations??[]).some(o=>o.actor===actor))return no('本国已有外派谋略进行中（每国同季限一项）');
  const t=n.talents.find(v=>v.id===a.talent&&v.role==='idle');
  if(!t)return no('请选择一名候任（闲置）人才担任密使');
  if(n.gold<60)return no('外派策反需经费 60 金');
  const bonus=embassyContactBonus(g,actor,targetOwner);
  if(apply){
   n.gold-=60;t.role='envoy';t.target=a.region;
   (g.operations??=[]).push({id:`op-${actor}-${g.turn}-sub`,actor,kind:'subvert',talentId:t.id,targetNation:targetOwner,targetRegion:a.region,remaining:3,costPaid:60});
   addChronicle(g,'diplomacy',`密图${r.name}`,`拨银 60 金遣 ${t.name} 赴${r.name}筹谋内应（共 3 季；第 2 季起守方可得风声预警）。`,[a.region]);
  }
  return ok(`遣 ${t.name} 策反${r.name}（耗 60 金，3 季成事；第 2 季将向守方显露预警${bonus?'；行人馆接触 +'+bonus:''}）`);}
 case 'counterSubvert':{
  if(!owned(a.region))return no('请选择本国省区');
  if(n.gold<25)return no('查访反制需 25 金');
  const r=g.world.regions[a.region],p=g.provinces[a.region];
  const hits=(g.operations??[]).filter(o=>o.kind==='subvert'&&o.targetRegion===a.region);
  if(apply){
   n.gold-=25;
   if(hits.length){
    for(const op of hits){
     const foe=g.nations[op.actor];
     const env=foe?.talents.find(v=>v.id===op.talentId);
     if(env){env.role='idle';env.target=-1;}
     if(foe)foe.reputation=limit((foe.reputation??60)-8,0,100);
     brief(g,op.actor,`${r.name}策反事败，守方查获密使，本国信誉 -8。`);
    }
    const hitIds=new Set(hits.map(h=>h.id));
    g.operations=(g.operations??[]).filter(o=>!hitIds.has(o.id));
    p.morale=limit(p.morale+4,0,100);
    p.subvertCooldown=g.turn+6;
    if(p.buildingLog)delete p.buildingLog.subvertWarned;
    addChronicle(g,'diplomacy',`${r.name}破获策反`,`在${r.name}捕退外使、消弭内变，本地民心 +4。`,[a.region]);
   }else{
    p.morale=limit(p.morale+1,0,100);
   }
  }
  return hits.length
   ?ok(`耗 25 金在${r.name}破获 ${hits.length} 起策反阴谋，敌使被逐、本地民心 +4`)
   :ok(`耗 25 金巡防查访${r.name}（当前未见实据，民心 +1）`);}
 case 'cancelOperation':{
  const idx=(g.operations??[]).findIndex(o=>o.id===a.id&&o.actor===actor);
  if(idx<0)return no('未找到该项外派谋略');
  const op=g.operations![idx];
  const env=n.talents.find(v=>v.id===op.talentId);
  if(apply){
   if(env){env.role='idle';env.target=-1;}
   g.operations!.splice(idx,1);
  }
  return ok(`已召回 ${env?.name??'使节'} 并中止外派谋略（已拨经费 ${op.costPaid} 金不退）`);}
 case 'trade':{
  const cap=tradeCapacity(g,actor);
  if(!int(a.partner,0,g.nations.length-1)||a.partner===actor||!['grain','goods'].includes(a.resource)||!int(a.seasons,1,12)||!int(a.amount,1,cap)||typeof a.buy!=='boolean')return no('贸易数量、货物或期限不符，本国每季运量上限 '+cap);
  if(!a.buy&&a.resource==='grain'&&n.policies?.trade==='grain_floor'&&n.grain<120)return no('本国现行「限粮出口」国策，国粮低于 120 时禁止新签售粮约');
  if(a.maxPrice!==undefined&&!int(a.maxPrice,1,10))return no('最高买价限价须在 1 至 10 金之间');
  const buyer=a.buy?actor:a.partner,seller=a.buy?a.partner:actor;
  if(!Array.isArray(a.via??[])||(a.via?.length??0)>g.provinces.length)return no('途经地无效');
  const route=tradeRoute(g,buyer,seller,a.via);if(!route.length)return no('暂无商路，请取得通商及沿途通行权');
  const price=tradeUnitPrice(g,buyer,seller,a.resource),freight=tradeFreight(g,buyer,route),totalCost=a.amount*price+freight;
  let committedGold=0,committedStock=0,committedGoodsIn=0;
  for(const t of g.trades){
   if(t.remaining<=0||t.blocked!==null)continue;
   if(t.buyer===buyer){
    committedGold+=t.amount*tradeUnitPrice(g,t.buyer,t.seller,t.resource)+tradeFreight(g,t.buyer,t.route);
    if(t.resource==='goods')committedGoodsIn+=t.amount;
   }
   if(t.seller===seller&&t.resource===a.resource)committedStock+=t.amount;
  }
  if(g.nations[buyer].gold<committedGold+totalCost||g.nations[seller][a.resource]<committedStock+a.amount)
   return no('计入已有合约预留后，现有货物或买方金钱不足，本季新约需 '+totalCost+' 金');
  if(!consent){
   if(buyer!==actor){
    const aiBuyer=g.nations[buyer],buyLand=Math.max(1,g.world.regions.filter(r=>r.owner===buyer).length);
    const goldFloor=budgetCost(g,buyer)*2+40;
    if(aiBuyer.gold-committedGold-totalCost<goldFloor)return no(g.world.countries[buyer].name+'国库须保留经费底线，拒绝签此购约');
    if(a.resource==='grain'){
     const wantsGrain=aiBuyer.shortage>0||aiBuyer.grain<buyLand*35||(price<=2&&aiBuyer.grain<buyLand*55);
     if(!wantsGrain)return no(g.world.countries[buyer].name+'存粮尚足，不愿购入粮食');
    }else{
     const maxGoodsIn=Math.max(12,buyLand*2);
     if(aiBuyer.goods>=Math.min(100,buyLand*10)||committedGoodsIn+a.amount>maxGoodsIn)return no(g.world.countries[buyer].name+'物资充裕或季购已达上限，拒绝再购');
    }
   }
   if(seller!==actor){
    const aiSeller=g.nations[seller],sellLand=Math.max(1,g.world.regions.filter(r=>r.owner===seller).length);
    const reserve=a.resource==='grain'?Math.min(60,sellLand*5):Math.min(24,sellLand*2);
    if(aiSeller[a.resource]-committedStock-a.amount<reserve)return no(g.world.countries[seller].name+'须保留应急库存（至少 '+reserve+'），拒绝再售');
   }
  }
  if(apply)g.trades.push({buyer,seller,resource:a.resource,amount:a.amount,remaining:a.seasons,route,via:[...(a.via??[])],blocked:null,...(a.maxPrice!==undefined&&a.buy?{maxPrice:a.maxPrice}:{})});
  return ok('每季交割 '+a.amount+' 单位，现价每单位 '+price+' 金，运费 '+freight+' 金，经过 '+route.length+' 区；依交割时市价结算'+(a.maxPrice!==undefined&&a.buy?`（限价 ≤${a.maxPrice} 金）`:''));}
 case 'research':if(!int(a.line,0,3)||n.tech[a.line]>=6)return no('该路线已完成或无效');if(n.studying!==null)return no('已有在研项目');
  if(apply)n.studying=a.line;
  {const fc=researchForecast(g,actor,a.line);
   return ok(`${researchItems[a.line][n.tech[a.line]]}需 ${fc.cost} 点${fc.inspired?'（含实践启发 −4）':''}，约 ${fc.eta} 季完成；${fc.highlight}`);}
 case 'train':if(!focuses.includes(a.focus)||n.schooling)return no('培养方向无效或已有在读人才');if(n.gold<25)return no('办学需 25 金');
  if(n.budgets.education===0&&!g.world.regions.some(r=>r.owner===actor&&g.provinces[r.id].buildings.school))return no('培养需教育预算或本国学校，每季至少 1 点进度');
  if(apply){n.gold-=25;n.schooling={focus:a.focus,progress:0};}return ok('开设学席，需 8 点培养进度');
 case 'cancelTraining':if(!n.schooling)return no('没有在读人才');
  if(apply)n.schooling=null;return ok('停办本期学席，已用经费与进度不退还');
 case 'appoint':{
  const t=n.talents.find(v=>v.id===a.talent);if(!t||!['idle','governor','scholar','general','inspector'].includes(a.role))return no('任命无效');
  if(a.role==='governor'&&!owned(a.target)||a.role==='general'&&!n.armies.some(v=>v.id===a.target))return no('任职目标无效');
  if(a.role==='inspector'&&(!Number.isSafeInteger(a.target)||!g.world.regions.some(r=>r.owner===actor&&r.macro===a.target)))return no('所选大区尚无本国领土');
  const target=['idle','scholar'].includes(a.role)?-1:a.target;
  if(a.role!=='idle'&&n.talents.some(v=>v.id!==t.id&&v.role===a.role&&v.target===target))return no('该职已有人担任，请先卸任');
  const power=aptitude(t,a.role);
  let effect:string;
  if(a.role==='scholar')effect='任学者，'+scholarEffect(g,actor,t);
  else if(a.role==='inspector')effect=`任第 ${target+1} 大区巡抚，辖区产粮 +3%、税入 +1 金，季末大区统筹 16 粮（小国亦可跨城调粮）`;
  else if(a.role==='general'){
   const unit=n.armies.find(v=>v.id===target)!,base=standingRation(unit,n);
   effect='任军团 '+(unit.id+1)+' 将领，驻防每季 '+base+' 粮，行军每季总需 '+(base+ration(n,unit))+' → '+(base+ration(n,unit,power))+' 粮（按当前兵力）';
  }else effect=a.role==='idle'?'卸任':'任地方官，辖区产粮增加 '+power*5+'%，地方税入增加 '+power+' 金（须征税），有粮时民心每季额外 +1，灾损人口减免 '+power*10+'%';
  if(t.role==='envoy')effect+='（将提前召回外派使节并中止该项谋略）';
  if(apply){
   refundGovernorMandate(g,actor,t.id,a.role,target);
   if(t.role==='envoy'&&g.operations?.length){
    g.operations=g.operations.filter(o=>!(o.actor===actor&&o.talentId===t.id));
   }
   t.role=a.role;t.target=target;
  }
  return ok(t.name+effect);}
 case 'rewardTalent':{
  const t=n.talents.find(v=>v.id===a.talent);
  if(!t)return no('未找到该人才');
  if((t.rewardedUntil??0)>g.turn)return no(`${t.name}近期已受赏赐，须待第 ${t.rewardedUntil} 季后`);
  if(n.gold<20)return no('赏赐有功之臣需 20 金');
  if(apply){
   n.gold-=20;t.rewardedUntil=g.turn+8;
   if(t.role==='governor'&&owned(t.target)){
    g.provinces[t.target].morale=limit(g.provinces[t.target].morale+4,0,100);
   }else if(t.role==='inspector'){
    for(const r of g.world.regions)if(r.owner===actor&&r.macro===t.target)g.provinces[r.id].morale=limit(g.provinces[r.id].morale+2,0,100);
   }else if(t.role==='general'){
    const arm=n.armies.find(v=>v.id===t.target);
    if(arm&&owned(arm.region))g.provinces[arm.region].morale=limit(g.provinces[arm.region].morale+3,0,100);
   }else n.research+=4;
   addTalentDeed(t,`第${1+Math.floor((g.turn-1)/4)}年：受赐励勉`);
   adjustTalentLoyalty(t,12,`第${g.turn}季：获朝廷赐金赏励 (+12)`);
  }
  return ok(`赐 ${t.name} 20 金（提振所辖民心或研究，冷却 8 季）`);}
 case 'studyTalent':{
  const t=n.talents.find(v=>v.id===a.talent);
  if(!t||t.role==='envoy')return no('未找到可进修的国内人才');
  if(t.skill>=5)return no(`${t.name}才能已达 5 级上限`);
  if(n.schooling||n.studyingTalent)return no('学舍正在占用中（同季仅限培养新人或旧臣进修一项）');
  if(n.gold<25)return no('旧臣进修需 25 金');
  if(n.budgets.education===0&&!g.world.regions.some(r=>r.owner===actor&&g.provinces[r.id].buildings.school))return no('进修需教育预算或本国学校');
  if(apply){n.gold-=25;n.studyingTalent={talentId:t.id,progress:0};}
  return ok(`准 ${t.name} 赴学舍进修（耗 25 金，满 4 点进度后才能 +1）`);}
 case 'setAutoGovern':{
  const mode:AutoGovernMode=a.mode??n.autoGovern?.mode??'balanced';
  if(!['balanced','agri','economy','defense'].includes(mode))return no('无效的托管方针');
  const reserveGold=Math.max(0,Math.min(999999,Math.round(a.reserveGold??n.autoGovern?.reserveGold??80)));
  const reserveGoods=Math.max(0,Math.min(999999,Math.round(a.reserveGoods??n.autoGovern?.reserveGoods??25)));
  const nextCfg:AutoGovernConfig={enabled:Boolean(a.enabled),mode,reserveGold,reserveGoods};
  if(apply)n.autoGovern=nextCfg;
  const modeLabel:Record<AutoGovernMode,string>={balanced:'均衡兼顾',agri:'重农备荒',economy:'商贸兴建',defense:'固边强防'};
  return ok(nextCfg.enabled?`已启用省政总督托管（${modeLabel[mode]}，保留底线 ${reserveGold} 金 / ${reserveGoods} 物资）`:'已关闭省政总督托管');}
 case 'modifier':if(actor!==g.player||typeof a.enabled!=='boolean')return no('修改器仅对玩家开放');if(apply){g.modifier=a.enabled;if(a.enabled)g.modified=true;}return ok(a.enabled?'资源修改器已开启':'资源修改器已关闭');
 case 'edit':if(actor!==g.player||!g.modifier||!resources.includes(a.resource)||!int(a.value,0,999999999))return no('请开启修改器并输入范围内的非负整数');
  {const old=n[a.resource];if(apply)n[a.resource]=a.value;return ok(old+' → '+a.value);}
 case 'pickAmbition':{
  if(actor!==g.player)return no('仅玩家可立定阶段方略');
  if(g.ambition&&g.ambition.status==='active')return no('当前尚有未竟的阶段方略');
  const offer=(g.ambitionOffers??[]).find(o=>o.id===a.id);
  if(!offer)return no('所选阶段方略已过期或不存在');
  const popInit=g.world.regions.reduce((s,r)=>s+(r.owner===g.player?g.provinces[r.id].population:0),0);
  if(apply){
   g.ambition={
    id:offer.id,kind:offer.kind,title:offer.title,desc:offer.desc,
    target:offer.target,current:offer.kind==='pop_milestone'?popInit:0,
    deadline:offer.deadline,regions:offer.regions.slice(),
    ...(offer.metaId!==undefined?{metaId:offer.metaId}:{}),
    rewardLabel:offer.rewardLabel,status:'active',startTurn:g.turn,
   };
   delete g.ambitionOffers;
   addChronicle(g,'policy','立定方略：'+offer.title,offer.desc,offer.regions);
  }
  return ok(`已立定阶段方略「${offer.title}」（限第 ${offer.deadline} 季前达成，奖励：${offer.rewardLabel}）`);
 }
 default:return no('未知命令');
 }}
export function previewOrder(g:Game,a:Action,actor=g.player){return act(g,a,actor,false);}
export function order(g:Game,a:Action,actor=g.player){
 if(actor!==g.player&&(a.type==='treaty'||a.type==='trade')&&a.partner===g.player){
  const key=a.type==='treaty'?'treaty:'+a.kind:'trade:'+a.resource+':'+a.buy;
  if((g.nations[actor]?.rejectedOffers?.[key]??0)>g.turn)return no('近期已婉拒同类提议，暂不重复遣使');
  const preview=act(g,a,actor,false);if(!preview.ok)return preview;
  if(g.offers.some(o=>o.from===actor))return no('等待使节答复');
  const againstNote=a.type==='treaty'&&a.kind==='coalition'&&a.against!==undefined?'（针对'+g.world.countries[a.against].name+'）':'';
  const term=a.type==='treaty'?(a.kind==='peace'?(a.indemnity?'，支付赔款 '+a.indemnity+' 金':'')+(a.cede!==undefined?'，割让'+g.world.regions[a.cede].name:'')+(a.demandGold?'，索赔 '+a.demandGold+' 金':'')+(a.demandRegion!==undefined?'，索割'+g.world.regions[a.demandRegion].name:''):againstNote+(a.indemnity?'，附礼 '+a.indemnity+' 金':'')):'';
  const label=g.world.countries[actor].name+'提议'+(a.type==='treaty'?treatyNames[a.kind]+term:(a.buy?'购入':'出售')+(a.resource==='grain'?'粮食':'物资')+'，每季 '+a.amount+' 单位，按交割时市价，共 '+a.seasons+' 季');
  g.offers.push({id:g.turn*g.nations.length+actor,from:actor,expires:g.turn+3,label,action:{...a}});
  g.report.push(label+'，可在外交中答复。');return ok('已派出使团');
 }
 return act(g,a,actor,true);
}

function brief(g:Game,country:number,message:string){if(country===g.player)g.report.push(message);}
function appointIdleTalent(g:Game,id:number,land:number[]){
 const n=g.nations[id],capital=seat(g,id);
 const idle=n.talents.filter(t=>t.role==='idle').sort((a,b)=>b.skill-a.skill);
 if(!idle.length)return false;
 const hasScholar=n.talents.some(t=>t.role==='scholar');
 const openArmy=n.armies.slice().sort((a,b)=>b.troops-a.troops).find(a=>!n.talents.some(t=>t.role==='general'&&t.target===a.id));
 const openProvince=land.filter(r=>!n.talents.some(t=>t.role==='governor'&&t.target===r))
  .sort((a,b)=>Number(b===capital)-Number(a===capital)||g.provinces[b].population-g.provinces[a].population)[0];
 for(const t of idle){
  const choices:Array<[Role,number]>=[];
  if(t.focus==='science'&&!hasScholar)choices.push(['scholar',-1]);
  if(t.focus==='military'&&openArmy)choices.push(['general',openArmy.id]);
  if(t.focus==='civil'&&openProvince!==undefined)choices.push(['governor',openProvince]);
  if(!hasScholar)choices.push(['scholar',-1]);
  if(openArmy)choices.push(['general',openArmy.id]);
  if(openProvince!==undefined)choices.push(['governor',openProvince]);
  for(const [role,target] of choices){
   if(order(g,{type:'appoint',talent:t.id,role,target},id).ok)return true;
  }
 }
 return false;
}
function aiFiscalTune(g:Game,id:number,land:number[]){
 const n=g.nations[id],atWarNow=(g.wars??[]).some(w=>w.a===id||w.b===id);
 const avgMorale=land.reduce((s,v)=>s+g.provinces[v].morale,0)/Math.max(1,land.length);
 const curCost=budgetCost(g,id,n.budgets,land.length);
 if(n.gold<Math.max(30,curCost*2)){
  n.tax=avgMorale>=55?2:1;
  n.budgets={army:atWarNow&&n.gold>=land.length?1:0,education:n.gold>=land.length*3?1:0,water:0};
 }else if(n.gold>Math.max(220,land.length*22)){
  n.tax=avgMorale<52?0:1;
  n.budgets={army:atWarNow?2:1,education:2,water:g.disasterRate>0?1:0};
 }else{
  n.tax=avgMorale<48?0:1;
  n.budgets={army:atWarNow?2:1,education:1,water:g.disasterRate>0?1:0};
 }
}
function aiChooseBuilding(g:Game,id:number,land:number[]):{region:number;building:Building}|null{
 const n=g.nations[id];
 const canTier=(rid:number,b:Building)=>{
  const p=g.provinces[rid],cur=p.buildings[b]??0;
  return cur<3&&(p.cityTier??0)>=buildingMinTier(b,cur+1);
 };
 const floodTarget=g.forecast.find(f=>f.kind==='洪水'&&g.world.regions[f.region].owner===id&&!(g.provinces[f.region].buildings.levee));
 if(floodTarget&&n.tech[1]>=2&&n.gold>=45&&n.goods>=18)return {region:floodTarget.region,building:'levee'};
 const warnEmbassy=land.find(v=>g.provinces[v].buildingLog?.subvertWarned&&canTier(v,'embassy'));
 if(warnEmbassy!==undefined&&n.gold>=40&&n.goods>=20)return {region:warnEmbassy,building:'embassy'};
 const border=land.find(v=>(g.provinces[v].buildings.fort??0)<2&&g.world.regions[v].neighbors.some(u=>g.world.regions[u].owner!==id&&(atWar(g,id,g.world.regions[u].owner)||n.relations[g.world.regions[u].owner]<35)));
 if(border!==undefined&&n.gold>=35&&n.goods>=45)return {region:border,building:'fort'};
 const depot=land.find(v=>(g.provinces[v].buildings.post??0)<2&&g.world.regions[v].neighbors.some(u=>g.world.regions[u].owner===id&&g.provinces[u].food<15));
 if(depot!==undefined&&n.gold>=30&&n.goods>=35)return {region:depot,building:'post'};
 const rId=land[(g.turn+id)%land.length],p=g.provinces[rId],capital=seat(g,id);
 const schools=land.reduce((s,v)=>s+g.provinces[v].buildings.school,0);
 const candidates:Building[]=[];
 if(p.food<20&&canTier(rId,'warehouse'))candidates.push('warehouse');
 if((n.grain<land.length*32||p.population>=850)&&canTier(rId,'farm'))candidates.push('farm');
 if(schools<4&&canTier(rId,'school'))candidates.push('school');
 if(canTier(rId,'market'))candidates.push('market');
 if((rId===capital||border===rId)&&canTier(rId,'barracks'))candidates.push('barracks');
 if(border===rId&&canTier(rId,'embassy'))candidates.push('embassy');
 if((p.buildings.post??0)<2&&n.goods>=35)candidates.push('post');
 if((p.buildings.fort??0)<2&&n.goods>=45)candidates.push('fort');
 if(n.tech[1]>=2&&g.world.regions[rId].river&&canTier(rId,'levee'))candidates.push('levee');
 const building=candidates[(id+Math.floor(g.turn/6))%Math.max(1,candidates.length)]??'market';
 return {region:rId,building};
}
function aiGovernanceUpgrade(g:Game,id:number,land:number[]){
 if(!land.length||(g.story?.id==='tutorial'&&!g.story.ended))return;
 const diff=effectiveDifficulty(g,id);
 if(diff==='easy')return;
 const n=g.nations[id],profile=personality(g,id),atWarNow=(g.wars??[]).some(w=>w.a===id||w.b===id);
 const warned=land.find(v=>g.provinces[v].buildingLog?.subvertWarned);
 if(warned!==undefined&&n.gold>=30)order(g,{type:'counterSubvert',region:warned},id);
 // 1. Dynamic national policies evaluated every 4 seasons
 if((g.turn+id)%4===0){
  const milWant=atWarNow&&n.grain>land.length*18?'conscription':(!atWarNow&&n.grain<land.length*22?'rotation':'standard');
  if((n.policies?.military??'standard')!==milWant)order(g,{type:'setPolicy',category:'military',value:milWant},id);
  const trWant=n.grain<land.length*20?'grain_floor':(profile==='商贸'||(n.gold<95&&n.grain>=land.length*28)?'mercantile':'open');
  if((n.policies?.trade??'open')!==trWant)order(g,{type:'setPolicy',category:'trade',value:trWant},id);
  const recWant=atWarNow||profile==='扩张'?'merit':(n.gold>=60?'exam':'recommend');
  if((n.policies?.recruit??'recommend')!==recWant)order(g,{type:'setPolicy',category:'recruit',value:recWant},id);
  const frWant=atWarNow&&n.armies.some(a=>a.troops>=20)?'tuntian':(land.length>=7&&profile==='守成'?'jimi':'direct');
  if((n.policies?.frontier??'direct')!==frWant)order(g,{type:'setPolicy',category:'frontier',value:frWant},id);
 }
 // 2. Provincial production stances (up to 2 regions per 4 seasons)
 if((g.turn+id)%4===1){
  let switched=0;
  for(const rid of land){
   if(switched>=2)break;
   const p=g.provinces[rid],r=g.world.regions[rid];
   const borderHot=p.disaster||r.neighbors.some(v=>atWar(g,id,g.world.regions[v].owner));
   if(borderHot){
    if(p.stance!=='reserve'&&order(g,{type:'setProvinceStance',regions:[rid],stance:'reserve'},id).ok)switched++;
   }else if((n.grain<land.length*26||r.terrain==='河谷')&&(p.cityTier??0)>=1&&(p.buildings.farm??0)>=1){
    if(p.stance!=='agri'&&order(g,{type:'setProvinceStance',regions:[rid],stance:'agri'},id).ok)switched++;
   }else if(n.goods<land.length*12&&(p.cityTier??0)>=2&&(p.buildings.market??0)>=1&&p.food>=28){
    if(p.stance!=='workshop'&&order(g,{type:'setProvinceStance',regions:[rid],stance:'workshop'},id).ok)switched++;
   }
  }
 }
 // 3. City tier progression on capital & hubs
 if((g.turn+id)%2===0){
  const capital=seat(g,id);
  const cands=[capital,...land.filter(v=>v!==capital&&(g.world.regions[v].hub||g.provinces[v].population>=750))].slice(0,3);
  const sealPref:CitySeal=profile==='商贸'?'commerce':profile==='扩张'?'bastion':profile==='守成'?'granary':'academy';
  for(const rid of cands){
   const p=g.provinces[rid];
   if(rid<0||p.cityUpgrade||(p.cityTier??0)>=6)continue;
   const chk=checkCityUpgrade(g,id,rid);
   if(!chk.ok)continue;
   if(n.gold<chk.gold+budgetCost(g,id)*2||n.goods<chk.goods+6)continue;
   const seal=chk.nextTier===6?(chk.eligibleSeals.includes(sealPref)?sealPref:chk.eligibleSeals[0]):undefined;
   if(order(g,{type:'upgradeCity',region:rid,seal},id).ok)break;
  }
 }
 // 4. Hard/Expert advanced decrees: tax remission, demobilization, rewards & study
 if(diff==='hard'||diff==='expert'){
  if((g.turn+id)%3===0){
   const hurt=land.find(v=>g.provinces[v].disaster&&g.provinces[v].morale<46&&!(g.mandates??[]).some(m=>m.status==='active'&&m.kind==='tax_remission'&&m.regionId===v));
   if(hurt!==undefined)order(g,{type:'taxRemission',region:hurt,seasons:2},id);
  }
  const want=desiredArmySize(g,id),curTroops=n.armies.reduce((s,a)=>s+a.troops,0);
  if(!atWarNow&&curTroops>want*1.45&&n.grain<land.length*18){
   const heavy=n.armies.find(a=>a.target===null&&a.troops>65);
   if(heavy)order(g,{type:'demobilize',army:heavy.id,amount:25},id);
  }
  if((g.turn+id)%4===2&&n.gold>=95){
   const lowTalent=n.talents.find(t=>t.role!=='idle'&&t.role!=='envoy'&&(t.rewardedUntil??0)<=g.turn);
   if(lowTalent&&order(g,{type:'rewardTalent',talent:lowTalent.id},id).ok)return;
   if(!n.schooling&&!n.studyingTalent){
    const trainee=n.talents.find(t=>t.role!=='envoy'&&t.skill<5);
    if(trainee)order(g,{type:'studyTalent',talent:trainee.id},id);
   }
  }
 }
}
function runAutoGovern(g:Game,id:number,land:number[]){
 const n=g.nations[id],cfg=n?.autoGovern;
 if(!n||!cfg?.enabled||!land.length)return;
 const goldOk=(cost:number)=>n.gold-cost>=cfg.reserveGold;
 const goodsOk=(cost:number)=>n.goods-cost>=cfg.reserveGoods;
 const capActions=Math.min(3,Math.max(1,Math.floor(land.length/6)));
 let actionsDone=0;
 // 1. Emergency relief or flood levee within reserves
 const needy=land.find(v=>g.provinces[v].food<10&&supplyRoute(g,id,seat(g,id),v).length>0);
 if(needy!==undefined&&n.grain>=Math.max(45,land.length*10)){
  const r=order(g,{type:'relief',regions:[needy]},id);
  if(r.ok){
   actionsDone++;
   if(id===g.player){
    g.report.push(`省政托管：已紧急赈济${g.world.regions[needy].name}（消耗 30 粮）。`);
    addChronicle(g,'building',`托管赈济${g.world.regions[needy].name}`,`省政托管向${g.world.regions[needy].name}拨发 30 赈粮。`,[needy]);
   }
  }
 }
 if(actionsDone>=capActions)return;
 const flood=g.forecast.find(f=>f.kind==='洪水'&&g.world.regions[f.region].owner===id&&!g.provinces[f.region].buildings.levee);
 if(flood&&n.tech[1]>=2&&goldOk(45)&&goodsOk(18)){
  const r=order(g,{type:'build',region:flood.region,building:'levee'},id);
  if(r.ok){
   actionsDone++;
   if(id===g.player){
    const rName=g.world.regions[flood.region].name;
    g.report.push(`省政托管：已为${rName}抢筑堤防。`);
    addChronicle(g,'building',`托管筑堤·${rName}`,`省政托管为${rName}抢筑 1 级堤防抗汛。`,[flood.region]);
    recordSeasonEvent(g,{kind:'governance',subkind:'upgrade',actorNation:id,isPlayerInvolved:true,major:false,title:`托管抢筑${rName}堤防`,summary:`依汛情预警在${rName}修建堤防。`,region:flood.region});
   }
  }
 }
 if(actionsDone>=capActions)return;
 // 2. City tier upgrade (stopping before tier 6 seal choice)
 const capital=seat(g,id);
 const upgradeTargets=[capital,...land.filter(v=>v!==capital)].slice(0,8);
 for(const rid of upgradeTargets){
  if(actionsDone>=capActions)break;
  const p=g.provinces[rid];
  if(rid<0||p.cityUpgrade||(p.cityTier??0)>=5)continue;
  const chk=checkCityUpgrade(g,id,rid);
  if(chk.ok&&goldOk(chk.gold)&&goodsOk(chk.goods)){
   const r=order(g,{type:'upgradeCity',region:rid},id);
   if(r.ok){
    actionsDone++;
    if(id===g.player){
     const rName=g.world.regions[rid].name;
     g.report.push(`省政托管：已批复${rName}升阶营造为${chk.nextName}。`);
     addChronicle(g,'building',`托管升阶·${rName}`,`省政托管批复${rName}启动营造，拟升为${chk.nextName}。`,[rid]);
     recordSeasonEvent(g,{kind:'governance',subkind:'upgrade',actorNation:id,isPlayerInvolved:true,major:false,title:`托管升阶：${rName}`,summary:`启动${rName}升阶为${chk.nextName}。`,region:rid});
    }
   }
  }
 }
 if(actionsDone>=capActions)return;
 // 3. Score candidate buildings via previewBuildingImpact + mode weights + local need
 const modeWeights:Record<AutoGovernMode,Partial<Record<Building,number>>>={
  balanced:{warehouse:14,farm:15,market:14,school:12,post:11,fort:10,barracks:10},
  agri:{farm:24,warehouse:20,levee:18,post:14,market:8},
  economy:{market:24,post:18,school:16,farm:11,warehouse:10},
  defense:{fort:24,barracks:20,embassy:15,warehouse:12,levee:12},
 };
 const bNames:Record<Building,string>={warehouse:'粮仓',farm:'农庄',market:'市场',post:'驿站',fort:'关城',levee:'堤防',school:'学校',barracks:'兵营',embassy:'行人馆'};
 const weights=modeWeights[cfg.mode]??modeWeights.balanced;
 const candidatePool=land.slice(0,18);
 const candidates:{region:number;building:Building;score:number}[]=[];
 const schoolsTot=land.reduce((s,v)=>s+g.provinces[v].buildings.school,0);
 for(const rid of candidatePool){
  const p=g.provinces[rid],reg=g.world.regions[rid];
  const isBorder=reg.neighbors.some(nb=>g.world.regions[nb].owner!==id);
  const foodBal=provinceFood(g,rid).balance;
  for(const b of buildings){
   const w=weights[b]??6;
   const cur=p.buildings[b]??0;
   if(cur>=3)continue;
   if(b==='levee'&&(n.tech[1]<2||(!reg.river&&reg.terrain!=='河谷')))continue;
   if((p.cityTier??0)<buildingMinTier(b,cur+1))continue;
   const cost=buildingCost(b);
   if(!goldOk(cost.gold)||!goodsOk(cost.goods))continue;
   if(b==='school'&&schoolsTot>=6)continue;
   let sc=w-cur*3;
   if(b==='warehouse'){
    const imp=previewBuildingImpact(g,id,rid,b);
    if(imp.worth.includes('多留 0'))sc-=12;
    else sc+=8;
   }else if(b==='farm'&&foodBal<0)sc+=10;
   else if(b==='fort'||b==='barracks'||b==='embassy'){sc+=isBorder?8:-6;}
   else if(b==='market'&&(reg.port||reg.hub))sc+=5;
   else if(b==='post'&&foodBal>8&&reg.neighbors.some(nb=>g.world.regions[nb].owner===id&&g.provinces[nb].food<15))sc+=9;
   if(sc>6)candidates.push({region:rid,building:b,score:sc});
  }
 }
 candidates.sort((a,b)=>b.score-a.score);
 const builtRegions=new Set<number>();
 for(const cand of candidates){
  if(actionsDone>=capActions)break;
  if(builtRegions.has(cand.region))continue;
  const cost=buildingCost(cand.building);
  if(!goldOk(cost.gold)||!goodsOk(cost.goods))continue;
  const r=order(g,{type:'build',region:cand.region,building:cand.building},id);
  if(r.ok){
   actionsDone++;builtRegions.add(cand.region);
   if(id===g.player){
    const rName=g.world.regions[cand.region].name,bName=bNames[cand.building];
    g.report.push(`省政托管：在${rName}兴建${bName}（余 ${n.gold} 金 / ${n.goods} 物资）。`);
    addChronicle(g,'building',`托管兴建${bName}`,`省政托管于${rName}增筑${bName}。`,[cand.region]);
   }
  }
 }
}
function ai(g:Game,id:number,land:number[]){
 const n=g.nations[id], capital=seat(g,id);
 if(capital<0)return;
 const isTutorial=g.story?.id==='tutorial'&&!g.story.ended;
 aiFiscalTune(g,id,land);
 aiGovernanceUpgrade(g,id,land);
 const issue=(a:Action)=>order(g,a,id).ok;
 const poor=land.filter(v=>g.provinces[v].food<12);
 if(poor.length&&n.grain>=30)issue({type:'relief',regions:poor.slice(0,Math.floor(n.grain/30))});
 const floodWarn=g.forecast.find(f=>f.kind==='洪水'&&f.upstream!==undefined&&g.world.regions[f.region].owner===id&&!g.provinces[f.region].buildings.levee);
 if(floodWarn&&n.tech[1]>=2&&issue({type:'build',region:floodWarn.region,building:'levee'}))return;
 const partners=[...new Set(land.flatMap(v=>g.world.regions[v].neighbors.map(u=>g.world.regions[u].owner)))].filter(x=>x!==id&&!atWar(g,id,x));
 const partner=partners.length?partners[(g.turn+id)%partners.length]:-1;
 if(partner>=0&&(n.shortage||n.grain<45)){
  let sent=false;
  if(!hasPact(g,id,partner,['trade','alliance']))sent=issue({type:'treaty',partner,kind:'trade'});
  else if(!g.trades.some(t=>t.buyer===id&&t.resource==='grain'))sent=issue({type:'trade',partner,resource:'grain',buy:true,amount:10,seasons:3});
  if(sent&&partner===g.player)g.report.push(g.world.countries[id].name+'粮储吃紧，寻求以金购粮。');return;
 }
 const goalKind=n.leader?.goal?.kind;
 const atWarNow=(g.wars??[]).some(w=>w.a===id||w.b===id);
 const profile=personality(g,id);
 const committedGoods=g.trades.filter(t=>t.seller===id&&t.resource==='goods'&&t.remaining>0).reduce((s,t)=>s+t.amount,0);
 // 1. Keep research active using context-aware line priorities
 if(n.studying===null){
  const riverCnt=land.filter(v=>g.world.regions[v].river||g.world.regions[v].terrain==='河谷').length;
  const lineOrder=atWarNow||goalKind==='defend'||goalKind==='conquer'
   ?[2,0,3,1]
   :goalKind==='recover'||n.shortage>0
    ?[0,1,3,2]
    :profile==='商贸'||goalKind==='trade_route'
     ?[3,0,2,1]
     :riverCnt>=2?[1,0,3,2]:[0,3,2,1];
  const pickLine=lineOrder.find(l=>n.tech[l]<6);
  if(pickLine!==undefined)issue({type:'research',line:pickLine});
 }
 // 2. Appoint idle talents; train when slots open
 const didAppoint=appointIdleTalent(g,id,land);
 if(!didAppoint&&!n.schooling&&n.gold>=65&&(g.turn+id)%3===0){
  const talentCap=Math.min(10,Math.max(4,Math.ceil(land.length/2)+2));
  if(n.talents.length<talentCap){
   const want=n.talents.some(t=>t.role==='scholar')?(n.armies.some(a=>!n.talents.some(t=>t.role==='general'&&t.target===a.id))?'military':'civil'):'science';
   issue({type:'train',focus:want});
  }
 }
 // 3. Goal-driven construction (preserving active export goods commitments)
 const chooseGoalBuild=():{region:number;building:Building}|null=>{
  const focusReg=n.leader?.goal?.targetRegion!==undefined&&g.world.regions[n.leader.goal.targetRegion]?.owner===id?n.leader.goal.targetRegion:capital;
  const fp=g.provinces[focusReg];
  const tryB=(rid:number,b:Building)=>{
   const p=g.provinces[rid],cur=p.buildings[b]??0;
   if(cur>=3||(p.cityTier??0)<buildingMinTier(b,cur+1))return null;
   if(b==='levee'&&(n.tech[1]<2||(!g.world.regions[rid].river&&g.world.regions[rid].terrain!=='河谷')))return null;
   const c=buildingCost(b);
   return n.gold>=c.gold&&n.goods-c.goods>=committedGoods?{region:rid,building:b}:null;
  };
  const fallback=aiChooseBuilding(g,id,land);
  const pick=goalKind==='recover'||n.shortage>0
   ?(tryB(focusReg,'warehouse')??tryB(focusReg,'farm')??fallback)
   :goalKind==='defend'||atWarNow
    ?(tryB(focusReg,'fort')??tryB(focusReg,'barracks')??fallback)
    :goalKind==='trade_route'||profile==='商贸'
     ?(tryB(focusReg,'market')??tryB(focusReg,'post')??fallback)
     :g.world.regions[focusReg]?.river&&(fp?.buildings.levee??0)<1
      ?(tryB(focusReg,'levee')??fallback)
      :fallback;
  if(!pick)return null;
  const pc=buildingCost(pick.building);
  return n.goods-pc.goods>=committedGoods?pick:null;
 };
 let didBuild=false;
 if(!isTutorial&&n.gold>=budgetCost(g,id)*2+35&&((g.turn+id)%2===0||n.leader?.archetype==='改革')){
  const buildPlan=chooseGoalBuild();
  if(buildPlan)didBuild=issue({type:'build',region:buildPlan.region,building:buildPlan.building});
 }
 // 4. Recruitment with terrain-aware legion kind (skip auto-levy during active tutorial)
 const want=desiredArmySize(g,id);
 const current=n.armies.reduce((sum,a)=>sum+a.troops,0);
 const maxArmies=Math.min(6,Math.max(2,Math.ceil(land.length/7)));
 if(!isTutorial&&!didBuild&&current<want&&n.gold>Math.max(90,budgetCost(g,id)*2)&&n.goods>=16+committedGoods){
  const dest=n.armies.length<maxArmies?land[(g.turn+id)%land.length]:capital;
  const room=Math.min(60,want-current,Math.max(0,g.provinces[dest].population-240));
  if(room>=15){
   const reg=g.world.regions[dest];
   const kind:LegionKind=reg.port?'navy':(reg.terrain==='山地'||reg.terrain==='林地')?'archer':(reg.terrain==='平原'||reg.terrain==='河谷')&&n.grain>=land.length*28?'cavalry':'infantry';
   issue({type:'recruit',region:dest,amount:room,kind});
  }
 }
 // 5. Extra investment when affluent
 if(!isTutorial&&n.goods>Math.max(200,land.length*16)+committedGoods&&n.gold>=Math.max(80,budgetCost(g,id)*3)){
  const extraBuild=aiChooseBuilding(g,id,land);
  if(extraBuild&&n.goods-buildingCost(extraBuild.building).goods>=committedGoods){
   issue({type:'build',region:extraBuild.region,building:extraBuild.building});
  }
 }
}
function refreshTradeRoute(g:Game,t:Trade){
 const route=tradeRoute(g,t.buyer,t.seller,t.via);
 if(!route.length){
  t.blocked=t.route.find((id,i)=>!hasPact(g,t.buyer,g.world.regions[id].owner,['trade','passage','alliance'])||(i>0&&!openEdge(g,t.route[i-1],id)))??t.route[t.route.length-1];
 }else{t.route=route;t.blocked=null;}
}
function tradeCapacity(g:Game,id:number){
 const n=g.nations[id];
 return 50+15*n.tech[3]+(n.tech[3]>=3?20:0)+(n.tech[3]>=6?30:0)+(personality(g,id)==='商贸'?15:0);
}
export function tradeUnitPrice(g:Game,buyer:number,seller:number,resource:'grain'|'goods'){
 let buyLand=0,sellLand=0,distress=0,damaged=0;
 for(const r of g.world.regions){
  const p=g.provinces[r.id];
  if(r.owner===buyer){buyLand++;if(p.disaster||p.food<Math.ceil(p.population/48))distress++;}
  if(r.owner===seller){sellLand++;if(p.disaster)damaged++;}
 }
 if(resource==='goods'){
  const sellPerLand=g.nations[seller].goods/Math.max(1,sellLand);
  const buyPerLand=g.nations[buyer].goods/Math.max(1,buyLand);
  const buyAtWar=Number((g.wars??[]).some(w=>w.a===buyer||w.b===buyer));
  let price=2;
  if(sellPerLand<12)price++;else if(sellPerLand>70)price--;
  if(buyPerLand<10||buyAtWar)price++;
  return limit(price,1,4);
 }
 const surplus=g.nations[seller].grain/Math.max(1,sellLand);
 const scarcity=surplus<8?2:surplus<20?1:surplus>80?-1:0;
 const demand=distress?Math.min(2,Math.ceil(distress*4/Math.max(1,buyLand))):0;
 return limit(2+scarcity+demand+Number(damaged>0)+Number(g.nations[buyer].grain<buyLand*5),1,7);
}
function tradeFreight(g:Game,buyer:number,route:number[]){
 const level=g.nations[buyer].tech[3];
 if(level>=5)return 0;
 const distance=Math.max(0,route.length-1-(level>=1?5:3));
 const bySea=level>=4&&route.some((v,i)=>i>0&&g.world.seaLanes.some(([a,b])=>(route[i-1]===a&&v===b)||(route[i-1]===b&&v===a)));
 const base=Math.max(0,Math.ceil(distance/3)-Number(bySea));
 return g.nations[buyer].policies?.trade==='mercantile'?Math.floor(base*0.65):base;
}
function settleTrade(g:Game,t:Trade,commerceBonusPaid?:Set<number>){
 let alliedGrain=0;
 refreshTradeRoute(g,t);
 if(t.blocked!==null){
  if(t.buyer===g.player||t.seller===g.player){
   g.report.push('商路中断于'+g.world.regions[t.blocked].name+'，本季未交割。');
   recordSeasonEvent(g,{kind:'diplomacy',subkind:'trade',actorNation:t.buyer,targetNation:t.seller,isPlayerInvolved:true,major:false,title:'商路阻断',summary:'商路中断于'+g.world.regions[t.blocked].name+'，本季未交割。',region:t.blocked});
  }
 }else{
  const buyer=g.nations[t.buyer],seller=g.nations[t.seller],unit=tradeUnitPrice(g,t.buyer,t.seller,t.resource),price=t.amount*unit,freight=tradeFreight(g,t.buyer,t.route);
  if(seller.policies?.trade==='grain_floor'&&t.resource==='grain'&&seller.grain<120){
   if(t.buyer===g.player||t.seller===g.player)g.report.push(g.world.countries[t.seller].name+'行「限粮出口」且存粮不足 120，本季暂缓交割。');
  }else if(t.maxPrice!==undefined&&unit>t.maxPrice){
   if(t.buyer===g.player||t.seller===g.player)g.report.push(`商队未成交：市价 ${unit} 金高于限价 ${t.maxPrice} 金，暂缓购入。`);
  }else if(buyer.gold>=price+freight&&seller[t.resource]>=t.amount){
   buyer.gold-=price+freight;seller.gold+=price;seller[t.resource]-=t.amount;buyer[t.resource]+=t.amount;
   if(buyer.tech[3]<6)(buyer.techInspire??=[0,0,0,0])[3]=1;
   for(const rid of t.route){
    const p=g.provinces[rid],r=g.world.regions[rid];
    if(!p||!r)continue;
    const d=(p.deeds??=defaultDeeds());
    if(d.lastTradeTurn!==g.turn){d.lastTradeTurn=g.turn;d.tradeSeasons++;}
    if((p.cityTier??0)>=6&&p.citySeal==='commerce'&&commerceBonusPaid&&!commerceBonusPaid.has(rid)){
     commerceBonusPaid.add(rid);
     g.nations[r.owner].gold+=2;
    }
   }
   recordStoryTrade(g,t);
   if((t.seller===g.player||t.buyer===g.player)&&t.resource==='grain'&&(unit>=3||buyer.shortage>0)){
    (g.feats??={}).famineBroker=(g.feats.famineBroker??0)+1;
   }
   if(g.challengeId==='challenge_trade'&&t.buyer===g.player&&t.resource==='grain'){
    const meta=(g.challengeMeta??={});
    meta.tradeGrain=(meta.tradeGrain??0)+t.amount;
    if(meta.lastTradeTurn!==g.turn){meta.lastTradeTurn=g.turn;meta.tradeSeasons=(meta.tradeSeasons??0)+1;}
   }
   const s=g.story;
   if(s&&!s.ended){
    if(s.id==='changping'&&g.player===t.buyer&&s.partner===t.seller&&t.resource==='grain')alliedGrain=t.amount;
   }
   if(t.buyer===g.player||t.seller===g.player){
    if(g.mode==='trade')g.lastPlayerDeliveryTurn=g.turn;
    const goods=t.resource==='grain'?'粮食':'物资';
    const summary='商队交割'+goods+t.amount+'，单价 '+unit+' 金，货款 '+price+' 金，运费 '+freight+' 金。';
    g.report.push(summary);
    const route=t.route.slice().reverse();
    recordSeasonEvent(g,{kind:'diplomacy',subkind:'trade',actorNation:t.seller,targetNation:t.buyer,major:false,
     title:'商队交割',summary,from:route[0],region:route[route.length-1],route,amount:t.amount,delta:goods+' '+t.amount});
   }
  }else if(t.buyer===g.player||t.seller===g.player)g.report.push('商队未成交：买方货款或卖方库存不足。');
 }t.remaining--;return alliedGrain;
}
export function fieldStrength(g:Game,id:number,a:Army,defending:boolean,stock:number,isolated:boolean,generalPower?:number,targetRegion?:number){
 const n=g.nations[id],gPow=generalPower??rolePower(n,'general',a.id),need=Math.max(1,Math.ceil(ration(n,a,gPow)*(isolated&&n.tech[2]>=4?.8:1)));
 const longStrain=!isolated&&isLongSupply(g,id,a.region)?0.94:1;
 const supply=(isolated ? .85 : 1)*(.48+.52*Math.min(1,stock/(2*need)))*longStrain;
 const territorial=defending&&a.defending&&g.world.regions[a.region].owner===id;
 const fort=territorial?(g.provinces[a.region].buildings.fort??0):0;
 const funded=g.nations[id].gold>=budgetCost(g,id);
 const gear=a.troops>0&&n.goods>=Math.ceil(a.troops/60)?.05:0;
 const trait=personality(g,id)==='扩张'?.03:0;
 const polCombat=(n.policies?.military==='conscription'?.08:0)+(n.policies?.recruit==='merit'?.04:0)+edictSum(n).combatPct;
 const kind:LegionKind=a.kind??'infantry';
 const battleReg=(!defending&&targetRegion!==undefined?g.world.regions[targetRegion]:g.world.regions[a.region])??g.world.regions[a.region];
 let kindMult=1;
 if(kind==='cavalry'){
  if(!defending&&(battleReg.terrain==='平原'||battleReg.terrain==='河谷'))kindMult=1.15;
  else if(battleReg.terrain==='山地')kindMult=0.88;
 }else if(kind==='archer'){
  if(defending||battleReg.terrain==='山地'||battleReg.terrain==='林地')kindMult=1.14;
 }else if(kind==='navy'){
  const byWater=Boolean(battleReg.port||battleReg.river||(!defending&&targetRegion!==undefined&&g.world.seaLanes.some(([u,v])=>(u===a.region&&v===targetRegion)||(u===targetRegion&&v===a.region))));
  if(byWater)kindMult=1.18;
 }else if(kind==='infantry'&&!defending&&targetRegion!==undefined){
  const tFort=Math.max(0,(g.provinces[targetRegion]?.buildings.fort??0)-(g.provinces[targetRegion]?.siegeDamage??0));
  if(tFort>0)kindMult=1.05;
 }
 const vetMult=1+Math.min(3,a.veterancy??0)*0.05;
 const moraleMult=limit(1+((a.morale??80)-80)*0.004,0.84,1.08);
 const fatigueMult=1-Math.max(0,(a.fatigue??0)-1)*0.05;
 const drill=1+.05*(n.tech[2]+gPow)+(funded ? .025*n.budgets.army : 0)+gear+trait;
 return a.troops*drill*kindMult*vetMult*moraleMult*fatigueMult*Math.max(0.5,1+polCombat)*supply*(territorial?1.15+(n.tech[2]>=3?.10:0)+fort*.08:1);
}
export function evacuateStrandedArmies(g:Game,a?:number,b?:number){
 const ids=a!==undefined&&b!==undefined?[a,b]:g.nations.map((_,i)=>i);
 for(const id of ids){
  const n=g.nations[id],home=seat(g,id);
  if(!n||home<0)continue;
  for(const army of n.armies){
   if(army.troops<=0)continue;
   const owner=g.world.regions[army.region].owner;
   if(owner===id||hasPact(g,id,owner,['passage','alliance']))continue;
   const legal=path(g,army.region,home,v=>hasPact(g,id,g.world.regions[v].owner,['passage','alliance']));
   const retreat=legal.find(v=>g.world.regions[v].owner===id);
   const fromName=g.world.regions[army.region].name;
   if(retreat!==undefined){
    army.region=retreat;army.target=null;army.defending=true;
    brief(g,id,'过境通路变动，滞留'+fromName+'的军团沿合法通路撤回'+g.world.regions[retreat].name+'。');
   }else{
    const lost=Math.min(army.troops-1,Math.floor(army.troops*.15));
    if(id===g.player&&g.story?.tutorialTracking)g.story.tutorialTracking.battleLosses+=lost;
    detachTroops(army,lost);army.region=home;army.target=null;army.defending=true;
    brief(g,id,'滞留'+fromName+'的军团失去合法归途，突围撤回'+g.world.regions[home].name+(lost?'，折损 '+lost+' 人':'')+'。');
   }
  }
 }
}
function retireState(g:Game,id:number){
 const n=g.nations[id];n.armies=[];n.schooling=null;n.studying=null;
 for(const talent of n.talents){talent.role='idle';talent.target=-1;}
 g.wars=g.wars?.filter(w=>w.a!==id&&w.b!==id);
 g.treaties=g.treaties.filter(t=>t.a!==id&&t.b!==id);g.trades=g.trades.filter(t=>t.buyer!==id&&t.seller!==id);
 g.offers=g.offers.filter(o=>o.from!==id&&o.action.partner!==id);
 if(g.subsidies?.length)g.subsidies=g.subsidies.filter(s=>s.from!==id&&s.to!==id);
 if(g.operations?.length){
  const keep:DiplomaticOperation[]=[];
  for(const op of g.operations){
   if(op.actor===id||op.targetNation===id||op.thirdNation===id){
    const env=g.nations[op.actor]?.talents.find(t=>t.id===op.talentId);
    if(env){env.role='idle';env.target=-1;}
   }else keep.push(op);
  }
  g.operations=keep;
 }
 g.report.push(g.world.countries[id].name+'失去最后一座城，其军队解散、条约终止。');
 if(id!==g.player){
  recordSeasonEvent(g,{kind:'capture',subkind:'realm_fall',targetNation:id,major:true,title:`${g.world.countries[id].name}覆灭`,summary:`${g.world.countries[id].name}失去最后一座城池，退出列国之争。`});
 }
 if(id===g.player&&!g.story&&!g.victory){g.victory='失国：最后一座城已失守';g.outcome='defeat';}
}
function armies(g:Game,id:number){
 const n=g.nations[id];
 for(const a of n.armies){
  if(a.troops<=0||a.sieging===undefined||a.target!==null)continue;
  const sTarget=a.sieging,sr=g.world.regions[sTarget],sOwner=sr?.owner??-1;
  if(!sr||sOwner===id||!atWar(g,id,sOwner)||hasPact(g,id,sOwner,['truce'])||!g.world.regions[a.region].neighbors.includes(sTarget)||!openEdge(g,a.region,sTarget)){
   delete a.sieging;a.defending=true;continue;
  }
  const enemyGuard=g.nations[sOwner].armies.filter(b=>b.region===sTarget&&b.troops>0).reduce((s,b)=>s+b.troops,0);
  const minReq=Math.max(20,Math.ceil(enemyGuard/2));
  const stores=armyStores(g,id,a.region),need=marchRation(n,a,stores.local);
  if(a.troops<minReq||stores.stock<need){
   brief(g,id,`围守${sr.name}受阻：${a.troops<minReq?`兵力不足 ${minReq} 人，围城解除`:'军粮不足，暂缓削防'}。`);
   if(a.troops<minReq){delete a.sieging;a.defending=true;}
   continue;
  }
  stores.draw(need);
  a.fatigue=Math.min(3,(a.fatigue??0)+1);a.actedTurn=g.turn;
  const sp=g.provinces[sTarget];
  const prevDmg=sp.siegeDamage??0;
  if(prevDmg<2)sp.siegeDamage=prevDmg+1;
  if(id===g.player||sOwner===g.player){
   const msg=`围守${sr.name}：消耗军粮 ${need}，城防已削弱至 ${sp.siegeDamage??0} 层（最多 2 层）。`;
   g.report.push(msg);
   recordSeasonEvent(g,{kind:'battle',subkind:'siege',actorNation:id,targetNation:sOwner,isPlayerInvolved:true,major:false,title:`围守${sr.name}`,summary:msg,region:sTarget,from:a.region});
  }
 }
 for(const a of n.armies){
  if(a.troops<=0||a.harassing===undefined||a.target!==null)continue;
  const hTarget=a.harassing,hr=g.world.regions[hTarget],hOwner=hr?.owner??-1;
  if(!hr||hOwner===id||!atWar(g,id,hOwner)||hasPact(g,id,hOwner,['truce'])||!g.world.regions[a.region].neighbors.includes(hTarget)||!openEdge(g,a.region,hTarget)||a.troops<20){
   delete a.harassing;a.defending=true;continue;
  }
  const stores=armyStores(g,id,a.region),need=marchRation(n,a,stores.local);
  if(stores.stock<need){
   brief(g,id,`牵制${hr.name}受阻：军粮不足，暂缓出哨截粮。`);continue;
  }
  stores.draw(need);
  a.fatigue=Math.min(3,(a.fatigue??0)+1);a.actedTurn=g.turn;
  const hp=g.provinces[hTarget];
  const drainFood=Math.min(hp.food,Math.min(18,Math.floor(a.troops/4)));
  hp.food-=drainFood;
  hp.morale=limit(hp.morale-3,0,100);
  for(const b of g.nations[hOwner].armies)if(b.region===hTarget&&b.troops>0)b.morale=limit((b.morale??80)-6,20,100);
  if(id===g.player||hOwner===g.player){
   const msg=`牵制截粮${hr.name}：耗粮 ${need}，断敌存粮 ${drainFood}、挫敌守军士气 −6。`;
   g.report.push(msg);
   recordSeasonEvent(g,{kind:'move',subkind:'march',actorNation:id,targetNation:hOwner,isPlayerInvolved:true,major:false,title:`牵制${hr.name}`,summary:msg,region:hTarget,from:a.region});
  }
 }
 // Detect converging multi-origin flanking attacks arriving this season
 const converging=new Set<number>();
 const groups=new Map<number,Map<number,number>>();
 for(const a of n.armies){
  if(a.troops<=0||a.target===null)continue;
  const target=a.target,owner=g.world.regions[target].owner;
  if(owner===id||hasPact(g,id,owner,['truce','peace','alliance','passage','trade','marriage','coalition','vassal']))continue;
  if(march(g,id,a,target).length===2&&armyStores(g,id,a.region).stock>=marchRation(n,a,armyStores(g,id,a.region).local)){
   const m=groups.get(target)??new Map<number,number>();
   m.set(a.region,(m.get(a.region)??0)+a.troops);
   groups.set(target,m);
  }
 }
 for(const [tgt,origins] of groups){
  if(origins.size<2)continue;
  const tot=[...origins.values()].reduce((s,v)=>s+v,0);
  if([...origins.values()].every(v=>v>=tot*0.2))converging.add(tgt);
 }
 for(const a of n.armies){
  if(a.troops<=0||a.target===null)continue;
  const target=a.target,owner=g.world.regions[target].owner;
  if(owner!==id&&((a.against!==undefined&&a.against!==owner)||hasPact(g,id,owner,['truce','peace','alliance','passage','trade','marriage','coalition','vassal']))){
   a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
   brief(g,id,'目标易主或新约限制交战，军团驻留。');continue;
  }
  const route=march(g,id,a,target),stores=armyStores(g,id,a.region),need=marchRation(n,a,stores.local);
  if(route.length<2||stores.stock<need){brief(g,id,'军团驻留：'+(route.length<2?'行军通路中断。':stores.local?'国都粮道中断，驻地缺粮。':'国库军粮不足。'));continue;}
  const stepFrom=a.region;
  const fromRegion=a.originRegion??a.region;
  const next=route[1],r=g.world.regions[next],prev=r.owner;
  if(next!==target&&prev!==id&&!hasPact(g,id,prev,['passage','alliance'])){
   a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
   brief(g,id,'过境通路失效，军团驻留。');continue;
  }
  stores.draw(need);
  if(stores.local)brief(g,id,g.world.regions[a.region].name+'与国都粮道中断，本季从驻地粮仓取军粮 '+need+'。');
  if(next!==target||id===prev){
   a.region=next;a.movedSteps=(a.movedSteps??0)+1;a.fatigue=Math.min(3,(a.fatigue??0)+1);a.actedTurn=g.turn;
   if(next===target){
    const wasReinforce=a.against!==undefined&&id===prev;
    a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
    if(id===g.player)recordSeasonEvent(g,{kind:'move',subkind:'march',actorNation:id,isPlayerInvolved:true,major:false,amount:a.troops,title:`${wasReinforce?'合兵进驻':'进驻'}${r.name}`,summary:`第 ${a.id+1} 军抵达${r.name}${wasReinforce?'巩固新占城防':''}。`,region:next,from:fromRegion,route:[stepFrom,next]});
   }
   continue;
  }
  const defense=g.nations[prev],guard=defense.armies.filter(b=>b.region===next&&b.troops>0);
  const defendersBefore=guard.reduce((sum,b)=>sum+b.troops,0);
  // Legacy saves can contain an attack issued before wars became explicit.
  if(!atWar(g,id,prev))negotiate(g,{type:'declare',partner:prev},id,true);
  const flankMult=converging.has(next)?1.12:1;
  const longSup=!stores.local&&isLongSupply(g,id,a.region);
  const power=fieldStrength(g,id,a,false,stores.stock,stores.local,undefined,next)*flankMult;
  const reserve=armyStores(g,prev,next);
  const terrain=terrainDefenseMod(n,r);
  const rawFort=g.provinces[next].buildings.fort??0,siegeDmg=g.provinces[next].siegeDamage??0;
  const fort=Math.max(0,rawFort-siegeDmg),noFortPen=rawFort===0?Math.min(10,siegeDmg*5):0;
  const sealBastion=(g.provinces[next].cityTier??0)>=6&&g.provinces[next].citySeal==='bastion'?5:0;
  const defGov=defense.talents.find(t=>t.role==='governor'&&t.target===next);
  const govBastion=defGov&&talentStance(defGov)==='frontier'?3:0;
  const defMoraleMod=defenseMoraleFactor(g.provinces[next].morale);
  const guards=guard.reduce((sum,b)=>sum+fieldStrength(g,prev,b,true,reserve.stock,reserve.local),0);
  const opposition=(22-noFortPen+fort*12+sealBastion+govBastion+guards*defMoraleMod)*terrain*(.9+random(g)*.2);
  const won=power>=opposition,lossRate=n.tech[2]>=2?.92:1,guardLoss=defense.tech[2]>=2?.92:1;
  const losses=attackerBattleLoss(a.troops,power,opposition,lossRate);
  const retreat=retreatDestination(g,next,prev);
  detachTroops(a,losses);a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
  a.fatigue=Math.min(3,(a.fatigue??0)+1);a.actedTurn=g.turn;
  a.morale=limit((a.morale??80)+(won?8:-12),20,100);
  n.goods=Math.max(0,n.goods-Math.min(n.goods,Math.ceil(losses/6)));
  defense.goods=Math.max(0,defense.goods-Math.min(defense.goods,Math.ceil(guards/25)));
  g.provinces[next].lastDefense={turn:g.turn,attacker:id,won:!won,fortBonus:fort*12+sealBastion+govBastion,losses:0};
  (g.warBattles??=[]).push({a:id,b:prev,winner:won?id:prev,turn:g.turn});
  g.warBattles=g.warBattles.filter(wb=>wb.turn>=g.turn-8);
  const winnerNation=won?n:defense;
  if(winnerNation.tech[2]<6)(winnerNation.techInspire??=[0,0,0,0])[2]=1;
  if(winnerNation.policies?.recruit==='merit'){
   if(winnerNation.schooling)winnerNation.schooling.progress+=3;
   if(winnerNation.studyingTalent)winnerNation.studyingTalent.progress+=3;
   winnerNation.research+=4;
  }
  if(won){
   if(a.troops>0)a.veterancy=Math.min(3,(a.veterancy??0)+1);
   if(id===g.player&&(guard.some(b=>b.sieging!==undefined||b.harassing!==undefined)||(g.provinces[next].siegeDamage??0)>0)){
    (g.feats??={}).siegeBreaker=(g.feats.siegeBreaker??0)+1;
   }
   recordWarCapture(g,id,prev);
   a.region=next;r.owner=id;g.provinces[next].tax=-1;g.provinces[next].retainedTax=false;
   delete g.provinces[next].cityUpgrade;delete g.provinces[next].siegeDamage;delete g.provinces[next].stance;
   if(g.provinces[next].deeds)g.provinces[next].deeds!.garrisonStreak=0;
   for(const nat of g.nations)for(const arm of nat.armies)if(arm.sieging===next||arm.harassing===next){delete arm.sieging;delete arm.harassing;arm.defending=true;}
   (g.recentCaptures??=[]).push({nation:id,turn:g.turn});
   g.recentCaptures=g.recentCaptures.filter(c=>c.turn>=g.turn-8);
   for(const m of g.mandates??[])if(m.status==='active'&&m.regionId===next&&(m.kind==='tax_remission'||m.kind==='frontier_retention')){m.status='expired';m.summary='城池易主，旧令中止';}
   if(prev===g.player)g.lostProvince={region:next,turn:g.turn,enemy:id};
   for(const b of guard){detachTroops(b,defenderBattleLoss(b.troops,won,retreat,power,guard.length,guardLoss));if(retreat!==undefined)b.region=retreat;b.target=null;delete b.against;delete b.sieging;delete b.harassing;b.defending=true;delete b.originRegion;delete b.dispatchedTurn;delete b.movedSteps;b.morale=limit((b.morale??80)-12,20,100);b.actedTurn=g.turn;}
   for(const t of defense.talents)if(t.role==='governor'&&t.target===next){t.role='idle';t.target=-1;}
   if(seat(g,prev)<0)retireState(g,prev);
  }else{
   for(const b of guard){
    detachTroops(b,defenderBattleLoss(b.troops,won,retreat,power,guard.length,guardLoss));
    if(b.troops>0){b.veterancy=Math.min(3,(b.veterancy??0)+1);b.morale=limit((b.morale??80)+6,20,100);b.actedTurn=g.turn;}
   }
   const defDeeds=(g.provinces[next].deeds??=defaultDeeds());
   if(defDeeds.lastDefenseTurn!==g.turn){defDeeds.lastDefenseTurn=g.turn;defDeeds.defenseSeasons++;}
   if(g.challengeId==='challenge_hold'&&prev===g.player&&next===g.challengeMeta?.gate)g.challengeMeta.mainAttackRepelled=1;
  }
  n.relations[prev]=defense.relations[id]=Math.max(0,n.relations[prev]-15);
  const defLosses=defendersBefore-guard.reduce((sum,b)=>sum+b.troops,0);
  g.provinces[next].lastDefense!.losses=defLosses;
  const tutorial=g.story?.tutorialTracking;
  if(tutorial)tutorial.battleLosses+=id===g.player?losses:prev===g.player?defLosses:0;
  if(id===g.player||prev===g.player){
   const aftermath=!won?'进攻受挫，退回原地':!guard.length?'取得控制':retreat===undefined?'取得控制，守军无路可退':defLosses===defendersBefore?'取得控制，守军全损':'取得控制，守军余部撤至'+g.world.regions[retreat].name;
   const msg=r.name+'之战：'+g.world.countries[id].name+aftermath+'，攻方损失 '+losses+' 人，守方损失 '+defLosses+' 人，军粮消耗 '+need+'。';
   g.report.push(msg);
   const factors=[flankMult>1?'多路合围 +12%':'',longSup?'远线补给 −6%':'',fort?`${fort}级关城 +${fort*12}`:'',govBastion?'重边太守 +3':'',siegeDmg?`围城已削防(${siegeDmg}层)`:'',sealBastion?`边关柱石 +${sealBastion}`:'',terrain>1?`${r.terrain}地形 ×${terrain}`:'',stores.local?'断道取本地粮':''].filter(Boolean);
   const playerWon=(won&&id===g.player)||(!won&&prev===g.player);
   recordSeasonEvent(g,{kind:won?'capture':'battle',subkind:won?'capture':'battle',actorNation:id,targetNation:prev,winnerNation:won?id:prev,isPlayerInvolved:true,playerWon,losses:{attacker:losses,defender:defLosses},major:true,title:`${r.name}之战`,summary:msg,region:next,from:fromRegion,route:[stepFrom,next],delta:won?(prev===g.player?'失守':'攻克'):'激战',factors});
  }
 }
}
export function effectiveTax(g:Game,region:number){
 const r=g.world.regions[region],n=g.nations[r.owner],p=g.provinces[region],local=p.tax;
 if(p.seasonalExemption?.turn===g.turn&&p.seasonalExemption.owner===r.owner)return 0;
 return local>=0?local:(n.areaTaxes?.[r.macro]??n.tax);
}
function foodBudget(g:Game,region:number,n:Nation,funded:boolean){
 const p=g.provinces[region],r=g.world.regions[region],tax=effectiveTax(g,region);
 const governor=rolePower(n,'governor',region),farm=n.tech[0],water=n.tech[1],river=r.river||r.terrain==='河谷';
 const stanceDis=p.stance==='reserve'?.75:1;
 const intensity=p.disaster?Math.max(.12,1-(funded?n.budgets.water:0)*.08-(p.disaster.kind==='洪水'?p.buildings.levee*.19:0)-water*.035)*(river&&water>=6?.7:1)*stanceDis:0;
 const soil=r.terrain==='河谷'?1.18:r.terrain==='山地'?.9:1.04;
 const season=(g.turn-1)%4;
 const traitFarm=personality(g,r.owner)==='守成'?.04:0;
 const inspBonus=inspectorPower(n,r.macro)>0?.03:0;
 const stanceFarm=p.stance==='agri'&&(p.buildings.farm??0)>=1?.18:0;
 const tuntianBonus=n.policies?.frontier==='tuntian'&&n.armies.some(a=>a.region===region&&a.troops>=20)?.15:0;
 const mercPenalty=n.policies?.trade==='mercantile'?-.06:0;
 const edHarvest=edictSum(n).harvestPct;
 const govTalent=n.talents.find(t=>t.role==='governor'&&t.target===region);
 const govAgriFlat=govTalent&&talentStance(govTalent)==='agri'?2:0;
 const improvement=Math.max(0.5,1+traitFarm+inspBonus+stanceFarm+tuntianBonus+mercPenalty+edHarvest+farm*.07+governor*.05+(p.buildings.farm??0)*.08+(farm>=3&&(r.terrain==='平原'||r.terrain==='河谷')?.08:0)+(farm>=5&&season===2?.12:0)+(water>=5&&river&&p.buildings.levee?.10:0));
 const yieldLoss=p.disaster?.kind==='旱灾'?.65*(farm>=2?.8:1)*(water>=3&&river?.8:1):.25;
 const harvest=Math.floor(p.population/45*soil*[1.12,1.24,1.78,.37][season]*improvement*(1-yieldLoss*intensity))+govAgriFlat;
 const garrison=p.extraRations?Math.min(p.extraRations,Math.ceil(n.armies.reduce((sum,a)=>sum+(a.region===region?a.troops:0),0)/5)):0;
 const foodTax=Math.floor(harvest*.055*tax),intake=Math.max(1,Math.ceil(p.population/48))+garrison;
 return {harvest,foodTax,intake,garrison,balance:p.food+harvest-foodTax-intake,intensity,tax,governor};
}
export function provinceFood(g:Game,region:number,funded?:boolean){
 const id=g.world.regions[region].owner,n=g.nations[id];
 return foodBudget(g,region,n,funded??n.gold>=budgetCost(g,id));
}
function inlandRevenue(g:Game,id:number,population:number,morale:number,tax:number,market:number,n:Nation,governor:number,post=0,inspector=0,region=-1){
 const merchant=personality(g,id)==='商贸'?market:0;
 const mercExtra=n.policies?.trade==='mercantile'?market*2:0;
 const tuntianDrag=region>=0&&n.policies?.frontier==='tuntian'&&n.armies.some(a=>a.region===region&&a.troops>=20)?-Math.min(market,1):0;
 const govCommerce=region>=0&&market>=1&&n.talents.some(t=>t.role==='governor'&&t.target===region&&talentStance(t)==='commerce')?2:0;
 const base=Math.floor(population*tax*(.0018+.000024*morale))+market*(1+n.tech[3])+merchant+mercExtra+govCommerce+tuntianDrag+post+(tax?governor+(inspector>0?1:0):0);
 const stance=region>=0?g.provinces[region]?.stance:undefined;
 const stanceMult=stance==='agri'?.8:stance==='reserve'?.9:1;
 const edTax=Math.max(0.4,1+edictSum(n).taxPct);
 return Math.max(0,Math.round(base*stanceMult*edTax));
}
function projectProvince(g:Game,id:number,region:number,funded:boolean,reserve:number) {
 const n=g.nations[id],p=g.provinces[region],food=foodBudget(g,region,n,funded);
 const {tax,intensity,governor}=food;
 const insp=inspectorPower(n,g.world.regions[region].macro);
 const aid=food.balance<0&&reserve>0&&n.tech[0]>=6&&supplyRoute(g,id,seat(g,id),region).length?
  Math.min(12,reserve,-food.balance):0;
 const stock=food.balance+aid,short=stock<0;
 const ed=edictSum(n);
 const damaged=Math.ceil(intensity*(1-.12*governor)*p.population*.012);
 let popDelta=0,popReason='平稳休养';
 if(short){
  popDelta=Math.floor(stock*1.1);
  popReason='缺粮流失';
 }else if(p.morale>40){
  const taxRate=tax===0?.013:tax===1?.0075:tax===2?.003:-.0045;
  const surplusBonus=stock>=Math.ceil(p.population/48)*2+20?.003:0;
  const moraleBonus=p.morale>=75?.003:0;
  const localBonus=(p.buildings.farm??0)*.0018+(p.stance==='agri'&&(p.buildings.farm??0)>=1?.005:0)+((p.cityTier??0)>=4?.0025:0)+governor*.001+(n.policies?.military==='rotation'?.0025:0)+ed.popGrowthPct;
  const rate=taxRate+surplusBonus+moraleBonus+localBonus;
  popDelta=rate>=0?Math.max(1,Math.round(p.population*rate)):Math.min(-1,Math.round(p.population*rate));
  if(popDelta>0&&p.morale>=55&&tax<=1&&p.population<750){
   const recovery=Math.min(12,Math.ceil((800-p.population)/60));
   if(recovery>popDelta){popDelta=recovery;popReason='战后休养恢复';}
  }
  if(popReason==='平稳休养'){
   if(tax===3&&popDelta<=0)popReason='重税压制';
   else if(p.stance==='agri'&&(p.buildings.farm??0)>=1)popReason='劝农兴旺';
   else if(tax===0&&surplusBonus>0)popReason='免税余粮繁衍';
   else if(popDelta>0)popReason=surplusBonus>0?'余粮充足增长':'正常繁衍';
  }
 }else if(p.morale>=30){
  if(tax<=1){popDelta=Math.max(1,Math.round(p.population*.0015));popReason='民心尚浅缓增';}
  else if(tax===3){popDelta=-Math.max(1,Math.round(p.population*.0035));popReason='重税压制';}
  else{popReason='民心偏低停滞';}
 }else{
  popDelta=-Math.max(2,Math.round(p.population*.004));
  popReason='民心低迷流失';
 }
 if(damaged>0&&popDelta-damaged<0)popReason='灾荒减口';
 const population=limit(p.population+popDelta-damaged,80,12000);
 const hasGarrison=p.retainedTax&&n.armies.some(a=>a.region===region&&a.troops>0);
 const jimiMorale=hasGarrison&&n.policies?.frontier==='jimi'?2:0;
 const conscriptMorale=n.policies?.military==='conscription'?-1:0;
 const taxMorale=tax===0?4:tax===1?1:tax===2?-1:-5;
 const morale=limit(p.morale+(short?-10:taxMorale+Number(governor>0)+Number(!!hasGarrison)+jimiMorale+conscriptMorale+ed.moraleDelta),0,100);
 const post=p.buildings.post??0,traitCap=personality(g,id)==='守成'?15:0;
 const step=n.tech[0]>=4?90:70;
 const capacity=135+step*p.buildings.warehouse+8*n.tech[0]+25*post+traitCap+(n.policies?.trade==='grain_floor'?25:0)+(p.stance==='reserve'?40:0);
 const prevWhCap=p.buildings.warehouse>0?capacity-step:capacity;
 const rawTax=inlandRevenue(g,id,population,morale,tax,p.buildings.market,n,governor,post,insp,region);
 const keepRate=n.policies?.frontier==='jimi'?0.4:0.5;
 const centralTax=p.retainedTax?Math.floor(rawTax*keepRate):rawTax;
 const retCap=n.policies?.frontier==='jimi'?10:6;
 const retainedFood=p.retainedTax&&rawTax>centralTax?Math.min(retCap,Math.ceil((rawTax-centralTax)/2)):0;
 const finalFood=limit(stock+retainedFood,0,capacity);
 const warehouseSaved=p.buildings.warehouse>0?Math.max(0,finalFood-limit(stock+retainedFood,0,prevWhCap)):0;
 return {population,morale,food:finalFood,aid,short,tax:centralTax,rawTax,levy:food.foodTax,warehouseSaved,popReason};
}
export function provinceOutlook(g:Game,region:number){
 const r=g.world.regions[region],p=g.provinces[region],id=r?.owner??-1,n=g.nations[id];
 if(!r||!p||!n)return {popDelta:0,moraleDelta:0,foodDelta:0,taxGold:0,harvest:0,intake:0,popReason:'平稳休养'};
 const funded=n.gold>=budgetCost(g,id);
 const food=foodBudget(g,region,n,funded);
 const proj=projectProvince(g,id,region,funded,n.grain);
 return {
  popDelta:proj.population-p.population,
  moraleDelta:proj.morale-p.morale,
  foodDelta:proj.food-p.food,
  taxGold:proj.tax,
  harvest:food.harvest,
  intake:food.intake,
  popReason:proj.popReason,
 };
}
export function populationOutlook(g:Game,id=g.player){
 let total=0,delta=0;
 for(const r of g.world.regions){
  if(r.owner!==id)continue;
  total+=g.provinces[r.id]?.population??0;
  delta+=provinceOutlook(g,r.id).popDelta;
 }
 return {total,delta};
}
// Hold borders, weather and deployments at their current values for the displayed estimate.
export function fiscalOutlook(g:Game,id=g.player){
 const n=g.nations[id];let gold=n.gold,grain=n.grain,goods=n.goods;
 const commercePaid=new Set<number>();
 for(const t of g.trades){
  if(t.blocked!==null||(t.buyer!==id&&t.seller!==id))continue;
  const sGrain=t.seller===id?grain:g.nations[t.seller].grain;
  if(g.nations[t.seller].policies?.trade==='grain_floor'&&t.resource==='grain'&&sGrain<120)continue;
  const unit=tradeUnitPrice(g,t.buyer,t.seller,t.resource);
  if(t.maxPrice!==undefined&&unit>t.maxPrice)continue;
  const price=t.amount*unit,freight=tradeFreight(g,t.buyer,t.route);
  const buyerGold=t.buyer===id?gold:g.nations[t.buyer].gold;
  const stock=t.seller===id?(t.resource==='grain'?grain:goods):g.nations[t.seller][t.resource];
  if(buyerGold<price+freight||stock<t.amount)continue;
  const buying=t.buyer===id;
  gold+=buying?-price-freight:price;
  if(t.resource==='grain')grain+=buying?t.amount:-t.amount;else goods+=buying?t.amount:-t.amount;
  for(const rid of t.route){
   const r=g.world.regions[rid],p=g.provinces[rid];
   if(r?.owner===id&&(p.cityTier??0)>=6&&p.citySeal==='commerce'&&!commercePaid.has(rid)){commercePaid.add(rid);gold+=2;}
  }
 }
 for(const a of n.armies){
  if(a.troops<=0)continue;
  if(a.sieging!==undefined||a.harassing!==undefined){
   if(a.target===null){
    const actTgt=a.sieging??a.harassing!;
    const sOwner=g.world.regions[actTgt]?.owner??-1;
    if(sOwner!==id&&atWar(g,id,sOwner)&&!hasPact(g,id,sOwner,['truce'])&&supplyRoute(g,id,seat(g,id),a.region).length){
     const need=marchRation(n,a,false);if(grain>=need)grain-=need;
    }
    continue;
   }
  }
  if(a.target===null)continue;
  const host=g.world.regions[a.target].owner;
  if(host!==id&&((a.against!==undefined&&a.against!==host)||hasPact(g,id,host,['truce','peace','alliance','passage','trade','marriage','coalition','vassal'])))continue;
  if(!supplyRoute(g,id,seat(g,id),a.region).length||march(g,id,a,a.target).length<2)continue;
  const need=marchRation(n,a,false);
  if(grain>=need)grain-=need;
 }
 const cost=budgetCost(g,id),funded=gold>=cost;if(funded)gold-=cost;
 const examCost=n.policies?.recruit==='exam'&&(n.schooling||n.studyingTalent)&&funded&&gold>=4?4:0;
 gold-=examCost;
 let levy=0,totalTax=0;
 for(const r of g.world.regions)if(r.owner===id){
  const p=projectProvince(g,id,r.id,funded,grain);gold+=p.tax;totalTax+=p.tax;levy+=p.levy;grain-=p.aid;
 }
 grain+=levy;
 for(const a of n.armies)if(supplyRoute(g,id,seat(g,id),a.region).length)grain-=Math.min(grain,standingRation(a,n));
 for(const s of g.subsidies??[]){
  if(s.remaining<=0||atWar(g,s.from,s.to)||seat(g,s.to)<0||seat(g,s.from)<0)continue;
  if(s.from===id&&gold>=s.amount)gold-=s.amount;
  else if(s.to===id&&g.nations[s.from].gold>=s.amount)gold+=s.amount;
 }
 for(const t of g.treaties){
  if(t.kind!=='vassal'||(t.a!==id&&t.b!==id))continue;
  const lord=t.lord??t.a,vas=lord===t.a?t.b:t.a;
  if(seat(g,vas)<0||seat(g,lord)<0)continue;
  let vasTax=0,vasGold=g.nations[vas].gold;
  if(vas===id){vasTax=totalTax;vasGold=gold;}
  else{
   const vCost=budgetCost(g,vas),vFunded=vasGold>=vCost;
   let vGrain=g.nations[vas].grain;
   for(const r of g.world.regions)if(r.owner===vas){const vp=projectProvince(g,vas,r.id,vFunded,vGrain);vasTax+=vp.tax;vGrain-=vp.aid;}
   vasGold=(vFunded?vasGold-vCost:vasGold)+vasTax;
  }
  const tribute=Math.min(Math.max(0,vasGold),Math.floor(vasTax*0.15));
  if(lord===id)gold+=tribute;else if(vas===id)gold-=tribute;
 }
 return {gold:gold-n.gold,grain:grain-n.grain};
}
function economy(g:Game,id:number,ids:number[]){
 const n=g.nations[id],b=n.budgets;let shortage=0,schools=0,totalTax=0,levy=0;
 if(!ids.length)return 0;
 const cost=budgetCost(g,id,b,ids.length),funded=n.gold>=cost,spent=funded?cost:0;n.gold-=spent;
 const examCost=n.policies?.recruit==='exam'&&(n.schooling||n.studyingTalent)&&funded&&n.gold>=4?4:0;
 if(examCost)n.gold-=examCost;
 let aid=0;
 const activeWar=(g.wars??[]).some(w=>w.a===id||w.b===id);
 for(const region of ids){
  const p=g.provinces[region],r=g.world.regions[region],projected=projectProvince(g,id,region,funded,n.grain);
  p.food=projected.food;p.morale=projected.morale;p.population=projected.population;
  n.grain-=projected.aid;aid+=projected.aid;shortage+=Number(projected.short);
  totalTax+=projected.tax;levy+=projected.levy;
  const marketGoods=p.buildings.market*(n.tech[3]>=2?2:1);
  const forestGoods=r.terrain==='林地'&&(p.stance==='workshop'||p.stance==='agri')?1:0;
  const agriPenalty=p.stance==='agri'&&(p.buildings.farm??0)>=1?1:0;
  n.goods+=Math.max(0,1+marketGoods+forestGoods-agriPenalty);
  let wkShifts=0,wkGoods=0;
  if(p.stance==='workshop'&&p.buildings.market>=1&&supplyRoute(g,id,seat(g,id),region).length>0){
   const safeWk=Math.ceil(p.population/48)*2+12;
   const shifts=Math.min(4,Math.floor(Math.max(0,p.food-safeWk)/2));
   if(shifts>0){p.food-=shifts*2;n.goods+=shifts*4;wkShifts=shifts;wkGoods=shifts*4;}
  }
  if(projected.warehouseSaved>0)(n.techInspire??=[0,0,0,0])[0]=1;
  schools+=p.buildings.school;
  const deeds=(p.deeds??=defaultDeeds());
  deeds.stableHistory.push(!p.disaster&&!projected.short&&projected.morale>=50?1:0);
  if(deeds.stableHistory.length>8)deeds.stableHistory.shift();
  const hasGov=n.talents.some(t=>t.role==='governor'&&t.target===region);
  if(n.schooling&&p.buildings.school>=1&&hasGov&&deeds.lastSchoolTurn!==g.turn){
   deeds.lastSchoolTurn=g.turn;deeds.schoolSeasons++;
  }
  const hasBorderWar=activeWar&&r.neighbors.some(v=>atWar(g,id,g.world.regions[v].owner));
  const localTroops=n.armies.reduce((s,a)=>s+(a.region===region?a.troops:0),0);
  deeds.garrisonStreak=hasBorderWar&&localTroops>=40&&!projected.short?deeds.garrisonStreak+1:0;
  if(id===g.player){
   const prevLog=p.buildingLog?.turn===g.turn?p.buildingLog:undefined;
   const marketGold=p.buildings.market*(1+n.tech[3])+(personality(g,id)==='商贸'?p.buildings.market:0);
   p.buildingLog={turn:g.turn,warehouseSaved:projected.warehouseSaved,marketGold,marketGoods,...(wkShifts>0?{workshopShifts:wkShifts,workshopGoods:wkGoods}:{}),...(prevLog?.leveeBlocked?{leveeBlocked:true}:{}),...(prevLog?.subvertWarned?{subvertWarned:true}:{})};
  }
  if(p.cityUpgrade){
   if(--p.cityUpgrade.remaining<=0){
    const targetTier=p.cityUpgrade.targetTier??4;
    const seal=p.cityUpgrade.seal;
    p.cityTier=targetTier;
    if(targetTier===6&&seal)p.citySeal=seal;
    delete p.cityUpgrade;
    if(id===g.player){
     const rName=r.name,tierName=cityTierName(g,region);
     brief(g,id,`${rName}营造落成，晋升${tierName}${seal?`（授城印「${CITY_SEALS[seal].name}」）`:''}。`);
     addChronicle(g,'building',`${rName}晋升${tierName}`,`${rName}营建完竣，晋阶为${tierName}${seal?`，特授「${CITY_SEALS[seal].name}」城印立传`:''}。`,[region]);
     recordSeasonEvent(g,{kind:'governance',subkind:'upgrade',actorNation:id,isPlayerInvolved:true,major:true,title:`${rName}升为${tierName}`,summary:`${rName}营建完竣，晋升${tierName}${seal?`并获授「${CITY_SEALS[seal].name}」印`:''}。`,region,delta:tierName});
    }
   }
  }
 }
 for(const region of ids){
  const p=g.provinces[region],post=p.buildings.post??0;
  if(!post)continue;
  const safe=Math.ceil(p.population/48)*2+(p.stance==='reserve'?28:12);
  const sealExtra=(p.cityTier??0)>=6&&p.citySeal==='granary'?4:0;
  let spare=Math.min(post*8+sealExtra,Math.floor(p.food-safe));
  if(spare<=0)continue;
  let postSent=0;const postTargets:string[]=[];
  for(const adj of g.world.regions[region].neighbors){
   if(g.world.regions[adj].owner!==id||!openEdge(g,region,adj))continue;
   const target=g.provinces[adj],need=Math.ceil(target.population/48)+6-target.food;
   if(need<=0)continue;
   const sent=Math.min(spare,Math.ceil(need));
   p.food-=sent;target.food+=sent;spare-=sent;postSent+=sent;postTargets.push(`${g.world.regions[adj].name}+${sent}`);
   if(spare<=0)break;
  }
  if(postSent>=10){
   const d=(p.deeds??=defaultDeeds());
   if(d.lastReliefTurn!==g.turn){d.lastReliefTurn=g.turn;d.reliefSeasons++;}
  }
  if(id===g.player&&postSent>0&&p.buildingLog){p.buildingLog.postSent=postSent;p.buildingLog.postTargets=postTargets;}
 }
 // Tier 4+ Prefecture and Inspector regional food coordination within each macro area
 const byMacro=new Map<number,number[]>();
 for(const rid of ids){const m=g.world.regions[rid].macro;const arr=byMacro.get(m)??[];arr.push(rid);byMacro.set(m,arr);}
 for(const [macro,mIds] of byMacro){
  const seats=mIds.filter(rid=>(g.provinces[rid].cityTier??0)>=4&&!g.provinces[rid].disaster);
  const inspActive=inspectorPower(n,macro)>0;
  let quota=seats.length*12+(inspActive?16:0);
  if(!quota)continue;
  const needy=mIds.filter(rid=>g.provinces[rid].food<Math.ceil(g.provinces[rid].population/48)+6).sort((a,b)=>g.provinces[a].food-g.provinces[b].food);
  const rich=mIds.filter(rid=>!g.provinces[rid].disaster&&g.provinces[rid].food>Math.ceil(g.provinces[rid].population/48)*2+(g.provinces[rid].stance==='reserve'?30:18)).sort((a,b)=>g.provinces[b].food-g.provinces[a].food);
  for(const dstId of needy){
   if(quota<=0)break;
   const dst=g.provinces[dstId],need=Math.ceil(dst.population/48)+6-dst.food;
   if(need<=0)continue;
   for(const srcId of rich){
    if(srcId===dstId||quota<=0)continue;
    const src=g.provinces[srcId],safe=Math.ceil(src.population/48)*2+(src.stance==='reserve'?28:14);
    const spare=Math.floor(src.food-safe);
    if(spare<=0||!supplyRoute(g,id,srcId,dstId).length)continue;
    const sent=Math.min(quota,spare,Math.ceil(need));
    if(sent<=0)continue;
    src.food-=sent;dst.food+=sent;quota-=sent;
    if(sent>=10){const d=(src.deeds??=defaultDeeds());if(d.lastReliefTurn!==g.turn){d.lastReliefTurn=g.turn;d.reliefSeasons++;}}
    brief(g,id,`${seats.length?'府城统筹':'巡按协调'}：自${g.world.regions[srcId].name}调拨 ${sent} 粮济${g.world.regions[dstId].name}。`);
    break;
   }
  }
 }
 n.gold+=totalTax;n.grain+=levy;
 if(g.mandates?.length){
  for(const m of g.mandates){
   if(m.status!=='active')continue;
   if((m.nation??g.player)!==id)continue;
   const r=g.world.regions[m.regionId],p=g.provinces[m.regionId];
   if(!r||r.owner!==id){
    if(m.kind==='relief_commission'&&(m.reservedGrain??0)>0){n.grain+=m.reservedGrain!;m.reservedGrain=0;}
    m.status='expired';m.summary=`${r?.name??'该地'}已易主，旧令自然中止`;continue;
   }
   if(m.kind==='relief_commission'){
    const exec=n.talents.find(t=>t.id===m.executorTalentId&&t.role==='governor'&&t.target===m.regionId);
    const open=supplyRoute(g,id,seat(g,id),m.regionId).length>0;
    if(!open){
     m.summary=`${r.name}粮道受阻，本季未送达（已送 ${m.delivered}，尚留额度 ${m.reservedGrain??0}）`;
     brief(g,id,`在办赈务：${m.summary}。`);
    }else if((m.reservedGrain??0)>0){
     const power=exec?aptitude(exec,'governor'):2;
     const batch=power>=4?m.reservedGrain!:(power===3?Math.ceil(m.quota*0.75):Math.ceil(m.quota*0.5));
     const sent=Math.min(m.reservedGrain!,Math.max(1,batch));
     p.food+=sent;m.reservedGrain!-=sent;m.delivered+=sent;
     const extraMorale=power>=4?2:power===3?1:0;
     if(extraMorale)p.morale=limit(p.morale+extraMorale,0,100);
     const who=exec?exec.name:'地方有司';
     m.summary=`${who}向${r.name}送达赈粮 ${sent}（累计 ${m.delivered}/${m.quota}）`;
     brief(g,id,`${r.name}收到赈粮 ${sent}（由${who}经办）。`);
     if(m.reservedGrain!<=0){
      m.status='completed';
      if(exec)addTalentDeed(exec,`第${g.turn}季：${r.name}赈粮${m.delivered}石`);
      addChronicle(g,'mandate',m.title,`${who}奉诏赈济${r.name}，实送达 ${m.delivered} 粮，如数完结。`,[m.regionId]);
      if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'mandate',actorNation:id,isPlayerInvolved:true,major:false,title:`${r.name}赈务完结`,summary:m.summary,region:m.regionId,delta:'赈毕'});
     }
    }
    if(m.status==='active'&&g.turn>=m.expiresTurn){
     const left=m.reservedGrain??0;
     if(left>0){n.grain+=left;m.reservedGrain=0;}
     m.status=m.delivered>=m.quota?'completed':'expired';
     const note=`${r.name}赈务到期，实送达 ${m.delivered} 粮${left?`，未用 ${left} 粮退回国仓`:''}`;
     m.summary=note;addChronicle(g,'mandate',m.title,note,[m.regionId]);
    }
   }else if(m.kind==='tax_remission'){
    if(p.tax!==0){m.status='revoked';m.summary=`${r.name}税级已另行调整，缓征中止`;continue;}
    const baseTax=m.savedTax!==undefined&&m.savedTax>=0?m.savedTax:(n.areaTaxes?.[r.macro]??n.tax);
    const gov=rolePower(n,'governor',m.regionId),post=p.buildings.post??0,insp=inspectorPower(n,r.macro);
    const hypothetical=inlandRevenue(g,id,p.population,p.morale,baseTax,p.buildings.market,n,gov,post,insp,m.regionId);
    const zeroTax=inlandRevenue(g,id,p.population,p.morale,0,p.buildings.market,n,gov,post,insp,m.regionId);
    m.actualRemittedGold=(m.actualRemittedGold??0)+Math.max(0,hypothetical-zeroTax);
    m.delivered++;
    m.summary=`${r.name}缓征第 ${m.delivered}/${m.quota} 季，累计实免赋税 ${m.actualRemittedGold} 金`;
    if(g.turn>=m.expiresTurn){
     p.tax=m.savedTax??-1;m.status='completed';
     const note=`${r.name} ${m.quota} 季缓征届满恢复原税例，累计实免 ${m.actualRemittedGold} 金`;
     m.summary=note;brief(g,id,note+'。');
     addChronicle(g,'policy',m.title,note,[m.regionId]);
     if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'mandate',actorNation:id,isPlayerInvolved:true,major:false,title:`${r.name}缓征期满`,summary:note,region:m.regionId});
    }
   }else if(m.kind==='frontier_retention'){
    if(!p.retainedTax){m.status='revoked';m.summary=`${r.name}已收回留税授权`;continue;}
    m.delivered++;
    m.summary=`${r.name}边臣留税第 ${m.delivered}/${m.quota} 季`;
    if(g.turn>=m.expiresTurn){
     p.retainedTax=false;m.status='completed';
     const note=`${r.name} ${m.quota} 季边臣留税期满，已自然收回中央统筹`;
     m.summary=note;brief(g,id,note+'。');
     addChronicle(g,'frontier',m.title,note,[m.regionId]);
    }
   }
  }
 }
 let upkeep=0,localSupply=0;
 for(const army of n.armies){
  if(army.troops>0&&(activeWar||army.target!==null)){
   const gear=Math.max(1,Math.floor(army.troops/60));
   n.goods-=Math.min(n.goods,gear);
  }else if(army.troops>=100){
   n.goods-=Math.min(n.goods,Math.floor(army.troops/100));
  }
  const need=standingRation(army,n),stores=armyStores(g,id,army.region),paid=Math.min(need,stores.stock);
  stores.draw(paid);upkeep+=paid;if(stores.local)localSupply+=paid;
  if(need>paid){
   const losses=Math.min(army.troops,Math.max(1,Math.ceil((need-paid)/need*army.troops*.04)));
   if(id===g.player&&g.story?.tutorialTracking)g.story.tutorialTracking.supplyLosses+=losses;
   detachTroops(army,losses);army.morale=limit((army.morale??80)-12,20,100);
   brief(g,id,g.world.regions[army.region].name+'军团'+(stores.local?'粮道中断，驻地存粮不足':'军粮不足')+'，减员 '+losses+' 人，士气大减。');
  }else if(army.target===null&&army.sieging===undefined&&army.harassing===undefined&&army.actedTurn!==g.turn){
   const underEnemyPressure=g.nations.some((nat,nid)=>nid!==id&&nat.armies.some(ea=>ea.troops>0&&(ea.sieging===army.region||ea.harassing===army.region)));
   if(!underEnemyPressure){
    army.fatigue=Math.max(0,(army.fatigue??0)-1);
    army.morale=limit((army.morale??80)+6,20,100);
   }
  }
 }
 n.shortage=shortage?n.shortage+1:0;
 n.research+=baseResearch(n,funded,schools)+rolePower(n,'scholar');
 if(n.studying!==null){const line=n.studying,cost=costOfStudy(n,line);if(n.research>=cost){n.research-=cost;n.tech[line]++;if(n.techInspire)n.techInspire[line]=0;n.studying=null;const tTitle=researchItems[line][n.tech[line]-1];brief(g,id,'研究完成：'+tTitle+'。');if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'tech',actorNation:id,isPlayerInvolved:true,major:true,title:`研成「${tTitle}」`,summary:`学术路线突破，已完成「${tTitle}」研究。`,region:seat(g,id)>=0?seat(g,id):undefined,delta:tTitle});}}
 const hasAcademySeal=ids.some(rid=>(g.provinces[rid].cityTier??0)>=6&&g.provinces[rid].citySeal==='academy'&&n.talents.some(t=>t.role==='governor'&&t.target===rid));
 const examBoost=n.policies?.recruit==='exam'&&funded?2:0;
 const studyGain=(funded?b.education:0)+Math.min(4,schools)+(hasAcademySeal?1:0)+examBoost;
 if(n.schooling){
  n.schooling.progress+=studyGain;
  if(n.schooling.progress>=8){addTalent(n,n.schooling.focus,g.turn,g.world.seed,id);const grad=n.talents[n.talents.length-1];brief(g,id,'人才毕业：'+grad.name+'可供任命。');if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'talent',actorNation:id,isPlayerInvolved:true,major:false,title:`新才出仕：${grad.name}`,summary:`${grad.name}学业成满，可供朝廷任命。`,region:seat(g,id)>=0?seat(g,id):undefined});n.schooling=null;}
 }
 if(n.studyingTalent){
  const st=n.talents.find(t=>t.id===n.studyingTalent!.talentId&&t.retire>g.turn);
  if(!st)delete n.studyingTalent;
  else{
   n.studyingTalent.progress+=studyGain;
   if(n.studyingTalent.progress>=4){
    if(st.skill<5){st.skill++;addTalentDeed(st,`第${g.turn}季：学舍进修精进（才能升至 ${st.skill}）`);}
    brief(g,id,`${st.name}学舍进修成业，才能升至 ${st.skill}。`);
    if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'talent',actorNation:id,isPlayerInvolved:true,major:false,title:`${st.name}进修成业`,summary:`${st.name}学舍深造有成，才能升至 ${st.skill}。`});
    delete n.studyingTalent;
   }
  }
 }
 for(const t of n.talents)if(t.retire===g.turn){
  if((t.deeds?.length??0)>=2||t.skill>=4){
   const hall=(n.retiredHall??=[]);
   hall.push({name:t.name,focus:t.focus,skill:t.skill,deeds:[...(t.deeds??[])],retiredTurn:g.turn});
   if(hall.length>12)hall.shift();
  }
  brief(g,id,t.name+'致仕，职位出缺。');
  if(id===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'talent',actorNation:id,isPlayerInvolved:true,major:false,title:`${t.name}致仕归田`,summary:`${t.name}任满致仕，原职出缺待补。`});
 }
 n.talents=n.talents.filter(t=>t.retire>g.turn);
 if(n.studyingTalent&&!n.talents.some(t=>t.id===n.studyingTalent!.talentId))delete n.studyingTalent;
 if(id===g.player){
  g.report.push('国库税入 '+totalTax+' 金，预算支出 '+(spent+examCost)+' 金'+(funded?'':'（经费不足，预算暂停，未扣款）')+'，征收 '+levy+' 粮，常备军粮耗 '+upkeep+(localSupply?'（其中驻地筹粮 '+localSupply+'）':'')+(aid?'，常平仓调拨 '+aid+' 粮':'')+'。');
  if(shortage){g.report.push(shortage+' 区口粮不足，民心与人口下降。');recordSeasonEvent(g,{kind:'governance',subkind:'shortage',actorNation:id,isPlayerInvolved:true,major:true,title:`${shortage}区粮荒告警`,summary:`本季有 ${shortage} 座城池口粮不足，民心与人口受损。`,delta:'缺粮'});}
  if(g.turn%4===0&&g.playstyle==='deep'){
   const activeNotes=(g.mandates??[]).filter(m=>m.status==='active'||m.expiresTurn>=g.turn-3).slice(-2).map(m=>m.summary||m.title);
   const whNote=ids.map(rid=>({rid,saved:g.provinces[rid].buildingLog?.warehouseSaved??0})).filter(x=>x.saved>0).sort((a,b)=>b.saved-a.saved)[0];
   const parts=[...activeNotes,whNote?`${g.world.regions[whNote.rid].name}仓廪多留余粮 ${whNote.saved}`:'',shortage?`${shortage}区冬储吃紧`:'冬储尚稳'].filter(Boolean);
   addChronicle(g,'winter',`第${1+Math.floor((g.turn-1)/4)}年冬纪`,parts.join('；')+'。',whNote?[whNote.rid]:[]);
  }
 }
 return totalTax;
}
function settleDiplomacyFinancesAndOps(g:Game,turnTaxes:number[]){
 if(g.subsidies?.length){
  const keep:Subsidy[]=[];
  for(const s of g.subsidies){
   if(s.remaining<=0||atWar(g,s.from,s.to)||seat(g,s.from)<0||seat(g,s.to)<0)continue;
   const donor=g.nations[s.from],recv=g.nations[s.to];
   if(donor.gold>=s.amount){
    donor.gold-=s.amount;recv.gold+=s.amount;
    donor.relations[s.to]=recv.relations[s.from]=limit(donor.relations[s.to]+2,0,90);
    if(s.from===g.player||s.to===g.player){
     g.report.push(`持续资助：${g.world.countries[s.from].name}向${g.world.countries[s.to].name}拨付 ${s.amount} 金（关系 +2）。`);
    }
   }else{
    if(s.from===g.player||s.to===g.player)g.report.push(`持续资助暂缓：${g.world.countries[s.from].name}国库不足 ${s.amount} 金。`);
   }
   s.remaining--;
   if(s.remaining>0)keep.push(s);
  }
  g.subsidies=keep;
 }
 for(const t of g.treaties){
  if(t.kind!=='vassal')continue;
  const lord=t.lord??t.a,vas=lord===t.a?t.b:t.a;
  if(seat(g,lord)<0||seat(g,vas)<0)continue;
  const vasNation=g.nations[vas],lordNation=g.nations[lord];
  const tribute=Math.min(Math.max(0,vasNation.gold),Math.floor((turnTaxes[vas]??0)*0.15));
  if(tribute>0){
   vasNation.gold-=tribute;lordNation.gold+=tribute;
   if(lord===g.player||vas===g.player){
    g.report.push(`附庸朝贡：${g.world.countries[vas].name}向${g.world.countries[lord].name}纳贡 ${tribute} 金。`);
   }
  }
 }
 if(g.operations?.length){
  const activeOps:DiplomaticOperation[]=[];
  for(const op of g.operations){
   const n=g.nations[op.actor];
   const env=n?.talents.find(v=>v.id===op.talentId);
   const freeEnvoy=()=>{if(env){env.role='idle';env.target=-1;}};
   if(!n||seat(g,op.actor)<0||seat(g,op.targetNation)<0||(op.thirdNation!==undefined&&seat(g,op.thirdNation)<0)){
    freeEnvoy();continue;
   }
   if(op.kind==='subvert'){
    const rid=op.targetRegion!,r=g.world.regions[rid];
    if(!r||r.owner!==op.targetNation||seat(g,op.targetNation)===rid||g.world.countries[op.targetNation].capital===rid||hasPact(g,op.actor,op.targetNation,['alliance','marriage','vassal'])){
     freeEnvoy();
     brief(g,op.actor,`${r?.name??'目标城'}局势已变，策反中止，使节回朝。`);
     continue;
    }
   }
   op.remaining--;
   if(op.kind==='subvert'&&op.remaining===1){
    op.warned=true;
    const rid=op.targetRegion!,r=g.world.regions[rid],p=g.provinces[rid];
    p.buildingLog={...(p.buildingLog??{}),turn:g.turn,subvertWarned:true};
    const msg=`密报预警：${r.name}发现外使暗通迹象（疑出自${g.world.countries[op.actor].name}），可于下季「查访反制」或增兵筑馆防备！`;
    brief(g,op.targetNation,msg);
    if(op.targetNation===g.player){
     recordSeasonEvent(g,{kind:'diplomacy',subkind:'diplomacy',actorNation:op.actor,targetNation:op.targetNation,isPlayerInvolved:true,major:true,title:`${r.name}细作预警`,summary:msg,region:rid});
     addChronicle(g,'diplomacy',`${r.name}细作预警`,msg,[rid]);
    }
   }
   if(op.remaining>0){activeOps.push(op);continue;}
   freeEnvoy();
   const skill=env?aptitude(env,'envoy'):2;
   if(op.kind==='sowDiscord'&&op.thirdNation!==undefined){
    const a=g.nations[op.targetNation],b=g.nations[op.thirdNation];
    const drop=14+skill*2;
    a.relations[op.thirdNation]=b.relations[op.targetNation]=limit(a.relations[op.thirdNation]-drop,0,100);
    const note=`外使离间：${env?.name??'使节'}使${g.world.countries[op.targetNation].name}与${g.world.countries[op.thirdNation].name}交恶（关系 -${drop}）。`;
    brief(g,op.actor,note);
    if(op.targetNation===g.player||op.thirdNation===g.player)g.report.push(`流言蜚语离间邻邦，${g.world.countries[op.targetNation].name}与${g.world.countries[op.thirdNation].name}关系 -${drop}。`);
   }else if(op.kind==='subvert'&&op.targetRegion!==undefined){
    const rid=op.targetRegion,r=g.world.regions[rid],p=g.provinces[rid],defOwner=r.owner,defNation=g.nations[defOwner];
    const fort=p.buildings.fort??0,embassy=p.buildings.embassy??0;
    const guardTroops=defNation.armies.filter(a=>a.region===rid&&a.troops>0).reduce((s,a)=>s+a.troops,0);
    const atkPower=45+skill*6+Math.round((100-p.morale)*0.4)+embassyContactBonus(g,op.actor,defOwner);
    const jimiDef=defNation.policies?.frontier==='jimi'&&p.retainedTax?12:0;
    const defPower=50+fort*8+embassy*6+jimiDef+Math.min(25,Math.floor(guardTroops/4));
    if(p.buildingLog)delete p.buildingLog.subvertWarned;
    p.subvertCooldown=g.turn+6;
    if(atkPower>defPower){
     recordWarCapture(g,op.actor,defOwner);
     r.owner=op.actor;p.tax=-1;p.retainedTax=false;delete p.cityUpgrade;
     if(p.deeds)p.deeds.garrisonStreak=0;
     (g.recentCaptures??=[]).push({nation:op.actor,turn:g.turn});
     g.recentCaptures=g.recentCaptures.filter(c=>c.turn>=g.turn-8);
     for(const t of defNation.talents)if(t.role==='governor'&&t.target===rid){t.role='idle';t.target=-1;}
     const retreat=r.neighbors.find(v=>g.world.regions[v].owner===defOwner)||seat(g,defOwner);
     for(const b of defNation.armies)if(b.region===rid){if(retreat>=0)b.region=retreat;else detachTroops(b,b.troops);b.target=null;delete b.against;b.defending=true;}
     n.relations[defOwner]=defNation.relations[op.actor]=Math.max(0,n.relations[defOwner]-20);
     const winMsg=`策反成事：${r.name}内应开城，归属${g.world.countries[op.actor].name}（攻势 ${atkPower} > 守备 ${defPower}）。`;
     brief(g,op.actor,winMsg);brief(g,defOwner,winMsg);
     if(op.actor===g.player||defOwner===g.player){
      recordSeasonEvent(g,{kind:'diplomacy',subkind:'capture',actorNation:op.actor,targetNation:defOwner,winnerNation:op.actor,isPlayerInvolved:true,playerWon:op.actor===g.player,major:true,title:`${r.name}策反易主`,summary:winMsg,region:rid});
      addChronicle(g,'diplomacy',`${r.name}策反易主`,winMsg,[rid]);
     }
     if(seat(g,defOwner)<0)retireState(g,defOwner);
    }else{
     n.reputation=limit((n.reputation??60)-6,0,100);
     const failMsg=`策反受阻：${r.name}守备严密（攻势 ${atkPower} ≤ 守备 ${defPower}），使节被逐，声誉 -6。`;
     brief(g,op.actor,failMsg);brief(g,defOwner,`${r.name}守城吏卒击退外使潜图。`);
    }
   }
  }
  g.operations=activeOps;
 }
}
const oldRiverFlows=new WeakMap<World,Int16Array>();
export function downstreamRegion(g:Game,region:number){
 const r=g.world.regions[region];
 if(r.riverTo!==undefined)return r.riverTo;
 if(!r.river&&r.terrain!=='河谷')return -1;
 let flow=oldRiverFlows.get(g.world);
 if(!flow){
  // The 2.0 save records river membership and ports but omits directed reaches.
  const regions=g.world.regions,isRiver=(v:number)=>regions[v].river||regions[v].terrain==='河谷';
  const links=regions.map(s=>isRiver(s.id)?s.neighbors.filter(v=>isRiver(v)&&!g.world.seaLanes.some(([a,b])=>(a===s.id&&b===v)||(b===s.id&&a===v))):[]);
  flow=riverDrainage(regions,Uint8Array.from(regions,s=>Number(s.port)),links);oldRiverFlows.set(g.world,flow);
 }
 return flow[region];
}
function weather(g:Game){
 const flooding=new Set<number>();
 for(const f of g.forecast){
  const r=g.world.regions[f.region],p=g.provinces[f.region],water=g.nations[r.owner].tech[1];
  if(f.upstream!==undefined&&p.buildings.levee>0){
   p.buildingLog={...(p.buildingLog??{}),turn:g.turn,leveeBlocked:true};
   (g.nations[r.owner].techInspire??=[0,0,0,0])[1]=1;
   brief(g,r.owner,r.name+'堤防拦住上游洪峰。');
   if(r.owner===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'levee',actorNation:r.owner,isPlayerInvolved:true,major:false,title:`${r.name}堤防安澜`,summary:`${r.name}堤防成功拦截上游洪峰。`,region:f.region,from:f.upstream,delta:'拦洪'});
   continue;
  }
  const duration=f.kind==='洪水'&&water>=4?1:2;
  p.disaster={kind:f.kind,remaining:duration};
  if(f.kind==='洪水')flooding.add(f.region);
  const disMsg=r.name+(f.upstream!==undefined?'受到上游洪峰波及，发生':'发生')+f.kind+'，持续 '+duration+' 季。';
  brief(g,r.owner,disMsg);
  if(r.owner===g.player)recordSeasonEvent(g,{kind:'governance',subkind:'disaster',actorNation:r.owner,isPlayerInvolved:true,major:true,title:`${r.name}${f.kind}`,summary:disMsg,region:f.region,from:f.upstream,delta:f.kind});
 }
 g.forecast=[];
 for(const r of g.world.regions)if(g.provinces[r.id].disaster?.kind==='洪水'&&g.provinces[r.id].disaster!.remaining>=2)flooding.add(r.id);
 const warn=(region:number,kind:'旱灾'|'洪水'|'风暴',upstream?:number)=>{
  if(g.forecast.some(f=>f.region===region))return;
  g.forecast.push(upstream===undefined?{region,kind}:{region,kind,upstream});
  const r=g.world.regions[region];
  brief(g,r.owner,'下季预警：'+r.name+(upstream===undefined?'有'+kind+'风险。':'将受'+g.world.regions[upstream].name+'上游洪峰影响，可抢筑堤防。'));
 };
 for(const origin of flooding){
  const next=downstreamRegion(g,origin);
  if(next<0||g.provinces[next].disaster||g.provinces[next].buildings.levee)continue;
  const chance=g.nations[g.world.regions[origin].owner].tech[1]>=4?.35:.7;
  if(random(g)<chance)warn(next,'洪水',origin);
 }
 const nextSeason=g.turn%4,count=Math.ceil(g.provinces.length/50);
 if(nextSeason===3)return;
 for(let i=0;i<count;i++)if(random(g)<g.disasterRate*.47){
  const r=g.world.regions[Math.floor(random(g)*g.provinces.length)];
  const kinds:('旱灾'|'洪水'|'风暴')[]=[];
  if(nextSeason<=1)kinds.push('旱灾');
  if(nextSeason>=1&&(r.river||r.terrain==='河谷'))kinds.push('洪水');
  if(nextSeason>=1&&r.port)kinds.push('风暴');
  if(kinds.length&&!g.provinces[r.id].disaster)warn(r.id,kinds[Math.floor(random(g)*kinds.length)]);
 }
}
export interface Objective{text:string;current:number;target:number;regions:number[]}
export function objectiveDisplayValue(o:Objective):string {
 const rounded=Number(o.current.toFixed(2));
 // A rounded average must never make an unmet goal look complete.
 return o.current<o.target&&rounded>=o.target?'低于'+o.target:String(rounded);
}
function victoryMeter(g:Game):Objective[]{
 const land=g.world.regions.filter(r=>r.owner===g.player);
 if(g.mode==='unity')return [{text:'控制可占领地区',current:land.length,target:Math.ceil(g.provinces.length*.6),regions:land.map(r=>r.id)}];
 if(g.mode==='trade'){
  const hubs=g.world.regions.filter(r=>r.hub),capital=seat(g,g.player);
  const reached=new Set<number>(capital>=0?[capital]:[]),queue=[...reached];
  for(let i=0;i<queue.length;i++){const u=queue[i];for(const v of g.world.regions[u].neighbors)if(!reached.has(v)&&openEdge(g,u,v)&&hasPact(g,g.player,g.world.regions[v].owner,['trade','alliance','passage'])){queue.push(v);reached.add(v);}}
  const connected=hubs.filter(r=>reached.has(r.id));
  return [{text:'连通区域枢纽',current:connected.length,target:Math.ceil(hubs.length*.6),regions:connected.map(r=>r.id)},
   {text:'覆盖三个大区',current:new Set(connected.map(r=>r.macro)).size,target:3,regions:[]}];
 }
 if(g.mode==='governance'){
  const n=g.nations[g.player];
  const landTarget=Math.min(g.provinces.length,Math.max(4,Math.ceil(g.provinces.length*.3)));
  const prefs=land.filter(r=>(g.provinces[r.id]?.cityTier??0)>=4);
  const seals=land.filter(r=>(g.provinces[r.id]?.cityTier??0)>=6&&Boolean(g.provinces[r.id]?.citySeal));
  const avgMorale=land.length?Math.round(land.reduce((s,r)=>s+g.provinces[r.id].morale,0)/land.length):0;
  const zeroShortage=(n?.shortage??0)===0&&!land.some(r=>g.provinces[r.id].food<=0);
  const techSum=(n?.tech??[0,0,0,0]).reduce((s,v)=>s+v,0);
  return [
   {text:'治下实控区数',current:land.length,target:landTarget,regions:land.map(r=>r.id)},
   {text:'建成府城以上重镇',current:prefs.length,target:2,regions:prefs.map(r=>r.id)},
   {text:'缔造授印名城',current:seals.length,target:1,regions:seals.map(r=>r.id)},
   {text:'全境平均民心（零断粮）',current:zeroShortage?avgMorale:0,target:75,regions:[]},
   {text:'四科总科技等级',current:techSum,target:12,regions:[]},
  ];
 }return [];
}
export function expansionFrictionSummary(g:Game,actor=g.player):{items:string[];heat:number}{
 const items:string[]=[];
 let heat=0;
 const own=g.world.regions.filter(r=>r.owner===actor);
 const unstable=own.filter(r=>{
  const h=g.provinces[r.id]?.deeds?.stableHistory??[];
  return h.length>=1&&h.slice(-2).some(v=>v===0);
 });
 if(unstable.length){
  heat+=unstable.length;
  items.push(`新附或受扰未稳：${unstable.slice(0,3).map(r=>r.name).join('、')}${unstable.length>3?` 等 ${unstable.length} 城`:''}`);
 }
 const retained=own.filter(r=>g.provinces[r.id]?.retainedTax);
 if(retained.length){
  heat+=retained.length;
  items.push(`边臣留税分权：${retained.map(r=>r.name).join('、')}（上缴减半、调回或引抵触）`);
 }
 const cap=seat(g,actor);
 if(cap>=0){
  const longRoutes=own.filter(r=>{
   if(r.id===cap)return false;
   const rt=supplyRoute(g,actor,cap,r.id);
   return rt.length>5||rt.length===0;
  });
  if(longRoutes.length){
   heat+=longRoutes.length;
   items.push(`远线/断路承压：${longRoutes.slice(0,3).map(r=>r.name).join('、')}（粮道过长或受阻）`);
  }
 }
 const recCaps=(g.recentCaptures??[]).filter(c=>c.nation===actor&&c.turn>=g.turn-8).length;
 if(recCaps>=2||own.length>=Math.ceil(g.world.regions.length*0.35)){
  heat+=2;
  items.push(`扩土威慑偏高：近 8 季夺城 ${recCaps} 座（占疆 ${(own.length/Math.max(1,g.world.regions.length)*100).toFixed(0)}%），易招邻邦合纵制衡`);
 }
 return {items,heat};
}
export function nationStage(g:Game,id=g.player):{stage:'立足'|'兴国'|'称雄'|'帝国';desc:string;nextHint:string}{
 const n=g.nations[id],own=g.world.regions.filter(r=>r.owner===id);
 const share=g.world.regions.length?own.length/g.world.regions.length:0;
 const techTot=(n?.tech??[0,0,0,0]).reduce((s,v)=>s+v,0);
 const highCities=own.filter(r=>(g.provinces[r.id]?.cityTier??0)>=4).length;
 const seals=own.filter(r=>(g.provinces[r.id]?.cityTier??0)>=6&&Boolean(g.provinces[r.id]?.citySeal)).length;
 if(share>=0.45||(own.length>=12&&techTot>=10&&seals>=1))return {stage:'帝国',desc:'广土众民、重镇林立，具备扫平六合之势',nextHint:'巩固防线与外交均势，直取终局大业'};
 if(share>=0.25||highCities>=2||techTot>=8)return {stage:'称雄',desc:'府城初成、国力日盛，足以纵横列国',nextHint:'争创名城授印与扩张要冲，迈向帝国气象'};
 if(own.length>=4||techTot>=4||own.some(r=>(g.provinces[r.id]?.cityTier??0)>=2))return {stage:'兴国',desc:'政令通达、县镇渐起，步入强盛之途',nextHint:'培育人才并晋升府城，增强全区调度与科研'};
 return {stage:'立足',desc:'草创基业、保境安民，亟待修明内政',nextHint:'稳固粮储民心、升阶村镇县城以壮根基'};
}
export function computeEndingRating(g:Game):{grade:'甲上'|'甲'|'乙'|'丙'|'丁';title:string;epitaph:string}{
 const out=classifyOutcome(g);
 const own=g.world.regions.filter(r=>r.owner===g.player).length;
 const share=g.world.regions.length?own/g.world.regions.length:0;
 const amb=g.completedAmbitions??0;
 const rep=reputation(g.nations[g.player]??{gold:0,grain:0,goods:0,research:0,tax:1,budgets:{army:1,education:1,water:1},tech:[0,0,0,0],studying:null,talents:[],armies:[],schooling:null,nextTalent:0,nextArmy:0,relations:[],shortage:0});
 const stg=nationStage(g,g.player).stage;
 const seals=g.world.regions.filter(r=>r.owner===g.player&&g.provinces[r.id]?.citySeal).length;
 const diff=difficultyNames[g.aiDifficulty??'normal'];
 const tag=`〔${stg}气象 · ${diff}难度${seals?` · 名城 ${seals} 座`:''}〕`;
 if(out==='defeat')return {grade:'丁',title:'功败垂成',epitaph:`实控 ${own} 省，完成方略 ${amb} 项；惜乎局势骤变未能克竟全功。${tag}`};
 if(out==='rank'){
  const rnk=g.endingRank??2;
  if(rnk<=2)return {grade:'乙',title:'群雄并立',epitaph:`两百季位列第 ${rnk}，实控 ${own} 省、信誉 ${rep}，达成阶段方略 ${amb} 项。${tag}`};
  return {grade:'丙',title:'偏安一方',epitaph:`两百季位列第 ${rnk}，保全宗庙于战乱之中（达成方略 ${amb} 项）。${tag}`};
 }
 if(amb>=3||(share>=0.65&&rep>=65))return {grade:'甲上',title:'盛世一统',epitaph:`实成 ${amb} 项朝廷阶段方略，实控 ${(share*100).toFixed(0)}% 疆域且四方信誉 ${rep}，可谓有制之师。${tag}`};
 if(amb>=1||rep>=55)return {grade:'甲',title:'定鼎中兴',epitaph:`历经战和考验完成 ${amb} 项阶段方略，信誉 ${rep}，克成大业。${tag}`};
 return {grade:'乙',title:'克定大局',epitaph:`虽成终局目标（完成方略 ${amb} 项），然内政与邦交仍有可进之境。${tag}`};
}
export function generateAmbitionOffers(g:Game):AmbitionOffer[]{
 if(g.story||g.challengeId||g.playstyle!=='deep'||g.victory||seat(g,g.player)<0)return [];
 const own=g.world.regions.filter(r=>r.owner===g.player);
 if(!own.length)return [];
 const seen=new Set(g.ambitionMilestones??[]);
 const recCaps=(g.recentCaptures??[]).filter(c=>c.nation===g.player&&c.turn>=g.turn-8).length;
 const isHegemon=own.length>=Math.max(10,Math.ceil(g.world.regions.length*0.35))||recCaps>=3;
 const hasHungryOrWinter=own.some(r=>g.provinces[r.id].food<18)||((g.turn-1)%4>=2);
 const activeWar=(g.wars??[]).find(w=>w.a===g.player||w.b===g.player);
 const priorityPool:AmbitionOffer[]=[];
 const fallbackPool:AmbitionOffer[]=[];
 const pushOffer=(offer:AmbitionOffer,isMilestone:boolean)=>(isMilestone?priorityPool:fallbackPool).push(offer);

 if(activeWar){
  const foe=activeWar.a===g.player?activeWar.b:activeWar.a;
  const foeBorder=g.world.regions.find(r=>r.owner===foe&&r.neighbors.some(v=>g.world.regions[v].owner===g.player));
  if(foeBorder){
   pushOffer({
    id:`amb-peace-${g.turn}`,kind:'peace_pact',
    title:`止戈息民（对${g.world.countries[foe].name}）`,
    desc:`8 季内与${g.world.countries[foe].name}议和休兵，或攻取其边城${foeBorder.name}。`,
    target:1,deadline:g.turn+8,regions:[foeBorder.id],metaId:foe,
    rewardLabel:'45金、信誉+6、4季「休兵息民」国诏',
   },!seen.has('first_war'));
  }
 }
 const frontierNoFort=own.find(r=>(g.provinces[r.id].buildings.fort??0)<1&&r.neighbors.some(v=>g.world.regions[v].owner!==g.player))
  ??own.find(r=>r.neighbors.some(v=>g.world.regions[v].owner!==g.player));
 if(frontierNoFort){
  pushOffer({
   id:`amb-fort-${g.turn}`,kind:'frontier_fort',
   title:isHegemon?`威服固关（${frontierNoFort.name}）`:`固关筑垒（${frontierNoFort.name}）`,
   desc:isHegemon?`拓土招致周边戒备：8 季内令${frontierNoFort.name}建成 ≥1 级关城且驻军 ≥40 人。`:`8 季内使${frontierNoFort.name}建成 ≥1 级关城且驻军 ≥40 人。`,
   target:1,deadline:g.turn+8,regions:[frontierNoFort.id],
   rewardLabel:'40物资、4季「边备严整」国诏（战力+6%）',
  },isHegemon&&!seen.has('hegemon_coalition'));
 }
 const nonWarPartner=g.world.countries.find(c=>c.id!==g.player&&seat(g,c.id)>=0&&!atWar(g,g.player,c.id));
 if(nonWarPartner){
  const capMacro=new Set(own.map(r=>r.macro)).size;
  pushOffer({
   id:`amb-trade-${g.turn}`,kind:'trade_streak',
   title:capMacro>=2?'商脉贯通 · 跨域实交':'商脉贯通',
   desc:'10 季内经有效商约实交粮食或物资 ≥2 季（不限伙伴）。',
   target:2,deadline:g.turn+10,regions:[seat(g,g.player),seat(g,nonWarPartner.id)].filter(x=>x>=0),
   rewardLabel:'55金、研究+12、商路实践启发',
  },false);
 }
 pushOffer({
  id:`amb-winter-${g.turn}`,kind:'winter_safe',
  title:'安澜保冬',
  desc:'8 季内度过 1 个完整冬季，且该冬全境省区存粮 ≥8、无缺粮告警。',
  target:1,deadline:g.turn+8,regions:[seat(g,g.player)].filter(x=>x>=0),
  rewardLabel:'45金、全境民心+4、信誉+5',
 },hasHungryOrWinter&&!seen.has('winter_crisis'));
 const totalPop=own.reduce((s,r)=>s+g.provinces[r.id].population,0);
 const popGoal=Math.min(12000*own.length,totalPop+Math.max(150,Math.round(totalPop*0.06)));
 pushOffer({
  id:`amb-pop-${g.turn}`,kind:'pop_milestone',
  title:own.length>=10?'抚定十郡 · 休养生息':'休养生息',
  desc:`12 季内使全国实控总人口达到 ${popGoal}（当前 ${totalPop}）。`,
  target:popGoal,deadline:g.turn+12,regions:[seat(g,g.player)].filter(x=>x>=0),
  rewardLabel:'50金、40粮、农政实践启发',
 },own.length>=10&&!seen.has('ten_cities'));

 const merged=[...priorityPool,...fallbackPool];
 const pick0=merged[0];
 if(!pick0)return [];
 const rest=merged.filter(o=>o.kind!==pick0.kind);
 const pick1=rest.length?rest[(g.turn+g.world.seed)%rest.length]:undefined;
 return pick1?[pick0,pick1]:[pick0];
}
function advanceAmbition(g:Game){
 if(g.story||g.challengeId||g.playstyle!=='deep'||g.victory||seat(g,g.player)<0)return;
 const amb=g.ambition;
 const own=g.world.regions.filter(r=>r.owner===g.player);
 const n=g.nations[g.player];
 if(amb&&amb.status==='active'){
  let done=false;
  if(amb.kind==='winter_safe'){
   const isWinter=(g.turn-1)%4===3;
   const safe=own.length>0&&own.every(r=>g.provinces[r.id].food>=8&&provinceFood(g,r.id).balance>=0);
   if(isWinter&&safe)amb.current=Math.min(amb.target,amb.current+1);
   done=amb.current>=amb.target;
  }else if(amb.kind==='trade_streak'){
   const traded=own.some(r=>g.provinces[r.id].deeds?.lastTradeTurn===g.turn);
   if(traded)amb.current=Math.min(amb.target,amb.current+1);
   done=amb.current>=amb.target;
  }else if(amb.kind==='frontier_fort'){
   const rid=amb.regions[0];
   const okFort=rid!==undefined&&g.world.regions[rid]?.owner===g.player&&(g.provinces[rid]?.buildings.fort??0)>=1&&n.armies.some(a=>a.region===rid&&a.troops>=40);
   amb.current=okFort?1:0;
   done=okFort;
  }else if(amb.kind==='pop_milestone'){
   const totalPop=own.reduce((s,r)=>s+g.provinces[r.id].population,0);
   amb.current=totalPop;
   done=totalPop>=amb.target;
  }else if(amb.kind==='peace_pact'){
   const foe=amb.metaId??-1,rid=amb.regions[0];
   const okPeace=(foe>=0&&(!atWar(g,g.player,foe)||seat(g,foe)<0))||(rid!==undefined&&g.world.regions[rid]?.owner===g.player);
   amb.current=okPeace?1:0;
   done=okPeace;
  }
  if(done){
   if(amb.kind==='winter_safe'){
    n.gold+=45;for(const r of own)g.provinces[r.id].morale=limit(g.provinces[r.id].morale+4,0,100);
    n.reputation=limit(reputation(n)+5,0,100);
   }else if(amb.kind==='trade_streak'){
    n.gold+=55;n.research+=12;if(n.tech[3]<6)(n.techInspire??=[0,0,0,0])[3]=1;
   }else if(amb.kind==='frontier_fort'){
    n.goods+=40;addEdict(n,{id:'edict-amb-fort',label:'边备严整',remaining:4,combatPct:0.06});
   }else if(amb.kind==='pop_milestone'){
    n.gold+=50;n.grain+=40;if(n.tech[0]<6)(n.techInspire??=[0,0,0,0])[0]=1;
   }else if(amb.kind==='peace_pact'){
    n.gold+=45;n.reputation=limit(reputation(n)+6,0,100);
    addEdict(n,{id:'edict-amb-peace',label:'休兵息民',remaining:4,popGrowthPct:0.004});
   }
   g.completedAmbitions=(g.completedAmbitions??0)+1;
   g.report.push(`阶段方略达成：「${amb.title}」（${amb.rewardLabel}）。`);
   addChronicle(g,'policy',`方略达成：${amb.title}`,`如期达成朝廷阶段方略「${amb.title}」，获${amb.rewardLabel}。`,amb.regions);
   recordSeasonEvent(g,{kind:'governance',subkind:'ambition',actorNation:g.player,isPlayerInvolved:true,major:true,title:`方略达成：${amb.title}`,summary:amb.rewardLabel,region:amb.regions[0],delta:'方略达成'});
   delete g.ambition;
   g.ambitionCooldown=g.turn+2;
  }else if(g.turn>=amb.deadline){
   g.report.push(`阶段方略未竟：「${amb.title}」已过期限。`);
   addChronicle(g,'policy',`方略未竟：${amb.title}`,`阶段方略「${amb.title}」至第 ${g.turn} 季未竟而止。`,amb.regions);
   delete g.ambition;
   g.ambitionCooldown=g.turn+2;
  }
  return;
 }
 if(!g.ambition&&!g.ambitionOffers?.length&&g.turn>=Math.max(1,g.ambitionCooldown??1)){
  const offers=generateAmbitionOffers(g);
  if(offers.length){
   g.ambitionOffers=offers;
   const ms=new Set(g.ambitionMilestones??[]);
   if((g.wars??[]).some(w=>w.a===g.player||w.b===g.player))ms.add('first_war');
   if(own.length>=10)ms.add('ten_cities');
   if(own.some(r=>g.provinces[r.id].food<18)||(g.turn-1)%4>=2)ms.add('winter_crisis');
   if(own.length>=Math.max(10,Math.ceil(g.world.regions.length*0.35)))ms.add('hegemon_coalition');
   g.ambitionMilestones=[...ms];
   g.report.push('朝廷拟定新阶段方略（二选一），可于「任务」择定。');
  }
 }
}
export function extractKeyTurningPoints(g:Game,maxCount=5):ChronicleEntry[]{
 const log=g.chronicleLog??[];
 if(!log.length)return [];
 const weight=(e:ChronicleEntry)=>{
  if(/晋升|名城|方略达成|变法|开国/.test(e.title))return 5;
  if(e.kind==='battle'||/攻克|失守|和谈|合纵|称臣/.test(e.title))return 4;
  if(e.kind==='mandate'||e.kind==='frontier'||/春考|直谏/.test(e.title))return 3;
  return 1;
 };
 const picked=log.slice().sort((a,b)=>weight(b)-weight(a)||a.turn-b.turn).slice(0,maxCount);
 return picked.sort((a,b)=>a.turn-b.turn);
}
export function objectives(g:Game):Objective[]{
 if(g.challengeId)return challengeObjectives(g);
 if(g.story)return storyObjectives(g);
 const ambItem:Objective[]=(g.ambition&&g.ambition.status==='active')
  ?[{text:`阶段方略 · ${g.ambition.title}（余 ${Math.max(0,g.ambition.deadline-g.turn)} 季 · 奖 ${g.ambition.rewardLabel}）`,current:g.ambition.current,target:g.ambition.target,regions:g.ambition.regions}]
  :[];
 if(g.mode==='score')return [...ambItem,{text:'限时国力评比',current:g.turn-1,target:200,regions:[]}];
 if(g.mode==='sandbox')return ambItem;
 const targetStreak=g.mode==='governance'?4:(g.playstyle==='quick'&&g.mode==='unity'?2:8);
 const curStreak=g.playstyle==='quick'&&g.mode==='unity'?(g.conquestStreaks?.[g.player]??g.streak):g.streak;
 const streakLabel=g.mode==='trade'?'连通达标且本国实际交割的连续季度':'连续达标季度';
 return [...ambItem,...victoryMeter(g),{text:streakLabel,current:curStreak,target:targetStreak,regions:[]}];
}
export function classifyOutcome(g:Game):EndingOutcome|null{
 const text=g.victory||g.story?.ending||'';
 if(!text&&!g.story?.ended)return null;
 if(g.outcome==='victory'||g.outcome==='defeat'||g.outcome==='rank')return g.outcome;
 if(/^失国|^失都|^期限已至|率先连续两季实控六成/.test(text))return 'defeat';
 const rankMatch=text.match(/两百季国力评比：本国第\s*(\d+)\s*名/);
 if(rankMatch)return Number(rankMatch[1])===1?'victory':'rank';
 return 'victory';
}
export function isPlayerVictory(g:Game):boolean{
 return classifyOutcome(g)==='victory';
}
function evaluate(g:Game,alliedGrain:number){
 if(!g.story&&!g.challengeId&&!g.victory&&seat(g,g.player)<0)retireState(g,g.player);
 if(g.challengeId&&!g.victory)advanceChallenge(g);
 if(g.story&&!g.story.ended)advanceStory(g,alliedGrain);
 if(g.victory||g.story||g.challengeId)return;
 if(g.mode==='score'&&g.turn>=200){
  const scores=g.nations.map((n,id)=>g.world.regions.reduce((s,r)=>s+(r.owner===id?g.provinces[r.id].population:0),0)+n.gold+n.grain+n.goods+n.tech.reduce((s,t)=>s+150*t,0));
  const rank=1+scores.filter(v=>v>scores[g.player]).length;g.victory='两百季国力评比：本国第 '+rank+' 名。';g.endingRank=rank;g.outcome=rank===1?'victory':'rank';g.report.push(g.victory);
 }else if(g.playstyle==='quick'&&g.mode==='unity'){
  const threshold=Math.ceil(g.world.regions.length*.6);
  const counts=new Int32Array(g.nations.length);
  for(const r of g.world.regions)if(r.owner>=0&&r.owner<counts.length)counts[r.owner]++;
  const streaks=g.conquestStreaks??g.nations.map(()=>0);
  for(let id=0;id<g.nations.length;id++){
   streaks[id]=counts[id]>=threshold?streaks[id]+1:0;
  }
  g.conquestStreaks=streaks;
  g.streak=streaks[g.player]??0;
  const winner=streaks.findIndex((s,id)=>s>=2&&seat(g,id)>=0);
  if(winner>=0){
   g.victory=winner===g.player
    ?'疆域胜利：连续两季实控六成可占领地区'
    :`${g.world.countries[winner].name}率先连续两季实控六成地区，霸业已成（可继续沙盒推演）`;
   g.outcome=winner===g.player?'victory':'defeat';
   g.report.push(g.victory+'。');
  }
 }else if(g.mode==='unity'||g.mode==='trade'||g.mode==='governance'){
  const needed=g.mode==='governance'?4:8;
  const delivered=g.mode!=='trade'||g.lastPlayerDeliveryTurn===g.turn;
  g.streak=delivered&&victoryMeter(g).every(x=>x.current>=x.target)?g.streak+1:0;
  if(g.streak>=needed){
   g.victory=g.mode==='unity'?'统一胜利':g.mode==='trade'?'商贸胜利':'治理胜利：文治武功，四海晏然';
   g.outcome='victory';
   g.report.push(g.victory+'，可以继续经营。');
  }
 }
}
export function recoverLegacyState(g:Game){
 if(g.mode==='trade'&&g.lastPlayerDeliveryTurn===undefined){
  // Older trade wins counted open roads alone; only new settlements can prove an unfinished streak.
  if(!g.victory)g.streak=0;
  g.lastPlayerDeliveryTurn=0;
 }
 if(g.story?.id==='changping'&&!g.story.ended&&!g.story.chronicle?.frontlineTracked){
  // Old saves identify the starting field army and its detached columns, but not
  // the origins of later recruits. Recover at most the original 135 soldiers.
  const c=chronicle(g.story,g.turn);
  let available=135;
  for(const army of g.nations[g.player].armies){
   if(army.id!==0&&army.parentArmy!==0)continue;
   army.frontlineTroops=Math.min(army.troops,available);
   available-=army.frontlineTroops;
  }
  c.frontlineTracked=true;
 }
 ensureLeaders(g);
 g.playstyle??=(g.story?'story':g.challengeId?'challenge':'deep');
 g.aiDifficulty??='normal';
 if(g.cityScale!==7){
  for(const p of g.provinces){
   if(p.buildings.farm===undefined)p.buildings.farm=0;
   if(p.buildings.barracks===undefined)p.buildings.barracks=0;
   if(p.buildings.embassy===undefined)p.buildings.embassy=0;
   if(p.cityTier===1)p.cityTier=4;
   if(!p.deeds)p.deeds=defaultDeeds();
  }
  g.cityScale=7;
 }
 evacuateStrandedArmies(g);
 if(!g.story&&!g.challengeId&&!g.victory&&seat(g,g.player)<0)retireState(g,g.player);
 if(!g.outcome){
  const inferred=classifyOutcome(g);
  if(inferred)g.outcome=inferred;
 }
}
 export function endTurn(g:Game){
 g.report=[];g.seasonEvents=[];g.offers=g.offers.filter(o=>o.expires>=g.turn);recoverLegacyState(g);
 let lands=groupLand(g);weather(g);
 for(let id=0;id<g.nations.length;id++){
  if(id!==g.player){planDiplomacy(g,id);planFront(g,id);ai(g,id,lands[id]);}
  else if(g.nations[id]?.autoGovern?.enabled){runAutoGovern(g,id,lands[id]);}
 }
 let alliedGrain=0;
 const commerceBonusPaid=new Set<number>();
 for(const t of g.trades)alliedGrain+=settleTrade(g,t,commerceBonusPaid);
 g.trades=g.trades.filter(t=>t.remaining>0);
 const orderIds=g.turn%2===1?g.nations.map((_,i)=>i):g.nations.map((_,i)=>g.nations.length-1-i);
 for(const id of orderIds)armies(g,id);
 lands=groupLand(g);
 const turnTaxes:number[]=new Array(g.nations.length).fill(0);
 for(let i=0;i<g.nations.length;i++){const n=g.nations[i];n.armies=n.armies.filter(a=>a.troops>0);
  for(const t of n.talents)if(t.role==='general'&&!n.armies.some(a=>a.id===t.target)){t.role='idle';t.target=-1;}
  turnTaxes[i]=economy(g,i,lands[i]);}
 settleDiplomacyFinancesAndOps(g,turnTaxes);
 honorTreaties(g);
 advanceAmbition(g);
 evaluate(g,alliedGrain);
 for(const p of g.provinces)if(p.disaster&&--p.disaster.remaining<=0)p.disaster=null;
 const activelySieging=new Set<number>();
 for(const n of g.nations)for(const a of n.armies)if(a.troops>0&&a.sieging!==undefined)activelySieging.add(a.sieging);
 for(let rid=0;rid<g.provinces.length;rid++){
  const p=g.provinces[rid];
  if((p.siegeDamage??0)>0&&!activelySieging.has(rid)){
   p.siegeDamage!--;
   if(p.siegeDamage!<=0)delete p.siegeDamage;
  }
 }
 if(g.turn===1||g.turn%4===0||!g.historySnapshots?.length){
  const list=(g.historySnapshots??=[]);
  if(list.length>=60)list.shift();
  const headline=g.chronicleLog?.slice(-1)[0]?.title??g.report[0]??'天下推演';
  const landCounts=new Int32Array(g.nations.length);
  for(const reg of g.world.regions)if(reg.owner>=0&&reg.owner<landCounts.length)landCounts[reg.owner]++;
  let topLand=0,topTroops=0;
  for(let nid=0;nid<g.nations.length;nid++){
   if(landCounts[nid]>topLand)topLand=landCounts[nid];
   const tr=g.nations[nid].armies.reduce((s,a)=>s+a.troops,0);
   if(tr>topTroops)topTroops=tr;
  }
  const pn=g.nations[g.player];
  const pLand=lands[g.player]??[];
  const pop=pLand.reduce((s,rid)=>s+g.provinces[rid].population,0);
  const troops=pn.armies.reduce((s,a)=>s+a.troops,0);
  list.push({
   year:1+Math.floor((g.turn-1)/4),turn:g.turn,owners:g.world.regions.map(r=>r.owner),headline,
   stats:{land:pLand.length,pop,gold:pn.gold,grain:pn.grain,troops,topLand,topTroops},
  });
 }
 for(const t of g.treaties)if(--t.remaining===0&&(t.a===g.player||t.b===g.player)){
  g.report.push(t.dissolving?`与${g.world.countries[t.a===g.player?t.b:t.a].name}协商解除的同盟已正式终止。`:treatyNames[t.kind]+'期满，可派使续约。');
 }
 for(const n of g.nations)if(n.edicts?.length){
  n.edicts=n.edicts.map(e=>({...e,remaining:e.remaining-1})).filter(e=>e.remaining>0);
  if(!n.edicts.length)delete n.edicts;
 }
 g.treaties=g.treaties.filter(t=>t.remaining>0);evacuateStrandedArmies(g);g.turn++;
 // The report describes the completed season; the map describes routes open for the player's next decision.
 for(const trade of g.trades)refreshTradeRoute(g,trade);
}
function groupLand(g:Game){const ids=g.nations.map(()=>[] as number[]);for(const r of g.world.regions)ids[r.owner].push(r.id);return ids;}
