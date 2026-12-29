"use client";
import { useSavedToolInput } from "@/lib/analysis-settings/useSavedToolInput";
import { isDemoData } from "@/lib/dataOrigin";
import { useClientReady } from "@/lib/useClientReady";
import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import Papa from "papaparse";
import Chart from "@/utils/chartGlobals";
import { useAppStore, computeAnalyzeSig } from "@/store/useDataStore";
import CausalDesignCheck, { useCausalDesign } from "@/components/ds/CausalDesignCheck";
import { designEvidenceTable, designGuidance } from "@/lib/analysis-results/causalDesignEvidence";
import { HOLDOUT_GOALS, findToolGoal, holdoutReviewPrompts } from "@/lib/decisionGoals";
import { INCR_MATH } from "@/utils/incrMath";
import { INCR_PREPOST, INCR_PREPOST_CONTRACT, normalizeIncrDate } from "@/utils/incrPrePostMath";
import { auditHoldout, holdoutCoverage, coverageNotice, iRoasLabel, spendComparison } from "@/lib/holdoutReadout";
import { prePostColumns, prePostNumber as num, didReadout } from "@/lib/prePostReadout";
import { formatExperimentP } from "@/lib/experimentReadout";
import { rememberIncrementality, returningAnalysis } from "@/lib/incrementalityReturn";
import { fmtCurrency, fmtNum, fmtPct } from "@/utils/format";
import { CHART_THEME, CHART_FONT_STACK, chartCommonOpts } from "@/utils/chartUtils";
import CsvGuide from "@/components/ds/CsvGuide";
import ResultActionCard from "@/components/ds/ResultActionCard";
import ReportContext from "@/components/ds/ReportContext";
import { ToolCoreFigure } from "@/components/assistant/ResultCharts";
import { effectIntervalFigure } from "@/lib/assistant/coreFigures";
import AnalysisDetails from "@/components/ds/AnalysisDetails";
import ModalDialog from "@/components/ds/ModalDialog";
import DownloadHub from "@/components/ds/DownloadHub";
import AnalysisBlockedTelemetry from "@/components/data-import/AnalysisBlockedTelemetry";
import { buildResultManifest } from "@/lib/analysis-results/resultManifest";
import { trackProductEvent } from "@/lib/analytics";
import { csvBody, downloadCsv as dlCsv, downloadText } from "@/utils/download";
import { buildIncrSuppressionDemo, buildIncrPrepostDemo } from "@/utils/demoData";
import { prepareSemanticParallelData } from "@/lib/data-import/prepareSemanticParallelData";
import { prepareCsvParseInput } from "@/lib/data-import/csvParseInput";
import { csvFailureState, csvImportErrorMessage } from "@/lib/data-import/csvImportPolicy";
import { FigureHead } from "@/components/ds/FigurePngButton";

// All three methods share the same visual grammar: observed green, neutral
// comparisons, and amber intervention dates. Values and estimators stay separate.
function incrementalityChartOptions() {
  const base = chartCommonOpts();
  return {
    ...base,
    plugins: { ...base.plugins, legend: { ...base.plugins.legend, align: "start",
      labels: { ...base.plugins.legend.labels, pointStyle: "line", pointStyleWidth: 26, boxWidth: 26, padding: 16 },
    } },
    scales: {
      x: { ...base.scales.x, ticks: { ...base.scales.x.ticks, maxTicksLimit: 10 } },
      y: { ...base.scales.y, beginAtZero: false },
    },
  };
}

function interventionMarkers(markers) {
  return {
    id: "incrementalityInterventionMarkers",
    afterDatasetsDraw(chart) {
      const { ctx, chartArea, scales } = chart;
      if (!chartArea || !scales.x) return;
      markers.forEach(([index, label]) => {
        if (index == null || index < 0) return;
        const x = scales.x.getPixelForValue(index);
        ctx.save();
        ctx.strokeStyle = CHART_THEME.warning; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(x, chartArea.top); ctx.lineTo(x, chartArea.bottom); ctx.stroke();
        ctx.setLineDash([]); ctx.fillStyle = CHART_THEME.warning; ctx.font = `10px ${CHART_FONT_STACK}`;
        const labelX = Math.max(chartArea.left + 3, Math.min(x + 4, chartArea.right - ctx.measureText(label).width - 3));
        ctx.fillText(label, labelX, chartArea.top + 12);
        ctx.restore();
      });
    },
  };
}

// 라벨-값 2열 요약 CSV(BOM+CRLF §7). rows=[[label,value],...]
function buildSummaryCsv(header, rows) {
  return csvBody(header, rows);
}

function aggregateDailyMetric(rows, dateCol, metricCol) {
  const byDate = new Map();
  for (const row of rows || []) {
    const date = normalizeIncrDate(row?.[dateCol]);
    const value = num(row?.[metricCol]);
    if (!date || !Number.isFinite(value)) continue;
    byDate.set(date, (byDate.get(date) || 0) + value);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));
}

function auditSelectedMetricRows(rows, dateCol, metricCol) {
  let invalidRows = 0;
  let invalidDateRows = 0;
  let invalidMetricRows = 0;
  for (const row of rows || []) {
    const hasInvalidDate = !normalizeIncrDate(row?.[dateCol]);
    const hasInvalidMetric = !Number.isFinite(num(row?.[metricCol]));
    if (hasInvalidDate) invalidDateRows += 1;
    if (hasInvalidMetric) invalidMetricRows += 1;
    if (hasInvalidDate || hasInvalidMetric) invalidRows += 1;
  }
  return { rowCount: rows?.length || 0, invalidRows, invalidDateRows, invalidMetricRows };
}

const METHODS_KO = [
  { key: "suppression", label: "① 통제군 (동시 비교)" },
  { key: "on", label: "② 신규 켜기 (전후)" },
  { key: "off", label: "③ 종료 (전후)" },
];
const METHODS_EN = [
  { key: "suppression", label: "① Control group (concurrent)" },
  { key: "on", label: "② New launch (pre/post)" },
  { key: "off", label: "③ Shutdown (pre/post)" },
];


