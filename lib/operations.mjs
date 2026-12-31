import { assemble } from "./advanced.mjs";
import { dateOrEmpty } from "./auth.mjs";
import { parseScan, matchesItem } from "./scan.mjs";
import { plainNumber } from "./text.mjs";
import {
  check,
  qty,
  required,
  item,
  stock,
  siteAvailable,
  move,
  reserve,
  record,
  charge,
  uid,
  now,
  day,
  enqueue,
  deliver,
  sum,
  blocked,
  closed,
  workerFor,
  agentFor,
} from "./core.mjs";
import {
  can,
  fields,
  visible,
  allowed,
  creates,
  options,
  boxFor,
  pickingLeft,
} from "./permissions.mjs";
import { place, reachable, centerOf, centerIds } from "./sites.mjs";
import { bill, rateAt, openMonth, retro, addRate } from "./billing.mjs";
export function order(s, u, p, v, source) {
  const external = required(v.external),
    line = String(v.line || "1").trim() || "1",
    channel = v.channel?.trim() || "수기";
  let d = s.docs.find(
    (x) =>
      x.kind === "주문" &&
      x.brand === p.brand &&
      x.external === external &&
      x.line === line &&
      x.channel === channel,
  );
  const q = qty(v.qty),
    version = qty(v.version || 1);
  if (d) {
    check(d.item === p.id && allowed(u, d), "다른 옵션 또는 소유자입니다");
    if (d.version >= version) return d;
    check(
      ["예약", "보류"].includes(d.state),
      "피킹 이후 변경은 출고 중지 후 확인하세요",
    );
    // 일부를 이미 내보낸 주문은 전체 수량을 다시 예약하지 않게 막는다
    check(!d.handed, "이미 일부를 인계한 주문입니다. 나머지는 새 주문으로 받으세요");
    d.history.push({
      action: "변경 전",
      qty: d.qty,
      version: d.version,
      at: now(),
      by: u.id,
    });
    if (d.remaining) reserve(s, u, d, -d.remaining);
  } else {
    const brand = s.brands.find((b) => b.id === p.brand);
    const allowedCenters = (brand?.centers || ["1센터"]).filter(
      (c) =>
        u.admin ||
        u.template !== "logistics" ||
        !u.warehouse ||
        u.warehouse === "*" ||
        u.warehouse === c,
    );
    check(
      allowedCenters.length && (!v.center || allowedCenters.includes(v.center)),
      "주문을 처리할 수 있는 계약 센터를 확인하세요",
    );
    const racks =
      allowedCenters.length > 1
        ? Object.fromEntries(
            allowedCenters.map((c) => [c, siteAvailable(s, p, c)]),
          )
        : {};
    const center =
      v.center && allowedCenters.includes(v.center)
        ? v.center
        : [...allowedCenters].sort(
            (a, b) => (racks[b] || 0) - (racks[a] || 0),
          )[0];
    d = record(s, "주문", p, {
      center,
      external,
      line,
      channel,
      picked: [],
      handed: 0,
      remaining: 0,
      agent: agentFor(
        s,
        p.brand,
        u.template === "cs"
          ? u.id
          : s.docs.find((x) => x.id === source)?.agent,
      ),
      worker: workerFor(s, p.brand, center),
      parent: source,
    });
  }
  const details = {
    qty: q,
    version,
    deadline: v.deadline,
    carrier: v.carrier,
    pallet: v.pallet,
    appointment: v.appointment,
    packing: v.packing,
    slip: v.slip,
    receipt: v.receipt,
    gift: v.gift,
    insert: v.insert,
    seller: v.seller,
    broadcast: v.broadcast,
    education: v.education,
    campaign: v.campaign,
    address: v.address?.trim(),
    recipient: v.address?.trim() ? "수취인 ***" : "미확인",
  };
  // 변경 파일에 없는 칸은 기존 출고 마감·사은품·포장 지시를 지우지 않는다
  for (const [k, x] of Object.entries(details))
    if (x !== undefined || k === "address") d[k] = x;
  d.hold =
    v.paid !== undefined && v.paid !== "확인"
      ? "결제 미확인"
      : !d.address
        ? "주소 오류"
        : stock(s, p).available < q || siteAvailable(s, p, d.center) < q
          ? "재고 부족"
          : "";
  d.state = d.hold ? "보류" : "예약";
  if (!d.hold) reserve(s, u, d, q);
  return d;
}
function pick(s, u, d, p, v) {
  const q = qty(v.qty);
  check(
    q <=
      pickingLeft(
        d,
        s.boxes.filter((b) => b.doc === d.id),
      ),
    "예약 수량 초과",
  );
  const b = stock(s, p).cells.find(
    (x) =>
      !x.hold &&
      x.center &&
      x.center === (d.center || "1센터") &&
      reachable(u, s, x.location),
  );
  check(
    b && b.location === v.from && b.lot === v.lot,
    "선기한·선입 순서의 위치와 LOT를 확인하세요" +
      (b ? " · " + b.location + " / " + b.lot : ""),
  );
  move(s, u, d, "피킹", q, v.from, "피킹장", v.lot);
  d.picked.push({ lot: v.lot, qty: q, basket: required(v.basket) });
  d.state = "피킹 중";
}
function newTracking(s, value) {
  const tracking = required(value);
  check(!s.boxes.some((b) => b.tracking?.trim() === tracking), "운송장 중복");
  return tracking;
}
function pack(s, u, d, p, v) {
  let q = qty(v.qty);
  check(
    !p.recall.includes(v.lot) &&
      sum(
        d.picked.filter((x) => x.lot === v.lot),
        "qty",
      ) >= q,
    "피킹 수량이나 LOT가 맞지 않습니다",
  );
  const tracking = newTracking(s, v.tracking);
  if (d.gift || d.insert)
    check(v.confirmPack === "확인", "동봉물과 사은품을 대조하세요");
  if (p.weight)
    check(
      v.measured && Math.abs(q * p.weight + 20 - qty(v.measured)) <= 10,
      "중량 재검수 필요 · 포장재 20g, 허용 오차 10g",
    );
  move(s, u, d, "포장", q, "피킹장", "인계 대기", v.lot);
  const b = {
    id: uid("P"),
    doc: d.id,
    qty: q,
    lot: v.lot,
    tracking,
    measured: v.measured,
    state: "포장 완료",
    prints: 1,
    at: now(),
  };
  s.boxes.push(b);
  enqueue(s, d, "송장 등록", b.id);
  for (const x of d.picked.filter((x) => x.lot === v.lot)) {
    const n = Math.min(q, x.qty);
    q -= n;
    x.qty -= n;
  }
  d.picked = d.picked.filter((x) => x.qty);
  d.state = "포장 완료";
}
// 합포장은 한 상자여도 재고와 예약은 항상 원주문별로 되돌린다.
function unpack(s, u, d, box, action) {
  const lines = box.lines || [{ doc: d.id, lot: box.lot, qty: box.qty }];
  for (const { doc, lot, qty } of lines) {
    const order = s.docs.find((x) => x.id === doc);
    check(order && allowed(u, order), "묶인 주문의 담당 권한을 확인하세요");
    const staged = order === d && action !== "재개봉";
    if (!staged) move(s, u, order, "재개봉", qty, "인계 대기", "피킹장", lot);
    order.picked.push({ lot, qty, staged });
    delete order.mergedBox;
    if (order !== d && order.state === "합포장") {
      order.state = "피킹 중";
      order.history.push({
        action: "합포장 해제",
        by: u.id,
        at: now(),
        note: box.id,
      });
    }
  }
  box.state = "무효";
  enqueue(s, d, "송장 취소", box.id);
}
function handover(s, u, d, p, v, b) {
  check(
    b && b.state === "포장 완료" && b.tracking === required(v.tracking),
    "상자 또는 운송장을 확인하세요",
  );
  // 합포장 상자는 묶인 주문별로 수불·예약 해제를 같은 처리 안에서 기록한다
  const lines = b.lines || [{ doc: d.id, item: p.id, lot: b.lot, qty: b.qty }];
  for (const line of lines) {
    const order = s.docs.find((x) => x.id === line.doc);
    check(
      order &&
        allowed(u, order) &&
        order.item === line.item &&
        order.owner === d.owner,
      "묶인 주문의 담당 권한과 소유자를 확인하세요",
    );
    const prod = item(s, line.item);
    const cell = stock(s, prod).cells.find(
      (x) => x.lot === line.lot && x.location === "인계 대기",
    );
    check(
      cell && !cell.hold && cell.qty >= line.qty,
      "리콜·기한 경과 또는 보류 LOT입니다 · " + prod.sku,
    );
  }
  for (const line of lines) {
    const o = s.docs.find((x) => x.id === line.doc);
    move(s, u, o, "인계", line.qty, "인계 대기", "", line.lot);
    reserve(s, u, o, -line.qty);
    o.handed += line.qty;
    o.state = o.remaining ? "부분 인계" : "인계 완료";
    if (o !== d)
      o.history.push({
        action: "합포장 인계",
        by: u.id,
        at: now(),
        note: b.id,
      });
  }
  b.state = "인계 완료";
  b.shipped = now();
  b.delivery = "집하 대기";
  enqueue(s, d, "발송 결과", b.id);
  const brand = s.brands.find((x) => x.id === p.brand);
  const rate = rateAt(brand, day());
  const fee = charge([b], rate.base, rate.extra);
  record(
    s,
    "비용",
    p,
    {
      title: "포장·추가 피킹",
      parent: b.id,
      price: fee.total,
      qty: 1,
      total: d.waive ? 0 : fee.total,
      fee,
      auto: "base",
      workDate: day(),
      waive: d.waive || undefined,
      month: openMonth(s, p.brand, p.owner, day().slice(0, 7)),
      cost: 0,
      state: "청구 대기",
    },
    "F-" + b.id,
  );
  bill(s, p, "포장 자재", b.id, 1, "materialRate", { waive: d.waive });
}
// 주문 파일의 표준 열 순서. 채널 매핑은 이 순서대로 파일의 열 제목을 저장한다
export const mapKeys = [
  "brand",
  "channel",
  "external",
  "line",
  "option",
  "qty",
  "paid",
  "address",
  "version",
  "seller",
  "broadcast",
];
// 같은 배송지·센터로 피킹을 마친 주문을 한 상자에 담는다
function mergePack(s, u, d, v) {
  const ids = [
    d.id,
    ...required(v.mergeOrders)
      .split(/[,\s]+/)
      .filter(Boolean),
  ];
  check(
    new Set(ids).size === ids.length && ids.length >= 2,
    "합포장 주문을 2건 이상 지정하세요",
  );
  const list = ids.map((id) => {
    const o = s.docs.find((x) => x.id === id && x.kind === "주문");
    check(o && allowed(u, o), "주문을 확인하세요 · " + id);
    return o;
  });
  for (const o of list) {
    check(o.state === "피킹 중", "피킹을 마친 주문만 합포장합니다 · " + o.id);
    check(
      o.brand === d.brand &&
        o.owner === d.owner &&
        (o.center || "1센터") === (d.center || "1센터") &&
        (o.address || "") === (d.address || "") &&
        o.address,
      "화주·소유자·센터·배송지가 같은 주문만 합포장합니다 · " + o.id,
    );
    check(
      sum(o.picked, "qty") === o.remaining,
      "예약 수량을 모두 피킹하세요 · " + o.id,
    );
    if (o.gift || o.insert)
      check(v.confirmPack === "확인", "동봉물과 사은품을 대조하세요 · " + o.id);
  }
  const tracking = newTracking(s, v.tracking);
  const scans = required(v.scan)
    .split(/[,\s]+/)
    .flatMap((x) => [parseScan(x).code, x]);
  const lines = [];
  for (const o of list) {
    const prod = item(s, o.item);
    check(
      matchesItem(prod, ...scans),
      "상품 스캔 누락 · " + prod.sku,
    );
    for (const x of o.picked) {
      check(!prod.recall.includes(x.lot), "리콜 LOT · " + x.lot);
      if (!x.staged) move(s, u, o, "포장", x.qty, "피킹장", "인계 대기", x.lot);
      lines.push({ doc: o.id, item: prod.id, lot: x.lot, qty: x.qty });
    }
    o.picked = [];
    o.state = "포장 완료";
  }
  const b = {
    id: uid("P"),
    doc: d.id,
    docs: ids,
    lines,
    qty: sum(lines, "qty"),
    lot: lines[0].lot,
    tracking,
    state: "포장 완료",
    prints: 1,
    at: now(),
  };
  s.boxes.push(b);
  for (const o of list.slice(1)) {
    o.mergedBox = b.id;
    o.state = "합포장";
    o.history.push({ action: "합포장", by: u.id, at: now(), note: d.id });
  }
  enqueue(s, d, "송장 등록", b.id);
  d.mergedBox = b.id;
}
// 조정 유형과 반품 판정은 수불 사유로 남는다. 입고·인계 실적과 섞이지 않게 정해진 값만 받는다.
const adjustTypes = ["감소", "증가", "폐기", "공급처 반송", "소유권 변경"];
const decisions = ["불량", "재포장", "보류", "반송", "폐기 대기"];
// 판매처가 거절한 환불은 끝난 처리이므로 재발송·교환·재요청을 막지 않는다
const refunding = (x) => !!x.refund && x.refund !== "판매처 거절";
// 전량 돌려받은 취소 주문은 닫고, 고객이 보내지 않아 회수를 끝낸 주문은 인계 완료로 되돌린다
function settleReturn(s, u, order, abandoned = false) {
  if (order?.state !== "반품 요청") return;
  const backs = s.docs.filter(
    (x) => x.kind === "반품" && x.parent === order.id,
  );
  if (backs.some((x) => !closed(x))) return;
  if (sum(backs, "arrived") >= order.handed) order.state = "취소 완료";
  else if (abandoned) order.state = "인계 완료";
  else return;
  order.history.push({
    action: "반품 처리 완료",
    by: u.id,
    at: now(),
    state: order.state,
  });
}
// 내보내기 전에 취소한 재발송·교환 주문은 다시 처리할 수 있게 없는 것으로 본다
const reworked = (s, x) =>
  [x.reship, x.exchange].some((id) => {
    if (!id) return false;
    const o = s.docs.find((y) => y.id === id);
    return !(o?.state === "취소 완료" && !o.handed);
  });
