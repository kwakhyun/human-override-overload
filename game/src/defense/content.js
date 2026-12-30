export const DEFAULT_DEFENSE_STAGE_ID = "haven-perimeter";
export const DEFAULT_DEFENSE_DOCTRINE_ID = "rapidDeployment";
export const BOOST_COST = 120;

export const DEFENSE_DOCTRINES = Object.freeze({
  rapidDeployment: Object.freeze({
    id: "rapidDeployment",
    name: "선제 배치",
    callSign: "FIRST CONTACT",
    description: "초기 자원 +65 · 조기 호출 보상 +35%",
    accent: "#c9ff4a",
    startingCredits: 65,
    earlyWaveBonus: 1.35,
  }),
  fireControl: Object.freeze({
    id: "fireControl",
    name: "화력 관제",
    callSign: "KILL CHAIN",
    description: "포탑 사거리 +9% · 공격력 +8%",
    accent: "#63efff",
    rangeMultiplier: 1.09,
    damageMultiplier: 1.08,
  }),
  lastBastion: Object.freeze({
    id: "lastBastion",
    name: "최후 방벽",
    callSign: "HOLD THE LINE",
    description: "방벽 내구도 +6 · 적 격파 시 지휘 에너지 +22%",
    accent: "#ffb45f",
    baseHp: 6,
    commandGainMultiplier: 1.22,
  }),
});

export const DEFENSE_TOWER_DEFINITIONS = Object.freeze({
  pulseSentry: Object.freeze({
    id: "pulseSentry",
    name: "펄스 센트리",
    role: "단일 표적 속사",
    description: "선두의 적을 빠르게 추적해 한 기씩 집중 공격합니다.",
    cost: 70,
    color: "#63efff",
    atlasRow: 0,
    branches: Object.freeze({
      armorPiercer: Object.freeze({ id: "armorPiercer", name: "장갑 관통탄", detail: "중장갑 대상 피해 +70%", accent: "#ffcf73" }),
      overdrive: Object.freeze({ id: "overdrive", name: "오버드라이브", detail: "공격 속도 +38%", accent: "#63efff" }),
    }),
  }),
  arcRelay: Object.freeze({
    id: "arcRelay",
    name: "아크 릴레이",
    role: "연쇄 제압",
    description: "전류가 가까운 적에게 옮겨 가며 한 번에 여러 적을 공격합니다.",
    cost: 95,
    color: "#b789ff",
    atlasRow: 1,
    branches: Object.freeze({
      cascade: Object.freeze({ id: "cascade", name: "캐스케이드", detail: "연쇄 대상 +3", accent: "#cda8ff" }),
      ionFracture: Object.freeze({ id: "ionFracture", name: "이온 파쇄", detail: "2.4초간 받는 피해 증가", accent: "#ff73c8" }),
    }),
  }),
  skyfireBattery: Object.freeze({
    id: "skyfireBattery",
    name: "스카이파이어 포대",
    role: "장거리 범위 폭격",
    description: "멀리서 고폭탄을 쏴 중장갑을 두른 적과 주변 병력을 함께 공격합니다.",
    cost: 125,
    color: "#ffb45f",
    atlasRow: 2,
    branches: Object.freeze({
      clusterWarhead: Object.freeze({ id: "clusterWarhead", name: "집속 탄두", detail: "폭발 범위 +55%", accent: "#ffb45f" }),
      incendiary: Object.freeze({ id: "incendiary", name: "소이 탄막", detail: "4초간 바닥에 불길 생성", accent: "#ff6d5a" }),
    }),
  }),
  aegisBastion: Object.freeze({
    id: "aegisBastion",
    name: "이지스 바스티온",
    role: "감속·방벽 지원",
    description: "넓은 범위에 역장을 펼쳐 적의 이동 속도를 늦춥니다.",
    cost: 110,
    color: "#7ff7ff",
    atlasRow: 3,
    branches: Object.freeze({
      stasis: Object.freeze({ id: "stasis", name: "정지장", detail: "감속 효과 강화", accent: "#83a8ff" }),
      guardian: Object.freeze({ id: "guardian", name: "가디언 링크", detail: "웨이브 종료 시 방벽 수리", accent: "#73ffd0" }),
    }),
  }),
});

