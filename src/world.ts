import { historicalTowns, type Town } from "./historical-towns.js";
import { atlas } from "./geography.js";

export type MapKind = "random" | "east" | "asia" | "europe" | "china" | "global" | "parallel";
export type Scenario = "tutorial" | "jiuchuan" | "changping" | "sanguo" | "crossing";
export type Point = [number, number];
export interface WorldOptions {
  seed: number; kind: MapKind; style: "continent" | "islands"; size: number;
  nations: number; landRatio: number; disasters: number; scenario?: Scenario;
}
export interface Region {
  id: number; name: string; owner: number; x: number; y: number; terrain: string;
  neighbors: number[]; port: boolean; hub: boolean; macro: number; polygon: Point[]; holes?: Point[][]; river: boolean; riverTo?:number;
}
export interface Country { id: number; name: string; capital: number }
export interface World {
  version: number; seed: number; kind: MapKind; options: WorldOptions; regions: Region[];
  countries: Country[]; seaLanes: Point[]; rivers?: Point[][];
}

const W = 176, H = 104, N = W * H, STRIDE = W + 1;
const DEFAULTS: WorldOptions = {
  seed: 1024, kind: "random", style: "continent", size: 320, nations: 24, landRatio: .52, disasters: 1
};
const round = (x: number) => Math.round(x * 100000) / 100000;
const bound = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const square = (x: number) => x * x;
const distance = (a: Region, b: Region) => square((a.x - b.x)*W) + square((a.y - b.y)*H);
const pref = [..."云松青丹玄玉洛星鹤兰岚临白汀海竹秋南东平"];
const suff = [..."溪泉阳湾岳陵川洲原渡城岭谷山泽浦亭坞塘渚津关陂"];
const countryPrefixes=[..."云清昭澜苍岭桐安西玄映南北石临长燕河星鹤芳松朔鸣霁秋岚远荷玉扶栖"];
const countrySuffixes=[..."岫浦陵州梧越丘津岐泽川棠原梁沅溪"];

