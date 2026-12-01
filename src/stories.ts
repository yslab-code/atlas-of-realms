import {hasPact,recordSeasonEvent,seat,supplyRoute,tradeUnitPrice,downstreamRegion,provinceFood,type EndingOutcome,type Game,type Objective,type Trade} from './rules.js';
import {currentDecision,resolveDecision} from './council.js';
export type StoryId='tutorial'|'jiuchuan'|'changping'|'dingzu'|'duhai';
export interface Chronicle {
 frontlineTracked?:true;
 choices:Record<string,string>;volume:number;tradeTurn:number;tradeStreak:number;supplied:number;chapterStart:number;evacuated?:number;reliefTurn?:number;ch1TradeTurn?:number;ch1TradeGrain?:number;
}
type CompletedRoute = 'military'|'diplomatic';
export interface TutorialMetrics {
 completedTurn:number; deliveredGrain:number|null; battleLosses:number|null; supplyLosses:number|null;
 remainingTroops:number; gold:number; cityFood:number; relation:number;
}
export interface Story {
 id:StoryId;adapted:boolean;chapter:number;deadline:number;ended:boolean;ending:string;
 landmarks:number[];partner:number;delivered:number;initialPopulation:number;chapters:string[];chronicle?:Chronicle;
 tutorialTracking?:{deliveredGrain:number;battleLosses:number;supplyLosses:number};
 tutorialResult?:TutorialMetrics; tutorialOpening?:string; tutorialComparison?:Partial<Record<CompletedRoute,TutorialMetrics>>;
}
export const storyTitles={tutorial:'石门粮道',jiuchuan:'九川春秋',changping:'长平前夜',dingzu:'鼎足山河',duhai:'渡海之约'};
const population=(g:Game)=>g.world.regions.reduce((s,r)=>s+(r.owner===g.player?g.provinces[r.id].population:0),0);
const fresh=(s:Story,turn:number):Chronicle=>({choices:{},volume:0,tradeTurn:0,tradeStreak:0,supplied:0,chapterStart:turn});
export function chronicle(s:Story,turn:number){
 if(!s.chronicle){s.chronicle=fresh(s,turn);if(s.id!=='tutorial'&&!s.ended)s.deadline=Math.max(s.deadline,turn+12);}
 return s.chronicle;
}
function distances(g:Game,start:number,avoid=-1){
 const d=new Int16Array(g.provinces.length).fill(-1),q=[start];d[start]=0;
 for(let i=0;i<q.length;i++)for(const id of g.world.regions[q[i]].neighbors)if(id!==avoid&&d[id]===-1){d[id]=d[q[i]]+1;q.push(id);}
 return d;
}
// For each foreign border gate, remove it and measure the detour. A disconnected
// pair outranks a finite detour; otherwise select a gate on every shortest route.
function crossing(g:Game,capital:number):[number,number,number,number]{
 const w=g.world,homeDistances=distances(g,capital);
 let best=-Infinity,marks:[number,number,number,number]|undefined;
 const sea=new Set(w.seaLanes.flat());
 for(const gate of w.regions){
  if(gate.owner===g.player)continue;
  const homes=gate.neighbors.filter(i=>w.regions[i].owner===g.player);
  if(!homes.length)continue;
  const near=gate.neighbors.filter(i=>w.regions[i].owner===gate.owner);
  for(const home of homes){
   const detours=distances(g,home,gate.id);
   for(const source of near){
    if(source===home||detours[source]===1)continue;
    const extra=detours[source]<0?100:detours[source]-2;
    if(extra<=0)continue;
    const score=extra*50+(sea.has(gate.id)?22:gate.river?15:gate.terrain==='山地'?10:0)-homeDistances[home]*.05;
    if(score>best){best=score;marks=[home,gate.id,source,home];}
   }
  }
 }
 if(marks)return marks;
 // Where the grain exporter has a single province, the choke may sit inside a
 // third country. Search deeper into the graph before resorting to an actual border crossing.
 for(const gate of w.regions){
  if(gate.owner===g.player)continue;
  for(const home of gate.neighbors.filter(i=>w.regions[i].owner===g.player)){
   const direct=distances(g,home),avoiding=distances(g,home,gate.id);
   for(const source of w.regions){
    if(source.owner===g.player||direct[source.id]<2)continue;
    const gap=avoiding[source.id]<0?100:avoiding[source.id]-direct[source.id];
    if(gap<=0)continue;
    const score=gap*50+(sea.has(gate.id)?22:gate.river?15:gate.terrain==='山地'?10:0)-direct[source.id];
    if(score>best){best=score;marks=[home,gate.id,source.id,home];}
   }
  }
 }
 if(marks)return marks;
 // A complete graph has no internal obligatory node. Its frontier edge is still the sole
 // shortest link between these two distinct terminals, where the charter changes hands.
 const gate=w.regions.filter(r=>r.owner!==g.player&&r.neighbors.some(i=>w.regions[i].owner===g.player))
  .sort((a,b)=>Number(b.port||b.river)-Number(a.port||a.river)||homeDistances[a.id]-homeDistances[b.id])[0];
 const home=gate.neighbors.find(i=>w.regions[i].owner===g.player)!;
 return [home,gate.id,gate.id,home];
}
export function makeStory(g:Game,id:StoryId,adapted:boolean):Story{
 const capital=seat(g,g.player),w=g.world,d=distances(g,capital);
 const around=w.regions.slice().sort((a,b)=>d[a.id]-d[b.id]||a.id-b.id);
 const other=around.find(r=>r.owner!==g.player)!;
 const same=around.filter(r=>r.owner===other.owner);
 const named=(name:string)=>!adapted?w.regions.find(r=>r.name===name)?.id:undefined;
 let partner=(id==='changping'||id==='dingzu')&&!adapted?2:other.owner;
 let marks=[capital,other.id,other.id,(same.find(r=>r.id!==other.id&&r.port)??same[1]??other).id];
 if(id==='tutorial')marks=[0,3,7,7];
 if(id==='duhai'){marks=crossing(g,capital);partner=w.regions[marks[2]].owner;}
 if(id==='jiuchuan'){
  // Pick an actual upstream/downstream pair in the simulated network.
  let up=around.find(r=>downstreamRegion(g,r.id)===capital)??around.find(r=>r.owner===g.player&&downstreamRegion(g,r.id)>=0)??around.find(r=>downstreamRegion(g,r.id)>=0);
  if(!up){
   // The fictional original map has no sampled mountain source. Author its founding river
   // along actual adjacent land provinces; adapted small maps can use the same construction.
   const noSea=(a:number,b:number)=>!w.seaLanes.some(([u,v])=>(u===a&&v===b)||(u===b&&v===a));
   const near=w.regions[capital].neighbors.filter(i=>noSea(i,capital));
   const head=near.find(i=>w.regions[i].owner===g.player)??near[0];
   if(head!==undefined){
    up=w.regions[head];up.river=true;up.riverTo=capital;
    const lower=w.regions[capital];lower.river=true;lower.riverTo=-1;lower.terrain='河谷';
    (w.rivers??=[]).push([[up.x,up.y],[lower.x,lower.y]]);
   }
  }
  if(up){const down=downstreamRegion(g,up.id);marks.push(up.id,down);g.provinces[up.id].disaster={kind:'洪水',remaining:2};
    g.forecast.push({region:down,kind:'洪水',upstream:up.id});g.provinces[down].food=3;}

 }
 if(id==='changping'){
  marks=[capital,named('长平')??around.find(r=>r.id!==capital&&r.owner===g.player)?.id??capital,w.countries[partner].capital,other.id];
 }
 if(id==='dingzu'){
  const own=around.find(r=>r.owner===g.player&&r.neighbors.some(n=>w.regions[n].owner!==g.player));
  marks=[capital,named('汉中')??own?.id??capital,named('陈仓')??other.id,w.countries[partner].capital];
 }
 if((id==='changping'||id==='dingzu')&&!adapted){
  const names=id==='changping'?['赵胜','虞卿','廉颇']:['费祎','谯周','姜维'];
  const roles:['governor','scholar','general']=['governor','scholar','general'];
  const skills=[4,4,5],focuses:('civil'|'science'|'military')[]=['civil','science','military'];
  const frontId=marks[1];
  g.nations[g.player].talents.slice(0,3).forEach((t,i)=>{
   t.name=names[i];t.focus=focuses[i];t.skill=skills[i];t.role=roles[i];
   t.target=i===0?capital:i===2?0:-1;
  });
  const qinOrWei=g.nations[1].talents.slice(0,3);
  const foeNames=id==='changping'?['范雎','郑国','白起']:['司马师','陈泰','邓艾'];
  const foeCap=w.countries[1].capital;
  qinOrWei.forEach((t,i)=>{
   t.name=foeNames[i];t.focus=focuses[i];t.skill=[4,4,5][i];t.role=roles[i];
   t.target=i===0?foeCap:i===2?0:-1;
  });
  if(id==='dingzu'&&g.nations[2]){
   const wuCap=w.countries[2].capital;
   g.nations[2].talents.slice(0,3).forEach((t,i)=>{
    t.name=['诸葛恪','陆凯','陆抗'][i];t.focus=focuses[i];t.skill=[4,3,4][i];t.role=roles[i];
    t.target=i===0?wuCap:i===2?0:-1;
   });
  }
  if(frontId>=0)g.nations[g.player].armies[0].region=frontId;
 }
 if(id==='dingzu'&&!adapted){
  const treasury=[[270,145,110,90],[780,580,260,180],[470,340,180,120]];
  for(const [i,n] of g.nations.entries()){
   [n.gold,n.grain,n.goods,n.armies[0].troops]=treasury[i];
   for(const r of w.regions.filter(r=>r.owner===i))g.provinces[r.id].population=Math.round(g.provinces[r.id].population*[.84,1.22,1][i]);
  }
  g.nations[0].armies.push({id:g.nations[0].nextArmy++,region:capital,troops:65,target:null,defending:true});
  g.nations[2].armies.push({id:g.nations[2].nextArmy++,region:named('武昌')!,troops:58,target:null,defending:true});
  const weiFront=named('陈仓')!;g.nations[1].armies.push({id:g.nations[1].nextArmy++,region:weiFront,troops:82,target:null,defending:true});
  const dengAi=g.nations[1].talents.find(t=>t.name==='邓艾');if(dengAi)dengAi.target=1;
  const luKang=g.nations[2].talents.find(t=>t.name==='陆抗');if(luKang)luKang.target=1;
 }
 if(id==='dingzu'){const p=g.provinces[marks[1]];p.food=12;p.extraRations=18;g.nations[g.player].armies[0].region=marks[1];}
 if(id==='changping'){
  const n=g.nations[g.player];n.grain=165;n.armies[0].region=marks[1];n.armies[0].troops=135;
  const p=g.provinces[marks[1]];p.food=16;p.extraRations=12;
  if(!adapted){n.armies.push({id:n.nextArmy++,region:capital,troops:55,target:null,defending:true});const qin=g.nations[1];const front=w.regions[marks[1]].neighbors.find(i=>w.regions[i].owner===1)??named('野王')!;
    qin.armies[0].region=front;qin.armies[0].troops=135;qin.grain=410;}
 }
 if(['tutorial','jiuchuan','duhai'].includes(id))g.provinces[marks[0]].food=4;
 const story:Story={id,adapted,chapter:1,deadline:{tutorial:8,jiuchuan:14,changping:14,dingzu:20,duhai:14}[id],
  ended:false,ending:'',landmarks:marks,partner,delivered:0,initialPopulation:population(g),chapters:[]};
 story.chronicle=fresh(story,1);
 if(id==='changping'){story.chronicle.frontlineTracked=true;g.nations[g.player].armies[0].frontlineTroops=g.nations[g.player].armies[0].troops;}
 if(id==='tutorial')story.tutorialTracking={deliveredGrain:0,battleLosses:0,supplyLosses:0};
 const introductions={tutorial:'石门关隔断粮道。争取通行或派军取得关隘。',changping:'前线缺粮，援国观望。议定驻军与求援方略，或护送民户撤回都畿。',dingzu:'前线转运每季多耗十八份口粮。朝议正等候决定栈道运粮和盟国使节安排。',jiuchuan:'第一章·断漕。上游决口，下游将闭航。都城催粮，诸埠等待议定赈济。',duhai:'渡口商船停航。与粮商议价并打通咽喉，使两侧恢复往来。'};
 g.report.push((adapted?'架空改编 · ':'')+storyTitles[id],introductions[id]);return story;
}
export const storyDecision=currentDecision;
export const decideStory=resolveDecision;
export function activeStoryLandmarks(g:Game){
 const s=g.story;if(!s||s.ended)return [];
 if(s.id==='jiuchuan')return s.chapter===1?[s.landmarks[0],s.landmarks[1],s.landmarks[2],...s.landmarks.slice(4)]:[s.landmarks[0],s.landmarks[1]];
 return s.landmarks;
}
export function recordStoryTrade(g:Game,t:Trade){
 const s=g.story;if(!s||s.ended||s.id!=='jiuchuan')return;
 if(s.chapter===1&&t.buyer===g.player&&t.resource==='grain'){
  const c=chronicle(s,g.turn);
  if(c.ch1TradeTurn!==g.turn){c.ch1TradeTurn=g.turn;c.ch1TradeGrain=0;}
  c.ch1TradeGrain=(c.ch1TradeGrain??0)+t.amount;
  return;
 }
 if(s.chapter!==2)return;
 if(!((t.buyer===g.player&&t.seller===s.partner)||(t.seller===g.player&&t.buyer===s.partner))||!t.route.includes(s.landmarks[1]))return;
 const c=chronicle(s,g.turn);c.volume+=t.amount;
 if(c.tradeTurn!==g.turn){c.tradeStreak=c.tradeTurn===g.turn-1?c.tradeStreak+1:1;c.tradeTurn=g.turn;}
}
const val=(text:string,current:number,target:number,regions:number[]):Objective=>({text,current,target,regions});
function reachable(g:Game,from:number,to:number){return supplyRoute(g,g.player,from,to).length>0;}
function politicalRoute(g:Game,s:Story){
 const owner=g.world.regions[s.landmarks[1]].owner;
 return (owner===g.player||hasPact(g,g.player,owner,['trade','alliance','passage']));
}
function reliefSource(g:Game,s:Story,preferred:number){
 const minAmt=s.id==='tutorial'?1:12;
 const [city,gate]=s.landmarks;
 const reachableSource=(id:number)=>reachable(g,city,gate)&&reachable(g,gate,id);
 const provAvail=(id:number)=>s.id==='tutorial'?g.provinces[id].food:Math.max(0,g.provinces[id].food-10);
 if(provAvail(preferred)>=minAmt&&reachableSource(preferred))return {kind:'province' as const,id:preferred,owner:g.world.regions[preferred].owner,amount:Math.min(18,Math.floor(provAvail(preferred)))};
 const owner=g.world.regions[preferred].owner;
 const alt=g.world.regions.find(r=>r.owner===owner&&r.id!==city&&r.id!==gate&&provAvail(r.id)>=minAmt&&reachableSource(r.id));
 if(alt)return {kind:'province' as const,id:alt.id,owner,amount:Math.min(18,Math.floor(provAvail(alt.id)))};
 const cap=seat(g,owner);
 if(s.id!=='tutorial'&&cap>=0&&g.nations[owner].grain>=20+minAmt&&reachableSource(cap))
  return {kind:'treasury' as const,id:cap,owner,amount:Math.min(18,Math.floor(g.nations[owner].grain-20))};
 return {kind:'none' as const,id:preferred,owner,amount:Math.floor(provAvail(preferred))};
}
export interface TutorialDebrief {
 route:'military'|'diplomatic'|'failed'|'unknown';
 routeLabel:string; detail:string; altHint:string; comparisonLabel:string;
 metrics:TutorialMetrics|null;
 rows:{metric:string; actual:string; alt:string}[];
}

