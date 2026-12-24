import test from 'node:test';
import assert from 'node:assert/strict';
import { beginTerminalBossPattern, stepTerminalBossPattern } from '../src/swarm/terminalBossPatterns.js';
import { noteChronoDash, pressChronoParry } from '../src/swarm/chronoTiming.js';
import { bossCue } from '../src/swarm/bossTiming.js';
import { beginHelioReturn } from '../src/swarm/helioTiming.js';
import { terminalShapeHits } from '../src/swarm/terminalObjectives.js';
import { TERMINAL_PATTERNS } from '../src/game/content/terminalCampaign.js';

function duel(type='railBarrage',options={}){
  const events=[],damage=[];
  const player={x:710,y:540,radius:15,stunTimer:0,...options.player};
  const boss={active:true,x:1410,y:540,radius:144,stage:options.stage||1,patterns:[type],patternIndex:options.cast||0,
    terminalHistory:options.history||[],arkCharges:options.charges??2,arkRoute:options.route||'fast'};
  const state={player,boss,stats:{bossPatternsHit:0,bossPatternsDodged:0},
    manualAbilities:{a:{cooldown:6},b:{cooldown:.2},c:{cooldown:0},d:{cooldown:2}}};
  const emit=(type,data)=>events.push({...data,type});
  beginTerminalBossPattern(state,emit);
  const p=boss.activePattern;
  function until(at){
    while(boss.activePattern && p.elapsed<at-1e-8)
      stepTerminalBossPattern(state,Math.min(1/60,at-p.elapsed),amount=>Boolean(damage.push(amount)),emit);
  }
  return {player,boss,state,p,h:p.chrono,events,damage,until,finish:()=>until(22),
    press:()=>pressChronoParry(state),cue:()=>bossCue(boss,player)};
}

test('both docked routes allow a retreating strike after the last charge is spent',()=>{
  for(const route of ['safe','fast']){
    const {boss,player,state}=duel('railBarrage',{route,charges:0});
    Object.assign(state,{regionId:'ark-transit',phase:'boss'});
    boss.activePattern=null;
    boss.weakness=2;
    Object.assign(player,{x:1460,y:540,vx:-245,vy:0,dashTimer:0,characterId:'mika'});
    assert.ok(beginHelioReturn(state,1100,540));
    assert.equal(player.helioReturn.x,1100);
  }
});

test('rail input accepts only the announced deadline and never upgrades a buffered parry',()=>{
  for(const [left,expected] of [[.63,null],[.62,false],[.52,false],[.241,false],[.24,true],[.02,true],[-.05,null]]){
    const d=duel();
    d.until(d.p.zones[0].warning-left);
    d.press();
    if(expected===false){d.until(d.p.zones[0].warning-.12);d.press();}
    d.finish();
    const hits=d.events.filter(e=>e.type==='bossParrySuccess');
    assert.equal(hits.length,expected===null?0:1);
    if(hits.length)assert.equal(hits[0].perfect,expected);
    assert.equal(d.damage.length,expected===null?1:0);
    assert.equal(d.boss.arkCharges,2,'standing on rail one does not count as a return');
    assert.equal(d.boss.weakness,expected===null?1.8:expected?3.8:3.2);
  }
});

test('a parry outside danger or while stunned never spends this volley',()=>{
  const d=duel();
  d.player.y-=140;
  d.until(2.18);d.press();
  assert.equal(d.h.queued,false);
  assert.equal(d.cue().optional,false);
  d.player.y=540;d.player.stunTimer=.1;
  d.until(2.34);d.press();
  assert.equal(d.h.queued,false);
  d.finish();assert.deepEqual(d.damage,[92]);
});

test('missed or early dash does not earn a precision extension',()=>{
  for(const left of [.6,.4]){
    const d=duel();
    d.until(d.p.zones[0].warning-left);
    noteChronoDash(d.state);
    d.player.y+=d.p.railExit.away*145;
    d.until(d.h.release+.03);
    d.player.y=540;
    d.finish();
    assert.equal(d.h.evaded,left===.4);
    assert.equal(d.boss.weakness,left===.4?5.9:5.3);
    assert.equal(d.events.filter(e=>e.type==='chronoEvade').length,left===.4?1:0);
  }
  const d=duel();d.until(2.1);noteChronoDash(d.state);d.finish();
  assert.equal(d.h.evaded,false);
});

test('repair charge is earned once after an unbroken 400 ms rail return and reduces each timer independently',()=>{
  const d=duel('railBarrage',{route:'safe'});
  d.player.y+=140*d.p.railExit.away;
  d.until(d.h.release+.015);
  d.player.y=540;d.until(3.32);
  d.player.y=603;d.until(3.37);
  assert.equal(d.h.hold,0);
  d.player.y=540;d.until(3.72);
  assert.equal(d.h.secured,false);
  d.until(3.82);assert.equal(d.h.secured,true);
  assert.equal(d.boss.arkCharges,2);
  d.finish();
  assert.equal(d.boss.arkCharges,1);
  assert.deepEqual(Object.values(d.state.manualAbilities).map(a=>a.cooldown),[4,0,0,0]);
  assert.equal(d.boss.weakness,4.6);
  assert.equal(d.events.filter(e=>e.type==='chronoRewind').length,1);
});

