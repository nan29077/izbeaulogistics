// 한국어 엑셀의 'CSV(쉼표로 분리)'는 EUC-KR(CP949)로 저장된다. UTF-8이 아니면 EUC-KR로 읽는다.
export function decodeText(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}
