import { hasRegionalTerrain } from '../game/content/regionalTerrain.js';
import { chargeResonance } from './resonance.js';

const sq = n => n * n;
const distance2 = (a, b) => sq(a.x - b.x) + sq(a.y - b.y);
const live = enemy => !enemy.dead && !(enemy.spawnDelay > 0);
const inRange = (a, b, radius) => distance2(a, b) <= sq(radius);
const inLine = (actor, line, extra = 0) => {
  const dx = line.x2 - line.x, dy = line.y2 - line.y;
  const t = Math.max(0, Math.min(1, ((actor.x - line.x) * dx + (actor.y - line.y) * dy) / (dx * dx + dy * dy || 1)));
  return sq(actor.x - line.x - t * dx) + sq(actor.y - line.y - t * dy) <= sq(line.radius + extra);
};

function notice(state, emit, kind, text, point, targets = 0) {
  const t = state.terrain.tactics;
  t.notice = text;
  t.noticeUntil = state.time + 2.2;
  emit(state, 'terrainTactic', { kind, text, regionId: state.regionId, x: point.x, y: point.y, targets });
}

function trail(state, a, color, radius, b = a) {
  const trails = state.terrain.tactics.trails;
  if (trails.length >= 16) trails.shift();
  trails.push({ x: a.x, y: a.y, x2: b.x, y2: b.y, color, radius, born: state.time, until: state.time + .46 });
}

// An actual hostile projectile must cross the player's cover. Stray fire on
// the far side of the map and the player's own shots cannot arm a counter.
export function noteTerrainInterception(state, site, projectile) {
  const t = state.terrain?.tactics;
  if (!t || t.cover || state.time < t.coverReady || !hasRegionalTerrain(state)) return;
  const p = state.player;
  if (!inRange(p, site, site.radius + 260)) return;
  const speed = Math.hypot(projectile.vx, projectile.vy);
  if (!(speed > 0)) return;
  const nx = projectile.vx / speed, ny = projectile.vy / speed;
  if ((p.x - site.x) * nx + (p.y - site.y) * ny <= 0) return;
  const miss = Math.abs((p.x - projectile.px) * ny - (p.y - projectile.py) * nx);
  if (miss > p.radius + (projectile.radius || 0) + 25) return;
  t.cover = { x: p.x, y: p.y, nx: -ny, ny: nx, until: state.time + 2.8 };
  t.notice = '차폐 성공 · 옆으로 이동해 반격';
  t.noticeUntil = t.cover.until;
}

function strike(state, damageEnemy, enemy, power) {
  // Flat field damage scales less than enemy armor. Destruction cannot
  // recursively detonate another prop or bypass a mid-boss encounter.
  const scale = state.signalRun ? .8 : Math.sqrt(Math.max(1, state.difficultyScalar));
  damageEnemy(state, enemy, power * scale * (enemy.isMidBoss ? .5 : 1), 'terrain');
}

function volley(state, damageEnemy, origin, count, range, power, color) {
  // Select a bounded number of distinct targets without sorting the swarm.
  const victims = [];
  for (let i = 0; i < count; i++) {
    let best = null, bestDistance = sq(range);
    for (const enemy of state.enemies) {
      if (!live(enemy) || victims.includes(enemy)) continue;
      const d = distance2(origin, enemy);
      if (d < bestDistance) { bestDistance = d; best = enemy; }
    }
    if (!best) break;
    victims.push(best);
    trail(state, origin, color, 0, best);
    strike(state, damageEnemy, best, power);
  }
  trail(state, origin, color, 120);
  return victims.length;
}

function counterFromCover(state, damageEnemy, emit) {
  const t = state.terrain.tactics, c = t.cover, p = state.player;
  if (!c) return;
  if (state.time >= c.until) {
    t.cover = null;
    t.coverReady = state.time + 1;
    return;
  }
  if (Math.abs((p.x - c.x) * c.nx + (p.y - c.y) * c.ny) < 80) return;
  t.cover = null;
  t.coverReady = state.time + 6;
  const hits = volley(state, damageEnemy, p, 3, 690, 155, 0x7defff);
  chargeResonance(state, 8, emit);
  notice(state, emit, 'counter', hits ? '엄폐 반격 · ' + hits + '기 타격' : '엄폐 이탈 · 공명 충전', p, hits);
}

