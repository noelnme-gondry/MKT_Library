import { weekDates, datesOf, omitWeekdays } from "./reportDays";
import { addDays, dayDiff } from "./budgetPlanner/plannerStats";
import { factorsFor, mainFactor } from "./discovery";
import { stats, groupKey } from "./metaFirst";
import { change, ratio } from "./guidedComparison";

const stopped = new Set([
  "inactive",
  "paused by user",
  "일시중지",
  "중지",
  "removed",
  "일시중지됨",
  "not_eligible",
  "not eligible",
  "paused",
  "completed",
  "deleted",
  "archived",
  "off",
  "비활성",
  "비활성화",
  "일시 중지",
  "중지됨",
  "완료",
  "게재 중지",
  "삭제됨",
  "종료됨",
]);
export const nextWindow = (period) => ({ start: addDays(period.end, 1), end: addDays(period.end, 7) });
export const periodFor = (view) => view.periods?.current || { start: view.source.start, end: view.source.end };

export function delivery(group) {
  const latest = group.rows.reduce((last, r) => (last < r.date ? r.date : last), "");
  const values = new Set(group.rows.filter((r) => r.date === latest).map((r) => r.delivery));
  if (values.size !== 1) return "unknown";
  const value = [...values][0];
  if (stopped.has(value)) return "stopped";
  if (["active", "enabled", "사용 설정됨", "게재 중", "진행 중", "활성"].includes(value)) return "active";
  return "unknown";
}

// A high percentage on a tiny (or no longer delivering) ad is not a spending priority.
// Compare currency amounts instead of ranking raw percentage changes.
export function prioritize(view, groups) {
  const total = view.pair?.b || view.total;
  const all = groups
    .map((g) => ({ g, delivery: delivery(g), share: ratio(g.b.cost, total.cost) }))
    .filter((x) => x.g.b.cost > 0)
    .sort((a, b) => b.g.b.cost - a.g.b.cost);
  const open = all.filter((x) => x.delivery !== "stopped");
  const pool = open.length ? open : all;
  const eligible = pool.filter((x) => !x.g.partial);
  const largest = eligible[0] || pool[0];
  const risks = eligible
    .filter((x) => x.g.b.result === 0 || x.g.gap > 1e-7)
    .sort((a, b) => (b.g.gap ?? b.g.b.cost) - (a.g.gap ?? a.g.b.cost));
  const risk = risks[0];
  // Surface the spend leader when the candidate gap is less than one percent
  // of covered spend. This is a display heuristic, not a statistical test.
  const meaningful = risk && (risk.g.gap ?? risk.g.b.cost) >= total.cost * 0.01;
  const focus = meaningful ? risk : largest;
  const exception = all.filter((x) => x !== focus && x.g.gap > 1e-7).sort((a, b) => b.g.gap - a.g.gap)[0];
  const zero = all.filter((x) => x.g.b.result === 0);
  return { total, focus: focus?.g || groups[0], exception, all, zero, stoppedOnly: all.length > 0 && !open.length };
}

function baselineRows(view, g) {
  const period = periodFor(view);
  return g.rows?.filter(row => row.date >= period?.start && row.date <= period?.end) || [];
}

// Never pick an arbitrary parent when a single ad has conflicting identifiers.
// Different labels on different dates are allowed. Same-date splits must agree.
function conflictingParents(rows) {
  const days = new Map();
  for (const row of rows) {
    const other = days.get(row.date);
    if (other && (other.campaign !== row.campaign || other.creative !== row.creative ||
      other.group !== row.group)) return true;
    days.set(row.date, row);
  }
  return ["campaignId", "groupId"].some(key=>new Set(rows.map(row=>row[key] || "")).size > 1);
}

export function reviewKey(view, g, rows = baselineRows(view,g)) {
  const r = view.source;
  if (!rows.length || (!r.google && r.groupBy === "creative" && conflictingParents(rows))) return null;
  const row = rows.reduce((latest, next)=>next.date > latest.date ? next : latest);
  return {
    network: r.google ? "google" : "meta",
    level: r.level || "",
    field: g.id === "all" ? "all" : r.groupBy || "all",
    key: r.key || r.mapping.result,
    account: r.account || "",
    attribution: r.attribution || "",
    campaign: row.campaign || "",
    campaignId: row.campaignId || "",
    adSet: row.groupId || row.group || "",
    adId: row.adId || "",
    name: (!r.google && row[r.groupBy]) || g.name || "",
    group: g.id,
  };
}

