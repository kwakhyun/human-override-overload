import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerminalObjective, stepTerminalObjective, terminalShapeHits, getTerminalHud } from '../src/swarm/terminalObjectives.js';
import { createSwarmState, stepSwarm, createSwarmInput, clearPressedInput, drainSwarmEvents } from '../src/swarm/engine.js';
import { launchFor, newPilot, steer, selectReward } from '../scripts/balance-pilot.mjs';

const dt = 1 / 60;
const world = () => {
  const m = createTerminalObjective('sovereign-throne');
  m.nextHazard = 999;
  const s = { phase:'swarm', expedition:{mission:m}, player:{x:2048,y:2048,radius:16} };
  const hits = [];
  const tick = (n=1) => {
    for (let i=0; i<n; ++i) stepTerminalObjective(s,dt,(...a)=>hits.push(a));
  };
  const goto = (p,dx=0,dy=0) => Object.assign(s.player,{x:p.x+dx,y:p.y+dy});
  return {s,m,hits,tick,goto};
};
function link() {
  const w = world();
  w.m.deposited = 3;
  w.m.nodes.forEach(n=>{ n.complete=true; n.charge=6; });
  w.tick();
  return {...w,k:w.m.keyOps};
}

test('vault acceleration needs a continuous hold and cannot pay twice even after changing targets',()=>{
  const {m,goto,tick}=world();
  const [a,b]=m.nodes;
  goto(a); tick();
  goto(m.keyOps.socket); tick(32);
  assert.equal(!!a.decoded,false);
  goto(a); tick();
  goto(m.keyOps.socket); tick(32);
  assert.equal(!!a.decoded,false);
  tick();
  assert.equal(a.decoded,true);
  const charge=a.charge;
  goto(b); tick(6);
  goto(a); tick(); goto(m.keyOps.socket); tick(60);
  assert.equal(m.signals.filter(e=>e.kind==='decode').length,1);
  assert.ok(Math.abs(a.charge - charge - 61*dt)<1e-6);
  assert.ok(b.charge>0);
});

test('one key in transit, monotone return progress, one optional benefit per key',()=>{
  const {s,m,goto,tick}=world();
  for (const i of [2,0,1]) {
    const n=m.nodes[i], other=m.nodes[(i+1)%3];
    goto(n); tick(360);
    assert.equal(m.carrying,n.id);
    const before=other.charge;
    goto(other); tick(10);
    assert.equal(other.charge,before);
    assert.equal(getTerminalHud(s).targets[0].id,'hub');
    const gate=m.keyOps.socket;
    goto(gate); tick();
    const progress=m.progress;
    goto(n); tick();
    assert.equal(m.progress,progress);
    goto(gate); tick(); goto(m.hub); tick();
    assert.equal(m.carrying,null);
  }
  assert.deepEqual(m.keyOps.order,['c','a','b']);
  assert.deepEqual(m.signals.filter(e=>e.kind==='returnGate').map(e=>e.key),m.keyOps.order);
  assert.equal(m.milestones.length,6);
  assert.equal(getTerminalHud(s).channeling,true);
});

test('pre-charging two other vaults cannot summon the guardian on the first delivery',()=>{
  const s=createSwarmState(launchFor({stage:9,hero:'mika',seed:37}));
  const m=s.expedition.mission;
  m.nodes[0].complete=true;
  m.nodes[1].charge=m.nodes[2].charge=5.9;
  m.deposited=1;
  Object.assign(s.player,{x:m.hub.x,y:m.hub.y});
  stepSwarm(s,createSwarmInput(),dt);
  assert.ok(m.progress>.45);
  assert.equal(!!s.expedition.midBoss.spawned,false);
  m.nodes[1].complete=true;
  m.deposited=2;
  stepSwarm(s,createSwarmInput(),dt);
  assert.equal(s.expedition.midBoss.spawned,true);
});

