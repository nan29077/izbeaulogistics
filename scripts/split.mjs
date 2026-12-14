// 시연 공간을 문서별 테이블로 옮기고 이전 전후 수량을 대조해 출력한다.
// 같은 결과가 나오지 않으면 트랜잭션 전체를 되돌린다. 여러 번 실행해도 안전하다.
process.env.IZ_PREVIEW = "1";
const { connect, migrate, transaction, space } = await import("../lib/db.mjs");
const { totals } = await import("../lib/store.mjs");
await migrate();
const id = space();
const row = (
  await connect().query("select data from iz41.state where id=$1", [id])
).rows[0];
if (!row) throw Error("pnpm setup:local 필요");
const before = row.data.split ? null : totals(row.data);
if (before) await transaction(() => {}, true, id);
const after = await transaction((s) => totals(s), false, id);
const table = (t) =>
  Object.fromEntries(
    t.items.map(([item, onHand, held, reserved, live, available]) => [
      item,
      { 보유: onHand, 보류: held, 예약: reserved, 행사: live, 판매가능: available },
    ]),
  );
console.log(id, before ? "테이블 이전 완료" : "이미 테이블 구조입니다");
if (before) {
  console.log("이전 전");
  console.table(table(before));
}
console.log("현재");
console.table(table(after));
console.log(
  Object.fromEntries(after.counts),
  "청구 합계",
  after.billed.toLocaleString("ko-KR") + "원",
);
if (before && JSON.stringify(before) !== JSON.stringify(after))
  throw Error("이전 전후 불일치");
await connect().end();
