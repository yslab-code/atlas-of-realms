import test from 'node:test';
import assert from 'node:assert/strict';
import {storyDecision} from '../dist/stories.js';
import {generateWorld} from '../dist/world.js';
import {createGame,endTurn,isGame,objectives,order,previewOrder,recordSeasonEvent,tradeRoute} from '../dist/rules.js';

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

test('季度事件满额时，后来发生的玩家失城仍进入战报并保留结算顺序',()=>{
 const g=create('tutorial');
 for(let i=0;i<28;i++)recordSeasonEvent(g,{kind:'governance',actorNation:1,major:true,title:'外邦政务'+i,summary:''});
 recordSeasonEvent(g,{kind:'capture',actorNation:1,targetNation:0,major:true,title:'京畿失守',summary:''});
 assert.equal(g.seasonEvents.length,28);
 assert.equal(g.seasonEvents[0].title,'外邦政务1');
 assert.equal(g.seasonEvents.at(-1).title,'京畿失守');
 assert.ok(g.seasonEvents.at(-1).isPlayerInvolved);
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
 const delivery=g.seasonEvents.find(e=>e.subkind==='trade'&&e.amount===8);
 assert.deepEqual(delivery.route,[...contract.route].reverse());
 assert.equal(delivery.from,g.world.countries[contract.seller].capital);
 assert.equal(delivery.region,g.world.countries[contract.buyer].capital);
 g.forecast=[{region:3,kind:'洪水'}];endTurn(g);assert.equal(contract.blocked,3);assert.ok(g.report.some(s=>s.includes('未交割')));
 assert.ok(!g.seasonEvents.some(e=>e.subkind==='trade'&&e.amount===8));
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
 const g=create('changping'),front=g.story.landmarks[1],cap=g.story.landmarks[0];
 issue(g,{type:'storyChoice',event:'command',choice:'hold'});
 issue(g,{type:'recruit',region:cap,amount:150});issue(g,{type:'recruit',region:front,amount:60});
 assert.equal(order(g,{type:'treaty',partner:g.story.partner,kind:'trade'}).ok,false);
 next(g,2);issue(g,{type:'storyChoice',event:'aid',choice:'pledge'});
 issue(g,{type:'treaty',partner:g.story.partner,kind:'trade'});
 const buy=(game,amount,seasons)=>issue(game,{type:'trade',partner:game.story.partner,resource:'grain',buy:true,amount,seasons});
 const tiny=snap(g),blocked=snap(g),clear=snap(g);
 buy(tiny,1,2);next(tiny,2);
 assert.equal(tiny.story.delivered,0);assert.ok(!tiny.story.ended);
 for(const run of [blocked,clear]){buy(run,4,6);buy(run,4,6);}
 next(clear,3);
 assert.equal(clear.turn-1,5);assert.equal(clear.story.delivered,3);
 assert.match(clear.story.ending,/战场持守/);
 blocked.forecast=[{region:front,kind:'洪水'}];next(blocked,2);
 assert.equal(blocked.story.delivered,0);assert.ok(!blocked.story.ended);
 assert.ok(blocked.report.some(s=>s.includes('8 已入国库')&&s.includes('洪水封路')&&s.includes('本季未能送达')));
 endTurn(blocked);assert.equal(blocked.story.delivered,1);
 endTurn(blocked);assert.equal(blocked.story.delivered,2);assert.equal(blocked.story.ended,false);
 endTurn(blocked);assert.equal(blocked.story.delivered,3);
 assert.match(blocked.story.ending,/战场持守/);assert.equal(blocked.turn-1,7);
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
 for(const c of g.world.countries)if(c.id!==g.player)for(const kind of ['trade','passage'])order(g,{type:'treaty',partner:c.id,kind});
}
function clearHistoricStory(g){
 const n=g.nations[0],s=g.story,[capital,front]=s.landmarks;
 while(!s.ended&&g.turn<=s.deadline){
  const event=storyDecision(g);
  if(event){const id=event.id==='envoy'?'gifts':event.options[0].id;issue(g,{type:'storyChoice',event:event.id,choice:id});}
  if(g.turn===1)issue(g,{type:'appoint',talent:2,role:'general',target:0});
  for(const c of g.world.countries)if(c.id!==0){
   if(c.id===s.partner)order(g,{type:'treaty',partner:c.id,kind:s.id==='dingzu'?'alliance':'trade'});
   order(g,{type:'treaty',partner:c.id,kind:'passage'});
  }
  if(s.id==='changping'){
   if(!g.trades.some(t=>t.buyer===0&&t.seller===s.partner&&t.resource==='grain'))
    order(g,{type:'trade',partner:s.partner,resource:'grain',amount:12,seasons:6,buy:true});
   if(g.turn===1){issue(g,{type:'recruit',region:capital,amount:150});issue(g,{type:'recruit',region:front,amount:60});}
  }else{
   if(g.turn===1){issue(g,{type:'recruit',region:front,amount:95});issue(g,{type:'recruit',region:capital,amount:90});}
   if(!s.adapted){
    const cede=g.world.regions.find(r=>r.owner===0&&r.id!==capital&&r.id!==front&&r.neighbors.some(k=>g.world.regions[k].owner===1));
    if(cede)order(g,{type:'treaty',partner:1,kind:'peace',indemnity:40,cede:cede.id});
   }
   if(!g.provinces[capital].buildings.school)order(g,{type:'build',building:'school',region:capital});
   if(n.studying===null&&n.tech[0]+n.tech[1]<2)order(g,{type:'research',line:n.tech[0]?1:0});
   if(g.provinces[front].food<18)order(g,{type:'relief',regions:[front]});
  }
  endTurn(g);
 }
 assert.ok(s.ended&&!g.modified&&g.nations[0].gold>=0);
 assert.match(s.ending,s.id==='changping'?/战场持守/:/固本/);
 assert.equal(g.world.regions[front].owner,0);
 if(s.id==='changping')assert.ok(s.delivered>=3&&s.chronicle.choices.aid);
 else assert.ok(s.chronicle.supplied>=3&&s.chronicle.choices.envoy);
}
for(const [story,scenario] of Object.entries({changping:'changping',dingzu:'sanguo'}))for(const [kind,adapted] of [['original',false],['europe',true],['random',true]]){
 test(story+' 在 '+kind+' 可通过实际财政、军政和盟约决策达成结局',()=>{
  const w=generateWorld(adapted?{seed:703,kind,style:'islands',size:96,nations:5}:{seed:1024,scenario});
  clearHistoricStory(createGame(w,{player:0,story,adapted,disaster:.3}));
 });
}
test('长平须实际迁民并撤回主力才能实现保民路线',()=>{
 const g=create('changping'),[capital,front]=g.story.landmarks;
 const passive=snap(g);next(passive,16);assert.doesNotMatch(passive.story.ending,/战场收缩/);
 issue(g,{type:'storyChoice',event:'command',choice:'hold'});issue(g,{type:'recruit',region:capital,amount:110});
 const demobilized=snap(g);
 issue(g,{type:'move',army:0,target:capital});
 issue(demobilized,{type:'demobilize',army:0,amount:135});
 for(const run of [g,demobilized]){
  for(let i=0;i<16&&!run.story.ended;i++){
   diplomat(run);
   const event=storyDecision(run);
   if(event)issue(run,{type:'storyChoice',event:event.id,choice:event.id==='evacuation'?'escort':event.options[0].id});
   const army=run.nations[0].armies.find(a=>a.id===0);if(army?.region===capital)order(run,{type:'defend',army:0});
   order(run,{type:'treaty',partner:1,kind:'peace',indemnity:92});
   endTurn(run);
  }
  assert.equal(run.story.chronicle.evacuated,120);
  assert.equal(run.modified,false);
 }
 assert.match(g.story.ending,/战场收缩.*国家结局/);assert.equal(g.turn-1,8);
 assert.equal(g.nations[0].armies.filter(a=>a.region===capital).reduce((sum,a)=>sum+(a.frontlineTroops??0),0),135);
 assert.equal(demobilized.outcome,'defeat','仅在都城募集替代守军不能冒充前线主力生还');
 assert.match(demobilized.story.ending,/来自前线的兵员 0\/120/);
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
 assert.deepEqual(g,restored);assert.equal(g.turn,301);assert.match(g.victory,/国力评比|失国/);
 for(const n of g.nations)for(const r of ['gold','grain','goods','research'])assert.ok(Number.isFinite(n[r])&&n[r]>=0);
});
test('统一和跨区商贸均须连续八季，胜利后仍可推进',()=>{
 for(const mode of ['unity','trade']){
  const g=createGame(generateWorld({size:80,nations:5,seed:22}),{player:0,victory:mode,disaster:0});
  if(mode==='unity'){for(const r of g.world.regions)r.owner=0;}else{
   diplomat(g);
   issue(g,{type:'trade',partner:1,buy:true,resource:'goods',amount:2,seasons:8});
  }
  next(g,7);assert.equal(g.victory,'');endTurn(g);assert.ok(g.victory);endTurn(g);assert.equal(g.turn,10);
 }
});
