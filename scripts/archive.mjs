import {
  randomBytes,
  scryptSync,
  createCipheriv,
  createDecipheriv,
  randomUUID,
} from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { transaction, init, migrate, connect } from "../lib/db.mjs";
import { stock, check } from "../lib/core.mjs";
import { load, save } from "../lib/store.mjs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
export function seal(data, password) {
  const salt = randomBytes(16),
    iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", scryptSync(password, salt, 32), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data)), c.final()]);
  return Buffer.concat([salt, iv, c.getAuthTag(), body]);
}
export function unseal(buf, password) {
  const c = createDecipheriv(
    "aes-256-gcm",
    scryptSync(password, buf.subarray(0, 16), 32),
    buf.subarray(16, 28),
  );
  c.setAuthTag(buf.subarray(28, 44));
  return JSON.parse(
    Buffer.concat([c.update(buf.subarray(44)), c.final()]).toString(),
  );
}
const totals = (s) => ({
  items: s.items.map((p) => stock(s, p)),
  moves: s.moves,
  holds: s.holds,
  boxes: s.boxes,
  docs: s.docs,
  files: s.files,
});
export async function backup(password) {
  return transaction(async (s, c, id) => {
    const receipts = (
      await c.query(
        "select actor,request,result from iz41.receipts where space=$1",
        [id],
      )
    ).rows;
    const audit = (
      await c.query(
        "select actor,stamp,action,doc,result from iz41.audit where space=$1",
        [id],
      )
    ).rows;
    return seal(
      {
        state: { ...s, sessions: [], challenges: [], limits: [] },
        audit,
        receipts,
      },
      password,
    );
  }, true);
}
export async function restore(buffer, password) {
  const { state, audit, receipts } = unseal(buffer, password);
  check(state.version === 1);
  const id = "qa-restore-" + randomUUID();
  await init(state, id);
  await transaction(
    async (s, c) => {
      for (const r of receipts)
        await c.query(
          "insert into iz41.receipts(space,actor,request,result) values($1,$2,$3,$4)",
          [id, r.actor, r.request, r.result],
        );
      for (const r of audit)
        await c.query(
          "insert into iz41.audit(space,actor,stamp,action,doc,result) values ($1,$2,$3,$4,$5,$6)",
          [id, r.actor, r.stamp, r.action, r.doc, r.result],
        );
      assert.deepEqual(totals(s), totals(state));
    },
    true,
    id,
  );
  return id;
}
// CLI restores always use a new database on the dedicated local cluster.
async function restoreDatabase(buffer, password) {
  const { state, audit, receipts } = unseal(buffer, password);
  check(state.version === 1);
  const name = "iz_restore_" + randomUUID().replaceAll("-", "");
  const source = connect();
  await source.query("CREATE DATABASE " + name + " TEMPLATE template0");
  const db = new pg.Client({
    host: "127.0.0.1",
    port: 55497,
    user: "iz_local",
    password: JSON.parse(readFileSync(".local/pg.json")).password,
    database: name,
  });
  await db.connect();
  try {
    await db.query("BEGIN");
    await migrate(db);
    await db.query("insert into iz41.state(id,data) values('restore',$1)", [
      state,
    ]);
    for (const r of audit)
      await db.query(
        "insert into iz41.audit(space,actor,stamp,action,doc,result) values ('restore',$1,$2,$3,$4,$5)",
        [r.actor, r.stamp, r.action, r.doc, r.result],
      );
    for (const r of receipts)
      await db.query(
        "insert into iz41.receipts(space,actor,request,result) values('restore',$1,$2,$3)",
        [r.actor, r.request, r.result],
      );
    // 복원 DB도 문서별 테이블로 나눈 뒤 다시 읽어 대조한다
    await save(db, "restore", structuredClone(state), null);
    const saved = (
      await load(
        db,
        "restore",
        (await db.query("select data from iz41.state where id='restore'"))
          .rows[0].data,
      )
    ).s;
    assert.deepEqual(totals(saved), totals(state));
    await db.query("COMMIT");
    return {
      database: name,
      ledger: saved.moves.length,
      reservations: saved.holds.length,
      boxes: saved.boxes.length,
      files: saved.files.length,
    };
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    await db.end();
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.env.IZ_PREVIEW = "1";
  const file = process.env.IZ_ARCHIVE || ".local/backup-" + Date.now() + ".iz";
  if (!existsSync(".local/backup.key"))
    writeFileSync(".local/backup.key", randomBytes(32), {
      flag: "wx",
      mode: 0o600,
    });
  const key = readFileSync(".local/backup.key");
  await migrate();
  if (process.argv[2] === "backup") {
    writeFileSync(file, await backup(key), { flag: "wx" });
    console.log("암호화 백업", file);
  } else if (process.argv[2] === "restore")
    console.log(
      "별도 시험 공간 복원 대조",
      await restoreDatabase(readFileSync(file), key),
    );
}
