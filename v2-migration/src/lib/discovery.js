import { efficiencyBridge } from "@/utils/efficiencyBridge";
import { mixRate } from "./campaignDiagnosis";
import { change, comparison, ratio } from "./guidedComparison";
import { counterfactual, strongestFactors, trafficBreakdown } from "./learning";
import { stats } from "./metaFirst";
import { addDays } from "./budgetPlanner/plannerStats";

// Limit to full-scope results. The planner's decomposition is signed in currency per outcome.
export function allocation(view) {
  if (!view.pair || view.groups.length < 2 || view.groups.some(x=>x.partial)) return null;
  const a = [],
    b = [];
  for (const g of view.groups) {
    for (const row of g.rows) {
      const dest = row.date < view.periods.current.start ? a : b;
      dest.push({ ...row, channel: g.id, campaign: g.id });
    }
  }
  const parts = mixRate(a, b, true);
  const { a: prior, b: now } = view.pair;
  if (
    parts.status !== "ready" ||
    parts.scope !== "all" ||
    prior.cpa == null ||
    now.cpa == null ||
    Math.abs(parts.delta - (now.cpa - prior.cpa)) > 1e-6 ||
    Math.abs(parts.residual) > 1e-6
  )
    return null;
  return parts;
}

// The PVM weights are outcome shares. Use spend weights explicitly for a budget question.
export function spendMix(view, group, share) {
  if (!view.pair || view.groups.some(x=>x.partial)) return null;
  const channels = view.groups.map(({ id, pair: { a, b } }) => ({
    name: id,
    previous: a,
    current: b,
    comparable: a.cpa > 0 && b.cpa > 0,
  }));
  const { a: previous, b: current } = view.pair;
  const model = counterfactual({ previous, current, channels }, group.id, share);
  if (!model) return null;
  const price = ratio(current.cost, model.restored);
  const moved = channels.some((x) => Math.abs(x.previous.cost / previous.cost - x.current.cost / current.cost) > 1e-9);
  return { ...model, moved, price, shift: current.cpa - price, within: price - previous.cpa };
}

// In a period total, judge each item against the rest, excluding itself.
// Compare to the same entity's own prior period when two weeks are present.
export function candidates(view, parts = allocation(view)) {
  const rows = view.groups.length
    ? view.groups
    : [{ id: "all", name: "", rows: view.rows, metrics: view.total, pair: view.pair }];
  const scores = new Map(parts?.contributions.map((c) => [c.name, c.contribution]));
  return rows
    .map((g) => {
      const a = g.pair ? g.pair.a : rows.length > 1 ? g.rest : null;
      const b = g.pair?.b || g.metrics;
      const gap = !g.partial && a?.cpa > 0 && b.result > 0 && b.cost != null ? b.cost - a.cpa * b.result : null;
      const contribution = scores.get(g.id);
      const score = g.partial ? null : contribution ?? (g.pair ? gap : g.gap);
      return { ...g, a, b, gapShare: g.gap, gap, contribution, score, delta: g.partial?null:change(a?.cpa, b.cpa) };
    })
    .sort(
      (x, y) =>
        Number(y.b.cost != null) - Number(x.b.cost != null) ||
        Number(y.score != null) - Number(x.score != null) ||
        y.score - x.score ||
        y.b.cost - x.b.cost,
    );
}

export function factorsFor(g, clickGoal) {
  const { a, b } = g;
  if (g.partial || !a || !(a.cpa > 0 && b.cpa > 0)) return [];
  if (!clickGoal) {
    const full = trafficBreakdown(a, b, [a.clicks, b.clicks, a.impressions, b.impressions]);
    if (full) return full;
  }
  const bridge = efficiencyBridge({ ...a, results: a.result }, { ...b, results: b.result });
  if (!bridge.ok) return [];
  const scale = a.cpa === b.cpa ? a.cpa : (b.cpa - a.cpa) / Math.log(b.cpa / a.cpa);
  return [
    ["CPM", "cpm", 1],
    [clickGoal ? "CTR" : "response", "responseRate", -1],
  ].map(([id, key, sign]) => {
    const first = bridge.from[key],
      second = bridge.to[key];
    return { id, first, second, delta: change(first, second), amount: scale * sign * Math.log(second / first) };
  });
}
export function mainFactor(factors) {
  const leaders = strongestFactors(factors);
  return leaders.length === 1 && Math.abs(leaders[0].amount) > 1e-8 ? leaders[0] : null;
}

export function replaceFactor(b, f) {
  if (!f || !(b.cpa > 0 && f.first > 0 && f.second > 0)) return null;
  return b.cpa * (["CPM", "CPC"].includes(f.id) ? f.first / f.second : f.second / f.first);
}

export function weekdays(view, g) {
  if (!view.days.length) return [];
  const byDate = new Map();
  for (const row of g.rows) {
    if (!byDate.has(row.date)) byDate.set(row.date, []);
    byDate.get(row.date).push(row);
  }
  const data = view.days.map(({ before, date }) => {
    const a = stats(byDate.get(before) || []),
      b = stats(byDate.get(date) || []);
    return { before, date, a, b, delta: change(a.cpa, b.cpa) };
  });
  return data.map((d) => {
    const others = data.filter((x) => x !== d);
    const [a, b] = ["before", "date"].map((key) => stats(others.flatMap((x) => byDate.get(x[key]) || [])));
    const without = change(a.cpa, b.cpa);
    return {
      ...d,
      without,
      adjusted: [a, b],
      swing: g.delta != null && without != null ? Math.abs(g.delta - without) : null,
    };
  });
}

export function costTarget(b, price) {
  if (!(price > 0 && b.cost > 0 && b.result != null)) return null;
  const { target, gap } = comparison({ cpa: price }, b);
  return target == null ? null : { target, gap, requiredRate: ratio(target, b.clicks) };
}

// A recheck never mixes files. Require an exact match and a complete, adjacent week.
export function followUp(view, record) {
  const { check, period } = record;
  if (
    !check ||
    !period?.end ||
    !view ||
    view.source.grain !== "daily" ||
    view.source.range ||
    view.source.currency !== record.currency ||
    (view.source.account||"") !== (check.account||"") ||
    (view.source.attribution||"") !== (check.attribution||"") ||
    (view.source.key || view.source.mapping.result) !== check.key ||
    !check.ad ||
    view.total.result == null
  )
    return null;
  const start = addDays(period.end, 1),
    end = addDays(period.end, 7);
  const rows = (view.historyRows || view.rows).filter((r) => r.adId === check.ad && r.date >= start && r.date <= end);
  const m = stats(rows);
  if (new Set(rows.map((r) => r.date)).size !== 7 || m.cost == null || m.result == null) return null;
  return { start, end, ...m };
}
