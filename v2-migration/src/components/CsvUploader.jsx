"use client";
import {createPortal} from "react-dom";
import {IntakeSlot} from "./atlas/IntakeSlot";
import MappingEditorDialog from "@/components/ds/MappingEditorDialog";
import { accountRequest } from "@/lib/account/accountClient";
import { applyAccountMappings } from "@/lib/account/mappingContract";
import { hasPaidAccess } from "@/lib/subscription/entitlement";
import { workspaceFileStatus, fileStatusMessage } from "@/lib/workspace-storage/fileStatus";
import { isDemoData } from "@/lib/dataOrigin";
import { useClientReady } from "@/lib/useClientReady";
import React, { useState, useRef, useMemo, useEffect, useImperativeHandle, useId } from "react";
import Papa from "papaparse";
import { computeAnalyzeSig, useAppStore, TOOL_GROUP } from "@/store/useDataStore";
import { STANDARD_FIELDS, TOOL_REQUIRED_FIELDS, TOOL_OPTIONAL_FIELDS } from "@/utils/csvConstants";
import { buildToolDemo } from "@/lib/toolDemo";
import CsvGuide from "@/components/ds/CsvGuide";
import { getToolGuide } from "@/utils/toolGuide";
import { downloadTemplateCsv, hasToolTemplate } from "@/components/ds/csvTemplate";
import GoogleSheetConnect, { fetchSheetTable, sheetErrorMessage } from "@/components/GoogleSheetConnect";
import { assessMappingConfidence, findMappingConflicts } from "@/lib/data-import/scoreMappingCandidates";
import { buildCanonicalDataset } from "@/lib/data-import/buildCanonicalDataset";
import useSampleAnalysis from "@/components/useSampleAnalysis";
import { buildCanonicalDatasetV2 } from "@/lib/data-import/canonical-v2/buildCanonicalDatasetV2";
import { buildLegacyRows } from "@/lib/data-import/canonical-v2/buildLegacyRows";
import { projectSemanticBindingsToLegacyMapping, semanticBindingsFromLegacyMapping } from "@/lib/data-import/canonical-v2/legacyProjection";
import { CANONICAL_FIELDS } from "@/lib/data-import/schema/canonicalFields";
import { canonicalFieldForLegacyKey } from "@/lib/data-import/schema/legacyFieldMigration";
import { withMappingChange } from "@/lib/data-import/applyMappingChange";
import { evaluateV2Eligibility } from "@/lib/data-import/schema/toolDataRequirements";
import { applyCompatibleMemory, buildMappingMemoryRecord, mappingMemoryEnabled, setMappingMemoryEnabled } from "@/lib/data-import/memory/mappingMemory";
import { clearMappingMemory, confirmMappingMemory, listMappingMemory, putMappingMemory } from "@/lib/data-import/memory/indexedDbMappingMemory";
import { tableToRecords } from "@/lib/data-import/detectHeaderRow";
import { prepareCsvParseInput } from "@/lib/data-import/csvParseInput";
import { describeDatasetSignature, detectDatasetSignature } from "@/lib/data-import/detectDatasetSignature";
import { wideToLong } from "@/lib/data-import/wideToLong";
import { getTransformRecipe, saveTransformRecipe } from "@/lib/data-import/localHistory";
import { buildMappingContract } from "@/lib/data-import/mappingContract";
import { prepareImportedData } from "@/lib/data-import/dataPreparationWorkerClient";
import { parseXlsxFile } from "@/lib/data-import/xlsxWorkerClient";
import { XLSX_IMPORT_LIMITS, xlsxImportErrorMessage } from "@/lib/data-import/xlsxImportPolicy";
import { CSV_IMPORT_LIMITS, csvImportErrorMessage, csvFailureState } from "@/lib/data-import/csvImportPolicy";
import { analysisResultEventKey, productAnalysisType, trackProductEvent, trackProductEventOnce } from "@/lib/analytics";
import DataQualityReport from "@/components/data-import/DataQualityReport";
import AnalysisBlockedTelemetry from "@/components/data-import/AnalysisBlockedTelemetry";
import { ANALYSIS_CONTRACTS, evaluateEligibility, formatEligibilityBlocker } from "@/lib/analysis-router/evaluateEligibility";
import { ANALYSIS_STATUS, deriveAnalysisStatus } from "@/lib/analysis-router/analysisStatus";
import AnalysisStatusBadge from "@/components/ds/AnalysisStatusBadge";
import AnalyzingOverlay from "@/components/ds/AnalyzingOverlay";
import HelpTip from "@/components/ds/HelpTip";
import { VideoHelpButton } from "@/components/VideoTutorialHelp";
import { sourceCurrencyOf } from "@/utils/format";
import { rememberSourceCurrency } from "@/lib/account/accountClient";
import { trackLoginCompleted } from "@/lib/account/loginTelemetry";

const STANDARD_FIELD_EN_LABELS = {
  date: "Date", platform: "Platform (OS)", channel: "Channel / media", campaign_name: "Campaign name",
  snapshot_date: "Data snapshot date",
  country: "Country", source: "Source (paid / organic)", cost: "Cost", impressions: "Impressions",
  clicks: "Clicks", installs: "Installs", actions: "Actions / signups",
};



