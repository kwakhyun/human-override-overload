import type Phaser from 'phaser';
import { terminalZoneTime } from '../../swarm/terminalBossPatterns.js';

type Graphics = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };
type Disc = Point & { radius: number };
type View = { left: number; top: number; width: number; height: number };
type Label = (x: number, y: number, text: string, tint: number, scale: number) => void;
type Timing = NonNullable<ReturnType<typeof terminalZoneTime>>;
const TAU = Math.PI * 2, INK = 0x051325, IVORY = 0xfff9de, AQUA = 0x69ffda, BLUE = 0x5ceaff;
const GOLD = 0xffd069, RED = 0xff5568, ROSE = 0xff9185, LILAC = 0xe1adff, DIM = 0x9baabf;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function helioBeat(pattern: any) {
  const h = pattern.helio;
  const guarded = Boolean(h?.guardOrder && h.guardOrder === h.order && pattern.elapsed < h.guardUntil);
  const lead = h?.phase === 'warning' && !h.spent && h.remaining > 0 ? h.remaining : 0;
  const locked = h?.phase === 'warning' && (h.queued || h.committed === h.order);
  const stage = guarded ? 'guarded' : locked ? 'locked' : !lead ? 'closed' : lead <= h.perfectStart + 1e-6 ? 'perfect'
    : lead <= h.parryStart + 1e-6 ? 'ready' : 'waiting';
  return { guarded, stage, lead };
}

function arc(g: Graphics, x: number, y: number, r: number, a: number, span: number) {
  if (Math.abs(span) > .001) g.beginPath().arc(x, y, r, a, a + span, span < 0).strokePath();
}

function chevron(g: Graphics, x: number, y: number, a: number, size: number, tint: number, alpha = 1) {
  const dx = Math.cos(a) * size, dy = Math.sin(a) * size;
  const arm = () => g.beginPath().moveTo(x - dx - dy * .74, y - dy + dx * .74)
    .lineTo(x, y).lineTo(x - dx + dy * .74, y - dy - dx * .74).strokePath();
  g.lineStyle(.58 * size, INK, .72 * alpha); arm();
  g.lineStyle(.29 * size, tint, alpha); arm();
}

function shield(g: Graphics, x: number, y: number, size: number, tint: number) {
  g.fillStyle(INK, .84).fillCircle(x, y, size * 1.32);
  g.lineStyle(.18 * size, tint, 1).beginPath().moveTo(x, y - size).lineTo(x + .88 * size, y - .66 * size)
    .lineTo(x + .7 * size, y + .49 * size).lineTo(x, y + size).lineTo(x - .7 * size, y + .49 * size)
    .lineTo(x - .88 * size, y - .66 * size).closePath().strokePath();
  g.fillStyle(tint, .91).fillTriangle(x - .49 * size, y - .38 * size, x + .49 * size, y - .38 * size, x, y + .54 * size);
}

// Both the shelter and the breach pocket are holes in the eclipse. Draw
// strips above and below each disjoint disc instead of tinting safe ground.
function shadeEclipse(g: Graphics, s: Disc, c: Disc, radius: number, alpha: number) {
  g.fillStyle(0xd22d4e, alpha);
  let start = 0;
  for (const hole of [s, c]) {
    const r = hole.radius - radius;
    const { x, y } = hole;
    let a = x - r, h = 0;
    if (a > start) g.fillRect(start, 0, a - start, 1080);
    for (let i = 1; i <= 24; i++) {
      const theta = i * Math.PI / 24;
      const b = x - r * Math.cos(theta), t = r * Math.sin(theta);
      g.fillTriangle(a, 0, a, y - h, b, 0).fillTriangle(b, 0, a, y - h, b, y - t);
      g.fillTriangle(a, 1080, a, y + h, b, 1080).fillTriangle(b, 1080, a, y + h, b, y + t);
      a = b; h = t;
    }
    start = x + r;
  }
  g.fillRect(start, 0, 1920 - start, 1080);
}

