import type Phaser from 'phaser';
import { getTerminalTargets, terminalShapeHits } from '../../swarm/terminalObjectives.js';
import { ARK_ROUTES } from '../../swarm/arkMission.js';

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
type View = { left: number; top: number; width: number; height: number };
type Caption = (x: number, y: number, text: string, color: number) => void;
const DARK = 0x081627, GOLD = 0xffcc72, MINT = 0x78ffdb, CYAN = 0x81e8ff, PINK = 0xff8190, LILAC = 0xdfbbff;
const TAU = Math.PI * 2;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

export function fieldMission(state: any) {
  const ex = state.expedition, m = ex?.mission;
  if (state.phase !== 'swarm' || !m || m.complete || m.failed || ex.bossRoom ||
      (ex.midBoss?.spawned && !ex.midBoss.defeated)) return undefined;
  return m;
}

// Intersect a player-to-objective ray with the playable part of the screen.
// Leave space for the route briefing, minimap and mobile thumb controls.
export function missionBearing(view: View, player: Point, goal: Point, k: number) {
  const { left, top, width: w, height: h } = view;
  const inset = Math.min(w * .19, Math.max(72 * k, w * .11));
  const x1 = left + inset, x2 = left + w - inset;
  const y1 = top + h * .29, y2 = top + h * .71;
  const x = Math.max(x1, Math.min(x2, player.x)), y = Math.max(y1, Math.min(y2, player.y));
  const dx = goal.x - x, dy = goal.y - y;
  const tx = dx ? ((dx < 0 ? x1 : x2) - x) / dx : Infinity;
  const ty = dy ? ((dy < 0 ? y1 : y2) - y) / dy : Infinity;
  const t = Math.min(tx, ty);
  if (t >= 1 || t < 0 || t * Math.hypot(dx, dy) < 60 * k) return;
  return { x: x + dx * t, y: y + dy * t, angle: Math.atan2(goal.y - player.y, goal.x - player.x) };
}

export function captureRatio(m: any, n: any) {
  if (m.kind === 'escort') return 0;
  if (n.id === 'hub') return clamp(m.channel / (m.kind === 'keys' ? 16 : 14));
  return clamp(n.charge / (m.kind === 'keys' ? 6 : 10));
}

function arrow(g: Graphics, x: number, y: number, a: number, r: number, color: number, alpha: number) {
  const dx = Math.cos(a) * r, dy = Math.sin(a) * r;
  g.lineStyle(r * .29, color, alpha).beginPath().moveTo(x - dx - dy * .68, y - dy + dx * .68)
    .lineTo(x, y).lineTo(x - dx + dy * .68, y - dy - dx * .68).strokePath();
}

function progressRing(g: Graphics, x: number, y: number, radius: number, p: number, k: number, tint: number) {
  const r = radius - 6 * k;
  g.lineStyle(8 * k, DARK, .74).strokeCircle(x, y, r);
  g.lineStyle(4 * k, tint, .26).strokeCircle(x, y, r);
  if (p <= .001) return;
  const end = TAU * p - Math.PI / 2;
  g.lineStyle(6 * k, tint, 1).beginPath().arc(x, y, r, -Math.PI / 2, end).strokePath();
  g.fillStyle(0xfbffff, 1).fillCircle(x + Math.cos(end) * r, y + Math.sin(end) * r, 4.3 * k);
}

function route(g: Graphics, from: Point, to: Point, color: number, k: number, time: number, primary: boolean) {
  const d = distance(from, to);
  if (d < 2) return;
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  g.lineStyle((primary ? 13 : 4) * k, color, primary ? .09 : .21).lineBetween(from.x, from.y, to.x, to.y);
  g.lineStyle(1.6 * k, color, primary ? .6 : .3);
  for (let n = 0; n < d; n += 41 * k) {
    const end = Math.min(d, n + 21 * k);
    g.lineBetween(from.x + dx * n, from.y + dy * n, from.x + dx * end, from.y + dy * end);
  }
  if (primary) for (let n = (time * 64 % 126 + 40) * k; n < d - 20; n += 126 * k) {
    arrow(g, from.x + dx * n, from.y + dy * n, angle, 12 * k, color, .85);
  }
}

// These are the two *ship* paths after the fork. The player's control
// switches are offset from the track and aren't waypoints for the ship.
const fork = [ARK_ROUTES.fast, ARK_ROUTES.safe];

