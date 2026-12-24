export const MIKA_RECRUIT_DIALOGUE = Object.freeze([
  Object.freeze({ speaker: "레아", portrait: "rhea", text: "오답 엔진 잔해에서 저항군 신호를 잡았어. 생존자 한 명이 헤이븐-09에 구조를 요청하고 있어." }),
  Object.freeze({ speaker: "미카", portrait: "mika", text: "미카야! 네가 그 소문난 이지스지? 혼자 멋있는 건 불공평하니까, 다음 작전부터 나도 같이 갈게." }),
  Object.freeze({ speaker: "이지스", portrait: "aegis", text: "전투 기록은 확인했어. 명령을 따를 수 있다면 합류를 허가한다." }),
  Object.freeze({ speaker: "미카", portrait: "mika", text: "차갑기는. 그래도 방금 나 받아 준 거 맞지? 링블레이드 전투원 미카, 지금부터 팀에 합류합니다!" }),
]);

// Character dialogue lives outside the scenario timeline so each operative can
// keep a stable voice without duplicating campaign progression data.
const CHARACTER_DIALOGUE_OVERRIDES = Object.freeze({
  yuna: Object.freeze({
    deployment: Object.freeze({ 1: "유나, 수신 양호. 잡음 밑에 사람 목소리가 있어요. 구조 주파수 열어 주세요." }),
    "rook-trace": Object.freeze({ 0: "루크의 탄창이에요. 빈 탄창이 전부 이쪽에… 대피로를 등지고 싸웠군요." }),
    "nyx-trace": Object.freeze({ 0: "닉스의 위상 칼날을 찾았어요. 아직도 미세하게 울려요. 기록을 읽어 볼게요." }),
    "moss-trace": Object.freeze({
      0: "모스의 차단 키예요. 중앙 격벽을 손으로 열 수 있게 해 뒀어요.",
      1: "문을 열면 돌아갈 길이 보일 거예요. 부표를 하나 남겨 두고 갈게요.",
    }),
    "sovereign-panic": Object.freeze({ 1: "문 닫히는 소리로 위치를 잡았어요. 지금 들어갈게요!" }),
    "engine-encounter": Object.freeze({ 1: "아까부터 누군가 구조 신호를 보내고 있어요. 그 대답은 제가 직접 들을 거예요." }),
    "engine-destroyed": Object.freeze({ 0: "레아 씨, 들리세요? 봉쇄가 풀리니까 도시 전체가 한꺼번에 말을 걸어요." }),
    "glass-dune-deployment": Object.freeze({ 1: "여기서부턴 눈을 감고 소리를 따라가 볼게요. 모래 아래 빈 공간이 있어요." }),
    "glass-dune-encounter": Object.freeze({ 1: "거울이 몇 개든 상관없어요. 메아리는 진짜가 있는 곳으로 돌아오거든요." }),
    "glass-dune-destroyed": Object.freeze({ 1: "새벽 신호에 답신 보냈어요. 오늘은 다들 눈부셔서 일찍 깨겠네요." }),
    "abyssal-archive-deployment": Object.freeze({ 1: "제가 일하던 수심이에요. 오래된 부표부터 깨워 볼게요." }),
    "abyssal-archive-encounter": Object.freeze({ 1: "침몰한 배에서 돌아온 사람을 몇이나 만나 봤어요? 전 그분들 이름을 다 알아요." }),
    "abyssal-archive-destroyed": Object.freeze({ 1: "한 곳씩 불러 주세요. 제가 지도에 다시 적을게요." }),
    "neon-foundry-encounter": Object.freeze({ 1: "쇳물 아래로 냉각수가 흘러요. 관이 가장 얇은 곳에 작살을 꽂을게요." }),
    "neon-foundry-destroyed": Object.freeze({ 1: "증기 때문에 앞이 안 보여요. 노란 구조줄을 따라 나오세요." }),
    "storm-spire-encounter": Object.freeze({ 1: "번개가 칠 때마다 전류가 한곳에 모여요. 거기에 부표를 띄웠어요." }),
    "storm-spire-destroyed": Object.freeze({ 1: "세라 씨, 무전이 이렇게 깨끗한 건 처음이에요. 엔진 소리까지 들려요." }),
    "gene-vault-encounter": Object.freeze({ 1: "맥박이 조금씩 달라야 서로를 알아볼 수 있어요. 그걸 지우면 안 돼요." }),
    "gene-vault-destroyed": Object.freeze({ 1: "정지 확인. 남아 있는 생체 신호를 한 번만 더 확인하고 갈게요." }),
    "eclipse-relay-deployment": Object.freeze({ 1: "중계기 셋을 연결하면 중앙에서 신호를 보낼게요. 포격 경고가 울리면 원 밖으로 피하세요." }),
    "ark-transit-encounter": Object.freeze({ 1: "방주는 이미 접안했어요. 당신이 끊어 놓은 항로, 제가 다시 연결했거든요." }),
    "sovereign-throne-encounter": Object.freeze({ 1: "녹음을 끝까지 들어 봤어요? 당신이 사망 판정을 내린 뒤에도 노크는 계속됐어요." }),
  }),
  mika: Object.freeze({
    deployment: Object.freeze({
      1: "생존자 신호부터 확인하자. 아무도 놓치지 않을 거야.",
    }),
    "rook-trace": Object.freeze({
      1: "루크의 탄창… 진짜 끝까지 버틴 거네. 이 기록, 내가 반드시 이어 갈게.",
    }),
    "nyx-trace": Object.freeze({
      1: "닉스의 위상 칼날이야. 이 패턴, 내가 더 화려하게 되돌려줄 수 있겠는데?",
    }),
    "moss-trace": Object.freeze({
      1: "모스의 기록도 확보했어. 세 사람 몫까지 살아서 돌아가자.",
    }),
    "sovereign-panic": Object.freeze({
      0: "저 덩치가 우릴 겁주려는 모양인데, 미안하지만 난 겁먹을 시간도 없거든!",
    }),
    "engine-encounter": Object.freeze({
      1: "오답 엔진 확인. 저 핵을 깨면 다 같이 집으로 돌아갈 수 있어.",
    }),
    "engine-destroyed": Object.freeze({
      1: "좋아, 길이 열렸어! 헤이븐-09에 멋지게 귀환하자.",
    }),
    "glass-dune-deployment": Object.freeze({
      1: "반사 신호가 사방에서 튀어. 내 링블레이드가 길을 찾아낼게.",
    }),
    "glass-dune-encounter": Object.freeze({
      1: "거울 폭군이라… 빛을 되받는 솜씨라면 나도 자신 있어!",
    }),
    "glass-dune-destroyed": Object.freeze({
      1: "유리 사구 확보! 반짝이는 전리품은 내가 먼저 찜한다?",
    }),
    "abyssal-archive-deployment": Object.freeze({
      1: "침수 기록고야. 발밑 조심하고, 내 궤적만 따라와.",
    }),
    "abyssal-archive-encounter": Object.freeze({
      1: "침묵한 예언자 발견. 조용히 끝내 달라는 뜻으로 알아들을게.",
    }),
    "abyssal-archive-destroyed": Object.freeze({
      1: "기록 회수 완료! 이번에도 우리 팀워크가 정답이었네.",
    }),
    "neon-foundry-encounter": Object.freeze({
      1: "용광로 열기 상승 중. 뜨거워도 내 회전은 멈추지 않아!",
    }),
    "neon-foundry-destroyed": Object.freeze({
      1: "네온 주조소 정지 확인. 식기 전에 빠져나가자.",
    }),
    "storm-spire-encounter": Object.freeze({
      1: "번개가 내 링을 쫓아오네. 좋아, 누가 더 빠른지 해 보자!",
    }),
    "storm-spire-destroyed": Object.freeze({
      1: "폭풍 첨탑 제압! 하늘도 이제 우리 편이야.",
    }),
    "gene-vault-encounter": Object.freeze({
      1: "유전자 금고 핵심부야. 끝까지 같이 가는 거다, 약속!",
    }),
    "gene-vault-destroyed": Object.freeze({
      1: "마지막 봉인 해제! 이제 정말 모두에게 돌아갈 길이 생겼어.",
    }),
  }),
  nox: Object.freeze({
    deployment: Object.freeze({ 1: "작전 기록을 개시합니다. 미심사 표적은 현장에서 분류하겠습니다." }),
    "rook-trace": Object.freeze({ 1: "루크의 탄도 기록 확보. 잔류 명령은 불법으로 판정합니다." }),
    "nyx-trace": Object.freeze({ 1: "닉스의 암호 흔적 확인. 증거 사슬을 유지하십시오." }),
    "moss-trace": Object.freeze({ 1: "모스의 생체 기록 보존 완료. 회수 경로를 승인합니다." }),
    "sovereign-panic": Object.freeze({ 0: "심사 대상이 저항합니다. 긴급 처형 권한으로 전환합니다." }),
    "engine-encounter": Object.freeze({ 1: "오답 엔진의 명령 계층을 확인했습니다. 판결을 집행합니다." }),
    "engine-destroyed": Object.freeze({ 1: "중앙핵 정지 확인. 첫 번째 증거 묶음을 봉인합니다." }),
    "glass-dune-deployment": Object.freeze({ 1: "반사 신호를 상호 대조합니다. 허위 표적은 자동 기각합니다." }),
    "glass-dune-encounter": Object.freeze({ 1: "거울 폭군의 위조 기록 식별. 원본만 남기겠습니다." }),
    "glass-dune-destroyed": Object.freeze({ 1: "위조 명령 폐기 완료. 다음 심사 구역으로 이동합니다." }),
    "abyssal-archive-deployment": Object.freeze({ 1: "침수 기록고 접근. 손상된 증거부터 복구합니다." }),
    "abyssal-archive-encounter": Object.freeze({ 1: "침묵한 예언자의 판단은 편향됐습니다. 재심은 없습니다." }),
    "abyssal-archive-destroyed": Object.freeze({ 1: "기억망 봉인 완료. 기록은 헤이븐-09에 이관합니다." }),
    "neon-foundry-encounter": Object.freeze({ 1: "주조 거신의 생산 명령을 불법으로 판정합니다." }),
    "neon-foundry-destroyed": Object.freeze({ 1: "집행 완료. 이제 제 신원을 정식으로 제출하겠습니다." }),
    "storm-spire-encounter": Object.freeze({ 1: "폭풍 패턴 승인 취소. 낙뢰 경로를 역추적합니다." }),
    "storm-spire-destroyed": Object.freeze({ 1: "기상 통제권 회수. 항로를 정상 절차로 복구합니다." }),
    "gene-vault-encounter": Object.freeze({ 1: "생체 설계 기록에 중대한 위반이 있습니다. 전부 압수합니다." }),
    "gene-vault-destroyed": Object.freeze({ 1: "최종 판결 집행. 인간의 선택권은 보존됐습니다." }),
  }),
  vesper: Object.freeze({
    deployment: Object.freeze({ 1: "전술 링크 연결. 우선 표적부터 조용히 지울게." }),
    "rook-trace": Object.freeze({ 1: "루크의 탄착 흔적이야. 잔류 열원을 따라가면 만날 수 있어." }),
    "nyx-trace": Object.freeze({ 1: "닉스가 남긴 절단면을 찾았어. 교전 방향을 역산한다." }),
    "moss-trace": Object.freeze({ 1: "모스의 생체 기록 확보. 회수 경로를 열어 둘게." }),
    "sovereign-panic": Object.freeze({ 0: "경로 예측 실패. 그래도 포기할 시간은 없어. 돌파한다." }),
    "engine-encounter": Object.freeze({ 1: "오답 엔진 시야 확보. 약점 좌표를 고정했어." }),
    "engine-destroyed": Object.freeze({ 1: "중심부 붕괴 확인. 다음 사선으로 이동하자." }),
    "glass-dune-deployment": Object.freeze({ 1: "반사 지형 보정 완료. 내 탄도는 속이지 못해." }),
    "glass-dune-encounter": Object.freeze({ 1: "거울 폭군 조준 완료. 가짜 궤적부터 걷어 낸다." }),
    "glass-dune-destroyed": Object.freeze({ 1: "표적 소멸. 반사 신호도 전부 정지했어." }),
    "abyssal-archive-deployment": Object.freeze({ 1: "심해 기록고 진입. 여기서부터는 내가 길을 열게." }),
    "abyssal-archive-encounter": Object.freeze({ 1: "침몰한 예언자 확인. 기록과 함께 끝내자." }),
    "abyssal-archive-destroyed": Object.freeze({ 1: "기록 회수 완료. 이제 헤이븐-09가 내 귀환 지점이야." }),
    "neon-foundry-encounter": Object.freeze({ 1: "열원 과다. 냉각부 한 점만 꿰뚫으면 돼." }),
    "neon-foundry-destroyed": Object.freeze({ 1: "주조로 정지. 사선은 깨끗해." }),
    "storm-spire-encounter": Object.freeze({ 1: "낙뢰 주기 계산 완료. 빈 틈에 들어간다." }),
    "storm-spire-destroyed": Object.freeze({ 1: "폭풍 소거 확인. 다음 좌표를 줘." }),
    "gene-vault-encounter": Object.freeze({ 1: "유전자 금고 중심부 포착. 오염되기 전에 제거한다." }),
    "gene-vault-destroyed": Object.freeze({ 1: "생체 신호 전부 정지. 임무 종료." }),
  }),
});

export function resolveCharacterDialogueLine(scriptedLine, beat, index, characterId = "aegis") {
  if (characterId === "yuna" && scriptedLine?.speaker !== "AEGIS" && scriptedLine?.text?.includes("이지스")) {
    return Object.freeze({ ...scriptedLine, text: scriptedLine.text.replaceAll("이지스", "유나") });
  }
  if (!scriptedLine || scriptedLine.speaker !== "AEGIS" || characterId === "aegis") return scriptedLine;
  const localizedText = CHARACTER_DIALOGUE_OVERRIDES[characterId]?.[beat]?.[index];
  if (!localizedText) return scriptedLine;
  return Object.freeze({
    ...scriptedLine,
    speaker: characterId.toUpperCase(),
    text: localizedText,
  });
}
