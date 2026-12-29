import { fmtNum } from "@/utils/format";

export function parseInstallGoal(input) {
  const text = input.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
  const target = Number(text.replaceAll(",", ""));
  return Number.isSafeInteger(target) && target > 0 ? target : null;
}

// Both projections are daily estimates for the whole allocation, even when
// the chart is displaying a single channel or a monthly spending amount.
export function installGoalSummary(values, input, locale) {
  if (values?.length !== 2 || !values.every(n => Number.isFinite(n) && n >= 0)) return null;
  const [current, proposed] = values.map(Math.round);
  const projections = [current, proposed].map(n => fmtNum(n)).join(" → ");
  const text = input.trim();
  if (!text) return { projections };
  const target = parseInstallGoal(text);
  const en = locale === "en";
  if (target === null) {
    return { projections, error: en ? "Enter a positive whole number or clear the goal." : "1 이상의 정수를 입력하거나 목표를 비워 주세요." };
  }
  function gap(n) {
    const delta = n - target;
    if (!delta) return en ? "At goal after rounding" : "반올림 기준 목표와 같음";
    const size = fmtNum(Math.abs(delta));
    if (en) return `About ${size} ${delta < 0 ? "short" : "above goal"}`;
    return `약 ${size}건 ${delta < 0 ? "부족" : "여유"}`;
  }
  const before = gap(current);
  const after = gap(proposed);
  const label = en ? "Daily install goal" : "하루 설치 목표";
  const review = en
    ? `Next week, confirm which plan ran. Did daily installs average at least ${fmtNum(target)} with the same filters?`
    : `다음 주에는 어떤 안을 집행했는지 확인하고, 같은 조건에서 하루 평균 설치 수가 ${fmtNum(target)}건 이상이었는지 살펴보세요.`;
  return {
    projections, target, before, after, currentShort: current < target, proposedShort: proposed < target, review,
    stat: {
      label, value: fmtNum(target) + (en ? "" : "건"),
      detail: en ? `Projected · Current ${before} → Proposed ${after}` : `모형 예상 · 현재안 ${before} → 변경안 ${after}`,
    },
  };
}
