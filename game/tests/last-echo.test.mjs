import assert from "node:assert/strict";
import test from "node:test";
import {
  createSignalLaunch, forecastSignals, recordSignals, resolveSignalLeg, sanitizeEchoRecord,
  SIGNAL_ROUTES, SIGNAL_TEAMS, summarizeSignals,
} from "../src/operations/signalRun.js";
import {
  chooseLevelReward, createSwarmState, createSwarmInput, drainSwarmEvents,
  enterBossRoom, getSwarmHud, setSwarmAim, stepSwarm,
} from "../src/swarm/engine.js";
import {
  createCampaignSlot, createEmptyCampaign, getCampaignCombatBonuses,
  recordEchoVictory, sanitizeCampaign, saveCampaign, loadCampaign, CAMPAIGN_SAVE_KEY, completeRegion,
} from "../src/game/save/campaignSave.js";
import { isStoryAvailable } from "../src/game/content/storyEpisodes.js";

function resolveFixture(launch, status = "victory", time = 45) {
  return resolveSignalLeg(launch, {
    status, regionId: launch.regionId, time,
    kills: SIGNAL_ROUTES[launch.combatBonuses.signalContract - 1].enemies,
    player: { hp: 210, maxHp: 420 },
  });
}

function fixtureRun(choices, time) {
  const history = [];
  for (const hard of choices) history.push(resolveFixture(createSignalLaunch(history, hard, 0), "victory", time));
  return history;
}

test("each of eight routes retains exactly the selected perks and resolves its ending", () => {
  for (let path = 0; path < 8; path++) {
    const history = [];
    let signals = 0;
    for (let i = 0; i < 3; i++) {
      const hard = Boolean(path & (1 << i));
      const launch = createSignalLaunch(history, hard, 0);
      const s = createSwarmState({ ...launch, expedition: true });
      const route = SIGNAL_ROUTES[i * 2 + Number(hard)];
      assert.equal(s.signalRun, route.id);
      assert.equal(s.enemyBudget, route.enemies);
      assert.equal(s.boss.maxHp, route.bossHp);
      assert.equal(s.boss.hp, route.bossHp);
      assert.equal(s.difficultyScalar, route.pressure);
      assert.equal(s.expedition.midBoss, null);
      assert.deepEqual(s.expedition.traces, []);
      assert.equal(s.player.shield, (path & 1) ? 0 : 65);
      assert.equal(s.player.damageMultiplier, (path & 1) ? 1.18 : 1);
      assert.equal(s.player.regen, i >= 1 && !(path & 2) ? 2 : 0);
      assert.equal(s.build.skills.chain, i >= 1 && (path & 2) ? 2 : 0);
      assert.equal(s.player.dashInvulnerability, i === 2 && !(path & 4) ? .71 : .46);
      assert.equal(s.build.skills.nova, i === 2 && (path & 4) ? 3 : 0);
      assert.equal(s.resonance.yunaLink, 0);
      assert.equal(s.player.maxHp, hard ? 360 : 410);
      const leg = resolveFixture(launch);
      assert.equal(leg.score, Math.round((10000 + 2250 + 1000 + route.enemies * 20) * (hard ? 1.6 : 1)));
      signals += hard ? 2 : 1;
      history.push(leg);
      assert.equal(summarizeSignals(history).signals, signals);
    }
    const summary = summarizeSignals(history);
    assert.equal(summary.success, true);
    assert.equal(summary.ending, Math.max(0, signals - 4));
    assert.equal(createSignalLaunch(history, true, 0), null);
  }
});

test("before launch, the forecast counts only distinct endings still reachable from the selected route", () => {
  assert.deepEqual(forecastSignals([], SIGNAL_ROUTES[0]), { min: 3, max: 5, missing: 2 });
  assert.deepEqual(forecastSignals([], SIGNAL_ROUTES[1], 1), { min: 4, max: 6, missing: 2 });
  const history = fixtureRun([false]);
  assert.deepEqual(forecastSignals(history, SIGNAL_ROUTES[2], 1), { min: 3, max: 4, missing: 0 });
  assert.deepEqual(forecastSignals(history, SIGNAL_ROUTES[3], 1), { min: 4, max: 5, missing: 1 });
  assert.equal(forecastSignals(history, SIGNAL_ROUTES[4]), null);
  for (let path = 0; path < 8; path++) {
    const legs = fixtureRun([path & 1, path & 2, path & 4].map(Boolean));
    const summary = summarizeSignals(legs);
    const forecast = forecastSignals(legs.slice(0, 2), legs[2].route, 1 << summary.ending);
    assert.deepEqual(forecast, { min: summary.signals, max: summary.signals, missing: 0 });
  }
});