export default function Incrementality({ locale = "ko", initialMethod = null } = {}) {
  const isHydrated = useClientReady();
  // Hydration can finish before IndexedDB restoration. setCsvData deliberately
  // rejects writes while a project is switching, so do not accept files yet.
  const projectReady = useAppStore((s) => s.currentRouteId === "5-23" && !s.projectSwitching
    && (!s.decisionPersistenceEnabled || s.projectsReady || Boolean(s.projectError)));
  const canUpload = isHydrated && projectReady;
  const tr = (ko, en) => (locale === "en" ? en : ko);
  const METHODS = locale === "en" ? METHODS_EN : METHODS_KO;
  const csvData = useAppStore((s) => s.csvData);
  const setCsvData = useAppStore((s) => s.setCsvData);
  const clearCsvGroup = useAppStore((s) => s.clearCsvGroup);
  const currency = useAppStore((s) => s.displayCurrency);
  const setDisplayCurrency = useAppStore((s) => s.setDisplayCurrency);
  const requestedMethod = initialMethod;
  const activeProjectId = useAppStore(state => state.activeProjectId);
  const [visit] = useState(() => returningAnalysis(useAppStore.getState().csvGroups.incrementality?.raw,activeProjectId,locale));
  const hasRequestedMethod = ["suppression", "on", "off"].includes(requestedMethod);
  const [method, setMethod] = useSavedToolInput("5-23", "method", visit?.inputs.method || (hasRequestedMethod ? requestedMethod : "suppression"), { preferInitial: !!visit || hasRequestedMethod });
  const fileRef = useRef(null);
  const readToken = useRef(0);
  const [feedback, setFeedback] = useState(null);
  const [fileRevision, setFileRevision] = useState(0);
  const restore = visit && !fileRevision && method===visit.inputs.method && visit===returningAnalysis(csvData?.raw,activeProjectId,locale) ? visit : null;
  const focusedVisit = useRef(false);
  useEffect(() => {
    if (!restore || focusedVisit.current) return;
    const timer = requestAnimationFrame(() => {
      const target = document.querySelector(restore.focusDesign
        ? "#tab-incr .declared-conditions__open" : "#tab-incr [data-project-return]");
      if (!target) return;
      focusedVisit.current = true;
      restore.focusDesign = false;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center",behavior:"instant"});
    });
    return () => cancelAnimationFrame(timer);
  }, [restore]);
  useEffect(() => () => { readToken.current++; }, [method]);
  useEffect(() => {
    if (feedback) (document.querySelector(".report-context-dialog [data-incr-feedback]") ||
      document.querySelector("#tab-incr [data-incr-feedback]"))?.focus();
  }, [feedback]);
  const hasData = csvData?.raw?.length > 0;
  const selectMethod = useCallback((nextMethod) => {
    if (nextMethod === method) return;
    setFeedback(null);
    setMethod(nextMethod);
    // 방법별 샘플의 열 계약이 다르다. 탭만 바꾸고 이전 샘플을 남기면 다른
    // 방법의 데이터가 그럴듯한 숫자로 해석될 수 있어, 샘플만 안전하게 교체한다.
    if (isDemoData(csvData)) {
      const nextDemo = nextMethod === "suppression" ? buildIncrSuppressionDemo() : buildIncrPrepostDemo(nextMethod);
      if (nextDemo.fileName !== csvData.fileName) setCsvData(nextDemo);
    }
  }, [csvData, method, setCsvData, setMethod]);
  // Recipe/project restoration also changes the method; keep sample contracts
  // aligned without touching a user's uploaded CSV or confirming study design.
  useEffect(() => {
    if (!isDemoData(csvData)) return;
    const demo = method === "suppression" ? buildIncrSuppressionDemo() : buildIncrPrepostDemo(method);
    if (demo.fileName === csvData.fileName) return;
    // Blog examples also carry demo provenance, but their filename and declared
    // window belong to that article. Only switch this tool's own managed samples.
    const managedSamples = [buildIncrSuppressionDemo(), buildIncrPrepostDemo("on"), buildIncrPrepostDemo("off")];
    if (managedSamples.some(sample => sample.fileName === csvData.fileName)) setCsvData(demo);
  }, [method, csvData, setCsvData]);
  const onMethodKeyDown = useCallback((event, methodKey) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const keys = METHODS.map((item) => item.key);
    const current = keys.indexOf(methodKey);
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? keys.length - 1
        : (current + (event.key === "ArrowRight" ? 1 : -1) + keys.length) % keys.length;
    const nextMethod = keys[nextIndex];
    selectMethod(nextMethod);
    window.requestAnimationFrame(() => document.getElementById(`incrementality-tab-${nextMethod}`)?.focus());
  }, [METHODS, selectMethod]);

  const handleFile = async file => {
    if (!file || !canUpload) return;
    const token = ++readToken.current;
    const project = useAppStore.getState().activeProjectId;
    const current = () => {
      const state = useAppStore.getState();
      return token === readToken.current && state.currentRouteId === "5-23" &&
        state.activeProjectId === project && !state.projectSwitching && state.csvData.raw === csvData.raw;
    };
    const track = (event, fields = {}) => trackProductEvent(event, { tool_id: "5-23", source: "csv", locale, ...fields });
    const fail = (state, message) => {
      if (!current()) return;
      track("data_import_failed", { state });
      const preserved = hasData ? tr(" 기존 파일과 설정은 유지했어요.", " Previous file and settings are unchanged.") : "";
      setFeedback({ error: true, text: file.name + " · " + message + preserved });
    };
    track("data_import_start");
    try {
      const parseInput = await prepareCsvParseInput(file);
      if (!current()) return;
      Papa.parse(parseInput, {
        header: true, skipEmptyLines: true,
        transformHeader: name => name.trim(),
        complete: res => {
          if (!current()) return;
          const rows = Array.isArray(res.data) ? res.data : [];
          const headers = res.meta?.fields || [];
          if (!rows.length) return fail("empty_file", tr("헤더 아래에 데이터 행을 추가하세요.", "Add data rows below the header."));
          const errors = res.errors || [];
          const invalid = errors.find(e => e.type === "FieldMismatch") ||
            errors.find(e => ["Quotes","Delimiter","Abort"].includes(e.type) || ["TooManyFields","TooFewFields"].includes(e.code));
          if (invalid || Object.keys(res.meta?.renamedHeaders || {}).length) {
            const row = Number.isInteger(invalid?.row) ? invalid.row + 1 : null;
            const place = row ? tr("데이터 "+row+"행 · ", "Data row "+row+" · ") : "";
            return fail("parse_error", place + tr("헤더와 열 개수, 구분자, 따옴표를 확인하세요.", "Check headers, column count, delimiters and quotes."));
          }
          const mapping = Object.fromEntries(headers.map(h => [h,h]));
          const next = { raw: rows, headers, mapping, fileName: file.name, importSource:"csv" };
          if (method === "suppression") {
            const audit = auditHoldout(next, locale);
            if (audit.error) return fail(audit.state, audit.error);
            if (!audit.coverage.paired || (hasData && audit.coverage.gaps.length))
              return fail("insufficient_data", coverageNotice(audit.coverage, locale));
          } else {
            const columns = prePostColumns(next, locale);
            if (columns.error) return fail("invalid_data", columns.error);
          }
          setCsvData({ ...next, workspaceSource: { blob: file.slice(), kind: "csv", originalFileName: file.name },
            ...prepareSemanticParallelData({ raw: rows, headers }) }, project);
          if (useAppStore.getState().csvData.raw !== rows) return;
          track("data_import_success", {row_count:rows.length, column_count:headers.length});
          setFileRevision(token);
          setFeedback({ text: file.name + " · " + tr(rows.length+"행을 열었어요. 분석 기간을 확인하세요.", rows.length+" rows loaded. Check the analysis dates.") });
        },
        error: () => fail("parse_error", csvImportErrorMessage(null, locale)),
      });
    } catch (error) {
      fail(csvFailureState(error), csvImportErrorMessage(error?.code, locale));
    }
  };
  const loadDemo = () => {
    readToken.current++;
    setFeedback(null);
    if (method === "suppression") setCsvData(buildIncrSuppressionDemo());
    else setCsvData(buildIncrPrepostDemo(method));
  };
  const replaceCsv = () => { if (canUpload) fileRef.current?.click(); };
  const resetCsv = () => {
    readToken.current++;
    setFeedback(null);
    clearCsvGroup();
  };
  const fileMessage = feedback && <div data-incr-feedback="" tabIndex={-1} role={feedback.error ? "alert" : "status"}
    className={feedback.error ? "csv-upload-error" : "csv-memory-note"} style={{overflowWrap:"anywhere"}}>{feedback.text}</div>;
  const isDemo = isDemoData(csvData);

  // 결과가 나오면 데이터 줄·샘플 안내·기간 설정은 맥락 한 줄 + 조건 바꾸기 창으로 접는다(§1.1c 4단계).
  // 접을지는 결과를 가진 하위 화면이 정한다 — 여기서는 펼친 모양과 접힌 모양을 함께 넘긴다.
  const rowCount = (csvData?.raw?.length || 0).toLocaleString();
  const dataFrame = hasData ? {
    restore,
    remember: (inputs, design, canReview) => rememberIncrementality(csvData.raw,activeProjectId,locale,{method,...inputs},design,canReview),
    parts: [
      { text: isDemo ? tr("예시 데이터", "Sample data") : csvData.fileName, emphasis: true },
      { text: tr(`${rowCount}행`, `${rowCount} rows`) },
    ],
    controls: (
      <div className="incr-data-controls" data-currency-scope="declare">
        <span>{tr("데이터 통화", "Data currency")}</span>
        <button className={`ab-pill ${currency === "KRW" ? "active" : ""}`} onClick={() => setDisplayCurrency("KRW")}>₩</button>
        <button className={`ab-pill ${currency === "USD" ? "active" : ""}`} onClick={() => setDisplayCurrency("USD")}>$</button>
        <button className="ab-button" type="button" disabled={!canUpload} onClick={replaceCsv}>{isDemo ? tr("내 CSV 업로드하기", "Upload my CSV") : tr("⟳ CSV 변경", "⟳ Change CSV")}</button>
        {feedback?.error && fileMessage}
      </div>
    ),
    expanded: (
      <>
          {isDemo && (
            <div className="required-banner" style={{ borderLeftColor: "var(--warning)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap" }}>
              <div>
                <strong>{tr("지금 보고 있는 화면은 샘플(예시) 데이터입니다", "You're currently viewing sample (example) data")}</strong>
                <p style={{ margin: "0.25rem 0 0" }}>{tr("실제 내 데이터가 아니며, 서버로 전송되지 않습니다. 내 CSV를 업로드하면 바로 교체됩니다.", "This isn't your real data, and nothing is sent to any server. Upload your own CSV to replace it instantly.")}</p>
              </div>
              <button className="ab-button" type="button" disabled={!canUpload} onClick={replaceCsv}>{tr("내 CSV 업로드하기", "Upload my CSV")}</button>
            </div>
          )}
          <div className="file-state" style={{ marginBottom: "12px" }}>
            <div className="meta-text">
              <span className="dot" style={{ background: isDemo ? "#f59e0b" : "#22c55e" }}></span>
              {isDemo ? <strong>{tr("샘플 데이터로 미리보기 중", "Previewing with sample data")}</strong> : <strong>{csvData.fileName}</strong>}
              <span className="csv-loaded-stats tnum">{csvData.raw.length.toLocaleString()}{tr("행", " rows")}{isDemo ? tr(" · 실제 데이터 아님", " · not real data") : ""}</span>
            </div>
            {/* 단위 선언 토글(환산 없음) — ds/FixedRateNote 대상이 아님을 DOM에 남긴다. */}
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }} data-currency-scope="declare">
              <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{tr("데이터 통화", "Data currency")}</span>
              <button className={`ab-pill ${currency === "KRW" ? "active" : ""}`} onClick={() => setDisplayCurrency("KRW")}>₩</button>
              <button className={`ab-pill ${currency === "USD" ? "active" : ""}`} onClick={() => setDisplayCurrency("USD")}>$</button>
              {!isDemo && <button className="ab-pill csv-change-btn" type="button" disabled={!canUpload} onClick={replaceCsv}>{tr("⟳ CSV 변경", "⟳ Change CSV")}</button>}
            </div>
          </div>
      </>
    ),
  } : null;

  // 자동 로드하지 않는다. 도구에 들어가자마자 샘플 분석 화면이 뜨면 "내 데이터를
  // 올리는 곳"이라는 사실이 가려지고, 화면의 숫자가 내 것인지 예시인지도 헷갈린다.
  // 예시는 업로드 안내(CsvGuide)의 "예시로 보기"로 명시적으로 부른다.

  return (
    <div className="tab-pane active" id="tab-incr" data-hydrated={isHydrated ? "true" : "false"}>
      {/* 방법별 안내와 필수 열은 CsvGuide에서 함께 표시한다. */}
      <div className="ab-tabs" role="tablist" aria-label={tr("증분 분석 방법", "Incrementality methods")} style={{ marginBottom: "8px" }}>
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            disabled={!isHydrated}
            id={`incrementality-tab-${m.key}`}
            role="tab"
            aria-selected={method === m.key}
            aria-controls="incrementality-method-panel"
            tabIndex={method === m.key ? 0 : -1}
            className={`ab-tab ${method === m.key ? "active" : ""}`}
            onClick={() => selectMethod(m.key)}
            onKeyDown={(event) => onMethodKeyDown(event, m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div
        id="incrementality-method-panel"
        role="tabpanel"
        aria-labelledby={`incrementality-tab-${method}`}
        tabIndex={0}
      >

      {hasData && <>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden disabled={!canUpload}
          onChange={e=>{handleFile(e.target.files?.[0]);e.target.value="";}} />
        {fileMessage}
      </>}
      {!hasData ? (
        <>{fileMessage}
        <UploadPanel isHydrated={canUpload} method={method} fileRef={fileRef} handleFile={handleFile} loadDemo={loadDemo} locale={locale} />
        <section id="s-incr-method" className="muted">
          <h2 className="section-title">{tr("어떤 방법을 고를까요?", "Which comparison fits my data?")}</h2>
          <p>{tr("광고 차단 실험을 했다면 통제군을 선택하세요. 시작일이나 종료일만 있다면 켜기·종료에서 전후 변화를 살펴보세요. 관측한 차이를 광고 효과로 해석하려면 실험 설계를 확인해야 합니다.",
            "Choose Control group for a holdout experiment. If you only know when the campaign started or stopped, compare periods with Launch or Shutdown. Causal interpretation depends on the design.")}</p>
        </section>
        </>
      ) : (
        <div>
          {method === "suppression"
            ? <SuppressionView key={fileRevision} csvData={csvData} currency={currency} locale={locale} frame={dataFrame} />
            : <PrePostView key={method+fileRevision} csvData={csvData} direction={method} currency={currency} locale={locale} frame={dataFrame} />}
          <button className="btn ghost" type="button" onClick={resetCsv}>{tr("파일 비우기", "Clear file")}</button>
        </div>
      )}
    </div>
    </div>
  );
}

function UploadPanel({ method, fileRef, handleFile, loadDemo, isHydrated, locale = "ko" }) {
  const tr = (ko, en) => (locale === "en" ? en : ko);
  const isSup = method === "suppression";
  const tmpl = isSup
    ? { base: "template_incr_suppression", text: "date,holdout_group,numerator,denominator,spend,revenue_d7\r\n2024-05-01,exposed,516,8600,1548000,16512000\r\n2024-05-01,holdout,378,8600,0,12096000\r\n" }
    : { base: "template_incr_prepost", text: "date,group,conversions\r\n2024-04-01,treatment,100\r\n2024-04-01,control,90\r\n2024-05-20,treatment,155\r\n2024-05-20,control,92\r\n" };
  return (
    <>
      <CsvGuide toolId={`5-23:${method}`} onDownloadTemplate={() => dlCsv("﻿" + tmpl.text, tmpl.base)} onTryExample={isHydrated ? loadDemo : null} locale={locale} />
      <div className="csv-dropzone" role="button" tabIndex={0} aria-disabled={!isHydrated} aria-label={tr("증분 분석 CSV 파일 선택", "Choose an incrementality CSV file")} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (isHydrated && e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]); }} onClick={() => fileRef.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileRef.current?.click(); } }} style={{ cursor: "pointer" }}>
        <div className="csv-drop-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
        </div>
        <div className="csv-drop-text">{tr("CSV 파일 드래그 & 드롭", "Drag & drop CSV file")}</div>
        <div className="csv-drop-sub">{isHydrated ? tr("또는 클릭하여 파일 선택", "or click to select a file") : tr("저장된 설정을 준비하고 있습니다", "Preparing saved settings")}</div>
        <input type="file" disabled={!isHydrated} accept=".csv,text/csv" style={{ display: "none" }} ref={fileRef} onClick={(e) => e.stopPropagation()} onChange={(e) => { if (e.target.files?.[0]) handleFile(e.target.files[0]); e.target.value = null; }} />
      </div>
    </>
  );
}

/* 결과가 생겨도 사용자가 기간 칸을 만지는 중이면 접지 않는다 — 포커스가 떠난 뒤에 접는다(§7). */
function useSetupFocus() {
  const [focused, setFocused] = useState(false);
  // 조건 바꾸기 창이 열려 있는 동안은 결과가 잠시 비어도 접힌 채로 둔다 — 창이 사라지면 입력이 끊긴다.
  const [settingsOpen, setSettingsOpen] = useState(false);
  return {
    focused,
    settingsOpen,
    setSettingsOpen,
    focusProps: {
      onFocus: () => setFocused(true),
      onBlur: (event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); },
    },
  };
}

