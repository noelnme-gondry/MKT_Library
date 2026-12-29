import { addDays } from "./budgetPlanner/plannerStats";
import { mapDiagnosisData, suggestedGrain, parseDiagnosisCsv } from "./diagnosisImport";
import { summary, datedReport, tableReport, manualReport, readNumber, ratio, change } from "./guidedComparison";
import Papa from "papaparse";
import { metaDefaults, inspectMeta } from "./metaReport";

const ko = (label) => label;
const lessons = [
  [50, 55, 40, 16],
  [60, 65, 50, 19],
  [70, 74, 70, 24],
  [80, 81, 80, 26],
  [90, 84, 95, 28],
  [100, 85, 100, 29],
  [80, 80, 60, 20],
  [20, 25, 120, 50],
];
const divide = (total, i) => Math.floor((total * (i + 1)) / 7) - Math.floor((total * i) / 7);
export function lessonCsv(t = ko) {
  const lines = [
    [
      t("날짜", "date"),
      t("매체", "channel"),
      t("캠페인", "campaign"),
      t("소재", "creative"),
      t("광고비", "cost"),
      t("구매", "purchases"),
      t("노출", "impressions"),
      t("클릭", "clicks"),
      t("예산", "budget"),
      t("변경 이력", "change"),
      t("신규 고객", "new customers"),
      t("D7 재방문", "D7 returns"),
      t("매출", "revenue"),
      t("통화", "currency"),
    ],
  ];
  lessons.forEach(([ac, an, bc, bn], w) => {
    const last = w === 7;
    for (let i = 0; i < 7; i++) {
      const date = addDays("2026-09-28", w * 7 + i);
      const push = (a, creative, cost, n, imp, clicks, first, back, revenue, note) => {
        lines.push([
          date,
          a ? t("브랜드 검색", "Brand search") : t("소셜 피드", "Social feed"),
          a ? t("브랜드", "Brand") : t("신규 유입", "Acquisition"),
          creative,
          divide(cost * 10000, i),
          divide(n, i),
          divide(imp, i),
          divide(clicks, i),
          Math.ceil(((a ? ac : bc) * 10000) / 7),
          (last && !i && note) || "",
          divide(first, i),
          divide(back, i),
          divide(revenue, i),
          "KRW",
        ]);
      };
      push(
        true,
        t("브랜드 키워드", "Brand keyword"),
        ac,
        an,
        ac * 1000 + (last ? 5000 : 0),
        ac * 20 + (last ? 100 : 0),
        last ? 4 : Math.floor(an * 0.2),
        last ? 1 : Math.floor(an * 0.1),
        an * 28000,
        t("검색 예산 축소", "Search budget reduced"),
      );
      const base = last ? 8 : w === 6 ? 12 : Math.round(bn * 0.5);
      push(
        false,
        t("후기 영상", "Review video"),
        last ? 30 : bc / 2,
        base,
        last ? 36000 : 25000,
        last ? 540 : 600,
        last ? 6 : Math.floor(base * 0.7),
        last ? 2 : Math.floor(base * 0.3),
        base * 34000,
        t("피드 예산 증액 · 새 영상 투입", "Feed budget raised, new video added"),
      );
      push(
        false,
        last ? t("사용 장면", "In use") : t("제품 사진", "Product photo"),
        last ? 90 : bc / 2,
        bn - base,
        last ? 114000 : 35000,
        last ? 1860 : 600,
        last ? 34 : Math.floor((bn - base) * 0.7),
        last ? 14 : Math.floor((bn - base) * 0.3),
        (bn - base) * 34000,
        "",
      );
    }
  });
  return Papa.unparse(lines);
}

