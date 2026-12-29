import Papa from "papaparse";
import {reelExample} from "./messageExamples";
import { addDays } from "./budgetPlanner/plannerStats";
import { change, ratio, readNumber } from "./guidedComparison";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { initialMapping, strongestFactors, trafficBreakdown } from "./learning";
import { inspectMeta, metaAccountIdentity } from "./metaReport";
import { caseFiles, matchesExample } from "./investigation/example";

const ko = (v) => v;
const sum = (rows, field) =>
  rows.length && rows.every((r) => Number.isFinite(r[field])) ? rows.reduce((total, r) => total + r[field], 0) : null;
export const stats = (rows) => {
  const [cost, result, impressions, clicks, landing, revenue, purchases] = [
    "cost",
    "result",
    "impressions",
    "clicks",
    "landing",
    "revenue",
    "purchases",
  ].map((k) => sum(rows, k));
  const reach = rows.length === 1 ? rows[0].reach : null;
  const plays=sum(rows,"plays"),thru=sum(rows,"thru");
  return {
    cost,
    result,
    impressions,
    clicks,
    landing,
    revenue,
    purchases,
    reach,
    frequency: ratio(impressions, reach),
    plays,thru,hook:ratio(plays,impressions),hold:ratio(thru,plays),
    cpa: ratio(cost, result),
    ctr: ratio(clicks, impressions),
    cpc: ratio(cost, clicks),
    cpm: ratio(cost == null ? null : cost * 1000, impressions),
    perClick: ratio(result, clicks),
    arrival: ratio(landing, clicks),
    purchaseCost: ratio(cost, purchases),
    average: ratio(revenue, purchases),
    roas: ratio(revenue, cost),
  };
};
function compare(rows, periods) {
  const [a, b] = ["previous", "current"].map((key) =>
    stats(rows.filter((row) => row.date >= periods[key].start && row.date <= periods[key].end)),
  );
  const factors = trafficBreakdown(a, b, [a.clicks, b.clicks, a.impressions, b.impressions]) || [];
  const leaders = strongestFactors(factors);
  return { a, b, delta: change(a.cpa, b.cpa), lead: leaders.length === 1 ? leaders[0] : null, factors };
}

export const groupKey = (row) => row.entity || (row.adId
  ? JSON.stringify(["ad", row.adId])
  : JSON.stringify([row.campaignId || row.campaign, row.creative,...(row.creative&&row.group?[row.groupId||row.group]:[])]));

// Labels are observations, never matching keys. A split on the last observed
// day may have multiple names for one ID, with no ordering within that day.
export function datedIdentity(last, row, source) {
  if (last && last.date > row.date) return last;
  const name = row[source.groupBy] || "";
  const parent = row.creative ? row.campaign || "" : "";
  if (!last || last.date !== row.date) return { date: row.date, name, parent };
  if (last.name === name && last.parent === parent) return last;
  return {
    date: row.date,
    name: last.name === name ? name : source.conflictingNames,
    parent: last.parent === parent ? parent : source.conflictingNames,
    conflict: true,
  };
}

function groupLabels(part, source, periods) {
  if (source.google) {
    const first = part[0];
    return { name: first[source.groupBy],
      parent: first.creative ? [first.campaign,source.level!=="group"&&first.group].filter(Boolean).join(" / ") : "" };
  }
  let prior, latest;
  for (const row of part) {
    if (periods && row.date < periods.current.start) prior = datedIdentity(prior,row,source);
    else latest = datedIdentity(latest,row,source);
  }
  const transition = key => {
    const a = prior?.[key], b = latest?.[key];
    return a && b && a !== b ? a + " → " + b : b || a || "";
  };
  return { name: transition("name"), parent: transition("parent"), priorLabel: prior, currentLabel: latest };
}

