// A relay is never filled by a skill. Attunement primes a discharge that
// filters interference for a few seconds while the squad stays on site.
const CAPTURE = 10;
const TRANSMIT = 14;
const PREVIEW = 1.6;
const lessons = {
  a: { direction: '서부', pattern: 'eclipseShelter', title: '일식 피난', tip: '심판이 시작되면 피난 원으로' },
  b: { direction: '동부', pattern: 'solarSweep', title: '회전 광선', tip: '회전하는 광선 안쪽으로' },
  c: { direction: '남부', pattern: 'relayCrossfire', title: '교차 포격', tip: '포격 사이의 빈틈으로' },
};
const sq = n => n * n;
const dist2 = (a, b) => sq(a.x - b.x) + sq(a.y - b.y);
const spot = (x, y, radius) => ({ x, y, radius, hit: false });
const contains = (area, player) => dist2(area, player) <= sq(area.radius);
const advance = (amount, dt, max) => amount + dt >= max - 1e-8 ? max : amount + dt;
const timeText = n => (Math.floor(n * 10 + 1e-8) / 10).toFixed(1);

function prepare(m) {
  m.signals ??= [];
  for (const n of [...m.nodes, m.hub]) {
    const t = n.tuning = { armed: false, spent: false, value: 0, stage: 0, amount: 0, spots: [] };
    if (n !== m.hub) t.pattern = lessons[n.id].pattern;
    n.jammerCount = 0;
    n.blocked = false;
    if (n.id === 'a') {
      t.mode = 'core';
      t.required = 1.1;
      t.spots.push(spot(n.x, n.y, 74));
    } else if (n.id === 'b') {
      t.mode = 'rim';
      t.required = 125;
      t.inner = 72;
      t.previousX = null;
    } else if (n.id === 'c') {
      t.mode = 'pair';
      t.required = 2;
      t.spots.push(spot(n.x - 82, n.y, 55), spot(n.x + 82, n.y, 55));
    } else {
      t.mode = 'sweep';
      t.required = .55;
      for (const source of m.nodes) {
        const scale = 95 / Math.hypot(source.x - n.x, source.y - n.y);
        t.spots.push({ ...spot(n.x + (source.x - n.x) * scale, n.y + (source.y - n.y) * scale, 62), sourceId: source.id });
      }
    }
  }
  m.relay = {
    focusId: null, inside: false, blocked: false, jammerIds: [], jamRadius: 185,
    shield: 0, shieldMax: 0, shieldId: null, lastPulse: 0, lastStep: null,
    tunedCount: 0, isolatedCount: 0,
  };
  m.tactical = { label: '', detail: '', tone: 'normal', value: 0 };
}

function selectFocus(m, player) {
  let nearest = null, distance = Infinity;
  for (const n of m.nodes) {
    if (n.complete) continue;
    const d = dist2(n, player);
    if (d < distance) { nearest = n; distance = d; }
  }
  return nearest || m.hub;
}

function findJammers(state, m, target) {
  const r = m.relay;
  r.jammerIds.length = 0;
  r.focusId = target.id;
  r.inside = contains(target, state.player);
  r.jamRadius = target === m.hub ? 160 : 185;
  for (const n of target === m.hub ? [m.hub] : m.nodes) {
    if (n.complete) continue;
    n.jammerCount = 0;
    for (const e of state.enemies) {
      if (e.dead || e.spawnDelay > 0 || dist2(e, n) >= sq(r.jamRadius)) continue;
      n.jammerCount++;
      if (n === target && e.id != null) r.jammerIds.push(e.id);
    }
    n.blocked = n.jammerCount > 0 && !(r.shieldId === n.id && r.shield > 0);
  }
  r.blocked = r.inside && target.blocked;
}

