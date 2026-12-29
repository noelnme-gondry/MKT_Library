"use client";

import { requirePaidExport } from "@/lib/subscription/paidExport";
import { buildCollectedReviewExport } from "@/lib/analysis-export/collectedReviewExport";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { computeAnalyzeSig, useAppStore } from "@/store/useDataStore";
import { REPORT_SUPPORTED_TOOL_IDS, reportPeriodIssue, reportPeriodText, reportPeriodTitle, reportTextStatus, serializeReportDraft } from "@/lib/reports/reportSchema";
import { reportInputLabel, withReportInputStatus } from "@/lib/reports/reportInput";
import { watchReportReturn } from "@/lib/reports/reportReturn";
import { reviewScopeRows } from "@/lib/reviewEvidence";
import { hasEnVersion, idToPath } from "@/lib/routeMap";
import { downloadFile } from "@/utils/download";
import { downloadXlsx } from "@/utils/download";
import { createWeeklyReportWorkbook } from "@/lib/reports/reportWorkbook";
import ReportBlockEvidence from "@/components/weekly-review/ReportBlockEvidence";
import NewsletterSignup from "@/components/seo/NewsletterSignup";
import { runGatedDownload } from "@/lib/subscription/downloadTelemetry";

const COPY = {
  ko: {
    eyebrow: "WEEKLY REPORT",
    title: "분석 결론을 한 장의 주간 보고서로",
    deck: "각 도구의 결과 카드에서 선택한 결론만 모읍니다. 원본 CSV 행은 보고서에 포함되지 않습니다.",
    reportTitle: "보고서 제목",
    remaining: (limit, left) => `최대 ${limit}자 · ${left}자 남음`,
    excess: (limit, count) => `최대 ${limit}자 · ${count}자 줄여 주세요.`,
    cellOverflow: limit => `최대 ${limit}자 · 파일에 담기에는 너무 깁니다. 내용을 줄여 주세요.`,
    fixNote: "내보내려면 공유 메모를 줄여 주세요",
    defaultTitle: "주간 성과 보고서",
    start: "시작일",
    end: "종료일",
    missingStart: "시작일을 입력하거나 종료일을 지워 주세요.",
    missingEnd: "종료일을 입력하거나 시작일을 지워 주세요.",
    reversed: "종료일은 시작일과 같거나 늦어야 합니다.",
    invalidDate: "시작일과 종료일에 유효한 날짜를 입력해 주세요.",
    wordError: "Word 문서를 만들지 못했습니다. 잠시 후 다시 시도하거나 XLSX·PDF를 이용해 주세요.",
    moved: (name, position, total) => `${name} 이동. ${total}개 중 ${position}번째입니다.`,
    removed: (name, total) => `${name} 제거. 남은 결론 ${total}개입니다.`,
    note: "공유 메모",
    clearNote: "메모 비우기",
    noteCleared: "공유 메모를 비웠습니다.",
    draftHint: "결론을 추가하면 이 메모와 위에서 정한 보고 기간도 함께 출력됩니다.",
    empty: "아직 담은 결론이 없습니다. 분석 결과에서 ‘보고서에 추가’를 누르세요.",
    tools: "운영 대시보드 열기",
    find: "다른 분석 찾기",
    reopen: "분석으로 돌아가기",
    seeCurrent: "현재 입력의 결론 보기",
    refresh: "새 결론에서 ‘보고서에 추가’를 누르면 이전 결과와 함께 볼 수 있어요.",
    refreshBoard: "대시보드에서 새 결과를 보고서에 추가하세요.",
    up: "위로",
    down: "아래로",
    remove: "제거",
    markdown: "Word 받기",
    workbook: "XLSX 받기",
    workbookError: "XLSX를 만들지 못했습니다. 잠시 후 다시 시도하거나 Word·PDF를 이용해 주세요.",
    print: "인쇄 / PDF",
    privacy: "결론과 메모는 이 탭의 현재 프로젝트에만 임시로 남습니다. 새로고침하거나 탭을 닫거나 프로젝트를 바꾸면 사라집니다.",
    mixedPeriods: "수집한 결과의 분석 기간이 서로 다릅니다. 공유 전 각 결론의 기간을 확인하세요.",
    analysisPeriod: "분석 기간",
  },
  en: {
    eyebrow: "WEEKLY REPORT",
    title: "Turn analysis conclusions into one weekly report",
    deck: "Collect only the conclusions selected from result cards. Source CSV rows are never included.",
    reportTitle: "Report title",
    remaining: (limit, left) => `Limit ${limit} · ${left} ${left === 1 ? "character" : "characters"} left`,
    excess: (limit, count) => `Limit ${limit} · Remove ${count} ${count === 1 ? "character" : "characters"}.`,
    cellOverflow: limit => `Limit ${limit} · Too long for the file. Shorten this text.`,
    fixNote: "Shorten the sharing note to export",
    defaultTitle: "Weekly performance report",
    start: "Start date",
    end: "End date",
    missingStart: "Enter a start date or clear the end date.",
    missingEnd: "Enter an end date or clear the start date.",
    reversed: "The end date must be on or after the start date.",
    invalidDate: "Enter valid start and end dates.",
    wordError: "Could not create the Word document. Try again or use XLSX or PDF.",
    moved: (name, position, total) => `Moved ${name} to position ${position} of ${total}.`,
    removed: (name, total) => `Removed ${name}. ${total} remaining.`,
    note: "Sharing note",
    clearNote: "Clear note",
    noteCleared: "Sharing note cleared.",
    draftHint: "When you add a conclusion, the report will include this note and the reporting period above.",
    empty: "No conclusions yet. Choose “Add to report” on an analysis result.",
    tools: "Open dashboard",
    find: "Find other analyses",
    reopen: "Return to analysis",
    seeCurrent: "View current conclusion",
    refresh: "Use “Add to report” on the new conclusion to keep both results.",
    refreshBoard: "Add the updated results from the dashboard.",
    up: "Move up",
    down: "Move down",
    remove: "Remove",
    markdown: "Download Word",
    workbook: "Download XLSX",
    workbookError: "We could not create the XLSX file. Try again, or use Word or PDF instead.",
    print: "Print / PDF",
    privacy: "Conclusions and notes stay in this tab for the current project only. Reloading, closing the tab or switching projects clears the draft.",
    mixedPeriods: "Collected results use different analysis periods. Check each conclusion’s period before sharing.",
    analysisPeriod: "Analysis period",
  },
};

