import { activeTerrainSites, constrainTerrainActor, hasRegionalTerrain, steerTerrainEnemy, terrainContact } from '../game/content/regionalTerrain.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const TAU = Math.PI * 2;
export const ULTIMATE_BREAK = .65;

// Each approach has a second answer. All target positions are sampled once, at
// the first warning frame. Neither aim nor attack footprint follows the player.
const rotations = {
  gateBreaker: [
    ['gateRam', '관문 강타', '옆으로 이동', 1.24],
    ['gateVolley', '봉쇄 사격', '탄 사이로 이동', 1.08],
  ],
  glassHarrier: [
    ['glassCross', '십자 굴절', '대각선으로 이탈', 1.16],
    ['glassFan', '파편 부채', '탄 사이로 이동', 1.04],
  ],
  tideKeeper: [
    ['tidePool', '수압 분출', '원 밖으로 이동', 1.16],
    ['tideRing', '역류', '안쪽의 빈 원으로', 1.24],
  ],
  pressWarden: [
    ['pressSlam', '압착 낙하', '표시된 원 밖으로', 1.18],
    ['pressClamp', '협공 프레스', '두 줄 사이로', 1.08],
  ],
  thunderManta: [
    ['arcVolley', '전격 일제사격', '탄 사이로 이동', 1.04],
    ['arcCross', '교차 낙뢰', '낙뢰 범위 밖으로', 1.12],
  ],
  chimeraCustodian: [
    ['chimeraRush', '키메라 돌진', '측면으로 회피', 1.1],
    ['chimeraClaw', '변이 발톱', '발톱 틈으로 이동', 1.16],
  ],
  umbraSentinel: [
    ['umbraRing', '개기일식', '빈 원 안으로', 1.28],
    ['umbraLance', '광휘의 창', '빛줄기 사이로', 1.14],
  ],
  railReaper: [
    ['railSweep', '궤도 포격', '빈 궤도로 이동', 1.08],
    ['railMines', '연결 지뢰', '지뢰가 놓인 줄 밖으로', 1.16],
  ],
  crownJudge: [
    ['crownSeal', '집행 인장', '인장 밖으로 이동', 1.2],
    ['crownSpokes', '왕관의 살', '광선 사이로 이동', 1.24],
  ],
};

export function midBossEntrance(state, gates, arena) {
  const player = state.player;
  const sites = hasRegionalTerrain(state) ? activeTerrainSites(state) : [];
  let best, bestScore = -Infinity;
  for (let i = 0; i < gates.length; i++) {
    const gate = gates[(state.surgeIndex + 2 + i) % gates.length];
    const scale = 434 / Math.hypot(gate.offsetX, gate.offsetY);
    const point = {
      x: clamp(player.x + gate.offsetX * scale, arena.left + 124, arena.right - 124),
      y: clamp(player.y + gate.offsetY * scale, arena.top + 124, arena.bottom - 124),
    };
    const dist = Math.hypot(player.x - point.x, player.y - point.y);
    const obstructed = terrainContact(player.x, player.y, point.x, point.y, 12, sites);
    const blocked = terrainContact(point.x, point.y, point.x, point.y, 76, sites);
    const score = dist - (obstructed ? 200 : 0) - (blocked ? 520 : 0) - Math.max(0, Math.abs(player.y - point.y) - 290);
    if (score > bestScore) { bestScore = score; best = point; }
    if (score > 430) break;
  }
  return best;
}

export function midBossEvent(enemy) {
  return {
    id: enemy.midBossId, enemyId: enemy.id, name: enemy.name, koreanName: enemy.koreanName,
    color: enemy.color, x: enemy.x, y: enemy.y,
  };
}

