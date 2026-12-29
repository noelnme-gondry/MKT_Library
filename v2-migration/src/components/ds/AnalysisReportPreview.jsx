"use client";

import { useState } from "react";
import { renderAnalysisBrief } from "@/lib/analysis-export/reviewBrief";
import { trackProductEvent } from "@/lib/analytics";
import ModalDialog from "./ModalDialog";
import { reviewScopeRows } from "@/lib/reviewEvidence";
import { isDemoData } from "@/lib/dataOrigin";
import { formatExperimentP } from "@/lib/experimentReadout";

// Use the same per-arm output as the workbook. Names stay in the local report,
// outside the shared headline, analytics and project summary.
function ExperimentArms({ tables, en }) {
  const rows = tables?.find(table => table.name === "AB_ARM_OUTPUT")?.rows;
  if (!rows || rows.length < 4) return null;
  const [header, ...arms] = rows;
  const column = key => header.indexOf(key);
  const rate = column("conversion_rate_engine");
  const gap = column("absolute_difference_pp");
  const p = column("holm_p_engine");
  if (Math.min(rate, gap, p) < 0) return null;
  return <section>
    <h3>{en ? "Observed rates by arm" : "그룹별 관측 전환율"}</h3>
    <p>{en ? "The combined rate can hide opposite directions. Check each difference against Control and its Holm-adjusted p-value." : "합산하면 서로 반대인 변화가 가려질 수 있어요. 대조군과의 차이와 Holm 보정 p값을 함께 확인하세요."}</p>
    <dl className="analysis-report-preview__metrics">
      {arms.map(row => <div key={row[column("arm")]}>
        <dt style={{ overflowWrap: "anywhere" }}>{row[column("arm")]}</dt>
        <dd><strong>{(row[rate] * 100).toFixed(2)}%</strong>
          <p>{row[column("is_control")] ? (en ? "Control" : "대조군") : <>
            {row[gap] > 0 ? "+" : ""}{row[gap].toFixed(2)}{en ? " pp" : "%p"} · Holm {formatExperimentP(row[p], true)}
          </>}</p>
        </dd>
      </div>)}
    </dl>
  </section>;
}

