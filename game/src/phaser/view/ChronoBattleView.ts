import type Phaser from 'phaser';
import { terminalZoneTime } from '../../swarm/terminalBossPatterns.js';

type Pen = Phaser.GameObjects.Graphics;
type Disc = { x: number; y: number; radius: number };
type View = { left: number; top: number; width: number; height: number };
type Label = (x: number, y: number, text: string, tint: number, scale: number) => void;
type Phase = NonNullable<ReturnType<typeof terminalZoneTime>>;
const TAU = 2 * Math.PI, HALF = Math.PI / 2;
const INK = 0x051528, PEARL = 0xfff7d6, CORAL = 0xff546d, ORANGE = 0xffab7b;
const MINT = 0x63ffd9, BLUE = 0x5ceaff, GOLD = 0xffd069, VIOLET = 0xcfadff;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

function arc(g: Pen, x: number, y: number, r: number, start: number, span: number) {
  if (span > .0001) g.beginPath().arc(x, y, r, start, start + span).strokePath();
}

function arrow(g: Pen, x: number, y: number, a: number, size: number, tint: number) {
  const u = size * Math.cos(a), v = size * Math.sin(a);
  const draw = () => g.beginPath().moveTo(x - u + v * .74, y - v - u * .74)
    .lineTo(x, y).lineTo(x - u - v * .74, y - v + u * .74).strokePath();
  g.lineStyle(size * .56, INK, .93); draw();
  g.lineStyle(size * .28, tint, 1); draw();
}

export function chronoBeat(h: any) {
  if (h.queued) return 'locked';
  if (!h.threatened || h.spent || h.phase !== 'warning' || h.remaining <= 0) return 'closed';
  if (h.remaining <= h.perfectStart + 1e-6) return 'perfect';
  return h.remaining <= h.parryStart + 1e-6 ? 'ready' : 'waiting';
}

// Each launch has its own lifetime. For example, the parry cursor may
// already point at wave 3 while waves 1 and 2 are still crossing the deck.
function pulse(z: any, t: Phase, h: any, crossing: number) {
  const current = z.order === (crossing || h.order);
  const reflected = z.order === h.guardOrder;
  const bright = current || t.active;
  const tint = reflected ? h.perfect ? GOLD : BLUE : t.active ? ORANGE : current ? CORAL : VIOLET;
  const opacity = reflected ? .075 : t.active ? .32 : (current ? .075 : .031) + .1 * t.charge;
  return { current, reflected, bright, tint, opacity };
}
type Pulse = ReturnType<typeof pulse>;

function rail(g: Pen, front: Pen, z: any, t: Phase, c: Pulse, player: Disc, view: View, k: number, low: boolean, label: Label) {
  const { x, x2, y, width } = z.shape;
  const r = width / 2 + player.radius, dx = Math.sign(x2 - x);
  const left = Math.max(62, view.left + 20 * k), right = Math.min(1858, view.left + view.width - 20 * k);
  const lane = c.bright ? front : g;
  g.lineStyle(2 * r, c.tint, c.opacity).lineBetween(x, y, x2, y);
  g.fillStyle(c.tint, c.opacity).fillCircle(x, y, r).fillCircle(x2, y, r);
  for (const side of [-1, 1]) {
    const edge = y + side * r;
    if (c.bright) lane.lineStyle(6 * k, INK, .83).lineBetween(x, edge, x2, edge);
    lane.lineStyle((c.bright ? 2.8 : 1.6) * k, c.tint, c.bright ? 1 : .65).lineBetween(x, edge, x2, edge);
    if (c.current && !t.active) {
      const inner = y + side * r * (1 - t.charge);
      g.lineStyle(2 * k, PEARL, .65).lineBetween(x, inner, x2, inner);
    }
  }
  arc(lane, Math.min(x, x2), y, r, HALF, Math.PI);
  arc(lane, Math.max(x, x2), y, r, -HALF, Math.PI);
  const origin = left + 48 * k;
  label(origin, y, c.reflected ? '반사' : z.order + '번', c.bright ? c.tint : VIOLET, k);
  if (!c.bright) return;
  if (t.active) {
    g.lineStyle(18 * k, c.reflected ? BLUE : PEARL, .54).lineBetween(x, y, x2, y);
    g.lineStyle(5 * k, PEARL, .98).lineBetween(x, y, x2, y);
    if (!low) {
      const head = x + (x2 - x) * t.progress;
      for (const j of [0, 21, 42]) arrow(g, head - dx * j, y, dx < 0 ? Math.PI : 0, 21, PEARL);
    }
  }
  for (let i = origin + 76 * k; i < right; i += (low ? 220 : 144) * k) {
    const arm = Math.min(20, 13 * k);
    arrow(g, i, y, dx < 0 ? Math.PI : 0, arm, t.active ? PEARL : c.tint);
    for (const s of [-1,1]) g.lineStyle(2 * k, c.tint, .9).lineBetween(i, y + s * (r - 14), i + 12, y + s * r);
  }
}

