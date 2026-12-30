import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState } from '../src/swarm/engine.js';
import { createTerminalObjective, stepTerminalObjective, getTerminalHud } from '../src/swarm/terminalObjectives.js';
import { drawArkMission } from '../src/phaser/view/ArkMissionView.ts';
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
  for (let frame = 0; frame < 27; frame++) stepArkMission(s, m, dt);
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

test('a slow steering correction, a dash, or a lunge through the fork cannot commit either route', () => {
  const s = world(), m = s.expedition.mission;
  m.checkpoint = 1;
  place(m.ark, m.waypoints[0]);
  const step = n => {for (let i=0;i<n;i++) stepTerminalObjective(s,dt,assert.fail);};
  place(s.player, m.routeChoices[0]);
  s.player.dashTimer = .1;
  step(9);
  s.player.dashTimer = 0;
  step(20);
  assert.equal(m.route, null);
  assert.ok(m.tactical.value > .7);
  place(s.player, m.ark);
  step(1);
  assert.equal(m.vanguard.choiceHold, 0);
  incoming(m, m.ark, 2);
  place(s.player, m.routeChoices[1]);
  step(26);
  assert.equal(m.route, null);
  assert.match(m.tactical.label, /포격/);
  step(1);
  assert.equal(m.route, 'safe');
  assert.deepEqual(m.milestones, ['정비 항로 선택']);
});

test('a forecast, its live shield and the interception timer stay aligned across a sharp turn', () => {
  const s = world(), m = fork(s, 'fast'), v = m.vanguard;
  const corner = m.waypoints[1];
  m.ark.x = corner.x - 76;
  m.ark.y = corner.y + 42;
  m.nextHazard = .24;
  place(s.player, m.ark);
  stepTerminalObjective(s, dt, assert.fail);
  const angle = v.preview.angle;
  assert.ok(v.preview.progress > .8);
  while (!v.incoming) stepTerminalObjective(s, dt, assert.fail);
  assert.equal(v.preview, null);
  for (let i=0;i<41;i++) {
    place(s.player, v);
    stepTerminalObjective(s, dt, assert.fail);
    assert.ok(v.incoming);
    assert.equal(v.angle, angle);
  }
  assert.equal(m.checkpoint, 2);
  place(s.player, v);
  stepTerminalObjective(s, dt, assert.fail);
  assert.equal(m.ark.charges, 1);
  assert.equal(v.intercepts, 1);
});

test('only a fast-route dash on the final gold slice earns two charges, capped at three', () => {
  for (const [route, remaining, gain] of [['fast',.521,1],['fast',.52,2],['safe',.52,0]]) {
    const s = world(), m = fork(s,route), v = m.vanguard;
    for (let n=1;n<=4;n++) {
      incoming(m,m.ark,remaining);
      place(s.player,v);
      s.player.dashTimer = .03;
      stepArkMission(s,m,dt);
      assert.equal(v.intercepts,n);
      assert.equal(m.ark.charges, Math.min(3,gain*n));
      assert.equal(v.burst.precise, gain===2);
      stepArkMission(s,m,dt);
      assert.equal(v.intercepts,n);
    }
  }
});

function maintain() {
  const s = createSwarmState({ regionId:'ark-transit',expedition:true });
  s.enemies = [];
  const m = fork(s,'safe'), v = m.vanguard, t = s.terrain.tactics;
  const step = (n,where) => {
    for(let i=0;i<n;i++) {
      if(where)place(s.player,where());
      stepArkMission(s,m,dt);
      stepTerrainInteractions(s,dt,()=>0,()=>{});
    }
  };
  step(1);
  return {s,m,t,v,step};
}

test('a full-hull escort can service all three legs but must travel from stern to bow to bank each charge', () => {
  const {m,t,v,step} = maintain();
  for (let leg=1;leg<=3;leg++) {
    assert.equal(m.checkpoint,leg);
    assert.ok(t.marker);
    step(72,()=>t.marker);
    step(1,()=>m.ark);
    assert.ok(v.linkTime > 3.9);
    assert.equal(v.shield, 1);
    step(22,()=>v);
    assert.equal(m.ark.charges, leg-1);
    step(1,()=>m.ark);
    assert.equal(v.linkHold,0);
    step(24,()=>v);
    assert.equal(m.ark.charges,leg);
    assert.equal(v.shield,1);
    assert.equal(t.marker,null);
    while (m.checkpoint === leg && !m.complete) step(1,()=>v);
  }
  assert.equal(m.signals.filter(e=>e.kind==='arkLink').length,3);
  assert.ok(m.complete);
});

test('a maintenance shield cannot bank a charge by itself and a missed handoff cannot replay on that leg', () => {
  const {m,t,v,step} = maintain();
  step(72,()=>t.marker);
  incoming(m,m.ark,.12);
  step(230,()=>m.ark);
  assert.equal(v.shield,0);
  step(15,()=>v);
  assert.equal(m.ark.charges,0);
  assert.equal(v.linkTime,0);
  assert.equal(t.marker,null);
  assert.deepEqual(m.signals.map(e=>e.kind),['shield']);
});

test('a guardian detour preserves service and a pending handoff until the escort rejoins the ship', () => {
  for(const serviceComplete of [true,false]) {
    const {s,m,t,v,step}=maintain();
    step(serviceComplete ? 72 : 42,()=>t.marker);
    if (serviceComplete) step(2,()=>m.ark);
    const [time,repair] = [v.linkTime,t.repairTime];
    s.expedition.midBoss.spawned = true;
    const far=()=>({x:850,y:850});
    step(100,far);
    s.expedition.midBoss.defeated = true;
    step(280,far);
    assert.ok(v.regroup);
    assert.equal(v.linkTime,time);
    assert.equal(t.repairTime,repair);
    step(1,()=>m.ark);
    if (!serviceComplete) {
      step(30,()=>t.marker);
      step(1,()=>m.ark);
    }
    step(24,()=>v);
    assert.equal(m.ark.charges,1);
    assert.equal(v.linkTime,0);
  }
});

