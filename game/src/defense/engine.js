import {
  DEFAULT_DEFENSE_DOCTRINE_ID,
  DEFAULT_DEFENSE_STAGE_ID,
  BOOST_COST,
  DEFENSE_TOWER_DEFINITIONS,
  DEFENSE_TOWER_IDS,
  getDefenseDoctrine,
  getDefenseStage,
} from "./content.js";
import { getDefenseBattlefield, sampleDefenseRoute } from "./battlefields.js";
import { defensePlan, protocolOptions } from "./operations.js";

export const DEFENSE_WIDTH = 1280;
export const DEFENSE_HEIGHT = 720;
export const DEFENSE_FIXED_STEP = 1 / 60;
export const DEFENSE_TARGET_PRIORITIES = Object.freeze(["first", "strong", "cluster"]);

export const DEFENSE_ABILITIES = Object.freeze({
  empSweep: Object.freeze({ id: "empSweep", name: "광역 EMP", cost: 35, cooldown: 22, detail: "모든 적을 3초간 정지" }),
  orbitalStrike: Object.freeze({ id: "orbitalStrike", name: "궤도 포격", cost: 50, cooldown: 18, detail: "지정한 지점을 집중 폭격" }),
  emergencyRepair: Object.freeze({ id: "emergencyRepair", name: "긴급 방벽 수리", cost: 60, cooldown: 30, detail: "방벽 내구도 6 회복" }),
});

const ENEMY_DEFINITIONS = Object.freeze({
  hunter: Object.freeze({ hp: 72, speed: 82, radius: 18, reward: 6, command: 1.4, baseDamage: 1, color: "#ff526d", label: "자폭 드론" }),
  rifleman: Object.freeze({ hp: 150, speed: 58, radius: 22, reward: 10, command: 2.2, baseDamage: 2, color: "#ff9b62", label: "장갑 소총수" }),
  sniper: Object.freeze({ hp: 260, speed: 42, radius: 26, reward: 15, command: 3.4, baseDamage: 3, color: "#c77dff", label: "저격 플랫폼" }),
  siegeWalker: Object.freeze({ hp: 2200, speed: 25, radius: 48, reward: 90, command: 18, baseDamage: 8, color: "#ffdc77", label: "공성 워커" }),
});

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function distanceSquared(a, b) { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; }
function emit(state, type, payload = {}) { state.events.push({ type, time: state.time, ...payload }); }
function pushEffect(state, effect) { state.effects.push({ id: `defense-effect-${state.nextEffectId++}`, ...effect }); }

function enemyRoleFor(stage, waveIndex, enemyIndex, siege) {
  if (siege) return "siegeWalker";
  const progress = waveIndex / Math.max(1, stage.waveCounts.length - 1);
  const selector = (enemyIndex * 7 + waveIndex * 5 + stage.order) % 20;
  if (progress >= 0.64 && selector >= 16 - stage.order) return "sniper";
  if (progress >= 0.28 && selector >= 9 - stage.order) return "rifleman";
  return "hunter";
}

function isEliteSpawn(stage, waveIndex, enemyIndex) {
  if (waveIndex < 2) return false;
  const stride = Math.max(7, 13 - stage.order * 2 - Math.floor(waveIndex / 3));
  return enemyIndex > 0 && (enemyIndex + waveIndex * 3 + stage.order) % stride === 0;
}

function composeWave(stage, waveIndex) {
  const plan = defensePlan(stage, waveIndex);
  const roles = { hunter: 0, rifleman: 0, sniper: 0, siegeWalker: 0, elite: 0 };
  const spawns = plan.schedule.map(({at, pathIndex, siege}, index) => {
    const role = enemyRoleFor(stage,waveIndex,index,siege);
    const elite = !siege && isEliteSpawn(stage,waveIndex,index);
    roles[role]++;
    if (elite) roles.elite++;
    return { at, pathIndex, role, elite, sequence:index };
  });
  return {name:plan.name, tip:plan.tip, lanes:plan.lanes, spawns, roles};
}

function createEnemy(state, role, pathIndex, sequence, elite = false) {
  const definition = ENEMY_DEFINITIONS[role];
  const waveScale = 1 + state.waveIndex * 0.13;
  const eliteScale = elite ? 1.75 : 1;
  const hp = Math.round(definition.hp * state.stage.difficulty * waveScale * eliteScale);
  const route = state.battlefield.routes[pathIndex];
  const start = sampleDefenseRoute(route, 0);
  return {
    id: `defense-enemy-${state.nextEnemyId++}`, role, pathIndex, sequence, elite,
    segmentIndex: 0, x: start.x, y: start.y, hp, maxHp: hp,
    speed: definition.speed * (1 + state.waveIndex * 0.012) * (elite ? 1.08 : 1),
    radius: definition.radius, reward: Math.round(definition.reward * (elite ? 2.2 : 1)),
    commandReward: definition.command * (elite ? 2.4 : 1) * (elite && state.stage.order === 2 ? 1.4 : 1), baseDamage: definition.baseDamage + (elite ? 1 : 0), color: definition.color,
    slowTimer: 0, slowFactor: 1, stunTimer: 0, vulnerableTimer: 0, burnTimer: 0, burnDps: 0,
    pathDistance: 0, pathProgress: 0, angle: start.angle, hitFlash: 0,
    cast: null, hasCast: false,
  };
}

