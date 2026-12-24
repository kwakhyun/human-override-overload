import type Phaser from 'phaser';

type Graphics = Phaser.GameObjects.Graphics;
const TAU = Math.PI * 2;
const INK = 0x061724;
const MINT = 0x81ffe1;
const GOLD = 0xffce73;
const RED = 0xff7973;
const ICE = 0x96eaff;
const LILAC = 0xdac0ff;

function arc(g: Graphics, x: number, y: number, r: number, start: number, sweep: number) {
  if (sweep > .001) g.beginPath().arc(x, y, r, start, start + sweep).strokePath();
}

function chevron(g: Graphics, x: number, y: number, angle: number, size: number) {
  const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
  g.beginPath().moveTo(x - dx + dy, y - dy - dx)
    .lineTo(x, y).lineTo(x - dx - dy, y - dy + dx).strokePath();
}

function shield(g: Graphics, x: number, y: number, s: number, color: number) {
  g.fillStyle(INK, .9).fillCircle(x, y, 23 * s);
  g.lineStyle(2.8 * s, color, 1).beginPath()
    .moveTo(x, y - 15 * s).lineTo(x + 13 * s, y - 10 * s).lineTo(x + 11 * s, y + 6 * s)
    .lineTo(x, y + 16 * s).lineTo(x - 11 * s, y + 6 * s).lineTo(x - 13 * s, y - 10 * s)
    .closePath().strokePath();
  g.fillStyle(color, .9).fillRect(x - 2 * s, y - 7 * s, 4 * s, 14 * s)
    .fillRect(x - 7 * s, y - 2 * s, 14 * s, 4 * s);
}

function trail(g: Graphics, a: {x:number,y:number}, b: {x:number,y:number}, t: number, k: number, color: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distance = Math.hypot(dx,dy);
  const heading = Math.atan2(dy,dx);
  for (let n = 52 + t * 115 % 48; n < distance - 102; n += 48) {
    const x = a.x + n * dx / distance, y = a.y + n * dy / distance;
    g.lineStyle(7 * k, INK, .86);
    chevron(g,x,y,heading,10*k);
    g.lineStyle(3 * k, color, .98);
    chevron(g,x,y,heading,10*k);
  }
}

function forkChoice(g: Graphics, m: any, k: number) {
  for (const pad of m.routeChoices) {
    const fast = pad.id === 'fast', color = fast ? GOLD : MINT;
    const {x, y, radius:r} = pad;
    const selected = m.vanguard.choice === pad.id;
    if (selected) {
      g.lineStyle(8*k, INK, .91).strokeCircle(x,y,r-15);
      g.lineStyle(5*k, color, 1);
      arc(g, x, y, r-15, -Math.PI/2, TAU * m.vanguard.choiceHold/.45);
    }
    // Distinct silhouettes remain readable even when the captions overlap a cast.
    const uy = y + (fast ? -1 : 1) * 87;
    g.fillStyle(INK,.88).fillCircle(x,uy,24*k);
    if (fast) {
      g.lineStyle(4*k,GOLD,.98);
      for (const d of [-4,7]) chevron(g,x+d*k,uy,0,10*k);
    } else shield(g,x,uy,k,MINT);
  }
}

