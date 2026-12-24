import assert from 'node:assert/strict';
import test from 'node:test';
import { createSwarmState, drainSwarmEvents, getSwarmHud, stepSwarm } from '../src/swarm/engine.js';

const frame = 1 / 60;
function bossFight(options = {}) {
  const state = createSwarmState({ expedition: true, random: () => 0.5, ...options });
  state.phase = 'boss';
  state.expedition.bossRoom = true;
  state.enemies.length = 0;
  Object.assign(state.player, { x: 480, y: 540, invulnerability: 0 });
  Object.assign(state.boss, { x: 1390, y: 540, active: true, patternCooldown: 99 });
  for (const key of Object.keys(state.player.fireTimers)) state.player.fireTimers[key] = 99;
  drainSwarmEvents(state);
  return state;
}

function shot(target, dx = 0, vx = 0, damage = 100) {
  return { kind: 'pulse', x: target.x + dx, y: target.y, vx, vy: 0, damage, radius: 5, age: 0, life: 2 };
}

function advance(state, frames) {
  for (let i = 0; i < frames; i++) stepSwarm(state, {}, frame);
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} should be ${expected}`);
}

test('an actual shot crossing the dash origin awards one perfect dodge per volley', () => {
  const state = bossFight();
  state.enemyProjectiles.push(shot(state.player, 50, -300), shot(state.player, 50, -300));
  stepSwarm(state, { dashPressed: true, up: true }, frame);
  assert.equal(state.stats.perfectDodges, 0);
  advance(state, 6);
  const hud = getSwarmHud(state);
  assert.equal(hud.stats.perfectDodges, 1);
  assert.equal(hud.resonance.charge, 30);
  assert.equal(hud.player.hp, hud.player.maxHp);
  close(hud.player.dashCooldown, hud.player.dashMax - 6 * frame - 0.8);
  assert.equal(drainSwarmEvents(state).filter(e => e.type === 'perfectDodge').length, 1);
  assert.equal(state.enemyProjectiles.length, 2, 'a perfect dodge alone does not erase bullets');
});

test('spawn protection, tag immunity, near misses and late i-frames cannot farm charge', () => {
  for (const scenario of ['spawn', 'tag', 'near', 'late']) {
    const state = bossFight({ partyCharacterIds: ['aegis', 'mika'] });
    if (scenario === 'spawn') state.player.invulnerability = 1;
    stepSwarm(state, { dashPressed: true, tagPressed: scenario === 'tag', up: true }, frame);
    if (scenario === 'late') advance(state, 12);
    state.enemyProjectiles.push(shot(state.player, scenario === 'near' ? 30 : 0));
    advance(state, 1);
    assert.equal(state.stats.perfectDodges, 0, scenario);
    assert.equal(state.resonance.charge, 0, scenario);
  }
});

test('a chain grows faster after four kills, expires at three seconds and preserves its sortie record', () => {
  const state = createSwarmState({ expedition: true, random: () => 0.5 });
  for (const key of Object.keys(state.player.fireTimers)) state.player.fireTimers[key] = 99;
  for (const [index, enemy] of state.enemies.slice(0, 5).entries()) {
    Object.assign(enemy, { x: 1840 + index * 90, y: 1970, hp: 1, spawnDelay: 0, disabledTimer: 10 });
    state.projectiles.push(shot(enemy));
  }
  advance(state, 1);
  const before = getSwarmHud(state);
  assert.equal(before.resonance.chain, 5);
  assert.equal(before.resonance.charge, 16);
  advance(state, 180);
  assert.equal(before.resonance.chain, 5, 'the prior HUD snapshot stays detached');
  assert.equal(state.resonance.chain, 0);
  assert.equal(state.stats.bestChain, 5);
  assert.equal(state.resonance.charge, 16);
});

test('boss damage and a parry fill the meter. Only a legal dash spends it and clears nearby bullets', () => {
  const state = bossFight();
  state.boss.parryWindow = { pattern: 'sweep', life: 1, duration: 1 };
  stepSwarm(state, { parryPressed: true }, frame);
  assert.equal(state.resonance.charge, 40);
  state.projectiles.push(shot(state.boss, 0, 0, state.boss.maxHp * 0.024));
  advance(state, 1);
  assert.equal(state.resonance.charge, 100);
  state.player.stunTimer = frame * 2;
  stepSwarm(state, { dashPressed: true }, frame);
  assert.equal(state.stats.resonanceBursts, 0);
  state.enemyProjectiles.push(shot(state.player, 279), shot(state.player, 281));
  stepSwarm(state, { dashPressed: true, down: true }, frame);
  assert.equal(state.resonance.charge, 0);
  assert.equal(state.resonance.active, 6);
  assert.equal(state.stats.resonanceBursts, 1);
  assert.equal(state.enemyProjectiles.length, 1);
  const events = drainSwarmEvents(state);
  assert.equal(events.filter(e => e.type === 'resonanceReady').length, 1);
  assert.equal(events.find(e => e.type === 'resonanceBurst')?.cleared, 1);
});

test('burst damage and rifle protection resolve in the engine and time stops during reward selection', () => {
  const state = bossFight();
  state.resonance.charge = 100;
  state.projectiles.push(shot(state.boss));
  stepSwarm(state, { dashPressed: true }, frame);
  close(state.stats.damageDealt, 100 * state.player.overdriveDamage * 1.3);
  assert.equal(state.resonance.charge, 0, 'the burst cannot recharge itself');
  state.levelupPending = true;
  advance(state, 10);
  assert.equal(state.resonance.active, 6);
  state.levelupPending = false;
  advance(state, 59);
  state.enemyProjectiles.push(shot(state.player));
  advance(state, 1);
  close(state.stats.damageTaken, 60);
  advance(state, 300);
  assert.equal(state.resonance.active, 0);
  state.enemyProjectiles.push(shot(state.player));
  advance(state, 1);
  close(state.stats.damageTaken, 160);
});

test('a Mika burst follows the party through a tag without changing effect or color', () => {
  const state = bossFight({ characterId: 'mika', partyCharacterIds: ['mika', 'aegis'] });
  state.player.hp = 100;
  state.resonance.charge = 100;
  stepSwarm(state, { dashPressed: true }, frame);
  const color = state.resonance.color;
  stepSwarm(state, { tagPressed: true }, frame);
  advance(state, 59);
  assert.equal(state.player.characterId, 'aegis');
  assert.equal(state.resonance.color, color);
  close(state.player.hp, 100 + state.player.maxHp * 0.02);
  advance(state, 300);
  close(state.player.hp, 100 + state.player.maxHp * 0.12);
  assert.equal(state.resonance.profile, 'aegis');
  assert.notEqual(state.resonance.color, color);
});

test('sword speed, Vesper movement and Nox skill acceleration affect independent clocks and projected HUD times', () => {
  const sword = bossFight({ mainWeaponId: 'beam-sword' });
  const vesper = bossFight({ characterId: 'vesper' });
  const nox = bossFight({ characterId: 'nox' });
  nox.manualAbilities.empPulse.cooldown = 20;
  for (const state of [sword, vesper, nox]) {
    state.resonance.charge = 100;
    stepSwarm(state, { dashPressed: true }, frame);
    advance(state, 59);
  }
  close(sword.player.fireTimers.sword, 99 - 1.5);
  close(vesper.player.dashCooldown, vesper.player.dashMax - 59 * 2 * frame);
  close(getSwarmHud(vesper).player.dashCooldown, vesper.player.dashCooldown / 2);
  close(nox.manualAbilities.empPulse.cooldown, 18);
  close(getSwarmHud(nox).abilities.empPulse.cooldown, 18 - nox.resonance.active);
  close(nox.player.dashCooldown, nox.player.dashMax - 59 * frame);
});

test('Yuna support is bounded and restricted to campaign sorties where it was earned', () => {
  for (const options of [
    {}, { combatBonuses: { yunaLink: 2 } },
    { expedition: true, combatBonuses: { yunaLink: '2' } },
    { expedition: true, combatBonuses: { yunaLink: 1.5 } },
    { expedition: true, combatBonuses: { yunaLink: -2 } },
    { expedition: true, combatBonuses: { yunaLink: 3, signalContract: 1 } },
  ]) {
    const state = createSwarmState({ random: () => 0.5, ...options });
    state.resonance.charge = 100;
    stepSwarm(state, { dashPressed: true }, frame);
    advance(state, 12);
    assert.equal(state.stats.resonanceBursts, 1);
    assert.equal(state.stats.yunaPulses, 0);
    assert.equal(getSwarmHud(state).resonance.yunaLink, 0);
  }
  const capped = bossFight({ combatBonuses: { yunaLink: 10 } });
  assert.equal(capped.resonance.yunaLink, 3);
  stepSwarm(capped, { dashPressed: true }, frame);
  advance(capped, 12);
  assert.equal(capped.stats.yunaPulses, 0, 'an ordinary dash never triggers support');
});

test('a charged dash lands before the sonar pulse. Three link ranks scale range, boss damage and repair', () => {
  for (const rank of [1, 2, 3]) {
    const state = bossFight({ combatBonuses: { yunaLink: rank } });
    const origin = state.player.x;
    const radius = 310 + 60 * rank;
    state.boss.x = origin + radius + state.boss.radius + 75;
    state.player.hp = 180;
    state.resonance.charge = 100;
    stepSwarm(state, { dashPressed: true, right: true }, frame);
    advance(state, 8);
    assert.equal(state.stats.yunaPulses, 0);
    state.levelupPending = true;
    advance(state, 10);
    assert.equal(state.stats.yunaPulses, 0);
    state.levelupPending = false;
    advance(state, 1);
    const pulse = drainSwarmEvents(state).find(e => e.type === 'yunaPulse');
    assert.equal(pulse.x, state.player.x);
    assert.ok(pulse.x > origin + 100);
    assert.equal(pulse.rank, rank);
    assert.equal(pulse.radius, radius);
    assert.equal(pulse.hits, 1);
    close(state.player.hp, 180 + state.player.maxHp * (rank + 2) / 100);
    close(state.stats.damageDealt, (130 + rank * 130) * 2 * state.player.overdriveDamage * 1.3);
    assert.equal(state.stats.allyDamageEvents, 1);
    assert.ok(getSwarmHud(state).resonance.pulseTime > 0);
    assert.ok(state.shockwaves.some(w => w.type === 'yunaPulse' && w.maxRadius === radius));
    advance(state, 180);
    stepSwarm(state, { dashPressed: true }, frame);
    advance(state, 11);
    assert.equal(state.stats.yunaPulses, 1, 'another dash during a burst cannot trigger it twice');
  }
});

test('sonar only affects live targets in range and credits its kills as support', () => {
  const state = createSwarmState({ expedition: true, random: () => 0.5, combatBonuses: { yunaLink: 2 } });
  for (const key of Object.keys(state.player.fireTimers)) state.player.fireTimers[key] = 99;
  const [near, far] = state.enemies;
  state.enemies = [near, far];
  for (const [enemy, dx] of [[near, 200], [far, -450]]) {
    Object.assign(enemy, { x: state.player.x + dx, y: state.player.y, spawnDelay: 0, disabledTimer: 10 });
  }
  state.resonance.charge = 100;
  stepSwarm(state, { dashPressed: true, right: true }, frame);
  advance(state, 10);
  assert.equal(near.dead, true);
  assert.equal(far.hp, far.maxHp);
  assert.equal(state.stats.supportKills, 1);
  assert.equal(state.stats.shots, 0);
  assert.equal(state.player.hp, state.player.maxHp);
});
