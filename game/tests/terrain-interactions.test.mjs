import assert from 'node:assert/strict';
import test from 'node:test';
import { createSwarmState, createSwarmInput, stepSwarm } from '../src/swarm/engine.js';
import { damageTerrainStructure } from '../src/game/content/regionalTerrain.js';
import { noteTerrainInterception, stepTerrainInteractions } from '../src/swarm/terrainInteractions.js';
import { SIGNAL_ROUTES, createSignalLaunch } from '../src/operations/signalRun.js';

const fresh = (regionId = 'wrong-engine-core', launch = {}) =>
  createSwarmState({ expedition: true, random: () => .5, regionId, ...launch });
const destructible = s => s.terrain.active.find(site => site.maxHp > 0);
const at = (p, dx = 0, dy = 0) => ({ x: p.x + dx, y: p.y + dy });
const enemy = (p, dx = 0, dy = 0) => ({ ...at(p, dx, dy), radius: 12, hp: 4000 });
const count = (s, kind) => s.events.filter(e => e.type === 'terrainTactic' && e.kind === kind).length;
function step(s, dt = 1 / 60) {
  s.time += dt;
  stepTerrainInteractions(s, dt, (_, e, damage, source) => {
    assert.equal(source, 'terrain');
    e.hp -= damage;
  }, (state, type, payload) => state.events.push({ type, ...payload }));
}
function release(s, site = destructible(s)) {
  assert.ok(damageTerrainStructure(s, site, site.hp));
  step(s);
  return s.terrain.tactics.fields.at(-1);
}

test('an intercepted hostile shot arms an actual lateral counter once, with a cooldown', () => {
  const s = fresh(), input = createSwarmInput(), t = s.terrain.tactics;
  const site = s.terrain.active.find(x => !x.maxHp);
  s.enemies = [];
  Object.assign(s.player, at(site, site.radius + 35));
  const shot = { id: 991, ...at(site, -180), vx: 18000, vy: 0, radius: 4, life: 2, age: 0, damage: 10, kind: 'pulse' };
  s.enemyProjectiles.push(shot);
  stepSwarm(s, input, 1 / 60);
  assert.ok(shot.dead && t.cover);
  assert.equal(s.player.hp, s.player.maxHp);
  input.moveY = 1;
  for (let i = 0; i < 22; i++) stepSwarm(s, input, 1 / 60);
  assert.equal(count(s, 'counter'), 1);
  assert.equal(s.resonance.charge, 8);
  noteTerrainInterception(s, site, { ...shot, py: s.player.y });
  assert.equal(t.cover, null);
});

test('stray shots, standing still and retreating in line give no cover reward', () => {
  const s = fresh(), site = destructible(s), t = s.terrain.tactics;
  const shot = { px: site.x - 200, py: site.y, vx: 900, vy: 0, radius: 6 };
  Object.assign(s.player, at(site, -190));
  noteTerrainInterception(s, site, shot);
  assert.equal(t.cover, null);
  Object.assign(s.player, at(site, 190, 100));
  noteTerrainInterception(s, site, shot);
  assert.equal(t.cover, null);
  s.player.y = site.y;
  noteTerrainInterception(s, site, shot);
  assert.ok(t.cover);
  s.player.x += 100;
  step(s);
  assert.ok(t.cover);
  step(s, 3);
  assert.equal(t.cover, null);
  assert.equal(count(s, 'counter'), 0);
});

test('coolant leaves a temporary slow zone that filters out dormant and protected combatants', () => {
  const s = fresh(), site = destructible(s);
  s.enemies = [enemy(site), enemy(site, 318), { ...enemy(site), spawnDelay: .2 }, { ...enemy(site), isMidBoss: true }];
  const f = release(s);
  assert.equal(f.kind, 'coolant');
  assert.deepEqual(s.enemies.map(e => e.slow || 0), [.8, 0, 0, 0]);
  assert.equal(damageTerrainStructure(s, site, 1), false);
  step(s, 5.1);
  assert.equal(s.terrain.tactics.fields.length, 0);
  assert.equal(count(s, 'coolant'), 1);
});

