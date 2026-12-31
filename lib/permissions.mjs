export const roleActions = {
  logistics: [
    "검수 취소",
    "긴급 접수",
    "세트 작업",
    "방송 대조",
    "일정 승인",
    "보완 요청",
    "일정 제안",
    "반려",
    "배정",
    "입고 검수",
    "적치",
    "입고 마감",
    "이동",
    "실사",
    "조정 요청",
    "승인",
    "승인 반려",
    "요청 처리",
    "리콜",
    "리콜해제",
    "주문 수집",
    "피킹",
    "포장",
    "인계",
    "재출력",
    "취소",
    "보류 해제",
    "회수 확인",
    "배송 변경",
    "주소 변경",
    "반품 접수",
    "반품 도착",
    "회수 종료",
    "판정",
    "방송 확보",
    "방송 전환",
    "방송 종료",
    "상품 등록",
    "위치 등록",
    "출고 중지",
    "재개",
    "재개봉",
    "증빙 추가",
    "태그 실사",
    "센터 이송",
    "이송 도착",
    "구역 이관",
    "채널 매핑",
    "미등록 주문",
    "주문 매칭",
    "합포장",
  ],
  warehouse: [
    "검수 취소",
    "입고 검수",
    "적치",
    "이동",
    "실사",
    "피킹",
    "포장",
    "인계",
    "재출력",
    "회수 확인",
    "반품 도착",
    "판정",
    "재개봉",
    "증빙 추가",
    "태그 실사",
    "이송 도착",
    "합포장",
  ],
  cs: [
    "상담 생성",
    "내부 기록",
    "공개 답변",
    "승인 요청",
    "상담 처리",
    "재발송",
    "환불 요청",
    "환불 결과",
    "교환",
    "반품 접수",
    "취소",
    "출고 중지",
    "주소 변경",
    "배송 변경",
  ],
  purchasing: [
    "발주 기안",
    "발주 승인",
    "승인 반려",
    "공급처 전달",
    "납기 회신",
    "잔량 마감",
    "상품 등록",
    "공급처 등록",
  ],
  billing: [
    "요율 등록",
    "비용 등록",
    "가마감",
    "정산 검토",
    "명세 발행",
    "조정 반영",
    "월 마감",
  ],
  "brand-a": [
    "입고 신청",
    "임시 저장",
    "다시 제출",
    "발송",
    "결과 확인",
    "차이 회신",
    "상담 생성",
    "브랜드 회신",
    "정산 확인",
    "이의 신청",
    "직원 요청",
    "실사 요청",
  ],
  "brand-b": [
    "입고 신청",
    "임시 저장",
    "다시 제출",
    "발송",
    "결과 확인",
    "차이 회신",
    "상담 생성",
    "브랜드 회신",
    "정산 확인",
    "이의 신청",
    "직원 요청",
    "실사 요청",
  ],
};
export const fields = {
  "입고 신청": "date qty transport lot expiry phone note",
  "임시 저장": "date qty transport note",
  "다시 제출": "date qty sku note",
  "일정 승인": "date worker",
  "보완 요청": "note",
  "일정 제안": "date note",
  반려: "note",
  발송: "tracking",
  배정: "worker",
  "검수 취소": "note",
  "긴급 접수": "qty lot note",
  "입고 검수": "scan cartons singles bad lot expiry carton serial",
  적치: "scan to qty",
  "입고 마감": "note",
  "결과 확인": "",
  "차이 회신": "note date",
  이동: "scan from to lot qty",
  실사: "from lot count",
  "태그 실사": "from lot tags",
  "조정 요청": "from lot type qty note",
  승인: "note",
  "승인 반려": "note",
  "요청 처리": "note",
  리콜: "lot note",
  리콜해제: "lot note",
  "주문 수집":
    "external line channel qty paid address version seller broadcast campaign education deadline carrier pallet appointment packing slip receipt gift insert",
  피킹: "scan from lot qty basket",
  포장: "scan lot qty tracking measured confirmPack",
  인계: "box tracking",
  재출력: "box note",
  취소: "note",
  "보류 해제": "paid address note",
  "회수 확인": "to",
  "배송 변경": "box delivery note",
  "주소 변경": "address",
  재개봉: "box note",
  "출고 중지": "note",
  재개: "note",
  "증빙 추가": "box note",
  "세트 작업": "parts method qty to address",
  "방송 대조": "releaseAt",
  "방송 확보": "broadcast seller qty date",
  "방송 전환": "qty external",
  "방송 종료": "note",
  "상담 생성": "parent title qty due channel priority",
  "내부 기록": "note",
  "공개 답변": "note",
  "승인 요청": "note",
  "브랜드 회신": "answer note",
  "상담 처리": "status note cost liability",
  재발송: "qty note",
  "환불 요청": "note",
  "반품 접수": "qty tracking note",
  "반품 도착": "qty lot",
  "회수 종료": "note",
  판정: "good to decision",
  "발주 기안": "qty supplier price discount tax date terms note",
  "발주 승인": "note",
  "공급처 전달": "",
  "납기 회신": "date qty",
  "잔량 마감": "note",
  "상품 등록":
    "brand owner name sku barcode pack safety weight size storage option seller",
  "위치 등록": "to center zone",
  "센터 이송": "from lot qty center",
  "이송 도착": "to",
  "구역 이관": "fromWorker worker note",
  "계약 조건": "brand centers contractActions end",
  "채널 매핑": "channel columns",
  "미등록 주문": "brand channel external line option qty paid address",
  "주문 매칭": "item",
  합포장: "mergeOrders scan tracking confirmPack",
  "공급처 등록": "name phone terms",
  "요율 등록":
    "base extra inboundRate returnRate storageRate materialRate date",
  "환불 결과": "refundStatus refundAmount note",
  교환: "sku qty policy tracking note",
  "비용 등록": "parent title qty price cost",
  가마감: "month",
  "정산 검토": "note",
  "명세 발행": "",
  "조정 반영": "delta note",
  "월 마감": "",
  "정산 확인": "",
  "이의 신청": "note",
  "직원 요청": "note",
  "실사 요청": "note",
  "계약 등록": "name org contract end terms",
  "연동 시험": "provider operation mode",
  재전송: "mode",
  "작업 시작": "",
  "작업 완료": "note",
};
export const creates = [
  "연동 시험",
  "긴급 접수",
  "세트 작업",
  "입고 신청",
  "임시 저장",
  "이동",
  "실사",
  "태그 실사",
  "조정 요청",
  "리콜",
  "리콜해제",
  "주문 수집",
  "방송 확보",
  "상담 생성",
  "발주 기안",
  "상품 등록",
  "위치 등록",
  "공급처 등록",
  "요율 등록",
  "비용 등록",
  "가마감",
  "직원 요청",
  "실사 요청",
  "계약 등록",
  "센터 이송",
  "구역 이관",
  "계약 조건",
  "채널 매핑",
  "미등록 주문",
];
export function can(u, a) {
  if (
    !Object.hasOwn(fields, a) ||
    u.viewer ||
    (a === "승인" && !u.admin && u.template !== "logistics") ||
    (a === "실사" && u.partner) ||
    // 계약에서 허용한 업무만 브랜드에 연다
    (u.partner && Array.isArray(u.contract) && !u.contract.includes(a))
  )
    return false;
  // '승인 요청'은 결정이 아니라 올리는 일이므로 승인 권한이 없어도 된다
  const right =
    a !== "승인 요청" && /승인|마감|반영|명세 발행/.test(a)
      ? "승인"
      : creates.includes(a)
        ? "등록"
        : "변경";
  return (
    u.rights.includes(right) &&
    (u.admin ||
      (["작업 시작", "작업 완료"].includes(a) && !u.partner) ||
      roleActions[u.template]?.includes(a))
  );
}
export function visible(u, p) {
  return (
    (u.brand === "*" || u.brand === p.brand) &&
    (!u.partner || p.owner === "위탁")
  );
}
// 물류관리자·창고작업자는 배정된 센터의 문서만 본다
export function inCenter(u, d) {
  if (u.admin || !["logistics", "warehouse"].includes(u.template)) return true;
  if (!u.warehouse || u.warehouse === "*") return true;
  return [d.center || "1센터", d.dest].includes(u.warehouse);
}
export function allowed(u, d) {
  if (!visible(u, d)) return false;
  if (u.admin) return true;
  if (!inCenter(u, d)) return false;
  if (d.kind === "연동") return false;
  if (d.state === "임시 저장" && (!u.partner || d.creator !== u.id))
    return false;
  if (d.kind === "정산")
    return (
      u.template === "billing" ||
      (u.partner && !u.viewer && !["가마감", "검토 완료"].includes(d.state))
    );
  if (["비용", "요율"].includes(d.kind)) return u.template === "billing";
  if (["발주", "공급처"].includes(d.kind))
    return (
      u.template === "purchasing" ||
      (d.owner === "위탁" &&
        u.partner &&
        d.kind === "발주" &&
        d.state !== "기안")
    );
  if (
    d.kind === "상담" &&
    !u.partner &&
    !["logistics", "cs"].includes(u.template)
  )
    return false;
  if (["실사", "조정"].includes(d.kind))
    return (
      ["logistics", "warehouse"].includes(u.template) &&
      (!d.worker || u.template !== "warehouse" || d.worker === u.id)
    );
  if (u.template === "warehouse") return d.worker === u.id;
  if (u.template === "cs") return d.agent === u.id;
  return true;
}
export const transitions = {
  입고: {
    "검수 취소": "검수 완료|결과 확인",
    "다시 제출": "보완 요청|일정 제안|임시 저장",
    "일정 승인": "신청 제출|일정 제안",
    "보완 요청": "신청 제출",
    "일정 제안": "신청 제출",
    반려: "신청 제출",
    발송: "일정 확정",
    "입고 검수": "발송|일정 확정|부분 적치|결과 확인",
    적치: "검수 완료",
    "입고 마감": "부분 적치|적치 완료",
    "결과 확인": "결과 확인|적치 완료",
    "차이 회신": "부분 적치|적치 완료|결과 확인",
    배정: "일정 확정|발송|검수 완료|부분 적치",
  },
  주문: {
    피킹: "예약|부분 인계|피킹 중|포장 완료",
    포장: "피킹 중|포장 완료|부분 인계",
    인계: "포장 완료|부분 인계|피킹 중",
    취소: "예약|피킹 중|포장 완료|부분 인계|인계 완료|출고 중지|보류|교환 대기",
    재출력: "포장 완료|부분 인계|인계 완료|피킹 중",
    재개봉: "포장 완료|부분 인계|피킹 중",
    "보류 해제": "보류",
    "회수 확인": "회수 대기|주소 변경",
    "주소 변경": "예약|피킹 중|포장 완료|인계 완료",
    "출고 중지": "예약|피킹 중|포장 완료|부분 인계",
    재개: "출고 중지",
    "배송 변경": "부분 인계|인계 완료|반품 요청|취소 완료",
    배정: "예약|피킹 중|포장 완료",
    "반품 접수": "인계 완료|부분 인계|반품 요청|취소 완료",
    "증빙 추가": "포장 완료|부분 인계|인계 완료",
    합포장: "피킹 중",
  },
  미매칭: { "주문 매칭": "매칭 대기" },
  상담: {
    "내부 기록": "*",
    "공개 답변": "*",
    "승인 요청": "접수|창고 확인 중|확인 중",
    "브랜드 회신": "승인 대기",
    "상담 처리": "*",
    재발송: "승인|창고 확인 중|확인 중|접수",
    "환불 요청": "승인|확인 중|접수",
    "환불 결과": "*",
    교환: "승인|창고 확인 중|확인 중|접수|회수 중",
  },
  반품: {
    "반품 도착": "회수 요청|부분 도착",
    "회수 종료": "회수 요청|부분 도착",
    판정: "검수 대기",
    배정: "회수 요청",
  },
  방송: {
    "방송 대조": "진행 중",
    "방송 전환": "진행 중",
    "방송 종료": "진행 중",
  },
  발주: {
    "발주 승인": "기안",
    "승인 반려": "기안",
    "공급처 전달": "승인",
    "납기 회신": "전달",
    "잔량 마감": "납기 회신",
  },
  정산: {
    "정산 검토": "가마감",
    "명세 발행": "검토 완료",
    "조정 반영": "이의 접수",
    "정산 확인": "명세서 발행",
    "이의 신청": "명세서 발행",
    "월 마감": "브랜드 확인",
  },
  조정: { 승인: "승인 대기", "승인 반려": "승인 대기" },
  이송: { "이송 도착": "이송 중", 배정: "이송 중" },
  실사: { 승인: "차이 재검수", "승인 반려": "차이 재검수" },
  "직원 요청": { "요청 처리": "대기" },
  "실사 요청": { "요청 처리": "대기" },
};
export function boxFor(action, box) {
  if (action === "배송 변경") return box.state === "인계 완료";
  if (["인계", "재개봉"].includes(action)) return box.state === "포장 완료";
  return box.state !== "무효";
}
export function pickingLeft(d, boxes) {
  const units = (rows) => rows.reduce((n, r) => n + r.qty, 0);
  return (
    d.remaining -
    units(d.picked) -
    units(boxes.filter((b) => b.state === "포장 완료"))
  );
}
export function options(u, d, boxes) {
  const own = d.kind === "주문" ? boxes.filter((b) => b.doc === d.id) : [];
  return Object.entries(transitions[d.kind] || {})
    .filter(
      ([a, states]) =>
        can(u, a) && (states === "*" || states.split("|").includes(d.state)),
    )
    .map(([a]) => a)
    .filter((a) => {
      if (a === "검수 취소")
        return (
          !!d.lastInspection &&
          d.lastInspection.q - d.lastInspection.bad === d.pending
        );
      if (a === "입고 검수") return d.arrived < d.expected;
      // 처리 단계를 바꿔도 판매처 결과를 받을 때까지 환불 결과를 등록할 수 있다
      if (a === "환불 결과") return d.refund === "판매처 확인 대기";
      if (d.kind !== "주문") return true;
      if (fields[a].split(" ").includes("box"))
        return own.some((b) => boxFor(a, b));
      // 일부만 인계하고 취소한 주문도 인계한 수량은 반품받는다
      if (a === "반품 접수") return d.handed > 0;
      if (a === "피킹") return pickingLeft(d, own) > 0;
      if (a === "포장") return d.picked.length > 0;
      if (a === "합포장")
        return (
          pickingLeft(d, own) === 0 && !own.some((b) => b.state === "포장 완료")
        );
      return true;
    });
}
