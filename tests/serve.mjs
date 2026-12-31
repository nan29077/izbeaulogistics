import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
const probe = createServer();
await new Promise((ok, no) =>
  probe.on("error", no).listen(3097, "127.0.0.1", ok),
);
await new Promise((ok) => probe.close(ok));
process.env.IZ_TEST = "1";
process.env.IZ_SPACE = "qa-" + randomUUID();
process.env.IZ_NO_OPEN = "1";
process.env.NEXT_TELEMETRY_DISABLED = "1";
function node(...args) {
  execFileSync(process.execPath, args, { stdio: "inherit", windowsHide: true });
}
// 느린 디스크에서 컴파일 중 상태 확인이 1.5초를 넘기면 시작·종료가 실패할 수 있다. 첫 컴파일은 1분 가까이 걸려 넉넉히 다시 확인한다.
async function control(step) {
  for (let i = 0; ; i++)
    try {
      return node("kit/preview.mjs", step);
    } catch (e) {
      if (i >= 20) throw e;
      await delay(3000);
    }
}
node("scripts/setup.mjs");
try {
  await control("start");
  // walkthrough all은 한 서버에서 데스크톱 전체와 휴대폰 화면 열기를 동시에 확인한다.
  // 휴대폰 저장 흐름은 시연 자료를 새로 써야 하므로 walkthrough mobile flow로 따로 실행한다.
  if (process.argv[2] === "walkthrough" && process.argv[3] === "all") {
    const codes = await Promise.all(
      [[], ["mobile", "explore"]].map(
        (args) =>
          new Promise((done) =>
            spawn(process.execPath, ["tests/walkthrough.mjs", ...args], {
              stdio: "inherit",
              windowsHide: true,
            }).on("exit", done),
          ),
      ),
    );
    if (codes.some(Boolean)) process.exitCode = 1;
  } else if (process.argv[2] === "walkthrough") node("tests/walkthrough.mjs", ...process.argv.slice(3));
  else node("tests/browser.mjs", process.argv[2] || "e2e");
} finally {
  await control("stop");
}
