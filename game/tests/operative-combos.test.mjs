import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chooseLevelReward, createSwarmState, drainSwarmEvents, setSwarmAim, stepSwarm,
} from '../src/swarm/engine.js';

const frame = 1 / 60;
const Q = { empPulsePressed: true };
const E = { aegisWardPressed: true };
const F = { stratosRunPressed: true };

// Stationary targets keep geometry reproducible. Every attack still travels
// through the real input, cooldown, projectile, hit and event pipelines.
function range(hero, count = 1) {
  const characterId = hero === 'sword' ? 'aegis' : hero;
  const state = createSwarmState({
    expedition: true, random: () => 0.5, characterId, yunaUnlocked: true,
    mainWeaponId: hero === 'sword' ? 'beam-sword' : 'pulse-rifle',
    characterSkillRanks: { [characterId]: 3 },
    partyCharacterIds: [characterId, characterId === 'aegis' ? 'mika' : 'aegis'],
  });
  const { player } = state;
  state.spawnedEnemies = state.enemyBudget;
  state.enemies.length = count;
  state.enemies.forEach((enemy, i) => Object.assign(enemy, {
    x: player.x + 145 + 110 * i, y: player.y, disabledTimer: 99, spawnDelay: 0,
    hp: 100000, maxHp: 100000,
  }));
  for (const key of Object.keys(player.fireTimers)) player.fireTimers[key] = 99;
  player.invulnerability = 0;
  setSwarmAim(state, player.x + 145, player.y);
  drainSwarmEvents(state);
  return state;
}

function advance(state, frames) {
  for (let i = 0; i < frames; i++) stepSwarm(state, {}, frame);
}

function combos(state) {
  return drainSwarmEvents(state).filter(e => e.type === 'skillCombo').map(e => [e.characterId, e.label]);
}

function choose(state, id) {
  state.levelupPending = true;
  state.rewardOptions = [{ id, rankGain: 1 }];
  assert.ok(chooseLevelReward(state, id));
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' should equal ' + expected);
}

test('EMP stays nonlethal until a rifle hit, discharges once per target and expires when not used', () => {
  for (const wait of [0, 220]) {
    const state = range('aegis');
    stepSwarm(state, Q, frame);
    assert.equal(state.stats.damageDealt, 0);
    assert.deepEqual(combos(state), []);
    advance(state, wait);
    state.player.fireTimers.pulse = 0;
    advance(state, 21);
    assert.equal(state.stats.projectileHits, 2);
    close(state.stats.damageDealt, 34 * 2 + (wait ? 0 : 175));
    assert.deepEqual(combos(state), wait ? [] : [['aegis', '회로 과부하']]);
  }
});

test('the delayed airstrike consumes EMP on multiple targets with a single confirmation', () => {
  const state = range('aegis', 2);
  stepSwarm(state, { ...Q, ...F }, frame);
  assert.deepEqual(combos(state), []);
  advance(state, 105);
  close(state.stats.damageDealt, (190 + 175) * 2);
  assert.deepEqual(combos(state), [['aegis', '회로 과부하']]);
});

test('a boss can conduct EMP without a stun or interruption to boss behavior', () => {
  const state = range('aegis', 0);
  state.phase = 'boss';
  state.expedition.bossRoom = true;
  Object.assign(state.player, { x: 520, y: 540 });
  Object.assign(state.boss, { x: 890, y: 540, active: true, patternCooldown: 9 });
  setSwarmAim(state, state.boss.x, state.boss.y);
  stepSwarm(state, Q, frame);
  assert.equal(state.stats.damageDealt, 0);
  assert.ok(!state.boss.disabledTimer && !state.boss.groggy);
  state.player.fireTimers.pulse = 0;
  advance(state, 28);
  assert.ok(state.boss.patternCooldown < 9);
  assert.deepEqual(combos(state), [['aegis', '회로 과부하']]);
});

test('a sword dash through the target aims back for the empowered wave, which guards on impact only', () => {
  const state = range('sword');
  state.player.fireTimers.sword = 0;
  stepSwarm(state, E, frame);
  assert.ok(state.player.x > state.enemies[0].x);
  assert.ok(state.projectiles.some(shot => shot.moonlit && shot.vx < 0));
  assert.deepEqual(combos(state), []);
  advance(state, 7);
  assert.deepEqual(combos(state), [['aegis', '월광 참격']]);
  assert.ok(state.player.invulnerability > 0.32);
  advance(state, 30);
  assert.equal(state.player.invulnerability, 0);
  assert.deepEqual(combos(state), []);
});

test('every third ordinary sword swing sends a wave without spending the purchased wave cooldown', () => {
  const state = range('sword');
  state.enemies[0].x += 400;
  state.player.fireTimers.sword = 0;
  advance(state, 42);
  assert.equal(state.stats.meleeAttacks, 2);
  assert.equal(state.stats.projectileShots, 0);
  advance(state, 36);
  assert.equal(state.stats.meleeAttacks, 4);
  assert.equal(state.stats.meleeHits, 0);
  assert.equal(state.stats.projectileHits, 1);
  assert.ok(state.player.fireTimers.wave > 90);
  assert.deepEqual(combos(state), []);
});

test('Mika refracts a landed ring toward the off-axis enemy, never recursively or as a new shot', () => {
  for (const enhanced of [false, true]) {
    const state = range('mika', 2);
    const [primary, secondary] = state.enemies;
    secondary.x = primary.x;
    secondary.y += 190;
    if (enhanced) stepSwarm(state, Q, frame);
    const before = secondary.hp;
    state.player.fireTimers.halo = 0;
    advance(state, 12);
    assert.equal(state.stats.projectileShots, 1);
    assert.equal(state.stats.projectileHits, 1);
    close(before - secondary.hp, 34.8 * (enhanced ? 1.55 : 0.9));
    assert.equal(state.chains.filter(ray => ray.type === 'prismReflection').length, 1);
    assert.deepEqual(combos(state), enhanced ? [['mika', '프리즘 반사']] : []);
  }
});

