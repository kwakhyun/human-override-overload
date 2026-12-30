import assert from 'node:assert/strict';
import test from 'node:test';
import { TERMINAL_PATTERNS } from '../src/game/content/terminalCampaign.js';
import { beginTerminalBossPattern, stepTerminalBossPattern, terminalZoneTime } from '../src/swarm/terminalBossPatterns.js';
import { terminalShapeHits } from '../src/swarm/terminalObjectives.js';
import { clearPressedInput, createSwarmState, drainSwarmEvents, enterBossRoom, stepSwarm } from '../src/swarm/engine.js';
import { launchFor, newPilot, selectReward, steer } from '../scripts/balance-pilot.mjs';

const events = () => {
  const list = [];
  return { list, emit: (type, data) => list.push({ type, ...data }) };
};

function encounter(type, stage = 1, player = {}, history = []) {
  const s = {
    player: { x: 760, y: 540, radius: 15, ...player },
    boss: { x: 1350, y: 540, radius: stage * 20 + 90, patterns: [type], stage, patternIndex: 0, terminalHistory: history },
    stats: { bossPatternsHit: 0, bossPatternsDodged: 0 },
    events: events(),
  };
  beginTerminalBossPattern(s, s.events.emit);
  return s;
}

function tick(s, dt = 1 / 60) {
  stepTerminalBossPattern(s, dt, () => true, s.events.emit);
}

function finish(s, inspect = () => {}) {
  for (let frame = 0; frame < 1200 && s.boss.activePattern; frame++) {
    inspect(s.boss.activePattern);
    tick(s);
  }
  assert.equal(s.boss.activePattern, null);
}

test('the same warning interval opens and closes hitboxes and visual telegraphs', () => {
  const z = { start: 1.35, warning: 1.95, duration: .68 };
  const fire = z.start + z.warning;
  assert.equal(terminalZoneTime(z, z.start - .001), null);
  assert.equal(terminalZoneTime(z, z.start).charge, 0);
  assert.equal(terminalZoneTime(z, fire - .001).active, false);
  assert.equal(terminalZoneTime(z, fire).active, true);
  assert.equal(terminalZoneTime(z, fire + z.duration), null);

  const s = encounter('railBarrage');
  const p = s.boss.activePattern;
  assert.equal(p.nextFireIn, p.zones[0].warning);
  tick(s, p.nextFireIn - .01);
  assert.equal(s.stats.bossPatternsHit, 0);
  tick(s, .011);
  assert.equal(s.stats.bossPatternsHit, 1);
  assert.equal(p.phase, 'active');
  assert.ok(p.nextFireIn > 0);
});

test('all three relay attacks preserve a real sword-range breach, with one reward per unbroken hold', () => {
  for (const type of new Set(TERMINAL_PATTERNS['eclipse-relay'])) for (const stage of [1, 2, 3]) {
    const s = encounter(type, stage);
    const p = s.boss.activePattern;
    const c = p.counter;
    const dist = Math.hypot(s.boss.x - c.x, s.boss.y - c.y);
    assert.ok(dist > s.boss.radius + s.player.radius && dist < 300);
    Object.assign(s.player, { x: c.x, y: c.y });
    tick(s, p.nextFireIn);
    assert.equal(c.hold, 0, 'warning time must not count');
    finish(s, pattern => {
      for (const z of pattern.zones) {
        if (!terminalZoneTime(z, pattern.elapsed)?.active) continue;
        // Check the entire painted circle, including both moving sweep caps.
        assert.equal(terminalShapeHits(z.shape, c), false, type);
      }
    });
    assert.equal(c.secured, true);
    assert.equal(s.stats.bossPatternsHit, 0);
    assert.equal(s.boss.weakness, 4.6);
    assert.equal(s.stats.bossBreaches, 1);
    assert.ok(s.events.list.some(e => e.text?.includes('돌파 성공')));
  }
});

test('a normal shelter, a partial breach and taking the blast have distinct outcomes', () => {
  const safe = encounter('eclipseShelter');
  const bubble = safe.boss.activePattern.zones[0].shape;
  Object.assign(safe.player, { x: bubble.x, y: bubble.y });
  finish(safe);
  assert.equal(safe.boss.weakness, 3.2);

  const partial = encounter('eclipseShelter');
  const p = partial.boss.activePattern;
  Object.assign(partial.player, { x: p.counter.x, y: p.counter.y });
  tick(partial, p.nextFireIn + .2);
  assert.ok(p.counter.hold > 0 && !p.counter.secured);
  Object.assign(partial.player, { x: bubble.x, y: bubble.y });
  finish(partial);
  assert.equal(partial.boss.weakness, 3.2);

  const hit = encounter('eclipseShelter');
  finish(hit);
  assert.equal(hit.stats.bossPatternsHit, 1);
  assert.equal(hit.boss.weakness, 1.8);
});

