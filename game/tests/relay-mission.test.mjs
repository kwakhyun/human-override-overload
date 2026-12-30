import assert from 'node:assert/strict';
import test from 'node:test';
import { createSwarmInput, createSwarmState, stepSwarm } from '../src/swarm/engine.js';
import { getTerminalHud, stepTerminalObjective } from '../src/swarm/terminalObjectives.js';
import { stepRelayMission } from '../src/swarm/relayMission.js';
import { stepTerrainInteractions } from '../src/swarm/terrainInteractions.js';

const point = (n, x = 0, y = 0) => ({ x: n.x + x, y: n.y + y });
const move = (p, n, dx, dy) => Object.assign(p, point(n, dx, dy));
const jammer = (n, id, x = 80) => ({ ...point(n, x), id, radius: 20, dead: false, spawnDelay: 0 });
function fixture(index = 0) {
  const s = createSwarmState({ regionId: 'eclipse-relay', expedition: true, random: () => .5 });
  s.enemies = [];
  const m = s.expedition.mission, n = m.nodes[index], p = s.player;
  move(p, n);
  return { s, m, n, p };
}
function tick(s, frames = 1) {
  for (let i = 0; i < frames; i++) {
    s.time += 1 / 60;
    stepTerminalObjective(s, 1 / 60, () => {});
    stepTerrainInteractions(s, 1 / 60, () => {}, () => {});
  }
}

test('seven preserves the chosen route, exact unblocked clocks and exactly three milestones', () => {
  const { s, m, p } = fixture();
  for (const n of [m.nodes[1], m.nodes[0], m.nodes[2]]) {
    move(p, n);
    tick(s, 599);
    assert.equal(n.complete, false);
    tick(s);
    assert.equal(n.charge, 10);
    assert.equal(n.complete, true);
    tick(s, 15);
  }
  assert.deepEqual(m.milestones, ['동부 중계기 확보', '서부 중계기 확보', '남부 중계기 확보']);
  assert.equal(m.progress, .75);
  assert.equal(m.channel, 0);
  assert.equal(m.relay.focusId, 'hub');
  move(p, m.hub);
  tick(s, 839);
  assert.equal(m.complete, false);
  tick(s);
  assert.equal(m.channel, 14);
  assert.equal(m.complete, true);
  assert.equal(m.progress, 1);
  assert.equal(m.hazards.length, 0);
  assert.equal(m.milestones.length, 3);
});

test('bounded contest identifies live jammers only and preserves all earned charge on retreat', () => {
  const { s, m, n, p } = fixture();
  tick(s, 30);
  const earned = n.charge;
  s.enemies = [jammer(n, 1, 184), jammer(n, 2, 185), { ...jammer(n, 3), spawnDelay: .1 },
    { ...jammer(n, 4), dead: true }, jammer(m.nodes[1], 5)];
  tick(s, 20);
  assert.deepEqual(m.relay.jammerIds, [1]);
  assert.equal(n.blocked, true);
  assert.equal(m.nodes[1].jammerCount, 1);
  assert.equal(getTerminalHud(s).jammers, 1);
  assert.equal(m.tactical.tone, 'danger');
  assert.equal(n.charge, earned);
  move(p, n, n.radius + 1);
  tick(s, 30);
  assert.equal(n.charge, earned);
  assert.equal(m.relay.inside, false);
  assert.equal(n.tuning.value, 0);
  assert.equal(m.tactical.label, '벗어나도 진행 유지');
  move(p, n, n.radius);
  s.enemies[0].dead = true;
  tick(s);
  assert.ok(n.charge > earned);
});

