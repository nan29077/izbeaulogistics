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
  const host = req.headers.get("host");
  if (
    !local() ||
    !["localhost:3097", "127.0.0.1:3097"].includes(host || "") ||
    req.headers.get("origin") !== "http://" + host ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return reply({ error: "접근할 수 없습니다" }, 403);
  if (Number(req.headers.get("content-length")) > 6500000)
    return reply({ error: "파일이 너무 큽니다" }, 413);
  try {
    const { action, values, request } = await req.json();
    const result: any = await service(
      req.cookies.get("iz_session")?.value || "",
      action,
      values,
      request,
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
