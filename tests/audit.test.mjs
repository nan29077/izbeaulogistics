// 2026-12-24 전체 점검에서 재현한 오류의 회귀 시험
import { test } from "node:test";
import assert from "node:assert/strict";
import { seed } from "../lib/seed.mjs";
import { stock, Rule } from "../lib/core.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity, dateOrEmpty } from "../lib/auth.mjs";
import { view } from "../lib/service.mjs";
import { parseScan } from "../lib/scan.mjs";
import { decodeText } from "../lib/text.mjs";
import { wave } from "../lib/advanced.mjs";
import { can } from "../lib/permissions.mjs";
import { init, transaction } from "../lib/db.mjs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
const sample = seed();
const make = () => {
  const s = structuredClone(sample);
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const go = (a, v, id) => apply(s, user(id), a, { item: "A1", ...v });
  const seen = (id, doc) => view(s, user(id)).docs.find((d) => d.id === doc);
  return { s, user, go, seen };
};
const inbound = (go, qty = 1) => {
  const { id } = go(
    "입고 신청",
    { date: "2027-01-04", qty, transport: "택배" },
    "brand-a",
  );
  go("일정 승인", { id, date: "2027-01-04", worker: "warehouse" }, "logistics");
  return id;
};

test("날짜 · 달력에 없는 날짜를 거부한다", () => {
  assert.throws(() => dateOrEmpty("2027-02-31"), Rule);
  eq(dateOrEmpty("2028-02-29"), "2028-02-29");
});

test("스캐너 · GS1 말일 표기와 제조일이 섞인 코드를 읽는다", () => {
  const r = parseScan("(01)00000000000050(11)270601(17)280200(10)L9");
  eq(r.expiry, "2028-02-29");
  eq(r.lot, "L9");
  eq(parseScan("010000000000005011270601172709301" + "0L7").lot, "L7");
});

test("입고 · 검수 취소한 일련번호를 다시 검수하고 중복은 막는다", () => {
  const { s, go } = make();
  s.items[0].barcodes.push("00000000000050");
  const scan = { scan: "0000050", singles: 1, serial: "S1" };
  const id = inbound(go);
  go("입고 검수", { id, ...scan }, "warehouse");
  go("검수 취소", { id, note: "오검수" }, "warehouse");
  go("입고 검수", { id, ...scan }, "warehouse");
  const other = inbound(go, 2);
  assert.throws(() => go("입고 검수", { id: other, ...scan }, "warehouse"), /중복/);
  assert.throws(
    () => go("입고 검수", { id: other, scan: "(01)00000000000050(17)271350", singles: 1 }, "warehouse"),
    /날짜/,
  );
});

test("수불 · 조정 유형과 반품 판정에 입고·인계 사유를 넣을 수 없다", () => {
  const { go } = make();
  const v = { from: "A-03-02", lot: "L01", qty: 1, note: "시험" };
  assert.throws(() => go("조정 요청", { ...v, type: "인계" }, "logistics"), /유형/);
  const { id } = go("긴급 접수", { qty: 2 }, "logistics");
  assert.throws(
    () => go("판정", { id, good: 1, to: "A-03-02", decision: "입고" }, "warehouse"),
    /판정/,
  );
});

test("승인 · 잘못된 조정·실사·발주 기안을 사유와 함께 반려한다", () => {
  const { s, go, seen } = make();
  const before = stock(s, s.items[0]).onHand;
  const v = { from: "A-03-02", lot: "L01", qty: 1, note: "시험", type: "감소" };
  const { id } = go("조정 요청", v, "logistics");
  assert.throws(() => go("승인 반려", { id }, "superadmin"), Rule);
  assert.throws(() => go("승인 반려", { id, note: "x" }, "warehouse"), Rule);
  go("승인 반려", { id, note: "수량 재확인" }, "superadmin");
  eq(seen("superadmin", id).state, "반려");
  assert.throws(() => go("승인", { id, note: "x" }, "superadmin"), Rule);
  eq(stock(s, s.items[0]).onHand, before);
  const po = go("발주 기안", { qty: 24, date: "2027-01-10" }, "purchasing");
  eq(go("승인 반려", { id: po.id, note: "보류" }, "purchasing").state, "반려");
});

