import { missingDates, omitWeekdays } from "./reportDays";
import { queryEvidence } from "./messageEvidence";
import { firstRead, pendingMeta } from "./metaFirst";
import { inspectMeta, objectiveName } from "./metaReport";
import { savedQuery } from "./weeklyDecision";
import { matchPeriod } from "./weeklyLoop";
import { ratio } from "./guidedComparison";

const ko = value => value;
const sameTotals = (summary, reference) =>
  ["cost", "clicks", "result", "impressions", "landing"].every(k => reference[k] == null ||
    (Number.isFinite(summary[k]) && Math.abs(summary[k] - reference[k]) < 1e-6));

// This comparison needs two full weeks of the same original ad. A same-week
// variant, an unmeasurable click outcome or an account total is a different task.
export function canCheckClicks(record, result, variant, view) {
  const w = record.week, { before, after } = result;
  if (record.demo || variant || result.revision || !result.equalLength || !w.adId || w.field !== "creative" || w.clickGoal ||
      !view || view.source.grain !== "daily" || view.source.range ||
      !(before?.cost > 0 && after?.cost > 0 && before.perClick != null && after.perClick != null)) return false;
  const revisit = view.source.google ? savedQuery(w) : before.landing != null;
  if (!revisit && !(before.perClick > after.perClick &&
      Math.min(before.clicks, after.clicks, before.result, after.result) >= 10)) return false;
  if (!view.source.google) {
    const key = String(w.key).toLowerCase().replace(/[\s_-]/g,"").replace(/^actions:/,"");
    if (/^(onsiteconversion\.|leadgen\.|appcustom)/.test(key)) return false;
    return !!view.link && !["랜딩 페이지 조회","게시물 참여","동영상 조회","앱 설치","링크 클릭"].includes(objectiveName(w.key,ko));
  }
  const types = view.historyRows?.filter(row=>row.adId===w.adId).map(row=>row.campaignType).filter(Boolean) || [];
  if (types.some(name=>!/^(search|검색|검색 네트워크|search network)$/i.test(name))) return false;
  return view.source.level === "ad" && !!w.adSet && !!(w.campaign || w.campaignId) && (!w.segment || !!view.source.fields.device) &&
    before.impressions > 0 && after.impressions > 0;
}

const loss = x => x.a.result-x.b.result;
const falls = x => x.b.clicks>x.a.clicks && loss(x)>1e-8;
const enough = x => Math.min(x.a.clicks,x.b.clicks)>=10;

function querySensitivity(first,complete) {
  // The seven-day ordering remains the observed result. Re-run selection for
  // each six-day window, including terms outside the original shortlist.
  let risk, margin = -Infinity;
  for (const [i,pair] of first.omissions.entries()) {
    const {a,b,dates}=pair;
    const sample={dates, results:[a.result,b.result], clicks:[a.clicks,b.clicks]};
    if (!falls(pair)) return {...sample,kind:"direction"};
    if (!enough(pair)) {
      risk ||= {...sample,kind:"sample"};
      continue;
    }
    for (const term of complete) {
      if (term===first) continue;
      const comparison=term.omissions[i];
      if (!enough(comparison) || !falls(comparison)) continue;
      const gap=loss(comparison)-loss(pair);
      if (gap>=-1e-8 && gap>margin) {
        margin=gap;
        risk={...sample,kind:"rank",other:term.term,otherLoss:loss(comparison),tie:Math.abs(gap)<=1e-8};
      }
    }
  }
  return risk;
}