// Render the same payload used by Word/XLSX. Never send it to analytics/storage.
// React text nodes escape user-provided names and conclusions.
export default function AnalysisReportPreview({ payload, locale = "ko", onClose, returnFocusRef, onExport }) {
  const en = locale === "en";
  const summary = payload.summary;
  const recordOnly = payload.source.importSource === "project_records";
  const [copyState, setCopyState] = useState("");
  const copyBrief = async () => {
    try { await navigator.clipboard.writeText(renderAnalysisBrief(payload)); setCopyState(en ? "Brief copied." : "검토 브리프를 복사했습니다."); trackProductEvent("report_brief_copied", { tool_id: payload.toolId, locale, source: "report_preview" }); }
    catch { setCopyState(en ? "Could not copy. Check clipboard permission and retry." : "복사하지 못했습니다. 클립보드 권한을 확인하고 다시 시도해 주세요."); }
  };
  return <ModalDialog open scrollFocusedControl onClose={onClose} returnFocusRef={returnFocusRef} ariaLabel={en ? "Your report preview" : "내 보고서 미리보기"} overlayClassName="review-save-overlay" panelClassName="analysis-report-preview">
    <header><div><span>{en ? "Report summary" : "보고서 요약"}</span><h2>{payload.toolTitle}</h2></div><button className="btn" onClick={onClose}>{en ? "Close" : "닫기"}</button></header>
    {isDemoData(payload.source) && <p>{en ? "Sample data — this is not your business performance." : "샘플 데이터로 만든 결과입니다. 실제 운영 성과가 아닙니다."}</p>}
    <p className="analysis-report-preview__note">{en ? "From your current analysis. This preview includes the summary and limitations; full tables, charts and workbook formulas are in the paid downloads. Your data stays in this browser." : "현재 분석 결과로 만든 미리보기입니다. 결론과 한계를 먼저 확인하세요. 전체 표·차트·워크북 수식은 구매 후 다운로드에 포함되며, 데이터는 이 브라우저에만 남습니다."}</p>
    <section><h3>{en ? "Conclusion" : "핵심 결론"}</h3><p className="analysis-report-preview__headline">{summary.headline}</p></section>
    {payload.toolId === "5-4" && <ExperimentArms tables={payload.calculationTables} en={en} />}
    {summary.stats.length > 0 && <dl className="analysis-report-preview__metrics">{summary.stats.map((stat, index) => <div key={index}><dt>{stat.label}</dt><dd><strong>{stat.value}</strong>{stat.detail && <p>{stat.detail}</p>}</dd></div>)}</dl>}
    <section><h3>{en ? "Scope" : "분석 범위"}</h3><dl className="analysis-report-preview__scope">
      {reviewScopeRows(payload.scope, locale).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      {!recordOnly && <div><dt>{en ? "Source rows" : "원본 행"}</dt><dd>{payload.source.rows.length.toLocaleString()}</dd></div>}
    </dl>{!recordOnly && <p>{en ? "Source rows are not the number of observations used by every calculation." : "원본 행 수는 각 계산에 사용된 분석 표본 수와 다를 수 있습니다."}</p>}</section>
    {summary.points.length > 0 && <section><h3>{en ? "Evidence and next steps" : "근거와 다음 행동"}</h3>{summary.points.map((point, index) => <div key={index}><p><strong>{point.label}</strong> {point.text}</p>{point.detail && <p>{point.detail}</p>}</div>)}</section>}
    {payload.review?.decisions.length > 0 && <section><h3>{en ? "Decision review and follow-up" : "결정 검토와 후속 행동"}</h3><p>{en ? "Historical saved records; these are not a new causal assessment." : "저장된 과거 기록이며, 이번 분석의 인과효과 판정을 뜻하지 않습니다."}</p>{payload.review.decisions.map((decision, index) => <article key={index}><h4>{decision.action}</h4><dl>{decision.fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></article>)}{payload.review.total > payload.review.decisions.length && <p>{en ? `Latest ${payload.review.decisions.length} of ${payload.review.total} decisions shown.` : `전체 ${payload.review.total}건 중 최근 ${payload.review.decisions.length}건을 담았습니다.`}</p>}</section>}
    <button className="btn" onClick={copyBrief}>{en ? "Copy review brief" : "검토 브리프 복사"}</button>{copyState && <p role="status">{copyState}</p>}
    {onExport && <section className="analysis-report-preview__next"><h3>{en ? "Bring this analysis to your next meeting" : "이 분석을 다음 회의 자료로 남기세요"}</h3><p>{en ? "Word brings the conclusion, evidence and next actions together. Excel includes detailed evidence for review. Downloads require a purchased Pro pass." : "Word에는 결론·근거·다음 행동을, Excel에는 검토할 상세 근거를 담습니다. 다운로드에는 구매한 Pro 이용권이 필요합니다."}</p><button type="button" className="btn primary" onClick={() => onExport("docx")}>{en ? "Download Word report · Pro" : "Word 보고서 다운로드 · Pro"}</button><button type="button" className="btn" onClick={() => onExport("xlsx")}>{en ? "Download Excel workbook · Pro" : "Excel 워크북 다운로드 · Pro"}</button></section>}
    <section><h3>{en ? "Method and limitations" : "분석 방법과 해석 한계"}</h3><p>{payload.method.name}</p>
      {[...payload.method.assumptions, ...payload.method.limitations].map((text, index) => <p key={index}>{text}</p>)}
      {!recordOnly && <p>{payload.calculationMode === "exact_after_preprocessing" ? (en ? "Workbook formulas recalculate prepared inputs. Editing raw rows does not rerun preprocessing." : "워크북 수식은 전처리된 입력부터 다시 계산합니다. 원본 수정만으로 전처리가 다시 실행되지는 않습니다.") : (en ? "Model estimates are browser-engine outputs. Refit the model on the website after changing data." : "통계 모델 추정치는 브라우저 엔진 산출물입니다. 데이터를 바꾸면 사이트에서 모델을 다시 추정해야 합니다.")}</p>}
    </section>
  </ModalDialog>;
}
