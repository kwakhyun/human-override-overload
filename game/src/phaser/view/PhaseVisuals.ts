import Phaser from 'phaser';
import { RESONANCE_SECONDS } from '../../swarm/resonance.js';
import { isPhaseWave, phaseDashTrail, relaySignal, waveProgress, waveRadius } from './animation/phaseAnimation';

const TAU = Math.PI * 2;
const WHITE = 0xf3ffff;
type Graphics = Phaser.GameObjects.Graphics;
type LinkFlash = { time: number; x: number; y: number; color: number; transfer: boolean };
type Atmosphere = [number, number, number, number];
// [particle tint, horizontal wind, vertical wind, streak length]
const air: Record<string, Atmosphere> = {
  transit: [0x9bdcff, 11, -14, 3], glass: [0xffdb92, 91, 9, 12],
  archive: [0x6ae6ff, -8, -26, 2], foundry: [0xffad5b, 18, -88, 9],
  storm: [0xcbdfff, -125, 376, 37], gene: [0xc5ff7a, 9, -21, 3],
  eclipse: [0xffd27d, 22, 8, 2], ark: [0x96eaff, -168, 9, 22],
  throne: [0xffacfe, 5, -43, 6],
};

function arc(g: Graphics, x: number, y: number, radius: number, angle: number, span: number) {
  g.beginPath(); g.arc(x, y, radius, angle, angle + span); g.strokePath();
}

// Two batched graphics layers. The warping flare stays behind actors and
// warnings, while only the very thin edge of a dash crosses the player's art.
export class PhaseVisuals {
  private readonly aura: Graphics;
  private readonly ribbon: Graphics;
  private readonly weather: Atmosphere;
  private dashAt = -100;
  private readyAt = -100;
  private dashX = 0;
  private dashY = 0;
  private readonly flashes: LinkFlash[] = [];

  constructor(scene: Phaser.Scene, back: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, style: string) {
    this.weather = air[style] ?? air.transit;
    this.aura = scene.add.graphics().setBlendMode(Phaser.BlendModes.SCREEN);
    this.ribbon = scene.add.graphics().setBlendMode(Phaser.BlendModes.SCREEN);
    back.add(this.aura);
    front.add(this.ribbon);
  }

  impact(event: {type: string; x: number; y: number; color?: string}, time: number) {
    if (event.type === 'dash' && Number.isFinite(event.x) && Number.isFinite(event.y)) {
      this.dashAt = time;
      this.dashX = event.x;
      this.dashY = event.y;
    }
    if (event.type === 'resonanceReady') this.readyAt = time;
    if ((event.type === 'relayBurst' || event.type === 'skillCombo') && Number.isFinite(event.x) && Number.isFinite(event.y)) {
      if (this.flashes.length >= 3) this.flashes.shift();
      this.flashes.push({ time, x: event.x, y: event.y, transfer: event.type === 'relayBurst',
        color: Number.parseInt(event.color?.slice(1) ?? '', 16) || 0x87edff });
    }
  }

