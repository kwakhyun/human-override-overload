import test from 'node:test';
import assert from 'node:assert/strict';
import { isPhaseWave, phaseDashTrail, waveProgress, waveRadius } from '../src/phaser/view/animation/phaseAnimation.ts';
import { createSwarmState, createSwarmInput, stepSwarm } from '../src/swarm/engine.js';

test('shockwave sampling animates the supplied extent and keeps fixed-radius effects intact', () => {
  for (const maxRadius of [96, 130, 280, 370, 430, 490]) {
    const wave = { life: .8, maxLife: .8, maxRadius };
    let last = 0;
    for (let i = 0; i <= 80; i++) {
      wave.life = .8 - i / 100;
      const worldRadius = waveRadius(wave);
      assert.ok(worldRadius >= last && worldRadius <= maxRadius);
      assert.equal(waveRadius(wave, true), maxRadius);
      assert.equal(waveRadius(wave), worldRadius, 'no visual drift during pause');
      last = worldRadius;
    }
    assert.equal(last, maxRadius);
    assert.equal(waveRadius({ ...wave, radius: 73 }), 73);
  }
  assert.equal(waveProgress(1, 0), 1);
  assert.equal(waveProgress(Infinity, .5), 1);
  assert.equal(waveProgress(-1, .5), 1);
  assert.equal(waveProgress(3, .5), 0);
});

test('a resonance dash and linked sonar publish distinct, read-only visual wave samples', () => {
  const state = createSwarmState({ expedition: true, regionId: 'wrong-engine-core', random: () => .5 });
  Object.assign(state.resonance, { charge: 100, yunaLink: 2 });
  const input = createSwarmInput();
  input.dashPressed = true;
  stepSwarm(state, input, 1 / 60);
  input.dashPressed = false;
  for (let i = 0; i < 15; i++) stepSwarm(state, input, 1 / 60);
  const burst = state.shockwaves.find(wave => wave.type === 'resonanceBurst');
  const sonar = state.shockwaves.find(wave => wave.type === 'yunaPulse');
  assert.ok(burst && sonar);
  const before = structuredClone(state.shockwaves);
  assert.ok(isPhaseWave(burst.type) && isPhaseWave(sonar.type) && isPhaseWave('perfectDodge'));
  assert.equal(isPhaseWave('nova'), false);
  assert.equal(waveRadius(burst, true), 280);
  assert.equal(waveRadius(sonar, true), 430);
  assert.ok(waveRadius(burst) < 280);
  assert.ok(waveRadius(sonar) < 430);
  assert.deepEqual(state.shockwaves, before);
});

test('dash ribbons respect the active dash followed by a bounded fade', () => {
  const duration = .16;
  assert.equal(phaseDashTrail(-.1, duration), 0);
  assert.equal(phaseDashTrail(0, duration), 1);
  assert.equal(phaseDashTrail(.16, duration), 1);
  assert.equal(phaseDashTrail(.25, duration), .75);
  assert.equal(phaseDashTrail(.35, duration), 0);
  assert.equal(phaseDashTrail(40, duration), 0);
});
