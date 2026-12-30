# HUMAN OVERRIDE: OVERLOAD

전투원 5명과 9개 구역의 실시간 3D 배경·2D 전투를 결합한 웹 액션 서바이버입니다. 이 문서는 현재 실행·제작·검증 경로를 안내합니다. 게임 소개와 전체 스크린샷은 [루트 README](../README.md)에서 확인할 수 있습니다.

## 유나와 출격하기

**타이틀 → 잔향 구조전 → 1구간 출격**으로 유나와 이지스의 체험 분대를 조작할 수 있습니다. 유나가 선봉이며 네 스킬이 모두 열려 있습니다. 정식 합류는 **게임 시작 → 저장 슬롯 → 헤이븐-09 → 잔향 구조전**에서 진행합니다. 어떤 결말이든 처음 완수하고 기지로 돌아오면 영입 에피소드 **줄의 이쪽 끝**이 열립니다. 이미 구조전을 완수한 캠페인 슬롯에서도 최초 접속 시 합류합니다. 영입 후에는 유나를 즉시 선봉으로 세우거나 기존 선봉을 유지할 수 있습니다.

유나의 전용 무기 **공명 작살총**은 적을 관통합니다. 네 번 명중할 때마다 표적 주변에 해류 메아리가 퍼집니다. 공명 대시 중에는 두 번만 명중해도 발동합니다. 서로 다른 구조전 결말을 열 때마다 메아리 피해가 10%씩, 최대 30%까지 증가합니다.

| 스킬 | 전투 효과 | 캠페인 해금 |
| --- | --- | --- |
| Q 탐색 부표 | 4초 동안 감속 파동을 보내고 메아리 2칸 충전 | 합류 즉시 |
| E 구조 부표 | 근처 탄막 제거 후 5초간 보호막 100 | 1단계 · 코어 1개 |
| F 견인 파도 | 적을 끌어당겨 메아리 발동. 탐색 부표 안에서 피해 50% 증가 | 2단계 · 코어 2개 |
| R 고래의 노래 | 광역 음파 3회와 최대 체력 8% 회복 1회 | 3단계 · 코어 3개 |

**전투원 정보 → 유나 → 스킬 해금**에서 순서대로 개방합니다. 해방 구역이 두 곳이거나 구조전의 결말을 두 종류 봤다면 2단계까지 열 수 있습니다. 두 수치 중 큰 쪽이 해금 한도입니다. 새로운 결말과 코어는 캠페인 슬롯별로 유지됩니다.

## 잔향 구조전

타이틀의 **잔향 구조전**에서 여섯 분대 중 하나를 고른 뒤 **1구간 출격**을 누르면 모든 전술 스킬을 쓸 수 있습니다. 녹스·유나 분대를 고르면 녹스가 선봉입니다. 체험 기록은 현재 브라우저의 게스트 기록으로 남습니다.

캠페인에서 유나의 지원을 받으려면 **게임 시작 → 저장 슬롯 → 헤이븐-09 → 잔향 구조전**으로 들어갑니다. 세 구간을 돌파하고 피난선의 마지막 교신을 복원하세요. 각 구간에서 고른 강화는 마지막 전투까지 이어집니다. 일반 항로는 신호 1개, 고위험 항로는 신호 2개와 점수 1.6배를 줍니다.

| 완수 시 모은 신호 | 헤이븐의 작전 기록에서 열리는 결말 |
| --- | --- |
| 3~4개 | 세 번의 노크 |
| 5개 | 이름을 부르는 밤 |
| 6개 | 고래의 노래 |

새 결말을 볼 때마다 해당 슬롯의 **소나 펄스**가 한 단계씩 강해집니다. 공명 대시가 끝날 때 유나가 주변 적을 공격하고 최대 체력의 3%, 4%, 5%를 회복시킵니다. 작전 기록에서 결말을 다시 보거나 같은 항로를 반복해도 지원 단계는 중복 상승하지 않습니다.

## 전투 조작

