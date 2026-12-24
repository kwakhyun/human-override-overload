import assert from 'node:assert/strict';
import test from 'node:test';
import { REGION_MID_BOSS_PROFILES } from '../src/game/content/combatCatalog.js';
import { fieldAimCue, midBossCue, midBossDischarge, sniperContinuation } from '../src/phaser/view/animation/fieldCues.ts';
import { createSwarmInput, createSwarmState, stepSwarm } from '../src/swarm/engine.js';
import { drawMidBossRig, MID_BOSS_RIGS, midBossPose, midBossFraming } from '../src/phaser/view/animation/midBossRig.ts';
import { updateMidBoss } from '../src/swarm/midBossCombat.js';
import { updateFieldGun } from '../src/swarm/fieldGun.js';

// Exercise the same draw calls as Phaser without constructing a GPU context.
function trace() {
  const calls = [];
  const graphics = new Proxy({}, { get(_, key) {
    return (...args) => {
      assert.ok(args.every(Number.isFinite), key + ' used non-finite parameters');
      calls.push([key, ...args]);
      return graphics;
    };
  } });
  return { calls, graphics };
}

test('regional armor and weapons track the actual guardian roster and retain all three bespoke rows', () => {
  const silhouettes = new Set();
  for (const [regionId, data] of Object.entries(REGION_MID_BOSS_PROFILES)) {
    const rig = MID_BOSS_RIGS[data.id];
    assert.ok(rig, regionId);
    assert.equal(rig.hue, parseInt(data.color.slice(1), 16));
    assert.equal(rig.body === 'regional', ['neon-foundry', 'storm-spire', 'gene-vault'].includes(regionId));
    silhouettes.add(rig.rig);
    for (const stage of ['idle', 'windup', 'rush', 'stagger', 'recover']) {
      const pose = midBossPose(data.id, Math.PI, .25, 1, stage);
      assert.equal(pose.charge, stage === 'windup' ? .75 : 0);
      assert.equal(pose.broken, stage === 'stagger');
      const rear = trace(), fore = trace();
      drawMidBossRig(rear.graphics, fore.graphics, pose, 0, true);
      assert.ok(rear.calls.length + fore.calls.length > 0);
    }
  }
  assert.equal(silhouettes.size, 9);
});

test('all 18 windups and releases draw engine radii, lane widths and trajectories without changing the attack', () => {
  const patterns = new Set();
  for (const profile of Object.values(REGION_MID_BOSS_PROFILES)) {
    for (const patternIndex of [0, 1]) {
      const enemy = { ...profile, midBossId: profile.id, x: 450, y: 190, radius: 74, specialTimer: 0, speed: 70,
        specialCooldown: 0, damageReserve: 500, patternIndex, strafeDirection: 1 };
      const state = { player: { x: 800, y: 480, radius: 15 } };
      updateMidBoss(state, enemy, 1 / 60, { left: 0, right: 1900, top: 0, bottom: 1250 }, { emit() {} });
      const p = enemy.activePattern;
      patterns.add(p.type);
      const saved = structuredClone(p);
      const back = trace(), front = trace();
      midBossCue(back.graphics, front.graphics, p, enemy, 1);
      for (const c of p.geometry.circles) {
        assert.ok(front.calls.some(([op, x, y, r]) => op === 'strokeCircle' && x === c.x && y === c.y && r === c.collisionRadius));
        if (c.collisionInnerRadius > 0) assert.ok(front.calls.some(([op,,,r]) => op === 'strokeCircle' && r === c.collisionInnerRadius));
      }
      for (const lane of p.geometry.lanes) {
        assert.ok(back.calls.some(([op, width]) => op === 'lineStyle' && width === 2 * lane.collisionHalfWidth));
        assert.ok(back.calls.some(([op, x, y, tx, ty]) => op === 'lineBetween' && x === lane.startX && y === lane.startY && tx === lane.endX && ty === lane.endY));
      }
      for (const ray of p.geometry.rays) {
        assert.ok(front.calls.some(([op, , , x, y]) => op === 'lineBetween' && Math.abs(Math.cos(Math.atan2(y - ray.y, x - ray.x) - ray.angle) - 1) < 1e-6));
      }
      midBossDischarge(back.graphics, front.graphics, p.geometry, 0xffaa33, .23);
      assert.deepEqual(p, saved);
    }
  }
  assert.equal(patterns.size, 18);
});

