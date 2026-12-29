import { change, ratio } from "./guidedComparison";
import { factorsFor, mainFactor, weekdays, candidates } from "./discovery";
import { stats, groupKey } from "./metaFirst";
import { addDays } from "./budgetPlanner/plannerStats";

// Use the same windows as firstRead. The file can cover many more days, or
// just one aggregate whose comparison is the other groups in that period.
export function meetingPeriods(view, t) {
  const range = window => {
    const {start, end} = window || {};
    if (start && end) return start === end ? start : start + " – " + end;
    if (start) return t("시작일 ", "From ") + start;
    if (end) return t("종료일 ", "Through ") + end;
    return t("기간 미확인", "Dates unavailable");
  };
  const paired = !!view.pair;
  const peers = !paired && view.groups.length > 1;
  const current = range(paired ? view.periods?.current : view.source);
  const previous = paired ? range(view.periods?.previous) : null;
  const currentLabel = paired ? t("최근 7일", "Latest 7 days") : t("집계 기간", "Reporting period");
  const referenceLabel = paired ? t("직전 7일", "Previous 7 days")
    : peers ? t("나머지 대상 합계", "Other groups combined") : t("비교 기준 없음", "No baseline");
  const changeLabel = paired ? t("직전 7일 대비 단가", "Unit cost vs previous 7 days")
    : peers ? t("나머지 대비 단가", "Unit cost vs other groups") : referenceLabel;
  return {
    paired, peers, current, previous, currentLabel, referenceLabel, changeLabel,
    observed: currentLabel + " · " + current,
    reference: paired ? referenceLabel + " · " + previous : referenceLabel,
  };
}

export function meetingMetrics(source, t) {
  return [[t("지출","Spend"),"cost"], [source.label,"result"], [t("단가","Unit cost"),"cpa"]];
}

export function meetingLabels(g) {
  const name = item => [item?.parent,item?.name].filter(Boolean).join(" / ");
  const prior = name(g.priorLabel), latest = name(g.currentLabel);
  return prior && latest && prior !== latest ? { prior, latest } : null;
}

// Results / clicks = (landing views / clicks) × (results / landing views).
// The same log-mean weight reconciles both pieces with the existing CVR contribution.
export function landingBreakdown(g, view) {
  if (!view.link || view.source.isLink || g.partial || !g.a) return null;
  const { a, b } = g;
  if (![a, b].every((x) => x.clicks > 0 && x.landing > 0 && x.result > 0 && x.cpa > 0)) return null;
  const cvr = factorsFor(g, false).find((x) => x.id === "CVR");
  if (!cvr) return null;
  const weight = a.cpa === b.cpa ? a.cpa : (b.cpa - a.cpa) / Math.log(b.cpa / a.cpa);
  const terms = [
    [a.landing / a.clicks, b.landing / b.clicks],
    [a.result / a.landing, b.result / b.landing],
  ].map(([first, second]) => ({ first, second, amount: -weight * Math.log(second / first) }));
  const residual = terms[0].amount + terms[1].amount - cvr.amount;
  if (!Number.isFinite(residual) || Math.abs(residual) > 1e-7 * Math.max(1, Math.abs(cvr.amount))) return null;
  return { terms, total: cvr.amount };
}

export function landingLabels(label, t) {
  return [
    t("링크 클릭 대비 랜딩 조회", "Views per link click"),
    t("랜딩 조회 대비 " + label, label + " per landing view"),
  ];
}

// Only carry a focus, never measurements or notes. All metrics come from the new export.
export function landingFollowUp(before, after, focus) {
  if (
    !before?.pair ||
    !after?.pair ||
    before.periods.previous.start !== after.periods.previous.start ||
    before.source.end !== after.source.end ||
    !before.source.currency ||
    ["currency", "account", "attribution", "key"].some((field) => before.source[field] !== after.source[field]) ||
    (!before.source.key && before.source.mapping.result !== after.source.mapping.result)
  )
    return null;
  const prior = focus ? before.groups.find((x) => x.id === focus) : candidates(before)[0];
  if (!prior?.rows[0]?.adId || prior.partial || prior.metrics.landing != null) return null;
  const match = candidates(after).find((x) => x.id === prior.id);
  return match && landingBreakdown(match, after) ? { id: match.id, page: "why" } : null;
}

// No significance claim. Ask whether a single late outcome or one weekday changes the sign.
export function evidence(view, g) {
  const { a, b } = g;
  if (g.partial) return { status: "partial" };
  if (b.cost == null || b.result == null || !b.cost) return { status: "missing" };
  if (b.result === 0) return { status: "zero" };
  if (!(a?.cpa > 0)) return { status: "solo" };
  const afterOne = b.cost / (b.result + 1);
  const beforeOne = a.cost / (a.result + 1);
  const one = g.delta > 0 ? afterOne <= a.cpa : g.delta < 0 ? beforeOne <= b.cpa : false;
  const pairs = weekdays(view, g);
  const flips = pairs.filter((d) => d.without != null && g.delta !== 0 && Math.sign(d.without) !== Math.sign(g.delta));
  const swing = pairs.filter((d) => d.swing != null).sort((x, y) => y.swing - x.swing)[0];
  const same = pairs.filter((d) => d.delta != null && Math.sign(d.delta) === Math.sign(g.delta)).length;
  const checked = pairs.filter((d) => d.delta != null).length;
  const status = one
    ? "one"
    : flips.length
      ? "day"
      : !view.pair
        ? "peer"
        : g.delta === 0
          ? "flat"
          : g.delta > 0
            ? "higher"
            : "lower";
  const lead = mainFactor(factorsFor(g, view.source.isLink));
  return { status, afterOne, beforeOne, one, flips, swing, same, checked, lead, pairs };
}