  render(state: any, camera: Phaser.Cameras.Scene2D.Camera, reduced: boolean, low: boolean, color: number, portrait: boolean) {
    const g = this.aura;
    g.clear(); this.ribbon.clear();
    const { player, time, resonance } = state;
    if (!reduced && !low && !state.expedition?.bossRoom) this.drawAir(camera, time);
    if (!player || player.dead || !resonance) return;
    const { x, y } = player;
    const active = resonance.active > 0, ready = resonance.charge >= 100, perfect = resonance.perfect > 0;
    const pulse = reduced ? .5 : .5 + .5 * Math.sin(time * 8);
    const r = portrait ? 48 : 34;
    const clock = reduced ? 0 : time;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const flash = this.flashes[i];
      const t = (time - flash.time) / (flash.transfer ? .53 : .4);
      if (t >= 1 || t < 0) this.flashes.splice(i, 1);
      else this.drawFlash(flash, t, low, reduced);
    }
    const canSwitch = player.reserveCharacterId && player.tagCooldown <= 0 && player.stunTimer <= 0;
    const signal = relaySignal(state.relay, Boolean(canSwitch));
    if (signal && !state.expedition?.clearTransition) {
      const tint = Number.parseInt(state.relay.color?.slice(1) ?? '', 16) || color;
      const scale = portrait ? 1.64 : 1;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;
        if (signal.active) {
          const span = .84 * signal.fraction;
          const start = i * Math.PI - span / 2;
          g.lineStyle(7 * scale, tint, .21);
          arc(g, x, y, r + 14 * scale, start, span);
          g.lineStyle(2.6 * scale, tint, .94);
          arc(g, x, y, r + 14 * scale, start, span);
        } else {
          const travel = reduced ? 0 : (clock * 2) % 1;
          for (let j = 0; j < 2; j++) {
            const at = x + side * (r + (13 + 9 * j - travel * 5) * scale);
            const tail = at + side * 6 * scale;
            g.lineStyle(2.8 * scale, tint, .95 - j * .32 - travel * .27);
            g.beginPath().moveTo(tail, y - 8 * scale).lineTo(at, y).lineTo(tail, y + 8 * scale).strokePath();
          }
        }
      }
    }
    // An unobtrusive charge gauge sits under the operative.
    // It reads at a glance even when the HUD is outside the player's focus.
    const fill = active ? resonance.active / RESONANCE_SECONDS : resonance.charge / 100;
    if (!portrait || fill > 0) {
      const base = .21 * Math.PI;
      g.lineStyle(2, color, .35);
      arc(g, x, y, r, base, Math.PI * .58);
      if (fill > 0) {
        g.lineStyle(active ? 4 : 3, color, .94);
        arc(g, x, y, r, base, Math.PI * .58 * fill);
      }
    }
    // Twin vanes frame the actor without drawing over their face.
    const spinning = active || perfect;
    const bearing = spinning ? clock * 3.5 : (ready ? clock * .8 : 0);
    for (let i = 0; i < 2; i++) {
      const a = i * Math.PI + bearing;
      const span = spinning ? 1.31 : ready ? .97 : .36;
      if (active || ready) {
        g.lineStyle(9, color, .14 + pulse * .09);
        arc(g, x, y, r + 5, a - span / 2, span);
      }
      if (spinning || ready || !portrait) {
        g.lineStyle(active ? 3.5 : 2, color, spinning ? .93 : ready ? .87 : .56);
        arc(g, x, y, r + 5, a - span / 2, span);
      }
      if (spinning || ready) {
        const b = a + span * .5, dx = Math.cos(b), dy = Math.sin(b);
        g.fillStyle(WHITE, .91);
        g.fillTriangle(x + dx*(r+1), y + dy*(r+1), x + dx*(r+9), y + dy*(r+9),
          x + dx*(r+5) - dy*10, y + dy*(r+5) + dx*10);
      }
    }
    if (ready && !reduced && time - this.readyAt < .42) {
      const t = Math.max(0, (time - this.readyAt) / .42);
      g.lineStyle(2, color, .75 * (1 - t));
      g.strokeCircle(x, y, r + 70 * (1 - t));
    }
    if (!reduced) {
      const trail = phaseDashTrail(time - this.dashAt, player.dashDuration);
      if (trail > 0) this.drawDash(x, y, color, trail, perfect || active);
      if (active || perfect) {
        const count = low ? 4 : 11;
        for (let i = 0; i < count; i++) {
          const t = (time * 1.74 + i * .41) % 1;
          const dx = Math.cos(i * 7.4 + time) * (r + i % 4 * 5);
          const dy = 34 - t * 88;
          g.lineStyle(i % 2 + 1, i % 3 === 0 ? WHITE : color, Math.sin(t * Math.PI) * .86);
          g.lineBetween(x+dx, y+dy, x+dx+1, y+dy - t*10);
        }
      }
    }
    for (const wave of state.shockwaves ?? []) {
      if (!isPhaseWave(wave.type)) continue;
      const tint = Number.parseInt(wave.color.slice(1), 16);
      this.drawWave(wave, tint, reduced, low);
    }
  }

  // A transfer crosses two trails under the fighter. A skill combo emits
  // short tapered glints at its actual impact point, below enemy warnings.
  private drawFlash(flash: LinkFlash, t: number, low: boolean, reduced: boolean) {
    const g = this.aura;
    const { x, y, color, transfer } = flash;
    const alpha = (1 - t) ** 1.4;
    const motion = reduced ? .56 : 1 - (1 - t) ** 3;
    const count = transfer ? 4 : low ? 5 : 8;
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count + (transfer ? Math.PI * .25 : .19);
      const dx = Math.cos(a), dy = Math.sin(a);
      const lead = (transfer ? 163 : i % 2 ? 80 : 113) * motion;
      const tail = lead * (.18 + motion * .45);
      const wide = (transfer ? 9 : 6) * alpha;
      g.fillStyle(color, alpha * .79);
      g.fillTriangle(x + dx * lead, y + dy * lead, x + dx * tail - dy * wide, y + dy * tail + dx * wide,
        x + dx * tail + dy * wide, y + dy * tail - dx * wide);
      if (low || reduced) continue;
      g.lineStyle(2, WHITE, alpha);
      g.lineBetween(x + dx * tail, y + dy * tail, x + dx * lead * .95, y + dy * lead * .95);
      g.fillStyle(WHITE, alpha * .91);
      g.fillCircle(x + dx * lead * 1.1 + dy * 6, y + dy * lead * 1.1 - dx * 6, 2.5);
    }
  }

  private drawAir(camera: Phaser.Cameras.Scene2D.Camera, time: number) {
    const [tint, windX, windY, length] = this.weather;
    const { x, y, width, height } = camera.worldView;
    const w = width + 130, h = height + 130;
    const factor = length / Math.hypot(windX, windY);
    const g = this.aura;
    for (let i = 0; i < 40; i++) {
      const speed = .55 + (i % 11) * .09;
      const layer = 1 + speed * .09;
      const px = x - 65 + ((i * w * .618 + time * windX * speed - x * layer) % w + w) % w;
      const py = y - 65 + ((i * h * .381 + i * i * 11 + time * windY * speed - y * layer) % h + h) % h;
      const alpha = (.16 + .095 * Math.sin(time * 2 + i)) * speed;
      g.lineStyle(i % 6 ? 1.3 : 2.3, tint, alpha);
      g.lineBetween(px, py, px - windX * factor * speed, py - windY * factor * speed);
    }
  }

  private drawDash(x: number, y: number, color: number, energy: number, empowered: boolean) {
    const dx = x - this.dashX, dy = y - this.dashY;
    const length = Math.hypot(dx, dy);
    if (length < 12 || length > 600) return;
    const nx = -dy / length, ny = dx / length;
    const offset = (empowered ? 19 : 13) * energy;
    const fromX = x - dx * energy, fromY = y - dy * energy;
    this.aura.fillStyle(color, .19 * energy);
    this.aura.fillTriangle(fromX, fromY, x - nx*offset, y - ny*offset, x + nx*offset, y + ny*offset);
    for (let i = -1; i <= 1; i += 2) {
      const edge = offset * i;
      this.ribbon.fillStyle(color, .72 * energy);
      this.ribbon.fillTriangle(fromX + nx*edge*.45, fromY + ny*edge*.45,
        x + nx*edge, y + ny*edge, x - dx*.2 + nx*edge*1.15, y - dy*.2 + ny*edge*1.15);
      this.ribbon.lineStyle(1.4, WHITE, .86 * energy);
      this.ribbon.lineBetween(x - dx*.63*energy + nx*edge, y - dy*.63*energy + ny*edge,
        x + nx*edge, y + ny*edge);
    }
  }

  private drawWave(wave: any, color: number, reduced: boolean, low: boolean) {
    const g = this.aura, { x, y } = wave;
    const p = waveProgress(wave.life, wave.maxLife);
    const radius = waveRadius(wave, reduced), strength = 1 - p;
    g.lineStyle(reduced ? 2 : 3, color, strength * .93);
    g.strokeCircle(x, y, radius);
    if (reduced) return;
    const ping = wave.type === 'yunaPulse';
    g.lineStyle(10 * strength + 3, color, .18 * strength);
    g.strokeCircle(x, y, radius - 2);
    const count = ping ? 4 : wave.type === 'resonanceBurst' ? 10 : 6;
    if (ping) {
      g.lineStyle(2, color, strength);
      g.strokeCircle(x, y, radius * .76);
      g.strokeCircle(x, y, radius * .51);
    }
    for (let i = 0; i < count; i++) {
      const a = i * TAU / count + p * (ping ? TAU : 1.3);
      const dx = Math.cos(a), dy = Math.sin(a);
      g.lineStyle(2, WHITE, .77 * strength);
      arc(g, x, y, radius * .91, a, TAU * .46 / count);
      if (low) continue;
      const edge = radius * (i % 2 ? .89 : .74);
      const tip = radius * (ping ? 1 : 1.18);
      g.fillStyle(color, strength * .85);
      g.fillTriangle(x + dx*tip, y + dy*tip, x + dx*edge - dy*3, y + dy*edge + dx*3,
        x + dx*edge + dy*3, y + dy*edge - dx*3);
    }
  }
}