test('glass selects the nearest six distinct living enemies and never cascades into more props', () => {
  const s = fresh('glass-dune'), site = destructible(s);
  s.enemies = [enemy(site, 650), { ...enemy(site), dead: true }, ...[420, 370, 320, 270, 220, 170, 120].map(x => enemy(site, x))];
  release(s);
  assert.ok(s.enemies.slice(0, 3).every(e => e.hp === 4000));
  assert.ok(s.enemies.slice(3).every(e => Math.abs(e.hp - (4000 - 235 * Math.sqrt(s.difficultyScalar))) < 1e-6));
  assert.equal(s.terrain.revision, 1);
  assert.equal(count(s, 'shards'), 1);
  assert.equal(s.terrain.tactics.trails.length, 7);
  step(s, .5);
  assert.equal(s.terrain.tactics.trails.length, 0);
});

test('terrain kills flow through real combat bookkeeping exactly once', () => {
  const s = fresh('glass-dune'), site = destructible(s);
  s.enemies = [s.enemies[0]];
  Object.assign(s.enemies[0], at(site, -175), { hp: 1, spawnDelay: 0 });
  damageTerrainStructure(s, site, site.hp);
  for (let i = 0; i < 2; i++) stepSwarm(s, createSwarmInput(), 1 / 60);
  assert.equal(s.stats.environmentKills, 1);
  assert.equal(s.stats.kills, 1);
  assert.equal(count(s, 'shards'), 1);
});

test('archive pickup requires stepping into the cache and reduces active cooldowns only once', () => {
  const s = fresh('abyssal-archive'), bank = Object.values(s.manualAbilities);
  bank[0].cooldown = 7;
  bank[1].cooldown = .75;
  const f = release(s);
  Object.assign(s.player, at(f, f.radius + 1));
  step(s);
  assert.equal(bank[0].cooldown, 7);
  s.player.x--;
  step(s); step(s);
  assert.equal(bank[0].cooldown, 5);
  assert.equal(bank[1].cooldown, 0);
  assert.equal(s.resonance.charge, 12);
  assert.equal(count(s, 'download'), 1);
  assert.equal(s.terrain.tactics.fields.length, 0);
});

test('foundry heat deals five pulses in four seconds, never damaging a player in the field', () => {
  const s = fresh('neon-foundry'), site = destructible(s);
  s.enemies = [enemy(site), enemy(site, 289)];
  Object.assign(s.player, at(site));
  release(s);
  for (let i = 0; i < 250; i++) step(s);
  assert.ok(Math.abs(s.enemies[0].hp - (4000 - 5 * 95 * Math.sqrt(s.difficultyScalar))) < 1e-6);
  assert.equal(s.enemies[1].hp, 4000);
  assert.equal(s.player.hp, s.player.maxHp);
  assert.equal(s.terrain.tactics.fields.length, 0);
});

test('spire discharge follows the segment to the closest coil, including its endpoint caps', () => {
  const s = fresh('storm-spire'), site = destructible(s);
  const dist = t => Math.hypot(t.x - site.x, t.y - site.y);
  const coil = s.terrain.active.filter(t => t.kind === 'coil').sort((a, b) => dist(a) - dist(b))[0];
  const dx = coil.x - site.x, dy = coil.y - site.y, length = dist(coil);
  s.enemies = [
    enemy(site, dx / 2, dy / 2), enemy(site, dx / 2 - dy * 108 / length, dy / 2 + dx * 108 / length),
    enemy(coil, dx * 105 / length, dy * 105 / length), enemy(coil, dx * 110 / length, dy * 110 / length),
  ];
  const f = release(s);
  assert.deepEqual([f.x2, f.y2], [coil.x, coil.y]);
  assert.deepEqual(s.enemies.map(e => e.hp < 4000), [true, false, true, false]);
});

test('vault spores heal only inside the circle and cap the entire dose, even with amplification', () => {
  const s = fresh('gene-vault'), f = release(s);
  Object.assign(s.player, at(f));
  step(s, .5);
  assert.equal(f.reserve, 40);
  s.player.hp -= 100;
  s.player.healingMultiplier = 2;
  s.player.x += f.radius + 1;
  step(s, .5);
  assert.equal(f.reserve, 40);
  s.player.x--;
  step(s, .5);
  assert.equal(f.reserve, 30);
  for (let i = 0; i < 8; i++) step(s, .5);
  assert.equal(s.player.hp, s.player.maxHp - 60);
  assert.equal(s.terrain.tactics.fields.length, 0);
});

