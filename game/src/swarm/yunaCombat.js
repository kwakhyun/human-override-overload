import { CHARACTER_SKILL_LOADOUTS } from '../game/content/characterSkills.js';
import { constrainTerrainActor } from '../game/content/regionalTerrain.js';

export const YUNA_MANUAL_ACTIVE_ABILITIES = Object.freeze(Object.fromEntries(
  CHARACTER_SKILL_LOADOUTS.yuna.skills.map(skill => [skill.runtimeKey, Object.freeze({
    id: skill.id, key: skill.slot, name: skill.name, nameKo: skill.koreanName, baseCooldown: skill.baseCooldown,
  })]),
));
const MINT = '#75ffdf';
const AMBER = '#ffd580';
// At base cadence, four direct hits plus one echo average 237 damage/s
// against one stationary target, close to Aegis' rifle (234 damage/s).
const HARPOON_DAMAGE = 51;
const TOW_DELAY = 0.42;

export function fireHarpoons(state, attackSpeed, fireBulletFan) {
  const { player } = state;
  if (player.fireTimers.harpoon > 0) return;
  const count = Math.min(5, player.multishot + Math.max(0, player.overdriveTier - 1));
  fireBulletFan(state, 'sonarHarpoon', count, (count - 1) * 0.105, 1120, HARPOON_DAMAGE, 8, 1.45, {
    pierce: 2, color: MINT,
  });
  player.fireTimers.harpoon += Math.max(0.075, 0.29 * attackSpeed);
}

function effect(state, type, x, y, radius, duration, color) {
  const entry = { type, x, y, radius, color, life: duration, maxLife: duration, pulses: 0 };
  // Never drop a timed ability to make room for a passive hit indicator.
  if (type !== 'tidalEcho' || state.yunaEffects.length < 16) state.yunaEffects.push(entry);
  return entry;
}

function wave(state, origin, radius, duration, width) {
  const { type, x, y, color } = origin;
  state.shockwaves.push({ type, x, y, maxRadius: radius, color, width, life: duration, maxLife: duration });
}

function echo(state, x, y, radius, damage, amplified, { damageArea, emit, confirmCombo }) {
  const origin = effect(state, 'tidalEcho', x, y, radius, 0.45, amplified ? AMBER : MINT);
  const bonus = (1 + state.resonance.yunaLink * 0.1) * (amplified ? 1.5 : 1);
  const hits = damageArea(state, x, y, radius, damage * bonus, 'tidalEcho');
  wave(state, origin, radius, 0.45, amplified ? 10 : 5);
  state.stats.tidalEchoes += 1;
  emit(state, 'tidalEcho', { x, y, radius, color: origin.color, hits, amplified });
  if (hits && amplified) confirmCombo(state, '메아리 증폭', 'yuna');
}

// Called by the accuracy ledger, once per projectile even across several
// pierced targets. A shot in flight keeps its original damage after a tag.
export function registerHarpoonHit(state, projectile, api) {
  const { player, resonance } = state;
  player.yunaEcho += resonance.active && resonance.profile === 'yuna' ? 2 : 1;
  if (player.yunaEcho < player.yunaEchoMax) return;
  player.yunaEcho -= player.yunaEchoMax;
  echo(state, projectile.x, projectile.y, 178, projectile.damage * 1.4, false, api);
  // A beacon returns one charge on the first full harpoon cycle inside
  // its scan. The tow's own echo cannot replenish the meter.
  const beacon = state.yunaEffects.find(field => field.type === 'sonarBeacon' && !field.returned && field.life > 0
    && Math.hypot(field.x - projectile.x, field.y - projectile.y) <= field.radius);
  if (beacon) {
    beacon.returned = true;
    player.yunaEcho += 1;
    api.confirmCombo(state, '메아리 회수', 'yuna');
  }
}

// Use one clamped aim point for the bonus indicator and the actual cast.
export function sonarTarget(state, arena) {
  const { aim } = state;
  const targetX = Math.max(arena.left + 24, Math.min(arena.right - 24, aim.x));
  const targetY = Math.max(arena.top + 24, Math.min(arena.bottom - 24, aim.y));
  const amplified = state.yunaEffects.some(other => other.type === 'sonarBeacon' && other.life > 0
    && Math.hypot(other.x - targetX, other.y - targetY) <= other.radius);
  return { targetX, targetY, amplified };
}

