import assert from 'node:assert/strict';
import test from 'node:test';
import { createTerminalObjective, stepTerminalObjective } from '../src/swarm/terminalObjectives.js';
import { ARK_ROUTES } from '../src/swarm/arkMission.js';
import { captureRatio, drawMissionField, fieldMission, missionBearing } from '../src/phaser/view/MissionField.ts';
import { drawSovereignMission, socketCue } from '../src/phaser/view/SovereignMissionView.ts';
import { drawRelayMission } from '../src/phaser/view/RelayMissionView.ts';
import { drawArkMission } from '../src/phaser/view/ArkMissionView.ts';
import { objectiveExposure } from '../src/render/environment/OrbitalObjectives.ts';

const field = region => ({
  phase: 'swarm', player: { x: 2048, y: 2048, radius: 18 }, enemies: [],
  expedition: { mission: createTerminalObjective(region) },
});
function step(state, count = 1) {
  for (let i = 0; i < count; i++) stepTerminalObjective(state, 1 / 60, () => {});
}
function render(state, low = false) {
  const m = state.expedition.mission;
  const before = structuredClone(m);
  const lines = [], captions = [];
  const g = new Proxy({}, { get(_, op) {
    return (...args) => {
      assert.ok(args.every(Number.isFinite), String(op));
      if (op === 'arc' || op === 'strokeCircle') assert.ok(args[2] > 0);
      lines.push([op, ...args]);
      return g;
    };
  } });
  const view = { left: 0, top: 0, width: 4096, height: 4096 };
  const k = low ? 2.1 : 1;
  drawMissionField(g, state, view, k, !low, low, (x, y, text) => captions.push(text));
  if (fieldMission(state)) {
    const draw = { relays: drawRelayMission, escort: drawArkMission, keys: drawSovereignMission };
    draw[m.kind](g, state, k, low);
  }
  assert.deepEqual(m, before);
  return { lines, captions };
}

test('capture indicators follow actual mission progress and disappear during guardian fights', () => {
  const s = field('eclipse-relay'), m = s.expedition.mission;
  const a = m.nodes[0];
  Object.assign(s.player, { x: a.x, y: a.y });
  step(s, 300);
  assert.ok(Math.abs(captureRatio(m, a) - .5) < .001);
  assert.ok(render(s).lines.some(([op,x,y,r]) => op === 'strokeCircle' && x === a.x && y === a.y && r === a.radius));
  s.enemies.push({ x: a.x, y: a.y + 42, id: 10, radius: 30 });
  step(s);
  assert.ok(render(s, true).captions.some(text => text.includes('방해')));
  s.expedition.midBoss = { spawned: true, defeated: false };
  assert.deepEqual(render(s).lines, []);
  s.expedition.midBoss.defeated = true;
  assert.ok(fieldMission(s));
  s.phase = 'boss';
  assert.ok(!fieldMission(s));
});

test('escort fork draws the actual dock paths and preserves simulation choice order', () => {
  const s = field('ark-transit'), m = s.expedition.mission;
  step(s);
  const { x, y } = m.waypoints[0];
  Object.assign(m.ark, { x, y });
  m.checkpoint = 1;
  s.player.y = y + 140;
  step(s);
  for (const low of [true, false]) {
    const { lines, captions } = render(s, low);
    for (const [first] of Object.values(ARK_ROUTES)) assert.ok(lines.some(([op, ax, ay, tx, ty]) =>
      op === 'lineBetween' && ax === x && ay === y && tx === first.x && ty === first.y));
    assert.ok(captions.some(text => text.includes('방주')));
    assert.deepEqual(m.routeChoices.map(r => r.id), ['fast','safe']);
  }
});

test('vault, transfer and sync cues use the live socket and count down to the counter window', () => {
  const s = field('sovereign-throne'), m = s.expedition.mission;
  step(s);
  const ops = m.keyOps;
  const enter = spot => Object.assign(s.player, { x: spot.x, y: spot.y });
  for (const n of m.nodes) {
    enter(n); step(s);
    const v = ops.socket;
    assert.equal(v.kind, 'vault');
    enter(v); step(s, 17);
    assert.ok(socketCue(v).progress > .48 && socketCue(v).progress < .55);
    render(s);
    step(s, 260);
    assert.equal(ops.socket.kind, 'carry');
    enter(ops.socket); step(s);
    assert.ok(ops.socket.done);
    render(s, true);
    enter(m.hub); step(s);
  }
  const socket = ops.socket;
  assert.equal(socket.kind, 'sync');
  assert.ok(socketCue(socket).rim > socket.radius);
  step(s, 91);
  assert.equal(socket.open, true);
  assert.equal(socketCue(socket).rim, socket.radius);
  assert.ok(render(s).lines.some(([op,x,y,r]) => op === 'strokeCircle' && x === socket.x && y === socket.y && r === socket.radius));
  enter(socket); step(s);
  assert.equal(ops.flash.kind, 'sync');
  step(s, 10);
  const rings = low => render(s, low).lines.filter(([op, x, y]) =>
    op === 'strokeCircle' && x === socket.x && y === socket.y).map(([, , , r]) => r);
  assert.ok(Math.max(...rings(false)) > socket.radius + 72);
  assert.equal(Math.max(...rings(true)), socket.radius + 6);
  assert.ok(!socketCue({ ...socket, done: false, open: false, life: 0 }));
});

test('off-screen bearings stay on the objective heading outside the control and briefing bands', () => {
  for (const [width, height, zoom] of [[320,568,.34],[390,844,.34],[844,390,.82],[1366,768,1]]) {
    const view = { left: 0, top: 0, width: width / zoom, height: height / zoom };
    const player = { x: view.width / 2, y: view.height / 2 };
    const k = Math.max(1, .7 / zoom);
    for (let i = 0; i < 16; i++) {
      const dx = Math.cos(i * Math.PI / 8), dy = Math.sin(i * Math.PI / 8);
      const p = missionBearing(view, player, { x: player.x + dx * 2000, y: player.y + dy * 2000 }, k);
      assert.ok(p.x > .10 * view.width && p.x < .90 * view.width);
      assert.ok(p.y > .28 * view.height && p.y < .72 * view.height);
      assert.ok(Math.abs((p.x - player.x) * dy - (p.y - player.y) * dx) < 1e-6);
    }
    assert.ok(!missionBearing(view, player, player, k));
  }
});

test('3D hull and tower opacity changes smoothly only near the player', () => {
  for (const ark of [true, false]) {
    const marker = { x: 0, y: 0 };
    const samples = [0, 110, 200, 410].map(x => objectiveExposure(marker, { x, y: 0 }, ark));
    assert.ok(samples[0] < .2 && samples[1] > samples[0] && samples[1] < 1);
    assert.equal(samples[2], 1);
    assert.equal(samples[3], 1);
  }
});
