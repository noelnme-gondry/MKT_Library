"use client";
import { MetricPlot } from "./VisualEvidence";
import { useMemo, useState } from "react";
import { canCheckClicks, postClickEvidence } from "@/lib/postClickReview";
import PostClickCheck, { clickAction } from "./PostClickCheck";
import { ArrowRight } from "lucide-react";
import { dayDiff } from "@/lib/budgetPlanner/plannerStats";
import { change } from "@/lib/guidedComparison";
import { missingDates } from "@/lib/reportDays";
import { nextReviewBase, savedQuery, weeklyReading } from "@/lib/weeklyDecision";
import { nextWindow } from "@/lib/weeklyLoop";
import { historyFor, observation } from "@/lib/adAttempts";
import { useRecords, saveAttempt } from "./Journal";
import { AttemptEditor, AttemptLink, recommendation } from "./AttemptPanel";
import { usePlanWarning } from "./DraftStatus";
import { number, percent, signed, reviewMoney } from "./context";
import { useLab, rate, focusNotice } from "./labState";
import s from "./Learning.module.css";
import w from "./WeeklyReview.module.css";

const dates = (period) => period.start + " – " + period.end;

export function PlanText({ record, heading = false, fallback = false, saved = false }) {
  const { t } = useLab();
  const plan = record.proposal || record.note;
  // Keep the full shooting instructions in the saved record. Show the actual edit first on return.
  const split = record.testCopy && record.proposal?.lastIndexOf(" → " + record.testCopy + " / ");
  const short = !saved && split > 0 ? plan.slice(0, split + 3 + record.testCopy.length) : plan;
  const scope = (record.week.network === "google" ? "Google Ads" : "Meta Ads") + " · " + record.scope;
  if (!plan && !heading && !fallback) return null;
  return (
    <div className={w.plan}>
      {heading ? (
        <h2 data-comparison-heading="" tabIndex={-1}>{scope}</h2>
      ) : fallback && <span>{scope}</span>}
      <div className={w.statement}>
        <span>{saved ? t("저장한 시행안", "Saved plan") : plan ? t("지난 시행안", "Last plan") : t("확인할 질문", "Review question")}</span>
        <b>{short || record.action}</b>
      </div>
      {record.note && record.note !== plan && <small>{t("메모 · ", "Note · ")}{record.note}</small>}
    </div>
  );
}