function pulse(state, damageEnemy, center, radius, power, color) {
  let hits = 0;
  for (const enemy of state.enemies) {
    if (!live(enemy) || !inRange(center, enemy, radius + enemy.radius)) continue;
    strike(state, damageEnemy, enemy, power);
    if (!enemy.isMidBoss) enemy.slow = Math.max(enemy.slow || 0, 1.35);
    hits++;
  }
  for (const shot of state.enemyProjectiles) {
    if (inRange(center, shot, radius + (shot.radius || 0))) shot.dead = true;
  }
  trail(state, center, color, radius);
  return hits;
}

function releaseSite(state, site, damageEnemy, emit) {
  const t = state.terrain.tactics;
  if (state.expedition.mission) {
    const hits = pulse(state, damageEnemy, site, 340, 135, t.color);
    notice(state, emit, 'capacitor', '축전기 방전 · 주변 탄막 제거', site, hits);
    return;
  }
  if (t.effect === 'shards') {
    const hits = volley(state, damageEnemy, site, 6, 620, 235, t.color);
    notice(state, emit, 'shards', hits ? '굴절 파편 · ' + hits + '기 타격' : '수정 파괴 · 통로 개방', site, hits);
    return;
  }
  const field = { kind: t.effect, x: site.x, y: site.y, born: state.time, nextTick: state.time };
  switch (t.effect) {
    case 'coolant':
      Object.assign(field, { radius: 305, until: state.time + 5, title: '적 둔화' });
      break;
    case 'data':
      Object.assign(field, { radius: 180, until: state.time + 12, title: '데이터 회수' });
      break;
    case 'heat':
      Object.assign(field, { radius: 275, until: state.time + 4, title: '잔열 피해' });
      break;
    case 'conduit': {
      let coil = null;
      for (const target of state.terrain.active) {
        if (target.kind === 'coil' && (!coil || distance2(site, target) < distance2(site, coil))) coil = target;
      }
      if (!coil) return;
      Object.assign(field, { x2: coil.x, y2: coil.y, radius: 95, until: state.time + 3.2, title: '송전선 방전' });
      break;
    }
    case 'spores':
      Object.assign(field, { radius: 225, until: state.time + 7, title: '체력 회복', reserve: 40 });
      break;
    default: return;
  }
  t.fields.push(field);
  notice(state, emit, t.effect, t.label + ' 파괴 · ' + field.title, site);
}

function updateFields(state, dt, damageEnemy, emit) {
  const t = state.terrain.tactics, p = state.player;
  if (t.seenRevision !== state.terrain.revision) {
    for (const site of state.terrain.sites) {
      if (site.destroyedAt == null || site.reacted) continue;
      site.reacted = true;
      releaseSite(state, site, damageEnemy, emit);
    }
    t.seenRevision = state.terrain.revision;
  }
  for (let i = t.fields.length - 1; i >= 0; i--) {
    const f = t.fields[i];
    if (state.time >= f.until) { t.fields.splice(i, 1); continue; }
    if (f.kind === 'data') {
      if (!inRange(p, f, f.radius)) continue;
      for (const skill of Object.values(state.manualAbilities)) {
        skill.cooldown = Math.max(0, skill.cooldown - 2);
      }
      chargeResonance(state, 12, emit);
      trail(state, f, t.color, f.radius);
      notice(state, emit, 'download', '데이터 회수 · 스킬 대기 시간 2초 단축', f);
      t.fields.splice(i, 1);
    } else if (f.kind === 'spores') {
      if (!inRange(p, f, f.radius) || p.hp >= p.maxHp) continue;
      const restored = Math.min(f.reserve, p.maxHp - p.hp, 10 * dt * p.healingMultiplier);
      p.hp += restored;
      f.reserve -= restored;
      if (f.reserve <= .001) t.fields.splice(i, 1);
    } else if (state.time >= f.nextTick) {
      // Pulse ticks are sparse. There is no per-enemy work on ordinary frames.
      f.nextTick += f.kind === 'coolant' ? .25 : .8;
      const conduit = f.kind === 'conduit';
      for (const e of state.enemies) {
        if (!live(e)) continue;
        const inside = conduit ? inLine(e, f, e.radius) : inRange(f, e, f.radius + e.radius);
        if (!inside) continue;
        if (f.kind === 'coolant') {
          if (!e.isMidBoss) e.slow = Math.max(e.slow || 0, .8);
        } else strike(state, damageEnemy, e, conduit ? 140 : 95);
      }
    }
  }
}

