import type Phaser from 'phaser';

type Graphics = Phaser.GameObjects.Graphics;
const TAU = Math.PI * 2;
const cyan = 0x8bf3ff, mint = 0x84ffd0, amber = 0xffd48d, red = 0xff7a71;

function arc(g: Graphics, x: number, y: number, radius: number, start: number, length: number) {
  if (length <= 0) return;
  g.beginPath().arc(x, y, radius, start, start + length).strokePath();
}

function pad(g: Graphics, s: any, amount: number, width: number, light: number) {
  const { x, y, radius: r } = s, color = s.hit ? mint : cyan;
  g.fillStyle(color, s.hit ? .08 : .11 * light).fillCircle(x, y, r);
  g.lineStyle(5 * width, 0x061724, .58).strokeCircle(x, y, r);
  g.lineStyle(2.5 * width, color, s.hit ? .65 : .98).strokeCircle(x, y, r);
  if (s.hit) {
    g.lineStyle(4 * width, mint, .95);
    g.lineBetween(x - 13, y, x - 4, y + 9).lineBetween(x - 4, y + 9, x + 14, y - 10);
  } else {
    const d = r - 13;
    g.lineStyle(3 * width, color, .88);
    g.lineBetween(x - d, y, x - d + 10, y).lineBetween(x + d, y, x + d - 10, y);
    g.lineStyle(4 * width, 0xf0ffff, .96);
    arc(g, x, y, r - 7, -Math.PI / 2, TAU * amount);
  }
}

function arrow(g: Graphics, x: number, y: number, angle: number, size: number) {
  const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
  g.lineBetween(x - dx + dy * .65, y - dy - dx * .65, x, y);
  g.lineBetween(x - dx - dy * .65, y - dy + dx * .65, x, y);
}

// These are range drills, not damage zones. Match Helios' silhouettes and
// movement cues but reserve red and filled danger lanes for live attacks.
function shelter(g: Graphics, s: any, value: number, width: number) {
  const { x, y, radius: r } = s;
  g.fillStyle(mint, .13).fillCircle(x, y, r);
  g.lineStyle(8 * width, 0x042632, .84).strokeCircle(x, y, r);
  g.lineStyle(3.5 * width, mint, .98).strokeCircle(x, y, r);
  g.lineStyle(5 * width, 0xd4fff2, .95);
  arc(g, x, y, r - 9, -Math.PI / 2, TAU * value);
  g.lineStyle(3 * width, mint, .92);
  for (let i = 0; i < 8; i++) {
    const angle = TAU * i / 8;
    arrow(g, x + Math.cos(angle) * (r + 4), y + Math.sin(angle) * (r + 4), angle + Math.PI, 8);
  }
}

function solarGuide(g: Graphics, s: any, inner: number, width: number, time: number) {
  const { x, y, radius: r } = s;
  const heading = time * .82 - Math.PI / 3;
  const outer = r - 6, dx = Math.cos(heading), dy = Math.sin(heading);
  const x1 = x + dx * inner, y1 = y + dy * inner, x2 = x + dx * outer, y2 = y + dy * outer;
  g.lineStyle(14 * width, amber, .22).lineBetween(x1, y1, x2, y2);
  g.lineStyle(3 * width, amber, .96).lineBetween(x1, y1, x2, y2);
  const tip = heading + .84, lane = (inner + outer) / 2;
  arc(g, x, y, lane, heading, .84);
  arrow(g, x + lane * Math.cos(tip), y + lane * Math.sin(tip), tip + Math.PI / 2, 10);
}

function crossGuide(g: Graphics, n: any, horizontal: boolean, width: number) {
  const { x, y, radius: r } = n;
  // The first lane points through the gap between the two sockets. After
  // touching either one the rails turn, leaving both directions traversable.
  g.lineStyle(2.5 * width, amber, .84);
  for (const side of [-1, 1]) {
    const offset = side * r * .57;
    if (horizontal) {
      g.lineBetween(x - r * .57, y + offset, x + r * .57, y + offset);
      g.lineBetween(x - r * .48, y + offset * 1.12, x + r * .48, y + offset * 1.12);
    } else {
      g.lineBetween(x - 6, y + offset * .56, x - 6, y + side * (r - 10));
      g.lineBetween(x + 6, y + offset * .56, x + 6, y + side * (r - 10));
    }
  }
}