function localizedStandardFieldLabel(key, locale) {
  if (locale !== "en") return STANDARD_FIELDS[key]?.label || key;
  if (STANDARD_FIELD_EN_LABELS[key]) return STANDARD_FIELD_EN_LABELS[key];
  if (STANDARD_FIELDS[key]?.labelEn) return STANDARD_FIELDS[key].labelEn;
  const match = String(key || "").match(/^(revenue|pu|ret)_d(\d+)$/);
  if (match) {
    const prefix = { revenue: "Revenue", pu: "Purchases", ret: "Retention" }[match[1]];
    return `${prefix} D${match[2]}`;
  }
  return String(key || "").replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function localizedFieldGroupLabel(group, locale) {
  if (locale !== "en") return group;
  return ({ "디멘션": "Dimensions", "단일 지표": "Single metrics" })[group]
    || String(group || "").replaceAll("코호트", "Cohort ").replaceAll("지표", "metrics");
}

const CSV_COPY = {
  ko: {
    emptyCsv: "파일이 비어 있거나 올바르지 않습니다.",
    parseError: "파일을 읽는 중 오류 발생: ",
    dropTitle: "CSV 또는 XLSX 파일 드래그 & 드롭",
    dropSub: `또는 클릭하여 파일 선택 · CSV ${CSV_IMPORT_LIMITS.maxFileBytes / (1024 * 1024)}MB · XLSX ${XLSX_IMPORT_LIMITS.maxFileBytes / (1024 * 1024)}MB 이하`,
    dropSizeHint: "파일이 크면 필요한 기간·채널만 내보내거나 쓰지 않는 컬럼을 제외해 주세요.",
    importing: "파일 구조를 읽는 중…",
    importSuccess: (name, rows, cols) => `${name} 업로드 완료. ${rows.toLocaleString()}행, ${cols}컬럼을 읽었습니다. 컬럼 매핑을 확인하세요.`,
    entryDemoBtn: "예시 데이터로 먼저 보기",
    entryDemoHint: "내 파일 없이 결과 화면을 그대로 확인할 수 있어요.",
    demoBannerTitle: "지금 보고 있는 화면은 샘플(예시) 데이터입니다",
    demoBannerDesc: "실제 내 데이터가 아니며, 서버로 전송되지 않습니다. 내 CSV를 업로드하면 바로 교체됩니다.",
    demoBannerBtn: "내 CSV 업로드하기",
    previewingDemo: "샘플 데이터로 미리보기 중",
    rowsCols: (rows, cols, demo) => `${rows.toLocaleString()}행 · ${cols}컬럼${demo ? " · 실제 데이터 아님" : ""}`,
    changeCsvTitle: "이 도구의 CSV를 제거하고 다른 파일 업로드",
    changeCsvBtn: "⟳ CSV 변경",
    sheetConnectedLabel: "구글 시트 연동됨",
    savedMappingApplied: "이 브라우저에 기억된 컬럼 매핑을 적용했습니다",
    refreshSheetBtn: "최신 데이터 불러오기",
    refreshingSheet: "불러오는 중…",
    changeSheetBtn: "시트 변경",
    switchToCsvBtn: "CSV 업로드로 전환",
    missingTitle: "⚠ 이 도구가 필요로 하는 필수 컬럼이 매핑되지 않았습니다",
    missingLabel: "필수: ",
    dataBlockedTitle: "⚠ 현재 데이터로는 이 분석을 시작할 수 없습니다",
    dataBlockedHint: "아래 부족한 조건을 채운 뒤 다시 분석해 주세요.",
    oneOfSuffix: (joined) => `(${joined} 중 1)`,
    okTitle: "✓ 필수 컬럼 매핑 완료.",
    okDesc: "아래 도구를 사용할 수 있습니다.",
    mappingHeader: "파일의 열을 이렇게 읽었습니다",
    mappingSummaryPrefix: (total) => `${total}개 열 중 선택 항목 `,
    mappingHint: "틀린 줄만 바꾸세요. 바꾸면 바로 반영됩니다.",
    collapsedSummary: (rows, cols, used) => `${rows.toLocaleString()}행 · ${cols}개 열 중 ${used}개 사용`,
    collapsedDemo: "예시 데이터",
    editMappingBtn: "데이터·매핑 바꾸기",
    mappingFilterAttention: (count) => `확인 필요만 보기 (${count})`,
    mappingFilterAll: "전체 컬럼 보기",
    mappingFilterEmpty: "확인이 필요한 컬럼이 없습니다.",
    colHeaderCsv: "파일의 열",
    colHeaderStd: "이렇게 읽음",
    colHeaderStatus: "상태",
    ignoreOption: "쓰지 않음",
    outOfScopeSuffix: " (이 도구 미사용)",
    unmapped: "사용 안 함",
    mapped: "매핑됨",
    previewTitle: "데이터 미리보기",
    previewUsingMapped: "매핑된 컬럼",
    previewAll: "전체 컬럼",
    previewRows: (shown, total) => `상위 ${shown}행 / 총 ${total.toLocaleString()}행`,
    collapse: "▾ 접기",
    expand: "▸ 펼치기",
    analyzedBadge: "✓ 분석 완료",
    analyzedHint: '매핑을 바꾸면 결과가 숨겨지고 다시 "분석하기"를 눌러야 합니다.',
    reanalyzeBtn: "↻ 다시 분석",
    checkMapping: "⚠ 매핑 확인 필요",
    checkMappingHint: '매핑이 올바른지 확인 후 "분석하기"를 클릭하여 분석을 시작하세요.',
    analyzeBtn: "데이터 분석하기",
    sourceCurrencyLabel: "원본 데이터 통화",
    sourceCurrencyHint: "최근 선택한 통화로 읽었습니다. 환산하지 않으며, 다르면 바꿔 주세요.",
    sourceCurrencyMissing: "금액은 숫자만으로 통화를 알 수 없습니다. 분석 전에 원본 단위를 선택하세요.",
    recognitionSummary: (mapped, total, review, conflicts) => `${total}개 컬럼 중 ${mapped}개 자동 인식${review ? ` · 확인 권장 ${review}개` : ""}${conflicts ? ` · 충돌 ${conflicts}건` : ""}`,
    recognitionHint: "확실한 항목은 자동 적용했고, 낮은 신뢰도나 충돌 항목만 확인해 주세요.",
    mappingConfirmed: "자동 확정",
    mappingReview: "확인 권장",
    mappingMustConfirm: "확인 필요",
    mappingManual: "수동 확인",
    mappingConflict: "중복 선택",
    mappingConfirmBtn: "확인",
    mappingBlockedTitle: "⚠ 필수 매핑을 확인해야 분석을 시작할 수 있습니다",
    mappingBlockedConflict: "같은 표준 필드에 여러 CSV 컬럼이 선택됐습니다. 하나만 남겨 주세요.",
    mappingBlockedConfirm: "'확인 필요' 상태인 필수 컬럼을 확인해 주세요.",
    semanticBlocked: "아직 의미가 정해지지 않은 필수 컬럼이 있습니다. 위 매핑에서 그 컬럼의 항목을 골라 주세요. 자주 쓰는 컬럼이면 마이페이지의 ‘내 컬럼 매핑’에 저장해 두면 다음부터 자동으로 적용됩니다.",
    wideWarning: "기간이 열로 펼쳐진 형식입니다. 날짜 열을 행으로 바꾼 뒤 값의 의미를 직접 매핑해 주세요.",
    wideTransformTitle: "날짜 열 전개형 보고서를 찾았습니다",
    wideTransformDesc: (count) => `${count}개의 날짜 열을 행으로 바꿉니다. 원래의 차원 컬럼은 유지하고, 기간별 숫자는 “기간별 값”으로 만듭니다. 비용·성과·매출 중 무엇인지 추정하지 않습니다.`,
    wideTransformBtn: "날짜 열을 행으로 변환",
    cancelImportBtn: "다른 파일 선택",
    cancelActiveImportBtn: "가져오기 취소",
    workbookTitle: "가져올 시트를 선택하세요",
    workbookDesc: (count) => `${count}개의 데이터 시트를 찾았습니다. 한 번에 하나의 시트만 불러와 데이터가 섞이지 않도록 합니다.`,
    workbookSelectLabel: "시트",
    workbookImportBtn: "선택한 시트 불러오기",
    starterTemplateBtn: "기본 CSV 템플릿 받기",
  },
  en: {
    emptyCsv: "This file is empty or invalid.",
    parseError: "Error reading file: ",
    dropTitle: "Drag & drop a CSV or XLSX file",
    dropSub: `or click to choose a file · CSV up to ${CSV_IMPORT_LIMITS.maxFileBytes / (1024 * 1024)}MB · XLSX up to ${XLSX_IMPORT_LIMITS.maxFileBytes / (1024 * 1024)}MB`,
    dropSizeHint: "For large files, export only the periods or channels you need, or remove unused columns.",
    importing: "Reading file structure…",
    importSuccess: (name, rows, cols) => `${name} uploaded. Read ${rows.toLocaleString()} rows and ${cols} columns. Review the column mapping next.`,
    entryDemoBtn: "Preview with example data",
    entryDemoHint: "See the full result screen without your own file.",
    demoBannerTitle: "You're viewing sample data",
    demoBannerDesc: "This isn't your real data and nothing is sent to a server. Upload your own CSV to replace it instantly.",
    demoBannerBtn: "Upload my CSV",
    previewingDemo: "Previewing sample data",
    rowsCols: (rows, cols, demo) => `${rows.toLocaleString()} rows · ${cols} cols${demo ? " · not real data" : ""}`,
    changeCsvTitle: "Remove this tool's CSV and upload another file",
    changeCsvBtn: "⟳ Change CSV",
    sheetConnectedLabel: "Connected to Google Sheets",
    savedMappingApplied: "Applied the column mapping remembered in this browser",
    refreshSheetBtn: "Fetch latest data",
    refreshingSheet: "Fetching…",
    changeSheetBtn: "Change sheet",
    switchToCsvBtn: "Switch to CSV upload",
    missingTitle: "⚠ Required columns for this tool aren't mapped yet",
    missingLabel: "Required: ",
    dataBlockedTitle: "⚠ This analysis cannot start with the current data",
    dataBlockedHint: "Meet the missing condition below, then analyze again.",
    oneOfSuffix: (joined) => `(1 of ${joined})`,
    okTitle: "✓ All required columns mapped.",
    okDesc: "You can use the tool below.",
    mappingHeader: "How we read your columns",
    mappingSummaryPrefix: (total) => `${total} columns · optional fields `,
    mappingHint: "Change only the rows that are wrong. Changes apply right away.",
    collapsedSummary: (rows, cols, used) => `${rows.toLocaleString()} rows · using ${used} of ${cols} columns`,
    collapsedDemo: "Sample data",
    editMappingBtn: "Change data or mapping",
    mappingFilterAttention: (count) => `Show only what needs review (${count})`,
    mappingFilterAll: "Show every column",
    mappingFilterEmpty: "No column needs review.",
    colHeaderCsv: "Your column",
    colHeaderStd: "Read as",
    colHeaderStatus: "Status",
    ignoreOption: "Not used",
    outOfScopeSuffix: " (not used by this tool)",
    unmapped: "Unused",
    mapped: "Mapped",
    previewTitle: "Data preview",
    previewUsingMapped: "Mapped columns",
    previewAll: "All columns",
    previewRows: (shown, total) => `top ${shown} rows / ${total.toLocaleString()} total`,
    collapse: "▾ Collapse",
    expand: "▸ Expand",
    analyzedBadge: "✓ Analysis done",
    analyzedHint: 'Changing the mapping hides results until you click "Analyze" again.',
    reanalyzeBtn: "↻ Re-analyze",
    checkMapping: "⚠ Check mapping",
    checkMappingHint: 'Confirm the mapping is correct, then click "Analyze" to start.',
    analyzeBtn: "Analyze data",
    sourceCurrencyLabel: "Source data currency",
    sourceCurrencyHint: "Read in your most recent currency. No conversion is applied; change it if it is wrong.",
    sourceCurrencyMissing: "Currency cannot be inferred from bare numbers. Select the source unit before analysis.",
    recognitionSummary: (mapped, total, review, conflicts) => `${mapped} of ${total} columns recognized${review ? ` · ${review} need review` : ""}${conflicts ? ` · ${conflicts} conflicts` : ""}`,
    recognitionHint: "High-confidence fields are applied automatically; review only uncertain or conflicting fields.",
    mappingConfirmed: "Auto-confirmed",
    mappingReview: "Review suggested",
    mappingMustConfirm: "Confirmation needed",
    mappingManual: "Manually confirmed",
    mappingConflict: "Duplicate selection",
    mappingConfirmBtn: "Confirm",
    mappingBlockedTitle: "⚠ Confirm required mappings before analysis",
    mappingBlockedConflict: "Multiple CSV columns are assigned to the same standard field. Keep only one.",
    mappingBlockedConfirm: "Confirm every required column marked “Confirmation needed.”",
    semanticBlocked: "A required column has no meaning yet. Choose its field in the mapping above. If you use that column often, save it under ‘My column mappings’ in My account and it will apply automatically next time.",
    wideWarning: "This is a period-as-columns report. Convert date columns to rows, then map the value meaning yourself.",
    wideTransformTitle: "Date-column report detected",
    wideTransformDesc: (count) => `This will turn ${count} date columns into rows. Dimension columns stay intact and each period number becomes “Period value.” We do not guess whether it means cost, outcome, or revenue.`,
    wideTransformBtn: "Convert date columns to rows",
    cancelImportBtn: "Choose another file",
    cancelActiveImportBtn: "Cancel import",
    workbookTitle: "Choose a worksheet to import",
    workbookDesc: (count) => `Found ${count} data worksheets. Import one at a time so data from different sheets never gets mixed.`,
    workbookSelectLabel: "Worksheet",
    workbookImportBtn: "Import selected worksheet",
    starterTemplateBtn: "Download starter CSV template",
  },
};

function buildImportInsights(headers, raw, toolId) {
  const contract = buildMappingContract({ headers, rows: raw, toolId, source: "csv" });
  return { ...contract, selections: contract.mapping, signature: detectDatasetSignature(headers, raw) };
}

function xlsxFailureState(error) {
  const code = String(error?.code || "");
  return /^xlsx_[a-z_]+$/.test(code) ? code : "xlsx_parse_failed";
}

export default function CsvUploader({
  toolId,
  refreshRef = null,
  onAnalyzed = null,
  scrollToTopAfterAnalysis = true,
  onLoadDemo = null,
  analyticsToolId = toolId,
  showToolGuide = true,
  locale = "ko",
  afterFileSummary = null,
  showMappingReview = false,
  onMappingReviewConfirmed = null,
  mappingReviewActionLabel = "",
  mappingReviewFallbackLabel = "",
  mappingReviewStage = "combined",
  onMappingReviewNeedsSemanticFallback = null,
  entryVariant = "default",
  entryActionsPosition = "below",
  analyticsPlacement = "uploader",
  sheetInitiallyOpen = false,
  onImportStart = null,
  onPrepared = null,
  onImportFailed = null,
  validateImport = null,
  mappedInputError = null,
  // 분석이 끝나면 매핑을 한 줄 요약으로 접는다(결과가 먼저 보이게). 이미 편집 창 안에서
  // 여는 곳(5-2 대시보드)과 업로드 자체가 할 일인 곳(주간 리뷰의 다음 기간 업로드)은 false.
  collapseWhenAnalyzed = true,
}) {
  const slot = React.useContext(IntakeSlot);
  const T = CSV_COPY[locale] || CSV_COPY.ko;
  const launchSample = useSampleAnalysis(locale);
  // 가이드가 있으면 예시 데이터 버튼은 가이드가 소유한다(아래 중복 블록 차단).
  const showGuide = showToolGuide && entryVariant !== "dochi" && Boolean(getToolGuide(toolId, locale));
  const isRouterMode = toolId === "start-gate";
  const eventToolId = analyticsToolId || toolId;
  const csvData = useAppStore((s) => s.csvData);
  const fileStatus = useAppStore(workspaceFileStatus);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const writeCsvData = useAppStore((s) => s.setCsvData);
  const setCsvData = data => writeCsvData(data, activeProjectId);
  const setDisplayCurrency = useAppStore((s) => s.setDisplayCurrency);
  const clearCsvGroup = useAppStore((s) => s.clearCsvGroup);
  const setGroupAnalyzed = useAppStore((s) => s.setGroupAnalyzed);
  const requestAd = useAppStore((s) => s.requestAd);
  // Single-source analyze gate (store, group-scoped §12.5). Reading the whole
  // store here (not a memoized selector) so the boolean recomputes on any
  // csvData / analyzedByGroup change — the same slice the tools render from.
  const isAnalyzed = useAppStore((s) => s.isGroupAnalyzed(toolId));
  const isStale = useAppStore((s) => s.isGroupStale(toolId));
  const fileInputRef = useRef(null);
  const fileHintId = useId();
  const mappingDetailsRef = useRef(null);
  const isHydrated = useClientReady();
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  // 분석 결과 컴포넌트의 무거운 useMemo는 그룹 게이트가 열리는 순간 실행된다.
  // 먼저 이 상태를 렌더하고 두 프레임 뒤에 게이트를 열어, 클릭이 멈춤으로 보이지
  // 않게 한다. 개별 도구마다 같은 패턴을 복사하지 않는 공용 진입점이다.
  const [isStartingAnalysis, setIsStartingAnalysis] = useState(false);
  const [importAnnouncement, setImportAnnouncement] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const quick = entryVariant === "atlas-quick";
  const pendingRetry = useRef(null);
  // A worker can finish before React has enabled the picker again. Atlas
  // returns focus on failure, so notify it after that DOM update.
  useEffect(() => {
    if (isImporting || !pendingRetry.current) return;
    const failure = pendingRetry.current;
    pendingRetry.current = null;
    onImportFailed?.(failure);
  }, [isImporting, errorMsg, onImportFailed]);
  const notifyFailure = failure => {
    if (quick) pendingRetry.current = failure;
    else onImportFailed?.(failure);
  };
  // 구글 시트 연동 상태(§sheet refresh/change UX). refreshingSheet=재조회 중,
  // sheetChangeOpen=hasFile 화면에서 "시트 변경" 눌러 URL 폼을 다시 펼친 상태.
  const [refreshingSheet, setRefreshingSheet] = useState(false);
  const [sheetChangeOpen, setSheetChangeOpen] = useState(false);
  const [confirmedHeaders, setConfirmedHeaders] = useState(() => new Set());
  const [mappingAttentionOnly, setMappingAttentionOnly] = useState(false);
  const [mappingExpanded, setMappingExpanded] = useState(false);
  const [isMappingMemoryEnabled, setIsMappingMemoryEnabled] = useState(() => mappingMemoryEnabled());
  const [mappingMemoryRecords, setMappingMemoryRecords] = useState([]);
  // XLSX는 여러 시트가 흔하므로 임의로 합치지 않는다. 먼저 사용자가 하나를 선택하게
  // 하고, 날짜 열 전개형도 변환 전에 의미를 확인할 수 있도록 별도 대기 상태로 둔다.
  const [pendingWorkbook, setPendingWorkbook] = useState(null);
  const [selectedWorkbookSheet, setSelectedWorkbookSheet] = useState("");
  const [pendingWideImport, setPendingWideImport] = useState(null);
  const preparationRequestRef = useRef(0);
  useEffect(() => {
    const invalidate = () => { preparationRequestRef.current += 1; };
    const onLogin = event => { if (event.origin === window.location.origin && event.data?.type === "gop-account-ready") { trackLoginCompleted(event, { locale, source: "uploader" }); invalidate(); } };
    window.addEventListener("gop-account-changed", invalidate);
    window.addEventListener("message", onLogin);
    return () => { window.removeEventListener("gop-account-changed", invalidate); window.removeEventListener("message", onLogin); };
  }, [locale]);
  const importTaskRef = useRef(0);
  const importAbortRef = useRef(null);
  const csvParserRef = useRef(null);
  useEffect(() => () => {
    importTaskRef.current += 1;
    preparationRequestRef.current += 1;
    importAbortRef.current?.abort();
    csvParserRef.current?.abort();
  }, []);
  const trackImportFailure = (source, state) => trackProductEvent("data_import_failed", {
    placement: analyticsPlacement,
    tool_id: eventToolId,
    source,
    state,
    locale,
  });
  const reportImportFailure = ({ message, source, state }) => {
    setErrorMsg(message);
    trackImportFailure(source, state);
    notifyFailure({ source, state });
  };

  useEffect(() => {
    if (!isMappingMemoryEnabled) return undefined;
    let active = true;
    listMappingMemory().then((records) => { if (active) setMappingMemoryRecords(records); }).catch(() => { if (active) setMappingMemoryRecords([]); });
    return () => { active = false; };
  }, [isMappingMemoryEnabled]);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
    // reset input
    e.target.value = null;
  };

  const applyImportedTable = async ({ headers, raw, fileName, source, worksheetName = null, sheetUrl = null, fileModifiedAt = null, workspaceSource = null }) => {
    if (!headers.length || !raw.length) {
      reportImportFailure({ message: T.emptyCsv, source, state: "empty_file" });
      return;
    }
    const requestId = ++preparationRequestRef.current;
    const prepared = await prepareImportedData({ headers, raw, toolId, source });
    if (requestId !== preparationRequestRef.current || activeProjectId !== useAppStore.getState().activeProjectId) return;
    const insights = prepared.insights;
    if (insights.signature.needsWideToLong) {
      setPendingWideImport({ headers, raw, fileName, source, worksheetName, fileModifiedAt, workspaceSource, insights });
      return;
    }
    const recipe = await getTransformRecipe(headers).catch(() => null);
    const hasValidRecipe = recipe?.mapping && Object.keys(recipe.mapping).every((header) => headers.includes(header));
    let mapping = hasValidRecipe ? recipe.mapping : insights.selections;
    let semanticMapping = isMappingMemoryEnabled ? applyCompatibleMemory(prepared.semanticMapping, mappingMemoryRecords) : prepared.semanticMapping;
    let accountMappingNotice = "";
    {
      try {
        // Only fetch names/rules; source rows and profiles never leave this browser.
        const saved = await accountRequest("mappings", { signal: AbortSignal.timeout(8000) });
        if (saved.canApply && saved.enabled) {
          const applied = applyAccountMappings({ headers, mapping, semanticMapping, rules: saved.rules, toolId });
          mapping = applied.mapping;
          semanticMapping = applied.semanticMapping;
          if (applied.applied || applied.skipped.length) accountMappingNotice = locale === "en"
            ? `Account rules applied: ${applied.applied}. Rules requiring review: ${applied.skipped.length}. Check the column mapping before analysis.`
            : `계정 규칙 ${applied.applied}개 적용 · 확인이 필요한 규칙 ${applied.skipped.length}개. 분석 전 컬럼 연결을 확인해 주세요.`;
        }
      } catch (error) {
        if (error.message !== "LOGIN_REQUIRED" && hasPaidAccess(useAppStore.getState().entitlement)) accountMappingNotice = locale === "en" ? "Account mappings could not be loaded. Automatic mapping is shown; check it before analysis." : "계정 매핑을 불러오지 못해 자동 매핑을 표시합니다. 분석 전 연결을 확인해 주세요.";
      }
    }
    if (requestId !== preparationRequestRef.current || activeProjectId !== useAppStore.getState().activeProjectId) return;
    const canonicalData = buildCanonicalDataset({ raw, headers, mapping });
    const mappedRows = buildLegacyRows({ raw, legacyMapping: mapping, semanticBindings: semanticMapping?.bindings || [], toolId });
    const review = validateImport?.({ raw, mapping, mappedRows });
    const rejection = typeof review === "string" ? review : review?.error;
    if (rejection) {
      reportImportFailure({ message: rejection, source, state: "invalid_data" });
      return;
    }
    if (review?.demo) source = "demo";
    const canonicalDataV2 = buildCanonicalDatasetV2({ raw, headers, bindings: semanticMapping?.bindings || [], valueBindingRecipes: semanticMapping?.valueBindingRecipes || [], representation: semanticMapping?.profile?.representation || "tabular" });
    const displayName = worksheetName ? `${fileName} · ${worksheetName}` : fileName;

    setCsvData({
      raw,
      headers,
      mapping,
      fileName: displayName,
      importSource: source,
      accountMappingNotice,
      worksheetName,
      ...(sheetUrl ? { sheetUrl } : {}),
      ...(fileModifiedAt != null ? { fileModifiedAt } : {}),
      ...(workspaceSource ? { workspaceSource } : {}),
      importInsights: { ...insights, recipeApplied: !!recipe },
      canonicalData,
      mappedRows,
      mappingBindingsV2: semanticMapping?.bindings || [],
      canonicalDataV2,
      semanticMapping: semanticMapping || null,
      ...(prepared.parityReport ? { semanticParityReport: prepared.parityReport } : {}),
    });
    setConfirmedHeaders(new Set());
    setImportAnnouncement([T.importSuccess(displayName, raw.length, headers.length), accountMappingNotice].filter(Boolean).join(" "));
    trackProductEvent("data_import_success", { tool_id: eventToolId, source, placement: analyticsPlacement, column_count: headers.length, row_count: raw.length, mapped_count: Object.values(mapping).filter((value) => value !== "__ignore__").length, conflict_count: insights.conflicts.length, locale });
    trackProductEvent("data_profile_completed", { tool_id: eventToolId, source, placement: analyticsPlacement, column_count: headers.length, row_count: raw.length, conflict_count: insights.conflicts.length, locale });
    onPrepared?.({ fileName: displayName, rowCount: raw.length, columnCount: headers.length, source });
  };

  const processFile = async (file) => {
    pendingRetry.current = null;
    setErrorMsg("");
    setImportAnnouncement("");
    setIsImporting(true);
    const taskId = ++importTaskRef.current;
    preparationRequestRef.current += 1;
    importAbortRef.current?.abort();
    csvParserRef.current?.abort();
    csvParserRef.current = null;
    const controller = new AbortController();
    importAbortRef.current = controller;
    setPendingWorkbook(null);
    setPendingWideImport(null);
    const isWorkbook = /\.xlsx?$/i.test(file.name);
    const source = isWorkbook ? "xlsx" : "csv";
    onImportStart?.({ fileName: file.name, source });
    trackProductEvent("data_import_start", { tool_id: eventToolId, source, placement: analyticsPlacement, locale });
    if (isWorkbook) {
      try {
        const sheets = await parseXlsxFile(file, { signal: controller.signal });
        if (taskId !== importTaskRef.current) return;
        if (!sheets.length) {
          reportImportFailure({ message: T.emptyCsv, source, state: "empty_file" });
        } else if (sheets.length === 1) {
          await applyImportedTable({ ...sheets[0], fileName: file.name, source, worksheetName: sheets[0].name, fileModifiedAt: file.lastModified, workspaceSource: { blob: file.slice(), kind: "xlsx", originalFileName: file.name } });
        } else {
          setPendingWorkbook({ fileName: file.name, source, sheets, fileModifiedAt: file.lastModified, workspaceSource: { blob: file.slice(), kind: "xlsx", originalFileName: file.name } });
          setSelectedWorkbookSheet(sheets[0].name);
        }
      } catch (error) {
        if (taskId !== importTaskRef.current) return;
        reportImportFailure({
          message: error?.code ? xlsxImportErrorMessage(error.code, locale) : `${T.parseError}${error.message}`,
          source,
          state: xlsxFailureState(error),
        });
      } finally {
        if (taskId === importTaskRef.current) setIsImporting(false);
      }
      return;
    }
    // 공용·도구별 업로더가 같은 크기 상한과 CP949 복원을 쓰게 한다. 자체 드롭존만
    // 빠지면 한국 Excel CSV가 "성공"한 채 헤더가 깨지는 경로가 다시 생긴다.
    let parseInput;
    try {
      parseInput = await prepareCsvParseInput(file);
    } catch (error) {
      if (taskId !== importTaskRef.current) return;
      reportImportFailure({ message: csvImportErrorMessage(error?.code, locale), source, state: csvFailureState(error) });
      setIsImporting(false);
      return;
    }
    if (taskId !== importTaskRef.current) return;
    const parsedRows = [];
    Papa.parse(parseInput, {
      worker: true,
      skipEmptyLines: true,
      chunkSize: 1024 * 1024,
      chunk: (results, parser) => {
        if (taskId !== importTaskRef.current) { parser.abort(); return; }
        csvParserRef.current = parser;
        for (const row of results.data || []) parsedRows.push(row);
      },
      complete: async (results) => {
        if (taskId !== importTaskRef.current) return;
        csvParserRef.current = null;
        try {
          const table = parsedRows.length ? parsedRows : results?.data;
          if (!table?.length) {
            reportImportFailure({ message: T.emptyCsv, source, state: "empty_file" });
            return;
          }
          const { headers, raw } = tableToRecords(table);
          if (!headers.length || !raw.length) {
            reportImportFailure({ message: T.emptyCsv, source, state: "empty_file" });
            return;
          }
          if (taskId === importTaskRef.current) await applyImportedTable({ headers, raw, fileName: file.name, source, fileModifiedAt: file.lastModified, workspaceSource: { blob: file.slice(), kind: "csv", originalFileName: file.name } });
        } catch (error) {
          if (taskId !== importTaskRef.current) return;
          reportImportFailure({ message: `${T.parseError}${error.message}`, source, state: "parse_error" });
        } finally {
          if (taskId === importTaskRef.current) setIsImporting(false);
        }
      },
      error: (err) => {
        if (taskId !== importTaskRef.current) return;
        csvParserRef.current = null;
        reportImportFailure({ message: T.parseError + err.message, source, state: "parse_error" });
        setIsImporting(false);
      },
    });
  };

  const handleWorkbookImport = async () => {
    const sheet = pendingWorkbook?.sheets.find((item) => item.name === selectedWorkbookSheet);
    if (!sheet || !pendingWorkbook) return;
    setErrorMsg("");
    setIsImporting(true);
    try {
      await applyImportedTable({ ...sheet, fileName: pendingWorkbook.fileName, source: pendingWorkbook.source, worksheetName: sheet.name, fileModifiedAt: pendingWorkbook.fileModifiedAt, workspaceSource: pendingWorkbook.workspaceSource });
      setPendingWorkbook(null);
    } catch (error) {
      reportImportFailure({ message: `${T.parseError}${error.message}`, source: pendingWorkbook.source, state: "parse_error" });
    } finally {
      setIsImporting(false);
    }
  };

  const handleWideTransform = async () => {
    if (!pendingWideImport) return;
    setErrorMsg("");
    setIsImporting(true);
    try {
      const transformed = wideToLong(pendingWideImport);
      setPendingWideImport(null);
      await applyImportedTable({
        ...transformed,
        fileName: pendingWideImport.fileName,
        source: pendingWideImport.source,
        worksheetName: pendingWideImport.worksheetName,
        fileModifiedAt: pendingWideImport.fileModifiedAt,
        workspaceSource: pendingWideImport.workspaceSource ? { ...pendingWideImport.workspaceSource, transform: "wide_to_long" } : null,
      });
    } catch (error) {
      reportImportFailure({ message: `${T.parseError}${error.message}`, source: pendingWideImport.source, state: "transform_error" });
    } finally {
      setIsImporting(false);
    }
  };

  const cancelPendingImport = () => {
    setPendingWorkbook(null);
    setPendingWideImport(null);
    setSelectedWorkbookSheet("");
    setErrorMsg("");
  };

  const cancelActiveImport = () => {
    importTaskRef.current += 1;
    preparationRequestRef.current += 1;
    importAbortRef.current?.abort();
    csvParserRef.current?.abort();
    csvParserRef.current = null;
    setIsImporting(false);
    setErrorMsg("");
    setImportAnnouncement("");
    notifyFailure({ source: "csv", state: "cancelled" });
  };

  // 시트도 일반 업로드와 같은 prepare 경로를 탄다. 즉, 같은 헤더의 이전 매핑 recipe를
  // 재사용해 새로고침 뒤에도 드롭다운을 다시 맞출 필요가 없다. 원본 행은 상태 메모리에만
  // 있고, sheetUrl만 별도 브라우저 기록에 남는다.
  const handleSheetLoaded = async ({ headers, raw, fileName, sheetUrl }) => {
    setErrorMsg("");
    try {
      await applyImportedTable({ headers, raw, fileName, sheetUrl, source: "google_sheets" });
      setSheetChangeOpen(false);
    } catch (error) {
      reportImportFailure({ message: `${T.parseError}${error.message}`, source: "google_sheets", state: "parse_error" });
    }
  };

  const handleSheetError = (message, state = null) => {
    if (message && state) reportImportFailure({ message, source: "google_sheets", state });
    else setErrorMsg(message);
  };

  // "최신 데이터 불러오기" — 저장해둔 sheetUrl로 재조회, URL 재입력 없음. 매핑은
  // 새 헤더 기준으로 다시 자동매핑(시트에 컬럼이 추가/삭제됐을 수 있어 기존 매핑을
  // 그대로 끌고 가면 어긋날 수 있음 — 새 CSV 재업로드와 동일 취급이 제일 안전).
  const handleRefreshSheet = async () => {
    if (!csvData?.sheetUrl) return;
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_SHEETS_API_KEY;
    if (!apiKey) { setErrorMsg(locale === "en" ? "Sheet refresh is unavailable here. Upload an exported CSV instead." : "현재 환경에서는 시트를 갱신할 수 없습니다. 내보낸 CSV를 올려 주세요."); return; }
    setErrorMsg("");
    setRefreshingSheet(true);
    trackProductEvent("data_import_start", { tool_id: eventToolId, source: "google_sheets", placement: analyticsPlacement, locale });
    try {
      const result = await fetchSheetTable(apiKey, csvData.sheetUrl);
      if (result.error) {
        reportImportFailure({ message: sheetErrorMessage(result.error, locale), source: "google_sheets", state: `sheet_${result.error}` });
      } else {
        await handleSheetLoaded(result);
      }
    } catch {
      reportImportFailure({ message: sheetErrorMessage("fetch", locale), source: "google_sheets", state: "sheet_fetch" });
    } finally {
      setRefreshingSheet(false);
    }
  };

  useImperativeHandle(refreshRef, () => ({ refreshSheet: handleRefreshSheet }));

  const handleMappingChange = (header, value) => {
    setCsvData(withMappingChange(csvData, header, value, toolId));
    setConfirmedHeaders((previous) => new Set([...previous, header]));
    // Mapping changes invalidate the analysis gate; the preview stays visible.
  };


  const applySemanticFallback = () => {
    // 2단계는 화면을 하나 더 여는 대신, 확인된 semantic 후보를 같은 CSV 매핑표에
    // 투영한다. 사용자는 한 가지 매핑 UI에서만 최종 값을 확인·수정한다.
    const bindings = (csvData.mappingBindingsV2 || []).map((binding) => (
      binding.canonicalKey && binding.decision !== "UNKNOWN"
        ? { ...binding, source: "user" }
        : binding
    ));
    const mapping = projectSemanticBindingsToLegacyMapping({ toolId, legacyMapping: csvData.mapping, bindings });
    setErrorMsg("");
    setCsvData({
      ...csvData,
      mapping,
      mappingBindingsV2: bindings,
      canonicalData: buildCanonicalDataset({ raw: csvData.raw, headers: csvData.headers, mapping }),
      mappedRows: buildLegacyRows({ raw: csvData.raw, legacyMapping: mapping, semanticBindings: bindings, toolId }),
      canonicalDataV2: buildCanonicalDatasetV2({ raw: csvData.raw, headers: csvData.headers, bindings, valueBindingRecipes: csvData.semanticMapping?.valueBindingRecipes || [], representation: csvData.semanticMapping?.profile?.representation || "tabular" }),
    });
    onMappingReviewNeedsSemanticFallback?.();
  };

  const handleReset = async () => {
    await clearCsvGroup();
    setImportAnnouncement("");
  };

  // Load a deterministic demo dataset for this tool's group and auto-confirm the
  // analyze gate so results render immediately (§12.8 demo pattern).
  const handleLoadDemo = () => {
    if (onLoadDemo) { onLoadDemo(); return; }
    if (toolId === "start-gate") { launchSample(); return; }
    setErrorMsg("");
    const demo = buildToolDemo(toolId, locale);
    setCsvData(demo);
    if (demo.currency) setDisplayCurrency(demo.currency);
    setGroupAnalyzed(toolId);
    onAnalyzed?.();
  };

  const hasFile = csvData && csvData.headers && csvData.headers.length > 0;
  const isDemo = isDemoData(csvData);
  const isSheetSourced = !!(csvData && csvData.sheetUrl);
  // 시트 원본은 도구 ID가 아니라 데이터 grain(효율·소재·MMM 등) 단위로 기억한다.
  // 같은 효율 CSV를 쓰는 5-2/5-3/5-21/5-22 사이에서 다시 URL을 입력하지 않게 한다.
  const sheetSourceScope = TOOL_GROUP[toolId] || "efficiency";
  const mappedCurrencyFields = Object.values(csvData?.mapping || {}).filter((field) =>
    field === "cost" || field === "spend" || String(field).startsWith("revenue_"));
  const requiresSourceCurrency = sheetSourceScope === "efficiency" && mappedCurrencyFields.length > 0;
  const sourceCurrency = sourceCurrencyOf(csvData);
  const currencyMissing = !isDemo && requiresSourceCurrency && !sourceCurrency;
  const chooseSourceCurrency = (currency) => {
    setCsvData({ ...csvData, currency });
    // 이 선택이 다음 업로드의 기본값이 된다(로그인했으면 계정에도 기억).
    rememberSourceCurrency(currency);
    // 효율 도구 전반은 원본 금액을 환산하지 않는다. 전역 포맷 fallback도 같은
    // 단위로 맞춰, 다른 화면에서 마지막 표시 통화가 새어 들어오지 않게 한다.
    setDisplayCurrency(currency);
  };
  // 자동 로드하지 않는다. 예전에는 도구에 들어가면 곧장 샘플 분석 화면이 떠서,
  // "내 데이터를 올리는 곳"이라는 사실도 "이 도구가 뭘 보여주는지"도 가려졌다.
  // 이제 빈 화면 대신 브리프(질문·답·볼 수 있는 것)와 눈에 띄는 예시 버튼을 준다.

  // --- Compute mapping requirements ---
  const { missing, reqLabels, fieldGroups, allowKeys } = useMemo(() => {
    if (!toolId) return { missing: [], reqLabels: [], fieldGroups: {}, allowKeys: new Set() };
    
    const reqs = TOOL_REQUIRED_FIELDS[toolId] || [];
    const opts = TOOL_OPTIONAL_FIELDS[toolId] || [];
    const mapped = new Set(
      Object.values(csvData.mapping || {}).filter((v) => v !== "__ignore__")
    );

    // checkRequiredForTool equivalent
    const missingKeys = [];
    reqs.forEach((r) => {
      if (typeof r === "string") {
        if (!mapped.has(r)) missingKeys.push(r);
      } else if (r.oneOf) {
        const hasAny = r.oneOf.some((k) => mapped.has(k));
        if (!hasAny) missingKeys.push(r.oneOf.join("|"));
      }
    });

    const labels = reqs.map((r) => {
      if (typeof r === "string") return localizedStandardFieldLabel(r, locale);
      if (r.oneOf)
        return T.oneOfSuffix(r.oneOf.map((k) => localizedStandardFieldLabel(k, locale)).join(" / "));
      return "?";
    });

    // Determine allowKeys
    const allowed = new Set();
    if (isRouterMode && showMappingReview) {
      // /start는 특정 도구의 좁은 계약이 아니라, 입력 데이터의 공용 역할을
      // 검토하는 곳이다. 효율 필드만 허용하면 다른 분석의 매핑을 바로잡을 수 없다.
      Object.keys(STANDARD_FIELDS).forEach((key) => allowed.add(key));
    } else {
      reqs.forEach((r) => {
        if (typeof r === "string") allowed.add(r);
        else if (r.oneOf) r.oneOf.forEach((k) => allowed.add(k));
      });
      opts.forEach((o) => allowed.add(o.key));
    }

    const groups = {};
    for (const [key, def] of Object.entries(STANDARD_FIELDS)) {
      if (allowed.size > 0 && !allowed.has(key)) continue;
      const group = localizedFieldGroupLabel(def.group, locale);
      if (!groups[group]) groups[group] = [];
      groups[group].push({ key, label: localizedStandardFieldLabel(key, locale) });
    }
    // Fallback if empty
    if (Object.keys(groups).length === 0) {
      for (const [key, def] of Object.entries(STANDARD_FIELDS)) {
        const group = localizedFieldGroupLabel(def.group, locale);
        if (!groups[group]) groups[group] = [];
        groups[group].push({ key, label: localizedStandardFieldLabel(key, locale) });
      }
    }

    return { missing: missingKeys, reqLabels: labels, fieldGroups: groups, allowKeys: allowed };
  }, [toolId, csvData.mapping, T, locale, isRouterMode, showMappingReview]);

  // --- Data preview (#6): first ~8 rows × MAPPED columns so the user maps with
  // context. Ignored columns are dropped; each header shows its standard-field
  // label. Falls back to all headers when nothing is mapped yet (fresh upload).
  const preview = useMemo(() => {
    const headers = csvData.headers || [];
    const mapping = csvData.mapping || {};
    const mappedHeaders = headers.filter((h) => mapping[h] && mapping[h] !== "__ignore__");
    // Before any mapping exists, show all columns so the raw data is still visible.
    const cols = mappedHeaders.length > 0 ? mappedHeaders : headers;
    const rows = (csvData.raw || []).slice(0, 8);
    return {
      cols,
      rows,
      usingMapped: mappedHeaders.length > 0,
      totalRows: (csvData.raw || []).length,
    };
  }, [csvData.headers, csvData.mapping, csvData.raw]);

  // 각 도구에 직접 들어와도 StartGate와 같은 데이터 계약을 적용한다. 등록되지 않은
  // 도구는 기존 필수 컬럼 게이트를 그대로 사용한다.
  const dataEligibility = useMemo(() => {
    if (!ANALYSIS_CONTRACTS[toolId] || !csvData.canonicalData) return null;
    return evaluateEligibility({ toolId, mapping: csvData.mapping, canonicalData: csvData.canonicalData, locale, source: csvData });
  }, [toolId, csvData, locale]);
  const semanticBindings = csvData.mappingBindingsV2?.length
    ? csvData.mappingBindingsV2
    : semanticBindingsFromLegacyMapping(csvData.mapping);
  const semanticEligibility = evaluateV2Eligibility({ toolId, bindings: semanticBindings });

  if (!hasFile || quick) {
    const localInput = <input type="file" accept=".csv,text/csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden ref={fileInputRef} onChange={handleFileChange} disabled={!isHydrated || isImporting} />;
    const sheetEntry = <GoogleSheetConnect
      onLoaded={handleSheetLoaded}
      onImportStart={() => {
        onImportStart?.({ source: "google_sheets" });
        trackProductEvent("data_import_start", { tool_id: eventToolId, source: "google_sheets", placement: analyticsPlacement, locale });
      }}
      onError={handleSheetError}
      locale={locale}
      toolId={sheetSourceScope}
      initialOpen={sheetInitiallyOpen}
    />;
    const templateEntry = toolId === "start-gate" && hasToolTemplate(toolId) && <button type="button" className="ab-pill" onClick={() => downloadTemplateCsv(toolId)}>{T.starterTemplateBtn}</button>;
    const helpEntry = !showGuide && <VideoHelpButton topic="import" locale={locale}>{locale === "en" ? "How to upload" : "업로드 방법 보기"}</VideoHelpButton>;
    const actionsAbove = entryActionsPosition === "above";
    return (
      <div className={`csv-uploader ${entryVariant === "dochi" ? "csv-uploader--dochi" : ""}`} data-analysis-status={ANALYSIS_STATUS.EMPTY} data-hydrated={isHydrated ? "true" : "false"}>
        {/* Keep this as the first child in both render branches so React
            preserves one live region while upload state changes. */}
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{isImporting ? T.importing : importAnnouncement}</div>
        {showGuide && <CsvGuide toolId={toolId} analyticsToolId={eventToolId} onTryExample={handleLoadDemo} locale={locale} helpAction={<VideoHelpButton topic="import" locale={locale}>{locale === "en" ? "How to upload" : "업로드 방법 보기"}</VideoHelpButton>} />}
        {!quick && !actionsAbove && helpEntry && <div className="tutorial-upload-entry">{helpEntry}</div>}
        {pendingWorkbook ? (
          <section className="required-banner" style={{ borderLeftColor: "var(--primary)" }}>
            <strong>{T.workbookTitle}</strong>
            <p style={{ margin: "0.35rem 0 0.8rem" }}>{T.workbookDesc(pendingWorkbook.sheets.length)}</p>
            <label style={{ display: "grid", gap: "5px", maxWidth: "440px", fontSize: "var(--fs-xs)" }}>
              <span>{T.workbookSelectLabel}</span>
              <select value={selectedWorkbookSheet} onChange={(event) => setSelectedWorkbookSheet(event.target.value)}>
                {pendingWorkbook.sheets.map((sheet) => <option key={sheet.name} value={sheet.name}>{sheet.name} · {sheet.raw.length.toLocaleString()}행</option>)}
              </select>
            </label>
            <div style={{ display: "flex", gap: "8px", marginTop: "12px", flexWrap: "wrap" }}>
              <button className="ab-button" onClick={handleWorkbookImport} disabled={isImporting}>{T.workbookImportBtn}</button>
              <button className="ab-pill" onClick={cancelPendingImport}>{T.cancelImportBtn}</button>
            </div>
          </section>
        ) : pendingWideImport ? (
          <section className="required-banner" style={{ borderLeftColor: "var(--warning)" }}>
            <strong>{T.wideTransformTitle}</strong>
            <p style={{ margin: "0.35rem 0 0.8rem" }}>{T.wideTransformDesc(pendingWideImport.insights.signature.evidence.periodColumns)}</p>
            <p className="muted" style={{ margin: "0 0 12px", fontSize: "var(--fs-xs)" }}>{T.wideWarning}</p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button className="ab-button" onClick={handleWideTransform} disabled={isImporting}>{T.wideTransformBtn}</button>
              <button className="ab-pill" onClick={cancelPendingImport}>{T.cancelImportBtn}</button>
            </div>
          </section>
        ) : quick ? (
          <>
            <button type="button" data-own-picker="" disabled={!isHydrated || isImporting} onClick={() => fileInputRef.current?.click()}>
              {isImporting ? T.importing : hasFile && !isDemo
                ? (locale === "en" ? "Replace CSV or Excel" : "CSV · Excel 교체")
                : (locale === "en" ? "Open my CSV or Excel" : "내 CSV · Excel 열기")}
            </button>
            {localInput}
            {isImporting && <button type="button" className="ab-pill" onClick={cancelActiveImport}>{T.cancelActiveImportBtn}</button>}
          </>
        ) : (
          <>
        {actionsAbove && <div className="csv-upload-entry-toolbar">{sheetEntry}{templateEntry}{helpEntry}</div>}
        {/* 예시 데이터 진입점은 화면에 하나만 둔다. CsvGuide가 이미 같은 버튼을
            그리고 있으면 여기서 또 그리지 않는다 — 나란히 놓인 같은 동작의 버튼 둘은
            "무엇이 다른가"를 먼저 묻게 만든다(제품 SSOT §5.3 위계 없는 CTA). */}
        {toolId !== "start-gate" && !showGuide && (
          <div className="csv-entry-actions">
            <button type="button" className="csv-entry-actions__demo" onClick={handleLoadDemo}>
              {T.entryDemoBtn}
            </button>
            <span className="csv-entry-actions__hint">{T.entryDemoHint}</span>
          </div>
        )}
        <button
          type="button"
          className={`csv-dropzone ${isDragging ? "dragover" : ""}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          disabled={!isHydrated || isImporting}
          aria-busy={!isHydrated || isImporting}
          aria-describedby={fileHintId}
        >
          <div className="csv-drop-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="17 8 12 3 7 8"></polyline>
              <line x1="12" y1="3" x2="12" y2="15"></line>
            </svg>
          </div>
          <div className="csv-drop-text">{isImporting ? T.importing : T.dropTitle}</div>
          <div className="csv-drop-sub">{T.dropSub}</div>
        </button>
        <p id={fileHintId} className="csv-drop-sub">{T.dropSizeHint}</p>
        {localInput}
        {!actionsAbove && templateEntry && <div className="csv-upload-quick-actions">{templateEntry}</div>}
        {isImporting && <button type="button" className="ab-pill" onClick={cancelActiveImport} style={{ marginTop: "10px" }}>{T.cancelActiveImportBtn}</button>}
        {!actionsAbove && sheetEntry}
          </>
        )}
        {errorMsg && <div role="alert" className="csv-upload-error">{errorMsg}</div>}
      </div>
    );
  }

  const mappedOptCount = (TOOL_OPTIONAL_FIELDS[toolId] || []).filter(
    (o) => csvData.mapping && csvData.mapping !== "__ignore__" && Object.values(csvData.mapping).includes(o.key)
  ).length;
  const totalOptCount = (TOOL_OPTIONAL_FIELDS[toolId] || []).length;
  const importInsights = csvData.importInsights;
  const datasetSignature = importInsights?.signature;
  const candidateByHeader = importInsights?.candidates || {};
  const mappingConflicts = findMappingConflicts(csvData.mapping);
  const mappingAssessments = assessMappingConfidence({
    selections: csvData.mapping,
    candidates: candidateByHeader,
    initialSelections: importInsights?.selections || {},
    confirmedHeaders,
  });
  const assessmentByHeader = Object.fromEntries(mappingAssessments.map((assessment) => [assessment.header, assessment]));
  const requiredFieldKeys = new Set((TOOL_REQUIRED_FIELDS[toolId] || []).flatMap((field) => typeof field === "string" ? [field] : field?.oneOf || []));
  const hasRequiredMustConfirm = mappingAssessments.some((assessment) => assessment.state === "must_confirm" && requiredFieldKeys.has(assessment.field));
  const mappedCount = Object.values(csvData.mapping || {}).filter((value) => value && value !== "__ignore__").length;
  const needsReview = mappingAssessments.filter((assessment) => assessment.state === "review" || assessment.state === "must_confirm").length;
  const mappingBlocked = mappingConflicts.length > 0 || hasRequiredMustConfirm;
  const semanticBlocked = !isDemo && semanticEligibility.status === "blocked";
  const analysisBlocked = Boolean(mappedInputError) || currencyMissing || (missing.length === 0 && (dataEligibility?.status === "blocked" || mappingBlocked || semanticBlocked));
  const analysisSource = isDemo ? "demo" : isSheetSourced ? "google_sheets" : csvData?.importSource || "csv";
  const blockedState = missing.length > 0
    ? "missing_required"
    : mappingConflicts.length > 0
      ? "mapping_conflict"
      : hasRequiredMustConfirm
      ? "mapping_confirmation"
      : currencyMissing
        ? "source_currency"
      : dataEligibility?.status === "blocked"
          ? dataEligibility?.blockers?.[0]?.code || "data_eligibility"
          : semanticBlocked
            ? "semantic_mapping"
          : null;
  const analysisStatus = deriveAnalysisStatus({
    hasData: !!hasFile,
    hasRequiredMapping: missing.length === 0 && !analysisBlocked,
    isAnalyzed,
    isStale,
  });
  const confirmAnalysis = () => {
    if (analysisBlocked || isImporting || isStartingAnalysis) return;
    const confidenceBucket = needsReview || mappingConflicts.length ? "review" : "high";
    const analysisType = productAnalysisType(eventToolId);
    const event = { tool_id: eventToolId, source: analysisSource, row_count: csvData?.raw?.length || 0, analysis_type: analysisType, mapped_count: mappedCount, confidence_bucket: confidenceBucket, conflict_count: mappingConflicts.length, missing_required_count: missing.length, locale };
    trackProductEvent("mapping_confirmed", { ...event, placement: analyticsPlacement });
    trackProductEventOnce("analysis_started", analysisResultEventKey(eventToolId, analysisType, computeAnalyzeSig(csvData), "", locale, csvData), event);
    if (isMappingMemoryEnabled) {
      const profiles = Object.fromEntries((csvData.semanticMapping?.profile?.columns || []).map((profile) => [profile.header, profile]));
      const context = { representation: csvData.semanticMapping?.profile?.representation || "tabular", roleFamilies: (csvData.mappingBindingsV2 || []).map((binding) => binding.role).filter(Boolean) };
      const confirmed = (csvData.mappingBindingsV2 || []).filter((binding) => binding.source === "user" && binding.canonicalKey).map((binding) => buildMappingMemoryRecord({ normalizedColumnName: binding.sourceColumn, canonicalKey: binding.canonicalKey, profile: profiles[binding.sourceColumn], context }));
      Promise.all(confirmed.map(confirmMappingMemory)).then(() => listMappingMemory()).then(setMappingMemoryRecords).catch(() => {});
    }
    saveTransformRecipe({ headers: csvData.headers, mapping: csvData.mapping, source: isSheetSourced ? "google_sheets" : "csv" }).catch(() => {});
    setIsStartingAnalysis(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        requestAd(() => {
          setGroupAnalyzed(toolId);
          setIsStartingAnalysis(false);
          onAnalyzed?.();
          if (scrollToTopAfterAnalysis) window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    });
  };
  const mappingStatusLabel = {
    confirmed: T.mappingConfirmed,
    review: T.mappingReview,
    must_confirm: T.mappingMustConfirm,
    manual: T.mappingManual,
    conflict: T.mappingConflict,
    ignored: T.unmapped,
  };
  const confirmHeader = (header) => setConfirmedHeaders((previous) => new Set([...previous, header]));
  // 실제 매체 export는 컬럼이 40~100개다. 고쳐야 할 두세 개가 그 안에 섞이면
  // "다 잡아서 다 돌리고, 틀린 것만 고친다"(§9)가 화면에서 성립하지 않는다.
  // 새 판정을 만들지 않고 이미 계산된 assessment 상태로 정렬·필터만 한다.
  const MAPPING_STATE_ORDER = { conflict: 0, must_confirm: 1, review: 2, manual: 3, confirmed: 4, ignored: 5 };
  const mappingStateOf = (header) => (assessmentByHeader[header] || { state: "ignored" }).state;
  const needsAttentionState = (state) => state === "conflict" || state === "must_confirm" || state === "review";
  const attentionHeaders = csvData.headers.filter((header) => needsAttentionState(mappingStateOf(header)));
  const orderedHeaders = [...csvData.headers].sort((left, right) => {
    const delta = (MAPPING_STATE_ORDER[mappingStateOf(left)] ?? 9) - (MAPPING_STATE_ORDER[mappingStateOf(right)] ?? 9);
    // 같은 상태 안에서는 원본 컬럼 순서를 지킨다(결정론 — 화면이 흔들리지 않게).
    return delta || csvData.headers.indexOf(left) - csvData.headers.indexOf(right);
  });
  const visibleMappingHeaders = mappingAttentionOnly && attentionHeaders.length > 0 ? attentionHeaders : orderedHeaders;
  const mappingNeedsAttention = missing.length > 0 || analysisBlocked || needsReview > 0 || mappingConflicts.length > 0;
  const isSemanticFallbackStage = mappingReviewStage === "semantic";
  const shouldOfferSemanticFallback = mappingReviewStage === "legacy" && (
    missing.length > 0 || mappingBlocked || semanticBlocked
  );
  const handleMappingReviewAction = () => {
    if (isSemanticFallbackStage) {
      if (!analysisBlocked) onMappingReviewConfirmed?.();
    } else if (shouldOfferSemanticFallback) {
      applySemanticFallback();
    } else if (!analysisBlocked) {
      onMappingReviewConfirmed?.();
    }
  };

  // 분석이 끝났고 고칠 것이 없으면 업로더·매핑표·미리보기를 한 줄로 접는다. 들어온 경로
  // (사이드바·/start 목록·하단 추천)와 무관하게 게이트 하나로 판단한다. 고치는 곳은 접기가
  // 아니라 이름 있는 편집 창이다(제품 SSOT §4). 편집 창이 열려 있는 동안은 매핑을 바꿔 게이트가
  // 닫혀도 창을 유지한다 — 안 그러면 고치는 도중 창이 사라진다.
  const isCollapsed = collapseWhenAnalyzed && !isRouterMode && (mappingExpanded || (isAnalyzed && !mappingNeedsAttention && !isStartingAnalysis));
  if (isCollapsed) {
    return (
      <>
        <div className="csv-uploader csv-uploader--collapsed" data-analysis-status={analysisStatus} data-hydrated={isHydrated ? "true" : "false"}>
          <p className="csv-collapsed-summary">
            <strong>{isDemo ? T.collapsedDemo : csvData.fileName}</strong>
            <span className="tnum">{T.collapsedSummary(csvData.raw.length, csvData.headers.length, mappedCount)}</span>
          </p>
          <button type="button" className="btn ghost csv-collapsed-edit" onClick={() => setMappingExpanded(true)}>{T.editMappingBtn}</button>
        </div>
        <MappingEditorDialog asDialog open={mappingExpanded} onClose={() => setMappingExpanded(false)} locale={locale}>
          <CsvUploader
            toolId={toolId}
            refreshRef={refreshRef}
            validateImport={validateImport}
            mappedInputError={mappedInputError}
            analyticsToolId={analyticsToolId}
            showToolGuide={false}
            locale={locale}
            collapseWhenAnalyzed={false}
            onAnalyzed={(...args) => { onAnalyzed?.(...args); setMappingExpanded(false); }}
          />
        </MappingEditorDialog>
      </>
    );
  }

  return (
    <div className="csv-uploader" data-analysis-status={analysisStatus} data-hydrated={isHydrated ? "true" : "false"}>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{isImporting ? T.importing : isStartingAnalysis ? (locale === "en" ? "Starting analysis…" : "분석을 시작하는 중…") : importAnnouncement}</div>
      <AnalyzingOverlay
        show={isStartingAnalysis}
        title={locale === "en" ? "Analyzing…" : "분석 중…"}
        sub={locale === "en" ? `Preparing ${Number(csvData?.raw?.length || 0).toLocaleString()} rows` : `${Number(csvData?.raw?.length || 0).toLocaleString()}행을 준비하는 중`}
      />
      {isDemo && (
        <div className="required-banner csv-demo-banner">
          <div className="csv-demo-banner__copy">
            <strong>{T.demoBannerTitle}</strong>
            <p className="csv-demo-banner__description">{T.demoBannerDesc}</p>
          </div>
          <button className="ab-button" onClick={handleReset}>{T.demoBannerBtn}</button>
        </div>
      )}
      <div className="file-state">
        <div className="meta-text">
          <span className={`dot ${isDemo ? "is-sample" : "is-source"}`} data-source-kind={isDemo ? "sample" : "user"} aria-hidden="true"></span>
          {isDemo ? (
            <strong>{T.previewingDemo}</strong>
          ) : (
            <strong>{csvData.fileName}</strong>
          )}
          <span className="csv-loaded-stats tnum">
            {T.rowsCols(csvData.raw.length, csvData.headers.length, isDemo)}
          </span>
        </div>
        {!isRouterMode && <AnalysisStatusBadge status={analysisStatus} locale={locale} compact />}
        {validateImport && !isSheetSourced && (
          <>
            <button type="button" className="ab-pill" disabled={!isHydrated || isImporting} onClick={() => fileInputRef.current?.click()}>
              {locale === "en" ? "Replace CSV" : "CSV 교체"}
            </button>
            <input type="file" accept=".csv,text/csv" hidden ref={fileInputRef} onChange={handleFileChange} disabled={!isHydrated || isImporting} />
          </>
        )}
        {!isDemo && !isSheetSourced && (
          <button className="ab-pill csv-change-btn" title={T.changeCsvTitle} onClick={handleReset}>
            {validateImport ? (locale === "en" ? "Clear file" : "파일 비우기") : T.changeCsvBtn}
          </button>
        )}
      </div>
      {requiresSourceCurrency && !isDemo && (
        <section className="required-banner" data-currency-scope="declare" style={{ borderLeftColor: currencyMissing ? "var(--warning)" : "var(--primary)" }}>
          <strong>{T.sourceCurrencyLabel}</strong>
          <p className="muted" style={{ margin: "0.35rem 0 0.7rem", fontSize: "var(--fs-xs)" }}>
            {currencyMissing ? T.sourceCurrencyMissing : T.sourceCurrencyHint}
          </p>
          <div className="analysis-control-group" role="group" aria-label={T.sourceCurrencyLabel}>
            <button type="button" className={`ab-pill ${sourceCurrency === "KRW" ? "active" : ""}`} aria-pressed={sourceCurrency === "KRW"} onClick={() => chooseSourceCurrency("KRW")}>{locale === "en" ? "KRW ₩" : "원 ₩"}</button>
            <button type="button" className={`ab-pill ${sourceCurrency === "USD" ? "active" : ""}`} aria-pressed={sourceCurrency === "USD"} onClick={() => chooseSourceCurrency("USD")}>{locale === "en" ? "USD $" : "달러 $"}</button>
          </div>
        </section>
      )}
      {csvData.accountMappingNotice && <p className="csv-account-mapping-notice" role="status">{csvData.accountMappingNotice}</p>}
      {csvData.dataContinuity && <div className="csv-memory-note" role="status">
        {locale === "en" ? "Within the selected project: " : "선택한 프로젝트 기준: "}
        {({ unconfirmed: locale === "en" ? "First upload or period unconfirmed." : "첫 업로드이거나 기간을 확인할 수 없습니다.", next_period: locale === "en" ? "The next period follows the saved data." : "저장된 데이터의 다음 기간입니다.", gap: locale === "en" ? "Newer period, with a gap." : "더 최근 기간이며 날짜 공백이 있습니다.", same_period: locale === "en" ? "Same period; values may differ." : "같은 기간이며 값은 다를 수 있습니다.", overlap: locale === "en" ? "Periods overlap." : "기간이 겹칩니다.", historical: locale === "en" ? "Earlier period." : "이전보다 과거 기간입니다.", schema_changed: locale === "en" ? "Mapped columns changed; check compatibility." : "매핑된 컬럼이 달라졌습니다. 비교 가능 여부를 확인하세요.", currency_changed: locale === "en" ? "Currency changed; amounts are not comparable as-is." : "통화가 달라져 금액을 그대로 비교할 수 없습니다." })[csvData.dataContinuity]}
        {locale === "en" ? " The saved file is replaced, not appended. Filenames do not identify projects. Choose another project for a different client or app." : " 저장된 파일은 이어 붙이지 않고 교체합니다. 파일명으로 프로젝트를 구분하지 않습니다. 다른 고객·앱은 프로젝트를 바꿔 주세요."}
      </div>}
      {csvData.importInsights?.recipeApplied && (
        <div className="csv-memory-note">◉ {T.savedMappingApplied}</div>
      )}
      {!isDemo && !isSheetSourced && csvData?.workspaceSource && (
        <div className={`csv-memory-note${fileStatus==="failed" ? " is-error" : ""}`} aria-live="polite">
          ◉ {fileStatusMessage(fileStatus,locale)}
        </div>
      )}

      {/* 구글 시트 연동 상태 UX(§요청): 시트에서 온 데이터는 CSV와 다르게, "재조회"와
          "다른 시트로 교체"를 한 번의 재업로드 없이 바로 할 수 있어야 함. CSV 업로드로
          되돌아갈 길도 항상 열어둠(전환 자유도). */}
      {!isDemo && isSheetSourced && (
        <div style={{ marginBottom: "10px" }}>
          {sheetChangeOpen ? (
            <GoogleSheetConnect
              initialOpen
              onLoaded={handleSheetLoaded}
              onImportStart={() => trackProductEvent("data_import_start", { tool_id: eventToolId, source: "google_sheets", placement: analyticsPlacement, locale })}
              onError={handleSheetError}
              onCancel={() => setSheetChangeOpen(false)}
              locale={locale}
              toolId={sheetSourceScope}
            />
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "var(--fs-xs)", color: "var(--text-muted)" }}>{T.sheetConnectedLabel}</span>
              <button
                type="button"
                className="ab-pill"
                disabled={refreshingSheet}
                onClick={handleRefreshSheet}
              >
                {refreshingSheet ? T.refreshingSheet : T.refreshSheetBtn}
              </button>
              <button type="button" className="ab-pill" onClick={() => setSheetChangeOpen(true)}>
                {T.changeSheetBtn}
              </button>
              <button type="button" className="ab-pill" onClick={() => fileInputRef.current?.click()}>
                {T.switchToCsvBtn}
              </button>
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: "none" }}
                ref={fileInputRef}
                onChange={handleFileChange}
              />
            </div>
          )}
        </div>
      )}
      {errorMsg && <div role="alert" className="csv-upload-error csv-upload-error--loaded">{errorMsg}</div>}

      {!isRouterMode && blockedState && (
        <AnalysisBlockedTelemetry
          toolId={eventToolId}
          source={analysisSource}
          state={blockedState}
          signature={computeAnalyzeSig(csvData)}
          rowCount={csvData?.raw?.length || 0}
          mappedCount={mappedCount}
          conflictCount={mappingConflicts.length}
          missingCount={missing.length}
          locale={locale}
        />
      )}

      {!isRouterMode && (missing.length > 0 ? (
        <div className="required-banner">
          <strong>{T.missingTitle}</strong>
          <p className="required-banner__description">
            {mappedInputError || <>{T.missingLabel}{reqLabels.map((l, i) => (
              <span key={i}><code className="inline">{l}</code>{i < reqLabels.length - 1 ? ", " : ""}</span>
            ))}</>}
          </p>
        </div>
      ) : analysisBlocked ? (
        <div className="required-banner">
          <strong>{mappingBlocked || semanticBlocked ? T.mappingBlockedTitle : T.dataBlockedTitle}</strong>
          <p className="required-banner__description">
            {mappedInputError || (mappingConflicts.length ? T.mappingBlockedConflict : hasRequiredMustConfirm ? T.mappingBlockedConfirm : semanticBlocked ? T.semanticBlocked : formatEligibilityBlocker(dataEligibility, locale) || T.dataBlockedHint)}
          </p>
        </div>
      ) : (
        <div className="required-banner ok">
          <strong>{T.okTitle}</strong>
          <p className="required-banner__description">{T.okDesc}</p>
        </div>
      ))}

      {!isRouterMode && !mappedInputError && csvData.canonicalData && <DataQualityReport canonicalData={csvData.canonicalData} mappedRows={csvData.mappedRows} mapping={csvData.mapping} toolId={toolId} eligibility={dataEligibility} locale={locale} />}

      {(!isRouterMode || showMappingReview) && <section data-information-section=""
        className="csv-mapping-block"
        ref={mappingDetailsRef}
      >
        <header data-information-heading="" className="csv-mapping-header">
          <div className="csv-mapping-heading">
            <strong className="csv-mapping-title">{T.mappingHeader}</strong>
            <span className="csv-mapping-progress">
              {T.mappingSummaryPrefix(csvData.headers.length)}<strong className="csv-mapping-progress-value">{mappedOptCount}/{totalOptCount}</strong>
            </span>
          </div>
          <span className="csv-mapping-hint">{T.mappingHint}</span>
        </header>
        {importInsights && (
          <div className={`csv-recognition-summary ${mappingConflicts.length ? "has-conflict" : ""}`}>
            <strong>{T.recognitionSummary(mappedCount, csvData.headers.length, needsReview, mappingConflicts.length)}</strong>
            {!isRouterMode && <span className="csv-recognition-hint">{T.recognitionHint}</span>}
            {!isRouterMode && datasetSignature && <div className="csv-recognition-signature">{describeDatasetSignature(datasetSignature, locale)}{datasetSignature.needsWideToLong ? ` · ⚠ ${T.wideWarning}` : ""}</div>}
          </div>
        )}
        {attentionHeaders.length > 0 && (
          <div className="mapping-filter">
            <button
              type="button"
              className={`ab-pill${mappingAttentionOnly ? " active" : ""}`}
              aria-pressed={mappingAttentionOnly}
              onClick={() => setMappingAttentionOnly((previous) => !previous)}
            >
              {mappingAttentionOnly ? T.mappingFilterAll : T.mappingFilterAttention(attentionHeaders.length)}
            </button>
          </div>
        )}
        <VideoHelpButton topic="mapping" locale={locale} />
        <div className="mapping-grid">
          <div className="mapping-header">{T.colHeaderCsv}</div>
          <div></div>
          <div className="mapping-header">{T.colHeaderStd}</div>
          <div className="mapping-header mapping-header--status">{T.colHeaderStatus}</div>
          
          {visibleMappingHeaders.map((h) => {
            const sel = csvData.mapping[h] || "__ignore__";
            const isUnmapped = sel === "__ignore__";
            const assessment = assessmentByHeader[h] || { state: "ignored", reasons: [] };
            const outOfScope = !isUnmapped && STANDARD_FIELDS[sel] && allowKeys.size > 0 && !allowKeys.has(sel);

            return (
              <React.Fragment key={h}>
                <div className="map-csv-col" data-mapping-source title={h}>{h}</div>
                <div className="map-arrow" data-mapping-arrow aria-hidden="true">→</div>
                <select 
                  className={`map-select ${isUnmapped ? "unmapped" : "auto"} ${assessment.state}`}
                  data-mapping-target
                  aria-label={`${h}: ${T.colHeaderStd}`}
                  value={sel}
                  onChange={(e) => handleMappingChange(h, e.target.value)}
                >
                  <option value="__ignore__">{T.ignoreOption}</option>
                  {outOfScope && (
                    <option value={sel}>
                      {localizedStandardFieldLabel(sel, locale)}{T.outOfScopeSuffix}
                    </option>
                  )}
                  {Object.entries(fieldGroups).map(([gr, fs]) => (
                    <optgroup key={gr} label={gr}>
                      {fs.map((f) => (
                        <option key={f.key} value={f.key}>{f.label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <div className={`map-status ${assessment.state}`} data-mapping-status>
                  {mappingStatusLabel[assessment.state]}
                  {!isUnmapped && assessment.reasons.length > 0 && (
                    <HelpTip compact label={assessment.reasons.join(" · ")}>{assessment.reasons.join(" · ")}</HelpTip>
                  )}
                  {assessment.state === "must_confirm" && (
                    <button type="button" className="map-status-confirm" onClick={() => confirmHeader(h)}>{T.mappingConfirmBtn}</button>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </section>}
      {mappingReviewActionLabel && onMappingReviewConfirmed && (
        <div className="csv-mapping-review-action">
          <button type="button" className="ab-button" onClick={handleMappingReviewAction} disabled={!shouldOfferSemanticFallback && analysisBlocked}>
            {shouldOfferSemanticFallback ? mappingReviewFallbackLabel || mappingReviewActionLabel : mappingReviewActionLabel}
          </button>
        </div>
      )}
      {/* 시멘틱 표는 흐름에서 뺐다(§9). 컬럼을 고치는 곳은 위 매핑 화면 하나이고,
          저장된 규칙은 마이페이지에서 관리한다. 막혔을 때만 무엇이 막혔는지 위
          안내가 말하고, 남은 컬럼은 위 매핑 화면에서 고른다. */}
      {/* 매핑 기억 설정은 마이페이지 ‘내 컬럼 매핑’으로 옮겼다(§9 — 분석하러 온
          사람이 설정을 먼저 공부하게 하지 않는다). 내보내기·가져오기도 함께 갔다. */}
      {afterFileSummary}

      {/* 확인한 컬럼과 첫 행을 항상 함께 보여준다. */}
      {!isRouterMode && preview.cols.length > 0 && preview.rows.length > 0 && (
        <div className="csv-preview-block">
          <div className="csv-preview-header">
            <div className="csv-preview-title-group">
              <strong className="csv-preview-title">{T.previewTitle}</strong>
              <span className="csv-preview-meta">
                {preview.usingMapped ? T.previewUsingMapped : T.previewAll} · {T.previewRows(preview.rows.length, preview.totalRows)}
              </span>
            </div>

          </div>
          {(
            <div className="table-wrap csv-preview-table-wrap" tabIndex={0} role="region" aria-label={T.previewTitle}>
              <table className="data csv-preview-table" aria-label={T.previewTitle}>
                <caption className="sr-only">{T.previewTitle}</caption>
                <thead>
                  <tr>
                    {preview.cols.map((h) => {
                      const sel = csvData.mapping[h];
                      const stdLabel = sel && sel !== "__ignore__" ? localizedStandardFieldLabel(sel, locale) : null;
                      return (
                        <th className="csv-preview-heading" scope="col" key={h} title={stdLabel ? `${h} → ${stdLabel}` : h}>
                          {h}
                          {stdLabel && (
                            <span className="csv-preview-canonical">
                              → {stdLabel}
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, ri) => (
                    <tr key={ri}>
                      {preview.cols.map((h) => (
                        <td className="csv-preview-cell" key={h}>
                          {row[h] != null ? String(row[h]) : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {slot && slot.dataset.readyFor === toolId && !isAnalyzed && !isDemo && !mappingReviewActionLabel &&
        createPortal(mappingNeedsAttention ? (
          <span role="status">{missing.length
            ? (locale === "en" ? "Connect these columns first — " : "먼저 연결할 열 · ") + missing.map(group =>
              group.split("|").map(key => localizedStandardFieldLabel(key, locale)).join(locale === "en" ? " or " : " 또는 ")).join(" · ")
            : mappedInputError || (locale === "en" ? "Check the source and column matches before analysis." : "분석 전 원본과 열 연결을 확인하세요.")}</span>
        ) : <>
          <span>{Object.entries(csvData.mapping).filter(([, key]) => requiredFieldKeys.has(key))
            .map(([header, key]) => <small key={header}>{header} → {localizedStandardFieldLabel(key, locale)}</small>)}</span>
          <button type="button" className="csv-analysis-action" data-quick-confirm="" onClick={confirmAnalysis} disabled={isImporting || isStartingAnalysis}>
            {T.analyzeBtn}
          </button>
        </>, slot)}
      {(isRouterMode || missing.length === 0) && !analysisBlocked && !mappingReviewActionLabel && (
        isAnalyzed ? (
          <div className="csv-analysis-cta-row is-analyzed">
            <span className="csv-analysis-status">{T.analyzedBadge}</span>
            <span className="csv-analysis-hint">{T.analyzedHint}</span>
            <button data-mobile-task=".csv-analysis-action" className="ab-pill csv-analysis-action" onClick={confirmAnalysis} disabled={isImporting || isStartingAnalysis}>{T.reanalyzeBtn}</button>
          </div>
        ) : (
          <div className="csv-analysis-cta-row is-ready">
            <span className="csv-analysis-status">{T.checkMapping}</span>
            <span className="csv-analysis-hint">{T.checkMappingHint}</span>
            <button data-mobile-task=".csv-analysis-action" className="ab-button csv-analysis-action" onClick={confirmAnalysis} disabled={isImporting || isStartingAnalysis}>{T.analyzeBtn}</button>
          </div>
        )
      )}
    </div>
  );
}