test("요청 · 브랜드의 직원·실사 요청을 물류관리자가 회신하고 종료한다", () => {
  const { go, seen } = make();
  for (const kind of ["직원 요청", "실사 요청"]) {
    const { id } = go(kind, { note: "확인 부탁드립니다" }, "brand-a");
    assert.deepEqual(seen("logistics", id).actions, ["요청 처리"]);
    assert.deepEqual(seen("brand-a", id).actions, []);
    go("요청 처리", { id, note: "처리했습니다" }, "logistics");
    const mine = seen("brand-a", id);
    eq(mine.state, "완료");
    eq(mine.history.at(-1).note, "처리했습니다");
  }
});

test("개인정보 · 브랜드가 보는 처리 이력에 직원 계정이 없다", () => {
  const { go, seen, user } = make();
  const id = inbound(go);
  assert.deepEqual(
    seen("brand-a", id).history.map((h) => h.by),
    [user("brand-a").id, "담당자"],
  );
  eq(seen("logistics", id).history.at(-1).by, "logistics");
});

test("센터 · 2센터 관리자의 긴급 접수는 2센터와 2센터 작업자로 등록한다", () => {
  const { s, go, seen } = make();
  s.users.find((u) => u.id === "logistics").grants[0].warehouse = "2센터";
  const d = go("긴급 접수", { qty: 1 }, "logistics");
  eq(d.center, "2센터");
  const g = s.users.find((u) => u.id === d.worker).grants[0];
  eq(g.warehouse, "2센터");
  assert.ok(seen("logistics", d.id));
});

test("주문 · 일부 인계 후 취소해도 인계 수량은 반품받는다", () => {
  const { s, go, seen } = make();
  const { id } = go(
    "주문 수집",
    { external: "PART-1", qty: 5, address: "시연" },
    "logistics",
  );
  const own = { id, scan: "0000050", lot: "L01", qty: 2 };
  go("피킹", { ...own, from: "A-03-02", basket: "1" }, "warehouse");
  go("포장", { ...own, tracking: "PART-T1" }, "warehouse");
  assert.ok(!seen("cs", id).actions.includes("반품 접수"));
  const box = s.boxes.find((b) => b.doc === id);
  go("인계", { id, box: box.id, tracking: "PART-T1" }, "warehouse");
  eq(go("취소", { id, note: "잔량 취소" }, "cs").state, "취소 완료");
  const back = { id, tracking: "PART-R1" };
  assert.throws(() => go("반품 접수", { ...back, qty: 3 }, "cs"), /초과/);
  eq(go("반품 접수", { ...back, qty: 2 }, "cs").state, "회수 요청");
});

test("주문 · 꺼내지 않은 주문은 주소 변경 후 바로 피킹할 수 있다", () => {
  const { go, seen } = make();
  eq(go("주소 변경", { id: "O-083", address: "새 배송지" }, "cs").state, "예약");
  assert.ok(seen("warehouse", "O-083").actions.includes("피킹"));
});

test("상담 · 판매처가 환불을 거절하면 재발송으로 이어 갈 수 있다", () => {
  const { go } = make();
  const { id } = go(
    "상담 생성",
    { parent: "O-080", title: "파손", qty: 1, channel: "톡톡" },
    "cs",
  );
  go("환불 요청", { id }, "cs");
  assert.throws(() => go("재발송", { id, qty: 1 }, "cs"), Rule);
  go("환불 결과", { id, refundStatus: "거절", note: "기간 경과" }, "cs");
  assert.ok(go("재발송", { id, qty: 1 }, "cs").reship);
});

