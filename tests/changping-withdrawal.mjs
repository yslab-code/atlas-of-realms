import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, endTurn, objectives, order, recoverLegacyState } from '../dist/rules.js';
import { generateWorld } from '../dist/world.js';

const newGame=()=>createGame(generateWorld({scenario:'changping',seed:1024}),{player:0,story:'changping',disaster:0});
function issue(g,a){const result=order(g,a);assert.ok(result.ok,result.message);}
test('长平前军按在籍人数分合与往返，外地驻军不重复计人',()=>{
 const g=newGame(),[capital,front]=g.story.landmarks;
 const n=g.nations[0],active=()=>n.armies.reduce((sum,a)=>sum+(a.frontlineTroops??0),0);
 const arrived=()=>objectives(g).find(o=>o.text.includes('来自前线的兵员')).current;
 issue(g,{type:'storyChoice',event:'command',choice:'hold'});
 issue(g,{type:'treaty',partner:1,kind:'peace',indemnity:92});
 assert.equal(active(),135);assert.equal(arrived(),0);
 issue(g,{type:'dispatch',army:0,target:capital,amount:45});
 const column=n.armies.find(a=>a.parentArmy===0);
 assert.equal(column.frontlineTroops,45);assert.equal(active(),135);
 issue(g,{type:'cancelOrder',army:column.id});assert.equal(active(),135);
 issue(g,{type:'recruit',region:capital,amount:50});
 const guest=n.armies.find(a=>a.region===capital);
 const moveTo=(a,rid)=>{
  issue(g,{type:'move',army:a.id,target:rid});
  for(let t=0;t<4&&a.region!==rid;t++)endTurn(g);
  assert.equal(a.region,rid);
 };
 moveTo(guest,front);assert.equal(guest.frontlineTroops??0,0);
 issue(g,{type:'merge',army:guest.id});assert.equal(active(),135);
 const before=guest.troops;
 issue(g,{type:'demobilize',army:guest.id,amount:20});
 const remaining=135-Math.round(135*20/before);
 assert.equal(active(),remaining);
 moveTo(guest,capital);assert.equal(arrived(),active());assert.ok(arrived()>0&&arrived()<=remaining);
 const staging=g.world.regions[capital].neighbors.find(i=>g.world.regions[i].owner===g.player);
 assert.notEqual(staging,undefined);
 moveTo(guest,staging);assert.equal(arrived(),0);
 moveTo(guest,capital);assert.equal(arrived(),active());assert.ok(arrived()>0&&arrived()<=remaining);
});
test('旧长平存档只恢复可辨识前军一次，保留已结案历史',()=>{
 const old=newGame();
 delete old.story.chronicle.frontlineTracked;
 for(const a of old.nations[0].armies)delete a.frontlineTroops;
 recoverLegacyState(old);recoverLegacyState(old);
 assert.equal(old.nations[0].armies[0].frontlineTroops,135);
 assert.equal(old.nations[0].armies[1].frontlineTroops,undefined);
 old.story.ended=true;delete old.story.chronicle.frontlineTracked;
 recoverLegacyState(old);
 assert.equal(old.story.chronicle.frontlineTracked,undefined);
});