test('crossing each gate grants only its own reward and only once',()=>{
  for (const key of ['a','b','c']) {
    const s=createSwarmState(launchFor({stage:9,hero:'sword',seed:37}));
    const m=s.expedition.mission,n=m.nodes.find(n=>n.id===key);
    n.complete=true;
    m.carrying=key;
    Object.assign(s.player,{x:(m.hub.x+n.x)/2,y:(m.hub.y+n.y)/2,hp:s.player.maxHp*.5});
    s.resonance.charge=10;
    for(const skill of Object.values(s.manualAbilities))skill.cooldown=6;
    for(let i=0;i<3;i++)stepSwarm(s,createSwarmInput(),dt);
    assert.equal(drainSwarmEvents(s).filter(e=>e.kind==='returnGate').length,1);
    assert.equal(s.resonance.charge,key==='c'?40:10);
    assert.ok(Math.abs(s.player.hp/s.player.maxHp-(key==='b'?.58:.5))<.001);
    for(const skill of Object.values(s.manualAbilities)){
      assert.ok(Math.abs(skill.cooldown-(key==='a'?3:6))<.1);
    }
  }
});

test('direct delivery can bypass a dangerous return gate without forfeiting the key',()=>{
  const {m,goto,tick}=world();
  goto(m.nodes[0]); tick(360); goto(m.hub); tick();
  assert.equal(m.deposited,1);
  assert.equal(m.signals.some(e=>e.kind==='returnGate'),false);
});

test('last delivery replaces a pending random orbital warning with a locked strike',()=>{
  const {m,goto,tick}=world();
  m.deposited=2; goto(m.nodes[1]); tick(360);
  m.nextHazard=0; goto(m.hub); tick();
  assert.equal(m.hazards.length,1);
  assert.equal(m.hazards[0].sync,1);
  const locked={...m.hazards[0].shape};
  goto(m.hub,100); tick(60);
  assert.deepEqual(m.hazards[0].shape,locked);
  assert.equal(getTerminalHud({player:m.hub,expedition:{mission:m}}).beat,1);
});

test('all four tells leave a reachable counter inside the hub and require the full sixteen seconds',()=>{
  const {m,k,hits,tick,goto}=link();
  for (let i=0;i<4;i++) {
    assert.equal(k.beat,i+1);
    assert.deepEqual(m.hazards.map(h=>h.shape.kind),[['circle'],['line'],['circle','circle'],['line','circle']][i]);
    const pad=k.socket;
    assert.ok(Math.hypot(pad.x-m.hub.x,pad.y-m.hub.y)+pad.radius<m.hub.radius);
    assert.ok(m.hazards.every(h=>!terminalShapeHits(h.shape,{...pad,radius:20})));
    tick(89);
    assert.equal(pad.open,false);
    tick(); assert.equal(pad.open,true);
    goto(pad); tick();
    assert.equal(k.precise,i+1);
    assert.equal(m.hazards.length,0);
    tick(i===3?147:149);
  }
  assert.equal(m.complete,false);
  tick();
  assert.equal(m.channel,16);
  assert.equal(m.complete,true);
  assert.equal(m.progress,1);
  assert.deepEqual(hits,[]);
  assert.equal(m.signals.filter(e=>e.kind==='syncCounter').length,4);
});

test('pre-positioning rewards the basic clear only, without repeated triggers',()=>{
  const {k,m,goto,tick}=link();
  goto(k.socket); tick(155);
  assert.equal(k.parries,1);
  assert.equal(k.precise,0);
  assert.equal(m.signals.at(-1).precise,false);
  assert.equal(m.hazards.length,0);
});

test('stepping out pauses progress, not incoming strikes, and re-entry cannot replay a miss',()=>{
  const {m,k,goto,tick}=link();
  const progress=m.channel;
  goto(m.hub,320); tick(200);
  assert.equal(m.channel,progress);
  assert.equal(k.socket.life,0);
  assert.equal(k.beat,1);
  goto(k.socket); tick(3);
  assert.equal(k.parries,0);
  assert.ok(m.channel>progress);
});

test('camping center takes one impact per overlapping strike and never grants a counter',()=>{
  const {hits,k,tick}=link();
  tick(210);
  assert.deepEqual(hits,[[44,'orbitalStrike']]);
  assert.equal(k.parries,0);
});

test('the guardian locks both the attack and the matching response timer',()=>{
  const {s,m,k,tick}=link();
  s.expedition.midBoss={spawned:true,defeated:false};
  tick(200);
  assert.equal(m.hazards[0].elapsed,0);
  assert.equal(k.socket.life,2.6);
  assert.equal(m.channel,dt);
  s.expedition.midBoss.defeated=true;
  tick();
  assert.ok(k.socket.life<2.6);
});

