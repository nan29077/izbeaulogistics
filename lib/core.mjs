import { randomUUID } from "node:crypto";
import { centerOf } from "./sites.mjs";
export class Rule extends Error {}
export function check(ok, msg = "권한이 없거나 처리할 수 없는 상태입니다") {
  if (!ok) throw new Rule(msg);
}
export const uid = (p) => p + "-" + randomUUID().slice(0, 8).toUpperCase();
export const now = () => new Date().toISOString();
export const day = (time = Date.now()) =>
  new Date(time + 32400000).toISOString().slice(0, 10);
export function qty(v, min = 1) {
  const n = Number(v);
  check(
    Number.isSafeInteger(n) && n >= min && n <= 100000000,
    "수량과 금액은 범위 내 정수로 입력하세요",
  );
  return n;
}
export function required(s) {
  check(
    typeof s === "string" && s.trim() && s.length <= 500,
    "필수 항목을 확인하세요",
  );
  return s.trim();
}
export const sum = (list, key) =>
  list.reduce(
    (n, o) => n + (typeof key === "function" ? key(o) : o[key] || 0),
    0,
  );
export function item(s, id) {
  const p = s.items.find((x) => x.id === id);
  check(p, "미등록 상품 또는 소유자 미확정");
  return p;
}
export function record(s, kind, p, fields = {}, id = uid(kind)) {
  const d = {
    id,
    kind,
    item: p.id,
    brand: p.brand,
    owner: p.owner,
    at: now(),
    state: "대기",
    history: [],
    center: p.warehouse || "1센터",
    ...fields,
  };
  check(!s.docs.some((o) => o.id === id), "중복 문서");
  s.docs.unshift(d);
  return d;
}
// 해당 화주와 센터를 맡을 수 있는 첫 창고작업자
export const workerFor = (s, brand, center) =>
  s.users.find(
    (x) =>
      x.active &&
      !x.disabled &&
      (!x.until || x.until >= day()) &&
      x.grants.some(
        (g) =>
          g.template === "warehouse" &&
          (g.brand === "*" || g.brand === brand) &&
          (!g.warehouse || g.warehouse === "*" || g.warehouse === center),
      ),
  )?.id;
// 해당 화주를 맡을 수 있는 CS 담당자. 원문서 담당자가 아직 맡을 수 있으면 그대로 잇는다
export function agentFor(s, brand, preferred) {
  const list = s.users.filter(
    (x) =>
      x.active &&
      !x.disabled &&
      (!x.until || x.until >= day()) &&
      x.grants.some(
        (g) => g.template === "cs" && (g.brand === "*" || g.brand === brand),
      ),
  );
  return (list.find((x) => x.id === preferred) || list[0])?.id;
}
// 더 처리할 일이 없는 문서 상태. '검수 완료'·'포장 완료'처럼 다음 단계가 남은 상태는 포함하지 않는다
export const closedStates = [
  "종결",
  "인계 완료",
  "취소 완료",
  "판정 완료",
  "도착 완료",
  "매칭 완료",
  "승인 완료",
  "일치",
  "마감",
  "완료",
  "반려",
  "종료",
  "적용",
];
// 상담의 '반려'는 브랜드가 승인하지 않았다는 뜻이라 고객 안내가 남아 있다
export const closed = (d) =>
  closedStates.includes(d.state) && !(d.kind === "상담" && d.state === "반려");
export const blocked = ["격리대", "입고장", "반품대", "보류", "이송 중"];
// 센터 간 이동은 출발·도착 위치를 각각 귀속시켜 원본을 바꾸지 않고 계산한다.
// 이송 중인 실물은 도착 확인 전까지 출발 센터의 보류 수량이다.
export function centerLedger(s, center) {
  if (!center || center === "*") return s;
  const centers = new Map(s.docs.map((d) => [d.id, d.center || "1센터"]));
  const here = (doc) => (centers.get(doc) || "1센터") === center;
  const local = (location, doc) => {
    const site = centerOf(s, location);
    return (site ? site === center : here(doc)) ? location : "";
  };
  const moves = [];
  for (const m of s.moves) {
    const from = local(m.from, m.doc),
      to = local(m.to, m.doc);
    if (from || to) moves.push({ ...m, from, to });
  }
  return { ...s, moves, holds: s.holds.filter((h) => here(h.doc)) };
}
// 안전재고는 상품의 기본 센터부터 배분한다. 다른 센터에는 남은 보호 수량만 적용한다.
export function siteStock(s, p, center, ledger = centerLedger(s, center)) {
  if (ledger === s) return stock(s, p);
  let safety = p.safety;
  const home = p.warehouse || "1센터";
  for (const id of new Set([home, ...(s.centers || []).map((c) => c.id)])) {
    if (id === center || !safety) break;
    const other = stock(centerLedger(s, id), p);
    safety = Math.max(
      0,
      safety -
        Math.max(0, other.onHand - other.held - other.reserved - other.live),
    );
  }
  const local = stock(ledger, { ...p, safety });
  local.available = Math.min(local.available, stock(s, p).available);
  return local;
}
export const siteAvailable = (s, p, center) =>
  siteStock(s, p, center).available;
