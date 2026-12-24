import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState, createSwarmInput, drainSwarmEvents, stepSwarm, clearPressedInput, enterBossRoom } from '../src/swarm/engine.js';
import { beginTerminalBossPattern, stepTerminalBossPattern, terminalZoneTime } from '../src/swarm/terminalBossPatterns.js';
import { pressHelioParry, noteHelioDash, beginHelioReturn, stepHelioReturn } from '../src/swarm/helioTiming.js';
import { bossCue } from '../src/swarm/bossTiming.js';
import { terminalShapeHits } from '../src/swarm/terminalObjectives.js';
import { launchFor, steer, selectReward, newPilot } from '../scripts/balance-pilot.mjs';

const dt=1/60;
function cast(type='eclipseShelter',stage=1,previous=0) {
  const events=[], hits=[];
  const s={
    regionId:'eclipse-relay',phase:'boss',
    player:{x:720,y:540,radius:15,stunTimer:0},
    boss:{active:true,x:1380,y:540,stage,radius:stage===3?150:130,patternIndex:previous,patterns:[type],relayCharges:2},
    stats:{bossPatternsDodged:0,bossPatternsHit:0},manualAbilities:{q:{cooldown:8},e:{cooldown:.8}},
  };
  const emit=(type,data)=>events.push({type,...data});
  beginTerminalBossPattern(s,emit);
  const p=s.boss.activePattern;
  const tick=(step=dt)=>stepTerminalBossPattern(s,step,damage=>!!hits.push(damage),emit);
  const until=time=>{
    while (s.boss.activePattern && p.elapsed<time-1e-7) tick(Math.min(dt,time-p.elapsed));
  };
  const move=point=>Object.assign(s.player,{x:point.x,y:point.y});
  return {s,p,h:p.helio,events,hits,tick,until,move,press:()=>pressHelioParry(s),cue:()=>bossCue(s.boss,s.player)};
}

test('the crossfire clock shows the active stripe until it has cleared, then advances',()=>{
  const {until,cue,p}=cast('relayCrossfire',3,1);
  const z=p.zones[0];
  assert.deepEqual(cue().step,[1,3]);
  assert.match(cue().advice,/좌우/);
  until(z.warning+.2);
  assert.deepEqual(cue().step,[1,3]);
  assert.ok(Math.abs(cue().life-.45)<1e-5);
  until(z.warning+z.duration+.02);
  assert.deepEqual(cue().step,[2,3]);
  assert.equal(cue().phase,'rest');
  until(z.warning+.78);
  assert.match(cue().advice,/상하/);
});

test('early, buffered, standard, precise, stunned and late presses match the visible deadline',()=>{
  for (const [left,phase,perfect,stunned] of [
    [.63,'warning',null],[.62,'warning',false],[.52,'parry',false],[.241,'parry',false],
    [.24,'perfect',true],[.01,'perfect',true],[.22,'perfect',null,true],[-.02,'active',null],
  ]) {
    const {s,until,press,cue,events,hits}=cast();
    until(3-left);
    assert.equal(cue().phase,phase);
    if(stunned)s.player.stunTimer=.1;
    press();
    until(4);
    const results=events.filter(e=>e.type==='bossParrySuccess');
    assert.equal(results.length,perfect===null?0:1);
    assert.equal(hits.length,perfect===null?1:0);
    if(results[0])assert.equal(results[0].perfect,perfect);
  }
});

test('one commitment cannot be upgraded or reused on a subsequent pulse',()=>{
  const {s,p,until,press,events,hits,move}=cast('eclipseShelter',2,2);
  until(2.48);press();until(2.9);press();
  until(3.5);
  assert.ok(!p.helio.perfect && p.helio.guardOrder===1);
  move(p.counter);
  until(6.6);press();
  until(8);
  assert.deepEqual(hits,[110]);
  assert.equal(events.filter(e=>e.type==='bossParrySuccess').length,1);
  assert.equal(s.boss.weakness,1.8);
  assert.equal(s.boss.relayCharges,2);
});

test('a banked breach is not a shelter at the previous position during the second eclipse',()=>{
  const {p,move,until,press,cue}=cast('eclipseShelter',2,2);
  move(p.counter);
  until(2.8);press();until(4.4);
  assert.equal(cue().secured,true);
  assert.equal(cue().advice,'가까운 피난 원으로 이동');
  for(const safe of [p.zones[1].shape,p.counter]) {
    move(safe);
    assert.match(cue().advice,/피난 중/);
  }
});

test('a stored parry can instead cover the second eclipse after moving out of the first',()=>{
  const {p,move,until,press,hits,events}=cast('eclipseShelter',3,2);
  move(p.zones[0].shape);
  until(6.6);press();until(8);
  assert.deepEqual(hits,[]);
  assert.equal(events.find(e=>e.type==='bossParrySuccess').order,2);
});

test('later pockets change only between pulses and each painted disc stays clear of every live hitbox',()=>{
  for(const type of ['eclipseShelter','relayCrossfire']) {
    const {s,p,tick,h,move,hits}=cast(type,3,2);
    const reached=new Set();
    while(s.boss.activePattern){
      const c=p.counter;
      move(c);
      assert.equal(c,p.pockets[h.order-1]);
      if(h.phase==='active') {
        reached.add(c.y);
        for (const z of p.zones) if(terminalZoneTime(z,p.elapsed)?.active) {
          assert.equal(terminalShapeHits(z.shape,c),false);
        }
      }
      tick();
    }
    assert.equal(reached.size,2);
    assert.deepEqual(hits,[]);
    assert.equal(s.boss.weakness,4.6);
    assert.equal(s.stats.bossBreaches,1);
  }
});

