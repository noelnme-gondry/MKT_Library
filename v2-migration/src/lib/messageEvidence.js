import { googleSource } from "./adTable";
import { stats } from "./metaFirst";
import { ratio } from "./guidedComparison";
import { weekDates, datesOf, intervalGap, missingDates, weekdayTotals, omitWeekdays } from "./reportDays";
import { STATS } from "@/utils/abTestMath";

const ko = (x) => x;
const groupBy = (rows, key) => {
  const map = new Map();
  for (const row of rows) {
    const id = key(row);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  }
  return map;
};
function sides(rows, periods) {
  return periods
    ? [rows.filter((x) => x.date < periods.current.start), rows.filter((x) => x.date >= periods.current.start)]
    : [[], rows];
}
export function observedDays(gap,t=ko) {
  const [a,b]=gap.observed;
  if (gap.expected) return t(a + "/" + gap.expected + "일 확인",a + "/" + gap.expected + " days observed");
  return t("이전 " + a + "/7일 · 이번 " + b + "/7일", "Prior " + a + "/7 days · Now " + b + "/7 days");
}

// Match actual dates seven days apart, not row positions or the shorter week.
// This projection is descriptive only and never supplies missing daily rows.
function partialWeek(left,right,calendar) {
  const prior = datesOf(left), now = datesOf(right);
  const missing = [...calendar[0].filter(d=>!prior.has(d)), ...calendar[1].filter(d=>!now.has(d))];
  if (!missing.length) return null;
  const paired = calendar[0].map((day,i)=>prior.has(day) && now.has(calendar[1][i]));
  const gap = {observed:[prior.size,now.size], missing, pairs:paired.filter(Boolean).length};
  if (gap.pairs) {
    const totals = [left,right].map((rows,i)=>{
      const shared = new Set(calendar[i].filter((_,j)=>paired[j]));
      return stats(rows.filter(row=>shared.has(row.date)));
    });
    gap.clicks = totals.map(x=>x.clicks);
    gap.results = totals.map(x=>x.result);
  }
  return gap;
}
const truth = (row, key) => row[key] || "";
const same = (a, b, key) =>
  a[key + "Id"] && b[key + "Id"] ? a[key + "Id"] === b[key + "Id"] : !!truth(a, key) && a[key] === b[key];
const sameGroup = (a, b) => same(a, b, "campaign") && same(a, b, "group");
const dim = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^(휴대전화|휴대폰|mobile phones?)$/, "mobile")
    .replace(/^(데스크톱|컴퓨터|computers)$/, "desktop")
    .replace(/^(태블릿|tablets)$/, "tablet");

