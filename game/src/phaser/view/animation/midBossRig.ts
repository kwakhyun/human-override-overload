import type Phaser from 'phaser';

// Each silhouette is aligned in its own 280-unit frame. The three authored
// outer-region plates use their original motion row and upright orientation.
export const MID_BOSS_RIGS = {
  'gate-breaker':      { body: 'walker',   scale: .88, hue: 0xff966e, rig: 'ram' },
  'glass-harrier':    { body: 'drone',    scale: .77, hue: 0xffd86e, rig: 'prism' },
  'tide-keeper':      { body: 'sniper',   scale: .97, hue: 0x64deef, rig: 'current' },
  'press-warden':     { body: 'regional', scale: .96, hue: 0xff984b, rig: 'press' },
  'thunder-manta':    { body: 'regional', scale: .93, hue: 0x8acfff, rig: 'storm' },
  'chimera-custodian':{ body: 'regional', scale: .87, hue: 0xaeef74, rig: 'claws' },
  'umbra-sentinel':   { body: 'drone',    scale: .68, hue: 0xffbd6c, rig: 'eclipse' },
  'rail-reaper':      { body: 'rifleman', scale: 1.16, hue: 0x81e8ec, rig: 'rail' },
  'crown-judge':      { body: 'walker',   scale: .86, hue: 0xee96ef, rig: 'crown' },
} as const;

type Graphics = Phaser.GameObjects.Graphics;
type Rig = typeof MID_BOSS_RIGS[keyof typeof MID_BOSS_RIGS];
const INK = 0x070b15, METAL = 0x233044, EDGE = 0x7d8c9f, WHITE = 0xfff6dd, GOLD = 0xffd275;
const TAU = 2 * Math.PI;
export function midBossRig(id: string): Rig {
  return MID_BOSS_RIGS[id as keyof typeof MID_BOSS_RIGS] ?? MID_BOSS_RIGS['gate-breaker'];
}

// Interceptors can enter from a vertical gate 490 units away. Keep both
// actors and the break gauge between the upper readout and lower controls.
export function midBossFraming(dx: number, dy: number, width: number, height: number, zoom: number, portrait: boolean) {
  const fit = Math.min(zoom, width * .86 / (Math.abs(dx) + 288), height * .66 / (Math.abs(dy) + 288));
  const z = Math.max(portrait ? .23 : .59, fit);
  const x = Math.max(-width * .32 / z, Math.min(width * .32 / z, dx * .54));
  const y = Math.max(-height * .27 / z, Math.min(height * .27 / z, dy * .54));
  return { x, y, zoom: z };
}

export function midBossPose(id: string, angle: number, life: number, duration: number, state: string) {
  const info = midBossRig(id);
  const flying = info.body === 'drone' || info.body === 'sniper';
  const remaining = Math.min(1, Math.max(0, life / Math.max(.001, duration)));
  const broken = state === 'stagger';
  return { info, rotation: flying ? angle : 0,
    flip: info.body === 'rifleman' && Math.cos(angle) < 0,
    remaining, broken, charge: state === 'windup' ? 1 - remaining : 0 };
}

function light(g: Graphics, x: number, y: number, r: number, color: number) {
  g.fillStyle(color, .15).fillCircle(x, y, r * 2);
  g.fillStyle(color, .48).fillCircle(x, y, r * 1.24);
  g.fillStyle(WHITE, .96).fillCircle(x, y, r * .58);
}

// A beveled mechanical fin with an emissive strip recessed into the spine.
function fin(g: Graphics, x: number, y: number, a: number, length: number, w: number, color: number) {
  const dx = Math.cos(a), dy = Math.sin(a);
  const px = (t: number, side = 0) => x + t * length * dx - side * w * dy;
  const py = (t: number, side = 0) => y + t * length * dy + side * w * dx;
  const line = (t: number, side: number) => g.lineTo(px(t, side), py(t, side));
  const start = (t: number, side: number) => g.beginPath().moveTo(px(t, side), py(t, side));
  start(0, 0); line(.27, -.86); line(.67, -.57); line(1, 0); line(.33, 1);
  g.closePath().fillStyle(INK).fillPath().lineStyle(4, INK).strokePath();
  start(0, 0); line(.27, -.86); line(.67, -.57); line(1, 0);
  g.fillStyle(METAL).fillPath().lineStyle(1.7, EDGE).strokePath();
  start(.26, .26); line(.48, .42); line(.94, .03); line(.42, .03);
  g.closePath().fillStyle(color, .68).fillPath();
  g.lineStyle(2.7, color, .95).lineBetween(px(.31), py(.31), px(.86), py(.86));
  g.lineStyle(1.3, WHITE, .96).lineBetween(px(.46), py(.46), px(.71), py(.71));
  start(.09, 0); line(.26, -.54); line(.34, -.39); line(.15, 0);
  g.closePath().fillStyle(EDGE, .78).fillPath();
  light(g, px(1), py(1), 2.4, color);
}

function cuff(g: Graphics, x: number, y: number, r: number, start: number, end: number, color: number) {
  g.lineStyle(12, INK, .96).beginPath().arc(x, y, r, start, end).strokePath();
  g.lineStyle(8, METAL, 1).beginPath().arc(x, y, r, start, end).strokePath();
  g.lineStyle(3.5, color, 1).beginPath().arc(x, y, r + 1, start, end).strokePath();
  g.lineStyle(1, WHITE, .82).beginPath().arc(x, y, r + 2, start, end).strokePath();
}

