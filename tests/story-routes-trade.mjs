import test from 'node:test';
import assert from 'node:assert/strict';
import {generateWorld} from '../dist/world.js';
import {createGame,downstreamRegion,endTurn,hasPact,objectives,order} from '../dist/rules.js';
import {storyDecision} from '../dist/stories.js';

const newGame=(story,map)=>createGame(generateWorld(map==='original'?
  {seed:1024,scenario:story==='jiuchuan'?'jiuchuan':'crossing'}:
  {seed:703,kind:map,style:'islands',size:96,nations:5}),{player:0,story,adapted:map!=='original',disaster:.3});
function decide(g){
  const d=storyDecision(g);
  if(d){const a=order(g,{type:'storyChoice',event:d.id,choice:d.options[0].id});assert.ok(a.ok,a.message);}
}
function sign(g,kind){
  if(!hasPact(g,g.player,g.story.partner,[kind]))order(g,{type:'treaty',kind,partner:g.story.partner});
}
for(const map of ['original','europe','random']){
  test('九川 '+map+'：防洪、救济、足量履约与会盟分别推进，原种子可正常通关',()=>{
    const g=newGame('jiuchuan',map),s=g.story,[,gate,,,up,down]=s.landmarks;
    assert.ok(up!==undefined&&down!==undefined);
    assert.equal(downstreamRegion(g,up),down);
    assert.equal(g.provinces[up].disaster?.kind,'洪水');
    assert.ok(g.forecast.some(f=>f.upstream===up&&f.region===down));
    let tradeStart=0,congress=0;
    for(let i=0;i<40&&!s.ended;i++){
      decide(g);sign(g,'trade');
      if(s.chapter===2&&!g.trades.some(t=>t.buyer===g.player&&t.seller===s.partner)){
        const agreement=order(g,{type:'trade',resource:'goods',partner:s.partner,buy:true,amount:12,seasons:3,via:[gate]});
        if(agreement.ok)tradeStart=g.turn;
      }
      if(s.chapter===3){if(!congress)congress=g.turn;sign(g,'alliance');}
      endTurn(g);
    }
    assert.match(s.ending,/会盟/);
    assert.ok(tradeStart>2);assert.ok(congress>=tradeStart+3);assert.ok(g.turn>=congress+3);
    assert.equal(s.chronicle.volume,36);assert.equal(s.chronicle.tradeStreak,3);
    assert.equal(s.chapters.length,2);assert.equal(g.modified,false);
  });
  test('渡海 '+map+'：通路确经咽喉，通行证本身不移交粮食，签约后实际支付四批粮款',()=>{
    const g=newGame('duhai',map),s=g.story,[home,gate,source]=s.landmarks;
    assert.notEqual(home,source);
    assert.ok(g.world.regions[home].neighbors.includes(gate));
    assert.ok(g.world.regions[gate].neighbors.includes(source));
    // Removing the gate must lengthen the two-hop route or disconnect its ends.
    const alternative=new Set(g.world.regions[home].neighbors.filter(id=>id!==gate));
    assert.ok(!alternative.has(source));
    assert.ok(!g.world.regions[source].neighbors.some(id=>alternative.has(id)));
    sign(g,'passage');endTurn(g);
    assert.equal(s.delivered,0);
    let shipments=0;
    for(let i=0;i<20&&!s.ended;i++){
      decide(g);sign(g,'passage');endTurn(g);
      for(const line of g.report){
        const match=line.match(/送粮 (\d+) 至.+，粮款 (\d+) 金、运费 (\d+) 金/);
        if(match){assert.ok(Number(match[1])>=12);assert.ok(Number(match[2])>=Number(match[1]));assert.equal(Number(match[3]),5);shipments++;}
      }
    }
    assert.equal(shipments,4);assert.equal(s.delivered,4);
    assert.ok(s.chronicle.choices.pilots);assert.match(s.ending,/通粮/);
    assert.equal(g.modified,false);assert.equal(objectives(g)[0].current,1);
  });
}