function TextCount({ id, status, t }) {
  const { limit, remaining, invalid, cellOverflow } = status;
  const message = cellOverflow ? t.cellOverflow(limit) : invalid ? t.excess(limit, -remaining) : t.remaining(limit, remaining);
  return <span className="weekly-report-page__count" id={id} data-error={invalid}
    aria-live={invalid || remaining <= 10 ? "polite" : "off"} aria-atomic="true">{message}</span>;
}

function reportPeriodKey(block) {
  const start = block?.scope?.dateStart;
  const end = block?.scope?.dateEnd;
  return start && end ? `${start}~${end}` : null;
}

function filterDescription(block, locale) {
  const { countries, channels, platform } = block.scope || {};
  return reviewScopeRows({ countries, channels, platform }, locale).map(pair => pair.join(" ")).join(" · ");
}

// Keep the same identifying fact on the article, its commands and the
// announcement. A position alone points to a different result after a move.
function reportNames(blocks, locale) {
  const names = blocks.map(block => {
    const target = block.stats.find(stat => stat.targetValue);
    const stat = target || block.stats[0];
    const metric = stat ? [stat.label, stat.targetValue || stat.displayValue].join(" ") : block.headline;
    return [block.toolTitle, metric, reportInputLabel(block, locale)].filter(Boolean).join(" · ");
  });
  return blocks.map((block, index) => {
    const name = names[index];
    const peers = blocks.filter((other, i) => i !== index && names[i] === name);
    if (!peers.length) return name;
    const period = reportPeriodKey(block);
    const withDates = period && peers.some(other => reportPeriodKey(other) !== period);
    const matching = peers.filter(other => reportPeriodKey(other) === period);
    const filters = filterDescription(block, locale);
    const withFilters = matching.some(other => filterDescription(other, locale) !== filters);
    const extra = !withFilters && matching.length && block.stats.find(stat => !stat.targetValue &&
      matching.some(other => !other.stats.some(item => item.label === stat.label && item.displayValue === stat.displayValue)));
    return [name, withDates && period.replace("~", " ~ "), withFilters && filters,
      extra && [extra.label, extra.displayValue].join(" ")].filter(Boolean).join(" · ");
  });
}