export function drawMidBossRig(back: Graphics, front: Graphics, pose: ReturnType<typeof midBossPose>, time: number, low: boolean) {
  const { charge, broken, info } = pose;
  const hue = broken ? 0x907e71 : info.hue;
  const open = broken ? -.35 : charge;
  const spread = 1 + open * .18;
  const glow = 1 + charge * 1.25;
  const breathe = Math.sin(time * 3) * 3;
  if (info.rig === 'eclipse') {
    back.fillStyle(0x0a0a15, .96).fillCircle(0, 0, 80);
    back.lineStyle(17, hue, .21).strokeCircle(0, 0, 87);
    back.lineStyle(3, hue).strokeCircle(0, 0, 82);
    back.lineStyle(1.3, WHITE).strokeCircle(0, 0, 85);
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + time * .31;
      cuff(back, 0, 0, 93, a, a + .54, hue);
      if (i % 2 === 0) fin(back, Math.cos(a) * 76, Math.sin(a) * 76, a + .52, 50 * spread, 14, hue);
    }
    light(front, 30, 0, 7 * glow, hue);
  }
  for (const s of [-1, 1]) {
    if (info.rig === 'prism') {
      for (let j = 0; j < 3; j++) {
        fin(back, -14 + j * 15, s * 26, s * (2.7 - j * .52 - open * .13), (105 - j * 6) * spread, 17 - j, hue);
      }
      if (!low) fin(front, 17, s * 24, s * 2.54, 50, 9, hue);
      light(front, 37, s * 8, 3 * glow, hue);
    } else if (info.rig === 'current') {
      const a = Math.PI / 2 * s;
      cuff(back, -4, 0, 88 + breathe, a - 1.14, a + 1.14, hue);
      fin(back, -28, s * 44, s * (2.84 - open * .33), 79, 19, hue);
      fin(back, -22, s * 62, s * (2.45 - open * .15), 66 * spread, 14, hue);
      light(front, 43, s * 12, 4 * glow, hue);
      if (!low) for (let j = 0; j < 3; j++) {
        const r = 69 + j * 6 + breathe;
        back.lineStyle(1.4, hue, .67).beginPath().arc(0, 0, r, a - .81, a + .81).strokePath();
      }
    } else if (info.rig === 'ram') {
      const x = s * (80 + open * 9), y = 15 - open * 13;
      fin(back, x * .64, y - 14, -Math.PI / 2 + .69 * s, 80, 27, hue);
      fin(back, x, y - 47, Math.PI / 2 - s * .15, 121, 31, hue);
      for (let j = 0; j < 3; j++) {
        const h = y + j * 13 - 16;
        front.lineStyle(9, INK).lineBetween(x, h, x + s * 25, h - 8);
        front.lineStyle(4.6, hue).lineBetween(x, h, x + s * 25, h - 8);
      }
      light(front, x, y - 27, 5 * glow, hue);
    } else if (info.rig === 'crown') {
      for (let j = 0; j < 3; j++) {
        const a = -Math.PI / 2 + s * (.57 + .48 * j + .11 * open);
        const x = s * (39 + j * 6), y = -29 + 16 * j;
        fin(back, x, y, a, (91 - j * 11) * spread, 19, hue);
      }
      fin(front, s * 14, -57, -Math.PI / 2 + s * .47, 51, 10, GOLD);
      light(front, s * 38, -22, 5 * glow, hue);
    } else if (info.rig === 'rail') {
      for (let j = 0; j < 2; j++) {
        const y = s * (38 + j * 17 + 7 * open);
        fin(back, -11, y, Math.PI - s * .18, 95 - j * 12, 14, hue);
        fin(back, -41, y, s * .026, (164 - j * 19) * spread, 14 - j * 3, hue);
        light(front, -47, y, 4 * glow, hue);
      }
    } else if (info.rig === 'press') {
      const a = s > 0 ? 0 : Math.PI;
      cuff(back, 0, 0, 98 + open * 7, a - .62, a + .62, hue);
      if (!low) for (let i = 0; i < 4; i++) {
        const phase = (time * 1.36 + i / 4) % 1;
        back.fillStyle(hue, 1 - phase).fillRect(84 * s + 4 * i, 39 - phase * 116, 3, 8);
      }
    } else if (info.rig === 'storm') {
      const x = s * 76, y = -8;
      light(front, x, y, 4.4 * glow, hue);
      back.lineStyle(3, hue, .77).beginPath().moveTo(x, y);
      for (let i = 1; i <= 7; i++) back.lineTo(x - i * s * 4 + Math.sin(time * 9 + i * 3) * 8, y + i * 11);
      back.strokePath();
    } else if (info.rig === 'claws') {
      for (let j = 0; j < 3; j++) {
        fin(back, s * 55, -12 + j * 9, -Math.PI / 2 + s * (.41 + .34 * j), (48 + breathe) * spread, 10, hue);
      }
    }
  }
  if (info.rig === 'crown') fin(front, 0, -52, -Math.PI / 2, 68 + breathe, 14, GOLD);
}
