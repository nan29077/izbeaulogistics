import { chromium } from "playwright";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { templates } from "../lib/seed.mjs";
if (!process.env.IZ_SPACE?.startsWith("qa-"))
  throw Error("격리 검수 서버에서만 실행합니다");
process.on("uncaughtException", (e) => {
  console.error(e.message.replace(/#[a-zA-Z0-9_-]{20,}/g, "#숨김"));
  process.exit(1);
});
const visual = process.argv[2] === "visual",
  base = "http://localhost:3097",
  dir = "artifacts/qa/";
const refs = JSON.parse(readFileSync("kit/design/screens.json"));
const browser = await chromium.launch({ channel: "chrome", headless: true });
const ctx = await browser.newContext({
  baseURL: base,
  viewport: { width: 1440, height: 1054 },
  deviceScaleFactor: 1,
  colorScheme: "light",
  permissions: ["clipboard-read", "clipboard-write"],
});
await ctx.addInitScript(() => {
  Object.defineProperty(navigator, "clipboard", {
    value: {
      writeText: async (text) => {
        window.localCopy = text;
      },
    },
  });
});
const page = await ctx.newPage();
page.setDefaultTimeout(25000);
page.setDefaultNavigationTimeout(90000);
page.on("pageerror", (e) => console.error(e.message.slice(0, 200)));
await page.clock.setFixedTime(new Date("2026-12-14T06:00:00Z"));
mkdirSync(dir, { recursive: true });
const results = [];
async function shot(n) {
  if (!visual) return;
  const r = refs[n - 1];
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).map((i) => i.decode()));
  });
  await page.waitForTimeout(240);
  const buf = await page.screenshot({ animations: "disabled" });
  const { width: w, height: h } = PNG.sync.read(buf);
  assert.equal(w, r.referenceWidth);
  assert.equal(h, r.referenceHeight);
  const name = String(n).padStart(2, "0");
  writeFileSync(dir + name + ".png", buf);
  const original = PNG.sync.read(readFileSync("kit/" + r.png)),
    actual = PNG.sync.read(buf),
    diff = new PNG({ width: w, height: h });
  const count = pixelmatch(original.data, actual.data, diff.data, w, h, {
    threshold: 0.12,
  });
  writeFileSync(dir + "diff-" + name + ".png", PNG.sync.write(diff));
  const ratio = ((count * 100) / w / h).toFixed(2);
  results.push({ n, name, ratio, ref: r.png });
  console.log(name, ratio + "%");
}
async function goto(path, selector) {
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.locator(selector).first().waitFor();
  await page.waitForTimeout(250);
}
async function login(r) {
  await goto("/login", ".demo");
  await page.getByRole("button", { name: r.button, exact: true }).click();
  await page.waitForURL(base + r.landing);
  await page.locator(".kpis").waitFor();
  assert.equal(
    await page.locator(".shell header a strong").innerText(),
    r.displayName,
  );
}
async function post(action, values = {}) {
  const res = await ctx.request.post(base + "/api", {
    headers: { Origin: base },
    data: { action, values, request: crypto.randomUUID() },
  });
  const out = await res.json();
  assert.ok(res.ok(), action + " " + out.error);
  return out;
}
async function width(w, h = 740) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(140);
  const size = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    innerWidth,
  ]);
  assert.ok(size[0] <= size[1] + 1, JSON.stringify(size));
}
const users = templates();
try {
  await goto("/", "h1");
  assert.equal(await page.locator('a[href="/login"]').count(), 3);
  assert.equal(
    await page.locator('meta[property="og:image"]').getAttribute("content"),
    base + "/brand/share.png",
  );
  await shot(1);
  for (const size of [16, 32, 48]) {
    const icon = page.locator(
      'link[rel="icon"][sizes="' + size + "x" + size + '"]',
    );
    const href = await icon.getAttribute("href");
    assert.ok(href.endsWith("favicon-" + size + ".png"));
    assert.deepEqual(
      await page.evaluate(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }, href),
      [size, size],
    );
  }
  const ij = await (await ctx.request.get("/site.webmanifest")).json();
  assert.equal(ij.name, "이즈뷰 물류다");
  assert.deepEqual(
    ij.icons.map((x) => x.sizes),
    ["192x192", "512x512"],
  );
  for (const url of [
    "/favicon.ico",
    "/site.webmanifest",
    "/brand/identity/icon-192.png",
    "/brand/identity/icon-512.png",
    "/brand/identity/apple-touch-icon.png",
    ...[16, 32, 48].map((x) => "/brand/identity/favicon-" + x + ".png"),
  ])
    assert.equal((await ctx.request.get(url)).status(), 200);
  await width(390);
  await page.locator("#intro a").click();
  await page.locator(".demo").waitFor();
  await width(390);
  assert.equal(await page.locator(".demo button").count(), 9);
  await width(1440, 889);
  await shot(2);
  for (const r of users) {
    await login(r);
    const k = await page.locator(".kpis strong").allTextContents();
    // 지표는 실제 원장에서 계산하므로 같은 세션의 조회 결과와 대조한다
    assert.deepEqual(
      k,
      (await post("조회")).kpis.map((x) => x.value),
    );
    await shot(r.screen);
    await page.reload();
    await page.locator(".kpis").waitFor();
    for (const w of [1280, 1920, 768, 390]) await width(w, 580);
    const pos = await page.locator("footer button").boundingBox();
    assert.ok(pos.y + pos.height <= 581 && pos.x >= 0);
    await page.locator(".burger").click();
    await page.locator("aside nav button").nth(1).click();
    await page.locator(".work").waitFor();
    await width(390);
    await width(1440, 889);
  }
  await login(users[0]);
  await goto("/admin/accounts/new", ".entry");
  await shot(12);
  const email = "brand.a@example.com";
  await page.fill("[name=name]", "정서윤");
  await page.fill("[name=email]", email);
  await page.fill("[name=company]", "A유통");
  await page.locator(".entry .btn").click();
  // 앱 확인 창: 등록 내용 확인 후 최고관리자 재인증
  await page.locator(".dialog .btn").click();
  await page.locator(".dialog input").fill("정우진");
  await page.locator(".dialog .btn").click();
  await page.locator(".invite .kakao:enabled").waitFor();
  await shot(13);
  const link = await page.locator('a[href*="/activate#"]').getAttribute("href");
  await page.getByText("계정 안내문 복사", { exact: true }).click();
  await page.locator(".toast").waitFor();
  assert.equal(
    await page.evaluate(() =>
      [
        "이즈뷰 물류다",
        "brand.a@example.com",
        "/activate#",
        "/login",
        "기한",
        "브랜드 관리자",
        "라온뷰티",
      ].every((x) => window.localCopy.includes(x)),
    ),
    true,
  );
  await page.locator(".toast button").last().click();
  await page.locator(".kakao").click();
  await page.getByText("공유 취소", { exact: true }).click();
  await page.waitForTimeout(300);
  await login(users[6]);
  await goto("/settings/profile", ".choices");
  assert.equal(await page.locator(".choices button").count(), 30);
  await shot(14);
  await page.locator(".choices button").nth(28).click();
  await page.locator(".profiles .btn").click();
  await page.locator(".kpis").waitFor();
  assert.equal((await post("조회")).me.avatarId, 29);
  await goto("/settings/profile", ".choices");
  await page
    .locator(".profiles input[type=file]")
    .setInputFiles("public/brand/avatars/avatar-03.png");
  await page.locator('.profiles img[alt="내 사진"]').waitFor();
  await page.locator(".profiles .btn").click();
  await page.locator(".kpis").waitFor();
  await page.reload();
  await page.locator('header img[alt="내 사진"]').waitFor();
  await goto("/settings/profile", ".choices");
  await page.getByText("기본 캐릭터로 복원").click();
  await page.locator(".profiles .btn").click();
  await page.locator(".kpis").waitFor();
  assert.equal((await post("조회")).me.avatarId, 1);
  await ctx.clearCookies();
  await goto(link, ".activation form");
  await page.waitForFunction(
    () => document.querySelector(".activation input")?.value,
  );
  await shot(15);
  await page.getByText("인증 요청", { exact: true }).click();
  const code = (await page.locator(".activation .notice").innerText()).match(
    /\d{6}/,
  )[0];
  const pw = crypto.randomUUID();
  await page.fill("[name=code]", code);
  await page.fill("[name=password]", pw);
  await page.fill("[name=repeat]", pw);
  await page.locator(".activation .btn").click();
  await page.locator(".demo").waitFor();
  await page.fill("[name=email]", email);
  await page.fill("[name=password]", pw);
  await page.locator(".login .btn").click();
  await page.locator(".kpis").waitFor();
  assert.equal((await post("조회")).me.scopeLabel, "라온뷰티");
  await login(users[6]);
  await goto("/brand/inbound/new", ".entry");
  await shot(16);
  await width(390);
  await page.locator(".entry .btn").click();
  await page.locator(".work").waitFor();
  assert.ok(
    (await post("조회")).docs.some(
      (x) =>
        x.kind === "입고" && x.expected === 1000 && x.state === "신청 제출",
    ),
  );
  for (const menu of ["상품·재고", "CS·반품", "출고·배송"]) {
    await goto("/brand?menu=" + encodeURIComponent(menu), ".work");
    await width(390);
  }
  await page.locator("footer a").click();
  await page.locator('a[href="/brand"]').first().waitFor();
  await page.locator('a[href="/brand"]').first().click();
  const other = await ctx.newPage();
  await other.goto("/brand");
  await other.locator(".kpis").waitFor();
  await page.locator("footer button").click();
  await page.waitForURL(base + "/login");
  await other.waitForURL(base + "/login");
  assert.equal(await other.locator(".kpis").count(), 0);
  await other.close();
  await page.goBack();
  await page.waitForTimeout(400);
  assert.equal(await page.locator(".kpis").count(), 0);
  console.log("V3-22,23,29,30,31 · 계정 활성화 및 입고 신청 확인");
} finally {
  if (visual) {
    results.sort((a, b) => a.n - b.n);
    writeFileSync(dir + "visual.json", JSON.stringify(results, null, 2));
    writeFileSync(
      dir + "compare.html",
      "<!doctype html><html lang=ko><meta charset=utf-8><title>이즈뷰 물류다 · 화면 대조</title><style>body{font-family:Malgun Gothic;background:#f5f8fd;color:#172f53}img{width:100%}section{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}a{color:#1d60b5}</style><h1>V4.1 · 원본 / 앱 / 차이</h1><p>이미지를 누르면 실제 크기로 열립니다. pixelmatch 기준 0.12, 안티앨리어싱 제외</p>" +
        results
          .map(
            (r) =>
              "<h2>" +
              r.name +
              " · " +
              r.ratio +
              "%</h2><section>" +
              ["../../kit/" + r.ref, r.name + ".png", "diff-" + r.name + ".png"]
                .map((x) => '<a href="' + x + '"><img src="' + x + '"></a>')
                .join("") +
              "</section>",
          )
          .join("") +
        "</html>",
    );
  }
  await browser.close();
}
