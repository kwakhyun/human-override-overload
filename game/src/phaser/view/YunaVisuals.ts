import Phaser from 'phaser';
import { waveProgress, waveRadius } from './animation/phaseAnimation';
import { isSonarWave, yunaMuzzle, yunaPose } from './animation/yunaAnimation';
import { createSonarSurface, type SonarFrame } from './sonarSurface';

const MINT = 0x75ffdf, AMBER = 0xffd580, FOAM = 0xeafffd, TAU = 2 * Math.PI;
type Image = Phaser.GameObjects.Image;
type Graphics = Phaser.GameObjects.Graphics;
type Field = {
  type: string; x: number; y: number; radius: number;
  life: number; maxLife: number; amplified?: boolean;
};

// The acoustics are rendered below all attack warnings, with a separate small
// foreground layer for the resonator on the operative's suit and muzzle flash.
export class YunaVisuals {
  readonly sheet: Phaser.Textures.CanvasTexture;
  readonly muzzle = { x: 0, y: 0, angle: 0 };
  private readonly back: Phaser.GameObjects.Container;
  private readonly current: Graphics;
  private readonly meter: Graphics;
  private readonly flash: Image;
  private readonly pool: Image[] = [];
  private used = 0;
  private limit = 0;
  private flip = false;
  private whaleLeft?: boolean;
  private shotAt = -Infinity;
  private castAt = -Infinity;

  constructor(scene: Phaser.Scene, back: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, low: boolean,
    before?: Phaser.GameObjects.Graphics) {
    this.sheet = createSonarSurface(scene, low);
    this.current = scene.add.graphics().setBlendMode(Phaser.BlendModes.SCREEN);
    this.back = scene.add.container(0, 0);
    back.addAt([this.current, this.back], before ? back.getIndex(before) : back.length);
    this.meter = scene.add.graphics();
    this.flash = scene.add.image(0, 0, this.sheet, 'flare').setBlendMode(Phaser.BlendModes.SCREEN).setVisible(false);
    front.add([this.meter, this.flash]);
  }

  impact(event: { type: string; kind?: string; characterId?: string; ability?: string }, time: number) {
    if (event.type === 'shot' && event.kind === 'sonarHarpoon') this.shotAt = time;
    if (event.type === 'characterTagged' && event.characterId === 'yuna') {
      this.shotAt = -Infinity;
      this.castAt = time;
    }
    if (event.type === 'yunaManualAbility') {
      this.castAt = time;
      if (event.ability === 'whaleSong') this.whaleLeft = undefined;
    }
  }

  pose(player: Parameters<typeof yunaPose>[0], now: number, size: number, reduced: boolean) {
    const pose = yunaPose(player, now, this.shotAt, this.castAt, this.flip, reduced);
    this.flip = pose.flipX;
    Object.assign(this.muzzle, yunaMuzzle(pose, size));
    return pose;
  }

  private draw(frame: SonarFrame, x: number, y: number, size: number, alpha: number, angle = 0, flip = false) {
    if (this.used >= this.limit || alpha < .015 || size < 2) return;
    let image = this.pool[this.used++];
    if (!image) {
      image = this.back.scene.add.image(0, 0, this.sheet, frame);
      this.pool.push(image);
      this.back.add(image);
    } else if (image.frame.name !== frame) image.setFrame(frame);
    const solid = frame === 'buoy' || frame === 'whale';
    image.setBlendMode(solid ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.SCREEN)
      .setVisible(true).setPosition(x, y).setFlipX(flip).setRotation(angle)
      .setAlpha(alpha).setDisplaySize(size, frame === 'whale' || frame === 'flare' ? size / 2 : size);
  }