function shelter(g: Graphics, z: any, next: any, timing: Timing, player: Disc, k: number, protectedBeat: boolean, label: Label) {
  const s = z.shape, c = s.pocket, { x, y } = s;
  const r = s.radius - player.radius;
  const { charge, active, progress } = timing;
  if (!protectedBeat) shadeEclipse(g, s, c, player.radius, active ? .29 : .045 + charge * .112);
  g.fillStyle(AQUA, active ? .15 : .08).fillCircle(x, y, r);
  g.lineStyle(2 * k, AQUA, .32).strokeCircle(x, y, s.radius);
  g.lineStyle(9 * k, INK, .9).strokeCircle(x, y, r);
  g.lineStyle(4 * k, AQUA, 1).strokeCircle(x, y, r);
  g.lineStyle(4 * k, IVORY, .96);
  arc(g, x, y, r - 10 * k, -Math.PI / 2, TAU * (active ? 1 - progress : charge));
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) * TAU / 8;
    const d = r + 6 * k;
    chevron(g, x + Math.cos(a) * d, y + Math.sin(a) * d, a + Math.PI, 10 * k, AQUA);
  }
  // Tall phones can show both circles at a very small scale. Keep the
  // lettering clear of the pilot instead of putting a banner at the center.
  const below = player.y < y - r * .27 && distance(s, player) < r;
  const ty = y + (below ? 1 : -1) * r * .51;
  shield(g, x - 34 * k, ty, 12 * k, AQUA);
  label(x + 11 * k, ty, '피난', AQUA, k);
  if (!next) return;
  const b = next.shape;
  if (distance(s, b) < r + 27 * k) return;
  const a = Math.atan2(b.y - y, b.x - x);
  g.lineStyle(2 * k, BLUE, .58);
  for (let i = 0; i < 8; i++) arc(g, b.x, b.y, 34 * k, i * TAU / 8, .4);
  chevron(g, b.x + Math.cos(a) * 8 * k, b.y + Math.sin(a) * 8 * k, a, 16 * k, BLUE);
  label(b.x, b.y + 52 * k, '다음 ' + next.order, BLUE, k * .88);
}

// Next-wave notches appear at the two visible ends of each incoming
// lane. Only the current volley has connecting rails or a solid fill.
function crossfire(g: Graphics, p: any, player: Disc, view: View, k: number) {
  const h = p.helio;
  if (!h) return;
  const pending = h.phase === 'rest' ? h.order : h.order + 1;
  const left = Math.max(75, view.left + view.width * .08);
  const right = Math.min(1845, view.left + view.width * .92);
  const top = Math.max(93, view.top + view.height * .23);
  const bottom = Math.min(987, view.top + view.height * .70);
  for (const z of p.zones) {
    const s = z.shape, vertical = s.x === s.x2;
    if (z.order === pending && (h.phase !== 'warning' || h.remaining < .92)) {
      if (vertical) {
        chevron(g, s.x, top, Math.PI / 2, 11 * k, GOLD, .87);
        chevron(g, s.x, bottom, -Math.PI / 2, 11 * k, GOLD, .87);
      } else {
        chevron(g, left, s.y, 0, 11 * k, GOLD, .87);
        chevron(g, right, s.y, Math.PI, 11 * k, GOLD, .87);
      }
    }
    if (z.order !== h.order || h.phase !== 'warning' || h.committed === h.order || h.queued) continue;
    const axis = vertical ? s.x : s.y, range = s.width / 2 + player.radius;
    if (Math.abs(axis - (vertical ? player.x : player.y)) > range) continue;
    // Show a lateral exit only while standing in a threatened lane.
    for (const side of [-1, 1]) {
      const to = axis + side * (range + 29);
      if (to < 90 || to > (vertical ? 1830 : 990)) continue;
      if (vertical) chevron(g, to, player.y, side > 0 ? 0 : Math.PI, 12 * k, AQUA);
      else chevron(g, player.x, to, side * Math.PI / 2, 12 * k, AQUA);
    }
  }
}

