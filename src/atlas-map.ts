// Canvas map projection, label placement, hit testing, and touch navigation.
import { budgetCost, march, provinceFood, seat, type Game } from './rules.js';
import { activeStoryLandmarks } from './stories.js';
import { atlas } from './geography.js';
import type { World, Region, Point } from './world.js';
import { AtlasPrint, terrainWash } from './cartography.js';
const paints = [
  '#b9bb8a',
  '#ceaa81',
  '#9eb4a0',
  '#c99e8a',
  '#afb4c3',
  '#c9bc89',
  '#a1bdb4',
  '#cfb696',
  '#adac8e',
  '#bea3ad',
  '#a8bad0',
  '#c1c4a1',
  '#b6ac8e',
  '#bca88c',
  '#96b9ac',
  '#bfa2a0',
  '#c1afcc',
  '#95afb9',
  '#c4bf94',
  '#b8b99d',
  '#cda994',
  '#a7b399',
  '#b6a7a2',
  '#a6bac1',
  '#c5b0a6',
  '#9ba996',
  '#b0a9ba',
  '#bcb79c',
  '#a4b7b3',
  '#c7bab1',
  '#b4ba92',
  '#b1adc2',
];
export const paint = (id: number) =>
  paints[((id % paints.length) + paints.length) % paints.length];
type Edge = { p:Point; q:Point; a:number; b:number };
function addEdge(path:Path2D,e:Edge){path.moveTo(...e.p);path.lineTo(...e.q);}

// Adjacent provinces can simplify the two sides of a straight border into
// different spans at a three-way junction. Split those spans before classifying
// coastline; otherwise the shelf would appear as a blue stripe in the interior.
function surveyEdges(regions:Region[]):Edge[]{
  const spans:{p:Point;q:Point;owner:number;line:string;axis:0|1}[]=[];
  const stops=new Map<string,Set<number>>();
  const edges=new Map<string,Edge>();
  const register=(p:Point,q:Point,owner:number)=>{
    const a=p.join(','),b=q.join(','),key=a<b?a+'|'+b:b+'|'+a,prev=edges.get(key);
    if(prev)prev.b=owner;else edges.set(key,{p,q,a:owner,b:-1});
  };
  for(const r of regions)for(const ring of [r.polygon,...(r.holes??[])]){
    for(let i=0;i<ring.length;i++){
      const p=ring[i],q=ring[(i+1)%ring.length];
      if(p[0]!==q[0]&&p[1]!==q[1]){register(p,q,r.id);continue;}
      const axis:0|1=p[0]===q[0]?1:0, line=axis+','+p[1-axis];
      const positions=stops.get(line)??new Set<number>();
      positions.add(p[axis]);positions.add(q[axis]);stops.set(line,positions);
      spans.push({p,q,owner:r.id,line,axis});
    }
  }
  const sorted=new Map([...stops].map(([line,set])=>[line,[...set].sort((a,b)=>a-b)]));
  for(const {p,q,owner,line,axis} of spans){
    let last:Point=p[axis]<q[axis]?p:q;
    const end=Math.max(p[axis],q[axis]);
    for(const pos of sorted.get(line)!){
      if(pos<=last[axis])continue;if(pos>end)break;
      const next:Point=axis===0?[pos,p[1]]:[p[0],pos];
      register(last,next,owner);last=next;
    }
  }
  return [...edges.values()];
}