/* ── ① 통제군 (suppression) ── */
function SuppressionView({ csvData, currency, locale = "ko", frame }) {
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  const audit = useMemo(() => auditHoldout(csvData, locale), [csvData, locale]);
  const series = audit.series;


  const [winStart, setWinStart] = useSavedToolInput("5-23", "winStart", frame.restore?.inputs.winStart || "", {preferInitial:!!frame.restore});
  const [winEnd, setWinEnd] = useSavedToolInput("5-23", "winEnd", frame.restore?.inputs.winEnd || "", {preferInitial:!!frame.restore});
  // 예시 데이터는 계획된 차단 기간을 함께 싣는다(demoData). 사용자가 고르면 그 값이 이긴다.
  const demoWindow = isDemoData(csvData) ? csvData.designWindow : null;
  const start = series?.byDate.has(winStart) ? winStart : demoWindow?.start || "";
  const end = series?.byDate.has(winEnd) ? winEnd : (start && !winStart ? demoWindow?.end || "" : "");
  const hasExplicitWindow = !!start && !!end;
  const isWindowOrderValid = hasExplicitWindow && start <= end;
  const design = useCausalDesign(`${computeAnalyzeSig(csvData)}|${start}|${end}`, true, frame.restore?.design);
  const limitations = designGuidance(design.values,true,locale);

  const coverage = useMemo(() => series && isWindowOrderValid
    ? holdoutCoverage(series,start,end) : audit.coverage, [series,isWindowOrderValid,start,end,audit.coverage]);
  const gapNotice = coverage?.gaps.length ? coverageNotice(coverage,locale) : "";
  const before = useMemo(() => series && isWindowOrderValid && series.labels[0] < start
    ? holdoutCoverage(series,series.labels[0],new Date(Date.parse(start)-86400000).toISOString().slice(0,10)) : null,
    [series,isWindowOrderValid,start]);
  const preNotice = before?.gaps.length ? coverageNotice(before,locale,true) : "";

  // Keep the full, pre-specified period. Never estimate on an intersection of days.
  const win = useMemo(() => {
    if (!series || !isWindowOrderValid || gapNotice) return null;
    const { labels, byDate } = series;
    const moneyIssues = [];
    let cN = 0, cD = 0, tN = 0, tD = 0, sp = 0, rv = 0;      // 창 내
    let preExpN = 0, preExpD = 0, preHoldN = 0, preHoldD = 0; // 창 전(균형 확인)
    labels.forEach((d) => {
      const e = byDate.get(d).exp, h = byDate.get(d).hold;
      if (d >= start && d <= end) {
        if (e.issues && moneyIssues.length < 2) moneyIssues.push(...e.issues);
        tN += e.n; tD += e.d; sp += e.s; rv += e.rev;
        cN += h.n; cD += h.d;
      } else if (d < start) {
        preExpN += e.n; preExpD += e.d; preHoldN += h.n; preHoldD += h.d;
      }
    });
    if (cD <= 0 || tD <= 0) return null;
    const incr = INCR_MATH.compute({ num: tN, den: tD, spend: Number.isFinite(sp) ? sp : null, rev: Number.isFinite(rv) ? rv : null }, { num: cN, den: cD });
    const preExp = preExpD > 0 ? (preExpN / preExpD) * 100 : null;
    const preHold = preHoldD > 0 ? (preHoldN / preHoldD) * 100 : null;
    const preDiff = (preExp != null && preHold != null) ? preExp - preHold : null;
    const balanced = !preNotice && preDiff != null ? Math.abs(preDiff) < 0.5 : null;
    return { incr, cN, cD, tN, tD, sp, rv, moneyIssues, preExp, preHold, preDiff, balanced, hasPre: balanced != null };
  }, [series, start, end, isWindowOrderValid, gapNotice, preNotice]);

  const chartInst = useRef(null);
  useEffect(() => {
    if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; }
    if (!series || !isWindowOrderValid || gapNotice || series.labels.length < 2) return;
    const ctx = document.getElementById("incr-suppression-chart"); if (!ctx) return;
    const { labels, expRate, holdRate } = series;
    const sIdx = labels.indexOf(start), eIdx = labels.indexOf(end);
    const markerPlugin = interventionMarkers([
      [sIdx, tr("홀드아웃 시작", "Holdout start")], [eIdx, tr("홀드아웃 종료", "Holdout end")],
    ]);
    const base = incrementalityChartOptions();
    chartInst.current = new Chart(ctx, {
      type: "line",
      data: { labels, datasets: [
        { label: tr("노출 그룹(광고 봄)", "Exposed group (saw ads)"), data: expRate, borderColor: CHART_THEME.secondary, backgroundColor: "transparent", pointRadius: 0, borderWidth: 2, tension: 0.15 },
        { label: tr("홀드아웃(광고 차단)", "Holdout (ads blocked)"), data: holdRate, borderColor: CHART_THEME.muted, backgroundColor: "transparent", pointRadius: 0, borderWidth: 2, borderDash: [5, 4], tension: 0.15 },
      ] },
      options: {
        ...base,
        plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip, callbacks: { label: (cx) => `${cx.dataset.label}: ${cx.parsed.y != null ? cx.parsed.y.toFixed(2) + "%" : "—"}` } } },
        scales: { ...base.scales, y: { ...base.scales.y,
          ticks: { ...base.scales.y.ticks, callback: (v) => v + "%" },
          title: { display: true, text: tr("전환율", "Conversion rate"), color: CHART_THEME.muted },
        } },
      },
      plugins: [markerPlugin],
    });
    requestAnimationFrame(() => chartInst.current && chartInst.current.resize());
    return () => { if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; } };
  }, [series, start, end, isWindowOrderValid, gapNotice, tr]);

  const setupFocus = useSetupFocus();
  if (audit.error) return <>{frame.expanded}<div role="alert" className="callout warn"><div className="body">
    <strong>{tr("증분을 계산할 수 없는 행이 있습니다", "Some rows cannot be used for incrementality")}</strong>
    <p>{audit.error}</p></div></div></>;

  const r = win?.incr;
  const inc = r ? Math.round(r.incrementalConv) : 0;
  const positive = r ? r.incrementalConv > 0 : false;

  // 결론 카드 props + 다운로드(계산된 인사이트만). 엔진 결과 재사용.
  const card = r && (() => {
    // CI가 0을 걸치면 확정 서술을 하지 않는다. 무유의는 "효과 없음"의 증거가 아니라
    // 현재 표본에서의 판단 보류다(§8.6, 감사 P1-1).
    const headline = limitations.blocked
      ? tr("홀드아웃 대비 추정 차이는 "+fmtNum(inc)+"건입니다. 설계 조건상 탐색용으로만 보고 행동 판단은 보류하세요.",
        "Estimated difference vs. holdout: "+fmtNum(inc)+" conversions. Design limits make this exploratory. Hold off on action.")
      : preNotice
      ? tr("사전 균형을 확인할 수 없어 판단을 보류합니다. 선택 기간의 추정 차이는 "+fmtNum(inc)+"건입니다.",
        "Decision on hold. Pre-period balance is unavailable. Estimated difference in the selected period is "+fmtNum(inc)+".")
      : !design.ready
      ? tr(`홀드아웃 대비 추정 증분 전환은 ${fmtNum(inc)}건이지만, 실험 설계를 확인하기 전에는 탐색용 수치입니다.`, `${fmtNum(inc)} incremental conversions vs the holdout, exploratory until the test design is confirmed.`)
      : !r.conclusive
      ? tr(
          `증분 추정치는 ${fmtNum(inc)}건이지만 95% 신뢰구간이 0을 지나 판단을 보류합니다 — 표본이 더 필요합니다.`,
          `The point estimate is ${fmtNum(inc)} incremental conversions, but the 95% CI crosses zero — inconclusive; more sample is needed.`
        )
      : positive
      ? tr(
          `홀드아웃 대비 추정 전환 차이는 ${fmtNum(inc)}건입니다${r.iroas != null ? ` (iROAS ${iRoasLabel(r.iroas)})` : ""}. 인과 해석에는 설계 조건 확인이 필요합니다.`,
          `The estimated conversion difference versus holdout is ${fmtNum(inc)}${r.iroas != null ? ` (iROAS ${iRoasLabel(r.iroas)})` : ""}. Causal interpretation requires design checks.`
        )
      : tr(
          "홀드아웃 대비 증분이 통계적으로 음수입니다 — 이 기간 광고의 순증분 효과가 확인되지 않습니다.",
          "Incrementality vs. holdout is statistically negative — no net incremental ad effect is confirmed for this period."
        );
    const points = [];
    if (preNotice) points.push({ cls:"muted", text:preNotice });
    if (!r.conclusive) points.push({ cls: "muted", text: tr("‘효과 없음’이 아니라 ‘아직 판단할 수 없음’입니다. 사전 계획한 기간·표본에서 판독하고 추가 실험은 별도 설계하세요.", "This is 'not yet decidable', not 'no effect'. Read at the preplanned duration or sample size, and design any additional experiment separately.") });
    if (win.balanced === false) points.push({ cls: "bad", text: tr("홀드아웃 前 두 그룹이 이미 벌어져 있어 균형이 의심됩니다 — 증분이 왜곡됐을 수 있습니다.", "The two groups already differed before the holdout — balance is questionable and incrementality may be distorted.") });
    else if (win.balanced) points.push({ cls: "muted", text: tr("사전 균형 검사에서 차이를 탐지하지 못했습니다. 이것만으로 무작위 배정·비교 타당성이 확인되지는 않습니다.", "The pre-period balance check did not detect a difference. This alone does not establish randomization or comparison validity.") });
    const unavailable = win.moneyIssues.length ? tr("iROAS 산출 불가. ", "iROAS unavailable. ") + win.moneyIssues.join(" ") : "";
    if (unavailable) points.unshift({cls:"muted",text:unavailable});
    points.unshift(...limitations.reasons.map(text=>({cls:"muted",text})));
    if (r.iroas != null) points.push({ text: win.balanced === false
      ? tr("그룹 불균형으로 iROAS를 확대 근거로 쓰지 말고 실험을 재설계하세요.", "Do not use iROAS to justify scaling while the groups are imbalanced; redesign the experiment.")
      : win.balanced
        ? spendComparison(r.iroas,locale) + (limitations.reasons.length ? "" : tr(" 같은 설계의 후속 홀드아웃으로 재검증하세요.", " Revalidate with a follow-up holdout using the same design."))
        : tr("사전 균형을 확인할 수 없어 iROAS를 운영 행동 근거로 쓰지 않습니다.", "Pre-period balance is unavailable, so iROAS should not drive an operating action.") });
    if (!limitations.blocked) points.push({ cls: "muted", text: tr("무작위 분할이 아니면 인과로 단정하지 마세요.", "Don't assert causality unless this was a random split.") });
    const stats = [
      { label: tr("증분 전환", "Incremental conv."), value: fmtNum(inc) },
      { label: tr("상대 Lift", "Relative lift"), value: r.liftRel != null ? fmtPct(r.liftRel) : "—" },
    ];
    if (r.ciLow95 != null && r.ciHigh95 != null)
      stats.push({ label: tr("전환율 차이 95% CI", "Conv.-rate diff 95% CI"), value: [r.ciLow95,r.ciHigh95].map(x => (x*100).toFixed(1)+"%p").join(" ~ ") });
    if (r.pValue != null) stats.push({ label: "p", value: r.pValue < 0.001 ? "<0.001" : r.pValue.toFixed(3) });
    if (r.cpia != null) stats.push({ label: tr("증분 전환당 비용", "Cost/incr. conv."), value: fmtCurrency(r.cpia, { currency }) });
    if (r.iroas != null) stats.push({ label: "iROAS", value: iRoasLabel(r.iroas) });

    const csvRows = [
      ...designEvidenceTable(design.values, design.ready).rows,
      [tr("홀드아웃 전환율", "Holdout conversion rate"), fmtPct(r.cRate)],
      [tr("노출 전환율", "Exposed conversion rate"), fmtPct(r.tRate)],
      [tr("상대 Lift", "Relative lift"), r.liftRel != null ? fmtPct(r.liftRel) : "—"],
      [tr("증분 전환", "Incremental conversions"), inc],
      [tr("증분 전환당 비용", "Cost per incremental conversion"), r.cpia != null ? fmtCurrency(r.cpia, { currency }) : "—"],
      ["iROAS", unavailable || iRoasLabel(r.iroas)],
      [tr("홀드아웃 기간", "Holdout period"), `${start} ~ ${end}`],
      [tr("그룹 균형(홀드아웃 前)", "Group balance (pre-holdout)"), win.balanced == null ? "—" : win.balanced ? tr("균형", "balanced") : tr("불균형 의심", "imbalance suspected")],
    ];
    const csv = buildSummaryCsv(tr(["지표", "값"], ["Metric", "Value"]), csvRows);
    const text =
      tr("# 증분 분석 — 통제군(홀드아웃) 요약\n\n", "# Incrementality — Control-group (holdout) summary\n\n") +
      `${headline}\n\n` +
      csvRows.map(([k, v]) => `- ${k}: ${v}`).join("\n") + "\n\n" +
      points.map((p) => `- ${p.text}`).join("\n") + "\n";
    // 판단 보류는 good도 bad도 아니다 — 회색(neutral)으로 두어 배지와 헤드라인이 모순되지 않게 한다(claude-ux §4).
    return { tone: !r.conclusive ? "neutral" : positive ? "good" : "bad", headline, points, stats, csv, text };
  })();
  const decisionSourcePeriod = r ? `${start} ~ ${end}` : "";
  const goalMetric = Number.isFinite(r?.iroas) ? HOLDOUT_GOALS.iroas : HOLDOUT_GOALS.conversions;
  const decisionMetric = findToolGoal("5-23",goalMetric,locale).label;
  // An inequality is useful on a compact card but cannot serve as a numeric
  // baseline. Keep the observed side of a rounding boundary for a rerun.
  const decisionBaseline = Number.isFinite(r?.iroas)
    ? (/^[<>]/.test(iRoasLabel(r.iroas)) ? r.iroas+"×" : iRoasLabel(r.iroas))
    : Number.isFinite(r?.incrementalConv) ? fmtNum(inc) : "";
  // 홀드아웃 전 균형 판정이 있을 때만 도구가 명시한 안전한 초안을 제공한다.
  // 균형 미확인은 실행 가능한 근거로 추론하지 않으며, 불균형은 확대 대신 재설계한다.
  const decisionPrefill = r && win?.balanced != null && decisionSourcePeriod
    ? win.balanced
      ? {
          conclusion: tr(
            `${decisionSourcePeriod}의 사전 균형 확인 홀드아웃에서 ${decisionMetric} ${decisionBaseline}이 관측됐습니다. 무작위 배정이 확인되기 전에는 인과효과로 확정하지 않습니다.`,
            `The balanced pre-period holdout for ${decisionSourcePeriod} observed ${decisionMetric} of ${decisionBaseline}. Do not treat it as a confirmed causal effect unless random assignment is verified.`,
          ),
          ...holdoutReviewPrompts(decisionMetric,locale),
          goalMetric,
          metric: decisionMetric,
          baselineDate: end,
          baseline: decisionBaseline,
          sourcePeriod: decisionSourcePeriod,
        }
      : {
          conclusion: tr(
            `${decisionSourcePeriod} 홀드아웃은 시작 전 그룹 불균형으로 현재 증분값을 확대 근거로 사용할 수 없습니다.`,
            `The ${decisionSourcePeriod} holdout had pre-period group imbalance, so its incremental estimate must not be used to justify scaling.`,
          ),
          action: tr(
            "확대하지 않고 무작위 배정과 사전 균형 기준을 먼저 고정해 홀드아웃 실험을 재설계한다",
            "Do not scale; redesign the holdout with random assignment and a pre-specified balance rule",
          ),
          hypothesis: tr(
            "재설계한 홀드아웃에서 시작 전 그룹 균형이 확인되면 증분 추정의 왜곡 위험이 줄어들 것이다",
            "Confirming pre-period balance in the redesigned holdout should reduce the risk of a distorted incremental estimate",
          ),
          metric: tr("홀드아웃 사전 균형", "Pre-holdout balance"),
          baseline: "",
          sourcePeriod: decisionSourcePeriod,
          reviewQuestion: tr(
            "재설계한 실험에서 시작 전 그룹 균형이 확인된 뒤 증분 방향이 재현됐는가?",
            "Did the redesigned experiment confirm pre-period balance before reproducing the incremental direction?",
          ),
        }
    : null;
  const blockedState = !hasExplicitWindow
    ? "missing_analysis_window"
    : !isWindowOrderValid
      ? "invalid_analysis_window"
      : !card
        ? "insufficient_data"
        : null;

  const windowControls = series && (
    <div className="incr-setup-fields">
      <Field label={tr("홀드아웃 시작일", "Holdout start date")}>
        <select className="map-select" value={start} onChange={(e) => { const next = e.target.value; setWinStart(next); if (winEnd && winEnd < next) setWinEnd(""); }}>
          <option value="">{tr("운영 기록에서 선택", "Select from experiment record")}</option>
          {series.labels.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </Field>
      <Field label={tr("홀드아웃 종료일", "Holdout end date")}>
        <select className="map-select" value={end} onChange={(e) => setWinEnd(e.target.value)} disabled={!start}>
          <option value="">{tr("운영 기록에서 선택", "Select from experiment record")}</option>
          {series.labels.filter((d) => !start || d >= start).map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </Field>
      <span className="incr-setup-note">{tr("실험 계획이나 광고 운영 기록에 적힌 실제 차단 기간을 직접 지정해야 계산합니다.", "The calculation only runs after you enter the actual blocked period from the experiment plan or ad-operations record.")}</span>
    </div>
  );
  const folded = (Boolean(card) || setupFocus.settingsOpen) && !setupFocus.focused;

  return (
    <>
    {folded
      ? <ReportContext locale={locale} onOpenChange={setupFocus.setSettingsOpen} dialogTitle={tr("데이터와 홀드아웃 기간", "Data and holdout period")} parts={[...frame.parts, { text: start && end ? tr(`홀드아웃 ${start} ~ ${end}`, `Holdout ${start} to ${end}`) : tr("홀드아웃 기간 미지정", "Holdout period not set") }]}>{frame.controls}{windowControls}{gapNotice && <p role="alert">{gapNotice}</p>}</ReportContext>
      : frame.expanded}
    <section className="block" id="s-incr-result">
      {gapNotice && <div role="alert" className="csv-upload-error">{gapNotice}</div>}
      <CausalDesignCheck design={design} locale={locale} />
      {blockedState && (
        <AnalysisBlockedTelemetry
          toolId="5-23"
          source={isDemoData(csvData) ? "demo" : csvData?.importSource || "csv"}
          state={blockedState}
          signature={`suppression|${series?.labels.indexOf(start) ?? -1}|${series?.labels.indexOf(end) ?? -1}|${csvData?.raw?.length || 0}`}
          rowCount={csvData?.raw?.length || 0}
          scopeEvidence={{ periods: [{ id: "after", start, end }] }}
          analysisType="incrementality"
          locale={locale}
        />
      )}
      {!folded && <>
        <h2 className="section-title">{tr("홀드아웃 기간 설정", "Holdout period setup")}</h2>
        <div {...setupFocus.focusProps}>{windowControls}</div>
      </>}

      {!hasExplicitWindow && (
        <div className="callout warn" style={{ marginBottom: "12px" }}><div className="ico">!</div><div className="body"><strong>{tr("홀드아웃 기간을 먼저 지정하세요", "Specify the holdout period first")}</strong><p>{tr("결과 그래프에서 차이가 큰 구간을 보고 기간을 고르면 효과가 과대평가될 수 있습니다. 결과를 보기 전 정한 시작일·종료일만 사용합니다.", "Choosing the period after inspecting where the outcome lines diverge can overstate the effect. Use only start and end dates defined before viewing the result.")}</p></div></div>
      )}

      {hasExplicitWindow && !isWindowOrderValid && (
        <div className="callout warn" style={{ marginBottom: "12px" }}><div className="ico">!</div><div className="body"><strong>{tr("종료일은 시작일과 같거나 뒤여야 합니다", "The end date must be on or after the start date")}</strong></div></div>
      )}

      {card && (
        <ResultActionCard
          coreFigure={Number.isFinite(r?.liftAbs) && <ToolCoreFigure embedded
            figure={effectIntervalFigure({
              id: "holdout-lift",
              question: tr("홀드아웃 대비 전환율 차이", "Conversion-rate difference vs. holdout"),
              rows: [{ entity: tr("전환율 차이 (노출 − 홀드아웃)", "Conversion-rate difference (exposed − holdout)"), estimate: r.liftAbs, low: r.ciLow95, high: r.ciHigh95 }],
              unit: "rate",
              goodDirection: "up",
              withheld: !design.ready || !r.conclusive || win.balanced !== true,
            })}
            locale={locale}
            downloadName="incrementality_holdout_lift"
          />}
          toolId="5-23"
          locale={locale}
          analysisKey={`${Object.values(design.values).join(":")}|suppression|${csvData.raw?.length || 0}|${csvData.headers?.length || 0}|${series?.labels.indexOf(start) ?? -1}|${series?.labels.indexOf(end) ?? -1}`}
          analysisType="incrementality"
          resultState={design.ready && r.conclusive && win.balanced === true ? "ready" : "inconclusive"}
          trackAnalysisStart
          tone={design.ready && win.balanced === true ? card.tone : "neutral"}
          title={tr("결론 — 홀드아웃 대비 추정 차이", "Conclusion — estimated difference versus holdout")}
          headline={card.headline}
          points={card.points}
          stats={card.stats}
          workbookExport={() => ({
            calculationMode: "exact_after_preprocessing",
            calculationTables: [designEvidenceTable(design.values, design.ready), {
              name: "HOLDOUT_INCREMENTALITY",
              title: tr("홀드아웃 증분 계산", "Holdout incrementality calculation"),
              note: tr("그룹·기간 집계 입력에서 전환율·반사실·증분·iROAS를 수식으로 재현", "Recalculates rates, counterfactual, incrementality, and iROAS from grouped period inputs"),
              rows: [
                ["control_conversions_input", "control_denominator_input", "exposed_conversions_input", "exposed_denominator_input", "exposed_spend_input", "exposed_revenue_input", "control_rate", "exposed_rate", "counterfactual_conversions", "incremental_conversions", "relative_lift", "incremental_revenue", "cost_per_incremental_conversion", "iroas"],
                [
                  win.cN, win.cD, win.tN, win.tD, Number.isFinite(win.sp) ? win.sp : "", Number.isFinite(win.rv) ? win.rv : "",
                  { formula: "=IFERROR(A2/B2,0)", numberFormat: "0.00%" },
                  { formula: "=IFERROR(C2/D2,0)", numberFormat: "0.00%" },
                  { formula: "=D2*G2" },
                  { formula: "=C2-I2" },
                  { formula: '=IFERROR(H2/G2-1,"")', numberFormat: "0.0%" },
                  { formula: '=IF(AND(C2>0,ISNUMBER(F2)),J2*(F2/C2),"")' },
                  { formula: '=IF(AND(E2>0,J2>0),E2/J2,"")' },
                  { formula: '=IF(AND(E2>0,ISNUMBER(L2)),L2/E2,"")' },
                ],
              ],
            }],
            method: {
              name: "control-group-holdout",
              version: "incrementality-suppression",
              assumptions: [tr("그룹·홀드아웃 기간 집계는 브라우저 분석 시점의 전처리 입력입니다.", "Group and holdout-window totals are preprocessing inputs from the browser analysis.")],
              limitations: [tr("무작위 배정이 아니면 인과효과로 확정할 수 없습니다. 신뢰구간·유의성은 브라우저 엔진 출력입니다.", "Without random assignment, this cannot confirm a causal effect. Confidence intervals and significance are browser-engine outputs.")],
            },
          })}
          onOpenProjects={() => frame.remember({winStart:start,winEnd:end}, design, Boolean(decisionPrefill))}
          decisionReview={Boolean(decisionPrefill)}
          decisionPrefill={design.ready ? decisionPrefill : null}
          analysisDetails={
            <AnalysisDetails
              locale={locale}
              statusLabel={limitations.blocked ? tr("설계상 판단 보류","Design limits") : win.balanced === false ? tr("균형 주의", "Balance concern") : win.balanced ? tr("균형 확인", "Balanced") : tr("판정 보류", "Inconclusive")}
              statusTone={limitations.blocked ? "neutral" : win.balanced === false ? "bad" : win.balanced ? "good" : "neutral"}
              metric={tr("증분 전환", "Incremental conversions")}
              unit={tr("전환 건수", "Conversion count")}
              meaning={tr("홀드아웃 대비 차이 — 일반 어트리뷰션이 아님", "Difference vs. holdout — not standard attribution")}
              sampleSize={{ label: tr("비교 분모", "Comparison denominator"), value: win.cD + win.tD, detail: tr("홀드아웃 + 노출 그룹", "Holdout + exposed groups") }}
              scope={`${start} ~ ${end}`}
              method={tr("통제군 홀드아웃", "Control-group holdout")}
              version="incrementality-suppression"
              cachePolicy={tr("브라우저 메모리 전용", "In-memory browser cache only")}
              warnings={[
                ...limitations.reasons,
                ...(win.balanced === false ? [tr("홀드아웃 전 그룹 균형이 맞지 않아 증분값이 왜곡될 수 있습니다.", "Pre-holdout group balance is questionable; incrementality may be distorted.")] : []),
                tr("사전 MDE·검정력이 없으면 증분 결과의 검정력을 역산하지 않습니다. 증거 수준은 균형·기간·효과 방향을 함께 읽으세요.", "Without a pre-specified MDE and target power, post-hoc power is not back-calculated. Read the evidence level from balance, window, and effect direction together."),
              ]}
            />
          }
          download={
            <DownloadHub
              toolId="5-23"
              locale={locale}
              label={tr("결과 받기", "Download")}
              align="right"
              manifest={buildResultManifest({
                toolId: "5-23",
                mode: "holdout",
                source: isDemoData(csvData) ? "demo" : "csv",
                inputSignature: `${csvData?.fileName || "dataset"}|${csvData?.raw?.length || 0}`,
                filter: { start, end },
                grain: "holdout-period",
                metricDefinitions: ["incremental", "lift", "iROAS"].map((key) => ({ key })),
                engineVersion: "incrementality-suppression",
                status: design.ready && r.conclusive && win.balanced === true ? "COMPLETE" : "ABSTAIN",
                warnings: [...limitations.reasons, ...(limitations.pending.length ? ["Design conditions not yet confirmed"] : []), ...(win.balanced === false ? ["Pre-holdout balance is questionable"] : [])],
              })}
              items={[
                { icon: "⬇", analyticsType: "csv", label: tr("증분 요약 (CSV)", "Summary (CSV)"), desc: tr("전환율·Lift·증분·iROAS", "Rates, lift, incremental, iROAS"), onSelect: () => dlCsv(card.csv, "incrementality_suppression") },
                { icon: "⬇", analyticsType: "text", label: tr("증분 요약 (텍스트)", "Summary (text)"), desc: tr("결론·지표·주의", "Conclusion, metrics, caveats"), onSelect: () => downloadText(card.text, "incrementality_suppression", "md", locale) },
              ]}
            />
          }
        />
      )}


      {series && win?.hasPre && (
        <div className={`callout ${win.balanced ? "ok" : "warn"}`} style={{ marginBottom: "10px" }}><div className="ico">{win.balanced ? "✓" : "!"}</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)", lineHeight: 1.6 }}>
          <strong>{tr("그룹 균형 확인 (홀드아웃 전):", "Group balance check (before holdout):")}</strong> {tr("노출", "Exposed")} {fmtPct(win.preExp, 2, { asRatio: false })} {tr("vs 홀드아웃", "vs holdout")} {fmtPct(win.preHold, 2, { asRatio: false })} — {tr("차이", "difference")} {fmtPct(win.preDiff, 2, { asRatio: false })}p. {win.balanced ? tr("사전 전환율 차이가 작게 관측됐지만, 이것만으로 두 그룹의 비교 가능성을 입증하지는 않습니다.", "The observed pre-period rate difference is small; this alone does not establish comparability.") : tr("시작 전부터 차이가 큼 → 그룹 균형이 의심되어 증분이 왜곡될 수 있음.", "Already a large gap before the start → group balance is questionable and incrementality may be distorted.")}
        </p></div></div>
      )}

      {r && (
        <div className="alloc-card">
          <div className="ab-stat-row" style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
            <Stat label={tr("홀드아웃 전환율", "Holdout conversion rate")} value={fmtPct(r.cRate)} hint={`${fmtNum(win.cN)}/${fmtNum(win.cD)}`} />
            <Stat label={tr("노출 전환율", "Exposed conversion rate")} value={fmtPct(r.tRate)} hint={`${fmtNum(win.tN)}/${fmtNum(win.tD)}`} />
            <Stat label={tr("상대 Lift", "Relative lift")} value={r.liftRel != null ? fmtPct(r.liftRel) : "—"} color={positive ? "var(--success)" : "var(--danger)"} />
            <Stat label={tr("증분 전환", "Incremental conversions")} value={fmtNum(inc)} hint={tr("홀드아웃 기준 반사실 대비 추정 차이", "Estimated difference versus the holdout counterfactual")} />
            {r.cpia != null && <Stat label={tr("증분 전환당 비용", "Cost per incremental conversion")} value={fmtCurrency(r.cpia, { currency })} />}
            {r.iroas != null && <Stat label="iROAS" value={iRoasLabel(r.iroas)} color={r.iroas===1 ? undefined : r.iroas>1 ? "var(--success)" : "var(--danger)"} hint={tr("증분 매출/광고비", "Incremental revenue / ad spend")} />}
          </div>
        </div>
      )}

      {r && series.labels.length > 1 && (
        <div style={{ marginTop: "14px" }}>
          <FigureHead level={3} title={tr("날짜별 전환율 — 노출 vs 홀드아웃", "Conversion rate by date — exposed vs holdout")} target={() => document.getElementById("incr-suppression-chart")} fileName="incrementality_holdout_daily" locale={locale} />
          <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", margin: "0 0 8px" }}>{tr("홀드아웃 기간(주황 세로선 사이)의 두 그룹 전환율 차이를 확인합니다. 사전 추세와 동시 변경도 함께 점검하세요. 선의 간격만으로 광고의 인과효과를 확정할 수는 없습니다.", "Compare group conversion rates during the holdout period (between the orange vertical lines), together with pre-period trends and concurrent changes. The gap alone does not establish a causal ad effect.")}</p>
          <div className="chart-container" style={{ height: "300px" }}><canvas id="incr-suppression-chart"></canvas></div>
        </div>
      )}

      {r && (
        <div className="callout" style={{ marginTop: "14px" }}><div className="ico">i</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)", lineHeight: 1.6 }}>
          <strong>{tr("쉽게 말하면:", "In plain terms:")}</strong> {tr(<>대상 광고를 제외하도록 배정한 홀드아웃 그룹의 전환율을 비교 기준으로 삼은 <strong>증분 전환 추정치 {fmtNum(inc)}건</strong>입니다. 실제 배정·오염·추적 조건이 확인되지 않으면 탐색적 차이로 해석합니다.</>, <>Using the conversion rate of the group assigned to withhold the target ads gives an estimate of <strong>{fmtNum(inc)} incremental conversions</strong>. Treat it as an exploratory difference unless assignment, contamination and tracking conditions are verified.</>)}{r.iroas != null && <> iROAS {iRoasLabel(r.iroas)} — {spendComparison(r.iroas,locale)} {tr("마진과 다른 비용을 반영하지 않아 이익 여부를 뜻하지 않습니다.", "This excludes margins and other costs and does not establish profitability.")}</>}
        </p></div></div>
      )}
      <div className="callout warn" style={{ marginTop: "8px" }}><div className="ico">!</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)", lineHeight: 1.6 }}>
        <strong>{tr("정직하게:", "To be honest:")}</strong> {tr(<>인과 해석에는 <strong>무작위 배정</strong>뿐 아니라 관측 단위, 기간 전체의 중복 집계, 광고 노출 오염, 동시 변경과 추적 조건을 확인해야 합니다. 사전 차이가 작거나 설계 조건을 입력했다는 사실만으로 인과효과가 검증되지는 않습니다.</>, <>A causal interpretation requires checking <strong>random assignment</strong>, observation units, duplicate counts across the full period, exposure contamination, concurrent changes and tracking. A small pre-period difference or a design declaration alone does not verify causality.</>)}
      </p></div></div>
    </section>
    </>
  );
}