test("Yuna leads by default, all five characters lead a team, and all six formations can tag", () => {
  const trial = createSignalLaunch([], false);
  assert.deepEqual(trial.partyCharacterIds, ["yuna", "aegis"]);
  assert.equal(trial.yunaUnlocked, true);
  assert.deepEqual(SIGNAL_TEAMS.map(team => team.party[0]), ["aegis", "vesper", "aegis", "mika", "yuna", "nox"]);
  for (const [index, team] of SIGNAL_TEAMS.entries()) {
    const launch = createSignalLaunch([], false, index);
    const state = createSwarmState({ ...launch, expedition: true });
    assert.deepEqual(state.player.tagRoster, team.party);
    assert.equal(state.player.characterId, team.party[0]);
    for (const id of team.party) assert.equal(state.characterSkillRanks[id], 3);
    const expectedWeapon = team.party[0] === "yuna" ? "sonarHarpoon" : team.sword ? "beam-sword" : "pulse-rifle";
    assert.equal(state.player.mainWeaponId, expectedWeapon);
    stepSwarm(state, { ...createSwarmInput(), tagPressed: true }, 1 / 60);
    assert.equal(state.player.characterId, team.party[1]);
    assert.equal(getSwarmHud(state).abilities.helixTempest.locked, false);
  }
});

test("normal campaign, wrong arena, and non-expedition runs retain their original rules", () => {
  const launch = createSignalLaunch([], true, 0);
  for (const bonuses of [{}, { signalContract: -1 }, launch.combatBonuses]) {
    const state = createSwarmState({ expedition: true, regionId: "wrong-engine-core", combatBonuses: bonuses });
    assert.equal(state.enemyBudget, 300);
    assert.equal(state.signalRun, undefined);
    assert.ok(drainSwarmEvents(state).some(event => event.type === "scenario"));
  }
  assert.equal(createSwarmState(launch).signalRun, undefined);
});

test("loss, stale snapshots and partial runs cannot grant endings", () => {
  const history = fixtureRun([false, true]);
  const launch = createSignalLaunch(history, true, 0);
  assert.equal(resolveSignalLeg(launch, { regionId: "glass-dune", status: "victory" }), null);
  assert.equal(resolveSignalLeg(launch, { regionId: launch.regionId, status: "running" }), null);
  const before = sanitizeEchoRecord({ bestScore: 1000, bestTime: 104, clears: 1, endingMask: 2 });
  assert.deepEqual(recordSignals(before, history), before);
  const defeat = resolveFixture(launch, "defeat");
  history.push(defeat);
  assert.equal(defeat.signals, 0);
  assert.equal(summarizeSignals(history).ending, null);
  assert.deepEqual(recordSignals(before, history), before);
  assert.equal(createSignalLaunch([defeat], false, 0), null);
  assert.deepEqual(sanitizeEchoRecord({ bestScore: -2, bestTime: Infinity, clears: {}, endingMask: -1 }), sanitizeEchoRecord());
});

test("pre-echo saves keep their progress and only the slot that rescues Yuna gets combat support", () => {
  const old = completeRegion(createEmptyCampaign(), "slot-1", "wrong-engine-core", { status: "victory", runId: "old-run" });
  const second = createCampaignSlot(old, "slot-2");
  for (const slot of second.slots) if (slot) delete slot.echoRecord;
  const data = new Map([[CAMPAIGN_SAVE_KEY, JSON.stringify(second)]]);
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const migrated = loadCampaign(storage);
  assert.deepEqual(migrated.slots[0], old.slots[0]);
  assert.deepEqual(migrated.slots[1].echoRecord, sanitizeEchoRecord());
  const result = recordSignals(null, fixtureRun([true, true, false]));
  const rescued = recordEchoVictory(migrated, "slot-2", result);
  assert.ok(saveCampaign(rescued, storage, { notify: false }));
  const reloaded = loadCampaign(storage);
  assert.deepEqual(reloaded.slots[0], old.slots[0]);
  assert.equal(reloaded.slots[2], null);
  for (const [id, rank] of [["slot-1", 0], ["slot-2", 1]]) {
    const combatBonuses = getCampaignCombatBonuses(reloaded, id);
    const field = createSwarmState({ expedition: true, combatBonuses });
    assert.equal(getSwarmHud(field).resonance.yunaLink, rank);
  }
});

