import { incomingShot } from './shotThreat.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = value => Math.min(1, Math.max(0, value));
const launch = { x: 1450, y: 2048 };
const PREVIEW = 1.4;
const PRECISE = .52;
const LINK_TIME = 4;
const LINK_HOLD = .4;
const MAX_CHARGES = 3;
const seconds = time => (Math.ceil(Math.max(0, time - 1e-8) * 10) / 10).toFixed(1);
const routes = {
  fast: [{ x: 2590, y: 1670 }, { x: 3270, y: 2048 }],
  safe: [{ x: 2300, y: 2700 }, { x: 2980, y: 2700 }, { x: 3270, y: 2048 }],
};
export { routes as ARK_ROUTES };

function tactical(m, label, detail, tone, value) {
  m.tactical = { label, detail, tone, value: clamp(value) };
  if (m.vanguard?.alert) m.tactical.alert = m.vanguard.alert;
}

// The maintenance shield covers the ship only. Preserve the objective's
// countdown while calling out imminent threats to the player on a separate row.
// Prefer the projectile already in flight. For an upcoming burst use the
// locked fan, including its outer lanes, never the rifle's tracking sprite.
function rifleBearing(state) {
  const p = state.player;
  if (p.invulnerability > .34) return null;
  const shot = incomingShot(state.enemyProjectiles || [], p, 'rifleman');
  if (shot?.kind === 'rifleman') return Math.atan2(shot.vy,shot.vx);
  let first = Infinity, bearing = null;
  for (const e of state.enemies) {
    const a = e.fieldAim;
    if (e.dead || e.disabledTimer > 0 || e.spawnDelay > 0 || a?.kind !== 'rifleman' ||
        a.life <= 0 || a.life >= first) continue;
    const dx = p.x - a.x, dy = p.y - a.y;
    for (const angle of a.angles) {
      const x = Math.cos(angle), y = Math.sin(angle);
      const along = dx*x + dy*y;
      if (along > 0 && along <= a.range && Math.abs(dx*y - dy*x) <= p.radius + 4) {
        first = a.life;
        bearing = angle;
        break;
      }
    }
  }
  return bearing;
}

function siegeAlert(state) {
  const p = state.player;
  if (p.invulnerability > .38) return '';
  let contact = false;
  for (const e of state.enemies) {
    if (e.dead || e.spawnDelay > 0 || e.disabledTimer > 0 || e.combatRole !== 'siegeWalker') continue;
    if (!(e.attackCooldown > .38) &&
        distance(p,e) <= e.radius + p.radius + 2 + .38 * (p.speed + e.speed)) contact = true;
    const a = e.fieldAim;
    if (!a || a.life > .6 || a.life <= 0 || a.kind !== 'siegeCannon') continue;
    const x = p.x - a.x, y = p.y - a.y;
    const along = x * Math.cos(a.angle) + y * Math.sin(a.angle);
    const side = Math.abs(x * Math.sin(a.angle) - y * Math.cos(a.angle));
    if (along > 0 && along <= a.range && side <= p.radius + 11) return '공성탄 · 옆으로';
  }
  for (const shot of state.enemyProjectiles || []) {
    if (shot.dead || shot.kind !== 'siegeCannon') continue;
    const x = p.x - shot.x, y = p.y - shot.y;
    const time = (x * shot.vx + y * shot.vy) / (shot.vx ** 2 + shot.vy ** 2);
    if (time > 0 && time <= .6 && time <= shot.life &&
        Math.hypot(x - shot.vx * time, y - shot.vy * time) <= p.radius + shot.radius) return '공성탄 · 옆으로';
  }
  return contact ? '워커 접근 · 이탈' : '';
}

function fail(m) {
  m.failed = true;
  m.complete = false;
  m.ark.hp = 0;
  m.ark.moving = false;
  m.vanguard.active = false;
  m.message = '방주 선체 파괴 · 호송 실패';
  tactical(m, '방주 파괴', '작전 실패', 'danger', 0);
}