function patternFor(state, enemy, arena) {
  const p = state.player;
  const angle = Math.atan2(p.y - enemy.y, p.x - enemy.x);
  const rotation = rotations[enemy.combatRole];
  const [type, nameKo, advice, duration] = rotation[enemy.patternIndex % rotation.length];
  const circles = [], lanes = [], rays = [];
  const circle = (x, y, radius, innerRadius = 0) => circles.push({
    x, y, radius, innerRadius, collisionRadius: radius + p.radius, collisionInnerRadius: Math.max(0, innerRadius - p.radius),
  });
  const lane = (startX, startY, endX, endY, halfWidth) => lanes.push({
    startX, startY, endX, endY, halfWidth, collisionHalfWidth: halfWidth + p.radius,
  });
  const line = (x, y, direction, reach, width) => {
    const dx = Math.cos(direction) * reach, dy = Math.sin(direction) * reach;
    lane(x - dx, y - dy, x + dx, y + dy, width);
  };
  const fan = (count, spread, speed) => {
    for (let i = -count; i <= count; i++) {
      rays.push({ x: enemy.x, y: enemy.y, angle: angle + spread * i, speed, radius: 7 });
    }
  };
  const nx = Math.cos(angle), ny = Math.sin(angle);
  switch (type) {
    case 'gateRam':
      lane(enemy.x, enemy.y, enemy.x + nx * 940, enemy.y + ny * 940, 74);
      break;
    case 'gateVolley':
      fan(1, .32, 445);
      break;
    case 'glassCross':
      line(p.x, p.y, 0, 430, 45);
      line(p.x, p.y, Math.PI / 2, 430, 45);
      break;
    case 'glassFan':
      fan(3, .25, 500);
      break;
    case 'tidePool':
      for (const offset of [-240, 0, 240]) circle(p.x - ny * offset, p.y + nx * offset, 110);
      break;
    case 'tideRing':
      circle(p.x, p.y, 520, 157);
      break;
    case 'pressSlam':
      circle(p.x, p.y, 175);
      break;
    case 'pressClamp':
      for (const offset of [0, 246]) line(p.x - ny * offset, p.y + nx * offset, angle, 600, 72);
      break;
    case 'arcVolley':
      fan(2, .205, 560);
      break;
    case 'arcCross':
      line(p.x, p.y, angle + .74, 530, 40);
      line(p.x, p.y, angle - .74, 530, 40);
      circle(p.x, p.y, 98);
      break;
    case 'chimeraRush': {
      const edgeX = nx === 0 ? Infinity : ((nx > 0 ? arena.right : arena.left) - enemy.x) / nx;
      const edgeY = ny === 0 ? Infinity : ((ny > 0 ? arena.bottom : arena.top) - enemy.y) / ny;
      const length = Math.min(840, Math.hypot(p.x - enemy.x, p.y - enemy.y) + 174, edgeX, edgeY);
      const endX = enemy.x + nx * length;
      const endY = enemy.y + ny * length;
      const contact = hasRegionalTerrain(state) && terrainContact(
        enemy.x, enemy.y, endX, endY, enemy.radius, activeTerrainSites(state),
      );
      const t = contact ? Math.max(0, contact.t - .001) : 1;
      lane(enemy.x, enemy.y, enemy.x + (endX - enemy.x) * t, enemy.y + (endY - enemy.y) * t, enemy.radius + 13);
      break;
    }
    case 'chimeraClaw':
      for (const shift of [-.52, 0, .52]) {
        lane(enemy.x, enemy.y, enemy.x + Math.cos(angle + shift) * 565, enemy.y + Math.sin(angle + shift) * 565, 33);
      }
      break;
    case 'umbraRing':
      // The eye opens on the approach to the sentinel, even when it is off-centre.
      circle(p.x - nx * 202, p.y - ny * 202, 510, 144);
      break;
    case 'umbraLance':
      line(p.x, p.y, angle, 760, 52);
      for (const sign of [-1, 1]) circle(p.x - ny * 270 * sign, p.y + nx * 270 * sign, 95);
      break;
    case 'railSweep':
      for (const offset of [-236, 0, 236]) line(p.x, p.y + offset, 0, 900, 52);
      break;
    case 'railMines':
      for (let i = -2; i <= 2; i++) circle(p.x + i * 184, p.y + i * 62, 98);
      break;
    case 'crownSeal':
      circle(p.x, p.y, 124);
      for (let i = 0; i < 3; i++) {
        const a = angle + i * TAU / 3;
        circle(p.x + Math.cos(a) * 273, p.y + Math.sin(a) * 273, 96);
      }
      break;
    case 'crownSpokes':
      for (let i = 0; i < 3; i++) line(p.x, p.y, angle + i * TAU / 6, 615, 37);
      break;
  }
  return {
    type, nameKo, advice, phase: 'warning', life: duration, maxLife: duration,
    color: enemy.color, geometry: { circles, lanes, rays },
    signature: enemy.patternIndex % 2 ? type.replace(/([A-Z])/g, ' $1').toUpperCase() : enemy.signature,
  };
}

