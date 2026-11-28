import test from 'node:test';
import assert from 'node:assert/strict';
import {generateWorld} from '../dist/world.js';
import {budgetCost,createGame,downstreamRegion,endTurn,fiscalOutlook,order,previewOrder,provinceFood,tradeUnitPrice} from '../dist/rules.js';

function domestic(){
  const g=createGame(generateWorld({scenario:'tutorial',seed:103}),{player:0,disaster:0});
  for(const r of g.world.regions)r.owner=0;
  for(const n of g.nations)n.armies=[];
  return g;
}
test('预算随辖地缩放，市集各级产出和地方官对收成、民心与税金的预览均可兑现',()=>{
  const g=domestic(),n=g.nations[0],clone=structuredClone(g);
  assert.equal(budgetCost(g,0,{army:3,water:3,education:3}),g.provinces.length*9);
  const region=0;
  const before=provinceFood(g,region).harvest;
  assert.ok(order(g,{type:'appoint',talent:0,role:'governor',target:region}).ok);
  assert.ok(provinceFood(g,region).harvest>before);
  g.provinces[region].buildings.market=3;clone.provinces[region].buildings.market=1;
  const forecast=fiscalOutlook(g),start={gold:n.gold,grain:n.grain};
  endTurn(g);endTurn(clone);
  assert.equal(n.goods-clone.nations[0].goods,2);
  assert.ok(n.gold>clone.nations[0].gold);
  assert.equal(g.provinces[region].morale,clone.provinces[region].morale+1);
  assert.deepEqual(forecast,{gold:n.gold-start.gold,grain:n.grain-start.grain});
});
test('学席须有培养来源，中途停资后可以停办，停办预览无副作用',()=>{
  const g=domestic(),n=g.nations[0];n.budgets.education=0;
  assert.equal(order(g,{type:'train',focus:'civil'}).ok,false);
  g.provinces[0].buildings.school=1;
  assert.ok(order(g,{type:'train',focus:'civil'}).ok);
  const gold=n.gold;
  assert.ok(previewOrder(g,{type:'cancelTraining'}).ok);assert.ok(n.schooling);
  assert.ok(order(g,{type:'cancelTraining'}).ok);assert.equal(n.schooling,null);assert.equal(n.gold,gold);
});
test('已下达本国行军令时，国粮预估包含行粮与驻粮',()=>{
  const g=domestic(),n=g.nations[0],home=g.world.countries[0].capital;
  n.armies.push({id:0,region:home,troops:90,target:null,defending:true});
  const idle=fiscalOutlook(g).grain,initial=n.grain;
  assert.ok(order(g,{type:'move',army:0,target:g.world.regions[home].neighbors[0]}).ok);
  const moving=fiscalOutlook(g).grain;assert.ok(moving<idle);
  endTurn(g);assert.equal(n.grain-initial,moving);
});
test('国仓自动平抑确有不足的省份，每单位应急粮均由国仓实际支付',()=>{
  const g=domestic(),n=g.nations[0],city=g.world.countries[0].capital;
  g.turn=4;n.tech[0]=6;g.provinces[city].food=0;g.provinces[city].population=2400;
  const shortage=-provinceFood(g,city).balance;
  assert.ok(shortage>=12);
  const without=structuredClone(g);without.nations[0].grain=0;
  const start=n.grain;endTurn(g);endTurn(without);
  assert.equal(start-(n.grain-without.nations[0].grain),12);
  assert.ok(g.report.some(s=>s.includes('常平仓调拨 12 粮')));
});
test('买卖双方的供需和灾情改变粮价，买方无力按当前报价付款时不能签约',()=>{
  const g=createGame(generateWorld({scenario:'tutorial'}),{player:0,disaster:0});
  const buyer=g.nations[0],seller=g.nations[1];buyer.grain=500;seller.grain=1000;
  const peaceful=tradeUnitPrice(g,0,1,'grain');
  seller.grain=20;g.provinces[g.world.countries[0].capital].disaster={kind:'洪水',remaining:2};
  const crisis=tradeUnitPrice(g,0,1,'grain');assert.ok(crisis>peaceful);
  g.treaties.push({a:0,b:1,kind:'trade',remaining:9});
  buyer.gold=crisis*5-1;
  assert.equal(previewOrder(g,{type:'trade',partner:1,resource:'grain',buy:true,amount:5,seasons:1}).ok,false);
  assert.equal(tradeUnitPrice(g,0,1,'goods'),2);
});
test('天然预警符合季节与地形，上游洪峰沿一条实际河段传递，预警后修堤能拦截',()=>{
  const g=createGame(generateWorld({size:160,nations:8,seed:9317}),{player:0,disaster:1});
  const sources=g.world.regions.filter(r=>downstreamRegion(g,r.id)>=0);
  assert.ok(sources.length);const head=sources[0].id,lower=downstreamRegion(g,head);
  assert.ok(g.world.regions[head].neighbors.includes(lower));
  const flood=structuredClone(g);flood.rng=0;flood.disasterRate=0;flood.forecast=[{kind:'洪水',region:head}];
  endTurn(flood);
  assert.ok(flood.forecast.some(f=>f.region===lower&&f.upstream===head));
  const levee=structuredClone(flood);levee.provinces[lower].buildings.levee=1;
  endTurn(flood);endTurn(levee);
  assert.equal(flood.provinces[lower].disaster?.kind,'洪水');assert.equal(levee.provinces[lower].disaster,null);
  const kinds=new Set();
  for(let turn=0;turn<140;turn++){
    endTurn(g);
    for(const f of g.forecast){
      if(f.upstream!==undefined)continue;
      const season=(g.turn-1)%4,r=g.world.regions[f.region];kinds.add(f.kind);
      if(f.kind==='旱灾')assert.ok(season===0||season===1);
      if(f.kind==='洪水'){assert.ok(season===1||season===2);assert.ok(r.river||r.terrain==='河谷');}
      if(f.kind==='风暴'){assert.ok(season===1||season===2);assert.ok(r.port);}
    }
  }
  assert.ok(kinds.has('旱灾'));assert.ok(kinds.size>=2);
});
