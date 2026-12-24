import type Phaser from "phaser";

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
type FieldAim = Point & { angle: number; range: number; life: number; duration: number; kind: string; linked: boolean; angles: number[] };
type Circle = Point & { collisionRadius: number; collisionInnerRadius: number };
type Lane = { startX: number; startY: number; endX: number; endY: number; collisionHalfWidth: number };
type Ray = Point & { angle: number; speed: number; radius: number };
export type FieldGeometry = { circles: Circle[]; lanes: Lane[]; rays: Ray[] };
type Pattern = { type: string; phase: string; life: number; maxLife: number; geometry: FieldGeometry };
const INK = 0x20091a, DANGER = 0xff4f65, AMBER = 0xffb84e, HOT = 0xffea99, CLEAR = 0x78fccc;
const TAU = 2 * Math.PI;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

function arc(g: Graphics, x: number, y: number, radius: number, progress: number) {
  if (progress > .001) g.beginPath().arc(x, y, radius, -Math.PI / 2, TAU * progress - Math.PI / 2).strokePath();
}

function chevron(g: Graphics, x: number, y: number, angle: number, radius: number, color: number) {
  const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius;
  const left = x - .6 * dx + dy, top = y - .6 * dy - dx, right = x - .6 * dx - dy, bottom = y - .6 * dy + dx;
  g.lineStyle(.66 * radius, INK, .88).beginPath().moveTo(left, top).lineTo(x + .54 * dx, y + .54 * dy).lineTo(right, bottom).strokePath();
  g.lineStyle(.31 * radius, color, 1).beginPath().moveTo(left, top).lineTo(x + .54 * dx, y + .54 * dy).lineTo(right, bottom).strokePath();
}

// The solid scope line ends at the prediction marker. The bullet keeps
// travelling on that same heading for the rest of its lifetime.
export function sniperContinuation(
  back: Graphics, line: Lane & { range: number }, radius: number, progress: number, scale: number, low: boolean,
) {
  const { startX, startY, endX, endY, range } = line;
  const x = endX - startX, y = endY - startY;
  const locked = Math.hypot(x, y);
  if (locked < .001 || !Number.isFinite(range) || range <= locked) return;
  const dx = x / locked, dy = y / locked;
  const span = range - locked;
  const step = (low ? 40 : 29) * scale;
  const hue = progress > .72 ? 0xffbec4 : 0xff566e;
  for (let d = radius + 14 * scale; d < span; d += step) {
    const end = Math.min(span, d + step * .56);
    const alpha = (.4 + progress * .38) * (1 - .52 * d / span);
    back.lineStyle(2.2 * scale, hue, alpha)
      .lineBetween(endX + d * dx, endY + d * dy, endX + end * dx, endY + end * dy);
  }
}

