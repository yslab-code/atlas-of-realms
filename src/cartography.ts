// Hand-engraved map symbols. The small sprite sheet is painted once at 3× and
// reused by every zoom level. It never enters the map geometry or its hit tests.
export const terrainWash: Record<string, string> = {
  山地: '#c3ad91', 丘陵: '#cbbd9d', 林地: '#a6b79b', 平原: '#e0cfa6', 河谷: '#b4c5a8',
};
type Context = CanvasRenderingContext2D;
type SymbolName = '山地' | '丘陵' | '林地' | '平原' | '河谷' | '都城' | '海港' | '罗盘';
const symbols: SymbolName[] = ['山地','丘陵','林地','平原','河谷','都城','海港','罗盘'];
const tile = 48, density = 3;

function artist(c: Context) {
  return (d: string, fill?: string, stroke?: string, width = .85) => {
    const line = new Path2D(d);
    if (fill) { c.fillStyle=fill; c.fill(line); }
    if (stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(line); }
  };
}

function engraving(c: Context, symbol: SymbolName) {
  const path=artist(c);
  c.lineJoin='round'; c.lineCap='round';
  switch (symbol) {
    case '山地':
      path('M-21 10 L-15 2 L-10 -8 L-6 -4 L-3 -10 L2 -17 L5 -12 L9 -4 L12 -8 L16 0 L21 7 L13 6 L5 12 L-4 9 L-12 12 Z','#e9ddc0');
      path('M-10 -8 L-6 -4 L-7 1 L-11 6 L-13 7 L-10 1 Z M2 -17 L5 -12 L9 -4 L5 5 L-1 10 L2 1 L0 -2 L3 -8 Z M12 -8 L16 0 L21 7 L15 4 L11 6 L13 -1 Z','#8f9280');
      path('M-21 10 Q-16 6 -15 2 L-10 -8 L-6 -4 M-14 8 L-10 4 L-6 -3 L-3 -10 L2 -17 L5 -12 L9 -4 M3 8 L7 2 L12 -8 L16 0 L21 7',undefined,'#526253',1.14);
      path('M-12 -4 L-10 -8 L-9 -4 M-2 -8 L2 -16 L3 -10 L1 -11 L-1 -7 M9 -3 L12 -7 L13 -4',undefined,'#fff3d7',1.12);
      path('M4 -6 L2 0 M5 -3 L2 4 M6 0 L4 4 M14 -1 L13 3 M-11 1 L-14 6 M-16 10 L-7 8 M0 11 L7 8 M9 10 L16 8',undefined,'#69715e',.72);
      break;
    case '丘陵':
      path('M-21 8 Q-16 5 -13 0 Q-8 -7 -3 -2 Q2 -12 8 -7 Q14 -5 17 0 L21 3 Q9 1 5 6 L-3 9 Z','#e1d0aa');
      path('M-21 8 Q-16 5 -13 0 Q-9 -5 -5 -3 M-12 7 Q-8 5 -5 0 Q1 -10 7 -7 Q13 -5 17 0 M2 7 Q8 5 10 1 Q13 -2 20 3',undefined,'#72795c',1.14);
      path('M6 -6 Q7 -3 5 -1 M9 -5 Q10 -2 8 0 M12 -2 L10 1 M-10 0 Q-11 2 -13 4 M-8 1 L-10 4 M-16 11 Q-13 9 -9 10 M0 10 Q4 8 8 9',undefined,'#969074',.85);
      break;
    case '林地':
      for (const [x,y,s] of [[-11,2,.68],[8,-3,.67],[-5,-4,.88],[3,4,1],[14,7,.65],[-13,8,.7]]) {
        c.save(); c.translate(x,y); c.scale(s,s);
        path('M0 -11 Q0 -7 4 -5 L2 -5 Q4 -2 6 0 L3 -1 Q5 3 7 4 Q2 7 -6 5 L-3 1 L-6 2 L-2 -4 L-4 -3 Z','#819981','#4c6757',.8);
        path('M0 -8 L-2 -2 L-1 -2 L-4 2 M0 -9 L0 4 M0 5 L0 9 M-3 9 L2 9',undefined,'#526957',.9);
        path('M-2 -4 L-1 -7 M-4 2 L-2 0',undefined,'#d4dab9',.8);
        c.restore();
      }
      break;
    case '平原':
      path('M-17 7 L-4 0 L7 2 L-6 9 Z M-6 -2 L2 -6 L11 -4 L4 0 Z','#d5c395');
      path('M-17 7 L-4 0 L7 2 M-13 8 L-1 2 M-8 8 L3 3 M-4 -2 L2 -5 L11 -4 M7 7 L14 4 M10 8 L17 5',undefined,'#989265',.95);
      path('M-16 0 Q-16 -4 -18 -5 M-15 0 Q-15 -4 -13 -6 M13 -1 Q12 -4 12 -6 M14 -1 Q15 -5 17 -6',undefined,'#7b875e',.9);
      break;
    case '河谷':
      path('M-19 3 C-13 1 -9 -5 -3 -4 C4 -3 2 1 8 1 Q14 0 19 -4 M-17 7 C-10 5 -7 -1 -2 0 C3 0 3 5 10 4 Q14 3 17 1',undefined,'#688d81',1.05);
      path('M-7 7 Q-5 3 -6 1 M-6 7 Q-4 3 -2 3 M12 -5 Q10 -8 10 -10 M13 -5 Q14 -8 17 -9 M-16 0 L-13 -2',undefined,'#7d8d67',.95);
      break;
    case '都城':
      path('M-12 10 L-12 2 L-9 2 L-9 -1 L-5 -1 L-5 2 L5 2 L5 -1 L9 -1 L9 2 L12 2 L12 10 Z','#ecd6a7','#6c4d36',1.5);
      path('M-7 2 L-7 -3 L7 -3 L7 2 M-10 -3 Q-2 -5 0 -11 Q3 -5 10 -3 L6 -1 L-6 -1 Z','#aa5f46','#683f30',1.2);
      path('M-2 10 L-2 6 Q0 3 2 6 L2 10 M-9 6 L-6 6 M6 6 L9 6',undefined,'#784b32',1.5);
      path('M0 -10 L0 -16 M0 -15 L7 -14 L1 -11 Z','#bc5c43','#7f4936',.85);
      break;
    case '海港':
      path('M-15 6 Q-1 9 16 3 L12 9 Q0 13 -11 10 Z','#755b40','#455a50',1.2);
      path('M-4 -13 L-4 6 M5 -9 L5 6',undefined,'#615840',1.3);
      path('M-4 -12 Q-10 -10 -13 2 L-4 3 Z','#cd9b66','#755d43',.9);
      path('M5 -9 Q0 -8 -2 1 L6 0 Z','#e6d6a4','#755d43',.9);
      path('M-10 -7 L-4 -6 M-11 -3 L-4 -2 M1 -5 L5 -5 M-16 14 Q-12 12 -8 14 M-4 15 Q0 13 4 15 M9 13 L15 11',undefined,'#68897f',.84);
      break;
    case '罗盘':
      c.strokeStyle='#647d71'; c.lineWidth=.7;
      for (const radius of [14.6,17]) {c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.stroke();}
      for (let i=0;i<16;i++) {
        c.save();c.rotate(i*Math.PI/8);
        path(i%2?'M0 -15.6 L0 -16.8':'M0 -14.4 L0 -17.9',undefined,'#63786c',.8);
        if(i%2===0){
          const len=i%4===0?21:11;
          path(`M0 ${-len} L3 0 L0 -1 Z`,i===0?'#9e5842':'#546f64');
          path(`M0 ${-len} L-3 0 L0 -1 Z`,'#e9dfbc','#6d7966',.55);
        }
        c.restore();
      }
      c.fillStyle='#a78750';c.beginPath();c.arc(0,0,2.3,0,Math.PI*2);c.fill();
  }
}

