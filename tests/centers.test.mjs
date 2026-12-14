import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seed } from "../lib/seed.mjs";
import { stock, day } from "../lib/core.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { view } from "../lib/service.mjs";
import { can } from "../lib/permissions.mjs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
const sample = seed();
const make = () => {
  const s = structuredClone(sample);
  for (const u of s.users) if (u.id.startsWith("staff-")) u.demo = true;
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const go = (u, action, v = {}) => apply(s, u, action, { item: "A1", ...v });
  return { s, user, go, st: () => stock(s, s.items[0]) };
};

test("센터 · 2센터 작업자는 1센터 문서를 보지 못하고 관리자는 모두 본다", () => {
  const { s, user } = make();
  const far = user("staff-1"),
    ops = user("logistics"),
    admin = user("superadmin");
  eq(far.warehouse, "2센터");
  s.docs.find((d) => d.id === "O-083").worker = "staff-1";
  eq(
    view(s, far).docs.some((d) => d.id === "O-083"),
    false,
    "센터가 다른 배정 문서",
  );
  assert.ok(view(s, ops).docs.some((d) => d.id === "O-083"));
  assert.ok(view(s, admin).docs.length >= view(s, ops).docs.length);
  assert.ok(view(s, far).locations.includes("E-01-01"));
  eq(view(s, far).locations.includes("A-03-02"), false);
});

test("센터 · 2센터 입고는 2센터 작업자와 2센터 선반으로만 처리", () => {
  const { s, user, go, st } = make();
  const a = user("brand-a"),
    b = user("brand-b"),
    admin = user("superadmin"),
    ops = user("logistics"),
    far = user("staff-1");
  const d = go(a, "입고 신청", {
    qty: 48,
    date: day(),
    transport: "택배",
    center: "2센터",
  });
  eq(d.center, "2센터");
  const near = go(a, "입고 신청", { qty: 48, date: day(), transport: "택배" });
  assert.notEqual(near.id, d.id, "센터가 다른 신청은 중복이 아니다");
  assert.throws(
    () =>
      go(ops, "주문 수집", {
        center: "2센터",
        external: "CENTER",
        qty: 1,
        address: "시연",
      }),
    /센터/,
  );
  assert.throws(
    () =>
      go(b, "입고 신청", { item: "B1", qty: 1, date: day(), center: "2센터" }),
    /계약된 보관 센터/,
  );
  assert.throws(() => go(ops, "일정 승인", { id: d.id, date: day() }));
  assert.throws(
    () =>
      go(admin, "일정 승인", { id: d.id, date: day(), worker: "warehouse" }),
    /센터·화주/,
  );
  go(admin, "일정 승인", { id: d.id, date: day(), worker: "staff-1" });
  go(far, "입고 검수", { id: d.id, cartons: 2, scan: "CR-050" });
  assert.throws(
    () => go(far, "적치", { id: d.id, scan: "CR-050", qty: 48, to: "A-03-02" }),
    /센터/,
  );
  go(far, "적치", { id: d.id, scan: "CR-050", qty: 48, to: "E-01-01" });
  eq(st().onHand, 708);
  eq(st().cells.find((c) => c.location === "E-01-01").center, "2센터");
  const scoped = view(s, far);
  eq(scoped.items[0].onHand, 48);
  eq(scoped.items[0].reserved, 0);
  assert.ok(!JSON.stringify(scoped).includes("A-03-02"));
  const nearStock = view(s, ops).items.find((p) => p.id === "A1");
  eq(nearStock.onHand, 660);
  eq(nearStock.available, 442);
  eq(
    go(admin, "주문 수집", {
      external: "FAR",
      center: "2센터",
      address: "시연",
      qty: 40,
    }).state,
    "예약",
  );
  eq(
    go(admin, "주문 수집", {
      external: "FAR2",
      center: "2센터",
      address: "시연",
      qty: 9,
    }).state,
    "보류",
  );
  eq(
    go(admin, "주문 수집", {
      external: "FAR3",
      center: "2센터",
      address: "시연",
      qty: 8,
    }).state,
    "예약",
  );
});

test("입고 · 전량 파손 검수 취소 후 발송 단계에서 다시 검수", () => {
  const { go, user, st } = make();
  const brand = user("brand-a"),
    ops = user("logistics"),
    worker = user("warehouse");
  const d = go(brand, "입고 신청", { date: day(), qty: 4 });
  go(ops, "일정 승인", { id: d.id, date: day() });
  go(brand, "발송", { id: d.id, tracking: "IN1" });
  go(worker, "입고 검수", { id: d.id, singles: 4, bad: 4, scan: "CR-050" });
  go(worker, "검수 취소", { id: d.id, note: "계수 오류" });
  eq(d.state, "발송");
  eq(st().onHand, 660);
  go(worker, "입고 검수", { id: d.id, singles: 4, scan: "CR-050" });
  eq(d.pending, 4);
});

test("센터 · 담당 구역 밖 선반 이동 차단", () => {
  const { s, user, go } = make();
  const ops = user("logistics"),
    zoneA = user("staff-4");
  assert.deepEqual(zoneA.zones, ["A"]);
  go(ops, "배정", { id: "O-083", worker: "staff-4" });
  assert.throws(
    () =>
      go(zoneA, "이동", {
        scan: "CR-050",
        from: "A-03-02",
        to: "B-02-01",
        lot: "L01",
        qty: 1,
      }),
    /담당 센터·구역/,
  );
  eq(s.docs.filter((d) => d.kind === "이동").length, 0);
});

