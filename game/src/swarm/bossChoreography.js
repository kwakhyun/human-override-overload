// The simulation and Phaser consume the same angles, radii, lanes and
// detonation clocks. All angles are radians, all durations are world seconds.
const TAU = 2 * Math.PI;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export function gapAngles(geometry) {
  if (!geometry?.gapHalfAngle) return [];
  return geometry.gapCount === 2 ? [geometry.gapAngle, geometry.gapAngle + Math.PI] : [geometry.gapAngle];
}

export function isRingGap(geometry, x, y) {
  if (!geometry.gapHalfAngle) return false;
  const angle = Math.atan2(y - geometry.centerY, x - geometry.centerX);
  const dot = Math.cos(angle - geometry.gapAngle);
  return (geometry.gapCount === 2 ? Math.abs(dot) : dot) >= Math.cos(geometry.gapHalfAngle);
}

export function targetTimeLeft(pattern, target) {
  if (target.detonated) return 0;
  return Math.max(0, (target.delay || 0) + (pattern.phase === 'warning' ? pattern.life : -(pattern.elapsed || 0)));
}

// Sample positions, not velocity extrapolations. A turn, a dash or a stop
// must all leave the correct footprint for the Archive's reverse replay.
export function recordArchivePath(state) {
  if (state.regionId !== 'abyssal-archive') return;
  const { boss, player, time } = state;
  const path = boss.archivePath ??= [];
  if (path.length && time - path.at(-1).time < 0.12) return;
  path.push({ x: player.x, y: player.y, time });
  if (path.length > 28) path.shift();
}

function aperture(state, arena, angle, direction) {
  const { player, boss } = state;
  const twin = state.regionId === 'gene-vault';
  const gapHalfAngle = (twin ? 0.29 : 0.37) - 0.025 * (boss.stage - 1);
  const offset = gapHalfAngle + 0.19;
  // Prefer the other side when the nominal escape step would point
  // through the wall. The aperture stays fixed after the warning starts.
  const sideX = player.x - Math.sin(angle) * 150 * direction;
  const sideY = player.y + Math.cos(angle) * 150 * direction;
  if (sideX < arena.left || sideX > arena.right || sideY < arena.top || sideY > arena.bottom) direction *= -1;
  return { gapAngle: angle + direction * offset, gapHalfAngle, gapCount: twin ? 2 : 1 };
}

function radial(state, arena, angle, direction) {
  const { boss, player } = state;
  const gap = aperture(state, arena, angle, direction);
  const twin = gap.gapCount === 2;
  const count = (twin ? 36 : 26) + boss.stage * 4;
  const radius = 8;
  const clearance = Math.max(0.18, Math.asin((player.radius + radius) / (boss.radius + player.radius)));
  const rays = [];
  for (let i = 0; i < count; i++) {
    const theta = angle + TAU * i / count;
    const delta = Math.cos(theta - gap.gapAngle);
    // Leave clearance around the two outermost projectiles at melee range.
    if ((twin ? Math.abs(delta) : delta) > Math.cos(gap.gapHalfAngle + clearance)) continue;
    const speed = (220 + 36 * boss.stage) * (twin && i % 2 ? 0.72 : 1);
    rays.push({ angle: theta, speed, radius });
  }
  return {
    radius: 120, width: radius, warning: 0.98,
    advice: twin ? '두 틈 중 하나로 들어가 느린 탄환까지 피하세요.' : '탄환이 퍼지기 전에 빈틈으로 이동하세요.',
    geometry: { kind: 'radial', centerX: boss.x, centerY: boss.y, rays, ...gap },
  };
}

