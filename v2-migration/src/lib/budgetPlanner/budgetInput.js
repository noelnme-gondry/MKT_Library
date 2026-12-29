// Validate the whole input before removing the currency symbol or grouping commas.
export function readBudgetAmount(raw, currency) {
  const text = String(raw ?? "").trim();
  if (!text) return { error: "empty" };
  const usd = currency === "USD";
  const value = text.replace(usd ? /^\$\s*/ : /^₩\s*/, "");
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)) return { error: "format" };
  const [whole, fraction = ""] = value.replaceAll(",", "").split(".");
  if (usd ? fraction.length > 2 : /[1-9]/.test(fraction)) return { error: "precision" };
  const units = Number(usd ? whole + fraction.padEnd(2, "0") : whole);
  const amount = usd ? units / 100 : units;
  if (!Number.isSafeInteger(units) || (usd && Math.round(amount * 100) !== units)) return { error: "large" };
  if (units === 0) return { error: "zero" };
  return { amount };
}

export function formatBudgetInput(value, currency) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "";
  return parsed.toLocaleString("en-US", { maximumFractionDigits: currency === "USD" ? 2 : 0 });
}

export function budgetPeriodDays(period) {
  return period === "monthly" ? 30 : 1;
}

export function convertBudgetPeriod(raw, from, to, currency, fixedDaily) {
  if (from === to) return raw;
  const { amount, error } = readBudgetAmount(raw, currency);
  if (error) return raw;
  // A fixed allocation is rounded for display, never for deriving the next period.
  if (Number.isFinite(fixedDaily) && fixedDaily > 0) {
    const fixed = { min: fixedDaily, max: fixedDaily };
    if (amount === budgetInputRange(fixed, from, currency).min) {
      return formatBudgetInput(budgetInputRange(fixed, to, currency).min, currency);
    }
  }
  return formatBudgetInput(amount / budgetPeriodDays(from) * budgetPeriodDays(to), currency);
}

// Only the input scale changes. Curve fitting and planner bounds stay in daily units.
export function budgetInputRange(range, period, currency) {
  const days = budgetPeriodDays(period);
  const scale = currency === "USD" ? 100 : 1;
  const toUnits = value => {
    const units = value * days * scale;
    const rounded = Math.round(units);
    return Math.abs(units - rounded) <= units * Number.EPSILON * 8 ? rounded : units;
  };
  const min = Math.ceil(toUnits(range.min)) / scale;
  const max = Math.floor(toUnits(range.max)) / scale;
  // All targets held: the single daily amount may be a fractional weekly average.
  // Show its currency representation, while the calculation keeps the exact fixed amount.
  if (range.min === range.max) {
    const fixed = Math.round(toUnits(range.min)) / scale;
    return { min: fixed, max: fixed, step: 1 / scale, days, available: fixed > 0 };
  }
  return { min, max, step: 1 / scale, days, available: min <= max };
}