function escort(g: Graphics, m: any, player: Point, k: number, time: number, model: boolean, caption: Caption) {
  const { ark, waypoints, checkpoint } = m, { x, y } = ark;
  if (!m.route) for (let i = 0; i < fork.length; i++) {
    let from = waypoints[0];
    for (const to of fork[i]) {
      route(g, from, to, i ? MINT : GOLD, k, 0, false);
      from = to;
    }
  }
  for (let i = checkpoint; i < waypoints.length; i++) {
    route(g, i === checkpoint ? ark : waypoints[i - 1], waypoints[i],
      m.route === 'fast' ? GOLD : CYAN, k, time, i === checkpoint);
  }
  if (!model) {
    // Compact, open-sided hull for Canvas and WebGL context recovery.
    const opacity = distance(ark, player) < 118 ? .27 : .94;
    g.fillStyle(0x142435, opacity).fillRoundedRect(x - 78, y - 41, 156, 82, 21);
    g.lineStyle(3, CYAN, opacity).strokeRoundedRect(x - 78, y - 41, 156, 82, 21);
    g.fillStyle(0xb5d9e5, opacity).fillRoundedRect(x + 19, y - 33, 44, 66, 12);
    g.fillStyle(0x216580, opacity).fillRoundedRect(x + 31, y - 29, 23, 58, 8);
    for (let i = 0; i < 4; i++) g.fillStyle(CYAN, opacity).fillRect(x - 59 + 19 * i, y - 23, 12, 46);
    for (const side of [-1, 1]) {
      g.fillStyle(0x708fa7, opacity).fillRoundedRect(x - 81, y + side * 41 - 8, 126, 16, 5);
      g.fillStyle(GOLD, opacity).fillRect(x - 60, y + side * 41 - 2, 47, 4);
    }
  }
  const integrity = clamp(ark.hp / ark.maxHp);
  const color = integrity > .55 ? MINT : integrity > .3 ? GOLD : PINK;
  const w = Math.max(135, 104 * k), h = 5 * k;
  const barY = y - Math.max(95, 57 * k);
  const barX = x - w / 2 - (!m.route && checkpoint === 1 ? 54 * k : m.vanguard?.active && m.vanguard.angle < -.45 ? 40 : 0);
  g.fillStyle(DARK, .92).fillRect(barX - 2 * k, barY - 2 * k, w + 4 * k, h + 4 * k);
  g.fillStyle(color, .99).fillRect(barX, barY, w * integrity, h);
  g.lineStyle(k, DARK, .92);
  for (let i = 1; i < 5; i++) g.lineBetween(barX + w * i / 5, barY, barX + w * i / 5, barY + h);
  caption(barX + w / 2, barY - 20 * k, '방주 ' + Math.ceil(100 * integrity) + '%', color);
}

function stations(g: Graphics, m: any, player: Point, k: number, model: boolean) {
  for (const node of m.nodes) {
    if (!node.complete || node.id === m.carrying) continue;
    route(g, node, m.hub, m.kind === 'relays' ? MINT : LILAC, k, 0, false);
  }
  for (const node of [...m.nodes, m.hub]) {
    const { x, y } = node;
    if (!model) {
      const alpha = distance(player, node) < 100 ? .27 : .93;
      const tint = node.complete ? MINT : m.kind === 'keys' ? LILAC : CYAN;
      g.fillStyle(DARK, alpha).fillEllipse(x, y, 93, 61);
      g.lineStyle(3, tint, alpha).strokeEllipse(x, y, 93, 61);
      for (const s of [-1, 1]) {
        g.fillStyle(tint, .4 * alpha).fillTriangle(x, y - 19, x - 23, y - 19, x, y - 19 + s * 38);
        g.fillStyle(tint, .89 * alpha).fillTriangle(x, y - 19, x + 23, y - 19, x, y - 19 + s * 38);
      }
    }
    if (node.complete && m.carrying !== node.id) {
      g.fillStyle(DARK, .89).fillCircle(x, y, 17 * k);
      g.lineStyle(3 * k, MINT, .88).strokeCircle(x, y, 17 * k);
      g.lineStyle(4 * k, MINT, .98).beginPath().moveTo(x - 9 * k, y)
        .lineTo(x - 3 * k, y + 7 * k).lineTo(x + 10 * k, y - 7 * k).strokePath();
    }
  }
}

