import Phaser from 'phaser';
import { bossSignalRadius, counterDial } from './animation/bossFeedback';

type Graphics = Phaser.GameObjects.Graphics;
type WorldPoint = { x: number; y: number };
type Strike = { x: number; y: number; at: number; force: number; angle: number; color: number };
type CounterHit = { from: WorldPoint; to: WorldPoint; at: number; perfect: boolean };
const TAU = 2 * Math.PI;
const GOLD = 0xffce66, MINT = 0x66ffca, PALE = 0xf6fdff, BLUE = 0x62efff, RED = 0xff4d63, INK = 0x030f20;
const clamp = (t: number) => Math.min(1, Math.max(0, t));

function arc(g: Graphics, x: number, y: number, r: number, start: number, span: number) {
  if (span < .002) return;
  g.beginPath().arc(x, y, r, start, start + span).strokePath();
}

function wedge(g: Graphics, x: number, y: number, angle: number, r: number, length: number, w: number) {
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const tx = x + r * dx, ty = y + r * dy;
  g.fillTriangle(tx, ty, tx + dx * length - dy * w, ty + dy * length + dx * w,
    tx + dx * length + dy * w, ty + dy * length - dx * w);
}

// Boss-wide feedback. Keep only the moving edges and timing marks in front
// of the actors. The flash, debris and shock fronts stay on the floor.
export class BossFeedback {
  readonly back: Graphics;
  readonly front: Graphics;
  readonly overlay: Phaser.GameObjects.Container;
  private readonly strikes: Strike[] = [];
  private counter?: CounterHit;
  private breakAt = -Infinity;
  private dying = false;

  constructor(scene: Phaser.Scene, back: Phaser.GameObjects.Container) {
    this.back = scene.add.graphics().setBlendMode(Phaser.BlendModes.SCREEN);
    back.add(this.back);
    this.front = scene.add.graphics();
    this.overlay = scene.add.container(0, 0, [this.front]);
  }

  impact(event: any, time: number, player: WorldPoint, boss: WorldPoint) {
    if (event.type === 'bossParrySuccess' || event.type === 'bossRageCounter') {
      this.counter = {
        at: time, perfect: Boolean(event.perfect),
        from: { x: event.playerX ?? player.x, y: event.playerY ?? player.y },
        to: { x: event.x ?? boss.x, y: event.y ?? boss.y },
      };
    }
    if (event.type === 'bossStage' || event.type === 'bossGroggy' || event.type === 'bossWeakness' || event.type === 'bossBombSequenceCleared') {
      this.breakAt = time;
    }
  }

  strike(x: number, y: number, at: number, angle: number, force: number, color: number) {
    if (this.strikes.length >= 6) this.strikes.shift();
    this.strikes.push({ x, y, at, angle, force, color });
  }

