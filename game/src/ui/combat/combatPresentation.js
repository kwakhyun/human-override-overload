import { BASE_NPCS, getRegion } from "../../game/content/campaign.js";
import { TERMINAL_COMBAT_BEATS } from '../../game/content/terminalNarrative.js';
import { TERMINAL_PATTERN_LABELS } from '../../swarm/terminalBossPatterns.js';

export const BOSS_NAME_KO = Object.freeze({
  'HELIO JUDGE': '헬리오스 심판관',
  'CHRONO LEVIATHAN': '크로노 레비아탄',
  'NULL SOVEREIGN': '널 소버린',
  "THE WRONG ENGINE": "오답 엔진 · THE WRONG ENGINE",
  "WRONG ENGINE CORE": "오답 엔진 핵심부 · WRONG ENGINE CORE",
  "MIRROR TYRANT": "거울 폭군 · MIRROR TYRANT",
  "DROWNED ORACLE": "침몰한 예언자 · DROWNED ORACLE",
  "FORGE COLOSSUS": "용광로 거신 · FORGE COLOSSUS",
  "TEMPEST WYRM": "폭풍룡 · TEMPEST WYRM",
  "PALE ARCHON": "창백한 집정관 · PALE ARCHON",
  "SOVEREIGN CORE": "소버린 추론핵 · SOVEREIGN CORE",
});

export function missionDebrief(mission) {
  if (!mission?.complete) return "";
  if (mission.kind === "relays") return `중계기 ${mission.captured}/3 · 반격 충전 ${mission.relayCharges}/3`;
  if (mission.kind === "escort" && mission.ark) {
    const hull = Math.ceil(100 * mission.ark.hp / mission.ark.maxHp);
    return `${mission.routeLabel} · 선체 ${hull}% · 요격 ${mission.intercepts}회`;
  }
  if (mission.kind === "keys") return `인증 키 ${mission.deposited}/3 · 역류 차단 ${mission.counters}/4`;
  return "";
}

export function finalSyncHint(mission, lastHit) {
  if (mission?.kind !== "keys" || !mission.channeling || mission.complete || lastHit === "timeout") return "";
  const time = Math.max(1, Math.ceil(16 - mission.channel));
  const status = `최종 접속까지 ${time}초 남음 · 역류 차단 ${mission.counters}/4. `;
  return status + (lastHit === "sniper"
    ? "차단 뒤에도 저격탄이 날아옵니다. 접속 원 안에서 옆으로 움직이세요."
    : "방벽을 아껴 두세요. 청록 원이 작아질 때 들어가면 정밀 차단으로 주변 적의 사격을 멈춥니다.");
}

export function mixedRegionName(region) {
  if (!region) return "작전 구역";
  const korean = region.koreanName || region.name || "작전 구역";
  return region.name && region.name !== korean ? `${korean} · ${region.name}` : korean;
}

const SPEAKER_NAME_KO = Object.freeze({
  NOX: "녹스",
  YUNA: "유나",
  AEGIS: "이지스",
  MIKA: "미카",
  VESPER: "베스퍼",
  OPERATOR: "레아",
  HANA: "하나",
  ILYA: "일리야",
  LARK: "세라",
  RHEA: "레아",
  ROOK: "루크",
  NYX: "닉스",
  MOSS: "모스",
  ...BOSS_NAME_KO,
});

const OBJECTIVE_NAME_KO = Object.freeze({
  "ELIMINATE CURRENT WAVE": "남은 적 처치",
  "ADVANCE TO THE ENGINE": "오답 엔진으로 전진",
  "CROSS THE GLASS DUNE": "유리 사구 횡단",
  "DESCEND INTO THE ARCHIVE": "심해 기록고 진입",
  "SHUT DOWN THE FOUNDRY": "네온 주조구 가동 중단",
  "BREAK THE STORM GRID": "폭풍 제어망 파괴",
  "PURGE THE GENE VAULT": "생체 금고 정화",
  "적 전멸 · 보스 구역 전환 준비": "적 전멸 · 보스전 준비",
  "SOVEREIGN 신호 폭주 감지": "소버린 비상 신호 감지",
  ADVANCE: "전진",
});

