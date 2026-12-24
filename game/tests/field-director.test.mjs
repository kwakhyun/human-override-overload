import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState, createSwarmInput, stepSwarm, getSwarmHud, enterBossRoom, clearPressedInput, drainSwarmEvents } from '../src/swarm/engine.js';
import { fieldGate, fieldUnit, fieldWave, missionReinforcements } from '../src/swarm/fieldDirector.js';
import { updateFieldGun } from '../src/swarm/fieldGun.js';
import { resolveSignalLeg } from '../src/operations/signalRun.js';
import { launchFor, newPilot, steer, selectReward, regions } from '../scripts/balance-pilot.mjs';

const dt = 1/60;
const sortie = regionId => createSwarmState({regionId, expedition:true, random:()=>.42});
const echo = () => createSwarmState({regionId:'gene-vault', expedition:true, random:()=>.42,
  combatBonuses:{signalContract:6},characterId:'yuna',yunaUnlocked:true});

test('every sector has a distinct firing order, gate sequence and opening readout', () => {
  const compositions = new Set(), approaches = new Set(), formations = new Set();
  for (const id of regions) {
    const s = sortie(id);
    const m = s.expedition.mission;
    assert.deepEqual(s.enemies.map(e=>e.type),Array.from({length:8},(_,i)=>fieldUnit(s,i)));
    formations.add(getSwarmHud(s).field.label);
    approaches.add(Array.from({length:8},(_,i)=>fieldGate(s,i*(m?4:8))).join());
    const roster = [.12,.5,.88].map(progress=>{
      if(m)m.progress=progress;
      return Array.from({length:32},(_,i)=>fieldUnit(s, Math.floor(progress*s.enemyBudget)+i));
    });
    assert.ok(roster[2].includes('siegeWalker'),id);
    assert.ok(roster[2].includes('brute'),id);
    assert.ok(roster[1].includes('suppressor'),id);
    compositions.add(roster.flat().join());
  }
  for (const set of [compositions,approaches,formations]) assert.equal(set.size,9);
});

test('wave budgets differ across the six open fields with a full stop for the guardian',()=>{
  const sizes=new Set();
  for(const id of regions.slice(0,6)){
    const s=sortie(id), packets=[];
    const base=[14,22,34,52,79,120,180,220,400];
    let gate;
    for(let i=0;i<9 && s.spawnedEnemies<s.enemyBudget;i++){
      s.surgeIndex=i;
      const w=fieldWave(s,{count:base[i],rate:20,warningLead:1},i===8);
      assert.ok(w.rate>0 && w.warningLead>.5 && w.rest>0 && w.packet>=8);
      assert.ok(w.count>0 && w.count<s.enemyBudget*.35,id);
      packets.push(w.count);
      s.spawnedEnemies+=w.count;
      s.killedEnemies=s.spawnedEnemies;
      if(s.killedEnemies>=s.enemyBudget*.4) gate??=s.killedEnemies/s.enemyBudget;
    }
    assert.ok(gate>=.4 && gate<.62,id);
    assert.equal(s.spawnedEnemies,s.enemyBudget);
    sizes.add(packets.join());
  }
  assert.equal(sizes.size,6);
  assert.deepEqual(missionReinforcements({kind:'escort',route:'fast'}),[5,2.05]);
  assert.notDeepEqual(missionReinforcements({kind:'keys',carrying:true}),missionReinforcements({kind:'keys',carrying:false}));
});

test('the first gate forecast follows a pilot into the corner and rests between packets',()=>{
  const s=sortie('neon-foundry'), input=createSwarmInput();
  s.enemies.length=0;
  s.spawnedEnemies=s.killedEnemies=33;
  s.surgeIndex=1;
  s.levelFlow.firstDeadline=s.levelFlow.nextOfferAt=999;
  for(const k in s.player.fireTimers)s.player.fireTimers[k]=999;
  stepSwarm(s,input,dt);
  const warning=getSwarmHud(s).field;
  assert.equal(warning.kind,'incoming');
  assert.equal(warning.direction,'남');
  s.player.y=3900;
  stepSwarm(s,input,dt);
  assert.equal(getSwarmHud(s).field.direction,'북서');
  for(let i=0;i<150 && !s.enemies.length;i++)stepSwarm(s,input,dt);
  assert.equal(s.enemies[0].spawnGateId,'north-west');
  assert.ok(Math.hypot(s.enemies[0].x-s.player.x,s.enemies[0].y-s.player.y)>280);
  for(let i=0;i<160 && !s.activeSurge?.restLeft;i++)stepSwarm(s,input,dt);
  assert.ok(s.activeSurge.restLeft>.2);
  const count=s.spawnedEnemies;
  for(let i=0;i<10;i++)stepSwarm(s,input,dt);
  assert.equal(s.spawnedEnemies,count);
});

