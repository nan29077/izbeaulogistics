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

// 수불 시각을 옮기고 그날 재고를 바꿔 앱이 꺼져 있던 기간을 만든다
const past = (s, at) => s.moves.forEach((m) => (m.at = at));
const later = (s, at, qty) =>
  s.moves.push({
    ...s.moves.find((m) => m.item === "A1" && m.reason === "적치"),
    id: "M-" + at,
    qty,
    from: "A-03-02",
    to: "",
    at,
  });

test("보관료 · 꺼져 있던 날은 그날 0시 재고로 한 번만 채운다", () => {
  const { s } = make();
  // 한국 시각 12월 10일 09시에 입고, 12일 23시 30분에 60개 반출
  past(s, "2026-12-10T00:00:00.000Z");
  accrueStorage(s, "2026-12-11");
  later(s, "2026-12-12T14:30:00.000Z", 60);
  accrueStorage(s, "2026-12-15");
  accrueStorage(s, "2026-12-15");
  accrueStorage(s, "2026-12-16");
  const d = s.docs.find((x) => x.id === "ST-A-C-2026-12");
  assert.deepEqual(
    d.days.map((x) => [x.date.slice(8), x.units]),
    [["11", 660], ["12", 660], ["13", 600], ["14", 600], ["15", 600], ["16", 600]],
  );
  eq(d.total, 660 * 2 + 600 * 4);
  eq(d.qty, d.total);
  const filled = d.history.filter((h) => h.action === "보관료 보충");
  eq(filled.length, 1);
  assert.match(filled[0].note, /2026-12-12 ~ 2026-12-14 중 3일 · 1,860원/);
  const own = s.docs.find((x) => x.id === "ST-A-P-2026-12");
  eq(own.days.length, 6, "자사 재고도 따로 채운다");
});

test("보관료 · 확인 표시가 없는 기존 원장도 빠진 날만 채운다", () => {
  const { s } = make();
  past(s, "2026-12-10T00:00:00.000Z");
  for (const date of ["2026-12-11", "2026-12-12", "2026-12-14"])
    accrueStorage(s, date);
  // 이 기능이 생기기 전 원장: 13일이 비고 확인 표시가 없다
  for (const d of s.docs.filter((x) => x.auto === "storageRate")) {
    const gone = d.days.find((x) => x.date === "2026-12-13");
    d.days = d.days.filter((x) => x !== gone);
    d.qty -= gone.units;
    d.total -= gone.units;
  }
  for (const b of s.brands) delete b.storageFilled;
  accrueStorage(s, "2026-12-14");
  const d = s.docs.find((x) => x.id === "ST-A-C-2026-12");
  assert.deepEqual(
    d.days.map((x) => x.date.slice(8)),
    ["11", "12", "13", "14"],
  );
  eq(d.total, 660 * 4);
});

test("보관료 · 가마감한 달은 다음 열린 달로 넘긴다", () => {
  const { s, go, bill } = make();
  past(s, "2026-11-27T00:00:00.000Z");
  accrueStorage(s, "2026-11-28");
  const closed = go("가마감", { month: "2026-11" }, bill);
  const amount = closed.amount.total;
  accrueStorage(s, "2026-12-02");
  eq(s.docs.find((x) => x.id === "ST-A-C-2026-11").days.length, 1);
  eq(closed.amount.total, amount, "마감 금액은 그대로");
  assert.deepEqual(
    s.docs.find((x) => x.id === "ST-A-C-2026-12").days.map((x) => x.date),
    ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"],
  );
});

test("보관료 · 단가 0원이던 날은 나중에 지난 요율을 등록해도 청구하지 않는다", () => {
  const { s, go, bill } = make();
  past(s, "2026-12-01T00:00:00.000Z");
  const brand = s.brands[0];
  brand.rates[0].storageRate = 0;
  accrueStorage(s, "2026-12-03");
  const add = (date, at, storageRate) =>
    (go("요율 등록", { date, storageRate }, bill).at = at);
  add("2026-12-02", "2026-12-05T01:00:00.000Z", 2);
  const dates = () =>
    s.docs
      .find((x) => x.id === "ST-A-C-2026-12")
      .days.map((x) => [x.date.slice(8), x.price]);
  accrueStorage(s, "2026-12-07");
  assert.deepEqual(dates(), [["05", 2], ["06", 2], ["07", 2]]);
  // 확인 표시가 없던 원장이어도 결과가 같다
  delete brand.storageFilled;
  accrueStorage(s, "2026-12-08");
  assert.deepEqual(dates(), [["05", 2], ["06", 2], ["07", 2], ["08", 2]]);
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