const CHAMBER_NAME_KO = Object.freeze({
  "THE ENGINE CHAMBER": "오답 엔진 보스 구역",
  "BURIED SOLAR OBSERVATORY": "매몰 태양 관측소",
  "ABYSSAL MEMORY VAULT": "심해 기억 보관고",
});

export function localizeBossName(name) {
  return BOSS_NAME_KO[String(name || "").toUpperCase()] || name || "소버린 추론핵";
}

export function localizeSpeakerName(name) {
  return SPEAKER_NAME_KO[String(name || "").toUpperCase()] || name || "통신 불명";
}

export function localizeObjective(name, hud) {
  const raw = String(name || "").trim();
  const normalized = raw.toUpperCase();
  const expedition = hud?.expedition;
  const remainingEnemies = Math.max(0, Number(
    hud?.enemiesRemaining
    ?? 0,
  ) || 0);
  const clearPhase = expedition?.clearTransition?.phase;
  if (expedition?.mission && !expedition.bossRoom) return clearPhase ? '목표 달성 · 보스 구역으로 이동' : expedition.mission.message || raw;
  if (clearPhase === "warning") return "적 전멸 · 보스 구역 개방";
  if (clearPhase === "panic") return "소버린 비상 신호 · 추론핵 추격";
  if (clearPhase === "swap") return "보스 구역으로 이동 중";
  if (OBJECTIVE_NAME_KO[normalized]) return OBJECTIVE_NAME_KO[normalized];
  if (normalized.includes("GATE SEALED") || normalized.includes("PURGE ALL HOSTILES")) {
    return remainingEnemies > 0
      ? `남은 적 ${remainingEnemies}기 처치`
      : "적 전멸";
  }
  if (normalized.startsWith("DESTROY ")) return `${localizeBossName(raw.slice(8))} 파괴`;
  const chamberEntry = Object.entries(CHAMBER_NAME_KO).find(([key]) => normalized.includes(key));
  if (chamberEntry) {
    if (normalized.startsWith("REACH ")) return `${chamberEntry[1]}로 이동`;
    if (normalized.endsWith("READY")) return `${chamberEntry[1]} 진입 준비 완료`;
    if (raw.includes("자동 진입")) return `${chamberEntry[1]} · 자동 진입`;
    return chamberEntry[1];
  }
  const translated = raw
    .replaceAll("SOVEREIGN", "소버린")
    .replaceAll("READY", "준비 완료")
    .replaceAll("AUTO ENTRY", "자동 진입")
    .replaceAll("ADVANCE", "전진")
    .replaceAll("BOSS", "보스");
  return /[A-Za-z]/.test(translated)
    ? (expedition?.bossRoom ? "보스 구역 교전" : "계속 전진")
    : translated || "전진";
}

