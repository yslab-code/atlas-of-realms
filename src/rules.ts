import type {World} from './world.js';
import {advanceStory, makeStory, storyObjectives, type Story, type StoryId} from './stories.js';

export type Resource = 'gold'|'grain'|'goods'|'research';
export type Building = 'warehouse'|'school'|'market'|'levee';
export type Focus = 'civil'|'science'|'military';
export type Role = 'idle'|'governor'|'scholar'|'general';
export type Pact = 'truce'|'passage'|'trade'|'alliance'|'peace';
export type Victory = 'unity'|'trade'|'score'|'sandbox';
export interface Talent {id:number;name:string;focus:Focus;skill:number;role:Role;target:number;retire:number}
export interface Army {id:number;region:number;troops:number;target:number|null;defending:boolean}
export interface Nation {
  gold:number;grain:number;goods:number;research:number;tax:number;areaTaxes?:Record<number,number>;
  budgets:{army:number;education:number;water:number};tech:number[];studying:number|null;
  talents:Talent[];armies:Army[];schooling:{focus:Focus;progress:number}|null;
  nextTalent:number;nextArmy:number;relations:number[];shortage:number;
}
export interface Province {
  population:number;food:number;morale:number;tax:number;buildings:Record<Building,number>;
  disaster:{kind:'洪水'|'旱灾'|'风暴';remaining:number}|null;
}
export interface Treaty {a:number;b:number;kind:Pact;remaining:number}
export interface Trade {buyer:number;seller:number;resource:'grain'|'goods';amount:number;remaining:number;route:number[];via:number[];blocked:number|null}
export interface Game {
  schemaVersion:1;world:World;player:number;turn:number;rng:number;nations:Nation[];provinces:Province[];
  treaties:Treaty[];trades:Trade[];report:string[];victory:string;mode:Victory;streak:number;
  modifier:boolean;modified:boolean;story:Story|null;disasterRate:number;forecast:{region:number;kind:'洪水'|'旱灾'|'风暴'}[];
  offers:{id:number;from:number;expires:number;label:string;action:Extract<Action,{type:'treaty'|'trade'}>}[];
}
export interface Options {player:number;story?:StoryId;adapted?:boolean;victory?:Victory;disaster?:number}
export interface Result {ok:boolean;message:string}
export type Action =
  | {type:'tax';value:number} | {type:'budget';army:number;education:number;water:number}
  | {type:'build';region:number;building:Building} | {type:'relief';regions:number[]}
  | {type:'policy';regions:number[];tax:number} | {type:'recruit';region:number;amount:number}
  | {type:'areaTax';macro:number;tax:number}
  | {type:'move';army:number;target:number} | {type:'defend';army:number}
  | {type:'treaty';partner:number;kind:Pact} | {type:'trade';partner:number;resource:'grain'|'goods';amount:number;seasons:number;buy:boolean;via?:number[]}
  | {type:'research';line:number} | {type:'train';focus:Focus} | {type:'appoint';talent:number;role:Role;target:number}
  | {type:'modifier';enabled:boolean} | {type:'edit';resource:Resource;value:number}
  | {type:'answer';offer:number;accept:boolean};
export const treatyNames = {truce:'停战',passage:'通行',trade:'通商',alliance:'结盟',peace:'和谈'};
export const researchItems = [
 ['轮作','选种','精耕','良种圃','复种','常平仓'],['疏渠','堤防工程','量水','分洪','圩田','流域水利'],
 ['军粮转运','整编','驻防','军需署','山地行军','常备军'],['驿路','市集','商队','港务','会票','联运']];
