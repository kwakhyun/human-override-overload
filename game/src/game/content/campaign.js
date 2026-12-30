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
      "지금 분석 중이에요. 잠깐만요, 거기 서 계시면 그래프가 딱 가려져요.",
      "이 선 보이세요? 기계가 움직이기 직전에 늘 이렇게 튀어요. 다음엔 미리 알 수 있겠어요.",
    ],
    facilityId: "research",
    facilityLabel: "연구 시작",
    dialogue: [
      "이지스, 무사해서 다행이에요. WRONG ENGINE은 이 일대를 맡던 소버린의 추론핵이었어요.",
      "되찾은 신호를 따라가 보니 두 곳이 더 잡혀요. 유리 사구와 심해 기록고예요.",
      "두 곳 다 비행선을 보낼 수 있어요. 어디부터 갈지는 맡길게요.",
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
      "들려? 아까는 안 나던 소리야. 어디가 닳았는지 금방 찾아낼 수 있어.",
      "그 스패너 좀 건네줘. 그래, 손잡이에 빨간 테이프 감긴 거.",
    ],
    facilityId: "equipment",
    facilityLabel: "장비 개조",
    dialogue: [
      "이번에 붙인 장갑은 다음 작전에도 그대로야. 전장에서 얻은 증강만 작전이 끝나면 사라져.",
      "유리 사구에선 열이, 심해 기록고에선 물이 문제야. 양쪽 다 대비해 뒀어.",
      "자동 사격 장치도 이상 없어. 자, 이제 마음 놓고 다녀와.",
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
      "관제실, 잘 들려. 좌표만 보내 줘. 가장 안전한 길로 들어갈게.",
      "비행 계획은 다 짰어. 필요한 지원을 골라 줘. 출격 전에 편대를 맞춰 둘게.",
      "돌아올 때는 신호 한 번만 줘. 어디든 데리러 갈게.",
    ],
    interaction: "open-flight-operations",
    flightOperationLabel: "항공 지원 전술",
    flightOperationsDialogue: [
      "나이트자가 이륙하면 착륙할 때까지 한 가지 전술로 쭉 지원할 거야.",
      "먼저 길을 살필까, 보급품을 실을까? 화력이 더 필요하면 요격기도 띄울 수 있어.",
    ],
    interactionLabel: "항공 지원 전술",
    dialogue: [
      "나이트자, 이륙 준비 끝. 이번엔 하늘에서 뭘 도와줄까?",
      "돌아올 길도 봐 뒀어. 필요한 지원만 고르면 바로 출발할 수 있어.",
    ],
    milestoneDialogue: [
      "이지스, 세 구역에서 찾아낸 좌표를 이어 보니 외곽 권역으로 가는 길이 보여.",
      "네온 주조구, 폭풍 첨탑, 생체 금고. 세 곳 다 처음 보는 병기가 길목을 지키고 있어.",
      "지도에 항로를 표시해 뒀어. 외곽 권역을 열고 어디부터 갈지 골라 줘.",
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
      "경고는 짧게 할게. 내 목소리가 들리면 전장부터 살펴.",
      "잘 들려? 좋아. 이제 네 쪽에서 신호 한번 보내 봐.",
    ],
    interaction: "open-ability-guide",
    interactionLabel: "기본 조작 복습",
    dialogue: [
      "교본이 214쪽이야. 놀랐지? 오늘 볼 건 딱 두 쪽이야.",
      "일단 움직여 봐. 기본 공격은 자동이니까, 넌 어디로 피할지만 생각해.",
      "길이 막혀도 당황하지 마. 공격이 닿기 직전에 대시하면 돼. 같이 한번 해 볼까?",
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
    summary: "폐허가 된 수송로를 지키는 기계 300기를 격파하고 추론핵을 파괴합니다.",
    description: "수송로를 봉쇄한 기계 300기를 격파하고 지역 추론핵 ‘오답 엔진(THE WRONG ENGINE)’을 파괴하세요.",
    objective: "ADVANCE TO THE ENGINE",
    bossName: "THE WRONG ENGINE",
    prerequisiteRegionIds: [],
    unlockRegionIds: ["glass-dune", "abyssal-archive"],
    enemyBudget: 300,
    threatProfile: {
      label: "소버린 기동 군단",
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
    summary: "모래가 유리로 녹아붙은 사막을 건너 태양 집광로에 접근합니다.",
    description: "태양 집광로의 열기에 모래가 녹아 유리로 굳었습니다. 사구를 건너 거울 폭군을 격파하세요.",
    objective: "CROSS THE GLASS DUNE",
    bossName: "MIRROR TYRANT",
    prerequisiteRegionIds: ["wrong-engine-core"],
    unlockRegionIds: [],
    enemyBudget: 800,
    threatProfile: {
      label: "장거리 저격 부대",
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
    summary: "물에 잠긴 도시의 기억망에서 소버린이 지운 기록을 되찾습니다.",
    description: "소버린이 지운 기록에는 사람들이 스스로 내린 결정이 담겨 있습니다. 침수된 도시의 기억망을 따라 보존 코어를 찾아내세요.",
    objective: "DESCEND INTO THE ARCHIVE",
    bossName: "DROWNED ORACLE",
    prerequisiteRegionIds: ["wrong-engine-core"],
    unlockRegionIds: [],
    enemyBudget: 1000,
    threatProfile: {
      label: "자폭 드론 편대",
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
    summary: "무인 병기 공장에 침투해 생산을 지휘하는 용광로 거신을 쓰러뜨립니다.",
    description: "소버린의 무인 공장에서는 지금도 병기가 쏟아져 나옵니다. 프레스 감시관과 용광로 거신을 쓰러뜨려 생산을 멈추세요.",
    objective: "SHUT DOWN THE FOUNDRY",
    bossName: "FORGE COLOSSUS",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1100,
    enemyVisualSet: "neon-foundry",

    threatProfile: {
      label: "주조구 중장갑 부대",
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
    summary: "뇌운 위의 기상 통제 요새에서 비행 병기 편대를 격파합니다.",
    description: "낙뢰가 쏟아지는 공중 요새에 진입하세요. 천둥 가오리를 지나면 폭풍룡이 먼 거리에서 공격해 옵니다.",
    objective: "BREAK THE STORM GRID",
    bossName: "TEMPEST WYRM",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1150,
    enemyVisualSet: "storm-spire",

    threatProfile: {
      label: "고속 비행 부대",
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
    summary: "봉인된 연구소에 잠입해 합성 병기의 생산을 중단시킵니다.",
    description: "합성 병기를 만들던 연구소가 다시 가동됐습니다. 키메라 수문장을 돌파하고 창백한 집정관을 쓰러뜨리세요.",
    objective: "PURGE THE GENE VAULT",
    bossName: "PALE ARCHON",
    prerequisiteRegionIds: ["wrong-engine-core", "glass-dune", "abyssal-archive"],
    unlockRegionIds: [],
    enemyBudget: 1200,
    enemyVisualSet: "gene-vault",

    threatProfile: {
      label: "생체 병기 추격대",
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
