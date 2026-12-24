import Phaser from 'phaser';

const tau = Math.PI * 2;
const range2 = (a: any, b: any) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

// All shapes are projections of battle geometry. One shared caption keeps
// terrain legible alongside wave telegraphs and the mission's own labels.
export class TerrainInteractionView {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly caption: Phaser.GameObjects.Text;
  private scale = 1;

  constructor(private readonly scene: Phaser.Scene, worldBack: Phaser.GameObjects.Container, worldFront: Phaser.GameObjects.Container) {
    this.g = scene.add.graphics();
    worldBack.add(this.g);
    this.caption = scene.add.text(0, 0, '', {
      fontFamily: 'sans-serif', fontSize: '19px', fontStyle: 'bold', color: '#c4fbff',
      stroke: '#06131e', strokeThickness: 5, align: 'center',
    }).setOrigin(.5).setVisible(false);
    worldFront.add(this.caption);
  }

  private label(x: number, y: number, text: string, color = '#c4fbff') {
    this.caption.setPosition(x, y).setScale(this.scale).setVisible(true);
    if (this.caption.text !== text) this.caption.setText(text);
    if (this.caption.style.color !== color) this.caption.setColor(color);
  }

  private segment(x: number, y: number, r: number, from: number, span: number, color: number, alpha: number, width = 5) {
    if (span <= 0) return;
    this.g.lineStyle(width, color, alpha).beginPath().arc(x, y, r, from, from + span).strokePath();
  }

  private arrow(x: number, y: number, dx: number, dy: number, color: number, alpha: number) {
    this.g.lineStyle(5, color, alpha);
    this.g.lineBetween(x - dx + dy * .68, y - dy - dx * .68, x, y);
    this.g.lineBetween(x - dx - dy * .68, y - dy + dx * .68, x, y);
  }

  private corridor(line: any, color: number, time: number, active: boolean, conduit: boolean) {
    const { x, y, x2, y2, radius } = line;
    const g = this.g, len = Math.hypot(x2 - x, y2 - y) || 1;
    const dx = (x2 - x) / len, dy = (y2 - y) / len;
    const hx = -dy * radius, hy = dx * radius, a = Math.atan2(dy, dx);
    const alpha = active ? .82 : .4;
    g.lineStyle(radius * 2, color, active ? .11 : .06).lineBetween(x, y, x2, y2);
    g.lineStyle(3, color, alpha);
    g.lineBetween(x + hx, y + hy, x2 + hx, y2 + hy);
    g.lineBetween(x - hx, y - hy, x2 - hx, y2 - hy);
    this.segment(x, y, radius, a + Math.PI / 2, Math.PI, color, alpha, 3);
    this.segment(x2, y2, radius, a - Math.PI / 2, Math.PI, color, alpha, 3);
    if (conduit) {
      const steps = Math.max(2, Math.ceil(len / 43));
      g.lineStyle(10, color, .25).lineBetween(x, y, x2, y2);
      g.lineStyle(3, 0xf7efff, .88).beginPath().moveTo(x, y);
      for (let i = 1; i < steps; i++) {
        const p = i / steps, drift = Math.sin(i * 8.1 - time * 11) * .19;
        g.lineTo(x + (x2 - x) * p + hx * drift, y + (y2 - y) * p + hy * drift);
      }
      g.lineTo(x2, y2).strokePath();
    } else {
      for (let d = 120 + time * 54 % 134; d < len - 110; d += 134) {
        this.arrow(x + dx * d, y + dy * d, dx * 22, dy * 22, color, alpha);
      }
    }
  }

  private field(f: any, color: number, time: number, motionTime: number) {
    if (f.kind === 'conduit') {
      this.corridor(f, color, motionTime, true, true);
      return;
    }
    const { x, y, radius: r } = f, g = this.g;
    g.fillStyle(color, .105).fillCircle(x, y, r);
    g.lineStyle(3, color, .55).strokeCircle(x, y, r);
    this.segment(x, y, r - 8, -Math.PI / 2, tau * (f.until - time) / (f.until - f.born), color, .97);
    if (f.kind === 'spores') {
      g.fillStyle(color, .84).fillRect(x - 6, y - 22, 12, 44).fillRect(x - 22, y - 6, 44, 12);
    } else if (f.kind === 'data') {
      const d = 48 + Math.sin(motionTime * 4) * 7;
      this.arrow(x - d, y, 20, 0, color, .95);
      this.arrow(x + d, y, -20, 0, color, .95);
      g.lineStyle(4, color, .9).strokeRect(x - 15, y - 15, 30, 30);
    } else if (f.kind === 'heat') {
      for (let i = -1; i <= 1; i++) this.arrow(x + i * 44, y + Math.abs(i) * 12, 0, -20, color, .9);
    } else {
      for (let i = 0; i < 6; i++) {
        const dx = Math.cos(i * tau / 6), dy = Math.sin(i * tau / 6);
        g.lineStyle(4, color, .75).lineBetween(x, y, x + dx * 36, y + dy * 36);
        this.arrow(x + dx * 18, y + dy * 18, -dx * 10, -dy * 10, color, .75);
      }
    }
  }