test('Prism Tempo reduces cooldown at most once per beat even when two rings land together', () => {
  const state = range('mika');
  state.build.weapons.haloMatrix = 5;
  state.build.skills.prismTempo = 4;
  state.manualAbilities.empPulse.cooldown = 10;
  state.player.fireTimers.halo = 0;
  advance(state, 11);
  assert.equal(state.stats.projectileHits, 2);
  close(state.manualAbilities.empPulse.cooldown, 10 - 11 * frame - 0.19);
});

test('Vesper Q through a target primes a backward lance and attributes needles as direct projectiles', () => {
  const state = range('vesper');
  state.player.fireTimers.vector = 0;
  stepSwarm(state, Q, frame);
  assert.ok(state.projectiles.some(p => p.kind === 'vesperLockLance' && p.vx < 0));
  advance(state, 10);
  assert.equal(state.stats.projectileDamageEvents, 3);
  assert.equal(state.stats.abilityDamageEvents, 1);
  assert.deepEqual(combos(state), [['vesper', '제로 조준']]);
});

test('Zero Mark amplifies a crossing rail sweep only while its field is active', () => {
  for (const wait of [0, 242]) {
    const state = range('vesper');
    stepSwarm(state, E, frame);
    advance(state, wait);
    const before = state.stats.damageDealt;
    stepSwarm(state, F, frame);
    advance(state, 37);
    close(state.stats.damageDealt - before, 780 * 1.16 * (wait ? 1 : 1.75));
    assert.deepEqual(combos(state), wait ? [] : [['vesper', '제로 조준']]);
  }
});

test('NOX spreads three warrants across three living enemies and a passive verdict is not a manual combo', () => {
  const state = range('nox', 3);
  const { player, enemies } = state;
  enemies[1].x = player.x;
  enemies[1].y += 170;
  enemies[2].x = player.x - 180;
  player.multishot = 3;
  player.fireTimers.warrant = 0;
  stepSwarm(state, {}, frame);
  assert.deepEqual(state.projectiles.map(p => p.warrantTargetId), enemies.map(e => e.id));
  advance(state, 12);
  assert.deepEqual(player.noxWarrantSequence, []);
  const events = drainSwarmEvents(state);
  const verdict = events.find(e => e.type === 'noxWarrantResolved');
  assert.equal(verdict.hits, 3);
  assert.equal(verdict.amplified, false);
  assert.equal(state.stats.skillCombos, 0);
});

test('NOX Q can complete an amplified verdict against the final enemy and skips defeated targets', () => {
  const state = range('nox', 2);
  state.enemies[1].hp = 1;
  const survivor = state.enemies[0];
  stepSwarm(state, Q, frame);
  assert.deepEqual(state.player.noxWarrantSequence, [survivor.id]);
  state.player.fireTimers.warrant = 0;
  advance(state, 28);
  const events = drainSwarmEvents(state);
  const verdict = events.find(e => e.type === 'noxWarrantResolved');
  assert.equal(verdict.amplified, true);
  assert.deepEqual(verdict.targetIds, [survivor.id, survivor.id, survivor.id]);
  assert.equal(events.find(e => e.type === 'skillCombo').label, '연쇄 판결');
});

test('Null Appeal expires after five seconds and preserves shield capacity purchased during the buff', () => {
  const state = range('nox');
  stepSwarm(state, E, frame);
  assert.equal(state.player.shield, 84);
  choose(state, 'shield');
  advance(state, 301);
  assert.equal(state.player.shieldMax, 40);
  assert.equal(state.player.shield, 40);
});

test('new NOX weapon cards fire immediately without banking volleys while locked', () => {
  for (const id of ['scatter', 'rail', 'rocket']) {
    const state = range('nox');
    state.player.fireTimers[id] = 0;
    advance(state, 100);
    assert.equal(state.stats.projectileShots, 0);
    choose(state, id);
    advance(state, 15);
    assert.equal(state.stats.projectileShots, id === 'scatter' ? 5 : 1);
  }
  const rifle = range('aegis');
  rifle.player.fireTimers.pulse = 0;
  advance(rifle, 180);
  assert.equal(rifle.stats.projectileShots, 21, 'positive timers carry fractional frames between shots');
});

test('Yuna gets one charge back per beacon, on a full harpoon cycle and not from the tow', () => {
  const state = range('yuna');
  state.player.fireTimers.harpoon = 0;
  stepSwarm(state, Q, frame);
  advance(state, 28);
  assert.equal(state.player.yunaEcho, 1);
  assert.deepEqual(combos(state), [['yuna', '메아리 회수']]);
  advance(state, 51);
  assert.equal(state.stats.tidalEchoes, 2);
  assert.equal(state.player.yunaEcho, 0);
  assert.deepEqual(combos(state), []);
  state.player.fireTimers.harpoon = 99;
  stepSwarm(state, F, frame);
  advance(state, 26);
  assert.deepEqual(combos(state), [['yuna', '메아리 증폭']]);
  assert.equal(state.player.yunaEcho, 0);
});

test('Yuna cannot trigger combo feedback by stacking beacon and tow into empty space', () => {
  const state = range('yuna');
  setSwarmAim(state, state.player.x - 700, state.player.y);
  stepSwarm(state, { ...Q, ...F }, frame);
  advance(state, 30);
  assert.equal(state.stats.damageDealt, 0);
  assert.deepEqual(combos(state), []);
});