test("계약 · 없는 허용 업무 이름을 막고 새 상품은 계약 센터에 둔다", () => {
  const { go } = make();
  assert.throws(
    () => go("계약 조건", { brand: "A", centers: "1센터", contractActions: "입고신청" }, "superadmin"),
    /입고신청/,
  );
  go("계약 조건", { brand: "C", centers: "2센터" }, "superadmin");
  const p = go(
    "상품 등록",
    { brand: "C", owner: "위탁", name: "새 상품", sku: "C-1", barcode: "1", pack: 1 },
    "superadmin",
  );
  eq(p.warehouse, "2센터");
});

test("파일 · 한국어 엑셀 CSV(EUC-KR)와 UTF-8을 모두 읽는다", () => {
  const euc = Uint8Array.from([0xc1, 0xd6, 0xb9, 0xae]);
  eq(decodeText(euc), "주문");
  eq(decodeText(new TextEncoder().encode("\ufeff주문")), "주문");
});

// 2026-12-31 전체 점검에서 재현한 오류의 회귀 시험
const collect = (go, v = {}) =>
  go("주문 수집", { external: "HOLD-" + Math.random(), qty: 2, address: "시연", ...v }, "logistics");

test("주문 · 결제·주소·재고 보류를 사유를 해소한 뒤 예약으로 바꾼다", () => {
  const { s, go, seen } = make();
  const unpaid = collect(go, { paid: "미확인", address: "" });
  eq(unpaid.hold, "결제 미확인");
  assert.ok(seen("logistics", unpaid.id).actions.includes("보류 해제"));
  const id = unpaid.id;
  assert.throws(() => go("보류 해제", { id, paid: "미확인" }, "logistics"), /결제/);
  assert.throws(() => go("보류 해제", { id, paid: "확인" }, "logistics"), /배송지/);
  const before = stock(s, s.items[0]).available;
  eq(go("보류 해제", { id, paid: "확인", address: "서울 1" }, "logistics").state, "예약");
  eq(stock(s, s.items[0]).available, before - 2);
  const big = collect(go, { qty: "1,000" });
  eq(big.qty, 1000);
  eq(big.hold, "재고 부족");
  assert.throws(() => go("보류 해제", { id: big.id }, "logistics"), /부족/);
});

test("주문 · 인계 뒤 요청한 새 배송지를 남기고 목록에는 노출하지 않는다", () => {
  const { s, go, seen } = make();
  const id = "O-081";
  go("주소 변경", { id, address: "부산 새주소" }, "cs");
  eq(s.docs.find((d) => d.id === id).requestedAddress, "부산 새주소");
  for (const role of ["cs", "superadmin", "brand-a"])
    assert.ok(!JSON.stringify(seen(role, id)).includes("부산 새주소"));
});

test("상담 · 환불 결과를 기다리며 단계를 바꿔도 결과를 등록하고 종결은 막는다", () => {
  const { go, seen } = make();
  const { id } = go("상담 생성", { parent: "O-080", title: "파손", qty: 1 }, "cs");
  assert.ok(!seen("cs", id).actions.includes("환불 결과"));
  go("환불 요청", { id }, "cs");
  go("상담 처리", { id, status: "고객 안내" }, "cs");
  assert.throws(() => go("상담 처리", { id, status: "종결" }, "cs"), /환불 결과/);
  go("환불 결과", { id, refundStatus: "완료", refundAmount: "12,000", note: "확인" }, "cs");
  eq(seen("cs", id).refundAmount, 12000);
  eq(go("상담 처리", { id, status: "종결" }, "cs").state, "종결");
});