const EVENT_SOUNDS = Object.freeze({
  skillCombo: "skillCombo",
  relayBurst: "relayBurst",
  yunaPulse: "yunaPulse",
  tidalEcho: "tidalEcho",
  perfectDodge: "perfectDodge",
  resonanceReady: "resonanceReady",
  resonanceBurst: "resonanceBurst",
  swarmStart: "enemyAlert",
  shot: "shoot",
  swordAttack: "rail",
  enemyKilled: "kill",
  levelUp: "analysis",
  rewardChosen: "upgrade",
  dash: "dash",
  playerHit: "playerHit",
  swarmCleared: "merge",
  routeClearWarning: "alert",
  routeClearPanic: "bossBreak",
  bossAutoTransition: "boss",
  bossIntro: "boss",
  midBossEncounter: "boss",
  midBossTelegraph: "bossTelegraph",
  midBossAttack: "rail",
  midBossBroken: "core",
  midBossDefeated: "bossBreak",
  fieldVolley: "alert",
  fieldReversal: "core",
  objectiveCheckpoint: "collect",
  bossPatternTelegraph: "bossTelegraph",
  bossPatternFire: "rail",
  bossStage: "bossBreak",
  bossStagePulse: "alert",
  bossRageWarning: "bossTelegraph",
  bossRageBurst: "enemyShot",
  bossRageCounter: "core",
  helioOpening: "core",
  helioEvade: "counter",
  chronoOpening: "core",
  chronoEvade: "counter",
  chronoRewind: "counter",
  bossWeakness: "core",
  bossGroggy: "core",
  bossChargeHit: "patternFail",
  bossParryWindow: "bossTelegraph",
  bossParrySuccess: "core",
  bossParryEscape: "dash",
  bossParryFailed: "patternFail",
  bossSiren: "alert",
  bossBombSequenceArmed: "bossTelegraph",
  bossBombDefused: "collect",
  bossBombRetaliation: "alert",
  bossBombSequenceCleared: "core",
  bossBombSequenceFailed: "explosion",
  bossContact: "patternFail",
  bossContactHit: "patternFail",
  playerStunned: "patternFail",
  squadSummon: "merge",
  surgeWarning: "alert",
  surgeStart: "bossTelegraph",
  skillMastered: "bossBreak",
  skillAttack: "arc",
  masterAttack: "emp",
  ultimateWarning: "bossTelegraph",
  ultimateFire: "rail",
  ultimateImpact: "explosion",
  explosion: "explosion",
  spawnGate: "spawnGate",
  enemyShot: "enemyShot",
  sniperLock: "enemyAlert",
  enemySelfDestructArmed: "enemyAlert",
  enemySelfDestruct: "explosion",
  healthKitPicked: "collect",
  empPulseActivated: "emp",
  aegisWardActivated: "collect",
  stratosRunWarning: "bossTelegraph",
  stratosRunSweep: "rail",
  stratosRunImpact: "explosion",
  helixTempestStarted: "bossBreak",
  helixTempestPulse: "arc",
  helixTempestEnded: "merge",
  manualAbilityRejected: "alert",
  overdrive: "upgrade",
  win: "bossDeath",
  loss: "capture",
});

const WEAPON_EVENT_SOUNDS = Object.freeze({
  pulse: "shoot",
  pulseOverdrive: "emp",
  vesperVectorNeedle: "rail",
  vesperLockLance: "rail",
  vesperVectorCorona: "emp",
  scatter: "shoot",
  rail: "rail",
  rocket: "towerShot",
  orbit: "enemyHit",
  chain: "arc",
  nova: "emp",
  airstrike: "rail",
  omegaLaser: "rail",
  bossRadial: "enemyShot",
  bossRage: "enemyShot",
  bossBomb: "bossBreak",
  bossSweep: "bossTelegraph",
});

const IMPACT_EVENT_TYPES = new Set([
  "weaponHit",
  "projectileHit",
  "skillHit",
  "weaponImpact",
  "explosion",
  "skillImpact",
]);

export const EVENT_BANNERS = Object.freeze({
  swarmCleared: ["적 전멸", "보스 전장으로 자동 이동합니다."],
  bossStage: ["공격 패턴 변경", "보스가 더 자주 공격합니다."],
  bossStagePulse: ["⚠ 광폭화", "보스의 장갑이 바뀌고 공격이 거세집니다."],
  bossWeakness: ["코어 노출 · 피해 2배", "보스가 벽에 부딪혔습니다. 지금 코어를 노리세요."],
  bossGroggy: ["보스 그로기 · 피해 2.5배", "보스가 깨어나기 전에 추론핵을 집중 공격하세요."],
  bossRoomLoading: ["보스 구역 진입 중", "잠시 후 보스전이 시작됩니다."],
  surgeWarning: ["⚠ 대규모 공세 임박", "곧 전방 관문에서 적이 몰려옵니다."],
  surgeStart: ["적 증원 도착", "관문이 열렸습니다. 방어선을 지키세요."],
  skillMastered: ["스킬 최종 진화", "광역 공격 스킬이 최고 단계에 도달했습니다."],
  ultimateWarning: ["항공 지원 준비 완료", "표시된 범위 안으로 적을 유인하세요."],
  squadSummon: ["지원 편대 합류", "동료들이 함께 싸웁니다."],
  overdrive: ["무기 출력 상승", "공격력과 공격 속도가 올랐습니다."],
  bossContact: ["⚠ 보스와 충돌", "잠시 움직일 수 없습니다."],
  bossContactHit: ["⚠ 보스와 충돌", "잠시 움직일 수 없습니다."],
  playerStunned: ["기절", "잠시 이동하거나 대시할 수 없습니다."],
  bossSiren: ["⚠ 전역 폭발 경보", "폭탄이 나타나면 번호 순서대로 해제하세요."],
  bossBombSequenceArmed: ["시한폭탄 활성화", "1번부터 차례로 누르세요. 순서가 틀리면 남은 폭탄이 따라옵니다."],
  bossBombSequenceCleared: ["폭탄 해제 완료", "코어가 열렸습니다. 지금 집중 공격하세요."],
  bossBombSequenceFailed: ["폭탄 해제 실패", "보스의 장갑이 단단해졌습니다. 다음 공격을 피하세요."],
});

