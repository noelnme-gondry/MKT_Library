import { dayDiff, isIsoDate } from "./budgetPlanner/plannerStats";
import { nextWindow } from "./weeklyLoop";
import { change } from "./guidedComparison";
import { weeklyReading } from "./weeklyDecision";

export const kinds = ["headline", "opening", "creative", "landing", "audience", "bid", "other"];
export const timings = ["whole", "partial", "mixed", "unknown"];
const positive = (v) => Number.isFinite(v) && v > 0;
const count = (v) => Number.isFinite(v) && v >= 0;
const text = (v) => typeof v === "string";
const pair = (m) => [m.cost, m.result];
const price = ([cost, n]) => positive(cost) && positive(n) ? cost / n : null;
const exclusions = ["noSpend", "unavailable", "sparse", "fragile", "missing", "revised", "weekday"];

export function planKind(record) {
  if (!record.proposal) return "";
  if (record.week.network === "google") return "headline";
  return record.week.watch === "hook" ? "opening" : "creative";
}

// Only aggregate pairs and the comparison identity are persisted. Never serialize a report.
export function observation(record, result, variant) {
  if (record.demo || !result?.after || result.reason) return null;
  const { a, b, decision, comparable, signal } = weeklyReading(record, result, variant);
  const guard = !comparable ? "length"
    : exclusions.includes(decision) ? decision
    : ["quality", "volume", "weaker", "tradeoff"].includes(decision) ? "tradeoff" : "";
  const showPostClick = !record.week.clickGoal && record.week.watch !== "perClick" &&
    count(a.perClick) && count(b.perClick);
  return {
    peer: variant?.adId || "",
    before: pair(a),
    after: pair(b),
    signal: signal ? [signal.before ?? null, signal.after ?? null] : null,
    ...(showPostClick && { perClick: [a.perClick, b.perClick] }),
    guard,
  };
}

function validObservation(o) {
  const pairOk = (p) => Array.isArray(p) && p.length === 2 && p.every(count);
  return !!o && text(o.peer) && pairOk(o.before) && pairOk(o.after) &&
    (o.perClick === undefined || pairOk(o.perClick)) &&
    (exclusions.includes(o.guard) || ["", "length", "tradeoff"].includes(o.guard)) &&
    (o.signal === null || (Array.isArray(o.signal) && o.signal.length === 2 && o.signal.every(x => x === null || count(x))));
}

// Older records predate the optional post-click pair. Compare everything they
// actually retained, without silently copying the new report into the archive.
export function sameObservation(saved, current) {
  if (!saved || !current) return saved === current;
  const same = key => JSON.stringify(saved[key]) === JSON.stringify(current[key]);
  return ["peer", "before", "after", "signal", "guard"].every(same) &&
    (saved.perClick === undefined || same("perClick"));
}

export function validAttempt(row, entry) {
  if (!entry || !row.week || row.demo || !text(entry.version) || !entry.version) return false;
  if (entry.seen !== null && (!validObservation(entry.seen) ||
    (entry.seen.peer && (!row.week.adId || entry.seen.peer === row.week.adId)))) return false;
  if (entry.status === "skipped") return entry.actual === "" && entry.kind === "" && entry.when === "" && entry.day === "";
  if (!["planned", "changed"].includes(entry.status) || !kinds.includes(entry.kind) ||
    !timings.includes(entry.when) || !text(entry.actual) || !entry.actual.trim() || entry.actual.length > 500) return false;
  if (entry.status === "planned" && entry.actual !== (row.proposal || row.note || "").trim()) return false;
  const { start, end } = nextWindow(row.period);
  return entry.when === "partial" ? isIsoDate(entry.day) && start <= entry.day && entry.day <= end : entry.day === "";
}

// Missing account identifiers are common. Keep such records in an explicitly continued series.
export function attemptScope(row) {
  const w = row.week;
  return JSON.stringify([w.network, w.account || null, w.attribution || "", w.key, row.currency,
    w.level, w.field, w.campaignId || w.campaign, w.adSet, w.segment, w.watch,
    w.adId || w.group, w.account && w.adId ? null : (w.series || row.id)]);
}

