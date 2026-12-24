import type Phaser from 'phaser';
import { gapAngles, isRingGap, targetTimeLeft } from '../../swarm/bossChoreography.js';
import { rageAngles } from '../../swarm/bossTiming.js';
import { WORLD_WIDTH, WORLD_HEIGHT } from '../../swarm/engine.js';
import { dangerArcs } from './animation/bossFeedback';

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number; radius: number };
type Lane = { startX: number; startY: number; endX: number; endY: number; collisionHalfWidth: number };
const TAU = Math.PI * 2;
const RED = 0xff4055, INK = 0x20091a, CORAL = 0xff8275, HOT = 0xffde89;
const MINT = 0x5cffbb, TEAL = 0x03272f, PALE = 0xfff8e4;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function arc(g: Graphics, x: number, y: number, radius: number, start: number, end: number) {
  if (radius <= 0 || Math.abs(end - start) < .003) return;
  g.beginPath().arc(x, y, radius, start, end, end < start).strokePath();
}

function arrow(g: Graphics, x: number, y: number, a: number, size: number, color: number, alpha = 1) {
  const dx = Math.cos(a) * size, dy = Math.sin(a) * size;
  const leftX = x - dx * .4 + dy * .75, leftY = y - dy * .4 - dx * .75;
  const rightX = x - dx * .4 - dy * .75, rightY = y - dy * .4 + dx * .75;
  g.lineStyle(size * .53, color === MINT ? TEAL : INK, alpha);
  g.beginPath().moveTo(leftX, leftY).lineTo(x + dx * .4, y + dy * .4).lineTo(rightX, rightY).strokePath();
  g.lineStyle(size * .27, color, alpha);
  g.beginPath().moveTo(leftX, leftY).lineTo(x + dx * .4, y + dy * .4).lineTo(rightX, rightY).strokePath();
}

// A single pass over the current simulation geometry. Floor tints stay behind
// the characters. Only the edges, direction and order must survive a full
// screen of actors, shots and friendly ultimate effects.
export class BossHazards {
  private readonly back: Graphics;
  private readonly front: Graphics;
  private readonly overlay: Phaser.GameObjects.Container;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private preview?: Lane[];
  private flash?: { at: number; lanes: Lane[] };
  private scale = 1;
  private low = false;
  private time = 0;
  private reduced = false;

  constructor(back: Graphics, front: Graphics, overlay: Phaser.GameObjects.Container) {
    this.back = back;
    this.front = front;
    this.overlay = overlay;
  }

  fire(time: number) {
    // Instant rails leave the simulation on the firing tick.
    if (this.preview) this.flash = { at: time, lanes: this.preview };
    this.preview = undefined;
  }

