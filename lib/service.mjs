import { maintain, report, wave } from "./advanced.mjs";
import { metrics, queue } from "./dashboard.mjs";
import bwip from "bwip-js";
import sharp from "sharp";
import { auth, identity, adminActions } from "./auth.mjs";
import { transaction, connect, space } from "./db.mjs";
import { fileBody } from "./store.mjs";
import { templates } from "./seed.mjs";
import { apply } from "./operations.mjs";
import { upgrade } from "./sites.mjs";
import {
  forecast,
  qty,
  siteStock,
  centerLedger,
  check,
  Rule,
  uid,
  now,
  deliver,
  day,
} from "./core.mjs";
import {
  allowed,
  visible,
  creates,
  can,
  options,
  fields,
} from "./permissions.mjs";
const imageData = async (str, profile = false) => {
  check(
    typeof str === "string" &&
      str.length < 5800000 &&
      /^data:image\/(png|jpeg|webp);base64,/.test(str),
    "PNG, JPEG, WebP 파일만 허용합니다",
  );
  try {
    const pic = await sharp(Buffer.from(str.split(",")[1], "base64"), {
      limitInputPixels: 24000000,
    })
      .rotate()
      .resize(profile ? 360 : 1600, profile ? 360 : 1600, {
        fit: profile ? "cover" : "inside",
        withoutEnlargement: true,
      })
      .webp()
      .toBuffer();
    return "data:image/webp;base64," + pic.toString("base64");
  } catch {
    throw new Rule("이미지를 확인하세요");
  }
};
export function view(s, u) {
  const { sampleRows, sampleKpis, ...me } = u;
  const docs = s.docs
    .filter((d) => allowed(u, d))
    .map((d) => {
      const r = {
        ...d,
        actions: options(u, d, s.boxes),
        history: d.history.filter(
          (h) =>
            !h.private ||
            u.admin ||
            u.template === "cs" ||
            (h.action === "증빙 추가" && !u.partner),
        ),
      };
      // 브랜드에는 본인이 처리한 기록만 계정으로, 나머지는 담당 구분으로 보여 준다
      if (u.partner) {
        r.history = r.history.map(({ by, note, ...h }) => ({
          ...h,
          by: by === u.id ? by : "담당자",
          ...(/이관|배정/.test(h.action) ? {} : { note }),
        }));
        if (r.creator && r.creator !== u.id) delete r.creator;
      }
      delete r.address;
      delete r.requestedAddress;
      // 매칭에만 쓰는 원본 행에는 배송지 등 고객 정보가 포함된다.
      delete r.raw;
      if (!u.admin && !["billing", "purchasing"].includes(u.template))
        for (const key of ["cost", "discount", "tax", "terms", "supplier"])
          delete r[key];
      if (u.partner || u.template === "warehouse")
        for (const key of [
          "agent",
          "worker",
          "phone",
          "evidence",
          "requester",
          "approver",
          "education",
          "campaign",
        ])
          delete r[key];
      if (u.partner && r.kind === "발주") delete r.price;
      if (u.partner)
        for (const k of [
          "slip",
          "receipt",
          "basket",
          "cartons",
          "lastInspection",
        ])
          delete r[k];
      return r;
    });
  const docIds = new Set(docs.map((x) => x.id));
  const restricted =
    ["warehouse", "logistics"].includes(u.template) && !u.admin;
  const ledger = restricted ? centerLedger(s, u.warehouse) : s;
  const places = Object.fromEntries(
    Object.entries(s.places || {}).filter(
      ([, place]) =>
        !restricted ||
        !u.warehouse ||
        u.warehouse === "*" ||
        place.center === u.warehouse,
    ),
  );
  const destinations = new Set(
    docs.filter((d) => d.state === "이송 중").map((d) => d.dest),
  );
  const items = s.items
    .filter(
      (p) =>
        visible(u, p) &&
        (!["warehouse", "cs"].includes(u.template) ||
          docs.some((d) => d.item === p.id)),
    )
    .map((p) => siteStock(s, p, u.warehouse, ledger));
  const ids = new Set(items.map((x) => x.id));
  // 브랜드에는 수불을 처리한 직원 ID와 단말을 보내지 않는다
  const staff = (x) => {
    if (!u.partner) return x;
    const { actor, device, ...rest } = x;
    return rest;
  };
  const moves = ledger.moves
    .filter(
      (x) =>
        ids.has(x.item) &&
        ((u.template !== "warehouse" && u.template !== "cs") ||
          docIds.has(x.doc)),
    )
    .map(staff);
  const boxes = s.boxes
    .filter((x) => docIds.has(x.doc))
    .map((b) => {
      const r = { ...b };
      if (u.partner) delete r.measured;
      return r;
    });
  const tasks = s.tasks.filter((x) => x.worker === u.id);
  const brands = s.brands
    .filter((b) => u.brand === "*" || u.brand === b.id)
    .map((b) =>
      u.admin || u.template === "billing" ? b : { id: b.id, name: b.name },
    );
  const accounts = u.admin
    ? s.users.map(({ password, photo, ...x }) => ({
        ...x,
        end: s.challenges.find((c) => c.id === x.id)?.end,
      }))
    : [];
  // 지표와 확인할 업무는 화면에 보이는 문서·원장에서 계산한다
  const kpis = metrics(s, u, { docs, items, boxes, accounts, brands });
  let rows = queue(u, docs, items);
  if (u.template === "billing") {
    const invoice = docs
      .filter((d) => d.kind === "정산" && d.amount)
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    const won = (v) => v.toLocaleString("ko-KR") + "원";
    if (invoice?.amount.count !== undefined) {
      const f = invoice.amount;
      rows = [
        [
          "물류비",
          "기본 포장비 " + f.count + "상자",
          won(f.base),
          invoice.state,
          invoice.id,
        ],
        [
          "추가 작업",
          "추가 피킹 수량 " + f.more + "개",
          won(f.extra),
          invoice.state,
          invoice.id,
        ],
        [
          "합계",
          invoice.title || "작업비 합계",
          won(f.total),
          invoice.state,
          invoice.id,
        ],
      ];
    } else if (invoice)
      rows = [
        [
          "정산",
          (invoice.month || "") + " 명세",
          won(invoice.amount.total),
          invoice.state,
          invoice.id,
        ],
        ...rows,
      ].slice(0, 3);
  }
  return {
    me,
    items,
    docs,
    boxes,
    moves,
    holds: ledger.holds.filter((x) => docIds.has(x.doc)).map(staff),
    tasks,
    accounts,
    brands,
    kpis,
    rows,
    locations: s.locations.filter(
      (l) =>
        u.admin ||
        !s.places?.[l] ||
        !["logistics", "warehouse"].includes(u.template) ||
        !u.warehouse ||
        u.warehouse === "*" ||
        s.places[l].center === u.warehouse,
    ),
    places,
    mappings: u.partner ? {} : s.mappings || {},
    // 이송 목적지로 고를 수 있게 직원에게는 모든 센터를 보여 준다. 처리 권한은 업무별로 다시 확인한다.
    centers: (s.centers || []).filter(
      (c) => !u.partner || u.centers.includes(c.id),
    ),
    // 화면과 엑셀에서 담당자를 내부 번호 대신 이름으로 보여 준다. 브랜드에는 본인 이름만 보낸다
    people: Object.fromEntries(
      s.users
        .filter(
          (x) =>
            x.id === u.id ||
            (!u.partner &&
              x.grants.some(
                (g) => g.brand === "*" || u.brand === "*" || g.brand === u.brand,
              )),
        )
        .map((x) => [x.id, x.name]),
    ),
    workers:
      u.admin || u.template === "logistics"
        ? s.users
            .filter(
              (x) =>
                x.active &&
                !x.disabled &&
                x.grants.some(
                  (g) =>
                    g.template === "warehouse" &&
                    (u.admin ||
                      !u.warehouse ||
                      u.warehouse === "*" ||
                      g.warehouse === "*" ||
                      g.warehouse === u.warehouse ||
                      destinations.has(g.warehouse)),
                ),
            )
            .map((x) => ({
              id: x.id,
              centers: x.grants
                .filter((g) => g.template === "warehouse")
                .map((g) => g.warehouse || "*"),
              name:
                x.name +
                " · " +
                x.grants
                  .filter((g) => g.template === "warehouse")
                  .map((g) => g.warehouse + (g.zones ? " " + g.zones : ""))
                  .join(", "),
            }))
        : [],
    notices: s.notices
      .filter((x) => docIds.has(x.doc))
      .map((x) => ({ ...x, read: x.read.includes(u.id) })),
    queue: u.admin ? s.queue : [],
    files: (u.viewer ? [] : s.files)
      .filter(
        (x) =>
          docIds.has(x.doc) &&
          (!x.internal || !u.partner) &&
          x.end > Date.now(),
      )
      .map(({ data, ...x }) => x),
    create: creates.filter((a) => can(u, a)),
    exportable: !u.viewer && u.rights.includes("내보내기"),
    roles: u.admin
      ? templates().map((t) => ({ id: t.id, name: t.roleLabel }))
      : [],
    day: day(),
    clock: process.env.IZ_TEST === "1" ? "2026-12-14T15:00:00+09:00" : now(),
  };
}
const audit = (client, id, actor, a, doc, result) =>
  client.query(
    "insert into iz41.audit(space,actor,action,doc,result) values ($1,$2,$3,$4,$5)",
    [id, actor, a, doc, result],
  );