function unpack(row) {
  const entry = row.attempt;
  const valid = entry && validAttempt(row, entry);
  const seen = valid && entry.seen;
  const before = seen ? price(seen.before) : null;
  const after = seen ? price(seen.after) : null;
  const delta = change(before, after);
  const period = nextWindow(row.period);
  let reason = "";
  if (!valid) reason = entry ? "damaged" : "unconfirmed";
  else if (entry.status === "skipped") reason = "skipped";
  else if (entry.when !== "whole") reason = entry.when;
  else if (!seen) reason = "waiting";
  else if (!seen.peer && dayDiff(row.period.start, row.period.end) !== 6) reason = "length";
  else if (seen.guard === "noSpend") reason = "noSpend";
  else if (delta == null) reason = "unavailable";
  else if (Math.min(seen.before[1], seen.after[1]) < 10) reason = "sparse";
  else if (seen.guard && seen.guard !== "tradeoff") reason = seen.guard;
  else if (row.week.watch && (!seen.signal || seen.signal.includes(null))) reason = "missing";
  const priceMove = reason ? null : Math.abs(delta) < .005 ? "flat" : delta < 0 ? "lower" : "higher";
  const direction = priceMove && seen.guard === "tradeoff" ? "mixed" : priceMove;
  return {
    row, entry: valid ? entry : null, seen, period, reason, before, after, delta, direction, priceMove,
    target: seen?.peer || row.week.adId || row.week.group,
    mode: seen?.peer ? "peer" : "week",
  };
}

// One result per exposure window. A repeated import cannot increase the count.
// Separate original-vs-prior from same-week peers, including the original ID.
export function historyFor(records, current, { throughCurrent = false } = {}) {
  const scope = attemptScope(current);
  const items = records.filter(row => row.week && !row.demo && attemptScope(row) === scope)
    .filter(row => !throughCurrent || row.period.end <= current.period.end)
    .map(unpack).sort((a,b) => b.period.start.localeCompare(a.period.start));
  const groups = new Map();
  const valid = items.filter(item => !item.reason);
  // A no-change week is descriptive context, never an experimental control.
  const unchanged = items.find(i => i.reason === "skipped" && i.mode === "week" &&
    i.delta != null && dayDiff(i.row.period.start, i.row.period.end) === 6 &&
    Math.min(i.seen.before[1], i.seen.after[1]) >= 10 && ["","tradeoff"].includes(i.seen.guard));
  for (const item of valid) {
    if (valid.some(other => other !== item && other.target === item.target &&
        other.period.start <= item.period.end && item.period.start <= other.period.end)) {
      item.reason = "overlap";
      item.direction = null;
      item.priceMove = null;
      continue;
    }
    // Match the full execution text. A category (or truncated label) alone cannot
    // tell a revised shipping offer from a new sizing guide on the same page.
    const change = item.entry.actual.trim().replace(/\s+/gu, " ");
    const key = JSON.stringify([item.target, item.mode, item.row.week.adId, item.entry.kind, change]);
    if (!groups.has(key)) groups.set(key, { key, change, kind: item.entry.kind, mode: item.mode, target: item.target, trials: [] });
    groups.get(key).trials.push(item);
  }
  const byKind = [...groups.values()].map(group => {
    const total = group.trials.length;
    const lower = group.trials.filter(i => i.direction === "lower").length;
    const higher = group.trials.filter(i => i.direction === "higher").length;
    const observedLower = group.trials.filter(i => i.priceMove === "lower").length;
    const observedHigher = group.trials.filter(i => i.priceMove === "higher").length;
    const mixed = group.trials.filter(i => i.direction === "mixed").length;
    const pattern = total < 2 ? "once" : lower === total ? "repeat" : higher === total ? "rethink" : "inconsistent";
    const signalFlat = group.trials.every(i => i.seen.signal && i.seen.signal[0] === i.seen.signal[1]);
    return { ...group, lower, higher, total, pattern, signalFlat, observedLower, observedHigher, mixed };
  });
  return { items, groups: byKind, unchanged, eligible: items.filter(i => i.direction).length };
}
