const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = value => Math.min(1, Math.max(0, value));
const launch = { x: 1450, y: 2048 };
const routes = {
  fast: [{ x: 2590, y: 1670 }, { x: 3270, y: 2048 }],
  safe: [{ x: 2300, y: 2700 }, { x: 2980, y: 2700 }, { x: 3270, y: 2048 }],
};
export { routes as ARK_ROUTES };

function tactical(m, label, detail, tone, value) {
  m.tactical = { label, detail, tone, value: clamp(value) };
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

function positionGuard(m, player) {
  const v = m.vanguard, ark = m.ark;
  const target = m.waypoints[m.checkpoint];
  v.active = Boolean(target && !m.failed && !m.complete);
  if (!v.active) {
    v.holding = false;
    v.incoming = null;
    v.charge = 0;
    return;
  }
  const flank = m.hazards.find(h => h.flank && !h.fired && distance(h.shape, ark) <= 310 + h.shape.radius)?.flank || 0;
  v.angle = Math.atan2(target.y - ark.y, target.x - ark.x) + flank * .68;
  v.x = ark.x + Math.cos(v.angle) * 184;
  v.y = ark.y + Math.sin(v.angle) * 184;
  v.holding = distance(player, v) <= v.radius;
}

function intercept(m, hazard, automatic) {
  const v = m.vanguard;
  // Removing just this unfired warning prevents *both* hit tests in the
  // shared orbital-strike resolver. Other player-targeted shots stay live.
  m.hazards.splice(m.hazards.indexOf(hazard), 1);
  const { x, y } = hazard.shape;
  const kind = automatic ? 'shield' : 'intercept';
  if (automatic) v.shield = 0;
  else {
    v.intercepts++;
    if (m.route === 'fast') v.boost = 2.8;
  }
  v.lastShield = automatic;
  v.burst = { x, y, startX: automatic ? m.ark.x : v.x, startY: automatic ? m.ark.y : v.y, life: .52, kind };
  v.incoming = null;
  v.charge = 0;
  v.confirm = 1.45;
  (m.signals ??= []).push({ kind, x, y });
}

function guardStrike(m, player, dt) {
  const v = m.vanguard;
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
  if (!h || h.id !== v.incoming?.id) v.charge = 0;
  v.incoming = h ?? null;
  if (!h) return;
  if (v.holding) {
    v.charge = player.dashTimer > 0 ? 1 : clamp(v.charge + dt / .7);
    if (v.charge >= 1 - 1e-8) return intercept(m, h, false);
  } else v.charge = 0;
  // A maintenance shield is a last-line hull defence. Save it if the ship
  // has outrun the impact marker, or the pilot has drawn fire elsewhere.
  if (v.shield && hullAtRisk && h.warning - h.elapsed <= .16) {
    intercept(m, h, true);
  }
}

function describe(m, escorting, repair) {
  const v = m.vanguard;
  m.message = v.blockers ? '방주 주변 적 격파 · 선체 손상'
    : !escorting ? '방주 호위 원으로 복귀'
      : m.route === 'fast' ? '고속 항로 · 요격 시 추진 가속'
        : m.route === 'safe' ? '정비 항로 · 이동 중 선체 수리'
          : '방주를 따라 분기점까지 호송';
  if (v.incoming) {
    const remaining = v.incoming.warning - v.incoming.elapsed;
    const action = v.holding ? '0.7초 유지 · 요격' : v.shield ? '방호막 대기 · 선체 보호' : '방패 원으로 대시해 요격';
    tactical(m, '포격 ' + remaining.toFixed(1) + '초', action,
      'danger', v.holding ? v.charge : 1 - remaining / v.incoming.warning);
  } else if (v.confirm > 0) {
    tactical(m, v.lastShield ? '방호막' : '요격 성공',
      v.boost > 0 ? '추진 가속 ' + v.boost.toFixed(1) + '초' : '포격 차단', 'success', 1);
  } else if (repair?.repairTime > 0) {
    tactical(m, '후미 정비', m.route === 'safe' && !v.shield ? '방호막 충전 중' : '선체 수리 중', 'ready', repair.repairTime / 1.2);
  } else if (v.blockers) {
    tactical(m, '진로 차단', '근접 적 ' + v.blockers + '기', 'danger', m.ark.hp / m.ark.maxHp);
  } else if (v.shield) {
    tactical(m, '방호막 1회', '선체 포격 자동 차단', 'success', 1);
  } else if (m.route === 'safe' && repair?.marker && repair.repairedAt !== m.checkpoint) {
    tactical(m, '후미 정비', '1.2초 유지 · 방호막 1회', 'ready', 0);
  } else if (v.boost > 0) {
    tactical(m, '추진 가속', v.boost.toFixed(1) + '초 남음', 'success', v.boost / 2.8);
  } else {
    tactical(m, v.holding ? '선두 엄호' : '선두 원', v.holding ? '추진 +12% · 요격 대기' : '0.7초 유지 또는 대시',
      v.holding ? 'ready' : 'normal', v.holding ? 1 : 0);
  }
}

export function stepArkMission(state, m, dt) {
  const mid = state.expedition?.midBoss;
  if (m.complete || m.failed || (mid?.spawned && !mid.defeated)) return;
  const ark = m.ark, player = state.player;
  const v = m.vanguard ??= {
    x: ark.x, y: ark.y, radius: 84, angle: 0, active: false, holding: false,
    shield: 0, repairedAt: -1, incoming: null, charge: 0, boost: 0, intercepts: 0,
    blockers: 0, confirm: 0, burst: null, lastShield: false,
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
  v.confirm = Math.max(0, v.confirm - dt);
  if (v.burst) {
    v.burst.life -= dt;
    if (v.burst.life <= 0) v.burst = null;
  }
  const repair = state.terrain?.tactics;
  if (repair?.effect === 'repair' && repair.repairedAt > v.repairedAt) {
    v.repairedAt = repair.repairedAt;
    if (m.route === 'safe') v.shield = 1;
  }

  if (m.checkpoint === 1 && !m.route) {
    const choice = m.routeChoices.find(n => distance(player, n) <= n.radius);
    if (!choice) {
      positionGuard(m, player);
      updateProgress(m);
      m.message = '위쪽 고속 · 아래쪽 정비';
      tactical(m, '항로 선택', '원 안으로 이동', 'ready', 0);
      return;
    }
    m.route = choice.id;
    m.waypoints.push(...routes[m.route].map(point => ({ ...point })));
    m.milestones.push(m.route === 'fast' ? '고속 항로 선택' : '정비 항로 선택');
  }

  positionGuard(m, player);
  if (v.active) guardStrike(m, player, dt);
  const escorting = distance(player, ark) <= 310;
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
      m.milestones.push('방주 항로 체크포인트 통과');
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
    positionGuard(m, player);
  }
  updateProgress(m);
  describe(m, escorting, repair);
}
