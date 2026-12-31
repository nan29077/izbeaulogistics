// 작업별 자동 요율. 요율은 적용일 기준 이력으로 보관하고, 작업일의 요율로 청구한다.
// 마감된 달의 작업이나 소급 차액은 다음 열린 달의 정정 항목으로 넘긴다.
import { record, now, day, sum, check, qty as amount, stock } from "./core.mjs";
export const rateKeys = {
  base: "기본 포장비(상자)",
  extra: "추가 피킹(개)",
  inboundRate: "입고 작업(개)",
  returnRate: "반품 검수(개)",
  storageRate: "보관(개·일)",
  materialRate: "포장 자재(상자)",
};
const zero = { inboundRate: 0, returnRate: 0, storageRate: 0, materialRate: 0 };
export function rates(brand) {
  return (
    brand.rates || [
      {
        date: "2000-01-01",
        base: brand.base ?? 900,
        extra: brand.extra ?? 100,
        ...zero,
      },
    ]
  );
}
export function rateAt(brand, date = day()) {
  const list = rates(brand)
    .filter((r) => r.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date));
  return { ...zero, ...(list.at(-1) || rates(brand)[0]) };
}
const nextMonth = (m) => {
  const [y, n] = m.split("-").map(Number);
  return n === 12 ? y + 1 + "-01" : y + "-" + String(n + 1).padStart(2, "0");
};
// 이미 가마감한 달이면 다음 열린 달로 넘긴다
export function openMonth(s, brand, owner, month) {
  while (
    s.docs.some(
      (x) =>
        x.kind === "정산" &&
        x.brand === brand &&
        x.owner === owner &&
        x.month === month,
    )
  )
    month = nextMonth(month);
  return month;
}
export function bill(s, p, title, parent, qty, key, fields = {}) {
  const brand = s.brands.find((b) => b.id === p.brand);
  const workDate = fields.workDate || day();
  const price = rateAt(brand, workDate)[key] || 0;
  if (!price || !qty) return null;
  const month = openMonth(s, p.brand, p.owner, workDate.slice(0, 7));
  return record(s, "비용", p, {
    title,
    parent,
    qty,
    price,
    total: fields.waive ? 0 : qty * price,
    cost: 0,
    auto: key,
    workDate,
    month,
    carried: month !== workDate.slice(0, 7) ? "마감 후 이월" : undefined,
    state: "청구 대기",
    ...fields,
  });
}
const dayOf = (at) => day(Date.parse(at));
const nextDay = (date) =>
  new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
const storageDocs = (s, brand, owner) =>
  s.docs.filter(
    (x) =>
      x.kind === "비용" &&
      x.auto === "storageRate" &&
      x.brand === brand &&
      x.owner === owner,
  );