function queueWave(state, earlyBonus = 0) {
  const count = state.stage.waveCounts[state.waveIndex];
  const plan = state.plans[state.waveIndex];
  state.pendingSpawns = plan.spawns.slice();
  state.waveLeaks = 0;
  state.focusId = null;
  state.waveElapsed = 0;
  state.waveSpawnTotal = count;
  state.phase = "wave";
  state.readyToStart = false;
  if (earlyBonus > 0) {
    state.credits += earlyBonus;
    state.earlyCallCredits += earlyBonus;
    emit(state, "defenseEarlyWaveCalled", { wave: state.waveIndex + 1, bonus: earlyBonus });
  }
  emit(state, "defenseWaveStarted", { wave: state.waveIndex + 1, count, composition: plan.roles, name:plan.name });
}

export function getDefenseTowerStats(tower, doctrine = {}, protocols = []) {
  const rankScale = 1 + (tower.rank - 1) * 0.42;
  let stats;
  if (tower.type === "pulseSentry") stats = { range: 205 + tower.rank * 8, cooldown: 0.42 / (1 + (tower.rank - 1) * 0.18), damage: 23 * rankScale };
  else if (tower.type === "arcRelay") stats = { range: 185 + tower.rank * 10, cooldown: 1.18 / (1 + (tower.rank - 1) * 0.12), damage: 31 * rankScale, chain: 2 + tower.rank };
  else if (tower.type === "skyfireBattery") stats = { range: 285 + tower.rank * 14, cooldown: 1.72 / (1 + (tower.rank - 1) * 0.1), damage: 58 * rankScale, splash: 72 + tower.rank * 12 };
  else stats = { range: 145 + tower.rank * 10, cooldown: 2.3 / (1 + (tower.rank - 1) * 0.12), damage: 16 * rankScale, slow: 0.58 - tower.rank * 0.05 };
  stats = { ...stats, range: stats.range * (doctrine.rangeMultiplier || 1), damage: stats.damage * (doctrine.damageMultiplier || 1) };
  if (protocols.includes("link")) stats.range *= 1.15;
  if (protocols.includes("overclock")) stats.cooldown *= .84;
  if (tower.boost>0) stats.cooldown /= 1.75;
  if (tower.specialization === "overdrive") stats.cooldown /= 1.38;
  if (tower.specialization === "cascade") stats.chain += 3;
  if (tower.specialization === "clusterWarhead") stats.splash *= 1.55;
  if (tower.specialization === "stasis") stats.slow *= 0.62;
  return stats;
}

function damageEnemy(state, enemy, amount, source, towerId, options = {}) {
  if (!enemy || enemy.hp <= 0) return false;
  let nextAmount = amount * (enemy.vulnerableTimer > 0 ? 1.24 : 1);
  if (options.armorPiercing && source==="pulseSentry" && (enemy.role==="rifleman" || enemy.role==="siegeWalker")) nextAmount *= 1.7;
  if (state.protocols.includes("focus") && state.focusId===enemy.id) nextAmount *= 1.65;
  if (state.protocols.includes("terminal") && enemy.pathProgress>=.65) nextAmount *= 1.45;
  if (state.protocols.includes("dismantle") && (enemy.elite || enemy.role==="siegeWalker")) nextAmount *= 1.35;
  if (state.protocols.includes("conduction") && source==="arcRelay" && (enemy.slowTimer>0 || enemy.stunTimer>0)) nextAmount *= 1.65;
  if (enemy.role === "siegeWalker" && !options.armorPiercing) nextAmount *= 0.72;
  const tower = state.towers.find(item=>item.id===towerId);
  if (tower) tower.totalDamage += Math.min(enemy.hp,nextAmount);
  if (enemy.cast) {
    enemy.cast.integrity -= nextAmount;
    if (enemy.cast.integrity <= 0 || enemy.hp <= nextAmount) disrupt(state, enemy);
  }
  enemy.hp -= nextAmount;
  enemy.hitFlash = 0.12;
  emit(state, "defenseEnemyHit", {
    enemyId: enemy.id,
    role: enemy.role,
    x: enemy.x,
    y: enemy.y,
    source,
    towerId,
    damage: Math.max(0, nextAmount),
  });
  if (options.vulnerable) enemy.vulnerableTimer = Math.max(enemy.vulnerableTimer, options.vulnerable);
  if (enemy.hp > 0) return false;
  if (tower) tower.kills++;
  if (state.focusId===enemy.id) state.focusId=null;
  state.credits += enemy.reward;
  state.kills += 1;
  state.commandPoints = clamp(state.commandPoints + enemy.commandReward * (state.doctrine.commandGainMultiplier || 1), 0, state.maxCommandPoints);
  emit(state, "defenseEnemyDestroyed", { enemyId: enemy.id, role: enemy.role, elite: enemy.elite, x: enemy.x, y: enemy.y, source, towerId, credits: enemy.reward });
  return true;
}

function clusterScore(state, enemy, radius = 115) {
  const radiusSq = radius * radius;
  let count = 0;
  for (const other of state.enemies) if (other.hp > 0 && distanceSquared(enemy, other) <= radiusSq) count += 1;
  return count;
}

