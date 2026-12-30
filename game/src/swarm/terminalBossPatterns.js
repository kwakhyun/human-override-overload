import { terminalShapeHits } from './terminalObjectives.js';
import { beginHelio, advanceHelio, onHelioFire, finishHelio } from './helioTiming.js';
import { beginChrono, advanceChrono, chronoContact, finishChrono } from './chronoTiming.js';

export const TERMINAL_PATTERN_LABELS = Object.freeze({
  eclipseShelter: ['일식 심판', '피난 원으로 이동 · 근접 돌파 시 노출 연장'],
  relayCrossfire: ['중계 교차 포격', '광선 사이로 이동 · 보스 앞 돌파 원 확보'],
  solarSweep: ['태양 추적 광선', '회전 방향 확인 · 광선 안쪽으로 파고들기'],
  railBarrage: ['궤도 열차포', '1번 선로 이탈 · 청록색으로 바뀌면 복귀'],
  wakeMines: ['잔향 기뢰', '기뢰 번호 순서대로 폭발 · 원 밖으로'],
  gravityWake: ['중력 파문', '파문마다 달라지는 틈을 통과'],
  verdictGrid: ['반전 판결', '× 표시를 피해 폭발한 칸으로 이동'],
  memoryReplay: ['경로 재판', '경로 옆으로 이탈 · 마지막 폭발까지 대기'],
  throneCollapse: ['왕좌 붕괴', '피난 원에서 버티고 폭발 후 다음 원으로'],
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const circle = (x, y, radius) => ({ kind: 'circle', x, y, radius });
const line = (x, y, x2, y2, width) => ({ kind: 'line', x, y, x2, y2, width });

export function recordTerminalBossHistory(state, dt) {
  const boss = state.boss;
  boss.historyTimer = (boss.historyTimer || 0) - dt;
  if (boss.historyTimer > 0) return;
  boss.historyTimer = .5;
  boss.terminalHistory ??= [];
  boss.terminalHistory.push({ x: state.player.x, y: state.player.y });
  if (boss.terminalHistory.length > 7) boss.terminalHistory.shift();
}

function sampledTrail(boss, player, count) {
  const points = [];
  for (const p of [...(boss.terminalHistory || []), player].reverse()) {
    if (!points.length || Math.hypot(points[0].x - p.x, points[0].y - p.y) > 87) {
      points.unshift({ x: p.x, y: p.y });
    }
    if (points.length >= count) break;
  }
  return points;
}

// A cast snapshots its location and the entire sequence. The renderer and the
// combat HUD consume the same lanes, markers, order and countdown as physics.
function relayPattern(type, boss, player, stage, cast, wave, pattern) {
  const side = cast % 2 ? 1 : -1;
  const counter = {
    x: boss.x - 255, y: clamp(boss.y + side * 65, 212, 868), radius: 88,
    hold: 0, required: .4, secured: false,
  };
  pattern.counter = counter;
  // Teach a stationary pocket on the first cast. In later phases the
  // next position is committed at the tell, never tracked to the player.
  const shifts = boss.patternIndex>1 && (type==='eclipseShelter' && stage>=2 ||
    type==='relayCrossfire' && stage===3);
  if (shifts) {
    const sign = counter.y<405 ? 1 : counter.y>675 ? -1 : -side;
    const next = {...counter, y:clamp(counter.y + sign*200,206,874)};
    pattern.pockets=[counter,next];
    if (type==='relayCrossfire') pattern.pockets.push({...counter});
  }
  if (type === 'eclipseShelter') {
    // Both areas are safe. The large one is reachable without a dash and the
    // smaller one sits inside sword range, just outside contact damage.
    let x = clamp(player.x + (player.x < 720 ? 310 : -310), 395, counter.x - 340);
    let y = clamp(player.y, 305, 775);
    for (let i = 0; i < (stage === 1 ? 1 : 2); i++) {
      const shelter = { kind: 'outside', x, y, radius: 210, pocket: pattern.pockets?.[i] || counter };
      wave([shelter], i * 4.1, i ? 2.7 : 3, .85, 110);
      x = clamp(x + (x < 650 ? 385 : -385), 350, counter.x - 320);
      y = clamp(1080 - y, 335, 745);
    }
  } else if (type === 'relayCrossfire') {
    const lead = 2.45 - (stage - 1) * .25;
    const vertical = stage !== 2;
    for (let i = 0; i < (stage === 3 ? 3 : 2); i++) {
      const columns = i % 2 === 0 ? vertical : !vertical;
      const pocket = pattern.pockets?.[i] || counter;
      const center = columns ? pocket.x : pocket.y;
      const target = columns ? player.x : player.y;
      const gap = columns ? 262 : 210;
      const lanes = [];
      // The center lane homes only at the start of the tell. Keep an open
      // channel to the counter and never stack two clamped lines on an edge.
      const base = i===1 && shifts ? counter.y : i === 2 ? target + gap / 2 : target;
      for (const offset of [0, -1, 1, -2, 2]) {
        const pos = base + offset * gap;
        if (pos < 90 || pos > (columns ? 1830 : 990) || Math.abs(pos - center) < 148) continue;
        lanes.push(columns ? line(pos, 45, pos, 1035, 88) : line(45, pos, 1875, pos, 88));
      }
      wave(lanes, i * (lead + .75), lead, .65, 78);
    }
    pattern.advice = (vertical ? '세로 → 가로' : '가로 → 세로') + (stage === 3 ? ' → 세로' : '') + ' · 돌파 원 확보';
  } else {
    const sweep = (stage === 1 ? 1.9 : stage === 2 ? 2.4 : 2.85) * side;
    const angle = Math.atan2(player.y - boss.y, player.x - boss.x) - sweep / 2;
    const beam = { ...line(0, 0, 0, 0, 82), ox: boss.x, oy: boss.y, angle, sweep, inner: 410 };
    moveZone(beam, 0);
    wave([beam], 0, 2.5, 3.15, 95);
    pattern.advice = (side > 0 ? '시계 방향 회전' : '반시계 방향 회전') + ' · 광선 안쪽으로 이동';
  }
}

function arkPattern(type, boss, player, stage, cast, wave, pattern) {
  if (type === 'railBarrage') {
    const lanes = [180, 360, 540, 720, 900];
    const first = Math.round(clamp((player.y - 180) / 180, 0, 4));
    // Offset the whole rack, not a single rail. The opening lock follows the
    // pilot while the rest of the numbered lanes keep equal separation.
    const offset = clamp(player.y - lanes[first], -70, 70);
    const direction = cast % 2 ? 1 : -1;
    const stride = stage === 1 ? direction : direction * 2;
    // Each number fires only once. Route the first sidestep away from
    // the next adjacent strike, with room to turn near either wall.
    const second = lanes[(first + stride + 5) % lanes.length] + offset;
    const y = lanes[first] + offset;
    const away = y < 330 ? 1 : y > 750 ? -1 : Math.sign(y - second);
    pattern.railExit = { y, away, returned: false };
    for (let i = 0; i < stage + 2; i++) {
      const y = lanes[(first + i * stride + 10) % lanes.length] + offset;
      const rail = i % 2 ? line(1870, y, 50, y, 144) : line(50, y, 1870, y, 144);
      wave([{ ...rail, rail: true }], i * (1.1 - stage * .1), 2.55 - stage * .15, .65, 92);
    }
  } else if (type === 'wakeMines') {
    const history = sampledTrail(boss, player, 3 + stage);
    // A stationary player leaves one mine, not six superimposed blasts.
    if (history.length === 1) {
      const sign = player.x < 960 ? 1 : -1;
      history.push({ x: player.x + sign * 245, y: player.y });
    }
    // The return run detonates the newest position first. Numbers and
    // recovery sites are both assigned after choosing the direction.
    if (stage>=2 && boss.patternIndex%6===0) {
      history.reverse();
      pattern.reversed=true;
      pattern.advice='경로 역순 · 1번부터 폭발';
    }
    history.forEach((p, i) => wave([circle(p.x, p.y, 115)], i * .55, 2.25, .62, 86));
  } else {
    const angle = Math.atan2(player.y - 540, player.x - 1050);
    for (let i = 0; i <= stage; i++) {
      const origin = 145 + i * 34;
      const turn=stage===1?[0,.55]:stage===2?[0,.72,-.18]:[0,.82,-.23,.85];
      const offset = turn[i] * (cast % 2 ? 1 : -1) * (boss.patternIndex%6===5?-1:1);
      wave([{ kind: 'ring', x: 1050, y: 540, radius: origin, origin, width: 62,
        gap: angle + offset, gapWidth: .71 - .055 * stage, expand: 1100 }], i * 1.55, 2.05, 3.55, 80);
    }
  }
}

function thronePattern(type, boss, player, stage, cast, wave, pattern) {
  if (type === 'verdictGrid') {
    let start = 0;
    for (let phase = 0; phase < (stage === 3 ? 3 : 2); phase++) {
      const tiles = [];
      for (let col = 0; col < 5; col++) for (let row = 0; row < 3; row++) {
        if ((col + row + phase + cast) % 2) continue;
        // Leave a narrow, real seam between successive tile boundaries.
        // A pilot centered on the marking clears both blasts by nine pixels.
        tiles.push({ kind: 'rect', x: 240 + col * 360, y: 210 + row * 330, w: 312, h: 282 });
      }
      const lead = phase ? 2.7 - stage * .17 : 2.55;
      wave(tiles, start, lead, .68, 105);
      start += lead + 1;
    }
  } else if (type === 'memoryReplay') {
    const history = sampledTrail(boss, player, 4 + stage);
    if (stage === 3) {
      history.reverse();
      pattern.advice = '최근 위치부터 역순 폭발 · 경로 옆으로';
    }
    history.forEach((p, i) => {
      const marks = [circle(p.x, p.y, 120)];
      if (i && stage >= 2) marks.unshift(line(history[i - 1].x, history[i - 1].y, p.x, p.y, 96));
      wave(marks, i * .43, 2.3, .62, 90);
    });
    if (stage >= 2) {
      // Do not track the pilot after the tell starts. Wait until the whole
      // recording clears, then sample the new position exactly once.
      wave([{ ...circle(0, 0, 160), seal: true }], pattern.duration + .45, 2.5, .7, 100);
    }
  } else {
    // Keep the entire evacuation corridor clear of the boss's contact disc.
    const limit = boss.x - boss.radius - 250;
    const x = clamp(player.x, 480, limit), y = clamp(player.y, 325, 755);
    const next = { kind: 'outside', x: x > 800 ? x - 430 : Math.min(limit, x + 430),
      y: y + (y < 540 ? 260 : -260), radius: 205 };
    const points = [{ kind: 'outside', x, y, radius: 220 }, next];
    if (stage === 3) points.push({ kind: 'outside', x: Math.min(limit, 960, next.x + 420),
      y: next.y < 540 ? 725 : 355, radius: 185 });
    points.forEach((shape, i) => wave([shape], i * 3.7, 2.8, .74, 120));
  }
}

export function beginTerminalBossPattern(state, emit) {
  const { boss, player } = state;
  const cast = boss.patternIndex++;
  const type = boss.patterns[cast % boss.patterns.length];
  const stage = boss.stage;
  const pattern = {
    terminal: true, type, phase: 'warning', elapsed: 0, zones: [], steps: 0, step: 1,
    x: boss.x, y: boss.y, label: TERMINAL_PATTERN_LABELS[type][0], advice: TERMINAL_PATTERN_LABELS[type][1],
    counter: null, hit: false, nextFireIn: 0, duration: 0, life: 0, maxLife: 0,
  };
  const wave = (shapes, start, warning, duration, damage) => {
    const order = ++pattern.steps;
    for (const shape of shapes) pattern.zones.push({ shape, order, start, warning, duration, damage, hit: false, fired: false });
    pattern.duration = Math.max(pattern.duration, start + warning + duration);
  };
  // A four-cast rotation would otherwise repeat the exact same sweep,
  // ordering and grid parity every time a signature comes back around.
  const variant = cast + Math.floor(cast / boss.patterns.length) + stage - 1;
  if (['eclipseShelter', 'relayCrossfire', 'solarSweep'].includes(type)) {
    relayPattern(type, boss, player, stage, variant, wave, pattern);
    beginHelio(pattern);
  } else if (['railBarrage', 'wakeMines', 'gravityWake'].includes(type)) {
    arkPattern(type, boss, player, stage, variant, wave, pattern);
    beginChrono(pattern,boss,player);
  } else thronePattern(type, boss, player, stage, variant, wave, pattern);
  pattern.life = pattern.maxLife = pattern.duration;
  pattern.nextFireIn = pattern.zones[0].warning;
  boss.activePattern = pattern;
  boss.animationState = 'windup';
  boss.animationTimer = boss.attackTimer = pattern.nextFireIn;
  emit('bossPatternTelegraph', { pattern: type, title: pattern.label, message: pattern.advice, stage });
}

function moveZone(shape, progress) {
  if (shape.sweep) {
    const angle = shape.angle + shape.sweep * progress;
    shape.x = shape.ox + Math.cos(angle) * shape.inner;
    shape.y = shape.oy + Math.sin(angle) * shape.inner;
    shape.x2 = shape.ox + Math.cos(angle) * 2000;
    shape.y2 = shape.oy + Math.sin(angle) * 2000;
  }
  if (shape.expand) shape.radius = shape.origin + shape.expand * progress;
}

// Shared interval boundaries prevent a frame of invisible damage at either end.
export function terminalZoneTime(zone, elapsed) {
  const fireAt = zone.start + zone.warning;
  if (elapsed < zone.start || elapsed >= fireAt + zone.duration) return null;
  return {
    active: elapsed >= fireAt,
    charge: Math.min(1, (elapsed - zone.start) / zone.warning),
    progress: Math.max(0, (elapsed - fireAt) / zone.duration),
  };
}

export function stepTerminalBossPattern(state, dt, damage, emit) {
  const boss = state.boss, p = boss.activePattern;
  if (!p?.terminal) return;
  p.elapsed += dt;
  p.life = Math.max(0, p.duration - p.elapsed);
  advanceHelio(p);
  let active = false, activeSeconds = 0, nextFire = Infinity, firedOrder = 0;
  for (const z of p.zones) {
    const remaining = z.start + z.warning - p.elapsed;
    if (remaining > 0) nextFire = Math.min(nextFire, remaining);
    const timing = terminalZoneTime(z, p.elapsed);
    if (!timing) continue;
    if (z.shape.seal && !z.locked) {
      z.locked = true;
      z.shape.x = state.player.x;
      z.shape.y = state.player.y;
      p.advice = '기록 봉인 · 마지막 원 밖으로 이동';
    }
    if (!timing.active) continue;
    p.step = Math.max(p.step, z.order);
    active = true;
    activeSeconds = Math.max(activeSeconds, Math.min(dt, -remaining));
    if (!z.fired) {
      z.fired = true;
      if (z.order !== firedOrder) {
        onHelioFire(state,p,z,emit);
        emit('bossPatternFire', { pattern: p.type, order: z.order, reflected:p.helio?.guardOrder === z.order ||
          (p.chrono?.target===z.order && z.shape.kind!=='ring') });
      }
      firedOrder = z.order;
    }
    moveZone(z.shape, timing.progress);
    if(p.chrono)chronoContact(state,p,z,emit);
    const guarded = (p.helio?.guardOrder === z.order && p.elapsed < p.helio.guardUntil) || p.chrono?.guardOrder===z.order;
    const before = state.player.hp;
    if (!guarded && !z.hit && terminalShapeHits(z.shape, state.player) && damage(z.damage, 'boss:' + p.type)) {
      // Multiple tiles or segments on the same beat count as one attack.
      for (const peer of p.zones) if (peer.order === z.order) peer.hit = true;
      // A single cast can cost more hull than the final hit. Ignore shield-only hits.
      if (state.player.hp < before) {
        p.hullHits = (p.hullHits || 0) + 1;
        p.hullLost = (p.hullLost || 0) + before - state.player.hp;
        if (p.hullHits >= 2 && p.hullLost > (state.stats.worstSequence?.loss || 0)) {
          state.stats.worstSequence = { type: p.type, label: p.label, hits: p.hullHits, loss: p.hullLost };
        }
      }
      p.hit = true;
      state.stats.bossPatternsHit++;
    }
  }
  p.nextFireIn = Number.isFinite(nextFire) ? nextFire : 0;
  if (p.railExit && !p.railExit.returned) {
    const first = p.zones[0];
    if (p.elapsed >= first.start + first.warning + first.duration) {
      p.railExit.returned = true;
      p.advice = '1번 선로 통과 가능 · 다음 포격 회피';
    }
  }
  const c = p.counter;
  if(p.chrono)advanceChrono(state,p,dt,emit);
  if (c) {
    if (p.hit) c.secured = false;
    if (!c.secured) {
      const inside = Math.hypot(state.player.x - c.x, state.player.y - c.y) + (state.player.radius || 0) <= c.radius;
      c.hold = !p.hit && active && inside ? Math.min(c.required, c.hold + activeSeconds) : 0;
      c.secured = c.hold >= c.required;
    }
  }
  p.phase = active ? 'active' : 'warning';
  boss.animationState = active ? 'attack' : 'windup';
  boss.animationTimer = boss.attackTimer = active ? .2 : p.nextFireIn;
  if (p.elapsed >= p.duration) {
    if (!p.hit) state.stats.bossPatternsDodged++;
    boss.activePattern = null;
    // Count the reward only at resolution. A later hit on this cast or a
    // phase change can still interrupt a captured pocket.
    boss.breach = !p.hit && !!(c?.secured || p.chrono?.secured);
    if (boss.breach) state.stats.bossBreaches = (state.stats.bossBreaches || 0) + 1;
    boss.weakness = p.hit ? 1.8 : boss.breach ? 4.6 : 3.2;
    if (p.helio) finishHelio(state,p,emit);
    if (p.chrono) finishChrono(state,p,emit);
    boss.patternCooldown = boss.weakness + .7;
    emit('objectiveCheckpoint', { text: p.hit ? '코어 노출 · 반격 기회'
      : p.chrono?.secured ? '시간 역전 · 코어 노출 ' + boss.weakness.toFixed(1) + '초'
      : c?.secured ? '근접 돌파 성공 · 코어 노출 ' + boss.weakness.toFixed(1) + '초' : '모두 회피 · 코어 노출 연장' });
  }
}
