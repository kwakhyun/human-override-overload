import { DEFAULT_FLIGHT_PLAN_ID, getFlightPlan } from '../../game/content/flightOperations.js';
import { PLAYABLE_CHARACTERS } from '../../game/content/characters.js';

// Keep IDs in sync with the four station hosts. Sera's save ID is still "lark".
const STATIONS = Object.freeze({
  hana: { art: 'researchLab', colour: '#93efff', short: '연구실' },
  ilya: { art: 'equipmentWorkshop', colour: '#ffc07c', short: '정비소' },
  lark: { art: 'dawn', colour: '#86ebff', short: '항공 지원' },
  rhea: { art: 'homeBase', colour: '#d5bdff', short: '기본 조작' },
});

export function stationFor(id) {
  return STATIONS[id] ?? STATIONS.rhea;
}

export function contactStatus(id, campaign) {
  const resources = campaign?.progression;
  if (id === 'hana') return ['연구 자료', resources?.researchData ?? 0];
  if (id === 'ilya') return ['장비 부품', resources?.equipmentParts ?? 0];
  if (id === 'lark') {
    const plan = getFlightPlan(campaign?.flightOperations?.activePlanId) || getFlightPlan(DEFAULT_FLIGHT_PLAN_ID);
    return ['적용 중', plan.koreanName];
  }
  return ['조작 안내', '이동 · 대시'];
}

export function contactDialogue(npc, campaign) {
  const lines = npc?.dialogue || [];
  const leader = PLAYABLE_CHARACTERS[campaign?.loadout?.characterId];
  const standard = leader && leader.id !== 'aegis'
    ? lines.map(line => line.replace(/^(AEGIS|이지스),/, leader.koreanName + ','))
    : lines;
  if (!campaign || npc?.id !== 'hana') return standard;
  const cleared = campaign.completedRegionIds || [];
  if (!cleared.includes('wrong-engine-core')) return [
    '헤이븐에 오신 걸 환영해요. 창밖에 불빛이 보이죠? 저 도시들이 우리 신호를 기다리고 있어요.',
    '첫 작전에서 돌아오면 연구실에 들러 주세요. 전투 기록을 보면 다음 공격을 예측할 수 있거든요.',
    '처음엔 적과 거리를 두세요. 대시는 포위됐을 때 빠져나올 수 있게 아껴 두고요.',
  ];
  if (cleared.includes('sovereign-throne')) return [
    '중앙 판결망이 꺼진 뒤로 수신기가 쉴 틈이 없어요. 소식이 끊겼던 도시들에서 하나둘 답이 오거든요.',
    '되찾은 기록은 대원들과 나눠 보고 있어요. 이제 우리가 저 사람들을 마중 나갈 차례네요.',
  ];
  if (cleared.includes('eclipse-relay')) return [
    '중계항에 불이 들어왔어요. 아까는 잡음뿐이었는데, 이젠 승객들이 서로 이름을 부르는 소리까지 들려요.',
    cleared.includes('ark-transit')
      ? '방주에서 내린 승객들이 남긴 기록을 살펴보고 있어요. 마지막 문을 열 단서가 있을지도 몰라요.'
      : '호송 중엔 방주를 지키느라 다친 줄도 모르기 쉬워요. 대원들 상태도 꼭 살펴 주세요.',
  ];
  if (cleared.includes('abyssal-archive')) return [
    '심해 기록고에서 찾은 신호를 예측 모델에 반영했어요. 기계들도 이젠 우리 움직임을 읽기 시작했거든요.',
    '연구 효과는 다음 작전에도 이어져요. 자료가 남으면 필요한 물자를 만드는 데 쓰셔도 돼요.',
  ];
  return standard;
}