export const reductionOptions = [5, 10, 20];
export const targetPrice = (baseline, pct) =>
  baseline > 0 && reductionOptions.includes(pct) ? baseline * (1 - pct / 100) : null;

function uniqueDailyRows(rows) {
  const segmented = rows.every((row) => !!row.segment);
  return new Set(rows.map((row) => JSON.stringify([row.date, segmented ? row.segment : ""]))).size === rows.length;
}

// A test copy will have a new ID. Only offer explicitly selected peers
// from the same reporting window, campaign and ad group as the original.
function eligibleVariants(rows, matches, daily, key, testCopy) {
  if (!key.adId || key.field !== "creative" || !["ctr", "perClick", "arrival", "hook", "hold"].includes(key.watch)) return [];
  const peerGroup = (row) =>
    row.groupId
      ? JSON.stringify(["id", row.groupId])
      : row.group && (row.campaignId || row.campaign)
        ? JSON.stringify(["name", row.campaignId || row.campaign, row.group])
        : null;
  const group = peerGroup(matches[0]);
  if (!group || !matches.every((x) => peerGroup(x) === group)) return [];
  const panel = new Map();
  for (const row of rows) {
    if (!row.adId || row.adId === key.adId) continue;
    if (!panel.has(row.adId)) panel.set(row.adId, []);
    panel.get(row.adId).push(row);
  }
  const variants = [];
  for (const [adId, items] of panel) {
    if (
      !items.every((x) => peerGroup(x) === group) ||
      !uniqueDailyRows(items) ||
      new Set(items.map((x) => x.date)).size !== (daily ? 7 : 1)
    )
      continue;
    const summary = stats(items);
    if (summary.cost > 0 && summary.result != null) {
      variants.push({
        adId,
        name: items.at(-1).creative,
        group: groupKey(items[0]),
        summary,
        sameCopy: matchesCopy(items, testCopy),
      });
    }
  }
  return variants;
}

// A reported asset can identify a candidate. It cannot prove which combination was served.
function matchesCopy(items, testCopy) {
  return !!testCopy && items.every((row) => row.copy?.includes(testCopy));
}

export function compareVariant(original, variant) {
  if (!(original.cost > 0 && variant.cost > 0 && original.cpa > 0 && variant.cpa > 0)) return "unavailable";
  if (
    (variant.result > 0 && variant.cost / (variant.result + 1) <= original.cpa && variant.cpa > original.cpa) ||
    (original.cost / (original.result + 1) <= variant.cpa && original.cpa > variant.cpa)
  )
    return "fragile";
  if (Math.min(original.result,variant.result)<10) return "sparse";
  if (original.ctr != null && variant.ctr > original.ctr && variant.cpa > original.cpa) return "tradeoff";
  if (
    variant.cpa < original.cpa &&
    variant.perClick != null &&
    original.perClick != null &&
    variant.perClick < original.perClick
  )
    return "quality";
  return variant.cpa < original.cpa ? "candidate" : "hold";
}
export function scopedGroup(view,g,segment){
 if(!segment)return g;
 const period=periodFor(view);
 const rows=g.rows.filter(x=>x.segment===segment);
 const current=rows.filter(x=>x.date>=period.start&&x.date<=period.end);
 return {...g,segment,rows,b:stats(current),partial:g.partial||(!view.source.range&&view.source.grain==="daily"&&new Set(current.map(x=>x.date)).size!==7)};
}
export function landingTotal(linkClicks, value) {
  return linkClicks && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}
