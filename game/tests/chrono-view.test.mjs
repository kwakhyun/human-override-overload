import test from 'node:test';
import assert from 'node:assert/strict';
import { beginTerminalBossPattern, stepTerminalBossPattern, terminalZoneTime } from '../src/swarm/terminalBossPatterns.js';
import { terminalShapeHits } from '../src/swarm/terminalObjectives.js';
import { pressChronoParry } from '../src/swarm/chronoTiming.js';
import { drawChronoBattle, chronoBeat, chronoRim } from '../src/phaser/view/ChronoBattleView.ts';

function encounter(type, stage = 3) {
  const state = {
    player: { x: 655, y: 540, radius: 15, stunTimer: 0 },
    boss: { x: 1360, y: 540, radius: 130, patterns: [type], stage, patternIndex: 0 },
    stats: { bossPatternsHit: 0, bossPatternsDodged: 0 },
  };
  beginTerminalBossPattern(state, () => {});
  const p = state.boss.activePattern;
  function until(target) {
    while (p.elapsed < target - 1e-8) {
      stepTerminalBossPattern(state, Math.min(1/60, target - p.elapsed), () => true, () => {});
    }
  }
  return { p, h: p.chrono, state, player: state.player, until };
}

function draw({ p, player }, mobile = false) {
  const calls = [], labels = [];
  function layer(name) {
    const pen = new Proxy({}, { get: (_, op) => (...args) => {
      assert.ok(args.every(Number.isFinite), op + ' should have finite screen coordinates');
      calls.push([name, op, ...args]);
      return pen;
    } });
    return pen;
  }
  const copy = structuredClone(p);
  drawChronoBattle(layer('floor'), layer('front'), p, player,
    mobile ? { left: 120, top: -700, width: 1320, height: 2450 } : { left: 0, top: 0, width: 1920, height: 1080 },
    mobile ? 2.75 : 1, mobile, (x,y,text) => labels.push(text));
  assert.deepEqual(p, copy);
  const dial = calls.some(([layer,op]) => layer === 'front' && op === 'fillTriangle');
  return { calls, labels, dial };
}

test('rail outlines include hull radius and never mark the opening lane safe while it can still hit', () => {
  for (const stage of [1,2,3]) {
    const duel = encounter('railBarrage', stage);
    const { p, h, player, until } = duel;
    const z = p.zones[0], s = z.shape, r = s.width/2 + player.radius;
    player.y = s.y + p.railExit.away * 123;
    until(z.warning + z.duration - .001);
    for (const mobile of [true, false]) {
      const { labels, calls } = draw(duel, mobile);
      assert.ok(labels.includes('1번') && !labels.includes('1번 복귀'));
      assert.ok(calls.some(([,op,w]) => op === 'lineStyle' && w === r*2));
      for (const sign of [-1,1]) {
        const y = s.y + r * sign;
        assert.ok(calls.some(([layer,op,x,y1,x2,y2]) => layer === 'front' && op === 'lineBetween' &&
          x === s.x && x2 === s.x2 && y1 === y && y2 === y));
        assert.ok(terminalShapeHits(s, {...player,y}));
        assert.ok(!terminalShapeHits(s, {...player,y:y + sign*.01}));
      }
    }
    until(z.warning + z.duration + .001);
    const { labels, calls } = draw(duel);
    assert.ok(labels.includes('1번 복귀'));
    assert.ok(calls.some(([,op,,y,,height]) => op === 'fillRect' && y === s.y-h.railTolerance && height === 2*h.railTolerance));
    player.y = s.y;
    until(p.elapsed + h.required + .01);
    assert.ok(draw(duel).labels.includes('복귀 완료'));
  }
});