function returnLane(g: Pen, front: Pen, p: any, player: Disc, view: View, k: number, label: Label) {
  const { y, away, returned } = p.railExit, h = p.chrono;
  const dy = y - player.y, extent = h.railTolerance ?? 55;
  const bx = Math.max(110, view.left + 68 * k);
  if (!returned) {
    if (Math.abs(dy) > p.zones[0].shape.width / 2 + player.radius || h.departed) return;
    for (const d of [0, 21]) arrow(front, player.x, y + away * (104 + d * k), away * HALF, 12 * k, MINT);
    return;
  }
  const tint = p.hit ? BLUE : MINT;
  g.fillStyle(tint, .105).fillRect(50, y - extent, 1820, extent * 2);
  for (const side of [-1,1]) {
    const edge = y + side * extent;
    g.lineStyle(2.5 * k, tint, .94);
    for (let i = 50; i < 1830; i += 81 * k) g.lineBetween(i, edge, i + 39 * k, edge);
  }
  label(bx, y, h.secured ? '복귀 완료' : p.hit || !h.departed ? '1번 통과' : '1번 복귀', tint, k);
  if (Math.abs(dy) > extent) {
    arrow(front, player.x, y - Math.sign(dy) * 24, Math.sign(dy) * HALF, 14 * k, tint);
  } else if (h.hold > 0 && !p.hit && !h.secured) {
    const a = Math.PI * clamp(h.hold / h.required);
    front.lineStyle(7 * k, INK, .93); arc(front, player.x, player.y, 39 * k, Math.PI, Math.PI);
    front.lineStyle(4 * k, MINT, 1); arc(front, player.x, player.y, 39 * k, Math.PI, a);
  }
}

function mine(g: Pen, front: Pen, z: any, t: Phase, c: Pulse, player: Disc, k: number, low: boolean, label: Label) {
  const { x, y, radius } = z.shape;
  const r = radius + player.radius, line = c.bright ? front : g, style = Math.min(1.6, k);
  g.fillStyle(c.tint, c.opacity).fillCircle(x, y, r);
  if (c.bright) line.lineStyle(7 * style, INK, .92).strokeCircle(x, y, r);
  line.lineStyle((c.bright ? 3 : 2) * style, c.tint, c.bright ? 1 : .73).strokeCircle(x, y, r);
  const fraction = t.active ? 1 - t.progress : t.charge;
  line.lineStyle(4 * style, c.bright ? PEARL : c.tint, .87);
  arc(line, x, y, r - 9 * style, -HALF, TAU * fraction);
  const n = low ? 4 : 8;
  for (let j = 0; j < n; j++) {
    const a = TAU * (j + .5) / n;
    const dx = Math.cos(a), dy = Math.sin(a);
    g.lineStyle(3 * style, c.tint, .94).lineBetween(x + dx * (r - 22), y + dy * (r - 22), x + dx * r, y + dy * r);
  }
  if (!low && c.bright) {
    const wave = t.active ? t.progress : 1 - t.charge;
    g.lineStyle(4, PEARL, .77 * (1 - t.progress)).strokeCircle(x, y, 9 + (r - 11) * wave);
  }
  label(x, y, c.reflected ? '반사' : String(z.order), c.bright && !c.reflected ? PEARL : c.tint, k);
}

// The shell's radial ends have a rounded clearance equal to the pilot radius.
// A square cut across the gap would show safe floor on top of live collision.
export function chronoRim(s: any, r: number) {
  return {
    inner: s.radius - s.width / 2 - r, outer: s.radius + s.width / 2 + r,
    start: s.gap + s.gapWidth, span: TAU - s.gapWidth * 2,
  };
}

