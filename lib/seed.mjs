import { readFileSync } from "node:fs";
import { record, move, reserve, charge } from "./core.mjs";
import { upgrade } from "./sites.mjs";
const read = (f) => JSON.parse(readFileSync("kit/" + f));
export const templates = () => read("design/demo-accounts.json");
export function seed() {
  const roles = templates(),
    { brandA: a, brandB: b } = read("checks/fixtures.json");
  const users = roles.map(({ id, avatarId, displayName }, i) => ({
    id,
    email: id + "@demo.invalid",
    name: displayName,
    avatar: avatarId,
    initial: avatarId,
    active: true,
    demo: true,
    grants: [
      {
        template: id,
        brand: i < 6 ? "*" : i === 7 ? "B" : "A",
        rights: "조회 등록 변경 승인 내보내기",
        warehouse: "1센터",
      },
    ],
  }));
  for (let i = 1; i <= 31; i++)
    users.push({
      id: "staff-" + i,
      email: "staff" + i + "@demo.invalid",
      name: "시연 직원 " + i,
      active: i <= 28,
      initial: (i % 30) + 1,
      avatar: (i % 30) + 1,
      grants: [structuredClone(users[2].grants[0])],
    });
  // 2센터 작업자와 A구역 전담 작업자 시연 계정
  for (const u of users.filter((x) => /^staff-[1-3]$/.test(x.id)))
    u.grants[0].warehouse = "2센터";
  users.find((x) => x.id === "staff-4").grants[0].zones = ["A"];
  users[1].grants[0].limit = 500;
  const brands = Array.from({ length: 12 }, (_, i) => ({
    id: String.fromCharCode(65 + i),
    name: [a.brand, b.brand][i] || "시연 브랜드 " + (i + 1),
    org: i === 0 ? "A유통" : "계약사 " + (i + 1),
    billing: i < 7 ? "검토 완료" : i < 10 ? "확인 중" : "이의 접수",
    contract: "물류대행 " + (i + 1) + "호",
    base: 900,
    extra: 100,
    // 라온뷰티 계약은 작업별 자동 요율 예시를 둔다
    rates: [
      {
        date: "2026-01-01",
        base: 900,
        extra: 100,
        inboundRate: i === 0 ? 30 : 0,
        returnRate: i === 0 ? 500 : 0,
        storageRate: i === 0 ? 1 : 0,
        materialRate: 0,
      },
    ],
  }));
  const s = {
    version: 1,
    users,
    brands,
    sessions: [],
    challenges: [],
    limits: [],
    items: [],
    moves: [],
    holds: [],
    docs: [],
    boxes: [],
    tasks: [],
    queue: [],
    locations: [
      "A-03-02",
      "B-02-01",
      "C-01-01",
      "D-01-01",
      "입고장",
      "인계 대기",
      "격리대",
      "반품대",
    ],
    files: [],
    notices: [],
    rates: [],
    inviteHours: 24,
  };
  const u = users[2];
  for (const [id, brand, owner, f, safety, quantity] of [
    ["A1", "A", "위탁", a, a.safety, 980],
    ["B1", "B", "위탁", b, b.exampleSafety, 500],
    ["C1", "A", "자사", a, 0, 30],
  ]) {
    const p = {
      id,
      brand,
      owner,
      sku: f.sku,
      name: f.item,
      safety,
      pack: 24,
      barcodes: [brand === "A" ? "0000050" : "0000022"],
      recall: [],
      weight: 0,
      warehouse: "1센터",
    };
    s.items.push(p);
    const d = record(
      s,
      "입고",
      p,
      {
        expected: id === "A1" ? 1000 : quantity,
        arrived: quantity,
        bad: id === "A1" ? 8 : 0,
        put: id === "A1" ? 972 : quantity,
        lot: "L01",
        state: id === "A1" ? "결과 확인" : "종결",
        worker: u.id,
      },
      "IN-" + id,
    );
    move(s, u, d, "입고", quantity, "", "입고장");
    if (d.bad) move(s, u, d, "파손", 8, "입고장", "격리대");
    move(s, u, d, "적치", d.put, "입고장", "A-03-02");
    if (id === "C1") continue;
    const order = (id, channel, q, box) => {
      const o = record(
        s,
        "주문",
        p,
        {
          channel,
          qty: q,
          state: "예약",
          worker: u.id,
          agent: "cs",
          recipient: "김*진 · 서울 마포구",
          picked: [],
          handed: 0,
        },
        id,
      );
      reserve(s, u, o, q);
      if (box) {
        move(s, u, o, "인계", q, "A-03-02", "");
        reserve(s, u, o, -q);
        o.state = "인계 완료";
        o.handed = q;
        s.boxes.push({
          id: box,
          doc: id,
          qty: q,
          lot: "L01",
          tracking: "00" + box,
          at: id === "O-081" ? a.case.handoverKST : d.at,
          state: "인계 완료",
          delivery: "배송 완료",
          prints: 1,
        });
      }
      return o;
    };
    if (id === "A1") {
      for (const args of [
        ["O-001", "자사몰", 190, "P-001"],
        ["O-080", "라이브", 93, "P-080"],
        ["O-081", "라이브 12회 · 민지", 2, "P-091"],
        ["O-034", "매장 납품", 30, "P-034"],
        ["O-035", "촬영 샘플", 5, "P-035"],
      ])
        order(...args);
      move(s, u, d, "이동", 212, "A-03-02", "B-02-01");
      order("O-083", "자사몰", 140);
      const o = order("O-082", "자사몰", 40);
      move(s, u, o, "포장", 40, "A-03-02", "인계 대기");
      o.state = "포장 완료";
      s.boxes.push({
        id: "P-082",
        doc: o.id,
        qty: 40,
        lot: "L01",
        tracking: "00082",
        state: "포장 완료",
        prints: 1,
      });
      record(
        s,
        "상담",
        p,
        {
          parent: "O-081",
          qty: 1,
          title: "상품 누락",
          state: "창고 확인 중",
          agent: "cs",
          due: "오늘 16시",
        },
        "CS-081",
      );
    } else {
      order("O-092", "자사몰", 180, "P-092");
      order("O-093", "자사몰", 40);
      record(s, "상담", p, {
        title: "사이즈 교환",
        parent: "O-092",
        qty: 1,
        state: "회수 중",
        agent: "cs",
      });
    }
  }
  const boxes = Array.from({ length: 100 }, (_, i) => ({
    id: "가상-" + (i + 1),
    qty: i < 60 ? 2 : 1,
  }));
  record(
    s,
    "정산",
    s.items[0],
    {
      title: "가상 계약 · 기본 포장비",
      lines: boxes,
      amount: charge(boxes),
      state: "명세서 발행",
    },
    "B-100",
  );
  for (const r of roles.slice(0, 6)) {
    const counts = r.sampleKpis.map((k) => parseInt(k.value));
    if (r.id === "warehouse") counts[0] = 0;
    if (r.id === "superadmin") counts.splice(0, 3, 0, 0, 0);
    if (r.id === "billing") continue;
    counts.forEach((n, i) => {
      for (let j = 1; j <= n; j++)
        s.tasks.push({
          id: r.id + "-" + i + "-" + j,
          worker: r.id,
          category: r.sampleKpis[i].label,
          title: r.sampleRows[j % 3][1],
          state: r.sampleKpis[i].label,
        });
    });
  }
  return upgrade(s);
}