const resources:Resource[]=['gold','grain','goods','research'];
const buildings:Building[]=['warehouse','school','market','levee'];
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
  buildings:{warehouse:0,school:0,market:0,levee:0},disaster:null}));
 const nations=world.countries.map(c=>{
  const n:Nation={gold:500,grain:350,goods:160,research:24,tax:1,budgets:{army:1,education:1,water:1},tech:[0,0,0,0],studying:null,
   talents:[],armies:[{id:0,region:c.capital,troops:90,target:null,defending:true}],schooling:null,nextTalent:0,nextArmy:1,
   relations:world.countries.map(()=>40),shortage:0};
  for(const focus of focuses)addTalent(n,focus,1,world.seed,c.id);return n;
 });
 const g:Game={schemaVersion:1,world,player:options.player,turn:1,rng:(world.seed^0x762391)>>>0,nations,provinces,treaties:[],trades:[],
 report:['春季国报已送达。点击省区了解供粮与民情。'],victory:'',mode:options.victory??'sandbox',streak:0,modifier:false,modified:false,story:null,
 disasterRate:limit(options.disaster??(world.options.disasters/2),0,1),forecast:[],offers:[]};
 if(options.story)g.story=makeStory(g,options.story,options.adapted??false);
 return g;
}
export function isGame(x:unknown):x is Game {
 if(!x||typeof x!=='object')return false;
 const g=x as Game;
 if(!(g.schemaVersion===1&&int(g.turn,1,Number.MAX_SAFE_INTEGER)&&g.world&&Array.isArray(g.world.regions)&&Array.isArray(g.world.countries)
 &&Array.isArray(g.nations)&&g.nations.length===g.world.countries.length&&int(g.player,0,g.nations.length-1)&&Array.isArray(g.provinces)&&g.provinces.length===g.world.regions.length
 &&Array.isArray(g.trades)&&Array.isArray(g.treaties)&&Array.isArray(g.report)&&Array.isArray(g.forecast)&&Array.isArray(g.offers)))return false;
 return g.nations.every(n=>n&&resources.every(r=>Number.isFinite(n[r]))&&Array.isArray(n.armies)&&Array.isArray(n.tech)&&Array.isArray(n.talents)&&Array.isArray(n.relations)&&!!n.budgets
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
function aptitude(t:Talent,role:Role){
 const specialty=role==='governor'?'civil':role==='scholar'?'science':'military';
 return t.focus===specialty?t.skill+1:t.skill;
}
function rolePower(n:Nation,role:Role,target?:number) {
 return n.talents.filter(t=>t.role===role&&(target===undefined||t.target===target)).reduce((sum,t)=>sum+aptitude(t,role),0);
}
function march(g:Game,actor:number,army:Army,target:number){
 return path(g,army.region,target,id=>id===target||hasPact(g,actor,g.world.regions[id].owner,['passage','alliance']));
}
function ration(n:Nation,a:Army,power=rolePower(n,'general',a.id)){return Math.max(1,Math.ceil(a.troops/(12+n.tech[2]+power)));}
const standingRation=(a:Army)=>Math.ceil(a.troops/42);
const baseResearch=(n:Nation,funded:boolean,schools:number)=>1+(funded?n.budgets.education:0)+Math.min(6,schools);
function scholarEffect(g:Game,actor:number,candidate:Talent){
 const n=g.nations[actor],{army,education,water}=n.budgets;
 const schools=g.world.regions.reduce((sum,r)=>sum+(r.owner===actor?g.provinces[r.id].buildings.school:0),0);
 const base=baseResearch(n,n.gold>=army+education+water,schools);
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
function act(g:Game,a:Action,actor:number,apply:boolean):Result {
 const n=g.nations[actor];if(!n||!a)return no('国家或命令不存在');
 const owned=(id:number)=>int(id,0,g.provinces.length-1)&&g.world.regions[id].owner===actor;
 switch(a.type){
 case 'answer':{
  const offer=g.offers.find(v=>v.id===a.offer);
  if(actor!==g.player||!offer||typeof a.accept!=='boolean')return no('提议已失效');
  const result=a.accept?act(g,offer.action,offer.from,apply):ok('已婉拒提议');
  if(apply&&result.ok)g.offers=g.offers.filter(v=>v.id!==a.offer);
  return result;}
 case 'tax':if(!int(a.value,0,3))return no('税率须在零至三级之间');if(apply)n.tax=a.value;return ok('全国税率设为 '+a.value+' 级');
 case 'areaTax':{
  if(!Number.isSafeInteger(a.macro)||!int(a.tax,-1,3)||!g.world.regions.some(r=>r.macro===a.macro&&r.owner===actor))return no('请选择有本国领土的大区和有效税级');
  if(apply){if(a.tax===-1){if(n.areaTaxes)delete n.areaTaxes[a.macro];}else{(n.areaTaxes??={})[a.macro]=a.tax;}}
  return ok('第 '+(a.macro+1)+' 大区'+(a.tax===-1?'沿用全国税率':'执行 '+a.tax+' 级税率')+'，新占省自动继承，各省特例优先');}
 case 'budget':if(![a.army,a.education,a.water].every(v=>int(v,0,3)))return no('预算须在零至三级之间');
  if(apply)n.budgets={army:a.army,education:a.education,water:a.water};return ok('季度预算已调整');
 case 'policy':case 'relief':{
  if(!Array.isArray(a.regions)||!a.regions.length)return no('请选择本国省区');
  const ids=[...new Set(a.regions)];if(!ids.every(owned))return no('仅可治理本国省区');
  if(a.type==='policy'){if(!int(a.tax,-1,3))return no('无效的税率');if(apply)for(const id of ids)g.provinces[id].tax=a.tax;return ok('已调整 '+ids.length+' 区税制');}
  const capital=seat(g,actor),reachable=ids.filter(id=>supplyRoute(g,actor,capital,id).length);
  const blocked=ids.length-reachable.length;
  if(!reachable.length)return no('国都至受援区的粮道中断，须先恢复通行');
  if(n.grain<reachable.length*30)return no('每个可达区需国粮 30，共需 '+reachable.length*30);
  if(apply){n.grain-=reachable.length*30;for(const id of reachable){const p=g.provinces[id];p.food+=30;p.morale=Math.min(100,p.morale+4);}}
  return ok('发放国粮 '+reachable.length*30+'，覆盖 '+reachable.length+' 区'+(blocked?'；另有 '+blocked+' 区粮道中断，暂缓发放':''));}
 case 'build':{
  if(!owned(a.region)||!buildings.includes(a.building))return no('请选择本国省区和建筑');
  if(a.building==='levee'&&n.tech[1]<2)return no('堤防工程需要水利二级');
  const b=g.provinces[a.region].buildings;if(b[a.building]>=3)return no('建筑已达三级');
  if(n.gold<45||n.goods<18)return no('建设需 45 金、18 物资');
  if(apply){n.gold-=45;n.goods-=18;b[a.building]++;}return ok('消耗 45 金、18 物资，建筑升至 '+(b[a.building]+(apply?0:1))+' 级');}
 case 'recruit':{
  if(!owned(a.region)||!int(a.amount,1,10000))return no('无效的征募地点或人数');
  const p=g.provinces[a.region];if(p.population-a.amount<200||n.gold<a.amount||n.goods<Math.ceil(a.amount/4))return no('征募需要每人 1 金、每四人 1 物资，并至少保留 200 平民');
  if(apply){p.population-=a.amount;n.gold-=a.amount;n.goods-=Math.ceil(a.amount/4);
   const army=n.armies.find(v=>v.region===a.region&&v.target===null);if(army)army.troops+=a.amount;else n.armies.push({id:n.nextArmy++,region:a.region,troops:a.amount,target:null,defending:true});}
  return ok('征募 '+a.amount+' 人，等量人口转入军队');}
 case 'move':case 'defend':{
  const army=n.armies.find(v=>v.id===a.army);if(!army)return no('军团不存在');
  if(a.type==='defend'){if(apply){army.target=null;army.defending=true;}return ok('就地驻防');}
  if(!int(a.target,0,g.provinces.length-1)||army.region===a.target)return no('请选择其他地区');
  if(!owned(a.target)&&hasPact(g,actor,g.world.regions[a.target].owner,['truce','peace','alliance']))return no('有效停战、和谈或同盟条款限制进攻');
  const route=march(g,actor,army,a.target);if(!route.length)return no('通路中断，需相邻目标或通行条约');
  const cost=(route.length-1)*ration(n,army),stores=armyStores(g,actor,army.region);
  if(stores.stock<ration(n,army))return no(stores.local?'国都粮道中断，驻地口粮不足以出发':'首季军粮不足');
  if(apply){army.target=a.target;army.defending=false;}return ok('预计 '+(route.length-1)+' 季，军粮 '+cost+'；'+(stores.local?'本季粮道中断，须取驻地存粮；':'')+(owned(a.target)?'本国行军':'抵达时遭遇守军')); }
 case 'treaty':{
  if(!int(a.partner,0,g.nations.length-1)||a.partner===actor||!Object.prototype.hasOwnProperty.call(treatyNames,a.kind)||seat(g,a.partner)<0)return no('无效的外交对象');
  const relation=n.relations[a.partner];const threat=g.nations[a.partner].armies.reduce((s,v)=>s+v.troops,0);
  const ours=n.armies.reduce((s,v)=>s+v.troops,0);
  const threshold={truce:12,peace:15,passage:30,trade:25,alliance:48}[a.kind];
  const interest=(a.kind==='peace'||a.kind==='truce')&&ours>threat?12:0;
  if(relation+interest<threshold)return no('对方拒绝'+treatyNames[a.kind]+'：关系 '+relation+'、威胁修正 '+interest+'，需 '+threshold);
  const old=g.treaties.find(t=>t.kind===a.kind&&((t.a===actor&&t.b===a.partner)||(t.b===actor&&t.a===a.partner)));
  if(old&&old.remaining>4)return no('同类条约有效，余 '+old.remaining+' 季');
  if(n.gold<12)return no('使团需要 12 金');
  if(apply){n.gold-=12;if(old)old.remaining=12;else g.treaties.push({a:actor,b:a.partner,kind:a.kind,remaining:12});
   n.relations[a.partner]=g.nations[a.partner].relations[actor]=Math.min(100,relation+4);
   if(['trade','passage','alliance'].includes(a.kind))for(const trade of g.trades)refreshTradeRoute(g,trade);}
  return ok('对方接受'+treatyNames[a.kind]+'十二季：关系 '+relation+' 达标，派遣使团消耗 12 金');}
 case 'trade':{
  if(!int(a.partner,0,g.nations.length-1)||a.partner===actor||!['grain','goods'].includes(a.resource)||!int(a.seasons,1,12)||!int(a.amount,1,50+15*n.tech[3])||typeof a.buy!=='boolean')return no('贸易数量、货物或期限不符');
  const buyer=a.buy?actor:a.partner,seller=a.buy?a.partner:actor;
  if(!Array.isArray(a.via??[])||(a.via?.length??0)>g.provinces.length)return no('途经地无效');
  const route=tradeRoute(g,buyer,seller,a.via);if(!route.length)return no('暂无商路，请取得通商及沿途通行权');
  if(g.nations[buyer].gold<a.amount*2||g.nations[seller][a.resource]<a.amount)return no('现有货物或买方金钱不足');
  if(apply)g.trades.push({buyer,seller,resource:a.resource,amount:a.amount,remaining:a.seasons,route,via:[...(a.via??[])],blocked:null});
  return ok('每季交割 '+a.amount+' 单位，每单位 2 金，经过 '+route.length+' 区');}
 case 'research':if(!int(a.line,0,3)||n.tech[a.line]>=6)return no('该路线已完成或无效');if(n.studying!==null)return no('已有在研项目');
  if(apply)n.studying=a.line;return ok(researchItems[a.line][n.tech[a.line]]+'需 '+costOfStudy(n,a.line)+' 研究点，下季结算');
 case 'train':if(!focuses.includes(a.focus)||n.schooling)return no('培养方向无效或已有在读人才');if(n.gold<25)return no('办学需 25 金');
  if(apply){n.gold-=25;n.schooling={focus:a.focus,progress:0};}return ok('开设学席，需 8 点培养进度');
 case 'appoint':{
  const t=n.talents.find(v=>v.id===a.talent);if(!t||!['idle','governor','scholar','general'].includes(a.role))return no('任命无效');
  if(a.role==='governor'&&!owned(a.target)||a.role==='general'&&!n.armies.some(v=>v.id===a.target))return no('任职目标无效');
  const target=['idle','scholar'].includes(a.role)?-1:a.target;
  if(a.role!=='idle'&&n.talents.some(v=>v.id!==t.id&&v.role===a.role&&v.target===target))return no('该职已有人担任，请先卸任');
  const power=aptitude(t,a.role);
  let effect:string;
  if(a.role==='scholar')effect='任学者，'+scholarEffect(g,actor,t);
  else if(a.role==='general'){
   const unit=n.armies.find(v=>v.id===target)!,base=standingRation(unit);
   effect='任军团 '+(unit.id+1)+' 将领，驻防每季 '+base+' 粮，行军每季总需 '+(base+ration(n,unit))+' → '+(base+ration(n,unit,power))+' 粮（按当前兵力）';
  }else effect=a.role==='idle'?'卸任':'任地方官，灾损人口减免 '+power*10+'%';
  if(apply){t.role=a.role;t.target=target;}
  return ok(t.name+effect);}
 case 'modifier':if(actor!==g.player||typeof a.enabled!=='boolean')return no('修改器仅对玩家开放');if(apply){g.modifier=a.enabled;if(a.enabled)g.modified=true;}return ok(a.enabled?'资源修改器已开启':'资源修改器已关闭');
 case 'edit':if(actor!==g.player||!g.modifier||!resources.includes(a.resource)||!int(a.value,0,999999999))return no('请开启修改器并输入范围内的非负整数');
  {const old=n[a.resource];if(apply)n[a.resource]=a.value;return ok(old+' → '+a.value);}
 default:return no('未知命令');
 }}
export function previewOrder(g:Game,a:Action,actor=g.player){return act(g,a,actor,false);}
export function order(g:Game,a:Action,actor=g.player){
 if(actor!==g.player&&(a.type==='treaty'||a.type==='trade')&&a.partner===g.player){
  const preview=act(g,a,actor,false);if(!preview.ok)return preview;
  if(g.offers.some(o=>o.from===actor))return no('等待使节答复');
  const label=g.world.countries[actor].name+'提议'+(a.type==='treaty'?treatyNames[a.kind]+'十二季':(a.buy?'购入':'出售')+(a.resource==='grain'?'粮食':'物资')+'，每季 '+a.amount+' 单位，每单位 2 金，共 '+a.seasons+' 季');
  g.offers.push({id:g.turn*g.nations.length+actor,from:actor,expires:g.turn+3,label,action:{...a}});
  g.report.push(label+'，可在外交中答复。');return ok('已派出使团');
 }
 return act(g,a,actor,true);
}

function brief(g:Game,country:number,message:string){if(country===g.player)g.report.push(message);}
function ai(g:Game,id:number,land:number[]){
 const n=g.nations[id], capital=seat(g,id);
 if(capital<0)return;
 const issue=(a:Action)=>order(g,a,id).ok;
 const poor=land.filter(v=>g.provinces[v].food<12);
 if(poor.length&&n.grain>=30){issue({type:'relief',regions:poor.slice(0,Math.floor(n.grain/30))});return;}
 const enemy=g.nations.some((x,i)=>i!==id&&x.armies.some(v=>v.target===capital));
 if(enemy){if(!issue({type:'recruit',region:capital,amount:30})&&n.armies.length)issue({type:'defend',army:n.armies[0].id});return;}
 const partners=[...new Set(land.flatMap(v=>g.world.regions[v].neighbors.map(u=>g.world.regions[u].owner)))].filter(x=>x!==id);
 if(!partners.length)return;
 const partner=partners[(g.turn+id)%partners.length];
 if(n.shortage||n.grain<45){
  if(!hasPact(g,id,partner,['trade','alliance']))issue({type:'treaty',partner,kind:'trade'});
  else if(!g.trades.some(t=>t.buyer===id&&t.resource==='grain'))issue({type:'trade',partner,resource:'grain',buy:true,amount:10,seasons:3});
  if(partner===g.player)g.report.push(g.world.countries[id].name+'粮储吃紧，寻求以金购粮。');return;
 }
 const choice=(g.turn+id)%8;
 if(choice===0||choice===1){const line=(Math.floor(g.turn/8)+id)%4;issue({type:'research',line});}
 else if(choice===2){const a=n.talents.find(t=>t.role==='idle');if(a)issue({type:'appoint',talent:a.id,role:a.focus==='science'?'scholar':a.focus==='military'?'general':'governor',target:a.focus==='military'?(n.armies[0]?.id??0):capital});}
 else if(choice===3)issue({type:'train',focus:focuses[id%3]});
 else if(choice===4){if(!hasPact(g,id,partner,['trade','alliance']))issue({type:'treaty',partner,kind:'trade'});else if(!g.trades.some(t=>t.buyer===id))issue({type:'trade',partner,resource:'goods',buy:true,amount:4,seasons:4});}
 else if(choice===5)issue({type:'build',region:land[(g.turn+id)%land.length],building:buildings[(id+Math.floor(g.turn/8))%4]});
 else if(choice===6&&id%3===1&&g.turn>6){
  const a=n.armies.find(v=>v.target===null&&v.troops>70);
  if(a){const next=g.world.regions[a.region].neighbors.find(v=>g.world.regions[v].owner!==id&&!hasPact(g,id,g.world.regions[v].owner,['trade','alliance','truce','peace']));
   if(next!==undefined)issue({type:'move',army:a.id,target:next});}
 }else if(choice===7&&n.gold>650&&n.armies.length<3)issue({type:'recruit',region:land[g.turn%land.length],amount:45});
}
function refreshTradeRoute(g:Game,t:Trade){
 const route=tradeRoute(g,t.buyer,t.seller,t.via);
 if(!route.length){
  t.blocked=t.route.find((id,i)=>!hasPact(g,t.buyer,g.world.regions[id].owner,['trade','passage','alliance'])||(i>0&&!openEdge(g,t.route[i-1],id)))??t.route[t.route.length-1];
 }else{t.route=route;t.blocked=null;}
}
function settleTrade(g:Game,t:Trade){
 let alliedGrain=0;
 refreshTradeRoute(g,t);
 if(t.blocked!==null){
  if(t.buyer===g.player||t.seller===g.player)g.report.push('商路中断于'+g.world.regions[t.blocked].name+'，本季未交割。');
 }else{
  const buyer=g.nations[t.buyer],seller=g.nations[t.seller],price=t.amount*2;
  if(buyer.gold>=price&&seller[t.resource]>=t.amount){
   buyer.gold-=price;seller.gold+=price;seller[t.resource]-=t.amount;buyer[t.resource]+=t.amount;
   const s=g.story;
   if(s&&!s.ended){
    if(s.id==='jiuchuan'&&s.chapter===2&&(g.player===t.buyer||g.player===t.seller))s.delivered++;
    if(s.id==='changping'&&g.player===t.buyer&&s.partner===t.seller&&t.resource==='grain')alliedGrain=t.amount;
   }
   if(t.buyer===g.player||t.seller===g.player)g.report.push('商队交割'+(t.resource==='grain'?'粮食':'物资')+t.amount+'，货款 '+price+' 金。');
  }else if(t.buyer===g.player||t.seller===g.player)g.report.push('商队未成交：买方货款或卖方库存不足。');
 }t.remaining--;return alliedGrain;
}
function armies(g:Game,id:number){
 const n=g.nations[id];
 for(const a of n.armies){
  if(a.troops<=0||a.target===null)continue;
  const target=a.target,owner=g.world.regions[target].owner;
  if(owner!==id&&hasPact(g,id,owner,['truce','peace','alliance'])){a.target=null;brief(g,id,'新订条约限制交战，军团驻留。');continue;}
  const route=march(g,id,a,target),need=ration(n,a),stores=armyStores(g,id,a.region);
  if(route.length<2||stores.stock<need){brief(g,id,'军团驻留：'+(route.length<2?'行军通路中断。':stores.local?'国都粮道中断，驻地缺粮。':'国库军粮不足。'));continue;}
  stores.draw(need);
  if(stores.local)brief(g,id,g.world.regions[a.region].name+'与国都粮道中断，本季从驻地粮仓取军粮 '+need+'。');
  const next=route[1],r=g.world.regions[next],prev=r.owner;
  if(next!==target||id===prev){a.region=next;if(next===target){a.target=null;a.defending=true;}continue;}
  const defense=g.nations[prev],guard=defense.armies.filter(b=>b.region===next&&b.troops>0);
  const power=a.troops*(1+0.05*(n.tech[2]+rolePower(n,'general',a.id))+0.02*n.budgets.army);
  const terrain=r.terrain==='山地'?1.22:r.terrain==='丘陵'?1.1:1;
  const opposition=(22+guard.reduce((s,b)=>s+b.troops*(b.defending?1.15:1)*(1+.04*rolePower(defense,'general',b.id)),0))*terrain*(.9+random(g)*.2);
  const won=power>=opposition, losses=Math.min(a.troops,Math.max(1,Math.ceil((won?.22:.48)*opposition)));
  a.troops-=losses;a.target=null;a.defending=true;
  if(won){
   a.region=next;r.owner=id;g.provinces[next].tax=-1;
   const retreat=r.neighbors.find(v=>g.world.regions[v].owner===prev);
   for(const b of guard){b.troops=retreat===undefined?0:Math.floor(b.troops*.56);if(retreat!==undefined)b.region=retreat;b.target=null;}
   for(const t of defense.talents)if(t.role==='governor'&&t.target===next){t.role='idle';t.target=-1;}
  }else for(const b of guard)b.troops=Math.max(0,b.troops-Math.ceil(power*.18/guard.length));
  n.relations[prev]=defense.relations[id]=Math.max(0,n.relations[prev]-15);
  if(id===g.player||prev===g.player)g.report.push(r.name+'之战：'+g.world.countries[id].name+(won?'取得控制，守军退却':'进攻受挫，退回原地')+'，攻方损失 '+losses+' 人，军粮消耗 '+need+'。');
 }
}
export function effectiveTax(g:Game,region:number){
 const r=g.world.regions[region],n=g.nations[r.owner],local=g.provinces[region].tax;
 return local>=0?local:(n.areaTaxes?.[r.macro]??n.tax);
}
function foodBudget(g:Game,region:number,n:Nation,funded:boolean){
 const p=g.provinces[region],r=g.world.regions[region],tax=effectiveTax(g,region);
 const intensity=p.disaster?Math.max(.12,1-(funded?n.budgets.water:0)*.08-(p.disaster.kind==='洪水'?p.buildings.levee*.19:0)-n.tech[1]*.035):0;
 const soil=r.terrain==='河谷'?1.18:r.terrain==='山地'?.9:1.04;
 const season=(g.turn-1)%4;
 const harvest=Math.floor(p.population/45*soil*[1.12,1.24,1.78,.37][season]*(1+.07*n.tech[0])*(1-(p.disaster?.kind==='旱灾'?.65:.25)*intensity));
 const foodTax=Math.floor(harvest*.055*tax),intake=Math.max(1,Math.ceil(p.population/48));
 return {harvest,foodTax,intake,balance:p.food+harvest-foodTax-intake,intensity,tax};
}
export function provinceFood(g:Game,region:number){
 const n=g.nations[g.world.regions[region].owner],b=n.budgets;
 return foodBudget(g,region,n,n.gold>=b.army+b.water+b.education);
}
function economy(g:Game,id:number,ids:number[]){
 const n=g.nations[id],b=n.budgets;let shortage=0,schools=0,totalTax=0,levy=0;
 if(!ids.length)return;
 const spent=Math.min(n.gold,b.army+b.water+b.education);n.gold-=spent;
 const funded=spent===b.army+b.water+b.education;
 for(const region of ids){
  const p=g.provinces[region],{balance:stock,tax,foodTax,intensity}=foodBudget(g,region,n,funded);
  p.food=Math.max(0,Math.min(stock,135+70*p.buildings.warehouse+8*n.tech[0]));
  const damaged=Math.ceil(intensity*(1-.1*rolePower(n,'governor',region))*p.population*.006);
  if(stock<0){shortage++;p.morale=Math.max(0,p.morale-6);p.population=Math.max(80,p.population+Math.floor(stock*.7)-damaged);}
  else{p.population=Math.max(80,Math.min(12000,p.population+(p.morale>40?Math.ceil(p.population*.0009):0)-damaged));p.morale=limit(p.morale+(tax>=3?-2:tax===0?2:1),0,100);}
  totalTax+=Math.floor(p.population*tax*(.0018+.000018*p.morale))+p.buildings.market*(1+n.tech[3]);levy+=foodTax;
  n.goods+=1+(p.buildings.market?1:0);schools+=p.buildings.school;
 }
 n.gold+=totalTax;n.grain+=levy;
 let upkeep=0,localSupply=0;
 for(const army of n.armies){
  const need=standingRation(army),stores=armyStores(g,id,army.region),paid=Math.min(need,stores.stock);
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
  g.report.push('国库税入 '+totalTax+' 金，征收 '+levy+' 粮，常备军粮耗 '+upkeep+(localSupply?'（其中驻地筹粮 '+localSupply+'）':'')+'。');
  if(shortage)g.report.push(shortage+' 区口粮不足，民心与人口下降。');
 }
}
function weather(g:Game){
 for(const f of g.forecast){const p=g.provinces[f.region];p.disaster={kind:f.kind,remaining:2};brief(g,g.world.regions[f.region].owner,g.world.regions[f.region].name+'发生'+f.kind+'，预计持续两季。');}
 g.forecast=[];
 const count=Math.ceil(g.provinces.length/50);
 for(let i=0;i<count;i++)if(random(g)<g.disasterRate*.47){
  const id=Math.floor(random(g)*g.provinces.length),kind=g.world.regions[id].port&&g.turn%4===2?'风暴':g.turn%4<2?'洪水':'旱灾';
  g.forecast.push({region:id,kind});brief(g,g.world.regions[id].owner,'下季预警：'+g.world.regions[id].name+'有'+kind+'风险。');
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
 if(g.story)return storyObjectives(g);
 if(g.mode==='score')return [{text:'限时国力评比',current:g.turn-1,target:200,regions:[]}];
 if(g.mode==='sandbox')return [];
 return [...victoryMeter(g),{text:'连续达标季度',current:g.streak,target:8,regions:[]}];
}
function evaluate(g:Game,alliedGrain:number){
 if(g.story&&!g.story.ended)advanceStory(g,alliedGrain);
 if(g.victory||g.story)return;
 if(g.mode==='score'&&g.turn>=200){
  const scores=g.nations.map((n,id)=>g.world.regions.reduce((s,r)=>s+(r.owner===id?g.provinces[r.id].population:0),0)+n.gold+n.grain+n.goods+n.tech.reduce((s,t)=>s+150*t,0));
  const rank=1+scores.filter(v=>v>scores[g.player]).length;g.victory='两百季国力评比：本国第 '+rank+' 名。';g.report.push(g.victory);
 }else if(g.mode==='unity'||g.mode==='trade'){
  g.streak=victoryMeter(g).every(x=>x.current>=x.target)?g.streak+1:0;
  if(g.streak>=8){g.victory=g.mode==='unity'?'统一胜利':'商贸胜利';g.report.push(g.victory+'，可以继续经营。');}
 }
}
export function endTurn(g:Game){
 g.report=[];g.offers=g.offers.filter(o=>o.expires>=g.turn);let lands=groupLand(g);weather(g);
 for(let id=0;id<g.nations.length;id++)if(id!==g.player)ai(g,id,lands[id]);
 let alliedGrain=0;
 for(const t of g.trades)alliedGrain+=settleTrade(g,t);
 g.trades=g.trades.filter(t=>t.remaining>0);
 for(let id=0;id<g.nations.length;id++)armies(g,id);
 lands=groupLand(g);
 for(let i=0;i<g.nations.length;i++){const n=g.nations[i];n.armies=n.armies.filter(a=>a.troops>0);
  for(const t of n.talents)if(t.role==='general'&&!n.armies.some(a=>a.id===t.target)){t.role='idle';t.target=-1;}
  economy(g,i,lands[i]);}
 evaluate(g,alliedGrain);
 for(const p of g.provinces)if(p.disaster&&--p.disaster.remaining<=0)p.disaster=null;
 for(const t of g.treaties)if(--t.remaining===0&&(t.a===g.player||t.b===g.player))g.report.push(treatyNames[t.kind]+'期满，可派使续约。');
 g.treaties=g.treaties.filter(t=>t.remaining>0);g.turn++;
 // The report describes the completed season; the map describes routes open for the player's next decision.
 for(const trade of g.trades)refreshTradeRoute(g,trade);
}
function groupLand(g:Game){const ids=g.nations.map(()=>[] as number[]);for(const r of g.world.regions)ids[r.owner].push(r.id);return ids;}
