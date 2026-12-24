import { TERMINAL_CAMPAIGN } from './terminalCampaign.js';
import {
  REGION_BOSS_PATTERNS,
  REGION_MID_BOSS_PROFILES,
} from "./combatCatalog.js";

export const OUTER_SECTOR_BRIEFING_FLAG = "outer-sector-briefed";

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const DEFAULT_REGION_ID = "wrong-engine-core";

export const HOME_BASE = deepFreeze({
  id: "haven-09",
  name: "HAVEN-09",
  title: "LAST HUMAN COMMAND",
  assets: {
    background: {
      key: "havenBase",
      path: "./assets/overload/campaign/haven-09-base.webp",
    },
    airshipConsole: {
      key: "airshipRegionMap",
      path: "./assets/overload/campaign/strategic-world-map.webp",
    },
  },
});

export const BASE_NPCS = deepFreeze({
  hana: {
    id: "hana",
    name: "HANA",
    role: "BASE COMMANDER",
    station: "COMMAND DECK",
    portraitKey: "hanaPortrait",
    portraitPath: "./assets/overload/portraits/anime-v1/hana.webp",
    portraitMode: "standalone",
    portraitDialogue: [
      "분석 중이야. 지휘관, 화면을 가리면 오차가 0.7% 늘어나.",
      "조금만 기다려. 이번 표본은 전투 예측 모델에 꽤 좋은 자료가 될 것 같아.",
    ],
    facilityId: "research",
    facilityLabel: "연구 시작",
    dialogue: [
      "AEGIS, 무사히 돌아왔군. WRONG ENGINE은 중앙핵이 아니었어. SOVEREIGN의 지역 추론 분기였지.",
      "되찾은 신호를 분석하니 독립 전장 두 곳이 드러났어. 이제 우리가 공격할 곳을 고를 수 있어.",
      "비행선 항로를 열어 뒀어. 준비가 끝나면 다음 작전 구역을 골라.",
    ],
  },
  ilya: {
    id: "ilya",
    name: "ILYA",
    role: "SYSTEMS ENGINEER",
    station: "REPAIR BAY",
    portraitKey: "ilyaPortrait",
    portraitPath: "./assets/overload/portraits/anime-v1/ilya.webp",
    portraitMode: "standalone",
    portraitDialogue: [
      "장비는 거짓말을 안 해. 소리가 달라졌다면 어디선가 마모가 시작된 거지.",
      "그 손으로 공구함은 건드리지 마. 정비가 필요하면 나부터 불러.",
    ],
    facilityId: "equipment",
    facilityLabel: "장비 개조",
    dialogue: [
      "회수한 전투 기록을 정리해 뒀어. 출격 때 얻은 증강은 초기화되지만, 해방 정보는 기지에 남아.",
      "GLASS DUNE에서는 고열을, ABYSSAL ARCHIVE에서는 침수된 기억망을 특히 조심해.",
      "기체 상태는 좋아. 다음 출격에서도 기본 공격은 자동으로 시작해.",
    ],
  },
  lark: {
    id: "lark",
    name: "SERA",
    role: "NIGHTJAR CHIEF PILOT",
    station: "FLIGHT CONTROL",
    portraitKey: "nightjarPilot",
    portraitPath: "./assets/overload/portraits/anime-v1/sera.webp",
    portraitMode: "standalone",
    portraitDialogue: [
      "관제 링크 정상. 임무 좌표만 확인하면 가장 안전한 진입각을 잡을게.",
      "비행 계획은 준비됐어. 전술 효과를 확인하면 다음 출격부터 바로 적용할 수 있어.",
      "하늘길은 내가 열게. 지휘관은 지상 전투와 귀환 신호만 놓치지 마.",
    ],
    interaction: "open-flight-operations",
    flightOperationLabel: "항공 지원 전술",
    flightOperationsDialogue: [
      "나이트자 지원 전술을 준비했어. 출격 전에 한 가지를 선택하면 전투 내내 효과가 유지돼.",
      "정찰, 보급, 요격 엄호 중 지금 작전에 필요한 지원을 골라. 적용은 내가 확인할게.",
    ],
    interactionLabel: "항공 지원 전술",
    dialogue: [
      "나이트자 출격 준비 완료. 전술 지원을 선택하면 비행 계획에 바로 반영할게.",
      "귀환 항로까지 확보했어. 출격 전에 필요한 지원 효과만 확인해 줘.",
    ],
    milestoneDialogue: [
      "이지스, 앞선 세 구역에서 같은 좌표 파편이 나왔어. NIGHTJAR가 외곽 권역으로 가는 항로를 찾아냈어.",
      "네온 주조구, 폭풍 첨탑, 생체 금고. 지금까지 본 원형 추론핵과는 다른 지휘 개체와 중간 방어체가 기다리고 있어.",
      "외곽 권역은 이미 지도에 열려 있어. 권역을 고른 다음, 그 안에서 출격할 구역을 선택하면 돼.",
    ],
  },
  rhea: {
    id: "rhea",
    name: "RHEA",
    role: "TACTICAL CONTROL OFFICER",
    station: "CONTROL ROOM",
    portraitKey: "rheaControlOfficer",
    portraitPath: "./assets/overload/portraits/anime-v1/rhea.webp",
    portraitMode: "standalone",
    portraitDialogue: [
      "시선은 전장에 둬. 필요한 정보는 내가 가장 짧은 경로로 전달할게.",
      "관제 링크는 정상. 다음 판단은 네가 내리면 돼.",
    ],
    interaction: "open-ability-guide",
    interactionLabel: "사용 스킬 브리핑",
    dialogue: [
      "작전 교본은 214쪽인데… 나도 안 읽었어. 네 손가락 네 개만 기억하면 돼.",
      "레벨업 기술은 보조 코어가 알아서 사용해. Q, E, F, R은 네가 직접 쓰는 별도의 전술 스킬이고.",
      "출격 전에 다시 보고 싶으면 언제든 불러. 이번에는 스타일러스 앞뒤도 제대로 잡았으니까.",
    ],
  },
});