function rings(state, arena, type, angle, direction) {
  const { boss, player, expedition } = state;
  const expanding = type === 'rings';
  const pull = type === 'undertow';
  const storm = state.regionId === 'storm-spire';
  const gap = aperture(state, arena, angle, direction);
  const ringCount = 2 + boss.stage;
  const bandHalfWidth = 15 + boss.stage * 2;
  const spacing = (expedition ? 205 : 155) * (storm ? 0.86 : 1);
  const distance = Math.hypot(player.x - boss.x, player.y - boss.y);
  const startRadius = expanding ? Math.max(76, boss.radius - 12) : Math.max(expedition ? 920 : 550, distance + 145);
  const startRadii = Array.from({ length: ringCount }, (_, i) => startRadius + (expanding ? -1 : 1) * i * spacing);
  const endRadius = boss.radius * 0.86;
  const maxTravel = expanding ? Math.max(expedition ? 1300 : 860, distance + 120) + spacing * (ringCount - 2)
    : startRadii.at(-1) - endRadius;
  const activeLife = clamp(maxTravel / (pull ? 550 : storm ? 735 : 645), 2.1, 3.4);
  return {
    radius: startRadius, width: bandHalfWidth, rings: ringCount, startRadius, warning: 1.14, activeLife,
    advice: pull ? '고리의 틈에 들어가면 끌려가지 않습니다.'
      : storm ? '촘촘한 파동을 피하려면 틈을 따라 이동하세요.'
      : gap.gapCount === 2 ? '서로 마주 보는 두 틈 중 하나로 이동하세요.'
      : expanding ? '고리의 틈으로 이동하거나 파동을 향해 대시하세요.'
      : '고리가 좁아지기 전에 틈 안으로 이동하세요.',
    geometry: {
      kind: type, centerX: boss.x, centerY: boss.y, ringCount, bandHalfWidth,
      collisionHalfWidth: bandHalfWidth + player.radius,
      startRadius, startRadii, radii: [...startRadii], endRadius, spacing, maxTravel,
      pullStrength: pull ? 155 + 30 * boss.stage : 0, ...gap,
    },
  };
}

function lanes(state, type, angle, direction, center) {
  const { boss, player } = state;
  const storm = state.regionId === 'storm-spire';
  const parallel = type === 'refractionSweep';
  const laneCount = parallel ? 3 : storm || boss.stage === 3 ? 3 : 2;
  const tilt = direction * (storm ? Math.PI / 4 : boss.stage === 2 ? Math.PI / 6 : 0);
  const range = state.expedition ? 1700 : 1080;
  const beamHalfWidth = 21 + boss.stage * 2;
  const collisionHalfWidth = beamHalfWidth + player.radius;
  const lanes = Array.from({ length: laneCount }, (_, index) => {
    const axis = angle + tilt + (parallel ? Math.PI / 2 : index * Math.PI / laneCount);
    const offset = parallel ? (index - 1) * 176 : 0;
    const dx = Math.cos(axis), dy = Math.sin(axis);
    const x = center.x - dy * offset, y = center.y + dx * offset;
    return {
      index, angle: axis, startX: x - dx * range, startY: y - dy * range,
      endX: x + dx * range, endY: y + dy * range, beamHalfWidth, collisionHalfWidth,
    };
  });
  return {
    x: center.x, y: center.y, radius: 96, width: beamHalfWidth, warning: parallel ? 1.12 : 1.06,
    advice: parallel ? '세 줄이 동시에 발사됩니다. 줄 사이로 이동하세요.'
      : laneCount === 3 ? '여섯 줄이 겹치는 곳을 피해 선 사이에 서세요.'
      : '선이 교차하는 지점에서 대각선으로 피하세요.',
    geometry: { kind: type, centerX: center.x, centerY: center.y, laneCount, beamHalfWidth, collisionHalfWidth, lanes },
  };
}