const shelf = (s, x, center, u) => {
  check(
    s.locations.includes(x) &&
      !blocked.includes(x) &&
      !["피킹장", "인계 대기"].includes(x),
    "정상 선반을 확인하세요",
  );
  if (center)
    check(
      centerOf(s, x) === center,
      "문서의 센터(" + center + ")와 선반 센터가 다릅니다",
    );
  if (u) check(reachable(u, s, x), "담당 센터·구역 밖의 선반입니다");
};
const numeric =
  "qty count cartons singles bad good pack safety weight measured price cost base extra inboundRate returnRate storageRate materialRate refundAmount delta".split(
    " ",
  );
export function apply(s, u, a, v) {
  check(can(u, a));
  for (const k of numeric) if (v[k]) v[k] = plainNumber(v[k]);
  // 글자 칸에 숫자나 참·거짓이 오면 글자로 바꿔 저장한다. 그대로 두면 이후 조회와 정렬이 멈춘다
  for (const [k, x] of Object.entries(v))
    if (
      !numeric.includes(k) &&
      k !== "version" &&
      ["number", "boolean"].includes(typeof x)
    )
      v[k] = String(x);
  // 출고 마감·납품 예약·처리 기한·유예 종료는 읽을 수 있는 시각만 받는다
  for (const k of ["deadline", "appointment", "due", "releaseAt"])
    if (v[k])
      check(
        !Number.isNaN(Date.parse(v[k])) && /^\d{4}-\d{2}-\d{2}/.test(v[k]),
        "시각을 연도-월-일 시:분 형식으로 입력하세요",
      );
  // 예정일·유통기한은 연도-월-일, 마감 월은 연도-월 형식만 받는다
  for (const k of ["date", "expiry"]) if (v[k]) dateOrEmpty(v[k]);
  if (v.month)
    check(
      /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v.month)),
      "마감 월을 연도-월 형식으로 입력하세요",
    );
  if (a === "재전송") {
    const j = s.queue.find((x) => x.id === v.id);
    check(j);
    if (j.status === "결과 조회 필요")
      check(
        v.mode === "조회 완료" || v.mode === "미처리 확인",
        "상대 처리 결과를 먼저 대조하세요",
      );
    j.mode =
      v.mode === "미처리 확인"
        ? "오류"
        : v.mode === "조회 완료"
          ? "정상"
          : v.mode;
    deliver(j, j.mode);
    return j;
  }
  if (a === "작업 시작" || a === "작업 완료") {
    const t = s.tasks.find((x) => x.id === v.id && x.worker === u.id);
    check(t && t.state !== "완료");
    if (a === "작업 시작") {
      t.start = now();
      t.state = "진행 중";
    } else {
      t.end = now();
      t.state = "완료";
      t.note = v.note;
    }
    return t;
  }
  if (a === "계약 등록") {
    const id = uid("BR");
    s.brands.push({
      id,
      name: required(v.name),
      org: required(v.org),
      contract: required(v.contract),
      end: dateOrEmpty(v.end),
      terms: v.terms,
      base: 900,
      extra: 100,
      billing: "확인 중",
    });
    return { id };
  }
  if (a === "위치 등록") {
    // 앞뒤 공백이 붙은 같은 이름의 선반이 따로 생기지 않게 한다
    v.to = required(v.to);
    check(
      !s.locations.includes(v.to) &&
        !["피킹장", "보류", "이송 중"].includes(v.to),
    );
    const center = v.center || u.warehouse || "1센터";
    check(
      centerIds(s).includes(center) &&
        (u.admin ||
          !u.warehouse ||
          u.warehouse === "*" ||
          u.warehouse === center),
      "등록할 센터를 확인하세요",
    );
    s.locations.push(v.to);
    s.places ??= {};
    s.places[v.to] = {
      center,
      zone: (v.zone || v.to.split("-")[0]).trim(),
      capacity: 1000,
    };
    return { id: v.to };
  }
  if (a === "계약 조건") {
    const brand = s.brands.find((x) => x.id === v.brand);
    check(brand, "화주를 확인하세요");
    const centers = String(v.centers || "")
      .split(/[,\s]+/)
      .filter(Boolean);
    check(
      centers.length && centers.every((c) => centerIds(s).includes(c)),
      "보관 센터를 확인하세요",
    );
    brand.centers = centers;
    // 종료일을 비우면 기존 계약 기간을 유지한다
    const end = dateOrEmpty(v.end);
    if (end) brand.end = end;
    const list = String(v.contractActions || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    const unknown = list.filter((x) => !Object.hasOwn(fields, x));
    check(!unknown.length, "없는 업무 이름입니다 · " + unknown.join(", "));
    if (list.length) brand.actions = list;
    else delete brand.actions;
    // 계약에서 빠진 센터의 미결 문서는 남겨 두고 이관 대상으로 표시한다
    for (const d of s.docs)
      if (d.brand === brand.id && !centers.includes(d.center || "1센터"))
        d.outside = true;
      else if (d.brand === brand.id) delete d.outside;
    return { id: brand.id };
  }
  if (a === "채널 매핑") {
    const channel = required(v.channel);
    const columns = required(v.columns)
      .split(",")
      .map((x) => x.trim());
    check(
      columns.length === mapKeys.length && columns.every(Boolean),
      "열 제목 " + mapKeys.length + "개를 표준 순서대로 입력하세요",
    );
    check(new Set(columns).size === columns.length, "중복된 열 제목");
    s.mappings ??= {};
    s.mappings[channel] = { columns, by: u.id, at: now() };
    return { id: channel };
  }
  if (a === "미등록 주문") {
    const b = s.brands.find((x) => x.id === v.brand);
    check(b && visible(u, { brand: b.id, owner: "위탁" }), "화주를 확인하세요");
    const raw = {
      channel: required(v.channel),
      external: required(v.external),
      line: v.line || "1",
      option: required(v.option),
      qty: qty(v.qty),
      paid: v.paid,
      address: v.address,
      version: v.version,
      seller: v.seller,
      broadcast: v.broadcast,
    };
    const same = s.docs.find(
      (x) =>
        x.kind === "미매칭" &&
        x.brand === b.id &&
        x.raw.external === raw.external &&
        x.raw.line === raw.line &&
        x.raw.channel === raw.channel,
    );
    if (same) return same;
    const d = record(
      s,
      "미매칭",
      { id: "", brand: b.id, owner: "위탁", warehouse: b.centers?.[0] },
      {
        title: raw.channel + " " + raw.external + " / " + raw.option,
        option: raw.option,
        external: raw.external,
        qty: raw.qty,
        raw,
        state: "매칭 대기",
        agent: agentFor(s, b.id),
      },
    );
    d.history.push({ action: a, by: u.id, at: now(), state: d.state });
    return d;
  }
  if (a === "구역 이관") {
    const from = required(v.fromWorker),
      to = required(v.worker);
    check(from !== to, "다른 작업자를 지정하세요");
    const target = s.users.find((x) => x.id === to && x.active && !x.disabled);
    check(target, "이관받을 작업자를 확인하세요");
    const open = s.docs.filter(
      (d) => d.worker === from && !closed(d) && allowed(u, d),
    );
    const moved = [],
      skipped = [];
    for (const d of open) {
      const center = d.dest || d.center || "1센터";
      const ok = target.grants.some(
        (g) =>
          g.template === "warehouse" &&
          (g.brand === "*" || g.brand === d.brand) &&
          (!g.warehouse || g.warehouse === "*" || g.warehouse === center),
      );
      if (!ok) {
        skipped.push(d.id);
        continue;
      }
      d.worker = to;
      d.history.push({ action: a, by: u.id, at: now(), note: v.note });
      moved.push(d.id);
    }
    check(moved.length || skipped.length, "이관할 미결 업무가 없습니다");
    return { id: moved[0] || skipped[0], moved, skipped };
  }
  if (a === "상품 등록") {
    const brand = s.brands.find((x) => x.id === v.brand);
    const sku = required(v.sku);
    check(
      brand &&
        visible(u, { brand: brand.id, owner: v.owner }) &&
        ["위탁", "자사"].includes(v.owner),
    );
    check(
      !s.items.some(
        (p) => p.brand === v.brand && p.owner === v.owner && p.sku === sku,
      ),
      "중복 상품",
    );
    const p = {
      id: uid("SKU"),
      name: required(v.name),
      sku,
      barcodes: required(v.barcode)
        .split(",")
        .map((x) => x.trim()),
      pack: qty(v.pack),
      safety: qty(v.safety || 0, 0),
      weight: qty(v.weight || 0, 0),
      brand: v.brand,
      owner: v.owner,
      storage: v.storage,
      size: v.size,
      option: v.option,
      seller: v.seller,
      // 계약에 1센터가 없는 화주는 계약된 첫 센터를 기본 센터로 둔다
      warehouse: (brand.centers || ["1센터"]).includes("1센터")
        ? "1센터"
        : brand.centers[0],
      recall: [],
    };
    s.items.push(p);
    return p;
  }
  if (u.template === "warehouse" && ["이동", "실사", "태그 실사"].includes(a)) {
    check(
      s.docs.some(
        (x) => x.item === v.item && x.worker === u.id && allowed(u, x),
      ),
      "해당 상품에 배정된 작업이 없습니다",
    );
  }
  let d = creates.includes(a) ? null : s.docs.find((x) => x.id === v.id);
  if (!creates.includes(a))
    check(
      d && allowed(u, d) && options(u, d, s.boxes).includes(a),
      "권한 또는 현재 문서 상태를 확인하세요",
    );
  const p = item(s, d?.item || v.item);
  check(visible(u, p));
  const brand = s.brands.find((b) => b.id === p.brand);
  check(brand && (!brand.end || brand.end >= day()), "계약 기한 경과");
  if (["피킹", "포장", "입고 검수", "적치", "이동"].includes(a)) {
    const read = parseScan(required(v.scan));
    check(
      matchesItem(p, read.code, v.scan.trim()),
      "옵션 코드 불일치 · 상품을 다시 스캔하세요",
    );
    for (const k of ["lot", "expiry", "serial"])
      if (read[k]) {
        check(!(v[k] && read[k] !== v[k]), "스캔 정보 불일치");
        v[k] = read[k];
      }
    if (v.expiry) dateOrEmpty(v.expiry);
    if (a === "적치") check(!v.lot || v.lot === d.lot, "검수 LOT 불일치");
  }
  const boxes = s.boxes.filter((x) => x.doc === d?.id),
    box = boxes.find((x) => x.id === v.box);
  if (box) check(boxFor(a, box), "처리할 상자의 상태를 확인하세요");
  const make = (kind, data) => record(s, kind, p, data);
  const status = (x) => {
    d.state = x;
  };
  const note = () => required(v.note);
  switch (a) {
    case "연동 시험": {
      check(
        [
          "공급처",
          "판매처",
          "택배",
          "셀러브릭스",
          "회계",
          "고객 알림",
          "톡톡",
        ].includes(v.provider),
      );
      check(["정상", "오류", "불명"].includes(v.mode));
      d = make("연동", {
        title: v.provider + " / " + required(v.operation),
        state: "로컬 시험",
      });
      enqueue(s, d, d.title);
      s.queue.at(-1).mode = v.mode;
      deliver(s.queue.at(-1), v.mode);
      break;
    }
    case "긴급 접수": {
      // 반품이 실제로 도착한 접수자의 센터로 등록한다
      const center =
        u.warehouse && u.warehouse !== "*"
          ? u.warehouse
          : p.warehouse || "1센터";
      const worker = workerFor(s, p.brand, center);
      check(worker, "이 센터에 배정할 창고작업자가 없습니다");
      d = make("반품", {
        center,
        title: "미등록 반품",
        qty: qty(v.qty),
        arrived: +v.qty,
        pending: +v.qty,
        lot: v.lot || uid("R"),
        state: "검수 대기",
        agent: agentFor(s, p.brand),
        worker,
      });
      move(s, u, d, "반품", d.qty, "", "반품대", d.lot);
      break;
    }
    case "입고 신청":
    case "임시 저장": {
      const expected = qty(v.qty);
      const centers = brand.centers || ["1센터"];
      const center = v.center || centers[0];
      check(centers.includes(center), "계약된 보관 센터가 아닙니다");
      const duplicate = s.docs.find(
        (x) =>
          x.kind === "입고" &&
          x.item === p.id &&
          x.creator === u.id &&
          (x.center || "1센터") === center &&
          (!v.lot || x.lot === v.lot) &&
          (x.expiry || "") === (v.expiry || "") &&
          x.date === v.date &&
          x.expected === expected &&
          x.state === "신청 제출" &&
          x.transport === v.transport,
      );
      if (duplicate && a === "입고 신청") return duplicate;
      d = make("입고", {
        center,
        date: required(v.date),
        expected,
        transport: v.transport,
        pendingSku: a === "임시 저장" ? v.pendingSku : undefined,
        group: v.group,
        phone: v.phone,
        creator: u.id,
        lot: v.lot || uid("LOT"),
        expiry: v.expiry || "",
        arrived: 0,
        bad: 0,
        put: 0,
        state: a === "임시 저장" ? a : "신청 제출",
      });
      break;
    }
    case "다시 제출":
      if (d.pendingSku) {
        const found = s.items.find(
          (x) =>
            x.sku === required(v.sku) &&
            x.owner === d.owner &&
            x.brand === d.brand,
        );
        check(found, "등록된 옵션 코드를 확인하세요");
        d.item = found.id;
        delete d.pendingSku;
      }
      d.date = required(v.date);
      d.expected = qty(v.qty);
      status("신청 제출");
      break;
    case "일정 승인":
    case "배정": {
      const worker =
        v.worker || workerFor(s, p.brand, d.dest || d.center || "1센터");
      check(
        s.users.some(
          (x) =>
            x.id === worker &&
            x.active &&
            !x.disabled &&
            x.grants.some(
              (g) =>
                g.template === "warehouse" &&
                (g.brand === "*" || g.brand === p.brand) &&
                (!g.warehouse ||
                  g.warehouse === "*" ||
                  g.warehouse === (d.dest || d.center || "1센터")),
            ),
        ),
        "작업자의 센터·화주 권한을 확인하세요",
      );
      d.worker = worker;
      if (a === "일정 승인") {
        d.date = required(v.date);
        status("일정 확정");
      }
      break;
    }
    case "일정 제안":
      d.date = required(v.date);
      status(a);
      break;
    case "보완 요청":
    case "반려":
      note();
      status(a);
      break;
    case "발송":
      d.tracking = required(v.tracking);
      status("발송");
      break;
    case "검수 취소": {
      note();
      const last = d.lastInspection;
      check(
        last && last.q - last.bad === d.pending,
        "일부 적치 후에는 조정 승인이 필요합니다",
      );
      if (last.bad)
        move(s, u, d, "격리 취소", last.bad, "격리대", "입고장", d.lot);
      move(s, u, d, "검수 취소", last.q, "입고장", "", d.lot);
      d.arrived -= last.q;
      d.bad -= last.bad;
      d.pending = 0;
      d.short = d.expected - d.arrived;
      d.acceptanceShort = d.short + d.bad;
      if (last.carton) d.cartons = d.cartons.filter((c) => c !== last.carton);
      d.lastInspection = null;
      status(last.previous || "일정 확정");
      break;
    }
    case "입고 검수": {
      const q = qty(qty(v.cartons || 0, 0) * p.pack + qty(v.singles || 0, 0)),
        bad = qty(v.bad || 0, 0);
      check(
        q >= bad && d.arrived + q <= d.expected,
        "예정 초과 또는 파손량 오류 · 추가분은 별도 접수하세요",
      );
      if (v.carton) {
        check(
          !s.docs.some((o) => o.cartons?.includes(v.carton)),
          "이미 검수한 상자입니다",
        );
        (d.cartons ??= []).push(v.carton);
      }
      if (v.serial) {
        // 검수를 취소한 일련번호는 다시 검수할 수 있다
        const seen = (reason) =>
          s.moves.filter(
            (m) =>
              m.item === p.id && m.serial === v.serial && m.reason === reason,
          ).length;
        check(
          q === 1 && seen("입고") === seen("검수 취소"),
          "일련번호 중복 또는 수량 오류",
        );
      }
      d.serial = v.serial || "";
      d.lot = v.lot || d.lot;
      d.expiry = v.expiry || d.expiry || "";
      move(s, u, d, "입고", q, "", "입고장", d.lot, d.expiry);
      if (bad) move(s, u, d, "파손", bad, "입고장", "격리대", d.lot);
      d.lastInspection = { q, bad, carton: v.carton, previous: d.state };
      d.bad += bad;
      d.arrived += q;
      d.pending = q - bad;
      d.short = d.expected - d.arrived;
      d.acceptanceShort = d.short + d.bad;
      status(d.pending ? "검수 완료" : "결과 확인");
      break;
    }
    case "적치": {
      const q = qty(v.qty);
      shelf(s, v.to, d.center || "1센터", u);
      check(q <= d.pending, "검수 잔량 초과");
      move(s, u, d, "적치", q, "입고장", v.to, d.lot);
      d.pending -= q;
      d.put += q;
      bill(s, p, "입고 작업", d.id, q, "inboundRate");
      if (!d.pending) status(d.short ? "부분 적치" : "적치 완료");
      break;
    }
    case "입고 마감":
      status("결과 확인");
      break;
    case "결과 확인":
      status("종결");
      break;
    case "차이 회신":
      d.followup = note();
      d.nextDate = v.date;
      if (v.note.includes("교체")) d.exchange = uid("EX");
      break;
    case "이동": {
      const center = centerOf(s, v.from);
      shelf(s, v.from, null, u);
      shelf(s, v.to, center, u);
      d = make(a, { worker: u.id, state: "완료", center });
      move(s, u, d, a, qty(v.qty), v.from, v.to, required(v.lot));
      break;
    }
    case "센터 이송": {
      const from = place(s, v.from);
      check(from, "출발 선반을 확인하세요");
      shelf(s, v.from, null, u);
      const dest = required(v.center);
      check(
        dest !== from.center && centerIds(s).includes(dest),
        "다른 도착 센터를 선택하세요",
      );
      check(
        (brand.centers || ["1센터"]).includes(dest),
        "화주 계약에 없는 센터입니다",
      );
      const q = qty(v.qty);
      const cell = stock(s, p).cells.find(
        (x) => x.location === v.from && x.lot === required(v.lot),
      );
      check(cell && !cell.hold, "보류 LOT는 이송할 수 없습니다");
      check(
        stock(s, p).available >= q && siteAvailable(s, p, from.center) >= q,
        "예약·안전재고를 침범합니다",
      );
      d = make("이송", {
        center: from.center,
        dest,
        from: v.from,
        lot: v.lot,
        qty: q,
        state: "이송 중",
      });
      move(s, u, d, a, q, v.from, "이송 중", v.lot);
      break;
    }
    case "이송 도착":
      shelf(s, v.to, d.dest, u);
      move(s, u, d, "이송 도착", d.qty, "이송 중", v.to, d.lot);
      d.to = v.to;
      status("도착 완료");
      break;
    case "리콜":
    case "리콜해제": {
      const lot = required(v.lot);
      note();
      check(s.moves.some((m) => m.item === p.id && m.lot === lot));
      p.recall = p.recall.filter((l) => l !== lot);
      if (a === "리콜") p.recall.push(lot);
      d = make(a, { lot, state: "완료" });
      break;
    }
    case "실사":
    case "태그 실사":
    case "조정 요청": {
      const lot = required(v.lot);
      if (a === "조정 요청")
        check(adjustTypes.includes(v.type), "조정 유형을 선택하세요");
      if (
        a !== "조정 요청" ||
        v.from !== "격리대" ||
        !["폐기", "공급처 반송"].includes(v.type)
      )
        shelf(s, v.from, null, u);
      const before =
        stock(s, p).cells.find((x) => x.lot === lot && x.location === v.from)
          ?.qty || 0;
      const count =
        a === "실사"
          ? qty(v.count, 0)
          : a === "태그 실사"
            ? new Set(
                required(v.tags)
                  .split(/[,\s]+/)
                  .filter(Boolean),
              ).size
            : before;
      const delta =
        a === "조정 요청"
          ? qty(v.qty) * (v.type === "증가" ? 1 : -1)
          : count - before;
      if (a === "조정 요청") note();
      d = make(a === "조정 요청" ? "조정" : "실사", {
        worker: u.id,
        lot,
        from: v.from,
        before,
        count,
        delta,
        type: v.type,
        state: a === "조정 요청" ? "승인 대기" : delta ? "차이 재검수" : "일치",
        center: centerOf(s, v.from) || p.warehouse || "1센터",
      });
      break;
    }
    case "승인": {
      check(d.worker !== u.id, "다른 승인자가 처리해야 합니다");
      check(
        u.admin || !u.limit || Math.abs(d.delta) <= u.limit,
        "승인 상한(" + u.limit + "개) 초과 · 최고관리자 승인이 필요합니다",
      );
      note();
      const st = stock(s, p);
      const cell = st.cells.find(
        (x) => x.lot === d.lot && x.location === d.from,
      );
      check(
        (cell?.qty || 0) === d.before,
        "재고 변동 · 재검수 필요",
      );
      // 리콜·기한 경과 재고는 판매 가능 수량에 없으므로 줄여도 예약을 침범하지 않는다
      if (d.delta < 0 && !cell?.hold)
        check(
          st.available >= -d.delta && siteAvailable(s, p, d.center) >= -d.delta,
          "예약 또는 안전재고 확인 필요",
        );
      if (d.type === "소유권 변경") {
        const other = s.items.find(
          (x) => x.sku === p.sku && x.brand === p.brand && x.owner !== p.owner,
        );
        check(other, "대상 소유자 상품을 먼저 등록하세요");
        move(
          s,
          u,
          { ...d, item: other.id },
          d.type,
          -d.delta,
          "",
          d.from,
          d.lot,
          st.cells.find((x) => x.lot === d.lot)?.expiry,
        );
      }
      move(
        s,
        u,
        d,
        d.type || "실사 조정",
        Math.abs(d.delta),
        d.delta < 0 ? d.from : "",
        d.delta > 0 ? d.from : "",
        d.lot,
      );
      status("승인 완료");
      break;
    }
    case "승인 반려":
      note();
      status("반려");
      break;
    case "요청 처리":
      note();
      status("완료");
      break;
    case "주문 수집":
      d = order(s, u, p, v);
      break;
    case "세트 작업":
      d = assemble(s, u, p, v, order);
      break;
    case "방송 대조":
      check(
        Date.parse(v.releaseAt) > Date.now(),
        "유예 종료 시간을 확인하세요",
      );
      d.checked = true;
      d.releaseAt = v.releaseAt;
      break;
    case "방송 확보": {
      // 재고 확인과 문서 센터를 같은 값으로 정한다
      const center =
        u.warehouse && u.warehouse !== "*"
          ? u.warehouse
          : p.warehouse || "1센터";
      check(
        siteAvailable(s, p, center) >= qty(v.qty),
        "해당 센터의 판매 가능 수량 부족",
      );
      d = make("방송", {
        center,
        broadcast: required(v.broadcast),
        seller: v.seller,
        date: v.date,
        state: "진행 중",
      });
      reserve(s, u, d, qty(v.qty), true);
      break;
    }
    case "방송 전환": {
      const q = qty(v.qty);
      check(
        q <= d.remaining &&
          !s.docs.some((x) => x.external === required(v.external)),
      );
      reserve(s, u, d, -q, true);
      const o = order(
        s,
        u,
        p,
        {
          ...v,
          channel: "라이브",
          center: d.center,
          address: "시연 배송지",
          broadcast: d.broadcast,
          seller: d.seller,
        },
        d.id,
      );
      check(!o.hold);
      break;
    }
    case "방송 종료":
      reserve(s, u, d, -d.remaining, true);
      status("종료");
      break;
    case "주문 매칭": {
      check(p.brand === d.brand, "같은 화주의 상품을 선택하세요");
      const o = order(s, u, p, { ...d.raw, address: d.raw.address });
      d.item = p.id;
      d.owner = p.owner;
      d.order = o.id;
      if (!p.option) p.option = d.option;
      status("매칭 완료");
      break;
    }
    case "합포장":
      mergePack(s, u, d, v);
      break;
    case "피킹":
      pick(s, u, d, p, v);
      break;
    case "포장":
      pack(s, u, d, p, v);
      break;
    case "인계":
      handover(s, u, d, p, v, box);
      break;
    case "재출력":
      check(box && box.state !== "무효");
      note();
      box.prints++;
      break;
    case "재개봉":
      check(box?.state === "포장 완료");
      note();
      unpack(s, u, d, box, a);
      status("피킹 중");
      break;
    case "주소 변경":
    case "취소": {
      if (a === "취소") note();
      else required(v.address);
      if (d.state === "인계 완료") {
        if (a === "취소") {
          status("반품 요청");
          settleReturn(s, u, d);
        } else {
          // 이미 나간 배송지는 그대로 두고 배송사에 요청할 주소를 따로 남긴다
          d.carrierChange = "배송사 확인 대기";
          d.requestedAddress = v.address.trim();
        }
        break;
      }
      if (a === "주소 변경") d.address = v.address;
      for (const b of boxes.filter((b) => b.state === "포장 완료"))
        unpack(s, u, d, b, a);
      // 꺼낸 실물이 없으면 회수할 것도 없으므로 바로 예약 상태로 둔다
      if (a === "주소 변경") status(d.picked.length ? a : "예약");
      else if (d.picked.length) status("회수 대기");
      else {
        reserve(s, u, d, -d.remaining);
        status("취소 완료");
      }
      break;
    }
    case "보류 해제": {
      if (d.hold === "결제 미확인")
        check(v.paid === "확인", "결제 확인 후 보류를 해제하세요");
      const address = v.address?.trim();
      if (address) {
        d.address = address;
        d.recipient = "수취인 ***";
      }
      check(d.address, "배송지를 입력하세요");
      check(
        stock(s, p).available >= d.qty &&
          siteAvailable(s, p, d.center || "1센터") >= d.qty,
        "판매 가능 수량이 부족해 보류를 해제할 수 없습니다",
      );
      reserve(s, u, d, d.qty);
      d.hold = "";
      status("예약");
      break;
    }
    case "회수 확인":
      shelf(s, v.to, d.center || "1센터", u);
      for (const b of d.picked)
        move(
          s,
          u,
          d,
          "회수",
          b.qty,
          b.staged ? "인계 대기" : "피킹장",
          v.to,
          b.lot,
        );
      d.picked = [];
      if (d.state === "주소 변경") status("예약");
      else {
        reserve(s, u, d, -d.remaining);
        status("취소 완료");
      }
      break;
    case "출고 중지":
      d.previous = d.state;
      status(a);
      break;
    case "재개":
      status(d.previous);
      break;
    case "배송 변경":
      check(box?.state === "인계 완료");
      box.delivery = required(v.delivery);
      enqueue(s, d, "배송 조회", box.id);
      break;
    case "증빙 추가":
      check(box && v.file);
      d.evidence = box.id;
      break;
    case "상담 생성": {
      const o = s.docs.find(
        (x) =>
          x.id === v.parent &&
          x.item === p.id &&
          x.kind === "주문" &&
          allowed(u, x),
      );
      check(o && qty(v.qty) <= o.qty, "원주문과 상품·수량을 확인하세요");
      d = make("상담", {
        center: o.center || "1센터",
        parent: o.id,
        title: required(v.title),
        qty: qty(v.qty),
        agent: agentFor(s, p.brand, u.template === "cs" ? u.id : o.agent),
        state: "접수",
        channel: v.channel,
        priority: v.priority,
        due: v.due,
      });
      break;
    }
    case "내부 기록":
    case "공개 답변":
      note();
      break;
    case "승인 요청":
      note();
      status("승인 대기");
      d.requester = u.id;
      break;
    case "브랜드 회신":
      check(u.id !== d.requester && ["승인", "반려"].includes(v.answer));
      status(v.answer);
      d.approver = u.id;
      break;
    case "상담 처리":
      check(
        ["확인 중", "창고 확인 중", "고객 안내", "종결", "재개"].includes(
          v.status,
        ) && d.state !== "승인 대기",
      );
      if (v.status === "종결") {
        check(d.state === "고객 안내", "고객 안내가 필요합니다");
        check(
          d.refund !== "판매처 확인 대기",
          "판매처 환불 결과를 먼저 등록하세요",
        );
      }
      if (v.status === "고객 안내") enqueue(s, d, "고객 안내");
      if (v.liability) d.liability = v.liability;
      if (v.cost !== undefined) d.cost = qty(v.cost || 0, 0);
      status(v.status === "재개" ? "확인 중" : v.status);
      break;
    case "재발송": {
      check(
        !reworked(s, d) &&
          !refunding(d) &&
          qty(v.qty) <= d.qty &&
          ((d.qty === 1 && !d.requester) ||
            (d.approver && d.approver !== u.id && d.state === "승인")),
        "중복 또는 별도 승인 필요",
      );
      const old = s.docs.find((x) => x.id === d.parent);
      check(
        old?.handed >= qty(v.qty) &&
          !s.docs.some(
            (x) =>
              x.parent === old.id && (refunding(x) || reworked(s, x)),
          ),
        "원주문과 기존 재처리를 확인하세요",
      );
      const o = order(
        s,
        u,
        p,
        {
          external: uid("RE"),
          channel: "재발송",
          address: old.address || "시연 배송지",
          qty: v.qty,
        },
        d.parent,
      );
      check(!o.hold, "재고 부족");
      o.waive = d.liability === "당사";
      d.reship = o.id;
      status("재발송 준비");
      break;
    }
    case "환불 요청":
      check(
        !reworked(s, d) && !refunding(d),
        "이미 진행 중인 재발송·교환·환불을 확인하세요",
      );
      d.refund = "판매처 확인 대기";
      status(a);
      break;
    case "환불 결과": {
      check(
        ["완료", "거절"].includes(v.refundStatus),
        "판매처 결과를 선택하세요",
      );
      d.refund = v.refundStatus === "완료" ? "환불 완료" : "판매처 거절";
      if (v.refundStatus === "완료") d.refundAmount = qty(v.refundAmount, 0);
      note();
      status(v.refundStatus === "완료" ? "고객 안내" : "확인 중");
      break;
    }
    case "교환": {
      check(
        !reworked(s, d) &&
          !refunding(d) &&
          qty(v.qty) <= d.qty &&
          ((d.qty === 1 && !d.requester) ||
            (d.approver && d.approver !== u.id && d.state === "승인")),
        "중복 또는 별도 승인 필요",
      );
      const old = s.docs.find((x) => x.id === d.parent);
      check(
        old?.handed >=
          qty(v.qty) +
            sum(
              s.docs.filter((x) => x.kind === "반품" && x.parent === old.id),
              "qty",
            ) &&
          !s.docs.some(
            (x) =>
              x.parent === old.id &&
              x.kind === "상담" &&
              x.id !== d.id &&
              (reworked(s, x) || refunding(x)),
          ),
        "원주문과 기존 재처리를 확인하세요",
      );
      const target = v.sku
        ? s.items.find(
            (x) =>
              x.brand === p.brand &&
              x.owner === p.owner &&
              x.sku === required(v.sku),
          )
        : p;
      check(target && visible(u, target), "교환 옵션을 확인하세요");
      check(
        ["회수 후 출고", "선출고"].includes(v.policy),
        "교환 방식을 선택하세요",
      );
      const back = make("반품", {
        qty: qty(v.qty),
        tracking: required(v.tracking),
        parent: old.id,
        center: old.center || "1센터",
        worker: old.worker,
        agent: agentFor(s, p.brand, d.agent),
        arrived: 0,
        state: "회수 요청",
        title: "교환 회수",
      });
      enqueue(s, back, "회수");
      const o = order(
        s,
        u,
        target,
        {
          external: uid("EX"),
          channel: "교환",
          address: old.address || "시연 배송지",
          qty: v.qty,
        },
        old.id,
      );
      check(!o.hold, "교환 옵션 재고 부족 · " + o.hold);
      o.waive = d.liability === "당사";
      if (v.policy === "회수 후 출고") o.state = "교환 대기";
      back.exchangeOrder = o.id;
      d.exchange = o.id;
      d.returnDoc = back.id;
      d.policy = v.policy;
      status("교환 진행");
      break;
    }
    case "반품 접수": {
      const q = qty(v.qty);
      check(
        q +
          sum(
            s.docs.filter((x) => x.kind === "반품" && x.parent === d.id),
            "qty",
          ) <=
          d.handed,
        "인계 수량 초과",
      );
      d = make("반품", {
        qty: q,
        tracking: required(v.tracking),
        parent: d.id,
        center: d.center || "1센터",
        worker: d.worker,
        agent: agentFor(s, p.brand, d.agent),
        arrived: 0,
        state: "회수 요청",
      });
      enqueue(s, d, "회수");
      break;
    }
    case "반품 도착": {
      const q = qty(v.qty);
      check(q + d.arrived <= d.qty);
      d.lot = required(v.lot);
      d.arrived += q;
      d.pending = q;
      move(s, u, d, "반품", q, "", "반품대", d.lot);
      status("검수 대기");
      break;
    }
    case "회수 종료":
      // 고객이 보내지 않은 수량을 접수에서 빼 다시 반품받을 수 있게 한다
      note();
      check(
        s.docs.find((x) => x.id === d.exchangeOrder)?.state !== "교환 대기",
        "회수를 기다리는 교환 주문이 있습니다. 교환 주문을 먼저 취소하세요",
      );
      d.requested = d.qty;
      d.qty = d.arrived;
      status(d.arrived ? "판정 완료" : "취소 완료");
      settleReturn(s, u, s.docs.find((x) => x.id === d.parent), true);
      break;
    case "판정": {
      const good = qty(v.good, 0);
      check(good <= d.pending);
      if (good) {
        shelf(s, v.to, d.center || "1센터", u);
        move(s, u, d, "재판매", good, "반품대", v.to, d.lot);
      }
      if (good < d.pending) {
        check(decisions.includes(v.decision), "잔량 판정을 선택하세요");
        move(
          s,
          u,
          d,
          v.decision,
          d.pending - good,
          "반품대",
          "격리대",
          d.lot,
        );
      }
      bill(s, p, "반품 검수", d.id, d.pending, "returnRate");
      d.pending = 0;
      status(d.arrived < d.qty ? "부분 도착" : "판정 완료");
      settleReturn(s, u, s.docs.find((x) => x.id === d.parent));
      // 회수 후 출고 교환은 반품 판정이 끝나면 피킹을 연다
      const swap = s.docs.find((x) => x.id === d.exchangeOrder);
      if (swap?.state === "교환 대기" && d.state === "판정 완료") {
        swap.state = "예약";
        swap.history.push({
          action: "회수 확인 후 출고",
          by: u.id,
          at: now(),
          note: d.id,
        });
      }
      break;
    }
    case "공급처 등록":
      d = make("공급처", {
        title: required(v.name),
        phone: v.phone,
        terms: v.terms,
      });
      break;
    case "발주 기안":
      d = make("발주", {
        title: p.owner === "위탁" ? "위탁 보충" : "매입 발주",
        supplier: v.supplier,
        qty: qty(v.qty),
        price: p.owner === "위탁" ? 0 : qty(v.price || 0, 0),
        discount: v.discount,
        tax: v.tax,
        date: v.date,
        terms: v.terms,
        creator: u.id,
        state: "기안",
      });
      break;
    case "발주 승인":
      status("승인");
      break;
    case "공급처 전달":
      status("전달");
      enqueue(s, d, a);
      break;
    case "납기 회신":
      d.date = required(v.date);
      d.confirmed = qty(v.qty);
      status(a);
      d.inbound = make("입고", {
        expected: d.confirmed,
        parent: d.id,
        arrived: 0,
        bad: 0,
        put: 0,
        date: d.date,
        lot: uid("LOT"),
        state: "신청 제출",
      }).id;
      break;
    case "잔량 마감": {
      note();
      const incoming = s.docs.find((x) => x.id === d.inbound);
      check(incoming && !incoming.pending, "검수 잔량을 먼저 처리하세요");
      d.closedQty = incoming.expected - incoming.arrived;
      incoming.state = "종결";
      status("마감");
      break;
    }
    case "요율 등록": {
      const rate = addRate(brand, v);
      const changed = v.date < day() ? retro(s, u, brand, v.date) : [];
      d = make("요율", {
        ...rate,
        title:
          "요율 " +
          v.date +
          (changed.length ? " · 소급 " + changed.length + "건" : ""),
        changed,
        state: "적용",
      });
      break;
    }
    case "비용 등록": {
      const parent = s.docs.find((x) => x.id === v.parent && x.item === p.id);
      check(
        parent &&
          !s.docs.some(
            (x) =>
              x.kind === "비용" && x.parent === v.parent && x.title === v.title,
          ),
        "원작업 또는 중복을 확인하세요",
      );
      const total = qty(v.price, 0) * qty(v.qty);
      check(Number.isSafeInteger(total));
      d = make("비용", {
        title: required(v.title),
        parent: parent.id,
        price: +v.price,
        qty: +v.qty,
        total,
        cost: qty(v.cost || 0, 0),
        workDate: day(),
        month: openMonth(s, p.brand, p.owner, day().slice(0, 7)),
        state: "청구 대기",
      });
      break;
    }
    case "가마감": {
      const month = required(v.month);
      const lines = s.docs.filter(
        (x) =>
          x.kind === "비용" &&
          x.brand === p.brand &&
          x.owner === p.owner &&
          x.month === month &&
          !x.invoice,
      );
      check(
        lines.length &&
          !s.docs.some(
            (x) =>
              x.kind === "정산" &&
              x.brand === p.brand &&
              x.owner === p.owner &&
              x.month === month,
          ),
        "마감 중복 또는 미청구 작업 없음",
      );
      d = make("정산", {
        title: month + " 물류비 · " + p.owner,
        month,
        lines: lines.map((x) => ({
          id: x.id,
          parent: x.parent,
          title: x.title,
          qty: x.qty,
          price: x.price,
          total: x.total,
        })),
        amount: { total: sum(lines, "total") },
        cost: sum(lines, "cost"),
        state: a,
      });
      lines.forEach((x) => (x.invoice = d.id));
      break;
    }
    case "정산 검토":
      status("검토 완료");
      break;
    case "명세 발행":
      status("명세서 발행");
      enqueue(s, d, "회계 명세");
      break;
    case "이의 신청":
      note();
      status("이의 접수");
      break;
    case "조정 반영":
      note();
      check(
        String(v.delta ?? "").trim() &&
          Number.isSafeInteger(+v.delta) &&
          d.amount.total + +v.delta >= 0,
        "조정 금액을 정수로 입력하세요",
      );
      d.amount.total += +v.delta;
      d.lines.push({ title: v.note, total: +v.delta });
      status("명세서 발행");
      break;
    case "정산 확인":
      status("브랜드 확인");
      break;
    case "월 마감":
      status("마감");
      break;
    case "직원 요청":
    case "실사 요청":
      d = make(a, { title: note(), creator: u.id });
      break;
    default:
      check(false);
  }
  d.history.push({
    action: a,
    by: u.id,
    at: now(),
    note: v.note,
    state: d.state,
    private: a === "내부 기록" || a === "주소 변경" || a === "증빙 추가",
  });
  if (!["내부 기록", "증빙 추가"].includes(a))
    s.notices.unshift({
      id: uid("N"),
      doc: d.id,
      action: a,
      at: now(),
      read: [],
    });
  return d;
}
