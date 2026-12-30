import assert from "node:assert/strict";
import test from "node:test";
import { incomingShot } from "../src/swarm/shotThreat.js";
import { getTerminalHud } from "../src/swarm/terminalObjectives.js";
import { missionDebrief, finalSyncHint } from "../src/ui/combat/combatPresentation.js";
import {
  captureBossEntry, chooseLevelReward, createSwarmState, drainSwarmEvents,
  enterBossRoom, getSwarmHud, stepSwarm,
} from "../src/swarm/engine.js";

const tick = s => stepSwarm(s, {}, 1 / 60);
const fresh = regionId => createSwarmState({ expedition: true, regionId, random: () => .5, duration: 600 });
function clearField(s) {
  s.enemies.length = 0;
  s.killedEnemies = s.spawnedEnemies = s.enemyBudget;
  if (s.expedition.midBoss) s.expedition.midBoss.defeated = true;
  if (s.expedition.mission) s.expedition.mission.complete = true;
  s.expedition.reachedGate = s.expedition.awaitingBossEntry = true;
}

test("retry requires a cleared gate and preserves field time, ranks and one entry heal", () => {
  const s = fresh();
  assert.equal(captureBossEntry(s), undefined);
  s.expedition.reachedGate = s.expedition.awaitingBossEntry = true;
  assert.equal(captureBossEntry(s), undefined);
  clearField(s);
  s.player.hp = 80;
  s.player.level = 8;
  s.build.weapons.rail = 3;
  s.time = 135;
  const restore = captureBossEntry(s);
  assert.equal(restore("glass-dune"), undefined);
  assert.ok(enterBossRoom(s));
  const entryHp = s.player.hp;
  s.boss.hp = 55;
  s.player.hp = 0;
  s.build.weapons.rail = 0;
  assert.equal(captureBossEntry(s), undefined);
  for (let i = 0; i < 2; i++) {
    const retry = restore(s.regionId);
    assert.deepEqual(drainSwarmEvents(retry), []);
    assert.ok(enterBossRoom(retry));
    assert.equal(enterBossRoom(retry), false);
    assert.equal(retry.time, 135);
    assert.equal(retry.player.level, 8);
    assert.equal(retry.player.hp, entryHp);
    assert.equal(retry.boss.hp, retry.boss.maxHp);
    assert.equal(retry.build.weapons.rail, 3);
    assert.equal(retry.random, s.random);
    assert.equal(retry.player.dead, false);
    assert.ok(drainSwarmEvents(retry).some(e => e.type === "bossIntro"));
    retry.player.hp = retry.build.weapons.rail = 0;
  }
});

test("mission detail follows real repair and relay pads and yields to the guardian", () => {
  for (const region of ["eclipse-relay", "ark-transit"]) {
    const s = fresh(region);
    const m = s.expedition.mission;
    const target = m.ark || m.nodes[0];
    Object.assign(s.player, { x:target.x, y:target.y });
    if (m.ark) m.ark.hp -= 80;
    tick(s);
    const detail = getTerminalHud(s).detail;
    assert.ok(detail);
    const pad = detail.markers.find(p => p.kind === (m.ark ? "repair" : "pad"));
    const zone = m.ark ? s.terrain.tactics.marker : target.tuning.spots[0];
    assert.equal(pad.x, zone.x);
    assert.equal(pad.radius, zone.radius);
    s.expedition.midBoss.spawned = true;
    assert.equal(getTerminalHud(s).detail, null);
  }
});

test("a timed sniper shot stays dangerous after a standard counter until the player steps aside", () => {
  const s = fresh("sovereign-throne");
  const m = s.expedition.mission;
  s.expedition.midBoss.defeated = s.expedition.midBoss.spawned = true;
  m.deposited = 3;
  Object.assign(s.player, { x:m.hub.x, y:m.hub.y, invulnerability:0 });
  tick(s);
  const hud = getTerminalHud(s);
  assert.ok(hud.channeling && hud.detail.markers.some(p => p.kind === "pad"));
  const shot = { kind:"sniper", x:s.player.x - 250, y:s.player.y, vx:980, vy:0, radius:7, life:1 };
  s.enemyProjectiles.push(shot);
  assert.equal(incomingShot([shot], s.player), shot);
  assert.equal(incomingShot([shot], s.player, "rifleman"), null);
  assert.equal(getTerminalHud(s).sniper, true);
  s.player.y += 90;
  assert.equal(getTerminalHud(s).sniper, false);
});