function tutorialRoute(s:Story):TutorialDebrief['route'] {
 if(s.ending.startsWith('据关转运'))return 'military';
 if(s.ending.startsWith('缔约通粮'))return 'diplomatic';
 if(s.ending.startsWith('期限已至')||s.ending.startsWith('失都'))return 'failed';
 return 'unknown';
}

export function inheritTutorialComparison(previous:Game,fresh:Game):void {
 const from=previous.story,to=fresh.story;
 if(from?.id!=='tutorial'||to?.id!=='tutorial'||previous.modified||fresh.modified||!from.tutorialOpening||
    from.tutorialOpening!==to.tutorialOpening||fresh.turn!==1||to.ended)return;
 const scores={...from.tutorialComparison};
 const route=tutorialRoute(from);
 if(from.ended&&(route==='military'||route==='diplomatic')&&from.tutorialResult) scores[route]={...from.tutorialResult};
 if(Object.keys(scores).length)to.tutorialComparison=scores;
}

function tutorialValues(m:TutorialMetrics,route:TutorialDebrief['route']):string[] {
 const method=route==='military'?'强攻夺关，':route==='diplomatic'&&m.battleLosses===0&&m.supplyLosses===0?'零损借道，':'';
 const amount=(value:number|null,unit:string)=>value===null?'未记录':value+' '+unit;
 return [
  method+'战损 '+amount(m.battleLosses,'人')+'，缺粮减员 '+amount(m.supplyLosses,'人')+'，余 '+m.remainingTroops+' 兵',
  '第 '+m.completedTurn+' 季，运抵 '+amount(m.deliveredGrain,'粮')+'；国库 '+m.gold+' 金，京畿存粮 '+m.cityFood,
  '关系 '+m.relation,
 ];
}

