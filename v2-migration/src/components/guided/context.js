"use client";

import { createContext, useContext } from "react";

export const GuidedContext = createContext(null);
export const useGuided = () => useContext(GuidedContext);
const modes = {
  funnel: "funnel-dropoff-analysis dashboard-funnel-guide",
  store: "aso-basics-guide store-conversion-drop-diagnosis",
  manual:
    "performance-marketing-metrics ad-performance-diagnosis performance-marketing-analysis-order cpi-cpa-cpm-difference dashboard-scorecard-guide marketing-analysis-example performance-marketer-skills budget-scaling-limit budget-marginal-efficiency retargeting-reengagement-guide",
  table: "weekly-marketing-report-template marketing-report-sheets-bigquery budget-allocation-tool-guide",
  csv: "campaign-anomaly-detection dashboard-anomaly-guide dashboard-viz-guide operations-planner-guide ad-creative-testing hook-3-seconds-framework meta-advantage-plus-guide google-uac-optimization",
};
export function modeFor(slug) {
  return Object.keys(modes).find((mode) => modes[mode].split(" ").includes(slug));
}
export const features = ["ad-performance-diagnosis", "weekly-marketing-report-template", "ad-creative-testing"];
export const number = (v, digits = 0) =>
  Number.isFinite(v) ? v.toLocaleString("en-US", { maximumFractionDigits: digits }) : "—";
export const signed = (v, digits = 1) => (Number.isFinite(v) ? (v > 0 ? "+" : "") + number(v, digits) : "—");
export const percent = (v) => (Number.isFinite(v) ? signed(v, 2) + "%" : "—");
export function money(value, currency, digits) {
  if (!Number.isFinite(value)) return "—";
  const unit = currency === "KRW" ? "₩" : currency ? currency + " " : "";
  const amount = number(value, digits ?? (currency === "KRW" && value >= 1 ? 0 : 2));
  if (digits != null && value > 0 && amount === "0") return unit + value.toExponential(3);
  return unit + (amount === "-0" ? "0" : amount);
}

// Use the actual display precision. Some reviews show sub-cent unit costs.
export function fmtChange(value, fmt) {
  if (!Number.isFinite(value)) return "—";
  const amount = fmt(Math.abs(value));
  if (amount === fmt(0)) return amount;
  return (value < 0 ? "−" : "+") + amount;
}
const smallUnitDigits = value => Math.min(12, 3 - Math.floor(Math.log10(value)));
export const unitMoney = (value, currency) =>
  money(value, currency, value > 0 && value < 1 ? smallUnitDigits(value) : undefined);
export function reviewMoney(value, currency) {
  if (!(value > 0 && value < 1 && currency)) return unitMoney(value, currency);
  const amount = value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: smallUnitDigits(value) });
  return currency + " " + (amount === "0.00" ? value.toExponential(3) : amount);
}

// Compare the factors at their own scale. A tiny cost contribution can be
// meaningful even when the account's currency has no fractional spend units.
export function fmtDriverChange({ first, second, amount }, fmt) {
  if (![first, second, amount].every(Number.isFinite)) return "—";
  const noise = 8 * Number.EPSILON * Math.max(Math.abs(first), Math.abs(second));
  return fmtChange(Math.abs(first - second) <= noise ? 0 : amount, fmt);
}
export const metricNames = (t) => [
  t("설치", "Installs"),
  t("구매", "Orders"),
  t("가입", "Signups"),
  t("문의", "Leads"),
  t("전환", "Conversions"),
];
export const savedKey = "growth-preview:period:1";