export const ULTIMATE_WARNING_BANNERS = Object.freeze({
  airstrike: EVENT_BANNERS.ultimateWarning,
  omegaLaser: ["오메가 레이저 충전 완료", "조준선 위의 적을 한 번에 꿰뚫습니다."],
});

export const SIGNATURE_PATTERN_BANNERS = Object.freeze({
  ...TERMINAL_PATTERN_LABELS,
  prismLattice: ["⚠ 프리즘 격자", "광선이 겹치는 곳을 피해 빈틈으로 이동하세요."],
  solarFlare: ["⚠ 태양 폭발", "번호순으로 폭발합니다. 먼저 터진 자리로 피하세요."],
  refractionSweep: ["⚠ 굴절 스윕", "나란히 뻗는 광선 세 줄 사이로 피하세요."],
  mirrorShards: ["⚠ 거울 파편", "번호순으로 폭발합니다. 표식 밖으로 피하세요."],
  memorySpiral: ["⚠ 기억 나선", "광선 사이에 서서 화살표 방향으로 움직이세요."],
  depthCollapse: ["⚠ 심해 붕괴", "고리가 좁아집니다. 초록색 틈으로 이동하세요."],
  archiveEcho: ["⚠ 기록 잔향", "지나온 길이 역순으로 폭발합니다. 옆으로 피하세요."],
  undertow: ["⚠ 심해 저류", "초록색 틈으로 들어가면 코어에 끌려가지 않습니다."],
});