function acquireTarget(state, tower, range) {
  const rangeSq = range * range;
  let target = null;
  let score = -Infinity;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || distanceSquared(tower, enemy) > rangeSq) continue;
    if (state.focusId===enemy.id) return enemy;
    // A drone on the short lane can arrive before an older armored unit.
    let nextScore = -((state.battlefield.routes[enemy.pathIndex].totalLength-enemy.pathDistance) /
      (enemy.speed*enemy.slowFactor)+enemy.stunTimer);
    if (tower.targetPriority === "strong") nextScore = enemy.maxHp * 0.01 + (enemy.elite ? 30 : 0) + (enemy.role === "siegeWalker" ? 50 : 0);
    if (tower.targetPriority === "cluster") nextScore = clusterScore(state, enemy) * 10 + enemy.pathProgress;
    if (nextScore > score) { score = nextScore; target = enemy; }
  }
  return target;
}

function fireTower(state, tower) {
  const stats = getDefenseTowerStats(tower, state.doctrine,state.protocols);
  const target = acquireTarget(state, tower, stats.range);
  if (!target) { tower.targetId = null; return; }
  tower.targetId = target.id;
  tower.cooldown = stats.cooldown;
  tower.attackTimer = 0.32;
  tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
  emit(state, "defenseTowerFired", {
    towerId: tower.id,
    towerType: tower.type,
    targetId: target.id,
    x: tower.x,
    y: tower.y,
  });
  if (tower.type === "pulseSentry") {
    state.projectiles.push({ id: `defense-shot-${state.nextProjectileId++}`, kind: "pulse", towerId: tower.id, targetId: target.id, x: tower.x, y: tower.y, speed: 520, damage: stats.damage, armorPiercing: tower.specialization === "armorPiercer", radius: 7, color: 0x63efff });
    return;
  }
  if (tower.type === "skyfireBattery") {
    const flight = Math.sqrt(distanceSquared(tower,target))/340;
    const lead = target.cast ? 0 : Math.max(0,flight-target.stunTimer)*target.speed*target.slowFactor;
    const impact = sampleDefenseRoute(state.battlefield.routes[target.pathIndex],target.pathDistance+lead);
    state.projectiles.push({ id: `defense-shot-${state.nextProjectileId++}`, kind: "mortar", towerId: tower.id, targetId: target.id, x: tower.x, y: tower.y, originX:tower.x, originY:tower.y, targetX:impact.x, targetY:impact.y, speed: 340, damage: stats.damage, splash: stats.splash, incendiary: tower.specialization === "incendiary", radius: 11, color: 0xffb45f });
    return;
  }
  if (tower.type === "arcRelay") {
    const struck = [target];
    const vulnerable = tower.specialization === "ionFracture" ? 2.4 : 0;
    damageEnemy(state, target, stats.damage, "arcRelay", tower.id, { vulnerable });
    let current = target;
    for (let chain = 1; chain < stats.chain; chain += 1) {
      let next = null;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || struck.includes(enemy) || distanceSquared(current, enemy) > 145 * 145) continue;
        if (!next || distanceSquared(current, enemy) < distanceSquared(current, next)) next = enemy;
      }
      if (!next) break;
      pushEffect(state, { kind: "arc", life: 0.16, maxLife: 0.16, x1: current.x, y1: current.y, x2: next.x, y2: next.y });
      damageEnemy(state, next, stats.damage * (1 - chain * 0.1), "arcRelay", tower.id, { vulnerable });
      struck.push(next); current = next;
    }
    pushEffect(state, { kind: "arc", life: 0.16, maxLife: 0.16, x1: tower.x, y1: tower.y, x2: target.x, y2: target.y });
    return;
  }
  let affected = 0;
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0 || distanceSquared(tower, enemy) > stats.range * stats.range) continue;
    enemy.slowTimer = Math.max(enemy.slowTimer, 1.8 + tower.rank * 0.25);
    enemy.slowFactor = Math.min(enemy.slowFactor, stats.slow);
    damageEnemy(state, enemy, stats.damage, "aegisBastion", tower.id);
    affected += 1;
  }
  pushEffect(state, { kind: "bastion", life: 0.5, maxLife: 0.5, x: tower.x, y: tower.y, radius: stats.range });
  emit(state, "defenseBastionPulse", { towerId: tower.id, affected });
}

function updateTowers(state, dt) {
  for (const tower of state.towers) {
    tower.boost=Math.max(0,(tower.boost||0)-dt);
    tower.boostDelay=Math.max(0,(tower.boostDelay||0)-dt);
    tower.jammed = Math.max(0,tower.jammed-dt);
    if(tower.jammed>0) continue;
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    tower.attackTimer = Math.max(0, tower.attackTimer - dt);
    if (tower.cooldown <= 0) fireTower(state, tower);
  }
}

