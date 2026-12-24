// Phase resonance belongs to the sortie, not an operative's ability bank.
// The operative who spends the charge determines the effect until it expires.
export const RESONANCE_SECONDS = 6;
const PERFECT_WINDOW = 0.18;
const BULLET_CLEAR_RADIUS = 280;
const CHAIN_WINDOW = 3;
const PROFILES = Object.freeze({
  aegis: { color: "#84edff", label: "피해 감소 40%" },
  sword: { color: "#9fffe2", label: "공격 속도 +50%" },
  mika: { color: "#ff9fde", label: "매초 체력 +2%" },
  vesper: { color: "#ffd18a", label: "대시 충전 2배" },
  nox: { color: "#ff8590", label: "스킬 충전 2배" },
  yuna: { color: "#75ffdf", label: "메아리 충전 2배" },
});

function profileFor(player) {
  return player.characterId === "aegis" && player.mainWeaponId === "beam-sword" ? "sword" : player.characterId;
}

export function createResonance(player, yunaLink) {
  const profile = profileFor(player);
  return {
    charge: 0, chain: 0, chainTime: 0, active: 0, perfect: 0,
    dodgeWindow: 0, originX: 0, originY: 0, profile, color: PROFILES[profile].color,
    yunaLink: Number.isInteger(yunaLink) ? Math.max(0, Math.min(3, yunaLink)) : 0,
    pulsePending: false, pulseTime: 0,
  };
}

export function resonanceHud(state) {
  const { charge, active, perfect, chain, profile, color, yunaLink, pulseTime } = state.resonance;
  return { charge, active, perfect, chain, color, yunaLink, pulseTime, effect: PROFILES[profile].label, duration: RESONANCE_SECONDS };
}

// Both accelerated clocks return to normal partway through a long cooldown.
// Report the actual wait to the player while retaining the bank's base units.
export function resonanceCooldown(meter, profile, cooldown) {
  return meter.profile === profile && meter.active > 0
    ? cooldown - Math.min(cooldown / 2, meter.active)
    : cooldown;
}

function countdown(seconds, dt) {
  const remaining = seconds - dt;
  return remaining > 1e-8 ? remaining : 0;
}

export function tickResonance(state, dt) {
  const { resonance: meter, player } = state;
  meter.dodgeWindow = countdown(meter.dodgeWindow, dt);
  meter.perfect = countdown(meter.perfect, dt);
  meter.pulseTime = countdown(meter.pulseTime, dt);
  meter.chainTime = countdown(meter.chainTime, dt);
  if (!meter.chainTime) meter.chain = 0;
  if (meter.active > 0) {
    if (meter.profile === "mika" && !player.dead) {
      player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.02 * Math.min(meter.active, dt));
    }
    meter.active = countdown(meter.active, dt);
  }
  if (!meter.active) {
    meter.profile = profileFor(player);
    meter.color = PROFILES[meter.profile].color;
  }
}

function eventPayload(state) {
  const { x, y, characterId } = state.player;
  return { x, y, characterId, color: state.resonance.color };
}

export function chargeResonance(state, points, emit) {
  const meter = state.resonance;
  if (meter.active || meter.charge >= 100 || state.status !== "running") return;
  meter.charge = Math.min(100, meter.charge + points);
  if (meter.charge === 100) emit(state, "resonanceReady", eventPayload(state));
}

export function recordChainKill(state, enemy, emit) {
  const meter = state.resonance;
  meter.chain += 1;
  meter.chainTime = CHAIN_WINDOW;
  state.stats.bestChain = Math.max(state.stats.bestChain, meter.chain);
  const points = meter.chain >= 15 ? 5 : meter.chain >= 5 ? 4 : 3;
  chargeResonance(state, enemy.isMidBoss ? 30 : enemy.elite ? 12 : points, emit);
}

export function beginResonanceDash(state, emit, addText) {
  const { resonance: meter, player } = state;
  // A previous hit, spawn shield or tag already protected this dash. Never
  // turn those frames into a free dodge. This runs before dash i-frames start.
  meter.dodgeWindow = player.invulnerability > 0 ? 0 : PERFECT_WINDOW;
  meter.originX = player.x;
  meter.originY = player.y;
  if (meter.charge < 100 || meter.active || state.expedition?.clearTransition) return;
  meter.active = RESONANCE_SECONDS;
  meter.charge = 0;
  meter.pulsePending = meter.yunaLink > 0;
  state.stats.resonanceBursts += 1;
  let cleared = 0;
  for (const bullet of state.enemyProjectiles) {
    if (bullet.dead) continue;
    const dx = bullet.x - player.x, dy = bullet.y - player.y;
    if (dx * dx + dy * dy > BULLET_CLEAR_RADIUS * BULLET_CLEAR_RADIUS) continue;
    bullet.dead = true;
    cleared += 1;
  }
  state.shockwaves.push({
    type: "resonanceBurst", x: player.x, y: player.y, color: meter.color,
    maxRadius: BULLET_CLEAR_RADIUS, life: 0.46, maxLife: 0.46, width: 8,
  });
  emit(state, "resonanceBurst", { ...eventPayload(state), cleared, radius: BULLET_CLEAR_RADIUS });
  addText(state, "공명 · 피해량 +30%", player.x, player.y - 84, meter.color, 1.1);
}

export function releaseYunaPulse(state, damageArea, emit, addText) {
  const { player, resonance: meter } = state;
  meter.pulsePending = false;
  if (player.dead || state.status !== "running") return;
  const { x, y } = player;
  const rank = meter.yunaLink;
  const radius = 310 + 60 * rank;
  const damage = 130 * (rank + 1) * player.damageMultiplier * (state.phase === "boss" ? 2 : 1);
  const hits = damageArea(state, x, y, radius, damage, "yunaPulse");
  const healed = Math.min(player.maxHp - player.hp, player.maxHp * (rank + 2) * 0.01);
  player.hp += healed;
  state.stats.yunaPulses += 1;
  meter.pulseTime = 1.35;
  const color = "#81ffce";
  state.shockwaves.push({
    type: "yunaPulse", x, y, maxRadius: radius, life: 0.78, maxLife: 0.78, color, width: 6,
  });
  emit(state, "yunaPulse", { x, y, rank, radius, color, hits, healed });
  addText(state, healed >= 0.5 ? `유나 · 회복 +${Math.round(healed)}` : "유나 · 소나 펄스", x, y - 32, color);
}

export function perfectDodge(state, emit, addText) {
  const { player, resonance: meter } = state;
  if (!meter.dodgeWindow || player.dead || state.status !== "running") return;
  // Consume the timing window once, even if a dense volley crosses the
  // player and the vacated space during the same simulation step.
  meter.dodgeWindow = 0;
  meter.perfect = 0.85;
  state.stats.perfectDodges += 1;
  player.dashCooldown = Math.max(0, player.dashCooldown - 0.8);
  chargeResonance(state, 30, emit);
  state.shockwaves.push({
    type: "perfectDodge", x: player.x, y: player.y, color: meter.color,
    maxRadius: 96, life: 0.28, maxLife: 0.28, width: 5,
  });
  emit(state, "perfectDodge", eventPayload(state));
  addText(state, "완벽 회피", player.x, player.y - 48, meter.color, 1.05);
}
