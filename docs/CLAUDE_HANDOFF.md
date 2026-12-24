# 클로드 인수인계 · 이즈뷰 물류다 V4.1

2026-12-14 기준. 로컬 시연 앱과 검수 도구가 있다. 이 앱을 실제 물류 운영에 연결하지 않는다. 남은 기능과 검증 한계는 [PROGRESS](PROGRESS.md), 검수별 근거는 [QA](QA.md), 요구사항 문단별 색인은 [REQUIREMENTS](REQUIREMENTS.md)에 있다.

## 작업을 이어가는 방법

1. 작업 위치는 `E:\프로젝트\이즈뷰물류다`이다. `git status --short --branch`, `git remote -v`, `git log -1`과 `node kit/verify.mjs`로 현재 작업과 원본 90개를 확인한다. 브랜치는 main만 사용한다. GitHub 대상은 [nan29077/izbeaulogistics](https://github.com/nan29077/izbeaulogistics)이다. 커밋 제목과 본문은 한글로 작성한다. 사용자가 허용한 범위에서만 main으로 푸시한다.
2. CODEX_PROMPT.md 전체와 kit/PLAN_V4.md 01~32, design·checks 자료를 읽는다. 시각 기준은 kit/screens의 V4.1 PNG 16장이다. kit와 초기 배치 파일은 해시 대상이다. 세부 확인 없이 기존 원장, 초대, 사용자 작업을 초기화하지 않는다.
3. [README](../README.md) 순서로 실행한다. 3097 서버가 실행 중이면 먼저 사용자 작업인지 확인한다. 테스트 서버는 같은 포트를 사용하므로 로컬 미리보기 종료 후 테스트하고 원래 실행 상태로 돌린다. 새로운 포트를 사용하거나 다른 Node·DB 프로세스를 종료하지 않는다.
4. 테스트 계정은 로그인 오른쪽 아래에 있다. 한 브라우저 프로필에서 로그인하면 기존 탭에도 세션 변경이 전달된다. 동시 검수는 격리 프로필을 사용한다. 일반 시연 DB에는 이미 980개 입고와 320개 인계가 있으므로 빈 원장 사례는 `node --test tests/handoff.test.mjs`로 확인한다.

## 화면과 공유 링크 변경 사항

- 메인은 창 높이에 맞춰 헤더, 배너, 브랜드 업무 4개, 푸터를 한 화면에 배치한다. 로그인 버튼은 헤더에만 둔다. 하단의 이용 방법 안내는 삭제했다. 서비스 소개 `/service`, 이용 방법 `/guide`, 브랜드 업무 `/brand-work`는 로그인 없이 열리며, 약관과 개인정보처리방침은 이즈뷰 공식 사이트로 연결한다. 배너에는 슬로건 한 문장만 두고 네 가지 업무는 제목과 아이콘으로 표시한다. 배너 높이를 화면 너비에 고정하거나 본문을 숨기면 안 된다. 로그인 후 메인 상단 문구는 ‘대시보드’다. 관리자는 긴 목록과 양식만 본문 안에서 스크롤한다.
- 대시보드의 원형 차트는 역할별 주문·상담·입고·정산 문서를 한 단계에 한 번씩 집계한다. 항목별 건수를 누르면 같은 문서 목록이 열린다. 오른쪽에는 재고 수량, 배송 상자나 정산 금액이 표시된다. 안전 재고는 설정 수량이므로 부족 상품이 있을 때 네 수치의 합이 창고 보유와 다를 수 있다. 690px 이하에서는 차트를 전환한다. 최근 등록은 현재 계정이 조회할 수 있는 최신 문서 세 건이다.
- 공개 헤더는 `app/PublicSite.tsx`의 메뉴 목록을 공유한다. 화면 너비 660px 이하 또는 터치 중심 기기에서 930px 이하이면 `app/PublicMenu.tsx`의 왼쪽 메뉴를 사용한다. 열려 있는 상태에서 데스크톱으로 바뀌면 자동으로 닫힌다.
- 카카오톡과 아이폰 크롬은 초기 화면이 표시될 때 문서 속성을 추가한다. `app/layout.tsx`는 카카오톡에서 html과 body, 아이폰 크롬에서 html에만 React의 속성 불일치 경고를 생략한다. 아이폰 크롬 자동 완성이 추가하는 식별자 때문에 로그인 폼과 이메일·비밀번호 입력 칸도 같은 브라우저에서만 예외 처리한다. 다른 요소의 경고는 계속 검사한다. `tests/mobile.mjs`는 두 경우의 속성 변경과 터치 메뉴를 재현한다.
- Windows 미리보기에서 화면 이동 때 콘솔 창이 열리는 현상을 확인했다. `next.config.mjs`의 `experimental.workerThreads`는 경로 분석 작업을 서버 안에서 실행한다. 설정을 바꾼 후에는 미리보기 서버를 재시작한다. 종료 직후 Next.js가 잠금을 해제하는 데 몇 초 걸릴 수 있다.
- 공개 메인에서 공유할 때 개발용 Cloudflare 임시 터널의 HTTPS 주소는 요청별로 생성된다. 일반 도메인은 `IZ_URL`을 사용한다. 공유 카드는 `app/share.ts`와 원본 `/brand/share.png`를 함께 사용한다. 개발 서버는 같은 출처의 임시 터널에서도 시연 로그인·업무 API를 허용하므로 터널은 시연 데이터로만 사용한다. 터널 종료 후 해당 주소의 카드를 새로 가져올 수 없다.
- 같은 링크의 이전 이미지가 계속 보이면 [카카오톡 URL 메타정보 관리 안내](https://developers.kakao.com/docs/ko/tool/common)에 따라 공개 메인만 조회하고 캐시를 초기화한다. 개별 초대를 입력하면 안 된다. 카카오톡 시연 창은 실제 메시지를 보내지 않는다.

## 코드 위치

|수정하려는 내용|먼저 확인할 파일|
|---|---|
|메타데이터, 공개 경로와 인증 경계|app/share.ts, app/layout.tsx, app/[[...path]]/page.tsx, app/api/route.ts|
|메인·공개 안내·푸터|app/PublicSite.tsx, app/Guides.tsx, app/home.css, app/guides.css|
|대시보드·단계별 문서 목록|app/Dashboard.tsx, app/dashboard.css, app/Work.tsx, lib/dashboard.mjs, lib/overview.mjs|
|로그인·탭·사이드바·프로필·입고|app/Client.tsx, app/NavIcon.tsx, app/Forms.tsx, app/Dialog.tsx, app/style.css|
|목록·작업별 입력·CSV·엑셀·카메라와 라벨|app/Work.tsx, app/Tools.tsx, lib/scan.mjs|
|세션·초대·재설정·소속·센터|lib/auth.mjs, lib/permissions.mjs, lib/sites.mjs|
|업무 호출·응답 필터·감사·중복키·파일|lib/service.mjs|
|수불·예약·발주 계산·과금|lib/core.mjs, lib/billing.mjs|
|입고·실사·주문·포장·인계·상담·정산 상태 전환|lib/operations.mjs 및 lib/permissions.mjs|
|세트·기한·리포트·모의 연동 작업|lib/advanced.mjs, instrumentation.ts, lib/service.mjs|
|DB 초기화·시드·이전·백업|lib/db.mjs, lib/store.mjs, lib/seed.mjs, scripts/split.mjs, scripts/setup.mjs, scripts/import.mjs, scripts/archive.mjs|
|자동 회귀|tests/domain.test.mjs, tests/advanced.test.mjs, tests/handoff.test.mjs, tests/browser.mjs, tests/walkthrough.mjs, tests/windows.mjs, tests/production.mjs 및 tests/*.test.mjs|

## 변경 시 지킬 불변 조건

- 센터별 조회는 `centerLedger`와 `siteStock`, 주문·이송·조립 전 잔량 확인은 `siteAvailable`을 사용한다. 안전재고는 상품 기본 센터부터 배분하며 전사 가용량을 넘기지 않는다. 센터 간 이송 중인 물량은 도착 전까지 출발 센터의 보류 물량으로 집계한다. 원본 원장은 바꾸지 않는다.
- 합포장 해제 시 `unpack`이 상자 안의 각 주문·LOT를 복구한다. 인계·재개봉·배송 변경 등은 `boxFor`와 `options`로 화면과 서버에서 같은 상자 상태를 검사한다. 미매칭 주문의 `raw`에는 배송지 원문이 있으므로 조회 응답과 파일로 내보내지 않는다.
- 수불 사유(`reason`)로 남는 조정 유형과 반품 판정은 `lib/operations.mjs`의 정해진 목록만 받는다. 화면의 선택 목록을 바꾸면 함께 바꾼다. DB 기동은 `lib/db.mjs`의 `connect`가 잠금 파일로 한 번만 실행한다.
- 검수 중에는 서버와 브라우저를 한 번에 한 세트만 사용한다. `pnpm test:e2e`는 조회 실패와 입고 신청 응답 유실을 모의한다. 의도적으로 중단한 네트워크 요청은 재시도가 성공하고 신청이 한 건인지 확인한다.

- POST /api가 인증 쿠키와 요청 출처를 확인한다. service에서 매 요청마다 세션과 현재 소속을 다시 확인한다. 업무 종류를 추가하면 fields, creates 또는 transitions, roleActions, allowed, view, apply를 함께 검토한다. 화면에서 비활성화한 것만으로 권한을 충족하지 않는다.
- 로컬의 iz41.state에는 시연 및 qa 공간별 상태와 버전이 있다. 상품·문서·수불·예약·상자·파일은 별도 테이블에 두고, 이전 형식은 첫 쓰기에서 이전한다. iz41.receipts는 사용자와 요청 ID로 중복을 차단하고 iz41.audit는 접근 이력을 별도로 보관한다. 쓰기 트랜잭션은 한 공간을 잠근다. 직접 DB 값을 수정하지 않는다. 이 구조는 큰 트래픽에 적합한 최종 구조로 검증되지 않았다.
- moves의 출발·도착과 LOT를 따라 실물을 집계한다. holds는 주문·행사 예약 증감이다. 입고 신청과 송장 발행만으로 실물을 증감하지 않는다. 인계 직전 상자 상태, LOT와 운송장을 재검사한다. 인계 시 수불·예약 해제·작업 비용·전송 대기 기록이 같은 트랜잭션 안에 있어야 한다.
- 테스트 로그인은 IZ_PREVIEW 또는 IZ_TEST가 명시된 개발 모드에서만 사용한다. 프로덕션 빌드의 모든 시연 API는 닫혀 있다. .local, .env, 미리보기 제어 키, 백업, 원본 증빙, 실계정·OTP 및 개별 초대 URL을 코드·로그·검수 산출물·Git에 남기지 않는다.

## 다음 구현에 대한 제안

1. 실제 계약의 권한 조합을 시연용 두 센터의 권한 모델과 대조하고 구역별 문서 배정과 미결 이관을 검증한다. 신규 브랜드와 복수 담당자 사례를 현재 A/B 교차 검수에 추가한다.
2. 문서별 테이블 이전 전후 수량과 원장 변경 차단은 `tests/store.test.mjs`로 확인한다. 회귀 기준은 보유 660, 판매 가능 442, 발주 추천 168, 정산 96,000원과 첫 도입·경합 시험이다.
3. [남은 로컬 작업](PROGRESS.md)의 주문·현장·정산 세부 흐름을 확장한다. 실제 연동은 계약·계정·승인된 시험 환경이 마련되면 [운영 안내](OPERATIONS.md)에 따라 확인한다.
4. 변경 뒤 lint, typecheck, test, test:e2e, test:visual, build와 운영 빌드 차단 검사를 실행한다. 비교 파일은 로컬 artifacts/qa에 생긴다. 판정과 한계를 docs/QA.md에 갱신한 후 node scripts/requirements.mjs로 색인을 다시 생성한다.
