export const EMPTY_DESIGN = { unit: "", assignment: "", plannedWindow: "", concurrentChanges: "", independentCounts: "" };

const designChecks = {
  unit: ["비교 대상","comparison unit"],
  assignment: ["그룹 배정","assignment"],
  plannedWindow: ["기간 사전 지정","planned dates"],
  concurrentChanges: ["동시 변경","concurrent changes"],
  independentCounts: ["중복 집계","duplicate counts"],
};

export function assessCausalDesign(values, requiresRandomization = false) {
  const scopeDeclared = ["person", "device", "region", "time"].includes(values.unit)
    && ["randomized", "comparison", "observational"].includes(values.assignment);
  const stableContext = values.plannedWindow === "planned" && values.concurrentChanges === "none";
  // Aggregate binomial counts do not supply cluster-robust uncertainty.
  const independentRandomizedUnits = ["person", "device"].includes(values.unit)
    && values.assignment === "randomized" && values.independentCounts === "unique";
  const ready = scopeDeclared && stableContext && (!requiresRandomization || independentRandomizedUnits);
  const missing = Object.keys(designChecks).filter(key =>
    (requiresRandomization || key !== "independentCounts") && !values[key]);
  return { ready, missing };
}

// Describe declared limitations separately from unanswered questions. These
// messages never modify the model, the declared values or its decision rule.
export function designGuidance(values,requiresRandomization,locale) {
  const en=locale==="en";
  const {ready,missing}=assessCausalDesign(values,requiresRandomization);
  const pending=missing.map(key=>designChecks[key][en?1:0]);
  const reasons=[];
  const add=(ko,english)=>reasons.push(en?english:ko);
  if(requiresRandomization) {
    if(values.unit==="region")add(
      "집단 배정에서는 같은 집단의 결과가 서로 연관될 수 있어 개인 단위 신뢰구간과 p값을 그대로 쓸 수 없어요. 집단별 표본 수와 전환율로 집단 내 상관을 반영해 다시 분석하세요.",
      "With cluster assignment, outcomes within a group may be related. Individual-level confidence intervals and p-values do not apply. Use cluster-level counts and rates to account for within-group correlation.");
    if(values.unit==="time")add(
      "날짜별 합계는 개인별 독립 표본으로 볼 수 없어요. 요일과 시점 간 상관을 반영한 시계열 분석을 검토하세요.",
      "Daily totals are not independent people. Review a time-series analysis that accounts for weekdays and serial correlation.");
    if(values.independentCounts==="repeated")add(
      "중복 집계 가능성이 있어요. 기간 전체의 고유 인원과 전환자를 확인하고 반복 관측을 반영하세요.",
      "Repeated counts may distort uncertainty. Check unique people and converters across the full period and account for repeat observations.");
    if(values.assignment && values.assignment!=="randomized")add(
      "비무작위 배정은 원래의 집단 차이가 섞일 수 있어요. 배정 기준과 실험 전 추세를 비교하세요.",
      "Nonrandom assignment can mix pre-existing differences into the estimate. Compare assignment criteria and pre-test trends.");
  }
  if(values.plannedWindow==="changed")add(
    "결과를 본 뒤 기간 변경이 있었어요. 원래 계획한 기간과 중단 기준을 검토하세요.",
    "A changed window can bias the estimate. Review the planned dates and stopping rule.");
  if(values.concurrentChanges==="present")add(
    "동시 변경의 영향이 섞일 수 있어요. 프로모션이나 추적 변경 시점을 대조하세요.",
    "Concurrent changes may also explain the difference. Check promotion and tracking dates.");
  return {pending,blocked:!ready&&!missing.length,reasons};
}

export function designEvidenceTable(values, ready) {
  return { name: "DESIGN_DECLARATIONS", title: "User-declared design; not independently verified", rows: [["condition", "declaration"], ...Object.entries(values), ["action_context_ready", ready]] };
}
