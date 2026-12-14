import next from "next";
import { createServer } from "node:http";
import assert from "node:assert/strict";
process.env.NODE_ENV = "production";
process.env.IZ_PREVIEW = "1";
const url = "http://localhost:3097",
  app = next({ dev: false, hostname: "127.0.0.1", port: 3097 });
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((ok, no) =>
  server.on("error", no).listen(3097, "127.0.0.1", ok),
);
try {
  const login = await (await fetch(url + "/login")).text();
  assert.ok(
    login.includes("로그인") &&
      !login.includes("테스트 로그인") &&
      !login.includes("시연 전용"),
  );
  for (const action of ["시연", "인증 요청", "로그인", "조회"]) {
    const res = await fetch(url + "/api", {
      method: "POST",
      headers: { Origin: url, "Content-Type": "application/json" },
      body: JSON.stringify({ action, values: { id: "superadmin" } }),
    });
    assert.equal(res.status, 403);
  }
  for (const path of [
    "/kit/MOCKUPS.pdf",
    "/__izbeau_preview__/status/" + "0".repeat(40),
    "/__izbeau_preview__/stop",
    "/signup",
    "/views.json",
  ])
    assert.equal((await fetch(url + path)).status, 404);
  console.log(
    "V3-15,24 V4-08 운영 빌드 테스트 로그인, 시연 메일함, 시안, 가입, 미리보기 제어 차단",
  );
} finally {
  server.closeAllConnections();
  server.close();
  await app.close();
}
