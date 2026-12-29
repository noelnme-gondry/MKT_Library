"use client";
import PlotRows from "@/components/ds/PlotRows";
import RecipeBlock from "@/components/ds/RecipeBlock";
import { useSavedToolInput } from "@/lib/analysis-settings/useSavedToolInput";
import { rememberExperiment, returningAnalysis } from "@/lib/incrementalityReturn";
import { isDemoData } from "@/lib/dataOrigin";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import PillGroup from "@/components/ds/PillGroup";
import Link from "next/link";
import Chart from "@/utils/chartGlobals";
import { useAppStore, TOOL_GROUP } from "@/store/useDataStore";
import { STATS } from "@/utils/abTestMath";
import { readExperimentCounts, posteriorDirection, participantBudget, binaryReadout,
  reviewExperimentRows, describeExperimentIssues, armFlagHint, formatExperimentP } from "@/lib/experimentReadout";
import CsvUploader from "@/components/CsvUploader";
import { getMappedRows } from "@/utils/dashboardAggregator";
import DataTable from "@/components/ds/DataTable";
import ResultActionCard from "@/components/ds/ResultActionCard";
import InfoPopover from "@/components/ds/InfoPopover";
import DownloadHub from "@/components/ds/DownloadHub";
import ToolTemplateAction from "@/components/ds/ToolTemplateAction";
import { buildResultManifest } from "@/lib/analysis-results/resultManifest";
import { localizedTool } from "@/lib/toolConnections";
import { downloadCsv } from "@/utils/download";
import { CHART_THEME } from "@/utils/chartUtils";
import { obfSequentialPlan } from "@/utils/sequentialTest";
import { experimentDesignReadout, designSummary } from "@/lib/experimentDesignReadout";
import ExperimentDesignCheck from "@/components/ds/ExperimentDesignCheck";
import { buildToolDemo } from "@/lib/toolDemo";
import { trackProductEvent } from "@/lib/analytics";
import { FigureHead } from "@/components/ds/FigurePngButton";
import useExampleLink from "@/components/ds/useExampleLink";
import ReportContext from "@/components/ds/ReportContext";
import { abHeadline } from "@/lib/report/abHeadline";

const CURRENCY_SYMBOLS = { KRW: "₩", USD: "$" };

/* 5-4 전용 템플릿 CSV (DataFeatureMatrix는 효율 스키마라 부적합 → 자체 제공).
   BOM+CRLF (§7). 헤더 + 예시 1~N행. */
function downloadAbTemplate() {
  const rows = [
    "arm_id,is_control,numerator,denominator",
    "Control,1,400,8000",
    "Variant A,0,496,8000",
    "Variant B,0,424,8000",
  ];
  downloadCsv("﻿" + rows.join("\r\n") + "\r\n", "template_5-4_ab");
}

