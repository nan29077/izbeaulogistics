import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const json = (file) => JSON.parse(read("kit/" + file + ".json"));
const screens = json("design/screens");
const chapters = read("kit/PLAN_V4.md").split(/^## /m).slice(1);
const rows = [];
const refs = [
  "core service",
  "Client",
  "Client auth",
  "Forms auth",
  "Forms auth",
  "Client Dashboard dashboard.css Work service dashboard overview",
  "Forms auth",
  "layout",
  "permissions auth",
  "Client permissions",
  "Forms operations",
  "Work service",
  "Work operations",
  "Work operations",
  "Work core",
  "Work operations",
  "Work operations",
  "Work operations",
  "Work operations",
  "Work operations",
  "Work advanced",
  "Tools Work",
  "Work Tools advanced",
  "Work core advanced",
  "Work service",
  "db service",
  "db seed",
  "advanced operations",
  "operations",
  "service",
  "auth",
  "operations",
];
const component = (x) =>
  x === "dashboard.css"
    ? "app/" + x
    : ["Client", "Work", "Tools", "Forms", "layout", "Dashboard"].includes(x)
      ? "app/" + x + ".tsx"
      : "lib/" + x + ".mjs";
for (const [i, chapter] of chapters.entries()) {
  const [name, ...body] = chapter.split("\n");
  const id = "P" + name.slice(0, 2);
  const file = refs[i].split(" ").map(component).join(", ");
  const test =
    i === 31
      ? "handoff"
      : i < 10
        ? "browser"
        : i >= 22 && i <= 24
          ? "advanced.test"
          : "domain.test";
  const additional = {
    P06: ["dashboard.test"],
    P09: ["centers.test"],
    P18: ["orders.test"],
    P19: ["orders.test"],
    P20: ["billing.test"],
    P21: ["billing.test"],
    P26: ["store.test"],
  };
  const testPath = [
    test === "handoff" ? "handoff.test" : test,
    ...(additional[id] || []),
  ].join(".mjs, tests/");
  const rules = body
    .map((x) => x.replace(/^>\s*/, "").trim())
    .filter(
      (x) =>
        x.length >= 10 &&
        !x.startsWith("###") &&
        !x.startsWith("**참고 자료") &&
        !/^\|[\s|:-]+$/.test(x),
    );
  rows.push(
    "## " +
      id +
      " · " +
      name.slice(4) +
      "\n\n" +
      file +
      " · tests/" +
      testPath +
      ".mjs · " +
      (i === 31
        ? "통합 시험 통과"
        : i === 12
          ? "비교 자료, 연동 범위는 별도 검토"
          : "세부 검수는 QA 및 PROGRESS 참조") +
      "\n",
  );
  rules.forEach((r, j) =>
    rows.push(
      "- " +
        id +
        "-" +
        String(j + 1).padStart(2, "0") +
        "　" +
        r.replace(/\|/g, " ").replace(/\s+/g, " ").trim(),
    ),
  );
  rows.push("");
}
const cases = [...json("checks/acceptance"), ...json("checks/izbeau")];
const qa = read("docs/QA.md");
for (const c of cases) if (!qa.includes("|" + c.id + "|")) throw Error(c.id);
writeFileSync(
  "docs/REQUIREMENTS.md",
  [
    "# V4.1 요구사항 추적",
    "",
    "원본 계획 문단과 표의 행을 개별로 식별합니다. 장별 파일은 관련 구현과 대표 검수의 위치입니다. 목록에 있는 모든 세부 기능이 통과했다는 뜻은 아닙니다. [검수별 결과](QA.md)와 [미완료 범위](PROGRESS.md)를 함께 확인하세요. 공통 요청은 app/api/route.ts, 접근과 영속성은 lib/service.mjs 및 lib/db.mjs에서 처리합니다.",
    "",
    "## 화면과 경로",
    "",
    ...screens.map(
      (x) =>
        "- UI-" +
        String(x.page).padStart(2, "0") +
        " " +
        x.url +
        " · " +
        x.png +
        " · " +
        (x.page <= 11 || x.page === 15 ? "app/Client.tsx" : "app/Forms.tsx") +
        " · tests/browser.mjs",
    ),
    "",
    "## 검수 40건",
    "",
    ...cases.map(
      (c) =>
        "- " +
        c.id +
        " " +
        c.case +
        " — " +
        c.expect +
        " **" +
        qa.split("|" + c.id + "|")[1].split("|")[0] +
        "**",
    ),
    "",
    ...rows,
  ].join("\n"),
);
