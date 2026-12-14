export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "development" &&
    process.env.IZ_PREVIEW === "1"
  ) {
    const { tick } = await import("./lib/service.mjs");
    const t = setInterval(
      () => tick().catch(() => console.error("대기열 연결 확인 필요")),
      30000,
    );
    t.unref();
  }
}