function terrainAnchor(r:Region){
  // Choose between the political seat and a point nearer the centre of area.
  // Inscribed radii keep engraved symbols out of water in coastal and island provinces.
  let area=0,sx=0,sy=0;
  const rings=[r.polygon,...(r.holes??[])];
  for(const ring of rings)for(let i=0;i<ring.length;i++){
    const p=ring[i],q=ring[(i+1)%ring.length],cross=p[0]*q[1]-q[0]*p[1];
    area+=cross;sx+=(p[0]+q[0])*cross;sy+=(p[1]+q[1])*cross;
  }
  const seat:Point=[r.x,r.y],mid:Point=area?[sx/(3*area),sy/(3*area)]:seat;
  let best={x:r.x,y:r.y,radius:0};
  for(const [x,y] of [seat,mid,[(seat[0]+mid[0])*.5,(seat[1]+mid[1])*.5]]){
    let d2=Infinity,inside=false;
    for(const ring of rings)for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;
      const dx=b[0]-a[0],dy=(b[1]-a[1])/1.67,px=x-a[0],py=(y-a[1])/1.67;
      const t=Math.max(0,Math.min(1,(px*dx+py*dy)/(dx*dx+dy*dy||1)));
      d2=Math.min(d2,(px-dx*t)**2+(py-dy*t)**2);
    }
    if(inside&&d2>best.radius**2)best={x,y,radius:Math.sqrt(d2)};
  }
  return best;
}
export class AtlasMap {
  private ctx: CanvasRenderingContext2D;
  private print: AtlasPrint;
  private w: World | null = null;
  private paths: Path2D[] = [];
  private pointers = new Map<number, { x: number; y: number }>();
  private drag = false;
  private begin = [0, 0];
  private scale = 1;
  private cx = 0.5;
  private cy = 0.5;
  private width = 1;
  private height = 1;
  private anim = 0;
  private selected = -1;
  private territory = false;
  private inset = 0;
  private live: Game | null = null;
  private outline = new Path2D();
  private coast = new Path2D();
  private borders = new Path2D();
  private rivers = new Path2D();
  private roads = new Path2D();
  private terrainAreas = new Map<string,Path2D>();
  private ownerAreas = new Map<number,Path2D>();
  private relief: ReturnType<typeof terrainAnchor>[] = [];
  private foreignLand = new Path2D();
  private domain = new Path2D();
  private sheet = document.createElement('canvas');
  private sheetWindow: {x:number;y:number;width:number;height:number;dpr:number;scale:number;mode:boolean} | null = null;
  private zoomRedrawTimer = 0;
  private forces: {region:number;owner:number;troops:number}[] = [];
  private marches: {ids:number[];own:boolean}[] = [];
  private hungry: number[] = [];
  private owners = '';
  private edges: Edge[] = [];
  constructor(
    private el: HTMLCanvasElement,
    private select: (id: number) => void,
  ) {
    this.ctx = el.getContext('2d')!;
    this.print = new AtlasPrint(this.ctx);
    new ResizeObserver(() => this.invalidate()).observe(el);
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.drag = false;
        this.begin = [e.clientX, e.clientY];
      } else this.drag = true;
    });
    el.addEventListener('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      const other = [...this.pointers.entries()].find(
        (p) => p[0] !== e.pointerId,
      )?.[1];
      const x = e.clientX,
        y = e.clientY;
      if (other) {
        const d = Math.hypot(old.x - other.x, old.y - other.y);
        if (d > 2) {
          this.pan((x - old.x) / 2, (y - old.y) / 2);
          this.zoom(
            Math.hypot(x - other.x, y - other.y) / d,
            (x + other.x) / 2,
            (y + other.y) / 2,
          );
        }
      } else if (
        this.drag ||
        Math.hypot(x - this.begin[0], y - this.begin[1]) > 4
      ) {
        this.drag = true;
        this.pan(x - old.x, y - old.y);
      }
      this.pointers.set(e.pointerId, { x, y });
    });
    el.addEventListener('pointerup', (e) => {
      if (this.pointers.size === 1 && !this.drag)
        this.tap(e.clientX, e.clientY);
      this.pointers.delete(e.pointerId);
    });
    el.addEventListener('pointercancel', (e) =>
      this.pointers.delete(e.pointerId),
    );
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
      },
      { passive: false },
    );
  }
  setWorld(w: World, inset = 0) {
    this.w = w;
    this.live = null;
    this.forces=[];this.marches=[];this.hungry=[];
    this.owners = '';
    this.sheetWindow = null;
    this.inset = inset;
    this.scale = 1;
    this.cx = this.cy = 0.5;
    this.selected = -1;
    this.paths = w.regions.map((r) => {
      const p = new Path2D();
      for (const ring of [r.polygon, ...(r.holes ?? [])]) {
        for (const [i, point] of ring.entries()) {
          if (!i) p.moveTo(...point);
          else p.lineTo(...point);
        }
        p.closePath();
      }
      return p;
    });
    this.edges=surveyEdges(w.regions);
    this.roads=new Path2D();
    const crossings=new Map<number,{length:number;x:number;y:number;a:number;b:number}>();
    for(const e of this.edges){
      if(e.b<0||!w.regions[e.a].neighbors.includes(e.b))continue;
      const key=Math.min(e.a,e.b)*w.regions.length+Math.max(e.a,e.b);
      const length=Math.hypot(e.q[0]-e.p[0],(e.q[1]-e.p[1])/1.67);
      if(length>(crossings.get(key)?.length??0))crossings.set(key,{length,x:(e.p[0]+e.q[0])/2,y:(e.p[1]+e.q[1])/2,a:e.a,b:e.b});
    }
    for(const crossing of crossings.values()){
      const a=w.regions[crossing.a],b=w.regions[crossing.b];
      this.roads.moveTo(a.x,a.y);this.roads.lineTo(crossing.x,crossing.y);this.roads.lineTo(b.x,b.y);
    }
    this.coast=new Path2D();this.borders=new Path2D();this.rivers=new Path2D();
    this.domain=new Path2D();this.foreignLand=new Path2D();
    const land=atlas[w.options.scenario??'']?.land;
    for(const e of this.edges){
      if(e.b>=0)addEdge(this.borders,e);
      else if(![0,1].some(v=>e.p[0]===v&&e.q[0]===v||e.p[1]===v&&e.q[1]===v))
        addEdge(land?this.domain:this.coast,e);
    }
    if(land){
      const cols=176, rows=land.length, mask=new Uint8Array(cols*rows);
      land.forEach((runs,y)=>{
        for(let i=0;i<runs.length;i+=2){
          if(!runs[i+1])continue;
          const left=runs[i],right=runs[i+2]??cols;
          this.foreignLand.rect(left/cols,y/rows,(right-left)/cols,1/rows);
          mask.fill(1,y*cols+left,y*cols+right);
        }
      });
      const shore=(x:number,y:number,dx:number,dy:number)=>{
        this.coast.moveTo(x/cols,y/rows);this.coast.lineTo((x+dx)/cols,(y+dy)/rows);
      };
      for(let i=0;i<mask.length;i++)if(mask[i]){
        const x=i%cols,y=Math.floor(i/cols);
        if(x>0&&!mask[i-1])shore(x,y,0,1);
        if(x+1<cols&&!mask[i+1])shore(x+1,y,0,1);
        if(y>0&&!mask[i-cols])shore(x,y,1,0);
        if(y+1<rows&&!mask[i+cols])shore(x,y+1,1,0);
      }
    }
    for(const course of w.rivers??[]){
      if(course.length<2)continue;
      this.rivers.moveTo(...course[0]);
      for(let i=1;i<course.length;i++)this.rivers.lineTo(...course[i]);
    }
    this.terrainAreas.clear();this.relief=w.regions.map(terrainAnchor);
    for(const r of w.regions){
      const area=this.terrainAreas.get(r.terrain)??new Path2D();
      area.addPath(this.paths[r.id]);this.terrainAreas.set(r.terrain,area);
    }
    this.updateBorders();
    this.invalidate();
  }
  private updateBorders() {
    if (!this.w) return;
    const key = this.w.regions.map((r) => r.owner).join(',');
    if (key === this.owners) return;
    this.owners = key;
    this.sheetWindow = null;
    const outline = new Path2D();
    for (const e of this.edges)
      if (e.b >= 0 && this.w.regions[e.a].owner !== this.w.regions[e.b].owner) addEdge(outline,e);
    this.outline = outline;
    this.ownerAreas.clear();
    for(const r of this.w.regions){
      const area=this.ownerAreas.get(r.owner)??new Path2D();
      area.addPath(this.paths[r.id]);this.ownerAreas.set(r.owner,area);
    }
  }
  setGame(g: Game) {
    this.live = g;
    this.forces=[];this.marches=[];
    g.nations.forEach((n,owner)=>{
      const provincial=new Map<number,number>();
      for(const a of n.armies){
        if(a.troops<=0)continue;
        provincial.set(a.region,(provincial.get(a.region)??0)+a.troops);
        if(a.target!==null){
          const ids=march(g,owner,a,a.target);
          if(ids.length>1)this.marches.push({ids,own:owner===g.player});
        }
      }
      for(const [region,troops] of provincial)this.forces.push({region,owner,troops});
    });
    const areas=g.nations.map(()=>0);
    for(const r of g.world.regions)areas[r.owner]++;
    const funded=g.nations.map((n,id)=>n.gold>=budgetCost(g,id,n.budgets,areas[id]));
    this.hungry=g.world.regions.filter(r=>provinceFood(g,r.id,funded[r.owner]).balance<0).map(r=>r.id);
    this.updateBorders();
    this.invalidate();
  }
  territoryView(terrain: boolean) {
    this.territory = terrain;
    this.invalidate();
  }
  highlight(id: number) {
    this.selected = id;
    this.invalidate();
  }
  setInset(inset: number) {
    this.inset = inset;
    this.invalidate();
  }
  focus(id: number) {
    const r = this.w?.regions[id];
    if (!r) return;
    this.cx = r.x;
    this.cy = r.y;
    this.scale = Math.max(2, this.scale);
    this.highlight(id);
  }
  reset() {
    this.cx = this.cy = 0.5;
    this.scale = 1;
    this.invalidate();
  }
  private dimensions() {
    const w = this.el.clientWidth,
      h = this.el.clientHeight;
    const space = this.inset * w;
    const base = Math.min((w - space) * 0.97, h * 1.67 * 0.91);
    this.width = base * this.scale;
    this.height = this.width / 1.67;
    return {
      w,
      h,
      ox: space + (w - space) / 2 - this.cx * this.width,
      oy: h / 2 - this.cy * this.height + 5,
    };
  }
  private pan(dx: number, dy: number) {
    this.cx = Math.max(-0.12, Math.min(1.12, this.cx - dx / this.width));
    this.cy = Math.max(-0.12, Math.min(1.12, this.cy - dy / this.height));
    this.invalidate();
  }
  zoom(
    factor: number,
    x = (this.el.clientWidth * (1 + this.inset)) / 2,
    y = this.el.clientHeight / 2,
  ) {
    const a = this.dimensions();
    const px = (x - a.ox) / this.width,
      py = (y - a.oy) / this.height;
    this.scale = Math.max(0.65, Math.min(12, this.scale * factor));
    const b = this.dimensions();
    this.pan(x - (b.ox + px * this.width), y - (b.oy + py * this.height));
    this.invalidate();
  }
  private tap(x: number, y: number) {
    if (!this.w) return;
    const { ox, oy } = this.dimensions();
    const nx = (x - ox) / this.width,
      ny = (y - oy) / this.height;
    const c = this.ctx;
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    const i = this.paths.findIndex((p) => c.isPointInPath(p, nx, ny));
    c.restore();
    if (i >= 0) this.select(i);
  }
  invalidate() {
    if (!this.anim)
      this.anim = requestAnimationFrame(() => {
        this.anim = 0;
        this.draw();
      });
  }
  // Keep a viewport-sized plate with a pan margin; memory use stays bounded even at 12×.
  private drawPlate(c:CanvasRenderingContext2D, w:number,h:number,ox:number,oy:number,dpr:number){
    const left=-ox,top=-oy, margin=96;
    let v=this.sheetWindow;
    const needRebuild=!v || v.mode!==this.territory || v.dpr!==dpr ||
      left<v.x || top<v.y || left+w>v.x+v.width || top+h>v.y+v.height;
    const scaleChanged=!!v && v.scale!==this.width;
    if(needRebuild){
      clearTimeout(this.zoomRedrawTimer);
      v={x:Math.floor(left)-margin,y:Math.floor(top)-margin,width:w+margin*2+2,height:h+margin*2+2,dpr,scale:this.width,mode:this.territory};
      this.sheetWindow=v;
      this.sheet.width=Math.ceil(v.width*dpr);this.sheet.height=Math.ceil(v.height*dpr);
      const plate=this.sheet.getContext('2d')!;
      plate.setTransform(dpr,0,0,dpr,-v.x*dpr,-v.y*dpr);
      this.inkPlate(plate,v.x,v.y,v.width,v.height);
    }else if(scaleChanged&&v){
      const ratio=this.width/v.scale;
      c.drawImage(this.sheet,ox+v.x*ratio,oy+v.y*ratio,(this.sheet.width/dpr)*ratio,(this.sheet.height/dpr)*ratio);
      clearTimeout(this.zoomRedrawTimer);
      this.zoomRedrawTimer=window.setTimeout(()=>{this.sheetWindow=null;this.invalidate();},120);
      return;
    }
    const win=v!;
    c.drawImage(this.sheet,ox+win.x,oy+win.y,this.sheet.width/dpr,this.sheet.height/dpr);
  }
  private inkPlate(c:CanvasRenderingContext2D,left:number,top:number,w:number,h:number){
    const world=this.w!;
    c.save();c.scale(this.width,this.height);
    // Multiple thin waterlines reproduce an engraved shelf. Land masks their inner half.
    c.lineCap='round';c.lineJoin='round';
    for(const [width,color] of [[13,'#a2bdb6'],[11.2,'#c8d9cd'],[6.5,'#9eb8ae'],[5,'#d6e1cc']] as const){
      c.strokeStyle=color;c.lineWidth=width/this.width;c.stroke(this.coast);
    }
    c.fillStyle='#dad5c3';c.fill(this.foreignLand);
    if(this.territory){
      for(const [terrain,area] of this.terrainAreas){c.fillStyle=terrainWash[terrain]??'#d6c6a5';c.fill(area);}
    }else{
      for(const [owner,area] of this.ownerAreas){c.fillStyle=paint(owner);c.fill(area);}
    }
    c.lineCap='butt';
    c.strokeStyle=this.territory?'rgba(95,88,65,.46)':'rgba(91,85,64,.58)';
    c.lineWidth=(this.scale>2?.8:.62)/this.width;c.stroke(this.borders);c.stroke(this.domain);
    c.strokeStyle='#576e63';c.lineWidth=1.25/this.width;c.stroke(this.coast);
    c.beginPath();
    c.strokeStyle = '#527d80';
    c.lineWidth = 1.1 / this.width;
    c.setLineDash([3 / this.width, 4 / this.width]);
    for (const [a, b] of world.seaLanes) {
      const u = world.regions[a],
        v = world.regions[b];
      c.moveTo(u.x, u.y);
      c.lineTo(v.x, v.y);
    }
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = this.territory?'rgba(112,81,55,.72)':'#645f4f';
    c.lineWidth = 1.45 / this.width;
    c.stroke(this.outline);
    if(this.scale>=2.7){
      c.strokeStyle='rgba(103,79,48,.55)';c.lineWidth=.9/this.width;
      c.setLineDash([2/this.width,2.2/this.width]);c.stroke(this.roads);c.setLineDash([]);
    }
    c.strokeStyle='#5e8e92';c.lineWidth=(this.scale>2?2.1:1.45)/this.width;c.stroke(this.rivers);
    if(this.scale>2){c.strokeStyle='#bdd1bc';c.lineWidth=.62/this.width;c.stroke(this.rivers);}
    c.restore();
    c.globalAlpha=this.territory?.94:.73;
    for(const r of world.regions){
      if(!this.territory&&this.scale<1.65 &&
        (r.terrain==='平原'||r.terrain==='河谷'||r.terrain==='丘陵'&&r.id%3!==0))continue;
      const anchor=this.relief[r.id],xx=anchor.x*this.width,yy=anchor.y*this.height;
      const radius=anchor.radius*this.width;
      if(xx+radius<left||xx-radius>left+w||yy+radius<top||yy-radius>top+h)continue;
      const size=Math.min(radius*2.08,(this.territory?33:26)*Math.min(1.45,Math.sqrt(this.scale)));
      if(size<8.5)continue;
      this.print.stamp(c,r.terrain,xx,yy,size);
      if(radius>47&&this.scale>2.4){
        const direction=r.id%2===0?1:-1;
        this.print.stamp(c,r.terrain,xx+radius*.53,yy+radius*.21*direction,size*.64);
        this.print.stamp(c,r.terrain,xx-radius*.52,yy-radius*.22*direction,size*.72);
      }
    }
    c.globalAlpha=1;
  }
  private draw() {
    const world = this.w;
    if (!world) return;
    const c = this.ctx,
      { w, h, ox, oy } = this.dimensions(),
      dpr = Math.min(devicePixelRatio || 1, 2);
    if(w<=0 || h<=0 || this.width<=0)return;
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr);
    if (this.el.width !== pw || this.el.height !== ph) {
      this.el.width = pw;
      this.el.height = ph;
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#b9cdca';
    c.fillRect(0, 0, w, h);
    c.save();c.translate(ox%160,oy%112);c.fillStyle=this.print.waves;
    c.fillRect(-160,-112,w+320,h+224);c.restore();
    c.strokeStyle = 'rgba(62,91,78,.14)';
    c.lineWidth = 0.65;
    c.beginPath();
    const pitch = this.width / (this.scale>3?24:12);
    for (let x = ox % pitch; x < w; x += pitch) {
      c.moveTo(x, 0);
      c.lineTo(x, h);
    }
    for (let y = oy % pitch; y < h; y += pitch) {
      c.moveTo(0, y);
      c.lineTo(w, y);
    }
    c.stroke();
    c.save();
    this.drawPlate(c,w,h,ox,oy,dpr);
    c.translate(ox, oy);
    c.scale(this.width, this.height);
    const g = this.live;
    if (g) {
      for (const t of g.trades) {
        if (t.buyer !== g.player && t.seller !== g.player) continue;
        c.beginPath();
        t.route.forEach((id, i) => {
          const r = world.regions[id];
          if (!i) c.moveTo(r.x, r.y);
          else c.lineTo(r.x, r.y);
        });
        c.strokeStyle = t.blocked === null ? '#447157' : '#9e5944';
        c.lineWidth = 1.9 / this.width;
        c.setLineDash([5 / this.width, 3 / this.width]);
        c.stroke();
        c.setLineDash([]);
      }
    }
    for(const route of this.marches){
      const points=route.ids.map(id=>world.regions[id]);
      c.strokeStyle=route.own?'#244e61':'#8e4b3d';c.lineWidth=1.7/this.width;
      c.setLineDash([4/this.width,3/this.width]);c.beginPath();
      points.forEach((r,i)=>i?c.lineTo(r.x,r.y):c.moveTo(r.x,r.y));c.stroke();c.setLineDash([]);
      const end=points[points.length-1], prev=points[points.length-2];
      const angle=Math.atan2((end.y-prev.y)*this.height,(end.x-prev.x)*this.width);
      const tipX=end.x-Math.cos(angle)*6/this.width,tipY=end.y-Math.sin(angle)*6/this.height;
      c.beginPath();c.moveTo(tipX,tipY);
      for(const offset of [-.54,.54])c.lineTo(tipX-7*Math.cos(angle+offset)/this.width,tipY-7*Math.sin(angle+offset)/this.height);
      c.closePath();c.fillStyle=c.strokeStyle;c.fill();
    }
    if (this.selected >= 0 && this.paths[this.selected]) {
      c.strokeStyle = '#fff8d3';
      c.lineWidth = 4 / this.width;
      c.stroke(this.paths[this.selected]);
      c.strokeStyle = '#623b22';
      c.lineWidth = 1.4 / this.width;
      c.stroke(this.paths[this.selected]);
    }
    c.restore();
    c.save();c.translate(ox%160,oy%112);c.fillStyle=this.print.paper;
    c.fillRect(-160,-112,w+320,h+224);c.restore();
    const x = (r: Region) => ox + r.x * this.width,
      y = (r: Region) => oy + r.y * this.height;
    const labels: { x: number; y: number; w: number }[] = [];
    const label = (
      s: string,
      xx: number,
      yy: number,
      size: number,
      force = false,
    ) => {
      if (xx < 0 || xx > w || yy < 12 || yy > h) return;
      c.font = '600 ' + size + 'px SimSun, "Noto Serif CJK SC", serif';
      const tw = c.measureText(s).width;
      if (
        !force &&
        labels.some(
          (l) =>
            Math.abs(l.x - xx) < (l.w + tw) / 2 + 4 &&
            Math.abs(l.y - yy) < size + 1,
        )
      )
        return;
      labels.push({ x: xx, y: yy, w: tw });
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 2.8;
      c.strokeStyle = '#ebe5ce';
      c.strokeText(s, xx, yy);
      c.fillStyle = '#2c3f33';
      c.fillText(s, xx, yy);
    };

    if (g) {
      for (const r of world.regions) {
        const p = g.provinces[r.id];
        if (!p.disaster) continue;
        const xx = x(r),
          yy = y(r);
        c.fillStyle = '#963e31';
        c.beginPath();
        c.moveTo(xx, yy - 5);
        c.lineTo(xx + 4.5, yy + 3.5);
        c.lineTo(xx - 4.5, yy + 3.5);
        c.closePath();
        c.fill();
        if (this.scale >= 2.3) label(p.disaster.kind, xx, yy - 7, 11);
      }
      for (const t of g.trades)
        if (
          (t.buyer === g.player || t.seller === g.player) &&
          t.blocked !== null &&
          world.regions[t.blocked]
        ) {
          const r = world.regions[t.blocked];
          label('× 断路', x(r), y(r) + 9, 12, true);
        }
    }
    for (const country of world.countries) {
      const r = world.regions[g?seat(g,country.id):country.capital];
      if (!r) continue;
      const xx = x(r),
        yy = y(r);
      if(xx<0||xx>w||yy<0||yy>h)continue;
      if(this.scale>=1.65||world.countries.length<9){
        this.print.stamp(c,'都城',xx,yy,this.scale>2?33:25);
        label(country.name,xx,yy-12,this.scale>1.8?16:13);
      }else{
        c.fillStyle='#f4e3bb';c.strokeStyle='#864c39';c.lineWidth=1.3;
        c.beginPath();c.arc(xx,yy,3.1,0,Math.PI*2);c.fill();c.stroke();
        c.fillStyle='#92563d';c.fillRect(xx-1.1,yy-1.1,2.2,2.2);
        label(country.name,xx,yy-6,13);
      }
    }
    if (this.scale >= 2.1)
      for (const r of world.regions) {
        const xx = x(r),
          yy = y(r);
        if (xx < 0 || xx > w || yy < 0 || yy > h) continue;
        if (r.port) {
          const capital=g?seat(g,r.owner)===r.id:world.countries[r.owner]?.capital===r.id;
          this.print.stamp(c,'海港',xx+(capital?11:0),yy+(capital?5:0),this.scale>3?29:21);
        }
        if (r.river && !world.rivers?.length) {
          c.beginPath();
          c.moveTo(xx - 5, yy + 3);
          c.quadraticCurveTo(xx - 2, yy, xx, yy + 2);
          c.quadraticCurveTo(xx + 2, yy + 4, xx + 5, yy);
          c.strokeStyle = '#588a90';
          c.stroke();
        }
        if (this.scale >= 2.7 || r.id === this.selected)
          label(r.name, xx, yy + 15, 11);
      }
    if(g){
      const visible=(xx:number,yy:number)=>xx>=-12&&xx<=w+12&&yy>=0&&yy<=h;
      if(g.story&&!g.story.ended)for(const id of new Set(activeStoryLandmarks(g))){
        const r=world.regions[id];if(!r)continue;
        const xx=x(r)-9,yy=y(r)-8;if(!visible(xx,yy))continue;
        c.fillStyle='#f4d995';c.strokeStyle='#755a20';c.lineWidth=1.2;
        c.beginPath();c.moveTo(xx,yy-5);c.lineTo(xx+4,yy);c.lineTo(xx,yy+5);c.lineTo(xx-4,yy);c.closePath();c.fill();c.stroke();
      }
      for(const id of this.hungry){
        const r=world.regions[id];if(this.scale<1.6&&r.owner!==g.player)continue;
        const xx=x(r)-8,yy=y(r)+6;if(!visible(xx,yy))continue;
        c.fillStyle='#963e31';c.fillRect(xx-3.5,yy-4,7,9);
        c.fillStyle='#fff2d4';c.fillRect(xx-.7,yy-2.8,1.4,4.1);c.fillRect(xx-.7,yy+2.3,1.4,1.4);
      }
      const offsets=new Map<number,number>();
      for(const force of this.forces){
        const r=world.regions[force.region], offset=offsets.get(r.id)??0;
        offsets.set(r.id,offset+1);
        const xx=x(r)+5+offset*10,yy=y(r)+1;if(!visible(xx,yy))continue;
        const own=force.owner===g.player;
        c.strokeStyle='#514939';c.lineWidth=1.1;c.fillStyle=own?'#315d57':paint(force.owner);
        c.beginPath();c.moveTo(xx,yy+7);c.lineTo(xx,yy-5);c.lineTo(xx+9,yy-5);c.lineTo(xx+7,yy-2);c.lineTo(xx+9,yy+1);c.lineTo(xx,yy+1);c.fill();c.stroke();
        if(this.scale>=1.9 || r.id===this.selected)label(String(force.troops),xx+6,yy+13,10,true);
      }
    }
    const px = w - 39,
      py = Math.max(98, h * 0.24);
    c.fillStyle = '#3d564d';
    c.textAlign = 'center';
    c.font = '12px serif';
    c.fillText('北',px,py-23);
    this.print.stamp(c,'罗盘',px,py,48);
  }
}
