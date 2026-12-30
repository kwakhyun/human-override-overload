# 모바일 플레이 검수 기록

첫 화면 로딩 시간과 저장·전투 오류 복구 결과는 [첫 접속부터 전투 복귀까지](./player-journey-ko.md)에 정리했습니다.

조작법은 [플레이 가이드](./game-guide-ko.md#모바일-세로가로)에 정리했습니다. 아래 결과는 Windows의 Edge에서 터치 입력과 뷰포트를 에뮬레이션해 확인한 내용입니다. 테스트 전용 브라우저 컨텍스트를 사용합니다. 실제 iPhone과 Android 기기의 발열, 장시간 프레임 유지, 진동, Safari 주소 표시줄과 시스템 제스처는 별도로 확인해야 합니다.

## 확인한 흐름

| 화면 | 확인 내용 |
|---|---|
| 진입과 설정 | 320×568부터 태블릿까지 타이틀, 조작 안내, 저장 슬롯, 음량 조정, 안내 카드, 대화 전환을 점검했습니다. PC 화면도 비교했습니다. |
| 기지와 출격 | 전투원 상세, 항공 지원 전술 3종 비교와 저장, 다음 작전 선택, 선봉·대기 교체, 단독 출격과 2인 재편성을 확인했습니다. |
| 전투 조작 | 320×568, 390×844, 640×360, 844×390에서 이동 중 두 번째 손가락으로 스킬과 빠른 대시를 입력했습니다. 교대 후 일시정지, 조작 손 변경, 화면 회전과 전투 재개를 확인했습니다. |
| 전투 안내와 보상 | 320×568과 640×360에서 해금된 스킬 4개를 차례대로 눌러 안내를 마쳤습니다. 레벨업 선택지 3장이 화면 안에 들어오는지 검사하고 카드를 선택했습니다. 작전 성공 시 보상과 계속 버튼의 위치도 확인했습니다. |
| 보스 대응 | 개발용 패턴 미리보기에서 이동 중 패링과 번호 폭탄 순서 해제를 세로와 가로로 검증했습니다. 입력을 확인하기 위해 패링 시간이 긴 장면을 사용했습니다. |
| 잔향 구조전 | 게스트 고위험 항로로 첫 전투에 진입했습니다. 이후 구간 전환, 강화 유지, 결과와 재도전은 개발용 전투 종료 데이터를 사용해 6가지 화면에서 확인했습니다. |
| 헤이븐 방어망 | 배치판, 긴 터치 사거리 미리보기, 집중 사격과 지휘 기술을 점검했습니다. 게임 시간을 단계별로 진행하는 터치 자동 플레이에서 세 방어선의 결과는 순서대로 S, A, S였습니다. |
| 빌드 검증 | 프로덕션 미리보기에서 테스트용 진행 슬롯으로 7·8·9구역에 각각 출격했습니다. 화면 회전, 일시정지, 왼손 배치와 재개까지 점검한 범위입니다. |

## 다시 실행하기

`game` 디렉터리에서 개발 서버를 `npm run dev -- --host 127.0.0.1 --port 4181 --strictPort`로 시작합니다. 별도 터미널에서 필요한 검사를 실행합니다.

```powershell
npm test
node scripts/verify-mobile-entry.mjs
node scripts/verify-touch-sortie.mjs
node scripts/verify-phone-actions.mjs mini-sector1 short-sector1 phone-sector1 wide-sector1
node scripts/verify-phone-actions.mjs mini-tutorial short-tutorial mini-reward short-reward
node scripts/verify-phone-actions.mjs mini-parry wide-parry phone-bombs short-bombs
node scripts/verify-phone-actions.mjs mini-victory short-victory
node scripts/verify-mobile-echo.mjs small short
node scripts/verify-defense-fronts.mjs phone portrait landscape desktop
```

잔향 구조전의 구간 전환만 반복하려면 PowerShell에서 `$env:DEV_FIXTURES='1'`로 설정하고 `node scripts/verify-mobile-echo.mjs`를 실행한 뒤 `Remove-Item Env:DEV_FIXTURES`로 해제합니다.

프로덕션 검사는 `npm run build`와 `node scripts/production-asset-policy.mjs --dist` 이후 `npm run preview -- --host 127.0.0.1 --port 4175 --strictPort`를 실행한 상태에서 진행합니다. 별도 PowerShell 창에서 다음 명령을 사용합니다.

```powershell
$env:HORIZON_URL='http://127.0.0.1:4175/'
node scripts/verify-mobile-entry.mjs small wide desktop
node scripts/verify-phone-actions.mjs mini-normal-7 phone-normal-8 short-normal-9
Remove-Item Env:HORIZON_URL
```

캡처와 측정 결과는 로컬 `game/qa/` 아래의 `mobile-entry`, `touch-sortie`, `phone-actions`, `mobile-echo`, `defense-fronts`에 저장됩니다. 프로덕션 빌드에는 포함되지 않습니다.