export function snapshotWeek(
  view,
  g,
  question,
  note,
  scope,
  demo = false,
  reduction = null,
  customPrice = null,
  watch = null,
) {
  const { source: r } = view,
    b = g.b,
    period = periodFor(view);
  const rows = baselineRows(view,g);
  if (!uniqueDailyRows(rows) || !rows.length) return null;
  if (g.id === "all" && r.groupBy) return null;
  if (!b?.cost || b.result == null || g.partial || !period?.end || !r.currency || !g.rows?.length) return null;
  const identity = reviewKey(view,g,rows);
  if (!identity) return null;
  return {
    scope,
    period,
    metric: r.label,
    currency: r.currency,
    demo,
    action: question,
    note,
    week: {
      ...identity,
      segment:g.segment||"",
      clickGoal: !!r.isLink,
      impressions: b.impressions,
      clicks: b.clicks,
      landing: landingTotal(!r.google && view.link, b.landing),
      watch,
      baseline: watch ? b[watch] : null,
      reduction,
      target: customPrice > 0 ? customPrice : targetPrice(b.cpa, reduction),
    },
    cost: b.cost,
    result: b.result,
    cpa: b.cpa,
  };
}

export function matchPeriod(record, view, window) {
  const r = view?.source,
    k = record?.week;
  if (!k || !window?.end || !r?.end || !view.historyRows?.length) return { reason: "missing" };
  if ((k.network || "meta") !== (r.google ? "google" : "meta")) return { reason: "network" };
  if ((k.level || "") !== (r.level || "")) return { reason: "level" };
  if (record.currency !== r.currency) return { reason: "currency" };
  if (k.account && k.account !== r.account) return { reason: "account" };
  if (k.attribution !== (r.attribution || "")) return { reason: "attribution" };
  if (k.key !== (r.key || r.mapping.result)) return { reason: "goal" };
  if (k.field !== (r.groupBy || "all")) return { reason: "level" };
  if (window.start > r.end) return { reason: "early" };
  const daily = !r.range && r.grain === "daily";
  if (window.end < r.start || (!daily && (window.start < r.start || window.end > r.end))) return { reason: "dates" };
  if (r.range && (r.dates !== 1 || window.start !== r.start || window.end !== r.end)) return { reason: "dates" };
  const windowRows = view.historyRows.filter((row) =>
    daily ? row.date >= window.start && row.date <= window.end : row.date === window.start,
  );
  if (!windowRows.length) return { reason: "dates" };
  const rows = k.segment?windowRows.filter(x=>x.segment===k.segment):windowRows;
  if(!rows.length)return {reason:"segment"};
  const byAd = k.field === "creative" && k.adId;
  const byCampaign = k.field === "campaign" && k.campaignId;
  // Check the entire ID match before summing. Filtering away just the rows with
  // a conflicting parent can make a partial total look like a complete week.
  const matches = byAd ? rows.filter(row => row.adId === k.adId) : rows.filter((row) => {
    if (byCampaign) return row.campaignId === k.campaignId;
    if (r.google) return row.entity === k.group;
    if (k.field === "all") return true;
    if (row[k.field] !== k.name) return false;
    if (k.adSet && k.adSet !== (row.groupId || row.group)) return false;
    if (k.field === "creative" && k.campaignId) return k.campaignId === row.campaignId;
    return !k.campaign || row.campaign === k.campaign;
  });
  if (!matches.length) return { reason: "entity" };
  if (byAd) {
    if (k.campaignId && matches.some(row=>row.campaignId !== k.campaignId)) return {reason:"campaignId"};
    if (!k.campaignId && k.campaign && matches.some(row=>row.campaign !== k.campaign)) return {reason:"campaignName"};
    if (k.adSet && matches.some(row=>(row.groupId || row.group) !== k.adSet)) return {reason:"adSet"};
    if (!r.google && conflictingParents(matches)) return {reason:"identityConflict"};
  }
  const distinct = datesOf(matches);
  if (daily && distinct.size !== 7) {
    const missing = weekDates(window.start).filter(day=>!distinct.has(day));
    const visible = datesOf(windowRows);
    const absent = missing.filter(day=>!visible.has(day));
    return { reason:"gaps", missing, absent, filtered:view.historyRows.length !== r.total };
  }
  if (!daily && distinct.size !== 1) return {reason:"gaps"};
  if (!uniqueDailyRows(matches) || new Set(matches.map((row) => row.adId || row.campaignId || "")).size > 1)
    return { reason: "ambiguous" };
  const after = stats(matches);
  if (after.cost == null || after.result == null) return { reason: "missing" };
  return { after, byAd, byCampaign, matches, daily, rows };
}