function wake(g: Pen, front: Pen, z: any, t: Phase, c: Pulse, player: Disc, k: number, low: boolean, label: Label) {
  const s = z.shape, { x, y, radius, gap } = s;
  const r = player.radius, { inner, outer, start, span } = chronoRim(s, r);
  const line = c.current ? front : g;
  const bold = Math.min(1.65, k);
  const hue = c.reflected ? c.tint : c.current ? MINT : VIOLET;
  g.lineStyle(outer - inner, c.tint, c.opacity + .025);
  arc(g, x, y, radius, start, span);
  for (const edge of [inner, outer]) {
    if (c.current) {
      line.lineStyle(6 * bold, INK, .8);
      arc(line, x, y, edge, start, span);
    }
    line.lineStyle((c.current ? 3 : 2) * bold, c.tint, c.bright ? 1 : .67);
    arc(line, x, y, edge, start, span);
  }
  // Color and bracket each gap separately so the future wave stays readable
  // when the pilot is standing inside an older, larger ring.
  for (const sign of [-1, 1]) {
    const a = gap + sign * s.gapWidth, u = Math.cos(a), v = Math.sin(a);
    const x1 = x + u * (inner + r), y1 = y + v * (inner + r);
    const x2 = x + u * (outer - r), y2 = y + v * (outer - r);
    const ox = v * sign * r, oy = -u * sign * r;
    g.lineStyle(r, c.tint, c.opacity).lineBetween(x1 + ox/2, y1 + oy/2, x2 + ox/2, y2 + oy/2);
    line.lineStyle(4 * bold, hue, c.current ? 1 : .73).lineBetween(x1 + ox, y1 + oy, x2 + ox, y2 + oy);
    arc(line, x1, y1, r, sign > 0 ? a + Math.PI : a + HALF, HALF);
    arc(line, x2, y2, r, sign > 0 ? a - HALF : a, HALF);
    if (c.current) {
      const tip = a - sign * Math.min(.37, (r + 27 * bold) / radius);
      arrow(front, x + Math.cos(tip) * radius, y + Math.sin(tip) * radius, tip - sign * HALF, 10 * bold, hue);
    }
  }
  if (!low && t.active) {
    g.lineStyle(3, PEARL, .66);
    arc(g, x, y, outer - 12, start, span);
  }
  if (!c.current || c.reflected || z.crossed) return;
  const u = Math.cos(gap), v = Math.sin(gap);
  const edge = Math.min(u ? ((u > 0 ? 1890 : 30) - x) / u : Infinity, v ? ((v > 0 ? 1045 : 35) - y) / v : Infinity);
  if (radius > edge + 40) return;
  // Project the centerline onto the pilot's radius before contact. It tells
  // where this moving gap will cross them, without predicting movement.
  const pilot = Math.hypot(player.x - x, player.y - y);
  const reach = Math.min(edge, Math.max(radius, pilot));
  g.lineStyle(2 * k, MINT, .68);
  for (let i = radius + 17; i < reach - 15; i += 32 * k) {
    g.lineBetween(x + u * i, y + v * i, x + u * (i + 15 * k), y + v * (i + 15 * k));
  }
  if (reach > radius + 77 * k) arrow(front, x + u * reach, y + v * reach, gap, 11 * k, MINT);
  const badge = Math.min(edge, radius - 17);
  label(x + u * badge, y + v * badge, z.inGap && !z.clipped ? '통과 중' : z.order + '차 틈', MINT, k);
}

function goal(front: Pen, h: any, p: any, player: Disc, k: number, label: Label) {
  const { x, y, radius } = h.goal, r = radius - player.radius, size = Math.min(1.68, k);
  const tint = p.hit ? 0x9badc3 : h.secured ? GOLD : MINT;
  front.fillStyle(tint, .09).fillCircle(x, y, r);
  front.lineStyle(8 * size, INK, .95).strokeCircle(x, y, r);
  front.lineStyle(3 * size, tint, .93).strokeCircle(x, y, r);
  if (h.hold > 0 && !p.hit) {
    front.lineStyle(4 * size, PEARL, 1);
    arc(front, x, y, r - 7 * size, -HALF, TAU * clamp(h.hold / h.required));
  }
  if (!p.hit && !h.secured) {
    for (let i = 0; i < 4; i++) {
      const a = i * HALF + HALF * .5;
      arrow(front, x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7), a + Math.PI, size * 8, tint);
    }
  }
  label(x, y - r - 24 * k, p.hit ? '회수 종료' : h.secured ? '회수 완료' : h.goal.label, tint, k);
}

