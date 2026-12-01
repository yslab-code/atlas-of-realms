// Node 22+. Uses ADB from PATH or ADB. Select a particular device through ANDROID_SERIAL.
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

const exec=promisify(execFile);
const debugPackage='code.yslab.atlas.debug';
async function adb(...args){
 const {stdout}=await exec(process.env.ADB||'adb',args,{encoding:'utf8',timeout:10000,windowsHide:true});
 return stdout.trim();
}
async function connect(url){
 const socket=new WebSocket(url);
 await new Promise((ok,fail)=>{
  const timer=setTimeout(()=>{socket.close();fail(Error('CDP 连接超时'));},5000);
  socket.addEventListener('open',()=>{clearTimeout(timer);ok();},{once:true});
  socket.addEventListener('error',()=>{clearTimeout(timer);fail(Error('无法打开 WebView CDP'));},{once:true});
 });
 let seq=0;const pending=new Map();
 socket.addEventListener('message',event=>{
  const message=JSON.parse(event.data);pending.get(message.id)?.(message);
 });
 return {close:()=>socket.close(),send(method,params={}){
  const id=++seq;
  return new Promise((ok,fail)=>{
   const timer=setTimeout(()=>{pending.delete(id);fail(Error(method+' 超时'));},10000);
   pending.set(id,msg=>{clearTimeout(timer);pending.delete(id);if(msg.error)fail(Error(msg.error.message));else ok(msg.result);});
   socket.send(JSON.stringify({id,method,params}));
  });
 }};
}
async function withPage(packageName,fn){
 if(packageName!==debugPackage)throw Error('仅支持游戏的独立调试包 '+debugPackage);
 const pid=await adb('shell','pidof','-s',packageName);
 if(!/^\d+$/.test(pid))throw Error('调试包未运行');
 const port=await adb('forward','tcp:0','localabstract:webview_devtools_remote_'+pid);
 if(!/^\d+$/.test(port))throw Error('ADB 转发未返回端口');
 let cdp;
 try{
  let page;const until=Date.now()+5000;
  while(!page&&Date.now()<until){
   try{
    const result=await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)});
    if(result.ok){
     const pages=(await result.json()).filter(p=>p.type==='page');
     page=pages.find(p=>p.url.startsWith('https://appassets.androidplatform.net/assets/'))??(pages.length===1?pages[0]:null);
    }
   }catch{/* A newly launched WebView may still be starting its debugger. */}
   if(!page)await delay(150);
  }
  if(!page)throw Error('该调试进程没有可连接的 WebView 页面');
  cdp=await connect(page.webSocketDebuggerUrl);
  return await fn(cdp);
 }finally{cdp?.close();await adb('forward','--remove','tcp:'+port);}
}
function snapshot(){
 const viewport={width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visualWidth:visualViewport?.width??innerWidth,visualHeight:visualViewport?.height??innerHeight};
 const buttons=Array.from(document.querySelectorAll('button,[role="button"],input[type="button"],input[type="submit"]')).flatMap((el)=>{
  const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
  const left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(innerWidth,rect.right),bottom=Math.min(innerHeight,rect.bottom);
  if(left>=right||top>=bottom||style.display==='none'||style.visibility!=='visible'||style.opacity==='0')return [];
  const center={x:(left+right)/2,y:(top+bottom)/2},hit=document.elementFromPoint(center.x,center.y);
  return [{name:(el.getAttribute('aria-label')||el.innerText||el.value||'').trim().replace(/\s+/g,' '),
   action:el.getAttribute('data-do'),testId:el.getAttribute('data-testid'),center,bounds:{left,top,right,bottom},
   disabled:!!el.disabled||el.getAttribute('aria-disabled')==='true',hit:!!hit&&el.contains(hit),
   hitElement:hit?{tag:hit.tagName,id:hit.id,action:hit.closest('[data-do]')?.getAttribute('data-do')??null}:null}];
 });
 const score=document.querySelector('#atlas-score');
 const music=score?{position:score.currentTime,paused:score.paused,source:score.currentSrc,error:score.error?.code}:null;
 const table=document.querySelector('dialog[open] .debrief-table');
 const tutorialRows=table?Array.from(table.rows,r=>Array.from(r.cells,c=>c.innerText.trim())):null;
 return {readyState:document.readyState,location:location.href,bodyText:document.body?.innerText??'',viewport,dpr:devicePixelRatio,buttons,music,tutorialRows};
}
async function evaluate(cdp,fn,arg){
 const expression='('+fn.toString()+')('+(arg===undefined?'':JSON.stringify(arg))+')';
 const reply=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
 if(reply.exceptionDetails)throw Error(reply.exceptionDetails.exception?.description||reply.exceptionDetails.text);
 return reply.result.value;
}
export async function probeWebView(packageName){
 return withPage(packageName,cdp=>evaluate(cdp,snapshot));
}
// Read the same persisted checkpoint the title screen would resume after the UI actions.
export async function tutorialCheckpoint(packageName){
 return withPage(packageName,cdp=>evaluate(cdp,async ()=>{
  const {savedGames}=await import(new URL('save.js',document.baseURI).href);
  const g=savedGames().current;
  if(g?.story?.id!=='tutorial')return null;
  const [city,gate]=g.story.landmarks;
  const owner=g.world.regions[gate].owner;
  return {seed:g.world.seed,turn:g.turn,player:g.player,gateOwner:owner,
   passage:g.treaties.some(t=>t.kind==='passage'&&((t.a===g.player&&t.b===owner)||(t.b===g.player&&t.a===owner))),
   marching:g.nations[g.player].armies.some(a=>a.target===gate),
   cityFood:g.provinces[city].food,delivered:g.story.delivered,ending:g.story.ending??'',
   territories:g.world.regions.map(r=>r.owner),garrisons:g.nations.map(n=>n.armies.map(a=>[a.region,a.troops]))};
 }));
}
// Selects an exact action, test ID, or normalized accessible name. Returns the touched control.
export async function tapWebView(packageName,control){
 if(typeof control!=='string'||!control)throw Error('请提供按钮 action、testId 或完整名称');
 return withPage(packageName,async cdp=>{
  const matches=buttons=>buttons.filter(b=>!b.disabled&&b.hit&&(b.action===control||b.testId===control||b.name===control));
  let candidates=[];
  const deadline=Date.now()+4000;
  do{
   candidates=matches((await evaluate(cdp,snapshot)).buttons);
   if(candidates.length)break;
   // A small landscape viewport may show only the first card in the scrollable dialog.
   // Scroll a unique real button into view, then require the usual hit test and touch input.
   const scrolled=await evaluate(cdp,key=>{
    const scope=document.querySelector('dialog[open]')??document;
    const found=Array.from(scope.querySelectorAll('button')).filter(el=>!el.disabled&&
     el.getClientRects().length&&(el.dataset.do===key||el.dataset.testid===key));
    if(found.length!==1)return false;
    found[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    return true;
   },control);
   if(scrolled)candidates=matches((await evaluate(cdp,snapshot)).buttons);
   if(!candidates.length)await delay(100);
  }while(!candidates.length&&Date.now()<deadline);
  if(candidates.length!==1)throw Error('可点击的匹配控件有 '+candidates.length+' 个：'+control);
  const button=candidates[0];
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...button.center,id:1,radiusX:2,radiusY:2,force:1}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  return button;
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [, ,pkg,key]=process.argv;
 if(key)await tapWebView(pkg,key);
 console.log(JSON.stringify(await probeWebView(pkg),null,2));
}
