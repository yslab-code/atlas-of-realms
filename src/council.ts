import {atWar,hasPact,reputation,seat,type Game,type Result} from './rules.js';
import {chronicle} from './stories.js';
declare module './rules.js' { interface Game {councilTurn?:number} }
type Cost=Partial<Record<'gold'|'grain'|'goods',number>>;
interface Choice {id:string;label:string;effect:string;cost:Cost;apply:()=>void}
interface Decision {id:string;title:string;text:string;options:Choice[]}
function audience(g:Game):Decision|null{
 const s=g.story,n=g.nations[g.player],capital=seat(g,g.player);if(capital<0)return null;
 const partner=s&&!s.ended?s.partner:g.world.countries.find(c=>c.id!==g.player&&seat(g,c.id)>=0&&!atWar(g,g.player,c.id))?.id;
 const foreign=partner!==undefined?g.nations[partner]:undefined;
 const name=partner!==undefined?g.world.countries[partner].name:'邻邦';
 const [city,gate,source]=s?.landmarks??[capital,capital,capital];
 const cityP=g.provinces[city],front=g.provinces[gate],place=g.world.regions[gate].name;
 const key=s?.chronicle?.choices??{},year=g.turn;
 const choice=(id:string,label:string,effect:string,cost:Cost,apply:()=>void):Choice=>({id,label,effect,cost,apply});
 function relations(points:number){if(partner!==undefined&&foreign)n.relations[partner]=foreign.relations[g.player]=Math.max(0,Math.min(100,n.relations[partner]+points));}
 const morale=(p:typeof cityP,points:number)=>{p.morale=Math.max(0,Math.min(100,p.morale+points));};
 const card=(id:string,title:string,text:string,...options:Choice[])=>({id,title,text,options});
 if(s&&!s.ended&&s.id!=='tutorial'){
  const historical=!s.adapted;
  if(s.id==='changping'){
   const holdsFront=g.world.regions[gate].owner===g.player,stationed=holdsFront&&n.armies.some(a=>a.region===gate);
   if(!key.command)return card('command','军议 · 守垒还是易将',historical?'长平壁垒前，廉颇主张持重。邯郸来书催战，前线军粮却日日见少。':'前线主将请求坚守，朝中群臣要求易将进击。',
    choice('hold',stationed?'留将固垒':holdsFront?'预备前线仓粮':'整备都畿粮仓',stationed?'从国库拨40粮至前线，驻军恢复防守。':holdsFront?'国库拨40粮至本国前线仓。':'原前线已失，国库拨40粮入都城仓。',{grain:40},()=>{(holdsFront?front:cityP).food+=40;for(const a of n.armies.filter(a=>holdsFront&&a.region===gate)){a.target=null;a.defending=true;}}),
    ...(stationed?[choice('levy',historical?'改用赵括':'提拔前军都尉','更换前军主将，就地征30丁补员，前线民心−8；敌军接壤时主动出击。',{},()=>{
     const a=n.armies.find(a=>a.region===gate);
     if(!a)return;
     if(front.population>110){a.troops+=30;front.population-=30;}
     for(const t of n.talents)if(t.role==='general'&&t.target===a.id){t.role='idle';t.target=-1;}
     n.talents.push({id:n.nextTalent++,name:historical?'赵括':'前军都尉',focus:'military',skill:3,role:'general',target:a.id,retire:g.turn+48});
     const foe=g.world.regions[gate].neighbors.find(i=>atWar(g,g.player,g.world.regions[i].owner));
     if(foe!==undefined){a.target=foe;a.against=g.world.regions[foe].owner;a.defending=false;}
     morale(front,-8);
    })]:[]));
   if(!key.aid&&year>=3){
    const border=g.world.regions.find(r=>r.owner===g.player&&r.id!==capital&&r.id!==gate&&r.neighbors.some(i=>g.world.regions[i].owner===partner));
    const options=[choice('pledge','质金求援','交付48金作保，援国关系+25，可另订粮契。',{gold:48},()=>{if(foreign)foreign.gold+=48;relations(25);})];
    if(border)options.push(choice('cede','割让'+border.name+'求援','移交一处边地，援国关系+38，重新安顿驻军和属官。',{},()=>{
     border.owner=partner!;g.provinces[border.id].tax=-1;
     for(const a of n.armies.filter(a=>a.region===border.id)){a.region=capital;a.target=null;a.defending=true;}
     for(const t of n.talents)if(t.role==='governor'&&t.target===border.id){t.role='idle';t.target=-1;}relations(38);
    }));
    options.push(choice('levy','强征民夫运粮','前线民心−10，本国从京畿粮仓转运最多30粮；保留国库现款。',{},()=>{const ration=Math.min(30,cityP.food);cityP.food-=ration;front.food+=ration;morale(front,-10);}));
    return card('aid','使书 · 援粮的代价',name+'暂拒无保的粮约。使者要求抵押，边地的父老则希望留在故国。',...options);
   }
   if(!key.evacuation&&year>=6)return card('evacuation','户籍 · 安置前线军民','守线与撤防尚可选择。转移民户的人力与路粮必须先落实。',
    choice('escort','开路安置民户','支20粮安营，民心+5。此后每季耗6粮，沿可通行粮道最多护送40人，累计120人。',{grain:20},()=>{morale(cityP,5);}),
    choice('remain','留民协防','前线获得20粮，民心+4；仍以守线为目标。',{grain:20},()=>{front.food+=20;morale(front,4);}));
  }
  if(s.id==='dingzu'){
   if(!key.transport)return card('transport','军府 · 栈道脚价',historical?'费祎守汉川，姜维请粮。山道上的役夫与驮畜使汉中驻军满额时每季多耗十八份粮。':'前沿驻军满额时每季另耗十八份粮，粮官出具了两份调度案。',
    choice('convoy','征用官运','拨国库60粮抵前线，迅速充实军仓。',{grain:60},()=>{front.food+=60;}),
    choice('road','修栈减耗','耗40物资，此后前线每季额外耗粮减少8。',{goods:40},()=>{front.extraRations=Math.max(0,(front.extraRations??18)-8);}));
   if(!key.envoy&&year>=4)return card('envoy','盟书 · 东来的讯问',name+'使者询问西线军期。送出物资可以修睦，也可只互通边报。',
    choice('gifts','出使通好','赠24物资，关系+22；休战期间可继谈盟约。',{goods:24},()=>{if(foreign)foreign.goods+=24;relations(22);}),
    choice('letters','交换边报','研究+5、关系+6。保留国库物资。',{},()=>{n.research+=5;relations(6);}));
  }
  if(s.id==='jiuchuan'){
   if(s.chapter===1&&!key.breach)return card('breach','断漕 · 河伯急递','河鼓连响，决口冲下来的泥沙堵住了粮船。京畿催赈，粮埠掌柜要知道谁付船钱。',
    choice('grant','给粮户发赈票','拨30金，京畿民心+9，邻埠关系+10；另行签约购粮。',{gold:30},()=>{morale(cityP,9);relations(10);}),
    choice('dyke','先抢修河堤','用35物资修补下游一处堤防；救助本地口粮。',{goods:35},()=>{const p=g.provinces[s.landmarks[5]??city];p.buildings.levee=Math.min(3,p.buildings.levee+1);if(p.disaster?.kind==='洪水')p.disaster=null;morale(cityP,2);}));
   if(s.chapter===2&&!key.toll)return card('toll','开关 · 两张关单',place+'关吏临时加税，邻国船户因此压货。商人要求连续三季实际交割后才肯复航。',
    choice('honor','兑付旧约','支付36金给对岸，关系+12；保持船户的信任。',{gold:36},()=>{if(foreign)foreign.gold+=36;relations(12);}),
    choice('seize','征用扣押的商货','征得邻埠最多28物资，关系−12、信誉−9，后章赴盟要加付保证金。',{},()=>{if(foreign){const taken=Math.min(28,foreign.goods);foreign.goods-=taken;n.goods+=taken;}relations(-12);n.reputation=Math.max(0,reputation(n)-9);}));
   if(s.chapter===3&&!key.congress){
    const distrusted=key.toll==='seize'||reputation(n)<55||atWar(g,g.player,s.partner),price=distrusted?90:28;
    return card('congress','会盟 · 诸侯抵岸',distrusted?'前章扣货、失信或用兵的消息已经传开。邻邦结伴抵岸，要求重金作保。':'商路上按季兑现的账册送到会场。邻邦愿共同修约，各国等候会盟。',
     choice('compact','以盟约共治','出资'+price+'金作保，关系+'+(distrusted?18:26)+'；可派使正式结盟。',{gold:price},()=>{if(foreign)foreign.gold+=price;relations(distrusted?18:26);}),
     choice('occupy','宣示关权','支持武力控制争议关隘，京畿民心+5、对岸关系−10；须实际取得关隘。',{},()=>{morale(cityP,5);relations(-10);}));
   }
  }
  if(s.id==='duhai'){
   if(!key.charter)return card('charter','船契 · 通道两端的印信','受援地'+g.world.regions[city].name+'与产粮地'+g.world.regions[source].name+'隔着'+place+'。船户只运已付款项的粮，余粮十份留给本地。',
    choice('charter','购买运粮船契','支付18金签署粮商合同。每批另付实价粮款及5金运费。',{gold:18},()=>{if(foreign)foreign.gold+=18;}),
    choice('escort','整备自有船队','支付25物资备船。每批另付实价粮款及3金运费。',{goods:25},()=>{}));
   if(s.delivered>=2&&!key.pilots)return card('pilots','渡口 · 谁来掌舵','第二批粮船抵港后，老船户要求增添领航员。沿岸官署也愿征调现役水手。',
    choice('hire','雇用当地领航员','赐15金给沿岸船户，关系+6。',{gold:15},()=>{if(foreign)foreign.gold+=15;relations(6);}),
    choice('levy','征调本地水手','节省现款，受援城民心−5。',{},()=>{morale(cityP,-5);}));
  }
 }
 // Free campaigns and completed stories receive seasonal petitions from the live economy.
 if((s&&!s.ended)||g.councilTurn===year||year<4||year%4!==0)return null;
 const hungry=g.world.regions.find(r=>r.owner===g.player&&g.provinces[r.id].food<6);
 if(hungry&&n.shortage>0)return card('shortage-'+year,'急奏 · '+hungry.name+'粮价骤起','当地存粮即将告罄，商人和官仓分别呈上补给方案。',
  choice('grain','从国仓赈给','拨国粮30至当地，民心+6。',{grain:30},()=>{g.provinces[hungry.id].food+=30;morale(g.provinces[hungry.id],6);}),
  choice('reserve','留粮保军','国库存粮留作军需，当地民心−4。',{},()=>{morale(g.provinces[hungry.id],-4);}));

 const local=n.talents.find(t=>t.role==='idle'&&t.skill<5),phase=Math.floor(year/4)%3;
 if(phase===1&&local)return card('academy-'+year,'学府 · 新编乡牒',local.name+'整理出一册地方舆图，学官希望派其出访采风。',
  choice('study','资助访学','拨20金，'+local.name+'才干+1。',{gold:20},()=>{local.skill++;}),
  choice('archive','收入官藏','研究+4，保留差旅费。',{},()=>{n.research+=4;}));
 if(phase===2&&foreign)return card('embassy-'+year,'外交 · 邻国的修聘',name+'遣使请求互通边情。',
  choice('host','以礼接使','支付12金，双方关系+6。',{gold:12},()=>{foreign.gold+=12;relations(6);}),
  choice('delay','暂缓修聘','挡回使团，关系−2。',{},()=>{relations(-2);}));
 return card('market-'+year,'市署 · 粮商议价',n.shortage?'地方口粮告罄，仓吏请求赈给。':'粮商在都城呈递账目，建议趁本季备荒。',
  choice('release','拨粮平粜','国库拨25粮至首府，民心+5。',{grain:25},()=>{g.provinces[capital].food+=25;morale(g.provinces[capital],5);}),
  choice('survey','命市吏核价','研究+2，保留粮仓。',{},()=>{n.research+=2;}));
}
export function currentDecision(g:Game){
 const card=audience(g);if(!card)return null;
 return {id:card.id,title:card.title,text:card.text,options:card.options.map(({id,label,effect})=>({id,label,effect}))};
}
export function resolveDecision(g:Game,event:string,id:string,apply:boolean):Result{
 const card=audience(g),selected=card?.options.find(o=>o.id===id);
 if(!card||card.id!==event||!selected)return {ok:false,message:'这份奏折已经结案或选项不存在。'};
 const entries=Object.entries(selected.cost) as [keyof Cost,number][];
 if(entries.some(([resource,cost])=>g.nations[g.player][resource]<cost))return {ok:false,message:'国库不足以执行这项批复。'};
 if(apply){
  for(const [resource,cost] of entries)g.nations[g.player][resource]-=cost;selected.apply();
  if(g.story&&!g.story.ended)chronicle(g.story,g.turn).choices[event]=id;else g.councilTurn=g.turn;
  g.report.push(card.title+'：'+selected.label+'。'+selected.effect);
 }
 return {ok:true,message:selected.effect};
}
