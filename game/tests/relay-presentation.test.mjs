import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwarmState, stepSwarm, getSwarmHud, drainSwarmEvents } from '../src/swarm/engine.js';
import { relayPresentation } from '../src/ui/combat/relayPresentation.js';
import { resolveEventSound } from '../src/ui/combat/combatPresentation.js';
import { relaySignal } from '../src/phaser/view/animation/phaseAnimation.ts';
import { getPlayableCharacter } from '../src/game/content/characters.js';

function launch(lead, reserve) {
  return createSwarmState({
    characterId: lead, partyCharacterIds: [lead, reserve].filter(Boolean),
    mikaUnlocked: true, vesperUnlocked: true, noxUnlocked: true, yunaUnlocked: true,
    characterSkillRanks: { [lead]: 3 }, expedition: true, random: () => .5,
  });
}

test('all five switch prompts identify the incoming fighter and the actual outgoing buff', () => {
  for (const id of ['aegis', 'mika', 'vesper', 'nox', 'yuna']) {
    const reserve = id === 'aegis' ? 'mika' : 'aegis';
    const state = launch(id, reserve);
    const hint = () => relayPresentation(getSwarmHud(state));
    const signal = () => relaySignal(state.relay, getSwarmHud(state).player.tagReady);
    const leadName = getPlayableCharacter(id).koreanName;
    assert.equal(hint().phase, 'idle');
    assert.equal(signal(), null);
    stepSwarm(state, { empPulsePressed: true }, 1 / 60);
    const open = hint();
    assert.equal(open.target, getPlayableCharacter(reserve).koreanName);
    assert.equal(open.provider, leadName);
    assert.equal(open.phase, 'window');
    assert.ok(open.label.includes(open.effect) && open.label.includes(open.target));
    assert.equal(open.timer, '3.0초');
    assert.deepEqual(signal(), { active: false, fraction: open.progress });
    assert.deepEqual(hint(), open, 'no wall-clock countdown drift');
    stepSwarm(state, { tagPressed: true }, 1 / 60);
    const active = hint();
    assert.equal(active.phase, 'active');
    assert.equal(active.provider, leadName);
    assert.equal(active.effect, open.effect);
    assert.equal(active.color, open.color);
    assert.equal(active.timer, '5.0초');
    assert.deepEqual(signal(), { active: true, fraction: active.progress });
    assert.equal(active.enabled, false);
    const switches = drainSwarmEvents(state).filter(e => ['characterTagged', 'relayBurst'].includes(e.type));
    assert.deepEqual(switches.map(resolveEventSound).filter(Boolean), ['relayBurst']);
  }
});

test('expired, stunned and solo switch states cannot advertise a relay', () => {
  const solo = launch('aegis');
  stepSwarm(solo, { empPulsePressed: true }, 1 / 60);
  const soloView = relayPresentation(getSwarmHud(solo));
  assert.equal(soloView.enabled, false);
  assert.equal(soloView.label, '');
  assert.equal(soloView.phase, 'idle');
  const state = launch('aegis', 'mika');
  stepSwarm(state, { empPulsePressed: true }, 1 / 60);
  const hud = getSwarmHud(state);
  hud.relay.window = .0002;
  assert.equal(relayPresentation(hud).timer, '0.1초');
  hud.player.stunned = true;
  assert.equal(relayPresentation(hud).phase, 'idle');
  assert.equal(relaySignal(hud.relay, false), null);
  state.relay.armed = 0;
  stepSwarm(state, { tagPressed: true }, 1 / 60);
  const events = drainSwarmEvents(state);
  assert.equal(resolveEventSound(events.find(e => e.type === 'characterTagged')), 'tagSwitch');
  assert.equal(events.some(e => e.type === 'relayBurst'), false);
  assert.equal(relayPresentation(getSwarmHud(state)).phase, 'idle');
});

test('a skill chain has its own cue, and only announces a live combo', () => {
  const hud = { relay: { comboTime: 1.6, combo: '월광 참격' } };
  assert.equal(resolveEventSound({ type: 'skillCombo' }), 'skillCombo');
  assert.equal(relayPresentation(hud).combo, '월광 참격');
  hud.relay.comboTime = 0;
  assert.equal(relayPresentation(hud).combo, '');
});
