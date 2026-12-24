import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chooseLevelReward, createSwarmState, drainSwarmEvents, enterBossRoom,
  getSwarmHud, setSwarmAim, stepSwarm, YUNA_MANUAL_ACTIVE_ABILITIES,
} from '../src/swarm/engine.js';
import {
  createSignalLaunch, resolveSignalLeg, SIGNAL_TEAMS, summarizeSignals,
} from '../src/operations/signalRun.js';
import { resolveEventSound } from '../src/ui/combat/combatPresentation.js';

const dt = 1 / 60;
const launch = {
  characterId: 'yuna', yunaUnlocked: true, partyCharacterIds: ['yuna', 'aegis'],
  characterSkillRanks: { yuna: 3 }, expedition: true,
};
const abilities = Object.keys(YUNA_MANUAL_ACTIVE_ABILITIES);
const casts = ['sonarBeacon', 'rescueBuoy', 'tidalTow', 'whaleSong'];
const pressAll = Object.fromEntries(abilities.map(key => [key + 'Pressed', true]));

// Isolate one action using the normal collision, ability and damage pipeline.
function range(options = {}, count = 1) {
  const state = createSwarmState({ ...launch, random: () => 0.5, ...options });
  const { player } = state;
  state.enemies.length = count;
  state.spawnedEnemies = state.enemyBudget;
  state.enemies.forEach((enemy, i) => Object.assign(enemy, {
    x: player.x + 150 + i * 110, y: player.y, hp: 100000, maxHp: 100000,
    disabledTimer: 99, spawnDelay: 0,
  }));
  for (const key of Object.keys(player.fireTimers)) player.fireTimers[key] = 99;
  setSwarmAim(state, player.x + 150, player.y);
  drainSwarmEvents(state);
  return state;
}

function advance(state, frames, input = {}) {
  for (let i = 0; i < frames; i++) stepSwarm(state, input, dt);
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' should equal ' + expected);
}

test('tow indicator tracks the exact beacon area, expires and never announces a locked or spent skill', () => {
  const state = range();
  const bonus = () => getSwarmHud(state).abilities.stratosRun.amplified;
  assert.equal(bonus(), false);
  advance(state, 1, {empPulsePressed:true});
  assert.equal(bonus(), true);
  setSwarmAim(state, state.player.x - 410, state.player.y);
  assert.equal(bonus(), false);
  setSwarmAim(state, state.player.x + 150, state.player.y);
  assert.equal(bonus(), true);
  advance(state, 1, {stratosRunPressed:true});
  assert.equal(bonus(), false);
  const expired = range();
  advance(expired, 1, {empPulsePressed:true});
  advance(expired, 245);
  assert.equal(getSwarmHud(expired).abilities.stratosRun.amplified, false);
  const locked = range({characterSkillRanks:{yuna:1}});
  advance(locked, 1, {empPulsePressed:true});
  assert.equal(getSwarmHud(locked).abilities.stratosRun.amplified, false);
});

test('Yuna requires a sortie unlock and grades 0–3 unlock exactly one additional manual skill each', () => {
  const locked = range({ yunaUnlocked: false });
  assert.deepEqual(locked.player.tagRoster, ['aegis']);
  assert.equal(locked.player.mainWeaponId, 'pulse-rifle');
  for (let grade = 0; grade <= 3; grade++) {
    const state = range({ characterSkillRanks: { yuna: grade } });
    const hud = getSwarmHud(state);
    assert.equal(hud.player.mainWeaponId, 'sonarHarpoon');
    assert.equal(hud.player.maxHp, 344);
    assert.deepEqual(abilities.map(key => hud.abilities[key].id), casts);
    assert.deepEqual(abilities.map(key => hud.abilities[key].maxCooldown), [12, 22, 25, 64]);
    assert.deepEqual(abilities.map(key => hud.abilities[key].available), casts.map((_, i) => i <= grade));
    stepSwarm(state, pressAll, dt);
    const events = drainSwarmEvents(state);
    const vfx = events.filter(e => e.type === 'yunaManualAbility');
    assert.deepEqual(vfx.map(e => e.ability), casts.slice(0, grade + 1));
    assert.deepEqual(vfx.map(resolveEventSound), casts.slice(0, grade + 1));
    assert.ok(vfx.every(e => Number.isFinite(e.x + e.y) && e.duration > 0 && e.radius > 0 && e.color));
    assert.deepEqual(events.filter(e => e.reason === 'locked').map(e => e.ability), casts.slice(grade + 1));
    stepSwarm(state, pressAll, dt);
    assert.equal(drainSwarmEvents(state).filter(e => e.reason === 'cooldown').length, grade + 1);
    assert.deepEqual(casts.map(id => state.stats.activeAbilityCasts[id]), casts.map((_, i) => Number(i <= grade)));
  }
});

