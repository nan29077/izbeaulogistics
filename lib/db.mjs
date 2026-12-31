import pg from "pg";
import {
  unlinkSync,
  statSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";
import { schema, load, save } from "./store.mjs";
export const local = () =>
  process.env.NODE_ENV !== "production" &&
  (process.env.IZ_PREVIEW === "1" || process.env.IZ_TEST === "1");
const configPath = ".local/pg.json";
const base = join(
  process.env.LOCALAPPDATA || process.cwd(),
  "izbeau-pg",
  createHash("sha256")
    .update(process.cwd().toLowerCase())
    .digest("hex")
    .slice(0, 12),
);
const dir = join(base, "data");
// 여러 프로세스가 동시에 DB를 켜면 하나만 성공한다. 나머지는 그 서버가 접속을 받을 때까지 기다린다.
function waitReady(limit = 60000) {
  const end = Date.now() + limit;
  for (;;)
    try {
      return run("pg_isready", ["-h", "127.0.0.1", "-p", "55497", "-t", "2"]);
    } catch (e) {
      if (Date.now() >= end) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 300);
    }
}
function run(exe, args) {
  return execFileSync(
    join(process.env.IZ_PG_BIN || "C:/Program Files/PostgreSQL/16/bin", exe),
    args,
    {
      windowsHide: true,
      stdio: exe === "pg_ctl" ? "ignore" : ["ignore", "pipe", "pipe"],
    },
  );
}
export function setup() {
  if (!local()) throw Error("시연 전용");
  mkdirSync(".local", { recursive: true });
  mkdirSync(base, { recursive: true });
  if (!existsSync(configPath))
    writeFileSync(
      configPath,
      JSON.stringify({ password: randomBytes(36).toString("hex") }),
      { flag: "wx", mode: 0o600 },
    );
  if (!existsSync(join(dir, "PG_VERSION"))) {
    const temp = configPath + ".init";
    writeFileSync(temp, JSON.parse(readFileSync(configPath)).password + "\n", {
      mode: 0o600,
    });
    try {
      run("initdb", [
        "-D",
        dir,
        "-U",
        "iz_local",
        "-A",
        "scram-sha-256",
        "--no-locale",
        "-E",
        "UTF8",
        "--pwfile=" + temp,
      ]);
    } finally {
      unlinkSync(temp);
    }
  }
}
export function stopLocal() {
  if (!local()) throw Error("로컬 전용");
  run("pg_ctl", ["stop", "-D", dir, "-m", "fast", "-w"]);
}
let pool;
export function connect() {
  if (!local()) throw Error("시연 DB 사용 불가");
  if (!pool) {
    try {
      run("pg_ctl", ["status", "-D", dir]);
    } catch {
      // 먼저 잠금 파일을 만든 프로세스만 켠다. 중단되어 남은 오래된 잠금은 무시한다.
      const lock = join(base, "start.lock");
      let mine = false;
      try {
        if (existsSync(lock) && Date.now() - statSync(lock).mtimeMs > 90000)
          unlinkSync(lock);
        writeFileSync(lock, String(process.pid), { flag: "wx" });
        mine = true;
      } catch {}
      try {
        if (mine)
          run("pg_ctl", [
            "start",
            "-D",
            dir,
            "-l",
            join(base, "postgres.log"),
            "-o",
            "-h 127.0.0.1 -p 55497 -c timezone=Asia/Seoul",
            "-w",
          ]);
      } catch {
        // 다른 프로세스가 먼저 켰다면 이 데이터 폴더의 서버가 실행 중이어야 한다
        run("pg_ctl", ["status", "-D", dir]);
      } finally {
        if (mine) unlinkSync(lock);
      }
    }
    waitReady();
    pool = new pg.Pool({
      host: "127.0.0.1",
      port: 55497,
      user: "iz_local",
      database: "postgres",
      password: JSON.parse(readFileSync(configPath)).password,
      allowExitOnIdle: true,
    });
    // DB가 다시 시작되면 쉬던 연결이 끊긴다. 받아 주지 않으면 서버 전체가 종료된다.
    pool.on("error", () => console.error("DB 연결이 끊겨 다시 연결합니다"));
  }
  return pool;
}
export async function migrate(db = connect()) {
  await db.query(
    // 여러 시험이 동시에 처음 실행돼도 스키마 생성이 겹치지 않게 잠근다
    "BEGIN; SELECT pg_advisory_xact_lock(4197041); CREATE SCHEMA IF NOT EXISTS iz41; CREATE TABLE IF NOT EXISTS iz41.state (id text primary key, revision bigint not null default 1, data jsonb not null); CREATE TABLE IF NOT EXISTS iz41.audit (seq bigserial primary key, space text, stamp timestamptz default now(), actor text, action text, doc text, result text); CREATE TABLE IF NOT EXISTS iz41.receipts(space text,actor text,request text,expires timestamptz default now()+interval '30 days',result jsonb,primary key(space,actor,request));" +
      schema +
      "COMMIT;",
  );
}
export const space = () =>
  process.env.IZ_TEST === "1" &&
  /^qa-[a-z0-9-]+$/.test(process.env.IZ_SPACE || "")
    ? process.env.IZ_SPACE
    : "demo";
export async function init(state, id = space()) {
  const r = await connect().query(
    "INSERT INTO iz41.state(id,data) values($1,$2) ON CONFLICT DO NOTHING",
    [id, state],
  );
  // 새 공간은 곧바로 문서별 테이블로 나눈다
  if (r.rowCount) await transaction(() => {}, true, id);
  return r;
}
// 앱이 켜져 있는 동안 DB가 꺼졌다면 다시 켜고 한 번 더 연결한다
async function checkout() {
  try {
    return await connect().connect();
  } catch (e) {
    if (e?.code !== "ECONNREFUSED") throw e;
    pool = undefined;
    return connect().connect();
  }
}
// 코드만 갱신된 PC에서도 새 테이블이 준비되도록 프로세스당 한 번 스키마를 확인한다
let ready;
export async function transaction(fn, write = true, id = space(), lean = false) {
  ready ??= migrate().catch((e) => {
    ready = undefined;
    throw e;
  });
  await ready;
  const c = await checkout();
  let lost;
  const drop = (e) => (lost = e);
  c.on("error", drop);
  try {
    // 조회 중 다른 거래가 끝나도 문서, 수불, 예약은 같은 시점으로 읽는다.
    await c.query(write ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const {
      rows: [row],
    } = await c.query(
      "SELECT * FROM iz41.state WHERE id=$1" + (write ? " FOR UPDATE" : ""),
      [id],
    );
    if (!row) throw Error("pnpm setup:local 필요");
    const { s, snap } = await load(c, id, row.data, lean);
    const out = await fn(s, c, id);
    if (write) await save(c, id, s, snap);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    // 연결이 끊긴 경우 되돌리기도 실패한다. 처음 오류를 그대로 알린다.
    await c.query("ROLLBACK").catch(drop);
    throw e;
  } finally {
    c.off("error", drop);
    c.release(lost);
  }
}