function hash(x: number, y: number, seed: number): number {
  let v = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
function noise(x: number, y: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const smooth = (v: number) => v*v*(3-2*v);
  const u = smooth(x-i), v = smooth(y-j);
  return (hash(i,j,seed)*(1-u)+hash(i+1,j,seed)*u)*(1-v)
    +(hash(i,j+1,seed)*(1-u)+hash(i+1,j+1,seed)*u)*v;
}
function normalized(input: Partial<WorldOptions>): WorldOptions {
  const o = { ...DEFAULTS, ...input };
  for (const key of ["size","seed","nations","landRatio","disasters"] as const)
    if (!Number.isFinite(o[key])) throw Error("世界参数必须是有限数值");
  o.seed = o.seed >>> 0;
  o.size = bound(Math.round(o.size),8,480);
  o.nations = bound(Math.round(o.nations),2,Math.min(o.size,32));
  o.landRatio = bound(o.landRatio,.2,.85);
  o.disasters = bound(o.disasters,0,2);
  if (o.scenario === "tutorial") Object.assign(o,{kind:"east",size:8,nations:2});
  if (o.scenario === "changping") Object.assign(o,{kind:"china",size:84,nations:7});
  if (o.scenario === "sanguo") Object.assign(o,{kind:"china",size:96,nations:3});
  if (o.scenario === "jiuchuan") Object.assign(o,{kind:"east",size:72,nations:5});
  if (o.scenario === "crossing") Object.assign(o,{kind:"parallel",size:80,nations:5});
  return o;
}

function fillLand(o: WorldOptions): Uint8Array {
  const mask = new Uint8Array(N);
  const key = o.scenario === "changping" || o.scenario === "sanguo" ? o.scenario : o.kind;
  if (atlas[key]) {
    atlas[key].rows.forEach((runs,y) => {
      for (let i=0;i<runs.length;i+=2)
        mask.fill(runs[i+1], y*W+runs[i], y*W+(runs[i+2]??W));
    });
    return mask;
  }
  const seed = o.kind === "east" ? 118 : o.kind === "parallel" ? 148 : o.seed;
  const islands = o.kind === "parallel" || (o.kind === "random" && o.style === "islands");
  const frequency = islands ? 8 : 3.2;
  const ratio = o.kind === "random" ? o.landRatio : islands ? .43 : .66;
  const scores = new Float64Array(N);
  for (let p=0;p<N;p++) {
    const x=(p%W+.5)/W, y=(Math.floor(p/W)+.5)/H;
    const edge = Math.min(x,1-x,y*.7,(1-y)*.7);
    scores[p]=noise(x*frequency,y*frequency*.65,seed)*.57+
      noise(x*frequency*2.2,y*frequency*1.45,seed^817)*.28+
      noise(x*frequency*6.8,y*frequency*4.4,seed^912)*.15
      - Math.max(0,.075-edge)*5;
  }
  const sorted = scores.slice().sort(), cutoff = sorted[Math.floor(N*(1-ratio))];
  for (let p=0;p<N;p++) mask[p] = +(scores[p]>=cutoff);
  return mask;
}

// Padded indices are avoided in the mask so the offline geography and live generation share coordinates.
function sides(p:number): number[] {
  return [p%W>0?p-1:-1,p%W<W-1?p+1:-1,p>=W?p-W:-1,p<N-W?p+W:-1];
}
function components(mask: Uint8Array,size:number): number[][] {
  const seen = new Uint8Array(N), groups: number[][]=[];
  for (let p=0;p<N;p++) {
    if (!mask[p] || seen[p]) continue;
    const queue=[p]; seen[p]=1;
    for (let i=0;i<queue.length;i++)
      for (const n of sides(queue[i])) if (n>=0 && mask[n]===mask[p] && !seen[n]) {
        seen[n]=1; queue.push(n);
      }
    groups.push(queue);
  }
  groups.sort((a,b)=>b.length-a.length);
  const keep=groups.filter((g,i)=>i<size && g.length>=3);
  const retained=new Set(keep);
  for (const g of groups) if (!retained.has(g)) for (const p of g) mask[p]=0;
  return keep;
}

// Each disconnected island starts with a seat. Progressive farthest-point sampling then
// distributes additional seats over the actual land area without stranding unclaimed islands.
function regionSeats(groups:number[][], count:number, seed:number, anchors:number[]=[]): number[] {
  const land=groups.flat(), distances=new Float64Array(N); distances.fill(Infinity);
  const seats:number[]=[];
  function seat(p:number) {
    seats.push(p);
    const x=p%W,y=Math.floor(p/W);
    for (const q of land) {
      const d=square(x-q%W)+square(y-Math.floor(q/W));
      if (d<distances[q]) distances[q]=d;
    }
  }
  for (const p of anchors) seat(p);
  for (let i=0;i<groups.length;i++) if(!groups[i].some(p=>anchors.includes(p))) {
    seat(groups[i][Math.floor(hash(i,7,seed)*groups[i].length)]);
  }
  const jitter = new Float64Array(N);
  for (const p of land) jitter[p]=.55+.45*hash(p,40,seed);
  while (seats.length<count) {
    let max=-1,next=-1;
    for (const p of land) {
      const score=distances[p]*jitter[p];
      if (score>max) {max=score;next=p;}
    }
    if (max<=0) throw Error("地图可用陆地不足");
    seat(next);
  }
  return seats;
}

function survey(mask:Uint8Array,seats:number[],seed:number): Int16Array {
  const labels=new Int16Array(N); labels.fill(-1);
  const costs=new Int32Array(N); costs.fill(0x7fffffff);
  // Dial's algorithm. Positive integer movement costs keep every province connected to its seat.
  const buckets:number[][]=[[]];
  seats.forEach((p,id)=>{labels[p]=id;costs[p]=0;buckets[0].push(p);});
  for (let cost=0;cost<buckets.length;cost++) {
    const bucket=buckets[cost];
    if (!bucket) continue;
    for (const p of bucket) {
      if (costs[p]!==cost) continue;
      for (const q of sides(p)) {
        if (q<0 || mask[q]!==mask[p]) continue;
        const next=cost+8+Math.floor(hash(p,q,seed)*8);
        if (next>=costs[q]) continue;
        costs[q]=next; labels[q]=labels[p];
        (buckets[next]??=[]).push(q);
      }
    }
  }
  return labels;
}

function trace(edges:Map<number,number[]>, maskAt:(x:number,y:number)=>number) {
  let largest:Point[]=[], largestArea=0;
  const holes:Point[][]=[];
  while (edges.size) {
    const start=edges.keys().next().value as number;
    let current=start;
    const loop:Point[]=[];
    do {
      const x=current%STRIDE,y=Math.floor(current/STRIDE);
      const a=maskAt(x-1,y-1),b=maskAt(x,y-1),c=maskAt(x,y),d=maskAt(x-1,y);
      const div=+(a!==b) + +(b!==c) + +(c!==d) + +(d!==a);
      // Shared corners depend on all four incident cells, so both provinces draw the identical edge.
      const dx=div===2 ? (+ (b!==c) - +(a!==d))*.28 : 0;
      const dy=div===2 ? (+ (c!==d) - +(a!==b))*.28 : 0;
      loop.push([round((x+dx)/W),round((y+dy)/H)]);
      const options=edges.get(current);
      if (!options?.length) throw Error("地图边线未闭合");
      const next=options.pop()!;
      if (!options.length) edges.delete(current);
      current=next;
    } while(current!==start);
    let area=0;
    for(let i=0;i<loop.length;i++) {
      const a=loop[i],b=loop[(i+1)%loop.length]; area+=a[0]*b[1]-a[1]*b[0];
    }
    // Remove intermediate points of horizontal and vertical spans to reduce save and draw costs.
    const vertices=loop.filter((b,i,all)=>{
      const a=all[(i+all.length-1)%all.length],c=all[(i+1)%all.length];
      return !(a[0]===b[0] && b[0]===c[0] || a[1]===b[1] && b[1]===c[1]);
    });
    if (area>largestArea) {largestArea=area; largest=vertices;}
    else if(area<0) holes.push(vertices);
  }
  return holes.length ? {polygon:largest,holes} : {polygon:largest};
}

function extractRegions(labels:Int16Array, seats:number[], seed:number) {
  const outlines=seats.map(()=>new Map<number,number[]>());
  const adj=seats.map(()=>new Set<number>()), coast=new Uint8Array(seats.length);
  const maskAt=(x:number,y:number)=>x<0||x>=W||y<0||y>=H ? -1 : labels[y*W+x];
  for(let p=0;p<N;p++) {
    const id=labels[p]; if(id<0) continue;
    const x=p%W,y=Math.floor(p/W),v=y*STRIDE+x, outline=outlines[id];
    const edge=(other:number,a:number,b:number)=>{
      if(other===id) return;
      if(other<0) coast[id]=1; else adj[id].add(other);
      const out=outline.get(a); if(out) out.push(b); else outline.set(a,[b]);
    };
    edge(maskAt(x,y-1),v,v+1);edge(maskAt(x+1,y),v+1,v+1+STRIDE);
    edge(maskAt(x,y+1),v+1+STRIDE,v+STRIDE);edge(maskAt(x-1,y),v+STRIDE,v);
  }
  const offset=Math.floor(hash(seed,21,63)*pref.length*suff.length);
  const regions:Region[]=seats.map((p,id)=>{
    const x=(p%W+.5)/W, y=(Math.floor(p/W)+.5)/H;
    const elevation=noise(x*5,y*3,seed^335)*.65+noise(x*15,y*9,seed^623)*.35;
    const index=offset+id*17;
    const name=pref[index%pref.length]+suff[Math.floor(index/pref.length)%suff.length]+(id>=pref.length*suff.length?"郡":"");
    return {id,name,x:round(x),y:round(y),owner:-1,neighbors:[...adj[id]].sort((a,b)=>a-b),
      terrain:elevation>.68?"山地":elevation>.52?"丘陵":elevation<.33?"林地":"平原",
      port:false,river:false,hub:false,macro:Math.min(3,Math.floor(4*x))+4*Math.min(1,Math.floor(2*y)),
      ...trace(outlines[id],maskAt)};
  });
  return {regions,coast};
}

function waterways(regions:Region[], coast:Uint8Array, seed:number, rivers:Point[][], procedural:boolean):Point[] {
  const parent=regions.map(r=>r.id);
  function root(a:number) {while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a];}return a;}
  function join(a:number,b:number) {parent[root(a)]=root(b);}
  for(const r of regions) for(const n of r.neighbors) join(r.id,n);
  const coastals=regions.filter(r=>coast[r.id]);
  const mouths=coastals.map(r=>r.id);
  const downstream=new Int16Array(regions.length); downstream.fill(-1);
  for(const p of mouths) downstream[p]=p;
  for(let i=0;i<mouths.length;i++) {
    const p=mouths[i];
    for(const n of regions[p].neighbors) if(downstream[n]<0) {downstream[n]=p;mouths.push(n);}
  }
  for(const r of regions) if(procedural && r.terrain==="山地" && hash(r.id,31,seed)<.32) {
    let id=r.id;
    const course:Point[]=[[r.x,r.y]];
    while(downstream[id]>=0 && downstream[id]!==id){
      regions[id].river=true;regions[id].riverTo=downstream[id];
      id=downstream[id];course.push([regions[id].x,regions[id].y]);
      if(regions[id].river) break; regions[id].river=true;
      if(regions[id].terrain==="平原") regions[id].terrain="河谷";
      if(coast[id]) regions[id].port=true;
    }
    if(course.length>1) rivers.push(course);
    if(regions[id].river&&downstream[id]===id)regions[id].riverTo=-1;
  }
  const pairs:{a:number;b:number;length:number}[]=[];
  for(const a of coastals) for(const b of coastals) if(a.id<b.id && root(a.id)!==root(b.id))
    pairs.push({a:a.id,b:b.id,length:distance(a,b)});
  pairs.sort((a,b)=>a.length-b.length);
  const lanes:Point[]=[];
  for(const {a,b} of pairs) if(root(a)!==root(b)) {
    join(a,b);lanes.push([a,b]);regions[a].neighbors.push(b);regions[b].neighbors.push(a);
    regions[a].port=regions[b].port=true;
  }
  for(const r of coastals) if(hash(r.id,82,seed)<.22) r.port=true;
  return lanes;
}