function sweepStage(m) {
  const t = m.hub.tuning;
  const stage = Math.min(2, Math.floor(m.channel * 3 / TRANSMIT + 1e-8));
  t.pattern = lessons[t.spots[stage].sourceId].pattern;
  // The forecast runs off actual broadcast time, so leaving the circle or
  // losing the signal freezes both the destination and its countdown.
  t.remaining = Math.max(0, TRANSMIT * (stage + 1) / 3 - m.channel);
  t.preview = t.remaining <= PREVIEW + 1e-8 ? t.spots[stage + 1] ?? null : null;
  t.previewProgress = t.preview ? Math.max(0, 1 - t.remaining / PREVIEW) : 0;
  if (t.stage === stage) return;
  t.stage = stage;
  t.amount = t.value = 0;
  t.spent = t.armed = false;
}

function tune(m, target, p, dt) {
  const t = target.tuning;
  if (t.armed || t.spent) return;
  if (t.mode === 'rim') {
    // Count tangential movement only. Radial dashes and re-entry cannot
    // shortcut the rim, and either direction works.
    const x = p.x - target.x, y = p.y - target.y;
    const radius = Math.hypot(x, y);
    if (radius < t.inner) { t.previousX = null; return; }
    if (t.previousX !== null) {
      const cross = t.previousX * y - t.previousY * x;
      const dot = t.previousX * x + t.previousY * y;
      if (dot > 0) t.amount += Math.min(Math.abs(cross) / Math.max(radius, t.previousRadius), dt * 1050);
    }
    t.previousX = x; t.previousY = y; t.previousRadius = radius;
  } else if (t.mode === 'pair') {
    for (const pad of t.spots) {
      if (pad.hit || !contains(pad, p)) continue;
      pad.hit = true;
      t.amount++;
    }
  } else {
    const pad = t.spots[t.stage];
    t.amount = contains(pad, p) ? advance(t.amount, dt, t.required) : 0;
    pad.hit = t.amount >= t.required;
  }
  t.value = Math.min(1, t.amount / t.required);
  if (t.value < 1) return;
  t.armed = true;
  if (Number.isFinite(p.dashCooldown)) p.dashCooldown = 0;
  m.relay.tunedCount++;
  m.signals.push({ kind: 'tuning', x: p.x, y: p.y });
}

// The terrain simulation resolves dash collisions after the mission step.
// Consume that exact emitted pulse on the next frame, never the dash button
// itself. A gap in the mission clock (guardian encounter) invalidates it.
function discharge(state, m, target, now, dt) {
  const r = m.relay, terrain = state.terrain?.tactics;
  r.shield = r.shield - dt <= 1e-8 ? 0 : r.shield - dt;
  if (r.shieldId !== target.id) r.shield = 0;
  const pulse = terrain?.relayReady ?? 0;
  const recent = r.lastStep !== null && now - r.lastStep <= Math.max(.1, dt * 1.5);
  if (recent && pulse > r.lastPulse && pulse > now && terrain.marker?.id === target.id) {
    const t = target.tuning;
    r.shieldId = target.id;
    r.shield = r.shieldMax = t.armed ? 3.2 : 1.2;
    if (t.armed) {
      t.armed = false;
      t.spent = true;
      r.isolatedCount++;
      m.signals.push({ kind: 'isolation', x: target.x, y: target.y });
    }
  }
  r.lastPulse = pulse;
  r.lastStep = now;
}

function hint(m, label, detail, tone = 'normal', value = 0) {
  const h = m.tactical;
  h.label = label;
  h.detail = detail;
  h.tone = tone;
  h.value = Math.max(0, Math.min(1, value));
}

