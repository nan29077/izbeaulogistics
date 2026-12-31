import {
  stock,
  siteAvailable,
  check,
  qty,
  required,
  record,
  move,
  reserve,
  uid,
  now,
  day,
  enqueue,
  sum,
  closed,
  agentFor,
} from "./core.mjs";
import { visible, pickingLeft } from "./permissions.mjs";
import { reachable, centerOf } from "./sites.mjs";
import { accrueStorage } from "./billing.mjs";
export function assemble(s, u, product, v, order) {
  const entries = required(v.parts)
    .split(",")
    .map((x) => {
      const [code, num] = x.trim().split("*");
      const part = s.items.find(
        (p) =>
          p.brand === product.brand &&
          p.owner === product.owner &&
          p.sku === code,
      );
      check(
        part && part.id !== product.id && visible(u, part),
        "구성 상품과 소유자를 확인하세요",
      );
      return { part, count: qty(num) * qty(v.qty) };
    });
  check(
    new Set(entries.map((e) => e.part.id)).size === entries.length,
    "중복 구성품",
  );
  const center = v.method === "선조립" ? centerOf(s, v.to) : product.warehouse;
  if (v.method === "선조립")
    check(
      center &&
        s.locations.includes(v.to) &&
        reachable(u, s, v.to) &&
        (
          s.brands.find((b) => b.id === product.brand)?.centers || ["1센터"]
        ).includes(center),
      "조립 선반과 센터를 확인하세요",
    );
  const bundle = record(s, "세트", product, {
    center,
    parts: v.parts,
    qty: +v.qty,
    state: v.method,
    children: [],
  });
  // 세트의 소비기한은 들어간 구성품 중 가장 빠른 날짜다
  let expiry = "";
  for (const { part, count } of entries) {
    const st = stock(s, part);
    check(st.available >= count, "구성품 부족 · " + part.sku);
    if (v.method === "주문 조립") {
      const child = order(
        s,
        u,
        part,
        {
          external: bundle.id,
          line: part.sku,
          channel: "세트",
          qty: count,
          address: required(v.address),
        },
        bundle.id,
      );
      check(!child.hold, "구성품 예약 불가 · " + part.sku);
      bundle.children.push(child.id);
    } else {
      check(
        siteAvailable(s, part, center) >= count,
        "해당 센터 구성품 부족 · " + part.sku,
      );
      let left = count;
      for (const cell of st.cells.filter(
        (x) => !x.hold && x.center === center && reachable(u, s, x.location),
      )) {
        const take = Math.min(left, cell.qty);
        move(
          s,
          u,
          { ...bundle, item: part.id },
          "조립 사용",
          take,
          cell.location,
          "",
          cell.lot,
        );
        if (cell.expiry && (!expiry || cell.expiry < expiry))
          expiry = cell.expiry;
        left -= take;
        if (!left) break;
      }
      check(!left, "실물 위치 부족");
    }
  }
  if (v.method === "선조립") {
    move(s, u, bundle, "조립 완료", +v.qty, "", v.to, bundle.id, expiry);
  } else check(v.method === "주문 조립");
  return bundle;
}
export function report(data, start = "", end = day()) {
  const inRange = (at) => {
    const date = new Date(Date.parse(at) + 32400000).toISOString().slice(0, 10);
    return date >= start && date <= end;
  };
  return data.items.map((p) => {
    const relevant = data.docs.filter((d) => d.item === p.id);
    const docs = relevant.filter((d) => inRange(d.at));
    const movements = data.moves.filter(
      (m) => m.item === p.id && inRange(m.at),
    );
    const cases = docs.filter((d) => d.kind === "상담");
    const out = movements.filter((m) => m.reason === "인계");
    const sales = out.filter(
      (m) =>
        !/샘플|협찬/.test(relevant.find((d) => d.id === m.doc)?.channel || ""),
    );
    const fees = docs.filter((d) => d.kind === "비용");
    const dispatched = out.map((x) => x.doc);
    const boxes = data.boxes.filter(
      (b) =>
        (dispatched.includes(b.doc) ||
          b.docs?.some((id) => dispatched.includes(id))) &&
        b.state === "인계 완료" &&
        inRange(b.shipped || b.at),
    );
    const last =
      data.moves.filter((m) => m.item === p.id && m.reason === "인계").at(-1)
        ?.at || p.cells[0]?.at;
    const idle = last
      ? Math.max(0, Math.floor((Date.now() - Date.parse(last)) / 86400000))
      : null;
    const soon = sum(
      p.cells.filter(
        (x) =>
          x.expiry >= day() &&
          Date.parse(x.expiry) - Date.parse(day()) <= 30 * 86400000,
      ),
      "qty",
    );
    const byChannel = {};
    for (const m of out) {
      const d = relevant.find((x) => x.id === m.doc);
      const name =
        [d?.channel, d?.seller, d?.broadcast].filter(Boolean).join(" / ") ||
        "기타";
      if (!Object.hasOwn(byChannel, name))
        Object.defineProperty(byChannel, name, {
          value: 0,
          enumerable: true,
          writable: true,
        });
      byChannel[name] += m.qty;
    }
    const info = {
      sku: p.sku,
      name: p.name,
      owner: p.owner,
      received:
        sum(
          movements.filter((m) => m.reason === "입고"),
          "qty",
        ) -
        sum(
          movements.filter((m) => m.reason === "검수 취소"),
          "qty",
        ),
      sales: sum(sales, "qty"),
      samples: sum(out, "qty") - sum(sales, "qty"),
      handed: sum(out, "qty"),
      returns: sum(
        movements.filter((m) => m.reason === "반품"),
        "qty",
      ),
      onHand: p.onHand,
      available: p.available,
      shortage: p.shortage,
      orders: docs.filter((x) => x.kind === "주문").length,
      boxCount: boxes.length,
      delay: boxes.filter((x) =>
        ["미집하", "지연", "분실", "반송"].includes(x.delivery),
      ).length,
      claims: cases.length,
      missing: cases.filter((x) => x.title?.includes("누락")).length,
      open: cases.filter((x) => x.state !== "종결").length,
      soon,
      idle,
      byChannel,
    };
    if (data.me.admin || data.me.template === "billing") {
      info.revenue = sum(fees, "total");
      info.cost = sum(fees, "cost");
      info.margin = info.revenue - info.cost;
    }
    return info;
  });
}
export function maintain(s) {
  const time = Date.now();
  accrueStorage(s);
  s.sessions = s.sessions.filter((x) => x.until > time);
  for (const u of s.users) {
    if (u.disabled) continue;
    if (
      (u.until && u.until < day()) ||
      u.grants.every((g) =>
        s.brands.some((b) => b.id === g.brand && b.end && b.end < day()),
      )
    ) {
      u.disabled = true;
      s.sessions = s.sessions.filter((x) => x.id !== u.id);
      s.challenges = s.challenges.filter((x) => x.id !== u.id);
      for (const d of [...s.docs, ...s.tasks])
        for (const key of ["agent", "worker"])
          if (d[key] === u.id && !closed(d)) {
            d[key] =
              (key === "agent" && agentFor(s, d.brand)) || "superadmin";
            (d.history ??= []).push({
              action: "만료 이관",
              at: now(),
              by: "시스템",
            });
          }
    }
  }
  for (const d of s.docs) {
    if (
      d.kind === "방송" &&
      d.state === "진행 중" &&
      d.releaseAt &&
      Date.parse(d.releaseAt) <= time &&
      d.checked
    ) {
      reserve(s, { id: "시스템" }, d, -d.remaining, true);
      d.state = "종료";
      d.history.push({ action: "방송 종료", at: now(), by: "시스템" });
    }
    if (
      d.due &&
      Date.parse(d.due) < time &&
      d.state !== "종결" &&
      !d.reminded
    ) {
      d.reminded = true;
      s.notices.unshift({
        id: uid("N"),
        doc: d.id,
        action: "기한 초과",
        at: now(),
        read: [],
      });
      enqueue(s, d, "기한 알림");
    }
  }
}
// 마감 시각까지 출고할 예약 주문을 모아 선반 순서대로 도는 일괄 피킹 동선을 만든다.
// 선기한·선입 순서로 위치를 배정하고, 같은 위치·LOT에서 꺼낼 주문을 한 번에 묶는다.
const natural = (a, b) =>
  a.localeCompare(b, "ko", { numeric: true, sensitivity: "base" });
