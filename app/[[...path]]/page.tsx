import { cookies, headers } from "next/headers";
import { redirect, notFound } from "next/navigation";
import { local, transaction } from "../../lib/db.mjs";
import { identity } from "../../lib/auth.mjs";
import { can } from "../../lib/permissions.mjs";
import { templates } from "../../lib/seed.mjs";
import Client from "../Client";
import Guides from "../Guides";
import { navigation } from "../PublicSite";
export const dynamic = "force-dynamic";
const names = {
  "/login": "로그인",
  "/activate": "최초 접속",
  "/settings/profile": "내 프로필",
  "/admin/accounts/new": "계정 등록",
  "/brand/inbound/new": "입고 신청",
};
const getPath = async (params) => "/" + ((await params).path || []).join("/");
export async function generateMetadata({ params }) {
  const path = await getPath(params);
  return path === "/"
    ? {}
    : {
        title:
          navigation.find((item) => item.path === path)?.label ||
          names[path] ||
          (path.endsWith("/invite") ? "계정 안내" : "업무 공간"),
      };
}
export default async function Page({ params }) {
  const path = await getPath(params);
  const key = (await cookies()).get("iz_session")?.value;
  const me =
    local() && key ? await transaction((s) => identity(s, key), false) : null;
  const landing = me?.landing || "";
  if (navigation.some((item) => item.path === path))
    return <Guides path={path} landing={landing} />;
  if (!["/", "/login", "/activate"].includes(path)) {
    if (
      !names[path] &&
      ![
        "/admin",
        "/brand",
        "/operations",
        "/warehouse",
        "/cs",
        "/billing",
        "/purchasing",
      ].includes(path) &&
      !/^\/admin\/accounts\/[\w-]+\/invite$/.test(path)
    )
      notFound();
    if (!me) redirect("/login");
    if (
      path !== landing &&
      path !== "/settings/profile" &&
      !(me.admin && path.startsWith("/admin/accounts/")) &&
      !(
        me.partner &&
        can(me, "입고 신청") &&
        path === "/brand/inbound/new"
      )
    )
      redirect(landing);
  }
  return (
    <Client
      path={path}
      landing={landing}
      iosChrome={
        path === "/login" &&
        /CriOS\//i.test((await headers()).get("user-agent") || "")
      }
      demo={
        local() && path === "/login"
          ? templates().map(({ id, button }) => ({ id, button }))
          : []
      }
    />
  );
}