/* ── ②③ 전후 비교 (pre/post) ── */
function PrePostView({ csvData, direction, currency, locale = "ko", frame }) {
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  const {dateCol,numericCols,groupCols,defaultMetric,defaultGroup} =
    useMemo(() => prePostColumns(csvData, locale), [csvData,locale]);
  const restored = frame.restore?.inputs;
  const initialOptions = {preferInitial:!!restored};
  const [metricInput, setMetricCol] = useSavedToolInput("5-23", "metricCol", restored?.metricCol ?? defaultMetric, initialOptions);
  const [groupInput, setGroupCol] = useSavedToolInput("5-23", "groupCol", restored?.groupCol ?? defaultGroup, initialOptions);
  const groupCol = groupInput === "" || groupCols.includes(groupInput) ? groupInput : defaultGroup;
  const metricCol = numericCols.includes(metricInput) && metricInput !== groupCol ? metricInput
    : numericCols.find(key=>key!==groupCol) || "";
  const [adjust, setUseDiD] = useSavedToolInput("5-23", "useDiD", restored?.useDiD ?? !!defaultGroup, initialOptions);
  const useDiD = !!groupCol && adjust;
  const [controlGroup, setControlGroup] = useSavedToolInput("5-23", "controlGroup", restored?.selectedControl || "", initialOptions);
  const [treatmentGroup, setTreatmentGroup] = useSavedToolInput("5-23", "treatmentGroup", restored?.selectedTreatment || "", initialOptions);
  const groupVals = useMemo(() => groupCol ? [...new Set(csvData.raw.map(r => String(r[groupCol] ?? "").trim()).filter(Boolean))] : [], [csvData.raw, groupCol]);
  // Only explicit role names carry meaning. Neither numeric sort order nor the
  // other ID left over after a selection tells us who received the intervention.
  const explicitRole = pattern => groupVals.find(value=>pattern.test(value)) || "";
  const selectedControl = groupVals.includes(controlGroup) ? controlGroup : explicitRole(/^(control|holdout|대조군?|통제군?)$/i);
  const treatment = groupVals.includes(treatmentGroup) ? treatmentGroup : explicitRole(/^(treatment|test|exposed|처리군?|실험군?)$/i);
  const selectedTreatment = treatment !== selectedControl ? treatment : "";
  const missingRoles = Boolean(groupCol && (!selectedTreatment || (useDiD && !selectedControl)));

  const dates = useMemo(() => [...new Set((csvData.raw || []).map((r) => normalizeIncrDate(r[dateCol])).filter(Boolean))].sort(), [csvData.raw, dateCol]);
  const selectedTreatmentDates = useMemo(() => {
    const rows = csvData.raw || [];
    const treatmentRows = groupCol && selectedTreatment
      ? rows.filter((row) => String(row[groupCol]).trim() === selectedTreatment)
      : rows;
    return aggregateDailyMetric(treatmentRows, dateCol, metricCol).map((point) => point.date);
  }, [csvData.raw, groupCol, selectedTreatment, dateCol, metricCol]);
  const [cutoff, setCutoff] = useSavedToolInput("5-23", "cutoff", restored?.effCutoff || "", initialOptions);
  // 예시 데이터는 켠/끈 시점을 함께 싣는다(demoData). 사용자가 고르면 그 값이 이긴다.
  const effCutoff = dates.slice(1).includes(cutoff) ? cutoff : (isDemoData(csvData) ? csvData.designCutoff || "" : "");
  const design = useCausalDesign(`${computeAnalyzeSig(csvData)}|${direction}|${effCutoff}|${metricCol}|${groupCol}|${selectedControl}|${selectedTreatment}|${useDiD}`, false, frame.restore?.design);
  const limitations = designGuidance(design.values,false,locale);
  const chartInst = useRef(null);

  const selectedInputAudit = useMemo(() => {
    const rows = csvData.raw || [];
    const treatmentRows = groupCol && selectedTreatment
      ? rows.filter((row) => String(row[groupCol]).trim() === selectedTreatment)
      : groupCol
        ? []
        : rows;
    const controlRows = useDiD && groupCol && selectedControl
      ? rows.filter((row) => String(row[groupCol]).trim() === selectedControl)
      : [];
    const treatment = auditSelectedMetricRows(treatmentRows, dateCol, metricCol);
    const control = auditSelectedMetricRows(controlRows, dateCol, metricCol);
    return {
      treatment,
      control,
      invalidRows: treatment.invalidRows + control.invalidRows,
      invalidDateRows: treatment.invalidDateRows + control.invalidDateRows,
      invalidMetricRows: treatment.invalidMetricRows + control.invalidMetricRows,
    };
  }, [csvData.raw, groupCol, selectedTreatment, selectedControl, useDiD, dateCol, metricCol]);
  const hasInvalidSelectedRows = selectedInputAudit.invalidRows > 0;

  const result = useMemo(() => {
    if (!metricCol || !effCutoff || hasInvalidSelectedRows || missingRoles) return null;
    const rows = csvData.raw || [];
    const ctrlVal = selectedControl;
    const treatVal = selectedTreatment;
    if (useDiD && (!ctrlVal || !treatVal)) return null;
    const pick = (pred) => rows.filter(pred);
    const seriesOf = (rowsF) => {
      const daily = aggregateDailyMetric(rowsF, dateCol, metricCol);
      return {
        pre: daily.filter((point) => point.date < effCutoff),
        post: daily.filter((point) => point.date >= effCutoff),
      };
    };
    const treatRows = groupCol && treatVal ? pick((r) => String(r[groupCol]).trim() === treatVal) : rows;
    const t = seriesOf(treatRows);
    let control = null;
    if (useDiD && groupCol && ctrlVal) {
      const c = seriesOf(pick((r) => String(r[groupCol]).trim() === ctrlVal));
      if (c.pre.length && c.post.length) control = c;
    }
    return INCR_PREPOST.compute({ pre: t.pre, post: t.post, direction, control });
  }, [csvData.raw, metricCol, groupCol, selectedControl, selectedTreatment, effCutoff, dateCol, useDiD, direction, hasInvalidSelectedRows, missingRoles]);

  const isDiDBlocked = useDiD && !missingRoles && !!effCutoff && !hasInvalidSelectedRows && (!result?.did || result.did.ok !== true);
  const r = isDiDBlocked ? null : result;

  // 라인 차트 (treatment 시계열 + cutoff 마커 + pre/post 평균선)
  useEffect(() => {
    if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; }
    if (!metricCol || !effCutoff || !r) return;
    const ctx = document.getElementById("incr-prepost-chart"); if (!ctx) return;
    const rows = csvData.raw || [];
    const treatVal = selectedTreatment;
    const treatRows = groupCol && treatVal ? rows.filter((row) => String(row[groupCol]).trim() === treatVal) : rows;
    const daily = aggregateDailyMetric(treatRows, dateCol, metricCol);
    const labels = daily.map((point) => point.date);
    const vals = daily.map((point) => point.value);
    const cutoffIdx = labels.findIndex((l) => l >= effCutoff);
    const preMean = r.did?.ok ? r.did.treatPreMean : r.preMean;
    const postMean = r.did?.ok ? r.did.treatPostMean : r.postMean;
    const base = incrementalityChartOptions();
    const eventLabel = direction === "off" ? tr("광고 종료", "Advertising stopped") : tr("광고 시작", "Advertising started");
    chartInst.current = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          { label: tr(`실제 성과 · ${metricCol}`, `Observed · ${metricCol}`), data: vals, borderColor: CHART_THEME.secondary, backgroundColor: "transparent", pointRadius: 0, borderWidth: 2, tension: 0.15 },
          { label: tr("전환 전 평균", "Before-change average"), data: labels.map((_, i) => (i < cutoffIdx ? preMean : null)), borderColor: CHART_THEME.muted, backgroundColor: "transparent", borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 },
          { label: tr("전환 후 평균", "After-change average"), data: labels.map((_, i) => (i >= cutoffIdx ? postMean : null)), borderColor: CHART_THEME.muted, backgroundColor: "transparent", borderDash: [2, 4], pointRadius: 0, borderWidth: 1.5 },
        ],
      },
      options: {
        ...base,
        plugins: { ...base.plugins, tooltip: { ...base.plugins.tooltip,
          callbacks: { label: (c) => `${c.dataset.label}: ${fmtNum(c.parsed.y)}` },
        } },
        scales: { ...base.scales, y: { ...base.scales.y,
          ticks: { ...base.scales.y.ticks, callback: (value) => fmtNum(value) },
          title: { display: true, text: metricCol, color: CHART_THEME.muted },
        } },
      },
      plugins: [interventionMarkers([[cutoffIdx, eventLabel]])],
    });
    requestAnimationFrame(() => chartInst.current && chartInst.current.resize());
    return () => { if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; } };
  }, [csvData.raw, metricCol, groupCol, selectedTreatment, effCutoff, dateCol, r, direction, tr]);

  const setupFocus = useSetupFocus();
  if (!numericCols.length) return <>{frame.expanded}<div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("성과 지표(숫자) 컬럼이 필요합니다", "A performance metric (numeric) column is required")}</strong><p>{tr("date + 숫자 지표 컬럼이 있는 CSV를 올리세요.", "Upload a CSV with a date column plus a numeric metric column.")}</p></div></div></>;

  const delta = r?.delta;
  const isDiD = r?.did?.ok === true;
  const effVal = isDiD ? r.did.didDelta : delta;
  const displayPreMean = isDiD ? r.did.treatPreMean : r?.preMean;
  const displayPostMean = isDiD ? r.did.treatPostMean : r?.postMean;
  const displayPreN = isDiD ? r.did.pairedPreN : r?.nPre;
  const displayPostN = isDiD ? r.did.pairedPostN : r?.nPost;
  const totalEffect = isDiD ? r.did.incrementalTotal : r?.incrementalTotal;
  const difference = isDiD ? didReadout(r.did, locale) : null;
  const unmatchedDateCount = isDiD ? (r.did.unmatchedTreatmentDates || 0) + (r.did.unmatchedControlDates || 0) : 0;
  const lost = direction === "off";
  const sigP = isDiD ? (r?.did?.sig?.pValue ?? null) : (r?.sig?.pValue ?? r?.sig?.p ?? null);
  const hasSignificance = Number.isFinite(sigP);
  const sig = hasSignificance && sigP < 0.05;
  const confirmedLoss = lost && effVal < 0 && sig;
  const confirmedGain = !lost && effVal > 0 && sig;
  const good = confirmedLoss || confirmedGain;

  // 결론 카드 props + 다운로드(계산된 인사이트). 엔진 결과 재사용.
  const card = r && (() => {
    const change = `${effVal >= 0 ? "+" : ""}${fmtNum(effVal, 1)}`;
    const headline = limitations.blocked
      ? (difference?.text || tr("전환 전후 일평균 변화는 "+change+"입니다.","The observed daily change is "+change+".")) +
        tr(" 설계 조건상 탐색용 수치입니다."," Design limits make this exploratory.")
      : difference
      ? tr(
          (lost ? "광고 종료 전후 " : "광고 시작 전후 ") + difference.text + (design.ready
            ? " 이 차이만으로 인과효과를 확정할 수 없습니다." : " 비교 조건을 확인하기 전에는 탐색용 수치입니다."),
          (lost ? "Around shutdown, " : "Around launch, ") + difference.text.replace(/^Daily/, "daily") + (design.ready
            ? " This does not establish causation." : " Treat this as exploratory until the comparison is confirmed."),
        )
      : !design.ready
      ? tr(`${lost ? "끈" : "켠"} 뒤 일평균이 ${change} 변했지만, 비교 조건을 확인하기 전에는 탐색용 수치입니다.`, `The daily average changed by ${change} after turning it ${lost ? "off" : "on"}, but treat it as exploratory until the comparison is confirmed.`)
      : !sig
      ? tr(`전환 뒤 일평균이 ${change} 변했습니다. 현재 표본만으로 전환의 효과를 확정할 수 없습니다${isDiD ? " (대조군 자연변화 제거)" : ""}.`, `The daily average changed by ${change} after the switch. The current sample does not establish an effect of the switch${isDiD ? " (control's natural change removed)" : ""}.`)
      : lost
        ? effVal < 0
          ? tr(`끈 뒤 일평균이 ${change} 변했습니다 — 종료와 연관된 손실 후보입니다${isDiD ? " (대조군 자연변화 제거)" : ""}.`, `After turning it off, the daily average changed by ${change} — a candidate loss associated with the shutdown${isDiD ? " (control's natural change removed)" : ""}.`)
          : tr(`끈 뒤 일평균이 ${change} 변했습니다 — 종료로 인한 손실은 확인되지 않습니다${isDiD ? " (대조군 자연변화 제거)" : ""}.`, `After turning it off, the daily average changed by ${change} — a shutdown loss is not supported${isDiD ? " (control's natural change removed)" : ""}.`)
        : effVal > 0
          ? tr(`켠 뒤 일평균이 ${change} 변했습니다 — 신규 실행과 연관된 증가 후보입니다${isDiD ? " (대조군 자연변화 제거)" : ""}.`, `After turning it on, the daily average changed by ${change} — a candidate increase associated with the launch${isDiD ? " (control's natural change removed)" : ""}.`)
          : tr(`켠 뒤 일평균이 ${change} 변했습니다 — 신규 실행에 의한 증가는 확인되지 않습니다${isDiD ? " (대조군 자연변화 제거)" : ""}.`, `After turning it on, the daily average changed by ${change} — a launch-driven increase is not supported${isDiD ? " (control's natural change removed)" : ""}.`);
    const points = limitations.reasons.map(text=>({cls:"muted",text}));
    points.push({ cls: sig && !limitations.blocked ? "good" : "muted", text: sig
      ? tr(`통계적으로 유의합니다 (${formatExperimentP(sigP,true)}).`, `Statistically significant (${formatExperimentP(sigP,true)}).`)
      : hasSignificance
        ? tr(`현재 표본에서는 통계적으로 유의하지 않습니다 (p=${sigP.toFixed(3)}) — 사전 계획한 기간·표본까지만 유지한 뒤 재판정하세요.`, `The current sample is not statistically significant (p=${sigP.toFixed(3)}). Continue only to the pre-planned duration or sample size, then reassess.`)
        : tr("공통 날짜와 변동이 부족해 유의성을 추정할 수 없습니다.", "Significance cannot be estimated because there are too few common dates or too little variation.") });
    if (isDiD) points.push({ cls: unmatchedDateCount > 0 ? "muted" : "good", text: tr(`DiD는 공통 날짜만 매칭했습니다 (전 ${r.did.pairedPreN}일 · 후 ${r.did.pairedPostN}일)${unmatchedDateCount > 0 ? `; 매칭되지 않은 그룹-날짜 ${unmatchedDateCount}개는 제외했습니다.` : "."}`, `DiD matched common dates only (${r.did.pairedPreN} pre · ${r.did.pairedPostN} post)${unmatchedDateCount > 0 ? `; ${unmatchedDateCount} unmatched group-date entries were excluded.` : "."}`) });
    if (isDiD) points.push({ cls: "muted", text: tr(`사전추세 위반은 발견되지 않았습니다 (격차 기울기 ${fmtNum(r.did.pretrend.slopePerDay, 2)}/일 · p=${r.did.pretrend.pValue.toFixed(3)}). 이는 평행추세를 증명하는 검정은 아닙니다.`, `No pretrend violation was detected (gap slope ${fmtNum(r.did.pretrend.slopePerDay, 2)}/day · p=${r.did.pretrend.pValue.toFixed(3)}). This does not prove parallel trends.`) });
    if (!isDiD) points.push({ cls: "muted", text: tr("대조군을 넣어 DiD로 보정하면 계절·추세 영향을 줄일 수 있습니다.", "Adding a control group (DiD) reduces seasonality/trend effects.") });
    points.push({ cls: "muted", text: tr("무작위 실험이 아니면 인과를 단정하지 마세요.", "Don't assert causality unless this was a randomized experiment.") });
    const stats = difference?.stats || [
      { label: tr("전환 전 평균(일)", "Pre avg (daily)"), value: fmtNum(displayPreMean, 1), detail: tr(`${displayPreN}일 기준`, `${displayPreN} days`) },
      { label: tr("전환 후 평균(일)", "Post avg (daily)"), value: fmtNum(displayPostMean, 1), detail: tr(`${displayPostN}일 기준`, `${displayPostN} days`) },
      { label: isDiD ? tr("순효과 Δ (DiD)", "Net Δ (DiD)") : tr("변화 Δ(일)", "Change Δ (daily)"), value: (effVal >= 0 ? "+" : "") + fmtNum(effVal, 1), detail: isDiD ? tr("대조군 변화 제거 · 하루", "Control-adjusted · daily") : tr("처리군 하루 평균 차이", "Treatment daily average difference") },
      { label: lost ? tr("총 손실(기간)", "Total loss") : tr("총 증분(기간)", "Total incremental"), value: (totalEffect >= 0 ? "+" : "") + fmtNum(totalEffect, 0) },
    ];
    const csvRows = [
      ...designEvidenceTable(design.values, design.ready).rows,
      ...stats.map(stat=>[stat.label, [stat.value, stat.detail].filter(Boolean).join(" · ")]),
      [tr("유의성 p", "Significance p"), hasSignificance ? formatExperimentP(sigP) : tr("추정 불가", "Not estimable")],
      [tr("전환 시점", "Cutoff date"), effCutoff],
      [tr("방법", "Method"), isDiD ? "DiD" : (lost ? tr("종료 전후", "Shutdown pre/post") : tr("신규 전후", "Launch pre/post"))],
    ];
    if (isDiD) {
      csvRows.push([tr("공통 날짜(전/후)", "Common dates (pre/post)"), `${r.did.pairedPreN}/${r.did.pairedPostN}`]);
      csvRows.push([tr("사전추세 검사", "Pretrend check"), tr(`위반 미탐지 (기울기 ${fmtNum(r.did.pretrend.slopePerDay, 2)}/일, p=${r.did.pretrend.pValue.toFixed(4)})`, `No violation detected (slope ${fmtNum(r.did.pretrend.slopePerDay, 2)}/day, p=${r.did.pretrend.pValue.toFixed(4)})`)]);
    }
    const csv = buildSummaryCsv(tr(["지표", "값"], ["Metric", "Value"]), csvRows);
    const text =
      (lost ? tr("# 증분 분석 — 종료(전후) 요약\n\n", "# Incrementality — Shutdown (pre/post) summary\n\n") : tr("# 증분 분석 — 신규 켜기(전후) 요약\n\n", "# Incrementality — New launch (pre/post) summary\n\n")) +
      `${headline}\n\n` +
      csvRows.map(([k, v]) => `- ${k}: ${v}`).join("\n") + "\n\n" +
      points.map((p) => `- ${p.text}`).join("\n") + "\n";
    return { tone: good ? "good" : "neutral", headline, points, stats, csv, text };
  })();
  const decisionDates = isDiD
    ? [...(r?.did?.commonPreDates || []), ...(r?.did?.commonPostDates || [])]
    : selectedTreatmentDates;
  const decisionSourcePeriod = r && decisionDates.length
    ? tr(
        `${decisionDates[0]} ~ ${decisionDates[decisionDates.length - 1]} · 전환 시점 ${effCutoff}`,
        `${decisionDates[0]} ~ ${decisionDates[decisionDates.length - 1]} · cutoff ${effCutoff}`,
      )
    : "";
  const decisionEffect = Number.isFinite(effVal) ? `${effVal >= 0 ? "+" : ""}${fmtNum(effVal, 1)}` : "";
  // 식별된 DiD는 제한 재검증만, 단순 전후는 대조군을 추가한 DiD 재검증만 제안한다.
  // 임의 성과 컬럼의 값을 증분 전환 baseline으로 추론하지 않으므로 baseline은 비운다.
  const decisionPrefill = r && decisionSourcePeriod && decisionEffect
    ? isDiD
      ? {
          conclusion: tr(
            decisionSourcePeriod + " · " + metricCol + "에서 " + difference.text + " 이 차이만으로 인과효과를 확정할 수 없습니다.",
            decisionSourcePeriod + " · " + metricCol + " observed in the two groups. " + difference.text + " This is not a confirmed causal effect.",
          ),
          action: tr(
            "같은 대조군과 사전 정의한 전환 시점으로 후속 DiD를 재검증한다 (현재 "+decisionEffect+"/일)",
            "Keep the same control and pre-specified cutoff, then revalidate DiD over a limited follow-up window (currently "+decisionEffect+" per day)",
          ),
          hypothesis: tr(
            `후속 DiD에서도 ${metricCol} 순효과가 현재와 같은 방향이면 재현 가능한 신호로 볼 수 있을 것이다`,
            `A follow-up DiD showing the same direction for net ${metricCol} would support a reproducible signal`,
          ),
          metric: tr(metricCol+" 일평균 변화의 차이 (DiD)", metricCol+" daily difference in differences (DiD)"),
          baseline: "",
          sourcePeriod: decisionSourcePeriod,
          reviewQuestion: tr(
            "후속 DiD에서 사전추세 위반 없이 현재 변화의 차이("+decisionEffect+"/일)와 같은 방향이 관측됐는가?",
            "Without a pretrend violation, did follow-up DiD match the direction of "+decisionEffect+" per day?",
          ),
        }
      : {
          conclusion: tr(
            `${decisionSourcePeriod} 단순 전후 비교에서 ${metricCol} 일평균 변화 ${decisionEffect}가 관측됐지만 대조군이 없어 인과효과로 해석할 수 없습니다.`,
            `The simple pre/post comparison for ${decisionSourcePeriod} observed a ${decisionEffect} change in daily average ${metricCol}, but it cannot be interpreted causally without a control.`,
          ),
          action: tr(
            "변경하지 않은 대조군을 추가하고 같은 전환 시점으로 DiD를 재검증한다",
            "Add an unchanged control group and revalidate with DiD using the same cutoff",
          ),
          hypothesis: tr(
            `대조군의 공통 변화를 제거한 뒤에도 ${metricCol} 변화 방향이 남는지 확인한다`,
            `Check whether the direction of ${metricCol} remains after removing the control group's common change`,
          ),
          metric: tr(`${metricCol} 순효과 (DiD 재검증)`, `${metricCol} net effect (DiD revalidation)`),
          baseline: "",
          sourcePeriod: decisionSourcePeriod,
          reviewQuestion: tr(
            "DiD 재검증에서 사전추세 위반 없이 같은 방향의 순효과가 남았는가?",
            "After DiD revalidation, did the same net-effect direction remain without a pretrend violation?",
          ),
        }
    : null;
  const blockedState = !effCutoff
    ? "missing_cutoff"
    : hasInvalidSelectedRows
      ? "invalid_rows"
      : isDiDBlocked
        ? "identification_failed"
        : !r
          ? "insufficient_periods"
          : null;

  const comparisonControls = (
    <div className="incr-prepost-setup">
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <Field label={tr("성과 지표", "Performance metric")}><select className="map-select" value={metricCol} onChange={(e) => setMetricCol(e.target.value)}>{numericCols.filter(c=>c!==groupCol).map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
          <Field label={tr(`전환 시점 (${direction === "off" ? "끈" : "켠"} 날)`, `Cutoff date (day turned ${direction === "off" ? "off" : "on"})`)}>
            <select className="map-select" value={effCutoff} onChange={(e) => setCutoff(e.target.value)}>
              <option value="">{tr("운영 기록에서 선택", "Select from operations record")}</option>
              {dates.slice(1).map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          {groupCols.length > 0 && (
            <>
              <Field label={tr("그룹 컬럼 (대조군)", "Group column (control)")}><select className="map-select" value={groupCol} onChange={(e) => { const next = e.target.value; setGroupCol(next); setControlGroup(""); setTreatmentGroup(""); setUseDiD(!!next); }}><option value="">{tr("(없음)", "(none)")}</option>{groupCols.filter(c=>c!==metricCol).map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>
              {groupCol && <Field label={tr("대조군 값", "Control value")}><select className="map-select" value={selectedControl || ""} onChange={(e) => setControlGroup(e.target.value)}><option value="">{tr("선택", "Select")}</option>{groupVals.map((g) => <option key={g} value={g}>{g}</option>)}</select></Field>}
              {groupCol && <Field label={tr("처리군 값", "Treatment value")}><select className="map-select" value={selectedTreatment || ""} onChange={(e) => setTreatmentGroup(e.target.value)}><option value="">{tr("선택", "Select")}</option>{groupVals.filter((g) => g !== selectedControl).map((g) => <option key={g} value={g}>{g}</option>)}</select></Field>}
              <label style={{ fontSize: "var(--fs-xs)", display: "flex", alignItems: "center", gap: "6px" }}><input type="checkbox" checked={useDiD} onChange={(e) => setUseDiD(e.target.checked)} disabled={!groupCol} /> {tr("DiD (대조군으로 공통 변화 보정)", "DiD (adjust common change with a control)")}</label>
            </>
          )}
        </div>
        <p style={{ margin: "9px 0 0", fontSize: "var(--fs-xs)", lineHeight: 1.5, color: "var(--text-muted)" }}>{tr(`전환 시점은 결과 차트를 보기 전에 캠페인 운영 기록에 적힌 실제 시작일 또는 종료일로 지정하세요. 같은 날짜에 여러 행이 있으면 일별 합계로 먼저 집계합니다. DiD는 공통 개입 전 날짜가 최소 ${INCR_PREPOST_CONTRACT.minPretrendDates}일 필요합니다.`, `Set the cutoff from the actual launch or shutdown date in the campaign operations record before viewing the outcome chart. Multiple rows on the same date are aggregated to a daily total first. DiD requires at least ${INCR_PREPOST_CONTRACT.minPretrendDates} common pre-intervention dates.`)}</p>
    </div>
  );
  const folded = (Boolean(card) || setupFocus.settingsOpen) && !setupFocus.focused;
  const directionWord = direction === "off" ? tr("끈 날", "turned off") : tr("켠 날", "turned on");

  return (
    <>
      {folded
        ? <ReportContext locale={locale} onOpenChange={setupFocus.setSettingsOpen} dialogTitle={tr("데이터와 비교 설정", "Data and comparison settings")} parts={[
          ...frame.parts,
          { text: metricCol },
          { text: effCutoff ? `${directionWord} ${effCutoff}` : tr("전환 시점 미지정", "Cutoff not set") },
          { text: isDiD ? tr(`대조군 ${selectedControl} 대비(DiD)`, `vs control ${selectedControl} (DiD)`) : tr("대조군 없음", "No control group") },
        ]}>{frame.controls}{comparisonControls}</ReportContext>
        : frame.expanded}
      <CausalDesignCheck design={design} locale={locale} />
      {blockedState && (
        <AnalysisBlockedTelemetry
          toolId="5-23"
          source={isDemoData(csvData) ? "demo" : csvData?.importSource || "csv"}
          state={blockedState}
          signature={`prepost|${direction}|${dates.indexOf(effCutoff)}|${numericCols.indexOf(metricCol)}|${useDiD ? 1 : 0}|${csvData?.raw?.length || 0}`}
          rowCount={csvData?.raw?.length || 0}
          analysisType="incrementality"
          locale={locale}
        />
      )}
      {!folded && <section className="block" style={{ marginBottom: "12px" }} {...setupFocus.focusProps}>
        <h2 className="section-title">{tr("비교 설정", "Comparison settings")}</h2>
        {comparisonControls}
      </section>}

      {!effCutoff && (
        <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("전환 시점을 먼저 지정하세요", "Specify the cutoff date first")}</strong><p>{tr("데이터 중간 날짜를 자동으로 고르거나 결과가 크게 달라지는 날짜를 사후 선택하지 않습니다. 운영 기록에 남은 실제 날짜를 선택해야 분석합니다.", "The tool does not auto-select the middle date or retrospectively choose a date with the largest outcome change. Select the actual date recorded in operations before analysis runs.")}</p></div></div>
      )}

      {hasInvalidSelectedRows && (
        <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("선택한 데이터에 사용할 수 없는 행이 있어 분석을 중단했습니다", "Analysis stopped because the selected data contains unusable rows")}</strong><p>{tr(`총 ${selectedInputAudit.invalidRows.toLocaleString()}행입니다 (잘못된 날짜 ${selectedInputAudit.invalidDateRows.toLocaleString()}행 · 비어 있거나 숫자가 아닌 지표 ${selectedInputAudit.invalidMetricRows.toLocaleString()}행; 처리군 ${selectedInputAudit.treatment.invalidRows.toLocaleString()}행 · 대조군 ${selectedInputAudit.control.invalidRows.toLocaleString()}행). 값을 고치기 전에는 결과·차트·다운로드를 만들지 않습니다.`, `${selectedInputAudit.invalidRows.toLocaleString()} row(s) are affected (invalid date: ${selectedInputAudit.invalidDateRows.toLocaleString()} · blank or non-numeric metric: ${selectedInputAudit.invalidMetricRows.toLocaleString()}; treatment: ${selectedInputAudit.treatment.invalidRows.toLocaleString()} · control: ${selectedInputAudit.control.invalidRows.toLocaleString()}). No result, chart, or download is produced until these values are fixed.`)}</p></div></div>
      )}

      {missingRoles && (
        <div className="callout warn" role="status"><div className="body">
          <strong>{useDiD ? tr("대조군과 처리군을 각각 지정하세요.", "Select both control and treatment.")
            : tr("처리군을 지정하세요.", "Select the treatment group.")}</strong>
          <p>{tr("그룹 번호만으로 광고 노출 여부를 판단할 수 없어요. 운영 기록을 확인하세요.",
            "Group IDs do not tell us who was exposed. Check the experiment record.")}</p>
        </div></div>
      )}

      {effCutoff && !missingRoles && !hasInvalidSelectedRows && !isDiDBlocked && !r && (
        <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("전환 전·후에 모두 유효한 관측이 필요합니다", "Valid observations are required both before and after the cutoff")}</strong><p>{tr("선택한 지표와 전환 시점을 확인하세요. 한쪽 기간이 비어 있으면 결과를 만들지 않습니다.", "Check the selected metric and cutoff date. No result is produced when either side of the cutoff is empty.")}</p></div></div>
      )}

      {isDiDBlocked && (
        <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("DiD를 추정할 수 없습니다 (NOT_IDENTIFIED)", "DiD cannot be estimated (NOT_IDENTIFIED)")}</strong><p>{result?.did?.reason === "pretrend_violation"
          ? tr(`개입 전 처리군−대조군 격차가 시간에 따라 유의하게 움직였습니다 (공통 ${result.did.pretrend.n}일 · 일별 기울기 ${fmtNum(result.did.pretrend.slopePerDay, 2)} · p=${result.did.pretrend.pValue.toFixed(4)}). 평행추세 가정이 깨져 결론·차트·다운로드를 차단합니다.`, `The treatment-control gap changed significantly before the intervention (${result.did.pretrend.n} common dates · slope ${fmtNum(result.did.pretrend.slopePerDay, 2)} per day · p=${result.did.pretrend.pValue.toFixed(4)}). The parallel-trends assumption fails, so the conclusion, chart, and downloads are blocked.`)
          : result?.did?.reason === "insufficient_pretrend_dates"
            ? tr(`평행추세를 검사하려면 공통 개입 전 날짜가 최소 ${INCR_PREPOST_CONTRACT.minPretrendDates}일 필요합니다. 현재 ${result.did.pretrend.n}일이므로 결론·차트·다운로드를 차단합니다.`, `At least ${INCR_PREPOST_CONTRACT.minPretrendDates} common pre-intervention dates are required to check parallel trends. Only ${result.did.pretrend.n} are available, so the conclusion, chart, and downloads are blocked.`)
            : result?.did?.reason === "pretrend_not_estimable" ? tr("공통 개입 전 날짜는 있지만 격차 추세의 불확실성을 안정적으로 계산할 수 없습니다. 결론·차트·다운로드를 차단합니다.", "Common pre-intervention dates exist, but uncertainty in the gap trend cannot be estimated reliably. The conclusion, chart, and downloads are blocked.") : tr("전환 전·후 각각에 처리군과 대조군이 함께 존재하는 같은 날짜가 필요합니다. 누락일을 배열 순서로 억지 매칭하지 않으며, 공통 날짜가 없으면 결론·차트·다운로드를 차단합니다.", "Treatment and control must share calendar dates in both the pre- and post-periods. Missing dates are never force-matched by array position; the conclusion and downloads remain blocked when common dates are unavailable.")}</p></div></div>
      )}

      {r && (
        <section className="block incr-prepost-result" id="s-incr-result">
          <h2 className="section-title">{lost ? tr("광고 종료 영향", "After advertising stops") : tr(confirmedGain ? "신규 임팩트 (증가 후보)" : "신규 실행 후 변화", confirmedGain ? "New-launch impact (increase candidate)" : "Post-launch change")}</h2>
          {card && (
            <ResultActionCard
              coreFigure={<div className="incr-prepost-chart">
                <div className="incr-prepost-interval" aria-label={tr("변화 추정 범위", "Estimated change interval")}>
                  <span>{isDiD ? tr("하루 변화의 차이(DiD) 95% 신뢰구간", "95% confidence interval for daily DiD") : tr("일평균 변화의 95% 신뢰구간", "95% confidence interval for daily change")}</span>
                  <strong>{Number.isFinite((isDiD ? r.did.sig : r.sig)?.ciLow95) && Number.isFinite((isDiD ? r.did.sig : r.sig)?.ciHigh95)
                    ? `${fmtNum((isDiD ? r.did.sig : r.sig).ciLow95, 1)} ~ ${fmtNum((isDiD ? r.did.sig : r.sig).ciHigh95, 1)}`
                    : tr("추정 불가", "Not estimable")}</strong>
                </div>
                <FigureHead level={3} title={lost ? tr("날짜별 성과 — 광고 종료 전후", "Daily outcomes — before and after advertising stops") : tr("날짜별 성과 — 광고 시작 전후", "Daily outcomes — before and after advertising starts")} target={() => document.getElementById("incr-prepost-chart")} fileName="incrementality_pre_post" locale={locale} />
                <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", margin: "0 0 8px" }}>{tr("주황 세로선은 광고 시작·종료 시점입니다. 초록 실선은 실제 성과, 회색 점선은 처리군의 전후 평균입니다.", "The amber line marks the advertising change. The green line shows observed outcomes; gray dashed lines show treatment-group averages before and after.")}{isDiD && <> {tr("평균선은 대조군을 보정한 순효과와 다릅니다.", "These averages are not the control-adjusted net effect.")}</>}</p>
                <div className="chart-container" style={{ height: "300px" }}><canvas id="incr-prepost-chart"></canvas></div>
              </div>}
              pointsContent={<PrePostEvidence locale={locale} points={card.points} figure={Number.isFinite(effVal) && <ToolCoreFigure embedded
                figure={effectIntervalFigure({
                  id: "prepost-effect",
                  question: lost ? tr("광고 종료 전후의 변화", "Change after stopping advertising") : tr("광고 시작 전후의 변화", "Change after starting advertising"),
                  rows: [{
                    entity: isDiD ? tr("하루 변화의 차이(DiD)", "Daily difference in differences (DiD)") : tr("변화 Δ (하루 평균)", "Change Δ (daily average)"),
                    estimate: effVal,
                    low: (isDiD ? r.did.sig : r.sig)?.ciLow95 ?? null,
                    high: (isDiD ? r.did.sig : r.sig)?.ciHigh95 ?? null,
                  }],
                  unit: "count",
                  goodDirection: lost ? "down" : "up",
                  withheld: !design.ready,
                })}
                locale={locale}
                downloadName="incrementality_prepost_effect"
              />} />}
              toolId="5-23"
              locale={locale}
              analysisKey={`${Object.values(design.values).join(":")}|prepost|${direction}|${csvData.raw?.length || 0}|${csvData.headers?.length || 0}|${dates.indexOf(effCutoff)}|${numericCols.indexOf(metricCol)}|${groupCols.indexOf(groupCol)}|${groupVals.indexOf(selectedControl)}|${groupVals.indexOf(selectedTreatment)}|${useDiD ? 1 : 0}`}
              analysisType="incrementality"
              scopeEvidence={{ periods: [
                { id: "before", start: decisionDates.find(date => date < effCutoff), end: decisionDates.filter(date => date < effCutoff).at(-1) },
                { id: "after", start: decisionDates.find(date => date >= effCutoff), end: decisionDates.at(-1) },
              ] }}
              resultState={design.ready && sig ? "ready" : "inconclusive"}
              trackAnalysisStart
              tone={design.ready ? card.tone : "neutral"}
              title={lost ? tr(confirmedLoss ? "결론 — 종료와 연관된 손실 후보" : "결론 — 종료 후 관측 변화", confirmedLoss ? "Conclusion — loss candidate after shutdown" : "Conclusion — observed post-shutdown change") : tr(confirmedGain ? "결론 — 신규 실행과 연관된 증가 후보" : "결론 — 신규 실행 후 관측 변화", confirmedGain ? "Conclusion — increase candidate after launch" : "Conclusion — observed post-launch change")}
              headline={card.headline}
              points={card.points}
              stats={card.stats}
              workbookExport={() => ({
                calculationMode: "exact_after_preprocessing",
                calculationTables: [designEvidenceTable(design.values, design.ready), {
                  name: "PREPOST_INCREMENTALITY",
                  title: tr("전후·DiD 증분 계산", "Pre/post and DiD incrementality calculation"),
                  note: tr("공통 날짜 집계 입력에서 처리군 변화·대조군 변화·순효과·기간 합계를 수식으로 재현", "Recalculates treatment change, control change, net effect, and period total from common-date aggregate inputs"),
                  rows: [
                    ["is_did", "treatment_pre_mean_input", "treatment_post_mean_input", "control_pre_mean_input", "control_post_mean_input", "post_periods_input", "treatment_delta", "control_delta", "net_effect", "period_total_effect", "significance_p_engine"],
                    [
                      isDiD ? 1 : 0,
                      displayPreMean ?? 0,
                      displayPostMean ?? 0,
                      isDiD ? r.did.ctrlPreMean : 0,
                      isDiD ? r.did.ctrlPostMean : 0,
                      displayPostN || 0,
                      { formula: "=C2-B2" },
                      { formula: "=IF(A2=1,E2-D2,0)" },
                      { formula: "=G2-H2" },
                      { formula: "=I2*F2" },
                      Number.isFinite(sigP) ? sigP : "",
                    ],
                  ],
                }],
                method: {
                  name: isDiD ? "difference-in-differences" : "pre-post",
                  version: "incrementality-prepost",
                  assumptions: [tr("전후 평균은 현재 컷오프와 공통 날짜 매칭을 반영한 전처리 입력입니다.", "Pre/post means are preprocessing inputs reflecting the current cutoff and common-date matching.")],
                  limitations: [tr("단순 전후는 계절성·추세와 섞일 수 있고, DiD도 평행추세를 증명하지 않습니다. 유의성은 엔진 출력입니다.", "Simple pre/post can mix seasonality and trend; DiD does not prove parallel trends. Significance is an engine output.")],
                },
              })}
              onOpenProjects={() => frame.remember({metricCol,groupCol,selectedControl,selectedTreatment,effCutoff,useDiD}, design, Boolean(decisionPrefill))}
              decisionReview={Boolean(decisionPrefill)}
              decisionPrefill={design.ready ? decisionPrefill : null}
              analysisDetails={
                <AnalysisDetails
                  locale={locale}
                  statusLabel={!hasSignificance ? tr("유의성 추정 불가", "Significance not estimable") : sig ? tr("유의", "Significant") : tr("비유의", "Not significant")}
                  statusTone={sig ? "good" : "neutral"}
                  metric={isDiD ? tr("하루 변화의 차이(DiD)", "Daily difference in differences (DiD)") : tr("전후 변화 Δ", "Pre/post change Δ")}
                  unit={metricCol + tr(" · 일평균과 기간 합계", " · daily mean and period total")}
                  meaning={tr("전후 비교 또는 대조군 보정(DiD) — 자동 인과 확정 아님", "Pre/post comparison or control-adjusted DiD — not automatically causal")}
                  sampleSize={{ label: tr("전·후 표본", "Pre / post sample"), value: `${displayPreN} / ${displayPostN}`, detail: isDiD ? tr("처리·대조 공통 관측일", "Common treatment-control dates") : tr("관측 일수", "Observed days") }}
                  interval={hasSignificance ? { label: tr("유의성", "Significance"), value: `p=${sigP.toFixed(4)}` } : null}
                  scope={`${effCutoff} (${lost ? tr("종료", "shutdown") : tr("시작", "launch")})`}
                  method={isDiD ? "DiD" : lost ? tr("종료 전후", "Shutdown pre/post") : tr("신규 전후", "Launch pre/post")}
                  version="incrementality-prepost"
                  cachePolicy={tr("브라우저 메모리 전용", "In-memory browser cache only")}
                  warnings={[
                    ...(!isDiD ? [tr("단순 전후 비교는 계절성·추세·프로모션과 섞일 수 있습니다.", "Simple pre/post comparisons can mix seasonality, trend, and promotions.")] : []),
                    ...(isDiD && unmatchedDateCount > 0 ? [tr(`처리군·대조군의 공통 날짜만 사용했고, 매칭되지 않은 그룹-날짜 ${unmatchedDateCount}개는 제외했습니다.`, `Only common treatment-control dates were used; ${unmatchedDateCount} unmatched group-date entries were excluded.`)] : []),
                    ...(isDiD ? [tr(`개입 전 공통 ${r.did.pretrend.n}일의 실제 날짜 간격으로 처리군−대조군 격차 추세를 검사했습니다. 유의한 위반은 없었지만 평행추세가 증명된 것은 아닙니다.`, `The treatment-control gap trend was checked over ${r.did.pretrend.n} common pre-intervention dates using actual calendar spacing. No significant violation was detected, but parallel trends are not proven.`)] : []),
                    tr("사전 MDE·검정력이 없으면 검정력을 역산하지 않습니다. 단순 전후는 증거 수준이 낮고 DiD/무작위 홀드아웃이 더 강합니다.", "Without a pre-specified MDE and target power, post-hoc power is not back-calculated. Simple pre/post evidence is weaker than DiD or randomized holdout evidence."),
                  ]}
                />
              }
              download={
                <DownloadHub
                  toolId="5-23"
                  locale={locale}
                  label={tr("결과 받기", "Download")}
                  align="right"
                  items={[
                    { icon: "⬇", analyticsType: "csv", label: tr("증분 요약 (CSV)", "Summary (CSV)"), desc: tr("전후 평균·Δ·유의성", "Pre/post avg, Δ, significance"), onSelect: () => dlCsv(card.csv, lost ? "incrementality_shutdown" : "incrementality_launch") },
                    { icon: "⬇", analyticsType: "text", label: tr("증분 요약 (텍스트)", "Summary (text)"), desc: tr("결론·지표·주의", "Conclusion, metrics, caveats"), onSelect: () => downloadText(card.text, lost ? "incrementality_shutdown" : "incrementality_launch", "md", locale) },
                  ]}
                />
              }
            />
          )}

        </section>
      )}
    </>
  );
}

