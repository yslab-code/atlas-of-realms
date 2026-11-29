import {riverDrainage,type World} from './world.js';
import {atWar, honorTreaties, initializeDiplomacy, negotiate, personality, type War} from './diplomacy.js';
import {planFront, desiredArmySize, planDiplomacy} from './strategy.js';
import {difficultyNames, ensureLeaders, effectiveDifficulty, type ConductStyle, type Difficulty, type LeaderGoal, type LeaderProfile} from './leaders.js';
export {atWar, diplomaticStatus, personality, reputation, traitDescription} from './diplomacy.js';
export {difficultyNames, effectiveDifficulty, ensureLeaders, leaderIntentSummary, publicObservation, type ConductStyle, type Difficulty, type LeaderGoal, type LeaderProfile} from './leaders.js';
import {decideStory, advanceStory, makeStory, recordStoryTrade, storyObjectives, type Story, type StoryId} from './stories.js';
import {advanceChallenge, challengeObjectives} from './challenges.js';

export type Resource = 'gold'|'grain'|'goods'|'research';
export type Building = 'warehouse'|'school'|'market'|'levee'|'fort'|'post';
export type Focus = 'civil'|'science'|'military';
export type Role = 'idle'|'governor'|'scholar'|'general';
export type Pact = 'truce'|'passage'|'trade'|'alliance'|'peace';
export type Victory = 'unity'|'trade'|'score'|'sandbox';
export type Playstyle = 'quick'|'deep'|'story'|'challenge';
export type ChallengeId = 'challenge_pass'|'challenge_hold'|'challenge_trade'|'challenge_prefecture';
export interface Talent {id:number;name:string;focus:Focus;skill:number;role:Role;target:number;retire:number}
export interface Army {
  id:number;region:number;troops:number;target:number|null;defending:boolean;against?:number;lockedUntil?:number;
  originRegion?:number;parentArmy?:number;dispatchedTurn?:number;movedSteps?:number;
}
export interface Nation {
  gold:number;grain:number;goods:number;research:number;tax:number;areaTaxes?:Record<number,number>;
  budgets:{army:number;education:number;water:number};tech:number[];studying:number|null;
  talents:Talent[];armies:Army[];schooling:{focus:Focus;progress:number}|null;
  nextTalent:number;nextArmy:number;relations:number[];shortage:number;reputation?:number;
  giftCooldowns?:Record<number,number>;
  leader?:LeaderProfile;
  rejectedOffers?:Record<string,number>;
}
export interface Province {
  population:number;food:number;morale:number;tax:number;buildings:Record<Building,number>;
  disaster:{kind:'洪水'|'旱灾'|'风暴';remaining:number}|null;
  extraRations?:number;
  cityTier?:number;
  retainedTax?:boolean;
  cityUpgrade?:{remaining:number};
  lastDefense?:{turn:number;attacker:number;won:boolean;fortBonus:number;losses:number};
  buildingLog?:{turn:number;warehouseSaved?:number;postSent?:number;postTargets?:string[];leveeBlocked?:boolean;marketGold?:number;marketGoods?:number};
}
export interface Mandate {
  id:string;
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
  savedTax?:number;
  actualRemittedGold?:number;
  summary?:string;
}
export interface ChronicleEntry {
  turn:number;year:number;season:string;
  kind:'mandate'|'policy'|'battle'|'building'|'frontier'|'winter';
  title:string;text:string;regions:number[];
}
export interface SeasonEvent {
  kind:'battle'|'capture'|'move'|'diplomacy'|'governance';
  major:boolean;title:string;summary:string;region?:number;factors?:string[];
}
export interface Treaty {a:number;b:number;kind:Pact;remaining:number}
export interface Trade {buyer:number;seller:number;resource:'grain'|'goods';amount:number;remaining:number;route:number[];via:number[];blocked:number|null}
export interface Game {
  schemaVersion:1;world:World;player:number;turn:number;rng:number;nations:Nation[];provinces:Province[];
  treaties:Treaty[];wars?:War[];trades:Trade[];report:string[];victory:string;mode:Victory;streak:number;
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
}
export interface Options {
  player:number;story?:StoryId;adapted?:boolean;victory?:Victory;disaster?:number;
  playstyle?:Playstyle;aiDifficulty?:Difficulty;difficultyOverrides?:Record<number,Difficulty>;challenge?:ChallengeId;
}
export interface Result {ok:boolean;message:string}
export type Action =
  | {type:'storyChoice';event:string;choice:string}
  | {type:'tax';value:number} | {type:'budget';army:number;education:number;water:number}
  | {type:'build';region:number;building:Building} | {type:'relief';regions:number[]} | {type:'transfer';from:number;to:number;amount:number}
  | {type:'policy';regions:number[];tax:number} | {type:'recruit';region:number;amount:number}
  | {type:'areaTax';macro:number;tax:number}
  | {type:'move';army:number;target:number} | {type:'defend';army:number} | {type:'merge';army:number}
  | {type:'dispatch';army:number;target:number;amount:number;confirmHostile?:boolean}
  | {type:'cancelOrder';army:number}
  | {type:'modifyOrder';army:number;target:number;amount:number;confirmHostile?:boolean}
  | {type:'taxRemission';region:number;seasons?:number}
  | {type:'frontierRetention';region:number;grant:boolean}
  | {type:'upgradeCity';region:number}
  | {type:'setDifficulty';difficulty:Difficulty;nation?:number|'clearAll'}
  | {type:'declare';partner:number} | {type:'breakPact';partner:number}
  | {type:'gift';partner:number;resource:'gold'|'goods';amount:number}
  | {type:'treaty';partner:number;kind:Pact;indemnity?:number;cede?:number} | {type:'trade';partner:number;resource:'grain'|'goods';amount:number;seasons:number;buy:boolean;via?:number[]}
  | {type:'research';line:number} | {type:'train';focus:Focus} | {type:'cancelTraining'} | {type:'appoint';talent:number;role:Role;target:number}
  | {type:'modifier';enabled:boolean} | {type:'edit';resource:Resource;value:number}
  | {type:'answer';offer:number;accept:boolean};
