// 대시보드 지표와 확인할 업무를 실제 문서·원장에서 계산한다.
// 지표 이름과 단위는 시안의 역할별 정의를 따르고, 숫자를 누르면 같은 조건의 근거 목록이 열린다.
import { forecast, sum, day, closed } from "./core.mjs";
const open = (d) => !closed(d);
const is = (d, kind, states) =>
  d.kind === kind && (!states || states.split("|").includes(d.state));
const title = (d, items) =>
  d.title ||
  d.external ||
  items.find((i) => i.id === d.item)?.name ||
  d.kind;
// 처리 기한: 날짜 형식이면 24시간 이내, 시연 문구는 '오늘'이 들어간 경우
export function urgent(d, at = Date.now()) {
  if (!d.due || !open(d)) return false;
  const t = Date.parse(d.due);
  return Number.isNaN(t) ? /오늘/.test(d.due) : t - at <= 86400000;
}
// 최근 28일 인계량으로 하루 판매량을 잡아 보충이 필요한 상품을 고른다
export function refill(s, items) {
  const since = Date.now() - 28 * 86400000;
  return items.filter((p) => {
    const out = sum(
      s.moves.filter(
        (m) => m.item === p.id && m.reason === "인계" && Date.parse(m.at) >= since,
      ),
      "qty",
    );
    const daily = Math.ceil(out / 28);
    const r = forecast({
      daily,
      lead: 5,
      review: 3,
      safety: p.safety,
      normal: p.onHand - p.held,
      reserved: p.reserved + p.live,
      scheduled: 0,
      packSize: p.pack || 1,
    });
    return r.suggested > 0 || p.shortage > 0;
  });
}
export function metrics(s, u, data) {
  const { docs, items, boxes, accounts, brands } = data;
  // 창고작업자 화면에는 배정 문서만 내려가고 담당자 칸은 가려진다
  const mine =
    u.template === "warehouse" ? docs : docs.filter((d) => d.worker === u.id);
  const t = u.template;
  const lists = {
    superadmin: () => [
      brands,
      accounts.filter((x) => x.active && !x.disabled),
      accounts.filter((x) => !x.active && !x.disabled),
      [
        ...docs.filter(
          (d) =>
            is(d, "조정", "승인 대기") ||
            is(d, "실사", "차이 재검수") ||
            is(d, "정산", "이의 접수") ||
            is(d, "상담", "승인 대기") ||
            is(d, "미매칭", "매칭 대기"),
        ),
        ...s.queue
          .filter((j) => ["결과 조회 필요", "실패"].includes(j.status))
          .map((j) => ({ id: j.doc, title: j.id, state: j.status })),
      ],
    ],
    logistics: () => [
      docs.filter((d) => is(d, "입고", "신청 제출|일정 제안|일정 확정|발송")),
      docs.filter((d) => is(d, "입고", "검수 완료|부분 적치")),
      docs.filter(
        (d) =>
          is(d, "주문") &&
          boxes.some((b) => b.doc === d.id && b.state === "포장 완료"),
      ),
      docs.filter(
        (d) => is(d, "주문", "보류|출고 중지|교환 대기") || is(d, "미매칭", "매칭 대기"),
      ),
    ],
    warehouse: () => {
      const active =
        "피킹 중|포장 완료|부분 인계|검수 완료|부분 적치|검수 대기|부분 도착|이송 중";
      const working = mine.filter((d) => open(d) && active.split("|").includes(d.state));
      return [
        mine.filter(open),
        mine.filter((d) => !open(d)),
        working,
        mine.filter((d) => open(d) && !working.includes(d)),
      ];
    },
    cs: () => [
      docs.filter((d) => is(d, "상담", "접수")),
      docs.filter((d) =>
        is(d, "상담", "승인|반려|확인 중|창고 확인 중|회수 중|교환 진행|재발송 준비|고객 안내"),
      ),
      docs.filter((d) => is(d, "상담", "승인 대기|환불 요청")),
      docs.filter((d) => d.kind === "상담" && urgent(d)),
    ],
    purchasing: () => {
      const soon = (d) => {
        const at = Date.parse(d.date);
        return !Number.isNaN(at) && at - Date.now() <= 3 * 86400000;
      };
      return [
        docs.filter((d) => is(d, "발주", "기안|승인")),
        docs.filter((d) => is(d, "발주", "전달|납기 회신") && soon(d)),
        docs.filter(
          (d) => is(d, "입고") && open(d) && ((d.short || 0) > 0 || (d.bad || 0) > 0),
        ),
        refill(s, items),
      ];
    },
    billing: () => {
      const month = day().slice(0, 7);
      const latest = (b) =>
        docs
          .filter((d) => d.kind === "정산" && d.brand === b.id)
          .sort((x, y) => (y.month || "").localeCompare(x.month || ""))[0];
      const target = brands.filter(
        (b) =>
          latest(b) ||
          docs.some((d) => d.kind === "비용" && d.brand === b.id && d.month === month),
      );
      const by = (states) =>
        target
          .filter((b) => states.split("|").includes(latest(b)?.state))
          .map((b) => ({ ...b, state: latest(b).state }));
      return [
        target,
        by("검토 완료|브랜드 확인|마감"),
        by("가마감|명세서 발행"),
        by("이의 접수"),
      ];
    },
  };
  const make = lists[t] || lists[u.admin ? "superadmin" : ""];
  const groups = make?.();
  return u.sampleKpis.map(({ label, value }, i) => {
    const unit = value.slice(-1);
    if (u.partner) {
      const key = ["received", "handed", "onHand", "available"][i];
      return { label, value: sum(items, key).toLocaleString("ko-KR") + unit, list: [] };
    }
    const list = groups?.[i] || [];
    return {
      label,
      value: list.length.toLocaleString("ko-KR") + unit,
      list: list.map((x) => ({
        id: x.id,
        title: x.title || x.name || title(x, items),
        state: x.state || label,
      })),
    };
  });
}
// 확인할 업무: 지금 이 계정이 처리할 수 있는 문서를 기한·접수 순으로 보여 준다
export function queue(u, docs, items, limit = 3) {
  const rank = (d) =>
    (urgent(d) ? "0" : "1") + (Date.parse(d.due || d.date) ? d.due || d.date : "9999") + d.at;
  const act = docs
    .filter((d) => d.actions?.length && open(d))
    .sort((a, b) => rank(a).localeCompare(rank(b)));
  const recent = docs
    .filter((d) => d.history.length && !act.includes(d))
    .sort((a, b) => b.history.at(-1).at.localeCompare(a.history.at(-1).at));
  const rest = docs
    .filter((d) => open(d) && !act.includes(d) && !recent.includes(d))
    .sort((a, b) => b.at.localeCompare(a.at));
  const minor = ["내부 기록", "공개 답변", "증빙 추가", "재출력", "배정"];
  const label = (d) =>
    (act.includes(d) && d.actions.find((a) => !minor.includes(a))) || d.kind;
  return [...act, ...recent, ...rest].slice(0, limit).map((d) => [
    label(d),
    d.id + "  /  " + title(d, items),
    d.state,
    d.due || d.date || (act.includes(d) ? "처리 대기" : "상세 보기"),
    d.id,
  ]);
}