function queries(record, result, view, parsed, t) {
  const f = parsed?.google?.fields;
  if (!f?.term || !f.result)
    return {error:t("구글 검색어 보고서에 검색어와 전환수 열을 포함하세요.", "Include Search term and Conversions in the Google report.")};
  const match = matchPeriod(record,view,result.window);
  if (match.reason || !match.daily)
    return {error:t("현재 광고의 7일을 먼저 확인하세요.", "Check the seven ad dates first.")};
  const w = record.week, segment = w.segment, term = savedQuery(w);
  if (term && !!f.adId !== w.queryByAd)
    return {error:w.queryByAd
      ? t("지난번처럼 광고 ID 열을 포함하세요.", "Include the Ad ID column as before.")
      : t("지난번처럼 광고 ID 분류를 풀고 광고그룹 전체를 받으세요.", "Export the ad group without the Ad ID breakdown, as before.")};
  const evidence = queryEvidence({
    view:term ? { source:{...view.source,...result.window}, rows:match.rows }
      : { source:view.source, rows:match.rows, periods:{previous:record.period,current:result.window} },
    g:{rows:match.matches}, t, plan:{ split:segment ? {items:[{name:segment}]} : null },
  },parsed,result.before);
  if (evidence.error) return evidence;
  if (term) {
    const selected = evidence.terms.find(x=>x.term===term);
    if (!selected)
      return {error:t("지난 검색어 ‘" + term + "’를 찾지 못했어요. 검색어 필터를 풀고 다시 받으세요. 미표시는 0건이 아니에요.",
        "Cannot find “" + term + "”. Clear query filters before exporting. Missing rows are unknown.")};
    if (selected.missing.length) {
      const dates = missingDates(selected.missing,t), n = 7-selected.missing.length;
      return {error:t("‘" + term + "’ " + n + "/7일 확인 · " + dates + " 누락. 지난주 합계와 비교하려면 일별 7일이 필요해요.",
        "“" + term + "” " + n + "/7 days · missing " + dates + ". Comparing with last week's total requires all seven days.")};
    }
    const b=selected.b;
    const prior = ratio(w.queryResults,w.queryClicks);
    return {
      type:"query", byAd:evidence.byAd, group:evidence.group, coverage:[null,evidence.coverage[1]],
      revisit:true, term, clicks:[w.queryClicks,b.clicks], results:[w.queryResults,b.result],
      rates:[prior,b.perClick], fragile:b.result < 10 || b.clicks < 10 || Math.abs(b.result-prior*b.clicks) <= 1,
    };
  }
  const partial = evidence.terms.filter(x=>x.gap);
  const complete = evidence.terms.filter(x => x.omissions && enough(x));
  // Conversion counts may be fractional. Do not round before ranking.
  const hits = complete.filter(falls).sort((a,b)=>loss(b)-loss(a) || b.b.cost-a.b.cost);
  const first = hits[0];
  const ties = first ? hits.filter(x=>Math.abs(loss(first)-loss(x))<=1e-8).length : 0;
  const observedSpend = x => (x.a.cost ?? 0) + (x.b.cost ?? 0);
  const example = !first && partial.reduce((top,x) => !top || observedSpend(x)>observedSpend(top) ? x : top, null);
  return {
    type:"query", byAd:evidence.byAd, group:evidence.group, coverage:evidence.coverage,
    total:evidence.terms.length, matched:complete.length, count:hits.length,
    incomplete:partial.length, lowVolume:evidence.terms.length-partial.length-complete.length,
    ...(example && {context:{term:example.term,...example.gap}}),
    ...(first && {
      ties, sensitivity:ties===1 ? querySensitivity(first,complete) : undefined,
      term:first.term, clicks:[first.a.clicks,first.b.clicks], results:[first.a.result,first.b.result],
      rates:[first.a.perClick,first.b.perClick],
      fragile: first.b.result + 1 >= first.a.result || first.a.result < 10 || first.b.result < 10,
    }),
  };
}

function landing(record, result, view, report, t) {
  const r = report?.source;
  if (!r || r.google || !r.fields.landing || !r.fields.clicks || !report.link)
    return {error:t("메타 광고 보고서에 링크 클릭과 랜딩 페이지 조회를 포함하세요.", "Include Link clicks and Landing page views in the Meta ad export.")};
  const hasPrior = result.before.landing != null;
  const currentOnly = hasPrior && r.start === result.window.start;
  if (r.range || r.grain !== "daily" || (!currentOnly && r.start !== record.period.start) || r.end !== result.window.end)
    return {error:hasPrior ? t("새로 비교하는 7일을 일별로 받으세요.", "Export the seven new dates by day.")
      : t("비교하는 두 기간의 14일만 일별로 내보내세요.", "Export exactly the 14 comparison dates by day.")};
  if (view.source.account && r.account !== view.source.account)
    return {error:t("같은 계정의 광고 보고서를 넣어주세요.", "Use the same account.")};
  const a = currentOnly ? {after:result.before} : matchPeriod(record,report,record.period);
  const b = matchPeriod(record,report,result.window);
  if (a.reason || b.reason)
    return {error:t("광고 ID·게재 위치·통화·성과 기준과 날짜 누락을 확인하세요.", "Check ad ID, placement, currency, outcome, attribution and missing dates.")};
  if (!sameTotals(a.after,result.before) || !sameTotals(b.after,result.after))
    return {error:t("기존 지출·성과·클릭·노출·조회 합계와 달라요. 필터와 집계 시점을 맞춰주세요.", "Spend, results, clicks, impressions or views differ. Check filters and attribution timing.")};
  return landingWithDays(record,result,a,b,t);
}