test('piercing harpoons count a landed projectile only once, echo on four hits, and never charge on a miss', () => {
  const state = range({}, 2);
  state.player.fireTimers.harpoon = 0;
  advance(state, 15);
  assert.equal(state.stats.projectileShots, 1);
  assert.equal(state.stats.projectileHits, 1);
  assert.equal(state.stats.projectileDamageEvents, 2);
  const first = getSwarmHud(state);
  assert.equal(first.player.yunaEcho, 1);
  assert.equal(first.player.yunaEchoMax, 4);
  advance(state, 50);
  const events = drainSwarmEvents(state);
  assert.equal(events.filter(e => e.type === 'shot' && e.kind === 'sonarHarpoon').length, 4);
  assert.equal(resolveEventSound(events.find(e => e.type === 'shot')), 'sonarHarpoon');
  assert.equal(resolveEventSound(events.find(e => e.type === 'tidalEcho')), 'tidalEcho');
  assert.equal(state.stats.projectileHits, 4);
  assert.equal(state.stats.tidalEchoes, 1);
  assert.equal(state.player.yunaEcho, 0);
  assert.equal(first.player.yunaEcho, 1, 'previous HUD snapshots stay detached');
  assert.equal(events.find(e => e.type === 'tidalEcho').hits, 2);
  close(state.stats.damageDealt, 2 * 51 * (4 + 1.4));
  setSwarmAim(state, state.player.x, state.player.y - 500);
  advance(state, 120);
  assert.ok(state.stats.projectileShots > 4);
  assert.equal(state.stats.projectileHits, 4);
  assert.equal(state.player.yunaEcho, 0);
  assert.equal(state.yunaEffects.length, 0);
});

test('link buffs only the echo component and remains disabled on trial even if the caller passes a campaign rank', () => {
  for (const trial of [false, true]) {
    const state = range({ combatBonuses: trial
      ? { signalContract: 1, signalPath: 1, yunaLink: 3 }
      : { yunaLink: 3 } });
    state.player.fireTimers.harpoon = 0;
    state.player.yunaEcho = 3;
    advance(state, 12);
    close(state.stats.damageDealt, 51 + 51 * 1.4 * (trial ? 1 : 1.3));
    assert.equal(state.stats.tidalEchoes, 1);
  }
});

test('resonance doubles only harpoon charge, crossing the threshold retains the extra charge', () => {
  const state = range();
  state.player.fireTimers.harpoon = 0;
  state.player.yunaEcho = 3;
  state.resonance.charge = 100;
  stepSwarm(state, { dashPressed: true, left: true }, dt);
  advance(state, 12);
  assert.equal(state.stats.resonanceBursts, 1);
  assert.equal(state.stats.projectileHits, 1);
  assert.equal(state.stats.tidalEchoes, 1);
  assert.equal(state.player.yunaEcho, 1);
  assert.equal(getSwarmHud(state).resonance.effect, '메아리 충전 2배');
});

test('sonar beacon slows and pulses exactly four times, never charging past three or ticking during reward selection', () => {
  const state = range();
  state.player.yunaEcho = 2;
  stepSwarm(state, { empPulsePressed: true }, dt);
  assert.equal(state.player.yunaEcho, 3);
  assert.ok(state.enemies[0].slow > 0);
  const field = state.yunaEffects[0];
  const life = field.life;
  state.levelupPending = true;
  advance(state, 70);
  close(field.life, life);
  assert.equal(state.stats.damageDealt, 84);
  state.levelupPending = false;
  advance(state, 240, { left: true });
  assert.equal(field.pulses, 4);
  assert.equal(state.stats.damageDealt, 4 * 84);
  assert.equal(state.yunaEffects.length, 0);
});

test('tow pulls before detonation, requires aiming inside the beacon to amplify, and applies exactly 10% per link', () => {
  for (let rank = 0; rank <= 3; rank++) {
    for (const offset of [0, 246]) {
      const state = range({ combatBonuses: { yunaLink: rank } });
      const enemy = state.enemies[0];
      const target = enemy.x;
      enemy.x += 210;
      setSwarmAim(state, target - offset, enemy.y);
      stepSwarm(state, { empPulsePressed: true }, dt);
      const initialDamage = state.stats.damageDealt;
      setSwarmAim(state, target, enemy.y);
      stepSwarm(state, { stratosRunPressed: true }, dt);
      advance(state, 21);
      assert.ok(enemy.x < target + 75 && enemy.x > target);
      assert.equal(state.stats.tidalEchoes, 0);
      advance(state, 8);
      const echo = drainSwarmEvents(state).find(e => e.type === 'tidalEcho');
      assert.equal(echo.amplified, offset === 0);
      close(state.stats.damageDealt - initialDamage, 620 * (1 + rank / 10) * (echo.amplified ? 1.5 : 1));
      assert.equal(state.player.yunaEcho, 2);
    }
  }
});