// Orient sampled river reaches towards their coastal outlet. On a cropped map the
// lowest-distance boundary reach provides the outlet of an inland component.
export function riverDrainage(regions:Region[],coast:Uint8Array,links:number[][]):Int16Array {
  const shoreDistance=new Int16Array(regions.length).fill(32767),shore:number[]=[];
  for(const r of regions)if(coast[r.id]){shoreDistance[r.id]=0;shore.push(r.id);}
  for(let i=0;i<shore.length;i++)for(const v of regions[shore[i]].neighbors){
    if(shoreDistance[v]===32767){shoreDistance[v]=shoreDistance[shore[i]]+1;shore.push(v);}
  }
  const ends=new Int16Array(regions.length).fill(-1),seen=new Set<number>();
  for(const r of regions){
    if(seen.has(r.id)||!links[r.id].length)continue;
    const component=[r.id];seen.add(r.id);
    for(let i=0;i<component.length;i++)for(const v of links[component[i]])if(!seen.has(v)){seen.add(v);component.push(v);}
    const mouths=component.filter(v=>coast[v]);
    if(!mouths.length)mouths.push(component.reduce((a,b)=>shoreDistance[b]<shoreDistance[a]?b:a));
    const reached=new Set(mouths);
    for(let i=0;i<mouths.length;i++)for(const v of links[mouths[i]])if(!reached.has(v)){
      ends[v]=mouths[i];reached.add(v);mouths.push(v);
    }
  }
  return ends;
}
function mapRivers(lines:Point[][],labels:Int16Array,regions:Region[],coast:Uint8Array):Point[][] {
  const paths:Point[][]=[];
  const reaches=regions.map(()=>new Set<number>());
  for(const line of lines) {
    let prior=-1;
    let path:Point[]=[];
    function finish() {if(path.length>1) paths.push(path);path=[];prior=-1;}
    for(let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i];
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(a[0]-b[0])*W,Math.abs(a[1]-b[1])*H)));
      for(let s=i===1?0:1;s<=steps;s++) {
        const x=a[0]+(b[0]-a[0])*s/steps,y=a[1]+(b[1]-a[1])*s/steps;
        const id=x>=0&&x<1&&y>=0&&y<1 ? labels[Math.floor(y*H)*W+Math.floor(x*W)] : -1;
        if(id<0){finish();continue;}
        if(prior>=0&&id!==prior&&regions[id].neighbors.includes(prior)){
          reaches[id].add(prior);reaches[prior].add(id);
        }
        prior=id;
        regions[id].river=true;
        if(regions[id].terrain==="平原") regions[id].terrain="河谷";
        if(s===steps || !path.length) path.push([round(x),round(y)]);
      }
    }
    finish();
  }
  const flow=riverDrainage(regions,coast,reaches.map(s=>[...s]));
  for(const r of regions)if(r.river)r.riverTo=flow[r.id];
  return paths;
}

