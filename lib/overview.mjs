// 조회 응답에 있는 권한별 문서만 사용한다. 각 문서는 하나의 단계에만 포함된다.
const orders = [
  "주문 처리 현황",
  "주문",
  [
    ["예약·피킹", ["예약", "피킹 중"]],
    ["인계 준비", ["포장 완료", "부분 인계"]],
    ["인계 완료", ["인계 완료"]],
    ["보류·기타"],
  ],
];
const stages = {
  cs: [
    "상담 처리 현황",
    "상담",
    [
      ["접수·확인", ["접수", "확인 중", "창고 확인 중"]],
      ["회수·교환", ["회수 중", "교환 진행", "재발송 준비"]],
      ["처리 완료", ["종결", "완료"]],
      ["승인·기타"],
    ],
  ],
  purchasing: [
    "입고 처리 현황",
    "입고",
    [
      ["신청·운송", ["신청 제출", "일정 제안", "일정 확정", "발송"]],
      [
        "검수·적치",
        ["검수 대기", "검수 완료", "부분 적치", "적치 완료", "결과 확인"],
      ],
      ["종결", ["종결"]],
      ["그 외 상태"],
    ],
  ],
  billing: [
    "정산 진행 현황",
    "정산",
    [
      ["가마감·검토", ["가마감", "검토 완료"]],
      ["명세서 발행", ["명세서 발행"]],
      ["확인·마감", ["브랜드 확인", "마감"]],
      ["이의·기타"],
    ],
  ],
};

export function documentGroups({ me, docs }) {
  const [heading, kind, steps] = stages[me.template] || orders;
  const groups = steps.map(([label]) => ({ label, list: [] }));
  for (const doc of docs) {
    if (doc.kind !== kind) continue;
    const index = steps.findIndex(
      ([, states]) => !states || states.includes(doc.state),
    );
    groups[index].list.push(doc);
  }
  return { heading, kind, groups };
}

export function balances(data, groups) {
  const { me, items, boxes } = data;
  if (me.template === "billing") {
    const lines = groups.map(({ label, list }) => [
      label,
      list.reduce((n, d) => n + (d.amount?.total ?? 0), 0),
    ]);
    return {
      heading: "누적 정산 금액",
      total: lines.reduce((n, line) => n + line[1], 0),
      unit: "원",
      lines,
    };
  }
  if (["cs", "warehouse"].includes(me.template)) {
    const count = (fn) => boxes.filter(fn).length;
    const packed = count((b) => b.state === "포장 완료");
    const delivered = count(
      (b) => b.state === "인계 완료" && b.delivery === "배송 완료",
    );
    const transit = count(
      (b) => b.state === "인계 완료" && b.delivery !== "배송 완료",
    );
    return {
      heading: "배송 상자 현황",
      total: boxes.length,
      unit: "상자",
      lines: [
        ["인계 대기", packed],
        ["인계 후 미완료", transit],
        ["배송 완료", delivered],
        ["그 외 상태", boxes.length - packed - transit - delivered],
      ],
    };
  }
  const sum = (key) => items.reduce((n, p) => n + p[key], 0);
  return {
    heading: "창고 보유 재고",
    total: sum("onHand"),
    unit: "개",
    lines: [
      ["판매 가능", sum("available")],
      ["주문·행사 예약", sum("reserved") + sum("live")],
      ["안전 재고", sum("safety")],
      ["보류 재고", sum("held")],
    ],
  };
}

export function recentRows({ docs, items }) {
  return [...docs]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 3)
    .map((d) => {
      const date = new Date(Date.parse(d.at) + 9 * 3600000).toISOString();
      const title =
        d.title ||
        d.external ||
        items.find((p) => p.id === d.item)?.name ||
        d.kind;
      return [
        d.kind,
        d.id + "  /  " + title,
        d.state,
        date.slice(5, 10).replace("-", "/") + " " + date.slice(11, 16),
        d.id,
      ];
    });
}