// Match the group even when no query row identifies a particular ad. Never
// turn a group-level association into a term-to-headline impression join.
export function queryEvidence(ctx, parsed, previousAd = null, onMatchedTerm = null) {
  const { view, g, plan, t = ko } = ctx;
  const r = view.source,
    target = g.rows[0];
  const direct = r.level === "term";
  const fail = (k, e) => ({ error: t(k, e) });
  if (!direct && !parsed?.google?.fields?.term)
    return fail(
      "‘검색어’ 열이 있는 구글 검색어 보고서를 넣어주세요. 키워드와 검색어는 달라요.",
      "Open a Search terms export, not a Keyword report.",
    );
  const q = direct ? r : googleSource(parsed, {}, t);
  if (!q.readRows) return { error: q.reason };
  if (!q.fields.clicks || !q.fields.impressions)
    return fail("검색어 보고서에 노출수와 클릭수를 모두 넣어주세요.", "Include Impressions and Clicks.");
  if (!direct && (!r.currency || !q.currency || r.currency !== q.currency))
    return fail("두 보고서의 통화 코드를 같게 맞춰주세요.", "Include identical currency codes in both files.");
  if (!direct && r.account && q.account && r.account !== q.account)
    return fail("서로 다른 계정이에요. 같은 계정에서 다시 받으세요.", "Use exports from the same account.");
  const currentOnly = !!previousAd && !view.periods;
  const bounds = view.periods ? { start: view.periods.previous.start, end: view.periods.current.end } : r;
  if (
    !direct &&
    (!bounds.start ||
      !bounds.end ||
      !q.start ||
      !q.end ||
      q.start !== bounds.start ||
      q.end !== bounds.end ||
      ((!!view.periods || currentOnly) && q.range))
  )
    return fail(
      "" +
        (bounds.start && bounds.end
          ? bounds.start + " ~ " + bounds.end + " 기간으로 맞추고 일별로 받아주세요."
          : "두 보고서에 일 열을 넣어 다시 받아주세요."),
      "Use the same dates and daily detail in both reports.",
    );
  if (!direct && (!target || !sameGroup(target, target) || !g.rows.every((x) => sameGroup(x, target))))
    return fail(
      "기존 광고에 캠페인과 광고그룹을 함께 포함해야 연결할 수 있어요.",
      "Include campaign and ad group in the base report.",
    );
  // googleSource deliberately leaves fields.adId empty on term-level rows.
  // The optional join ID is kept separately in row.termAdId.
  const byAd = !direct && !!parsed.google.fields.adId && r.level === "ad";
  if (byAd && !target.adId) return fail("광고 보고서에도 광고 ID를 넣어주세요.", "Include Ad ID in both reports.");
  if (byAd && q.readRows.some(x => sameGroup(x,target) && !x.termAdId))
    return fail("검색어의 광고 ID가 비어 있어요. ID가 있는 행과 없는 행을 섞지 마세요.", "Some queries have no ad ID. Use a consistent breakdown.");
  let rows = direct ? g.rows : q.readRows.filter((x) => sameGroup(x, target) && (!byAd || x.termAdId === target.adId));
  if (!rows.length)
    return fail(
      "같은 캠페인·광고그룹 또는 광고 ID를 찾지 못했어요. 광고 관리자의 필터를 확인하세요.",
      "No matching campaign and ad group or ad ID.",
    );
  let base = direct ? g.rows : byAd ? g.rows : view.rows.filter((x) => sameGroup(x, target));
  if (!direct)
    for (const key of ["campaignId", "groupId"]) {
      const ids = new Set([...base, ...rows].map((x) => x[key]).filter(Boolean));
      if (ids.size > 1)
        return fail(
          "같은 이름에 다른 ID가 있어요. 두 표에 캠페인 ID와 광고그룹 ID를 모두 넣어주세요.",
          "Ambiguous names. Include both campaign and group IDs.",
        );
    }
  let segment = plan.split && !plan.split.shifted && r.fields.device ? plan.split.items[0]?.name : "";
  // On first use there may be no two-week split to guide the join. Never label
  // a single-device export as all-device evidence or use an all-device baseline.
  if (!segment && !direct && !previousAd && !view.periods && r.fields.device && q.fields.device) {
    const devices = new Set(rows.map(x=>dim(x.segment)));
    if (devices.size===1) {
      const same = base.find(x=>devices.has(dim(x.segment)));
      if (!same) return fail("같은 기기가 없어요. 두 보고서의 기기 필터를 확인하세요.", "Missing matching device.");
      segment = same.segment;
    }
  }
  if (segment && !q.fields.device)
    return fail("검색어 보고서에도 기기 열을 넣어주세요.", "Include Device in the search terms report.");
  if (segment) {
    base = base.filter((x) => dim(x.segment) === dim(segment));
    rows = rows.filter((x) => dim(x.segment) === dim(segment));
    if (!rows.length)
      return fail("같은 기기가 없어요. 두 보고서의 기기 필터를 확인하세요.", "Missing matching device.");
  }
  const daily = !!view.periods;
  const [prior, now] = sides(rows, view.periods);
  const calendar = daily ? [weekDates(view.periods.previous.start),weekDates(view.periods.current.start)] : null;
  const currentDates = currentOnly ? weekDates(r.start) : null;
  if (!direct && daily) {
    const seen = datesOf(rows);
    const missing = calendar.flat().filter(day=>!seen.has(day));
    if (missing.length) {
      const dates = missingDates(missing,t);
      return fail(dates + "에 같은 범위의 검색어가 없어요. 필터를 확인하고 일별 14일을 다시 받으세요. 누락은 0으로 채우지 않아요.",
        "No matching queries on " + dates + ". Check filters and export all 14 dates. Missing days are unknown.");
    }
  }
  const scope = (x) => (daily || currentOnly ? x.date : "all");
  const totals = groupBy(base, scope);
  const exceeds = (observed, parent) => ["clicks", "impressions", "cost", ...(previousAd ? ["result"] : [])]
    .some(k => parent[k] == null || observed[k] == null || observed[k] > parent[k] + 1e-6);
  // Weekly return has a saved aggregate for the previous ad, never its daily
  // rows or a previous group total. Do not manufacture either denominator.
  if (previousAd && !currentOnly && byAd && exceeds(stats(prior), previousAd))
    return fail("이전 검색어 합계가 저장한 광고보다 커요. 기간과 필터를 확인하세요.", "Prior query totals exceed the saved ad totals.");
  if (!direct)
    for (const [day, items] of groupBy(rows, scope)) {
      if (previousAd && !currentOnly && day < view.periods.current.start) continue;
      const observed = stats(items),
        parent = stats(totals.get(day) || []);
      if (exceeds(observed, parent))
        return fail(
          "검색어 합계가 원본보다 커요. 같은 계정·필터로 그룹 전체 광고와 검색어를 받으세요.",
          "Query totals exceed the original. Match filters and include all group ads.",
        );
    }
  const [past, current] = sides(base, view.periods);
  const coverage = [
    ratio(stats(prior).impressions, previousAd ? (byAd ? previousAd.impressions : null) : stats(past).impressions),
    ratio(stats(now).impressions, stats(current).impressions),
  ];
  const terms = [];
  for (const [term, items] of groupBy(rows, (row) => row.creative)) {
    // Expose only the validated group/device slice to an in-memory chart, never to the saved decision.
    onMatchedTerm?.(term, items);
    const [left, right] = sides(items, view.periods);
    const a = stats(left),
      b = stats(right);
    const gap = daily ? partialWeek(left,right,calendar)
      : !currentOnly && !q.range && q.start && q.end ? intervalGap(right,q.start,q.end) : null;
    const matched = daily && !gap && a.impressions > 0 && b.impressions > 0;
    const observed = currentOnly && datesOf(right);
    // Average the two orders of substitution. The components sum to the click difference.
    const response = matched ? ((b.ctr - a.ctr) * (a.impressions + b.impressions)) / 2 : null;
    const exposure = matched ? ((b.impressions - a.impressions) * (a.ctr + b.ctr)) / 2 : null;
    const days = matched ? pairedCheck(items, view.periods, "clicks") : null;
    let kind = "stable";
    if (gap) kind = "missing";
    else if (!b.impressions || (daily && !a.impressions)) kind = "unexposed";
    else if (!q.isLink && b.result === 0 && b.cost > 0) kind = "zero";
    else if (!matched) kind = "total";
    else if (
      !q.isLink &&
      a.perClick > 0 &&
      b.perClick != null &&
      b.perClick < a.perClick &&
      b.perClick / a.perClick < (a.ctr ? b.ctr / a.ctr : 1)
    )
      kind = "after";
    else if (exposure < 0 && exposure < response) kind = "exposure";
    else if (response < 0) kind = days?.robust && Math.min(a.clicks, b.clicks) >= 10 ? "copy" : "fragile";
    terms.push({
      term,
      a,
      b,
      response,
      exposure,
      days,
      ...(gap && {gap}),
      ...(previousAd && matched && Math.min(a.clicks,b.clicks) >= 10 && {
        omissions:omitWeekdays(items, view.periods, ["clicks","result"]),
      }),
      ...(currentOnly && {missing:currentDates.filter(d=>!observed.has(d))}),
      kind,
      keyword: [...new Set(items.map((x) => x.keyword).filter(Boolean))].join(", "),
    });
  }
  terms.sort(
    (x, y) =>
      Number(y.kind === "copy") - Number(x.kind === "copy") ||
      (x.response ?? 0) - (y.response ?? 0) ||
      (y.b.cost || 0) - (x.b.cost || 0),
  );
  return {
    terms,
    segment,
    byAd,
    direct,
    coverage,
    daily,
    clicksOnly: q.isLink,
    requiresCheck: !direct && (!q.account || !r.account || !target.groupId || !q.fields.groupId),
    group: target.group || target.groupId,
  };
}