export function reviewLabels(t) {
  return {
    partial: t("날짜 누락", "Missing dates"),
    missing: t("지출 확인", "Check spend"),
    zero: t("성과 0건", "Zero outcomes"),
    solo: t("비교 기준 없음", "No baseline"),
    one: t("한 건에 민감", "One result matters"),
    day: t("하루에 민감", "One day matters"),
    peer: t("기간 내 비교", "Peer comparison"),
    flat: t("단가 유지", "Flat"),
    higher: t("단가 상승", "Higher cost"),
    lower: t("단가 하락", "Lower cost"),
  };
}

export function exclusion(view, g) {
  if (!view.pair || view.groups.length < 2 || view.groups.some((x) => x.partial)) return null;
  const rest = (total, part) => ratio(total.cost - part.cost, total.result - part.result);
  const a = rest(view.pair.a, g.a),
    b = rest(view.pair.b, g.b);
  return a > 0 && b != null ? { a, b, delta: change(a, b) } : null;
}

// Only explicit, complete, consecutive windows. Do not back-fill missing dates with zero.
export function weeklyHistory(view, g) {
  const r = view.source;
  if (r.range || !r.end || r.grain !== "daily") return [];
  const dateRows = new Map();
  for (const row of view.historyRows) {
    if (g.id !== "all" && groupKey(row) !== g.id) continue;
    if (!dateRows.has(row.date)) dateRows.set(row.date, []);
    dateRows.get(row.date).push(row);
  }
  const weeks = [];
  for (let k = 0; k < 12; k++) {
    const end = addDays(r.end, -7 * k),
      start = addDays(end, -6);
    if (start < r.start) break;
    const days = Array.from({ length: 7 }, (_, j) => dateRows.get(addDays(start, j)));
    const valid = days.every(Boolean);
    weeks.unshift({ start, end, metrics: valid ? stats(days.flat()) : null });
  }
  return weeks;
}

// These groups do not have a price change to rank. Surface them next to the finding.
export function reviewExceptions(groups) {
  const zero = groups.filter((x) => !x.partial && x.b.cost > 0 && x.b.result === 0);
  const partial = groups.filter((x) => x.partial);
  return { zero, partial, spend: zero.reduce((sum, x) => sum + x.b.cost, 0) };
}

export function missingOutcomeSpend(view) {
  if (
    !view?.source.missingResult ||
    !view.source.mapping.result ||
    (view.source.unknown && !view.source.key) ||
    !view.source.label
  )
    return null;
  const missing = view.rows.filter((x) => x.result == null);
  const known = view.rows.filter((x) => x.result != null);
  if (!missing.length || !known.length || view.total.cost == null) return null;
  const prior = stats(known);
  const cost = stats(missing).cost;
  return {
    count: missing.length,
    cost,
    share: ratio(cost, view.total.cost),
    known: prior.result,
    without: prior.cpa,
    ifZero: ratio(view.total.cost, prior.result),
  };
}

export function scenarios(view, groups) {
  if (!view.pair || groups.length < 2 || groups.some((g) => g.partial || !(g.a.cpa > 0 && g.b.cpa > 0))) return [];
  const { a, b } = view.pair;
  const plans = groups.map((g) => {
    const assigned = (b.cost * g.a.cost) / a.cost;
    return {
      id: g.id,
      current: g.b.cost,
      previous: assigned,
      unit: g.b.cpa,
      observed: g.b.result,
      restored: assigned / g.b.cpa,
    };
  });
  return plans;
}

export function supplement(g, view, t) {
  if (g.partial)
    return t(
      "먼저 광고 게재 날짜와 필터를 확인하세요. 일부 날짜만 있어 단가의 방향은 보류합니다.",
      "Check delivery dates and filters first. The comparison is incomplete.",
    );
  if (view.source.isLink)
    return t(
      "현재 목표는 링크 클릭이에요. 매출로 이어졌는지 보려면 구매 수와 구매 전환값을 함께 받으세요.",
      "Link clicks are the goal. Add purchases and purchase value to examine sales.",
    );
  if (!view.pair)
    return t(
      "지금은 같은 기간의 합계예요. 언제 달라졌는지 보려면 일별로 14일을 받으세요.",
      "A single period is available. Export 14 daily rows per ad to compare weeks.",
    );
  if (g.b.clicks == null)
    return t(
      "링크 클릭을 추가하면 노출부터 클릭까지와 클릭 대비 성과를 구분할 수 있어요.",
      "Add link clicks to separate click rate from outcomes per click.",
    );
  if (g.b.landing == null)
    return t(
      "랜딩 페이지 조회를 추가하면 링크 클릭 뒤 실제로 페이지가 열렸는지 더 좁혀볼 수 있어요.",
      "Add landing page views to compare page loads with link clicks.",
    );
  return t(
    "성과 수와 매출이 같은 방향인지 확인하고 다음 주 같은 조건으로 다시 비교하세요.",
    "Check whether sales and outcomes agree. Recheck next week on the same basis.",
  );
}
