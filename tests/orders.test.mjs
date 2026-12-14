import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.mjs";
import { stock } from "../lib/core.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { view } from "../lib/service.mjs";
import { wave } from "../lib/advanced.mjs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
const sample = seed();
const make = () => {
  const s = structuredClone(sample);
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const op = user("logistics"),
    w = user("warehouse");
  const go = (action, v = {}, u = op) =>
    apply(s, u, action, { item: "A1", ...v });
  const order = (qty, external, extra = {}) =>
    go("주문 수집", {
      qty,
      external,
      address: "서울 마포구 시연로 1",
      ...extra,
    });
  const pick = (d) =>
    go(
      "피킹",
      {
        id: d.id,
        lot: "L01",
        from: "A-03-02",
        scan: "CR-050",
        qty: d.qty,
        basket: "01",
      },
      w,
    );
  return { s, user, op, w, go, order, pick, st: () => stock(s, s.items[0]) };
};

test("주문 · 채널별 열 매핑 저장과 브랜드 비노출", () => {
  const { s, go, user } = make();
  const columns =
    "화주,판매처,주문번호,품목번호,옵션코드,수량,결제상태,배송지,차수,셀러,방송";
  go("채널 매핑", { channel: "스토어A", columns });
  eq(s.mappings["스토어A"].columns[4], "옵션코드");
  assert.throws(
    () => go("채널 매핑", { channel: "B", columns: "a,b" }),
    /11개/,
  );
  eq(Object.keys(view(s, user("brand-a")).mappings).length, 0);
  eq(view(s, user("logistics")).mappings["스토어A"].columns.length, 11);
});

test("주문 · 미등록 옵션은 보류했다가 상품 매칭 후 예약", () => {
  const { s, go, st, user } = make();
  const row = {
    brand: "A",
    channel: "스토어A",
    external: "UN-1",
    option: "라온 크림 대용량",
    qty: 4,
    paid: "확인",
    address: "시연 배송지",
  };
  const d = go("미등록 주문", row);
  eq(d.kind, "미매칭");
  eq(d.state, "매칭 대기");
  for (const role of ["brand-a", "brand-viewer", "cs", "superadmin"])
    assert.ok(!JSON.stringify(view(s, user(role))).includes(row.address));
  eq(go("미등록 주문", row).id, d.id, "같은 주문행은 한 번만 보류");
  eq(st().available, 442, "매칭 전에는 예약하지 않는다");
  assert.throws(() => go("주문 매칭", { id: d.id, item: "B1" }), /같은 화주/);
  go("주문 매칭", { id: d.id, item: "A1" });
  eq(d.state, "매칭 완료");
  const o = s.docs.find((x) => x.id === d.order);
  eq(o.state, "예약");
  eq(o.qty, 4);
  eq(st().available, 438);
  eq(
    s.items[0].option,
    "라온 크림 대용량",
    "다음 파일부터 같은 옵션 자동 인식",
  );
});

test("합포장 · 같은 배송지 주문 2건을 한 상자로 포장하고 함께 인계", () => {
  const { s, go, order, pick, st, w } = make();
  const a = order(2, "MG-1"),
    b = order(3, "MG-2"),
    other = order(1, "MG-3", { address: "부산 시연구 2" });
  for (const d of [a, b, other]) pick(d);
  assert.throws(
    () =>
      go(
        "합포장",
        { id: a.id, mergeOrders: other.id, scan: "CR-050", tracking: "T-9" },
        w,
      ),
    /배송지/,
  );
  assert.throws(
    () =>
      go(
        "합포장",
        { id: a.id, mergeOrders: b.id, scan: "XX", tracking: "T-9" },
        w,
      ),
    /스캔 누락/,
  );
  go(
    "합포장",
    { id: a.id, mergeOrders: b.id, scan: "CR-050", tracking: "T-1" },
    w,
  );
  const box = s.boxes.at(-1);
  eq(box.qty, 5);
  eq(box.lines.length, 2);
  eq(a.state, "포장 완료");
  eq(b.state, "합포장");
  const before = st();
  go("인계", { id: a.id, box: box.id, tracking: "T-1" }, w);
  eq(a.state, "인계 완료");
  eq(b.state, "인계 완료");
  eq(a.handed + b.handed, 5);
  eq(st().onHand, before.onHand - 5);
  eq(st().reserved, before.reserved - 5);
  const fee = s.docs.find((d) => d.id === "F-" + box.id);
  eq(fee.total, 900 + 4 * 100, "한 상자 기본료와 추가 수량");
});