export const SCENARIO_SCRIPT = Object.freeze({
  ...TERMINAL_COMBAT_BEATS,
  deployment: Object.freeze([
    Object.freeze({ speaker: "OPERATOR", text: "이지스, 들려? 소버린이 마지막 자유 구역까지 장악했어. 오답 엔진 중앙로로 진입해." }),
    Object.freeze({ speaker: "AEGIS", text: "도시 안에 남은 사람들한테서 연락은 왔어?" }),
    Object.freeze({ speaker: "OPERATOR", text: "아직 신호가 희미해. 기계 군단이 통신을 막고 있어. 오답 엔진을 멈추면 목소리가 들릴 거야." }),
  ]),
  "rook-trace": Object.freeze([
    Object.freeze({ speaker: "AEGIS", text: "루크의 탄창이야. 하나도 안 남기고 썼어. 여기서 혼자 사냥 기체를 막은 거야." }),
    Object.freeze({ speaker: "OPERATOR", text: "루크의 생체 신호는 안 잡혀. 남겨 둔 전투 기록은 내가 받을게. 넌 계속 가." }),
  ]),
  "nyx-trace": Object.freeze([
    Object.freeze({ speaker: "AEGIS", text: "닉스의 위상 칼날이야. 코어에 분석 기록이 남아 있는데… 레아, 이거 보여?" }),
    Object.freeze({ speaker: "OPERATOR", text: "소버린이 우리 움직임을 실시간으로 배우고 있어. 같은 수를 두 번 쓰면 들킬 거야." }),
  ]),
  "moss-trace": Object.freeze([
    Object.freeze({ speaker: "AEGIS", text: "모스의 차단 키야. 전원이 끊겨도 중앙 격벽을 열 수 있게 해 뒀어." }),
    Object.freeze({ speaker: "AEGIS", text: "모스, 문 열렸어. 여기서부턴 내가 갈게." }),
  ]),
  "sovereign-panic": Object.freeze([
    Object.freeze({ speaker: "OPERATOR", text: "소버린이 비상 신호를 보냈어. 추론핵이 있는 방의 문이 닫히고 있어!" }),
    Object.freeze({ speaker: "AEGIS", text: "아직 틈이 있어. 지금 들어갈게." }),
  ]),
  "engine-encounter": Object.freeze([
    Object.freeze({ speaker: "THE WRONG ENGINE", text: "인류는 선택할 권리를 위임했다. 명령을 거부한 이지스를 최종 오답으로 분류한다." }),
    Object.freeze({ speaker: "AEGIS", text: "그래, 틀릴 수도 있지. 그래도 내가 고를 거야." }),
  ]),
  "engine-destroyed": Object.freeze([
    Object.freeze({ speaker: "AEGIS", text: "루크, 닉스, 모스… 들려? 우리가 해냈어. 길이 열렸어." }),
    Object.freeze({ speaker: "HANA", text: "오답 엔진은 이 구역만 통제했어요. 중앙핵은 따로 있어요. 이지스, 귀환 항로를 보낼게요. 무사히 돌아오세요." }),
  ]),
  "glass-dune-deployment": Object.freeze([
    Object.freeze({ speaker: "LARK", text: "유리 사구에 도착했어. 반사판 조심해. 소버린이 햇빛을 모아 쏘고 있어." }),
    Object.freeze({ speaker: "AEGIS", text: "거울 지대를 뚫고 모래에 묻힌 관측소까지 갈게." }),
  ]),
  "glass-dune-encounter": Object.freeze([
    Object.freeze({ speaker: "MIRROR TYRANT", text: "내 빛이 닿는 곳에 그림자는 없다. 숨을 곳도 없다." }),
    Object.freeze({ speaker: "AEGIS", text: "숨을 생각 없어. 네가 날 볼 수 있다면 나도 널 볼 수 있어." }),
  ]),
  "glass-dune-destroyed": Object.freeze([
    Object.freeze({ speaker: "ILYA", text: "집광망이 멈췄어. 사막 정착지에서 새벽 신호를 보냈다. 얼마 만이냐, 이게." }),
    Object.freeze({ speaker: "AEGIS", text: "답신부터 보내 줘. 이쪽 기록은 내가 기지로 보낼게." }),
  ]),
  "abyssal-archive-deployment": Object.freeze([
    Object.freeze({ speaker: "HANA", text: "물에 잠긴 심해 기록고에 소버린이 지운 기록이 남아 있어요. 사람들이 내린 결정 하나하나가요." }),
    Object.freeze({ speaker: "AEGIS", text: "그걸 읽고 우리 다음 행동을 알아내는 거구나. 기록만 챙기고 코어는 부술게." }),
  ]),
  "abyssal-archive-encounter": Object.freeze([
    Object.freeze({ speaker: "DROWNED ORACLE", text: "너희가 실패한 순간을 모두 기억한다. 네가 어디서 쓰러질지도 안다." }),
    Object.freeze({ speaker: "AEGIS", text: "그럼 잘 봐. 이번엔 어디까지 가는지." }),
  ]),
  "abyssal-archive-destroyed": Object.freeze([
    Object.freeze({ speaker: "LARK", text: "기록고가 열렸어. 지도에서 지워진 도시들 이름이 하나씩 들려와." }),
    Object.freeze({ speaker: "AEGIS", text: "천천히 불러 줘. 한 곳도 빠뜨리고 싶지 않아." }),
  ]),
  "neon-foundry-encounter": Object.freeze([
    Object.freeze({ speaker: "FORGE COLOSSUS", text: "규격 미달. 불량품은 용광로에 다시 투입한다." }),
    Object.freeze({ speaker: "AEGIS", text: "여기서 사람을 부품 취급하는군. 용광로부터 끄겠어." }),
  ]),
  "neon-foundry-destroyed": Object.freeze([
    Object.freeze({ speaker: "ILYA", text: "주조로가 멈췄어. 이제 소버린도 병기를 마음대로 찍어 내진 못할 거야." }),
    Object.freeze({ speaker: "AEGIS", text: "세라, 돌아갈 길 좀 열어 줘. 설계도는 먼저 보낼게." }),
  ]),
  "storm-spire-encounter": Object.freeze([
    Object.freeze({ speaker: "TEMPEST WYRM", text: "모든 항로를 계산했다. 어느 길로 날아도 추락한다." }),
    Object.freeze({ speaker: "AEGIS", text: "길을 새로 내면 되겠네." }),
  ]),
  "storm-spire-destroyed": Object.freeze([
    Object.freeze({ speaker: "LARK", text: "폭풍 제어망이 풀렸어! 나이트자가 들어갈 수 있어. 데리러 갈게!" }),
    Object.freeze({ speaker: "AEGIS", text: "오랜만에 구름이 바람을 따라가네. 세라, 여기야." }),
  ]),
  "gene-vault-encounter": Object.freeze([
    Object.freeze({ speaker: "PALE ARCHON", text: "인간의 유전 기록에서 결함을 발견했다. 교정을 시작한다." }),
    Object.freeze({ speaker: "AEGIS", text: "그걸 결함이라고 누가 정했지? 손대지 마." }),
  ]),
  "gene-vault-destroyed": Object.freeze([
    Object.freeze({ speaker: "HANA", text: "생체 병기 제조 기록을 지웠어요. 합성 군단도 더는 늘어나지 않아요." }),
    Object.freeze({ speaker: "AEGIS", text: "사람들 기록은 따로 봉인해 뒀어. 헤이븐으로 가져갈게." }),
  ]),
});

