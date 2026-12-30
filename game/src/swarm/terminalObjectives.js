import { incomingShot } from './shotThreat.js';
import { stepRelayMission } from './relayMission.js';
import { stepArkMission } from './arkMission.js';
import { stepKeyMission } from './keyMission.js';
import { TERMINAL_CAMPAIGN } from '../game/content/terminalCampaign.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const center = Object.freeze({ x: 2048, y: 2048 });
const point = (id, label, x, y, radius = 145) => ({ id, label, x, y, radius, charge: 0, complete: false });
const missionLogic = { relays: stepRelayMission, escort: stepArkMission, keys: stepKeyMission };

export function createTerminalObjective(regionId) {
  const definition = TERMINAL_CAMPAIGN[regionId];
  if (!definition) return null;
  const kind = definition.missionKind;
  return {
    kind, title: definition.koreanName, elapsed: 0, complete: false, failed: false,
    progress: 0, deposited: 0, carrying: null, channel: 0, nextHazard: 12, nextSpawn: 4,
    hazards: [], serial: 0, milestones: [], signals: [], tactical: null, route: null, checkpoint: 0, message: '',
    nodes: kind === 'relays' ? [point('a', '서부 중계기', 1300, 1530), point('b', '동부 중계기', 2790, 1510), point('c', '남부 중계기', 2048, 2860)]
      : kind === 'keys' ? [point('a', '기록 인증고', 1300, 1370), point('b', '생존 인증고', 2820, 1490), point('c', '판결 인증고', 2420, 2900)] : [],
    hub: point('hub', kind === 'relays' ? '중앙 송신대' : '중앙 접속대', center.x, center.y, 170),
    ark: kind === 'escort' ? { x: 1450, y: 2048, hp: 720, maxHp: 720, radius: 84, moving: false } : null,
    routeChoices: [point('fast', '고속 항로 · 포격 증가', 2160, 1660, 170), point('safe', '정비 항로 · 선체 수리', 2160, 2440, 170)],
    waypoints: [{ x: 1970, y: 2048 }],
  };
}

function finish(m) {
  m.complete = true;
  m.progress = 1;
  m.hazards.length = 0;
  m.tactical = null;
  m.message = '작전 목표 달성 · 보스 구역 연결';
}