export function tutorialDebrief(g:Game):TutorialDebrief|null {
 const s=g.story;
 if(s?.id!=='tutorial'||!s.ended)return null;
 const route=tutorialRoute(s), m=s.tutorialResult??null;
 const routeLabel={military:'据关转运（武力夺关）',diplomatic:'缔约通粮（外交借道）',failed:'粮道未竟',unknown:'教学结案'}[route];
 const opposite=route==='military'?'diplomatic':route==='diplomatic'?'military':null;
 const altMetrics=opposite?s.tutorialComparison?.[opposite]:undefined;
 const altName=opposite==='diplomatic'?'外交借道':'武力夺关';
 const actual=m?tutorialValues(m,route):['旧档未记录','旧档未记录','旧档未记录'];
 const alt=altMetrics&&opposite?tutorialValues(altMetrics,opposite):['观察交锋损失与存留兵力','比较送粮用时、粮数及国库','观察结案时与石梁的关系'];
 const detail=m?'第 '+m.completedTurn+' 季结案，'+s.ending+'。':'旧存档保留了结局文字，结案时的数值没有记录。';
 const altHint=altMetrics?'对照数据来自同一开局最近一次成功通关。':
  route==='military'?'同图重试可签通行或通商约，比较两条路线的实际代价。':
  route==='diplomatic'?'同图重试可强攻夺关，比较两条路线的实际代价。':'可同图重试，通过外交借道或出兵夺关恢复粮道。';
 const labels=['动用兵力 / 损耗','季数、运粮与国库','石梁外交关系'];
 return {route,routeLabel,metrics:m,detail,altHint,comparisonLabel:altMetrics?altName+'实绩':'重试观察项',
  rows:labels.map((metric,i)=>({metric,actual:actual[i],alt:alt[i]}))};
}
export function storyObjectives(g:Game):Objective[]{
 const s=g.story;if(!s)return [];
 const [city,pass,source,second]=s.landmarks,n=g.nations[g.player],c=s.chronicle??fresh(s,g.turn);
 if(s.ended)return [val(s.ending,1,1,s.landmarks)];
 const gate=g.world.regions[pass].name,partner=g.world.countries[s.partner]?.name??'邻邦';
 if(s.id==='tutorial'||s.id==='duhai'){
  const src=s.id==='duhai'?reliefSource(g,s,source):null;
  const gap=src&&src.kind==='none'&&src.amount<12?'（当前产粮地余粮仅 '+src.amount+' / 12）':'';
  return [val('恢复经'+gate+'的粮道',Number(reachable(g,city,pass)&&reachable(g,pass,source)),1,[city,pass,source]),
   val((s.id==='tutorial'?'运抵赈粮批次':'按约从产粮地实际交付，每批至少12粮')+gap,s.delivered,s.id==='tutorial'?1:4,[source,city]),...(s.id==='duhai'?[val('议定后续领航人选',Number(!!c.choices.pilots),1,[pass])]:[])];
 }
 if(s.id==='jiuchuan'){
  if(s.chapter===1){
   const src=reliefSource(g,s,source);
   const gap=src.kind==='none'&&src.amount<12?'（当前余粮 '+src.amount+' / 12，可改用国仓或手动购粮）':'';
   return [val('救济抵达京畿，每季至少12粮'+gap,s.delivered,3,[source,city]),val('批复堤工与赈济奏折',Number(!!c.choices.breach),1,s.landmarks.slice(4))];
  }
  if(s.chapter===2)return [val('经'+gate+'与'+partner+'完成实际交割',c.volume,36,[pass]),val('连续交割的季度',c.tradeStreak,3,[pass]),val('议定关税',Number(!!c.choices.toll),1,[pass])];
  return [val('诸邦赴盟或取得争议关隘',Number((!!c.choices.congress&&hasPact(g,g.player,s.partner,['alliance']))||g.world.regions[pass].owner===g.player),1,[pass]),val('会盟议定后稳定京畿的季度',c.supplied,3,[city])];
 }
 if(s.id==='changping'){
  const frontTroops=n.armies.filter(a=>a.region===pass).reduce((sum,a)=>sum+a.troops,0);
  const capitalDefenders=n.armies.filter(a=>a.region===city&&a.defending).reduce((sum,a)=>sum+a.troops,0);
  const returned=n.armies.filter(a=>a.region===city&&a.defending).reduce((sum,a)=>sum+(a.frontlineTroops??0),0);
  return [val('守线：保有前线并与援国通商',Number(g.world.regions[pass].owner===g.player&&hasPact(g,g.player,s.partner,['trade','alliance'])),1,[pass,source]),
   val('守线：援粮每季至少8单位抵达前线',s.delivered,3,[source,city,pass]),val('保民：保全至少八成半人口',population(g),Math.ceil(s.initialPopulation*.85),[city]),
   val('保民：都城驻防中来自前线的兵员',returned,120,[pass,city]),
   val('保民：清空前线驻军（尚余'+frontTroops+'人）并在都城驻防120人',frontTroops===0?capitalDefenders:0,120,[pass,city]),
   val('保民：护送民户至都城',c.evacuated??0,120,[pass,city])];
 }
 return [val('固本：农政水利合计两级且都城建学',Math.min(2,n.tech[0]+n.tech[1])+Math.min(1,g.provinces[city].buildings.school),3,[city,pass]),
  val('固本：盟约维系且前线有粮达三季',g.world.regions[pass].owner===g.player&&hasPact(g,g.player,s.partner,['alliance'])&&c.choices.envoy?c.supplied:0,3,[pass,second]),
  val('进取：控制'+g.world.regions[source].name,Number(g.world.regions[source].owner===g.player),1,[source]),val('进取：积存军粮',n.grain,260,[pass])];
}
function finish(g:Game,text:string,outcome:EndingOutcome='victory'){
 const s=g.story!;
 if(s.id==='tutorial'){
  const n=g.nations[g.player],log=s.tutorialTracking;
  if(g.modified)delete s.tutorialComparison;
  s.tutorialResult={completedTurn:g.turn,deliveredGrain:log?.deliveredGrain??null,
   battleLosses:log?.battleLosses??null,supplyLosses:log?.supplyLosses??null,
   remainingTroops:n.armies.reduce((sum,a)=>sum+a.troops,0),gold:n.gold,
   cityFood:g.provinces[s.landmarks[0]].food,relation:n.relations[s.partner]};
  delete s.tutorialTracking;
 }
 s.ended=true;s.ending=text;g.victory=text;g.outcome=outcome;g.report.push(text+'。可继续经营本局。');
}
function reliefShipment(g:Game,s:Story,c:Chronicle){
 const [city,gate,source]=s.landmarks,nation=g.nations[g.player];
 if(s.id!=='tutorial' && !c.choices[s.id==='duhai'?'charter':'breach'])return;
 if(!reachable(g,city,gate)||!reachable(g,gate,source))return;
 const owner=g.world.regions[source].owner,foreign=owner!==g.player;
 if(foreign && !(hasPact(g,g.player,owner,['trade','alliance'])||(s.id==='duhai'&&owner===s.partner&&c.choices.charter&&politicalRoute(g,s))))return;
 const chosen=reliefSource(g,s,source);
 if(chosen.kind==='none'){g.report.push('产粮地与转运仓本季可供谷不足，船队停运。');return;}
 const freight=s.id==='tutorial'?0:c.choices.charter==='escort'?3:5;
 const payment=foreign?chosen.amount*tradeUnitPrice(g,g.player,owner,'grain'):0;
 if(nation.gold<payment+freight){g.report.push('国库无法支付本季粮款与转运费，船队停运。');return;}
 nation.gold-=payment+freight;if(foreign)g.nations[owner].gold+=payment;
 if(chosen.kind==='province')g.provinces[chosen.id].food-=chosen.amount;
 else g.nations[owner].grain-=chosen.amount;
 g.provinces[city].food+=chosen.amount;s.delivered++;c.reliefTurn=g.turn;
 const summary=g.world.regions[chosen.id].name+(chosen.kind==='treasury'?'国仓':'')+'送粮 '+chosen.amount+' 至'+g.world.regions[city].name+'，粮款 '+payment+' 金、运费 '+freight+' 金。';
 g.report.push(summary);
 if(s.id==='tutorial'){
  if(s.tutorialTracking)s.tutorialTracking.deliveredGrain+=chosen.amount;
  const route=[...supplyRoute(g,g.player,gate,chosen.id).reverse(),...supplyRoute(g,g.player,city,gate).reverse().slice(1)];
  recordSeasonEvent(g,{kind:'governance',subkind:'trade',actorNation:chosen.owner,targetNation:g.player,from:chosen.id,region:city,
   route,amount:chosen.amount,major:true,title:'赈粮抵达'+g.world.regions[city].name,summary,delta:'运抵 '+chosen.amount+' 粮'});
 }
}
export function advanceStory(g:Game,alliedGrain=0){
 const s=g.story!,n=g.nations[g.player],[city,pass]=s.landmarks,c=chronicle(s,g.turn);
 if(g.world.regions[g.world.countries[g.player].capital].owner!==g.player){finish(g,'失都：朝廷流离，故事结束','defeat');return;}
 if(s.id==='jiuchuan'&&s.chapter>=2&&seat(g,s.partner)<0){
  const gateOwner=g.world.regions[pass].owner;
  const fallback=gateOwner!==g.player&&seat(g,gateOwner)>=0?gateOwner:g.world.countries.find(x=>x.id!==g.player&&seat(g,x.id)>=0)?.id;
  if(fallback!==undefined){
   s.partner=fallback;g.report.push('原约伙伴国已灭，转与'+g.world.countries[fallback].name+'续接商路与会盟。');
  }else if(s.chapter===2){
   s.chapters.push('开关');s.chapter=3;s.deadline=g.turn+15;s.delivered=0;c.chapterStart=g.turn+1;
   g.report.push('域内诸邦已尽归合并，跳过开关直入第三章·会盟。');
  }
 }
 if(s.id==='changping'&&c.choices.evacuation==='escort'&&(c.evacuated??0)<120){
  const origin=g.world.regions[pass].owner===g.player?pass:g.world.regions.find(r=>r.owner===g.player&&r.id!==city&&r.neighbors.includes(city))?.id;
  if(origin!==undefined&&reachable(g,city,origin)&&n.grain>=6){
   const people=Math.max(0,Math.min(40,120-(c.evacuated??0),g.provinces[origin].population-80));
   if(people){n.grain-=6;g.provinces[origin].population-=people;g.provinces[city].population+=people;
    c.evacuated=(c.evacuated??0)+people;g.report.push('从'+g.world.regions[origin].name+'护送'+people+'名民户抵都，消耗6粮。');}
   else g.report.push('本季未能迁民：起点须保留80名居民。');
  }else if(n.grain<6)g.report.push('本季未能迁民：护送需6粮，国仓仅余'+n.grain+'。');
  else g.report.push('本季未能迁民：没有连通都城的本国迁出地。');
 }
 if(s.id==='changping'&&alliedGrain>0){
  if(g.world.regions[pass].owner===g.player&&reachable(g,city,pass)){
   const sent=Math.min(alliedGrain,n.grain);n.grain-=sent;g.provinces[pass].food+=sent;
   if(sent>=8)s.delivered++;g.report.push('本季援粮 '+sent+' 运抵'+g.world.regions[pass].name+'。');
  }else {
   const cause=g.world.regions[pass].owner!==g.player?'前线城池已易主':g.provinces[pass].disaster?.kind==='洪水'?'前线洪水封路':'都城至前线粮道中断';
   g.report.push('本季购入援粮 '+alliedGrain+' 已入国库，'+cause+'，本季未能送达。');
  }
 }
 if(s.id==='tutorial'||s.id==='duhai'||(s.id==='jiuchuan'&&s.chapter===1))reliefShipment(g,s,c);
 if(s.id==='jiuchuan'&&s.chapter===1&&c.reliefTurn!==g.turn&&c.ch1TradeTurn===g.turn&&(c.ch1TradeGrain??0)>=12&&reachable(g,city,pass)&&n.grain>=12){
  n.grain-=12;g.provinces[city].food+=12;s.delivered++;c.reliefTurn=g.turn;
  g.report.push('商约购粮转运 12 粮至'+g.world.regions[city].name+'，计入救济批次。');
 }
 if(s.id==='dingzu'&&c.choices.transport&&c.choices.envoy&&g.world.regions[pass].owner===g.player&&hasPact(g,g.player,s.partner,['alliance'])&&provinceFood(g,pass).balance>=0)c.supplied++;
 if(s.id==='jiuchuan'&&s.chapter===3&&c.choices.congress&&g.provinces[city].morale>=55)c.supplied++;
 if(s.id==='jiuchuan'&&s.chapter===2&&c.tradeTurn<g.turn)c.tradeStreak=0;
 const goals=storyObjectives(g),met=(i:number)=>goals[i].current>=goals[i].target;
 if(s.id==='jiuchuan'&&goals.every((_,i)=>met(i))){
  if(s.chapter===3){finish(g,g.world.regions[pass].owner===g.player?'一统：关隘归政，流域一统':'会盟：诸邦共治，流域同盟成立');return;}
  s.chapters.push(s.chapter===1?'断漕':'开关');s.chapter++;s.deadline=g.turn+15;s.delivered=0;c.chapterStart=g.turn+1;
  g.report.push(s.chapter===2?'第二章·开关。商队要求连续三季经指定关隘交割，共计三十六单位。':'第三章·会盟。前章的通商、毁约与用兵，决定诸侯如何赴会。');
 }else if(s.id==='changping'){
  if(c.choices.command&&c.choices.aid&&met(0)&&met(1)){finish(g,'战场持守：外援接济；国家结局：前线军民得以休养');return;}
  if(met(2)&&met(3)&&met(4)&&met(5)){finish(g,'战场收缩：撤守都畿；国家结局：迁回户籍与主力得以保全');return;}
 }else if(s.id==='dingzu'){
  if(met(0)&&met(1)){finish(g,(s.adapted?'结盟固本':'联吴固本')+'：前线得粮，盟使归国，学政兴盛');return;}
  if(c.choices.transport&&met(2)&&met(3)){finish(g,'粮足边定：前方据点纳入国境');return;}
 }else if((s.id==='tutorial'||s.id==='duhai')&&goals.every((_,i)=>met(i))){
  finish(g,(g.world.regions[pass].owner===g.player?'据关转运':'缔约通粮')+'：救济粮如期抵达');return;
 }
 if(!s.ended&&g.turn>=s.deadline){
  let ending='期限已至：'+storyTitles[s.id]+'未能达成目标';
  if(s.id==='changping'){
   const missing=goals.filter(goal=>goal.current<goal.target).map(goal=>goal.text+' '+goal.current+'/'+goal.target);
   if(!c.choices.command)missing.push('尚未议定驻军方略');
   if(!c.choices.aid)missing.push('尚未议定援粮条件');
   if(missing.length)ending+='。两条路线尚缺的条件：'+missing.join('；');
  }
  finish(g,ending,'defeat');
 }
}
