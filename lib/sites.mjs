// 센터·구역 모델. 선반 위치는 한 센터와 한 구역에 속하고,
// 입고장·인계 대기 같은 작업 위치는 센터 구분 없이 문서의 센터를 따른다.
export const virtual = [
  "입고장",
  "인계 대기",
  "격리대",
  "반품대",
  "피킹장",
  "보류",
  "이송 중",
];
export const defaultCenters = () => [
  { id: "1센터", name: "1센터 · 김포" },
  { id: "2센터", name: "2센터 · 이천" },
];
const zoneOf = (loc) => String(loc).split("-")[0];
export function place(s, loc) {
  if (!loc || virtual.includes(loc)) return null;
  return (
    s.places?.[loc] || { center: "1센터", zone: zoneOf(loc), capacity: 1000 }
  );
}
export const centerOf = (s, loc) => place(s, loc)?.center || null;
// 문서·상품·계약에서 쓸 센터 목록
export const centerIds = (s) => (s.centers || defaultCenters()).map((c) => c.id);
// 계정이 이 선반을 다룰 수 있는지: 센터와 담당 구역의 교집합
export function reachable(u, s, loc) {
  const p = place(s, loc);
  if (!p || u.admin) return true;
  if (u.warehouse && u.warehouse !== "*" && p.center !== u.warehouse)
    return false;
  return !u.zones?.length || u.zones.includes(p.zone);
}
// 저장된 시연 원장을 현재 구조로 올린다. 여러 번 호출해도 결과가 같다.
export function upgrade(s) {
  if ((s.schema || 1) < 2) toCenters(s);
  if (s.schema < 3) {
    // 작업별 자동 요율 이력. 라온뷰티 계약에 예시 단가를 둔다
    for (const b of s.brands)
      b.rates ??= [
        {
          date: "2026-01-01",
          base: b.base ?? 900,
          extra: b.extra ?? 100,
          inboundRate: b.id === "A" ? 30 : 0,
          returnRate: b.id === "A" ? 500 : 0,
          storageRate: b.id === "A" ? 1 : 0,
          materialRate: 0,
        },
      ];
    s.schema = 3;
  }
  if (s.schema < 4) {
    // 시안 숫자용 가상 작업 제거. 직접 시작·완료한 작업은 남긴다
    s.tasks = s.tasks.filter(
      (t) =>
        t.start ||
        !/^(superadmin|logistics|warehouse|cs|purchasing)-\d+-\d+$/.test(t.id),
    );
    s.schema = 4;
  }
  return s;
}
function toCenters(s) {
  s.centers ??= defaultCenters();
  s.places ??= {};
  for (const l of s.locations)
    if (!virtual.includes(l) && !s.places[l])
      s.places[l] = { center: "1센터", zone: zoneOf(l), capacity: 1000 };
  for (const l of ["E-01-01", "E-02-01"]) {
    if (!s.locations.includes(l)) s.locations.push(l);
    s.places[l] ??= { center: "2센터", zone: "E", capacity: 1000 };
  }
  for (const b of s.brands)
    b.centers ??= b.id === "A" ? ["1센터", "2센터"] : ["1센터"];
  for (const d of s.docs) d.center ??= "1센터";
  for (const p of s.items) p.warehouse ??= "1센터";
  s.schema = 2;
}
