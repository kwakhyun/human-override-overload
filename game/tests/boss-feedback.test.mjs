import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BossImpactSampler, bossSignalRadius, counterDial, frameDuel, dangerArcs, impactTint, impactWeight, portraitOverscan,
} from '../src/phaser/view/animation/bossFeedback.ts';
import { isRingGap } from '../src/swarm/bossChoreography.js';
import { bossCue, planRage, rageAngles } from '../src/swarm/bossTiming.js';
import { resolveEventSound } from '../src/ui/combat/combatPresentation.js';

const TAU = Math.PI * 2;

test('contact warning counts down the release grace, never the unrelated attack timer', () => {
  const boss = { active: true, x: 0, y: 0, radius: 100, contactCooldown: .32,
    activePattern: { type: 'radial', phase: 'active', life: 1.2, maxLife: 2 } };
  const player = { x: 106, y: 0, radius: 12 };
  const cue = bossCue(boss, player);
  assert.equal(cue.phase, 'contact');
  assert.equal(cue.life, .32);
  assert.equal(bossCue({ ...boss, contactCooldown: 0 }, player).duration, 0);
  assert.equal(bossCue(boss, { ...player, mainWeaponId: 'beam-sword' }).phase, 'active');
  boss.activePattern.type = 'charge';
  assert.equal(bossCue(boss, player).phase, 'active');
});
const covered = (angle, arcs) => arcs.some(({ start, end }) =>
  ((angle - start) % TAU + TAU) % TAU < end - start);

test('the character dial and HUD agree on both sides of the parry and perfect boundaries', () => {
  const boss = { active: true, x: 20, y: 20, stage: 3, rageVolley: 2 };
  const player = { x: -30, y: 130 };
  for (const key of ['parryWindow', 'rageWarning']) {
    const timer = key === 'parryWindow' ? { duration: .8 } : planRage(boss, player);
    for (const life of [.77, .521, .52, .24000001, .24, .01]) {
      timer.life = life;
      const dial = counterDial(timer);
      const hud = bossCue({ ...boss, [key]: timer }, player);
      assert.equal(dial.phase, { parry: 'open', warning: 'waiting', perfect: 'perfect' }[hud.phase]);
      assert.ok(dial.perfect <= dial.open && dial.open <= 1);
    }
    assert.equal(counterDial({ ...timer, life: 0 }).phase, 'closed');
  }
});

test('stroked rings preserve the exact one or two safe corridors across the angle seam', () => {
  for (const gapCount of [1, 2]) {
    for (const gapAngle of [-Math.PI, -2.4, -.05, 0, Math.PI, 4.1]) {
      const geo = { centerX: 0, centerY: 0, gapAngle, gapHalfAngle: .34, gapCount };
      const arcs = dangerArcs(gapAngle, geo.gapHalfAngle, gapCount);
      assert.equal(arcs.length, gapCount);
      for (let i = 0; i < 720; i++) {
        const a = TAU * i / 720;
        assert.equal(covered(a, arcs), !isRingGap(geo, Math.cos(a), Math.sin(a)));
      }
    }
  }
});

test('every advertised rage shot falls outside the escape sector', () => {
  for (const stage of [2, 3]) {
    const w = planRage({ x: 150, y: 90, stage, rageVolley: 1 }, { x: -50, y: -9 });
    const arcs = dangerArcs(w.gapAngle, w.gapWidth, 1);
    for (const shot of rageAngles(w)) assert.ok(covered(shot, arcs));
  }
});

test('burst damage produces bounded, directed hits with no additional impulse during pause', () => {
  const sampler = new BossImpactSampler();
  const first = sampler.sample(8, 4, 1000, false, Math.PI);
  assert.ok(first.struck && first.x < 0 && Math.abs(first.y) < 1e-5);
  assert.equal(sampler.sample(8, 0, 1000, false, 0).x, first.x);
  assert.ok(!sampler.sample(8.01, 9, 1000, false, 0).struck);
  const second = sampler.sample(8.06, 8, 1000, false, 0);
  assert.ok(second.struck && second.x > 0 && second.force > first.force);
  const final = sampler.sample(9, 0, 1000, false, 0);
  assert.equal(Math.abs(final.x), 0);
  assert.equal(final.flash, 0);
  assert.ok(impactWeight(3, 2000, true) > impactWeight(3, 2000, false));
  assert.equal(impactWeight(0, 500, true), 0);
  assert.equal(impactWeight(4000, 500, true), 1);
  assert.equal(impactTint(0, false, true), 0);
  assert.notEqual(impactTint(1, false, true), impactTint(1, true, false));
});

test('short and tall phones center the full boss floor and retain readable markers', () => {
  for (const [height, zoom] of [[568, .24], [844, .28], [936, .48]]) {
    const top = -portraitOverscan(height, zoom, 1080);
    assert.ok(Math.abs((540 - top) * zoom - height / 2) < 1e-5);
    assert.ok(bossSignalRadius(64, zoom, 34) * zoom >= 33.99);
    assert.ok(bossSignalRadius(57, zoom, 32) * zoom >= 31.99);
  }
  assert.equal(portraitOverscan(390, .78, 1080), 0);
});

test('the desktop lens clears both HUD rows at opposite corners and preserves the normal view', () => {
  const center = { x:960, y:540 };
  for (const zoom of [.68, .78, .98]) {
    assert.deepEqual(frameDuel(center, zoom, 1280, 720, {x:820,y:540}, {x:1390,y:540}), {...center, zoom});
    for (const y of [75, 1005]) {
      const player = { x:80, y }, boss = { x:1730, y:1080-y };
      const bombs = [{ x:1380, y:123 }, { x: 500, y:940 }];
      const frame = frameDuel(center, zoom, 1280, 720, player, boss, bombs);
      for (const point of [player, boss, ...bombs]) {
        const sx = .5 + (point.x - frame.x) * frame.zoom / 1280;
        const sy = .5 + (point.y - frame.y) * frame.zoom / 720;
        assert.ok(sx >= .069 && sx <= .931 && sy >= .219 && sy <= .761);
      }
    }
  }
});

test('existing audio cues distinguish preparation, firing, ordinary and perfect counters', () => {
  assert.equal(resolveEventSound({ type: 'bossRageWarning' }), 'bossTelegraph');
  assert.equal(resolveEventSound({ type: 'bossRageBurst' }), 'enemyShot');
  for (const type of ['bossRageCounter', 'bossParrySuccess']) {
    assert.equal(resolveEventSound({ type, perfect: false }), 'core');
    assert.equal(resolveEventSound({ type, perfect: true }), 'counter');
  }
  const sounds = { charge: 'bossBreak', bombs: 'explosion', radial: 'enemyShot', rings: 'emp', depthCollapse: 'emp' };
  for (const [pattern, expected] of Object.entries(sounds)) {
    assert.equal(resolveEventSound({ type: 'bossPatternFire', pattern }), expected);
  }
});