function ReportFilters({ block, locale }) {
  const filters = filterDescription(block, locale);
  return filters ? <span>{filters}</span> : null;
}

function ReportRefresh({ block, blocks, locale, t }) {
  if (block.inputStatus === "current" || !REPORT_SUPPORTED_TOOL_IDS.has(block.toolId)) return null;
  const current = block.blockKind === "summary" ? blocks.findIndex(item =>
    item.toolId === block.toolId && item.dataGroup === block.dataGroup &&
    item.blockKind === block.blockKind && item.inputStatus === "current") : -1;
  const openCurrent = () => {
    const target = document.getElementById("weekly-conclusion-" + current);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  };
  return (
    <div className="weekly-report-page__refresh no-print">
      {current >= 0 ? <button type="button" className="btn ghost" onClick={openCurrent}>
        {t.seeCurrent}<span className="sr-only"> · {block.toolTitle}</span>
      </button> : <>
        <Link className="btn ghost" href={(locale === "en" && hasEnVersion(block.toolId) ? "/en" : "") + idToPath(block.toolId)}>
          {t.reopen}<span className="sr-only"> · {block.toolTitle}</span>
        </Link>
        <span>{block.blockKind === "board" ? t.refreshBoard : t.refresh}</span>
      </>}
    </div>
  );
}