test('the parry cue is local to a threat and never reopens for a later shot after a commitment', () => {
  const duel = encounter('railBarrage');
  const { state, h, player, p, until } = duel;
  const z = p.zones[0];
  until(z.warning - h.parryStart);
  assert.equal(chronoBeat(h), 'ready');
  assert.ok(draw(duel).dial);
  player.y += 121;
  until(p.elapsed + .04);
  assert.equal(chronoBeat(h), 'closed');
  assert.ok(!draw(duel).dial);
  player.y = z.shape.y;
  until(z.warning - h.perfectStart);
  assert.equal(chronoBeat(h), 'perfect');
  pressChronoParry(state);
  assert.equal(chronoBeat(h), 'locked');
  until(z.warning + .04);
  assert.ok(draw(duel).labels.includes('반사'));
  player.y = p.zones[1].shape.y;
  until(p.zones[1].start + p.zones[1].warning - .18);
  assert.equal(h.threatened, true);
  assert.equal(chronoBeat(h), 'closed');
  assert.equal(draw(duel).dial, false);
});

test('successive echoes overlap without obscuring the forecast, then expose only the cleared recovery point', () => {
  const duel = encounter('wakeMines');
  const { p, h, player, until } = duel;
  player.y -= 205;
  until(h.release - .03);
  for (const mobile of [true, false]) {
    const { labels, calls } = draw(duel, mobile);
    assert.ok(labels.includes('1') && labels.includes('2') && labels.includes('폭발 후 회수'));
    assert.ok(!labels.includes(h.plannedGoal.label));
    for (const z of p.zones) {
      assert.ok(terminalZoneTime(z, p.elapsed).active);
      const s = z.shape;
      assert.ok(calls.some(([layer,op,x,y,r]) => layer === 'front' && op === 'strokeCircle' &&
        x === s.x && y === s.y && r === s.radius+player.radius));
    }
  }
  until(h.release + .03);
  const { labels, calls } = draw(duel);
  assert.ok(!labels.includes('1') && labels.includes('2') && labels.includes(h.goal.label));
  assert.ok(calls.some(([layer,op,x,y,r]) => layer === 'front' && op === 'strokeCircle' &&
    x === h.goal.x && y === h.goal.y && r === h.goal.radius-player.radius));
});

test('crossing a gap keeps it highlighted until the whole hull has cleared the trailing rim', () => {
  const duel = encounter('gravityWake');
  const { h, until } = duel;
  const contact = h.remaining;
  until(contact + .02);
  assert.equal(h.order, 2);
  assert.ok(draw(duel).labels.includes('통과 중'));
  assert.ok(!draw(duel).labels.includes('2차 틈'));
  until(contact + .43);
  assert.ok(draw(duel).labels.includes('2차 틈'));
  assert.equal(h.passes, 1);
});

test('overlapping waves keep the live rim and the next contact gap in separate layers', () => {
  for (const stage of [1,2,3]) {
    const duel = encounter('gravityWake', stage);
    const { p, h, player, until } = duel;
    const second = p.zones[1];
    until(second.start + second.warning + .05);
    assert.equal(h.order, 2);
    const { calls, labels } = draw(duel, true);
    assert.ok(labels.includes('2차 틈') && !labels.includes('1차 틈'));
    for (const {shape:s} of p.zones.slice(0,2)) {
      const ring = chronoRim(s, player.radius);
      for (const edge of [ring.inner,ring.outer]) {
        assert.ok(calls.some(([,op,x,y,r,a,b]) => op === 'arc' && x === s.x && y === s.y && r === edge &&
          Math.abs(ring.start-a)<1e-7 && Math.abs(b-a-ring.span)<1e-7));
      }
      for (const sign of [-1,1]) {
        const a = s.gap + sign*s.gapWidth;
        const at = amount => ({ radius:player.radius,
          x:s.x + Math.cos(a)*s.radius + Math.sin(a)*sign*amount,
          y:s.y + Math.sin(a)*s.radius - Math.cos(a)*sign*amount });
        assert.equal(terminalShapeHits(s, at(player.radius-.001)), true);
        assert.equal(terminalShapeHits(s, at(player.radius+.001)), false);
      }
    }
  }
});
