// 왼쪽 메뉴 이름에 맞는 선 아이콘. 메뉴 이름의 낱말로 고르고 없으면 격자 아이콘을 쓴다.
const paths: Record<string, string> = {
  grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  users:
    "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c2 .7 3.2 2.5 3.6 5.2",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
  inbox: "M4 13l2.5-8h11L20 13v6H4zM4 13h4.5l1 2h5l1-2H20M12 4v6M9.5 7.5 12 10l2.5-2.5",
  box: "M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9",
  map: "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14",
  move: "M5 9l-3 3 3 3M19 9l3 3-3 3M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M12 2v20",
  cart: "M9 20.5a1.3 1.3 0 1 0 0-.01M18 20.5a1.3 1.3 0 1 0 0-.01M2.5 3.5h3l2.4 11h11l2-7.5H6.6",
  pack: "M4 8h16v12H4zM3 4h18v4H3zM10 12h4",
  truck:
    "M2 6h11v10H2zM13 9h4.5l3.5 3.5V16h-8M6.5 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 19.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  undo: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
  chat: "M4 5h16v11H9l-5 4z",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0",
  list: "M8 4h8v3H8zM6 5.5H5V21h14V5.5h-1M9 12h6M9 16h6",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2.5v3M12 18.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M2.5 12h3M18.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1",
  check: "M4 4h16v16H4zM8 12l3 3 5-6",
  user: "M12 12.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20c1-3.6 3.8-5.5 7-5.5s6 1.9 7 5.5",
  home: "M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5h4v5",
  logout: "M9 4H5v16h4M16 8l4 4-4 4M20 12H10",
};
const rules: [RegExp, string][] = [
  [/내 작업/, "check"],
  [/내 설정/, "user"],
  [/메인/, "home"],
  [/로그아웃/, "logout"],
  [/시스템/, "gear"],
  [/알림|승인/, "bell"],
  [/CS|상담|회신|이의/, "chat"],
  [/반품|회수|취소|교환|재발송/, "undo"],
  [/입고/, "inbox"],
  [/발주|매입|공급처|보충/, "cart"],
  [/정산|손익|물류비|명세|운임|보고서|요율/, "receipt"],
  [/배치/, "map"],
  [/적치|이동/, "move"],
  [/피킹/, "cart"],
  [/포장/, "pack"],
  [/인계|출고|배송|추적/, "truck"],
  [/주문/, "list"],
  [/계정|작업자/, "users"],
  [/화주|계약/, "file"],
  [/재고|실사/, "box"],
];
export function NavIcon({ name }: { name: string }) {
  const key = rules.find(([r]) => r.test(name))?.[1] || "grid";
  return (
    <svg
      className="navIcon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[key]} />
    </svg>
  );
}