function setPhase(enemy, phase, seconds) {
  enemy.specialState = phase;
  enemy.specialTimer = enemy.specialDuration = seconds;
  enemy.attackTimer = seconds;
  enemy.attackState = phase;
  enemy.animationState = phase === 'stagger' ? 'hit' : phase === 'recover' ? 'idle' : 'attack';
  enemy.vx = enemy.vy = 0;
  enemy.moveBlend = 0;
}

function openCore(enemy, stagger) {
  setPhase(enemy, stagger ? 'stagger' : 'recover', stagger ? 2 : 1.2);
  enemy.activePattern = null;
  enemy.strafeDirection *= -1;
  enemy.breakValue = stagger ? 1 : 0;
  enemy.counterReady = true;
}

function addBreak(state, enemy, fraction, emit, burst) {
  enemy.breakValue = Math.min(1, enemy.breakValue + fraction);
  if (enemy.breakValue < 1) return;
  const pattern = enemy.activePattern;
  openCore(enemy, true);
  burst(state, enemy.x, enemy.y, '#99f4ff', 18, 245, .48, 6);
  emit(state, 'midBossBroken', {
    ...midBossEvent(enemy), signature: pattern.signature, pattern: pattern.type, duration: enemy.specialDuration,
  });
}

// Armour absorbs the peak of a multi-hit burst without an invulnerability
// timer. Sustained fire still chips the hull, and a fresh opening always
// rewards the first follow-up hit, even from a low-rank weapon.
export function midBossDamage(state, enemy, damage, emit, burst, source) {
  const multiplier = enemy.specialState === 'stagger' ? 2 : enemy.specialState === 'recover' ? 1.45 : 1;
  const raw = damage * multiplier;
  const direct = Math.min(raw, enemy.damageReserve);
  enemy.damageReserve -= direct;
  const spill = raw - direct;
  let dealt = direct + .04 * spill / (1 + spill / enemy.maxHp);
  if (enemy.specialState === 'windup') {
    const pattern = enemy.activePattern;
    const counter = dealt > 0 && source && source === pattern.armedUltimate;
    if (counter) {
      pattern.armedUltimate = null;
      pattern.countered = true;
      emit(state, 'midBossCounter', { ...midBossEvent(enemy), ability: source, pattern: pattern.type });
    }
    addBreak(state, enemy, dealt / (enemy.maxHp * .16) + (counter ? ULTIMATE_BREAK : 0), emit, burst);
  } else if (enemy.counterReady) {
    enemy.counterReady = false;
    dealt += enemy.maxHp * .06;
    burst(state, enemy.x, enemy.y, enemy.color, 10, 165, .38, 5);
  }
  return dealt;
}

function strike(state, enemy, api) {
  const pattern = enemy.activePattern;
  const { circles, lanes, rays } = pattern.geometry;
  const p = state.player;
  const rush = pattern.type === 'chimeraRush';
  let hit = false, projectiles = 0;
  if (rush) {
    setPhase(enemy, 'rush', .64);
    pattern.phase = 'active';
    pattern.life = pattern.maxLife = enemy.specialDuration;
    enemy.specialHit = false;
  } else {
    const inside = circles.some(c => {
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      return d >= c.collisionInnerRadius && d <= c.collisionRadius;
    }) || lanes.some(l => api.pointLineDistance(p.x, p.y, l.startX, l.startY, l.endX, l.endY) <= l.collisionHalfWidth);
    if (inside) hit = api.damagePlayer(state, enemy.damage, pattern.type, { critical: true, invulnerability: .62, hitStun: .21 });
    for (const ray of rays) {
      const kind = pattern.type === 'arcVolley' ? 'thunderArc' : 'enemy';
      if (api.pushEnemyProjectile(state, ray.x, ray.y, ray.angle, ray.speed, enemy.damage * .83, kind, ray.radius, 2.35)) {
        projectiles++;
      }
    }
    enemy.recoil = 1;
    openCore(enemy, false);
  }
  api.emit(state, 'midBossAttack', {
    ...midBossEvent(enemy), signature: pattern.signature, pattern: pattern.type, geometry: pattern.geometry,
    phase: rush ? 'rush' : 'impact', radius: circles[0]?.radius, hit, projectiles,
  });
}