// Same objective within one export. Reach is non-additive, including across days.
export function firstRead(r) {
  if (!r?.readRows) return null;
  const { headers, fields: h, readRecords, readRows } = r;
  const col = (field) => headers.indexOf(field);
  const pos = [h.adId, h.campaignId, h.landing, r.mapping.revenue, h.purchase].map(col);
  const placement=col(h.placement);
  const copyColumns=headers.flatMap((name,index)=>(
    r.google?/^(?:headline|광고제목|제목)\d*$/i.test(name.replace(/[\s_]/g,"")):/^(?:primarytext|adtext|body|headline|기본문구|광고본문|광고문구|제목|광고제목)$/i.test(name.replace(/[\s_]/g,""))
  )?[index]:[]);
  const adSet=col(h.adSet),adSetId=col(h.adSetId);
  const delivery=col(r.groupBy==="creative"?h.adDelivery:h.campaignDelivery);
  const rows = readRows.map((row, i) => {
    const data = readRecords[i];
    const [adId, campaignId, landing, revenue, purchases] = pos.map((j) => data[j]?.trim());
    const clicks = r.isLink && !r.mapping.clicks ? row.result : row.clicks;
    return {
      ...row,
      copy:copyColumns.map(i=>data[i]?.trim()).filter(Boolean),
      plays:readNumber(data[col(h.plays)],true),
      thru:readNumber(data[col(h.thru)],true),
      clicks,
      adId,
      campaignId,
      segment:row.segment||data[placement]?.trim(),
      group:row.group||data[adSet]?.trim()||data[adSetId]?.trim(),
      groupId:row.groupId||data[adSetId]?.trim(),
      delivery:row.googleStatus||data[delivery]?.trim().toLowerCase(),
      landing: readNumber(landing, true),
      revenue: readNumber(revenue),
      purchases: r.isPurchase ? row.result : readNumber(purchases, true),
    };
  });
  const periods = r.mapped?.meta.periods;
  const used = periods
    ? rows.filter((row) => row.date >= periods.previous.start && row.date <= periods.current.end)
    : rows;
  const total = stats(used);
  const pair = periods ? compare(used, periods) : null;
  const byKey = new Map();
  if (r.groupBy && used.every((row) => row[r.groupBy])) {
    for (const row of used) {
      const key = groupKey(row);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(row);
    }
  }
  const groups = Array.from(byKey, ([id, part]) => {
    const first = part[0];
    const metrics = stats(part);
    const spend = ratio(metrics.cost, total.cost);
    const result = total.result == null ? null : ratio(metrics.result, total.result);
    const rest = {};
    for (const k of ["cost", "result", "impressions", "clicks"]) {
      rest[k] = total[k] == null || metrics[k] == null ? null : total[k] - metrics[k];
    }
    rest.cpa = ratio(rest.cost, rest.result);
    rest.cpm = ratio(rest.cost == null ? null : rest.cost * 1000, rest.impressions);
    rest.ctr = ratio(rest.clicks, rest.impressions);
    rest.perClick = ratio(rest.result, rest.clicks);
    rest.perMille = ratio(rest.result == null ? null : rest.result * 1000, rest.impressions);
    metrics.perMille = ratio(metrics.result == null ? null : metrics.result * 1000, metrics.impressions);
    return {
      id,
      rows: part,
      partial: !!periods && new Set(part.map(x=>x.date)).size !== (r.grain==="weekly"?2:14),
      rest,
      ...groupLabels(part, r, periods),
      code: first.adId || first.campaignId || "",
      metrics,
      spend,
      result,
      gap: spend == null || result == null ? null : spend - result,
      pair: periods ? compare(part, periods) : null,
    };
  }).sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0) || b.metrics.cost - a.metrics.cost);
  const days = [];
  if (periods && r.grain === "daily") {
    const byDate = new Map();
    for (const row of rows) {
      if (!byDate.has(row.date)) byDate.set(row.date, []);
      byDate.get(row.date).push(row);
    }
    for (let i = 0; i < 7; i++) {
      const date = addDays(periods.current.start, i),
        before = addDays(date, -7);
      const a = stats(byDate.get(before) || []),
        b = stats(byDate.get(date) || []);
      days.push({ date, before, a, b, delta: change(a.cpa, b.cpa) });
    }
  }
  const costly = days.filter((day) => day.delta > 0);
  const comparable = days.filter((day) => day.delta != null);
  const empty = used.filter((x) => x.result === 0);
  return {
    rows: used,
    historyRows: rows,
    total,
    groups,
    periods,
    pair,
    days,
    costly,
    comparable,
    zeroSpend: sum(empty, "cost"),
    zeroRows: empty.length,
    source: r,
    link: !!(r.isLink || (r.mapping.clicks === h.clicks && h.clicks)),
  };
}

