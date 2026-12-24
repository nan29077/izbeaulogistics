import { spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

function start() {
  // 원본 실행기만 서버를 시작하고, 이 폴더의 서버임을 확인한 뒤 브라우저를 연다.
  return spawnSync(process.execPath, ["kit/preview.mjs", "start"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    windowsHide: true,
    encoding: "utf8",
    stdio: ["ignore", "inherit", "pipe"],
  });
}

export async function openPreview(run = start, wait = delay) {
  console.log("이즈뷰 물류다 미리보기를 준비하고 있습니다.");
  for (let attempt = 0; ; attempt++) {
    const { status, stderr, error } = run();
    if (error) throw error;
    if (status === 0) return;
    const message = stderr.trim();
    // 준비 중 시간 초과가 나면 다음 호출의 첫 확인에서도 포트 충돌로 표시될 수 있다.
    const pending =
      message.includes("3097 포트 사용자를 확인할 수 없습니다") ||
      (attempt > 0 && message.includes("3097 포트를 다른 프로그램이 사용 중"));
    if (!pending || attempt >= 20)
      throw new Error(message || "미리보기 실행이 중단되었습니다.");
    console.log("서버 응답을 기다리는 중입니다. 3초 후 다시 확인합니다.");
    await wait(3000);
  }
}

if (import.meta.main) {
  try {
    await openPreview();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