// A single geometry representation owns both hit testing and the warning art.
export function terminalShapeHits(shape, player) {
  const r = player.radius || 0;
  if (shape.kind === 'circle') return distance(shape, player) <= shape.radius + r;
  if (shape.kind === 'outside') {
    const inside = zone => distance(zone, player) + r <= zone.radius;
    return !inside(shape) && !(shape.pocket && inside(shape.pocket));
  }
  if (shape.kind === 'rect') {
    // A disc near a corner can miss both edges despite overlapping the box's
    // axis-aligned bounds. Use the closest point on the painted rectangle.
    const dx = Math.max(0, Math.abs(player.x - shape.x) - shape.w / 2);
    const dy = Math.max(0, Math.abs(player.y - shape.y) - shape.h / 2);
    return dx * dx + dy * dy <= r * r;
  }
  if (shape.kind === 'line') {
    const dx = shape.x2 - shape.x, dy = shape.y2 - shape.y;
    const t = Math.max(0, Math.min(1, ((player.x - shape.x) * dx + (player.y - shape.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(player.x - shape.x - dx * t, player.y - shape.y - dy * t) <= shape.width / 2 + r;
  }
  if (shape.kind === 'ring') {
    const d = distance(shape, player);
    const inner = shape.radius - shape.width / 2, outer = shape.radius + shape.width / 2;
    if (d < inner - r || d > outer + r) return false;
    const angle = Math.atan2(player.y - shape.y, player.x - shape.x);
    const diff = Math.atan2(Math.sin(angle - shape.gap), Math.cos(angle - shape.gap));
    const offset = shape.gapWidth - Math.abs(diff);
    if (offset <= 0) return true;
    // Inside the angular gap only the two radial ends can still clip the hull.
    const along = d * Math.cos(offset);
    return Math.hypot(d * Math.sin(offset), along - Math.max(inner, Math.min(outer, along))) <= r;
  }
  return false;
}

function updateHazards(state, m, dt, damage) {
  for (const h of m.hazards) {
    h.elapsed += dt;
    if (!h.fired && h.elapsed >= h.warning) {
      h.fired = true;
      if (terminalShapeHits(h.shape, state.player)) damage(44, 'orbitalStrike');
      if (m.ark && terminalShapeHits(h.shape, m.ark)) m.ark.hp = Math.max(0, m.ark.hp - 36);
    }
  }
  m.hazards = m.hazards.filter(h => h.elapsed < h.warning + .65);
  if (m.kind === 'keys' && m.deposited === 3) return;
  m.nextHazard -= dt;
  if (m.nextHazard > 0) return;
  m.nextHazard = m.kind === 'escort' ? (m.route === 'fast' ? 4.8 : 10) : m.carrying ? 4.8 : 9;
  const fast = m.kind === 'escort' && m.route === 'fast';
  const id = ++m.serial;
  const shape = {kind:'circle', x:state.player.x, y:state.player.y, radius:m.ark ? 122 : 150};
  if (m.ark && m.route && id % 2 === 1) {
    // Commit to the current leg, never follow the hull after the warning.
    const next = m.waypoints[m.checkpoint];
    const lead = Math.min(1, 156 / Math.max(1, distance(next, m.ark)));
    shape.x = m.ark.x + (next.x - m.ark.x) * lead;
    shape.y = m.ark.y + (next.y - m.ark.y) * lead;
  }
  m.hazards.push({ id, elapsed:0, warning:2.4, fired:false, shape,
    flank:fast ? (id % 2 === 1 ? 1 : -1) : 0 });
}

export function stepTerminalObjective(state, dt, damage) {
  const m = state.expedition?.mission;
  const guardian = state.expedition?.midBoss;
  if (!m || m.complete || m.failed || state.phase !== 'swarm' ||
      (guardian?.spawned && !guardian.defeated)) return;
  m.elapsed += dt;
  updateHazards(state, m, dt, damage);
  if (m.ark && m.ark.hp <= 0) return stepArkMission(state,m,dt);
  if (state.player.dead) return;
  missionLogic[m.kind](state, m, dt);
  if (m.complete) finish(m);
}

export function getTerminalTargets(m) {
  if (!m || m.complete) return [];
  if (m.kind === 'escort') return m.checkpoint === 1 && !m.route ? m.routeChoices : [{ ...m.ark, id: 'ark', label: '생존자 방주', radius: 310 }];
  if (m.kind === 'relays') return m.nodes.every(n => n.complete) ? [m.hub] : m.nodes.filter(n => !n.complete);
  return m.carrying || m.deposited === 3 ? [m.hub] : m.nodes.filter(n => !n.complete);
}

// These are the same circles used by the live mission. Never predict a
// future socket or reveal a hidden marker while the guardian is active.
function missionDetail(state, m, target) {
  const guardian = state.expedition?.midBoss;
  if (!target || target.distance > target.radius + 28 || guardian?.spawned && !guardian.defeated) return null;
  const markers = [];
  const mark = (zone, kind) => {
    if (zone && !zone.done && !zone.hit) markers.push({ kind, x: zone.x, y: zone.y, radius: zone.radius });
  };
  let inner = 0;
  if (m.kind === 'escort') {
    if (target.id !== 'ark') return null;
    const repair = state.terrain?.tactics;
    if (repair?.effect === 'repair') mark(repair.marker, 'repair');
    if (m.vanguard?.active) mark(m.vanguard, 'guard');
  } else if (m.kind === 'relays') {
    const tuning = (target.id === 'hub' ? m.hub : m.nodes.find(n => n.id === target.id))?.tuning;
    if (tuning && !tuning.spent && !tuning.armed) {
      if (tuning.mode === 'rim') inner = tuning.inner;
      else if (target.id === 'hub') mark(tuning.spots[tuning.stage], 'pad');
      else for (const pad of tuning.spots) mark(pad, 'pad');
    }
  } else {
    const pad = m.keyOps?.socket;
    if (pad && pad.life > 0 && pad.kind === 'sync') mark(pad, pad.open ? 'counter' : 'pad');
    if (pad?.kind === 'vault' && !m.carrying) mark(pad, 'pad');
  }
  return { inner, markers };
}

export function getTerminalHud(state) {
  const m = state.expedition?.mission;
  if (!m) return null;
  const targets = getTerminalTargets(m).map(n => ({ id: n.id, label: n.label, x: n.x, y: n.y, radius: n.radius,
    distance: Math.round(distance(n, state.player)), angle: Math.atan2(n.y - state.player.y, n.x - state.player.x),
    progress: n.id === 'hub' ? m.channel / (m.kind === 'keys' ? 16 : 14) : n.charge / (m.kind === 'keys' ? 6 : 10) || 0,
  })).sort((a, b) => a.distance - b.distance);
  const imminent=m.hazards.filter(h=>!h.fired).sort((a,b)=>(a.warning-a.elapsed)-(b.warning-b.elapsed))[0];
  const count=m.kind==='keys' ? m.deposited : m.kind==='escort' ? m.checkpoint : m.nodes.filter(n=>n.complete).length;
  const total=m.kind==='escort' ? m.route ? m.waypoints.length : 0 : 3;
  const channeling=m.kind==='relays' && count===3 || m.kind==='keys' && m.deposited===3;
  const sniper = (m.relay || m.keyOps) && (
    state.enemies?.some(e => !e.dead && e.aimTimer > 0 && e.aimTimer < .65 && e.combatRole === 'sniper') ||
    incomingShot(state.enemyProjectiles || [], state.player, 'sniper')
  );
  return { kind: m.kind, title: m.title, count, total, channeling, tactical: m.tactical ? {...m.tactical} : null,
    detail: missionDetail(state, m, targets[0]),
    sniper:!!sniper, relayCharges:Math.floor((m.relay?.isolatedCount||0)/2),
    nextImpact: imminent ? Math.max(0,imminent.warning-imminent.elapsed) : null,
    beat: m.keyOps?.beat || 0, counters: m.keyOps?.parries || 0, gate: m.keyOps?.socket?.kind,
    routeLabel: m.route==='fast' ? '고속 항로' : m.route==='safe' ? '정비 항로' : '항로 선택 전',
    reservedShield: !!m.vanguard?.shield, intercepts: m.vanguard?.intercepts || 0,
    jammers: m.relay?.jammerIds?.length || 0, message: m.message, progress: m.progress, complete: m.complete,
    captured: m.nodes.filter(n => n.complete).length, deposited: m.deposited, carrying: Boolean(m.carrying),
    channel: m.channel, route: m.route, ark: m.ark ? { hp: m.ark.hp, maxHp: m.ark.maxHp, moving: m.ark.moving, charges:m.ark.charges||0 } : null, targets };
}