  render(state: any, time: number, zoom: number, reduced: boolean, low: boolean) {
    for (const label of this.labels) label.setVisible(false);
    this.preview = undefined;
    const { boss, player } = state;
    if (!boss?.active || boss.dead) return;
    this.low = low;
    this.reduced = reduced;
    this.time = reduced ? 0 : time;
    this.scale = Math.max(1, .57 / Math.max(.2, zoom));
    const flash = this.flash;
    if (flash && time - flash.at < .24 && !reduced) {
      const alpha = 1 - clamp((time - flash.at) / .24);
      for (const lane of flash.lanes) {
        const { startX: x, startY: y, endX, endY } = lane;
        this.back.lineStyle(lane.collisionHalfWidth * 2 * alpha, 0x8fffff, .65 * alpha).lineBetween(x, y, endX, endY);
        this.front.lineStyle(10 * alpha, PALE, alpha).lineBetween(x, y, endX, endY);
      }
    } else this.flash = undefined;
    const rage = boss.rageWarning;
    if (rage) {
      const geo = { centerX: rage.x, centerY: rage.y, gapAngle: rage.gapAngle, gapCount: 1,
        gapHalfAngle: rage.gapWidth, rays: rageAngles(rage).map(angle => ({ angle, radius: 8, speed: 310 + boss.stage * 44 })) };
      this.radial(geo, boss, player, 1 - rage.life / rage.duration);
      return;
    }
    const p = boss.activePattern, geo = p?.geometry;
    if (!geo || p.terminal || p.phase === 'parry') return;
    const active = p.phase === 'active';
    const progress = clamp(1 - p.life / Math.max(.001, p.maxLife));
    if (geo.rays) this.radial(geo, boss, player, progress);
    else if (geo.radii) this.rings(geo, boss, player, progress, active, p.hitRings);
    else if (geo.targets) this.salvo(p, player);
    else if (geo.lanes) {
      this.preview = geo.lanes;
      for (const lane of geo.lanes) this.beam(lane, progress, active, 0x85e7ff);
    } else if (geo.kind === 'memorySpiral' || geo.kind === 'sweep') {
      const turns = geo.kind === 'sweep' ? p.endAngle - p.startAngle : geo.rotations * TAU;
      const remain = turns * (active ? 1 - progress : 1);
      const x = geo.centerX ?? geo.originX, y = geo.centerY ?? geo.originY;
      const r = Math.max(270, Math.hypot(player.x - x, player.y - y));
      if (geo.segments) {
        for (const segment of geo.segments) {
          this.beam(segment, progress, active, 0xe3adff);
          this.turn(x, y, r, segment.angle, remain);
        }
      } else {
        for (let side = 0; side < (geo.secondary ? 2 : 1); side++) {
          this.beam({ startX: x, startY: y, collisionHalfWidth: geo.collisionHalfWidth,
            endX: side ? geo.secondaryEndX : geo.primaryEndX, endY: side ? geo.secondaryEndY : geo.primaryEndY,
          }, progress, active, HOT);
          this.turn(x, y, r, geo.angle + side * Math.PI, remain);
        }
      }
    }
  }

  private openings(geo: any, boss: Point, player: Point, end: number) {
    const { centerX: x, centerY: y, gapHalfAngle: half } = geo;
    const { front, back, scale } = this;
    const start = boss.radius + player.radius;
    const safe = isRingGap(geo, player.x, player.y);
    for (const angle of gapAngles(geo)) {
      const lx = Math.cos(angle - half), ly = Math.sin(angle - half);
      const rx = Math.cos(angle + half), ry = Math.sin(angle + half);
      back.fillStyle(MINT, safe ? .16 : .104)
        .fillTriangle(x, y, x + lx * end, y + ly * end, x + rx * end, y + ry * end);
      for (const side of [-1, 1]) {
        const dx = Math.cos(angle + side * half), dy = Math.sin(angle + side * half);
        const x0 = x + dx * start, y0 = y + dy * start;
        front.lineStyle(8 * scale, TEAL, .76).lineBetween(x0, y0, x + dx * end, y + dy * end);
        front.lineStyle(3 * scale, MINT, .93).lineBetween(x0, y0, x + dx * end, y + dy * end);
      }
      for (let d = Math.max(start + 85, 225); d < end; d += 175 * scale) {
        const r = d + Math.sin(this.time * 5) * 8;
        const ax = x + r * Math.cos(angle), ay = y + r * Math.sin(angle);
        if (ax < 0 || ax > WORLD_WIDTH || ay < 0 || ay > WORLD_HEIGHT) break;
        arrow(front, ax, ay, angle, 19 * scale, MINT, .98);
      }
    }
  }

  // Keep the projectile's actual center visible above friendly explosions.
  // The kite's short point faces forward, with a longer tail for fast rounds.
  round(x: number, y: number, angle: number, radius: number, speed: number, rage: boolean) {
    const front = this.front;
    const size = Math.max(radius, 6.5 * this.scale);
    const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
    const trail = Math.min(4, speed / 110);
    front.fillStyle(INK, .98).fillCircle(x, y, size * 1.24);
    const color = rage ? RED : speed < 250 ? 0xffab5d : CORAL;
    front.fillStyle(color, .92).fillTriangle(x - dy, y + dx, x + dy, y - dx, x - dx * trail, y - dy * trail);
    front.fillCircle(x, y, size);
    front.fillStyle(PALE, 1).fillCircle(x, y, size * .58);
  }

