# 클로드 인수인계 · 이즈뷰 물류다 V4.1

2026-12-14 기준. 로컬 시연 앱과 검수 도구가 있다. 이 앱을 실제 물류 운영에 연결하지 않는다. 남은 기능과 검증 한계는 [PROGRESS](PROGRESS.md), 검수별 근거는 [QA](QA.md), 요구사항 문단별 색인은 [REQUIREMENTS](REQUIREMENTS.md)에 있다.

## 작업을 이어가는 방법

1. 작업 위치는 `E:\프로젝트\이즈뷰물류다`이다. `git status --short --branch`, `git remote -v`, `git log -1`과 `node kit/verify.mjs`로 현재 작업과 원본 90개를 확인한다. 브랜치는 main만 사용한다. GitHub 대상은 [nan29077/izbeaulogistics](https://github.com/nan29077/izbeaulogistics)이다. 커밋 제목과 본문은 한글로 작성한다. 사용자가 허용한 범위에서만 main으로 푸시한다.
2. CODEX_PROMPT.md 전체와 kit/PLAN_V4.md 01~32, design·checks 자료를 읽는다. 시각 기준은 kit/screens의 V4.1 PNG 16장이다. kit와 초기 배치 파일은 해시 대상이다. 세부 확인 없이 기존 원장, 초대, 사용자 작업을 초기화하지 않는다.
3. [README](../README.md) 순서로 실행한다. 3097 서버가 실행 중이면 먼저 사용자 작업인지 확인한다. 테스트 서버는 같은 포트를 사용하므로 로컬 미리보기 종료 후 테스트하고 원래 실행 상태로 돌린다. 새로운 포트를 사용하거나 다른 Node·DB 프로세스를 종료하지 않는다.
4. 테스트 계정은 로그인 오른쪽 아래에 있다. 한 브라우저 프로필에서 로그인하면 기존 탭에도 세션 변경이 전달된다. 동시 검수는 격리 프로필을 사용한다. 일반 시연 DB에는 이미 980개 입고와 320개 인계가 있으므로 빈 원장 사례는 `node --test tests/handoff.test.mjs`로 확인한다.

## 코드 위치

|수정하려는 내용|먼저 확인할 파일|
|---|---|
|메타데이터, 공개 경로와 인증 경계|app/layout.tsx, app/[[...path]]/page.tsx, app/api/route.ts|
|대시보드·로그인·탭·프로필·입고|app/Client.tsx, app/Forms.tsx, app/style.css|
|목록·작업별 입력·CSV·엑셀·카메라와 라벨|app/Work.tsx, app/Tools.tsx, lib/scan.mjs|
|세션·초대·재설정·소속|lib/auth.mjs, lib/permissions.mjs|
|업무 호출·응답 필터·감사·중복키·파일|lib/service.mjs|
|수불·예약·발주 계산·과금|lib/core.mjs|
|입고·실사·주문·포장·인계·상담·정산 상태 전환|lib/operations.mjs 및 lib/permissions.mjs|
|세트·기한·리포트·모의 연동 작업|lib/advanced.mjs, instrumentation.ts, lib/service.mjs|
|DB 초기화·시드·이전·백업|lib/db.mjs, lib/seed.mjs, scripts/setup.mjs, scripts/import.mjs, scripts/archive.mjs|
|자동 회귀|tests/domain.test.mjs, tests/advanced.test.mjs, tests/handoff.test.mjs, tests/browser.mjs, tests/windows.mjs, tests/production.mjs|

## 변경 시 지킬 불변 조건

- POST /api가 인증 쿠키와 요청 출처를 확인한다. service에서 매 요청마다 세션과 현재 소속을 다시 확인한다. 업무 종류를 추가하면 fields, creates 또는 transitions, roleActions, allowed, view, apply를 함께 검토한다. 화면에서 비활성화한 것만으로 권한을 충족하지 않는다.
- 로컬의 iz41.state에는 시연 및 qa 공간별로 JSONB 한 행이 있다. iz41.receipts는 사용자와 요청 ID로 중복을 차단하고 iz41.audit는 접근 이력을 별도로 보관한다. 쓰기 트랜잭션은 한 공간을 잠근다. 직접 DB 값을 수정하지 않는다. 이 구조는 큰 트래픽에 적합한 최종 구조로 검증되지 않았다.
- moves의 출발·도착과 LOT를 따라 실물을 집계한다. holds는 주문·행사 예약 증감이다. 입고 신청과 송장 발행만으로 실물을 증감하지 않는다. 인계 직전 상자 상태, LOT와 운송장을 재검사한다. 인계 시 수불·예약 해제·작업 비용·전송 대기 기록이 같은 트랜잭션 안에 있어야 한다.
- 테스트 로그인은 IZ_PREVIEW 또는 IZ_TEST가 명시된 개발 모드에서만 사용한다. 프로덕션 빌드의 모든 시연 API는 닫혀 있다. .local, .env, 미리보기 제어 키, 백업, 원본 증빙, 실계정·OTP 및 개별 초대 URL을 코드·로그·검수 산출물·Git에 남기지 않는다.

## 다음 구현에 대한 제안

1. 실제 계약의 권한 조합과 여러 센터의 위치를 먼저 모델링하고 각 구역에 배정된 문서 및 미결 이관을 검증한다. 신규 브랜드와 복수 담당자 사례를 현재 A/B 교차 검수에 추가한다.
2. 원장과 처리 내역을 문서별 테이블로 분리할 때 동일 데이터로 이전 전후 수량을 대조한다. 회귀 기준은 보유 660, 판매 가능 442, 발주 추천 168, 정산 96,000원과 첫 도입·경합 시험이다.
3. [남은 로컬 작업](PROGRESS.md)의 주문·현장·정산 세부 흐름을 확장한다. 실제 연동은 계약·계정·승인된 시험 환경이 마련되면 [운영 안내](OPERATIONS.md)에 따라 확인한다.
4. 변경 뒤 lint, typecheck, test, test:e2e, test:visual, build와 운영 빌드 차단 검사를 실행한다. 비교 파일은 로컬 artifacts/qa에 생긴다. 판정과 한계를 docs/QA.md에 갱신한 후 node scripts/requirements.mjs로 색인을 다시 생성한다.