const normalize = (s) => s.toLowerCase().replace(/[\s_-]/g, "");
export function initialMapping(parsed) {
  const mapping = { ...parsed.mapping };
  const aliases = {
    quality: ["신규고객", "신규구매자", "첫구매자", "newcustomers", "firstbuyers", "후속전환", "구매자", "buyers"],
    returns: ["d7", "d7재방문", "d7returns", "d7retained", "7일차재방문"],
    revenue: ["매출", "매출액", "revenue", "sales"],
  };
  for (const [k, list] of Object.entries(aliases)) {
    const options = parsed.headers.filter((h) => list.includes(normalize(h)) && h !== mapping.result);
    mapping[k] = options.length === 1 ? options[0] : "";
  }
  if (!mapping.result) {
    const found = parsed.headers.filter((h) =>
      ["구매건수", "주문", "주문수", "orders", "purchase", "설치수", "결과", "결과수"].includes(normalize(h)),
    );
    if (found.length === 1) mapping.result = found[0];
  }
  const grain = metaDefaults(parsed, mapping) || suggestedGrain(parsed);
  const dates = new Set(parsed.records.map((r) => r[parsed.headers.indexOf(mapping.date)]));
  return { mapping, grain, dates: dates.size };
}
export function fromSheet(parsed, options, t = ko) {
  const { mapping, grain, currency = "", demo = false } = options;
  const review = inspectMeta(parsed, options, t);
  if (review && !review.ready) throw Error(review.reason);
  const sourceRows = review?.sourceRecords || parsed.records;
  const ids = Object.values(mapping).filter(Boolean);
  if (new Set(ids).size !== ids.length)
    throw Error(
      t("같은 열을 두 번 선택했어요. 각 항목에 다른 열을 골라주세요.", "Choose a different column for each field."),
    );
  const bare = !mapping.channel && !mapping.campaign;
  const data = bare && !review
    ? { headers: [...parsed.headers, "__total__"], records: parsed.records.map((r) => [...r, t("전체", "All")]) }
    : parsed;
  const source = demo ? "example" : "file";
  const mapped = review?.mapped || mapDiagnosisData(data, bare ? { ...mapping, channel: "__total__" } : mapping, {
    locale: t("ko", "en"),
    source,
    grain,
    currency,
  });
  const { meta, rows } = mapped;
  meta.resultLabel =
    review?.label || {
      installs: t("설치", "Installs"),
      purchases: t("구매", "Purchases"),
      clicks: t("클릭", "Clicks"),
      signups: t("가입", "Signups"),
      conversions: t("전환", "Conversions"),
      leads: t("문의", "Leads"),
    }[mapping.result.toLowerCase()] || mapping.result;
  meta.source = source;
  for (const [i, row] of rows.entries()) {
    if (!row.channel) row.channel = row.campaign;
    for (const key of ["quality", "returns", "revenue"]) {
      if (!mapping[key]) continue;
      const value = sourceRows[i][parsed.headers.indexOf(mapping[key])].trim();
      if (!value) continue;
      row[key] = readNumber(value, key !== "revenue");
      if (row[key] == null)
        throw Error(
          t(i + 1 + "행의 " + mapping[key] + " 값을 확인해 주세요.", "Check " + mapping[key] + " on row " + (i + 1)),
        );
    }
  }
  if(options.rolling && meta.grain==="daily" && !meta.periods){
    const dates=new Set(rows.map(r=>r.date));
    const end=Array.from(dates).sort().at(-1);
    if(end && Array.from({length:14},(_,i)=>addDays(end,-i)).every(d=>dates.has(d))){
      meta.periods={previous:{start:addDays(end,-13),end:addDays(end,-7)},current:{start:addDays(end,-6),end}};
    }
  }
  const report = datedReport(rows, meta, t);
  return {
    demo,
    report,
    meta,
    rows,
    qualityLabel: mapping.quality,
    form: { active: { count: rows.length, ...meta }, mapping, grain: meta.grain },
  };
}
export function lesson(t = ko) {
  const parsed = parseDiagnosisCsv(lessonCsv(t), t("ko", "en"));
  return fromSheet(parsed, { ...initialMapping(parsed), demo: true }, t);
}

export function summaryInput(text, metric, currency, t = ko) {
  const parsed = Papa.parse(text, { skipEmptyLines: "greedy", delimitersToGuess: ["\t", ",", ";", "|"] });
  const lines = parsed.data.map((row) => row.map((s) => s.trim()));
  if (!lines.length) throw Error(t("복사한 표를 넣어 주세요.", "Paste the table first."));
  if (
    /^(매체|채널|매체명|channel|source|media|구분|기간|period|지난주 비용|prior spend)$/i.test(lines[0][0]) &&
    lines[0].slice(1).every((s) => readNumber(s) == null)
  )
    lines.shift();
  let report;
  if (
    lines.length === 2 &&
    lines.every(
      (row) =>
        row.length === 2 || (row.length === 3 && /^(지난주|이번 주|이번주|전주|금주|previous|current)$/i.test(row[0])),
    )
  ) {
    if (/^(이번 ?주|금주|current)$/i.test(lines[0][0])) lines.reverse();
    report = manualReport(lines.flatMap((row) => row.slice(-2)));
  } else if (lines.length === 1 && lines[0].length === 4) report = manualReport(lines[0]);
  else if (lines.length && lines.every((row) => row.length === 5))
    report = tableReport(lines.map((r) => r.join("\t")).join("\n"), t);
  if (!report)
    throw Error(
      t(
        "두 주의 비용과 건수를 2행으로 넣거나, 매체별 5열을 붙여넣어 주세요. 날짜별 표는 첫 줄에 열 이름이 필요해요.",
        "Use two rows of spend and count, or five columns per channel. Dated exports need headers.",
      ),
    );
  return { demo: false, report, meta: { currency, resultLabel: metric, source: "summary" } };
}

