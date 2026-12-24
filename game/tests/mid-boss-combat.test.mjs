import assert from 'node:assert/strict';
import test from 'node:test';
import { REGION_MID_BOSS_PROFILES } from '../src/game/content/combatCatalog.js';
import {
  createSwarmInput, createSwarmState, drainSwarmEvents, stepSwarm,
} from '../src/swarm/engine.js';

const dt = 1 / 60;
const regions = Object.keys(REGION_MID_BOSS_PROFILES);

function encounter(regionId, options = {}) {
  const s = createSwarmState({ duration: 999, expedition: true, regionId, random: () => .431, ...options });
  const p = s.player;
  s.enemies.length = 0;
  s.projectiles.length = 0;
  s.levelFlow.firstDeadline = s.levelFlow.nextOfferAt = 999;
  if (s.terrain) s.terrain.active = [];
  for (const key of Object.keys(p.fireTimers)) p.fireTimers[key] = 999;
  const mission = s.expedition.mission;
  if (mission?.kind === 'relays') mission.nodes[0].complete = mission.nodes[1].complete = true;
  else if (mission?.kind === 'escort') mission.checkpoint = 3;
  else if (mission?.kind === 'keys') mission.deposited = 2;
  else s.killedEnemies = s.spawnedEnemies = Math.ceil(s.enemyBudget * s.expedition.midBoss.definition.triggerProgress);
  const input = createSwarmInput();
  const step = (frames = 1) => {
    for (let i = 0; i < frames; i++) stepSwarm(s, input, dt);
    return drainSwarmEvents(s);
  };
  const events = step();
  const enemy = s.enemies.find(e => e.isMidBoss);
  assert.ok(enemy, regionId);
  assert.ok(events.some(e => e.type === 'midBossEncounter' && e.id === enemy.midBossId && e.enemyId === enemy.id));
  assert.equal(enemy.hp, REGION_MID_BOSS_PROFILES[regionId].maxHp);
  assert.ok(Math.hypot(p.x - enemy.x, p.y - enemy.y) > 300);
  enemy.spawnDelay = enemy.specialCooldown = 0;
  enemy.x = p.x + 350;
  enemy.y = p.y;
  const fire = damage => {
    s.projectiles.push({ id: ++s.nextEntityId, kind: 'pulse', x: enemy.x, y: enemy.y,
      vx: 0, vy: 0, life: 1, age: 0, dead: false, radius: 5, damage });
    return step();
  };
  return { s, p, enemy, step, fire, input };
}

test('after a 300 ms reaction each warning has a walking escape route, even without skills', () => {
  // Player starts 350 px to the left of each guardian. Stop in the clear
  // bands on the two formations with a second attack line behind the gap.
  const directions = {
    glassCross: [1, 1], tidePool: [-1, 0], tideRing: [0, 0], umbraRing: [1, 0],
    crownSeal: [1, 0], railSweep: [0, 1, .48], umbraLance: [0, 1, .48],
    chimeraClaw: [0, 1, .39],
  };
  for (const region of regions) for (const cycle of [0, 1]) {
    const { p, enemy, step, input } = encounter(region);
    p.invulnerability = 0;
    enemy.patternIndex = cycle;
    step();
    const { type } = enemy.activePattern;
    step(18);
    const [moveX, moveY, duration = 1.8] = directions[type] || [0, 1];
    input.moveX = moveX;
    input.moveY = moveY;
    const walkingFrames = Math.round(duration / dt);
    const events = step(walkingFrames);
    input.moveX = input.moveY = 0;
    events.push(...step(130 - walkingFrames));
    assert.ok(events.some(e => e.type === 'midBossAttack' && e.pattern === type), type);
    assert.ok(!events.some(e => e.type === 'playerHit'), type);
  }
});

