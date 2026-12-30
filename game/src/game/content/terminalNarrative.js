const line = (art, speaker, text) => ({ art, speaker, text });
export const TERMINAL_STORY_ART = Object.freeze({
  eclipse: '/assets/overload/terminal-orbit/eclipse-relay/scene.webp',
  ark: '/assets/overload/terminal-orbit/ark-transit/scene.webp',
  throne: '/assets/overload/terminal-orbit/sovereign-throne/scene.webp',
});
export const TERMINAL_STORY_EPISODES = Object.freeze({
  'orbit-opening': { title: '아직 꺼지지 않은 창', subtitle: 'CHAPTER 04 · 종단 궤도권',
    requires: ['neon-foundry', 'storm-spire', 'gene-vault'], seen: 'orbit-opening-seen', lines: [
      line('eclipse','하나','생체 금고의 명단이랑 첨탑의 항로를 대조했어요. 실종자 몇 분이 아직 궤도 방주에 계세요. 지금도 구조 신호를 보내고 있어요.'),
      line('eclipse','세라','올라가는 건 문제없어. 방주를 어떻게 데려오느냐가 문제지. 일식 중계항의 송신대를 되찾으면 지상에서 방주를 유도할 수 있어.'),
      line('eclipse','베스퍼','중계기 세 곳을 확보하고 송신대를 지킨다. 쫓아오는 적만 상대하면 되겠군.'),
      line('eclipse','이지스','세라, 돌아올 땐 자리가 많이 필요할 거야. 명단에 없는 사람도 있을지 몰라.'),
    ] },
  'orbit-signal': { title: '응답까지 걸린 시간', subtitle: 'SECTOR 07 · 통신 복구',
    requires: ['eclipse-relay'], seen: 'orbit-signal-seen', lines: [
      line('eclipse','레아','중계기 세 곳 다 연결됐어. 잠깐, 잡음 사이로 사람 목소리가 들려. 방주야!'),
      line('ark','방주 통신','여기는 대피선 아크-17. 들립니다! …잠시만요. 승객들도 듣게 방송을 켰습니다. 한 번만 더 말씀해 주시겠습니까?'),
      line('ark','이지스','여기는 헤이븐-09 구조대. 신호 잘 받았어. 지금 데리러 갈게.'),
      line('ark','미카','저기 봐! 창문에 불이 하나씩 켜져. 우리도 불 좀 켜자. 저쪽에서도 보이게!'),
      line('ark','일리야','여기선 방주 추진기를 못 고쳐. 옆에 붙어서 유도해 줘. 위쪽 고속 항로엔 포격이 쏟아져. 아래쪽 정비 항로에선 선체를 수리할 수 있고.'),
    ] },
  'ark-arrival': { title: '명단 밖의 사람들', subtitle: 'SECTOR 08 · 방주 접안',
    requires: ['ark-transit'], seen: 'ark-arrival-seen', lines: [
      line('ark','세라','접안 완료. 선내 기압도 정상이야. 여기서부턴 내가 맡을게. 자, 한 분씩 천천히 내리세요.'),
      line('ark','녹스','방금 내리신 분들이 전부 사망자로 등록돼 있습니다. 소버린이 기록을 조작하고 항로를 폐쇄한 겁니다.'),
      line('throne','하나','원본이 있는 판결실에 들어가려면 인증 키 세 개가 필요해요. 기록, 생존, 판결. 인증고에서 하나씩 꺼내 중앙 접속대로 가져와 주세요.'),
      line('throne','베스퍼','승객들은 구조대에 맡겨. 다음 방주가 갇히기 전에 판결실부터 멈춰야지.'),
      line('throne','이지스','가자. 누가 살아 있는지 저 기계가 결정하게 둘 순 없어.'),
    ] },
  'human-verdict': { title: '돌아갈 권리', subtitle: 'FINALE · 인간의 응답',
    requires: ['sovereign-throne'], seen: 'human-verdict-seen', lines: [
      line('throne','소버린','판결 체계… 정지. 예외 개체에 적용할 기준이 없다.'),
      line('throne','녹스','이분들을 예외로 분류하셨군요. 한 분씩 이름을 불러 드리겠습니다.'),
      line('throne','하나','각 구역의 지휘망이 독립했어요. 아직 움직이는 병기는 있지만… 이제 중앙에서 폐기 명령을 내릴 수는 없어요.'),
      line('ark','미카','세라가 늦으면 저녁 안 남겨 둔대! 아, 오늘은 창가 자리 비워 둬야겠다. 지구를 처음 보는 사람도 있잖아.'),
      line('ark','베스퍼','보고서는 내가 쓰지. 첫 줄은 벌써 정했어. 구조 대상 전원 귀환.'),
      line('eclipse','이지스','헤이븐, 들려? 작전 끝났어. …우리도 돌아갈게.'),
    ] },
});

