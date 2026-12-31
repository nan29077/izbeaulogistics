// 9개 역할로 모든 메뉴·탭·지표·확인할 업무·문서별 동작 창을 실제로 열어 보고,
// 입고부터 정산까지 주요 업무를 화면 입력으로 처리하며 오류를 모은다.
// 격리 검수 서버(node tests/serve.mjs walkthrough)에서만 실행한다.
import { AsyncLocalStorage } from "node:async_hooks";
import { chromium } from "playwright";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { templates } from "../lib/seed.mjs";
// 격리 검수 서버가 아니면 창을 열고 닫기만 하고 저장하는 업무 흐름은 건너뛴다
const isolated = !!process.env.IZ_SPACE?.startsWith("qa-");
// node tests/serve.mjs walkthrough mobile 은 390×844 터치 화면으로 같은 점검을 한다
const args = process.argv.slice(2);
const mobile = args.includes("mobile");
// explore는 화면 열기만, flow는 저장 흐름만 실행한다. 둘 다 없으면 모두 실행한다
const only = args.find((x) => ["explore", "flow"].includes(x));
const base = "http://localhost:3097";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [],
  visited = [];
// 여러 역할을 동시에 점검하므로 현재 역할은 실행 흐름마다 따로 둔다
const current = new AsyncLocalStorage();
const as = (id) => (current.getStore().role = id);
const now = () => current.getStore()?.role || "";
const note = (where, what, role = now()) => {
  problems.push({ role, where, what: String(what).slice(0, 300) });
  console.log("  ✖", role, where, String(what).slice(0, 200));
};
const seen = (text) => visited.push(now() + " " + text);
async function session(r) {
  const ctx = await browser.newContext({
    baseURL: base,
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    ...(mobile ? { isMobile: true, hasTouch: true } : {}),
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => note(page.url(), "스크립트 오류 " + e.message, r.id));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      !/hydrat|favicon|devtools|status of 403/i.test(m.text())
    )
      note(page.url(), "콘솔 " + m.text(), r.id);
  });
  page.on("response", (res) => {
    if (res.url().endsWith("/api") && res.status() >= 500)
      note(page.url(), "API " + res.status(), r.id);
  });
  page.on("dialog", (d) =>
    d.accept(d.type() === "prompt" ? (d.defaultValue() || "정우진") : undefined),
  );
  await page.goto("/login");
  await page.locator(".demo button:not([disabled])").first().waitFor();
  await page.getByRole("button", { name: r.button, exact: true }).click();
  await page.waitForURL(base + r.landing);
  await page.locator(".kpis").waitFor();
  return { ctx, page };
}
async function settle(page) {
  await page.waitForTimeout(120);
  await page
    .locator(".busy")
    .waitFor({ state: "detached", timeout: 8000 })
    .catch(() => {});
  await overflow(page, page.url());
}
// 문서 전체나 열린 업무 창이 화면 너비를 넘어 가로로 밀리지 않는지 본다
async function overflow(page, where) {
  const wide = await page.evaluate(() => {
    const out = [];
    const w = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > w + 1)
      out.push("문서 " + document.documentElement.scrollWidth + "px");
    for (const e of document.querySelectorAll(".modal form, .desk, .work"))
      if (e.getBoundingClientRect().right > w + 1)
        out.push(e.className + " " + Math.round(e.getBoundingClientRect().right) + "px");
    return out;
  });
  if (wide.length) note(where, "가로 넘침 " + wide.join(", "));
}
// 모바일에서는 왼쪽 메뉴가 접혀 있어 메뉴 버튼으로 연다
async function openMenu(page, name) {
  const item = page.locator(".shell nav button", { hasText: name }).first();
  await item.waitFor({ state: "attached" });
  if (mobile && !(await item.isVisible())) await page.locator(".burger").click();
  await item.click();
}
async function toast(page) {
  const t = page.locator("[role=alert].toast");
  return (await t.count()) ? (await t.innerText()).trim() : "";
}
// 업무 창: 모든 입력 칸에 이름표가 있는지 확인하고 닫는다
async function checkModal(page, name) {
  const modal = page.locator(".modal form");
  await modal.waitFor({ timeout: 4000 });
  await overflow(page, name);
  const labels = await modal.locator("label").evaluateAll((ls) =>
    ls.map((l) => l.firstChild?.textContent?.trim() || ""),
  );
  if (labels.some((x) => !x || x === "undefined"))
    note(name, "이름표 없는 입력 " + JSON.stringify(labels));
  const selects = await modal
    .locator("select")
    .evaluateAll((ss) => ss.filter((s) => !s.options.length).map((s) => s.name));
  if (selects.length) note(name, "선택지 없는 목록 " + selects.join(","));
  await modal.getByRole("button", { name: "취소", exact: true }).first().click();
  await modal.waitFor({ state: "detached" });
}
async function explore(r) {
  as(r.id);
  const { ctx, page } = await session(r);
  // 모바일에서는 접힌 메뉴라 innerText가 비므로 글자 내용을 읽는다
  const nav = (await page.locator(".shell nav button").allTextContents()).map((x) => x.trim());
  // 지표 네 개와 확인할 업무
  for (let i = 0; i < 4; i++) {
    await page.goto(r.landing);
    await page.locator(".kpis button").nth(i).click();
    await settle(page);
    await page.locator(".work h1").waitFor();
    seen("지표 " + i);
  }
  await page.goto(r.landing);
  const rows = await page.locator(".rows button").count();
  for (let i = 0; i < rows; i++) {
    await page.goto(r.landing);
    await page.locator(".rows button").nth(i).click();
    await settle(page);
    await page.locator(".work h1, .desk h1").first().waitFor();
    seen("확인할 업무 " + i);
  }
  // 왼쪽 메뉴 전체
  for (const name of nav) {
    await page.goto(r.landing);
    await openMenu(page, name);
    await settle(page);
    await page.locator(".desk h1").first().waitFor();
    const msg = await toast(page);
    if (msg && !/완료|저장/.test(msg)) note("메뉴 " + name, msg);
    seen("메뉴 " + name);
  }
  // 업무 화면의 탭 전체와 새 업무 창
  await page.goto(r.landing + "?menu=" + encodeURIComponent(nav[1] || nav[0]));
  await page.locator(".work").waitFor();
  const tabs = (
    await page.locator(".work .workTabs button").allTextContents()
  ).map((x) => x.trim());
  for (const tab of tabs) {
    const button = page.locator(".work .workTabs").getByRole("button", { name: tab, exact: true });
    // 좁은 화면에서는 탭 버튼 대신 업무 분류 선택 목록을 쓴다
    if (!mobile) await button.click();
    else await page.getByLabel("업무 분류 선택").selectOption(tab);
    await settle(page);
    if (tab === "피킹 동선") {
      await page.getByRole("button", { name: "동선 만들기" }).click();
      await settle(page);
      await page.getByText(/주문 \d+건/).first().waitFor();
    }
    if (["보고서", "업무 비서"].includes(tab)) {
      await page.getByRole("button", { name: "기간별 실적 집계" }).click();
      await settle(page);
    }
    if (tab === "발주 추천") {
      await page.getByRole("button", { name: "계산" }).click();
      await settle(page);
      await page.getByText(/추천 \d+개/).waitFor();
    }
    const msg = await toast(page);
    if (msg) note("탭 " + tab, msg);
    seen("탭 " + tab);
  }
  const creates = await page
    .locator('select[aria-label="새 업무"] option')
    .allInnerTexts();
  for (const c of creates.slice(1)) {
    await page.locator('select[aria-label="새 업무"]').selectOption(c);
    await checkModal(page, "새 업무 " + c);
    seen("새 업무 " + c);
  }
  // 보이는 문서마다 상세를 열고 가능한 동작 창을 모두 열어 본다
  const data = await (
    await ctx.request.post(base + "/api", {
      headers: { Origin: base },
      data: { action: "조회", values: {}, request: crypto.randomUUID() },
    })
  ).json();
  for (const d of data.docs.slice(0, 25)) {
    await page.goto(r.landing + "?menu=상세&id=" + encodeURIComponent(d.id));
    await page.locator(".work h1").waitFor();
    for (const a of d.actions) {
      await page.locator(".work section.panel > .actions").first().getByRole("button", { name: a, exact: true }).click();
      await checkModal(page, d.id + " " + a);
      seen("" + d.id + " " + a);
    }
  }
  // 프로필과 로그아웃
  await page.goto("/settings/profile");
  await page.locator(".desk h1").first().waitFor();
  await page.goto(r.landing);
  const out = page.getByRole("button", { name: "로그아웃" });
  await out.waitFor({ state: "attached" });
  if (mobile && !(await out.isVisible())) await page.locator(".burger").click();
  await out.click();
  await page.waitForURL(base + "/login");
  seen("프로필·로그아웃");
  await ctx.close();
}
// 화면 입력으로 업무를 처리한다
async function act(page, landing, id, action, fill = {}) {
  await page.goto(landing + "?menu=상세&id=" + encodeURIComponent(id));
  await page.locator(".work h1").waitFor();
  await page.locator(".work section.panel > .actions").first().getByRole("button", { name: action, exact: true }).click();
  return submit(page, action, fill);
}
async function create(page, landing, action, fill = {}) {
  await page.goto(landing + "?menu=" + encodeURIComponent("전체"));
  await page.locator('select[aria-label="새 업무"]').selectOption(action);
  return submit(page, action, fill);
}
async function submit(page, action, fill) {
  const modal = page.locator(".modal form");
  await modal.waitFor();
  await overflow(page, "처리 " + action);
  for (const [k, v] of Object.entries(fill)) {
    const el = modal.locator(`[name="${k}"]`);
    if ((await el.evaluate((e) => e.tagName)) === "SELECT")
      await el.selectOption(String(v));
    else await el.fill(String(v));
  }
  await modal.getByRole("button", { name: action + " 확인" }).click();
  await settle(page);
  const msg = await toast(page);
  if (await modal.count()) {
    note("처리 " + action, msg || "창이 닫히지 않음");
    await modal.getByRole("button", { name: "취소", exact: true }).first().click();
    return null;
  }
  const h1 = await page.locator(".work h1").innerText();
  seen("처리 " + action + " → " + h1);
  return h1.split(" · ")[1];
}
async function flow() {
  const by = Object.fromEntries(templates().map((r) => [r.id, r]));
  const login = async (id) => {
    as(id);
    return (await session(by[id])).page;
  };
  const ops = await login("logistics");
  const w = await login("warehouse");
  const cs = await login("cs");
  const a = await login("brand-a");
  const bill = await login("billing");
  const buy = await login("purchasing");
  const admin = await login("superadmin");
  // 입고: 브랜드 신청 화면 → 일정 승인 → 검수 → 적치 → 마감
  as("brand-a");
  await a.goto("/brand/inbound/new");
  await a.locator("form").first().waitFor();
  await a.locator("label", { hasText: "수량" }).first().locator("input").fill("48");
  await a.getByRole("button", { name: "입고 신청 제출" }).click();
  await a.waitForURL(/menu=/);
  const inbound = {
    id: new URL(a.url()).searchParams.get("id"),
    expected: 48,
  };
  assert.ok(inbound.id, "브랜드 입고 신청 화면 제출");
  seen("처리 입고 신청 → " + inbound.id);
  as("logistics");
  await act(ops, "/operations", inbound.id, "일정 승인", { worker: "warehouse" });
  as("warehouse");
  await act(w, "/warehouse", inbound.id, "입고 검수", {
    scan: "CR-050",
    cartons: 0,
    singles: inbound.expected,
  });
  await act(w, "/warehouse", inbound.id, "적치", { scan: "CR-050", to: "A-03-02" });
  as("logistics");
  await act(ops, "/operations", inbound.id, "입고 마감");
  as("brand-a");
  await act(a, "/brand", inbound.id, "결과 확인");
  // 출고: 주문 수집 → 피킹 → 포장 → 인계 → 배송 변경
  as("logistics");
  const order = await create(ops, "/operations", "주문 수집", {
    item: "A1",
    external: "WALK-" + Date.now(),
    qty: 2,
    address: "서울 시연로 1",
    paid: "확인",
  });
  as("warehouse");
  await act(w, "/warehouse", order, "피킹", { scan: "CR-050", basket: "07" });
  const tracking = "WALK-T-" + Date.now();
  await act(w, "/warehouse", order, "포장", { scan: "CR-050", tracking });
  // 인계는 상자 운송장을 다시 스캔해 대조한다
  await act(w, "/warehouse", order, "인계", { tracking });
  // 상담·재발송
  as("cs");
  const issue = await create(cs, "/cs", "상담 생성", {
    item: "A1",
    parent: "O-081",
    title: "상품 누락",
    qty: 1,
  });
  await act(cs, "/cs", issue, "재발송", { qty: 1 });
  await act(cs, "/cs", issue, "상담 처리", { status: "고객 안내", note: "재발송 안내" });
  // 브랜드 요청 회신과 잘못된 조정의 반려
  as("brand-a");
  const ask = await create(a, "/brand", "직원 요청", { item: "A1", note: "출고 일정 확인" });
  as("logistics");
  await act(ops, "/operations", ask, "요청 처리", { note: "오늘 출고 예정입니다" });
  const adjust = await create(ops, "/operations", "조정 요청", { item: "A1", from: "A-03-02", lot: "L01", type: "감소", qty: 1, note: "시험" });
  await act(ops, "/operations", adjust, "승인 반려", { note: "수량 재확인" });
  // 매입·정산·관리자
  as("purchasing");
  const po = await create(buy, "/purchasing", "발주 기안", { item: "C1", qty: 24, supplier: "시연 공급처", price: 1000, date: "2026-12-20" });
  await act(buy, "/purchasing", po, "발주 승인", { note: "승인" });
  as("billing");
  await create(bill, "/billing", "가마감", { item: "A1" });
  as("superadmin");
  await create(admin, "/admin", "연동 시험", { item: "A1", provider: "택배", operation: "송장 등록", mode: "오류" });
  as("logistics");
  await create(ops, "/operations", "센터 이송", { item: "A1", from: "A-03-02", lot: "L01", qty: 5, center: "2센터" });
  for (const p of [ops, w, cs, a, bill, buy, admin]) await p.context().close();
}
try {
  // 첫 역할은 혼자 열어 화면을 준비시키고, 나머지는 세 역할씩 동시에 점검한다
  const [first, ...rest] = templates();
  const visit = (r) =>
    current.run({ role: r.id }, async () => {
      const at = Date.now();
      try {
        await explore(r);
      } catch (e) {
        note("중단", e.message);
      }
      console.log("역할", r.id, Math.round((Date.now() - at) / 1000) + "초");
    });
  if (only !== "flow") await visit(first);
  if (only !== "flow") await Promise.all(
    [0, 1, 2].map(async () => {
      while (rest.length) await visit(rest.shift());
    }),
  );
  if (only === "explore") console.log("화면 열기만 확인");
  else if (isolated) {
    console.log("업무 흐름");
    await current.run({ role: "" }, flow);
  } else console.log("미리보기 서버 · 저장하는 업무 흐름 생략");
} catch (e) {
  note("중단", e.message);
} finally {
  await browser.close();
  mkdirSync("artifacts/qa", { recursive: true });
  writeFileSync(
    "artifacts/qa/walkthrough" + args.map((x) => "-" + x).join("") + ".json",
    JSON.stringify({ visited, problems }, null, 1),
  );
  console.log("확인", visited.length, "곳 · 문제", problems.length, "건");
  if (problems.length) process.exitCode = 1;
}