function pairedCheck(rows, periods, field) {
  const totals = weekdayTotals(rows,periods,[field,"impressions"]);
  if (!totals || totals.some(({a,b})=>!(a.impressions>0 && b.impressions>0))) return null;
  const pairs = totals.map(({dates,a,b})=>({
    day:dates[1], values:[a,b].map(row=>[row[field],row.impressions]),
  }));
  const diff = (items) => {
    const rates = [0, 1].map(
      (i) => items.reduce((n, p) => n + p.values[i][0], 0) / items.reduce((n, p) => n + p.values[i][1], 0),
    );
    return rates[1] - rates[0];
  };
  const checks = pairs.map((x) => ({ date: x.day, delta: diff(pairs.filter((p) => p !== x)), single: diff([x]) }));
  return { checks, robust: checks.every((x) => x.delta < 0), down: checks.filter((x) => x.single < 0).length };
}

export function filmEvidence({ view, g, plan }) {
  if (view.source.google || view.source.groupBy !== "creative") return null;
  const copies = [...new Set(g.rows.flatMap((x) => x.copy || []))];
  const segment = plan.split && !plan.split.shifted ? plan.split.items[0].name : "";
  const filter = (items) => items.filter((x) => !segment || segment === x.segment);
  const rows = filter(g.rows);
  const [left, right] = sides(rows, view.periods);
  const a = stats(left),
    b = stats(right);
  const days = pairedCheck(rows, view.periods, "plays");
  const target = rows[0];
  const peers = view.groups
    .filter((item) => item.id !== g.id && !item.partial && item.rows.every((x) => sameGroup(x, target)))
    .map((item) => filter(item.rows))
    .filter((items) => pairedCheck(items, view.periods, "plays"));
  const [old, now] = sides(peers.flat(), view.periods).map(stats);
  const peerDelta = old.hook != null && now.hook != null ? now.hook - old.hook : null;
  const hookDelta = b.hook != null && a.hook != null ? b.hook - a.hook : null;
  let kind = "unknown";
  if (plan.kind === "mix" || plan.kind === "shared" || plan.kind === "fragile" || plan.kind === "stopped")
    kind = "hold";
  else if (plan.kind === "landing" || plan.kind === "arrival") kind = "landing";
  else if (plan.kind === "creative" && days && a.hook > 0 && b.hook != null) {
    if (hookDelta < 0 && peerDelta != null && peerDelta <= hookDelta) kind = "shared";
    else if (hookDelta < 0 && (!days.robust || Math.min(a.plays, b.plays) < 10)) kind = "fragile";
    else if (a.hold > 0 && b.hold != null && b.hold / a.hold < Math.min(1, b.hook / a.hook)) kind = "middle";
    else if (hookDelta < 0) kind = "hook";
    else if (a.hold != null && b.hold != null) kind = "click";
  }
  return { kind, a, b, days, segment, peerDelta, copies };
}

export function testSize(rate, relative) {
  const { n, p2 } = STATS.sampleSizePerArm({ baseline: rate, mdeRelative: relative });
  return Number.isFinite(n) && n > 0 ? { n, p2 } : null;
}
