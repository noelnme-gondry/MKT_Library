// Re-evaluate the fitted response function at each spend step. Never scale a point estimate.
export const STEPS = [5, 10, 20];
export function modelCases(channels, quality) {
  if (!quality?.budgetEligible || quality.baseline?.beatsBaseline !== true) return [];
  return Object.values(channels || {}).flatMap((channel) => {
    const base = channel.recentMean;
    if (!channel.budgetEligible || !Number.isFinite(base) || base <= 0) return [];
    return STEPS.map((percent) => {
      const step = (base * percent) / 100;
      const core = { name: channel.label, key: channel.key, base, percent, step };
      if (!channel.isIncrementInObservedRange(base, step)) return { ...core, status: "outside" };
      const estimate = channel.incrementalAt(base, step);
      const [lo, hi] = estimate?.ci || [];
      if (![lo, hi, estimate?.mean].every(Number.isFinite) || lo > hi) return { ...core, status: "missing" };
      return { ...core, mean: estimate.mean, lo, hi, status: lo > 0 && estimate.mean > 0 ? "candidate" : "uncertain" };
    });
  });
}
export function scenarioText(t) {
  return {
    candidate: t("검증 후보", "Test candidate"),
    outside: t("관측 범위 초과", "Outside support"),
    missing: t("추정 불가", "Unavailable"),
    uncertain: t("증액 보류", "Hold"),
  };
}