test('all nine guardians lock two distinct warnings and resolve the exact advertised shapes', () => {
  const ids = new Set();
  for (const region of regions) {
    const { s, p, enemy, step } = encounter(region);
    p.invulnerability = 999;
    const elapsed = s.expedition.mission?.elapsed;
    for (let cycle = 0; cycle < 2; cycle++) {
      let warning;
      for (let frame = 0; frame < 200 && !warning; frame++) warning = step().find(e => e.type === 'midBossTelegraph');
      assert.ok(warning, region);
      assert.equal(warning.id, enemy.midBossId);
      assert.ok(enemy.activePattern.nameKo && enemy.activePattern.advice);
      assert.equal(enemy.activePattern.phase, 'warning');
      assert.ok(warning.duration >= 1);
      const snapshot = structuredClone(warning.geometry);
      const { circles, rays, lanes } = snapshot;
      assert.ok(circles.length + rays.length + lanes.length > 0);
      for (const lane of lanes) assert.equal(lane.collisionHalfWidth, lane.halfWidth + p.radius);
      for (const circle of circles) {
        assert.equal(circle.collisionRadius, circle.radius + p.radius);
        assert.equal(circle.collisionInnerRadius, Math.max(0, circle.innerRadius - p.radius));
      }
      ids.add(warning.pattern);
      p.y += 40;
      assert.ok(!step(Math.floor(warning.duration / dt) - 1).some(e => e.type === 'midBossAttack'));
      const impact = step(2).find(e => e.type === 'midBossAttack');
      assert.equal(impact?.pattern, warning.pattern);
      assert.deepEqual(impact.geometry, snapshot);
      assert.equal(impact.projectiles, rays.length);
      assert.ok(impact.time - warning.time >= warning.duration - 1e-6);
      assert.ok(impact.time - warning.time <= warning.duration + dt + 1e-6);
      assert.equal(s.expedition.mission?.elapsed, elapsed);
      assert.equal(s.expedition.awaitingBossEntry, false);
    }
  }
  assert.equal(ids.size, 18);
});

test('a marker locks at acquisition and accounts for the player radius on both edges', () => {
  function impact(region, offset) {
    const { p, enemy, step } = encounter(region);
    p.invulnerability = 0;
    step();
    const circle = enemy.activePattern.geometry.circles[0];
    p.x = circle.x + offset(circle);
    p.y = circle.y;
    return step(85).find(e => e.type === 'midBossAttack').hit;
  }
  assert.equal(impact('neon-foundry', c => c.collisionRadius - 1), true);
  assert.equal(impact('neon-foundry', c => c.collisionRadius + 1), false);
  assert.equal(impact('eclipse-relay', c => c.collisionInnerRadius - 1), false);
  assert.equal(impact('eclipse-relay', c => c.collisionInnerRadius + 1), true);
});

test('the chimera sweeps its locked lane once, then leaves a counter opportunity', () => {
  for (const dodge of [true, false]) {
    const { p, enemy, step } = encounter('gene-vault');
    p.invulnerability = 0;
    step();
    const lane = enemy.activePattern.geometry.lanes[0];
    if (dodge) p.y += lane.collisionHalfWidth + 1;
    assert.ok(!step(65).some(e => e.type === 'playerHit'));
    const hits = step(45).filter(e => e.type === 'playerHit' && e.source === 'chimeraRush');
    assert.equal(hits.length, dodge ? 0 : 1);
    assert.equal(enemy.x, lane.endX);
    assert.equal(enemy.y, lane.endY);
    assert.equal(enemy.specialState, 'recover');
    assert.equal(enemy.specialDuration, 1.2);
  }
});

test('focus fire interrupts once, exposes the core, then advances the rotation', () => {
  const { p, enemy, step, fire } = encounter('storm-spire');
  step();
  fire(enemy.maxHp * .09);
  assert.ok(enemy.breakValue > .5 && enemy.breakValue < 1);
  step(38);
  const broken = fire(enemy.maxHp * .08);
  assert.equal(broken.filter(e => e.type === 'midBossBroken').length, 1);
  assert.equal(enemy.activePattern, null);
  assert.equal(enemy.specialState, 'stagger');
  assert.equal(enemy.specialDuration, 2);
  assert.equal(enemy.breakValue, 1);
  const hp = enemy.hp;
  fire(10);
  fire(10);
  assert.ok(Math.abs(hp - enemy.hp - (40 * p.overdriveDamage + enemy.maxHp * .06)) < 1e-6);
  assert.ok(!step(120).some(e => e.type === 'midBossAttack'));
  assert.equal(enemy.breakValue, 0);
  assert.ok(step(44).some(e => e.type === 'midBossTelegraph' && e.pattern === 'arcCross'));
});

