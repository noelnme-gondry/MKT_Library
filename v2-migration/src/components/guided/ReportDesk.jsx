"use client";
import VisualExplorer from "./VisualExplorer";
import { ArrowLeft, ArrowRight, ChartNoAxesColumn } from "lucide-react";
import { practiceWeek } from "@/lib/messageExamples";
import { scopedGroup, snapshotWeek, matchWeek } from "@/lib/weeklyLoop";
import MessageReview from "./MessageReview";
import { jump } from "./labState";
import { number, percent, signed } from "./context";
import { SaveWeek, WeeklyComparison } from "./WeekCheck";
import { ActionPath } from "./ActionPath";
import { MonitorEntry } from "./MonitorEntry";
import m from "./MessageReview.module.css";
import s from "./Learning.module.css";

function PracticeOutcome({ ctx }) {
  const { view, g, t, state } = ctx,
    source = view.source;
  const rows = practiceWeek(source.google, t);
  const group = scopedGroup(view, g, state.reviewSegment);
  const rec = snapshotWeek(view, group, "", "", "", true, null, null, state.videoSignal || "ctr");
  const result =
    rec && matchWeek(rec, { source: { ...source, start: rows[0].date, end: rows.at(-1).date }, historyRows: rows });
  return (
    <div className={m.stack}>
      <p>
        {t(
          "11월 16~22일 가상 실습 · 입력한 문구의 효과를 예측한 값이 아니에요.",
          "Simulated Nov 16–22 data. These values do not predict the effect of your draft.",
        )}
      </p>
      {result?.variants?.length ? (
        <WeeklyComparison record={rec} result={result} titles={ctx.names} />
      ) : (
        <p role="alert">
          {t("예시와 비교할 대상이 일치하지 않아요.", "The selected scope does not match the practice data.")}
        </p>
      )}
    </div>
  );
}
export function ScopeComparison({ctx}) {
  const { view, g, t } = ctx;
  if (view.source.groupBy !== "creative" || (view.source.google && view.source.level !== "ad") || !view.pair || !g.pair ||
      view.groups.length < 2 || view.groups.some(row=>row.partial)) return null;
  const scopes = [
    [t("전체 광고", "All ads"),view.pair],
    [t("선택 광고", "Selected ad"),g.pair],
  ];
  if (scopes.some(([,p])=>![p.a.result,p.b.result].every(Number.isFinite))) return null;
  return <table className={m.scopes} aria-label={t("범위별 주간 성과","Weekly results by scope")}>
    <thead><tr>
      <th scope="col">{view.source.label}</th>
      <th scope="col">{t("직전 7일 → 최근 7일","Prior → latest 7 days")}</th>
      <th scope="col">{t("증감","Change")}</th>
    </tr></thead>
    <tbody>{scopes.map(([label,{a,b}])=><tr key={label}>
      <th scope="row">{label}</th>
      <td>{number(a.result,2)} → {number(b.result,2)}</td>
      <td>{signed(b.result-a.result,2)}</td>
    </tr>)}</tbody>
  </table>;
}