test('rifle lane cue respects the edge of a spread, travel direction and priority of siege fire', () => {
  const s = world(), m = fork(s,'fast');
  const p = s.player;
  const aim = { kind:'rifleman', x:p.x-400, y:p.y, angles:[.08,0,.16], range:630, life:.52 };
  s.enemies = [{x:aim.x,y:aim.y,fieldAim:aim}];
  const cue = () => {
    stepArkMission(s,m,dt);
    return getTerminalHud(s).tactical.alert;
  };
  assert.match(cue(), /탄막/);
  assert.equal(m.vanguard.rifleAngle,0);
  p.y -= 21;
  assert.equal(cue(),undefined);
  const round = {kind:'rifleman',x:p.x,y:p.y-115,vx:0,vy:520,life:1,radius:4};
  s.enemyProjectiles = [round];
  assert.match(cue(), /탄막/);
  assert.equal(m.vanguard.rifleAngle,Math.PI/2);
  round.vy = -520;
  assert.equal(cue(),undefined);
  p.y = aim.y;
  s.enemyProjectiles = [{kind:'siegeCannon',x:p.x-120,y:p.y,vx:640,vy:0,life:1,radius:11}];
  assert.match(cue(), /공성탄/);
  assert.equal(m.vanguard.rifleAngle,null);
});

test('siege threat calls follow the locked line, projectile direction and melee reach even with a hull shield', () => {
  const s = world(), m = fork(s, 'safe');
  m.vanguard.shield = 1;
  Object.assign(s.player, { x:1970, y:2048, speed:260 });
  const aim = { kind:'siegeCannon', x:1620, y:2048, range:900, angle:0, life:.52 };
  const walker = { combatRole:'siegeWalker', x:1620,y:2048, radius:58, speed:34, attackCooldown:0, fieldAim:aim };
  s.enemies = [walker];
  incoming(m,m.ark);
  const cue = () => {
    stepArkMission(s,m,dt);
    assert.match(m.tactical.label,/포격/);
    return getTerminalHud(s).tactical.alert;
  };
  assert.match(cue(), /공성탄/);
  s.player.y += 30;
  assert.equal(cue(), undefined);
  s.player.y -= 30;
  walker.fieldAim = null;
  s.enemyProjectiles = [{ kind:'siegeCannon', x:1880, y:2048, vx:640, vy:0, life:1, radius:11 }];
  assert.match(cue(), /옆으로/);
  s.enemyProjectiles[0].vx = -640;
  assert.equal(cue(), undefined);
  walker.x = s.player.x - 134;
  assert.match(cue(), /워커 접근/);
  walker.dead = true;
  assert.equal(cue(), undefined);
  assert.equal(m.vanguard.shield,1);
});

test('ship stops with a live fork prompt on the milestone frame, not the previous escort instruction', () => {
  const s = world(), m = s.expedition.mission;
  place(m.ark,m.waypoints[0]);
  m.ark.x -= .1;
  stepArkMission(s,m,dt);
  assert.equal(m.checkpoint,1);
  assert.equal(m.ark.moving, false);
  assert.equal(m.vanguard.active,false);
  assert.equal(m.tactical.label,'항로 선택');
});

test('the interrupted flank is re-announced after returning to the escort instead of firing without warning', () => {
  const s = world(), m = fork(s,'fast');
  m.vanguard.interrupted = true;
  m.nextHazard = 4.8;
  s.expedition.midBoss = {spawned:true, defeated:true};
  for(let i=0;i<70;i++) stepTerminalObjective(s,dt,assert.fail);
  assert.ok(!m.vanguard.preview);
  assert.equal(m.vanguard.regroup, true);
  place(s.player,m.ark);
  stepTerminalObjective(s,dt,assert.fail);
  assert.ok(m.vanguard.preview);
  const heading = m.vanguard.preview.angle;
  for(let i=0;i<85;i++) stepTerminalObjective(s,dt,assert.fail);
  assert.ok(m.vanguard.incoming.warning - m.vanguard.incoming.elapsed > 2.37);
  assert.equal(m.vanguard.angle,heading);
  assert.equal(m.ark.hp,m.ark.maxHp);
});

test('guard preview and countdown use the simulated location at both display scales without advancing combat', () => {
  const s = world(), m = fork(s,'fast');
  function draw(k,reduced) {
    const before = structuredClone(m), arcs = [];
    const g = new Proxy({}, {get(_,method) {
      return (...args) => {
        assert.ok(args.every(Number.isFinite),String(method));
        if (method === 'arc') arcs.push(args);
        return g;
      };
    }});
    drawArkMission(g,s,k,reduced);
    assert.deepEqual(m,before);
    return arcs;
  }
  m.nextHazard=.2;
  stepTerminalObjective(s,dt,assert.fail);
  const v = m.vanguard, preview = v.preview;
  for(const k of [1,2.1]) {
    assert.ok(draw(k,k>1).some(([x,y,r])=>x===preview.x && y===preview.y && r===v.radius));
  }
  while(!v.incoming) stepTerminalObjective(s,dt,assert.fail);
  const sample=draw(1,false);
  assert.ok(sample.some(([x,y,r,a,b])=>x===v.x && y===v.y && r===v.radius+13 &&
    Math.abs((b-a)/(2*Math.PI)*v.incoming.warning-.52)<1e-8));
});
