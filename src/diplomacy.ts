import {evacuateStrandedArmies, hasPact, recordSeasonEvent, seat, supplyRoute, treatyNames, type Game, type Nation, type Action, type Pact, type Result} from './rules.js';
import { leaderIntentSummary } from './leaders.js';

export type WarGoal = 'border' | 'trade' | 'containment' | 'conquest';
export interface War {a:number;b:number;since:number;goal?:WarGoal;capturedA?:number;capturedB?:number}
type Bilateral = {a:number;b:number};
const pair=(p:Bilateral,a:number,b:number)=>(p.a===a&&p.b===b)||(p.a===b&&p.b===a);
const clamp=(value:number)=>Math.max(0,Math.min(100,value));
const rejected=(message:string):Result=>({ok:false,message});
const accepted=(message:string):Result=>({ok:true,message});
const armySize=(n:Nation)=>n.armies.reduce((sum,a)=>sum+a.troops,0);
export function reputation(n:Nation){return n.reputation??60;}
export function atWar(g:Game,a:number,b:number){return (g.wars??[]).some(w=>pair(w,a,b));}
export function recordWarCapture(g:Game,attacker:number,defender:number){
 const w=(g.wars??[]).find(x=>pair(x,attacker,defender));
 if(!w)return;
 if(w.a===attacker)w.capturedA=(w.capturedA??0)+1;
 else w.capturedB=(w.capturedB??0)+1;
}
export function warScore(g:Game,actor:number,partner:number){
 const recent=(g.warBattles??[]).filter(b=>b.turn>=g.turn-8&&pair(b,actor,partner));
 let pts=0;
 for(const b of recent)pts+=b.winner===actor?8:-8;
 const war=(g.wars??[]).find(w=>pair(w,actor,partner));
 if(war){
  const mine=war.a===actor?(war.capturedA??0):(war.capturedB??0);
  const theirs=war.a===actor?(war.capturedB??0):(war.capturedA??0);
  pts+=(mine-theirs)*10;
 }
 const n=g.nations[actor],other=g.nations[partner];
 if(n&&other){
  const diff=armySize(n)-armySize(other);
  const ratio=Math.max(-18,Math.min(18,Math.round(diff/Math.max(40,armySize(other))*18)));
  pts+=ratio+(other.shortage?8:0)-(n.shortage?8:0);
 }
 return Math.max(-100,Math.min(100,pts));
}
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
export function embassyContactBonus(g:Game,actor:number,partner:number):number{
  for(const r of g.world.regions){
    if(r.owner!==actor||(g.provinces[r.id]?.buildings?.embassy??0)<1)continue;
    if(r.neighbors.some(v=>g.world.regions[v]?.owner===partner))return 4;
  }
  return 0;
}
export function coalitionTargets(g:Game,actor:number){
  const counts=new Int32Array(g.nations.length);
  for(const r of g.world.regions)if(r.owner>=0&&r.owner<counts.length)counts[r.owner]++;
  const capCount=Math.ceil(g.world.regions.length*0.4);
  const res:{nation:number;name:string;captures:number;land:number}[]=[];
  for(let nid=0;nid<g.nations.length;nid++){
    if(nid===actor||seat(g,nid)<0||hasPact(g,actor,nid,['alliance','vassal']))continue;
    const captures=(g.recentCaptures??[]).filter(c=>c.nation===nid&&c.turn>=g.turn-8).length;
    if(captures>=3||counts[nid]>=capCount){
      res.push({nation:nid,name:g.world.countries[nid].name,captures,land:counts[nid]});
    }
  }
  return res;
}
export function diplomaticStatus(g:Game,a:number,b:number){
  if(hasPact(g,a,b,['truce']))return '停战';
  if(atWar(g,a,b))return '交战';
  const vas=g.treaties.find(t=>t.kind==='vassal'&&pair(t,a,b));
  if(vas)return (vas.lord??vas.a)===b?'宗主':'附庸';
  if(hasPact(g,a,b,['alliance']))return '同盟';
  if(hasPact(g,a,b,['coalition']))return '合纵';
  if(hasPact(g,a,b,['marriage']))return '和亲';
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
  const major=g.treaties.some(t=>pair(t,actor,partner)&&['alliance','truce','peace','marriage','coalition','vassal'].includes(t.kind));
  const penalty=major?22:10;
  n.reputation=clamp(reputation(n)-penalty);
  for(let i=0;i<g.nations.length;i++)if(i!==actor){
    const loss=i===partner?penalty:Math.ceil(penalty/3);
    n.relations[i]=g.nations[i].relations[actor]=clamp(n.relations[i]-loss);
  }
  g.treaties=g.treaties.filter(t=>!pair(t,actor,partner));
}
type DiplomaticOrder=Extract<Action,{type:'treaty'|'declare'|'breakPact'|'dissolveAlliance'|'ultimatum'|'gift'}>;
export function negotiate(g:Game,a:DiplomaticOrder,actor:number,apply:boolean,consent=false,callAllies=true):Result{
  const partner=a.partner,n=g.nations[actor],other=g.nations[partner];
  if(!Number.isInteger(partner)||actor===partner||!other||seat(g,partner)<0||seat(g,actor)<0)return rejected('请选择仍有领土的外国');
  const contracts=g.treaties.filter(t=>pair(t,actor,partner));
  const war=g.wars?.find(w=>pair(w,actor,partner));
  const relation=n.relations[partner],country=g.world.countries[partner].name;
  if(a.type==='ultimatum'){
    if(war)return rejected('双方已处交战，请以胜负或和谈解决');
    if(hasPact(g,actor,partner,['alliance','marriage','peace','truce','vassal']))return rejected(`与${country}尚有重要和盟约定，不可施压`);
    const readyAt=n.ultimatumCooldowns?.[partner]??0;
    if(readyAt>g.turn)return rejected(`近期已向${country}通牒，须待第 ${readyAt} 季后方可再行施压`);
    if(n.gold<20)return rejected('递交最后通牒需使节费用 20 金');
    const reqTroops=Math.max(80,Math.ceil(armySize(other)*1.8));
    if(armySize(n)<reqTroops)return rejected(`陈兵施压须我军总兵力 ≥ ${reqTroops}（对方 1.8 倍）`);
    if(a.region!==undefined){
      const tr=g.world.regions[a.region];
      if(!tr||tr.owner!==partner||a.region===seat(g,partner)||a.region===g.world.countries[partner].capital||!tr.neighbors.some(v=>g.world.regions[v].owner===actor)){
        return rejected('强索城池须选择接壤且属对方非首府省区');
      }
    }else if(g.treaties.some(t=>t.kind==='vassal'&&(t.a===partner||t.b===partner))){
      return rejected(`${country}已有宗主或附庸约定`);
    }
    const ratioPts=Math.min(48,Math.floor((armySize(n)/Math.max(30,armySize(other))-1)*26));
    const score=ratioPts+Math.floor(relation*0.4)+Math.floor((reputation(n)-40)*0.3);
    const threshold=a.region!==undefined?65:80;
    const acceptedForce=consent||score>=threshold;
    if(apply){
      n.gold-=20;
      (n.ultimatumCooldowns??={})[partner]=g.turn+8;
      n.reputation=clamp(reputation(n)-6);
      if(acceptedForce){
        if(a.region!==undefined){
          const tr=g.world.regions[a.region];
          tr.owner=actor;g.provinces[a.region].tax=-1;g.provinces[a.region].retainedTax=false;
          delete g.provinces[a.region].cityUpgrade;
          const pHome=seat(g,partner);
          for(const b of other.armies)if(b.region===a.region){b.region=pHome;b.target=null;delete b.sieging;b.defending=true;}
          for(const t of other.talents)if(t.role==='governor'&&t.target===a.region){t.role='idle';t.target=-1;}
          n.relations[partner]=other.relations[actor]=clamp(relation-20);
          if(actor===g.player||partner===g.player)g.report.push(`兵临城下：${country}畏威让出${tr.name}。`);
        }else{
          g.treaties.push({a:actor,b:partner,kind:'vassal',remaining:20,lord:actor});
          n.relations[partner]=other.relations[actor]=clamp(relation-12);
          if(actor===g.player||partner===g.player)g.report.push(`兵威压服：${country}惧兵请降，称臣纳贡 20 季。`);
        }
      }else{
        n.relations[partner]=other.relations[actor]=clamp(relation-15);
        if(actor===g.player||partner===g.player)g.report.push(`${country}拒不屈服于最后通牒（双方关系 -15）。`);
      }
    }
    if(!acceptedForce)return rejected(`${country}拒绝通牒（威慑 ${score} < ${threshold}；耗 20 金、信誉 -6、关系 -15，双方尚未自动开战）`);
    return accepted(a.region!==undefined?`${country}屈于兵威，割让${g.world.regions[a.region].name}`:`${country}屈于兵威，纳表称臣 20 季`);
  }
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
  if(a.type==='dissolveAlliance'){
    const ally=contracts.find(t=>t.kind==='alliance');
    if(!ally)return rejected('双方当前并未结成同盟');
    if(ally.dissolving)return rejected('同盟已在协商解除之中，将于下季生效');
    if(!consent&&(g.wars??[]).some(w=>w.a===partner||w.b===partner)){
      return rejected(country+'正在战事之中，拒绝和平解盟（若执意脱离须直接解除条约）');
    }
    if(apply){
      ally.remaining=1;ally.dissolving=true;
      n.relations[partner]=other.relations[actor]=clamp(relation-4);
      if(actor===g.player||partner===g.player)g.report.push(g.world.countries[actor].name+'与'+country+'协商和平解除同盟（信誉无损），下季生效。');
    }
    return accepted('与'+country+'协商和平解盟（信誉无损，关系 -4），下季初正式生效');
  }
  if(a.type==='breakPact'||a.type==='declare'){
    if(a.type==='declare'&&war&&!hasPact(g,actor,partner,['truce']))return rejected('双方已经交战');
    if(a.type==='breakPact'&&!contracts.length)return rejected('双方没有可解除的条约');
    const penalty=contracts.some(p=>['alliance','peace','truce','marriage','coalition','vassal'].includes(p.kind))?22:10;
    const cost=contracts.length?'；撕毁现约，信誉 −'+penalty+'，各国关系下降':'';
    if(apply){
      if(contracts.length)renege(g,actor,partner);
      if(a.type==='declare'){
        if(!war)(g.wars??=[]).push({a:actor,b:partner,since:g.turn,...(a.goal?{goal:a.goal}:{})});
        if(actor===g.player&&callAllies)(g.feats??={}).declaredWars=(g.feats.declaredWars??0)+1;
        n.relations[partner]=other.relations[actor]=Math.min(12,n.relations[partner]);
      }
      g.offers=g.offers.filter(o=>!(o.from===actor&&o.action.partner===partner||o.from===partner&&o.action.partner===actor));
      evacuateStrandedArmies(g,actor,partner);
      if(actor===g.player||partner===g.player){
        const msg=g.world.countries[actor].name+(a.type==='declare'?'向':'解除与')+country+(a.type==='declare'?'宣战':'的条约')+cost+'。';
        g.report.push(msg);
        if(a.type==='declare'){
          const pSeat=seat(g,partner),aSeat=seat(g,actor);
          recordSeasonEvent(g,{kind:'diplomacy',subkind:'war',actorNation:actor,targetNation:partner,isPlayerInvolved:true,major:true,title:`${g.world.countries[actor].name}向${country}宣战`,summary:msg,...(pSeat>=0?{region:pSeat}:{}),...(aSeat>=0?{from:aSeat}:{}),delta:'宣战'});
        }
      }
      if(a.type==='declare'&&callAllies&&!(g.story?.id==='tutorial'&&!g.story.ended)){
        for(let ally=0;ally<g.nations.length;ally++){
          if(ally===actor||ally===partner||seat(g,ally)<0)continue;
          const hasDefensePact=g.treaties.some(t=>!t.dissolving&&t.remaining>0&&pair(t,ally,partner)&&(t.kind==='alliance'||(t.kind==='coalition'&&t.against===actor)));
          if(!hasDefensePact)continue;
          if(atWar(g,ally,actor)||hasPact(g,ally,actor,['truce','alliance','vassal']))continue;
          const allyNat=g.nations[ally];
          if(!allyNat||allyNat.grain<30||armySize(allyNat)<35)continue;
          negotiate(g,{type:'declare',partner:actor,goal:'containment'},ally,true,true,false);
          allyNat.relations[partner]=other.relations[ally]=clamp(allyNat.relations[partner]+6);
          const allyName=g.world.countries[ally].name;
          if(actor===g.player||partner===g.player||ally===g.player){
            const ctaMsg=`盟约响应：${allyName}依${hasPact(g,ally,partner,['alliance'])?'同盟':'合纵'}之约向${g.world.countries[actor].name}宣战，驰援${country}！`;
            g.report.push(ctaMsg);
            const aSeat=seat(g,actor),allySeat=seat(g,ally);
            recordSeasonEvent(g,{kind:'diplomacy',subkind:'war',actorNation:ally,targetNation:actor,isPlayerInvolved:true,major:true,title:`${allyName}践约援战`,summary:ctaMsg,...(aSeat>=0?{region:aSeat}:{}),...(allySeat>=0?{from:allySeat}:{}),delta:'践约合兵'});
          }
        }
      }
    }
    return accepted((a.type==='declare'?'向'+country+'宣战':'解除与'+country+'的条约')+cost);
  }
  if(a.type!=='treaty'||!Object.prototype.hasOwnProperty.call(treatyNames,a.kind))return rejected('未知提案');
  const settlement=a.kind==='peace'||a.kind==='truce';
  const indemnity=a.indemnity??0,cede=a.cede,demandGold=a.demandGold??0,demandRegion=a.demandRegion;
  if(!Number.isSafeInteger(indemnity)||indemnity<0||indemnity>999999999)return rejected('赔款或附礼须为非负整数');
  if(!Number.isSafeInteger(demandGold)||demandGold<0||demandGold>999999999)return rejected('索赔金额须为非负整数');
  if(demandGold>0&&a.kind!=='peace')return rejected('仅和谈可附胜方索赔');
  if(demandGold>0&&other.gold<demandGold&&!consent)return rejected(`${country}国库不足 ${demandGold} 金，无力赔付`);
  if(cede!==undefined&&a.kind!=='peace')return rejected('仅和谈可附割地');
  if(cede!==undefined&&(!Number.isInteger(cede)||g.world.regions[cede]?.owner!==actor||cede===seat(g,actor)||
      !g.world.regions[cede].neighbors.some(v=>g.world.regions[v].owner===partner)))return rejected('只能割让与对方接壤的本国非首府省区');
  if(demandRegion!==undefined&&a.kind!=='peace')return rejected('仅和谈可索割城池');
  if(demandRegion!==undefined&&(!Number.isInteger(demandRegion)||g.world.regions[demandRegion]?.owner!==partner||demandRegion===seat(g,partner)||demandRegion===g.world.countries[partner].capital||
      !g.world.regions[demandRegion].neighbors.some(v=>g.world.regions[v].owner===actor)))return rejected('只能索取与本国接壤的对方非首府省区');
  if(settlement&&!war)return rejected('双方未交战，无须停战或和谈');
  if(!settlement&&war)return rejected('双方处于战争状态，须先议和');
  const old=contracts.find(t=>t.kind===a.kind);
  if(old&&old.remaining>4)return rejected('同类条约尚余 '+old.remaining+' 季');

  if(a.kind==='marriage'){
    if(relation<55)return rejected('缔结和亲须双方关系 ≥ 55（当前 '+relation+'）');
    if(reputation(n)<50)return rejected('缔结和亲须发起方信誉 ≥ 50');
    const actorHas=g.treaties.some(t=>t.kind==='marriage'&&(t.a===actor||t.b===actor)&&!pair(t,actor,partner));
    const partnerHas=g.treaties.some(t=>t.kind==='marriage'&&(t.a===partner||t.b===partner)&&!pair(t,actor,partner));
    if(actorHas||partnerHas)return rejected('任一方已另有有效婚约（两国各自仅限一份婚约）');
  }
  if(a.kind==='coalition'){
    if(a.against===undefined||!Number.isInteger(a.against)||a.against===actor||a.against===partner||seat(g,a.against)<0)return rejected('请指定合纵防御的扩张目标国');
    if(hasPact(g,partner,a.against,['alliance','vassal'])||hasPact(g,actor,a.against,['alliance']))return rejected('某一方与目标国尚有同盟或附庸约定');
    if(!coalitionTargets(g,actor).some(t=>t.nation===a.against))return rejected('目标国近 8 季尚未净夺 ≥3 省或占比过四成，不足以结成合纵');
  }
  if(a.kind==='vassal'){
    const hasVas=g.treaties.some(t=>t.kind==='vassal'&&(t.a===partner||t.b===partner)&&!pair(t,actor,partner));
    if(hasVas)return rejected(country+'已有宗主或附庸约定');
    const actorLand=g.world.regions.filter(r=>r.owner===actor).length;
    const partnerLand=g.world.regions.filter(r=>r.owner===partner).length;
    if(armySize(n)<Math.max(60,Math.ceil(armySize(other)*1.6))||actorLand<partnerLand){
      return rejected('纳附庸须本国兵力至少为对方 1.6 倍且疆域不小于对方');
    }
  }

  const envoyCost=a.kind==='marriage'?40:12;
  if(n.gold<envoyCost+indemnity)return rejected('使团经费与附礼共需 '+(envoyCost+indemnity)+' 金');
  const trust=reputation(n);
  const threshold={truce:35,peace:47,passage:33,trade:30,alliance:62,marriage:55,coalition:42,vassal:55}[a.kind];
  const ws=a.kind==='peace'?warScore(g,actor,partner):0;
  const wsAdj=ws>0?Math.min(35,Math.floor(ws*0.4)):ws<0?-Math.min(20,Math.floor(-ws*0.25)):0;
  let influence=settlement?Math.min(25,Math.floor(13*armySize(n)/Math.max(30,armySize(other))))+
    Math.min(24,(g.turn-war!.since)*2)+Math.min(24,Math.floor(indemnity/4))+(cede!==undefined?22:0)+wsAdj-Math.floor(demandGold/4)-(demandRegion!==undefined?28:0):Math.min(24,Math.floor(indemnity/4));
  if(a.kind==='coalition'&&a.against!==undefined){
    const against=a.against;
    const bordersTarget=g.world.regions.some(r=>r.owner===partner&&r.neighbors.some(v=>g.world.regions[v].owner===against));
    if(bordersTarget||other.relations[against]<35)influence+=15;
    if(g.trades.some(t=>(t.buyer===partner&&t.seller===against)||(t.seller===partner&&t.buyer===against)))influence-=12;
  }
  if(a.kind==='vassal'){
    influence+=Math.min(35,Math.max(0,Math.floor((armySize(n)/Math.max(25,armySize(other))-1)*18)));
  }
  const embassyBonus=embassyContactBonus(g,actor,partner);
  const styleBonus=old&&other.leader?.style==='守诺'?5:0;
  const score=relation+influence+embassyBonus+styleBonus-Math.max(0,Math.ceil((60-trust)/2));
  if(!consent&&score<threshold)return rejected(country+'拒绝'+treatyNames[a.kind]+'：关系 '+relation+'、信誉 '+trust+
    (influence?'、条件修正 '+(influence>=0?'+':'')+influence:'')+(embassyBonus?'、行人馆 +4':'')+'，综合 '+score+'，需 '+threshold);
  const duration={truce:4,peace:8,passage:12,trade:12,alliance:20,marriage:12,coalition:8,vassal:20}[a.kind];
  if(apply){
    n.gold-=envoyCost+indemnity;other.gold+=indemnity;
    if(a.kind==='peace'){
      g.wars=g.wars!.filter(w=>!pair(w,actor,partner));
      g.treaties=g.treaties.filter(t=>!pair(t,actor,partner)||t.kind!=='truce');
      n.relations[partner]=other.relations[actor]=Math.max(relation,Math.min(26,relation+12));
      if(cede!==undefined){
        const r=g.world.regions[cede];r.owner=partner;g.provinces[cede].tax=-1;g.provinces[cede].retainedTax=false;
        delete g.provinces[cede].cityUpgrade;
        const home=seat(g,actor);
        for(const army of n.armies)if(army.region===cede){army.region=home;army.target=null;delete army.sieging;army.defending=true;}
        for(const t of n.talents)if(t.role==='governor'&&t.target===cede){t.role='idle';t.target=-1;}
      }
      if(demandGold>0){const paid=Math.min(other.gold,demandGold);other.gold-=paid;n.gold+=paid;}
      if(demandRegion!==undefined){
        const dr=g.world.regions[demandRegion];dr.owner=actor;g.provinces[demandRegion].tax=-1;g.provinces[demandRegion].retainedTax=false;
        delete g.provinces[demandRegion].cityUpgrade;
        const pHome=seat(g,partner);
        for(const army of other.armies)if(army.region===demandRegion){army.region=pHome;army.target=null;delete army.sieging;army.defending=true;}
        for(const t of other.talents)if(t.role==='governor'&&t.target===demandRegion){t.role='idle';t.target=-1;}
      }
    }else if(a.kind==='marriage'){
      n.relations[partner]=other.relations[actor]=clamp(relation+8);
    }
    if(old){
      old.remaining=duration;delete old.dissolving;
      if(a.kind==='coalition'&&a.against!==undefined)old.against=a.against;
      if(a.kind==='vassal')old.lord=actor;
    }else{
      g.treaties.push({a:actor,b:partner,kind:a.kind,remaining:duration,...(a.kind==='coalition'&&a.against!==undefined?{against:a.against}:{}),...(a.kind==='vassal'?{lord:actor}:{})});
    }
    for(const [from,to] of [[actor,partner],[partner,actor]]){
      for(const army of g.nations[from].armies){
        if(army.target!==null&&g.world.regions[army.target].owner===to){army.target=null;army.defending=true;}
        if(army.sieging!==undefined&&g.world.regions[army.sieging].owner===to){delete army.sieging;army.defending=true;}
        if(army.harassing!==undefined&&g.world.regions[army.harassing].owner===to){delete army.harassing;army.defending=true;}
      }
    }
    if(actor===g.player||partner===g.player){
      const majorTreaty=a.kind==='peace'||a.kind==='alliance'||a.kind==='coalition'||a.kind==='vassal'||a.kind==='marriage';
      const pSeat=seat(g,partner),aSeat=seat(g,actor);
      recordSeasonEvent(g,{kind:'diplomacy',subkind:'treaty',actorNation:actor,targetNation:partner,isPlayerInvolved:true,major:majorTreaty,title:`${g.world.countries[actor].name}与${country}${treatyNames[a.kind]}`,summary:`双方正式缔结${treatyNames[a.kind]}之约（${duration} 季）。`,...(pSeat>=0?{region:pSeat}:{}),...(aSeat>=0?{from:aSeat}:{}),delta:treatyNames[a.kind]});
    }
  }
  const terms=(indemnity?(a.kind==='peace'?'，赔款 ':'，附礼 ')+indemnity+' 金':'')+(cede!==undefined?'，割让'+g.world.regions[cede].name:'')+(demandGold?'，索赔 '+demandGold+' 金':'')+(demandRegion!==undefined?'，索割'+g.world.regions[demandRegion].name:'')+(a.kind==='coalition'&&a.against!==undefined?'（防'+g.world.countries[a.against].name+'）':'');
  return accepted(country+'接受'+treatyNames[a.kind]+duration+'季，使团费用 '+envoyCost+' 金'+terms+(a.kind==='truce'?'；期满恢复交战':a.kind==='peace'?'；结束战争':a.kind==='marriage'?'；关系 +8，期内互不侵犯':a.kind==='vassal'?'；每季纳贡一成半税入并开放过境互市':'；履约逐季积累关系'));
}
export function honorTreaties(g:Game){
  const honored=new Set<number>();
  for(const t of g.treaties){
    if(t.kind==='truce'||t.dissolving)continue;
    const key=Math.min(t.a,t.b)*g.nations.length+Math.max(t.a,t.b);
    if(honored.has(key))continue;
    honored.add(key);
    const a=g.nations[t.a],b=g.nations[t.b],current=a.relations[t.b];
    const commonFoe=(t.kind==='alliance'||t.kind==='coalition')&&(g.wars??[]).some(w=>(w.a===t.a||w.b===t.a)&&atWar(g,t.b,w.a===t.a?w.b:w.a));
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
  counterOffer?:{label:string;indemnity:number};
}

export function analyzeDiplomacy(g:Game,actor:number,partner:number,kind:Pact,targetRegion?:number,against?:number):DiplomacyAnalysis{
  const n=g.nations[actor],other=g.nations[partner],status=diplomaticStatus(g,actor,partner);
  const threshold={truce:35,peace:47,passage:33,trade:30,alliance:62,marriage:55,coalition:42,vassal:55}[kind];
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
  if(kind==='marriage'){
    const hasOther=g.treaties.some(t=>t.kind==='marriage'&&(t.a===actor||t.b===actor||t.a===partner||t.b===partner)&&!pair(t,actor,partner));
    if(hasOther)return {willing:false,score:relation,threshold,status,summary:'任一方已另有婚约（各国各自仅限一份）',factors,routeHint};
    if(relation<55||trust<50)return {willing:false,score:relation,threshold,status,summary:`缔结和亲须关系 ≥55 且信誉 ≥50（当前 ${relation} / ${trust}）`,factors,routeHint};
  }
  if(kind==='coalition'){
    const targets=coalitionTargets(g,actor);
    const chosen=against??targets[0]?.nation;
    if(chosen===undefined||!targets.some(t=>t.nation===chosen))return {willing:false,score:relation,threshold,status,summary:'暂无近 8 季急剧扩张且符合合纵条件的威胁国',factors,routeHint};
    if(hasPact(g,partner,chosen,['alliance','vassal']))return {willing:false,score:relation,threshold,status,summary:`${g.world.countries[partner].name}与${g.world.countries[chosen].name}已有同盟或附庸`,factors,routeHint};
  }
  if(kind==='vassal'){
    const hasVas=g.treaties.some(t=>t.kind==='vassal'&&(t.a===partner||t.b===partner)&&!pair(t,actor,partner));
    const actorLand=g.world.regions.filter(r=>r.owner===actor).length;
    const partnerLand=g.world.regions.filter(r=>r.owner===partner).length;
    if(hasVas)return {willing:false,score:relation,threshold,status,summary:'对方已有宗主或附庸约定',factors,routeHint};
    if(armySize(n)<Math.max(60,Math.ceil(armySize(other)*1.6))||actorLand<partnerLand){
      return {willing:false,score:relation,threshold,status,summary:'纳附庸须本国兵力 ≥ 对方 1.6 倍且领地不少于对方',factors,routeHint};
    }
  }
  const ws=kind==='peace'?warScore(g,actor,partner):0;
  const wsAdj=ws>0?Math.min(35,Math.floor(ws*0.4)):ws<0?-Math.min(20,Math.floor(-ws*0.25)):0;
  let influence=settlement?Math.min(25,Math.floor(13*armySize(n)/Math.max(30,armySize(other))))+Math.min(24,(g.turn-war!.since)*2)+wsAdj:0;
  if(kind==='coalition'){
    const chosen=against??coalitionTargets(g,actor)[0]?.nation;
    if(chosen!==undefined){
      const borders=g.world.regions.some(r=>r.owner===partner&&r.neighbors.some(v=>g.world.regions[v].owner===chosen));
      if(borders||other.relations[chosen]<35){influence+=15;factors.push('切身威胁 +15');}
      if(g.trades.some(t=>(t.buyer===partner&&t.seller===chosen)||(t.seller===partner&&t.buyer===chosen))){influence-=12;factors.push('商路依赖 −12');}
    }
  }
  if(kind==='vassal'){
    const vasBonus=Math.min(35,Math.max(0,Math.floor((armySize(n)/Math.max(25,armySize(other))-1)*18)));
    influence+=vasBonus;
    factors.push(`军威压服 +${vasBonus}`);
  }
  if(settlement)factors.push(`兵势、战绩与战期修正 ${influence>=0?'+':''}${influence}${kind==='peace'?`（战绩分 ${ws>=0?'+':''}${ws}）`:''}`);
  const embassy=embassyContactBonus(g,actor,partner);
  if(embassy>0)factors.push(`行人馆接触 +${embassy}`);
  const trustPenalty=Math.max(0,Math.ceil((60-trust)/2));
  if(trustPenalty>0)factors.push(`信誉折减 −${trustPenalty}`);
  const styleBonus=old&&other.leader?.style==='守诺'?5:0;
  if(styleBonus>0)factors.push(`对方守诺续约 +${styleBonus}`);
  const score=relation+influence+embassy+styleBonus-trustPenalty;
  const willing=score>=threshold;
  let counterOffer:DiplomacyAnalysis['counterOffer'];
  const gap=threshold-score;
  if(!willing&&gap>0&&gap<=24){
    const needGold=Math.min(200,Math.max(15,gap*4));
    counterOffer={label:`附礼 ${needGold} 金可即刻签约`,indemnity:needGold};
  }
  const consequence=kind==='truce'?'（停战 4 季后恢复交战）':kind==='peace'?'（结束战争，和约保护 8 季）':kind==='passage'?'（准许过境行军与调粮 12 季）':kind==='trade'?'（准许互市并开放商路 12 季）':kind==='marriage'?'（互不侵犯 12 季，关系 +8）':kind==='coalition'?'（合纵防卫 8 季，共同抗衡强敌）':kind==='vassal'?'（称臣纳贡 20 季，季缴一成半税入）':'（同盟 20 季，共同御敌并开放通行通商）';
  const summary=willing
    ?`当前愿签${treatyNames[kind]}${consequence}（综合 ${score} ≥ ${threshold}）`
    :`当前拒绝${treatyNames[kind]}：综合 ${score}，尚差 ${gap}${counterOffer?`（${counterOffer.label}）`:'（可先遣使修好或另择他策）'}`;
  return {willing,score,threshold,status,summary,factors,routeHint,counterOffer};
}

export interface DiplomaticProfile {
  relation: number;
  trust: number;
  threat: number;
  tradeInterest: number;
  dependency: number;
  attitudeLabel: string;
  strategicIntent: string;
}

export function diplomaticProfile(g: Game, actor: number, partner: number): DiplomaticProfile {
  const n = g.nations[actor],
    other = g.nations[partner];
  if (!n || !other || actor === partner) {
    return { relation: 0, trust: 0, threat: 0, tradeInterest: 0, dependency: 0, attitudeLabel: '中立', strategicIntent: '' };
  }
  const relation = n.relations[partner] ?? 50;
  const trust = reputation(other);
  const myTroops = Math.max(20, armySize(n));
  const theirTroops = armySize(other);
  const borders = g.world.regions.some(
    (r) => r.owner === actor && r.neighbors.some((nb) => g.world.regions[nb]?.owner === partner),
  );
  const actorCaptures = (g.recentCaptures ?? []).filter((c) => c.nation === actor && c.turn >= g.turn - 8).length;
  const partnerCaptures = (g.recentCaptures ?? []).filter((c) => c.nation === partner && c.turn >= g.turn - 8).length;
  const inWar = atWar(g, actor, partner);
  const threat = clamp(
    Math.round(
      (inWar ? 35 : 0) +
        (borders ? 18 : 4) +
        Math.min(30, (theirTroops / myTroops) * 18) +
        Math.min(18, (actorCaptures + partnerCaptures) * 5) -
        (hasPact(g, actor, partner, ['alliance', 'marriage', 'vassal']) ? 24 : 0),
    ),
  );
  const activeTrades = g.trades.filter(
    (t) => (t.buyer === actor && t.seller === partner) || (t.seller === actor && t.buyer === partner),
  );
  const prof = personality(g, partner);
  const grainComplement =
    (n.grain < 90 && other.grain > 130) || (other.grain < 90 && n.grain > 130) ? 20 : 0;
  const tradeInterest = clamp(
    Math.round(
      25 +
        (prof === '商贸' ? 22 : 8) +
        grainComplement +
        Math.min(24, activeTrades.length * 14) +
        (hasPact(g, actor, partner, ['trade', 'alliance']) ? 16 : 0) -
        (inWar ? 35 : 0),
    ),
  );
  const dependency = clamp(
    Math.round(
      activeTrades.length * 22 +
        (hasPact(g, actor, partner, ['vassal']) ? 45 : 0) +
        (hasPact(g, actor, partner, ['alliance']) ? 24 : 0) +
        (hasPact(g, actor, partner, ['passage']) ? 15 : 0),
    ),
  );
  let attitudeLabel = '平淡观望';
  if (inWar) attitudeLabel = '兵戎相见';
  else if (hasPact(g, actor, partner, ['alliance', 'marriage']) && threat < 35) attitudeLabel = '亲密盟好';
  else if (relation >= 60 && threat >= 55) attitudeLabel = '友好而戒备';
  else if (relation >= 58) attitudeLabel = '互利友邦';
  else if (threat >= 60 || relation < 30) attitudeLabel = '警惕对峙';
  else if (tradeInterest >= 60) attitudeLabel = '重商观望';
  const intent = leaderIntentSummary(g, partner);
  return {
    relation,
    trust,
    threat,
    tradeInterest,
    dependency,
    attitudeLabel,
    strategicIntent: intent.headline,
  };
}