export default function ReportDesk({ ctx, mode, title, chooser, warning, practiceUpload, children }) {
  const { t, state, patch, g, view, fmt, pending } = ctx;
  const r = view.source;
  const direct = r.level === "term";
  const first = direct ? "query" : "read";
  const panel = state.panel || first;
  const move = (next, extra = {}) => {
    patch({ panel: next, ...extra });
    jump("[data-review-heading]");
  };
  const current = { ...ctx, panel, move };
  const term = direct ? g.name : state.query?.terms?.[state.pick || 0]?.term;
  const back =
    panel === "write" && mode === "query"
      ? "query"
      : panel === "save" && state.brief
        ? "write"
        : panel === "evidence"
          ? state.from || first
          : first;
  const focus = panel === first;
  const selected = panel === "query" && !direct;
  const names = t(
    {
      read: "광고 진단",
      query: "검색어 비교",
      write: mode === "film" ? "소재 시험안" : "제목 시험안",
      save: "성과 확인",
      evidence: "단가 분석",
    },
    { read: "Ad diagnosis", query: "Search terms", write: "Test draft", save: "Review", evidence: "Costs" },
  );
  const headline =
    panel === "write"
      ? mode === "film"
        ? t("어떤 장면을 바꿔볼까요?", "Plan the new scene")
        : term
      : panel === "save"
        ? pending.sampleUpload
          ? t("다음 주 예시 결과", "Next week’s example")
          : t("다음 주에 확인할 기준", "Your next comparison")
        : panel === "evidence"
          ? t("단가가 왜 달라졌을까?", "What moved costs?")
          : selected
            ? t("클릭이 줄어든 검색어 찾기", "Which queries lost clicks?")
            : title;
  return (
    <div className={m.desk} data-diagnosis="focus">
      <header className={m.top}>
        {focus ? (
          <span>
            {r.google ? "Google Ads" : "Meta Ads"} · {names[panel]}
          </span>
        ) : (
          <button className={s.link} onClick={() => move(back)}>
            <ArrowLeft size={16} /> {names[back]}
          </button>
        )}
        {focus ? (
          chooser
        ) : (
          <span>
            {g.name} · {names[panel]}
          </span>
        )}
      </header>
      <h2 tabIndex={-1} data-review-heading="">
        {headline}
      </h2>
      {focus && (
        <>
          <VisualExplorer ctx={current}/>
          <ScopeComparison ctx={ctx}/>
          <div className={m.headline}>
            {[
              [t("지출", "Spend"), fmt(g.b.cost)],
              [r.label, number(g.b.result, 2)],
              [r.isLink ? t("클릭당 비용", "CPC") : t("건당 비용", "Unit cost"), fmt(g.b.cpa)],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className={m.meta}>
            <span>
              {view.pair
                ? t("최근 7일 · 직전 7일 대비 단가 ", "Latest week · unit cost vs prior ") +
                  (g.partial ? "—" : percent(g.delta))
                : t("기간 합계 · 최근 하락 여부 미확인", "Totals only · no trend")}
            </span>
            <span>
              {r.isLink
                ? t("클릭 기준 · 구매 성과 미확인", "Clicks only · sales unknown")
                : r.google
                  ? t("전환은 소수로 집계될 수 있어요", "Conversion credit may be fractional")
                  : t("집계 차이 · 원인 미확인", "Observed change only")}
            </span>
          </div>
          {warning}
        </>
      )}
      {panel === "save" && pending.sampleUpload ? (
        <PracticeOutcome ctx={current} />
      ) : panel === "save" ? (
        <SaveWeek
          ctx={current}
          watch={state.videoSignal || ctx.plan.watch}
          defaultNote={state.brief || ctx.advice.test}
        />
      ) : panel === "evidence" ? (
        <ActionPath ctx={current} detailsOnly>
          {children}
        </ActionPath>
      ) : (
        <div tabIndex={-1} data-plot-next="" style={{scrollMarginTop:90}}>
          <MessageReview ctx={current} mode={mode} />
        </div>
      )}
      <div className={m.footer}>
        {panel !== "evidence" && panel !== "save" && (
          <button className={s.link} onClick={() => move("evidence", { from: panel })}>
            <ChartNoAxesColumn size={16} />
            {t("광고 단가 분해와 다른 광고 대조", "Break down costs and compare ads")}
          </button>
        )}
        {panel !== "save" && !pending.sampleUpload && r.currency && r.end && !g.partial && focus && (
          <button className={s.link} onClick={() => move("save")}>
            {t("지금 기준 저장", "Save current baseline")}
          </button>
        )}
        {practiceUpload}
        {focus && !r.google && r.ready && !r.fields.plays && (
          <>
            <MonitorEntry view={view} />
            <MonitorEntry />
          </>
        )}
        <button
          className={s.link}
          onClick={() => {
            patch({ library: true, openCase: false });
            jump();
          }}
        >
          {t("전체 분석 도구", "All analyses")}
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
