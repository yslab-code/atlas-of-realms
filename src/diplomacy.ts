import {evacuateStrandedArmies, hasPact, seat, supplyRoute, treatyNames, type Game, type Nation, type Action, type Pact, type Result} from './rules.js';

export interface War {a:number;b:number;since:number}
type Bilateral = {a:number;b:number};
const pair=(p:Bilateral,a:number,b:number)=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a);
const clamp=(value:number)=>Math.max(0,Math.min(100,value));
const rejected=(message:string):Result=>({ok:false,message});
const accepted=(message:string):Result=>({ok:true,message});
const armySize=(n:Nation)=>n.armies.reduce((sum,a)=>sum+a.troops,0);
export function reputation(n:Nation){return n.reputation??60;}
export function atWar(g:Game,a:number,b:number){return (g.wars??[]).some(w=>pair(w,a,b));}
export function personality(g:Game,id:number):'扩张'|'商贸'|'守成'{
  const scenario=g.world.options.scenario;
  if(id===1&&(scenario==='sanguo'||scenario==='changping'))return '扩张';
  const hash=Math.imul(id+1,2654435761)^g.world.seed;
  return (['扩张','商贸','守成'] as const)[(hash>>>0)%3];
}
export function traitDescription(g:Game,id:number){
  const p=personality(g,id);
  if(p==='扩张')return '尚武（征募物资减两成，战力 +3%）';
  if(p==='商贸')return '通商（商约运量 +15，市场每级税入 +1 金）';
  return '农本（各省仓容 +15，基础收成 +4%）';
}
export function diplomaticStatus(g:Game,a:number,b:number){
  if(hasPact(g,a,b,['truce']))return '停战';
  if(atWar(g,a,b))return '交战';
  if(hasPact(g,a,b,['alliance']))return '同盟';
  if(hasPact(g,a,b,['trade']))return '通商';
  if(hasPact(g,a,b,['passage']))return '通行';
  return hasPact(g,a,b,['peace'])?'和约期':'中立';
}
export function initializeDiplomacy(g:Game){
  g.wars=[];
  for(let a=0;a<g.nations.length;a++)for(let b=0;b<a;b++){
    const value=34+((Math.imul(a+1,73856093)^Math.imul(b+1,19349663)^g.world.seed)>>>0)%17;
    g.nations[a].relations[b]=g.nations[b].relations[a]=value;
  }
  if(g.story?.adapted)return;
  const scenario=g.world.options.scenario;
  if(scenario!=='changping'&&scenario!=='sanguo')return;
  const set=(a:number,b:number,value:number)=>{g.nations[a].relations[b]=g.nations[b].relations[a]=value;};
  set(0,1,8);g.wars.push({a:0,b:1,since:1});
  if(scenario==='sanguo'){
    set(0,2,76);g.treaties.push({a:0,b:2,kind:'alliance',remaining:24});
  }else{set(0,2,19);set(0,4,19);}
}
function renege(g:Game,actor:number,partner:number){
  const n=g.nations[actor];
  const allied=hasPact(g,actor,partner,['alliance','truce','peace']);
  const penalty=allied?22:10;
  n.reputation=clamp(reputation(n)-penalty);
  for(let i=0;i<g.nations.length;i++)if(i!==actor){
    const loss=i===partner?penalty:Math.ceil(penalty/3);
    n.relations[i]=g.nations[i].relations[actor]=clamp(n.relations[i]-loss);
  }
  g.treaties=g.treaties.filter(t=>!pair(t,actor,partner));
}
type DiplomaticOrder=Extract<Action,{type:'treaty'|'declare'|'breakPact'|'gift'}>;
export function negotiate(g:Game,a:DiplomaticOrder,actor:number,apply:boolean,consent=false):Result{
  const partner=a.partner,n=g.nations[actor],other=g.nations[partner];
  if(!Number.isInteger(partner)||actor===partner||!other||seat(g,partner)<0||seat(g,actor)<0)return rejected('请选择仍有领土的外国');
  const contracts=g.treaties.filter(t=>pair(t,actor,partner));
  const war=g.wars?.find(w=>pair(w,actor,partner));
  const relation=n.relations[partner],country=g.world.countries[partner].name;
  if(a.type==='gift'){
    if(war)return rejected('双方交战中，无法遣使修好');
    if(!['gold','goods'].includes(a.resource)||!Number.isSafeInteger(a.amount)||a.amount<20||a.amount>60)return rejected('修好赠礼须为 20 至 60 单位金钱或物资');
    const readyAt=n.giftCooldowns?.[partner]??0;
    if(readyAt>g.turn)return rejected('近期已向'+country+'致礼，须待第 '+readyAt+' 季后方可再修好');
    if(n[a.resource]<a.amount)return rejected('国库'+(a.resource==='gold'?'金钱':'物资')+'不足 '+a.amount);
    const gain=relation>=80?0:Math.min(80-relation,Math.max(2,Math.min(16,Math.floor(a.amount/4)-Math.max(0,Math.floor((relation-45)/10)))));
    if(apply){
      n[a.resource]-=a.amount;other[a.resource]+=a.amount;
      n.relations[partner]=other.relations[actor]=clamp(relation+gain);
      (n.giftCooldowns??={})[partner]=g.turn+4;
      if(actor===g.player||partner===g.player)g.report.push(g.world.countries[actor].name+'遣使赠'+country+a.amount+(a.resource==='gold'?'金':'物资')+'，关系'+(gain?' +'+gain:'已达上限')+'。');
    }
    return accepted('赠'+country+a.amount+(a.resource==='gold'?'金':'物资')+'，关系 '+(gain?'+'+gain:'不变')+'（当前 '+relation+' → '+clamp(relation+gain)+'），冷却 4 季');
  }
  if(a.type==='breakPact'||a.type==='declare'){
    if(a.type==='declare'&&war&&!hasPact(g,actor,partner,['truce']))return rejected('双方已经交战');
    if(a.type==='breakPact'&&!contracts.length)return rejected('双方没有可解除的条约');
    const penalty=contracts.some(p=>['alliance','peace','truce'].includes(p.kind))?22:10;
    const cost=contracts.length?'；撕毁现约，信誉 −'+penalty+'，各国关系下降':'';
    if(apply){
      if(contracts.length)renege(g,actor,partner);
      if(a.type==='declare'){
        if(!war)(g.wars??=[]).push({a:actor,b:partner,since:g.turn});
        n.relations[partner]=other.relations[actor]=Math.min(12,n.relations[partner]);
      }
      g.offers=g.offers.filter(o=>!(o.from===actor&&o.action.partner===partner||o.from===partner&&o.action.partner===actor));
      evacuateStrandedArmies(g,actor,partner);
      if(actor===g.player||partner===g.player)g.report.push(g.world.countries[actor].name+(a.type==='declare'?'向':'解除与')+country+(a.type==='declare'?'宣战':'的条约')+cost+'。');
    }
    return accepted((a.type==='declare'?'向'+country+'宣战':'解除与'+country+'的条约')+cost);
  }
  if(a.type!=='treaty'||!Object.prototype.hasOwnProperty.call(treatyNames,a.kind))return rejected('未知提案');
  const settlement=a.kind==='peace'||a.kind==='truce';
  const indemnity=a.indemnity??0,cede=a.cede;
  if(!Number.isSafeInteger(indemnity)||indemnity<0||indemnity>999999999)return rejected('赔款须为非负整数');
  if((indemnity||cede!==undefined)&&a.kind!=='peace')return rejected('仅和谈可附赔款或割地');
  if(cede!==undefined&&(!Number.isInteger(cede)||g.world.regions[cede]?.owner!==actor||cede===seat(g,actor)||
      !g.world.regions[cede].neighbors.some(v=>g.world.regions[v].owner===partner)))return rejected('只能割让与对方接壤的本国非首府省区');
  if(settlement&&!war)return rejected('双方未交战，无须停战或和谈');
  if(!settlement&&war)return rejected('双方处于战争状态，须先议和');
  const old=contracts.find(t=>t.kind===a.kind);
  if(old&&old.remaining>4)return rejected('同类条约尚余 '+old.remaining+' 季');
  if(n.gold<12+indemnity)return rejected('使团与赔款共需 '+(12+indemnity)+' 金');
  const trust=reputation(n);
  const threshold={truce:35,peace:47,passage:33,trade:30,alliance:62}[a.kind];
  const influence=settlement?Math.min(25,Math.floor(13*armySize(n)/Math.max(30,armySize(other))))+
    Math.min(24,(g.turn-war!.since)*2)+Math.min(24,Math.floor(indemnity/4))+(cede!==undefined?22:0):0;
  const styleBonus=old&&other.leader?.style==='守诺'?5:0;
  const score=relation+influence+styleBonus-Math.max(0,Math.ceil((60-trust)/2));
  if(!consent&&score<threshold)return rejected(country+'拒绝'+treatyNames[a.kind]+'：关系 '+relation+'、信誉 '+trust+
    (settlement?'、兵势与议和条件 +'+influence:'')+'，综合 '+score+'，需 '+threshold);
  const duration=a.kind==='truce'?4:a.kind==='peace'?8:a.kind==='alliance'?20:12;
  if(apply){
    n.gold-=12+indemnity;other.gold+=indemnity;
    if(a.kind==='peace'){
      g.wars=g.wars!.filter(w=>!pair(w,actor,partner));
      g.treaties=g.treaties.filter(t=>!pair(t,actor,partner)||t.kind!=='truce');
      n.relations[partner]=other.relations[actor]=Math.max(relation,Math.min(26,relation+12));
      if(cede!==undefined){
        const r=g.world.regions[cede];r.owner=partner;g.provinces[cede].tax=-1;
        const home=seat(g,actor);
        for(const army of n.armies)if(army.region===cede){army.region=home;army.target=null;army.defending=true;}
        for(const t of n.talents)if(t.role==='governor'&&t.target===cede){t.role='idle';t.target=-1;}
      }
    }
    if(old)old.remaining=duration;else g.treaties.push({a:actor,b:partner,kind:a.kind,remaining:duration});
    for(const [from,to] of [[actor,partner],[partner,actor]]){
      for(const army of g.nations[from].armies)if(army.target!==null&&g.world.regions[army.target].owner===to){
        army.target=null;army.defending=true;
      }
    }
  }
  const terms=(indemnity?'，赔款 '+indemnity+' 金':'')+(cede!==undefined?'，割让'+g.world.regions[cede].name:'');
  return accepted(country+'接受'+treatyNames[a.kind]+duration+'季，派遣使团 12 金'+terms+(a.kind==='truce'?'；期满恢复交战':a.kind==='peace'?'；结束战争':'；履约逐季积累关系'));
}
export function honorTreaties(g:Game){
  const honored=new Set<number>();
  for(const t of g.treaties){
    if(t.kind==='truce')continue;
    const key=Math.min(t.a,t.b)*g.nations.length+Math.max(t.a,t.b);
    if(honored.has(key))continue;
    honored.add(key);
    const a=g.nations[t.a],b=g.nations[t.b],current=a.relations[t.b];
    const commonFoe=t.kind==='alliance'&&(g.wars??[]).some(w=>(w.a===t.a||w.b===t.a)&&atWar(g,t.b,w.a===t.a?w.b:w.a));
    const cap=commonFoe?92:88,step=commonFoe?3:2;
    const value=current<cap?Math.min(cap,current+step):current;
    a.relations[t.b]=b.relations[t.a]=value;
  }
  if(g.turn%8===0)for(let i=0;i<g.nations.length;i++)if(g.treaties.some(t=>t.a===i||t.b===i)){
    const n=g.nations[i];n.reputation=Math.min(85,reputation(n)+1);
  }
}

