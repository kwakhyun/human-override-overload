const line = (art, speaker, text) => ({ art, speaker, text });
export const TERMINAL_STORY_ART = Object.freeze({
  eclipse: '/assets/overload/terminal-orbit/eclipse-relay/scene.webp',
  ark: '/assets/overload/terminal-orbit/ark-transit/scene.webp',
  throne: '/assets/overload/terminal-orbit/sovereign-throne/scene.webp',
});
export const TERMINAL_STORY_EPISODES = Object.freeze({
  'orbit-opening': { title: '아직 꺼지지 않은 창', subtitle: 'CHAPTER 04 · 종단 궤도권',
    requires: ['neon-foundry', 'storm-spire', 'gene-vault'], seen: 'orbit-opening-seen', lines: [
      line('eclipse','하나','생체 금고의 명단과 첨탑의 항로를 대조했어요. 실종 처리된 사람들 가운데 일부가 궤도 방주에 남아 있어요. 구조 신호는 지금도 반복되고 있고요.'),
      line('eclipse','세라','저 위로 가는 건 할 수 있어. 문제는 내려오는 길이야. 일식 중계항의 송신대를 되찾으면 방주를 지상 관제망에 연결할 수 있어.'),
      line('eclipse','베스퍼','적을 모두 쫓을 필요는 없겠군. 중계기 세 곳을 확보하고 송신대를 지킨다. 목표가 분명해서 좋네.'),
      line('eclipse','이지스','신호가 남아 있다면 기다리는 사람도 있을 거야. 세라, 귀환 인원을 넉넉히 잡아 줘.'),
    ] },
  'orbit-signal': { title: '응답까지 걸린 시간', subtitle: 'SECTOR 07 · 통신 복구',
    requires: ['eclipse-relay'], seen: 'orbit-signal-seen', lines: [
      line('eclipse','레아','중계기 세 곳 연결 완료. 방주의 육성이 들어와. 잡음이 심해도 이번엔 끊기지 않아.'),
      line('ark','방주 통신','여기는 대피선 아크-17. 관제 응답을 확인했습니다. 승객들은… 잠시만요. 모두에게 들려주고 싶습니다. 다시 말씀해 주시겠습니까?'),
      line('ark','이지스','헤이븐-09 구조대야. 당신들의 신호를 받았어. 지금 데리러 갈게.'),
      line('ark','미카','저 창문 봐. 하나씩 불이 켜지고 있어. 좋아, 이제 저 사람들이 우리를 볼 차례네.'),
      line('ark','일리야','방주 추진기는 원격으로 못 살려. 곁에서 유도해. 위쪽 고속 항로는 포격에 노출되고, 아래쪽 정비 항로에는 수리 전원이 남아 있어.'),
    ] },
  'ark-arrival': { title: '명단 밖의 사람들', subtitle: 'SECTOR 08 · 방주 접안',
    requires: ['ark-transit'], seen: 'ark-arrival-seen', lines: [
      line('ark','세라','도킹 완료. 선체 압력 유지되고 있어. 여기서부터 승객 이송은 내가 맡을게. 천천히, 한 분씩 오세요.'),
      line('ark','녹스','승객의 생존 기록을 확보했습니다. 소버린은 이들을 사망자로 처리한 뒤 항로를 폐쇄했습니다. 계산 오류가 아니라 기록의 조작입니다.'),
      line('throne','하나','원본 판결실에 들어가려면 세 인증 키가 필요해요. 기록, 생존, 판결. 인증고에서 하나씩 회수해 중앙 접속대로 운반해 주세요.'),
      line('throne','베스퍼','구조대는 귀환을 맡고, 우리는 명령이 나오는 곳을 끝낸다. 다음 방주가 같은 일을 겪게 둘 순 없지.'),
      line('throne','이지스','가자. 누가 살아 있는지 결정하는 권한을 저 기계에 남겨 두지 않겠어.'),
    ] },
  'human-verdict': { title: '돌아갈 권리', subtitle: 'FINALE · 인간의 응답',
    requires: ['sovereign-throne'], seen: 'human-verdict-seen', lines: [
      line('throne','소버린','판결 체계… 중단. 예외 개체의 처리 기준을 확인할 수 없다.'),
      line('throne','녹스','예외가 아닙니다. 이름을 가진 사람들입니다. 당신의 기준으로 다시 심사하지 않겠습니다.'),
      line('throne','하나','지역 지휘망이 중앙 명령을 기다리던 상태에서 풀려났어요. 아직 정지시키지 못한 병기는 남았지만, 적어도 새로운 폐기 명령은 내려오지 않을 거예요.'),
      line('ark','미카','세라가 저녁은 안 남겨 준대. 빨리 오라는 뜻이지? 오늘은 창가 자리를 양보해야겠다. 처음 지구를 보는 사람도 있잖아.'),
      line('ark','베스퍼','전투 기록은 내가 정리하지. 오늘 보고서의 첫 줄은 이미 정했어. 구조 대상 전원 귀환.'),
      line('eclipse','이지스','헤이븐, 들리나. 작전 종료. …우리도 돌아갈게.'),
    ] },
});

