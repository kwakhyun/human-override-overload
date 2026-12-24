import assert from 'node:assert/strict';
import test from 'node:test';
import { createSwarmState, stepSwarm, drainSwarmEvents, getSwarmHud } from '../src/swarm/engine.js';
import { planRage, rageAngles, bossCue } from '../src/swarm/bossTiming.js';

import { incomingShot } from '../src/swarm/shotThreat.js';

const tick = (s, input = {}) => stepSwarm(s, input, 1 / 60);

test('incoming round indicator ignores misses, spent rounds and shots moving away', () => {
  const player={x:0,y:0,radius:15,invulnerability:0};
  const bullet={x:150,y:0,vx:-500,vy:0,life:1,radius:4,kind:'rifleman'};
  const misses=[{vx:500},{life:.1},{dead:true},{y:20},{x:180},{vx:0}].map(v=>({...bullet,...v}));
  assert.equal(incomingShot(misses,player),null);
  const near={...bullet,x:80,y:19,kind:'bossRage'};
  assert.equal(incomingShot([bullet,near,...misses],player),near);
  assert.equal(incomingShot([bullet],{...player,invulnerability:.1}),null);
});
function duel(stage = 2, regionId = 'eclipse-relay') {
  const s = createSwarmState({ regionId, expedition: true, random: () => .5 });
  s.phase = 'boss';
  s.expedition.bossRoom = true;
  s.enemies.length = 0;
  Object.assign(s.player, { x: 900, y: 540, invulnerability: 0 });
  for (const k of Object.keys(s.player.fireTimers)) s.player.fireTimers[k] = 99;
  Object.assign(s.boss, {
    active: true, x: 1200, y: 540, radius: 90 + stage * 20,
    stage, patternCooldown: 0, rageBurstCooldown: 0, bombSequenceTier: 3,
  });
  drainSwarmEvents(s);
  return s;
}
function until(s, predicate, limit = 220) {
  while (!predicate() && limit-- > 0) tick(s);
  assert.ok(predicate(), 'Expected combat state was never reached');
}
const cue = s => getSwarmHud(s).boss.cue;

test('a locked volley preserves every advertised gap, including close sword reach across ±π', () => {
  for (const stage of [2,3]) for (const radius of [70,130,150]) for (const rageVolley of [0,1]) {
    const w = planRage({ x: 0, y: 0, radius, stage, rageVolley }, { x: -200, y: .01, radius: 15 });
    const rays = rageAngles(w);
    assert.ok(rays.length >= w.count - 5);
    assert.ok(rays.includes(w.offset), 'camping in the original lane remains unsafe');
    for (const side of [-1,1]) for (const angle of rays) {
      const distance = Math.acos(Math.cos(angle - w.gapAngle - side * w.gapWidth));
      if (distance < Math.PI / 2) assert.ok((radius + 15) * Math.sin(distance) >= 23 - 1e-6);
    }
  }
});

test('the rage volley uses the warned origin, rays, damage and release frame with no secondary attack', () => {
  for (const stage of [2,3]) {
    const s = duel(stage);
    tick(s);
    const w = s.boss.rageWarning;
    assert.equal(cue(s).phase, 'warning');
    assert.equal(cue(s).optional, true);
    assert.equal(s.boss.parryWindow, null);
    const frames = Math.round(w.duration * 60);
    for (let n=1; n<frames; n++) {
      tick(s, { up: true, parryPressed: n === 1 });
      assert.equal(s.boss.activePattern, null);
      assert.equal(s.boss.x, w.x);
      assert.equal(s.boss.y, w.y);
      assert.equal(s.enemyProjectiles.length, 0);
    }
    tick(s);
    assert.deepEqual(s.enemyProjectiles.map(p=>p.angle), rageAngles(w));
    assert.ok(s.enemyProjectiles.every(p=>p.kind==='bossRage' && p.damage===10+stage*3));
    assert.equal(s.stats.bossParryFailures, 0);
    assert.ok(s.boss.patternCooldown > .7);
  }
});

test('no rage during exposure, parry, telegraphs or immediately after another volley', () => {
  const s = duel();
  s.boss.weakness = 1;
  s.boss.patternCooldown = 1.5;
  for (let f=0;f<58;f++) tick(s);
  assert.equal(s.boss.rageWarning, null);
  until(s,()=>!!s.boss.rageWarning);
  until(s,()=>!s.boss.rageWarning);
  s.boss.rageBurstCooldown = 0;
  until(s,()=>!!s.boss.activePattern);
  tick(s);
  assert.equal(s.boss.rageWarning, null);
  const p = s.boss.activePattern;
  assert.equal(cue(s).life,p.nextFireIn);
  assert.equal(cue(s).step[0],1);
});

