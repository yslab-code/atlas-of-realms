// Audio preferences are device settings and live outside both game saves.
type Channel = 'music' | 'effects';
type Cue = 'page' | 'seal' | 'spring' | 'summer' | 'autumn' | 'winter';
interface Preferences {music:boolean;effects:boolean;musicVolume:number;effectsVolume:number}
const key='atlas.audio.preferences.v1';
const defaults:Preferences={music:true,effects:true,musicVolume:38,effectsVolume:50};
function read():Preferences {
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'null');
    if(!saved||typeof saved!=='object')return {...defaults};
    const level=(n:unknown,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?Math.max(0,Math.min(100,Math.round(n))):fallback;
    return {music:typeof saved.music==='boolean'?saved.music:defaults.music,effects:typeof saved.effects==='boolean'?saved.effects:defaults.effects,
      musicVolume:level(saved.musicVolume,defaults.musicVolume),effectsVolume:level(saved.effectsVolume,defaults.effectsVolume)};
  } catch {return {...defaults};}
}
const prefs=read();
const music=document.createElement('audio');
music.id='atlas-score';
music.preload='metadata';
music.loop=true;
document.body.appendChild(music);
const effects=new Map<Cue,HTMLAudioElement>();
const seasons:Cue[]=['spring','summer','autumn','winter'];
let unlocked=false,nativePaused=false,pageAway=false,scoreFailed=false;
// A WebView asset response may not implement byte ranges. A local blob is seekable,
// so looping can reliably seek to time zero even on those Android versions.
void fetch('./media/audio/mountains-on-paper.ogg').then(async response=>{
  if(!response.ok)throw Error('配乐读取失败');
  music.src=URL.createObjectURL(new Blob([await response.arrayBuffer()],{type:'audio/ogg'}));
  sync();
}).catch(()=>{
  scoreFailed=true;const status=document.getElementById('audio-status');
  if(status)status.textContent='本地配乐读取失败。';
});
function active(){return unlocked&&!nativePaused&&!pageAway&&!document.hidden;}
function store(){
  try{localStorage.setItem(key,JSON.stringify(prefs));}
  catch{const e=document.getElementById('audio-status');if(e)e.textContent='设备存储不可用，声音设置仅在本次运行保留。';}
}
function stopEffects(){
  for(const audio of effects.values()){audio.pause();if(audio.readyState!==0)audio.currentTime=0;}
}
function sync(){
  music.volume=prefs.musicVolume/100;
  if(!active()||!prefs.music||!prefs.musicVolume)music.pause();
  else if(music.src&&music.paused)void music.play().catch((error:DOMException)=>{
    if(error.name==='NotSupportedError'){
      const e=document.getElementById('audio-status');if(e)e.textContent='当前系统媒体组件无法播放配乐。';
    }
  });
  for(const effect of effects.values())effect.volume=prefs.effectsVolume/100;
  if(!active()||!prefs.effects||!prefs.effectsVolume)stopEffects();
}
function unlock(e:Event){
  if(!e.isTrusted)return;
  unlocked=true;sync();
}
export function playCue(cue:Cue){
  if(!active()||!prefs.effects||!prefs.effectsVolume)return;
  let sound=effects.get(cue);
  if(!sound){
    sound=document.createElement('audio');sound.src='./media/audio/'+cue+'.ogg';sound.dataset.cue=cue;
    effects.set(cue,sound);document.body.appendChild(sound);
  }
  // A rapid sequence of menu actions should produce one clear gesture at a time.
  stopEffects();sound.volume=prefs.effectsVolume/100;
  void sound.play().catch(()=>{ /* Canceled by a subsequent gesture or by backgrounding. */ });
}
export function soundSeason(turn:number){playCue(seasons[(turn-1)%4]);}
export function soundControls(){
  const row=(kind:Channel,label:string)=>{
    const volume=prefs[kind==='music'?'musicVolume':'effectsVolume'];
    return '<div class="card"><label class="check"><input type="checkbox" data-audio-switch="'+kind+'" '+(prefs[kind]?'checked':'')+'>'+label+'</label>'+
      '<label>'+label+'音量 <output data-audio-level="'+kind+'">'+volume+'%</output><input type="range" min="0" max="100" step="1" value="'+volume+'" data-audio-volume="'+kind+'"></label></div>';
  };
  return row('music','配乐')+row('effects','音效')+'<p class="hint" id="audio-status" role="status">'+(scoreFailed?'本地配乐读取失败。':'原创配乐《山河入卷》')+'</p>';
}
document.addEventListener('pointerup',unlock,true);
document.addEventListener('keydown',unlock,true);
document.addEventListener('click',e=>{
  unlock(e);
  const id=(e.target as Element).closest<HTMLElement>('[data-do]')?.dataset.do;
  if(!id)return;
  if(id==='save'||id==='start-game')playCue('seal');
  else if(id==='home-story'||id==='home-preset'||id==='home-random'||id==='pause'||id==='continue'||id.startsWith('tab-')||id.startsWith('story-')||id.startsWith('section-'))playCue('page');
},true);
document.addEventListener('change',e=>{
  const el=e.target as HTMLInputElement,kind=el.dataset.audioSwitch;
  if(kind!=='music'&&kind!=='effects')return;
  prefs[kind]=el.checked;sync();store();
  if(kind==='effects'&&el.checked)playCue('seal');
});
document.addEventListener('input',e=>{
  const el=e.target as HTMLInputElement,kind=el.dataset.audioVolume;
  if(kind!=='music'&&kind!=='effects')return;
  const value=Math.round(el.valueAsNumber);if(!Number.isFinite(value))return;
  prefs[kind==='music'?'musicVolume':'effectsVolume']=Math.max(0,Math.min(100,value));sync();store();
  const out=document.querySelector('[data-audio-level="'+kind+'"]');if(out)out.textContent=value+'%';
});
document.addEventListener('visibilitychange',sync);
window.addEventListener('pagehide',()=>{pageAway=true;sync();});
window.addEventListener('pageshow',()=>{pageAway=false;sync();});
window.addEventListener('atlas-audio-pause',()=>{nativePaused=true;sync();});
window.addEventListener('atlas-audio-resume',()=>{nativePaused=false;sync();});