// Helios projects a 2,000-unit sweep. Stop at the deck edges so a tall
// viewport never paints a false laser in the void below the arena.
function deckEdge(x: number, y: number, dx: number, dy: number) {
  const tx = dx ? ((dx > 0 ? 1920 : 0) - x) / dx : Infinity;
  const ty = dy ? ((dy > 0 ? 1080 : 0) - y) / dy : Infinity;
  return Math.min(2000, tx, ty);
}

// A warning is a capsule with two rounded caps. Its contour shows where
// the pilot's center would be hit, including the pilot's collision radius.
function beam(g: Graphics, s: any, timing: Timing, pilot: Disc, k: number, guarded: boolean) {
  const { x, y } = s;
  const { active, charge } = timing;
  const a = Math.atan2(s.y2 - y, s.x2 - x);
  const dx = Math.cos(a), dy = Math.sin(a), r = s.width / 2 + pilot.radius;
  const length = s.sweep ? Math.min(distance(s, {x:s.x2,y:s.y2}), deckEdge(x, y, dx, dy)) : distance(s, {x:s.x2,y:s.y2});
  if (length <= 0) return;
  const x2 = s.sweep ? x + dx * length : s.x2, y2 = s.sweep ? y + dy * length : s.y2;
  const tint = guarded ? BLUE : active ? IVORY : charge > .74 ? 0xffab72 : ROSE;
  const fill = guarded ? .05 : active ? .43 : .08 + .16 * charge;
  const body = guarded ? BLUE : RED;
  g.lineStyle(2 * r, body, fill).lineBetween(x, y, x2, y2);
  for (const side of [-1, 1]) {
    const xx = side * r * dy, yy = -side * r * dx;
    const cx = side > 0 ? x2 : x, cy = side > 0 ? y2 : y, from = a - side * Math.PI / 2;
    const cap = !s.sweep || side === -1;
    if (cap) g.fillStyle(body, fill).beginPath().arc(cx, cy, r, from, from + Math.PI).closePath().fillPath();
    g.lineStyle(6 * k, INK, guarded ? .2 : .66).lineBetween(x + xx, y + yy, x2 + xx, y2 + yy);
    g.lineStyle(2.5 * k, tint, guarded ? .46 : 1).lineBetween(x + xx, y + yy, x2 + xx, y2 + yy);
    if (cap) arc(g, cx, cy, r, from, Math.PI);
  }
  if (guarded) return;
  if (active) {
    g.lineStyle(s.width * .48, 0xff7f3e, .92).lineBetween(x, y, x2, y2);
    g.lineStyle(s.width * .18, IVORY, .98).lineBetween(x, y, x2, y2);
  } else {
    g.lineStyle(2 * k, IVORY, .4 + .52 * charge);
    for (const side of [-1, 1]) {
      const shift = side * (r - 8) * (1 - charge);
      g.lineBetween(x + dy * shift, y - dx * shift, x2 + dy * shift, y2 - dx * shift);
    }
    // Hazard stripes run along the axis and never imply a safe lane.
    g.lineStyle(4 * k, tint, .44);
    for (let d = 44; d < length; d += 104 * k) {
      const px = x + dx * d, py = y + dy * d, w = r * .45;
      g.lineBetween(px - dy * w, py + dx * w, px + dy * w + dx * 22, py - dx * w + dy * 22);
    }
  }
}

export function helioSweep(s: any, progress: number, playerRadius: number) {
  return { start: s.angle + s.sweep * progress, span: s.sweep * (1 - progress),
    inner: s.inner - s.width / 2 - playerRadius };
}

