import { sampleRatioMismatch, practicalEquivalence } from "@/utils/experimentQuality";

// Keep missing, invalid and unsupported inputs distinct from estimated results.
// The underlying tests retain their own count checks and decision thresholds.
function percentage(value) {
  if (String(value ?? "").trim() === "") return { status: "missing" };
  const number = Number(value);
  return number > 0 && number < 100 ? { value: number } : { status: "invalid" };
}

export function experimentDesignReadout(counts, { plannedShare, equivalenceMargin, isDesignConfirmed, hasTwoArms }) {
  if (!hasTwoArms) return { srm: { status: "not_applicable" }, equivalence: { status: "not_applicable" } };
  const split = percentage(plannedShare);
  const tolerance = percentage(equivalenceMargin);
  const share = split.value == null ? undefined : split.value / 100;
  const srm = split.status ? { status: split.status } : {
    ...sampleRatioMismatch({ ...counts, plannedShareA: share, confirmed: isDesignConfirmed }), share,
  };
  const margin = tolerance.value;
  const equivalence = tolerance.status ? { status: tolerance.status } : {
    ...practicalEquivalence({ ...counts, marginPp: margin, confirmed: srm.status === "no_alarm" }), margin,
  };
  return { srm, equivalence };
}

export function designSummary(status, locale) {
  const en = locale === "en";
  switch (status) {
    case "not_applicable": return en ? "Multi-arm · SRM and equivalence not run" : "다중 그룹 · SRM·동등성 미실시";
    case "missing": return en ? "SRM not run · share missing" : "SRM 미실시 · 계획 비율 미입력";
    case "invalid": return en ? "SRM not run · check inputs" : "SRM 미실시 · 입력 확인";
    case "insufficient": return en ? "SRM · too few observations" : "SRM 표본 부족";
    case "mismatch": return en ? "SRM · allocation mismatch" : "SRM 배정 비율 이상";
    case "no_alarm": return en ? "No SRM alarm" : "SRM 경고 없음";
    default: return en ? "SRM not run" : "SRM 미실시";
  }
}