function updateProjectiles(state, dt) {
  for (let index = state.projectiles.length - 1; index >= 0; index -= 1) {
    const projectile = state.projectiles[index];
    const target = state.enemies.find((enemy) => enemy.id === projectile.targetId && enemy.hp > 0);
    if (target && projectile.kind === "pulse") { projectile.targetX = target.x; projectile.targetY = target.y; }
    const targetX = projectile.targetX ?? target?.x;
    const targetY = projectile.targetY ?? target?.y;
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) { state.projectiles.splice(index, 1); continue; }
    const dx = targetX - projectile.x;
    const dy = targetY - projectile.y;
    const distance = Math.hypot(dx, dy);
    const step = projectile.speed * dt;
    if (distance > step + 6) { projectile.x += dx / Math.max(1, distance) * step; projectile.y += dy / Math.max(1, distance) * step; continue; }
    projectile.x = targetX; projectile.y = targetY;
    if (projectile.kind === "mortar") {
      for (const enemy of state.enemies) if (enemy.hp > 0 && distanceSquared(projectile, enemy) <= projectile.splash * projectile.splash) damageEnemy(state, enemy, projectile.damage, "skyfireBattery", projectile.towerId);
      pushEffect(state, { kind: "blast", life: 0.42, maxLife: 0.42, x: projectile.x, y: projectile.y, radius: projectile.splash });
      if (projectile.incendiary) state.hazards.push({ id: `defense-hazard-${state.nextHazardId++}`, kind: "incendiary", towerId:projectile.towerId, x: projectile.x, y: projectile.y, radius: projectile.splash * 0.86, life: 4, tick: 0 });
      if (state.protocols.includes("aftershock")) state.hazards.push({kind:"aftershock",towerId:projectile.towerId, x:projectile.x,y:projectile.y,radius:projectile.splash,life:.55,damage:projectile.damage*.6});
    } else if (target) {
      damageEnemy(state, target, projectile.damage, "pulseSentry", projectile.towerId, { armorPiercing: projectile.armorPiercing });
      if (state.protocols.includes("ricochet")) {
        const other = state.enemies.find(enemy=>enemy!==target && enemy.hp>0 && distanceSquared(enemy,target)<142**2);
        if (other) {
          damageEnemy(state,other,projectile.damage*.55,"pulseSentry",projectile.towerId,{armorPiercing:projectile.armorPiercing});
          pushEffect(state,{kind:"arc",life:.12,maxLife:.12,x1:target.x,y1:target.y,x2:other.x,y2:other.y});
        }
      }
      pushEffect(state, { kind: "impact", life: 0.18, maxLife: 0.18, x: projectile.x, y: projectile.y, radius: 18 });
    }
    state.projectiles.splice(index, 1);
  }
}

function updateHazards(state, dt) {
  for (let index = state.hazards.length - 1; index >= 0; index -= 1) {
    const hazard = state.hazards[index];
    hazard.life -= dt;
    if(hazard.kind==="aftershock"){
      if(hazard.life<=0) {
        for(const enemy of state.enemies) if(enemy.hp>0 && distanceSquared(hazard,enemy)<=hazard.radius**2) damageEnemy(state,enemy,hazard.damage,"aftershock",hazard.towerId);
        pushEffect(state,{kind:"blast",life:.35,maxLife:.35,x:hazard.x,y:hazard.y,radius:hazard.radius});
        state.hazards.splice(index,1);
      }
      continue;
    }
    hazard.tick -= dt;
    if (hazard.tick <= 0) {
      hazard.tick = 0.3;
      for (const enemy of state.enemies) if (enemy.hp > 0 && distanceSquared(hazard, enemy) <= hazard.radius * hazard.radius) damageEnemy(state, enemy, 13, "incendiary", hazard.towerId);
      pushEffect(state, { kind: "incendiary", life: 0.32, maxLife: 0.32, x: hazard.x, y: hazard.y, radius: hazard.radius });
    }
    if (hazard.life <= 0) state.hazards.splice(index, 1);
  }
}

function disrupt(state,enemy) {
  if (!enemy.cast) return;
  enemy.cast = null;
  state.interrupts++;
  state.commandPoints = Math.min(state.maxCommandPoints,state.commandPoints+4);
  pushEffect(state,{kind:"break",x:enemy.x,y:enemy.y,life:.55,maxLife:.55,radius:65});
  emit(state,"defenseCastBroken",{role:enemy.role,x:enemy.x,y:enemy.y});
}

// Both weapons lock once. Selling the targeted tower never transfers the
// incoming shot to a new installation on the same pad.
function channelWeapon(state,enemy,dt) {
  const siege = enemy.role==="siegeWalker";
  if (!enemy.hasCast && (siege || (enemy.role==="sniper" && (enemy.elite || enemy.sequence%4===0))) &&
      enemy.pathProgress >= (siege ? .38 : .46)) {
    enemy.hasCast = true;
    let target = null;
    if (!siege) {
      for(const tower of state.towers) {
        if(tower.jammed>0)continue;
        if(!target || distanceSquared(tower,enemy)<distanceSquared(target,enemy))target=tower;
      }
      if(!target)return false;
    }
    const integrity = Math.ceil(enemy.maxHp*(siege?.085:.32));
    const duration = siege?4:2.4;
    const point = target || state.battlefield.core;
    enemy.cast = { x:point.x,y:point.y,targetId:target?.id,remaining:duration,duration,integrity,max:integrity };
    emit(state,"defenseCastStarted",{role:enemy.role,id:enemy.id});
  }
  const cast=enemy.cast;
  if(!cast)return false;
  cast.remaining-=dt;
  if(cast.remaining<=0){
    enemy.cast=null;
    if(siege){
      state.baseHp=Math.max(0,state.baseHp-3);
      emit(state,"defenseCoreHit",{role:enemy.role,damage:3,baseHp:state.baseHp});
    }else{
      const target=state.towers.find(tower=>tower.id===cast.targetId);
      if(!target)return false;
      target.jammed=3;
      target.attackTimer=0;
      emit(state,"defenseTowerJammed",{id:target.id});
    }
    pushEffect(state,{kind:"beam",x1:enemy.x,y1:enemy.y,x2:cast.x,y2:cast.y,life:.4,maxLife:.4});
  }
  return true;
}