function sweep(g: Graphics, s: any, t: Timing, pilot: Disc, k: number) {
  const { start, span, inner } = helioSweep(s, t.progress, pilot.radius);
  const x = s.ox, y = s.oy;
  const count = Math.ceil(Math.abs(span) * 12);
  // Project the remaining sweep, never the already-cleared part. Two
  // triangles per sector avoid thick circular-stroke artifacts in WebGL.
  g.fillStyle(RED, .055 + .052 * t.charge);
  for (let i = 0; i < count; i++) {
    const a = start + span * i / count, b = start + span * (i + 1) / count;
    const ax = Math.cos(a), ay = Math.sin(a), bx = Math.cos(b), by = Math.sin(b);
    const endA = deckEdge(x, y, ax, ay), endB = deckEdge(x, y, bx, by);
    if (endA < inner || endB < inner) continue;
    const x1 = x + inner * ax, y1 = y + inner * ay, x2 = x + endB * bx, y2 = y + endB * by;
    g.fillTriangle(x1, y1, x + endA * ax, y + endA * ay, x2, y2)
      .fillTriangle(x1, y1, x + inner * bx, y + inner * by, x2, y2);
  }
  g.lineStyle(8 * k, INK, .74); arc(g, x, y, inner, start, span);
  g.lineStyle(3 * k, AQUA, .95); arc(g, x, y, inner, start, span);
  g.lineStyle(2 * k, GOLD, .84); arc(g, x, y, inner + 137, start, span);
  const n = Math.ceil(Math.abs(span) * 2.4);
  for (let i = 1; i <= n; i++) {
    const a = start + i * span / n;
    const dx = Math.cos(a), dy = Math.sin(a);
    chevron(g, x + dx * (inner + 137), y + dy * (inner + 137), a + Math.sign(span) * Math.PI / 2, 16 * k, GOLD);
    chevron(g, x + dx * (inner - 7 * k), y + dy * (inner - 7 * k), a + Math.PI, 10 * k, AQUA);
  }
}

function pocket(g: Graphics, front: Graphics, p: any, player: Disc, k: number, label: Label) {
  const c = p.counter;
  const { x, y } = c;
  const r = c.radius - player.radius;
  const h=p.helio, next=p.pockets?.[h?.order];
  if (next && (h.phase==='active'||(h.phase==='warning' && h.remaining<=1.1))) {
    const direction=Math.sign(next.y-y);
    g.lineStyle(2*k,LILAC,.73);
    for (let i=0;i<12;i++) arc(g,next.x,next.y,r,i*TAU/12,.255);
    chevron(g,x,y+direction*100,Math.PI/2*direction,13*k,LILAC,.94);
    label(next.x,next.y,'다음 돌파',LILAC,k*.9);
  }
  const inside = distance(player, c) <= r;
  const denied = p.hit, secured = c.secured && !denied;
  const safe = (denied || secured) && p.type === 'eclipseShelter';
  const tint = secured || safe ? AQUA : denied ? DIM : LILAC;
  const hold = clamp(c.hold / c.required);
  g.fillStyle(tint, inside ? .19 : .095).fillCircle(x, y, r);
  g.lineStyle(1.8 * k, tint, .52).strokeCircle(x, y, c.radius);
  g.lineStyle(8 * k, INK, .88).strokeCircle(x, y, r);
  g.lineStyle(3.2 * k, tint, .99).strokeCircle(x, y, r);
  if (!inside) {
    if (safe) shield(g, x, y, 14 * k, AQUA);
    else if (!denied) {
      g.lineStyle(3 * k, tint, .96).strokeCircle(x, y, 12 * k);
      g.fillStyle(tint, 1).fillCircle(x, y, 4 * k);
    }
  }
  // Restrict foreground art to four short brackets, the hold and badge.
  // Sword trails may cover the floor decal but can't hide the timing.
  const size = Math.min(k, 1.85);
  for (let i = 0; i < 4; i++) {
    const a = i * TAU / 4 + Math.PI / 4;
    front.lineStyle(8 * size, INK, .86); arc(front, x, y, r, a - .22, .44);
    front.lineStyle(4 * size, tint, .99); arc(front, x, y, r, a - .22, .44);
    if (!denied && !secured) chevron(front, x + Math.cos(a) * (r + 7 * size),
      y + Math.sin(a) * (r + 7 * size), a + Math.PI, 8 * size, tint);
  }
  if (!denied && hold > 0) {
    front.lineStyle(7 * size, INK, .86); arc(front, x, y, r, -Math.PI / 2, TAU * hold);
    front.lineStyle(4 * size, secured ? AQUA : IVORY, 1); arc(front, x, y, r, -Math.PI / 2, TAU * hold);
  }
  const text = denied ? safe ? '피난만' : '돌파 불가'
    : secured ? safe && !inside ? '근접 피난' : '돌파 확보'
    : c.hold > 0 ? '유지' : inside && p.phase !== 'active' ? '돌파 대기' : '돌파 ' + c.required + '초';
  label(x - 9 * k, y - r - 31 * k, text, tint, k);
}