export function available(r, v = firstRead(r)) {
  if (!v) return [];
  return [
    v.total.result != null && "results",
    v.groups.length > 1 && "groups",
    v.days.length > 0 && "days",
    v.link && v.total.ctr != null && "click",
    v.link && v.total.arrival != null && "landing",
    v.total.purchases != null && !r.isPurchase && "purchase",
    v.total.roas != null && "sales",
  ].filter(Boolean);
}

export function nextExport(r, view, t = ko) {
  const full = !!view?.days.length;
  const needResult = !view || view.total.result == null;
  const traffic = !view?.link || view.total.ctr == null;
  const level = !r?.mapping.creative;
  const goal = r?.label;
  const names = t(
    {
      time: "언제부터 달라졌을까?",
      ads: "어느 광고에서 차이가 났을까?",
      click: "노출 비용과 클릭률 중 무엇이 달라졌을까?",
      landing: "클릭 후 실제로 페이지를 열었을까?",
      sales: "광고비 대비 구매액은 얼마일까?",
      result: "어떤 성과를 센 걸까?",
      start: "메타에서 첫 CSV 받기",
      repeat: "다음 주에도 같은 흐름일까?",
    },
    {
      time: "When did this change?",
      ads: "Which ads differ?",
      click: "Did CPM or click rate change?",
      landing: "How many page loads per click?",
      sales: "What was the return on spend?",
      result: "Which outcome was counted?",
      start: "Get a first Meta CSV",
      repeat: "Does this persist next week?",
    },
  );
  const primary = !r
    ? "start"
    : needResult
      ? "result"
      : !full
        ? "time"
        : level
          ? "ads"
          : traffic
            ? "click"
            : view.total.arrival == null
              ? "landing"
              : view.total.roas == null
                ? "sales"
                : "repeat";
  const choices = Array.from(
    new Set(
      [
        primary,
        level && "ads",
        traffic && "click",
        view?.total.arrival == null && "landing",
        view?.total.roas == null && "sales",
      ].filter(Boolean),
    ),
  );
  const base = t(["지출 금액", "노출"], ["Amount spent", "Impressions"]);
  const result = needResult
    ? t("구매 또는 잠재 고객 등 목표 건수 한 가지", "One count such as Purchases or Leads")
    : goal;
  return choices.map((id) => {
    const landing = id === "landing",
      sales = id === "sales";
    const keep = [...base, result, t("링크 클릭", "Link clicks")];
    if (landing || view?.total.landing != null) keep.push(t("랜딩 페이지 조회", "Landing page views"));
    if (sales || view?.total.purchases != null) keep.push(t("구매", "Purchases"));
    if (sales || view?.total.revenue != null) keep.push(t("구매 전환값", "Purchases conversion value"));
    const reason = t(
      {
        time: "같은 요일끼리 비교하면 하루만 튄 건지, 여러 날에 걸친 변화인지 알 수 있어요.",
        ads: "캠페인 안에서 어느 광고가 비용에 비해 성과가 적었는지 확인해요.",
        click: "노출 1천 회 비용과 링크 클릭률을 나누면 어디부터 확인할지 좁힐 수 있어요.",
        landing: "웹사이트 광고에서 링크 클릭 수 대비 랜딩 페이지 조회 수를 비교해요. 웹 이벤트가 수집되어야 해요.",
        sales: "구매 전환값을 지출로 나눠 광고비 대비 매출을 계산해요. 구매 이벤트와 금액이 수집되어야 해요.",
        result: "여러 목표의 ‘결과’를 합치면 단가가 달라져요. 직접 센 건수 열 하나를 가져오세요.",
        start: "이미 받은 파일이 있다면 열을 수정하지 않고 먼저 넣어도 돼요.",
        repeat: "같은 조건으로 한 주 뒤 다시 받으면 가장 최근 두 주를 비교해요.",
      },
      {
        time: "Compare weekdays to distinguish a spike from a repeated pattern.",
        ads: "See which ads take a greater share of spend than results.",
        click: "Separate the price of impressions from link engagement.",
        landing: "Compare page views per link click for tracked website ads.",
        sales: "Tracked purchase value divided by spend gives ROAS.",
        result: "Use a specific count to avoid pooling objectives.",
        start: "Already have a file? Try it as downloaded.",
        repeat: "Re-export next week to compare the latest two weeks.",
      },
    );
    return { id, title: names[id], reason: reason[id], columns: [...new Set(keep)] };
  });
}

