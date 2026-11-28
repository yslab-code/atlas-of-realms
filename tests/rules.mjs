import test from 'node:test';
import assert from 'node:assert/strict';
import {generateWorld} from '../dist/world.js';
import {createGame,endTurn,isGame,objectives,order,previewOrder,tradeRoute} from '../dist/rules.js';

const snap=g=>JSON.parse(JSON.stringify(g));
const issue=(g,a)=>{const result=order(g,a);assert.ok(result.ok,result.message);};
const create=(scenario,story=scenario)=>createGame(generateWorld({seed:1024,scenario}),{player:0,story,disaster:0});
const next=(g,k)=>{for(let i=0;i<k;i++)endTurn(g);};

test('同一石门开局可分别签约、攻取关隘，确实运粮且留下不同国境',()=>{
 const g=create('tutorial'),pacific=snap(g),military=snap(g);
 assert.equal(objectives(g)[0].current,0);
 issue(pacific,{type:'treaty',kind:'passage',partner:1});
 issue(military,{type:'move',army:0,target:3});
 for(const state of [pacific,military]){
  const restored=snap(state);endTurn(restored);endTurn(state);
  assert.deepEqual(restored,state);assert.ok(state.story.ended);assert.equal(state.story.delivered,1);assert.ok(!state.modified);
 }
 assert.equal(pacific.world.regions[3].owner,1);assert.equal(military.world.regions[3].owner,0);
 assert.notEqual(pacific.victory,military.victory);
 next(g,8);assert.match(g.victory,/未能达成/);assert.equal(g.story.delivered,0);
});

test('政令拒绝与预览无副作用，批量治理、征募、培养与单一职务能结算',()=>{
 const g=create('tutorial'),n=g.nations[0],p=g.provinces[0],before=snap(g);
 assert.ok(!order(g,{type:'relief',regions:[0,3]}).ok);
 assert.ok(previewOrder(g,{type:'move',army:0,target:3}).ok);assert.deepEqual(g,before);
 issue(g,{type:'policy',regions:[0,7],tax:2});assert.equal(p.tax,2);
 const pop=p.population,troops=n.armies[0].troops;
 issue(g,{type:'recruit',region:0,amount:55});assert.equal(p.population,pop-55);assert.equal(n.armies[0].troops,troops+55);
 issue(g,{type:'appoint',talent:1,role:'scholar',target:-1});
 issue(g,{type:'appoint',talent:1,role:'governor',target:0});assert.equal(n.talents.filter(t=>t.role==='scholar').length,0);
 issue(g,{type:'train',focus:'science'});issue(g,{type:'build',region:0,building:'school'});
 issue(g,{type:'budget',army:1,education:3,water:1});issue(g,{type:'research',line:1});
 next(g,2);assert.equal(n.tech[1],1);assert.equal(n.talents.length,4);
 issue(g,{type:'research',line:1});next(g,10);assert.equal(n.tech[1],2);issue(g,{type:'build',region:0,building:'levee'});
});

test('真实交割、阻断与恢复：灾害控制路线，供需双方必须有货有钱',()=>{
 const g=create('tutorial');issue(g,{type:'treaty',partner:1,kind:'trade'});
 const action={type:'trade',partner:1,resource:'goods',amount:8,seasons:4,buy:true,via:[3]};
 issue(g,action);const contract=g.trades[0];endTurn(g);assert.ok(g.report.some(s=>s.includes('交割物资8')));
 g.forecast=[{region:3,kind:'洪水'}];endTurn(g);assert.equal(contract.blocked,3);assert.ok(g.report.some(s=>s.includes('未交割')));
 endTurn(g);endTurn(g);assert.ok(g.report.some(s=>s.includes('交割物资8')));assert.equal(g.trades.length,0);
 assert.equal(tradeRoute(g,0,1,[3]).includes(3),true);
 g.nations[0].gold=0;assert.equal(order(g,action).ok,false);
});

