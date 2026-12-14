import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { day } from "../lib/core.mjs";
import { seed } from "../lib/seed.mjs";
import { service } from "../lib/service.mjs";
import { init, migrate } from "../lib/db.mjs";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
test("계획 32 · 최초 발급부터 980개 실입고, 실물 인계, 누락 상담, 월 마감", async () => {
  await migrate();
  const s = seed();
  s.moves = [];
  s.holds = [];
  s.docs = [];
  s.boxes = [];
  s.tasks = [];
  await init(s);
  const call =
    (key) =>
    (action, v = {}) =>
      service(key, action, { item: "A1", ...v }, randomUUID());
  const guest = call("");
  const sign = async (id) => call((await guest("시연", { id })).cookie);
  const admin = await sign("superadmin"),
    ops = await sign("logistics"),
    worker = await sign("warehouse"),
    cs = await sign("cs"),
    billing = await sign("billing");
  const email = "first@example.invalid",
    password = randomUUID();
  const { raw } = await admin("계정 등록", {
    name: "첫 담당자",
    company: "A유통",
    template: "brand-a",
    brand: "A",
    rights: "조회 등록 변경 승인",
    email,
    confirm: "정우진",
  });
  const { mail } = await guest("인증 요청", { raw });
  await guest("활성화", { raw, code: mail, password, repeat: password });
  const brand = call((await guest("로그인", { email, password })).cookie);
  const stock = async () => (await brand("조회")).items[0];
  const date = day(),
    scan = "CR-050",
    lot = "L01";
  const { id } = await brand("입고 신청", { qty: 1000, date, lot });
  assert.equal((await stock()).onHand, 0);
  await ops("일정 승인", { id, date, worker: "warehouse" });
  await brand("발송", { id, tracking: "0001" });
  await worker("입고 검수", { id, scan, singles: 980, bad: 8 });
  assert.equal((await stock()).available, 0);
  await worker("적치", { id, scan, to: "A-03-02", qty: 972 });
  await ops("입고 마감", { id });
  await brand("차이 회신", {
    id,
    note: "미도착 20개 재납기, 파손 8개 교체",
    date,
  });
  const inbound = (await brand("조회")).docs.find((x) => x.id === id);
  assert.deepEqual([inbound.short, inbound.bad, inbound.put], [20, 8, 972]);
  const order = async (qty, channel, external = randomUUID()) =>
    (
      await ops("주문 수집", {
        external,
        qty,
        channel,
        address: "서울 시연 배송지",
      })
    ).id;
  async function ship(id, qty) {
    const tracking = "00" + randomUUID();
    await worker("피킹", { id, scan, lot, from: "A-03-02", qty, basket: "01" });
    await worker("포장", { id, scan, lot, qty, tracking });
    const box = (await worker("조회")).boxes.find(
      (x) => x.tracking === tracking,
    ).id;
    await worker("인계", { id, box, tracking });
    await ops("배송 변경", { id, box, delivery: "배송 완료" });
  }
  for (const [qty, channel] of [
    [190, "자사몰"],
    [93, "라이브"],
    [30, "매장"],
    [5, "촬영 샘플"],
  ])
    await ship(await order(qty, channel), qty);
  const parent = await order(2, "라이브", "O-081");
  await ship(parent, 2);
  await order(180, "자사몰");
  const p = await stock();
  assert.deepEqual(
    [p.onHand, p.available, p.held, p.handed, p.reserved],
    [660, 442, 8, 320, 180],
  );
  assert.equal(
    (await ops("조회")).items.find((x) => x.id === "A1").available,
    442,
  );
  const issue = await cs("상담 생성", { parent, title: "누락", qty: 1 });
  await cs("승인 요청", { id: issue.id, note: "재배송 요청" });
  await brand("브랜드 회신", { id: issue.id, answer: "승인" });
  await cs("재발송", { id: issue.id, qty: 1 });
  const reship = (await cs("조회")).docs.find((x) => x.id === issue.id).reship;
  assert.equal((await stock()).onHand, 660);
  await ship(reship, 1);
  assert.equal((await stock()).onHand, 659);
  await cs("상담 처리", {
    id: issue.id,
    status: "고객 안내",
    liability: "배송사",
    note: "운송장 안내",
  });
  await cs("상담 처리", { id: issue.id, status: "종결", liability: "배송사" });
  const month = date.slice(0, 7),
    bill = await billing("가마감", { month });
  await billing("정산 검토", { id: bill.id });
  await billing("명세 발행", { id: bill.id });
  await brand("이의 신청", { id: bill.id, note: "재배송비 조정" });
  await billing("조정 반영", {
    id: bill.id,
    note: "재배송비 면제",
    delta: -900,
  });
  await brand("정산 확인", { id: bill.id });
  await billing("월 마감", { id: bill.id });
  await assert.rejects(
    billing("조정 반영", { id: bill.id, note: "재조정", delta: -1 }),
  );
  assert.equal(
    (await brand("조회")).docs.find((x) => x.id === bill.id).state,
    "마감",
  );
});
