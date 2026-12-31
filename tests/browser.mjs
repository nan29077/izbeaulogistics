import { chromium } from "playwright";
import { get } from "node:http";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { templates } from "../lib/seed.mjs";
import { checkMobileBrowsers } from "./mobile.mjs";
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
  const buf = await page.screenshot({
    animations: "disabled",
    caret: "initial",
  });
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
// 터널을 실제로 열지 않고 로컬 서버에 공유 봇의 요청을 재현한다.
async function checkSharing(host, origin) {
  const html = await new Promise((resolve, reject) => {
    get(
      base + "/?share=41",
      {
        headers: { Host: host, "User-Agent": "KakaoTalk-Scrap/1.0" },
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          body += chunk;
        });
        response.on("end", () => resolve(body));
        response.on("error", reject);
      },
    ).on("error", reject);
  });
  const head = html.split("</head>")[0];
  for (const key of ["og:image", "twitter:image"]) {
    assert.ok(
      head.includes('"' + key + '" content="' + origin + '/brand/share.png"'),
      key + " " + host,
    );
  }
  if (origin.startsWith("https:")) {
    assert.ok(
      head.includes(
        '"og:image:secure_url" content="' + origin + '/brand/share.png"',
      ),
    );
  }
}
async function checkHome(label) {
  assert.equal(await page.locator("#intro > :not(h1)").count(), 0);
  assert.equal(
    (await page.locator("#intro h1").innerText()).replace(/\s+/g, " "),
    "입고부터 CS까지, 브랜드 물류를 한눈에",
  );
  assert.equal(
    await page.locator('#jobs a svg[aria-hidden="true"]').count(),
    4,
  );
  assert.deepEqual(await page.locator("#jobs a").allTextContents(), [
    "입고 신청",
    "재고 확인",
    "출고 추적",
    "CS 확인",
  ]);
  assert.equal(await page.locator(".home header .btn").innerText(), label);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of [
    [320, 480],
    [360, 640],
    [390, 844],
    [568, 320],
    [844, 390],
    [768, 1024],
    [1024, 768],
    [1280, 580],
    [1366, 650],
    [1440, 889],
    [1920, 1080],
    [2560, 1080],
    [3440, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    assert.equal(
      await page.locator(".publicMenuToggle").isVisible(),
      width <= 660,
    );
    assert.equal(
      await page.locator(".publicHeader > nav").isVisible(),
      width > 660,
    );
    const visible = await page.evaluate(() => {
      const root = document.documentElement;
      return (
        root.scrollWidth <= innerWidth &&
        root.scrollHeight <= innerHeight &&
        [
          ...document.querySelectorAll(
            ".home section > *, .home header > *, #intro > *, .home footer > *, .home nav > *",
          ),
        ].every((el) => {
          if (el.closest(".publicHeader") && !el.getClientRects().length)
            return true;
          const rect = el.getBoundingClientRect();
          const parent = el.parentElement.getBoundingClientRect();
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top >= parent.top - 1 &&
            rect.bottom <= parent.bottom + 1 &&
            rect.left >= 0 &&
            rect.right <= innerWidth + 1
          );
        })
      );
    });
    assert.ok(visible, label + " 메인 화면 " + width + "×" + height);
  }
}
const users = templates();
try {
  await goto("/", "h1");
  assert.equal(await page.locator('a[href="/login"]').count(), 1);
  assert.equal(
    await page.locator("#how, #intro a, .publicFoot .btn").count(),
    0,
  );
  assert.equal(await page.locator("#jobs + .publicFoot").count(), 1);
  for (const slug of ["company", "terms", "privacy"]) {
    assert.equal(
      await page
        .locator('footer a[href="https://izbeau.com/' + slug + '"]')
        .count(),
      1,
    );
  }
  assert.equal(
    await page.locator('meta[property="og:image"]').getAttribute("content"),
    base + "/brand/share.png",
  );
  await shot(1);
  await checkHome("로그인");
  await checkMobileBrowsers(browser, base);
  await checkSharing(
    "preview-test.trycloudflare.com",
    "https://preview-test.trycloudflare.com",
  );
  await checkSharing("preview-test.trycloudflare.com.invalid", base);
  const card = await ctx.request.get("/brand/share.png");
  assert.equal(card.status(), 200);
  assert.equal(card.headers()["content-type"], "image/png");
  const { width: imageWidth, height: imageHeight } = PNG.sync.read(
    await card.body(),
  );
  assert.equal(imageWidth, imageHeight * 2);
  for (const [key, value] of [
    ["width", imageWidth],
    ["height", imageHeight],
    ["type", "image/png"],
  ]) {
    assert.equal(
      await page
        .locator('meta[property="og:image:' + key + '"]')
        .getAttribute("content"),
      String(value),
    );
  }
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
  for (const path of ["/service", "/guide", "/brand-work"]) {
    await width(390);
    await page.getByRole("button", { name: "메뉴 열기" }).click();
    const link = page.locator('.publicDrawer a[href="' + path + '"]');
    const name = await link.innerText();
    await link.click();
    await page.waitForURL(base + path);
    await page.locator(".guideHero").waitFor();
    assert.equal(
      await page.locator('header a[aria-current="page"]').innerText(),
      name,
    );
    assert.equal(await page.title(), name + " | 이즈뷰 물류다");
    for (const w of [320, 390, 768, 1440, 2560]) await width(w);
    if (path === "/guide") await page.locator(".prep input").first().check();
    await page.locator(".faq summary").first().click();
    await page.locator(".faq details[open] p").waitFor();
    await page.locator(".guideNext a").first().click();
    await page.locator(".home").waitFor();
  }
  await width(390);
  for (const id of ["inbound", "stock", "shipping", "support"]) {
    await page.locator('#jobs a[href="/brand-work#' + id + '"]').click();
    await page.waitForURL(base + "/brand-work#" + id);
    await page.locator("#" + id + ":target").waitFor();
    await page.locator(".publicHeader .logo").click();
    await page.locator(".home").waitFor();
  }
  await page.locator(".home header .btn").click();
  await page.locator(".demo").waitFor();
  await width(390);
  assert.equal(await page.locator(".demo button").count(), 9);
  await width(1440, 889);
  await page.locator(".demo button:enabled").first().waitFor();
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
    const stage = page.locator(".stageList button:enabled").first();
    const stageCount = Number(
      (await stage.locator("strong").innerText()).replace(/\D/g, ""),
    );
    await stage.click();
    await page.locator(".work .panel .line").first().waitFor();
    assert.equal(await page.locator(".work .panel .line").count(), stageCount);
    await page.locator(".work .panel .line").first().click();
    await page.locator('.work h1:has-text("·")').waitFor();
    await page.locator(".work .back").click();
    await page.locator(".kpis").waitFor();
    if (r === users[0]) {
      await goto("/", ".home");
      await checkHome("대시보드");
      assert.equal(
        await page.locator('a[href="' + r.landing + '"]').count(),
        1,
      );
      await page.locator('header a[href="/guide"]').click();
      await page.locator(".guideHero").waitFor();
      assert.equal(
        await page.locator(".publicHeader .btn").getAttribute("href"),
        r.landing,
      );
      await page.locator(".publicHeader .logo").click();
      await page.locator(".home header .btn").click();
      await page.locator(".kpis").waitFor();
    }
    for (const [w, h] of [
      [360, 640],
      [390, 844],
      [1280, 580],
      [2560, 1080],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      if (w < 691) {
        await page.locator(".chartSwitch button").last().click();
        assert.ok(await page.locator(".balances").isVisible());
        await page.locator(".rowHeading button").last().click();
        assert.ok(
          (await page.locator('.rows[aria-label="최근 등록"] button').count()) >
            0,
        );
      }
      assert.ok(
        await page
          .locator(".desk")
          .evaluate(
            (el) =>
              el.scrollHeight <= el.clientHeight &&
              el.scrollWidth <= el.clientWidth &&
              document.documentElement.scrollHeight <= innerHeight,
          ),
        r.id + " 대시보드 " + w + "×" + h,
      );
    }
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
  const preview = page.locator(".shareCard");
  assert.equal(await preview.getAttribute("href"), "/");
  assert.ok(!(await preview.innerText()).includes(email));
  await preview.locator("img").evaluate(async (img) => {
    await img.decode();
  });
  assert.equal(
    await preview.locator("img").getAttribute("src"),
    "/brand/share.png",
  );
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
  if (!visual) {
    await login(users[1]);
    await width(390, 800);
    await page.locator(".burger").click();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() =>
      document.activeElement?.classList.contains("burger"),
    );
    await page.locator(".burger").click();
    await page.getByRole("button", { name: "출고 지시" }).click();
    const work = page.locator(".work");
    const search = page.getByLabel("통합 검색");
    await search.fill("P-091");
    await work.locator(".line", { hasText: "O-081" }).waitFor();
    await page.getByRole("button", { name: "초기화" }).click();
    assert.equal(await search.inputValue(), "");
    await page.screenshot({ path: dir + "orders-mobile.png" });
    for (const w of [320, 390, 768, 1280]) {
      await width(w, 680);
      assert.ok(
        await page
          .locator(".desk")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
      await page.getByLabel("새 업무").selectOption("주문 수집");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      assert.ok(
        await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
        "주문 입력 폭 " + w,
      );
      await page.keyboard.press("Shift+Tab");
      assert.ok(
        await dialog.evaluate((e) => e.contains(document.activeElement)),
      );
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
    }
    await page.locator(".orderFile summary").first().click();
    await page.getByLabel("주문 파일").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        [
          "화주,채널,주문,행,옵션,수량,결제,주소,버전,셀러,방송",
          'A,시연,OK-1,1,A1,1,확인,"가상, 주소",1,,',
          "A,시연,UN-1,1,미등록,1,확인,가상,1,,",
          "A,시연,BAD-1,1,A1,0,확인,가상,1,,",
        ].join("\n"),
      ),
    });
    await page
      .getByText("반영 가능 1건 · 옵션 확인 1건 · 입력 오류 1건")
      .waitFor();
    await page
      .getByRole("button", { name: "미등록 옵션 행 보류 후 매칭" })
      .click();
    await page
      .getByText("반영 가능 1건 · 옵션 확인 0건 · 입력 오류 1건")
      .waitFor();
    await page.getByRole("button", { name: "정상 행 반영" }).click();
    await page
      .getByText("반영 가능 0건 · 옵션 확인 0건 · 입력 오류 1건")
      .waitFor();
    const data = await post("조회");
    assert.equal(data.docs.filter((d) => d.external === "OK-1").length, 1);
    assert.equal(data.docs.filter((d) => d.external === "BAD-1").length, 0);
    assert.ok(!JSON.stringify(data).includes("가상, 주소"));
    // 엑셀 주문 파일도 같은 규칙으로 읽고 반영한다
    const Excel = (await import("exceljs")).default;
    const upload = new Excel.Workbook();
    const orderSheet = upload.addWorksheet("주문");
    orderSheet.addRow(["화주", "채널", "주문", "행", "옵션", "수량", "결제", "주소", "버전", "셀러", "방송"]);
    orderSheet.addRow(["A", "시연", "XL-1", "1", "A1", "2", "확인", "가상 엑셀 주소", "1", "", ""]);
    orderSheet.addRow(["A", "시연", "XL-BAD", "1", "A1", "-1", "확인", "가상", "1", "", ""]);
    await page.getByLabel("주문 파일").setInputFiles({
      name: "test.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(await upload.xlsx.writeBuffer()),
    });
    await page
      .getByText("반영 가능 1건 · 옵션 확인 0건 · 입력 오류 1건")
      .waitFor();
    await page.getByRole("button", { name: "정상 행 반영" }).click();
    await page
      .getByText("반영 가능 0건 · 옵션 확인 0건 · 입력 오류 1건")
      .waitFor();
    // 날짜 서식 칸은 연도-월-일로 읽고, 열 수 없는 파일은 한국어로 안내한다
    orderSheet.addRow(["A", "시연", new Date("2027-01-10T00:00:00Z"), "1", "A1", 1, "확인", "가상", "1", "", ""]);
    orderSheet.getCell("C4").numFmt = "yyyy-mm-dd";
    await page.getByLabel("주문 파일").setInputFiles({
      name: "date.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(await upload.xlsx.writeBuffer()),
    });
    await page.getByText(/· 2027-01-10 ·/).waitFor();
    await page.getByLabel("주문 파일").setInputFiles({
      name: "broken.xlsx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("broken"),
    });
    await page.getByText("엑셀 파일을 열 수 없습니다").waitFor();
    // 긴 목록은 100건씩 보여 주고 인쇄할 때는 전체를 펼친다
    const many = await ctx.newPage();
    await many.route("**/api", async (route) => {
      if (!/"조회"/.test(route.request().postData() || "")) return route.continue();
      const res = await route.fetch();
      const body = await res.json();
      const one = body.docs.find((d) => d.kind === "주문");
      for (let i = 0; i < 150; i++) body.docs.push({ ...one, id: "많음-" + i });
      await route.fulfill({ response: res, json: body });
    });
    await many.goto(page.url());
    const more = many.getByRole("button", { name: /^더 보기/ });
    await more.waitFor();
    assert.equal(await many.locator(".documentRow").count(), 100);
    await many.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    assert.ok((await many.locator(".documentRow").count()) > 150);
    await many.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await more.click();
    assert.ok((await many.locator(".documentRow").count()) > 150);
    await many.close();
    const afterXlsx = await post("조회");
    assert.equal(afterXlsx.docs.filter((d) => d.external === "XL-1").length, 1);
    assert.equal(afterXlsx.docs.filter((d) => d.external === "XL-BAD").length, 0);
    // 엑셀 저장 파일을 내려받아 시트와 행을 확인한다
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "엑셀 저장" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "이즈뷰-물류다.xlsx");
    const saved = new Excel.Workbook();
    await saved.xlsx.readFile(await download.path());
    assert.deepEqual(
      saved.worksheets.map((x) => x.name),
      ["업무", "재고", "수불부"],
    );
    for (const x of saved.worksheets) assert.ok(x.rowCount > 1, x.name);
    assert.ok(
      !saved.worksheets.some((x) =>
        JSON.stringify(x.getSheetValues()).includes("가상 엑셀 주소"),
      ),
    );
    // 시각은 화면과 같은 한국 시각으로, 상품은 내부 번호 대신 이름으로 저장한다
    const cells = JSON.stringify(saved.worksheets.map((x) => x.getSheetValues()));
    assert.ok(!/\d{4}-\d{2}-\d{2}T[\d:.]+Z/.test(cells));
    assert.ok(cells.includes("수분크림 50mL / CR-050"));
    // 키보드처럼 입력하는 스캐너: 한글 입력 상태 그대로 빠르게 치고 Enter
    await goto("/operations?menu=" + encodeURIComponent("전체"), ".work");
    await search.click();
    await page.keyboard.type("ㅊㄱ-050", { delay: 8 });
    await page.keyboard.press("Enter");
    await page
      .locator('.work button[aria-pressed="true"]', { hasText: "상품·재고" })
      .waitFor();
    await search.fill("");
    await page.keyboard.type("(01)00000000000099(10)NONE", { delay: 4 });
    await page.keyboard.press("Enter");
    await page.getByText("미등록 코드입니다").first().waitFor();
    await page.route("**/api", (route) => route.abort());
    await page.reload();
    await page.getByRole("button", { name: "다시 시도" }).waitFor();
    await page.unroute("**/api");
    await page.getByRole("button", { name: "다시 시도" }).click();
    await work.waitFor();
    await login(users[6]);
    await goto("/brand/inbound/new", ".entry");
    await page.getByLabel("수량", { exact: true }).fill("77");
    await page.locator(".entry summary").click();
    await page.getByLabel("입고 센터").selectOption("2센터");
    // 서버 저장 후 응답만 유실하고, 첫 대조도 실패시킨다.
    await page.route(
      "**/api",
      async (route) => {
        const { action } = route.request().postDataJSON();
        if (action === "입고 신청") await route.fetch();
        await route.abort();
      },
      { times: 2 },
    );
    await page.locator(".entry .btn").click();
    const retry = page.getByRole("button", { name: "대조 및 재시도" });
    await retry.click();
    await retry.click();
    await page.locator(".work h1", { hasText: "입고 · " }).waitFor();
    const rows = (await post("조회")).docs.filter((d) => d.expected === 77);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].center, "2센터");
    console.log(
      "업무 화면 폭, 키보드, 주문 혼합 파일·엑셀 업로드·저장, 스캐너 입력, 조회 복구, 응답 유실 후 단일 신청 확인",
    );
  }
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