  private radial(geo: any, boss: Point, player: Point, progress: number) {
    const { centerX: x, centerY: y, rays } = geo;
    const { back, front, scale } = this;
    const start = boss.radius * .86;
    const end = Math.max(1260, Math.hypot(player.x - x, player.y - y) + 260);
    this.openings(geo, boss, player, end);
    for (const ray of rays) {
      const dx = Math.cos(ray.angle), dy = Math.sin(ray.angle);
      const x0 = x + start * dx, y0 = y + start * dy;
      const x1 = x + dx * end, y1 = y + dy * end;
      if (!this.low) back.lineStyle(ray.radius * 2, RED, .047 + progress * .095).lineBetween(x0, y0, x1, y1);
      front.lineStyle(2.2 * scale, progress > .79 ? HOT : CORAL, .41 + .32 * progress).lineBetween(x0, y0, x1, y1);
      const d = Math.max(start + 68, 180) + ray.speed * (this.reduced ? .3 : progress * .7);
      front.fillStyle(INK, .92).fillCircle(x + d * dx, y + d * dy, 7 * scale);
      front.fillStyle(progress > .79 ? HOT : RED, 1).fillCircle(x + d * dx, y + d * dy, 4.7 * scale);
    }
  }

  private rings(geo: any, boss: Point, player: Point, progress: number, active: boolean, spent?: Set<number>) {
    const { centerX: x, centerY: y, radii, collisionHalfWidth: width } = geo;
    const { back, front, scale } = this;
    const arcs = dangerArcs(geo.gapAngle, geo.gapHalfAngle, geo.gapCount);
    this.openings(geo, boss, player, Math.max(1580, Math.hypot(player.x - x, player.y - y) + 310));
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      if (r <= 0) continue;
      for (const { start, end } of arcs) {
        if (spent?.has(i)) {
          back.lineStyle(3 * scale, 0x8793a3, .42);
          arc(back, x, y, r, start, end);
          continue;
        }
        back.lineStyle(width * 2, RED, active ? .36 : .081 + progress * .12);
        arc(back, x, y, r, start, end);
        const leading = geo.kind === 'rings' ? 1 : -1;
        for (const side of [-1, 1]) {
          const radius = r + side * width;
          if (!this.low) {
            front.lineStyle(7 * scale, INK, .65);
            arc(front, x, y, radius, start, end);
          }
          front.lineStyle((side === leading ? 3.7 : 2.2) * scale, side === leading ? HOT : CORAL, .92);
          arc(front, x, y, radius, start, end);
        }
        if (!active && !this.low) {
          const count = Math.max(4, Math.round((end - start) * r / (204 * scale)));
          for (let j = 0; j < count; j++) {
            const a = start + (end - start) * (j + .5) / count;
            arrow(front, x + Math.cos(a) * r, y + Math.sin(a) * r, a + (leading < 0 ? Math.PI : 0), 12 * scale, CORAL, .88);
          }
        }
      }
    }
  }

  private beam(lane: Lane, progress: number, active: boolean, accent: number) {
    const { startX: x, startY: y, endX, endY, collisionHalfWidth: w } = lane;
    const { back, front, scale } = this;
    const length = Math.max(1, Math.hypot(endX - x, endY - y));
    const dx = -(endY - y) * w / length, dy = (endX - x) * w / length;
    back.lineStyle(w * 2, RED, active ? .47 : .13 + .13 * progress).lineBetween(x, y, endX, endY);
    for (const side of [-1, 1]) {
      const offsetX = side * dx, offsetY = side * dy;
      if (!this.low) front.lineStyle(8 * scale, INK, .81)
        .lineBetween(x + offsetX, y + offsetY, endX + offsetX, endY + offsetY);
      front.lineStyle(3.5 * scale, active || progress > .77 ? HOT : CORAL, .94)
        .lineBetween(x + offsetX, y + offsetY, endX + offsetX, endY + offsetY);
    }
    back.lineStyle(w * (active ? .8 : .53 * progress), accent, active ? .63 : .39).lineBetween(x, y, endX, endY);
    front.lineStyle((active ? 5 : 2) * scale, active ? PALE : accent, active ? .92 : .74).lineBetween(x, y, endX, endY);
  }

  private turn(x: number, y: number, r: number, start: number, remain: number) {
    const { front, scale } = this;
    const count = Math.min(7, Math.ceil(Math.abs(remain) * r / (115 * scale)));
    if (!count) return;
    const direction = Math.sign(remain);
    front.lineStyle(2 * scale, HOT, .58);
    arc(front, x, y, r, start, start + remain);
    for (let i = 1; i <= count; i++) {
      const a = start + remain * i / count;
      arrow(front, x + r * Math.cos(a), y + r * Math.sin(a), a + direction * Math.PI / 2, 15 * scale, HOT, .93);
    }
  }

  charge(geo: any, radius: number, pattern: any) {
    const { currentX: x, currentY: y, endX, endY, angle } = geo;
    const { front, back, scale } = this;
    this.beam({ startX: x, startY: y, endX, endY, collisionHalfWidth: radius },
      1 - clamp(pattern.life / pattern.maxLife), pattern.phase === 'active', HOT);
    for (const side of [0, 1]) {
      const cx = side ? endX : x, cy = side ? endY : y;
      const a = angle - Math.PI / 2 + (side ? 0 : Math.PI);
      back.fillStyle(RED, .21).beginPath().arc(cx, cy, radius, a, a + Math.PI).closePath().fillPath();
      front.lineStyle(3.5 * scale, CORAL, .94);
      arc(front, cx, cy, radius, a, a + Math.PI);
    }
    for (let d = 68 + (this.time * 250) % 116; d < Math.hypot(endX - x, endY - y); d += 116) {
      arrow(front, x + d * Math.cos(angle), y + d * Math.sin(angle), angle, 23 * scale, HOT, .95);
    }
  }

  private salvo(pattern: any, player: Point) {
    const { front, back, scale } = this;
    const { targets } = pattern;
    const next = targets.findIndex((target: any) => !target.detonated);
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const { x, y } = target;
      const r = target.radius + player.radius;
      if (target.detonated) {
        const t = clamp((pattern.elapsed - target.delay) / .15);
        if (t < 1 && !this.reduced) {
          back.fillStyle(HOT, .44 * (1 - t)).fillCircle(x, y, r * (1 - t));
          front.lineStyle(10 * scale, PALE, .94 * (1 - t)).strokeCircle(x, y, r * (.48 + .52 * t));
        }
        continue;
      }
      const left = targetTimeLeft(pattern, target);
      const progress = 1 - clamp(left / 1.12);
      const urgent = left <= .25, first = i === next;
      back.fillStyle(RED, .11 + .2 * progress).fillCircle(x, y, r);
      front.lineStyle(7 * scale, INK, .72).strokeCircle(x, y, r);
      front.lineStyle((first ? 4 : 2.5) * scale, urgent ? HOT : CORAL, .96).strokeCircle(x, y, r);
      front.lineStyle(5 * scale, first ? PALE : HOT, .89);
      arc(front, x, y, r - 7 * scale, -Math.PI / 2, -Math.PI / 2 + progress * TAU);
      const labelY = y - Math.min(r * .82, Math.max(r * .48, 31 * scale)), size = 17 * scale;
      front.fillStyle(INK, .93).fillCircle(x, labelY, size);
      front.lineStyle(2.5 * scale, first ? HOT : RED, .98).strokeCircle(x, labelY, size);
      let label = this.labels[i];
      if (!label) {
        label = this.overlay.scene.add.text(0, 0, String(i + 1), {
          fontFamily: 'Consolas, monospace', fontStyle: 'bold', fontSize: '36px', color: '#fffbe8',
        }).setOrigin(.5);
        this.overlay.add(label);
        this.labels[i] = label;
      }
      label.setPosition(x, labelY).setScale(.75 * scale).setVisible(true);
    }
  }
}