function texture(c: Context, water: boolean): CanvasPattern {
  const sheet=document.createElement('canvas'); sheet.width=160;sheet.height=112;
  const t=sheet.getContext('2d')!;
  let state=143158;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  if(water){
    t.lineWidth=.7;t.strokeStyle='rgba(63,111,107,.31)';
    for(const [x,y] of [[16,23],[92,80],[137,37]]){
      t.beginPath();t.moveTo(x,y);t.quadraticCurveTo(x+4,y+1,x+7,y-1.5);
      t.quadraticCurveTo(x+11,y+1,x+16,y-1);t.stroke();
      t.beginPath();t.moveTo(x+3,y+3);t.quadraticCurveTo(x+7,y+4,x+11,y+2);t.stroke();
    }
  }else{
    for(let i=0;i<1700;i++){
      t.fillStyle=i%3===0?'rgba(255,245,209,.23)':'rgba(106,85,51,.10)';
      t.fillRect(rand()*160,rand()*112,.45+rand()*1.8,.35+rand()*.8);
    }
    t.strokeStyle='rgba(107,100,65,.085)';t.lineWidth=.45;t.beginPath();
    for(let i=0;i<65;i++){const x=rand()*160,y=rand()*112;t.moveTo(x,y);t.lineTo(x+2+rand()*5,y+rand()*2-1);}
    t.stroke();
  }
  return c.createPattern(sheet,'repeat')!;
}

export class AtlasPrint {
  readonly waves:CanvasPattern;
  readonly paper:CanvasPattern;
  private readonly sheet=document.createElement('canvas');
  private readonly cells=new Map<string,number>();
  constructor(context:Context){
    this.sheet.width=tile*density*symbols.length;this.sheet.height=tile*density;
    const c=this.sheet.getContext('2d')!;
    symbols.forEach((symbol,i)=>{
      this.cells.set(symbol,i);c.save();c.scale(density,density);
      c.translate(tile*(i+.5),tile*.5);engraving(c,symbol);c.restore();
    });
    this.waves=texture(context,true);this.paper=texture(context,false);
  }
  stamp(c:Context,kind:string,x:number,y:number,size:number){
    const i=this.cells.get(kind);if(i===undefined) return;
    const px=tile*density;
    c.drawImage(this.sheet,i*px,0,px,px,x-size/2,y-size/2,size,size);
  }
}
