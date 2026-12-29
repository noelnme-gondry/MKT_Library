"use client";
import { csvCell } from "@/utils/download";
import { useSavedToolInput } from "@/lib/analysis-settings/useSavedToolInput";
import RecipeBlock from "@/components/ds/RecipeBlock";
import { requirePaidExport } from "@/lib/subscription/paidExport";
import { isDemoData } from "@/lib/dataOrigin";
import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import HelpTip from "@/components/ds/HelpTip";
import PillGroup from "@/components/ds/PillGroup";
import BlockedOptionsNote from "@/components/ds/BlockedOptionsNote";
import Link from "next/link";
import { useAppStore } from "@/store/useDataStore";
import { CREATIVE_FATIGUE, CREATIVE_STATS } from "@/utils/creativeMath";
import { CREATIVE_CONFIG } from "@/utils/creativeConfig";
import { qualifyCreativeAlerts, qualifyCreativeFatigue } from "@/utils/creativeFatigueQuality";
import { twoWayAnova } from "@/utils/factorialAnovaMath";
import { resolveCreativeCopy } from "@/utils/contentDomain";
import { reviewCreativeDaily } from "@/lib/creativeDailyInput";
import { rememberCreative, returningAnalysis } from "@/lib/incrementalityReturn";
import { CHART_THEME } from "@/utils/chartUtils";
import CsvUploader from "@/components/CsvUploader";
import ResultActionCard from "@/components/ds/ResultActionCard";
import nav from "./CreativeReview.module.css";
import { ToolCoreFigure } from "@/components/assistant/ResultCharts";
import { creativeStatusFigure, creativeBuckets } from "@/lib/assistant/coreFigures";
import { analysisBasisIssues } from "@/components/data-import/AnalysisBasisBar";
import DownloadHub from "@/components/ds/DownloadHub";
import ToolTemplateAction from "@/components/ds/ToolTemplateAction";
import { buildResultManifest } from "@/lib/analysis-results/resultManifest";
import { localizedTool } from "@/lib/toolConnections";
import Chart from "@/utils/chartGlobals";
import CreativePredictiveModelPanel from "@/components/tools/CreativePredictiveModelPanel";
import FigurePngButton from "@/components/ds/FigurePngButton";

// EN 번역팩 — domain(performance/content)별 CREATIVE_COPY(ko)를 locale="en"일 때만 오버레이.
// contentDomain.js(SSOT, 5-6/9-6 공용)는 절대 불변 — 여기서 로컬 병합만 수행 (CampaignPvm.jsx PVM_COPY_EN 패턴 동일).
const CREATIVE_COPY_EN = {
  performance: {
    uploaderToolId: "5-6",
    entity: "creative",
    noDataDesc: "Upload creative performance data to analyze fatigue and concepts.",
    heroSub:
      "For each creative (video, image, etc.), see what's working, why it's working, and when it's time to replace it — all in one place.",
    heroJourney: [
      ["1", "Which creatives are winning", "Win-rate · swap velocity · lifespan"],
      ["2", "Which attributes drive performance", "Effect by hook type, format, etc."],
      ["3", "Is any creative fatigued right now", "Fatigue diagnosis · swap timing recommendation"],
      ["4", "What should we test next", "Candidate recommendations based on combination performance"],
    ],
    heroCausationBody:
      "Effects of creative attributes (hook, format, etc.) are estimated using impression-weighted least squares (WLS) and multiple-testing correction (BH). This decomposition includes selection bias from the platform's delivery algorithm, so it should be read as correlation, not causal effect — final confirmation is recommended via the experiment tool (5-4).",
    healthTitle: "Operational Health (Win-rate · Velocity · Lifecycle)",
    healthDescPre: "Three questions to check if creative operations are healthy — how often new creatives ",
    healthDescS1: "win (Win-rate)",
    healthDescS2: "get swapped (Velocity)",
    healthDescS3: "survive (Lifecycle)",
    statCtrLabel: "Share of creatives with good clicks (CTR Win-rate)",
    statCtrTitle: "Share of creatives that beat the median CTR of other creatives",
    statCvrLabel: "Share of creatives with good conversion (CVR Win-rate)",
    statCvrTitle: "Share of creatives that beat the median CVR of other creatives",
    statSpendLabel: "Spend share on winning creatives",
    statSpendHint: "Spend share on CTR-winning creatives",
    statVelLabel: "New creatives launched per week (Velocity)",
    statVelTitle: "Average number of newly appearing creatives per week",
    statLifeLabel: "Average lifespan of a creative",
    statFatLabel: "Share of fatigued creatives (Fatigue)",
    statFatTitle: "Share of creatives diagnosed as fatigued (declining performance)",
    healthCalloutT1: "If well below 50%, creative planning hit-rate is low — diversify concepts (see §9 next-test recommendations).",
    healthCalloutS2: "New creatives launched per week",
    healthCalloutT2: " — if too low, you can't keep up with fatiguing creatives (benchmark: 20–30% of active creatives / week).",
    healthCalloutS3: "Spend share on winning creatives",
    healthCalloutT3: " — if low, budget isn't flowing to your best creatives.",
    metricsTitle: "Creative Performance Table",
    metricsDesc: "See raw metrics like impressions, clicks, installs alongside computed efficiency metrics like CTR, CVR, cost per install. Hover over abbreviations for definitions.",
    filterActiveLabel: "Concept Matrix filter applied:",
    colCreativeId: "Creative ID",
    decomposeDescPre: "How creative attributes like hook type, message concept, and format ",
    decomposeBiasSource: "platform algorithm",
    decomposeUnavailBody: "Missing creative attribute column mapping (hook_type, format, etc.) or insufficient rows (need 30+).",
    fatigueTitle: "Creative Fatigue Diagnosis (Fatigue Detection)",
    fatigueDesc: (total, count) => `${total} creatives analyzed · ${count} fatigued`,
    fatiguedBadge: "Fatigued",
    fatigueEmpty: "No fatigued creatives detected (healthy)",
    fatigueAlertTitle: "Fatigue Alert (Ad Fatigue Alert)",
    fatigueAlertDesc: (total, alertNow) => `${total} creatives analyzed · ${alertNow} alerting now`,
    fatigueAlertEmpty: (minDays) => `No analyzable creatives (running period under ${minDays} days)`,
    plannerTitle: "Swap Schedule Recommendation (Auto-Planner)",
    plannerDesc: "Enter how many new creatives you can produce per week, and we'll automatically assign the most urgently fatigued creatives to swap weeks.",
    plannerVelocityLabel: "New creatives supplied per week",
    plannerStatUrgentLabel: "Urgent swaps needed",
    plannerStatUrgentTitle: "Number of creatives classified as alerting now or at imminent risk",
    plannerStatWeeksTitle: "Time needed to swap all urgent creatives at the current supply rate",
    plannerStatRecLabel: "Recommended weekly swap rate",
    plannerStatRecTitle: "New creatives needed per week to clear the urgent backlog within 1 week",
    plannerUndersupplyBody: (u, v, r) =>
      `There are ${u} creatives needing urgent swap, but the current weekly supply (${v}) can't clear them within 1 week. Increase supply to ${r}+/week or delay swapping lower-urgency creatives.`,
    plannerOkBody: (v) => `Current supply (${v}/week) is enough to clear the urgent backlog.`,
    plannerGanttTitle: (weeks) => `Swap Timeline (Gantt) — next ${weeks} weeks`,
    plannerFootnote: "Swap order is [alerting now first → soonest to reach risk → highest fatigue score], allocated to weeks at the entered per-week rate.",
    plannerEmpty: "No creatives need swapping.",
    matrixDesc1: "Cross two creative attributes to see at a glance which combinations are proven and which need more testing. Click a cell to filter §3's performance table to that combination.",
  },
  content: {
    uploaderToolId: "9-6",
    entity: "content",
    noDataDesc: "Upload content performance data to analyze freshness decline and response decay.",
    heroSub:
      "For each piece of content (article, video, post, etc.), see what's working, why it's working, and when it's time to publish something new — all in one place.",
    heroJourney: [
      ["1", "Which content is resonating", "Win-rate · publishing pace · lifespan"],
      ["2", "Which attributes drive performance", "Effect by hook type, format, etc."],
      ["3", "Is any content losing freshness right now", "Freshness decline diagnosis · republish timing recommendation"],
      ["4", "What should we test next", "Candidate recommendations based on combination performance"],
    ],
    heroCausationBody:
      "Effects of content attributes (hook type, format, etc.) are estimated using impression-weighted least squares (WLS) and multiple-testing correction (BH). This decomposition includes selection bias from the delivery/recommendation algorithm, so it should be read as correlation, not causal effect — final confirmation is recommended via the experiment tool (5-4).",
    healthTitle: "Content Operational Health (Win-rate · Publishing Pace · Lifecycle)",
    healthDescPre: "Three questions to check if content operations are healthy — how often new content ",
    healthDescS1: "resonates (Win-rate)",
    healthDescS2: "gets published (Velocity)",
    healthDescS3: "survives (Lifecycle)",
    statCtrLabel: "Share of content with good clicks (CTR Win-rate)",
    statCtrTitle: "Share of content that beats the median CTR of other content",
    statCvrLabel: "Share of content with good conversion (CVR Win-rate)",
    statCvrTitle: "Share of content that beats the median CVR of other content",
    statSpendLabel: "Spend share on winning content",
    statSpendHint: "Spend share on CTR-leading content",
    statVelLabel: "New content published per week (Velocity)",
    statVelTitle: "Average number of newly published content pieces per week",
    statLifeLabel: "Average lifespan of a piece of content",
    statFatLabel: "Share of content losing freshness (Freshness)",
    statFatTitle: "Share of content diagnosed as aging (declining response)",
    healthCalloutT1: "If well below 50%, content planning hit-rate is low — diversify concepts (see §9 next-test recommendations).",
    healthCalloutS2: "New content published per week",
    healthCalloutT2: " — if too low, you can't keep up with content losing freshness (benchmark: 20–30% of active content / week).",
    healthCalloutS3: "Spend share on winning content",
    healthCalloutT3: " — if low, budget isn't flowing to your best content.",
    metricsTitle: "Content Performance Table",
    metricsDesc: "See raw metrics like impressions, clicks, conversions alongside computed efficiency metrics like CTR, CVR, cost per conversion. Hover over abbreviations for definitions.",
    filterActiveLabel: "Concept Matrix filter applied:",
    colCreativeId: "Content ID",
    decomposeDescPre: "How content attributes like hook type, message angle, and format ",
    decomposeBiasSource: "delivery/recommendation algorithm",
    decomposeUnavailBody: "Missing content attribute column mapping (hook_type, format, etc.) or insufficient rows (need 30+).",
    fatigueTitle: "Content Freshness Decline Diagnosis (Response Decay Detection)",
    fatigueDesc: (total, count) => `${total} pieces analyzed · ${count} losing freshness`,
    fatiguedBadge: "Aging",
    fatigueEmpty: "No content losing freshness detected (healthy)",
    fatigueAlertTitle: "Freshness Decline Alert (Content Fatigue Alert)",
    fatigueAlertDesc: (total, alertNow) => `${total} pieces analyzed · ${alertNow} alerting now`,
    fatigueAlertEmpty: (minDays) => `No analyzable content (publishing period under ${minDays} days)`,
    plannerTitle: "Publishing Schedule Recommendation (Auto-Planner)",
    plannerDesc: "Enter how many new pieces you can produce per week, and we'll automatically assign the most urgently aging content to republish weeks.",
    plannerVelocityLabel: "New content published per week",
    plannerStatUrgentLabel: "Urgent republish needed",
    plannerStatUrgentTitle: "Number of content pieces classified as alerting now or at imminent risk",
    plannerStatWeeksTitle: "Time needed to swap all urgent content at the current publishing rate",
    plannerStatRecLabel: "Recommended weekly publishing rate",
    plannerStatRecTitle: "New content needed per week to clear the urgent backlog within 1 week",
    plannerUndersupplyBody: (u, v, r) =>
      `There are ${u} pieces needing urgent republish, but the current weekly publishing rate (${v}) can't clear them within 1 week. Increase to ${r}+/week or delay republishing lower-urgency content.`,
    plannerOkBody: (v) => `Current publishing rate (${v}/week) is enough to clear the urgent backlog.`,
    plannerGanttTitle: (weeks) => `Publishing Timeline (Gantt) — next ${weeks} weeks`,
    plannerFootnote: "Publishing order is [alerting now first → soonest to reach risk → highest freshness-decline score], allocated to weeks at the entered per-week rate.",
    plannerEmpty: "No content needs republishing.",
    matrixDesc1: "Cross two content attributes to see at a glance which combinations are proven and which need more testing. Click a cell to filter §3's performance table to that combination.",
  },
};

function localizeCreativeCopy(domain, locale) {
  const ko = resolveCreativeCopy(domain);
  if (locale !== "en") return ko;
  const en = CREATIVE_COPY_EN[domain] || CREATIVE_COPY_EN.performance;
  return { ...ko, ...en };
}

// 영문 보조명은 한 덩어리로 이동시킨다. 카드 폭이 좁으면 "(CTR Win-rate)" 전체가
// 다음 줄로 내려가고, CTR / WIN-RATE처럼 어색하게 쪼개지지 않는다.
function renderStatLabel(label) {
  const text = String(label || "");
  const metaStart = text.lastIndexOf(" (");
  if (metaStart < 0 || !text.endsWith(")")) return text;
  return <>{text.slice(0, metaStart)} <span className="ab-stat-label__meta">{text.slice(metaStart + 1)}</span></>;
}

// 소재 분석 설정 (index.html CREATIVE_CONFIG 이식 — 순수 config, 엔진에 파라미터로 주입)
// Concept Matrix 셀 status → 색·라벨 (index.html renderCreativeMatrix 이식)
const MATRIX_STATUS_COLOR = {
  validated: "rgba(34,197,94,0.20)",
  promising: "rgba(251,191,36,0.20)",
  insufficient: "rgba(248,113,113,0.12)",
  empty: "rgba(255,255,255,0.03)",
};
const MATRIX_STATUS_LABEL = {
  ko: { validated: "충분히 관측", promising: "유망", insufficient: "부족", empty: "미관측" },
  en: { validated: "Enough data", promising: "Promising", insufficient: "Insufficient", empty: "Unobserved" },
};

// Next-Test 유형 아이콘·라벨 (index.html renderCreativeNextTest 이식)
const NEXT_TEST_ICON = { explore: "○", exploit: "●", kill: "✕" };
const NEXT_TEST_LABEL = {
  ko: { explore: "탐색", exploit: "최적화", kill: "제거" },
  en: { explore: "Explore", exploit: "Exploit", kill: "Kill" },
};

// Auto-Planner 긴급도 색·라벨 (index.html renderCreativeAutoPlanner 이식)
const URGENCY_COLOR = { urgent: "#f87171", soon: "#fbbf24", planned: "#60a5fa" };
const URGENCY_LABEL = {
  ko: { urgent: "긴급", soon: "곧", planned: "예정" },
  en: { urgent: "Urgent", soon: "Soon", planned: "Planned" },
};

