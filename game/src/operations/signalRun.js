// Numeric encounter IDs cross the existing Phaser launch boundary. Only a
// known contract in its own arena can replace the regular campaign rules.
export const SIGNAL_ROUTES = Object.freeze([
  { regionId: "wrong-engine-core", enemies: 36, bossHp: 120000, pressure: 1, perk: "재생 보호막 +65" },
  { regionId: "glass-dune", enemies: 48, bossHp: 196000, pressure: 1.45, perk: "공격력 +18%" },
  { regionId: "neon-foundry", enemies: 48, bossHp: 180000, pressure: 1.3, perk: "매초 체력 2 회복" },
  { regionId: "storm-spire", enemies: 70, bossHp: 280000, pressure: 1.9, perk: "자동 연쇄 번개 2단계" },
  { regionId: "abyssal-archive", enemies: 64, bossHp: 236000, pressure: 1.6, perk: "대시 무적 +0.25초" },
  { regionId: "gene-vault", enemies: 90, bossHp: 370000, pressure: 2.35, perk: "자동 충격파 3단계" },
].map((route, i) => Object.freeze({
  ...route, id: i + 1, stage: Math.floor(i / 2) + 1,
  hard: i % 2 === 1, multiplier: i % 2 === 1 ? 1.6 : 1, signals: i % 2 + 1, maxHpFlat: i % 2 ? 0 : 50,
})));

export const SIGNAL_TEAMS = Object.freeze([
  { party: ["aegis", "mika"], role: "펄스 소총 · 광역 제압" },
  { party: ["vesper", "nox"], role: "저격 · 표식 처형" },
  { party: ["aegis", "nox"], role: "빔 소드 · 근접 돌파", sword: true },
  { party: ["mika", "vesper"], role: "연쇄 굴절 · 기동 사격" },
  { party: ["yuna", "aegis"], role: "공명 작살총 · 구조 지원" },
  { party: ["nox", "yuna"], role: "모노와이어 · 구조 지원" },
].map(team => Object.freeze({ ...team, party: Object.freeze(team.party) })));

export const DEFAULT_SIGNAL_TEAM = SIGNAL_TEAMS.findIndex(team => team.party[0] === "yuna");

export function createSignalLaunch(history, hard, teamIndex = DEFAULT_SIGNAL_TEAM) {
  const route = SIGNAL_ROUTES[history.length * 2 + Number(hard)];
  const team = SIGNAL_TEAMS[teamIndex];
  if (!route || !team || history.some((leg, i) => !leg.won || leg.route.stage !== i + 1)) return null;
  const path = [...history.map(leg => leg.route), route];
  // Each bit carries one chosen perk through the numeric launch API. The
  // normal field build is intentionally local to a single interception.
  const signalPath = path.reduce((mask, leg) => mask | (1 << (leg.id - 1)), 0);
  return {
    regionId: route.regionId,
    characterId: team.party[0],
    partyCharacterIds: team.party,
    mainWeaponId: team.sword ? "beam-sword" : "pulse-rifle",
    mikaUnlocked: team.party.includes("mika"),
    vesperUnlocked: team.party.includes("vesper"),
    noxUnlocked: team.party.includes("nox"),
    yunaUnlocked: team.party.includes("yuna"),
    characterSkillRanks: { aegis: 3, mika: 3, vesper: 3, nox: 3, yuna: 3 },
    combatBonuses: {
      signalContract: route.id, signalStage: route.stage, signalPath,
      damageMultiplier: signalPath & 2 ? 1.18 : 1,
      xpGainMultiplier: 1.35, moveSpeedMultiplier: 1.12, maxHpFlat: route.maxHpFlat,
    },
  };
}

export function configureSignalEncounter(state, bonuses) {
  const id = bonuses?.signalContract;
  const route = Number.isInteger(id) && SIGNAL_ROUTES[id - 1];
  if (!route || !state.expedition || state.regionId !== route.regionId) return;
  state.signalRun = id;
  state.enemyBudget = route.enemies;
  state.difficultyScalar = route.pressure;
  state.expedition.traces = [];
  state.expedition.midBoss = null;
  state.boss.hp = state.boss.maxHp = route.bossHp;
  // Short encounters retain each region's signature attacks. The three
  // campaign bomb intermissions would otherwise dominate their duration.
  state.boss.bombSequenceTier = 3;
  const path = bonuses.signalPath;
  if (path & 1) state.player.shield = state.player.shieldMax = 65;
  if (path & 4) state.player.regen += 2;
  if (path & 8) state.build.skills.chain = 2;
  if (path & 16) state.player.dashInvulnerability += 0.25;
  if (path & 32) state.build.skills.nova = 3;
}

function nonNegative(value) {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function sanitizeEchoRecord(value) {
  const clears = Number.isSafeInteger(value?.clears) && value.clears > 0 ? value.clears : 0;
  return {
    bestScore: Math.floor(nonNegative(value?.bestScore)),
    bestTime: nonNegative(value?.bestTime),
    clears,
    endingMask: clears && Number.isSafeInteger(value?.endingMask) && value.endingMask >= 0 && value.endingMask <= 7 ? value.endingMask : 0,
  };
}

export function resolveSignalLeg(launch, result) {
  const route = SIGNAL_ROUTES[launch?.combatBonuses?.signalContract - 1];
  if (!route || result?.regionId !== route.regionId || !["victory", "defeat"].includes(result.status)) return null;
  const won = result.status === "victory";
  const time = nonNegative(result.time);
  const kills = Math.min(route.enemies, Math.floor(nonNegative(result.kills)));
  const health = Math.min(1, nonNegative(result.player?.hp) / Math.max(1, nonNegative(result.player?.maxHp)));
  const timeBonus = Math.round(Math.max(0, 120 - time) * 30);
  const score = Math.round((kills * 20 + (won ? 10000 + timeBonus + health * 2000 : 0)) * route.multiplier);
  return { route, won, time, kills, score, signals: won ? route.signals : 0 };
}

const endingFor = signals => signals === 6 ? 2 : signals === 5 ? 1 : 0;

// Predict reachable transmissions before deploying. Three and four signals
// share one recording and should never count as two missing endings.
export function forecastSignals(history, route, endingMask = 0) {
  if (!route || route.stage !== history.length + 1 || history.some(leg => !leg.won)) return null;
  const collected = history.reduce((total, leg) => total + leg.signals, route.signals);
  const remaining = 3 - route.stage;
  const min = collected + remaining;
  const max = collected + 2 * remaining;
  const endings = new Set();
  for (let signals = min; signals <= max; signals++) endings.add(endingFor(signals));
  return { min, max, missing: [...endings].filter(index => !(endingMask & (1 << index))).length };
}

export function summarizeSignals(history) {
  const sum = key => history.reduce((total, leg) => total + leg[key], 0);
  const signals = sum("signals");
  const success = history.length === 3 && history.every((leg, i) => leg.won && leg.route.stage === i + 1);
  return {
    signals, success, defeated: history.some(leg => !leg.won),
    score: sum("score"), time: sum("time"), kills: sum("kills"),
    ending: success ? endingFor(signals) : null,
  };
}

export function recordSignals(previous, history) {
  const summary = summarizeSignals(history);
  const record = sanitizeEchoRecord(previous);
  if (!summary.success) return record;
  return {
    bestScore: Math.max(summary.score, record.bestScore),
    bestTime: record.bestTime ? Math.min(summary.time, record.bestTime) : summary.time,
    clears: record.clears + 1,
    endingMask: record.endingMask | (1 << summary.ending),
  };
}
