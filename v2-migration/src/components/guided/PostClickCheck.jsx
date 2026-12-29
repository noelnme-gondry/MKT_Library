"use client";
import { useRef, useState } from "react";
import { readAdFile } from "@/lib/adTable";
import { missingDates } from "@/lib/reportDays";
import { observedDays } from "@/lib/messageEvidence";
import { savedQuery } from "@/lib/weeklyDecision";
import { postClickEvidence } from "@/lib/postClickReview";
import { useLab, rate, focusNotice } from "./labState";
import { number } from "./context";
import s from "./Learning.module.css";
import w from "./WeeklyReview.module.css";

const shortTerm = term => term.length > 60 ? term.slice(0,60) + "…" : term;

export function clickAction(proof, t) {
  if (!proof) return "";
  if (proof.pairing==="conflict") return t("다시 받은 이전 주와 저장값이 달라요. 필터와 전환 집계 시각을 확인하기 전까지 변경을 보류하세요.",
    "Prior data differs from the saved week. Hold changes and check filters and reporting lag.");
  if (proof.ties>1) return t("전환 감소 폭이 같은 검색어가 여러 개예요. 노출 비중과 검색 조건을 대조한 뒤 우선순위를 정하세요.",
    "Several queries tie on lost conversions. Compare impression share and query intent first.");
  if (proof.sensitivity) {
    const dates=missingDates(proof.sensitivity.dates,t);
    const label=proof.term ? t("‘"+shortTerm(proof.term)+"’ 관련 ","For “"+shortTerm(proof.term)+"”, ") : "";
    return label + t("변경은 보류하세요. "+dates+"의 예산·게재 상태와 전환 집계 시각을 대조하세요.",
      "Hold changes. Check spend, delivery and attribution timing on "+dates+".");
  }
  if (proof.type === "query") {
    if (proof.context) return t("검색어 필터를 풀고 일별로 다시 받으세요. 계속 빠진 날이 있다면 해당 검색어의 변경 판단은 보류하세요.",
      "Clear query filters and export by day. Hold changes to this query if dates remain missing.");
    if (!proof.matched && proof.lowVolume) return t("주별 클릭이 부족해요. 기기와 기간을 유지하고 주당 10클릭 이상인 검색어가 있는지 확인하세요.",
      "Too few clicks. Check for terms with at least 10 clicks each week on the same device.");
    if (!proof.term) return t("공개된 검색어에서는 같은 흐름을 확인하지 못했어요. 기간과 기기별 클릭 구성을 대조하세요.",
      "No matching pattern in visible queries. Compare the device mix across weeks.");
    if (proof.fragile) return t("전환이 적거나 한 건 차이로 방향이 달라질 수 있어요. 같은 조건으로 한 주 더 확인하세요.",
      "Few conversions or a one-result margin. Check another week under the same conditions.");
    const term = shortTerm(proof.term);
    const group = proof.byAd ? "" : t("광고그룹 기준으로 ", "At group level, ");
    if (proof.revisit && proof.rates[1] > proof.rates[0]) return group + t(
      "‘" + term + "’의 클릭 대비 전환이 올랐어요. 실제 변경일과 예산 차이를 확인하고 같은 조건에서 한 주 더 비교하세요.",
      "Conversions per click rose for “" + term + "”. Verify the change date and budget, then check another comparable week.");
    const detail = /무게|경량|가벼운|weight/i.test(proof.term) ? t("실측 무게", "measured weight")
      : /배송|배달|도착|shipping|delivery/i.test(proof.term) ? t("지역별 배송 조건", "delivery terms by region")
      : /규격|사이즈|인치|치수|size|inch/i.test(proof.term) ? t("실측 치수와 호환 규격", "dimensions and compatibility")
      : /가격|비용|요금|price|cost/i.test(proof.term) ? t("추가 비용을 포함한 가격", "price including fees")
      : t("검색 조건과 일치하는 제품 정보 한 가지", "one verified detail matching the query");
    return group + t("‘" + term + "’ 검색을 점검하세요. 첫 화면에 " + detail + "만 추가한 버전과 원본의 클릭 대비 전환을 비교하세요.",
      "Check “" + term + "”. If missing, show " + detail + " above the fold. Compare conversions per click with the original.");
  }
  return ({
    entry:t("클릭 대비 랜딩 조회가 줄었어요. 같은 지면에서 링크·로딩과 조회 이벤트 수집을 먼저 점검하세요.",
      "Fewer landing views per click. Check the link, loading and view tracking on this placement."),
    later:t("랜딩 조회 대비 성과가 줄었어요. 광고에서 약속한 조건과 첫 화면, 결제·신청 단계를 대조하세요.",
      "Results per landing view fell. Check the offer and checkout or sign-up flow."),
    both:t("두 비율이 함께 하락했어요. 랜딩 조회 수집을 먼저 확인한 뒤 페이지의 상품 조건을 점검하세요.",
      "Both ratios fell. Verify view tracking first, then check the offer on the page."),
    up:t("두 비율 중 하락한 지표는 없어요. 변경일과 지출 차이를 확인하고 같은 지면에서 한 주 더 비교하세요.",
      "Neither ratio fell. Verify the change date and spend, then compare another week on this placement."),
    flat:t("두 비율이 같아요. 건당 비용이 달라졌다면 노출 단가와 클릭률을 대조하세요.",
      "Both ratios held. If unit cost changed, check CPM and CTR."),
    unknown:t("표본이 적거나 건수의 범위가 달라요. 랜딩 조회 수집과 전환 기여 기간을 먼저 확인하세요.",
      "Low view volume or inconsistent counts. Check view tracking and attribution windows."),
  })[proof.stage];
}