function rotation(state, type, angle, direction) {
  const { boss, player } = state;
  const radius = state.expedition ? 1560 : 980;
  if (type === 'sweep') {
    const foundry = state.regionId === 'neon-foundry';
    const dual = boss.stage === 3 || (foundry && boss.stage >= 2);
    const beamHalfWidth = 27 + 3 * boss.stage;
    const startAngle = angle - direction * (foundry ? 1.18 : 0.9);
    const endAngle = angle + direction * (foundry ? 1.18 : 1.05);
    return {
      startAngle, endAngle, angle: startAngle, dual, radius, width: beamHalfWidth,
      warning: 1.1, activeLife: foundry ? 1.58 : 1.32,
      advice: dual ? '반대편에도 빔이 있습니다. 빔을 가로질러 대시하세요.'
        : '회전하는 빔을 가로질러 대시하세요.',
      geometry: {
        kind: type, originX: boss.x, originY: boss.y, radius, beamHalfWidth, angle: startAngle,
        collisionHalfWidth: beamHalfWidth + player.radius, secondary: dual,
        primaryEndX: boss.x + Math.cos(startAngle) * radius, primaryEndY: boss.y + Math.sin(startAngle) * radius,
        secondaryEndX: boss.x - Math.cos(startAngle) * radius, secondaryEndY: boss.y - Math.sin(startAngle) * radius,
      },
    };
  }
  const storm = state.regionId === 'storm-spire';
  const armCount = storm ? 2 + boss.stage : Math.min(4, 2 + boss.stage);
  const innerRadius = boss.radius * 0.84;
  const beamHalfWidth = 17 + 2 * boss.stage;
  const collisionHalfWidth = beamHalfWidth + player.radius;
  // A turn covers less than one arm spacing. There is always a sector
  // left open for a player who commits to a direction during the warning.
  const rotations = (storm ? -1 : 1) * direction * (0.62 + boss.stage * 0.055) / armCount;
  const segments = Array.from({ length: armCount }, (_, index) => ({ index, collisionHalfWidth }));
  const geometry = {
    kind: type, centerX: boss.x, centerY: boss.y, beamHalfWidth, collisionHalfWidth,
    baseAngle: angle, rotations, segments, armCount, innerRadius, outerRadius: radius,
  };
  positionSpiral(geometry, 0);
  return {
    radius, width: beamHalfWidth, warning: 1.14, activeLife: storm ? 1.84 : 2.18,
    advice: rotations > 0 ? '시계 방향으로 회전합니다. 빔 사이를 따라가세요.'
      : '반시계 방향으로 회전합니다. 빔 사이를 따라가세요.',
    geometry,
  };
}

export function positionSpiral(geometry, progress) {
  const { baseAngle, rotations, armCount, centerX, centerY, innerRadius, outerRadius } = geometry;
  const angle = baseAngle + TAU * rotations * progress;
  for (const part of geometry.segments) {
    part.angle = angle + part.index * TAU / armCount;
    const dx = Math.cos(part.angle), dy = Math.sin(part.angle);
    part.startX = centerX + dx * innerRadius;
    part.startY = centerY + dy * innerRadius;
    part.endX = centerX + dx * outerRadius;
    part.endY = centerY + dy * outerRadius;
  }
  return angle;
}

