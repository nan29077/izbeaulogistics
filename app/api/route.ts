import { NextRequest, NextResponse } from "next/server";
import { local } from "../../lib/db.mjs";
import { service } from "../../lib/service.mjs";
import { Rule } from "../../lib/core.mjs";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  const reply = (data, status = 200) =>
    NextResponse.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  const host = req.headers.get("host")?.toLowerCase() || "";
  // 미리보기 개발 서버에 한해 Cloudflare 임시 터널 주소를 같은 출처로 받는다. 운영 빌드는 local()에서 닫힌다.
  const tunnel =
    process.env.IZ_PREVIEW === "1" &&
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com$/.test(host);
  if (
    !local() ||
    !(["localhost:3097", "127.0.0.1:3097"].includes(host) || tunnel) ||
    req.headers.get("origin") !== (tunnel ? "https://" : "http://") + host ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "접근할 수 없습니다" }, 403);
  if (Number(req.headers.get("content-length")) > 6500000)
    return reply({ error: "파일이 너무 큽니다" }, 413);
  try {
    // 길이 헤더가 없는 분할 전송도 실제 본문 길이로 다시 막는다
    const body = await req.text();
    if (body.length > 6500000)
      return reply({ error: "파일이 너무 큽니다" }, 413);
    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch {
      return reply({ error: "요청 형식을 확인하세요" }, 400);
    }
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.action !== "string"
    )
      return reply({ error: "요청 형식을 확인하세요" }, 400);
    const { action, values, request } = parsed;
    const result: any = await service(
      req.cookies.get("iz_session")?.value || "",
      action,
      values && typeof values === "object" && !Array.isArray(values)
        ? values
        : {},
      request,
      { remote: tunnel },
    );
    const { cookie, ...rest } = result;
    const response = reply(
      Array.isArray(result) ? result : rest,
      rest.error ? 400 : 200,
    );
    if (cookie !== undefined)
      response.cookies.set("iz_session", cookie, {
        sameSite: "strict",
        path: "/",
        httpOnly: true,
        secure: tunnel,
        maxAge: cookie ? 28800 : 0,
      });
    return response;
  } catch (e) {
    if (e instanceof Rule) return reply({ error: e.message }, 403);
    console.error("처리 오류", e instanceof Error ? e.name : "unknown");
    return reply(
      { error: "처리하지 못했습니다. DB 연결 및 입력을 확인하세요." },
      500,
    );
  }
}