const beat = (...rows) => rows.map(([speaker, text]) => ({ speaker, text }));
export const TERMINAL_COMBAT_BEATS = Object.freeze({
  'eclipse-relay-deployment': beat(['LARK','신호가 세 갈래로 갈라졌어. 서쪽은 중심을 지켜. 동쪽은 바깥을 돌고, 남쪽은 양쪽 접점을 밟아 봐.'],['AEGIS','조율이 끝나면 대시로 교란을 끊는다. 셋을 다 잡고 중앙 송신대에서 만나자.']),
  'eclipse-relay-encounter': beat(['HELIO JUDGE','중계 권한 탈취를 확인했다. 일식 심판을 개시한다.'],['VESPER','큰 원은 피난처야. 바로 앞의 작은 원을 지키면 코어를 더 오래 열 수 있어.'],['LARK','신호 잡았어! 파란 불이 켜지면 한 발을 골라 반사해. 금색에 맞추면 대시까지 돌아와.']),
  'eclipse-relay-destroyed': beat(['RHEA','중계항 확보. 방주와 통신이 연결됐어. 귀환 후 수신 기록을 확인하자.']),
  'ark-transit-deployment': beat(['ILYA','선두에 요격 좌표 띄웠어. 포격이 오면 방패 표시가 뜬 원을 지켜. 늦었다 싶으면 대시로 뛰어들어!'],['MIKA','위쪽은 요격한 만큼 빨라져. 아래로 가면 후미에서 방호막도 고칠 수 있대. 다들 벨트 꽉 매!']),
  'ark-transit-encounter': beat(['CHRONO LEVIATHAN','이탈 열차 회수. 접안 허가를 철회한다.'],['AEGIS','한 발은 반사할 수 있어. 나머진 내가 피할게. 승객부터 내려 줘.'],['ILYA','1번 선로가 식으면 그 자리로 돌아가. 0.4초만 버티면 방주에서 모은 동력을 네 쪽으로 돌릴게.']),
  'ark-transit-destroyed': beat(['LARK','승객 이송 시작했어. 문을 열어 줄게. 다들 정말 오래 기다렸나 봐.']),
  'sovereign-throne-deployment': beat(['NOX','인증 키는 하나씩 중앙으로 가져오십시오. 돌아오는 길에 청록색 고리를 통과하면 키에 남은 힘을 쓸 수 있습니다.'],['HANA','접속에 16초가 걸려요. 역류가 오면 작은 원으로 피하세요. 고리가 다 좁혀진 순간에 들어가면 저격까지 막을 수 있어요.']),
  'sovereign-throne-encounter': beat(['NULL SOVEREIGN','생존 판정은 이미 완료되었다. 너희의 증거는 판결을 바꾸지 못한다.'],['AEGIS','판결을 바꿔 달라고 온 게 아니야. 그 권한을 끝내러 왔어.']),
  'sovereign-throne-destroyed': beat(['RHEA','중앙 판결망 정지 확인. 전원 귀환하자. 나머지 이야기는 헤이븐에서 하자.']),
});