function updateMissionTerrain(state, dt, damageEnemy, emit) {
  const t = state.terrain.tactics, p = state.player, m = state.expedition.mission;
  const guardian = state.expedition.midBoss;
  if (!m || m.complete || m.failed || (guardian?.spawned && !guardian.defeated)) {
    t.marker = null;
    t.returning = false;
    return;
  }
  if (m.kind === 'relays') {
    const hubOpen = m.nodes.every(n => n.complete);
    const target = hubOpen ? m.hub : m.nodes.find(n => !n.complete && inRange(p, n, n.radius + 180));
    if (!target || !inRange(p, target, target.radius + 180)) { t.marker = null; return; }
    if (p.dashTimer > 0 && state.time >= t.relayReady && inRange(p, target, target.radius)) {
      t.relayReady = state.time + 7;
      const hits = pulse(state, damageEnemy, target, 345, 240, t.color);
      notice(state, emit, 'relay', '중계 방전 · 적 둔화와 탄막 제거', target, hits);
    }
    t.marker = target;
  } else if (m.kind === 'escort') {
    const ark = m.ark;
    const maintenance = m.route === 'safe';
    const canShield = maintenance && !m.vanguard?.shield;
    const canLink = maintenance && (ark.charges || 0) < 3;
    if ((!m.route && m.checkpoint === 1) || t.repairedAt === m.checkpoint || m.vanguard?.linkTime > 0 ||
      (ark.hp >= ark.maxHp && !canShield && !canLink)) {
      t.marker = null;
      t.repairTime = 0;
      t.rejoinTime = 0;
      return;
    }
    // The support position moves with the stern and stays inside escort range.
    const pad = t.marker ?? { radius: 88 };
    pad.x = ark.x - 156;
    pad.y = ark.y + 105;
    t.marker = pad;
    const inside = inRange(p, pad, pad.radius);
    if (!inside && t.rejoinTime > 0) {
      if (!m.vanguard?.regroup) t.rejoinTime = Math.max(0, t.rejoinTime - dt);
      return;
    }
    t.rejoinTime = 0;
    t.repairTime = inside ? t.repairTime + dt : 0;
    if (t.repairTime >= 1.2 - 1e-8) {
      t.repairedAt = m.checkpoint;
      const hp = Math.min(32, ark.maxHp - ark.hp);
      ark.hp += hp;
      trail(state, ark, t.color, 165);
      notice(state, emit, 'repair', canLink ? '후미 정비 · 선두로 이동' : canShield ? '후미 정비 · 방호막 충전' : '후미 정비 · 방주 내구도 +' + Math.ceil(hp), ark);
      t.marker = null;
      t.repairTime = 0;
    }
  } else if (m.kind === 'keys') {
    if (!m.carrying) { t.marker = null; t.returning = false; return; }
    if (t.marker?.id !== m.carrying) {
      const node = m.nodes.find(n => n.id === m.carrying);
      if (!node) { t.marker = null; t.returning = false; return; }
      t.marker = { id: node.id, x: node.x, y: node.y, x2: m.hub.x, y2: m.hub.y, radius: 108, activated: false };
    }
    const forward = p.vx * (m.hub.x - p.x) + p.vy * (m.hub.y - p.y);
    t.returning = forward > 0 && inLine(p, t.marker);
    if (t.returning && p.dashCooldown > 0) {
      p.dashCooldown = Math.max(0, p.dashCooldown - dt);
      if (!t.marker.activated) {
        t.marker.activated = true;
        notice(state, emit, 'return', '귀환선 접속 · 대시 재충전 가속', p);
      }
    }
  }
}

export function stepTerrainInteractions(state, dt, damageEnemy, emit) {
  const t = state.terrain?.tactics;
  if (!t || !hasRegionalTerrain(state) || state.status !== 'running' || state.player.dead) return;
  if (state.time >= t.noticeUntil) t.notice = '';
  while (t.trails[0]?.until <= state.time) t.trails.shift();
  updateFields(state, dt, damageEnemy, emit);
  counterFromCover(state, damageEnemy, emit);
  updateMissionTerrain(state, dt, damageEnemy, emit);
}