  render(state: any, time: number, zoom: number, reduced: boolean, low: boolean) {
    const { player, boss } = state;
    const g = this.front;
    g.clear(); this.back.clear();
    if (!boss?.active && !boss?.dead) return;
    if (boss.dead && !this.dying) {
      this.dying = true;
      this.breakAt = time;
    }
    const scale = Math.max(1, .63 / zoom);
    const clock = reduced ? 0 : time;
    const elapsed = time - this.breakAt;
    if (elapsed >= 0 && elapsed < (this.dying ? 1.18 : .56) && !reduced) {
      this.shatter(boss.x, boss.y, elapsed / (this.dying ? 1.18 : .56), low);
    }
    const counter = this.counter;
    if (counter && time - counter.at < .53) this.returnStrike(counter, (time - counter.at) / .53, reduced, low);
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const hit = this.strikes[i], t = (time - hit.at) / (.16 + .16 * hit.force);
      if (t >= 1) this.strikes.splice(i, 1);
      else if (!reduced) this.sparks(hit, t, low);
    }
    if (boss.dead) return;
    const contactRadius = boss.radius + player.radius;
    const dx = player.x - boss.x, dy = player.y - boss.y;
    const distance = Math.hypot(dx, dy);
    if (player.mainWeaponId !== 'beam-sword' && boss.contactCooldown <= 0 && distance < contactRadius + 95
        && !boss.bombSequence && !boss.parryWindow && !boss.rageWarning && !(boss.transformTimer > 0)) {
      const a = Math.atan2(dy, dx);
      const danger = clamp(1 - (distance - contactRadius) / 95);
      g.lineStyle(11 * scale, INK, .87);
      arc(g, boss.x, boss.y, contactRadius, a - 1.16, 2.32);
      g.lineStyle((4 + danger * 3) * scale, RED, 1);
      arc(g, boss.x, boss.y, contactRadius, a - 1.16, 2.32);
      g.lineStyle(2.5 * scale, PALE, .86);
      arc(g, boss.x, boss.y, contactRadius, a - .35, .7);
      g.fillStyle(RED, 1);
      for (const side of [-1, 1]) wedge(g, boss.x, boss.y, a + side * .53, contactRadius, -18 * scale, 8 * scale);
    }
    const timer = Math.max(boss.weakness || 0, boss.groggy || 0);
    const armored = boss.bombArmorTimer > 0;
    if (timer > 0 || armored) {
      const fraction = clamp(armored ? boss.bombArmorTimer / boss.bombArmorDuration
        : timer / Math.max(timer, boss.exposureDuration || boss.groggyDuration || 1.8));
      const r = bossSignalRadius(boss.radius * .72, zoom, 19);
      const color = armored ? 0xaccbfa : GOLD;
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI * .25 + clock * .72;
        g.lineStyle(8 * scale, INK, .82);
        arc(g, boss.x, boss.y, r, a - .46, .92);
        g.lineStyle(4 * scale, color, .98);
        arc(g, boss.x, boss.y, r, a - .46, .92);
        if (!armored) {
          g.fillStyle(GOLD, .94);
          wedge(g, boss.x, boss.y, a, r * .79, r * .2, 5 * scale);
        }
      }
      g.lineStyle(3 * scale, color, .92);
      arc(g, boss.x, boss.y, r + 9 * scale, -Math.PI / 2, fraction * TAU);
    }
    const counterWindow = boss.parryWindow ?? boss.rageWarning;
    if (counterWindow?.life > 0) {
      const { remaining, open, perfect, phase } = counterDial(counterWindow);
      const color = phase === 'perfect' ? GOLD : phase === 'open' ? BLUE : RED;
      const radius = bossSignalRadius(57, zoom, 32);
      const start = -Math.PI / 2;
      const { x, y } = player;
      g.lineStyle(10 * scale, INK, .9).strokeCircle(x, y, radius);
      g.lineStyle(5 * scale, color, .47);
      arc(g, x, y, radius, start, TAU * remaining);
      g.lineStyle(5 * scale, BLUE, .96);
      arc(g, x, y, radius, start, TAU * Math.min(remaining, open));
      g.lineStyle(6 * scale, GOLD, .99);
      arc(g, x, y, radius, start, TAU * Math.min(remaining, perfect));
      g.fillStyle(PALE, 1);
      wedge(g, x, y, start + TAU * remaining, radius - scale * 7, 19 * scale, 6 * scale);
      g.fillStyle(GOLD, 1);
      wedge(g, x, y, start + TAU * perfect, radius + scale * 5, 9 * scale, 5 * scale);
      if (phase === 'perfect') {
        g.lineStyle(2 * scale, GOLD, .95).strokeCircle(x, y, radius + scale * 9);
      }
    }
    if (boss.bombSequence) this.bombs(boss.bombSequence, player, zoom, clock, reduced);
  }

  private bombs(sequence: any, player: WorldPoint, zoom: number, time: number, reduced: boolean) {
    const g = this.front;
    const remaining = clamp(sequence.timer / Math.max(.001, sequence.duration));
    const armed = sequence.phase === 'armed', retaliation = sequence.phase === 'retaliation';
    const scale = Math.max(1, .6 / zoom);
    const next = sequence.bombs.find((b: any) => b.order === sequence.expectedOrder + 1);
    for (const bomb of sequence.bombs) {
      if (bomb.exploded || bomb.defused) continue;
      const { x, y } = bomb;
      const current = bomb.order === sequence.expectedOrder;
      const r = bossSignalRadius(current ? 88 : 73, zoom, current ? 26 : 20);
      if (retaliation) {
        g.lineStyle(9 * scale, INK, .75).lineBetween(x, y, player.x, player.y);
        g.lineStyle(3 * scale, RED, .91).lineBetween(x, y, player.x, player.y);
        continue;
      }
      if (current && next) {
        const dx = next.x - x, dy = next.y - y;
        const length = Math.hypot(dx, dy);
        const count = Math.ceil(length / (20 * scale));
        for (let i = 1; i < count; i++) {
          const p = (i + (reduced ? 0 : (time * 2) % 1)) / count;
          if (p * length < r + 12 || (1 - p) * length < r) continue;
          g.fillStyle(INK, .84).fillCircle(x + dx * p, y + dy * p, 4 * scale);
          g.fillStyle(BLUE, .95).fillCircle(x + dx * p, y + dy * p, 2.5 * scale);
        }
      }
      const color = current ? armed ? MINT : GOLD : 0x99aece;
      g.lineStyle(10 * scale, INK, .86).strokeCircle(x, y, r);
      g.lineStyle((current ? 4 : 2) * scale, color, current ? 1 : .78).strokeCircle(x, y, r);
      if (!current) continue;
      g.lineStyle(4 * scale, armed && remaining < .25 ? RED : PALE, .97);
      arc(g, x, y, r + 7 * scale, -Math.PI / 2, TAU * remaining);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const marker = r + (11 + Math.sin(time * 8) * 3) * scale;
        g.fillStyle(INK, .92); wedge(g, x, y, a, marker, 18 * scale, 11 * scale);
        g.fillStyle(color, 1); wedge(g, x, y, a, marker + scale * 3, 12 * scale, 8 * scale);
      }
    }
  }

  private returnStrike(counter: CounterHit, t: number, reduced: boolean, low: boolean) {
    const { from, to, perfect } = counter;
    const color = perfect ? GOLD : BLUE;
    const g = this.front;
    const alpha = 1 - clamp(t);
    const dx = to.x - from.x, dy = to.y - from.y;
    const p = reduced ? .95 : 1 - clamp((t - .26) / .64) ** 2;
    const x = to.x - dx * p, y = to.y - dy * p;
    g.lineStyle(reduced ? 5 : perfect ? 24 : 12, color, .54 * alpha);
    g.lineBetween(x, y, to.x, to.y);
    g.lineStyle(4.2, PALE, alpha).lineBetween(x, y, to.x, to.y);
    if (reduced) return;
    const length = Math.max(1, Math.hypot(dx, dy));
    const normalX = -dy / length, normalY = dx / length;
    if (perfect && !low) {
      for (const sign of [-1, 1]) {
        const wave = sign * 42 * alpha;
        g.lineStyle(3.5 * alpha, color, alpha).beginPath().moveTo(x, y);
        for (let j = 1; j <= 12; j++) {
          const u = j / 12, offset = Math.sin(Math.PI * u) * wave;
          g.lineTo(x + dx * p * u + normalX * offset, y + dy * p * u + normalY * offset);
        }
        g.strokePath();
      }
    }
    const star = (perfect ? 118 : 74) * alpha ** 1.35;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + .4;
      g.fillStyle(color, alpha * .77);
      wedge(g, to.x, to.y, a, star * 1.35, -star * 1.35, 15 * alpha);
      g.fillStyle(PALE, alpha);
      wedge(g, to.x, to.y, a, star, -star, 8 * alpha);
    }
    const radius = 24 + (perfect ? 228 : 155) * (1 - (1 - t) ** 3);
    g.lineStyle(3, color, alpha).strokeCircle(to.x, to.y, radius);
    if (low) return;
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + t;
      g.lineStyle(5, PALE, alpha);
      arc(g, to.x, to.y, radius * .84, a, .41);
      g.fillStyle(color, alpha);
      wedge(g, to.x, to.y, a, radius * 1.2, -radius * .41, 6);
    }
  }

  private sparks(hit: Strike, t: number, low: boolean) {
    const g = this.front, { x, y, angle, color, force } = hit;
    const count = low ? 4 : 5 + Math.floor(force * 7);
    const fade = (1 - t) ** 1.4;
    const distance = (1 - (1 - t) ** 2) * (53 + force * 92);
    for (let i = 0; i < count; i++) {
      const a = angle + i * 2.4 + hit.at * 37;
      const r = 6 + distance * (.49 + (i % 3) * .24);
      g.fillStyle(i % 3 ? color : PALE, fade);
      wedge(g, x, y + 21 * t * t, a, r, -r * .36, 1 + force * 3);
    }
  }

  private shatter(x: number, y: number, t: number, low: boolean) {
    const g = this.back;
    const distance = (this.dying ? 426 : 290) * (1 - (1 - t) ** 3);
    const alpha = (1 - t) ** 1.35;
    g.lineStyle(8, GOLD, alpha * .45).strokeCircle(x, y, distance);
    const count = low ? 12 : 34;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4;
      const r = distance * (.61 + .078 * (i % 9));
      g.fillStyle(i % 2 ? GOLD : RED, alpha * .94);
      wedge(g, x, y + t * t * 120, a, r, -r * .22, 2 + i % 6);
    }
  }
}