test("all three recordings unlock separately, each adds one support tier, and replay leaves campaign rewards alone", () => {
  let campaign = createCampaignSlot(createEmptyCampaign(), "slot-1");
  const original = structuredClone(campaign.slots[0]);
  const masks = [1, 3, 7, 7];
  const paths = [[false,false,false], [true,true,false], [true,true,true], [true,true,true]];
  for (const [i,path] of paths.entries()) {
    const record = recordSignals(campaign.slots[0].echoRecord, fixtureRun(path, 20 + i));
    assert.equal(record.bestTime, 60);
    assert.equal(record.clears, i + 1);
    assert.equal(record.endingMask, masks[i]);
    campaign = sanitizeCampaign(recordEchoVictory(campaign, "slot-1", record));
    assert.deepEqual(campaign.slots[0].echoRecord, record);
    assert.deepEqual(recordEchoVictory(campaign, "slot-1", record), campaign);
    assert.deepEqual(campaign.slots[0].regionRecords, original.regionRecords);
    assert.deepEqual(campaign.slots[0].completedRegionIds, original.completedRegionIds);
    assert.deepEqual(campaign.slots[0].progression, original.progression);
    assert.deepEqual(campaign.slots[0].loadout, original.loadout);
    assert.equal(getCampaignCombatBonuses(campaign, "slot-1").yunaLink, Math.min(3, i + 1));
    ["echo-knock", "echo-names", "echo-song"].forEach((id, index) => {
      assert.equal(isStoryAvailable(id, [], record), index <= i);
    });
  }
});

// Fixed movement, aiming, timely parries, and normal reward choices only.
// No direct state changes, damage overrides, or shortcuts through a stage.
test("every lead and weapon can clear ordinary and high-risk runs through the real boss gates", () => {
  for (const teamIndex of SIGNAL_TEAMS.keys()) for (const hard of [false, true]) {
    const history = [];
    let seed = 27;
    const random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
    for (let stage = 1; stage <= 3; stage++) {
      const launch = createSignalLaunch(history, hard, teamIndex);
      const s = createSwarmState({ ...launch, random, expedition: true, duration: 600 });
      const input = createSwarmInput();
      let entered = false;
      for (let frame = 0; frame < 60 * 180 && s.status === "running"; frame++) {
        if (s.levelupPending) {
          assert.ok(chooseLevelReward(s, s.rewardOptions[0].id));
          continue;
        }
        if (s.expedition.awaitingBossEntry) {
          assert.equal(s.killedEnemies, s.enemyBudget);
          entered = enterBossRoom(s);
        }
        const p = s.player;
        const dist = enemy => Math.hypot(enemy.x - p.x, enemy.y - p.y);
        const target = s.boss.active ? s.boss : s.enemies.filter(e => !e.dead).sort((a,b) => dist(a) - dist(b))[0];
        if (target) {
          setSwarmAim(s, target.x, target.y);
          const radius = target.radius + (p.mainWeaponId === "beam-sword" ? 68 : 275);
          const angle = Math.atan2(target.y - p.y, target.x - p.x)
            + (dist(target) < radius ? 2.1 : dist(target) < radius * 1.15 ? 1.25 : 0);
          Object.assign(input, {
            moveX: Math.cos(angle), moveY: Math.sin(angle), dashPressed: frame % 156 === 0,
            empPulsePressed: frame % 30 === 0, aegisWardPressed: frame % 30 === 10,
            stratosRunPressed: frame % 30 === 20, helixTempestPressed: frame % 30 === 5,
            parryPressed: Boolean(s.boss.parryWindow),
          });
        }
        stepSwarm(s, input, 1 / 60);
        for (const event of drainSwarmEvents(s)) {
          assert.notEqual(event.type, "scenario");
          assert.notEqual(event.type, "bossBombSequenceArmed");
        }
      }
      assert.equal(entered, true, launch.regionId);
      const result = resolveSignalLeg(launch, getSwarmHud(s));
      assert.ok(result?.won, launch.regionId);
      history.push(result);
    }
    assert.equal(summarizeSignals(history).success, true);
  }
});
