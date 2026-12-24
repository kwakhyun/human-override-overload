import Phaser from 'phaser';
import { terminalZoneTime } from '../../swarm/terminalBossPatterns.js';
import { drawMissionField, fieldMission } from './MissionField';
import { drawRelayMission } from './RelayMissionView';
import { drawArkMission } from './ArkMissionView';
import { drawSovereignMission } from './SovereignMissionView';
import { drawHelioBattle } from './HelioBattleView';

// Disposable display adapter: every position, radius and warning phase comes
// from simulation. No visual-only collision approximations or second clock.
export class TerminalBattleView {
  private graphics: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  private scene: Phaser.Scene;
  private parent: Phaser.GameObjects.Container;
  private labelCursor = 0;
  private readonly field: Phaser.GameObjects.Container;
  private readonly floor: Phaser.GameObjects.Graphics;
  private readonly tags: Phaser.GameObjects.Text[] = [];
  private readonly overlay: Phaser.GameObjects.Container;
  private helio?: Phaser.GameObjects.Container;
  private helioEdge?: Phaser.GameObjects.Graphics;
  private readonly helioTags: Phaser.GameObjects.Text[] = [];
  private helioCursor = 0;
  private readonly area = { left: 0, top: 0, width: 0, height: 0 };
  private tagCursor = 0;
  constructor(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, warnings: Phaser.GameObjects.Graphics,
      overlay: Phaser.GameObjects.Container) {
    this.scene = scene; this.parent = parent;
    this.overlay = overlay;
    this.field = scene.add.container();
    this.floor = scene.add.graphics();
    this.field.add(this.floor);
    parent.addAt(this.field, parent.getIndex(warnings));
    this.graphics = scene.add.graphics(); parent.add(this.graphics);
  }
  private caption(x: number, y: number, text: string, color: number, k: number, player: any) {
    const view = this.area, right = view.left + view.width;
    if (x < view.left || x > right || y < view.top || y > view.top + view.height) return;
    let tag = this.tags[this.tagCursor++];
    if (!tag) {
      tag = this.scene.add.text(0, 0, '', {
        fontFamily: 'Pretendard, "Malgun Gothic", sans-serif', fontSize: '20px', fontStyle: 'bold',
        align: 'center', padding: { y: 2 },
      }).setOrigin(.5);
      this.tags.push(tag);
      this.field.add(tag);
    }
    const hex = '#' + color.toString(16).padStart(6, '0');
    if (tag.text !== text) tag.setText(text);
    if (tag.style.color !== hex) tag.setColor(hex);
    const width = (tag.width + 24) * k, height = 32 * k;
    const cx = Math.max(view.left + width / 2 + 4, Math.min(right - width / 2 - 4, x));
    const near = Math.abs(cx - player.x) < width / 2 + 30 && Math.abs(y - player.y) < Math.max(70, 42 * k);
    const cy = near ? player.y + (y > player.y ? 1 : -1) * Math.max(76, 45 * k) : y;
    tag.setPosition(cx, cy).setScale(k).setVisible(true);
    this.floor.fillStyle(0x071621, .85).fillRoundedRect(cx - width / 2, cy - height / 2, width, height, 7 * k);
    this.floor.lineStyle(1.2 * k, color, .5).strokeRoundedRect(cx - width / 2, cy - height / 2, width, height, 7 * k);
  }
  // Keep floating combo / damage callouts clear of the in-world labels
  // and the hull gauge directly beneath the ship label.
  clearCaption(x: number, y: number, halfWidth: number, height: number) {
    if (!this.field.visible && !this.helio?.visible) return y;
    const tags = this.field.visible ? this.tags : this.helioTags;
    const count = this.field.visible ? this.tagCursor : this.helioCursor;
    for (let i = 0; i < count; i++) {
      const tag = tags[i], k = tag.scaleX;
      const clearance = height * .5 + 19 * k;
      if (Math.abs(tag.x - x) < halfWidth + tag.displayWidth / 2 + 12 * k &&
          y > tag.y - clearance && y < tag.y + clearance + (tag.text.startsWith('방주 ') ? 15 * k : 0)) {
        y = tag.y - clearance;
      }
    }
    return y;
  }
  private label(x: number, y: number, text: string, color = '#b9fff3') {
    let label = this.labels[this.labelCursor];
    if (!label) {
      label = this.scene.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '20px', fontStyle: 'bold',
        color, stroke: '#06131e', strokeThickness: 5, align: 'center' }).setOrigin(.5);
      this.labels.push(label); this.parent.add(label);
    }
    const zoom = Math.max(.24, this.scene.cameras.main.zoom);
    label.setPosition(x, y).setText(text).setColor(color).setScale(Math.max(1, .69 / zoom)).setVisible(true);
    this.labelCursor++;
  }
  private arc(x: number, y: number, radius: number, from: number, to: number, width: number, color: number, alpha: number) {
    const g = this.graphics;
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.arc(x, y, radius, from, to, to < from);
    g.strokePath();
  }
  private arrow(x: number, y: number, angle: number, size: number, color: number, alpha: number) {
    const g = this.graphics, dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
    g.lineStyle(Math.max(3, size * .25), color, alpha);
    g.lineBetween(x - dx + dy * .65, y - dy - dx * .65, x, y);
    g.lineBetween(x - dx - dy * .65, y - dy + dx * .65, x, y);
  }
  private drawHelio(pattern: any, player: any, reduced: boolean) {
    if (!this.helio) {
      this.helio = this.scene.add.container();
      this.helioEdge = this.scene.add.graphics();
      this.helio.add(this.helioEdge);
      this.overlay.add(this.helio);
    }
    this.helio.setVisible(true);
    this.helioCursor = 0;
    const front = this.helioEdge!.clear();
    const k = Math.max(1, .66 / Math.max(.24, this.scene.cameras.main.zoom));
    drawHelioBattle(this.graphics, front, pattern, player, this.area, k, reduced, (x, y, text, tint, scale) => {
      let tag = this.helioTags[this.helioCursor++];
      if (!tag) {
        tag = this.scene.add.text(0, 0, '', { fontFamily: 'Pretendard, "Malgun Gothic", sans-serif',
          fontSize: '20px', fontStyle: 'bold', stroke: '#071224', strokeThickness: 3, align: 'center',
        }).setOrigin(.5);
        this.helioTags.push(tag); this.helio!.add(tag);
      }
      const color = '#' + tint.toString(16).padStart(6, '0');
      if (tag.text !== text) tag.setText(text);
      if (tag.style.color !== color) tag.setColor(color);
      const w = (tag.width + 17) * scale, h = 30 * scale;
      const tx = Math.max(this.area.left + w / 2 + 3, Math.min(this.area.left + this.area.width - w / 2 - 3, x));
      const ty = Math.abs(tx - player.x) < w / 2 + 24 * scale && Math.abs(y - player.y) < 42 * scale
        ? player.y - 48 * scale : y;
      tag.setPosition(tx, ty).setScale(scale).setVisible(true);
      front.fillStyle(0x041323, .88).fillRoundedRect(tx - w / 2, ty - h / 2, w, h, 7 * scale);
      front.lineStyle(1.3 * scale, tint, .66).strokeRoundedRect(tx - w / 2, ty - h / 2, w, h, 7 * scale);
    });
    for (let i = this.helioCursor; i < this.helioTags.length; i++) this.helioTags[i].setVisible(false);
  }
  private shape(s: any, charge: number, active: boolean, order = 0, progress = 0) {
    const g = this.graphics, color = active ? 0xffd7a4 : 0xff677c;
    const alpha = active ? .29 : .075 + charge * .11;
    const tau = Math.PI * 2;
    g.fillStyle(color, alpha); g.lineStyle(active ? 6 : 3, color, .96);
    if (s.kind === 'circle') {
      g.fillCircle(s.x, s.y, s.radius); g.strokeCircle(s.x, s.y, s.radius);
      if (!active) {
        this.arc(s.x, s.y, s.radius - 10, -Math.PI / 2, -Math.PI / 2 + tau * charge, 5, 0xffffdb, .94);
        g.lineStyle(2, 0xffd9b6, .65); g.strokeCircle(s.x, s.y, Math.max(5, s.radius * (1 - charge)));
      } else {
        g.lineStyle(9, 0xfff9e1, .75 * (1 - progress)); g.strokeCircle(s.x, s.y, s.radius * progress);
      }
      if (order) this.label(s.x, s.y - s.radius * .55, s.seal ? '봉인' : String(order), '#fff1cc');
    } else if (s.kind === 'outside') {
      // The outside is dangerous. Point into the shelter instead of drawing
      // danger rays across the second, equally safe, melee opening.
      const aqua = 0x73ffda;
      g.fillStyle(aqua, active ? .18 : .075); g.fillCircle(s.x, s.y, s.radius);
      g.lineStyle(10, 0x042632, .9); g.strokeCircle(s.x, s.y, s.radius);
      g.lineStyle(5, aqua, 1); g.strokeCircle(s.x, s.y, s.radius);
      if (!active) this.arc(s.x, s.y, s.radius - 12, -Math.PI / 2, -Math.PI / 2 + tau * charge, 7, 0xd4fff2, .96);
      for (let i = 0; i < 12; i++) {
        const a = i * tau / 12;
        this.arrow(s.x + Math.cos(a) * (s.radius + 9), s.y + Math.sin(a) * (s.radius + 9), a + Math.PI, 16, aqua, .9);
      }
      this.label(s.x, s.y - s.radius * .55, '피난 구역', '#b5ffe1');
    } else if (s.kind === 'rect') {
      const x = s.x - s.w / 2, y = s.y - s.h / 2;
      g.fillRect(x, y, s.w, s.h); g.strokeRect(x, y, s.w, s.h);
      // X and corner rails survive grayscale and make the inversion clear.
      const arm = active ? 50 : 23 + 15 * charge;
      g.lineStyle(active ? 9 : 6, color, .9);
      g.lineBetween(s.x - arm, s.y - arm, s.x + arm, s.y + arm);
      g.lineBetween(s.x - arm, s.y + arm, s.x + arm, s.y - arm);
      g.lineStyle(5, 0xffdfc8, .88);
      const length = (s.w - 22) * charge;
      g.lineBetween(x + 11, y + 11, x + 11 + length, y + 11);
      g.lineBetween(x + s.w - 11, y + s.h - 11, x + s.w - 11 - length, y + s.h - 11);
    } else if (s.kind === 'line') {
      const angle = Math.atan2(s.y2 - s.y, s.x2 - s.x), radius = s.width / 2;
      const dx = -Math.sin(angle) * radius, dy = Math.cos(angle) * radius;
      // The simulation measures distance to a segment, including both caps.
      g.lineStyle(s.width, color, alpha); g.lineBetween(s.x, s.y, s.x2, s.y2);
      g.fillStyle(color, alpha); g.fillCircle(s.x, s.y, radius); g.fillCircle(s.x2, s.y2, radius);
      g.lineStyle(4, color, .96);
      g.lineBetween(s.x + dx, s.y + dy, s.x2 + dx, s.y2 + dy);
      g.lineBetween(s.x - dx, s.y - dy, s.x2 - dx, s.y2 - dy);
      this.arc(s.x, s.y, radius, angle + Math.PI / 2, angle + Math.PI * 1.5, 4, color, .96);
      this.arc(s.x2, s.y2, radius, angle - Math.PI / 2, angle + Math.PI / 2, 4, color, .96);
      if (active) {
        g.lineStyle(s.width * .15, 0xfff9ea, .9); g.lineBetween(s.x, s.y, s.x2, s.y2);
      } else {
        const offset = 1 - charge;
        g.lineStyle(3, 0xffe5c6, .76);
        for (const side of [-offset, offset]) g.lineBetween(s.x + dx * side, s.y + dy * side, s.x2 + dx * side, s.y2 + dy * side);
      }
      if (s.rail) {
        // Readable on either side of the boss. The paired numbers are the
        // firing order, not a countdown tied to the rendering frame rate.
        for (const x of [485, 1010]) this.label(x, s.y, String(order), '#ffefca');
        for (let x = 165; x < 1790; x += 125) {
          if (Math.abs(x - 485) < 56 || Math.abs(x - 1010) < 56) continue;
          this.arrow(x, s.y, angle, 20, 0xffebd2, active ? 1 : .35 + charge * .45);
        }
      } else if (s.sweep) {
        const from = s.angle + s.sweep * progress, to = s.angle + s.sweep;
        const r = s.inner + 84;
        this.arc(s.ox, s.oy, r, from, to, 4, 0xffb35e, .82);
        for (let i = 1; i <= 5; i++) {
          const a = from + (to - from) * i / 5;
          this.arrow(s.ox + Math.cos(a) * r, s.oy + Math.sin(a) * r, a + Math.sign(s.sweep) * Math.PI / 2, 20, 0xffcb70, .94);
        }
      }
    } else if (s.kind === 'ring') {
      const first = s.gap + s.gapWidth, last = s.gap + tau - s.gapWidth;
      this.arc(s.x, s.y, s.radius, first, last, s.width, color, alpha + .08);
      for (const a of [first, last]) {
        const near = s.radius - s.width / 2, far = s.radius + s.width / 2;
        g.lineStyle(5, 0x8effd9, .96);
        g.lineBetween(s.x + Math.cos(a) * near, s.y + Math.sin(a) * near, s.x + Math.cos(a) * far, s.y + Math.sin(a) * far);
      }
      for (const r of [s.radius - s.width / 2, s.radius + s.width / 2]) this.arc(s.x, s.y, r, first, last, 3, color, .96);
      const x = s.x + Math.cos(s.gap) * s.radius, y = s.y + Math.sin(s.gap) * s.radius;
      this.label(x, y, '통과', '#b5ffe1');
    }
  }
  update(state: any, modelsAvailable = false, reduced = false) {
    const g = this.graphics;
    g.clear();
    this.labelCursor = 0;
    const m = fieldMission(state);
    const p = state.phase === 'boss' ? state.boss?.activePattern : null;
    const helio = p?.terminal && p.counter;
    this.helio?.setVisible(Boolean(helio));
    this.field.setVisible(Boolean(m));
    if (m || helio) {
      const camera = this.scene.cameras.main;
      // worldView is committed in Phaser's pre-render pass, which runs
      // after this update. Project from current scroll during rapid dashes.
      this.area.width = camera.width / camera.zoom;
      this.area.height = camera.height / camera.zoom;
      this.area.left = camera.scrollX + (camera.width - this.area.width) / 2;
      this.area.top = camera.scrollY + (camera.height - this.area.height) / 2;
    }
    if (m) {
      this.tagCursor = 0;
      const scale = Math.max(1, .70 / Math.max(.24, this.scene.cameras.main.zoom));
      const floor = this.floor.clear();
      drawMissionField(floor, state, this.area, scale, modelsAvailable, reduced,
        (x, y, text, color) => this.caption(x, y, text, color, scale, state.player));
      if (m.kind === 'relays') drawRelayMission(floor, state, scale, reduced);
      else if (m.kind === 'escort') drawArkMission(floor, state, scale, reduced);
      else drawSovereignMission(floor, state, scale, reduced);
      for (let i = this.tagCursor; i < this.tags.length; i++) this.tags[i].setVisible(false);
      for (const h of m.hazards) {
        const charge = Math.min(1, h.elapsed / h.warning);
        const blast = reduced ? 0 : Math.max(0, (h.elapsed - h.warning) / .65);
        this.shape(h.shape, charge, h.fired, 0, blast);
      }
    }
    if (helio) this.drawHelio(p, state.player, reduced);
    else if (p?.terminal) {
      for (const z of p.zones) {
        const timing = terminalZoneTime(z, p.elapsed);
        if (!timing) continue;
        this.shape(z.shape, timing.charge, timing.active, z.order, timing.progress);
        if (z.shape.kind === 'outside') {
          const next = p.zones.find((n: any) => n.order === z.order + 1)?.shape;
          if (next) {
            const angle = Math.atan2(next.y - z.shape.y, next.x - z.shape.x);
            for (const offset of [52, 88, 124]) {
              const r = z.shape.radius + offset;
              this.arrow(z.shape.x + Math.cos(angle) * r, z.shape.y + Math.sin(angle) * r, angle, 18, 0x95ddff, .94);
            }
          }
        }
      }
      if (p.railExit) {
        const { y, away, returned } = p.railExit;
        const sign = returned ? -away : away;
        if (returned) {
          g.fillStyle(0x22c5ac, .17); g.fillRect(220, y - 53, 1480, 106);
          g.lineStyle(3, 0x66ffe5, .85);
          for (const edge of [-53, 53]) for (let x = 240; x < 1680; x += 75) {
            g.lineBetween(x, y + edge, x + 44, y + edge);
          }
          this.label(890, y, '1번 통과 가능', '#8dffe7');
        }
        for (const x of [650, 1170]) for (const d of [0, 27]) {
          this.arrow(x, y + away * (returned ? 28 + d : 87 + d), sign * Math.PI / 2,
            20, returned ? 0x83ffe1 : 0xffe296, 1);
        }
      }
    }
    for(let i=this.labelCursor;i<this.labels.length;i++) this.labels[i].setVisible(false);
  }
}
