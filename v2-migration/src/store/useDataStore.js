import { ADVANCED_TOOLS } from "@/lib/advanced-marketing/registry";
import { dashboardControlPatch } from "@/lib/recipe/dashboardRecipe";
import { hasPaidAccess } from "@/lib/subscription/entitlement";
import { serializeProject } from "@/lib/project/serializeProject";
import { sanitizeEventMarkers } from "@/lib/project/eventMarkers";
import { decisionDataOrigin, isDemoData } from "@/lib/dataOrigin";
import { defaultSourceCurrency, documentLocale, normalizeSourceCurrency } from "@/lib/sourceCurrencyPreference";
import { readStoredTable } from "@/lib/workspace-storage/readTable";
import { projectStoreActions } from "@/lib/project/storeActions";
import { collectReportBlock } from "@/lib/reports/draftBlocks";
import { isNewProjectImport, projectContinuationLocked } from "@/lib/project/continuation";
import { initializeProjects as initializeProjectRecords, updateProject, readProject } from "@/lib/project/repository";
import { describeDataSeries, compareDataSeries } from "@/lib/project/dataSeries";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { mergeEvents as mergeStoreEvents } from "@/utils/storeEvents";
import { SECTION_LABEL_EN } from "@/lib/enNavCopy";
import { TOOL_GROUP, groupForRoute, buildGroupMap } from "@/lib/toolGroups";
import { validateFinding } from "@/lib/assist/findingSchema";
import {
  normalizeDecisionReviewRows,
  sanitizeDecisionReviewRecord,
  sanitizeDecisionReviewRecords,
} from "@/lib/decisionReview";
import { STANDARD_FIELDS } from "@/utils/csvConstants";
import { CANONICAL_FIELDS } from "@/lib/data-import/schema/canonicalFields";
import { buildCanonicalDataset } from "@/lib/data-import/buildCanonicalDataset";
import { executionPreflight } from "@/lib/analysis-router/executionPreflight";
import { buildCanonicalDatasetV2 } from "@/lib/data-import/canonical-v2/buildCanonicalDatasetV2";
import { buildLegacyRows } from "@/lib/data-import/canonical-v2/buildLegacyRows";
import { buildMappingContract } from "@/lib/data-import/mappingContract";
import {
  clearWorkspaceDatasets,
  listWorkspaceDatasets,
  readWorkspaceDataset,
  removeWorkspaceDataset,
  saveWorkspaceDataset,
  sweepExpiredWorkspaceDatasets,
  isCurrentDatasetSchema,
} from "@/lib/workspace-storage";

export { TOOL_GROUP, groupForRoute };

const EMPTY_SLICE = () => ({ raw: [], headers: [], mapping: {}, fileName: "" });
const APP_PERSIST_VERSION = 5;
let decisionFallbackSequence = 0;
const DASH_WINDOW_DAYS = [7, 14, 28];
const DASHBOARD_FILTER_SET_KEYS = ["platforms", "countries", "channels", "sources"];
// 결과 명세는 직렬화돼야 해서 필터 값을 배열로 싣는다(Set은 JSON에서 {}가 된다). 스토어 필터는 Set이다.
function handoffFilterState(filterState) {
  if (!filterState || typeof filterState !== "object") return {};
  const out = {};
  for (const [key, value] of Object.entries(filterState)) {
    if (DASHBOARD_FILTER_SET_KEYS.includes(key)) {
      if (value instanceof Set || Array.isArray(value)) out[key] = new Set([...value].map((item) => String(item).trim()).filter(Boolean));
    } else {
      out[key] = value;
    }
  }
  return out;
}

const EMPTY_DASHBOARD_FILTER = () => ({
  dateStart: null,
  dateEnd: null,
  compareEnabled: false,
  comparisonStart: null,
  comparisonEnd: null,
  comparisonPreset: "previous",
  platforms: new Set(),
  countries: new Set(),
  channels: new Set(),
  sources: new Set(),
});

function nextStableId(prefix, items = []) {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escapedPrefix}(\\d+)$`);
  const max = items.reduce((highest, item) => {
    const match = String(item?.id || "").match(pattern);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}${max + 1}`;
}

function nextDecisionRecordId(items = []) {
  const existingIds = new Set(items.map((item) => String(item?.id || "")));
  if (typeof globalThis.crypto?.randomUUID === "function") {
    const id = `decision_${globalThis.crypto.randomUUID()}`;
    if (!existingIds.has(id)) return id;
  }
  let id;
  do {
    decisionFallbackSequence += 1;
    id = `decision_${Date.now()}_${decisionFallbackSequence}`;
  } while (existingIds.has(id));
  return id;
}

function isSameImportedDecision(existing, incoming) {
  if (!existing || !incoming) return false;
  if (existing.createdAt && incoming.createdAt) return existing.createdAt === incoming.createdAt;
  return existing.toolId === incoming.toolId && existing.action === incoming.action;
}

function mergedDecisionRecords(state, rows, fallbackToolId = "") {
    const now = new Date().toISOString();
    const normalizedRows = normalizeDecisionReviewRows(rows, fallbackToolId);
    if (!normalizedRows.length) return state.decisionRecords;
    const nextRecords = [...state.decisionRecords];
    normalizedRows.forEach((record) => {
      const existingIndex = record.id ? nextRecords.findIndex((item) => item.id === record.id) : -1;
      if (existingIndex >= 0 && isSameImportedDecision(nextRecords[existingIndex], record)) {
        const existing = nextRecords[existingIndex];
        nextRecords[existingIndex] = { ...record, id: existing.id, createdAt: existing.createdAt || record.createdAt || now, updatedAt: now };
        return;
      }
      const id = record.id && existingIndex < 0 ? record.id : nextDecisionRecordId(nextRecords);
      nextRecords.unshift({ ...record, id, createdAt: record.createdAt || now, updatedAt: now });
    });
    return nextRecords;
}