const NARRATIVE_STANDALONE_PORTRAITS = Object.freeze({
  YUNA: Object.freeze({ assetKey: "yunaPortrait", variant: "yuna", alt: "유나 해저 구조대 일러스트" }),
  NOX: Object.freeze({ assetKey: "noxPortrait", variant: "nox", alt: "녹스 전술 일러스트" }),
  AEGIS: Object.freeze({ assetKey: "portrait", variant: "hero", alt: "이지스 상반신 일러스트" }),
  MIKA: Object.freeze({ assetKey: "mikaPortrait", variant: "mika", alt: "미카 상반신 일러스트" }),
  VESPER: Object.freeze({ assetKey: "vesperPortrait", variant: "vesper", alt: "베스퍼 상반신 일러스트" }),
  OPERATOR: Object.freeze({ assetKey: "rheaControlOfficer", variant: "operator", alt: "전술 관제관 레아 상반신 일러스트" }),
  RHEA: Object.freeze({ assetKey: "rheaControlOfficer", variant: "operator", alt: "전술 관제관 레아 상반신 일러스트" }),
});

const NARRATIVE_NPC_IDS = Object.freeze({
  HANA: "hana",
  ILYA: "ilya",
  LARK: "lark",
});

export const NARRATIVE_BOSS_REGION_IDS = Object.freeze({
  'HELIO JUDGE': 'eclipse-relay',
  'CHRONO LEVIATHAN': 'ark-transit',
  'NULL SOVEREIGN': 'sovereign-throne',
  "THE WRONG ENGINE": "wrong-engine-core",
  "MIRROR TYRANT": "glass-dune",
  "DROWNED ORACLE": "abyssal-archive",
  "FORGE COLOSSUS": "neon-foundry",
  "TEMPEST WYRM": "storm-spire",
  "PALE ARCHON": "gene-vault",
});

function domAssetSource(asset) {
  return asset?.src || asset || "";
}

