import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seed, templates } from "../lib/seed.mjs";
import {
  init,
  transaction,
  connect,
  local,
  migrate,
  space,
} from "../lib/db.mjs";
import {
  stock,
  forecast,
  charge,
  sets,
  sum,
  deliver,
  day,
} from "../lib/core.mjs";
import { service, view } from "../lib/service.mjs";
import { apply } from "../lib/operations.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { backup, restore } from "../scripts/archive.mjs";
import { readFileSync } from "node:fs";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
await migrate();
const sample = seed();
await init(sample);
const eq = assert.equal;
const make = () => {
  const s = structuredClone(sample);
  const user = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
  const op = user("logistics"),
    a = user("brand-a"),
    w = user("warehouse"),
    cs = user("cs"),
    admin = user("superadmin"),
    bill = user("billing");
  const go = (action, v = {}, u = op) =>
    apply(s, u, action, { item: "A1", ...v });
  const st = () => stock(s, s.items[0]);
  const order = (n = 3, external = randomUUID()) =>
    go("주문 수집", { qty: n, external, address: "시연 배송지" });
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
  const pack = (d, q = d.qty, scan = "CR-050") => {
    go(
      "포장",
      { id: d.id, qty: q, scan, lot: "L01", tracking: randomUUID() },
      w,
    );
    return s.boxes.at(-1);
  };
  const hand = (d, b) =>
    go("인계", { id: d.id, box: b.id, tracking: b.tracking }, w);
  return {
    s,
    user,
    op,
    a,
    w,
    cs,
    admin,
    bill,
    go,
    st,
    order,
    pick,
    pack,
    hand,
  };
};
test("V3-01,17 위탁과 직접 매입 분리", () => {
  const { s, order, st, go, a } = make();
  eq(st().available, 442);
  eq(stock(s, s.items[2]).available, 30);
  order(372);
  eq(st().available, 70);
  eq(order(80).hold, "재고 부족");
  eq(st().available, 70);
  assert.throws(() => go("주문 수집", { item: "X" }));
  eq(view(s, a).items.length, 1);
  eq(view(s, a).items[0].owner, "위탁");
});
test("V3-02,16 신청·보완·검수·적치", () => {
  const { go, a, w, st } = make();
  const f = { qty: 1000, date: day(), transport: "차량" };
  const d = go("입고 신청", f, a),
    id = d.id;
  eq(go("입고 신청", f, a).id, id);
  go("보완 요청", { id, note: "변경" });
  eq(go("다시 제출", { id, ...f }, a).id, id);
  go("일정 승인", { id, date: day() });
  go("발송", { id, tracking: "0001" }, a);
  eq(st().onHand, 660);
  go("입고 검수", { id, singles: 980, bad: 8, scan: "0000050" }, w);
  eq(st().available, 442);
  go("적치", { id, scan: "CR-050", qty: 972, to: "A-03-02" }, w);
  assert.deepEqual(
    [d.short, d.bad, d.put, d.acceptanceShort],
    [20, 8, 972, 28],
  );
  eq(st().available, 1414);
});
const session = async (id) => (await service("", "시연", { id })).cookie;
const call = (key, a, v, req = randomUUID()) => service(key, a, v, req);
test("V3-03 통신 재전송 및 연속 스캔", async () => {
  const a = await session("brand-a"),
    op = await session("logistics"),
    w = await session("warehouse");
  const { id } = await call(a, "입고 신청", {
    item: "A1",
    qty: 100,
    date: day(),
  });
  await call(op, "일정 승인", { id, date: day() });
  const req = randomUUID(),
    v = { id, cartons: 3, singles: 2, scan: "0000050", carton: "0003" };
  const r = await call(w, "입고 검수", v, req);
  assert.deepEqual(await call(w, "입고 검수", v, req), r);
  eq((await call(a, "조회")).docs.find((x) => x.id === id).arrived, 74);
  await call(w, "적치", { id, to: "A-03-02", qty: 74, scan: "CR-050" });
  await assert.rejects(call(w, "입고 검수", v));
  for (let i = 0; i < 2; i++)
    await call(w, "이동", {
      item: "A1",
      from: "A-03-02",
      to: "D-01-01",
      lot: "L01",
      qty: 1,
      scan: "0000050",
    });
  eq(
    (await call(a, "조회")).items[0].cells.find((x) => x.location === "D-01-01")
      .qty,
    2,
  );
});
test("V3-04 중복·새 버전·역순 수신", async () => {
  const op = await session("logistics");
  const v = {
    item: "B1",
    qty: 3,
    address: "시연",
    external: "00001",
    line: "01",
    channel: "자사몰",
  };
  const req = () => call(op, "일괄 주문", { rows: [v] });
  const d = await req();
  eq((await req()).id, d.id);
  v.version = 2;
  v.qty = 5;
  await req();
  v.version = 1;
  v.qty = 2;
  await req();
  const data = await call(op, "조회");
  eq(data.items.find((x) => x.id === "B1").available, 265);
  eq(data.docs.filter((x) => x.external === v.external).length, 1);
});
test("V3-05 PostgreSQL 마지막 한 개 동시 배정과 주문 집중", async () => {
  const op = await session("logistics");
  const send = (i, q) =>
    call(op, "주문 수집", {
      item: "C1",
      external: "CON-" + i,
      address: "시연",
      qty: q,
    });
  await send(0, 29);
  const start = performance.now();
  await Promise.all(Array.from({ length: 20 }, (_, i) => send(i + 1, 1)));
  const elapsed = Math.round(performance.now() - start);
  const data = await call(op, "조회"),
    rows = data.docs.filter((d) => d.item === "C1" && d.qty === 1);
  eq(rows.filter((d) => d.state === "예약").length, 1);
  eq(rows.filter((d) => d.hold === "재고 부족").length, 19);
  console.log("주문 20건 동시 접수", elapsed, "ms · 성공 1, 보류 19");
});
test("V3-06 검정 M 주문 검정 L 스캔 차단", () => {
  const { s, order, pick, pack } = make();
  s.items[0].name = "검정 M";
  const o = order();
  pick(o);
  assert.throws(() => pack(o, 3, "BLACK-L"), /옵션/);
  eq(o.state, "피킹 중");
});
test("V3-07 재출력·취소 후 실물 회수", () => {
  const { go, order, pick, pack, hand, st } = make();
  const o = order();
  pick(o);
  const b = pack(o);
  go("재출력", { id: o.id, box: b.id, note: "손상" });
  eq(b.prints, 2);
  go("취소", { id: o.id, note: "취소" });
  assert.throws(() => hand(o, b));
  eq(st().onHand, 660);
  eq(st().available, 439);
  go("회수 확인", { id: o.id, to: "A-03-02" });
  eq(st().available, 442);
});
test("V3-08,12 분할 인계, 미확정·오류·재전송", () => {
  const { s, order, pick, pack, hand, st } = make();
  const o = order();
  pick(o);
  const b = pack(o, 2);
  pack(o, 1);
  hand(o, b);
  eq(st().onHand, 658);
  eq(st().reserved, 181);
  assert.throws(() => hand(o, b));
  const j = s.queue.at(-1);
  deliver(j, "오류");
  deliver(j, "불명");
  eq(j.status, "결과 조회 필요");
  deliver(j, "정상");
  deliver(j, "오류", 1);
  eq(j.status, "모의 완료");
  eq(st().handed, 322);
  eq(s.docs.filter((x) => x.kind === "비용").length, 1);
});
test("V3-09 반품 2개 중 1개만 재판매", () => {
  const { go, st, w, cs } = make();
  const { id } = go("반품 접수", { id: "O-081", qty: 2, tracking: "0001" }, cs);
  go("반품 도착", { id, qty: 2, lot: "R1" }, w);
  eq(st().onHand, 662);
  eq(st().available, 442);
  go("판정", { id, good: 1, to: "B-02-01", decision: "불량" }, w);
  eq(st().available, 443);
});
test("V3-10 방송 확보·전환·반환", () => {
  const { go, st } = make();
  const { id } = go("방송 확보", { broadcast: "12", qty: 200 });
  eq(st().available, 242);
  go("방송 전환", { id, qty: 150, external: "L12" });
  eq(st().reserved, 330);
  eq(st().live, 50);
  go("방송 종료", { id });
  eq(st().available, 292);
});
test("V3-11 포장 후 리콜과 기존 출고 추적", () => {
  const { go, order, pick, pack, hand, s, st } = make();
  const o = order();
  pick(o);
  const b = pack(o);
  go("리콜", { lot: "L01", note: "검사" });
  assert.throws(() => hand(o, b));
  eq(st().available, 0);
  eq(
    sum(
      s.moves.filter(
        (x) => x.item === "A1" && x.reason === "인계" && x.lot === "L01",
      ),
      "qty",
    ),
    320,
  );
});
test("V3-13,18 타 화주 파일·문서·내보내기·알림", async () => {
  const a = await session("brand-a"),
    b = await session("brand-b");
  const file =
    "data:image/png;base64," +
    readFileSync("public/brand/identity/favicon-32.png").toString("base64");
  const { id } = await call(a, "입고 신청", {
    item: "A1",
    date: day(),
    qty: 10,
    file,
  });
  const data = await call(a, "조회"),
    photo = data.files.find((x) => x.doc === id);
  assert.ok((await call(a, "파일", { id: photo.id })).file);
  const viewer = await session("brand-viewer");
  eq((await call(viewer, "조회")).files.length, 0);
  await assert.rejects(call(viewer, "파일", { id: photo.id }));
  await assert.rejects(call(b, "파일", { id: photo.id }));
  await assert.rejects(call(b, "차이 회신", { id: "IN-A1", note: "타사" }));
  for (const r of [await call(b, "조회"), await call(b, "내보내기")]) {
    assert.ok(!JSON.stringify(r).includes("라온뷰티"));
    assert.ok(!JSON.stringify(r).includes(id));
    eq(r.items.length, 1);
  }
  assert.ok(
    (
      await connect().query(
        "select 1 from iz41.audit where space=$1 and actor='brand-b' and result='차단'",
        [space()],
      )
    ).rowCount >= 2,
  );
});
test("V3-14 별도 시험 공간 암호화 복원", async () => {
  const key = randomUUID(),
    buf = await backup(key);
  await assert.rejects(restore(buf, randomUUID()));
  const id = await restore(buf, key);
  assert.notEqual(id, space());
  assert.deepEqual(
    await transaction((s) => s.moves, false, id),
    await transaction((s) => s.moves, false),
  );
});
test("V3-15 운영 시연 차단", () => {
  const prev = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    eq(local(), false);
    assert.throws(() => auth(seed(), "시연", { id: "brand-a" }, ""));
  } finally {
    if (prev) process.env.NODE_ENV = prev;
    else delete process.env.NODE_ENV;
  }
});
test("V3-19 조회 전용 업무 차단, 본인 설정 허용", async () => {
  const v = await session("brand-viewer");
  for (const action of ["입고 신청", "내보내기", "승인", "실사", "계정 등록"])
    await assert.rejects(call(v, action, { item: "A1", qty: 1, date: day() }));
  await call(v, "프로필", { avatar: 5 });
  eq((await call(v, "조회")).me.avatarId, 5);
});
test("V3-20 상담 공개·비공개, 회신과 재발송", () => {
  const { go, a, cs, s, st } = make();
  const id = "CS-081";
  go("내부 기록", { id, note: "비공개메모" }, cs);
  go("공개 답변", { id, note: "확인중입니다" }, cs);
  go("승인 요청", { id, note: "1개" }, cs);
  const text = JSON.stringify(view(s, a));
  assert.ok(text.includes("확인중입니다") && !text.includes("비공개메모"));
  const d = go("브랜드 회신", { id, answer: "승인" }, a);
  eq(d.history.at(-1).by, a.id);
  assert.ok(d.history.at(-1).at);
  go("재발송", { id, qty: 1 }, cs);
  eq(st().onHand, 660);
  eq(st().available, 441);
  assert.throws(() => go("재발송", { id, qty: 1 }, cs));
});
test("V3-24~29,32 등록·중복·초대·회수·전환·정지·이관", async () => {
  const admin = await session("superadmin"),
    a = await session("brand-a");
  const f = {
    name: "테스트",
    email: "demo@example.invalid",
    company: "시연",
    template: "brand-a",
    brand: "A",
    rights: "조회 등록 변경 승인",
    confirm: "정우진",
  };
  await assert.rejects(call(a, "계정 등록", f));
  const inv = await call(admin, "계정 등록", f);
  eq((await call(admin, "계정 등록", f)).id, inv.id);
  const id = inv.id;
  for (const event of ["안내문 복사", "공유창 열기", "공유 취소"])
    await call(admin, "공유 기록", { id, event });
  const acc = (await call(admin, "조회")).accounts.find((x) => x.id === id);
  eq(acc.logs.length, 3);
  eq(acc.active, false);
  for (let i = 0; i < 2; i++)
    assert.ok((await call("", "초대 확인", inv)).email);
  assert.match((await call("", "활성화", inv)).error, /인증번호/);
  await call(admin, "회수", { id, confirm: "정우진" });
  await assert.rejects(call("", "초대 확인", inv));
  const renew = () => call(admin, "재발급", { id, confirm: "정우진" });
  const expired = await renew();
  await transaction((s) => (s.challenges.find((c) => c.id === id).end = 0));
  await assert.rejects(call("", "초대 확인", expired));
  const old = await renew(),
    fresh = await renew();
  await assert.rejects(call("", "초대 확인", old));
  const { mail } = await call("", "인증 요청", fresh),
    pw = randomUUID();
  await assert.rejects(call("", "인증 요청", fresh));
  await call("", "활성화", { ...fresh, code: mail, password: pw, repeat: pw });
  await assert.rejects(call("", "초대 확인", fresh));
  const login = async () =>
    (await call("", "로그인", { email: f.email, password: pw })).cookie;
  const k = await login();
  await call(admin, "계정 등록", { ...f, brand: "B" });
  await assert.rejects(call(k, "조회"));
  const switched = await call(await login(), "전환", { index: 1 });
  const result = await call(switched.cookie, "조회");
  eq(result.items[0].sku, "KN-022");
  assert.ok(result.me.spaces.some((s) => s.includes("라온뷰티")));
  assert.ok(
    !JSON.stringify({ ...result, me: { ...result.me, spaces: [] } }).includes(
      "라온뷰티",
    ),
  );
  assert.ok(!JSON.stringify(result).includes("CR-050"));
  await transaction((s) =>
    s.tasks.push({ worker: id, id: "t1", state: "대기" }),
  );
  await call(admin, "정지", { id, confirm: "정우진" });
  await assert.rejects(call(switched.cookie, "조회"));
  eq(await transaction((s) => s.tasks.at(-1).worker, false), "superadmin");
  await assert.rejects(
    call(admin, "정지", { id: "superadmin", confirm: "정우진" }),
  );
});
test("V3-30 30종 변경 · 개인 사진 저장과 복원", async () => {
  const k = await session("brand-a");
  for (let i = 1; i <= 30; i++) {
    await call(k, "프로필", { avatar: i });
    eq((await call(k, "조회")).me.avatarId, i);
  }
  const photo =
    "data:image/png;base64," +
    readFileSync("public/brand/avatars/avatar-03.png").toString("base64");
  await call(k, "프로필", { avatar: 30, photo });
  assert.ok((await call(await session("brand-a"), "조회")).me.photo);
  await assert.rejects(
    call(k, "프로필", { avatar: 30, photo: "data:image/png;base64,AAAA" }),
  );
  await call(k, "프로필", { avatar: 1 });
  eq((await call(k, "조회")).me.initial, 1);
  eq((await call(k, "조회")).me.photo, null);
});
test("발주 · 세트 · 가상 명세 · 실사 승인 · 취소 인계 경합", async () => {
  eq(
    forecast({
      daily: 40,
      lead: 5,
      review: 3,
      safety: 30,
      normal: 180,
      reserved: 40,
      scheduled: 50,
      packSize: 24,
    }).suggested,
    168,
  );
  eq(
    sets([
      [21, 2],
      [7, 1],
    ]),
    7,
  );
  eq(charge(sample.docs.find((d) => d.id === "B-100").lines).total, 96000);
  const { go, admin, st } = make();
  const req = go("태그 실사", { from: "B-02-01", tags: "a,a,b", lot: "L01" });
  eq(req.count, 2);
  assert.throws(() => go("승인", { id: req.id, note: "차이" }));
  go("승인", { id: req.id, note: "재검수" }, admin);
  eq(st().onHand, 450);
  const op = await session("logistics"),
    w = await session("warehouse");
  const results = await Promise.allSettled([
    call(op, "취소", { id: "O-082", note: "취소" }),
    call(w, "인계", { id: "O-082", box: "P-082", tracking: "00082" }),
  ]);
  const d = (await call(op, "조회")).docs.find((x) => x.id === "O-082");
  assert.ok(
    (d.handed === 0 && d.state === "회수 대기") ||
      (d.handed === 40 && d.state === "반품 요청"),
  );
  assert.ok(results.some((x) => x.status === "fulfilled"));
});