test("상담 · 내보내기 전에 취소한 재발송은 다시 처리할 수 있다", () => {
  const { go } = make();
  const { id } = go("상담 생성", { parent: "O-080", title: "누락", qty: 1 }, "cs");
  const { reship } = go("재발송", { id, qty: 1 }, "cs");
  go("상담 처리", { id, status: "확인 중" }, "cs");
  assert.throws(() => go("재발송", { id, qty: 1 }, "cs"), Rule);
  go("취소", { id: reship, note: "주소 오류" }, "cs");
  assert.notEqual(go("재발송", { id, qty: 1 }, "cs").reship, reship);
});

test("상담 · 브랜드가 반려한 상담과 두 번째 CS 담당자의 접수가 업무 목록에 남는다", () => {
  const { s, go, seen, user } = make();
  const { id } = go("상담 생성", { parent: "O-080", title: "교환", qty: 1 }, "cs");
  go("승인 요청", { id, note: "검토" }, "cs");
  go("브랜드 회신", { id, answer: "반려", note: "기간 경과" }, "brand-a");
  const busy = view(s, user("cs")).kpis[1].list.map((x) => x.id);
  assert.ok(busy.includes(id));
  const first = s.users.find((u) => u.id === "cs");
  const next = s.users.find((u) => u.id === "staff-9");
  next.grants = structuredClone(first.grants);
  first.disabled = true;
  const o = collect(go);
  eq(o.agent, "staff-9");
  assert.ok(seen("logistics", o.id));
});

test("반품 · 오지 않은 수량의 회수를 끝내고 다시 접수한다", () => {
  const { go } = make();
  const v = { id: "O-080", tracking: "R-1" };
  const back = go("반품 접수", { ...v, qty: 93 }, "cs");
  assert.throws(() => go("반품 접수", { ...v, qty: 1 }, "cs"), /초과/);
  assert.throws(() => go("회수 종료", { id: back.id }, "logistics"), Rule);
  go("반품 도착", { id: back.id, qty: 3, lot: "L01" }, "warehouse");
  go("판정", { id: back.id, good: 3, to: "A-03-02" }, "warehouse");
  const done = go("회수 종료", { id: back.id, note: "미입고" }, "logistics");
  eq(done.state, "판정 완료");
  eq(done.qty, 3);
  assert.throws(() => go("반품 접수", { ...v, qty: 91 }, "cs"), /초과/);
  eq(go("반품 접수", { ...v, qty: 90 }, "cs").state, "회수 요청");
});

test("피킹 동선 · 일부만 꺼낸 주문의 남은 수량도 안내한다", () => {
  const { s, go, user } = make();
  const u = user("warehouse");
  const units = () => wave(s, u, view(s, u).docs).units;
  const before = units();
  go("피킹", { id: "O-083", scan: "0000050", lot: "L01", qty: 100, from: "A-03-02", basket: "1" }, "warehouse");
  eq(units(), before - 100);
});

test("계정 · 만료 계정은 기한을, 끝난 계약은 종료일을 고쳐 다시 연다", () => {
  const { s, go, user } = make();
  const admin = user("superadmin");
  const confirm = s.users.find((x) => x.id === "superadmin").name;
  const u = s.users.find((x) => x.id === "staff-5");
  Object.assign(u, { until: "2026-01-31", disabled: true });
  assert.throws(() => auth(s, "해제", { id: u.id, confirm }, "", admin), /기한/);
  const grant = { ...u.grants[0], id: u.id, email: u.email, until: "2099-12-31", confirm };
  auth(s, "권한 변경", grant, "", admin);
  eq(u.disabled, true);
  auth(s, "해제", { id: u.id, confirm }, "", admin);
  eq(u.disabled, false);
  const brand = s.brands[0];
  brand.end = "2026-01-31";
  go("계약 조건", { brand: "A", centers: "1센터", end: "" }, "superadmin");
  eq(brand.end, "2026-01-31");
  go("계약 조건", { brand: "A", centers: "1센터", end: "2099-12-31" }, "superadmin");
  eq(brand.end, "2099-12-31");
});

