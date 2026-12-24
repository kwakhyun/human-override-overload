import type Phaser from 'phaser';

type Graphics = Phaser.GameObjects.Graphics;
type Socket = { x: number; y: number; radius: number; kind: 'vault' | 'carry' | 'sync'; open: boolean; done: boolean;
  life: number; duration: number; hold: number; required: number };
const TAU = Math.PI * 2, INK = 0x061827, MINT = 0x67ffcc, CYAN = 0x52dde9, WHITE = 0xf5ffff, VIOLET = 0xc395ff;
const clamp = (v: number) => Math.max(0, Math.min(v, 1));

function arc(g: Graphics, x: number, y: number, r: number, a: number, span: number) {
  if (span > .001) g.beginPath().arc(x, y, r, a, a + span).strokePath();
}

function crystal(g: Graphics, x: number, y: number, r: number, tint: number) {
  g.fillStyle(INK, .88).fillCircle(x, y, r * 1.2);
  g.fillStyle(tint, .9).fillTriangle(x, y - r, x - .71 * r, y, x, y + r);
  g.fillStyle(WHITE, .96).fillTriangle(x, y - r, x + .71 * r, y, x, y + r);
  g.fillStyle(VIOLET, .84).fillTriangle(x - .71 * r, y, x + .71 * r, y, x, y + r);
}

export function socketCue(socket: Socket) {
  const sync = socket.kind === 'sync';
  if (!socket.done && sync && socket.life <= 0) return;
  // The collapsing ring meets the exact boundary when the counter opens.
  // Openness still comes from simulation, even on a long frame.
  const timeToOpen = sync ? clamp((socket.life - 1.1) / (socket.duration - 1.1)) : 0;
  return {
    rim: socket.radius + (socket.open ? 0 : 45 * timeToOpen),
    color: socket.done || socket.open ? MINT : CYAN,
    progress: socket.done ? 1 : socket.required > 0 ? clamp(socket.hold / socket.required)
      : sync && socket.open ? clamp(socket.life / 1.1) : 0,
  };
}

function contact(g: Graphics, s: Socket, k: number, clock: number) {
  const cue = socketCue(s);
  if (!cue) return;
  const { x, y, radius: r } = s;
  if (s.done) {
    g.lineStyle(3 * k, MINT, .46).strokeCircle(x, y, r);
    g.lineStyle(9 * k, INK, .84).beginPath().moveTo(x - 14, y).lineTo(x - 4, y + 11).lineTo(x + 18, y - 12).strokePath();
    g.lineStyle(4 * k, MINT, .95).beginPath().moveTo(x - 14, y).lineTo(x - 4, y + 11).lineTo(x + 18, y - 12).strokePath();
    return;
  }
  g.fillStyle(cue.color, s.open ? .16 : .058).fillCircle(x, y, r);
  g.lineStyle(8 * k, INK, .79).strokeCircle(x, y, r);
  g.lineStyle((s.open ? 3.5 : 2.2) * k, cue.color, s.open ? 1 : .81).strokeCircle(x, y, r);
  if (!s.open) {
    g.lineStyle(3.7 * k, WHITE, .89);
    for (let i = 0; i < 8; i++) arc(g, x, y, cue.rim, i * TAU / 8 + .07, .59);
  } else {
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + Math.PI / 4;
      const dx = Math.cos(a), dy = Math.sin(a);
      const d = r + (5 + 2 * Math.sin(clock * 6)) * k;
      const u = x + d * dx, v = y + d * dy;
      g.fillStyle(MINT, .96).fillTriangle(u, v, u + 8 * k * (dx - dy), v + 8 * k * (dy + dx),
        u + 8 * k * (dx + dy), v + 8 * k * (dy - dx));
    }
  }
  g.lineStyle(4.1 * k, WHITE, 1);
  arc(g, x, y, r - 8 * k, -Math.PI / 2, TAU * cue.progress);
  if (s.kind === 'sync') {
    for (const side of [-1, 1]) {
      const arm = 18 * k;
      g.lineStyle(3 * k, WHITE, .95).beginPath().moveTo(x - arm, y + side * arm * .76)
        .lineTo(x, y + side * arm * .21).lineTo(x + arm, y + side * arm * .76).strokePath();
    }
  } else crystal(g, x, y, (s.kind === 'carry' ? 17 : 13) * k, cue.color);
}

export function drawSovereignMission(g: Graphics, state: any, scale: number, reduced: boolean) {
  const m = state.expedition.mission, ops = m.keyOps;
  if (!ops) return;
  const k = Math.min(scale, 1.55), clock = reduced ? 0 : m.elapsed;
  if (ops.phase === 'sync') {
    // Each quarter of the 16-second upload has one tactical opportunity.
    const { x, y, radius } = m.hub;
    for (let i = 0; i < 4; i++) {
      const a = (i - 1) * TAU / 4;
      const tint = i === ops.beat - 1 ? MINT : i < ops.beat ? WHITE : VIOLET;
      const dx = Math.cos(a), dy = Math.sin(a);
      g.fillStyle(tint, .91).fillCircle(x + dx * (radius - 6 * scale), y + dy * (radius - 6 * scale), 4 * k);
    }
  } else if (m.carrying) {
    const { x, y } = state.player;
    const offset = Math.max(64, 42 * k);
    const lift = Math.sin(clock * 4) * 3;
    // A carried key floats over the pilot, leaving the feet and gun clear.
    crystal(g, x, y - offset + lift, 13 * k, 0xf2b6ff);
    for (const sign of [-1, 1]) {
      const u = x + sign * 22 * k, v = y - offset + lift;
      g.lineStyle(2.5 * k, VIOLET, .95).beginPath().moveTo(u, v + 7 * k)
        .lineTo(u + sign * 12 * k, v - 6 * k).lineTo(u, v - 3 * k).strokePath();
    }
  }
  if (ops.socket) contact(g, ops.socket, k, clock);
  if (!ops.flash) return;
  const { x, y, radius, life, duration, kind } = ops.flash;
  const alpha = clamp(life / duration);
  const reach = kind === 'sync' ? 255 : 78;
  const r = radius + (reduced ? 6 : reach * (1 - alpha * alpha));
  g.lineStyle(7 * k, MINT, .59 * alpha).strokeCircle(x, y, r);
  if (reduced) return;
  g.lineStyle(2 * k, WHITE, alpha).strokeCircle(x, y, r + 9);
  for (let i = 0; i < 12; i++) {
    const dx = Math.cos(i * TAU / 12), dy = Math.sin(i * TAU / 12);
    const d = r * (i % 2 ? 1.14 : .93);
    const u = x + dx * d, v = y + dy * d;
    g.fillStyle(i % 2 ? WHITE : MINT, alpha).fillTriangle(u + 16 * dx, v + 16 * dy, u + 4 * dy, v - 4 * dx, u - 4 * dy, v + 4 * dx);
  }
}
