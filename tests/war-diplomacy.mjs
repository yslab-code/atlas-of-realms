import test from 'node:test';
import assert from 'node:assert/strict';
import {generateWorld} from '../dist/world.js';
import {atWar,createGame,diplomaticStatus,endTurn,fieldStrength,hasPact,isGame,order,personality,previewOrder,reputation} from '../dist/rules.js';
import {planFront} from '../dist/strategy.js';

const start=(scenario,story)=>createGame(generateWorld({scenario,seed:9317}),{player:0,story,disaster:0});
const issue=(g,a,id=g.player)=>{const result=order(g,a,id);assert.ok(result.ok,result.message);return result;};

test('历史敌对、同盟与信誉：首季三连签无效，和谈与停战的结果不同',()=>{
  for(const [scenario,story] of [['changping','changping'],['sanguo','dingzu']]){
    const g=start(scenario,story),n=g.nations[0],gold=n.gold;
    assert.ok(atWar(g,0,1));
    for(const kind of ['trade','passage','alliance'])assert.equal(order(g,{type:'treaty',partner:1,kind}).ok,false);
    assert.equal(n.gold,gold);
    assert.equal(order(g,{type:'treaty',partner:2,kind:'truce'}).ok,false);
    if(scenario==='sanguo')assert.ok(hasPact(g,0,2,['alliance']));
    g.turn=15;n.relations[1]=g.nations[1].relations[0]=50;
    issue(g,{type:'treaty',partner:1,kind:'truce'});
    assert.equal(diplomaticStatus(g,0,1),'停战');assert.ok(atWar(g,0,1));
    const prev=g.nations[1].gold,our=n.gold,snapshot=structuredClone(g);
    const offer={type:'treaty',partner:1,kind:'peace',indemnity:32};
    assert.ok(previewOrder(g,offer).ok);assert.deepEqual(g,snapshot);
    issue(g,offer);assert.equal(diplomaticStatus(g,0,1),'和约期');
    assert.equal(atWar(g,0,1),false);assert.equal(g.nations[1].gold,prev+32);assert.equal(n.gold,our-44);
  }
  const g=start('sanguo','dingzu'),trust=reputation(g.nations[0]),outside=g.nations[1].relations[0];
  issue(g,{type:'declare',partner:2});assert.ok(atWar(g,0,2));
  assert.equal(hasPact(g,0,2,['alliance']),false);assert.equal(reputation(g.nations[0]),trust-22);
  assert.ok(g.nations[1].relations[0]<outside);
});
test('解约、割地及合兵保留账目与人才任命一致性',()=>{
  const g=createGame(generateWorld({size:80,nations:3,seed:58}),{player:0,disaster:0});
  const r=g.world.regions.find(r=>r.owner===0&&r.id!==g.world.countries[0].capital&&r.neighbors.some(v=>g.world.regions[v].owner!==0));
  const partner=g.world.regions[r.neighbors.find(v=>g.world.regions[v].owner!==0)].owner;
  issue(g,{type:'treaty',kind:'trade',partner});
  const initial=g.nations[0].relations[partner];issue(g,{type:'treaty',kind:'passage',partner});
  assert.equal(g.nations[0].relations[partner],initial);
  issue(g,{type:'breakPact',partner});assert.equal(reputation(g.nations[0]),50);
  issue(g,{type:'declare',partner});g.turn=25;
  g.nations[0].relations[partner]=g.nations[partner].relations[0]=50;
  issue(g,{type:'appoint',talent:0,role:'governor',target:r.id});
  issue(g,{type:'treaty',kind:'peace',partner,cede:r.id});assert.equal(r.owner,partner);
  assert.equal(g.nations[0].talents[0].role,'idle');
  const n=g.nations[0],first=n.armies[0];n.armies.push({...first,id:n.nextArmy++,troops:12});
  issue(g,{type:'appoint',talent:2,role:'general',target:n.armies[1].id});const troops=first.troops;
  issue(g,{type:'merge',army:first.id});assert.equal(first.troops,troops+12);assert.equal(n.armies.length,1);assert.equal(n.talents[2].role,'idle');
  delete g.wars;delete n.reputation;assert.ok(isGame(g));assert.equal(reputation(n),60);
});
test('攻守共享军务、预算及补给计算，断粮降低实战兵力',()=>{
  const g=start('tutorial','tutorial'),n=g.nations[0],a=n.armies[0];
  for(const defending of [true,false]){
    n.tech[2]=0;n.budgets.army=0;const base=fieldStrength(g,0,a,defending,200,false);
    n.budgets.army=3;assert.ok(fieldStrength(g,0,a,defending,200,false)>base);
    n.tech[2]=3;assert.ok(fieldStrength(g,0,a,defending,0,true)<base*.7);
    assert.ok(fieldStrength(g,0,a,defending,200,false)>base*1.15);
  }
});
test('受压扩张国撕毁商业约要承受声誉损失，正式同盟受保护',()=>{
  const world=generateWorld({size:32,nations:2,seed:3});
  const g=createGame(world,{player:0,disaster:0}),id=1,other=0;
  while(personality(g,id)!=='扩张')g.world.seed++;
  g.turn=19;g.nations[id].grain=55;g.nations[other].grain=300;
  g.nations[id].armies[0].troops=260;
  g.treaties.push({a:id,b:other,kind:'trade',remaining:10});
  const alliance=structuredClone(g);alliance.treaties[0].kind='alliance';
  planFront(g,id);assert.ok(atWar(g,id,other));assert.equal(reputation(g.nations[id]),50);
  planFront(alliance,id);assert.equal(atWar(alliance,id,other),false);
});
test('固定种子 480 区 32 国推演两百季出现多个国家发起的战线推移',()=>{
  const g=createGame(generateWorld({seed:9317,size:480,nations:32,style:'islands'}),{player:0});
  let captures=0;const conquerors=new Set();
  for(let turn=0;turn<200;turn++){
    const owners=g.world.regions.map(r=>r.owner);endTurn(g);
    for(const r of g.world.regions)if(r.owner!==owners[r.id]){captures++;conquerors.add(r.owner);}
  }
  assert.ok(captures>=12,'占领次数 '+captures);assert.ok(conquerors.size>=4,'推进国家数 '+conquerors.size);
  assert.ok(isGame(g));
});
test('原版历史剧本有敌军主动推进，失去最后一省的国家清退军团与外交',()=>{
  for(const [scenario,story] of [['changping','changping'],['sanguo','dingzu']]){
    const g=start(scenario,story),enemy=g.world.countries[1].name;
    let fought=false;
    for(let i=0;i<16;i++){endTurn(g);fought||=g.report.some(line=>line.includes('之战：'+enemy));}
    assert.ok(fought,enemy+'应主动发起战斗');
  }
  const g=start('tutorial','tutorial'),n=g.nations[1];
  for(const r of g.world.regions)r.owner=Number(r.id===3);
  n.armies[0].region=3;n.armies[0].troops=1;
  issue(g,{type:'move',army:0,target:3});assert.ok(atWar(g,0,1));
  endTurn(g);assert.equal(g.world.regions[3].owner,0);
  assert.equal(n.armies.length,0);assert.equal(atWar(g,0,1),false);
  assert.equal(g.treaties.length,0);assert.equal(g.offers.length,0);
});