  private mission(t: any, time: number, motionTime: number) {
    const { x, y, radius: r } = t.marker, g = this.g;
    if (t.effect === 'relay') {
      const wait = t.relayReady - time;
      for (let i = 0; i < 4; i++) {
        this.segment(x, y, r + 11, i * tau / 4 + .44, .65, t.color, wait > 0 ? .25 : .95);
      }
      if (wait > 0) this.segment(x, y, r + 11, -Math.PI / 2, tau * (1 - wait / 7), t.color, .85);
      else this.label(x, y - r - 30 * this.scale, '대시 방전');
    } else if (t.effect === 'repair') {
      g.fillStyle(t.color, .14).fillCircle(x, y, r);
      g.lineStyle(4, t.color, .84).strokeCircle(x, y, r);
      g.fillStyle(t.color, .9).fillRect(x - 5, y - 19, 10, 38).fillRect(x - 19, y - 5, 38, 10);
      this.segment(x, y, r - 10, -Math.PI / 2, tau * t.repairTime / 1.2, 0xf2ffff, 1, 8);
      this.label(x, y + r + 18 * this.scale, '후미 정비');
    } else if (t.effect === 'return') {
      this.corridor(t.marker, t.color, motionTime, t.returning, false);
    }
  }

  update(state: any, reducedMotion = false) {
    this.g.clear();
    this.caption.setVisible(false);
    const t = state.terrain?.tactics, ex = state.expedition;
    if (!t || !ex || state.phase !== 'swarm' || ex.bossRoom || ex.awaitingBossEntry) return;
    const g = this.g, p = state.player, time = state.time, motionTime = reducedMotion ? 0 : time;
    this.scale = Math.max(1, .63 / Math.max(.24, this.scene.cameras.main.zoom));
    let nearest = null, best = 590 ** 2;
    for (const f of t.fields) {
      this.field(f, t.color, time, motionTime);
      const d = range2(p, f);
      if (d < best) { nearest = f; best = d; }
    }
    if (t.marker) this.mission(t, time, motionTime);
    else if (nearest) {
      this.label(nearest.x, nearest.y - nearest.radius * .58, nearest.title, '#ecffff');
    } else {
      for (const site of state.terrain.active) {
        if (!site.maxHp) continue;
        const d = range2(p, site);
        if (d < best) { nearest = site; best = d; }
      }
      if (nearest) {
        const { x, y, radius: r } = nearest;
        for (let i = 0; i < 2; i++) this.segment(x, y, r + 9, i * Math.PI - .39, .78, t.color, .85, 4);
        this.label(x, y + r + 16 + 20 * this.scale, (ex.mission ? '축전기' : t.label) + ' 파괴', '#ffdf9c');
      }
    }
    for (const tr of t.trails) {
      const fade = (tr.until - time) / (tr.until - tr.born);
      if (tr.radius) {
        g.lineStyle(6, tr.color, fade).strokeCircle(tr.x, tr.y, tr.radius * (reducedMotion ? 1 : 1 - fade * .8));
      } else {
        g.lineStyle(11, tr.color, fade * .34).lineBetween(tr.x, tr.y, tr.x2, tr.y2);
        g.lineStyle(3, 0xeaffff, fade).lineBetween(tr.x, tr.y, tr.x2, tr.y2);
      }
    }
    if (t.cover) {
      const { x, y, nx, ny } = t.cover;
      for (let side = -1; side <= 1; side += 2) {
        this.arrow(x + side * nx * 80, y + side * ny * 80, nx * side * 20, ny * side * 20, 0x7defff, 1);
      }
      this.label(p.x, p.y - 78 * this.scale, '측면 반격');
    }
  }
}
