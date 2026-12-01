import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld } from '../dist/world.js';
import { createGame, endTurn, order } from '../dist/rules.js';
import { exportSaveJson, importSaveJson } from '../dist/save.js';
import { inheritTutorialComparison, tutorialDebrief } from '../dist/stories.js';

const game=(seed=8,difficulty='normal')=>createGame(generateWorld({scenario:'tutorial',seed}),{
 player:0,story:'tutorial',disaster:0,aiDifficulty:difficulty,
});
function issue(g,action){
 const result=order(g,action);
 assert.ok(result.ok,result.message);
}
function win(g,route){
 issue(g,route==='diplomatic'?{type:'treaty',kind:'passage',partner:1}:
  {type:'dispatch',army:0,amount:90,target:3,confirmHostile:true});
 endTurn(g);
 assert.equal(g.outcome,'victory');
 return tutorialDebrief(g);
}

test('石门复盘与实送船队、实际交锋同源，征募复员不计入战损',()=>{
 const dip=game();
 issue(dip,{type:'recruit',region:0,amount:20});
 issue(dip,{type:'demobilize',army:0,amount:30});
 const diplomacy=win(dip,'diplomatic');
 assert.equal(diplomacy.metrics.remainingTroops,80);
 assert.equal(diplomacy.metrics.battleLosses,0);
 assert.equal(diplomacy.metrics.supplyLosses,0);
 assert.equal(diplomacy.metrics.completedTurn,1);
 assert.equal(diplomacy.metrics.relation,dip.nations[0].relations[1]);
 assert.equal(diplomacy.metrics.gold,dip.nations[0].gold);
 assert.equal(diplomacy.metrics.cityFood,dip.provinces[0].food);
 const convoy=dip.seasonEvents.find(e=>e.subkind==='trade');
 assert.equal(diplomacy.metrics.deliveredGrain,convoy.amount);
 assert.deepEqual([convoy.amount,convoy.actorNation,convoy.from,convoy.region,convoy.route],[18,0,7,0,[7,3,0]]);
 const military=game();
 const result=win(military,'military');
 const battle=military.seasonEvents.find(e=>e.losses);
 assert.ok(result.metrics.battleLosses>0);
 assert.equal(result.metrics.battleLosses,battle.losses.attacker);
 assert.equal(battle.losses.defender,0,'关城无驻军时战损为零');
 const loaded=importSaveJson(exportSaveJson(military));
 endTurn(loaded);
 assert.deepEqual(tutorialDebrief(loaded),result);
});

test('石门同设置重试继承成功路线实绩，第三局仍可双向比较',()=>{
 const first=game(), d1=win(first,'diplomatic');
 const second=game();
 inheritTutorialComparison(first,second);
 const d2=win(second,'military');
 assert.equal(d2.comparisonLabel,'外交借道实绩');
 assert.deepEqual(d2.rows.map(r=>r.alt),d1.rows.map(r=>r.actual));
 const third=game();
 inheritTutorialComparison(importSaveJson(exportSaveJson(second)),third);
 const d3=win(third,'diplomatic');
 assert.equal(d3.comparisonLabel,'武力夺关实绩');
 assert.deepEqual(d3.rows.map(r=>r.alt),d2.rows.map(r=>r.actual));
 for(const mismatch of [game(9),game(8,'expert')]){
  inheritTutorialComparison(first,mismatch);
  assert.equal(mismatch.story.tutorialComparison,undefined);
 }
 first.modified=true;
 const clean=game();
 inheritTutorialComparison(first,clean);
 assert.equal(clean.story.tutorialComparison,undefined);
 const edited=game();
 inheritTutorialComparison(second,edited);
 issue(edited,{type:'modifier',enabled:true});
 assert.equal(win(edited,'military').comparisonLabel,'重试观察项');
});

test('超期与旧档不产生虚构路线或历史数据',()=>{
 const defeat=game();
 for(let t=0;t<8;t++)endTurn(defeat);
 const result=tutorialDebrief(defeat);
 assert.equal(result.route,'failed');
 assert.equal(result.metrics.completedTurn,8);
 assert.equal(result.metrics.deliveredGrain,0);
 const fresh=game();
 inheritTutorialComparison(defeat,fresh);
 assert.equal(fresh.story.tutorialComparison,undefined);
 const old=game();
 delete old.story.tutorialTracking;
 delete old.story.tutorialOpening;
 const ended=win(old,'diplomatic');
 assert.equal(ended.metrics.battleLosses,null);
 delete old.story.tutorialResult;
 endTurn(old);
 const legacy=tutorialDebrief(importSaveJson(exportSaveJson(old)));
 assert.equal(legacy.metrics,null);
 assert.ok(legacy.rows.every(r=>r.actual.includes('未记录')));
});