// Painted into the shared mission layer, below actors and incoming fire.
// Keep the outer edge at the real radius at every zoom level.
export function drawArkMission(g: Graphics, state: any, scale: number, reduced: boolean) {
  const m = state.expedition?.mission, mid = state.expedition?.midBoss;
  if (m?.kind !== 'escort' || m.complete || m.failed || (mid?.spawned && !mid.defeated)) return;
  const v = m.vanguard, ark = m.ark;
  if (!v) return;
  const t = reduced ? 0 : m.elapsed;
  const size = Math.min(1.5, scale);
  // Show which side the volley is coming from, with two lateral exits.
  if (v.rifleAngle != null) {
    const {x,y} = state.player, a = v.rifleAngle + Math.PI;
    const r = state.player.radius + 20*size;
    for (const [color,width] of [[INK,7],[RED,3]]) {
      g.lineStyle(width*size, color, .96);
      arc(g,x,y,r,a-.5,1);
      for (const side of [-1,1]) {
        const angle = a + side*Math.PI/2;
        chevron(g,x+r*Math.cos(angle),y+r*Math.sin(angle),angle,7*size);
      }
    }
  }
  if (!m.route && m.checkpoint === 1) forkChoice(g,m,size);
  if (v.preview) {
    const { x, y, radius, progress } = v.preview;
    g.lineStyle(3.5 * size, LILAC, .92);
    for (let i = 0; i < 12; i++) arc(g,x,y,radius,i*TAU/12,.26);
    g.lineStyle(3 * size, LILAC, .77);
    arc(g,x,y,radius-8,-Math.PI/2,TAU*progress);
    shield(g,x,y,size*.72,LILAC);
  }
  if (v.linkTime > 0 && !v.holding && !v.regroup) trail(g,state.player,v,t,size,MINT);
  if (ark.moving) {
    const length = (v.boost ? 132 : 52) + 8 * Math.sin(t * 14);
    const color = v.boost ? GOLD : ICE;
    for (const side of [-1, 1]) {
      const x = ark.x - 94, y = ark.y + side * 25;
      g.fillStyle(color, .2).fillTriangle(x, y - 11, x, y + 11, x - length, y);
      g.lineStyle(3 * size, color, .67).lineBetween(x, y, x - length * .74, y);
      g.lineStyle(2 * size, 0xffffff, .8).lineBetween(x, y, x - length * .34, y);
    }
  }
  if (v.blockers) {
    // Mark only enemies that actually stop propulsion, not the whole swarm.
    for (const enemy of state.enemies) {
      if (enemy.dead || enemy.spawnDelay > 0) continue;
      const dx = enemy.x - ark.x, dy = enemy.y - ark.y;
      if (dx * dx + dy * dy >= 195 ** 2) continue;
      const a = Math.atan2(dy, dx);
      const r = Math.max(45, enemy.radius + 18);
      g.lineStyle(7 * size, INK, .8);
      arc(g, enemy.x, enemy.y, r, a + Math.PI - .68, 1.36);
      g.lineStyle(3 * size, RED, .95);
      arc(g, enemy.x, enemy.y, r, a + Math.PI - .68, 1.36);
      chevron(g, enemy.x - Math.cos(a) * (r + 12), enemy.y - Math.sin(a) * (r + 12), a + Math.PI, 10);
    }
  }
  if (v.shield) {
    g.lineStyle(5 * size, ICE, .58);
    for (let i = 0; i < 6; i++) arc(g, ark.x, ark.y, 118, i * TAU / 6 + .08, TAU / 6 - .16);
    shield(g, ark.x, ark.y + 104, size, ICE);
  }
  if (v.active) {
    const { x, y, radius, angle, incoming, holding } = v;
    const precise = m.route === 'fast' && incoming && incoming.warning - incoming.elapsed <= .52 + 1e-8;
    const color = precise ? GOLD : holding || v.linkTime > 0 ? MINT : incoming ? LILAC : ICE;
    const urgency = incoming ? .5 + .5 * Math.sin(t * 12) : 0;
    if (incoming || v.linkTime > 0) {
      const ratio = incoming ? 1 - incoming.elapsed / incoming.warning : v.linkTime / 4;
      const edge = radius + 13;
      g.lineStyle(7*size,INK,.8).strokeCircle(x,y,edge);
      if (m.route === 'fast' && incoming) {
        // The last gold slice lasts exactly as long as the precise dash window.
        g.lineStyle(5*size,GOLD,1);
        arc(g,x,y,edge,-Math.PI/2,TAU*Math.min(ratio,.52/incoming.warning));
        const p = TAU*.52/incoming.warning;
        g.lineStyle(4*size,LILAC,1);
        arc(g,x,y,edge,p-Math.PI/2,TAU*ratio-p);
      } else {
        g.lineStyle(4*size,color,.95);
        arc(g,x,y,edge,-Math.PI/2,TAU*ratio);
      }
    }
    g.fillStyle(color, (holding ? .13 : .055) + urgency * .07).fillCircle(x, y, radius);
    g.lineStyle(6 * size, INK, .63).strokeCircle(x, y, radius);
    g.lineStyle(2 * size, color, .82).strokeCircle(x, y, radius);
    g.lineStyle(4.5 * size, color, .9);
    for (let i = 0; i < 4; i++) {
      const a = angle + i * TAU / 4;
      arc(g, x, y, radius, a - .22, .44);
    }
    const anchor = radius - 13;
    if (v.linkHold > 0 || v.charge > 0) {
      g.lineStyle(7 * size, MINT, 1);
      arc(g, x, y, anchor, -Math.PI / 2, TAU * (v.linkHold > 0 ? v.linkHold / .4 : v.charge));
    }
    if (!holding) shield(g, x, y, size, color);
    // The two arrowheads point along the next leg, never toward the shell.
    for (const offset of [37, 53]) {
      const d = offset + Math.sin(t * 5) * 3;
      g.lineStyle(3.2 * size, color, .96);
      chevron(g, x + Math.cos(angle) * d, y + Math.sin(angle) * d, angle, 9 * size);
    }
  }
  if (v.linkBurst > 0) {
    const phase = v.linkBurst / .62;
    g.lineStyle(4*size,MINT,.9*phase).strokeCircle(ark.x,ark.y,reduced ? 118 : 105 + 93*(1-phase));
    if (!reduced) for (let i=0;i<6;i++) {
      g.lineStyle(5*size,ICE,phase);
      arc(g, ark.x, ark.y, 110+phase*60, i*TAU/6+phase*.4, .45);
    }
  }
  if (v.burst) {
    const { x, y, startX, startY, kind, life } = v.burst;
    const opacity = Math.min(1, life / .52);
    const color = v.burst.precise ? GOLD : kind === 'shield' ? ICE : MINT;
    if (!reduced) {
      g.lineStyle(10 * size, color, opacity * .26).lineBetween(startX, startY, x, y);
      g.lineStyle(2.6 * size, 0xf0fff9, opacity).lineBetween(startX, startY, x, y);
    }
    g.lineStyle(4 * size, color, opacity).strokeCircle(x, y, reduced ? 43 : 18 + 105 * (1 - opacity));
    g.lineStyle(5 * size, color, opacity).beginPath().moveTo(x - 15, y)
      .lineTo(x - 4, y + 11).lineTo(x + 17, y - 13).strokePath();
  }
}
