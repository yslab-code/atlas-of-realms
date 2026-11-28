import {hasPact,seat,supplyRoute,type Game,type Objective} from './rules.js';

export type StoryId='tutorial'|'jiuchuan'|'changping'|'dingzu'|'duhai';
export interface Story {
 id:StoryId;adapted:boolean;chapter:number;deadline:number;ended:boolean;ending:string;
 landmarks:number[];partner:number;delivered:number;initialPopulation:number;chapters:string[];
}
export const storyTitles={tutorial:'石门粮道',jiuchuan:'九川春秋',changping:'长平前夜',dingzu:'鼎足山河',duhai:'渡海之约'};
const introductions:Record<StoryId,string>={
 tutorial:'丰仓有粮，石门关隔断了去往京畿的道路。向邻国争取通行，或派军团取得石门关。',
 jiuchuan:'第一章·断漕。京畿已断粮。打开标记粮埠，至少运抵两批粮食，再筹备跨境商路。',
 changping:'上党告急。请在十二季之内维持前线，争取第三国援助；也可让军团留守腹地，保全国力。',
 dingzu:'汉中军需牵动国内生计。可发展水利农政、结交东邻，也可取得前沿据点并积粮备边。',
 duhai:'通道中断，两地互赖。取得沿路通行或控制权，让三批救济粮抵达受援城市。'
};
const population=(g:Game)=>g.world.regions.reduce((s,r)=>s+(r.owner===g.player?g.provinces[r.id].population:0),0);
function nearby(g:Game,start:number){
 const walk=[start],seen=new Set(walk);
 for(let i=0;i<walk.length;i++)for(const v of g.world.regions[walk[i]].neighbors)if(!seen.has(v)){seen.add(v);walk.push(v);}
 return walk;
}
export function makeStory(g:Game,id:StoryId,adapted:boolean):Story{
 const capital=seat(g,g.player),w=g.world,around=nearby(g,capital);
 const foreigners=around.filter(v=>w.regions[v].owner!==g.player);
 const other=foreigners[0]??capital;
 const ally=id==='changping'&&!adapted&&w.countries.length>2?2:id==='dingzu'&&!adapted&&w.countries.length>2?2:w.regions[other].owner;
 const named=(name:string)=>around.find(v=>w.regions[v].name===name);
 const relevant=foreigners.filter(v=>w.regions[v].owner===w.regions[other].owner);
 const firstPort=relevant.find(v=>w.regions[v].port)??other;
 const secondPort=relevant.find(v=>v!==firstPort&&w.regions[v].port)??relevant.find(v=>v!==firstPort)??other;
 let marks=[capital,other,firstPort,secondPort];
 if(id==='tutorial')marks=[0,3,7,7];
 if(id==='changping')marks=[capital,(!adapted?named('长平'):undefined)??around.find(v=>v!==capital&&w.regions[v].owner===g.player)??capital,w.countries[ally].capital,other];
 if(id==='dingzu'){
  const border=around.find(v=>v!==capital&&w.regions[v].owner===g.player&&w.regions[v].neighbors.some(n=>w.regions[n].owner!==g.player));
  marks=[capital,(!adapted?named('汉中'):undefined)??border??capital,other,w.countries[ally].capital];
 }
 if(id==='duhai'){
  const donors=relevant.filter(v=>v!==other);
  marks=[capital,other,donors.find(v=>w.regions[v].port||w.regions[v].terrain==='河谷')??donors[0]??other,capital];
 }
 if((id==='changping'||id==='dingzu')&&!adapted){
  const names=id==='changping'?['赵胜','虞卿','廉颇']:['费祎','谯周','姜维'];
  g.nations[g.player].talents.forEach((t,i)=>{if(i<3)t.name=names[i];});
 }
 const story:Story={id,adapted,chapter:1,deadline:{tutorial:8,jiuchuan:8,changping:12,dingzu:16,duhai:12}[id],ended:false,ending:'',
  landmarks:marks,partner:ally,delivered:0,initialPopulation:population(g),chapters:[]};
 g.report.push((adapted?'架空改编 · ':'')+storyTitles[id]);
 if(adapted&&(id==='changping'||id==='dingzu'||id==='jiuchuan'||id==='tutorial')){
  const place=(i:number)=>w.regions[marks[i]].name;
  g.report.push(id==='changping'?place(1)+'的粮道承压。争取外援，或收缩驻防保存国力。':id==='dingzu'?place(1)+'需要补给。办学结盟以固本，或经营 '+place(2)+'。':place(0)+'断粮，须重开 '+place(2)+' 的粮道。');
 }else g.report.push(introductions[id]);
 if(['tutorial','jiuchuan','duhai'].includes(id))g.provinces[capital].food=4;
 if(id==='changping'){
  const n=g.nations[g.player];n.grain=165;n.armies[0].region=marks[1];
  g.provinces[marks[1]].food=16;
 }
 if(id==='dingzu')g.nations[g.player].grain=215;
 return story;
}
const val=(text:string,current:number,target:number,regions:number[]):Objective=>({text,current,target,regions});
function reachable(g:Game,from:number,to:number){return supplyRoute(g,g.player,from,to).length>0;}
function accessible(g:Game){const s=g.story!;return [...new Set(s.landmarks.slice(2,4))].filter(v=>reachable(g,s.landmarks[0],v));}
function goodRelations(g:Game){const p=g.player;return g.world.countries.filter(c=>c.id!==p&&hasPact(g,p,c.id,['alliance'])).length;}
export function storyObjectives(g:Game):Objective[]{
 const s=g.story;if(!s)return [];
 const [city,pass,source,second]=s.landmarks,n=g.nations[g.player],deadline='（第 '+s.deadline+' 季前）';
 if(s.ended)return [val(s.ending,1,1,s.landmarks)];
 if(s.id==='tutorial'||s.id==='duhai'){
  return [val('经'+g.world.regions[pass].name+'恢复 '+g.world.regions[city].name+' 至 '+g.world.regions[source].name+' 通路'+deadline,Number(reachable(g,city,pass)&&reachable(g,pass,source)),1,[city,pass,source]),
   val('运抵赈粮批次',s.delivered,s.id==='tutorial'?1:3,[source,city])];
 }
 if(s.id==='jiuchuan'){
  if(s.chapter===1)return [val('恢复粮埠'+deadline,accessible(g).length,new Set([source,second]).size,[source,second]),val('运抵救济粮',s.delivered,2,[city])];
  if(s.chapter===2)return [val('完成商队交割或控制关隘'+deadline,Number(s.delivered>0||g.world.regions[pass].owner===g.player),1,[city,pass]),
   val('国库备粮',n.grain,150,[city])];
  return [val('缔结流域同盟或控制标记关隘'+deadline,Number(goodRelations(g)>0||g.world.regions[pass].owner===g.player),1,[pass]),val('京畿民心',g.provinces[city].morale,55,[city])];
 }
 if(s.id==='changping'){
  return [val('守线：保有前线，与援国通商'+deadline,Number(g.world.regions[pass].owner===g.player&&hasPact(g,g.player,s.partner,['trade','alliance'])),1,[pass,source]),
   val('守线：援粮每季至少 8 单位实际运抵前线，累计两季',s.delivered,2,[source,city,pass]),val('保民：保全至少九成人口',population(g),Math.ceil(s.initialPopulation*.9),[city]),
   val('保民：军团留守国都',Number(n.armies.some(a=>a.region===city&&a.defending)),1,[city])];
 }
 const cultivated=n.tech[0]+n.tech[1]+g.provinces[city].buildings.school;
 return [val('安邦：农政、水利研究与都城学校合计'+deadline,cultivated,2,[city,pass]),
  val('安邦：取得东邻同盟',Number(hasPact(g,g.player,s.partner,['alliance'])),1,[second]),
  val('进取：控制前方据点',Number(g.world.regions[source].owner===g.player),1,[source]),val('进取：储备军粮',n.grain,260,[pass])];
}
function finish(g:Game,text:string){
 const s=g.story!;s.ended=true;s.ending=text;g.victory=text;g.report.push(text+'。可继续经营本局。');
}
export function advanceStory(g:Game,alliedGrain=0){
 const s=g.story!,n=g.nations[g.player],[city,pass,source]=s.landmarks;
 if(g.world.regions[city].owner!==g.player){finish(g,'失都：朝廷流离，故事结束');return;}
 if(s.id==='changping'&&alliedGrain>0){
  if(g.world.regions[pass].owner===g.player&&reachable(g,city,pass)){
   const sent=Math.min(alliedGrain,n.grain);
   n.grain-=sent;g.provinces[pass].food+=sent;
   if(sent>=8)s.delivered++;
   g.report.push('本季援粮 '+sent+' 运抵'+g.world.regions[pass].name+(sent<8?'，未满一季所需 8 单位。':'，前线接济记一季。'));
  }else g.report.push('援粮已入国库，通往'+g.world.regions[pass].name+'的粮道中断，本季未能送达。');
 }
 if(s.id==='tutorial'||s.id==='duhai'||(s.id==='jiuchuan'&&s.chapter===1)){
  const donor=s.id==='jiuchuan'?accessible(g)[0]:source;
  const open=donor!==undefined&&(s.id==='jiuchuan'||(reachable(g,city,pass)&&reachable(g,pass,source)));
  const origin=g.provinces[donor??source];
  const amount=open?Math.max(0,Math.min(origin.food,18)):0;
  if(amount>0){origin.food-=amount;g.provinces[city].food+=amount;s.delivered++;g.report.push(g.world.regions[donor??source].name+'送粮 '+amount+' 至'+g.world.regions[city].name+'。');}
  else {g.provinces[city].food=Math.max(0,g.provinces[city].food-18);g.report.push('粮运中断，'+g.world.regions[city].name+'动用本地储粮。');}
 }
 const criteria=storyObjectives(g),met=(i:number)=>criteria[i].current>=criteria[i].target;
 if(s.id==='jiuchuan'){
  if(storyObjectives(g).every(x=>x.current>=x.target)){
   if(s.chapter===3){finish(g,goodRelations(g)?'会盟：诸邦共治，流域同盟成立':'一统：关隘归政，流域一统');return;}
   const name=s.chapter===1?'断漕':'开关';s.chapters.push(name);s.chapter++;s.deadline=g.turn+12;s.delivered=0;
   g.report.push(name+'章完成。'+(s.chapter===2?'第二章·开关：安排商队交割，或控制关隘。':'第三章·会盟：缔结同盟或控制关隘，稳定京畿民心。'));
  }
 }else if(s.id==='changping'){
  if(met(0)&&met(1)){finish(g,'战场持守：外援接济；国家结局：'+(s.adapted?g.world.countries[g.player].name:'赵地')+'得以休养');return;}
  if(g.turn>=s.deadline&&met(2)&&met(3)){finish(g,'战场收缩：撤守都畿；国家结局：人口与主力得以保全');return;}
 }else if(s.id==='dingzu'){
  if(met(0)&&met(1)){finish(g,(s.adapted?'结盟固本':'联吴固本')+'：学政兴盛，盟国相援');return;}
  if(met(2)&&met(3)){finish(g,'粮足边定：前方据点纳入国境');return;}
 }else if(criteria.every(x=>x.current>=x.target)){finish(g,(g.world.regions[pass].owner===g.player?'据关转运':'缔约通粮')+'：救济粮如期抵达');return;}
 if(!s.ended&&g.turn>=s.deadline)finish(g,'期限已至：'+storyTitles[s.id]+'未能达成目标');
}