// Progress is continuous at the fork. The two branches have different leg
// counts, but neither can advance while the ark waits for its escorts.
function updateProgress(m) {
  const index = m.checkpoint;
  const from = m.waypoints[index - 1] || launch;
  const to = m.waypoints[index];
  const fraction = to ? clamp(1 - distance(m.ark, to) / Math.max(1, distance(from, to))) : 0;
  const total = m.route === 'fast' ? routes.fast.length : routes.safe.length;
  m.progress = index === 0 ? fraction * .2 : Math.min(.999, .2 + .8 * (index - 1 + fraction) / total);
}

// The warning and the shield are a pair. A turn of the ship during a volley
// must not swap sides on the player while the charge ring is filling.
function positionGuard(m, player, shot) {
  const v = m.vanguard, ark = m.ark;
  const target = m.waypoints[m.checkpoint] || (shot && !m.route && {x: ark.x + 184, y: ark.y});
  v.active = Boolean(target && !m.failed && !m.complete);
  if (!v.active) {
    v.holding = false;
    v.incoming = null;
    v.preview = null;
    v.charge = 0;
    return;
  }
  const heading = Math.atan2(target.y - ark.y, target.x - ark.x);
  if (!shot || shot !== v.incoming) {
    v.charge = 0;
    const foreseen = shot && v.preview?.id === shot.id && shot.flank;
    v.angle = foreseen ? v.preview.angle
      : v.linkTime > 0 ? v.linkAngle : heading + (shot?.flank || 0) * .68;
  }
  v.incoming = shot;
  const preview = m.route === 'fast' && !shot && m.nextHazard <= PREVIEW && m.nextHazard > 0;
  if (preview) {
    const id = m.serial + 1;
    const angle = v.preview?.id === id ? v.preview.angle : heading + (id % 2 ? .68 : -.68);
    v.preview = { id, angle, x: ark.x + Math.cos(angle) * 184, y: ark.y + Math.sin(angle) * 184,
      radius: v.radius, progress: 1 - m.nextHazard / PREVIEW };
  } else v.preview = null;
  v.x = ark.x + Math.cos(v.angle) * 184;
  v.y = ark.y + Math.sin(v.angle) * 184;
  v.holding = distance(player, v) <= v.radius;
}

function bank(m, amount, kind) {
  const v = m.vanguard;
  v.gain = Math.min(amount, MAX_CHARGES - m.ark.charges);
  m.ark.charges += v.gain;
  v.reward = kind;
  v.confirm = 1.45;
}

function intercept(m, hazard, automatic, precise = false) {
  const v = m.vanguard;
  // Removing just this unfired warning prevents *both* hit tests in the
  // shared orbital-strike resolver. Other player-targeted shots stay live.
  m.hazards.splice(m.hazards.indexOf(hazard), 1);
  const { x, y } = hazard.shape;
  const kind = automatic ? 'shield' : 'intercept';
  if (automatic) {
    v.shield = 0;
    bank(m, 0, kind);
  }
  else {
    v.intercepts++;
    if (m.route === 'fast') v.boost = 2.8;
    bank(m, m.route === 'fast' ? (precise ? 2 : 1) : 0, precise ? 'precise' : kind);
  }
  v.lastShield = automatic;
  v.burst = { x, y, startX: automatic ? m.ark.x : v.x, startY: automatic ? m.ark.y : v.y, life: .52, kind, precise };
  v.incoming = null;
  v.charge = 0;
  (m.signals ??= []).push({ kind, x, y });
}

