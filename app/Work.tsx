"use client";
import { createContext, useContext, useState, useRef, useEffect } from "react";
import { flushSync } from "react-dom";
import { documentGroups } from "../lib/overview.mjs";
import { Camera, Labels } from "./Tools";
import { parseScan, matchesItem } from "../lib/scan.mjs";
import { fields, boxFor, pickingLeft } from "../lib/permissions.mjs";
import { plainNumber } from "../lib/text.mjs";
import { authPrompt, imageFile, readRows } from "./Forms";
import { ask as askText, notice, useModal } from "./Dialog";
import { values } from "./Client";
const labels = {
  center: "센터",
  dest: "도착 센터",
  zone: "구역",
  fromWorker: "기존 담당",
  mergeOrders: "함께 담을 주문 (쉼표 구분)",
  inboundRate: "입고 작업 단가 (개)",
  returnRate: "반품 검수 단가 (개)",
  storageRate: "보관 단가 (개·일)",
  materialRate: "포장 자재 단가 (상자)",
  refundStatus: "판매처 환불 결과",
  refundAmount: "환불 금액",
  policy: "교환 방식",
  exchange: "교환 주문",
  exchangeOrder: "교환 주문",
  returnDoc: "회수 문서",
  workDate: "작업일",
  carried: "이월",
  correction: "정정 대상",
  rateNow: "현재 요율",
  columns: "파일 열 제목 11개 (표준 순서, 쉼표 구분)",
  mergedBox: "합포장 상자",
  order: "연결 주문",
  centers: "보관 센터 (쉼표 구분)",
  contractActions: "허용 업무 (쉼표 구분, 비우면 역할 전체)",
  outside: "계약 센터 밖",
  pendingSku: "미등록 옵션",
  confirmPack: "동봉물 확인",
  provider: "연동 대상",
  operation: "처리 업무",
  deadline: "출고 마감",
  carrier: "택배사",
  pallet: "팔레트 수",
  appointment: "납품 예약",
  packing: "포장 지시",
  slip: "거래명세서 번호",
  receipt: "인수증 번호",
  gift: "사은품 지시",
  insert: "동봉물 지시",
  group: "신청 묶음",
  releaseAt: "유예 종료 시각",
  method: "조립 방법",
  parts: "구성 (SKU*수량,SKU*수량)",
  orders: "주문 건수",
  sales: "판매 인계",
  samples: "샘플·협찬",
  boxCount: "상자 수",
  delay: "배송 예외",
  claims: "상담 건수",
  missing: "누락 문의",
  open: "미해결",
  soon: "30일 이내 기한",
  idle: "체류일",
  revenue: "청구액",
  margin: "공헌이익",
  date: "예정일",
  qty: "수량",
  transport: "운송 방식",
  lot: "LOT",
  expiry: "소비기한",
  phone: "연락처",
  note: "사유·내용",
  worker: "작업자",
  tracking: "운송장",
  scan: "상품 또는 옵션 스캔",
  cartons: "상자 수",
  singles: "낱개 수",
  bad: "파손",
  carton: "상자 식별값",
  serial: "일련번호",
  to: "도착 위치",
  from: "출발 위치",
  count: "실사 수량",
  tags: "RFID 태그 (쉼표 구분)",
  type: "조정 유형",
  external: "외부 주문번호",
  line: "주문상품 번호",
  channel: "판매처 계정·채널",
  paid: "결제",
  address: "시연 배송지",
  version: "변경 버전",
  seller: "셀러",
  broadcast: "방송",
  campaign: "캠페인",
  education: "교육 계정",
  basket: "바구니",
  measured: "실측 g",
  box: "상자",
  delivery: "배송 상태",
  parent: "원문서 번호",
  title: "유형·항목",
  due: "처리 기한",
  priority: "우선순위",
  answer: "결정",
  status: "처리 단계",
  cost: "내부 원가",
  liability: "귀책",
  good: "정상 적치",
  decision: "잔량 판정",
  supplier: "공급처",
  price: "단가",
  discount: "할인",
  tax: "세금",
  terms: "계약 조건",
  brand: "브랜드",
  owner: "소유자",
  name: "명칭",
  sku: "옵션 코드",
  barcode: "바코드 (쉼표 구분)",
  pack: "상자당 수량",
  safety: "안전재고",
  weight: "개당 무게 g",
  size: "규격",
  storage: "보관 조건",
  option: "외부 옵션",
  base: "기본료",
  extra: "추가 단가",
  month: "정산 월",
  delta: "조정량",
  org: "화주",
  contract: "계약 번호",
  end: "종료일",
  mode: "연결 모의",
  expected: "예정",
  arrived: "도착",
  put: "적치",
  short: "미도착",
  acceptanceShort: "정상 인수 부족",
  state: "상태",
  remaining: "예약 잔량",
  handed: "인계",
  received: "입고",
  returns: "반품",
  held: "보류·격리",
  onHand: "보유",
  available: "판매 가능",
  shortage: "부족",
  reserved: "주문 예약",
  live: "행사 예약",
  reason: "사유",
  doc: "문서",
  at: "시각",
  actor: "담당",
  total: "금액",
  pending: "미처리",
  recipient: "수취처",
  reship: "재발송",
  hold: "보류 사유",
  confirmed: "확정 수량",
  inbound: "연결 입고",
  followup: "차이 회신",
  nextDate: "다음 일정",
  item: "상품",
  location: "위치",
  source: "원입고",
  device: "단말",
  prints: "인쇄 횟수",
  shipped: "인계 시각",
  warehouse: "창고",
  refund: "환불",
  carrierChange: "배송지 변경",
  requested: "접수 수량",
  before: "전산 수량",
  id: "번호",
  kind: "구분",
  agent: "상담 담당",
  creator: "작성자",
  start: "시작",
  action: "업무",
  result: "결과",
  by: "처리자",
};
const menus = {
  "창고·재고": "상품·재고",
  "입고 일정": "입고",
  "입고 검수": "입고",
  "입고 신청·내역": "입고",
  "입고 내역": "입고",
  "입고 차이": "입고",
  "주문 검색": "주문",
  "배송 추적": "주문",
  "출고 지시": "주문",
  "배송 예외": "주문",
  "상품 피킹": "주문",
  "포장 검수": "주문",
  "택배 인계": "주문",
  "출고·배송": "주문",
  "출고 내역": "주문",
  "주문·출고": "주문",
  "반품 관리": "반품",
  "회수·반품": "반품",
  "취소·교환": "주문",
  "CS·반품": "상담",
  "CS 처리 현황": "상담",
  재발송: "상담",
  "브랜드 회신": "상담",
  "매입 납기": "발주",
  "위탁 보충": "발주",
  "물류비 마감": "정산",
  "작업 명세": "비용",
  "월별 정산": "정산",
  "계약 요율": "요율",
  "정산·보고서": "정산",
  "정산·손익": "정산",
  "이의 내역": "정산",
  "운임 대조": "비용",
  "적치·이동": "입고",
  "재고 실사": "실사",
  "재고·실사": "실사",
  "화주·계약": "계약",
  "시스템 설정": "연동",
  "작업자 배정": "전체",
  "알림·승인": "알림",
};
const selects = {
  confirmPack: ["미확인", "확인"],
  provider: [
    "공급처",
    "판매처",
    "택배",
    "셀러브릭스",
    "회계",
    "고객 알림",
    "톡톡",
  ],
  operation: [
    "주문 수집",
    "주문 변경",
    "주문 취소",
    "발송 결과",
    "송장 등록",
    "송장 취소",
    "회수",
    "추적",
    "운임",
    "정산",
    "승인된 안내",
    "공급 요청",
  ],
  method: ["선조립", "주문 조립"],
  policy: ["회수 후 출고", "선출고"],
  refundStatus: ["완료", "거절"],
  type: ["감소", "증가", "폐기", "공급처 반송", "소유권 변경"],
  transport: ["차량 배송", "택배", "직접 전달"],
  paid: ["확인", "미확인"],
  delivery: ["집하", "배송 중", "배송 완료", "지연", "미집하", "반송", "분실"],
  priority: ["보통", "긴급"],
  answer: ["승인", "반려"],
  status: ["확인 중", "창고 확인 중", "고객 안내", "종결", "재개"],
  liability: ["당사", "고객", "브랜드", "배송사"],
  decision: ["불량", "재포장", "보류", "반송", "폐기 대기"],
  owner: ["위탁", "자사"],
  mode: ["정상", "오류", "불명"],
};
const kst = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const stamp = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}T.*Z$/.test(value) &&
  Number.isFinite(Date.parse(value))
    ? kst.format(new Date(value))
    : String(value);