test('a relay rewards a dash inside the capture circle without manufacturing progress', () => {
  const s = fresh('eclipse-relay'), node = s.expedition.mission.nodes[0];
  s.enemies = [enemy(node), enemy(node, 400)];
  s.enemyProjectiles = [at(node, 60), at(node, 350)];
  Object.assign(s.player, at(node, node.radius + 1), { dashTimer: .12 });
  step(s);
  assert.equal(count(s, 'relay'), 0);
  s.player.x--;
  step(s); step(s);
  assert.equal(count(s, 'relay'), 1);
  assert.equal(s.enemies[0].slow, 1.35);
  assert.equal(s.enemies[1].hp, 4000);
  assert.deepEqual(s.enemyProjectiles.map(s => !!s.dead), [true, false]);
  assert.equal(node.charge, 0);
  step(s, 7.1);
  assert.equal(count(s, 'relay'), 2);
});

test('the moving stern repair requires sustained escorting, once per checkpoint', () => {
  const s = fresh('ark-transit'), m = s.expedition.mission, ark = m.ark, t = s.terrain.tactics;
  ark.hp -= 100;
  step(s);
  assert.ok(Math.hypot(t.marker.x - ark.x, t.marker.y - ark.y) + t.marker.radius < 310);
  Object.assign(s.player, at(t.marker));
  step(s, .9);
  ark.x += 95;
  step(s);
  assert.equal(t.repairTime, 0);
  Object.assign(s.player, at(t.marker));
  step(s, .6); step(s, .6); step(s, 2);
  assert.equal(ark.hp, ark.maxHp - 68);
  assert.equal(t.marker, null);
  m.checkpoint = 1;
  step(s);
  assert.equal(t.marker, null);
  m.route = 'fast';
  ark.hp = ark.maxHp - 12;
  step(s, 1.3);
  assert.equal(ark.hp, ark.maxHp);
  assert.equal(count(s, 'repair'), 2);
});

test('sovereign key corridors accelerate actual dash recharge only toward the hub', () => {
  const s = fresh('sovereign-throne'), m = s.expedition.mission, t = s.terrain.tactics, p = s.player;
  const node = m.nodes[0], dx = m.hub.x - node.x, dy = m.hub.y - node.y;
  Object.assign(p, at(node, dx / 2, dy / 2), { vx: dx, vy: dy, dashCooldown: 2 });
  step(s, .2);
  assert.equal(p.dashCooldown, 2);
  m.carrying = node.id;
  step(s, .2); step(s, .2);
  assert.ok(t.returning);
  assert.equal(p.dashCooldown, 1.6);
  assert.equal(count(s, 'return'), 1);
  p.vx *= -1; p.vy *= -1;
  step(s, .2);
  assert.equal(t.returning, false);
  Object.assign(p, at(node, dx / 2 - 150, dy / 2 + 150), { vx: dx, vy: dy });
  step(s, .2);
  assert.equal(p.dashCooldown, 1.6);
  m.carrying = null;
  step(s);
  assert.equal(t.marker, null);
});

test('all terminal capacitors can dissipate local bullets, and inactive terrain cannot pulse in a boss room', () => {
  for (const region of ['eclipse-relay', 'ark-transit', 'sovereign-throne']) {
    const s = fresh(region), site = destructible(s);
    s.enemyProjectiles = [at(site, 150), at(site, 410)];
    release(s);
    assert.deepEqual(s.enemyProjectiles.map(e => !!e.dead), [true, false]);
    assert.equal(count(s, 'capacitor'), 1);
    const second = destructible(s);
    damageTerrainStructure(s, second, second.maxHp);
    s.expedition.bossRoom = true;
    step(s);
    assert.equal(count(s, 'capacitor'), 1);
    s.expedition.bossRoom = false;
    s.phase = 'boss';
    step(s);
    assert.equal(count(s, 'capacitor'), 1);
  }
});

test('each Last Echo contract uses its own field and fresh state, with reduced shard damage', () => {
  const effects = new Set();
  for (const route of SIGNAL_ROUTES) {
    const history = Array.from({ length: route.stage - 1 }, (_, i) => ({ won: true, route: SIGNAL_ROUTES[i * 2] }));
    const s = fresh(route.regionId, createSignalLaunch(history, route.hard));
    assert.equal(s.signalRun, route.id);
    const site = destructible(s), t = s.terrain.tactics;
    effects.add(t.effect);
    s.enemies = [enemy(site)];
    release(s);
    assert.equal(count(s, t.effect), 1);
    if (t.effect === 'shards') assert.equal(s.enemies[0].hp, 4000 - .8 * 235);
  }
  assert.equal(effects.size, SIGNAL_ROUTES.length);
});