function updateEnemies(state, dt) {
  for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
    const enemy = state.enemies[index];
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.vulnerableTimer = Math.max(0, enemy.vulnerableTimer - dt);
    enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
    if (enemy.hp <= 0) { state.enemies.splice(index, 1); continue; }
    enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
    if (enemy.slowTimer <= 0) enemy.slowFactor = 1;
    if (enemy.stunTimer > 0) continue;
    if (channelWeapon(state,enemy,dt)) continue;
    const route = state.battlefield.routes[enemy.pathIndex];
    enemy.pathDistance += enemy.speed * enemy.slowFactor * dt;
    if (enemy.pathDistance >= route.totalLength) {
      state.baseHp = Math.max(0, state.baseHp - enemy.baseDamage);
      state.leaks += 1;
      state.waveLeaks++;
      state.laneLeaks[enemy.pathIndex]++;
      if (state.focusId===enemy.id)state.focusId=null;
      emit(state, "defenseCoreHit", { role: enemy.role, elite: enemy.elite, damage: enemy.baseDamage, baseHp: state.baseHp });
      state.enemies.splice(index, 1);
      continue;
    }
    const sampled = sampleDefenseRoute(route, enemy.pathDistance);
    enemy.x = sampled.x; enemy.y = sampled.y; enemy.angle = sampled.angle; enemy.pathProgress = sampled.progress;
    enemy.segmentIndex = route.segments.findIndex((segment) => enemy.pathDistance <= segment.startDistance + segment.length);
  }
}

function repairFromGuardians(state) {
  const guardians = state.towers.filter((tower) => tower.specialization === "guardian").length;
  if (!guardians || state.baseHp >= state.maxBaseHp) return;
  const amount = Math.min(guardians, state.maxBaseHp - state.baseHp);
  state.baseHp += amount;
  emit(state, "defenseCoreRepaired", { amount, source: "guardian" });
}

function finishWaveIfNeeded(state) {
  if (state.phase !== "wave" || state.pendingSpawns.length || state.enemies.length) return;
  state.projectiles.length=0;
  state.hazards.length=0;
  for(const tower of state.towers) {
    tower.attackTimer=0; tower.jammed=0; tower.cooldown=0; tower.targetId=null;
    tower.boost=0; tower.boostDelay=0;
  }
  repairFromGuardians(state);
  if (state.waveIndex >= state.stage.waveCounts.length - 1) {
    state.phase = "victory"; state.finished = true;
    emit(state, "defenseVictory", { stageId: state.stage.id, waves: state.stage.waveCounts.length, kills: state.kills, leaks: state.leaks, time: state.time });
    return;
  }
  state.waveIndex += 1;
  state.choices = protocolOptions(state.waveIndex);
  state.phase = "intermission";
  state.intermission = 10;
  state.readyToStart = true;
  emit(state, "defenseWaveCleared", { wave: state.waveIndex, nextWave: state.waveIndex + 1, credits: state.credits });
}

export function createDefenseState({ stageId = DEFAULT_DEFENSE_STAGE_ID, doctrineId = DEFAULT_DEFENSE_DOCTRINE_ID } = {}) {
  const stage = getDefenseStage(stageId) || getDefenseStage(DEFAULT_DEFENSE_STAGE_ID);
  const doctrine = getDefenseDoctrine(doctrineId);
  const battlefield = getDefenseBattlefield(stage.id);
  const maxBaseHp = stage.baseHp + (doctrine.baseHp || 0);
  return {
    mode: "defense", stage, stageId: stage.id, doctrine, doctrineId: doctrine.id, battlefield,
    plans:stage.waveCounts.map((_,index)=>composeWave(stage,index)),
    protocols:[], choices:[], focusId:null, interrupts:0, waveLeaks:0, laneLeaks:[0,0,0],
    time: 0, phase: "intermission", finished: false, waveIndex: 0, waveElapsed: 0, waveSpawnTotal: 0,
    intermission: 0, readyToStart: true, baseHp: maxBaseHp, maxBaseHp,
    credits: stage.startingCredits + (doctrine.startingCredits || 0), kills: 0, leaks: 0,
    earlyCallCredits: 0, commandPoints: 35, maxCommandPoints: 100,
    abilityCooldowns: Object.fromEntries(Object.keys(DEFENSE_ABILITIES).map((id) => [id, 0])),
    selectedNodeId: null, nodes: battlefield.nodes.map((node) => ({ ...node })), towers: [], enemies: [], projectiles: [], effects: [], hazards: [], pendingSpawns: [], events: [],
    nextEnemyId: 1, nextTowerId: 1, nextProjectileId: 1, nextEffectId: 1, nextHazardId: 1,
  };
}