function landingWithDays(record,result,a,b,t) {
  const summary=landingRatios([a.after,b.after],t);
  if (summary.error || !a.matches || !b.matches) return summary;
  const weeks={previous:record.period,current:result.window};
  const checks=omitWeekdays([...a.matches,...b.matches],weeks,["clicks","landing","result"]);
  if (!checks) return summary;
  summary.pairing="daily";
  if (summary.stage==="unknown") return summary;
  for (const pair of checks) {
    const check=landingRatios([pair.a,pair.b],t);
    if (check.stage===summary.stage) continue;
    const {arrival,outcomes,stage}=check;
    summary.sensitivity={dates:pair.dates,kind:stage==="unknown"?"sample":"stage",stage,arrival,outcomes};
    if (stage!=="unknown") break;
  }
  return summary;
}

function landingRatios(pair,t) {
  if (pair.some(x=>!Number.isSafeInteger(x.landing) || x.landing < 0))
    return {error:t("랜딩 페이지 조회가 비어 있거나 숫자가 아닌 행이 있어요.", "Check for missing or invalid landing page views.")};
  const loads = pair.map(x=>x.landing), arrival = pair.map(x=>ratio(x.landing,x.clicks));
  const outcomes = pair.map(x=>ratio(x.result,x.landing));
  const uncertain = pair.some(x=>Math.min(x.clicks,x.landing,x.result) < 10 || x.landing > x.clicks || x.result > x.landing);
  const entry = arrival[1] < arrival[0], later = outcomes[1] < outcomes[0];
  return {
    type:"landing", pairing:"weekly", loads, arrival, outcomes, clicks:pair.map(x=>x.clicks), results:pair.map(x=>x.result),
    stage:uncertain ? "unknown" : entry && later ? "both" : entry ? "entry" : later ? "later"
      : arrival[1] === arrival[0] && outcomes[1] === outcomes[0] ? "flat" : "up",
  };
}

export function postClickEvidence(record, result, view, parsed, t = ko) {
  if (!canCheckClicks(record,result,null,view))
    return {error:t("같은 광고의 일별 2주 비교가 필요해요.", "Compare two full weeks of the same ad.")};
  if (view.source.google) return queries(record,result,view,parsed,t);
  if (!parsed) {
    if (result.linkClicks && result.before.landing != null && result.after.landing != null) {
      const summary=landingRatios([result.before,result.after],t);
      if (view.source.start > record.period.start) return summary;
      const a=matchPeriod(record,view,record.period), b=matchPeriod(record,view,result.window);
      if (a.reason || b.reason || !sameTotals(a.after,result.before) || !sameTotals(b.after,result.after))
        return {...summary,pairing:"conflict"};
      return landingWithDays(record,result,a,b,t);
    }
    return landing(record,result,view,view,t);
  }
  if (parsed.google) return {error:t("메타 광고 보고서를 넣어주세요.", "Open a Meta ad report.")};
  const report = inspectMeta(parsed,{...pendingMeta(parsed,"",t),objective:record.week.key},t);
  if (!report?.readRows || (!report.ready && !(result.before.landing != null && report.singleWeek)))
    return {error:report?.reason || t("메타 일별 광고 보고서를 확인하세요.", "Check the daily Meta export.")};
  return landing(record,result,view,firstRead(report),t);
}