const history:Record<string,{names:string[];capitals:Town[];quotas:number[]}> = {
  changping:{names:["赵","秦","魏","韩","齐","楚","燕"],quotas:[13,23,8,6,9,16,9],
    capitals:[["邯郸",114.49,36.60],["咸阳",108.71,34.35],["大梁",114.34,34.80],["新郑",113.74,34.40],
      ["临淄",118.30,36.82],["陈",114.89,33.73],["蓟",116.35,39.90]]},
  sanguo:{names:["蜀汉","曹魏","孙吴"],quotas:[22,42,32],
    capitals:[["成都",104.06,30.67],["洛阳",112.45,34.62],["建业",118.79,32.06]]}
};
function campaignSeats(mask:Uint8Array,groups:number[][],scenario:string,seed:number){
  const setting=history[scenario], [west,south,east,north]=atlas[scenario].bounds;
  return setting.quotas.flatMap((quota,owner)=>{
    const territory=groups.filter(cells=>mask[cells[0]]===owner+1), land=territory.flat();
    const anchors:number[]=[];
    for(const [,lon,lat] of [setting.capitals[owner],...historicalTowns[scenario][owner].slice(0,Math.min(6,quota-2))]){
      const x=(lon-west)/(east-west)*W,y=(north-lat)/(north-south)*H;
      let min=Infinity,nearest=-1;
      for(const p of land){
        const d=square(p%W+.5-x)+square(Math.floor(p/W)+.5-y);
        if(d<min&&!anchors.includes(p)){min=d;nearest=p;}
      }
      if(nearest>=0 && anchors.length+territory.length<quota) anchors.push(nearest);
    }
    return regionSeats(territory,quota,seed+owner,anchors);
  });
}
function assignCountries(regions:Region[], mask:Uint8Array, seats:number[], o:WorldOptions):Country[] {
  const historic=history[o.scenario??""];
  let countries:Country[];
  if(historic) {
    const [west,south,east,north]=atlas[o.scenario!].bounds;
    const named=new Set<number>();
    for(const r of regions) r.owner=mask[seats[r.id]]-1;
    function locate(owner:number,[name,lon,lat]:Town):number {
      const x=(lon-west)/(east-west),y=(north-lat)/(north-south);
      const available=regions.filter(r=>r.owner===owner && !named.has(r.id));
      if(!available.length) return -1;
      let closest=available[0],best=Infinity;
      for(const r of available){
        const dist=square((r.x-x)*W)+square((r.y-y)*H);
        if(dist<best){best=dist;closest=r;}
      }
      closest.name=name;named.add(closest.id);return closest.id;
    }
    countries=historic.names.map((name,id)=>({id,name,capital:locate(id,historic.capitals[id])}));
    for(const [owner,towns] of historicalTowns[o.scenario!].entries()){
      // Capitals and campaign locations have priority. Match other names and sectors jointly
      // so a late gazetteer entry cannot be sent to the opposite end of the campaign map.
      const coreCount=Math.min(6,historic.quotas[owner]-2);
      for(const town of towns.slice(0,coreCount)) locate(owner,town);
      const pairs=towns.slice(coreCount).flatMap(([name,lon,lat])=>{
        const x=(lon-west)/(east-west),y=(north-lat)/(north-south);
        return regions.filter(r=>r.owner===owner&&!named.has(r.id)).map(r=>({
          name,r,d:square((r.x-x)*W)+square((r.y-y)*H)
        }));
      }).sort((a,b)=>a.d-b.d);
      const chosen=new Set<string>();
      for(const {name,r} of pairs)if(!named.has(r.id)&&!chosen.has(name)){
        r.name=name;named.add(r.id);chosen.add(name);
      }
    }
  } else {
    const capitals:number[]=[], roads=new Int16Array(regions.length); roads.fill(32767);
    let proposed=Math.floor(hash(o.seed,25,17)*regions.length);
    for(let id=0;id<o.nations;id++) {
      capitals.push(proposed);
      const queue=[proposed];roads[proposed]=0;
      for(let i=0;i<queue.length;i++) for(const n of regions[queue[i]].neighbors) {
        const d=roads[queue[i]]+1;
        if(d<roads[n]){roads[n]=d;queue.push(n);}
      }
      let best=-1;
      for(const r of regions) {
        const score=roads[r.id]+.8*hash(id,r.id,o.seed);
        if(score>best){best=score;proposed=r.id;}
      }
    }
    const counts=new Int32Array(o.nations);
    const frontiers=capitals.map(()=>new Set<number>());
    capitals.forEach((p,id)=>{regions[p].owner=id;counts[id]=1;});
    capitals.forEach((p,id)=>{
      for(const n of regions[p].neighbors)if(regions[n].owner<0)frontiers[id].add(n);
    });
    const tieOffset=o.seed%o.nations;
    for(let assigned=capitals.length;assigned<regions.length;assigned++){
      let bestId=-1,minCount=Infinity,bestTie=Infinity;
      for(let id=0;id<o.nations;id++){
        for(const cand of frontiers[id])if(regions[cand].owner>=0)frontiers[id].delete(cand);
        if(!frontiers[id].size)continue;
        const tie=(id-tieOffset+o.nations)%o.nations;
        if(counts[id]<minCount||(counts[id]===minCount&&tie<bestTie)){
          minCount=counts[id];bestTie=tie;bestId=id;
        }
      }
      if(bestId<0)break;
      const capRegion=regions[capitals[bestId]];
      let chosen=-1,bestDist=Infinity,bestJitter=Infinity;
      for(const cand of frontiers[bestId]){
        const d=distance(regions[cand],capRegion),j=hash(cand,bestId,o.seed);
        if(d<bestDist||(d===bestDist&&j<bestJitter)){bestDist=d;bestJitter=j;chosen=cand;}
      }
      if(chosen<0)break;
      frontiers[bestId].delete(chosen);
      regions[chosen].owner=bestId;counts[bestId]++;
      for(const n of regions[chosen].neighbors)if(regions[n].owner<0)frontiers[bestId].add(n);
    }
    const queue=regions.filter(r=>r.owner>=0).map(r=>r.id);
    for(let i=0;i<queue.length;i++) for(const n of regions[queue[i]].neighbors)
      if(regions[n].owner<0){regions[n].owner=regions[queue[i]].owner;queue.push(n);}
    const prefixStart=Math.floor(hash(o.seed,73,11)*countryPrefixes.length);
    const suffixStart=Math.floor(hash(o.seed,97,31)*countrySuffixes.length);
    const suffixStep=1+2*Math.floor(hash(o.seed,43,13)*8);
    const names=o.scenario==="jiuchuan"?["九川","北陵","南越","清浦","西岐"]:
      o.scenario==="crossing"?["潮州","海陵","岑原","铜湾","归浦"]:null;
    countries=capitals.map((capital,id)=>({id,capital,name:names?.[id]??
      countryPrefixes[(prefixStart+id*13)%countryPrefixes.length]+countrySuffixes[(suffixStart+id*suffixStep)%countrySuffixes.length]}));
    if(o.scenario==="jiuchuan") ["川京","北府","南津","青港","西门"].forEach((name,i)=>regions[capitals[i]].name=name);
    if(o.scenario==="crossing") ["潮京","海门","岑城","铜洲","归浦府"].forEach((name,i)=>regions[capitals[i]].name=name);
  }
  for(const r of regions) r.hub=r.port && hash(r.id,39,o.seed)<.5 || hash(r.id,67,o.seed)<.04;
  for(const c of countries) regions[c.capital].hub=true;
  return countries;
}

