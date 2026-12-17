import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seed } from "../lib/seed.mjs";
import { auth, identity, dateOrEmpty, rightsOf } from "../lib/auth.mjs";
import { view } from "../lib/service.mjs";
import { apply } from "../lib/operations.mjs";
import { Rule } from "../lib/core.mjs";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
const sample = seed();
const login = (s, id) => identity(s, auth(s, "시연", { id }, "").cookie);

test("보안 · 외부 공유 주소에서는 시연 메일 재설정을 막는다", () => {
  const s = structuredClone(sample);
  const u = s.users.find((x) => !x.demo && x.active);
  assert.throws(
    () => auth(s, "재설정", { email: u.email }, "", null, { remote: true }),
    Rule,
  );
  assert.ok(auth(s, "재설정", { email: u.email }, "", null, {}).raw);
});

test("보안 · 없는 이메일 로그인도 같은 실패 응답을 준다", () => {
  const s = structuredClone(sample);
  const r = auth(s, "로그인", {
    email: "nobody@demo.invalid",
    password: "abcdefghijk",
  });
  assert.equal(r.error, "이메일과 비밀번호를 확인하세요");
});

test("보안 · 사용 기한과 계약 종료일은 날짜 형식만 받는다", () => {
  assert.equal(dateOrEmpty(""), undefined);
  assert.equal(dateOrEmpty("2027-01-31"), "2027-01-31");
  assert.throws(() => dateOrEmpty("영구"), Rule);
  assert.throws(() => dateOrEmpty("9999"), Rule);
  const s = structuredClone(sample);
  const admin = login(s, "superadmin");
  assert.throws(
    () =>
      apply(s, admin, "계약 등록", {
        name: "가",
        org: "나",
        contract: "다",
        end: "무기한",
      }),
    Rule,
  );
});

test("개인정보 · 브랜드 응답의 수불·예약에는 직원 ID와 단말이 없다", () => {
  const s = structuredClone(sample);
  const brand = view(s, login(s, "brand-a"));
  assert.ok(brand.moves.length);
  assert.ok(brand.moves.every((m) => !("actor" in m) && !("device" in m)));
  assert.ok(brand.holds.every((h) => !("actor" in h)));
  const staff = view(s, login(s, "logistics"));
  assert.ok(staff.moves.some((m) => m.actor));
});

test("방송 확보 · 재고 확인 센터와 문서 센터가 같다", () => {
  const s = structuredClone(sample);
  const op = login(s, "logistics");
  const d = apply(s, { ...op, warehouse: undefined }, "방송 확보", {
    item: "A1",
    broadcast: "시험 방송",
    qty: 1,
  });
  assert.equal(d.center, s.items.find((p) => p.id === "A1").warehouse);
});

test("권한 · 계정 권한은 정해진 다섯 가지만 받고 순서를 맞춘다", () => {
  assert.equal(rightsOf("내보내기 조회  변경"), "조회 변경 내보내기");
  assert.throws(() => rightsOf("조회 전체승인"), Rule);
  assert.throws(() => rightsOf("조회승인"), Rule);
});

test("입력 · 예정일·마감 월 형식과 위치 이름 공백을 확인한다", () => {
  const s = structuredClone(sample);
  const brand = login(s, "brand-a");
  const base = { item: "A1", qty: 5, transport: "택배" };
  assert.throws(
    () => apply(s, brand, "입고 신청", { ...base, date: "다음 주" }),
    Rule,
  );
  assert.throws(
    () => apply(s, brand, "입고 신청", { ...base, date: "2026-13-40" }),
    Rule,
  );
  assert.ok(apply(s, brand, "입고 신청", { ...base, date: "2026-12-30" }).id);
  const admin = login(s, "superadmin");
  assert.throws(() => apply(s, admin, "가마감", { item: "A1", month: "12월" }), Rule);
  const place = apply(s, admin, "위치 등록", { to: " Z-99-01 ", center: "1센터" });
  assert.equal(place.id, "Z-99-01");
  assert.ok(s.locations.includes("Z-99-01"));
  assert.throws(
    () => apply(s, admin, "위치 등록", { to: "Z-99-01", center: "1센터" }),
    Rule,
  );
});
