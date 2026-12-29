import { addDays } from "./budgetPlanner/plannerStats";
import { datedIdentity, groupKey, stats } from "./metaFirst";
import { trafficBreakdown } from "./learning";
import { ratio, change } from "./guidedComparison";

export const defaults = { threshold: 20, lag: 0, target: "", cap: "" };
export const minResults = 30;
export const cutLimit = 20;
export function recentDrivers(view, id, date) {
  if (!view || view.source.isLink) return [];
  const rows = view.historyRows.filter((r) => id === "all" || groupKey(r) === id);
  const [a, b] = [-7, 0].map((offset) => {
    const start = addDays(date, offset - 2),
      end = addDays(date, offset);
    const selected = rows.filter((r) => r.date >= start && r.date <= end);
    return new Set(selected.map((r) => r.date)).size === 3 ? stats(selected) : null;
  });
  if (!a?.cpa || !b?.cpa) return [];
  return (trafficBreakdown(a, b, [a.clicks, b.clicks, a.impressions, b.impressions]) || [])
    .filter((x) => Number.isFinite(x.amount))
    .sort((a, b) => b.amount - a.amount);
}
const order = ["alert", "zero", "low", "spike", "hold", "clear"];
const keyDay = (date) => Date.parse(date + "T00:00:00Z") / 86400000;
const iso = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const exceeds = (value, unit, threshold) => value !== null && unit > 0 && value / unit >= 1 + threshold / 100 - 1e-10;