test("mission reports distinguish live sync failure, successful delivery and a later boss defeat", () => {
  const m = { kind:"keys", deposited:3, counters:1, channel:10.2, channeling:true, complete:false };
  assert.match(finalSyncHint(m, "sniper"), /6초 남음.*1\/4.*저격탄/);
  assert.equal(finalSyncHint(m, "timeout"), "");
  assert.equal(missionDebrief(m), "");
  m.complete = true;
  assert.equal(finalSyncHint(m, "bossCharge"), "");
  assert.equal(missionDebrief(m), "인증 키 3/3 · 역류 차단 1/4");
  assert.equal(missionDebrief({kind:"relays",complete:true,captured:3,relayCharges:1}), "중계기 3/3 · 반격 충전 1/3");
  assert.equal(missionDebrief({kind:"escort",complete:true,routeLabel:"정비 항로",ark:{hp:696,maxHp:720},intercepts:2}),
    "정비 항로 · 선체 97% · 요격 2회");
});

test("the relay and escort transfer the earned charges to each retry without stacking", () => {
  for (const region of ["eclipse-relay", "ark-transit"]) {
    const s = fresh(region);
    tick(s); // The mission creates its interactive objectives on the first frame.
    clearField(s);
    const m = s.expedition.mission;
    if (m.ark) {
      m.route = "safe";
      m.ark.charges = 2;
    } else m.relay.isolatedCount = 4;
    const restore = captureBossEntry(s);
    for (let i = 0; i < 2; i++) {
      const attempt = restore(region);
      assert.ok(enterBossRoom(attempt));
      assert.equal(m.ark ? attempt.boss.arkCharges : attempt.boss.relayCharges, 2);
    }
  }
});

test("opening rifle draws teach offense and survival without forcing either choice", () => {
  for (const id of ["wrong-engine-core", "glass-dune"]) {
    const s = fresh(id);
    for (const expected of [undefined, "화력 추천", "생존 추천"]) {
      s.time = s.levelFlow.nextOfferAt;
      s.levelFlow.queuedLevels = 1;
      tick(s);
      const options = getSwarmHud(s).rewards.options;
      assert.deepEqual(options.map(o => o.category), ["weapon", "skill", "ally"]);
      assert.equal(options[1].focus, expected);
      if (expected === "화력 추천") assert.ok(["damage", "fireRate", "multishot"].includes(options[1].id));
      if (expected === "생존 추천") assert.ok(["regen", "shield"].includes(options[1].id));
      assert.equal(chooseLevelReward(s, options[0].id), true);
    }
  }
});

test("full hull leaves kits intact and the nearest repair marker is removed on pickup", () => {
  const s = fresh();
  s.enemies.length = 0;
  const kit = s.healthKits[0];
  Object.assign(s.player, { x:kit.x, y:kit.y });
  tick(s);
  const repairs = () => getSwarmHud(s).expedition.minimap.repairs;
  assert.ok(s.healthKits.includes(kit));
  assert.deepEqual(repairs(), []);
  s.player.hp = 50;
  assert.equal(repairs()[0].id, kit.id);
  assert.equal(repairs().length, 3);
  tick(s);
  assert.equal(s.player.hp, 142);
  assert.ok(repairs().every(r => r.id !== kit.id));
});

test("a field without radio traces still advances through all three sectors", () => {
  const s = fresh("glass-dune");
  for (const [ratio, section] of [[.05,1], [.35,2], [.8,3]]) {
    s.killedEnemies = s.enemyBudget * ratio;
    assert.equal(getSwarmHud(s).field.section, section);
  }
});

test("touching a staggered or transforming core does not turn a counter into a ram", () => {
  for (const phase of ["weakness","transformTimer","groggy"]) {
    const s = fresh();
    clearField(s);
    enterBossRoom(s);
    Object.assign(s.player, { x:s.boss.x, y:s.boss.y, invulnerability:0 });
    s.boss[phase] = .18;
    const hp = s.player.hp;
    for (let i=0; i<18; i++) tick(s);
    assert.equal(s.player.hp, hp);
    assert.ok(s.boss.contactCooldown > 0);
  }
});
