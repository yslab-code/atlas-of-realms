// Original score and synthesis for 《山河入卷》. No samples, soundfonts or network resources.
// Regenerate from the repository root: node tools/compose-audio.mjs [path-to-ffmpeg]
// Only the checked-in Ogg files ship. FFmpeg with libvorbis is required only for regeneration.
import {mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const rate=32000,tau=Math.PI*2,beat=60/84,bar=beat*3;
const directory=resolve('media/audio');mkdirSync(directory,{recursive:true});
const ffmpeg=process.argv[2]||'ffmpeg';
let rng=931712;
function noise(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/2147483648-1;}
const hz=n=>440*2**((n-69)/12);
const notes={D:62,E:64,F:66,A:69,B:71,d:74,e:76,f:78,a:81,b:83,L:57,M:59};
// 3/4, D pentatonic; F/f designate the major third (F sharp). Each pair is pitch + length in eighths.
// Four eight-bar phrases: opening rubato-like plucks, a flute answer, brighter upper register, return.
const melody=[
 'D2 F1 E1 D2','A2 B1 A1 F2','E3 D1 M2','D4 -2','F1 A2 d1 B2','A3 F1 E2','D2 E1 M1 L2','D4 -2',
 '-1 A1 B2 d2','e2 d1 B1 A2','F3 A1 B2','A4 -2','d2 e1 f1 e2','B1 d2 A1 F2','E2 F1 E1 D2','M2 D2 -2',
 'F1 A1 B1 d1 e2','f3 e1 d2','B1 d1 A2 F2','A3 B1 d2','e1 f1 a2 f2','e2 d1 B1 A2','F2 E1 D1 M2','D4 -2',
 '-1 D1 F2 A2','B3 A1 F2','E2 F1 E1 D2','M2 L2 -2','D1 E1 F2 A2','B2 A1 F1 E2','D3 M1 L2','D4 -2'
];
const harmony=[
 [38,45,54],[35,42,50],[40,47,55],[38,45,54],[43,50,59],[42,49,57],[45,52,59],[38,45,54],
 [35,42,50],[43,50,59],[38,45,54],[45,52,59],[43,50,59],[35,42,50],[40,47,55],[45,52,57],
 [38,45,54],[43,50,59],[35,42,50],[42,49,57],[43,50,59],[45,52,61],[40,47,55],[38,45,54],
 [38,45,54],[35,42,50],[43,50,59],[45,52,57],[38,45,54],[43,50,59],[45,52,59],[38,45,54]
];
function track(seconds){const n=Math.round(seconds*rate);return [new Float32Array(n),new Float32Array(n)];}
function voice(buf,kind,note,onset,length,level,pan=0){
 const dryL=level*Math.sqrt((1-pan)/2),dryR=level*Math.sqrt((1+pan)/2);
 const duration=kind==='pluck'?Math.min(3,length+1):length;
 const size=Math.ceil(duration*rate),start=Math.round(onset*rate),freq=hz(note),N=buf[0].length;
 let phase=0,slow=0,last=0;const bend=kind==='reed'?.012:0;
 for(let i=0;i<size;i++){
  const t=i/rate,u=t/duration,r=noise();slow=.965*slow+.035*r;
  phase+=tau*freq/rate*(1-bend*Math.exp(-t/.085)+(kind==='reed'?.0028*Math.sin(tau*4.6*t)*Math.min(t/.3,1):0));
  const attack=Math.min(1,t/(kind==='reed'?.075:kind==='bow'?.13:.004));
  let value;
  if(kind==='pluck'){
   const env=Math.exp(-3.4*t/Math.min(1.9,length+.42));
   value=(Math.sin(phase)+.36*Math.sin(phase*2.001)*Math.exp(-t*3)+.21*Math.sin(phase*3.004)*Math.exp(-t*5)
    +.09*Math.sin(phase*5.011)*Math.exp(-t*8)+.12*(r-last)*Math.exp(-t*100))*env;
  }else if(kind==='reed'){
   const release=Math.min(1,(duration-t)/.16);
   value=(Math.sin(phase)+.23*Math.sin(2*phase)+.085*Math.sin(3*phase)+.095*slow)*release*(.9+.1*Math.sin(Math.PI*u));
  }else if(kind==='bow'){
   value=(Math.sin(phase)+.32*Math.sin(phase*2)+.13*Math.sin(phase*3))*(.85+.15*Math.sin(tau*1.3*t))*Math.min(1,(duration-t)/.32);
  }else{
   value=(Math.sin(phase)+.44*Math.sin(2.71*phase)*Math.exp(-t*4)+.19*Math.sin(4.14*phase)*Math.exp(-t*6))*Math.exp(-4*u);
  }
  const s=value*attack*Math.min(1,(duration-t)/.028),k=(start+i)%N;
  buf[0][k]+=s*dryL;buf[1][k]+=s*dryR;last=r;
 }
}
function room(buf,loop){
 const dry=buf.map(c=>c.slice()),n=dry[0].length;
 for(const [sec,gain,flip] of [[.037,.115,1],[.083,.08,0],[.157,.062,1],[.269,.047,0],[.38,.028,1]]){
  const delay=Math.round(rate*sec);
  for(let c=0;c<2;c++)for(let i=0;i<n;i++){const j=i-delay;if(j>=0||loop)buf[c][i]+=dry[c^flip][(j+n)%n]*gain;}
 }
}
function encode(name,title,buf,peak){
 const size=buf[0].length;let max=0;
 for(const ch of buf)for(const s of ch)max=Math.max(max,Math.abs(s));
 const pcm=Buffer.alloc(size*4),gain=32750*peak/max;
 for(let i=0;i<size;i++)for(let c=0;c<2;c++)pcm.writeInt16LE(Math.round(buf[c][i]*gain),i*4+c*2);
 const result=spawnSync(ffmpeg,['-hide_banner','-loglevel','error','-y','-f','s16le','-ar',String(rate),'-ac','2','-i','pipe:0',
  '-c:a','libvorbis','-q:a','4','-metadata','title='+title,'-metadata','artist=万国舆图',join(directory,name+'.ogg')],{input:pcm,windowsHide:true});
 if(result.error||result.status!==0)throw result.error||Error(result.stderr.toString());
 console.log(name,(size/rate).toFixed(2)+' s');
}
const score=track(32*bar);
for(let m=0;m<32;m++){
 const section=Math.floor(m/8),ch=harmony[m],start=m*bar;let offset=0;
 for(const token of melody[m].split(' ')){
  const pitch=notes[token[0]],len=Number(token.slice(1))/2;
  if(pitch!==undefined){
   const lead=section===1||section===2?'reed':'pluck';
   voice(score,lead,pitch,start+offset*beat,beat*len*.91,lead==='reed'?.31:.54,-.08);
   if(section===2&&len>=1)voice(score,'pluck',pitch-12,start+offset*beat+.018,.55,.28,-.28);
  }offset+=len;
 }
 if(offset!==3)throw Error('小节拍数错误 '+(m+1));
 if(m%8!==7||section===2){
  voice(score,'bow',ch[0],start+.012,beat*(m%2?1.65:2.43),.21,-.08);
  const pattern=section===2?[[.5,1],[1,2],[1.5,1],[2,2],[2.5,1]]:[[.5,1],[1.5,2],[2.5,1]];
  for(const [b,index] of pattern)voice(score,'pluck',ch[index]+(section===1?12:0),start+b*beat,.63,index===1?.20:.25,.39);
 }else voice(score,'pluck',ch[0]+12,start,1.3,.34,-.25);
 if((m===5||m===13||m===21||m===29))voice(score,'bell',ch[2]+24,start+beat*2,1.75,.115,.48);
 if(section===3&&m%2===0)voice(score,'reed',ch[2]+12,start+beat*.15,beat*1.45,.17,.27);
}
room(score,true);encode('mountains-on-paper','山河入卷',score,.80);

const paper=track(.29);let previous=0,smooth=0;
for(let i=0;i<paper[0].length;i++){
 const t=i/rate,r=noise();smooth=.45*r+.55*smooth;
 const stroke=Math.exp(-(((t-.08)/.046)**2))+.63*Math.exp(-(((t-.165)/.039)**2));
 const s=(smooth-previous*.74)*stroke*Math.min(1,t/.015);previous=smooth;
 paper[0][i]=s*(1.1-t*1.9);paper[1][i]=s*(.58+t*1.5);
}encode('page','翻卷',paper,.45);
const seal=track(.26);
for(let i=0;i<seal[0].length;i++){
 const t=i/rate;const s=Math.min(1,t/.002)*(Math.sin(tau*(99*t+.09*(1-Math.exp(-50*t))))*Math.exp(-t*33)+.39*Math.sin(tau*366*t)*Math.exp(-t*49)+noise()*.22*Math.exp(-t*140));
 seal[0][i]=s;seal[1][i]=s*.95;
}encode('seal','落印',seal,.64);
// Four brief seasonal responses, each with a different contour and articulation.
for(const [key,name,tones] of [
 ['spring','春启',[[62,0],[66,.13],[69,.28]]],['summer','夏长',[[69,0],[71,.095],[74,.23]]],
 ['autumn','秋成',[[74,0],[69,.165],[66,.34]]],['winter','冬藏',[[59,0],[57,.20],[50,.42]]]
]){
 const cue=track(1.45);for(const [i,[p,t]] of tones.entries())voice(cue,key==='winter'?'bell':'pluck',p,t,.47,.7-i*.10,(i-1)*.16);
 room(cue,false);encode(key,name,cue,.59);
}