test('one reflected shot cannot protect a later rail or spend a charge after the player is hit',()=>{
  const d=duel();
  d.until(2.28);d.press();
  d.player.y+=140*d.p.railExit.away;
  d.until(d.h.release+.01);d.player.y=540;d.until(3.49);
  assert.equal(d.h.secured,true);
  d.player.y=d.p.zones[2].shape.y;
  d.until(4.25);d.press();d.finish();
  assert.deepEqual(d.damage,[92]);
  assert.equal(d.boss.arkCharges,2);
  assert.equal(d.boss.weakness,1.8);
  assert.equal(d.boss.breach,false);
});

test('a second mine can be reflected while the first is still active',()=>{
  const d=duel('wakeMines');
  d.player.x=d.p.zones[1].shape.x;
  d.until(2.65);
  assert.equal(d.h.order,2);
  assert.equal(d.h.active,true);
  assert.equal(d.cue().phase,'perfect');
  d.press();d.until(2.83);
  assert.equal(d.h.guardOrder,2);
  d.player.x=d.p.zones[0].shape.x;d.until(2.85);
  assert.deepEqual(d.damage,[86],'the previous mine still exists');
  d.finish();assert.equal(d.boss.arkCharges,2);
});

test('a doubled-back mine trail yields a safe recovery disc even when the first position is covered',()=>{
  const d=duel('wakeMines',{stage:3,cast:5,history:[{x:710,y:540},{x:600,y:540},{x:710,y:540},{x:850,y:540}]});
  assert.ok(d.p.reversed);
  assert.equal(d.p.zones[0].shape.x,710);
  assert.ok(d.h.plannedGoal);
  assert.equal(d.h.goal,null);
  for(const z of d.p.zones.slice(1))assert.ok(!terminalShapeHits(z.shape,d.h.plannedGoal));
  d.player.y=845;d.until(d.h.release+.02);
  Object.assign(d.player,{x:d.h.goal.x,y:d.h.goal.y});
  d.finish();assert.equal(d.boss.breach,true);
  assert.equal(d.boss.arkCharges,1);
});

test('ring parry is timed to rim contact and only protects one pulse',()=>{
  const d=duel('gravityWake',{player:{x:580}});
  const {player,p,h}=d;
  const fire=p.zones[0].warning;
  player.y=190;
  d.until(fire-.1);
  assert.ok(h.remaining>1 && h.threatened);
  d.press();assert.equal(h.queued,false);
  d.until(p.elapsed+h.remaining-.18);
  assert.equal(d.cue().phase,'perfect');
  d.press();d.until(p.elapsed+.21);
  assert.equal(h.guardOrder,1);assert.deepEqual(d.damage,[]);
  assert.equal(h.order,2);
  d.player.x=1050;d.player.y=100;
  d.finish();
  assert.ok(d.damage.length>0);
  assert.equal(d.events.filter(e=>e.type==='bossParrySuccess').length,1);
});

test('two full crossings trigger rewind, staying in the eye only grants a clean dodge',()=>{
  for(const camping of [false,true]){
    const d=duel('gravityWake',{charges:0});
    if(camping)d.player.x=1050;
    else {
      d.until(d.h.remaining+.34);
      assert.equal(d.h.passes,1);
      const ring=d.p.zones[1].shape;
      d.player.x=ring.x+340*Math.cos(ring.gap);
      d.player.y=ring.y+340*Math.sin(ring.gap);
    }
    d.finish();
    assert.deepEqual(d.damage,[]);
    assert.equal(d.boss.weakness,camping?3.2:4.6);
    assert.equal(d.boss.arkCharges,0);
  }
});

test('a second mine between the operative and the echo stays marked until the blast actually clears',()=>{
  const d=duel('wakeMines');
  d.player.x=1140;
  d.until(.5);
  assert.equal(d.h.blocker,null,'no clue from an unrevealed mine');
  d.until(d.h.release+.05);
  assert.equal(d.h.blocker.order,2);
  assert.match(d.cue().advice,/2번 우회/);
  d.until(d.h.release+.58);
  assert.equal(d.h.blocker,null);
  assert.match(d.cue().advice,/잔향 회수/);
});

test('the cycle avoids duplicate casts at the boundary',()=>{
  const order=TERMINAL_PATTERNS['ark-transit'];
  assert.ok(order.every((type,i)=>type!==order[(i+1)%order.length]));
});
