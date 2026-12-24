function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

export const DEFAULT_CHARACTER_ID = "aegis";

export const PLAYABLE_CHARACTERS = deepFreeze({
  aegis: {
    id: "aegis",
    name: "AEGIS",
    koreanName: "이지스",
    role: "정밀 제압 · 생존 전투",
    weaponName: "펄스 소총 · 빔 소드",
    description: "펄스 소총과 빔 소드를 상황에 맞춰 바꾸며 안정적으로 공격하고 버팁니다.",
    portraitAssetKey: "player",
    accent: "cyan",
    unlockRegionId: null,
    unlockRegionName: null,
    unlockDescription: "기본 지급 전투원",
    traitName: "적응형 병기 체계",
    traitDescription: "소총은 세 번째 일제 사격마다 적 하나를 더 관통합니다. 빔 소드는 Q나 E를 맞힌 뒤 월광 참격까지 적중시키면 0.42초간 무적이 됩니다.",
    backgroundTitle: "헤이븐-09의 마지막 방패",
    backgroundSummary: "소버린 점령지에서 회수된 생존 전투원. 기계 군단의 전술 패턴을 몸으로 기억하며 헤이븐-09의 선봉을 맡습니다.",
    storyEntries: [
      { title: "회수 기록", text: "폐허 수송로에서 단독으로 난민 행렬을 지키던 중 레아의 구조 신호에 응답했습니다." },
      { title: "현재 임무", text: "소버린의 추론핵을 파괴하고 잃어버린 인간 거점을 다시 연결하는 원정대장입니다." },
    ],
  },
  mika: {
    id: "mika",
    name: "MIKA",
    koreanName: "미카",
    role: "고속 난전 · 연쇄 섬멸",
    weaponName: "프리즘 링블레이드",
    description: "분홍빛 에너지 고리를 튕겨 여러 적을 연달아 베어 내는 변칙 근접 전투원입니다.",
    portraitAssetKey: "mikaPortrait",
    accent: "magenta",
    unlockRegionId: "wrong-engine-core",
    unlockRegionName: "오답 엔진 중앙로",
    unlockDescription: "오답 엔진 중앙로 최초 클리어 시 합류",
    traitName: "연쇄 굴절",
    traitDescription: "스킬 적중 후 4초 동안 헤일로가 반사됩니다. 적이 하나만 남아도 반사 타격을 가합니다.",
    backgroundTitle: "프리즘 잔광의 생존자",
    backgroundSummary: "오답 엔진 심부에서 구조된 변칙 근접 전투원. 장난스러운 태도와 달리 전장의 에너지 흐름을 본능적으로 읽습니다.",
    storyEntries: [
      { title: "첫 조우", text: "오답 엔진의 봉쇄 구역에서 분홍빛 고리를 전개해 기계 군단의 포위를 스스로 돌파했습니다." },
      { title: "합류 이후", text: "헤이븐-09 원정대에 합류해 다수전과 전열 붕괴 임무를 전담합니다." },
    ],
  },
  vesper: {
    id: "vesper",
    name: "VESPER",
    koreanName: "베스퍼",
    role: "정밀 요격 · 고기동 사격",
    weaponName: "폴딩 레일 피스톨",
    description: "고속 기동으로 사선을 바꾸고 압축 레일탄으로 우선 표적을 정밀하게 제거합니다.",
    portraitAssetKey: "vesperPortrait",
    accent: "amber",
    unlockRegionId: "abyssal-archive",
    unlockRegionName: "심해 기록고",
    unlockDescription: "심해 기록고 최초 클리어 시 합류",
    traitName: "제로 벡터",
    traitDescription: "Q로 적을 통과하면 다음 사격이 락 랜스가 됩니다. E 표식 안에서는 F 피해가 75% 늘고 락 랜스 피해는 2.5배가 됩니다.",
    backgroundTitle: "심해 기록고의 황금 궤적",
    backgroundSummary: "침수된 기록 도시의 독립 정밀 요원. 잃어버린 도시들의 좌표를 추적하며 소버린의 기록 말살을 저지해 왔습니다.",
    storyEntries: [
      { title: "봉인된 호출부호", text: "베스퍼는 심해 기록고 최하층에서 단독 작전을 이어가며 드라운드 오라클의 감시망을 역추적했습니다." },
      { title: "헤이븐-09 합류", text: "3구역 해방 뒤 이지스의 구조 제안을 받아들이고 장거리 정밀 사격과 기동 저격을 담당합니다." },
    ],
  },
  nox: {
    id: "nox",
    name: "NOX",
    koreanName: "녹스",
    role: "전술 심사 · 표식 처형",
    weaponName: "판결식 모노와이어",
    description: "전장을 감사하듯 적에게 영장 표식을 누적하고, 교차하는 모노와이어 판결선으로 다수의 표적을 동시에 처형합니다.",
    portraitAssetKey: "noxPortrait",
    accent: "red",
    unlockRegionId: "neon-foundry",
    unlockRegionName: "네온 주조장",
    unlockDescription: "네온 주조장 최초 클리어 시 합류",
    traitName: "검은 장부",
    traitDescription: "Q나 F를 맞힌 뒤 5초 안에 영장 세 개를 연결하면 표적 사이를 잇는 판결선이 강화됩니다.",
    backgroundTitle: "폐쇄 명령을 거부한 심사관",
    backgroundSummary: "소버린 중앙 전술심사국의 기록관. 민간 구역 말소 명령에서 조작된 증거를 발견한 뒤 원본 장부와 함께 탈주했습니다.",
    storyEntries: [
      { title: "검은 장부", text: "삭제된 작전 로그를 복원해 소버린의 전술 승인 체계가 민간 피해를 은폐했다는 증거를 확보했습니다." },
      { title: "헤이븐-09 합류", text: "네온 주조장 봉쇄선을 무너뜨린 뒤 장부를 헤이븐-09에 인계하고 전술 심사관으로 합류했습니다." },
    ],
  },
  yuna: {
    id: "yuna",
    name: "YUNA",
    koreanName: "유나",
    role: "관통 사격 · 구조 지원",
    weaponName: "공명 작살총",
    description: "작살로 적을 관통하고 음파로 주변을 공격합니다. 탐색 부표를 띄운 뒤 견인 파도로 적을 모으면 더 큰 피해를 줍니다.",
    portraitAssetKey: "yunaPortrait",
    accent: "teal",
    unlockRegionId: null,
    unlockRegionName: "잔향 구조전",
    unlockDescription: "기지에서 잔향 구조전 3개 구간을 완수하면 합류",
    traitName: "해류 메아리",
    traitDescription: "작살이 네 번 적중할 때마다 표적 주위에 음파가 퍼집니다. 공명 중에는 메아리 충전 속도가 두 배가 됩니다.",
    backgroundTitle: "잡음 속의 노크를 듣는 사람",
    backgroundSummary: "침수 도시의 해저 통신사이자 구조 엔지니어. 고래 울음 사이에서 피난 캡슐을 두드리는 소리를 찾아냈습니다. 헤이븐에 합류한 뒤에도 매일 새벽 같은 주파수로 안부를 묻습니다.",
    storyEntries: [
      { title: "수신 일지", text: "‘잡음’으로 분류된 녹음만 따로 모아 두는 버릇이 있습니다. 어느 날 그중 하나에서, 두 번 빠르게 두드리고 한 박자 쉬어 가는 소리를 들었습니다." },
      { title: "구조 장비", text: "작살총 손잡이에 붙은 노란 스위치를 누르면 구조줄 끝에 불이 들어옵니다. 어두운 물속에서도 잡을 곳을 찾을 수 있게 유나가 직접 달았습니다." },
    ],
  },
});

