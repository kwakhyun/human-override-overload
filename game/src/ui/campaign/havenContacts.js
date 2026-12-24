import { DEFAULT_FLIGHT_PLAN_ID, getFlightPlan } from '../../game/content/flightOperations.js';
import { PLAYABLE_CHARACTERS } from '../../game/content/characters.js';

// Keep IDs in sync with the four station hosts. Sera's save ID is still "lark".
const STATIONS = Object.freeze({
  hana: { art: 'researchLab', colour: '#93efff', short: '연구실' },
  ilya: { art: 'equipmentWorkshop', colour: '#ffc07c', short: '정비소' },
  lark: { art: 'dawn', colour: '#86ebff', short: '항공 지원' },
  rhea: { art: 'homeBase', colour: '#d5bdff', short: '스킬 교본' },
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
  return ['사용 스킬', 'Q · E · F · R'];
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
    '헤이븐에 온 걸 환영해. 저 불빛 하나하나가 아직 우리 신호를 기다리는 도시야.',
    '연구실에서 필요한 건 전장을 기록한 자료야. 첫 작전이 끝나면 나한테 가져와 줘.',
    '초반에는 적과 거리를 두고 움직여. 급할 때 쓸 대시는 한 번 남겨 두고.',
  ];
  if (cleared.includes('sovereign-throne')) return [
    '중앙 판결망이 꺼진 뒤로 수신기가 쉴 틈이 없어. 조용하던 도시들이 하나씩 응답을 보내고 있거든.',
    '네가 되찾은 기록을 다른 대원들과 나누고 있어. 다음엔 우리가 저 사람들을 맞으러 갈 차례야.',
  ];
  if (cleared.includes('eclipse-relay')) return [
    '중계항에 불이 들어왔어. 처음엔 잡음뿐이었는데, 이제는 승객들이 서로 이름을 부르는 소리까지 들려.',
    cleared.includes('ark-transit')
      ? '방주에서 내린 승객들이 남긴 기록을 정리하는 중이야. 마지막 문을 열 단서가 있을지도 몰라.'
      : '호송 중엔 선체와 대원의 상태를 따로 봐 줘. 방주가 튼튼해도 대원이 위험할 수 있어.',
  ];
  if (cleared.includes('abyssal-archive')) return [
    '심해 기록고에서 찾은 신호를 전투 예측 모델에 넣었어. 매번 같은 곳만 노리던 기계들이 먼저 움직이기 시작했거든.',
    '여기서 연구한 결과는 다음 출격에서도 남아. 남은 자료가 있으면 필요한 물자로 바꿔 갈 수도 있어.',
  ];
  return standard;
}
