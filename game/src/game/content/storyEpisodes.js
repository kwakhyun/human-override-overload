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
      line('aegis', '이지스', '선로가 끊겼어. 대피 열차가 마지막으로 신호를 보낸 곳이 여긴데… 잠깐, 저 아래에서 누가 불러.'),
      line('aegis', '레아 · 무전', '나도 들었어. 여기는 헤이븐-09, 관제관 레아야. 감시가 뜸해지는 틈에 수송정을 보낼게. 그때까지 엄호해 줄 수 있어?'),
      line('aegis', '이지스', '이지스라고 불러. 마지막 한 사람이 탈 때까지 여기 있을게.'),
      line('rhea', '레아', '명단에 있는 사람은 다 탔어. …이지스, 넌 왜 거기 서 있어? 네 자리도 비워 뒀어.'),
      line('rhea', '레아', '헤이븐-09에 온 걸 환영해. 우리 첫 목표는 오답 엔진의 추론핵이야. 저걸 멈춰야 도시 안에서 보내는 구조 신호를 들을 수 있어.'),
    ],
  },
  'core-fragment': {
    title: '기억하지 못하는 빛', subtitle: 'CHAPTER 01 · 회수한 추론핵', requires: ['wrong-engine-core'], seen: 'story-core-fragment-seen',
    lines: [
      line('hana', '하나', '추론핵에서 전투 명령만 빼 봤더니 이런 소리가 남았어요. 들리세요? 대피 방송이랑 구조 요청이에요. 소버린이 지우려던 거죠.'),
      line('hana', '이지스', '오답 엔진이 저 목소리까지 적으로 분류했다고?'),
      line('hana', '하나', '그건 더 확인해 봐야 해요. 잡음 사이에 같은 좌표가 계속 나와요. 유리 사구의 중계점이랑 심해 기록고로 이어져요.'),
      line('ilya', '일리야', '원본은 내가 맡지. 추론핵을 기지에 바로 연결하긴 위험해. 이 정찰기에 따로 넣고 읽어 볼게.'),
      line('ilya', '일리야', '한쪽 눈이 나가서 창고에 넣어 둔 녀석인데… 손 좀 보면 실종자 수색도 거뜬하겠어.'),
    ],
  },
  recruit: {
    title: '네 궤도에 합류할게', subtitle: 'RECRUITMENT · MIKA', requires: ['wrong-engine-core'], seen: 'mika-recruit-seen',
    lines: [
      line('mika', '미카', '열렸다! 추론핵이 꺼지니까 격납고 문도 열리네. 저 천장에 별 보이지? 항로 투영기가 고장 나서 저래. 나 저거 다 세 봤잖아. 두 번이나!'),
      line('mika', '레아 · 무전', '미카, 맞지? 여기는 레아야. 수송정까지 가는 길을 보낼게. 링블레이드도 꼭 챙겨 와.'),
      line('mika', '이지스', '벽에 그 분홍빛 자국, 네가 남긴 거지? 덕분에 적의 눈을 피해 들어왔어.'),
      line('mika', '미카', '그거 알아본 사람은 네가 처음이야! 다음엔 같이 가자. 네가 길을 뚫으면 뒤는 내가 맡을게.'),
    ],
  },
  'vesper-recruit': {
    title: '마지막 좌표의 지휘관', subtitle: 'RECRUITMENT · VESPER', requires: ['abyssal-archive'], seen: 'vesper-recruit-seen',
    lines: [
      line('vesper', '레아 · 무전', '기록고에서 지휘실 영상을 복원했어. 베스퍼, 창밖에 보이는 함대는 옛날 훈련 영상이야. 저쪽에 구조를 요청해도…'),
      line('vesper', '베스퍼', '아무도 안 오지. 그래서 내가 남았어. 여기로 들어오는 구조 신호는 누군가 받아야 하잖아.'),
      line('vesper', '이지스', '침몰한 예언자는 쓰러졌어. 네가 지킨 좌표도 전부 받았고. 이제 우리랑 가자.'),
      line('vesper', '베스퍼', '그래. 다음 지휘실에선 창밖에 진짜 동료가 보이겠군. 베스퍼라고 불러. 멀리 있는 표적은 내게 맡겨.'),
    ],
  },
  'outer-signal': {
    title: '구름 너머의 응답', subtitle: 'INTERLUDE · 나이트자의 새 항로', requires: ['wrong-engine-core', 'glass-dune', 'abyssal-archive'], seen: 'story-outer-signal-seen',
    lines: [
      line('sera', '세라', '세 구역의 좌표를 겹쳐 봤더니 항로 하나가 딱 맞아떨어져. 지도엔 없는 길인데, 구름 위에서 계속 답이 와.'),
      line('sera', '이지스', '답이 온다고? 뭐라고 하는데?'),
      line('title', '하나 · 분석 기록', '말은 없어요. 좌표만 보내와요. 추론핵에 그 좌표를 넣었더니 하얀 성채가 나타났어요. 실제 건물인지 소버린이 만든 모형인지는 아직 몰라요.'),
      line('title', '레아 · 무전', '일단 외곽으로 나가는 길은 확인했어. 출격은 언제든 가능해. 떠나기 전에 세라한테 들러. 어떤 지원을 받을 수 있는지 알려 줄 거야.'),
      line('sera', '세라', '잠깐, 돌아오는 길도 그려 놔야지. 난 그게 제일 중요하거든. 헤이븐에서 보자.'),
    ],
  },
  'nox-recruit': {
    title: '삭제할 수 없는 증거', subtitle: 'RECRUITMENT · NOX', requires: ['neon-foundry'], seen: 'nox-recruit-seen',
    lines: [
      line('nox', '이지스', '주조로는 멈췄는데 옥상에서부터 붉은 신호가 따라붙어. 우리한테 표식을 남긴 건가?'),
      line('nox', '녹스', '제가 걸어 둔 봉인입니다. 소버린이 판결 기록을 지우기 직전에 원본을 확보했습니다.'),
      line('nox', '레아 · 무전', '원본 확인했어. 수송정까지 가는 길을 보낼게. 헤이븐에선 증언도, 증인도 지켜.'),
      line('nox', '녹스', '녹스입니다. 표식을 판독하고 판결을 집행하는 게 제 일이었습니다. 앞으로는 제가 직접 보고 확인한 것만 믿겠습니다.'),
    ],
  },
  ...TERMINAL_STORY_EPISODES,
  'yuna-recruit': {
    title: '줄의 이쪽 끝', subtitle: 'RECRUITMENT · YUNA', requiresEchoClear: true, seen: 'yuna-recruit-seen',
    lines: [
      line('boarding', '유나', '저기, 이지스 씨. 발 좀 살짝만 들어 주실래요? 그 노란 줄을 감아야 저도 내릴 수 있거든요.'),
      line('boarding', '이지스', '아, 미안. 이쪽 끝은 내가 잡고 있을게. 바닥이 미끄러워.'),
      line('boarding', '유나', '이젠 놓으셔도 돼요. 캡슐에 계시던 분들은 다 내리셨어요.'),
      line('boarding', '이지스', '아직 한 명 남았잖아.'),
      line('boarding', '유나', '……저요?'),
      line('boarding', '이지스', '응. 거기 턱이 높아. 손 줘.'),
      line('boarding', '유나', '물속에선 늘 제가 이쪽 끝을 잡았거든요. ‘꼭 잡으세요. 당길게요.’ 그 말을 수백 번은 했을 텐데…'),
      line('boarding', '유나', '건너편에 누가 보이면 이런 기분이군요. 이제야 숨이 좀 쉬어져요.'),
      line('boarding', '이지스', '다음에도 그 작살총 챙겨 와. 줄 끝에 달린 불빛이 연기 속에서도 잘 보이더라.'),
      line('boarding', '유나', '저도 같이 가는 거예요? 그럼 다음엔 제가 앞장설게요. 이지스 씨도 돌아올 길이 보여야죠.'),
      line('boarding', '레아 · 무전', '구조 엔지니어 유나, 원정대에 온 걸 환영해. 자, 둘 다 고개 좀 들어 봐. 해 뜬다!'),
      line('boarding', '유나', '와… 바닷속에선 해가 뜨면 온통 파래지거든요. 아침이 이런 색인 걸 잊고 있었어요.'),
    ],
  },
  // Optional radio logs are keyed by the actual endings, never by the number
  // of clears. They are not part of the campaign's post-victory queue.
  'echo-knock': {
    title: '세 번의 노크', subtitle: 'LAST ECHO 01 · 인양 직후', endingBit: 1,
    lines: [
      line('knock', '하나 · 무전', '캡슐을 끌어올렸어요. 안팎의 기압이 같아질 때까지 30초만 기다려 주세요.'),
      line('knock', '이지스', '유나, 창 좀 봐. 저분이 계속 손을 들고 계셔.'),
      line('knock', '유나', '아까부터 저 손으로 두드리셨구나. 잠깐, 이번엔 제가 먼저 해 볼게요. 똑, 똑… 똑.'),
      line('knock', '캡슐 안쪽', '똑, 똑… 똑.'),
      line('knock', '유나', '들으셨어요? 제가 마지막에 한 박자 늦게 두드렸더니 그대로 따라 하셨어요.'),
      line('knock', '하나 · 무전', '기압이 같아졌어요. 이제 문 열게요.'),
      line('knock', '노인', '자, 그럼 이제 물어봐야지. 누구세요?'),
      line('knock', '유나', '…아, 제가 노크를 했으니까요?'),
      line('knock', '노인', '그 말 한번 해 보려고 밤새 돌아가며 두드렸소.'),
      line('knock', '유나', '헤이븐 구조대 유나입니다. 다들 모시러 왔어요.'),
    ],
  },
  'echo-names': {
    title: '이름을 부르는 밤', subtitle: 'LAST ECHO 02 · 귀환 부두', endingBit: 2,
    lines: [
      line('names', '유나', '복원한 승객 명단에서 이제 한 분만 확인하면 돼요. 한솔 씨! 한솔 씨 계세요?'),
      line('names', '미카', '저기, 맨 뒤에! 담요 밖으로 손가락 두 개 나온 거 보여?'),
      line('names', '한솔', '저요. 근데요, 한 번만 더 불러 주시면 안 돼요?'),
      line('names', '유나', '한솔 씨?'),
      line('names', '한솔', '네! …아까는 목소리가 잘 안 나와서요.'),
      line('names', '유나', '이번엔 부두 끝까지 들렸겠는데요? 자, 이걸로 다 왔네요!'),
      line('names', '한솔', '아직 한 명 남았는데. 마이크 잠깐만 빌려 주세요. 언니는 이름이 뭐예요?'),
      line('names', '유나', '저요? 유나예요. 여기 옆에 이 단추를 꾹 누르고…'),
      line('names', '한솔 · 부두 방송', '유나 씨! 유나 씨도 무사히 돌아오셨나요?'),
      line('names', '유나', '…네! 저도 여기 있어요!'),
    ],
  },
  'echo-song': {
    title: '고래의 노래', subtitle: 'LAST ECHO 03 · 마지막 녹음', endingBit: 4,
    lines: [
      line('song', '레아 · 무전', '승객들은 다들 숙소에 도착했어. 유나, 선장실에서 찾은 녹음을 복원했는데… 끝부분 좀 들어 볼래?'),
      line('song', '선장 · 녹음', '창을 세 번씩 두드리세요. 그러고 나선 잠깐 기다려요. 저쪽에서도 대답할 시간이 필요하니까요.'),
      line('song', '선장 · 녹음', '기다리는 동안 우리 고래나 세어 볼까요? 한 마리는 별을 물고, 두 마리는 달을 건너…'),
      line('song', '유나', '세 마리째 아기 고래, 졸다가 길을 잃었네.'),
      line('song', '이지스', '유나? 녹음은 벌써 끝났어.'),
      line('song', '유나', '이 오르골은요, 태엽을 끝까지 감아도 딱 거기서 멈춰요. 어릴 땐 늘 언니가 그다음을 불러 줬어요.'),
      line('song', '유나', '저 목소리, 알아요. 그 배 선장이 우리 언니예요.'),
      line('song', '레아 · 무전', '그 뒤에 선장이 어디로 갔는지는 아직 몰라. 수색 주파수는 계속 열어 둘게.'),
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
