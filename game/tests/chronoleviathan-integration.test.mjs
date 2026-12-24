import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearPressedInput, createSwarmState, drainSwarmEvents, enterBossRoom, stepSwarm,
} from '../src/swarm/engine.js';
import { launchFor, newPilot, selectReward, steer } from '../scripts/balance-pilot.mjs';

// A coarse input sample used to send the beam sword down the fast branch even
// when the pilot selected maintenance. Check the actual course at the gate.
const sorties = [
  { hero: 'vesper', fast: true, delayed: false },
  { hero: 'yuna', fast: false, delayed: false },
  { hero: 'mika', fast: true, delayed: true },
  { hero: 'sword', fast: false, delayed: true },
];
const milestones = ['midBossEncounter', 'midBossDefeated', 'bossAutoTransition', 'bossIntro', 'win'];

for (const { hero, fast, delayed } of sorties) {
  const route = fast ? 'fast' : 'safe';
  test(`sector 8 uninterrupted escort and Leviathan · ${route} · ${hero} · ${delayed ? 'slow' : 'normal'}`, () => {
    const plan = { hero, stage: 8, seed: 103, fast, chrono: true, tactics: true, delayed };
    const state = createSwarmState(launchFor(plan));
    const pilot = newPilot();
    const { expedition } = state;
    const mission = expedition.mission;
    const events = [];
    let input, charges, linked = 0;
    assert.equal(state.regionId, 'ark-transit');
    assert.equal(mission.kind, 'escort');
    assert.equal(mission.route, null);
    assert.equal(state.player.characterId, hero === 'sword' ? 'aegis' : hero);
    if (hero === 'sword') assert.equal(state.player.mainWeaponId, 'beam-sword');

    for (let frame = 0; frame < 60 * 400 && state.status === 'running'; frame++) {
      if (state.levelupPending) selectReward(state);
      if (expedition.awaitingBossEntry) {
        assert.deepEqual(events, milestones.slice(0, 3));
        assert.ok(expedition.autoBossEntry && expedition.midBoss.defeated);
        assert.equal(mission.route, route);
        assert.equal(mission.checkpoint, mission.waypoints.length);
        assert.ok(mission.complete && !mission.failed && mission.ark.hp > 0);
        charges = mission.ark.charges;
        assert.ok(Number.isInteger(charges) && charges > 0, 'escort earned no charges');
        assert.ok(enterBossRoom(state));
        assert.equal(state.boss.arkRoute, route);
        assert.equal(state.boss.arkCharges, charges);
        assert.equal(state.boss.maxHp, 2_800_000);
      }
      if (frame % (delayed ? 20 : 8) === 0) {
        input = steer(state, plan, pilot);
        if (delayed) {
          if (state.time % 5 < .75) input.moveX = input.moveY = 0;
          if (input.empPulsePressed || input.aegisWardPressed || input.stratosRunPressed || input.helixTempestPressed) {
            pilot.nextSkill = state.time + 1.25;
          }
        }
      }
      stepSwarm(state, input, 1 / 60);
      clearPressedInput(input);
      for (const event of drainSwarmEvents(state)) {
        if (milestones.includes(event.type)) events.push(event.type);
        if (event.type === 'chronoOpening' && event.linked === true) linked++;
      }
      if (charges !== undefined && state.boss.arkCharges !== charges - linked) {
        assert.fail(`unexpected charge balance at ${state.time}s, ${charges} earned, ${linked} linked, ${state.boss.arkCharges} left`);
      }
    }
    assert.equal(state.status, 'victory', state.stats.defeatSource || 'sortie timed out');
    assert.deepEqual(events, milestones);
    assert.ok(linked > 0 && linked <= charges, 'expected at least one charge-assisted counter');
    assert.ok(state.boss.dead && state.player.hp > 0);
  });
}
