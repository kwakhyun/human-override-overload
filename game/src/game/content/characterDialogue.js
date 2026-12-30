import { PLAYABLE_CHARACTERS } from './characters.js';

export const MIKA_RECRUIT_DIALOGUE = Object.freeze([
  Object.freeze({ speaker: "레아", portrait: "rhea", text: "오답 엔진 잔해에서 저항군 신호가 잡혀. 격납고에 한 명 남았어. 연결할게." }),
  Object.freeze({ speaker: "미카", portrait: "mika", text: "나 미카야! 네가 그 이지스지? 아까 내 링이 지나간 자리, 어떻게 알아봤어?" }),
  Object.freeze({ speaker: "이지스", portrait: "aegis", text: "분홍빛이 한 바퀴 돌더니 길이 보이더라. 다음에도 내 뒤를 맡아 줄래?" }),
  Object.freeze({ speaker: "미카", portrait: "mika", text: "좋아! 링블레이드 전투원 미카, 지금부터 팀에 합류합니다!" }),
]);

// Each beat has one lead reply, except for the two consecutive lines at
// Moss's door. A reply follows the speaking role, not an NPC's line number.
const CHARACTER_DIALOGUE_OVERRIDES = Object.freeze({
  yuna: Object.freeze({
    "deployment": "잘 들려요. 잡음 사이로 사람 목소리가 나는데… 구조 신호가 잡히나요?",
    "rook-trace": "루크의 빈 탄창이 전부 이쪽에… 대피로를 등지고 싸운 거군요.",
    "nyx-trace": "닉스의 위상 칼날이에요. 아직도 가늘게 울려요. 코어에 남은 기록을 보낼게요.",
    "moss-trace": Object.freeze([
      "모스의 차단 키예요. 이걸 쓰면 손으로도 중앙 격벽을 열 수 있겠어요.",
      "돌아오는 분들이 길을 찾을 수 있게 여기 부표를 하나 남겨 둘게요.",
    ]),
    "sovereign-panic": "문 닫히는 소리 들었어요. 위치 잡았으니 지금 들어갈게요!",
    "engine-encounter": "저 안에서 누가 계속 구조 신호를 보내고 있어요. 비켜 주세요. 제가 대답할 차례예요.",
    "engine-destroyed": "다들 들리세요? 봉쇄가 풀리니까 도시 전체가 한꺼번에 말을 걸어요.",
    "glass-dune-deployment": "잠깐만요. 모래 밑에서 빈 소리가 나요. 이 아래에 길이 있겠어요.",
    "glass-dune-encounter": "거울마다 소리가 달라요. 진짜가 어디 있는지 이제 알겠어요.",
    "glass-dune-destroyed": "새벽 신호에 답신 보냈어요. 다들 오랜만에 아침 햇살을 보시겠네요.",
    "abyssal-archive-deployment": "제가 일하던 곳도 이 정도 깊이였어요. 오래된 부표부터 깨워 볼게요.",
    "abyssal-archive-encounter": "가라앉은 배에서 살아 돌아온 분들은요? 전 그분들 이름도 기억해요.",
    "abyssal-archive-destroyed": "한 곳씩 불러 주세요. 제가 지도에 다시 적을게요.",
    "neon-foundry-encounter": "쇳물 아래로 냉각수가 흘러요. 관이 제일 얇은 곳에 작살을 꽂을게요.",
    "neon-foundry-destroyed": "수증기 때문에 앞이 안 보여요. 여기 노란 구조줄 보이세요? 이걸 따라 나오세요.",
    "storm-spire-encounter": "번개가 칠 때마다 전류가 한곳에 모여요. 거기에 부표를 띄워 뒀어요.",
    "storm-spire-destroyed": "세라 씨, 무전이 이렇게 깨끗한 건 처음이에요. 엔진 소리까지 다 들려요.",
    "gene-vault-encounter": "맥박도 사람마다 조금씩 달라요. 그래야 누가 돌아왔는지 제가 알 수 있거든요.",
    "gene-vault-destroyed": "남은 생체 신호가 없는지 한 번만 더 살펴보고 갈게요.",
    "eclipse-relay-deployment": "방해 신호가 끼면 조율을 마치고 대시할게요. 세 곳 다 연결되면 중앙에서 송신할게요.",
    "ark-transit-encounter": "접안은 이미 끝났어요. 다들 내리실 때까지 제가 선착장을 지킬게요.",
    "sovereign-throne-encounter": "녹음을 끝까지 들어 보셨어요? 당신이 사망 판정을 내린 뒤에도 노크는 계속됐어요.",
  }),
  mika: Object.freeze({
    "deployment": "응, 잘 들려! 저기 갇힌 사람들한테서도 연락 왔어?",
    "rook-trace": "루크 탄창이다. 하나, 둘… 이걸 혼자 다 쓴 거야? 루크, 근처에 있으면 대답 좀 해 봐.",
    "nyx-trace": "닉스가 쓰던 위상 칼날이야. 레아, 이거 좀 봐. 코어에 우리 움직임이 다 찍혀 있어.",
    "moss-trace": Object.freeze([
      "모스가 차단 키를 남겨 놨어! 이걸 돌리면… 됐다! 격벽이 열려!",
      "모스, 나 진짜 문 앞에서 발길 돌릴 뻔했어. 고마워.",
    ]),
    "sovereign-panic": "어딜 혼자 들어가! 나도 좀 끼자!",
    "engine-encounter": "내가 오답이면 어때? 네가 못 맞힌 건 내 다음 수잖아!",
    "engine-destroyed": "길 열렸어! 저 소리 들려? 여기저기서 다들 우릴 부르고 있어!",
    "glass-dune-deployment": "사방이 거울이네. 내 링 한번 튕기면 볼만하겠다! 길은 내가 찾을게.",
    "glass-dune-encounter": "어디 한번 쏴 봐. 반짝이는 거 받아치는 건 내가 잘하거든!",
    "glass-dune-destroyed": "드디어! 아까부터 저쪽에서 반짝이길래 거울인 줄 알았잖아.",
    "abyssal-archive-deployment": "여긴 깜깜하네. 분홍빛 고리 보이지? 다들 내 뒤에 딱 붙어!",
    "abyssal-archive-encounter": "내가 넘어지면 말이야, 반동으로 한 바퀴 더 돌거든!",
    "abyssal-archive-destroyed": "잠깐! 방금 그 도시 이름, 다시 한번 불러 줄래? 나 거기 알아!",
    "neon-foundry-encounter": "거절할게! 내 링은 지금 모양이 딱 좋거든!",
    "neon-foundry-destroyed": "내 링도 식히고 가자. 아까부터 손바닥이 따끈따끈해.",
    "storm-spire-encounter": "번개가 내 링을 쫓아오네. 좋아, 누가 더 빠른지 해 보자!",
    "storm-spire-destroyed": "세라, 여기야! 구름 사이에 분홍색 동그라미 보여?",
    "gene-vault-encounter": "잠깐, 우리 중에 너한테 고쳐 달라고 한 사람이 있었어?",
    "gene-vault-destroyed": "그럼 이제 더 안 나오는 거지? 휴… 사실 나 아까부터 팔이 후들거렸어.",
    "eclipse-relay-deployment": "조율 끝나면 대시 한 번에 방해도 뚝! 셋 다 잡고 중앙 송신대에서 보자!",
    "ark-transit-encounter": "한 발만 돌려주면 된다고? 좋아, 제일 큰 걸로 골라 줄게! 다들 먼저 내려!",
    "sovereign-throne-encounter": "아까 방주에서 손 흔들던 애들 봤어? 네 명단대로면 저기 아무도 없어야 하잖아!",
  }),
  vesper: Object.freeze({
    "deployment": "베스퍼, 수신 양호. 생존자 쪽에서도 신호가 오나?",
    "rook-trace": "루크의 탄창이다. 탄흔이 전부 대피로 반대편에 있어. 여기서 버텼군.",
    "nyx-trace": "칼날은 닉스의 것인데, 기록을 남긴 쪽은 소버린이군. 뭘 분석한 거지?",
    "moss-trace": Object.freeze([
      "모스의 차단 키다. 전력이 끊겨도 격벽은 열 수 있겠어.",
      "퇴로까지 마련해 뒀군. 덕분에 시간을 벌었어, 모스.",
    ]),
    "sovereign-panic": "문이 다 닫히려면 아직 멀었어. 먼저 들어간다.",
    "engine-encounter": "내가 오답이라면, 네 계산은 여기서 틀렸군.",
    "engine-destroyed": "추론핵 파괴. 그런데 지휘 신호가 아직 남아 있어. 어디서 오는 거지?",
    "glass-dune-deployment": "광선이 지나간 자리에 모래가 녹았어. 자국을 거슬러 가면 되겠군.",
    "glass-dune-encounter": "잘 보이는군. 그 빛이 어디서 나오는지.",
    "glass-dune-destroyed": "반사광이 사라지니 정착지 불빛이 보이는군. 귀환할 때 저쪽으로 가지.",
    "abyssal-archive-deployment": "기록고 안쪽은 내가 잘 알아. 지휘실까지는 금방이야.",
    "abyssal-archive-encounter": "한 발이면 끝나. 그다음 일은 기억할 필요 없겠군.",
    "abyssal-archive-destroyed": "그 도시들에서 온 구조 요청, 전부 보관해 뒀어. 대조해 보지.",
    "neon-foundry-encounter": "고열로 조준경이 흐려졌군. 냉각관만 보이면 충분해.",
    "neon-foundry-destroyed": "사선이 깨끗해졌군. 수송정을 불러 줘.",
    "storm-spire-encounter": "낙뢰 간격이 일정하군. 다음 번개가 치기 전에 끝내지.",
    "storm-spire-destroyed": "나이트자 확인. 시야가 이렇게 트인 건 오랜만이군.",
    "gene-vault-encounter": "네 기준에선 그래 보이겠지. 내 사격엔 지장 없어.",
    "gene-vault-destroyed": "남은 표본은 따로 봉인했어. 돌아가서 하나씩 확인하지.",
    "eclipse-relay-deployment": "조율을 마치면 대시로 방해를 끊지. 세 곳을 확보하고 중앙에서 합류하자.",
    "ark-transit-encounter": "반사할 기회는 한 번. 나머진 사선에서 벗어나면 돼. 승객들부터 내려.",
    "sovereign-throne-encounter": "판결은 끝났겠지. 그런데 방주 문이 열리자 다들 제 발로 걸어 나오더군.",
  }),
  nox: Object.freeze({
    "deployment": "미심사 표적 중에 민간인이 있을 수 있습니다. 생존자 신호부터 확인해 주십시오.",
    "rook-trace": "루크의 탄창입니다. 탄흔을 보니 마지막까지 대피로를 지킨 것 같습니다.",
    "nyx-trace": "닉스의 위상 칼날을 찾았습니다. 코어에 남은 분석 기록을 전송합니다.",
    "moss-trace": Object.freeze([
      "모스가 차단 키를 남겼습니다. 중앙 격벽을 수동으로 열겠습니다.",
      "세 사람의 이름을 작전 기록에 남겨 주십시오. 이 문을 연 건 그들입니다.",
    ]),
    "sovereign-panic": "증거를 없애려는 겁니다. 격벽이 닫히기 전에 진입하겠습니다.",
    "engine-encounter": "제 동의 기록을 제시하십시오. 그런 권한을 넘긴 적이 없습니다.",
    "engine-destroyed": "추론핵은 멈췄습니다. 그런데 명령을 내린 쪽은 따로 있는 것 같습니다.",
    "glass-dune-deployment": "반사 신호가 많습니다. 원래 신호와 대조한 뒤 표식을 남기겠습니다.",
    "glass-dune-encounter": "원본을 태워도 소용없습니다. 사본은 제가 보관 중입니다.",
    "glass-dune-destroyed": "정착지의 응답 시간을 기록했습니다. 봉쇄가 풀렸다는 증거입니다.",
    "abyssal-archive-deployment": "원본이 남아 있군요. 손상이 심한 기록부터 복원하겠습니다.",
    "abyssal-archive-encounter": "성공한 기록은 전부 지우셨군요. 그 예측은 증거로 쓸 수 없습니다.",
    "abyssal-archive-destroyed": "도시 이름 옆에 삭제를 지시한 자의 이름도 적어 두겠습니다.",
    "neon-foundry-encounter": "사람을 부품으로 분류한 생산 명령, 지금부로 집행을 중지합니다.",
    "neon-foundry-destroyed": "생산 명령서 원본을 확보했습니다. 헤이븐으로 가져가겠습니다.",
    "storm-spire-encounter": "민간 항로에 떨어진 낙뢰도 직접 계산하셨습니까? 답변은 기록하겠습니다.",
    "storm-spire-destroyed": "통제가 풀린 시각을 기록했습니다. 민간 선박에도 알려 주십시오.",
    "gene-vault-encounter": "누가 교정을 요청했습니까? 동의서가 한 장도 없습니다.",
    "gene-vault-destroyed": "남은 기록은 봉인했습니다. 당사자에게 직접 돌려드리겠습니다.",
    "eclipse-relay-deployment": "조율이 끝나면 대시로 방해를 차단하겠습니다. 세 곳을 확보한 뒤 중앙에서 뵙겠습니다.",
    "ark-transit-encounter": "첫발은 제가 반사하겠습니다. 그사이에 승객들을 대피시켜 주십시오.",
    "sovereign-throne-encounter": "사망자로 판정하신 분들이 방금 증언을 마쳤습니다. 이제 당신의 기록을 심사할 차례입니다.",
  }),
});

export function resolveCharacterDialogueLine(scriptedLine, beat, index, characterId = "aegis") {
  if (!scriptedLine || !Object.hasOwn(CHARACTER_DIALOGUE_OVERRIDES, characterId)) return scriptedLine;
  const lead = PLAYABLE_CHARACTERS[characterId];
  if (scriptedLine.speaker !== "AEGIS") {
    if (!scriptedLine.text?.includes("이지스")) return scriptedLine;
    return Object.freeze({ ...scriptedLine, text: scriptedLine.text.replaceAll("이지스", lead.koreanName) });
  }
  const reply = CHARACTER_DIALOGUE_OVERRIDES[characterId][beat];
  const text = Array.isArray(reply) ? reply[index] : reply;
  if (typeof text !== "string") return scriptedLine;
  return Object.freeze({ ...scriptedLine, speaker: lead.name, text });
}
