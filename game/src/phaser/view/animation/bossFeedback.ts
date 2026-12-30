// Simulation seconds only. A pause, a level-up choice and a slow-motion
// counter all hold the same frame without advancing a second clock.
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const TAU = Math.PI * 2;
type Counter = { life: number; duration: number; perfectStart?: number; parryStart?: number };

export function counterDial(window: Counter) {
  const duration = Math.max(.001, window.duration);
  const remaining = clamp(window.life / duration);
  const open = clamp((window.parryStart ?? duration) / duration);
  const perfect = Math.min(open, clamp((window.perfectStart ?? .24) / duration));
  const epsilon = 1e-6 / duration;
  return { remaining, open, perfect, phase: remaining <= 0 ? 'closed' : remaining <= perfect + epsilon ? 'perfect'
    : remaining <= open + epsilon ? 'open' : 'waiting' };
}

export function bossSignalRadius(radius: number, zoom: number, minPixels: number) {
  return Math.max(radius, minPixels / Math.max(.2, zoom));
}

// Phaser clamps a camera taller than its map to the top edge. Center the
// arena vertically so the top HUD and bottom controls clear its play area.
export function portraitOverscan(height: number, zoom: number, worldHeight: number) {
  return Math.max(0, (height / Math.max(.2, zoom) - worldHeight) / 2);
}

type Point = { x: number; y: number };

// Protect the live play area between the objective and ability bar. Keep the
// simulation's center and the user's zoom whenever both actors already fit.
export function frameDuel(camera: Point, zoom: number, width: number, height: number,
  player: Point, boss: Point, bombs: (Point & { exploded?: boolean })[] = []) {
  let left = Math.min(player.x, boss.x), right = Math.max(player.x, boss.x);
  let top = Math.min(player.y, boss.y), bottom = Math.max(player.y, boss.y);
  for (const bomb of bombs) {
    if (bomb.exploded) continue;
    left = Math.min(left, bomb.x); right = Math.max(right, bomb.x);
    top = Math.min(top, bomb.y); bottom = Math.max(bottom, bomb.y);
  }
  const fit = Math.min(zoom, width * .86 / Math.max(1, right - left), height * .54 / Math.max(1, bottom - top));
  const x = Math.max(right - width * .43 / fit, Math.min(camera.x, left + width * .43 / fit));
  const y = Math.max(bottom - height * .26 / fit, Math.min(camera.y, top + height * .28 / fit));
  return { x, y, zoom: fit };
}

// Leave the whole angular corridor empty, even when it straddles ±π.
export function dangerArcs(center: number, halfAngle: number, count: number) {
  if (!(halfAngle > 0) || !Number.isFinite(center)) return [{ start: 0, end: TAU }];
  const n = count === 2 ? 2 : 1;
  return Array.from({ length: n }, (_, i) => ({
    start: center + i * TAU / n + halfAngle,
    end: center + (i + 1) * TAU / n - halfAngle,
  }));
}

export function impactWeight(damage: number, maxHp: number, exposed: boolean) {
  if (!(damage > 0 && maxHp > 0)) return 0;
  const fraction = damage / maxHp;
  return clamp(.17 + Math.sqrt(fraction / .016) * .7 + (exposed ? .23 : 0));
}

export function impactTint(flash: number, armored: boolean, exposed: boolean) {
  const k = clamp(flash);
  const r = armored ? 62 : exposed ? 168 : 142;
  const g = armored ? 106 : exposed ? 108 : 60;
  const b = armored ? 163 : exposed ? 51 : 54;
  return Math.round(r * k) << 16 | Math.round(g * k) << 8 | Math.round(b * k);
}

// Collect rapid fire into distinct beats. A held hitFlash flag cannot swallow
// subsequent hits, and excess damage is never converted into extra game hits.
export class BossImpactSampler {
  private pending = 0;
  private at = -Infinity;
  private force = 0;
  private angle = 0;

  sample(time: number, damage: number, maxHp: number, exposed: boolean, angle: number) {
    this.pending += Math.max(0, damage);
    const weight = impactWeight(this.pending, maxHp, exposed);
    const struck = weight > 0 && time - this.at >= (weight >= .7 ? .058 : .094);
    if (struck) {
      this.pending = 0;
      this.at = time;
      this.force = weight;
      this.angle = angle;
    }
    const age = Math.max(0, time - this.at);
    const t = clamp(age / (.11 + this.force * .1));
    const push = this.force * 12 * (1 - t) ** 2 * Math.cos(t * 5);
    return { struck, force: this.force, x: Math.cos(this.angle) * push, y: Math.sin(this.angle) * push,
      flash: (1 - clamp(age / .078)) * this.force };
  }
}