test('camping the first pocket is exposed by the second crossfire even after a successful hold',()=>{
  const {p,move,until,hits,s}=cast('relayCrossfire',3,2);
  move(p.counter);until(3);
  assert.equal(p.counter.secured,true);
  until(10);
  assert.deepEqual(hits,[78]);
  assert.equal(s.boss.breach,false);
  assert.equal(s.boss.relayCharges,2);
});

test('a clean precise breach gives one opening, spends a single field charge and clamps cooldowns',()=>{
  const {p,move,until,press,s,events}=cast();
  move(p.counter);until(2.8);press();until(5);
  assert.ok(Math.abs(s.boss.weakness-5.2)<1e-6);
  assert.equal(s.boss.relayCharges,1);
  assert.deepEqual([s.manualAbilities.q.cooldown,s.manualAbilities.e.cooldown],[6.5,0]);
  assert.equal(events.filter(e=>e.type==='helioOpening'&&e.linked).length,1);
});

test('precision requires crossing out of danger on an actual dash, not dashing in safe ground',()=>{
  for(const type of ['eclipseShelter','relayCrossfire','solarSweep']) {
    for(const safe of [true,false]) {
      const {p,s,move,until,events}=cast(type);
      until(p.zones[0].warning-.25);
      if(safe)move(p.counter);
      noteHelioDash(s);move(p.counter);until(10);
      assert.equal(events.filter(e=>e.type==='helioEvade').length,safe?0:1,type);
      assert.ok(Math.abs(s.boss.weakness-(safe?4.6:5.2))<1e-6);
    }
  }
});

test('only an outward command and a core crossing during exposure trigger a return',()=>{
  for(const mode of ['normal','forward','miss','closed','other','tag','dash']) {
    const {s}=cast();
    const p=s.player;
    s.boss.weakness=mode==='closed'?0:2;
    if(mode==='other')s.regionId='ark-transit';
    Object.assign(p,{x:1420,y:540,vx:mode==='forward'?245:-245,vy:0,dashTimer:0,invulnerability:.44,characterId:'mika'});
    if(mode==='miss')p.x=1160;
    const ok=beginHelioReturn(s,1060,540);
    assert.equal(ok,['normal','tag','dash'].includes(mode),mode);
    if(!ok)continue;
    if(mode==='tag')p.characterId='yuna';
    if(mode==='dash')p.dashTimer=.1;
    for(let i=0;i<12;i++){
      if(stepHelioReturn(s,dt)){p.x+=dt*p.vx;p.y+=dt*p.vy;}
    }
    assert.ok(Math.abs(p.x-(mode==='normal'?1060:1420))<1e-5);
    assert.equal(p.invulnerability,.44);
    assert.equal(p.helioReturn,null);
  }
});

test('upgrade menus freeze a pending counter and neither a canceled cast nor a fresh run inherits it',()=>{
  const s=createSwarmState(launchFor({stage:7,hero:'sword',seed:271}));
  s.phase='boss';s.boss.active=true;
  beginTerminalBossPattern(s,()=>{});
  const p=s.boss.activePattern;
  stepTerminalBossPattern(s,2.85,()=>false,()=>{});
  pressHelioParry(s);
  s.levelupPending=true;
  stepSwarm(s,createSwarmInput(),dt);
  assert.equal(p.elapsed,2.85);
  assert.equal(s.stats.bossParries,0);
  beginTerminalBossPattern(s,()=>{});
  assert.equal(s.boss.activePattern.helio.queued,false);
  assert.equal(s.boss.activePattern.helio.guardOrder,0);
});

for (const [hero,seed,delayed] of [['sword',271,false],['sword',103,true],['vesper',103,true]]) {
  test('uninterrupted sector 7 campaign regression '+hero+' '+seed,()=>{
    const plan={hero,stage:7,tactics:true,seed,delayed};
    const s=createSwarmState(launchFor(plan)),mem=newPilot(), m=s.expedition.mission;
    let input,entered=0,charges=0,used=0,guardian=0;
    for(let f=0;f<60*400 && s.status==='running';f++){
      if(s.levelupPending)selectReward(s);
      if(s.expedition.awaitingBossEntry){
        assert.ok(m.complete && m.channel===14);
        assert.equal(m.nodes.filter(n=>n.complete).length,3);
        assert.ok(enterBossRoom(s));
        charges=s.boss.relayCharges;
        assert.equal(charges,Math.floor(m.relay.isolatedCount/2));
        assert.equal(s.boss.maxHp,2400000);
        entered++;
      }
      if(f%(delayed?20:8)===0){
        input=steer(s,plan,mem);
        if(delayed){
          if(s.time%5<.75)input.moveX=input.moveY=0;
          if(input.empPulsePressed||input.aegisWardPressed||input.stratosRunPressed||input.helixTempestPressed)mem.nextSkill=s.time+1.25;
        }
      }
      stepSwarm(s,input,dt);clearPressedInput(input);
      for (const e of drainSwarmEvents(s)) {
        if(e.type==='midBossDefeated')guardian++;
        if(e.type==='helioOpening' && e.linked)used++;
      }
    }
    assert.equal(guardian,1);
    assert.equal(entered,1);
    assert.ok(used>0 && charges-used===s.boss.relayCharges);
    assert.ok(s.stats.bossParries>0);
    assert.equal(s.status,'victory');
  });
}