function tutorial(o:WorldOptions): World {
  const labels=new Int16Array(N); labels.fill(-1);
  // The grain basin at the east end has a single western entrance through Shimen.
  const grid=[[1,1,2,-1,4,4],[0,0,3,3,7,7],[6,6,6,-1,5,5]];
  const seats=[0,1,2,3,4,5,6,7].map(()=>[] as number[]);
  for(let y=15;y<90;y++) for(let x=12;x<162;x++) {
    const id=grid[Math.floor((y-15)/25)][Math.floor((x-12)/25)];
    if(id>=0){labels[y*W+x]=id;seats[id].push(y*W+x);}
  }
  const points=seats.map(c=>c[Math.floor(c.length*.42)]);
  points[2]=27*W+73;
  const {regions}=extractRegions(labels,points,o.seed);
  const names=["京畿","青田","北岗","石门关","云渡","梁城","南垣","丰仓"];
  regions.forEach((r,i)=>{
    r.name=names[i];r.owner=[3,4,5].includes(i)?1:0;r.hub=[0,5,7].includes(i);
    r.terrain=i===3?"山地":i===7?"河谷":"平原";r.river=i===7;r.port=i===4||i===7;
  });
  return {version:1,kind:o.kind,seed:o.seed,options:o,regions,
    countries:[{id:0,name:"九川",capital:0},{id:1,name:"石梁",capital:5}],seaLanes:[]};
}