// 같은 칸도 업무에 따라 뜻이 다르면 그 업무의 이름으로 보여 준다
const names = {
  "요율 등록": { date: "적용일", base: "기본 포장비 (상자)", extra: "추가 피킹 (개)" },
  "조정 반영": { delta: "조정 금액 (원, 차감은 -)" },
  "보류 해제": { address: "새 배송지 (바꿀 때만)" },
  "계약 조건": { end: "계약 종료일 (비우면 유지)" },
};
const count = (n) => (typeof n === "number" ? n.toLocaleString("ko-KR") : n);
// 담당자·상품·브랜드 번호를 화면과 엑셀에서 같은 이름으로 바꾼다
const nameOf = (data, k, v) => {
  if (["agent", "worker", "actor", "by", "creator", "fromWorker"].includes(k))
    return data?.people?.[v] || v;
  if (k === "item") return data?.items.find((i) => i.id === v)?.name || v;
  if (k === "brand") return data?.brands.find((b) => b.id === v)?.name || v;
  return v;
};
const Names = createContext<any>(null);
// 긴 목록은 100건씩 그려 검색과 스캔이 멈추지 않게 한다. 인쇄할 때는 전체를 펼친다
function Rows({ list, line }) {
  const [shown, show] = useState(100);
  useEffect(() => {
    const all = () => flushSync(() => show(Infinity)),
      back = () => show(100);
    window.addEventListener("beforeprint", all);
    window.addEventListener("afterprint", back);
    return () => {
      window.removeEventListener("beforeprint", all);
      window.removeEventListener("afterprint", back);
    };
  }, []);
  return (
    <>
      {list.slice(0, shown).map(line)}
      {list.length > shown && (
        <button className="soft more" onClick={() => show(shown + 100)}>
          더 보기 · {count(shown)} / {count(list.length)}건
        </button>
      )}
    </>
  );
}
function Fields({ row }) {
  const data = useContext(Names);
  return (
    <dl>
      {Object.entries(row)
        .filter(
          ([k, v]) =>
            labels[k] &&
            v !== null &&
            v !== undefined &&
            v !== "" &&
            typeof v !== "object",
        )
        .map(([k, v]) => (
          <div key={k}>
            <dt>{labels[k]}</dt>
            <dd>
              {typeof v === "boolean"
                ? v
                  ? "예"
                  : "아니요"
                : typeof v === "number"
                  ? v.toLocaleString("ko-KR")
                  : stamp(nameOf(data, k, v))}
            </dd>
          </div>
        ))}
    </dl>
  );
}
function signal(ok) {
  try {
    const c = new AudioContext(),
      osc = c.createOscillator(),
      gain = c.createGain();
    osc.frequency.value = ok ? 850 : 210;
    gain.gain.value = 0.04;
    osc.connect(gain).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.12);
    osc.onended = () => c.close();
    navigator.vibrate?.(ok ? 50 : 200);
  } catch {}
}
function Action({ name, data, run, close, doc, item, warn, open }) {
  const modal = useModal();
  const [file, attach] = useState("");
  const [selectedItem, setSelectedItem] = useState(item);
  // 계약 조건은 고른 화주의 현재 값을 채워, 비워 둔 칸이 기존 조건을 지우지 않게 한다
  const terms = name === "계약 조건";
  const [contract, setContract] = useState(data.brands[0]?.id);
  const party = terms && data.brands.find((b) => b.id === contract);
  const p =
    data.items.find((i) => i.id === (doc?.item || selectedItem)) ||
    data.items[0];
  const boxes = data.boxes.filter((b) => b.doc === doc?.id && boxFor(name, b));
  const c = p?.cells.find(
    (x) =>
      !x.hold &&
      x.center &&
      (!doc?.center || x.center === doc.center) &&
      // 담당 구역이 정해진 작업자에게는 꺼낼 수 있는 선반을 먼저 채운다
      (!data.me.zones?.length ||
        data.me.zones.includes(data.places[x.location]?.zone)),
  );
  const lot = doc?.picked?.[0]?.lot;
  const picked = doc?.picked?.reduce(
    (n, x) => n + (x.lot === lot ? x.qty : 0),
    0,
  );
  const rate = data.brands.find((x) => x.id === p?.brand)?.rates?.at(-1);
  const initial = {
    ...(name === "요율 등록" && {
      inboundRate: rate?.inboundRate,
      returnRate: rate?.returnRate,
      storageRate: rate?.storageRate,
      materialRate: rate?.materialRate,
    }),
    sku: doc?.pendingSku || (doc && p?.sku),
    item: p?.id,
    date: doc?.date || data.day,
    month: data.day.slice(0, 7),
    qty:
      name === "피킹"
        ? Math.min(pickingLeft(doc, boxes), c?.qty ?? Infinity)
        : name === "포장"
          ? picked
          : doc?.pending || doc?.expected || doc?.qty || 1,
    lot: doc?.lot || (name === "포장" ? lot : c?.lot) || "",
    expiry: doc?.expiry,
    bad: 0,
    cartons: 0,
    singles: doc?.expected ? doc.expected - doc.arrived : 1,
    from: c?.location,
    to:
      data.locations.find(
        (l) =>
          data.places[l]?.center === (doc?.dest || doc?.center || "1센터") &&
          (!data.me.zones?.length ||
            data.me.zones.includes(data.places[l].zone)),
      ) || "A-03-02",
    center:
      name === "센터 이송"
        ? data.centers.find((x) => x.id !== c?.center)?.id
        : doc?.center,
    safety: 0,
    pack: 24,
    version: 1,
    line: "1",
    base: data.brands.find((x) => x.id === p?.brand)?.base,
    extra: data.brands.find((x) => x.id === p?.brand)?.extra,
    cost: 0,
    worker: doc?.worker,
    good: doc?.pending,
    paid: name === "보류 해제" ? "미확인" : undefined,
    ...(party && {
      centers: (party.centers || ["1센터"]).join(", "),
      contractActions: party.actions?.join(", "),
      end: party.end,
    }),
  };
  const options = {
    ...selects,
    mode:
      doc?.status === "결과 조회 필요"
        ? ["조회 완료", "미처리 확인"]
        : selects.mode,
    brand: data.brands,
    worker: data.workers.filter(
      (x) =>
        !doc?.center ||
        x.centers.includes("*") ||
        x.centers.includes(doc.dest || doc.center),
    ),
    fromWorker: data.workers,
    center: data.centers
      .filter(
        (c) =>
          name !== "위치 등록" ||
          !data.me.centers?.includes ||
          data.me.centers.includes(c.id),
      )
      .map((c) => ({ id: c.id, name: c.name })),
    box: boxes.map((x) => ({
      id: x.id,
      name: x.id + " · " + x.qty + "개 · " + x.state,
    })),
    item: data.items.map((x) => ({
      id: x.id,
      name:
        x.name +
        " / " +
        x.sku +
        " · " +
        x.owner +
        " · " +
        data.brands.find((b) => b.id === x.brand)?.name,
    })),
  };
  const submit = async (e) => {
    e.preventDefault();
    const f = values(e);
    const r = await run(name, {
      ...f,
      id: doc?.id,
      item: doc?.item || f.item || p?.id,
      file,
    });
    if ("scan" in f || name === "인계") signal(!!r);
    if (r) {
      close();
      if (name === "상품 등록") open("상품·재고", r.id);
      else if (["계약 조건", "계약 등록"].includes(name)) open("계약", r.id);
      else if (name === "위치 등록") open("배치도");
      else if (name !== "채널 매핑" && name !== "재전송") open("상세", r.id);
    }
  };
  return (
    <div
      className="modal"
      ref={modal}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <form
        onSubmit={submit}
        className="panel"
        role="dialog"
        aria-modal="true"
        aria-label={name}
      >
        <div className="between">
          <h2>{name}</h2>
          <button type="button" onClick={close}>
            취소
          </button>
        </div>
        {doc && (
          <p>
            {doc.id} · {doc.item ? p?.name + " / " + p?.sku : doc.option} ·{" "}
            {doc.state}{" "}
            {doc.expected &&
              " / 도착 " + doc.arrived + " / 예정 " + doc.expected}
          </p>
        )}
        {doc?.kind === "주문" && (
          <p className="workProgress">
            주문 {count(doc.qty)}개 · 피킹 중{" "}
            {count(doc.picked.reduce((n, x) => n + x.qty, 0))}개 · 인계{" "}
            {count(doc.handed)}개 · 남은 예약 {count(doc.remaining)}개
          </p>
        )}
        {doc?.mergedBox && ["주소 변경", "재개봉", "취소"].includes(name) && (
          <p className="notice">
            합포장을 해제하고 기존 송장을 취소합니다. 함께 담았던 다른 주문은
            다시 포장해 주세요.
          </p>
        )}
        {name === "포장" && (
          <p>중량 등록 시 상품 합계 + 포장재 20g, 허용 오차 10g</p>
        )}
        <div className="pair">
          {[
            ...(!doc &&
            ![
              "상품 등록",
              "위치 등록",
              "계약 등록",
              "계약 조건",
              "미등록 주문",
              "채널 매핑",
              "구역 이관",
            ].includes(name)
              ? ["item"]
              : []),
            ...fields[name].split(" ").filter(Boolean),
          ].map((k) => (
            <label
              key={
                /^(lot|from|center|base|extra|.*Rate)$/.test(k)
                  ? k + selectedItem
                  : terms && k !== "brand"
                    ? k + contract
                    : k
              }
            >
              {names[name]?.[k] || labels[k]}
              {options[k] ? (
                <select
                  name={k}
                  defaultValue={initial[k]}
                  required
                  onChange={
                    k === "item"
                      ? (e) => setSelectedItem(e.target.value)
                      : terms && k === "brand"
                        ? (e) => setContract(e.target.value)
                        : undefined
                  }
                >
                  {options[k].map((x) => (
                    <option value={x.id || x} key={x.id || x}>
                      {x.name || x}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={k}
                  defaultValue={initial[k]}
                  type={
                    ["releaseAt", "due", "appointment", "deadline"].includes(k)
                      ? "datetime-local"
                      : ["date", "expiry", "end"].includes(k)
                        ? "date"
                        : k === "month"
                          ? "month"
                          : "text"
                  }
                  autoComplete="off"
                  onKeyDown={(e) => {
                    if (k === "scan" && e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.form
                        ?.querySelector<HTMLInputElement>(
                          "input:not([name=scan])",
                        )
                        ?.focus();
                    }
                  }}
                />
              )}
            </label>
          ))}
        </div>
        {["증빙 추가", "입고 검수"].includes(name) && (
          <label>
            사진{name === "증빙 추가" && " 또는 MP4"}
            <input
              type="file"
              accept={name === "증빙 추가" ? "image/*,video/mp4" : "image/*"}
              onChange={async (e) => {
                try {
                  attach(
                    await imageFile(e.target.files![0], name === "증빙 추가"),
                  );
                } catch (e: any) {
                  attach("");
                  warn(e.message);
                }
              }}
            />
          </label>
        )}
        <div className="actions">
          <button className="btn">{name} 확인</button>
        </div>
      </form>
    </div>
  );
}
const standard =
  "화주 ID, 판매처, 주문번호, 행 번호, 외부 옵션, 수량, 결제(확인), 시연 배송지, 버전, 셀러, 방송";
function Orders({ data, run, warn }) {
  const [raw, set] = useState<any[]>([]),
    [header, head] = useState<string[]>([]),
    [mapping, map] = useState("");
  // 저장한 채널 매핑이 있으면 파일의 열 제목으로 표준 순서를 맞춘다
  const columns = data.mappings[mapping]?.columns;
  const index = columns
    ? columns.map((c) => header.findIndex((h) => String(h).trim() === c))
    : null;
  const missing = index ? columns.filter((_, i) => index[i] < 0) : [];
  const list = index
    ? raw.map((r) => index.map((i) => (i < 0 ? "" : r[i])))
    : raw;
  const parsed = list.map(
    ([
      brand,
      channel,
      external,
      line,
      option,
      qty,
      paid,
      address,
      version,
      seller,
      broadcast,
    ]) => {
      qty = plainNumber(qty);
      const matches = data.items.filter(
        (p) =>
          p.brand === brand &&
          (p.id === option || p.sku === option || p.option === option),
      );
      const old = data.docs.find(
        (d) =>
          d.external === external &&
          d.channel === channel &&
          d.line === line &&
          d.brand === brand,
      );
      const item =
        matches.length === 1
          ? matches[0]
          : matches.find((p) => p.id === option);
      const validQty = (v) => Number.isInteger(+v) && +v > 0 && +v <= 100000000;
      const error =
        !brand ||
        !option ||
        !external ||
        !channel ||
        !line ||
        !validQty(qty) ||
        (version && !validQty(version)) ||
        !data.brands.some((b) => b.id === brand)
          ? "필수값 오류"
          : !item
            ? "옵션 또는 소유자 확인"
            : "";
      return {
        error,
        info:
          error ||
          (old
            ? old.version >= +(version || 1)
              ? "중복"
              : "변경 " + old.qty + " → " + qty
            : "신규") + (!address || paid !== "확인" ? " · 보류" : ""),
        item: item?.id,
        channel,
        external,
        line,
        qty,
        paid: paid === "확인" ? "확인" : "미확인",
        address,
        version: version || "1",
        seller,
        broadcast,
      };
    },
  );
  const ready = parsed.filter((x) => !x.error);
  const pending = parsed.filter((x) => x.error === "옵션 또는 소유자 확인");
  const keep = (test) => {
    set(list.filter((_, i) => test(parsed[i])));
    if (columns) head(columns);
    map("");
  };
  return (
    <details className="panel orderFile">
      <summary>주문 파일 미리보기 · CSV / XLSX</summary>
      <a href="/order-template.csv" download>
        주문 양식 다운로드
      </a>
      <p>
        기본 열 순서는 {standard}입니다. 첫 행은 제목입니다. 판매처마다 열
        순서가 다르면 열 매핑을 선택하세요.
      </p>
      <label>
        열 매핑
        <select value={mapping} onChange={(e) => map(e.target.value)}>
          <option value="">기본 순서</option>
          {Object.keys(data.mappings).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {header.length > 0 && (
        <button
          type="button"
          className="soft"
          onClick={async () => {
            const channel = await askText(
              "이 파일의 열 제목을 표준 순서로 저장합니다. 매핑 이름(판매처)을 입력하세요.",
            );
            if (!channel) return;
            const order = await askText(
              "표준 순서(" +
                standard +
                ")대로 파일의 열 제목을 쉼표로 입력하세요.",
              header.join(","),
            );
            if (channel && order)
              run("채널 매핑", { channel, columns: order }).then(
                (r) => r && map(channel),
              );
          }}
        >
          열 매핑 저장
        </button>
      )}
      {missing.length > 0 && (
        <p className="notice">파일에 없는 열 · {missing.join(", ")}</p>
      )}
      <input
        type="file"
        aria-label="주문 파일"
        accept=".csv,.xlsx"
        onChange={async (e) => {
          try {
            const rows = (await readRows(e.target.files![0])).map((row) =>
              row.map((value) => value.trim()),
            );
            if (rows.length < 2 || rows.length > 501)
              throw Error("첫 행 제목 아래에 주문을 1~500행 입력하세요");
            head((rows[0] || []).map(String));
            set(rows.slice(1));
          } catch (error) {
            head([]);
            set([]);
            warn(
              error instanceof Error
                ? error.message
                : "파일을 읽을 수 없습니다",
            );
          }
        }}
      />
      {list.length > 0 && (
        <p role="status">
          반영 가능 {ready.length}건 · 옵션 확인 {pending.length}건 · 입력 오류{" "}
          {list.length - ready.length - pending.length}건
        </p>
      )}
      {parsed.map((x, i) => (
        <details key={i} className="orderRow">
          <summary>
            {i + 2}행 · {x.external} · {x.info}
          </summary>
          <div className="pair">
            {standard.split(", ").map((title, j) => (
              <label key={j}>
                {title}
                <input
                  value={list[i][j] || ""}
                  disabled={!!missing.length}
                  onChange={(e) => {
                    const rows = [...raw];
                    rows[i] = [...rows[i]];
                    rows[i][index ? index[j] : j] = e.target.value;
                    set(rows);
                  }}
                />
              </label>
            ))}
          </div>
        </details>
      ))}
      {list.length > 0 && (
        <button
          className="soft"
          onClick={async () => {
            if (await run("일괄 주문", { rows: ready })) keep((x) => x.error);
          }}
          disabled={!ready.length || !!missing.length}
        >
          정상 행 반영
        </button>
      )}
      {pending.length > 0 && (
        <button
          className="soft"
          disabled={!!missing.length}
          onClick={async () => {
            const rows = list
              .map((r, i) => [r, parsed[i]] as const)
              .filter(([, x]) => x.error === "옵션 또는 소유자 확인")
              .map(([r]) => ({
                brand: r[0],
                channel: r[1],
                external: r[2],
                line: r[3] || "1",
                option: r[4],
                qty: r[5],
                paid: r[6] === "확인" ? "확인" : "미확인",
                address: r[7],
                version: r[8],
                seller: r[9],
                broadcast: r[10],
              }));
            const r = await run("일괄 보류", { rows });
            if (r) keep((x) => x.error !== "옵션 또는 소유자 확인");
          }}
        >
          미등록 옵션 행 보류 후 매칭
        </button>
      )}
    </details>
  );
}
export default function Work(props) {
  return (
    <Names.Provider value={props.data}>
      <Desk {...props} />
    </Names.Provider>
  );
}
function Desk(props) {
  const { data, open, run, page, id, warn } = props,
    { me, items, docs, boxes, moves, holds, accounts, brands, tasks } = data;
  const [tab, choose] = useState(menus[page] || page),
    [query, search] = useState(""),
    [action, show] = useState(""),
    [target, select] = useState<any>(null),
    [image, pic] = useState(""),
    [audit, history] = useState<any[]>([]),
    [period, since] = useState(""),
    [filter, by] = useState(""),
    [question, ask] = useState("");
  const [camera, cam] = useState(false),
    [report, stats] = useState<any[]>([]);
  const [sku, setSku] = useState(
      items.find((i) => i.id === id)?.id || items[0]?.id,
    ),
    [recommend, recalc] = useState<any>(null),
    [route, setRoute] = useState<any>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tab === "감사" && me.admin) run("감사").then((r) => r && history(r));
  }, [tab]);
  const d = docs.find((x) => x.id === id),
    p = d
      ? items.find((x) => x.id === d.item)
      : items.find((x) => x.id === sku) || items[0];
  useEffect(() => {
    recalc(null);
  }, [sku]);
  const stage = page === "처리 현황" ? documentGroups(data).groups[+id] : null;
  const listData = page === "지표" ? data.kpis[+id] : stage;
  const key = query.trim().toLowerCase();
  const matches = (x, term = key) =>
    !term || JSON.stringify(x).toLowerCase().includes(term);
  const matchesDoc = (x, term) =>
    (!period ||
      new Date(Date.parse(x.at) + 32400000).toISOString().slice(0, 10) >=
        period) &&
    (!filter || x.state === filter) &&
    (matches(x, term) ||
      matches(
        boxes.filter((b) => b.doc === x.id || b.docs?.includes(x.id)),
        term,
      ) ||
      matches(items.find((i) => i.id === x.item) || {}, term));
  const filtered = (stage?.list || docs).filter((x) => matchesDoc(x, key));
  const work =
    tab === "상세" && !d
      ? accounts.some((x) => x.id === id)
        ? "계정·권한"
        : tasks.some((x) => x.id === id)
          ? "내 업무"
          : id === "계정·권한"
            ? "계정·권한"
            : id === "정산"
              ? "정산"
              : menus[id] ||
                {
                  "발주 검토": "발주 추천",
                  "작업 배정": "전체",
                  "잔량 확인": "입고",
                  "매입 발주": "발주",
                  "재고 변동": "상품·재고",
                  "인계 관리": "주문",
                  "반품 회수": "반품",
                  "옵션 교환": "상담",
                  "실사 요청": "실사",
                }[id] ||
                "전체"
      : tab;
  const tabs = Array.from(
    new Set([
      "전체",
      "상품·재고",
      ...docs.map((r) => r.kind),
      ...(!me.viewer ? ["알림"] : []),
      ...(!me.partner ? ["내 업무", "배치도", "발주 추천"] : []),
      ...(me.admin || ["logistics", "warehouse"].includes(me.template)
        ? ["피킹 동선"]
        : []),
      ...(me.admin ? ["계정·권한", "계약", "연동", "감사"] : []),
      "보고서",
      "업무 비서",
    ]),
  );
  const direct = ["상품·재고", "창고·재고", "배치도", "발주 추천"].includes(
    work,
  );
  const switchTab = (x) => {
    if (listData || id) open(x);
    else choose(x);
  };
  const go = (a, x = null) => {
    select(x);
    show(a);
  };
  function scan(val = query) {
    if (!val.trim()) return;
    const read = parseScan(val),
      q = read.code;
    if (read.lot)
      warn("LOT " + read.lot + " · " + read.expiry + " " + read.serial);
    const hits = items.filter(
      (i) =>
        matchesItem(i, q, val.trim()) ||
        i.cells.some((c) => c.lot === q || c.lot === val.trim()),
    );
    if (hits.length) {
      setSku(hits[0].id);
      choose("상품·재고");
      signal(true);
      if (hits.length > 1) warn("같은 코드입니다. 소유자를 선택하세요");
    } else {
      choose("전체");
      // 한글 입력 상태로 찍힌 문서·운송장 번호는 영문으로 되돌려 찾는다
      const has = (x) => docs.some((o) => matchesDoc(o, x.trim().toLowerCase()));
      const found = has(val) || has(q);
      signal(found);
      if (!has(val) && found) search(q);
      if (!found) warn("미등록 코드입니다. 상품과 소유자를 확인하세요.");
    }
    input.current?.select();
  }
  const act = (x) =>
    x.actions?.map((a) => (
      <button key={a} className="soft" onClick={() => go(a, x)}>
        {a}
      </button>
    ));
  const line = (x) => (
    <button
      key={x.id}
      className="line documentRow"
      onClick={() => {
        if (accounts.some((a) => a.id === x.id)) open("계정·권한", x.id);
        else if (brands.some((b) => b.id === x.id))
          open(me.admin ? "계약" : "정산", x.id);
        else if (items.some((i) => i.id === x.id)) open("발주 추천", x.id);
        else open("상세", x.id);
      }}
    >
      <strong>{x.id}</strong>
      <span>
        {x.kind}　
        {x.title ||
          x.external ||
          x.name ||
          items.find((i) => i.id === x.item)?.name}
        　{count(x.qty || x.expected || "")}
      </span>
      <em>{x.state || x.billing}</em>
    </button>
  );
  const brandName = (x) => brands.find((b) => b.id === x)?.name || x;
  const events = (arr) =>
    !arr.length ? (
      <p className="empty">내역이 없습니다.</p>
    ) : (
      <Rows
        list={arr}
        line={(x, i) => (
          <section className="panel" key={i}>
            <Fields row={x} />
          </section>
        )}
      />
    );
  const stockMoves = moves.filter((m) => m.item === p?.id),
    sel = filtered.filter(
      (x) =>
        (work === "전체" || x.kind === work) &&
        (page !== "정산" || !id || x.brand === id),
    );
  const exportFile = async () => {
    const r = await run("내보내기");
    if (!r) return;
    const Excel = await import("exceljs");
    const book = new Excel.Workbook();
    for (const [title, rows] of [
      [
        "업무",
        r.docs.filter((x) =>
          (docs.some((o) => o.kind === work) ? sel : filtered).some(
            (o) => o.id === x.id,
          ),
        ),
      ],
      ["재고", r.items.filter((x) => !direct || x.id === p?.id)],
      ["수불부", r.moves.filter((x) => !direct || x.item === p?.id)],
    ] as const) {
      const sheet = book.addWorksheet(title);
      const keys = Object.keys(labels).filter((k) =>
        rows.some(
          (x) =>
            (k === "total" && x.amount) ||
            (x[k] !== undefined && typeof x[k] !== "object"),
        ),
      );
      sheet.addRow(keys.map((k) => labels[k]));
      for (const row of rows)
        sheet.addRow(
          keys.map((k) => {
            const v = row[k] ?? (k === "total" ? row.amount?.total : "") ?? "";
            const goods = k === "item" && items.find((i) => i.id === v);
            // 화면과 같은 이름·한국 시각으로 저장한다
            return goods
              ? goods.name + " / " + goods.sku
              : k === "brand"
                ? brandName(v)
                : typeof v === "boolean"
                  ? v
                    ? "예"
                    : "아니요"
                  : typeof v === "number"
                    ? v
                    : stamp(nameOf(data, k, v));
          }),
        );
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()]));
    link.download = "이즈뷰-물류다.xlsx";
    link.click();
    // 바로 해제하면 일부 브라우저에서 내려받기가 취소된다
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  };
  const accountsView = (
    <section className="panel">
      <a className="btn" href="/admin/accounts/new">
        계정 등록
      </a>
      {accounts
        .filter(
          (u) => (page !== "계정·권한" || !id || id === u.id) && matches(u),
        )
        .map((u) => (
          <div key={u.id} className="line">
            <strong>{u.name}</strong>
            <span>
              {u.email} ·{" "}
              {u.disabled ? "정지" : u.active ? "활성" : "초대 대기"} ·{" "}
              {u.grants
                .map(
                  (g) =>
                    (g.brand === "*" ? "전체 브랜드" : brandName(g.brand)) +
                    " / " +
                    (data.roles.find((t) => t.id === g.template)?.name ||
                      g.template) +
                    " / " +
                    (g.warehouse === "*"
                      ? "전체 센터"
                      : g.warehouse || "1센터") +
                    (g.zones ? " " + g.zones.join(",") + "구역" : "") +
                    (g.limit ? " · 상한 " + g.limit : ""),
                )
                .join(", ")}
            </span>
            {!u.active && (
              <a href={"/admin/accounts/" + u.id + "/invite"}>계정 안내</a>
            )}
            {u.id !== me.id && (
              <>
                <button
                  className="soft"
                  onClick={async () => {
                    const auth = await authPrompt(me);
                    if (auth !== null)
                      run(u.disabled ? "해제" : "정지", {
                        id: u.id,
                        confirm: auth,
                      });
                  }}
                >
                  {u.disabled ? "해제" : "정지"}
                </button>
                <details className="grant">
                  <summary>권한 변경</summary>
                  <form
                    className="grantForm"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const v = values(e);
                      const auth = await authPrompt(me);
                      if (auth !== null)
                        run("권한 변경", {
                          id: u.id,
                          email: u.email,
                          ...v,
                          confirm: auth,
                        });
                    }}
                  >
                    <label>
                      역할
                      <select
                        name="template"
                        aria-label="역할"
                        defaultValue={u.grants[0].template}
                      >
                        {data.roles.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      범위
                      <select
                        name="brand"
                        aria-label="범위"
                        defaultValue={u.grants[0].brand}
                      >
                        <option value="*">전체</option>
                        {brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      사용 기한
                      <input name="until" defaultValue={u.until} type="date" />
                    </label>
                    <label>
                      허용 센터
                      <select
                        name="warehouse"
                        defaultValue={u.grants[0].warehouse || "1센터"}
                      >
                        <option value="*">전체 센터</option>
                        {data.centers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      담당 구역
                      <input
                        name="zones"
                        placeholder="A,B · 비우면 전체"
                        defaultValue={(u.grants[0].zones || []).join(",")}
                      />
                    </label>
                    <label>
                      승인 상한
                      <input
                        name="limit"
                        inputMode="numeric"
                        placeholder="비우면 제한 없음"
                        defaultValue={u.grants[0].limit || ""}
                      />
                    </label>
                    <label>
                      권한
                      <input name="rights" defaultValue={u.grants[0].rights} />
                    </label>
                    <button className="btn">기존 범위 교체</button>
                  </form>
                </details>
              </>
            )}
          </div>
        ))}
    </section>
  );
  return (
    <section className="work">
      <div className="between">
        <h1>
          {d
            ? d.kind + " · " + d.id
            : listData?.label || (tab === (menus[page] || page) ? page : tab)}
        </h1>
        {d && (
          <button className="soft" onClick={() => open(d.kind)}>
            같은 업무 목록
          </button>
        )}
        <button className="back" onClick={() => open()}>
          대시보드로
        </button>
      </div>
      {tab === "상세" && !d && work === "전체" && /^\S+-\S+$/.test(id) && (
        <p className="notice" role="status">
          {id} 내역을 찾을 수 없습니다. 담당이 바뀌었거나 볼 수 없는
          문서입니다. 아래 전체 내역에서 확인하세요.
        </p>
      )}
      {!d && (
        <>
          <form
            className="actions filters"
            onSubmit={(e) => {
              e.preventDefault();
              if (!listData) scan();
            }}
          >
            <input
              ref={input}
              aria-label="통합 검색"
              placeholder="상품 코드, LOT, 주문, 운송장 조회"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button className="btn">조회</button>
            {!listData && (
              <button className="soft" type="button" onClick={() => cam(true)}>
                카메라
              </button>
            )}
            {page !== "지표" && (
              <>
                <input
                  aria-label="시작일"
                  type="date"
                  value={period}
                  onChange={(e) => {
                    since(e.target.value);
                    stats([]);
                  }}
                />
                <select
                  aria-label="상태"
                  value={filter}
                  onChange={(e) => by(e.target.value)}
                >
                  <option value="">전체 상태</option>
                  {Array.from(new Set<string>(docs.map((x) => x.state))).map(
                    (x) => (
                      <option key={x}>{x}</option>
                    ),
                  )}
                </select>
              </>
            )}
            {(query || period || filter) && (
              <button
                type="button"
                className="soft reset"
                onClick={() => {
                  search("");
                  since("");
                  by("");
                  stats([]);
                  input.current?.focus();
                }}
              >
                초기화
              </button>
            )}
          </form>
          <div className="actions workTabs" role="group" aria-label="업무 분류">
            <select
              aria-label="업무 분류 선택"
              value={tabs.includes(work) ? work : ""}
              onChange={(e) => switchTab(e.target.value)}
            >
              <option value="" disabled>
                업무 분류 선택
              </option>
              {tabs.map((x) => (
                <option key={x} value={x}>
                  업무 분류 · {x}
                </option>
              ))}
            </select>
            {tabs.map((x) => (
              <button
                key={x}
                aria-pressed={work === x}
                className={work === x ? "btn" : "soft"}
                onClick={() => switchTab(x)}
              >
                {x}
              </button>
            ))}
          </div>
          {(data.create.length > 0 || data.exportable) && (
            <div className="actions">
              {me.partner && data.create.includes("입고 신청") && (
                <a className="btn" href="/brand/inbound/new">
                  입고 신청
                </a>
              )}
              {data.create.length > 0 && (
                <select
                  aria-label="새 업무"
                  value=""
                  onChange={(e) => go(e.target.value)}
                >
                  <option value="">새 업무 선택</option>
                  {data.create
                    .filter(
                      (x) =>
                        !["입고 신청", "임시 저장"].includes(x) || !me.partner,
                    )
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              )}
              {data.exportable && (
                <button className="soft" onClick={exportFile}>
                  엑셀 저장
                </button>
              )}
              <button className="soft" onClick={() => window.print()}>
                인쇄
              </button>
            </div>
          )}
          {data.create.includes("주문 수집") &&
            ["주문", "전체"].includes(work) && <Orders {...props} />}
        </>
      )}
      {stage ? (
        <section className="panel">
          <h2>
            {stage.label} · {filtered.length}건
          </h2>
          <Rows list={filtered} line={line} />
          {!filtered.length && <p>조건에 맞는 문서가 없습니다.</p>}
        </section>
      ) : listData ? (
        <section className="panel">
          <h2>
            {listData.label} · {listData.value}
          </h2>
          {me.partner ? (
            <>
              {items
                .filter((i) => matches(i))
                .map((p) => (
                  <details
                    key={p.id}
                    className="itemEvidence"
                    open={items.length === 1}
                  >
                    <summary>
                      {p.name} · {p.sku}　
                      {p[
                        ["received", "handed", "onHand", "available"][+id]
                      ].toLocaleString("ko-KR")}
                      개
                    </summary>
                    <Fields row={{ ...p, brand: brandName(p.brand) }} />
                    {id === "3" && (
                      <>
                        <p>
                          보유 {p.onHand} − 보류 {p.held} − 주문 예약{" "}
                          {p.reserved} − 행사 {p.live} − 안전재고 {p.safety}
                        </p>
                        {events(holds.filter((h) => h.item === p.id).toReversed())}
                      </>
                    )}
                    <Rows
                      list={moves
                      .filter((m) => m.item === p.id)
                      .filter((x) =>
                        id === "0"
                          ? ["입고", "검수 취소"].includes(x.reason)
                          : id === "1"
                            ? x.reason === "인계"
                            : true,
                      )
                      .toReversed()}
                      line={(m) => (
                        <button
                          key={m.id}
                          className="line"
                          onClick={() => open("상세", m.doc)}
                        >
                          {m.doc} · {m.reason} · {count(m.qty)}개 · {m.lot} ·{" "}
                          {stamp(m.at)}
                        </button>
                      )}
                    />
                  </details>
                ))}
              {!items.some((i) => matches(i)) && (
                <p>조건에 맞는 상품이 없습니다.</p>
              )}
            </>
          ) : listData.list.some((x) => matches(x)) ? (
            <Rows list={listData.list.filter((x) => matches(x))} line={line} />
          ) : (
            <p>조건에 맞는 내역이 없습니다.</p>
          )}
        </section>
      ) : d ? (
        <>
          <section className="panel">
            <h2>
              {p ? p.name + " · " + p.sku : d.option || d.kind} / {d.owner}
            </h2>
            {d.pendingSku && (
              <p className="notice">
                미등록 상태입니다. 다시 제출할 때 등록된 옵션을 입력하세요.
              </p>
            )}
            <Fields
              row={{ ...d, brand: brandName(d.brand), item: p?.name || d.item }}
            />
            <Labels {...{ run, data, p, doc: d, warn }} />
            <div className="actions">
              {act(d)}
              {d.parent && docs.some((x) => x.id === d.parent) && (
                <button
                  className="soft"
                  onClick={() => open("상세", d.parent)}
                >
                  원문서 열기
                </button>
              )}
              {d.kind === "주문" && (me.admin || me.template === "cs") && (
                <button
                  className="soft"
                  onClick={async () => {
                    const r = await run("원문", { id: d.id });
                    if (r) await notice(r.address);
                  }}
                >
                  배송지 원문
                </button>
              )}
              <button className="soft" onClick={() => window.print()}>
                인쇄
              </button>
            </div>
            {d.amount && (
              <>
                <h2>명세 합계 {d.amount.total.toLocaleString()}원</h2>
                <details>
                  <summary>작업 근거 {d.lines.length}건</summary>
                  {events(d.lines)}
                </details>
              </>
            )}
            {data.files
              .filter((x) => x.doc === d.id)
              .map((x) => (
                <button
                  className="soft"
                  key={x.id}
                  onClick={async () => {
                    const r = await run("파일", { id: x.id });
                    if (r) pic(r.file);
                  }}
                >
                  증빙 {x.box || x.id}
                </button>
              ))}
            {image &&
              (image.startsWith("data:video/") ? (
                <video style={{ maxWidth: "100%" }} controls src={image} />
              ) : (
                <img alt="업무 증빙" src={image} />
              ))}
            {docs
              .filter(
                (x) =>
                  x.parent === id ||
                  (d.group && x.group === d.group && x.id !== id),
              )
              .map(line)}
          </section>
          <h2>상자와 운송장</h2>
          {events(boxes.filter((b) => b.doc === id || b.docs?.includes(id)))}
          <h2>처리 이력</h2>
          {events([
            ...d.history,
            ...moves.filter((x) => x.doc === id),
            ...holds.filter((x) => x.doc === id),
          ])}
        </>
      ) : work === "계정·권한" && me.admin ? (
        accountsView
      ) : work === "계약" && me.admin ? (
        <>
          <button className="btn" onClick={() => go("계약 조건")}>
            보관 센터·허용 업무 변경
          </button>
          {events(
            brands
              .filter(
                (b) => (page !== "계약" || !id || b.id === id) && matches(b),
              )
              .map((b) => ({
                ...b,
                centers: (b.centers || ["1센터"]).join(", "),
                contractActions: b.actions?.join(", ") || "역할 전체",
                rateNow: (() => {
                  const r = (b.rates || []).at(-1);
                  return r
                    ? r.date +
                        " 기준 · 상자 " +
                        r.base +
                        " / 추가 " +
                        r.extra +
                        " / 입고 " +
                        r.inboundRate +
                        " / 반품 " +
                        r.returnRate +
                        " / 보관 " +
                        r.storageRate +
                        " / 자재 " +
                        r.materialRate +
                        "원"
                    : "기본 " + b.base + " / " + b.extra + "원";
                })(),
              })),
          )}
        </>
      ) : work === "감사" && me.admin ? (
        events(audit.map((x) => ({ ...x, at: x.stamp })))
      ) : work === "연동" && me.admin ? (
        <section className="panel">
          <h2>로컬 모의 연동 · 실제 발송 꺼짐</h2>
          <button className="btn" onClick={() => go("연동 시험")}>
            모의 요청 만들기
          </button>
          <p>판매처 · 셀러브릭스 · 공급처 · 택배 · 회계 · 고객 안내</p>
          <button
            className="soft"
            onClick={async () => {
              const hours = await askText("초대 유효 시간", "24");
              if (hours === null) return;
              const auth = await authPrompt(me);
              if (auth !== null) run("초대 기한", { hours, confirm: auth });
            }}
          >
            초대 기한 변경
          </button>
          {data.queue.length === 0 && <p>전송 대기 중인 작업이 없습니다.</p>}
          {data.queue.map((x) => (
            <div className="line" key={x.id}>
              {x.id} · {x.status} · {x.tries}회
              {x.status !== "모의 완료" && (
                <button onClick={() => go("재전송", x)}>
                  결과 대조 및 재전송
                </button>
              )}
            </div>
          ))}
        </section>
      ) : work === "알림" ? (
        <section className="panel">
          {!data.notices.length && "새 알림이 없습니다."}
          {data.notices.map((n) => (
            <button
              key={n.id}
              className="line"
              onClick={async () => {
                await run("읽음", { id: n.id });
                open("상세", n.doc);
              }}
            >
              {n.read ? "읽음" : "미확인"} · {n.action} · {n.doc} ·{" "}
              {stamp(n.at)}
            </button>
          ))}
        </section>
      ) : work === "내 업무" ? (
        <section className="panel">
          {!tasks.length && <p>배정된 작업이 없습니다.</p>}
          {tasks
            .filter((t) => matches(t))
            .map((t) => (
              <div key={t.id} className="line">
                <span>
                  {t.title} · {t.state}
                </span>
                {t.state !== "완료" && (
                  <button
                    className="soft"
                    onClick={() =>
                      run(t.state === "진행 중" ? "작업 완료" : "작업 시작", {
                        id: t.id,
                      })
                    }
                  >
                    {t.state === "진행 중" ? "완료" : "시작"}
                  </button>
                )}
              </div>
            ))}
        </section>
      ) : work === "피킹 동선" ? (
        <section className="panel">
          <h2>일괄 피킹 동선 · 선기한·선입 순서</h2>
          <form
            className="actions"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = values(e);
              const r = await run("피킹 동선", { until: f.until });
              if (r) setRoute(r);
            }}
          >
            <label>
              출고 마감까지
              <input name="until" type="datetime-local" />
            </label>
            <button className="btn">동선 만들기</button>
          </form>
          {route && (
            <>
              <p>
                주문 {route.orders}건 · {route.units}개 · 정지 위치{" "}
                {route.route.length}곳
              </p>
              <h3>바구니</h3>
              <div className="actions">
                {route.baskets.map((b) => (
                  <button
                    key={b.id}
                    className="soft"
                    onClick={() => open("상세", b.id)}
                  >
                    바구니 {b.basket} · {b.id} · {b.qty}개
                  </button>
                ))}
              </div>
              <h3>이동 순서</h3>
              {route.route.map((x, i) => (
                <div key={i} className="line">
                  <strong>
                    {i + 1}. {x.location}
                  </strong>
                  <span>
                    {x.name} / {x.sku} · LOT {x.lot}
                    {x.expiry && " · " + x.expiry} · {x.qty}개 ·{" "}
                    {x.orders
                      .map((o) => "바구니 " + o.basket + " " + o.qty + "개")
                      .join(", ")}
                  </span>
                </div>
              ))}
              {route.short.length > 0 && (
                <p className="notice">
                  담당 센터·구역 안 재고 부족 ·{" "}
                  {route.short.map((x) => x.id + " " + x.qty + "개").join(", ")}
                </p>
              )}
              {!route.orders && <p>마감 안에 피킹할 예약 주문이 없습니다.</p>}
            </>
          )}
        </section>
      ) : direct && p ? (
        <>
          <section className="panel">
            <select
              value={sku}
              aria-label="상품과 소유자"
              onChange={(e) => setSku(e.target.value)}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} / {i.sku} · {i.owner} ·{" "}
                  {brands.find((b) => b.id === i.brand)?.name}
                </option>
              ))}
            </select>
            <h3>재고와 판매 가능량 · 개</h3>
            <Fields row={{ ...p, brand: brandName(p.brand) }} />
            <Labels key={p.id} {...{ run, data, p, doc: null, warn }} />
            <h3>보관 위치 · 선기한 순</h3>
            <div className="actions">
              {(work === "배치도"
                ? data.locations.flatMap((l) =>
                    p.cells.some((x) => x.location === l)
                      ? p.cells.filter((x) => x.location === l)
                      : [
                          {
                            location: l,
                            qty: 0,
                          },
                        ],
                  )
                : p.cells
              ).map((x, i) => (
                <article key={i} className="slot">
                  <strong>{x.location}</strong>
                  {data.places[x.location] && (
                    <small>
                      {" "}
                      {data.places[x.location].center} ·{" "}
                      {data.places[x.location].zone}구역
                    </small>
                  )}
                  <p>
                    {x.lot} {count(x.qty)}개 ·{" "}
                    {x.hold ? "보류" : x.qty ? "보관" : "빈 칸"}
                  </p>
                  {x.expiry}
                  <progress max="1000" value={x.qty} /> {x.qty / 10}%
                </article>
              ))}
            </div>
            <p>예시 위치 용량 1,000개 · {p.barcodes.join(" / ")}</p>
          </section>
          {work === "발주 추천" && (
            <form
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await run("추천", { ...values(e), item: p.id });
                if (r) recalc(r);
              }}
            >
              <h2>발주량 계산</h2>
              <div className="pair">
                {[
                  ["daily", "하루 판매", 40],
                  ["lead", "납기", 5],
                  ["review", "검토 주기", 3],
                  ["scheduled", "확정 입고", 0],
                  ["minimum", "최소 주문", 0],
                  ["event", "방송 예정", 0],
                ].map(([k, label, v]) => (
                  <label key={k}>
                    {label}
                    <input
                      type="number"
                      name={String(k)}
                      min="0"
                      defaultValue={v}
                    />
                  </label>
                ))}
              </div>
              <button className="btn">계산</button>
              {recommend && (
                <p>
                  목표 {recommend.target}개 − 가용 {recommend.usable}개 · 추천{" "}
                  {recommend.suggested}개 /{" "}
                  {recommend.days == null
                    ? "소진일 산정 불가"
                    : "소진까지 " + Math.max(0, recommend.days) + "일"}{" "}
                  {recommend.urgent && "긴급 보충"}
                </p>
              )}
            </form>
          )}
          <h2>재고 수불부 · 최근 순</h2>
          <Rows
            list={stockMoves.toReversed()}
            line={(m) => (
              <button
                className="line"
                key={m.id}
                onClick={() => open("상세", m.doc)}
              >
                {m.reason} · {count(m.qty)}개 · {m.from || "외부"} →{" "}
                {m.to || "외부"} · {m.doc} · {m.lot}
              </button>
            )}
          />
          {events(holds.filter((h) => h.item === sku).toReversed())}
        </>
      ) : ["업무 비서", "보고서", "손익 분석"].includes(work) ? (
        <section className="panel">
          <h2>
            {work} · {period ? period + " 이후" : "전체 기간"}
          </h2>
          <button
            className="soft"
            onClick={async () => {
              const result = await run("보고서", { start: period });
              if (result) stats(result);
            }}
          >
            기간별 실적 집계
          </button>
          {report.map((r, i) => (
            <div key={i}>
              <Fields row={r} />
              {Object.entries(r.byChannel).map(([k, v]) => (
                <p key={k}>
                  {k} · {String(v)}개
                </p>
              ))}
            </div>
          ))}
          {work === "업무 비서" && (
            <>
              <p>로컬 규칙 기반 · 생성 모델 미사용</p>
              <input
                aria-label="질문"
                value={question}
                placeholder="재고, 누락 문의, 상담 답변 또는 주간 보고"
                onChange={(e) => ask(e.target.value)}
              />
            </>
          )}
          {/누락|상담/.test(question) ? (
            <>
              <p>
                누락 문의{" "}
                {filtered.filter((x) => x.title?.includes("누락")).length}건 ·
                증감 원인은 이전 기간 및 포장 증빙 대조가 필요합니다.
              </p>
              <p>
                답변 초안　주문과 상자별 포장 기록을 확인한 후 처리 일정을
                안내드리겠습니다.
              </p>
              <Rows
                list={filtered.filter((x) => x.kind === "상담")}
                line={line}
              />
            </>
          ) : (
            <>
              <p>
                주문 {filtered.filter((x) => x.kind === "주문").length}건 · 상담{" "}
                {filtered.filter((x) => x.kind === "상담").length}건 · 반품{" "}
                {filtered.filter((x) => x.kind === "반품").length}건
              </p>
              {items.map((i) => (
                <p key={i.id}>
                  {i.name} · {i.owner} / 현재 보유 {count(i.onHand)}개 · 판매 가능{" "}
                  {count(i.available)}개 · 부족 {count(i.shortage)}개
                </p>
              ))}
              {(me.admin || me.template === "billing") && (
                <p>
                  작업 공헌이익{" "}
                  {filtered
                    .filter((x) => x.kind === "비용")
                    .reduce((n, x) => n + x.total - x.cost, 0)
                    .toLocaleString()}
                  원
                </p>
              )}
              <Rows list={filtered} line={line} />
            </>
          )}
        </section>
      ) : (
        <section className="panel">
          <h2>
            {work} · {sel.length}건
          </h2>
          <Rows list={sel} line={line} />
          {!sel.length && (
            <p>
              조건에 맞는 내역이 없습니다. 전체 내역 또는 새 업무를 선택하세요.
            </p>
          )}
        </section>
      )}
      {camera && (
        <Camera
          accept={(val) => {
            search(val);
            scan(val);
          }}
          close={() => cam(false)}
          warn={warn}
        />
      )}
      {action && (
        <Action
          {...props}
          name={action}
          item={sku}
          doc={target}
          close={() => show("")}
        />
      )}
    </section>
  );
}
