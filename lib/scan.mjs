// 한글 입력 상태에서 스캐너가 보낸 키 입력을 영문 자판 글자로 되돌린다(두벌식).
const keys = {
  ㅂ: "Q", ㅈ: "W", ㄷ: "E", ㄱ: "R", ㅅ: "T", ㅛ: "Y", ㅕ: "U", ㅑ: "I", ㅐ: "O", ㅔ: "P",
  ㅁ: "A", ㄴ: "S", ㅇ: "D", ㄹ: "F", ㅎ: "G", ㅗ: "H", ㅓ: "J", ㅏ: "K", ㅣ: "L",
  ㅋ: "Z", ㅌ: "X", ㅊ: "C", ㅍ: "V", ㅠ: "B", ㅜ: "N", ㅡ: "M",
  ㅃ: "Q", ㅉ: "W", ㄸ: "E", ㄲ: "R", ㅆ: "T", ㅒ: "O", ㅖ: "P",
  ㅘ: "HK", ㅙ: "HO", ㅚ: "HL", ㅝ: "NJ", ㅞ: "NP", ㅟ: "NL", ㅢ: "ML",
  ㄳ: "RT", ㄵ: "SW", ㄶ: "SG", ㄺ: "FR", ㄻ: "FA", ㄼ: "FQ", ㄽ: "FT",
  ㄾ: "FX", ㄿ: "FV", ㅀ: "FG", ㅄ: "QT",
};
const leads = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const vowels = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const tails = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];
export function fromKorean(text) {
  if (!/[ㄱ-ㆎ가-힣]/.test(text)) return text;
  let out = "";
  for (const ch of text) {
    const n = ch.charCodeAt(0) - 0xac00;
    if (n >= 0 && n < 11172)
      out +=
        keys[leads[Math.floor(n / 588)]] +
        keys[vowels[Math.floor((n % 588) / 28)]] +
        (keys[tails[n % 28]] || "");
    else out += keys[ch] ?? ch;
  }
  return out;
}
export function parseScan(input) {
  const raw = fromKorean(String(input || "").trim())
    .replace(/^\](C1|Q3|d2|e0)/, "")
    .replace(/^\x1d/, "");
  const result = { code: raw, lot: "", serial: "", expiry: "" };
  if (!/^(?:\(01\)\d{14}|01\d{14})/.test(raw)) return result;
  const compact = raw
    .replace(/\((01|1[0-35-7]|21)\)/g, "\x1d$1")
    .replace(/^\x1d/, "");
  result.code = compact.slice(2, 16);
  let tail = compact.slice(16);
  while (tail) {
    tail = tail.replace(/^\x1d/, "");
    const ai = tail.slice(0, 2);
    tail = tail.slice(2);
    if (["11", "12", "13", "15", "16", "17"].includes(ai)) {
      // 제조일·포장일 등은 건너뛰고 소비기한(17)만 읽는다. 일이 00이면 그 달의 말일이다.
      const date = tail.slice(0, 6);
      const year = "20" + date.slice(0, 2),
        month = date.slice(2, 4);
      if (ai === "17")
        result.expiry =
          year +
          "-" +
          month +
          "-" +
          (date.slice(4) === "00"
            ? String(new Date(Date.UTC(+year, +month, 0)).getUTCDate())
            : date.slice(4));
      tail = tail.slice(6);
    } else if (ai === "10" || ai === "21") {
      const value = tail.split("\x1d")[0];
      result[ai === "10" ? "lot" : "serial"] = value;
      tail = tail.slice(value.length);
    } else break;
  }
  return result;
}
// 등록 코드와 스캔 코드를 대조한다. 영문은 대소문자를 구분하지 않고,
// GTIN-8·12·13·14는 앞자리 0을 채워 같은 상품으로 본다(GS1-128의 (01)은 14자리).
const gtin = (x) => /^\d+$/.test(x) && [8, 12, 13, 14].includes(x.length);
export function sameCode(a, b) {
  a = String(a || "").trim();
  b = String(b || "").trim();
  if (!a || !b) return false;
  if (a.toUpperCase() === b.toUpperCase()) return true;
  return gtin(a) && gtin(b) && a.padStart(14, "0") === b.padStart(14, "0");
}
// 한글이 들어간 코드도 등록할 수 있으므로 변환 전 원문도 함께 대조한다
export const matchesItem = (p, ...codes) =>
  [p.sku, ...p.barcodes].some((c) => codes.some((x) => sameCode(c, x)));
