# 헤이븐에서 전장까지

[로컬 빌드 실행](http://127.0.0.1:4175/) · [플레이 가이드](game-guide-ko.md) · [방어선별 배치와 조작법](defense-fronts-ko.md)

## 전투원

![이지스, 빔 소드, 미카, 베스퍼, 녹스의 전투 자세](../../qa/action-crew/crew-preview.png)

유나의 동작 시트를 기준으로 나머지 전투원 네 명과 이지스의 빔 소드 세팅을 새로 그렸다. 세팅마다 대기, 달리기, 공격, 스킬, 상향 공격, 하향 공격에 4프레임씩 배정했다. 전투 시뮬레이션의 공격 시점과 방향을 따라 반동과 복귀 동작을 재생한다. 이펙트는 손과 무기 끝에 붙고 피격 판정은 기존 전투 규칙을 따른다.

| 세팅 | 전투에서 볼 수 있는 변화 | 실제 화면 |
| --- | --- | --- |
| 이지스 · 소총 | 총구 섬광, 탄피 배출과 어깨 반동 | [사격](../../qa/action-crew/aegis-attack.png) |
| 이지스 · 빔 소드 | 연속 베기의 방향을 바꿔 가며 휘두르는 두 겹의 검광 | [베기](../../qa/action-crew/sword-attack.png) |
| 미카 | 지팡이에서 회전하는 빛과 스킬을 감싸는 두 궤적 | [스킬](../../qa/action-crew/mika-cast.png) |
| 베스퍼 | 장총의 직선 섬광과 발사 전 좁혀지는 조준선 | [사격](../../qa/action-crew/vesper-attack.png) |
| 녹스 | 손끝에 모이는 검붉은 구체와 방사형 빛 | [스킬](../../qa/action-crew/nox-cast.png) |

[기본 화질 시트](../../public/assets/overload/quality-v3/)는 칸당 128픽셀, [성능 우선 시트](../../public/assets/overload/quality-v3/performance/)는 칸당 96픽셀이다. [전투원 원화](../../reference/source-assets/overload/action-crew/)와 [참조 이미지 및 생성 프롬프트](../art/crew-motion.json)를 함께 보관했다.

## 작전 권역

![나이트자에서 바라본 세 작전 권역](../../qa/nightjar/desktop-map.jpg)

지도에서 권역을 선택하면 구역별 목표와 보스, 해방 상태를 확인할 수 있다. ‘다음 작전’을 누르면 미완료 구역의 편성 화면이 열린다. 출격 영상을 생략하고 전장이 준비되는 시점에 진입한다. 첫 대화와 조작 안내는 유지했다.

| 권역 | 구역 미리보기 |
| --- | --- |
| [소버린 내부망](../../qa/nightjar/desktop-sector-0.jpg) | [01 오답 엔진 중앙로](../../qa/nightjar/desktop-preview-1.jpg) · [02 유리 사구](../../qa/nightjar/desktop-preview-2.jpg) · [03 심해 기록고](../../qa/nightjar/desktop-preview-3.jpg) |
| [외곽 생산권역](../../qa/nightjar/desktop-sector-1.jpg) | [04 네온 주조구](../../qa/nightjar/desktop-preview-4.jpg) · [05 폭풍 첨탑](../../qa/nightjar/desktop-preview-5.jpg) · [06 생체 금고](../../qa/nightjar/desktop-preview-6.jpg) |
| [종단 궤도권](../../qa/nightjar/desktop-sector-2.jpg) | [07 일식 중계항](../../qa/nightjar/desktop-preview-7.jpg) · [08 방주 운송로](../../qa/nightjar/desktop-preview-8.jpg) · [09 주권의 왕좌](../../qa/nightjar/desktop-preview-9.jpg) |

[전체 지도와 권역·구역 이미지](../../public/assets/overload/campaign/) · [02·03 구역 이미지](../../public/assets/overload/regions/) · [13장의 생성 프롬프트와 파일별 경로](../art/nightjar-operations.json)

## 헤이븐 방어망

[방어선 선택](../../qa/nightjar/desktop-fronts.jpg)에서 선제 배치, 화력 관제, 최후 방벽 중 하나를 고른다. 첫 공세 전에는 철거 비용을 전부 돌려준다. [04번 포탑](../../qa/nightjar/short-deployment.jpg)을 설치하면 다음 빈 패드가 선택되므로 강화하려면 포탑을 다시 누른다. 두 공세를 막을 때마다 [지휘 기술](../../qa/defense-fronts/desktop-choices.jpg)을 골라 화망을 보완한다. 저격과 공성 주포 경보가 뜨면 해당 적을 눌러 집중 사격을 지시할 수 있다.

[전투 화면](../../qa/defense-fronts/landscape-field.jpg) · [방어선 일러스트 3장](../../public/assets/overload/defense/fronts/) · [생성 프롬프트와 파일별 경로](../art/defense-fronts.json)

## 기지와 인물

[기지](../../qa/haven-contacts/desktop-lobby.jpg)에서 [하나](../../qa/haven-contacts/desktop-hana.jpg), [일리야](../../qa/haven-contacts/desktop-ilya.jpg), [세라](../../qa/haven-contacts/desktop-lark.jpg), [레아](../../qa/haven-contacts/desktop-rhea.jpg)를 선택한다. 인물 탭으로 바로 전환하고 이전 대사를 다시 보거나 담당 시설에 진입할 수 있다. [전투원 상세](../../qa/haven-contacts/desktop-profile.jpg)에서 [기술 성장](../../qa/haven-contacts/desktop-skills.jpg)으로 이동해 비용과 효과를 확인한다. 세라의 별도 항공 지원 전술 화면은 기존 구성을 유지했다.

## 확인 범위

- 전투원 5개 세팅에서 공격·대시·스킬·유나 교대를 두 화질로 40회 확인했다. 8구역에서는 다섯 전투원과 별도 빔 소드 세팅 모두 호송에서 보스 격파까지 같은 전투 상태로 완주했다. [전투원 검증 기록](../../qa/action-crew/captures.json) · [8구역 진행 기록](../../qa/relay/frontline-crew/runs.json)
- 방어전은 브라우저 자동 입력으로 세 방어선을 완주했다. 헤이븐 외곽선 S, 중계망 정전 A, 소버린 야간 공성 S를 받았다. 엔진 시뮬레이션에서는 지휘 명령을 사용한 27개 조합이 모두 승리했다. 별도로 명령을 제한한 9회 중 중계망 정전에서 3회 패배했다. [측정 조건과 세부 결과](defense-fronts-ko.md)
- [권역 선택과 방어선 조작 검증 기록](../../qa/nightjar/report.json)은 격리된 브라우저 저장 슬롯을 사용한다. 화면 크기는 320×568부터 1440×900까지 8종이다. 모바일은 브라우저 터치 에뮬레이션으로 검증했다. 자동 플레이 결과는 실제 이용자 승률을 나타내지 않는다.
- 새 이미지는 OpenAI 내장 이미지 생성 도구로 만들었다. 도구가 모델 버전을 제공하지 않아 특정 버전은 확인할 수 없다. [작전·방어선 원본과 이전 이미지](../../reference/nightjar-operations/) 및 검수 캡처는 로컬에 보관한다. 이 문서의 실행 링크는 로컬 미리보기 서버가 실행 중일 때 사용할 수 있다.