export const treatyNames = {truce:'停战',passage:'通行',trade:'通商',alliance:'结盟',peace:'和谈'};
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
const buildings:Building[]=['warehouse','school','market','levee','fort','post'];
export const buildingCost=(b:Building)=>b==='fort'?{gold:35,goods:45}:b==='post'?{gold:30,goods:35}:{gold:45,goods:18};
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
 n.talents.push({id,name:n.talents.some(t=>t.name===name)?name+'·'+(id+1):name,focus,role:'idle',target:-1,skill:2+((value>>>24)%3),retire:turn+56+((value>>>21)%8)});
}
export function createGame(source:World,options:Options):Game {
 const world:World=JSON.parse(JSON.stringify(source));
 if(!world.countries[options.player])throw Error('开局国家不存在');
 const provinces=world.regions.map(r=>({population:800+(r.id%11)*53,food:60+r.id%23,morale:68,tax:-1,
  buildings:{warehouse:0,school:0,market:0,levee:0,fort:0,post:0},disaster:null}));
 const nations=world.countries.map(c=>{
  const n:Nation={gold:500,grain:350,goods:160,research:24,tax:1,budgets:{army:1,education:1,water:1},tech:[0,0,0,0],studying:null,
   talents:[],armies:[{id:0,region:c.capital,troops:90,target:null,defending:true}],schooling:null,nextTalent:0,nextArmy:1,
   relations:world.countries.map(()=>40),shortage:0};
  for(const focus of focuses)addTalent(n,focus,1,world.seed,c.id);return n;
 });
 const playstyle:Playstyle=options.playstyle??(options.story?'story':options.challenge?'challenge':'deep');
 const g:Game={schemaVersion:1,world,player:options.player,turn:1,rng:(world.seed^0x762391)>>>0,nations,provinces,treaties:[],trades:[],
 report:['春季国报已送达。点击省区了解供粮与民情。'],victory:'',mode:options.victory??'sandbox',streak:0,modifier:false,modified:false,story:null,
 disasterRate:limit(options.disaster??(world.options.disasters/2),0,1),forecast:[],offers:[],
 playstyle,aiDifficulty:options.aiDifficulty??'normal',...(options.challenge?{challengeId:options.challenge}:{})};
 if(options.story)g.story=makeStory(g,options.story,options.adapted??false);
 initializeDiplomacy(g);
 ensureLeaders(g);
 if(options.difficultyOverrides){
  for(const [k,diff] of Object.entries(options.difficultyOverrides)){
   const nid=Number(k);
   if(g.nations[nid]?.leader)g.nations[nid].leader!.difficulty=diff;
  }
 }
 return g;
}
export function isGame(x:unknown):x is Game {
 if(!x||typeof x!=='object')return false;
 const g=x as Game;
 if(!(g.schemaVersion===1&&int(g.turn,1,Number.MAX_SAFE_INTEGER)&&g.world&&Array.isArray(g.world.regions)&&Array.isArray(g.world.countries)
 &&Array.isArray(g.nations)&&g.nations.length===g.world.countries.length&&int(g.player,0,g.nations.length-1)&&Array.isArray(g.provinces)&&g.provinces.length===g.world.regions.length
 &&Array.isArray(g.trades)&&Array.isArray(g.treaties)&&Array.isArray(g.report)&&Array.isArray(g.forecast)&&Array.isArray(g.offers)))return false;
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
 return g.nations.every(n=>n&&(n.reputation===undefined||int(n.reputation,0,100))&&resources.every(r=>Number.isFinite(n[r]))&&Array.isArray(n.armies)&&Array.isArray(n.tech)&&Array.isArray(n.talents)&&Array.isArray(n.relations)&&!!n.budgets
 &&(n.leader===undefined||(typeof n.leader==='object'&&n.leader!==null&&typeof n.leader.name==='string'))
 &&(n.giftCooldowns===undefined||(n.giftCooldowns!==null&&typeof n.giftCooldowns==='object'&&!Array.isArray(n.giftCooldowns)&&Object.entries(n.giftCooldowns).every(([k,v])=>/^\d+$/.test(k)&&int(v,0,Number.MAX_SAFE_INTEGER))))
 &&(n.areaTaxes===undefined||n.areaTaxes!==null&&typeof n.areaTaxes==='object'&&!Array.isArray(n.areaTaxes)&&Object.entries(n.areaTaxes).every(([k,v])=>/^\d+$/.test(k)&&int(v,0,3))))
 &&g.provinces.every(p=>p&&Number.isFinite(p.population)&&Number.isFinite(p.food)&&!!p.buildings)
 &&g.world.regions.every((r,i)=>r&&r.id===i&&int(r.owner,0,g.nations.length-1)&&Array.isArray(r.neighbors)&&r.neighbors.every(v=>int(v,0,g.provinces.length-1)));
}
export function hasPact(g:Game,a:number,b:number,kinds:Pact[]){
 return a===b||g.treaties.some(t=>((t.a===a&&t.b===b)||(t.a===b&&t.b===a))&&kinds.includes(t.kind));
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
const costOfStudy=(n:Nation,line:number)=>20+15*n.tech[line];
export function aptitude(t:Talent,role:Role){
 const specialty=role==='governor'?'civil':role==='scholar'?'science':'military';
 return t.focus===specialty?t.skill+1:t.skill;
}
export function rolePower(n:Nation,role:Role,target?:number) {
 return n.talents.filter(t=>t.role===role&&(target===undefined||t.target===target)).reduce((sum,t)=>sum+aptitude(t,role),0);
}
export function addChronicle(g:Game,kind:ChronicleEntry['kind'],title:string,text:string,regions:number[]=[]){
 (g.chronicleLog??=[]).push({turn:g.turn,year:1+Math.floor((g.turn-1)/4),season:seasons[(g.turn-1)%4],kind,title,text,regions});
 if(g.chronicleLog.length>120)g.chronicleLog.splice(0,g.chronicleLog.length-120);
}
export function recordSeasonEvent(g:Game,ev:SeasonEvent){
 (g.seasonEvents??=[]).push(ev);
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
 const otherMoving=n.armies.filter(a=>a.id!==army.id&&a.target===target).length;
 const syncNote=otherMoving?'同季另有己军赴此，按抵达次序逐军交战或合军（不叠加合击倍率）':'';
 if(owner===actor){
  return {ok:stores.stock>=need,eta,rationPerSeason:need,totalRation,localSupply:stores.local,verdict:'己方调防',primaryReason:stores.local?'粮道中断，须耗驻地存粮':'己方城池调防补强',generalNote,syncNote,route};
 }
 const defense=g.nations[owner],guard=defense.armies.filter(b=>b.region===target&&b.troops>0);
 const reserve=armyStores(g,owner,target);
 const attackerPower=fieldStrength(g,actor,{...virtualArmy,defending:false},false,stores.stock,stores.local,generalPower);
 const terrainMod=n.tech[2]>=5?1:r.terrain==='山地'?1.22:r.terrain==='丘陵'?1.1:1;
 const fort=g.provinces[target].buildings.fort??0;
 const guardsPower=guard.reduce((sum,b)=>sum+fieldStrength(g,owner,b,true,reserve.stock,reserve.local),0);
 const oppBase=(22+fort*12+guardsPower)*terrainMod;
 const ratio=attackerPower/Math.max(1,oppBase);
 const verdict=ratio>=1.18?'占优':ratio<=0.85?'劣势':'相持';
 const reasons:string[]=[];
 if(stores.local&&stores.stock<need*2)reasons.push('己军断粮缺补');
 if(fort>0)reasons.push(`${fort}级关城防守`);
 if(terrainMod>1)reasons.push(`${r.terrain}地利`);
 if(guard.length)reasons.push(`敌守军${guard.reduce((s,b)=>s+b.troops,0)}人`);
 if(!reasons.length)reasons.push(verdict==='占优'?'兵力与补给占优':'双方势均');
 return {ok:stores.stock>=need,eta,rationPerSeason:need,totalRation,localSupply:stores.local,verdict,primaryReason:reasons.slice(0,2).join('、')+'；敌军本季后续调动尚未可知',generalNote,syncNote,route};
}
export function previewBuildingImpact(g:Game,actor:number,region:number,building:Building):{summary:string;worth:string}{
 const n=g.nations[actor],p=g.provinces[region],r=g.world.regions[region];
 if(!n||!p||!r)return {summary:'',worth:''};
 const cur=p.buildings[building]??0;
 if(cur>=3)return {summary:'已达三级上限',worth:'无新增边际收益'};
 if(building==='warehouse'){
  const baseCap=135+(n.tech[0]>=4?90:70)*cur+8*n.tech[0]+25*(p.buildings.post??0)+(personality(g,actor)==='守成'?15:0);
  const nextCap=baseCap+(n.tech[0]>=4?90:70);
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
  const goldGain=1+n.tech[3]+(personality(g,actor)==='商贸'?1:0);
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
 const safe=Math.ceil(p.population/48)*2+12;
 const spare=Math.max(0,Math.min((cur+1)*8,Math.floor(p.food-safe)));
 const needy=r.neighbors.filter(v=>g.world.regions[v].owner===actor&&openEdge(g,region,v)&&g.provinces[v].food<Math.ceil(g.provinces[v].population/48)+6).map(v=>g.world.regions[v].name);
 return {summary:`+1 金、+25 仓容，邻拨上限 ${(cur+1)*8} 粮`,worth:needy.length&&spare>0?`可向${needy.join('、')}邻拨余粮（当前可拨 ${spare}）`:'本季暂无同时满足余粮与缺粮邻省的调拨（运力上限非实交量）'};
}
function refundGovernorMandate(g:Game,actor:number,talentId:number,newRole:Role,newTarget:number){
 if(!g.mandates?.length)return;
 const n=g.nations[actor];
 const t=n.talents.find(v=>v.id===talentId);
 if(!t)return;
 for(const m of g.mandates){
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
function ration(n:Nation,a:Army,power=rolePower(n,'general',a.id)){return Math.max(1,Math.ceil(a.troops/(12+n.tech[2]+power)));}
const standingRation=(a:Army,n:Nation)=>Math.ceil(a.troops/(n.tech[2]>=6?56:42));
export function budgetCost(g:Game,actor:number,b=g.nations[actor].budgets,landCount=g.world.regions.filter(r=>r.owner===actor).length){
 return landCount*(b.army+b.water+b.education);
}
const baseResearch=(n:Nation,funded:boolean,schools:number)=>1+(funded?n.budgets.education:0)+Math.min(6,schools);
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
  const b=g.provinces[a.region].buildings,cur=b[a.building]??0;if(cur>=3)return no('建筑已达三级');
  const cost=buildingCost(a.building);
  if(n.gold<cost.gold||n.goods<cost.goods)return no('建设需 '+cost.gold+' 金、'+cost.goods+' 物资');
  const impact=previewBuildingImpact(g,actor,a.region,a.building);
  if(apply){n.gold-=cost.gold;n.goods-=cost.goods;b[a.building]=cur+1;}
  return ok('消耗 '+cost.gold+' 金、'+cost.goods+' 物资，建筑升至 '+(cur+1)+' 级；'+impact.summary);}
 case 'transfer':{
  if(!owned(a.from)||!owned(a.to)||a.from===a.to||!int(a.amount,1,80))return no('请选择不同的本国起讫省区，调粮数量 1 至 80');
  const route=supplyRoute(g,actor,a.from,a.to);if(!route.length)return no('起讫省区之间粮道受阻，无法调粮');
  const src=g.provinces[a.from];if(src.food-a.amount<15)return no('调出省须保留至少 15 存粮');
  const post=(src.buildings.post??0)+(g.provinces[a.to].buildings.post??0);
  const fee=n.tech[3]>=5?0:Math.max(0,Math.ceil((route.length-1)/3)-Math.min(1,post));
  if(n.gold<fee)return no('调粮运费需 '+fee+' 金');
  if(apply){
   n.gold-=fee;src.food-=a.amount;g.provinces[a.to].food+=a.amount;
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
  const p=g.provinces[a.region],goodsNeed=Math.ceil(a.amount/(personality(g,actor)==='扩张'?5:4));
  if(p.population-a.amount<200||n.gold<a.amount||n.goods<goodsNeed)return no('征募需要每人 1 金、'+(personality(g,actor)==='扩张'?'每五人':'每四人')+' 1 物资，并至少保留 200 平民');
  if(apply){p.population-=a.amount;n.gold-=a.amount;n.goods-=goodsNeed;
   const army=n.armies.find(v=>v.region===a.region&&v.target===null);if(army)army.troops+=a.amount;else n.armies.push({id:n.nextArmy++,region:a.region,troops:a.amount,target:null,defending:true});}
  return ok('征募 '+a.amount+' 人，等量人口转入军队（耗 '+a.amount+' 金、'+goodsNeed+' 物资）');}
 case 'merge':{
  const lead=n.armies.find(v=>v.id===a.army);
  if(!lead||lead.target!==null)return no('请选择驻留的主军团');
  if(lead.lockedUntil!==undefined&&lead.lockedUntil>=g.turn)return no('本季已受命出击，下季方可调整');
  const others=n.armies.filter(v=>v.id!==lead.id&&v.region===lead.region&&v.target===null&&(v.lockedUntil===undefined||v.lockedUntil<g.turn));
  if(!others.length)return no('本省没有其他可合并的驻留军团');
  const soldiers=others.reduce((s,v)=>s+v.troops,0);
  if(apply){
   const ids=new Set(others.map(v=>v.id));lead.troops+=soldiers;
   n.armies=n.armies.filter(v=>!ids.has(v.id));
   for(const t of n.talents)if(t.role==='general'&&ids.has(t.target)){t.role='idle';t.target=-1;}
  }
  return ok('并入 '+others.length+' 支军团，共 '+soldiers+' 人；主将留任，其余将领归入候任名册');}
 case 'move':case 'defend':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季已受命出击，下季方可调整');
  if(a.type==='defend'){
   if(army.target!==null&&!(army.movedSteps&&army.movedSteps>0)&&army.parentArmy!==undefined){
    return act(g,{type:'cancelOrder',army:army.id},actor,apply,consent);
   }
   if(apply){army.target=null;delete army.against;army.defending=true;delete army.originRegion;delete army.dispatchedTurn;delete army.movedSteps;}
   return ok(army.movedSteps?'军团在现驻地停军驻防，已行军路程与消耗不退回':'就地驻防');
  }
  if(!int(a.target,0,g.provinces.length-1)||army.region===a.target)return no('请选择其他地区');
  const owner=g.world.regions[a.target].owner,foreign=owner!==actor;
  if(foreign&&hasPact(g,actor,owner,['truce','peace','alliance','passage','trade']))return no('与目标国有现约，须在外交中明确毁约或宣战');
  const route=march(g,actor,army,a.target);if(!route.length)return no('通路中断，需相邻目标或通行条约');
  const stores=armyStores(g,actor,army.region),need=marchRation(n,army,stores.local),cost=(route.length-1)*need;
  if(stores.stock<need)return no(stores.local?'国都粮道中断，驻地口粮不足以出发':'首季军粮不足');
  const declare=foreign&&!atWar(g,actor,owner);
  if(apply){
   if(declare)negotiate(g,{type:'declare',partner:owner},actor,true);
   army.target=a.target;army.against=owner;army.defending=false;
   army.originRegion=army.region;army.dispatchedTurn=g.turn;army.movedSteps=0;
  }
  return ok('预计 '+(route.length-1)+' 季，军粮约 '+cost+'；'+(stores.local?'本季粮道中断，须取驻地存粮；':'')+
   (declare?'签发即向'+g.world.countries[owner].name+'宣战':foreign?'抵达时遭遇守军':'本国行军')); }
 case 'dispatch':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army)return no('军团不存在');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季已受命出击，下季方可调整');
  if(army.target!==null)return no('该军团已有待发或行军命令，请先撤销或修改');
  if(!int(a.amount,1,army.troops))return no('派兵人数须在 1 至 '+army.troops+' 之间');
  if(!int(a.target,0,g.provinces.length-1)||army.region===a.target)return no('请选择其他目标城池');
  const owner=g.world.regions[a.target].owner,foreign=owner!==actor;
  if(foreign&&hasPact(g,actor,owner,['truce','peace','alliance','passage','trade']))return no('与'+g.world.countries[owner].name+'有现存条约，须先在国书明确解约或宣战');
  const declare=foreign&&!atWar(g,actor,owner);
  if(declare&&!a.confirmHostile)return no('出兵'+g.world.regions[a.target].name+'将向'+g.world.countries[owner].name+'正式宣战，请确认是否宣战出征');
  const preview=previewCombat(g,actor,army.id,a.target,a.amount);
  if(!preview.route.length)return no('通路中断：需相邻目标或通行条约');
  if(!preview.ok)return no(preview.localSupply?'国都粮道中断，驻地口粮不足以出发':'首季军粮不足（需 '+preview.rationPerSeason+' 粮）');
  const partial=a.amount<army.troops;
  if(apply){
   if(declare)negotiate(g,{type:'declare',partner:owner},actor,true);
   if(!partial){
    army.target=a.target;army.against=owner;army.defending=false;
    army.originRegion=army.region;army.dispatchedTurn=g.turn;army.movedSteps=0;
   }else{
    army.troops-=a.amount;
    n.armies.push({
     id:n.nextArmy++,region:army.region,troops:a.amount,target:a.target,against:owner,defending:false,
     originRegion:army.region,parentArmy:army.id,dispatchedTurn:g.turn,movedSteps:0
    });
   }
  }
  const kindLabel=declare?'宣战出征':foreign?'进攻敌城':'调兵赴援';
  return ok(`${kindLabel} ${a.amount} 人往${g.world.regions[a.target].name}，预计 ${preview.eta} 季（首季耗粮 ${preview.rationPerSeason}，共约 ${preview.totalRation}）；${preview.generalNote}`);}
 case 'cancelOrder':{
  const army=n.armies.find(v=>v.id===a.army);
  if(!army||army.target===null)return no('该军团没有待发军令');
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季已受命出击，不可撤销');
  if((army.movedSteps??0)>0)return no('军团已开始跨季行军，不可撤回源城，请改用「就地驻防」中止后续行程');
  const troops=army.troops,regionName=g.world.regions[army.region].name;
  if(apply){
   if(army.parentArmy!==undefined){
    const mother=n.armies.find(v=>v.id===army.parentArmy&&v.region===army.region&&v.target===null)||
     n.armies.find(v=>v.id!==army.id&&v.region===army.region&&v.target===null);
    if(mother){
     mother.troops+=army.troops;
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
  if(army.lockedUntil!==undefined&&army.lockedUntil>=g.turn)return no('本季已受命出击，不可修改');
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
  const previewBefore=inlandRevenue(g,actor,p.population,p.morale,currentTax,p.buildings.market,n,rolePower(n,'governor',a.region),p.buildings.post??0);
  const previewZero=inlandRevenue(g,actor,p.population,p.morale,0,p.buildings.market,n,rolePower(n,'governor',a.region),p.buildings.post??0);
  const lossPerSeason=Math.max(0,previewBefore-previewZero);
  if(apply){
   const savedTax=p.tax;
   p.tax=0;
   (g.mandates??=[]).push({
    id:`remit-${a.region}-${g.turn}`,kind:'tax_remission',title:`${r.name}灾区缓征`,
    regionId:a.region,quota:seasonsCount,delivered:0,startTurn:g.turn,expiresTurn:g.turn+seasonsCount-1,
    status:'active',savedTax,actualRemittedGold:0,summary:`免征 ${seasonsCount} 季，到期恢复原税制`
   });
   addChronicle(g,'policy',`${r.name}缓征`,
    `诏准${r.name}缓征赋税 ${seasonsCount} 季，预计每季减收约 ${lossPerSeason} 金，期满自动恢复原税例。`,[a.region]);
  }
  return ok(`${r.name}试行缓征 ${seasonsCount} 季，预计本季减收 ${lossPerSeason} 金，期满自动恢复原税例`);}
 case 'frontierRetention':{
  if(!owned(a.region))return no('请选择本国边区');
  const p=g.provinces[a.region],r=g.world.regions[a.region];
  if(a.grant){
   if(p.retainedTax)return no(r.name+'已准边臣留税');
   if(apply){
    p.retainedTax=true;
    (g.mandates??=[]).push({
     id:`frontier-${a.region}-${g.turn}`,kind:'frontier_retention',title:`${r.name}边臣留税`,
     regionId:a.region,quota:12,delivered:0,startTurn:g.turn,expiresTurn:g.turn+11,
     status:'active',summary:'留本地半数税入供边防军需，不含中央军私属权'
    });
    addChronicle(g,'frontier',`${r.name}边臣留税`,`准许${r.name}截留半数地方税入自养边防守备。`,[a.region]);
   }
   return ok(`准${r.name}边臣留半税养守军（国库实收减半，边城守备获本地粮金补贴）`);
  }else{
   if(!p.retainedTax)return no(r.name+'当前未行留税');
   if(apply){
    p.retainedTax=false;
    for(const m of g.mandates??[])if(m.status==='active'&&m.kind==='frontier_retention'&&m.regionId===a.region){m.status='revoked';m.summary='中央已收回留税授权，恢复全额统筹';}
    addChronicle(g,'frontier',`${r.name}收回税权`,`收回${r.name}边臣留税权，恢复中央全额征调。`,[a.region]);
   }
   return ok(`已收回${r.name}留税授权，恢复中央全额征税与调度`);
  }}
 case 'upgradeCity':{
  if(!owned(a.region))return no('请选择本国省区');
  const p=g.provinces[a.region],r=g.world.regions[a.region];
  if((p.cityTier??0)>=1)return no(r.name+'已建为府城');
  if(p.cityUpgrade)return no(r.name+'正在营造府署，余 '+p.cityUpgrade.remaining+' 季完工');
  const builtKinds=Object.values(p.buildings).filter(v=>v>0).length;
  const builtLevels=Object.values(p.buildings).reduce((s,v)=>s+v,0);
  if(builtKinds<2||builtLevels<3)return no('升府须已建至少两类工程且总级数 ≥ 3');
  if(p.morale<62)return no('升府须本地民心 ≥ 62（当前 '+p.morale+'）');
  if(n.gold<80||n.goods<35)return no('升设府署需 80 金、35 物资');
  if(apply){
   n.gold-=80;n.goods-=35;p.cityUpgrade={remaining:2};
   addChronicle(g,'building',`${r.name}请升府城`,`${r.name}兴建府署，工期 2 季。`,[a.region]);
  }
  return ok(`核准${r.name}升为府城（耗 80 金、35 物资，工期 2 季）`);}
 case 'setDifficulty':{
  if(actor!==g.player||!['easy','normal','hard','expert'].includes(a.difficulty))return no('无效难度');
  if(a.nation==='clearAll'){
   if(apply)for(const nat of g.nations)if(nat.leader)delete nat.leader.difficulty;
   return ok('已清除全部国别难度覆盖，各国沿用全局设定');
  }
  if(a.nation!==undefined){
   if(!int(a.nation,0,g.nations.length-1)||a.nation===g.player)return no('无效目标国家');
   if(apply){ensureLeaders(g);g.nations[a.nation].leader!.difficulty=a.difficulty;}
   return ok(g.world.countries[a.nation].name+'难度设为 '+difficultyNames[a.difficulty]+'（下一规划轮生效）');
  }
  if(apply)g.aiDifficulty=a.difficulty;
  return ok('全体对手强度设为 '+difficultyNames[a.difficulty]+'（下一规划轮生效）');}
 case 'declare':case 'breakPact':case 'treaty':case 'gift':{
  const result=negotiate(g,a,actor,apply,consent);
  if(apply&&result.ok&&a.type!=='gift')for(const trade of g.trades)refreshTradeRoute(g,trade);
  return result;}
 case 'trade':{
  const cap=tradeCapacity(g,actor);
  if(!int(a.partner,0,g.nations.length-1)||a.partner===actor||!['grain','goods'].includes(a.resource)||!int(a.seasons,1,12)||!int(a.amount,1,cap)||typeof a.buy!=='boolean')return no('贸易数量、货物或期限不符，本国每季运量上限 '+cap);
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
  if(apply)g.trades.push({buyer,seller,resource:a.resource,amount:a.amount,remaining:a.seasons,route,via:[...(a.via??[])],blocked:null});
  return ok('每季交割 '+a.amount+' 单位，现价每单位 '+price+' 金，运费 '+freight+' 金，经过 '+route.length+' 区；依交割时市价结算');}
 case 'research':if(!int(a.line,0,3)||n.tech[a.line]>=6)return no('该路线已完成或无效');if(n.studying!==null)return no('已有在研项目');
  if(apply)n.studying=a.line;return ok(researchItems[a.line][n.tech[a.line]]+'需 '+costOfStudy(n,a.line)+' 研究点，下季结算');
 case 'train':if(!focuses.includes(a.focus)||n.schooling)return no('培养方向无效或已有在读人才');if(n.gold<25)return no('办学需 25 金');
  if(n.budgets.education===0&&!g.world.regions.some(r=>r.owner===actor&&g.provinces[r.id].buildings.school))return no('培养需教育预算或本国学校，每季至少 1 点进度');
  if(apply){n.gold-=25;n.schooling={focus:a.focus,progress:0};}return ok('开设学席，需 8 点培养进度');
 case 'cancelTraining':if(!n.schooling)return no('没有在读人才');
  if(apply)n.schooling=null;return ok('停办本期学席，已用经费与进度不退还');
 case 'appoint':{
  const t=n.talents.find(v=>v.id===a.talent);if(!t||!['idle','governor','scholar','general'].includes(a.role))return no('任命无效');
  if(a.role==='governor'&&!owned(a.target)||a.role==='general'&&!n.armies.some(v=>v.id===a.target))return no('任职目标无效');
  const target=['idle','scholar'].includes(a.role)?-1:a.target;
  if(a.role!=='idle'&&n.talents.some(v=>v.id!==t.id&&v.role===a.role&&v.target===target))return no('该职已有人担任，请先卸任');
  const power=aptitude(t,a.role);
  let effect:string;
  if(a.role==='scholar')effect='任学者，'+scholarEffect(g,actor,t);
  else if(a.role==='general'){
   const unit=n.armies.find(v=>v.id===target)!,base=standingRation(unit,n);
   effect='任军团 '+(unit.id+1)+' 将领，驻防每季 '+base+' 粮，行军每季总需 '+(base+ration(n,unit))+' → '+(base+ration(n,unit,power))+' 粮（按当前兵力）';
  }else effect=a.role==='idle'?'卸任':'任地方官，辖区产粮增加 '+power*5+'%，地方税入增加 '+power+' 金（须征税），有粮时民心每季额外 +1，灾损人口减免 '+power*10+'%';
  if(apply){
   refundGovernorMandate(g,actor,t.id,a.role,target);
   t.role=a.role;t.target=target;
  }
  return ok(t.name+effect);}
 case 'modifier':if(actor!==g.player||typeof a.enabled!=='boolean')return no('修改器仅对玩家开放');if(apply){g.modifier=a.enabled;if(a.enabled)g.modified=true;}return ok(a.enabled?'资源修改器已开启':'资源修改器已关闭');
 case 'edit':if(actor!==g.player||!g.modifier||!resources.includes(a.resource)||!int(a.value,0,999999999))return no('请开启修改器并输入范围内的非负整数');
  {const old=n[a.resource];if(apply)n[a.resource]=a.value;return ok(old+' → '+a.value);}
 default:return no('未知命令');
 }}
export function previewOrder(g:Game,a:Action,actor=g.player){return act(g,a,actor,false);}
export function order(g:Game,a:Action,actor=g.player){
 if(actor!==g.player&&(a.type==='treaty'||a.type==='trade')&&a.partner===g.player){
  const key=a.type==='treaty'?'treaty:'+a.kind:'trade:'+a.resource+':'+a.buy;
  if((g.nations[actor]?.rejectedOffers?.[key]??0)>g.turn)return no('近期已婉拒同类提议，暂不重复遣使');
  const preview=act(g,a,actor,false);if(!preview.ok)return preview;
  if(g.offers.some(o=>o.from===actor))return no('等待使节答复');
  const term=a.type==='treaty'&&a.kind==='peace'?(a.indemnity?'，支付赔款 '+a.indemnity+' 金':'')+(a.cede!==undefined?'，割让'+g.world.regions[a.cede].name:''):'';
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
 const floodTarget=g.forecast.find(f=>f.kind==='洪水'&&g.world.regions[f.region].owner===id&&!(g.provinces[f.region].buildings.levee));
 if(floodTarget&&n.tech[1]>=2&&n.gold>=45&&n.goods>=18)return {region:floodTarget.region,building:'levee'};
 const border=land.find(v=>(g.provinces[v].buildings.fort??0)<2&&g.world.regions[v].neighbors.some(u=>g.world.regions[u].owner!==id&&(atWar(g,id,g.world.regions[u].owner)||n.relations[g.world.regions[u].owner]<35)));
 if(border!==undefined&&n.gold>=35&&n.goods>=45)return {region:border,building:'fort'};
 const depot=land.find(v=>(g.provinces[v].buildings.post??0)<2&&g.world.regions[v].neighbors.some(u=>g.world.regions[u].owner===id&&g.provinces[u].food<15));
 if(depot!==undefined&&n.gold>=30&&n.goods>=35)return {region:depot,building:'post'};
 const rId=land[(g.turn+id)%land.length],p=g.provinces[rId];
 const schools=land.reduce((s,v)=>s+g.provinces[v].buildings.school,0);
 const candidates:Building[]=[];
 if(p.food<20&&p.buildings.warehouse<3)candidates.push('warehouse');
 if(schools<4&&p.buildings.school<3)candidates.push('school');
 if(p.buildings.market<3)candidates.push('market');
 if((p.buildings.post??0)<2&&n.goods>=35)candidates.push('post');
 if((p.buildings.fort??0)<2&&n.goods>=45)candidates.push('fort');
 if(n.tech[1]>=2&&g.world.regions[rId].river&&p.buildings.levee<3)candidates.push('levee');
 const building=candidates[(id+Math.floor(g.turn/8))%Math.max(1,candidates.length)]??'market';
 return {region:rId,building};
}
function ai(g:Game,id:number,land:number[]){
 const n=g.nations[id], capital=seat(g,id);
 if(capital<0)return;
 aiFiscalTune(g,id,land);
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
 const choice=(g.turn+id)%8;
 if(choice===0||choice===1){const line=(Math.floor(g.turn/8)+id)%4;issue({type:'research',line});}
 else if(choice===2||choice===6){
  if(!appointIdleTalent(g,id,land)){
   const buildPlan=aiChooseBuilding(g,id,land);
   if(buildPlan)issue({type:'build',region:buildPlan.region,building:buildPlan.building});
  }
 }
 else if(choice===3){
  const talentCap=Math.min(10,Math.max(4,Math.ceil(land.length/2)+2));
  if(n.talents.length<talentCap){
   const want=n.talents.some(t=>t.role==='scholar')?(n.armies.some(a=>!n.talents.some(t=>t.role==='general'&&t.target===a.id))?'military':'civil'):'science';
   issue({type:'train',focus:want});
  }else appointIdleTalent(g,id,land);
 }
 else if(choice===4&&partner>=0){
  const partnerPact=hasPact(g,id,partner,['trade','alliance']);
  if(partnerPact&&n.relations[partner]>=64&&!hasPact(g,id,partner,['alliance']))issue({type:'treaty',partner,kind:'alliance'});
  else if(!partnerPact&&n.relations[partner]>=40&&!g.treaties.some(t=>t.kind==='trade'&&(t.a===id||t.b===id)))issue({type:'treaty',partner,kind:'trade'});
  else if(!partnerPact&&n.relations[partner]>=24&&n.relations[partner]<35&&n.goods>land.length*20)issue({type:'gift',partner,resource:'goods',amount:30});
  else if(partnerPact&&!g.trades.some(t=>t.buyer===id)){
   if(n.goods<land.length*8)issue({type:'trade',partner,resource:'goods',buy:true,amount:6,seasons:4});
   else if(n.goods>land.length*30&&g.nations[partner].gold>120)issue({type:'trade',partner,resource:'goods',buy:false,amount:8,seasons:4});
  }
 }
 else if(choice===5){
  const buildPlan=aiChooseBuilding(g,id,land);
  if(buildPlan)issue({type:'build',region:buildPlan.region,building:buildPlan.building});
 }
 else if(choice===7||choice===4){
  const want=desiredArmySize(g,id);
  const current=n.armies.reduce((sum,a)=>sum+a.troops,0);
  const maxArmies=Math.min(6,Math.max(2,Math.ceil(land.length/7)));
  if(current<want&&n.gold>Math.max(90,budgetCost(g,id)*2)&&n.goods>=16){
   const dest=n.armies.length<maxArmies?land[(g.turn+id)%land.length]:capital;
   const room=Math.min(60,want-current,Math.max(0,g.provinces[dest].population-240));
   if(room>=15)issue({type:'recruit',region:dest,amount:room});
  }
 }
 if(choice!==5&&n.goods>Math.max(200,land.length*16)&&n.gold>=Math.max(80,budgetCost(g,id)*3)){
  const extraBuild=aiChooseBuilding(g,id,land);
  if(extraBuild)issue({type:'build',region:extraBuild.region,building:extraBuild.building});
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
 return Math.max(0,Math.ceil(distance/3)-Number(bySea));
}
function settleTrade(g:Game,t:Trade){
 let alliedGrain=0;
 refreshTradeRoute(g,t);
 if(t.blocked!==null){
  if(t.buyer===g.player||t.seller===g.player){
   g.report.push('商路中断于'+g.world.regions[t.blocked].name+'，本季未交割。');
   recordSeasonEvent(g,{kind:'diplomacy',major:false,title:'商路阻断',summary:'商路中断于'+g.world.regions[t.blocked].name+'，本季未交割。',region:t.blocked});
  }
 }else{
  const buyer=g.nations[t.buyer],seller=g.nations[t.seller],unit=tradeUnitPrice(g,t.buyer,t.seller,t.resource),price=t.amount*unit,freight=tradeFreight(g,t.buyer,t.route);
  if(buyer.gold>=price+freight&&seller[t.resource]>=t.amount){
   buyer.gold-=price+freight;seller.gold+=price;seller[t.resource]-=t.amount;buyer[t.resource]+=t.amount;
   recordStoryTrade(g,t);
   if(g.challengeId==='challenge_trade'&&t.buyer===g.player&&t.resource==='grain'){
    const meta=(g.challengeMeta??={});
    meta.tradeGrain=(meta.tradeGrain??0)+t.amount;
    if(meta.lastTradeTurn!==g.turn){meta.lastTradeTurn=g.turn;meta.tradeSeasons=(meta.tradeSeasons??0)+1;}
   }
   const s=g.story;
   if(s&&!s.ended){
    if(s.id==='changping'&&g.player===t.buyer&&s.partner===t.seller&&t.resource==='grain')alliedGrain=t.amount;
   }
   if(t.buyer===g.player||t.seller===g.player)g.report.push('商队交割'+(t.resource==='grain'?'粮食':'物资')+t.amount+'，单价 '+unit+' 金，货款 '+price+' 金，运费 '+freight+' 金。');
  }else if(t.buyer===g.player||t.seller===g.player)g.report.push('商队未成交：买方货款或卖方库存不足。');
 }t.remaining--;return alliedGrain;
}
export function fieldStrength(g:Game,id:number,a:Army,defending:boolean,stock:number,isolated:boolean,generalPower?:number){
 const n=g.nations[id],gPow=generalPower??rolePower(n,'general',a.id),need=Math.max(1,Math.ceil(ration(n,a,gPow)*(isolated&&n.tech[2]>=4?.8:1)));
 const supply=(isolated ? .85 : 1)*(.48+.52*Math.min(1,stock/(2*need)));
 const territorial=defending&&a.defending&&g.world.regions[a.region].owner===id;
 const fort=territorial?(g.provinces[a.region].buildings.fort??0):0;
 const funded=g.nations[id].gold>=budgetCost(g,id);
 const gear=a.troops>0&&n.goods>=Math.ceil(a.troops/60)?.05:0;
 const trait=personality(g,id)==='扩张'?.03:0;
 const drill=1+.05*(n.tech[2]+gPow)+(funded ? .025*n.budgets.army : 0)+gear+trait;
 return a.troops*drill*supply*(territorial?1.15+(n.tech[2]>=3?.10:0)+fort*.08:1);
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
    army.troops-=lost;army.region=home;army.target=null;army.defending=true;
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
 g.report.push(g.world.countries[id].name+'失去最后一座城，其军队解散、条约终止。');
 if(id===g.player&&!g.story&&!g.victory)g.victory='失国：最后一座城已失守';
}
function armies(g:Game,id:number){
 const n=g.nations[id];
 for(const a of n.armies){
  if(a.troops<=0||a.target===null)continue;
  const target=a.target,owner=g.world.regions[target].owner;
  if(owner!==id&&((a.against!==undefined&&a.against!==owner)||hasPact(g,id,owner,['truce','peace','alliance','passage','trade']))){
   a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
   brief(g,id,'目标易主或新约限制交战，军团驻留。');continue;
  }
  const route=march(g,id,a,target),stores=armyStores(g,id,a.region),need=marchRation(n,a,stores.local);
  if(route.length<2||stores.stock<need){brief(g,id,'军团驻留：'+(route.length<2?'行军通路中断。':stores.local?'国都粮道中断，驻地缺粮。':'国库军粮不足。'));continue;}
  const next=route[1],r=g.world.regions[next],prev=r.owner;
  if(next!==target&&prev!==id&&!hasPact(g,id,prev,['passage','alliance'])){
   a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
   brief(g,id,'过境通路失效，军团驻留。');continue;
  }
  stores.draw(need);
  if(stores.local)brief(g,id,g.world.regions[a.region].name+'与国都粮道中断，本季从驻地粮仓取军粮 '+need+'。');
  if(next!==target||id===prev){
   a.region=next;a.movedSteps=(a.movedSteps??0)+1;
   if(next===target){
    a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
    if(id===g.player)recordSeasonEvent(g,{kind:'move',major:false,title:`进驻${r.name}`,summary:`第 ${a.id+1} 军抵达${r.name}。`,region:next});
   }
   continue;
  }
  const defense=g.nations[prev],guard=defense.armies.filter(b=>b.region===next&&b.troops>0);
  // Legacy saves can contain an attack issued before wars became explicit.
  if(!atWar(g,id,prev))negotiate(g,{type:'declare',partner:prev},id,true);
  const power=fieldStrength(g,id,a,false,stores.stock,stores.local);
  const reserve=armyStores(g,prev,next);
  const terrain=n.tech[2]>=5?1:r.terrain==='山地'?1.22:r.terrain==='丘陵'?1.1:1;
  const fort=g.provinces[next].buildings.fort??0;
  const guards=guard.reduce((sum,b)=>sum+fieldStrength(g,prev,b,true,reserve.stock,reserve.local),0);
  const opposition=(22+fort*12+guards)*terrain*(.9+random(g)*.2);
  const won=power>=opposition,lossRate=n.tech[2]>=2?.92:1,guardLoss=defense.tech[2]>=2?.92:1;
  const losses=Math.min(a.troops,Math.max(1,Math.ceil((won?.22:.48)*opposition*lossRate)));
  a.troops-=losses;a.target=null;delete a.against;a.defending=true;delete a.originRegion;delete a.dispatchedTurn;delete a.movedSteps;
  n.goods=Math.max(0,n.goods-Math.min(n.goods,Math.ceil(losses/6)));
  defense.goods=Math.max(0,defense.goods-Math.min(defense.goods,Math.ceil(guards/25)));
  g.provinces[next].lastDefense={turn:g.turn,attacker:id,won:!won,fortBonus:fort*12,losses:won?Math.floor(guard.reduce((s,b)=>s+b.troops,0)*.44*guardLoss):Math.ceil(power*.18*guardLoss)};
  if(won){
   a.region=next;r.owner=id;g.provinces[next].tax=-1;g.provinces[next].retainedTax=false;
   delete g.provinces[next].cityUpgrade;
   for(const m of g.mandates??[])if(m.status==='active'&&m.regionId===next&&(m.kind==='tax_remission'||m.kind==='frontier_retention')){m.status='expired';m.summary='城池易主，旧令中止';}
   if(prev===g.player)g.lostProvince={region:next,turn:g.turn,enemy:id};
   const retreat=r.neighbors.find(v=>g.world.regions[v].owner===prev&&openEdge(g,next,v))??r.neighbors.find(v=>g.world.regions[v].owner===prev);
   for(const b of guard){b.troops=retreat===undefined?0:Math.floor(b.troops*(1-.44*guardLoss));if(retreat!==undefined)b.region=retreat;b.target=null;delete b.against;b.defending=true;delete b.originRegion;delete b.dispatchedTurn;delete b.movedSteps;}
   for(const t of defense.talents)if(t.role==='governor'&&t.target===next){t.role='idle';t.target=-1;}
   if(seat(g,prev)<0)retireState(g,prev);
  }else{
   for(const b of guard)b.troops=Math.max(0,b.troops-Math.ceil(power*.18*guardLoss/guard.length));
   if(g.challengeId==='challenge_hold'&&prev===g.player&&next===g.challengeMeta?.gate)g.challengeMeta.mainAttackRepelled=1;
  }
  n.relations[prev]=defense.relations[id]=Math.max(0,n.relations[prev]-15);
  if(id===g.player||prev===g.player){
   const msg=r.name+'之战：'+g.world.countries[id].name+(won?'取得控制，守军退却':'进攻受挫，退回原地')+'，攻方损失 '+losses+' 人，军粮消耗 '+need+'。';
   g.report.push(msg);
   const factors=[fort?`${fort}级关城 +${fort*12}`:'',terrain>1?`${r.terrain}地形 ×${terrain}`:'',stores.local?'断道取本地粮':''].filter(Boolean);
   recordSeasonEvent(g,{kind:won?'capture':'battle',major:true,title:`${r.name}之战`,summary:msg,region:next,factors});
  }
 }
}
export function effectiveTax(g:Game,region:number){
 const r=g.world.regions[region],n=g.nations[r.owner],local=g.provinces[region].tax;
 return local>=0?local:(n.areaTaxes?.[r.macro]??n.tax);
}
function foodBudget(g:Game,region:number,n:Nation,funded:boolean){
 const p=g.provinces[region],r=g.world.regions[region],tax=effectiveTax(g,region);
 const governor=rolePower(n,'governor',region),farm=n.tech[0],water=n.tech[1],river=r.river||r.terrain==='河谷';
 const intensity=p.disaster?Math.max(.12,1-(funded?n.budgets.water:0)*.08-(p.disaster.kind==='洪水'?p.buildings.levee*.19:0)-water*.035)*(river&&water>=6?.7:1):0;
 const soil=r.terrain==='河谷'?1.18:r.terrain==='山地'?.9:1.04;
 const season=(g.turn-1)%4;
 const traitFarm=personality(g,r.owner)==='守成'?.04:0;
 const improvement=(1+traitFarm+farm*.07+governor*.05+(farm>=3&&(r.terrain==='平原'||r.terrain==='河谷')?.08:0)+(farm>=5&&season===2?.12:0)+(water>=5&&river&&p.buildings.levee?.10:0));
 const yieldLoss=p.disaster?.kind==='旱灾'?.65*(farm>=2?.8:1)*(water>=3&&river?.8:1):.25;
 const harvest=Math.floor(p.population/45*soil*[1.12,1.24,1.78,.37][season]*improvement*(1-yieldLoss*intensity));
 const garrison=p.extraRations?Math.min(p.extraRations,Math.ceil(n.armies.reduce((sum,a)=>sum+(a.region===region?a.troops:0),0)/5)):0;
 const foodTax=Math.floor(harvest*.055*tax),intake=Math.max(1,Math.ceil(p.population/48))+garrison;
 return {harvest,foodTax,intake,garrison,balance:p.food+harvest-foodTax-intake,intensity,tax,governor};
}
export function provinceFood(g:Game,region:number,funded?:boolean){
 const id=g.world.regions[region].owner,n=g.nations[id];
 return foodBudget(g,region,n,funded??n.gold>=budgetCost(g,id));
}
function inlandRevenue(g:Game,id:number,population:number,morale:number,tax:number,market:number,n:Nation,governor:number,post=0){
 const merchant=personality(g,id)==='商贸'?market:0;
 return Math.floor(population*tax*(.0018+.000018*morale))+market*(1+n.tech[3])+merchant+post+(tax?governor:0);
}
function projectProvince(g:Game,id:number,region:number,funded:boolean,reserve:number) {
 const n=g.nations[id],p=g.provinces[region],food=foodBudget(g,region,n,funded);
 const {tax,intensity,governor}=food;
 const aid=food.balance<0&&reserve>0&&n.tech[0]>=6&&supplyRoute(g,id,seat(g,id),region).length?
  Math.min(12,reserve,-food.balance):0;
 const stock=food.balance+aid,short=stock<0;
 const damaged=Math.ceil(intensity*(1-.1*governor)*p.population*.006);
 const population=limit(p.population+(short?Math.floor(stock*.7):p.morale>40?Math.ceil(p.population*.0009):0)-damaged,80,12000);
 const hasGarrison=p.retainedTax&&n.armies.some(a=>a.region===region&&a.troops>0);
 const morale=limit(p.morale+(short?-6:(tax>=3?-2:tax===0?2:1)+Number(governor>0)+Number(!!hasGarrison)),0,100);
 const post=p.buildings.post??0,traitCap=personality(g,id)==='守成'?15:0;
 const step=n.tech[0]>=4?90:70;
 const capacity=135+step*p.buildings.warehouse+8*n.tech[0]+25*post+traitCap;
 const prevWhCap=p.buildings.warehouse>0?capacity-step:capacity;
 const rawTax=inlandRevenue(g,id,population,morale,tax,p.buildings.market,n,governor,post);
 const centralTax=p.retainedTax?Math.floor(rawTax*0.5):rawTax;
 const retainedFood=p.retainedTax&&rawTax>centralTax?Math.min(6,Math.ceil((rawTax-centralTax)/2)):0;
 const finalFood=limit(stock+retainedFood,0,capacity);
 const warehouseSaved=p.buildings.warehouse>0?Math.max(0,finalFood-limit(stock+retainedFood,0,prevWhCap)):0;
 return {population,morale,food:finalFood,aid,short,tax:centralTax,rawTax,levy:food.foodTax,warehouseSaved};
}
// Hold borders, weather and deployments at their current values for the displayed estimate.
export function fiscalOutlook(g:Game,id=g.player){
 const n=g.nations[id];let gold=n.gold,grain=n.grain,goods=n.goods;
 for(const t of g.trades){
  if(t.blocked!==null||(t.buyer!==id&&t.seller!==id))continue;
  const price=t.amount*tradeUnitPrice(g,t.buyer,t.seller,t.resource),freight=tradeFreight(g,t.buyer,t.route);
  const buyerGold=t.buyer===id?gold:g.nations[t.buyer].gold;
  const stock=t.seller===id?(t.resource==='grain'?grain:goods):g.nations[t.seller][t.resource];
  if(buyerGold<price+freight||stock<t.amount)continue;
  const buying=t.buyer===id;
  gold+=buying?-price-freight:price;
  if(t.resource==='grain')grain+=buying?t.amount:-t.amount;else goods+=buying?t.amount:-t.amount;
 }
 for(const a of n.armies){
  if(a.target===null||a.troops<=0)continue;
  const host=g.world.regions[a.target].owner;
  if(host!==id&&((a.against!==undefined&&a.against!==host)||hasPact(g,id,host,['truce','peace','alliance','passage','trade'])))continue;
  if(!supplyRoute(g,id,seat(g,id),a.region).length||march(g,id,a,a.target).length<2)continue;
  const need=marchRation(n,a,false);
  if(grain>=need)grain-=need;
 }
 const cost=budgetCost(g,id),funded=gold>=cost;if(funded)gold-=cost;
 let levy=0;
 for(const r of g.world.regions)if(r.owner===id){
  const p=projectProvince(g,id,r.id,funded,grain);gold+=p.tax;levy+=p.levy;grain-=p.aid;
 }
 grain+=levy;
 for(const a of n.armies)if(supplyRoute(g,id,seat(g,id),a.region).length)grain-=Math.min(grain,standingRation(a,n));
 return {gold:gold-n.gold,grain:grain-n.grain};
}
function economy(g:Game,id:number,ids:number[]){
 const n=g.nations[id],b=n.budgets;let shortage=0,schools=0,totalTax=0,levy=0;
 if(!ids.length)return;
 const cost=budgetCost(g,id,b,ids.length),funded=n.gold>=cost,spent=funded?cost:0;n.gold-=spent;
 let aid=0;
 for(const region of ids){
  const p=g.provinces[region],projected=projectProvince(g,id,region,funded,n.grain);
  p.food=projected.food;p.morale=projected.morale;p.population=projected.population;
  n.grain-=projected.aid;aid+=projected.aid;shortage+=Number(projected.short);
  totalTax+=projected.tax;levy+=projected.levy;
  const marketGoods=p.buildings.market*(n.tech[3]>=2?2:1);
  n.goods+=1+marketGoods;schools+=p.buildings.school;
  if(id===g.player){
   const prevLog=p.buildingLog?.turn===g.turn?p.buildingLog:undefined;
   const marketGold=p.buildings.market*(1+n.tech[3])+(personality(g,id)==='商贸'?p.buildings.market:0);
   p.buildingLog={turn:g.turn,warehouseSaved:projected.warehouseSaved,marketGold,marketGoods,...(prevLog?.leveeBlocked?{leveeBlocked:true}:{})};
   if(p.cityUpgrade){
    if(--p.cityUpgrade.remaining<=0){
     p.cityTier=1;delete p.cityUpgrade;
     const rName=g.world.regions[region].name;
     brief(g,id,`${rName}府署落成，晋升府城。`);
     addChronicle(g,'building',`${rName}晋升府城`,`${rName}营建完竣，设府署以统辖大区。`,[region]);
    }
   }
  }
 }
 for(const region of ids){
  const p=g.provinces[region],post=p.buildings.post??0;
  if(!post)continue;
  const safe=Math.ceil(p.population/48)*2+12;
  let spare=Math.min(post*8,Math.floor(p.food-safe));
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
  if(id===g.player&&postSent>0&&p.buildingLog){p.buildingLog.postSent=postSent;p.buildingLog.postTargets=postTargets;}
 }
 n.gold+=totalTax;n.grain+=levy;
 if(id===g.player&&g.mandates?.length){
  for(const m of g.mandates){
   if(m.status!=='active')continue;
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
      addChronicle(g,'mandate',m.title,`${who}奉诏赈济${r.name}，实送达 ${m.delivered} 粮，如数完结。`,[m.regionId]);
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
    const gov=rolePower(n,'governor',m.regionId),post=p.buildings.post??0;
    const hypothetical=inlandRevenue(g,id,p.population,p.morale,baseTax,p.buildings.market,n,gov,post);
    const zeroTax=inlandRevenue(g,id,p.population,p.morale,0,p.buildings.market,n,gov,post);
    m.actualRemittedGold=(m.actualRemittedGold??0)+Math.max(0,hypothetical-zeroTax);
    m.delivered++;
    m.summary=`${r.name}缓征第 ${m.delivered}/${m.quota} 季，累计实免赋税 ${m.actualRemittedGold} 金`;
    if(g.turn>=m.expiresTurn){
     p.tax=m.savedTax??-1;m.status='completed';
     const note=`${r.name}四年期缓征届满恢复原税例，累计实免 ${m.actualRemittedGold} 金`;
     m.summary=note;brief(g,id,note+'。');
     addChronicle(g,'policy',m.title,note,[m.regionId]);
    }
   }
  }
 }
 let upkeep=0,localSupply=0;
 const activeWar=(g.wars??[]).some(w=>w.a===id||w.b===id);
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
   army.troops-=losses;brief(g,id,g.world.regions[army.region].name+'军团'+(stores.local?'粮道中断，驻地存粮不足':'军粮不足')+'，减员 '+losses+' 人。');
  }
 }
 n.shortage=shortage?n.shortage+1:0;
 n.research+=baseResearch(n,funded,schools)+rolePower(n,'scholar');
 if(n.studying!==null){const line=n.studying,cost=costOfStudy(n,line);if(n.research>=cost){n.research-=cost;n.tech[line]++;n.studying=null;brief(g,id,'研究完成：'+researchItems[line][n.tech[line]-1]+'。');}}
 if(n.schooling){n.schooling.progress+=(funded?b.education:0)+Math.min(4,schools);if(n.schooling.progress>=8){addTalent(n,n.schooling.focus,g.turn,g.world.seed,id);brief(g,id,'人才毕业：'+n.talents[n.talents.length-1].name+'可供任命。');n.schooling=null;}}
 for(const t of n.talents)if(t.retire===g.turn)brief(g,id,t.name+'致仕，职位出缺。');
 n.talents=n.talents.filter(t=>t.retire>g.turn);
 if(id===g.player){
  g.report.push('国库税入 '+totalTax+' 金，预算支出 '+spent+' 金'+(funded?'':'（经费不足，预算暂停，未扣款）')+'，征收 '+levy+' 粮，常备军粮耗 '+upkeep+(localSupply?'（其中驻地筹粮 '+localSupply+'）':'')+(aid?'，常平仓调拨 '+aid+' 粮':'')+'。');
  if(shortage)g.report.push(shortage+' 区口粮不足，民心与人口下降。');
  if(g.turn%4===0&&g.playstyle==='deep'){
   const activeNotes=(g.mandates??[]).filter(m=>m.status==='active'||m.expiresTurn>=g.turn-3).slice(-2).map(m=>m.summary||m.title);
   const whNote=ids.map(rid=>({rid,saved:g.provinces[rid].buildingLog?.warehouseSaved??0})).filter(x=>x.saved>0).sort((a,b)=>b.saved-a.saved)[0];
   const parts=[...activeNotes,whNote?`${g.world.regions[whNote.rid].name}仓廪多留余粮 ${whNote.saved}`:'',shortage?`${shortage}区冬储吃紧`:'冬储尚稳'].filter(Boolean);
   addChronicle(g,'winter',`第${1+Math.floor((g.turn-1)/4)}年冬纪`,parts.join('；')+'。',whNote?[whNote.rid]:[]);
  }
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
   brief(g,r.owner,r.name+'堤防拦住上游洪峰。');continue;
  }
  const duration=f.kind==='洪水'&&water>=4?1:2;
  p.disaster={kind:f.kind,remaining:duration};
  if(f.kind==='洪水')flooding.add(f.region);
  brief(g,r.owner,r.name+(f.upstream!==undefined?'受到上游洪峰波及，发生':'发生')+f.kind+'，持续 '+duration+' 季。');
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
 }return [];
}
export function objectives(g:Game):Objective[]{
 if(g.challengeId)return challengeObjectives(g);
 if(g.story)return storyObjectives(g);
 if(g.mode==='score')return [{text:'限时国力评比',current:g.turn-1,target:200,regions:[]}];
 if(g.mode==='sandbox')return [];
 const targetStreak=g.playstyle==='quick'&&g.mode==='unity'?2:8;
 const curStreak=g.playstyle==='quick'&&g.mode==='unity'?(g.conquestStreaks?.[g.player]??g.streak):g.streak;
 return [...victoryMeter(g),{text:'连续达标季度',current:curStreak,target:targetStreak,regions:[]}];
}
function evaluate(g:Game,alliedGrain:number){
 if(!g.story&&!g.challengeId&&!g.victory&&seat(g,g.player)<0)retireState(g,g.player);
 if(g.challengeId&&!g.victory)advanceChallenge(g);
 if(g.story&&!g.story.ended)advanceStory(g,alliedGrain);
 if(g.victory||g.story||g.challengeId)return;
 if(g.mode==='score'&&g.turn>=200){
  const scores=g.nations.map((n,id)=>g.world.regions.reduce((s,r)=>s+(r.owner===id?g.provinces[r.id].population:0),0)+n.gold+n.grain+n.goods+n.tech.reduce((s,t)=>s+150*t,0));
  const rank=1+scores.filter(v=>v>scores[g.player]).length;g.victory='两百季国力评比：本国第 '+rank+' 名。';g.report.push(g.victory);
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
   g.report.push(g.victory+'。');
  }
 }else if(g.mode==='unity'||g.mode==='trade'){
  g.streak=victoryMeter(g).every(x=>x.current>=x.target)?g.streak+1:0;
  if(g.streak>=8){g.victory=g.mode==='unity'?'统一胜利':'商贸胜利';g.report.push(g.victory+'，可以继续经营。');}
 }
}
export function recoverLegacyState(g:Game){
 ensureLeaders(g);
 g.playstyle??=(g.story?'story':g.challengeId?'challenge':'deep');
 g.aiDifficulty??='normal';
 evacuateStrandedArmies(g);
 if(!g.story&&!g.challengeId&&!g.victory&&seat(g,g.player)<0)retireState(g,g.player);
}
export function endTurn(g:Game){
 g.report=[];g.seasonEvents=[];g.offers=g.offers.filter(o=>o.expires>=g.turn);recoverLegacyState(g);
 let lands=groupLand(g);weather(g);
 for(let id=0;id<g.nations.length;id++)if(id!==g.player){planDiplomacy(g,id);planFront(g,id);ai(g,id,lands[id]);}
 let alliedGrain=0;
 for(const t of g.trades)alliedGrain+=settleTrade(g,t);
 g.trades=g.trades.filter(t=>t.remaining>0);
 const orderIds=g.turn%2===1?g.nations.map((_,i)=>i):g.nations.map((_,i)=>g.nations.length-1-i);
 for(const id of orderIds)armies(g,id);
 lands=groupLand(g);
 for(let i=0;i<g.nations.length;i++){const n=g.nations[i];n.armies=n.armies.filter(a=>a.troops>0);
  for(const t of n.talents)if(t.role==='general'&&!n.armies.some(a=>a.id===t.target)){t.role='idle';t.target=-1;}
  economy(g,i,lands[i]);}
 honorTreaties(g);
 evaluate(g,alliedGrain);
 for(const p of g.provinces)if(p.disaster&&--p.disaster.remaining<=0)p.disaster=null;
 for(const t of g.treaties)if(--t.remaining===0&&(t.a===g.player||t.b===g.player))g.report.push(treatyNames[t.kind]+'期满，可派使续约。');
 g.treaties=g.treaties.filter(t=>t.remaining>0);evacuateStrandedArmies(g);g.turn++;
 // The report describes the completed season; the map describes routes open for the player's next decision.
 for(const trade of g.trades)refreshTradeRoute(g,trade);
}
function groupLand(g:Game){const ids=g.nations.map(()=>[] as number[]);for(const r of g.world.regions)ids[r.owner].push(r.id);return ids;}
