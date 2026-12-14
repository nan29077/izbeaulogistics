import assert from "node:assert/strict";
import { devices } from "playwright";

export async function checkMobileBrowsers(browser, baseURL) {
  const iphone = devices["iPhone 15"];
  for (const kakao of [true, false]) {
    const userAgent = kakao
      ? iphone.userAgent + " KAKAOTALK 26.0.0 INAPP"
      : iphone.userAgent.replace(/Version\/[\d.]+/, "CriOS/140.0.0.0");
    const ctx = await browser.newContext({ ...iphone, baseURL, userAgent });
    try {
      // 아이폰에서 React가 연결되기 전 추가되는 속성을 개발 서버 로그와 같이 재현한다.
      await ctx.addInitScript((kakao) => {
        const observer = new MutationObserver(() => {
          if (!document.body) return;
          if (!kakao && location.pathname === "/login") {
            const elements = document.querySelectorAll(
              ".login form, .login input",
            );
            if (elements.length < 3) return;
            elements.forEach((el, i) =>
              el.setAttribute("__gcruniqueid", String(i + 1)),
            );
          }
          observer.disconnect();
          const root = document.documentElement;
          if (kakao) {
            root.dataset.kakaotalkLiquidGlass = "false";
            root.dataset.kakaotalkSafeAreaStyle = "webView";
            root.style.setProperty("--kakaotalk-safe-area-top-inset", "54px");
            root.style.setProperty(
              "--kakaotalk-liquid-glass-top-inset",
              "54px",
            );
            document.body.style.setProperty("-webkit-text-size-adjust", "100%");
          } else {
            root.setAttribute("__gcrremoteframetoken", "mobile-test");
          }
        });
        observer.observe(document, { childList: true, subtree: true });
      }, kakao);
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      const issues = page.getByRole("button", { name: /^Open \d+ issues?$/i });
      const toggle = page.getByRole("button", { name: "메뉴 열기" });
      const drawer = page.getByRole("dialog", { name: "서비스 메뉴" });
      await page.goto("/", { waitUntil: "networkidle" });
      await page.locator(".home").waitFor();
      if (kakao) {
        assert.equal(
          await page
            .locator("html")
            .getAttribute("data-kakaotalk-safe-area-style"),
          "webView",
        );
        assert.ok(
          await page.evaluate(
            () =>
              document.body.style.getPropertyValue(
                "-webkit-text-size-adjust",
              ) === "100%",
          ),
        );
      } else {
        assert.equal(
          await page.locator("html").getAttribute("__gcrremoteframetoken"),
          "mobile-test",
        );
      }
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= innerHeight,
        ),
      );
      assert.deepEqual(errors, []);
      assert.equal(await issues.count(), 0);
      assert.ok(await page.locator(".publicHeader > nav").isHidden());
      await toggle.tap();
      await drawer.waitFor();
      assert.deepEqual(await drawer.getByRole("link").allTextContents(), [
        "서비스 소개",
        "이용 방법",
        "브랜드 업무",
      ]);
      await page.keyboard.press("Escape");
      await drawer.waitFor({ state: "hidden" });
      assert.ok(await toggle.evaluate((el) => el === document.activeElement));
      await toggle.tap();
      await drawer.getByRole("button", { name: "메뉴 닫기" }).tap();
      await drawer.waitFor({ state: "hidden" });
      await toggle.tap();
      await drawer.waitFor();
      await page.touchscreen.tap(iphone.viewport.width - 8, 140);
      await drawer.waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 844, height: 390 });
      await toggle.tap();
      await drawer.waitFor();
      await page.setViewportSize({ width: 1024, height: 768 });
      await drawer.waitFor({ state: "hidden" });
      assert.ok(await page.locator(".publicHeader > nav").isVisible());
      await page.setViewportSize(iphone.viewport);
      await toggle.tap();
      await drawer.getByRole("link", { name: "서비스 소개" }).tap();
      await page.locator(".guideHero").waitFor();
      await page.waitForLoadState("networkidle");
      await toggle.tap();
      assert.equal(
        await drawer.locator('a[aria-current="page"]').innerText(),
        "서비스 소개",
      );
      await drawer.getByRole("button", { name: "메뉴 닫기" }).tap();
      await page.locator(".publicHeader .btn").tap();
      await page.locator(".demo button:enabled").first().waitFor();
      if (!kakao)
        assert.equal(await page.locator("[__gcruniqueid]").count(), 3);
      assert.deepEqual(errors, []);
      assert.equal(await issues.count(), 0);
      console.log(
        (kakao ? "카카오톡" : "아이폰 크롬") +
          " 속성 유지 및 모바일 메뉴·화면 전환 확인",
      );
    } finally {
      await ctx.close();
    }
  }
}