function guardTarget(m) {
  let h = null, hullAtRisk = false;
  for (const shot of m.hazards) {
    if (shot.fired || shot.elapsed >= shot.warning || shot.shape.kind !== 'circle') continue;
    const d = distance(shot.shape, m.ark);
    if (d > 310 + shot.shape.radius) continue;
    const threatensHull = d <= m.ark.radius + shot.shape.radius;
    if (!h || (threatensHull && !hullAtRisk)
      || (threatensHull === hullAtRisk && shot.warning - shot.elapsed < h.warning - h.elapsed)) {
      h = shot;
      hullAtRisk = threatensHull;
    }
  }
  return h;
}

function guardStrike(m, player, dt) {
  const v = m.vanguard, h = v.incoming;
  if (!h) return;
  const remaining = h.warning - h.elapsed;
  if (v.holding) {
    v.charge = player.dashTimer > 0 ? 1 : clamp(v.charge + dt / .7);
    if (v.charge >= 1 - 1e-8) {
      return intercept(m, h, false, m.route === 'fast' && player.dashTimer > 0 && remaining <= PRECISE + 1e-8);
    }
  } else v.charge = 0;
  // A maintenance shield is a last-line hull defence. Save it if the ship
  // has outrun the impact marker, or the pilot has drawn fire elsewhere.
  if (v.shield && remaining <= .16 && distance(h.shape,m.ark) <= m.ark.radius + h.shape.radius) {
    intercept(m, h, true);
  }
}

function completeLink(m, dt) {
  const v = m.vanguard;
  if (v.linkTime <= 0 || v.regroup) return;
  // A shield works independently. Its automatic interception is never
  // enough to complete the optional stern-to-bow manoeuvre.
  v.linkHold = v.holding ? v.linkHold + Math.min(dt, v.linkTime) : 0;
  v.linkTime = Math.max(0, v.linkTime - dt);
  if (v.linkHold >= LINK_HOLD - 1e-8) {
    bank(m, 1, 'link');
    v.linkTime = 0;
    v.linkBurst = .62;
    (m.signals ??= []).push({kind:'arkLink', x:v.x, y:v.y});
  }
  if (!v.linkTime) v.linkHold = 0;
}

function describe(m, escorting, repair, player) {
  const v = m.vanguard;
  m.message = v.blockers ? '선체 손상 중 · 방주 주변 적 처치'
    : !escorting ? '방주 곁으로 복귀'
      : m.route === 'fast' ? '고속 항로 · 요격 시 가속'
        : m.route === 'safe' ? '정비 항로 · 이동 중 선체 수리'
          : '갈림길까지 방주 호송';
  if (v.regroup && !v.incoming) {
    tactical(m, '재합류', '방주 곁으로 복귀', 'ready', 0);
  } else if (v.incoming) {
    const remaining = v.incoming.warning - v.incoming.elapsed;
    const canDash = !(player.dashCooldown > 0 || player.stunTimer > 0);
    const tooLate = remaining <= .7 * (1 - v.charge);
    const action = v.linkTime && v.shield ? '선두 연결 ' + seconds(v.linkTime) + '초'
      : canDash && m.route === 'fast' && remaining <= PRECISE ? '금색 원으로 대시해 요격'
      : v.holding && !tooLate ? '유지 ' + seconds((1 - v.charge) * .7) + '초 · 요격'
      : v.shield ? '방호막 준비 완료'
      : canDash ? '방패 원으로 대시해 요격' : tooLate ? '폭발 범위 밖으로' : '방패 원 안에 0.7초';
    tactical(m, '포격 ' + seconds(remaining) + '초', action,
      'danger', v.holding ? v.charge : 1 - remaining / v.incoming.warning);
  } else if (v.linkTime > 0) {
    tactical(m, '연결 ' + seconds(v.linkTime) + '초', v.holding ? '선두에 0.4초 머물기' : '선두 방패 원으로 이동',
      'ready', v.holding ? v.linkHold / LINK_HOLD : v.linkTime / LINK_TIME);
  } else if (v.preview) {
    tactical(m, '요격 준비', '점선 원이 금색일 때 대시', 'ready', v.preview.progress);
  } else if (v.confirm > 0) {
    const label = v.reward === 'link' ? '선두 연결' : v.reward === 'precise' ? '정밀 요격' : v.lastShield ? '방호막' : '요격 성공';
    const action = v.gain ? '충전 +' + v.gain + (v.boost > 0 ? ' · 가속' : '') : v.boost > 0 ? '추진 가속' : '포격 차단';
    tactical(m, label, action, 'success', 1);
  } else if (repair?.rejoinTime > 0) {
    tactical(m, '정비 재개', '후미 원으로 복귀', 'ready', repair.repairTime / 1.2);
  } else if (repair?.repairTime > 0) {
    tactical(m, '후미 정비', m.route === 'safe' ? '완료 후 선두로 이동' : '선체 수리 중', 'ready', repair.repairTime / 1.2);
  } else if (v.blockers) {
    tactical(m, '진로 차단', '접근한 적 ' + v.blockers + '기', 'danger', m.ark.hp / m.ark.maxHp);
  } else if (m.route === 'safe' && repair?.marker && repair.repairedAt !== m.checkpoint) {
    tactical(m, '후미 정비', '1.2초 유지 → 선두 연결', 'ready', 0);
  } else if (v.shield) {
    tactical(m, '방호막 1회', '선체 포격 자동 차단', 'success', 1);
  } else if (v.boost > 0) {
    tactical(m, '추진 가속', v.boost.toFixed(1) + '초 남음', 'success', v.boost / 2.8);
  } else {
    tactical(m, v.holding ? '선두 엄호' : '선두 원', v.holding ? '추진 +12% · 요격 대기' : '0.7초 유지 또는 대시',
      v.holding ? 'ready' : 'normal', v.holding ? 1 : 0);
  }
}

