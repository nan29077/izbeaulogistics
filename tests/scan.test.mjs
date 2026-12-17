// 바코드 스캐너가 키보드처럼 보내는 입력을 흉내 내어 해석과 업무 대조를 검사한다
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seed } from "../lib/seed.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { apply } from "../lib/operations.mjs";
import { Rule } from "../lib/core.mjs";
import { parseScan, fromKorean, sameCode, matchesItem } from "../lib/scan.mjs";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
const sample = seed();
const login = (s, id) => identity(s, auth(s, "시연", { id }, "").cookie);

test("스캐너 · 끝 문자와 식별 접두어를 지운다", () => {
  for (const x of ["CR-050\r\n", "CR-050\n", "  CR-050\t", "]C1CR-050", "]e0CR-050"])
    assert.equal(parseScan(x).code, "CR-050");
});

test("스캐너 · GS1 괄호형과 FNC1 구분형을 같은 값으로 읽는다", () => {
  const want = {
    code: "08801234567893",
    lot: "L01",
    expiry: "2030-09-01",
    serial: "SN9",
  };
  assert.deepEqual(parseScan("(01)08801234567893(17)300901(10)L01(21)SN9"), want);
  assert.deepEqual(
    parseScan("]C1010880123456789317300901" + "10L01\x1d21SN9"),
    want,
  );
  assert.deepEqual(
    parseScan("\x1d010880123456789317300901" + "10L01\x1d21SN9\r\n"),
    want,
  );
});

test("스캐너 · 한글 입력 상태로 들어온 영문 코드를 되돌린다", () => {
  // CR-050 을 한글 두벌식 상태에서 누르면 ㅊㄱ-050 이 된다
  assert.equal(fromKorean("ㅊㄱ-050"), "CR-050");
  assert.equal(parseScan("ㅊㄱ-050\r\n").code, "CR-050");
  // 자음과 모음이 이어지면 글자로 조합된다: SKU → ㄴ+ㅏ+ㅕ → 나ㅕ
  assert.equal(fromKorean("나ㅕ"), "SKU");
  assert.equal(fromKorean("0000050"), "0000050");
});

test("스캐너 · GTIN 앞자리 0과 영문 대소문자를 같은 코드로 본다", () => {
  assert.ok(sameCode("8801234567893", "08801234567893"));
  assert.ok(sameCode("012345678905", "0012345678905"));
  assert.ok(sameCode("cr-050", "CR-050"));
  assert.ok(!sameCode("0000050", "00000000000050"));
  assert.ok(!sameCode("8801234567893", "8801234567899"));
  assert.ok(matchesItem({ sku: "세트", barcodes: [] }, "ㅅㅔㅌㅡ", "세트"));
});

test("스캐너 · 업무 처리에서 한글 입력·GS1·다른 상품을 구분한다", () => {
  const s = structuredClone(sample);
  const ops = login(s, "logistics");
  const p = apply(s, ops, "상품 등록", {
    brand: "A",
    owner: "위탁",
    name: "스캔 시험",
    sku: "SCAN-1",
    barcode: "8801234567893",
    pack: 1,
  });
  const w = login(s, "warehouse");
  const brand = login(s, "brand-a");
  const make = () => {
    const d = apply(s, brand, "입고 신청", {
      item: p.id,
      qty: 3,
      date: "2026-12-30",
      transport: "택배",
    });
    apply(s, ops, "일정 승인", { id: d.id, date: "2026-12-30", worker: "warehouse" });
    return d;
  };
  // GS1-128(14자리)로 찍어도 EAN-13으로 등록한 상품으로 검수되고 LOT·기한이 들어간다
  const a = make();
  apply(s, w, "입고 검수", {
    id: a.id,
    scan: "]C1010880123456789317300901" + "10GS-LOT",
    singles: 1,
  });
  assert.equal(a.lot, "GS-LOT");
  assert.equal(a.expiry, "2030-09-01");
  // 한글 상태로 찍힌 SKU도 통과한다
  const b = make();
  apply(s, w, "입고 검수", { id: b.id, scan: "ㄴㅊ무-1\r\n", singles: 1 });
  assert.equal(b.arrived, 1);
  // 다른 상품 코드는 막는다
  const c = make();
  assert.throws(
    () => apply(s, w, "입고 검수", { id: c.id, scan: "0000050", singles: 1 }),
    Rule,
  );
  // 입력한 LOT와 스캔한 LOT가 다르면 막는다
  assert.throws(
    () =>
      apply(s, w, "입고 검수", {
        id: c.id,
        scan: "(01)08801234567893(10)OTHER",
        lot: "MINE",
        singles: 1,
      }),
    Rule,
  );
});
