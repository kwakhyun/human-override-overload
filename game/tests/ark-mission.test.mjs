import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState } from '../src/swarm/engine.js';
import { createTerminalObjective, stepTerminalObjective } from '../src/swarm/terminalObjectives.js';
import { stepTerrainInteractions } from '../src/swarm/terrainInteractions.js';
import { stepArkMission } from '../src/swarm/arkMission.js';

const dt = 1 / 60;
function place(p, target) { p.x = target.x; p.y = target.y; }
function world() {
  const m = createTerminalObjective('ark-transit');
  m.nextHazard = 999;
  return {
    phase: 'swarm', status: 'running', enemies: [], expedition: { mission: m },
    player: { x: 2048, y: 2048, radius: 15, dashTimer: 0 },
  };
}
function fork(s, route) {
  const m = s.expedition.mission;
  m.checkpoint = 1;
  place(m.ark, m.waypoints[0]);
  place(s.player, m.routeChoices.find(n => n.id === route));
  stepArkMission(s, m, dt);
  assert.equal(m.route, route);
  assert.equal(m.progress, .2);
  return m;
}
function incoming(m, target = m.ark, timeLeft = 2.4) {
  const h = { id: ++m.serial, elapsed: 2.4 - timeLeft, warning: 2.4, fired: false,
    shape: { kind: 'circle', x: target.x, y: target.y, radius: 122 } };
  m.hazards.push(h);
  return h;
}

test('both courses dock with monotone progress, no repeat XP grants and distinct escort pace', () => {
  function run(route, front) {
    const s = world(), m = s.expedition.mission;
    m.ark.hp = 500;
    stepArkMission(s, m, dt);
    assert.equal(m.ark.moving, false);
    let frames = 0;
    while (!m.complete && ++frames < 60 * 55) {
      const target = m.checkpoint === 1 && !m.route ? m.routeChoices.find(n => n.id === route)
        : front && m.vanguard.active ? m.vanguard : m.ark;
      place(s.player, target);
      const before = m.progress;
      stepArkMission(s, m, dt);
      assert.ok(m.progress >= before && m.progress <= 1);
      assert.ok(m.tactical.label.length + m.tactical.detail.length <= 24);
      assert.ok(m.tactical.value >= 0 && m.tactical.value <= 1);
    }
    assert.equal(m.complete, true);
    assert.equal(m.progress, 1);
    assert.deepEqual([m.ark.x, m.ark.y], [3270, 2048]);
    assert.equal(m.milestones.length, route === 'fast' ? 4 : 5);
    assert.equal(m.ark.hp > 500, route === 'safe');
    const final = structuredClone(m);
    stepArkMission(s, m, dt);
    assert.deepEqual(m, final);
    return frames;
  }
  const standard = run('fast', false);
  assert.ok(run('fast', true) < standard);
  assert.ok(run('safe', true) > standard);
});

test('only nearby materialized attackers stop propulsion and damage the hull', () => {
  const s = world(), m = fork(s, 'fast');
  place(s.player, m.ark);
  const point = { x: m.ark.x, y: m.ark.y };
  s.enemies = [{ ...point, dead: true }, { ...point, spawnDelay: .4 }, { ...point, x: point.x + 250 }];
  stepArkMission(s, m, dt);
  assert.ok(m.ark.moving);
  s.enemies.push(point);
  const progress = m.progress;
  stepArkMission(s, m, dt);
  assert.equal(m.vanguard.blockers, 1);
  assert.equal(m.ark.moving, false);
  assert.equal(m.progress, progress);
  assert.ok(m.ark.hp < 720);
});

test('fast shots lead the hull, lock the impact and require alternating guard positions', () => {
  const s = world(), m = fork(s,'fast');
  const angle = m.vanguard.angle;
  m.nextHazard = 0;
  place(s.player,m.ark);
  stepTerminalObjective(s,dt,assert.fail);
  const first = m.hazards[0];
  const target = {...first.shape};
  assert.ok(m.vanguard.angle > angle + .6);
  assert.ok(Math.hypot(target.x - m.ark.x,target.y - m.ark.y) > 150);
  for(let i=0;i<146;i++){
    place(s.player,m.ark);
    stepTerminalObjective(s,dt,()=>{});
  }
  assert.deepEqual(first.shape,target);
  assert.equal(m.ark.hp,684);
  m.nextHazard = 0;
  stepTerminalObjective(s,dt,()=>{});
  assert.ok(m.vanguard.angle < angle - .6);
  assert.equal(m.vanguard.incoming.flank,-1);
});

test('interception takes 0.7 seconds of continuous guard, cancels one warning and accelerates the fast route', () => {
  const s = world(), m = fork(s, 'fast');
  const distant = incoming(m, { x: 3800, y: 2500 });
  const shot = incoming(m);
  const drive = frames => {
    for (let i = 0; i < frames; i++) {
      place(s.player, m.vanguard);
      stepTerminalObjective(s, dt, assert.fail);
    }
  };
  drive(29);
  assert.ok(m.vanguard.charge > .5 && !m.vanguard.intercepts);
  place(s.player, m.ark);
  stepTerminalObjective(s, dt, assert.fail);
  assert.equal(m.vanguard.charge, 0);
  drive(41);
  assert.ok(m.hazards.includes(shot));
  const from = { ...m.ark };
  drive(1);
  assert.equal(m.vanguard.intercepts, 1);
  assert.deepEqual(m.hazards, [distant]);
  assert.equal(m.vanguard.boost, 2.8);
  assert.ok(Math.hypot(m.ark.x - from.x, m.ark.y - from.y) > 102 * 1.4 * dt);
  assert.deepEqual(m.signals, [{ kind: 'intercept', x: shot.shape.x, y: shot.shape.y }]);
  assert.equal(m.milestones.length, 1);
  drive(80);
  assert.equal(m.ark.hp, m.ark.maxHp);
  assert.equal(m.vanguard.intercepts, 1);
});