test('rage can be parried on blue at full speed, with a 100 ms buffer and a gold dash refund', () => {
  for(const [time,perfect] of [[.6,false],[.42,false],[.22,true]]) {
    const s = duel();
    tick(s);
    s.player.dashCooldown = 4;
    until(s,()=>s.boss.rageWarning.life<=time);
    const now = s.time;
    tick(s,{parryPressed:true});
    assert.ok(Math.abs(s.time - now - 1/60)<1e-6);
    until(s,()=>!s.boss.rageWarning);
    assert.equal(s.stats.rageCounters,1);
    assert.equal(s.stats.perfectParries,+perfect);
    assert.equal(s.player.dashCooldown===0,perfect);
    assert.equal(s.boss.weakness,perfect?2.1:1.15);
    assert.equal(s.boss.damageMultiplier,2);
    assert.equal(s.enemyProjectiles.length,0);
    assert.equal(cue(s).phase,'open');
    const event = drainSwarmEvents(s).find(e=>e.type==='bossRageCounter');
    assert.equal(event.perfect,perfect);
  }
});

function lattice() {
  const s = duel(1,'glass-dune');
  s.boss.hp = .8*s.boss.maxHp;
  tick(s);
  return s;
}
test('an early press belongs only to the final 100 ms of a parryable attack', () => {
  for(const timing of [.2, .09]) {
    const s=lattice();
    until(s,()=>s.boss.activePattern.life<=timing);
    tick(s,{parryPressed:true});
    until(s,()=>!!s.boss.parryWindow);
    tick(s);
    assert.equal(s.stats.bossParries,timing<.1?1:0);
  }
});

test('late Shift extends standard relief, a late dash only escapes and consumes its cooldown', () => {
  for(const key of ['parryPressed','dashPressed']) {
    const s=lattice();
    until(s,()=>!!s.boss.parryWindow);
    until(s,()=>s.boss.parryWindow.life<.24);
    assert.equal(cue(s).phase,'perfect');
    const hp=s.player.hp;
    tick(s,{[key]:true});
    assert.equal(s.player.hp,hp);
    assert.equal(s.boss.parryWindow,null);
    assert.equal(s.stats.bossParryFailures,0);
    assert.equal(s.stats.perfectParries,+(key==='parryPressed'));
    assert.equal(s.stats.parryEscapes,+(key==='dashPressed'));
    if(key==='dashPressed') {
      assert.ok(s.player.dashCooldown>0);
      assert.equal(s.boss.weakness,0);
    } else assert.ok(s.boss.weakness>2.5);
  }
});

test('a ranged contact warning precedes impact and precise dashes end at the rim', () => {
  const s=duel(1);
  s.boss.patternCooldown=4;
  s.player.x=s.boss.x-s.boss.radius-s.player.radius-8;
  assert.equal(cue(s).phase,'contact');
  tick(s,{dashPressed:true,right:true});
  assert.equal(s.stats.perfectDodges,1);
  assert.equal(s.player.dashTimer,0);
  assert.ok(Math.hypot(s.player.x-s.boss.x,s.player.y-s.boss.y)>s.boss.radius+s.player.radius);
  assert.ok(s.boss.contactCooldown>0);
});

test('outer bosses leave their signature attack intact and open just one distinct defusal', () => {
  for (const [index,regionId] of ['neon-foundry','storm-spire','gene-vault'].entries()) {
    const s=duel(2,regionId);
    Object.assign(s.boss,{rageBurstCooldown:90,bombSequenceTier:0,hp:s.boss.maxHp*.5});
    tick(s);
    const p=s.boss.activePattern;
    assert.ok(p);
    s.boss.hp=s.boss.maxHp*.45;
    tick(s);
    assert.equal(s.boss.activePattern,p);
    until(s,()=>!!s.boss.bombSequence,400);
    const seq=s.boss.bombSequence;
    assert.equal(seq.bombs.length,index+2);
    until(s,()=>seq.phase==='armed');
    for(const b of seq.bombs)tick(s,{bossMechanicClickX:b.x,bossMechanicClickY:b.y});
    assert.equal(s.boss.bombSequence,null);
    assert.equal(s.boss.exposureDuration,2.4);
    s.boss.hp=s.boss.maxHp*.1;
    for(let i=0;i<180;i++)tick(s);
    assert.equal(s.boss.bombSequence,null);
  }
});

test('a bomb takeover cancels a warning and removes any queued counter', () => {
  const s = duel(2,'glass-dune');
  tick(s);
  until(s,()=>s.boss.rageWarning.life<=.6);
  tick(s,{parryPressed:true});
  s.boss.hp=.54*s.boss.maxHp;
  s.boss.bombSequenceTier=0;
  tick(s);
  assert.equal(s.boss.bombSequence.phase,'siren');
  assert.equal(s.boss.rageWarning,null);
  assert.equal(bossCue(s.boss,s.player),null);
  assert.equal(s.stats.rageCounters,0);
});