const beat = (...rows) => rows.map(([speaker, text]) => ({ speaker, text }));
export const TERMINAL_COMBAT_BEATS = Object.freeze({
  'eclipse-relay-deployment': beat(
    ['LARK', '서쪽은 원 한가운데서 버텨. 동쪽은 바깥쪽을 따라 돌고, 남쪽은 양쪽 접점을 다 밟아.'],
    ['AEGIS', '조율을 마치면 대시로 방해를 끊을게. 세 곳 다 잡고 중앙 송신대에서 보자.'],
  ),
  'eclipse-relay-encounter': beat(
    ['HELIO JUDGE', '중계 권한 탈취 확인. 일식 심판을 개시한다.'],
    ['VESPER', '큰 원 안은 안전해. 보스 앞의 작은 원을 지키면 코어가 더 오래 열려.'],
    ['LARK', '반사할 수 있는 건 딱 한 발이야. 파란불에 패링해. 금색에 맞추면 대시도 바로 쓸 수 있어.'],
  ),
  'eclipse-relay-destroyed': beat(
    ['RHEA', '중계항 확보! 방주에서 응답이 왔어. 돌아오면 같이 듣자.'],
  ),
  'ark-transit-deployment': beat(
    ['ILYA', '방주 앞에 방패 표시 보이지? 포격이 오면 그 원 안에서 0.7초만 버텨. 늦겠다 싶으면 대시로 뛰어들어!'],
    ['MIKA', '위쪽은 포격을 막을 때마다 빨라진대. 아래쪽은 배 뒤에서 선체를 고칠 수 있고. 다들 벨트 꽉 매!'],
  ),
  'ark-transit-encounter': beat(
    ['CHRONO LEVIATHAN', '접안 허가 취소. 이탈 열차를 회수한다.'],
    ['AEGIS', '한 발은 반사할 수 있어. 나머진 내가 피할게. 승객들부터 대피시켜 줘.'],
    ['ILYA', '1번 선로가 식으면 그리로 돌아가. 0.4초만 버텨 주면 방주에 모아 둔 동력을 보내 줄게.'],
  ),
  'ark-transit-destroyed': beat(
    ['LARK', '승객들이 내리기 시작했어. 문이 열리기도 전에 다들 줄을 서 계시더라.'],
  ),
  'sovereign-throne-deployment': beat(
    ['NOX', '인증 키는 하나씩 중앙으로 옮기십시오. 돌아올 때 청록색 고리를 통과하면 키에 남은 힘을 쓸 수 있습니다.'],
    ['HANA', '접속까지 16초예요. 역류가 오면 작은 원으로 피하세요. 고리가 다 좁혀졌을 때 들어가면 저격까지 막을 수 있어요.'],
  ),
  'sovereign-throne-encounter': beat(
    ['NULL SOVEREIGN', '생존 판정은 끝났다. 어떤 증거로도 판결을 뒤집을 수 없다.'],
    ['AEGIS', '판결을 바꿔 달라고 온 게 아니야. 네가 다시는 판결을 못 내리게 하러 왔어.'],
  ),
  'sovereign-throne-destroyed': beat(
    ['RHEA', '중앙 판결망이 멈췄어. 다들 돌아와. 나머지 얘기는 헤이븐에서 듣고 싶어.'],
  ),
});
