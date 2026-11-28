import assert from "node:assert/strict";
import test from "node:test";
import { generateWorld } from "../dist/world.js";

function reach(regions,start,allowed=()=>true) {
  const result=new Set([start]), queue=[start];
  for(let i=0;i<queue.length;i++) for(const n of regions[queue[i]].neighbors)
    if(!result.has(n)&&allowed(n)){result.add(n);queue.push(n);}
  return result;
}
function checkWorld(world) {
  const {regions,countries,seaLanes,options}=world;
  assert.equal(regions.length,options.size);
  assert.equal(countries.length,options.nations);
  assert.equal(new Set(countries.map(c=>c.capital)).size,countries.length);
  assert.equal(new Set(regions.map(r=>r.name)).size,regions.length);
  for(const c of countries) {
    assert.equal(regions[c.capital].owner,c.id);
    assert.ok(regions[c.capital].neighbors.length && regions[c.capital].hub);
  }
  for(const [i,r] of regions.entries()) {
    assert.equal(r.id,i);assert.ok(countries[r.owner]);
    assert.ok(r.polygon.length>2);
    for(const [x,y] of r.polygon) assert.ok(x>=0&&y>=0&&x<=1&&y<=1);
    assert.equal(new Set(r.neighbors).size,r.neighbors.length);
    for(const j of r.neighbors) {
      assert.notEqual(j,i);assert.ok(regions[j].neighbors.includes(i));
    }
  }
  assert.equal(reach(regions,0).size,regions.length);
  for(const [a,b] of seaLanes) assert.ok(regions[a].port&&regions[b].port&&regions[a].neighbors.includes(b));
}
function landArea(w) {
  let doubleArea=0;
  for(const {polygon} of w.regions) for(const [i,a] of polygon.entries()) {
    const b=polygon[(i+1)%polygon.length];doubleArea+=a[0]*b[1]-a[1]*b[0];
  }
  return doubleArea/2;
}
test("100 sequential seeds own every region and connect every capital and island",()=>{
  for(let seed=0;seed<100;seed++) {
    const large=seed%3===0;
    const o={seed,style:seed%2?"islands":"continent",size:large?480:320,nations:large?32:24,
      landRatio:[.2,.35,.5,.7,.85][seed%5]};
    const w=generateWorld(o);checkWorld(w);
    assert.ok(Math.abs(landArea(w)-o.landRatio)<.03);
    for(const c of w.countries) {
      const own=w.regions.filter(r=>r.owner===c.id).length;
      assert.equal(reach(w.regions,c.capital,id=>w.regions[id].owner===c.id).size,own);
    }
  }
});
test("the same options reproduce geometry and ownership, the seed changes coasts",()=>{
  const o={seed:817,style:"islands",size:320,landRatio:.45};
  const a=generateWorld(o),b=generateWorld(o),c=generateWorld({...o,seed:818});
  assert.deepEqual(a,b);
  assert.notDeepEqual(a.regions.map(r=>r.polygon),c.regions.map(r=>r.polygon));
  assert.notEqual(landArea(a),landArea(c));
  assert.ok(a.seaLanes.length);
});
test("six preset maps and four original stories each form a connected playable world",()=>{
  for(const kind of ["east","asia","europe","china","global","parallel"]) checkWorld(generateWorld({kind}));
  for(const scenario of ["changping","sanguo","jiuchuan","crossing"]) checkWorld(generateWorld({scenario}));
  const shu=generateWorld({scenario:"sanguo"}),zhao=generateWorld({scenario:"changping"});
  assert.deepEqual(shu.countries.map(c=>shu.regions[c.capital].name),["成都","洛阳","建业"]);
  assert.equal(shu.regions.find(r=>r.name==="汉中").owner,0);
  assert.equal(zhao.regions[zhao.countries[0].capital].name,"邯郸");
  assert.equal(zhao.regions.find(r=>r.name==="长平").owner,0);
});
test("eight-region map has one pass to the grain reserve",()=>{
  const w=generateWorld({scenario:"tutorial"});checkWorld(w);
  const home=w.countries[0].capital, depot=w.regions.find(r=>r.name==="丰仓"),gate=w.regions.find(r=>r.name==="石门关");
  assert.equal(depot.owner,0);assert.equal(gate.owner,1);
  assert.ok(!reach(w.regions,home,n=>n!==gate.id).has(depot.id));
  assert.ok(reach(w.regions,home,n=>w.regions[n].owner===0||n===gate.id).has(depot.id));
});
