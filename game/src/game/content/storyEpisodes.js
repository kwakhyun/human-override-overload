// Scene CGs belong to the DOM story viewer; never preload them into combat.
import { TERMINAL_STORY_ART, TERMINAL_STORY_EPISODES } from './terminalNarrative.js';
import { isCharacterUnlocked } from './characters.js';
export const STORY_ART = Object.freeze({
  ...TERMINAL_STORY_ART,
  aegis: '/assets/overload/story/awakening/aegis.webp',
  mika: '/assets/overload/story/awakening/mika.webp',
  vesper: '/assets/overload/story/awakening/vesper.webp',
  nox: '/assets/overload/story/awakening/nox.webp',
  hana: '/assets/overload/story/awakening/hana.webp',
  ilya: '/assets/overload/story/awakening/ilya.webp',
  sera: '/assets/overload/story/awakening/sera.webp',
  rhea: '/assets/overload/story/awakening/rhea.webp',
  title: '/assets/overload/story/awakening/citadel.webp',
  knock: '/assets/overload/horizon/knock.webp',
  names: '/assets/overload/horizon/names.webp',
  song: '/assets/overload/horizon/song.webp',
  boarding: '/assets/overload/horizon/boarding.webp',
});
const line = (art, speaker, text) => Object.freeze({ art, speaker, text });
export const STORY_EPISODES = Object.freeze({
  prologue: {
    title: '비가 그친 뒤에도', subtitle: 'PROLOGUE · 끊어진 고가선', requires: [], seen: 'story-prologue-seen',
    lines: [
      line('aegis', '이지스', '고가선은 여기서 끊겼어. 대피 열차는 마지막 신호를 남긴 뒤 사라졌고. …하지만 선로 아래에서 아직 사람의 목소리가 들려.'),
      line('aegis', '레아 · 무전', '확인했어. 헤이븐-09 관제관 레아야. 적의 감시 주기 사이로 구조 항로를 열었어. 네가 엄호해 주면 모두 데려올 수 있어.'),
      line('aegis', '이지스', '내 호출부호는 이지스. 마지막 한 사람이 탑승할 때까지 이 자리를 지킬게.'),
      line('rhea', '레아', '구조 명단 전원 확인. 이제 네 차례야, 이지스. 돌아올 곳이 없는 사람에게도 돌아올 곳은 필요하니까.'),
      line('rhea', '레아', '헤이븐-09에 온 걸 환영해. 첫 목표는 WRONG ENGINE의 추론핵. 사람을 숫자로만 읽는 저 기계에, 우리가 아직 살아 있다는 걸 알려 주자.'),
    ],
  },
  'core-fragment': {
    title: '기억하지 못하는 빛', subtitle: 'CHAPTER 01 · 회수한 추론핵', requires: ['wrong-engine-core'], seen: 'story-core-fragment-seen',
    lines: [
      line('hana', '하나', '추론핵에서 전투 명령을 분리했어요. 그런데 그 아래에 다른 기록이 있어요. 대피 방송, 구조 요청… 소버린이 지우려 했던 사람들의 목소리예요.'),
      line('hana', '이지스', 'WRONG ENGINE이 적으로 분류했던 건 우리 무기가 아니었군. 지워지지 않는 기억이었어.'),
      line('hana', '하나', '아직 결론은 일러요. 잡음 사이로 반복되는 좌표부터 대조하죠. 유리 사구의 중계점, 그리고 심해 기록고와 연결돼 있어요.'),
      line('ilya', '일리야', '기록은 내가 따로 보관하지. 추론핵을 그대로 기지망에 꽂는 실수는 안 해. 이 작은 정찰기에 격리해서 읽힐 거야.'),
      line('ilya', '일리야', '고장 난 기계라고 전부 쓸모없는 건 아니지. 이 녀석도 다음엔 누군가를 집으로 데려오는 눈이 될 거다.'),
    ],
  },
  recruit: {
    title: '네 궤도에 합류할게', subtitle: 'RECRUITMENT · MIKA', requires: ['wrong-engine-core'], seen: 'mika-recruit-seen',
    lines: [
      line('mika', '미카', '추론핵이 꺼지니까 격납고 문도 열리네! 저 천장, 진짜 우주처럼 보이지? 다 고장 난 항로 투영기야. 여기서 별만 세느라 지루해 죽는 줄 알았어.'),
      line('mika', '레아 · 무전', '신원 확인. 미카, 프리즘 블레이드 운용자. 탈출 경로를 보낼게. 링을 회수하고 수송정으로 와.'),
      line('mika', '이지스', '혼자서 이 격납고를 지킨 거야? 네가 만든 궤적 덕분에 적의 사각을 찾았어.'),
      line('mika', '미카', '그럼 다음엔 둘이서 만들자. 네가 길을 열면, 빈틈은 내가 채울게. 호출부호 미카—오늘부터 같은 궤도야!'),
    ],
  },
  'vesper-recruit': {
    title: '마지막 좌표의 지휘관', subtitle: 'RECRUITMENT · VESPER', requires: ['abyssal-archive'], seen: 'vesper-recruit-seen',
    lines: [
      line('vesper', '레아 · 무전', '기록고에서 지휘실 영상이 복원됐어. 창밖 함대는 과거의 전술 모의 화면이야. 실재하는 지원군으로 오인하지 마.'),
      line('vesper', '베스퍼', '알고 있어. 그래서 혼자 남았지. 존재하지 않는 함대에 구조 신호를 보내게 둘 순 없으니까.'),
      line('vesper', '이지스', '드라운드 오라클이 무너졌어. 네가 지켜 낸 좌표도 확보했고. 이제 그 의자에서 일어나도 돼.'),
      line('vesper', '베스퍼', '좋아. 다음 지휘실은 창밖에 진짜 동료가 보이는 곳이면 좋겠군. 호출부호 베스퍼. 정밀 차단과 기동 저격을 맡지.'),
    ],
  },
  'outer-signal': {
    title: '구름 너머의 응답', subtitle: 'INTERLUDE · 나이트자의 새 항로', requires: ['wrong-engine-core', 'glass-dune', 'abyssal-archive'], seen: 'story-outer-signal-seen',
    lines: [
      line('sera', '세라', '세 구역의 좌표를 겹쳤더니 항로가 하나 남았어. 지도에는 없는데, 구름 위에서 계속 같은 응답이 돌아와.'),
      line('sera', '이지스', '우리를 부르는 건가? 아니면 기다리고 있는 건가.'),
      line('title', '하나 · 분석 기록', '수신한 좌표를 시각화했어요. 이 하얀 성채는 추론핵이 그린 가상 구조예요. 실제 지형인지, 소버린의 내부 모델인지는 아직 알 수 없어요.'),
      line('title', '레아 · 무전', '세 구역의 기록으로 외곽 항로가 검증됐어. 출격 권한을 열었으니, 지금 확인된 길부터 확보하자. 세라에게 들르면 더 자세한 작전 브리핑도 받을 수 있어.'),
      line('sera', '세라', '돌아오는 길까지 그려 놓고 출발하자. 난 언제나 그쪽이 더 중요하거든. 헤이븐에서 기다릴게.'),
    ],
  },
  'nox-recruit': {
    title: '삭제할 수 없는 증거', subtitle: 'RECRUITMENT · NOX', requires: ['neon-foundry'], seen: 'nox-recruit-seen',
    lines: [
      line('nox', '이지스', '주조로의 통제망은 끊겼어. 그런데 옥상에서 우리를 따라오는 붉은 신호가 있어. 적의 표식인가?'),
      line('nox', '녹스', '아닙니다. 폐기 중인 심사 기록을 묶어 두는 봉인선입니다. 소버린이 사람들에게 내린 판결의 원본을 확보했습니다.'),
      line('nox', '레아 · 무전', '자료의 원본성과 탈출 경로를 확인했어. 헤이븐은 증언도, 증인도 보호해. 수송정으로 와.'),
      line('nox', '녹스', '호출부호 녹스. 표식 심사와 전장 처형을 담당하겠습니다. 다음 판결의 근거는 명령이 아니라, 우리가 직접 확인한 사실이어야 합니다.'),
    ],
  },
  ...TERMINAL_STORY_EPISODES,
  'yuna-recruit': {
    title: '줄의 이쪽 끝', subtitle: 'RECRUITMENT · YUNA', requiresEchoClear: true, seen: 'yuna-recruit-seen',
    lines: [
      line('boarding', '유나', '잠깐만요, 이지스 씨. 거기 노란 줄 밟으셨어요. 그거 감아야 저도 내릴 수 있는데.'),
      line('boarding', '이지스', '내가 꽉 잡고 있어. 젖어서 미끄럽더라.'),
      line('boarding', '유나', '아, 그쪽 끝이요? 이제 놔도 돼요. 캡슐에 계시던 분들은 다 내리셨어요.'),
      line('boarding', '이지스', '아직 한 명 남았잖아.'),
      line('boarding', '유나', '……저요?'),
      line('boarding', '이지스', '응. 발밑에 턱이 높아. 손 줘.'),
      line('boarding', '유나', '물속에선 늘 제가 이쪽 끝을 잡았거든요. 꼭 잡으세요, 당길게요. 그 말도 수백 번은 했을 텐데…'),
      line('boarding', '유나', '잡아 주는 사람이 보이면 이렇게 안심이 되는군요.'),
      line('boarding', '이지스', '다음 출격에도 가져와. 그 작살총에 달린 불빛, 연기 속에서도 잘 보이더라.'),
      line('boarding', '유나', '그럼 무전실 자리는 비워 둬도 되겠네요. 다음엔 제가 먼저 나갈게요. 이지스 씨가 돌아올 길도 밝혀야죠.'),
      line('boarding', '레아 · 무전', '구조 엔지니어 유나, 원정대 등록 완료. 두 사람, 슬슬 위를 봐. 해 뜬다!'),
      line('boarding', '유나', '와… 바다 밑에선 해가 뜨면 온 세상이 파래져요. 아침이 이런 색인 걸 잊고 있었어요.'),
    ],
  },
  // Optional radio logs are keyed by the actual endings, never by the number
  // of clears. They are not part of the campaign's post-victory queue.
  'echo-knock': {
    title: '세 번의 노크', subtitle: 'LAST ECHO 01 · 인양 직후', endingBit: 1,
    lines: [
      line('knock', '하나 · 무전', '인양 완료. 캡슐 안팎의 기압이 같아질 때까지 삼십 초만 기다려 주세요.'),
      line('knock', '이지스', '유나, 창 좀 봐. 저분이 계속 손을 들고 계셔.'),
      line('knock', '유나', '아까부터 저 손으로 두드리셨구나. 잠깐, 제가 먼저 해 볼게요. 똑, 똑… 똑.'),
      line('knock', '캡슐 안쪽', '똑, 똑… 똑.'),
      line('knock', '유나', '들었어요? 마지막에 제가 한 박자 늦은 것까지 똑같이 하셨어요.'),
      line('knock', '하나 · 무전', '기압 정상. 문 열립니다.'),
      line('knock', '노인', '자, 그럼 이제 물어봐야지. 누구세요?'),
      line('knock', '유나', '…아, 노크를 했으니까요?'),
      line('knock', '노인', '그 말을 한번 해 보고 싶어서 우리가 돌아가며 밤새 두드렸소.'),
      line('knock', '유나', '헤이븐 구조대 유나입니다. 모두 모시러 왔어요.'),
    ],
  },
  'echo-names': {
    title: '이름을 부르는 밤', subtitle: 'LAST ECHO 02 · 귀환 부두', endingBit: 2,
    lines: [
      line('names', '유나', '복원한 승객 명단에서 이제 한 분 남았어요. 한솔 씨! 한솔 씨 계세요?'),
      line('names', '미카', '저기 맨 뒤에! 담요 밖으로 손가락 두 개 나온 거 보여?'),
      line('names', '한솔', '저요. 근데요, 한 번만 더 불러 주시면 안 돼요?'),
      line('names', '유나', '한솔 씨?'),
      line('names', '한솔', '네! …아까는 목소리가 안 나와서요.'),
      line('names', '유나', '이번엔 부두 끝까지 다 들렸겠는데요. 자, 이걸로 전원 확인!'),
      line('names', '한솔', '아직 한 명 남았는데. 마이크 잠깐만 빌려 주세요. 언니 이름이 뭐예요?'),
      line('names', '유나', '저요? 유나예요. 여기 옆에 이 단추를 꾹 누르고…'),
      line('names', '한솔 · 부두 방송', '유나 씨! 유나 씨도 무사히 돌아오셨나요?'),
      line('names', '유나', '…네! 저도 여기 있어요!'),
    ],
  },
  'echo-song': {
    title: '고래의 노래', subtitle: 'LAST ECHO 03 · 마지막 녹음', endingBit: 4,
    lines: [
      line('song', '레아 · 무전', '승객들은 모두 숙소에 도착했어. 유나, 선장실에서 복원한 녹음이야. 끝부분을 한번 들어 봐.'),
      line('song', '선장 · 녹음', '창을 세 번씩 두드리세요. 그러고 나서는 잠깐 기다려요. 저쪽에서도 대답할 시간이 필요하니까.'),
      line('song', '선장 · 녹음', '기다리는 동안 우리 고래나 세어 볼까요? 한 마리는 별을 물고, 두 마리는 달을 건너…'),
      line('song', '유나', '세 마리째 아기 고래, 졸다가 길을 잃었네.'),
      line('song', '이지스', '유나? 녹음은 벌써 끝났어.'),
      line('song', '유나', '이 오르골, 태엽을 끝까지 감아도 딱 거기서 멈춰요. 어릴 때는 늘 언니가 그다음을 불러 줬어요.'),
      line('song', '유나', '저 목소리 알아요. 그 배 선장이 우리 언니예요.'),
      line('song', '레아 · 무전', '그 뒤로 선장이 어디로 갔는지는 아직 몰라. 수색 주파수를 열어 둘게.'),
      line('song', '유나', '그럼 오늘은 제가 끝까지 불러 볼게요. 언니가 듣고 있을지도 모르잖아요.'),
      line('song', '유나 · 송신', '집이 어디냐 묻거든, 창을 세 번 두드려라. 불 켜진 창 너머로 내가 마중 나갈게.'),
    ],
  },
});
export function isStoryAvailable(id, completedRegionIds = [], echoRecord) {
  if (!Object.hasOwn(STORY_EPISODES, id)) return false;
  const episode = STORY_EPISODES[id];
  if (episode.requiresEchoClear) return isCharacterUnlocked("yuna", completedRegionIds, echoRecord);
  if (episode.endingBit) {
    const mask = echoRecord?.endingMask;
    return Number.isSafeInteger(mask) && mask > 0 && Boolean(mask & episode.endingBit);
  }
  return episode.requires.every(region => completedRegionIds.includes(region));
}
export function availableStoryEpisodes(completedRegionIds = [], echoRecord) {
  return Object.entries(STORY_EPISODES).filter(([id]) => isStoryAvailable(id, completedRegionIds, echoRecord));
}

export function storyReadingTime(text) {
  const syllables = text.replace(/\s+/g, '').length;
  const pauses = text.match(/[.…?!]/g)?.length || 0;
  return Math.max(3000, Math.min(14000, 1150 + syllables * 115 + pauses * 280));
}