const authoredRegions = {
  ...TERMINAL_CAMPAIGN,
  "wrong-engine-core": {
    id: "wrong-engine-core",
    clusterId: "inner-network",
    chapterId: "chapter-01",
    order: 1,
    name: "WRONG ENGINE CORE",
    koreanName: "오답 엔진 중앙로",
    chapterLabel: "CHAPTER 01",
    summary: "폐허 수송로에서 기계 군단 300기를 돌파하고 지역 추론핵을 파괴합니다.",
    description: "폐허 수송로에서 기계 군단 300기를 돌파하고 지역 추론핵 ‘오답 엔진(THE WRONG ENGINE)’을 파괴합니다.",
    objective: "ADVANCE TO THE ENGINE",
    bossName: "THE WRONG ENGINE",
    prerequisiteRegionIds: [],
    unlockRegionIds: ["glass-dune", "abyssal-archive"],
    enemyBudget: 300,
    threatProfile: {
      label: "균형 잡힌 SOVEREIGN 기동 군단",
      composition: "DRONE 60→50% · RIFLE 30% · SNIPER 10→20%",
      bossSignatures: "RADIAL · SWEEP · RAPID CHARGE",
    },
    victoryRewards: {
      firstClear: { researchData: 8, equipmentParts: 8, augmentationCores: 2 },
      repeatClear: { researchData: 2, equipmentParts: 2, augmentationCores: 1 },
    },
    boss: {
      id: "the-wrong-engine",
      name: "THE WRONG ENGINE",
      maxHp: 560000,
      phaseThresholds: [0.7, 0.38],
      patterns: REGION_BOSS_PATTERNS["wrong-engine-core"],
    },
    assets: {
      dom: {
        thumbnail: {
          key: "overload-sector-01",
          path: "./assets/overload/campaign/routes/wrong-engine-core.webp",
        },
        bossPortrait: {
          key: "overload-wrong-engine-forms",
          path: "./assets/overload/boss/wrong-engine-forms-atlas.png",
        },
      },
      battle: {
        sectors: [
          { key: "overload-wrong-engine-arena-square-v1", path: "./assets/overload/regions/wrong-engine-core/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-boss-chamber", path: "./assets/overload/environment/boss-chamber.webp" },
        bossForms: { key: "overload-wrong-engine-forms", path: "./assets/overload/boss/wrong-engine-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
  "glass-dune": {
    id: "glass-dune",
    clusterId: "inner-network",
    chapterId: "chapter-02",
    order: 2,
    name: "GLASS DUNE",
    koreanName: "유리 사구",
    chapterLabel: "CHAPTER 02",
    summary: "태양 집광로가 사막을 녹여 버린 고열 지대를 가로지릅니다.",
    description: "SOVEREIGN의 태양 집광로가 사막을 녹여 버린 고열 지대를 가로지릅니다.",
    objective: "CROSS THE GLASS DUNE",
    bossName: "MIRROR TYRANT",
    prerequisiteRegionIds: ["wrong-engine-core"],
    unlockRegionIds: [],
    enemyBudget: 800,
    threatProfile: {
      label: "장거리 저격 플랫폼이 주력",
      composition: "DRONE 20→10% · RIFLE 30% · SNIPER 50→60%",
      bossSignatures: "PRISM LATTICE · SOLAR FLARE",
    },
    victoryRewards: {
      firstClear: { researchData: 9, equipmentParts: 14, augmentationCores: 3 },
      repeatClear: { researchData: 3, equipmentParts: 5, augmentationCores: 2 },
    },
    boss: {
      id: "mirror-tyrant",
      name: "MIRROR TYRANT",
      maxHp: 1200000,
      phaseThresholds: [0.7, 0.38],
      patterns: REGION_BOSS_PATTERNS["glass-dune"],
    },
    assets: {
      dom: {
        thumbnail: {
          key: "overload-glass-dune-route",
          path: "./assets/overload/regions/glass-dune/route.webp",
        },
        bossPortrait: {
          key: "overload-glass-dune-boss-forms",
          path: "./assets/overload/regions/glass-dune/boss-forms-atlas.png",
        },
      },
      battle: {
        sectors: [
          { key: "overload-glass-dune-arena-square-v1", path: "./assets/overload/regions/glass-dune/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-glass-dune-boss-room", path: "./assets/overload/regions/glass-dune/boss-room.webp" },
        bossForms: { key: "overload-glass-dune-boss-forms", path: "./assets/overload/regions/glass-dune/boss-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
  "abyssal-archive": {
    id: "abyssal-archive",
    clusterId: "inner-network",
    chapterId: "chapter-02",
    order: 3,
    name: "ABYSSAL ARCHIVE",
    koreanName: "심해 기록고",
    chapterLabel: "CHAPTER 03",
    summary: "침수된 도시 기억망에서 소버린이 지운 인류의 선택 기록을 되찾습니다.",
    description: "침수된 도시 기억망에서 인류의 선택 기록을 되찾고 SOVEREIGN의 보존 코어를 추적합니다.",
    objective: "DESCEND INTO THE ARCHIVE",
    bossName: "DROWNED ORACLE",
    prerequisiteRegionIds: ["wrong-engine-core"],
    unlockRegionIds: [],
    enemyBudget: 1000,
    threatProfile: {
      label: "자폭 드론 군집이 주력",
      composition: "DRONE 80→70% · RIFLE 10→20% · SNIPER 10%",
      bossSignatures: "MEMORY SPIRAL · DEPTH COLLAPSE",
    },
    victoryRewards: {
      firstClear: { researchData: 15, equipmentParts: 10, augmentationCores: 4 },
      repeatClear: { researchData: 5, equipmentParts: 3, augmentationCores: 2 },
    },
    boss: {
      id: "drowned-oracle",
      name: "DROWNED ORACLE",
      maxHp: 1500000,
      phaseThresholds: [0.7, 0.38],
      patterns: REGION_BOSS_PATTERNS["abyssal-archive"],
    },
    assets: {
      dom: {
        thumbnail: {
          key: "overload-abyssal-archive-route",
          path: "./assets/overload/regions/abyssal-archive/route.webp",
        },
        bossPortrait: {
          key: "overload-abyssal-archive-boss-forms",
          path: "./assets/overload/regions/abyssal-archive/boss-forms-atlas.png",
        },
      },
      battle: {
        sectors: [
          { key: "overload-abyssal-archive-arena-square-v1", path: "./assets/overload/regions/abyssal-archive/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-abyssal-archive-boss-room", path: "./assets/overload/regions/abyssal-archive/boss-room.webp" },
        bossForms: { key: "overload-abyssal-archive-boss-forms", path: "./assets/overload/regions/abyssal-archive/boss-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
  "neon-foundry": {
    id: "neon-foundry",
    clusterId: "outer-frontier",
    chapterId: "chapter-03",
    order: 4,
    name: "NEON FOUNDRY",
    koreanName: "네온 주조구",
    chapterLabel: "CHAPTER 04",
    summary: "무인 생산 도시를 돌파하고 용광로형 이족 지휘체를 멈춥니다.",
    description: "SOVEREIGN의 무인 병기 생산로를 돌파해 중간 방어체 PRESS WARDEN과 FORGE COLOSSUS를 파괴합니다.",
    objective: "SHUT DOWN THE FOUNDRY",
    bossName: "FORGE COLOSSUS",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1100,
    enemyVisualSet: "neon-foundry",

    threatProfile: {
      label: "중장갑 생산 병기 군단",
      composition: "WELDER 35% · ENFORCER 45% · RAIL WALKER 20%",
      bossSignatures: "FURNACE SWEEP · PRESS CHARGE · MELTDOWN",
    },
    victoryRewards: {
      firstClear: { researchData: 17, equipmentParts: 18, augmentationCores: 4 },
      repeatClear: { researchData: 6, equipmentParts: 6, augmentationCores: 2 },
    },
    boss: { id: "forge-colossus", name: "FORGE COLOSSUS", maxHp: 1780000, phaseThresholds: [0.7, 0.38], patterns: REGION_BOSS_PATTERNS["neon-foundry"] },
    assets: {
      dom: {
        thumbnail: { key: "overload-neon-foundry-route", path: "./assets/overload/campaign/routes/neon-foundry.webp" },
        bossPortrait: { key: "overload-neon-foundry-boss-forms", path: "./assets/overload/regions/neon-foundry/boss-forms-atlas.png" },
      },
      battle: {
        sectors: [
          { key: "overload-neon-foundry-arena-square-v1", path: "./assets/overload/regions/neon-foundry/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-neon-foundry-boss-room", path: "./assets/overload/regions/neon-foundry/route.webp" },
        enemyForms: { key: "overload-neon-foundry-enemy-forms", path: "./assets/overload/regions/neon-foundry/enemy-forms-atlas.png", columns: 4, rows: 1 },
        bossForms: { key: "overload-neon-foundry-boss-forms", path: "./assets/overload/regions/neon-foundry/boss-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
  "storm-spire": {
    id: "storm-spire",
    clusterId: "outer-frontier",
    chapterId: "chapter-03",
    order: 5,
    name: "STORM SPIRE",
    koreanName: "폭풍 첨탑",
    chapterLabel: "CHAPTER 05",
    summary: "뇌운 위의 기상 통제 요새에서 비행 병기 군단을 격파합니다.",
    description: "공중 요새의 방전 회랑을 돌파해 THUNDER MANTA와 장거리 기계룡 TEMPEST WYRM을 처치합니다.",
    objective: "BREAK THE STORM GRID",
    bossName: "TEMPEST WYRM",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1150,
    enemyVisualSet: "storm-spire",

    threatProfile: {
      label: "고속 비행·장거리 방전 군단",
      composition: "INTERCEPTOR 45% · GUN WING 25% · NEEDLE GLIDER 30%",
      bossSignatures: "CHAIN STORM · WYRM DIVE · TEMPEST COIL",
    },
    victoryRewards: {
      firstClear: { researchData: 18, equipmentParts: 18, augmentationCores: 4 },
      repeatClear: { researchData: 7, equipmentParts: 6, augmentationCores: 2 },
    },
    boss: { id: "tempest-wyrm", name: "TEMPEST WYRM", maxHp: 2040000, phaseThresholds: [0.7, 0.38], patterns: REGION_BOSS_PATTERNS["storm-spire"] },
    assets: {
      dom: {
        thumbnail: { key: "overload-storm-spire-route", path: "./assets/overload/campaign/routes/storm-spire.webp" },
        bossPortrait: { key: "overload-storm-spire-boss-forms", path: "./assets/overload/regions/storm-spire/boss-forms-atlas.png" },
      },
      battle: {
        sectors: [
          { key: "overload-storm-spire-arena-square-v1", path: "./assets/overload/regions/storm-spire/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-storm-spire-boss-room", path: "./assets/overload/regions/storm-spire/route.webp" },
        enemyForms: { key: "overload-storm-spire-enemy-forms", path: "./assets/overload/regions/storm-spire/enemy-forms-atlas.png", columns: 4, rows: 1 },
        bossForms: { key: "overload-storm-spire-boss-forms", path: "./assets/overload/regions/storm-spire/boss-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
  "gene-vault": {
    id: "gene-vault",
    clusterId: "outer-frontier",
    chapterId: "chapter-03",
    order: 6,
    name: "GENE VAULT",
    koreanName: "생체 금고",
    chapterLabel: "CHAPTER 06",
    summary: "금지된 생체 제조 기록고를 돌파해 합성 병기의 생산 계보를 끊습니다.",
    description: "검은 생체 연구로를 돌파해 CHIMERA CUSTODIAN과 사족형 PALE ARCHON을 처치합니다.",
    objective: "PURGE THE GENE VAULT",
    bossName: "PALE ARCHON",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1200,
    enemyVisualSet: "gene-vault",

    threatProfile: {
      label: "생체기계 추적·포위 군단",
      composition: "SEED 30% · SYNTHETIC 45% · BIO RAIL 25%",
      bossSignatures: "CHIMERA RUSH · GENE RUPTURE · ARCHON HUNT",
    },
    victoryRewards: {
      firstClear: { researchData: 19, equipmentParts: 20, augmentationCores: 4 },
      repeatClear: { researchData: 8, equipmentParts: 7, augmentationCores: 2 },
    },
    boss: { id: "pale-archon", name: "PALE ARCHON", maxHp: 2310000, phaseThresholds: [0.7, 0.38], patterns: REGION_BOSS_PATTERNS["gene-vault"] },
    assets: {
      dom: {
        thumbnail: { key: "overload-gene-vault-route", path: "./assets/overload/campaign/routes/gene-vault.webp" },
        bossPortrait: { key: "overload-gene-vault-boss-forms", path: "./assets/overload/regions/gene-vault/boss-forms-atlas.png" },
      },
      battle: {
        sectors: [
          { key: "overload-gene-vault-arena-square-v1", path: "./assets/overload/regions/gene-vault/arena-square-v1.webp" },
        ],
        bossRoom: { key: "overload-gene-vault-boss-room", path: "./assets/overload/regions/gene-vault/route.webp" },
        enemyForms: { key: "overload-gene-vault-enemy-forms", path: "./assets/overload/regions/gene-vault/enemy-forms-atlas.png", columns: 4, rows: 1 },
        bossForms: { key: "overload-gene-vault-boss-forms", path: "./assets/overload/regions/gene-vault/boss-forms-atlas.png", columns: 3, rows: 1 },
      },
    },
  },
};

// The same mandatory encounter appears in map previews and in combat.
export const CAMPAIGN_REGIONS = deepFreeze(Object.fromEntries(Object.entries(authoredRegions).map(([id, region]) =>
  [id, { ...region, midBoss: { ...REGION_MID_BOSS_PROFILES[id], trigger: region.missionKind ? 'objective' : 'wave-clear',
    triggerProgress: region.missionKind ? .45 : .4 } }]
)));

export const CAMPAIGN_CHAPTERS = deepFreeze([
  {
    id: "chapter-01",
    order: 1,
    name: "THE FALSE CENTER",
    regionIds: ["wrong-engine-core"],
    completionRegionIds: ["wrong-engine-core"],
  },
  {
    id: "chapter-02",
    order: 2,
    name: "SHARDS OF SOVEREIGN",
    regionIds: ["glass-dune", "abyssal-archive"],
    completionRegionIds: ["glass-dune", "abyssal-archive"],
  },
  {
    id: "chapter-03",
    order: 3,
    name: "BEYOND THE KNOWN GRID",
    regionIds: ["neon-foundry", "storm-spire", "gene-vault"],
    completionRegionIds: ["neon-foundry", "storm-spire", "gene-vault"],
  },
  { id: 'chapter-04', order: 4, name: 'THE RIGHT TO RETURN',
    regionIds: ['eclipse-relay', 'ark-transit', 'sovereign-throne'],
    completionRegionIds: ['eclipse-relay', 'ark-transit', 'sovereign-throne'] },
]);

export const REGION_CLUSTERS = deepFreeze([
  {
    id: "inner-network",
    order: 1,
    rangeLabel: "SECTORS 01—03",
    name: "SOVEREIGN INNER NETWORK",
    koreanName: "소버린 내부망",
    summary: "오답 엔진 중앙로 · 유리 사구 · 심해 기록고",
    regionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    previewPath: "./assets/overload/campaign/airship-region-map-v2.webp",
    mapPosition: { x: 28, y: 64 },
  },
  {
    id: "outer-frontier",
    order: 2,
    rangeLabel: "SECTORS 04—06",
    name: "OUTER PRODUCTION FRONTIER",
    koreanName: "외곽 생산권역",
    summary: "네온 주조구 · 폭풍 첨탑 · 생체 금고",
    regionIds: ["neon-foundry", "storm-spire", "gene-vault"],
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    previewPath: "./assets/overload/campaign/outer-frontier-region-map.webp",
    mapPosition: { x: 73, y: 47 },
  },
  {
    id: "terminal-orbit",
    order: 3,
    rangeLabel: "SECTORS 07—09",
    name: "TERMINAL ORBIT",
    koreanName: "종단 궤도권",
    summary: "일식 중계항 · 방주 운송로 · 주권의 왕좌",
    regionIds: ['eclipse-relay', 'ark-transit', 'sovereign-throne'],
    prerequisiteRegionIds: ["neon-foundry", "storm-spire", "gene-vault"],
    previewPath: "./assets/overload/campaign/terminal-orbit-region-map.webp",
    mapPosition: { x: 82, y: 18 },
  },
]);

const ORDERED_REGIONS = Object.freeze(Object.values(CAMPAIGN_REGIONS).sort((a, b) => a.order - b.order));
const ORDERED_NPCS = Object.freeze(Object.values(BASE_NPCS));

export function getCampaignRegions() {
  return ORDERED_REGIONS;
}

export function getRegion(regionId) {
  return CAMPAIGN_REGIONS[regionId] ?? null;
}

export function getRegionClusters() {
  return REGION_CLUSTERS;
}

export function getRegionCluster(clusterId) {
  return REGION_CLUSTERS.find((cluster) => cluster.id === clusterId) ?? null;
}

export function getBaseNpcs() {
  return ORDERED_NPCS;
}

export function getBaseNpc(npcId) {
  return BASE_NPCS[String(npcId || "").toLowerCase()] ?? null;
}

export function getUnlockedRegionIds(completedRegionIds = []) {
  const completed = new Set(completedRegionIds);
  return ORDERED_REGIONS
    .filter((region) => region.prerequisiteRegionIds.every((id) => completed.has(id)))
    .map((region) => region.id);
}

export function getCompletedChapterIds(completedRegionIds = []) {
  const completed = new Set(completedRegionIds);
  return CAMPAIGN_CHAPTERS
    .filter((chapter) => chapter.completionRegionIds.every((id) => completed.has(id)))
    .map((chapter) => chapter.id);
}

export function getCurrentChapterId(completedRegionIds = []) {
  const completed = new Set(completedRegionIds);
  return CAMPAIGN_CHAPTERS.find((chapter) => chapter.completionRegionIds.some((id) => !completed.has(id)))?.id
    ?? CAMPAIGN_CHAPTERS.at(-1)?.id
    ?? "chapter-01";
}

export function isRegionUnlocked(regionId, completedRegionIds = []) {
  return getUnlockedRegionIds(completedRegionIds).includes(regionId);
}

export function getCampaignDomAssets() {
  const entries = [
    [HOME_BASE.assets.background.key, HOME_BASE.assets.background.path],
    [HOME_BASE.assets.airshipConsole.key, HOME_BASE.assets.airshipConsole.path],
  ];
  for (const npc of ORDERED_NPCS) entries.push([npc.portraitKey, npc.portraitPath]);
  for (const region of ORDERED_REGIONS) {
    entries.push([region.assets.dom.thumbnail.key, region.assets.dom.thumbnail.path]);
    entries.push([region.assets.dom.bossPortrait.key, region.assets.dom.bossPortrait.path]);
  }
  return Object.freeze(Object.fromEntries(entries));
}