function PrePostEvidence({ locale, points, figure }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const en = locale === "en";
  const title = en ? "Analysis evidence" : "분석 근거";
  return <>
    <div className="incr-prepost-evidence">
      <p>{en ? "An observed change, not a confirmed causal effect. Review the study conditions before acting." : "관측된 변화이며 인과효과 확정은 아닙니다. 실행 전 비교 조건을 확인하세요."}</p>
      <button ref={triggerRef} type="button" className="btn" aria-haspopup="dialog" onClick={() => setOpen(true)}>{en ? "View analysis evidence" : "분석 근거 보기"}</button>
    </div>
    <ModalDialog open={open} onClose={() => setOpen(false)} returnFocusRef={triggerRef} ariaLabel={title} overlayClassName="csv-guide-overlay" panelClassName="csv-guide-modal">
      <div className="csv-guide-modal-head">
        <strong>{title}</strong>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>{en ? "Close" : "닫기"}</button>
      </div>
      <div className="csv-guide-modal-body incr-prepost-evidence-body">
        {figure}
        <ul>{points.map((point, index) => <li key={index}>{point.text}</li>)}</ul>
      </div>
    </ModalDialog>
  </>;
}

function Stat({ label, value, hint, color }) {
  return (
    <div className="ab-stat">
      <div className="ab-stat-label">{label}</div>
      <div className="ab-stat-value tnum" style={color ? { color } : undefined}>{value}</div>
      {hint && <div className="ab-stat-hint">{hint}</div>}
    </div>
  );
}
function Field({ label, children }) {
  return (
    <div className="ab-field" style={{ minWidth: "160px" }}>
      <label style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", display: "block", marginBottom: "4px" }}>{label}{children}</label>
    </div>
  );
}
