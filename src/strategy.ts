import {atWar, personality, reputation} from './diplomacy.js';
import {budgetCost, hasPact, openEdge, order, seat, type Army, type Game} from './rules.js';

export function desiredArmySize(g:Game,id:number){
  const n=g.nations[id],land=g.world.regions.filter(r=>r.owner===id);
  if(!land.length)return 0;
  let totalPop=0,neighborThreat=0;
  const seenNeighbors=new Set<number>();
  for(const r of land){
    totalPop+=g.provinces[r.id].population;
    for(const v of r.neighbors){
      const other=g.world.regions[v].owner;
      if(other!==id&&!seenNeighbors.has(other)&&!hasPact(g,id,other,['alliance','peace','truce'])){
        seenNeighbors.add(other);
        const factor=atWar(g,id,other)?1:0.55;
        neighborThreat+=g.nations[other].armies.reduce((s,a)=>s+a.troops,0)*factor;
      }
    }
  }
  const popCap=Math.floor(totalPop*.08);
  const grainCap=Math.max(90,Math.floor(n.grain*.85)+land.length*18);
  const target=Math.max(100,Math.round(land.length*28+neighborThreat*.45));
  return Math.min(1600,popCap,grainCap,target);
}

// Each candidate pairs a reachable home staging province with a foreign objective.
function chooseFront(g:Game,id:number,army:Army,canExpand:boolean,allyFoes:Set<number>){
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
      const hostile=atWar(g,id,host),relation=n.relations[host],helpsAlly=allyFoes.has(host);
      const commercial=hasPact(g,id,host,['trade','passage']);
      if(commercial){
        const rival=g.nations[host],theirForce=rival.armies.reduce((sum,a)=>sum+a.troops,0);
        const threatenedStores=n.grain<80&&rival.grain>n.grain*2;
        const overpowering=strength>Math.max(100,theirForce*1.8)&&relation<60;
        if(!canExpand||profile!=='扩张'||g.turn<16||reputation(n)<48||(!threatenedStores&&!overpowering))continue;
      }else if(!hostile&&!helpsAlly&&(!canExpand||relation>(profile==='扩张'?57:profile==='商贸'?44:40)))continue;
      else if(helpsAlly&&!hostile&&(!canExpand||relation>68))continue;
      const troops=g.nations[host].armies.filter(b=>b.region===target).reduce((s,b)=>s+b.troops,0);
      const fort=(g.provinces[target].buildings.fort??0)*12;
      const resistance=(22+fort+troops*1.12)*(r.terrain==='山地'?1.22:r.terrain==='丘陵'?1.1:1);
      const strategic=r.hub?6:r.port?3:0;
      const score=(hostile?150:helpsAlly?55:0)+strategic-distance*8-Math.max(0,resistance-army.troops)*.7-relation*.35-(commercial?80:0);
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
  const allyFoes=new Set<number>();
  for(const t of g.treaties){
    if(t.kind!=='alliance'||(t.a!==id&&t.b!==id))continue;
    const ally=t.a===id?t.b:t.a;
    for(const w of g.wars??[]){
      if(w.a===ally)allyFoes.add(w.b);
      else if(w.b===ally)allyFoes.add(w.a);
    }
  }
  const period=profile==='扩张'?7:profile==='商贸'?13:18;
  const allyCall=allyFoes.size>0&&wars.length===0&&n.grain>=70&&g.turn>=6&&(g.turn+id)%5===0;
  const canExpand=!wars.length&&((g.turn>=5&&(g.turn+2*id)%period===0)||allyCall)&&n.grain>=35;
  if(!wars.length&&!canExpand)return;
  const idleArmies=n.armies.filter(a=>a.target===null&&a.troops>0).sort((a,b)=>b.troops-a.troops);
  if(!idleArmies.length){
    if(!n.armies.length)order(g,{type:'recruit',region:capital,amount:55},id);
    return;
  }
  const want=desiredArmySize(g,id);
  const dispatches=Math.min(3,idleArmies.length);
  for(let k=0;k<dispatches;k++){
    const army=idleArmies[k];
    if(n.armies.some(a=>a!==army&&a.region===army.region&&a.target===null))order(g,{type:'merge',army:army.id},id);
    const front=chooseFront(g,id,army,canExpand,allyFoes);
    if(!front)continue;
    if(army.region===capital&&g.nations.some((v,i)=>i!==id&&v.armies.some(a=>a.target===capital))){
      const capMax=Math.min(450,Math.max(220,want));
      if(army.troops<capMax)order(g,{type:'recruit',region:capital,amount:Math.min(40,capMax-army.troops)},id);
      continue;
    }
    const required=front.resistance*(profile==='扩张'?.9:1.1);
    if(army.troops<required){
      if(army.region!==front.home)order(g,{type:'move',army:army.id,target:front.home},id);
      else{
        const total=n.armies.reduce((s,a)=>s+a.troops,0);
        const cap=Math.max(260,Math.min(450,want));
        if(n.gold>=Math.max(65,budgetCost(g,id)*2)&&n.goods>=16&&total<want&&army.troops<cap){
          order(g,{type:'recruit',region:front.home,amount:Math.min(cap-army.troops,65,Math.max(25,Math.ceil(required-army.troops)))},id);
        }
      }
      continue;
    }
    if(hasPact(g,id,front.host,['trade','passage'])){
      if(!order(g,{type:'declare',partner:front.host},id).ok)continue;
    }
    order(g,{type:'move',army:army.id,target:front.target},id);
  }
}
