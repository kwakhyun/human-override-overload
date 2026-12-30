# 첫 접속부터 전투 복귀까지

[공개 게임 v46](https://human-override-overload.khyun97.chatgpt.site/)에서 새 브라우저 프로필 두 개로 시작했습니다. Windows의 Edge에서 Playwright로 PC 키보드·마우스와 모바일 터치·회전을 재현했습니다. 로딩 시간을 비교할 때는 기존 배포 빌드와 수정 빌드를 같은 PC의 로컬 서버 두 곳에 띄웠습니다.

## 첫 접속

최종 비교에서는 각 조건에서 캐시를 끈 새 프로필로 세 번씩 접속하고 실행 순서를 번갈아 바꿨습니다. 페이지 이동 시작부터 시작 버튼의 위치가 안정돼 클릭할 수 있을 때까지의 중앙값입니다. 마지막 열은 버튼 준비, 메뉴 등장 애니메이션 종료와 타이틀 이미지 디코딩을 모두 확인한 뒤 다음 프레임까지의 시간입니다.

| 환경 | 기존 버튼 준비 | 수정 후 버튼 준비 | 버튼과 이미지 모두 준비 |
|---|---:|---:|---:|
| 모바일 390×844, 4 Mbps, 지연 90 ms | 3.846초 | 2.019초 | 3.849초 → 2.683초 |
| PC 1440×900, 20 Mbps, 지연 30 ms | 1.752초 | 0.937초 | 1.753초 → 0.940초 |

타이틀에서 읽은 자바스크립트는 압축 해제 기준 3,032 KiB에서 1,118 KiB로 줄었습니다. 전투 엔진은 작전 준비 화면부터 미리 받습니다. 데이터 절약 모드에서는 미리 받지 않습니다. 접속 지역과 기기 사양, 캐시 상태에 따라 실제 시간은 달라집니다.

## 플레이와 복구 확인

| 범위 | 확인한 내용 |
|---|---|
| 공개판 | 양쪽 모두 첫 슬롯 생성, 프롤로그, 헤이븐, 전투원 상세, 새로고침 후 이어하기, 편성, 안내, 무전, 이동, 대시와 EMP, 일시 정지, 강화 선택을 진행했습니다. 새 게스트 생성은 201, 저장과 조회는 200을 반환했습니다. |
| 수정판 1구역 | 새 캠페인으로 PC와 모바일에서 각각 필드를 지나 오답 엔진과 싸웠습니다. 패배 후 기지 귀환을 확인했습니다. PC에서는 일시 정지 후 재시작, 보상 창이 뜨기 전의 숫자키 무시와 창이 뜬 뒤의 숫자키 선택도 점검했습니다. |
| 수정판 2~9구역 | 별도 진행 슬롯으로 각 구역을 개별 출격했습니다. PC와 모바일의 전투 진입·일시 정지·재개, 터치 조작 손 변경과 회전 후 화면 크기를 점검했습니다. 구역별 클리어나 난이도 평가는 포함하지 않았습니다. |
| 화면 배치 | 320×568, 568×320, 390×844, 844×390, 640×360, 820×1024, 1440×900에서 설정, 기록 재생, 가이드와 첫 전투를 확인했습니다. 각 화면에 스토리 89개와 전투 무전 160개를 대입했을 때 대사가 영역을 벗어난 사례는 없었습니다. |
| 저장 장애 | 독립된 테스트 프로필에서 첫 쓰기를 거부하고 다시 저장했습니다. 기기 기록만 비운 다음 서버 응답을 보류한 채 숫자키를 눌러도 신규 슬롯이 생기지 않았습니다. 조회 완료 후 기지까지 복귀했고 중복 업로드가 없었습니다. |
| 전투 자료 누락 | 로컬에서 보스 배경 요청을 자동 재시도까지 차단했습니다. 연결 복구 후 같은 전투 화면에서 보스 무전이 시작됐습니다. 방어전은 복구 후 펄스 포탑 설치와 웨이브 시작, 잔향 구조전은 유나의 탐색 부표 발동까지 확인했습니다. |

저장 장애와 요청 차단은 로컬 환경에서만 재현했습니다. 정적 미리보기에는 저장 API가 없어 첫 저장 시 404가 반환되며, 이후 해당 페이지에서는 기기 저장만 사용합니다. 서버 복구 검사는 로컬에서 테스트 응답을 제공해 진행했습니다. 실제 iOS Safari와 Android 기기의 절전·메모리 회수, 장시간 발열과 운영 서버에서의 수정판 동작은 이 기록의 범위 밖입니다. 이어하기는 저장된 캠페인 진행도를 복원합니다. 전투 중 탭을 닫고 같은 프레임으로 돌아오는 기능은 포함하지 않습니다.

## 재검증 방법

게임 폴더에서 실행합니다. 브라우저 검사에는 Playwright와 Chromium 또는 Edge가 필요합니다. `scripts/qa-browser.mjs`에서 경로를 확인할 수 있습니다. 공개 주소를 `HORIZON_URL`에 지정하면 새 게스트 기록을 생성하므로 기본값은 로컬 미리보기입니다.

```powershell
npm test
npm run build
node scripts/production-asset-policy.mjs --dist
npm run preview -- --host 127.0.0.1 --port 4175 --strictPort
```

다른 터미널에서 다음 검사를 실행합니다. 결과와 스크린샷은 `qa/` 아래에 생성됩니다. `--retry-boss` 검사는 1구역 보스까지 도달해야 통과합니다.

```powershell
$env:HORIZON_URL = 'http://127.0.0.1:4175/'
node scripts/verify-player-journey.mjs desktop check 30 --restart
node scripts/verify-player-journey.mjs phone check 205 --retry-boss
node scripts/verify-player-recovery.mjs
node scripts/verify-first-load.mjs
node scripts/verify-mobile-entry.mjs
node scripts/verify-phone-actions.mjs wide-normal-2 phone-normal-3 wide-normal-4 phone-normal-5 wide-normal-6 phone-normal-7 wide-normal-8 phone-normal-9
node scripts/verify-phone-actions.mjs desktop-normal-2 desktop-normal-3 desktop-normal-4 desktop-normal-5 desktop-normal-6 desktop-normal-7 desktop-normal-8 desktop-normal-9
```

이전 빌드와 비교하려면 `verify-first-load.mjs` 뒤에 이전 빌드 주소와 수정 빌드 주소를 순서대로 전달합니다.