const amount = x => number(x,2);
function DayCheck({proof,t}) {
  const test=proof.sensitivity;
  if (!test) return null;
  const dates=missingDates(test.dates,t);
  const counts=(values)=>values.map(x=>amount(x)+t("건","")).join(" → ");
  let detail;
  if (test.kind==="rank") {
    const name=shortTerm(test.other);
    const loss=amount(test.results[0]-test.results[1]);
    detail=t("전환 감소 순위 변동 · 이 검색어 "+loss+"건, ‘"+name+"’ "+amount(test.otherLoss)+"건 감소"+(test.tie?"로 동률":"로 1위"),
      "Loss ranking changes · this query lost "+loss+", “"+name+"” lost "+amount(test.otherLoss)+(test.tie?" conversions, tied":" conversions, now first"));
  } else if (test.kind==="direction") {
    detail=t("클릭 "+counts(test.clicks)+" · 전환 "+counts(test.results),
      "Clicks "+counts(test.clicks)+" · Conversions "+counts(test.results));
  } else if (test.kind==="stage") {
    const rates=values=>values.map(rate).join(" → ");
    detail=t("조회 ÷ 클릭 "+rates(test.arrival)+" · 성과 ÷ 조회 "+rates(test.outcomes),
      "Views / click "+rates(test.arrival)+" · Results / view "+rates(test.outcomes));
  } else detail=t("남은 표본으로는 판단이 어려워요.", "Too little comparable data remains.");
  return <div className={w.sensitivity}>
    <b>{t(dates+" 제외 · 6일씩 다시 비교", "Six days each without "+dates)}</b>
    <span>{detail}</span>
  </div>;
}

