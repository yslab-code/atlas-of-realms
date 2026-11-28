import test from 'node:test';
import assert from 'node:assert/strict';
import {generateWorld} from '../dist/world.js';
import {createGame,endTurn,order,previewOrder} from '../dist/rules.js';

const copy=g=>JSON.parse(JSON.stringify(g));
const issue=(g,a)=>{const r=order(g,a);assert.ok(r.ok,r.message);return r.message;};
const roster=n=>n.talents.map(t=>[t.name,t.skill,t.retire]);
const world=seed=>generateWorld({seed,size:80,nations:5,kind:'random'});

test('虚构人才按种子与国家生成，平行剧本沿用本地人物，历史原版保留实名',()=>{
 const w=world(2048),free=createGame(w,{player:0}),again=createGame(w,{player:0});
 const adapted=createGame(w,{player:0,adapted:true,story:'changping'}),different=createGame(world(2049),{player:0});
 assert.deepEqual(roster(free.nations[0]),roster(again.nations[0]));
 assert.deepEqual(roster(free.nations[0]),roster(adapted.nations[0]));
 assert.notDeepEqual(roster(free.nations[0]),roster(free.nations[1]));
 assert.notDeepEqual(roster(free.nations[0]),roster(different.nations[0]));
 const historical=createGame(generateWorld({scenario:'changping'}),{player:0,story:'changping'});
 assert.deepEqual(historical.nations[0].talents.map(t=>t.name),['赵胜','虞卿','廉颇']);
 for(const g of [free,again]){
  issue(g,{type:'budget',army:1,water:1,education:3});issue(g,{type:'train',focus:'military'});
  for(let i=0;i<3;i++)endTurn(g);
 }
 assert.equal(free.nations[0].talents.length,4);assert.deepEqual(roster(free.nations[0]),roster(again.nations[0]));
});

test('学者预览显示的原工期与任后工期分别符合真实结算，预览保留原状态',()=>{
 const g=createGame(world(508),{player:0,disaster:0}),n=g.nations[0];n.research=0;
 issue(g,{type:'research',line:1});const original=copy(g);
 const appoint={type:'appoint',talent:1,role:'scholar',target:-1};
 const before=previewOrder(g,appoint).message;assert.deepEqual(g,original);
 const actual=issue(g,appoint);assert.equal(before,actual);
 const elapsed=game=>{const start=game.turn;while(game.nations[0].tech[1]===0&&game.turn<20)endTurn(game);return game.turn-start;};
 const ordinary=elapsed(original),boosted=elapsed(g);assert.ok(boosted<ordinary);
 assert.ok(actual.includes('在研疏渠预计 '+ordinary+' → '+boosted+' 季'),actual);
});

test('将领预览显示的行军总粮耗与两份存档实际支出一致',()=>{
 const g=createGame(world(508),{player:0,disaster:0}),n=g.nations[0],unit=n.armies[0];
 const dest=g.world.regions[unit.region].neighbors.find(id=>g.world.regions[id].owner===g.player);assert.notEqual(dest,undefined);
 const ordinary=copy(g),standing=copy(g),a={type:'appoint',talent:2,role:'general',target:unit.id};
 const text=previewOrder(g,a).message;assert.deepEqual(g,ordinary);assert.equal(issue(g,a),text);
 for(const moving of [ordinary,g])issue(moving,{type:'move',army:unit.id,target:dest});
 endTurn(standing);endTurn(ordinary);endTurn(g);assert.equal(g.nations[0].armies[0].region,dest);
 const upkeep=Math.ceil(unit.troops/42),sameTax=standing.nations[0].grain+upkeep;
 const before=sameTax-ordinary.nations[0].grain,after=sameTax-g.nations[0].grain;
 assert.ok(before>after);assert.ok(text.includes('驻防每季 '+upkeep+' 粮，行军每季总需 '+before+' → '+after+' 粮'),text);
});
