// Player-facing advice follows REGION_BOSS_PATTERNS, not the legacy English
// flavour labels (which do not always describe the attacks used in combat).
import { TERMINAL_CAMPAIGN } from './terminalCampaign.js';
export const SORTIE_BRIEFINGS = Object.freeze({
  ...Object.fromEntries(Object.values(TERMINAL_CAMPAIGN).map(r => [r.id, { enemies: r.enemies, danger: r.danger, tip: r.tip }])),
  'wrong-engine-core': {
    enemies: '자폭 드론이 달려드는 동안 뒤에서 소총병과 저격수가 사격합니다.',
    danger: '보스가 돌진하면 옆으로 대시하세요. 몸체에 닿으면 큰 피해를 입습니다. 폭탄은 초록 고리가 뜨면 1번부터 누르세요.',
    tip: '냉각 탱크를 깨고 둔해진 적을 노리세요. 레벨이 오르면 화력과 회복을 함께 챙겨 두세요.',
  },
  'glass-dune': {
    enemies: '한곳에 멈추면 여러 저격수의 조준선이 한꺼번에 겹칩니다.',
    danger: '격자 모양의 공격선 사이로 폭발이 번져 피할 곳이 줄어듭니다.',
    tip: '수정 군집은 부수고 반사경 기둥은 돌아가세요. 보스가 격자를 펼치면 폭발 범위 밖에서 공격선 사이의 틈을 찾으세요.',
  },
  'abyssal-archive': {
    enemies: '자폭 드론이 떼로 몰려옵니다. 한곳에 오래 머물면 금세 포위됩니다.',
    danger: '나선형 탄막을 피하는 사이 바닥이 무너집니다. 보스가 끌어당기면 위험 범위에 다시 들어갈 수 있습니다.',
    tip: '낮은 서버 설비를 부숴 퇴로를 만드세요. 바닥에 경고가 뜨면 그 자리를 먼저 벗어난 뒤 탄막 사이로 빠져나오세요.',
  },
  'neon-foundry': {
    enemies: '중장갑 보병 뒤에서 원거리 병기가 공격합니다. 길목을 막은 적부터 쓰러뜨리세요.',
    danger: '보스가 전장을 휩쓸고 연달아 돌진합니다. 넓은 범위에 폭발을 일으키거나 시한폭탄을 설치하기도 합니다.',
    tip: '소형 용광로는 부수고 대형 프레스는 돌아가세요. 첫 돌진을 피해도 멈추지 마세요. 시한폭탄은 번호순으로 해제하세요.',
  },
  'storm-spire': {
    enemies: '빠른 비행 병기가 퇴로를 막고 멀리서 탄환이 날아옵니다. 옆으로 피할 공간을 남겨 두세요.',
    danger: '나선형 탄막과 격자 공격, 고리 공격 사이에 보스가 연달아 돌진합니다.',
    tip: '축전기를 부숴 길을 내고 코일 기둥은 돌아가세요. 보스전에서는 공격선과 고리 사이의 틈을 노리세요.',
  },
  'gene-vault': {
    enemies: '생체 병기가 달려드는 동안 뒤에서 사격이 이어집니다. 가까운 적을 유인하며 탄환을 피하세요.',
    danger: '보스가 끌어당기거나 바닥을 무너뜨립니다. 사방으로 퍼지는 탄막과 시한폭탄도 경계하세요.',
    tip: '배양조는 부수고 생체 기둥은 돌아가세요. 보스에게 끌려가면 발밑의 경고부터 확인한 뒤 탄막을 피하세요.',
  },
});
