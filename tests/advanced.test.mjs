import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parseScan } from "../lib/scan.mjs";
import { seed } from "../lib/seed.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { apply } from "../lib/operations.mjs";
import { service, view } from "../lib/service.mjs";
import { init, migrate } from "../lib/db.mjs";
import { report, maintain } from "../lib/advanced.mjs";
import { stock, day } from "../lib/core.mjs";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
const s = seed(),
  login = (id) => identity(s, auth(s, "시연", { id }, "").cookie);
const ops = login("logistics");
test("GS1 및 선행 0, 판매와 샘플 분리", () => {
  assert.equal(parseScan("0000050\r\n").code, "0000050");
  assert.deepEqual(parseScan("(01)00000000000049(10)L01(17)300901(21)001"), {
    code: "00000000000049",
    lot: "L01",
    expiry: "2030-09-01",
    serial: "001",
  });
  const r = report(view(s, login("brand-a")), "", "2099-12-31")[0];
  assert.equal(r.sales, 315);
  assert.equal(r.samples, 5);
  assert.equal(r.handed, 320);
});
test("주문 조립은 구성품만 예약하고 선조립은 양쪽 원장을 남긴다", () => {
  const p = apply(s, ops, "상품 등록", {
    brand: "A",
    owner: "위탁",
    name: "세트",
    sku: "SET",
    barcode: "002023",
    pack: 1,
  });
  const v = {
    item: p.id,
    parts: "CR-050*2",
    qty: 3,
    to: "C-01-01",
    address: "시연",
  };
  apply(s, ops, "세트 작업", { ...v, method: "주문 조립" });
  assert.equal(stock(s, p).onHand, 0);
  assert.equal(stock(s, s.items[0]).available, 436);
  apply(s, ops, "세트 작업", { ...v, method: "선조립" });
  assert.equal(stock(s, p).onHand, 3);
  assert.equal(stock(s, s.items[0]).available, 430);
});
test("검수 취소 상쇄와 유예 대조 후 방송 예약 반환", () => {
  const b = login("brand-a");
  const { id } = apply(s, b, "입고 신청", { item: "A1", qty: 74, date: day() });
  apply(s, ops, "일정 승인", { id, date: day() });
  apply(s, ops, "입고 검수", {
    id,
    scan: "0000050",
    cartons: 3,
    singles: 2,
    bad: 1,
  });
  apply(s, ops, "검수 취소", { id, note: "재검사" });
  assert.equal(stock(s, s.items[0]).received, 980);
  assert.equal(report(view(s, b))[0].received, 980);
  const evt = apply(s, ops, "방송 확보", {
    item: "A1",
    broadcast: "12",
    qty: 200,
  });
  evt.releaseAt = "2001-01-01";
  maintain(s);
  assert.equal(stock(s, s.items[0]).live, 200);
  evt.checked = true;
  maintain(s);
  assert.equal(stock(s, s.items[0]).live, 0);
});
test("라벨 PNG, 모의 전송 결과 불명 및 조회 처리", async () => {
  await migrate();
  await init(seed());
  const key = (await service("", "시연", { id: "superadmin" })).cookie;
  const run = (a, v) => service(key, a, v, randomUUID());
  const pic = await run("라벨", { code: "0000050" });
  assert.ok(pic.src.startsWith("data:image/png;base64,"));
  await run("라벨 인쇄", { code: "0000050", note: "시험" });
  await run("연동 시험", {
    item: "A1",
    provider: "택배",
    operation: "운임",
    mode: "불명",
  });
  const { id, status } = (await run("조회")).queue[0];
  assert.equal(status, "결과 조회 필요");
  await assert.rejects(run("재전송", { id, mode: "정상" }));
  await run("재전송", { id, mode: "조회 완료" });
  assert.equal((await run("조회")).queue[0].status, "모의 완료");
});
test("현장 역할별 작업 이름 전체 일치", async () => {
  const { can, fields, roleActions } = await import("../lib/permissions.mjs");
  for (const names of Object.values(roleActions))
    for (const name of names) assert.ok(Object.hasOwn(fields, name));
  assert.equal(can(login("warehouse"), "취소"), false);
  assert.equal(can(login("warehouse"), "검수 취소"), true);
  assert.equal(can(login("brand-a"), "실사"), false);
  assert.equal(can(login("brand-a"), "실사 요청"), true);
});