// Crossing either switch during a dash or an aimed lunge is not a choice.
// While deciding, unfired shots remain live and can still be intercepted.
function selectRoute(m, player, dt) {
  const v = m.vanguard;
  const choice = m.routeChoices.find(n => distance(player, n) <= n.radius && !(player.dashTimer > 0));
  if (!choice || v.choice !== choice.id) v.choiceHold = 0;
  v.choice = choice?.id;
  if (choice) v.choiceHold = Math.min(.45, v.choiceHold + dt);
  if (v.choiceHold >= .45 - 1e-8) {
    m.route = choice.id;
    m.waypoints.push(...routes[m.route].map(point => ({ ...point })));
    m.milestones.push(m.route === 'fast' ? '고속 항로 선택' : '정비 항로 선택');
    v.choice = null;
    if (m.route === 'fast') m.nextHazard = Math.min(m.nextHazard, 4.8);
    return true;
  }
  positionGuard(m, player, guardTarget(m));
  if (v.active) guardStrike(m, player, dt);
  updateProgress(m);
  m.message = '위쪽 고속 · 아래쪽 정비';
  const h = m.hazards.find(s => !s.fired);
  const label = h ? '포격 ' + seconds(h.warning - h.elapsed) + '초' : '항로 선택';
  const detail = choice ? (choice.id === 'fast' ? '고속' : '정비') + ' · ' + seconds(.45 - v.choiceHold) + '초 유지'
    : h ? '포격을 피한 뒤 선택' : '원 안에 0.45초 유지';
  tactical(m, label, detail, h ? 'danger' : 'ready', v.choiceHold / .45);
  return false;
}