function advice(key, record, variant, result, t) {
  const google = record.week.network === "google";
  const hook = ["hold", "hook"].includes(record.week.watch);
  const label = (variant || result).sameCopy && record.testCopy?.length <= 80 ? "‘" + record.testCopy + "’" : "";
  const actions = {
    revised: t("변경 판단은 보류하세요. 필터와 전환 집계 시각을 확인하고 같은 14일을 다시 받으세요.", "Hold changes. Check filters and reporting time, then export the same 14 days."),
    weekday: t("변경 판단은 보류하세요. 표시한 두 날짜의 지출과 전환 집계 시각부터 대조하세요.", "Hold changes. Compare spend and reporting times on the two dates shown."),
    noSpend: t("지출이 없는 기간의 게재 상태와 날짜를 먼저 확인하세요.", "Check dates and delivery for the period without spend."),
    unavailable: t("전환 집계 지연과 추적 설정을 확인하고 같은 기간을 다시 받으세요.", "Check reporting lag and tracking, then export the same dates again."),
    sparse: t("한쪽 성과가 10건 미만이에요. 교체를 보류하고 같은 조건으로 7일 더 관찰하세요.", "Fewer than ten results on one side. Hold changes and observe seven more days."),
    fragile: t("성과 한 건만 추가돼도 순위가 바뀔 수 있어요. 집계가 끝나면 같은 기간을 다시 확인하세요.", "One more result could reverse the ranking. Recheck when attribution settles."),
    missing: t("저장한 관찰 지표가 빠졌어요. 같은 열과 분류로 다시 받아 함께 확인하세요.", "The saved metric is missing. Include the original columns and breakdown."),
    steady: variant
      ? t("단가 차이가 거의 없어요. 한쪽을 끄기 전에 두 광고의 전환 집계가 끝났는지 확인하세요.", "Unit costs are similar. Check attribution lag before pausing either version.")
      : google
      ? t("단가는 비슷해요. 같은 광고그룹의 검색어를 열어 전환 없이 비용이 늘어난 검색어부터 확인하세요.", "Unit cost is steady. Check spend growth on queries without conversions in the same group.")
      : hook && result.variants.length
        ? t("단가는 비슷해요. 새 영상이 다른 ID라면 위에서 선택해 같은 지면의 3초 조회와 구매를 대조하세요.", "Cost is steady. If the video has another ID, compare 3-second views and results in the same placement.")
        : t("단가는 비슷해요. 게재 위치별 지출 비중이 달라졌는지 확인하세요.", "Unit cost is stable. Check the spend mix across placements."),
    tradeoff: google
      ? t((variant ? "새 광고가 클릭을 더 잘 끌었지만 " : "클릭률은 올랐지만 ") + "단가도 올랐어요. 증액 전 도착 페이지 첫 화면에서 " + (label || "광고 제목") + "의 조건을 바로 확인할 수 있는지 보세요.", "CTR and cost per result both rose. Before increasing spend, verify the headline promise above the fold on the landing page.")
      : t("클릭률은 올랐지만 단가도 올랐어요. 첫 장면의 약속이 상품 페이지 첫 화면과 맞는지 확인하세요.", "CTR and cost rose. Check the opening promise against the landing page."),
    quality: t("단가는 낮지만 클릭 대비 성과도 줄었어요. 전환 집계가 끝난 뒤 클릭 이후 이탈을 확인하세요.", "Lower cost but fewer outcomes per click. Check post-click loss after attribution settles."),
    volume: t("단가와 성과 건수가 함께 줄었어요. 예산을 늘리기 전에 지출 감소와 게재 제한부터 확인하세요.", "Unit cost and volume fell. Check spend and delivery limits before scaling."),
    weaker: t("건당 비용은 낮아졌지만 함께 보기로 한 지표는 나빠졌어요. 다른 조건을 유지하고 한 주 더 비교하세요.", "Cost fell but the saved metric worsened. Hold other settings fixed and recheck."),
    goal: t("단가는 내려갔지만 목표에는 못 미쳤어요. 아래에서 가장 큰 차이가 난 지표를 먼저 확인하세요.", "Cost fell but missed the target. Review the largest component change."),
    candidate: variant
      ? t("새 버전의 건당 비용이 더 낮아요. " + (hook ? "같은 지면에서 " + (record.week.watch === "hook" ? "첫 장면" : "시연 구간") + "만 다르게 두고 7일 더 비교하세요." : "입찰과 타깃을 유지하고 두 광고를 7일 더 비교하세요."), "The variant cost less per result. Hold bids and targeting fixed and compare both versions for seven more days.")
      : t(google ? "입찰과 예산을 유지하고 다음 주에도 클릭 대비 전환이 유지되는지 보세요." : "같은 예산으로 다음 주에도 성과 건수가 유지되는지 보세요.", "Keep spend steady and check whether performance holds next week."),
    CTR: google ? t("같은 기기에서 검색어별 클릭률이 내려간 항목과 제목을 대조하세요.", "Compare the headline with queries losing CTR on the same device.") : t("같은 지면에서 클릭률이 내려간 소재의 첫 장면을 비교하세요.", "Compare openers losing CTR within the same placement."),
    CPM: t("노출 단가가 높은 구간으로 지출이 이동했는지 확인하세요.", "Check whether spend moved to more expensive impressions."),
    CPC: t("노출 수를 추가해 클릭 비용을 노출 단가와 클릭률로 나눠 보세요.", "Add impressions to separate CPM and CTR."),
    CVR: google ? t("전환이 줄어든 검색어의 상품 조건을 도착 페이지와 대조하세요.", "Check landing page fit for queries losing conversions.") : t("랜딩 페이지 조회를 추가해 클릭 이후 도착 비율을 확인하세요.", "Add landing views and check arrivals per click."),
    response: t("클릭 열을 포함해 클릭 전후 중 어느 구간에서 차이가 났는지 확인하세요.", "Include clicks to separate pre- and post-click changes."),
    hold: variant ? t("새 광고의 단가가 낮아지지 않았어요. 원본을 유지하고 한 가지 조건만 다시 시험하세요.", "No cost advantage. Keep the control and retest one variable.") : t("지출과 성과 변화를 대조하고 전환 집계가 끝났는지 확인하세요.", "Compare spend and results, then check the attribution window."),
  };
  return actions[key] || actions.hold;
}