function Result({ proof, record, t, resultRef, caution }) {
  const terms = proof.type === "query";
  const gap = proof.context;
  const heading = terms ? proof.term || gap?.term || (proof.matched
    ? t("클릭 증가·전환 감소가 겹친 검색어 없음","No query gained clicks and lost conversions")
    : t("주간 비교 보류","Weekly comparison on hold")) : ({
    entry: t("클릭 대비 랜딩 조회 하락","Fewer views per click"),
    later: t("조회 대비 성과 하락","Fewer results per view"),
    both: t("도착과 조회 후 성과 비율 모두 하락","Both ratios fell"),
    up: t(proof.arrival[1] > proof.arrival[0] ? (proof.outcomes[1] > proof.outcomes[0] ? "두 비율 모두 상승" : "클릭 대비 랜딩 조회 상승") : "조회 대비 성과 상승",
      proof.arrival[1] > proof.arrival[0] ? (proof.outcomes[1] > proof.outcomes[0] ? "Both ratios rose" : "More views per click") : "More results per view"),
    flat: t("두 비율 모두 동일","Both ratios unchanged"),
    unknown: t("어느 단계인지 판단 보류","Inconclusive"),
  })[proof.stage];
  const ratios = terms ? [] : [
    [t("조회 ÷ 클릭","Views / click"),proof.arrival,rate],
    [record.metric + " ÷ " + t("조회","views"),proof.outcomes,rate],
  ];
  if (proof.stage === "later") ratios.reverse();
  const metrics = gap?.pairs ? [
    [t("클릭","Clicks"),gap.clicks,amount],
    [t("전환","Conv."),gap.results,amount],
  ] : terms ? (proof.term ? [
    [t("전환 ÷ 클릭","Conv. / click"),proof.rates,rate],
    [t("클릭","Clicks"),proof.clicks,amount],
    [t("전환","Conv."),proof.results,amount],
  ] : []) : [
    ...ratios,
    [t("링크 클릭","Link clicks"),proof.clicks,amount],
    [t("랜딩 조회","Views"),proof.loads,amount],
    [record.metric,proof.results,amount],
  ];
  return (
    <div tabIndex={-1} ref={resultRef} role="status">
      <b>{heading}</b>
      {terms && <small>{proof.byAd ? t("광고 ID 일치 · ","Ad ID · ") + record.week.adId :
        t("광고그룹 ‘" + proof.group + "’ 전체 · 개별 광고의 수치가 아니에요.",
          "Ad group “" + proof.group + "” · These totals cover the whole group.")}</small>}
      {gap && <small>{observedDays(gap,t)}<br/>{missingDates(gap.missing,t)} {t("누락 · 주간 비교 보류","missing · weekly comparison on hold")}</small>}
      {gap && <strong>{gap.pairs
        ? t("양쪽에 기록된 같은 요일 " + gap.pairs + "쌍만 비교", "Only " + gap.pairs + " matched weekday pairs")
        : t("양쪽에 모두 기록된 요일이 없어요.", "No weekdays in common.")}</strong>}
      {metrics.length > 0 && <table className={w.metrics} aria-label={t("추가 리포트 대조","Additional report")}>
        <thead><tr><th scope="col">{t("지표","Metric")}</th><th scope="col">{t("이전","Prior")}</th><th scope="col">{t("이번","Now")}</th></tr></thead>
        <tbody>{metrics.map(([label,pair,fmt])=><tr key={label}>
          <th scope="row">{label}</th><td>{fmt(pair[0])}</td><td>{fmt(pair[1])}</td>
        </tr>)}</tbody>
      </table>}
      <DayCheck proof={proof} t={t}/>
      <small>{proof.ties>1 ? t("전환 감소 폭 공동 1위 " + proof.ties + "개 중 한 검색어예요.",
        "One of " + proof.ties + " queries tied for the largest conversion loss.")
        : gap
        ? proof.incomplete === 1 ? t("표에 없는 날은 0으로 채우지 않았어요. 광고 변경 효과는 알 수 없어요.","Missing days are unknown. This comparison cannot establish cause.")
        : t("날짜가 빠진 " + proof.incomplete + "개 중 확인된 지출이 가장 큰 검색어예요. 누락은 0으로 채우지 않아요.",
          "Highest observed spend among " + proof.incomplete + " incomplete queries. Missing days are unknown.")
        : proof.revisit
        ? t("저장한 검색어와 이번 7일의 비교예요. 광고 변경 효과는 확인할 수 없어요.", "Saved query vs the latest seven days. The cause is unknown.")
        : terms ? t("공개 " + proof.total + "개 중 일별 14일·양쪽 클릭 10회 이상 " + proof.matched + "개. " + (proof.count ? "클릭 증가·전환 감소 " + proof.count + "개 중 전환 감소 폭 1위." : "주간 판단은 이 범위만 포함해요.") + (proof.incomplete ? " 날짜 누락 " + proof.incomplete + "개 제외." : ""),
          proof.matched + " of " + proof.total + " visible queries had all days and ≥10 clicks each week. " + proof.count + " gained clicks and lost conversions." + (proof.count ? " Largest loss shown." : "") + (proof.incomplete ? " Missing days excluded " + proof.incomplete + " queries." : ""))
        : proof.pairing==="weekly" ? t("주간 합계로 계산해 요일별 영향과 원인은 알 수 없어요.","Weekly totals only. Weekday sensitivity and cause are unknown.")
        : proof.pairing==="conflict" ? t("저장한 합계 기준 · 요일별 비교 보류","Saved totals only · weekday check unavailable")
        : t("두 합계의 비율이에요. 같은 사람의 이동 경로나 이탈 원인은 확인할 수 없어요.",
          "Ratios of totals. Individual journeys and causes are unknown.")}</small>
      {terms && <small>{t("공개 검색어 노출 비중 ","Visible impression coverage ")}
        {!proof.revisit && (proof.coverage[0] == null ? t("이전 미확인","prior unknown") : rate(proof.coverage[0])) + " → "}
        {rate(proof.coverage[1])}</small>}
      {!caution && <p className={w.recommend}><b>{t("다음 행동","Next step")}</b>{" "}{clickAction(proof,t)}</p>}
    </div>
  );
}