test('rail one opens only after the hitbox ends and stays clear for the rest of the volley', () => {
  for (const y of [180,540,900]) for (const stage of [1,2,3]) {
    const s=encounter('railBarrage',stage,{y});
    const p=s.boss.activePattern, z=p.zones[0], guide=p.railExit;
    s.player.y=guide.y+guide.away*140;
    assert.ok(s.player.y>=160 && s.player.y<=920);
    tick(s,z.warning+z.duration-.001);
    assert.equal(guide.returned,false);
    tick(s,.002);
    assert.equal(guide.returned,true);
    s.player.y=guide.y;
    finish(s);
    assert.equal(s.stats.bossPatternsHit,0);
  }
});

test('rail numbers are unique, legible beats with progressively denser volleys', () => {
  for (const y of [150, 540, 810]) for (const stage of [1, 2, 3]) {
    const s = encounter('railBarrage', stage, { y });
    const p = s.boss.activePattern;
    assert.equal(new Set(p.zones.map(z => z.shape.y)).size, stage + 2);
    assert.ok(terminalShapeHits(p.zones[0].shape, s.player));
    for (const [i, z] of p.zones.entries()) {
      assert.equal(z.order, i + 1);
      if (i) assert.ok(z.start > p.zones[i - 1].start + p.zones[i - 1].duration);
    }
    finish(s);
    assert.equal(s.events.list.filter(e => e.type === 'bossPatternFire').length, p.steps);
  }
});

test('a reversal covers all tiles, only marks damage once per wave, and leaves time to cross', () => {
  const s = encounter('verdictGrid', 3, { x: 600, y: 540 });
  const p = s.boss.activePattern;
  assert.equal(p.steps, 3);
  for (let order = 1; order < 3; order++) {
    const first = p.zones.filter(z => z.order === order);
    const next = p.zones.filter(z => z.order === order + 1);
    assert.ok(next[0].start >= first[0].start + first[0].warning + first[0].duration);
    assert.equal(new Set([...first, ...next].map(z => [z.shape.x, z.shape.y].join('/'))).size, 15);
    assert.ok(next[0].warning * 245 > 360, 'the slowest unmodified pilot can cross a full tile');
  }
  finish(s);
  assert.equal(s.events.list.filter(e => e.type === 'bossPatternFire').length, 3);
  assert.equal(s.stats.bossPatternsHit, 2);
  const seam = encounter('verdictGrid', 3, { x: 420, y: 375 });
  finish(seam);
  assert.equal(seam.stats.bossPatternsHit, 0);
});

test('memory replay reverses in phase three and never stacks stationary duplicates', () => {
  const trail = [{ x: 300, y: 400 }, { x: 300, y: 400 }, { x: 550, y: 540 }];
  const first = encounter('memoryReplay', 1, {}, trail).boss.activePattern;
  const last = encounter('memoryReplay', 3, {}, trail).boss.activePattern;
  const markers = p => p.zones.filter(z => z.shape.kind === 'circle' && !z.shape.seal).map(z => z.shape.x);
  assert.deepEqual(markers(first), [300, 550, 760]);
  assert.deepEqual(markers(last), [760, 550, 300]);
  assert.equal(last.zones.filter(z => z.shape.kind === 'line').length, 2);
  assert.equal(first.zones.filter(z => z.shape.kind === 'line').length, 0);
});

test('defeat review keeps the most damaging multi-hit cast, excluding shielded hits', () => {
  const trail = [660, 860, 660, 860].map(x => ({ x, y: 540 }));
  const s = encounter('memoryReplay', 1, { hp: 500 }, trail);
  let hits = 0;
  const apply = amount => {
    if (hits++ > 0) s.player.hp = Math.max(0, s.player.hp - amount);
    return true;
  };
  for (let i = 0; i < 400 && s.boss.activePattern; i++) stepTerminalBossPattern(s, 1 / 60, apply, s.events.emit);
  assert.equal(hits, 5);
  assert.deepEqual(s.stats.worstSequence, { type: 'memoryReplay', label: '경로 재판', hits: 4, loss: 360 });
  s.boss.patterns = ['throneCollapse'];
  beginTerminalBossPattern(s, s.events.emit);
  s.player.x = 50;
  for (let i = 0; i < 500 && s.boss.activePattern; i++) stepTerminalBossPattern(s, 1 / 60, apply, s.events.emit);
  assert.equal(hits, 7);
  assert.equal(s.stats.worstSequence.type, 'memoryReplay');
});

