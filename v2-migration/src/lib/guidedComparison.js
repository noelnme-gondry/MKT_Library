import { parseNumericStrict } from "@/utils/parseNumeric";
import { analyzeDiagnosis, mixRate } from "./campaignDiagnosis";

export function readNumber(text, count = false) {
  const raw = String(text ?? "").trim();
  if (!/^(?:₩\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:\s*원)?$/.test(raw) || (count && /[₩원]/.test(raw)))
    return null;
  const n = parseNumericStrict(raw);
  return n != null && n <= Number.MAX_SAFE_INTEGER && (!count || Number.isSafeInteger(n)) ? n : null;
}

export const ratio = (value, base) => (Number.isFinite(value) && base > 0 ? value / base : null);
export const change = (before, after) => (ratio(after, before) == null ? null : (after / before - 1) * 100);
export function summary(cost, result) {
  return { cost, result, cpa: ratio(cost, result) };
}

export function comparison(previous, current) {
  const raw = ratio(current.cost, previous.cpa);
  // Floating point noise at integer boundaries must not require an extra outcome.
  const target =
    raw == null || !current.cost || raw > Number.MAX_SAFE_INTEGER
      ? null
      : Math.ceil(raw - Math.min(1e-8, Number.EPSILON * raw * 4));
  return {
    target,
    gap: target == null ? null : target - current.result,
    delta: change(previous.cpa, current.cpa),
    added:
      current.cost > previous.cost && current.result > previous.result
        ? (current.cost - previous.cost) / (current.result - previous.result)
        : null,
  };
}

export function manualReport(values) {
  const nums = values.map((n, i) => readNumber(n, i % 2 === 1));
  if (nums.length !== 4 || nums.some((n) => n == null)) return null;
  return { previous: summary(nums[0], nums[1]), current: summary(nums[2], nums[3]), channels: [] };
}

export function tableReport(text, t = (ko) => ko) {
  const lines = text
    .split(/\r?\n/)
    .filter((s) => s.trim())
    .map((s) => s.split(s.includes("\t") ? "\t" : ",").map((v) => v.trim()));
  if (
    /^(매체|채널|매체명|channel|source|media)$/i.test(lines[0]?.[0]) &&
    lines[0].slice(1).every((v) => readNumber(v) == null && v)
  )
    lines.shift();
  if (!lines.length) throw Error(t("매체별 데이터를 한 줄 이상 붙여넣어 주세요.", "Paste at least one channel."));
  const names = new Set();
  const channels = lines.map(([name, ...values], i) => {
    const report = manualReport(values);
    if (!name || !report || names.has(name.toLowerCase())) {
      throw Error(
        t(
          i + 1 + "행을 확인하세요. 매체별 한 줄에 이름과 숫자 4개를 입력하세요. 건수는 정수만 가능합니다.",
          "Check row " + (i + 1) + ". Use a unique channel name, four values and whole counts.",
        ),
      );
    }
    names.add(name.toLowerCase());
    return { name, previous: report.previous, current: report.current, comparable: true };
  });
  const sum = (period) => summary(...["cost", "result"].map((k) => channels.reduce((a, c) => a + c[period][k], 0)));
  const rows = (period) => channels.map((c) => ({ channel: c.name, campaign: c.name, ...c[period] }));
  const previous = sum("previous"),
    current = sum("current");
  const pvm = mixRate(rows("previous"), rows("current"), previous.result > 0 && current.result > 0);
  return { previous, current, channels, pvm };
}

export function datedReport(rows, meta, t = (ko) => ko) {
  const report = analyzeDiagnosis(rows, meta);
  if (report.status !== "ready" || report.warnings.includes("missing_metrics")) {
    throw Error(
      t(
        "연속된 14일 또는 주별 2행에 날짜·비용·성과 건수가 모두 있어야 합니다. 통화와 빈칸도 확인해 주세요.",
        "Use 14 consecutive days or two consecutive weeks. Check missing counts, spend and currency.",
      ),
    );
  }
  return report;
}

export function detailsFor(rows, periods, channel, campaign, creative) {
  const scoped = rows.filter(
    (r) =>
      (!channel || r.channel === channel) &&
      (!campaign || campaign === r.campaign) &&
      (!creative || creative === r.creative),
  );
  return [periods.previous, periods.current].map(({ start, end }) => {
    const part = scoped.filter((r) => r.date >= start && r.date <= end);
    const sum = (key) =>
      part.length && part.every((r) => Number.isFinite(r[key])) ? part.reduce((a, r) => a + r[key], 0) : null;
    return { clicks: sum("clicks"), impressions: sum("impressions") };
  });
}

export function returnCosts(a, b, values) {
  const [first, second] = values.map((v) => readNumber(v, true));
  if (first == null || second == null || first > a.result || second > b.result) return null;
  const previous = summary(a.cost, first),
    current = summary(b.cost, second);
  return { previous, current, ...comparison(previous, current) };
}

export function sameSpendPath(channel) {
  let actual = 0,
    cost = 0;
  return channel.points
    .filter((p) => p.period === "current")
    .map((p) => {
      actual += p.result;
      cost += p.cost;
      return { actual, baseline: ratio(cost, channel.previous.cpa), date: p.date };
    });
}

// One conversion per member of each comparable cohort.
export function funnelReport(values) {
  if (values.length !== 4) return null;
  const [a, x, b, y] = values.map((v) => readNumber(v, true));
  if (!a || !b || x == null || y == null || x > a || y > b) return null;
  const prior = x / a,
    current = y / b,
    volume = (b - a) * prior,
    conversion = y - b * prior;
  return { a, x, b, y, prior, current, points: (current - prior) * 100, volume, conversion };
}

export function creativeChanges(report, name) {
  const reviews = report.channels.find((channel) => channel.name === name)?.changeReviews || [];
  const dateByCampaign = new Map();
  for (const review of reviews) {
    const key = review.campaign;
    if (!key) continue;
    // Multiple dates should be inspected in the timeline, not reduced to an arbitrary event.
    const prior = dateByCampaign.get(key);
    dateByCampaign.set(key, prior === undefined || prior === review.date ? review.date : null);
  }
  return (report.creative?.continuing || [])
    .filter((c) => c.channel === name && c.previous.cpa > 0 && c.current.cpa != null)
    .map((c) => ({
      ...c,
      reviewDate: dateByCampaign.get(c.campaign) ?? null,
      delta: change(c.previous.cpa, c.current.cpa),
    }))
    .sort((a, b) => b.delta - a.delta);
}
