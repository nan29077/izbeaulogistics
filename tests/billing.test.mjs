import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.mjs";
import { stock, day } from "../lib/core.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { accrueStorage, rateAt } from "../lib/billing.mjs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
const sample = seed();
const make = () => {
  const s = structuredClone(sample);
  s.items.push({
    ...structuredClone(s.items[0]),
    id: "A2",
    sku: "CR-100",
    name: "수분크림 100mL",
    barcodes: ["0000100"],
    safety: 0,
  });
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const [op, w, cs, a, bill] = [
    "logistics",
    "warehouse",
    "cs",
    "brand-a",
    "billing",
  ].map(user);
  const go = (action, v = {}, u = op) =>
    apply(s, u, action, { item: "A1", ...v });
  const fees = (title) =>
    s.docs.filter((d) => d.kind === "비용" && d.title.startsWith(title));
  return { s, op, w, cs, a, bill, go, fees, st: () => stock(s, s.items[0]) };
};
const put = (go, w, a, n = 24) => {
  const d = go("입고 신청", { qty: n, date: day() }, a);
  go("일정 승인", { id: d.id, date: day() });
  go("입고 검수", { id: d.id, singles: n, scan: "CR-050" }, w);
  go("적치", { id: d.id, scan: "CR-050", qty: n, to: "A-03-02" }, w);
  return d;
};

test("교환 · 회수 후 출고는 교환품을 확보하고 반품 판정 뒤 피킹을 연다", () => {
  const { s, go, cs, w, st } = make();
  s.moves.push({
    ...s.moves.find((m) => m.reason === "적치"),
    id: "M-A2",
    item: "A2",
    qty: 10,
    from: "",
    to: "A-03-02",
  });
  const c = go(
    "상담 생성",
    { parent: "O-081", title: "옵션 교환", qty: 1 },
    cs,
  );
  assert.throws(
    () =>
      go(
        "교환",
        { id: c.id, qty: 1, sku: "CR-100", policy: "회수 후 출고" },
        cs,
      ),
    /필수/,
  );
  go(
    "교환",
    {
      id: c.id,
      qty: 1,
      sku: "CR-100",
      policy: "회수 후 출고",
      tracking: "R-1",
    },
    cs,
  );
  eq(c.state, "교환 진행");
  const swap = s.docs.find((d) => d.id === c.exchange);
  const back = s.docs.find((d) => d.id === c.returnDoc);
  eq(swap.item, "A2");
  eq(swap.state, "교환 대기");
  eq(stock(s, s.items[3]).available, 9, "교환품은 먼저 확보");
  assert.throws(() => go("피킹", { id: swap.id, item: "A2" }, w));
  assert.throws(() => go("재발송", { id: c.id, qty: 1 }, cs));
  go("반품 도착", { id: back.id, qty: 1, lot: "L01" }, w);
  go("판정", { id: back.id, good: 1, to: "A-03-02" }, w);
  eq(back.state, "판정 완료");
  eq(swap.state, "예약");
  eq(st().onHand, 661);
});

test("교환 · 선출고는 즉시 예약, 같은 상담 중복 교환 차단", () => {
  const { s, go, cs } = make();
  const c = go("상담 생성", { parent: "O-081", title: "교환", qty: 1 }, cs);
  go("교환", { id: c.id, qty: 1, policy: "선출고", tracking: "R-2" }, cs);
  eq(s.docs.find((d) => d.id === c.exchange).state, "예약");
  const again = go(
    "상담 생성",
    { parent: "O-081", title: "재요청", qty: 1 },
    cs,
  );
  assert.throws(
    () =>
      go(
        "교환",
        { id: again.id, qty: 1, policy: "선출고", tracking: "R-3" },
        cs,
      ),
    /기존 재처리/,
  );
});