export default function WeeklyReport({ locale = "ko" }) {
  useLayoutEffect(() => watchReportReturn(locale), [locale]);
  const t = COPY[locale] || COPY.ko;
  const draft = useAppStore((state) => state.reportDraft);
  const csvData = useAppStore((state) => state.csvData);
  const csvGroups = useAppStore((state) => state.csvGroups);
  const setReportMeta = useAppStore((state) => state.setReportMeta);
  const setReportNote = useAppStore((state) => state.setReportNote);
  const removeReportBlock = useAppStore((state) => state.removeReportBlock);
  const moveReportBlock = useAppStore((state) => state.moveReportBlock);
  const blocks = draft.blocks.map(block => {
    const input = block.dataGroup ? csvGroups[block.dataGroup] : csvData;
    return withReportInputStatus(block, input, computeAnalyzeSig(input));
  });
  const [isWorkbookExporting, setIsWorkbookExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [badDates, setBadDates] = useState({});
  const periodIssue = badDates.start || badDates.end ? "invalidDate" : reportPeriodIssue(draft.period);
  const note = draft.notes?.[0]?.text || "";
  const titleStatus = reportTextStatus("title", draft.title);
  const noteStatus = reportTextStatus("note", note);
  const cannotExport = !blocks.length || Boolean(periodIssue) || titleStatus.invalid || noteStatus.invalid;
  const dateField = (key) => {
    const invalid = periodIssue && periodIssue !== (key === "start" ? "missingEnd" : "missingStart");
    return (
      <label>
        <span>{t[key]}</span>
        <input type="date" value={draft.period?.[key] || ""}
          min={key === "end" ? draft.period?.start || undefined : undefined}
          max={key === "start" ? draft.period?.end || undefined : undefined}
          aria-invalid={invalid ? true : undefined} aria-describedby={invalid ? "weekly-period-error" : undefined}
          onInput={event => setBadDates({ ...badDates, [key]: event.currentTarget.validity.badInput })}
          onChange={event => {
            setExportError("");
            setReportMeta({ period: { ...draft.period, [key]: event.target.value } });
          }}
        />
      </label>
    );
  };
  const [announcement, setAnnouncement] = useState("");
  const pendingFocus = useRef(null);
  const emptyLink = useRef(null);
  const noteField = useRef(null);
  const focusNote = () => {
    noteField.current?.focus({ preventScroll: true });
    noteField.current?.scrollIntoView?.({ block: "center", behavior: "instant" });
  };
  const clearNote = () => {
    setExportError("");
    setReportNote("");
    noteField.current?.focus();
    setAnnouncement(t.noteCleared);
  };
  const blockNames = reportNames(blocks, locale);
  const reorder = (block, index, direction) => {
    const next = index + direction;
    pendingFocus.current = { index: next, action: direction > 0 ? "down" : "up" };
    moveReportBlock(block.id, direction);
    setAnnouncement(t.moved(blockNames[index], next + 1, blocks.length));
  };
  const remove = (block, index) => {
    pendingFocus.current = { index: Math.min(index, blocks.length - 2) };
    removeReportBlock(block.id);
    setAnnouncement(t.removed(blockNames[index], blocks.length - 1));
  };
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const entry = document.getElementById("weekly-conclusion-" + pending.index);
    const action = pending.action && (entry?.querySelector(`[data-order="${pending.action}"]:enabled`) || entry?.querySelector("[data-order]:enabled"));
    const target = action || entry || emptyLink.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: target === entry ? "start" : "center", behavior: "instant" });
  }, [draft.blocks]);
  const title = draft.title || t.defaultTitle;
  const hasMixedPeriods = new Set(draft.blocks.map(reportPeriodKey).filter(Boolean)).size > 1;
  const download = async () => {
    if (cannotExport) return;
    setExportError("");
    try {
      const safe = serializeReportDraft({ ...draft, title, blocks });
      await runGatedDownload({ locale, format: "docx", source: "weekly_report", run: async () => {
        const state = useAppStore.getState();
        const payload = buildCollectedReviewExport(safe, { locale, projectName: state.projects?.find(project => project.id === state.activeProjectId)?.name || "", reviewRecords: state.decisionRecords });
        const { createAnalysisDocument } = await import("@/lib/analysis-export/analysisDocument");
        downloadFile(await createAnalysisDocument(payload), "weekly-performance-report.docx");
      } });
    } catch { setExportError(t.wordError); }
  };
  const downloadWorkbook = async () => {
    if (cannotExport || isWorkbookExporting) return;
    setExportError("");
    setIsWorkbookExporting(true);
    try {
      const safe = serializeReportDraft({ ...draft, title, blocks });
      await runGatedDownload({ locale, format: "xlsx", source: "weekly_report", run: async () => {
        const bytes = await createWeeklyReportWorkbook(safe, locale);
        downloadXlsx(bytes, locale === "en" ? "weekly-performance-report" : "주간-성과-보고서");
      } });
    } catch {
      setExportError(t.workbookError);
    } finally {
      setIsWorkbookExporting(false);
    }
  };

  return (
    <main id="main-content" tabIndex="-1" className="page-inner weekly-review-page weekly-report-page">
      <header className="weekly-review-page__head">
        <h1>{t.title}</h1>
        <p>{t.deck}</p>
        <p className="weekly-review-page__privacy no-print" id="weekly-draft-privacy">{t.privacy}</p>
      </header>
      <section className="weekly-review-page__toolbar no-print" aria-label={t.title}>
        <div className="weekly-report-page__title-field">
          <label htmlFor="weekly-title">{t.reportTitle}</label>
          <TextCount id="weekly-title-count" status={titleStatus} t={t} />
          <input id="weekly-title" value={draft.title} placeholder={t.defaultTitle}
            aria-describedby="weekly-title-count" aria-invalid={titleStatus.invalid || undefined}
            onChange={event => { setExportError(""); setReportMeta({ title: event.target.value }); }} />
        </div>
        <fieldset className="weekly-report-page__period-fieldset">
          <legend>{reportPeriodTitle(locale)}</legend>
          {dateField("start")}
          {dateField("end")}
          {periodIssue && <p id="weekly-period-error" role="alert">{t[periodIssue]}</p>}
        </fieldset>
        <button className="btn primary" type="button" disabled={cannotExport} onClick={download}>{t.markdown}</button>
        <button className="btn ghost" type="button" disabled={cannotExport || isWorkbookExporting} onClick={downloadWorkbook}>{isWorkbookExporting ? "XLSX…" : t.workbook}</button>
        <button className="btn ghost" type="button" disabled={cannotExport} onClick={() => !cannotExport && requirePaidExport({ locale }) && window.print()}>{t.print}</button>
      </section>
      {noteStatus.invalid && <button type="button" className="weekly-report-page__fix-note btn ghost no-print"
        aria-controls="weekly-sharing-note" onClick={focusNote}>{t.fixNote}</button>}
      {exportError && <p className="weekly-report-page__export-error no-print" role="alert">{exportError}</p>}
      <div className="weekly-report-page__announcement sr-only no-print" aria-live="polite" aria-atomic="true">{announcement}</div>
      {!draft.blocks.length ? (
        <div className="weekly-review-page__empty">
          <p>{t.empty}</p>
          <div className="weekly-review-page__empty-actions">
            <Link ref={emptyLink} className="btn ghost" href={locale === "en" ? "/en/dashboard" : "/dashboard"}>{t.tools}</Link>
            <Link className="btn ghost" href={locale === "en" ? "/en/start" : "/start"}>{t.find}</Link>
          </div>
        </div>
      ) : (
        <section className="weekly-review-page__ledger" aria-label={title}>
          <div className="print-only weekly-report-page__print-title">{title}</div>
          <p className="print-only">{reportPeriodTitle(locale)} · {periodIssue ? t[periodIssue] : reportPeriodText(draft.period, locale)}</p>
          {hasMixedPeriods && <p className="weekly-report-page__period-warning" role="status">{t.mixedPeriods}</p>}
          {blocks.map((block, index) => (
            <article className="weekly-review-record" key={block.id} id={"weekly-conclusion-" + index}
              tabIndex={-1} aria-label={blockNames[index]} aria-describedby={"weekly-headline-" + index}>
              <div className="weekly-review-record__top">
                <span>{block.toolTitle}{reportPeriodKey(block) && <> · {t.analysisPeriod} {reportPeriodKey(block).replace("~", " ~ ")}</>}</span>
                <ReportFilters block={block} locale={locale} />
              </div>
              <p id={"weekly-source-" + index} className="weekly-report-page__input" data-caution={block.inputOrigin !== "user" || block.inputStatus !== "current"}>
                {reportInputLabel(block, locale)}
              </p>
              <h2 id={"weekly-headline-" + index}>{block.headline}</h2>
              {block.stats.length > 0 && (
                <div className="weekly-review-record__baseline">
                  {block.stats.map((stat) => <span key={stat.label}><b>{stat.label}</b> {stat.displayValue}{stat.detail && <small> · {stat.detail}</small>}</span>)}
                </div>
              )}
              {block.points.length > 0 && <ul>{block.points.map((point) => <li key={point}>{point}</li>)}</ul>}
              <ReportBlockEvidence block={block} />
              <ReportRefresh block={block} blocks={blocks} locale={locale} t={t} />
              <div className="weekly-report-page__order no-print">
                {["up", "down", "remove"].map(action => (
                  <button key={action} className="btn ghost" type="button"
                    aria-label={`${t[action]} · ${index + 1} · ${blockNames[index]}`}
                    data-order={action === "remove" ? undefined : action}
                    disabled={action === "up" ? index === 0 : action === "down" && index === blocks.length - 1}
                    onClick={() => action === "remove" ? remove(block, index) : reorder(block, index, action === "up" ? -1 : 1)}>
                    {t[action]}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </section>
      )}
      <div className="weekly-report-page__note no-print">
        <label htmlFor="weekly-sharing-note">{t.note}</label>
        <TextCount id="weekly-note-count" status={noteStatus} t={t} />
        {!blocks.length && <span id="weekly-draft-hint">{t.draftHint}</span>}
        <textarea id="weekly-sharing-note" ref={noteField} value={note}
          aria-invalid={noteStatus.invalid || undefined}
          aria-describedby={`weekly-note-count ${!blocks.length ? "weekly-draft-hint" : "weekly-draft-privacy"}`}
          onChange={event => { setExportError(""); setReportNote(event.target.value); }} />
        <button type="button" className="btn ghost" disabled={!note} onClick={clearNote}>{t.clearNote}</button>
      </div>
      {blocks.length > 0 && note && <blockquote>{note}</blockquote>}
      {draft.blocks.length > 0 && <div className="no-print"><NewsletterSignup locale={locale} source="product" placement="weekly_report" /></div>}
    </main>
  );
}