export function validRules(rules) {
  return (
    rules &&
    [10, 15, 20, 30, 50].includes(rules.threshold) &&
    [0, 1, 2, 3].includes(rules.lag) &&
    [rules.target, rules.cap].every((x) => x === "" || (Number(x) > 0 && Number(x) <= 1e15))
  );
}
function roll(series, end, length) {
  let cost = 0,
    result = 0;
  for (let i = end - length + 1; i <= end; i++) {
    const day = series.get(i);
    if (!day || day.invalid) return null;
    cost += day.cost;
    result += day.result;
  }
  return { cost, result, cpa: ratio(cost, result) };
}
function weekday(series, n, target) {
  const row = series.get(n);
  if (!row || row.invalid || !row.cost) return null;
  const cpa = ratio(row.cost, row.result);
  if (target) return { ...row, cpa, unit: Number(target), weeks: 0 };
  let cost = 0,
    result = 0,
    weeks = 0;
  for (let w = 1; w <= 4; w++) {
    const prev = series.get(n - 7 * w);
    if (!prev || prev.invalid || !(prev.cost > 0) || prev.cost < row.cost / 1.5 || prev.cost > row.cost * 1.5) continue;
    cost += prev.cost;
    result += prev.result;
    weeks++;
  }
  return { ...row, cpa, unit: ratio(cost, result), weeks, referenceCount: result };
}
function read(series, end, rules) {
  const { threshold, target } = rules;
  const recent = roll(series, end, 3);
  if (!recent || !recent.cost) return { status: "hold", recent };
  const days = [end - 2, end - 1, end].map((i) => weekday(series, i, target));
  if (!recent.result) return { status: "zero", recent, days };
  if (!days.every((d) => d?.unit > 0)) return { status: "hold", recent, days };
  const count = days.filter((d) => exceeds(d.cpa, d.unit, threshold)).length;
  const unit = recent.cost / days.reduce((sum, d) => sum + d.cost / d.unit, 0);
  const delta = change(unit, recent.cpa);
  const gap = recent.cost - recent.result * unit;
  const small = recent.result < minResults || (!target && days.reduce((s, d) => s + d.referenceCount, 0) < minResults);
  const status = small || days.some((d) => !d.result) ? "low" : count === 3 ? "alert" : count ? "spike" : "clear";
  return { status, recent, days, count, unit, delta, gap };
}
// Always evaluate the next seven dates against the frozen original rate. Never impute missing days.
function resolve(series, end, unit, threshold) {
  const week = roll(series, end + 7, 7);
  if (!week || !week.cost) return { outcome: "missing" };
  if (!week.result) return { outcome: "zero", week };
  if (week.result < minResults || !unit) return { outcome: "low", week };
  return { outcome: exceeds(week.cpa, unit, threshold) ? "high" : "inside", week };
}
function history(series, end, rules) {
  const events = [];
  let next = -Infinity;
  for (const day of [...series.keys()].sort((a, b) => a - b)) {
    if (day < next || day + 7 > end) continue;
    const trial = read(series, day, rules);
    if (trial.status !== "alert") continue;
    events.push({ date: iso(day), name: series.get(day).identity.name, unit: trial.unit,
      ...resolve(series, day, trial.unit, rules.threshold) });
    // One open follow-up per entity.
    next = day + 8;
  }
  return events;
}
export function scan(view, rules = defaults, { quick = false } = {}) {
  const r = view?.source;
  if (!r?.ready || r.range || r.grain !== "daily" || !validRules(rules)) return null;
  const end = keyDay(r.end) - rules.lag;
  const byId = new Map(),
    total = new Map();
  function add(series, n, row) {
    const d = series.get(n) || { date: row.date, cost: 0, result: 0 };
    if (!(Number.isFinite(row.cost) && row.cost >= 0 && Number.isFinite(row.result) && row.result >= 0))
      d.invalid = true;
    else {
      d.cost += row.cost;
      d.result += row.result;
    }
    series.set(n, d);
    return d;
  }
  const field = r.groupBy;
  const rows = view.historyRows;
  const uniform = field && rows.every((row) => row[field]);
  if (field && !uniform) return null;
  for (const row of rows) {
    const day = keyDay(row.date);
    if (day > end) continue;
    const id = field ? groupKey(row) : "all";
    if (!byId.has(id))
      byId.set(id, {
        id,
        series: new Map(),
        code: row.adId || row.campaignId || "",
        stable: !!(row.adId || (!row.creative && row.campaignId)),
      });
    const g = byId.get(id);
    const entry = add(g.series, day, row);
    entry.identity = datedIdentity(entry.identity, row, r);
    if (g.latest == null || g.latest <= day) {
      g.name = entry.identity.name;
      g.latest = day;
      g.parent = entry.identity.parent;
      g.nameConflict = !!entry.identity.conflict;
    }
    add(total, day, row);
  }
  const groups = [],
    events = [];
  for (const g of byId.values()) {
    if (!quick) for (const event of history(g.series, end, rules)) events.push({ ...event, code: g.code, id: g.id });
    if (g.latest < end - 6) continue;
    const detail = read(g.series, end, rules);
    const before = roll(g.series, end - 7, 3);
    const volumeChange = detail.recent && before ? detail.recent.result - before.result : null;
    const trend = quick ? null : Array.from({ length: 14 }, (_, i) => weekday(g.series, end - 13 + i, rules.target));
    groups.push({ ...g, ...detail, trend, volumeChange });
  }
  groups.sort(
    (a, b) =>
      order.indexOf(a.status) - order.indexOf(b.status) ||
      (b.gap ?? b.recent?.cost ?? 0) - (a.gap ?? a.recent?.cost ?? 0),
  );
  const alerts = groups.filter((g) => g.status === "alert");
  const current = roll(total, end, 3),
    prior = roll(total, end - 7, 3);
  const recent = roll(total, end, 7);
  const down = groups.filter((g) => g.volumeChange < 0),
    up = groups.filter((g) => g.volumeChange > 0);
  const offset =
    down.length && up.length && byId.size === groups.length && groups.every((g) => g.volumeChange !== null)
      ? {
          lost: -down.reduce((sum, g) => sum + g.volumeChange, 0),
          gained: up.reduce((sum, g) => sum + g.volumeChange, 0),
          leader: up.reduce((a, b) => (a.volumeChange >= b.volumeChange ? a : b)),
        }
      : null;
  return {
    offset,
    groups,
    alerts,
    byId,
    rules,
    date: iso(end),
    events: events.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)),
    gap: alerts.reduce((sum, g) => sum + g.gap, 0),
    recent,
    delta: change(prior?.cpa, current?.cpa),
    scope: {
      account: r.account || "",
      currency: r.currency,
      objective: r.key || r.mapping.result,
      metric: r.mapping.result,
      attribution: r.attribution || "",
      field: field || "",
    },
  };
}
// Zero results is an observation, not a computable unit cost. Never turn an
// empty set of eligible comparisons into a clean bill of health.
export function spendVerdict({groups,alerts}) {
  const held = groups.filter(g=>g.status==="low" || g.status==="hold");
  const zero = groups.filter(g=>g.status==="zero").length;
  const reviewed = groups.length - held.length - zero;
  const state = alerts.length ? "warning" : zero ? "zero" : !reviewed ? "hold" : held.length ? "partial" : "checked";
  return {state, held, zero, reviewed};
}