test("DB · 연결이 끊겨도 서버가 종료되지 않고 다시 연결한다", async () => {
  process.env.IZ_SPACE = "qa-audit-" + process.pid;
  await init(seed());
  await assert.rejects(
    transaction((_, c) => c.query("select pg_terminate_backend(pg_backend_pid())"), false),
  );
  eq(await transaction((s) => s.items.length, false), 3);
});

// 2026-12-31 재점검에서 재현한 오류
test("주문 · 일부를 인계한 주문은 새 버전으로 전체 수량을 다시 예약하지 않는다", () => {
  const { s, go } = make();
  const v = { external: "DUP-1", line: "1", channel: "자사몰", qty: 10, paid: "확인", address: "가상 주소", gift: "거울", deadline: "2027-01-04T10:00" };
  const o = go("주문 수집", v, "logistics");
  const box = (tracking, qty) => {
    go("피킹", { id: o.id, scan: "0000050", lot: "L01", qty, from: "A-03-02", basket: "1" }, "warehouse");
    go("포장", { id: o.id, scan: "0000050", lot: "L01", qty, tracking, confirmPack: "확인" }, "warehouse");
    return s.boxes.at(-1).id;
  };
  go("인계", { id: o.id, box: box("D-1", 4), tracking: "D-1" }, "warehouse");
  box("D-2", 6);
  go("주소 변경", { id: o.id, address: "새 가상 주소" }, "logistics");
  go("회수 확인", { id: o.id, to: "A-03-02" }, "logistics");
  eq(o.state, "예약");
  eq(o.remaining, 6);
  assert.throws(() => go("주문 수집", { ...v, version: 2 }, "logistics"), /일부를 인계/);
  eq(o.remaining, 6);
});

test("주문 · 변경 파일에 없는 사은품·마감 지시는 유지한다", () => {
  const { go } = make();
  const v = { external: "KEEP-1", line: "1", channel: "자사몰", qty: 2, paid: "확인", address: "가상 주소" };
  go("주문 수집", { ...v, gift: "거울", deadline: "2027-01-04T10:00" }, "logistics");
  const o = go("주문 수집", { ...v, qty: 3, version: 2 }, "logistics");
  eq(o.qty, 3);
  eq(o.gift, "거울");
  eq(o.deadline, "2027-01-04T10:00");
  eq(go("주문 수집", { ...v, qty: 3, version: 3, gift: "" }, "logistics").gift, "");
});

test("재고 · 판매 가능 수량이 없어도 리콜 재고를 폐기할 수 있다", () => {
  const { s, go } = make();
  go("리콜", { lot: "L01", note: "회수" }, "logistics");
  eq(stock(s, s.items[0]).available, 0);
  const before = stock(s, s.items[0]).onHand;
  const d = go("조정 요청", { from: "B-02-01", lot: "L01", type: "폐기", qty: 12, note: "리콜 폐기" }, "logistics");
  go("승인", { id: d.id, note: "확인" }, "superadmin");
  eq(stock(s, s.items[0]).onHand, before - 12);
});

test("취소 · 전량 반품된 주문은 닫히고, 오지 않은 반품은 인계 완료로 돌아간다", () => {
  const { s, go } = make();
  const o = s.docs.find((d) => d.id === "O-081");
  const back = () => go("반품 접수", { id: o.id, qty: 2, tracking: "B" }, "logistics");
  go("취소", { id: o.id, note: "고객 취소" }, "logistics");
  eq(o.state, "반품 요청");
  go("회수 종료", { id: back().id, note: "미발송" }, "logistics");
  eq(o.state, "인계 완료");
  go("취소", { id: o.id, note: "다시 취소" }, "logistics");
  const r = back();
  go("반품 도착", { id: r.id, qty: 2, lot: "L01" }, "logistics");
  eq(o.state, "반품 요청");
  go("판정", { id: r.id, good: 2, to: "A-03-02" }, "logistics");
  eq(o.state, "취소 완료");
});