// Compare the observed channel basket with the same spend redistributed at current unit costs.
export function counterfactual(report, focus, share) {
  const { previous, current, channels } = report;
  const available = channels.filter((c) => c.previous.cost != null || c.current.cost != null);
  if (
    available.length < 2 ||
    !current.cost ||
    !previous.cost ||
    available.some((c) => !c.comparable || !c.current.cpa || !c.previous.cpa)
  )
    return null;
  const selected = available.find((c) => c.name === focus) || available[0];
  const otherSpend = current.cost - selected.current.cost;
  if (!(otherSpend > 0)) return null;
  const currentShare = selected.current.cost / current.cost;
  const previousShare = selected.previous.cost / previous.cost;
  const currentRate = selected.current.cpa;
  const remainderRate = otherSpend / (current.result - selected.current.result);
  const volume = (f) => current.cost * (f / currentRate + (1 - f) / remainderRate);
  const restored = available.reduce(
    (sum, c) => sum + (current.cost * c.previous.cost) / previous.cost / c.current.cpa,
    0,
  );
  const fraction = Math.max(0, Math.min(1, share ?? currentShare));
  return {
    currentShare,
    previousShare,
    selected,
    restored,
    modeled: volume(fraction),
    fraction,
    spend: current.cost * fraction,
    rest: current.cost * (1 - fraction),
    paradox: current.cpa > previous.cpa && available.every((c) => c.current.cpa < c.previous.cpa),
  };
}
export function completeSum(rows, key) {
  return rows.length && rows.every((r) => Number.isFinite(r[key])) ? rows.reduce((sum, r) => sum + r[key], 0) : null;
}
export function periodRows(data, period, channel) {
  if (!data.rows) return [];
  const { start, end } = data.report.periods[period];
  return data.rows.filter((r) => (!channel || r.channel === channel) && r.date >= start && r.date <= end);
}
export function byWeek(data, channel) {
  if (!data.rows) return [];
  const anchor = data.report.periods.current.start;
  const width = data.meta.grain === "weekly" ? 1 : 7;
  const groups = new Map();
  for (const row of data.rows) {
    if (channel && channel !== row.channel) continue;
    const days = Math.floor((Date.parse(row.date) - Date.parse(anchor)) / 86400000);
    const key = addDays(anchor, Math.floor(days / 7) * 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([date, rows]) => {
      if (new Set(rows.map((r) => r.date)).size !== width) return [];
      const cost = completeSum(rows, "cost"),
        result = completeSum(rows, "result");
      if (cost == null || result == null) return [];
      return [{ date, ...summary(cost, result) }];
    });
}
export function historySignal(weeks) {
  if (weeks.length < 5) return null;
  const recent = weeks.at(-1);
  const prior = weeks
    .slice(0, -1)
    .filter((w) => w.cpa != null)
    .slice(-8);
  if (prior.length < 4 || recent.cpa == null) return null;
  const min = Math.min(...prior.map((w) => w.cpa)),
    max = Math.max(...prior.map((w) => w.cpa));
  return { min, max, count: prior.length, outside: recent.cpa > max ? 1 : recent.cpa < min ? -1 : 0 };
}
export function trafficBreakdown(previous, current, values) {
  const [x, y, u, v] = values.map((v) => readNumber(v, true));
  if (!x || !y || !previous.cost || !current.cost || !previous.result || !current.result) return null;
  const full = u > 0 && v > 0;
  const a = previous.cpa,
    b = current.cpa;
  const scale = a === b ? a : (b - a) / Math.log(b / a);
  const factors = full
    ? [
        ["CPM", (previous.cost * 1000) / u, (current.cost * 1000) / v, 1],
        ["CTR", x / u, y / v, -1],
      ]
    : [["CPC", previous.cost / x, current.cost / y, 1]];
  factors.push(["CVR", previous.result / x, current.result / y, -1]);
  return factors.map(([id, first, second, sign]) => ({
    id,
    first,
    second,
    amount: scale * sign * Math.log(second / first),
    delta: change(first, second),
  }));
}

export function customerRows(data, inputs) {
  const channels = data.report.channels.filter((c) => c.current.cost != null);
  const items = channels.length ? channels : [{ name: "", current: data.report.current }];
  return items.map((ch, i) => {
    const part = periodRows(data, "current", ch.name);
    const fields = ["quality", "returns", "revenue"].map(
      (key, j) => inputs[i]?.[j] ?? String(completeSum(part, key) ?? ""),
    );
    const [count, retained, sales] = fields.map((s, j) => readNumber(s, j !== 2));
    const invalid =
      fields.some((s, k) => s !== "" && [count, retained, sales][k] == null) ||
      count > ch.current.result ||
      (retained != null && (count == null || retained > count));
    return {
      ...ch,
      fields,
      count,
      retained,
      sales,
      invalid,
      downstream: invalid ? null : ratio(ch.current.cost, count),
      retainedCost: invalid ? null : ratio(ch.current.cost, retained),
      roas: invalid ? null : ratio(sales, ch.current.cost),
    };
  });
}
export function trial(values) {
  const [exposed, buyers, control, baseline] = values.map((v) => readNumber(v, true));
  if (!exposed || !control || buyers == null || baseline == null || buyers > exposed || baseline > control) return null;
  const difference = buyers / exposed - baseline / control;
  return { a: buyers / exposed, b: baseline / control, difference, added: difference * exposed };
}
export function reviewDecision(record, values) {
  const [cost, result] = values.map((s, i) => readNumber(s, i === 1));
  if (cost == null || result == null) return null;
  const current = summary(cost, result);
  return {
    current,
    cost: change(record.cost, cost),
    count: change(record.result, result),
    cpa: change(record.cpa, current.cpa),
  };
}

export function strongestFactors(factors) {
  if (!factors?.length) return [];
  const max = Math.max(...factors.map((f) => Math.abs(f.amount)));
  return max < 1e-7 ? [] : factors.filter((f) => Math.abs(Math.abs(f.amount) - max) < 1e-8 * Math.max(1, max));
}

export function firstChecks(data, inputs = {}) {
  const { report } = data;
  const result = [];
  const composition = counterfactual(report);
  if (composition) {
    const c = composition.selected;
    const driver =
      report.channels
        .slice()
        .sort(
          (a, b) =>
            Math.abs(b.current.cost / report.current.cost - b.previous.cost / report.previous.cost) -
            Math.abs(a.current.cost / report.current.cost - a.previous.cost / report.previous.cost),
        )[0] || c;
    if (Math.abs(driver.current.cost / report.current.cost - driver.previous.cost / report.previous.cost) > 1e-6)
      result.push({
        step: 1,
        name: driver.name,
        from: driver.previous.cost / report.previous.cost,
        to: driver.current.cost / report.current.cost,
      });
  }
  const candidates = (report.creative?.continuing || [])
    .filter(
      (c) =>
        c.current.cpa != null &&
        c.previous.cpa > 0 &&
        c.current.cpa > c.previous.cpa &&
        report.channels.find((i) => i.name === c.channel)?.comparable,
    )
    .sort(
      (a, b) =>
        b.current.cost - b.previous.cpa * b.current.result - (a.current.cost - a.previous.cpa * a.current.result),
    );
  if (candidates.length) {
    const c = candidates[0];
    result.push({ step: 2, name: c.channel, campaign:c.campaign, ad: c.name, from: c.previous.cpa, to: c.current.cpa });
  }
  const all = customerRows(data, inputs);
  if (all.length >= 2 && all.every((c) => c.current.cpa != null && c.downstream != null && !c.invalid)) {
    const original = all.slice().sort((a, b) => a.current.cpa - b.current.cpa)[0];
    const best = all.slice().sort((a, b) => a.downstream - b.downstream)[0];
    if (original.current.cpa < best.current.cpa && best.downstream < original.downstream)
      result.push({ step: 3, from: original.name, to: best.name });
  }
  return result;
}