function targetColor(m: any, n: any) {
  if (n.blocked) return GOLD;
  if (n.id === 'safe') return MINT;
  if (n.id === 'fast') return GOLD;
  return m.kind === 'keys' ? LILAC : CYAN;
}

function targetCaption(m: any, n: any, p: number, inside: boolean) {
  if (n.id === 'fast') return '고속 항로';
  if (n.id === 'safe') return '정비 항로';
  if (n.id === 'hub' && m.carrying) return '키 전달';
  if (n.blocked) return '방해 중 · ' + n.jammerCount + '기';
  if (inside || p > 0) return n.label.split(' ')[0] + ' · ' + Math.floor(p * 100) + '%';
  return n.label;
}

export function drawMissionField(g: Graphics, state: any, view: View, k: number, model: boolean, reduced: boolean, caption: Caption) {
  const m = fieldMission(state);
  if (!m) return;
  const { player } = state;
  const time = reduced ? 0 : m.elapsed;
  if (m.ark) escort(g, m, player, k, time, model, caption);
  else stations(g, m, player, k, model);
  const targets = getTerminalTargets(m).slice().sort((a: Point, b: Point) => distance(player, a) - distance(player, b));
  const close = targets[0] && distance(targets[0], player) <= targets[0].radius + 50;
  const bearings: Point[] = [];
  for (const n of targets) {
    const { x, y, radius: r } = n;
    const d = distance(n, player), inside = d <= r;
    const color = targetColor(m, n);
    const primary = n === targets[0] || m.kind === 'escort';
    const bearing = missionBearing(view, player, n, k);
    const socket = m.keyOps?.socket;
    const gateVisible = m.carrying && socket && !socket.done && distance(player, socket) < d &&
      !missionBearing(view, player, socket, k);
    if (d > r + 46 && bearing && !gateVisible && (!close || primary) && bearings.every(b => distance(b, bearing) > 99 * k)) {
      bearings.push(bearing);
      const { x: bx, y: by, angle } = bearing;
      const size = (primary ? 17 : 11) * k;
      g.fillStyle(DARK, .9).fillCircle(bx, by, size * 1.15);
      g.lineStyle(2.3 * k, color, .92).strokeCircle(bx, by, size * 1.15);
      arrow(g, bx + Math.cos(angle) * size * .64, by + Math.sin(angle) * size * .64, angle, size, color, 1);
      if (n.id === 'fast' || n.id === 'safe') caption(bx + 65 * k, by, n.label.split(' ')[0], color);
      else if (primary) caption(bx, by + (by > player.y ? -38 : 38) * k,
        n.id === 'ark' ? '방주' : n.id === 'hub' && m.carrying ? '키 전달' : n.label.split(' ')[0], color);
    }
    if (x + r < view.left || x - r > view.left + view.width || y + r < view.top || y - r > view.top + view.height) continue;
    g.fillStyle(color, inside ? .043 : .024).fillCircle(x, y, r);
    g.lineStyle(5 * k, DARK, .66).strokeCircle(x, y, r);
    g.lineStyle(2 * k, color, inside ? .91 : .7).strokeCircle(x, y, r);
    const p = captureRatio(m, n);
    if (m.kind !== 'escort' && !m.carrying) progressRing(g, x, y, r, p, k, color);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + Math.PI / 4;
      const len = r + (4 + (inside ? 0 : 5 + 3 * Math.sin(time * 3))) * k;
      arrow(g, x + Math.cos(a) * len, y + Math.sin(a) * len, a + Math.PI, 9 * k, color, .92);
    }
    if (n.id === 'ark' || (bearing && d > r + 46)) continue;
    // The discharge instruction sits over the relay. Keep its name below.
    const yOffset = (n.id === 'fast' || n.id === 'safe') ? 0 : r + 30 * k;
    const labelY = y + yOffset;
    let labelX = x;
    if (n.id === 'hub' && m.keyOps?.phase === 'sync' && m.hazards.length) {
      // Keep the line through the shield unobstructed while aiming.
      const free = (testX: number) => !m.hazards.some((h: any) =>
        terminalShapeHits(h.shape, { x: testX, y: labelY, radius: 56 * k }));
      if (!free(x)) {
        const offset = Math.max(118, 96 * k);
        if (free(x - offset)) labelX = x - offset;
        else if (free(x + offset)) labelX = x + offset;
      }
    }
    caption(labelX, labelY, targetCaption(m, n, p, inside), color);
  }
}