test('west requires a continuous center hold, refreshes dash once and consumes a real terrain pulse', () => {
  const { s, m, n, p } = fixture();
  const input = createSwarmInput();
  p.dashCooldown = 5;
  const advance = frames => { for (let i = 0; i < frames; i++) stepSwarm(s, input, 1 / 60); };
  advance(45);
  move(p, n, n.tuning.spots[0].radius + 1);
  advance(1);
  move(p, n);
  advance(65);
  assert.equal(n.tuning.armed, false);
  assert.ok(p.dashCooldown > 0);
  advance(1);
  assert.equal(p.dashCooldown, 0);
  assert.equal(n.tuning.armed, true);
  assert.equal(m.relay.shield, 0);
  input.dashPressed = true;
  input.moveX = 1;
  advance(1);
  input.dashPressed = false;
  advance(1);
  assert.equal(m.relay.shield, 3.2);
  assert.equal(n.tuning.spent, true);
  assert.deepEqual(s.events.filter(e => e.type === 'missionSignal').map(e => e.kind), ['tuning', 'isolation']);
  assert.equal(m.signals.length, 0);
  assert.equal(m.relay.tunedCount, 1);
  assert.equal(m.relay.isolatedCount, 1);
  assert.equal(s.events.filter(e => e.type === 'terrainTactic' && e.kind === 'relay').length, 1);
  assert.deepEqual(m.milestones, []);
});

test('east measures travel around the rim in both directions, without counting radial dashes or re-entry', () => {
  for (const sign of [-1, 1]) {
    const { s, n, p } = fixture(1);
    move(p, n, 100);
    tick(s);
    move(p, n, 141);
    tick(s);
    move(p, n, 170);
    tick(s);
    move(p, n, -100);
    tick(s);
    assert.equal(n.tuning.value, 0);
    for (let i = 1; i <= 33; i++) {
      const angle = Math.PI + sign * i * .04;
      move(p, n, 100 * Math.cos(angle), 100 * Math.sin(angle));
      tick(s);
    }
    assert.equal(n.tuning.armed, true);
  }
});

test('south accepts either pad first, remembers it across retreat and never pays a second time', () => {
  for (const first of [0, 1]) {
    const { s, m, n, p } = fixture(2);
    tick(s);
    const spots = n.tuning.spots;
    move(p, spots[first]);
    tick(s, 20);
    assert.equal(n.tuning.value, .5);
    move(p, n, 200);
    tick(s);
    move(p, spots[1 - first]);
    tick(s);
    assert.equal(n.tuning.armed, true);
    p.dashTimer = .1;
    tick(s, 2);
    p.dashTimer = 0;
    tick(s, 240);
    assert.equal(m.relay.shield, 0);
    assert.deepEqual(m.signals.map(e => e.kind), ['tuning', 'isolation']);
    assert.equal(m.relay.tunedCount, 1);
    assert.equal(m.relay.isolatedCount, 1);
    assert.equal(n.tuning.armed, false);
  }
});

test('a normal discharge suppresses interference once but never advances outside the circle', () => {
  const { s, m, n, p } = fixture(1);
  s.enemies = [jammer(n, 1)];
  p.dashTimer = .1;
  tick(s);
  p.dashTimer = 0;
  assert.equal(n.charge, 0);
  tick(s);
  assert.equal(m.relay.shield, 1.2);
  assert.equal(m.relay.tunedCount, 0);
  assert.equal(m.relay.isolatedCount, 0);
  assert.equal(n.blocked, false);
  const earned = n.charge;
  move(p, n, 200);
  tick(s, 30);
  assert.equal(n.charge, earned);
  move(p, n);
  tick(s, 90);
  assert.ok(n.charge > earned && n.charge <= 1.2);
  assert.equal(m.relay.shield, 0);
  assert.equal(m.relay.blocked, true);
  const paused = n.charge;
  p.dashTimer = .1;
  tick(s, 6);
  assert.equal(n.charge, paused);
});

test('the central broadcast follows three directional pads, preserving progress under a smaller jam radius', () => {
  const { s, m, p } = fixture();
  m.nodes.forEach(n => { n.complete = true; n.charge = 10; });
  move(p, m.hub);
  s.enemies = [jammer(m.hub, 1, 160), jammer(m.hub, 2, 159)];
  tick(s);
  assert.deepEqual(m.relay.jammerIds, [2]);
  assert.equal(m.channel, 0);
  s.enemies = [];
  const t = m.hub.tuning;
  for (let i = 0; i < 3; i++) {
    assert.equal(t.stage, i);
    const spot = t.spots[i];
    assert.ok(Math.hypot(spot.x - m.hub.x, spot.y - m.hub.y) + spot.radius <= m.hub.radius);
    move(p, spot);
    tick(s, 33);
    assert.equal(t.armed, true);
    tick(s, 247);
  }
  assert.equal(m.channel, 14);
  assert.equal(m.signals.filter(e => e.kind === 'tuning').length, 3);
  assert.equal(m.relay.tunedCount, 3);
  assert.equal(m.relay.isolatedCount, 0);
  assert.equal(m.milestones.length, 0);
});