export function stock(s, p) {
  const events = s.moves.filter((m) => m.item === p.id),
    bins = [];
  for (const m of events) {
    for (const [location, sign] of [
      [m.from, -1],
      [m.to, 1],
    ]) {
      if (!location) continue;
      let b = bins.find((x) => x.location === location && x.lot === m.lot);
      if (!b) {
        b = {
          lot: m.lot,
          location,
          expiry: m.expiry,
          qty: 0,
          source: m.doc,
          at: m.at,
        };
        bins.push(b);
      }
      b.qty += sign * m.qty;
    }
  }
  const cells = bins
    .filter((b) => b.qty > 0)
    .map((b) => ({
      ...b,
      center: centerOf(s, b.location),
      hold:
        blocked.includes(b.location) ||
        p.recall.includes(b.lot) ||
        !!(b.expiry && b.expiry < day()),
    }))
    .sort(
      (a, b) =>
        (a.expiry || "9999").localeCompare(b.expiry || "9999") ||
        a.at.localeCompare(b.at),
    );
  const onHand = sum(cells, "qty"),
    held = sum(
      cells.filter((b) => b.hold),
      "qty",
    );
  const holds = s.holds.filter((h) => h.item === p.id);
  const reserved = sum(
      holds.filter((h) => !h.live),
      "qty",
    ),
    live = sum(
      holds.filter((h) => h.live),
      "qty",
    );
  const net = onHand - held - reserved - live - p.safety;
  return {
    ...p,
    cells,
    onHand,
    held,
    reserved,
    live,
    available: Math.max(0, net),
    shortage: Math.max(0, -net),
    received:
      sum(
        events.filter((m) => m.reason === "입고"),
        "qty",
      ) -
      sum(
        events.filter((m) => m.reason === "검수 취소"),
        "qty",
      ),
    handed: sum(
      events.filter((m) => m.reason === "인계"),
      "qty",
    ),
    returns: sum(
      events.filter((m) => m.reason === "반품"),
      "qty",
    ),
  };
}
export function move(s, u, d, reason, q, from, to, lot = "L01", expiry = "") {
  const p = item(s, d.item);
  qty(q);
  check(from !== to && lot, "이동 정보 오류");
  const cells = stock(s, p).cells;
  if (from) {
    const b = cells.find((b) => b.location === from && b.lot === lot);
    check(b && b.qty >= q, "해당 LOT의 위치 잔량 부족");
    expiry = b.expiry;
  }
  const prev = s.moves.find((m) => m.item === d.item && m.lot === lot);
  if (prev) {
    check(!expiry || prev.expiry === expiry, "같은 LOT의 기한이 다릅니다");
    expiry = prev.expiry;
  }
  s.moves.push({
    id: uid("M"),
    item: p.id,
    brand: p.brand,
    owner: p.owner,
    reason,
    qty: q,
    from,
    to,
    lot,
    expiry,
    actor: u.id,
    device: u.device || "PC",
    doc: d.id,
    at: now(),
    serial: d.serial || "",
  });
}
export function reserve(s, u, d, q, live = false) {
  const p = item(s, d.item);
  if (q > 0) check(stock(s, p).available >= q, "판매 가능 수량 부족");
  check(
    sum(
      s.holds.filter((h) => h.doc === d.id),
      "qty",
    ) +
      q >=
      0,
    "예약 잔량 오류",
  );
  if (q)
    s.holds.push({
      doc: d.id,
      item: p.id,
      qty: q,
      live,
      actor: u.id,
      at: now(),
    });
  d.remaining = (d.remaining || 0) + q;
}
export function forecast({
  daily,
  lead,
  review,
  safety,
  normal,
  reserved,
  scheduled,
  packSize,
  minimum = 0,
  event = 0,
}) {
  const target = daily * (lead + review) + safety + event,
    usable = normal - reserved + scheduled;
  return {
    target,
    usable,
    suggested:
      target <= usable
        ? 0
        : Math.ceil(Math.max(minimum, target - usable) / packSize) * packSize,
    urgent: normal - reserved < daily * lead,
    days: daily ? Math.floor((normal - reserved) / daily) : null,
  };
}
export const sets = (parts) =>
  Math.min(...parts.map(([n, k]) => Math.floor(n / qty(k))));
export function charge(boxes, base = 900, extra = 100, included = 1) {
  const more = sum(boxes, (b) => Math.max(0, b.qty - included));
  return {
    count: boxes.length,
    more,
    base: boxes.length * base,
    extra: more * extra,
    total: boxes.length * base + more * extra,
  };
}
export function enqueue(s, d, type, key = d.id) {
  const id = type + "-" + key;
  if (!s.queue.some((x) => x.id === id))
    s.queue.push({
      id,
      type,
      doc: d.id,
      at: now(),
      status: "대기",
      tries: 0,
      version: 0,
    });
}
export function deliver(job, mode = "정상", version = job.version + 1) {
  if (version <= job.version || job.status === "모의 완료") return;
  job.version = version;
  job.tries++;
  job.status =
    mode === "정상"
      ? "모의 완료"
      : mode === "불명"
        ? "결과 조회 필요"
        : job.tries >= 3
          ? "실패"
          : "재시도 대기";
  job.last = now();
}