export function focusDefenseEnemy(state,id) {
  if (state.phase!=="wave" || !state.enemies.some(enemy=>enemy.id===id && enemy.hp>0))return false;
  state.focusId = state.focusId===id ? null : id;
  emit(state,"defenseFocusChanged",{id:state.focusId});
  return true;
}

export function selectDefenseNode(state, nodeId) {
  if (!state.nodes.some((node) => node.id === nodeId)) return false;
  state.selectedNodeId = nodeId; emit(state, "defenseNodeSelected", { nodeId }); return true;
}

export function buildDefenseTower(state, towerType) {
  if (!DEFENSE_TOWER_IDS.includes(towerType) || !state.selectedNodeId || state.finished) return false;
  const definition = DEFENSE_TOWER_DEFINITIONS[towerType];
  const node = state.nodes.find((candidate) => candidate.id === state.selectedNodeId);
  const occupied = state.towers.find((tower) => tower.nodeId === state.selectedNodeId);
  if (!node || occupied || state.credits < definition.cost) return false;
  state.credits -= definition.cost;
  state.towers.push({ id: `defense-tower-${state.nextTowerId++}`, nodeId: node.id, type: towerType, rank: 1, specialization: null, targetPriority: "first", invested: definition.cost, x: node.x, y: node.y, angle: -Math.PI / 2, cooldown: 0.25, attackTimer: 0, targetId: null, jammed:0,totalDamage:0,kills:0 });
  emit(state, "defenseTowerBuilt", { nodeId: node.id, towerType, x:node.x,y:node.y,cost: definition.cost });
  return true;
}

export function upgradeDefenseTower(state) {
  const tower = state.towers.find((candidate) => candidate.nodeId === state.selectedNodeId);
  if (!tower || tower.rank >= 3 || state.finished) return false;
  const baseCost = DEFENSE_TOWER_DEFINITIONS[tower.type].cost;
  const cost = Math.round(baseCost * (0.7 + tower.rank * 0.45));
  if (state.credits < cost) return false;
  state.credits -= cost; tower.invested += cost; tower.rank += 1; tower.cooldown = Math.min(tower.cooldown, 0.2);
  emit(state, "defenseTowerUpgraded", { towerId: tower.id, rank: tower.rank, cost });
  return true;
}

// A temporary combat order for fully built defenses. This expense is
// deliberately excluded from the sale value of the installation.
export function boostDefenseTower(state) {
  const tower=state.towers.find(candidate=>candidate.nodeId===state.selectedNodeId);
  if(!tower || tower.rank!==3 || state.phase!=="wave" || state.finished || !state.enemies.some(e=>e.hp>0)
    || tower.boostDelay>0 || tower.jammed>0 || state.credits<BOOST_COST)return false;
  state.credits-=BOOST_COST;
  tower.boost=8;
  tower.boostDelay=20;
  tower.cooldown=0;
  emit(state,"defenseTowerBoosted",{towerId:tower.id,x:tower.x,y:tower.y});
  return true;
}

export function specializeDefenseTower(state, specializationId) {
  const tower = state.towers.find((candidate) => candidate.nodeId === state.selectedNodeId);
  const branches = tower ? DEFENSE_TOWER_DEFINITIONS[tower.type].branches : null;
  if (!tower || tower.rank < 2 || tower.specialization || !Object.hasOwn(branches,specializationId) || state.finished) return false;
  tower.specialization = specializationId;
  emit(state, "defenseTowerSpecialized", { towerId: tower.id, towerType: tower.type, specializationId });
  return true;
}

export function cycleDefenseTargetPriority(state) {
  const tower = state.towers.find((candidate) => candidate.nodeId === state.selectedNodeId);
  if (!tower || state.finished) return false;
  const current = DEFENSE_TARGET_PRIORITIES.indexOf(tower.targetPriority);
  tower.targetPriority = DEFENSE_TARGET_PRIORITIES[(current + 1) % DEFENSE_TARGET_PRIORITIES.length];
  emit(state, "defenseTargetPriorityChanged", { towerId: tower.id, targetPriority: tower.targetPriority });
  return true;
}

export function sellDefenseTower(state) {
  const index = state.towers.findIndex((candidate) => candidate.nodeId === state.selectedNodeId);
  if (index < 0 || state.finished) return false;
  const tower = state.towers[index];
  const refund = saleValue(state,tower);
  for (const enemy of state.enemies) if (enemy.cast?.targetId===tower.id) enemy.cast=null;
  state.credits += refund; state.towers.splice(index, 1);
  emit(state, "defenseTowerSold", { towerId: tower.id, towerType: tower.type, refund });
  return true;
}

function saleValue(state,tower) {
  return state.phase==="intermission" && state.waveIndex===0 ? tower.invested : Math.round(tower.invested*.65);
}
function activeOrder(state,id) {
  const def=DEFENSE_ABILITIES[id];
  if(id==="orbitalStrike" && state.protocols.includes("uplink"))return {...def,cost:30,cooldown:11};
  if(id==="empSweep" && state.protocols.includes("deepFreeze"))return {...def,cooldown:14,detail:"모든 적을 5초간 정지"};
  return def;
}
export const ORBITAL_RADIUS=195;