// Ordinary rifles signal at the muzzle. Coordinated volleys and artillery
// keep a continuous path visible even when the shooter is beyond the camera.
export function fieldAimCue(back: Graphics, front: Graphics, aim: FieldAim, scale: number, low: boolean) {
  const { x, y, linked } = aim;
  const cannon = aim.kind === 'siegeCannon';
  const urgent = cannon || linked;
  const p = clamp(1 - aim.life / Math.max(.001, aim.duration));
  const hue = p > .79 ? HOT : linked ? 0xff80ab : cannon ? DANGER : AMBER;
  const start = cannon ? 48 : 24;
  for (let i = 0; i < aim.angles.length; i++) {
    const a = aim.angles[i];
    const dx = Math.cos(a), dy = Math.sin(a);
    const x0 = x + dx * start, y0 = y + dy * start;
    const span = aim.range - start;
    if (urgent) {
      const tx = x + aim.range * dx, ty = y + aim.range * dy;
      const width = cannon ? 14 : 8;
      if (cannon || !i) back.lineStyle(width * 2, DANGER, .075 + .13 * p).lineBetween(x0, y0, tx, ty);
      const flank = linked && i > 0;
      const lines = linked ? back : front;
      lines.lineStyle((flank ? 1.36 : 1.9) * scale, hue, (flank ? .22 : .43) + p * .43).lineBetween(x0, y0, tx, ty);
      if (cannon) for (const side of [-1, 1]) {
        front.lineStyle(1.2 * scale, DANGER, .73)
          .lineBetween(x0 - side * width * dy, y0 + side * width * dx, tx - side * width * dy, ty + side * width * dx);
      }
      const step = low ? 220 : 147;
      if (cannon || !i) for (let d = 76; d < span; d += step) {
        chevron(back, x0 + d * dx, y0 + d * dy, a, (cannon ? 8 : 6) * scale, hue);
      }
    } else {
      const count = low ? 3 : 5;
      for (let i = 0; i < count; i++) {
        const d = 27 + i * 24;
        front.lineStyle(1.7 * scale, hue, (.61 + .31 * p) * (1 - .14 * i))
          .lineBetween(x0 + d * dx, y0 + d * dy, x0 + (d + 10) * dx, y0 + (d + 10) * dy);
      }
    }
    if (i && !cannon) continue;
    const size = (urgent ? 6 : 3.6) * scale;
    const mx = x0 + dx * 9, my = y0 + dy * 9;
    front.fillStyle(INK, .88).fillCircle(mx, my, size * 1.22);
    front.fillStyle(hue, .97).fillCircle(mx, my, size * (.51 + .49 * p));
    if (p > .7) front.fillStyle(0xfffaff, .99).fillCircle(mx, my, size * .55);
  }
}

// Collision distances include player radius. The gold arc measures time.
// It never moves the outer boundary or fills the center of a safe annulus.
function circleCue(back: Graphics, front: Graphics, circle: Circle, progress: number, scale: number) {
  const { x, y, collisionRadius: outer, collisionInnerRadius: inner } = circle;
  const tint = progress > .76 ? HOT : 0xff857d;
  const fill = .095 + progress * .18;
  if (inner > 0) {
    // A stroke this thick creates overlapping joins and false spokes in WebGL.
    back.fillStyle(DANGER, fill);
    const steps = scale > 1.4 ? 48 : 88;
    let dx = 1, dy = 0;
    for (let i = 1; i <= steps; i++) {
      const a = i * TAU / steps, nx = Math.cos(a), ny = Math.sin(a);
      back.fillTriangle(x + dx * inner, y + dy * inner, x + dx * outer, y + dy * outer, x + nx * outer, y + ny * outer);
      back.fillTriangle(x + dx * inner, y + dy * inner, x + nx * outer, y + ny * outer, x + nx * inner, y + ny * inner);
      dx = nx; dy = ny;
    }
    back.fillStyle(CLEAR, .12).fillCircle(x, y, inner);
    front.lineStyle(7 * scale, INK, .76).strokeCircle(x, y, inner);
    front.lineStyle(3 * scale, CLEAR, 1).strokeCircle(x, y, inner);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + Math.PI / 4;
      const d = inner - 18 * scale;
      chevron(back, x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI, 8 * scale, CLEAR);
    }
  } else back.fillStyle(DANGER, fill).fillCircle(x, y, outer);
  front.lineStyle(7.5 * scale, INK, .78).strokeCircle(x, y, outer);
  front.lineStyle(3 * scale, tint, .99).strokeCircle(x, y, outer);
  front.lineStyle(4 * scale, HOT, .93);
  arc(front, x, y, Math.max(3, outer - 8 * scale), progress);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.cos(a), dy = Math.sin(a);
    const t = outer - scale * 2;
    front.lineStyle(2.8 * scale, tint, .9)
      .lineBetween(x + dx * t, y + dy * t, x + dx * (t - 14 * scale), y + dy * (t - 14 * scale));
  }
}