test('封关时赈济只覆盖可达省区，孤立军团实际从驻地取粮',()=>{
 const g=create('tutorial'),n=g.nations[0],depot=g.provinces[7],initial=depot.food;
 const blocked=order(g,{type:'relief',regions:[7]});
 assert.equal(blocked.ok,false);assert.equal(depot.food,initial);
 const reserve=n.grain;
 const mixed=order(g,{type:'relief',regions:[0,7]});
 assert.ok(mixed.ok);assert.match(mixed.message,/覆盖 1 区/);
 assert.equal(n.grain,reserve-30);assert.equal(depot.food,initial);
 issue(g,{type:'recruit',region:7,amount:100});
 const isolated={type:'move',army:1,target:4};
 depot.food=0;
 assert.equal(previewOrder(g,isolated).ok,false);
 assert.ok(n.grain>100);
 depot.food=initial;
 assert.match(previewOrder(g,isolated).message,/取驻地存粮/);
 issue(g,isolated);endTurn(g);
 assert.ok(g.report.some(s=>s.includes('从驻地粮仓取军粮 9')));
 assert.equal(g.world.regions[4].owner,0);
});

test('前线粮运按实际单位与结算季度计数，封路时入库不冒充送达',()=>{
 const g=create('changping'),front=g.story.landmarks[1];
 diplomat(g);
 const buy=(game,amount,seasons)=>issue(game,{type:'trade',partner:game.story.partner,resource:'grain',buy:true,amount,seasons});
 const tiny=snap(g),blocked=snap(g);
 buy(tiny,1,2);next(tiny,2);
 assert.equal(tiny.story.delivered,0);assert.ok(!tiny.story.ended);
 buy(blocked,4,4);buy(blocked,4,4);
 blocked.forecast=[{region:front,kind:'洪水'}];next(blocked,2);
 assert.equal(blocked.story.delivered,0);assert.ok(!blocked.story.ended);
 assert.ok(blocked.report.some(s=>s.includes('本季未能送达')));
 endTurn(blocked);assert.equal(blocked.story.delivered,1);
 endTurn(blocked);assert.equal(blocked.story.delivered,2);
 assert.match(blocked.story.ending,/战场持守/);
});

test('洪水期间故事与商队同受阻，退水后地图立即显示可通行',()=>{
 const g=create('tutorial');
 issue(g,{type:'treaty',partner:1,kind:'trade'});
 issue(g,{type:'trade',partner:1,resource:'goods',buy:true,amount:2,seasons:4,via:[3]});
 g.forecast=[{region:3,kind:'洪水'}];
 endTurn(g);assert.equal(g.trades[0].blocked,3);assert.equal(g.story.delivered,0);
 endTurn(g);
 assert.ok(g.report.some(s=>s.includes('本季未交割')));assert.equal(g.story.delivered,0);
 assert.equal(g.provinces[3].disaster,null);assert.equal(g.trades[0].blocked,null);
 assert.deepEqual(g.trades[0].route,tradeRoute(g,0,1,[3]));
 endTurn(g);assert.equal(g.story.delivered,1);
});

