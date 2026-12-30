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
    role: "정밀 사격 · 근접 방어",
    weaponName: "펄스 소총 · 빔 소드",
    description: "출격 전에 무기를 고릅니다. 멀리서 적을 제압하려면 펄스 소총을, 포위망을 뚫으려면 빔 소드를 장착하세요.",
    portraitAssetKey: "player",
    accent: "cyan",
    unlockRegionId: null,
    unlockRegionName: null,
    unlockDescription: "첫 작전부터 출격 가능",
    traitName: "적응형 병기 체계",
    traitDescription: "소총은 세 번 쏠 때마다 적 하나를 더 관통합니다. 빔 소드는 환검진이나 유령 참격에 이어 월광 참격을 맞히면 0.42초간 무적이 됩니다.",
    backgroundTitle: "헤이븐-09의 마지막 방패",
    backgroundSummary: "소버린 점령지에서 살아 돌아온 원정대장입니다. 기계 군단의 움직임을 훤히 꿰고 있어, 적이 포위망을 좁히기 전에 먼저 퇴로를 엽니다.",
    storyEntries: [
      { title: "구조 기록", text: "무너진 수송로에서 혼자 피난 행렬의 뒤를 지키다 레아의 구조 신호에 응답했습니다." },
      { title: "현재 임무", text: "소버린의 추론핵을 하나씩 파괴하며 연락이 끊긴 생존자 거점들을 다시 잇고 있습니다." },
    ],
  },
  mika: {
    id: "mika",
    name: "MIKA",
    koreanName: "미카",
    role: "고속 난전 · 연쇄 섬멸",
    weaponName: "프리즘 링블레이드",
    description: "적 한가운데 파고들어 분홍빛 링블레이드를 튕기며 여러 적을 연달아 벱니다.",
    portraitAssetKey: "mikaPortrait",
    accent: "magenta",
    unlockRegionId: "wrong-engine-core",
    unlockRegionName: "오답 엔진 중앙로",
    unlockDescription: "오답 엔진 중앙로를 처음 해방하면 합류",
    traitName: "연쇄 굴절",
    traitDescription: "스킬을 맞히면 4초 동안 헤일로가 적에게 맞고 튕겨 나갑니다. 적이 하나만 남으면 같은 적을 다시 공격합니다.",
    backgroundTitle: "프리즘 잔광의 생존자",
    backgroundSummary: "오답 엔진 깊숙한 곳에서 구조된 전투원입니다. 한창 농담을 던지다가도 적의 에너지 흐름이 바뀌면 가장 먼저 알아챕니다.",
    storyEntries: [
      { title: "첫 조우", text: "구조대가 봉쇄 구역에 도착했을 때, 미카는 이미 분홍빛 고리로 기계 군단의 포위망을 뚫고 있었습니다." },
      { title: "합류 이후", text: "적이 몰려오면 동료들보다 한발 앞서 뛰어듭니다. 미카가 대열을 흩어 놓으면 뒤따르던 대원들이 길을 엽니다." },
    ],
  },
  vesper: {
    id: "vesper",
    name: "VESPER",
    koreanName: "베스퍼",
    role: "정밀 저격 · 기동 사격",
    weaponName: "폴딩 레일 피스톨",
    description: "재빨리 자리를 바꿔 사격 각도를 확보하고 압축 레일탄으로 가장 위협적인 적부터 쓰러뜨립니다.",
    portraitAssetKey: "vesperPortrait",
    accent: "amber",
    unlockRegionId: "abyssal-archive",
    unlockRegionName: "심해 기록고",
    unlockDescription: "심해 기록고를 처음 해방하면 합류",
    traitName: "제로 벡터",
    traitDescription: "벡터 스텝으로 적을 통과하면 다음 사격이 락 랜스로 바뀝니다. 제로 마크 안에서는 레일 버스트의 피해가 75% 늘고 락 랜스의 피해는 2.5배가 됩니다.",
    backgroundTitle: "심해 기록고의 황금 궤적",
    backgroundSummary: "침수된 기록 도시에서 홀로 활동하던 저격수입니다. 소버린이 기록에서 지워 버린 도시들을 좌표 하나씩 되짚어 찾아냈습니다.",
    storyEntries: [
      { title: "감시망 추적", text: "심해 기록고 맨 아래층에서 침몰한 예언자의 감시 신호를 거슬러 올라가며 마지막 좌표를 지켰습니다." },
      { title: "헤이븐-09 합류", text: "3구역을 해방한 뒤 이지스의 제안을 받아들였습니다. 이제는 동료들이 건널 길을 멀리서 엄호합니다." },
    ],
  },
  nox: {
    id: "nox",
    name: "NOX",
    koreanName: "녹스",
    role: "전술 심사 · 표식 처형",
    weaponName: "판결식 모노와이어",
    description: "적에게 영장 표식을 남깁니다. 표식 사이에 모노와이어를 걸어 여러 표적을 한 번에 처형합니다.",
    portraitAssetKey: "noxPortrait",
    accent: "red",
    unlockRegionId: "neon-foundry",
    unlockRegionName: "네온 주조구",
    unlockDescription: "네온 주조구를 처음 해방하면 합류",
    traitName: "검은 장부",
    traitDescription: "검열 격자나 적색 영장을 맞힌 뒤 5초 안에 영장 세 개를 연결하면 표적 사이의 판결선이 강화됩니다.",
    backgroundTitle: "말소 명령을 거부한 심사관",
    backgroundSummary: "소버린 중앙 전술심사국에서 기록을 관리했습니다. 민간 구역을 지우라는 명령에 첨부된 증거가 조작된 걸 알고 원본 장부를 들고 탈출했습니다.",
    storyEntries: [
      { title: "검은 장부", text: "지워진 작전 기록을 복원하자 소버린이 작전을 승인할 때마다 숨겨 온 민간인 피해 내역이 드러났습니다." },
      { title: "헤이븐-09 합류", text: "네온 주조구의 봉쇄가 풀리자 원본 장부를 헤이븐-09에 넘겼습니다. 지금은 원정대의 전술 심사관입니다." },
    ],
  },
  yuna: {
    id: "yuna",
    name: "YUNA",
    koreanName: "유나",
    role: "관통 사격 · 구조 지원",
    weaponName: "공명 작살총",
    description: "작살로 적을 꿰뚫고 음파로 주변을 공격합니다. 탐색 부표 안으로 적을 모으면 견인 파도가 더 강해집니다.",
    portraitAssetKey: "yunaPortrait",
    accent: "teal",
    unlockRegionId: null,
    unlockRegionName: "잔향 구조전",
    unlockDescription: "기지에서 잔향 구조전 세 구간을 모두 마치면 합류",
    traitName: "해류 메아리",
    traitDescription: "작살을 네 번 맞힐 때마다 표적 주위로 음파가 퍼집니다. 공명 중에는 메아리가 두 배로 빨리 차오릅니다.",
    backgroundTitle: "잡음 속의 노크를 듣는 사람",
    backgroundSummary: "침수 도시의 해저 통신사이자 구조 엔지니어입니다. 고래 울음 사이에서 누군가 피난 캡슐을 두드리는 소리를 가려냈습니다. 지금도 새벽마다 같은 주파수로 안부를 묻습니다.",
    storyEntries: [
      { title: "수신 일지", text: "유나는 ‘잡음’으로 분류된 녹음을 따로 모아 둡니다. 똑, 똑… 똑. 어느 날 그중 하나에서 누군가 한 박자 쉬어 가며 두드리는 소리를 들었습니다." },
      { title: "구조 장비", text: "작살총 손잡이의 노란 스위치를 누르면 구조용 밧줄 끝에 불이 들어옵니다. 어두운 물속에서도 잡을 곳을 찾도록 유나가 직접 달았습니다." },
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