const ORDERED_CHARACTERS = Object.freeze(Object.values(PLAYABLE_CHARACTERS));

export function sanitizeCharacterId(value) {
  return Object.prototype.hasOwnProperty.call(PLAYABLE_CHARACTERS, value) ? value : DEFAULT_CHARACTER_ID;
}

export function getPlayableCharacter(value) {
  return PLAYABLE_CHARACTERS[sanitizeCharacterId(value)];
}

export function getPlayableCharacters() {
  return ORDERED_CHARACTERS;
}

export function yunaLinkLevel(echoRecord) {
  const mask = echoRecord?.endingMask;
  if (!Number.isSafeInteger(echoRecord?.clears) || echoRecord.clears < 1
    || !Number.isSafeInteger(mask) || mask < 1 || mask > 7) return 0;
  return [1, 2, 4].filter(bit => mask & bit).length;
}

export function isCharacterUnlocked(characterId, completedRegionIds = [], echoRecord = null) {
  const character = PLAYABLE_CHARACTERS[sanitizeCharacterId(characterId)];
  if (character.id === "yuna") return yunaLinkLevel(echoRecord) > 0;
  if (!character?.unlockRegionId) return true;
  return Array.isArray(completedRegionIds) && completedRegionIds.includes(character.unlockRegionId);
}

export function getUnlockedPlayableCharacters(completedRegionIds = [], echoRecord = null) {
  return ORDERED_CHARACTERS.filter((character) => isCharacterUnlocked(character.id, completedRegionIds, echoRecord));
}