test('rescue buoy clears only local bullets once, follows movement and absorbs at most 100 HP', () => {
  const state = range({}, 0);
  const { player } = state;
  state.phase = 'boss';
  state.expedition.bossRoom = true;
  Object.assign(player, { x: 480, y: 540, invulnerability: 0 });
  Object.assign(state.boss, { x: 1390, y: 540, active: true, patternCooldown: 99 });
  const shot = (dx, damage = 65) => ({
    kind: 'pulse', x: player.x + dx, y: player.y, vx: 0, vy: 0, radius: 5, age: 0, life: 2, damage,
  });
  state.enemyProjectiles.push(shot(0), shot(265), shot(266));
  stepSwarm(state, { aegisWardPressed: true }, dt);
  assert.equal(state.enemyProjectiles.length, 1);
  assert.equal(getSwarmHud(state).player.yunaShield, 100);
  state.enemyProjectiles.push(shot(0));
  stepSwarm(state, {}, dt);
  assert.equal(player.yunaShield, 35);
  assert.equal(player.hp, player.maxHp);
  advance(state, 32, { down: true });
  close(state.yunaEffects[0].y, player.y);
  state.enemyProjectiles.push(shot(0));
  advance(state, 2);
  assert.equal(player.hp, player.maxHp - 30);
  assert.equal(player.yunaShieldTimer, 0);
  assert.equal(state.yunaEffects.length, 0);
});

test('whale song delivers three waves and one capped heal, rejecting targetless or repeated casts', () => {
  const empty = range({}, 0);
  empty.player.hp = 100;
  stepSwarm(empty, { helixTempestPressed: true }, dt);
  assert.equal(empty.player.hp, 100);
  assert.equal(empty.stats.ultimateCasts, 0);
  assert.ok(drainSwarmEvents(empty).some(e => e.ability === 'whaleSong' && e.reason === 'no-target'));
  for (const hp of [100, 340]) {
    const state = range();
    state.player.hp = hp;
    advance(state, 133, { helixTempestPressed: true });
    close(state.player.hp, Math.min(344, hp + 344 * 0.08));
    assert.equal(state.stats.damageDealt, 3 * 665);
    assert.equal(state.stats.ultimateCasts, 1);
    assert.equal(state.stats.activeAbilityCasts.whaleSong, 1);
    assert.equal(state.yunaEffects.length, 0);
  }
});

test('tag keeps shot power and temporary protection, restores the sword and never banks missed volleys', () => {
  const state = range({
    mainWeaponId: 'beam-sword', combatBonuses: { rifleDamageMultiplier: 1.2, swordDamageMultiplier: 2 },
  });
  const { player } = state;
  player.fireTimers.harpoon = 0;
  player.yunaEcho = 3;
  stepSwarm(state, { aegisWardPressed: true }, dt);
  stepSwarm(state, { tagPressed: true }, dt);
  assert.equal(player.mainWeaponId, 'beam-sword');
  assert.equal(getSwarmHud(state).abilities.empPulse.id, 'spectralSwordArray');
  assert.equal(state.manualAbilities.aegisWard.cooldown, 0);
  advance(state, 10, { right: true });
  close(state.stats.damageDealt, 51 * 1.2 * 2.4);
  assert.equal(player.yunaShield, 100);
  close(state.yunaEffects[0].x, player.x);
  advance(state, 300);
  assert.equal(player.yunaShield, 0);
  assert.equal(player.yunaShieldTimer, 0);
  player.tagCooldown = 0;
  stepSwarm(state, { tagPressed: true }, dt);
  assert.equal(player.mainWeaponId, 'sonarHarpoon');
  assert.ok(state.manualAbilities.aegisWard.cooldown > 16);
  advance(state, 10);
  assert.equal(state.stats.projectileShots, 2, 'one pre-tag harpoon and one on return');
});

