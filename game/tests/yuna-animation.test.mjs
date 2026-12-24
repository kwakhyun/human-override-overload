import test from 'node:test';
import assert from 'node:assert/strict';
import { YUNA_ATLAS, YUNA_ACTION, YUNA_CAST_TIME, isSonarWave, yunaPose, yunaMuzzle } from '../src/phaser/view/animation/yunaAnimation.ts';

const actor = Object.freeze({ angle: 0, vx: 0, vy: 0, dashTimer: 0, dashDuration: .16, stunTimer: 0, hitFlash: 0 });
const pose = (props = {}, now = 1, shot = -1, cast = -1, left = false, reduced = false) =>
  yunaPose({ ...actor, ...props }, now, shot, cast, left, reduced);

test('the rescue operative samples all six action strips in authored frame order', () => {
  const sample = [
    i => pose({}, (i + .1) / 4.5),
    i => pose({ vx: 19 }, (i + .1) / 12),
    i => pose({}, 1 + (i + .1) * .19 / 4, 1),
    i => pose({}, 1 + (i + .1) * YUNA_CAST_TIME / 4, -1, 1),
    i => pose({ angle: -Math.PI / 2 }, 1 + (i + .1) * .19 / 4, 1),
    i => pose({ angle: Math.PI / 2 }, 1 + (i + .1) * .19 / 4, 1),
  ];
  assert.equal(sample.length, YUNA_ATLAS.rows);
  for (const [row, action] of sample.entries()) {
    for (let column = 0; column < YUNA_ATLAS.columns; column++) {
      const actual = action(column);
      assert.deepEqual([actual.row, actual.column], [row, column]);
      const muzzle = yunaMuzzle(actual, 128);
      assert.ok(Math.hypot(muzzle.x, muzzle.y) < 64);
    }
  }
});

test('a shot follows the painted barrel when flipped, scaled or aimed straight up', () => {
  const right = pose({}, 1, 1, -1, false, true);
  const left = pose({ angle: Math.PI }, 1, 1, -1, false, true);
  assert.equal(yunaMuzzle(right, 128).x, 49);
  assert.equal(yunaMuzzle(left, 96).x, -49 * .75);
  assert.equal(yunaMuzzle(left, 96).y, -.75);
  const vertical = pose({ angle: -Math.PI / 2 + .03 }, 1.26, 1, -1, true);
  assert.equal(vertical.flipX, true, 'vertical aim retains the last horizontal facing');
  assert.equal(vertical.row, YUNA_ACTION.up, 'the aim remains raised between automatic shots');
  assert.ok(yunaMuzzle(vertical, 128).y < -32);
});

test('dash, tag, casting, movement, stun and reduced motion preserve pose priority', () => {
  assert.equal(pose({ vx: 80 }, 1, 1).row, YUNA_ACTION.run);
  assert.equal(pose({ vx: 80 }, 1, 1, 1).row, YUNA_ACTION.cast);
  const dash = pose({ vx: -500, dashTimer: .06 }, 1, 1, 1);
  assert.deepEqual([dash.row, dash.column, dash.flipX], [YUNA_ACTION.run, 2, true]);
  assert.equal(pose({ stunTimer: .4, dashTimer: .12 }, 1, 1, 1).row, YUNA_ACTION.idle);
  assert.equal(pose({ dead: true }, 1, 1, 1).row, YUNA_ACTION.idle);
  assert.ok(pose({}, 1, 1).recoil > 0);
  assert.equal(pose({}, 1, 1, -1, false, true).recoil, 0);
  assert.equal(pose({}, 10.4, -1, -1, false, true).column, 0);
  assert.equal(pose({}, 1 + YUNA_CAST_TIME + .01, -1, 1).cast, false);
});

test('sonar fields own their wave rendering without stealing the party resonance echo', () => {
  for (const type of ['sonarBeacon', 'rescueBuoy', 'tidalTow', 'whaleSong', 'tidalEcho']) assert.equal(isSonarWave(type), true);
  for (const type of ['yunaPulse', 'characterTag', 'perfectDodge', 'resonanceBurst', undefined]) assert.equal(isSonarWave(type), false);
});