function diplomat(g){
 for(const c of g.world.countries)if(c.id!==g.player){
  for(const kind of ['trade','passage'])order(g,{type:'treaty',partner:c.id,kind});
 }
}
const originals={jiuchuan:'jiuchuan',changping:'changping',dingzu:'sanguo',duhai:'crossing'};
function clearStory(g){
 const s=g.story,n=g.nations[g.player],capital=g.world.countries[g.player].capital;
 diplomat(g);
 if(s.id==='changping'){
  issue(g,{type:'trade',partner:s.partner,resource:'grain',buy:true,amount:8,seasons:4});
 }else if(s.id==='dingzu'){
  issue(g,{type:'treaty',kind:'alliance',partner:s.partner});
  issue(g,{type:'build',building:'school',region:capital});
  issue(g,{type:'research',line:0});
 }
 while(!s.ended&&g.turn<=40){
  if(s.id==='jiuchuan'&&s.chapter===2&&!g.trades.length){
   const partner=g.world.regions[s.landmarks[1]].owner;
   issue(g,{type:'trade',partner,resource:'goods',amount:1,seasons:1,buy:true});
  }
  if(s.id==='jiuchuan'&&s.chapter===3&&!g.treaties.some(t=>t.kind==='alliance'&&(t.a===g.player||t.b===g.player))){
   issue(g,{type:'treaty',kind:'alliance',partner:g.world.regions[s.landmarks[1]].owner});
  }
  endTurn(g);
 }
 assert.ok(n.gold>=0);assert.ok(s.ended);assert.doesNotMatch(s.ending,/未能达成|失都/);assert.equal(g.modified,false);
}
for(const [story,scenario] of Object.entries(originals))for(const [kind,adapted] of [['original',false],['europe',true],['random',true]]){
 test(story+' 在 '+kind+' 可关闭修改器并通过目标',()=>{
  const w=generateWorld(adapted?{seed:703,kind,style:'islands',size:96,nations:5}:{seed:1024,scenario});
  clearStory(createGame(w,{player:0,story,adapted,disaster:.3}));
 });
}
test('长平另可收缩保存国力，守线与国家结局分别记录',()=>{
 const g=create('changping');
 issue(g,{type:'move',army:0,target:g.world.countries[g.player].capital});
 next(g,12);assert.match(g.story.ending,/战场收缩.*国家结局/);
});
test('AI 外交使团的提议只在玩家同意后生效',()=>{
 const g=create('tutorial');issue(g,{type:'tax',value:1});
 const request={type:'treaty',kind:'trade',partner:0};assert.ok(order(g,request,1).ok);
 assert.equal(g.treaties.length,0);assert.ok(g.offers[0].label.includes('通商'));
 const original=snap(g);
 issue(g,{type:'answer',offer:g.offers[0].id,accept:false});assert.equal(g.treaties.length,0);assert.equal(g.offers.length,0);
 issue(original,{type:'answer',offer:original.offers[0].id,accept:true});assert.equal(original.treaties[0].kind,'trade');
});
test('修改库存影响资源条件，无法代替地图控制，关闭与存读保留修改标志',()=>{
 for(const story of [undefined,'dingzu']){
  const g=createGame(generateWorld({scenario:'sanguo'}),{player:0,story});
  issue(g,{type:'modifier',enabled:true});issue(g,{type:'edit',resource:'grain',value:65000});
  issue(g,{type:'modifier',enabled:false});const saved=snap(g);assert.ok(isGame(saved));
  assert.ok(saved.modified);assert.ok(!saved.modifier);assert.equal(saved.nations[0].grain,65000);
  if(story){assert.equal(objectives(saved)[2].current,0);assert.equal(objectives(saved)[3].current,65000);}
  endTurn(saved);assert.equal(saved.victory,'');
 }
});
test('480 区 32 国连续 300 季，中途存读保持整局一致',()=>{
 const w=generateWorld({size:480,nations:32,seed:9317,kind:'random',style:'islands'}),g=createGame(w,{player:4,victory:'score'});
 next(g,137);const restored=snap(g);assert.ok(isGame(restored));next(g,163);next(restored,163);
 assert.deepEqual(g,restored);assert.equal(g.turn,301);assert.match(g.victory,/国力评比/);
 for(const n of g.nations)for(const r of ['gold','grain','goods','research'])assert.ok(Number.isFinite(n[r])&&n[r]>=0);
});
test('统一和跨区商贸均须连续八季，胜利后仍可推进',()=>{
 for(const mode of ['unity','trade']){
  const g=createGame(generateWorld({size:80,nations:5,seed:22}),{player:0,victory:mode,disaster:0});
  if(mode==='unity'){for(const r of g.world.regions)r.owner=0;}else diplomat(g);
  next(g,7);assert.equal(g.victory,'');endTurn(g);assert.ok(g.victory);endTurn(g);assert.equal(g.turn,10);
 }
});
