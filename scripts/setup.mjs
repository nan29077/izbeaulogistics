import { setup, migrate, init, space } from "../lib/db.mjs";
process.env.IZ_PREVIEW = "1";
setup();
await migrate();
if (!process.argv.includes("--schema")) {
  const { seed } = await import("../lib/seed.mjs");
  const { rowCount } = await init(seed());
  console.log(space(), rowCount ? "시연 DB 준비 완료" : "기존 작업 보존");
}