[PC와 모바일 조작표](../README.md#캠페인-조작)를 참고하세요. 모바일에서는 빈 곳을 끌어 이동하는 동안 다른 손가락으로 스킬을 쓸 수 있습니다. 일시 정지 메뉴에서 **스킬과 대시 위치**를 바꾸거나 **빠른 대시**를 끌 수 있습니다.

보스전에서 파란 신호가 뜨면 `Shift`나 패링 버튼으로 공격을 받아칠 수 있습니다. 금색에 맞추면 정밀 반격이 발동해 대시가 회복됩니다. 시한폭탄은 숫자 순서대로 클릭하거나 터치하세요. 해제에 실패하면 대시로 폭발을 피할 수 없습니다.

연속 처치, 완벽 회피, 보스 타격과 패링으로 공명을 채웁니다. 피격 직전에 대시하면 다음 대시 대기시간이 0.8초 줄어듭니다. 공명 100%에서 대시하면 주변 탄막을 지우고 6초 동안 공격 피해가 30% 증가합니다. 이지스는 소총으로 받는 피해가 40% 줄고 빔 소드로 공격 속도가 50% 증가합니다. 미카는 매초 체력을 2% 회복합니다. 베스퍼는 대시, 녹스는 전술 스킬을 두 배 빠르게 충전합니다.

## 연계와 교대

스킬을 사용한 뒤 **3초 안에** `T`를 누르거나 예비 전투원을 터치하면 물러난 동료가 **5초간** 지원합니다. 교대 기회가 남으면 교대 버튼 위에 효과와 남은 시간이 뜹니다. 교대 후 10초 동안은 다시 교대할 수 없으므로 버튼이 돌아오기 직전까지 스킬 하나를 남겨 두세요. 대시, 교대, 스킬은 재사용 대기시간이 0.15초 이하일 때 먼저 눌러도 한 번만 실행됩니다.

| 선봉 | 전투 중 노릴 연계 | 교대할 때 주는 효과 |
| --- | --- | --- |
| 이지스 · 소총 | Q로 정지시킨 적에게 3.6초 안에 소총탄이나 F를 맞혀 회로 과부하 발동. 세 번째 일제 사격마다 한 명 더 관통 | 받는 피해 35% 감소 |
| 이지스 · 빔 소드 | Q나 E 명중 후 월광 참격 적중 시 0.42초 무적. 마지막 세 구역에서는 보스의 약점 노출 중 근접 참격 피해 50% 증가 | 받는 피해 35% 감소 |
| 미카 | 스킬을 맞힌 뒤 4초 동안 헤일로 반사. E로 적을 모아 연속 적중 | 연사 속도 25% 증가 |
| 베스퍼 | Q로 돌파해 즉시 락 랜스 발사 준비. E 표식 안에서 F 피해 75% 증가, 락 랜스 피해 2.5배 | 공격 피해 24% 증가 |
| 녹스 | Q나 F를 맞히고 5초 안에 영장 세 개를 잇는 연쇄 판결 | 스킬 충전 속도 2배 |
| 유나 | Q 안에서 작살 메아리 첫 발동 시 한 칸 회수. 같은 범위에서 F 피해 50% 증가 | 매초 최대 체력의 2% 회복 |

기지에서 구매한 연사 강화는 초당 발사 횟수를 늘립니다. 전투 중 공격력 강화는 기본 피해에 등급당 25%씩 더해 최대 125%가 됩니다. 연사 한계에 닿으면 초과분의 일부가 피해로 전환됩니다. 첫 승리 보상을 모으면 8구역까지 다섯 명의 스킬 해금에 필요한 코어 30개를 확보할 수 있습니다.

[구역별 실측 결과와 재현 방법](docs/project/field-balance-ko.md)

## 인게임 미리보기

[![게임 시작과 잔향 구조전 체험 출격을 선택하는 타이틀 화면](docs/project/media/screenshots/01-title.png)](https://human-override-overload.khyun97.chatgpt.site)

| 헤이븐-09 로비 | 실시간 구역 전투 |
| --- | --- |
| ![이지스와 함께 출격을 준비하는 메인 로비](docs/project/media/screenshots/02-haven-lobby.png) | ![미카의 구역 전투와 스킬·교대 인터페이스](docs/project/media/screenshots/06-region-combat.png) |

[전투원 정보·작전 지도·출격 편성·기지 방어전까지 전체 스크린샷 보기](../README.md#인게임-스크린샷)

## 실행과 검사

검증 환경은 Node.js 24.14.0입니다. **공개 저장소는 대표 아이콘·문서 스크린샷만 포함하며, 나머지 게임 이미지와 제작 원본은 별도로 필요합니다.** 권한 있는 비공개 사본을 원래 로컬 경로에 복원한 뒤 실행·빌드합니다. 기존 개발 PC의 이미지는 Git 추적만 제외되며 유지됩니다. [이미지 보관·Git 훅 설치 안내](docs/public-repository-assets.md)를 먼저 확인하세요.

다음 명령은 저장소의 `game/`에서 실행합니다.

```bash
npm ci
npm run dev -- --port 4174
```

개발 서버를 켜 둔 상태라면 별도 터미널에서 테스트와 빌드를 실행하고 배포용 화면을 미리 볼 수 있습니다.

```bash
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4175
```

로컬 미리보기에서는 배포용 에셋 주소를 빌드 폴더에 연결합니다. 캠페인은 브라우저의 로컬 저장소를 사용하며 실제 클라우드 동기화에는 Worker와 데이터베이스가 필요합니다. 브라우저 저장소는 포트별로 분리됩니다.

브라우저 검증은 개발 서버를 4174 포트에 띄운 뒤 별도 터미널에서 실행합니다. Playwright와 Chromium 또는 Edge가 필요합니다. 다른 설치 위치는 `PLAYWRIGHT_PATH`와 `EDGE_PATH`로 지정합니다.

- `node scripts/verify-horizon.mjs desktop portrait landscape`는 격리된 저장소에서 타이틀과 로비를 확인합니다. 환경 변수 `FIRST_RUN=1`은 첫 출격과 스킬 사용까지, `FULL_QA=1`은 로비 배경 전환, 전투원 정보, 작전 기록과 편성까지 확인합니다. `HORIZON_URL`로 배포 빌드의 미리보기 주소도 지정할 수 있습니다.
- `node tests/verify-last-echo.mjs`는 개발 서버의 테스트 브라우저에서만 전투를 단축해 게스트와 캠페인 슬롯의 진행 및 저장을 확인합니다. 일반·고위험 항로의 실제 전투 규칙은 `tests/last-echo.test.mjs`의 입력 시뮬레이션으로 검사합니다.
- `node scripts/verify-yuna.mjs desktop portrait landscape`는 기존 승리 슬롯의 유나 합류, 편성, 강화와 재접속, 실전 스킬 4개와 교대를 검사합니다. [유나 일러스트와 모션 제작 기록](docs/art/yuna.json)에는 원화와 아이콘 제작 방법 및 저장 경로가 있습니다.
- 신규 배경과 삽화 6장의 경로, 참조 자료, 생성 프롬프트는 [일러스트 제작 기록](docs/art/horizon.json)에 있습니다.

- `npm run check:public-assets`: Git 인덱스에 게임 이미지·제작 원본·PDF 출력물이 포함되었는지 검사합니다.
- `npm run analyze:assets`: 모든 구역·전투원·방어전·화질 단계·화면·음원의 누락과 미사용 공개 파일을 검사합니다.
- `npm run analyze:content`: 현재 콘텐츠와 경제 수치를 산출합니다.
- `npm run test:sites`: 저장 API와 배포 Worker를 검사합니다.
- `npm run typecheck`: TypeScript 타입을 검사합니다.
- `npm run artcraft:plan` / `artcraft:build` / `artcraft:check`: VectorCraft CLI로 20개 스킬 심볼의 제작 계획·재생성·해시 검사를 실행합니다. [설치·제작·검수 안내](docs/art/artcraft-workflow.md)를 참고하세요.
- `npm run artcraft:visuals:plan` / `artcraft:visuals:build` / `artcraft:visuals:check`: 스킬 심볼·전투 효과·9개 지역 소재·UI 전체를 제작·검사합니다. [전체 비주얼 검수](http://127.0.0.1:4174/tools/artcraft-visual-review.html), `artcraft:verify-visuals`, `artcraft:verify-skin`으로 실제 적용을 확인합니다.
- 빌드는 에셋 검사 → TypeScript → Vite → Sites 배포 디렉터리 준비 순서입니다. 산출물은 `dist/client`, `dist/server`, `dist/.openai`입니다.
- `scripts/production-asset-policy.mjs`가 에셋 소유권과 구형 공개 경로를 검사합니다.
- `public/`은 실제 게임에 필요한 파일만 포함합니다. 제작 도구와 원본, 검수 화면, PDF는 배포하지 않습니다.

## 플레이 규칙

- 새로운 슬롯은 이지스의 구조 작전 프롤로그로 시작합니다. 최초 구역 클리어 뒤 추론핵 분석·전투원 합류·외곽 항로 발견을 CG와 대사로 보여 줍니다. 헤이븐 **작전 기록**에서 본편 10편, 유나 합류 장면과 구조전 결말 3편 중 해금된 장면을 다시 볼 수 있습니다. 자동 재생은 마지막 대사에서 멈춥니다.
- AEGIS는 기본 전투원입니다. MIKA는 01구역, VESPER는 03구역, NOX는 04구역 최초 클리어로 합류합니다. YUNA는 기지에서 잔향 구조전을 완수할 때 합류합니다.
- 출격은 최대 두 명입니다. 가능한 경우 현재 전투원과 다른 해금 전투원 한 명을 기본으로 선택하고, 단독 출격으로 바꿀 수 있습니다. 두 명을 편성하면 전투 중에 서로 교대할 수 있습니다.
- 각 전투원은 Q부터 시작하며 동기화 성장으로 E·F·R을 해금합니다. 스킬 상태와 재사용 대기시간은 엔진이 관리하고 교대 후에도 보존합니다.
- 내부망 01–03을 모두 해방하면 외곽 권역이 자동으로 열립니다. 브리핑 대화는 별도 잠금 조건이 아닙니다.
- 9개 구역과 보스방은 3D 배경을 공유하며 테마별 구조물이 다릅니다. 지정된 소형 구조물은 파괴 후 이동·사격 경로를 열고, 처치 수나 경험치는 주지 않습니다.
- 적은 전장 주변 8곳의 전송 게이트에서 진입합니다. 비행 지원은 SERA의 선행 정찰 지원·긴급 보급 지원·요격기 엄호 지원 중 하나를 선택합니다.
- 기지 방어전은 세 작전으로 구성됩니다. 네 종류의 포탑과 지휘 기술을 조합해 코어를 지킵니다. 캠페인 저장·재화·설정과 연결됩니다.
- 로비·전투원 정보는 기존 네 전투원의 Cubism 모델과 유나의 전용 WebGL 메시를 사용합니다. 캐릭터별 11개 터치 부위에 두 줄씩 총 110개의 대사가 있으며, 부위별로 순환합니다.


### 종단 궤도 · 07–09

외곽 04–06구역을 모두 해방하면 07구역이 열립니다. 07구역에서는 중계기 세 곳을 점령하고 중앙에서 송신합니다. 08구역에서는 방주가 정박할 때까지 호송하고, 09구역에서는 인증 키 세 개를 운반한 뒤 최종 접속을 마쳐야 합니다. 보스의 체력이 70%와 38%로 떨어질 때마다 다음 단계로 넘어갑니다. [항로 선택과 보스별 반격 요령](../README.md#종단-궤도-공략)

## 한국어 문구와 대사 관리

| 수정할 내용 | 원본 파일 |
| --- | --- |
| 본편, 유나 합류, 구조전 결말 | [storyEpisodes.js](src/game/content/storyEpisodes.js), [terminalNarrative.js](src/game/content/terminalNarrative.js) |
| 전투 교신과 선봉별 응답 | [combatPresentation.js](src/ui/combat/combatPresentation.js)의 `SCENARIO_SCRIPT`, [characterDialogue.js](src/game/content/characterDialogue.js)의 `resolveCharacterDialogueLine` |
| 기지에서 만나는 인물과 터치 대사 | [havenContacts.js](src/ui/campaign/havenContacts.js), [portraitInteractions.js](src/ui/portrait/portraitInteractions.js) |
| 잔향 구조전 안내와 유나 합류 화면 | [LastEcho.jsx](src/operations/LastEcho.jsx), [YunaWelcome.jsx](src/ui/campaign/YunaWelcome.jsx) |
| 레벨업 카드와 획득 알림 | [engine.js](src/swarm/engine.js)의 `REWARD_DEFINITIONS`에서 한국어 이름과 설명을 관리합니다. |

전투 교신을 고칠 때는 같은 장면에서 선봉을 바꿔 보세요. 동료가 부르는 이름과 응답자의 말투가 모두 바뀌는지 확인합니다. 본편과 구조전의 작전 기록은 총 14편이며, 전투원 터치 대사는 5명 × 11부위 × 2줄로 총 110줄입니다.

## 코드 구조

| 위치 | 책임 |
| --- | --- |
| `src/App.jsx` | 화면 이동, 진행 흐름, 앱 수명의 음악·설정·컨트롤러 연결 |
| `src/ui/campaign/CampaignScreens.jsx` | 기지, 전투원, 권역 선택, 출격 화면 |
| `src/game/content/storyEpisodes.js`, `src/ui/campaign/StoryScreens.jsx` | CG 에피소드, 진행 조건, 작전 기록 다시 보기 |
| `src/ui/combat/ExpeditionCombatDock.jsx` | 내구도·전술 스킬·교대 표시 |
| `src/ui/combat/cooldownPresentation.js` | 사용 가능·재충전·잠김 등 상태 표현 |
| `src/ui/defense/DefenseScreens.jsx` | 방어전 UI와 전술 안내 |
| `src/ui/combat/combatPresentation.js` | 전투 안내·대사·이벤트의 표현 |
| `src/ui/portrait/`, `src/ui/settings/` | 일러스트 카메라·상호작용, 설정 |
| `src/swarm/engine.js` | 캠페인 전투 판정·시간·상태 |
| `src/defense/engine.js` | 방어전 판정·웨이브·명령 |
| `src/game/content/` | 전투원·스킬·구역·지형·기지의 콘텐츠 규칙 |
| `src/game/save/`, `src/game/settings/` | 진행 저장·클라우드 복제·설정 |
| `src/game/assets/manifest.ts` | 런타임 에셋 등록과 상황별 로딩 |
| `src/phaser/` | 입력, 카메라, 씬 수명, 2D 렌더링 |
| `src/render/environment/` | 전 구역 Three.js 지형·투영·구조물 표현 |
| `src/audio/` | 음악 전환·재생 유지, 효과음, 음성 |
| `src/styles/` | 화면별 추가 스타일과 현재 HUD 규칙 |
| `worker/index.js`, `db/schema.ts`, `drizzle/`, `.openai/` | 저장 API, DB 스키마·마이그레이션, 배포 설정 |

React·Phaser·Three.js는 같은 시뮬레이션 상태를 표현합니다. 피해·충돌·스킬 시간은 렌더러로 옮기지 않으며, Three.js에 독립 실행 루프를 추가하지 않습니다. WebGL 장애 시 대체 지형과 기존 충돌 규칙을 유지합니다.

## 에셋과 제작 자료

게임에서 사용하는 에셋만 `public/assets/`에 둡니다. 이 경로의 대표 아이콘 3종 외 이미지와 Cubism 파일은 공개 Git에서 제외되므로 아래 경로는 에셋을 복원한 로컬 환경 기준입니다. 전투 스프라이트는 `overload/quality-v3/`, 전투원·NPC의 정적 일러스트는 `overload/portraits/anime-v1/`, Cubism 런타임은 `overload/live2d/anime-v2/`, 스토리 CG는 `overload/story/awakening/`을 사용합니다. 실제 등록·로딩 경로는 `src/game/assets/manifest.ts`와 `src/game/content/storyEpisodes.js`를 따릅니다. 파일 수·용량·누락·미사용 여부는 `npm run analyze:assets`로 확인합니다.

- `reference/source-assets/overload/runtime-inputs/`: 원본 아틀라스, 이전 일러스트와 재현에 필요한 제작 계약을 보존합니다.
- `reference/source-assets/overload/sprite-quality-v3/`: 현행 그래픽을 다시 만드는 검수된 원본과 프레임 분리 자료입니다.
- `reference/source-assets/overload/live2d-production/anime-v2/`: 네 전투원의 편집 가능한 PSD·CMO3와 리깅 소재입니다. 런타임은 여기서 내보낸 MOC3와 전용 텍스처를 사용합니다. 머리 회전은 고정하며, 눈꺼풀·머리카락·팔·코트·몸통 모션을 사용합니다. 눈동자·눈썹·입술의 독립 표정 파라미터는 구현되지 않았습니다.
- `tools/`: 로컬 전투 스프라이트·일러스트·현재 Cubism 검수 화면입니다. 개발 서버의 `/tools/combat-sprite-review.html` 등에서 엽니다.
- `docs/project/media/`: 문서에 실제로 쓰는 영구 이미지입니다. 임시 QA 캡처 경로와 사용자 다운로드 폴더에 의존하지 않습니다.
- `output/pdf/`: 로컬 생성·열람용 PDF이며 공개 Git 추적에서 제외합니다. `python scripts/build-project-pdfs.py`로 본문 문서 PDF를 생성하며, 생성 중간본은 `tmp/pdfs/`에 둡니다.
- `qa/`, `tmp/`, `dist/`: 재생성 가능한 검증·작업·빌드 결과입니다. 현재 필요한 제작 원본과 혼용하지 않습니다.

제작 명령은 [도구 안내](scripts/README.md), 에셋 출처와 사용 조건은 [CREDITS](CREDITS.md)에서 확인합니다. 문서 이미지와 제작 원본은 게임 배포에 포함하지 않습니다.

## 검증

`npm test`로 콘텐츠·진행 저장·전투·UI 계약을 검사하고, `npm run build`로 에셋 정책·타입·배포 산출물을 확인합니다. README 설명과 코드 경로만 검사하려면 `node --test tests/readme-consistency.test.mjs`를 실행합니다.

### 대사와 모바일 조작 검증

`game/`에서 `npm run dev -- --port 4174 --strictPort`로 서버를 실행하세요. 아래 두 도구의 기본 포트는 4181입니다. 같은 서버를 사용하려면 별도 PowerShell 창에서 다음과 같이 주소를 지정합니다.

```powershell
$env:HORIZON_URL = 'http://127.0.0.1:4174/'
node scripts/verify-mobile-entry.mjs small mini short phone wide tablet desktop
node scripts/verify-phone-actions.mjs mini-tutorial mini-reward short-reward mini-parry phone-bombs
```

첫 명령은 스토리와 전투 교신을 화면에 한 줄씩 넣어 대사와 화자 이름이 잘리는지 검사합니다. 현재 대본 기준으로 스토리 89줄과 선봉별 교신에서 화자와 대사가 같은 경우를 제외한 160줄을 확인합니다. 두 번째 명령은 터치 튜토리얼, 강화 선택, 패링, 폭탄 해제 화면을 엽니다. 결과는 `qa/mobile-entry/`와 `qa/phone-actions/`에 저장됩니다.

### 그 밖의 브라우저 검증

아래 도구는 4174 포트의 개발 서버를 사용합니다.

| 명령 | 확인 범위 |
| --- | --- |
| `node scripts/verify-skill-readiness.mjs` | 스킬 사용·재충전·일시정지·교대와 화면 크기별 HUD |
| `node scripts/verify-combat-sprites.mjs` | 전투 스프라이트와 렌더링 |
| `node scripts/verify-anime-cubism.mjs` | 네 전투원의 11개 터치 부위·대사, 화면 크기별 배치, 모션 감소·그래픽 자원 정리·대체 표시 |

브라우저 도구는 별도 테스트 프로필과 소개용 저장 상태를 사용합니다. Windows Edge와 Playwright가 필요하며 도구별 기본 경로가 다르므로 실행 환경에 맞춰 설정합니다. Cubism 검수기는 `PLAYWRIGHT_MODULE`, `EDGE_EXECUTABLE`, `QA_BASE_URL`, `QA_OUTPUT` 환경 변수를 지원합니다. 이 검수는 실물 모바일 기기의 성능 측정이나 전체 캠페인 완주 검증을 대신하지 않습니다.

## 문서

- [공개 저장소 이미지 보관 정책](docs/public-repository-assets.md)
- [플레이 가이드](docs/project/game-guide-ko.md)
- [전투 콘텐츠 기획](docs/project/content-design-baseline-ko.md)
- [서비스 구조·저장·운영](docs/service-architecture-ko.md)
- [AI 활용과 검증 범위](docs/project/ai-usage-report-ko.md)
- [개발 포트폴리오](docs/project/portfolio-ko.md)
- [에셋·라이선스·제작 이력](CREDITS.md)
- [음성 생성](GOOGLE_TTS_SETUP.md), [Suno BGM 프롬프트](SUNO_BGM_PROMPTS.md)
- [모바일 출시 로드맵](docs/mobile-app-release-roadmap.md)

[공개 플레이 사이트](https://human-override-overload.khyun97.chatgpt.site)