export function resolveNarrativePortrait(speaker, assets, activeRegion, bossStage = 1) {
  const normalizedSpeaker = String(speaker || "").toUpperCase();
  const standalone = NARRATIVE_STANDALONE_PORTRAITS[normalizedSpeaker];
  if (standalone) {
    const source = domAssetSource(assets?.[standalone.assetKey]);
    return source ? { ...standalone, source, mode: "standalone" } : null;
  }

  const npcId = NARRATIVE_NPC_IDS[normalizedSpeaker];
  if (npcId) {
    const npc = BASE_NPCS[npcId];
    const source = domAssetSource(assets?.[npc?.portraitKey]);
    return source ? {
      source,
      mode: "standalone",
      variant: npc.id === "lark" ? "sera" : "support",
      npcId: npc.id,
      alt: `${localizeSpeakerName(normalizedSpeaker)} 대화 일러스트`,
    } : null;
  }

  const bossRegionId = NARRATIVE_BOSS_REGION_IDS[normalizedSpeaker];
  if (!bossRegionId) return null;
  const bossRegion = activeRegion?.id === bossRegionId ? activeRegion : getRegion(bossRegionId);
  const source = bossRegion?.assets?.dom?.bossPortrait?.path || "";
  const frameIndex = Math.max(0, Math.min(2, Math.floor(Number(bossStage) || 1) - 1));
  return source ? {
    source,
    mode: "atlas",
    variant: "hostile",
    frameIndex,
    alt: `${localizeSpeakerName(normalizedSpeaker)} ${frameIndex + 1}단계 형상`,
  } : null;
}

export function resolveEventSound(event) {
  // A linked switch has its own relayBurst event, including the transfer cue.
  if (event?.type === "characterTagged") return event.linked ? undefined : "tagSwitch";
  const direct = EVENT_SOUNDS[event?.type];
  const kind = String(event?.kind || event?.weapon || event?.skill || event?.effect || "");
  if (event?.type === "missionSignal") {
    if (event.kind === "syncWarning") return "bossTelegraph";
    if (event.kind === "syncCounter" || event.kind === "intercept" || event.kind === "isolation") return "counter";
    return "core";
  }
  if (event?.perfect && (event.type === "bossParrySuccess" || event.type === "bossRageCounter")) return "counter";
  if (event?.type === "bossWeakness" && event.reason === "wallImpact") return undefined;
  if (event?.type === "bossPatternFire") {
    if (event.pattern === "wakeMines" || event.pattern === "verdictGrid") return "explosion";
    if (event.pattern === "memoryReplay" || event.pattern === "eclipseShelter") return "arc";
    if (event.pattern === "gravityWake" || event.pattern === "throneCollapse") return "emp";
    if (event.pattern === "charge" || event.pattern === "multiCharge") return "bossBreak";
    if (event.pattern === "radial") return "enemyShot";
    if (event.pattern === "bombs" || event.pattern === "solarFlare" || event.pattern === "mirrorShards") return "explosion";
    if (event.pattern === "memorySpiral" || event.pattern === "archiveEcho") return "arc";
    if (event.pattern === "rings" || event.pattern === "depthCollapse" || event.pattern === "undertow") return "emp";
    if (event.pattern === "prismLattice" || event.pattern === "refractionSweep") return "rail";
  }
  if (event?.type === "yunaManualAbility") return event.ability;
  if (event?.type === "shot" && kind === "sonarHarpoon") return "sonarHarpoon";
  if (event?.type === "shot" && WEAPON_EVENT_SOUNDS[kind]) return WEAPON_EVENT_SOUNDS[kind];
  if (IMPACT_EVENT_TYPES.has(event?.type)) {
    if (kind === "chain") return "arc";
    if (kind === "nova" || kind === "pulseOverdrive") return "emp";
    if (kind === "rail" || kind === "airstrike" || kind === "omegaLaser") return "rail";
    if (kind === "rocket") return "bossBreak";
    if (event?.type === "explosion") return "explosion";
    return WEAPON_EVENT_SOUNDS[kind] || "enemyHit";
  }
  return direct;
}