test('a reserve Yuna respects a previously acquired fire-rate bonus through both tag directions', () => {
  const state = range({ characterId: 'vesper', partyCharacterIds: ['vesper', 'yuna'] });
  state.levelupPending = true;
  state.rewardOptions = [{ id: 'fireRate', rankGain: 1 }];
  assert.ok(chooseLevelReward(state, 'fireRate'));
  close(state.player.fireRateMultiplier, 0.84 / 1.08);
  stepSwarm(state, { tagPressed: true, empPulsePressed: true }, dt);
  assert.equal(state.player.characterId, 'yuna');
  close(state.player.fireRateMultiplier, 0.84);
  assert.equal(state.stats.activeAbilityCasts.sonarBeacon, 1);
  state.player.tagCooldown = 0;
  stepSwarm(state, { tagPressed: true }, dt);
  assert.equal(state.player.characterId, 'vesper');
  close(state.player.fireRateMultiplier, 0.84 / 1.08);
  assert.equal(state.manualAbilities.empPulse.cooldown, 0);
  assert.ok(state.manualAbilityBanks.yuna.empPulse.cooldown > 11);
});

// From deployment to debrief, only use the public input and reward APIs.
// Reuse a fixed seed to keep failures reproducible when tuning weapons.
function playSortie(options) {
  let seed = 42;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const state = createSwarmState({ random, expedition: true, ...options });
  const { player, boss } = state;
  const priorities = ['damage', 'multishot', 'chain', 'nova', 'fireRate'];
  for (let frame = 0; frame < 60 * 180 && state.status === 'running'; frame++) {
    if (state.levelupPending) {
      const pick = state.rewardOptions.find(o => priorities.includes(o.id)) ?? state.rewardOptions[0];
      assert.ok(chooseLevelReward(state, pick.id));
    }
    if (state.expedition.awaitingBossEntry) assert.ok(enterBossRoom(state));
    let target = state.phase === 'boss' ? boss : null;
    if (!target) {
      let distance = Infinity;
      for (const enemy of state.enemies) {
        if (enemy.dead || enemy.spawnDelay > 0) continue;
        const d = Math.hypot(enemy.x - player.x, enemy.y - player.y);
        if (d < distance) {
          target = enemy;
          distance = d;
        }
      }
    }
    if (target) setSwarmAim(state, target.x, target.y);
    const sequence = boss.bombSequence;
    const bomb = sequence?.bombs?.find(b => !b.defused && b.order === sequence.expectedOrder);
    const checkSkills = frame % 60 === 0;
    stepSwarm(state, {
      moveX: Math.cos(state.time * 0.6), moveY: Math.sin(state.time * 0.6),
      dashPressed: frame % 25 === 0 && state.resonance.charge >= 100,
      empPulsePressed: checkSkills && !!target, aegisWardPressed: checkSkills,
      stratosRunPressed: checkSkills && !!target,
      helixTempestPressed: checkSkills && !!target && Math.hypot(target.x - player.x, target.y - player.y) < 480,
      parryPressed: !!boss.parryWindow, bossMechanicClickX: bomb?.x, bossMechanicClickY: bomb?.y,
    }, dt);
    drainSwarmEvents(state);
  }
  const hud = getSwarmHud(state);
  assert.equal(hud.status, 'victory', options.regionId);
  assert.equal(state.killedEnemies, state.enemyBudget);
  assert.equal(hud.kills, state.enemyBudget + Number(Boolean(state.expedition.midBoss?.defeated)));
  assert.ok(hud.player.hp > 0 && boss.dead);
  assert.equal(hud.player.characterId, 'yuna');
  assert.ok(hud.stats.tidalEchoes > 0 && hud.stats.rewardsChosen > 0);
  assert.ok(hud.stats.projectileHits > 0 && hud.stats.projectileHits <= hud.stats.projectileShots);
  assert.ok(casts.every(id => hud.stats.activeAbilityCasts[id] > 0));
  return hud;
}

test('playable Yuna can finish the opening campaign with link support, including the bomb sequence', () => {
  const hud = playSortie({ ...launch, combatBonuses: { yunaLink: 1 } });
  assert.ok(hud.stats.yunaPulses > 0);
  assert.ok(hud.stats.bossBombsDefused > 0);
  assert.equal(hud.stats.bossBombFailures, 0);
});

test('Last Echo can complete all three dangerous legs with Yuna on trial and no external link perks', () => {
  const team = SIGNAL_TEAMS.findIndex(entry => entry.party[0] === 'yuna');
  const history = [];
  for (let leg = 0; leg < 3; leg++) {
    const options = createSignalLaunch(history, true, team);
    const hud = playSortie(options);
    assert.equal(hud.resonance.yunaLink, 0);
    assert.equal(hud.stats.yunaPulses, 0);
    history.push(resolveSignalLeg(options, hud));
  }
  const debrief = summarizeSignals(history);
  assert.ok(debrief.success);
  assert.equal(debrief.signals, 6);
  assert.equal(debrief.ending, 2);
});