export async function service(key, a, v = {}, request = "", context = {}) {
  let actor = "비회원";
  const business =
    Object.hasOwn(fields, a) ||
    ["일괄 신청", "일괄 주문", "일괄 저장", "일괄 보류"].includes(a);
  const known =
    business ||
    adminActions.includes(a) ||
    [
      "시연",
      "로그인",
      "재설정",
      "초대 확인",
      "인증 요청",
      "활성화",
      "로그아웃",
      "전환",
      "프로필",
      "조회",
      "파일",
      "내보내기",
      "읽음",
      "감사",
      "원문",
      "대조",
      "추천",
      "피킹 동선",
      "라벨",
      "라벨 인쇄",
      "보고서",
    ].includes(a);
  check(known);
  try {
    return await transaction(
      async (s, c, id) => {
        upgrade(s);
        const u = identity(s, key);
        actor = u?.id || actor;
        if (a === "보고서") {
          check(u);
          return report(view(s, u), v.start || "", v.end || day());
        }
        if (a === "라벨" || a === "라벨 인쇄") {
          check(
            u && ["superadmin", "logistics", "warehouse"].includes(u.template),
          );
          const data = view(s, u);
          check(
            [
              ...data.items.flatMap((i) => [i.sku, ...i.barcodes]),
              ...data.locations,
              ...data.boxes.flatMap((b) => [b.id, b.tracking]),
            ].includes(v.code) &&
              v.code &&
              v.code.length <= 128,
          );
          if (a === "라벨 인쇄") {
            check(v.note && v.note.length <= 100);
            await audit(c, id, actor, a, v.code, v.note);
            return { message: "라벨 출력 이력을 남겼습니다" };
          }
          const png = await bwip.toBuffer({
            bcid: /^[ -~]+$/.test(v.code) ? "code128" : "qrcode",
            text: v.code,
            scale: 3,
            height: 14,
            padding: 10,
            backgroundcolor: "FFFFFF",
          });
          return { src: "data:image/png;base64," + png.toString("base64") };
        }
        if (a === "피킹 동선") {
          check(
            (u && ["logistics", "warehouse"].includes(u.template)) || u?.admin,
          );
          const data = view(s, u);
          return wave(s, u, data.docs, v.until || "");
        }
        if (a === "추천") {
          check(u && !u.partner);
          const p = view(s, u).items.find((x) => x.id === v.item);
          check(p);
          return forecast({
            daily: qty(v.daily, 0),
            lead: qty(v.lead, 0),
            review: qty(v.review, 0),
            scheduled: qty(v.scheduled, 0),
            event: qty(v.event, 0),
            minimum: qty(v.minimum, 0),
            safety: p.safety,
            normal: p.onHand - p.held,
            reserved: p.reserved + p.live,
            packSize: p.pack,
          });
        }
        if (a === "조회") {
          check(u);
          return view(s, u);
        }
        let result = {};
        if (a === "감사") {
          check(u?.admin);
          return (
            await c.query(
              "select * from iz41.audit where space=$1 order by seq desc limit 120",
              [id],
            )
          ).rows;
        }
        if (a === "파일" || a === "내보내기" || a === "읽음" || a === "원문") {
          check(u);
          const data = view(s, u);
          if (a === "파일") {
            check(data.files.some((x) => x.id === v.id));
            result = {
              file:
                s.files.find((x) => x.id === v.id).data ||
                (await fileBody(c, id, v.id)),
            };
          } else if (a === "원문") {
            check(
              (u.admin || u.template === "cs") &&
                data.docs.some((d) => d.id === v.id),
            );
            const d = s.docs.find((d) => d.id === v.id);
            result = {
              address:
                (d.address || "원문 없음") +
                (d.requestedAddress
                  ? " · 변경 요청 배송지 " + d.requestedAddress
                  : ""),
            };
          } else if (a === "내보내기") {
            check(data.exportable);
            result = { docs: data.docs, items: data.items, moves: data.moves };
          } else {
            check(data.notices.some((x) => x.id === v.id));
            const n = s.notices.find((x) => x.id === v.id);
            if (!n.read.includes(u.id)) n.read.push(u.id);
          }
        } else if (business || a === "대조") {
          check(
            u &&
              typeof request === "string" &&
              request.length >= 8 &&
              request.length < 100,
          );
          const prev = await c.query(
            "select result from iz41.receipts where space=$1 and actor=$2 and request=$3",
            [id, actor, request],
          );
          if (prev.rowCount) {
            const r = prev.rows[0].result;
            for (const ref of r.ids) {
              const d = s.docs.find((d) => d.id === ref);
              if (d) check(allowed(u, d));
              const p = s.items.find((p) => p.id === ref);
              if (p) check(visible(u, p));
            }
            return r;
          }
          if (a === "대조") return { pending: true };
          u.device = String(v.device || "PC").slice(0, 40);
          const batch = [
            "일괄 신청",
            "일괄 주문",
            "일괄 저장",
            "일괄 보류",
          ].includes(a);
          const rows = batch ? v.rows : [v];
          check(Array.isArray(rows) && rows.length && rows.length <= 500);
          const ids = [];
          const group = batch ? uid("G") : undefined;
          for (const [index, entry] of rows.entries()) {
            const action = batch
              ? a === "일괄 저장"
                ? "임시 저장"
                : a === "일괄 보류"
                  ? "미등록 주문"
                  : a === "일괄 신청"
                    ? "입고 신청"
                    : "주문 수집"
              : a;
            // 일괄 행도 객체여야 하고, 파일을 뺀 글자 값은 5,000자 이내로 받는다
            check(
              entry &&
                typeof entry === "object" &&
                !Array.isArray(entry) &&
                Object.entries(entry).every(
                  ([k, x]) =>
                    x == null ||
                    ["boolean", "number"].includes(typeof x) ||
                    (typeof x === "string" &&
                      (k === "file" || x.length <= 5000)),
                ),
              "입력을 확인하세요",
            );
            let d;
            try {
              d = apply(s, u, action, { ...entry, group });
            } catch (e) {
              // 여러 행 중 어느 행이 문제인지 알려 준다. 전체 처리는 되돌려진다.
              if (batch && e instanceof Rule)
                throw new Rule(
                  index +
                    1 +
                    "번째 항목" +
                    (entry.external ? "(" + entry.external + ")" : "") +
                    " · " +
                    e.message,
                );
              throw e;
            }
            ids.push(d.id);
            if (entry.file) {
              check(
                ["증빙 추가", "입고 검수", "입고 신청", "임시 저장"].includes(
                  action,
                ),
              );
              const video =
                typeof entry.file === "string" &&
                entry.file.startsWith("data:video/mp4;base64,");
              if (video)
                check(
                  action === "증빙 추가" &&
                    entry.file.length <= 5500000 &&
                    Buffer.from(entry.file.split(",")[1], "base64").toString(
                      "ascii",
                      4,
                      8,
                    ) === "ftyp",
                  "4MB 이하 MP4만 지원합니다",
                );
              const data = video ? entry.file : await imageData(entry.file);
              s.files.push({
                id: uid("IMG"),
                doc: d.id,
                data,
                internal: a === "증빙 추가",
                box: entry.box,
                at: now(),
                end: Date.now() + 2592000000,
              });
            }
          }
          result = { id: ids[0], ids, message: a + " 처리 완료" };
          await c.query(
            "insert into iz41.receipts(space,actor,request,result) values($1,$2,$3,$4)",
            [id, actor, request, result],
          );
        } else {
          if (a === "프로필" && v.photo) {
            check(u);
            v.photo = await imageData(v.photo, true);
          }
          result = auth(s, a, v, key, u, context);
        }
        await audit(
          c,
          id,
          actor,
          a,
          result.id || s.docs.find((d) => d.id === v.id)?.id || null,
          result.error ? "실패" : "처리",
        );
        return result;
      },
      a !== "조회" && a !== "감사",
      space(),
      true,
    );
  } catch (e) {
    if (e instanceof Rule)
      await audit(connect(), space(), actor, a, null, "차단");
    throw e;
  }
}
export async function tick() {
  await transaction((s) => {
    upgrade(s);
    maintain(s);
    s.files = s.files.filter((x) => x.end > Date.now());
    s.challenges = s.challenges.filter((c) => c.end > Date.now());
    for (const j of s.queue
      .filter((x) => ["대기", "재시도 대기"].includes(x.status))
      .slice(0, 25))
      deliver(j, j.mode);
  }, true, space(), true);
}
