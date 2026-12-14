export function parseScan(input) {
  const raw = String(input || "")
    .trim()
    .replace(/^\](C1|Q3|d2)/, "");
  const result = { code: raw, lot: "", serial: "", expiry: "" };
  if (!/^(?:\(01\)\d{14}|01\d{14})/.test(raw)) return result;
  const compact = raw
    .replace(/\((01|10|17|21)\)/g, "\x1d$1")
    .replace(/^\x1d/, "");
  result.code = compact.slice(2, 16);
  let tail = compact.slice(16);
  while (tail) {
    tail = tail.replace(/^\x1d/, "");
    const ai = tail.slice(0, 2);
    tail = tail.slice(2);
    if (ai === "17") {
      const date = tail.slice(0, 6);
      result.expiry =
        "20" + date.slice(0, 2) + "-" + date.slice(2, 4) + "-" + date.slice(4);
      tail = tail.slice(6);
    } else if (ai === "10" || ai === "21") {
      const value = tail.split("\x1d")[0];
      result[ai === "10" ? "lot" : "serial"] = value;
      tail = tail.slice(value.length);
    } else break;
  }
  return result;
}
