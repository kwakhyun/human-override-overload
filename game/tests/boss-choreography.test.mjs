import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSwarmState, drainSwarmEvents, REGION_BOSS_PATTERNS, stepSwarm,
} from '../src/swarm/engine.js';
import { gapAngles, isRingGap, targetTimeLeft } from '../src/swarm/bossChoreography.js';

const dt = 1 / 60;
const regions = ['wrong-engine-core', 'glass-dune', 'abyssal-archive', 'neon-foundry', 'storm-spire', 'gene-vault'];
const allPatterns = regions.flatMap(region => REGION_BOSS_PATTERNS[region].map(type => [region, type]));

function battle(regionId, type, stage = 1, cycle = 0) {
  const state = createSwarmState({ regionId, expedition: true, random: () => 0.5 });
  state.phase = 'boss';
  state.expedition.bossRoom = true;
  state.enemies.length = 0;
  Object.assign(state.player, { x: 770, y: 540, invulnerability: 0 });
  for (const key of Object.keys(state.player.fireTimers)) state.player.fireTimers[key] = 99;
  const list = REGION_BOSS_PATTERNS[regionId];
  assert.ok(list.includes(type));
  Object.assign(state.boss, {
    x: 1110, y: 540, active: true, stage, radius: 90 + 20 * stage,
    patternIndex: list.indexOf(type) + list.length * cycle,
    patternCooldown: 0, rageBurstCooldown: 99, bombSequenceTier: 3,
  });
  drainSwarmEvents(state);
  return state;
}

function advance(state, frames, input = {}) {
  for (let i = 0; i < frames; i++) stepSwarm(state, input, dt);
}

function deploy(...args) {
  const state = battle(...args);
  advance(state, 1);
  return state;
}

function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, a + ' should equal ' + b);
}

function untilFire(state) {
  const pattern = state.boss.activePattern;
  for (let i = 0; i < 120 && !pattern.fired; i++) advance(state, 1);
  assert.ok(pattern.fired);
  return pattern;
}

test('each phase of every regional attack advertises its duration, freezes its aim and cannot hit early', () => {
  for (const [region, type] of allPatterns) {
    for (const stage of [1, 2, 3]) {
      const state = deploy(region, type, stage);
      const p = state.boss.activePattern;
      const event = drainSwarmEvents(state).find(e => e.type === 'bossPatternTelegraph');
      assert.equal(event.pattern, type);
      assert.equal(event.duration, p.maxLife);
      assert.equal(event.advice, p.advice);
      assert.match(event.advice, /[가-힣]/);
      assert.equal(p.geometry.kind, ['charge', 'multiCharge'].includes(type) ? 'capsule' : type);
      const original = structuredClone(p.geometry);
      advance(state, Math.ceil(p.life / dt - 1e-6) - 1, { down: true });
      assert.equal(state.player.hp, state.player.maxHp);
      assert.equal(state.enemyProjectiles.length, 0);
      assert.equal(p.phase, 'warning');
      assert.deepEqual(p.geometry, original);
    }
  }
});

test('each radial preview maps one-to-one to actual projectile directions, speeds, radii and safe apertures', () => {
  for (const region of ['wrong-engine-core', 'gene-vault']) {
    for (const stage of [1, 2, 3]) {
      const state = deploy(region, 'radial', stage);
      const { geometry } = untilFire(state);
      const shots = state.enemyProjectiles.filter(shot => shot.kind === 'bossRadial');
      assert.equal(shots.length, geometry.rays.length);
      assert.ok(shots.length >= 20);
      assert.equal(gapAngles(geometry).length, region === 'gene-vault' ? 2 : 1);
      shots.forEach((shot, i) => {
        const ray = geometry.rays[i];
        close(shot.px, geometry.centerX);
        close(shot.py, geometry.centerY);
        close(shot.vx, ray.speed * Math.cos(ray.angle));
        close(shot.vy, ray.speed * Math.sin(ray.angle));
        assert.equal(shot.radius, ray.radius);
        assert.equal(isRingGap(geometry, shot.x, shot.y), false);
        for (const axis of gapAngles(geometry)) {
          const separation = Math.acos(Math.cos(ray.angle - axis)) - geometry.gapHalfAngle;
          const clearance = Math.sin(Math.min(Math.PI / 2, separation)) * (state.boss.radius + state.player.radius);
          assert.ok(clearance > state.player.radius + ray.radius, 'finite projectile radius must clear the safe wedge');
        }
      });
      assert.ok(state.boss.patternCooldown > 0.6);
    }
  }
});