test('an active guardian suspends both capture and terrain discharge, and stale pulses cannot leak through', () => {
  const { s, m, n, p } = fixture();
  tick(s, 66);
  const progress = m.progress, elapsed = m.elapsed;
  s.expedition.midBoss = { spawned: true, defeated: false };
  p.dashTimer = .1;
  tick(s, 60);
  stepRelayMission(s, m, .05);
  assert.equal(m.progress, progress);
  assert.equal(m.elapsed, elapsed);
  assert.equal(s.terrain.tactics.relayReady, 0);
  s.terrain.tactics.marker = n;
  s.terrain.tactics.relayReady = s.time + 6;
  p.dashTimer = 0;
  s.expedition.midBoss.defeated = true;
  tick(s);
  assert.equal(m.relay.shield, 0);
  assert.equal(n.tuning.armed, true);
  assert.ok(m.progress > progress);
  assert.equal(m.relay.tunedCount, 1);
  assert.equal(m.relay.isolatedCount, 0);
});

test('the three Helios drills teach shelter, sweep and crossfire without introducing a damaging attack', () => {
  const { s, m, p } = fixture();
  const lessons = [
    ['eclipseShelter', /피난/, /중앙/],
    ['solarSweep', /회전 광선/, /가장자리/],
    ['relayCrossfire', /교차 포격/, /좌우/],
  ];
  for (const [index, n] of m.nodes.entries()) {
    move(p, n);
    tick(s);
    const [pattern, title, action] = lessons[index];
    assert.equal(n.tuning.pattern, pattern);
    assert.match(m.tactical.label, title);
    assert.match(m.tactical.detail, action);
    assert.ok(m.tactical.label.length + m.tactical.detail.length <= 24);
  }
  move(p, m.nodes[2].tuning.spots[0]);
  tick(s);
  assert.match(m.tactical.detail, /반대쪽/);
  assert.equal(m.hazards.length, 0);
  assert.equal(s.enemyProjectiles.length, 0);
  assert.equal(m.relay.tunedCount, 0);
});

test('a hub forecast names the precise next spot and freezes while interference or retreat holds the clock', () => {
  const { s, m, p } = fixture();
  m.nodes.forEach(n => { n.complete = true; n.charge = 10; });
  move(p, m.hub);
  tick(s, 183);
  const t = m.hub.tuning;
  assert.equal(t.pattern, 'eclipseShelter');
  assert.equal(t.preview, null);
  tick(s);
  assert.equal(t.preview, t.spots[1]);
  assert.match(m.tactical.label, /동부 전환 1.6초/);
  const remaining = t.remaining;
  s.enemies = [jammer(m.hub, 1)];
  tick(s, 80);
  assert.equal(t.remaining, remaining);
  assert.equal(m.tactical.tone, 'danger');
  s.enemies = [];
  move(p, m.hub, m.hub.radius + 1);
  tick(s, 100);
  assert.equal(t.remaining, remaining);
  assert.equal(m.tactical.label, '벗어나도 진행 유지');
  move(p, m.hub);
  tick(s, 95);
  assert.equal(t.stage, 0);
  assert.ok(t.previewProgress > .98 && t.previewProgress < 1);
  assert.match(m.tactical.label, /0\.1초/);
  tick(s);
  assert.equal(t.stage, 1);
  assert.equal(t.pattern, 'solarSweep');
  assert.equal(t.preview, null);
  tick(s, 184);
  assert.equal(t.preview, t.spots[2]);
  assert.match(m.tactical.label, /남부 전환/);
  tick(s, 96);
  assert.equal(t.pattern, 'relayCrossfire');
  tick(s, 279);
  assert.equal(t.preview, null);
  assert.equal(m.complete, false);
  tick(s);
  assert.equal(m.complete, true);
  assert.equal(m.channel, 14);
  assert.equal(m.relay.tunedCount, 0);
  assert.equal(m.relay.isolatedCount, 0);
});