function salvos(state, arena, type, angle, direction, center) {
  const { player, boss, regionId } = state;
  const stage = boss.stage;
  const radius = (type === 'bombs' ? 58 : 66) + 4 * stage;
  const targets = [];
  function place(x, y) {
    x = clamp(x, arena.left, arena.right);
    y = clamp(y, arena.top, arena.bottom);
    if (targets.some(t => Math.hypot(t.x - x, t.y - y) < radius * 1.12)) return;
    targets.push({ x, y, radius, hit: false, detonated: false });
  }
  function offset(a, d) { place(center.x + Math.cos(a) * d, center.y + Math.sin(a) * d); }
  let advice, interval;
  if (type === 'archiveEcho') {
    place(player.x, player.y);
    const path = boss.archivePath || [];
    for (let i = path.length - 1; i >= 0 && targets.length < 4 + stage; i--) {
      if (state.time - path[i].time <= 3.25) place(path[i].x, path[i].y);
    }
    interval = 0.23;
    advice = '방금 지나온 길부터 차례로 폭발합니다. 옆으로 피하세요.';
  } else if (regionId === 'neon-foundry') {
    const vertical = (type === 'solarFlare') === (stage !== 2);
    const axis = vertical ? Math.PI / 2 : 0;
    place(center.x, center.y);
    for (let i = 1; i <= (stage === 3 ? 3 : 2); i++) {
      offset(axis, direction * i * radius * 1.95);
      offset(axis, -direction * i * radius * 1.95);
    }
    interval = 0.135;
    advice = vertical ? '세로 압착선에서 좌우로 벗어나세요.' : '가로 압착선에서 위아래로 벗어나세요.';
  } else if (regionId === 'gene-vault') {
    place(center.x, center.y);
    for (let i = 0; i < 3; i++) offset(angle + direction * i * TAU / 3, 190);
    if (stage >= 2) {
      for (let i = 0; i < 3; i++) offset(angle + direction * (i + 0.5) * TAU / 3, 305);
    }
    interval = 0.16;
    advice = '중앙부터 터집니다. 삼각형 밖으로 피하세요.';
  } else if (type === 'bombs') {
    const lead = Math.hypot(player.vx, player.vy) > 25 ? Math.atan2(player.vy, player.vx) : angle + direction * Math.PI / 2;
    place(center.x, center.y);
    for (let i = 1; i < 4 + stage; i++) offset(lead, i * 108);
    interval = 0.165;
    advice = '이동하는 방향을 따라 폭발합니다. 방향을 바꾸세요.';
  } else if (type === 'mirrorShards') {
    // Converge on the center, leaving both perpendicular exits open.
    const line = angle + (stage === 2 ? Math.PI / 2 : 0);
    for (let i = stage === 3 ? 3 : 2; i >= 1; i--) {
      offset(line, direction * i * 150);
      offset(line, -direction * i * 150);
    }
    place(center.x, center.y);
    interval = 0.16;
    advice = '양끝부터 터집니다. 마지막에는 중앙을 피하세요.';
  } else {
    place(center.x, center.y);
    for (let i = 0; i < 3 + stage; i++) offset(angle + direction * i * TAU / (3 + stage), 206);
    interval = 0.18;
    advice = '중앙을 피한 다음 첫 폭발 자리로 돌아오세요.';
  }
  targets.forEach((target, index) => { target.delay = index * interval; });
  return {
    x: center.x, y: center.y, radius, width: 6, targets, warning: 1.14,
    activeLife: targets.at(-1).delay + 0.15, advice,
    ...(regionId === 'neon-foundry' ? { label: '용광로 압착' }
      : regionId === 'gene-vault' ? { label: '삼각 폭쇄' } : {}),
    geometry: { kind: type, centerX: center.x, centerY: center.y, targets, targetCount: targets.length },
  };
}

export function createRegionalPattern(state, type, arena) {
  const { boss, player } = state;
  const cycle = Math.floor((boss.patternIndex - 1) / (boss.patterns?.length || 1));
  const direction = (cycle + boss.stage) % 2 ? 1 : -1;
  const angle = Math.atan2(player.y - boss.y, player.x - boss.x);
  const lead = Math.min(0.24, 70 / Math.max(1, Math.hypot(player.vx, player.vy)));
  const center = {
    x: clamp(player.x + player.vx * lead, arena.left, arena.right),
    y: clamp(player.y + player.vy * lead, arena.top, arena.bottom),
  };
  let spec;
  if (type === 'radial') spec = radial(state, arena, angle, direction);
  else if (type === 'rings' || type === 'depthCollapse' || type === 'undertow') spec = rings(state, arena, type, angle, direction);
  else if (type === 'sweep' || type === 'memorySpiral') spec = rotation(state, type, angle, direction);
  else if (type === 'prismLattice' || type === 'refractionSweep') spec = lanes(state, type, angle, direction, center);
  else spec = salvos(state, arena, type, angle, direction, center);
  const life = Math.max(0.86, spec.warning - (boss.stage - 1) * 0.09);
  return {
    type, phase: 'warning', x: boss.x, y: boss.y, angle, ...spec,
    warning: life, life, maxLife: life, fired: false, hit: false, lockOrigin: true,
  };
}
