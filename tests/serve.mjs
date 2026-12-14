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
node("scripts/setup.mjs");
try {
  node("kit/preview.mjs", "start");
  if (process.argv[2] === "walkthrough") node("tests/walkthrough.mjs");
  else node("tests/browser.mjs", process.argv[2] || "e2e");
} finally {
  node("kit/preview.mjs", "stop");
}