function guard(g: Graphics, p: any, player: Disc, k: number, reduced: boolean) {
  const h = p.helio;
  const { stage, lead, guarded } = helioBeat(p);
  const x = player.x, y = player.y + 54 * k;
  if (stage === 'locked') {
    const tint = h.perfect ? GOLD : BLUE;
    shield(g, x, y, 12 * k, tint);
    g.lineStyle(2.5 * k, tint, 1);
    arc(g, x, y, 18 * k, -Math.PI / 2, TAU * clamp(h.remaining / h.parryStart));
    return;
  }
  if (guarded) {
    const tint = h.perfect ? GOLD : BLUE;
    shield(g, x, y, 13 * k, tint);
    const wave = p.zones.find((z: any) => z.order === h.guardOrder);
    const t = wave ? clamp((p.elapsed - wave.start - wave.warning + h.perfectStart) / .6) : 1;
    if (reduced || t >= 1) return;
    g.lineStyle(4 * k, tint, .87 * (1 - t));
    for (let i = 0; i < 6; i++) arc(g, x, player.y, (39 + 76 * t) * k, i * TAU / 6, .86);
    return;
  }
  if (!lead || lead > 1.04) return;
  const width = 69 * k, left = x - width / 2;
  const tint = stage === 'perfect' ? GOLD : stage === 'ready' ? BLUE : IVORY;
  g.fillStyle(INK, .94).fillRoundedRect(left - 3 * k, y - 5 * k, width + 6 * k, 10 * k, 4 * k);
  const open = width * h.parryStart / 1.04, perfect = width * h.perfectStart / 1.04;
  // Same direction as the HUD clock, magnified over the final second.
  g.fillStyle(IVORY, .35).fillRect(left + open, y - 2 * k, width - open, 4 * k);
  g.fillStyle(BLUE, .95).fillRect(left + perfect, y - 2 * k, open - perfect, 4 * k);
  g.fillStyle(GOLD, 1).fillRect(left, y - 3 * k, perfect, 6 * k);
  const at = left + width * lead / 1.04;
  g.fillStyle(INK, .94).fillTriangle(at - 8 * k, y - 13 * k, at + 8 * k, y - 13 * k, at, y + 3 * k);
  g.fillStyle(tint, 1).fillTriangle(at - 5 * k, y - 11 * k, at + 5 * k, y - 11 * k, at, y - 2 * k);
}

export function drawHelioBattle(g: Graphics, front: Graphics, p: any, player: Disc, view: View, k: number, reduced: boolean, label: Label) {
  const { guarded } = helioBeat(p);
  for (const z of p.zones) {
    const timing = terminalZoneTime(z, p.elapsed);
    if (!timing) continue;
    const s = z.shape;
    const blocked = guarded && p.helio.guardOrder === z.order;
    if (s.kind === 'outside') {
      shelter(g, z, p.zones.find((n: any) => n.order === z.order + 1), timing, player, k, blocked, label);
    } else {
      if (s.sweep && !blocked) sweep(g, s, timing, player, k);
      beam(g, s, timing, player, k, blocked);
    }
  }
  if (p.type === 'relayCrossfire') crossfire(g, p, player, view, k);
  if (p.type === 'eclipseShelter' && p.helio?.phase === 'rest') {
    const next = p.zones.find((z: any) => z.order === p.helio.order)?.shape;
    if (next) {
      g.lineStyle(2.5 * k, BLUE, .67);
      for (let i = 0; i < 12; i++) arc(g, next.x, next.y, next.radius - player.radius, i * TAU / 12, .29);
      label(next.x, next.y - next.radius * .5, '다음 ' + p.helio.order, BLUE, k);
    }
  }
  pocket(g, front, p, player, k, label);
  guard(front, p, player, k, reduced);
}