/* 통화 포맷 — index.html fmtCurrency 포팅 (통화 토글 반영) */
function fmtCurrency(value, currency) {
  if (value == null || !isFinite(value)) return "—";
  const sym = CURRENCY_SYMBOLS[currency] || "₩";
  const digits = currency === "USD" ? 2 : 0;
  return sym + value.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const num = (v) => {
  // 천단위 콤마를 안 벗기면 멀쩡한 데이터가 전부 invalidRows로 잡혀
  // "전환수는 0 이상 분모 이하여야 합니다"라는 **틀린 원인**을 안내한다(감사 P1-5).
  // Incrementality.jsx의 num()과 동일 계약.
  if (v == null || String(v).trim() === "") return NaN;
  const n = Number(String(v).replace(/[,\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
function fmtMean(value, currency) {
  const amount = Math.abs(value);
  const digits = currency === "USD" ? 2 : 0;
  const formatted = amount > 0 && amount < 0.0001
    ? value.toExponential(3)
    : value.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: 8 });
  return (CURRENCY_SYMBOLS[currency] || "₩") + formatted;
}

function gapLabel(difference, tr) {
  return (difference > 0 ? "+" : "") + (difference * 100).toFixed(2) + tr("%p", " pp");
}

function testLabel(s, tr) {
  return s.testMethod === "fisher" ? tr("Fisher 정확검정", "Fisher’s exact test") : "z-test";
}

function intervalNote(tr) {
  return tr("95% CI는 정규근사 참고 구간이라 0을 제외해도 판정은 Fisher 정확검정의 p값을 따릅니다.",
    "The 95% CI is a normal approximation. Even if it excludes zero, use Fisher’s exact p-value for the verdict.");
}

/* p-value 배지 (index.html tier-1/2/3 → 색상 span으로) */
function PvBadge({ p, locale = "ko" }) {
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  if (!isFinite(p)) return <span style={{ color: "var(--text-muted)" }}>—</span>;
  if (p < 0.01)
    return <span className="pill tier-1" style={{ color: "var(--success)" }}>p &lt; 0.01</span>;
  if (p < 0.05)
    return <span className="pill tier-2" style={{ color: "var(--success)" }}>p &lt; 0.05</span>;
  return <span className="pill tier-3" style={{ color: "var(--text-muted)" }}>{tr("p ≥ 0.05 (비유의)", "p ≥ 0.05 (not significant)")}</span>;
}

/* verdict 색: sig+ green / sig- red / non-sig gray */
function verdictColor(p, liftPositive) {
  if (!isFinite(p) || p >= 0.05) return "var(--text-muted)";
  return liftPositive ? "var(--success)" : "var(--danger)";
}

function ManualField({ id, label, value, onChange, min, max, error, count = true }) {
  return <div className="ab-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="number" required step={count ? 1 : "any"} min={min} max={count ? max ?? Number.MAX_SAFE_INTEGER : undefined}
      value={value} onChange={e => onChange(e.target.value)}
      aria-invalid={error ? true : undefined} aria-describedby={error ? id + "-error" : undefined} />
    {error && <small id={id + "-error"} style={{color:"var(--danger)"}}>{error}</small>}
  </div>;
}

function directionText(probability, tr) {
  const direction = posteriorDirection(probability);
  if (!direction) return tr("판정 보류", "Inconclusive");
  const {arm, strength} = direction;
  if (!arm) return tr("우세 방향 없음 · 동등성이 입증된 것은 아닙니다.",
    "No directional preference. Equivalence is not established.");
  if (strength === "weak") return tr("약한 " + arm + " 우세", "Weak " + arm + " lean");
  return strength === "strong"
    ? tr(arm + " 우세 (강한 증거)", arm + " favored (strong evidence)")
    : tr(arm + " 우세 (보통 증거)", arm + " favored (moderate evidence)");
}

export default function AbTestHoldout({ locale = "ko" } = {}) {
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  // 결과 파일(예시 포함)을 들고 들어오면 계산기가 아니라 판독부터 보여 준다.
  const { csvData, activeProjectId, csvGroups } = useAppStore();
  const sourceRows = csvGroups[TOOL_GROUP["5-4"]]?.raw;
  const [visit] = useState(() => returningAnalysis(sourceRows, activeProjectId, locale, "5-4"));
  const [activeTab, setActiveTab] = useSavedToolInput("5-4", "activeTab", () => sourceRows?.length ? "readout" : "design", { preferInitial: !!visit });
  const [mode, setMode] = useSavedToolInput("5-4", "mode", "plan");
  const [testType, setTestType] = useSavedToolInput("5-4", "testType", "binary");
  const onPrimaryTabKeyDown = useCallback((event, tabId) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = ["design", "readout"];
    const current = tabs.indexOf(tabId);
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? tabs.length - 1
        : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const nextTab = tabs[nextIndex];
    setActiveTab(nextTab);
    window.requestAnimationFrame(() => document.getElementById(`ab-primary-tab-${nextTab}`)?.focus());
  }, [setActiveTab]);
  // 전역 통화(design-system §1.2) — 이 도구엔 다른 토글 UI가 없어 여기 단독 배치.
  const currency = useAppStore((s) => s.displayCurrency);
  const setDisplayCurrency = useAppStore((s) => s.setDisplayCurrency);

  const sym = CURRENCY_SYMBOLS[currency] || "₩";

  // ---- Plan mode inputs ----
  const [planBaseline, setPlanBaseline] = useSavedToolInput("5-4", "planBaseline", "5");
  const [planMde, setPlanMde] = useSavedToolInput("5-4", "planMde", "10");
  const [planMean, setPlanMean] = useSavedToolInput("5-4", "planMean", "3500");
  const [planSigma, setPlanSigma] = useSavedToolInput("5-4", "planSigma", "1200");
  const [planAlpha, setPlanAlpha] = useSavedToolInput("5-4", "planAlpha", "0.05");
  const [planPower, setPlanPower] = useSavedToolInput("5-4", "planPower", "0.80");
  // Old planCprA/B settings meant cost per conversion. Never infer a participant price from them.
  const [unitA, setUnitA] = useSavedToolInput("5-4", "participantCostA", "", { migrate: () => "" });
  const [unitB, setUnitB] = useSavedToolInput("5-4", "participantCostB", "", { migrate: () => "" });
  const [badCost, setBadCost] = useState({});
  const [sequentialLooks, setSequentialLooks] = useSavedToolInput("5-4", "sequentialLooks", "4");

  // ---- Analyze mode inputs ----
  const [anNa, setAnNa] = useState("10000");
  const [anXa, setAnXa] = useState("500");
  const [anNb, setAnNb] = useState("10000");
  const [anXb, setAnXb] = useState("560");
  const [manualShare, setManualShare] = useSavedToolInput("5-4", "plannedShare", "");
  const [manualMargin, setManualMargin] = useSavedToolInput("5-4", "equivalenceMargin", "");
  const [manualConfirmed, setManualConfirmed] = useState(false);
  // A declaration belongs to this upload. Never reuse manual or saved recipe answers for a new file.
  const emptyDesign = { source: sourceRows, project: activeProjectId, plannedShare: "", equivalenceMargin: "", confirmed: false };
  const [fileDesign, setFileDesign] = useState(() => ({ ...emptyDesign, ...visit?.inputs }));
  if (fileDesign.source !== sourceRows || fileDesign.project !== activeProjectId) setFileDesign(emptyDesign);
  const [ancNa, setAncNa] = useState("2000");
  const [ancMa, setAncMa] = useState("3500");
  const [ancSa, setAncSa] = useState("1200");
  const [ancNb, setAncNb] = useState("2000");
  const [ancMb, setAncMb] = useState("3850");
  const [ancSb, setAncSb] = useState("1250");

  // ---- Power curve inputs ----
  const [pcBaseline, setPcBaseline] = useSavedToolInput("5-4", "pcBaseline", "5");
  const [pcAlpha, setPcAlpha] = useSavedToolInput("5-4", "pcAlpha", "0.05");
  const [pcPower, setPcPower] = useSavedToolInput("5-4", "pcPower", "0.80");

  const abChartRef = useRef(null);
  const powerChartRef = useRef(null);

  // ============================================================
  //  Plan mode compute (§2)
  // ============================================================
  const planResult = useMemo(() => {
    const alpha = num(planAlpha);
    const power = num(planPower);
    if (testType === "binary") {
      const baseline = num(planBaseline) / 100;
      const mde = num(planMde) / 100;
      if (!(baseline > 0) || !(mde > 0)) return null;
      const r = STATS.sampleSizePerArm({ baseline, mdeRelative: mde, alpha, power });
      if (!isFinite(r.n)) return { invalid: true };
      return { ...r, kind: "binary", totalN: r.n * 2 };
    }
    const mean = num(planMean);
    const mde = num(planMde) / 100;
    const sigma = num(planSigma);
    if (!(mean > 0) || !(mde > 0) || !(sigma > 0)) return null;
    const r = STATS.sampleSizeContinuous({
      baselineMean: mean,
      mdeRelative: mde,
      sigma,
      alpha,
      power,
    });
    if (!isFinite(r.n)) return { invalid: true };
    return { ...r, kind: "continuous", totalN: r.n * 2, mean, mde, cv: sigma / mean };
  }, [testType, planBaseline, planMde, planMean, planSigma, planAlpha, planPower]);

  const {result: budgetResult, errors: costErrors, issue: budgetIssue} =
    participantBudget(planResult, {A: unitA, B: unitB}, badCost, STATS.budgetForTest);
  const budgetReason = {
    missing: tr("A의 참여자 1명당 비용을 입력하세요.", "Enter the cost per participant for A."),
    design: tr("먼저 위의 설계 조건을 수정해 그룹당 표본 수를 확인하세요.", "Fix the design above to obtain a valid sample size per arm."),
    cost: tr("각 그룹의 단가는 0 이상의 숫자여야 해요.", "Use a finite cost of zero or more for each arm."),
    range: tr("총액이 안전한 계산 범위를 넘었어요. 단가와 표본 수를 확인하세요.", "Total exceeds the safe range. Check costs and sample size."),
  };
  const sequentialPlan = useMemo(() => testType === "binary" && planResult?.totalN
    ? obfSequentialPlan({ alpha: num(planAlpha), looks: num(sequentialLooks), plannedTotal: planResult.totalN })
    : null, [planAlpha, planResult, sequentialLooks, testType]);

  // ============================================================
  //  Analyze mode compute (§2)
  // ============================================================
  const fieldIssue = (key, result) => ({
    empty: tr("값을 입력하세요.", "Enter a value."),
    integer: tr("0 이상의 정수를 입력하세요. 소수는 사용할 수 없어요.", "Enter a nonnegative whole number without fractions."),
    range: tr("정확히 계산할 수 있는 정수 범위를 넘었어요.", "Count or total exceeds the safe integer range."),
    exceeds: tr("전환 수는 같은 그룹의 노출 수 이하여야 해요.", "Conversions cannot exceed this arm’s exposures."),
    sample: tr("표본 수는 2 이상이어야 해요.", "Use at least 2 observations."),
    positive: tr("노출 수는 1 이상이어야 해요.", "Use at least 1 exposure."),
    finite: tr("숫자를 입력하세요.", "Enter a finite number."),
    deviation: tr("표준편차는 0 이상의 숫자여야 해요.", "Use a nonnegative standard deviation."),
  })[result?.errors?.[key]];
  const analyzeBinary = useMemo(() => {
    if (mode !== "analyze" || testType !== "binary") return null;
    const input = readExperimentCounts({nA: anNa, xA: anXa, nB: anNb, xB: anXb});
    if (input.invalid) return input;
    const {nA, xA, nB, xB} = input.counts;
    const freq = binaryReadout(input.counts, STATS);
    const bayes = STATS.bayesianAB({ nA, xA, nB, xB, sims: 10000 });
    return { freq, bayes, counts: input.counts };
  }, [mode, testType, anNa, anXa, anNb, anXb]);

  const analyzeContinuous = useMemo(() => {
    if (mode !== "analyze" || testType !== "continuous") return null;
    const {counts: {nA,nB}, errors} = readExperimentCounts({nA: ancNa, nB: ancNb}, true);
    const mA = num(ancMa);
    const sA = num(ancSa);
    const mB = num(ancMb);
    const sB = num(ancSb);
    if (!Number.isFinite(mA)) errors.mA = "finite";
    if (!Number.isFinite(mB)) errors.mB = "finite";
    if (!Number.isFinite(sA) || sA < 0) errors.sA = "deviation";
    if (!Number.isFinite(sB) || sB < 0) errors.sB = "deviation";
    if (Object.keys(errors).length) return { invalid: true, errors };
    const r = STATS.continuousTest(nA, mA, sA, nB, mB, sB);
    if (!r?.ok) return { invalid: true, reason: r?.reason || "invalid" };
    return { r, smallSample: nA < 30 || nB < 30 };
  }, [mode, testType, ancNa, ancMa, ancSa, ancNb, ancMb, ancSb]);

  // ============================================================
  //  Threshold mode matrix (§2 ③)
  // ============================================================
  const thresholdMatrix = useMemo(() => {
    if (testType === "binary") {
      const baselines = [0.01, 0.02, 0.05, 0.1, 0.2];
      const mdes = [0.05, 0.1, 0.15, 0.2, 0.3];
      const cells = baselines.map((b) =>
        mdes.map((m) => STATS.sampleSizePerArm({ baseline: b, mdeRelative: m }).n),
      );
      return { kind: "binary", baselines, mdes, cells };
    }
    const cvs = [0.1, 0.2, 0.3, 0.5, 0.8, 1.0];
    const mdes = [0.05, 0.1, 0.15, 0.2, 0.3];
    const cells = cvs.map((cv) =>
      mdes.map(
        (m) =>
          STATS.sampleSizeContinuous({ baselineMean: 1, mdeRelative: m, sigma: cv }).n,
      ),
    );
    return { kind: "continuous", cvs, mdes, cells };
  }, [testType]);

  // ============================================================
  //  Readout aggregation (CSV) — 2-arm significance + optional mass
  // ============================================================
  const readoutData = useMemo(() => {
    // 매핑 적용 행(표준키) — 사용자가 임의 헤더를 매핑해도 엔진이 읽게. 데모/템플릿은
    // 헤더가 이미 표준키라 identity 매핑.
    const rows = getMappedRows(csvData);
    if (!rows || rows.length === 0) return null;

    const result = reviewExperimentRows(rows, csvData, isDemoData(csvData));
    if (result.issues) return result;
    const { nA: cDen, xA: cNum, nB: tDen, xB: tNum } = result.counts;
    const sig = binaryReadout(result.counts, STATS);
    const mass = result.arms.length ? STATS.massReadout(result.arms) : null;
    return { cNum, cDen, tNum, tDen, cRate: sig.pA * 100, tRate: sig.pB * 100, sig, mass };
  }, [csvData]);

  const validateImport = data => {
    // An unmapped first file needs the column editor before validation.
    const missing = ["is_control", "numerator", "denominator"].filter(k => !data.mappedRows.some(r => k in r));
    if (missing.length && !readoutData?.sig && data.mappedRows.length) return null;
    const result = reviewExperimentRows(data.mappedRows, data);
    if (!result.issues) return null;
    const previous = readoutData?.sig ? tr("새 파일을 적용하지 않았어요. 기존 결과를 유지합니다. ", "New file rejected. Previous results are unchanged. ") : "";
    return previous + describeExperimentIssues(result, locale);
  };
  const uploader = <CsvUploader toolId="5-4" showMatrix={false} collapseWhenAnalyzed={false} locale={locale} validateImport={validateImport} />;

  const csvReadout = activeTab === "readout";
  const plannedShare = csvReadout ? fileDesign.plannedShare : manualShare;
  const equivalenceMargin = csvReadout ? fileDesign.equivalenceMargin : manualMargin;
  const hasTwoArms = !csvReadout || !readoutData?.mass || readoutData.mass.rows.length === 2;
  const isDesignConfirmed = hasTwoArms && (csvReadout ? fileDesign.confirmed : manualConfirmed);
  const changeFileField = key => value => setFileDesign(prev => ({ ...prev, [key]: value }));
  const restore = visit && csvReadout && readoutData?.sig &&
    visit === returningAnalysis(csvData.raw, activeProjectId, locale, "5-4") ? visit : null;
  const focusedVisit = useRef(false);
  useEffect(() => {
    if (!restore || focusedVisit.current) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector(restore.destination === "incrementality"
        ? "#tab-ab [data-incrementality-return]"
        : !restore.focusDesign ? "#tab-ab [data-project-return]"
          : restore.status === "multiple" ? "#s-readout-mass .table-wrap" : "#tab-ab .report-context__edit");
      if (!target) return;
      focusedVisit.current = true;
      restore.focusDesign = false;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [restore]);
  const designCounts = activeTab === "readout"
    ? { nA: readoutData?.cDen, xA: readoutData?.cNum, nB: readoutData?.tDen, xB: readoutData?.tNum }
    : analyzeBinary?.invalid ? {} : analyzeBinary?.counts || {};
  const { srm, equivalence } = experimentDesignReadout(designCounts, { plannedShare, equivalenceMargin, isDesignConfirmed, hasTwoArms });
  const rememberReadout = (canReview, destination) => rememberExperiment(csvData.raw, activeProjectId, locale,
    { plannedShare, equivalenceMargin, confirmed: isDesignConfirmed }, hasTwoArms ? srm.status : "multiple", canReview, destination);
  const designCheck = <ExperimentDesignCheck locale={locale} share={plannedShare} setShare={csvReadout ? changeFileField("plannedShare") : setManualShare}
    confirmed={isDesignConfirmed} setConfirmed={csvReadout ? changeFileField("confirmed") : setManualConfirmed}
    margin={equivalenceMargin} setMargin={csvReadout ? changeFileField("equivalenceMargin") : setManualMargin} srm={srm} equivalence={equivalence} hasTwoArms={hasTwoArms} />;

  // ============================================================
  //  Readout bar chart
  // ============================================================
  useEffect(() => {
    if (abChartRef.current) { abChartRef.current.destroy(); abChartRef.current = null; }
    if (activeTab !== "readout" || !readoutData?.sig) return;
    const ctx = document.getElementById("ab-bar");
    if (!ctx) return;
    abChartRef.current = new Chart(ctx, {
      type: "bar",
      data: {
        labels: ["Control", "Test"],
        datasets: [{
          label: tr("전환율 (%)", "Conversion rate (%)"),
          data: [readoutData.cRate, readoutData.tRate],
          backgroundColor: [CHART_THEME.comparison, CHART_THEME.primary],
        }],
      },
      options: { responsive: true, maintainAspectRatio: false },
    });
    return () => {
      if (abChartRef.current) { abChartRef.current.destroy(); abChartRef.current = null; }
    };
  }, [activeTab, readoutData, locale, tr]);

  // ============================================================
  //  Power curve chart (§4)
  // ============================================================
  const powerPoints = useMemo(() => {
    const rate = Number(pcBaseline);
    if (!Number.isFinite(rate) || rate < 0.01 || rate > 99.99 || Number(rate.toFixed(2)) !== rate) return null;
    return STATS.powerCurve({ baseline: rate / 100, alpha: num(pcAlpha), power: num(pcPower) })
      .filter(p => Number.isFinite(p.mdePct));
  }, [pcBaseline, pcAlpha, pcPower]);
  const curveSummary = powerPoints?.length ? [powerPoints[0], powerPoints.at(-1)]
    .filter((_, i) => !i || powerPoints.length > 1)
    .map(p => tr("그룹당 " + p.n.toLocaleString() + "명", p.n.toLocaleString() + " per arm") +
      " → MDE " + (p.mdePct < 0.01 ? p.mdePct.toPrecision(3) : p.mdePct.toFixed(2)) + "%").join(" · ") : "";
  useEffect(() => {
    if (powerChartRef.current) { powerChartRef.current.destroy(); powerChartRef.current = null; }
    if (activeTab !== "design" || !powerPoints?.length) return;
    const ctx = document.getElementById("ab-power-chart");
    if (!ctx) return;
    powerChartRef.current = new Chart(ctx, {
      type: "line",
      data: {
        datasets: [{
          label: `MDE (%) · ${tr("baseline", "baseline")} ${pcBaseline}%`,
          data: powerPoints.map((p) => ({ x: p.n, y: p.mdePct })),
          borderColor: CHART_THEME.primary,
          backgroundColor: CHART_THEME.primary + "1F",
          borderWidth: 2,
          pointRadius: 2,
          tension: 0.2,
          fill: true,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", intersect: false },
        plugins: {
          tooltip: {
            callbacks: {
              label: (c) =>
                `n=${Math.round(c.parsed.x).toLocaleString()} → MDE ${c.parsed.y.toFixed(2)}%`,
            },
          },
        },
        scales: {
          x: {
            type: "logarithmic",
            title: { display: true, text: tr("표본 사이즈 (그룹당)", "Sample size (per arm)") },
          },
          y: { title: { display: true, text: "MDE (%)" } },
        },
      },
    });
    return () => {
      if (powerChartRef.current) { powerChartRef.current.destroy(); powerChartRef.current = null; }
    };
  }, [activeTab, mode, pcBaseline, powerPoints, locale, tr]);

  // 버튼과 예시 링크(?example=1)가 같은 준비를 탄다(useExampleLink).
  const runExample = (source = "tool") => {
    trackProductEvent("example_run_started", { tool_id: "5-4", source, placement: "journey", locale });
    useAppStore.getState().setCsvData(buildToolDemo("5-4", locale));
    useAppStore.getState().setGroupAnalyzed("5-4");
    setActiveTab("readout");
  };
  useExampleLink(!readoutData ? runExample : null);
  // "광고 자체 효과는 증분 분석" 안내 — 결과 전에는 위에서 길을 알려 주고, 결과가 나오면 결과 뒤로 내린다.
  const incrementalityHint = (
        <div className="callout" style={{ marginBottom: "16px" }}><div className="ico">i</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)", lineHeight: 1.6 }}>
          {tr(
            <>광고 덕분에 <strong>추가로 발생한 전환</strong>이 궁금하다면 광고를 차단한 그룹과 비교해 보세요. 두 광고를 비교한 A/B 결과만으로는 알 수 없어요.</>,
            <>How many <strong>additional conversions</strong> might the ad have generated? Compare against a group where ads were withheld. Comparing two ads alone cannot answer this.</>,
          )}
        </p><div style={{ display: "flex", gap: "7px", flexWrap: "wrap", marginTop: "8px" }}>
          <Link className="ab-pill" href={localizedTool("9-6", locale).href}>{tr("소재 가설 찾기", "Find a creative hypothesis")} ←</Link>
          <Link className="ab-pill" data-incrementality-return="" href={localizedTool("5-23", locale).href} onClick={event => {
            if (readoutData?.sig && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) rememberReadout(false, "incrementality");
          }}>{tr("광고 자체 효과 검증", "Test advertising incrementality")} →</Link>
        </div></div></div>
  );

  return (
    <div className="tab-pane active" id="tab-ab">
      {/* 결과가 나오면 결론이 첫 화면을 차지한다 — 아래 탭과 같은 일을 하는 단계 버튼은 결과 전에만(§1.1c). */}
      {!readoutData && <section className="experiment-journey experiment-journey--compact" aria-label={tr("실험 의사결정 흐름", "Experiment decision flow")}>
        <div className="experiment-journey__head">
          <h2>{tr("설계하거나, 바로 판독하세요", "Design a test or read results now")}</h2>
        </div>
        <div className="experiment-journey__steps">
          <button type="button" className={activeTab === "design" ? "is-active" : ""} onClick={() => { setActiveTab("design"); setMode("plan"); }}>
            <span>01 · {tr("설계", "DESIGN")}</span>
            <strong>{planResult?.n ? tr(`그룹당 ${planResult.n.toLocaleString()}명`, `${planResult.n.toLocaleString()} per arm`) : tr("필요 표본 계산", "Calculate sample")}</strong>
            <small>{tr("MDE · 검정력", "MDE · power")}</small>
          </button>
          <button type="button" className={activeTab === "readout" ? "is-active" : ""} onClick={() => setActiveTab("readout")}>
            <span>02 · {tr("판독", "READOUT")}</span>
            <strong>{tr("결과 바로 판독", "Read results")}</strong>
            <small>{tr("Control · Test 매핑", "Map Control · Test")}</small>
          </button>
        </div>
        {/* 첫 탭은 계산기라 예시 결과로 가는 길이 없었다 — 예시는 판독 결과로 바로 연다(2026-09-24). */}
        <button type="button" className="csv-guide-example-btn" onClick={() => runExample()}>{tr("예시 데이터로 결과 바로 보기", "Run the example and see results")}<span aria-hidden>→</span></button>
      </section>}
      <div className="ab-tabs" role="tablist" aria-label={tr("실험 분석 보기", "Experiment analysis views")} style={{ marginBottom: "8px" }}>
        <button type="button" id="ab-primary-tab-design" role="tab" aria-selected={activeTab === "design"} aria-controls="ab-primary-panel" tabIndex={activeTab === "design" ? 0 : -1} className={`ab-tab ${activeTab === "design" ? "active" : ""}`} onClick={() => setActiveTab("design")} onKeyDown={(event) => onPrimaryTabKeyDown(event, "design")}>
          {tr("① 설계 · 얼마나 모아야 하나?", "① Design · How much data do I need?")}
        </button>
        <button type="button" id="ab-primary-tab-readout" role="tab" aria-selected={activeTab === "readout"} aria-controls="ab-primary-panel" tabIndex={activeTab === "readout" ? 0 : -1} className={`ab-tab ${activeTab === "readout" ? "active" : ""}`} onClick={() => setActiveTab("readout")} onKeyDown={(event) => onPrimaryTabKeyDown(event, "readout")}>
          {tr("② A/B 판독 · 어느 쪽이 이겼나?", "② A/B readout · Which side won?")}
        </button>
      </div>
      <div id="ab-primary-panel" role="tabpanel" aria-labelledby={`ab-primary-tab-${activeTab}`} tabIndex={0}>
      {/* 탭별 한 줄 평어 안내 (claude-ux §1 여정=질문) */}
      <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", margin: "0 0 18px", lineHeight: 1.6 }}>
        {activeTab === "design" && tr("실험을 시작하기 전에 — 얼마나 많은 표본(사람 수)을 모아야 결과를 믿을 수 있는지 계산합니다.", "Before you launch the test — calculate how many samples (people) you need to trust the result.")}
        {activeTab === "readout" && !readoutData && tr("두 안(A vs B)을 모두 노출한 뒤 — 어느 쪽 전환율이 더 높고, 그 차이가 우연이 아닌지 판정합니다.", "After exposing both variants (A vs B) — determine which conversion rate is higher and whether the difference is more than chance.")}
      </p>
      {activeTab === "readout" && !readoutData && incrementalityHint}

      {activeTab === "design" && (
        <>
          <section className="block" id="s-mode">
            <h2 className="section-title">{tr("지금 무엇을 확인할까요?", "What do you need to check now?")}</h2>
            <div className="ab-tabs">
              <button className={`ab-tab ${mode === "plan" ? "active" : ""}`} onClick={() => setMode("plan")}>{tr("필요 표본 계산", "Required sample")}</button>
              <button className={`ab-tab ${mode === "analyze" ? "active" : ""}`} onClick={() => setMode("analyze")}>{tr("수동 결과 판독", "Manual readout")}</button>
              <button className={`ab-tab ${mode === "threshold" ? "active" : ""}`} onClick={() => setMode("threshold")}>{tr("조건별 표본 비교", "Compare assumptions")}</button>
            </div>

            <div className="analysis-local-controls" aria-label={tr("실험 조건", "Experiment settings")}>
              <div className="analysis-local-controls__inner">
                <span className="analysis-local-controls__label">{tr("실험 조건", "Experiment settings")}</span>
                <PillGroup
                  style={{ margin: 0 }}
                  label={tr("테스트 유형", "Test type")}
                  value={testType}
                  onChange={setTestType}
                  options={[
                    { value: "binary", label: tr("전환율", "Conversion rate") },
                    { value: "continuous", label: tr("평균값 (CPR·ARPPU·매출)", "Average value") },
                  ]}
                />
                {/* 이 토글은 입력값의 단위를 선언할 뿐 환산하지 않는다 — 그래서
                    고정 환율 고지(ds/FixedRateNote) 대상이 아니다. 표식은 주석이
                    아니라 DOM에 남긴다(주석은 가드가 먼저 지운다). */}
                <span data-currency-scope="declare">
                  <PillGroup
                    style={{ margin: 0 }}
                    label={tr("데이터 통화", "Data currency")}
                    value={currency}
                    onChange={setDisplayCurrency}
                    options={[
                      { value: "KRW", label: "₩ KRW" },
                      { value: "USD", label: "$ USD" },
                    ]}
                  />
                </span>
              </div>
            </div>

          </section>

          <section className="block" id="s-body">
            {/* ===== Plan mode ===== */}
            {mode === "plan" && (
              <div>
                <h2 className="section-title">{tr("실험에 몇 명이 필요한가?", "How many people does the experiment need?")}</h2>
                <p style={{ color: "var(--text-secondary)" }}>
                  {testType === "binary"
                    ? tr("현재 전환율과 탐지하고 싶은 최소 lift(MDE)를 입력하면, 그룹당 필요한 샘플 사이즈가 계산됩니다.", "Enter the current conversion rate and the minimum lift (MDE) you want to detect, and the required sample size per arm is calculated.")
                    : tr("현재 평균값(μ), MDE, 과거 표준편차(σ)를 입력하면 연속 데이터(CPR, ARPPU, Revenue) 테스트에 필요한 샘플 사이즈가 계산됩니다.", "Enter the current mean (μ), MDE, and historical standard deviation (σ) to calculate the sample size needed for a continuous-data test (CPR, ARPPU, Revenue).")}
                </p>
                <div className="ab-form-grid">
                  {testType === "binary" ? (
                    <>
                      <div className="ab-field">
                        <label htmlFor="ab-planBaseline">{tr("현재 전환율 (%) · baseline", "Current conversion rate (%) · baseline")}</label>
                        <input id="ab-planBaseline" type="number" step="0.01" min="0.01" max="99.99" value={planBaseline} onChange={(e) => setPlanBaseline(e.target.value)} />
                        <span className="ab-field-hint">{tr("예: 5% = 5", "e.g. 5% = 5")}</span>
                      </div>
                      <div className="ab-field">
                        <label htmlFor="ab-planMde">{tr("탐지할 최소 lift (%) · MDE (relative)", "Minimum lift to detect (%) · MDE (relative)")}</label>
                        <input id="ab-planMde" type="number" step="0.1" min="0.1" max="500" value={planMde} onChange={(e) => setPlanMde(e.target.value)} />
                        <span className="ab-field-hint">{tr("예: baseline 대비 10% 상승 = 10", "e.g. a 10% rise over baseline = 10")}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="ab-field">
                        <label htmlFor="ab-planMean">{tr("현재 평균값 (μ) · baseline mean", "Current mean (μ) · baseline mean")}</label>
                        <input id="ab-planMean" type="number" step="0.01" min="0" value={planMean} onChange={(e) => setPlanMean(e.target.value)} />
                        <span className="ab-field-hint">{tr(`예: ARPPU ${sym}3,500 / 평균 CPR ${sym}2,800`, `e.g. ARPPU ${sym}3,500 / average CPR ${sym}2,800`)}</span>
                      </div>
                      <div className="ab-field">
                        <label htmlFor="ab-planMde">{tr("탐지할 최소 lift (%) · MDE (relative)", "Minimum lift to detect (%) · MDE (relative)")}</label>
                        <input id="ab-planMde" type="number" step="0.1" min="0.1" max="500" value={planMde} onChange={(e) => setPlanMde(e.target.value)} />
                        <span className="ab-field-hint">{tr("μ 대비 10% 변동 = 10", "a 10% change over μ = 10")}</span>
                      </div>
                      <div className="ab-field">
                        <label htmlFor="ab-planSigma">{tr("표준편차 (σ) · 과거 데이터", "Standard deviation (σ) · historical data")}</label>
                        <input id="ab-planSigma" type="number" step="0.01" min="0.01" value={planSigma} onChange={(e) => setPlanSigma(e.target.value)} />
                        <span className="ab-field-hint">{tr("σ가 클수록 더 많은 샘플 필요", "Larger σ needs more samples")}</span>
                      </div>
                    </>
                  )}
                  <div className="ab-field">
                    <label>{tr("유의수준 α", "Significance level α")}</label>
                    <select value={planAlpha} onChange={(e) => setPlanAlpha(e.target.value)}>
                      <option value="0.10">{tr("0.10 (90% 신뢰)", "0.10 (90% confidence)")}</option>
                      <option value="0.05">{tr("0.05 (95% 신뢰)", "0.05 (95% confidence)")}</option>
                      <option value="0.01">{tr("0.01 (99% 신뢰)", "0.01 (99% confidence)")}</option>
                    </select>
                  </div>
                  <div className="ab-field">
                    <label>{tr("검정력 (Power)", "Statistical power")}</label>
                    <select value={planPower} onChange={(e) => setPlanPower(e.target.value)}>
                      <option value="0.70">0.70</option>
                      <option value="0.80">0.80</option>
                      <option value="0.90">0.90</option>
                    </select>
                  </div>
                </div>

                <div className="ab-result" id="ab-plan-result">
                  {!planResult ? (
                    <div className="ab-field-hint" style={{ color: "var(--text-muted)" }}>{tr("입력값을 채우면 샘플 사이즈가 계산됩니다.", "Fill in the inputs to calculate sample size.")}</div>
                  ) : planResult.invalid ? (
                    <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("입력값 확인 필요", "Please check your inputs")}</strong><p>{testType === "binary" ? tr("baseline × (1 + MDE) 가 1을 초과하거나 음수입니다.", "baseline × (1 + MDE) exceeds 1 or is negative.") : tr("mean·MDE·σ가 모두 양수여야 합니다.", "mean, MDE, and σ must all be positive.")}</p></div></div>
                  ) : (
                    <>
                      <div className="ab-stats-grid">
                        <div className="ab-stat"><div className="ab-stat-label">{tr("그룹당 필요 샘플", "Required samples per arm")}</div><div className="ab-stat-value tnum">{planResult.n.toLocaleString()}</div></div>
                        <div className="ab-stat"><div className="ab-stat-label">{tr("2그룹 합산", "Combined (2 arms)")}</div><div className="ab-stat-value tnum">{planResult.totalN.toLocaleString()}</div></div>
                        {planResult.kind === "binary" ? (
                          <div className="ab-stat"><div className="ab-stat-label">{tr("기대 전환율 A → B", "Expected conversion rate A → B")}</div><div className="ab-stat-value tnum">{(planResult.p1 * 100).toFixed(2)}% → {(planResult.p2 * 100).toFixed(2)}%</div></div>
                        ) : (
                          <>
                            <div className="ab-stat"><div className="ab-stat-label">{tr("기대 평균 A → B", "Expected mean A → B")}</div><div className="ab-stat-value tnum">{fmtCurrency(planResult.mean, currency)} → {fmtCurrency(planResult.mean * (1 + planResult.mde), currency)}</div></div>
                            <div className="ab-stat"><div className="ab-stat-label">{tr("변동계수 (CV = σ/μ)", "Coefficient of variation (CV = σ/μ)")}</div><div className="ab-stat-value tnum">{planResult.cv.toFixed(3)}</div></div>
                            <div className="ab-stat"><div className="ab-stat-label">{tr("절대 효과 (δ)", "Absolute effect (δ)")}</div><div className="ab-stat-value tnum">{fmtCurrency(planResult.delta, currency)}</div></div>
                          </>
                        )}
                        <div className="ab-stat"><div className="ab-stat-label">z_α/2 + z_β</div><div className="ab-stat-value tnum">{planResult.zA.toFixed(3)} + {planResult.zB.toFixed(3)}</div></div>
                      </div>
                      <p style={{ marginTop: "0.75rem", fontSize: "var(--fs-sm)", color: "var(--text-secondary)" }}>
                        {tr(
                          <>일평균 트래픽이 5,000명이면 약 <strong>{Math.ceil(planResult.totalN / 5000)}일</strong>, 10,000명이면 약 <strong>{Math.ceil(planResult.totalN / 10000)}일</strong>의 운영이 필요합니다.</>,
                          <>At 5,000 people/day of average traffic, you&apos;ll need about <strong>{Math.ceil(planResult.totalN / 5000)} days</strong>; at 10,000/day, about <strong>{Math.ceil(planResult.totalN / 10000)} days</strong>.</>,
                        )}
                      </p>
                    </>
                  )}
                </div>

                {testType === "binary" && planResult && !planResult.invalid && <section className="ab-result" aria-labelledby="ab-sequential-plan-title" style={{ marginTop: "14px" }}>
                  <h3 className="sub-title" id="ab-sequential-plan-title" style={{ marginTop: 0 }}>{tr("중간 판독 계획 · O’Brien–Fleming", "Interim-read plan · O’Brien–Fleming")}</h3>
                  <p style={{ margin: "6px 0 10px", color: "var(--text-secondary)", fontSize: "var(--fs-xs)", lineHeight: 1.55 }}>{tr("실험 시작 전에 중간 판독 횟수를 정하면, 초반에는 훨씬 엄격한 기준으로만 중단을 검토합니다. 계획 밖의 수시 확인에는 이 표를 적용하지 않습니다.", "Set the number of interim looks before launch. Early looks use much stricter boundaries; this table does not validate unplanned peeks.")}</p>
                  <div className="ab-field" style={{ maxWidth: "280px" }}>
                    <label>{tr("사전 계획한 판독 횟수", "Pre-planned number of looks")}</label>
                    <select value={sequentialLooks} onChange={(event) => setSequentialLooks(event.target.value)}>
                      {[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value}{tr("회", " looks")}</option>)}
                    </select>
                  </div>
                  {sequentialPlan && <DataTable
                    rows={sequentialPlan}
                    rowKey={(row) => row.look}
                    emptyText="—"
                    columns={[
                      { key: "look", label: tr("판독", "Look"), align: "right" },
                      { key: "informationFraction", label: tr("목표 정보량", "Target information"), align: "right", fmt: (value) => `${(value * 100).toFixed(0)}%` },
                      { key: "plannedTotal", label: tr("누적 표본", "Cumulative sample"), align: "right", fmt: (value) => value.toLocaleString() },
                      { key: "boundaryZ", label: "|z| boundary", align: "right", fmt: (value) => value.toFixed(3) },
                      { key: "nominalP", label: tr("이 시점 명목 p 경계", "Nominal p boundary"), align: "right", fmt: (value) => value < 0.0001 ? "< 0.0001" : value.toFixed(4) },
                    ]}
                  />}
                  <p className="muted" style={{ margin: "10px 0 0", fontSize: "var(--fs-xs)" }}>{tr("계획한 모든 판독을 합친 양측 1종 오류가 입력한 α가 되도록 경계를 조정합니다. 따라서 마지막 시점의 명목 p 경계도 α보다 작을 수 있습니다. 적응형 중단·연속 모니터링·다른 지표에는 적용하지 않습니다.", "Boundaries are calibrated so the combined two-sided Type I error across all planned looks equals the entered α. The final nominal p boundary can therefore be below α. This does not cover adaptive stopping, continuous monitoring, or other metrics.")}</p>
                </section>}

                <h3 className="sub-title" style={{ marginTop: "1.5rem" }}>{tr("예산 계산기", "Budget calculator")}</h3>
                <p style={{ color: "var(--text-secondary)", fontSize: "var(--fs-sm)" }}>
                  {tr("두 그룹의 참여자 수가 같다고 가정해 그룹당 표본 수 × (A 단가 + B 단가)로 계산합니다. 전환당 비용(CPR)은 적용하지 않아요.",
                    "Assume equal groups. Budget = participants per arm × (A unit cost + B unit cost). Saved costs per conversion are not applied.")}
                </p>
                <div className="ab-form-grid">
                  {["A", "B"].map(arm => (
                    <div className="ab-field" key={arm}>
                      <label htmlFor={"ab-unit-"+arm}>{arm} · {tr("실험 참여자 1명당 비용", "Cost per participant")} ({sym})</label>
                      <input type="number" step="any" min="0" required={arm==="A"} id={"ab-unit-"+arm}
                        value={arm==="A" ? unitA : unitB}
                        aria-invalid={costErrors[arm]==="cost" || undefined}
                        aria-describedby={"ab-unit-hint-"+arm}
                        onInput={event=>{
                          const invalid = event.currentTarget.validity.badInput;
                          setBadCost(old=>({...old, [arm]:invalid}));
                        }}
                        onChange={event=>(arm==="A" ? setUnitA : setUnitB)(event.target.value)} />
                      <span id={"ab-unit-hint-"+arm} className="ab-field-hint">
                        {costErrors[arm]==="cost" ? budgetReason.cost : arm==="A" ? tr("필수 · 0 이상", "Required · zero or more")
                          : tr("선택 · 비우면 A와 동일, 0은 무료", "Optional · blank matches A, zero means free")}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="ab-result" id="ab-plan-budget-result">
                  {!budgetResult ? (
                    <div className="ab-field-hint" role={budgetIssue==="missing" ? "status" : "alert"}>{budgetReason[budgetIssue]}</div>
                  ) : (
                    <>
                      <div className="ab-stats-grid">
                        <div className="ab-stat"><div className="ab-stat-label">{tr("Arm A 예산", "Arm A budget")}</div><div className="ab-stat-value tnum">{fmtCurrency(budgetResult.costA, currency)}</div></div>
                        <div className="ab-stat"><div className="ab-stat-label">{tr("Arm B 예산", "Arm B budget")}</div><div className="ab-stat-value tnum">{fmtCurrency(budgetResult.costB, currency)}</div></div>
                        <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("총 필요 예산", "Total budget needed")}</div><div className="ab-stat-value tnum">{fmtCurrency(budgetResult.total, currency)}</div></div>
                      </div>
                      <p style={{ marginTop: "0.5rem", fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                        {tr("참여자당 단가", "Cost per participant")} · A {sym}{budgetResult.cprA.toLocaleString(undefined,{maximumFractionDigits:8})} · B {sym}{budgetResult.cprB.toLocaleString(undefined,{maximumFractionDigits:8})} · {tr("그룹당 표본", "n per arm")} = {planResult.n.toLocaleString()}
                      </p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ===== Analyze mode ===== */}
            {mode === "analyze" && testType === "binary" && (
              <div>
                <h2 className="section-title">{tr("두 안의 전환율 차이가 우연보다 큰가?", "Is the conversion-rate difference larger than chance?")}</h2>
                <p style={{ color: "var(--text-secondary)" }}>{tr("노출 수와 전환 수를 입력하면 표본에 맞는 검정과 베이지안 추정치를 함께 보여줍니다.", "Enter exposures and conversions to see the selected test and Bayesian estimates.")}</p>
                <div className="ab-form-grid ab-form-grid-2col">
                  <div>
                    <div className="ab-arm-title">Arm A · Control</div>
                    <ManualField id="ab-anNa" label={tr("A · 노출 수", "A · Exposures")} value={anNa} onChange={setAnNa} min={1} error={fieldIssue("nA", analyzeBinary)} />
                    <ManualField id="ab-anXa" label={tr("A · 전환 수", "A · Conversions")} value={anXa} onChange={setAnXa} min={0} max={analyzeBinary?.counts?.nA} error={fieldIssue("xA", analyzeBinary)} />
                  </div>
                  <div>
                    <div className="ab-arm-title">Arm B · Variant</div>
                    <ManualField id="ab-anNb" label={tr("B · 노출 수", "B · Exposures")} value={anNb} onChange={setAnNb} min={1} error={fieldIssue("nB", analyzeBinary)} />
                    <ManualField id="ab-anXb" label={tr("B · 전환 수", "B · Conversions")} value={anXb} onChange={setAnXb} min={0} max={analyzeBinary?.counts?.nB} error={fieldIssue("xB", analyzeBinary)} />
                  </div>
                </div>
                <div className="ab-result" id="ab-an-result">
                  {analyzeBinary && !analyzeBinary.invalid && designCheck}
                  {!analyzeBinary ? null : analyzeBinary.invalid ? (
                    <div className="callout warn" role="alert"><div className="ico">!</div><div className="body"><strong>{tr("입력값 확인 필요", "Please check your inputs")}</strong><p>{tr("각 그룹의 노출 수와 전환 수를 정수로 입력하세요. 전환 수는 노출 수를 넘을 수 없어요.", "Enter whole counts for each arm. Conversions cannot exceed exposures.")}</p></div></div>
                  ) : (() => {
                    const { freq, bayes } = analyzeBinary;
                    const exact = freq.testMethod === "fisher";
                    const liftPositive = freq.liftAbs >= 0;
                    const pp = tr("%p", " pp");
                    // 판정에 쓰는 p. 정확검정이 있으면 그쪽이 기준이다.
                    const decisionP = freq.pValue;
                    const winner = srm.status === "mismatch" ? tr("배정 비율 이상 · 판정 보류", "Allocation mismatch · decision held")
                      : directionText(bayes.probBWins, tr);
                    return (
                      <div className="ab-result-split">
                        <div className="ab-result-block">
                          <div className="ab-result-block-title">Frequentist · {testLabel(freq, tr)}</div>
                          <div className="ab-stats-grid">
                            <div className="ab-stat"><div className="ab-stat-label">{tr("전환율 A / B", "Conversion rate A / B")}</div><div className="ab-stat-value tnum">{(freq.pA * 100).toFixed(2)}% / {(freq.pB * 100).toFixed(2)}%</div></div>
                            <div className="ab-stat"><div className="ab-stat-label">{tr("절대 차이 (B − A)", "Absolute difference (B − A)")}</div>
                              <div className="ab-stat-value tnum">{freq.liftAbs > 0 ? "+" : ""}{(freq.liftAbs * 100).toFixed(2)}{pp}</div>
                            </div>
                            <div className="ab-stat"><div className="ab-stat-label">{tr("상대 Lift", "Relative lift")}</div>
                              {freq.pA > 0 ? <div className="ab-stat-value tnum" style={{ color: liftPositive ? undefined : "#ef4444" }}>{(freq.liftRel * 100).toFixed(2)}%</div>
                                : <div>{tr("기준 전환율 A가 0%라 상대 변화율을 계산할 수 없어요.", "Relative change is undefined because A converted at 0%.")}</div>}
                            </div>
                            {!exact && <div className="ab-stat"><div className="ab-stat-label">z-score</div><div className="ab-stat-value tnum">{freq.z.toFixed(3)}</div></div>}
                            {/* p값은 **판정에 실제로 쓴 값** 하나만 보여준다. 두 개를 나란히 두면
                                사용자가 둘을 화해시켜야 하는데, 그건 우리가 할 일이다(§12.14). */}
                            <div className="ab-stat"><div className="ab-stat-label">p-value</div><div className="ab-stat-value tnum">{formatExperimentP(decisionP)} <PvBadge p={decisionP} locale={locale} /></div></div>
                            <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("절대 차이 95% CI", "Absolute difference 95% CI")}</div><div className="ab-stat-value tnum">[ {(freq.ciLow95 * 100).toFixed(2)}{pp}, {(freq.ciHigh95 * 100).toFixed(2)}{pp} ]</div></div>
                            <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("판정", "Verdict")}</div><div className="ab-stat-value" style={{ color: verdictColor(decisionP, liftPositive), fontWeight: 600 }}>{srm.status === "mismatch" ? tr("배정 비율 이상 — 효과 판정 보류", "Allocation mismatch — effect verdict held") : decisionP < 0.05 ? (liftPositive ? tr("통계적 개선 — 실질 효과 확인", "Statistical improvement — check practical effect") : tr("통계적 악화 — 실질 효과 확인", "Statistical decline — check practical effect")) : tr("비유의 (Inconclusive)", "Not significant (Inconclusive)")}</div></div>
                          </div>
                          {exact && <p className="muted">{intervalNote(tr)}</p>}
                        </div>
                        <div className="ab-result-block">
                          <div className="ab-result-block-title">Bayesian · Beta-Binomial</div>
                          <div className="ab-stats-grid">
                            <div className="ab-stat"><div className="ab-stat-label">P(B &gt; A)</div><div className="ab-stat-value tnum">{(bayes.probBWins * 100).toFixed(2)}%</div></div>
                            {freq.pA > 0 && <div className="ab-stat"><div className="ab-stat-label">{tr("사후평균 Lift", "Posterior-mean lift")}</div><div className="ab-stat-value tnum">{(bayes.expectedLift * 100).toFixed(2)}%</div></div>}
                            {["A","B"].map(arm => <div key={arm} className="ab-stat">
                              <div className="ab-stat-label">{arm}{tr(" 전환율 95% 신용구간", " rate 95% credible interval")}</div>
                              <div className="ab-stat-value tnum">[ {bayes["ci"+arm].map(x=>(x*100).toFixed(2)+"%").join(", ")} ]</div>
                            </div>)}
                            <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("의사결정 권고", "Recommended decision")}</div><div className="ab-stat-value">{winner}</div></div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {mode === "analyze" && testType === "continuous" && (
              <div>
                <h2 className="section-title">{tr("두 안의 평균 성과 차이가 우연보다 큰가?", "Is the average-outcome difference larger than chance?")}</h2>
                <p style={{ color: "var(--text-secondary)" }}>{tr("각 그룹의 표본 수(n), 평균(mean), 표준편차(sd)를 입력하면 Welch t 검정으로 평균 차이의 유의성과 95% 신뢰구간을 계산합니다.", "Enter each arm's sample size (n), mean, and standard deviation (sd) to calculate the mean-difference significance and 95% confidence interval with Welch's t-test.")}</p>
                <div className="ab-form-grid ab-form-grid-2col">
                  <div>
                    <div className="ab-arm-title">Arm A · Control</div>
                    <ManualField id="ab-ancNa" label={tr("A · 표본 수", "A · Sample size")} value={ancNa} onChange={setAncNa} min={2} error={fieldIssue("nA", analyzeContinuous)} />
                    <ManualField id="ab-ancMa" label={tr("A · 평균", "A · Mean")} value={ancMa} onChange={setAncMa} count={false} error={fieldIssue("mA", analyzeContinuous)} />
                    <ManualField id="ab-ancSa" label={tr("A · 표준편차", "A · Standard deviation")} value={ancSa} onChange={setAncSa} min={0} count={false} error={fieldIssue("sA", analyzeContinuous)} />
                  </div>
                  <div>
                    <div className="ab-arm-title">Arm B · Variant</div>
                    <ManualField id="ab-ancNb" label={tr("B · 표본 수", "B · Sample size")} value={ancNb} onChange={setAncNb} min={2} error={fieldIssue("nB", analyzeContinuous)} />
                    <ManualField id="ab-ancMb" label={tr("B · 평균", "B · Mean")} value={ancMb} onChange={setAncMb} count={false} error={fieldIssue("mB", analyzeContinuous)} />
                    <ManualField id="ab-ancSb" label={tr("B · 표준편차", "B · Standard deviation")} value={ancSb} onChange={setAncSb} min={0} count={false} error={fieldIssue("sB", analyzeContinuous)} />
                  </div>
                </div>
                <div className="ab-result" id="ab-anc-result">
                  {!analyzeContinuous ? null : analyzeContinuous.invalid ? (
                    <div className="callout warn" role="alert"><div className="ico">!</div><div className="body"><strong>{tr("입력값 확인 필요", "Please check your inputs")}</strong><p>{analyzeContinuous.reason === "insufficient_variation"
                      ? tr("Welch 검정에는 각 그룹 최소 2명과 적어도 한 그룹의 양수 표준편차가 필요합니다. 변동이 전혀 없으면 p-value를 추정하지 않습니다.", "A Welch test needs at least two observations per arm and positive standard deviation in at least one arm. No p-value is estimated when there is no variation.")
                      : analyzeContinuous.reason === "numerical_error"
                        ? tr("입력값의 크기가 계산 가능한 범위를 벗어나 평균 차이와 불확실성을 안전하게 계산하지 못했습니다. 단위를 축소해 다시 입력하세요. 이 상태에서는 p-value를 만들지 않습니다.", "The input scale exceeds the safe numerical range for the mean difference and uncertainty. Rescale the unit and try again. No p-value is produced in this state.")
                        : tr("각 그룹은 n ≥ 2이고, mean / sd는 숫자이며, sd ≥ 0이어야 합니다.", "Each arm needs n ≥ 2; mean and sd must be numeric, and sd must be ≥ 0.")}</p></div></div>
                  ) : (() => {
                    const { r, smallSample } = analyzeContinuous;
                    const liftPositive = r.liftAbs >= 0;
                    return (
                      <>
                        {smallSample && (
                          <div className="callout warn" style={{ marginBottom: "0.75rem" }}><div className="ico">!</div><div className="body"><strong>{tr("샘플 크기가 작습니다 (n < 30)", "Sample size is small (n < 30)")}</strong><p>{tr("Student-t 분포로 계산했지만 작은 표본은 이상치와 분포 가정에 민감합니다. 원자료 분포를 확인하고 가능하면 표본을 더 모으세요.", "The calculation uses the Student-t distribution, but a small sample remains sensitive to outliers and distribution assumptions. Inspect the raw distribution and collect more observations when possible.")}</p></div></div>
                        )}
                        <div className="ab-result-split">
                          <div className="ab-result-block" style={{ gridColumn: "1 / -1" }}>
                            <div className="ab-result-block-title">{tr("Welch t 검정 · 평균 비교", "Welch's t-test · mean comparison")}</div>
                            <p className="muted">{tr("두 그룹의 관측값이 서로 독립이고 측정 단위가 같다고 가정합니다. 매출은 증가, CPR 같은 비용은 감소가 유리할 수 있어요.", "Assumes independent observations and the same units in both groups. Higher revenue or lower costs such as CPR may be preferable.")}</p>
                            <div className="ab-stats-grid">
                              <div className="ab-stat"><div className="ab-stat-label">{tr("평균 A / B", "Mean A / B")}</div><div className="ab-stat-value tnum">{fmtMean(r.meanA, currency)} / {fmtMean(r.meanB, currency)}</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">{tr("표준편차 A / B", "Standard deviation A / B")}</div><div className="ab-stat-value tnum">{fmtMean(r.sdA, currency)} / {fmtMean(r.sdB, currency)}</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">{tr("절대 차이 (B - A)", "Absolute difference (B - A)")}</div><div className="ab-stat-value tnum">{fmtMean(r.liftAbs, currency)}</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">{tr("상대 Lift", "Relative lift")}</div><div className="ab-stat-value tnum">{r.meanA > 0 ? (r.liftRel * 100).toFixed(2) + "%" : tr("기준 평균이 0 이하라 계산할 수 없어요.", "Unavailable for a nonpositive baseline.")}</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">t-score</div><div className="ab-stat-value tnum">{r.z.toFixed(3)}</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">p-value</div><div className="ab-stat-value tnum">{formatExperimentP(r.pValue)} <PvBadge p={r.pValue} locale={locale} /></div></div>
                              <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("평균차 95% CI", "Mean difference 95% CI")}</div><div className="ab-stat-value tnum">[ {fmtMean(r.ciLow95, currency)} , {fmtMean(r.ciHigh95, currency)} ]</div></div>
                              <div className="ab-stat"><div className="ab-stat-label">Welch-Satterthwaite df</div><div className="ab-stat-value tnum">{r.df.toFixed(1)}</div></div>
                              <div className="ab-stat" style={{ gridColumn: "1 / -1" }}><div className="ab-stat-label">{tr("판정", "Verdict")}</div><div className="ab-stat-value" style={{ fontWeight: 600 }}>{r.pValue < 0.05 ? (liftPositive ? tr("통계적으로 유의한 증가", "Statistically significant increase") : tr("통계적으로 유의한 감소", "Statistically significant decrease")) : tr("비유의 (Inconclusive)", "Not significant (Inconclusive)")}</div></div>
                            </div>
                          </div>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* ===== Threshold mode ===== */}
            {mode === "threshold" && (
              <div>
                <h2 className="section-title">{tr("이 표본에서 어디까지 판단할 수 있나?", "How far can this sample support a decision?")}</h2>
                <p style={{ color: "var(--text-secondary)" }}>
                  {tr(
                    <>α = 0.05, Power = 0.80 기준 그룹당 필요 샘플 사이즈 매트릭스 ({thresholdMatrix.kind === "binary" ? "Binary · CVR" : "Continuous · CV = σ/μ 사용, baseline 값에 무관"}). 일평균 트래픽으로 나누면 테스트 기간 산정 가능.</>,
                    <>Required sample size per arm at α = 0.05, Power = 0.80 ({thresholdMatrix.kind === "binary" ? "Binary · CVR" : "Continuous · uses CV = σ/μ, independent of the baseline value"}). Divide by average daily traffic to estimate test duration.</>,
                  )}
                </p>
                <div className="table-wrap" style={{ marginBottom: "1.5rem" }}>
                  <table className="data">
                    <thead>
                      <tr>
                        <th>{thresholdMatrix.kind === "binary" ? "Baseline CVR ↓ \\ MDE →" : "CV (σ/μ) ↓ \\ MDE →"}</th>
                        {thresholdMatrix.mdes.map((m) => <th key={m}>{(m * 100).toFixed(0)}%</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {(thresholdMatrix.kind === "binary" ? thresholdMatrix.baselines : thresholdMatrix.cvs).map((rowKey, i) => (
                        <tr key={rowKey}>
                          <td><strong>{thresholdMatrix.kind === "binary" ? `${(rowKey * 100).toFixed(0)}%` : rowKey.toFixed(2)}</strong></td>
                          {thresholdMatrix.cells[i].map((n, j) => <td key={j} className="tnum">{isFinite(n) ? n.toLocaleString() : "—"}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {thresholdMatrix.kind === "continuous" && (
                  <p style={{ fontSize: "var(--fs-sm)", color: "var(--text-secondary)", marginBottom: "1rem" }}>
                    {tr(
                      <>예시: ARPPU 평균 {sym}3,500, σ {sym}1,200 → CV ≈ 0.34 → MDE 10% 탐지에 그룹당 약 {STATS.sampleSizeContinuous({ baselineMean: 1, mdeRelative: 0.1, sigma: 0.34 }).n.toLocaleString()}명 필요.</>,
                      <>Example: ARPPU average {sym}3,500, σ {sym}1,200 → CV ≈ 0.34 → detecting a 10% MDE needs about {STATS.sampleSizeContinuous({ baselineMean: 1, mdeRelative: 0.1, sigma: 0.34 }).n.toLocaleString()} per arm.</>,
                    )}
                  </p>
                )}
                <h3 className="sub-title">{tr("권장 사항", "Recommendations")}</h3>
                <ul>
                  <li><strong>{tr("샘플 부족 (그룹당 1,000 미만)", "Insufficient sample (under 1,000 per arm)")}</strong> → {tr("검정 신뢰성 낮음. MDE 상향 또는 기간 연장", "Low test reliability. Raise the MDE or extend the duration")}</li>
                  <li><strong>{tr("샘플 충분 (10,000+)", "Sufficient sample (10,000+)")}</strong> → {tr("α=0.05, Power=0.80 표준. 엄격한 결정엔 α=0.01", "α=0.05, Power=0.80 is standard. Use α=0.01 for stricter decisions")}</li>
                  <li><strong>{tr("매우 큰 샘플 (100,000+)", "Very large sample (100,000+)")}</strong> → {tr("작은 차이도 유의. 실질적 의미(practical significance) 별도 판단", "Even tiny differences become significant. Judge practical significance separately")}</li>
                  <li><strong>{tr("멀티 변형 (A/B/C/D…)", "Multiple variants (A/B/C/D…)")}</strong> → {tr("Bonferroni 보정: α를 변형 수로 나눔", "Bonferroni correction: divide α by the number of variants")}</li>
                  <li><strong>{tr("조기 종료(peeking) 금지", "No early stopping (peeking)")}</strong> → {tr("사전 계산 샘플 도달 전 중단 시 1종 오류율 폭증", "Stopping before reaching the pre-calculated sample size inflates the Type I error rate")}</li>
                  {thresholdMatrix.kind === "continuous" && <li><strong>{tr("연속 데이터 σ 추정", "Estimating σ for continuous data")}</strong> → {tr("과거 동일 지표의 표준편차 사용. 없으면 1주 파일럿으로 추정", "Use the standard deviation from the same historical metric. If unavailable, estimate with a 1-week pilot")}</li>}
                </ul>
              </div>
            )}
          </section>

          <RecipeBlock className="block" id="s-powercurve">
            <h2 className="section-title">{tr("감지 가능한 차이는 어느 정도인가?", "What size of difference can this test detect?")}</h2>
            <p style={{ color: "var(--text-secondary)" }}>{tr("표본 수(그룹당)가 커질수록 통계적으로 탐지 가능한 최소 효과 크기(MDE)가 줄어듭니다. baseline 전환율이 낮을수록 더 많은 표본이 필요합니다.", "As the sample size (per arm) grows, the minimum detectable effect (MDE) shrinks. A lower baseline conversion rate needs more samples.")}</p>
            <div className="ab-form-grid">
              <div className="ab-field">
                <label htmlFor="ab-pc-rate">{tr("현재 전환율 (%) · baseline", "Current conversion rate (%) · baseline")}</label>
                <input id="ab-pc-rate" type="number" required aria-invalid={!powerPoints}
                  aria-describedby={curveSummary ? "ab-pc-summary" : "ab-pc-error"} step="0.01" min="0.01" max="99.99" value={pcBaseline} onChange={(e) => setPcBaseline(e.target.value)} />
              </div>
              <div className="ab-field">
                <label htmlFor="ab-pc-alpha">{tr("유의수준 α", "Significance level α")}</label>
                <select id="ab-pc-alpha" value={pcAlpha} onChange={(e) => setPcAlpha(e.target.value)}>
                  <option value="0.10">{tr("0.10 (90% 신뢰)", "0.10 (90% confidence)")}</option>
                  <option value="0.05">{tr("0.05 (95% 신뢰)", "0.05 (95% confidence)")}</option>
                  <option value="0.01">{tr("0.01 (99% 신뢰)", "0.01 (99% confidence)")}</option>
                </select>
              </div>
              <div className="ab-field">
                <label htmlFor="ab-pc-power">{tr("검정력 (Power)", "Statistical power")}</label>
                <select id="ab-pc-power" value={pcPower} onChange={(e) => setPcPower(e.target.value)}>
                  <option value="0.70">0.70</option>
                  <option value="0.80">0.80</option>
                  <option value="0.90">0.90</option>
                </select>
              </div>
            </div>
            {curveSummary ? <>
              <p className="tnum" id="ab-pc-summary" role="status">{curveSummary}</p>
              <FigureHead exportTitle={tr("실험 검정력 곡선", "Experiment power curve")} target={() => document.getElementById("ab-power-chart")} fileName="ab_power_curve" locale={locale} />
              <div className="chart-container" style={{ height: "340px" }}>
                <canvas id="ab-power-chart" role="img" aria-label={tr("검정력 곡선", "Power curve")} aria-describedby="ab-pc-summary" />
              </div>
            </> : <p id="ab-pc-error" role="alert" className="callout warn">{!powerPoints
              ? tr("현재 전환율을 0.01~99.99% 범위에서 소수 둘째 자리까지 입력하세요.", "Enter a conversion rate from 0.01% to 99.99% with up to two decimal places.")
              : tr("표시 범위에서 MDE를 추정할 수 없어요. 기준율과 검정력을 확인하세요.", "MDE is unavailable for this sample range. Check the baseline and power.")}</p>}
          </RecipeBlock>

          <section data-information-section="" className="block" id="s-notes">
            <header data-information-heading="" className="section-title" style={{ }}>{tr("전문가용 통계 노트", "Statistical notes for experts")}</header>
            <ul>
              <li><strong>Binary (CVR) · z-test</strong>: <code className="inline">z = (p̂_B - p̂_A) / √(p̄(1-p̄)(1/n_A + 1/n_B))</code>. {tr("희소 표본은 Fisher 정확검정으로 판정합니다.", "Sparse samples use Fisher’s exact test for the verdict.")}</li>
              <li><strong>Binary · Sample Size</strong>: <code className="inline">n = 2 × (z_α/2 + z_β)² × p̄(1-p̄) / δ²</code></li>
              <li><strong>Continuous · Welch t</strong>: <code className="inline">t = (μ̂_B - μ̂_A) / √(s_A²/n_A + s_B²/n_B)</code>. {tr("Welch–Satterthwaite 자유도의 Student-t 분포로 p-value와 95% 신뢰구간을 함께 계산합니다.", "The p-value and 95% confidence interval use the Student-t distribution with Welch–Satterthwaite degrees of freedom.")}</li>
              <li><strong>Bayesian</strong>: {tr("Binary 전용. 사전 Beta(1,1), 사후 Beta(1+x, 1+n-x)를 결정론적 수치계산(정확 유한합·정규근사·적응형 적분)으로 비교합니다.", "Binary only. Beta(1+x, 1+n-x) posteriors under a Beta(1,1) prior are compared deterministically using an exact finite sum, normal approximation, or adaptive integration.")}</li>
              <li><strong>{tr("예산 계산", "Budget calculation")}</strong>: <code className="inline">Total Budget = n_per_arm × (unit_cost_A + unit_cost_B)</code>.</li>
              <li><strong>{tr("파워 커브", "Power curve")}</strong>: {tr("sample size 기준으로 역산(이분 탐색)하여 탐지 가능한 최소 MDE 도출.", "Derived by inverting sample size (binary search) to find the minimum detectable MDE.")}</li>
            </ul>
          </section>
        </>
      )}

      {activeTab === "readout" && (
        <>
          {/* 결과가 있으면 데이터·설계 확인은 맥락 한 줄 + "조건 바꾸기" 창으로 접는다(§1.1c 결정 4). */}
          {readoutData?.sig && (
            <ReportContext locale={locale} dialogTitle={tr("데이터와 실험 설계", "Data and test design")} parts={[
              { text: isDemoData(csvData) ? tr("예시 데이터", "Sample data") : (csvData?.fileName || tr("업로드한 데이터", "Uploaded data")), emphasis: true },
              { text: tr(`${(csvData?.raw?.length || 0).toLocaleString()}행`, `${(csvData?.raw?.length || 0).toLocaleString()} rows`) },
              { text: readoutData.mass?.rows?.length ? tr(`그룹 ${readoutData.mass.rows.length}개`, `${readoutData.mass.rows.length} groups`) : "Control vs Test" },
              hasTwoArms && { text: isDesignConfirmed ? tr("사전 설계 직접 확인", "Design self-reported") : tr("설계 미확인", "Design not confirmed") },
              { text: designSummary(srm.status, locale) },
            ]}>
              {designCheck}
              {uploader}
            </ReportContext>
          )}
          {!readoutData && <section className="block" id="s-prep">
            <h2 className="section-title">{tr("데이터 준비", "Data setup")}</h2>
            {!readoutData ? (
              <div className="callout warning">
                <div className="ico">!</div>
                <div className="body">
                  <strong>{tr("실험 결과 CSV 업로드 대기", "Waiting for experiment result CSV upload")}</strong>
                  <p style={{ margin: "2px 0 6px" }}>{tr(
                    <>그룹별 1행. <strong>필수</strong>: 대조군 여부(is_control) · 전환수(numerator) · 그룹 인원(denominator). <strong>옵션</strong>: 변형 그룹(arm_id)이 있으면 Variant A/B/C… 대량검정.</>,
                    <>One row per arm. <strong>Required</strong>: control flag (is_control) · conversions (numerator) · arm size (denominator). <strong>Optional</strong>: with a variant column (arm_id), run mass tests across Variant A/B/C…</>,
                  )}</p>
                  <div style={{ margin: "6px 0 4px" }}>
                    <button className="ab-pill" onClick={downloadAbTemplate}>{tr("A/B 템플릿 CSV (예시 포함)", "A/B template CSV (with examples)")}</button>
                  </div>
                  <ToolTemplateAction
                    toolId="5-4"
                    locale={locale}
                    reason={tr("빈 매핑 템플릿으로 팀의 원본 컬럼을 먼저 정렬하세요", "Use the blank mapping template to align source columns with your team")}
                    source="experiment_empty_state"
                  />
                  <p className="muted">{armFlagHint}</p>
                  <div style={{ marginTop: "1rem" }}>{uploader}</div>
                </div>
              </div>
            ) : null}
          </section>}

          {readoutData?.issues ? (
            <>
              <div className="callout warn" role="alert"><div className="ico">!</div><div className="body">
                <strong>{tr("판독할 수 없는 행이 있습니다", "Some rows cannot be read")}</strong>
                <p>{describeExperimentIssues(readoutData, locale)}</p>
              </div></div>
              {uploader}
            </>
          ) : readoutData && (
            <>
              <section className="block" id="s-readout-sig">
                <div className="section-head">
                  <h2 className="section-title">{tr("유의성 검정 (Control vs Test)", "Significance test (Control vs Test)")}</h2>
                </div>
                {readoutData.sig ? (() => {
                  const s = readoutData.sig;
                  const liftPositive = s.liftAbs >= 0;
                  const exact = s.testMethod === "fisher";
                  const method = testLabel(s, tr);
                  const pp = tr("%p", " pp");
                  const isSignificant = s.pValue < 0.05;
                  const testArmCount = readoutData.mass
                    ? readoutData.mass.rows.filter((row) => !row.isControl).length
                    : 1;
                  // arm_id가 여러 개인 CSV의 2-arm 수치는 모든 variant를 합친 가상
                  // Test다. 실행 대상을 특정할 수 없으므로 mass 표에서 arm을 고르기 전에는
                  // 결정 초안을 만들지 않는다.
                  const canPrefillDecision = Number.isFinite(s.pValue)
                    && Number.isFinite(s.liftRel)
                    && testArmCount === 1 && srm.status === "no_alarm";
                  const conclusion = isSignificant
                    ? tr(
                        liftPositive ? "Test 전환율이 Control보다 유의하게 높았습니다" : "Test 전환율이 Control보다 유의하게 낮았습니다",
                        liftPositive ? "Test conversion rate was significantly higher than Control" : "Test conversion rate was significantly lower than Control",
                      )
                    : tr(
                        "현재 표본에서는 Test와 Control 전환율 차이를 판정할 수 없습니다",
                        "The current sample cannot distinguish the Test and Control conversion rates",
                      );
                  const action = isSignificant
                    ? liftPositive
                      ? tr(
                          "Test를 제한적으로 롤아웃하고 Control을 유지해 전환율을 계속 비교한다",
                          "Run a limited rollout of Test while keeping Control and continue comparing conversion rates",
                        )
                      : tr(
                          "Test 출시를 보류하고 Control을 유지한다",
                          "Hold the Test launch and keep Control",
                        )
                    : tr(
                        "사전 계획한 표본 수에 도달할 때까지 Control과 Test를 유지하고 판정을 보류한다",
                        "Keep Control and Test running and defer the decision until the pre-planned sample size is reached",
                      );
                  const metric = tr("Control 대비 Test 전환율", "Test conversion rate vs Control");
                  const baseline = tr(
                    `${readoutData.cRate.toFixed(2)}% (Control 전환율)`,
                    `${readoutData.cRate.toFixed(2)}% (Control conversion rate)`,
                  );
                  const reviewQuestion = isSignificant
                    ? liftPositive
                      ? tr(
                          `제한적 롤아웃에서도 Test 전환율이 Control 기준 ${readoutData.cRate.toFixed(2)}%보다 높게 유지됐는가?`,
                          `During the limited rollout, did Test conversion rate remain above the Control baseline of ${readoutData.cRate.toFixed(2)}%?`,
                        )
                      : tr(
                          `Test 출시를 보류한 동안 Control 전환율이 ${readoutData.cRate.toFixed(2)}% 기준을 유지했는가?`,
                          `While the Test launch was on hold, did the Control conversion rate hold its ${readoutData.cRate.toFixed(2)}% baseline?`,
                        )
                    : tr(
                        `사전 계획한 표본 수에 도달한 뒤 Test 전환율이 Control 기준 ${readoutData.cRate.toFixed(2)}%와 구분되는가?`,
                        `After reaching the pre-planned sample size, is the Test conversion rate distinguishable from the ${readoutData.cRate.toFixed(2)}% Control baseline?`,
                      );
                  return (
                    <ResultActionCard
                      coreFigure={<PlotRows locale={locale} title={tr("그룹별 관측 전환율","Observed conversion by arm")}
                        format={v=>(100*v).toFixed(2)+"%"}
                        rows={readoutData.mass?.rows?.map((row,i)=>({
                          id:i,label:row.name+(row.isControl?tr(" · 대조"," · control"):""),value:row.rate,
                          detail:<>{tr("표본 ","Sample ")}{row.n.toLocaleString()} · {row.isControl?tr("기준 그룹","Reference arm"):
                            testLabel(row,tr)+" · Holm p "+formatExperimentP(row.pValue)+" · "+gapLabel(row.rate-s.pA,tr)}</>
                        }))||[
                          {id:"c",label:"Control",value:s.pA,detail:readoutData.cNum+" / "+readoutData.cDen},
                          {id:"t",label:"Test",value:s.pB,detail:readoutData.tNum+" / "+readoutData.tDen+" · "+method+" · p "+formatExperimentP(s.pValue)}
                        ]}/>}
                      toolId="5-4"
                      locale={locale}
                      decisionReview={canPrefillDecision}
                      onOpenProjects={() => rememberReadout(canPrefillDecision)}
                      decisionPrefill={canPrefillDecision ? { conclusion, action, metric, baseline, reviewQuestion } : null}
                      resultState={srm.status === "mismatch" ? "insufficient" : "ready"}
                      tone={srm.status === "mismatch" ? "neutral" : isSignificant ? (liftPositive ? "good" : "bad") : "neutral"}
                      title={tr("결론 — Control vs Test", "Conclusion — Control vs Test")}
                      headline={abHeadline({ srmMismatch: srm.status === "mismatch", significant: isSignificant, liftRel: s.liftRel, controlRate: readoutData.cRate, testRate: readoutData.tRate, testArmCount, locale })}
                      points={testArmCount > 1 ? [{
                        cls: "muted",
                        text: tr(
                          `이 수치는 ${testArmCount}개 variant를 합친 참고값입니다. 합산값만으로 개별 실험군을 선택할 수 없습니다. 그룹별 차이와 Holm 보정 p값을 확인하세요.`,
                          `This combines ${testArmCount} variants. A pooled result cannot identify a winning variant. Check each difference and its Holm-adjusted p-value.`,
                        ),
                      }] : []}
                      stats={[
                        { label: tr("Control 전환율", "Control rate"), value: `${readoutData.cRate.toFixed(2)}%`, detail: `${readoutData.cNum.toLocaleString()}/${readoutData.cDen.toLocaleString()}` },
                        { label: tr("Test 전환율", "Test rate"), value: `${readoutData.tRate.toFixed(2)}%`, detail: `${readoutData.tNum.toLocaleString()}/${readoutData.tDen.toLocaleString()}` },
                        s.liftRel == null
                          ? { label: tr("절대 차이", "Absolute difference"), value: gapLabel(s.liftAbs, tr) }
                          : { label: tr("상대 Lift", "Relative lift"), value: `${s.liftRel >= 0 ? "+" : ""}${(s.liftRel * 100).toFixed(2)}%`, detail: gapLabel(s.liftAbs, tr) },
                        { label: method + " · p-value", value: formatExperimentP(s.pValue), detail: srm.status === "mismatch" || !isSignificant ? tr("판정 보류", "Inconclusive") : tr("차이 후보", "Difference candidate") },
                      ]}
                      workbookExport={() => ({
                        calculationMode: exact || readoutData.mass ? "hybrid_engine_output" : "exact_after_preprocessing",
                        calculationTables: [{
                          name: "EXPERIMENT_DESIGN",
                          title: tr("설계·SRM·동등성 점검", "Design, SRM and equivalence checks"),
                          rows: [["design_confirmed", "planned_control_share", "srm_status", "srm_p", "alarm_threshold", "equivalence_status", "margin_pp", "lower_90_pp", "upper_90_pp"],
                            [hasTwoArms ? isDesignConfirmed : "", srm.share ?? "", srm.status, srm.pValue ?? "", hasTwoArms ? 0.001 : "", equivalence.status, equivalence.margin ?? "", equivalence.lowerPp ?? "", equivalence.upperPp ?? ""]],
                        }, {
                          name: "AB_READOUT",
                          title: tr("Control·Test 두 비율 검정", "Control vs Test two-proportion test"),
                          note: tr("기준율 0이면 상대 Lift는 빈칸입니다. Fisher p값은 분석 시점의 고정값입니다. 입력 변경 후 사이트에서 다시 판독하세요.", "Relative lift is blank at a zero baseline. Fisher p-values are fixed at analysis time. Rerun the test after edits."),
                          rows: [
                            ["control_conversions_input", "control_denominator_input", "test_conversions_input", "test_denominator_input", "control_rate", "test_rate", "absolute_difference", "relative_lift", "pooled_rate", "z_score", "two_sided_p_value", "test_method", "absolute_difference_pp"],
                            [
                              readoutData.cNum, readoutData.cDen, readoutData.tNum, readoutData.tDen,
                              { formula: "=A2/B2", numberFormat: "0.00%" },
                              { formula: "=C2/D2", numberFormat: "0.00%" },
                              { formula: "=F2-E2", numberFormat: "0.00%" },
                              { formula: '=IF(E2=0,"",F2/E2-1)', numberFormat: "0.00%" },
                              { formula: "=(A2+C2)/(B2+D2)", numberFormat: "0.00%" },
                              exact ? "" : { formula: "=G2/SQRT(I2*(1-I2)*(1/B2+1/D2))" },
                              exact ? s.pValue : { formula: "=ERFC(ABS(J2)/SQRT(2))" },
                              s.testMethod, { formula: "=G2*100", numberFormat: "0.00" },
                            ],
                          ],
                        }, ...(readoutData.mass?.rows?.length ? [{
                          name: "AB_ARM_OUTPUT",
                          title: tr("arm별 엔진 출력", "Engine output by arm"),
                          note: tr("다중 비교의 Holm 보정과 Bayesian 승률은 브라우저 엔진 출력", "Holm adjustment and Bayesian win probability are browser-engine outputs"),
                          rows: [
                            ["arm", "is_control", "sample_size", "conversion_rate_engine", "relative_lift_engine", "z_engine", "holm_p_engine", "test_method_engine", "ci_low_approx_pp", "ci_high_approx_pp", "bayesian_win_probability_engine", "absolute_difference_pp"],
                            ...readoutData.mass.rows.map(row => [row.name, row.isControl ? 1 : 0, row.n, row.rate,
                              row.isControl || !readoutData.cNum ? "" : row.liftRel,
                              row.isControl || row.testMethod === "fisher" ? "" : row.z,
                              row.isControl ? "" : row.pValue, row.testMethod ?? "",
                              row.isControl ? "" : row.ciLow95 * 100, row.isControl ? "" : row.ciHigh95 * 100,
                              row.isControl ? "" : row.probBWins, row.isControl ? "" : (row.rate - s.pA) * 100]),
                          ],
                        }] : [])],
                        method: {
                          name: exact ? "Fisher exact test" : "two-proportion-z-test",
                          version: "ab-readout-v2",
                          assumptions: [tr("그룹 합계는 현재 매핑과 arm 선택을 반영한 전처리 입력입니다.", "Arm totals are preprocessing inputs from the current mapping and arm selection.")],
                          limitations: [tr("비유의는 현재 표본에서 판단 보류입니다. 각 그룹의 Holm 보정값과 베이지안 추정치는 분석 시점의 값입니다.", "Non-significance is inconclusive. Per-arm Holm and Bayesian estimates are fixed at analysis time."), ...(exact ? [intervalNote(tr)] : [])],
                        },
                      })}
                    >
                      <div className="analysis-evidence-strip">
                        <p>{tr("통계적 차이와 실행 가능한 개선인지는 구분해서 판단하세요.", "Distinguish statistical differences from actionable improvements.")}</p>
                        <InfoPopover label={tr("통계·해석 기준", "Statistics and interpretation")} glyph={tr("통계·해석 기준", "Statistics and interpretation")} className="analysis-evidence-button">
                          <p className="tnum">{method} · {formatExperimentP(s.pValue, true)} <PvBadge p={s.pValue} locale={locale} /></p>
                          <p className="tnum">{!exact && `z=${s.z.toFixed(3)} · `}{tr("절대 차이 근사", "Approx. absolute difference")} 95% CI [{(s.ciLow95 * 100).toFixed(2)}{pp}, {(s.ciHigh95 * 100).toFixed(2)}{pp}]</p>
                          {exact && <p>{intervalNote(tr)}</p>}
                          <p>{tr("비유의는 효과 없음의 증명이 아니라 현재 표본에서 판정 보류입니다.", "Non-significance is not proof of no effect; it is inconclusive for the current sample.")}</p>
                          <p>{tr("사전 MDE·검정력을 지정하지 않은 사후 판정에서는 검정력을 역산하지 않습니다. 설계 탭의 목표 Power와 필요한 표본을 함께 기록하세요.", "Post-hoc power is not back-calculated without a pre-specified MDE and target power. Record the target power and required sample size in the design tab.")}</p>
                        </InfoPopover>
                      </div>
                    </ResultActionCard>
                  );
                })() : (
                  <div className="callout warn"><div className="ico">!</div><div className="body"><strong>{tr("Control/Test 양쪽 데이터가 필요합니다", "Data for both Control and Test is required")}</strong><p>{tr("is_control 컬럼으로 대조군을 구분하고 numerator/denominator를 채우세요.", "Use the is_control column to mark the control arm and fill in numerator/denominator.")}</p></div></div>
                )}
              </section>

              {readoutData.mass && readoutData.mass.control && (
                <section className="block" id="s-readout-mass">
                  <h2 className="section-title">{tr("대량 검정 (arm_id별)", "Mass test (by arm_id)")}</h2>
                  <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", margin: "6px 0 10px" }}>
                    {tr(
                      <>대조군: <strong>{readoutData.mass.control.name}</strong> (n={readoutData.mass.control.n.toLocaleString()}, 전환율 {((readoutData.mass.control.x / readoutData.mass.control.n) * 100).toFixed(2)}%)</>,
                      <>Control: <strong>{readoutData.mass.control.name}</strong> (n={readoutData.mass.control.n.toLocaleString()}, conversion rate {((readoutData.mass.control.x / readoutData.mass.control.n) * 100).toFixed(2)}%)</>,
                    )}
                  </p>
                  <p className="muted">{tr("판정은 각 검정의 Holm 보정 p값을 따릅니다. 95% CI는 다중비교 보정 전의 정규근사 구간입니다.", "Use Holm-adjusted p-values for decisions. The 95% CIs are unadjusted normal approximations.")}</p>
                  {readoutData.cNum === 0 && <p>{tr("대조군 전환율이 0%라 절대 차이만 표시합니다.", "Control converted at 0%, so only absolute differences are available.")}</p>}
                  <DataTable
                    ariaLabel={tr("그룹별 전환율과 Holm 보정 p값", "Conversion rates and Holm-adjusted p-values by arm")}
                    rows={readoutData.mass.rows}
                    rowKey={(r, i) => i}
                    emptyText={tr("데이터 없음", "No data")}
                    columns={[
                      { key: "name", label: "Arm", align: "left", fmt: (_, r) => <>{r.name}{r.isControl ? <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}> (control)</span> : ""}</> },
                      { key: "n", label: tr("표본수", "Sample size"), align: "right", fmt: (v) => v.toLocaleString() },
                      { key: "rate", label: tr("전환율", "Conv. rate"), align: "right", fmt: (v) => (v * 100).toFixed(2) + "%" },
                      { key: "gap", label: tr("절대 차이", "Absolute difference"), align: "right", fmt: (_, r) => r.isControl ? "—" : gapLabel(r.rate - readoutData.sig.pA, tr) },
                      { key: "liftRel", label: tr("대조군 대비 Lift", "Lift vs control"), align: "right", fmt: (_, r) => r.isControl || !readoutData.cNum ? "—" : (r.liftRel * 100).toFixed(2) + "%" },
                      { key: "z", label: "z", align: "right", fmt: (_, r) => r.isControl || r.testMethod === "fisher" ? "—" : r.z.toFixed(3) },
                      { key: "pValue", label: "Holm p-value", align: "right", fmt: (_, r) => r.isControl ? "—" : formatExperimentP(r.pValue) },
                      { key: "testMethod", label: tr("검정", "Test"), align: "left", fmt: (_, r) => r.isControl ? "—" : testLabel(r, tr) },
                      { key: "ci", label: tr("95% CI (절대차)", "95% CI (abs. diff.)"), align: "right", fmt: (_, r) => r.isControl ? "—" : `[${(r.ciLow95 * 100).toFixed(2)}${tr("%p", " pp")}, ${(r.ciHigh95 * 100).toFixed(2)}${tr("%p", " pp")}]` },
                      { key: "probBWins", label: "P(B>A)", align: "right", fmt: (_, r) => r.isControl ? "—" : isNaN(r.probBWins) ? "—" : (r.probBWins * 100).toFixed(1) + "%" },
                      { key: "sigv", label: tr("유의성", "Significance"), align: "left", fmt: (_, r) => r.isControl ? <span className="pill tier-3">{tr("대조군", "Control")}</span> : r.pValue < 0.01 ? <span className="pill tier-1">p &lt; 0.01</span> : r.pValue < 0.05 ? <span className="pill tier-2">p &lt; 0.05</span> : <span className="pill tier-3">{tr("비유의", "Not sig.")}</span> },
                    ]}
                  />
                </section>
              )}

              <RecipeBlock className="block" id="s-readout-chart">
                <FigureHead title={tr("판독 결과 차트", "Readout result chart")} target={() => document.getElementById("ab-bar")} fileName="ab_readout" locale={locale} />
                <div className="chart-container" style={{ height: "300px" }}>
                  <canvas id="ab-bar"></canvas>
                </div>
              </RecipeBlock>
              {incrementalityHint}
            </>
          )}
        </>
      )}

      </div>
    </div>
  );
}
