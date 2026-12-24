import test from "node:test";
import assert from "node:assert/strict";
import { BOOST_COST, DEFENSE_DOCTRINES, DEFENSE_STAGES } from "../src/defense/content.js";
import {
  activateDefenseAbility, boostDefenseTower, buildDefenseTower, createDefenseState, drainDefenseEvents,
  focusDefenseEnemy, getDefenseHud, getDefenseTowerStats, selectDefenseNode, sellDefenseTower,
  specializeDefenseTower, startDefenseWave, stepDefense, upgradeDefenseTower
} from "../src/defense/engine.js";
import { applyDefenseProtocol, protocolOptions } from "../src/defense/operations.js";
import { sampleDefenseRoute } from "../src/defense/battlefields.js";
import { simulateDefense } from "../scripts/defense-readiness.mjs";

const tick = (state, seconds) => {
  for (let n=0;n<Math.round(seconds*60);n++) stepDefense(state);
};
const makeTower=(s,pad="node-04",type="pulseSentry")=>{
  assert.ok(selectDefenseNode(s,pad));
  assert.ok(buildDefenseTower(s,type));
  return s.towers.at(-1);
};
function castFixture(role) {
  const s=createDefenseState();
  const tower=makeTower(s,"node-01");
  tower.cooldown=90;
  s.waveIndex=5;
  startDefenseWave(s);
  const spawn=s.pendingSpawns.find(spawn=>spawn.role===role);
  s.pendingSpawns=[{...spawn,at:0,pathIndex:1,elite:true}];
  stepDefense(s);
  const enemy=s.enemies[0];
  enemy.pathProgress=.51;
  enemy.pathDistance=s.battlefield.routes[1].totalLength*.51;
  Object.assign(enemy,sampleDefenseRoute(s.battlefield.routes[1],enemy.pathDistance));
  tick(s,.1);
  assert.ok(enemy.cast);
  return {s,tower,enemy};
}
test("every announced route count, formation and bounty matches its real queue",()=>{
  for(const stage of DEFENSE_STAGES){
    for(const doctrineId of Object.keys(DEFENSE_DOCTRINES)){
      for(const [waveIndex,count] of stage.waveCounts.entries()){
        const s=createDefenseState({stageId:stage.id,doctrineId});
        s.waveIndex=waveIndex;
        s.intermission=8.37;
        const hud=getDefenseHud(s);
        const before=s.credits;
        assert.ok(startDefenseWave(s));
        assert.equal(s.credits-before,hud.earlyCallBonus);
        assert.equal(s.pendingSpawns.length,count);
        for(const [i,n] of hud.lanes.entries())assert.equal(s.pendingSpawns.filter(e=>e.pathIndex===i).length,n);
        for(const [key,n] of Object.entries(hud.currentWave))assert.equal(s.pendingSpawns.filter(e=>key==="elite"?e.elite:e.role===key).length,n);
        assert.ok(s.pendingSpawns.every((e,i)=>!i||s.pendingSpawns[i-1].at<=e.at));
        if(stage.order===3 && waveIndex===9){
          const walkers=s.pendingSpawns.filter(e=>e.role==="siegeWalker");
          assert.deepEqual(walkers.map(e=>e.pathIndex),[0,2]);
          assert.equal(walkers[0].at,walkers[1].at);
        }
      }
    }
  }
});

test("planning refunds the full investment, combat refunds 65% and boost is never resold",()=>{
  const s=createDefenseState();
  const initial=s.credits;
  makeTower(s);upgradeDefenseTower(s);
  assert.ok(sellDefenseTower(s));
  assert.equal(s.credits,initial);
  const tower=makeTower(s);
  upgradeDefenseTower(s);upgradeDefenseTower(s);
  assert.ok(specializeDefenseTower(s,"overdrive"));
  assert.equal(getDefenseTowerStats(tower).cooldown,
    getDefenseTowerStats({...tower,specialization:null}).cooldown/1.38);
  assert.equal(boostDefenseTower(s),false);
  startDefenseWave(s);stepDefense(s);
  s.credits=BOOST_COST;
  const cost=getDefenseHud(s).selectedTower.sellRefund;
  const cooldown=getDefenseTowerStats(tower).cooldown;
  assert.ok(boostDefenseTower(s));
  assert.equal(getDefenseTowerStats(tower).cooldown,cooldown/1.75);
  assert.equal(s.credits,0);
  assert.equal(getDefenseHud(s).selectedTower.sellRefund,cost);
  assert.equal(cost,Math.round(tower.invested*.65));
  s.credits=BOOST_COST;
  assert.equal(boostDefenseTower(s),false);
  assert.equal(s.credits,BOOST_COST);
  tick(s,8.1);
  assert.equal(getDefenseTowerStats(tower).cooldown,cooldown);
});