test('the last memory seal gives time to reposition and never chases a moving pilot', () => {
  const s = encounter('memoryReplay', 2);
  const p = s.boss.activePattern, seal = p.zones.at(-1);
  const lastReplay = p.zones.at(-2);
  assert.ok(seal.start >= lastReplay.start + lastReplay.warning + lastReplay.duration + .4);
  assert.equal(seal.warning, 2.5);
  Object.assign(s.player, { x: 1040, y: 720 });
  while (p.elapsed < seal.start) tick(s);
  assert.equal(seal.shape.x, 1040);
  assert.equal(seal.shape.y, 720);
  Object.assign(s.player, { x: 1080, y: 410 });
  finish(s);
  assert.equal(seal.shape.x, 1040);
  assert.equal(seal.shape.y, 720);
  assert.equal(s.stats.bossPatternsHit, 0);
});

test('throne shelters and movement between them stay outside boss contact', () => {
  for (const x of [300, 835, 1152, 1600]) for (const stage of [1, 2, 3]) {
    const s = encounter('throneCollapse', stage, { x });
    const p = s.boss.activePattern;
    for (const [i, z] of p.zones.entries()) {
      const a = z.shape, b = p.zones[i - 1]?.shape;
      assert.ok(a.x + a.radius < s.boss.x - s.boss.radius);
      if (b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 245 * z.warning);
    }
  }
});

test('ring edges, rounded beam caps and grid corners use the pilot hull radius', () => {
  const ring = { kind: 'ring', x: 0, y: 0, radius: 200, width: 60, gap: 0, gapWidth: .6 };
  const atAngle = a => ({ x: 200 * Math.cos(a), y: 200 * Math.sin(a), radius: 15 });
  assert.equal(terminalShapeHits(ring, atAngle(.57)), true);
  assert.equal(terminalShapeHits(ring, atAngle(-.49)), false);
  const rect = { kind: 'rect', x: 0, y: 0, w: 100, h: 100 };
  assert.equal(terminalShapeHits(rect, { x: 64, y: 64, radius: 15 }), false);
  assert.equal(terminalShapeHits(rect, { x: 59, y: 59, radius: 15 }), true);
  const line = { kind: 'line', x: 0, y: 0, x2: 100, y2: 0, width: 40 };
  assert.equal(terminalShapeHits(line, { x: 135, y: 0, radius: 15 }), true);
  assert.equal(terminalShapeHits(line, { x: 136, y: 0, radius: 15 }), false);
});

test('a slow-input sword pilot can breach Helio on seed 103 from mission start', () => {
  const plan = { hero: 'sword', stage: 7, seed: 103, delayed: true };
  const s = createSwarmState(launchFor(plan));
  const pilot = newPilot();
  let input, entered = false, breaches = 0, rage = null, skip = false;
  // One decision per 20 frames. Choose the small pocket instead of retreating
  // to the outer shelter. Only input, reward and room-entry APIs affect play.
  for (let frame = 0; frame < 60 * 600 && s.status === 'running'; frame++) {
    if (s.levelupPending) selectReward(s);
    if (s.expedition.awaitingBossEntry) entered = enterBossRoom(s);
    if (frame % 20 === 0) {
      input = steer(s, plan, pilot);
      const c = s.boss.activePattern?.counter;
      if (c) {
        const dx = c.x - s.player.x, dy = c.y - s.player.y;
        const distance = Math.hypot(dx, dy);
        input.moveX = distance > 30 ? dx / distance : 0;
        input.moveY = distance > 30 ? dy / distance : 0;
        input.dashPressed = distance > 390 && s.player.dashCooldown <= 0;
      }
      const warning = s.boss.rageWarning;
      if (warning && warning.life <= warning.parryStart) {
        if (rage !== warning) { rage = warning; skip = !skip; }
        input.parryPressed = !skip;
      }
      if (s.time % 5 < .75) input.moveX = input.moveY = 0;
      if (input.empPulsePressed || input.aegisWardPressed || input.stratosRunPressed || input.helixTempestPressed) {
        pilot.nextSkill = s.time + 1.25;
      }
    }
    stepSwarm(s, input, 1 / 60);
    clearPressedInput(input);
    for (const event of drainSwarmEvents(s)) {
      if (event.type === 'objectiveCheckpoint' && event.text?.includes('돌파 성공')) breaches++;
    }
  }
  assert.equal(s.player.mainWeaponId, 'beam-sword');
  assert.ok(entered && breaches > 0);
  assert.equal(s.stats.bossBreaches, breaches);
  assert.equal(s.status, 'victory');
});