export function activateDefenseAbility(state, abilityId, point) {
  if(!Object.hasOwn(DEFENSE_ABILITIES,abilityId) || state.choices.length)return false;
  const ability = activeOrder(state,abilityId);
  if (!ability || state.finished || state.commandPoints < ability.cost || state.abilityCooldowns[abilityId] > 0) return false;
  const node = point || state.nodes.find((candidate) => candidate.id === state.selectedNodeId) || state.battlefield.core;
  if(abilityId!=="emergencyRepair" && !state.enemies.some(enemy=>enemy.hp>0))return false;
  if (abilityId === "orbitalStrike" && ((!point && !state.selectedNodeId) || !Number.isFinite(node.x) || !Number.isFinite(node.y)
      || node.x<0 || node.y<0 || node.x>DEFENSE_WIDTH || node.y>DEFENSE_HEIGHT ||
      !state.enemies.some(enemy=>enemy.hp>0 && distanceSquared(node,enemy)<=ORBITAL_RADIUS**2))) return false;
  state.commandPoints -= ability.cost;
  if (abilityId === "empSweep") {
    for (const enemy of state.enemies) {
      enemy.stunTimer = Math.max(enemy.stunTimer, (enemy.role === "siegeWalker" ? 1.7 : 3)+(state.protocols.includes("deepFreeze")?2:0));
      if(enemy.role==="sniper") disrupt(state,enemy);
    }
    pushEffect(state, { kind: "emp", life: 0.9, maxLife: 0.9, x: state.battlefield.core.x, y: state.battlefield.core.y, radius: 680 });
  } else if (abilityId === "orbitalStrike") {
    for (const enemy of state.enemies) if (enemy.hp > 0 && distanceSquared(node, enemy) <= ORBITAL_RADIUS**2) damageEnemy(state, enemy, enemy.role === "siegeWalker" ? 650 : 900, "orbitalStrike", null, { armorPiercing: true });
    pushEffect(state, { kind: "orbital", life: 0.8, maxLife: 0.8, x: node.x, y: node.y, radius: ORBITAL_RADIUS });
  } else {
    const amount = Math.min(6, state.maxBaseHp - state.baseHp);
    if (amount <= 0) {state.commandPoints += ability.cost; return false;}
    state.baseHp += amount;
    pushEffect(state, { kind: "repair", life: 0.75, maxLife: 0.75, x: state.battlefield.core.x, y: state.battlefield.core.y, radius: 120 });
    emit(state, "defenseCoreRepaired", { amount, source: "command" });
  }
  state.abilityCooldowns[abilityId] = ability.cooldown;
  emit(state, "defenseAbilityActivated", { abilityId, x: node.x, y: node.y, cost: ability.cost });
  return true;
}

function callBonus(state) {
  return state.intermission > 0
    ? Math.max(1, Math.round(state.intermission * 2.2 * (state.doctrine.earlyWaveBonus || 1) * (state.stage.order === 1 ? 1.25 : 1)))
    : 0;
}
export function startDefenseWave(state) {
  if (state.finished || state.phase !== "intermission" || !state.readyToStart || state.choices.length) return false;
  queueWave(state, callBonus(state)); return true;
}

export function stepDefense(state, dt = DEFENSE_FIXED_STEP) {
  if (!state || state.finished || state.choices.length || !Number.isFinite(dt) || dt <= 0) return state;
  const safeDt = Math.min(0.05, dt); state.time += safeDt;
  for (const id of Object.keys(state.abilityCooldowns)) state.abilityCooldowns[id] = Math.max(0, state.abilityCooldowns[id] - safeDt);
  for (let index = state.effects.length - 1; index >= 0; index -= 1) { state.effects[index].life -= safeDt; if (state.effects[index].life <= 0) state.effects.splice(index, 1); }
  if (state.phase === "intermission") {
    if (state.intermission > 0) { state.intermission = Math.max(0, state.intermission - safeDt); if (state.intermission <= 0 && state.readyToStart) queueWave(state); }
    return state;
  }
  if (state.phase !== "wave") return state;
  state.waveElapsed += safeDt;
  while (state.pendingSpawns.length && state.pendingSpawns[0].at <= state.waveElapsed) {
    const spawn = state.pendingSpawns.shift(); state.enemies.push(createEnemy(state, spawn.role, spawn.pathIndex, spawn.sequence, spawn.elite));
  }
  updateTowers(state, safeDt); updateProjectiles(state, safeDt); updateHazards(state, safeDt); updateEnemies(state, safeDt);
  if (state.baseHp <= 0) {
    state.phase = "defeat"; state.finished = true;
    emit(state, "defenseDefeat", { stageId: state.stage.id, wave: state.waveIndex + 1, kills: state.kills, time: state.time });
    return state;
  }
  finishWaveIfNeeded(state); return state;
}

export function drainDefenseEvents(state) { const events = state.events.slice(); state.events.length = 0; return events; }