// Next-test 가설 생성 (index.html generateNextTestHypotheses page-level 이식)
function generateNextTestHypotheses(matrix, decompose, locale = "ko") {
  const tr = (ko, en) => (locale === "en" ? en : ko);
  const hyps = [];
  for (const row of matrix.grid) {
    for (const cell of row) {
      if (cell.status === "empty") {
        hyps.push({
          type: "explore",
          cell: `${cell.row} × ${cell.col}`,
          arms: 2,
          rationale: tr("관측 데이터 없음 — 신규 컨셉 탐색", "No observed data — explore a new concept"),
          sampleSize: CREATIVE_STATS.sampleSize({ p0: 0.02, mde: 0.005 }) || 5000,
          gates: ["impressions ≥ minImpressions × 3", "stage 1 CTR p < 0.05"],
        });
      } else if (cell.status === "promising" && cell.ctr) {
        hyps.push({
          type: "exploit",
          cell: `${cell.row} × ${cell.col}`,
          arms: 2,
          rationale: tr(
            `n=${cell.n}, 추가 변형으로 효과 확정 필요`,
            `n=${cell.n}, needs additional variants to confirm the effect`,
          ),
          sampleSize:
            CREATIVE_STATS.sampleSize({
              p0: cell.ctr || 0.02,
              mde: (cell.ctr || 0.02) * 0.2,
            }) || 5000,
          gates: ["BH-adjusted p < 0.05", "P(B>A) ≥ 0.95"],
        });
      }
    }
  }
  for (const [m, res] of Object.entries(decompose || {})) {
    for (const e of res.effects || []) {
      if (e.pAdj < 0.05 && e.coef < 0) {
        hyps.push({
          type: "kill",
          cell: `${e.factor}=${e.level}`,
          arms: 0,
          rationale: tr(
            `${m} 음의 효과 (β=${e.coef.toFixed(4)}, p=${e.pAdj.toFixed(4)})`,
            `${m} negative effect (β=${e.coef.toFixed(4)}, p=${e.pAdj.toFixed(4)})`,
          ),
          gates: [tr("다음 라운드에서 해당 attribute 제외", "Exclude this attribute in the next round")],
        });
      }
    }
  }
  return hyps.slice(0, CREATIVE_CONFIG.test.batchSize);
}