// 하루치 보관료를 열린 달의 누적 문서에 더한다
function addStorage(s, brand, owner, date, units, price) {
  const month = openMonth(s, brand.id, owner, date.slice(0, 7));
  const id =
    "ST-" + brand.id + "-" + (owner === "위탁" ? "C" : "P") + "-" + month;
  const d =
    s.docs.find((x) => x.id === id) ||
    record(
      s,
      "비용",
      s.items.find((p) => p.brand === brand.id && p.owner === owner),
      {
        title: "보관료 · 일별 점유",
        parent: brand.id,
        qty: 0,
        price,
        total: 0,
        cost: 0,
        auto: "storageRate",
        month,
        days: [],
        state: "청구 대기",
      },
      id,
    );
  d.days.push({ date, units, price });
  d.days.sort((a, b) => a.date.localeCompare(b.date));
  d.qty += units;
  d.total += units * price;
  d.price = Math.round(d.total / d.qty);
  return d;
}
// 그날 이미 등록돼 있던 요율의 보관 단가. 보관료는 나중에 등록한 지난 요율로 소급하지 않는다
function storagePrice(s, brand, date) {
  const known = [];
  for (const rate of rates(brand)) {
    if (rate.date > date) continue;
    const saved = s.docs.filter(
      (x) => x.kind === "요율" && x.brand === brand.id && x.date === rate.date,
    );
    const then = saved
      .filter((x) => dayOf(x.at) <= date)
      .sort((a, b) => a.at.localeCompare(b.at));
    if (!saved.length) known.push(rate);
    else if (then.length) known.push(then.at(-1));
  }
  known.sort((a, b) => a.date.localeCompare(b.date));
  return known.at(-1)?.storageRate || 0;
}
// 앱이 꺼져 있던 날의 보관료를 그날 0시까지의 수불로 계산해 채운다.
// storageFilled 이전 날짜는 이미 확인했으므로 다시 보지 않는다.
function fillStorage(s, brand, today) {
  if (brand.storageFilled >= today) return;
  for (const owner of ["위탁", "자사"]) {
    const ids = new Set(
      s.items
        .filter((p) => p.brand === brand.id && p.owner === owner)
        .map((p) => p.id),
    );
    const change = {};
    for (const m of s.moves) {
      if (!ids.has(m.item)) continue;
      const date = dayOf(m.at);
      change[date] =
        (change[date] || 0) + (m.to ? m.qty : 0) - (m.from ? m.qty : 0);
    }
    const first = Object.keys(change).sort()[0];
    if (!first) continue;
    const billed = new Set(
      storageDocs(s, brand.id, owner).flatMap((d) =>
        d.days.map((x) => x.date),
      ),
    );
    const added = new Map();
    let units = 0;
    for (let date = first; date < today; date = nextDay(date)) {
      const price =
        units > 0 && !billed.has(date) && date >= (brand.storageFilled || "")
          ? storagePrice(s, brand, date)
          : 0;
      if (price) {
        const d = addStorage(s, brand, owner, date, units, price);
        const x = added.get(d) || { dates: [], total: 0 };
        x.dates.push(date);
        x.total += units * price;
        added.set(d, x);
      }
      units += change[date] || 0;
    }
    for (const [d, { dates, total }] of added)
      d.history.push({
        action: "보관료 보충",
        by: "시스템",
        at: now(),
        note:
          "앱이 꺼져 있던 " +
          (dates.length > 1 ? dates[0] + " ~ " + dates.at(-1) + " 중 " : dates[0] + " · ") +
          dates.length +
          "일 · " +
          total.toLocaleString("ko-KR") +
          "원",
      });
  }
  brand.storageFilled = today;
}
// 하루 한 번 화주·소유자별 보유 수량을 보관료로 누적한다
export function accrueStorage(s, today = day()) {
  for (const brand of s.brands) {
    fillStorage(s, brand, today);
    const price = rateAt(brand, today).storageRate;
    if (!price || brand.storageDay === today) continue;
    brand.storageDay = today;
    for (const owner of ["위탁", "자사"]) {
      const units = sum(
        s.items.filter((p) => p.brand === brand.id && p.owner === owner),
        (p) => stock(s, p).onHand,
      );
      if (units) addStorage(s, brand, owner, today, units, price);
    }
  }
}
// 과거 적용일 요율을 등록하면 자동 청구 금액을 다시 계산한다
export function retro(s, u, brand, from) {
  const changes = [];
  for (const d of s.docs.filter(
    (x) =>
      x.kind === "비용" &&
      x.brand === brand.id &&
      x.auto &&
      x.auto !== "storageRate" &&
      x.workDate >= from &&
      !x.correction,
  )) {
    const price = rateAt(brand, d.workDate)[d.auto] ?? d.price;
    const fresh =
      d.auto === "base"
        ? d.fee.count * price + d.fee.more * rateAt(brand, d.workDate).extra
        : d.qty * price;
    const total = d.waive ? 0 : fresh;
    const corrected = sum(
      s.docs.filter((x) => x.correction === d.id),
      "total",
    );
    const delta = total - d.total - corrected;
    if (!delta) continue;
    if (!d.invoice) {
      d.history.push({
        action: "소급 재계산",
        by: u.id,
        at: now(),
        note: d.total + " → " + total,
      });
      d.total = total;
      d.price = d.auto === "base" ? fresh : price;
      if (d.auto === "base") {
        d.fee.base = d.fee.count * price;
        d.fee.extra = fresh - d.fee.base;
        d.fee.total = fresh;
      }
      changes.push(d.id);
    } else {
      const month = openMonth(s, d.brand, d.owner, day().slice(0, 7));
      const fix = record(
        s,
        "비용",
        s.items.find((p) => p.id === d.item),
        {
          title: "소급 정정 · " + d.title,
          parent: d.id,
          qty: 1,
          price: delta,
          total: delta,
          cost: 0,
          month,
          correction: d.id,
          state: "청구 대기",
        },
      );
      changes.push(fix.id);
    }
  }
  return changes;
}
export function addRate(brand, v, today = day()) {
  const date = v.date;
  check(date && date <= today, "적용일은 오늘 이전이어야 합니다");
  const current = rateAt(brand, date);
  const next = { date };
  for (const k of Object.keys(rateKeys))
    next[k] = v[k] === undefined || v[k] === "" ? current[k] : amount(v[k], 0);
  brand.rates = rates(brand).filter((r) => r.date !== date);
  brand.rates.push(next);
  brand.rates.sort((a, b) => a.date.localeCompare(b.date));
  const latest = rateAt(brand, today);
  brand.base = latest.base;
  brand.extra = latest.extra;
  return next;
}