function canUseDecisionStorage() {
  if (typeof window === "undefined") return true;
  try {
    const key = "__mkt_decision_storage_probe__";
    window.localStorage.setItem(key, "1");
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function toolIdForGroup(group) {
  return Object.keys(TOOL_GROUP).find((id) => TOOL_GROUP[id] === group) || "";
}

async function restoreWorkspaceSlice(entry) {
  const table = await readStoredTable(entry);
  const toolId = toolIdForGroup(entry.group);
  const storedMapping = entry.mapping && typeof entry.mapping === "object" ? entry.mapping : {};
  const storedBindings = Array.isArray(entry.mappingBindingsV2) ? entry.mappingBindingsV2 : [];
  // Repair obsolete keys without discarding valid manual choices or ignored columns.
  const isStaleSchema = !isCurrentDatasetSchema(entry);
  const refreshed = isStaleSchema
    ? buildMappingContract({ toolId, headers: table.headers, rows: table.raw, source: entry.fileName || "device_storage" }).mapping
    : null;
  const mapping = { ...storedMapping };
  for (const [header, field] of Object.entries(refreshed || {})) {
    const stored = storedMapping[header];
    if (stored === "__ignore__" || Object.hasOwn(STANDARD_FIELDS, stored)) continue;
    if (field && field !== "__ignore__") mapping[header] = field;
  }
  const changedHeaders = new Set(Object.keys(mapping).filter(header => mapping[header] !== storedMapping[header]));
  const didRefresh = changedHeaders.size > 0;
  // Bindings on untouched columns still express the user's explicit interpretation.
  const mappingBindingsV2 = storedBindings.filter(binding => !changedHeaders.has(binding.sourceColumn));
  return {
    mappingRefreshed: didRefresh,
    raw: table.raw,
    headers: table.headers,
    mapping,
    fileName: entry.fileName,
    importSource: "device_storage",
    currency: entry.series?.currency || undefined,
    worksheetName: entry.worksheetName || null,
    workspaceSource: { blob: entry.sourceBlob, kind: entry.sourceKind || "csv", transform: entry.transform, originalFileName: entry.fileName },
    workspacePersistedSource: entry.sourceBlob,
    workspaceSavedAt: entry.savedAt,
    canonicalData: buildCanonicalDataset({ raw: table.raw, headers: table.headers, mapping }),
    mappedRows: buildLegacyRows({ raw: table.raw, legacyMapping: mapping, semanticBindings: mappingBindingsV2, toolId }),
    mappingBindingsV2,
    canonicalDataV2: buildCanonicalDatasetV2({ raw: table.raw, headers: table.headers, bindings: mappingBindingsV2 }),
  };
}

// ── Analyze-gate signature (index.html toolAnalyzeSig 이식, §12.5) ───────────
// SINGLE source of the "mapping I confirmed by pressing 분석하기" signature.
// Covers the column mapping + source-currency declaration (+ fileName + row count) — NOT exploratory
// toggles (target/platform/metric/grain) so users can freely switch AFTER
// analysis. Changing the mapping changes the sig → the stored analyzed sig no
// longer matches → the tool auto-hides results until 분석하기 is pressed again
// (faithful to isToolAnalyzed's sig-equality reset-on-mapping-change).
// Group-scoped by design: the efficiency family (5-2/5-21/5-22/5-3) shares one
// csv slice, so ONE confirmed mapping analyzes the whole group. Because every
// family tool derives this sig from the SAME active slice, the sig is identical
// across the family — one flag, no per-component dupes.
export const computeAnalyzeSig = (csvData) => {
  const m = (csvData && csvData.mapping) || {};
  const sig = Object.entries(m)
    .filter(([, v]) => v && v !== "__ignore__")
    .map(([h, v]) => `${v}:${h}`)
    .sort()
    .join("|");
  const fileName = (csvData && csvData.fileName) || "";
  const rowCount = ((csvData && csvData.raw) || []).length;
  const currency = (csvData && csvData.currency) || "";
  // Keep the pre-currency signature byte-identical when no declaration exists.
  // This avoids marking legacy saved reports stale until the user actually
  // declares a source currency; once declared, changing it invalidates results.
  const currencySig = currency ? `currency:${currency}|` : "";
  return `${fileName}|${rowCount}|${currencySig}${sig}`;
};

export const IA = [
  {
    id: "01",
    title: "트래킹 기반 구축",
    desc: "MMP 인프라, 이벤트 택소노미, 매체 포스트백, iOS 프라이버시 대응까지. 본격 운영 전 반드시 갖춰야 할 토대.",
    items: [
      { id: "1-1", title: "개발자 협업 가이드 및 테크니컬 PRD" },
      { id: "1-2", title: "인앱 이벤트 택소노미 설계서" },
      { id: "1-3", title: "매체별 포스트백 연동 매뉴얼" },
      { id: "1-4", title: "iOS 프라이버시 대응 (ATT & SKAN)" },
    ],
  },
  {
    id: "02",
    title: "캠페인 실행",
    desc: "UAC·Meta·ASA·리타겟팅 캠페인 실전 셋업. 운영 일과의 표준 절차.",
    items: [
      { id: "2-1", title: "Google App Campaigns (UAC) 가이드" },
      { id: "2-2", title: "Meta Advantage+ App (AAP) 최적화" },
      { id: "2-3", title: "Apple Search Ads (ASA) 운영 매뉴얼" },
      { id: "2-4", title: "앱 리타겟팅 및 Re-engagement" },
    ],
  },
  {
    id: "03",
    title: "소재·카피",
    desc: "ASO 베이직부터 매체별 소재 규격, 3초 훅 설계까지.",
    items: [
      { id: "3-1", title: "앱 스토어 최적화 (ASO) 베이직" },
      { id: "3-2", title: "매체별 앱 설치 유도 소재 규격" },
      { id: "3-3", title: "초기 3초 훅(Hook) 설계 프레임워크" },
    ],
  },
  {
    id: "04",
    title: "분석·최적화",
    desc: "KPI 벤치마크, 코호트·리텐션, 카니발리제이션 보정까지. 데이터로 검증하는 단계.",
    items: [
      { id: "4-1", title: "앱 마케팅 핵심 지표(KPI) 분석" },
      { id: "4-2", title: "코호트 기반 리텐션 가이드" },
      { id: "4-3", title: "오가닉 vs 페이드 카니발리제이션 분석" },
    ],
  },
  {
    id: "08",
    title: "데이터 가이드",
    desc: "CSV 준비부터 컬럼 매핑까지 — 모든 분석 도구가 공통으로 쓰는 업로드 구조 참고 문서.",
    items: [
      { id: "8-1", title: "CSV 데이터 준비 & 컬럼 매핑 가이드" },
    ],
  },
  // 항목의 `seoTitle*`·`seoDescription*`은 이름과 달리 **SERP 메타가 아니다**.
  // 페이지 title/description의 SSOT는 `lib/routeSeo.js`이고, generateMetadata가
  // routeSeo를 먼저 읽으므로 여기 문구는 렌더된 <title>에 절대 도달하지 않는다
  // (routeSeo가 색인 가능한 전 라우트를 덮는 것을 routeSeo.test.js가 강제한다).
  // 실제 용도는 ⌘K 검색 텍스트(`GlobalModals.jsx`) — 질문형·키워드형 문구라
  // 명령 팔레트 매칭에 도움이 된다. 새 SERP 문구는 routeSeo에 쓸 것.
  {
    id: "05",
    title: "운영 & 성과 분석",
    desc: "실제 운영한 캠페인 데이터를 업로드해 대시보드로 시각화하고, 성과 변동·포화도·예산 배분까지 한 CSV로 이어서 분석.",
    items: [
      ...ADVANCED_TOOLS.map((tool) => ({ id: tool.id, title: tool.name.ko, titleEn: tool.name.en, seoTitle: tool.question.ko, seoTitleEn: tool.question.en })),
      {
        id: "5-31", title: "운영 플래너", titleEn: "Operations planner",
        seoTitle: "캠페인 예산·성과 변동·신규 소재 통합 운영 계획", seoTitleEn: "Campaign budget, performance changes and new creatives",
      },
      {
        id: "5-2",
        title: "주간 성과 점검",
        titleEn: "Weekly check",
        seoTitleEn: "Free Ops Dashboard: Scorecard, Pacing, Anomalies, Cohorts",
        seoDescriptionEn:
          "Upload your campaign CSV to see scorecards, budget pacing, anomaly detection, LTV, cohorts, and funnels in one dashboard — free, client-side only.",
      },
      {
        id: "5-21",
        title: "성과 변동 원인",
        titleEn: "Change drivers",
        seoTitleEn: "Why Did Performance Change? Free PVM Decomposition Tool",
        seoDescriptionEn:
          "Decompose a performance shift into volume, efficiency, and mix effects with zero residual (Bennet decomposition). Free, upload a CSV to run it instantly.",
      },
      {
        // 예산 상세 설계(5-3)의 "증액 여력" 보기로 흡수(product-ssot §4.2a). 이름은 그 보기의 제목·기록 이름으로 남는다.
        id: "5-22",
        title: "증액 여력 진단",
        titleEn: "Headroom check",
        hidden: true,
        seoTitleEn: "Is This Campaign Saturated? Free Marginal Efficiency Diagnosis",
        seoDescriptionEn:
          "Compares marginal vs. average CPA/ROAS to tell you whether a channel or campaign is saturated or still has room to scale. Free, CSV-based.",
      },
      {
        id: "5-3",
        title: "예산 상세 설계",
        seoTitle: "목표 CPI·CPA·ROAS에 맞는 예산 배분과 증액 여력(포화도·한계 CPA) 시뮬레이터",
        seoDescription:
          "총 예산 또는 목표 CPI·CPA·ROAS를 슬라이드하면 채널별 관측 최대 지출을 넘지 않도록 권장 총예산과 자동 배분안을 계산합니다. CSV 업로드만으로 바로 확인하세요.",
        titleEn: "Budget detail",
        seoTitleEn: "Budget allocation and headroom (saturation, marginal CPA) for your CPI, CPA, or ROAS goal",
        seoDescriptionEn:
          "Slide a total budget or target CPI, CPA, or ROAS to calculate a recommended total budget and automatic channel allocation without exceeding observed maximum spend. Free — just upload a CSV.",
      },
      {
        id: "5-26",
        title: "ASA 키워드",
        titleEn: "ASA keywords",
        seoTitle: "ASA 키워드 발굴기: Exact 승격·CPT 입찰 조정",
        seoDescription: "Apple Search Ads 검색어에서 Exact 승격 후보와 예산 대비 소진률·목표 CPA 기반 CPT 증감 조치를 찾습니다.",
        seoTitleEn: "ASA Keyword Finder: Exact Promotion & CPT Bids",
        seoDescriptionEn: "Find Exact-promotion candidates and CPT bid actions from Apple Search Ads search-term pacing and target CPA.",
      },
    ],
  },
  {
    id: "06",
    title: "실험 설계 분석",
    desc: "A/B·홀드아웃 실험 설계와 판독, 증분(광고가 실제 만든 몫) 측정.",
    items: [
      {
        id: "5-4",
        title: "A/B 테스트",
        titleEn: "A/B testing",
        seoTitleEn: "Is A vs B Really Different? Free A/B Test Significance Calculator",
        seoDescriptionEn:
          "Design your sample size and judge whether your A/B test result is statistically significant. Free, no signup — paste your numbers or upload a CSV.",
      },
      {
        id: "5-23",
        title: "광고 순증분",
        titleEn: "Incremental lift",
        seoTitleEn: "How Much Did Your Ads Really Cause? Free Incrementality Testing",
        seoDescriptionEn:
          "Measure true incremental lift with holdout tests, on/off comparisons, or DiD pre/post analysis — not just correlation. Free, CSV-based.",
      },
      {
        id: "5-24",
        title: "브랜드 증분",
        titleEn: "Brand lift",
        seoTitleEn: "Did Brand Marketing Create Lift? Free ITS Analysis",
        seoDescriptionEn:
          "Estimate whether a brand campaign added search, direct traffic, or signups with interrupted time series, then route to a stronger holdout design when available.",
      },
    ],
  },
  {
    id: "07",
    title: "기여도·가치 분석",
    desc: "MMM·회귀 기반 마케팅 반응 분석과 핵심 가치(Aha-moment) 발굴.",
    items: [
      // 5-18은 다섯 분석이 공유하는 CSV·매핑 준비 화면이다(목록에는 없고 검색·
      // /start 추천의 착지점으로만 남는다). 분석 다섯은 각각 독립 도구다.
      {
        id: "5-18",
        title: "패널 데이터 준비",
        seoTitle: "마케팅 반응 분석: 한 CSV로 추세·잠식·기여·예측",
        seoDescription:
          "주간 패널 CSV 하나를 매핑해 추세·잠식·MMM 기여·회귀 예측 다섯 분석으로 넘깁니다. 브라우저 안에서만 처리하는 무료 도구.",
        titleEn: "Panel data setup",
        seoTitleEn: "Marketing Response: One CSV for Trend, Cannibalization, MMM, Forecast",
        seoDescriptionEn:
          "Map one weekly panel CSV once and hand it to five analyses — trend, cannibalization, MMM contribution, and forecast. Free, processed only in your browser.",
      },
      {
        id: "5-18-trend",
        title: "추세 분석",
        seoTitle: "마케팅 추세 분석: 계절성·이상 주차 분리",
        seoDescription:
          "광고 효과를 판단하기 전에 자연 추세와 계절성, 이상 주차를 분리해 비교 기준선을 만듭니다.",
        titleEn: "Trend",
        seoTitleEn: "Marketing Trend Analysis: Separate Seasonality and Outlier Weeks",
        seoDescriptionEn:
          "Separate natural trend, seasonality, and irregular weeks to build the baseline other analyses compare against.",
      },
      {
        id: "5-18-paid-organic",
        title: "유입 변화맵",
        seoTitle: "Paid·Organic 변화맵: 주간 반대 움직임 점검",
        seoDescription:
          "Organic과 Paid 성과의 WoW 움직임을 한 궤적으로 보고, 정밀 잠식 진단이 필요한 패턴을 찾습니다.",
        titleEn: "Paid vs Organic",
        seoTitleEn: "Paid · Organic Movement Map: Spot Opposite Weekly Moves",
        seoDescriptionEn:
          "Plot weekly Organic and Paid movement on one path and find the patterns that deserve a deeper cannibalization check.",
      },
      {
        id: "5-18-cannibal",
        title: "잠식 진단",
        seoTitle: "광고 카니발라이제이션 진단: 유료가 오가닉을 먹는지",
        seoDescription:
          "유료 성과가 늘 때 오가닉·브랜드 성과가 줄었는지 네 가지 신호로 점검하고 홀드아웃 후보를 좁힙니다.",
        titleEn: "Cannibalization",
        seoTitleEn: "Ad Cannibalization Diagnosis: Is Paid Replacing Organic?",
        seoDescriptionEn:
          "Check four signals that paid outcomes may be replacing organic or branded demand, then shortlist channels for a holdout.",
      },
      {
        id: "5-18-mmm",
        title: "채널 기여도 (MMM)",
        seoTitle: "MMM 기여 분해: 광고비, 어디서 벌고 어디서 잃는지",
        seoDescription:
          "마케팅 믹스 모델(MMM)로 채널·기본 수요·이벤트의 성과 기여를 분해합니다. CSV 업로드로 바로 실행하는 무료 MMM 도구.",
        titleEn: "Channel contribution (MMM)",
        seoTitleEn: "MMM Contribution: See Where Your Ad Spend Wins",
        seoDescriptionEn:
          "Use marketing mix modeling to decompose channel, base-demand, and event contribution. Free — upload a CSV and run it instantly.",
      },
      {
        id: "5-18-forecast",
        title: "미래 예측",
        seoTitle: "마케팅 회귀 예측: 봉인 OOS 검증과 불확실성",
        seoDescription:
          "예측 전용 회귀와 봉인 OOS 검증으로 다음 기간의 성과와 불확실성 구간을 확인합니다.",
        titleEn: "Forecast",
        seoTitleEn: "Marketing Regression Forecast with Sealed OOS Validation",
        seoDescriptionEn:
          "Run forecast-only regression with sealed out-of-sample validation to assess the next period and its uncertainty.",
      },
      {
        id: "5-20",
        title: "Aha 모먼트",
        titleEn: "Aha moment",
        seoTitleEn: "What Makes Users Stick? Free Aha-Moment Finder",
        seoDescriptionEn:
          "Find which early actions, done how many times within how many days, predict retention (F1/lift grid search). Free, upload an event-level CSV.",
      },
      {
        id: "5-27",
        title: "스토어 전환",
        titleEn: "Store conversion",
        seoTitle: "ASO 스토어 전환 분석: 소스별 전환 분해",
        seoDescription: "스토어 콘솔 CSV로 노출→제품페이지→설치 퍼널을 세우고, 전환율 변화가 트래픽 구성 탓인지 소스별 효율 탓인지 나눠 봅니다.",
        seoTitleEn: "ASO Store Conversion Analysis",
        seoDescriptionEn: "Build the store funnel from a console CSV and split conversion change into traffic mix and per-source efficiency.",
      },
      {
        id: "5-29",
        title: "구성 변화",
        titleEn: "Composition change",
        seoTitle: "세그먼트 구성 변화 분석: 이동인가 내부 변화인가",
        seoDescription: "두 기간의 사용자 구성 변화를 세그먼트 축별로 보고, 캠페인 간 볼륨 이동과 캠페인 내부 변화로 나눕니다. 브라우저에서만 처리합니다.",
        seoTitleEn: "Segment Composition Change Analysis",
        seoDescriptionEn: "Compare two periods to see which audience segment shifted, then split it into movement between campaigns and change inside them, in your browser.",
      },
      { id: "5-30", title: "멀티터치 맵", titleEn: "Multi-touch map", seoTitle: "AppsFlyer 멀티터치 맵", seoTitleEn: "AppsFlyer Multi-touch Map" },
      { id: "5-18-cannibal-detail", title: "잠식 상세", titleEn: "Cannibalization detail", hidden: true },
      {
        id: "5-28",
        title: "액션 생존·이탈",
        titleEn: "Action survival",
        seoTitle: "핵심 액션 생존·이탈 분석: 위험 시점과 반복 가치",
        seoDescription: "정의한 핵심 액션의 유지 기간과 이탈·종료 여부 CSV로 생존율·위험 구간·관측기간 반복 가치를 계산합니다. 중도절단을 반영하며 브라우저에서만 처리합니다.",
        seoTitleEn: "Action Survival & Drop-off Analysis",
        seoDescriptionEn: "Estimate survival, drop-off timing, segment differences, and observed-horizon recurring value from censored action data in your browser.",
      },
      {
        id: "5-25",
        title: "채널 중복 점검",
        titleEn: "Channel overlap",
        seoTitle: "VIF 다중공선성 진단: MMM 전 채널 지출 점검",
        seoDescription: "채널별 지출이 같이 움직여 MMM 기여도 분리가 어려운지 VIF와 상관관계로 점검합니다.",
        seoTitleEn: "VIF Multicollinearity Check Before MMM",
        seoDescriptionEn: "Use VIF and channel-spend correlation to check whether MMM can separate channel contribution.",
      },
    ],
  },
  // ── Content Analytics — 퍼포먼스 엔진(regMath·ahaMath)을 콘텐츠 도메인으로
  // 리라벨. 내부 id(9-x)는 불변(§4.1), 표시번호는 SECTIONS 위치로 계산. 파일럿 2종. ──
  {
    id: "09",
    title: "소재·콘텐츠 분석",
    desc: "소재(크리에이티브) 성과·피로도 진단과, 콘텐츠 성과 CSV로 어떤 제작 요소가 성과를 끌어올리는지 진단.",
    // 소재 분석(9-6, 구 5-6 통합)이 이 섹션의 대표 도구 — 퍼포먼스 소재 분석과 콘텐츠
    // 도메인 도구(요소 분석기 등)를 같은 섹션에 둔다. 9-2/9-3/9-7은 아직 미완성이라
    // hidden(라우팅·findMeta는 살아있어 직접 링크는 안 깨짐 — "삭제"가 아니라 "숨김").
    items: [
      {
        id: "9-6",
        title: "소재 피로도",
        titleEn: "Creative fatigue",
        seoTitleEn: "Which Creative Should You Replace? Free Fatigue Analysis",
        seoDescriptionEn:
          "Analyze creative performance, fatigue over time, and which attributes (hook, format, message) actually drive results. Free, upload a creative-level CSV.",
      },
      {
        id: "9-1",
        title: "콘텐츠 요소",
        titleEn: "Content elements",
        seoTitleEn: "Which Content Elements Drive Results? Free Regression Analyzer",
        seoDescriptionEn: "Estimate how hooks, formats, lengths, and message angles relate to content performance with regression controls and clear evidence limits. Free, browser-only CSV analysis.",
      },
      { id: "9-2", title: "킬러 콘텐츠", hidden: true },
      { id: "9-3", title: "콘텐츠 변동", titleEn: "Content shifts", hidden: true },
      { id: "9-7", title: "콘텐츠 대시보드", titleEn: "Content dashboard", hidden: true },
    ],
  },
];

// ── 사이드바·브레드크럼 표시 번호 SSOT (§12.6: 내부 route id는 절대 불변,
// 표시 번호만 이 SECTIONS 기준으로 계산) ────────────────────────────────
// 가이드(구 SOP, 01~04)와 분석(구 05~07)을 병렬 두 섹션으로 분리 — 예전
// PHASES(p1 셋업/p2 운영/p3 운영후분석/p4 운영)가 01~04를 불균등하게 묶고
// p4.groups에 존재하지 않는 "10" 그룹을 참조하던 죽은 참조·왜곡 모두 제거.
export const SECTIONS = [
  { id: "guide", label: "가이드", groups: ["01", "02", "03", "04"] },
  // 콘텐츠(09)를 분석 섹션으로 흡수 — 별도 "콘텐츠 분석" 카테고리 제거(사이드바·
  // 브레드크럼 자동 반영). slug(/content/*)는 SEO·북마크 보존 위해 그대로 둠.
  { id: "analysis", label: "분석", groups: ["08", "05", "06", "07", "09"] },
];

export function findGroupSection(groupId) {
  return SECTIONS.find((s) => s.groups.includes(groupId)) || null;
}

// 표시 번호를 붙일 항목인지. 가이드(SOP 01~04)는 번호가 실제 문서 체계라 유지하고,
// 분석 섹션은 붙이지 않는다 — 사이드바가 IA 그룹이 아니라 TOOL_JOURNEY 스테이지를
// 그리기 때문에 그룹 기준 번호("03 선택" 아래 2-3·5-1)가 화면 계층과 어긋났다.
// 도구 번호는 라우트 id도 아니어서 사용자에게 주는 정보가 없다.
export function isNumberedDocItem(itemId) {
  const meta = findMeta(itemId);
  if (!meta) return false;
  return findGroupSection(meta.group.id)?.id === "guide";
}

export function findMeta(itemId) {
  for (const g of IA) {
    const it = g.items.find((x) => x.id === itemId);
    if (it) return { ...it, group: g };
  }
  return null;
}

// "가이드 1" / "분석 2" — 섹션 내 그룹 순번(1-based). locale="en"이면 section.label을
// SECTION_LABEL_EN(enNavCopy.js)으로 오버레이(Header breadcrumb EN 대응 — 없으면 KR 폴백).
export function displayGroupNumber(groupId, locale = "ko") {
  const section = findGroupSection(groupId);
  if (!section) return groupId;
  const label = locale === "en" ? SECTION_LABEL_EN[section.id] || section.label : section.label;
  return `${label} ${section.groups.indexOf(groupId) + 1}`;
}

// "가이드 1-1" / "분석 2-3" — 섹션 내 그룹 순번-그룹 내 항목 순번.
export function displayItemNumber(itemId, locale = "ko") {
  const meta = findMeta(itemId);
  if (!meta) return itemId;
  const section = findGroupSection(meta.group.id);
  if (!section) return itemId;
  const label = locale === "en" ? SECTION_LABEL_EN[section.id] || section.label : section.label;
  const groupNum = section.groups.indexOf(meta.group.id) + 1;
  const itemNum = meta.group.items.findIndex((it) => it.id === itemId) + 1;
  return `${label} ${groupNum}-${itemNum}`;
}

// 사이드바용 짧은 번호(라벨 없음) — 섹션 헤더가 이미 라벨을 보여주므로 그룹/항목
// 칩에서는 숫자만("1"/"1-1"). 브레드크럼은 위 라벨-포함 버전을 그대로 사용.
export function displayGroupNumberShort(groupId) {
  const section = findGroupSection(groupId);
  if (!section) return groupId;
  return String(section.groups.indexOf(groupId) + 1);
}

export function displayItemNumberShort(itemId) {
  const meta = findMeta(itemId);
  if (!meta) return itemId;
  const section = findGroupSection(meta.group.id);
  if (!section) return itemId;
  const groupNum = section.groups.indexOf(meta.group.id) + 1;
  const itemNum = meta.group.items.findIndex((it) => it.id === itemId) + 1;
  return `${groupNum}-${itemNum}`;
}

// persist 저장 대상 = "설정만"(§2.2). 원본 CSV(csvGroups·csvData)·필터 Set·차트상태는
// 제외. export하여 불변식(원본 데이터 미저장)을 골든으로 잠금(useDataStore.test.js).
// 이벤트 마커는 사용자가 직접 입력한 날짜 + 짧은 라벨("브랜드 캠페인 시작")이다.
// 원본 CSV 행이 아니므로 §2.2(원본 미저장)에 걸리지 않지만, 무한정 쌓이지 않도록
// 개수·길이를 제한해 저장한다. 저장하지 않으면 새로고침마다 사라져 "왜 이랬는지"를
// 기록하는 유일한 장치가 매번 증발한다(기능은 이미 완성돼 있는데 배선만 빠져 있었다).
export { sanitizeEventMarkers } from "@/lib/project/eventMarkers";

// 효율 CSV는 금액 단위를 숫자만으로 알 수 없어 예전에는 업로드 뒤 통화 선언을 강제했다.
// 이제는 기억한 선택(계정 → 이 브라우저) 또는 화면 언어로 채우고, 틀리면 업로드 화면에서
// 바꾼다. 데모는 자기 통화를 갖고 오고, 이미 선언된 값은 건드리지 않는다.
export function withDefaultSourceCurrency(data, group, remembered) {
  if (group !== "efficiency" || !data?.raw?.length || isDemoData(data) || normalizeSourceCurrency(data.currency)) return data;
  return { ...data, currency: defaultSourceCurrency({ remembered, locale: documentLocale() }) };
}

export const persistPartialize = (state) => {
  const persisted = {
    activeProjectId: state.activeProjectId,
    viewConfig: state.viewConfig,
    customMetrics: state.customMetrics,
    customCharts: state.customCharts,
    // 분석가 모드는 표시 설정만 저장한다. 원본 CSV·매핑·필터는 포함하지 않는다.
    analystMode: state.analystMode === true,
    // 원본 데이터 통화 선택(KRW|USD)만 저장한다. 금액·파일 정보는 없다.
    preferredSourceCurrency: normalizeSourceCurrency(state.preferredSourceCurrency),
    decisionPersistenceEnabled: state.decisionPersistenceEnabled === true,
    // v4부터 이 값은 마이그레이션 판별에 쓰인다. 이전에는 세션 값이라 명시적
    // 거절과 "한 번도 묻지 않음"을 구별할 수 없어 기본값 전환 때 선택을 덮었다.
    decisionPersistencePreferenceSet: state.decisionPersistencePreferenceSet === true,
    eventMarkers: sanitizeEventMarkers(state.eventMarkers),
  };
  const isPendingExpandedConsent = state.decisionPersistenceEnabled !== true
    && state.decisionPersistencePreferenceSet !== true
    && Array.isArray(state.decisionRecords)
    && state.decisionRecords.length > 0;
  if (state.decisionPersistenceEnabled === true || isPendingExpandedConsent) {
    // v2~v4에서 이미 동의받아 저장하던 결정 요약은 원본 파일까지 포함하는 새
    // 범위를 다시 선택할 때까지 보존한다. 사용자가 거절하면 preferenceSet=true가
    // 되어 다음 persist에서 제거되고 현재 세션 기록만 남는다.
    persisted.decisionRecords = sanitizeDecisionReviewRecords(state.decisionRecords);
  }
  return persisted;
};

// 서버(SSR)·테스트(node) 환경에는 localStorage가 없음 — no-op 폴백으로 persist가
// setItem에서 throw하지 않게(브라우저에선 실제 localStorage 사용). 클라이언트 전용 저장.
const noopStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

// persist 스키마 버전 마이그레이션 훅. v2부터 opt-in 결정 요약을 지원하며, v1
// payload에 우연히 같은 키가 있어도 동의로 간주하지 않고 제거한다.
export function persistMigrate(persistedState, version) {
  const isPlainObject = persistedState && typeof persistedState === "object" && !Array.isArray(persistedState);
  const state = isPlainObject ? { ...persistedState } : {};
  // 앞으로 감은 버전에서 되돌아온 payload(배포 롤백 등)는 동의 범위를 신뢰하지
  // 않는다. v2~v4의 ON이 "결정 요약"만이었다가 v5에서 원본 파일까지로 넓어졌듯,
  // 미래 버전의 ON이 무엇에 대한 동의였는지 이 코드는 알 수 없다. 모르는 동의를
  // 넓게 해석하느니 다시 묻는다(§8) — 아래 확대 분기와 같은 자세다.
  const isFromFutureVersion = Number.isFinite(version) && version > APP_PERSIST_VERSION;
  const needsExpandedStorageConsent = (version >= 2 && version < 5 && state.decisionPersistenceEnabled === true)
    || (isFromFutureVersion && state.decisionPersistenceEnabled === true);
  // v3 전 payload에는 분석가 모드가 없었다. 기존 마케터 UX를 보존하기 위해 off가 기본이다.
  state.analystMode = version >= 3 && state.analystMode === true;
  if (version < 2) {
    // v1에는 결정 기록 동의 기능 자체가 없었다. 우연히 같은 키가 있어도
    // 동의로 해석하지 않는다.
    state.decisionPersistenceEnabled = false;
  } else if (version < 4) {
    // v1~v3은 opt-in인데 "거절" 신호를 영속하지 않아, 기존 false가 명시 거절인지
    // 미선택인지 소급 판별할 수 없다. 이 상태에서 ON으로 올리면 거절자를 조용히
    // 뒤집을 수 있으므로 기존 사용자는 OFF로 보수적으로 유지한다. 새 설치만 초기
    // 상태(true)를 받아 기본 ON이 된다.
    state.decisionPersistenceEnabled = state.decisionPersistenceEnabled === true;
  }
  if (needsExpandedStorageConsent) {
    // v2~v4의 ON은 "결정 요약" 저장 동의였다. 원본 CSV/XLSX까지 저장하는 현재
    // 계약으로 소급 확대하지 않는다. 기존 요약은 종전 동의 범위로 보존하되,
    // 새 범위를 계속 쓸지 사용자가 직접 선택하도록 preferenceSet을 내린다.
    return {
      ...state,
      decisionPersistenceEnabled: false,
      decisionPersistencePreferenceSet: false,
      decisionRecords: sanitizeDecisionReviewRecords(state.decisionRecords),
    };
  }
  if (state.decisionPersistenceEnabled !== true) {
    delete state.decisionRecords;
    return { ...state, decisionPersistenceEnabled: false, decisionPersistencePreferenceSet: state.decisionPersistencePreferenceSet === true };
  }
  return {
    ...state,
    decisionPersistenceEnabled: true,
    decisionPersistencePreferenceSet: state.decisionPersistencePreferenceSet === true,
    decisionRecords: sanitizeDecisionReviewRecords(state.decisionRecords),
  };
}

export const useAppStore = create(persist((set, get) => ({

  // 블로그 예시 결과에서 도구로 넘어온 방문 — 도착 화면(시안 E)이 "어디서 왔고 무엇을 보고
  // 있는지"를 한 줄로 말한다. 휘발(persist 대상 아님). 공개 글 식별자·제목만 담고 CSV 값은 싣지 않는다.
  blogArrival: null,
  setBlogArrival: (arrival) => set({ blogArrival: arrival }),

  // "내 데이터로 분석 시작"(게이트) 선택 시 true → 전 도구 데모 자동로드 억제(빈
  // 업로드 화면 유지). 휘발(세션 한정) — 새로고침 시 리셋(첫인상 데모 복원). "데모
  // 보기"류 명시 로드는 false로 되돌림.
  demoDisabled: false,
  setDemoDisabled: (v) => set({ demoDisabled: !!v }),

  // Navigation State
  currentRouteId: "home",
  // 마지막으로 연 분석 도구(5-x·9-x). 프로젝트가 비어 있을 때 '방금 본 분석으로 돌아가기'에 쓴다.
  // 저장하지 않는다(partialize 밖) — 세션 안의 이음매일 뿐 기록이 아니다.
  lastToolRouteId: null,
  // On route change, swap the csvData mirror to the newly-active group's slice
  // so the rendered tool sees ITS group's data (efficiency family shares one
  // slice; aha/creative/experiment/response are isolated). The existing page.js
  // effect already calls this on every navigation (incl. browser back/forward),
  // so the mirror swap is automatic with no page.js structural change.
  setCurrentRouteId: (id) => set((state) => {
    // 주간 검토·가이드처럼 CSV를 소비하지 않는 경로가 효율 CSV로 강제 전환되면,
    // 다른 도구에서 저장한 결정의 비교 기준이 바뀐다. 마지막 실제 도구 그룹을 유지한다.
    const routeGroup = TOOL_GROUP[id];
    const activeDataGroup = routeGroup || state.activeDataGroup || "efficiency";
    return {
    currentRouteId: id,
    lastToolRouteId: routeGroup && /^[59]-/.test(id) ? id : state.lastToolRouteId,
    activeDataGroup,
    // 슬라이스가 없는 그룹으로 이동해도 미러는 항상 객체여야 한다. undefined가 되면
    // csvData.headers 같은 직접 접근이 렌더 throw로 도구를 통째로 죽인다(5-24 사고).
    csvData: state.csvGroups[activeDataGroup] || EMPTY_SLICE(),
    // 같은 CSV grain은 같은 필터를 이어 쓰고, 다른 grain으로 이동하면 그 그룹의
    // 필터로 교체한다. 다른 데이터에 이전 채널/국가 필터가 남는 cross-grain 사고 방지.
    dashboardFilter: state.dashboardFilterGroups[activeDataGroup] || EMPTY_DASHBOARD_FILTER(),
  };
  }),

  // 첫 방문은 다크. RootDocument가 복원한 사용자 선택은 Header에서 동기화한다.
  isDarkMode: true,
  toggleTheme: () => set((state) => ({ isDarkMode: !state.isDarkMode })),

  // 분석가 모드 — 진단·재현 레이어의 전역 표시 설정. CSV나 매핑과 달리 민감 데이터가
  // 아닌 UI 환경설정이므로 persist allowlist에만 포함한다.
  analystMode: false,
  setAnalystMode: (on) => set({ analystMode: !!on }),

  // Command Palette State (CMDK)
  isCmdkOpen: false,
  setCmdkOpen: (isOpen) => set({ isCmdkOpen: isOpen }),

  // 모바일 도구 안내 배너(§12.13 피드백 넛지와 동일 스타일) — 세션 한정 dismiss.
  // persist 대상 아님(partialize 미포함) → 새로고침 시 리셋, 매 세션 다시 노출.
  mobileNudgeDismissed: false,
  dismissMobileNudge: () => set({ mobileNudgeDismissed: true }),

  // 기존 호출부 호환용 분석 실행 래퍼. 전면 광고 게이트는 제거했고 즉시 실행한다.
  requestAd: (cb) => { if (cb) cb(); },

  // 5-18 허브에서 확정한 컬럼 역할은 같은 브라우저 세션의 하위 분석 화면에서만
  // 이어 쓴다. CSV 원본과 함께 persist하지 않으므로 새로고침 뒤에는 재업로드가
  // 필요하며, 민감 원자료가 localStorage에 남지 않는다.
  responseMappingSession: { raw: null, colMap: null, weekStart: "monday" },
  setResponseMappingSession: (session) => set({ responseMappingSession: session }),

  // 결정·검토 루프는 모든 도구가 공유하는 세션 상태다. 이 플래그가 켜져 있으면
  // persistPartialize가 allowlist 요약을 localStorage에 포함하고, CsvUploader가
  // 업로드 원본을 IndexedDB 워크스페이스에 보관한다(90일 만료 + /storage 삭제 화면).
  // 원본 CSV, 매핑, inputSignature, 차트 데이터는 **레코드 스키마**에 들어갈 수 없다.
  // 단, 사용자가 선택한 비교 범위(차원 필터)만 결정 검증을 위해 축약해 저장할 수 있다.
  //
  // **기본값은 ON(opt-out)이다.** 여기 "명시적으로 켠 경우에만"이라고 적혀 있었지만
  // 코드는 반대였고, DecisionStorageConsentNotice는 `!enabled`일 때만 뜨므로 신규
  // 사용자에게는 아예 렌더되지 않는다(과거 거절 사용자 마이그레이션 전용). 고지는
  // 저장 후 안내(CsvUploader의 csv-memory-note) + /storage 삭제 화면이 맡는다.
  // 서버 전송은 어느 경우에도 없다(§2.2). 기본값을 OFF로 바꾸는 것은 제품 결정이며,
  // 바꾼다면 이 주석과 ARCHITECTURE.md §4의 서술을 함께 고칠 것.
  decisionPersistenceEnabled: true,
  decisionPersistencePreferenceSet: false,
  decisionPersistencePromptSeen: false,
  decisionSessionRecordIds: new Set(),
  decisionRecords: [],
  markDecisionPersistencePromptSeen: () => set({ decisionPersistencePromptSeen: true }),
  setDecisionPersistenceEnabled: (enabled) => {
    const shouldEnable = enabled === true;
    if (shouldEnable && !canUseDecisionStorage()) return false;
    set({ decisionPersistenceEnabled: shouldEnable, decisionPersistencePreferenceSet: true });
    if (!shouldEnable) {
      // localStorage의 결정 요약은 partialize 조건이 제거하는 반면, 원본 파일은
      // 별도 IndexedDB에 있다. 둘을 같은 선택에서 함께 지워야 "저장 끄기"가
      // 실제로 사생활 통제가 된다. 현재 세션 기록은 의도적으로 남긴다.
      clearWorkspaceDatasets().catch(error => set({workspaceStorageError:error?.code || "WORKSPACE_STORAGE_UNKNOWN"}));
      set(state=>{
        const forget = data => data?.workspaceWrite || data?.workspacePersistedSource
          ? {...data,workspaceWrite:null,workspacePersistedSource:null,workspaceSavedAt:null} : data;
        const csvGroups = Object.fromEntries(Object.entries(state.csvGroups).map(([group,data])=>[group,forget(data)]));
        const csvData = state.csvData===state.csvGroups[state.activeDataGroup] ? csvGroups[state.activeDataGroup] : forget(state.csvData);
        return {csvGroups,csvData,
          workspaceDatasetSummaries: [], projects: [], eventMarkers: [], workspaceStorageError: null};
      });
    }
    return true;
  },
  addDecisionRecord: (draft) => set((state) => {
    if (!hasPaidAccess(state.entitlement)) return { upgradeReason: "project_limit" };
    const now = new Date().toISOString();
    const data = state.csvGroups[groupForRoute(draft?.toolId)] || state.csvData;
    const dataOrigin = decisionDataOrigin(data);
    const normalized = sanitizeDecisionReviewRecord({ ...draft, dataOrigin }, draft?.toolId);
    if (!normalized) return {};
    const isUniqueId = normalized.id && !state.decisionRecords.some((record) => record.id === normalized.id);
    const id = isUniqueId ? normalized.id : nextDecisionRecordId(state.decisionRecords);
    const decisionSessionRecordIds = new Set(state.decisionSessionRecordIds);
    decisionSessionRecordIds.add(id);
    return {
      decisionSessionRecordIds,
      decisionRecords: [{
        ...normalized,
        id,
        createdAt: normalized.createdAt || now,
        updatedAt: now,
      }, ...state.decisionRecords],
    };
  }),
  importDecisionRecords: (rows, fallbackToolId = "") => set((state) => {
    if (!hasPaidAccess(state.entitlement)) return { upgradeReason: "project_limit" };
    return { decisionRecords: mergedDecisionRecords(state, rows, fallbackToolId) };
  }),
  updateDecisionRecord: (id, patch) => set((state) => !hasPaidAccess(state.entitlement) ? ({ upgradeReason: "project_limit" }) : ({
    decisionRecords: state.decisionRecords.map((record) => {
      if (record.id !== id) return record;
      const normalized = sanitizeDecisionReviewRecord({ ...record, ...patch, id: record.id, createdAt: record.createdAt });
      return normalized ? { ...normalized, updatedAt: new Date().toISOString() } : record;
    }),
  })),
  commitDecisionRecords: async (records, previousRecords) => {
    const state = get();
    if (!hasPaidAccess(state.entitlement)) throw new Error("PRO_REQUIRED");
    if (!state.decisionPersistenceEnabled) throw new Error("STORAGE_DISABLED");
    const shouldSave = () => get().activeProjectId === state.activeProjectId && !get().projectSwitching
      && get().decisionPersistenceEnabled && hasPaidAccess(get().entitlement) && get().decisionRecords === previousRecords;
    // First import and its default project commit atomically, too.
    const saved = await updateProject(state.activeProjectId, { decisions: records }, shouldSave, state.entitlement, { initializeEmpty: !state.projects.length });
    if (!saved) throw new Error("SAVE_CONTEXT_CHANGED");
    set(current => current.activeProjectId !== state.activeProjectId || current.decisionRecords !== previousRecords ? {} : {
      decisionRecords: saved.decisions, projects: current.projects.some(project => project.id === saved.id)
        ? current.projects.map(project => project.id === saved.id ? saved : project) : [...current.projects, saved], projectError: null,
    });
    return saved;
  },
  commitDecisionRecord: async (id, patch) => {
    const state = get();
    const existing = state.decisionRecords.find(record => record.id === id);
    if (!existing) throw new Error("INVALID_REVIEW");
    const record = sanitizeDecisionReviewRecord({ ...existing, ...patch, id, createdAt: existing.createdAt, updatedAt: new Date().toISOString() });
    if (!record) throw new Error("INVALID_REVIEW");
    return get().commitDecisionRecords(state.decisionRecords.map(item => item.id === id ? record : item), state.decisionRecords);
  },
  commitImportedDecisionRecords: async (rows, fallbackToolId = "") => {
    const state = get();
    return get().commitDecisionRecords(mergedDecisionRecords(state, rows, fallbackToolId), state.decisionRecords);
  },
  removeDecisionRecord: (id) => set((state) => ({
    decisionRecords: state.decisionRecords.filter((record) => record.id !== id),
    decisionSessionRecordIds: new Set([...state.decisionSessionRecordIds].filter((recordId) => recordId !== id)),
  })),
  clearDecisionRecords: () => set({ decisionRecords: [], decisionSessionRecordIds: new Set() }),

  // ── 스토어 운영 이벤트(액션 로그) — 5-27 ─────────────────────────────────
  // 세션 메모리 전용이다(§7 localStorage 영속 금지). 오래 들고 갈 방법은 CSV
  // 다운로드이고, 그 CSV를 다시 올리면 그대로 복구된다.
  // 여기 담기는 건 사용자가 직접 적은 이벤트뿐 — CSV에서 뽑은 이벤트는
  // 원본에 이미 있으므로 저장하지 않는다(중복 소유 금지).
  storeEventsManual: [],
  setStoreEventsManual: (events) => set({ storeEventsManual: mergeStoreEvents(events) }),
  addStoreEvents: (events) => set((state) => ({ storeEventsManual: mergeStoreEvents(state.storeEventsManual, events) })),
  removeStoreEvent: (date, label) => set((state) => ({
    storeEventsManual: state.storeEventsManual.filter((event) => !(event.date === date && event.label === label)),
  })),
  clearStoreEvents: () => set({ storeEventsManual: [] }),

  // 구조화된 분석 연결 상태. 모두 세션 메모리 전용이며 persistPartialize에 포함하지
  // 않는다. 원본 행 대신 집계 결과·설정만 보관한다.
  analysisHandoff: null,
  setAnalysisHandoff: (handoff) => set({ analysisHandoff: handoff }),
  clearAnalysisHandoff: () => set({ analysisHandoff: null }),
  // 도치가 확인한 원본·매핑과 이어서 열 수 있는 분석 목록. 원본 행은 persist 대상이
  // 아니므로 새로고침 뒤에는 남지 않으며, 브라우저 메모리 안의 페이지 이동에서만 쓴다.
  dochiAnalysisSession: null,
  setDochiAnalysisSession: (session) => set({ dochiAnalysisSession: session }),
  clearDochiAnalysisSession: () => set({ dochiAnalysisSession: null }),
  findingsByGroup: {},
  publishFinding: (finding) => set((state) => {
    if (!validateFinding(finding)) return {};
    const group = finding.dataGroup;
    const current = state.findingsByGroup[group] || [];
    return {
      findingsByGroup: {
        ...state.findingsByGroup,
        [group]: [...current.filter((item) => item.id !== finding.id && item.toolId !== finding.toolId), finding],
      },
    };
  }),
  clearFindingsForGroup: (group) => set((state) => ({
    findingsByGroup: { ...state.findingsByGroup, [group]: [] },
  })),
  reportDraft: { schemaVersion: 1, title: "", period: null, blocks: [], notes: [] },
  setReportMeta: (patch) => set((state) => ({ reportDraft: { ...state.reportDraft, ...patch } })),
  addReportBlock: (block) => set((state) => ({
    reportDraft: {
      ...state.reportDraft,
      blocks: collectReportBlock(state.reportDraft.blocks, block),
    },
  })),
  removeReportBlock: (id) => set((state) => ({
    reportDraft: { ...state.reportDraft, blocks: state.reportDraft.blocks.filter((item) => item.id !== id) },
  })),
  moveReportBlock: (id, direction) => set((state) => {
    const blocks = [...state.reportDraft.blocks];
    const from = blocks.findIndex((item) => item.id === id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= blocks.length) return {};
    [blocks[from], blocks[to]] = [blocks[to], blocks[from]];
    return { reportDraft: { ...state.reportDraft, blocks } };
  }),
  setReportNote: (text) => set((state) => ({
    reportDraft: {
      ...state.reportDraft,
      notes: text ? [{ id: "weekly-note", text: String(text) }] : [],
    },
  })),
  ...projectStoreActions(set, get, () => ({
    csvGroups: buildGroupMap(EMPTY_SLICE), csvData: EMPTY_SLICE(),
    analyzedByGroup: buildGroupMap(() => null), csvClearedByGroup: buildGroupMap(() => true),
    dashboardFilterGroups: buildGroupMap(EMPTY_DASHBOARD_FILTER), dashboardFilter: EMPTY_DASHBOARD_FILTER(),
    findingsByGroup: buildGroupMap(() => []), analysisHandoff: null, dochiAnalysisSession: null,
    responseMappingSession: { raw: null, colMap: null, weekStart: "monday" },
    reportDraft: { schemaVersion: 1, title: "", period: null, blocks: [], notes: [] },
    workspaceDatasetSummaries: [], workspaceRestoreStatus: "idle", pendingProjectConfig: null,
    storeEventsManual: [], eventMarkers: [], viewConfig: {}, customMetrics: {}, customCharts: {},
  })),
  pendingSavedAnalysis: null,
  pendingProjectConfig: null,
  setPendingProjectConfig: (project) => set({ pendingProjectConfig: project }),
  applyProjectConfig: (project, compatibleGroups = []) => set((state) => {
    const allowed = new Set(compatibleGroups);
    const csvGroups = { ...state.csvGroups };
    const dashboardFilterGroups = { ...state.dashboardFilterGroups };
    Object.entries(project.groups || {}).forEach(([group, config]) => {
      if (!allowed.has(group) || !csvGroups[group]) return;
      const headers = new Set(csvGroups[group].headers || []);
      const safeMapping = Object.fromEntries(Object.entries(config.mapping || {}).filter(([header, field]) =>
        headers.has(header) && (field === "__ignore__" || Boolean(STANDARD_FIELDS[field]))
      ));
      const safeBindingsV2 = (config.mappingBindingsV2 || []).filter((binding) =>
        binding
        && headers.has(binding.sourceColumn)
        && (binding.canonicalKey == null || Boolean(CANONICAL_FIELDS[binding.canonicalKey]))
        && (binding.decision === "SUGGEST" || binding.decision === "UNKNOWN")
      ).map((binding) => ({
        schemaVersion: 2,
        sourceColumn: binding.sourceColumn,
        canonicalKey: binding.canonicalKey,
        role: binding.role,
        decision: binding.decision,
        member: binding.member || null,
        unit: binding.unit || null,
        window: binding.window || null,
        source: "project_v2",
        modelVersion: binding.modelVersion || "semantic-mapper-0.1.0",
      }));
      csvGroups[group] = { ...csvGroups[group], mapping: safeMapping, mappingBindingsV2: safeBindingsV2 };
      const filters = config.filters || {};
      dashboardFilterGroups[group] = {
        dateStart: filters.dateStart || null,
        dateEnd: filters.dateEnd || null,
        compareEnabled: Boolean(filters.compareEnabled),
        comparisonStart: filters.comparisonStart || null,
        comparisonEnd: filters.comparisonEnd || null,
        comparisonPreset: filters.comparisonPreset === "previousYear" || filters.comparisonPreset === "custom" ? filters.comparisonPreset : "previous",
        platforms: new Set(filters.platforms || []),
        countries: new Set(filters.countries || []),
        channels: new Set(filters.channels || []),
        sources: new Set(filters.sources || []),
      };
    });
    const activeGroup = groupForRoute(state.currentRouteId);
    return {
      ...(allowed.has("efficiency") ? dashboardControlPatch(project.viewConfig?.["analysis-inputs:5-2"]?.recipeSteps) : {}),
      viewConfig: project.viewConfig || {},
      customMetrics: project.customMetrics || {},
      customCharts: project.customCharts || {},
      csvGroups,
      dashboardFilterGroups,
      csvData: csvGroups[activeGroup] || EMPTY_SLICE(),
      dashboardFilter: dashboardFilterGroups[activeGroup] || EMPTY_DASHBOARD_FILTER(),
      analyzedByGroup: { ...state.analyzedByGroup, ...Object.fromEntries([...allowed].map((group) => [group, null])) },
      pendingProjectConfig: compatibleGroups.length === Object.keys(project.groups || {}).length ? null : project,
    };
  }),

  // CSV Data State — group-scoped slices + an active-group mirror.
  // Consumers keep reading `s.csvData` unchanged; scoping happens by storing
  // per-group and swapping the mirror on route change (see setCurrentRouteId).
  csvGroups: buildGroupMap(EMPTY_SLICE),
  // 원본 파일은 Zustand persist에 넣지 않는다. IndexedDB 전용 모듈이 Blob을 소유하고,
  // 여기에는 목록·복원 상태만 둔다. 그래서 localStorage 용량/SSR hydration과 섞이지 않는다.
  workspaceDatasetSummaries: [],
  workspaceRestoreStatus: "idle",
  workspaceStorageError: null,
  workspaceExpiredCount: 0,
  // 복원 시도했지만 읽지 못한 그룹. 화면이 "몇 건이 안 열렸는지"를 말할 수 있게
  // 개수가 아니라 그룹 이름을 남긴다.
  workspaceUnreadableGroups: [],
  // 저장 당시와 표준키 어휘가 달라져 복원하며 매핑을 다시 인식한 그룹.
  workspaceRemappedGroups: [],
  refreshWorkspaceDatasets: async () => {
    const projectId = get().activeProjectId;
    try {
      const datasets = await listWorkspaceDatasets(projectId);
      if (get().activeProjectId === projectId) set({ workspaceDatasetSummaries: datasets, workspaceStorageError: null });
      return datasets;
    } catch (error) {
      set({ workspaceStorageError: error?.code || "WORKSPACE_STORAGE_UNKNOWN" });
      return [];
    }
  },
  restoreWorkspaceDatasets: async () => {
    if (get().decisionPersistenceEnabled !== true) return [];
    const projectId = get().activeProjectId;
    set({ workspaceRestoreStatus: "loading", workspaceStorageError: null });
    try {
      const sweep = await sweepExpiredWorkspaceDatasets(Date.now(), projectId);
      const summaries = sweep.keep;
      // 한 건이 못 읽혀도 나머지는 복원한다. Promise.all은 첫 거부에서 전체를
      // 버려서, 손상된 파일 하나가 멀쩡한 작업 전부를 "복원 실패"로 만들었다.
      // 못 읽은 건은 세어서 화면이 몇 건인지 말할 수 있게 남긴다(§8 — 조용히
      // 사라지게 두지 않는다).
      const outcomes = await Promise.all(summaries.map(async (summary) => {
        try {
          const entry = await readWorkspaceDataset(summary.group, projectId);
          return entry ? [summary.group, await restoreWorkspaceSlice(entry)] : null;
        } catch {
          return { unreadableGroup: summary.group };
        }
      }));
      const unreadableGroups = outcomes.filter((item) => item && item.unreadableGroup).map((item) => item.unreadableGroup);
      const restored = outcomes.filter((item) => Array.isArray(item));
      // 구세대 레코드라 매핑을 다시 인식한 그룹. 조용히 바꾸면 사용자가 예전에
      // 손으로 고친 매핑이 사라진 걸 모른다 — 화면이 말하게 한다(§8).
      const remappedGroups = restored.filter(([, slice]) => slice?.mappingRefreshed).map(([group]) => group);
      set((state) => {
        if (state.activeProjectId !== projectId || !state.decisionPersistenceEnabled) return {};
        const csvGroups = { ...state.csvGroups };
        restored.filter(Boolean).forEach(([group, slice]) => {
          // 현재 세션에서 사용자가 이미 올린 파일을 늦은 복원이 덮지 않는다.
          // 통화 선언 없이 저장된 옛 파일도 업로드와 같은 기본값으로 연다(다시 묻지 않는다).
          if (!(csvGroups[group]?.raw || []).length) csvGroups[group] = withDefaultSourceCurrency(slice, group, state.preferredSourceCurrency);
        });
        return {
          csvGroups,
          csvData: csvGroups[state.activeDataGroup] || EMPTY_SLICE(),
          workspaceDatasetSummaries: summaries,
          workspaceExpiredCount: sweep.expired.length,
          workspaceUnreadableGroups: unreadableGroups,
          workspaceRemappedGroups: remappedGroups,
        };
      });
      const project = await readProject(projectId);
      if (get().activeProjectId === projectId) await get().restoreProjectConfiguration(project);
      if (get().activeProjectId === projectId) set({ workspaceRestoreStatus: "ready" });
      return summaries;
    } catch (error) {
      set({ workspaceRestoreStatus: "failed", workspaceStorageError: error?.code || "WORKSPACE_STORAGE_UNKNOWN" });
      return [];
    }
  },
  removeWorkspaceDataset: async (group) => {
    const projectId = get().activeProjectId;
    try {
      await removeWorkspaceDataset(group, projectId);
      set((state) => {
        if (state.activeProjectId !== projectId) return {};
        const isActive = state.activeDataGroup === group;
        return {
          workspaceDatasetSummaries: state.workspaceDatasetSummaries.filter((entry) => entry.group !== group),
          csvGroups: { ...state.csvGroups, [group]: EMPTY_SLICE() },
          csvData: isActive ? EMPTY_SLICE() : state.csvData,
          analyzedByGroup: { ...state.analyzedByGroup, [group]: null },
          csvClearedByGroup: { ...state.csvClearedByGroup, [group]: true },
        };
      });
      return true;
    } catch (error) {
      set({ workspaceStorageError: error?.code || "WORKSPACE_STORAGE_UNKNOWN" });
      return false;
    }
  },
  clearWorkspaceDatasets: async () => {
    try {
      await clearWorkspaceDatasets();
      set({
        projects: [], decisionRecords: [], eventMarkers: [], viewConfig: {}, customMetrics: {}, customCharts: {},
        workspaceDatasetSummaries: [],
        csvGroups: buildGroupMap(EMPTY_SLICE),
        csvData: EMPTY_SLICE(),
        analyzedByGroup: buildGroupMap(() => null),
        csvClearedByGroup: buildGroupMap(() => true),
      });
      return true;
    } catch (error) {
      set({ workspaceStorageError: error?.code || "WORKSPACE_STORAGE_UNKNOWN" });
      return false;
    }
  },
  // Mirror of the ACTIVE group's slice. Initial currentRouteId is "home" →
  // "efficiency", so the initial mirror is the (empty) efficiency slice.
  csvData: {
    raw: [],
    headers: [],
    mapping: {},
    fileName: "",
  },
  plannerSession: null,
  plannerGeneration: 0,
  activeDataGroup: "efficiency",
  // Writes the ACTIVE group's slice AND updates the mirror to the SAME object
  // reference, so consumer selectors (s => s.csvData) fire on identity change.
  // A changed signature keeps the last confirmed signature so the UI can say
  // "stale" rather than silently falling back to the pre-analysis state.
  setCsvData: (incoming, expectedProjectId = get().activeProjectId) => {
    if (expectedProjectId !== get().activeProjectId || get().projectSwitching) return;
    // 첫 무료 저장 뒤 Pro 없이 다음 CSV를 프로젝트에 넣으면 관문이 먼저 묻는다(§5.1.3).
    // 관문이 "분석만 하기"로 닫히면 프로젝트를 떼어 낸 뒤 다시 들어와 잠기지 않은 채 적용된다.
    if (projectContinuationLocked(get()) && isNewProjectImport(get(), incoming)) { get().admitProjectImport(() => get().setCsvData(incoming)); return; }
    const projectId = expectedProjectId;
    let group = "efficiency";
    set((state) => {
    const g = groupForRoute(state.currentRouteId);
    group = g;
    const data = withDefaultSourceCurrency(incoming, g, state.preferredSourceCurrency);
    const currencyFilled = data !== incoming;
    // Any non-empty write (real upload or explicit demo load) clears the
    // manual-clear flag below — it only needs to suppress auto-demo-reload
    // while the group is genuinely empty.
    const hasRows = !!(data && data.raw && data.raw.length > 0);
    const csvClearedByGroup = hasRows
      ? { ...state.csvClearedByGroup, [g]: false }
      : state.csvClearedByGroup;
    const responseMappingSession = g === "response" && state.responseMappingSession.raw !== data.raw
      ? { raw: null, colMap: null, weekStart: "monday" }
      : state.responseMappingSession;
    return {
      csvGroups: { ...state.csvGroups, [g]: data },
      csvData: data,
      // A real file can have the sample's filename, row count and headers.
      // Its mapping still needs confirmation; demo approval is not transferable.
      analyzedByGroup: (state.csvGroups[g]?.raw !== data.raw && computeAnalyzeSig(state.csvGroups[g]) === computeAnalyzeSig(data)) || (isDemoData(state.csvGroups[g]) && !isDemoData(data))
        ? { ...state.analyzedByGroup, [g]: null }
        : state.analyzedByGroup,
      csvClearedByGroup,
      responseMappingSession,
      findingsByGroup: { ...state.findingsByGroup, [g]: [] },
      analysisHandoff: state.analysisHandoff?.dataGroup === g ? null : state.analysisHandoff,
      dochiAnalysisSession: null,
      // 선언과 표시 단위를 같이 맞춘다(업로드 화면의 통화 버튼과 같은 동작).
      ...(currencyFilled ? { displayCurrency: data.currency } : {}),
    };
    });
    get().persistWorkspaceGroup(group, projectId);
  },
  // Also used after the first (free) save keeps a file already analyzed in memory.
  // Does not reset findings, remap data, switch projects or rerun an analysis.
  persistWorkspaceGroup: async (group, projectId = get().activeProjectId) => {
    if (get().activeProjectId !== projectId || get().projectSwitching) return false;
    const data = get().csvGroups[group];
    const source = data?.workspaceSource;
    if (source?.blob instanceof Blob && data?.raw?.length && data.importSource !== "demo" && get().decisionPersistenceEnabled === true && hasPaidAccess(get().entitlement)) {
      const series = describeDataSeries(data, group);
      const previous = get().workspaceDatasetSummaries.find(entry => entry.group === group)?.series;
      // Memory-only identity. A replaced file, project switch or disabled
      // preference invalidates the result of this particular write.
      const attempt={status:"pending"};
      const current=state=>state.activeProjectId===projectId && state.decisionPersistenceEnabled &&
        state.csvGroups[group]?.workspaceWrite===attempt && state.csvGroups[group]?.workspaceSource?.blob===source.blob;
      set(state => {
        const slice = { ...state.csvGroups[group], workspaceWrite:attempt, dataContinuity: compareDataSeries(previous, series), dataSeries: series };
        return { ...(state.activeDataGroup === group ? { csvData: slice } : {}), csvGroups: { ...state.csvGroups, [group]: slice } };
      });
      return saveWorkspaceDataset({
        projectId, series, entitlement: get().entitlement, shouldSave: () => current(get()) && hasPaidAccess(get().entitlement) && !get().projectSwitching && get().csvGroups[group]?.raw === data.raw,
        group,
        fileName: data.fileName,
        sourceBlob: source.blob,
        sourceKind: source.kind || "csv",
        transform: source.transform || null,
        headers: data.headers,
        rowCount: data.raw.length,
        mapping: data.mapping,
        mappingBindingsV2: data.mappingBindingsV2,
        worksheetName: data.worksheetName,
      }).then((saved) => {
        if (!current(get())) return false;
        get().refreshProjects();
        set((state) => {
          const slice = state.csvGroups[group];
          const storedSlice = { ...slice, workspaceWrite:null, workspacePersistedSource:source.blob, workspaceSavedAt:saved.savedAt };
          return {
            csvGroups: { ...state.csvGroups, [group]: storedSlice },
            ...(state.activeDataGroup === group ? { csvData: storedSlice } : {}),
            workspaceDatasetSummaries: [saved, ...state.workspaceDatasetSummaries.filter((entry) => entry.group !== saved.group)],
            workspaceStorageError: null,
          };
        });
        return true;
      }).catch((error) => {
        if (!current(get())) return false;
        set(state=>{
          const slice={...state.csvGroups[group],workspaceWrite:{status:"failed"}};
          return {csvGroups:{...state.csvGroups,[group]:slice},...(state.activeDataGroup===group ? {csvData:slice}:{}),
            workspaceStorageError:error?.code || "WORKSPACE_STORAGE_UNKNOWN"};
        });
        return false;
      });
    }
  },
  // 결과 허브에서 "같은 데이터로 상세 분석"을 고르면 대상 그룹에만 재매핑된 사본을
  // 넣는다. 원본은 브라우저 메모리에만 있고, 대상 도구를 바로 열 수 있게 gate도 확인한다.
  // scope는 결과가 실제로 계산한 범위(필터·비교 창)다. 넘기면 도구의 필터를 그 범위로 맞춘다 —
  // 예전 필터가 남아 있으면 도구가 결과 화면과 다른 행으로 다른 숫자를 냈다(2026-09-28).
  handoffCsvToRoute: (routeId, incoming, { markAnalyzed = true, comparison = null, scope = null } = {}) => set((state) => {
    const g = groupForRoute(routeId);
    const data = withDefaultSourceCurrency(incoming, g, state.preferredSourceCurrency);
    const sig = computeAnalyzeSig(data);
    const canAnalyze = markAnalyzed && executionPreflight(data, routeId).status !== "blocked";
    const scopedFilter = comparison || scope
      ? { ...EMPTY_DASHBOARD_FILTER(), ...handoffFilterState(scope?.filterState), ...handoffFilterState(comparison?.filterState) }
      : null;
    return {
      ...(comparison
        ? { analysisHandoff: { ...comparison, source: comparison.source === "blog" ? "blog" : "dochi", targetToolId: routeId, dataGroup: g, sourceRows: data.raw } }
        : { analysisHandoff: state.analysisHandoff?.dataGroup === g ? null : state.analysisHandoff }),
      ...(scopedFilter ? {
        dashboardFilterGroups: { ...state.dashboardFilterGroups, [g]: scopedFilter },
        ...(state.activeDataGroup === g ? { dashboardFilter: scopedFilter } : {}),
      } : {}),
      ...(DASH_WINDOW_DAYS.includes(scope?.windowDays) ? { dashWindowDays: scope.windowDays } : {}),
      ...(scope?.dashboardTab === "viz" ? { dashboardTab: "viz" } : {}),
      csvGroups: { ...state.csvGroups, [g]: data },
      analyzedByGroup: { ...state.analyzedByGroup, [g]: canAnalyze ? sig : null },
      csvClearedByGroup: { ...state.csvClearedByGroup, [g]: false },
    };
  }),
  // Non-persisted, session-scoped: which groups the user explicitly emptied
  // (Header's "Change CSV" / CsvUploader's own reset), so CsvUploader's
  // mount-once demo-autoload effect doesn't silently refill it. Needed because
  // tools render CsvUploader in 3 different JSX branches keyed on
  // hasData/analyzed state — clearing data flips branches, which REMOUNTS
  // CsvUploader (fresh component instance) and its "if empty, load demo"
  // mount effect re-fires before the user can see the empty dropzone or drop
  // their own file, making "Change CSV" look like it does nothing (§bugfix).
  csvClearedByGroup: {},
  // Clears the ACTIVE group's slice + marks it manually-cleared (see above).
  // Header.jsx and CsvUploader.jsx's own reset button both call this instead
  // of setCsvData(EMPTY_SLICE()) directly.
  clearCsvGroup: async () => {
    const g = groupForRoute(get().currentRouteId);
    // "CSV 변경"은 다음 파일을 넣는 첫걸음이다. 저장된 프로젝트에 Pro가 없으면 프로젝트 파일을
    // 지우기 **전에** 관문을 연다 — 지운 뒤에 막으면 다음 파일은 못 넣고 저장된 파일만 잃는다(§5.1.3).
    const slice = get().csvGroups[g];
    if (projectContinuationLocked(get()) && slice?.raw?.length && !isDemoData(slice)) {
      get().admitProjectImport(() => { get().clearCsvGroup(); });
      return false;
    }
    const projectId = get().activeProjectId;
    let storageError = null;
    try {
      await removeWorkspaceDataset(g, projectId);
    } catch (error) {
      storageError = error?.code || "WORKSPACE_STORAGE_UNKNOWN";
    }
    set((state) => state.activeProjectId !== projectId ? {} : ({
      csvGroups: { ...state.csvGroups, [g]: EMPTY_SLICE() },
      csvData: state.activeDataGroup === g ? EMPTY_SLICE() : state.csvData,
      analyzedByGroup: { ...state.analyzedByGroup, [g]: null },
      csvClearedByGroup: { ...state.csvClearedByGroup, [g]: true },
      findingsByGroup: { ...state.findingsByGroup, [g]: [] },
      analysisHandoff: state.analysisHandoff?.dataGroup === g ? null : state.analysisHandoff,
      dochiAnalysisSession: state.activeDataGroup === g ? null : state.dochiAnalysisSession,
      workspaceDatasetSummaries: storageError
        ? state.workspaceDatasetSummaries
        : state.workspaceDatasetSummaries.filter((entry) => entry.group !== g),
      workspaceStorageError: storageError,
    }));
    return storageError == null;
  },

  // "내 데이터로 시작"(StartGate) 진입 — 데모 자동로드 억제 + 이미 로드된 데모
  // 슬라이스(fileName "demo_")만 비운다(실제 업로드는 보존). csvData 미러도 활성
  // 그룹 기준으로 갱신. 세션 한정(demoDisabled 휘발).
  startMyData: () => set((state) => {
    const groups = { ...state.csvGroups };
    const analyzed = { ...state.analyzedByGroup };
    for (const k of Object.keys(groups)) {
      const slice = groups[k];
      if (slice && slice.fileName && slice.fileName.startsWith("demo")) {
        groups[k] = EMPTY_SLICE();
        analyzed[k] = null;
      }
    }
    return {
      demoDisabled: true,
      csvGroups: groups,
      analyzedByGroup: analyzed,
      csvData: groups[groupForRoute(state.currentRouteId)] || EMPTY_SLICE(),
      dochiAnalysisSession: null,
    };
  }),

  // ── Analyze gate (single source, §12.5 / #4/#5) ────────────────────────────
  // analyzedByGroup[group] holds the mapping sig that was CONFIRMED by pressing
  // 분석하기. A tool is "analyzed" iff that stored sig equals the current slice's
  // sig — so editing the mapping (new sig) auto-hides results until re-confirmed.
  // Keyed by TOOL_GROUP so the whole efficiency family shares ONE flag: Dashboard
  // (5-2) and every 5-x tool read the SAME gate via isGroupAnalyzed(routeId),
  // eliminating the per-component analyzedSig dupes (5-22 etc.).
  analyzedByGroup: buildGroupMap(() => null),
  // Confirm analysis for the route's group. Stores the CURRENT active-slice sig.
  // Call from CsvUploader's "분석하기/데이터 분석하기" (and "↻ 다시 분석") button.
  setGroupAnalyzed: (routeId) => set((state) => {
    const g = groupForRoute(routeId);
    return { analyzedByGroup: { ...state.analyzedByGroup, [g]: computeAnalyzeSig(state.csvData) } };
  }),
  // Read the gate: true iff the group's confirmed sig matches the active slice.
  // Consumers: `useAppStore((s) => s.isGroupAnalyzed("5-2"))` — recomputes on any
  // csvData/analyzedByGroup change (both live in the store the selector reads).
  isGroupAnalyzed: (routeId) => {
    const state = get();
    const g = groupForRoute(routeId);
    const stored = state.analyzedByGroup[g];
    if (!stored) return false;
    return stored === computeAnalyzeSig(state.csvData);
  },
  isGroupStale: (routeId) => {
    const state = get();
    const stored = state.analyzedByGroup[groupForRoute(routeId)];
    return Boolean(stored && stored !== computeAnalyzeSig(state.csvData));
  },

  // Ops Dashboard State
  dashboardTab: "viz", // viz, scorecard, pacing, anomaly, ltv, cohort, funnel, segment
  setDashboardTab: (tab) => set({ dashboardTab: tab }),

  // WoW 비교 기간(일) — 결론 카드·스코어카드가 공유(토글 연동). 휘발(세션 UI).
  dashWindowDays: 7, // 7 | 14 | 28
  setDashWindowDays: (d) => set({ dashWindowDays: d }),

  dashboardFilterGroups: buildGroupMap(EMPTY_DASHBOARD_FILTER),
  dashboardFilter: EMPTY_DASHBOARD_FILTER(),
  setDashboardFilter: (filterUpdate) => set((state) => {
    const group = groupForRoute(state.currentRouteId);
    const next = { ...state.dashboardFilter, ...filterUpdate };
    return {
      dashboardFilter: next,
      dashboardFilterGroups: { ...state.dashboardFilterGroups, [group]: next },
    };
  }),

  // Selected Cohort (0, 7, 14, 30...)
  selectedCohort: 7,
  setSelectedCohort: (c) => set({ selectedCohort: c }),

  // 전역 분모 기준(설치/가입) — 운영 대시보드 §12.18 MON_DENOM_STATE 이식.
  // CPI/CPA·CVR·ARPU·리텐션·LTV·퍼널이 이 토글 하나로 함께 전환. 미매핑 시
  // effectiveDenomBasis(csvData, denomBasis)가 installs→actions 자동 폴백.
  denomBasis: "installs", // "installs" | "actions"
  setDenomBasis: (basis) => set({ denomBasis: basis }),

  // 통화 UI 상태. 효율 CSV는 원본 데이터 통화 선언과 같은 값으로 맞추고(환산 없음),
  // 실제 환산을 구현한 5-18만 별도의 화면 표시 통화로 사용한다.
  displayCurrency: "KRW", // "KRW" | "USD"
  setDisplayCurrency: (cur) => set({ displayCurrency: cur }),
  // 사용자가 마지막으로 고른 원본 데이터 통화. 로그인 계정에 저장된 값이 있으면
  // 세션 조회 때 이 값을 덮는다(accountClient). null이면 화면 언어 기본값.
  preferredSourceCurrency: null,
  setPreferredSourceCurrency: (cur) => set({ preferredSourceCurrency: normalizeSourceCurrency(cur) }),

  // 코호트 성숙(closure) 필터(#7) — 아직 관측 윈도우가 안 닫힌 미성숙 코호트를
  // 리텐션/LTV 곡선에서 제외할지. index.html 코호트 closure 필터 이식.
  // true = 성숙 코호트만(윈도우 마감), false = 전부 포함. CohortTab/LtvTab이 읽음.
  matureCohortOnly: false,
  setMatureCohortOnly: (v) => set({ matureCohortOnly: !!v }),

  // Event Markers for Dashboard Charts
  eventMarkers: [],
  addEventMarker: (marker) => set((state) => ({
    eventMarkers: [...state.eventMarkers, { ...marker, id: nextStableId("m", state.eventMarkers) }]
  })),
  removeEventMarker: (id) => set((state) => ({
    eventMarkers: state.eventMarkers.filter((m) => m.id !== id)
  })),

  // ── 지표 뷰 설정(Phase B, custom-metrics-data-config-spec.md) ──────────────
  // 유저가 지표를 끄거나 순서를 바꾼 설정. scope별(도구:표면, 예 "5-2:scorecard")
  // 로 { hidden:[], order:[] }. 렌더는 applyMetricView(metricView.js)로 후보에 적용.
  // ★ persist(localStorage) 대상 = viewConfig만(partialize). 원본 CSV는 절대 저장 X(§2.2).
  viewConfig: {},
  saveDashboardWorkspace: (workspace) => {
    if (!hasPaidAccess(get().entitlement)) return false;
    set(state => ({ viewConfig: { ...state.viewConfig, "dashboard-workspace": structuredClone(workspace) } }));
    return true;
  },
  setViewConfig: (scopeId, patch) => set((state) => ((scopeId.startsWith("5-2:") || scopeId === "dashboard-workspace") && !hasPaidAccess(state.entitlement) ? {} : {
    viewConfig: {
      ...state.viewConfig,
      [scopeId]: { hidden: [], order: [], ...(state.viewConfig[scopeId] || {}), ...patch },
    },
  })),
  resetViewConfig: (scopeId) => set((state) => {
    if ((scopeId.startsWith("5-2:") || scopeId === "dashboard-workspace") && !hasPaidAccess(state.entitlement)) return {};
    const next = { ...state.viewConfig };
    delete next[scopeId];
    return { viewConfig: next };
  }),

  // ── 커스텀 지표(Phase C) — 유저가 실제 컬럼으로 "조립"한 지표 정의 ────────────
  // scope별 정의 배열 { [scopeId]: [{ id, name, op, a, b, unit }] }. 정의(config)라
  // persist 대상(원본 데이터 아님, §2.2). compute는 customMetric.js가 순수 생성(eval X).
  customMetrics: {},
  addCustomMetric: (scopeId, def) => set((state) => {
    if (scopeId.startsWith("5-2:") && !hasPaidAccess(state.entitlement)) return {};
    const list = state.customMetrics[scopeId] || [];
    const id = nextStableId("cm_", list);
    return { customMetrics: { ...state.customMetrics, [scopeId]: [...list, { ...def, id }] } };
  }),
  removeCustomMetric: (scopeId, id) => set((state) => {
    if (scopeId.startsWith("5-2:") && !hasPaidAccess(state.entitlement)) return {};
    const list = (state.customMetrics[scopeId] || []).filter((m) => m.id !== id);
    return { customMetrics: { ...state.customMetrics, [scopeId]: list } };
  }),
  // 기존 커스텀 지표 수정(id 유지, 정의 교체) — 빌더 "수정" 흐름.
  updateCustomMetric: (scopeId, id, patch) => set((state) => {
    if (scopeId.startsWith("5-2:") && !hasPaidAccess(state.entitlement)) return {};
    const list = (state.customMetrics[scopeId] || []).map((m) => (m.id === id ? { ...m, ...patch, id } : m));
    return { customMetrics: { ...state.customMetrics, [scopeId]: list } };
  }),

  // ── 커스텀 차트(Phase C) — 유저가 "모양+행(차원)+값(지표)"로 만든 차트 정의 ──────
  // scope별 { [scopeId]: [{ id, name, type, dim, metric }] }. 정의(config)라 persist.
  customCharts: {},
  addCustomChart: (scopeId, def) => set((state) => {
    if (scopeId.startsWith("5-2:") && !hasPaidAccess(state.entitlement)) return {};
    const list = state.customCharts[scopeId] || [];
    const id = nextStableId("ch_", list);
    return { customCharts: { ...state.customCharts, [scopeId]: [...list, { ...def, id }] } };
  }),
  removeCustomChart: (scopeId, id) => set((state) => {
    if (scopeId.startsWith("5-2:") && !hasPaidAccess(state.entitlement)) return {};
    const list = (state.customCharts[scopeId] || []).filter((c) => c.id !== id);
    return { customCharts: { ...state.customCharts, [scopeId]: list } };
  }),
}), {
  // localStorage에 "설정만" 저장(§2.2 민감데이터 서버·로컬 잔존 최소화). 원본 CSV·필터
  // Set·차트상태는 partialize에서 제외 → 새로고침 시 데이터는 재업로드, 설정은 유지.
  name: "mkt_view_config",
  version: APP_PERSIST_VERSION,
  storage: createJSONStorage(() => (typeof window !== "undefined" ? window.localStorage : noopStorage)),
  partialize: persistPartialize,
  migrate: persistMigrate,
}));

// 소유한 상태 참조가 바뀔 때만 기록한다. CSV 원본은 serializeProject 대상이 아니다.
// CSV diagnosis stays in memory while navigating between the home and planner.
// Project changes, file replacement and file clearing invalidate that session.
useAppStore.subscribe((state, before) => {
  if (state.plannerSession && (state.projectSwitching || state.activeProjectId !== before.activeProjectId ||
      state.csvGroups.efficiency?.raw !== before.csvGroups.efficiency?.raw)) {
    useAppStore.setState({plannerSession: null, plannerGeneration: state.plannerGeneration + 1});
  }
});

const PROJECT_STATE_FIELDS = ["decisionRecords", "eventMarkers", "viewConfig", "customMetrics", "customCharts", "dashboardFilterGroups", "csvGroups"];
useAppStore.subscribe((state, previous) => {
  if (!state.projectsReady || !state.decisionPersistenceEnabled || state.projectSwitching || previous.workspaceRestoreStatus === "loading" || state.activeProjectId !== previous.activeProjectId || PROJECT_STATE_FIELDS.every(key => state[key] === previous[key])) return;
  // Read-only sessions can remove existing decisions, but cannot persist changed settings.
  if (!hasPaidAccess(state.entitlement)) {
    if (state.decisionRecords !== previous.decisionRecords) updateProject(state.activeProjectId, { decisions: sanitizeDecisionReviewRecords(state.decisionRecords) }).catch(() => useAppStore.setState({ projectError: "storage_unavailable" }));
    return;
  }
  const shouldSave = () => {
    const current = useAppStore.getState();
    return hasPaidAccess(current.entitlement) && current.decisionPersistenceEnabled && !current.projectSwitching && current.activeProjectId === state.activeProjectId && PROJECT_STATE_FIELDS.every(key => current[key] === state[key]);
  };
  const persist = async () => {
    if (state.decisionRecords.length > previous.decisionRecords.length && !state.projects.length) await initializeProjectRecords(state.decisionRecords, shouldSave);
    const configuration = await serializeProject(state);
    await updateProject(state.activeProjectId, { decisions: sanitizeDecisionReviewRecords(state.decisionRecords), eventMarkers: sanitizeEventMarkers(state.eventMarkers), configuration }, shouldSave, state.entitlement);
  };
  persist().catch(() => useAppStore.setState({ projectError: "storage_unavailable" }));
});