  render(state: any, reduced: boolean, low: boolean, portrait: boolean) {
    const { player, time, yunaEffects } = state;
    const g = this.current;
    const previous = this.used;
    this.used = 0;
    this.limit = low ? 14 : 28;
    g.clear(); this.meter.clear(); this.flash.setVisible(false);
    const clock = reduced ? 0 : time;
    if (player.characterId === 'yuna' && !player.dead) {
      const age = time - this.shotAt;
      if (age >= 0 && age < .115 && !reduced && player.stunTimer <= 0) {
        const size = 53 - age * 175;
        this.flash.setVisible(true).setPosition(player.x + this.muzzle.x, player.y + this.muzzle.y)
          .setRotation(this.muzzle.angle).setAlpha(1 - age / .115).setDisplaySize(size, size / 2);
      }
      const scale = portrait ? 1.53 : 1;
      const count = player.yunaEchoMax;
      for (let i = 0; i < count; i++) {
        const dx = (i - (count - 1) * .5) * 9;
        const x = player.x + dx * scale, y = player.y - (43 - dx * dx * .017) * scale;
        const filled = i < player.yunaEcho;
        const color = player.yunaEcho === count - 1 ? AMBER : MINT;
        this.meter.fillStyle(0x031629, .92).fillCircle(x, y, 4.3 * scale);
        this.meter.lineStyle(1.3 * scale, filled ? color : 0x82cfdc, .95).strokeCircle(x, y, 3 * scale);
        if (filled) this.meter.fillStyle(color).fillCircle(x, y, 2.4 * scale);
      }
    }

    // Persist the fields when the player tags out. A passive proc must never
    // spend the last sprite reserved for a live shield or a placed beacon.
    for (const field of yunaEffects as Field[]) {
      const { x, y, radius, life, maxLife, type } = field;
      const t = waveProgress(life, maxLife);
      const fade = Math.min(1, life * 6);
      if (type === 'sonarBeacon') {
        this.draw('ping', x, y, radius * 2.16, fade * .48, clock * .21);
        this.draw('buoy', x, y, 68, fade, -clock);
        if (!reduced) {
          const a = t * TAU * 4;
          // The beam makes one full revolution per pulse interval.
          const n = low ? 3 : 8;
          for (let i = 0; i < n; i++) {
            const b = a - i * .52 / n, c = b - .52 / n;
            g.fillStyle(MINT, (1 - i / n) * .16 * fade);
            g.fillTriangle(x, y, x + Math.cos(b) * radius, y + Math.sin(b) * radius,
              x + Math.cos(c) * radius, y + Math.sin(c) * radius);
          }
          g.lineStyle(2, FOAM, .48 * fade).lineBetween(x, y, x + Math.cos(a) * radius, y + Math.sin(a) * radius);
        }
      } else if (type === 'rescueBuoy') {
        const size = portrait ? 190 : 134;
        const a = clock * 2.7 + Math.PI;
        const opacity = fade * (.49 + .47 * player.yunaShield / 100);
        this.draw('shield', x, y, size, opacity, -clock * .59);
        this.draw('buoy', x + Math.cos(a) * size * .422, y + Math.sin(a) * size * .422, 38, fade, a);
      } else if (type === 'tidalTow') {
        this.tow(field, t, low, reduced);
      } else if (type === 'whaleSong') {
        // Events arrive before this tick's pose is sampled. Lock on the first
        // rendered frame so turning the reticle never mirrors a live whale.
        this.whaleLeft ??= this.flip;
        const p = reduced ? .5 : t;
        const lift = Math.sin(p * Math.PI);
        const facing = this.whaleLeft ? -1 : 1;
        const width = (portrait ? 342 : 305) * (.84 + .36 * lift);
        const ox = x + (p - .5) * width * 1.65 * facing;
        const oy = y - width * (.27 + lift * .21) - (portrait ? 88 : 0);
        const a = (p - .37) * 1.15 * facing;
        const opacity = fade * Math.min(1, t * 7, (1 - t) * 5);
        this.draw('whale', ox, oy, width, opacity * .9, a, this.whaleLeft);
        if (!low && !reduced) this.draw('spray', ox - width * .37 * facing, oy - width * Math.sin(a) * .37 * facing + 20,
          width * .6, opacity * .78, clock);
      }
    }
    for (const wave of state.shockwaves) {
      if (!isSonarWave(wave.type)) continue;
      const t = waveProgress(wave.life, wave.maxLife);
      const r = wave.type === 'tidalTow' && !reduced ? wave.maxRadius * (1 - t) : waveRadius(wave, reduced);
      const opacity = (wave.type === 'whaleSong' ? .8 : .67) * (1 - t * t);
      this.draw('ping', wave.x, wave.y, r * 2.16, reduced ? opacity * .45 : opacity, clock * -.37);
      if (wave.type === 'tidalEcho') {
        const big = wave.color === '#ffd580';
        if (big) g.lineStyle(5, AMBER, opacity).strokeCircle(wave.x, wave.y, r * .97);
        if (!low && !reduced) this.draw('spray', wave.x, wave.y, r * 1.25, opacity, t);
      }
    }
    for (let i = this.used; i < previous; i++) this.pool[i].setVisible(false);
  }

  private tow(field: Field, t: number, low: boolean, reduced: boolean) {
    const { x, y, radius, amplified } = field;
    const g = this.current, tint = amplified ? AMBER : MINT;
    // The engine pulls for 0.42 of this skill's 0.60 seconds, then detonates.
    const pull = Math.min(1, t / .7);
    if (pull >= 1) return;
    g.lineStyle(2, tint, .56).strokeCircle(x, y, radius);
    if (reduced) return;
    this.draw('flare', x, y, 80 + 100 * pull, .88, pull * 2.2);
    for (let i = 0; i < 3; i++) {
      const start = i * TAU / 3 + pull * 1.85;
      const segments = low ? 6 : 13;
      const head = (1 - pull) * radius * .66;
      const ox = x + head * Math.cos(start), oy = y + head * Math.sin(start);
      g.fillStyle(FOAM, .98).fillCircle(ox, oy, 4.5);
      g.lineStyle(3, tint, .76).beginPath().moveTo(ox, oy);
      for (let j = 1; j <= segments; j++) {
        const u = j / segments, a = start - u * 1.85;
        const r = head + (radius - head) * u;
        g.lineTo(x + r * Math.cos(a), y + r * Math.sin(a));
      }
      g.strokePath();
    }
  }

  harpoon(image: Image, g: Graphics, x: number, y: number, angle: number, age: number, low: boolean, reduced: boolean) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const size = reduced ? 66 : Math.min(83, 27 + age * 840);
    if (image.texture !== this.sheet) image.setTexture(this.sheet.key, 'bolt');
    image.setVisible(true).setPosition(x - dx * size * .41, y - dy * size * .41).setRotation(angle)
      .setDisplaySize(size, size / 2).setAlpha(.98).setTint(0xffffff);
    if (age < .04 || reduced || low) return;
    const length = Math.min(128, age * 1040);
    for (let strand = -1; strand <= 1; strand += 2) {
      g.lineStyle(1.7, strand === 1 ? MINT : FOAM, .65).beginPath().moveTo(x - dx * 29, y - dy * 29);
      for (let i = 1; i <= 8; i++) {
        const d = 29 + i * (length - 29) / 8;
        const width = Math.sin(d * .075 - age * 32) * strand * 6.5;
        g.lineTo(x - dx * d - dy * width, y - dy * d + dx * width);
      }
      g.strokePath();
    }
  }
}
