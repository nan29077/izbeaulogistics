import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.mjs";
import { day } from "../lib/core.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { view } from "../lib/service.mjs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
const make = () => {
  const s = seed();
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const kpi = (id) =>
    Object.fromEntries(
      view(s, user(id)).kpis.map((k) => [k.label, [parseInt(k.value), k.list]]),
    );
  const go = (id, action, v = {}) =>
    apply(s, user(id), action, { item: "A1", ...v });
  return { s, user, kpi, go };
};

test("대시보드 · 시드에는 가상 작업이 없고 모든 지표가 문서에서 나온다", () => {
  const { s, kpi } = make();
  eq(s.tasks.length, 0);
  const admin = kpi("superadmin");
  eq(admin["계약 브랜드"][0], 12);
  eq(admin["활성 계정"][0], 37);
  eq(admin["초대 대기"][0], 3);
  const brand = kpi("brand-a");
  assert.deepEqual(
    [brand["실제 입고"][0], brand["누적 출고"][0], brand["창고 보유"][0], brand["판매 가능"][0]],
    [980, 320, 660, 442],
  );
  for (const id of ["logistics", "warehouse", "cs", "purchasing", "billing"])
    for (const [label, [n, list]] of Object.entries(kpi(id)))
      eq(n, list.length, id + " " + label + " 숫자와 근거 목록");
});

test("대시보드 · 업무 처리에 따라 역할별 지표가 바뀐다", () => {
  const { kpi, go } = make();
  const before = kpi("logistics")["입고 예정"][0];
  const d = go("brand-a", "입고 신청", { qty: 24, date: day() });
  eq(kpi("logistics")["입고 예정"][0], before + 1);
  assert.ok(kpi("logistics")["입고 예정"][1].some((x) => x.id === d.id));
  go("logistics", "일정 승인", { id: d.id, date: day() });
  go("warehouse", "입고 검수", { id: d.id, singles: 24, scan: "CR-050" });
  eq(kpi("logistics")["검수 중"][0], 1);
  assert.ok(kpi("warehouse")["진행 중"][1].some((x) => x.id === d.id));
  const cs = kpi("cs")["신규"][0];
  go("cs", "상담 생성", { parent: "O-081", title: "문의", qty: 1 });
  eq(kpi("cs")["신규"][0], cs + 1);
  go("brand-a", "이의 신청", { id: "B-100", note: "확인 요청" });
  eq(kpi("billing")["이의 접수"][0], 1);
  eq(kpi("superadmin")["확인 요청"][0], 1);
  const held = kpi("logistics")["출고 보류"][0];
  go("logistics", "주문 수집", { qty: 1, external: "D-1", address: "" });
  eq(kpi("logistics")["출고 보류"][0], held + 1, "주소 오류 보류");
});

test("대시보드 · 확인할 업무는 실제 문서로 열리고 브랜드는 상품 합계", () => {
  const { s, user, go } = make();
  const ops = view(s, user("logistics"));
  assert.ok(ops.rows.length > 0);
  for (const r of ops.rows) assert.ok(ops.docs.some((d) => d.id === r[4]));
  const bill = view(s, user("billing"));
  eq(bill.rows[2][2], "96,000원");
  apply(s, user("superadmin"), "상품 등록", {
    brand: "A",
    owner: "위탁",
    name: "토너",
    sku: "TN-1",
    barcode: "0000901",
    pack: 10,
  });
  const p = s.items.at(-1);
  const d = go("brand-a", "입고 신청", { item: p.id, qty: 10, date: day() });
  go("logistics", "일정 승인", { id: d.id, date: day() });
  apply(s, user("warehouse"), "입고 검수", { id: d.id, item: p.id, singles: 10, scan: "TN-1" });
  const a = view(s, user("brand-a"));
  eq(parseInt(a.kpis[0].value), 990, "두 상품 입고 합계");
});
