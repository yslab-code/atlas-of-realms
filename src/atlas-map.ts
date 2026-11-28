// Canvas map projection, label placement, hit testing, and touch navigation.
import type { Game } from './rules.js';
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
  private terrainAreas = new Map<string,Path2D>();
  private ownerAreas = new Map<number,Path2D>();
  private relief: ReturnType<typeof terrainAnchor>[] = [];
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
    this.owners = '';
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
    this.coast=new Path2D();this.borders=new Path2D();this.rivers=new Path2D();
    for(const e of this.edges){
      if(e.b>=0)addEdge(this.borders,e);
      else if(![0,1].some(v=>e.p[0]===v&&e.q[0]===v||e.p[1]===v&&e.q[1]===v))addEdge(this.coast,e);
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
  private draw() {
    const world = this.w;
    if (!world) return;
    const c = this.ctx,
      { w, h, ox, oy } = this.dimensions(),
      dpr = Math.min(devicePixelRatio || 1, 2);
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
    c.translate(ox, oy);
    c.scale(this.width, this.height);
    // Multiple thin waterlines reproduce an engraved shelf. Land masks their inner half.
    c.lineCap='round';c.lineJoin='round';
    for(const [width,color] of [[13,'#a2bdb6'],[11.2,'#c8d9cd'],[6.5,'#9eb8ae'],[5,'#d6e1cc']] as const){
      c.strokeStyle=color;c.lineWidth=width/this.width;c.stroke(this.coast);
    }
    if(this.territory){
      for(const [terrain,area] of this.terrainAreas){c.fillStyle=terrainWash[terrain]??'#d6c6a5';c.fill(area);}
    }else{
      for(const [owner,area] of this.ownerAreas){c.fillStyle=paint(owner);c.fill(area);}
    }
    c.lineCap='butt';
    c.strokeStyle=this.territory?'rgba(95,88,65,.46)':'rgba(91,85,64,.58)';
    c.lineWidth=(this.scale>2?.8:.62)/this.width;c.stroke(this.borders);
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
    c.strokeStyle='#5e8e92';c.lineWidth=(this.scale>2?2.1:1.45)/this.width;c.stroke(this.rivers);
    if(this.scale>2){c.strokeStyle='#bdd1bc';c.lineWidth=.62/this.width;c.stroke(this.rivers);}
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
    c.globalAlpha=this.territory?.94:.73;
    for(const r of world.regions){
      if(!this.territory&&this.scale<1.65 &&
        (r.terrain==='平原'||r.terrain==='河谷'||r.terrain==='丘陵'&&r.id%3!==0))continue;
      const anchor=this.relief[r.id],xx=ox+anchor.x*this.width,yy=oy+anchor.y*this.height;
      const radius=anchor.radius*this.width;
      if(xx+radius<0||xx-radius>w||yy+radius<0||yy-radius>h)continue;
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
      const r = world.regions[country.capital];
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
          const capital=world.countries[r.owner]?.capital===r.id;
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
    const px = w - 39,
      py = Math.max(98, h * 0.24);
    c.fillStyle = '#3d564d';
    c.textAlign = 'center';
    c.font = '12px serif';
    c.fillText('北',px,py-23);
    this.print.stamp(c,'罗盘',px,py,48);
  }
}