// A spending ceiling is a constraint, not a forecast of marginal returns.
// Only show candidate reductions, at most 20% of each flagged item's last 7 days.
export function budgetPlan(report) {
  const { recent, alerts, rules } = report;
  if (!recent || !rules.cap) return null;
  const over = Math.max(0, recent.cost - Number(rules.cap));
  let rest = over;
  const cuts = [];
  for (const g of alerts) {
    const week = roll(g.series, keyDay(report.date), 7);
    if (!week || !rest) continue;
    const scale = report.scope.currency === "KRW" ? 1 : 100;
    const amount = Math.floor(Math.min(rest, (week.cost * cutLimit) / 100) * scale + 1e-8) / scale;
    if (amount > 0) {
      cuts.push({ id: g.id, name: g.name, amount, cost: week.cost });
      rest -= amount;
    }
  }
  return { over, cuts, rest: Math.round(rest * 100) / 100 };
}
export function freeze(report, actions = {}) {
  const { date, scope, rules, groups } = report;
  return {
    date,
    scope,
    rules,
    items: groups.map(({ id, name, code, stable, unit, status, recent }) => ({
      id,
      name,
      code,
      stable,
      unit: unit || null,
      status,
      cpa: recent?.cpa ?? null,
      action: actions[id] || "watch",
    })),
  };
}
export function canTrack(report) {
  return Boolean(
    report?.groups.length && report.scope.objective && (report.scope.account || report.groups.some((g) => g.stable)),
  );
}
export function mismatch(old, report) {
  if (!old || !report) return "invalid";
  for (const key of ["currency", "account", "objective", "metric", "attribution", "field"])
    if (old.scope[key] !== report.scope[key]) return key;
  if (!old.scope.account && !old.items.some((g) => g.stable && report.byId.has(g.id))) return "account";
  if (report.date < old.date) return "older";
  return "";
}
// The review date is already lag-adjusted. The follow-up is always the
// following seven dates. The importer needs 14 calendar days ending at
// the raw export cutoff, including the days the user will choose to skip.
export function watchWindow(date,lag) {
  const due=addDays(date,7);
  const through=addDays(due,lag);
  return {due,through,start:addDays(through,-13)};
}

// Labels shown with the seven-day result stop at the same cutoff as its spend.
function followUpLabel(group, end) {
  if (!group || group.latest <= end) return null;
  if (group.latest <= end+7) return group;
  for (let day = end+7; day > end; day--) {
    const observed = group.series.get(day)?.identity;
    if (observed) return {name: observed.name, nameConflict: observed.conflict};
  }
  return null;
}

export function followUp(old, report) {
  if (mismatch(old, report)) return null;
  const end=keyDay(old.date);
  const window=watchWindow(old.date,report.rules.lag);
  const remaining=Math.max(0,keyDay(window.due)-keyDay(report.date));
  const priorIds=new Set(old.items.map(item=>item.id));
  const otherCodes=report.groups.filter(g=>g.stable && g.code && !priorIds.has(g.id)).slice(0,2).map(g=>g.code);
  const items = old.items
    .filter((g) => ["alert", "zero"].includes(g.status) || g.action !== "watch")
    .map((item) => {
      const current = report.byId.get(item.id);
      const label = followUpLabel(current, end);
      const nameConflict = !!label?.nameConflict;
      const renamed = label && !nameConflict && item.stable && item.code && item.code===current?.code &&
        item.name!==label.name ? label.name : "";
      if (remaining) return {...item,renamed,nameConflict,outcome:"pending"};
      const feedback = current ? resolve(current.series,end,item.unit,old.rules.threshold) : {outcome:"missing"};
      if (feedback.outcome!=="missing") return {...item,renamed,nameConflict,...feedback};
      const days=Array.from({length:7},(_,i)=>current?.series.get(end+i+1));
      const observed=days.filter(day=>day && !day.invalid).length;
      const missing=!current ? "identity" : !days.some(Boolean) ? "absent" :
        observed<7 ? "incomplete" : "noSpend";
      return {...item,renamed,nameConflict,...feedback,missing,observed};
    });
  const priorAlerts = new Set(old.items.filter((g) => g.status === "alert").map((g) => g.id));
  return {items,...window,remaining,otherCodes,fresh:report.alerts.filter(g=>!priorAlerts.has(g.id))};
}
