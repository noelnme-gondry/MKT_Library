// Treat a literal phrase as an editing lead, not proof of intent or a product claim.
const normalize = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
const compact = (s) => s.trim().replace(/\s+/g, " ");
// Match the entire quantity. "15인치" must not support "5인치" or "1.5인치".
function mentioned(text, token) {
  const quantities = (s) => s.normalize("NFKC").match(/\d+(?:[.,]\d+)?%?/g) || [];
  const values = quantities(text);
  return quantities(token).every((x) => values.includes(x)) && normalize(text).includes(normalize(token));
}
const negated = (fact) =>
  /불가|미지원|미포함|제외|아니|없음|안\s*(?:됨|돼)|\b(?:no|not|without|unavailable|unsupported)\b/i.test(fact);
export const titleWidth = (text) =>
  [...text.normalize("NFC")].reduce(
    (n, c) =>
      n +
      (/[\p{Script=Hangul}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}\uFF01-\uFF60\u3000-\u303F]|\p{Extended_Pictographic}/u.test(
        c,
      )
        ? 2
        : 1),
    0,
  );
export function copyGap(query, original) {
  const words = Array.from(
    new Set(
      compact(query)
        .split(" ")
        .filter((x) => normalize(x)),
    ),
  );
  return words.filter((w) => !mentioned(original, w));
}
export function titleIdeas(term, original, fact) {
  const query = compact(term),
    proof = compact(fact),
    old = compact(original);
  if (!query || !proof || !old || negated(proof)) return [];
  const gap = copyGap(query, old);
  if (!gap.length) return [];
  const supported = gap.filter((w) => mentioned(proof, w));
  if (gap.some((w) => /\d/.test(w) && !supported.includes(w))) return [];
  const ideas = [
    ...(supported.length === gap.length ? [query] : []),
    ...(supported.length ? [supported.join(" ") + " " + old] : []),
    proof + " | " + old,
    proof,
  ];
  return [...new Set(ideas)].filter(
    (text) => normalize(text) !== normalize(old) && titleWidth(text) <= 30 && gap.some((word) => mentioned(text, word)),
  );
}
export function firstShot(product, proof, t) {
  const name = compact(product),
    fact = compact(proof);
  if (!name || !fact || negated(fact)) return null;
  let shot;
  if (/한 손|원터치|one.hand|one.touch/i.test(fact) && /여는|열기|열리|뚜껑|open|lid/i.test(fact))
    shot = t(
      "한 손은 가방 끈을 쥐고, 다른 손으로 제품을 여는 장면을 한 컷으로 찍으세요. 손과 여닫는 부분이 같이 보여야 해요.",
      "Keep one hand busy. Show the other hand opening the product in a single shot.",
    );
  else if (/분리|detach|removable/i.test(fact) && /세척|씻|wash/i.test(fact))
    shot = t(
      "조립된 상태에서 부품을 빼는 손을 가까이 찍고, 분리된 부분까지 물로 씻는 모습을 이어 보여주세요.",
      "Show the part being removed, then rinse the separated surfaces in close-up.",
    );
  else if (/접이|접히|fold/i.test(fact))
    shot = t(
      "펼친 제품을 같은 앵글에서 접어 보세요. 접은 뒤 차지하는 공간이 보이게 화면을 유지하세요.",
      "Start fully open, fold in the same frame and hold on the footprint.",
    );
  else if (/무게|경량|\d\s*(g|kg|그램)|weight/i.test(fact))
    shot = t(
      "영점이 보이는 저울에 실제 제품을 올리고 숫자가 멈추는 순간을 보여주세요.",
      "Show zero on the scale, place the product and hold on the reading.",
    );
  else if (/수납|인치|inch|fit/i.test(fact))
    shot = t(
      "크기를 알아볼 수 있는 실제 물건을 넣은 뒤 끝까지 닫는 과정을 한 컷으로 보여주세요.",
      "Show the actual item fitting inside and close the product without a cut.",
    );
  else
    shot = t(
      "‘" + fact + "’을 확인할 수 있는 사용 장면부터 보여주세요. 전후가 보이도록 같은 구도를 유지하세요.",
      "Demonstrate “" + fact + "” in a single frame with the before and after visible.",
    );
  return { line: t(name + " · " + fact, name + " · " + fact), shot };
}
