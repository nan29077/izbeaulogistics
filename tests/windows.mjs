import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const url = "http://localhost:3097";
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
process.env.NEXT_TELEMETRY_DISABLED = "1";
if (!process.env.IZ_OPEN_TEST) process.env.IZ_NO_OPEN = "1";
const probe = createServer((req, res) => res.end("충돌 확인"));
await new Promise((ok, no) =>
  probe.on("error", no).listen(3097, "127.0.0.1", ok),
);
function batch(start, ok = true) {
  const proc = spawnSync(
    "cmd.exe",
    ["/d", "/c", start ? "미리보기 시작.bat" : "미리보기 종료.bat"],
    { encoding: "utf8", input: "\n", windowsHide: true, timeout: 105000 },
  );
  console.log(proc.stdout?.trim(), proc.stderr?.trim());
  if (ok) assert.equal(proc.status, 0);
  else assert.notEqual(proc.status, 0);
}
try {
  batch(true, false);
  batch(false, false);
  assert.equal(await (await fetch(url)).text(), "충돌 확인");
} finally {
  await new Promise((ok) => probe.close(ok));
}
const setup = spawnSync(process.execPath, ["scripts/setup.mjs"], {
  windowsHide: true,
  encoding: "utf8",
});
assert.equal(setup.status, 0);
let cookie = "";
async function api(action, values = {}) {
  const res = await fetch(url + "/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: url,
      Cookie: cookie,
    },
    body: JSON.stringify({ action, values, request: randomUUID() }),
  });
  assert.ok(res.ok, String(res.status));
  if (res.headers.get("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return res.json();
}
const info = async () =>
  await (
    await fetch(url + "/__izbeau_preview__/status/" + "0".repeat(40))
  ).json();
try {
  batch(true);
  const first = await info();
  assert.equal(first.mode, "app");
  batch(true);
  assert.equal((await info()).session, first.session);
  for (const path of ["/", "/login", "/"])
    assert.equal((await fetch(url + path)).status, 200);
  await api("시연", { id: "brand-a" });
  const r = await api("입고 신청", {
    item: "A1",
    qty: 234,
    date: "2026-12-22",
  });
  batch(false);
  batch(false);
  batch(true);
  assert.notEqual((await info()).session, first.session);
  assert.ok(
    (await api("조회")).docs.some((x) => x.id === r.id && x.expected === 234),
  );
  console.log(
    "V4-05~08 실제 배치, 포트 충돌, 중복 실행·종료, 재시작 후 세션과 입고 신청 보존 확인",
  );
} finally {
  batch(false);
}