// 운영 건강도 (Win-rate·Velocity·라이프사이클) 계산 — index.html renderCreativeVelocity 이식
function computeCreativeHealth(metrics, fatigue, rows) {
  if (!metrics || !metrics.length) return null;
  const minImp = CREATIVE_CONFIG.minImpressions;
  const median = (arr) => {
    const v = arr.filter((x) => x != null && isFinite(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  };
  const elig = metrics.filter((m) => (m.impressions || 0) >= minImp);
  const medCtr = median(elig.map((m) => m.ctr));
  const medCvr = median(elig.map((m) => m.cvr));
  const ctrWinners = elig.filter(
    (m) => m.ctr != null && medCtr != null && m.ctr > medCtr,
  );
  const cvrWinners = elig.filter(
    (m) => m.cvr != null && medCvr != null && m.cvr > medCvr,
  );
  const totalSpend = metrics.reduce((s, m) => s + (m.spend || 0), 0);
  const winnerSpend = ctrWinners.reduce((s, m) => s + (m.spend || 0), 0);

  const withLife = (fatigue || []).filter((f) => f.lifespanDays != null);
  const avgLife = withLife.length
    ? withLife.reduce((s, f) => s + f.lifespanDays, 0) / withLife.length
    : null;
  const fatiguedN = (fatigue || []).filter((f) => f.fatigued).length;

  // Velocity: creative_id별 첫 등장일 → ISO주별 신규 소재 수
  const firstDate = new Map();
  for (const r of rows) {
    if (!r.creative_id || !r.date) continue;
    const cur = firstDate.get(r.creative_id);
    if (!cur || r.date < cur) firstDate.set(r.creative_id, r.date);
  }
  const weekCount = new Map();
  for (const d of firstDate.values()) {
    const wk = CREATIVE_STATS.isoWeek(d);
    weekCount.set(wk, (weekCount.get(wk) || 0) + 1);
  }
  const weeks = [...weekCount.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const avgPerWeek = weeks.length
    ? [...weekCount.values()].reduce((a, b) => a + b, 0) / weeks.length
    : 0;

  return {
    minImp,
    medCvr,
    eligN: elig.length,
    ctrWinnersN: ctrWinners.length,
    cvrWinnersN: cvrWinners.length,
    winnerSpend,
    totalSpend,
    avgPerWeek,
    weeksN: weeks.length,
    avgLife,
    fatiguedN,
    fatigueN: (fatigue || []).filter((row) => row.qualityStatus === "reviewable").length,
  };
}

// decompose 지표별 표시 메타 (index.html decomposeMetricMeta 이식 — ctr/cvr만). locale별 desc/단위 분기.
function buildDecomposeMeta(locale = "ko") {
  const en = locale === "en";
  return {
  ctr: {
    label: "CTR",
    desc: en ? "click-through rate (CTR)" : "클릭률(CTR)",
    weightLabel: en ? "impressions" : "노출수(impressions)",
    betterWhenHigher: true,
    axisUnit: "%p",
    chartScale: (v) => v * 100,
    axisTick: (v) => v.toFixed(2) + "%p",
    fmtVal: (v) =>
      v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "") + (v * 100).toFixed(2) + "%p",
  },
  cvr: {
    label: "CVR",
    desc: en ? "conversion rate (CVR)" : "전환율(CVR)",
    weightLabel: en ? "clicks" : "클릭수(clicks)",
    betterWhenHigher: true,
    axisUnit: "%p",
    chartScale: (v) => v * 100,
    axisTick: (v) => v.toFixed(2) + "%p",
    fmtVal: (v) =>
      v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "") + (v * 100).toFixed(2) + "%p",
  },
  cpa: {
    label: "CPA",
    desc: en ? "cost per acquisition (CPA)" : "획득당 비용(CPA)",
    weightLabel: en ? "actions" : "액션수(actions)",
    betterWhenHigher: false,
    axisUnit: en ? "KRW" : "원",
    chartScale: (v) => v,
    axisTick: (v) => Math.round(v).toLocaleString(),
    fmtVal: (v) =>
      v == null || !isFinite(v)
        ? "—"
        : (v >= 0 ? "+" : "−") + Math.round(Math.abs(v)).toLocaleString() + (en ? " KRW" : "원"),
  },
  roas: {
    label: "ROAS",
    desc: en ? "return on ad spend (ROAS)" : "광고비 대비 매출(ROAS)",
    weightLabel: en ? "spend" : "지출액(spend)",
    betterWhenHigher: true,
    axisUnit: en ? "x" : "배",
    chartScale: (v) => v,
    axisTick: (v) => v.toFixed(2),
    fmtVal: (v) =>
      v == null || !isFinite(v)
        ? "—"
        : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(3) + (en ? "x" : "배"),
  },
  };
}

function decomposeEffectIsGood(coef, meta) {
  return meta.betterWhenHigher ? coef > 0 : coef < 0;
}

// 결정론 hash (FNV-1a 32-bit) — snapshotHash 생성용 (index.html creativeHashStr 이식).
function creativeHashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

// §3 지표 CSV export (index.html exportCreativeMetricsCSV 이식 — BOM + q() 이스케이프).
function exportCreativeMetricsCSV(metrics, snapshotHash, version, locale = "ko") {
  if (typeof document === "undefined" || !metrics || !metrics.length) return;
  const lines = [
    locale === "en" ? `# Creative Analysis · Metrics Export` : `# 소재 분석 · Metrics Export`,
    `# Generated,${new Date().toISOString()}`,
    `# Snapshot,${snapshotHash}`,
    `# Config version,${version}`,
    "",
    "creative_id,channel,campaign_id,days,impressions,clicks,installs,actions,spend,ctr,cvr,ipm,cpi,cpa,hook_rate,completion,roas,hook_type,message_angle,first_3s,format,has_text_overlay,cta_style,duration_bucket",
  ];
  for (const m of metrics) {
    lines.push(
      [
        m.creative_id,
        m.channel || "",
        m.campaign_id || "",
        m.days,
        m.impressions,
        m.clicks,
        m.installs,
        m.actions,
        m.spend,
        m.ctr != null ? m.ctr.toFixed(6) : "",
        m.cvr != null ? m.cvr.toFixed(6) : "",
        m.ipm != null ? m.ipm.toFixed(4) : "",
        m.cpi != null ? m.cpi.toFixed(2) : "",
        m.cpa != null ? m.cpa.toFixed(2) : "",
        m.hook_rate != null ? m.hook_rate.toFixed(6) : "",
        m.completion != null ? m.completion.toFixed(6) : "",
        m.roas != null ? m.roas.toFixed(4) : "",
        m.hook_type || "",
        m.message_angle || "",
        m.first_3s || "",
        m.format || "",
        m.has_text_overlay || "",
        m.cta_style || "",
        m.duration_bucket || "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  const blob = new Blob(["﻿" + lines.join("\r\n") + "\r\n"], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `creative_metrics_${snapshotHash}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 0);
}

function fmtNum(v, d = 4) {
  return v == null || !isFinite(v) ? "—" : v.toFixed(d);
}
function fmtPct(v) {
  return v == null || !isFinite(v) ? "—" : (v * 100).toFixed(2) + "%";
}
function fmtPctDay(v, locale = "ko") {
  return v == null || !isFinite(v)
    ? "—"
    : (v >= 0 ? "+" : "") + (v * 100).toFixed(2) + (locale === "en" ? "%/day" : "%/일");
}

function focusCreativeItem(id) {
  window.requestAnimationFrame(() => {
    const item = document.getElementById(id);
    if (!item || item.closest("[hidden]")) return;
    item.focus({ preventScroll: true });
    item.scrollIntoView?.({ block: id === "creative-test-list" ? "start" : "center", inline: "nearest", behavior: "instant" });
  });
}

export default function CreativeAnalyzer({ domain = "performance", locale = "ko" } = {}) {
  // CREATIVE_COPY[domain]은 모듈 상수라 매 렌더 동일 참조. performance=기존 문자열
  // 그대로(byte-동일), content=콘텐츠 도메인 라벨. 엔진·CSV 필드명은 불변(§12.21).
  // locale은 domain과 독립 축 — domain(퍼포먼스/콘텐츠 리라벨)과 절대 혼용하지 말 것.
  const C = localizeCreativeCopy(domain, locale);
  const tr = useCallback((ko, en) => (locale === "en" ? en : ko), [locale]);
  // 엔진(creativeMath, §2.1 불변)이 반환하는 한국어 진단 문자열(dropped·diag.error)을
  // EN일 때만 렌더층에서 치환. 엣지(다중공선·특이행렬·데이터부족)에서만 노출.
  const localizeEngineMsg = (s) => (locale !== "en" ? s : String(s ?? "")
    .replace("데이터 부족 (<30 row)", "Insufficient data (<30 rows)")
    .replace("campaign_id와 완전 공선 — 분산 0", "perfectly collinear with campaign_id — zero variance")
    .replace("행렬 특이값 — control 매핑 부족", "Singular matrix — insufficient control mapping")
    .replace("데이터 부족", "Insufficient data")
    .replace("추정 불가", "Cannot estimate")
    .replace("행렬 특이값", "Singular matrix")
    .replace("악화 추세 없음", "No worsening trend")
    .replace(/horizon\((\d+)일\) 밖/, "outside horizon ($1d)")
    .replace("추세 외삽", "Trend extrapolation"));
  const decMetaAll = useMemo(() => buildDecomposeMeta(locale), [locale]);
  const csvData = useAppStore((state) => state.csvData);
  const [metric, setMetric] = useSavedToolInput("9-6", "metric", "ctr");
  const [activeProblem, setActiveProblem] = useSavedToolInput("9-6", "activeProblem", "swaps");
  // 탭 계약(product-ssot §6.1): 화살표·Home·End로 이동하고 선택 항목만 tab 순서에 남는다.
  // 이 도구만 계약이 통째로 빠져 있어 마우스로만 조작할 수 있었다(D-09).
  const onProblemKeyDown = useCallback((event, currentId, ids) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = ids.indexOf(currentId);
    const nextIndex = event.key === "Home"
      ? 0
      : event.key === "End"
        ? ids.length - 1
        : (current + (event.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length;
    const nextId = ids[nextIndex];
    setActiveProblem(nextId);
    window.requestAnimationFrame(() => document.getElementById(`creative-problem-tab-${nextId}`)?.focus());
  }, [setActiveProblem]);
  // §8 Concept Matrix 셀 클릭 → §2 성과표 필터 (index CREATIVE_STATE.selectedCell)
  const [selectedCell, setSelectedCell] = useState(null); // {row, col} | null
  // §7 Auto-Planner: 주당 신규 소재 공급량 + Gantt 표시 주수
  const [weeklyVelocity, setWeeklyVelocity] = useSavedToolInput("9-6", "weeklyVelocity",
    CREATIVE_CONFIG.autoPlanner.defaultWeeklyVelocity,
  );
  const ganttWeeks = 8;

  const fatigueChartRef = useRef(null);
  const conceptChartRef = useRef(null);
  const chartInstances = useRef({});

  const hasRawData = csvData?.raw?.length > 0;
  const analyzed = useAppStore((state) => state.isGroupAnalyzed(C.uploaderToolId));
  const checked = useMemo(() => hasRawData ? reviewCreativeDaily(csvData, locale) : null, [csvData, hasRawData, locale]);
  const hasData = analyzed && Boolean(checked?.rows);
  const validateImport = data => {
    const review = reviewCreativeDaily(data, locale);
    if (!hasData && review.missing) return null;
    if (!review.error) return {demo:review.demo};
    return (hasData ? tr("새 파일은 적용하지 않았습니다. 기존 결과를 유지합니다. ", "New file rejected. Previous results are unchanged. ") : "") + review.error;
  };
  const uploader = <CsvUploader toolId={C.uploaderToolId} analyticsToolId="9-6" locale={locale}
    validateImport={validateImport} mappedInputError={checked?.error} />;
  const project = useAppStore(state => state.activeProjectId);
  const source = useAppStore(state => state.csvGroups.creative?.raw);
  const [returnVisit] = useState(() => returningAnalysis(source, project, locale, "9-6"));
  const restored = useRef(false);
  useEffect(() => {
    if (!hasData || restored.current || !returnVisit || returnVisit !== returningAnalysis(csvData.raw, project, locale, "9-6")) return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector("#tab-creative [data-project-return]");
      if (!target) return;
      restored.current = true;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center",behavior:"instant"});
    });
    return () => cancelAnimationFrame(frame);
  }, [hasData, csvData, project, locale, returnVisit]);

  // 매핑된 표준 필드 키 감지 (§8: 없는 컬럼은 하위 분석 숨김, crash X)
  const mappedKeys = useMemo(
    () =>
      new Set(
        Object.values(csvData?.mapping || {}).filter((v) => v && v !== "__ignore__"),
      ),
    [csvData],
  );
  const hasCvrInputs = mappedKeys.has("clicks") && mappedKeys.has("installs");
  // CPA=spend/actions, ROAS=revenue_d7/spend — 각자 분모 컬럼 매핑돼야 의미. spend는 cost 별칭.
  const hasSpend = mappedKeys.has("spend") || mappedKeys.has("cost");
  const hasCpaInputs = hasSpend && mappedKeys.has("actions");
  const hasRoasInputs = hasSpend && mappedKeys.has("revenue_d7");

  // === REAL 엔진 파이프라인 (index.html buildCreativeCache 이식) ===
  const analysis = useMemo(() => {
    if (!hasData) return null;
    const cleanRows = checked.rows;
    const metrics = CREATIVE_STATS.deriveMetrics(cleanRows);

    // 소재 속성 컬럼 자동 감지
    const activeAttrs = [
      "hook_type",
      "message_angle",
      "first_3s",
      "format",
      "has_text_overlay",
      "cta_style",
      "duration_bucket",
    ].filter((a) => cleanRows.some((r) => r[a] != null && r[a] !== ""));

    // WLS 속성별 효과 분해 (ctr/cvr, 데이터 있을 때만)
    const decompose = {};
    if (activeAttrs.length > 0 && cleanRows.length >= 30) {
      for (const m of CREATIVE_CONFIG.decompose.metrics) {
        decompose[m] = CREATIVE_STATS.decompose(
          cleanRows,
          { metric: m, attributes: activeAttrs },
          CREATIVE_CONFIG,
        );
      }
    }

    const fatigue = qualifyCreativeFatigue(CREATIVE_STATS.fatigueDetect(cleanRows, "ctr", CREATIVE_CONFIG), metrics, CREATIVE_CONFIG.minImpressions);
    const fatigueAlerts = qualifyCreativeAlerts(CREATIVE_FATIGUE.buildAlerts(
      cleanRows, CREATIVE_CONFIG.fatigueAlert,
    ), fatigue);
    const fatigueRisk = CREATIVE_FATIGUE.buildRiskAnalysis(
      cleanRows,
      CREATIVE_CONFIG.fatigueRisk,
    );

    // §2 운영 건강도 (Win-rate · Velocity · 라이프사이클)
    const health = computeCreativeHealth(metrics, fatigue, cleanRows);

    // §8 Concept Matrix (기본 axes message_angle × format) — 양 축 매핑 시에만
    const axesCfg = CREATIVE_CONFIG.matrix;
    const hasRow = metrics.some((m) => m[axesCfg.rows]);
    const hasCol = metrics.some((m) => m[axesCfg.cols]);
    const matrix =
      hasRow && hasCol
        ? CREATIVE_STATS.conceptMatrix(metrics, axesCfg, CREATIVE_CONFIG)
        : null;

    // §8.1 조합 상호작용 검정 — Concept Matrix는 칸 평균만 보여준다. "이 앵글이
    // 이 포맷에서만 잘 먹히나"는 상호작용 항이 있어야 답할 수 있고, 주효과만 보고
    // 조합을 추천하면 A는 영상에서·B는 이미지에서 좋은 경우를 뭉갠다.
    // WLS decompose(연관 추정)는 그대로 두고, 판정용 검정만 추가한다.
    const interactionMetric = CREATIVE_CONFIG.decompose.metrics.find((metric) =>
      metrics.some((row) => Number.isFinite(row?.[metric])));
    const interactionRows = interactionMetric
      ? metrics.filter((row) => Number.isFinite(row?.[interactionMetric]) && row?.[axesCfg.rows] && row?.[axesCfg.cols])
      : [];
    const conceptInteraction = matrix && interactionRows.length
      ? {
        metric: interactionMetric,
        ...twoWayAnova({
          y: interactionRows.map((row) => row[interactionMetric]),
          factorA: interactionRows.map((row) => row[axesCfg.rows]),
          factorB: interactionRows.map((row) => row[axesCfg.cols]),
          nameA: axesCfg.rows,
          nameB: axesCfg.cols,
        }),
      }
      : null;

    // §9 다음 테스트 후보 (matrix 기반)
    const nextTest = matrix ? generateNextTestHypotheses(matrix, decompose, locale) : null;

    // 결정론 snapshot hash (매핑 시그 + 행 수 + config version) — export/칩 표시용.
    const mapping = csvData?.mapping || {};
    const sig = Object.entries(mapping)
      .map(([k, v]) => `${k}:${v}`)
      .sort()
      .join("|");
    const snapshotHash = creativeHashStr(
      `${sig}|${cleanRows.length}|cfg:${CREATIVE_CONFIG.version}`,
    );

    return {
      cleanRows,
      metrics,
      activeAttrs,
      decompose,
      conceptInteraction,
      fatigue,
      fatigueAlerts,
      fatigueRisk,
      health,
      matrix,
      nextTest,
      snapshotHash,
    };
  }, [csvData, hasData, locale, checked]);

  // §7 Auto-Planner: weeklyVelocity(state)만 바뀌면 재계산 — 무거운 analysis는 재실행 X
  const autoPlan = useMemo(() => {
    if (!analysis?.fatigueAlerts.some(row => Number.isFinite(row.score))) return null;
    return CREATIVE_FATIGUE.buildPlan(
      analysis.fatigueAlerts,
      weeklyVelocity,
      CREATIVE_CONFIG.autoPlanner,
    );
  }, [analysis, weeklyVelocity]);

  // decompose 결과가 없는 지표로 토글돼 있으면 ctr로 폴백
  const curMetricKey =
    analysis && analysis.decompose[metric] ? metric : "ctr";
  const curDecompose = analysis ? analysis.decompose[curMetricKey] : null;

  // === 차트 렌더 (REAL 데이터) ===
  useEffect(() => {
    if (!hasData || !analysis) return;

    if (chartInstances.current["fatigue"]) chartInstances.current["fatigue"].destroy();
    if (chartInstances.current["concept"]) chartInstances.current["concept"].destroy();

    // 1. Fatigue Decay Chart — 하락률 상위 5개 fatigued 소재의 일별 rolling CTR
    if (fatigueChartRef.current) {
      const fatigued = (analysis.fatigue || [])
        .filter((f) => f.fatigued)
        .sort((a, b) => b.dropPct - a.dropPct)
        .slice(0, 5);

      if (fatigued.length) {
        // Use the same creative × date aggregation as fatigueDetect for multi-channel rows.
        const byId = CREATIVE_FATIGUE.mergeCreativeDaily(analysis.cleanRows);
        const W = CREATIVE_CONFIG.fatigue.decayWindow;
        // CHART_THEME.colors는 getCssVar 기반 getter라 테마 전환 시
        // refreshMountedChartThemes가 갱신한다. 하드코딩 배열은 다크 톤에 고정됐다(감사 P1-14).
        const palette = CHART_THEME.colors;
        const datasets = [];
        const allDateSet = new Set();
        fatigued.forEach((f, idx) => {
          const series = byId.get(f.creative_id) || [];
          const vals = series.map((r) => CREATIVE_STATS.safeDiv(r.clicks, r.impressions));
          const rolling = vals.map((_, i) => {
            const start = Math.max(0, i - W + 1);
            const slice = vals
              .slice(start, i + 1)
              .filter((v) => v != null && isFinite(v));
            return slice.length
              ? (slice.reduce((a, b) => a + b, 0) / slice.length) * 100
              : null;
          });
          series.forEach((s) => allDateSet.add(s.date));
          const color = palette[idx % palette.length];
          datasets.push({
            label: `${String(f.creative_id).slice(0, 16)}`,
            data: series.map((s, i) => ({ x: s.date, y: rolling[i] })),
            borderColor: color,
            backgroundColor: color + "30",
            borderWidth: 1.8,
            pointRadius: 1.5,
            tension: 0.25,
          });
        });
        const labels = [...allDateSet].sort();
        chartInstances.current["fatigue"] = new Chart(fatigueChartRef.current, {
          type: "line",
          data: { labels, datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            parsing: false,
            plugins: {
              legend: { labels: { font: { size: 11 } } },
              tooltip: {
                callbacks: {
                  label: (c) =>
                    `${c.dataset.label}: ${c.parsed.y != null ? c.parsed.y.toFixed(2) + "%" : "—"}`,
                },
              },
            },
            scales: {
              x: { type: "category", ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
              y: { title: { display: true, text: "7d Rolling CTR (%)" } },
            },
          },
        });
      }
    }

    // 2. Forest Plot — decompose β + 95% CI (REAL)
    if (conceptChartRef.current && curDecompose && (curDecompose.effects || []).length) {
      const meta = decMetaAll[curMetricKey] || decMetaAll.ctr;
      const eff = [...curDecompose.effects].sort((a, b) => a.pAdj - b.pAdj);
      const sc = meta.chartScale;
      const labels = eff.map((e) => `${e.factor} = ${String(e.level).slice(0, 16)}`);
      const barData = eff.map((e) => [sc(e.ciLow), sc(e.ciHigh)]);
      const barColors = eff.map((e) => {
        if (e.pAdj < 0.05)
          return decomposeEffectIsGood(e.coef, meta) ? CHART_THEME.success + "AA" : CHART_THEME.danger + "AA";
        return "rgba(150,150,150,0.4)";
      });
      const pointData = eff.map((e, i) => ({ x: sc(e.coef), y: i }));

      chartInstances.current["concept"] = new Chart(conceptChartRef.current, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              type: "bar",
              label: "95% CI",
              data: barData,
              backgroundColor: barColors,
              borderWidth: 0,
              barThickness: 16,
            },
            {
              type: "scatter",
              label: tr("β (효과)", "β (effect)"),
              data: pointData,
              backgroundColor: CHART_THEME.textPrimary,
              borderColor: CHART_THEME.text,
              pointRadius: 4,
              pointHoverRadius: 6,
            },
          ],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { labels: { font: { size: 11 } } },
            tooltip: {
              callbacks: {
                label: (c) => {
                  const e = eff[c.dataIndex];
                  if (!e) return "";
                  return `β=${meta.fmtVal(e.coef)} · CI=[${meta.fmtVal(e.ciLow)}, ${meta.fmtVal(e.ciHigh)}] · BH-p=${e.pAdj.toFixed(4)} · n=${e.n}`;
                },
              },
            },
          },
          scales: {
            x: {
              title: {
                display: true,
                text: tr(
                  `${meta.label} 효과 (${meta.axisUnit}, 0 = 기준 level)`,
                  `${meta.label} effect (${meta.axisUnit}, 0 = reference level)`,
                ),
              },
              ticks: { callback: (v) => meta.axisTick(v) },
            },
          },
        },
      });
    }

    const currentCharts = chartInstances.current;
    return () => {
      if (currentCharts["fatigue"]) currentCharts["fatigue"].destroy();
      if (currentCharts["concept"]) currentCharts["concept"].destroy();
    };
  }, [analysis, hasData, curMetricKey, curDecompose, locale, decMetaAll, tr, activeProblem]);

  if (!hasData) {
    return (
      <div className="tab-pane active" id="tab-creative">
        <section className="block tool-upload-entry" id="s-prep" aria-label={tr("데이터 준비", "Data preparation")}>
          {uploader}
          <ToolTemplateAction
            toolId={C.uploaderToolId}
            locale={locale}
            reason={tr("예시 8행이 들어 있습니다. 내 데이터를 넣기 전에 EXAMPLE 행을 지우세요.", "Includes 8 example rows. Remove the EXAMPLE rows before adding your data.")}
            source="creative_empty_state"
          />
        </section>
      </div>
    );
  }

  const { metrics, decompose, fatigue, fatigueAlerts, fatigueRisk, health, matrix, conceptInteraction, nextTest, snapshotHash } =
    analysis;

  // §2 소재별 지표: Concept Matrix 필터 적용 후 노출수 내림차순 상위 50
  const rowAttr = CREATIVE_CONFIG.matrix.rows;
  const colAttr = CREATIVE_CONFIG.matrix.cols;
  const filteredMetrics = selectedCell
    ? metrics.filter(
        (m) => m[rowAttr] === selectedCell.row && m[colAttr] === selectedCell.col,
      )
    : metrics;
  const sortedMetrics = [...filteredMetrics]
    .sort((a, b) => (b.impressions || 0) - (a.impressions || 0))
    .slice(0, 50);
  const pctOf = (n, d) => (d > 0 ? ((n / d) * 100).toFixed(0) + "%" : "—");

  // §3 decompose effects (pAdj 오름차순)
  const decMeta = decMetaAll[curMetricKey] || decMetaAll.ctr;
  const effRows = curDecompose
    ? [...(curDecompose.effects || [])].sort((a, b) => a.pAdj - b.pAdj)
    : [];
  const hasDecompose = decompose && Object.keys(decompose).length > 0;

  // §4 fatigue (fatigued만, 하락률 내림차순 상위 30)
  const fatiguedRows = (fatigue || [])
    .filter((f) => f.fatigued)
    .sort((a, b) => b.dropPct - a.dropPct)
    .slice(0, 30);
  const fatiguedCount = (fatigue || []).filter((f) => f.fatigued).length;

  // §5 fatigue alert (score 내림차순 상위 30)
  const alertRows = (fatigueAlerts || [])
    .slice()
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    .slice(0, 30);
  // The status strip is mutually exclusive. Immediate alerts take precedence
  // over concurrent CTR signals. A missing score is never a negative verdict.
  const statusFigure = creativeStatusFigure({
    fatigue,
    alerts: fatigueAlerts,
    isReviewable: item => item.qualityStatus === "reviewable",
    insufficientLabel: tr("기간·노출 부족", "Too little history or exposure"),
    locale,
  });
  const [alertNowN, fatigueOnly, noSignal, excluded] = statusFigure.data.map(item => item.count);
  const assessed = alertNowN + fatigueOnly + noSignal;
  const totalCreatives = assessed + excluded;
  const riskZoneRows = (fatigueRisk?.current || [])
    .filter((item) => item.isInRiskZone)
    .sort((a, b) => {
      if (Boolean(a.signalDate) !== Boolean(b.signalDate)) return a.signalDate ? -1 : 1;
      if (a.enteredDimensions !== b.enteredDimensions) return b.enteredDimensions - a.enteredDimensions;
      return (b.dropPct || 0) - (a.dropPct || 0);
    });
  const riskProfiles = [
    fatigueRisk?.profiles?.overall,
    ...Object.values(fatigueRisk?.profiles?.channels || {}),
  ].filter(Boolean);
  const riskBacktest3 = fatigueRisk?.backtest?.[3] || null;
  const riskBacktest7 = fatigueRisk?.backtest?.[7] || null;
  const fmtRiskRange = (dist, formatter) =>
    dist?.median == null
      ? "—"
      : `${formatter(dist.q25)}–${formatter(dist.q75)} (${tr("중앙", "median")} ${formatter(dist.median)})`;
  const fmtRiskRate = (result) =>
    result?.hitRate == null
      ? "—"
      : `${(result.hitRate * 100).toFixed(0)}% (${result.hits}/${result.eligible})`;
  const hasFatigueEvidence = assessed > 0;
  const queue = alertRows.filter(item=>Number.isFinite(item.score));
  const alertN = fatigueAlerts.filter(item=>Number.isFinite(item.score)).length;
  const hasAlertEvidence = alertN > 0;
  const daysNeeded = CREATIVE_CONFIG.fatigueAlert.minDays;
  const alertCoverage = tr(daysNeeded+"일 경고 판정 "+alertN+"/"+totalCreatives, daysNeeded+"-day alert coverage "+alertN+"/"+totalCreatives);
  const entityPluralEn = domain === "content" ? "content items" : "creatives";
  const fatigueTone = !hasAlertEvidence ? "neutral" : alertNowN > 0 || autoPlan?.isUndersupplied ? "bad" : fatigueOnly || alertN < totalCreatives ? "neutral" : "good";
  const coverage = tr("피로 판정 "+assessed+"/"+totalCreatives+" · "+excluded+"개는 기간·노출 부족 · "+alertCoverage,
    "Fatigue assessed "+assessed+"/"+totalCreatives+" · "+excluded+" excluded for insufficient history or exposure · "+alertCoverage);
  const moreData = tr("같은 소재 ID로 연속 "+daysNeeded+"일 이상, 총 노출 "+health.minImp.toLocaleString()+"회 이상인 일별 자료를 받으세요.",
    "Export at least "+daysNeeded+" consecutive days and "+health.minImp.toLocaleString("en-US")+" total impressions for the same creative ID.");
  const fatigueHeadline = !hasFatigueEvidence
    ? tr(`전체 ${totalCreatives}개 교체 판단 보류 · 기간·노출 부족. ${moreData}`, `All ${totalCreatives} on hold for insufficient history or exposure. ${moreData}`)
    : !hasAlertEvidence ? tr("교체 경고 보류. "+coverage+". "+moreData, "Replacement alerts on hold. "+coverage+". "+moreData)
    : alertNowN > 0
      ? tr(`즉시 교체 경고 ${alertNowN}개. ${coverage}.`, `${alertNowN} immediate replacement alert(s). ${coverage}.`)
      : tr(`피로 신호 ${fatigueOnly}개, 판정 범위 내 즉시 교체 경고 없음. ${coverage}.`, `${fatigueOnly} fatigue signals, no immediate alerts among assessed items. ${coverage}.`);
  const fatiguePoints = !hasAlertEvidence ? [{text:moreData}] : [
    { text: tr(`피로 신호만 ${fatigueOnly}개 · 피로 미감지 ${noSignal}개. 7일 뒤 같은 소재의 CTR과 교체 경고를 다시 확인하세요.`,
      `${fatigueOnly} with fatigue only, ${noSignal} without detected fatigue. Recheck CTR and alerts for the same creatives in 7 days.`) },
    autoPlan?.isUndersupplied
      ? { cls: "bad", text: tr(`현재 제작 속도(${weeklyVelocity}개/주)로는 긴급 교체 물량을 제때 처리하기 어렵습니다. 최소 ${autoPlan.recommendedWeeklyVelocity}개/주를 권장합니다.`, `At ${weeklyVelocity}/week, you cannot clear urgent replacements in time. Target at least ${autoPlan.recommendedWeeklyVelocity}/week.`) }
      : { cls: fatigueTone === "good" ? "good" : "muted", text: tr("교체 순서는 ‘지금 경고 → 위험 임박 → 피로 점수’ 기준으로 아래 일정에 정렬했습니다.", "The schedule below orders swaps by alert now, then risk soon, then fatigue score.") },
    analysis.nextTest?.length
      ? { text: tr(`다음 제작 실험 후보 ${analysis.nextTest.length}개를 제안했습니다. 성과가 좋았던 조합을 반복하기보다 검증 가능한 한 가지 변수만 바꿔 보세요.`, `${analysis.nextTest.length} next-test candidates are ready. Change one testable variable rather than blindly repeating the best combination.`) }
      : null,
    fatigueRisk?.profiles?.overall
      ? { text: tr(`과거 신호 발생 시점과 비교해 현재 위험 구간에 들어온 ${C.entity}는 ${riskZoneRows.length}개입니다.`, `${riskZoneRows.length} ${entityPluralEn} are now in the observed risk zone based on past signal timing.`) }
      : null,
  ].filter(Boolean);
  const immediateDecisionTarget = alertRows.find((item) => item.alert) || null;
  const fatiguedDecisionTarget = immediateDecisionTarget
    ? fatiguedRows.find((item) => String(item.creative_id) === String(immediateDecisionTarget.creative_id)) || null
    : fatiguedRows[0] || null;
  const decisionEntityId = immediateDecisionTarget?.creative_id || fatiguedDecisionTarget?.creative_id || null;
  const decisionEntityLabel = decisionEntityId == null ? "" : String(decisionEntityId);
  const decisionEntityDates = decisionEntityId == null
    ? []
    : analysis.cleanRows
      .filter((row) => String(row.creative_id) === String(decisionEntityId) && row.date)
      .map((row) => row.date)
      .sort();
  const decisionSourcePeriod = decisionEntityDates.length
    ? `${decisionEntityDates[0]} ~ ${decisionEntityDates[decisionEntityDates.length - 1]}`
    : "";
  const hasDecisionTarget = Boolean(immediateDecisionTarget || fatiguedDecisionTarget);
  const briefCount = Math.min(3, nextTest?.length || 0);
  const reviewLabel = tr("다음 7일 재검토 기준", "Next 7-day review criteria");
  const reason = immediateDecisionTarget
    ? tr("즉시 교체 경고가 있는 대상 중 피로 점수가 가장 높아요.", "Highest fatigue score among immediate alerts.")
    : tr("최고점 이후 CTR 하락률이 가장 큰 대상이에요. 피로 신호만으로 교체를 결정하지 마세요.",
      "Largest CTR drop from peak to a later low. A fatigue signal alone does not call for replacement.");
  function visit(problem, id) {
    setActiveProblem(problem);
    focusCreativeItem(id);
  }
  function identity(row, isTarget) {
    return (
      <td>
        <code className={nav.identity}>{row.creative_id}</code>
        {isTarget && (
          <div className={nav.evidence}>
            <span>{tr("관찰 기간", "Observed")} · {decisionSourcePeriod || tr("날짜 미확인", "Dates unavailable")}</span>
            <b>{immediateDecisionTarget
              ? tr("즉시 교체 경고", "Immediate replacement alert")
              : tr("최고점 이후 최대 하락", "Largest drop after peak") + " " + (row.dropPct * 100).toFixed(1) + "%"}</b>
            {briefCount > 0 && <button type="button" onClick={() => visit("production", "creative-problem-tab-production")}>
              {tr("다음 실험 후보로", "Test candidates")} →
            </button>}
            <button type="button" onClick={() => focusCreativeItem("creative-review")}>{reviewLabel} ↑</button>
          </div>
        )}
      </td>
    );
  }
  const problemChoices = [
    { id: "swaps", icon: "↻", label: tr("교체 필요", "Needs swapping"), count: hasAlertEvidence ? alertNowN : "—", desc: tr("교체 신호가 있는 소재", "Creatives flagged for review") },
    { id: "production", icon: "✦", label: tr("새 소재 제작", "Next production"), count: nextTest?.length || 0, desc: tr("다음 실험 후보", "Next test candidates") },
    { id: "drivers", icon: "⌁", label: tr("성과가 바뀐 이유", "What changed performance"), count: effRows.length, desc: tr("속성별 관측 신호", "Observed attribute signals") },
    { id: "operations", icon: "◫", label: tr("운영 병목", "Operating bottleneck"), count: health?.fatiguedN || 0, desc: tr("제작 속도·수명·집행", "Velocity · lifecycle · delivery") },
  ];

  return (
    <div className="tab-pane active" id="tab-creative">
      {/* 결론이 맨 위다. 도구 소개는 제목 줄이 하고, 해석 한계는 결과 끝에 둔다(product-ssot §1.1c 4단계). */}
      <ResultActionCard
        visualData={domain !== "content" ? { dailyInput:analysis.cleanRows } : null}
        coreFigure={domain !== "content" && <ToolCoreFigure embedded
          figure={statusFigure}
          statusGroups={creativeBuckets({ fatigue, alerts:fatigueAlerts, isReviewable:item=>item.qualityStatus==="reviewable" })}
          locale={locale}
          downloadName="creative_status"
        />}
        toolId="9-6"
        analysisType="creative"
        resultState={hasFatigueEvidence ? "ready" : "insufficient"}
        locale={locale}
        decisionReview={hasDecisionTarget}
        onOpenProjects={() => rememberCreative(csvData.raw, project, locale, hasDecisionTarget, hasAlertEvidence)}
        decisionAnchor="creative-review"
        decisionEvidence={hasDecisionTarget && (
          <div className={nav.evidence}>
            <span>{reason}</span>
            <button type="button" onClick={() => visit("swaps", "creative-evidence-row")}>
              {tr("권고 근거와 관찰 기간 보기", "View evidence and observation period")} →
            </button>
          </div>
        )}
        decisionPrefill={hasDecisionTarget ? {
          conclusion: `${fatigueHeadline} · ${decisionEntityLabel}`,
          action: !immediateDecisionTarget ? tr(`${decisionEntityLabel}의 피로 신호를 다시 확인하고 교체 시점을 정한다`, `Recheck fatigue signals for ${decisionEntityLabel} and decide when to replace it`) : domain === "content"
            ? tr(`${decisionEntityLabel}의 한 요소만 바꾼 새 버전을 발행한다`, `Publish a refreshed version of ${decisionEntityLabel} with one element changed`)
            : tr(`${decisionEntityLabel}의 한 요소만 바꾼 대체 소재를 투입한다`, `Launch a replacement for ${decisionEntityLabel} with one element changed`),
          hypothesis: !immediateDecisionTarget ? tr("피로 신호가 다음 기간에도 이어지는지 확인한다", "Check whether fatigue signals persist in the next period") : domain === "content"
            ? tr("한 요소만 바꾼 새 버전은 CTR 하락을 멈추고 현재 기준을 넘어설 것이다", "A one-variable refresh should stop the CTR decline and beat the current baseline")
            : tr("한 요소만 바꾼 대체 소재는 CTR 하락을 멈추고 현재 기준을 넘어설 것이다", "A one-variable replacement should stop the CTR decline and beat the current baseline"),
          metric: fatiguedDecisionTarget ? "CTR" : tr("CTR 일별 추세", "Daily CTR trend"),
          baseline: fatiguedDecisionTarget ? fmtPct(fatiguedDecisionTarget.currentValue) : fmtPctDay(immediateDecisionTarget?.ctrTrendPctPerDay, locale),
          sourcePeriod: decisionSourcePeriod,
          reviewQuestion: immediateDecisionTarget ? tr("교체·발행 7일 뒤 CTR이 기준값을 넘었는가?", "Seven days after launch, did CTR beat the baseline?") : tr("다음 7일에도 CTR 하락이 이어지고 교체 경고가 발생했는가?", "Over the next seven days, did CTR keep declining and trigger a replacement alert?"),
        } : null}
        tone={fatigueTone}
        title={tr("결론 — 소재 교체와 다음 제작", "Conclusion — creative swaps and next production")}
        headline={fatigueHeadline}
        points={fatiguePoints}
        stats={[
          { label: tr("즉시 교체", "Replace now"), emphasis: alertNowN > 0 ? "primary" : undefined, value: hasAlertEvidence ? `${alertNowN}${tr("개", "")}` : tr("보류", "On hold") },
          { label: alertNowN ? tr("피로 신호만", "Fatigue only") : tr("피로 신호", "Fatigue signals"), emphasis: alertNowN === 0 && fatigueOnly > 0 ? "primary" : undefined, value: hasFatigueEvidence ? `${fatigueOnly}${tr("개", "")}` : "—" },
          { label: tr("경고 대응 제작량", "Production for alerts"), value: autoPlan ? `${autoPlan.recommendedWeeklyVelocity}${tr("개/주", "/wk")}` : "—", detail: hasAlertEvidence ? tr("판정 범위 기준", "Assessed items only") : tr("판단 보류", "On hold") },
        ]}
        workbookExport={() => ({
          calculationMode: "hybrid_engine_output",
          calculationTables: [{
            name: "CREATIVE_FATIGUE_EVIDENCE",
            title: tr("피로 판정의 노출·기간 근거", "Exposure and history supporting fatigue"),
            rows: [["creative_id", "quality_status", "fatigue_candidate", "exposure_threshold"],
              ...(fatigue || []).map((row) => [row.creative_id, row.qualityStatus, row.qualityStatus === "reviewable" ? Boolean(row.fatigued) : "", CREATIVE_CONFIG.minImpressions])],
          }, {
            name: "CREATIVE_METRICS",
            title: tr("소재별 집계 지표", "Aggregated metrics by creative"),
            note: tr("소재 집계 입력에서 CTR·CVR·IPM·CPI·ROAS를 수식으로 재현", "Recalculates CTR, CVR, IPM, CPI, and ROAS from creative aggregate inputs"),
            rows: [
              ["creative_id", "channel", "days", "impressions_input", "clicks_input", "installs_input", "spend_input", "revenue_d7_input", "ctr", "cvr", "ipm", "cpi", "roas"],
              ...metrics.map((metricRow, index) => {
                const row = index + 2;
                return [
                  metricRow.creative_id, metricRow.channel || "", metricRow.days || 0, metricRow.impressions || 0, metricRow.clicks || 0, metricRow.installs || 0, metricRow.spend || 0, metricRow.revenue_d7 || 0,
                  { formula: `=IFERROR(E${row}/D${row},0)`, numberFormat: "0.00%" },
                  { formula: `=IFERROR(F${row}/E${row},0)`, numberFormat: "0.00%" },
                  { formula: `=IFERROR(F${row}*1000/D${row},0)` },
                  { formula: `=IFERROR(G${row}/F${row},0)` },
                  { formula: `=IFERROR(H${row}/G${row},0)` },
                ];
              }),
            ],
          }, {
            name: "CREATIVE_FATIGUE",
            title: tr("피로도 엔진 출력", "Fatigue engine output"),
            note: tr("점수와 경고가 비어 있으면 기간·노출 부족으로 판단을 보류한 소재입니다.", "Blank scores and alerts indicate insufficient history or exposure."),
            rows: [
              ["creative_id", "days", "fatigue_score_engine", "alert_engine", "ctr_trend_per_day_engine", "impression_trend_per_day_engine", "cpm_trend_per_day_engine", "eta_days_engine"],
              ...(fatigueAlerts || []).map((row) => [row.creative_id, row.days || 0, row.score ?? "", row.score == null ? "" : Number(row.alert), row.ctrTrendPctPerDay ?? "", row.impressionTrendPctPerDay ?? "", row.cpmTrendPctPerDay ?? "", row.etaDays ?? ""]),
            ],
          }],
          method: {
            name: "creative-fatigue-and-attribute-analysis",
            version: CREATIVE_CONFIG.version,
            assumptions: [tr("소재별 합계는 현재 매핑과 필터를 반영한 전처리 입력입니다.", "Creative totals are preprocessing inputs from the current mapping and filters.")],
            limitations: [tr("피로 추세·속성 분해는 워크북에서 다시 적합되지 않으며 관측 우선순위이지 인과 판정이 아닙니다.", "Fatigue trends and attribute decomposition are not refit in the workbook; they are observational priorities, not causal verdicts.")],
          },
        })}
        analysisBasis={false}
        issues={[
          tr("모형 한계 · 희소 소재·짧은 집행 기간·공선 속성은 판정 신뢰도를 낮춥니다.", "Model limits · Sparse creatives, short flighting and collinear attributes reduce confidence."),
          ...analysisBasisIssues({ canonicalData: csvData.canonicalData, mapping: csvData.mapping, toolId: "9-6", locale })
            .map(line => tr("입력값 점검 · ", "Input check · ") + line),
        ]}
      />

      <section className="creative-control-room" aria-label={tr("소재 운영 실행 패널", "Creative operations action panel")}>
        <div className="creative-control-room__head">
          <div>
            <h2>{tr("지금 해결할 문제", "Choose the problem to solve")}</h2>
          </div>
          <p>{tr("피로 신호는 CTR 하락을, 즉시 교체는 경고 기준을 충족한 대상을 뜻해요.",
            "Fatigue flags a CTR decline. Replace now counts only items meeting the alert rule.")}</p>
        </div>
        <div className="creative-control-room__choices" role="tablist" aria-label={tr("소재 운영 문제", "Creative operations problem") }>
          {problemChoices.map((item) => (
            <button
              key={item.id}
              type="button"
              id={`creative-problem-tab-${item.id}`}
              role="tab"
              aria-selected={activeProblem === item.id}
              aria-controls="creative-problem-panel"
              tabIndex={activeProblem === item.id ? 0 : -1}
              className={activeProblem === item.id ? "is-active" : ""}
              onClick={() => setActiveProblem(item.id)}
              onKeyDown={(event) => onProblemKeyDown(event, item.id, problemChoices.map((choice) => choice.id))}
            >
              <span className="creative-control-room__icon" aria-hidden>{item.icon}</span>
              <span><strong>{item.label}</strong><small>{item.desc}</small></span>
              <b>{item.count}</b>
            </button>
          ))}
        </div>

        <div
          className="creative-control-room__panel"
          id="creative-problem-panel"
          role="tabpanel"
          aria-labelledby={`creative-problem-tab-${activeProblem}`}
          tabIndex={0}
        >
          {activeProblem === "swaps" && (
            <>
              <div className="creative-control-room__panel-title">
                <div><span>{tr("01 · 이번 주 교체 큐", "01 · This week's swap queue")}</span><h3>{!hasAlertEvidence ? tr("교체 판단 보류", "Replacement on hold") : alertNowN ? tr(`오늘 교체 ${alertNowN}개부터 확정하세요`, `Lock ${alertNowN} immediate swap(s) first`) : tr("판정 범위에서 즉시 교체 경고 없음", "No immediate alerts among assessed creatives")}</h3></div>
                {autoPlan && <strong className={autoPlan.isUndersupplied ? "is-danger" : ""}>{tr(`제작 필요 ${autoPlan.recommendedWeeklyVelocity}개/주`, `Need ${autoPlan.recommendedWeeklyVelocity}/wk`)}</strong>}
              </div>
              {queue.length > 0 && <p className="muted">
                {tr(`CTR·노출·CPM 추세를 합친 피로 점수 순이에요. 점수가 ${CREATIVE_CONFIG.fatigueAlert.alertScore * 100}% 이상이면 즉시 교체 경고가 떠요.`,
                  `Ranked by a fatigue score combining CTR, impression and CPM trends. Scores of ${CREATIVE_CONFIG.fatigueAlert.alertScore * 100}% or higher trigger an immediate alert.`)}
              </p>}
              {!hasAlertEvidence ? <p>{moreData}</p> : queue.length ? <ol className="creative-control-room__queue">{queue.slice(0, 5).map((item, index) => <li key={item.creative_id}><b>#{index + 1}</b><code className={nav.identity}>{item.creative_id}</code><span>{item.alert ? tr("오늘 교체", "Swap now") : item.etaDays != null ? tr(`${item.etaDays}일 내 점검`, `Review in ${item.etaDays}d`) : tr("추세 관찰", "Monitor trend")}</span><small>{tr(`CTR ${fmtPctDay(item.ctrTrendPctPerDay, locale)} · 피로 ${item.score == null ? "—" : (item.score * 100).toFixed(0) + "%"}`, `CTR ${fmtPctDay(item.ctrTrendPctPerDay, locale)} · fatigue ${item.score == null ? "—" : (item.score * 100).toFixed(0) + "%"}`)}</small></li>)}</ol> : <p className="creative-control-room__empty">{tr("교체 큐가 비어 있습니다. 성과 좋은 소재의 변형 제작을 준비하세요.", "Swap queue is empty. Prepare variants of winning creatives.")}</p>}
            </>
          )}
          {activeProblem === "production" && (
            <>
              <div className="creative-control-room__panel-title">
                <div><span>{tr("02 · 다음 제작 브리프", "02 · Next production briefs")}</span>
                  <h3>{tr("한 번에 한 변수만 바꾸세요", "Change one variable at a time")}</h3>
                </div>
                {!!briefCount && <strong>{tr(`후보 ${nextTest.length}개 중 ${briefCount}개`, `${briefCount} of ${nextTest.length} candidates`)}</strong>}
              </div>
              {!!briefCount && (
                <div className={nav.links}>
                  <button id="creative-show-tests" type="button" onClick={() => focusCreativeItem("creative-test-list")}>
                    {tr("전체 후보와 검증 조건 보기", "View all candidates and conditions")} ↓
                  </button>
                  {hasDecisionTarget && <button type="button" onClick={() => focusCreativeItem("creative-review")}>{reviewLabel} ↑</button>}
                </div>
              )}
              {nextTest?.length ? <div className="creative-control-room__briefs">{nextTest.slice(0, briefCount).map((item, index) => <article key={`${item.type}-${index}`}><span>{NEXT_TEST_ICON[item.type]} {(NEXT_TEST_LABEL[locale] || NEXT_TEST_LABEL.ko)[item.type]}</span><h4>{item.cell}</h4><p>{item.rationale}</p><small>{tr("성공 판단 표본", "Sample to judge")}: {item.sampleSize ? item.sampleSize.toLocaleString() : "—"}</small></article>)}</div> : <p className="creative-control-room__empty">{tr("제작 추천을 만들기엔 속성 조합 데이터가 부족합니다. hook_type·format 매핑을 확인하세요.", "Attribute-combination data is insufficient. Check hook_type and format mapping.")}</p>}
            </>
          )}
          {activeProblem === "drivers" && (
            <>
              <div className="creative-control-room__panel-title"><div><span>{tr("03 · 성과 변화 신호", "03 · Performance-change signals")}</span><h3>{tr(`${decMeta.desc}에 크게 연결된 속성`, `Attributes most associated with ${decMeta.desc}`)}</h3></div><strong>{tr("관측 상관", "Observational")}</strong></div>
              {effRows.length ? <div className="creative-control-room__briefs">{effRows.slice(0, 3).map((item, index) => <article key={`${item.factor}-${item.level}-${index}`}><span>{item.factor}</span><h4>{item.level}</h4><p>{tr(`기준 대비 ${decMeta.fmtVal(item.coef)} · 보정 p=${fmtNum(item.pAdj)}`, `${decMeta.fmtVal(item.coef)} vs baseline · adjusted p=${fmtNum(item.pAdj)}`)}</p></article>)}</div> : <p className="creative-control-room__empty">{tr("통계적으로 읽을 수 있는 속성 신호가 없습니다. 데이터 30행 이상과 속성 매핑이 필요합니다.", "No readable attribute signal. Map attributes and provide at least 30 rows.")}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "10px" }}>
                <Link className="ab-pill" href={localizedTool("5-4", locale).href}>
                  {tr("이 가설을 실험으로 검증하기 →", "Validate this hypothesis in an experiment →")}
                </Link>
              </div>
            </>
          )}
          {activeProblem === "operations" && health && (
            <>
              <div className="creative-control-room__panel-title"><div><span>{tr("04 · 운영 병목", "04 · Operating bottleneck")}</span><h3>{autoPlan?.isUndersupplied ? tr("제작 공급이 교체 수요를 못 따라갑니다", "Production supply cannot keep up with swaps") : tr("운영 속도와 집행 상태를 점검하세요", "Check velocity and delivery")}</h3></div><strong>{tr(`${health.weeksN}주 기준`, `${health.weeksN} weeks`)}</strong></div>
              <div className="creative-control-room__ops"><div><span>{tr("신규 제작 속도", "New creative velocity")}</span><strong>{health.avgPerWeek.toFixed(1)}{tr("개/주", "/wk")}</strong><small>{tr("피로 소재를 대체할 수 있는가", "Can it replace fatigued creative?")}</small></div><div><span>{tr("평균 수명", "Average lifespan")}</span><strong>{health.avgLife != null ? `${health.avgLife.toFixed(0)}${tr("일", "d")}` : "—"}</strong><small>{tr("교체 계획의 기준선", "Baseline for swap timing")}</small></div><div><span>{tr("승자 지출 비중", "Winner spend share")}</span><strong>{pctOf(health.winnerSpend, health.totalSpend)}</strong><small>{tr("잘 되는 소재에 예산이 가는가", "Is spend reaching winners?")}</small></div></div>
            </>
          )}
        </div>
      </section>

      <section data-information-section="" className="block" id="s-prep" style={{ padding: "13px 16px" }}>
        <header data-information-heading="" style={{ fontSize: "var(--fs-sm)", fontWeight: 600, color: "var(--text-muted)" }}>{tr("데이터 매핑 설정 (펼쳐서 변경)", "Data mapping settings (expand to change)")}</header>
        <div style={{ marginTop: "10px" }}>
          <ToolTemplateAction
            toolId={C.uploaderToolId}
            locale={locale}
            compact
            reason={tr("현재 매핑을 원본 팀과 공유할 템플릿", "Template to share the expected mapping with your source team")}
            source="creative_mapping_panel"
          />
          {uploader}
        </div>
      </section>

      <section className="block" id="s-validation">
        <h2 className="section-title">{tr("판단할 만큼 데이터가 충분한가?", "Is there enough data to decide?")}</h2>
        <p>{tr("날짜·소재·채널별 중복과 일별 공백, 필수 수치를 확인했습니다. 매체가 다른 행은 같은 소재의 하루 실적으로 합산합니다.",
          "Checked required values, duplicate keys and gaps. Separate channels for the same creative are combined by date.")}</p>
      </section>

      {health && (
        <section className="block" id="s-velocity" hidden={activeProblem !== "operations"}>
          <h2 className="section-title">{C.healthTitle}</h2>
          <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>
            {C.healthDescPre}<strong>{C.healthDescS1}</strong>{tr(", 얼마나 빠르게 ", ", how fast we're ")}<strong>{C.healthDescS2}</strong>{tr(", 하나가 얼마나 ", ", and how long one lasts before it ")}<strong>{C.healthDescS3}</strong>.
          </p>
          <div className="ab-stat-row" style={{ margin: "8px 0 12px" }}>
            <div className="ab-stat">
              <div className="ab-stat-label" title={C.statCtrTitle}>{renderStatLabel(C.statCtrLabel)}</div>
              <div className="ab-stat-value tnum">{pctOf(health.ctrWinnersN, health.eligN)}</div>
              <div className="ab-stat-hint">{tr(`중앙값 초과 ${health.ctrWinnersN}/${health.eligN} (≥${health.minImp.toLocaleString()} impr)`, `Above median ${health.ctrWinnersN}/${health.eligN} (≥${health.minImp.toLocaleString()} impr)`)}</div>
            </div>
            <div className="ab-stat">
              <div className="ab-stat-label" title={C.statCvrTitle}>{renderStatLabel(C.statCvrLabel)}</div>
              <div className="ab-stat-value tnum">{pctOf(health.cvrWinnersN, health.eligN)}</div>
              <div className="ab-stat-hint">{tr(`중앙값 ${fmtPct(health.medCvr)} 초과`, `Above median ${fmtPct(health.medCvr)}`)}</div>
            </div>
            <div className="ab-stat">
              <div className="ab-stat-label">{C.statSpendLabel}</div>
              <div className="ab-stat-value tnum">{pctOf(health.winnerSpend, health.totalSpend)}</div>
              <div className="ab-stat-hint">{C.statSpendHint}</div>
            </div>
            <div className="ab-stat">
              <div className="ab-stat-label" title={C.statVelTitle}>{renderStatLabel(C.statVelLabel)}</div>
              <div className="ab-stat-value tnum">{health.avgPerWeek.toFixed(1)}</div>
              <div className="ab-stat-hint">{tr(`${health.weeksN}주 평균`, `avg over ${health.weeksN} weeks`)}</div>
            </div>
            <div className="ab-stat">
              <div className="ab-stat-label">{C.statLifeLabel}</div>
              <div className="ab-stat-value tnum">{health.avgLife != null ? health.avgLife.toFixed(0) + tr("일", "d") : "—"}</div>
            </div>
            <div className="ab-stat">
              <div className="ab-stat-label" title={C.statFatTitle}>{C.statFatLabel}</div>
              <div className={`ab-stat-value tnum ${health.fatigueN ? health.fatiguedN > 0 ? "neg" : "pos" : ""}`}>{health.fatigueN ? pctOf(health.fatiguedN, health.fatigueN) : tr("판단 보류", "Withheld")}</div>
              <div className="ab-stat-hint">{health.fatiguedN}/{health.fatigueN}</div>
            </div>
          </div>
          <div className="callout"><div className="ico">i</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)" }}>
            <strong>{tr("이긴 비율(Win-rate)", "Win-rate")}</strong>{C.healthCalloutT1}
            {" "}<strong>{C.healthCalloutS2}</strong>{C.healthCalloutT2}
            {" "}<strong>{C.healthCalloutS3}</strong>{C.healthCalloutT3}
          </p></div></div>
        </section>
      )}

      <section className="block" id="s-metrics" hidden={activeProblem !== "drivers"}>
        <h2 className="section-title">{tr("어떤 소재가 성과를 만들었나?", "Which creatives produced results?")} {selectedCell ? tr("(필터됨)", "(filtered)") : tr("(상위 50, 노출수 순)", "(top 50, by impressions)")}</h2>
        <p className="muted" style={{ marginBottom: "6px", color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>{C.metricsDesc}</p>
        {selectedCell && (
          <div className="callout" style={{ marginBottom: "8px" }}>
            <div className="ico">i</div>
            <div className="body">
              <strong>{C.filterActiveLabel}</strong> {rowAttr}=<code className="inline">{selectedCell.row}</code> × {colAttr}=<code className="inline">{selectedCell.col}</code> ({filteredMetrics.length}{tr("개", "")} {C.entity})
              <button className="ab-pill" style={{ marginLeft: "8px" }} onClick={() => setSelectedCell(null)}>{tr("필터 해제", "Clear filter")}</button>
            </div>
          </div>
        )}
        <div className="table-wrap">
          <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
            <thead>
              <tr>
                <th>{C.colCreativeId}</th><th>Channel</th><th title={tr("데이터가 존재하는 일수", "Number of days with data")}>Days</th>
                <th title={tr("노출수 (Impressions)", "Impressions")}>Impr</th><th title={tr("클릭수 (Clicks)", "Clicks")}>Clicks</th><th title={tr("설치수 (Installs)", "Installs")}>Inst</th><th title={tr("지출 비용 (Spend)", "Spend")}>Spend</th>
                <th title={tr("클릭률 — 노출 대비 클릭 비율 (CTR)", "Click-through rate — clicks per impression (CTR)")}>CTR</th><th title={tr("전환율 — 클릭 대비 설치 비율 (CVR)", "Conversion rate — installs per click (CVR)")}>CVR</th><th title={tr("노출 1,000회당 설치수 (Installs Per Mille)", "Installs per 1,000 impressions (Installs Per Mille)")}>IPM</th><th title={tr("설치 1건당 비용 (Cost Per Install)", "Cost per install (CPI)")}>CPI</th>
                <th title={tr("3초 이상 시청 비율 (Hook Rate)", "Share viewed 3s+ (Hook Rate)")}>Hook %</th><th title={tr("영상 완주율 (Completion Rate)", "Video completion rate")}>Comp %</th>
              </tr>
            </thead>
            <tbody>
              {sortedMetrics.length ? (
                sortedMetrics.map((m) => (
                  <tr key={m.creative_id}>
                    <td><code className="inline" style={{ fontSize: "var(--fs-xs)" }}>{String(m.creative_id).slice(0, 24)}</code></td>
                    <td>{String(m.channel || "")}</td>
                    <td className="tnum">{m.days}</td>
                    <td className="tnum">{(m.impressions || 0).toLocaleString()}</td>
                    <td className="tnum">{(m.clicks || 0).toLocaleString()}</td>
                    <td className="tnum">{(m.installs || 0).toLocaleString()}</td>
                    <td className="tnum">{fmtNum(m.spend, 0)}</td>
                    <td className="tnum">{fmtPct(m.ctr)}</td>
                    <td className="tnum">{fmtPct(m.cvr)}</td>
                    <td className="tnum">{fmtNum(m.ipm, 2)}</td>
                    <td className="tnum">{fmtNum(m.cpi, 0)}</td>
                    <td className="tnum">{fmtPct(m.hook_rate)}</td>
                    <td className="tnum">{fmtPct(m.completion)}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="13" style={{ textAlign: "center", padding: "16px", color: "var(--text-muted)" }}>{tr("데이터가 없습니다", "No data")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div style={{ textAlign: "right", marginTop: "8px" }}>
          <button
            className="ab-pill"
            id="creative-export-metrics"
            onClick={() => requirePaidExport({ locale }) && exportCreativeMetricsCSV(metrics, snapshotHash, CREATIVE_CONFIG.version, locale)}
          >
            {tr("지표 CSV 다운로드", "Download metrics CSV")}
          </button>
        </div>
      </section>

      <section className="block" id="s-decompose" hidden={activeProblem !== "drivers"}>
        <h2 className="section-title">
          {tr("어떤 특징이 효과적인가 (속성별 효과 분석 · WLS 분해)", "Which attributes work (attribute effect analysis · WLS decomposition)")}
          {hasDecompose && (
            <HelpTip label={tr("속성별 효과 분석 도움말", "Attribute effect analysis help")}>
              {`${C.decomposeDescPre}${decMeta.desc}${tr("에 실제로 영향을 주는지 통계적으로 분석합니다. 아래 버튼으로 분석 기준 지표(CTR·CVR·CPA·ROAS)를 바꿀 수 있습니다.", " statistically. Use the buttons below to switch the metric being analyzed (CTR·CVR·CPA·ROAS).")}`}
            </HelpTip>
          )}
        </h2>
        {hasDecompose ? (
          <>
            <section data-information-section="" style={{ marginBottom: "8px", fontSize: "var(--fs-xs)", color: "var(--text-muted)", cursor: "pointer" }}>
              <header data-information-heading="">{tr("어떻게 계산하나요?", "How is this calculated?")}</header>
              <div style={{ marginTop: "6px", lineHeight: 1.6 }}>
                {tr(
                  <>{decMeta.weightLabel}로 가중한 선형회귀(weighted least squares)로 {decMeta.desc}를 추정하며, 캠페인별 차이는 자동으로 보정합니다(campaign_id within-transformation). 가중치를 {decMeta.weightLabel}로 두는 이유는 분모가 큰(=추정이 정밀한) {C.entity}에 더 큰 비중을 주기 위함입니다. 여러 속성을 동시에 검정하므로 다중검정 보정(BH)을 적용합니다.
                  {" "}⚠ 실제 운영 데이터를 관찰해서 분석한 결과라 {C.decomposeBiasSource}의 노출 편향(selection bias)이 섞여 있을 수 있습니다 — 상관관계로만 참고하고, 확정은 실험 분석 도구(5-4)로 검증하는 것을 권장합니다.</>,
                  <>We estimate {decMeta.desc} with a weighted least squares regression weighted by {decMeta.weightLabel}, auto-correcting for campaign-level differences (campaign_id within-transformation). Weighting by {decMeta.weightLabel} gives more weight to {C.entity} with a larger denominator (=more precise estimate). Because multiple attributes are tested at once, a multiple-testing correction (BH) is applied.
                  {" "}⚠ This is observational analysis of live operating data, so it may contain selection bias from {C.decomposeBiasSource}&apos;s exposure — treat it as correlational only; confirm with the experiment analysis tool (5-4).</>,
                )}
              </div>
            </section>
            <div className="analysis-local-controls" aria-label={tr("속성 효과 분석 조건", "Attribute-effect analysis settings")}>
              <div className="analysis-local-controls__inner">
                <span className="analysis-local-controls__label">{tr("분석 조건", "Analysis settings")}</span>
              <PillGroup
                label={tr("분석 기준 지표", "Metric analyzed")}
                value={curMetricKey}
                onChange={setMetric}
                options={[
                  { value: "ctr", label: "CTR" },
                  { value: "cvr", label: "CVR", disabled: !decompose.cvr || !hasCvrInputs },
                  { value: "cpa", label: "CPA", disabled: !decompose.cpa || !hasCpaInputs, title: (decompose.cpa && hasCpaInputs) ? tr("획득당 비용(CPA)은 낮을수록 좋습니다", "Cost per action (CPA) — lower is better") : undefined },
                  { value: "roas", label: "ROAS", disabled: !decompose.roas || !hasRoasInputs },
                ]}
              />
              {/* 못 누르는 이유가 title에만 있으면 터치·키보드에서는 알 길이 없다.
                  disabled 버튼은 포커스도 못 받는다(product-ssot §5.4 · D-04). */}
              <BlockedOptionsNote items={[
                { label: "CVR", reason: (!decompose.cvr || !hasCvrInputs) ? tr("clicks·installs 컬럼 매핑 + 데이터 30행 이상 필요", "needs clicks·installs mapped and 30+ rows") : "" },
                { label: "CPA", reason: (!decompose.cpa || !hasCpaInputs) ? tr("spend(또는 cost)·actions 컬럼 매핑 + 데이터 30행 이상 필요", "needs spend (or cost)·actions mapped and 30+ rows") : "" },
                { label: "ROAS", reason: (!decompose.roas || !hasRoasInputs) ? tr("spend(또는 cost)·revenue_d7 컬럼 매핑 + 데이터 30행 이상 필요", "needs spend (or cost)·revenue_d7 mapped and 30+ rows") : "" },
              ]} />
              </div>
            </div>
            <p style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)", marginTop: "-6px" }}>
              {tr("분석에 쓰인 행 수(n)", "Rows used in analysis (n)")}={curDecompose?.diag?.n || 0} · <span title={tr("모델이 데이터를 얼마나 잘 설명하는지 (0~1, 높을수록 설명력 높음)", "How well the model explains the data (0~1, higher = better fit)")}>{tr("설명력(R²)", "Explanatory power (R²)")}</span>={fmtNum(curDecompose?.diag?.R2)}
              {(curDecompose?.dropped || []).length ? tr(` · 제외(다중공선성): ${curDecompose.dropped.map(localizeEngineMsg).join(", ")}`, ` · Dropped (multicollinearity): ${curDecompose.dropped.map(localizeEngineMsg).join(", ")}`) : ""}
              {curDecompose?.diag?.error ? tr(` · 추정 불가: ${localizeEngineMsg(curDecompose.diag.error)}`, ` · Cannot estimate: ${localizeEngineMsg(curDecompose.diag.error)}`) : ""}
            </p>
            {effRows.length ? (
              <>
                <div className="alloc-card" style={{ margin: "12px 0" }}>
                  <div className="cann-card-header figure-head">
                    <div className="alloc-card-title">{tr("속성별 영향력 그림 (Forest plot — β + 95% 신뢰구간)", "Attribute effect chart (forest plot — β + 95% CI)")}</div>
                    <FigurePngButton title={locale === "en" ? "Attribute effects and 95% confidence intervals" : "속성별 영향력과 95% 신뢰구간"} target={conceptChartRef} fileName={`creative_forest_${curMetricKey}`} locale={locale} />
                  </div>
                  <p className="muted">{tr(<>막대 길이 = 영향력 크기(β), 양옆 점선 = 신뢰구간(95% CI). 막대가 0선에 안 걸치고 보정된 유의확률(BH-adj p){"<"}0.05면 통계적으로 의미있는 효과입니다.</>, <>Bar length = effect size (β), dashed ends = 95% confidence interval. If the bar doesn&apos;t cross 0 and the adjusted p-value (BH-adj p){"<"}0.05, the effect is statistically significant.</>)}</p>
                  <div style={{ position: "relative", height: `${Math.max(280, Math.min(800, effRows.length * 26 + 80))}px` }}>
                    <canvas id="chart-creative-concept" ref={conceptChartRef}></canvas>
                  </div>
                </div>
                <div className="table-wrap">
                  <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                    <thead>
                      <tr>
                        <th title={tr("비교 대상 속성", "Attribute being compared")}>{tr("속성 (Factor)", "Attribute (Factor)")}</th>
                        <th title={tr("속성 안의 구체적인 값", "Specific value within the attribute")}>{tr("값 (Level)", "Value (Level)")}</th>
                        <th title={tr("기준값(가장 흔한 값)", "Reference value (most common value)")}>{tr("기준값 (Ref)", "Reference (Ref)")}</th>
                        <th title={tr(`기준값 대비 ${decMeta.desc} 변화량`, `Change in ${decMeta.desc} vs. the reference value`)}>{tr("영향력", "Effect")} (β, {decMeta.axisUnit})</th>
                        <th title={tr("계수를 표준오차로 나눈 표준화 통계량", "Coefficient divided by standard error")}>z-value</th>
                        <th title={tr("여러 속성을 동시에 검정할 때 보정한 유의확률", "P-value adjusted for testing multiple attributes at once")}>{tr("보정된 유의확률 (BH-adj p)", "Adjusted p-value (BH-adj p)")}</th>
                        <th title={tr("같은 방식으로 표본을 반복 수집할 때 계산된 구간의 95%가 실제 계수를 포함하도록 만든 범위", "A range constructed so 95% of intervals from repeated samples would contain the true coefficient")}>{tr("신뢰구간 (95% CI)", "Confidence interval (95% CI)")}</th>
                        <th title={tr("표본 수", "Sample size")}>N</th>
                      </tr>
                    </thead>
                    <tbody>
                      {effRows.map((e, i) => {
                        const isGood = decomposeEffectIsGood(e.coef, decMeta);
                        const color = e.pAdj < 0.05 ? (isGood ? "var(--success)" : "var(--danger)") : "var(--text-1)";
                        return (
                          <tr key={i}>
                            <td>{e.factor}</td>
                            <td><strong>{e.level}</strong> <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>vs {e.ref}</span></td>
                            <td className="tnum">{e.ref}</td>
                            <td className="tnum"><strong style={{ color }}>{decMeta.fmtVal(e.coef)}</strong></td>
                            <td className="tnum">{fmtNum(e.z, 2)}</td>
                            <td className="tnum"><strong>{fmtNum(e.pAdj)}</strong></td>
                            <td className="tnum" style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>[{decMeta.fmtVal(e.ciLow)}, {decMeta.fmtVal(e.ciHigh)}]</td>
                            <td className="tnum">{e.n}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="muted" style={{ color: "var(--text-muted)" }}>{tr("통계적으로 의미있는 효과가 발견되지 않았습니다.", "No statistically significant effects were found.")}</p>
            )}
          </>
        ) : (
          <div className="callout warning">
            <div className="ico">!</div>
            <div className="body">
              <strong>{tr("분석 불가", "Analysis unavailable")}</strong>
              <p>{C.decomposeUnavailBody}</p>
            </div>
          </div>
        )}
      </section>

      <CreativePredictiveModelPanel
        metrics={metrics}
        attributes={analysis.activeAttrs}
        metric={curMetricKey}
        mappedKeys={mappedKeys}
        signature={snapshotHash}
        locale={locale}
        source={csvData?.importSource || "csv"}
      />

      <section className="block" id="s-fatigue" hidden={activeProblem !== "swaps"}>
        <h2 className="section-title">{tr("어떤 소재가 지치기 시작했나?", "Which creatives are starting to fatigue?")}</h2>
        <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>
          {C.fatigueDesc((fatigue || []).length, fatiguedCount)}
        </p>
        <p>{tr(`노출·기간 근거 부족으로 보류 ${(fatigue || []).filter((row) => row.qualityStatus !== "reviewable").length}개. 피로 비율의 분모는 근거 기준을 충족한 소재만 포함합니다. 노출 기준 ${CREATIVE_CONFIG.minImpressions}회는 운영 휴리스틱이며 통계적 유의성 기준이 아닙니다.`, `${(fatigue || []).filter((row) => row.qualityStatus !== "reviewable").length} held for insufficient exposure or history. The fatigue share includes only eligible creatives. The ${CREATIVE_CONFIG.minImpressions}-impression threshold is an operating heuristic, not statistical significance.`)}</p>
        {fatiguedRows.length > 0 && (
          <div className="alloc-card" style={{ marginBottom: "12px" }}>
            <div className="cann-card-header figure-head">
              <div className="alloc-card-title">{tr(`클릭률 하락 추이 — 하락률 상위 ${Math.min(5, fatiguedRows.length)}개 (Decay 라인)`, `CTR decline trend — top ${Math.min(5, fatiguedRows.length)} by drop rate (decay line)`)}</div>
              <FigurePngButton title={locale === "en" ? "CTR decline by creative" : "소재별 클릭률 하락 추이"} target={fatigueChartRef} fileName="creative_fatigue_decay" locale={locale} />
            </div>
            <p className="muted">{tr("최근 7일 평균 클릭률(rolling CTR). 가장 좋았던 시점(peak) 대비 하락 추세를 봅니다.", "7-day rolling average CTR. Shows the decline trend versus the best (peak) point.")}</p>
            <div style={{ position: "relative", height: "300px" }}>
              <canvas id="chart-creative-fatigue" ref={fatigueChartRef}></canvas>
            </div>
          </div>
        )}
        <div className="table-wrap">
          <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
            <thead>
              <tr>
                <th>{tr("상태", "Status")}</th>
                <th>{C.colCreativeId}</th>
                <th>{tr("Peak 일자", "Peak date")}</th>
                <th>{tr("Peak 지표", "Peak value")}</th>
                <th>{tr("현재 지표", "Current value")}</th>
                <th>{tr("최고점 이후 최대 하락", "Largest drop after peak")}</th>
                <th>{tr("관측일", "Observed days")}</th>
              </tr>
            </thead>
            <tbody>
              {fatiguedRows.length ? (
                fatiguedRows.map((f, i) => (
                  <tr key={i} {...(!immediateDecisionTarget && f === fatiguedDecisionTarget ? { id: "creative-evidence-row", tabIndex: -1, className: nav.selected } : {})}>
                    <td><span className="chip" style={{ fontSize: "var(--fs-xs)", padding: "2px 8px", color: "var(--danger)" }}><span className="dot" style={{ background: "var(--danger)" }}></span>{C.fatiguedBadge}</span></td>
                    {identity(f, !immediateDecisionTarget && f === fatiguedDecisionTarget)}
                    <td className="tnum" style={{ fontSize: "var(--fs-xs)" }}>{f.peakDate || ""}</td>
                    <td className="tnum">{fmtPct(f.peakValue)}</td>
                    <td className="tnum">{fmtPct(f.currentValue)}</td>
                    <td className="tnum"><strong style={{ color: "var(--danger)" }}>−{(f.dropPct * 100).toFixed(1)}%</strong></td>
                    <td className="tnum">{f.lifespanDays}{tr("일", "d")}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan="7" style={{ textAlign: "center", padding: "16px", color: "var(--text-muted)" }}>{tr("근거 기준을 충족한 피로 후보가 없습니다. 데이터 부족을 건강함으로 판정하지 않습니다.", "No fatigue candidate meets the evidence criteria. Insufficient data is not a healthy verdict.")}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="block" id="s-fatigue-alert" hidden={activeProblem !== "swaps"}>
        <h2 className="section-title">{C.fatigueAlertTitle}</h2>
        <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>
          {alertCoverage} · {hasAlertEvidence ? C.fatigueAlertDesc(alertN, alertNowN) : moreData}
        </p>
        <div className="table-wrap">
          <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
            <thead>
              <tr>
                <th>{tr("상태", "Status")}</th>
                <th>{C.colCreativeId}</th>
                <th>{tr("관측일", "Observed days")}</th>
                <th>Fatigue Score</th>
                <th>{tr("최근 CTR 추세", "Recent CTR trend")}</th>
                <th>{tr("최근 노출량 추세", "Recent impression trend")}</th>
                <th>{tr("최근 CPM 추세", "Recent CPM trend")}</th>
                <th>ETA</th>
              </tr>
            </thead>
            <tbody>
              {alertRows.length ? (
                alertRows.map((a, i) => {
                  const scoreColor =
                    a.score == null
                      ? "var(--text-muted)"
                      : a.alert
                        ? "var(--danger)"
                        : a.score >= 0.3
                          ? "var(--warning)"
                          : "var(--success)";
                  return (
                    <tr key={i} {...(a === immediateDecisionTarget ? { id: "creative-evidence-row", tabIndex: -1, className: nav.selected } : {})}>
                      <td>{a.score == null ? tr("보류", "On hold") : a.alert ? <span className="chip" style={{ fontSize: "var(--fs-xs)", padding: "2px 8px", color: "var(--danger)" }}><span className="dot" style={{ background: "var(--danger)" }}></span>{tr("경고", "Alert")}</span> : <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>—</span>}</td>
                      {identity(a, a === immediateDecisionTarget)}
                      <td className="tnum">{a.days}{tr("일", "d")}</td>
                      <td className="tnum"><strong style={{ color: scoreColor }}>{a.score == null ? "—" : (a.score * 100).toFixed(0) + "%"}</strong></td>
                      <td className="tnum" style={{ color: (a.ctrTrendPctPerDay || 0) < 0 ? "var(--danger)" : "var(--text-muted)" }}>{fmtPctDay(a.ctrTrendPctPerDay, locale)}</td>
                      <td className="tnum" style={{ color: (a.impressionTrendPctPerDay || 0) > 0 ? "var(--danger)" : "var(--text-muted)" }}>{fmtPctDay(a.impressionTrendPctPerDay, locale)}</td>
                      <td className="tnum" style={{ color: (a.cpmTrendPctPerDay || 0) > 0 ? "var(--danger)" : "var(--text-muted)" }}>{fmtPctDay(a.cpmTrendPctPerDay, locale)}</td>
                      <td className="tnum">
                        {a.etaDays == null ? (
                          <span style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>{localizeEngineMsg(a.etaReason) || "—"}</span>
                        ) : a.etaDays === 0 ? (
                          <strong style={{ color: "var(--danger)" }}>{tr("즉시", "Immediate")}</strong>
                        ) : (
                          <strong>{tr(`${a.etaDays}일 후`, `in ${a.etaDays}d`)}</strong>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan="8" style={{ textAlign: "center", padding: "16px", color: "var(--text-muted)" }}>{C.fatigueAlertEmpty(CREATIVE_CONFIG.fatigueAlert.minDays)}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="block" id="s-fatigue-risk" hidden={activeProblem !== "swaps"}>
        <h2 className="section-title">
          {tr("누적 집행 위험 구간 · 과거 신호 적중률", "Cumulative delivery risk zone · historical signal hit rate")}
        </h2>
        <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", lineHeight: 1.6 }}>
          {tr(
            `빈도나 고유 도달을 추정하지 않습니다. ${CREATIVE_CONFIG.fatigueRisk.rollingWindow}일 CTR이 고점 대비 ${(CREATIVE_CONFIG.fatigueRisk.dropPct * 100).toFixed(0)}% 이상 낮은 상태가 ${CREATIVE_CONFIG.fatigueRisk.confirmDays}일 이어진 최초 시점의 집행일수·누적 노출·누적 비용을 과거 ${domain === "content" ? "콘텐츠" : "소재"}와 비교합니다.`,
            `This does not estimate frequency or unique reach. It compares age, cumulative impressions, and cumulative spend at the first point where ${CREATIVE_CONFIG.fatigueRisk.rollingWindow}-day CTR stayed at least ${(CREATIVE_CONFIG.fatigueRisk.dropPct * 100).toFixed(0)}% below its peak for ${CREATIVE_CONFIG.fatigueRisk.confirmDays} days.`,
          )}
        </p>

        <div className="ab-stat-row" style={{ margin: "10px 0 12px" }}>
          <div className="ab-stat">
            <div className="ab-stat-label" title={tr("최대 예측기간 이후 데이터까지 존재하는 과거 최초 신호", "Historical first signals with complete follow-up")}>{tr("과거 신호 표본", "Historical signals")}</div>
            <div className="ab-stat-value tnum">{fatigueRisk?.historicalSignals?.length || 0}</div>
          </div>
          <div className="ab-stat">
            <div className="ab-stat-label" title={tr(`신호 이후 3일 CTR이 신호 시점보다 ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% 이상 추가 하락한 비율`, `Share whose next 3-day CTR fell at least ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% further`)}>
              {tr("3일 적중률", "3-day hit rate")}
            </div>
            <div className="ab-stat-value tnum">{fmtRiskRate(riskBacktest3)}</div>
          </div>
          <div className="ab-stat">
            <div className="ab-stat-label" title={tr(`신호 이후 7일 CTR이 신호 시점보다 ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% 이상 추가 하락한 비율`, `Share whose next 7-day CTR fell at least ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% further`)}>
              {tr("7일 적중률", "7-day hit rate")}
            </div>
            <div className="ab-stat-value tnum">{fmtRiskRate(riskBacktest7)}</div>
          </div>
          <div className="ab-stat">
            <div className="ab-stat-label" title={tr("과거 신호 구간의 하단값 3개 중 2개 이상을 지난 현재 항목", "Current items past at least 2 of 3 historical lower bounds")}>{tr("현재 위험 구간", "In risk zone now")}</div>
            <div className={`ab-stat-value tnum ${riskZoneRows.length ? "neg" : "pos"}`}>{riskZoneRows.length}</div>
          </div>
        </div>

        {riskProfiles.length ? (
          <>
            <div className="table-wrap" style={{ marginBottom: "12px" }}>
              <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                <thead>
                  <tr>
                    <th>{tr("비교 기준", "Comparison scope")}</th>
                    <th>{tr("신호 표본", "Signals")}</th>
                    <th>{tr("집행일수 위험 구간", "Age risk range")}</th>
                    <th>{tr("누적 노출 위험 구간", "Cumulative impression range")}</th>
                    <th>{tr("누적 비용 위험 구간", "Cumulative spend range")}</th>
                  </tr>
                </thead>
                <tbody>
                  {riskProfiles.map((profile) => (
                    <tr key={profile.scope}>
                      <td><strong>{profile.scope === "all" ? tr("전체 데이터", "All data") : profile.scope}</strong></td>
                      <td className="tnum">{profile.sampleSize}</td>
                      <td className="tnum">{fmtRiskRange(profile.ageDays, (v) => tr(`${Math.round(v)}일`, `${Math.round(v)}d`))}</td>
                      <td className="tnum">{fmtRiskRange(profile.cumulativeImpressions, (v) => Math.round(v).toLocaleString())}</td>
                      <td className="tnum">{fmtRiskRange(profile.cumulativeSpend, (v) => fmtNum(v, 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="table-wrap">
              <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                <thead>
                  <tr>
                    <th>{tr("상태", "Status")}</th>
                    <th>{C.colCreativeId}</th>
                    <th>{tr("채널", "Channel")}</th>
                    <th>{tr("집행일수", "Age")}</th>
                    <th>{tr("누적 노출", "Cumulative impressions")}</th>
                    <th>{tr("누적 비용", "Cumulative spend")}</th>
                    <th>{tr("비교 기준", "Scope")}</th>
                    <th>{tr("진입 조건", "Bounds crossed")}</th>
                  </tr>
                </thead>
                <tbody>
                  {riskZoneRows.length ? (
                    riskZoneRows.slice(0, 30).map((item) => (
                      <tr key={item.seriesKey}>
                        <td>
                          <span className="chip" style={{ fontSize: "var(--fs-xs)", padding: "2px 8px", color: item.signalDate ? "var(--danger)" : "var(--warning)" }}>
                            <span className="dot" style={{ background: item.signalDate ? "var(--danger)" : "var(--warning)" }}></span>
                            {item.signalDate ? tr("하락 신호 발생", "Decline signaled") : tr("위험 구간 진입", "Entered risk zone")}
                          </span>
                        </td>
                        <td><code className="inline" style={{ fontSize: "var(--fs-xs)" }}>{String(item.creative_id).slice(0, 24)}</code></td>
                        <td>{item.channel || tr("미분류", "Unclassified")}</td>
                        <td className="tnum">{tr(`${item.ageDays}일`, `${item.ageDays}d`)}</td>
                        <td className="tnum">{Math.round(item.cumulativeImpressions).toLocaleString()}</td>
                        <td className="tnum">{fmtNum(item.cumulativeSpend, 0)}</td>
                        <td>{item.profile?.scope === "all" ? tr("전체 데이터", "All data") : item.profile?.scope}</td>
                        <td className="tnum">{item.enteredDimensions}/{item.availableDimensions}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="8" style={{ textAlign: "center", padding: "16px", color: "var(--text-muted)" }}>{tr("현재 과거 위험 구간에 들어온 항목이 없습니다.", "No current item has entered the historical risk zone.")}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="callout warning">
            <div className="ico">!</div>
            <div className="body">
              <strong>{tr("아직 위험 구간을 추정할 수 없습니다", "Risk zone cannot be estimated yet")}</strong>
              <p>
                {tr(
                  `최초 하락 신호가 발생한 뒤 ${Math.max(...CREATIVE_CONFIG.fatigueRisk.horizons)}일 이상 추적된 과거 ${domain === "content" ? "콘텐츠" : "소재"}가 최소 ${CREATIVE_CONFIG.fatigueRisk.minProfileSignals}개 필요합니다. 표본이 쌓이기 전에는 기존 CTR 하락 신호만 사용합니다.`,
                  `At least ${CREATIVE_CONFIG.fatigueRisk.minProfileSignals} historical items need a first decline signal plus ${Math.max(...CREATIVE_CONFIG.fatigueRisk.horizons)} days of follow-up. Until then, use the existing CTR decline signal only.`,
                )}
              </p>
            </div>
          </div>
        )}
        <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", marginTop: "10px", lineHeight: 1.6 }}>
          {tr(
            `위험 구간은 과거 최초 신호 시점의 25~75백분위이며, 현재 판정은 하단값 3개 중 2개 이상 진입했을 때 표시합니다. 적중은 신호 이후 CTR이 추가 ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% 이상 하락한 경우입니다. 관측 우선순위이지 피로의 인과 판정은 아닙니다.`,
            `Risk ranges are the 25th–75th percentiles at historical first-signal points. Current items are flagged after crossing at least 2 of 3 lower bounds. A hit means CTR fell at least ${(CREATIVE_CONFIG.fatigueRisk.outcomeDropPct * 100).toFixed(0)}% further after the signal. This is an observed priority, not a causal fatigue verdict.`,
          )}
        </p>
      </section>

      <section className="block" id="s-auto-planner" hidden={activeProblem !== "production"}>
        <h2 className="section-title">{tr("다음에 무엇을 만들까?", "What should we produce next?")}</h2>
        {autoPlan && autoPlan.plan.length ? (
          (() => {
            const buckets = CREATIVE_FATIGUE.ganttBuckets(autoPlan.plan, ganttWeeks);
            return (
              <>
                <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>
                  {C.plannerDesc}
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "8px 0 12px", flexWrap: "wrap" }}>
                  <label style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{C.plannerVelocityLabel}</label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={weeklyVelocity}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      setWeeklyVelocity(isFinite(v) && v > 0 ? v : CREATIVE_CONFIG.autoPlanner.defaultWeeklyVelocity);
                    }}
                    style={{ width: "70px", padding: "4px 8px", background: "var(--bg-2)", border: "1px solid var(--border)", borderRadius: "6px", color: "var(--text-1)", fontSize: "var(--fs-xs)" }}
                  />
                  <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{tr("개/주", "/wk")}</span>
                </div>
                <div className="ab-stat-row" style={{ margin: "8px 0 12px" }}>
                  <div className="ab-stat">
                    <div className="ab-stat-label" title={C.plannerStatUrgentTitle}>{C.plannerStatUrgentLabel}</div>
                    <div className={`ab-stat-value tnum ${autoPlan.urgentCount > 0 ? "neg" : "pos"}`}>{autoPlan.urgentCount}</div>
                  </div>
                  <div className="ab-stat">
                    <div className="ab-stat-label" title={C.plannerStatWeeksTitle}>{tr("긴급 물량 처리 기간", "Time to clear urgent backlog")}</div>
                    <div className="ab-stat-value tnum">{autoPlan.weeksNeededForUrgent == null ? "—" : tr(`${autoPlan.weeksNeededForUrgent}주`, `${autoPlan.weeksNeededForUrgent}wk`)}</div>
                  </div>
                  <div className="ab-stat">
                    <div className="ab-stat-label" title={C.plannerStatRecTitle}>{C.plannerStatRecLabel}</div>
                    <div className="ab-stat-value tnum">{autoPlan.recommendedWeeklyVelocity}{tr("개", "")}</div>
                  </div>
                </div>
                {autoPlan.isUndersupplied ? (
                  <div className="callout warning"><div className="ico">!</div><div className="body"><strong>{tr("공급 부족", "Undersupplied")}</strong><p>{C.plannerUndersupplyBody(autoPlan.urgentCount, autoPlan.weeklyVelocity, autoPlan.recommendedWeeklyVelocity)}</p></div></div>
                ) : (
                  <div className="callout"><div className="ico">i</div><div className="body"><p style={{ margin: 0, fontSize: "var(--fs-xs)" }}>{C.plannerOkBody(autoPlan.weeklyVelocity)}</p></div></div>
                )}
                <div className="alloc-card" style={{ marginTop: "12px" }}>
                  <div className="cann-card-header"><div className="alloc-card-title">{C.plannerGanttTitle(ganttWeeks)}</div></div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px" }}>
                    {buckets.map((b) => (
                      <div key={b.week} style={{ display: "flex", alignItems: "stretch", gap: "8px" }}>
                        <div style={{ width: "54px", flexShrink: 0, fontSize: "var(--fs-xs)", color: "var(--text-muted)", paddingTop: "4px" }}>W+{b.week}</div>
                        <div data-design-exempt="nested: 간트 차트의 주차 레인 — 상자가 아니라 차트 트랙" style={{ flex: 1, display: "flex", gap: "3px", flexWrap: "wrap", minHeight: "26px", alignItems: "center", background: "var(--bg-2)", borderRadius: "6px", padding: "4px 6px" }}>
                          {b.items.length === 0 ? (
                            <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>—</span>
                          ) : (
                            b.items.map((p) => (
                              <span
                                key={p.queueRank}
                                title={`${String(p.creative_id)} · ${(URGENCY_LABEL[locale] || URGENCY_LABEL.ko)[p.urgency]} · score=${p.score == null ? "—" : (p.score * 100).toFixed(0) + "%"}`}
                                style={{ display: "inline-block", padding: "2px 7px", borderRadius: "4px", fontSize: "var(--fs-xs)", background: URGENCY_COLOR[p.urgency] + "33", border: `1px solid ${URGENCY_COLOR[p.urgency]}88`, color: "var(--text-1)" }}
                              >
                                #{p.queueRank} {String(p.creative_id).slice(0, 12)}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: "10px", fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                    <span style={{ display: "inline-block", width: "9px", height: "9px", borderRadius: "2px", background: URGENCY_COLOR.urgent, marginRight: "4px" }}></span>{tr(`긴급(즉시 경고 또는 ${CREATIVE_CONFIG.autoPlanner.urgentDays}일 내)`, `Urgent (immediate alert or within ${CREATIVE_CONFIG.autoPlanner.urgentDays}d)`)}
                    <span style={{ display: "inline-block", width: "9px", height: "9px", borderRadius: "2px", background: URGENCY_COLOR.soon, margin: "0 4px 0 12px" }}></span>{tr(`곧(${CREATIVE_CONFIG.autoPlanner.soonDays}일 내)`, `Soon (within ${CREATIVE_CONFIG.autoPlanner.soonDays}d)`)}
                    <span style={{ display: "inline-block", width: "9px", height: "9px", borderRadius: "2px", background: URGENCY_COLOR.planned, margin: "0 4px 0 12px" }}></span>{tr("예정", "Planned")}
                  </div>
                </div>
                <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", marginTop: "8px" }}>{C.plannerFootnote}</p>
              </>
            );
          })()
        ) : (
          <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>{hasAlertEvidence ? C.plannerEmpty : moreData}</p>
        )}
      </section>

      <RecipeBlock className="block" id="s-matrix" hidden={activeProblem !== "drivers"}>
        <h2 className="section-title">{tr("어떤 요소 조합이 좋았나?", "Which element combinations worked?")}{matrix ? ` — ${rowAttr} × ${colAttr}` : ""}</h2>
        {matrix && matrix.grid.length ? (
          <>
            <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>{C.matrixDesc1}</p>
            {/* 조합 상호작용 판정. 칸 평균만 보면 "어느 칸이 제일 높나"까지밖에 못 읽고,
                그 차이가 조합 때문인지 각 축의 주효과가 겹친 결과인지 알 수 없다. */}
            {conceptInteraction?.ok && (
              <div className={`callout ${conceptInteraction.interaction.isSignificant ? "info" : ""}`} style={{ margin: "10px 0" }}>
                <div className="body">
                  {/* 결론 한 줄 + 행동 한 줄. 검정 이름·제곱합·자유도는 접기로(§12.14·§12.17). */}
                  <strong>{conceptInteraction.interaction.isSignificant
                    ? tr("조합에 따라 결과가 달라집니다", "The combination changes the result")
                    : tr("조합 효과는 아직 근거가 부족합니다", "No established combination effect yet")}</strong>
                  <p style={{ margin: "4px 0 0" }}>{conceptInteraction.interaction.isSignificant
                    ? tr(`${rowAttr}와 ${colAttr}를 따로 고르지 말고 위 표에서 조합 단위로 고르세요.`, `Pick a combination from the table above instead of choosing ${rowAttr} and ${colAttr} separately.`)
                    : tr("지금은 각 축을 따로 봐도 됩니다. 근거 부족은 '조합 효과 없음'이 아니라 아직 구분되지 않는다는 뜻입니다.", "For now the axes can be read separately. Not established is not the same as no effect.")}</p>
                  <section data-information-section="" className="stat-method">
                    <header data-information-heading="">{tr("판정 근거 보기", "Show the basis for this verdict")}</header>
                    <p>{tr(
                      `${conceptInteraction.metric.toUpperCase()} 기준으로 두 축이 서로의 효과를 바꾸는지 검정했습니다(이원배치 분산분석, Type II). p=${conceptInteraction.interaction.p == null ? "—" : conceptInteraction.interaction.p < 0.001 ? "<0.001" : conceptInteraction.interaction.p.toFixed(3)} · 소재 ${conceptInteraction.n}개 · 잔차 자유도 ${conceptInteraction.residual.df}. 배분 알고리즘의 선택 편향이 포함돼 있어 연관이지 인과가 아닙니다.`,
                      `Tested on ${conceptInteraction.metric.toUpperCase()} whether the two axes change each other's effect (two-way ANOVA, Type II). p=${conceptInteraction.interaction.p == null ? "—" : conceptInteraction.interaction.p < 0.001 ? "<0.001" : conceptInteraction.interaction.p.toFixed(3)} · ${conceptInteraction.n} creatives · residual df ${conceptInteraction.residual.df}. Delivery-algorithm selection bias is included, so read this as association, not causation.`,
                    )}</p>
                  </section>
                </div>
              </div>
            )}
            {conceptInteraction && !conceptInteraction.ok && conceptInteraction.reason !== "invalid_input" && (
              <p className="muted" style={{ fontSize: "var(--fs-xs)", margin: "8px 0 0" }}>{tr(
                "조합별 소재가 더 쌓이면 조합 효과를 판정할 수 있습니다.",
                "Once more creatives accumulate per combination, the combination effect can be judged.",
              )}</p>
            )}
            <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>
              {tr("셀 상태:", "Cell status:")} <span style={{ background: MATRIX_STATUS_COLOR.validated, padding: "2px 8px", borderRadius: "4px" }} title={tr("효과가 검증됐다는 뜻이 아니라 판단에 필요한 관측량이 충분한 조합", "Enough observations to evaluate; this does not mean the effect is validated")}>{tr("충분히 관측", "Enough data")}</span> ·{" "}
              <span style={{ background: MATRIX_STATUS_COLOR.promising, padding: "2px 8px", borderRadius: "4px" }} title={tr("좋아 보이지만 아직 데이터가 적어 확정하기 어려운 조합", "Looks promising but too little data to confirm yet")}>{tr("유망", "Promising")}</span> ·{" "}
              <span style={{ background: MATRIX_STATUS_COLOR.insufficient, padding: "2px 8px", borderRadius: "4px" }} title={tr("시도는 했지만 판단하기엔 데이터가 너무 적은 조합", "Tried, but too little data to judge")}>{tr("데이터 부족", "Insufficient data")}</span> ·{" "}
              <span style={{ background: MATRIX_STATUS_COLOR.empty, padding: "2px 8px", borderRadius: "4px" }} title={tr("아직 한 번도 시도하지 않은 조합 — 다음 테스트 후보", "Never tried yet — candidate for the next test")}>{tr("미관측 (탐색 후보)", "Unobserved (explore candidate)")}</span>
            </p>
            <div className="table-wrap">
              <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                <tbody>
                  <tr>
                    <th style={{ background: "var(--bg-2)", textAlign: "left", whiteSpace: "nowrap" }}><strong>{rowAttr}</strong> ↓ \ <strong>{colAttr}</strong> →</th>
                    {matrix.cols.map((c) => (
                      <th key={c} style={{ background: "var(--bg-2)", textAlign: "left", whiteSpace: "nowrap" }}>{c}</th>
                    ))}
                  </tr>
                  {matrix.grid.map((row, ri) => (
                    <tr key={matrix.rows[ri]}>
                      <th style={{ background: "var(--bg-2)", textAlign: "left" }}>{matrix.rows[ri]}</th>
                      {row.map((cell) => {
                        const isSel = selectedCell && selectedCell.row === cell.row && selectedCell.col === cell.col;
                        const clickable = cell.status !== "empty";
                        const cellContent = (
                          <>
                            <span style={{ display: "block", fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                              {(MATRIX_STATUS_LABEL[locale] || MATRIX_STATUS_LABEL.ko)[cell.status]}{cell.n ? ` · n=${cell.n}` : ""}{isSel ? tr(" ★ 선택됨", " ★ selected") : ""}
                            </span>
                            {cell.status !== "empty" ? (
                              <>
                                <span className="tnum" style={{ display: "block" }}>CTR {fmtPct(cell.ctr)}</span>
                                <span className="tnum" style={{ display: "block", color: "var(--text-muted)" }}>CVR {fmtPct(cell.cvr)}</span>
                              </>
                            ) : (
                              <span style={{ display: "block", color: "var(--text-muted)" }}>—</span>
                            )}
                          </>
                        );
                        return (
                          <td
                            key={`${cell.row}|${cell.col}`}
                            style={{
                              background: MATRIX_STATUS_COLOR[cell.status],
                              padding: 0,
                              fontSize: "var(--fs-xs)",
                              lineHeight: 1.5,
                              textAlign: "left",
                              verticalAlign: "top",
                            }}
                          >
                            {clickable ? (
                              <button
                                type="button"
                                className="creative-matrix-cell__button"
                                aria-label={tr(`${cell.row} × ${cell.col} 조합 필터`, `Filter by ${cell.row} × ${cell.col} combination`)}
                                aria-pressed={Boolean(isSel)}
                                onClick={() => setSelectedCell(isSel ? null : { row: cell.row, col: cell.col })}
                              >
                                {cellContent}
                              </button>
                            ) : (
                              <div className="creative-matrix-cell__content">{cellContent}</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="callout warning"><div className="ico">!</div><div className="body"><strong>{tr("성과표 생성 불가", "Cannot generate performance grid")}</strong><p>{tr(`${rowAttr} 컬럼과 ${colAttr} 컬럼이 모두 매핑되어야 합니다.`, `Both the ${rowAttr} and ${colAttr} columns must be mapped.`)}</p></div></div>
        )}
      </RecipeBlock>

      <section className="block" id="s-next" hidden={activeProblem !== "production"}>
        <h2 className={`section-title ${nav.testHeading}`} id="creative-test-list" tabIndex={-1}>{tr("다음 테스트에서 무엇을 확인할까?", "What should the next test check?")}</h2>
        {!!briefCount && <div className={nav.links}>
          <button type="button" onClick={() => focusCreativeItem("creative-show-tests")}>
            ↑ {tr("제작 브리프로 돌아가기", "Back to production briefs")}
          </button>
          {hasDecisionTarget && <button type="button" onClick={() => focusCreativeItem("creative-review")}>{reviewLabel} ↑</button>}
        </div>}
        {nextTest && nextTest.length ? (
          <>
            <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", marginTop: "6px", lineHeight: 1.5 }}>
              {tr(
                "새 조합을 시도하거나 기존 속성을 바꿔 볼 후보예요. 근거와 필요 표본을 확인하고 한 가지씩 검증하세요.",
                "These are hypotheses. Check the rationale and sample size, then test one change at a time.",
              )}
            </p>
            <div className="table-wrap">
              <table className="data" style={{ fontSize: "var(--fs-xs)" }}>
                <thead>
                  <tr>
                    <th>{tr("유형", "Type")}</th>
                    <th>{tr("대상", "Target")}</th>
                    <th title={tr("비교해볼 변형 개수", "Number of variants to compare")}>{tr("테스트 그룹 수 (arms)", "Test groups (arms)")}</th>
                    <th>{tr("근거", "Rationale")}</th>
                    <th title={tr("결론을 믿을 수 있으려면 필요한 데이터 양", "Data needed to trust the conclusion")}>{tr("필요 샘플 수", "Required sample size")}</th>
                    <th title={tr("이 추천이 유효하려면 만족해야 하는 조건", "Conditions that must hold for this recommendation to be valid")}>{tr("확인 조건 (게이트)", "Check conditions (gate)")}</th>
                  </tr>
                </thead>
                <tbody>
                  {nextTest.map((h, i) => (
                    <tr key={i}>
                      <td>
                        <span
                          className={`chip ${h.type === "kill" ? "danger" : h.type === "exploit" ? "ok" : "warn"}`}
                          style={{ fontSize: "var(--fs-xs)", padding: "2px 8px" }}
                        >
                          <span className="dot"></span>{NEXT_TEST_ICON[h.type]} {(NEXT_TEST_LABEL[locale] || NEXT_TEST_LABEL.ko)[h.type]}
                        </span>
                      </td>
                      <td><strong>{h.cell}</strong></td>
                      <td className="tnum">{h.arms}</td>
                      <td style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{h.rationale}</td>
                      <td className="tnum">{h.sampleSize ? h.sampleSize.toLocaleString() : "—"}</td>
                      <td style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>
                        {(h.gates || []).map((g, gi) => (
                          <div key={gi}>· {g}</div>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)", marginTop: "8px" }}>{tr("⚠ 이 추천은 실제 운영 데이터를 관찰해서 만든 가설입니다. 확정은 실험 분석 도구(5-4)에서 A/B 테스트로 검증하는 것을 권장합니다.", "⚠ This recommendation is a hypothesis derived from observing live operating data. Confirm it with an A/B test in the experiment analysis tool (5-4).")}</p>
          </>
        ) : (
          <p className="muted" style={{ color: "var(--text-muted)", fontSize: "var(--fs-xs)" }}>{tr("추천할 다음 테스트가 없습니다 (모든 조합이 충분히 관측되었거나 데이터가 부족합니다).", "No test recommendations available (all combinations have enough observations or there isn't enough data).")}</p>
        )}
      </section>

      <section className="block" id="s-creative-hero" aria-labelledby="s-creative-limits-title">
        <h2 id="s-creative-limits-title" className="section-title">{tr("해석 한계 (상관 ≠ 인과)", "Interpretation limits (correlation ≠ causation)")}</h2>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", margin: "0 0 8px" }}>
          <span className="chip ok"><span className="dot"></span>{C.entity} {metrics.length}{tr("개", "")}</span>
          <span className="chip"><span className="dot"></span>config {CREATIVE_CONFIG.version}</span>
        </div>
        <p style={{ margin: 0, fontSize: "var(--fs-sm)", lineHeight: 1.6, color: "var(--text-secondary)" }}>{C.heroCausationBody}</p>
      </section>
    </div>
  );
}