test('precision really cancels a sniper lock and a local projectile and refunds dash only on cue',()=>{
  for (const precise of [false,true]) {
    const s=createSwarmState({regionId:'sovereign-throne',expedition:true,random:()=>.4});
    const m=s.expedition.mission;
    m.deposited=3; m.nextSpawn=999;
    s.expedition.midBoss.defeated=s.expedition.midBoss.spawned=true;
    Object.assign(s.player,{x:m.hub.x,y:m.hub.y});
    stepTerminalObjective(s,dt,assert.fail);
    const pad=m.keyOps.socket;
    if (!precise) Object.assign(s.player,{x:pad.x,y:pad.y});
    for(let i=0;i<89;i++)stepTerminalObjective(s,dt,assert.fail);
    Object.assign(s.player,{x:pad.x,y:pad.y,dashCooldown:2});
    const sniper=s.enemies[0];
    Object.assign(sniper,{combatRole:'sniper',x:m.hub.x+600,y:m.hub.y,aimTimer:1,spawnDelay:0});
    s.enemies=[sniper];
    const bullet={x:m.hub.x+240,y:m.hub.y,vx:0,vy:0,radius:5,age:0,life:1,damage:1};
    s.enemyProjectiles.push(bullet);
    stepSwarm(s,createSwarmInput(),dt);
    const event=drainSwarmEvents(s).find(e=>e.kind==='syncCounter');
    assert.equal(event.precise,precise);
    assert.equal(event.suppressed,precise?1:0);
    assert.equal(sniper.aimTimer===0,precise);
    assert.equal(sniper.disabledTimer>0,precise);
    assert.equal(s.player.dashCooldown<1.5,precise);
    assert.equal(s.enemyProjectiles.includes(bullet),false);
  }
});

test('only aiming phantom rend into an open socket brakes it, even on its last active frame',()=>{
  for (const action of ['early','aimed','miss']) {
    const s=createSwarmState(launchFor({stage:9,hero:'sword',seed:37}));
    const m=s.expedition.mission;
    s.expedition.midBoss.defeated=s.expedition.midBoss.spawned=true;
    m.deposited=3;
    Object.assign(s.player,{x:m.hub.x,y:m.hub.y});
    for(let f=0; f<(action==='early'?24:155);f++)stepTerminalObjective(s,dt,assert.fail);
    const pad=m.keyOps.socket;
    Object.assign(s.aim,{x:pad.x+(action==='miss'?80:0),y:pad.y});
    const input=createSwarmInput();
    input.aegisWardPressed=true;
    stepSwarm(s,input,dt);
    const event=drainSwarmEvents(s).find(e=>e.kind==='syncCounter');
    assert.equal(!!event?.rend,action==='aimed');
    const travel=Math.hypot(s.player.x-m.hub.x,s.player.y-m.hub.y);
    assert.ok(Math.abs(travel-(event?111:290))<.01,action+' '+travel);
    if (event) {
      assert.equal(m.hazards.length,0);
      assert.equal(event.precise,true);
    }
  }
});

test('slow beam sword can deliver three keys, face the guardian and finish the full link from a campaign loadout',()=>{
  const plan={stage:9,hero:'sword',seed:37,tactics:true,delayed:true};
  const s=createSwarmState(launchFor(plan)), mem=newPilot(), m=s.expedition.mission;
  let input,guardian=false;
  for(let f=0;f<60*165 && s.status==='running' && !s.expedition.awaitingBossEntry;f++) {
    if(s.levelupPending)selectReward(s);
    if(f%20===0) {
      input=steer(s,plan,mem);
      if(s.time%5<.75)input.moveX=input.moveY=0;
      if(input.empPulsePressed||input.aegisWardPressed||input.stratosRunPressed||input.helixTempestPressed)mem.nextSkill=s.time+1.25;
    }
    stepSwarm(s,input,dt);clearPressedInput(input);
    for(const e of drainSwarmEvents(s))if(e.type==='midBossEncounter'){
      guardian=true;
      assert.equal(m.carrying,null);
      assert.equal(m.deposited,2);
    }
  }
  assert.equal(guardian,true);
  assert.equal(m.keyOps.order.length,3);
  assert.ok(m.keyOps.precise>=1);
  assert.equal(m.channel,16);
  assert.equal(s.expedition.awaitingBossEntry,true);
});