function advanceRush(state, enemy, api) {
  const lane = enemy.activePattern.geometry.lanes[0];
  const fraction = 1 - enemy.specialTimer / enemy.specialDuration;
  const x = lane.startX + (lane.endX - lane.startX) * fraction;
  const y = lane.startY + (lane.endY - lane.startY) * fraction;
  const p = state.player;
  if (!enemy.specialHit && api.pointLineDistance(p.x, p.y, enemy.x, enemy.y, x, y) <= lane.collisionHalfWidth) {
    enemy.specialHit = api.damagePlayer(state, enemy.damage * 1.12, 'chimeraRush', { critical: true, invulnerability: .68, hitStun: .22 });
  }
  enemy.x = x;
  enemy.y = y;
  if (!enemy.specialTimer) openCore(enemy, false);
}

export function updateMidBoss(state, enemy, dt, arena, api) {
  const p = state.player;
  const disabled = enemy.disabledTimer > 0;
  enemy.disabledTimer = 0;
  enemy.hitStun = 0;
  const exposed = enemy.specialState === 'recover' || enemy.specialState === 'stagger';
  enemy.damageReserve = Math.min(.105 * enemy.maxHp, enemy.damageReserve + dt * enemy.maxHp * (exposed ? .194 : .138));
  enemy.specialTimer = Math.max(0, enemy.specialTimer - dt);
  if (enemy.activePattern) enemy.activePattern.life = enemy.specialTimer;
  if (enemy.specialState === 'windup') {
    enemy.animationState = 'attack';
    if (disabled) addBreak(state, enemy, .48, api.emit, api.burst);
    if (enemy.activePattern && !enemy.specialTimer) strike(state, enemy, api);
    return;
  }
  if (enemy.specialState === 'rush') {
    enemy.animationState = 'attack';
    advanceRush(state, enemy, api);
    return;
  }
  if (exposed) {
    enemy.animationState = enemy.specialState === 'stagger' ? 'hit' : 'idle';
    if (!enemy.specialTimer) {
      enemy.specialState = enemy.attackState = 'idle';
      enemy.counterReady = false;
      enemy.breakValue = 0;
      enemy.specialCooldown = .68;
    }
    return;
  }

  const dx = p.x - enemy.x, dy = p.y - enemy.y;
  const distance = Math.hypot(dx, dy);
  enemy.angle = Math.atan2(dy, dx);
  enemy.specialCooldown = Math.max(0, enemy.specialCooldown - dt);
  if (!enemy.specialCooldown && distance < 745) {
    const pattern = patternFor(state, enemy, arena);
    enemy.patternIndex++;
    enemy.activePattern = pattern;
    setPhase(enemy, 'windup', pattern.maxLife);
    api.emit(state, 'midBossTelegraph', {
      ...midBossEvent(enemy), signature: pattern.signature, pattern: pattern.type, geometry: pattern.geometry,
      duration: pattern.maxLife, radius: pattern.geometry.circles[0]?.radius,
    });
    return;
  }

  const strafe = ['thunderManta', 'glassHarrier', 'railReaper'].includes(enemy.combatRole);
  const obstructed = hasRegionalTerrain(state) && terrainContact(enemy.x, enemy.y, p.x, p.y, 7, activeTerrainSites(state));
  const speed = (distance > 670 ? 460 : obstructed ? 294 : enemy.speed) * (enemy.slow > 0 ? .55 : 1);
  const approaching = distance > 560 || obstructed;
  const closing = approaching ? 1 : clamp((distance - (strafe ? 330 : 174)) / 145, -.28, 1);
  const sidestep = approaching ? 0 : enemy.strafeDirection * (strafe ? .9 : .34);
  const nx = Math.cos(enemy.angle), ny = Math.sin(enemy.angle);
  enemy.vx = (nx * closing - ny * sidestep) * speed;
  enemy.vy = (ny * closing + nx * sidestep) * speed;
  steerTerrainEnemy(state, enemy);
  const x = enemy.x, y = enemy.y;
  enemy.x = clamp(x + enemy.vx * dt, arena.left, arena.right);
  enemy.y = clamp(y + enemy.vy * dt, arena.top, arena.bottom);
  constrainTerrainActor(state, enemy, x, y);
  enemy.moveBlend = Math.min(1, Math.hypot(enemy.vx, enemy.vy) / speed);
  enemy.animationState = 'move';
}
