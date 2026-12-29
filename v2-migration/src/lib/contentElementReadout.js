// Labels and units describe the registered content example only. A CSV header
// called "ctr" does not tell us whether its values are fractions or percentages.
export const contentExampleLabels = {
  title_has_number: ["제목에 숫자", "Number in title"],
  has_emoji: ["이모지", "Emoji"],
  thumbnail_bright: ["밝은 썸네일", "Bright thumbnail"],
  listicle: ["목록형 글", "Listicle"],
};

export function contentExampleGap(rows, column) {
  const totals = [0, 0], sizes = [0, 0];
  for (const row of rows) {
    const group = Number(row[column]), ctr = Number(row.ctr);
    if (![0, 1].includes(group) || !Number.isFinite(ctr) || String(row.ctr ?? "").trim() === "") return null;
    totals[group] += ctr;
    sizes[group]++;
  }
  return sizes.every(Boolean) ? totals[1] / sizes[1] - totals[0] / sizes[0] : null;
}

export function elementP(value, withLabel = false) {
  if (!Number.isFinite(value) || value < 0 || value > 1) return "—";
  const small = value < 0.001;
  return (withLabel ? (small ? "BH p" : "BH p=") : "") + (small ? "<0.001" : value.toFixed(3));
}

export function contentExampleContrast(fit, demo, locale) {
  const top = fit?.rows?.[0];
  if (!demo || fit?.outcome !== "ctr" || !top?.sig || !top.binary ||
      !Object.hasOwn(contentExampleLabels, top.name) || !Number.isFinite(top.coef)) return null;
  const difference = contentExampleGap(fit.validationRows, top.name);
  if (!Number.isFinite(difference)) return null;
  const en = locale === "en";
  const label = contentExampleLabels[top.name][en ? 1 : 0];
  const format = value => (value > 0 ? "+" : "") + value.toFixed(2) + (en ? " pp" : "%p");
  const simple = format(difference), adjusted = format(top.coef);
  const comparison = top.name === "title_has_number"
    ? en ? "Titles with a number vs. titles without one" : "제목에 숫자가 있을 때와 없을 때"
    : en ? label + " vs. absent" : "‘" + label + "’ 유무에 따른";
  const headline = en
    ? comparison + " · Average CTR difference " + simple + (fit.k > 1 ? ", adjusted for other selected features " + adjusted + "." : ", single-feature estimate " + adjusted + ".")
    : comparison + " 평균 CTR 차이는 " + simple + (fit.k > 1 ? ", 다른 요소를 함께 고려하면 " + adjusted + "입니다." : ", 단일 요소 추정치는 " + adjusted + "입니다.");
  return { label, adjusted, headline };
}
