import { stats } from "./metaFirst";
import { delivery } from "./weeklyLoop";
import { ratio } from "./guidedComparison";
import { landingBreakdown } from "./weeklyReviewPlus";

// For a weighted rate, split the observed change exactly into changes in
// segment weights and changes in rates using the mean of both orders.
export function segmentBridge(view, g, metric = "ctr") {
  if (!view.pair || g.partial || !g.a || !g.rows.every((r) => r.segment)) return null;
  const base = metric === "ctr" ? "impressions" : "clicks",
    outcome = metric === "ctr" ? "clicks" : "result";
  const groups = new Map();
  for (const row of g.rows) {
    if (!groups.has(row.segment)) groups.set(row.segment, [[], []]);
    groups.get(row.segment)[row.date < view.periods.current.start ? 0 : 1].push(row);
  }
  if (groups.size < 2) return null;
  const items = [];
  for (const [name, [old, now]] of groups) {
    const a = stats(old),
      b = stats(now);
    if (!(a[base] > 0 && b[base] > 0) || a[outcome] == null || b[outcome] == null) return null;
    const w0 = ratio(a[base], g.a[base]),
      w1 = ratio(b[base], g.b[base]);
    if (w0 == null || w1 == null) return null;
    const v0 = a[outcome] / a[base],
      v1 = b[outcome] / b[base];
    items.push({ name, w0, w1, v0, v1, mix: ((w1 - w0) * (v0 + v1)) / 2, within: ((v1 - v0) * (w1 + w0)) / 2 });
  }
  const mix = items.reduce((sum, x) => sum + x.mix, 0),
    within = items.reduce((sum, x) => sum + x.within, 0);
  const delta = g.b[outcome] / g.b[base] - g.a[outcome] / g.a[base];
  if (!Number.isFinite(delta) || Math.abs(delta - mix - within) > 1e-8) return null;
  const shifted = delta < 0 && mix < within;
  // Identify the change in exposure, not a supposed loss for a segment that gained share.
  items.sort((a, b) => (shifted ? Math.abs(b.w1 - b.w0) - Math.abs(a.w1 - a.w0) : a.within - b.within));
  return { metric, delta, mix, within, items, shifted };
}

// Compare a fixed panel of other ads in the same ad set/group, in the
// same segment when available. A concurrent comparison is not an A/B test.
export function siblingCheck(view, g, split) {
  if (
    !view.pair ||
    g.partial ||
    view.source.groupBy !== "creative" ||
    (view.source.google && view.source.level !== "ad")
  )
    return null;
  const key = (row) =>
    row.groupId ||
    ((row.campaignId || row.campaign) && row.group
      ? JSON.stringify([row.campaignId || row.campaign, row.group])
      : null);
  const id = key(g.rows[0]);
  if (!id || !g.rows.every((row) => key(row) === id)) return null;
  const segment = split && !split.shifted ? split.items[0].name : null;
  const filter = (rows) => (segment ? rows.filter((row) => row.segment === segment) : rows);
  const active = filter(g.rows);
  const dates = new Set(active.map((r) => r.date));
  const count = view.source.grain === "weekly" ? 2 : 14;
  if (dates.size !== count) return null;
  const others = [];
  for (const item of view.groups) {
    if (item.id === g.id || item.partial || !item.rows.every((row) => key(row) === id)) continue;
    const rows = filter(item.rows);
    if (new Set(rows.map((r) => r.date)).size === count) others.push({ item, rows });
  }
  if (!others.length) return null;
  const pair = (rows) => {
    const date = view.periods.current.start;
    const a = stats(rows.filter((r) => r.date < date)),
      b = stats(rows.filter((r) => r.date >= date));
    if (!(a.ctr > 0 && b.ctr != null)) return null;
    return { a: a.ctr, b: b.ctr, change: b.ctr - a.ctr };
  };
  const current = pair(active),
    peers = pair(others.flatMap((p) => p.rows));
  if (!current || !peers) return null;
  return {
    current,
    peers,
    segment,
    group: g.rows[0].group,
    count: others.length,
    name: others.length === 1 ? others[0].item.name : "",
    gap: current.change - peers.change,
  };
}

export function investigateAd({ view, g, lead, factors, proof, mix }) {
  const { a, b } = g,
    r = view.source;
  const status = delivery(g);
  const driver = lead?.id;
  const signal = driver === "CVR" ? "perClick" : "ctr";
  const split = segmentBridge(view, g, signal);
  const landing = landingBreakdown(g, view);
  const siblings = driver === "CTR" ? siblingCheck(view, g, split) : null;
  const plan = { driver, split, landing, siblings };
  const decide = (kind, watch = null) => ({ ...plan, kind, watch });
  if (!b.cost || g.partial) return decide("missing");
  if (status === "stopped") return decide("stopped");
  if (b.result === 0) return decide(r.level === "term" ? "query" : "zero");
  if (!a?.cost || !a.cpa) return decide(r.level === "term" ? "query" : "alone");
  if (proof.one || proof.flips?.length) return decide("fragile");
  if (!view.pair) {
    const offset = factors.find((f) => f.amount > 0);
    const saving = factors.find((f) => f.amount < 0);
    if (g.delta <= 0 && offset && saving) return { ...decide("offset"), offset, saving };
    return decide(r.level === "term" ? "query" : "peers");
  }
  if (g.delta <= 0 && b.result < a.result && b.cost < a.cost) return decide("volume");
  if (mix?.moved && mix.shift > 0 && mix.shift > Math.abs(mix.within) && view.pair.delta > 0 && g.delta <= 0)
    return decide("allocation");
  if (!(g.delta > 0)) return decide("keep");
  if (!lead || lead.amount <= 0) return decide("uncertain");
  if ((driver === "CTR" || driver === "CVR") && split?.shifted) return decide("mix", signal);
  if (driver === "CVR" && landing && landing.terms[0].amount > 0 && landing.terms[0].amount > landing.terms[1].amount)
    return decide("arrival", "arrival");
  if (r.level === "term") return decide("query", "perClick");
  if (driver === "CTR" && siblings?.peers.change < 0 && siblings.gap >= -1e-8) return decide("shared", "ctr");
  if (driver === "CTR") return decide("creative", "ctr");
  if (driver === "CVR") return decide("landing", "perClick");
  if (driver === "CPM" || driver === "CPC") return decide("cost", driver.toLowerCase());
  return decide("uncertain");
}