test('linked support reads motion once, keeps a visible windup and fires on the lead beat',()=>{
  const s=echo(), p=s.player;
  const gun=id=>({id,x:p.x-380,y:p.y,combatRole:'rifleman',shootCooldown:0,damage:18});
  const a=gun(100), b=gun(101), c=gun(102);
  const shot=(state,x,y,angle)=>{
    state.enemyProjectiles.push({x,y,angle});
    return true;
  };
  const step=(enemy,seconds)=>updateFieldGun(s,enemy,380,seconds,shot,()=>{});
  p.vy=220;
  step(a,0);
  const first=a.fieldAim;
  assert.equal(first.duration,.76);
  s.time+=.14;
  step(a,.14);step(b,0);
  const second=b.fieldAim;
  assert.ok(second.angle>first.angle && second.duration>=.58);
  assert.equal(second.groupId,first.groupId);
  s.time+=.16;
  p.y+=280;
  step(c,0);
  assert.notEqual(c.fieldAim.groupId,first.groupId);
  step(a,.61);step(b,.61);
  assert.equal(s.enemyProjectiles.length,0);
  step(a,.01);step(b,.01);
  assert.deepEqual(s.enemyProjectiles.map(b=>b.angle),[first.angle,second.angle]);
  assert.equal(s.enemyProjectiles[0].angle,0);
  assert.deepEqual(s.enemyProjectiles.map(b=>b.volleyOwner),[a.id,b.id]);
});

test('only a timed dash erases the linked salvo, never independent gunfire',()=>{
  for(const mode of ['walk','entry-shield','dodge']){
    const dash=mode!=='walk', perfect=mode==='dodge';
    const s=echo(), p=s.player;
    if(mode!=='entry-shield')p.invulnerability=0;
    const gun=s.enemies[0];
    Object.assign(gun,{combatRole:'rifleman',spawnDelay:0,shootCooldown:20,lastGroupId:'A'});
    const bullet=(offset,groupId)=>({id:++s.nextEntityId,kind:'rifleman',x:p.x+offset,y:p.y,
      radius:4,damage:20,vx:-520,vy:0,age:0,life:2,dead:false,volleyOwner:gun.id,groupId});
    const independent=bullet(240,'B');
    s.enemyProjectiles.push(bullet(38,'A'),bullet(150,'A'),independent);
    const input=createSwarmInput();
    input.moveY=1;input.dashPressed=dash;
    for(let i=0;i<6;i++){stepSwarm(s,input,dt);clearPressedInput(input);}
    assert.equal(s.stats.fieldReversals,Number(perfect));
    assert.equal(gun.disabledTimer>1.5,perfect);
    assert.equal(s.enemyProjectiles.some(b=>b.groupId==='A'),!perfect);
    assert.ok(s.enemyProjectiles.includes(independent));
    assert.equal(drainSwarmEvents(s).filter(e=>e.type==='fieldReversal').length,Number(perfect));
  }
});

test('slow Yuna replays the three high-risk contracts with earned perks, reaching the gate at full pressure',()=>{
  const plan={branch:'HHH',hero:'yuna',seed:37,delayed:true},history=[];
  for(let leg=1;leg<=3;leg++){
    const opts=launchFor(plan,history),s=createSwarmState(opts),pilot=newPilot(),waves=[];
    let input, cues=0;
    assert.equal(s.player.characterId,'yuna');
    assert.equal(s.expedition.midBoss,null);
    for(let frame=0;frame<60*180 && s.status==='running';frame++){
      if(s.levelupPending)selectReward(s);
      if(s.expedition.awaitingBossEntry){
        if(leg===3)break;
        enterBossRoom(s);
      }
      if(frame%20===0){
        input=steer(s,plan,pilot);
        if(s.boss.parryWindow && pilot.window!==s.boss.parryWindow){
          pilot.window=s.boss.parryWindow;
          pilot.skipParry=!pilot.skipParry;
        }
        if(pilot.skipParry)input.parryPressed=false;
        if(s.time%5<.75)input.moveX=input.moveY=0;
        if(input.empPulsePressed||input.aegisWardPressed||input.stratosRunPressed||input.helixTempestPressed)pilot.nextSkill=s.time+1.25;
      }
      stepSwarm(s,input,dt);clearPressedInput(input);
      for(const event of drainSwarmEvents(s)){
        if(event.type==='fieldVolley')cues++;
        if(event.type==='surgeStart')waves.push(event.count);
      }
    }
    if(leg<3){
      assert.equal(s.status,'victory');
      history.push(resolveSignalLeg(opts,getSwarmHud(s)));
      assert.equal(cues,0);
    } else {
      assert.equal(s.difficultyScalar,2.35);
      assert.equal(s.killedEnemies,90);
      assert.deepEqual(waves,[14,18,22,28]);
      assert.ok(cues>2);
      assert.ok(s.expedition.awaitingBossEntry);
      assert.ok(s.stats.fieldReversals>0);
    }
  }
});
