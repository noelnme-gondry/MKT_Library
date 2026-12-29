import { efficiencyUnitLabel } from "@/lib/efficiencyUnits";

// 분석별 핵심 그림의 사양(질문 문구·variant·옵션)을 한 곳에서 만든다. 결과 작업대 어댑터와
// 도구 화면이 같은 사양을 쓰므로 같은 분석이 두 화면에서 다른 질문·다른 모양으로 나오지 않는다.
// 값은 호출부가 엔진에서 받은 것만 넘긴다 — 여기서는 엔진 계산을 하지 않고, 상태별 개수 세기만 한다.

const tr = (locale, ko, en) => (locale === "en" ? en : ko);
// 비교 단위(채널·캠페인·국가)에 따라 질문 문구가 달라진다. 단위 이름은 lib/efficiencyUnits가 소유한다.
const byUnit = (unitField, locale) => {
  const label = efficiencyUnitLabel(unitField, locale);
  return locale === "en" ? `by ${label}` : `${label}별`;
};
const safe = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** 5-21 성과 변동: 직전 → 비중(mix) → 효율(rate) → 최근 다리 + 대상별 두 성분. rows: [{entity, mix, rate, contribution}] */
export function mixRateFigure({ rows, start, end, metric, locale }) {
  return {
    id: "pvm-channel-contributions",
    kind: "bar",
    question: tr(locale, `${metric} 변화의 구성`, `Components of the ${metric} change`),
    data: rows,
    options: { x: "entity", y: "contribution", variant: "mix-rate", start: safe(start), end: safe(end), metric, unit: "currency" },
  };
}

/** 5-3 예산 재배분: 대상별 지금 하루 예산 ↔ 바꾼 안. rows: [{entity, current, budget, ...}] */
export function budgetShiftFigure({ rows, locale, metric, baseline = "observed", unitField = "channel" }) {
  return {
    id: "budget-allocation-baseline",
    kind: "bar",
    question: tr(locale, `${byUnit(unitField, locale)} 하루 예산 조정안`, `Proposed daily budget ${byUnit(unitField, locale)}`),
    data: rows,
    options: { x: "entity", y: "budget", variant: "budget-shift", from: "current", to: "budget", unit: "currency", ...(metric ? { metric, baseline } : {}) },
  };
}

/** 5-22 포화도: 평균 단가 ↔ 한계 단가. rows: [{entity, averageUnitCost, marginalUnitCost, verdict, ...}] */
export function unitCostGapFigure({ rows, metric, locale, unitField = "channel" }) {
  return {
    id: "saturation-ranking",
    kind: "bar",
    question: tr(locale, `${byUnit(unitField, locale)} 증액 여유와 위험`, `Scaling headroom and risk ${byUnit(unitField, locale)}`),
    data: rows,
    options: { x: "entity", y: "saturationIndex", variant: "unit-cost-gap", from: "averageUnitCost", to: "marginalUnitCost", metric, unit: "currency" },
  };
}

/** 5-25 채널 중복: 채널별 VIF와 엔진 기준선. rows: [{entity, vif, isComputable}] */
export function vifFigure({ rows, thresholds, locale }) {
  return {
    id: "vif-by-entity",
    kind: "bar",
    question: tr(locale, "채널별 지출 중복", "Spend overlap by channel"),
    data: rows,
    options: { x: "entity", y: "vif", variant: "vif-threshold", thresholds },
  };
}

/**
 * 9-6 소재 상태: 소재 하나가 정확히 한 상태에만 들어가게 센다(띠의 합 = 소재 수).
 * 순서는 심각한 쪽부터 — 현재 알림 → 판정 불가 → 피로 감지(알림 없음) → 판정 가능·비피로(띠 표시는 알림·피로·비피로·불가 순).
 * `isReviewable`은 화면마다 판정 가능 기준이 달라 호출부가 넘긴다(도구는 노출 하한까지 본다).
 */
export function creativeBuckets({ fatigue, alerts, isReviewable }) {
  const alerting = new Set((alerts || []).filter((item) => item.alert).map((item) => item.creative_id));
  const groups = [[], [], [], []];
  for (const item of fatigue || []) {
    const group = alerting.has(item.creative_id) ? 0 : !isReviewable(item) ? 3 : item.fatigued ? 1 : 2;
    groups[group].push(item);
  }
  return groups;
}
export function creativeStatusFigure({ fatigue, alerts, isReviewable, insufficientLabel, locale }) {
  const counts = creativeBuckets({fatigue,alerts,isReviewable}).map(group=>group.length);
  const held = new Set((alerts || []).filter(item=>item.score===null).map(item=>item.creative_id));
  const labels = [
    tr(locale, "현재 알림", "Alerting now"),
    (fatigue || []).some(row=>row.fatigued && held.has(row.creative_id)) ? tr(locale,"피로 신호만","Fatigue only") : tr(locale, "피로 감지·알림 없음", "Fatigue detected, no alert"),
    tr(locale, "판정 가능·비피로", "Analyzable, not fatigued"),
    insufficientLabel || tr(locale, "기간 부족", "History too short"),
  ];
  return {
    id: "creative-fatigue-status",
    kind: "bar",
    question: tr(locale, "교체 검토가 필요한 소재는 몇 개인가?", "How many creatives need replacement review?"),
    // 소재 상태는 하나의 전체를 나눈 비율이라 막대 네 개가 아니라 띠 하나로 본다.
    data: labels.map((status, index) => ({ status, count: counts[index], tone: ["worse", "caution", "better", "muted"][index] })),
    options: { x: "status", y: "count", variant: "status-share" },
  };
}

/** 5-29 구성 변화: 비율 지표의 변화를 단위 간 이동·단위 내부 변화·함께 바뀐 몫으로. rows: [{entity, mix, rate, interaction, contribution}] */
export function compositionShiftFigure({ rows, start, end, metric, locale }) {
  return {
    id: "composition-mix-rate",
    kind: "bar",
    question: tr(locale, `${metric} 변화의 구성`, `Components of the ${metric} change`),
    data: rows,
    options: {
      x: "entity", y: "contribution", variant: "mix-rate", unit: "rate", lowerIsBetter: null,
      start: safe(start), end: safe(end), metric,
      labels: {
        mix: tr(locale, "단위 간 이동", "Mix"),
        mixShort: tr(locale, "이동", "Mix"),
        mixHint: tr(locale, "비율이 다른 집단 사이로 비중이 옮겨 간 몫", "Weight moved between groups with different rates"),
        rate: tr(locale, "단위 내부 변화", "Within-group"),
        rateShort: tr(locale, "내부", "Within"),
        rateHint: tr(locale, "각 집단 안의 비율 자체가 바뀐 몫", "Each group's own rate changed"),
      },
    },
  };
}

/** 5-23 · 5-24 증분 추정: 점추정 + 95% 구간. rows: [{entity, estimate, low, high}] */
export function effectIntervalFigure({ id, question, rows, unit = "count", goodDirection = "up", withheld = false }) {
  return {
    id,
    kind: "bar",
    question,
    data: rows,
    options: { x: "entity", y: "estimate", variant: "effect-interval", unit, goodDirection, withheld: Boolean(withheld) },
  };
}
