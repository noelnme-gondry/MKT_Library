"use client";
import { useId } from "react";
import InfoPopover from "./InfoPopover";
import { designSummary } from "@/lib/experimentDesignReadout";

export default function ExperimentDesignCheck({ locale, share, setShare, confirmed, setConfirmed, margin, setMargin, srm, equivalence, hasTwoArms = true }) {
  const en = locale === "en";
  const allocationId = useId();
  const marginId = useId();
  if (!hasTwoArms) return <section className="experiment-design-check">
    <h3>{designSummary(srm.status, locale)}</h3>
    <p className="experiment-design-check__notice">{en
      ? "These checks require two groups. Check each group's planned share separately and use the Holm table to compare each variant with Control."
      : "이 검사는 두 그룹에만 적용됩니다. 그룹별 배정 계획을 따로 확인하고, Holm 표에서 각 그룹과 Control의 차이를 살펴보세요."}</p>
  </section>;
  const labels = {
    missing: designSummary("missing", locale),
    unconfirmed: en ? "SRM not run. Confirm the design first." : "SRM 미실시 · 사전 설계 미확인",
    invalid: en ? "SRM not run. Enter a share greater than 0% and less than 100%." : "SRM 미실시 · 계획 비율은 0%보다 크고 100%보다 작아야 합니다.",
    insufficient: en ? "Too few expected samples for this approximation" : "근사 판정에 필요한 기대 표본 부족",
    mismatch: en ? "Allocation mismatch: hold treatment decisions" : "배정 비율 이상: 효과에 따른 결정 보류",
    no_alarm: en ? "No SRM alarm" : "SRM 경고 없음",
  };
  const outcome = {
    missing: en ? "Equivalence not tested. Leave blank if no margin was set in advance." : "동등성 검정 미실시 · 미리 정한 허용 차이가 없다면 비워 두세요.",
    invalid: en ? "Equivalence not tested. Enter a margin greater than 0 and less than 100 pp." : "동등성 검정 미실시 · 허용 차이는 0%p보다 크고 100%p보다 작아야 합니다.",
    unconfirmed: en ? "Equivalence not tested. A completed SRM check without an alarm is required." : "동등성 검정 미실시 · SRM 점검을 마치고 경고가 없을 때만 계산합니다.",
    insufficient: en ? "Too few observations. Each group needs at least 10 conversions and 10 non-conversions for this approximation." : "표본 부족 · 이 근사 검정에는 각 그룹의 전환과 미전환이 각각 10건 이상 필요합니다.",
    within_margin: en ? "Within the declared margin under the large-sample approximation. This does not prove zero effect." : "대표본 근사에서 사전 허용 범위 안입니다. 효과가 0이라는 뜻은 아닙니다.",
    not_established: en ? "Practical equivalence is not established." : "실용적 동등성은 확립되지 않았습니다.",
  };
  return <section className="analysis-design-check experiment-design-check" aria-label={en ? "Experiment design check" : "실험 설계 점검"}>
    <header className="experiment-design-check__heading">
      <div><h3>{en ? "Before acting on the result" : "결과로 행동하기 전"}</h3><p>{en ? "Check allocation first, then interpret the size of the difference." : "배정이 계획대로였는지 확인하고, 차이의 크기를 해석하세요."}</p></div>
      <InfoPopover label={en ? "Design requirements" : "설계 확인 기준"}>
        <p>{en ? "Use distinct randomized units, not repeated impressions. Confirm a common observation window, stable tracking, and a stopping rule set before reading outcomes. SRM checks allocation, not causality." : "반복 노출이 아닌 중복 없는 무작위 배정 단위를 사용하세요. 같은 관찰 기간·일관된 추적·결과를 보기 전에 정한 종료 규칙을 확인하세요. SRM은 배정 비율 점검이며 인과 검증이 아닙니다."}</p>
      </InfoPopover>
    </header>
    <div className="experiment-design-check__grid">
      <div className="experiment-design-check__field" data-design-exempt="nested: planned allocation and its SRM check form one design group (product-ssot purpose grouping)">
        <label>{en ? "Planned Control share (%)" : "계획 Control 배정 비율 (%)"}<input type="number" min="0" max="100" step="any" aria-invalid={srm.status === "invalid"} aria-describedby={allocationId} value={share} onChange={(e) => setShare(e.target.value)} /></label>
        <p id={allocationId} role="status">{labels[srm.status]}{srm.pValue != null ? ` · p=${srm.pValue.toPrecision(4)} · α=0.001` : ""}</p>
      </div>
      <div className="experiment-design-check__field" data-design-exempt="nested: predeclared equivalence margin and its interval form one design group (product-ssot purpose grouping)">
        <label>{en ? "Predeclared margin (optional, ± pp)" : "사전 허용 차이 (선택, ± %p)"}<input type="number" min="0" max="100" step="any" aria-invalid={equivalence.status === "invalid"} aria-describedby={marginId} value={margin} onChange={(e) => setMargin(e.target.value)} /></label>
        <p id={marginId} role="status">{equivalence.lowerPp != null ? `${en ? "90% interval" : "90% 구간"} ${equivalence.lowerPp.toFixed(3)} ~ ${equivalence.upperPp.toFixed(3)}${en ? " pp" : "%p"}. ` : ""}{outcome[equivalence.status]}</p>
      </div>
    </div>
    <label className="experiment-design-check__confirmation"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />{en ? "These are distinct assigned units and the design was specified in advance" : "중복 없는 배정 단위이며 설계를 사전에 정했습니다"}</label>
  </section>;
}
