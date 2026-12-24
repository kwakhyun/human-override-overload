import assert from 'node:assert/strict';
import test from 'node:test';
import { beginTerminalBossPattern, stepTerminalBossPattern } from '../src/swarm/terminalBossPatterns.js';
import { terminalShapeHits } from '../src/swarm/terminalObjectives.js';
import { pressHelioParry } from '../src/swarm/helioTiming.js';
import { drawHelioBattle, helioBeat, helioSweep } from '../src/phaser/view/HelioBattleView.ts';

function encounter(type, stage = 3) {
  const state = {
    player: { x: 730, y: 570, radius: 15 }, stats: { bossPatternsHit: 0, bossPatternsDodged: 0 },
    boss: { stage, patterns: [type], patternIndex: 0, x: 1350, y: 540, radius: 90 + stage * 20 },
  };
  beginTerminalBossPattern(state, () => {});
  return state;
}
const tick = (state, seconds, damage = false) => stepTerminalBossPattern(state, seconds, () => damage, () => {});
const portrait = { left: 40, top: -700, width: 1540, height: 2480 };
function draw(state, mobile = false) {
  const calls = [], tags = [];
  const layer = name => {
    const target = new Proxy({}, { get(_, key) {
      return (...args) => {
        assert.ok(args.every(n => typeof n === 'boolean' || Number.isFinite(n)), key + ' received invalid geometry');
        calls.push([name, key, ...args]);
        return target;
      };
    } });
    return target;
  };
  const p = state.boss.activePattern;
  const before = structuredClone(p);
  drawHelioBattle(layer('floor'), layer('front'), p, state.player, mobile ? portrait :
    { left: 0, top: 0, width: 1920, height: 1080 }, mobile ? 2.75 : 1, mobile, (x,y,text) => tags.push(text));
  assert.deepEqual(p, before);
  return { calls, tags };
}

test('eclipse shades neither safe point and marks the true inner limits at both scales', () => {
  const state = encounter('eclipseShelter'), p = state.boss.activePattern;
  const z = p.zones[0];
  for (const low of [false,true]) {
    const { calls, tags } = draw(state, low);
    assert.ok(tags.includes('피난') && tags.includes('다음 2'));
    for (const hole of [z.shape, p.counter]) {
      const r = hole.radius - state.player.radius;
      assert.ok(calls.some(([,cmd,x,y,radius]) => cmd === 'strokeCircle' && x === hole.x && y === hole.y && radius === r));
      assert.equal(terminalShapeHits(z.shape, { ...state.player, x: hole.x, y: hole.y + r }), false);
      assert.equal(terminalShapeHits(z.shape, { ...state.player, x: hole.x, y: hole.y + r + .1 }), true);
      for (const [layer,cmd,x,y,w,h] of calls) if (layer === 'floor' && cmd === 'fillRect') {
        assert.ok(hole.x < x || hole.x > x + w || hole.y < y || hole.y > y + h);
      }
    }
  }
  tick(state, z.warning + z.duration + .02);
  assert.ok(draw(state).tags.includes('다음 2'));
});

test('blue then gold, commitment, active protection and expiry follow the exact combat clock', () => {
  const state = encounter('relayCrossfire'), p = state.boss.activePattern;
  const h = p.helio;
  assert.equal(helioBeat(p).stage, 'waiting');
  tick(state, h.remaining - h.parryStart);
  assert.equal(helioBeat(p).stage, 'ready');
  tick(state, h.remaining - h.perfectStart);
  assert.equal(helioBeat(p).stage, 'perfect');
  pressHelioParry(state);
  assert.equal(helioBeat(p).stage, 'locked');
  tick(state, .01);
  assert.ok(h.spent);
  assert.equal(helioBeat(p).stage, 'locked');
  tick(state, h.remaining + .02, true);
  assert.equal(helioBeat(p).stage, 'guarded');
  assert.equal(h.guardOrder, 1);
  const { calls } = draw(state);
  assert.ok(calls.some(([layer, cmd,, tint]) => layer === 'floor' && cmd === 'lineStyle' && tint === 0x5ceaff));
  assert.ok(!calls.some(([,cmd,,tint]) => cmd === 'lineStyle' && tint === 0xff5568));
  tick(state, h.guardUntil - p.elapsed + .2);
  assert.equal(h.order, 2);
  assert.equal(helioBeat(p).stage, 'closed');
  assert.ok(draw(state, true).calls.some(([,cmd,,tint]) => cmd === 'lineStyle' && tint === 0xff5568));
});

test('true capsule widths and signed sweep endpoints remain aligned with the current and final beam', () => {
  for (const stage of [1,2,3]) {
    for (const type of ['relayCrossfire','solarSweep']) {
      const state = encounter(type, stage), p = state.boss.activePattern, z = p.zones[0];
      tick(state, z.warning + z.duration * .41);
      const { calls } = draw(state);
      for (const { shape: s } of p.zones.filter(n => n.order === 1)) {
        const full = s.width + state.player.radius * 2;
        assert.ok(calls.some(([,op,w]) => op === 'lineStyle' && w === full));
        if (!s.sweep) {
          assert.ok(calls.some(([,op,x,y,x2,y2]) => op === 'lineBetween' && x === s.x && y === s.y && x2 === s.x2 && y2 === s.y2));
          continue;
        }
        const a = helioSweep(s, .41, state.player.radius);
        assert.ok(calls.some(([,op,x,y,x2,y2]) => op === 'lineBetween' && x === s.x && y === s.y &&
          Math.abs(Math.cos(a.start - Math.atan2(y2-y,x2-x)) - 1) < 1e-6 &&
          x2 >= -.01 && x2 <= 1920.01 && y2 >= -.01 && y2 <= 1080.01));
        assert.ok(Math.abs(Math.cos(a.start - Math.atan2(s.y - s.oy, s.x - s.ox)) - 1) < 1e-8);
        assert.ok(Math.abs(a.start + a.span - s.angle - s.sweep) < 1e-8);
        assert.equal(a.inner, s.inner - full / 2);
        assert.equal(Math.sign(a.span), Math.sign(s.sweep));
      }
    }
  }
});

test('the on-field hold prompt never advertises a breach after a later hit', () => {
  const s = encounter('eclipseShelter'), p = s.boss.activePattern;
  Object.assign(s.player, { x: p.counter.x, y: p.counter.y });
  assert.ok(draw(s).tags.includes('돌파 대기'));
  tick(s, p.zones[0].warning + .1);
  assert.ok(draw(s).tags.includes('유지'));
  tick(s, .4);
  assert.ok(draw(s).tags.includes('돌파 확보'));
  Object.assign(s.player, { x: 900, y: 150 });
  assert.ok(draw(s).tags.includes('근접 피난'));
  assert.ok(!draw(s).tags.includes('돌파 확보'));
  tick(s, .05, true);
  assert.ok(p.hit);
  assert.ok(draw(s).tags.includes('피난만'));
});