export function stepArkMission(state, m, dt) {
  const mid = state.expedition?.midBoss;
  if (m.complete || m.failed || (mid?.spawned && !mid.defeated)) return;
  const ark = m.ark, player = state.player;
  ark.charges ??= 0;
  const v = m.vanguard ??= {
    x: ark.x, y: ark.y, radius: 84, angle: 0, active: false, holding: false,
    shield: 0, repairedAt: -1, incoming: null, charge: 0, boost: 0, intercepts: 0,
    blockers: 0, confirm: 0, burst: null, lastShield: false,
    choiceHold: 0, linkTime: 0, linkHold: 0, linkBurst: 0, linkAngle: 0, regroup: false,
  };
  ark.moving = false;
  v.blockers = 0;
  for (const enemy of state.enemies) {
    if (!enemy.dead && !(enemy.spawnDelay > 0) && distance(enemy, ark) < 195) v.blockers++;
  }
  ark.hp -= Math.min(3, v.blockers) * 5 * dt;
  // A lethal strike on the docking frame wins over repair, rewards and arrival.
  if (ark.hp <= 0) return fail(m);
  v.boost = Math.max(0, v.boost - dt);
  v.linkBurst = Math.max(0, v.linkBurst - dt);
  v.confirm = Math.max(0, v.confirm - dt);
  if (v.burst) {
    v.burst.life -= dt;
    if (v.burst.life <= 0) v.burst = null;
  }
  const repair = state.terrain?.tactics;
  const escorting = distance(player, ark) <= 310;
  v.alert = siegeAlert(state);
  v.rifleAngle = v.alert ? null : rifleBearing(state);
  if (v.rifleAngle != null) v.alert = '탄막 · 옆으로';
  if (mid?.defeated && !v.resumed) {
    v.resumed = true;
    v.regroup = !escorting;
    if (repair?.repairTime > 0) repair.rejoinTime = 2;
  }
  if (escorting) v.regroup = false;
  if (v.interrupted && escorting) {
    // The guardian cancels pending ordnance. Give a fresh, fully
    // telegraphed attempt instead of firing a stale marker on return.
    if (!m.hazards.some(h => !h.fired)) m.nextHazard = Math.min(m.nextHazard, PREVIEW);
    v.interrupted = false;
  }
  if (repair?.effect === 'repair' && repair.repairedAt > v.repairedAt) {
    v.repairedAt = repair.repairedAt;
    if (m.route === 'safe' && repair.repairedAt > 0) {
      v.shield = 1;
      if (ark.charges < MAX_CHARGES) {
        const target = m.waypoints[m.checkpoint];
        v.linkAngle = Math.atan2(target.y - ark.y, target.x - ark.x);
        v.linkTime = LINK_TIME;
        v.linkHold = 0;
      }
    }
  }

  if (m.checkpoint === 1 && !m.route && !selectRoute(m, player, dt)) return;

  positionGuard(m, player, guardTarget(m));
  if (v.active) guardStrike(m, player, dt);
  completeLink(m, dt);
  const target = m.waypoints[m.checkpoint];
  if (target && escorting && !v.blockers) {
    const speed = (m.route === 'fast' ? 102 : 84) * (1 + (v.holding ? .12 : 0) + (v.boost > 0 ? .34 : 0));
    const d = distance(ark, target);
    const fraction = d > 0 ? Math.min(1, speed * dt / d) : 1;
    ark.x += (target.x - ark.x) * fraction;
    ark.y += (target.y - ark.y) * fraction;
    ark.moving = true;
    if (m.route === 'safe') ark.hp = Math.min(ark.maxHp, ark.hp + 2.5 * dt);
    if (fraction >= 1) {
      m.checkpoint++;
      m.milestones.push('방주가 경유지를 통과했습니다');
      if (!m.route) {
        ark.moving = false;
        selectRoute(m,player,0);
        return;
      }
      if (m.route && m.checkpoint >= m.waypoints.length) {
        ark.moving = false;
        v.active = false;
        m.complete = true;
        m.progress = 1;
        m.hazards.length = 0;
        m.message = '방주 도킹 완료';
        tactical(m, '호송 성공', '방주 안전 확보', 'success', 1);
        return;
      }
    }
    positionGuard(m, player, v.incoming);
  }
  updateProgress(m);
  describe(m, escorting, repair, player);
}
