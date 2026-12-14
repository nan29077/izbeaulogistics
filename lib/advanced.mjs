import {
  stock,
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
} from "./core.mjs";
import { visible } from "./permissions.mjs";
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
  const bundle = record(s, "세트", product, {
    parts: v.parts,
    qty: +v.qty,
    state: v.method,
    children: [],
  });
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
      bundle.children.push(child.id);
    } else {
      let left = count;
      for (const cell of st.cells.filter(
        (x) => !x.hold && !["피킹장", "인계 대기"].includes(x.location),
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
        left -= take;
        if (!left) break;
      }
      check(!left, "실물 위치 부족");
    }
  }
  if (v.method === "선조립") {
    check(
      s.locations.includes(v.to) &&
        !["입고장", "격리대", "반품대", "인계 대기"].includes(v.to),
    );
    move(s, u, bundle, "조립 완료", +v.qty, "", v.to, bundle.id);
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
        dispatched.includes(b.doc) &&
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
        (x) => x.expiry && Date.parse(x.expiry) - Date.now() <= 30 * 86400000,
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
      received: sum(
        movements.filter((m) => m.reason === "입고"),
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
          if (d[key] === u.id) {
            d[key] = "superadmin";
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