function FollowUp({ base, note, SaveWeek, secondary }) {
  const { t } = useLab();
  const [editing, open] = useState(null);
  const [state, set] = useState({});
  usePlanWarning(state.dirtyPlan);
  // An untouched suggestion follows corrections to the execution record. Once
  // edited, keep the draft's original base across close/reopen, even if blank.
  const suggestion = state.weekDraft?.base ?? note;
  const { name, network, segment, adId } = base.week;
  const ctx = {
    t, state,
    recovery: { name, network, base },
    pending: { sampleUpload: false },
    fmt: (v) => reviewMoney(v, base.currency),
    patch: (values) => set((prev) => ({ ...prev, ...values })),
  };
  return editing ? (
    <div className={w.followup}>
      <h3 tabIndex={-1} ref={focusNotice}>{t("다음 점검", "Next check")} · {[name, adId, segment].filter(Boolean).join(" · ")}</h3>
      <SaveWeek key={suggestion} ctx={ctx} defaultNote={suggestion} />
      <button className={s.link} onClick={() => open(false)}>{t("비교 결과로 돌아가기", "Back to results")}</button>
    </div>
  ) : (
    <div className={w.next}>
      <button ref={editing === false ? focusNotice : undefined} className={secondary ? s.outline : s.primary} onClick={() => open(true)}>
        {t("다음 점검 준비", "Plan next check")} <ArrowRight size={16} />
      </button>
      <small>{[adId || name, dates(nextWindow(base.period))].filter(Boolean).join(" · ")}</small>
    </div>
  );
}

