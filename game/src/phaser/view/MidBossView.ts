import type Phaser from 'phaser';
import { BossImpactSampler } from './animation/bossFeedback';
import { midBossCue, midBossDischarge, type FieldGeometry } from './animation/fieldCues';
import { drawMidBossRig, midBossPose, midBossRig } from './animation/midBossRig';

type Graphics = Phaser.GameObjects.Graphics;
type Flash = { x: number; y: number; time: number; tint: number; type: string; geometry?: FieldGeometry };
const TAU = Math.PI * 2, DARK = 0x081226, GOLD = 0xffd76d, ICE = 0x7af9ff, WHITE = 0xf9faff;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function arc(g: Graphics, x: number, y: number, r: number, start: number, end: number) {
  if (end - start > .002) g.beginPath().arc(x, y, r, start, end).strokePath();
}

// One guardian is deployed per sortie. Share a single pair of articulated
// attachments across the encounter; keep their transform separate from the
// world-space footprint, which must never wobble with the character art.
export class MidBossView {
  private readonly rear: Graphics;
  private readonly fore: Graphics;
  private readonly hits = new BossImpactSampler();
  private flash?: Flash;

  constructor(scene: Phaser.Scene, actors: Phaser.GameObjects.Container) {
    this.rear = scene.add.graphics().setVisible(false);
    this.fore = scene.add.graphics().setVisible(false);
    actors.add([this.rear, this.fore]);
  }

  begin() {
    if (this.rear.visible) this.rear.clear().setVisible(false);
    if (this.fore.visible) this.fore.clear().setVisible(false);
  }

  impact(event: any, time: number) {
    const { type, id, x, y } = event;
    if (type === 'midBossAttack' || type === 'midBossDefeated' || type === 'midBossBroken' || type === 'midBossEncounter') {
      const tint = type === 'midBossBroken' ? GOLD : midBossRig(id).hue;
      this.flash = { x, y, time, tint, type, geometry: event.phase === 'rush' ? undefined : event.geometry };
    }
  }

  dress(enemy: any, player: any, image: Phaser.GameObjects.Image, time: number, damage: number, reduced: boolean, low: boolean) {
    const pose = midBossPose(enemy.midBossId, enemy.angle, enemy.specialTimer, enemy.specialDuration || 1, enemy.specialState);
    const facing = Math.atan2(enemy.y - player.y, enemy.x - player.x);
    const exposed = pose.broken || enemy.specialState === 'recover';
    const hit = this.hits.sample(time, damage, enemy.maxHp, exposed, facing);
    const clock = reduced ? 0 : time;
    const sag = pose.broken ? 7 : 0;
    const hover = pose.info.body === 'drone' || pose.info.body === 'sniper' ? Math.sin(clock * 3) * 3.5 : 0;
    const scale = image.displayWidth / 280;
    const x = enemy.x + (reduced ? 0 : hit.x);
    const y = enemy.y + (reduced ? 0 : hit.y + hover + sag);
    const size = image.displayWidth * pose.info.scale * (reduced ? 1 : 1 - hit.flash * .06 + pose.charge * .045);
    image.setPosition(x, y).setDisplaySize(size, size).setRotation(pose.rotation).setFlipX(pose.flip);
    if (enemy.dead) return hit;
    for (const layer of [this.rear, this.fore]) {
      layer.setVisible(true).setPosition(x, y).setRotation(pose.rotation)
        .setScale(pose.flip ? -scale : scale, scale).setAlpha(image.alpha);
    }
    drawMidBossRig(this.rear, this.fore, pose, clock, low);
    return hit;
  }

  signal(enemy: any, back: Graphics, front: Graphics, time: number, scale: number, reduced: boolean) {
    if (enemy.dead) return;
    const { x, y, activePattern, specialState } = enemy;
    const info = midBossRig(enemy.midBossId);
    if (enemy.spawnDelay > 0) {
      const progress = 1 - clamp(enemy.spawnDelay / enemy.spawnDuration);
      const r = enemy.radius + (reduced ? 29 : 95 - progress * 66);
      back.fillStyle(info.hue, .11).fillCircle(x, y, r);
      front.lineStyle(3 * scale, info.hue, .88);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + (reduced ? 0 : progress);
        arc(front, x, y, r, a, a + 1.1);
      }
      return;
    }
    if (activePattern?.geometry) midBossCue(back, front, activePattern, enemy, scale);
    const warning = specialState === 'windup';
    const stagger = specialState === 'stagger';
    if (!warning && !stagger && specialState !== 'recover') return;
    const remaining = clamp(enemy.specialTimer / Math.max(.001, enemy.specialDuration));
    const p = warning ? clamp(enemy.breakValue || 0) : remaining;
    const tint = warning ? ICE : GOLD;
    const r = stagger ? 51 : warning ? 76 : 43;
    const origin = -Math.PI / 2;
    // Discrete blue armor segments fill as the player interrupts the cast.
    // A broken core shows four inward marks and a shrinking gold timer.
    for (let i = 0; i < 4; i++) {
      const a = origin + i * Math.PI / 2;
      const extent = Math.PI / 2 - .12;
      front.lineStyle(7 * scale, DARK, .89);
      arc(front, x, y, r, a, a + extent);
      front.lineStyle(3.4 * scale, tint, .24);
      arc(front, x, y, r, a, a + extent);
      front.lineStyle(4 * scale, tint, 1);
      arc(front, x, y, r, a, a + extent * clamp(p * 4 - i));
      if (!warning) {
        const h = a + Math.PI / 4 + (reduced ? 0 : time * .42);
        const dx = Math.cos(h), dy = Math.sin(h);
        const tx = x + dx * r, ty = y + dy * r;
        front.fillStyle(GOLD, 1).fillTriangle(tx - dx * 14, ty - dy * 14, tx + dy * 6, ty - dx * 6, tx - dy * 6, ty + dx * 6);
      }
    }
    if (warning) {
      front.lineStyle(3 * scale, info.hue, .96);
      arc(front, x, y, r + 10 * scale, origin, origin + remaining * TAU);
    } else {
      front.fillStyle(GOLD, .16).fillCircle(x, y, 30);
      front.fillStyle(WHITE, .93).fillCircle(x, y, 5);
    }
  }

  finish(back: Graphics, front: Graphics, time: number, reduced: boolean, low: boolean) {
    const flash = this.flash;
    if (!flash) return;
    const { x, y, tint, type, geometry } = flash;
    const breaking = type === 'midBossBroken' || type === 'midBossDefeated';
    const t = clamp((time - flash.time) / (breaking ? .69 : .32));
    if (t >= 1) { this.flash = undefined; return; }
    if (reduced || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (geometry) midBossDischarge(back, front, geometry, tint, t);
    if (!breaking) return;
    const alpha = (1 - t) ** 1.65;
    const distance = 44 + 167 * (1 - (1 - t) ** 3);
    back.lineStyle(12, tint, .56 * alpha).strokeCircle(x, y, distance);
    front.lineStyle(3, WHITE, alpha).strokeCircle(x, y, distance);
    for (let i = 0; i < (low ? 9 : 24); i++) {
      const a = i * 2.4;
      const dx = Math.cos(a), dy = Math.sin(a);
      const r = distance * (.67 + .11 * (i % 6));
      const tx = x + dx * r, ty = y + dy * r + t * t * 92;
      front.fillStyle(i % 2 ? tint : WHITE, alpha)
        .fillTriangle(tx, ty, tx + dx * 26 + dy * 5, ty + dy * 26 - dx * 5, tx + dx * 22 - dy * 6, ty + dy * 22 + dx * 6);
    }
  }
}