test("담당 · CS 담당이 바뀌면 다른 CS가 상담을 이어받는다", () => {
  const { s, user } = make();
  const admin = user("superadmin");
  const confirm = s.users.find((x) => x.id === "superadmin").name;
  const cs = s.users.find((x) => x.id === "cs");
  const other = s.users.find((x) => x.id === "staff-6");
  other.grants = structuredClone(cs.grants);
  const c = s.docs.find((d) => d.id === "CS-081");
  auth(s, "권한 변경", { ...cs.grants[0], id: "cs", email: cs.email, template: "billing", confirm }, "", admin);
  eq(c.agent, "staff-6");
  auth(s, "정지", { id: "staff-6", confirm }, "", admin);
  eq(c.agent, "superadmin", "맡을 CS가 없으면 관리자");
});

test("권한 · 승인 권한이 없는 CS도 승인을 요청할 수 있다", () => {
  const { user } = make();
  const u = { ...user("cs"), rights: "조회 등록 변경" };
  eq(can(u, "승인 요청"), true);
  eq(can({ ...user("logistics"), rights: "조회 등록 변경" }, "승인"), false);
});

test("일정 승인 · 작업자를 비우면 입고 센터의 작업자를 배정한다", () => {
  const { go } = make();
  const d = go("입고 신청", { date: "2027-01-04", qty: 1, transport: "택배", center: "2센터" }, "brand-a");
  go("일정 승인", { id: d.id, date: "2027-01-04" }, "superadmin");
  eq(d.worker, "staff-1");
});

test("세트 · 선조립 세트는 구성품 중 가장 빠른 소비기한을 따른다", () => {
  const { s, go } = make();
  s.items.push({ ...structuredClone(s.items[0]), id: "SET", sku: "SET-1", name: "세트", barcodes: ["777"], safety: 0 });
  s.items.push({ ...structuredClone(s.items[0]), id: "P2", sku: "P-2", name: "구성품", barcodes: ["888"], safety: 0 });
  s.moves.push({ ...s.moves.find((m) => m.reason === "적치"), id: "M-P2", item: "P2", qty: 10, from: "", to: "A-03-02", lot: "X1", expiry: "2027-03-31" });
  go("세트 작업", { item: "SET", parts: "P-2*2", method: "선조립", qty: 3, to: "A-03-02" }, "logistics");
  const cell = stock(s, s.items.find((p) => p.id === "SET")).cells[0];
  eq(cell.qty, 3);
  eq(cell.expiry, "2027-03-31");
});

test("입력 · 글자 칸의 숫자는 글자로 저장하고 잘못된 시각은 거부한다", () => {
  const { s, go, user } = make();
  const v = { line: "1", channel: "자사몰", qty: 1, paid: "확인" };
  const { id } = go("주문 수집", { ...v, external: 77, address: 12345 }, "logistics");
  const d = s.docs.find((x) => x.id === id);
  eq(d.external, "77");
  eq(d.address, "12345");
  for (const deadline of [5, "내일까지", "2027-13-40T10:00"])
    assert.throws(
      () => go("주문 수집", { ...v, external: "T1", address: "가상", deadline }, "logistics"),
      Rule,
    );
  const ok = { ...v, external: "T2", address: "가상", deadline: "2027-01-10T10:00" };
  go("주문 수집", ok, "logistics");
  wave(s, user("logistics"), view(s, user("logistics")).docs);
  go("위치 등록", { to: "F-01-01", zone: 7 }, "logistics");
  eq(s.places["F-01-01"].zone, "7");
});

test("이름 · 직원 화면에는 담당자 이름을, 브랜드에는 본인 이름만 보낸다", () => {
  const { s, user } = make();
  const name = (id) => s.users.find((x) => x.id === id).name;
  eq(view(s, user("logistics")).people.cs, name("cs"));
  assert.deepEqual(view(s, user("brand-a")).people, { "brand-a": name("brand-a") });
});