test("센터 이송 · 이송 중에는 판매 불가, 도착 후 보유 유지", () => {
  const { s, user, go, st } = make();
  const ops = user("logistics"),
    far = user("staff-1");
  const t = go(ops, "센터 이송", {
    from: "A-03-02",
    lot: "L01",
    qty: 10,
    center: "2센터",
  });
  eq(st().onHand, 660);
  eq(st().available, 432);
  assert.throws(() => go(far, "이송 도착", { id: t.id, to: "E-01-01" }));
  go(ops, "배정", { id: t.id, worker: "staff-1" });
  assert.throws(
    () => go(far, "이송 도착", { id: t.id, to: "A-03-02" }),
    /센터|구역/,
  );
  go(far, "이송 도착", { id: t.id, to: "E-01-01" });
  eq(t.state, "도착 완료");
  eq(st().onHand, 660);
  eq(st().available, 442);
  assert.ok(view(s, far).docs.some((d) => d.id === t.id));
  assert.throws(
    () =>
      go(ops, "센터 이송", {
        item: "B1",
        from: "A-03-02",
        lot: "L01",
        qty: 1,
        center: "2센터",
      }),
    /계약에 없는 센터/,
  );
});

test("계약 · 승인 상한과 계약 허용 업무 교집합", () => {
  const { s, user, go, st } = make();
  const ops = user("logistics"),
    admin = user("superadmin");
  eq(ops.limit, 500);
  const big = go(admin, "조정 요청", {
    from: "A-03-02",
    lot: "L01",
    type: "증가",
    qty: 600,
    note: "실물 추가 확인",
  });
  assert.throws(() => go(ops, "승인", { id: big.id, note: "확인" }), /상한/);
  const small = go(admin, "조정 요청", {
    from: "A-03-02",
    lot: "L01",
    type: "증가",
    qty: 5,
    note: "실물 추가 확인",
  });
  go(ops, "승인", { id: small.id, note: "확인" });
  eq(st().onHand, 665);
  apply(s, admin, "계약 조건", {
    brand: "A",
    centers: "1센터",
    contractActions: "입고 신청,상담 생성,정산 확인",
  });
  const a = user("brand-a");
  eq(can(a, "입고 신청"), true);
  eq(can(a, "발송"), false);
  eq(can(a, "이의 신청"), false);
  assert.deepEqual(a.centers, ["1센터"]);
  assert.throws(
    () => go(a, "입고 신청", { qty: 1, date: day(), center: "2센터" }),
    /계약된 보관 센터/,
  );
});

test("이관 · 센터가 맞는 작업자에게만 미결 업무 이관, 권한 변경 시 자동 이관", () => {
  const { s, user, go } = make();
  const ops = user("logistics"),
    admin = user("superadmin");
  const far = go(ops, "구역 이관", {
    fromWorker: "warehouse",
    worker: "staff-1",
    note: "교대",
  });
  eq(far.moved.length, 0);
  assert.ok(far.skipped.includes("O-083"));
  const near = go(ops, "구역 이관", {
    fromWorker: "warehouse",
    worker: "staff-5",
    note: "교대",
  });
  assert.ok(near.moved.includes("O-083"));
  eq(s.docs.find((d) => d.id === "O-083").worker, "staff-5");
  const before = s.docs.find((d) => d.id === "O-083");
  before.worker = "staff-6";
  auth(
    s,
    "권한 변경",
    {
      id: "staff-6",
      email: "staff6@demo.invalid",
      template: "warehouse",
      brand: "*",
      rights: "조회 변경",
      warehouse: "2센터",
      confirm: "정우진",
    },
    "",
    admin,
  );
  eq(before.worker, "superadmin");
  eq(before.history.at(-1).action, "권한 변경 이관");
});

test("신규 브랜드 C · 복수 담당자와 A/B/C 교차 차단", () => {
  const { s, user, go } = make();
  const admin = user("superadmin");
  const p = apply(s, admin, "상품 등록", {
    brand: "C",
    owner: "위탁",
    name: "시연 토너",
    sku: "TN-300",
    barcode: "0000300",
    pack: 12,
  });
  for (const id of ["c-1", "c-2"])
    s.users.push({
      id,
      email: id + "@demo.invalid",
      name: "C 담당 " + id,
      active: true,
      demo: true,
      avatar: 1,
      initial: 1,
      grants: [
        {
          template: "brand-a",
          brand: "C",
          rights: "조회 등록 변경 승인 내보내기",
          warehouse: "1센터",
        },
      ],
    });
  const c1 = user("c-1"),
    c2 = user("c-2"),
    a = user("brand-a"),
    b = user("brand-b");
  const draft = apply(s, c1, "임시 저장", {
    item: p.id,
    qty: 12,
    date: day(),
    note: "초안",
  });
  const sent = apply(s, c1, "입고 신청", { item: p.id, qty: 24, date: day() });
  assert.deepEqual(
    view(s, c2).items.map((x) => x.id),
    [p.id],
  );
  assert.ok(view(s, c2).docs.some((d) => d.id === sent.id));
  eq(
    view(s, c2).docs.some((d) => d.id === draft.id),
    false,
  );
  assert.ok(view(s, c1).docs.some((d) => d.id === draft.id));
  for (const other of [a, b]) {
    eq(
      view(s, other).docs.some((d) => d.id === sent.id),
      false,
    );
    eq(
      view(s, other).items.some((x) => x.id === p.id),
      false,
    );
  }
  eq(
    view(s, c1).docs.some((d) => d.brand !== "C"),
    false,
  );
  assert.throws(() =>
    apply(s, c1, "입고 신청", { item: "A1", qty: 1, date: day() }),
  );
  assert.ok(randomUUID());
});
