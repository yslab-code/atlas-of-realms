import {atWar, personality, reputation} from './diplomacy.js';
import {hasPact, openEdge, order, seat, type Army, type Game} from './rules.js';

// Each candidate pairs a reachable home staging province with a foreign objective.
function chooseFront(g:Game,id:number,army:Army,canExpand:boolean){
  const profile=personality(g,id),regions=g.world.regions;
  const n=g.nations[id],strength=n.armies.reduce((sum,a)=>sum+a.troops,0);
  const steps=new Int16Array(regions.length);steps.fill(-1);steps[army.region]=0;
  const queue=[army.region];
  let best:{home:number;target:number;host:number;resistance:number;score:number}|undefined;
  for(let i=0;i<queue.length;i++){
    const home=queue[i],distance=steps[home];
    for(const target of regions[home].neighbors){
      if(!openEdge(g,home,target))continue;
      const r=regions[target],host=r.owner;
      if(host===id){
        if(steps[target]<0){steps[target]=distance+1;queue.push(target);}
        continue;
      }
      if(hasPact(g,id,host,['alliance','peace','truce']))continue;
      const hostile=atWar(g,id,host),relation=n.relations[host];
      const commercial=hasPact(g,id,host,['trade','passage']);
      if(commercial){
        const rival=g.nations[host],theirForce=rival.armies.reduce((sum,a)=>sum+a.troops,0);
        const threatenedStores=n.grain<80&&rival.grain>n.grain*2;
        const overpowering=strength>Math.max(100,theirForce*1.8)&&relation<60;
        if(!canExpand||profile!=='扩张'||g.turn<16||reputation(n)<48||(!threatenedStores&&!overpowering))continue;
      }else if(!hostile&&(!canExpand||relation>(profile==='扩张'?57:profile==='商贸'?44:40)))continue;
      const troops=g.nations[host].armies.filter(b=>b.region===target).reduce((s,b)=>s+b.troops,0);
      const resistance=(22+troops*1.12)*(r.terrain==='山地'?1.22:r.terrain==='丘陵'?1.1:1);
      const strategic=r.hub?6:r.port?3:0;
      const score=(hostile?150:0)+strategic-distance*8-Math.max(0,resistance-army.troops)*.7-relation*.35-(commercial?80:0);
      if(!best||score>best.score)best={home,target,host,resistance,score};
    }
  }
  return best;
}
export function planFront(g:Game,id:number){
  const n=g.nations[id],capital=seat(g,id),profile=personality(g,id);
  if(capital<0||g.world.options.scenario==='tutorial'&&!g.story?.ended)return;
  const wars=(g.wars??[]).filter(w=>w.a===id||w.b===id);
  for(const war of wars){
    const other=war.a===id?war.b:war.a;
    if(hasPact(g,id,other,['truce'])&&g.turn-war.since<12)continue;
    const exhausted=n.grain<35||n.armies.reduce((s,a)=>s+a.troops,0)<50;
    if((g.turn+id)%6===0&&(exhausted||g.turn-war.since>=24)){
      const indemnity=Math.min(64,Math.max(0,n.gold-45));
      if(order(g,{type:'treaty',partner:other,kind:'peace',indemnity},id).ok)return;
      if(order(g,{type:'treaty',partner:other,kind:'truce'},id).ok)return;
    }
  }
  const period=profile==='扩张'?7:profile==='商贸'?13:18;
  const canExpand=!wars.length&&g.turn>=5&&(g.turn+2*id)%period===0&&n.grain>=35;
  // A state can maintain a small independent field army without drawing the capital empty.
  if(!wars.length&&!canExpand)return;
  const army=n.armies.filter(a=>a.target===null&&a.troops>0).sort((a,b)=>b.troops-a.troops)[0];
  if(!army){
    if(!n.armies.length)order(g,{type:'recruit',region:capital,amount:55},id);
    return;
  }
  if(n.armies.some(a=>a!==army&&a.region===army.region&&a.target===null))order(g,{type:'merge',army:army.id},id);
  const front=chooseFront(g,id,army,canExpand);
  if(!front)return;
  // A vulnerable capital still needs its garrison when an enemy is already marching on it.
  if(army.region===capital&&g.nations.some((v,i)=>i!==id&&v.armies.some(a=>a.target===capital))){
    if(army.troops<300)order(g,{type:'recruit',region:capital,amount:Math.min(30,300-army.troops)},id);
    return;
  }
  const required=front.resistance*(profile==='扩张'?.9:1.1);
  if(army.troops<required){
    if(army.region!==front.home)order(g,{type:'move',army:army.id,target:front.home},id);
    else if(n.gold>=65&&army.troops<350)order(g,{type:'recruit',region:front.home,
      amount:Math.min(350-army.troops,70,Math.max(30,Math.ceil(required-army.troops)))},id);
    return;
  }
  if(hasPact(g,id,front.host,['trade','passage'])){
    if(!order(g,{type:'declare',partner:front.host},id).ok)return;
  }
  order(g,{type:'move',army:army.id,target:front.target},id);
}