export function wave(s, u, docs, until = "") {
  // 일부만 꺼냈거나 나눠 보낸 주문도 남은 수량을 다시 동선에 넣는다
  const left = (d) =>
    pickingLeft(
      d,
      s.boxes.filter((b) => b.doc === d.id),
    );
  const orders = docs
    .filter(
      (d) =>
        d.kind === "주문" &&
        ["예약", "피킹 중", "포장 완료", "부분 인계"].includes(d.state) &&
        left(d) > 0 &&
        (!until || !d.deadline || d.deadline <= until),
    )
    .sort(
      (a, b) =>
        (a.deadline || "9999").localeCompare(b.deadline || "9999") ||
        a.at.localeCompare(b.at),
    );
  const used = new Map(),
    stops = new Map(),
    short = [];
  orders.forEach((o, i) => {
    const basket = String(i + 1).padStart(2, "0");
    const p = s.items.find((x) => x.id === o.item);
    let rest = left(o);
    for (const c of stock(s, p).cells) {
      if (!rest) break;
      if (
        c.hold ||
        !c.center ||
        c.center !== (o.center || "1센터") ||
        !reachable(u, s, c.location)
      )
        continue;
      const key = p.id + "|" + c.location + "|" + c.lot;
      const free = c.qty - (used.get(key) || 0);
      if (free <= 0) continue;
      const take = Math.min(free, rest);
      used.set(key, (used.get(key) || 0) + take);
      rest -= take;
      if (!stops.has(key))
        stops.set(key, {
          location: c.location,
          zone: c.location.split("-")[0],
          sku: p.sku,
          name: p.name,
          lot: c.lot,
          expiry: c.expiry,
          qty: 0,
          orders: [],
        });
      const stop = stops.get(key);
      stop.qty += take;
      stop.orders.push({ id: o.id, qty: take, basket });
    }
    if (rest) short.push({ id: o.id, qty: rest });
  });
  const route = [...stops.values()].sort(
    (a, b) => natural(a.location, b.location) || natural(a.sku, b.sku),
  );
  return {
    orders: orders.length,
    units: sum(route, "qty"),
    baskets: orders.map((o, i) => ({
      id: o.id,
      basket: String(i + 1).padStart(2, "0"),
      qty: left(o),
    })),
    route,
    short,
  };
}