function updateReadout(m, n, readyIn) {
  const r = m.relay, t = n.tuning, hub = n === m.hub;
  const lesson = lessons[hub ? t.spots[t.stage].sourceId : n.id];
  const next = t.preview && lessons[t.preview.sourceId];
  if (r.inside) {
    m.message = hub ? '송신 ' + (t.stage + 1) + '/3 · ' + timeText(m.channel) + '/14초'
      : n.label + ' · ' + timeText(n.charge) + '/10초';
  } else {
    const captured = m.nodes.filter(node => node.complete).length;
    m.message = hub ? '중앙 송신대 · 원 안에서 14초' : '중계기 ' + captured + '/3 · 원하는 곳부터 점령';
    hint(m, '벗어나도 진행 유지', n.label + ' ' + timeText(hub ? m.channel : n.charge) + '초', 'normal', hub ? m.channel / TRANSMIT : n.charge / CAPTURE);
    return;
  }
  if (r.blocked) {
    const action = t.armed ? '지금 대시해 3.2초 차단' : '표시된 적 처치 또는 대시';
    hint(m, '방해 ' + n.jammerCount + '기', readyIn <= 0 ? action : '표시된 적부터 처치', 'danger', t.value);
  } else if (next) {
    const action = t.armed && readyIn <= 0 ? '대시 후 점선 원으로' : '점선 원으로 이동';
    const until = (Math.ceil(t.remaining * 10 - 1e-8) / 10).toFixed(1);
    hint(m, next.direction + ' 전환 ' + until + '초', action, 'ready', t.previewProgress);
  } else if (r.shield > 0) {
    hint(m, '방해 차단 ' + timeText(r.shield) + '초', n.jammerCount ? '방해 ' + n.jammerCount + '기 무시' : '원 안에서 연결 유지',
      'success', r.shield / r.shieldMax);
  } else if (t.armed) {
    hint(m, '조율 완료', readyIn > 0 ? '방전까지 ' + Math.ceil(readyIn) + '초' : '대시로 방해 3.2초 차단', 'ready', 1);
  } else if (t.spent) {
    hint(m, lesson.title, lesson.tip, 'success', 1);
  } else if (t.mode === 'core') {
    hint(m, lesson.title, '중앙에 1.1초 머물기', 'ready', t.value);
  } else if (t.mode === 'rim') {
    hint(m, lesson.title, '원 가장자리를 따라 이동', 'ready', t.value);
  } else if (t.mode === 'pair') {
    hint(m, lesson.title + ' ' + t.amount + '/2', t.amount ? '틈을 지나 반대쪽 원으로' : '좌우 접점 밟기', 'ready', t.value);
  } else {
    hint(m, lesson.direction + ' · ' + lesson.title, '밝은 원 안에 0.55초', 'ready', t.value);
  }
}

export function stepRelayMission(state, m, dt) {
  if (m.complete || m.failed || m.kind !== 'relays') return;
  if (!m.relay) prepare(m);
  const mid = state.expedition?.midBoss;
  if ((mid?.spawned && !mid.defeated) || state.phase !== 'swarm' || state.player.dead || !(dt > 0)) {
    m.relay.lastStep = null;
    return;
  }
  const now = state.time ?? m.elapsed;
  const p = state.player, r = m.relay;
  let n = selectFocus(m, p);
  sweepStage(m);
  discharge(state, m, n, now, dt);
  findJammers(state, m, n);
  for (const other of m.nodes) {
    if (other === n && r.inside) continue;
    const t = other.tuning;
    if (t.mode === 'rim') t.previousX = null;
    if (t.mode === 'core' && !t.armed && !t.spent) t.amount = t.value = 0;
  }
  if (r.inside) {
    tune(m, n, p, dt);
    if (!r.blocked && n === m.hub) {
      m.channel = advance(m.channel, dt, TRANSMIT);
      sweepStage(m);
      if (m.channel >= TRANSMIT) {
        m.complete = n.complete = true;
        m.progress = 1;
        m.hazards.length = 0;
        m.message = '중앙 송신 완료';
        hint(m, '연결 성공', '보스 구역 개방', 'success', 1);
        return;
      }
    } else if (!r.blocked) {
      n.charge = advance(n.charge, dt, CAPTURE);
      if (n.charge >= CAPTURE) {
        n.complete = true;
        n.blocked = false;
        n.jammerCount = 0;
        m.milestones.push(n.label + ' 확보');
        r.shield = 0;
        n = selectFocus(m, p);
        findJammers(state, m, n);
      }
    }
  } else if (n === m.hub && !n.tuning.armed && !n.tuning.spent) {
    n.tuning.amount = n.tuning.value = 0;
  }
  m.progress = (m.nodes.reduce((sum, node) => sum + (node.complete ? 1 : node.charge / CAPTURE), 0) + m.channel / TRANSMIT) / 4;
  updateReadout(m, n, Math.max(p.dashCooldown || 0, (state.terrain?.tactics?.relayReady || 0) - now));
}
