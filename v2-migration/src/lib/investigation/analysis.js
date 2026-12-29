import { addDays } from "../budgetPlanner/plannerStats";
import { change, ratio, summary } from "../guidedComparison";
import { strongestFactors, trafficBreakdown } from "../learning";
import { joinExtra } from "./files";

function sum(rows, key) {
  if (!rows.length || rows.some((r) => !Number.isFinite(r[key]))) return null;
  return rows.reduce((v, r) => v + r[key], 0);
}
const within = (date, p) => date >= p.start && date <= p.end;
function totals(part) {
  const clicks = sum(part, "clicks"),
    impressions = sum(part, "impressions");
  return {
    ...summary(sum(part, "cost"), sum(part, "result")),
    clicks,
    impressions,
    ctr: ratio(clicks, impressions),
    cvr: ratio(sum(part, "result"), clicks),
  };
}
function compare(part, periods) {
  const pair = [periods.previous, periods.current].map((p) => totals(part.filter((r) => within(r.date, p))));
  const [a, b] = pair;
  return { a, b, delta: change(a.cpa, b.cpa), gap: b.result != null && a.result != null ? b.result - a.result : null };
}
function describeChange(event, rows, periods, dims) {
  const part = rows.filter((row) => dims.every((k) => !event[k] || row[k] === event[k]));
  const starts = Array.from(new Set(part.map((r) => r.date))).sort();
  const after = starts.filter((d) => d >= event.date && d < addDays(event.date, 7) && starts.includes(addDays(d, -7)));
  const before = after.map((d) => addDays(d, -7));
  const a = totals(part.filter((row) => before.includes(row.date))),
    b = totals(part.filter((row) => after.includes(row.date)));
  return { event, days: after.length, a, b, before, after, delta: change(a.cpa, b.cpa), week: compare(part, periods) };
}
function crmReadout(file, periods) {
  if (!file?.rows) return null;
  const [a, b] = periods.map(({ p, tot }) => {
    const rows = file.rows.filter((r) => within(r.date, p));
    const customers = sum(rows, "customers"),
      sales = sum(rows, "sales"),
      orders = sum(rows, "orders"),
      d7 = sum(rows, "d7");
    return {
      customers,
      sales,
      orders,
      d7,
      cac: ratio(tot.cost, customers),
      roas: ratio(sales, tot.cost),
      d7cost: ratio(tot.cost, d7),
    };
  });
  return { a, b, delta: change(a.cac, b.cac), salesDelta: change(a.roas, b.roas) };
}

export function canInvestigate(data) {
  const periods = data?.report?.periods;
  return Boolean(
    data?.rows?.length &&
    data.meta.grain === "daily" &&
    periods &&
    addDays(periods.previous.start, 13) === periods.current.end &&
    addDays(periods.current.start, 6) === periods.current.end,
  );
}

// Each file is aggregated independently at its own grain. A campaign total is never replicated on every ad.
export function investigate(data, extras = {}, t = (k) => k) {
  if (!canInvestigate(data)) return null;
  const periods = data.report.periods;
  const rows = data.rows
    .map((r, i) => ({ ...r, ...data.identifiers?.[i] }))
    .filter((r) => within(r.date, periods.previous) || within(r.date, periods.current));
  const whole = compare(rows, periods);
  const { a, b } = whole;
  const history = joinExtra(data, extras.history, extras.confirmed, t),
    crm = joinExtra(data, extras.crm, extras.confirmed, t);
  const changes = (history?.rows || []).map((event) => describeChange(event, rows, periods, history.file.dims));
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(periods.previous.start, i);
    return {
      date,
      ...totals(rows.filter((r) => r.date === date)),
      events: changes.filter((v) => v.event.date === date),
    };
  });
  const value = crmReadout(crm, [
    { p: periods.previous, tot: a },
    { p: periods.current, tot: b },
  ]);
  const groups = new Map();
  for (const row of rows) {
    if (!row.creative && !row.campaign && !row.adId && !row.campaignId) continue;
    const id = JSON.stringify([
      row.channel,
      row.campaignId || row.campaign,
      row.setId || row.setName,
      row.adId || row.creative,
    ]);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(row);
  }
  const ads = Array.from(groups.values(), (part) => {
    const first = part[0];
    const stats = compare(part, periods);
    const gap = stats.a.cpa > 0 && stats.b.cost != null ? stats.b.cost / stats.a.cpa - stats.b.result : null;
    return {
      ...stats,
      name: first.creative || first.adId || first.campaign || first.campaignId,
      channel: first.channel,
      campaign: first.campaign,
      id: first.adId,
      missed: gap,
      tags: changes.filter(
        (c) =>
          history.file.dims.some((k) => c.event[k] && k !== "channel") &&
          part.some(
            (row) => row.date === c.event.date && history.file.dims.every((k) => !c.event[k] || row[k] === c.event[k]),
          ),
      ),
    };
  })
    .filter((x) => x.missed != null)
    .sort((x, y) => y.missed - x.missed);
  const driver = ads.find((v) => v.missed > 1e-6);
  const factors =
    trafficBreakdown(a, b, [a.clicks, b.clicks, a.impressions, b.impressions])?.filter(
      (f) => !data.meta.metaExport?.isLink || f.id !== "CVR",
    ) || [];
  const strongest = strongestFactors(factors);
  const lead = strongest.length === 1 ? strongest[0] : null;
  const synced = driver?.tags.filter((c) => c.days > 0 && c.delta > 0).sort((x, y) => y.days - x.days)[0];
  const conflict = value?.delta != null && whole.delta != null && value.delta * whole.delta < 0;
  const order = [];
  // This is a review order, not a probability or a statistical confidence score.
  if (conflict) order.push("crm");
  if (synced) order.push("history");
  if (driver) order.push("ad");
  if (factors.length) order.push("traffic");
  if (changes.length && !synced) order.push("history");
  if (value && !conflict) order.push("crm");
  return { whole, days, ads, driver, changes, synced, history, crm, value, factors, lead, order, conflict };
}
