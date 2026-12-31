import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { seed } from "../lib/seed.mjs";
import { stock, forecast, charge } from "../lib/core.mjs";
import { connect, init, migrate, transaction } from "../lib/db.mjs";
import { totals, names, fileBody } from "../lib/store.mjs";
import { auth, identity } from "../lib/auth.mjs";
import { apply } from "../lib/operations.mjs";
import { readFileSync } from "node:fs";
process.env.IZ_TEST = "1";
const eq = assert.equal;
await migrate();
const db = connect();
const count = async (t, id) =>
  +(await db.query(`select count(*) from iz41.${t} where space=$1`, [id]))
    .rows[0].count;

test("분리 · 조회 도중 예약이 확정되어도 같은 시점의 원장을 읽는다", async () => {
  const id = "qa-" + randomUUID();
  await init(seed(), id);
  await transaction(
    async (s, c) => {
      const n = s.holds.length;
      await transaction(
        (other) => {
          const u = identity(
            other,
            auth(other, "시연", { id: "logistics" }, "").cookie,
          );
          apply(other, u, "주문 수집", {
            item: "A1",
            external: "SNAP",
            qty: 1,
            address: "시연",
          });
        },
        true,
        id,
      );
      const { rows } = await c.query(
        "select count(*) from iz41.holds where space=$1",
        [id],
      );
      eq(+rows[0].count, n);
      eq(await count("holds", id), n + 1);
    },
    false,
    id,
  );
});

test("분리 · 새 공간은 테이블로 나뉘고 이전 전후 기준 수량이 같다", async () => {
  const id = "qa-" + randomUUID();
  const s = seed();
  const before = totals(s);
  await init(s, id);
  const row = (await db.query("select data from iz41.state where id=$1", [id]))
    .rows[0].data;
  eq(row.split, 2);
  for (const t of names) {
    eq(row[t], undefined, t + " 배열은 상태 행에 남지 않는다");
    eq(await count(t, id), s[t].length, t + " 행 수");
  }
  await transaction(
    (x) => {
      assert.deepEqual(totals(x), before);
      const a = stock(x, x.items[0]);
      eq(a.onHand, 660);
      eq(a.available, 442);
      eq(charge(x.docs.find((d) => d.id === "B-100").lines).total, 96000);
      assert.deepEqual(
        x.docs.map((d) => d.id),
        s.docs.map((d) => d.id),
        "문서 순서 유지",
      );
    },
    false,
    id,
  );
  const p = JSON.parse(readFileSync("kit/checks/fixtures.json"))
    .independentCases.procurement;
  eq(forecast({ ...p }).suggested, 168);
});

test("분리 · 이전 형식 행은 첫 쓰기에서 옮기고 대조한다", async () => {
  const id = "qa-" + randomUUID();
  const s = seed();
  await db.query("insert into iz41.state(id,data) values($1,$2)", [id, s]);
  await transaction((x) => eq(stock(x, x.items[0]).onHand, 660), false, id);
  eq(await count("moves", id), 0, "읽기만 하면 옮기지 않는다");
  await transaction(() => {}, true, id);
  eq(await count("moves", id), s.moves.length);
  await transaction((x) => assert.deepEqual(totals(x), totals(s)), false, id);
});

test("분리 · 바뀐 행만 반영하고 원장 수정·삭제와 잘못된 수량은 막는다", async () => {
  const id = "qa-" + randomUUID();
  await init(seed(), id);
  const moves = await count("moves", id);
  await transaction(
    (s) => {
      const op = identity(s, auth(s, "시연", { id: "logistics" }, "").cookie);
      apply(s, op, "주문 수집", {
        item: "A1",
        qty: 2,
        external: "SPLIT-1",
        address: "시연 배송지",
      });
    },
    true,
    id,
  );
  eq(await count("holds", id), seed().holds.length + 1);
  eq(await count("moves", id), moves);
  const doc = (
    await db.query(
      "select kind, state, center from iz41.docs where space=$1 and data->>'external'='SPLIT-1'",
      [id],
    )
  ).rows[0];
  assert.deepEqual(doc, { kind: "주문", state: "예약", center: "1센터" });
  await assert.rejects(
    transaction(
      (s) => {
        s.moves[0].qty += 1;
      },
      true,
      id,
    ),
    /수정할 수 없습니다/,
  );
  await assert.rejects(
    transaction(
      (s) => {
        s.holds.pop();
      },
      true,
      id,
    ),
    /삭제할 수 없습니다/,
  );
  await assert.rejects(
    db.query(
      "insert into iz41.moves(space,id,seq,item,lot,from_loc,to_loc,qty,reason,data) values($1,'X',999,'A1','L01','A-03-02',null,0,'시험','{}')",
      [id],
    ),
    /check/,
  );
  await transaction((s) => eq(stock(s, s.items[0]).reserved, 182), false, id);
});

test("증빙 · 원본을 빼고 읽어 처리해도 사진은 그대로 남고 덮어쓰지 못한다", async () => {
  const id = "qa-" + randomUUID();
  await init(seed(), id);
  const file = { id: "IMG-1", doc: "O-083", data: "data:image/webp;base64,AAAA", end: 9e15 };
  await transaction((s) => void s.files.push(file), true, id);
  await transaction(
    async (s, c) => {
      assert.deepEqual(s.files, [{ id: "IMG-1", doc: "O-083", end: 9e15 }]);
      eq(await fileBody(c, id, "IMG-1"), file.data);
      s.files.push({ ...file, id: "IMG-2" });
    },
    true,
    id,
    true,
  );
  await assert.rejects(
    transaction((s) => void (s.files[0].box = "P-1"), true, id, true),
    /원본 없이/,
  );
  await transaction((s) => void s.files.shift(), true, id, true);
  assert.deepEqual(await transaction((s) => s.files, false, id), [{ ...file, id: "IMG-2" }]);
});
