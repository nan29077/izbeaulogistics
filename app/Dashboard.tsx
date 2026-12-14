import { useState } from "react";
import { balances, documentGroups, recentRows } from "../lib/overview.mjs";

const captions = [
  ["계정과 물류 운영 현황을 확인하세요.", "확인할 업무"],
  ["입고 일정과 주문별 출고 진행 상황입니다.", "오늘의 작업"],
  ["배정받은 주문과 배송 상자를 확인하세요.", "다음 작업"],
  ["처리 기한이 가까운 문의부터 확인하세요.", "담당 업무"],
  ["보충이 필요한 상품과 입고 차이를 확인하세요.", "발주와 입고 내역"],
  ["계약별 정산 진행 상황과 누적 금액입니다.", "최근 정산 내역"],
];

const paths = {
  store:
    "M3 10 5 4h14l2 6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 14v6h14v-6M10 20v-4h4v4",
  user: "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 20a8 6 0 0 1 16 0M18 10l2 2 3-4",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  alert: "M12 8v5m0 3v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  box: "m12 3 9 5v9l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v9M7.5 5.5l9 5",
  check: "M4 12l5 5L20 6",
  truck:
    "M2 6h12v11H8m-4 0H2V6m12 3h4l4 5v3h-2m-4 0h-2M8 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  clock: "M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  note: "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3",
  chat: "M4 4h16v13H9l-5 4zM8 9h8m-8 4h4",
};
const icons = [
  ["store", "user", "mail", "alert"],
  ["box", "note", "truck", "alert"],
  ["note", "check", "box", "clock"],
  ["chat", "note", "mail", "clock"],
  ["note", "clock", "alert", "box"],
  ["note", "check", "clock", "chat"],
];
const number = (value: number) => value.toLocaleString("ko-KR");
const colors = ["#2776dc", "#8b76d6", "#16a59c", "#eb749b"];

function Overview({ data, open }) {
  const [second, switchPanel] = useState(false);
  const { heading, groups } = documentGroups(data);
  const bars = balances(data, groups);
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  const max = Math.max(1, bars.total, ...bars.lines.map(([, n]) => n));
  let end = 0;
  const segments = groups.map((g, i) => {
    const start = end;
    end += (g.list.length * 100) / (total || 1);
    return colors[i] + " " + start + "% " + end + "%";
  });
  return (
    <div className="overview" data-second={second}>
      <div className="chartSwitch" role="group" aria-label="현황 선택">
        {[heading, bars.heading].map((label, i) => (
          <button
            key={label}
            aria-pressed={second === Boolean(i)}
            onClick={() => switchPanel(Boolean(i))}
          >
            {label.replace(/ 현황$/, "")}
          </button>
        ))}
      </div>
      <section className="panel stages" aria-label={heading}>
        <h2>{heading}</h2>
        <div className="stageBody">
          <div
            className="ring"
            style={{
              background: total
                ? "conic-gradient(" + segments.join(",") + ")"
                : "var(--line)",
            }}
          >
            <div>
              <span>전체</span>
              <strong>{number(total)}건</strong>
            </div>
          </div>
          <div className="stageList">
            {groups.map(({ label, list }, i) => (
              <button
                key={label}
                disabled={!list.length}
                onClick={() => open("처리 현황", String(i))}
              >
                <i style={{ background: colors[i] }} />
                {label}
                <strong>{number(list.length)}건</strong>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="panel balances" aria-label={bars.heading}>
        <div className="between">
          <h2>{bars.heading}</h2>
          <strong>
            총 {number(bars.total)}
            {bars.unit}
          </strong>
        </div>
        <div className="balanceList">
          {bars.lines.map(([label, n], i) => (
            <div key={label}>
              <span>{label}</span>
              <i>
                <i
                  style={{
                    background: colors[i],
                    width: (n / max) * 100 + "%",
                  }}
                />
              </i>
              <strong>
                {number(n)}
                {bars.unit}
              </strong>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function Dashboard({ data, open }) {
  const { me, items, kpis, rows, clock } = data;
  const [recent, setRecent] = useState(false);
  const [sub, heading] = me.partner
    ? [
        items.length
          ? "상품 " + number(items.length) + "종의 입출고 및 재고 현황입니다."
          : "등록된 상품이 없습니다",
        me.viewer ? "처리 현황" : "확인할 업무",
      ]
    : captions[me.screen - 3];
  const time = new Date(Date.parse(clock) + 32400000)
    .toISOString()
    .slice(11, 16);
  const symbols = icons[me.screen - 3] || ["box", "truck", "store", "check"];
  const tasks = recent ? recentRows(data) : rows;
  return (
    <div className="dashboard">
      <div className="between dashHeading">
        <div>
          <h1>{me.menu[0]}</h1>
          <p>{sub}</p>
        </div>
        {me.admin ? (
          <a className="btn" href="/admin/accounts/new">
            ＋ 계정 등록
          </a>
        ) : me.partner && !me.viewer && me.rights.includes("등록") ? (
          <a className="btn" href="/brand/inbound/new">
            ＋ 입고 신청
          </a>
        ) : (
          <small>{me.viewer ? "조회 전용" : data.day}</small>
        )}
      </div>
      <section className="kpis" aria-label="주요 지표">
        {kpis.map((k, i) => (
          <button key={k.label} onClick={() => open("지표", String(i))}>
            <span>
              {k.label}
              <strong>{k.value}</strong>
            </span>
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={paths[symbols[i]]} />
            </svg>
          </button>
        ))}
      </section>
      <Overview data={data} open={open} />
      <div className="between rowHeading">
        <div role="group" aria-label="업무 목록 선택">
          {[heading, "최근 등록"].map((label, i) => (
            <button
              key={label}
              aria-pressed={recent === Boolean(i)}
              onClick={() => setRecent(Boolean(i))}
            >
              {label}
            </button>
          ))}
        </div>
        <small>{time} 기준</small>
      </div>
      <section
        className="panel rows"
        aria-label={recent ? "최근 등록" : heading}
      >
        {tasks.map(([label, title, status, due, id], i) => (
          <button key={i} onClick={() => open("상세", id)}>
            <strong>{label}</strong>
            <span title={title}>{title}</span>
            <b>{status}</b>
            <span>{due}</span>
          </button>
        ))}
        {!tasks.length && (
          <p>
            {recent ? "등록된 문서가 없습니다." : "처리할 업무가 없습니다."}
          </p>
        )}
      </section>
    </div>
  );
}
