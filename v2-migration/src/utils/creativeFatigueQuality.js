// Qualify the legacy fatigue diagnostic without changing its curve calculation.
export function qualifyCreativeFatigue(fatigue, metrics, minImpressions) {
  const exposure = new Map(metrics.map((row) => [row.creative_id, Number(row.impressions) || 0]));
  return fatigue.map((row) => {
    const qualityStatus = row.reason ? "insufficient_history"
      : (exposure.get(row.creative_id) || 0) < minImpressions ? "insufficient_exposure" : "reviewable";
    return { ...row, qualityStatus, fatigued: qualityStatus === "reviewable" && row.fatigued };
  });
}

// Seven-day alerts also require the existing exposure and CTR quality checks.
export function qualifyCreativeAlerts(alerts, fatigue) {
  const eligible = new Set(fatigue.filter(row=>row.qualityStatus==="reviewable").map(row=>row.creative_id));
  return alerts.map(row=>eligible.has(row.creative_id) && Number.isFinite(row.score) ? row : {
    ...row, alert:false, score:null, ctrTrendPctPerDay:null, impressionTrendPctPerDay:null,
    cpmTrendPctPerDay:null, etaDays:null, etaReason:"데이터 부족",
  });
}