export interface DiplomacyAnalysis{
  willing:boolean;
  score:number;
  threshold:number;
  status:string;
  summary:string;
  factors:string[];
  routeHint?:string;
}

export function analyzeDiplomacy(g:Game,actor:number,partner:number,kind:Pact,targetRegion?:number):DiplomacyAnalysis{
  const n=g.nations[actor],other=g.nations[partner],status=diplomaticStatus(g,actor,partner);
  const threshold={truce:35,peace:47,passage:33,trade:30,alliance:62}[kind];
  if(!n||!other||actor===partner)return {willing:false,score:0,threshold,status,summary:'对象无效',factors:[]};
  const relation=n.relations[partner],trust=reputation(n),war=g.wars?.find(w=>pair(w,actor,partner));
  const contracts=g.treaties.filter(t=>pair(t,actor,partner));
  const old=contracts.find(t=>t.kind===kind);
  const settlement=kind==='peace'||kind==='truce';
  const factors:string[]=[`当前关系 ${relation}`,`本国信誉 ${trust}`];
  let routeHint:string|undefined;
  if(targetRegion!==undefined&&g.world.regions[targetRegion]){
    const rName=g.world.regions[targetRegion].name;
    if(kind==='passage'){
      const cap=seat(g,actor);
      const already=cap>=0&&supplyRoute(g,actor,cap,targetRegion).length>0;
      if(!already)routeHint=`取得通行后可经${g.world.countries[partner].name}境调兵或通粮往${rName}`;
    }else if(kind==='trade'){
      routeHint=`通商后可经${g.world.countries[partner].name}境开办粮物贸易（不自动包含军团借道）`;
    }
  }
  if(settlement&&!war){
    return {willing:false,score:relation,threshold,status,summary:'双方并未交战，无须'+treatyNames[kind],factors,routeHint};
  }
  if(!settlement&&war){
    return {willing:false,score:relation,threshold,status,summary:'双方正在交战，须先停战或和谈',factors,routeHint};
  }
  if(old&&old.remaining>4){
    return {willing:true,score:relation,threshold,status,summary:`现约尚余 ${old.remaining} 季，无须重签`,factors,routeHint};
  }
  const influence=settlement?Math.min(25,Math.floor(13*armySize(n)/Math.max(30,armySize(other))))+Math.min(24,(g.turn-war!.since)*2):0;
  if(settlement)factors.push(`兵势与战期修正 +${influence}`);
  const trustPenalty=Math.max(0,Math.ceil((60-trust)/2));
  if(trustPenalty>0)factors.push(`信誉折减 −${trustPenalty}`);
  const styleBonus=old&&other.leader?.style==='守诺'?5:0;
  if(styleBonus>0)factors.push(`对方守诺续约 +${styleBonus}`);
  const score=relation+influence+styleBonus-trustPenalty;
  const willing=score>=threshold;
  const consequence=kind==='truce'?'（停战 4 季后恢复交战）':kind==='peace'?'（结束战争，和约保护 8 季）':kind==='passage'?'（准许过境行军与调粮 12 季）':kind==='trade'?'（准许互市并开放商路 12 季）':'（同盟 20 季，共同御敌并开放通行通商）';
  const summary=willing
    ?`当前愿签${treatyNames[kind]}${consequence}（综合 ${score} ≥ ${threshold}）`
    :`当前拒绝${treatyNames[kind]}：综合 ${score}，尚差 ${threshold-score}（可先遣使赠礼修好或调整条件）`;
  return {willing,score,threshold,status,summary,factors,routeHint};
}
