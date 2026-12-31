// 원장과 업무 문서를 공간별 테이블에 나눠 저장한다.
// 업무 규칙은 기존처럼 하나의 상태 객체를 다루고, 저장할 때 바뀐 행만 반영한다.
// 수불(moves)과 예약 증감(holds)은 추가만 허용한다.
import { stock, sum } from "./core.mjs";
const text = (k) => (x) => (x[k] == null ? null : String(x[k]));
export const tables = {
  items: {
    order: "asc",
    cols: { brand: text("brand"), owner: text("owner"), sku: text("sku") },
  },
  docs: {
    order: "desc",
    cols: {
      kind: text("kind"),
      brand: text("brand"),
      owner: text("owner"),
      item: text("item"),
      center: text("center"),
      state: text("state"),
    },
  },
  moves: {
    order: "asc",
    append: true,
    cols: {
      item: text("item"),
      lot: text("lot"),
      from_loc: (x) => x.from || null,
      to_loc: (x) => x.to || null,
      qty: (x) => x.qty,
      reason: text("reason"),
      doc: text("doc"),
    },
    types: { qty: "integer" },
  },
  holds: {
    order: "asc",
    append: true,
    anonymous: true,
    cols: {
      doc: text("doc"),
      item: text("item"),
      qty: (x) => x.qty,
      live: (x) => !!x.live,
    },
    types: { qty: "integer", live: "boolean" },
  },
  boxes: {
    order: "asc",
    cols: {
      doc: text("doc"),
      tracking: (x) => (x.tracking ? String(x.tracking) : null),
      state: text("state"),
    },
  },
  files: { order: "asc", cols: { doc: text("doc") } },
};
export const names = Object.keys(tables);
export const schema = `
CREATE TABLE IF NOT EXISTS iz41.items (space text not null, id text not null, seq bigint not null, brand text not null, owner text not null, sku text not null, data jsonb not null, primary key(space,id), unique(space,brand,owner,sku));
CREATE TABLE IF NOT EXISTS iz41.docs (space text not null, id text not null, seq bigint not null, kind text not null, brand text, owner text, item text, center text, state text, data jsonb not null, primary key(space,id));
CREATE INDEX IF NOT EXISTS docs_state ON iz41.docs(space, kind, state);
CREATE INDEX IF NOT EXISTS docs_item ON iz41.docs(space, item);
CREATE TABLE IF NOT EXISTS iz41.moves (space text not null, id text not null, seq bigint not null, item text not null, lot text not null, from_loc text, to_loc text, qty integer not null check (qty > 0), reason text not null, doc text, data jsonb not null, primary key(space,id), check (from_loc is not null or to_loc is not null), check (from_loc is distinct from to_loc));
CREATE INDEX IF NOT EXISTS moves_item ON iz41.moves(space, item, lot);
CREATE TABLE IF NOT EXISTS iz41.holds (space text not null, id text not null, seq bigint not null, doc text not null, item text not null, qty integer not null check (qty <> 0), live boolean not null, data jsonb not null, primary key(space,id));
CREATE INDEX IF NOT EXISTS holds_doc ON iz41.holds(space, doc);
CREATE TABLE IF NOT EXISTS iz41.boxes (space text not null, id text not null, seq bigint not null, doc text not null, tracking text, state text, data jsonb not null, primary key(space,id), unique(space,tracking));
CREATE TABLE IF NOT EXISTS iz41.files (space text not null, id text not null, seq bigint not null, doc text, data jsonb not null, primary key(space,id));
`;
const keyOf = (t, x, i) => (tables[t].anonymous ? "H" + i : x.id);
// 이전 전후 대조에 쓰는 합계: 상품별 수량과 문서·원장 건수, 청구 합계
export function totals(s) {
  return {
    items: s.items.map((p) => {
      const x = stock(s, p);
      return [p.id, x.onHand, x.held, x.reserved, x.live, x.available];
    }),
    counts: names.map((t) => [t, s[t].length]),
    billed: sum(
      s.docs.filter((d) => d.kind === "정산"),
      (d) => d.amount?.total || 0,
    ),
  };
}
// 증빙 사진·영상 원본 하나를 꺼낸다
export async function fileBody(c, id, file) {
  const { rows } = await c.query(
    "SELECT data->>'data' AS body FROM iz41.files WHERE space=$1 AND id=$2",
    [id, file],
  );
  return rows[0]?.body;
}
// lean이면 증빙 원본을 빼고 읽는다. 증빙이 쌓여도 조회와 처리가 느려지지 않는다
export async function load(c, id, data, lean = false) {
  if (!data.split) return { s: data, snap: null };
  const s = { ...data };
  delete s.split;
  const snap = {};
  for (const t of names) {
    const { rows } = await c.query(
      `SELECT id, seq, ${lean && t === "files" ? "data - 'data' AS data" : "data"} FROM iz41.${t} WHERE space=$1 ORDER BY seq ${tables[t].order}`,
      [id],
    );
    s[t] = rows.map((r) => r.data);
    snap[t] = {
      max: rows.reduce((n, r) => Math.max(n, Number(r.seq)), 0),
      rows: new Map(
        rows.map((r) => [r.id, [JSON.stringify(r.data), Number(r.seq)]]),
      ),
    };
  }
  return { s, snap };
}
async function upsert(c, id, t, list) {
  if (!list.length) return;
  const def = tables[t];
  const cols = Object.keys(def.cols);
  const cast = (k) => (def.types?.[k] ? "::" + def.types[k] : "");
  const payload = list.map(({ key, seq, x }) => {
    const row = { id: key, seq, data: x };
    for (const k of cols) row[k] = def.cols[k](x);
    return row;
  });
  const select = cols.map((k) => `(r->>'${k}')${cast(k)}`).join(", ");
  const update = ["data", ...cols].map((k) => `${k}=excluded.${k}`).join(", ");
  await c.query(
    `INSERT INTO iz41.${t} (space, id, seq, data, ${cols.join(", ")})
     SELECT $1, r->>'id', (r->>'seq')::bigint, r->'data', ${select}
     FROM jsonb_array_elements($2::jsonb) r
     ON CONFLICT (space, id) DO UPDATE SET ${update}`,
    [id, JSON.stringify(payload)],
  );
}
// 바뀐 행만 기록한다. snap이 없으면(이전 형식) 전체를 옮기고 대조한다.
export async function save(c, id, s, snap) {
  for (const t of names) {
    const def = tables[t],
      list = s[t] || [];
    const before = snap?.[t]?.rows || new Map(),
      seen = new Set();
    const changed = [];
    let next = snap?.[t]?.max || 0;
    const fresh = list.filter((x, i) => !before.has(keyOf(t, x, i)));
    // 문서는 최신이 앞에 오므로 앞쪽 새 문서에 큰 순번을 준다
    const order =
      def.order === "desc" ? new Map(fresh.map((x, i) => [x, fresh.length - i])) : null;
    list.forEach((x, i) => {
      const key = keyOf(t, x, i);
      if (seen.has(key)) throw Error(t + " 식별자 중복 " + key);
      seen.add(key);
      const json = JSON.stringify(x);
      if (!before.has(key))
        changed.push({ key, x, seq: order ? next + order.get(x) : ++next });
      else if (before.get(key)[0] !== json) {
        if (def.append) throw Error("원장 기록은 수정할 수 없습니다 · " + key);
        // 원본을 빼고 읽은 증빙을 덮어쓰면 사진이 사라진다
        if (t === "files" && x.data === undefined)
          throw Error("증빙 원본 없이 수정할 수 없습니다 · " + key);
        changed.push({ key, x, seq: before.get(key)[1] });
      }
    });
    if (order) next += fresh.length;
    const gone = [...before.keys()].filter((k) => !seen.has(k));
    if (gone.length) {
      if (def.append) throw Error("원장 기록은 삭제할 수 없습니다");
      await c.query(`DELETE FROM iz41.${t} WHERE space=$1 AND id = ANY($2)`, [
        id,
        gone,
      ]);
    }
    await upsert(c, id, t, changed);
  }
  const rest = { ...s, split: 2 };
  for (const t of names) delete rest[t];
  await c.query(
    "UPDATE iz41.state SET data=$1, revision=revision+1 WHERE id=$2",
    [rest, id],
  );
  if (!snap) {
    // 이전 형식에서 처음 옮길 때: 다시 읽어 수량이 같은지 확인한다
    const reread = await load(c, id, rest);
    const a = JSON.stringify(totals(s)),
      b = JSON.stringify(totals(reread.s));
    if (a !== b) throw Error("테이블 이전 전후 수량 불일치");
  }
}