export const DEFENSE_TOWER_IDS = Object.freeze(Object.keys(DEFENSE_TOWER_DEFINITIONS));

const REWARDS = Object.freeze({
  haven: Object.freeze({ firstClear: Object.freeze({ researchData: 8, equipmentParts: 10, augmentationCores: 1 }), repeatClear: Object.freeze({ researchData: 4, equipmentParts: 6, augmentationCores: 0 }) }),
  relay: Object.freeze({ firstClear: Object.freeze({ researchData: 13, equipmentParts: 16, augmentationCores: 2 }), repeatClear: Object.freeze({ researchData: 7, equipmentParts: 9, augmentationCores: 1 }) }),
  siege: Object.freeze({ firstClear: Object.freeze({ researchData: 20, equipmentParts: 24, augmentationCores: 3 }), repeatClear: Object.freeze({ researchData: 10, equipmentParts: 13, augmentationCores: 1 }) }),
});

export const DEFENSE_STAGES = Object.freeze([
  Object.freeze({
    id: "haven-perimeter", order: 1, name: "헤이븐 외곽선", subtitle: "HAVEN PERIMETER",
    previewPath: "./assets/overload/defense/fronts/haven-perimeter.webp",
    description: "세 갈래 길이 방벽 앞에서 만납니다. 초반의 빠른 적을 막고 마지막 공성 워커에 대비하세요.",
    missionTag: "기초 방어전", threat: "고속 드론 무리", mutator: "조기 호출 보상 +25%",
    waveCounts: Object.freeze([8, 12, 17, 23, 31, 42]), startingCredits: 270, baseHp: 24, difficulty: 1, prerequisite: null, rewards: REWARDS.haven,
  }),
  Object.freeze({
    id: "relay-blackout", order: 2, name: "중계망 정전", subtitle: "RELAY BLACKOUT",
    previewPath: "./assets/overload/defense/fronts/relay-blackout.webp",
    description: "장갑 소총수와 저격 플랫폼이 여러 길로 들어옵니다. 포탑의 사거리가 겹치도록 배치하세요.",
    missionTag: "교차 화망", threat: "장갑병·저격수", mutator: "정예 격파 시 지휘 에너지 +40%",
    waveCounts: Object.freeze([10, 15, 22, 30, 40, 52, 66, 82]), startingCredits: 245, baseHp: 22, difficulty: 1.34, prerequisite: "haven-perimeter", rewards: REWARDS.relay,
  }),
  Object.freeze({
    id: "sovereign-night-siege", order: 3, name: "소버린 야간 공성", subtitle: "SOVEREIGN NIGHT SIEGE",
    previewPath: "./assets/overload/defense/fronts/sovereign-night-siege.webp",
    description: "정예 부대와 공성 워커가 연달아 몰려옵니다. 마지막 두 워커의 주포를 막을 지휘 에너지를 남겨 두세요.",
    missionTag: "최종 공성전", threat: "정예·중장갑", mutator: "공성 워커 2기 동시 진입",
    waveCounts: Object.freeze([12, 18, 26, 36, 48, 62, 80, 100, 124, 150]), startingCredits: 225, baseHp: 20, difficulty: 1.72, prerequisite: "relay-blackout", rewards: REWARDS.siege,
  }),
]);

export function getDefenseStages() { return DEFENSE_STAGES; }
export function getDefenseStage(stageId) { return DEFENSE_STAGES.find((stage) => stage.id === stageId) || null; }
export function getDefenseDoctrine(doctrineId) { return DEFENSE_DOCTRINES[doctrineId] || DEFENSE_DOCTRINES[DEFAULT_DEFENSE_DOCTRINE_ID]; }
export function getUnlockedDefenseStageIds(completedStageIds = []) {
  const completed = new Set(Array.isArray(completedStageIds) ? completedStageIds : []);
  return DEFENSE_STAGES.filter((stage) => !stage.prerequisite || completed.has(stage.prerequisite)).map((stage) => stage.id);
}