function laneCue(back: Graphics, front: Graphics, lane: Lane, progress: number, scale: number, rush: boolean, current?: Point) {
  const x = current?.x ?? lane.startX, y = current?.y ?? lane.startY;
  const { endX, endY, collisionHalfWidth: w } = lane;
  const a = Math.atan2(endY - y, endX - x);
  const length = Math.hypot(endX - x, endY - y);
  const dx = Math.cos(a), dy = Math.sin(a);
  const tint = progress > .76 ? HOT : 0xff857d;
  back.lineStyle(2 * w, DANGER, .094 + progress * .17).lineBetween(x, y, endX, endY);
  for (const s of [-1, 1]) {
    const sx = -s * w * dy, sy = s * w * dx;
    front.lineStyle(6 * scale, INK, .68).lineBetween(x + sx, y + sy, endX + sx, endY + sy);
    front.lineStyle(2.6 * scale, tint, .97).lineBetween(x + sx, y + sy, endX + sx, endY + sy);
    const cx = s > 0 ? endX : x, cy = s > 0 ? endY : y;
    const start = a - s * Math.PI / 2;
    back.fillStyle(DANGER, .093 + progress * .17).beginPath().arc(cx, cy, w, start, start + Math.PI).closePath().fillPath();
    front.beginPath().arc(cx, cy, w, start, start + Math.PI).strokePath();
  }
  if (!rush) back.lineStyle(w * .65 * progress, HOT, .28).lineBetween(x, y, endX, endY);
  back.lineStyle(2.2 * scale, HOT, .84).lineBetween(x, y, endX, endY);
  if (rush) for (let d = 86; d < length; d += 118 * scale) {
    chevron(back, x + d * dx, y + d * dy, a, Math.min(14 * scale, w * .5), tint);
  }
}

export function midBossCue(back: Graphics, front: Graphics, pattern: Pattern, enemy: Point, scale: number) {
  const { circles, lanes, rays } = pattern.geometry;
  const active = pattern.phase === 'active';
  const p = active ? 1 : clamp(1 - pattern.life / Math.max(.001, pattern.maxLife));
  for (const circle of circles) circleCue(back, front, circle, p, scale);
  for (const lane of lanes) laneCue(back, front, lane, p, scale, pattern.type === 'chimeraRush', active ? enemy : undefined);
  for (const { x, y, angle, speed, radius } of rays) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const ex = x + dx * 1280, ey = y + dy * 1280;
    const sx = x + dx * 65, sy = y + dy * 65;
    const tint = p > .76 ? HOT : 0xff857d;
    back.lineStyle(radius * 2, DANGER, .076 + p * .09).lineBetween(sx, sy, ex, ey);
    front.lineStyle(2.2 * scale, tint, .54 + .31 * p).lineBetween(sx, sy, ex, ey);
    for (let d = 116; d < 1000; d += Math.max(140, speed * .64)) {
      chevron(back, x + d * dx, y + d * dy, angle, 8 * scale, tint);
    }
  }
}

export function midBossDischarge(back: Graphics, front: Graphics, geometry: FieldGeometry, tint: number, t: number) {
  const alpha = (1 - t) ** 2;
  for (const c of geometry.circles) {
    const width = c.collisionRadius - c.collisionInnerRadius;
    const radius = c.collisionInnerRadius + width * (.42 + .58 * (1 - alpha));
    back.lineStyle(width * .68 * alpha, tint, .42 * alpha).strokeCircle(c.x, c.y, radius);
    front.lineStyle(7, 0xfffdda, alpha).strokeCircle(c.x, c.y, radius);
  }
  for (const lane of geometry.lanes) {
    const { startX: x, startY: y, endX, endY, collisionHalfWidth: w } = lane;
    back.lineStyle(w * 1.65 * alpha, tint, .63 * alpha).lineBetween(x, y, endX, endY);
    front.lineStyle(6 * alpha, 0xfffae0, alpha).lineBetween(x, y, endX, endY);
  }
}