test('ordinary, coordinated and artillery cues follow the locked volley with bounded detail', () => {
  for (const [regionId, signalRun, combatRole] of [['wrong-engine-core', 0, 'rifleman'], ['gene-vault', 6, 'rifleman'], ['storm-spire', 0, 'siegeWalker']]) {
    const state = { regionId, signalRun, player: { x: -145, y: 80, vx: 13, vy: 12 }, time: 4 };
    const enemy = { x: 200, y: -130, shootCooldown: 0, elite: true, combatRole };
    updateFieldGun(state, enemy, 412, .02, () => {}, () => {});
    const aim = enemy.fieldAim;
    const back = trace(), front = trace();
    fieldAimCue(back.graphics, front.graphics, aim, 1, true);
    assert.ok(front.calls.length < 110);
    const lines = [...back.calls, ...front.calls].filter(([op]) => op === 'lineBetween');
    for (const a of aim.angles) assert.ok(lines.some(([,x,y,tx,ty]) => Math.cos(Math.atan2(ty-y,tx-x) - a) > .99999));
    if (aim.linked || combatRole === 'siegeWalker') {
      assert.ok(lines.some(([,x,y,tx,ty]) => Math.hypot(tx-x, ty-y) > aim.range - 60));
    } else assert.ok(lines.every(([,x,y,tx,ty]) => Math.hypot(tx-x, ty-y) < 32));
  }
});

test('sniper dashes continue beyond the locked reticle along the true flight path and stop at maximum range', () => {
  for (const elite of [false, true]) {
    const state = createSwarmState({ random: () => .5 });
    const enemy = state.enemies.find(e => e.combatRole === 'sniper');
    Object.assign(enemy, { x: state.player.x - 580, y: state.player.y + 330, elite, shootCooldown: 0 });
    state.enemies = [enemy];
    state.spawnedEnemies = state.enemyBudget;
    stepSwarm(state, createSwarmInput(), 1 / 60);
    const { geometry: g } = state.telegraphs.find(w => w.type === 'sniperAim');
    const { graphics, calls } = trace();
    sniperContinuation(graphics, g, 16, .55, 1, elite);
    const dashes = calls.filter(([op]) => op === 'lineBetween');
    assert.ok(dashes.length > 20 && dashes.length < 90);
    let previous = Math.hypot(g.endX - g.startX, g.endY - g.startY) + 16;
    for (const [, x, y, tx, ty] of dashes) {
      assert.ok(Math.hypot(x - g.startX, y - g.startY) > previous);
      assert.ok(Math.cos(Math.atan2(ty - y, tx - x) - g.angle) > .99999);
      previous = Math.hypot(tx - g.startX, ty - g.startY);
    }
    assert.ok(previous <= g.range + .001 && previous > g.range - 20);
    assert.equal(g.range, (elite ? 1120 : 980) * 2.2);
  }
});

test('both actors are framed during horizontal and vertical interceptions on desktop and phones', () => {
  for (const [w,h,zoom] of [[1280,720,1.08],[320,568,.34],[390,844,.34]]) {
    for (const [x,y] of [[0,490], [0,-490], [490,0], [-490,0], [347,-347]]) {
      const f = midBossFraming(x,y,w,h,zoom,h>w);
      assert.ok((Math.abs(f.x-x) + 134)*f.zoom < w/2);
      assert.ok((Math.abs(f.y-y) + 156)*f.zoom < h/2);
      assert.ok(Math.abs(f.y)*f.zoom < h*.31);
      assert.ok(Math.abs(f.x)*f.zoom < w*.34);
    }
  }
});