// A small watch directly under the pilot follows the same countdown as the
// HUD. For gravity waves it follows contact, even after the launch animation.
function watch(g: Pen, p: any, player: Disc, k: number, low: boolean) {
  const h = p.chrono, stage = chronoBeat(h), { x } = player;
  const y = player.y + 51 * k;
  const blocked = h.guardOrder && p.zones.find((z: any) => z.order === h.guardOrder);
  if (stage === 'locked' || (blocked && terminalZoneTime(blocked, p.elapsed))) {
    const color = h.perfect ? GOLD : BLUE;
    g.fillStyle(INK, .93).fillCircle(x, y, 15 * k);
    g.lineStyle(2.6 * k, color, 1).strokeCircle(x, y, 14 * k);
    arrow(g, x - 5 * k, y, Math.PI, k * 8, color);
    arrow(g, x + 5 * k, y, 0, k * 8, color);
    if (!low && blocked) {
      const elapsed = p.elapsed - blocked.start - blocked.warning;
      if (elapsed >= 0 && elapsed < .38) {
        g.lineStyle(3 * k, color, .85 * (1 - elapsed / .38));
        for (let i = 0; i < 4; i++) arc(g, x, player.y, (35 + 148 * elapsed) * k, HALF * i - .48, .96);
      }
    }
    return;
  }
  const length = 2 * h.parryStart;
  if (stage === 'closed' || h.remaining > length) return;
  const width = 68 * k, left = x - width / 2, perfect = width * h.perfectStart / length;
  const color = stage === 'perfect' ? GOLD : stage === 'ready' ? BLUE : PEARL;
  const pointer = left + width * clamp(h.remaining / length);
  g.fillStyle(INK, .93).fillRoundedRect(left - 4 * k, y - 6 * k, width + 8 * k, 12 * k, 4 * k);
  g.fillStyle(PEARL, .42).fillRect(x, y - 2 * k, width / 2, 4 * k);
  g.fillStyle(BLUE, .92).fillRect(left + perfect, y - 2 * k, width / 2 - perfect, 4 * k);
  g.fillStyle(GOLD, 1).fillRect(left, y - 3 * k, perfect, 6 * k);
  g.fillStyle(INK, .95).fillTriangle(pointer - 8 * k, y - 14 * k, pointer + 8 * k, y - 14 * k, pointer, y + 2 * k);
  g.fillStyle(color, 1).fillTriangle(pointer - 5 * k, y - 12 * k, pointer + 5 * k, y - 12 * k, pointer, y - 2 * k);
}

export function drawChronoBattle(g: Pen, front: Pen, p: any, player: Disc, view: View, k: number, low: boolean, label: Label) {
  const h = p.chrono;
  // Input can already address the next wave when the leading edge reaches
  // the pilot. Keep the gap highlighted until the trailing edge passes.
  const crossing = p.type === 'gravityWake' && p.zones.find((z: any) => z.inGap && !z.clipped && !z.crossed)?.order;
  for (const z of p.zones) {
    const t = terminalZoneTime(z, p.elapsed);
    if (!t) continue;
    const c = pulse(z, t, h, crossing);
    if (z.shape.rail) rail(g, front, z, t, c, player, view, k, low, label);
    else if (z.shape.kind === 'circle') mine(g, front, z, t, c, player, k, low, label);
    else if (z.shape.kind === 'ring') wake(g, front, z, t, c, player, k, low, label);
  }
  if (p.railExit) returnLane(g, front, p, player, view, k, label);
  if (h.blocker) {
    const s = p.zones[h.blocker.order - 1].shape;
    const a = Math.atan2(player.y - s.y, player.x - s.x);
    const r = s.radius + player.radius + 12 * k;
    // Mark the obstructed side, leaving the mine number and both exits visible.
    front.lineStyle(8 * k, INK, .8); arc(front, s.x, s.y, r, a - .35, .7);
    front.lineStyle(3 * k, CORAL, .94); arc(front, s.x, s.y, r, a - .35, .7);
    for (const sign of [-1,1]) {
      const exit = a + sign * .42;
      arrow(front, s.x + Math.cos(exit)*r, s.y + Math.sin(exit)*r, exit + sign * HALF, 9*k, CORAL);
    }
  }
  if (h.goal) goal(front, h, p, player, k, label);
  else if (h.plannedGoal && !p.hit && !h.secured) {
    const { x, y, radius } = h.plannedGoal;
    // Before detonation the future pickup can be inside a live mine.
    // Reserve the solid mint signal for its real opening.
    front.lineStyle(2.5 * k, VIOLET, .85);
    for (let i = 0; i < 8; i++) arc(front, x, y, radius - player.radius, i * TAU / 8, .44);
    label(x, y - radius - 17 * k, '폭발 후 회수', VIOLET, k * .93);
  }
  watch(front, p, player, k, low);
}