for (const action of ["재개봉", "취소", "주소 변경"]) {
  test(
    "합포장 · " + action + " 시 주문별로 분리하고 기존 송장을 무효화",
    () => {
      const { s, go, order, pick, st } = make();
      const a = order(2, "M1"),
        b = order(3, "M2");
      pick(a);
      pick(b);
      go("합포장", {
        id: a.id,
        mergeOrders: b.id,
        scan: "CR-050",
        tracking: "T1",
      });
      const box = s.boxes.at(-1);
      go(action, {
        id: a.id,
        box: box.id,
        note: "다시 포장",
        address: "변경 주소",
      });
      eq(box.state, "무효");
      eq(s.queue.filter((j) => j.type === "송장 취소").length, 1);
      eq(a.picked[0].qty, 2);
      eq(b.picked[0].qty, 3);
      eq(b.state, "피킹 중");
      eq(b.mergedBox, undefined);
      if (action !== "재개봉") go("회수 확인", { id: a.id, to: "A-03-02" });
      go("포장", {
        id: b.id,
        qty: 3,
        lot: "L01",
        scan: "CR-050",
        tracking: "T2",
      });
      go("인계", { id: b.id, box: s.boxes.at(-1).id, tracking: "T2" });
      eq(st().onHand, 657);
      eq(st().reserved, action === "취소" ? 180 : 182);
    },
  );
}

test("합포장 · 같은 브랜드라도 위탁과 자사 매입은 분리", () => {
  const { order, pick, go } = make();
  const a = order(1, "C1"),
    b = order(1, "C2", { item: "C1" });
  pick(a);
  pick(b);
  assert.throws(
    () =>
      go("합포장", {
        id: a.id,
        mergeOrders: b.id,
        scan: "CR-050",
        tracking: "T3",
      }),
    /소유자/,
  );
});

test("분할 출고 · 포장 직후 남은 수량을 피킹하고 인계 가능한 상자만 안내", () => {
  const { order, go, s, user } = make();
  const { id } = order(3, "S1");
  const one = {
    id,
    qty: 1,
    scan: "CR-050",
    lot: "L01",
    from: "A-03-02",
    basket: "01",
  };
  go("피킹", one);
  const actions = () =>
    view(s, user("warehouse")).docs.find((x) => x.id === id).actions;
  assert.ok(!actions().includes("인계"));
  go("포장", { ...one, tracking: " S1 " });
  eq(s.boxes.at(-1).tracking, "S1");
  assert.ok(actions().includes("피킹"));
  go("피킹", { ...one, qty: 2 });
  assert.ok(!actions().includes("피킹"));
  assert.throws(() => go("포장", { ...one, tracking: "S1" }), /중복/);
  go("인계", { id, box: s.boxes.at(-1).id, tracking: "S1" });
  assert.ok(!actions().includes("인계"));
});

test("피킹 동선 · 마감 순 바구니와 선반 순서, 위치 부족 분할", () => {
  const { s, order, user } = make();
  order(300, "WV-1", { deadline: "2026-12-14T15:00" });
  order(2, "WV-2", { deadline: "2026-12-14T18:00" });
  const w = user("warehouse");
  const all = wave(s, w, view(s, w).docs);
  eq(all.orders, 4, "라온뷰티 3건과 모아웨어 1건");
  eq(all.units, 482);
  assert.deepEqual(
    all.route.map((x) => x.location + " " + x.sku),
    ["A-03-02 CR-050", "A-03-02 KN-022", "B-02-01 CR-050"],
  );
  eq(all.route[0].qty, 400);
  eq(all.route[2].qty, 42);
  eq(all.short.length, 0);
  eq(all.baskets[0].qty, 300, "마감이 빠른 주문이 첫 바구니");
  const early = wave(s, w, view(s, w).docs, "2026-12-14T16:00");
  assert.ok(!early.baskets.some((x) => x.qty === 2));
  const zoneA = { ...w, zones: ["A"] };
  const limited = wave(s, zoneA, view(s, w).docs);
  assert.ok(limited.route.every((x) => x.zone === "A"));
  assert.ok(limited.short.length > 0, "담당 구역 밖 재고는 부족으로 표시");
});
