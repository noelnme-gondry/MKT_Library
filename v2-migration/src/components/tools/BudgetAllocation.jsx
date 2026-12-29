"use client";
import PlotRows from "@/components/ds/PlotRows";
import { efficiencyUnitLabel } from "@/lib/efficiencyUnits";
import { objectParticle } from "@/lib/vocabulary/hangulMatch";
import AllocationPreviewNotice from "@/components/ds/AllocationPreviewNotice";
import { FigureHead } from "@/components/ds/FigurePngButton";
import { allocationAccountSteps } from "@/lib/recipe/allocationRecipe";
import { useAllocationRecipe } from "@/lib/recipe/useAllocationRecipe";
import { useAccountRecipes } from "@/lib/recipe/useAccountRecipes";
import RecipeCommandInput from "@/components/ds/RecipeCommandInput";
import { AnalysisExportProvider } from "@/lib/analysis-export/AnalysisExportContext";
import { localizedTool } from "@/lib/toolConnections";
import { figureExportSettings, exportLimitations } from "@/lib/analysis-export/exportOptions";
import { isDemoData } from "@/lib/dataOrigin";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import BlockedOptionsNote from "@/components/ds/BlockedOptionsNote";
import AllocationChartCountries from "@/components/tools/AllocationChartCountries";
import { allocationScenarioView } from "@/lib/analysis-results/allocationPresentation";
import AllocationDistribution from "@/components/tools/AllocationDistribution";
import AllocationScopeControl from "@/components/tools/AllocationScopeControl";
import ResultPeriodPicker from "@/components/ds/ResultPeriodPicker";
import ModalDialog, { ModalTitle } from "@/components/ds/ModalDialog";
import { budgetInputRange, budgetPeriodDays, formatBudgetInput, readBudgetAmount } from "@/lib/budgetPlanner/budgetInput";
import { periodProblem } from "@/lib/analysisPeriod";
import PillGroup from "@/components/ds/PillGroup";
import Chart from "@/utils/chartGlobals";
import { useAppStore, computeAnalyzeSig, findMeta } from "@/store/useDataStore";
import PeriodSensitivityPanel from "@/components/ds/PeriodSensitivityPanel";
import { splitObservationPeriods, comparePeriodDirections } from "@/lib/analysis-results/periodSensitivity";
import { ALLOC_MATH } from "@/utils/allocationMath";
import { allocResponseCurve, isAllocCurveSegmentEstimated } from "@/utils/allocResponseCurve";
import { getMappedRows, effectiveDenomBasis } from "@/utils/dashboardAggregator";
import CsvUploader from "@/components/CsvUploader";
import BasisCurrencyToggleBar from "@/components/dashboard/BasisCurrencyToggleBar";
import AnalysisControlBar from "@/components/dashboard/AnalysisControlBar";
import ToolPageShell from "@/components/ToolPageShell";
import ResultActionCard from "@/components/ds/ResultActionCard";
import { ToolCoreFigure } from "@/components/assistant/ResultCharts";
import { budgetShiftFigure } from "@/lib/assistant/coreFigures";
import { allocConfidence } from "@/utils/allocationConfidence";
import AllocationResultWorkspace from "@/components/tools/AllocationResultWorkspace";
import { AllocationActionSummary, AllocationHeadline, allocationActionPoints, PlannerChangeBreakdown, PlannerCreativeStatus, PlannerForecast, PlannerPlanReview, PlannerTargetStatus } from "@/components/tools/AllocationPlannerPanels";
import DataTable from "@/components/ds/DataTable";
import { allocationCadence, prepareAllocationObservations, allocationHistory } from "@/utils/allocationObservations";
import { allocationOutlierOptions as getOutlierOpts, allocationPointMap, fitAllocationChannel, allocationModelMap, ALLOCATION_MODEL_TYPES as TREND_TYPE_LABEL, ALLOCATION_PREDICTION_METRICS } from "@/utils/allocationModels";
import { allocationAt, deltaAllocationAt, plannerEvidence, plannerFrontier, plannerScenarios, prepareAllocationPlanner } from "@/lib/budgetPlanner/allocationAdapter";
import { createAllocationPlanSnapshot, findAllocationPlanMatches, plannerDowngradeUnits, planReviewText } from "@/lib/budgetPlanner/planReview";
import { allocationHeadline, allocationIssues, allocationMoves, allocationPredictionComparison, moveGroups } from "@/lib/budgetPlanner/allocationActions";
import { addDays as plannerAddDays } from "@/lib/budgetPlanner/plannerStats";
import { appendDecisionEpisode, toLocalDecisionDate } from "@/lib/decisionReview";
import ReviewSaveDialog from "@/components/ReviewSaveDialog";
import { allocationCostWorkbook } from "@/lib/analysis-export/allocationCostWorkbook";
import DownloadHub from "@/components/ds/DownloadHub";
import { buildResultManifest } from "@/lib/analysis-results/resultManifest";
import { CHART_THEME, getCssVar } from "@/utils/chartUtils";
import { fmtCurrencyCompact, sourceCurrencyOf } from "@/utils/format";
import {
  getRowGroupKey,
  computeAllocSummary,
  isAllocationFullyFunded,
  selectBudgetForTarget,
} from "@/utils/budgetAllocTool";

const CURRENCY_SYMBOLS = { KRW: "₩", USD: "$" };
const EMPTY_ALLOCATION = Object.freeze({ items: [], unallocated: 0, totalAllocated: 0, lockedTotal: 0, overspent: false });

/* objective → 내부 metric 매핑 + 라벨/방향 (index.html ALLOC_OBJECTIVES 이식) */
const ALLOC_OBJECTIVES = {
  install: { metric: "installs", label: "Install · CPI 최적화", short: "CPI", arrow: "↓", desc: "낮을수록 긍정 (싸게 설치 1개)" },
  action: { metric: "actions", label: "Action · CPA 최적화", short: "CPA", arrow: "↓", desc: "낮을수록 긍정 (싸게 액션 1개)" },
  roas: { metric: "revenue_d7", label: "Revenue · ROAS 최적화", short: "ROAS", arrow: "↑", desc: "높을수록 긍정 (Revenue/Cost)" },
};
const ALLOC_OBJECTIVES_EN = {
  install: { metric: "installs", label: "Install · CPI optimization", short: "CPI", arrow: "↓", desc: "Lower is better (cheaper per install)" },
  action: { metric: "actions", label: "Action · CPA optimization", short: "CPA", arrow: "↓", desc: "Lower is better (cheaper per action)" },
  roas: { metric: "revenue_d7", label: "Revenue · ROAS optimization", short: "ROAS", arrow: "↑", desc: "Higher is better (Revenue/Cost)" },
};

/* 이상치 제거 강도 → numeric 임계값 (index.html OUTLIER_STRENGTH 이식) */

/* index.html fmtCurrency 이식 — 통화 토글은 기호/소수 자리수만 바꿈(FX 변환 없음:
   CSV 값은 이미 특정 통화 기준이라 relabel만이 정직). USD는 전역 slider의 센트와
   목표 KPI가 0으로 뭉개지지 않게 최대 소수 둘째 자리까지 보존한다. */
function fmtCurrency(value, currency, opts = {}) {
  if (value == null || isNaN(value) || !isFinite(value)) return "—";
  const sym = CURRENCY_SYMBOLS[currency] || "₩";
  const isUSD = currency === "USD";
  const minimumFractionDigits = isUSD && opts.metric ? 1 : 0;
  const maximumFractionDigits = isUSD ? 2 : 0;
  return `${sym}${Number(value).toLocaleString("ko-KR", {
    minimumFractionDigits,
    maximumFractionDigits,
  })}`;
}

function isRoasMetric(metric) {
  return metric === "revenue_d7";
}
/* 내부 CPR(cost/result)을 표시용 값으로: ROAS면 1/CPR(=매출/비용), 아니면 CPR 그대로. */
function fmtCostMetric(cprValue, metric, currency) {
  if (cprValue == null || !isFinite(cprValue)) return "—";
  if (isRoasMetric(metric)) {
    const roas = cprValue > 0 ? 1 / cprValue : null;
    return roas == null ? "—" : (roas * 100).toFixed(1) + "%";
  }
  return fmtCurrency(cprValue, currency, { metric: true });
}

// 목표 입력값은 내부 CPR가 아니라 사용자가 읽는 CPI/CPA/ROAS 값이다.
function fmtGoalMetric(value, metric, currency) {
  if (value == null || !isFinite(value)) return "—";
  if (isRoasMetric(metric)) return `${(value * 100).toFixed(1)}%`;
  return fmtCurrency(value, currency, { metric: true });
}

function budgetErrorText(error, currency, tr) {
  if (error === "empty") return tr("예산을 입력하세요.", "Enter a budget.");
  if (error === "zero") return tr("예산은 0보다 커야 합니다.", "Budget must be greater than zero.");
  if (error === "large") return tr("정확히 표시할 수 있는 금액을 초과했습니다.", "Amount too large to display accurately.");
  if (error === "precision") return currency === "USD"
    ? tr("달러는 소수 둘째 자리까지 입력하세요.", "Use at most two decimal places for USD.")
    : tr("원화는 1원 단위로 입력하세요.", "Use whole won for KRW.");
  return tr("양수로 입력하세요. 쉼표는 천 단위에만 쓸 수 있어요.", "Enter a positive amount. Use commas only between groups of three digits.");
}

function getMetricUnitLabel(metric, locale = "ko") {
  const en = locale === "en";
  if (metric === "installs") return en ? "install" : "설치";
  if (metric === "actions") return en ? "action" : "액션";
  if (metric === "pu_d7") return en ? "purchase" : "결제";
  if (metric === "revenue_d7") return en ? "revenue" : "매출";
  return en ? "result" : "결과";
}

function getCostMetricLabel(metric) {
  if (metric === "installs") return "CPI";
  if (metric === "actions") return "CPA";
  if (metric === "pu_d7") return "CPA";
  if (metric === "revenue_d7") return "ROAS";
  return "CPR";
}

export function allocationMetricText(metric, locale = "ko") {
  const unitLabel = getMetricUnitLabel(metric, locale);
  const metricLabel = getCostMetricLabel(metric);
  const en = locale === "en";
  const resultsLabel = en && !isRoasMetric(metric) ? unitLabel + "s" : unitLabel;
  return {
    unitLabel, metricLabel, resultsLabel,
    projected: en ? `Projected ${resultsLabel}` : `예상 ${unitLabel}`,
  };
}

function formatProjectedResult(value, metric, currency, resultsLabel) {
  return isRoasMetric(metric) ? fmtCurrency(value, currency) : `${formatNumberK(value)} ${resultsLabel}`;
}

/* 내부 CPR → 표시용 metric 값. ROAS면 1/CPR(배수), 아니면 CPR 그대로. */
function displayMetricValue(cprValue, metric) {
  if (cprValue == null || !isFinite(cprValue)) return null;
  if (isRoasMetric(metric)) return cprValue > 0 ? 1 / cprValue : null;
  return cprValue;
}

