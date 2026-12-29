import { change } from "./guidedComparison";
import { compareVariant, landingTotal } from "./weeklyLoop";

// Do not infer that one of the other ad IDs is the experiment just because it performed better.
export function copyCandidate(result) {
  if (result.sameCopy) return null;
  const found = result.variants.filter((v) => v.sameCopy);
  return found.length === 1 ? found[0] : null;
}

// Only identify missing raw columns for the saved comparison. A present
// denominator of zero or a missing historical aggregate cannot be fixed by
// adding a column to the latest file.
function missingInputs(week,result,variant,missingSignal) {
  const google = week.network === "google";
  const postClick = !variant && !week.clickGoal && (google ? savedQuery(week) : week.landing != null);
  const watch = missingSignal ? ({
    ctr:["clicks","impressions"], perClick:["clicks"], cpc:["clicks"], cpm:["impressions"],
    hook:["plays","impressions"], hold:["thru","plays"], arrival:["clicks","landing"],
  })[week.watch] || [] : [];
  const required = new Set([...watch,...(postClick ? (google ? ["clicks","impressions"] : ["clicks"]) : [])]);
  const rows = variant ? [result.after,variant.summary] : [result.after];
  const fields = [];
  for (const key of required) {
    if (key === "clicks" && !google && (!result.linkClicks || rows.some(row=>row.clicks == null))) fields.push("link");
    else if (rows.some(row=>row[key] == null)) fields.push(key);
  }
  return fields;
}

export function weeklyReading(record, result, variant) {
  const { week } = record;
  const a = variant ? result.after : result.before;
  const b = variant ? variant.summary : result.after;
  const delta = a.cpa > 0 && b.cpa > 0 ? change(a.cpa, b.cpa) : null;
  const watch = week.watch;
  const initial = variant || result.revision ? a[watch] : week.baseline;
  const signal = watch && { key: watch, before: initial, after: b[watch] };
  const comparable = !!variant || result.equalLength;
  const missingSignal = signal && (initial == null || signal.after == null);
  const missingFields = missingInputs(week,result,variant,missingSignal);
  const lower = watch === "cpc" || watch === "cpm";
  const weaker = signal && !missingSignal && (lower ? signal.after > initial : signal.after < initial);
  const guard = compareVariant(a, b);
  const stable = delta != null && Math.abs(delta) < 0.005;
  // Raw counts from unequal windows cannot support a one-extra-result sensitivity check.
  let decision;
  if (!variant && result.revision) decision = "revised";
  else if (!(a.cost > 0 && b.cost > 0)) decision = "noSpend";
  else if (delta == null) decision = "unavailable";
  else if (Math.min(a.result, b.result) < 10) decision = "sparse";
  else if (comparable && guard === "fragile") decision = "fragile";
  else if (missingSignal || missingFields.length) decision = "missing";
  else if (!variant && result.weekday) decision = "weekday";
  else if (stable) decision = "steady";
  else if (guard === "tradeoff" || guard === "quality") decision = guard;
  else if (delta < 0 && comparable && b.result < a.result) decision = "volume";
  else if (delta < 0 && weaker) decision = "weaker";
  else if (delta < 0 && !variant && result.met === false) decision = "goal";
  else if (delta < 0) decision = "candidate";
  else if (!variant && result.lead?.amount > 0) decision = result.lead.id;
  else decision = "hold";
  return { a, b, delta, signal, decision, comparable, stable, missingFields };
}

// Keep the exact scope of a query the user chose to carry into the plan.
// Clearing the text or checking a different ad must break this association.
export const queryKeys = ["query", "queryByAd", "queryClicks", "queryResults"];
export function savedQuery(week) {
  return week.network === "google" && typeof week.query === "string" && week.query.trim() &&
    week.query.length <= 60 && typeof week.queryByAd === "boolean" &&
    Number.isSafeInteger(week.queryClicks) && week.queryClicks >= 10 &&
    Number.isFinite(week.queryResults) && week.queryResults >= 10 ? week.query : "";
}
export function queryForNote(week, note) {
  const query = savedQuery(week);
  if (query && note.includes(query)) return week;
  if (!queryKeys.some(k => k in week)) return week;
  const clean = { ...week };
  for (const key of queryKeys) delete clean[key];
  return clean;
}

// Only the selected seven days become the next baseline, even in a longer export.
// Keep an absolute price target fixed. Do not apply last week's reduction again.
export function nextReviewBase(record, result, variant, proof = null) {
  const b = variant ? variant.summary : result.after;
  if (!b || !(b.cost > 0) || b.result == null || record.demo) return null;
  const k = record.week;
  const week = {
    ...queryForNote(k, ""),
    series: k.series || record.id,
    ...(variant && { adId: variant.adId, name: variant.name || variant.adId, group: variant.group }),
    clicks: b.clicks,
    // Never inherit an old week's views or use the original ad's evidence for a peer.
    landing: landingTotal(result.linkClicks, !variant && proof?.type === "landing" ? proof.loads[1] : b.landing),
    impressions: b.impressions,
    baseline: k.watch ? b[k.watch] ?? null : null,
    reduction: null,
    ...(!variant && proof?.type === "query" && !proof.fragile && proof.term && proof.term.length <= 60 && {
      query: proof.term, queryByAd: proof.byAd, queryClicks: proof.clicks[1], queryResults: proof.results[1],
    }),
  };
  const scope = variant
    ? [week.campaign, week.adSet, week.name, week.adId, week.segment].filter(Boolean).join(" · ")
    : record.scope;
  return {
    period: result.window,
    scope,
    week,
    metric: record.metric,
    currency: record.currency,
    cost: b.cost,
    result: b.result,
    cpa: b.cpa,
    demo: false,
  };
}
