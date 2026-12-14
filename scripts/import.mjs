import { readFileSync } from "node:fs";
import Papa from "papaparse";
const input = readFileSync(process.argv[2] || "docs/initial.csv", "utf8");
const rows = Papa.parse(input.replace(/\r\n/g, "\n").trim(), {
  header: true,
  skipEmptyLines: true,
});
const keys = new Set();
const report = rows.data.map((x, i) => {
  const key = [x.owner, x.brand, x.sku, x.location, x.lot].join("|");
  const errors = [];
  if (
    !x.owner ||
    !x.brand ||
    !x.sku ||
    !x.location ||
    !x.lot ||
    !x.asOf ||
    Number.isNaN(Date.parse(x.asOf))
  )
    errors.push("소유자·식별값 또는 기준일 누락");
  if (keys.has(key)) errors.push("중복 위치");
  keys.add(key);
  if (
    ["onHand", "pending", "reserved", "returns", "held"].some(
      (k) => !/^\d+$/.test(x[k]),
    )
  )
    errors.push("수량 오류");
  if (
    +x.reserved > +x.pending ||
    +x.reserved + +x.held > +x.onHand ||
    +x.returns > +x.held
  )
    errors.push("미결·예약·반품 수량 불일치");
  return {
    row: i + 2,
    key,
    available: +x.onHand - x.held - x.reserved,
    errors: errors.join(", "),
  };
});
console.table(report);
if (rows.errors.length || report.some((x) => x.errors)) process.exitCode = 1;
