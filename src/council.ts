import {addChronicle,addEdict,adjustTalentLoyalty,aptitude,atWar,coalitionTargets,hasPact,openEdge,order,previewOrder,provinceFood,reputation,seat,supplyRoute,talentLoyalty,type Action,type Game,type Result} from './rules.js';
import {chronicle} from './stories.js';
declare module './rules.js' { interface Game {councilTurn?:number;councilHistory?:Record<string,number>} }
type Cost=Partial<Record<'gold'|'grain'|'goods',number>>;
interface Choice {id:string;label:string;effect:string;cost:Cost;ruleOrder?:Action;apply:()=>void}
interface Decision {id:string;title:string;text:string;detail?:string;options:Choice[]}
function audience(g:Game):Decision|null{
 const s=g.story,n=g.nations[g.player],capital=seat(g,g.player);if(capital<0)return null;
 const own=g.world.regions.filter(r=>r.owner===g.player);
 const partner=s&&!s.ended?s.partner:g.world.countries.find(c=>c.id!==g.player&&seat(g,c.id)>=0&&!atWar(g,g.player,c.id))?.id;
 const foreign=partner!==undefined?g.nations[partner]:undefined;
 const name=partner!==undefined?g.world.countries[partner].name:'邻邦';
 const [city,gate,source]=s?.landmarks??[capital,capital,capital];
 const cityP=g.provinces[city],front=g.provinces[gate],place=g.world.regions[gate].name;
 const key=s?.chronicle?.choices??{},year=g.turn;
 const choice=(id:string,label:string,effect:string,cost:Cost,apply:()=>void):Choice=>({id,label,effect,cost,apply});
 function relations(points:number,who=partner){if(who!==undefined&&g.nations[who])n.relations[who]=g.nations[who].relations[g.player]=Math.max(0,Math.min(100,n.relations[who]+points));}
 const morale=(p:typeof cityP,points:number)=>{p.morale=Math.max(0,Math.min(100,p.morale+points));};
 const card=(id:string,title:string,text:string,...options:Choice[])=>({id,title,text,options});
 if(s&&!s.ended&&s.id!=='tutorial'){
  const historical=!s.adapted;
  if(s.id==='changping'){
   const holdsFront=g.world.regions[gate].owner===g.player,stationed=holdsFront&&n.armies.some(a=>a.region===gate);
   if(!key.command)return card('command','军议 · 守垒还是易将',historical?'长平壁垒前，廉颇主张持重。邯郸来书催战，前线军粮却日日见少。':'前线主将请求坚守，朝中群臣要求易将进击。',
    choice('hold',stationed?'留将固垒':holdsFront?'预备前线仓粮':'整备都畿粮仓',stationed?'从国库拨40粮至前线，驻军恢复防守。':holdsFront?'国库拨40粮至本国前线仓。':'原前线已失，国库拨40粮入都城仓。',{grain:40},()=>{(holdsFront?front:cityP).food+=40;for(const a of n.armies.filter(a=>holdsFront&&a.region===gate)){a.target=null;a.defending=true;}}),
    ...(stationed?[choice('levy',historical?'改用赵括':'提拔前军都尉','更换前军主将，就地征30丁补员，前线民心−8；敌军接壤时当季主动出击。',{},()=>{
     const a=n.armies.find(a=>a.region===gate);
     if(!a)return;
     if(front.population>110){a.troops+=30;a.frontlineTroops=(a.frontlineTroops??0)+30;front.population-=30;}
     for(const t of n.talents)if(t.role==='general'&&t.target===a.id){t.role='idle';t.target=-1;}
     n.talents.push({id:n.nextTalent++,name:historical?'赵括':'前军都尉',focus:'military',skill:3,role:'general',target:a.id,retire:g.turn+48});
     const foe=g.world.regions[gate].neighbors.find(i=>atWar(g,g.player,g.world.regions[i].owner)&&openEdge(g,gate,i))??g.world.regions[gate].neighbors.find(i=>atWar(g,g.player,g.world.regions[i].owner));
     if(foe!==undefined){a.target=foe;a.against=g.world.regions[foe].owner;a.defending=false;a.lockedUntil=g.turn;}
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
    options.push(choice('levy','强征民夫运粮','前线民心−10，从京畿粮仓转运最多30粮；魏国关系不变（后续需另行修好）。',{},()=>{const ration=Math.min(30,cityP.food);cityP.food-=ration;front.food+=ration;morale(front,-10);}));
    return card('aid','使书 · 援粮的代价',name+'暂拒无保的粮约。使者要求抵押，边地的父老则希望留在故国。',...options);
   }
   if(!key.evacuation&&year>=6)return card('evacuation','户籍 · 安置前线军民','守线与撤防尚可选择。转移民户的人力与路粮必须先落实。',
    choice('escort','开路安置民户','支20粮安营，民心+5。此后每季耗6粮，沿可通行粮道最多护送40人，累计120人。',{grain:20},()=>{morale(cityP,5);}),
    choice('remain','留民协防','前线获得20粮，民心+4；仍以守线为目标。',{grain:20},()=>{front.food+=20;morale(front,4);}));
   if(key.command&&key.aid&&key.evacuation&&!key.rumor&&year>=8&&stationed)return card('rumor','密报 · 敌营反间流言','细作报称敌方散布主将怯战流言。是重整壁垒、还是借流言省粮诱敌？',
    choice('steady','清查流言固垒','支30金犒军，前线民心+6、前线增筑1级关城（未满三级时）。',{gold:30},()=>{morale(front,6);front.buildings.fort=Math.min(3,(front.buildings.fort??0)+1);}),
    choice('decoy','将计就计减耗','前线军粮额外耗减半，国仓得20粮，但信誉−4。',{},()=>{front.extraRations=Math.max(0,Math.floor((front.extraRations??12)/2));n.grain+=20;n.reputation=Math.max(0,reputation(n)-4);}));
  }
  if(s.id==='dingzu'){
   if(!key.transport)return card('transport','军府 · 栈道脚价',historical?'费祎守汉川，姜维请粮。山道上的役夫与驮畜使汉中驻军满额时每季多耗十八份粮。':'前沿驻军满额时每季另耗十八份粮，粮官出具了两份调度案。',
    choice('convoy','征用官运','拨国库60粮抵前线，迅速充实军仓。',{grain:60},()=>{front.food+=60;}),
    choice('road','修栈减耗','耗40物资，此后前线每季额外耗粮减少8。',{goods:40},()=>{front.extraRations=Math.max(0,(front.extraRations??18)-8);}));
   if(!key.envoy&&year>=4)return card('envoy','盟书 · 东来的讯问',name+'使者询问西线军期。送出物资可以修睦，也可只互通边报。',
    choice('gifts','出使通好','赠24物资，关系+22；休战期间可继谈盟约。',{goods:24},()=>{if(foreign)foreign.goods+=24;relations(22);}),
    choice('letters','交换边报','研究+5、关系+6。保留国库物资。',{},()=>{n.research+=5;relations(6);}));
   if(key.transport&&key.envoy&&!key.qishan&&year>=7&&g.world.regions[gate].owner===g.player)return card('qishan','军议 · 前线屯垦与北伐','汉中军府上呈两案：或发物资整备兵甲伺机出击，或就地屯田减耗积谷。',
    choice('arms','整备出征军械','耗40物资，前线增募35兵（不耗人口民心），军备充实。',{goods:40},()=>{const a=n.armies.find(x=>x.region===gate)??n.armies[0];if(a)a.troops+=35;}),
    choice('tuntian','汉中屯田积粮','耗25金开垦屯田，前线存粮+28、国仓+24。',{gold:25},()=>{front.food+=28;n.grain+=24;}));
  }
  if(s.id==='jiuchuan'){
   if(s.chapter===1&&!key.breach)return card('breach','断漕 · 河伯急递','河鼓连响，决口冲下来的泥沙堵住了粮船。京畿催赈，粮埠掌柜要知道谁付船钱。',
    choice('grant','给粮户发赈票','拨30金，京畿民心+9，邻埠关系+10；缔约通商后自动转运，手动购粮亦可计入。',{gold:30},()=>{morale(cityP,9);relations(10);}),
    choice('dyke','先抢修河堤','用35物资修补下游堤防，兼拨18粮救助本地口粮。',{goods:35},()=>{const p=g.provinces[s.landmarks[5]??city];p.buildings.levee=Math.min(3,p.buildings.levee+1);p.food+=18;if(p.disaster?.kind==='洪水')p.disaster=null;morale(cityP,2);}));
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
 // Quick conquest and challenges skip routine domestic petitions.
 if(g.playstyle==='quick'||g.playstyle==='challenge')return null;
 // Free campaigns and completed stories receive seasonal petitions driven by live state.
 if((s&&!s.ended)||g.councilTurn===year)return null;
 const hist=g.councilHistory??{};
 const ready=(k:string,cd=9)=>year-(hist[k]??-99)>=cd;

 // 1. Active relief mandate blocked by broken supply line -> only ask when exception happens
 const blockedMandate=(g.mandates??[]).find(m=>m.status==='active'&&m.kind==='relief_commission'&&g.world.regions[m.regionId]?.owner===g.player&&supplyRoute(g,g.player,seat(g,g.player),m.regionId).length===0);
 if(blockedMandate&&ready('mandate_exc',4)){
  const r=g.world.regions[blockedMandate.regionId],left=blockedMandate.reservedGrain??0;
  return {
   id:'mandate_exc-'+year,
   title:`急报 · ${r.name}赈路中断`,
   text:`${blockedMandate.title}尚余 ${left} 粮待送，但往${r.name}通路受阻，守令请旨变通。`,
   detail:`已送达 ${blockedMandate.delivered} 粮保留本地，不追回；若撤回余粮，${left} 粮即刻退回国仓。`,
   options:[
    choice('remit',`改行缓征${r.name}四季`,`收回余粮 ${left} 并免${r.name}四季度赋税，期满自动恢复原税例。`,{},()=>{
     if(left>0){n.grain+=left;blockedMandate.reservedGrain=0;}
     blockedMandate.status='revoked';blockedMandate.summary=`路阻改行缓征，退回未用 ${left} 粮`;
     order(g,{type:'taxRemission',region:r.id,seasons:4},g.player);
    }),
    choice('wait','暂留额度待路通',`保留 ${left} 粮专款，待水退或借道恢复后由原守令续送。`,{},()=>{
     blockedMandate.summary=`暂留 ${left} 粮待路通后续送`;
    })
   ]
  };
 }

 if(year>=5&&year%4===1){
  const doneM=(g.mandates??[]).find(m=>m.kind==='relief_commission'&&m.status==='completed'&&!m.reviewed&&m.executorTalentId!==undefined);
  const revExec=doneM?n.talents.find(t=>t.id===doneM.executorTalentId&&t.role==='governor'):undefined;
  const revR=doneM?g.world.regions[doneM.regionId]:undefined;
  if(doneM&&revExec&&revR){
   return {
    id:'review-'+year,
    title:`春考 · ${revExec.name}赈济述职`,
    text:`去年委任${revExec.name}办理${revR.name}冬赈，实送达 ${doneM.delivered} 粮；今春朝会考绩，请批示升赏。`,
    detail:`该大区尚余协调空缺，可将${revExec.name}破格升任大区巡按（统筹全大区粮务、农税增益），或赐金加才留郡。`,
    options:[
     choice('promote',`晋升巡按（辖第 ${revR.macro+1} 大区）`,`${revExec.name}升为大区巡按（统筹辖区调粮，农产 +3%、税 +1），记入履历。`,{},()=>{
      doneM.reviewed=true;
      const oldInsp=n.talents.find(t=>t.role==='inspector'&&t.target===revR.macro);
      if(oldInsp){oldInsp.role='idle';oldInsp.target=-1;}
      revExec.role='inspector';revExec.target=revR.macro;
      (revExec.deeds??=[]).push(`第${g.turn}季：因${revR.name}赈绩升任巡按`);
      adjustTalentLoyalty(revExec,15,`第${g.turn}季：考绩升任巡按 (+15)`);
      addChronicle(g,'mandate',`${revExec.name}考绩升巡按`,`春考核验${revR.name}赈务有功，晋${revExec.name}为第 ${revR.macro+1} 大区巡按。`,[revR.id]);
     }),
     choice('reward',`赐金升才留任`,'赐 20 金赏励，当地民心 +5，且若才能未满 5 则提升 +1。',{gold:20},()=>{
      doneM.reviewed=true;
      morale(g.provinces[revR.id],5);
      if(revExec.skill<5)revExec.skill++;
      revExec.rewardedUntil=g.turn+8;
      (revExec.deeds??=[]).push(`第${g.turn}季：春考${revR.name}赈绩赐赏升才`);
      adjustTalentLoyalty(revExec,10,`第${g.turn}季：春考赐金升才留任 (+10)`);
      addChronicle(g,'mandate',`${revExec.name}受赏留郡`,`春考赏勉${revExec.name} 20 金，${revR.name}民心大振。`,[revR.id]);
     }),
     choice('record','录功照常留郡','录其赈绩于官册，照常留任太守。',{},()=>{
      doneM.reviewed=true;
      (revExec.deeds??=[]).push(`第${g.turn}季：${revR.name}赈绩录功`);
      adjustTalentLoyalty(revExec,5,`第${g.turn}季：春考赈绩录功 (+5)`);
     })
    ]
   };
  }
 }
 if(year<3)return null;
 const hungry=own.find(r=>g.provinces[r.id].food<8);
 if(hungry&&(n.shortage>0||hungry.id===capital)&&ready('shortage',6))
  return card('shortage-'+year,'急奏 · '+hungry.name+'粮价骤起','当地存粮即将告罄，商人和官仓分别呈上补给方案。',
   {id:'grain',label:'从国仓急赈济民',effect:'从国仓实送30粮到当地，民心共+10（赈济+4，朝廷安抚+6）。',
    cost:{grain:30},ruleOrder:{type:'relief',regions:[hungry.id]},apply:()=>morale(g.provinces[hungry.id],6)},
   choice('reserve','平粜限价保军','拨20金补贴市价（省粮+22，民心−3）。',{gold:20},()=>{g.provinces[hungry.id].food+=22;morale(g.provinces[hungry.id],-3);}));

 // 2. Core governance grain dilemma: needy province vs frontier garrison (relaxed in winter!)
 const poorProvince=own.find(r=>!(g.mandates??[]).some(m=>m.status==='active'&&m.kind==='relief_commission'&&m.regionId===r.id)&&
  (g.provinces[r.id].food<18||provinceFood(g,r.id).balance<0||((g.turn-1)%4===3&&g.provinces[r.id].food<26)));
 const frontierGuard=own.find(r=>r.id!==poorProvince?.id&&(n.armies.some(a=>a.region===r.id&&a.troops>0)||r.neighbors.some(v=>g.world.regions[v].owner!==g.player)));
 if(poorProvince&&frontierGuard&&ready('dilemma',9)){
  const pPoor=g.provinces[poorProvince.id],pFront=g.provinces[frontierGuard.id];
  const sponsor=n.talents.find(t=>t.role==='scholar')??n.talents[0];
  const currentGov=n.talents.find(t=>t.role==='governor'&&t.target===poorProvince.id);
  const exec=currentGov??n.talents.slice().sort((a,b)=>aptitude(b,'governor')-aptitude(a,'governor')).find(t=>t.role==='idle')??n.talents[0];
  const execPower=exec?aptitude(exec,'governor'):2;
  const routeOpen=supplyRoute(g,g.player,capital,poorProvince.id).length>0;
  const frontRouteOpen=supplyRoute(g,g.player,capital,frontierGuard.id).length>0;
  const canAfford=n.grain>=24;
  const speedText=execPower>=4?'当季一次送足':execPower===3?'约一两季分批送达':'跨两季缓缓送达';
  const detailText=`主办：${sponsor?.name??'户曹'}｜执行：${exec?.name??'地方官'}（民政适任 ${execPower}，${speedText}）。`+
   `${poorProvince.name}存粮 ${pPoor.food}，本季净余 ${provinceFood(g,poorProvince.id).balance}；${frontierGuard.name}存粮 ${pFront.food}。`+
   (routeOpen?'粮道畅通，同一笔 24 粮只能先保一处。':'往'+poorProvince.name+'粮道受阻，已切为可执行替案。');

  const allyDepot=own.find(r=>r.id!==poorProvince.id&&r.id!==frontierGuard.id&&supplyRoute(g,g.player,r.id,poorProvince.id).length>0&&g.provinces[r.id].food>=32);
  const frontGuardGeneral=n.talents.find(t=>t.role==='general'&&n.armies.some(a=>a.id===t.target&&a.region===frontierGuard.id));
  if(routeOpen&&canAfford){
   const opts:Choice[]=[
    choice('relief',`开仓赈民（${poorProvince.name}）`,`拨 24 粮交${exec?.name??'守令'}跨季办理，预计${poorProvince.name}过冬无虞（${speedText}）；边军口粮须另筹。`,{grain:24},()=>{
     if(exec&&exec.role==='idle'){exec.role='governor';exec.target=poorProvince.id;}
     if(exec)adjustTalentLoyalty(exec,10,`第${g.turn}季：奉诏办赈${poorProvince.name}获信任 (+10)`);
     if(frontGuardGeneral)adjustTalentLoyalty(frontGuardGeneral,-8,`第${g.turn}季：${frontierGuard.name}争粮未获优先 (-8)`);
     (g.mandates??=[]).push({
      id:`relief-${poorProvince.id}-${g.turn}`,kind:'relief_commission',title:`${poorProvince.name}奉诏赈济`,
      sponsorTalentId:sponsor?.id,executorTalentId:exec?.id,regionId:poorProvince.id,altRegionId:frontierGuard.id,
      quota:24,delivered:0,reservedGrain:24,startTurn:g.turn,expiresTurn:g.turn+3,status:'active',
      summary:`已拨 24 粮，由${exec?.name??'地方官'}赴${poorProvince.name}办理`
     });
     addChronicle(g,'mandate',`${poorProvince.name}赈务`,
      `${sponsor?.name??'朝廷'}主议，委${exec?.name??'守令'}拨 24 粮赈${poorProvince.name}，${frontierGuard.name}暂留旧防。`,[poorProvince.id,frontierGuard.id]);
    }),
    choice('army',`先保边军（${frontierGuard.name}）`,`${frontRouteOpen?'拨 24 粮充实'+frontierGuard.name+'军储（+20粮，余4留府）':'留足中央军储并稳固'+frontierGuard.name+'守备'}；${poorProvince.name}仍有缺粮风险。`,{grain:frontRouteOpen?20:0},()=>{
     if(frontRouteOpen)pFront.food+=20;
     else n.grain+=6;
     morale(pFront,3);
     if(frontGuardGeneral)adjustTalentLoyalty(frontGuardGeneral,10,`第${g.turn}季：朝廷优先保${frontierGuard.name}军储 (+10)`);
     if(exec)adjustTalentLoyalty(exec,-8,`第${g.turn}季：${poorProvince.name}请赈未获足额 (-8)`);
     g.pendingGrievances=(g.pendingGrievances??[]).filter(gr=>!(gr.kind==='slighted_relief'&&gr.regionId===poorProvince.id));
     g.pendingGrievances.push({
      id:`rel-${poorProvince.id}-${g.turn}`,kind:'slighted_relief',regionId:poorProvince.id,
      ...(exec?{talentId:exec.id}:{}),turn:g.turn,
      note:`第${g.turn}季先保边军而未足赈${poorProvince.name}`,
     });
     addChronicle(g,'mandate',`先保${frontierGuard.name}边军`,
      `御批先保${frontierGuard.name}军需，${poorProvince.name}未获足额赈济。`,[frontierGuard.id,poorProvince.id]);
    })
   ];
   if(allyDepot){
    opts.push(choice('dual',`两仓共济（京仓12+${allyDepot.name}12）`,`京仓出 12 粮并由${allyDepot.name}协出 12 粮共充 24 赈额，同时留足边军口粮与省仓周转。`,{grain:12},()=>{
     g.provinces[allyDepot.id].food-=12;
     if(exec&&exec.role==='idle'){exec.role='governor';exec.target=poorProvince.id;}
     if(exec)adjustTalentLoyalty(exec,5,`第${g.turn}季：两仓共济办赈${poorProvince.name} (+5)`);
     if(frontGuardGeneral)adjustTalentLoyalty(frontGuardGeneral,5,`第${g.turn}季：两仓共济兼顾${frontierGuard.name}边防 (+5)`);
     (g.mandates??=[]).push({
      id:`relief-${poorProvince.id}-${g.turn}`,kind:'relief_commission',title:`${poorProvince.name}两仓合赈`,
      sponsorTalentId:sponsor?.id,executorTalentId:exec?.id,regionId:poorProvince.id,altRegionId:allyDepot.id,
      quota:24,delivered:0,reservedGrain:24,startTurn:g.turn,expiresTurn:g.turn+3,status:'active',
      summary:`京仓与${allyDepot.name}共出 24 粮，由${exec?.name??'地方官'}办赈`
     });
     addChronicle(g,'mandate',`${poorProvince.name}两仓合赈`,
      `京仓与${allyDepot.name}各调 12 粮协同赈济${poorProvince.name}，边防亦不失备。`,[poorProvince.id,allyDepot.id]);
    }));
   }
   return {
    id:'dilemma-'+year,
    title:`御前奏折 · ${poorProvince.name}与${frontierGuard.name}争粮`,
    text:`${poorProvince.name}县令与${frontierGuard.name}守将都在等这批 24 粮，入冬前国仓只能先保一处${allyDepot?`；${allyDepot.name}仓实可助两仓共济`:''}。`,
    detail:detailText,
    options:opts
   };
  }else{
   // Blocked road or empty granary -> never show an impossible "deliver 24 grain" button!
   const neighbor=own.find(r=>r.id!==poorProvince.id&&r.neighbors.includes(poorProvince.id)&&openEdge(g,r.id,poorProvince.id)&&g.provinces[r.id].food>=32);
   return {
    id:'dilemma-'+year,
    title:`御前奏折 · ${poorProvince.name}河桥已断`,
    text:`${poorProvince.name}告急，但${!routeOpen?'国都至当地粮道受阻':'国仓余粮不足'}，无法从京仓直接拨送 24 粮。`,
    detail:detailText,
    options:[
     choice('remit',`缓征${poorProvince.name}四季`,`免收${poorProvince.name}四季度赋税，期满自动恢复原税例（预计留存本地口粮与民心）。`,{},()=>{
      order(g,{type:'taxRemission',region:poorProvince.id,seasons:4},g.player);
      morale(pPoor,4);
     }),
     neighbor
      ? choice('neighbor_relief',`委托邻县${neighbor.name}协赈`,`从${neighbor.name}现仓就近调拨 16 粮至${poorProvince.name}（实到 16，解燃眉之急）。`,{},()=>{
         const amt=Math.min(16,Math.max(0,g.provinces[neighbor.id].food-15));
         g.provinces[neighbor.id].food-=amt;pPoor.food+=amt;
         addChronicle(g,'mandate',`${neighbor.name}协赈${poorProvince.name}`,`河桥阻断，就近从${neighbor.name}协拨 ${amt} 粮至${poorProvince.name}。`,[neighbor.id,poorProvince.id]);
        })
      : choice('hold_front',`保${frontierGuard.name}固守待晴`,`暂保${frontierGuard.name}防务（民心 +3），待${poorProvince.name}通路恢复再议。`,{},()=>{
         morale(pFront,3);
         addChronicle(g,'mandate',`${poorProvince.name}路阻待晴`,`粮道未通，暂固${frontierGuard.name}边防。`,[frontierGuard.id,poorProvince.id]);
        })
    ]
   };
  }
 }
 const disgruntled=n.talents.find(t=>talentLoyalty(t)<45);
 if(year>=5&&disgruntled&&ready('remonstrance',10)){
  const prevNote=disgruntled.ledger?.slice(-1)[0]??'往年朝议未遂所请';
  return {
   id:'remonstrance-'+year,
   title:`直谏 · ${disgruntled.name}陈旧事请命`,
   text:`${disgruntled.name}（忠心 ${talentLoyalty(disgruntled)}）追述「${prevNote}」，恳请朝廷体恤下情以安僚属之心。`,
   options:[
    choice('appease','补拨安抚旧臣','支 25 金示信抚慰，'+disgruntled.name+'忠心 +20（若任地方则民心 +4）。',{gold:25},()=>{
     adjustTalentLoyalty(disgruntled,20,`第${g.turn}季：直谏获朝廷补拨安抚 (+20)`);
     if(disgruntled.role==='governor'&&g.provinces[disgruntled.target])morale(g.provinces[disgruntled.target],4);
     addChronicle(g,'mandate',`抚慰${disgruntled.name}`,`朝廷纳${disgruntled.name}直谏并赐抚慰，君臣芥蒂冰释。`,disgruntled.role==='governor'?[disgruntled.target]:[]);
    }),
    choice('reassign','申明中枢法度','不耗国库、研策 +6，但'+disgruntled.name+'忠心 -8。',{},()=>{
     n.research+=6;
     adjustTalentLoyalty(disgruntled,-8,`第${g.turn}季：直谏未纳、仍申法度 (-8)`);
    })
   ]
  };
 }
 const grievance=(g.pendingGrievances??[]).find(gr=>g.turn>=gr.turn+1&&g.world.regions[gr.regionId]?.owner===g.player);
 if(grievance&&ready('grievance',2)){
  const grR=g.world.regions[grievance.regionId],grP=g.provinces[grR.id];
  const grTalent=grievance.talentId!==undefined?n.talents.find(t=>t.id===grievance.talentId):undefined;
  const clearGrievance=()=>{g.pendingGrievances=(g.pendingGrievances??[]).filter(x=>x.id!==grievance.id);};
  if(grievance.kind==='slighted_relief'){
   return {
    id:'grievance-'+year,
    title:`请命 · ${grR.name}守令追诉旧赈`,
    text:`${grTalent?.name??grR.name+'守令'}重申「${grievance.note}」，${grR.name}父老望朝廷体恤赋役或补拨赈粮。`,
    options:[
     choice('remit',`缓征${grR.name}四季`,'免收当地四季赋税（民心 +5），安抚守令忠心 +12。',{},()=>{
      clearGrievance();
      order(g,{type:'taxRemission',region:grR.id,seasons:4},g.player);
      morale(grP,5);
      if(grTalent)adjustTalentLoyalty(grTalent,12,`第${g.turn}季：缓征${grR.name}解旧怨 (+12)`);
      addChronicle(g,'mandate',`${grR.name}追赈缓征`,`追补去年赈缺，准${grR.name}缓征四季以安地方。`,[grR.id]);
     }),
     choice('grant_grain',`补拨 16 粮济${grR.name}`,'从国仓补发 16 粮入当地，民心 +6、守令忠心 +15。',{grain:16},()=>{
      clearGrievance();
      grP.food+=16;morale(grP,6);
      if(grTalent)adjustTalentLoyalty(grTalent,15,`第${g.turn}季：朝廷补拨${grR.name} 16 粮 (+15)`);
      addChronicle(g,'mandate',`${grR.name}补拨赈粮`,`从国仓补发 16 粮兑付前诺，君臣复和。`,[grR.id]);
     }),
     choice('dismiss','申饬驳回','坚申中枢调度为先：若该臣在任则乞休退居，忠心 -12。',{},()=>{
      clearGrievance();
      morale(grP,-4);
      if(grTalent){
       adjustTalentLoyalty(grTalent,-12,`第${g.turn}季：追诉遭驳斥并乞休退任 (-12)`);
       if(grTalent.role!=='idle'){grTalent.role='idle';grTalent.target=-1;}
      }
      addChronicle(g,'mandate',`${grR.name}请赈被驳`,`朝廷驳回${grR.name}追诉，守臣解印求去。`,[grR.id]);
     })
    ]
   };
  }
  return {
   id:'grievance-'+year,
   title:`边议 · ${grR.name}边将抵触收税`,
   text:`${grTalent?.name??grR.name+'守边僚属'}申诉「${grievance.note}」，前线军需吃紧，请朝廷赐抚或另行调任。`,
   options:[
    choice('appease_gold','赐 25 金抚慰边将','支 25 金犒赏军吏，忠心 +18，当地民心 +5。',{gold:25},()=>{
     clearGrievance();morale(grP,5);
     if(grTalent)adjustTalentLoyalty(grTalent,18,`第${g.turn}季：赐金安抚边防抵触 (+18)`);
     addChronicle(g,'frontier',`抚慰${grR.name}边将`,`赐 25 金平息${grR.name}收回留税后军怨。`,[grR.id]);
    }),
    choice('supply_front','补拨 20 军粮稳防','拨国仓 20 粮直入边城，忠心 +12、民心 +3。',{grain:20},()=>{
     clearGrievance();grP.food+=20;morale(grP,3);
     if(grTalent)adjustTalentLoyalty(grTalent,12,`第${g.turn}季：补拨 20 军粮平抑收税怨言 (+12)`);
     addChronicle(g,'frontier',`补粮稳${grR.name}边防`,`补拨 20 粮安顿${grR.name}守军。`,[grR.id]);
    }),
    choice('rotate_officer','支 10 金易将调岗','给 10 金安顿差费，将怨臣调回待任以消隐患。',{gold:10},()=>{
     clearGrievance();
     if(grTalent){
      adjustTalentLoyalty(grTalent,-5,`第${g.turn}季：因抵触留税政策被调回待任 (-5)`);
      grTalent.role='idle';grTalent.target=-1;
     }
     addChronicle(g,'frontier',`${grR.name}易将调防`,`调回抵触收税的边防主官，另候朝命。`,[grR.id]);
    })
   ]
  };
 }
 const lost=g.lostProvince;
 if(lost&&g.turn-lost.turn<=2&&g.world.regions[lost.region]?.owner!==g.player&&ready('loss',6)){
  const lostR=g.world.regions[lost.region],foeName=g.world.countries[lost.enemy]?.name??'敌军';
  const nearOwn=own.find(r=>lostR.neighbors.includes(r.id))??own[0];
  if(nearOwn)return card('loss-'+year,'失地 · '+lostR.name+'陷落急报',foeName+'攻占'+lostR.name+'，边郡震动。朝中献出反击与固守两策。',
   choice('counter','重赏募兵反击','耗40金25物资，于'+nearOwn.name+'整编60人备战、民心+6，颁「枕戈待旦」4季（战力+8%、募兵省15%）。',{gold:40,goods:25},()=>{
    const p=g.provinces[nearOwn.id];morale(p,6);
    const a=n.armies.find(x=>x.region===nearOwn.id&&x.target===null);
    if(a)a.troops+=60;else n.armies.push({id:n.nextArmy++,region:nearOwn.id,troops:60,target:null,defending:true});
    addEdict(n,{id:'edict-loss',label:'枕戈待旦（反攻国诏）',remaining:4,combatPct:0.08,recruitDiscountPct:0.15});
   }),
   choice('hold','筑关固守内线','耗40物资于'+nearOwn.name+'筑1级关城、本季免税安民（民心+10），全国4季守御战力+6%。',{goods:40},()=>{
    const p=g.provinces[nearOwn.id];p.buildings.fort=Math.min(3,(p.buildings.fort??0)+1);p.seasonalExemption={turn:g.turn,owner:g.player};morale(p,10);
    addEdict(n,{id:'edict-loss',label:'坚壁清野（固守国诏）',remaining:4,combatPct:0.06,harvestPct:-0.05});
   }));
 }
 const floodWarn=g.forecast.find(f=>f.kind==='洪水'&&g.world.regions[f.region].owner===g.player);
 if(floodWarn&&ready('flood',6)){
  const r=g.world.regions[floodWarn.region],p=g.provinces[r.id];
  return card('flood-'+year,'河工 · '+r.name+'水患预警','气象官报称'+r.name+'将逢洪水，工部与地方各自请示应对。',
   choice('dyke','急调物资抢筑堤防','耗30物资直接修筑1级堤防（受限3级），民心+5，全境4季农产+6%。',{goods:30},()=>{p.buildings.levee=Math.min(3,p.buildings.levee+1);morale(p,5);addEdict(n,{id:'edict-flood',label:'兴修河防',remaining:4,harvestPct:0.06});}),
   choice('evac','高地避险保民蓄粮','拨25金安置低洼民户，本省增粮28、增口40、民心+3。',{gold:25},()=>{p.food+=28;p.population+=40;morale(p,3);}));
 }
 const drought=own.find(r=>g.provinces[r.id].disaster?.kind==='旱灾');
 if(drought&&ready('drought',6)){
  const p=g.provinces[drought.id];
  return card('drought-'+year,'旱情 · '+drought.name+'减产告急','旱魃肆虐，地方奏请减税免役或跨区调粮接济。',
   choice('remit','免税安民休养','本季该省免征（民心+10），颁4季「轻徭救旱」（人口成长+0.4%/季、税率-10%）。',{},()=>{p.seasonalExemption={turn:g.turn,owner:g.player};morale(p,10);addEdict(n,{id:'edict-drought',label:'轻徭救旱',remaining:4,popGrowthPct:0.004,taxPct:-0.1});}),
   choice('cart','官府调运救荒','耗25金25物资自邻近集散转运40粮至当地、民心+4。',{gold:25,goods:25},()=>{p.food+=40;morale(p,4);}));
 }
 const frontier=own.find(r=>r.neighbors.some(v=>atWar(g,g.player,g.world.regions[v].owner))&&(g.provinces[r.id].buildings.fort??0)<3);
 if(frontier&&ready('frontier',6)){
  const fp=g.provinces[frontier.id];
  return card('frontier-'+year,'边警 · '+frontier.name+'前线吃紧','敌军逼近边地，前线将领与守吏请示增兵或修筑关城。',
   choice('fortify','拨料筑关固守','耗35物资在'+frontier.name+'增筑1级关城、民心+6，全境4季战力+6%。',{goods:35},()=>{fp.buildings.fort=Math.min(3,(fp.buildings.fort??0)+1);morale(fp,6);addEdict(n,{id:'edict-frontier',label:'筑城备边',remaining:4,combatPct:0.06});}),
   choice('levy','重赏募兵驰援','拨45金于当地募壮丁55人入伍（抽丁25人口、不耗物资）。',{gold:45},()=>{const a=n.armies.find(x=>x.region===frontier.id)||n.armies[0];if(a)a.troops+=55;else n.armies.push({id:n.nextArmy++,region:frontier.id,troops:55,target:null,defending:true});fp.population=Math.max(200,fp.population-25);}));
 }
 if(year!==3&&year%2!==0)return null;
 const retentionTarget=year>=6?own.find(r=>!g.provinces[r.id].retainedTax&&r.neighbors.some(v=>g.world.regions[v].owner!==g.player)&&n.armies.some(a=>a.region===r.id&&a.troops>0)):undefined;
 if(retentionTarget&&ready('retention',12)){
  return {
   id:'retention-'+year,
   title:`边政 · ${retentionTarget.name}边臣请留税`,
   text:`${retentionTarget.name}守臣奏请截留本地半数赋税自养守军，以省转运之劳；此举仅限留税与本地粮补，中央仍保有驻军调遣权。`,
   detail:`准留后${retentionTarget.name}上缴国库减半，每季自补守备粮并稳固民心；亦可随时在政务中收回。`,
   options:[
    choice('grant',`准${retentionTarget.name}留半税养军`,'国库从当地减半收税，守备较易续守，随时可收回。',{},()=>{
     order(g,{type:'frontierRetention',region:retentionTarget.id,grant:true},g.player);
    }),
    choice('central','维持中央全额统筹','保留全额税入中央调度，边防军需仍由朝廷调拨。',{},()=>{})
   ]
  };
 }
 if((g.wars??[]).some(w=>w.a===g.player||w.b===g.player)&&n.goods>=50&&ready('warlog',6)){
  return card('warlog-'+year,'军需 · 兵甲整备','战事方殷，兵部议请动用库存物资精造军械或折变充饷。',
   choice('arm','精造军械充实主力','耗50物资，主力军团增补50名精兵、研究+8，全军4季战力+8%。',{goods:50},()=>{const a=n.armies.slice().sort((x,y)=>y.troops-x.troops)[0];if(a)a.troops+=50;n.research+=8;addEdict(n,{id:'edict-warlog',label:'精造锐器',remaining:4,combatPct:0.08});}),
   choice('sell','军械折价变现','耗40物资换取85金充作军饷，4季税入+10%。',{goods:40},()=>{n.gold+=85;addEdict(n,{id:'edict-warlog',label:'商筹军饷',remaining:4,taxPct:0.1});}));
 }
 if(n.goods>=Math.max(120,own.length*20)&&ready('surplus',9)){
  const target=own.find(r=>(g.provinces[r.id].buildings.post??0)<3)??own[0];
  return card('surplus-'+year,'工部 · 库藏充盈建置','官库物资充沛，工部建言沿驿路兴建驿站或外销生财。',
   choice('post','兴建驿站通漕','耗70物资于'+target.name+'增筑1级驿站，并获30金商税、当地民心+5。',{goods:70},()=>{const p=g.provinces[target.id];p.buildings.post=Math.min(3,(p.buildings.post??0)+1);n.gold+=30;morale(p,5);}),
   choice('export','整批平价出清','耗80物资换取140金入国库。',{goods:80},()=>{n.gold+=140;}));
 }
 const ally=g.treaties.find(t=>t.kind==='alliance'&&(t.a===g.player||t.b===g.player));
 if(ally&&ready('alliance',9)){
  const aid=ally.a===g.player?ally.b:ally.a,aname=g.world.countries[aid].name;
  return card('alliance-'+year,'盟约 · '+aname+'遣使会商','盟国使者来议边备与互市细则。',
   choice('aid','赠物固盟','赠35物资予'+aname+'，双方关系+12、本国信誉+5。',{goods:35},()=>{g.nations[aid].goods+=35;relations(12,aid);n.reputation=Math.min(100,reputation(n)+5);}),
   choice('pact','互核商册','研究+10、国库得45金，颁4季「盟市互通」（税入+8%）。',{},()=>{n.research+=10;n.gold+=45;addEdict(n,{id:'edict-ally',label:'盟市互通',remaining:4,taxPct:0.08});}));
 }
 if(n.shortage===0&&ready('harvestboom',12)){
  return card('harvestboom-'+year,'丰年 · 天下岁熟请定策','各地仓廪充实、风调雨顺，户曹请旨决定将丰年红利留于民间或折银充实国库。',
   choice('tax_cut','减赋藏富于民','颁4季「轻徭休养」：人口成长+0.8%/季、全境民心+3/季、税入暂降15%。',{},()=>{
    addEdict(n,{id:'edict-boom',label:'轻徭休养（丰年国诏）',remaining:4,popGrowthPct:0.008,moraleDelta:3,taxPct:-0.15});
    addChronicle(g,'policy','丰年减赋休养','颁「轻徭休养」国诏四季，藏富于民、滋养丁口。',[]);
   }),
   choice('surtax','加征折银充库','立征110金、45粮充实国库，并颁4季「加派充饷」（税入+20%、民心-2/季）。',{},()=>{
    n.gold+=110;n.grain+=45;
    addEdict(n,{id:'edict-boom',label:'加派充饷（丰年加征）',remaining:4,taxPct:0.20,moraleDelta:-2});
    addChronicle(g,'policy','丰年加派充饷','趁岁熟折征 110 金、45 粮充实中枢。',[]);
   }));
 }
 if(year>=6&&ready('reform',14)){
  return card('reform-'+year,'大议 · 变法图强或循旧安民','朝堂之上革新派力陈旧制税薄兵弱，守旧派则虑急法伤民；此决将影响此后六季国运。',
   choice('enact','推行变法新政','耗50金，全境现时民心-6；颁6季「变法图强」：税入+18%、全军战力+10%、研究+3/季。',{gold:50},()=>{
    for(const r of own)morale(g.provinces[r.id],-6);
    addEdict(n,{id:'edict-reform',label:'变法图强（六季新政）',remaining:6,taxPct:0.18,combatPct:0.10,researchBonus:3});
    addChronicle(g,'policy','诏行变法新政','不顾浮议推行新法六季，增税强军励学。',[]);
   }),
   choice('conserve','循旧礼制安民','免耗国帑，全境即刻民心+6、各省增口+35、本国信誉+5。',{},()=>{
    for(const r of own){morale(g.provinces[r.id],6);g.provinces[r.id].population=Math.min(12000,g.provinces[r.id].population+35);}
    n.reputation=Math.min(100,reputation(n)+5);
    addChronicle(g,'policy','守成安民抚众','恪守成宪宽抚郡县，四境丁口日繁。',[]);
   }));
 }
 if(((g.wars??[]).some(w=>w.a===g.player||w.b===g.player)||own.some(r=>g.provinces[r.id].morale<62))&&ready('plague',12)){
  const plagueTarget=own.slice().sort((a,b)=>g.provinces[a.id].morale-g.provinces[b.id].morale)[0];
  if(plagueTarget){
   const pr=g.provinces[plagueTarget.id];
   return card('plague-'+year,'急变 · '+plagueTarget.name+'疫疠蔓延',plagueTarget.name+'一带军民疲敝、时疫流播，有司请定重金施药或断关自保。',
    choice('relief_med','开仓施药大赈','耗60金50粮，'+plagueTarget.name+'及相邻己郡民心+8、信誉+4。',{gold:60,grain:50},()=>{
     morale(pr,8);
     for(const nb of plagueTarget.neighbors)if(g.world.regions[nb].owner===g.player)morale(g.provinces[nb],8);
     n.reputation=Math.min(100,reputation(n)+4);
     addChronicle(g,'mandate',plagueTarget.name+'施药赈疫','拨重帑粮药平息'+plagueTarget.name+'疫疠。',[plagueTarget.id]);
    }),
    choice('lockdown','封城隔绝自保','不耗财粮，'+plagueTarget.name+'人口损120、民心骤降14，勉强阻断外传。',{},()=>{
     pr.population=Math.max(80,pr.population-120);morale(pr,-14);
     addChronicle(g,'mandate',plagueTarget.name+'封城绝疫','严封'+plagueTarget.name+'城关，丁口折损而保余郡。',[plagueTarget.id]);
    }));
  }
 }
 const hegemonList=coalitionTargets(g,g.player);
 if(hegemonList.length&&ready('hegemoncoalition',12)){
  const topHegemon=hegemonList[0];
  return card('hegemoncoalition-'+year,'合纵 · '+topHegemon.name+'坐大之议',`${topHegemon.name}近来实控 ${topHegemon.land} 省且频频拓土，四邻侧目，群臣请定合纵拒强或固守自强之策。`,
   choice('envoy_league','遣使修睦列邦','耗30金，与非强国邻邦关系 +12、本国信誉 +5（利后续结盟合纵）。',{gold:30},()=>{
    for(const ct of g.world.countries){
     if(ct.id===g.player||ct.id===topHegemon.nation||seat(g,ct.id)<0)continue;
     relations(12,ct.id);
    }
    n.reputation=Math.min(100,reputation(n)+5);
    addChronicle(g,'diplomacy',`议组防${topHegemon.name}合纵`,'拨资修好周边列国，筹谋合纵均势。',[]);
   }),
   choice('self_arm','内修军备以待','耗25物资，研究 +10，颁 4 季「枕戈待变」（全军战力 +8%）。',{goods:25},()=>{
    n.research+=10;
    addEdict(n,{id:'edict-hegemon',label:'枕戈待变',remaining:4,combatPct:0.08});
   }));
 }
 if((g.wars??[]).some(w=>w.a===g.player||w.b===g.player)&&n.grain<own.length*26&&ready('grainwar',10)){
  return card('grainwar-'+year,'军需 · 军粮之争','战端既开而国仓粮储偏紧，户兵二曹对拨款采买抑或节流整军相持不下。',
   choice('procure','拨帑重金籴粮','耗40金折买军粮 70 石，并颁 4 季「转漕不绝」（全军战力 +5%）。',{gold:40},()=>{
    n.grain+=70;
    addEdict(n,{id:'edict-grainwar',label:'转漕不绝',remaining:4,combatPct:0.05});
   }),
   choice('trim','清查冒领节流','国库省金得回 25 粮、整肃冗耗，4 季税入略减 5% 以休养。',{},()=>{
    n.grain+=25;
    addEdict(n,{id:'edict-grainwar',label:'裁冗节用',remaining:4,taxPct:-0.05});
   }));
 }
 const weakBorder=own.find(r=>(g.provinces[r.id].buildings.fort??0)<2&&r.neighbors.some(v=>{const o=g.world.regions[v].owner;return o!==g.player&&n.relations[o]<48;}));
 if(weakBorder&&ready('rampart',11)){
  const wp=g.provinces[weakBorder.id];
  return card('rampart-'+year,'边防 · 边关筑垒议',`${weakBorder.name}接壤强邻而关城单薄，将作监呈上抢筑城垣与募立弩营两案。`,
   choice('fort','征发物资修垒','耗35物资在'+weakBorder.name+'增建 1 级关城（上限 3 级）、本地民心 +6。',{goods:35},()=>{
    wp.buildings.fort=Math.min(3,(wp.buildings.fort??0)+1);
    morale(wp,6);
    addChronicle(g,'building',`${weakBorder.name}边关筑垒`,'依边防奏议增筑关城一道。',[weakBorder.id]);
   }),
   choice('archers','募立弓弩戍营','耗30金于'+weakBorder.name+'增设弓弩守备 35 人，民心 +4。',{gold:30},()=>{
    const ex=n.armies.find(a=>a.region===weakBorder.id&&a.target===null&&(!a.kind||a.kind==='archer'));
    if(ex){ex.troops+=35;ex.kind='archer';}
    else n.armies.push({id:n.nextArmy++,region:weakBorder.id,troops:35,target:null,defending:true,kind:'archer'});
    morale(wp,4);
   }));
 }
 const activeTrade=g.trades.find(t=>t.buyer===g.player||t.seller===g.player);
 if(activeTrade&&ready('convoy',10)){
  const tPartner=activeTrade.buyer===g.player?activeTrade.seller:activeTrade.buyer;
  return card('convoy-'+year,'通商 · 商路护航议','往来商队反映沿途关津盘查繁苛，有司建言设官护航或趁市加征。',
   choice('escort','置官巡护商旅','耗25金整顿关驿护航，研究 +10、信誉 +5、4 季税入 +6%。',{gold:25},()=>{
    n.research+=10;n.reputation=Math.min(100,reputation(n)+5);
    addEdict(n,{id:'edict-convoy',label:'关津通畅',remaining:4,taxPct:0.06});
   }),
   choice('toll','整核商税充库','征收 55 物资充作国储，惟与通商伙伴关系 −3。',{},()=>{
    n.goods+=55;relations(-3,tPartner);
   }));
 }
 if(n.talents.length<7&&n.gold>=35&&ready('talentrecommend',12)){
  return card('talentrecommend-'+year,'举才 · 良才举荐','四方贤士闻风来投，礼曹请旨赐帛延揽或勉励在职群吏。',
   choice('invite','赐帛延揽贤士','耗35金礼聘，育才学席 +6（无学席则直获研究 +16）。',{gold:35},()=>{
    if(n.schooling)n.schooling.progress+=6;else n.research+=16;
    n.reputation=Math.min(100,reputation(n)+2);
   }),
   choice('commend','宣诏勉励群臣','免耗国币，在任群臣忠心 +5、研究 +8。',{},()=>{
    for(const t of n.talents)adjustTalentLoyalty(t,5,`第${g.turn}季：朝廷明诏勉励 (+5)`);
    n.research+=8;
   }));
 }
 const uneasyProv=own.find(r=>g.provinces[r.id].morale<56);
 if(uneasyProv&&ready('stabilize',10)){
  const up=g.provinces[uneasyProv.id];
  return card('stabilize-'+year,'安民 · '+uneasyProv.name+'平粜安民',`${uneasyProv.name}物价浮动、民心偏低（${up.morale}），有司请旨平粜或减免当季赋税。`,
   choice('sell_cheap','国仓平粜稳价','拨25粮平粜救市，'+uneasyProv.name+'存粮 +25、民心 +10。',{grain:25},()=>{
    up.food+=25;morale(up,10);
   }),
   choice('remit_season','免征当季赋役',uneasyProv.name+'本季免税、民心 +7、新增民户 40 人。',{},()=>{
    up.seasonalExemption={turn:g.turn,owner:g.player};morale(up,7);up.population=Math.min(12000,up.population+40);
   }));
 }
 const port=own.find(r=>r.port);
 if(port&&ready('port',9)){
  return card('port-'+year,'海埠 · '+port.name+'市舶章程','海港商船日增，市舶司请定税则与护航章程。',
   choice('low','薄税招徕商舶','免收额外税，获研究+10及32物资，当地民心+6。',{},()=>{n.research+=10;n.goods+=32;morale(g.provinces[port.id],6);}),
   choice('tax','征关充实盐铁','征得85金与25粮，当地民心−4。',{},()=>{n.gold+=85;n.grain+=25;morale(g.provinces[port.id],-4);}));
 }
 const local=n.talents.find(t=>t.role==='idle'&&t.skill<5);
 if(local&&ready('academy',9))return card('academy-'+year,'学府 · 新编乡牒',local.name+'整理出一册地方舆图，学官希望派其出访采风。',
  choice('study','资助访学','拨20金，'+local.name+'才干+1并录履历。',{gold:20},()=>{local.skill++;(local.deeds??=[]).push(`第${g.turn}季：奉诏访学进才`);}),
  choice('archive','收入官藏','研究+12，保留差旅费。',{},()=>{n.research+=12;}));
 const phase=Math.floor(year/2)%6;
 if(phase===1&&foreign&&ready('embassy',6))return card('embassy-'+year,'外交 · 邻国的修聘',name+'遣使请求互通边情。',
  choice('host','以礼接使','支付15金，双方关系+12。',{gold:15},()=>{foreign.gold+=15;relations(12);}),
  choice('delay','暂缓修聘','挡回使团，关系−3，研究+5。',{},()=>{relations(-3);n.research+=5;}));
 if(phase===2&&ready('granary',9))return card('granary-'+year,'仓政 · 常平籴粜','户曹呈上都城粮仓修缮与保甲清查两份议案。',
  choice('expand','修缮首府仓廪','耗30金20物资，首府粮仓升1级（上限3）并增30粮。',{gold:30,goods:20},()=>{cityP.buildings.warehouse=Math.min(3,cityP.buildings.warehouse+1);cityP.food+=30;}),
  choice('census','清查户籍增丁','耗20粮犒吏，首府人口+110、研究+6。',{grain:20},()=>{cityP.population=Math.min(12000,cityP.population+110);n.research+=6;}));
 if(phase===3&&own.some(r=>r.river)&&ready('river',9)){
  const rv=own.find(r=>r.river)!;
  return card('river-'+year,'水利 · '+rv.name+'清淤疏浚','沿岸河道泥沙淤积，水官建议趁水落清淤或改兴陆驿。',
   choice('dredge','征料疏浚河道','耗30物资，'+rv.name+'存粮+40、民心+6。',{goods:30},()=>{g.provinces[rv.id].food+=40;morale(g.provinces[rv.id],6);}),
   choice('road','改整陆路商途','耗20金，研究+10、国仓物资+30。',{gold:20},()=>{n.research+=10;n.goods+=30;}));
 }
 if(phase===4&&n.armies.length&&ready('veteran',9))return card('veteran-'+year,'军制 · 屯田还是扩营','兵部呈报老卒安置与前线补员两案。',
  choice('tuntian','拨田军屯','耗25物资，全国增粮60、4季驻粮受「军屯休养」庇护、民心+5。',{goods:25},()=>{n.grain+=60;morale(cityP,5);addEdict(n,{id:'edict-tuntian-ev',label:'兵农兼济',remaining:4,harvestPct:0.08});}),
  choice('drill','合营操练','耗30金，主力军团增补45人、研究+6、4季战力+5%。',{gold:30},()=>{const a=n.armies[0];if(a)a.troops+=45;n.research+=6;addEdict(n,{id:'edict-drill-ev',label:'大阅演武',remaining:4,combatPct:0.05});}));
 if(phase===5&&n.talents.length<8&&ready('recommend',12))return card('recommend-'+year,'举贤 · 乡举里选','郡县保举贤能，或留财赏赐在职有功之臣。',
  choice('hire','礼聘贤能','耗40金，育才学席进度直接+6（若无学席则研究+18）。',{gold:40},()=>{if(n.schooling)n.schooling.progress+=6;else n.research+=18;}),
  choice('reward','赏励现职群吏','耗20物资，全境民心+5、信誉+4。',{goods:20},()=>{for(const r of own)morale(g.provinces[r.id],5);n.reputation=Math.min(100,reputation(n)+4);}));
 return card('market-'+year,'市署 · 粮商议价',n.shortage?'地方口粮告罄，仓吏请求赈给。':'粮商在都城呈递账目，建议趁本季备荒。',
  choice('release','拨粮平粜','国库拨35粮至首府，当地存粮+35、民心+8。',{grain:35},()=>{g.provinces[capital].food+=35;morale(g.provinces[capital],8);}),
  choice('survey','命市吏核价','研究+8，国库增收30金。',{},()=>{n.research+=8;n.gold+=30;}));
}
export function currentDecision(g:Game){
 const card=audience(g);if(!card)return null;
 const focusRole:'civil'|'military'|'science'=
  card.id.startsWith('command')||card.id.startsWith('loss')||card.id.startsWith('frontier')||card.id.startsWith('warlog')||card.id.startsWith('veteran')||card.id.startsWith('qishan')||card.id.startsWith('grainwar')||card.id.startsWith('rampart')||card.id.startsWith('hegemoncoalition')
   ?'military'
   :card.id.startsWith('academy')||card.id.startsWith('reform')||card.id.startsWith('recommend')||card.id.startsWith('talentrecommend')
    ?'science'
    :'civil';
 const options=card.options.map(({id,label,effect,cost,ruleOrder})=>{
  const preview=ruleOrder?previewOrder(g,ruleOrder):undefined;
  return {id,label,effect,cost,blockedReason:preview&&!preview.ok?preview.message:undefined};
 });
 return {id:card.id,title:card.title,text:card.text,detail:card.detail,focusRole,options};
}
export function resolveDecision(g:Game,event:string,id:string,apply:boolean):Result{
 const card=audience(g),selected=card?.options.find(o=>o.id===id);
 if(!card||card.id!==event||!selected)return {ok:false,message:'这份奏折已经结案或选项不存在。'};
 if(selected.ruleOrder){
  // The underlying order validates current supply and pays its own cost.
  const result=apply?order(g,selected.ruleOrder):previewOrder(g,selected.ruleOrder);
  if(!result.ok)return result;
 }else{
  const entries=Object.entries(selected.cost) as [keyof Cost,number][];
  if(entries.some(([resource,cost])=>g.nations[g.player][resource]<cost))return {ok:false,message:'国库不足以执行这项批复。'};
  if(apply)for(const [resource,cost] of entries)g.nations[g.player][resource]-=cost;
 }
 if(apply){
  selected.apply();
  if(g.story&&!g.story.ended)chronicle(g.story,g.turn).choices[event]=id;
  else{
   g.councilTurn=g.turn;
   const base=event.split('-')[0];
   (g.councilHistory??={})[base]=g.turn;
  }
  g.report.push(card.title+'：'+selected.label+'。'+selected.effect);
 }
 return {ok:true,message:selected.effect};
}