test('a dash through the guard circle wins a late interception, a dash elsewhere does not', () => {
  const s = world(), m = fork(s, 'safe');
  const shot = incoming(m, m.ark, .15);
  s.player.dashTimer = .1;
  place(s.player, m.ark);
  stepTerminalObjective(s, dt, assert.fail);
  assert.ok(m.hazards.includes(shot));
  place(s.player, m.vanguard);
  stepTerminalObjective(s, dt, assert.fail);
  assert.ok(!m.hazards.includes(shot));
  assert.equal(m.vanguard.intercepts, 1);
  assert.equal(m.vanguard.boost, 0);
  assert.equal(m.vanguard.shield, 0);
});

test('the maintenance route can pre-charge at full hull but cannot refresh twice on one leg', () => {
  const s = createSwarmState({regionId:'ark-transit',expedition:true});
  s.enemies=[];
  const m=fork(s,'safe'), t=s.terrain.tactics;
  const service=()=>stepTerrainInteractions(s,dt,()=>0,()=>{});
  service();
  assert.ok(t.marker);
  for (let i=0;i<76;i++) {
    place(s.player,t.marker || m.ark);
    stepArkMission(s,m,dt);
    service();
  }
  assert.equal(m.ark.hp,m.ark.maxHp);
  assert.equal(m.vanguard.shield,1);
  assert.equal(t.marker,null);
  incoming(m,m.ark,.1);
  stepTerminalObjective(s,dt,assert.fail);
  assert.equal(m.vanguard.shield,0);
  service();
  assert.equal(t.marker,null);
});

test('a real stern repair on the maintenance route earns only one automatic hull interception', () => {
  const s = createSwarmState({ regionId: 'ark-transit', expedition: true });
  s.enemies = [];
  const m = fork(s, 'safe'), t = s.terrain.tactics;
  m.ark.hp -= 100;
  const terrain = () => stepTerrainInteractions(s, dt, () => 0, () => {});
  terrain();
  for (let i = 0; i < 75; i++) {
    place(s.player, t.marker || m.ark);
    stepArkMission(s, m, dt);
    terrain();
  }
  assert.equal(t.repairedAt, 1);
  assert.equal(m.vanguard.shield, 1);
  assert.ok(m.ark.hp >= 652);
  place(s.player, { x: 3600, y: 2048 });
  const decoy = incoming(m, { x: m.ark.x + 340, y: m.ark.y }, .09);
  stepTerminalObjective(s, dt, assert.fail);
  assert.ok(m.hazards.includes(decoy));
  assert.equal(m.vanguard.shield, 1);
  const danger = incoming(m, m.ark, .09);
  stepTerminalObjective(s, dt, assert.fail);
  assert.ok(!m.hazards.includes(danger));
  assert.ok(m.hazards.includes(decoy));
  assert.equal(m.vanguard.shield, 0);
  assert.equal(m.signals.filter(e => e.kind === 'shield').length, 1);
  const hp = m.ark.hp;
  incoming(m, m.ark, .09);
  for (let i = 0; i < 8; i++) stepTerminalObjective(s, dt, assert.fail);
  assert.equal(m.ark.hp, hp - 36);
});

test('lethal impacts take priority over safe-route repairs and docking on the same frame', () => {
  const s = world(), m = fork(s, 'safe');
  m.checkpoint = m.waypoints.length - 1;
  place(m.ark, m.waypoints.at(-1));
  m.ark.x -= .1;
  m.ark.hp = 36;
  place(s.player, m.ark);
  incoming(m, m.ark, .005);
  stepTerminalObjective(s, dt, () => {});
  assert.equal(m.ark.hp, 0);
  assert.equal(m.failed, true);
  assert.equal(m.complete, false);
  assert.equal(m.milestones.length, 1);
  assert.ok(m.progress < 1);
});

test('the guardian interlude freezes every escort timer and cannot award an interception', () => {
  const s = world(), m = fork(s, 'fast');
  place(s.player, m.vanguard);
  incoming(m);
  stepArkMission(s, m, dt);
  s.expedition.midBoss = { spawned: true, defeated: false };
  const frozen = structuredClone(m);
  for (let i = 0; i < 180; i++) {
    stepArkMission(s, m, dt);
    stepTerminalObjective(s, dt, assert.fail);
  }
  assert.deepEqual(m, frozen);
  s.expedition.midBoss.defeated = true;
  stepArkMission(s, m, dt);
  assert.ok(m.progress > frozen.progress);
});

test('the stern cannot repair or charge a shield behind a guardian interlude', () => {
  const s = createSwarmState({ regionId: 'ark-transit', expedition: true });
  s.enemies = [];
  const m = fork(s, 'safe'), t = s.terrain.tactics;
  m.ark.hp = 600;
  const terrain = () => stepTerrainInteractions(s, dt, () => 0, () => {});
  terrain();
  place(s.player, t.marker);
  for (let i = 0; i < 30; i++) terrain();
  const charge = t.repairTime;
  assert.ok(charge > 0);
  s.expedition.midBoss.spawned = true;
  for (let i = 0; i < 120; i++) {
    stepTerminalObjective(s, dt, assert.fail);
    terrain();
  }
  assert.equal(t.repairTime, charge);
  assert.equal(t.repairedAt, -1);
  assert.equal(m.ark.hp, 600);
  assert.equal(m.vanguard.shield, 0);
  s.expedition.midBoss.defeated = true;
  for (let i = 0; i < 50; i++) terrain();
  stepArkMission(s, m, dt);
  assert.equal(m.vanguard.shield, 1);
});