export function getDefenseHud(state) {
  const tower = state.towers.find((candidate) => candidate.nodeId === state.selectedNodeId) || null;
  const stats = tower ? getDefenseTowerStats(tower,state.doctrine,state.protocols) : null;
  const branches = tower ? Object.values(DEFENSE_TOWER_DEFINITIONS[tower.type].branches) : [];
  const current = state.plans[state.waveIndex];
  const active = state.enemies.filter(enemy=>enemy.hp>0);
  const focus=active.find(enemy=>enemy.id===state.focusId);
  const casting=active.filter(enemy=>enemy.cast).sort((a,b)=>a.cast.remaining-b.cast.remaining);
  const threat=casting[0];
  const laneCounts = [0,0,0];
  for (const spawn of state.pendingSpawns)laneCounts[spawn.pathIndex]++;
  for (const enemy of active)laneCounts[enemy.pathIndex]++;
  const nextWaveIndex = clamp(state.waveIndex + (state.phase === "wave" ? 1 : 0), 0, state.stage.waveCounts.length - 1);
  const earlyCallBonus = callBonus(state);
  return {
    mode: "defense", stageId: state.stageId, stageName: state.stage.name, doctrineId: state.doctrineId, doctrineName: state.doctrine.name,
    phase: state.phase, wave: state.waveIndex + 1, totalWaves: state.stage.waveCounts.length,
    waveProgress: state.phase === "wave" ? clamp(1 - (state.enemies.length + state.pendingSpawns.length) / Math.max(1, state.waveSpawnTotal), 0, 1) : 0,
    baseHp: state.baseHp, maxBaseHp: state.maxBaseHp, credits: state.credits, kills: state.kills, leaks: state.leaks,
    liveEnemies: state.enemies.length + state.pendingSpawns.length, eliteEnemies: state.enemies.filter((enemy) => enemy.elite).length,
    readyToStart: state.readyToStart, intermission: state.intermission, earlyCallBonus, selectedNodeId: state.selectedNodeId,
    commandPoints: state.commandPoints, maxCommandPoints: state.maxCommandPoints,
    abilities: Object.keys(DEFENSE_ABILITIES).map(id=>activeOrder(state,id)).map((ability) => ({ ...ability, cooldownRemaining: state.abilityCooldowns[ability.id], ready: state.commandPoints >= ability.cost && state.abilityCooldowns[ability.id] <= 0 && (ability.id==="emergencyRepair"?state.baseHp<state.maxBaseHp:active.length>0) })),
    currentWave: current.roles, nextWave: state.plans[nextWaveIndex].roles,
    currentName:current.name, nextName:state.plans[nextWaveIndex].name, tip:current.tip,
    lanes:state.phase==="wave"?laneCounts:current.lanes,
    choices:state.choices, protocols:state.protocols.slice(), interrupts:state.interrupts,
    focusName:focus?ENEMY_DEFINITIONS[focus.role].label:null,
    threat:threat?{id:threat.id,role:threat.role,remaining:threat.cast.remaining,focused:threat.id===state.focusId,total:casting.length}:null,
    towerCount:state.towers.length,
    pads:state.nodes.map(({id})=>{
      const placed=state.towers.find(unit=>unit.nodeId===id);
      return {id,type:placed?.type??null,rank:placed?.rank??0,jammed:placed?.jammed>0};
    }),
    systems:DEFENSE_TOWER_IDS.map(type=>state.towers.filter(tower=>tower.type===type).length),
    selectedTower: tower ? {
      id: tower.id, type: tower.type, rank: tower.rank, maxRank: 3, specialization: tower.specialization,
      targetPriority: tower.targetPriority, targetId: tower.targetId, sellRefund: saleValue(state,tower),
      jammed:tower.jammed,totalDamage:Math.round(tower.totalDamage),kills:tower.kills,
      boost:tower.boost||0,boostDelay:tower.boostDelay||0,canBoost:tower.rank===3 && active.length>0 && !(tower.boostDelay>0) && tower.jammed<=0 && state.credits>=BOOST_COST,
      range: Math.round(stats.range), damage: Math.round(stats.damage), cooldown: Number(stats.cooldown.toFixed(2)), branches,
    } : null,
    towers: DEFENSE_TOWER_IDS.map((id) => ({ ...DEFENSE_TOWER_DEFINITIONS[id], affordable: state.credits >= DEFENSE_TOWER_DEFINITIONS[id].cost })),
  };
}

export function getDefenseResult(state) {
  const ace = state.towers.slice().sort((a,b)=>b.totalDamage-a.totalDamage)[0];
  const coreRatio = state.baseHp / Math.max(1, state.maxBaseHp);
  const score = Math.max(0, Math.round(state.kills * 120 + state.earlyCallCredits * 20 + state.baseHp * 500 - state.leaks * 300));
  const rank = state.phase !== "victory" ? "D" : coreRatio >= 0.85 && state.leaks <= 1 ? "S" : coreRatio >= 0.62 ? "A" : coreRatio >= 0.35 ? "B" : "C";
  return {
    mode: "defense", status: state.phase, stageId: state.stageId, doctrineId: state.doctrineId,
    interrupts:state.interrupts, protocols:state.protocols.slice(), laneLeaks:state.laneLeaks.slice(),
    ace:ace?{name:DEFENSE_TOWER_DEFINITIONS[ace.type].name,pad:ace.nodeId.slice(-2),damage:Math.round(ace.totalDamage),kills:ace.kills}:null,
    waves: state.waveIndex + (state.phase === "victory" ? 1 : 0), totalWaves: state.stage.waveCounts.length,
    kills: state.kills, leaks: state.leaks, coreHp: state.baseHp, maxCoreHp: state.maxBaseHp, earlyCallCredits: state.earlyCallCredits,
    score, rank, time: state.time, runId: `${state.stageId}-${Math.round(state.time * 1000)}-${state.kills}`,
  };
}
