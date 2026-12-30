import { planRage, rageAngles, bossCue, PERFECT_PARRY, PARRY_BUFFER, CONTACT_GRACE } from './bossTiming.js';
import { resolveSortieRoster } from '../game/content/sortieFormation.js';
import { configureSignalEncounter } from '../operations/signalRun.js';
import { fieldGate, fieldUnit, fieldWave, missionReinforcements, fieldReadout } from './fieldDirector.js';
import { updateFieldGun, reverseVolley } from './fieldGun.js';
import { noteTerrainInterception, stepTerrainInteractions } from './terrainInteractions.js';
import { takeAction } from './actionBuffer.js';
import { createRelay, tickRelay, armRelay, passRelay, relayActive, noxChargeTime, comboColor } from './relay.js';
import { YUNA_MANUAL_ACTIVE_ABILITIES, fireHarpoons, registerHarpoonHit, castYunaSkill, updateYunaEffects, sonarTarget } from './yunaCombat.js';
import {
  createResonance, resonanceHud, resonanceCooldown, tickResonance, chargeResonance, recordChainKill,
  beginResonanceDash, perfectDodge, releaseYunaPulse,
} from './resonance.js';
import { getRegion } from '../game/content/campaign.js';
import { TERMINAL_COMBAT_CONFIGS } from '../game/content/terminalCampaign.js';
import { createTerminalObjective, stepTerminalObjective, getTerminalHud } from './terminalObjectives.js';
import { counterAtSocket } from './keyMission.js';
import { beginTerminalBossPattern, stepTerminalBossPattern, recordTerminalBossHistory } from './terminalBossPatterns.js';
import { beginHelioReturn, stepHelioReturn, noteHelioDash, pressHelioParry } from './helioTiming.js';
import { noteChronoDash, pressChronoParry } from './chronoTiming.js';
import { createRegionalPattern, recordArchivePath, isRingGap, positionSpiral } from './bossChoreography.js';
import { midBossEntrance, midBossEvent, midBossDamage, updateMidBoss } from './midBossCombat.js';
import { hasRegionalTerrain, terrainContact, constrainTerrainActor, steerTerrainEnemy, createTerrainState, activeTerrainSites, damageTerrainStructure } from '../game/content/regionalTerrain.js';
import {
  BOSS_PATTERNS,
  REGION_BOSS_PATTERNS,
  REGION_MID_BOSS_PROFILES,
} from "../game/content/combatCatalog.js";
import {
  getCharacterAbilityUnlockState,
  sanitizeCharacterSkillRanks,
} from "../game/content/characterSkills.js";

export { BOSS_PATTERNS, REGION_BOSS_PATTERNS, REGION_MID_BOSS_PROFILES, YUNA_MANUAL_ACTIVE_ABILITIES };
const YUNA_API = Object.freeze({ emit, addText, damageArea, commitManualAbility, confirmCombo });
const OPERATIVE_IDS = Object.freeze(["aegis", "mika", "vesper", "nox", "yuna"]);

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const WORLD_WIDTH = 1920;
export const WORLD_HEIGHT = 1080;
export const EXPEDITION_WORLD_WIDTH = 4096;
export const EXPEDITION_WORLD_HEIGHT = 4096;

const TAU = Math.PI * 2;
const ARENA = Object.freeze({ left: 34, right: 1246, top: 34, bottom: 686 });
const BOSS_ARENA = Object.freeze({ left: 54, right: WORLD_WIDTH - 54, top: 54, bottom: WORLD_HEIGHT - 54 });
const EXPEDITION_ARENA = Object.freeze({
  left: 144,
  right: EXPEDITION_WORLD_WIDTH - 144,
  top: 144,
  bottom: EXPEDITION_WORLD_HEIGHT - 144,
});
const LEGACY_INITIAL_SWARM = 36;
const EXPEDITION_INITIAL_SWARM = 8;
const EXPEDITION_ENTRY_GRACE_DURATION = 4.5;
const EXPEDITION_ENTRY_RAMP_END = 10;
const EXPEDITION_ENTRY_ADAPTIVE_CAP = 14;
const EXPEDITION_ENTRY_POST_ENGAGEMENT = 3;
const EXPEDITION_ENTRY_DAMAGE_FLOOR = 0.35;
const DEFAULT_ENEMY_BUDGET = 1000;
const FIRST_REGION_ENEMY_BUDGET = 300;
const ENEMY_HEALTH_MULTIPLIER = 3;
const MINIMAP_ENEMY_SAMPLE_CAP = 24;
const MINIMAP_GATE_SAMPLE_CAP = 8;
const MAX_LIVE_ENEMIES = 220;
const MAX_PROJECTILES = 620;
const MAX_ENEMY_PROJECTILES = 360;
const MAX_PARTICLES = 320;
const MAX_PICKUPS = 220;
const ROUTE_HEALING_KITS = 14;
const GRID_SIZE = 96;
const LEGACY_WORLD_SIZE = Object.freeze({ width: GAME_WIDTH, height: GAME_HEIGHT });
const BOSS_WORLD_SIZE = Object.freeze({ width: WORLD_WIDTH, height: WORLD_HEIGHT });
const EXPEDITION_WORLD_SIZE = Object.freeze({ width: EXPEDITION_WORLD_WIDTH, height: EXPEDITION_WORLD_HEIGHT });
const FIRE_TIMER_KEYS = Object.freeze(["pulse", "scatter", "rail", "rocket", "sword", "wave", "titan", "flash", "storm", "halo", "vector", "warrant", "harpoon"]);
const FLOOR_ELLIPSE = Object.freeze({ x: 640, y: 360, rx: 555, ry: 292 });
const EXPEDITION_FLOOR_ELLIPSE = Object.freeze({ x: 960, y: 540, rx: 840, ry: 460 });
const EXPEDITION_ROUTE_LENGTH = 25000;
const EXPEDITION_CORRIDOR = EXPEDITION_ARENA;
const EXPEDITION_DEEP_PURSUIT_DISTANCE = 720;
const EXPEDITION_PURSUIT_SPEED_MULTIPLIER = 1.12;
const ENEMY_SEPARATION_GAP = 6;
const ENEMY_SEPARATION_PASSES = 18;
const ENEMY_SEPARATION_DIRECTIONS_X = Object.freeze([1, 0.70710678, 0, -0.70710678, -1, -0.70710678, 0, 0.70710678]);
const ENEMY_SEPARATION_DIRECTIONS_Y = Object.freeze([0, 0.70710678, 1, 0.70710678, 0, -0.70710678, -1, -0.70710678]);
const EXPEDITION_SPAWN_GATES = Object.freeze([
  Object.freeze({ id: "east", offsetX: 480, offsetY: 0 }),
  Object.freeze({ id: "south-east", offsetX: 340, offsetY: 340 }),
  Object.freeze({ id: "south", offsetX: 0, offsetY: 480 }),
  Object.freeze({ id: "south-west", offsetX: -340, offsetY: 340 }),
  Object.freeze({ id: "west", offsetX: -480, offsetY: 0 }),
  Object.freeze({ id: "north-west", offsetX: -340, offsetY: -340 }),
  Object.freeze({ id: "north", offsetX: 0, offsetY: -480 }),
  Object.freeze({ id: "north-east", offsetX: 340, offsetY: -340 }),
]);
const EXPEDITION_TRACES = Object.freeze([
  Object.freeze({ id: "rook", distance: 4800, x: 1220, y: 1180, kind: "helmet", beat: "rook-trace" }),
  Object.freeze({ id: "nyx", distance: 13200, x: 2920, y: 1380, kind: "weapon", beat: "nyx-trace" }),
  Object.freeze({ id: "moss", distance: 21800, x: 2048, y: 2980, kind: "body", beat: "moss-trace" }),
]);
const EXPEDITION_TRACE_REVEAL_OFFSETS = Object.freeze({
  rook: Object.freeze({ x: 156, y: -74 }),
  nyx: Object.freeze({ x: -164, y: 62 }),
  moss: Object.freeze({ x: 138, y: 92 }),
});
const SURGE_WAVES = Object.freeze([
  Object.freeze({ warnAt: 8, startAt: 8.72, warningLead: 0.72, count: 14, rate: 12, label: "근접 추격대 · WAVE I" }),
  Object.freeze({ warnAt: 24, startAt: 24.76, warningLead: 0.76, count: 22, rate: 14, label: "근접 증원대 · WAVE II" }),
  Object.freeze({ warnAt: 44, startAt: 44.82, warningLead: 0.82, count: 34, rate: 16, label: "소총 지원대 · WAVE III" }),
  Object.freeze({ warnAt: 68, startAt: 68.88, warningLead: 0.88, count: 52, rate: 18, label: "혼성 타격대 · WAVE IV" }),
  Object.freeze({ warnAt: 96, startAt: 96.94, warningLead: 0.94, count: 79, rate: 22, label: "원거리 봉쇄대 · WAVE V" }),
  Object.freeze({ warnAt: 128, startAt: 129, warningLead: 1, count: 120, rate: 26, label: "소버린 공세 · WAVE VI" }),
  Object.freeze({ warnAt: 164, startAt: 165.06, warningLead: 1.06, count: 180, rate: 32, label: "중장거리 포화 · WAVE VII" }),
  Object.freeze({ warnAt: 204, startAt: 205.12, warningLead: 1.12, count: 220, rate: 38, label: "최대 전력 투입 · WAVE VIII" }),
  Object.freeze({ warnAt: 248, startAt: 249.2, warningLead: 1.2, count: 400, rate: 44, label: "종말 공세 · FINAL WAVE" }),
]);

const OVERDRIVE_THRESHOLDS = Object.freeze([0.48, 0.72, 0.88]);
const FIRST_REWARD_EARLIEST = 6.4;
const FIRST_REWARD_DEADLINE = 9.6;
const REWARD_COMBAT_INTERVAL = 5.4;
const MAX_BATCH_REWARD_RANKS = 3;
const BOSS_CONTACT_STUN = 0.8;
const BOSS_CONTACT_COOLDOWN = 1.4;
const ROUTE_CLEAR_WARNING_DURATION = 1.2;
const ROUTE_CLEAR_PANIC_DURATION = 1.6;
const WRONG_ENGINE_GROGGY_DURATION = 2.6;
const WRONG_ENGINE_GROGGY_MULTIPLIER = 2.5;
const SUICIDE_ARM_DURATION = 0.95;
const SUICIDE_ELITE_ARM_DURATION = 0.82;
const SUICIDE_TRIGGER_RADIUS = 112;
const SUICIDE_ELITE_TRIGGER_RADIUS = 138;
const SUICIDE_BLAST_RADIUS = 126;
const SUICIDE_ELITE_BLAST_RADIUS = 156;

const combatRegions = Object.freeze({
  ...TERMINAL_COMBAT_CONFIGS,
  "wrong-engine-core": Object.freeze({
    id: "wrong-engine-core",
    chapterId: "chapter-01",
    bossName: "THE WRONG ENGINE",
    enemyBudget: FIRST_REGION_ENEMY_BUDGET,
    bossHp: getRegion("wrong-engine-core").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE",
    chamber: "THE ENGINE CHAMBER",
    deploymentBeat: "deployment",
    encounterBeat: "engine-encounter",
    victoryBeat: "engine-destroyed",
    traces: true,
    difficultyScalar: 1,
  }),
  "glass-dune": Object.freeze({
    id: "glass-dune",
    chapterId: "chapter-02",
    bossName: "MIRROR TYRANT",
    enemyBudget: getRegion("glass-dune").enemyBudget,
    bossHp: getRegion("glass-dune").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE",
    chamber: "BURIED SOLAR OBSERVATORY",
    deploymentBeat: "glass-dune-deployment",
    encounterBeat: "glass-dune-encounter",
    victoryBeat: "glass-dune-destroyed",
    traces: false,
    difficultyScalar: 1.35,
  }),
  "abyssal-archive": Object.freeze({
    id: "abyssal-archive",
    chapterId: "chapter-02",
    bossName: "DROWNED ORACLE",
    enemyBudget: DEFAULT_ENEMY_BUDGET,
    bossHp: getRegion("abyssal-archive").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE",
    chamber: "ABYSSAL MEMORY VAULT",
    deploymentBeat: "abyssal-archive-deployment",
    encounterBeat: "abyssal-archive-encounter",
    victoryBeat: "abyssal-archive-destroyed",
    traces: false,
    difficultyScalar: 1.7,
  }),
  "neon-foundry": Object.freeze({
    id: "neon-foundry", chapterId: "chapter-03", bossName: "FORGE COLOSSUS", enemyBudget: 1100, bossHp: getRegion("neon-foundry").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE", chamber: "FORGE COLOSSUS ASSEMBLY PIT",
    deploymentBeat: "deployment", encounterBeat: "neon-foundry-encounter", victoryBeat: "neon-foundry-destroyed",
    traces: false, enemyVisualSet: "neon-foundry", difficultyScalar: 2.15,
  }),
  "storm-spire": Object.freeze({
    id: "storm-spire", chapterId: "chapter-03", bossName: "TEMPEST WYRM", enemyBudget: 1150, bossHp: getRegion("storm-spire").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE", chamber: "TEMPEST EYE",
    deploymentBeat: "deployment", encounterBeat: "storm-spire-encounter", victoryBeat: "storm-spire-destroyed",
    traces: false, enemyVisualSet: "storm-spire", difficultyScalar: 2.7,
  }),
  "gene-vault": Object.freeze({
    id: "gene-vault", chapterId: "chapter-03", bossName: "PALE ARCHON", enemyBudget: 1200, bossHp: getRegion("gene-vault").boss.maxHp,
    objective: "ELIMINATE CURRENT WAVE", chamber: "ARCHON INCUBATION VAULT",
    deploymentBeat: "deployment", encounterBeat: "gene-vault-encounter", victoryBeat: "gene-vault-destroyed",
    traces: false, enemyVisualSet: "gene-vault", difficultyScalar: 3.35,
  }),
});

export const REGION_COMBAT_CONFIGS = Object.freeze(Object.fromEntries(
  Object.entries(combatRegions).map(([id, config]) => [id, Object.freeze({ ...config, midBoss: getRegion(id).midBoss })])
));

const BOSS_PARRY_WINDOW = 1.5;
const BOSS_PARRY_SLOW_SCALE = 0.16;
const BOSS_PARRY_ELIGIBLE = Object.freeze(new Set([
  "rings",
  "multiCharge",
  "prismLattice",
  "refractionSweep",
  "memorySpiral",
  "depthCollapse",
  "undertow",
]));
// One escalating defusal leaves room for each outer sector's signature attacks.
const OUTER_DEFUSAL = Object.freeze({ "neon-foundry": 0, "storm-spire": 1, "gene-vault": 2 });
const BOSS_BOMB_THRESHOLDS = Object.freeze([0.55, 0.3, 0.12]);
const BOSS_BOMB_COUNTS = Object.freeze([2, 3, 4]);
const BOSS_BOMB_SIREN_DURATION = 1.15;
const BOSS_BOMB_ACTIVE_DURATIONS = Object.freeze([12, 16, 20]);
const BOSS_BOMB_SLOW_SCALE = BOSS_PARRY_SLOW_SCALE;
const BOSS_BOMB_RETALIATION_DURATION = 0.92;
const BOSS_BOMB_RETALIATION_TRACKING = 9.5;
const BOSS_BOMB_ARMOR_DURATION = 9;
const BOSS_BOMB_ARMOR_DAMAGE_MULTIPLIER = 0.16;
const PROJECTILE_DAMAGE_SOURCES = Object.freeze(new Set([
  "pulse", "pulseOverdrive", "scatter", "scatterMaster", "rail", "rocket",
  "crescentWave", "mikaHaloBlade", "mikaHaloCarnival", "noxWarrantThread", "sonarHarpoon",
  "vesperVectorNeedle", "vesperLockLance", "vesperVectorCorona",
]));
const MELEE_DAMAGE_SOURCES = Object.freeze(new Set(["swordSlash", "titanEdge", "flashRend", "bladeStorm"]));
const ALLY_DAMAGE_SOURCES = Object.freeze(new Set([
  "drone", "sentry", "suppressorAlly", "droneDeploy", "sentryDeploy", "suppressorDeploy",
  "yunaPulse",
]));

export const REGION_ENEMY_PROFILES = Object.freeze({
  ...Object.fromEntries(['eclipse-relay', 'ark-transit', 'sovereign-throne'].map((id, index) => [id, Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 1, suppressor: 7, brute: 2 }), offset: index }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 2, suppressor: 6, brute: 2 }), offset: index + 3 }),
  })])),
  "wrong-engine-core": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 6, suppressor: 3, brute: 1 }), offset: 0 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 5, suppressor: 3, brute: 2 }), offset: 2 }),
  }),
  "glass-dune": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 2, suppressor: 3, brute: 5 }), offset: 1 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 1, suppressor: 3, brute: 6 }), offset: 3 }),
  }),
  "abyssal-archive": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 8, suppressor: 1, brute: 1 }), offset: 2 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 7, suppressor: 2, brute: 1 }), offset: 4 }),
  }),
  "neon-foundry": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 3, suppressor: 5, brute: 2 }), offset: 1 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 2, suppressor: 5, brute: 3 }), offset: 5 }),
  }),
  "storm-spire": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 5, suppressor: 2, brute: 3 }), offset: 2 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 4, suppressor: 2, brute: 4 }), offset: 6 }),
  }),
  "gene-vault": Object.freeze({
    opening: Object.freeze({ weights: Object.freeze({ hunter: 3, suppressor: 5, brute: 2 }), offset: 3 }),
    reinforcement: Object.freeze({ weights: Object.freeze({ hunter: 3, suppressor: 4, brute: 3 }), offset: 7 }),
  }),
});

const ENEMY_TYPE_ORDER = Object.freeze(["hunter", "suppressor", "brute"]);

export const MANUAL_ACTIVE_ABILITIES = Object.freeze({
  empPulse: Object.freeze({ id: "empPulse", key: "Q", name: "EMP PULSE", baseCooldown: 18 }),
  aegisWard: Object.freeze({ id: "aegisWard", key: "E", name: "AEGIS WARD", baseCooldown: 28 }),
  stratosRun: Object.freeze({ id: "stratosRun", key: "F", name: "STRATOS RUN", baseCooldown: 34 }),
  helixTempest: Object.freeze({ id: "helixTempest", key: "R", name: "HELIX TEMPEST", baseCooldown: 72 }),
});
export const SWORD_MANUAL_ACTIVE_ABILITIES = Object.freeze({
  empPulse: Object.freeze({ id: "spectralSwordArray", key: "Q", name: "SPECTRAL SWORD ARRAY", nameKo: "환검진", baseCooldown: 6 }),
  aegisWard: Object.freeze({ id: "phantomRend", key: "E", name: "PHANTOM REND", nameKo: "유령 참격", baseCooldown: 9 }),
  stratosRun: Object.freeze({ id: "imperialSwordDomain", key: "F", name: "IMPERIAL SWORD DOMAIN", nameKo: "천검 영역", baseCooldown: 15 }),
  helixTempest: Object.freeze({ id: "heavenfallExecution", key: "R", name: "HEAVENFALL EXECUTION", nameKo: "천검 낙하", baseCooldown: 45 }),
});
export const MIKA_MANUAL_ACTIVE_ABILITIES = Object.freeze({
  empPulse: Object.freeze({ id: "prismRicochet", key: "Q", name: "PRISM RICOCHET", nameKo: "프리즘 연무", baseCooldown: 12 }),
  aegisWard: Object.freeze({ id: "ribbonVortex", key: "E", name: "RIBBON VORTEX", nameKo: "리본 와류", baseCooldown: 18 }),
  stratosRun: Object.freeze({ id: "cometDuet", key: "F", name: "COMET DUET", nameKo: "쌍성 질주", baseCooldown: 27 }),
  helixTempest: Object.freeze({ id: "heartbeatCarnival", key: "R", name: "HEARTBEAT CARNIVAL", nameKo: "심장박동 카니발", baseCooldown: 74 }),
});
export const VESPER_MANUAL_ACTIVE_ABILITIES = Object.freeze({
  empPulse: Object.freeze({ id: "vectorStep", key: "Q", name: "VECTOR STEP", nameKo: "벡터 스텝", baseCooldown: 18 }),
  aegisWard: Object.freeze({ id: "zeroMark", key: "E", name: "ZERO MARK", nameKo: "제로 마크", baseCooldown: 28 }),
  stratosRun: Object.freeze({ id: "railBurst", key: "F", name: "RAIL BURST", nameKo: "레일 버스트", baseCooldown: 34 }),
  helixTempest: Object.freeze({ id: "deadline", key: "R", name: "DEADLINE", nameKo: "데드라인", baseCooldown: 72 }),
});
export const NOX_MANUAL_ACTIVE_ABILITIES = Object.freeze({
  empPulse: Object.freeze({ id: "censorGrid", key: "Q", name: "CENSOR GRID", nameKo: "검열 격자", baseCooldown: 14 }),
  aegisWard: Object.freeze({ id: "nullAppeal", key: "E", name: "NULL APPEAL", nameKo: "항소 무효", baseCooldown: 22 }),
  stratosRun: Object.freeze({ id: "redWarrant", key: "F", name: "RED WARRANT", nameKo: "적색 영장", baseCooldown: 30 }),
  helixTempest: Object.freeze({ id: "finalDecree", key: "R", name: "FINAL DECREE", nameKo: "최종 판결", baseCooldown: 70 }),
});
const MANUAL_ABILITY_KEYS = Object.freeze(["empPulse", "aegisWard", "stratosRun", "helixTempest"]);
const MANUAL_INPUT_FIELDS = Object.freeze(["empPulsePressed", "aegisWardPressed", "stratosRunPressed", "helixTempestPressed"]);

function manualAbilityDefinitionsFor(characterId, aegisWeaponId = "pulse-rifle") {
  if (characterId === "mika") return MIKA_MANUAL_ACTIVE_ABILITIES;
  if (characterId === "vesper") return VESPER_MANUAL_ACTIVE_ABILITIES;
  if (characterId === "nox") return NOX_MANUAL_ACTIVE_ABILITIES;
  if (characterId === "yuna") return YUNA_MANUAL_ACTIVE_ABILITIES;
  return aegisWeaponId === "beam-sword"
    ? SWORD_MANUAL_ACTIVE_ABILITIES
    : MANUAL_ACTIVE_ABILITIES;
}

function createManualAbilityBank(definitions) {
  return Object.fromEntries(MANUAL_ABILITY_KEYS.map((ability) => [ability, {
    cooldown: 0,
    maxCooldown: definitions[ability].baseCooldown,
  }]));
}

function createManualAbilityBanks(aegisWeaponId) {
  return Object.fromEntries(OPERATIVE_IDS.map(id => [id, createManualAbilityBank(manualAbilityDefinitionsFor(id, aegisWeaponId))]));
}

function normalizeManualAbilityBank(bank, definitions) {
  const normalized = bank && typeof bank === "object" ? bank : {};
  for (const ability of MANUAL_ABILITY_KEYS) {
    const definition = definitions[ability];
    const entry = normalized[ability];
    if (!entry || typeof entry !== "object") {
      normalized[ability] = { cooldown: 0, maxCooldown: definition.baseCooldown };
      continue;
    }
    entry.cooldown = Math.max(0, finite(entry.cooldown));
    entry.maxCooldown = Math.max(0, finite(entry.maxCooldown, definition.baseCooldown));
    if (entry.maxCooldown <= 0) entry.maxCooldown = definition.baseCooldown;
  }
  return normalized;
}

function ensureManualAbilityBanks(state) {
  const requestedCharacterId = state.player?.characterId;
  const characterId = sanitizeCharacterId(requestedCharacterId);
  const aegisWeaponId = state.player?.aegisWeaponId ?? state.player?.mainWeaponId ?? "pulse-rifle";
  if (!state.manualAbilityBanks || typeof state.manualAbilityBanks !== "object") {
    const banks = createManualAbilityBanks(aegisWeaponId);
    // Older runtime snapshots only contain the active `manualAbilities`
    // object. Preserve that cooldown bank and initialize the reserve cleanly.
    if (state.manualAbilities && typeof state.manualAbilities === "object") {
      banks[characterId] = normalizeManualAbilityBank(
        state.manualAbilities,
        manualAbilityDefinitionsFor(characterId, aegisWeaponId),
      );
    }
    state.manualAbilityBanks = banks;
  }
  for (const ownerId of OPERATIVE_IDS) {
    state.manualAbilityBanks[ownerId] = normalizeManualAbilityBank(
      state.manualAbilityBanks[ownerId],
      manualAbilityDefinitionsFor(ownerId, aegisWeaponId),
    );
  }
  // Keep the original field as a compatibility alias for renderers and
  // probes that expect the active character's Q/E/F/R state at this path.
  state.manualAbilities = state.manualAbilityBanks[characterId];
  return state.manualAbilities;
}

function manualAbilityBankFor(state, characterId) {
  ensureManualAbilityBanks(state);
  return state.manualAbilityBanks[sanitizeCharacterId(characterId)];
}

const ENEMY_DATA = Object.freeze({
  hunter: Object.freeze({ role: "suicideDrone", hp: 38, speed: 118, radius: 22, damage: 78, xp: 4, color: "#ff526d" }),
  suppressor: Object.freeze({ role: "rifleman", hp: 68, speed: 64, radius: 27, damage: 10, xp: 7, color: "#f3ab42" }),
  brute: Object.freeze({ role: "sniper", hp: 132, speed: 48, radius: 36, damage: 44, xp: 10, color: "#d93955" }),
  siegeWalker: Object.freeze({ role: "siegeWalker", hp: 720, speed: 34, radius: 58, damage: 36, xp: 32, color: "#ff435f" }),
});

export const REWARD_DEFINITIONS = Object.freeze({
  haloMatrix: Object.freeze({ id: "haloMatrix", category: "weapon", name: "PRISM HALO MATRIX", koreanName: "프리즘 링 동기화", description: "미카의 링블레이드를 강화합니다. 랭크가 오르면 두 발씩 쏘고 더 많은 적을 관통합니다." }),
  scatter: Object.freeze({ id: "scatter", category: "weapon", name: "SCATTER ARRAY", koreanName: "산탄 배열", description: "산탄을 부채꼴로 쏴 가까운 적을 한꺼번에 맞힙니다." }),
  rail: Object.freeze({ id: "rail", category: "weapon", name: "RAIL LANCE", koreanName: "관통 레일탄", description: "일렬로 늘어선 적을 꿰뚫는 레일탄을 쏩니다." }),
  rocket: Object.freeze({ id: "rocket", category: "weapon", name: "ROCKET POD", koreanName: "유도 폭발탄", description: "적이 모인 곳으로 유도 로켓을 쏩니다. 폭발에 휘말린 적도 피해를 받습니다." }),
  orbit: Object.freeze({ id: "orbit", category: "weapon", name: "ORBIT BLADES", koreanName: "궤도 칼날", description: "칼날이 주위를 돌며 다가오는 적을 벱니다." }),
  crescentWave: Object.freeze({ id: "crescentWave", category: "weapon", name: "CRESCENT WAVE", koreanName: "초승달 검기", description: "검기를 날려 일직선상의 적을 관통합니다." }),
  titanEdge: Object.freeze({ id: "titanEdge", category: "weapon", name: "TITAN EDGE", koreanName: "거대 검신", description: "검이 잠시 거대해져 주변의 적을 한 번에 휩씁니다." }),
  flashRend: Object.freeze({ id: "flashRend", category: "weapon", name: "FLASH REND", koreanName: "섬광 돌진참", description: "조준한 방향으로 돌진하며 경로에 있는 적을 벱니다." }),
  bladeStorm: Object.freeze({ id: "bladeStorm", category: "weapon", name: "BLADE STORM", koreanName: "환검 폭풍", description: "여러 번 회전하며 검을 휘둘러 포위한 적을 밀어냅니다." }),
  damage: Object.freeze({ id: "damage", category: "skill", name: "OVERCHARGE", koreanName: "화력 증폭", description: "랭크마다 모든 무기와 지원기의 기본 피해가 25%씩 증가합니다." }),
  fireRate: Object.freeze({ id: "fireRate", category: "skill", name: "CLOCK SURGE", koreanName: "가속 격발", description: "공격 간격이 16% 줄어듭니다. 연사 속도 상한을 넘으면 초과분의 일부가 피해로 바뀝니다." }),
  multishot: Object.freeze({ id: "multishot", category: "skill", name: "FORKED BARREL", koreanName: "다중 탄두", description: "기본 공격 때마다 펄스탄을 한 발 더 쏩니다." }),
  shield: Object.freeze({ id: "shield", category: "skill", name: "AEGIS LAYER", koreanName: "재생 방벽", description: "보호막의 최대치가 40 늘어나고 즉시 가득 찹니다." }),
  dash: Object.freeze({ id: "dash", category: "skill", name: "PHASE DRIVE", koreanName: "위상 대시", description: "랭크마다 대시 대기시간이 0.28초 줄고 무적 시간이 0.05초 늘어납니다." }),
  regen: Object.freeze({ id: "regen", category: "skill", name: "NANO REPAIR", koreanName: "나나이트 수복", description: "랭크마다 초당 체력 회복량이 1.8 증가합니다." }),
  edgeReach: Object.freeze({ id: "edgeReach", category: "skill", name: "EDGE RESONANCE", koreanName: "검신 공명", description: "모든 검술의 사거리와 충격 피해가 증가합니다." }),
  edgeGuard: Object.freeze({ id: "edgeGuard", category: "skill", name: "PARRY SHEATH", koreanName: "수호 검집", description: "검으로 적을 벨 때마다 방벽이 조금씩 충전됩니다." }),
  prismTempo: Object.freeze({ id: "prismTempo", category: "skill", name: "PRISM TEMPO", koreanName: "프리즘 템포", description: "링블레이드로 적을 맞히면 미카의 스킬 대기시간이 줄어듭니다. 칼날의 관통력도 높아집니다." }),
  heartGuard: Object.freeze({ id: "heartGuard", category: "skill", name: "HEART GUARD", koreanName: "하트 가드", description: "미카가 스킬로 적을 맞히면 프리즘 방벽이 회복됩니다." }),
  chain: Object.freeze({ id: "chain", category: "skill", name: "ARC CASCADE", koreanName: "연쇄 전격", description: "번개가 가까운 적에게 옮겨 갑니다. 3랭크에 도달하면 전장 폭풍으로 진화합니다." }),
  nova: Object.freeze({ id: "nova", category: "skill", name: "ZERO-POINT NOVA", koreanName: "영점 충격파", description: "주기적으로 충격파를 일으킵니다. 3랭크부터는 화면 전체에 두 번씩 폭발을 일으킵니다." }),
  airstrike: Object.freeze({ id: "airstrike", category: "skill", name: "SKYFALL SUPPORT", koreanName: "공중 폭격", description: "적이 모인 곳을 연속으로 폭격합니다. 3랭크부터 폭탄을 15발 이상 떨어뜨립니다." }),
  omegaLaser: Object.freeze({ id: "omegaLaser", category: "skill", name: "OMEGA LASER", koreanName: "오메가 레이저", description: "조준한 방향으로 레이저를 쏩니다. 최고 랭크에서는 넓은 광선이 전장을 가로지릅니다." }),
  drone: Object.freeze({ id: "drone", category: "ally", name: "HUNTER DRONE", koreanName: "추적 드론", description: "드론이 멀리 있는 적을 추적합니다. 랭크가 오르면 장갑도 뚫습니다." }),
  sentry: Object.freeze({ id: "sentry", category: "ally", name: "LANCE ESCORT", koreanName: "관통 호위기", description: "전투원 곁을 지키며 두 발씩 쏩니다. 2랭크부터 적을 관통합니다." }),
  suppressor: Object.freeze({ id: "suppressor", category: "ally", name: "SUPPRESSOR WISP", koreanName: "억제 지원기", description: "지원기가 주기적으로 EMP를 방출해 주변 적에게 피해를 주고 움직임을 늦춥니다." }),
});

export const RIFLE_REWARD_POOLS = Object.freeze({
  weapon: Object.freeze(["scatter", "rail", "rocket", "orbit"]),
  skill: Object.freeze(["airstrike", "omegaLaser", "chain", "nova", "damage", "fireRate", "multishot", "shield", "dash", "regen"]),
  ally: Object.freeze(["drone", "sentry", "suppressor"]),
});

export const SWORD_REWARD_POOLS = Object.freeze({
  weapon: Object.freeze(["crescentWave", "titanEdge", "flashRend", "bladeStorm"]),
  skill: Object.freeze(["edgeReach", "edgeGuard", "damage", "fireRate", "shield", "dash", "regen"]),
  ally: RIFLE_REWARD_POOLS.ally,
});

export const MIKA_REWARD_POOLS = Object.freeze({
  weapon: Object.freeze(["haloMatrix", "orbit"]),
  skill: Object.freeze(["prismTempo", "heartGuard", "chain", "nova", "damage", "fireRate", "shield", "dash", "regen"]),
  ally: RIFLE_REWARD_POOLS.ally,
});

const MAX_REWARD_RANK = Object.freeze({
  haloMatrix: 5,
  scatter: 5, rail: 5, rocket: 5, orbit: 5,
  crescentWave: 5, titanEdge: 5, flashRend: 5, bladeStorm: 5,
  chain: 3, nova: 3, airstrike: 3, omegaLaser: 3,
  damage: 5, fireRate: 5, multishot: 4, shield: 4, dash: 4, regen: 4, edgeReach: 4, edgeGuard: 4,
  prismTempo: 4, heartGuard: 4,
  drone: 4, sentry: 4, suppressor: 4,
});

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function finite(value, fallback = 0) {
  return Number.isFinite(value) ? value : fallback;
}

function normalize(x, y, fallbackX = 1, fallbackY = 0) {
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length < 0.00001) return { x: fallbackX, y: fallbackY };
  return { x: x / length, y: y / length };
}

function activeArena(state) {
  if (!state?.expedition) return ARENA;
  return state.phase === "boss" ? BOSS_ARENA : EXPEDITION_ARENA;
}

function activeWorldSize(state) {
  if (state?.expedition) return state.phase === "swarm" ? EXPEDITION_WORLD_SIZE : BOSS_WORLD_SIZE;
  return LEGACY_WORLD_SIZE;
}

function hasMeaningfulExpeditionInput(input) {
  if (!input) return false;
  const movement = Math.hypot(finite(input.moveX), finite(input.moveY)) >= 0.18
    || input.up || input.down || input.left || input.right;
  const action = input.dashPressed || input.tagPressed || input.parryPressed
    || MANUAL_INPUT_FIELDS.some((field) => input[field]);
  return Boolean(movement || action);
}

function expeditionEntryRampEnd(state) {
  if (!state?.expedition) return EXPEDITION_ENTRY_RAMP_END;
  if (state.expedition.entryEngagedAt === null) return EXPEDITION_ENTRY_ADAPTIVE_CAP;
  const engagedAt = Number(state.expedition.entryEngagedAt);
  if (!Number.isFinite(engagedAt)) return EXPEDITION_ENTRY_ADAPTIVE_CAP;
  return Math.min(
    EXPEDITION_ENTRY_ADAPTIVE_CAP,
    Math.max(EXPEDITION_ENTRY_RAMP_END, engagedAt + EXPEDITION_ENTRY_POST_ENGAGEMENT),
  );
}

function expeditionEntryDamageScale(state) {
  const rampEnd = expeditionEntryRampEnd(state);
  if (!state?.expedition || state.phase !== "swarm" || finite(state.time) >= rampEnd) return 1;
  const rampDuration = rampEnd - EXPEDITION_ENTRY_GRACE_DURATION;
  const rampProgress = clamp(
    (finite(state.time) - EXPEDITION_ENTRY_GRACE_DURATION) / Math.max(0.001, rampDuration),
    0,
    1,
  );
  return EXPEDITION_ENTRY_DAMAGE_FLOOR + (1 - EXPEDITION_ENTRY_DAMAGE_FLOOR) * rampProgress;
}

function getOpeningProtection(state) {
  const rampEnd = expeditionEntryRampEnd(state);
  const engagedAt = state?.expedition?.entryEngagedAt;
  const engaged = engagedAt !== null && engagedAt !== undefined && Number.isFinite(Number(engagedAt));
  const active = Boolean(state?.expedition && state.phase === "swarm" && finite(state.time) < rampEnd);
  return {
    active,
    adaptive: active && rampEnd > EXPEDITION_ENTRY_RAMP_END,
    engaged,
    graceRemaining: active ? Math.max(0, EXPEDITION_ENTRY_GRACE_DURATION - finite(state.time)) : 0,
    remaining: active ? Math.max(0, rampEnd - finite(state.time)) : 0,
    damageScale: active ? expeditionEntryDamageScale(state) : 1,
  };
}

export function getEnemyPressureCap(state) {
  if (!state?.expedition) return MAX_LIVE_ENEMIES;
  const openingCount = EXPEDITION_INITIAL_SWARM;
  const levelPressure = clamp((finite(state.player?.level, 1) - 1) * 4, 0, 36);
  const clearPressure = clamp(finite(state.killedEnemies) / Math.max(1, finite(state.enemyBudget, DEFAULT_ENEMY_BUDGET)) * 62, 0, 62);
  const timePressure = clamp(finite(state.time) / 300 * 12, 0, 12);
  const wavePressure = clamp(finite(state.surgeIndex) * 18, 0, 144);
  return Math.round(clamp(
    openingCount + levelPressure + clearPressure + timePressure + wavePressure,
    openingCount,
    MAX_LIVE_ENEMIES,
  ));
}

export function getSniperLockCap(state) {
  if (!state?.expedition) return 5;
  const clearProgress = clamp(finite(state.killedEnemies) / Math.max(1, finite(state.enemyBudget, DEFAULT_ENEMY_BUDGET)), 0, 1);
  if (clearProgress < 0.4) return 2;
  if (clearProgress < 0.72) return 4;
  return 7;
}

function activeBossFloor(state) {
  return state?.expedition ? EXPEDITION_FLOOR_ELLIPSE : FLOOR_ELLIPSE;
}

function xpRequirementForLevel(level) {
  if (level <= 1) return 84;
  return Math.round(60 + Math.pow(level, 1.32) * 24);
}

function rayToEllipseBoundary(floor, x, y, direction, padding = 0) {
  const rx = Math.max(1, floor.rx - padding);
  const ry = Math.max(1, floor.ry - padding);
  const ox = x - floor.x;
  const oy = y - floor.y;
  const a = (direction.x * direction.x) / (rx * rx) + (direction.y * direction.y) / (ry * ry);
  const b = 2 * ((ox * direction.x) / (rx * rx) + (oy * direction.y) / (ry * ry));
  const c = (ox * ox) / (rx * rx) + (oy * oy) / (ry * ry) - 1;
  const discriminant = Math.max(0, b * b - 4 * a * c);
  const rootA = (-b + Math.sqrt(discriminant)) / (2 * a);
  const rootB = (-b - Math.sqrt(discriminant)) / (2 * a);
  const distance = Math.max(rootA, rootB, 0);
  return {
    x: floor.x + clamp(ox + direction.x * distance, -rx, rx),
    y: floor.y + clamp(oy + direction.y * distance, -ry, ry),
    distance,
  };
}

function compact(array, keep) {
  let write = 0;
  for (let read = 0; read < array.length; read += 1) {
    const value = array[read];
    if (keep(value)) array[write++] = value;
  }
  array.length = write;
}

function keepAliveEntity(entity) {
  return !entity.dead;
}

function keepEnemyPresentation(enemy) {
  return !enemy.dead || enemy.deathTimer > 0;
}

function keepPositiveLife(entity) {
  return entity.life > 0;
}

function keepIncompleteLane(lane) {
  return lane.phase !== "done";
}

function emit(state, type, payload = {}) {
  if (type === "scenario" && state.signalRun) return;
  if (state.events.length >= 180) state.events.shift();
  state.events.push({ type, time: state.time, ...payload });
}

function addText(state, text, x, y, color = "#f8f4e8", scale = 1) {
  if (state.texts.length >= 70) state.texts.shift();
  state.texts.push({ text, x, y, color, scale, life: 1, maxLife: 1, vy: -30 });
}

function addParticle(state, x, y, color, speed = 140, life = 0.45, size = 4) {
  if (state.particles.length >= MAX_PARTICLES) return;
  const angle = state.random() * TAU;
  const velocity = speed * (0.35 + state.random() * 0.65);
  state.particles.push({
    x,
    y,
    vx: Math.cos(angle) * velocity,
    vy: Math.sin(angle) * velocity,
    color,
    size: size * (0.65 + state.random() * 0.7),
    life,
    maxLife: life,
  });
}

function burst(state, x, y, color, count, speed = 190, life = 0.55, size = 5) {
  const available = Math.max(0, MAX_PARTICLES - state.particles.length);
  const amount = Math.min(count, available);
  for (let index = 0; index < amount; index += 1) addParticle(state, x, y, color, speed, life, size);
}

const GATE_DIRECTIONS = ['동','남동','남','남서','서','북서','북','북동'];
function deploymentGate(state, index) {
  let direction = fieldGate(state, index);
  const arena = EXPEDITION_CORRIDOR;
  // Re-evaluate the same safe gate for the forecast and for deployment.
  for (let pass = 0; pass < 8; pass++) {
    const { offsetX, offsetY } = EXPEDITION_SPAWN_GATES[direction];
    const dx = clamp(state.player.x + offsetX, arena.left + 90, arena.right - 90) - state.player.x;
    const dy = clamp(state.player.y + offsetY, arena.top + 90, arena.bottom - 90) - state.player.y;
    if (Math.hypot(dx, dy) >= 365) break;
    direction = (direction + 3) % 8;
  }
  return direction;
}

function edgeSpawn(state, index) {
  if (state.expedition) {
    const gate = EXPEDITION_SPAWN_GATES[deploymentGate(state, index)];
    const slot = state.expedition.mission ? index % 4 + 2 : index % 8;
    // Each eight-unit gate burst uses a rotated two-column formation. The
    // gate itself cycles around all eight compass directions so pressure can
    // enter the square arena from any side instead of only from the right.
    const slotColumn = slot % 2;
    const slotRow = Math.floor(slot / 2);
    const outward = normalize(gate.offsetX, gate.offsetY);
    const tangentX = -outward.y;
    const tangentY = outward.x;
    const depth = (slotColumn - 0.5) * 104;
    const spread = (slotRow - 1.5) * 112;
    const gateX = clamp(state.player.x + gate.offsetX, EXPEDITION_CORRIDOR.left + 90, EXPEDITION_CORRIDOR.right - 90);
    const gateY = clamp(state.player.y + gate.offsetY, EXPEDITION_CORRIDOR.top + 90, EXPEDITION_CORRIDOR.bottom - 90);
    const x = clamp(gateX + outward.x * depth + tangentX * spread, EXPEDITION_CORRIDOR.left + 54, EXPEDITION_CORRIDOR.right - 54);
    const y = clamp(gateY + outward.y * depth + tangentY * spread, EXPEDITION_CORRIDOR.top + 54, EXPEDITION_CORRIDOR.bottom - 54);
    const gateActive = state.spawnPortals.some((portal) => portal.gateId === gate.id && portal.life > 0.32);
    if (slot === 0 || !gateActive) {
      state.spawnPortals.push({
        id: ++state.nextEntityId,
        type: "spawnGate",
        gateId: gate.id,
        x: gateX,
        y: gateY,
        life: 1.35,
        maxLife: 1.35,
      });
      emit(state, "spawnGate", { gate: gate.id, x: gateX, y: gateY });
    }
    return {
      x,
      y,
      gateId: gate.id,
      gateSlot: slot,
    };
  }
  const side = index % 4;
  const padding = 10 + state.random() * 24;
  // The authored map has exactly four open entry ramps. Keeping every spawn
  // inside these corridors makes the collision contract match the artwork:
  // the surrounding machinery is scenery, never a traversable spawn surface.
  if (side === 0) return { x: FLOOR_ELLIPSE.x + (state.random() - 0.5) * 150, y: ARENA.top + padding };
  if (side === 1) return { x: ARENA.right - padding, y: FLOOR_ELLIPSE.y + (state.random() - 0.5) * 120 };
  if (side === 2) return { x: FLOOR_ELLIPSE.x + (state.random() - 0.5) * 150, y: ARENA.bottom - padding };
  return { x: ARENA.left + padding, y: FLOOR_ELLIPSE.y + (state.random() - 0.5) * 120 };
}

function chooseEnemyType(state, index) {
  if (state.expedition) return fieldUnit(state,index);
  const {weights,offset} = index < LEGACY_INITIAL_SWARM ? state.enemyProfile.opening : state.enemyProfile.reinforcement;
  const totalWeight = ENEMY_TYPE_ORDER.reduce((total, type) => total + Math.max(0, finite(weights[type])), 0);
  if (totalWeight <= 0) return "hunter";
  let slot = ((index * 7 + finite(offset)) % totalWeight + totalWeight) % totalWeight;
  for (const type of ENEMY_TYPE_ORDER) {
    const weight = Math.max(0, finite(weights[type]));
    if (slot < weight) return type;
    slot -= weight;
  }
  return "hunter";
}

function spawnEnemy(state) {
  if (state.spawnedEnemies >= state.enemyBudget || state.enemies.length >= getEnemyPressureCap(state)) return false;
  const spawnIndex = state.spawnedEnemies;
  const type = chooseEnemyType(state, spawnIndex);
  const base = ENEMY_DATA[type];
  const elite = spawnIndex > 0 && spawnIndex % 29 === 0;
  const datasetProgress = clamp(spawnIndex / Math.max(1, state.enemyBudget - 1), 0, 1);
  const scale = elite ? 1.3 : 1;
  const difficultyScalar = Math.max(1, finite(state.difficultyScalar, 1));
  // Avoid multiplying the same region tier into density, HP and incoming
  // damage at full strength while the first two upgrades are still locked.
  const waves = state.expedition && !state.expedition.mission && !state.signalRun;
  const growth = difficultyScalar - 1;
  const armor = waves ? 1 + growth * (.22 + .58 * datasetProgress) : difficultyScalar;
  const threat = waves ? (type === "hunter" ? .60 : .88) * (1 + growth * (.26 + .2 * datasetProgress)) : difficultyScalar;
  const hpScale = ENEMY_HEALTH_MULTIPLIER * armor * (elite ? 2.35 : 1) * (1 + datasetProgress * 0.45);
  const point = edgeSpawn(state, spawnIndex);
  state.enemies.push({
    id: ++state.nextEntityId,
    type,
    visualSet: state.enemyVisualSet,
    combatRole: base.role,
    x: point.x,
    y: point.y,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: base.radius * scale,
    hp: base.hp * hpScale,
    maxHp: base.hp * hpScale,
    speed: base.speed * (elite ? 1.08 : 1) * (1 + datasetProgress * 0.12) * (1 + (difficultyScalar - 1) * 0.055),
    damage: base.damage * threat * (elite ? 1.55 : 1) * (1 + datasetProgress * 0.22),
    xp: Math.round(base.xp * Math.sqrt(difficultyScalar) * (elite ? 2.5 : 1)),
    color: base.color,
    elite,
    dead: false,
    hitFlash: 0,
    attackCooldown: state.random() * 0.8,
    shootCooldown: 0.5 + state.random(),
    burstShots: 0,
    burstTimer: 0,
    aimTimer: 0,
    aimDuration: 0,
    lockedAimX: 0,
    lockedAimY: 0,
    lockedStartX: 0,
    lockedStartY: 0,
    slow: 0,
    disabledTimer: 0,
    selfDestructArmed: false,
    selfDestructTimer: 0,
    selfDestructDuration: elite ? SUICIDE_ELITE_ARM_DURATION : SUICIDE_ARM_DURATION,
    selfDestructTriggerRadius: elite ? SUICIDE_ELITE_TRIGGER_RADIUS : SUICIDE_TRIGGER_RADIUS,
    selfDestructBlastRadius: elite ? SUICIDE_ELITE_BLAST_RADIUS : SUICIDE_BLAST_RADIUS,
    orbitHitCooldown: 0,
    animationState: "spawn",
    animationTimer: 0.24,
    attackState: "idle",
    attackTimer: 0,
    recoil: 0,
    hitStun: 0,
    deathTimer: 0,
    moveBlend: 0,
    spawnGateId: point.gateId ?? null,
    spawnDelay: state.expedition
      ? spawnIndex < EXPEDITION_INITIAL_SWARM
        ? 0.08 + finite(point.gateSlot) * 0.008
        : 0.38 + finite(point.gateSlot) * 0.025
      : 0,
    spawnDuration: state.expedition ? 0.58 : 0,
  });
  state.spawnedEnemies += 1;
  return true;
}

function spawnRouteMidBoss(state) {
  const definition = state.expedition?.midBoss?.definition;
  if (!definition || state.expedition.midBoss.spawned) return false;
  const { x, y } = midBossEntrance(state, EXPEDITION_SPAWN_GATES, EXPEDITION_ARENA);
  const difficultyScalar = Math.max(1, finite(state.difficultyScalar, 1));
  // Each profile is tuned for the upgrades available at its actual intercept.
  const hp = definition.maxHp;
  const enemy = {
    id: ++state.nextEntityId,
    type: "midboss",
    midBossId: definition.id,
    combatRole: definition.combatRole,
    visualSet: state.enemyVisualSet,
    isMidBoss: true,
    name: definition.name,
    koreanName: definition.koreanName,
    x, y, vx: 0, vy: 0, angle: Math.atan2(state.player.y - y, state.player.x - x), radius: 74,
    hp, maxHp: hp, speed: 124, damage: 24 * difficultyScalar, xp: Math.round(180 * Math.sqrt(difficultyScalar)), color: definition.color, elite: true,
    dead: false, hitFlash: 0, attackCooldown: 0.2, shootCooldown: 0.45,
    burstShots: 0, burstTimer: 0, aimTimer: 0, aimDuration: 0,
    lockedAimX: 0, lockedAimY: 0, lockedStartX: 0, lockedStartY: 0,
    slow: 0, disabledTimer: 0, selfDestructArmed: false, selfDestructTimer: 0,
    selfDestructDuration: 0, selfDestructTriggerRadius: 0, selfDestructBlastRadius: 0,
    orbitHitCooldown: 0, animationState: "spawn", animationTimer: 0.6,
    attackState: "idle", attackTimer: 0, recoil: 0, hitStun: 0,
    deathTimer: 0, moveBlend: 0, spawnGateId: "midboss-lock", spawnDelay: 0.7, spawnDuration: 0.7,
    signature: definition.signature ?? null,
    specialState: "idle", specialTimer: 0, specialDuration: 0, specialCooldown: 0.32,
    activePattern: null, patternIndex: 0, strafeDirection: 1, breakValue: 0,
    damageReserve: hp * .105, counterReady: false,
  };
  state.enemies.push(enemy);
  state.expedition.midBoss.spawned = true;
  state.expedition.midBoss.enemyId = enemy.id;
  state.expedition.objective = `${definition.koreanName} 격파`;
  emit(state, "midBossEncounter", { ...midBossEvent(enemy), maxHp: hp });
  return true;
}

function spawnInitialSwarm(state) {
  const openingCount = state.expedition ? EXPEDITION_INITIAL_SWARM : LEGACY_INITIAL_SWARM;
  const count = Math.min(openingCount, state.enemyBudget, getEnemyPressureCap(state));
  for (let index = 0; index < count; index += 1) spawnEnemy(state);
}

function spawnRouteHealingKits(state) {
  if (!state.expedition) return;
  const centerX = EXPEDITION_WORLD_WIDTH * 0.5;
  const centerY = EXPEDITION_WORLD_HEIGHT * 0.5;
  for (let index = 0; index < ROUTE_HEALING_KITS; index += 1) {
    const angle = TAU * ((index + 0.35 + (state.random() - 0.5) * 0.18) / ROUTE_HEALING_KITS);
    const radius = 720 + (index % 3) * 360 + state.random() * 120;
    state.healthKits.push({
      id: ++state.nextEntityId,
      type: "healthKit",
      x: clamp(centerX + Math.cos(angle) * radius, EXPEDITION_CORRIDOR.left + 50, EXPEDITION_CORRIDOR.right - 50),
      y: clamp(centerY + Math.sin(angle) * radius, EXPEDITION_CORRIDOR.top + 50, EXPEDITION_CORRIDOR.bottom - 50),
      radius: 25,
      heal: 92,
      age: state.random() * 2,
      dead: false,
    });
  }
}

function sanitizeCombatBonuses(value) {
  const source = value && typeof value === "object" ? value : {};
  return Object.freeze({
    damageMultiplier: clamp(finite(source.damageMultiplier, 1), 1, 1.5),
    xpGainMultiplier: clamp(finite(source.xpGainMultiplier, 1), 1, 1.5),
    moveSpeedMultiplier: clamp(finite(source.moveSpeedMultiplier, 1), 1, 1.35),
    fireRateMultiplier: clamp(finite(source.fireRateMultiplier, 1), 1, 1.4),
    rifleDamageMultiplier: clamp(finite(source.rifleDamageMultiplier, 1), 1, 1.6),
    swordDamageMultiplier: clamp(finite(source.swordDamageMultiplier, 1), 1, 1.7),
    maxHpFlat: clamp(finite(source.maxHpFlat, 0), 0, 240),
    healingMultiplier: clamp(finite(source.healingMultiplier, 1), 1, 1.6),
  });
}

function sanitizeMainWeaponId(value) {
  return value === "beam-sword" ? "beam-sword" : "pulse-rifle";
}

function sanitizeCharacterId(value) {
  return OPERATIVE_IDS.includes(value) ? value : "aegis";
}

function characterDisplayName(characterId) {
  return sanitizeCharacterId(characterId).toUpperCase();
}

function activeWeaponId(characterId, aegisWeaponId) {
  if (characterId === "yuna") return "sonarHarpoon";
  if (characterId === "vesper" || characterId === "nox") return "pulse-rifle";
  return aegisWeaponId;
}

function characterSpeedMultiplier(characterId) {
  if (characterId === "mika") return 1.08;
  if (characterId === "vesper") return 1.12;
  if (characterId === "nox") return 1.06;
  if (characterId === "yuna") return 1.04;
  return 1;
}

function characterDamageMultiplier(characterId) {
  if (characterId === "vesper") return 1.16;
  if (characterId === "nox") return 1.11;
  return 1;
}

function characterFireInterval(characterId) {
  if (characterId === "vesper") return 1 / 1.08;
  if (characterId === "nox") return 1 / 1.03;
  return 1;
}

function weaponOutput(characterId, weaponId, bonuses) {
  if (characterId === "mika") return Math.max(bonuses.rifleDamageMultiplier, bonuses.swordDamageMultiplier);
  return (weaponId === "beam-sword" ? bonuses.swordDamageMultiplier : bonuses.rifleDamageMultiplier)
    * characterDamageMultiplier(characterId);
}

function createPlayer(combatBonuses, mainWeaponId, characterId, mikaUnlocked, vesperUnlocked, noxUnlocked, yunaUnlocked, partyCharacterIds) {
  const bonuses = sanitizeCombatBonuses(combatBonuses);
  const tagRoster = resolveSortieRoster({ characterId, partyCharacterIds, mikaUnlocked, vesperUnlocked, noxUnlocked, yunaUnlocked });
  const safeCharacterId = tagRoster[0];
  const fieldLeadCharacterId = safeCharacterId;
  const aegisWeaponId = sanitizeMainWeaponId(mainWeaponId);
  const weaponId = activeWeaponId(safeCharacterId, aegisWeaponId);
  const maxHp = ({ vesper: 320, nox: 338, yuna: 344 }[safeCharacterId] || 360) + bonuses.maxHpFlat;
  return {
    name: characterDisplayName(safeCharacterId),
    characterId: safeCharacterId,
    fieldLeadCharacterId,
    reserveCharacterId: tagRoster.length > 1 ? tagRoster[1] : null,
    tagRoster,
    mikaUnlocked: Boolean(mikaUnlocked),
    vesperUnlocked: Boolean(vesperUnlocked),
    noxUnlocked: Boolean(noxUnlocked),
    yunaUnlocked: Boolean(yunaUnlocked),
    yunaEcho: 0,
    yunaEchoMax: 4,
    yunaShield: 0,
    yunaShieldTimer: 0,
    tagCooldown: 0,
    tagCooldownMax: 10,
    mainWeaponId: weaponId,
    aegisWeaponId,
    weaponDamageMultiplier: weaponOutput(safeCharacterId, weaponId, bonuses),
    pulseSalvo: 0,
    x: GAME_WIDTH * 0.5,
    y: GAME_HEIGHT * 0.5,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 15,
    speed: 245 * bonuses.moveSpeedMultiplier * characterSpeedMultiplier(safeCharacterId),
    hp: maxHp,
    maxHp,
    shield: 0,
    shieldMax: 0,
    shieldDelay: 0,
    aegisWardShield: 0,
    aegisWardShieldMax: 0,
    aegisWardTimer: 0,
    aegisWardDuration: 0,
    aegisWardDamageReduction: 0,
    level: 1,
    xp: 0,
    nextXp: xpRequirementForLevel(1),
    damageMultiplier: bonuses.damageMultiplier,
    // Equipment grants shots per second. Fire timers consume seconds per shot.
    fireRateMultiplier: characterFireInterval(safeCharacterId) / bonuses.fireRateMultiplier,
    xpGainMultiplier: bonuses.xpGainMultiplier,
    healingMultiplier: bonuses.healingMultiplier,
    baseCombatBonuses: bonuses,
    multishot: 1,
    regen: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashMax: 2.35,
    dashDuration: 0.16,
    dashSpeed: 790,
    dashInvulnerability: 0.46,
    dashX: 1,
    dashY: 0,
    invulnerability: 2.5,
    hitFlash: 0,
    stunTimer: 0,
    stunDuration: 0,
    hitStun: 0,
    recoil: 0,
    attackState: "idle",
    attackTimer: 0,
    animationState: "idle",
    animationTimer: 0,
    deathTimer: 0,
    moveBlend: 0,
    dashBlend: 0,
    dead: false,
    fireTimers: Object.fromEntries(FIRE_TIMER_KEYS.map(key => [key, 0])),
    vesperVectorSequence: 0,
    noxWarrantSequence: [],
    noxBossWarrant: 0,
    swordCombo: 0,
    orbitAngle: 0,
    orbitMasterTimer: 0,
    overdriveDamage: 1,
    overdriveHaste: 1,
    overdriveTier: 0,
    overdriveVolleyTimer: 0,
  };
}

function createBoss(regionConfig = REGION_COMBAT_CONFIGS["wrong-engine-core"]) {
  return {
    name: regionConfig.bossName,
    patterns: REGION_BOSS_PATTERNS[regionConfig.id] ?? BOSS_PATTERNS,
    active: false,
    x: GAME_WIDTH * 0.78,
    y: GAME_HEIGHT * 0.5,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: 70,
    hp: regionConfig.bossHp,
    maxHp: regionConfig.bossHp,
    stage: 1,
    hitFlash: 0,
    dead: false,
    patternCooldown: 1.6,
    patternIndex: 0,
    activePattern: null,
    parryWindow: null,
    parryEligibleCount: 0,
    bombSequence: null,
    bombSequenceTier: 0,
    bombArmorTimer: 0,
    bombArmorDuration: 0,
    bombArmorDamageMultiplier: BOSS_BOMB_ARMOR_DAMAGE_MULTIPLIER,
    siren: null,
    contactCooldown: 0,
    weakness: 0,
    groggy: 0,
    groggyDuration: 0,
    groggyMultiplier: 1,
    damageMultiplier: 1,
    transformTimer: 0,
    transformDuration: 1.8,
    phaseFlash: 0,
    alertPulses: 0,
    alertPulseTimer: 0,
    rageBurstCooldown: 5.5,
    rageVolley: 0,
    rageAfterPattern: -1,
    rageWarning: null,
    exposureDuration: 0,
    enrage: 1,
    orbitHitCooldown: 0,
    animationState: "idle",
    animationTimer: 0,
    attackState: "idle",
    attackTimer: 0,
    recoil: 0,
    hitStun: 0,
    deathTimer: 0,
    moveBlend: 0,
  };
}

export function createSwarmState({ random = Math.random, duration = 180, expedition = false, regionId = "wrong-engine-core", combatBonuses = {}, characterSkillRanks = {}, mainWeaponId = "pulse-rifle", characterId = "aegis", mikaUnlocked = true, vesperUnlocked = true, noxUnlocked = true, yunaUnlocked = false, partyCharacterIds = /** @type {readonly string[] | undefined} */ (undefined) } = {}) {
  const safeRandom = typeof random === "function" ? random : Math.random;
  const regionConfig = REGION_COMBAT_CONFIGS[regionId] ?? REGION_COMBAT_CONFIGS["wrong-engine-core"];
  const player = createPlayer(combatBonuses, mainWeaponId, characterId, mikaUnlocked, vesperUnlocked, noxUnlocked, yunaUnlocked, partyCharacterIds);
  const manualAbilityBanks = createManualAbilityBanks(player.aegisWeaponId);
  const state = {
    mode: "swarm",
    phase: "swarm",
    status: "running",
    duration: Math.max(30, finite(duration, 180)),
    time: 0,
    timeLeft: Math.max(30, finite(duration, 180)),
    phaseTime: 0,
    random: safeRandom,
    regionId: regionConfig.id,
    terrain: createTerrainState(regionConfig.id, expedition),
    difficultyScalar: Math.max(1, finite(regionConfig.difficultyScalar, 1)),
    enemyProfile: REGION_ENEMY_PROFILES[regionConfig.id] ?? REGION_ENEMY_PROFILES["wrong-engine-core"],
    enemyVisualSet: regionConfig.enemyVisualSet ?? "inner-network",
    chapterId: regionConfig.chapterId,
    regionObjective: regionConfig.objective,
    bossChamber: regionConfig.chamber,
    storyBeats: {
      deployment: regionConfig.deploymentBeat,
      encounter: regionConfig.encounterBeat,
      victory: regionConfig.victoryBeat,
    },
    player,
    resonance: createResonance(player, expedition && !combatBonuses?.signalContract ? combatBonuses?.yunaLink : 0),
    relay: createRelay(player),
    bufferedActions: {},
    characterSkillRanks: sanitizeCharacterSkillRanks(characterSkillRanks),
    boss: createBoss(regionConfig),
    aim: { x: GAME_WIDTH * 0.82, y: GAME_HEIGHT * 0.5 },
    aimX: GAME_WIDTH * 0.82,
    aimY: GAME_HEIGHT * 0.5,
    enemyBudget: expedition ? regionConfig.enemyBudget : DEFAULT_ENEMY_BUDGET,
    spawnedEnemies: 0,
    killedEnemies: 0,
    spawnAccumulator: 0,
    surgeIndex: 0,
    surgeQueued: 0,
    surgeSpawnAccumulator: 0,
    surgeWarning: null,
    activeSurge: null,
    phaseTransition: 0,
    expedition: expedition ? {
      distance: 0,
      routeLength: EXPEDITION_ROUTE_LENGTH,
      progress: 0,
      checkpointIndex: 0,
      objective: regionConfig.objective,
      mission: createTerminalObjective(regionConfig.id),
      reachedGate: false,
      clearTransition: null,
      entryPrompted: false,
      entryEngagedAt: null,
      awaitingBossEntry: false,
      autoBossEntry: false,
      bossEntryConfirmed: false,
      bossRoom: false,
      midBoss: regionConfig.midBoss
        ? { definition: regionConfig.midBoss, spawned: false, defeated: false, enemyId: null }
        : null,
      traces: regionConfig.traces ? EXPEDITION_TRACES.map((trace) => ({ ...trace, triggered: false })) : [],
    } : null,
    nextEntityId: 0,
    enemies: [],
    projectiles: [],
    enemyProjectiles: [],
    particles: [],
    telegraphs: [],
    beams: [],
    chains: [],
    shockwaves: [],
    spawnPortals: [],
    orbitals: [],
    airstrikes: [],
    empPulses: [],
    aegisWards: [],
    stratosRuns: [],
    helixTempests: [],
    bossBombBursts: [],
    swordEffects: [],
    swordManualAbilities: [],
    yunaEffects: [],
    allies: [],
    deployables: [],
    pickups: [],
    healthKits: [],
    texts: [],
    events: [],
    spatialGrid: new Map(),
    spatialBuckets: [],
    activeSpatialBuckets: [],
    spatialBounds: { minColumn: 0, maxColumn: -1, minRow: 0, maxRow: -1 },
    nearbyScratch: [],
    levelupPending: false,
    rewardOptions: [],
    rewardCycle: 0,
    levelFlow: {
      queuedLevels: 0,
      batchLevels: 0,
      nextOfferAt: FIRST_REWARD_EARLIEST,
      lastOfferAt: -Infinity,
      lastChoiceAt: -Infinity,
      firstDeadline: FIRST_REWARD_DEADLINE,
      combatInterval: REWARD_COMBAT_INTERVAL,
    },
    build: {
      weapons: { pulse: 1, haloMatrix: 0, scatter: 0, rail: 0, rocket: 0, orbit: 0, crescentWave: 0, titanEdge: 0, flashRend: 0, bladeStorm: 0 },
      skills: { damage: 0, fireRate: 0, multishot: 0, shield: 0, dash: 0, regen: 0, edgeReach: 0, edgeGuard: 0, prismTempo: 0, heartGuard: 0, chain: 0, nova: 0, airstrike: 0, omegaLaser: 0 },
      allies: { drone: 0, sentry: 0, suppressor: 0 },
    },
    lastChosenByCategory: { weapon: null, skill: null, ally: null },
    support: {
      chainCooldown: 0,
      chainCooldownMax: 0,
      novaCooldown: 0,
      novaCooldownMax: 0,
      airstrikeCooldown: 0,
      airstrikeCooldownMax: 0,
      omegaLaserCooldown: 0,
      omegaLaserCooldownMax: 0,
    },
    manualAbilityBanks,
    // Backward-compatible active-bank alias used by the renderer, HUD, and
    // older runtime probes. Tagging repoints it without merging cooldowns.
    manualAbilities: manualAbilityBanks[player.characterId],
    camera: { x: GAME_WIDTH * 0.5, y: GAME_HEIGHT * 0.5, zoom: 1.58 },
    stats: {
      kills: 0,
      bestChain: 0,
      perfectDodges: 0,
      fieldReversals: 0,
      resonanceBursts: 0,
      tags: 0, relayBursts: 0, skillCombos: 0,
      yunaPulses: 0,
      tidalEchoes: 0,
      directKills: 0,
      supportKills: 0,
      abilityKills: 0,
      environmentKills: 0,
      // `shots` / `hits` remain the result-screen aggregate, but are now
      // bounded attempts: eligible projectiles plus sword arcs, each counted
      // at most once even when they pierce or strike multiple targets.
      shots: 0,
      hits: 0,
      projectileShots: 0,
      projectileHits: 0,
      meleeAttacks: 0,
      meleeHits: 0,
      projectileDamageEvents: 0,
      meleeDamageEvents: 0,
      abilityDamageEvents: 0,
      allyDamageEvents: 0,
      damageDealt: 0,
      damageTaken: 0,
      levels: 1,
      rewardsChosen: 0,
      bossPatternsDodged: 0,
      bossPatternsHit: 0,
      peakEnemies: 0,
      skillsMastered: 0,
      ultimateCasts: 0,
      bossParries: 0,
      perfectParries: 0,
      rageCounters: 0,
      bossBreaches: 0,
      parryEscapes: 0,
      bossParryFailures: 0,
      bossBombsDefused: 0,
      bossBombFailures: 0,
      activeAbilityCasts: {
        empPulse: 0, aegisWard: 0, stratosRun: 0, helixTempest: 0,
        spectralSwordArray: 0, phantomRend: 0, imperialSwordDomain: 0, heavenfallExecution: 0,
        prismRicochet: 0, ribbonVortex: 0, cometDuet: 0, heartbeatCarnival: 0,
        vectorStep: 0, zeroMark: 0, railBurst: 0, deadline: 0,
        sonarBeacon: 0, rescueBuoy: 0, tidalTow: 0, whaleSong: 0,
      },
      overdriveTier: 0,
      batchedOverflowLevels: 0,
    },
    shake: 0,
    flash: 0,
    lastShotEvent: -10,
  };
  if (state.expedition) {
    state.player.invulnerability = Math.max(state.player.invulnerability, EXPEDITION_ENTRY_GRACE_DURATION);
    state.player.name = characterDisplayName(state.player.characterId);
    state.player.x = EXPEDITION_WORLD_WIDTH * 0.5;
    state.player.y = EXPEDITION_WORLD_HEIGHT * 0.5;
    state.boss.x = WORLD_WIDTH * 0.8;
    state.boss.y = WORLD_HEIGHT * 0.5;
    state.boss.radius = 110;
    state.aim.x = state.player.x + 600;
    state.aim.y = state.player.y;
    state.aimX = state.aim.x;
    state.aimY = state.aim.y;
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    state.camera.zoom = 1.08;
    spawnRouteHealingKits(state);
  }
  configureSignalEncounter(state, combatBonuses);
  spawnInitialSwarm(state);
  state.stats.peakEnemies = state.enemies.length;
  emit(state, "swarmStart", { enemies: state.enemies.length, budget: state.enemyBudget });
  if (state.expedition) emit(state, "scenario", { beat: state.storyBeats.deployment, regionId: state.regionId });
  return state;
}

export function createSwarmInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    moveX: 0,
    moveY: 0,
    dashPressed: false,
    empPulsePressed: false,
    aegisWardPressed: false,
    stratosRunPressed: false,
    helixTempestPressed: false,
    tagPressed: false,
    parryPressed: false,
    bossMechanicClickX: null,
    bossMechanicClickY: null,
  };
}

export function clearPressedInput(input) {
  if (!input || typeof input !== "object") return false;
  input.dashPressed = false;
  input.empPulsePressed = false;
  input.aegisWardPressed = false;
  input.stratosRunPressed = false;
  input.helixTempestPressed = false;
  input.tagPressed = false;
  input.parryPressed = false;
  input.bossMechanicClickX = null;
  input.bossMechanicClickY = null;
  return true;
}

export function setSwarmAim(state, x, y) {
  if (!state || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const worldSize = activeWorldSize(state);
  const worldWidth = worldSize.width;
  const worldHeight = worldSize.height;
  state.aim.x = state.expedition ? x : clamp(x, 0, worldWidth);
  state.aim.y = state.expedition ? y : clamp(y, 0, worldHeight);
  state.aimX = state.aim.x;
  state.aimY = state.aim.y;
  return true;
}

export function setSwarmScreenAim(state, screenX, screenY) {
  if (!state || !Number.isFinite(screenX) || !Number.isFinite(screenY)) return false;
  const worldSize = activeWorldSize(state);
  const worldWidth = worldSize.width;
  const worldHeight = worldSize.height;
  const camera = state.camera || { x: worldWidth * 0.5, y: worldHeight * 0.5, zoom: 1 };
  const zoom = Math.max(0.1, finite(camera.zoom, 1));
  const halfWidth = GAME_WIDTH / (2 * zoom);
  const halfHeight = GAME_HEIGHT / (2 * zoom);
  const cameraX = state.expedition
    ? finite(camera.x, worldWidth * 0.5)
    : clamp(finite(camera.x, worldWidth * 0.5), halfWidth, worldWidth - halfWidth);
  const cameraY = state.expedition
    ? finite(camera.y, worldHeight * 0.5)
    : clamp(finite(camera.y, worldHeight * 0.5), halfHeight, worldHeight - halfHeight);
  return setSwarmAim(
    state,
    cameraX + (screenX - GAME_WIDTH * 0.5) / zoom,
    cameraY + (screenY - GAME_HEIGHT * 0.5) / zoom,
  );
}

function clampPlayerToFloor(player, expedition = null) {
  if (expedition) {
    const minX = EXPEDITION_CORRIDOR.left + player.radius;
    const maxX = EXPEDITION_CORRIDOR.right - player.radius;
    const minY = EXPEDITION_CORRIDOR.top + player.radius;
    const maxY = EXPEDITION_CORRIDOR.bottom - player.radius;
    player.x = clamp(player.x, minX, maxX);
    player.y = clamp(player.y, minY, maxY);
    if ((player.x <= minX && player.vx < 0) || (player.x >= maxX && player.vx > 0)) player.vx = 0;
    if ((player.y <= minY && player.vy < 0) || (player.y >= maxY && player.vy > 0)) player.vy = 0;
    return;
  }
  const rx = FLOOR_ELLIPSE.rx - player.radius;
  const ry = FLOOR_ELLIPSE.ry - player.radius;
  const dx = player.x - FLOOR_ELLIPSE.x;
  const dy = player.y - FLOOR_ELLIPSE.y;
  const ellipseDistance = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (ellipseDistance <= 1) return;
  const scale = 1 / Math.sqrt(ellipseDistance);
  player.x = FLOOR_ELLIPSE.x + dx * scale;
  player.y = FLOOR_ELLIPSE.y + dy * scale;
  const outward = normalize(dx / (rx * rx), dy / (ry * ry));
  const outwardSpeed = player.vx * outward.x + player.vy * outward.y;
  if (outwardSpeed > 0) {
    player.vx -= outward.x * outwardSpeed;
    player.vy -= outward.y * outwardSpeed;
  }
}

function confirmCombo(state, label, characterId = state.player.characterId) {
  const { relay, player } = state;
  if (relay.combo === label && relay.comboTime > .7) return;
  const color = comboColor(characterId);
  Object.assign(relay, { combo: label, comboTime: 1.6, comboColor: color });
  state.stats.skillCombos++;
  emit(state, 'skillCombo', { characterId, label, color, x: player.x, y: player.y });
}

function tagCharacter(state) {
  const player = state.player;
  const roster = Array.isArray(player.tagRoster) ? [...new Set(player.tagRoster.filter((id) => OPERATIVE_IDS.includes(id)))].slice(0, 2) : [player.characterId];
  if (roster.length < 2 || !player.reserveCharacterId || player.dead || player.stunTimer > 0 || player.tagCooldown > 0) return false;
  ensureManualAbilityBanks(state);
  const currentIndex = Math.max(0, roster.indexOf(player.characterId));
  const nextCharacterId = roster[(currentIndex + 1) % roster.length];
  const sharedFireRate = player.fireRateMultiplier / characterFireInterval(player.characterId);
  player.characterId = nextCharacterId;
  state.bufferedActions = {};
  player.reserveCharacterId = roster[(currentIndex + 2) % roster.length];
  player.name = characterDisplayName(nextCharacterId);
  player.speed = 245 * player.baseCombatBonuses.moveSpeedMultiplier * characterSpeedMultiplier(nextCharacterId);
  player.fireRateMultiplier = sharedFireRate * characterFireInterval(nextCharacterId);
  player.mainWeaponId = activeWeaponId(nextCharacterId, player.aegisWeaponId);
  // Do not bank shots for a benched operative, including harpoons. Retain
  // positive timers so switching also cannot reset a weapon mid-reload.
  for (const key of FIRE_TIMER_KEYS) player.fireTimers[key] = Math.max(0, player.fireTimers[key]);
  player.weaponDamageMultiplier = weaponOutput(nextCharacterId, player.mainWeaponId, player.baseCombatBonuses);
  player.tagCooldown = player.tagCooldownMax;
  player.invulnerability = Math.max(player.invulnerability, 0.52);
  player.attackTimer = 0;
  player.recoil = 0;
  ensureManualAbilityBanks(state);
  state.shockwaves.push({ type: "characterTag", x: player.x, y: player.y, maxRadius: 130, life: 0.42, maxLife: 0.42, color: nextCharacterId === "mika" ? "#ff79d8" : nextCharacterId === "vesper" ? "#ffc26f" : nextCharacterId === "nox" ? "#ff455d" : nextCharacterId === "yuna" ? "#75ffdf" : "#79eeff", width: 8 });
  const linked = passRelay(state, player.reserveCharacterId, emit);
  emit(state, "characterTagged", { linked, effect: linked ? state.relay.effect : '', color: state.relay.color, characterId: nextCharacterId, reserveCharacterId: player.reserveCharacterId, cooldown: player.tagCooldownMax, x: player.x, y: player.y });
  return true;
}

function updatePlayer(state, input, dt) {
  const player = state.player;
  player.tagCooldown = Math.max(0, finite(player.tagCooldown) - dt);
  tickRelay(state, dt);
  if (player.reserveCharacterId && takeAction(state, 'tag', input?.tagPressed, player.tagCooldown)) tagCharacter(state);
  tickResonance(state, dt);
  const dashRate = state.resonance.active && state.resonance.profile === "vesper" ? 2 : 1;
  player.dashCooldown = Math.max(0, player.dashCooldown - dt * dashRate);
  player.invulnerability = Math.max(0, player.invulnerability - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);
  player.hitStun = Math.max(0, player.hitStun - dt);
  player.stunTimer = Math.max(0, player.stunTimer - dt);
  player.attackTimer = Math.max(0, player.attackTimer - dt);
  player.animationTimer = Math.max(0, player.animationTimer - dt);
  player.recoil = Math.max(0, player.recoil - dt * 8.5);
  player.shieldDelay = Math.max(0, player.shieldDelay - dt);
  player.aegisWardTimer = Math.max(0, finite(player.aegisWardTimer) - dt);
  if (player.aegisWardTimer <= 0) {
    player.aegisWardShield = 0;
    player.aegisWardShieldMax = 0;
    player.aegisWardDamageReduction = 0;
  }
  if (player.regen > 0 && player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + player.regen * player.healingMultiplier * dt);
  if (player.shieldMax > 0 && player.shieldDelay <= 0) {
    player.shield = Math.min(player.shieldMax, player.shield + (4 + player.shieldMax * 0.035) * dt);
  }

  const stunned = player.stunTimer > 0;
  let moveX = 0;
  let moveY = 0;
  if (!stunned) {
    const analogX = clamp(finite(input?.moveX), -1, 1);
    const analogY = clamp(finite(input?.moveY), -1, 1);
    const hasAnalogMovement = Math.abs(analogX) >= 0.01 || Math.abs(analogY) >= 0.01;
    const rawX = hasAnalogMovement ? analogX : (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
    const rawY = hasAnalogMovement ? analogY : (input?.down ? 1 : 0) - (input?.up ? 1 : 0);
    const moveLength = Math.hypot(rawX, rawY);
    if (Number.isFinite(moveLength) && moveLength >= 0.00001) {
      const normalization = moveLength > 1 ? moveLength : 1;
      moveX = rawX / normalization;
      moveY = rawY / normalization;
    }
  }
  const aimDx = state.aim.x - player.x;
  const aimDy = state.aim.y - player.y;
  const aimLength = Math.hypot(aimDx, aimDy);
  const aimX = Number.isFinite(aimLength) && aimLength >= 0.00001 ? aimDx / aimLength : 1;
  const aimY = Number.isFinite(aimLength) && aimLength >= 0.00001 ? aimDy / aimLength : 0;
  player.angle = Math.atan2(aimY, aimX);
  const dashPressed = takeAction(state, 'dash', input?.dashPressed, resonanceCooldown(state.resonance, "vesper", player.dashCooldown));
  if (!stunned && dashPressed && player.dashCooldown <= 0) {
    const hasMovement = moveX !== 0 || moveY !== 0;
    player.dashX = hasMovement ? moveX : aimX;
    player.dashY = hasMovement ? moveY : aimY;
    player.dashTimer = player.dashDuration;
    player.dashCooldown = player.dashMax;
    if (state.boss?.activePattern?.helio) noteHelioDash(state);
    if (state.boss?.activePattern?.chrono) noteChronoDash(state);
    const phaseWindow = player.dashInvulnerability + state.build.skills.dash * 0.05;
    beginResonanceDash(state, emit, addText);
    player.invulnerability = Math.max(player.invulnerability, phaseWindow);
    emit(state, "dash", { x: player.x, y: player.y, invulnerability: phaseWindow });
  }
  const returning = player.helioReturn && stepHelioReturn(state,dt);
  if (stunned) {
    player.dashTimer = 0;
    const damping = Math.pow(0.002, dt);
    player.vx *= damping;
    player.vy *= damping;
  } else if (player.dashTimer > 0) {
    player.dashTimer = Math.max(0, player.dashTimer - dt);
    player.vx = player.dashX * player.dashSpeed;
    player.vy = player.dashY * player.dashSpeed;
  } else if (!returning) {
    player.vx = moveX * player.speed;
    player.vy = moveY * player.speed;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  clampPlayerToFloor(player, state.expedition);

  const moving = Math.hypot(player.vx, player.vy) > 12;
  player.moveBlend += ((moving ? 1 : 0) - player.moveBlend) * (1 - Math.exp(-dt * 12));
  player.dashBlend += (((player.dashTimer > 0 ? 1 : 0)) - player.dashBlend) * (1 - Math.exp(-dt * 18));
  if (player.dead) player.animationState = "death";
  else if (stunned) player.animationState = "stunned";
  else if (player.dashTimer > 0 || returning) player.animationState = "dash";
  else if (player.hitStun > 0) player.animationState = "hit";
  else player.animationState = moving ? "move" : "idle";
  if (player.attackTimer <= 0) player.attackState = "idle";

  const camera = state.camera;
  if (camera) {
    const targetZoom = state.phase === "boss" ? 0.78 : state.expedition ? 1.08 : 1.58;
    camera.x = player.x;
    camera.y = player.y;
    camera.zoom += (targetZoom - camera.zoom) * (1 - Math.exp(-dt * 3.5));
  }
}

function updateExpedition(state) {
  const expedition = state.expedition;
  if (!expedition || state.phase !== "swarm") return;
  if (expedition.mission) {
    expedition.progress = expedition.mission.progress;
    expedition.distance = expedition.progress * expedition.routeLength;
    if (!expedition.clearTransition) expedition.objective = expedition.mission.message || state.regionObjective;
    return;
  }
  // The arena has no forward route gate. Preserve the normalized expedition
  // progress contract for story/HUD consumers by deriving it from confirmed
  // kills rather than the player's x coordinate.
  expedition.progress = clamp(state.killedEnemies / Math.max(1, state.enemyBudget), 0, 1);
  expedition.distance = expedition.progress * expedition.routeLength;
  for (const trace of expedition.traces) {
    if (trace.triggered || expedition.distance < trace.distance) continue;
    trace.triggered = true;
    const revealOffset = EXPEDITION_TRACE_REVEAL_OFFSETS[trace.id] ?? { x: 144, y: -64 };
    const arena = activeArena(state);
    trace.authoredX ??= trace.x;
    trace.authoredY ??= trace.y;
    // The staged prop, minimap marker and dialogue trigger now share one
    // authoritative coordinate. Previously the renderer used revealX/revealY
    // while interaction/HUD consumers kept reading x/y, producing a visible
    // prop that did not match the active story location.
    trace.x = clamp(state.player.x + revealOffset.x, arena.left + 96, arena.right - 96);
    trace.y = clamp(state.player.y + revealOffset.y, arena.top + 96, arena.bottom - 96);
    trace.interactionX = trace.x;
    trace.interactionY = trace.y;
    trace.revealedAt = state.time;
    expedition.checkpointIndex += 1;
    emit(state, "scenario", { beat: trace.beat, trace: trace.kind, checkpoint: expedition.checkpointIndex });
  }
  const noLivingEnemies = !hasLivingEnemy(state.enemies);
  const preparingNextWave = noLivingEnemies
    && state.spawnedEnemies < state.enemyBudget
    && !state.activeSurge
    && state.surgeQueued <= 0;
  expedition.objective = expedition.clearTransition?.phase === "warning"
    ? "적 전멸 · 보스 구역 전환 준비"
    : expedition.clearTransition?.phase === "panic"
      ? "SOVEREIGN 신호 폭주 감지"
    : expedition.awaitingBossEntry
      ? `${state.bossChamber} · 자동 진입`
    : expedition.midBoss?.spawned && !expedition.midBoss?.defeated
      ? `중간 보스 · ${expedition.midBoss.definition.koreanName} 격파`
    : preparingNextWave
      ? "다음 웨이브 준비 중"
    : !noLivingEnemies
      ? "남은 적 처치"
    : state.regionObjective;
}

function pushPlayerProjectile(state, projectile) {
  if (state.projectiles.length >= MAX_PROJECTILES) return false;
  projectile.id = ++state.nextEntityId;
  projectile.px = projectile.x;
  projectile.py = projectile.y;
  projectile.age = 0;
  projectile.animationState = "flight";
  projectile.dead = false;
  projectile.accuracyEligible = projectile.accuracyEligible !== false;
  projectile.accuracyHit = false;
  state.projectiles.push(projectile);
  if (projectile.accuracyEligible) {
    state.stats.projectileShots += 1;
    state.stats.shots += 1;
  }
  return true;
}

function recordProjectileAccuracyHit(state, projectile, target) {
  if (!projectile?.accuracyEligible || projectile.accuracyHit) return;
  projectile.accuracyHit = true;
  state.stats.projectileHits += 1;
  state.stats.hits += 1;
  if (projectile.kind === "sonarHarpoon") registerHarpoonHit(state, projectile, YUNA_API);
  if (projectile.kind === "crescentWave" && projectile.moonlit) {
    if (state.player.characterId === "aegis") {
      state.player.invulnerability = Math.max(state.player.invulnerability, 0.42);
    }
    confirmCombo(state, "월광 참격", "aegis");
  }
  if (projectile.kind === "mikaHaloBlade") reflectMikaHalo(state, projectile, target);
  if (String(projectile.kind).startsWith("mikaHalo")) {
    const rank = state.build.skills.prismTempo || 0;
    // A pierced volley is a single beat. Cap the tempo reduction so a
    // carnival of simultaneous projectiles cannot reset an ultimate.
    if (rank > 0 && !(state.player.nextPrismBeat > state.time)) {
      state.player.nextPrismBeat = state.time + 0.12;
      const reduction = 0.05 + rank * 0.035;
      const mikaAbilities = manualAbilityBankFor(state, "mika");
      for (const ability of MANUAL_ABILITY_KEYS) {
        const entry = mikaAbilities[ability];
        entry.cooldown = Math.max(0, entry.cooldown - reduction);
      }
    }
  }
}

function recordDamageEvent(state, source) {
  if (PROJECTILE_DAMAGE_SOURCES.has(source)) state.stats.projectileDamageEvents += 1;
  else if (MELEE_DAMAGE_SOURCES.has(source)) state.stats.meleeDamageEvents += 1;
  else if (ALLY_DAMAGE_SOURCES.has(source)) state.stats.allyDamageEvents += 1;
  else state.stats.abilityDamageEvents += 1;
}

function fireBulletFan(state, kind, count, spread, speed, damage, radius, life, extra = {}) {
  const player = state.player;
  const baseAngle = player.angle;
  let emitted = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = count === 1 ? 0 : (index / (count - 1) - 0.5) * spread;
    const angle = baseAngle + offset;
    const x = player.x + Math.cos(angle) * 24;
    const y = player.y + Math.sin(angle) * 24;
    const projectile = {
      kind,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      radius,
      damage: damage * player.damageMultiplier * player.weaponDamageMultiplier,
      color: extra.color || "#62eaff",
      life,
      pierce: extra.pierce ?? 0,
      splash: extra.splash ?? 0,
      hitIds: extra.pierce ? [] : null,
    };
    if (extra.moonlit) projectile.moonlit = true;
    if (extra.prism) projectile.prism = extra.prism;
    if (pushPlayerProjectile(state, projectile)) emitted += 1;
  }
  if (emitted > 0) {
    player.recoil = Math.max(player.recoil, kind === "rail" || kind === "rocket" ? 1 : 0.55);
    player.attackState = kind;
    player.attackTimer = Math.max(player.attackTimer, kind === "rail" || kind === "rocket" ? 0.2 : 0.1);
  }
  if (emitted > 0 && state.time - state.lastShotEvent >= 0.12) {
    state.lastShotEvent = state.time;
    emit(state, "shot", { kind, count: emitted, x: player.x, y: player.y, characterId: player.characterId });
  }
}

function fireRadialVolley(state, kind, count, speed, damage, radius, life, extra = {}) {
  const player = state.player;
  for (let index = 0; index < count; index += 1) {
    const angle = player.angle + (index / count) * TAU;
    pushPlayerProjectile(state, {
      kind,
      x: player.x + Math.cos(angle) * 22,
      y: player.y + Math.sin(angle) * 22,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      radius,
      damage: damage * player.damageMultiplier * player.weaponDamageMultiplier,
      color: extra.color || "#62eaff",
      life,
      pierce: extra.pierce ?? 0,
      splash: extra.splash ?? 0,
      hitIds: extra.pierce ? [] : null,
    });
  }
  player.recoil = Math.max(player.recoil, 0.75);
  player.attackState = kind;
  player.attackTimer = Math.max(player.attackTimer, 0.14);
}

function updateOverdrive(state, dt) {
  const player = state.player;
  const progress = state.phase === "boss"
    ? 1
    : clamp(state.killedEnemies / Math.max(1, state.enemyBudget), 0, 1);
  const ramp = clamp((progress - 0.2) / 0.8, 0, 1);
  player.overdriveDamage = 1 + Math.pow(ramp, 1.22) * 3.4;
  const fullInterval = state.expedition && !state.signalRun ? .38 : .22;
  player.overdriveHaste = Math.max(fullInterval, 1 - Math.pow(ramp, 1.08) * (1 - fullInterval));
  // Once a weapon reaches its authored frame floor, a faster trigger still
  // earns impact damage. Do not push more projectiles through a frame.
  const floor = player.mainWeaponId === 'beam-sword' ? .22
    : ({ mika: .235, nox: .36, vesper: .36, yuna: .26 })[player.characterId] ?? .16;
  const excess = floor / (player.fireRateMultiplier * player.overdriveHaste) - 1;
  player.overdriveDamage *= 1 + clamp(excess * .55, 0, .5);
  let tier = 0;
  for (const threshold of OVERDRIVE_THRESHOLDS) if (progress >= threshold) tier += 1;
  if (tier > player.overdriveTier) {
    player.overdriveTier = tier;
    state.stats.overdriveTier = tier;
    player.overdriveVolleyTimer = 0;
    state.flash = Math.max(state.flash, 0.38 + tier * 0.08);
    state.shake = Math.max(state.shake, 6 + tier * 2);
    addText(state, `과부하 ${tier}단계`, player.x, player.y - 78, tier >= 3 ? "#fff0a6" : "#8ffcff", 1.3);
    emit(state, "overdrive", { tier, progress, damage: player.overdriveDamage, haste: player.overdriveHaste });
  }
  player.overdriveVolleyTimer = Math.max(0, player.overdriveVolleyTimer - dt);
}

function signedAngleDelta(angle, reference) {
  return Math.atan2(Math.sin(angle - reference), Math.cos(angle - reference));
}

function pushSwordEffect(state, type, radius, arc, life, extra = {}) {
  if (state.swordEffects.length >= 28) state.swordEffects.shift();
  state.swordEffects.push({
    id: ++state.nextEntityId,
    type,
    x: state.player.x,
    y: state.player.y,
    angle: state.player.angle,
    radius,
    arc,
    life,
    maxLife: life,
    combo: state.player.swordCombo,
    ...extra,
  });
}

function hitTerrain(state, site, amount) {
  if (damageTerrainStructure(state, site, amount)) {
    burst(state, site.x, site.y - 20, '#b4c8bc', 12, 110, .4, 4);
    emit(state, 'terrainDestroyed', { id: site.id, x: site.x, y: site.y, regionId: state.regionId });
  }
}

function damageTerrainArea(state, x, y, radius, damage, angle = 0, halfArc = Math.PI) {
  if (!hasRegionalTerrain(state)) return;
  // Snapshot: a destroyed site is removed from the live collision list at once.
  for (const site of [...activeTerrainSites(state)]) {
    if (Math.hypot(site.x - x, site.y - y) <= radius + site.radius
      && Math.abs(signedAngleDelta(Math.atan2(site.y - y, site.x - x), angle)) <= halfArc) hitTerrain(state, site, damage);
  }
}

function performSwordArc(state, type, radius, arc, baseDamage, extra = {}) {
  const player = state.player;
  const halfArc = arc >= TAU - 0.01 ? Math.PI : arc * 0.5;
  const damage = baseDamage * player.damageMultiplier * player.weaponDamageMultiplier;
  damageTerrainArea(state, player.x, player.y, radius, damage, player.angle, halfArc);
  let hits = 0;
  state.stats.meleeAttacks += 1;
  state.stats.shots += 1;
  if (state.phase === "boss") {
    const boss = state.boss;
    const dx = boss.x - player.x;
    const dy = boss.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (boss.active && !boss.dead && distance <= radius + boss.radius
      && Math.abs(signedAngleDelta(Math.atan2(dy, dx), player.angle)) <= halfArc) {
      // Commit to melee range during the exposed core window. Ranged
      // crescent projectiles do not receive this bonus.
      const punish = state.expedition?.mission && boss.weakness > 0;
      if (damageBoss(state, damage * (punish ? 1.5 : 1), type) > 0) hits += 1;
    }
  } else {
    for (const enemy of state.enemies) {
      if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
      const dx = enemy.x - player.x;
      const dy = enemy.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > radius + enemy.radius) continue;
      if (Math.abs(signedAngleDelta(Math.atan2(dy, dx), player.angle)) > halfArc) continue;
      if (damageEnemy(state, enemy, damage, type) > 0) hits += 1;
    }
  }
  if (hits > 0) {
    state.stats.meleeHits += 1;
    state.stats.hits += 1;
  }
  const guardRank = state.build.skills.edgeGuard;
  if (hits > 0 && guardRank > 0) {
    const guardMax = 16 + guardRank * 12;
    retainGuardCapacity(player, guardMax);
    player.shield = Math.min(player.shieldMax, player.shield + 3 + guardRank * 3);
  }
  pushSwordEffect(state, type, radius, arc, extra.life ?? 0.28, { hits, ...extra });
  player.swordCombo = (player.swordCombo + 1) % 2;
  player.recoil = Math.max(player.recoil, extra.heavy ? 1.1 : 0.52);
  player.attackState = type;
  player.attackTimer = Math.max(player.attackTimer, extra.life ?? 0.28);
  player.animationState = "attack";
  player.animationTimer = Math.max(player.animationTimer, extra.life ?? 0.28);
  state.shake = Math.max(state.shake, extra.heavy ? 9 : hits > 0 ? 4 : 2);
  emit(state, "swordAttack", { type, hits, radius, arc, x: player.x, y: player.y, angle: player.angle });
  return hits;
}

function updateSwordWeapons(state, dt, attackSpeed) {
  const player = state.player;
  const timers = player.fireTimers;
  const reachRank = state.build.skills.edgeReach;
  const tier = player.overdriveTier;
  const basicRadius = 186 + reachRank * 18 + tier * 16;
  if (timers.sword <= 0) {
    const hits = performSwordArc(state, "swordSlash", basicRadius, Math.PI * 0.78, 79 + reachRank * 10 + tier * 32);
    // Throw a wave every third swing, or every second swing at range in
    // high overdrive. Q/E hits bring the next wave forward independently
    // from the purchased Crescent Wave timer.
    const moonlit = player.moonlitUntil > state.time && player.moonlitPhase === state.phase;
    player.sweepCount = (player.sweepCount || 0) + 1;
    if (moonlit || player.sweepCount >= (!hits && tier >= 2 ? 2 : 3)) {
      player.sweepCount = 0;
      player.moonlitUntil = 0;
      const waveDamage = (moonlit ? 240 : 86) + 20 * tier + 7 * reachRank;
      fireBulletFan(state, "crescentWave", 1, 0, 1050, waveDamage, moonlit ? 34 : 18, 1.16, {
        color: moonlit ? "#fff3bb" : "#9dffed", pierce: moonlit ? 10 : 3, moonlit,
      });
    }
    timers.sword += Math.max(0.081, 0.365 * attackSpeed);
  }

  const waveRank = state.build.weapons.crescentWave;
  if (waveRank > 0 && timers.wave <= 0) {
    fireBulletFan(state, "crescentWave", waveRank >= 5 ? 3 : 1, waveRank >= 5 ? 0.28 : 0, 780, 68 + waveRank * 25, 14, 1.25, { color: "#a9fbff", pierce: 2 + waveRank * 2 });
    pushSwordEffect(state, "crescentWave", 92, Math.PI * 0.45, 0.34, { projectile: true });
    timers.wave += Math.max(1.05, (2.65 - waveRank * 0.16) * attackSpeed);
  }

  const titanRank = state.build.weapons.titanEdge;
  if (titanRank > 0 && timers.titan <= 0) {
    performSwordArc(state, "titanEdge", 245 + titanRank * 34 + reachRank * 14, TAU, 88 + titanRank * 42, { life: 0.82, heavy: true, giant: true });
    timers.titan += Math.max(3.4, 7.2 - titanRank * 0.62);
  }

  const flashRank = state.build.weapons.flashRend;
  if (flashRank > 0 && timers.flash <= 0) {
    const distance = clamp(Math.hypot(state.aim.x - player.x, state.aim.y - player.y) - 78, 0, 82 + flashRank * 12);
    moveThroughStrike(state, { x: Math.cos(player.angle), y: Math.sin(player.angle) }, distance);
    player.invulnerability = Math.max(player.invulnerability, 0.18);
    performSwordArc(state, "flashRend", 260 + flashRank * 24, Math.PI * 0.38, 110 + flashRank * 44, { life: 0.42, heavy: true, dashDistance: distance });
    timers.flash += Math.max(2.6, 6.2 - flashRank * 0.48);
  }

  const stormRank = state.build.weapons.bladeStorm;
  if (stormRank > 0 && timers.storm <= 0) {
    performSwordArc(state, "bladeStorm", 190 + stormRank * 28 + reachRank * 12, TAU, 62 + stormRank * 30, { life: 0.58, heavy: stormRank >= 4, rotations: 1 + stormRank });
    timers.storm += Math.max(1.8, 4.7 - stormRank * 0.42);
  }
}

// Resolve one refracted hit per landed ring. A reflected ray is not a new
// projectile for accuracy or Prism Tempo, even when the ring itself pierces.
function reflectMikaHalo(state, projectile, target) {
  if (!target) return;
  const prism = projectile.prism;
  const range = prism ? 460 : 325;
  let next = null;
  if (state.phase !== "boss") {
    let nearestSq = range ** 2;
    for (const other of nearbyEnemies(state, target.x, target.y, range)) {
      if (other === target || other.dead || other.spawnDelay > 0) continue;
      const distanceSq = (other.x - target.x) ** 2 + (other.y - target.y) ** 2;
      if (distanceSq < nearestSq) {
        nearestSq = distanceSq;
        next = other;
      }
    }
  }
  // With no nearby enemy, the ring returns through the original target.
  const receiver = next ?? target;
  if (receiver.dead) return;
  const damage = projectile.damage * (next ? (prism ? 1.55 : 0.9) : (prism ? 0.72 : 0.28));
  const dealt = state.phase === "boss"
    ? damageBoss(state, damage, "prismReflection")
    : damageEnemy(state, receiver, damage, "prismReflection");
  if (!dealt) return;
  if (prism && !prism.confirmed) {
    prism.confirmed = true;
    confirmCombo(state, "프리즘 반사", "mika");
  }
  // Limit overlapping arcs at high attack speed without dropping damage.
  if (state.player.nextReflectionVfx > state.time) return;
  state.player.nextReflectionVfx = state.time + 0.075;
  const points = [{ x: projectile.x, y: projectile.y }];
  if (!next) {
    const bend = finite(projectile.angle) + Math.PI / 2;
    points.push({ x: target.x + 72 * Math.cos(bend), y: target.y + 72 * Math.sin(bend) });
  }
  points.push({ x: receiver.x, y: receiver.y });
  state.chains.push({
    type: "prismReflection", points, life: 0.18, maxLife: 0.18, alpha: 1,
    width: prism ? 5 : 3, color: prism ? "#ffe9ac" : "#ff89dc",
  });
}

function updateMikaWeapons(state, attackSpeed) {
  const player = state.player;
  const timers = player.fireTimers;
  if (timers.halo > 0) return;
  const haloRank = clamp(state.build.weapons.haloMatrix || 0, 0, 5);
  const prismTempoRank = clamp(state.build.skills.prismTempo || 0, 0, 4);
  const overdriveBonus = Math.max(0, player.overdriveTier - 1);
  const count = 1 + (haloRank >= 3 ? 1 : 0) + overdriveBonus;
  const spread = count > 1 ? 0.12 + haloRank * 0.02 + overdriveBonus * 0.07 : 0;
  const speed = 820 + haloRank * 22;
  const damage = (34 + haloRank * 2.8 + player.level * (0.8 + haloRank * 0.09)) * (1 + prismTempoRank * 0.08);
  const pierce = (haloRank >= 5 ? 3 : Math.floor(haloRank / 2)) + player.overdriveTier + Math.floor(prismTempoRank / 2);
  const prism = player.prismWindow;
  fireBulletFan(state, "mikaHaloBlade", count, spread, speed, damage, 8 + haloRank, 1.3 + haloRank * 0.05, {
    color: "#ff8ada",
    pierce,
    prism: prism?.until > state.time && prism.phase === state.phase ? prism : null,
  });
  if (player.overdriveTier >= 2 && player.overdriveVolleyTimer <= 0) {
    fireRadialVolley(state, "mikaHaloCarnival", player.overdriveTier >= 3 ? 16 : 10, 720, player.overdriveTier >= 3 ? 72 : 52, 12, 1.2, {
      color: "#ff72cf",
      pierce: 2,
    });
    player.overdriveVolleyTimer = player.overdriveTier >= 3 ? 1.05 : 1.75;
  }
  player.attackState = "haloBlades";
  player.attackTimer = Math.max(player.attackTimer, 0.22);
  player.animationState = "attack";
  player.animationTimer = Math.max(player.animationTimer, 0.22);
  timers.halo += Math.max(0.072, (0.345 - haloRank * 0.009) * attackSpeed);
  emit(state, "mikaHaloAttack", { count, haloRank, x: player.x, y: player.y, angle: player.angle });
}

function resolveNoxWarrantSequence(state, power) {
  const sequence = state.player.noxWarrantSequence;
  const targets = sequence.map(id => state.enemies.find(enemy => enemy.id === id && !enemy.dead));
  if (targets.length < 3 || targets.some(target => !target)) return;
  const amplified = targets.some(target => target.warrantUntil > state.time);
  const damage = (amplified ? 245 : 145) * power;
  let hits = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy.spawnDelay > 0) continue;
    const onFirstLine = pointLineDistance(enemy.x, enemy.y, targets[0].x, targets[0].y, targets[1].x, targets[1].y) <= 52 + enemy.radius;
    const onSecondLine = pointLineDistance(enemy.x, enemy.y, targets[1].x, targets[1].y, targets[2].x, targets[2].y) <= 52 + enemy.radius;
    if ((onFirstLine || onSecondLine) && damageEnemy(state, enemy, damage, "warrantJudgment") > 0) hits += 1;
  }
  for (let index = 0; index < targets.length - 1; index += 1) {
    const start = targets[index];
    const end = targets[index + 1];
    if (start === end) continue;
    pushSwordManualEffect(state, "redWarrant", (start.x + end.x) * 0.5, (start.y + end.y) * 0.5, Math.hypot(end.x - start.x, end.y - start.y) * 0.5, 0.62, {
      atlas: "nox", startX: start.x, startY: start.y, endX: end.x, endY: end.y, angle: Math.atan2(end.y - start.y, end.x - start.x), hits,
    });
  }
  if (targets[0] === targets[1] && targets[1] === targets[2]) {
    pushSwordManualEffect(state, "redWarrant", targets[0].x, targets[0].y, 146, 0.42, { atlas: "nox", hits });
  }
  for (const target of targets) {
    target.noxWarranted = false;
    target.warrantUntil = 0;
  }
  state.player.noxWarrantSequence = [];
  state.shake = Math.max(state.shake, hits > 0 ? 6 : 2);
  if (hits && amplified) confirmCombo(state, "연쇄 판결", "nox");
  emit(state, "noxWarrantResolved", { targetIds: sequence, hits, amplified });
}

function applyNoxWarrantHit(state, projectile, enemy = null) {
  if (projectile?.kind !== "noxWarrantThread") return;
  const target = enemy ?? state.boss;
  if (target.dead || (!enemy && !target.active)) return;
  const power = projectile.warrantPower ?? (state.player.damageMultiplier * state.player.weaponDamageMultiplier);
  if (projectile.manual) target.warrantUntil = state.time + 5;
  if (!enemy) {
    state.player.noxBossWarrant = (finite(state.player.noxBossWarrant) + 1) % 3;
    if (state.player.noxBossWarrant === 0) {
      const amplified = target.warrantUntil > state.time;
      target.warrantUntil = 0;
      const dealt = damageBoss(state, (amplified ? 315 : 165) * power, "warrantJudgment");
      if (!dealt) return;
      pushSwordManualEffect(state, "redWarrant", target.x, target.y, 190, 0.42, { atlas: "nox", hits: 1 });
      if (amplified) confirmCombo(state, "연쇄 판결", "nox");
      emit(state, "noxWarrantResolved", { targetIds: ["boss"], hits: 1, amplified });
    }
    return;
  }
  const sequence = state.player.noxWarrantSequence.filter(id =>
    state.enemies.some(entry => entry.id === id && !entry.dead));
  // Preserve distinct links when possible. With one or two hostiles left,
  // allow repeated hits to finish a verdict instead of stalling forever.
  const fresh = state.enemies.some(entry => !entry.dead && entry.spawnDelay <= 0 && !sequence.includes(entry.id));
  if (!sequence.includes(enemy.id) || !fresh) sequence.push(enemy.id);
  enemy.noxWarranted = true;
  enemy.noxWarrantPulse = 0.48;
  state.player.noxWarrantSequence = sequence;
  emit(state, "noxWarrantApplied", { enemyId: enemy.id, stacks: sequence.length, x: enemy.x, y: enemy.y });
  if (sequence.length >= 3) resolveNoxWarrantSequence(state, power);
}

function updateVesperWeapons(state, attackSpeed) {
  const player = state.player;
  const timers = player.fireTimers;
  if (timers.vector > 0) return;

  const pulseRank = clamp(state.build.weapons.pulse || 1, 1, 5);
  const overdriveBonus = Math.max(0, player.overdriveTier - 1);
  const count = clamp(2 + Math.max(0, player.multishot - 1) + overdriveBonus, 2, 6);
  const baseAngle = player.angle;
  const lateralGap = count === 2 ? 9 : 12;
  const damage = 20 + player.overdriveTier * 1.8 + (pulseRank - 1) * 1.5 + player.level * 0.32;
  const speed = 1080 + pulseRank * 24;
  const pierce = 1 + (pulseRank >= 4 ? 1 : 0);
  let emitted = 0;

  for (let index = 0; index < count; index += 1) {
    const lane = count === 1 ? 0 : index / (count - 1) - 0.5;
    const angle = baseAngle + lane * 0.036;
    const lateral = lane * lateralGap * 2;
    const x = player.x + Math.cos(baseAngle) * 27 - Math.sin(baseAngle) * lateral;
    const y = player.y + Math.sin(baseAngle) * 27 + Math.cos(baseAngle) * lateral;
    if (pushPlayerProjectile(state, {
      kind: "vesperVectorNeedle",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      radius: 5,
      damage: damage * player.damageMultiplier * player.weaponDamageMultiplier,
      color: index % 2 === 0 ? "#f7d96c" : "#8ff4ff",
      life: 1.2,
      pierce,
      hitIds: [],
      vectorLane: lane,
    })) emitted += 1;
  }

  player.vesperVectorSequence = (finite(player.vesperVectorSequence) + 1) % 4;
  const lockLance = player.vesperVectorSequence === 0;
  if (lockLance) {
    const angle = baseAngle;
    if (pushPlayerProjectile(state, {
      kind: "vesperLockLance",
      x: player.x + Math.cos(angle) * 32,
      y: player.y + Math.sin(angle) * 32,
      vx: Math.cos(angle) * (1450 + pulseRank * 30),
      vy: Math.sin(angle) * (1450 + pulseRank * 30),
      angle,
      radius: 7,
      damage: (50 + pulseRank * 4 + player.level * 0.55) * player.damageMultiplier * player.weaponDamageMultiplier,
      color: "#fff1a6",
      life: 0.95,
      pierce: 4 + pulseRank,
      hitIds: [],
      vectorLane: 0,
    })) emitted += 1;
  }

  if (player.overdriveTier >= 2 && player.overdriveVolleyTimer <= 0) {
    const coronaCount = player.overdriveTier >= 3 ? 14 : 8;
    fireRadialVolley(state, "vesperVectorCorona", coronaCount, 980, player.overdriveTier >= 3 ? 44 : 30, 6, 1.1, {
      color: "#d9ff7b",
      pierce: player.overdriveTier >= 3 ? 3 : 2,
    });
    player.overdriveVolleyTimer = player.overdriveTier >= 3 ? 0.92 : 1.55;
    emit(state, "masterAttack", { skill: "vesperVectorCorona", count: coronaCount });
  }

  if (emitted > 0) {
    player.recoil = Math.max(player.recoil, lockLance ? 0.9 : 0.58);
    player.attackState = "vesperVectorNeedles";
    player.attackTimer = Math.max(player.attackTimer, lockLance ? 0.2 : 0.12);
    player.animationState = "attack";
    player.animationTimer = Math.max(player.animationTimer, lockLance ? 0.2 : 0.12);
    if (state.time - state.lastShotEvent >= 0.12) {
      state.lastShotEvent = state.time;
      emit(state, "shot", { kind: "vesperVectorNeedle", count: emitted, x: player.x, y: player.y });
    }
    emit(state, "vesperNeedleAttack", {
      count,
      emitted,
      lockLance,
      pulseRank,
      x: player.x,
      y: player.y,
      angle: player.angle,
    });
  }
  timers.vector += Math.max(0.068, 0.186 * attackSpeed / (1 + (pulseRank - 1) * 0.065));
}

function updateNoxWeapons(state, attackSpeed) {
  const player = state.player;
  const timers = player.fireTimers;
  if (timers.warrant > 0) return;
  const pulseRank = clamp(state.build.weapons.pulse || 1, 1, 5);
  const count = Math.min(5, player.multishot + Math.max(0, player.overdriveTier - 1));
  const power = player.damageMultiplier * player.weaponDamageMultiplier;
  const speed = 1120 + pulseRank * 18;
  const targets = [];
  // Assign each thread its own target. If there are fewer enemies than
  // threads, converge on the remaining ones from parallel firing lanes.
  if (state.phase === "boss" && state.boss.active) targets.push({ enemy: state.boss });
  else {
    for (const enemy of state.enemies) {
      if (enemy.dead || enemy.spawnDelay > 0) continue;
      const distance = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (distance > speed * 1.45) continue;
      const score = distance + (enemy.noxWarranted ? 1200 : 0);
      let index = targets.length;
      while (index > 0 && score < targets[index - 1].score) index--;
      if (index >= count) continue;
      targets.splice(index, 0, { enemy, score });
      if (targets.length > count) targets.pop();
    }
  }
  const damage = (39 + pulseRank * 2.2 + player.level * 0.58) * power;
  let emitted = 0;
  let angle = player.angle;
  for (let index = 0; index < count; index++) {
    const target = targets.length ? targets[index % targets.length].enemy : null;
    const aim = target || state.aim;
    const direction = Math.atan2(aim.y - player.y, aim.x - player.x);
    if (index === 0) angle = direction;
    const lane = (index - (count - 1) / 2) * 7;
    const x = player.x + Math.cos(direction) * 30 - Math.sin(direction) * lane;
    const y = player.y + Math.sin(direction) * 30 + Math.cos(direction) * lane;
    const shotAngle = Math.atan2(aim.y - y, aim.x - x);
    const pierce = pulseRank >= 5 || player.overdriveTier >= 2 ? 1 : 0;
    if (pushPlayerProjectile(state, {
      kind: "noxWarrantThread", x, y,
      vx: Math.cos(shotAngle) * speed, vy: Math.sin(shotAngle) * speed,
      angle: shotAngle, radius: 7, damage: damage * (index ? 0.8 : 1),
      color: "#ff455d", life: 1.45, pierce, hitIds: pierce ? [] : null,
      warrantTargetId: target?.id ?? null, warrantPower: power,
    })) emitted++;
  }
  if (emitted) {
    player.recoil = Math.max(player.recoil, 0.52);
    player.attackState = "noxWarrantThread";
    player.attackTimer = Math.max(player.attackTimer, 0.18);
    player.animationState = "attack";
    player.animationTimer = Math.max(player.animationTimer, 0.18);
    if (state.time - state.lastShotEvent >= 0.12) {
      state.lastShotEvent = state.time;
      emit(state, "shot", { kind: "noxWarrantThread", count: emitted, x: player.x, y: player.y });
    }
    emit(state, "noxWarrantAttack", { targetId: targets[0]?.enemy?.id ?? null, count: emitted, x: player.x, y: player.y, angle });
  }
  timers.warrant += Math.max(0.105, 0.295 * attackSpeed / (1 + (pulseRank - 1) * 0.055));
}

function updateAutoWeapons(state, dt) {
  const player = state.player;
  const timers = player.fireTimers;
  const attackSpeed = Math.max(0.16, player.fireRateMultiplier * player.overdriveHaste);
  const weaponDt = dt * (state.resonance.active && state.resonance.profile === "sword" ? 1.5 : 1) * (relayActive(state, 'mika') ? 1.25 : 1);
  // Carry a partial reload through this frame. A locked weapon or a stun
  // must not build up a queue of missed volleys to release all at once.
  for (const key of FIRE_TIMER_KEYS) timers[key] = Math.max(0, timers[key]) - weaponDt;
  if (player.stunTimer > 0) return;

  if (player.characterId === "mika") {
    updateMikaWeapons(state, attackSpeed);
    return;
  }

  if (player.characterId === "nox") updateNoxWeapons(state, attackSpeed);

  if (player.characterId === "vesper") updateVesperWeapons(state, attackSpeed);
  if (player.characterId === "yuna") fireHarpoons(state, attackSpeed, fireBulletFan);

  if (player.mainWeaponId === "beam-sword") {
    updateSwordWeapons(state, dt, attackSpeed);
    return;
  }

  if (player.characterId === "aegis" && timers.pulse <= 0) {
    const count = clamp(player.multishot + Math.max(0, player.overdriveTier - 1), 1, 7);
    player.pulseSalvo = (player.pulseSalvo + 1) % 3;
    const tracer = player.pulseSalvo === 0;
    const pierce = state.build.weapons.pulse >= 5 ? 2 : state.build.weapons.pulse >= 4 ? 1 : 0;
    fireBulletFan(state, "pulse", count, count > 1 ? 0.12 * (count - 1) : 0, 850, 34, 5, 1.55, {
      pierce: pierce + Number(tracer), color: tracer ? "#edfffc" : "#62eaff",
    });
    if (player.overdriveTier >= 2 && player.overdriveVolleyTimer <= 0) {
      const volleyCount = player.overdriveTier >= 3 ? 24 : 14;
      fireRadialVolley(state, "pulseOverdrive", volleyCount, 760, player.overdriveTier >= 3 ? 52 : 38, 6, 1.1, { color: "#a7fbff", pierce: player.overdriveTier >= 3 ? 2 : 1 });
      player.overdriveVolleyTimer = player.overdriveTier >= 3 ? 0.78 : 1.35;
      emit(state, "masterAttack", { skill: "pulseOverdrive", count: volleyCount });
    }
    timers.pulse += 0.145 * attackSpeed / (1 + (state.build.weapons.pulse - 1) * 0.08);
  }

  const scatterLevel = state.build.weapons.scatter;
  if (scatterLevel > 0 && timers.scatter <= 0) {
    fireBulletFan(state, "scatter", scatterLevel >= 5 ? 13 : 4 + scatterLevel, scatterLevel >= 5 ? 1.18 : 0.65, 720, 18 + scatterLevel * 5, 5, 0.82, { color: "#8bf4da" });
    if (scatterLevel >= 5) fireRadialVolley(state, "scatterMaster", 16, 630, 24, 5, 0.9, { color: "#73ffe0", pierce: 1 });
    timers.scatter += Math.max(0.34, 0.76 * attackSpeed);
  }

  const railLevel = state.build.weapons.rail;
  if (railLevel > 0 && timers.rail <= 0) {
    fireBulletFan(state, "rail", railLevel >= 5 ? 3 : 1, railLevel >= 5 ? 0.18 : 0, 1300, 125 + railLevel * 42, railLevel >= 5 ? 12 : 9, 1.05, { color: "#fff4a6", pierce: railLevel >= 5 ? 18 : 4 + railLevel * 2 });
    timers.rail += Math.max(0.62, 1.42 * attackSpeed);
  }

  const rocketLevel = state.build.weapons.rocket;
  if (rocketLevel > 0 && timers.rocket <= 0) {
    fireBulletFan(state, "rocket", rocketLevel >= 5 ? 3 : 1, rocketLevel >= 5 ? 0.28 : 0, 440, 56 + rocketLevel * 24, 10, 2.6, { color: "#ffb35a", splash: rocketLevel >= 5 ? 165 : 72 + rocketLevel * 15 });
    timers.rocket += Math.max(0.78, 1.78 * attackSpeed);
  }
}

function gridKey(column, row) {
  return (column + 32) * 1024 + (row + 32);
}

function rebuildEnemyGrid(state) {
  const grid = state.spatialGrid;
  const activeBuckets = state.activeSpatialBuckets;
  const bounds = state.spatialBounds;
  for (let index = 0; index < activeBuckets.length; index += 1) activeBuckets[index].length = 0;
  activeBuckets.length = 0;
  bounds.minColumn = Infinity;
  bounds.maxColumn = -Infinity;
  bounds.minRow = Infinity;
  bounds.maxRow = -Infinity;
  for (const enemy of state.enemies) {
    if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
    const column = Math.floor(enemy.x / GRID_SIZE);
    const row = Math.floor(enemy.y / GRID_SIZE);
    const key = gridKey(column, row);
    let bucket = grid.get(key);
    if (!bucket) {
      bucket = [];
      grid.set(key, bucket);
      state.spatialBuckets.push(bucket);
    }
    if (bucket.length === 0) activeBuckets.push(bucket);
    bucket.push(enemy);
    if (column < bounds.minColumn) bounds.minColumn = column;
    if (column > bounds.maxColumn) bounds.maxColumn = column;
    if (row < bounds.minRow) bounds.minRow = row;
    if (row > bounds.maxRow) bounds.maxRow = row;
  }
}

function enemyPresentationRadius(enemy) {
  if (enemy?.isMidBoss) return 124;
  const role = enemy?.combatRole ?? ENEMY_DATA[enemy?.type]?.role;
  const baseRadius = role === "siegeWalker" ? 98
    : role === "sniper" ? 69
      : role === "rifleman" ? 54
        : 46;
  return baseRadius * (enemy?.elite ? 1.16 : 1);
}

function clampSeparatedEnemy(enemy) {
  const radius = enemyPresentationRadius(enemy);
  enemy.x = clamp(enemy.x, EXPEDITION_CORRIDOR.left + radius, EXPEDITION_CORRIDOR.right - radius);
  enemy.y = clamp(enemy.y, EXPEDITION_CORRIDOR.top + radius, EXPEDITION_CORRIDOR.bottom - radius);
}

function resolveExpeditionEnemySeparation(state) {
  if (!state.expedition) {
    rebuildEnemyGrid(state);
    return;
  }

  // Reuse the projectile collision grid instead of allocating a second crowd
  // structure. Short solver passes keep even a 220-unit pressure wave
  // visually distinct while preserving deterministic entity order.
  for (let pass = 0; pass < ENEMY_SEPARATION_PASSES; pass += 1) {
    rebuildEnemyGrid(state);
    let overlapCount = 0;
    for (let enemyIndex = 0; enemyIndex < state.enemies.length; enemyIndex += 1) {
      const enemy = state.enemies[enemyIndex];
      if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
      const radius = enemyPresentationRadius(enemy);
      const reach = Math.max(1, Math.ceil((radius + 124 + ENEMY_SEPARATION_GAP) / GRID_SIZE));
      const column = Math.floor(enemy.x / GRID_SIZE);
      const row = Math.floor(enemy.y / GRID_SIZE);
      for (let gridColumn = column - reach; gridColumn <= column + reach; gridColumn += 1) {
        for (let gridRow = row - reach; gridRow <= row + reach; gridRow += 1) {
          const bucket = state.spatialGrid.get(gridKey(gridColumn, gridRow));
          if (!bucket) continue;
          for (let bucketIndex = 0; bucketIndex < bucket.length; bucketIndex += 1) {
            const other = bucket[bucketIndex];
            if (other === enemy || other.dead || finite(other.spawnDelay) > 0 || other.id <= enemy.id) continue;
            const minimumDistance = radius + enemyPresentationRadius(other) + ENEMY_SEPARATION_GAP;
            let dx = other.x - enemy.x;
            let dy = other.y - enemy.y;
            const distanceSq = dx * dx + dy * dy;
            if (distanceSq >= minimumDistance * minimumDistance) continue;

            let directionX;
            let directionY;
            let distance;
            if (distanceSq <= 0.000001) {
              const directionIndex = Math.abs((enemy.id * 31 + other.id * 17) % 8);
              directionX = ENEMY_SEPARATION_DIRECTIONS_X[directionIndex];
              directionY = ENEMY_SEPARATION_DIRECTIONS_Y[directionIndex];
              distance = 0;
            } else {
              distance = Math.sqrt(distanceSq);
              directionX = dx / distance;
              directionY = dy / distance;
            }
            const overlap = minimumDistance - distance;
            const enemyMobility = enemy.isMidBoss ? (enemy.specialState === 'idle' ? .22 : 0) : enemy.combatRole === "siegeWalker" ? 0.46 : 1;
            const otherMobility = other.isMidBoss ? (other.specialState === 'idle' ? .22 : 0) : other.combatRole === "siegeWalker" ? 0.46 : 1;
            const mobilityTotal = Math.max(0.01, enemyMobility + otherMobility);
            const enemyShift = overlap * enemyMobility / mobilityTotal;
            const otherShift = overlap * otherMobility / mobilityTotal;
            enemy.x -= directionX * enemyShift;
            enemy.y -= directionY * enemyShift;
            other.x += directionX * otherShift;
            other.y += directionY * otherShift;
            clampSeparatedEnemy(enemy);
            clampSeparatedEnemy(other);
            overlapCount += 1;
          }
        }
      }
    }
    if (overlapCount === 0) break;
  }
  rebuildEnemyGrid(state);
}

function nearbyEnemies(state, x, y, radius = 0) {
  // One shared buffer removes hundreds of short-lived arrays during projectile
  // storms. Callers must finish iterating before issuing another nearby query.
  const found = state.nearbyScratch;
  found.length = 0;
  if (state.spatialGrid.size === 0) {
    for (const enemy of state.enemies) if (!enemy.dead) found.push(enemy);
    return found;
  }
  const reach = Math.max(1, Math.ceil(radius / GRID_SIZE));
  const column = Math.floor(x / GRID_SIZE);
  const row = Math.floor(y / GRID_SIZE);
  let minColumn = column - reach;
  let maxColumn = column + reach;
  let minRow = row - reach;
  let maxRow = row + reach;
  if (reach > 2) {
    const bounds = state.spatialBounds;
    minColumn = Math.max(minColumn, bounds.minColumn);
    maxColumn = Math.min(maxColumn, bounds.maxColumn);
    minRow = Math.max(minRow, bounds.minRow);
    maxRow = Math.min(maxRow, bounds.maxRow);
  }
  for (let gridColumn = minColumn; gridColumn <= maxColumn; gridColumn += 1) {
    for (let gridRow = minRow; gridRow <= maxRow; gridRow += 1) {
      const bucket = state.spatialGrid.get(gridKey(gridColumn, gridRow));
      if (!bucket) continue;
      for (let index = 0; index < bucket.length; index += 1) found.push(bucket[index]);
    }
  }
  return found;
}

function closestEnemy(state, x, y, maxDistance = Infinity) {
  let best = null;
  let bestSq = maxDistance * maxDistance;
  if (Number.isFinite(maxDistance) && state.spatialGrid.size > 0) {
    const reach = Math.max(1, Math.ceil(maxDistance / GRID_SIZE));
    const column = Math.floor(x / GRID_SIZE);
    const row = Math.floor(y / GRID_SIZE);
    const bounds = state.spatialBounds;
    const minColumn = Math.max(column - reach, bounds.minColumn);
    const maxColumn = Math.min(column + reach, bounds.maxColumn);
    const minRow = Math.max(row - reach, bounds.minRow);
    const maxRow = Math.min(row + reach, bounds.maxRow);
    for (let gridColumn = minColumn; gridColumn <= maxColumn; gridColumn += 1) {
      for (let gridRow = minRow; gridRow <= maxRow; gridRow += 1) {
        const bucket = state.spatialGrid.get(gridKey(gridColumn, gridRow));
        if (!bucket) continue;
        for (let index = 0; index < bucket.length; index += 1) {
          const enemy = bucket[index];
          if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
          const dx = enemy.x - x;
          const dy = enemy.y - y;
          const distanceSq = dx * dx + dy * dy;
          if (distanceSq < bestSq) {
            best = enemy;
            bestSq = distanceSq;
          }
        }
      }
    }
  } else {
    for (let index = 0; index < state.enemies.length; index += 1) {
      const enemy = state.enemies[index];
      if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestSq) {
        best = enemy;
        bestSq = distanceSq;
      }
    }
  }
  if (state.phase === "boss" && state.boss.active && !state.boss.dead) {
    const dx = state.boss.x - x;
    const dy = state.boss.y - y;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq < bestSq) best = state.boss;
  }
  return best;
}

function hasLivingEnemy(enemies) {
  for (let index = 0; index < enemies.length; index += 1) {
    if (!enemies[index].dead) return true;
  }
  return false;
}

function allRouteHostilesKilled(state) {
  if (state?.expedition?.midBoss && !state.expedition.midBoss.defeated) return false;
  if (state?.expedition?.mission) return state.expedition.mission.complete && !state.expedition.mission.failed;
  return state?.spawnedEnemies >= state?.enemyBudget
    && state?.killedEnemies >= state?.enemyBudget
    && !hasLivingEnemy(state?.enemies ?? []);
}

function gainXp(state, amount) {
  const player = state.player;
  player.xp += amount * player.xpGainMultiplier;
  let gainedLevels = 0;
  while (player.xp >= player.nextXp && player.level < 99) {
    player.xp -= player.nextXp;
    player.level += 1;
    gainedLevels += 1;
    state.stats.levels = player.level;
    player.nextXp = xpRequirementForLevel(player.level);
    state.levelFlow.queuedLevels += 1;
  }
  if (gainedLevels > 0) {
    emit(state, "levelQueued", {
      levels: gainedLevels,
      queuedLevels: state.levelFlow.queuedLevels,
      level: player.level,
    });
  }
}

function updateLevelFlow(state) {
  if (state.levelupPending || state.phase !== "swarm" || state.expedition?.awaitingBossEntry) return;
  const flow = state.levelFlow;
  const player = state.player;
  if (state.rewardCycle === 0 && flow.queuedLevels === 0 && state.time >= flow.firstDeadline) {
    player.level += 1;
    state.stats.levels = player.level;
    player.nextXp = xpRequirementForLevel(player.level);
    flow.queuedLevels = 1;
    emit(state, "trainingMilestone", { level: player.level, deadline: flow.firstDeadline });
  }
  if (flow.queuedLevels <= 0 || state.time < flow.nextOfferAt) return;

  flow.batchLevels = flow.queuedLevels;
  flow.queuedLevels = 0;
  flow.lastOfferAt = state.time;
  state.rewardOptions = buildRewardOffer(state, flow.batchLevels);
  state.rewardCycle += 1;
  if (state.rewardOptions.length === 0) {
    // Every protocol is already at its final evolution. Resolve the queued
    // levels as the existing overflow bonus instead of reopening a blank
    // modal or recycling mastered cards back into the choice pool.
    applyBatchOverflowBonus(state, flow.batchLevels);
    emit(state, "rewardPoolMastered", { levels: flow.batchLevels });
    flow.batchLevels = 0;
    flow.lastChoiceAt = state.time;
    flow.nextOfferAt = state.time + flow.combatInterval;
    return;
  }
  state.levelupPending = true;
  state.flash = Math.max(state.flash, 0.34);
  emit(state, "levelUp", {
    level: player.level,
    levels: flow.batchLevels,
    options: state.rewardOptions.map((option) => option.id),
  });
  addText(
    state,
    flow.batchLevels > 1 ? `LEVEL ${player.level} · ×${flow.batchLevels}` : `LEVEL ${player.level}`,
    player.x,
    player.y - 52,
    "#ffe371",
    1.35,
  );
}

function spawnXpPickup(state, enemy) {
  if (state.pickups.length >= MAX_PICKUPS) {
    gainXp(state, enemy.xp);
    return;
  }
  state.pickups.push({
    id: ++state.nextEntityId,
    type: "xp",
    x: enemy.x,
    y: enemy.y,
    vx: 0,
    vy: 0,
    value: enemy.xp,
    age: 0,
    radius: enemy.elite ? 8 : 5,
    dead: false,
  });
}

function killEnemy(state, enemy, source = "weapon") {
  if (enemy.dead) return;
  cancelSniperAim(state, enemy);
  enemy.selfDestructArmed = false;
  enemy.selfDestructTimer = 0;
  enemy.dead = true;
  enemy.hp = 0;
  enemy.deathTimer = enemy.elite ? 0.46 : 0.32;
  enemy.animationState = "death";
  enemy.animationTimer = enemy.deathTimer;
  enemy.attackState = "idle";
  if (enemy.isMidBoss && state.expedition?.midBoss) {
    state.expedition.midBoss.defeated = true;
    enemy.activePattern = null;
    enemy.specialState = "defeated";
    enemy.vx = enemy.vy = 0;
    state.expedition.objective = state.expedition.mission?.message || state.regionObjective;
    const healing = Math.min(state.player.maxHp - state.player.hp, state.player.maxHp * .1);
    state.player.hp += healing;
    emit(state, "midBossDefeated", {
      ...midBossEvent(enemy), healing,
      next: state.expedition.mission ? "objective" : "field",
    });
    addText(state, healing >= 1 ? `중간 보스 처치 · 체력 +${Math.floor(healing)}` : "중간 보스 처치", state.player.x, state.player.y - 82, "#72f2ff", 1.25);
  } else {
    state.killedEnemies += 1;
  }
  state.stats.kills += 1;
  if (source !== "selfDestruct") recordChainKill(state, enemy, emit);
  if (source === "selfDestruct" || source === "terrain") state.stats.environmentKills += 1;
  else if (PROJECTILE_DAMAGE_SOURCES.has(source) || MELEE_DAMAGE_SOURCES.has(source)) state.stats.directKills += 1;
  else if (ALLY_DAMAGE_SOURCES.has(source)) state.stats.supportKills += 1;
  else state.stats.abilityKills += 1;
  if (state.stats.kills % 25 === 0) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6 * state.player.healingMultiplier);
    if (state.stats.kills % 100 === 0) {
      addText(state, "전투 수리 +6", state.player.x, state.player.y - 46, "#8dffc0", 0.88);
      burst(state, state.player.x, state.player.y, "#72f0ad", 8, 120, 0.42, 4);
    }
  }
  if (source !== "selfDestruct") spawnXpPickup(state, enemy);
  else if (state.expedition && !state.signalRun && !state.expedition.mission) {
    // A drone kited into empty ground gives partial salvage, never chain credit.
    gainXp(state, Math.floor(enemy.xp / 2));
  }
  burst(state, enemy.x, enemy.y, enemy.elite ? "#ffe06b" : enemy.color, enemy.elite ? 16 : 6, enemy.elite ? 250 : 150, 0.55, enemy.elite ? 7 : 4);
  if (enemy.elite && !enemy.isMidBoss) addText(state, "정예 격파", enemy.x, enemy.y - 28, "#ffe371", 0.9);
  if (!enemy.isMidBoss && (state.killedEnemies % 4 === 0 || enemy.elite)) emit(state, "enemyKilled", { type: enemy.type, elite: enemy.elite, source });
}

function cancelSniperAim(state, enemy) {
  if (!enemy || finite(enemy.aimTimer) <= 0) return false;
  enemy.aimTimer = 0;
  enemy.attackState = "idle";
  for (const telegraph of state.telegraphs) {
    if (telegraph.type === "sniperAim" && telegraph.ownerEnemyId === enemy.id) telegraph.life = 0;
  }
  return true;
}

function outgoingDamage(state, amount) {
  return amount * finite(state.player?.overdriveDamage, 1) * (state.resonance.active > 0 ? 1.3 : 1) * (relayActive(state, 'vesper') ? 1.24 : 1);
}

function damageEnemy(state, enemy, amount, source = "weapon") {
  if (!enemy || enemy.dead || finite(enemy.spawnDelay) > 0 || amount <= 0) return 0;
  const raw = outgoingDamage(state, amount);
  const dealt = Math.min(enemy.hp, enemy.isMidBoss ? midBossDamage(state, enemy, raw, emit, burst, source) : raw);
  enemy.hp -= dealt;
  enemy.hitFlash = 0.09;
  enemy.hitStun = Math.max(enemy.hitStun, 0.075);
  enemy.animationState = "hit";
  enemy.animationTimer = Math.max(enemy.animationTimer, 0.1);
  recordDamageEvent(state, source);
  state.stats.damageDealt += dealt;
  if (enemy.hp <= 0) killEnemy(state, enemy, source);
  return dealt;
}

function detonateSuicideDrone(state, enemy, player) {
  const blastRadius = Math.max(1, finite(
    enemy.selfDestructBlastRadius,
    enemy.elite ? SUICIDE_ELITE_BLAST_RADIUS : SUICIDE_BLAST_RADIUS,
  ));
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const collisionRadius = blastRadius + player.radius;
  const caughtInBlast = dx * dx + dy * dy <= collisionRadius * collisionRadius;
  const damage = enemy.damage;
  const hitPlayer = caughtInBlast
    ? damagePlayer(state, damage, "suicideDrone", { critical: true, invulnerability: 0.62, hitStun: 0.28 })
    : false;
  state.shockwaves.push({
    type: "enemySelfDestruct",
    enemy: true,
    x: enemy.x,
    y: enemy.y,
    maxRadius: blastRadius,
    radius: blastRadius,
    life: 0.52,
    maxLife: 0.52,
    color: "#ff405f",
    width: 12,
  });
  burst(state, enemy.x, enemy.y, "#ff5d42", enemy.elite ? 34 : 24, enemy.elite ? 420 : 340, 0.72, enemy.elite ? 9 : 7);
  state.shake = Math.max(state.shake, enemy.elite ? 20 : 15);
  emit(state, "enemySelfDestruct", {
    damage,
    elite: enemy.elite,
    x: enemy.x,
    y: enemy.y,
    blastRadius,
    caughtInBlast,
    hitPlayer,
  });
  killEnemy(state, enemy, "selfDestruct");
}

function triggerBossStage(state, stage) {
  const boss = state.boss;
  boss.stage = stage;
  if (state.expedition) boss.radius = stage === 3 ? 150 : 130;
  boss.enrage = stage === 3 ? 2.15 : 1.5;
  boss.transformTimer = boss.transformDuration;
  boss.groggy = 0;
  boss.groggyDuration = 0;
  boss.groggyMultiplier = 1;
  boss.damageMultiplier = 1;
  boss.phaseFlash = 1;
  boss.alertPulses = 2;
  boss.alertPulseTimer = 0.42;
  // The cooldown only advances after transformation finishes.
  boss.patternCooldown = OUTER_DEFUSAL[state.regionId] != null ? .42 : boss.transformDuration + .38;
  boss.rageWarning = null;
  boss.parryWindow = null;
  boss.weakness = 0;
  boss.helioOpening = null;
  boss.chronoOpening = null;
  boss.breach = false;
  boss.rageBurstCooldown = 2.5;
  boss.activePattern = null;
  boss.animationState = "transform";
  boss.animationTimer = boss.transformDuration;
  boss.attackState = "transform";
  boss.attackTimer = boss.transformDuration;
  boss.recoil = 1.4;
  boss.vx = 0;
  boss.vy = 0;
  state.telegraphs.length = 0;
  state.enemyProjectiles.length = 0;
  state.shake = Math.max(state.shake, 20 + stage * 3);
  state.flash = Math.max(state.flash, 0.72);
  burst(state, boss.x, boss.y, stage >= 3 ? "#ff8a3d" : "#ff385d", 52, 390, 0.92, 8);
  state.shockwaves.push({ type: "bossTransform", enemy: true, x: boss.x, y: boss.y, maxRadius: 360, life: 1.15, maxLife: 1.15, color: stage >= 3 ? "#ffad4f" : "#ff385d", width: 16 });
  addText(state, stage >= 3 ? "코어 붕괴 · 3단계" : "장갑 파괴 · 2단계", boss.x, boss.y - 112, "#fff0d0", 1.35);
  emit(state, "bossStage", { stage, enrage: boss.enrage, pulses: 3 });
}

function damageBoss(state, amount, source = "weapon") {
  const boss = state.boss;
  if (!boss.active || boss.dead || boss.transformTimer > 0 || amount <= 0) return 0;
  const vulnerabilityMultiplier = boss.groggy > 0
    ? boss.groggyMultiplier
    : boss.weakness > 0 ? 2 : 1;
  const multiplier = vulnerabilityMultiplier
    * (boss.bombArmorTimer > 0 ? boss.bombArmorDamageMultiplier : 1);
  boss.damageMultiplier = multiplier;
  const dealt = Math.min(boss.hp, outgoingDamage(state, amount * multiplier));
  boss.hp -= dealt;
  if (boss.hp > 0) chargeResonance(state, 350 * dealt / boss.maxHp, emit);
  boss.hitFlash = 0.1;
  boss.hitStun = Math.max(boss.hitStun, 0.055);
  if (boss.transformTimer <= 0 && boss.animationState !== "attack") {
    boss.animationState = "hit";
    boss.animationTimer = Math.max(boss.animationTimer, 0.08);
  }
  recordDamageEvent(state, source);
  state.stats.damageDealt += dealt;
  if (boss.hp <= boss.maxHp * 0.7 && boss.stage === 1) triggerBossStage(state, 2);
  else if (boss.hp <= boss.maxHp * 0.38 && boss.stage === 2) triggerBossStage(state, 3);
  if (boss.hp <= 0) {
    boss.hp = 0;
    boss.dead = true;
    boss.deathTimer = 1.25;
    boss.rageWarning = null;
    boss.activePattern = null;
    boss.deathDuration = 1.25;
    boss.animationState = "death";
    boss.animationTimer = boss.deathTimer;
    boss.attackState = "idle";
    boss.parryWindow = null;
    boss.bombSequence = null;
    boss.siren = null;
    state.phase = "victory";
    state.status = "victory";
    state.phaseTime = 0;
    state.shake = 26;
    state.flash = 0.75;
    burst(state, boss.x, boss.y, "#ff385d", 80, 440, 1.2, 9);
    addText(state, "보스 격파", boss.x, boss.y - 100, "#ffffff", 1.5);
    if (state.expedition) emit(state, "scenario", { beat: state.storyBeats.victory, regionId: state.regionId });
    emit(state, "win", {
      kills: state.stats.kills,
      level: state.player.level,
      regionId: state.regionId,
      chapterId: state.chapterId,
    });
  }
  return dealt;
}

function explodeRocket(state, projectile) {
  const targets = state.phase === "boss" ? [] : nearbyEnemies(state, projectile.x, projectile.y, projectile.splash);
  for (const enemy of targets) {
    const distance = Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y);
    if (distance <= projectile.splash + enemy.radius) damageEnemy(state, enemy, projectile.damage * (1 - distance / (projectile.splash * 1.8)), "rocket");
  }
  if (state.phase === "boss") {
    const distance = Math.hypot(state.boss.x - projectile.x, state.boss.y - projectile.y);
    if (distance <= projectile.splash + state.boss.radius) damageBoss(state, projectile.damage, "rocket");
  }
  burst(state, projectile.x, projectile.y, "#ffad55", 18, 260, 0.65, 7);
  state.shake = Math.max(state.shake, 6);
  emit(state, "explosion", { x: projectile.x, y: projectile.y });
}

// Aegis charges individual targets. Vesper instead covers an area, so a
// newly arriving target can still be caught by the delayed rail sweep.
function directedHit(state, target, amount, source) {
  const boss = target === state.boss;
  const emp = (source === "pulse" || source === "stratosRun")
    && target.empCharge?.until > state.time ? target.empCharge : null;
  const step = source === "vesperLockLance" && state.player.vectorFocus;
  const focus = (source === "vesperLockLance" || source === "railBurst")
    && state.empPulses.find(field => field.type === "zeroMark" && field.life > 0
      && field.arena === state.phase && Math.hypot(target.x - field.x, target.y - field.y) <= field.radius + target.radius)
    || (step?.until > state.time && step.arena === state.phase ? step : null);
  if (emp) amount += emp.power * (boss || target.isMidBoss ? 420 : 175);
  if (focus) amount *= source === "railBurst" ? 1.75 : 2.5;
  const dealt = boss ? damageBoss(state, amount, source) : damageEnemy(state, target, amount, source);
  if (dealt > 0 && emp) {
    target.empCharge = null;
    state.shockwaves.push({ type: "empPulse", x: target.x, y: target.y, maxRadius: 84,
      life: 0.24, maxLife: 0.24, color: "#96f5ff", width: 5 });
    if (!emp.confirmed) {
      emp.confirmed = true;
      confirmCombo(state, "회로 과부하", "aegis");
    }
  }
  if (dealt > 0 && focus && !focus.confirmed) {
    focus.confirmed = true;
    confirmCombo(state, "제로 조준", "vesper");
  }
  return dealt;
}

function collidePlayerProjectile(state, projectile, enemy) {
  if (enemy.dead || projectile.dead) return false;
  if (projectile.hitIds?.includes(enemy.id)) return false;
  const dx = projectile.x - enemy.x;
  const dy = projectile.y - enemy.y;
  const collisionRadius = projectile.radius + enemy.radius;
  if (dx * dx + dy * dy > collisionRadius * collisionRadius) return false;
  const dealt = directedHit(state, enemy, projectile.damage, projectile.kind);
  if (dealt > 0) recordProjectileAccuracyHit(state, projectile, enemy);
  if (dealt > 0) applyNoxWarrantHit(state, projectile, enemy);
  if (projectile.kind === "rocket") {
    projectile.dead = true;
    return true;
  }
  if (projectile.pierce > 0) {
    projectile.hitIds?.push(enemy.id);
    projectile.pierce -= 1;
  } else {
    projectile.dead = true;
  }
  return false;
}

function collideProjectileWithEnemyGrid(state, projectile) {
  let rocketImpact = false;
  if (state.spatialGrid.size === 0) {
    for (let index = 0; index < state.enemies.length; index += 1) {
      rocketImpact = collidePlayerProjectile(state, projectile, state.enemies[index]);
      if (rocketImpact || projectile.dead) break;
    }
    return rocketImpact;
  }
  const queryRadius = projectile.radius + 28;
  const reach = Math.max(1, Math.ceil(queryRadius / GRID_SIZE));
  const column = Math.floor(projectile.x / GRID_SIZE);
  const row = Math.floor(projectile.y / GRID_SIZE);
  collisionBuckets:
  for (let dxCell = -reach; dxCell <= reach; dxCell += 1) {
    for (let dyCell = -reach; dyCell <= reach; dyCell += 1) {
      const bucket = state.spatialGrid.get(gridKey(column + dxCell, row + dyCell));
      if (!bucket) continue;
      for (let index = 0; index < bucket.length; index += 1) {
        rocketImpact = collidePlayerProjectile(state, projectile, bucket[index]);
        if (rocketImpact || projectile.dead) break collisionBuckets;
      }
    }
  }
  return rocketImpact;
}

function updateProjectiles(state, dt) {
  const world = activeWorldSize(state);
  for (const projectile of state.projectiles) {
    if (projectile.dead) continue;
    projectile.age += dt;
    projectile.life -= dt;
    projectile.px = projectile.x;
    projectile.py = projectile.y;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    const terrainHit = hasRegionalTerrain(state) && terrainContact(projectile.px, projectile.py, projectile.x, projectile.y, projectile.radius || 0, activeTerrainSites(state));
    if (terrainHit) {
      hitTerrain(state, terrainHit.obstacle, projectile.damage);
      projectile.x = projectile.px + (projectile.x - projectile.px) * terrainHit.t;
      projectile.y = projectile.py + (projectile.y - projectile.py) * terrainHit.t;
      projectile.dead = true;
      burst(state, projectile.x, projectile.y, '#80c9d3', 3, 40, .12, 2);
      continue;
    }
    if (projectile.life <= 0 || projectile.x < -80 || projectile.x > world.width + 80 || projectile.y < -80 || projectile.y > world.height + 80) {
      if (projectile.kind === "rocket" && projectile.life <= 0) explodeRocket(state, projectile);
      projectile.dead = true;
      continue;
    }

    if (state.phase === "boss") {
      const boss = state.boss;
      if (boss.active && !boss.dead && Math.hypot(projectile.x - boss.x, projectile.y - boss.y) <= projectile.radius + boss.radius) {
        const dealt = directedHit(state, boss, projectile.damage, projectile.kind);
        if (dealt > 0) recordProjectileAccuracyHit(state, projectile, boss);
        if (dealt > 0) applyNoxWarrantHit(state, projectile);
        if (projectile.kind === "rocket") explodeRocket(state, projectile);
        projectile.dead = true;
      }
      continue;
    }

    const rocketImpact = collideProjectileWithEnemyGrid(state, projectile);
    // Splash runs only after the direct bucket walk, so its shared AoE scratch
    // buffer cannot invalidate an in-progress projectile query.
    if (rocketImpact) explodeRocket(state, projectile);
  }
  compact(state.projectiles, keepAliveEntity);
}

function pushEnemyProjectile(state, x, y, angle, speed, damage, kind = "enemy", radius = 7, life = 4) {
  if (state.enemyProjectiles.length >= MAX_ENEMY_PROJECTILES) return false;
  state.enemyProjectiles.push({
    id: ++state.nextEntityId,
    kind,
    x,
    y,
    px: x,
    py: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    angle,
    speed,
    damage,
    radius,
    color: String(kind).includes("sniper") ? "#ff3d68" : kind === "boss" ? "#ff385d" : "#ff9f57",
    age: 0,
    animationState: "flight",
    life,
    dead: false,
  });
  return true;
}

function damagePlayer(state, amount, source, options = {}) {
  const player = state.player;
  if (player.dead
    || amount <= 0
    || state.phase === "victory"
    || state.phase === "defeat") return false;
  if (!options.unavoidable && player.invulnerability > 0) {
    perfectDodge(state, emit, addText);
    return false;
  }
  const rawAmount = amount;
  const openingDamageScale = expeditionEntryDamageScale(state);
  amount *= openingDamageScale;
  if (!options.unavoidable && state.resonance.active && state.resonance.profile === "aegis") amount *= 0.6;
  if (!options.unavoidable && relayActive(state, 'aegis')) amount *= .65;
  const wardActive = player.aegisWardTimer > 0;
  const damageReduction = wardActive ? clamp(finite(player.aegisWardDamageReduction), 0, 0.75) : 0;
  amount *= 1 - damageReduction;
  let remaining = amount;
  if (player.yunaShield > 0) {
    const absorbed = Math.min(player.yunaShield, remaining);
    player.yunaShield -= absorbed;
    remaining -= absorbed;
    if (player.yunaShield <= 0) player.yunaShieldTimer = 0;
  }
  if (player.aegisWardShield > 0) {
    const absorbed = Math.min(player.aegisWardShield, remaining);
    player.aegisWardShield -= absorbed;
    remaining -= absorbed;
  }
  if (player.shield > 0) {
    const absorbed = Math.min(player.shield, remaining);
    player.shield -= absorbed;
    remaining -= absorbed;
  }
  if (remaining > 0) player.hp = Math.max(0, player.hp - remaining);
  player.shieldDelay = 3.5;
  player.invulnerability = Math.max(player.invulnerability, finite(options.invulnerability, 0.48));
  player.hitFlash = 0.16;
  if (!wardActive) player.hitStun = Math.max(player.hitStun, finite(options.hitStun, 0.18));
  if (!wardActive && options.stun > 0) {
    player.stunTimer = Math.max(player.stunTimer, options.stun);
    player.stunDuration = Math.max(player.stunDuration, options.stun);
    player.dashTimer = 0;
    player.animationState = "stunned";
    player.animationTimer = Math.max(player.animationTimer, options.stun);
    emit(state, "playerStunned", { duration: options.stun, source });
  }
  state.stats.damageTaken += amount;
  if (state.boss?.activePattern?.chrono) state.boss.activePattern.hit = true;
  state.shake = Math.max(state.shake, options.critical ? 18 : 10);
  burst(state, player.x, player.y, options.critical ? "#ffcf62" : "#ff4968", options.critical ? 22 : 12, options.critical ? 320 : 220, 0.48, options.critical ? 7 : 5);
  addText(state, options.critical ? `CRITICAL -${Math.round(amount)}` : `-${Math.round(amount)}`, player.x, player.y - 34, options.critical ? "#ffe08a" : "#ff647a", options.critical ? 1.1 : 0.9);
  emit(state, "playerHit", {
    damage: amount,
    rawDamage: rawAmount,
    reducedBy: rawAmount - amount,
    openingDamageScale,
    source,
    critical: Boolean(options.critical),
    stun: wardActive ? 0 : options.stun || 0,
    statusImmune: wardActive,
  });
  if (player.hp <= 0) {
    state.stats.defeatSource = source;
    player.hp = 0;
    player.dead = true;
    player.deathTimer = 0.9;
    player.deathDuration = 0.9;
    player.animationState = "death";
    player.animationTimer = player.deathTimer;
    state.phase = "defeat";
    state.status = "defeat";
    state.phaseTime = 0;
    emit(state, "loss", { reason: source, kills: state.stats.kills });
  }
  return true;
}

function updateEnemyProjectiles(state, dt) {
  const player = state.player;
  const world = activeWorldSize(state);
  for (const projectile of state.enemyProjectiles) {
    if (projectile.dead) continue;
    projectile.age += dt;
    projectile.life -= dt;
    projectile.px = projectile.x;
    projectile.py = projectile.y;
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    const terrainHit = hasRegionalTerrain(state) && terrainContact(projectile.px, projectile.py, projectile.x, projectile.y, projectile.radius || 0, activeTerrainSites(state));
    if (terrainHit) {
      noteTerrainInterception(state, terrainHit.obstacle, projectile);
      hitTerrain(state, terrainHit.obstacle, projectile.damage);
      projectile.x = projectile.px + (projectile.x - projectile.px) * terrainHit.t;
      projectile.y = projectile.py + (projectile.y - projectile.py) * terrainHit.t;
      projectile.dead = true;
      continue;
    }
    if (projectile.life <= 0 || projectile.x < -100 || projectile.x > world.width + 100 || projectile.y < -100 || projectile.y > world.height + 100) {
      projectile.dead = true;
      continue;
    }
    const dx = projectile.x - player.x;
    const dy = projectile.y - player.y;
    const collisionRadius = projectile.radius + player.radius;
    // Also reward dodging *away* from an incoming shot. Test its actual,
    // post-terrain path against the space occupied before the dash.
    const meter = state.resonance;
    const previousDodges = state.stats.perfectDodges;
    if (meter.dodgeWindow > 0 && projectile.damage > 0
      && pointLineDistance(meter.originX, meter.originY, projectile.px, projectile.py, projectile.x, projectile.y) <= collisionRadius) {
      perfectDodge(state, emit, addText);
    }
    if (dx * dx + dy * dy <= collisionRadius * collisionRadius) {
      if (damagePlayer(state, projectile.damage, projectile.kind)) {
        if (projectile.kind === "boss") state.stats.bossPatternsHit += 1;
      }
      projectile.dead = true;
    }
    if (state.stats.perfectDodges > previousDodges && projectile.volleyOwner) {
      reverseVolley(state, projectile, emit, addText);
    }
  }
  compact(state.enemyProjectiles, keepAliveEntity);
}

function updateAuthoredMidBossCombat(state, enemy, player, role, distance, towardX, towardY, dt, arena, moveBlendRate) {
  if (!enemy.isMidBoss) return false;
  updateMidBoss(state, enemy, dt, arena, { emit, damagePlayer, pointLineDistance, pushEnemyProjectile, burst });
  return true;
}

function updateEnemies(state, dt) {
  const player = state.player;
  const arena = activeArena(state);
  let deathDamping = 0;
  const moveBlendRate = 1 - Math.exp(-dt * 10);
  const sniperLockCap = getSniperLockCap(state);
  let activeSniperLocks = 0;
  for (const enemy of state.enemies) {
    if (enemy.dead || finite(enemy.aimTimer) <= 0 || finite(enemy.disabledTimer) > 0) continue;
    const role = enemy.combatRole ?? ENEMY_DATA[enemy.type]?.role;
    const deepPursuit = Boolean(state.expedition
      && Math.hypot(player.x - enemy.x, player.y - enemy.y) > EXPEDITION_DEEP_PURSUIT_DISTANCE);
    if (role === "sniper" && !deepPursuit) activeSniperLocks += 1;
  }
  for (const enemy of state.enemies) {
    if (enemy.dead) {
      if (deathDamping === 0) deathDamping = Math.pow(0.018, dt);
      enemy.deathTimer = Math.max(0, enemy.deathTimer - dt);
      enemy.animationTimer = Math.max(0, enemy.animationTimer - dt);
      enemy.vx *= deathDamping;
      enemy.vy *= deathDamping;
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      continue;
    }
    if (finite(enemy.spawnDelay) > 0) {
      enemy.spawnDelay = Math.max(0, enemy.spawnDelay - dt);
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.animationState = "spawn";
      if (enemy.spawnDelay <= 0) emit(state, "enemyMaterialized", { enemy: enemy.type, gate: enemy.spawnGateId });
      continue;
    }
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
    enemy.hitStun = Math.max(0, enemy.hitStun - dt);
    enemy.recoil = Math.max(0, enemy.recoil - dt * 7.5);
    enemy.attackTimer = Math.max(0, enemy.attackTimer - dt);
    enemy.animationTimer = Math.max(0, enemy.animationTimer - dt);
    enemy.attackCooldown -= dt;
    enemy.shootCooldown -= dt;
    enemy.burstTimer = Math.max(0, finite(enemy.burstTimer) - dt);
    let wasAiming = finite(enemy.aimTimer) > 0;
    enemy.aimTimer = Math.max(0, finite(enemy.aimTimer) - dt);
    enemy.slow = Math.max(0, enemy.slow - dt);
    enemy.disabledTimer = Math.max(0, finite(enemy.disabledTimer) - dt);
    enemy.orbitHitCooldown = Math.max(0, enemy.orbitHitCooldown - dt);
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distance = Math.max(0.001, Math.hypot(dx, dy));
    const towardX = dx / distance;
    const towardY = dy / distance;
    const deepPursuit = Boolean(state.expedition && distance > EXPEDITION_DEEP_PURSUIT_DISTANCE);
    if (deepPursuit && wasAiming) {
      cancelSniperAim(state, enemy);
      activeSniperLocks = Math.max(0, activeSniperLocks - 1);
      wasAiming = false;
    }
    if (deepPursuit && (enemy.combatRole !== 'siegeWalker' || distance > 920)) {
      enemy.fieldAim = enemy.volley = null;
      enemy.burstShots = 0;
    }
    const slowScale = enemy.slow > 0 ? 0.48 : 1;
    const role = enemy.combatRole ?? ENEMY_DATA[enemy.type]?.role ?? "rifleman";
    if (enemy.disabledTimer > 0 && !enemy.isMidBoss) {
      enemy.fieldAim = enemy.volley = null;
      enemy.burstShots = 0;
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.animationState = "hit";
      enemy.attackState = "disabled";
      enemy.attackTimer = Math.max(enemy.attackTimer, enemy.disabledTimer);
      continue;
    }
    if (updateAuthoredMidBossCombat(state, enemy, player, role, distance, towardX, towardY, dt, arena, moveBlendRate)) {
      if (enemy.hitStun > 0) enemy.animationState = "hit";
      if (enemy.attackTimer <= 0 && enemy.specialState === "idle") enemy.attackState = "idle";
      continue;
    }
    if (role === "suicideDrone" && enemy.selfDestructArmed) {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.angle = Math.atan2(dy, dx);
      enemy.moveBlend += (0 - enemy.moveBlend) * moveBlendRate;
      enemy.selfDestructTimer = Math.max(0, finite(enemy.selfDestructTimer) - dt);
      enemy.attackState = "selfDestruct";
      enemy.attackTimer = Math.max(enemy.attackTimer, enemy.selfDestructTimer);
      enemy.animationState = "attack";
      enemy.animationTimer = Math.max(enemy.animationTimer, enemy.selfDestructTimer);
      enemy.recoil = 1;
      if (enemy.selfDestructTimer <= 0) detonateSuicideDrone(state, enemy, player);
      continue;
    }
    let movement = 1;
    if (!deepPursuit && role === "rifleman" && distance < 520) movement = distance < 285 ? -0.5 : 0;
    if (!deepPursuit && role === "siegeWalker" && distance < 620) movement = distance < 330 ? -0.28 : 0;
    if (!deepPursuit && role === "sniper") movement = wasAiming ? 0 : distance < 520 ? -0.62 : distance < 820 ? 0 : 1;
    // Ranged units reposition when a solid prop blocks the firing lane, rather
    // than camping forever at their preferred distance and shooting the tank.
    if (!wasAiming && hasRegionalTerrain(state) && terrainContact(enemy.x, enemy.y, player.x, player.y, 0, activeTerrainSites(state))) movement = 1;
    const movementSpeed = deepPursuit
      ? Math.max(enemy.speed, finite(player.speed, 245) * EXPEDITION_PURSUIT_SPEED_MULTIPLIER)
      : enemy.speed;
    enemy.vx = towardX * movementSpeed * slowScale * movement;
    enemy.vy = towardY * movementSpeed * slowScale * movement;
    steerTerrainEnemy(state, enemy);
    if (enemy.fieldAim || enemy.volley) enemy.vx = enemy.vy = 0;
    enemy.x = clamp(enemy.x + enemy.vx * dt, arena.left, arena.right);
    enemy.y = clamp(enemy.y + enemy.vy * dt, arena.top, arena.bottom);
    enemy.angle = wasAiming
      ? Math.atan2(enemy.lockedAimY - enemy.lockedStartY, enemy.lockedAimX - enemy.lockedStartX)
      : Math.atan2(dy, dx);
    enemy.moveBlend += (Math.min(1, Math.hypot(enemy.vx, enemy.vy) / Math.max(1, enemy.speed)) - enemy.moveBlend) * moveBlendRate;

    if (state.expedition && (role === "rifleman" || role === "siegeWalker")) {
      updateFieldGun(state,enemy,distance,dt,pushEnemyProjectile,emit);
    } else if (!deepPursuit && role === "rifleman" && enemy.burstShots <= 0 && distance < 610 && enemy.shootCooldown <= 0) {
      enemy.burstShots = enemy.elite ? 5 : 3;
      enemy.burstTimer = 0;
      enemy.shootCooldown = enemy.elite ? 1.18 : 1.82;
    }
    if (!state.expedition && role === "rifleman" && enemy.burstShots > 0 && enemy.burstTimer <= 0) {
      const spread = (state.random() - 0.5) * (enemy.elite ? 0.055 : 0.085);
      pushEnemyProjectile(state, enemy.x, enemy.y, enemy.angle + spread, enemy.elite ? 590 : 520, enemy.damage, "rifleman", 4, 2.35);
      enemy.burstShots -= 1;
      enemy.burstTimer = enemy.elite ? 0.075 : 0.105;
      enemy.attackState = "shoot";
      enemy.attackTimer = 0.16;
      enemy.animationState = "attack";
      enemy.animationTimer = 0.16;
      enemy.recoil = 0.72;
      emit(state, "enemyShot", { role, kind: "rifleman", x: enemy.x, y: enemy.y });
    }
    if (!state.expedition && !deepPursuit && role === "siegeWalker" && distance < 860 && enemy.shootCooldown <= 0) {
      const spread = (state.random() - 0.5) * 0.035;
      pushEnemyProjectile(state, enemy.x, enemy.y, enemy.angle + spread, 640, enemy.damage, "siegeCannon", 11, 2.6);
      enemy.shootCooldown = enemy.elite ? 2.1 : 2.75;
      enemy.attackState = "siegeCannon";
      enemy.attackTimer = 0.46;
      enemy.animationState = "attack";
      enemy.animationTimer = 0.46;
      enemy.recoil = 1.45;
      emit(state, "enemyShot", { role, kind: "siegeCannon", x: enemy.x, y: enemy.y });
    }
    if (role === "sniper" && wasAiming && enemy.aimTimer <= 0) {
      activeSniperLocks = Math.max(0, activeSniperLocks - 1);
      const shot = normalize(enemy.lockedAimX - enemy.lockedStartX, enemy.lockedAimY - enemy.lockedStartY);
      const shotAngle = Math.atan2(shot.y, shot.x);
      pushEnemyProjectile(state, enemy.lockedStartX, enemy.lockedStartY, shotAngle, enemy.elite ? 1120 : 980, enemy.damage, "sniper", 7, 2.2);
      enemy.shootCooldown = enemy.elite ? 2.35 : 3.15;
      enemy.attackState = "shoot";
      enemy.attackTimer = 0.32;
      enemy.animationState = "attack";
      enemy.animationTimer = 0.32;
      enemy.recoil = 1.25;
      emit(state, "enemyShot", { role, kind: "sniper", x: enemy.x, y: enemy.y });
    } else if (
      !deepPursuit
      && role === "sniper"
      && !wasAiming
      && distance < 1020
      && enemy.shootCooldown <= 0
      && activeSniperLocks < sniperLockCap
    ) {
      const lead = 0.42;
      enemy.lockedStartX = enemy.x;
      enemy.lockedStartY = enemy.y;
      enemy.lockedAimX = clamp(player.x + player.vx * lead, arena.left, arena.right);
      enemy.lockedAimY = clamp(player.y + player.vy * lead, arena.top, arena.bottom);
      // The first sniper-heavy region teaches crossing the targeting line.
      const practiceLead = state.regionId === "glass-dune" && !state.signalRun ? .16 : 0;
      enemy.aimDuration = (enemy.elite ? 0.68 : 0.92) + practiceLead;
      enemy.aimTimer = enemy.aimDuration;
      const aimAngle = Math.atan2(enemy.lockedAimY - enemy.lockedStartY, enemy.lockedAimX - enemy.lockedStartX);
      state.telegraphs.push({
        id: ++state.nextEntityId,
        type: "sniperAim",
        ownerEnemyId: enemy.id,
        enemy: true,
        life: enemy.aimDuration,
        maxLife: enemy.aimDuration,
        geometry: {
          startX: enemy.lockedStartX,
          startY: enemy.lockedStartY,
          endX: enemy.lockedAimX,
          range: (enemy.elite ? 1120 : 980) * 2.2,
          endY: enemy.lockedAimY,
          angle: aimAngle,
          collisionHalfWidth: 7,
        },
      });
      enemy.attackState = "aim";
      enemy.attackTimer = enemy.aimDuration;
      enemy.animationState = "attack";
      enemy.animationTimer = enemy.aimDuration;
      activeSniperLocks += 1;
      emit(state, "sniperLock", { x: enemy.x, y: enemy.y, targetX: enemy.lockedAimX, targetY: enemy.lockedAimY });
    }
    const contactDx = player.x - enemy.x;
    const contactDy = player.y - enemy.y;
    const contactDistanceSq = contactDx * contactDx + contactDy * contactDy;
    const suicideTriggerRadius = Math.max(1, finite(
      enemy.selfDestructTriggerRadius,
      enemy.elite ? SUICIDE_ELITE_TRIGGER_RADIUS : SUICIDE_TRIGGER_RADIUS,
    ));
    if (role === "suicideDrone" && contactDistanceSq <= suicideTriggerRadius * suicideTriggerRadius) {
      const duration = Math.max(0.1, finite(
        enemy.selfDestructDuration,
        enemy.elite ? SUICIDE_ELITE_ARM_DURATION : SUICIDE_ARM_DURATION,
      ));
      const blastRadius = Math.max(1, finite(
        enemy.selfDestructBlastRadius,
        enemy.elite ? SUICIDE_ELITE_BLAST_RADIUS : SUICIDE_BLAST_RADIUS,
      ));
      enemy.selfDestructArmed = true;
      enemy.selfDestructTimer = duration;
      enemy.selfDestructDuration = duration;
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.moveBlend = 0;
      enemy.attackState = "selfDestruct";
      enemy.attackTimer = duration;
      enemy.animationState = "attack";
      enemy.animationTimer = duration;
      enemy.recoil = 1;
      emit(state, "enemySelfDestructArmed", {
        enemyId: enemy.id,
        elite: enemy.elite,
        x: enemy.x,
        y: enemy.y,
        duration,
        blastRadius,
      });
      continue;
    }
    const contactRadius = enemy.radius + player.radius + 2;
    if (role !== "suicideDrone" && contactDistanceSq <= contactRadius * contactRadius && enemy.attackCooldown <= 0) {
      damagePlayer(state, enemy.damage, enemy.type);
      enemy.attackCooldown = enemy.elite ? 0.62 : 0.9;
      enemy.attackState = "melee";
      enemy.attackTimer = 0.2;
      enemy.animationState = "attack";
      enemy.animationTimer = 0.2;
      enemy.recoil = 0.7;
    }
    if (enemy.hitStun > 0) enemy.animationState = "hit";
    else if (enemy.animationTimer <= 0) enemy.animationState = enemy.moveBlend > 0.08 ? "move" : "idle";
    if (enemy.attackTimer <= 0) enemy.attackState = "idle";
  }
  compact(state.enemies, keepEnemyPresentation);
}

function updatePickups(state, dt) {
  const player = state.player;
  for (const pickup of state.pickups) {
    if (pickup.dead) continue;
    pickup.age += dt;
    const dx = player.x - pickup.x;
    const dy = player.y - pickup.y;
    const distance = Math.max(0.001, Math.hypot(dx, dy));
    if (distance < 190 || pickup.age > 1.15) {
      const speed = clamp(170 + pickup.age * 260, 170, 780);
      pickup.vx = (dx / distance) * speed;
      pickup.vy = (dy / distance) * speed;
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
    }
    if (distance <= player.radius + pickup.radius + 9) {
      pickup.dead = true;
      gainXp(state, pickup.value);
      emit(state, "xp", { amount: pickup.value });
    }
  }
  compact(state.pickups, keepAliveEntity);
}

function updateHealingKits(state, dt) {
  const player = state.player;
  for (const kit of state.healthKits) {
    if (kit.dead) continue;
    kit.age += dt;
    const dx = player.x - kit.x;
    const dy = player.y - kit.y;
    const pickupRadius = player.radius + kit.radius + 7;
    if (dx * dx + dy * dy > pickupRadius * pickupRadius) continue;
    const missing = Math.max(0, player.maxHp - player.hp);
    if (!missing && kit.marked) continue;
    const healed = Math.min(missing, kit.heal * player.healingMultiplier);
    if (healed > 0) {
      kit.dead = true;
      player.hp += healed;
      player.shieldDelay = Math.min(player.shieldDelay, 0.45);
      addText(state, `응급 수리 +${Math.round(healed)}`, player.x, player.y - 50, "#8dffc0", 0.94);
      emit(state, "healthKitPicked", { x: kit.x, y: kit.y, healed });
    } else {
      // Identify the kit once, without spending it or retriggering the pulse every frame.
      kit.marked = true;
      addText(state, "내구도 최대 · 수리 키트 보존", player.x, player.y - 50, "#8dffc0", 0.94);
    }
    burst(state, kit.x, kit.y, "#74f4ff", 14, 170, 0.62, 5);
    state.shockwaves.push({ type: "healthKit", x: kit.x, y: kit.y, maxRadius: 86, life: 0.5, maxLife: 0.5, color: "#74f4ff", width: 8 });
  }
  compact(state.healthKits, keepAliveEntity);
}

function updateOrbitWeapon(state, dt) {
  const level = state.build.weapons.orbit;
  if (level <= 0) {
    state.orbitals.length = 0;
    return;
  }
  const player = state.player;
  player.orbitAngle = (player.orbitAngle + dt * (2.4 + level * 0.16)) % TAU;
  const bladeCount = Math.min(5, 1 + level);
  const distance = 68 + level * 7;
  for (let index = 0; index < bladeCount; index += 1) {
    const angle = player.orbitAngle + (index / bladeCount) * TAU;
    const x = player.x + Math.cos(angle) * distance;
    const y = player.y + Math.sin(angle) * distance;
    let orbital = state.orbitals[index];
    if (!orbital) {
      orbital = { id: index, type: "orbitBlade", x, y, angle: angle + Math.PI * 0.5, radius: 14, level };
      state.orbitals[index] = orbital;
    } else {
      orbital.x = x;
      orbital.y = y;
      orbital.angle = angle + Math.PI * 0.5;
      orbital.level = level;
    }
    if (state.phase === "boss") {
      if (state.boss.active && !state.boss.dead && state.boss.orbitHitCooldown <= 0
        && Math.hypot(state.boss.x - x, state.boss.y - y) <= state.boss.radius + 15) {
        damageBoss(state, (22 + level * 10) * player.damageMultiplier, "orbit");
        state.boss.orbitHitCooldown = 0.22;
      }
      continue;
    }
    for (const enemy of nearbyEnemies(state, x, y, 34)) {
      if (!enemy.dead && enemy.orbitHitCooldown <= 0 && Math.hypot(enemy.x - x, enemy.y - y) <= enemy.radius + 14) {
        damageEnemy(state, enemy, (22 + level * 10) * player.damageMultiplier, "orbit");
        enemy.orbitHitCooldown = 0.28;
      }
    }
  }
  state.orbitals.length = bladeCount;
  player.orbitMasterTimer = Math.max(0, player.orbitMasterTimer - dt);
  if (level >= 5 && player.orbitMasterTimer <= 0) {
    player.orbitMasterTimer = 2.15;
    const radius = 310;
    for (const enemy of nearbyEnemies(state, player.x, player.y, radius)) {
      if (!enemy.dead && Math.hypot(enemy.x - player.x, enemy.y - player.y) <= radius + enemy.radius) {
        damageEnemy(state, enemy, 105 * player.damageMultiplier, "orbitMaster");
      }
    }
    state.shockwaves.push({ type: "orbitMaster", x: player.x, y: player.y, maxRadius: radius, life: 0.55, maxLife: 0.55, color: "#6fffe8", width: 10 });
    emit(state, "masterAttack", { skill: "orbit", x: player.x, y: player.y });
  }
}

function damageArea(state, x, y, radius, damage, source) {
  let hits = 0;
  if (state.phase === "boss") {
    const boss = state.boss;
    if (boss.active && !boss.dead && Math.hypot(boss.x - x, boss.y - y) <= radius + boss.radius) {
      if (damageBoss(state, damage, source) > 0) hits += 1;
    }
    return hits;
  }
  // The grid indexes enemy centers. Include adjacent cells whose body
  // radii can cross the edge of the blast, then test exact distances.
  for (const enemy of nearbyEnemies(state, x, y, radius + GRID_SIZE)) {
    if (enemy.dead || Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.radius) continue;
    if (damageEnemy(state, enemy, damage, source) > 0) hits += 1;
  }
  return hits;
}

function triggerChainLightning(state, level) {
  const limit = (level >= 3 ? 14 : 3 + level * 2) + state.player.overdriveTier * 3;
  const points = [{ x: state.player.x, y: state.player.y }];
  const used = new Set();
  let x = state.player.x;
  let y = state.player.y;
  for (let hop = 0; hop < limit; hop += 1) {
    let target = null;
    let bestSq = (level >= 3 ? 430 : 260) ** 2;
    for (const enemy of state.enemies) {
      if (enemy.dead || used.has(enemy.id)) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq < bestSq) {
        bestSq = distanceSq;
        target = enemy;
      }
    }
    if (!target) break;
    used.add(target.id);
    points.push({ x: target.x, y: target.y });
    damageEnemy(state, target, (48 + level * 26) * state.player.damageMultiplier, "chain");
    x = target.x;
    y = target.y;
  }
  if (state.phase === "boss" && state.boss.active) {
    points.push({ x: state.boss.x, y: state.boss.y });
    damageBoss(state, (90 + level * 48) * state.player.damageMultiplier, "chain");
  }
  if (points.length > 1) {
    state.chains.push({ type: "chain", points, life: 0.36, maxLife: 0.36, alpha: 1, width: level >= 3 ? 7 : 4, color: level >= 3 ? "#fff2a1" : "#8ff9ff" });
    emit(state, level >= 3 ? "masterAttack" : "skillAttack", { skill: "chain", hits: points.length - 1 });
  }
}

function triggerNova(state, level) {
  const radius = (level >= 3 ? 390 : 150 + level * 58) + state.player.overdriveTier * 22;
  const damage = (64 + level * 48) * state.player.damageMultiplier;
  damageArea(state, state.player.x, state.player.y, radius, damage, "nova");
  state.shockwaves.push({ type: "nova", x: state.player.x, y: state.player.y, maxRadius: radius, life: 0.72, maxLife: 0.72, color: level >= 3 ? "#fff0a6" : "#8ffcff", width: level >= 3 ? 15 : 9 });
  if (level >= 3) {
    state.shockwaves.push({ type: "novaEcho", x: state.player.x, y: state.player.y, maxRadius: radius * 0.72, life: 1.02, maxLife: 1.02, color: "#7ef4ff", width: 8 });
    if (state.player.overdriveTier >= 3) state.shockwaves.push({ type: "novaMaster", x: state.player.x, y: state.player.y, maxRadius: radius * 1.18, life: 1.22, maxLife: 1.22, color: "#fff0a6", width: 12 });
    state.shake = Math.max(state.shake, 13);
  }
  emit(state, level >= 3 ? "masterAttack" : "skillAttack", { skill: "nova", radius });
}

function strikeTarget(state, index) {
  if (state.phase === "boss" && state.boss.active) return { x: state.boss.x, y: state.boss.y };
  const live = state.enemies;
  if (!live.length) return { x: state.player.x, y: state.player.y };
  const enemy = live[(index * 37 + state.stats.ultimateCasts * 11) % live.length];
  return { x: enemy.x, y: enemy.y };
}

function triggerAirstrike(state, upgradeRank) {
  const count = (upgradeRank >= 3 ? 15 : 6 + upgradeRank * 3) + state.player.overdriveTier * 3;
  const arena = activeArena(state);
  for (let index = 0; index < count; index += 1) {
    const target = strikeTarget(state, index);
    const spread = upgradeRank >= 3 ? 72 : 34 + upgradeRank * 8;
    state.airstrikes.push({
      id: ++state.nextEntityId,
      type: "airstrike",
      phase: "warning",
      x: clamp(target.x + (state.random() - 0.5) * spread, arena.left + 26, arena.right - 26),
      y: clamp(target.y + (state.random() - 0.5) * spread, arena.top + 26, arena.bottom - 26),
      radius: 91 + upgradeRank * 15,
      damage: (223 + upgradeRank * 88) * state.player.damageMultiplier,
      life: 1.05 + index * 0.035,
      maxLife: 1.05 + index * 0.035,
    });
  }
  state.stats.ultimateCasts += 1;
  emit(state, "ultimateWarning", { skill: "airstrike", count });
}

function triggerOmegaLaser(state, upgradeRank) {
  const direction = normalize(state.aim.x - state.player.x, state.aim.y - state.player.y);
  const beam = {
    id: ++state.nextEntityId,
    type: "omegaLaser",
    phase: "charge",
    x1: state.player.x,
    y1: state.player.y,
    x2: state.player.x + direction.x * 1500,
    y2: state.player.y + direction.y * 1500,
    angle: Math.atan2(direction.y, direction.x),
    width: upgradeRank >= 3 ? 116 : 72 + upgradeRank * 14,
    damage: (175 + upgradeRank * 70) * state.player.damageMultiplier,
    charge: 0.68,
    chargeMax: 0.68,
    life: upgradeRank >= 3 ? 1.95 : 1.55,
    maxLife: upgradeRank >= 3 ? 1.95 : 1.55,
    tickTimer: 0,
    color: upgradeRank >= 3 ? "#fff2a5" : "#72f7ff",
    alpha: 1,
  };
  state.beams.push(beam);
  state.stats.ultimateCasts += 1;
  emit(state, "ultimateWarning", { skill: "omegaLaser" });
}

function updateAirstrikes(state, dt) {
  for (const strike of state.airstrikes) {
    strike.life -= dt;
    if (strike.phase === "warning" && strike.life <= 0) {
      strike.phase = "impact";
      strike.life = 0.32;
      strike.maxLife = 0.32;
      damageArea(state, strike.x, strike.y, strike.radius, strike.damage, "airstrike");
      burst(state, strike.x, strike.y, "#ffcf68", 16, 330, 0.62, 7);
      state.shockwaves.push({ type: "airstrike", x: strike.x, y: strike.y, maxRadius: strike.radius, life: 0.42, maxLife: 0.42, color: "#ffbd58", width: 10 });
      state.shake = Math.max(state.shake, 8);
      emit(state, "ultimateImpact", { skill: "airstrike", x: strike.x, y: strike.y });
    }
  }
  compact(state.airstrikes, keepPositiveLife);
}

function updateOmegaBeams(state, dt) {
  for (const beam of state.beams) {
    beam.life -= dt;
    beam.alpha = clamp(beam.life / Math.max(0.001, beam.maxLife * 0.45), 0, 1);
    if (beam.phase === "charge") {
      beam.charge -= dt;
      if (beam.charge <= 0) {
        beam.phase = "active";
        state.shake = Math.max(state.shake, 20);
        emit(state, "ultimateFire", { skill: "omegaLaser" });
      }
      continue;
    }
    beam.tickTimer -= dt;
    if (beam.tickTimer > 0) continue;
    beam.tickTimer = 0.1;
    if (state.phase === "boss") {
      if (pointLineDistance(state.boss.x, state.boss.y, beam.x1, beam.y1, beam.x2, beam.y2) <= beam.width * 0.5 + state.boss.radius) {
        damageBoss(state, beam.damage, "omegaLaser");
      }
    } else {
      for (const enemy of state.enemies) {
        if (!enemy.dead && pointLineDistance(enemy.x, enemy.y, beam.x1, beam.y1, beam.x2, beam.y2) <= beam.width * 0.5 + enemy.radius) {
          damageEnemy(state, enemy, beam.damage, "omegaLaser");
        }
      }
    }
  }
  compact(state.beams, keepPositiveLife);
}

function supportCooldownDuration(state, skill) {
  const rank = state.build.skills[skill] || 0;
  const overdriveCooldownScale = Math.max(0.26, state.player.overdriveHaste * 0.94);
  if (skill === "chain") return (rank >= 3 ? 1.65 : 3.2 - Math.max(1, rank) * 0.38) * overdriveCooldownScale;
  if (skill === "nova") return (rank >= 3 ? 3.8 : 6.4 - Math.max(1, rank) * 0.7) * overdriveCooldownScale;
  if (skill === "airstrike") return (rank >= 3 ? 14 : 26 - Math.max(1, rank) * 3) * overdriveCooldownScale;
  return (rank >= 3 ? 20 : 34 - Math.max(1, rank) * 4) * overdriveCooldownScale;
}

function manualAbilityDefinitionFor(state, characterId, ability) {
  const aegisWeaponId = state.player.aegisWeaponId ?? state.player.mainWeaponId;
  return manualAbilityDefinitionsFor(characterId, aegisWeaponId)[ability];
}

function manualAbilityDefinition(state, ability) {
  return manualAbilityDefinitionFor(state, state.player.characterId, ability);
}

function manualAbilityCooldownDuration(state, ability) {
  return manualAbilityDefinition(state, ability)?.baseCooldown ?? 0;
}

function hasManualCombatTarget(state) {
  if (state.phase === "boss") return Boolean(state.boss.active && !state.boss.dead);
  return state.enemies.some((enemy) => !enemy.dead);
}

export function isManualAbilityUnlocked(state, ability, characterId = state?.player?.characterId) {
  return getCharacterAbilityUnlockState(
    state?.characterSkillRanks,
    characterId,
    ability,
  ).unlocked;
}

function manualAbilityAvailable(state, ability) {
  const entry = ensureManualAbilityBanks(state)[ability];
  if (!entry || !isManualAbilityUnlocked(state, ability) || state.player.dead || state.player.stunTimer > 0 || entry.cooldown > 0) return false;
  return ability === "helixTempest" ? hasManualCombatTarget(state) : true;
}

function rejectManualAbility(state, ability, reason) {
  const definition = manualAbilityDefinition(state, ability);
  const entry = ensureManualAbilityBanks(state)[ability];
  emit(state, "manualAbilityRejected", {
    ability: definition.id,
    key: definition.key,
    reason,
    cooldown: Math.max(0, finite(entry.cooldown)),
  });
  return false;
}

function commitManualAbility(state, ability, payload = {}) {
  armRelay(state);
  const definition = manualAbilityDefinition(state, ability);
  const entry = ensureManualAbilityBanks(state)[ability];
  const cooldown = manualAbilityCooldownDuration(state, ability);
  entry.cooldown = cooldown;
  entry.maxCooldown = cooldown;
  state.stats.activeAbilityCasts[definition.id] = finite(state.stats.activeAbilityCasts[definition.id]) + 1;
  emit(state, "manualAbilityActivated", {
    ability: definition.id,
    key: definition.key,
    name: definition.name,
    cooldown,
    ...payload,
  });
  return true;
}

function applySwordAbilityArea(state, x, y, radius, damage, source, executeOrdinary = false) {
  damageTerrainArea(state, x, y, radius, damage);
  let hits = 0;
  if (state.phase === "boss") {
    const boss = state.boss;
    if (boss.active && !boss.dead && Math.hypot(boss.x - x, boss.y - y) <= radius + boss.radius) {
      if (damageBoss(state, damage, source) > 0) hits += 1;
    }
    return hits;
  }
  for (const enemy of state.enemies) {
    if (enemy.dead || finite(enemy.spawnDelay) > 0 || Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.radius) continue;
    const amount = executeOrdinary && !enemy.isMidBoss ? enemy.hp + 1 : damage;
    if (damageEnemy(state, enemy, amount, source) > 0) hits += 1;
  }
  return hits;
}

function pushSwordManualEffect(state, type, x, y, radius, life, extra = {}) {
  if (state.swordManualAbilities.length >= 12) {
    // A late NOX verdict may arrive after a tag. Never evict an armed
    // Heavenfall charge before its scheduled damage has been delivered.
    const disposable = state.swordManualAbilities.findIndex(effect => effect.type !== "heavenfallExecution" || effect.detonated);
    if (disposable >= 0) state.swordManualAbilities.splice(disposable, 1);
  }
  const effect = {
    id: ++state.nextEntityId,
    type,
    x,
    y,
    radius,
    life,
    maxLife: life,
    angle: state.player.angle,
    phase: "active",
    ...extra,
  };
  state.swordManualAbilities.push(effect);
  return effect;
}

// Permanent guard earned by the reserve while Null Appeal is active
// must still be present when the temporary portion expires.
function retainGuardCapacity(player, minimum) {
  if (player.noxGuard) {
    player.noxGuard.extra = Math.min(player.noxGuard.extra, Math.max(0, player.shieldMax - minimum));
  }
  player.shieldMax = Math.max(player.shieldMax, minimum);
}

function applyMikaHeartGuard(state, hits) {
  if (hits > 0) state.player.prismWindow = { until: state.time + 4, phase: state.phase, confirmed: false };
  const rank = state.build.skills.heartGuard || 0;
  if (rank <= 0 || hits <= 0) return 0;
  const guardMax = 18 + rank * 14;
  const restored = 6 + rank * 5 + Math.min(6, hits) * 2;
  retainGuardCapacity(state.player, guardMax);
  const before = state.player.shield;
  state.player.shield = Math.min(state.player.shieldMax, state.player.shield + restored);
  state.player.shieldDelay = Math.min(state.player.shieldDelay, 0.35);
  const applied = state.player.shield - before;
  emit(state, "mikaHeartGuard", { rank, hits, restored: applied, shield: state.player.shield, shieldMax: state.player.shieldMax });
  return applied;
}

function triggerSpectralSwordArray(state) {
  const radius = 350;
  const damage = 260 * state.player.damageMultiplier * state.player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, state.player.x, state.player.y, radius, damage, "spectralSwordArray");
  if (hits > 0) primeMoonlitStrike(state);
  pushSwordManualEffect(state, "spectralSwordArray", state.player.x, state.player.y, radius, 0.95, { hits });
  state.shake = Math.max(state.shake, 9);
  emit(state, "swordManualAbility", { ability: "spectralSwordArray", x: state.player.x, y: state.player.y, radius, hits });
  return commitManualAbility(state, "empPulse", { hits, radius });
}

function primeMoonlitStrike(state) {
  state.player.moonlitUntil = state.time + 3;
  state.player.moonlitPhase = state.phase;
}

function moveThroughStrike(state, direction, distance, manual = false) {
  const { player, aim } = state;
  const startX = player.x, startY = player.y;
  const arena = activeArena(state);
  player.x = clamp(startX + direction.x * distance, arena.left + player.radius, arena.right - player.radius);
  player.y = clamp(startY + direction.y * distance, arena.top + player.radius, arena.bottom - player.radius);
  clampPlayerToFloor(player, state.expedition);
  constrainTerrainActor(state, player, startX, startY);
  if (manual && beginHelioReturn(state,startX,startY)) {
    state.shockwaves.push({type:'helioReturn',x:startX,y:startY,maxRadius:80,life:.36,maxLife:.36,color:'#87ffe4',width:5});
    emit(state,'helioReturn',{character:player.characterId,x:startX,y:startY});
    addText(state,'반격 복귀',startX,startY-65,'#aaffec',.75);
  }
  // A dash can cross the aim point. Face the target before the same
  // frame's automatic attack instead of shooting away from it.
  if (Math.hypot(aim.x - player.x, aim.y - player.y) > 1) player.angle = Math.atan2(aim.y - player.y, aim.x - player.x);
}

function triggerPhantomRend(state) {
  const player = state.player;
  const direction = normalize(state.aim.x - player.x, state.aim.y - player.y, Math.cos(player.angle), Math.sin(player.angle));
  const startX = player.x;
  const startY = player.y;
  const mission = state.expedition?.mission;
  const pad = mission?.keyOps?.socket;
  const aimed = state.phase === 'swarm' && pad?.kind === 'sync' && pad.open && !pad.done
    && Math.hypot(state.aim.x-pad.x,state.aim.y-pad.y) <= pad.radius;
  const range = aimed ? Math.min(290, Math.hypot(state.aim.x-startX,state.aim.y-startY)) : 290;
  moveThroughStrike(state, direction, range, true);
  if (aimed) {
    const counter = counterAtSocket(mission,player);
    if (counter) resolveMissionSignal(state,{...counter,rend:true});
  }
  player.invulnerability = Math.max(player.invulnerability, 0.32);
  const damage = 420 * player.damageMultiplier * player.weaponDamageMultiplier;
  let hits = 0;
  if (state.phase === "boss") {
    if (state.boss.active && !state.boss.dead
      && pointLineDistance(state.boss.x, state.boss.y, startX, startY, player.x, player.y) <= 54 + state.boss.radius) {
      if (damageBoss(state, damage, "phantomRend") > 0) hits += 1;
    }
  } else {
    for (const enemy of state.enemies) {
      if (enemy.dead || finite(enemy.spawnDelay) > 0
        || pointLineDistance(enemy.x, enemy.y, startX, startY, player.x, player.y) > 54 + enemy.radius) continue;
      if (damageEnemy(state, enemy, damage, "phantomRend") > 0) hits += 1;
    }
  }
  if (hits > 0) primeMoonlitStrike(state);
  pushSwordManualEffect(state, "phantomRend", (startX + player.x) * 0.5, (startY + player.y) * 0.5, 320, 0.72, {
    startX, startY, endX: player.x, endY: player.y, angle: Math.atan2(direction.y, direction.x), hits,
  });
  state.shake = Math.max(state.shake, 13);
  emit(state, "swordManualAbility", { ability: "phantomRend", startX, startY, endX: player.x, endY: player.y, hits });
  return commitManualAbility(state, "aegisWard", { hits, distance: Math.hypot(player.x - startX, player.y - startY) });
}

function triggerImperialSwordDomain(state) {
  const radius = 520;
  const damage = 680 * state.player.damageMultiplier * state.player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, state.player.x, state.player.y, radius, damage, "imperialSwordDomain");
  pushSwordManualEffect(state, "imperialSwordDomain", state.player.x, state.player.y, radius, 1.25, { hits });
  state.shake = Math.max(state.shake, 18);
  emit(state, "swordManualAbility", { ability: "imperialSwordDomain", x: state.player.x, y: state.player.y, radius, hits });
  return commitManualAbility(state, "stratosRun", { hits, radius });
}

function triggerHeavenfallExecution(state) {
  const radius = 720;
  const effect = pushSwordManualEffect(state, "heavenfallExecution", state.player.x, state.player.y, radius, 1.65, {
    power: state.player.damageMultiplier * state.player.weaponDamageMultiplier,
    phase: "warning",
    warning: 0.68,
    warningMax: 0.68,
    detonated: false,
  });
  emit(state, "swordManualAbilityWarning", { ability: effect.type, x: effect.x, y: effect.y, radius, warning: effect.warning });
  return commitManualAbility(state, "helixTempest", { radius, warning: effect.warning });
}

function updateSwordManualAbilities(state, dt) {
  const { player } = state;
  if (player.noxGuard && state.time + 1e-8 >= player.noxGuard.until) {
    const rank = state.build.skills.edgeGuard;
    player.shieldMax = Math.max(rank ? 16 + rank * 12 : 0, player.shieldMax - player.noxGuard.extra);
    player.shield = Math.min(player.shield, player.shieldMax);
    player.noxGuard = null;
  }
  for (const effect of state.swordManualAbilities) {
    effect.life -= dt;
    if (effect.type !== "heavenfallExecution" || effect.detonated) continue;
    effect.warning = Math.max(0, finite(effect.warning) - dt);
    if (effect.warning > 0) continue;
    effect.detonated = true;
    effect.phase = "impact";
    const bossDamage = 1900 * effect.power;
    const hits = applySwordAbilityArea(state, effect.x, effect.y, effect.radius, bossDamage, effect.type, true);
    effect.hits = hits;
    state.shake = Math.max(state.shake, 28);
    state.shockwaves.push({ type: effect.type, x: effect.x, y: effect.y, maxRadius: effect.radius, life: 0.72, maxLife: 0.72, color: "#d8ffff", width: 18 });
    emit(state, "swordManualAbilityImpact", { ability: effect.type, x: effect.x, y: effect.y, radius: effect.radius, hits });
  }
  compact(state.swordManualAbilities, keepPositiveLife);
}

function triggerPrismRicochet(state) {
  const player = state.player;
  const radius = 440;
  const damage = 235 * player.damageMultiplier * player.weaponDamageMultiplier;
  let hits = 0;
  if (state.phase === "boss") {
    hits = applySwordAbilityArea(state, player.x, player.y, radius, damage * 2.2, "prismRicochet");
  } else {
    const targets = state.enemies
      .filter((enemy) => !enemy.dead && finite(enemy.spawnDelay) <= 0 && Math.hypot(enemy.x - player.x, enemy.y - player.y) <= radius + enemy.radius)
      .sort((left, right) => Math.hypot(left.x - player.x, left.y - player.y) - Math.hypot(right.x - player.x, right.y - player.y))
      .slice(0, 12);
    for (const enemy of targets) if (damageEnemy(state, enemy, damage, "prismRicochet") > 0) hits += 1;
  }
  pushSwordManualEffect(state, "prismRicochet", player.x, player.y, radius, 0.9, { atlas: "mika", hits });
  applyMikaHeartGuard(state, hits);
  state.shake = Math.max(state.shake, 8);
  emit(state, "mikaManualAbility", { ability: "prismRicochet", x: player.x, y: player.y, radius, hits });
  return commitManualAbility(state, "empPulse", { hits, radius });
}

function triggerRibbonVortex(state) {
  const player = state.player;
  const radius = 330;
  const damage = 390 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, player.x, player.y, radius, damage, "ribbonVortex");
  if (state.phase !== "boss") {
    for (const enemy of state.enemies) {
      if (enemy.dead || Math.hypot(enemy.x - player.x, enemy.y - player.y) > radius + enemy.radius) continue;
      enemy.hitStun = Math.max(enemy.hitStun, 0.48);
      enemy.slow = Math.max(enemy.slow, 1.1);
    }
  }
  pushSwordManualEffect(state, "ribbonVortex", player.x, player.y, radius, 1.05, { atlas: "mika", hits });
  applyMikaHeartGuard(state, hits);
  state.shake = Math.max(state.shake, 12);
  emit(state, "mikaManualAbility", { ability: "ribbonVortex", x: player.x, y: player.y, radius, hits });
  return commitManualAbility(state, "aegisWard", { hits, radius });
}

function triggerCometDuet(state) {
  const player = state.player;
  const direction = normalize(state.aim.x - player.x, state.aim.y - player.y, Math.cos(player.angle), Math.sin(player.angle));
  const startX = player.x;
  const startY = player.y;
  moveThroughStrike(state, direction, 360, true);
  player.invulnerability = Math.max(player.invulnerability, 0.44);
  const damage = 620 * player.damageMultiplier * player.weaponDamageMultiplier;
  let hits = 0;
  if (state.phase === "boss") {
    if (state.boss.active && !state.boss.dead && pointLineDistance(state.boss.x, state.boss.y, startX, startY, player.x, player.y) <= 92 + state.boss.radius) {
      if (damageBoss(state, damage, "cometDuet") > 0) hits += 1;
    }
  } else {
    for (const enemy of state.enemies) {
      if (enemy.dead || pointLineDistance(enemy.x, enemy.y, startX, startY, player.x, player.y) > 92 + enemy.radius) continue;
      if (damageEnemy(state, enemy, damage, "cometDuet") > 0) hits += 1;
    }
  }
  pushSwordManualEffect(state, "cometDuet", (startX + player.x) * 0.5, (startY + player.y) * 0.5, 390, 0.82, {
    atlas: "mika", startX, startY, endX: player.x, endY: player.y, angle: Math.atan2(direction.y, direction.x), hits,
  });
  applyMikaHeartGuard(state, hits);
  state.shake = Math.max(state.shake, 17);
  emit(state, "mikaManualAbility", { ability: "cometDuet", startX, startY, endX: player.x, endY: player.y, hits });
  return commitManualAbility(state, "stratosRun", { hits });
}

function triggerHeartbeatCarnival(state) {
  const player = state.player;
  const radius = 660;
  const damage = 1550 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, player.x, player.y, radius, damage, "heartbeatCarnival", true);
  pushSwordManualEffect(state, "heartbeatCarnival", player.x, player.y, radius, 1.5, { atlas: "mika", hits });
  applyMikaHeartGuard(state, hits);
  state.shake = Math.max(state.shake, 25);
  state.shockwaves.push({ type: "heartbeatCarnival", x: player.x, y: player.y, maxRadius: radius, life: 0.8, maxLife: 0.8, color: "#ff75d5", width: 18 });
  emit(state, "mikaManualAbility", { ability: "heartbeatCarnival", x: player.x, y: player.y, radius, hits });
  return commitManualAbility(state, "helixTempest", { hits, radius });
}

function applyVesperLineDamage(state, startX, startY, endX, endY, halfWidth, damage, source) {
  let hits = 0;
  if (state.phase === "boss") {
    const boss = state.boss;
    if (boss.active && !boss.dead
      && pointLineDistance(boss.x, boss.y, startX, startY, endX, endY) <= halfWidth + boss.radius) {
      if (damageBoss(state, damage, source) > 0) hits += 1;
    }
    return hits;
  }
  for (const enemy of state.enemies) {
    if (enemy.dead || finite(enemy.spawnDelay) > 0
      || pointLineDistance(enemy.x, enemy.y, startX, startY, endX, endY) > halfWidth + enemy.radius) continue;
    if (damageEnemy(state, enemy, damage, source) > 0) hits += 1;
  }
  return hits;
}

function triggerVectorStep(state) {
  const player = state.player;
  const direction = normalize(state.aim.x - player.x, state.aim.y - player.y, Math.cos(player.angle), Math.sin(player.angle));
  const startX = player.x;
  const startY = player.y;
  moveThroughStrike(state, direction, 330, true);
  player.invulnerability = Math.max(player.invulnerability, 0.48);
  const damage = 330 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applyVesperLineDamage(state, startX, startY, player.x, player.y, 58, damage, "vectorStep");
  if (hits > 0) {
    player.vectorFocus = { until: state.time + 2.4, arena: state.phase, confirmed: false };
    player.vesperVectorSequence = 3;
  }
  pushSwordManualEffect(state, "phantomRend", (startX + player.x) * 0.5, (startY + player.y) * 0.5, 350, 0.72, {
    atlas: "vesper", startX, startY, endX: player.x, endY: player.y, angle: Math.atan2(direction.y, direction.x), hits,
  });
  state.shockwaves.push({ type: "vectorStep", x: player.x, y: player.y, maxRadius: 118, life: 0.42, maxLife: 0.42, color: "#ffc36f", width: 8 });
  state.shake = Math.max(state.shake, 10);
  emit(state, "vesperManualAbility", { ability: "vectorStep", startX, startY, endX: player.x, endY: player.y, hits });
  return commitManualAbility(state, "empPulse", { hits, distance: Math.hypot(player.x - startX, player.y - startY) });
}

function triggerZeroMark(state) {
  const player = state.player;
  const arena = activeArena(state);
  const x = clamp(state.aim.x, arena.left + 24, arena.right - 24);
  const y = clamp(state.aim.y, arena.top + 24, arena.bottom - 24);
  const radius = 280;
  const damage = 440 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, x, y, radius, damage, "zeroMark");
  if (state.phase !== "boss") {
    for (const enemy of state.enemies) {
      if (enemy.dead || finite(enemy.spawnDelay) > 0 || Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.radius) continue;
      enemy.slow = Math.max(finite(enemy.slow), 2.4);
      enemy.hitStun = Math.max(finite(enemy.hitStun), 0.32);
    }
  }
  const visualDuration = 4;
  state.empPulses.push({
    id: ++state.nextEntityId,
    type: "zeroMark",
    arena: state.phase,
    x,
    y,
    radius,
    life: visualDuration,
    maxLife: visualDuration,
    geometry: { kind: "circle", x, y, radius, collisionRadius: radius },
  });
  state.shockwaves.push({ type: "zeroMark", x, y, maxRadius: radius, life: 0.58, maxLife: 0.58, color: "#ffc36f", width: 11 });
  state.shake = Math.max(state.shake, 13);
  emit(state, "vesperManualAbility", { ability: "zeroMark", x, y, radius, hits, slowDuration: 2.4 });
  return commitManualAbility(state, "aegisWard", { x, y, radius, hits, slowDuration: 2.4 });
}

function triggerRailBurst(state) {
  const player = state.player;
  const direction = normalize(state.aim.x - player.x, state.aim.y - player.y, Math.cos(player.angle), Math.sin(player.angle));
  const centerX = player.x + direction.x * 620;
  const centerY = player.y + direction.y * 620;
  const lane = createStratosLane(state, centerX, centerY, direction, 0, 0);
  lane.type = "railBurstLane";
  lane.source = "railBurst";
  lane.warning = 0.24;
  lane.warningMax = 0.24;
  lane.sweepDuration = 0.34;
  lane.damage = 780 * player.damageMultiplier * player.weaponDamageMultiplier;
  lane.geometry.collisionHalfWidth = 34;
  state.stratosRuns.push(lane);
  emit(state, "vesperManualAbility", { ability: "railBurst", x: centerX, y: centerY, laneCount: 1, geometry: { ...lane.geometry } });
  emit(state, "stratosRunWarning", { x: centerX, y: centerY, laneCount: 1, lanes: [{ ...lane.geometry }] });
  return commitManualAbility(state, "stratosRun", { x: centerX, y: centerY, laneCount: 1 });
}

function triggerDeadline(state) {
  const ability = "helixTempest";
  if (!hasManualCombatTarget(state)) return rejectManualAbility(state, ability, "no-target");
  const player = state.player;
  const arena = activeArena(state);
  const x = clamp(state.aim.x, arena.left + 24, arena.right - 24);
  const y = clamp(state.aim.y, arena.top + 24, arena.bottom - 24);
  const radius = 560;
  const damage = 1850 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, x, y, radius, damage, "deadline", true);
  pushSwordManualEffect(state, "deadline", x, y, radius, 1.35, { atlas: "vesper", hits });
  state.shockwaves.push({ type: "deadline", x, y, maxRadius: radius, life: 0.82, maxLife: 0.82, color: "#ffc36f", width: 20 });
  state.flash = Math.max(state.flash, 0.54);
  state.shake = Math.max(state.shake, 24);
  emit(state, "vesperManualAbility", { ability: "deadline", x, y, radius, hits, executeOrdinary: true });
  return commitManualAbility(state, ability, { x, y, radius, hits, executeOrdinary: true });
}

function triggerCensorGrid(state) {
  const player = state.player;
  const arena = activeArena(state);
  const x = clamp(state.aim.x, arena.left + 24, arena.right - 24);
  const y = clamp(state.aim.y, arena.top + 24, arena.bottom - 24);
  const radius = 310;
  const damage = 285 * player.damageMultiplier * player.weaponDamageMultiplier;
  let hits = 0;
  if (state.phase === "boss") {
    hits = applySwordAbilityArea(state, x, y, radius, damage * 1.7, "censorGrid");
    if (hits > 0) applyNoxWarrantHit(state, { kind: "noxWarrantThread", manual: true });
  } else {
    for (const enemy of state.enemies) {
      if (enemy.dead || finite(enemy.spawnDelay) > 0 || Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.radius) continue;
      if (damageEnemy(state, enemy, damage, "censorGrid") > 0) hits += 1;
      enemy.hitStun = Math.max(finite(enemy.hitStun), 0.34);
      enemy.slow = Math.max(finite(enemy.slow), 1.55);
      applyNoxWarrantHit(state, { kind: "noxWarrantThread", manual: true }, enemy);
    }
  }
  pushSwordManualEffect(state, "censorGrid", x, y, radius, 1.08, { atlas: "nox", hits });
  state.shockwaves.push({ type: "censorGrid", x, y, maxRadius: radius, life: 0.6, maxLife: 0.6, color: "#ff455d", width: 9 });
  state.shake = Math.max(state.shake, 11);
  emit(state, "noxManualAbility", { ability: "censorGrid", x, y, radius, hits });
  return commitManualAbility(state, "empPulse", { x, y, radius, hits });
}

function triggerNullAppeal(state) {
  const player = state.player;
  const radius = 220;
  const shield = Math.min(120, 82 + player.level * 2);
  const duration = 5;
  player.stunTimer = 0;
  player.hitStun = 0;
  const extra = Math.max(0, shield - player.shieldMax);
  player.noxGuard = { until: state.time + duration, extra };
  player.shieldMax += extra;
  player.shield = Math.min(player.shieldMax, finite(player.shield) + shield);
  player.shieldDelay = duration;
  player.invulnerability = Math.max(finite(player.invulnerability), 0.36);
  pushSwordManualEffect(state, "nullAppeal", player.x, player.y, radius, 1.15, { atlas: "nox", shield });
  state.shockwaves.push({ type: "nullAppeal", x: player.x, y: player.y, maxRadius: radius, life: 0.68, maxLife: 0.68, color: "#ff7b89", width: 12 });
  emit(state, "noxManualAbility", { ability: "nullAppeal", x: player.x, y: player.y, radius, shield, duration });
  return commitManualAbility(state, "aegisWard", { shield, radius, duration });
}

function triggerRedWarrant(state) {
  const player = state.player;
  const direction = normalize(state.aim.x - player.x, state.aim.y - player.y, Math.cos(player.angle), Math.sin(player.angle));
  const startX = player.x;
  const startY = player.y;
  const endX = startX + direction.x * 1120;
  const endY = startY + direction.y * 1120;
  const halfWidth = 66;
  const damage = 820 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applyVesperLineDamage(state, startX, startY, endX, endY, halfWidth, damage, "redWarrant");
  if (state.phase === "boss" && hits > 0) {
    applyNoxWarrantHit(state, { kind: "noxWarrantThread", manual: true });
  } else if (state.phase !== "boss") {
    for (const enemy of state.enemies) {
      if (enemy.dead || finite(enemy.spawnDelay) > 0
        || pointLineDistance(enemy.x, enemy.y, startX, startY, endX, endY) > halfWidth + enemy.radius) continue;
      applyNoxWarrantHit(state, { kind: "noxWarrantThread", manual: true }, enemy);
    }
  }
  pushSwordManualEffect(state, "redWarrant", (startX + endX) * 0.5, (startY + endY) * 0.5, 570, 0.86, {
    atlas: "nox", startX, startY, endX, endY, angle: Math.atan2(direction.y, direction.x), hits,
  });
  state.shake = Math.max(state.shake, 17);
  emit(state, "noxManualAbility", { ability: "redWarrant", startX, startY, endX, endY, hits });
  return commitManualAbility(state, "stratosRun", { startX, startY, endX, endY, hits });
}

function triggerFinalDecree(state) {
  const ability = "helixTempest";
  if (!hasManualCombatTarget(state)) return rejectManualAbility(state, ability, "no-target");
  const player = state.player;
  const arena = activeArena(state);
  const x = clamp(state.aim.x, arena.left + 24, arena.right - 24);
  const y = clamp(state.aim.y, arena.top + 24, arena.bottom - 24);
  const radius = 620;
  const damage = 1980 * player.damageMultiplier * player.weaponDamageMultiplier;
  const hits = applySwordAbilityArea(state, x, y, radius, damage, "finalDecree", true);
  pushSwordManualEffect(state, "finalDecree", x, y, radius, 1.5, { atlas: "nox", hits });
  state.shockwaves.push({ type: "finalDecree", x, y, maxRadius: radius, life: 0.86, maxLife: 0.86, color: "#ff455d", width: 20 });
  state.flash = Math.max(state.flash, 0.58);
  state.shake = Math.max(state.shake, 27);
  emit(state, "noxManualAbility", { ability: "finalDecree", x, y, radius, hits, executeOrdinary: true });
  return commitManualAbility(state, ability, { x, y, radius, hits, executeOrdinary: true });
}

function triggerEmpPulse(state) {
  const ability = "empPulse";
  const radius = 300;
  const visualDuration = 0.92;
  const disableDuration = 3.6;
  const arena = activeArena(state);
  const x = clamp(state.aim.x, arena.left + 24, arena.right - 24);
  const y = clamp(state.aim.y, arena.top + 24, arena.bottom - 24);
  const geometry = { kind: "circle", x, y, radius, collisionRadius: radius };
  state.empPulses.push({
    id: ++state.nextEntityId,
    type: "empPulse",
    x,
    y,
    radius,
    life: visualDuration,
    maxLife: visualDuration,
    geometry,
  });
  let affected = 0;
  let eliteAffected = 0;
  const charge = {
    until: state.time + disableDuration,
    power: state.player.damageMultiplier * state.player.weaponDamageMultiplier,
    confirmed: false,
  };
  // Bosses can conduct the charge without losing their scripted actions.
  const boss = state.boss;
  if (state.phase === "boss" && boss.active && !boss.dead && Math.hypot(boss.x - x, boss.y - y) <= radius + boss.radius) {
    boss.empCharge = charge;
    affected += 1;
  }
  for (const enemy of state.enemies) {
    if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
    const distance = Math.hypot(enemy.x - x, enemy.y - y);
    if (distance > radius + enemy.radius) continue;
    const duration = enemy.elite ? disableDuration * 0.5 : disableDuration;
    enemy.empCharge = charge;
    enemy.disabledTimer = Math.max(finite(enemy.disabledTimer), duration);
    enemy.attackCooldown = Math.max(finite(enemy.attackCooldown), duration);
    enemy.shootCooldown = Math.max(finite(enemy.shootCooldown), duration);
    cancelSniperAim(state, enemy);
    enemy.burstShots = 0;
    enemy.vx = 0;
    enemy.vy = 0;
    enemy.hitFlash = Math.max(finite(enemy.hitFlash), 0.14);
    enemy.animationState = "hit";
    enemy.attackState = "disabled";
    affected += 1;
    if (enemy.elite) eliteAffected += 1;
  }
  emit(state, "empPulseActivated", {
    x,
    y,
    radius,
    visualDuration,
    disableDuration,
    affected,
    eliteAffected,
    geometry: { ...geometry },
  });
  return commitManualAbility(state, ability, { x, y, radius, disableDuration, affected });
}

function triggerAegisWard(state) {
  const ability = "aegisWard";
  const healAmount = 36;
  const shield = 96;
  const duration = 5;
  const damageReduction = 0.38;
  const previousHp = state.player.hp;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + healAmount * state.player.healingMultiplier);
  const healed = state.player.hp - previousHp;
  state.player.aegisWardShield = Math.max(state.player.aegisWardShield, shield);
  state.player.aegisWardShieldMax = Math.max(state.player.aegisWardShieldMax, shield);
  state.player.aegisWardTimer = Math.max(state.player.aegisWardTimer, duration);
  state.player.aegisWardDuration = duration;
  state.player.aegisWardDamageReduction = damageReduction;
  const ward = {
    id: ++state.nextEntityId,
    type: "aegisWard",
    x: state.player.x,
    y: state.player.y,
    radius: 132,
    life: duration,
    maxLife: duration,
    damageReduction,
    geometry: { kind: "circle", x: state.player.x, y: state.player.y, radius: 132 },
  };
  state.aegisWards.length = 0;
  state.aegisWards.push(ward);
  emit(state, "aegisWardActivated", {
    x: ward.x,
    y: ward.y,
    radius: ward.radius,
    healed,
    shield,
    duration,
    damageReduction,
    statusImmune: true,
    geometry: { ...ward.geometry },
  });
  return commitManualAbility(state, ability, { healed, shield });
}

function createStratosLane(state, centerX, centerY, direction, offset, index) {
  const perpendicular = { x: -direction.y, y: direction.x };
  const halfLength = 1080;
  const laneX = centerX + perpendicular.x * offset;
  const laneY = centerY + perpendicular.y * offset;
  const startX = laneX - direction.x * halfLength;
  const startY = laneY - direction.y * halfLength;
  const endX = laneX + direction.x * halfLength;
  const endY = laneY + direction.y * halfLength;
  return {
    id: ++state.nextEntityId,
    type: "stratosRunLane",
    laneIndex: index,
    phase: "warning",
    warning: 0.72 + index * 0.18,
    warningMax: 0.72 + index * 0.18,
    sweepDuration: 0.68,
    progress: 0,
    damage: 190 * state.player.damageMultiplier,
    hitIds: [],
    bossHit: false,
    impactTimer: 0,
    geometry: {
      kind: "capsule",
      startX,
      startY,
      endX,
      endY,
      angle: Math.atan2(direction.y, direction.x),
      collisionHalfWidth: 24,
      sweepProgress: 0,
      laneIndex: index,
    },
  };
}

function triggerStratosRun(state) {
  const ability = "stratosRun";
  const direction = normalize(state.aim.x - state.player.x, state.aim.y - state.player.y);
  const centerX = state.aim.x;
  const centerY = state.aim.y;
  const lanes = [-112, 0, 112].map((offset, index) => createStratosLane(state, centerX, centerY, direction, offset, index));
  state.stratosRuns.push(...lanes);
  emit(state, "stratosRunWarning", {
    x: centerX,
    y: centerY,
    laneCount: lanes.length,
    lanes: lanes.map((lane) => ({ ...lane.geometry })),
  });
  return commitManualAbility(state, ability, { x: centerX, y: centerY, laneCount: lanes.length });
}

function updateHelixGeometry(tempest) {
  tempest.lances = Array.from({ length: 4 }, (_, index) => {
    const angle = tempest.angle + (index / 4) * TAU;
    return {
      kind: "capsule",
      index,
      angle,
      startX: tempest.x + Math.cos(angle) * tempest.innerRadius,
      startY: tempest.y + Math.sin(angle) * tempest.innerRadius,
      endX: tempest.x + Math.cos(angle) * tempest.radius,
      endY: tempest.y + Math.sin(angle) * tempest.radius,
      collisionHalfWidth: tempest.collisionHalfWidth,
    };
  });
}

function triggerHelixTempest(state) {
  const ability = "helixTempest";
  if (!hasManualCombatTarget(state)) return rejectManualAbility(state, ability, "no-target");
  const duration = 3.2;
  const tempest = {
    id: ++state.nextEntityId,
    type: "helixTempest",
    x: state.player.x,
    y: state.player.y,
    angle: state.player.angle,
    angularSpeed: TAU * 2.25,
    innerRadius: 38,
    radius: 570,
    collisionHalfWidth: 23,
    damage: 165 * state.player.damageMultiplier,
    life: duration,
    maxLife: duration,
    pulseTimer: 0,
    hitCooldowns: {},
    lances: [],
  };
  updateHelixGeometry(tempest);
  state.helixTempests.push(tempest);
  emit(state, "helixTempestStarted", {
    x: tempest.x,
    y: tempest.y,
    duration,
    lanceCount: tempest.lances.length,
    angularSpeed: tempest.angularSpeed,
    radius: tempest.radius,
    lances: tempest.lances.map((lance) => ({ ...lance })),
  });
  return commitManualAbility(state, ability, { duration, lanceCount: tempest.lances.length, radius: tempest.radius });
}

function updateEmpPulses(state, dt) {
  for (const pulse of state.empPulses) pulse.life -= dt;
  compact(state.empPulses, keepPositiveLife);
}

function updateAegisWards(state, dt) {
  for (const ward of state.aegisWards) {
    ward.life = Math.min(ward.life - dt, state.player.aegisWardTimer);
    ward.x = state.player.x;
    ward.y = state.player.y;
    ward.geometry.x = ward.x;
    ward.geometry.y = ward.y;
  }
  compact(state.aegisWards, keepPositiveLife);
}

function syncAegisWardGeometry(state) {
  for (const ward of state.aegisWards) {
    ward.x = state.player.x;
    ward.y = state.player.y;
    ward.geometry.x = ward.x;
    ward.geometry.y = ward.y;
  }
}

function lineProgress(x, y, geometry) {
  const dx = geometry.endX - geometry.startX;
  const dy = geometry.endY - geometry.startY;
  const lengthSq = dx * dx + dy * dy;
  return lengthSq > 0 ? clamp(((x - geometry.startX) * dx + (y - geometry.startY) * dy) / lengthSq, 0, 1) : 0;
}

function updateStratosRuns(state, dt) {
  for (const lane of state.stratosRuns) {
    if (lane.phase === "warning") {
      lane.warning -= dt;
      if (lane.warning <= 0) {
        lane.phase = "sweep";
        emit(state, "stratosRunSweep", { laneIndex: lane.laneIndex, geometry: { ...lane.geometry } });
      }
      continue;
    }
    if (lane.phase !== "sweep") continue;
    const previous = lane.progress;
    lane.progress = clamp(lane.progress + dt / lane.sweepDuration, 0, 1);
    lane.geometry.sweepProgress = lane.progress;
    lane.impactTimer -= dt;
    while (lane.impactTimer <= 0 && lane.progress < 1) {
      lane.impactTimer += 0.105;
      emit(state, "stratosRunImpact", {
        x: lane.geometry.startX + (lane.geometry.endX - lane.geometry.startX) * lane.progress,
        y: lane.geometry.startY + (lane.geometry.endY - lane.geometry.startY) * lane.progress,
        laneIndex: lane.laneIndex,
        progress: lane.progress,
      });
    }
    const intersectsSweep = (x, y, radius) => {
      if (pointLineDistance(x, y, lane.geometry.startX, lane.geometry.startY, lane.geometry.endX, lane.geometry.endY)
        > lane.geometry.collisionHalfWidth + radius) return false;
      const progress = lineProgress(x, y, lane.geometry);
      return progress >= previous - 0.035 && progress <= lane.progress + 0.035;
    };
    if (state.phase === "boss") {
      const boss = state.boss;
      if (!lane.bossHit && boss.active && !boss.dead && intersectsSweep(boss.x, boss.y, boss.radius)) {
        directedHit(state, boss, lane.damage, lane.source || "stratosRun");
        lane.bossHit = true;
      }
    } else {
      for (const enemy of state.enemies) {
        if (enemy.dead || lane.hitIds.includes(enemy.id) || !intersectsSweep(enemy.x, enemy.y, enemy.radius)) continue;
        directedHit(state, enemy, lane.damage, lane.source || "stratosRun");
        lane.hitIds.push(enemy.id);
      }
    }
    if (lane.progress >= 1) lane.phase = "done";
  }
  compact(state.stratosRuns, keepIncompleteLane);
}

function updateHelixTempests(state, dt) {
  for (const tempest of state.helixTempests) {
    tempest.life -= dt;
    if (tempest.life <= 0) {
      emit(state, "helixTempestEnded", { id: tempest.id });
      continue;
    }
    tempest.x = state.player.x;
    tempest.y = state.player.y;
    tempest.angle = (tempest.angle + tempest.angularSpeed * dt) % TAU;
    updateHelixGeometry(tempest);
    for (const key of Object.keys(tempest.hitCooldowns)) {
      tempest.hitCooldowns[key] -= dt;
      if (tempest.hitCooldowns[key] <= 0) delete tempest.hitCooldowns[key];
    }
    const intersectsLance = (x, y, radius) => tempest.lances.some((lance) => (
      pointLineDistance(x, y, lance.startX, lance.startY, lance.endX, lance.endY)
      <= lance.collisionHalfWidth + radius
    ));
    if (state.phase === "boss") {
      const boss = state.boss;
      if (boss.active && !boss.dead && !tempest.hitCooldowns.boss && intersectsLance(boss.x, boss.y, boss.radius)) {
        damageBoss(state, tempest.damage, "helixTempest");
        tempest.hitCooldowns.boss = 0.22;
      }
    } else {
      for (const enemy of state.enemies) {
        if (enemy.dead || tempest.hitCooldowns[enemy.id] || !intersectsLance(enemy.x, enemy.y, enemy.radius)) continue;
        damageEnemy(state, enemy, tempest.damage, "helixTempest");
        tempest.hitCooldowns[enemy.id] = 0.22;
      }
    }
    tempest.pulseTimer -= dt;
    if (tempest.pulseTimer <= 0) {
      tempest.pulseTimer += 0.28;
      emit(state, "helixTempestPulse", {
        id: tempest.id,
        x: tempest.x,
        y: tempest.y,
        angle: tempest.angle,
        lances: tempest.lances.map((lance) => ({ ...lance })),
      });
    }
  }
  compact(state.helixTempests, keepPositiveLife);
}

function updateManualAbilityEntities(state, dt) {
  if (state.yunaEffects.length) {
    updateYunaEffects(state, dt, YUNA_API);
    compact(state.yunaEffects, keepPositiveLife);
  }
  updateEmpPulses(state, dt);
  updateAegisWards(state, dt);
  updateStratosRuns(state, dt);
  updateHelixTempests(state, dt);
  updateSwordManualAbilities(state, dt);
}

function updateManualAbilities(state, input, dt) {
  const activeAbilities = ensureManualAbilityBanks(state);
  const recharge = noxChargeTime(state) > 0 ? 2 * dt : dt;
  // Every operative recovers while tagged out, but their clocks never
  // merge. This preserves the old continuously-ticking cooldown behavior.
  for (const characterId of OPERATIVE_IDS) {
    const bank = state.manualAbilityBanks[characterId];
    for (const ability of MANUAL_ABILITY_KEYS) {
      const entry = bank[ability];
      entry.cooldown = Math.max(0, finite(entry.cooldown) - recharge);
      if (entry.cooldown <= 0) entry.maxCooldown = manualAbilityDefinitionFor(state, characterId, ability).baseCooldown;
    }
  }
  for (let index = 0; index < MANUAL_ABILITY_KEYS.length; index += 1) {
    const ability = MANUAL_ABILITY_KEYS[index];
    const pressed = input?.[MANUAL_INPUT_FIELDS[index]];
    if (!pressed && state.bufferedActions[ability] === undefined) continue;
    const entry = activeAbilities[ability];
    if (!isManualAbilityUnlocked(state, ability)) {
      rejectManualAbility(state, ability, "locked");
      continue;
    }
    if (state.player.dead) {
      rejectManualAbility(state, ability, "dead");
      continue;
    }
    if (state.player.stunTimer > 0) {
      delete state.bufferedActions[ability];
      rejectManualAbility(state, ability, "stunned");
      continue;
    }
    const wait = entry.cooldown - Math.min(noxChargeTime(state), entry.cooldown / 2);
    if (!takeAction(state, ability, pressed, wait)) continue;
    if (entry.cooldown > 0) {
      rejectManualAbility(state, ability, "cooldown");
      continue;
    }
    // Arm this specific warning, never a later one or damage already ticking
    // from a cast before the warning. The actual impact consumes the bonus.
    if (ability === "helixTempest" && midBossActive(state)) {
      const guardian = state.enemies.find(enemy => enemy.isMidBoss && !enemy.dead);
      if (guardian?.specialState === "windup") {
        guardian.activePattern.armedUltimate = manualAbilityDefinition(state, ability).id;
      }
    }
    if (state.player.characterId === "yuna") {
      if (ability === "helixTempest" && !hasManualCombatTarget(state)) {
        rejectManualAbility(state, ability, "no-target");
        continue;
      }
      castYunaSkill(state, ability, activeArena(state), YUNA_API);
    } else if (state.player.characterId === "mika") {
      if (ability === "empPulse") triggerPrismRicochet(state);
      else if (ability === "aegisWard") triggerRibbonVortex(state);
      else if (ability === "stratosRun") triggerCometDuet(state);
      else triggerHeartbeatCarnival(state);
    } else if (state.player.characterId === "vesper") {
      if (ability === "empPulse") triggerVectorStep(state);
      else if (ability === "aegisWard") triggerZeroMark(state);
      else if (ability === "stratosRun") triggerRailBurst(state);
      else triggerDeadline(state);
    } else if (state.player.characterId === "nox") {
      if (ability === "empPulse") triggerCensorGrid(state);
      else if (ability === "aegisWard") triggerNullAppeal(state);
      else if (ability === "stratosRun") triggerRedWarrant(state);
      else triggerFinalDecree(state);
    } else if (state.player.mainWeaponId === "beam-sword") {
      if (ability === "empPulse") triggerSpectralSwordArray(state);
      else if (ability === "aegisWard") triggerPhantomRend(state);
      else if (ability === "stratosRun") triggerImperialSwordDomain(state);
      else triggerHeavenfallExecution(state);
    } else if (ability === "empPulse") triggerEmpPulse(state);
    else if (ability === "aegisWard") triggerAegisWard(state);
    else if (ability === "stratosRun") triggerStratosRun(state);
    else triggerHelixTempest(state);
  }
  updateManualAbilityEntities(state, dt);
}

function updateSupportSkills(state, dt) {
  const skills = state.build.skills;
  const support = state.support;
  support.chainCooldown -= dt;
  support.novaCooldown -= dt;
  support.airstrikeCooldown -= dt;
  support.omegaLaserCooldown -= dt;

  if (skills.chain > 0 && support.chainCooldown <= 0) {
    triggerChainLightning(state, skills.chain);
    support.chainCooldownMax = supportCooldownDuration(state, "chain");
    support.chainCooldown += support.chainCooldownMax;
  }
  if (skills.nova > 0 && support.novaCooldown <= 0) {
    triggerNova(state, skills.nova);
    support.novaCooldownMax = supportCooldownDuration(state, "nova");
    support.novaCooldown += support.novaCooldownMax;
  }
  if (skills.airstrike > 0 && support.airstrikeCooldown <= 0) {
    triggerAirstrike(state, skills.airstrike);
    support.airstrikeCooldownMax = supportCooldownDuration(state, "airstrike");
    support.airstrikeCooldown += support.airstrikeCooldownMax;
  }
  if (skills.omegaLaser > 0 && support.omegaLaserCooldown <= 0) {
    triggerOmegaLaser(state, skills.omegaLaser);
    support.omegaLaserCooldownMax = supportCooldownDuration(state, "omegaLaser");
    support.omegaLaserCooldown += support.omegaLaserCooldownMax;
  }
  updateAirstrikes(state, dt);
  updateOmegaBeams(state, dt);
}

function syncAllies(state) {
  const droneRank = state.build.allies.drone;
  const sentryRank = state.build.allies.sentry;
  const suppressorRank = state.build.allies.suppressor;
  const wantedDrones = droneRank > 0 ? Math.min(5, droneRank + 1) : 0;
  const wantedSentries = sentryRank > 0 ? Math.min(4, sentryRank + 1) : 0;
  const wantedSuppressors = suppressorRank > 0 ? Math.min(4, suppressorRank + 1) : 0;
  let drones = 0;
  let sentries = 0;
  let suppressors = 0;
  for (const ally of state.allies) {
    if (ally.type === "drone") drones += 1;
    else if (ally.type === "sentry") {
      ally.level = sentryRank;
      ally.mobileEscort = true;
      sentries += 1;
    }
    else if (ally.type === "suppressor") suppressors += 1;
  }
  for (let index = drones; index < wantedDrones; index += 1) {
    state.allies.push({
      id: ++state.nextEntityId, type: "drone", x: state.player.x, y: state.player.y,
      angle: 0, orbit: state.random() * TAU, fireCooldown: index * 0.05, pulseCooldown: 0,
      animationState: "spawn", animationTimer: 0.28, attackState: "idle", attackTimer: 0,
      recoil: 0, moveBlend: 0,
    });
  }
  for (let index = sentries; index < wantedSentries; index += 1) {
    state.allies.push({
      id: ++state.nextEntityId, type: "sentry", x: state.player.x, y: state.player.y,
      angle: 0, orbit: state.random() * TAU, fireCooldown: index * 0.05, pulseCooldown: 0,
      level: sentryRank, mobileEscort: true,
      animationState: "spawn", animationTimer: 0.28, attackState: "idle", attackTimer: 0,
      recoil: 0, moveBlend: 0,
    });
  }
  for (let index = suppressors; index < wantedSuppressors; index += 1) {
    state.allies.push({
      id: ++state.nextEntityId, type: "suppressor", x: state.player.x, y: state.player.y,
      angle: 0, orbit: state.random() * TAU, fireCooldown: 0, pulseCooldown: index * 0.08,
      animationState: "spawn", animationTimer: 0.28, attackState: "idle", attackTimer: 0,
      recoil: 0, moveBlend: 0,
    });
  }
}

function updateAllies(state, dt) {
  syncAllies(state);
  const total = Math.max(1, state.allies.length);
  for (let index = 0; index < state.allies.length; index += 1) {
    const ally = state.allies[index];
    ally.attackTimer = Math.max(0, ally.attackTimer - dt);
    ally.animationTimer = Math.max(0, ally.animationTimer - dt);
    ally.recoil = Math.max(0, ally.recoil - dt * 7);
    const orbitSpeed = ally.type === "drone" ? 0.75 : ally.type === "sentry" ? -0.42 : -0.55;
    ally.orbit += dt * orbitSpeed;
    const radius = ally.type === "drone" ? 78 : ally.type === "sentry" ? 128 : 105;
    const targetX = state.player.x + Math.cos(ally.orbit + (index / total) * TAU) * radius;
    const targetY = state.player.y + Math.sin(ally.orbit + (index / total) * TAU) * radius;
    const followRate = ally.type === "sentry" ? 8.5 : 7;
    const previousX = ally.x;
    const previousY = ally.y;
    ally.x += (targetX - ally.x) * Math.min(1, dt * followRate);
    ally.y += (targetY - ally.y) * Math.min(1, dt * followRate);
    ally.moveBlend = clamp(Math.hypot(ally.x - previousX, ally.y - previousY) / Math.max(1, dt * 260), 0, 1);
    ally.fireCooldown -= dt;
    ally.pulseCooldown -= dt;
    const targetRange = ally.type === "drone" ? 700 : ally.type === "sentry" ? 820 : 360;
    const target = closestEnemy(state, ally.x, ally.y, targetRange);
    if (target) {
      ally.angle = Math.atan2(target.y - ally.y, target.x - ally.x);
      if (ally.type === "drone" && ally.fireCooldown <= 0) {
        const droneRank = state.build.allies.drone;
        const damage = (48 + droneRank * 22) * state.player.damageMultiplier;
        pushPlayerProjectile(state, {
          kind: "drone",
          x: ally.x,
          y: ally.y,
          vx: Math.cos(ally.angle) * 940,
          vy: Math.sin(ally.angle) * 940,
          angle: ally.angle,
          radius: 4,
          damage,
          color: "#68f6ff",
          life: 1.2,
          pierce: droneRank >= 3 ? 1 : 0,
          splash: 0,
          hitIds: droneRank >= 3 ? [] : null,
          accuracyEligible: false,
        });
        ally.fireCooldown = Math.max(0.16, 0.4 - droneRank * 0.05);
        ally.attackState = "shoot";
        ally.attackTimer = 0.16;
        ally.animationState = "attack";
        ally.animationTimer = 0.16;
        ally.recoil = 1;
      }
      if (ally.type === "sentry" && ally.fireCooldown <= 0) {
        const sentryRank = state.build.allies.sentry;
        const damage = (38 + sentryRank * 18) * state.player.damageMultiplier;
        const pierce = sentryRank >= 4 ? 3 : sentryRank >= 2 ? 1 : 0;
        const spread = sentryRank >= 3 ? 0.045 : 0.032;
        for (const side of [-1, 1]) {
          const shotAngle = ally.angle + spread * side;
          const originX = ally.x - Math.sin(ally.angle) * side * 7;
          const originY = ally.y + Math.cos(ally.angle) * side * 7;
          pushPlayerProjectile(state, {
            kind: "sentry",
            x: originX,
            y: originY,
            vx: Math.cos(shotAngle) * 980,
            vy: Math.sin(shotAngle) * 980,
            angle: shotAngle,
            radius: 4,
            damage,
            color: "#ffe86d",
            life: 1.25,
            pierce,
            splash: 0,
            hitIds: pierce > 0 ? [] : null,
            accuracyEligible: false,
          });
        }
        ally.fireCooldown = Math.max(0.2, 0.42 - sentryRank * 0.05);
        ally.attackState = "shoot";
        ally.attackTimer = 0.18;
        ally.animationState = "attack";
        ally.animationTimer = 0.18;
        ally.recoil = 1;
      }
      if (ally.type === "suppressor" && ally.pulseCooldown <= 0) {
        const suppressorRank = state.build.allies.suppressor;
        const pulseRadius = 205 + suppressorRank * 20;
        for (const enemy of nearbyEnemies(state, ally.x, ally.y, pulseRadius)) {
          if (!enemy.dead && Math.hypot(enemy.x - ally.x, enemy.y - ally.y) < pulseRadius) {
            enemy.slow = Math.max(enemy.slow, 1.55);
            damageEnemy(state, enemy, (36 + suppressorRank * 18) * state.player.damageMultiplier, "suppressorAlly");
          }
        }
        ally.pulseCooldown = Math.max(0.42, 0.82 - suppressorRank * 0.08);
        state.shockwaves.push({
          type: "suppressorPulse",
          x: ally.x,
          y: ally.y,
          maxRadius: pulseRadius,
          life: 0.48,
          maxLife: 0.48,
          color: "#91f8ff",
          width: 7,
        });
        ally.attackState = "pulse";
        ally.attackTimer = 0.26;
        ally.animationState = "attack";
        ally.animationTimer = 0.26;
        ally.recoil = 0.75;
        emit(state, "allyPulse", { x: ally.x, y: ally.y, radius: pulseRadius });
      }
    }
    if (ally.animationTimer <= 0) ally.animationState = "move";
    if (ally.attackTimer <= 0) ally.attackState = "idle";
  }

}

function buildRewardOffer(state, batchLevels = 1) {
  const offer = [];
  const categories = ["weapon", "skill", "ally"];
  const rewardPools = state.player.characterId === "mika"
    ? MIKA_REWARD_POOLS
    : state.player.mainWeaponId === "beam-sword"
      ? SWORD_REWARD_POOLS
      : RIFLE_REWARD_POOLS;
  for (let categoryIndex = 0; categoryIndex < categories.length; categoryIndex += 1) {
    const category = categories[categoryIndex];
    const bucket = category === "weapon" ? state.build.weapons : category === "skill" ? state.build.skills : state.build.allies;
    let pool = rewardPools[category].filter((candidate) => (bucket[candidate] || 0) < (MAX_REWARD_RANK[candidate] || 5));
    if (state.player.characterId === "mika" && category === "weapon" && (state.build.weapons.haloMatrix || 0) === 0) {
      pool = ["haloMatrix"];
    }
    if (state.player.characterId === "mika" && category === "skill" && state.rewardCycle < 2) {
      const identitySkills = pool.filter((candidate) => candidate === "prismTempo" || candidate === "heartGuard");
      if (identitySkills.length) pool = identitySkills;
    }
    if (state.player.characterId !== "mika" && state.player.mainWeaponId === "pulse-rifle" && category === "skill" && state.rewardCycle === 0) {
      const openingCombatSkills = pool.filter((candidate) => ["airstrike", "omegaLaser", "chain", "nova"].includes(candidate));
      if (openingCombatSkills.length) pool = openingCombatSkills;
    }
    if (!pool.length) continue;
    // A first-time rifle sortie gets a damage choice and a sustain choice
    // before the guardian. Keep the weapon and support draws independent.
    let focus = "";
    if (category === "skill" && state.expedition && !state.signalRun
      && ["wrong-engine-core", "glass-dune"].includes(state.regionId)
      && state.player.characterId === "aegis" && state.player.mainWeaponId === "pulse-rifle") {
      const { damage, fireRate, multishot, shield, regen } = state.build.skills;
      const offense = state.rewardCycle === 1 && !damage && !fireRate && !multishot;
      const sustain = state.rewardCycle === 2 && !shield && !regen;
      if (offense || sustain) {
        const group = offense ? ["damage", "fireRate", "multishot"] : ["shield", "regen"];
        const choices = pool.filter(id => group.includes(id));
        if (choices.length) {
          pool = choices;
          focus = offense ? "화력 추천" : "생존 추천";
        }
      }
    }
    const previous = state.lastChosenByCategory[category];
    const repeatPrevious = previous && pool.includes(previous) && state.random() < 0.62;
    const offset = Math.floor(clamp(state.random(), 0, 0.999999) * pool.length);
    const id = repeatPrevious ? previous : pool[(state.rewardCycle + categoryIndex + offset) % pool.length];
    const definition = REWARD_DEFINITIONS[id];
    const currentLevel = bucket[id] || 0;
    const maxRank = MAX_REWARD_RANK[id] || 5;
    const rankGain = Math.max(1, Math.min(MAX_BATCH_REWARD_RANKS, batchLevels, maxRank - currentLevel));
    offer.push({
      ...definition,
      level: currentLevel,
      nextLevel: Math.min(maxRank, currentLevel + rankGain),
      maxRank,
      mastery: currentLevel + rankGain >= maxRank,
      rankGain,
      levelsGained: batchLevels,
      ...(focus && { focus }),
      overflowLevels: Math.max(0, batchLevels - rankGain),
    });
  }
  return offer;
}

function triggerAllyRewardImpact(state, id, rank, ranksApplied) {
  const radius = id === "suppressor" ? 390 : id === "sentry" ? 250 : 220;
  const damage = (id === "suppressor" ? 130 : id === "sentry" ? 115 : 120) + rank * 55 + ranksApplied * 35;
  damageArea(state, state.player.x, state.player.y, radius, damage * state.player.damageMultiplier, `${id}Deploy`);
  if (id === "suppressor" && state.phase === "swarm") {
    for (const enemy of nearbyEnemies(state, state.player.x, state.player.y, radius)) {
      if (!enemy.dead && Math.hypot(enemy.x - state.player.x, enemy.y - state.player.y) <= radius + enemy.radius) {
        enemy.slow = Math.max(enemy.slow, 2.4);
      }
    }
  }
  state.shockwaves.push({
    type: "allyDeploy", ally: id, x: state.player.x, y: state.player.y,
    maxRadius: radius, life: 0.62, maxLife: 0.62,
    color: id === "suppressor" ? "#bb82ff" : id === "sentry" ? "#ffe36a" : "#66f4ff",
    width: 9,
  });
  state.shake = Math.max(state.shake, 7 + ranksApplied * 2);
  emit(state, "allyDeployed", { id, rank, ranksApplied, radius, damage });
}

function applyReward(state, id, requestedRanks = 1) {
  const definition = REWARD_DEFINITIONS[id];
  if (!definition) return false;
  const bucket = definition.category === "weapon" ? state.build.weapons : definition.category === "skill" ? state.build.skills : state.build.allies;
  const currentRank = bucket[id] || 0;
  const maxRank = MAX_REWARD_RANK[id] || 5;
  if (currentRank >= maxRank) return false;
  const ranksApplied = Math.max(1, Math.min(MAX_BATCH_REWARD_RANKS, requestedRanks, maxRank - currentRank));
  const finalRank = currentRank + ranksApplied;
  if (definition.category === "weapon") {
    state.build.weapons[id] = finalRank;
  } else if (definition.category === "skill") {
    for (let level = currentRank + 1; level <= finalRank; level += 1) {
      state.build.skills[id] = level;
      // Add 25 percentage points per rank to the build, preserving external multipliers.
      if (id === "damage") state.player.damageMultiplier *= (4 + level) / (3 + level);
      if (id === "fireRate") state.player.fireRateMultiplier *= 0.84;
      if (id === "multishot") state.player.multishot = Math.min(5, state.player.multishot + 1);
      if (id === "shield") {
        state.player.shieldMax += 40;
        state.player.shield = state.player.shieldMax;
      }
      if (id === "dash") state.player.dashMax = Math.max(0.82, 2.35 - level * 0.28);
      if (id === "regen") state.player.regen += 1.8;
      if (id === "edgeGuard") {
        state.player.shieldMax = Math.max(state.player.shieldMax, 16 + level * 12);
        state.player.shield = Math.max(state.player.shield, state.player.shieldMax);
      }
    }
  } else {
    state.build.allies[id] = finalRank;
    syncAllies(state);
    triggerAllyRewardImpact(state, id, finalRank, ranksApplied);
  }
  state.lastChosenByCategory[definition.category] = id;
  if (finalRank === maxRank) {
    state.stats.skillsMastered += 1;
    state.flash = Math.max(state.flash, 0.6);
    state.shake = Math.max(state.shake, 12);
    emit(state, "skillMastered", { id, category: definition.category, name: definition.name });
    addText(state, `${definition.koreanName} · 최종 진화`, state.player.x, state.player.y - 72, "#fff0a6", 1.25);
  }
  return true;
}

function applyBatchOverflowBonus(state, levels) {
  if (levels <= 0) return;
  const damageBoost = 1 + levels * 0.035;
  const hullBoost = levels * 8;
  state.player.damageMultiplier *= damageBoost;
  state.player.fireRateMultiplier *= Math.pow(0.99, levels);
  state.player.maxHp += hullBoost;
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + hullBoost);
  state.stats.batchedOverflowLevels += levels;
  emit(state, "batchLevelBonus", { levels, damageBoost, hullBoost });
  addText(state, `추가 강화 ×${levels}`, state.player.x, state.player.y - 76, "#9efcff", 0.9);
}

export function chooseLevelReward(state, id) {
  if (!state?.levelupPending || !REWARD_DEFINITIONS[id]) return false;
  if (!state.rewardOptions.some((option) => option.id === id)) return false;
  const option = state.rewardOptions.find((candidate) => candidate.id === id);
  const rankGain = option?.rankGain || 1;
  const batchLevels = state.levelFlow?.batchLevels || 1;
  if (!applyReward(state, id, rankGain)) return false;
  const overflowLevels = Math.max(0, batchLevels - rankGain);
  applyBatchOverflowBonus(state, overflowLevels);
  state.levelupPending = false;
  state.rewardOptions = [];
  state.levelFlow.batchLevels = 0;
  state.levelFlow.lastChoiceAt = state.time;
  state.levelFlow.nextOfferAt = state.time + state.levelFlow.combatInterval;
  state.stats.rewardsChosen += 1;
  state.flash = Math.max(state.flash, 0.22);
  emit(state, "rewardChosen", { id, category: REWARD_DEFINITIONS[id].category, rankGain, batchLevels, overflowLevels });
  addText(state, REWARD_DEFINITIONS[id].koreanName, state.player.x, state.player.y - 54, "#ffe371", 1.05);
  return true;
}

function startBossPhase(state) {
  state.yunaEffects.length = 0;
  state.bufferedActions = {};
  state.player.yunaShield = state.player.yunaShieldTimer = 0;
  state.phase = "boss";
  state.phaseTime = 0;
  state.phaseTransition = 0;
  state.boss.active = true;
  state.boss.patternCooldown = 1.45;
  if (state.regionId === 'eclipse-relay') {
    const relay = state.expedition?.mission?.relay;
    state.boss.relayCharges = Math.min(3, Math.floor((relay?.isolatedCount || 0) / 2));
  } else if (state.regionId === 'ark-transit') {
    const mission=state.expedition?.mission;
    state.boss.arkCharges=Math.min(3,mission?.ark?.charges||0);
    state.boss.arkRoute=mission?.route;
  }
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.player.maxHp * 0.4 * state.player.healingMultiplier);
  state.player.shield = state.player.shieldMax;
  state.enemyProjectiles.length = 0;
  state.projectiles.length = 0;
  state.pickups.length = 0;
  state.healthKits.length = 0;
  state.telegraphs.length = 0;
  state.airstrikes.length = 0;
  state.spawnPortals.length = 0;
  state.beams.length = 0;
  state.chains.length = 0;
  state.flash = 0.65;
  state.shake = 18;
  if (state.expedition) {
    state.expedition.distance = state.expedition.routeLength;
    state.expedition.progress = 1;
    state.expedition.reachedGate = true;
    state.expedition.awaitingBossEntry = false;
    state.expedition.autoBossEntry = false;
    state.expedition.bossEntryConfirmed = true;
    state.expedition.bossRoom = true;
    state.expedition.clearTransition = null;
    state.expedition.objective = `DESTROY ${state.boss.name}`;
    state.camera.zoom = 0.78;
    state.camera.x = state.player.x;
    state.camera.y = state.player.y;
    emit(state, "scenario", { beat: state.storyBeats.encounter, regionId: state.regionId });
  }
  if (!state.expedition) addText(state, state.boss.name, GAME_WIDTH * 0.5, 132, "#ff4b63", 1.65);
  emit(state, "bossIntro", { hp: state.boss.hp, patterns: state.boss.patterns, regionId: state.regionId });
}

// Keep only this sortie's cleared field in memory. Re-enter through the real gate
// so healing, mission bonuses and encounter events are applied exactly once.
export function captureBossEntry(state) {
  if (state?.status !== "running" || state.phase !== "swarm"
    || !state.expedition?.awaitingBossEntry || !state.expedition.reachedGate
    || !allRouteHostilesKilled(state) || typeof structuredClone !== "function") return;
  const { random, ...field } = state;
  try {
    const entry = structuredClone({ ...field, events: [] });
    return (regionId) => regionId === entry.regionId ? { ...structuredClone(entry), random } : undefined;
  } catch {
    // An unsupported browser or an uncloneable effect must never block entry.
    return;
  }
}

export function enterBossRoom(state) {
  const expedition = state?.expedition;
  const allHostilesKilled = allRouteHostilesKilled(state);
  if (!expedition
    || state.status !== "running"
    || state.phase !== "swarm"
    || !allHostilesKilled
    || !expedition.reachedGate
    || !expedition.awaitingBossEntry) return false;

  expedition.awaitingBossEntry = false;
  expedition.bossEntryConfirmed = true;
  state.player.x = 820;
  state.player.y = WORLD_HEIGHT * 0.5;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.dashTimer = 0;
  state.player.invulnerability = Math.max(state.player.invulnerability, 2.2);
  state.boss.x = 1390;
  state.boss.y = WORLD_HEIGHT * 0.5;
  state.boss.vx = 0;
  state.boss.vy = 0;
  state.aim.x = state.boss.x;
  state.aim.y = state.boss.y;
  state.aimX = state.aim.x;
  state.aimY = state.aim.y;
  startBossPhase(state);
  return true;
}

function beginRouteClearTransition(state) {
  const expedition = state.expedition;
  if (!expedition || expedition.clearTransition) return;
  expedition.objective = expedition.mission ? '작전 목표 달성 · 보스 구역 개방' : "적 전멸 · 보스 구역 전환 준비";
  expedition.clearTransition = {
    phase: "warning",
    timer: ROUTE_CLEAR_WARNING_DURATION,
    duration: ROUTE_CLEAR_WARNING_DURATION,
    progress: 0,
  };
  emit(state, "swarmCleared", { kills: state.killedEnemies, objectiveDriven: Boolean(expedition.mission) });
  emit(state, "routeClearWarning", {
    duration: ROUTE_CLEAR_WARNING_DURATION,
    title: expedition.mission ? '작전 목표 달성' : "적 전멸 확인",
    message: "소버린의 방어망이 무너지고 있습니다.",
    kills: state.killedEnemies,
    regionId: state.regionId,
  });
  addText(state, expedition.mission ? '작전 목표를 달성했습니다' : "구역의 적을 모두 처치했습니다", state.player.x, state.player.y - 86, "#72f2ff", 1.45);
}

function updateRouteClearTransition(state, dt) {
  const expedition = state.expedition;
  const transition = expedition?.clearTransition;
  if (!transition || transition.phase === "swap") return;
  transition.timer = Math.max(0, transition.timer - dt);
  transition.progress = clamp(1 - transition.timer / Math.max(0.001, transition.duration), 0, 1);
  if (transition.timer > 0) return;

  if (transition.phase === "warning") {
    expedition.clearTransition = {
      phase: "panic",
      timer: ROUTE_CLEAR_PANIC_DURATION,
      duration: ROUTE_CLEAR_PANIC_DURATION,
      progress: 0,
    };
    expedition.objective = "SOVEREIGN 신호 폭주 감지";
    emit(state, "routeClearPanic", {
      duration: ROUTE_CLEAR_PANIC_DURATION,
      beat: "sovereign-panic",
      title: "경고 · 적 지휘망 폭주",
      message: "보스가 전장을 바꾸고 있습니다.",
      regionId: state.regionId,
    });
    return;
  }

  if (state.levelupPending || state.levelFlow.queuedLevels > 0) return;
  expedition.clearTransition = { phase: "swap", timer: 0, duration: 0, progress: 1 };
  expedition.distance = expedition.routeLength;
  expedition.progress = 1;
  expedition.reachedGate = true;
  expedition.entryPrompted = true;
  expedition.awaitingBossEntry = true;
  expedition.autoBossEntry = true;
  expedition.objective = `${state.bossChamber} · 자동 진입`;
  emit(state, "bossAutoTransition", {
    autoEnter: true,
    regionId: state.regionId,
    bossName: state.boss.name,
    chamber: state.bossChamber,
    title: "보스 구역으로 이동",
    message: "보스 전장으로 이동합니다.",
  });
}

function resolveMissionSignal(state, event) {
  const player = state.player;
  if (event.kind === 'returnGate') {
    if (event.key === 'a') {
      for (const skill of Object.values(state.manualAbilities)) skill.cooldown = Math.max(0, skill.cooldown - 3);
    } else if (event.key === 'b') {
      player.hp = Math.min(player.maxHp,player.hp+player.maxHp*.08);
    } else chargeResonance(state,30,emit);
  }
  if (event.kind === 'syncCounter') {
    // Drop only rounds threatening the hub. Keep melee pressure and the
    // player's own dodge timing intact, even inside the counter flash.
    const hub = state.expedition.mission.hub;
    const radius = event.precise ? 420 : 315;
    let suppressed = 0;
    for (const b of state.enemyProjectiles) {
      if (Math.hypot(b.x-hub.x,b.y-hub.y) <= radius) b.dead = true;
    }
    if (event.precise) {
      player.dashCooldown = Math.max(0,player.dashCooldown-.8);
      for (const e of state.enemies) {
        if (e.dead || e.spawnDelay>0 || e.isMidBoss || e.combatRole==='suicideDrone') continue;
        if (Math.hypot(e.x-hub.x,e.y-hub.y)>960) continue;
        cancelSniperAim(state,e);
        e.fieldAim = e.volley = null;
        e.burstShots = 0;
        e.disabledTimer = Math.max(e.disabledTimer||0,1.25);
        e.shootCooldown = Math.max(e.shootCooldown||0,1.35);
        suppressed++;
      }
    }
    event.suppressed = suppressed;
    state.shockwaves.push({ type:'syncCounter',x:hub.x,y:hub.y,maxRadius:radius,
      life:.42,maxLife:.42,color:'#79ffe2',width:7 });
  }
  emit(state,'missionSignal',event);
}

function midBossActive(state) {
  const mid = state.expedition?.midBoss;
  return mid?.spawned && !mid.defeated;
}

function updateSwarmSpawning(state, dt) {
  const mission = state.expedition?.mission;
  const mid = state.expedition?.midBoss;
  if (state.fieldReversal > 0) state.fieldReversal = Math.max(0, state.fieldReversal - dt);
  if (midBossActive(state)) return;
  if (mid && !mid.spawned && !mission?.failed) {
    const threshold = mid.definition.triggerProgress;
    // A vault can be partially decoded and left for later. Only delivered
    // keys count for this encounter, so it always starts on a handoff.
    const secured = mission?.kind === 'keys' ? mission.deposited / 4 : mission?.progress;
    const ready = mission ? (secured >= threshold && !mission.carrying) || mission.complete
      : state.killedEnemies >= state.enemyBudget * threshold && !state.activeSurge &&
        !state.surgeQueued && !state.surgeWarning && !hasLivingEnemy(state.enemies);
    if (ready) {
      // Hold objective time while the guardian intercepts the team. Do not let
      // a frozen hazard or a stranded transport punish a successful diversion.
      if (mission) {
        mission.hazards.length = 0;
        mission.nextSpawn = Math.max(1.6, mission.nextSpawn);
        if (mission.ark) mission.ark.moving = false;
        if (mission.vanguard) {
          const v=mission.vanguard;
          v.interrupted=!!v.incoming;
          v.charge=0;
          v.incoming=v.preview=null;
        }
        if (state.terrain?.tactics) {
          state.terrain.tactics.marker = null;
          state.terrain.tactics.returning = false;
        }
      }
      spawnRouteMidBoss(state);
      return;
    }
  }
  if (mission) {
    if (mission.failed) return;
    if (mission.complete) {
      state.enemies.length = 0;
      state.enemyProjectiles.length = 0;
      beginRouteClearTransition(state);
      updateRouteClearTransition(state, dt);
      return;
    }
    mission.nextSpawn -= dt;
    if (mission.nextSpawn <= 0) {
      const [size, interval] = missionReinforcements(mission);
      mission.nextSpawn = interval;
      const cap = Math.min(getEnemyPressureCap(state), 24 + Math.floor(mission.elapsed / 20));
      for (let i = 0; i < size && state.enemies.length < cap && state.spawnedEnemies < state.enemyBudget; i++) spawnEnemy(state);
    }
    state.stats.peakEnemies = Math.max(state.stats.peakEnemies, state.enemies.length);
    return;
  }
  const wave = state.activeSurge || state.surgeQueued > 0 ? null
    : fieldWave(state, SURGE_WAVES[state.surgeIndex], state.surgeIndex === SURGE_WAVES.length - 1);
  const triggerReached = state.expedition
    ? !hasLivingEnemy(state.enemies)
    : state.time >= finite(wave?.warnAt, Infinity);
  if (wave
    && state.spawnedEnemies < state.enemyBudget
    && !state.surgeWarning
    && !state.activeSurge
    && state.surgeQueued <= 0
    && triggerReached) {
    const remainingBudget = Math.max(0, state.enemyBudget - state.spawnedEnemies);
    const isFinalWave = state.surgeIndex === SURGE_WAVES.length - 1;
    // Regions 4-6 have larger armies than the original 1,000-unit schedule.
    // The terminal wave owns every remaining budget slot so those routes can
    // actually reach their midboss and boss-room transition.
    const deploymentCount = isFinalWave
      ? remainingBudget
      : Math.min(wave.count, remainingBudget);
    const startAt = state.expedition ? state.time + finite(wave.warningLead, 0.8) : wave.startAt;
    state.surgeWarning = {
      index: state.surgeIndex,
      label: wave.label,
      count: deploymentCount,
      startAt,
      startsIn: Math.max(0, startAt - state.time),
      routeAnchor: null,
    };
    emit(state, "surgeWarning", {
      wave: state.surgeIndex + 1,
      label: wave.label,
      count: deploymentCount,
      startsIn: Math.max(0, startAt - state.time),
      clearProgress: state.expedition
        ? clamp(state.killedEnemies / Math.max(1, state.enemyBudget), 0, 1)
        : null,
      routeAnchor: null,
    });
  }
  if (wave && state.surgeWarning?.index === state.surgeIndex) {
    if (state.expedition) state.surgeWarning.direction = GATE_DIRECTIONS[deploymentGate(state, state.spawnedEnemies)];
    const startAt = finite(state.surgeWarning.startAt, wave.startAt);
    state.surgeWarning.startsIn = Math.max(0, startAt - state.time);
    if (state.time >= startAt) {
      const deploymentCount = Math.max(0, finite(state.surgeWarning.count));
      state.surgeQueued += deploymentCount;
      state.currentFormation = wave.label;
      state.activeSurge = { index: state.surgeIndex, label: wave.label, count: deploymentCount, remaining: state.surgeQueued, rate: wave.rate,
        packet: wave.packet, rest: wave.rest, restLeft: 0 };
      state.surgeSpawnAccumulator = 0;
      state.surgeWarning = null;
      state.surgeIndex += 1;
      emit(state, "surgeStart", { wave: state.surgeIndex, label: wave.label, count: deploymentCount });
      state.shake = Math.max(state.shake, 7);
    }
  }

  if (state.surgeQueued > 0 && state.spawnedEnemies < state.enemyBudget) {
    const surge = state.activeSurge;
    if (surge?.restLeft > 0) {
      surge.restLeft = Math.max(0, surge.restLeft - dt);
      return;
    }
    const rate = state.activeSurge?.rate || 20;
    // Divide reinforcements into readable bursts while preserving each wave's budget.
    const paced = state.expedition && !state.signalRun && state.surgeIndex > 2 && state.surgeIndex <= 8 && rate <= 44;
    const baseCadence = paced ? Math.min(rate, 6 + 2.5 * state.surgeIndex) : rate;
    const cadence = surge?.packet && state.surgeIndex >= 2 ? baseCadence * (state.signalRun ? 1.26 : 1.53) : baseCadence;
    const pressureCap = getEnemyPressureCap(state);
    state.surgeSpawnAccumulator = Math.min(12, state.surgeSpawnAccumulator + dt * cadence);
    let spawnedThisStep = 0;
    while (state.surgeSpawnAccumulator >= 1
      && spawnedThisStep < 5
      && state.enemies.length < pressureCap
      && state.spawnedEnemies < state.enemyBudget
      && state.surgeQueued > 0) {
      state.surgeSpawnAccumulator -= 1;
      if (!spawnEnemy(state)) break;
      state.surgeQueued -= 1;
      spawnedThisStep += 1;
      if (surge?.packet && (surge.count - state.surgeQueued) % surge.packet === 0) {
        surge.restLeft = surge.rest;
        break;
      }
    }
    if (state.activeSurge) state.activeSurge.remaining = state.surgeQueued;
    if (state.surgeQueued <= 0 && state.activeSurge) {
      emit(state, "surgeDeployed", { wave: state.activeSurge.index + 1, label: state.activeSurge.label });
      state.activeSurge = null;
    }
  }
  state.stats.peakEnemies = Math.max(state.stats.peakEnemies, state.enemies.length);
  if (state.spawnedEnemies >= state.enemyBudget && state.killedEnemies >= state.enemyBudget && state.enemies.length === 0) {
    if (state.expedition) {
      // Narrative traces are authored route beats, not optional pickups. The
      // first route's 23,000-unit final combat band lets a cleared squad reach
      // MOSS at 21,800 before the automatic boss transition can begin.
      if (state.expedition.traces.some((trace) => !trace.triggered)) return;
      if (state.expedition.midBoss && !state.expedition.midBoss.spawned) {
        spawnRouteMidBoss(state);
        return;
      }
      if (state.expedition.midBoss && !state.expedition.midBoss.defeated) return;
      beginRouteClearTransition(state);
      updateRouteClearTransition(state, dt);
      return;
    }
    if (state.phaseTransition <= 0) {
      state.phaseTransition = 2;
      emit(state, "swarmCleared", { kills: state.killedEnemies });
      addText(state, "적 전멸", GAME_WIDTH * 0.5, GAME_HEIGHT * 0.45, "#72f2ff", 1.45);
    } else {
      state.phaseTransition -= dt;
      if (state.phaseTransition <= 0) startBossPhase(state);
    }
  }
}

function pointLineDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq > 0 ? clamp(((px - x1) * dx + (py - y1) * dy) / lengthSq, 0, 1) : 0;
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function createChargeGeometry(boss, player, originX, originY, targetX, targetY) {
  return {
    kind: "capsule",
    startX: originX,
    startY: originY,
    endX: targetX,
    endY: targetY,
    currentX: originX,
    currentY: originY,
    bodyRadius: boss.radius,
    collisionRadius: boss.radius + player.radius,
    length: Math.hypot(targetX - originX, targetY - originY),
    angle: Math.atan2(targetY - originY, targetX - originX),
  };
}

function openingWrongEngineChargeAssist(state) {
  return state.regionId === "wrong-engine-core" && state.boss.stage === 1;
}

function beginBossPattern(state) {
  const boss = state.boss;
  if (TERMINAL_COMBAT_CONFIGS[state.regionId]) {
    beginTerminalBossPattern(state, (type, payload) => emit(state, type, payload));
    return;
  }
  const arena = activeArena(state);
  const patterns = boss.patterns ?? BOSS_PATTERNS;
  const type = patterns[boss.patternIndex % patterns.length];
  boss.patternIndex += 1;
  let pattern;
  if (type !== "charge" && type !== "multiCharge") {
    pattern = createRegionalPattern(state, type, arena);
  } else {
    const multi = type === "multiCharge";
    const openingAssist = openingWrongEngineChargeAssist(state);
    const warning = multi ? 0.92 - (boss.stage - 1) * 0.08
      : openingAssist ? 1.05 : 0.72 * (boss.stage >= 2 ? 0.82 : 1);
    const direction = normalize(state.player.x - boss.x, state.player.y - boss.y);
    const boundary = rayToEllipseBoundary(activeBossFloor(state), boss.x, boss.y, direction, boss.radius * 0.72);
    pattern = {
      type,
      phase: "warning",
      x: boss.x,
      y: boss.y,
      originX: boss.x,
      originY: boss.y,
      playerTargetX: state.player.x,
      playerTargetY: state.player.y,
      targetX: boundary.x,
      targetY: boundary.y,
      directionX: direction.x,
      directionY: direction.y,
      angle: Math.atan2(direction.y, direction.x),
      radius: boundary.distance,
      width: boss.radius,
      life: warning,
      maxLife: warning,
      activeLife: openingAssist ? multi ? 0.46 : 0.68 : multi ? 0.34 : 0.52,
      openingAssist,
      chargeCount: multi ? 2 + boss.stage : 1,
      chargeIndex: 1,
      fired: false,
      hit: false,
      reachedBoundary: false,
      geometry: createChargeGeometry(boss, state.player, boss.x, boss.y, boundary.x, boundary.y),
    };
  }
  boss.activePattern = pattern;
  boss.attackState = `windup:${type}`;
  boss.attackTimer = pattern.maxLife;
  boss.animationState = "windup";
  boss.animationTimer = pattern.maxLife;
  state.telegraphs.push(pattern);
  pattern.advice ??= type === "multiCharge"
    ? "돌진마다 방향을 확인하고 옆으로 피하세요."
    : "옆으로 피한 뒤 보스가 벽에 부딪히면 코어를 노리세요.";
  emit(state, "bossPatternTelegraph", { pattern: type, duration: pattern.maxLife, advice: pattern.advice });
}

function bossParryFrequency(boss) {
  const hpRatio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 0;
  if (hpRatio <= 0.38) return 1;
  if (hpRatio <= 0.7) return 2;
  return 3;
}

function beginBossParryWindow(state, pattern) {
  const boss = state.boss;
  if (!BOSS_PARRY_ELIGIBLE.has(pattern.type) || pattern.parryOffered) return false;
  const hpRatio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 1;
  if (hpRatio > 0.85) return false;
  boss.parryEligibleCount += 1;
  const frequency = bossParryFrequency(boss);
  if ((boss.parryEligibleCount - 1) % frequency !== 0) return false;
  pattern.parryOffered = true;
  pattern.phase = "parry";
  pattern.life = BOSS_PARRY_WINDOW;
  pattern.maxLife = BOSS_PARRY_WINDOW;
  boss.parryWindow = {
    pattern: pattern.type,
    life: BOSS_PARRY_WINDOW,
    duration: BOSS_PARRY_WINDOW,
    perfectStart: PERFECT_PARRY,
    progress: 0,
    key: "Shift",
  };
  boss.attackState = `parry:${pattern.type}`;
  boss.attackTimer = BOSS_PARRY_WINDOW;
  state.flash = Math.max(state.flash, 0.28);
  state.shake = Math.max(state.shake, 5);
  emit(state, "bossParryWindow", {
    pattern: pattern.type,
    duration: BOSS_PARRY_WINDOW,
    key: "Shift",
    slowScale: BOSS_PARRY_SLOW_SCALE,
  });
  return true;
}

function resolveBossParry(state, success, escape = false) {
  const boss = state.boss;
  const window = boss.parryWindow;
  if (!window) return false;
  const pattern = boss.activePattern;
  boss.parryWindow = null;
  boss.activePattern = null;
  boss.vx = 0;
  boss.vy = 0;
  state.telegraphs.length = 0;
  if (escape) {
    state.stats.parryEscapes++;
    boss.patternCooldown = 1.05;
    addText(state, "긴급 회피", state.player.x, state.player.y - 75, "#8ef3de", .85);
    emit(state, "bossParryEscape", { pattern: window.pattern });
    return true;
  }
  if (success) {
    const perfect = window.life <= PERFECT_PARRY + 1e-6;
    const duration = perfect ? 2.55 : 1.8;
    if (perfect) grantPerfectParry(state);
    boss.exposureDuration = duration;
    boss.weakness = Math.max(boss.weakness, duration);
    boss.damageMultiplier = 2;
    boss.patternCooldown = duration + 0.35;
    boss.hitStun = Math.max(boss.hitStun, duration);
    boss.animationState = "stagger";
    boss.animationTimer = duration;
    boss.attackState = "parried";
    boss.attackTimer = duration;
    state.enemyProjectiles.length = 0;
    state.stats.bossParries += 1;
    chargeResonance(state, 40, emit);
    state.flash = Math.max(state.flash, 0.82);
    state.shake = Math.max(state.shake, 22);
    burst(state, state.player.x, state.player.y, "#d8ffff", 38, 410, 0.72, 8);
    burst(state, boss.x, boss.y, "#76f6ff", 42, 360, 0.8, 8);
    state.shockwaves.push({
      type: "bossParry",
      x: state.player.x,
      y: state.player.y,
      maxRadius: 520,
      life: 0.62,
      maxLife: 0.62,
      color: "#d7ffff",
      width: 18,
    });
    addText(state, perfect ? "정밀 반격 · 대시 회복" : "패링 성공 · 공격 반사", state.player.x, state.player.y - 82, "#e8ffff", 1.25);
    emit(state, "bossParrySuccess", { pattern: window.pattern, duration, multiplier: 2, perfect });
    return true;
  }

  state.stats.bossParryFailures += 1;
  const damage = Math.max(132, state.player.maxHp * (0.3 + boss.stage * 0.03));
  damagePlayer(state, damage, `bossParryFail:${window.pattern}`, {
    unavoidable: true,
    critical: true,
    stun: 0.65,
    hitStun: 0.65,
    invulnerability: 0.9,
  });
  boss.patternCooldown = 1.05;
  state.flash = Math.max(state.flash, 0.62);
  state.shake = Math.max(state.shake, 24);
  burst(state, state.player.x, state.player.y, "#ff4e68", 34, 390, 0.74, 8);
  emit(state, "bossParryFailed", { pattern: window.pattern, damage });
  if (pattern) pattern.life = 0;
  return true;
}

function updateBossParryWindow(state, input, dt) {
  const window = state.boss.parryWindow;
  if (!window) {
    const p = state.boss.activePattern;
    // Bind early input to this windup only. Never carry it into another cast.
    if (input?.parryPressed && p?.phase === "warning" && !p.parryOffered &&
      BOSS_PARRY_ELIGIBLE.has(p.type) && p.life <= PARRY_BUFFER + 1e-6) p.parryQueued = true;
    return 1;
  }
  if (input?.parryPressed || state.boss.activePattern?.parryQueued) {
    resolveBossParry(state, true);
    return 1;
  }
  if (input?.dashPressed && window.life <= PERFECT_PARRY + 1e-6 &&
    state.player.dashCooldown <= 0 && state.player.stunTimer <= 0) {
    resolveBossParry(state, false, true);
    return 1;
  }
  window.life = Math.max(0, window.life - dt);
  window.progress = clamp(1 - window.life / Math.max(0.001, window.duration), 0, 1);
  if (state.boss.activePattern) state.boss.activePattern.life = window.life;
  if (window.life <= 0) {
    resolveBossParry(state, false);
    return 1;
  }
  return BOSS_PARRY_SLOW_SCALE;
}

function fireBossPattern(state, pattern) {
  const boss = state.boss;
  if (beginBossParryWindow(state, pattern)) return;
  pattern.fired = true;
  boss.attackState = `attack:${pattern.type}`;
  boss.attackTimer = Math.max(0.22, pattern.activeLife || 0.28);
  boss.animationState = "attack";
  boss.animationTimer = boss.attackTimer;
  boss.recoil = pattern.type === "charge" || pattern.type === "multiCharge" ? 1.25 : 1;
  emit(state, "bossPatternFire", { pattern: pattern.type, advice: pattern.advice, duration: pattern.activeLife || 0 });
  if (pattern.type === "radial") {
    const { centerX, centerY, rays } = pattern.geometry;
    for (const ray of rays) {
      pushEnemyProjectile(state, centerX, centerY, ray.angle, ray.speed, 7 + boss.stage * 3, "bossRadial", ray.radius, 5.2);
    }
    burst(state, centerX, centerY, "#ff3f60", 26, 260, 0.6, 6);
    boss.activePattern = null;
  } else if (pattern.type === "prismLattice" || pattern.type === "refractionSweep") {
    const hitLane = pattern.geometry.lanes.find((lane) => (
      pointLineDistance(
        state.player.x,
        state.player.y,
        lane.startX,
        lane.startY,
        lane.endX,
        lane.endY,
      ) <= lane.collisionHalfWidth
    ));
    if (hitLane && damagePlayer(state, 30 + boss.stage * 6, pattern.type === "refractionSweep" ? "bossRefractionSweep" : "bossPrismLattice")) {
      pattern.hit = true;
      state.stats.bossPatternsHit += 1;
    } else {
      state.stats.bossPatternsDodged += 1;
    }
    for (const lane of pattern.geometry.lanes) {
      burst(state, (lane.startX + lane.endX) * 0.5, (lane.startY + lane.endY) * 0.5, "#8df8ff", 18, 270, 0.52, 6);
    }
    boss.activePattern = null;
  } else if (pattern.targets) {
    pattern.phase = "active";
    pattern.elapsed = 0;
    pattern.nextTarget = 0;
    pattern.life = pattern.maxLife = pattern.activeLife;
  } else if (pattern.type === "sweep" || pattern.type === "memorySpiral") {
    pattern.phase = "active";
    pattern.life = pattern.maxLife = pattern.activeLife;
    pattern.angle = pattern.startAngle ?? pattern.geometry.baseAngle;
  } else if (pattern.type === "rings" || pattern.type === "depthCollapse" || pattern.type === "undertow") {
    pattern.phase = "active";
    pattern.life = pattern.maxLife = pattern.activeLife;
    pattern.hitRings = new Set();
  } else if (pattern.type === "charge" || pattern.type === "multiCharge") {
    pattern.phase = "active";
    pattern.life = pattern.activeLife;
    pattern.maxLife = pattern.activeLife;
    const distance = Math.max(1, Math.hypot(pattern.targetX - boss.x, pattern.targetY - boss.y));
    pattern.chargeSpeed = distance / pattern.activeLife;
    boss.vx = pattern.directionX * pattern.chargeSpeed;
    boss.vy = pattern.directionY * pattern.chargeSpeed;
  }
}

function queueNextMultiCharge(state, pattern) {
  const boss = state.boss;
  pattern.chargeIndex += 1;
  boss.x = pattern.targetX;
  boss.y = pattern.targetY;
  boss.vx = 0;
  boss.vy = 0;
  const direction = normalize(state.player.x - boss.x, state.player.y - boss.y);
  const boundary = rayToEllipseBoundary(activeBossFloor(state), boss.x, boss.y, direction, boss.radius * 0.72);
  pattern.phase = "warning";
  pattern.x = boss.x;
  pattern.y = boss.y;
  pattern.originX = boss.x;
  pattern.originY = boss.y;
  pattern.playerTargetX = state.player.x;
  pattern.playerTargetY = state.player.y;
  pattern.targetX = boundary.x;
  pattern.targetY = boundary.y;
  pattern.directionX = direction.x;
  pattern.directionY = direction.y;
  pattern.angle = Math.atan2(direction.y, direction.x);
  pattern.radius = boundary.distance;
  pattern.width = boss.radius;
  const openingAssist = openingWrongEngineChargeAssist(state);
  pattern.life = openingAssist ? 0.77 : 0.65;
  pattern.maxLife = pattern.life;
  pattern.activeLife = openingAssist ? 0.46 : 0.34;
  pattern.openingAssist = openingAssist;
  pattern.fired = false;
  pattern.hit = false;
  pattern.geometry = createChargeGeometry(boss, state.player, boss.x, boss.y, boundary.x, boundary.y);
  boss.attackState = "windup:multiCharge";
  boss.attackTimer = pattern.maxLife;
  boss.animationState = "windup";
  boss.animationTimer = pattern.maxLife;
  emit(state, "bossPatternTelegraph", {
    pattern: "multiCharge",
    duration: pattern.maxLife,
    charge: pattern.chargeIndex,
    total: pattern.chargeCount,
  });
}

function exposeBossCore(state, pattern) {
  const boss = state.boss;
  const groggy = state.regionId === "wrong-engine-core";
  const duration = groggy ? WRONG_ENGINE_GROGGY_DURATION : 3;
  const multiplier = groggy ? WRONG_ENGINE_GROGGY_MULTIPLIER : 2;
  boss.x = pattern.targetX;
  boss.y = pattern.targetY;
  boss.vx = 0;
  boss.vy = 0;
  boss.weakness = duration;
  boss.groggy = groggy ? duration : 0;
  boss.groggyDuration = groggy ? duration : 0;
  boss.groggyMultiplier = groggy ? multiplier : 1;
  boss.damageMultiplier = multiplier;
  boss.patternCooldown = duration;
  if (groggy) {
    boss.hitStun = Math.max(boss.hitStun, duration);
    boss.animationState = "stagger";
    boss.animationTimer = duration;
    boss.attackState = "groggy";
    boss.attackTimer = duration;
  }
  pattern.reachedBoundary = true;
  pattern.life = 0;
  boss.activePattern = null;
  state.stats.bossPatternsDodged += 1;
  state.shake = Math.max(state.shake, 18);
  state.flash = Math.max(state.flash, 0.32);
  burst(state, boss.x, boss.y, "#ffe06b", 34, 310, 0.85, 7);
  state.shockwaves.push({
    type: groggy ? "bossGroggy" : "bossWeakness",
    x: boss.x,
    y: boss.y,
    maxRadius: groggy ? 310 : 260,
    life: 0.72,
    maxLife: 0.72,
    color: "#ffe06b",
    width: groggy ? 13 : 9,
  });
  addText(state, groggy ? "벽 충돌 · 그로기 ×2.5" : "벽 충돌 · 코어 노출 ×2", boss.x, boss.y - 92, "#ffe371", 1.3);
  if (groggy) {
    emit(state, "bossGroggy", {
      duration,
      multiplier,
      reason: "wallImpact",
      telegraph: "stagger",
      title: "보스 그로기",
      message: "벽 충돌로 코어가 노출되었습니다.",
    });
  }
  emit(state, "bossWeakness", { duration, multiplier, reason: groggy ? "wallImpact" : "coreExposure" });
}

function terminalBossEvent(state, type, payload) {
  const {player, boss} = state;
  if (type === 'bossParrySuccess' && payload.terminal) {
    state.stats.bossParries++;
    if (payload.perfect) grantPerfectParry(state);
    addText(state, payload.perfect ? '정밀 반사 · 대시 회복' : payload.order+'차 반사',
      player.x, player.y-81, payload.perfect ? '#ffe277' : '#8ffff3', .82);
  } else if (type === 'helioEvade' || type === 'chronoEvade') {
    state.stats.perfectDodges++;
    addText(state,'정밀 회피',player.x,player.y-80,'#93fff5',.8);
  } else if (type === 'chronoRewind') {
    addText(state,'역전 준비 · 남은 공격 피하기',player.x,player.y-86,'#8effed',.95);
    state.shockwaves.push({type:'chronoRewind',x:player.x,y:player.y,maxRadius:135,life:.45,maxLife:.45,color:'#8effed',width:5});
  } else if (type === 'chronoOpening') {
    boss.animationState='stagger';
    boss.attackTimer=boss.animationTimer=payload.duration;
    if(payload.linked)addText(state,payload.route==='fast'?'추진 연동 · 노출 +0.7초':'정비 연동 · 스킬 대기 −2초',player.x,player.y-82,'#acffde',1.12);
  } else if (type === 'helioOpening') {
    boss.animationState = 'stagger';
    boss.attackTimer = boss.animationTimer = payload.duration;
    if (payload.linked) addText(state,'중계 방전 · 스킬 대기 −1.5초',player.x,player.y-85,'#a3ffe1',1.05);
  }
  emit(state,type,payload);
}

function updateBossPattern(state, dt) {
  const boss = state.boss;
  if (boss.activePattern?.terminal) {
    stepTerminalBossPattern(state, dt, (amount, source) => damagePlayer(state, amount, source), (type, payload) => terminalBossEvent(state,type,payload));
    return;
  }
  recordArchivePath(state);
  const pattern = boss.activePattern;
  if (!pattern) {
    boss.patternCooldown -= dt;
    if (boss.patternCooldown <= 0) beginBossPattern(state);
    return;
  }
  if (pattern.phase === "parry") return;
  pattern.life -= dt;
  if (pattern.phase === "warning") {
    if (pattern.life > 1e-8) return;
    fireBossPattern(state, pattern);
    if (!boss.activePattern) {
      // Instant shots and lattice beams need the same recovery beat as
      // sustained attacks. Previously they started a fresh warning at once.
      boss.patternCooldown = Math.max(0.65, 1.64 - boss.stage * 0.27);
      return;
    }
    if (pattern.phase !== "active" || !pattern.lockOrigin) return;
    // Resolve the advertised first frame, including the first detonation
    // and unrotated spiral, before advancing the attack on the next tick.
    dt = 0;
  }
  if (pattern.targets) {
    pattern.elapsed += dt;
    while (pattern.nextTarget < pattern.targets.length
      && pattern.targets[pattern.nextTarget].delay <= pattern.elapsed + 1e-8) {
      const target = pattern.targets[pattern.nextTarget++];
      target.detonated = true;
      if (Math.hypot(state.player.x - target.x, state.player.y - target.y) <= target.radius + state.player.radius) {
        const bomb = pattern.type === "bombs";
        const source = bomb ? "bossBomb" : pattern.type === "mirrorShards"
          ? "bossMirrorShards" : pattern.type === "archiveEcho" ? "bossArchiveEcho" : "bossSolarFlare";
        if (damagePlayer(state, bomb ? 18 + boss.stage * 3 : 24 + boss.stage * 5, source)) {
          target.hit = true;
          pattern.hit = true;
          state.stats.bossPatternsHit += 1;
        }
      }
      burst(state, target.x, target.y, pattern.type === "bombs" ? "#ff5b55" : "#ffd86a", 16, 265, 0.55, 6);
    }
    if (pattern.life <= 0) {
      if (!pattern.hit) state.stats.bossPatternsDodged += 1;
      boss.activePattern = null;
    }
  } else if (pattern.type === "memorySpiral") {
    const geometry = pattern.geometry;
    pattern.angle = positionSpiral(geometry, clamp(1 - pattern.life / pattern.maxLife, 0, 1));
    if (!pattern.hit && geometry.segments.some((segment) => (
      pointLineDistance(
        state.player.x,
        state.player.y,
        segment.startX,
        segment.startY,
        segment.endX,
        segment.endY,
      ) <= segment.collisionHalfWidth
    ))) {
      if (damagePlayer(state, 22 + boss.stage * 5, "bossMemorySpiral")) {
        pattern.hit = true;
        state.stats.bossPatternsHit += 1;
      }
    }
    if (pattern.life <= 0) {
      if (!pattern.hit) state.stats.bossPatternsDodged += 1;
      boss.activePattern = null;
    }
  } else if (pattern.hitRings) {
    const progress = clamp(1 - pattern.life / pattern.maxLife, 0, 1);
    const { player } = state;
    const ring = pattern.geometry;
    const dx = ring.centerX - player.x, dy = ring.centerY - player.y;
    const gap = isRingGap(ring, player.x, player.y);
    let distance = Math.hypot(dx, dy);
    if (ring.pullStrength && !gap && player.dashTimer <= 0) {
      // Undertow must not drag a player through the contact damage radius.
      const clearance = Math.max(0, distance - boss.radius - player.radius - 42);
      const travel = Math.min(clearance, ring.pullStrength * (0.4 + progress * 0.6) * dt);
      if (travel > 0) {
        player.x += dx * travel / distance;
        player.y += dy * travel / distance;
        distance = Math.hypot(ring.centerX - player.x, ring.centerY - player.y);
      }
    }
    const expanding = pattern.type === "rings";
    const travel = ring.maxTravel * progress * (expanding ? 1 : -1);
    pattern.radius = Math.max(0, ring.startRadius + travel);
    for (let index = 0; index < ring.ringCount; index++) {
      const radius = ring.startRadii[index] + travel;
      // Keep equal spacing during collapse instead of overlapping all
      // circles at the core. Hidden or spent rings cannot inflict damage.
      const visible = radius >= (expanding ? ring.startRadius : ring.endRadius);
      ring.radii[index] = visible ? radius : -1;
      if (!visible || gap || pattern.hitRings.has(index) || Math.abs(distance - radius) > ring.collisionHalfWidth) continue;
      const source = expanding ? "bossRing" : pattern.type === "undertow" ? "bossUndertow" : "bossDepthCollapse";
      if (damagePlayer(state, expanding ? 15 + boss.stage * 3 : 18 + boss.stage * 4, source)) {
        pattern.hitRings.add(index);
        state.stats.bossPatternsHit += 1;
      }
    }
    if (pattern.life <= 0) {
      if (pattern.hitRings.size === 0) state.stats.bossPatternsDodged += 1;
      boss.activePattern = null;
    }
  } else if (pattern.type === "sweep") {
    const progress = clamp(1 - pattern.life / pattern.maxLife, 0, 1);
    pattern.angle = pattern.startAngle + (pattern.endAngle - pattern.startAngle) * progress;
    const endX = boss.x + Math.cos(pattern.angle) * pattern.radius;
    const endY = boss.y + Math.sin(pattern.angle) * pattern.radius;
    pattern.geometry.originX = boss.x;
    pattern.geometry.originY = boss.y;
    pattern.geometry.angle = pattern.angle;
    pattern.geometry.primaryEndX = endX;
    pattern.geometry.primaryEndY = endY;
    const hitPrimary = pointLineDistance(state.player.x, state.player.y, boss.x, boss.y, endX, endY) <= pattern.geometry.collisionHalfWidth;
    const oppositeX = boss.x - Math.cos(pattern.angle) * pattern.radius;
    const oppositeY = boss.y - Math.sin(pattern.angle) * pattern.radius;
    pattern.geometry.secondaryEndX = oppositeX;
    pattern.geometry.secondaryEndY = oppositeY;
    const hitSecondary = pattern.dual && pointLineDistance(state.player.x, state.player.y, boss.x, boss.y, oppositeX, oppositeY) <= pattern.geometry.collisionHalfWidth;
    if (!pattern.hit && (hitPrimary || hitSecondary)) {
      if (damagePlayer(state, 24 + boss.stage * 4, "bossSweep")) {
        pattern.hit = true;
        state.stats.bossPatternsHit += 1;
      }
    }
    if (pattern.life <= 0) {
      if (!pattern.hit) state.stats.bossPatternsDodged += 1;
      boss.activePattern = null;
    }
  } else if (pattern.type === "charge" || pattern.type === "multiCharge") {
    const remainingX = pattern.targetX - boss.x;
    const remainingY = pattern.targetY - boss.y;
    const remainingDistance = Math.hypot(remainingX, remainingY);
    const travel = pattern.chargeSpeed * dt;
    if (travel >= remainingDistance || pattern.life <= 0) {
      if (pattern.type === "multiCharge" && pattern.chargeIndex < pattern.chargeCount) queueNextMultiCharge(state, pattern);
      else exposeBossCore(state, pattern);
    } else {
      const previousX = boss.x;
      const previousY = boss.y;
      boss.vx = pattern.directionX * pattern.chargeSpeed;
      boss.vy = pattern.directionY * pattern.chargeSpeed;
      boss.x += boss.vx * dt;
      boss.y += boss.vy * dt;
      pattern.geometry.currentX = boss.x;
      pattern.geometry.currentY = boss.y;
      if (pointLineDistance(state.player.x, state.player.y, previousX, previousY, boss.x, boss.y) <= pattern.geometry.collisionRadius) {
        const chargeDamage = openingWrongEngineChargeAssist(state)
          ? Math.max(82, state.player.maxHp * 0.27) + 6
          : Math.max(108, state.player.maxHp * 0.36) + boss.stage * 8;
        if (damagePlayer(state, chargeDamage, "bossCharge", {
          critical: true,
          stun: BOSS_CONTACT_STUN,
          invulnerability: 0.9,
          hitStun: BOSS_CONTACT_STUN,
        })) {
          pattern.hit = true;
          pattern.life = 0;
          boss.vx = 0;
          boss.vy = 0;
          boss.activePattern = null;
          boss.patternCooldown = 1.35;
          state.stats.bossPatternsHit += 1;
          state.shake = Math.max(state.shake, 20);
          emit(state, "bossChargeHit", { damage: chargeDamage, stun: BOSS_CONTACT_STUN });
        }
      }
    }
  }
  if (!boss.activePattern && boss.patternCooldown <= 0) boss.patternCooldown = Math.max(0.48, 1.92 - boss.stage * 0.4);
}

function startBossBombSequence(state, tier) {
  const boss = state.boss;
  const arena = activeArena(state);
  const count = BOSS_BOMB_COUNTS[tier];
  const padding = 92;
  const centerX = clamp((state.player.x + boss.x) * 0.5, arena.left + 420, arena.right - 420);
  const centerY = clamp((state.player.y + boss.y) * 0.5, arena.top + 270, arena.bottom - 270);
  // Keep the complete numbered set inside the initial expanded boss camera.
  // The player still has to move between bombs, but never has to guess at an
  // off-screen order marker while the timer is running.
  const spreadX = Math.min(400, (arena.right - arena.left) * 0.28);
  const spreadY = Math.min(250, (arena.bottom - arena.top) * 0.27);
  const regionOffset = state.regionId === "glass-dune" ? 0.48 : state.regionId === "abyssal-archive" ? 0.94 : 0;
  const bombs = Array.from({ length: count }, (_, index) => {
    const angle = regionOffset + tier * 0.37 + index * TAU / count;
    const radial = index % 2 === 0 ? 1 : 0.72;
    return {
      id: ++state.nextEntityId,
      order: index + 1,
      x: clamp(centerX + Math.cos(angle) * spreadX * radial, arena.left + padding, arena.right - padding),
      y: clamp(centerY + Math.sin(angle) * spreadY * radial, arena.top + padding, arena.bottom - padding),
      radius: 66,
      state: "priming",
      defused: false,
      exploded: false,
    };
  });
  boss.bombSequenceTier = tier + 1;
  boss.bombSequence = {
    tier: tier + 1,
    phase: "siren",
    count,
    expectedOrder: 1,
    timer: BOSS_BOMB_SIREN_DURATION,
    duration: BOSS_BOMB_SIREN_DURATION,
    progress: 0,
    bombs,
  };
  boss.rageWarning = null;
  boss.siren = {
    active: true,
    tier: tier + 1,
    intensity: 0.72 + tier * 0.14,
    timer: BOSS_BOMB_SIREN_DURATION,
  };
  boss.activePattern = null;
  boss.vx = 0;
  boss.vy = 0;
  state.telegraphs.length = 0;
  state.enemyProjectiles.length = 0;
  state.flash = Math.max(state.flash, 0.58);
  state.shake = Math.max(state.shake, 15);
  emit(state, "bossSiren", {
    tier: tier + 1,
    count,
    duration: BOSS_BOMB_SIREN_DURATION,
    title: "전역 폭발 경보",
    message: `시한폭탄 ${count}개를 숫자 순서대로 해제하세요.`,
  });
}

function detonateBossBomb(state, bomb) {
  if (!bomb || bomb.defused || bomb.exploded) return false;
  bomb.exploded = true;
  bomb.state = "exploded";
  burst(state, bomb.x, bomb.y, "#ff7452", 24, 360, 0.82, 8);
  state.bossBombBursts.push({
    id: bomb.id,
    x: bomb.x,
    y: bomb.y,
    life: 0.72,
    maxLife: 0.72,
    radius: 210,
  });
  state.shockwaves.push({
    type: "bossTimedBomb",
    x: bomb.x,
    y: bomb.y,
    maxRadius: 250,
    life: 0.68,
    maxLife: 0.68,
    color: "#ff674c",
    width: 14,
  });
  return true;
}

function finishBossBombRetaliation(state, sequence) {
  const boss = state.boss;
  for (const bomb of sequence.bombs) {
    if (bomb.defused || bomb.exploded) continue;
    bomb.x = state.player.x;
    bomb.y = state.player.y;
    detonateBossBomb(state, bomb);
  }
  const damage = Math.max(150, state.player.maxHp * (0.32 + sequence.count * 0.018));
  damagePlayer(state, damage, `bossTimedBomb:${sequence.failureReason}`, {
    unavoidable: true,
    critical: true,
    stun: 0.85,
    hitStun: 0.85,
    invulnerability: 1,
  });
  boss.bombArmorTimer = BOSS_BOMB_ARMOR_DURATION;
  boss.bombArmorDuration = BOSS_BOMB_ARMOR_DURATION;
  boss.bombSequence = null;
  boss.siren = null;
  boss.patternCooldown = 1.35;
  state.flash = Math.max(state.flash, 0.88);
  state.shake = Math.max(state.shake, 30);
  emit(state, "bossBombSequenceFailed", {
    reason: sequence.failureReason,
    count: sequence.count,
    remaining: sequence.retaliationCount,
    damage,
    armorDuration: BOSS_BOMB_ARMOR_DURATION,
    bossDamageMultiplier: BOSS_BOMB_ARMOR_DAMAGE_MULTIPLIER,
  });
  return true;
}

function beginBossBombRetaliation(state, reason) {
  const boss = state.boss;
  const sequence = boss.bombSequence;
  if (!sequence) return false;
  const remaining = sequence.bombs.filter((bomb) => !bomb.defused && !bomb.exploded);
  sequence.phase = "retaliation";
  sequence.failureReason = reason;
  sequence.retaliationCount = remaining.length;
  sequence.timer = BOSS_BOMB_RETALIATION_DURATION;
  sequence.duration = BOSS_BOMB_RETALIATION_DURATION;
  sequence.progress = 0;
  remaining.forEach((bomb, index) => {
    bomb.state = "retaliating";
    bomb.launchDelay = index * 0.055;
    bomb.launchProgress = 0;
  });
  state.stats.bossBombFailures += 1;
  boss.siren = null;
  boss.attackState = "bomb-retaliation";
  boss.attackTimer = BOSS_BOMB_RETALIATION_DURATION;
  state.flash = Math.max(state.flash, 0.42);
  state.shake = Math.max(state.shake, 14);
  emit(state, "bossBombRetaliation", {
    reason,
    count: sequence.count,
    remaining: remaining.length,
    duration: BOSS_BOMB_RETALIATION_DURATION,
    slowScale: 1,
  });
  return true;
}

function completeBossBombSequence(state, sequence) {
  const boss = state.boss;
  const duration = 2.4;
  boss.bombSequence = null;
  boss.siren = null;
  boss.bombArmorTimer = 0;
  boss.bombArmorDuration = 0;
  boss.weakness = Math.max(boss.weakness, duration);
  boss.exposureDuration = boss.weakness;
  boss.damageMultiplier = 2;
  boss.patternCooldown = duration + 0.4;
  boss.hitStun = Math.max(boss.hitStun, duration);
  boss.animationState = "stagger";
  boss.animationTimer = duration;
  boss.attackState = "bombs-defused";
  boss.attackTimer = duration;
  state.flash = Math.max(state.flash, 0.68);
  state.shake = Math.max(state.shake, 18);
  burst(state, boss.x, boss.y, "#82ffca", 38, 320, 0.78, 7);
  state.shockwaves.push({
    type: "bossBombDefused",
    x: boss.x,
    y: boss.y,
    maxRadius: 390,
    life: 0.7,
    maxLife: 0.7,
    color: "#72f4c2",
    width: 13,
  });
  addText(state, "폭탄 해제 완료 · 보스 회로 정지", boss.x, boss.y - 104, "#8dffd0", 1.25);
  emit(state, "bossBombSequenceCleared", { tier: sequence.tier, count: sequence.count, duration });
}

function updateBossBombSequence(state, input, dt) {
  const boss = state.boss;
  let sequence = boss.bombSequence;
  if (!sequence
    && !boss.dead
    && !boss.parryWindow
    && boss.transformTimer <= 0
    && boss.bombSequenceTier < BOSS_BOMB_THRESHOLDS.length) {
    const hpRatio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 0;
    const outerTier = OUTER_DEFUSAL[state.regionId];
    const tier = outerTier ?? boss.bombSequenceTier;
    const due = outerTier == null ? hpRatio <= BOSS_BOMB_THRESHOLDS[tier]
      : !boss.bombSequenceTier && hpRatio <= .46 && !boss.activePattern && !boss.rageWarning && !boss.weakness;
    if (due) {
      startBossBombSequence(state, tier);
      sequence = boss.bombSequence;
    }
  }
  if (!sequence) return false;

  if (sequence.phase === "retaliation") {
    sequence.timer = Math.max(0, sequence.timer - dt);
    sequence.progress = clamp(1 - sequence.timer / Math.max(0.001, sequence.duration), 0, 1);
    let flying = 0;
    for (const bomb of sequence.bombs) {
      if (bomb.defused || bomb.exploded) continue;
      flying += 1;
      bomb.launchDelay = Math.max(0, finite(bomb.launchDelay) - dt);
      if (bomb.launchDelay > 0) continue;
      const dx = state.player.x - bomb.x;
      const dy = state.player.y - bomb.y;
      const distance = Math.hypot(dx, dy);
      const tracking = 1 - Math.exp(-dt * BOSS_BOMB_RETALIATION_TRACKING);
      bomb.x += dx * tracking;
      bomb.y += dy * tracking;
      bomb.launchProgress = sequence.progress;
      if (distance <= state.player.radius + bomb.radius * 0.46) detonateBossBomb(state, bomb);
    }
    if (flying === 0 || sequence.timer <= 0) finishBossBombRetaliation(state, sequence);
    return true;
  }

  sequence.timer = Math.max(0, sequence.timer - dt);
  sequence.progress = clamp(1 - sequence.timer / Math.max(0.001, sequence.duration), 0, 1);
  if (boss.siren) boss.siren.timer = sequence.timer;
  if (sequence.phase === "siren") {
    if (sequence.timer <= 0) {
      sequence.phase = "armed";
      const activeDuration = BOSS_BOMB_ACTIVE_DURATIONS[Math.max(0, sequence.tier - 1)]
        ?? BOSS_BOMB_ACTIVE_DURATIONS[0];
      sequence.timer = activeDuration;
      sequence.duration = activeDuration;
      sequence.progress = 0;
      for (const bomb of sequence.bombs) bomb.state = "armed";
      emit(state, "bossBombSequenceArmed", {
        tier: sequence.tier,
        count: sequence.count,
        duration: sequence.duration,
        expectedOrder: 1,
      });
    }
    return true;
  }

  const clickX = finite(input?.bossMechanicClickX, NaN);
  const clickY = finite(input?.bossMechanicClickY, NaN);
  if (Number.isFinite(clickX) && Number.isFinite(clickY)) {
    let clicked = null;
    let closest = Infinity;
    for (const bomb of sequence.bombs) {
      if (bomb.defused || bomb.exploded) continue;
      const distance = Math.hypot(clickX - bomb.x, clickY - bomb.y);
      if (distance <= bomb.radius + 22 && distance < closest) {
        clicked = bomb;
        closest = distance;
      }
    }
    if (clicked) {
      if (clicked.order !== sequence.expectedOrder) {
        beginBossBombRetaliation(state, "wrongOrder");
        return true;
      }
      clicked.defused = true;
      clicked.state = "defused";
      sequence.expectedOrder += 1;
      state.stats.bossBombsDefused += 1;
      burst(state, clicked.x, clicked.y, "#72f4c2", 18, 220, 0.48, 5);
      emit(state, "bossBombDefused", {
        tier: sequence.tier,
        order: clicked.order,
        x: clicked.x,
        y: clicked.y,
        remaining: sequence.count - clicked.order,
        nextOrder: sequence.expectedOrder <= sequence.count ? sequence.expectedOrder : null,
      });
      if (sequence.expectedOrder > sequence.count) {
        completeBossBombSequence(state, sequence);
        return true;
      }
    }
  }
  if (sequence.timer <= 0) beginBossBombRetaliation(state, "timeout");
  return true;
}

// Rage is a separate beat. Its origin and exit stay locked until release.
// Never steal a punish window or stack this volley on another telegraph.
function updateBossRage(state, input, dt) {
  const { boss, player } = state;
  if (!boss.rageWarning) {
    boss.rageBurstCooldown -= dt;
    if (boss.stage < 2 || boss.rageBurstCooldown > 0 || boss.activePattern || boss.dead ||
      boss.weakness > 0 || boss.groggy > 0 || boss.rageAfterPattern === boss.patternIndex) return false;
    boss.rageWarning = planRage(boss, player, activeArena(state));
    boss.attackState = "rageWarning";
    boss.attackTimer = boss.animationTimer = boss.rageWarning.duration;
    boss.animationState = "windup";
    emit(state, "bossRageWarning", { ...boss.rageWarning, stage: boss.stage });
    return true;
  }
  const w = boss.rageWarning;
  if (input?.parryPressed && w.life <= w.parryStart + PARRY_BUFFER && player.stunTimer <= 0) w.queued = true;
  const counter = w.queued && w.life <= w.parryStart + 1e-6;
  const perfect = w.life <= w.perfectStart + 1e-6;
  w.life -= dt;
  if (!counter && w.life > 1e-6) return true;

  boss.rageWarning = null;
  boss.rageVolley++;
  boss.rageAfterPattern = boss.patternIndex;
  boss.rageBurstCooldown = boss.stage === 3 ? 3.1 : 4.7;
  if (counter) {
    const duration = perfect ? 2.1 : 1.15;
    boss.weakness = boss.exposureDuration = duration;
    boss.damageMultiplier = 2;
    boss.patternCooldown = duration + 0.35;
    boss.attackState = "parried";
    boss.animationState = "stagger";
    boss.attackTimer = boss.animationTimer = duration;
    state.stats.rageCounters++;
    state.stats.bossParries++;
    if (perfect) grantPerfectParry(state);
    chargeResonance(state, perfect ? 32 : 18, emit);
    burst(state, boss.x, boss.y, "#81faff", 32, 370, .64, 7);
    state.shake = Math.max(state.shake, perfect ? 18 : 9);
    addText(state, perfect ? "정밀 반격 · 대시 회복" : "분노 차단", player.x, player.y - 82, "#afffff", .95);
    emit(state, "bossRageCounter", { perfect, x: boss.x, y: boss.y, playerX: player.x, playerY: player.y, duration });
  } else {
    const angles = rageAngles(w);
    for (const angle of angles) {
      pushEnemyProjectile(state, w.x, w.y, angle, 310 + boss.stage * 44, 10 + boss.stage * 3, "bossRage", 8, 4.2);
    }
    boss.patternCooldown = .8;
    boss.animationState = boss.attackState = "attack";
    boss.animationTimer = boss.attackTimer = .35;
    state.shake = Math.max(state.shake, 9);
    emit(state, "bossRageBurst", { stage: boss.stage, count: angles.length });
  }
  return true;
}

function grantPerfectParry(state) {
  state.player.dashCooldown = 0;
  state.stats.perfectParries++;
}

function updateBoss(state, dt, input, mechanicDt = dt) {
  const boss = state.boss;
  if (TERMINAL_COMBAT_CONFIGS[state.regionId]) recordTerminalBossHistory(state, dt);
  boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  boss.hitStun = Math.max(0, boss.hitStun - dt);
  boss.recoil = Math.max(0, boss.recoil - dt * 5.5);
  boss.attackTimer = Math.max(0, boss.attackTimer - dt);
  boss.animationTimer = Math.max(0, boss.animationTimer - dt);
  boss.contactCooldown = Math.max(0, boss.contactCooldown - dt);
  boss.orbitHitCooldown = Math.max(0, boss.orbitHitCooldown - dt);
  boss.weakness = Math.max(0, boss.weakness - dt);
  if (!boss.weakness) {
    boss.breach = false;
    boss.helioOpening = null;
    boss.chronoOpening = null;
  }
  boss.groggy = Math.max(0, boss.groggy - dt);
  boss.bombArmorTimer = Math.max(0, boss.bombArmorTimer - dt);
  boss.phaseFlash = Math.max(0, boss.phaseFlash - dt * 0.72);
  if (boss.transformTimer > 0) {
    boss.transformTimer = Math.max(0, boss.transformTimer - dt);
    boss.alertPulseTimer -= dt;
    if (boss.alertPulses > 0 && boss.alertPulseTimer <= 0) {
      boss.alertPulses -= 1;
      boss.alertPulseTimer = 0.48;
      boss.phaseFlash = 1;
      state.flash = Math.max(state.flash, 0.52);
      state.shake = Math.max(state.shake, 16);
      emit(state, "bossStagePulse", { stage: boss.stage, remaining: boss.alertPulses });
    }
  }
  boss.damageMultiplier = (boss.groggy > 0
    ? boss.groggyMultiplier
    : boss.weakness > 0 ? 2 : 1) * (boss.bombArmorTimer > 0 ? boss.bombArmorDamageMultiplier : 1);
  const bombMechanicActive = !TERMINAL_COMBAT_CONFIGS[state.regionId] && updateBossBombSequence(state, input, mechanicDt);
  if (bombMechanicActive) {
    boss.vx = 0;
    boss.vy = 0;
    boss.angle = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
    boss.animationState = boss.bombSequence?.phase === "siren" ? "windup" : "attack";
    boss.attackState = boss.bombSequence?.phase === "siren" ? "bomb-siren" : "timed-bombs";
    boss.moveBlend += (0 - boss.moveBlend) * (1 - Math.exp(-dt * 8));
    return;
  }
  // A staggered or transforming core cannot ram. Allow a short disengage
  // after its attack resumes. Authored charge damage is handled separately.
  if (boss.weakness > 0 || boss.groggy > 0 || boss.transformTimer > 0 || boss.parryWindow) {
    boss.contactCooldown = Math.max(boss.contactCooldown, CONTACT_GRACE);
  }
  const charging = (boss.activePattern?.type === "charge" || boss.activePattern?.type === "multiCharge")
    && boss.activePattern?.phase === "active";
  const warning = boss.activePattern?.phase === "warning" || (boss.activePattern?.lockOrigin && !charging) || boss.rageWarning;
  if (!charging && !warning && !boss.activePattern?.terminal && boss.weakness <= 0 && boss.transformTimer <= 0) {
    const arena = activeArena(state);
    const desiredX = (state.expedition ? WORLD_WIDTH : GAME_WIDTH) * 0.76
      + Math.sin(state.phaseTime * 0.43) * (state.expedition ? 190 : 125);
    const desiredY = (state.expedition ? WORLD_HEIGHT : GAME_HEIGHT) * 0.5
      + Math.sin(state.phaseTime * 0.71) * (state.expedition ? 265 : 190);
    boss.vx = (desiredX - boss.x) * 0.65;
    boss.vy = (desiredY - boss.y) * 0.65;
    boss.x = clamp(boss.x + boss.vx * dt, arena.left + boss.radius, arena.right - boss.radius);
    boss.y = clamp(boss.y + boss.vy * dt, arena.top + boss.radius, arena.bottom - boss.radius);
  } else if (warning || boss.weakness > 0) {
    boss.vx = 0;
    boss.vy = 0;
  }
  boss.angle = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
  if (!charging
    && Math.hypot(state.player.x - boss.x, state.player.y - boss.y) <= state.player.radius + boss.radius
    && boss.contactCooldown <= 0) {
    const direction = normalize(state.player.x - boss.x, state.player.y - boss.y, Math.cos(boss.angle), Math.sin(boss.angle));
    const swordEquipped = state.player.mainWeaponId === "beam-sword";
    const separation = boss.radius + state.player.radius + 10;
    if (!swordEquipped && state.resonance.dodgeWindow > 0 && state.player.invulnerability > 0) {
      // A short dash cannot traverse the full boss diameter. Catch the
      // edge on a perfect dodge, then give the player time to disengage.
      perfectDodge(state, emit, addText);
      state.player.x = boss.x + direction.x * separation;
      state.player.y = boss.y + direction.y * separation;
      state.player.dashTimer = 0;
      clampPlayerToFloor(state.player, state.expedition);
      boss.contactCooldown = .55;
    } else if (swordEquipped) {
      state.player.x = boss.x + direction.x * separation;
      state.player.y = boss.y + direction.y * separation;
      state.player.vx = direction.x * 74;
      state.player.vy = direction.y * 74;
      clampPlayerToFloor(state.player, state.expedition);
      boss.contactCooldown = BOSS_CONTACT_COOLDOWN;
      emit(state, "bossContactGuarded", { damage: 0, cooldown: BOSS_CONTACT_COOLDOWN, meleeGuard: true });
    } else {
      const contactDamage = Math.max(150, state.player.maxHp * 0.44);
      const contactStun = BOSS_CONTACT_STUN;
      if (damagePlayer(state, contactDamage, "bossContact", {
        critical: true,
        stun: contactStun,
        invulnerability: 0.92,
        hitStun: contactStun,
      })) {
        state.player.x = boss.x + direction.x * separation;
        state.player.y = boss.y + direction.y * separation;
        state.player.vx = direction.x * 150;
        state.player.vy = direction.y * 150;
        clampPlayerToFloor(state.player, state.expedition);
        boss.contactCooldown = BOSS_CONTACT_COOLDOWN;
        state.shake = Math.max(state.shake, 22);
        emit(state, "bossContactHit", { damage: contactDamage, stun: contactStun, cooldown: BOSS_CONTACT_COOLDOWN, meleeGuard: false });
      }
    }
  }
  if (boss.transformTimer <= 0) {
    const previous = boss.weakness;
    if (input?.parryPressed && boss.activePattern?.helio) pressHelioParry(state);
    if (input?.parryPressed && boss.activePattern?.chrono) pressChronoParry(state);
    if (!updateBossRage(state, input, dt)) updateBossPattern(state, dt);
    if (boss.weakness > previous) {
      boss.exposureDuration = boss.weakness;
      boss.damageMultiplier = (boss.groggy > 0 ? boss.groggyMultiplier : 2)
        * (boss.bombArmorTimer > 0 ? boss.bombArmorDamageMultiplier : 1);
    }
  }
  const speed = Math.hypot(boss.vx, boss.vy);
  boss.moveBlend += (Math.min(1, speed / 520) - boss.moveBlend) * (1 - Math.exp(-dt * 8));
  if (boss.dead) boss.animationState = "death";
  else if (boss.transformTimer > 0) boss.animationState = "transform";
  else if (boss.groggy > 0) boss.animationState = "stagger";
  else if (boss.hitStun > 0 && boss.animationState !== "attack") boss.animationState = "hit";
  else if (boss.animationTimer <= 0) boss.animationState = boss.moveBlend > 0.08 ? "move" : "idle";
  if (boss.attackTimer <= 0 && boss.transformTimer <= 0) boss.attackState = "idle";
}

function updateEffects(state, dt) {
  state.shake = Math.max(0, state.shake - dt * 28);
  state.flash = Math.max(0, state.flash - dt * 2.4);
  if (state.particles.length > 0) {
    const particleDamping = Math.pow(0.04, dt);
    for (const particle of state.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= particleDamping;
      particle.vy *= particleDamping;
    }
    compact(state.particles, keepPositiveLife);
  }
  for (const text of state.texts) {
    text.life -= dt;
    text.y += text.vy * dt;
  }
  compact(state.texts, keepPositiveLife);
  for (const chain of state.chains) {
    chain.life -= dt;
    chain.alpha = clamp(chain.life / Math.max(0.001, chain.maxLife), 0, 1);
  }
  compact(state.chains, keepPositiveLife);
  for (const shockwave of state.shockwaves) shockwave.life -= dt;
  compact(state.shockwaves, keepPositiveLife);
  for (const burstFx of state.bossBombBursts) burstFx.life -= dt;
  compact(state.bossBombBursts, keepPositiveLife);
  for (const swordEffect of state.swordEffects) swordEffect.life -= dt;
  compact(state.swordEffects, keepPositiveLife);
  for (const portal of state.spawnPortals) portal.life -= dt;
  compact(state.spawnPortals, keepPositiveLife);
  for (const telegraph of state.telegraphs) {
    if (telegraph !== state.boss.activePattern) telegraph.life = finite(telegraph.life) - dt;
  }
  let write = 0;
  for (let read = 0; read < state.telegraphs.length; read += 1) {
    const telegraph = state.telegraphs[read];
    if (telegraph === state.boss.activePattern || telegraph.life > 0) state.telegraphs[write++] = telegraph;
  }
  state.telegraphs.length = write;
}

export function stepSwarm(state, input, dt) {
  if (!state || state.status !== "running") return state;
  const delta = clamp(finite(dt, 0), 0, 0.05);
  if (delta <= 0) return state;
  if (state.levelupPending) return state;
  if (state.expedition?.awaitingBossEntry) return state;

  if (state.phase === "swarm" && state.expedition?.entryEngagedAt === null && hasMeaningfulExpeditionInput(input)) {
    state.expedition.entryEngagedAt = state.time;
  }

  const parryTimeScale = state.phase === "boss" ? updateBossParryWindow(state, input, delta) : 1;
  const bombPhase = state.phase === "boss" ? state.boss?.bombSequence?.phase : null;
  const bombTimeScale = bombPhase === "siren" || bombPhase === "armed" ? BOSS_BOMB_SLOW_SCALE : 1;
  const timeScale = Math.min(parryTimeScale, bombTimeScale);
  const worldDelta = delta * timeScale;

  state.time = Math.min(state.duration, state.time + worldDelta);
  state.timeLeft = Math.max(0, state.duration - state.time);
  state.phaseTime += worldDelta;
  if (state.time >= state.duration) {
    state.phase = "defeat";
    state.status = "defeat";
    state.player.dead = true;
    state.stats.defeatSource = "timeout";
    emit(state, "loss", { reason: "timeout", kills: state.stats.kills });
    return state;
  }

  const terrainPlayerX = state.player.x, terrainPlayerY = state.player.y;
  updatePlayer(state, input, worldDelta);
  if (state.expedition?.mission && state.phase === 'swarm' && !midBossActive(state)) {
    const mission = state.expedition.mission;
    stepTerminalObjective(state, worldDelta, (amount, source) => damagePlayer(state, amount, source));
    if (state.player.dead) return state;
    for (const event of mission.signals) resolveMissionSignal(state,event);
    mission.signals.length = 0;
    for (const text of mission.milestones.splice(0)) {
      gainXp(state, state.player.nextXp * 2.2);
      emit(state, 'objectiveCheckpoint', { text });
      addText(state, text, state.player.x, state.player.y - 85, '#8ef3de', 1.2);
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.player.maxHp * .08);
    }
    if (mission.failed) {
      state.stats.defeatSource = 'ark-destroyed';
      state.status = 'defeat'; state.phase = 'defeat';
      emit(state, 'loss', { reason: 'ark-destroyed', kills: state.stats.kills });
      return state;
    }
  }
  updateExpedition(state, input, worldDelta);
  updateManualAbilities(state, input, worldDelta);
  constrainTerrainActor(state, state.player, terrainPlayerX, terrainPlayerY);
  updateOverdrive(state, worldDelta);
  // Center the support blast on the real landing point after obstacles
  // constrain movement. A held dash cannot replay a spent pulse.
  if (state.resonance.pulsePending && state.player.dashTimer <= 0) {
    releaseYunaPulse(state, damageArea, emit, addText);
  }
  updateAutoWeapons(state, worldDelta);
  updateAllies(state, worldDelta);

  if (state.phase === "swarm") {
    updateEnemies(state, worldDelta);
    resolveExpeditionEnemySeparation(state);
    if (hasRegionalTerrain(state)) for (const enemy of state.enemies) constrainTerrainActor(state, enemy);
    updateOrbitWeapon(state, worldDelta);
    updateSupportSkills(state, worldDelta);
    updateProjectiles(state, worldDelta);
    updateEnemyProjectiles(state, worldDelta);
    stepTerrainInteractions(state, worldDelta, damageEnemy, emit);
    updatePickups(state, worldDelta);
    updateHealingKits(state, worldDelta);
    updateSwarmSpawning(state, worldDelta);
    if (hasRegionalTerrain(state)) {
      for (const enemy of state.enemies) constrainTerrainActor(state, enemy);
      for (const pickup of state.pickups) constrainTerrainActor(state, pickup);
      for (const kit of state.healthKits) constrainTerrainActor(state, kit);
    }
  } else if (state.phase === "boss") {
    updateBoss(state, worldDelta, input, delta);
    updateOrbitWeapon(state, worldDelta);
    updateSupportSkills(state, worldDelta);
    updateProjectiles(state, worldDelta);
    updateEnemyProjectiles(state, worldDelta);
  }

  syncAegisWardGeometry(state);
  updateLevelFlow(state);
  updateEffects(state, worldDelta);
  return state;
}

export function drainSwarmEvents(state) {
  if (!state?.events) return [];
  const events = state.events.slice();
  state.events.length = 0;
  return events;
}

function normalizeExpeditionMinimapPoint(x, y) {
  return {
    x: clamp(finite(x) / EXPEDITION_WORLD_WIDTH, 0, 1),
    y: clamp(finite(y, EXPEDITION_WORLD_HEIGHT * 0.5) / EXPEDITION_WORLD_HEIGHT, 0, 1),
  };
}

function buildExpeditionMinimap(state) {
  let liveEnemyCount = 0;
  for (let index = 0; index < state.enemies.length; index += 1) {
    const enemy = state.enemies[index];
    if (!enemy.dead && finite(enemy.spawnDelay) <= 0) liveEnemyCount += 1;
  }

  const sampleCount = Math.min(MINIMAP_ENEMY_SAMPLE_CAP, liveEnemyCount);
  const enemies = [];
  let liveIndex = 0;
  let sampleIndex = 0;
  let nextSample = sampleCount > 0 ? 0 : -1;
  for (let index = 0; index < state.enemies.length && sampleIndex < sampleCount; index += 1) {
    const enemy = state.enemies[index];
    if (enemy.dead || finite(enemy.spawnDelay) > 0) continue;
    if (liveIndex === nextSample) {
      const point = normalizeExpeditionMinimapPoint(enemy.x, enemy.y);
      enemies.push({ id: enemy.id, type: enemy.type, x: point.x, y: point.y, elite: Boolean(enemy.elite) });
      sampleIndex += 1;
      nextSample = sampleIndex < sampleCount
        ? Math.floor(sampleIndex * liveEnemyCount / sampleCount)
        : -1;
    }
    liveIndex += 1;
  }

  let activeGateCount = 0;
  for (const portal of state.spawnPortals) {
    if (portal.type === "spawnGate" && portal.active !== false && finite(portal.life) > 0) activeGateCount += 1;
  }
  // Prefer the newest materializing portals when more than eight overlap at
  // extreme deployment rates. The payload remains deterministic and bounded.
  const gates = [];
  for (let index = state.spawnPortals.length - 1; index >= 0 && gates.length < MINIMAP_GATE_SAMPLE_CAP; index -= 1) {
    const portal = state.spawnPortals[index];
    if (portal.type !== "spawnGate" || portal.active === false || finite(portal.life) <= 0) continue;
    const point = normalizeExpeditionMinimapPoint(portal.x, portal.y);
    const maxLife = Math.max(0.001, finite(portal.maxLife, portal.life));
    gates.push({
      id: portal.id,
      gateId: portal.gateId,
      x: point.x,
      y: point.y,
      active: true,
      materializing: true,
      progress: clamp(1 - portal.life / maxLife, 0, 1),
    });
  }
  gates.reverse();

  const player = state.phase === "boss"
    ? { x: 1, y: 0.5 }
    : normalizeExpeditionMinimapPoint(state.player.x, state.player.y);
  return {
    mode: "arena",
    mapId: state.regionId,
    structures: hasRegionalTerrain(state) ? activeTerrainSites(state).map(({ id, x, y, radius, maxHp }) => ({ id, x, y, radius, breakable: maxHp > 0 })) : [],
    worldWidth: EXPEDITION_WORLD_WIDTH,
    worldHeight: EXPEDITION_WORLD_HEIGHT,
    playableInset: EXPEDITION_ARENA.left,
    repairs: state.player.hp < state.player.maxHp * .7
      ? state.healthKits.filter(kit => !kit.dead)
        .map(kit => ({ id: kit.id, ...normalizeExpeditionMinimapPoint(kit.x, kit.y),
          distance: Math.hypot(kit.x - state.player.x, kit.y - state.player.y) }))
        .sort((a, b) => a.distance - b.distance).slice(0, 3)
      : [],
    player,
    enemies,
    gates,
    liveEnemyCount,
    activeGateCount,
    sampleCap: MINIMAP_ENEMY_SAMPLE_CAP,
    gateSampleCap: MINIMAP_GATE_SAMPLE_CAP,
  };
}

export function getSwarmHud(state) {
  ensureManualAbilityBanks(state);
  const player = state.player;
  const remaining = Math.max(0, state.enemyBudget - state.killedEnemies);
  const cooldownMax = (skill, current, stored) => (current > 0 && stored > 0 ? stored : supportCooldownDuration(state, skill));
  const chainMax = cooldownMax("chain", state.support.chainCooldown, state.support.chainCooldownMax);
  const novaMax = cooldownMax("nova", state.support.novaCooldown, state.support.novaCooldownMax);
  const airstrikeMax = cooldownMax("airstrike", state.support.airstrikeCooldown, state.support.airstrikeCooldownMax);
  const omegaLaserMax = cooldownMax("omegaLaser", state.support.omegaLaserCooldown, state.support.omegaLaserCooldownMax);
  const manualHud = (ability) => {
    const definition = manualAbilityDefinition(state, ability);
    const entry = state.manualAbilities[ability];
    const unlock = getCharacterAbilityUnlockState(state.characterSkillRanks, player.characterId, ability);
    const maxCooldown = entry.cooldown > 0 ? entry.maxCooldown : manualAbilityCooldownDuration(state, ability);
    return {
      id: definition.id,
      name: definition.name,
      nameKo: definition.nameKo,
      rank: unlock.unlocked ? 1 : 0,
      upgradeRank: unlock.grade,
      base: true,
      cooldown: Math.max(0, entry.cooldown) - Math.min(noxChargeTime(state), Math.max(0, entry.cooldown) / 2),
      maxCooldown,
      cooldownMax: maxCooldown,
      ready: unlock.unlocked && entry.cooldown <= 0.05,
      available: manualAbilityAvailable(state, ability),
      maxRank: 3,
      manual: true,
      ultimate: definition.key === "R",
      amplified: definition.id === "tidalTow" && unlock.unlocked && entry.cooldown <= 0
        && sonarTarget(state, activeArena(state)).amplified,
      key: definition.key,
      locked: !unlock.unlocked,
      requiredGrade: unlock.requiredGrade,
      characterGrade: unlock.grade,
    };
  };
  return {
    regionId: state.regionId,
    chapterId: state.chapterId,
    phase: state.phase,
    status: state.status,
    time: state.time,
    timeLeft: state.timeLeft,
    remaining: state.timeLeft,
    phaseTime: state.phaseTime,
    expedition: state.expedition ? {
      distance: state.expedition.distance,
      routeLength: state.expedition.routeLength,
      progress: state.expedition.progress,
      checkpoint: state.expedition.checkpointIndex,
      objective: state.expedition.objective,
      mission: getTerminalHud(state),
      reachedGate: state.expedition.reachedGate,
      clearTransition: state.expedition.clearTransition
        ? { ...state.expedition.clearTransition }
        : null,
      awaitingBossEntry: state.expedition.awaitingBossEntry,
      autoBossEntry: state.expedition.autoBossEntry,
      bossEntryConfirmed: state.expedition.bossEntryConfirmed,
      bossRoom: state.expedition.bossRoom,
      minimap: buildExpeditionMinimap(state),
      traces: state.expedition.traces.map((trace) => ({
        id: trace.id,
        kind: trace.kind,
        distance: trace.distance,
        ...normalizeExpeditionMinimapPoint(trace.x, trace.y),
        triggered: trace.triggered,
      })),
      midBoss: state.expedition.midBoss ? {
        id: state.expedition.midBoss.definition.id,
        name: state.expedition.midBoss.definition.name,
        koreanName: state.expedition.midBoss.definition.koreanName,
        spawned: state.expedition.midBoss.spawned,
        defeated: state.expedition.midBoss.defeated,
        enemyId: state.expedition.midBoss.enemyId,
      } : null,
    } : null,
    field: fieldReadout(state),
    enemiesRemaining: remaining,
    remainingEnemies: remaining,
    totalEnemies: state.enemyBudget,
    enemyBudget: state.enemyBudget,
    swarmProgress: state.enemyBudget > 0
      ? clamp(state.killedEnemies / state.enemyBudget, 0, 1)
      : 1,
    spawnedEnemies: state.spawnedEnemies,
    liveEnemies: state.enemies.length,
    enemyPressureCap: getEnemyPressureCap(state),
    surge: {
      warning: state.surgeWarning ? { ...state.surgeWarning } : null,
      active: state.activeSurge ? { ...state.activeSurge } : null,
      nextWave: state.surgeIndex < SURGE_WAVES.length ? state.surgeIndex + 1 : null,
    },
    openingProtection: getOpeningProtection(state),
    resonance: resonanceHud(state),
    relay: { ...state.relay },
    kills: state.stats.kills,
    level: player.level,
    xp: player.xp,
    nextXp: player.nextXp,
    player: {
      characterId: player.characterId,
      characterName: player.name,
      reserveCharacterId: player.reserveCharacterId,
      tagCooldown: player.tagCooldown,
      tagCooldownMax: player.tagCooldownMax,
      tagReady: Boolean(player.reserveCharacterId) && !player.dead && player.stunTimer <= 0 && player.tagCooldown <= 0,
      mainWeaponId: player.mainWeaponId,
      yunaEcho: player.yunaEcho,
      yunaEchoMax: player.yunaEchoMax,
      yunaShield: player.yunaShield,
      yunaShieldTimer: player.yunaShieldTimer,
      hp: player.hp,
      maxHp: player.maxHp,
      shield: player.shield,
      shieldMax: player.shieldMax,
      aegisWardShield: player.aegisWardShield,
      aegisWardShieldMax: player.aegisWardShieldMax,
      aegisWardTimer: player.aegisWardTimer,
      aegisWardDuration: player.aegisWardDuration,
      aegisWardDamageReduction: player.aegisWardDamageReduction,
      statusImmune: player.aegisWardTimer > 0,
      dashCooldown: resonanceCooldown(state.resonance, "vesper", player.dashCooldown),
      dashMax: player.dashMax,
      dashInvulnerability: player.dashInvulnerability + state.build.skills.dash * 0.05,
      invulnerability: player.invulnerability,
      stunned: player.stunTimer > 0,
      stunTimer: player.stunTimer,
      stunDuration: player.stunDuration,
      animationState: player.animationState,
      attackState: player.attackState,
      attackTimer: player.attackTimer,
      recoil: player.recoil,
      overdriveTier: player.overdriveTier,
      overdriveDamage: player.overdriveDamage,
      overdriveHaste: player.overdriveHaste,
    },
    boss: state.boss.active ? {
      name: state.boss.name,
      hp: state.boss.hp,
      maxHp: state.boss.maxHp,
      stage: state.boss.stage,
      pattern: state.boss.activePattern?.type ?? null,
      cue: bossCue(state.boss, player),
      relayCharges: state.boss.relayCharges,
      arkCharges: state.boss.arkCharges,
      arkRoute: state.boss.arkRoute,
      terminalAdvice: state.boss.activePattern?.terminal ? state.boss.activePattern.advice : null,
      weakness: state.boss.weakness,
      groggy: state.boss.groggy,
      groggyDuration: state.boss.groggyDuration,
      groggyMultiplier: state.boss.groggyMultiplier,
      damageMultiplier: state.boss.damageMultiplier,
      bombArmor: {
        active: state.boss.bombArmorTimer > 0,
        timer: state.boss.bombArmorTimer,
        duration: state.boss.bombArmorDuration,
        damageMultiplier: state.boss.bombArmorDamageMultiplier,
      },
      enrage: state.boss.enrage,
      transforming: state.boss.transformTimer > 0,
      transformTimer: state.boss.transformTimer,
      animationState: state.boss.animationState,
      attackState: state.boss.attackState,
      attackTimer: state.boss.attackTimer,
      telegraphGeometry: state.boss.activePattern?.geometry ?? null,
      parry: state.boss.parryWindow ? { ...state.boss.parryWindow } : null,
      siren: state.boss.siren ? { ...state.boss.siren } : null,
      bombSequence: state.boss.bombSequence ? {
        tier: state.boss.bombSequence.tier,
        phase: state.boss.bombSequence.phase,
        count: state.boss.bombSequence.count,
        expectedOrder: state.boss.bombSequence.expectedOrder,
        timer: state.boss.bombSequence.timer,
        duration: state.boss.bombSequence.duration,
        progress: state.boss.bombSequence.progress,
        failureReason: state.boss.bombSequence.failureReason ?? null,
        retaliationCount: state.boss.bombSequence.retaliationCount ?? 0,
        bombs: state.boss.bombSequence.bombs.map((bomb) => ({
          id: bomb.id,
          order: bomb.order,
          state: bomb.state,
          defused: bomb.defused,
          exploded: bomb.exploded,
        })),
      } : null,
    } : null,
    rewards: {
      pending: state.levelupPending,
      options: state.rewardOptions.map((option) => ({ ...option })),
      queuedLevels: state.levelFlow.queuedLevels,
      batchLevels: state.levelFlow.batchLevels,
      nextOfferIn: Math.max(0, state.levelFlow.nextOfferAt - state.time),
      combatInterval: state.levelFlow.combatInterval,
    },
    build: {
      weapons: { ...state.build.weapons },
      skills: { ...state.build.skills },
      allies: { ...state.build.allies },
    },
    abilities: {
      chain: { rank: state.build.skills.chain, cooldown: Math.max(0, state.support.chainCooldown), maxCooldown: chainMax, cooldownMax: chainMax, maxRank: 3 },
      nova: { rank: state.build.skills.nova, cooldown: Math.max(0, state.support.novaCooldown), maxCooldown: novaMax, cooldownMax: novaMax, maxRank: 3 },
      airstrike: { rank: state.build.skills.airstrike, cooldown: Math.max(0, state.support.airstrikeCooldown), maxCooldown: airstrikeMax, cooldownMax: airstrikeMax, maxRank: 3 },
      omegaLaser: { rank: state.build.skills.omegaLaser, cooldown: Math.max(0, state.support.omegaLaserCooldown), maxCooldown: omegaLaserMax, cooldownMax: omegaLaserMax, maxRank: 3 },
      empPulse: manualHud("empPulse"),
      aegisWard: manualHud("aegisWard"),
      stratosRun: manualHud("stratosRun"),
      helixTempest: manualHud("helixTempest"),
    },
    stats: { ...state.stats, activeAbilityCasts: { ...state.stats.activeAbilityCasts } },
  };
}