test('each loadout earns one interrupt bonus for a fourth skill that lands during the same warning', () => {
  for (const [characterId, source] of [
    ['aegis','helixTempest'], ['aegis','heavenfallExecution'], ['mika','heartbeatCarnival'],
    ['vesper','deadline'], ['nox','finalDecree'], ['yuna','whaleSong'],
  ]) {
    const { s, enemy, step, input } = encounter('sovereign-throne', {
      characterId, mainWeaponId: source === 'heavenfallExecution' ? 'beam-sword' : 'pulse-rifle',
      yunaUnlocked:true, characterSkillRanks:{ [characterId]:3 },
    });
    assert.equal(s.player.characterId, characterId);
    step();
    s.aim.x=enemy.x;
    s.aim.y=enemy.y;
    input.helixTempestPressed=true;
    const events=step();
    input.helixTempestPressed=false;
    events.push(...step(59));
    assert.deepEqual(events.filter(e=>e.type==='midBossCounter').map(e=>e.ability),[source],source);
    assert.ok(enemy.breakValue>=.65,source);
  }
});

test('a miss during the warning and a skill cast too early never earn the interrupt bonus', () => {
  for (const early of [false,true]) {
    const characterId=early?'yuna':'nox';
    const { s, enemy, step, input, p }=encounter('sovereign-throne',{
      characterId, yunaUnlocked:true, characterSkillRanks:{ [characterId]:3 },
    });
    if(!early)step();
    s.aim.x=early?enemy.x:p.x-690;
    s.aim.y=p.y;
    input.helixTempestPressed=true;
    const events=step();
    input.helixTempestPressed=false;
    events.push(...step(65));
    assert.ok(events.some(e=>e.type==='manualAbilityActivated'));
    assert.ok(!events.some(e=>e.type==='midBossCounter'));
    assert.ok(enemy.breakValue<.65);
  }
});

test('an EMP disrupts one cast without repeatedly granting break progress', () => {
  const { enemy, step } = encounter('wrong-engine-core');
  step();
  enemy.disabledTimer = 2;
  step();
  const fraction = enemy.breakValue;
  assert.ok(fraction > 0 && fraction < 1);
  step(30);
  assert.equal(enemy.breakValue, fraction);
  assert.equal(enemy.disabledTimer, 0);
});

test('armour smooths opening burst, keeps accepting chip damage and rewards an ordinary recovery hit', () => {
  const { p, enemy, step, fire } = encounter('neon-foundry');
  p.invulnerability = 999;
  fire(1e9);
  assert.ok(enemy.hp > enemy.maxHp * .8);
  const hp = enemy.hp;
  fire(10);
  assert.ok(enemy.hp < hp);
  step(74);
  assert.equal(enemy.specialState, 'recover');
  const hull = enemy.hp;
  fire(100);
  fire(100);
  assert.ok(Math.abs(hull - enemy.hp - (290 * p.overdriveDamage + enemy.maxHp * .06)) < 1e-6);
});

test('midboss death cancels a pending cast, heals once and resumes the correct route without consuming a wave kill', () => {
  for (const region of regions) {
    const { s, p, enemy, step, fire } = encounter(region);
    step();
    const kills = s.killedEnemies;
    const fraction = region === 'ark-transit' ? .98 : .55;
    p.hp = p.maxHp * fraction;
    enemy.hp = 1;
    const events = fire(50);
    const defeat = events.find(e => e.type === 'midBossDefeated');
    assert.equal(defeat?.next, s.expedition.mission ? 'objective' : 'field');
    assert.equal(defeat.id, enemy.midBossId);
    assert.ok(Math.abs(defeat.healing - p.maxHp * Math.min(.1, 1 - fraction)) < 1e-6);
    assert.equal(enemy.activePattern, null);
    assert.equal(s.killedEnemies, kills);
    assert.equal(s.expedition.midBoss.defeated, true);
    assert.equal(s.expedition.awaitingBossEntry, false);
    assert.ok(!step(88).some(e => ['midBossAttack', 'midBossEncounter', 'midBossDefeated'].includes(e.type)));
  }
});