export function castYunaSkill(state, ability, arena, api) {
  const { player } = state;
  const type = YUNA_MANUAL_ACTIVE_ABILITIES[ability].id;
  const { targetX, targetY, amplified } = sonarTarget(state, arena);
  let field;
  if (type === 'sonarBeacon') {
    field = effect(state, type, targetX, targetY, 245, 4, MINT);
    player.yunaEcho = Math.min(player.yunaEchoMax - 1, player.yunaEcho + 2);
  } else if (type === 'rescueBuoy') {
    field = effect(state, type, player.x, player.y, 265, 5, AMBER);
    player.yunaShield = 100;
    player.yunaShieldTimer = field.life;
    for (const bullet of state.enemyProjectiles) {
      if (Math.hypot(bullet.x - player.x, bullet.y - player.y) <= field.radius) bullet.dead = true;
    }
    wave(state, field, field.radius, 0.52, 6);
    api.addText(state, '구조 부표 · 보호막 +100', player.x, player.y - 56, AMBER);
  } else if (type === 'tidalTow') {
    field = effect(state, type, targetX, targetY, 345, 0.6, MINT);
    field.amplified = amplified;
    if (field.amplified) field.color = AMBER;
    wave(state, field, field.radius, TOW_DELAY, 4);
  } else {
    field = effect(state, type, player.x, player.y, 630, 2.2, '#acdeff');
    const heal = Math.min(player.maxHp - player.hp, player.maxHp * 0.08);
    player.hp += heal;
    state.stats.ultimateCasts += 1;
    api.addText(state, heal >= 0.5 ? `고래의 노래 · 회복 +${Math.round(heal)}` : '고래의 노래', player.x, player.y - 70, field.color);
  }
  field.power = player.damageMultiplier * player.weaponDamageMultiplier;
  const { x, y, radius, maxLife: duration, color } = field;
  api.emit(state, 'yunaManualAbility', { ability: type, x, y, radius, duration, color, amplified: !!field.amplified });
  api.commitManualAbility(state, ability, { x, y, radius, duration });
}

function towEnemies(state, field, dt) {
  if (state.phase !== 'swarm') return;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.isMidBoss || enemy.spawnDelay > 0) continue;
    const dx = field.x - enemy.x, dy = field.y - enemy.y;
    const distance = Math.hypot(dx, dy);
    if (distance > field.radius + enemy.radius || distance <= enemy.radius + 12) continue;
    const pull = Math.min(distance - enemy.radius - 12, dt * 540) / distance;
    const fromX = enemy.x, fromY = enemy.y;
    enemy.x += dx * pull;
    enemy.y += dy * pull;
    constrainTerrainActor(state, enemy, fromX, fromY);
  }
}

export function updateYunaEffects(state, dt, api) {
  const { player, yunaEffects } = state;
  // A tow can append an echo. Leave that new effect at full life this tick.
  const count = yunaEffects.length;
  for (let i = 0; i < count; i++) {
    const field = yunaEffects[i];
    const elapsed = field.maxLife - field.life;
    field.life = Math.max(0, field.life - dt);
    if (field.life < 1e-8) field.life = 0;
    if (field.type === 'rescueBuoy' || field.type === 'whaleSong') {
      field.x = player.x;
      field.y = player.y;
    }
    const { type, x, y, radius, power } = field;
    if (type === 'rescueBuoy') {
      if (player.yunaShield <= 0) field.life = 0;
      player.yunaShieldTimer = field.life;
      if (!field.life) player.yunaShield = 0;
    } else if (type === 'sonarBeacon' && field.pulses < 4 && elapsed + 1e-8 >= field.pulses) {
      field.pulses += 1;
      for (const enemy of state.enemies) {
        if (!enemy.dead && enemy.spawnDelay <= 0 && Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius) {
          enemy.slow = Math.max(enemy.slow || 0, 1.1);
        }
      }
      api.damageArea(state, x, y, radius, 84 * power, type);
      wave(state, field, radius, 0.78, 4);
    } else if (type === 'tidalTow' && !field.pulses) {
      towEnemies(state, field, Math.min(dt, TOW_DELAY - elapsed));
      if (elapsed + dt >= TOW_DELAY) {
        field.pulses = 1;
        echo(state, x, y, radius, 620 * power, field.amplified, api);
      }
    } else if (type === 'whaleSong' && field.pulses < 3 && elapsed + 1e-8 >= field.pulses * 0.68) {
      const reach = radius - (2 - field.pulses) * 100;
      field.pulses += 1;
      api.damageArea(state, x, y, reach, 665 * power, type);
      wave(state, field, reach, 0.82, 10);
    }
  }
}