test('after a 333 ms reaction delay, normal movement alone reaches the advertised safe lanes in every phase', () => {
  for (const [region, type] of allPatterns) {
    if (!['rings', 'undertow', 'depthCollapse', 'radial'].includes(type)) continue;
    for (const stage of [1, 2, 3]) {
      const state = deploy(region, type, stage);
      const p = state.boss.activePattern;
      const g = p.geometry;
      const x = g.centerX + 350 * Math.cos(g.gapAngle);
      const y = g.centerY + 350 * Math.sin(g.gapAngle);
      assert.equal(isRingGap(g, state.player.x, state.player.y), false);
      advance(state, 20);
      const frames = Math.ceil((p.maxLife + (p.activeLife ?? 1.6)) / dt) + 1;
      for (let i = 20; i < frames; i++) {
        const dx = x - state.player.x, dy = y - state.player.y;
        const d = Math.hypot(dx, dy);
        stepSwarm(state, d > 6 ? { moveX: dx / d, moveY: dy / d } : {}, dt);
      }
      assert.equal(isRingGap(g, state.player.x, state.player.y), true);
      assert.equal(state.player.hp, state.player.maxHp, [region, type, stage].join(' '));
      if (type !== 'radial') assert.equal(state.stats.bossPatternsDodged, 1);
    }
  }
});

test('collapsing bands stay equally separated, retire at the core and pull only outside the two safe lanes', () => {
  for (const gap of [null, 0, 1]) {
    const state = deploy('gene-vault', 'undertow', 3);
    const { geometry: g } = state.boss.activePattern;
    const angle = gap === null ? g.gapAngle + Math.PI / 2 : gapAngles(g)[gap];
    state.player.x = g.centerX + Math.cos(angle) * 370;
    state.player.y = g.centerY + Math.sin(angle) * 370;
    const p = untilFire(state);
    let retired = false;
    for (let i = 0; i < 240 && state.boss.activePattern; i++) {
      advance(state, 1);
      retired ||= g.radii.includes(-1);
      const visible = g.radii.filter(r => r > 0);
      for (let j = 1; j < visible.length; j++) close(visible[j] - visible[j - 1], g.spacing);
    }
    assert.ok(retired && p.life <= 0);
    const distance = Math.hypot(g.centerX - state.player.x, g.centerY - state.player.y);
    if (gap === null) {
      assert.ok(distance < 360 && distance > state.boss.radius + state.player.radius);
      assert.ok(p.hitRings.size > 0);
    } else {
      close(distance, 370);
      assert.equal(p.hitRings.size, 0);
    }
  }
});

test('Archive Echo replays actual turns in reverse with no duplicated targets at stops', () => {
  const state = battle('abyssal-archive', 'archiveEcho');
  state.boss.patternCooldown = 2;
  const track = [];
  for (let i = 0; i < 121; i++) {
    const input = i < 48 ? { up: true } : i < 96 ? { right: true } : { down: true };
    stepSwarm(state, input, dt);
    track.push([state.player.x, state.player.y]);
  }
  const { targets } = state.boss.activePattern;
  assert.ok(targets.length >= 4);
  let previous = track.length;
  for (const target of targets) {
    const position = track.findIndex(([x, y]) => x === target.x && y === target.y);
    assert.ok(position >= 0 && position < previous);
    previous = position;
  }
  const stationary = battle('abyssal-archive', 'archiveEcho');
  stationary.boss.patternCooldown = 2;
  advance(stationary, 121);
  assert.equal(stationary.boss.activePattern.targets.length, 1);
});