function forecast(g: Graphics, t: any, width: number) {
  const current = t.spots[t.stage], next = t.preview;
  const angle = Math.atan2(next.y - current.y, next.x - current.x);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const alpha = .58 + .38 * t.previewProgress;
  g.lineStyle(3 * width, amber, alpha);
  for (let i = 0; i < 12; i++) arc(g, next.x, next.y, next.radius, i * TAU / 12, .30);
  arrow(g, next.x - dx * (next.radius + 5), next.y - dy * (next.radius + 5), angle, 13);
  g.lineStyle(3 * width, 0xfff2d3, .94);
  arc(g, next.x, next.y, next.radius - 8, -Math.PI / 2, TAU * t.previewProgress);
}

function tuning(g: Graphics, target: any, width: number, time: number) {
  const t = target.tuning, { x, y, radius: r } = target;
  // A completed pad can still be followed by a forecast for the next one.
  if (t.preview) forecast(g, t, width);
  if (t.spent) return;
  if (t.armed) {
    g.lineStyle(3 * width, mint, .92);
    for (let k = 0; k < 4; k++) {
      const a = k * TAU / 4 + Math.PI / 4;
      for (let j = 0; j < 2; j++) {
        const d = r - 34 + j * 13;
        arrow(g, x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI, 10);
      }
    }
    return;
  }
  const light = 1 + .22 * Math.sin(time * 3.2);
  if (t.mode === 'rim') {
    g.lineStyle(2.5 * width, cyan, .76).strokeCircle(x, y, t.inner);
    const lane = (r + t.inner) / 2;
    g.lineStyle(3 * width, cyan, .85);
    for (let i = 0; i < 5; i++) {
      const a = time * .82 - Math.PI / 3 + (i + 1) * TAU / 6;
      arrow(g, x + lane * Math.cos(a), y + lane * Math.sin(a), a + Math.PI / 2, 13);
    }
    solarGuide(g, target, t.inner, width, time);
    g.lineStyle(4 * width, 0xf0ffff, .96);
    arc(g, x, y, t.inner + 7, -Math.PI / 2, TAU * t.value);
  } else if (t.mode === 'pair') {
    const [left, right] = t.spots;
    crossGuide(g, target, left.hit || right.hit, width);
    g.lineStyle(3 * width, cyan, .94);
    if (!right.hit) arrow(g, right.x - right.radius - 5, y, 0, 12);
    if (!left.hit) arrow(g, left.x + left.radius + 5, y, Math.PI, 12);
    pad(g, left, 0, width, light);
    pad(g, right, 0, width, light);
  } else {
    const s = t.spots[t.stage];
    if (t.pattern === 'eclipseShelter') shelter(g, s, t.value, width);
    else {
      pad(g, s, t.value, width, light);
      if (t.pattern === 'solarSweep') solarGuide(g, s, 22, width, time);
      else crossGuide(g, s, true, width);
    }
  }
}

function jammers(g: Graphics, state: any, target: any, relay: any, width: number) {
  if (!relay.jammerIds.length) return;
  const color = relay.shield > 0 ? mint : red;
  g.lineStyle(2.5 * width, color, .64);
  for (let i = 0; i < 16; i++) arc(g, target.x, target.y, relay.jamRadius, TAU * i / 16, .205);
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.spawnDelay > 0 || !relay.jammerIds.includes(enemy.id)) continue;
    const { x, y } = enemy, radius = enemy.radius + 11 * width;
    g.lineStyle(4 * width, color, .95);
    arc(g, x, y, radius, -.78, 1.56);
    arc(g, x, y, radius, Math.PI - .78, 1.56);
    const top = y - radius - 4 * width;
    g.fillStyle(0x1a0c18, .95).fillTriangle(x - 13 * width, top - 13 * width, x + 13 * width, top - 13 * width, x, top + 4 * width);
    g.fillStyle(color, 1).fillTriangle(x - 9 * width, top - 11 * width, x + 9 * width, top - 11 * width, x, top);
  }
}

// Ground pass only. The shared display owns capture progress, text and
// off-screen navigation. Do not clear the shared graphics or start tweens.
export function drawRelayMission(g: Graphics, state: any, scale: number, reduced: boolean) {
  const mission = state.expedition?.mission, mid = state.expedition?.midBoss;
  const relay = mission?.relay;
  if (!relay || state.phase !== 'swarm' || mission.complete || mission.failed || (mid?.spawned && !mid.defeated)) return;
  const target = relay.focusId === 'hub' ? mission.hub : mission.nodes.find((n: any) => n.id === relay.focusId);
  if (!target || target.complete) return;
  const width = Math.min(1.55, scale);
  tuning(g, target, width, reduced ? 0 : mission.elapsed);
  jammers(g, state, target, relay, width);
  if (relay.shield > 0) {
    g.lineStyle(4 * width, mint, .93);
    arc(g, target.x, target.y, target.radius - 15, -Math.PI / 2, TAU * relay.shield / relay.shieldMax);
  }
}