export function generateWorld(input:Partial<WorldOptions>={}):World {
  const options=normalized(input);
  if(options.scenario==="tutorial") return tutorial(options);
  // The original atlas fixes its geography, while the saved seed still initializes the simulation.
  const originalSeed:Record<string,number>={changping:260,sanguo:250,jiuchuan:777,crossing:180};
  const shapeSeed=originalSeed[options.scenario??""]??options.seed;
  const mask=fillLand(options);
  const groups=components(mask,options.size);
  const seats=options.scenario && history[options.scenario] ? campaignSeats(mask,groups,options.scenario,shapeSeed) : regionSeats(groups,options.size,shapeSeed);
  const labels=survey(mask,seats,shapeSeed);
  const {regions,coast}=extractRegions(labels,seats,shapeSeed);
  const geography=atlas[options.scenario??""]??atlas[options.kind];
  if(geography){
    coast.fill(0);
    for(const p of geography.coast) if(labels[p]>=0) coast[labels[p]]=1;
  }
  const rivers=geography?mapRivers(geography.rivers,labels,regions,coast):[];
  const seaLanes=waterways(regions,coast,shapeSeed,rivers,!geography);
  const countries=assignCountries(regions,mask,seats,{...options,seed:shapeSeed});
  return {version:1,seed:options.seed,kind:options.kind,options,regions,countries,seaLanes,rivers};
}