// Progressively export different views of the same fictional account.
export function practiceCsv(stage, t = ko) {
  if(stage==="reel") return reelExample(t);
  const { headers, records } = parseDiagnosisCsv(caseFiles(t).report.textData);
  const daily = stage !== "basic";
  const extended = stage === "full";
  if (!daily) {
    const columns = t(
      ["보고 시작", "보고 종료", "캠페인 이름", "결과", "결과 지표", "지출 금액 (KRW)", "노출"],
      [
        "Reporting starts",
        "Reporting ends",
        "Campaign name",
        "Results",
        "Result indicator",
        "Amount spent (KRW)",
        "Impressions",
      ],
    );
    const data = [0, 1].map((k) => {
      const part = records.filter((_, i) => i % 2 === k);
      const totalAt = (pos) => part.reduce((s, row) => s + Number(row[pos]), 0);
      return [
        part[0][0],
        part.at(-1)[1],
        k ? t("후기 캠페인", "Reviews") : t("상품 캠페인", "Product"),
        totalAt(5),
        part[0][6],
        totalAt(7),
        totalAt(8),
      ];
    });
    return Papa.unparse([columns, ...data]);
  }
  const plus = t(
    ["랜딩 페이지 조회", "구매", "구매 전환값 (KRW)"],
    ["Landing page views", "Purchases", "Purchases conversion value (KRW)"],
  );
  return Papa.unparse([
    [...headers, ...(extended ? plus : [])],
    ...records.map((row, i) => {
      const current = i >= records.length / 2;
      const updated = [...row];
      updated[2] = i % 2 ? t("후기 캠페인", "Reviews") : t("상품 캠페인", "Product");
      return [
        ...updated,
        ...(extended ? [Number(row[5]) * (current ? 7 : 9), row[5], Number(row[5]) * (current ? 45000 : 30000)] : []),
      ];
    }),
  ]);
}
export function pendingMeta(parsed, basename, t = ko, stage) {
  if(parsed.google)return {parsed,basename,mapping:parsed.mapping,practice:stage,currency:"",extras:{},sampleUpload:!!stage};
  const practice =
    stage ||
    (parsed.records.length <= 28 &&
      ["basic", "daily", "full"].find((k) => {
        const sample = parseDiagnosisCsv(practiceCsv(k, t));
        return JSON.stringify([sample.headers, sample.records]) === JSON.stringify([parsed.headers, parsed.records]);
      }));
  return {
    parsed,
    basename,
    ...initialMapping(parsed),
    practice,
    currency: "",
    extras: {},
    sampleUpload: !!practice || matchesExample(parsed, t) ||
      metaAccountIdentity(parsed).kind === "demo",
  };
}
export function practice(stage, t = ko) {
  return pendingMeta(parseDiagnosisCsv(practiceCsv(stage, t)), stage + ".csv", t, stage);
}
export function describeFile(pending, t = ko) {
  const r = inspectMeta(pending.parsed, pending, t);
  return r?.overview
    ? {
        name: pending.basename,
        start: r.start,
        end: r.end,
        label: r.label,
        available: available(r),
        currency: r.currency,
      }
    : null;
}