function weeklyMetrics({ record, reading, variant, fmt, t, watchLabel }) {
  const { a, b, comparable, signal } = reading;
  const rows = new Map();
  const add = (key, title, render, kind, x = a[key], y = b[key]) => {
    if (!rows.has(key)) rows.set(key, { title, render, kind, x, y });
  };
  const count = (v) => number(v, 2);
  add("cpa", t("건당 비용", "Unit cost"), fmt, "cost");
  if (signal) {
    const cost = ["cpc", "cpm"].includes(signal.key);
    add(signal.key, watchLabel(signal.key, t, record.metric), cost ? fmt : rate, cost ? "cost" : "rate", signal.before, signal.after);
  }
  add("result", record.metric, count, "total");
  if (a.ctr != null || b.ctr != null) add("ctr", t("클릭률", "CTR"), rate, "rate");
  if (variant && (a.hook != null || b.hook != null)) {
    add("hook", t("노출당 3초 조회", "3-second rate"), rate, "rate");
    add("hold", t("3초 대비 ThruPlay", "ThruPlay / 3s"), rate, "rate");
  }
  if (!record.week.clickGoal && (a.perClick != null || b.perClick != null))
    add("perClick", t("클릭 대비 성과", "Results per click"), rate, "rate");
  add("cost", t("지출", "Spend"), fmt, "total");

  const gap = (key, { x, y, kind }) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return "—";
    if (kind === "rate") return signed((y - x) * 100, 2) + t("%p", " pp");
    if (kind === "total" && !comparable) return "—";
    if (key === "result") return signed(y - x, 2);
    return percent(change(x, y));
  };
  return {rows, gap, comparable, variant, t};
}
function MetricTable({rows,gap,variant,t}) {
  return (
    <table className={w.metrics} aria-label={variant ? t("같은 기간 두 광고의 지표", "Same-period ad metrics") : t("최근 두 기간 비교", "Compare reporting periods")}>
      <thead><tr>
        <th scope="col">{t("지표", "Metric")}</th>
        <th scope="col">{variant ? t("원본", "Original") : t("이전", "Prior")}</th>
        <th scope="col">{variant ? t("새 광고", "Variant") : t("이번", "Current")}</th>
        <th scope="col">{t("차이", "Change")}</th>
      </tr></thead>
      <tbody>
        {[...rows].map(([k, row]) => (
          <tr key={k}>
            <th scope="row">{row.title}</th>
            <td>{row.render(row.x)}</td>
            <td>{row.render(row.y)}</td>
            <td>{gap(k, row)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function repairHint(fields,t) {
  if (!fields.length) return "";
  const names = {
    clicks:t("클릭수","Clicks"),link:t("링크 클릭","Link clicks"),impressions:t("노출수","Impressions"),
    plays:t("3초 동영상 조회","3-second video plays"),thru:"ThruPlay",landing:t("랜딩 페이지 조회","Landing page views"),
  };
  const label = fields.map(k=>names[k]).join(" · ");
  return t("관찰 지표가 빠졌어요. ‘" + label + "’ 열을 포함해 같은 기간을 다시 받으세요.",
    "Export the same dates with “" + label + "” to recheck your saved metric.");
}

function BaselineCheck({ result, fmt, metric, t }) {
  const { before, revision, weekday } = result;
  if (revision) {
    const value = row => [
      revision.cost !== before.cost && fmt(row.cost),
      revision.result !== before.result && number(row.result,2) + t("건",""),
    ].filter(Boolean).join(" · ");
    return <div className={w.sensitivity}>
      <b>{t("지난주 수치가 달라요", "Prior totals changed")}{revision.result !== before.result && " · " + metric}</b>
      <span>{t("저장 당시 ", "Saved ")}{value(revision)} → {t("이번 파일 ", "This file ")}{value(before)}</span>
    </div>;
  }
  if (!weekday) return null;
  const dates = missingDates(weekday.dates,t);
  return <div className={w.sensitivity}>
    <b>{t(dates+" 제외 · 6일씩 다시 비교","Six days each without "+dates)}</b>
    <span>{weekday.prices.includes(null)
      ? t("남은 기간의 건당 비용은 비교할 수 없어요.", "Unit costs are unavailable for the remaining days.")
      : t("건당 비용 ", "Unit cost ") + weekday.prices.map(fmt).join(" → ")}</span>
  </div>;
}

export function WeeklyOutcome({ record, result, variant, view, source, retry, titles, watchLabel, SaveWeek }) {
  const { t } = useLab();
  const reading = weeklyReading(record, result, variant);
  const { a, b, delta, stable, decision, comparable } = reading;
  const { lead, factors, window, met } = result;
  const fmt = (v) => reviewMoney(v, record.currency);
  const records = useRecords();
  const history = record.demo ? null : historyFor(records, record, { throughCurrent: true });
  const seen = observation(record, result, variant);
  const [extra, saveExtra] = useState(null);
  const canInspect = canCheckClicks(record,result,variant,view);
  const embedded = useMemo(() => {
    if (!canInspect || view.source.google || !view.source.fields.landing) return null;
    const check = postClickEvidence(record,result,view,null,t);
    return check.error ? null : check;
  },[canInspect,record,result,view,t]);
  const proof = extra && extra.source === source ? extra.proof : embedded;
  const recheck = canInspect && (savedQuery(record.week)
    ? t("지난 검색어의 클릭 대비 전환은 광고 합계로 알 수 없어요. 아래에서 이번 7일의 검색어 CSV를 열어보세요.",
      "Use this week's search terms CSV below to check the saved query separately from the ad totals.")
    : result.before.landing != null && t("이번 7일의 랜딩 페이지 조회를 추가하면 지난주와 비교할 수 있어요.",
      "Add landing views for the new seven days to compare with last week."));
  const repair = repairHint(reading.missingFields,t);
  const revised = decision === "revised";
  const caution = revised || decision === "weekday";
  const message = (!caution && (clickAction(proof,t) || repair || recheck || (history && recommendation(record, history, seen, t)))) || advice(decision, record, variant, result, t);
  const base = nextReviewBase(record, result, variant, proof);
  const wording = !b.cost
    ? t("이번 기간 지출이 없어요", "No spend this period")
    : !b.result
      ? t("지출은 있지만 성과가 0건이에요", "Spend with no results")
      : a.result === 0
        ? t("이번 성과 " + number(b.result, 2) + "건 · 이전 단가 없음", "Now " + number(b.result, 2) + " results · no previous cost")
        : delta == null
          ? t("단가 비교 보류", "Unit cost unavailable")
          : stable
            ? t("건당 비용이 거의 같아요", "Unit cost held steady")
            : t("건당 비용이 " + number(Math.abs(delta), 2) + "% " + (delta < 0 ? "낮아졌어요" : "높아졌어요"), "Unit cost " + percent(delta));
  const metrics=weeklyMetrics({ record, reading, variant, fmt, t, watchLabel });
  const mode = variant
    ? t("같은 주에 원본과 새 광고 대조", "Same week · original vs variant") + (record.week.segment ? " · " + record.week.segment : "")
    : revised ? t("이번 파일의 두 주 비교", "Both weeks from this file")
    : comparable ? t("원본 전주 대비", "Original vs prior week") : t("원본 이전 기간 대비", "Original vs prior period");
  const goal = !variant && !caution && met != null ? (met ? t("목표 달성 · ", "Target met · ") : t("목표 미달 · ", "Target missed · ")) : "";
  return (
    <div className={w.outcome}>
      <div className={w.finding}>
        <div role="status" aria-atomic="true">
          <h3><span>{mode}</span>{goal}{wording}</h3>
          <p className={w.period}>
            {variant
              ? [dates(window), record.week.adId + " / " + variant.adId].join(" · ")
              : dates(record.period) + " → " + dates(window)}
          </p>
          {goal && <small>{t("목표 단가 ", "Target ")}{fmt(record.week.target)}</small>}
          {!variant && <BaselineCheck result={result} fmt={fmt} metric={record.metric} t={t} />}
          {!caution && comparable && a.cost > 0 && a.cost === b.cost && b.result !== a.result && (
            <div className={w.bridge}>
              {t("같은 지출로 " + record.metric + " " + signed(b.result - a.result, 2) + "건",
                record.metric + " " + signed(b.result - a.result, 2) + " at equal spend")}
              {!record.week.clickGoal && a.perClick != null && b.perClick != null && a.perClick !== b.perClick &&
                t(" · 클릭 대비 성과 ", " · Results per click ") + rate(a.perClick) + " → " + rate(b.perClick)}
            </div>
          )}
          {repair && (proof || caution) && <small>{repair}</small>}
        </div>
        <MetricPlot {...metrics}/>
        <div>
          {(!proof || caution) && <p className={w.recommend}><b>{t("다음 행동", "Next step")}</b>{" "}{message}</p>}
          {(proof || repair) && ["sparse","fragile","unavailable","noSpend","volume"].includes(decision) &&
            <small>{advice(decision, record, variant, result, t)}</small>}
        </div>
        {(repair || revised) && retry}
        <small>{variant
          ? t("노출 배분·타깃과 전환 지연이 달라질 수 있어요. 소재 효과는 미확인이에요.", "Delivery, audiences and reporting lag may differ. This is not a causal test.")
          : t("저장한 대상의 변화예요. 실제 수정 여부와 효과는 이 파일만으로 알 수 없어요.", "Change for the saved item. This file cannot verify execution or causality.")}</small>
        {history && <>
          <AttemptEditor row={record} seen={seen} save={saveAttempt}
            item={history.items.find(i=>i.row.id===record.id)} />
          <AttemptLink history={history} row={record} seen={seen} />
        </>}
      </div>
      <div className={w.values}>
        <MetricTable {...metrics} />
        {canInspect && <PostClickCheck record={record} result={result} view={view} proof={proof} automatic={!!embedded} source={source} caution={caution}
          apply={value=>saveExtra({source,proof:value})}/>}
        {!comparable && (
          <small>{t("기준은 " + (dayDiff(record.period.start, record.period.end) + 1) + "일 합계, 이번은 7일이에요. 단가와 비율만 비교하세요.", "Different lengths. Compare unit costs and rates only.")}</small>
        )}
        {!repair && reading.signal && reading.signal.after == null && (
          <small>{t("— 표시는 관찰 지표를 계산할 수 없다는 뜻이에요.", "A dash means the metric was unavailable.")}</small>
        )}
      </div>
      {base && <FollowUp base={base} note={repair && !proof ? "" : message} SaveWeek={SaveWeek} secondary={!!((repair || revised) && retry)} />}
      {!variant && lead && !stable && (
        <div className={w.factors}>
          <b>{t("단가 차이를 가장 많이 설명하는 지표는 " + titles[lead.id] + "입니다.", titles[lead.id] + " explains the largest part of the difference.")}</b>
          {factors.map((f) => {
            const show = ["CPM", "CPC"].includes(f.id) ? fmt : rate;
            return <div key={f.id}><span>{titles[f.id]}</span><span>{show(f.first)} → {show(f.second)} ({percent(f.delta)})</span></div>;
          })}
        </div>
      )}
    </div>
  );
}