test("two completed waves open a single-use upgrade and stop the early-call clock",()=>{
  const s=createDefenseState();
  s.waveIndex=1;
  startDefenseWave(s);
  s.pendingSpawns.length=0;
  stepDefense(s);
  assert.equal(s.choices.length,3);
  const before=s.credits,bonus=getDefenseHud(s).earlyCallBonus;
  tick(s,14);
  assert.equal(s.intermission,10);
  assert.equal(getDefenseHud(s).earlyCallBonus,bonus);
  assert.equal(startDefenseWave(s),false);
  assert.equal(applyDefenseProtocol(s,"bulkhead"),false);
  assert.ok(applyDefenseProtocol(s,"supply"));
  assert.equal(s.credits,before+130);
  assert.equal(applyDefenseProtocol(s,"supply"),false);
  assert.ok(startDefenseWave(s));
  assert.equal(new Set([2,4,6,8].flatMap(i=>protocolOptions(i).map(p=>p.id))).size,12);
  assert.deepEqual(createDefenseState().protocols,[]);
});

test("manual targeting overrides normal priorities only in range and clears on death",()=>{
  const s=createDefenseState();
  const tower=makeTower(s);
  tower.cooldown=99;
  startDefenseWave(s);tick(s,2.1);
  const focus=s.enemies.at(-1);
  assert.ok(focusDefenseEnemy(s,focus.id));
  tower.cooldown=0;stepDefense(s);
  assert.notEqual(tower.targetId,focus.id);
  focus.x=tower.x;focus.y=tower.y;focus.hp=1;tower.cooldown=0;
  stepDefense(s);
  assert.equal(tower.targetId,focus.id);
  assert.equal(s.focusId,null);
  assert.equal(tower.kills,1);
});

test("sniper fire disables one installation, EMP interrupts it, rebuilding avoids stale hits",()=>{
  for(const method of ["none","emp","rebuild"]){
    const {s,tower,enemy}=castFixture("sniper");
    if(method==="emp"){
      assert.ok(activateDefenseAbility(s,"empSweep"));
      assert.equal(s.interrupts,1);
      assert.equal(enemy.cast,null);
    }else if(method==="rebuild"){
      assert.ok(sellDefenseTower(s));
      makeTower(s,tower.nodeId);
    }
    tick(s,2.5);
    assert.equal(s.towers[0].jammed>0,method==="none");
  }
});

test("walker bombardment can be stalled then broken, empty strikes never spend energy",()=>{
  const {s,enemy}=castFixture("siegeWalker");
  s.commandPoints=100;
  const before=enemy.cast.remaining;
  assert.ok(activateDefenseAbility(s,"empSweep"));
  tick(s,1);
  assert.equal(enemy.cast.remaining,before);
  for(const point of [{x:0,y:0},{x:NaN,y:260},{x:640,y:721}]){
    assert.equal(activateDefenseAbility(s,"orbitalStrike",point),false);
    assert.equal(s.commandPoints,65);
  }
  // Elite walkers can require a follow-up shot to meet the break threshold.
  enemy.cast.integrity=640;
  assert.ok(activateDefenseAbility(s,"orbitalStrike",{x:enemy.x,y:enemy.y}));
  assert.equal(s.interrupts,1);
  assert.equal(enemy.cast,null);
  tick(s,5);
  assert.equal(s.baseHp,s.maxBaseHp);
  const miss=castFixture("siegeWalker");
  tick(miss.s,4.2);
  assert.equal(miss.s.baseHp,miss.s.maxBaseHp-3);
  assert.ok(drainDefenseEvents(miss.s).some(e=>e.type==="defenseCoreHit"));
});

test("all three fronts are beatable with stock credits and legal delayed inputs",()=>{
  for(const stage of DEFENSE_STAGES){
    const result=simulateDefense(stage.id,"rapidDeployment",1);
    assert.equal(result.status,"victory",stage.id);
    assert.equal(result.waves,stage.waveCounts.length);
    assert.equal(result.protocols.length,stage.waveCounts.length/2-1);
    assert.equal(result.kills+result.leaks,stage.waveCounts.reduce((a,b)=>a+b));
    assert.ok(result.ace.damage>0);
  }
});