function formatNumberK(n, decimals = 0) {
  if (n == null || isNaN(n) || !isFinite(n)) return "—";
  return Number(n).toLocaleString("ko-KR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/* 채널 적합 신뢰도(High/Med/Low) — R²(적합 품질) + 데이터 점 수 기반. Bayesian posterior가
   아니라 "적합 품질·데이터 커버리지" 기준임을 라벨/툴팁으로 정직히 고지(§8). wrapper=fitChannel 결과. */
export { allocConfidence } from "@/utils/allocationConfidence";

/* 한계 CPR — 현 배분 지출점에서 +10% 늘렸을 때 추가 1건당 비용(Δcost/Δresults). predictSafeCpr(CPR
   공간) 재사용. 수확체감으로 추가 결과가 없으면 Infinity(한계효용 ≤ 0) → 표시층 "—". */
function allocMarginalCpr(wrapper, cost) {
  if (!wrapper || !(cost > 0)) return null;
  const c2 = cost * 1.1;
  const cpr1 = ALLOC_MATH.predictSafeCpr(wrapper, cost);
  const cpr2 = ALLOC_MATH.predictSafeCpr(wrapper, c2);
  if (!(cpr1 > 0) || !(cpr2 > 0)) return null;
  const r1 = cost / cpr1;
  const r2v = c2 / cpr2;
  if (!(r2v > r1)) return Infinity;
  return (c2 - cost) / (r2v - r1);
}

/* 채널별 (cost, CPR=cost/result) 포인트 맵. cost>0 & result>0만.
   이 도구는 creative/adgroup 분해를 하지 않으므로, CSV가 하위 grain이면 사용 grain(unit)×날짜로
   먼저 sum 후 점 1개 생성 (per-row 점 = creative 단위로 찍히는 버그 방지). */
function buildByChannel(rows, unit, metric) {
  return allocationPointMap(rows, unit, metric);
}

// 보기 전용 집계. 국가·채널 보기에서는 OS를 합산한 일별 비용/성과로 다시 적합한다.
// 배분용 byChannel / modelsMap / unitField는 변경하지 않는다.
export function buildAllocationChartPoints(rows, chartUnit, allocationUnit, metric) {
  return chartUnit === "country_channel"
    ? buildByChannel(rows.map(row => ({ ...row, platform: "" })), "channel", metric)
    : buildByChannel(rows, allocationUnit, metric);
}

// 국가 선택은 표시 이름을 잘라 추측하지 않고 원본 국가 필드에서 파생한다.
export function buildAllocationChartCountries(rows, chartUnit, allocationUnit, available) {
  const countries = new Map();
  for (const row of rows) {
    const key = chartUnit === "country_channel"
      ? getRowGroupKey({ ...row, platform: "" }, "channel")
      : getRowGroupKey(row, allocationUnit);
    if (!available.has(key)) continue;
    const country = String(row.country ?? "").trim();
    if (!countries.has(country)) countries.set(country, new Set());
    countries.get(country).add(key);
  }
  return [...countries].sort(([a], [b]) => a.localeCompare(b));
}

/* 채널 포인트 → outlier 제거 + (최근 가중치) → fitBest → wrapper.
   index.html getCachedModels 이식. adv = {trendType, outlierMethod, outlierStrength, weightMode, halfLifeDays}.
   trendType="auto"면 R² 최적, 아니면 지정 타입 강제 적합. */
function fitChannel(pts, adv) {
  return fitAllocationChannel(pts, adv);
}
/* 저신뢰 채널을 현재 지출에 고정할 대상 선택(§8.6 · product-ssot D-14).
   엔진의 잠금 경로(overrides)에 그대로 넣는 값이라, 무엇을 고르는지가 계약이다 —
   컴포넌트 안에 두면 검증할 수 없어서 순수 함수로 뺐다. */
export function selectLowConfidenceHolds(modelsMap, historyByCh = {}) {
  const out = {};
  if (!modelsMap) return out;
  for (const [ch, meta] of modelsMap) {
    if (allocConfidence(meta)?.level !== "low") continue;
    // 현재 지출을 모르면 고정할 값이 없다. 0으로 고정하면 채널을 끄는 것이 되므로 제외한다.
    // "현재"는 플래너·배분표가 쓰는 기준(최근 기간 일평균, totalCost)이다. 마지막 하루 지출(latestCost)로
    // 고정하면 "유지"라고 적힌 대상이 표에서는 +44% 증액으로 보였다(2026-10-28 실제 형식 파일 점검).
    const current = Number(historyByCh?.[ch]?.totalCost);
    if (!(current > 0)) continue;
    out[ch] = current;
  }
  return out;
}

export function buildAllocationModels(byChannel, adv, modelOverrides = {}) {
  const models = new Map();
  for (const [ch, pts] of byChannel) {
    const selectedTrendType = modelOverrides[ch];
    models.set(
      ch,
      fitChannel(
        pts,
        selectedTrendType ? { ...adv, trendType: selectedTrendType } : adv,
      ),
    );
  }
  return models;
}

// 같은 예산을 두 기간에 각각 플래너로 다시 배분한다. 주 배분과 그 계산은 바꾸지 않는 진단이다.
export function allocationPeriodSensitivity(rows, { unitField, effectiveMetric, adv, groupModels, recentDays, holdLowConfidence, plannedDailyBudget, allocPace = "paced", currency, cadence = "daily" }) {
  const periods = splitObservationPeriods(rows);
  const budgetEvidence = [];
  const results = periods.map((period) => {
    const byChannel = buildByChannel(period.rows, unitField, effectiveMetric);
    const historyByCh = Object.fromEntries([...byChannel.keys()].map((name) => [name, allocationHistory(period.rows, unitField, name, effectiveMetric, { recentDays })]));
    const currentSpends = Object.fromEntries(Object.entries(historyByCh).map(([name, history]) => [name, Number(history?.totalCost) || 0]));
    const planner = prepareAllocationPlanner(period.rows, { unitField, metric: effectiveMetric, adv, groupModels, cadence, currentSpends });
    const modelsMap = planner.ok ? planner.modelsMap : new Map();
    const holds = holdLowConfidence ? selectLowConfidenceHolds(modelsMap, historyByCh) : {};
    const limits = planner.ok ? plannerEvidence(planner, { pace: allocPace, holds }) : { maxBudget: 0, minBudget: 0 };
    const allocation = planner.ok ? allocationAt(planner, plannedDailyBudget, { pace: allocPace, holds }).allocation : { items: [], totalAllocated: 0, unallocated: plannedDailyBudget };
    const funded = planner.ok && plannedDailyBudget >= limits.minBudget - 1e-6 && plannedDailyBudget <= limits.maxBudget + 1e-6 && isAllocationFullyFunded({ allocation, budget: plannedDailyBudget, currency });
    budgetEvidence.push({ maxSupportedBudget: limits.maxBudget, allocatedBudget: allocation.items.reduce((sum, item) => sum + item.cost, 0), budgetFeasible: funded, unavailableModels: [...modelsMap.values()].filter((model) => !model).length });
    return new Map([...modelsMap].map(([name, model]) => {
      const cost = allocation.items.find((item) => item.channel === name)?.cost;
      const current = historyByCh[name]?.totalCost;
      const enough = model?.kept?.length >= 4;
      const inRange = Number.isFinite(cost) && cost >= model?.xMin && cost <= model?.xMax;
      const delta = cost - current;
      const direction = funded && enough && inRange && Number.isFinite(current)
        ? Math.abs(delta) <= Math.max(0.01, current * 1e-6) ? "hold" : delta > 0 ? "increase" : "decrease" : null;
      const reason = !funded ? "budget" : !enough ? "sample" : !inRange ? "range" : !Number.isFinite(current) ? "baseline" : null;
      return [name, { direction, current, planned: cost, reason, n: model?.kept?.length || 0, min: model?.xMin, max: model?.xMax }];
    }));
  });
  // A different channel universe changes the optimization problem, not just the period.
  const complete = results[0].size === results[1].size && [...results[0].keys()].every((name) => results[1].has(name));
  if (!complete) for (const result of results) for (const value of result.values()) { value.direction = null; value.reason = "universe"; }
  return { periods: periods.map(({ start, end }, i) => ({ start, end, ...budgetEvidence[i] })), rows: comparePeriodDirections(...results) };
}

/* 산점도(점+추세선) Chart.js datasets 빌더 — Step2(단일 단위) · Step3(다중 채널) 공유.
   index.html renderAllocatorScatter 이식(§7 render-throw는 주입식 harness 대신 두 호출부 모두 이 함수를 거치므로
   여기서 한 번만 검증하면 됨). perAdv(ch)로 채널/단위별 trendType override를 줄 수 있음(Step2 개별 모델 선택). */
export function buildScatterDatasets(channels, byCh, adv, { hidePoints, normalizeMode: nmode, perAdv, colorOf, isRoas = false, fitOf } = {}) {
  const datasets = [];
  const trendInfo = [];
  channels.forEach((ch, i) => {
    const pts = byCh.get(ch) || [];
    if (pts.length < 2) return;

    const color = colorOf ? colorOf(ch, i) : CHART_THEME.series[i % CHART_THEME.series.length];
    const chAdv = perAdv ? perAdv(ch) : adv;

    // fitOf가 주는 곡선(배분 엔진이 실제로 쓰는 곡선)이 있으면 그것을 그린다 — 다시 맞추면 화면과 계산이 갈린다.
    const fit = fitOf?.(ch) || fitChannel(pts, chAdv);
    const kept = fit ? fit.kept : pts;
    if (kept.length < 2) return;

    // 엔진은 모든 목표를 내부 CPR(cost/result) 공간에서 적합한다. ROAS 목표의
    // 화면만 Revenue/Cost로 역변환해야 축 라벨(높을수록 좋음)과 점의 방향이 맞는다.
    const displayPoints = isRoas
      ? kept.map((p) => ({ ...p, y: p.y > 0 ? 1 / p.y : NaN }))
      : kept;
    const nctx = ALLOC_MATH.calcNormContext(displayPoints, nmode);
    const norm = (x, y) => ALLOC_MATH.normalizeXY(x, y, nmode, nctx);

    if (!hidePoints) {
      const ptData = displayPoints
        .map((p) => norm(p.x, p.y))
        .filter((v) => v && isFinite(v.x) && isFinite(v.y));
      datasets.push({
        entity: ch,
        label: `${ch} (Points)`,
        data: ptData,
        backgroundColor: color,
        borderColor: CHART_THEME.surface,
        borderWidth: 1.5,
        pointRadius: 5,
        pointStyle: ["circle", "rectRot", "triangle", "rect"][Math.floor(i / CHART_THEME.series.length) % 4],
        showLine: false,
      });
    }

    if (fit && fit.model) {
      const { model, xMin, xMax } = fit;
      // 곡선과 배분이 같은 예측 함수를 써야 한다. model.predict를 직접 부르면
      // poly2 종모양(a<0)의 꼭짓점 clamp가 빠져, 차트는 vertex 이후 CPR이 치솟는데
      // 배분 엔진(budgetAllocTool)은 vertex 값에 고정된 CPR로 증액을 추천한다
      // → "곡선은 나빠지는데 왜 증액하라고 하나"(감사 P1-3).
      const curveWrap = { model, poly2Shape: fit.poly2Shape || ALLOC_MATH.detectPoly2Shape(model), xMin, xMax };
      const trendPts = [];
      const steps = 50;
      const stepSize = (xMax - xMin) / steps;
      for (let j = 0; j <= steps; j++) {
        const x = xMin + j * stepSize;
        const rawY = ALLOC_MATH.predictSafeCpr(curveWrap, x);
        const y = isRoas && rawY > 0 ? 1 / rawY : rawY;
        if (isFinite(y) && y > 0) {
          const nv = norm(x, y);
          if (nv && isFinite(nv.x) && isFinite(nv.y)) trendPts.push(nv);
        }
      }
      datasets.push({
        entity: ch,
        label: `${ch} · ${model.type}`,
        data: trendPts,
        backgroundColor: color,
        borderColor: color,
        borderWidth: 2,
        pointRadius: 0,
        type: "line",
        fill: false,
        tension: 0,
        showLine: true,
      });
      trendInfo.push({ ch, model, fit });
    } else {
      trendInfo.push({ ch, model: null, fit: null });
    }
  });
  return { datasets, trendInfo };
}

/* multi-select Set 토글 (전체=null). value 클릭 시 add/remove, 전부 선택되면 null(=전체)로 정규화. */
function toggleInSet(prev, value, allValues) {
  const cur = prev ? new Set(prev) : new Set(allValues);
  if (cur.has(value)) cur.delete(value);
  else cur.add(value);
  if (cur.size === 0) return new Set(); // 명시 0개 (전체와 구분)
  if (cur.size === allValues.length) return null; // 전체 → null
  return cur;
}

export default function BudgetAllocation({ locale = "ko" } = {}) {
  // A simulated amount, filters and curve overrides must not seed an uploaded plan.
  // File-to-file and the explicit saved-setup contract remain unchanged.
  const demo = useAppStore(state => isDemoData(state.csvData));
  return <AllocationSession key={demo ? "example" : "workspace"} locale={locale} />;
}

function AllocationSession({ locale }) {
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  const objI18n = locale === "en" ? ALLOC_OBJECTIVES_EN : ALLOC_OBJECTIVES;
  // 축 라벨 렌더층 로컬라이즈 — getAxisLabels(엔진, §2.1 불변)가 한국어 접미를 붙이므로
  // EN일 때만 알려진 접미 문자열을 영어로 치환(엔진·골든 불변, 표시층만).
  const localizeAxisLabels = useCallback((labels) => (locale !== "en" ? labels : {
    x: (labels.x || "").replace("· 정규화 (0~1)", "· normalized (0–1)"),
    y: (labels.y || "")
      .replace("Revenue / Cost, 높을수록 긍정", "Revenue / Cost, higher is better")
      .replace("Cost / 결과, 낮을수록 긍정", "Cost / result, lower is better")
      .replace("· 정규화 (0~1)", "· normalized (0–1)"),
  }), [locale]);
  const csvData = useAppStore((state) => state.csvData);
  const displayCurrency = useAppStore((state) => state.displayCurrency);
  const currency = sourceCurrencyOf(csvData, displayCurrency);
  const recipeControl = useAllocationRecipe(csvData, currency);
  const accountRecipes = useAccountRecipes("5-3", recipeControl.vocabulary);
  const recipe = recipeControl.fold.state;
  const hiddenBlocks = recipe.view.hidden;
  // 전역 분모 기준(설치/가입) — 효율 계열 도구(5-2/5-21/5-22/5-3)가 공유(§12.18).
  const denomBasis = useAppStore((state) => state.denomBasis);
  // 결과-먼저 착지(PRISM 뷰 P2): 데이터가 있으면 위저드(step 1)가 아니라 결과(step 3)로
  // 바로 진입한다. objective 미선택은 basis 기본값으로 폴백(effectiveObjective/metric)이라
  // allocation이 즉시 계산된다. 상세 설정(step 1)·곡선 검증(step 2)은 컨트롤 바·링크로 여전히 접근.
  const [step, setStep] = useState(3);
  // Only a deliberate wizard transition moves focus, never an initial visit or a recalculation.
  const pendingStep = useRef(null);
  const goToStep = (next) => {
    if (step === next) return;
    pendingStep.current = next;
    setStep(next);
  };
  useEffect(() => {
    if (pendingStep.current !== step) return;
    const frame = requestAnimationFrame(() => {
      pendingStep.current = null;
      const target = step === 2 ? document.querySelector("#s-verify h2")
        : document.querySelector("#s-controls #prism-total-budget-exact, #s-controls #prism-efficiency-target")
          || document.querySelector("#s-result .result-action-card__headline")
          || document.querySelector("#s-controls .alloc-condition__edit");
      if (!target) return;
      if (target.matches("h2")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);
  const [methodOpen, setMethodOpen] = useState(false);
  const [plannerSettingsOpen, setPlannerSettingsOpen] = useState(false);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  // 창을 연 순간의 접힘 상태를 창이 닫힐 때까지 유지한다 — 예산을 움직이다 실행안이
  // 잠시 사라져도 창이 통째로 닫히거나 컨트롤이 두 자리에 생기지 않게(product-ssot §1.1c).
  const [conditionsFolded, setConditionsFolded] = useState(false);
  // 실행안이 없어 본문에 펼친 예산 칸을 고치는 중이면, 실행안이 생겨도 칸을 떠날 때까지 접지 않는다
  // (입력하던 칸이 손 밑에서 사라지지 않게).
  const [inlineEditing, setInlineEditing] = useState(false);
  const conditionsTrigger = useRef(null);
  const [resultView, setResultView] = useState("allocation");
  // 결론 카드가 큰 변경 몇 개를 이미 말하므로, 자세히 보기는 전체 대상을 한 표로 먼저 보인다.
  const [allocationView, setAllocationView] = useState("table");
  const [curveView, setCurveView] = useState("efficiency");
  const methodTrigger = useRef(null);
  const { analysisRange: analysisRange } = recipeControl.controls;
  const { analysisRange: setAnalysisRange } = recipeControl.setters;
  const { unitField: unitField } = recipeControl.controls;
  const { unitField: setUnitField } = recipeControl.setters;

  // PRISM의 단일 의사결정 입력: 총 예산 또는 효율 목표. 채널별 금액을 고정하는
  // 수동 편집기는 배분 결과를 왜곡하므로 이 화면에서는 제공하지 않는다.
  const { planningBasis: planningBasis } = recipeControl.controls;
  const { planningBasis: setPlanningBasis } = recipeControl.setters; // budget | target
  const { targetValue: targetValue } = recipeControl.controls;
  const { targetValue: setTargetValue } = recipeControl.setters;
  const { budgetPeriod: budgetPeriod } = recipeControl.controls;
  const { budgetPeriod: setBudgetPeriod } = recipeControl.setters; // daily | monthly
  // Do not persist malformed pasted text or leave the previous valid amount in the recipe.
  const [invalidBudgetText, setInvalidBudgetText] = useState(null);
  const budget = recipeControl.controls.budget || invalidBudgetText || "";
  const setBudget = (text) => {
    const invalid = Boolean(readBudgetAmount(text, currency).error);
    setInvalidBudgetText(invalid ? text : null);
    recipeControl.setters.budget(invalid ? "" : text);
  };
  const [budgetAutoDefaulted, setBudgetAutoDefaulted] = useState(false); // 최초 진입 시 최근 일예산 합계로 1회 채움
  const { recentDays: recentDays } = recipeControl.controls;
  const { recentDays: setRecentDays } = recipeControl.setters;
  // 실행 방식: 이번 실행안(하루 변경폭 제한) | 목표 배분(변경폭 제한 없음). 둘 다 같은 플래너·곡선을 쓴다.
  const { allocPace } = recipeControl.controls;
  const { allocPace: setAllocPace } = recipeControl.setters; // paced | full
  // 적합이 얇은 채널로 예산을 옮기지 않는다(§8.6 입증책임 비대칭 · product-ssot D-14).
  // 신뢰도는 이미 R²와 데이터 점 수로 계산하고 있었지만 **표시만** 하고 배분에는
  // 쓰지 않았다 — 가장 불확실한 추정치로 돈을 옮기는 상태였다. 기본 ON.
  const { holdLowConfidence: holdLowConfidence } = recipeControl.controls;
  const { holdLowConfidence: setHoldLowConfidence } = recipeControl.setters;
  // 효율 CSV 숫자는 환산하지 않는다. 업로드 때 선언한 원본 통화가 포맷과
  // 최적화 step의 단위이며, 전역 값은 구 세션 데이터용 fallback일 뿐이다.

  // 최적화 목표 (필수) — metric을 파생. install|action|roas
  const { objective: objective } = recipeControl.controls;
  const { objective: setObjective } = recipeControl.setters;
  // 국가/채널/OS 필터 (Step 1 위저드)
  const { selectedCountries: selectedCountries } = recipeControl.controls;
  const { selectedCountries: setSelectedCountries } = recipeControl.setters; // null=전체, Set
  const { selectedChannelsFilter: selectedChannelsFilter } = recipeControl.controls;
  const { selectedChannelsFilter: setSelectedChannelsFilter } = recipeControl.setters; // null=전체, Set
  const { platformFilter: platformFilter } = recipeControl.controls;
  const { platformFilter: setPlatformFilter } = recipeControl.setters; // all|android|ios

  // 고급 추세선 컨트롤 (Step 2/3 상세 설정)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const { trendType: trendType } = recipeControl.controls;
  const { trendType: setTrendType } = recipeControl.setters; // auto|linear|log|poly2|power
  const { weightMode: weightMode } = recipeControl.controls;
  const { weightMode: setWeightMode } = recipeControl.setters; // none|linear|exponential
  const { outlierMethod: outlierMethod } = recipeControl.controls;
  const { outlierMethod: setOutlierMethod } = recipeControl.setters; // none|iqr|modz
  const { outlierStrength: outlierStrength } = recipeControl.controls;
  const { outlierStrength: setOutlierStrength } = recipeControl.setters; // standard|strong|very_strong
  const { observationCadence, asOfDate, maturityMode, groupByPlatform, regimeMode, regimeStart } = recipeControl.controls;
  const { observationCadence: setObservationCadence, asOfDate: setAsOfDate, maturityMode: setMaturityMode, groupByPlatform: setGroupByPlatform, regimeMode: setRegimeMode, regimeStart: setRegimeStart } = recipeControl.setters;
  const cadence = allocationCadence(csvData, observationCadence);
  const matureRevenue = maturityMode === "mature" || (maturityMode === "auto" && cadence === "weekly");
  const { normalizeMode: normalizeMode } = recipeControl.controls;
  const { normalizeMode: setNormalizeMode } = recipeControl.setters; // raw|log|minmax|robust (차트 표시 전용)
  const { hidePoints: hidePoints } = recipeControl.controls;
  const { hidePoints: setHidePoints } = recipeControl.setters; // 추세선만 표시
  // 차트 표시 대상 채널 (예산 분배와 무관, 차트에만). null=자동 상위6, Set=명시
  const { chartChannels: chartChannels } = recipeControl.controls;
  const { chartChannels: setChartChannels } = recipeControl.setters;
  const { lowerChartCountries: lowerChartCountries } = recipeControl.controls;
  const { lowerChartCountries: setLowerChartCountries } = recipeControl.setters;
  const { chartUnit: chartUnit } = recipeControl.controls;
  const { chartUnit: setChartUnit } = recipeControl.setters;

  // ★3 §3 상세 표 롤업 뷰 레벨. detail=finest(편집형) · country_channel · country · all(전체).
  // 분배는 항상 finest에서 계산, 롤업은 표시층 합산(레이트는 Σcost/Σresults 재계산, §8).
  const { rollupLevel: rollupLevel } = recipeControl.controls;
  const { rollupLevel: setRollupLevel } = recipeControl.setters;

  // Step 2 검증(추세선 검증) 상태 — index.html ALLOC_STATE.verifySelectedGroup/groupModels/groupVerification 이식.
  const [verifySelectedGroup, setVerifySelectedGroup] = useState(null); // 좌측 목록에서 선택된 단위
  const { groupModels: groupModels } = recipeControl.controls;
  const { groupModels: setGroupModels } = recipeControl.setters; // { unit: "linear"|"log"|"poly2"|"power" } — 단위별 모델 override
  const [groupVerification, setGroupVerification] = useState({}); // { unit: "verified" }

  const hasRawData = csvData?.raw?.length > 0;
  const analyzed = useAppStore((state) => state.isGroupAnalyzed("5-3"));
  const hasData = hasRawData && analyzed;

  const chartRef = useRef(null);
  const chartInstance = useRef(null);
  const verifyChartRef = useRef(null);
  const verifyChartInstance = useRef(null);
  const scenarioChartRef = useRef(null);
  const scenarioChartInstance = useRef(null);
  const curveChartRef = useRef(null);
  const curveChartInstance = useRef(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      for (const chart of [chartInstance, scenarioChartInstance, curveChartInstance]) chart.current?.resize();
    });
    return () => cancelAnimationFrame(frame);
  }, [resultView, allocationView, curveView, step]);

  const { curveChannel: curveChannel } = recipeControl.controls;
  const { curveChannel: setCurveChannel } = recipeControl.setters; // §6 반응 곡선 선택 채널

  // 매핑된 표준 필드 감지
  const mappedKeys = useMemo(
    () =>
      new Set(
        Object.values(csvData?.mapping || {}).filter(
          (v) => v && v !== "__ignore__",
        ),
      ),
    [csvData?.mapping],
  );

  // 전역 분모 기준(설치/가입) → 해석된 basis(미매핑 자동 폴백) + 매칭 objective 키.
  // 가입(actions) 기준이면 기본 목표=Action(CPA), 설치면 Install(CPI). ROAS는 명시 선택 전용.
  const effBasis = useMemo(
    () => effectiveDenomBasis(csvData, denomBasis),
    [csvData, denomBasis],
  );
  const basisObjective = effBasis === "actions" ? "action" : "install";
  // 공유 CSV 기준 토글은 이 도구의 로컬 목표보다 우선한다. 대시보드에서
  // 설치↔가입을 바꿔도 이전 목표가 남아 전파가 끊기지 않게 기본값으로 되돌린다.
  const [lastBasisObjective, setLastBasisObjective] = useState(basisObjective);
  if (basisObjective !== lastBasisObjective) {
    setLastBasisObjective(basisObjective);
    setObjective(null);
    setTargetValue(null);
  }
  // KPI는 예산/목표 모드가 공유하는 하나의 계획 기준이다. 목표 모드에서 ROAS를 고른 뒤
  // 총 예산으로 돌아왔을 때 CPI로 조용히 바뀌지 않게, 상세 필터의 objective도 같은 상태를 쓴다.
  const requestedObjective = objective || basisObjective;
  const effectiveObjective = mappedKeys.has(ALLOC_OBJECTIVES[requestedObjective]?.metric)
    ? requestedObjective
    : [basisObjective, "install", "action", "roas"].find((key) => mappedKeys.has(ALLOC_OBJECTIVES[key]?.metric)) || requestedObjective;
  const activePlanningObjective = effectiveObjective;

  // objective → metric. 미선택 시 전역 기준(설치/가입)에 맞춘 목표 metric으로 폴백.
  const metric = useMemo(() => {
    const obj = effectiveObjective && ALLOC_OBJECTIVES[effectiveObjective];
    if (obj && mappedKeys.has(obj.metric)) return obj.metric;
    // 목표 미선택 → 전역 basis 우선(가입=actions / 설치=installs)
    const basisMetric = basisObjective === "action" ? "actions" : "installs";
    if (mappedKeys.has(basisMetric)) return basisMetric;
    if (mappedKeys.has("installs")) return "installs";
    if (mappedKeys.has("actions")) return "actions";
    return "installs";
  }, [effectiveObjective, mappedKeys, basisObjective]);

  // 선택 metric이 매핑 안 됐으면 폴백 (전역 basis → installs → actions)
  const effectiveMetric = useMemo(() => {
    if (mappedKeys.has(metric)) return metric;
    const basisMetric = basisObjective === "action" ? "actions" : "installs";
    if (mappedKeys.has(basisMetric)) return basisMetric;
    if (mappedKeys.has("installs")) return "installs";
    if (mappedKeys.has("actions")) return "actions";
    return metric;
  }, [metric, mappedKeys, basisObjective]);

  const allRows = useMemo(
    () => (hasData ? getMappedRows(csvData) : []),
    [hasData, csvData],
  );

  const observationDates = useMemo(() => [...new Set(allRows.map(row => row.date).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date || "")))].sort(), [allRows]);
  const lastPeriodEnd = observationDates.length && cadence === "weekly" ? new Date(Date.parse(`${observationDates.at(-1)}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10) : observationDates.at(-1) || "";
  const activeRange = !periodProblem(analysisRange) ? analysisRange : { start: observationDates[0] || "", end: lastPeriodEnd };

  // 필터 옵션 자동 감지 (국가/채널/OS + cascading). index.html detectAllocFilterOptions 이식.
  const filterOptions = useMemo(() => {
    const countries = new Set();
    const channels = new Set();
    const channelByCountry = new Map();
    const platforms = new Set();
    let hasCountry = false, hasChannel = false, hasPlatform = false;
    for (const r of allRows) {
      const ctry = String(r.country || "").trim();
      const ch = String(r.channel || "").trim();
      const pl = String(r.platform || "").trim().toLowerCase();
      if (ctry) { countries.add(ctry); hasCountry = true; }
      if (ch) { channels.add(ch); hasChannel = true; }
      if (pl) {
        hasPlatform = true;
        if (pl.includes("android")) platforms.add("android");
        else if (pl.includes("ios") || pl === "iphone") platforms.add("ios");
      }
      if (ctry && ch) {
        if (!channelByCountry.has(ctry)) channelByCountry.set(ctry, new Set());
        channelByCountry.get(ctry).add(ch);
      }
    }
    return {
      hasCountry, hasChannel, hasPlatform,
      countries: [...countries].sort(),
      channels: [...channels].sort(),
      channelByCountry, platforms,
    };
  }, [allRows]);

  // 채널/캠페인별은 Country×Channel grain → 국가 단일 강제(타국가 혼입 방지). index.html allocIsSingleCountryUnit.
  const isSingleCountryUnit = unitField === "channel" || unitField === "campaign_name";

  // 필터 적용된 rows. index.html getMappedRowsForAlloc 이식.
  const scopedRows = useMemo(() => {
    let out = periodProblem(analysisRange) ? allRows : allRows.filter(row => row.date >= analysisRange.start && row.date <= analysisRange.end);
    if (selectedCountries && selectedCountries.size > 0)
      out = out.filter((r) => selectedCountries.has(String(r.country || "").trim()));
    if (selectedChannelsFilter && selectedChannelsFilter.size > 0)
      out = out.filter((r) => selectedChannelsFilter.has(String(r.channel || "").trim()));
    if (platformFilter !== "all")
      out = out.filter((r) => {
        const p = String(r.platform || "").toLowerCase();
        if (platformFilter === "android") return p.includes("android");
        if (platformFilter === "ios") return p.includes("ios") || p === "iphone";
        return true;
      });
    return out;
  }, [allRows, analysisRange, selectedCountries, selectedChannelsFilter, platformFilter]);

  const observations = useMemo(() => prepareAllocationObservations(scopedRows, { cadence, asOfDate, matureRevenue, groupByPlatform, metric: effectiveMetric, unit: unitField, range: analysisRange }), [scopedRows, cadence, asOfDate, matureRevenue, groupByPlatform, effectiveMetric, unitField, analysisRange]);
  const rows = observations.rows;
  const excludedCounts = useMemo(() => observations.excluded.reduce((counts, item) => { counts[item.reason] = (counts[item.reason] || 0) + 1; return counts; }, {}), [observations]);

  // 고급 컨트롤 묶음 (모델 재적합 트리거)
  const adv = useMemo(
    () => ({ trendType, outlierMethod, outlierStrength, weightMode, halfLifeDays: 30, regimeMode, regimeStart, periodDays: observations.periodDays }),
    [trendType, outlierMethod, outlierStrength, weightMode, regimeMode, regimeStart, observations.periodDays],
  );

  // 채널별 포인트 → 모델 → 히스토리(avgCPR) — 매핑/단위/지표/윈도우/고급 변화 시 재계산
  const byChannel = useMemo(
    () => buildByChannel(rows, unitField, effectiveMetric),
    [rows, unitField, effectiveMetric],
  );
  const chartByChannel = useMemo(
    () => step === 3 ? buildAllocationChartPoints(rows, chartUnit, unitField, effectiveMetric) : new Map(),
    [step, rows, chartUnit, unitField, effectiveMetric],
  );
  const chartCountryGroups = useMemo(
    () => buildAllocationChartCountries(rows, chartUnit, unitField, chartByChannel),
    [rows, chartUnit, unitField, chartByChannel],
  );
  const lowerCountryGroups = useMemo(() => buildAllocationChartCountries(rows, "allocation", unitField, byChannel), [rows, unitField, byChannel]);
  const lowerChartEntities = useMemo(() => new Set(lowerCountryGroups.filter(([country]) => lowerChartCountries == null || lowerChartCountries.has(country)).flatMap(([, entities]) => [...entities])), [lowerCountryGroups, lowerChartCountries]);
  const lowerScopeLabel = lowerCountryGroups.filter(([country]) => lowerChartCountries == null || lowerChartCountries.has(country)).map(([country]) => country || tr("국가 미지정", "Unspecified")).join(" · ") || tr("선택 없음", "None selected");
  // 최근 N일 채널별 히스토리 요약 (모든 metric 동시 산출) — 진단/결론/총합계/이전평균 공유
  const historyByCh = useMemo(() => {
    const out = {};
    for (const ch of byChannel.keys()) {
      out[ch] = allocationHistory(rows, unitField, ch, effectiveMetric, {
        recentDays,
      });
    }
    return out;
  }, [byChannel, rows, unitField, effectiveMetric, recentDays]);
  // 대상별 현재 일 지출(최근 N일 평균). 배분 엔진의 일 변경폭 기준이자 화면의 "현재" 값 — 한 곳에서만 센다.
  const currentSpends = useMemo(
    () => Object.fromEntries(Object.entries(historyByCh).map(([name, history]) => [name, Number(history?.totalCost) || 0])),
    [historyByCh],
  );

  // 배분 엔진 = 계층형 플래너(lib/budgetPlanner). 곡선·범위 적합성·원인 진단·백테스트를 한 번 준비하고,
  // 예산을 바꿀 때는 배분만 다시 한다. Step 2에서 확정한 단위별 모형도 여기서 그대로 쓴다.
  const planner = useMemo(
    () => (rows.length ? prepareAllocationPlanner(rows, { unitField, metric: effectiveMetric, adv, groupModels, cadence, currentSpends }) : { ok: false, code: "NO_USABLE_ROWS" }),
    [rows, unitField, effectiveMetric, adv, groupModels, cadence, currentSpends],
  );
  const modelsMap = useMemo(
    () => (planner.ok ? planner.modelsMap : new Map([...byChannel.keys()].map((name) => [name, null]))),
    [planner, byChannel],
  );

  // 저신뢰 채널을 현재 지출에 고정한다. 엔진의 잠금 경로(overrides)를 그대로 쓰므로
  // 배분 수학은 건드리지 않는다. 현재 지출을 모르면(0·미상) 고정할 값이 없으므로 제외한다.
  // 지난 배분안 대조에서 같은 대상의 예측이 연속으로 크게 빗나갔으면(spec §8.2) 그 대상도 신뢰도를 한 단계 낮춘다 —
  // 곡선 적합이 좋아 보여도 실제로는 맞히지 못했다는 증거라, 같은 고정 규칙에 함께 넣는다.
  const decisionRecords = useAppStore((state) => state.decisionRecords);
  const commitDecisionRecord = useAppStore((state) => state.commitDecisionRecord);
  const isDemoInput = isDemoData(csvData);
  const reviewDowngradeUnits = useMemo(
    () => (isDemoInput || !allRows.length ? [] : plannerDowngradeUnits(decisionRecords, allRows, undefined, { currency })),
    [isDemoInput, allRows, decisionRecords, currency],
  );
  const reviewHeldUnits = useMemo(
    () => (holdLowConfidence ? reviewDowngradeUnits.filter((unit) => Number(historyByCh?.[unit]?.totalCost) > 0) : []),
    [holdLowConfidence, reviewDowngradeUnits, historyByCh],
  );
  const lowConfidenceHolds = useMemo(() => {
    if (!holdLowConfidence) return {};
    const holds = selectLowConfidenceHolds(modelsMap, historyByCh);
    for (const unit of reviewHeldUnits) holds[unit] = Number(historyByCh[unit].totalCost);
    return holds;
  }, [holdLowConfidence, modelsMap, historyByCh, reviewHeldUnits]);

  const predictionGroupings = useMemo(() => {
    const dimension = unitField === "country" ? tr("국가", "Country") : unitField === "campaign_name" ? tr("캠페인", "Campaign") : tr("채널", "Channel");
    const grouped = [{ label: groupByPlatform ? `OS × ${dimension}` : dimension, data: rows, overrides: groupModels }];
    if (groupByPlatform) grouped.push({ label: `${dimension} (${tr("OS 합산", "all OS")})`, data: rows.map(row => ({ ...row, platform: "" })), overrides: {} });
    return grouped.map((group, index) => {
      // 배분 단위·현재 목표 지표의 곡선은 화면의 배분 엔진(플래너)과 같은 곡선을 싣는다 — 엑셀의 Cost 입력 예측이 화면과 갈리지 않게.
      const models = Object.fromEntries(ALLOCATION_PREDICTION_METRICS.map(field => [field, index === 0 && field === effectiveMetric && planner.ok ? planner.modelsMap : allocationModelMap(allocationPointMap(group.data, unitField, field), adv, group.overrides)]));
      const names = new Set(Object.values(models).flatMap(map => [...map.keys()]));
      const history = Object.fromEntries([...names].map(name => [name, allocationHistory(group.data, unitField, name, effectiveMetric, { recentDays })]));
      return { label: group.label, models, history };
    });
  }, [rows, groupByPlatform, groupModels, unitField, adv, effectiveMetric, recentDays, planner, tr]);

  // 채널/캠페인별이면 국가를 단일로 강제(0·복수·무효 → 최고지출 국가). index.html normalizeAllocCountryFilter 이식.
  // 이벤트 기반: 단위 변경 시 호출(effect 내 setState 회피).
  const normalizeCountryForUnit = (unit, curSel) => {
    const single = unit === "channel" || unit === "campaign_name";
    if (!single || !filterOptions.hasCountry || filterOptions.countries.length <= 1) return curSel;
    const valid = curSel ? [...curSel].filter((c) => filterOptions.countries.includes(c)) : [];
    if (valid.length === 1) return new Set(valid);
    const candidates = valid.length ? valid : filterOptions.countries;
    const byC = new Map();
    for (const r of allRows) {
      const c = String(r.country || "").trim();
      if (!c || !candidates.includes(c)) continue;
      byC.set(c, (byC.get(c) || 0) + (Number(r.cost) || 0));
    }
    let best = null, bestV = -Infinity;
    for (const c of [...byC.keys()].sort()) {
      if (byC.get(c) > bestV) { bestV = byC.get(c); best = c; }
    }
    return best ? new Set([best]) : null;
  };
  // 단위 변경 핸들러 — 국가 단일 강제 반영
  const changeUnit = (u) => {
    setUnitField(u);
    setSelectedCountries((prev) => normalizeCountryForUnit(u, prev));
  };

  // ── ★1 필터 시그니처 캐시 + ★2 적용 게이트 ─────────────────────────────
  // 필터(목표·단위·국가·채널·OS)를 문자열 시그로. "적용" 눌렀을 때 시그가 이전과
  // 같으면 재검증하지 않고 확정 모델·검증 상태를 그대로 유지(안 바꿨는데 처음부터 다시
  // 검증하던 번거로움 해소). 다르면 기존대로 검증 초기화.
  const sigOf = (f) => JSON.stringify({
    objective: f.objective,
    unitField: f.unitField,
    countries: f.countries?.size ? [...f.countries].sort() : null,
    channels: f.channels?.size ? [...f.channels].sort() : null,
    platform: f.platform,
  });
  const currentFilter = () => ({ objective, unitField, countries: selectedCountries, channels: selectedChannelsFilter, platform: platformFilter });
  const filterSig = () => sigOf({ ...currentFilter(), objective: effectiveObjective });
  const [appliedSig, setAppliedSig] = useState(null);   // 검증(Step2)에 진입한 필터 시그
  const [verifiedSig, setVerifiedSig] = useState(null); // 검증 완료(Step3 가능)까지 확정된 시그

  // 필터 값 f를 실제 상태에 반영 + 시그 비교. f가 이전 적용과 같으면 재검증 스킵.
  const applyFiltersWith = (f) => {
    if (!f.objective) return;
    // A result-first example can cover many countries. Opening its curves must not narrow it.
    if (step === 3 && sigOf(f) === filterSig()) {
      const sig = filterSig();
      if (verifiedSig !== sig) {
        setAppliedSig(sig);
        goToStep(2);
      }
      return;
    }
    // §12.14 국가 단일 강제 — 순수 채널별/캠페인별이면 국가 1개로 정규화.
    const nc = normalizeCountryForUnit(f.unitField, f.countries);
    const applied = { ...f, countries: nc };
    if (applied.objective !== objective) setTargetValue(null);
    setObjective(applied.objective);
    setUnitField(applied.unitField);
    setSelectedCountries(applied.countries);
    setSelectedChannelsFilter(applied.channels);
    setPlatformFilter(applied.platform);
    const sig = sigOf(applied);
    if (step !== 3 && sig === appliedSig) {
      goToStep(verifiedSig === sig ? 3 : 2);
      return;
    }
    setGroupModels({});
    setGroupVerification({});
    setVerifySelectedGroup(null);
    setAppliedSig(sig);
    setVerifiedSig(null);
    goToStep(2);
  };
  const applyFilters = () => applyFiltersWith(currentFilter()); // 위저드(Step1) 진행 버튼용

  // 일예산 환산 (월예산이면 ÷30)
  const { amount: budgetAmount, error: budgetError } = readBudgetAmount(budget, currency);
  const dailyBudget = budgetError ? null : budgetAmount / budgetPeriodDays(budgetPeriod);

  // 각 곡선의 관측 최대 지출에서 전역 슬라이더의 상한을 만든다. 개별 채널에 수동
  // 상한을 입력시키지 않아도 추천안이 모델의 상단 관측값 밖으로 조용히 확장되지 않게 한다.
  const observedDailyBudget = useMemo(
    () =>
      Object.values(historyByCh).reduce(
        (sum, history) => sum + (history && Number.isFinite(history.totalCost) ? history.totalCost : 0),
        0,
      ),
    [historyByCh],
  );
  // 대상별 상·하한: 관측 최대 지출(외삽 없음)·∩형 꼭짓점·실행 방식의 일 변경폭·상태 규칙·저신뢰 고정.
  // 곡선이 없는 대상은 현재 지출로 고정되므로 계획 전체를 막지 않는다.
  const evidenceLimits = useMemo(
    () => (planner.ok
      ? plannerEvidence(planner, { pace: allocPace, holds: lowConfidenceHolds })
      : { maxSpends: {}, minSpends: {}, maxBudget: 0, minBudget: 0, unavailableChannels: [...modelsMap.keys()], heldWithoutCurve: [] }),
    [planner, allocPace, lowConfidenceHolds, modelsMap],
  );
  const budgetRange = useMemo(() => {
    const minUnit = currency === "USD" ? 0.01 : 10;
    const max = evidenceLimits.maxBudget;
    // 하한은 대상별 감액 한도의 합이다. 그보다 작은 예산은 하한을 지키며 나눌 수 없다.
    const min = Math.min(max, Math.max(minUnit, evidenceLimits.minBudget || 0));
    return { min, max, minUnit };
  }, [currency, evidenceLimits.maxBudget, evidenceLimits.minBudget]);

  // CPI/CPA/ROAS 목표의 초기값은 데이터에서 읽되, 사용자가 값을 고르면 그 값을
  // 보존한다. 목표 slider는 frontier 범위 안에서만 움직여 0/무한 목표를 만들지 않는다.
  const historicalTargetValue = useMemo(() => {
    const totals = Object.values(historyByCh).reduce(
      (acc, history) => {
        if (!history) return acc;
        acc.cost += Number(history.totalCost) || 0;
        acc.installs += Number(history.totalInstalls) || 0;
        acc.actions += Number(history.totalActions) || 0;
        acc.revenue += Number(history.totalRevenue) || 0;
        return acc;
      },
      { cost: 0, installs: 0, actions: 0, revenue: 0 },
    );
    if (effectiveMetric === "revenue_d7") return totals.cost > 0 && totals.revenue > 0 ? totals.revenue / totals.cost : null;
    if (effectiveMetric === "actions") return totals.actions > 0 ? totals.cost / totals.actions : null;
    return totals.installs > 0 ? totals.cost / totals.installs : null;
  }, [historyByCh, effectiveMetric]);

  const targetFrontier = useMemo(() => {
    if (
      planningBasis !== "target" ||
      evidenceLimits.unavailableChannels.length > 0 ||
      !(evidenceLimits.maxBudget > 0)
    ) return [];
    return plannerFrontier(planner, {
      minBudget: budgetRange.min,
      maxBudget: budgetRange.max,
      metric: effectiveMetric,
      historyByCh,
      steps: 49,
      pace: allocPace,
      holds: lowConfidenceHolds,
    });
  }, [
    planningBasis,
    evidenceLimits.unavailableChannels.length,
    evidenceLimits.maxBudget,
    planner,
    budgetRange.min,
    budgetRange.max,
    effectiveMetric,
    allocPace,
    historyByCh,
    lowConfidenceHolds,
  ]);
  const targetRange = useMemo(() => {
    const values = targetFrontier.map((point) => point.value).filter((value) => Number.isFinite(value) && value > 0);
    if (!values.length) return null;
    const low = Math.min(...values);
    const high = Math.max(...values);
    const floor = effectiveMetric === "revenue_d7" ? 0.01 : budgetRange.minUnit;
    const min = Math.max(floor, low * 0.85);
    const max = Math.max(min * 1.05, high * 1.15);
    const rawStep = (max - min) / 120;
    const step =
      effectiveMetric === "revenue_d7"
        ? Math.max(0.01, Math.round(rawStep * 100) / 100)
        : currency === "USD"
          ? Math.max(0.01, Math.round(rawStep * 100) / 100)
          : Math.max(10, Math.round(rawStep / 10) * 10);
    return { min, max, step };
  }, [targetFrontier, effectiveMetric, budgetRange.minUnit, currency]);
  const plannedTargetValue = useMemo(() => {
    if (!targetRange) return null;
    const raw = Number(targetValue);
    const seed = Number.isFinite(raw) && raw > 0 ? raw : historicalTargetValue;
    const fallback = Number.isFinite(seed) && seed > 0 ? seed : (targetRange.min + targetRange.max) / 2;
    return Math.min(targetRange.max, Math.max(targetRange.min, fallback));
  }, [targetValue, historicalTargetValue, targetRange]);
  const targetPlan = useMemo(
    () =>
      planningBasis === "target"
        ? selectBudgetForTarget({
            frontier: targetFrontier,
            targetValue: plannedTargetValue,
            metric: effectiveMetric,
            currency,
          })
        : null,
    [planningBasis, targetFrontier, plannedTargetValue, effectiveMetric, currency],
  );
  const isTargetPlanActionable =
    targetPlan?.status === "met" || targetPlan?.status === "cap_reached";
  const hasCompleteEvidence =
    evidenceLimits.unavailableChannels.length === 0 && evidenceLimits.maxBudget > 0;
  const inputRange = budgetInputRange(budgetRange, budgetPeriod, currency);
  const fixedDaily = hasCompleteEvidence && budgetRange.min === budgetRange.max ? budgetRange.max : null;
  const changeBudgetPeriod = period => setBudgetPeriod(period, fixedDaily);
  const hasBudgetOutsideEvidence =
    planningBasis === "budget" && hasCompleteEvidence && budgetAmount > inputRange.max;
  // 이번 실행안은 대상별 감액 한도가 있다. 그 합보다 작은 예산은 한도를 지키며 나눌 수 없다.
  const hasBudgetBelowEvidence =
    planningBasis === "budget" && hasCompleteEvidence && budgetAmount < inputRange.min;
  const hasBudgetRange = hasCompleteEvidence && inputRange.available;
  const hasAdjustableRange = hasBudgetRange && inputRange.max > inputRange.min;
  const budgetInvalid = Boolean(budgetError || (hasCompleteEvidence && !inputRange.available) || hasBudgetOutsideEvidence || hasBudgetBelowEvidence);
  const isPlanActionable =
    planningBasis === "target"
      ? isTargetPlanActionable
      : hasCompleteEvidence && !budgetInvalid && dailyBudget > 0;
  const plannedDailyBudget =
    planningBasis === "target"
      ? isTargetPlanActionable
        ? targetPlan?.candidate?.budget || 0
        : 0
      : budgetInvalid
        ? 0
        : hasCompleteEvidence
          ? Math.min(budgetRange.max, Math.max(budgetRange.min, dailyBudget))
          : 0;
  // 목표 역산은 반응 곡선의 일 단위 지출을 기준으로만 정직하게 비교한다. 예산 입력
  // 모드에서 선택한 월/일 표시 설정은 target 모드 결과의 단위를 바꾸지 않는다.
  const planBudgetPeriod = planningBasis === "target" ? "daily" : budgetPeriod;
  const budgetSliderValue = Math.min(inputRange.max, Math.max(inputRange.min, budgetAmount ?? inputRange.min));

  // 최근 일예산 합계로 총예산 기본값 산출(사용자 미입력 시). Step 전환 이벤트에서 호출(effect 회피).
  const applyBudgetDefault = () => {
    if (!hasBudgetRange || budgetAutoDefaulted || budget || recipeControl.fold.state.data.allocation?.budget != null) return;
    if (observedDailyBudget > 0) {
      // 최근 일예산 합이 관측 지출 상한을 넘으면 기본값만으로 "실행안 없음"이 된다(예시 데이터에서
      // 실제로 그랬다). 기본값은 상한 안으로 둔다 — 사용자가 직접 넘기면 그때 안내한다.
      const cap = evidenceLimits.maxBudget > 0 ? evidenceLimits.maxBudget : Infinity;
      // 표시 자릿수로 반올림하면 상한을 살짝 넘을 수 있어 내림한다(원 1원 · 달러 1센트).
      const unit = currency === "USD" ? 100 : 1;
      // 고정·감액 한도 때문에 나눌 수 있는 최소 예산이 지금 합계보다 클 수 있다 — 그때는 하한으로 올린다.
      const floor = Math.ceil((evidenceLimits.minBudget || 0) * unit) / unit;
      const seed = Math.min(Math.floor(cap * unit) / unit, Math.max(floor, Math.floor(Math.min(observedDailyBudget, cap) * unit) / unit));
      setBudget(formatBudgetInput(budgetRange.min === budgetRange.max ? inputRange.min : seed * inputRange.days, currency));
      setBudgetAutoDefaulted(true);
    }
  };

  // 결과-먼저 착지(PRISM 뷰 P2): step 3로 바로 들어오면 step 전환 이벤트가 없어 예산 기본값이
  // 안 채워져 allocation이 빈 결과가 된다. 데이터가 준비되면 1회 자동 채운다
  // (applyBudgetDefault는 budgetAutoDefaulted·사용자 입력 가드가 있어 idempotent).
  useEffect(() => {
    // 조건부·1회(idempotent 가드)라 set-state-in-effect 허용 — 결과-먼저 착지 예산 시드 전용.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (hasData && step === 3) applyBudgetDefault();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasData, step, observedDailyBudget, evidenceLimits.maxBudget, evidenceLimits.minBudget]);

  // 배분 결과 (mode C / B). target 모드는 미리 만든 안전 frontier의 선택 결과를
  // 재사용하므로 slider 이동 때 모델을 다시 25회 계산하지 않는다.
  // 최종 배분과 그 배분의 요일별 성과 예측. 목표 모드는 사다리에서 고른 예산으로 같은 계산을 다시 한다.
  const budgetForPlan = planningBasis === "target"
    ? (isTargetPlanActionable ? targetPlan?.candidate?.budget || 0 : 0)
    : plannedDailyBudget;
  const plannerPlan = useMemo(() => {
    if (!planner.ok || !(budgetForPlan > 0)) return { allocation: EMPTY_ALLOCATION, forecast: null };
    return allocationAt(planner, budgetForPlan, { pace: allocPace, holds: lowConfidenceHolds, withForecast: true, forecastOptions: { trendOnly: true } });
  }, [budgetForPlan, planner, allocPace, lowConfidenceHolds]);
  const allocation = plannerPlan.allocation;
  const planForecast = plannerPlan.forecast;
  // 결정으로 저장하면 배분안을 함께 실어, 기간이 끝난 뒤 새 CSV로 계획 대비 실적을 대조한다(spec §8.2).
  const planSnapshot = useMemo(
    () => (planForecast && planner.ok && !isDemoInput ? createAllocationPlanSnapshot({ forecast: planForecast, metric: effectiveMetric, unitField, byPlatform: groupByPlatform, asOf: planner.asOf,
      scope: { countries: [...(selectedCountries || [])], channels: [...(selectedChannelsFilter || [])], platform: platformFilter, currency, cadence } }) : null),
    [planForecast, planner, isDemoInput, effectiveMetric, unitField, groupByPlatform, selectedCountries, selectedChannelsFilter, platformFilter, currency, cadence],
  );
  const planMatches = useMemo(
    () => (isDemoInput || !allRows.length ? [] : findAllocationPlanMatches(decisionRecords, allRows, undefined, { currency })),
    [isDemoInput, allRows, decisionRecords, currency],
  );
  const [pendingPlanReview, setPendingPlanReview] = useState(null);

  const deltaAllocation = useMemo(
    () => (planner.ok && plannedDailyBudget > 0 ? deltaAllocationAt(planner, plannedDailyBudget, { pace: allocPace, holds: lowConfidenceHolds }) : { items: [], totalAllocated: 0, unallocated: null, overspent: false, blocked: true }),
    [planner, plannedDailyBudget, allocPace, lowConfidenceHolds],
  );
  const strategyRows = useMemo(() => [
    { name: tr("기존 유지 + 증감분", "Keep current + budget delta"), plan: deltaAllocation },
    { name: allocPace === "full" ? tr("목표 배분", "Target allocation") : tr("이번 실행안", "Next-step plan"), plan: allocation },
  ].map(({ name, plan }) => {
    const known = !plan.blocked && plan.items.length > 0;
    const results = known ? plan.items.reduce((sum, item) => sum + item.results, 0) : null;
    return { name, cost: known ? plan.totalAllocated : null, results, cpr: known && results > 0 ? plan.totalAllocated / results : null, unallocated: known ? plan.unallocated : null, state: !known ? tr("제약·곡선 확인 필요", "Check constraints and curves") : plan.overspent ? tr("목표 예산 초과", "Over target budget") : plan.unallocated > 1e-8 ? tr("미배분 있음", "Unallocated budget") : tr("관측 범위 시나리오", "Observed-range scenario") };
  }), [deltaAllocation, allocation, allocPace, tr]);
  const isAllocationFullyFundedPlan = isAllocationFullyFunded({
    allocation,
    budget: plannedDailyBudget,
    currency,
  });
  const hasPartiallyAllocatedPlan =
    isPlanActionable && plannedDailyBudget > 0 && !isAllocationFullyFundedPlan;
  const hasFundedPlan = isPlanActionable && isAllocationFullyFundedPlan;

  // 배분 요약(이전 N일 vs 예상) — 총합계·결론 카드가 공유
  const summary = useMemo(() => {
    if (!allocation.items.length) return null;
    return computeAllocSummary({
      items: allocation.items,
      metric: effectiveMetric,
      historyByCh,
      recentDays,
    });
  }, [allocation.items, effectiveMetric, historyByCh, recentDays]);

  const predictionComparison = useMemo(
    () => allocationPredictionComparison(allocation.items, modelsMap, isRoasMetric(effectiveMetric)),
    [allocation.items, modelsMap, effectiveMetric],
  );

  const visibleAllocationItems = useMemo(() => allocation.items.filter(item => lowerChartEntities.has(item.channel)), [allocation.items, lowerChartEntities]);

  // §6 반응 곡선(PRISM P4): 선택 채널 없거나 사라지면 계획 지출 최대 채널로 폴백.
  const curveCh = useMemo(() => {
    const its = visibleAllocationItems;
    if (!its.length) return null;
    if (curveChannel && its.some((it) => it.channel === curveChannel)) return curveChannel;
    return [...its].sort((a, b) => (b.cost || 0) - (a.cost || 0))[0].channel;
  }, [visibleAllocationItems, curveChannel]);

  // 선택 채널의 지출→결과 반응 곡선 + now/plan/knee/onset 마커(순수 헬퍼, 엔진 불변).
  const responseCurve = useMemo(() => {
    if (!curveCh) return null;
    const wrapper = modelsMap.get(curveCh);
    if (!wrapper || !wrapper.model) return null;
    const it = allocation.items.find((x) => x.channel === curveCh);
    const h = historyByCh[curveCh];
    const now = h && isFinite(h.totalCost) ? h.totalCost : 0;
    const plan = it ? it.cost || 0 : 0;
    return { curve: allocResponseCurve(wrapper, { now, plan }), now, plan, channel: curveCh };
  }, [curveCh, modelsMap, allocation.items, historyByCh]);

  // What-if 시나리오 데이터
  const allScenarios = useMemo(
    () => (planner.ok && plannedDailyBudget > 0 ? plannerScenarios(planner, plannedDailyBudget, { pace: allocPace, holds: lowConfidenceHolds, includeItems: true }) : []),
    [planner, plannedDailyBudget, allocPace, lowConfidenceHolds],
  );

  const scenarios = useMemo(() => allocationScenarioView(allScenarios, lowerChartCountries == null ? null : lowerChartEntities), [allScenarios, lowerChartCountries, lowerChartEntities]);

  // Step 2 검증 단위 목록 정렬(데이터 수 desc) + 유효하지 않으면 첫 항목으로 폴백(render-derived, setState 없음).
  const verifyGroups = useMemo(
    () => [...byChannel.keys()].sort((a, b) => (byChannel.get(b)?.length || 0) - (byChannel.get(a)?.length || 0) || (a < b ? -1 : 1)),
    [byChannel],
  );
  const effectiveVerifyGroup =
    verifySelectedGroup && verifyGroups.includes(verifySelectedGroup) ? verifySelectedGroup : (verifyGroups[0] ?? null);

  // Step 2 산점도(단일 검증 단위) — index.html renderAllocatorScatter의 step===2 분기(§순수함수 buildScatterDatasets 공유) 이식.
  // 단위별 모델 override(groupModels[unit])가 있으면 adv.trendType을 그 단위에만 적용.
  useEffect(() => {
    if (step !== 2 || !hasData || !verifyChartRef.current || !effectiveVerifyGroup) return;

    const ov = groupModels[effectiveVerifyGroup];
    const chAdv = ov ? { ...adv, trendType: ov } : adv;
    const isRoas = effectiveMetric === "revenue_d7";
    // ROAS 뷰는 항상 raw (Step3 효과와 동일 규칙).
    const nmode = isRoas ? "raw" : normalizeMode;

    const { datasets } = buildScatterDatasets([effectiveVerifyGroup], byChannel, adv, {
      hidePoints,
      normalizeMode: nmode,
      perAdv: () => chAdv,
      colorOf: () => CHART_THEME.series[0],
      isRoas,
    });

    const ctx = verifyChartRef.current.getContext("2d");
    if (verifyChartInstance.current) verifyChartInstance.current.destroy();

    const axisLabels = localizeAxisLabels(ALLOC_MATH.getAxisLabels(nmode, getCostMetricLabel(effectiveMetric), isRoas));
    const rawTooltip = nmode === "raw";

    verifyChartInstance.current = new Chart(ctx, {
      type: "scatter",
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: {
            position: "top",
            labels: { color: CHART_THEME.text, font: { family: "Inter", size: 10 }, usePointStyle: true, boxWidth: 8 },
          },
          tooltip: {
            backgroundColor: CHART_THEME.surface,
            titleColor: CHART_THEME.textPrimary,
            bodyColor: CHART_THEME.textPrimary,
            borderColor: CHART_THEME.border,
            borderWidth: 1,
            callbacks: {
              label: (c) =>
                rawTooltip
                  ? `(${c.parsed.x.toFixed(0)}, ${(c.parsed.y * (isRoas ? 100 : 1)).toFixed(2)}${isRoas ? "%" : ""})`
                  : `(${c.parsed.x.toFixed(2)}, ${c.parsed.y.toFixed(2)})`,
            },
          },
        },
        scales: {
          x: {
            type: "linear",
            title: { display: true, text: axisLabels.x, color: CHART_THEME.muted },
            ticks: { color: CHART_THEME.muted },
            grid: { color: CHART_THEME.grid },
          },
          y: {
            type: "linear",
            title: { display: true, text: axisLabels.y, color: CHART_THEME.muted },
            ticks: { color: CHART_THEME.muted },
            grid: { color: CHART_THEME.grid },
            beginAtZero: false,
          },
        },
      },
    });

    // Step 전환 시 새로 마운트되는 캔버스는 최초 폭이 0으로 측정될 수 있음(§7 0px 함정) —
    // 레이아웃 안정 후 1회 resize로 강제 재측정.
    requestAnimationFrame(() => verifyChartInstance.current?.resize());

    return () => {
      if (verifyChartInstance.current) {
        verifyChartInstance.current.destroy();
        verifyChartInstance.current = null;
      }
    };
  }, [step, hasData, byChannel, effectiveVerifyGroup, adv, groupModels, hidePoints, normalizeMode, effectiveMetric, localizeAxisLabels]);

  useEffect(() => {
    if (step !== 3 || !hasData || !chartRef.current) return;

    const byCh = chartByChannel;
    // 차트 표시 대상: 명시 선택 우선, 기본은 국가·채널 전체.
    const ranked = ALLOC_MATH.sortChannelsByRecentCost(byCh, recentDays);
    const topChannels =
      chartChannels
        ? ranked.filter((ch) => chartChannels.has(ch))
        : ranked;

    const isRoasView = effectiveMetric === "revenue_d7";
    // ROAS 뷰는 항상 raw (getAxisLabels와 동일 규칙). 그 외엔 사용자 정규화 모드.
    const nmode = isRoasView ? "raw" : normalizeMode;

    const { datasets } = buildScatterDatasets(topChannels, byCh, adv, {
      hidePoints,
      normalizeMode: nmode,
      isRoas: isRoasView,
      colorOf: ch => CHART_THEME.series[ranked.indexOf(ch) % CHART_THEME.series.length],
      // 배분 단위 보기에서는 배분 엔진이 실제로 쓰는 곡선(요일 보정 점·곡선)을 그린다.
      fitOf: chartUnit === "allocation" ? (ch) => modelsMap.get(ch) || undefined : undefined,
    });

    const ctx = chartRef.current.getContext("2d");
    if (chartInstance.current) {
      chartInstance.current.destroy();
    }

    const isRoas = effectiveMetric === "revenue_d7";
    const axisLabels = localizeAxisLabels(ALLOC_MATH.getAxisLabels(nmode, getCostMetricLabel(effectiveMetric), isRoas));
    const yLabel = axisLabels.y;
    const xLabel = axisLabels.x;
    // 정규화 뷰(minmax/robust/log)면 tooltip은 정규화 값 그대로 표시(스케일 왜곡 방지).
    const rawTooltip = nmode === "raw";

    chartInstance.current = new Chart(ctx, {
      type: "scatter",
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: {
            position: "bottom",
            onClick: (_event, item, legend) => {
              const entity = legend.chart.data.datasets[item.datasetIndex].entity;
              setChartChannels(prev => {
                const next = new Set(prev || ranked);
                if (next.has(entity)) next.delete(entity); else next.add(entity);
                return next;
              });
            },
            labels: {
              color: CHART_THEME.text,
              font: { family: "Inter", size: 10 },
              usePointStyle: true,
              boxWidth: 8,
              boxHeight: 8,
              pointStyleWidth: 14,
              generateLabels: chart => {
                const seen = new Set();
                return Chart.defaults.plugins.legend.labels.generateLabels(chart).filter(label => {
                  const entity = chart.data.datasets[label.datasetIndex].entity;
                  if (seen.has(entity)) return false;
                  seen.add(entity);
                  return true;
                }).map(label => ({ ...label, text: chart.data.datasets[label.datasetIndex].entity, pointStyle: "line", strokeStyle: chart.data.datasets[label.datasetIndex].backgroundColor, lineWidth: 2 }));
              },
            },
          },
          tooltip: {
            backgroundColor: CHART_THEME.surface,
            titleColor: CHART_THEME.textPrimary,
            bodyColor: CHART_THEME.textPrimary,
            borderColor: CHART_THEME.border,
            borderWidth: 1,
            callbacks: {
              label: (ctx) =>
                rawTooltip
                  ? `(${ctx.parsed.x.toFixed(0)}, ${(ctx.parsed.y * (isRoas ? 100 : 1)).toFixed(2)}${isRoas ? "%" : ""})`
                  : `(${ctx.parsed.x.toFixed(2)}, ${ctx.parsed.y.toFixed(2)})`,
            },
          },
        },
        scales: {
          x: {
            type: "linear",
            title: { display: true, text: xLabel, color: CHART_THEME.muted },
            ticks: { color: CHART_THEME.muted },
            grid: { color: CHART_THEME.grid },
          },
          y: {
            type: "linear",
            title: { display: true, text: yLabel, color: CHART_THEME.muted },
            ticks: { color: CHART_THEME.muted },
            grid: { color: CHART_THEME.grid },
            beginAtZero: false,
          },
        },
      },
    });

    // Step 전환 시 새로 마운트되는 캔버스는 최초 폭이 0으로 측정될 수 있음(§7 0px 함정) —
    // 레이아웃 안정 후 1회 resize로 강제 재측정.
    const frame = requestAnimationFrame(() => chartInstance.current?.resize());

    return () => {
      cancelAnimationFrame(frame);
      if (chartInstance.current) {
        chartInstance.current.destroy();
        chartInstance.current = null;
      }
    };
  }, [step, hasData, chartByChannel, effectiveMetric, recentDays, adv, hidePoints, chartChannels, normalizeMode, localizeAxisLabels, hiddenBlocks, setChartChannels, chartUnit, modelsMap]);

  // What-if 시나리오 차트 (예산 배수 → 예상 결과수 곡선). index.html renderAllocScenarioChart 이식.
  useEffect(() => {
    if (step !== 3 || !scenarioChartRef.current) {
      if (scenarioChartInstance.current) {
        scenarioChartInstance.current.destroy();
        scenarioChartInstance.current = null;
      }
      return;
    }
    if (!scenarios.length) {
      if (scenarioChartInstance.current) {
        scenarioChartInstance.current.destroy();
        scenarioChartInstance.current = null;
      }
      return;
    }
    const ctx = scenarioChartRef.current.getContext("2d");
    if (scenarioChartInstance.current) scenarioChartInstance.current.destroy();
    const { projected, resultsLabel } = allocationMetricText(effectiveMetric, locale);
    // 다크/라이트 자동 — index.html getCssVar 이식(§7 var()-literal 함정: 로컬 하드코딩 CHART_THEME 대신 실제 CSS 변수 읽기).
    const axisText = getCssVar("--text-muted") || "#6B7280";
    const axisGrid = getCssVar("--border") || "rgba(255,255,255,0.08)";
    scenarioChartInstance.current = new Chart(ctx, {
      type: "line",
      data: {
        labels: scenarios.map((s) => `${s.m}×`),
        datasets: [
          {
            label: projected,
            data: scenarios.map((s) => Math.round(s.totResults)),
            borderColor: CHART_THEME.primary,
            backgroundColor: getCssVar("--chart-primary-soft") || "rgba(143,177,255,0.18)",
            fill: false,
            tension: 0,
            borderWidth: 2,
            pointBorderColor: CHART_THEME.primary,
            pointBorderWidth: 2,
            pointRadius: scenarios.map((s) => (s.m === 1.0 ? 5 : 3)),
            pointBackgroundColor: scenarios.map((s) =>
              s.m === 1.0 ? CHART_THEME.primary : CHART_THEME.surface,
            ),
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: lowerScopeLabel, color: axisText },
          tooltip: {
            callbacks: {
              label: (c) =>
                tr(
                  `전체 예산 ${fmtCurrency(scenarios[c.dataIndex].budget, currency)} · 선택 국가 배분 ${fmtCurrency(scenarios[c.dataIndex].totCost, currency)} → ${formatProjectedResult(scenarios[c.dataIndex].totResults, effectiveMetric, currency, resultsLabel)}`,
                  `Total budget ${fmtCurrency(scenarios[c.dataIndex].budget, currency)} · Selected-country spend ${fmtCurrency(scenarios[c.dataIndex].totCost, currency)} → ${formatProjectedResult(scenarios[c.dataIndex].totResults, effectiveMetric, currency, resultsLabel)}`
                ),
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: tr("예산 배수 (선택한 계획 대비)", "Budget multiplier (vs selected plan)"), color: axisText },
            ticks: { color: axisText },
            grid: { color: axisGrid },
          },
          y: {
            title: { display: true, text: projected, color: axisText },
            ticks: { color: axisText },
            grid: { color: axisGrid },
          },
        },
      },
    });

    // Step 전환 시 새로 마운트되는 캔버스는 최초 폭이 0으로 측정될 수 있음(§7 0px 함정) —
    // 레이아웃 안정 후 1회 resize로 강제 재측정.
    requestAnimationFrame(() => scenarioChartInstance.current?.resize());

    return () => {
      if (scenarioChartInstance.current) {
        scenarioChartInstance.current.destroy();
        scenarioChartInstance.current = null;
      }
    };
  }, [step, scenarios, effectiveMetric, currency, locale, tr, lowerScopeLabel, hiddenBlocks]);

  // §6 채널 반응 곡선(PRISM P4) — 선택 채널의 지출→결과 곡선 + now/plan/knee/onset 마커.
  useEffect(() => {
    const rc = responseCurve && responseCurve.curve;
    if (step !== 3 || !curveChartRef.current || !rc || !rc.points.length) {
      if (curveChartInstance.current) {
        curveChartInstance.current.destroy();
        curveChartInstance.current = null;
      }
      return;
    }
    const ctx = curveChartRef.current.getContext("2d");
    if (curveChartInstance.current) curveChartInstance.current.destroy();
    const { projected, resultsLabel } = allocationMetricText(effectiveMetric, locale);
    const axisText = getCssVar("--text-muted") || "#6B7280";
    const axisGrid = getCssVar("--border") || "rgba(255,255,255,0.08)";
    const xMax = rc.xMax;
    const colLine = getCssVar("--chart-primary") || "#8fb1ff";
    const colMuted = getCssVar("--text-muted") || "#9aa4b2";
    const colNow = CHART_THEME.muted;
    const colKnee = getCssVar("--chart-tertiary") || "#ffc56e";
    const colOnset = getCssVar("--chart-accent") || "#ff8d7e";
    const mk = rc.markers;
    const markerSet = [
      { key: "now", pt: mk.now, color: colNow, label: tr("현재", "Now") },
      { key: "plan", pt: mk.plan, color: colLine, label: tr("계획", "Plan") },
      { key: "knee", pt: mk.knee, color: colKnee, label: tr("한계효율 50% 지점", "50% marginal efficiency") },
      { key: "onset", pt: mk.onset, color: colOnset, label: tr("한계비용 주의 기준", "Marginal-cost threshold") },
    ].filter((m) => m.pt);
    const fmtX = (v) => fmtCurrency(v, currency);
    curveChartInstance.current = new Chart(ctx, {
      type: "line",
      data: {
        datasets: [
          {
            label: tr("예상 결과 곡선", "Projected response curve"),
            data: rc.points.map((p) => ({ x: p.x, y: p.y })),
            borderColor: colLine,
            backgroundColor: getCssVar("--chart-primary-soft") || "rgba(143,177,255,0.14)",
            fill: false,
            tension: 0,
            pointRadius: 0,
            borderWidth: 2,
            order: 2,
            // 관측 범위[xMin, xMax] 밖은 점선+연한 색 — predictSafeCpr의 양쪽 clamp를
            // 실제 관측처럼 보이게 하지 않는다(§8 정직).
            segment: {
              borderDash: (c) => (isAllocCurveSegmentEstimated(c.p0.parsed.x, c.p1.parsed.x, rc.xMin, xMax) ? [5, 4] : undefined),
              borderColor: (c) => (isAllocCurveSegmentEstimated(c.p0.parsed.x, c.p1.parsed.x, rc.xMin, xMax) ? colMuted : colLine),
            },
          },
          ...markerSet.map((m) => ({
            type: "scatter",
            label: m.label,
            data: [{ x: m.pt.x, y: m.pt.y }],
            borderColor: m.color,
            backgroundColor: m.color,
            pointRadius: 5,
            pointHoverRadius: 7,
            pointBorderWidth: 2,
            pointStyle: "circle",
            order: 1,
          })),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        interaction: { mode: "nearest", intersect: false },
        plugins: {
          title: { display: true, text: responseCurve.channel, color: axisText },
          legend: {
            display: true,
            labels: { color: axisText, usePointStyle: true, boxWidth: 8, boxHeight: 8, pointStyleWidth: 8, padding: 18, generateLabels: chart => Chart.defaults.plugins.legend.labels.generateLabels(chart).map(label => ({ ...label, pointStyle: label.datasetIndex === 0 ? "line" : "circle" })) },
          },
          tooltip: {
            callbacks: {
              label: (c) => {
                const ds = c.dataset.label;
                const x = c.parsed.x;
                const y = c.parsed.y;
                return tr(
                  `${ds} · 지출 ${fmtCurrency(x, currency)} → ${formatProjectedResult(y, effectiveMetric, currency, resultsLabel)}`,
                  `${ds} · Spend ${fmtCurrency(x, currency)} → ${formatProjectedResult(y, effectiveMetric, currency, resultsLabel)}`
                );
              },
            },
          },
        },
        scales: {
          x: {
            type: "linear",
            title: { display: true, text: tr("일 지출", "Daily spend"), color: axisText },
            ticks: { color: axisText, callback: (v) => fmtX(v) },
            grid: { color: axisGrid },
          },
          y: {
            title: { display: true, text: projected, color: axisText },
            ticks: { color: axisText },
            grid: { color: axisGrid },
            beginAtZero: true,
          },
        },
      },
    });
    requestAnimationFrame(() => curveChartInstance.current?.resize());
    return () => {
      if (curveChartInstance.current) {
        curveChartInstance.current.destroy();
        curveChartInstance.current = null;
      }
    };
  }, [step, responseCurve, effectiveMetric, currency, locale, tr, hiddenBlocks]);

  if (!hasData) {
    return (
      <div className="tab-pane active allocation-workspace" id="tab-alloc">
        <ToolPageShell
          locale={locale}
          titleToolId="5-3"
          title={tr("예산 배분 시뮬레이터", "Budget Allocation Simulator")}
        >
          <section className="block tool-upload-entry" id="s-prep" aria-label={tr("데이터 준비", "Data preparation")}>
            <CsvUploader toolId="5-3" locale={locale} />
          </section>
        </ToolPageShell>
      </div>
    );
  }

  // --- Step 1: Filter Panel (최적화 목표 + 분석 단위 + 국가/채널/OS 필터) ---
  if (step === 1) {
    const objAvailable = {
      install: mappedKeys.has("installs"),
      action: mappedKeys.has("actions"),
      roas: mappedKeys.has("revenue_d7"),
    };
    // 국가 선택 기반 채널 옵션 cascading
    let availableChannels = filterOptions.channels;
    if (selectedCountries && selectedCountries.size > 0) {
      const set = new Set();
      for (const c of selectedCountries) {
        const chs = filterOptions.channelByCountry.get(c);
        if (chs) chs.forEach((x) => set.add(x));
      }
      availableChannels = [...set].sort();
    }
    const singleCountry = isSingleCountryUnit && filterOptions.countries.length > 1;
    const curCountry =
      selectedCountries && selectedCountries.size ? [...selectedCountries][0] : null;
    const unitOpts = [
      { v: "country", label: tr("국가별 (Country)", "By country"), desc: tr("국가 grain. 채널·캠페인은 상세에서 breakdown", "Country-level grain. Channel/campaign breakdown available in detail view") },
      { v: "channel", label: tr("채널별 (Country × Channel)", "By channel (Country × Channel)"), desc: tr("국가 + 채널 grain. 일반적 분석 단위", "Country + channel grain. The typical analysis unit") },
      { v: "campaign_name", label: tr("캠페인별 (Country × Channel × Campaign)", "By campaign (Country × Channel × Campaign)"), desc: tr("가장 세분화. 캠페인 수 많을 때 국가 필터 필수", "The most granular level. A country filter is required when there are many campaigns") },
    ];
    return (
      <div className="tab-pane active allocation-workspace" id="tab-alloc">
        <ToolPageShell
          locale={locale}
          titleToolId="5-3"
          stickyHeader={false}
          title={tr("예산 배분 시뮬레이터", "Budget Allocation Simulator")}
          chips={
            <span className="chip">
              <span className="dot"></span>{csvData?.fileName || ""}
            </span>
          }
          summary={
            <p>
              {tr("채널/캠페인 단위의 예산 배분 · 한계효율과 실행 제약 시뮬레이션", "Channel/campaign-level budget allocation with marginal efficiency and execution limits")}
            </p>
          }
          toc={[{ id: "s-filter", title: tr("분석 단위", "Analysis unit") }]}
          stickyFilter={<AnalysisControlBar title={tr("표시 기준", "Display settings")} hint={tr("공유 CSV 도구에 적용", "Applies to shared CSV tools")}><BasisCurrencyToggleBar locale={locale} /></AnalysisControlBar>}
        >
        <section className="block" id="s-filter">
          <h2 className="section-title">{tr("어떤 조건으로 계산할까요?", "What should this plan optimize for?")}</h2>
          <p className="muted" style={{ fontSize: "var(--fs-xs)" }}>
            {tr(
              "최적화 목표를 먼저 선택하고, 분석 단위와 국가/채널/OS 필터를 정한 뒤 '적용'을 누르면 산점도·추세선·예산 분배가 계산됩니다.",
              "Pick an optimization goal first, set the analysis unit and country/channel/OS filters, then click 'Apply' to compute the scatter plot, trendline, and budget allocation."
            )}
          </p>
          <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "12px", marginTop: "12px" }}>
            {/* 우선 결정: 최적화 목표 */}
            <div style={{ marginBottom: "14px" }}>
              <span className="ab-pillgroup-label">{tr("최적화 목표", "Optimization goal")}</span>
              <p className="muted" style={{ fontSize: "var(--fs-xs)", margin: "2px 0 0" }}>
                {tr("전역 기준이", "The global basis is")} <strong>{effBasis === "actions" ? tr("가입(Action · CPA)", "signup (Action · CPA)") : tr("설치(Install · CPI)", "install (Install · CPI)")}</strong>{" "}
                {tr(
                  `이므로 미선택 시 ${effBasis === "actions" ? "CPA" : "CPI"} 기준으로 분석됩니다. 목표를 직접 바꾸려면 아래에서 선택하세요.`,
                  `so if nothing is selected, analysis defaults to ${effBasis === "actions" ? "CPA" : "CPI"}. Select a goal below to change it.`
                )}
              </p>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "4px" }}>
                {Object.entries(ALLOC_OBJECTIVES).map(([k]) => {
                  const o = objI18n[k];
                  const ok = objAvailable[k];
                  // 목표 미선택 상태에서 전역 기준과 일치하는 목표는 "기본값" 배지로 표시.
                  const isBasisDefault = !objective && ok && k === basisObjective;
                  return (
                    <button
                      key={k}
                      className={`ab-pill ${objective === k ? "active" : ""}`}
                      disabled={!ok}
                      title={ok ? undefined : tr(`필요 컬럼 매핑 안 됨 (${o.metric})`, `Required column not mapped (${o.metric})`)}
                      onClick={() => ok && setObjective(k)}
                      style={{ flexDirection: "column", alignItems: "flex-start", opacity: ok ? 1 : 0.4, cursor: ok ? "pointer" : "not-allowed", textAlign: "left" }}
                    >
                      <span style={{ fontSize: "var(--fs-sm)", fontWeight: 600 }}>{o.short} {o.arrow}{isBasisDefault ? tr(" ·기본", " ·default") : ""}</span>
                      <span style={{ fontSize: "var(--fs-xs)", fontWeight: 400, opacity: 0.85 }}>{o.label}</span>
                    </button>
                  );
                })}
              </div>
              {/* 잠긴 목표의 사유가 title에만 있으면 터치·키보드에서 알 수 없다(§5.4 · D-04). */}
              <BlockedOptionsNote items={Object.keys(ALLOC_OBJECTIVES)
                .filter((k) => !objAvailable[k])
                .map((k) => ({ label: objI18n[k].short, reason: tr(`${objI18n[k].metric} 컬럼을 매핑하면 활성화`, `map the ${objI18n[k].metric} column to enable`) }))} />
            </div>
            {/* 결과를 읽는 단위 */}
            <div style={{ marginBottom: "14px" }}>
              <span className="ab-pillgroup-label">{tr("결과를 볼 단위", "Result level")}</span>
              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "4px" }}>
                {unitOpts.map((o) => (
                  <button key={o.v} className={`ab-pill ${unitField === o.v ? "active" : ""}`} title={o.desc} onClick={() => changeUnit(o.v)}>{o.label}</button>
                ))}
              </div>
            </div>
            {/* 데이터 범위 */}
            <div style={{ marginBottom: "10px" }}>
              <span className="ab-pillgroup-label">{tr("분석 범위", "Analysis scope")}</span>
            </div>
            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "12px" }}>
              {filterOptions.hasCountry && (
                <div>
                  <label style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                    {tr("국가", "Country")} {singleCountry ? tr("(채널·캠페인별은 1개만)", "(only 1 for channel/campaign view)") : tr("(다중, 미선택=전체)", "(multi-select, none = all)")}
                  </label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "4px", maxWidth: "340px" }}>
                    {filterOptions.countries.map((c) => {
                      const active = singleCountry ? c === curCountry : (!selectedCountries || selectedCountries.has(c));
                      return (
                        <button
                          key={c}
                          className={`ab-pill ${active ? "active" : ""}`}
                          style={{ fontSize: "var(--fs-xs)" }}
                          onClick={() =>
                            singleCountry
                              ? setSelectedCountries(new Set([c]))
                              : setSelectedCountries((prev) => toggleInSet(prev, c, filterOptions.countries))
                          }
                        >{c}</button>
                      );
                    })}
                  </div>
                </div>
              )}
              {filterOptions.hasChannel && (
                <div>
                  <label style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{tr("채널 (다중, 미선택=전체)", "Channel (multi-select, none = all)")}</label>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginTop: "4px", maxWidth: "340px" }}>
                    {availableChannels.map((c) => {
                      const active = !selectedChannelsFilter || selectedChannelsFilter.has(c);
                      return (
                        <button
                          key={c}
                          className={`ab-pill ${active ? "active" : ""}`}
                          style={{ fontSize: "var(--fs-xs)" }}
                          onClick={() => setSelectedChannelsFilter((prev) => toggleInSet(prev, c, availableChannels))}
                        >{c}</button>
                      );
                    })}
                  </div>
                </div>
              )}
              {filterOptions.hasPlatform && (
                <div>
                  <label style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{tr("OS 플랫폼", "OS platform")}</label>
                  <div style={{ display: "flex", gap: "6px", marginTop: "4px" }}>
                    {["all", "android", "ios"].map((p) => {
                      const enabled = p === "all" || filterOptions.platforms.has(p);
                      return (
                        <button
                          key={p}
                          className={`ab-pill ${platformFilter === p ? "active" : ""}`}
                          disabled={!enabled}
                          style={{ opacity: enabled ? 1 : 0.4 }}
                          onClick={() => enabled && setPlatformFilter(p)}
                        >{p === "all" ? tr("전체", "All") : p === "android" ? "Android" : "iOS"}</button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                className="btn primary"
                disabled={!objective}
                style={{ opacity: objective ? 1 : 0.4, cursor: objective ? "pointer" : "not-allowed" }}
                onClick={applyFilters}
              >
                {objective ? tr("✓ 적용 (검증 진행)", "✓ Apply (proceed to verification)") : tr("⚠ 최적화 목표를 먼저 선택하세요", "⚠ Select an optimization goal first")}
              </button>
            </div>
          </div>
        </section>
        </ToolPageShell>
      </div>
    );
  }

  // 고급 추세선 컨트롤 패널 (가중치·이상치 방법/강도·정규화·포인트 토글). Step 2/3 공유.
  const advancedPanel = (
    <div className="analysis-advanced-controls">
      <button className="btn secondary" aria-expanded={advancedOpen} onClick={() => setAdvancedOpen((v) => !v)}>
        {advancedOpen ? tr("상세 설정 닫기", "Close advanced settings") : tr("상세 설정 (가중치·이상치·정규화·표시)", "Advanced settings (weighting · outliers · normalization · display)")}
      </button>
      {advancedOpen && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginTop: "10px", fontSize: "var(--fs-xs)" }}>
          <div>
            <span className="ab-pillgroup-label" title={tr("채널의 Cost↔CPR 관계를 어떤 곡선으로 적합할지. Auto는 R² 최고 모델 자동 선택.", "Which curve to fit for the channel's Cost↔CPR relationship. Auto picks the model with the best R².")}>{tr("추세선 모델", "Trendline model")}</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              {[["auto", "Auto"], ["linear", "Linear"], ["log", "Log"], ["poly2", "Poly2"], ["power", "Power"]].map(([v, l]) => (
                <button key={v} className={`ab-pill ${trendType === v ? "active" : ""}`} onClick={() => setTrendType(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="ab-pillgroup-label" title={tr("추세선 적합 시 최근 데이터에 더 큰 비중. 시장이 최근 바뀌었다면 선형/지수.", "Weight recent data more heavily when fitting the trendline. Use linear/exponential if the market has shifted recently.")}>{tr("최근 가중치", "Recency weighting")}</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              {[["none", tr("없음", "None")], ["linear", tr("선형", "Linear")], ["exponential", tr("지수(30일)", "Exponential (30d)")]].map(([v, l]) => (
                <button key={v} className={`ab-pill ${weightMode === v ? "active" : ""}`} onClick={() => setWeightMode(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="ab-pillgroup-label" title={tr("비정상적으로 튀는 (Cost,CPR) 포인트를 추세선 계산에서 제외.", "Exclude abnormal (Cost, CPR) points from the trendline calculation.")}>{tr("이상치 제거", "Outlier removal")}</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              {[["none", tr("없음", "None")], ["iqr", "IQR"], ["modz", "Modified Z"]].map(([v, l]) => (
                <button key={v} className={`ab-pill ${outlierMethod === v ? "active" : ""}`} onClick={() => setOutlierMethod(v)}>{l}</button>
              ))}
            </div>
          </div>
          {outlierMethod !== "none" && (
            <div>
              <span className="ab-pillgroup-label" title={tr("이상치 제거 기준 엄격도. 강할수록 더 많이 제거.", "How strict the outlier removal threshold is. Stronger removes more points.")}>{tr("강도", "Strength")}</span>
              <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
                {[["standard", tr("표준", "Standard")], ["strong", tr("강함", "Strong")], ["very_strong", tr("매우 강함", "Very strong")]].map(([v, l]) => (
                  <button key={v} className={`ab-pill ${outlierStrength === v ? "active" : ""}`} onClick={() => setOutlierStrength(v)}>{l}</button>
                ))}
              </div>
            </div>
          )}
          <div>
            <span className="ab-pillgroup-label" title={tr("차트 표시 축 스케일만 변경(추세선 계산엔 영향 없음).", "Only changes the chart's display axis scale (does not affect the trendline calculation).")}>{tr("정규화 (표시)", "Normalization (display)")}</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              {[["raw", tr("절대값", "Raw")], ["log", tr("로그", "Log")], ["minmax", "0~1"], ["robust", "Robust z"]].map(([v, l]) => (
                <button key={v} className={`ab-pill ${normalizeMode === v ? "active" : ""}`} onClick={() => setNormalizeMode(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <span className="ab-pillgroup-label" title={tr("차트에 원본 데이터 점을 같이 표시할지 추세선만 볼지.", "Whether to show the raw data points on the chart, or the trendline only.")}>{tr("표시", "Display")}</span>
            <div style={{ display: "flex", gap: "4px", marginTop: "4px" }}>
              <button className={`ab-pill ${!hidePoints ? "active" : ""}`} onClick={() => setHidePoints(false)}>{tr("점 + 추세선", "Points + trendline")}</button>
              <button className={`ab-pill ${hidePoints ? "active" : ""}`} onClick={() => setHidePoints(true)}>{tr("추세선만", "Trendline only")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // --- Step 2: 추세선 검증 (Trendline Verification) — index.html renderAllocVerificationStep 이식.
  // 좌측 사이드바(단위 목록) + 우측 산점도/추세선 + 단위별 모델 선택 + 상세 설정 + 검증 요약 + 일괄/개별 승인.
  if (step === 2) {
    const outOpts = getOutlierOpts(outlierMethod, outlierStrength);
    // 단위별 상태 판정 — index.html bindAllocVerificationHandlers의 problemReason 이식.
    // 데이터 부족(<3) → 낮은 R²(<0.2) → Poly2 꼭짓점(Vertex)이 관측 구간 내부(±10%)에 있으면 주의.
    const verifyRows = verifyGroups.map((ch) => {
      const pts = byChannel.get(ch) || [];
      const selectedFit = modelsMap.get(ch);
      const kept = selectedFit?.kept || [];
      const removed = ALLOC_MATH.removeOutliers(pts, outlierMethod, outOpts).removed;
      const ov = groupModels[ch];
      const model = ov ? fitChannel(pts, { ...adv, trendType: ov })?.model : modelsMap.get(ch)?.model;
      const isVerified = groupVerification[ch] === "verified";
      let problemReason = null;
      if (kept.length < 3) {
        problemReason = tr("데이터 부족", "Insufficient data");
      } else if (model) {
        const shape = ALLOC_MATH.detectPoly2Shape(model);
        if (shape && shape.shape === "bell") {
          const xs = kept.map((p) => p.x);
          const xMin = Math.min(...xs);
          const xMax = Math.max(...xs);
          const range = xMax - xMin;
          if (shape.vertex >= xMin + 0.1 * range && shape.vertex <= xMax - 0.1 * range) problemReason = tr("꼭짓점(Vertex) 주의", "Vertex caution");
        } else if (model.r2 != null && model.r2 < 0.2) {
          problemReason = tr("낮은 적합도 (R² < 0.2)", "Low fit (R² < 0.2)");
        }
      } else {
        problemReason = tr("적합 실패", "Fit failed");
      }
      const isHealthy = !problemReason;
      return {
        ch,
        n: pts.length,
        kept: kept.length,
        removed: removed.length,
        model,
        modelLabel: ov ? TREND_TYPE_LABEL[ov] || ov : model ? model.type : "—",
        r2: model?.r2 ?? null,
        problemReason,
        isHealthy,
        isVerified,
      };
    });
    const healthyGroups = verifyRows.filter((r) => r.isHealthy && !r.isVerified).map((r) => r.ch);
    const selectedRow = verifyRows.find((r) => r.ch === effectiveVerifyGroup) || null;

    const finishVerification = () => {
      applyBudgetDefault();
      setVerifiedSig(filterSig()); // 이 필터 조합으로 검증 완료 → 재적용 시 재검증 스킵(★1)
      goToStep(3);
    };

    return (
      <div className="tab-pane active allocation-workspace" id="tab-alloc">
        <ToolPageShell
          locale={locale}
          titleToolId="5-3"
          stickyHeader={false}
          title={tr("예산 배분 시뮬레이터", "Budget Allocation Simulator")}
          chips={
            <span className="chip">
              <span className="dot"></span>{csvData?.fileName || ""}
            </span>
          }
          summary={
            <p>
              {tr(
                "각 분석 단위의 산점도와 추세선을 확인하고, 가장 적합한 회귀 모델을 확정해 주세요. 이상치나 꼭짓점(Vertex) 문제가 있는 경우 수동 변경을 권장합니다.",
                "Review the scatter plot and trendline for each analysis unit and confirm the best-fitting regression model. If there are outlier or vertex issues, we recommend switching the model manually."
              )}
            </p>
          }
          toc={[{ id: "s-verify", title: tr("검증", "Verify") }]}
          stickyFilter={<AnalysisControlBar title={tr("표시 기준", "Display settings")} hint={tr("공유 CSV 도구에 적용", "Applies to shared CSV tools")}><BasisCurrencyToggleBar locale={locale} /></AnalysisControlBar>}
        >
        <section className="block" id="s-verify">
          <div className="section-head">
            <h2 className="section-title" tabIndex={-1}>{tr("데이터가 예산 변화에 반응했나?", "Did performance respond to budget changes?")}</h2>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                className="btn secondary"
                disabled={healthyGroups.length === 0}
                style={{ opacity: healthyGroups.length === 0 ? 0.5 : 1, cursor: healthyGroups.length === 0 ? "not-allowed" : "pointer" }}
                onClick={() => {
                  setGroupVerification((prev) => {
                    const next = { ...prev };
                    healthyGroups.forEach((g) => { next[g] = "verified"; });
                    return next;
                  });
                }}
              >
                {tr(`건강한 그룹 일괄 승인 (${healthyGroups.length}건)`, `Bulk-approve healthy groups (${healthyGroups.length})`)}
              </button>
              <button className="btn primary" onClick={finishVerification}>{tr("검증 완료 및 예산 배분 →", "Finish verification & allocate budget →")}</button>
            </div>
          </div>

          <div className="allocation-verification-grid">
            {/* 좌측: 분석 단위 목록 (클릭하면 우측 산점도 갱신) */}
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ background: "var(--bg-2)", padding: "10px 14px", borderBottom: "1px solid var(--border)", fontSize: "var(--fs-xs)", fontWeight: 600, color: "var(--text-secondary)" }}>
                {tr("분석 단위 목록", "Analysis units")} <span>({verifyRows.length})</span>
              </div>
              <div className="allocation-verification-list">
                {verifyRows.length === 0 ? (
                  <div style={{ padding: "16px", color: "var(--text-muted)", fontSize: "var(--fs-sm)" }}>
                    {tr(
                      "선택한 단위에서 유효한 데이터(비용>0 · 결과>0)를 찾지 못했습니다. 분석 조건에서 다른 단위를 선택하거나 지표 매핑을 확인하세요.",
                      "No valid data (cost > 0 · results > 0) was found for the selected unit. Choose another analysis unit or check the metric mapping."
                    )}
                  </div>
                ) : (
                  verifyRows.map((r) => {
                    const isSelected = r.ch === effectiveVerifyGroup;
                    return (
                      <button
                        type="button"
                        key={r.ch}
                        onClick={() => setVerifySelectedGroup(r.ch)}
                        aria-pressed={isSelected}
                        className="analysis-choice-card"
                        style={{
                          padding: "10px 14px",
                          borderBottom: "1px solid var(--border)",
                          borderLeft: isSelected ? "3px solid var(--primary, #adc6ff)" : "3px solid transparent",
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                          background: isSelected ? "rgba(122,162,247,0.12)" : "transparent",
                          fontWeight: isSelected ? 600 : 400,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <span
                            title={r.ch}
                            style={{ fontSize: "var(--fs-sm)", fontWeight: 600, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap", maxWidth: "180px", paddingRight: "8px" }}
                          >
                            {r.ch}
                          </span>
                          <span style={{ whiteSpace: "nowrap", fontSize: "var(--fs-xs)", fontWeight: r.isVerified ? 600 : 400, color: r.isVerified ? "var(--success)" : "var(--text-secondary)" }}>
                            {r.isVerified ? tr("✓ 확인됨", "✓ Confirmed") : tr("대기중", "Pending")}
                          </span>
                        </div>
                        <div>
                          {r.problemReason && (
                            <div style={{ color: "var(--danger)", fontSize: "var(--fs-xs)", fontWeight: 600, marginBottom: "2px" }}>⚠ {r.problemReason}</div>
                          )}
                          <div style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                            {tr("선택된 모델:", "Selected model:")} <strong>{r.modelLabel}</strong>{r.r2 != null ? ` · R² ${r.r2.toFixed(2)}` : ""} · n={r.n}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* 우측: 선택된 단위 상세 (산점도 + 모델 선택 + 상세 설정 + 검증 요약) */}
            <div className="card" style={{ padding: "16px" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", minHeight: "32px" }}>
                <h3 style={{ margin: 0, fontSize: "var(--fs-md)", fontWeight: 600 }}>{effectiveVerifyGroup || tr("그룹을 선택하세요", "Select a group")}</h3>
                {effectiveVerifyGroup && (
                  <div style={{ display: "flex", gap: "6px" }}>
                    <select
                      aria-label={tr("반응 곡선 모형", "Response curve model")}
                      value={groupModels[effectiveVerifyGroup] || "auto"}
                      onChange={(e) => {
                        const v = e.target.value;
                        setGroupModels((prev) => {
                          const next = { ...prev };
                          if (v === "auto") delete next[effectiveVerifyGroup];
                          else next[effectiveVerifyGroup] = v;
                          return next;
                        });
                      }}
                      style={{ padding: "4px 8px", borderRadius: "4px", border: "1px solid var(--border)", background: "var(--bg-1)", fontSize: "var(--fs-xs)" }}
                    >
                      <option value="auto">Auto (Best R²)</option>
                      <option value="linear">Linear</option>
                      <option value="log">Log</option>
                      <option value="poly2">Poly2</option>
                      <option value="power">Power</option>
                    </select>
                    <button
                      className="btn primary"
                      style={{ padding: "4px 12px", fontSize: "var(--fs-xs)" }}
                      onClick={() => setGroupVerification((prev) => ({ ...prev, [effectiveVerifyGroup]: "verified" }))}
                    >
                      {tr("확정", "Confirm")}
                    </button>
                  </div>
                )}
              </div>

              {advancedPanel}

              <FigureHead exportTitle={locale === "en" ? "Allocation efficiency check" : "예산 배분 효율 검증"} target={verifyChartRef} fileName="budget_efficiency_verify" locale={locale} />
              <div className="chart-canvas-wrap" style={{ height: "350px" }}>
                <canvas id="chart-alloc-scatter-verify" ref={verifyChartRef}></canvas>
              </div>

              {/* 추세 요약 — 단위별 R²/데이터 수/이상치 */}
              {selectedRow && (
                <div style={{ marginTop: "0.75rem", fontSize: "var(--fs-sm)", color: "var(--text-secondary)", background: "var(--bg-1)", padding: "10px 12px", borderRadius: "6px" }}>
                  <strong>{selectedRow.ch}</strong> — {tr("모델", "model")} <strong>{selectedRow.modelLabel}</strong>
                  {selectedRow.r2 != null ? <> · R² <strong className="tnum">{selectedRow.r2.toFixed(3)}</strong></> : null}
                  {" "}· {tr(`데이터 ${selectedRow.n}개${selectedRow.removed > 0 ? ` (이상치 ${selectedRow.removed}개 제외)` : ""}`, `${selectedRow.n} data points${selectedRow.removed > 0 ? ` (${selectedRow.removed} outliers excluded)` : ""}`)}
                  {selectedRow.problemReason ? (
                    <span style={{ color: "var(--danger)" }}> · ⚠ {selectedRow.problemReason}</span>
                  ) : (
                    <span style={{ color: "var(--success)" }}> · {tr("통과", "Passed")}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
            <button className="btn secondary" style={{ marginRight: "8px" }} onClick={() => setStep(1)}>{tr("뒤로", "Back")}</button>
            <button className="btn primary" onClick={finishVerification}>{tr("검증 완료 및 예산 배분 →", "Finish verification & allocate budget →")}</button>
          </div>
        </section>
        </ToolPageShell>
      </div>
    );
  }

  // --- Step 3: Simulation ---
  const items = allocation.items;
  const rankedChannels = ALLOC_MATH.sortChannelsByRecentCost(chartByChannel, recentDays);
  const chartSelectionCount = rankedChannels.filter(ch => !chartChannels || chartChannels.has(ch)).length;
  const toggleChartTargets = targets => setChartChannels(prev => {
    const next = new Set(prev || rankedChannels);
    const allSelected = targets.every(ch => next.has(ch));
    for (const ch of targets) { if (allSelected) next.delete(ch); else next.add(ch); }
    return next;
  });
  const { unitLabel, metricLabel, projected, resultsLabel } = allocationMetricText(effectiveMetric, locale);
  const marginalHint = isRoasMetric(effectiveMetric)
    ? tr("한계 ROAS는 배분액을 10% 더 쓸 때 추가 예상 매출을 추가 비용으로 나눈 비율이에요.", "Marginal ROAS is projected extra revenue divided by extra spend for a 10% increase over the plan.")
    : tr(`한계 ${metricLabel}는 배분액을 10% 더 쓸 때 예상되는 추가 ${unitLabel} 1건당 비용이에요.`, `Marginal ${metricLabel} is the projected cost per extra ${unitLabel} for a 10% increase over the plan.`);
  const roas = isRoasMetric(effectiveMetric);
  const totalCost = allocation.totalAllocated || 0;
  const totalResults = predictionComparison.next.results;
  const avgCpr = predictionComparison.next.cpr;
  const showTable = plannedDailyBudget > 0;

  // 결론 카드: 무엇을 얼마나 옮기고(행동) 그러면 효율이 어떻게 되는지(결과) 한 문장. 근거는 "자세히 보기".
  // 조기 반환 뒤라 훅을 쓰지 않는다 — 대상 수만큼 도는 가벼운 계산이다.
  const actionMoves = planner.ok ? allocationMoves(allocation.items, planner.units, { isRoas: roas, comparison: predictionComparison }) : [];
  const actionIssues = planner.ok ? allocationIssues({
    creatives: planner.creatives,
    toUnit: planner.toUnit,
    asOf: planner.asOf,
    horizonDays: planner.cfg.forecast.horizonDays,
    learningWarnings: allocation.learningWarnings,
    reviewHeldUnits,
    unallocated: allocation.unallocated,
    addDays: plannerAddDays,
  }) : [];
  const verdict = (() => {
    if (!summary || !items.length) return null;
    const S = { prev: predictionComparison.current, next: predictionComparison.next, prevAvgCPR: predictionComparison.current.cpr, nextAvgCPR: predictionComparison.next.cpr };
    const groups = moveGroups(actionMoves);
    // 결론은 한 줄 — 무엇을 얼마나 옮기는지와 그 결과(지표 변화율)만. 화면은 방향별로 줄을 나누고
    // 이름·금액 덩어리 안에서는 끊지 않는다(allocationHeadline). 수치 근거는 아래 표가 말한다.
    const change = predictionComparison.change;
    const { tone, lines, text } = allocationHeadline({
      groups,
      change,
      allFixed: fixedDaily != null,
      isRoas: roas,
      metricLabel,
      money: (value) => fmtCurrencyCompact(Math.round(value), { currency, locale }),
      locale,
    });
    return { tone, text, lines, change, S };
  })();
  const fmtActionResult = roas ? (value) => fmtCurrency(value, currency) : (value) => formatNumberK(value);
  const fmtActionMoney = (value) => fmtCurrencyCompact(value, { currency, locale });
  const periodCosts = [summary?.prev.cost, plannedDailyBudget]
    .map(value => value == null ? null : value * budgetPeriodDays(planBudgetPeriod));
  const reportCosts = periodCosts.map(value => fmtCurrency(value, currency));
  const actionPoints = allocationActionPoints({ moves: actionMoves, issues: actionIssues, locale, metricLabel, resultLabel: unitLabel, fmtMoney: fmtActionMoney, fmtResult: fmtActionResult });

  const activeAllocationView = allocationView === "share" && hiddenBlocks.includes("s-bar") ? "changes" : allocationView;
  const activeCurveView = hiddenBlocks.includes(curveView === "efficiency" ? "s-scatter" : "s-response")
    ? (hiddenBlocks.includes("s-scatter") ? "response" : "efficiency") : curveView;
  // 실행안이 없을 때 배분안의 세 보기(변경 요약·전체 배분표·비중)가 같은 문장으로 비어 있는 이유를 말한다.
  const comparisonHeld = hasFundedPlan && verdict?.lines[0]?.kind === "hold";
  const canStorePlan = hasFundedPlan && !comparisonHeld;
  const comparisonNote = fixedDaily != null
    ? tr("모든 대상의 배분액이 고정되어 두 안의 성과를 비교할 수 없습니다. 분석 기간을 늘려 지출과 성과가 달라진 날짜를 포함하세요.",
      "All allocations are fixed. The two plans cannot be compared. Extend the analysis period to include days with different spend and outcomes.")
    : tr("같은 모형으로 두 안의 성과를 추정할 수 없습니다. 분석 기간과 대상별 관측 자료를 확인하세요.",
      "The model cannot estimate both plans. Check the analysis period and the observations for each target.");
  const noPlanNote = <p>{comparisonHeld ? comparisonNote : tr("현재 입력으로 실행 가능한 배분안이 없습니다. 예산 범위와 확인 항목을 검토하세요.", "No actionable allocation is available for these inputs. Review the budget range and checks.")}</p>;
  const resultWorkspace = <AllocationResultWorkspace value={resultView} onChange={setResultView} locale={locale} panels={{
    allocation: <>
      <PillGroup className="allocation-result-subview" ariaLabel={tr("배분안 표시", "Allocation display")} value={activeAllocationView} onChange={setAllocationView} options={[
        { value: "table", label: tr("전체 배분표", "Full table") },
        { value: "changes", label: tr("변경 요약", "Changes") },
        { value: "share", label: tr("비중", "Share"), disabled: hiddenBlocks.includes("s-bar") },
      ]} />
      <div hidden={activeAllocationView !== "changes"}>
        {hasFundedPlan ? <ToolCoreFigure embedded
            figure={budgetShiftFigure({
              metric: effectiveMetric,
              baseline: "modeled",
              unitField,
              rows: allocation.items.map((item) => ({ entity: item.channel, current: item.current, budget: item.cost, currentOutcomes: predictionComparison.byChannel.get(item.channel)?.current.results ?? null, expectedOutcomes: predictionComparison.byChannel.get(item.channel)?.next.results ?? null })),
              locale,
            })}
            locale={locale}
            currency={currency}
            downloadName="budget_shift"
          /> : noPlanNote}
      </div>
      <div hidden={activeAllocationView !== "table"}>
      {!showTable && noPlanNote}
      {showTable && (() => {
        // 결론과 같은 현재안 모형값. 관측 성과는 별도 라벨로 보존한다.
        const prevByCh = {};
        let prevTotalDaily = 0;
        items.forEach((it) => {
          const h = historyByCh[it.channel];
          const daily = h?.totalCost ?? 0;
          const modeled = predictionComparison.byChannel.get(it.channel)?.current;
          prevByCh[it.channel] = { daily, resDaily: modeled?.results ?? null, cpr: modeled?.cpr ?? null, observedResults: h?.totalResults ?? null, observedCpr: h?.avgCPR ?? null };
          prevTotalDaily += daily;
        });

        // ★3 롤업 — 유닛 키("국가 · 채널 · [캠페인] · OS")를 prefix로 그룹핑.
        // 분배는 finest 그대로, 여기선 표시용 합산 + 레이트 Σcost/Σresults 재계산(§8 함정).
        const rollupLevels = unitField === "campaign_name"
          ? [["detail", tr("상세", "Detail")], ["country_channel", tr("국가×채널", "Country×channel")], ["country", tr("국가", "Country")], ["all", tr("전체", "All")]]
          : unitField === "channel"
            ? [["detail", tr("상세", "Detail")], ["country", tr("국가", "Country")], ["all", tr("전체", "All")]]
            : [["detail", tr("상세", "Detail")], ["all", tr("전체", "All")]];
        const rollupKeyOf = (chKey) => {
          const parts = String(chKey).split(" · ");
          if (rollupLevel === "country") return parts[0] || chKey;
          if (rollupLevel === "country_channel") return parts.slice(0, 2).join(" · ") || chKey;
          if (rollupLevel === "all") return tr("전체", "All");
          return chKey;
        };
        const rollupRows = (() => {
          if (rollupLevel === "detail") return null;
          const m = new Map();
          items.forEach((it) => {
            const k = rollupKeyOf(it.channel);
            if (!m.has(k)) m.set(k, { channel: k, cost: 0, results: 0, prevDaily: 0, prevRes: 0, observedRes: 0 });
            const g = m.get(k);
            g.cost += it.cost;
            const nextResults = predictionComparison.byChannel.get(it.channel)?.next.results;
            g.results = g.results != null && nextResults != null ? g.results + nextResults : null;
            const p = prevByCh[it.channel] || { daily: 0, resDaily: 0 };
            g.prevDaily += p.daily;
            g.prevRes = g.prevRes != null && p.resDaily != null ? g.prevRes + p.resDaily : null;
            g.observedRes = g.observedRes != null && p.observedResults != null ? g.observedRes + p.observedResults : null;
          });
          const arr = [...m.values()];
          arr.forEach((g) => {
            g.cpr = g.results > 0 ? g.cost / g.results : null;       // Σcost/Σresults 재계산
            g.prevCpr = g.prevRes > 0 ? g.prevDaily / g.prevRes : null;
            g.weight = totalCost > 0 ? g.cost / totalCost : 0;
            g.prevShare = prevTotalDaily > 0 ? (g.prevDaily / prevTotalDaily) * 100 : 0;
          });
          return arr.sort((a, b) => b.cost - a.cost);
        })();

        return (
        <section className="block" id="s-table">
          <div className="section-head">
            <h2 className="section-title">{tr(`어떤 ${efficiencyUnitLabel(unitField, "ko")}${objectParticle(efficiencyUnitLabel(unitField, "ko"))} 조정할까?`, `Which ${efficiencyUnitLabel(unitField, "en")}s should change?`)}</h2>
            {rollupLevels.length > 1 && (
              <PillGroup
                style={{ margin: 0 }}
                label={tr("묶어 보기", "Group view")}
                labelTitle={tr("분배는 항상 최소 단위에서 계산되고, 여기 뷰만 합쳐서 봅니다(효율은 합계 기준 재계산).", "Allocation is always calculated at the finest unit — this view just merges it for display (efficiency is recalculated from the totals).")}
                value={rollupLevel}
                onChange={setRollupLevel}
                options={rollupLevels.map(([k, l]) => ({ value: k, label: l }))}
              />
            )}
          </div>
          <p style={{ color: "var(--text-secondary)", fontSize: "var(--fs-sm)", margin: "0 0 0.5rem" }}>
            {rollupLevel === "detail"
              ? tr(
                  <>현재안과 변경안은 같은 모형의 예상치입니다. 적합도는 과거 자료에 곡선이 맞는 정도입니다. 최근 지출이 관측 범위 안에 있는지는 별도로 확인하세요.</>,
                  <>Both plans use the same model. Curve fit describes how well the model fits past data. Check recent spend against the observed range separately.</>
                )
              : tr(
                  <>최소 단위 분배 결과를 <strong>{rollupLevels.find(([k]) => k === rollupLevel)?.[1]}</strong> 기준으로 합칩니다. 현재안과 변경안은 같은 모형 비교이며, 효율은 합계에서 재계산합니다. 관측값은 별도 표시합니다.</>,
                  <>This groups allocations by <strong>{rollupLevels.find(([k]) => k === rollupLevel)?.[1]}</strong>. Both plans use the same models. Efficiency is recalculated from totals. Observations are labeled separately.</>
                )}
          </p>
          {rollupLevel === "detail" && <p className="text-muted" style={{ fontSize: "var(--fs-sm)", marginBottom: "0.75rem" }}>{marginalHint}</p>}
          <button type="button" className="btn secondary" style={{ marginBottom: "0.75rem" }}
            onClick={adjustPlan}>{tr("예산·목표 조정", "Adjust budget or target")}</button>
          {rollupLevel !== "detail" && rollupRows ? (
            <div className="table-wrap" tabIndex={0} role="region" aria-label={tr("집계 배분표", "Grouped allocations")}>
              <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                <thead>
                  <tr>
                    <th style={{ minWidth: "150px" }}>{rollupLevels.find(([k]) => k === rollupLevel)?.[1]}</th>
                    <th style={{ textAlign: "right" }}>{tr("배분 비용", "Allocated cost")}</th>
                    <th style={{ textAlign: "right" }}>{projected}</th>
                    <th style={{ textAlign: "right" }}>{tr(`예상 ${metricLabel}`, `Projected ${metricLabel}`)}</th>
                    <th style={{ textAlign: "right" }}>{tr("비중", "Share")}</th>
                  </tr>
                </thead>
                <tbody>
                  {rollupRows.map((g) => (
                    <tr key={g.channel}>
                      <td>{g.channel}</td>
                      <td className="tnum" style={{ textAlign: "right" }}>{fmtCurrency(Math.round(g.cost), currency)}<small className="alloc-prev">{g.prevDaily > 0 ? `${tr("이전", "Prior")} ${fmtCurrency(Math.round(g.prevDaily), currency)}` : ""}</small></td>
                      <td className="tnum" style={{ textAlign: "right" }}>{g.results > 0 ? fmtActionResult(g.results) : "—"}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {g.prevRes != null ? fmtActionResult(g.prevRes) : tr("추정 불가", "Unavailable")}</small><small className="alloc-prev">{tr("관측", "Observed")} {g.observedRes != null ? fmtActionResult(g.observedRes) : "—"}</small></td>
                      <td className="tnum" style={{ textAlign: "right" }}>{g.cpr != null ? fmtCostMetric(g.cpr, effectiveMetric, currency) : "—"}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {g.prevCpr != null ? fmtCostMetric(g.prevCpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}</small><small className="alloc-prev">{tr("관측", "Observed")} {g.observedRes > 0 ? fmtCostMetric(g.prevDaily / g.observedRes, effectiveMetric, currency) : "—"}</small></td>
                      <td className="tnum" style={{ textAlign: "right" }}><strong>{(g.weight * 100).toFixed(1)}%</strong><small className="alloc-prev">{g.prevShare > 0 ? `${tr("이전", "Prior")} ${g.prevShare.toFixed(1)}%` : ""}</small></td>
                    </tr>
                  ))}
                  <tr style={{ background: "var(--bg-2)", fontWeight: "600", borderTop: "2px solid var(--border)" }}>
                    <td style={{ textAlign: "right", paddingRight: "16px" }}>{tr("합계", "Total")}</td>
                    <td className="tnum" style={{ textAlign: "right" }}>{fmtCurrency(totalCost, currency)}<small className="alloc-prev">{prevTotalDaily > 0 ? `${tr("이전", "Prior")} ${fmtCurrency(Math.round(prevTotalDaily), currency)}` : ""}</small></td>
                    <td className="tnum" style={{ textAlign: "right" }}>{totalResults != null ? fmtActionResult(totalResults) : tr("추정 불가", "Unavailable")}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {predictionComparison.current.results != null ? fmtActionResult(predictionComparison.current.results) : tr("추정 불가", "Unavailable")}</small><small className="alloc-prev">{tr("관측", "Observed")} {fmtActionResult(summary?.prev.results)}</small></td>
                    <td className="tnum" style={{ textAlign: "right" }}>{avgCpr != null ? fmtCostMetric(avgCpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {predictionComparison.current.cpr != null ? fmtCostMetric(predictionComparison.current.cpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}</small></td>
                    <td className="tnum" style={{ textAlign: "right" }}>100.0%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
          <div className="table-wrap" tabIndex={0} role="region" aria-label={tr("상세 배분표", "Detailed allocations")}>
            <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
              <thead>
                <tr>
                  <th style={{ minWidth: "150px" }}>{tr(`${efficiencyUnitLabel(unitField, "ko")} · 곡선 적합도`, "Target · Curve fit")}</th>
                  <th style={{ textAlign: "right" }}>{tr("배분 비용", "Allocated cost")}</th>
                  <th style={{ textAlign: "right" }}>{projected}</th>
                  <th style={{ textAlign: "right" }}>{tr(`예상 ${metricLabel}`, `Projected ${metricLabel}`)}</th>
                  <th style={{ minWidth: "96px", textAlign: "right" }} title={marginalHint}>{tr(`한계 ${metricLabel}`, `Marginal ${metricLabel}`)}</th>
                  <th style={{ textAlign: "right" }}>{tr("비중", "Share")}</th>
                </tr>
              </thead>
              <tbody>
                {!(plannedDailyBudget > 0) ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: "center", color: "var(--text-muted)", padding: "16px" }}>
                      {tr("전역 예산 또는 효율 목표를 정하면 채널별 분배 결과가 계산됩니다.", "Set a global budget or efficiency target to calculate the channel allocation.")}
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: "center", color: "var(--text-muted)", padding: "16px" }}>
                      {tr("배분 가능한 채널이 없습니다. 검증 단계에서 추세선 적합에 성공한 채널이 있는지 확인하세요.", "No channels are available for allocation. Check whether any channels have a successful trendline fit in the verification step.")}
                    </td>
                  </tr>
                ) : (
                  <>
                    {items.map((it, i) => {
                      const isZero = it.cost === 0;
                      const prev = prevByCh[it.channel] || { daily: 0, resDaily: 0, cpr: null };
                      const prevShare = prevTotalDaily > 0 ? (prev.daily / prevTotalDaily) * 100 : 0;
                      const next = predictionComparison.byChannel.get(it.channel)?.next;
                      const wrap = modelsMap.get(it.channel);
                      const mCpr = allocMarginalCpr(wrap, it.cost);
                      const conf = allocConfidence(wrap);
                      return (
                        <tr key={it.channel} data-budget-row={it.channel} tabIndex={-1} className={isZero ? "alloc-row-zero" : ""}>
                          <td>
                            <div className="alloc-ch-name" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                              <span className="sw" style={{ display: "inline-block", width: "10px", height: "10px", borderRadius: "2px", background: CHART_THEME.series[i % CHART_THEME.series.length] }}></span>
                              {it.channel}
                              {conf && (
                                <span
                                  title={tr(`적합 신뢰도 ${conf.ko} · R²=${(conf.r2 || 0).toFixed(2)} · 점 ${conf.n}개 (적합 품질·데이터 기반, 확률 아님)`, `Fit confidence ${conf.en} · R²=${(conf.r2 || 0).toFixed(2)} · ${conf.n} pts (fit quality/data, not probability)`)}
                                  style={{ fontSize: "var(--fs-xs)", lineHeight: 1.5, whiteSpace: "nowrap", color: conf.level === "high" ? "var(--success)" : conf.level === "low" ? "var(--danger)" : "var(--text-muted)" }}
                                >{tr(conf.ko, conf.en)}</span>
                              )}
                            </div>
                          </td>
                          <td className="tnum" style={{ textAlign: "right" }}><strong>{fmtCurrency(it.cost, currency)}</strong><small className="alloc-prev">{prev.daily > 0 ? `${tr("이전", "Prior")} ${fmtCurrency(prev.daily, currency)}` : ""}</small></td>
                          <td className="tnum" style={{ textAlign: "right" }}>
                            {next?.results != null ? fmtActionResult(next.results) : tr("추정 불가", "Unavailable")}
                            <small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {prev.resDaily != null ? fmtActionResult(prev.resDaily) : tr("추정 불가", "Unavailable")}</small>
                            <small className="alloc-prev">{tr("관측", "Observed")} {prev.observedResults != null ? fmtActionResult(prev.observedResults) : "—"}</small>
                          </td>
                          <td className="tnum" style={{ textAlign: "right" }}>
                            {next?.cpr != null ? fmtCostMetric(next.cpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}
                            <small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {prev.cpr != null ? fmtCostMetric(prev.cpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}</small>
                            <small className="alloc-prev">{tr("관측", "Observed")} {prev.observedCpr != null ? fmtCostMetric(prev.observedCpr, effectiveMetric, currency) : "—"}</small>
                          </td>
                          <td className="tnum" style={{ textAlign: "right" }}>
                            {isZero || mCpr == null ? <span style={{ color: "var(--text-muted)" }}>—</span> : !isFinite(mCpr) ? <span style={{ color: "var(--text-muted)" }} title={tr("한계효용 ≤ 0 — 더 투입해도 효율↑ 없음", "marginal utility ≤ 0 — no gain from more spend")}>{roas ? "—" : "∞"}</span> : fmtCostMetric(mCpr, effectiveMetric, currency)}
                          </td>
                          <td className="tnum" style={{ textAlign: "right" }}><strong>{(it.weight * 100).toFixed(1)}%</strong><small className="alloc-prev">{prevShare > 0 ? `${tr("이전", "Prior")} ${prevShare.toFixed(1)}%` : ""}</small></td>
                        </tr>
                      );
                    })}
                    <tr style={{ background: "var(--bg-2)", fontWeight: "600", borderTop: "2px solid var(--border)" }}>
                      <td style={{ textAlign: "right", paddingRight: "16px" }}>{tr("합계", "Total")}</td>
                      <td className="tnum" style={{ textAlign: "right" }}>{fmtCurrency(totalCost, currency)}<small className="alloc-prev">{prevTotalDaily > 0 ? `${tr("이전", "Prior")} ${fmtCurrency(prevTotalDaily, currency)}` : ""}</small></td>
                      <td className="tnum" style={{ textAlign: "right" }}>{totalResults != null ? fmtActionResult(totalResults) : tr("추정 불가", "Unavailable")}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {predictionComparison.current.results != null ? fmtActionResult(predictionComparison.current.results) : tr("추정 불가", "Unavailable")}</small><small className="alloc-prev">{tr("관측", "Observed")} {fmtActionResult(summary?.prev.results)}</small></td>
                      <td className="tnum" style={{ textAlign: "right" }}>{avgCpr != null ? fmtCostMetric(avgCpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}<small className="alloc-prev">{tr("현재안(모형)", "Current (modeled)")} {predictionComparison.current.cpr != null ? fmtCostMetric(predictionComparison.current.cpr, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}</small></td>
                      <td></td>
                      <td className="tnum" style={{ textAlign: "right" }}>100.0%</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
          )}
          {allocation.unallocated > 0 && (
            <p style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", marginTop: "8px" }}>
              · {tr(
                `미배분 ${fmtCurrency(allocation.unallocated, currency)} (채널별 관측 최대 지출 상한 또는 한계효용 때문에 자동 집행하지 않음)`,
                `${fmtCurrency(allocation.unallocated, currency)} unallocated (not spent beyond a channel's observed-spend ceiling or where marginal utility is no longer positive)`
              )}
            </p>
          )}
        </section>
        );
      })()}

      </div>
      <div hidden={activeAllocationView !== "share"}>
      {!hasFundedPlan && noPlanNote}
      {hasFundedPlan && <>
          <AllocationDistribution hidden={hiddenBlocks.includes("s-bar")} locale={locale} scopeLabel={lowerScopeLabel} controls={<AllocationChartCountries countries={lowerCountryGroups.map(([country]) => country)} selected={lowerChartCountries} onChange={setLowerChartCountries} locale={locale} />} rows={(() => {
            const channelsByEntity = new Map();
            for (const row of rows) {
              const key = getRowGroupKey(row, unitField);
              if (!channelsByEntity.has(key)) channelsByEntity.set(key, new Set());
              if (row.channel) channelsByEntity.get(key).add(String(row.channel).trim());
            }
            return visibleAllocationItems.map(item => {
              const names = channelsByEntity.get(item.channel);
              return { entity: item.channel, group: names?.size === 1 ? [...names][0] : item.channel, current: historyByCh[item.channel]?.totalCost ?? 0, next: item.cost };
            });
          })()} />
      </>}

      </div>
      {/* 배분안 보기(요약·표·비중)와 무관하게 같은 배분의 기간 예측이 결론 쪽에 붙는다. */}
      {canStorePlan && <PlannerForecast
        forecast={planForecast}
        backtest={planner.ok ? planner.backtest : null}
        locale={locale}
        resultLabel={unitLabel}
        metricLabel={metricLabel}
        resultIsMoney={roas}
        fmtMoney={(value) => fmtCurrency(value, currency)}
        fmtCount={(value) => formatNumberK(value)}
        fmtUnitCost={(value) => fmtCostMetric(value, effectiveMetric, currency)}
      />}
    </>,
    comparison: <>
      {plannedDailyBudget > 0 && (
        <section className="block" id="s-strategies" aria-labelledby="allocation-strategies-title">
          <h2 id="allocation-strategies-title">{tr("같은 예산의 두 실행안", "Two strategies at the same budget")}</h2>
          <p>{tr("기존 유지안은 현재 지출을 출발점으로 예산 증감분만 효율 좋은 곳에 더하거나 뺍니다. 다른 안은 선택한 실행 방식으로 전체를 다시 나눕니다. 두 안 모두 같은 곡선·관측 상한·저신뢰 유지 조건을 씁니다.", "The keep-current plan starts from current spend and only adds or removes the budget delta where it is most efficient. The other plan re-splits the whole budget with the selected execution pace. Both use the same curves, observed ceilings and low-confidence holds.")}</p>
          <DataTable ariaLabel={tr("예산 실행안 비교", "Budget strategy comparison")} rows={strategyRows} columns={[
            { key: "name", label: tr("실행안", "Strategy") },
            { key: "cost", label: tr("일 비용", "Daily cost"), align: "right", fmt: value => fmtCurrency(value, currency) },
            { key: "results", label: tr("예상 성과", "Expected outcomes"), align: "right", fmt: value => formatNumberK(value) },
            { key: "cpr", label: metricLabel, align: "right", fmt: value => fmtCostMetric(value, effectiveMetric, currency) },
            { key: "unallocated", label: tr("미배분", "Unallocated"), align: "right", fmt: value => fmtCurrency(value, currency) },
            { key: "state", label: tr("확인 상태", "Status") },
          ]} />
        </section>
      )}

      {/* §5 What-if 시나리오 */}
      <section className="block" id="s-scenario" hidden={hiddenBlocks.includes("s-scenario")}>
          <h2 className="section-title">{tr("예산을 바꾸면 결과가 어떻게 달라지나?", "How would results change at another budget?")}</h2>
        <AllocationChartCountries countries={lowerCountryGroups.map(([country]) => country)} selected={lowerChartCountries} onChange={setLowerChartCountries} locale={locale} />
          {!lowerChartEntities.size ? <p className="allocation-chart-empty">{tr("표시할 국가를 선택하세요.", "Select a country to display.")}</p> : !(plannedDailyBudget > 0) || scenarios.length === 0 ? (
            <p className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: "12px" }}>
              {tr("전역 입력을 정하면 해당 계획 예산의 0.5×~2× 구간을 같은 알고리즘으로 비교합니다.", "Set a global input to compare the 0.5×–2× range around that planned budget with the same algorithm.")}
            </p>
          ) : (
            <div className="alloc-card">
              <p className="allocation-chart-scope">{tr(`${lowerScopeLabel}의 예상 결과입니다. 예산 배수는 전체 계획 기준이며, 아래 금액은 선택 국가에 실제 배분된 일예산입니다.`, `Projected results for ${lowerScopeLabel}. Multipliers apply to the full plan; daily spend below is the amount allocated to the selected countries.`)}</p>
              <FigureHead exportTitle={locale === "en" ? "Budget scenario comparison" : "예산 시나리오 비교"} target={scenarioChartRef} fileName="budget_scenarios" locale={locale} />
              <div className="chart-container" style={{ height: "280px" }}>
                <canvas id="alloc-scenario-chart" ref={scenarioChartRef}></canvas>
              </div>
              <div className="table-wrap" style={{ marginTop: "12px" }}>
                <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                  <thead>
                    <tr>
                      <th>{tr("시나리오", "Scenario")}</th>
                      <th style={{ textAlign: "right" }}>{tr("선택 국가 배분액(일)", "Selected spend (daily)")}</th>
                      <th style={{ textAlign: "right" }}>{projected}</th>
                      <th style={{ textAlign: "right" }}>{tr(`예상 평균 ${metricLabel}`, `Projected avg. ${metricLabel}`)}</th>
                      <th style={{ textAlign: "right" }}>Δ{unitLabel} {tr("vs 기준안", "vs base plan")}</th>
                      <th style={{ textAlign: "right" }}>ΔCost</th>
                      <th style={{ textAlign: "right" }}>{tr(`증분 ${roas ? "ROAS" : metricLabel}`, `Incremental ${roas ? "ROAS" : metricLabel}`)}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const base = scenarios.find((s) => s.m === 1.0);
                      return scenarios.map((s) => {
                        const dResults = base ? s.totResults - base.totResults : 0;
                        const dCost = base ? s.totCost - base.totCost : 0;
                        const marginal = dCost !== 0 ? dResults / dCost : null;
                        const isBase = s.m === 1.0;
                        return (
                          <tr key={s.m} style={{ background: isBase ? "rgba(173,198,255,0.10)" : "transparent" }}>
                            <td className="tnum">{s.m}× {isBase && <span style={{ color: "var(--primary, #adc6ff)", fontSize: "var(--fs-xs)" }}>{tr("기준안", "base plan")}</span>}</td>
                            <td className="tnum" style={{ textAlign: "right" }}>{fmtCurrency(s.totCost, currency)}</td>
                            <td className="tnum" style={{ textAlign: "right" }}><strong>{formatProjectedResult(s.totResults, effectiveMetric, currency, resultsLabel)}</strong></td>
                            <td className="tnum" style={{ textAlign: "right" }}>{fmtCostMetric(s.avgCpr, effectiveMetric, currency)}</td>
                            <td className="tnum" style={{ textAlign: "right" }}>{isBase ? "—" : (dResults >= 0 ? "+" : "") + fmtActionResult(dResults)}</td>
                            <td className="tnum" style={{ textAlign: "right" }}>{isBase ? "—" : (dCost >= 0 ? "+" : "") + fmtCurrency(dCost, currency)}</td>
                            <td className="tnum" style={{ textAlign: "right" }}>{isBase || marginal == null ? "—" : roas ? marginal.toFixed(2) + "×" : fmtCurrency(1 / marginal, currency, { metric: true })}</td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: "6px" }}>
                {tr(
                  <>증분 {roas ? "ROAS" : metricLabel} = 기준안 대비 <strong>{roas ? "매출 변화 ÷ 비용 변화" : `${unitLabel} 1건 변화당 비용 변화`}</strong>입니다. 관측 비용·성과 관계에 따른 예측이며 실제 증분 효과를 뜻하지 않습니다.</>,
                  <>Incremental {roas ? "ROAS" : metricLabel} = <strong>{roas ? "revenue change ÷ spend change" : `spend change per additional ${unitLabel}`}</strong> vs. the base plan. This is a prediction from observed spend and outcomes, not a causal incremental effect.</>
                )}
              </p>
            </div>
          )}
        </section>

    </>,
    curves: <>
      <PillGroup className="allocation-result-subview" ariaLabel={tr("곡선 표시", "Curve display")} value={activeCurveView} onChange={setCurveView} options={[
        { value: "efficiency", label: tr("효율·관측점", "Efficiency & observations"), disabled: hiddenBlocks.includes("s-scatter") },
        { value: "response", label: tr("지출·성과", "Spend & outcomes"), disabled: hiddenBlocks.includes("s-response") },
      ]} />
      <div hidden={activeCurveView !== "efficiency"}>
      {/* 효율·추세선: 배분안 다음에 국가·채널 관측 분포를 바로 비교한다. */}
      <section data-information-section=""
        className="block alloc-fold"
        id="s-scatter"
        hidden={hiddenBlocks.includes("s-scatter")}
      >
        <header data-information-heading="" className="section-title alloc-fold-summary" style={{ }}>
          {tr("효율 및 추세선 분석 (단위 곡선)", "Efficiency & trendline analysis (unit curve)")}
          <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", fontWeight: 400, marginLeft: "6px" }}>{tr("분석 기간의 관측점과 적합 곡선을 비교합니다.", "Compare observed points with fitted curves over the analysis period.")}</span>
        </header>
        <div className="alloc-card" style={{ marginTop: "12px" }}>
          <div className="prism-driver__mode" role="group" aria-label={tr("산점도 보기 단위", "Scatterplot grouping")}>
            {[["country_channel", tr("국가·채널별", "Country · channel")], ["allocation", tr("배분 단위별", "Allocation detail")]].map(([value, label]) => <button key={value} type="button" aria-pressed={chartUnit === value} className={chartUnit === value ? "active" : ""} onClick={() => { setChartUnit(value); setChartChannels(null); }}>{label}</button>)}
          </div>
          <p className="muted">{chartUnit === "country_channel" ? tr("같은 국가·채널의 OS별 비용과 성과를 관측 기간별로 합쳐 비교합니다. 점은 관측값, 선은 적합 곡선입니다.", "Spend and outcomes are combined per observation period across OS within each country and channel. Points show observations; lines show fitted curves.") : tr("예산 배분과 같은 단위로 관측값과 곡선을 비교합니다.", "Compare observations and curves at the allocation level.")}</p>
          {advancedPanel}
          {/* 차트 표시 대상 채널 필터 (예산 분배와 무관) */}
          {rankedChannels.length > 0 && (
            <div style={{ marginBottom: "0.75rem" }}>
              <strong style={{ fontSize: "var(--fs-sm)", color: "var(--text-1)" }}>{tr("차트 표시 대상 선택", "Select chart display targets")}</strong>
              <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", margin: "4px 0 8px" }}>{tr("아래에서 선택한 대상만 차트에 표시됩니다. (예산 분배와는 무관)", "Only the targets selected below are shown on the chart. (Unrelated to budget allocation)")}</p>
              <div className="allocation-chart-countries" role="group" aria-label={tr("차트 국가 선택", "Chart countries")}>
                {[[null, new Set(rankedChannels)], ...chartCountryGroups].map(([country, targets]) => {
                  const keys = [...targets];
                  const selected = keys.filter(ch => !chartChannels || chartChannels.has(ch)).length;
                  const pressed = selected === keys.length ? true : selected === 0 ? false : "mixed";
                  const label = country === null ? tr("전체", "All") : country || tr("국가 미지정", "Unspecified country");
                  return <button key={country === null ? "all" : `country:${country}`} type="button" aria-pressed={pressed} aria-label={label} onClick={() => toggleChartTargets(keys)}>
                    <span aria-hidden="true">{pressed === true ? "✓" : pressed === "mixed" ? "−" : "+"}</span>
                    <strong>{label}</strong><span className="tnum" aria-hidden="true">{selected}/{keys.length}</span>
                  </button>;
                })}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                {rankedChannels.map((ch) => {
                  const active = chartChannels ? chartChannels.has(ch) : rankedChannels.includes(ch);
                  return (
                    <button
                      key={ch}
                      className={`ab-pill ${active ? "active" : ""}`}
                      aria-pressed={active}
                      style={{ fontSize: "var(--fs-xs)" }}
                      onClick={() =>
                        setChartChannels((prev) => {
                          const base = prev || new Set(rankedChannels);
                          const next = new Set(base);
                          if (next.has(ch)) next.delete(ch);
                          else next.add(ch);
                          return next;
                        })
                      }
                    >{ch}</button>
                  );
                })}
              </div>
            </div>
          )}
          {chartSelectionCount > 0
            ? <FigureHead exportTitle={locale === "en" ? "Budget and cost curves" : "예산과 비용 곡선"} target={chartRef} fileName="budget_cost_curve" locale={locale} />
            : <p className="allocation-chart-empty" role="status">{tr("표시 중인 대상이 없습니다. 국가 또는 채널을 켜서 비교하세요.", "No targets are displayed. Turn on a country or channel to compare.")}</p>}
          <div className="chart-canvas-wrap" style={{ height: "400px", display: chartSelectionCount > 0 ? "block" : "none" }}>
            <canvas id="chart-alloc-scatter" ref={chartRef}></canvas>
          </div>
        </div>
      </section>

      </div>
      <div hidden={activeCurveView !== "response"}>
      {/* §6 채널 반응 곡선 (PRISM P4) — 지출→결과 곡선 + now/plan/knee/onset 마커 */}
      <section className="block" id="s-response" hidden={hiddenBlocks.includes("s-response")}>
        <h2 className="section-title">{tr("채널별 추가 지출 효과는?", "What does additional spend produce by channel?")}</h2>
        <AllocationChartCountries countries={lowerCountryGroups.map(([country]) => country)} selected={lowerChartCountries} onChange={setLowerChartCountries} locale={locale} />
        {!lowerChartEntities.size ? <p className="allocation-chart-empty">{tr("표시할 국가를 선택하세요.", "Select a country to display.")}</p> : !responseCurve || !responseCurve.curve || !responseCurve.curve.points.length ? (
          <p className="muted" style={{ fontSize: "var(--fs-xs)", marginTop: "12px" }}>
            {tr("총 예산을 입력하고 채널을 선택하면 지출을 늘릴 때 결과가 어떻게 늘어나는지(현재·계획 지점 포함) 곡선으로 보여줍니다.", "Enter a total budget and pick a channel to see how results grow as you increase spend — including current and planned spend.")}
          </p>
        ) : (
          <div className="alloc-card">
            <div className="allocation-curve-select"><label htmlFor="allocation-response-entity">{tr("확인할 배분 대상", "Allocation to inspect")}</label><select id="allocation-response-entity" value={curveCh} onChange={event => setCurveChannel(event.target.value)}>{visibleAllocationItems.map(item => <option key={item.channel} value={item.channel}>{item.channel}</option>)}</select></div>
            <FigureHead exportTitle={locale === "en" ? "Response by budget" : "예산별 응답곡선"} target={curveChartRef} fileName="budget_response_curve" locale={locale} />
            <div className="chart-container" style={{ height: "300px" }}>
              <canvas id="alloc-response-curve" ref={curveChartRef}></canvas>
            </div>
            {/* 마커 평어 해석 (§8 정직: 없는 지점은 없다고 명시) */}
            {(() => {
              const c = responseCurve.curve;
              const m = c.markers;
              const resAt = (pt) => (pt ? formatProjectedResult(pt.y, effectiveMetric, currency, resultsLabel) : "—");
              return (
                <div style={{ fontSize: "var(--fs-xs)", marginTop: "10px", lineHeight: 1.6, color: "var(--text-1)" }}>
                  <div>
                    <strong>{tr("현재", "Now")}</strong> {fmtCurrency(responseCurve.now, currency)} → {resAt(m.now)}
                    {" · "}
                    <strong>{tr("계획", "Plan")}</strong> {fmtCurrency(responseCurve.plan, currency)} → {resAt(m.plan)}
                  </div>
                  <div style={{ color: "var(--text-muted)", marginTop: "2px" }}>
                    {m.knee
                      ? tr(`한계효율 ${Math.round(c.kneeFraction * 100)}% 지점 ≈ ${fmtCurrency(m.knee.x, currency)} — 관측 범위의 최대 한계효율 대비 감소한 지점이며 최적 예산을 뜻하지 않습니다.`, `${Math.round(c.kneeFraction * 100)}% marginal efficiency ≈ ${fmtCurrency(m.knee.x, currency)} — relative to the observed-range peak, not an optimal budget.`)
                      : tr("관측 범위에서 한계효율이 최대치의 50% 아래로 내려간 지점은 확인되지 않습니다.", "No point below 50% of peak marginal efficiency was identified in the observed range.")}
                  </div>
                  <div className="allocation-response-status" data-status={c.saturation.status}>
                    <strong>{tr(`한계비용 판단 · 평균비용의 ${c.saturation.threshold}배 기준`, `Marginal-cost assessment · ${c.saturation.threshold}× average cost`)}</strong>
                    <span>{c.saturation.status === "above_at_start"
                      ? tr("관측 범위 처음부터 주의 기준을 초과합니다. 기준을 넘기 시작한 지출액은 이 데이터로 식별할 수 없습니다.", "The threshold is already exceeded at the start of the observed range. These data cannot identify where the crossing began.")
                      : m.onset
                        ? tr(`약 ${fmtCurrency(m.onset.x, currency)}에서 한계비용이 평균비용의 ${c.saturation.threshold}배를 넘는 것으로 추정됩니다. 매출·설치가 더 이상 늘지 않는 지점이라는 뜻은 아닙니다.`, `Marginal cost is estimated to cross ${c.saturation.threshold}× average cost near ${fmtCurrency(m.onset.x, currency)}. This does not mean outcomes stop increasing.`)
                        : c.saturation.status === "below_threshold"
                          ? tr(`관측 범위에서 한계비용이 평균비용의 ${c.saturation.threshold}배를 넘는 구간은 확인되지 않습니다.`, `No segment above ${c.saturation.threshold}× average cost was identified in the observed range.`)
                          : tr("한계비용 기준을 판단할 관측 범위가 부족합니다.", "Insufficient observed range to assess marginal cost.")}</span>
                  </div>
                  <div style={{ color: "var(--text-muted)", marginTop: "4px", fontSize: "var(--fs-xs)" }}>
                    {tr(`관측 범위 ${fmtCurrency(c.xMin, currency)}~${fmtCurrency(c.xMax, currency)} · 점선 구간은 데이터 밖 추정(신뢰 낮음).`, `Observed range ${fmtCurrency(c.xMin, currency)}~${fmtCurrency(c.xMax, currency)} · the dashed segment is an out-of-data estimate (low confidence).`)}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </section>

      </div>
      {hiddenBlocks.includes("s-scatter") && hiddenBlocks.includes("s-response") && <p>{tr("곡선이 숨겨져 있습니다. 보기 설정에서 다시 표시할 수 있습니다.", "The curves are hidden. Show them again in the view settings.")}</p>}
    </>,
    checks: <>
      {/* 지금 숫자가 왜 이런가 → 어디서(분해) → 소재. 배분 점검보다 먼저 읽는다. */}
      <PlannerTargetStatus planner={planner} allocation={allocation} locale={locale} metricLabel={metricLabel} isRoas={roas} />
      <PlannerChangeBreakdown planner={planner} locale={locale} metricLabel={metricLabel} isRoas={roas} fmtMoney={(value) => fmtCurrency(value, currency)} />
      <PlannerCreativeStatus
        planner={planner}
        locale={locale}
        metricLabel={metricLabel}
        learningWarnings={allocation.learningWarnings}
        resultLabel={unitLabel}
        resultIsMoney={roas}
        fmtMoney={(value) => fmtCurrency(value, currency)}
        fmtCount={(value) => formatNumberK(value)}
      />
      {canStorePlan && <PeriodSensitivityPanel
        key={JSON.stringify([computeAnalyzeSig(csvData), unitField, effectiveMetric, adv, groupModels, recentDays, holdLowConfidence, plannedDailyBudget, allocPace, currency, cadence, [...(selectedCountries || [])], [...(selectedChannelsFilter || [])], platformFilter])}
        locale={locale}
        variant="allocation"
        baselineDays={recentDays}
        periods={splitObservationPeriods(rows)}
        budgetLabel={fmtCurrency(plannedDailyBudget, currency)}
        formatMoney={number => fmtCurrency(number, currency)}
        compute={() => allocationPeriodSensitivity(rows, { unitField, effectiveMetric, adv, groupModels, recentDays, holdLowConfidence, plannedDailyBudget, allocPace, currency, cadence })}
      />}

      {/* §7 알고리즘 노트 (index.html s-algo 이식) */}
      <section className="block allocation-method-entry" id="s-algo">
        <div><h2 className="section-title">{tr("계산 기준", "Calculation details")}</h2><p>{tr("배분 방식의 수식과 적용 조건을 확인하세요.", "Review the allocation formulas and conditions.")}</p></div>
        <button type="button" className="btn secondary" ref={methodTrigger} onClick={() => setMethodOpen(true)}>{tr("계산 방법 보기", "View calculation method")}</button>
      </section>
      <button type="button" className="btn secondary" onClick={() => goToStep(2)}>{tr("곡선 검증·보정", "Verify / adjust curves")}</button>
    </>,
  }} />;

  // 결과 보고서 틀(product-ssot §1.1c): 실행안이 나오면 예산·지표·조건·데이터를 맥락 한 줄로
  // 접고 결론을 첫 화면에 둔다. 실행안이 없으면 고칠 입력과 사유가 그대로 펼쳐져 있어야 한다.
  const reportFoldLive = Boolean(verdict && hasFundedPlan);
  const reportFolded = conditionsOpen ? conditionsFolded : reportFoldLive && !inlineEditing;
  const openConditions = (event) => {
    conditionsTrigger.current = event.currentTarget;
    setConditionsFolded(reportFoldLive);
    setConditionsOpen(true);
  };
  function adjustPlan(event) {
    if (reportFolded) return openConditions(event);
    const slider = document.querySelector('#s-controls input[type="range"], #s-controls #prism-total-budget-exact') || conditionsTrigger.current;
    slider?.focus({ preventScroll: true });
    slider?.scrollIntoView({ block: "center" });
  }
  const step3Toc = [
    { id: "s-controls", title: tr("계획 설정", "Plan settings") },
    { id: "s-result", title: tr("배분 분석", "Allocation analysis") },
  ];
  const currencyControl = <BasisCurrencyToggleBar locale={locale} showBasis={false} />;
  // 조건 창 안에서 누르면 창을 닫고 자료·곡선 창을 연다 — 창 위에 창을 쌓지 않는다.
  const dataCurveButton = <button type="button" className="btn secondary" onClick={() => { setConditionsOpen(false); setPlannerSettingsOpen(true); }}>{tr("자료·곡선 설정", "Data and curve settings")}</button>;
  const step3StickyFilter = (
    <div className="allocation-context-controls">
      <RecipeCommandInput vocabulary={recipeControl.vocabulary} context={{ toolId: "5-3", toolSpec: recipeControl.spec, mappedFields: mappedKeys, currentLevels: [] }} steps={recipeControl.steps} onStepsChange={recipeControl.setSteps} onApplyPreset={steps => recipeControl.applyPreset(steps, fixedDaily)} isStepVisible={step => !step.id.startsWith("allocation.")} presets={{ ...accountRecipes, save: (name, steps) => accountRecipes.save(name, allocationAccountSteps(recipe, steps)) }} rejected={recipeControl.fold.rejected} locale={locale} label={tr("보기·다운로드 설정", "View & download settings")} />
      <div className="allocation-context-controls__scope">
        {observationDates.length > 0 && <ResultPeriodPicker label={tr("분석 기간", "Analysis period")} minDate={observationDates[0]} maxDate={lastPeriodEnd} range={activeRange} locale={locale} onApply={range => {
          setAnalysisRange(range); setGroupModels({}); setGroupVerification({}); setAppliedSig(null); setVerifiedSig(null);
        }} />}
        <AllocationScopeControl
          key={JSON.stringify([objective, unitField, [...(selectedCountries || [])], [...(selectedChannelsFilter || [])], platformFilter])}
          applied={{ objective: effectiveObjective, unitField, countries: selectedCountries, channels: selectedChannelsFilter, platform: platformFilter }}
          filterOptions={filterOptions} onApply={applyFiltersWith} locale={locale}
        />
      </div>
      {!reportFolded && <div className="allocation-context-controls__display">{currencyControl}</div>}
      {!reportFolded && dataCurveButton}
    </div>
  );
  const planningDriverControl = planningBasis === "budget" ? (
      <div className="prism-driver__control">
        <div className="prism-driver__label-row">
          <label htmlFor={hasAdjustableRange ? "prism-total-budget" : undefined}>{tr(`총 ${budgetPeriod === "monthly" ? "월" : "일"}예산`, `Total ${budgetPeriod === "monthly" ? "monthly" : "daily"} budget`)}</label>
          <output className="prism-driver__readout" htmlFor="prism-total-budget-exact">
            {/* 입력한 금액을 그대로 보인다. 가능 범위 밖이면 슬라이더만 끝에 멈추고 아래 안내가 이유를 말한다. */}
            {budgetError ? "—" : fmtCurrency(budgetAmount, currency)}
          </output>
        </div>
        {hasAdjustableRange ? <>
          <input
            id="prism-total-budget"
            className="prism-driver__range"
            type="range"
            min={inputRange.min}
            max={inputRange.max}
            step={inputRange.step}
            value={budgetSliderValue}
            aria-valuetext={budgetError ? tr("금액을 선택하세요", "Choose an amount") : fmtCurrency(budgetSliderValue, currency)}
            onChange={(event) => setBudget(formatBudgetInput(event.target.value, currency))}
          />
          <div className="prism-driver__scale" aria-hidden="true">
            <span>{fmtCurrency(inputRange.min, currency)}</span>
            <span>{tr("배분 상한", "allocation ceiling")} {fmtCurrency(inputRange.max, currency)}</span>
          </div>
        </> : hasBudgetRange && <p className="prism-driver__empty">
          {tr("고정 배분액", "Fixed allocation")} {fmtCurrency(inputRange.min, currency)}
        </p>}
        <div className="prism-driver__exact">
          <label htmlFor="prism-total-budget-exact">{tr("정확한 금액", "Exact amount")}</label>
          <input
            id="prism-total-budget-exact"
            type="text"
            inputMode={currency === "USD" ? "decimal" : "numeric"}
            autoComplete="off"
            value={budget}
            required
            aria-invalid={budgetInvalid}
            aria-describedby={[budgetInvalid && "prism-budget-error", !hasCompleteEvidence && "prism-budget-evidence"].filter(Boolean).join(" ") || undefined}
            onChange={(event) => setBudget(event.target.value)}
            onBlur={() => {
              if (!budgetError) setBudget(formatBudgetInput(budgetAmount, currency));
            }}
          />
          <span className="budget-period-toggle" role="group" aria-label={tr("예산 기간", "Budget period")}>
            <button type="button" className={budgetPeriod === "daily" ? "active" : ""} aria-pressed={budgetPeriod === "daily"} onClick={() => changeBudgetPeriod("daily")}>{tr("일", "Daily")}</button>
            <button type="button" className={budgetPeriod === "monthly" ? "active" : ""} aria-pressed={budgetPeriod === "monthly"} onClick={() => changeBudgetPeriod("monthly")}>{tr("월", "Monthly")}</button>
          </span>
        </div>
        {!hasCompleteEvidence && <p id="prism-budget-evidence" className="prism-driver__status prism-driver__status--unavailable" role="status">
          {!planner.ok && planner.code === "UNIT_KEY_CONFLICT" ? tr(
              `같은 행이 배분 단위에서 서로 다른 이름으로 갈립니다(${planner.units.join(", ")}). 국가·채널 값이 비어 있는 행이 섞였는지 확인하거나 분배 단위를 바꾸세요. 섞어서 계산하지 않았습니다.`,
              `The same rows split into different allocation names (${planner.units.join(", ")}). Check for rows with empty country or channel values, or change the allocation unit. They were not merged.`,
          ) : tr(
            "관측 자료가 부족해 배분 범위를 계산할 수 없습니다. 분석 기간을 늘리고 지출과 성과가 함께 기록된 날짜를 확인하세요.",
            "Not enough observations to estimate an allocation range. Extend the analysis period and check dates with both spend and outcomes."
          )}
        </p>}
        {budgetError || (hasCompleteEvidence && !inputRange.available) ? (
          <p id="prism-budget-error" className="prism-driver__status prism-driver__status--unavailable" aria-live="polite">
            {budgetError ? budgetErrorText(budgetError, currency, tr)
              : tr("이 단위로 입력할 수 있는 예산이 없습니다. 배분 조건을 확인하세요.", "No amount fits these limits in this currency. Check allocation settings.")}
          </p>
        ) : hasBudgetOutsideEvidence ? (
          <p id="prism-budget-error" className="prism-driver__status prism-driver__status--unavailable" aria-live="polite">
            {tr(
              `입력한 ${budgetPeriod === "monthly" ? "월" : "일"}예산 ${fmtCurrency(budgetAmount, currency)}은 나눌 수 있는 최대 금액 ${fmtCurrency(inputRange.max, currency)}(대상별 관측 지출 상한${allocPace === "paced" ? "·하루 증액 한도" : ""})을 넘습니다. 이 금액 전체에 대한 자동 실행안은 만들지 않았습니다. ${allocPace === "paced" ? "더 크게 늘리려면 '목표 배분'으로 최종 목표를 보고 여러 번에 나눠 늘리세요." : "상한 안으로 낮추거나 추가 데이터를 쌓은 뒤 다시 계산하세요."}`,
              `The entered ${budgetPeriod === "monthly" ? "monthly" : "daily"} budget of ${fmtCurrency(budgetAmount, currency)} exceeds the largest splittable amount of ${fmtCurrency(inputRange.max, currency)} (per-target observed-spend ceilings${allocPace === "paced" ? " and the daily increase limit" : ""}). PRISM has not created an executable plan for the full amount. ${allocPace === "paced" ? "To grow further, view the end state with Target allocation and increase in several steps." : "Lower it within the ceiling or collect more data and recalculate."}`,
            )}
          </p>
        ) : hasBudgetBelowEvidence ? (
          <p id="prism-budget-error" className="prism-driver__status prism-driver__status--unavailable" aria-live="polite">
            {tr(
              `입력한 ${budgetPeriod === "monthly" ? "월" : "일"}예산 ${fmtCurrency(budgetAmount, currency)}은 나눌 수 있는 최소 금액 ${fmtCurrency(inputRange.min, currency)}보다 작습니다(대상별 현재 지출 고정${allocPace === "paced" ? "·하루 감액 한도" : ""}). 이 금액에 대한 자동 실행안은 만들지 않았습니다. ${allocPace === "paced" ? "더 크게 줄이려면 '목표 배분'으로 최종 목표를 보고 여러 번에 나눠 줄이세요." : "최소 금액 이상으로 입력하거나 고정 설정을 확인하세요."}`,
              `The entered ${budgetPeriod === "monthly" ? "monthly" : "daily"} budget of ${fmtCurrency(budgetAmount, currency)} is below the smallest splittable amount of ${fmtCurrency(inputRange.min, currency)} (held targets${allocPace === "paced" ? " and the daily decrease limit" : ""}). PRISM has not created an executable plan for this amount. ${allocPace === "paced" ? "To cut further, view the end state with Target allocation and decrease in several steps." : "Enter at least the minimum or review the holds."}`,
            )}
          </p>
        ) : hasPartiallyAllocatedPlan ? (
          <p className="prism-driver__status prism-driver__status--unavailable" aria-live="polite">
            {tr(
              `현재 실행 방식은 일 ${fmtCurrency(allocation.totalAllocated, currency)}만 자동 배분하고 ${fmtCurrency(allocation.unallocated, currency)}은 남깁니다. 전액을 실행할 수 있는 계획이 아니므로 저장하지 않았습니다. 전역 예산을 낮추거나 실행 방식·고정 설정을 확인해 다시 계산하세요.`,
              `The current execution pace can automatically allocate only ${fmtCurrency(allocation.totalAllocated, currency)} per day and leaves ${fmtCurrency(allocation.unallocated, currency)} unallocated. Because this is not a fully executable plan, it cannot be saved. Lower the global budget or review the execution pace and holds, then recalculate.`,
            )}
          </p>
        ) : null}
      </div>
    ) : (
      <div className="prism-driver__control">
        {targetRange ? (
          <>
            <div className="prism-driver__label-row">
              <label htmlFor="prism-efficiency-target">{tr(`목표 ${getCostMetricLabel(effectiveMetric)}`, `Target ${getCostMetricLabel(effectiveMetric)}`)}</label>
              <output className="prism-driver__readout" htmlFor="prism-efficiency-target">{fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}</output>
            </div>
            <input
              id="prism-efficiency-target"
              className="prism-driver__range"
              type="range"
              min={targetRange.min}
              max={targetRange.max}
              step={targetRange.step}
              value={plannedTargetValue ?? targetRange.min}
              aria-valuetext={fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}
              onChange={(event) => setTargetValue(Number(event.target.value))}
            />
            <div className="prism-driver__scale" aria-hidden="true">
              <span>{fmtGoalMetric(targetRange.min, effectiveMetric, currency)}</span>
              <span>{fmtGoalMetric(targetRange.max, effectiveMetric, currency)}</span>
            </div>
          </>
        ) : (
          <p className="prism-driver__empty">{tr("이 목표를 계산할 수 있는 유효한 반응 곡선이 아직 없습니다. 곡선 검증을 완료하거나 목표 지표가 있는 CSV를 사용하세요.", "There is not yet a valid response curve for this target. Complete curve verification or use a CSV with the target metric.")}</p>
        )}
        <div
          className={`prism-driver__status prism-driver__status--${targetPlan?.status || "unavailable"}`}
          aria-live="polite"
        >
          {(() => {
            if (evidenceLimits.unavailableChannels.length > 0) {
              return tr(
                `목표 예산을 역산하려면 모든 선택 채널의 반응 곡선이 필요합니다. 현재 ${evidenceLimits.unavailableChannels.length}개 채널은 곡선 검증이 필요합니다.`,
                `Target-budget planning needs a response curve for every selected channel. ${evidenceLimits.unavailableChannels.length} channel(s) still need curve verification.`,
              );
            }
            if (!targetPlan?.candidate || plannedTargetValue == null) {
              return tr("관측 최대 지출 상한 안에서 목표 예산을 계산할 수 없습니다.", "A target budget cannot be calculated below the observed-spend ceilings.");
            }
            const candidateMetric = fmtGoalMetric(targetPlan.candidate.value, effectiveMetric, currency);
            const candidateBudget = fmtCurrency(targetPlan.candidate.allocation.totalAllocated, currency);
            if (targetPlan.status === "met") {
              return tr(
                `목표 ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}를 지키는 최대 일예산은 약 ${candidateBudget}입니다. 채널별 관측 최대 지출을 넘지 않습니다. 예상 ${getCostMetricLabel(effectiveMetric)} ${candidateMetric}.`,
                `The estimated largest daily budget that meets ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)} is ${candidateBudget}, without exceeding each channel's observed maximum spend. Projected ${getCostMetricLabel(effectiveMetric)}: ${candidateMetric}.`,
              );
            }
            if (targetPlan.status === "cap_reached") {
              return tr(
                `목표 ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}를 관측 지출 상한 ${candidateBudget}까지 충족합니다. 이 상한 밖은 추천하지 않습니다.`,
                `The target ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)} is met through the observed-spend ceiling of ${candidateBudget}. PRISM does not recommend beyond this ceiling.`,
              );
            }
            return tr(
              `채널별 관측 최대 지출 상한 안에서는 목표 ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}를 충족할 예산이 없습니다. 가장 가까운 참고안은 일 ${candidateBudget}, 예상 ${getCostMetricLabel(effectiveMetric)} ${candidateMetric}이며 실행·저장할 수 없습니다.`,
              `No budget below the observed-spend ceilings meets ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}. The closest reference is ${candidateBudget}/day with projected ${getCostMetricLabel(effectiveMetric)} ${candidateMetric}; it cannot be executed or saved as a recommendation.`,
            );
          })()}
        </div>
      </div>
    );
  const planningObjectiveKeys = ["install", "action", "roas"];
  const planningObjectiveControl = (
    <>
    <div className="prism-driver__target-choice" role="radiogroup" aria-label={tr("채널 배분 성과 기준", "Channel-allocation performance metric")}>
      {planningObjectiveKeys.map((key) => {
        const meta = objI18n[key];
        const isAvailable = mappedKeys.has(ALLOC_OBJECTIVES[key].metric);
        const isActive = activePlanningObjective === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={isActive}
            className={isActive ? "active" : ""}
            disabled={!isAvailable}
            title={isAvailable ? undefined : tr("현재 CSV에 이 지표가 없습니다", "This metric is not in the current CSV")}
            onClick={() => {
              setObjective(key);
              setTargetValue(null);
            }}
          >{meta.short} {meta.arrow}</button>
        );
      })}
    </div>
    {/* 잠긴 기준의 사유가 title에만 있으면 터치·키보드에서 알 수 없다(§5.4 · D-04). */}
    <BlockedOptionsNote items={planningObjectiveKeys
      .filter((key) => !mappedKeys.has(ALLOC_OBJECTIVES[key].metric))
      .map((key) => ({ label: objI18n[key].short, reason: tr("현재 CSV에 이 지표가 없습니다", "not present in the current CSV") }))} />
    </>
  );
  const allocationDataSection = <section className="allocation-data" aria-label={tr("데이터·매핑", "Data & mapping")}><CsvUploader toolId="5-3" locale={locale} /></section>;
  const holdCount = holdLowConfidence ? Object.keys(lowConfidenceHolds).length : 0;
  const paceText = allocPace === "paced" ? tr("이번 실행안(하루 변경폭 제한)", "Next-step plan (daily change limit)") : tr("목표 배분(변경폭 제한 없음)", "Target allocation (no daily limit)");
  const compareText = tr(`최근 ${recentDays}일과 비교`, `vs the last ${recentDays} days`);
  const holdText = holdCount > 0 ? tr(`${holdCount}개 대상 현재 지출 유지`, `${holdCount} target(s) held`) : "";
  const conditionSummary = [
    planningBasis === "target" ? tr("효율 목표로 예산 찾기", "Budget from an efficiency target") : null,
    paceText,
    compareText,
    holdText || null,
  ].filter(Boolean).join(" · ");
  // 맥락 한 줄: 무엇으로(데이터) · 얼마를(예산·목표) · 무엇 기준으로(지표) 계산했는가 — 읽는 순서대로.
  const unverifiedCount = verifiedSig === filterSig()
    ? verifyGroups.filter(group => groupVerification[group] !== "verified").length
    : 0;
  const budgetText = planningBasis === "target"
    ? tr(`목표 ${metricLabel} ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}`, `Target ${metricLabel} ${fmtGoalMetric(plannedTargetValue, effectiveMetric, currency)}`)
    : tr(
      `${budgetPeriod === "monthly" ? "월" : "일"}예산 ${fmtCurrency(budgetAmount, currency)}`,
      `${budgetPeriod === "monthly" ? "Monthly" : "Daily"} budget ${fmtCurrency(budgetAmount, currency)}`,
    );
  const reportContextParts = [
    { text: [isDemoInput ? tr("예시 데이터", "Example data") : csvData?.fileName, csvData?.raw?.length ? tr(`${csvData.raw.length.toLocaleString("ko-KR")}행`, `${csvData.raw.length.toLocaleString("en-US")} rows`) : ""].filter(Boolean).join(" · ") },
    { text: budgetText, emphasis: true },
    { text: tr(`${metricLabel} 기준`, `${metricLabel} basis`), emphasis: true },
    { text: paceText },
    { text: compareText },
    { text: holdText },
  ].filter((part) => String(part.text || "").trim());

  return (
    <div className="tab-pane active allocation-workspace" id="tab-alloc">
      <AnalysisExportProvider value={figureExportSettings({ options: recipe.export, toolId: "5-3", toolTitle: locale === "en" ? localizedTool("5-3", "en")?.title : findMeta("5-3")?.title, scope: { dateStart: activeRange.start, dateEnd: activeRange.end }, resultState: canStorePlan ? "ready" : "insufficient", source: { importSource: isDemoData(csvData) ? "demo" : csvData.importSource, fileName: isDemoData(csvData) ? "" : csvData.fileName }, projectName: () => isDemoData(csvData) ? "" : useAppStore.getState().projects.find(project => project.id === useAppStore.getState().activeProjectId)?.name })}>
      <ToolPageShell
        locale={locale}
        titleToolId="5-3"
        title={tr("예산 배분 시뮬레이터", "Budget Allocation Simulator")}
        stickyHeader={false}
        chips={
          <span className="chip">
            <span className="dot"></span>{csvData?.fileName || ""}
          </span>
        }
        toc={step3Toc.filter(item => !hiddenBlocks.includes(item.id))}
        stickyFilter={step3StickyFilter}
      >
      <AllocationPreviewNotice csvData={csvData} locale={locale} recentDays={recentDays} allocPace={allocPace} holdLowConfidence={holdLowConfidence} range={activeRange} excluded={observations.excluded.length} currency={currency} />
      {!reportFolded && allocationDataSection}
      {unverifiedCount > 0 && <p className="allocation-review-note muted" role="status">
        {tr(`모형을 확인하지 않은 그룹 ${unverifiedCount}개가 포함됩니다. 적용 전에 해당 그룹의 곡선을 검토하세요.`,
          `Review the unconfirmed model${unverifiedCount === 1 ? "" : "s"} for ${unverifiedCount} group${unverifiedCount === 1 ? "" : "s"} before acting.`)}
      </p>}
      {/* 실행안이 있으면 결론이 첫 화면에 오도록 조건 전체를 한 줄로 접는다(product-ssot §1.1c).
          실행안이 없으면 지표·예산과 "왜 안 되는지"를 그대로 펼쳐 바로 고치게 한다. */}
      {reportFolded ? (
        <section className="block prism-driver alloc-condition alloc-condition--folded report-context" id="s-controls" aria-label={tr("배분 조건", "Allocation settings")}>
          <p className="report-context__line">{reportContextParts.map((part, index) => (
            <React.Fragment key={part.text}>
              {index > 0 && <span className="report-context__sep" aria-hidden="true"> · </span>}
              {part.emphasis ? <strong>{part.text}</strong> : <span>{part.text}</span>}
            </React.Fragment>
          ))}</p>
          <button type="button" className="btn secondary report-context__edit alloc-condition__edit" ref={conditionsTrigger} onClick={openConditions}>{tr("조건 바꾸기", "Change settings")}</button>
        </section>
      ) : (
        <section
          className="block prism-driver alloc-condition"
          id="s-controls"
          aria-label={tr("배분 조건", "Allocation settings")}
          onFocus={() => setInlineEditing(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInlineEditing(false); }}
        >
          <div className="alloc-condition__top">
            {planningObjectiveControl}
            <p className="alloc-condition__summary">{conditionSummary}</p>
            <button type="button" className="btn secondary alloc-condition__edit" ref={conditionsTrigger} onClick={openConditions}>{tr("조건 바꾸기", "Change settings")}</button>
          </div>
          {planningDriverControl}
        </section>
      )}
      <ModalDialog open={conditionsOpen} onClose={() => setConditionsOpen(false)} returnFocusRef={conditionsTrigger} hasVisibleTitle scrollFocusedControl overlayClassName="tutorial-overlay" panelClassName="tool-reference-panel alloc-condition-dialog">
        <header className="tool-reference-panel__head"><ModalTitle>{tr("배분 조건", "Allocation settings")}</ModalTitle><button type="button" className="btn ghost" onClick={() => setConditionsOpen(false)}>{tr("닫기", "Close")}</button></header>
        <div className="alloc-condition-dialog__body">
          {reportFolded && <section className="alloc-condition-dialog__driver" aria-label={tr("예산과 성과 기준", "Budget and metric")}>
            {planningObjectiveControl}
            {planningDriverControl}
            {/* Keep the slider stationary as the live conclusion wraps to more lines. */}
            <p className="alloc-condition-dialog__preview" aria-live="polite">
              <span>{tr("지금 결론", "Current conclusion")}</span>
              {verdict && hasFundedPlan ? verdict.text : tr("이 조건으로는 실행안이 없습니다.", "No plan is available for these settings.")}
            </p>
          </section>}
          <p className="allocation-observation-note">
            {cadence === "weekly" ? tr("주간 합계를 7일로 나눈 일평균으로 계산합니다. 주별 관측은 1개씩 유지합니다.", "Weekly totals are divided by seven for daily-average planning. Each week remains one observation.") : tr("일별 비용·성과를 기준으로 계산합니다.", "Planning uses daily spend and outcomes.")}
            {observations.excluded.length > 0 && ` ${tr(`기간·성숙도·자료 확인이 필요한 ${observations.excluded.length}행 제외.`, `${observations.excluded.length} rows excluded for period, maturity or data checks.`)}`}
            {matureRevenue && !observations.maturityKnown && ` ${tr("D7 성숙 여부는 미확인입니다. 자료·곡선 설정에서 추출 기준일을 입력하세요.", "D7 maturity is unverified. Enter the data as-of date in Data and curve settings.")}`}
          </p>
          <div className="prism-driver__window" role="group" aria-label={tr("계산 방식", "Planning basis")}>
            <span>{tr("정하는 것", "Plan by")}</span>
            <div className="prism-driver__mode" role="group" aria-label={tr("PRISM 조정 기준", "PRISM planning basis")}>
              <button
                type="button"
                className={planningBasis === "budget" ? "active" : ""}
                aria-pressed={planningBasis === "budget"}
                onClick={() => setPlanningBasis("budget")}
              >{tr("총 예산", "Total budget")}</button>
              <button
                type="button"
                className={planningBasis === "target" ? "active" : ""}
                aria-pressed={planningBasis === "target"}
                onClick={() => {
                  setObjective((current) => current || basisObjective);
                  setTargetValue(null);
                  setPlanningBasis("target");
                }}
              >{tr("효율 목표", "Efficiency target")}</button>
            </div>
          </div>
          <div className="prism-driver__window" role="group" aria-label={tr("비교 기준 데이터", "Comparison window")}>
            <span>{tr("비교 기준", "Comparison")}</span>
            <div className="budget-period-toggle">
              {[7, 14, 28].map((days) => (
                <button key={days} type="button" className={recentDays === days ? "active" : ""} aria-pressed={recentDays === days} onClick={() => setRecentDays(days)}>{tr(`${days}일`, `${days}d`)}</button>
              ))}
            </div>
            <small>{tr("현재 배분·기준 KPI는 최근 N일의 일평균입니다. 곡선은 분석 기간 전체로 적합합니다.", "Current allocation and baseline KPI use the last N-day daily average; curves use the full analysis period.")}</small>
          </div>
          <section data-information-section="" className="prism-driver__method">
            <header data-information-heading="">{tr("실행 방식과 지출 상한", "Execution pace and spend limits")}</header>
            <div>
              <div className="alloc-mode-toggle" role="group" aria-label={tr("실행 방식", "Execution pace")}>
                <button type="button" className={allocPace === "paced" ? "active" : ""} aria-pressed={allocPace === "paced"} onClick={() => setAllocPace("paced")}>{tr("이번 실행안", "Next-step plan")}</button>
                <button type="button" className={allocPace === "full" ? "active" : ""} aria-pressed={allocPace === "full"} onClick={() => setAllocPace("full")}>{tr("목표 배분", "Target allocation")}</button>
              </div>
              {/* 두 방식은 같은 곡선·같은 상태 규칙(관측 상한·학습 보호·저신뢰 고정)을 쓰고
                  하루 변경폭 제한만 다르다. 무엇이 같고 무엇이 다른지 말하지 않으면 두 숫자가
                  다른 엔진에서 나온 것처럼 읽힌다. */}
              <div className="allocation-method-details" aria-label={tr("실행 방식 설명", "About the execution pace")}>
              <p className="muted" style={{ fontSize: "var(--fs-xs)", margin: "6px 0 10px" }}>
                {allocPace === "paced"
                  ? tr(
                    `추가 1원이 만드는 결과(한계효율)가 큰 대상부터 채우되, 대상마다 하루 증액 ${Math.round((planner.ok ? planner.cfg.optimizer.maxDailyIncrease : 0.2) * 100)}%·감액 ${Math.round((planner.ok ? planner.cfg.optimizer.maxDailyDecrease : 0.3) * 100)}% 안에서만 바꿉니다. 한 번에 크게 바꾸면 매체 학습이 다시 시작될 수 있어서입니다. 채널별 한도는 설정(config)에서 다를 수 있습니다.`,
                    `Fills the targets whose next unit of spend produces the most results (marginal efficiency), changing each target by at most +${Math.round((planner.ok ? planner.cfg.optimizer.maxDailyIncrease : 0.2) * 100)}% / −${Math.round((planner.ok ? planner.cfg.optimizer.maxDailyDecrease : 0.3) * 100)}% per day, because large jumps can restart platform learning. Per-channel limits can differ in the config.`,
                  )
                  : tr(
                    "하루 변경폭 제한 없이 같은 곡선으로 나눈 최종 목표입니다. 한 번에 옮기지 말고 '이번 실행안'으로 단계적으로 다가가세요. 관측 상한·학습 보호·저신뢰 고정은 그대로 적용합니다.",
                    "The end-state split from the same curves without the daily change limit. Approach it step by step with the next-step plan rather than in one move. Observed ceilings, learning protection and low-confidence holds still apply.",
                  )}
              </p>
              </div>
              {/* 자동 판정은 조용하면 안 된다 — 무엇을 왜 고정했는지 말하고 뒤집을 수
                  있어야 사용자가 판단을 되찾는다(§8.8 · product-ssot D-14). */}
              <div className="alloc-hold-low">
                <label>
                  <input
                    type="checkbox"
                    checked={holdLowConfidence}
                    onChange={(event) => setHoldLowConfidence(event.target.checked)}
                  />
                  <span>{tr("적합 신뢰도가 낮은 채널은 현재 지출로 고정", "Hold low-confidence channels at their current spend")}</span>
                </label>
                <p>
                  {Object.keys(lowConfidenceHolds).length > 0
                    ? tr(
                        `지금 ${Object.keys(lowConfidenceHolds).join(", ")} 채널이 여기에 해당합니다. 곡선이 얇게 적합된 채널로 예산을 옮기면 가장 불확실한 추정치에 돈을 거는 셈이라, 기본값은 현재 지출 유지입니다.`,
                        `Currently ${Object.keys(lowConfidenceHolds).join(", ")}. Moving budget into a thinly fitted curve bets on the least certain estimate, so the default is to keep their current spend.`,
                      )
                    : tr(
                        "지금은 해당하는 채널이 없습니다. 신뢰도는 적합 품질(R²)과 데이터 점 수로 판정합니다.",
                        "No channel qualifies right now. Confidence comes from fit quality (R²) and the number of data points.",
                      )}
                  {reviewHeldUnits.length > 0 && tr(
                    ` 이 중 ${reviewHeldUnits.join(", ")}은 지난 배분안 대조에서 예측이 연속으로 크게 빗나가 함께 고정했습니다.`,
                    ` Of these, ${reviewHeldUnits.join(", ")} missed the forecast by a wide margin in consecutive plan reviews, so they are held too.`,
                  )}
                </p>
              </div>
              <p>{tr("PRISM은 각 채널의 관측 최대 지출을 넘지 않도록 자동 배분합니다. 마지막 효율을 관측 밖 비용에 연장해 목표 예산을 부풀리지 않습니다. 이는 관측된 비용·성과 관계를 쓴 시뮬레이션이며 인과 효과 보장은 아닙니다.", "PRISM auto-allocates without exceeding each channel's observed maximum spend. It does not extend the last efficiency beyond observed spend to inflate a target budget. This is a simulation from observed cost-performance relationships, not a causal guarantee.")}</p>
            </div>
          </section>
          {reportFolded && <section className="alloc-condition-dialog__more" aria-label={tr("데이터와 금액 단위", "Data and currency")}>
            <div className="alloc-condition-dialog__display">{currencyControl}{dataCurveButton}</div>
            {allocationDataSection}
          </section>}
        </div>
      </ModalDialog>

      {/* 저장해 둔 배분안의 기간이 이 CSV에 다 들어 있으면 계획 대비 실적을 먼저 보여 준다(spec §8.2). */}
      {decisionRecords.some(record => record.toolId === "5-3" && record.allocationPlan?.startsWith("v1|")) && <p className="operations-chart__caption">{tr("예전에 저장한 배분안은 필터·통화가 보관되지 않아 자동 비교를 보류합니다. 조건이 포함된 새 배분안을 저장해 주세요.", "Older plans lack saved filters and currency, so automatic comparisons are withheld. Save a new plan with its scope.")}</p>}
      <PlannerPlanReview
        matches={planMatches}
        locale={locale}
        today={toLocalDecisionDate()}
        fmtCpr={(metric) => (value) => fmtCostMetric(value, metric, currency)}
        fmtCount={(value) => formatNumberK(value)}
        onApply={(match, text) => setPendingPlanReview({ match, text })}
      />
      {pendingPlanReview && <ReviewSaveDialog locale={locale} onClose={() => setPendingPlanReview(null)} onConfirm={async () => {
        const { match, text } = pendingPlanReview;
        const record = useAppStore.getState().decisionRecords.find((item) => item.id === match.recordId);
        const patch = appendDecisionEpisode(record || {}, { actual: text.actual, learning: text.learning });
        if (!patch) return;
        await commitDecisionRecord(match.recordId, { ...patch, status: "reviewed" });
      }} />}
      {/* 결론부터 분석·점검을 거친 뒤 저장·다음 기간 검토로 이어진다. */}
      <div id="s-result">
      {verdict && hasFundedPlan ? (
        <ResultActionCard
          dailyInstalls={canStorePlan && effectiveMetric === "installs" ? [verdict.S.prev.results, verdict.S.next.results] : null}
          coreFigure={canStorePlan&&<PlotRows locale={locale} compare format={fmtActionMoney}
            title={tr("채널별 일예산 · 현재 → 제안","Daily allocation · current → proposed")}
            rows={allocation.items.map(item=>({id:item.channel,label:item.channel,before:item.current,value:item.cost}))
              .sort((a,b)=>Math.abs(b.value-b.before)-Math.abs(a.value-a.before))}
            open={row=>{
              setResultView("allocation");
              setAllocationView("table");
              setRollupLevel("detail");
              requestAnimationFrame(()=>{
                const target=Array.from(document.querySelectorAll("#s-table [data-budget-row]")).find(el=>el.dataset.budgetRow===String(row.id))||document.getElementById("alloc-details-title");
                target?.focus({preventScroll:true});
                target?.scrollIntoView({block:"center",inline:"nearest"});
              });
            }}/>}
          analysisContent={<section className="alloc-details" aria-labelledby="alloc-details-title">
            <h2 className="section-title" id="alloc-details-title" tabIndex={-1}>{tr("자세히 보기", "Details")}</h2>
            {resultWorkspace}
          </section>}
          toolId={canStorePlan ? "5-3" : null}
          resultState={canStorePlan ? "ready" : "insufficient"}
          decisionReview={canStorePlan}
          exportOptions={recipe.export}
          scopeEvidence={{ periods: [{ id: "after", start: activeRange.start, end: activeRange.end }], filters: { countries: [...(selectedCountries || [])], channels: [...(selectedChannelsFilter || [])], platform: platformFilter }, currency }}
          locale={locale}
          tone={verdict.tone}
          title={tr("결론", "Conclusion")}
          headline={verdict.text}
          headlineContent={<AllocationHeadline lines={verdict.lines} />}
          points={comparisonHeld ? [{ text: comparisonNote }] : actionPoints}
          pointsContent={comparisonHeld ? <p role="status">{comparisonNote}</p> : <AllocationActionSummary
            unitField={unitField}
            moves={actionMoves}
            issues={actionIssues}
            locale={locale}
            metricLabel={metricLabel}
            resultLabel={unitLabel}
            fmtMoney={fmtActionMoney}
            fmtResult={fmtActionResult}
            fmtMetric={(value) => fmtCostMetric(value, effectiveMetric, currency)}
            onShowAll={() => {
              setResultView("allocation");
              setAllocationView("table");
              requestAnimationFrame(() => document.getElementById("alloc-details-title")?.scrollIntoView({ block: "start" }));
            }}
          />}
          decisionPrefill={!canStorePlan ? null : {
            conclusion: verdict.text,
            action: verdict.tone === "good"
              ? tr(
                `조정폭이 큰 항목의 관측 지출 범위를 확인하고, 범위 안에서 비교할 소규모 배분안을 정한다${actionPoints.length ? ` — 핵심 이동: ${actionPoints.slice(0, 2).map((point) => point.text).join(" · ")}` : ""}`,
                `Check observed spending ranges for the largest moves and define a limited trial within those ranges${actionPoints.length ? ` — key moves: ${actionPoints.slice(0, 2).map((point) => point.text).join(" · ")}` : ""}`,
              )
              : verdict.tone === "bad"
                ? tr("전역 예산 또는 효율 목표를 한 단계 보수적으로 조정한 뒤 다시 계산한다", "Make the global budget or efficiency target one step more conservative, then recalculate")
                : tr("추천안과 현재안의 차이가 작은 채널 한 곳부터 운영 변수 하나를 개선한다", "Improve one operating variable in a channel where the recommendation is close to current allocation"),
            hypothesis: verdict.tone === "bad"
              ? tr(`전역 입력을 보수적으로 조정하면 예상 평균 ${metricLabel} 악화를 피할 수 있을 것이다`, `A more conservative global input should avoid the projected deterioration in average ${metricLabel}`)
              : verdict.tone === "good"
                ? tr(
                  `같은 모형에서 현재안 ${metricLabel} ${fmtCostMetric(verdict.S.prevAvgCPR, effectiveMetric, currency)} 대비 변경안 ${fmtCostMetric(verdict.S.nextAvgCPR, effectiveMetric, currency)}를 예상한다. 제한 적용 뒤 실제 성과를 별도로 검토한다`,
                  `The same model projects ${metricLabel} of ${fmtCostMetric(verdict.S.nextAvgCPR, effectiveMetric, currency)} for the plan versus ${fmtCostMetric(verdict.S.prevAvgCPR, effectiveMetric, currency)} at current spend. Review actual performance separately after a limited rollout`,
                )
                : tr(
                  `채널 운영 변수 하나를 개선하면 재배분만 할 때보다 평균 ${metricLabel}가 더 나아질 것이다`,
                  `Improving one channel operating variable should move average ${metricLabel} more than reallocation alone`,
                ),
            metric: metricLabel,
            baseline: summary?.prevAvgCPR != null ? fmtCostMetric(summary.prevAvgCPR, effectiveMetric, currency) : "",
            sourcePeriod: tr(`최근 ${summary?.recentDays || recentDays}일`, `Recent ${summary?.recentDays || recentDays} days`),
            ...(planSnapshot || {}),
            reviewQuestion: verdict.tone === "good"
              ? tr(
                `같은 길이의 실행 기간 뒤 실제 ${metricLabel}가 예상 방향으로 움직였는가?`,
                `After an equally long operating window, did actual ${metricLabel} move in the projected direction?`,
              )
              : verdict.tone === "bad"
                ? tr(
                  `전역 예산 또는 목표를 조정해 다시 계산했을 때 예상 ${metricLabel} 악화가 사라졌는가?`,
                  `After adjusting the global budget or target and rerunning, did the projected ${metricLabel} deterioration disappear?`,
                )
                : tr(
                  `운영 변수 하나를 바꾼 뒤 실제 ${metricLabel}가 현재 기준보다 개선됐는가?`,
                  `After changing one operating variable, did actual ${metricLabel} improve from the baseline?`,
                ),
          }}
          stats={[
            {
              label: tr(`모형 예상 ${metricLabel} · 현재안 → 변경안`, `Modeled ${metricLabel} · current → plan`),
              emphasis: "primary",
              value: `${verdict.S.prevAvgCPR != null ? fmtCostMetric(verdict.S.prevAvgCPR, effectiveMetric, currency) : tr("추정 불가", "Unavailable")} → ${verdict.S.nextAvgCPR != null ? fmtCostMetric(verdict.S.nextAvgCPR, effectiveMetric, currency) : tr("추정 불가", "Unavailable")}`,
              detail: verdict.change != null && Math.abs(verdict.change) >= 0.0005 ? `${verdict.change > 0 ? "+" : "−"}${Math.abs(verdict.change * 100).toFixed(1)}%` : undefined,
            },
            {
              label: tr(`모형 예상 하루 ${unitLabel} · 현재안 → 변경안`, `Modeled ${resultsLabel} per day · current → plan`),
              value: `${verdict.S.prev.results != null ? fmtActionResult(verdict.S.prev.results) : tr("추정 불가", "Unavailable")} → ${verdict.S.next.results != null ? fmtActionResult(verdict.S.next.results) : tr("추정 불가", "Unavailable")}`,
            },
            {
              label: tr(planBudgetPeriod === "monthly" ? "총 월예산" : "총 일예산", planBudgetPeriod === "monthly" ? "Total monthly budget" : "Total daily budget"),
              value: periodCosts.map(value => value == null ? "—" : fmtActionMoney(value)).join(" → "),
              reportValue: reportCosts.join(" → "),
              reportTarget: reportCosts[1],
            },
          ]}
          workbookExport={() => {
            const lastRow = items.length + 1;
            return {
              calculationMode: "hybrid_engine_output",
              calculationTables: [{
                name: "BUDGET_PLAN",
                title: tr("채널별 현재·추천 예산", "Current and recommended budget by channel"),
                note: tr("현재안·변경안은 같은 곡선의 모형 비교입니다. 비용·성과는 엔진 출력이고, 효율·증감·비중은 수식입니다. 관측 성과·단가는 별도 열이며 모형과의 차이는 조정 효과가 아닙니다.", "Current and planned outcomes are compared on the same curve. Spend and outcomes are engine outputs; efficiencies, deltas and shares are formulas. Separate observed columns are not the allocation-effect baseline."),
                rows: [
                  ["channel", "current_daily_cost_input", "current_daily_results_engine", "recommended_daily_cost_engine", "recommended_daily_results_engine", "current_modeled_cost_per_result", "recommended_cost_per_result", "cost_delta", "modeled_result_delta", "recommended_spend_share", "observed_min_daily_cost", "observed_max_daily_cost", "constraint_max_daily_cost", "retained_observations", "low_confidence_hold", "observed_daily_results", "observed_cost_per_result"],
                  ...items.map((item, index) => {
                    const row = index + 2;
                    const history = historyByCh[item.channel] || {};
                    const comparison = predictionComparison.byChannel.get(item.channel);
                    return [
                      item.channel,
                      history.totalCost || 0,
                      comparison?.current.results ?? "",
                      item.cost || 0,
                      comparison?.next.results ?? "",
                      { formula: `=IF(AND(ISNUMBER(C${row}),C${row}>0),B${row}/C${row},"")` },
                      { formula: `=IF(AND(ISNUMBER(E${row}),E${row}>0),D${row}/E${row},"")` },
                      { formula: `=D${row}-B${row}` },
                      { formula: `=IF(AND(ISNUMBER(C${row}),ISNUMBER(E${row})),E${row}-C${row},"")` },
                      { formula: `=IFERROR(D${row}/SUM($D$2:$D$${lastRow}),0)`, numberFormat: "0.0%" },
                      modelsMap.get(item.channel)?.xMin ?? "", modelsMap.get(item.channel)?.xMax ?? "",
                      evidenceLimits.maxSpends[item.channel] ?? "", modelsMap.get(item.channel)?.kept?.length ?? 0,
                      Object.hasOwn(lowConfidenceHolds, item.channel),
                      history.totalResults ?? "", history.avgCPR ?? "",
                    ];
                  }),
                ],
              }, ...allocationCostWorkbook({ groupings: predictionGroupings, metric: effectiveMetric, periodDays: observations.periodDays, locale }), {
                name: "BUDGET_STRATEGIES", title: tr("같은 예산의 두 실행안", "Two strategies at the same budget"),
                rows: [["strategy", "daily_cost", "predicted_results", "cost_per_result", "unallocated", "state"], ...strategyRows.map(row => [row.name, row.cost, row.results, row.cpr, row.unallocated, row.state])],
              }],
              method: {
                name: allocPace === "full" ? "planner-marginal-target" : "planner-marginal-paced",
                version: `budget-planner-${planner.ok ? planner.configSignature : "unavailable"}`,
                assumptions: [tr("채널별 현재값은 선택한 최근 기간의 일평균입니다.", "Current channel values are daily averages over the selected recent window.")],
                limitations: exportLimitations([tr("COST_INPUT의 Cost만 바꾸면 현재 곡선으로 예측합니다. 곡선 재적합과 자동 예산 배분은 사이트에서 실행해야 합니다. 관측 연관 시뮬레이션이며 인과 증분이 아닙니다.", "Changing Cost in COST_INPUT predicts from the current fitted curves. Refit curves and rerun budget allocation on the site. This is an observational simulation, not causal incrementality.")], recipe.export.includeCaveats, locale),
              },
            };
          }}
          // 확인할 점은 본문(할 일 아래)이 말한다. 빨간 "!"는 입력 결측처럼 데이터에 문제가 있을 때만.
          issues={[]}
        />
      ) : resultWorkspace}
      </div>

      <ModalDialog open={plannerSettingsOpen} onClose={() => setPlannerSettingsOpen(false)} hasVisibleTitle scrollFocusedControl overlayClassName="tutorial-overlay" panelClassName="tool-reference-panel">
        <header className="tool-reference-panel__head"><ModalTitle>{tr("자료·곡선 설정", "Data and curve settings")}</ModalTitle><button type="button" className="btn ghost" onClick={() => setPlannerSettingsOpen(false)}>{tr("닫기", "Close")}</button></header>
        <div style={{ display: "grid", gap: "1rem", padding: "1rem" }}>
          <label>{tr("자료 단위", "Observation period")}<select value={observationCadence} onChange={event => setObservationCadence(event.target.value)} aria-label={tr("자료 단위", "Observation period")}><option value="auto">{tr("열 이름에서 자동 확인", "Auto from date column")}</option><option value="daily">{tr("일별", "Daily")}</option><option value="weekly">{tr("주간 합계", "Weekly totals")}</option></select></label>
          <label>{tr("분배 단위", "Grouping")}<select value={groupByPlatform ? "os" : "channel"} onChange={event => setGroupByPlatform(event.target.value === "os")} aria-label={tr("분배 단위", "Grouping")}><option value="os">{tr("OS별로 분리", "Separate operating systems")}</option><option value="channel">{tr("OS를 합산", "Combine operating systems")}</option></select></label>
          <label>{tr("추출 기준일", "Data as-of date")}<input type="date" value={asOfDate || observations.asOfDate} onChange={event => setAsOfDate(event.target.value)} aria-label={tr("추출 기준일", "Data as-of date")} /></label>
          <label>{tr("D7 성숙도", "D7 maturity")}<select value={maturityMode} onChange={event => setMaturityMode(event.target.value)} aria-label={tr("D7 성숙도", "D7 maturity")}><option value="auto">{tr("주간 자료는 성숙 매출만", "Mature revenue for weekly data")}</option><option value="mature">{tr("성숙 매출만", "Mature revenue only")}</option><option value="all">{tr("성숙도 필터 해제", "Do not filter by maturity")}</option></select></label>
          <p>{tr("완료 주는 주 마지막 날이 추출 기준일보다 앞선 경우입니다. D7은 그 마지막 날에서 7일이 더 지난 기간만 사용합니다. 기준일을 모르면 성숙 여부를 판정하지 않습니다.", "A complete week ends before the data as-of date. D7 uses periods whose final day plus seven days is also before that date. Without an as-of date, maturity is unverified.")}</p>
          {Object.entries(excludedCounts).map(([reason, count]) => {
            const labels = { INCOMPLETE_PERIOD: ["진행 중 기간", "Incomplete periods"], IMMATURE_D7: ["D7 관찰 기간 미완료", "Incomplete D7 windows"], D7_AS_OF_MISSING: ["추출 기준일 미확인", "Unverified as-of date"], INVALID_PERIOD_DATE: ["날짜 형식 확인", "Invalid dates"], OVERLAPPING_PERIODS: ["겹치는 주간 관측", "Overlapping weekly observations"], PARTIAL_SELECTED_PERIOD: ["선택 기간에 일부만 포함된 주", "Weeks partly outside the selected dates"], INVALID_MEASUREMENT: ["비용·성과 값 확인", "Invalid cost or outcomes"] };
            return <p key={reason}>{tr(...labels[reason])}: {count}</p>;
          })}
          <label>{tr("곡선 사용 구간", "Curve fitting period")}<select value={regimeMode} onChange={event => setRegimeMode(event.target.value)} aria-label={tr("곡선 사용 구간", "Curve fitting period")}><option value="all">{tr("전체 분석 기간", "Full analysis period")}</option><option value="auto">{tr("변화 후보 이후 자동 선택", "Auto after a change candidate")}</option><option value="manual">{tr("시작일 직접 지정", "Choose start date")}</option></select></label>
          {regimeMode === "manual" && <label>{tr("구간 시작일", "Period start")}<input type="date" value={regimeStart} onChange={event => setRegimeStart(event.target.value)} aria-label={tr("구간 시작일", "Period start")} /></label>}
          <p>{tr("자동 선택은 비슷한 비용에서 효율 패턴이 달라진 후보를 찾습니다. 변경 원인이나 인과 효과를 판정하는 검정이 아닙니다. 기간은 지표를 본 뒤 유리한 결과만 남기기 위해 바꾸지 마세요.", "Auto selection finds efficiency-change candidates at similar costs. It does not test causes or causal impact. Do not change periods merely to retain a favorable result.")}</p>
          {[...modelsMap].filter(([, wrapper]) => wrapper?.regime?.start).map(([name, wrapper]) => <p key={name}>{name}: {wrapper.regime.start} {tr(`이후 관측 ${wrapper.kept.length}개 사용`, `${wrapper.kept.length} observations since this date`)}</p>)}
        </div>
      </ModalDialog>
      <ModalDialog open={methodOpen} onClose={() => setMethodOpen(false)} returnFocusRef={methodTrigger} hasVisibleTitle scrollFocusedControl overlayClassName="tutorial-overlay" panelClassName="tool-reference-panel">
        <header className="tool-reference-panel__head"><ModalTitle>{tr("계산 기준", "Calculation details")}</ModalTitle><button type="button" className="btn ghost" onClick={() => setMethodOpen(false)}>{tr("닫기", "Close")}</button></header>
        <p>{tr(
          "배분은 대상(채널·국가·캠페인)마다 지출→CPR 곡선을 맞춘 뒤, 추가 1원이 만드는 결과(한계효율)가 큰 대상부터 작은 단위로 채웁니다. 계산 순서:",
          "Each target (channel, country or campaign) gets a spend→CPR curve, then budget is filled in small steps into the target whose next unit of spend produces the most results (marginal efficiency). Steps:",
        )}</p>
        <pre style={{ background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: "var(--radius)", padding: "12px", fontSize: "var(--fs-xs)", overflowX: "auto", lineHeight: 1.5 }}>
          <code>{tr(
            `# 1) 요일 효과 걷어내기
CPR_보정 = CPR / 요일계수[요일]      # 곡선 잔차에서 수렴까지 반복 추정

# 2) 대상별 곡선 (Linear·Log·Power·Poly2 중 R² 최고)
CPR(지출) = f(지출)                  # 점이 부족하면 상위 채널 곡선을 지출 규모에 맞춰 차용

# 3) 대상별 상·하한
상한 = min(관측 최대 지출, ∩형 꼭짓점, 현재 × (1 + 하루 증액 한도))
하한 = 현재 × (1 − 하루 감액 한도)
상태 규칙: 관측 밖 지출 → 증액 금지 · 신규 소재 학습 중 → 변경폭 축소
           곡선 없음·저신뢰 → 현재 지출 고정

# 4) 한계효율 그리디 (상·하한 안에서)
다음 1단위 = 결과 증가가 가장 큰 대상`,
            `# 1) Remove day-of-week effects
CPR_adj = CPR / dow_factor[weekday]  # estimated from curve residuals until convergence

# 2) Curve per target (best R² of Linear, Log, Power, Poly2)
CPR(spend) = f(spend)                # sparse targets borrow the parent channel's shape at their own spend scale

# 3) Bounds per target
upper = min(observed max spend, ∩-curve vertex, current × (1 + daily increase limit))
lower = current × (1 − daily decrease limit)
State rules: spend outside history → no increase · new creative learning → narrower change
             no curve or low confidence → hold current spend

# 4) Marginal greedy (within bounds)
next unit = target with the largest gain in results`,
          )}</code>
        </pre>
        <p style={{ marginTop: "1rem" }}>
          {tr(
            "'목표 배분'은 3)의 하루 변경폭 한도만 빼고 같은 계산을 합니다. 성과 예측은 같은 곡선에 요일 계수를 다시 곱해 하루씩 쌓고, 범위는 과거 예측 오차의 분위수로 만듭니다.",
            "Target allocation runs the same calculation without the daily change limit in step 3. The forecast multiplies the day-of-week factor back onto the same curve day by day; its range comes from quantiles of past prediction errors.",
          )}
        </p>
        <div className="callout info" style={{ marginTop: "1rem" }}>
          <div className="ico">i</div>
          <div className="body">
            <strong>{tr("주의", "Note")}</strong>
            <p>{tr(
              "관측된 비용·성과의 관계로 만든 시뮬레이션이며 인과 효과를 보장하지 않습니다. 매체는 효율 좋은 날 더 쓰므로 곡선은 실제 탄력성보다 완만하거나 가파를 수 있습니다. 신규 채널 진입·시장 변화·매체 알고리즘 업데이트 뒤에는 다시 계산하세요.",
              "This is a simulation from observed cost-performance relationships, not a causal guarantee. Platforms spend more on good days, so the curve can be flatter or steeper than the true elasticity. Recalculate after new channels, market shifts or ad-platform algorithm updates.",
            )}</p>
          </div>
        </div>
      </ModalDialog>
      </ToolPageShell>
      </AnalysisExportProvider>
    </div>
  );
}