// Inspect a full daily export only. A separate weekly snapshot has no daily distribution.
function costSensitivity(rows, periods, before, after) {
  if (!(before.cpa > 0 && after.cpa > 0) || Math.min(before.result,after.result) < 10) return;
  const delta = change(before.cpa,after.cpa);
  if (Math.abs(delta) < .005) return;
  const pairs = omitWeekdays(rows,periods,["cost","result"]);
  for (const {a,b,dates} of pairs || []) {
    const prices = [a,b].map(day=>day.cost > 0 ? ratio(day.cost,day.result) : null);
    const reduced = change(...prices);
    if (reduced == null || Math.abs(reduced) < .005 || Math.sign(delta) !== Math.sign(reduced))
      return {dates,prices};
  }
}

export function matchWeek(record, view) {
  if (!record?.period?.end) return { reason: "missing" };
  const window = nextWindow(record.period);
  const match = matchPeriod(record, view, window);
  if (match.reason) return match;
  const { after, byAd, byCampaign, matches, daily, rows } = match;
  const r = view.source, k = record.week;
  const saved = {
    ...record,
    impressions: k.impressions,
    clicks: k.clicks,
    landing: landingTotal(!r.google && view.link, k.landing),
    ctr: ratio(k.clicks, k.impressions),
    perClick: ratio(record.result, k.clicks),
  };
  const equalLength = dayDiff(record.period.start, record.period.end) === 6;
  // Re-read only the same entity, segment, dates and objective. Never mix a
  // revised cost with the saved count or silently rewrite the archived plan.
  const prior = daily && equalLength && !record.demo && r.start <= record.period.start
    ? matchPeriod(record,view,record.period) : null;
  const revision = prior?.after && ["cost","result"].some(key=>Math.abs(prior.after[key]-record[key]) > 1e-6)
    ? {cost:record.cost,result:record.result} : undefined;
  const before = revision ? {...saved,...prior.after} : saved;
  const baseline = revision ? before[k.watch] : k.baseline;
  const weekday = prior?.after && !revision
    ? costSensitivity([...prior.matches,...matches],{previous:record.period,current:window},before,after)
    : undefined;
  const factors = factorsFor({ a: before, b: after }, r.isLink);
  const met = k.target > 0 && after.cpa > 0 ? after.cpa <= k.target * (1 + Number.EPSILON * 4) : null;
  return {
    window,
    linkClicks: !r.google && view.link,
    met,
    variants: eligibleVariants(rows, matches, daily, k, record.testCopy),
    sameCopy: matchesCopy(matches, record.testCopy),
    after,
    before,
    revision,
    weekday,
    equalLength,
    factors,
    lead: mainFactor(factors),
    signal: k.watch && baseline != null ? { key: k.watch, before: baseline, after: after[k.watch] } : null,
    delta: after.cost ? change(before.cpa, after.cpa) : null,
    needsConfirmation: !(byAd || byCampaign) || !k.attribution || !k.account,
  };
}

// Restrict calendar contents to generic instructions and dates. No uploaded names or metrics.
export function calendarEvent(record, href, t, now = new Date()) {
  const day = addDays(record.period.end, 8);
  const stamp = (v) => v.replaceAll("-", "");
  const date = now.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Growth Opt Playbook//Review//EN",
    "BEGIN:VEVENT",
    "UID:" + record.id + "@growthoptplaybook.com",
    "DTSTAMP:" + date,
    "DTSTART;VALUE=DATE:" + stamp(day),
    "DTEND;VALUE=DATE:" + stamp(addDays(day, 1)),
    "SUMMARY:" + t("광고 결과 확인", "Review ad results"),
    "DESCRIPTION:" + nextWindow(record.period).start + " - " + nextWindow(record.period).end + " CSV",
    "URL:" + href,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"));
}
