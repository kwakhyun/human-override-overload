// One plan drives both the invasion schedule and the advance intel on the map.
// The digits are zero-based lane indices, read left to right as a repeating formation.
const fronts = [
  [
    ["외곽 정찰", "102102", "중앙을 시작으로 양옆에 포탑을 배치하세요."],
    ["서측 돌파", "00210012", "서쪽 길로 몰려오는 적을 연쇄 전격으로 공격하세요."],
    ["동측 장갑대", "22021201", "동쪽 장갑병은 장갑 관통탄으로 상대하세요."],
    ["중앙 질주", "11102102", "길이 만나는 곳에 감속 방벽을 세우세요."],
    ["원거리 교란", "02012102", "보라색 조준선이 뜨면 저격수를 눌러 집중 사격하세요."],
    ["코어 파괴자", "102021", "워커가 주포를 충전하면 집중 사격으로 끊으세요."],
  ],
  [
    ["양동 기습", "02020121", "동쪽과 서쪽에 포탑을 나눠 세우고 중앙을 지원하세요."],
    ["중앙 증원", "11102102", "중앙 길이 꺾이는 곳에 광역 포격을 배치하세요."],
    ["서쪽 봉쇄", "00012120", "서측의 장갑병을 관통탄으로 저지하세요."],
    ["우회 침투", "22022011", "남동쪽에서 길이 만나는 곳에 감속 방벽을 세우세요."],
    ["연쇄 교란", "12101022", "정예를 격파해 지휘 에너지를 모으세요."],
    ["저격 편대", "20120110", "보라색 조준선이 보이면 EMP로 저격을 막으세요."],
    ["중앙 쐐기", "11102021", "적이 모이면 궤도 포격을 요청하세요."],
    ["정전 돌파", "20120102", "워커의 주포 충전을 끊은 뒤 정예부터 처치하세요."],
  ],
  [
    ["선봉 강습", "10200112", "남쪽 두 합류 지점에 먼저 포탑을 세우세요."],
    ["동쪽 공세", "22012210", "전격과 범위 공격으로 동쪽을 봉쇄하세요."],
    ["장갑 선봉", "00101002", "서쪽 포탑을 강화하고 표적을 ‘강적’으로 바꾸세요."],
    ["이중 포위", "22000211", "동쪽과 서쪽에서 적이 모이는 곳을 포격하세요."],
    ["교차 전류", "10101212", "여러 포탑이 함께 쏠 수 있는 길목에 감속 방벽을 세우세요."],
    ["야간 교란", "20011212", "진입로가 겹치는 곳에 연쇄 전격을 배치하세요."],
    ["정예 공수", "21200201", "정예가 나타날 때마다 눌러서 집중 사격하세요."],
    ["협공 돌파", "00221110", "중앙 장갑대와 양옆의 저격을 동시에 저지하세요."],
    ["최후의 예비대", "10120112", "다음 공세 때 주포 두 발을 막을 지휘 에너지를 남겨 두세요."],
    ["쌍둥이 공성포", "02012102", "동쪽과 서쪽에서 오는 워커의 주포 충전을 모두 끊으세요."],
  ],
];

export function defensePlan(stage, waveIndex) {
  const [name, formation, tip] = fronts[stage.order - 1][waveIndex];
  const count = stage.waveCounts[waveIndex];
  const walkers = waveIndex === stage.waveCounts.length - 1 ? (stage.order === 3 ? 2 : 1) : 0;
  // A siege unit advances under cover, rather than after the escort is dead.
  const siegeAt = walkers ? Math.floor(count * .31) : -1;
  const lanes = [0,0,0], schedule = [];
  const interval = Math.max(.12, .52 - waveIndex * .035 - (stage.order - 1) * .04);
  for (let index = 0; index < count; ++index) {
    const siege = index >= siegeAt && index < siegeAt + walkers;
    const lane = siege ? (walkers === 1 ? 1 : index === siegeAt ? 0 : 2) : Number(formation[index % formation.length]);
    const beat = siege ? siegeAt : index;
    const burst = waveIndex < 1 ? beat : Math.floor(beat / 6) * 6 + beat % 6 * .74;
    lanes[lane]++;
    schedule.push({ pathIndex: lane, at: burst * interval, siege });
  }
  return { name, tip, schedule, lanes, walkers };
}

const decks = [
  [
    ["ricochet", "도약 탄심", "펄스탄이 근처의 다른 적에게 한 번 튕겨 원래 피해의 55%를 줍니다.", "pulseSentry"],
    ["conduction", "저온 전도", "아크 릴레이가 느려지거나 멈춘 적에게 65% 추가 피해를 줍니다.", "arcRelay"],
    ["supply", "보급 투하", "전술 자원 130과 지휘 에너지 25를 즉시 받습니다.", "supply"],
  ],
  [
    ["aftershock", "이중 폭심", "0.55초 뒤 같은 자리에서 한 번 더 폭발해 원래 피해의 60%를 줍니다.", "skyfireBattery"],
    ["overclock", "동기 가속", "모든 포탑의 공격 간격을 16% 줄입니다.", "pulseSentry"],
    ["uplink", "위성 채널", "궤도 포격에 필요한 지휘 에너지가 30으로, 재사용 대기시간이 11초로 줄어듭니다.", "orbitalStrike"],
  ],
  [
    ["dismantle", "분해 광선", "모든 공격이 정예와 공성 워커에게 35% 추가 피해를 줍니다.", "arcRelay"],
    ["deepFreeze", "극저온 펄스", "EMP로 적을 2초 더 멈춥니다. 재사용 대기시간은 14초로 줄어듭니다.", "aegisBastion"],
    ["bulkhead", "이중 격벽", "방벽 최대 내구도를 5 높이고 내구도 8을 즉시 회복합니다.", "supply"],
  ],
  [
    ["focus", "사격 지휘", "집중 사격 대상으로 지정한 적이 받는 피해가 65% 증가합니다.", "pulseSentry"],
    ["terminal", "최후 방어선", "침투로의 65% 이상을 통과한 적에게 45% 추가 피해를 줍니다.", "skyfireBattery"],
    ["link", "관제 연동", "모든 포탑의 사거리를 15% 늘리고 지휘 에너지를 최대로 채웁니다.", "orbitalStrike"],
  ],
].map(deck=>deck.map(([id,name,detail,art])=>Object.freeze({id,name,detail,art})));

export function protocolOptions(wavesCleared) {
  return wavesCleared > 0 && wavesCleared % 2 === 0 ? (decks[wavesCleared / 2 - 1] || []) : [];
}

export function applyDefenseProtocol(state, id) {
  const card = state.choices.find(candidate=>candidate.id===id);
  if (!card || state.finished || state.phase !== "intermission" || state.protocols.includes(id)) return false;
  state.protocols.push(id);
  state.choices = [];
  if(id==="supply") {
    state.credits += 130;
    state.commandPoints = Math.min(state.maxCommandPoints,state.commandPoints+25);
  }
  if(id==="bulkhead") {
    state.maxBaseHp += 5;
    state.baseHp = Math.min(state.maxBaseHp, state.baseHp+8);
  }
  if(id==="link")state.commandPoints = state.maxCommandPoints;
  state.events.push({type:"defenseProtocolInstalled",time:state.time,id,name:card.name});
  return true;
}