export default function PostClickCheck({ record, result, view, proof, automatic, source, apply, caution }) {
  const { t, locale } = useLab();
  const input = useRef(null);
  const upload = useRef(null);
  const reveal = useRef(false);
  const showResult = node => {
    if (!node || !reveal.current) return;
    reveal.current = false;
    focusNotice(node);
  };
  const [candidate, set] = useState(null);
  const pending = candidate?.source === source ? candidate?.data : null;
  const [busy, load] = useState(false);
  const [problem, fail] = useState(null);
  const error = problem?.source === source ? problem?.message : "";
  const google = view.source.google;
  const term = savedQuery(record.week);
  const singleWeek = term || (!google && result.before.landing != null);
  async function attach(file) {
    if (!file || busy) return;
    set(null);fail(null);load(true);
    try {
      const parsed = await readAdFile(file,locale);
      const data = postClickEvidence(record,result,view,parsed,t);
      if (data.error) fail({source,message:data.error});
      else set({source,data});
    } catch (e) {
      fail({source,message:e.message || t("파일을 읽을 수 없어요.","Cannot read this file.")});
    } finally { load(false); }
  }
  return (
    <section className={w.post} aria-label={t("클릭 이후 확인","Post-click check")} aria-busy={busy}>
      <b>{term ? t("지난 검색어 다시 확인", "Recheck last week's query") : google ? t("어떤 검색어에서 전환이 줄었을까?","Which queries lost conversions?")
        : t("클릭 뒤 페이지까지 도착했을까?","Did clicks become page views?")}</b>
      <small>{[(term && !proof && !pending) ? term : "",(singleWeek && !proof ? result.window.start : record.period.start) + " – " + result.window.end,record.week.segment].filter(Boolean).join(" · ")}</small>
      {!proof && !pending && <small>{google
        ? t("구글 광고 → 검색어에서 일·캠페인·광고그룹·기기·검색어·통화·비용·노출·클릭·전환수를 받으세요. ",
          "Google Ads → Search terms. Export day, campaign, ad group, device, query, currency, cost, impressions, clicks and conversions. ") +
          (term ? record.week.queryByAd ? t("광고 ID를 포함하세요.","Include Ad ID.") : t("광고그룹 전체를 받으세요.","Export the whole ad group.")
            : t("광고 ID가 없으면 그룹 전체로 비교해요.","Without ad IDs the comparison covers the whole group."))
        : t("메타 광고 관리자 → 광고 → 열 맞춤 설정에서 기존 열에 링크 클릭·랜딩 페이지 조회를 추가하고 일별로 받으세요.",
          "Meta Ads Manager → Ads → Customize columns. Keep existing fields, add Link clicks and Landing page views and export by day.")}</small>}
      {error && <p role="alert" tabIndex={-1} ref={focusNotice}>{error} {proof && t("기존 대조는 유지했어요.","Previous comparison retained.")}</p>}
      {pending && <div>
        <small>{t("같은 계정·필터·전환 기준으로 받은 자료인가요?", "Same account, filters and conversion settings?")}</small>
        <button type="button" className={s.primary} ref={focusNotice} onClick={()=>{reveal.current=true;apply(pending);set(null);}}>
          {t("계정과 조건이 같아요","Same account and settings")}
        </button>
        <button type="button" className={s.link} onClick={()=>{set(null);focusNotice(upload.current);}}>{t("취소","Cancel")}</button>
      </div>}
      {proof && !pending && <Result resultRef={showResult} proof={proof} record={record} t={t} caution={caution}/>}
      {!automatic && <>
      <input type="file" ref={input} hidden accept=".csv,.tsv,.txt" aria-label={t("추가 리포트","Additional file")}
        onChange={e=>{const file=e.target.files?.[0];e.target.value="";attach(file);}}/>
      <button type="button" className={s.link} ref={upload} disabled={busy} onClick={()=>input.current?.click()}>
        {busy ? t("읽는 중…","Reading…") : proof ? t("추가 CSV 바꾸기","Replace extra CSV") : google ? t("검색어 CSV로 확인","Check search terms CSV")
          : t("랜딩 조회 CSV로 확인","Check landing views CSV")}
      </button>
      </>}
    </section>
  );
}
