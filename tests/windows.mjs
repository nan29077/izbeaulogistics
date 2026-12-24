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
// 일부 터미널은 cmd가 현재 폴더에서 배치 파일을 찾지 못하게 하므로 탐색기에서 연 것과 같은 조건으로 맞춘다
delete process.env.NoDefaultCurrentDirectoryInExePath;
if (!process.env.IZ_OPEN_TEST) process.env.IZ_NO_OPEN = "1";
const probe = createServer((req, res) => res.end("충돌 확인"));
await new Promise((ok, no) =>
  probe.on("error", no).listen(3097, "127.0.0.1", ok),
);
async function batch(start, ok = true, tries = 20) {
  const proc = spawnSync(
    "cmd.exe",
    ["/d", "/c", start ? "미리보기 시작.bat" : "미리보기 종료.bat"],
    { encoding: "utf8", input: "\n", windowsHide: true, timeout: 105000 },
  );
  console.log(proc.stdout?.trim(), proc.stderr?.trim());
  // 서버가 준비 중이라 1.5초 안에 답하지 못하면 배치가 실패로 끝난다. 이 안내일 때만 다시 확인한다.
  if (
    ok &&
    proc.status !== 0 &&
    tries &&
    /사용자를 확인할 수 없습니다|다른 프로그램이 사용 중|확인할 수 없어 그대로/.test(proc.stderr)
  ) {
    await wait(3000);
    return batch(start, ok, tries - 1);
  }
  if (ok) assert.equal(proc.status, 0);
  else assert.notEqual(proc.status, 0);
}
try {
  await batch(true, false);
  await batch(false, false);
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
  await batch(true);
  const first = await info();
  assert.equal(first.mode, "app");
  await batch(true);
  assert.equal((await info()).session, first.session);
  for (const path of ["/", "/login", "/"])
    assert.equal((await fetch(url + path)).status, 200);
  await api("시연", { id: "brand-a" });
  const r = await api("입고 신청", {
    item: "A1",
    qty: 234,
    date: "2026-12-22",
  });
  await batch(false);
  await batch(false);
  await batch(true);
  assert.notEqual((await info()).session, first.session);
  assert.ok(
    (await api("조회")).docs.some((x) => x.id === r.id && x.expected === 234),
  );
  console.log(
    "V4-05~08 실제 배치, 포트 충돌, 중복 실행·종료, 재시작 후 세션과 입고 신청 보존 확인",
  );
} finally {
  await batch(false);
}