test("교환 · 이미 회수 접수한 수량은 다시 교환 회수할 수 없다", () => {
  const { go, cs } = make();
  go("반품 접수", { id: "O-081", qty: 2, tracking: "BACK" }, cs);
  const c = go("상담 생성", { parent: "O-081", title: "교환", qty: 1 }, cs);
  assert.throws(
    () =>
      go(
        "교환",
        {
          id: c.id,
          qty: 1,
          tracking: "BACK2",
          policy: "선출고",
        },
        cs,
      ),
    /기존 재처리/,
  );
});

test("환불 · 판매처 결과 대조 전에는 완료로 다루지 않는다", () => {
  const { go, cs } = make();
  const c = go("상담 생성", { parent: "O-081", title: "환불", qty: 1 }, cs);
  go("환불 요청", { id: c.id }, cs);
  eq(c.refund, "판매처 확인 대기");
  go(
    "환불 결과",
    {
      id: c.id,
      refundStatus: "완료",
      refundAmount: 32000,
      note: "판매처 승인",
    },
    cs,
  );
  eq(c.refund, "환불 완료");
  eq(c.refundAmount, 32000);
  eq(c.state, "고객 안내");
});

test("자동 요율 · 입고·반품·출고 작업별 청구와 마감 후 이월", () => {
  const { s, go, w, a, cs, bill, fees } = make();
  put(go, w, a, 24);
  eq(fees("입고 작업")[0].total, 24 * 30);
  const r = go("반품 접수", { id: "O-081", qty: 2, tracking: "RT-1" }, cs);
  go("반품 도착", { id: r.id, qty: 2, lot: "R1" }, w);
  go("판정", { id: r.id, good: 1, to: "A-03-02", decision: "불량" }, w);
  eq(fees("반품 검수")[0].total, 1000);
  const month = day().slice(0, 7);
  const closed = go("가마감", { month }, bill);
  assert.ok(closed.amount.total >= 720 + 1000);
  const late = put(go, w, a, 10);
  const carried = fees("입고 작업").find((d) => d.parent === late.id);
  assert.notEqual(carried.month, month);
  eq(carried.carried, "마감 후 이월");
  eq(fees("입고 작업").filter((d) => d.invoice === closed.id).length, 1);
});

test("자동 요율 · 보관료 일별 점유 누적은 하루 한 번", () => {
  const { s } = make();
  accrueStorage(s, "2026-12-14");
  accrueStorage(s, "2026-12-14");
  accrueStorage(s, "2026-12-15");
  const d = s.docs.find((x) => x.id === "ST-A-C-2026-12");
  eq(d.days.length, 2);
  eq(d.total, 660 * 2);
  eq(
    s.docs.some((x) => x.id.startsWith("ST-B")),
    false,
    "보관 단가 없는 계약",
  );
});

test("자동 요율 · 소급 요율은 미청구분 재계산, 청구분은 정정 항목", () => {
  const { s, go, w, a, bill, fees } = make();
  put(go, w, a, 24);
  const yesterday = new Date(Date.now() + 9 * 3600000 - 86400000)
    .toISOString()
    .slice(0, 10);
  go("요율 등록", { date: yesterday, inboundRate: 40 }, bill);
  eq(fees("입고 작업")[0].total, 24 * 40);
  eq(rateAt(s.brands[0], day()).base, 900, "지정하지 않은 단가는 유지");
  go("가마감", { month: day().slice(0, 7) }, bill);
  go("요율 등록", { date: yesterday, inboundRate: 50 }, bill);
  const fix = fees("소급 정정")[0];
  eq(fix.total, 24 * 10);
  go("요율 등록", { date: yesterday, inboundRate: 50 }, bill);
  eq(fees("소급 정정").length, 1, "반복 소급 시 중복 청구 방지");
  go("요율 등록", { date: yesterday, inboundRate: 45 }, bill);
  eq(
    fees("소급 정정").reduce((n, d) => n + d.total, 0),
    24 * 5,
  );
  assert.notEqual(fix.month, day().slice(0, 7));
  assert.throws(() =>
    go("요율 등록", { date: "2999-01-01", inboundRate: 1 }, bill),
  );
});