test('salvos preserve numbering and detonate on the advertised frame, including time zero', () => {
  for (const [region, type] of allPatterns) {
    if (!['bombs', 'mirrorShards', 'solarFlare', 'archiveEcho'].includes(type)) continue;
    const state = deploy(region, type, 3);
    const p = state.boss.activePattern;
    const { targets } = p;
    assert.equal(targets, p.geometry.targets);
    assert.equal(targets[0].delay, 0);
    for (let i = 0; i < targets.length; i++) {
      if (i) assert.ok(targets[i - 1].delay < targets[i].delay);
      close(targetTimeLeft(p, targets[i]), p.life + targets[i].delay);
    }
    untilFire(state);
    assert.equal(targets[0].detonated, true);
    for (let i = 0; i < 180 && state.boss.activePattern; i++) {
      for (const target of targets) {
        assert.equal(target.detonated, target.delay <= i * dt + 1e-8);
        close(targetTimeLeft(p, target), Math.max(0, target.delay - i * dt));
      }
      advance(state, 1);
    }
    assert.ok(targets.every(t => t.detonated));
  }
});

test('Foundry presses alternate their axes, while Glass Dune and Storm Spire keep distinct beam geometry', () => {
  for (const type of ['solarFlare', 'bombs']) {
    const first = deploy('neon-foundry', type, 1).boss.activePattern;
    const second = deploy('neon-foundry', type, 2).boss.activePattern;
    const vertical = p => p.targets.every(t => Math.abs(t.x - p.x) < 1e-7);
    assert.notEqual(vertical(first), vertical(second));
    assert.equal(vertical(first), type === 'solarFlare');
  }
  assert.equal(deploy('glass-dune', 'prismLattice').boss.activePattern.geometry.laneCount, 2);
  assert.equal(deploy('storm-spire', 'prismLattice').boss.activePattern.geometry.laneCount, 3);
  for (const outside of [true, false]) {
    const state = deploy('glass-dune', 'refractionSweep');
    const p = state.boss.activePattern;
    const lane = p.geometry.lanes[1];
    const distance = lane.collisionHalfWidth + (outside ? 0.1 : -0.1);
    state.player.x = p.x - Math.sin(lane.angle) * distance;
    state.player.y = p.y + Math.cos(lane.angle) * distance;
    untilFire(state);
    assert.equal(p.hit, !outside);
    assert.ok(state.boss.patternCooldown > 0.6);
  }
});

test('spiral direction alternates each cycle, preserves a dodge sector, and never drifts from its warning origin', () => {
  for (const region of ['abyssal-archive', 'storm-spire']) {
    for (const stage of [1, 2, 3]) {
      const state = deploy(region, 'memorySpiral', stage);
      const p = state.boss.activePattern, g = p.geometry;
      const repeat = deploy(region, 'memorySpiral', stage, 1).boss.activePattern;
      close(g.rotations, -repeat.geometry.rotations);
      const step = Math.PI * 2 / g.armCount;
      const safe = g.baseAngle + (Math.sign(g.rotations) * step + g.rotations * 2 * Math.PI) / 2;
      state.player.x = g.centerX + 430 * Math.cos(safe);
      state.player.y = g.centerY + 430 * Math.sin(safe);
      untilFire(state);
      close(p.angle, g.baseAngle);
      advance(state, Math.ceil(p.activeLife / dt));
      close(state.boss.x, g.centerX);
      close(state.boss.y, g.centerY);
      assert.equal(p.hit, false);
      close(p.angle, g.baseAngle + g.rotations * Math.PI * 2);
    }
  }
});
