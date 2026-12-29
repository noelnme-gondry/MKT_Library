"use client";
import { workspaceFileStatus, fileStatusMessage, storagePolicy } from "@/lib/workspace-storage/fileStatus";
import { useReviewDraftGuard } from "@/lib/project/reviewDraftGuard";

import ModalDialog, { ModalTitle } from "./ModalDialog";
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import Papa from "papaparse";
import { trackProductEvent } from "@/lib/analytics";
import { DECISION_ACTION_KINDS, assessDecisionOutcome, decisionMetricDirection, getDecisionReviewBucket, normalizeDecisionReviewRows, serializeDecisionGuardrails, serializeDecisionReviewCsv, serializeDecisionReviewIcs, toLocalDecisionDate } from "@/lib/decisionReview";
import { findToolGoal, HOLDOUT_GOALS, holdoutReviewPrompts, isRerunGoalMetric, toolDecisionGoals, toolDecisionGuardrails } from "@/lib/decisionGoals";
import { DECISION_REVIEW_OPEN_EVENT } from "@/lib/decisionReviewUi";
import { latestDecisionDataDate } from "@/lib/decisionComparableActual";
import { createDecisionComparisonScope } from "@/lib/decisionComparisonScope";
import { buildDatasetContinuitySnapshot, serializeDatasetContinuitySnapshot } from "@/lib/dataContinuity";
import { useAppStore } from "@/store/useDataStore";
import { downloadCalendar, downloadCsv } from "@/utils/download";
import DecisionStorageConsentNotice from "@/components/DecisionStorageConsentNotice";
import AccountArchive from "@/components/AccountArchive";
import ReviewSaveDialog from "@/components/ReviewSaveDialog";
import { decisionDataOrigin } from "@/lib/dataOrigin";
import { serializeReviewEvidence } from "@/lib/reviewEvidence";
import DecisionPlanFields from "./DecisionPlanFields";
import { serializeDecisionPlan, decisionPlanError } from "@/lib/decisionPlan";
import { parseAllocationPlan } from "@/lib/budgetPlanner/planSnapshot";
import ProjectReviewLink from "@/components/ProjectReviewLink";

function nextWeekDate() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return toLocalDecisionDate(date);
}

function createDraft(prefill = {}, defaults = {}) {
  const source = prefill && typeof prefill === "object" && !Array.isArray(prefill) ? prefill : {};
  const text = (value) => typeof value === "string" ? value : String(value ?? "");
  return {
    reviewPlan: source.reviewPlan || "",
    conclusion: text(source.conclusion),
    action: text(source.action),
    hypothesis: text(source.hypothesis),
    // `metric`(원장에 보이는 라벨)과 `goalMetric`(판정 키)은 역할이 다르다.
    // 도구의 프리필 라벨이 더 구체적이므로("Control 대비 Test 전환율") 그쪽을 남기고,
    // 사용자가 목표 선택을 직접 바꾸면 그때 라벨도 같이 옮긴다(아래 onChange).
    metric: text(source.metric) || (defaults.goalLabel || ""),
    targetDirection: ["higher", "lower", "neutral"].includes(text(source.targetDirection))
      ? text(source.targetDirection)
      : (defaults.goalTargetDirection || ""),
    // v9·v10 구조화 필드. 스키마와 스코어러에는 오래 있었지만 이 폼이 읽지 않아
    // 도구 화면에서 저장된 결정은 전부 `no_terms_recorded`로 판정 불가였다.
    actionKind: DECISION_ACTION_KINDS.includes(text(source.actionKind)) ? text(source.actionKind) : (defaults.actionKind || ""),
    actionTarget: text(source.actionTarget),
    actionAmount: text(source.actionAmount),
    goalMetric: text(source.goalMetric) || (defaults.goalMetric || ""),
    goalDirection: ["up", "down", "hold"].includes(text(source.goalDirection)) ? text(source.goalDirection) : (defaults.goalDirection || ""),
    // 가드레일은 {metric: 임계값} 맵으로 들고 있다가 저장 시 목록으로 직렬화한다.
    // 값이 빈 가드레일은 "선언되지 않은 것"이라 저장에서 빠진다.
    guardrailValues: (source.guardrailValues && typeof source.guardrailValues === "object") ? { ...source.guardrailValues } : {},
    comparisonKind: text(source.comparisonKind),
    forecastPeriod: text(source.forecastPeriod),
    forecastTarget: text(source.forecastTarget),
    forecastPlatform: text(source.forecastPlatform),
    forecastValue: text(source.forecastValue),
    forecastLower: text(source.forecastLower),
    forecastUpper: text(source.forecastUpper),
    forecastSourceThrough: text(source.forecastSourceThrough),
    allocationPlan: text(source.allocationPlan),
    baseline: text(source.baseline),
    baselineDate: /^\d{4}-\d{2}-\d{2}$/.test(text(source.baselineDate)) ? text(source.baselineDate) : (defaults.baselineDate || ""),
    comparisonWindowDays: String(Number(source.comparisonWindowDays) || defaults.comparisonWindowDays || 7),
    reviewQuestion: text(source.reviewQuestion),
    sourcePeriod: text(source.sourcePeriod),
    reviewDate: /^\d{4}-\d{2}-\d{2}$/.test(text(source.reviewDate)) ? text(source.reviewDate) : nextWeekDate(),
  };
}

function reviewDateCue(value, locale) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return locale === "en" ? "Review date" : "검토 예정일";
  const target = new Date(`${value}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - today.getTime()) / 86400000);
  if (days === 0) return locale === "en" ? "Review today" : "오늘 검토";
  if (days > 0) return locale === "en" ? `Review in ${days} day${days === 1 ? "" : "s"}` : `${days}일 뒤 검토`;
  return locale === "en" ? `${Math.abs(days)} day${days === -1 ? "" : "s"} overdue` : `${Math.abs(days)}일 지남`;
}

function formatReviewDate(value, locale) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "—";
  const date = new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ko-KR", {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

const COPY = {
  ko: {
    summary: "다음 마케팅 프로젝트로 만들기",
    editorTitle: "실행 계획과 검토일 편집",
    closeEditor: "편집 접기",
    suggestedAction: "추천 행동",
    emptyAction: "결과에서 실행할 행동을 정하세요",
    helper: "현재 결론을 한 가지 행동으로 바꾸고, 검토일에 실제 결과와 배운 점을 이어서 기록하세요.",
    persistence: "원본 파일과 결정 기록을 이 기기에 저장",
    persistenceError: "브라우저 저장소를 사용할 수 없어 저장을 켜지 못했습니다. CSV로 내보내 보관해 주세요.",
    saved: (date) => `결정 저장됨 · 다음 검토 ${date}`,
    persistencePrompt: "다음 주에도 이 결정을 다시 보시겠어요?",
    persistencePromptHint: "켜두면 다음 주에 이어서 볼 수 있습니다. 지금은 새로고침하거나 페이지를 닫으면 기록이 사라집니다.",
    keepOnDevice: "이 기기에 저장",
    exportNow: "CSV로 내보내기",
    keepSession: "이번만 세션 유지",
    addCalendar: "검토일을 캘린더에 추가",
    calendarShort: "캘린더",
    promptPrivacy: "채널·캠페인·소재명과 요약 수치가 기록에 남을 수 있습니다. 공용 기기에서는 저장을 켜지 마세요. 캘린더 파일에는 결정 내용이 포함되지 않습니다.",
    sourceConclusion: "현재 분석 결론",
    sourcePeriod: "분석 기간",
    action: "무엇을 바꿀까요?",
    actionPlaceholder: "예: Meta 캠페인 예산을 20% 줄인다",
    hypothesis: "왜 효과가 날까요?",
    hypothesisPlaceholder: "예: 빈도 과다 캠페인을 줄이면 CPA가 안정된다",
    metric: "검증 지표",
    metricPlaceholder: "예: CPA, ROAS, 전환수",
    actionKind: "무엇을 하나요?",
    actionKindUnset: "선택 안 함",
    actionKindIncrease: "예산 증액",
    actionKindDecrease: "예산 감액",
    actionKindHold: "유지",
    actionKindReplace: "교체",
    actionKindInvestigate: "더 확인",
    actionTarget: "대상",
    actionTargetPlaceholder: "예: Meta / 리타겟팅",
    actionAmount: "변화량",
    actionAmountPlaceholder: "예: -30%",
    goal: "목표 (성공의 정의)",
    goalCustom: "직접 입력",
    goalRerunHint: "이 목표는 효율 CSV로 자동 계산되지 않습니다. 검토일에 원본 도구에서 새 데이터로 다시 분석한 뒤 결과를 기록합니다.",
    guardrails: "지키기 (하나라도 깨지면 실패)",
    guardrailsHint: "기준값을 적은 항목만 판정에 들어갑니다. 목표만 걸면 \"오가닉은 늘었는데 총량이 줄었다\" 같은 실패를 못 잡습니다.",
    guardrailPlaceholder: "기준값",
    targetDirection: "무엇이 개선인가요?",
    directionUnset: "방향 선택 · 변화량만 표시",
    directionHigher: "높아지면 개선",
    directionLower: "낮아지면 개선",
    directionNeutral: "방향 판정 안 함",
    directionHint: "CPA·ROAS 등은 자동 제안되며 언제든 바꿀 수 있습니다.",
    forecastSnapshot: "다음 CSV와 자동 대조",
    forecastRange: "참고범위",
    forecastSourceThrough: "예측 기준 데이터",
    planSnapshot: "다음 CSV와 배분안 자동 대조",
    planPeriod: (start, days, count) => `${start}부터 ${days}일 · 대상 ${count}개`,
    baseline: "현재 기준값 (선택)",
    baselineDate: "기준값 데이터 기준일",
    comparisonWindow: "비교 기간 (일)",
    comparisonHint: "기준일 다음 날부터 같은 길이의 데이터가 모두 들어오면 검토일에 실제값 후보를 만듭니다.",
    reviewQuestion: "검토일에 답할 질문",
    reviewQuestionPlaceholder: "예: CPA가 목표 이하로 회복됐는가?",
    reviewDate: "검토 예정일",
    add: "이대로 만들기",
    export: "CSV 내보내기",
    import: "CSV 불러오기",
    pending: "검토 대기",
    overdue: "기한 지남",
    today: "오늘 검토",
    upcoming: "검토 예정",
    unscheduled: "검토일 없음",
    reviewed: "검토 완료",
    actual: "실제 결과",
    actualPlaceholder: "예: CPA 4,980원",
    learning: "배운 점 / 다음 조치",
    learningPlaceholder: "예: 절감 예산은 검색 캠페인으로 이동",
    saveReview: "검토 반영",
    remove: "삭제",
    empty: "이 도구에서 남긴 결정이 없습니다. 위 추천을 필요한 만큼만 고쳐 다음 마케팅 프로젝트로 만드세요.",
    importError: "읽을 수 있는 결정 기록 행이 없습니다. 내보낸 CSV 형식인지 확인해 주세요.",
    imported: (count) => `${count}개의 결정 기록을 불러왔습니다.`,
    error: "실행할 변경 내용을 먼저 적어 주세요.",
    guardrailError: "기준값은 숫자로 입력하거나, 사용하지 않을 항목은 비워 주세요.",
    ledger: "BASELINE → ACTUAL",
    change: "기준 대비",
    improved: "지표 개선",
    declined: "지표 악화",
    unchanged: "변화 없음",
    unscored: "방향 판정 보류",
    lowerHint: "낮을수록 좋은 지표",
    higherHint: "높을수록 좋은 지표",
    unscoredHint: "좋고 나쁨을 정하지 않고 변화량만 표시",
    openWeeklyReview: "내 프로젝트 열기 →",
  },
  en: {
    summary: "Make it my next marketing project",
    editorTitle: "Edit action plan and review date",
    closeEditor: "Close editor",
    suggestedAction: "Suggested action",
    emptyAction: "Choose the action to take from this result",
    helper: "Turn this conclusion into one action, then return on the review date to log the outcome and learning.",
    persistence: "Store source files and decision records on this device",
    persistenceError: "Browser storage is unavailable, so retention could not be enabled. Export a CSV to keep these records.",
    saved: (date) => `Decision saved · next review ${date}`,
    persistencePrompt: "Do you want to return to this decision next week?",
    persistencePromptHint: "Keep it on to pick this up next week. For now, this record disappears when you reload or close the page.",
    keepOnDevice: "Save on this device",
    exportNow: "Export CSV",
    keepSession: "Keep for this session",
    addCalendar: "Add review date to calendar",
    calendarShort: "Calendar",
    promptPrivacy: "Channel, campaign, creative names, and summary figures may remain in the record. Do not enable storage on a shared device. The calendar file does not contain decision details.",
    sourceConclusion: "Current analysis conclusion",
    sourcePeriod: "Analysis period",
    action: "What will change?",
    actionPlaceholder: "e.g. Reduce Meta campaign budget by 20%",
    hypothesis: "Why should it work?",
    hypothesisPlaceholder: "e.g. Reducing high-frequency campaigns stabilizes CPA",
    metric: "Metric to review",
    metricPlaceholder: "e.g. CPA, ROAS, conversions",
    actionKind: "What are you doing?",
    actionKindUnset: "Not set",
    actionKindIncrease: "Increase budget",
    actionKindDecrease: "Decrease budget",
    actionKindHold: "Hold",
    actionKindReplace: "Replace",
    actionKindInvestigate: "Investigate",
    actionTarget: "Target",
    actionTargetPlaceholder: "e.g. Meta / Retargeting",
    actionAmount: "Change",
    actionAmountPlaceholder: "e.g. -30%",
    goal: "Goal (what counts as success)",
    goalCustom: "Enter manually",
    goalRerunHint: "This goal is not computed from the efficiency CSV. At review time, rerun the source tool with new data and record the outcome.",
    guardrails: "Hold these (failing any one is a failure)",
    guardrailsHint: "Only rows with a threshold are scored. With a goal alone, \"organic rose but total fell\" still reads as success.",
    guardrailPlaceholder: "Threshold",
    targetDirection: "What counts as improvement?",
    directionUnset: "Choose a direction · show change only",
    directionHigher: "Higher is better",
    directionLower: "Lower is better",
    directionNeutral: "Do not judge direction",
    directionHint: "CPA, ROAS, and other clear metrics are suggested automatically and can be changed.",
    forecastSnapshot: "Match with the next CSV",
    forecastRange: "Reference range",
    forecastSourceThrough: "Forecast data through",
    planSnapshot: "Match this plan with the next CSV",
    planPeriod: (start, days, count) => `${days} days from ${start} · ${count} ${count === 1 ? "target" : "targets"}`,
    baseline: "Current baseline (optional)",
    baselineDate: "Baseline data through",
    comparisonWindow: "Comparison window (days)",
    comparisonHint: "On the review date, an actual candidate appears after the full same-length window following the baseline is available.",
    reviewQuestion: "Question to answer on review day",
    reviewQuestionPlaceholder: "e.g. Did CPA return below target?",
    reviewDate: "Review date",
    add: "Create it",
    export: "Export CSV",
    import: "Import CSV",
    pending: "Review pending",
    overdue: "Overdue",
    today: "Review today",
    upcoming: "Upcoming",
    unscheduled: "No review date",
    reviewed: "Reviewed",
    actual: "Actual outcome",
    actualPlaceholder: "e.g. CPA 4,980 KRW",
    learning: "Learning / next action",
    learningPlaceholder: "e.g. Move saved budget to search",
    saveReview: "Save review",
    remove: "Remove",
    empty: "No decision from this tool yet. Edit the suggestion as needed, then make it your next marketing project.",
    importError: "No usable decision rows found. Check that this is an exported decision-review CSV.",
    imported: (count) => `Imported ${count} decision ${count === 1 ? "record" : "records"}.`,
    error: "Add the action you plan to take first.",
    guardrailError: "Enter a number for each threshold, or clear it to leave it unused.",
    ledger: "BASELINE → ACTUAL",
    change: "vs baseline",
    improved: "Metric improved",
    declined: "Metric declined",
    unchanged: "No change",
    unscored: "Direction not scored",
    lowerHint: "Lower is better for this metric",
    higherHint: "Higher is better for this metric",
    unscoredHint: "Shows the change without calling it better or worse",
    openWeeklyReview: "Open My projects →",
  },
};

export default function DecisionReview({ toolId, locale = "ko", decisionPrefill = null, decisionPrefillKey = "", analysisEvidence = null, sourcePath = "", analyticsPlacement = "result_action_card", allowAutomaticComparison = true }) {
  const t = COPY[locale] || COPY.ko;
  const instanceId = useId();
  const detailsId = `decision-review-${toolId}-${instanceId.replace(/:/g, "")}`;
  const csvData = useAppStore((state) => state.csvData);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeDataGroup = useAppStore((state) => state.activeDataGroup);
  const dashboardFilter = useAppStore((state) => state.dashboardFilter);
  const latestDataDate = useMemo(() => latestDecisionDataDate(csvData?.canonicalData), [csvData?.canonicalData]);
  // 도구가 선언한 목표·가드레일. 순서가 곧 기본값이라 첫 항목이 선택된 채로 뜬다 —
  // 사용자가 손대야 하는 건 대상과 수치뿐이 되게 한다(§9 "기본값은 다 잡아서 다 돌리고").
  const goalOptions = useMemo(() => toolDecisionGoals(toolId, locale), [toolId, locale]);
  const guardrailOptions = useMemo(() => toolDecisionGuardrails(toolId, locale), [toolId, locale]);
  // 도구가 프리필로 지표를 제안했으면(5-3은 사용자의 CPA/ROAS 토글을 따라간다)
  // 그 지표에 맞는 목표를 기본값으로 삼는다. 목록 첫 항목을 무조건 쓰면
  // 원장은 프리필 지표를, 판정은 다른 목표를 말하는 상태가 된다.
  const defaultGoal = useMemo(() => {
    const declared = goalOptions.find(goal => goal.key === decisionPrefill?.goalMetric);
    if (declared) return declared;
    const prefilledMetric = String(decisionPrefill?.metric ?? "").trim().toLowerCase();
    const matched = prefilledMetric
      ? goalOptions.find((goal) => goal.label.toLowerCase() === prefilledMetric || goal.key.toLowerCase() === prefilledMetric)
      : null;
    return matched || goalOptions[0] || null;
  }, [goalOptions, decisionPrefill?.metric, decisionPrefill?.goalMetric]);
  const draftDefaults = useMemo(() => ({
    baselineDate: latestDataDate,
    comparisonWindowDays: 7,
    goalMetric: defaultGoal?.key || "",
    goalDirection: defaultGoal?.direction || "",
    // 원장은 `metric`·`targetDirection`을 읽는다. 기본 목표를 손대지 않고 저장하면
    // 여기서 같이 채우지 않는 한 지표가 빈칸으로 남는다(스모크가 실제로 잡았다).
    goalLabel: defaultGoal?.label || "",
    goalTargetDirection: defaultGoal?.targetDirection || "",
  }), [latestDataDate, defaultGoal]);
  const resolvedSourcePath = useMemo(() => {
    if (sourcePath) return sourcePath;
    const normalizedPath = (pathname || "/").replace(/^\/en(?=\/|$)/, "") || "/";
    const stage = searchParams?.get("stage");
    return stage ? `${normalizedPath}?stage=${stage}` : normalizedPath;
  }, [pathname, searchParams, sourcePath]);
  const [draft, setDraft] = useState(() => createDraft(decisionPrefill, draftDefaults));
  const rerun = isRerunGoalMetric(draft.goalMetric);
  const automatic = allowAutomaticComparison && !rerun;
  const holdoutDraft = Object.values(HOLDOUT_GOALS).includes(decisionPrefill?.goalMetric);
  const rerunHint = draft.goalMetric===HOLDOUT_GOALS.iroas
    ? locale==="en" ? "Rerun the holdout with the same revenue window, spend and revenue fields. Record iROAS (×) manually. The efficiency CSV cannot calculate it."
      : "같은 매출 집계 기간을 적용한 지출·매출 자료로 홀드아웃을 다시 분석하고 iROAS(배)를 직접 기록하세요. 효율 CSV로는 계산할 수 없어요."
    : draft.goalMetric===HOLDOUT_GOALS.conversions
      ? locale==="en" ? "Rerun the holdout with comparable group sizes and duration. Record incremental conversions as a count. The efficiency CSV cannot calculate it."
        : "집단 규모와 기간을 맞춰 홀드아웃을 다시 분석하고 증분 전환 수(건)를 직접 기록하세요. 효율 CSV로는 계산할 수 없어요."
      : t.goalRerunHint;
  const planTicket = useMemo(() => (draft.comparisonKind === "allocation_plan" ? parseAllocationPlan(draft.allocationPlan) : null), [draft.comparisonKind, draft.allocationPlan]);
  const [isDraftDirty, setIsDraftDirty] = useState(false);
  // Only explicit edits claim a field, including a deliberate blank. A goal
  // change can then refresh the other generated fields independently.
  const userFields = useRef(new Set());
  const [draftBasis, setDraftBasis] = useState(null);
  const evidenceSignature = JSON.stringify([serializeReviewEvidence(analysisEvidence), decisionPrefillKey, activeDataGroup, dashboardFilter, csvData?.currency]);
  const hasChangedBasis = isDraftDirty && draftBasis && (draftBasis.signature !== evidenceSignature || draftBasis.data !== csvData?.canonicalData);
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [savedDecision, setSavedDecision] = useState(null);
  const [savedProjectId, setSavedProjectId] = useState(null);
  const [isPersistencePromptOpen, setIsPersistencePromptOpen] = useState(false);
  const detailsRef = useRef(null);
  const actionInputRef = useRef(null);
  const importRef = useRef(null);
  const appliedPrefillKey = useRef(`${toolId}:${decisionPrefillKey}`);
  const draftToolId = useRef(toolId);
  const allRecords = useAppStore((state) => state.decisionRecords);
  const [recordDrafts, setRecordDrafts] = useState({});
  const [pendingAction, setPendingAction] = useState(null);
  useReviewDraftGuard(Object.keys(recordDrafts).length > 0 || isDraftDirty);
  const records = allRecords.filter((record) => record.toolId === toolId).map(record => ({ ...record, ...recordDrafts[record.id] }));
  const isPersistenceEnabled = useAppStore((state) => state.decisionPersistenceEnabled);
  const fileStatus = useAppStore(workspaceFileStatus);
  const isPersistencePromptSeen = useAppStore((state) => state.decisionPersistencePromptSeen);
  const markPersistencePromptSeen = useAppStore((state) => state.markDecisionPersistencePromptSeen);
  const setDecisionPersistenceEnabled = useAppStore((state) => state.setDecisionPersistenceEnabled);
  const [pendingSave, setPendingSave] = useState(null);
  const importDecisionRecords = useAppStore((state) => state.commitImportedDecisionRecords);
  const updateDecisionRecord = useAppStore((state) => state.commitDecisionRecord);
  const removeDecisionRecord = useAppStore((state) => state.removeDecisionRecord);

  useEffect(() => {
    const target = detailsRef.current;
    if (!target) return undefined;
    const openFromExternalAction = (event) => {
      const source = event.detail?.source || "external";
      setIsOpen(true);
      trackProductEvent("decision_review_opened", {
        tool_id: toolId,
        source,
        placement: source === "tool_assist_rail"
          ? "tool_assist_rail"
          : "result_action_card",
        locale,
      });
      const revealEditor = () => {
        if (!target.isConnected) return;
        const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        const focusTarget = actionInputRef.current;
        focusTarget?.scrollIntoView?.({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
        focusTarget?.focus({ preventScroll: true });
      };
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => window.requestAnimationFrame(revealEditor));
      } else {
        window.setTimeout(revealEditor, 0);
      }
    };
    target.addEventListener(DECISION_REVIEW_OPEN_EVENT, openFromExternalAction);
    return () => target.removeEventListener(DECISION_REVIEW_OPEN_EVENT, openFromExternalAction);
  }, [locale, toolId]);

  useEffect(() => {
    const nextKey = `${toolId}:${decisionPrefillKey}`;
    const hasToolChanged = draftToolId.current !== toolId;
    if (nextKey === appliedPrefillKey.current || (!hasToolChanged && isDraftDirty)) return;
    userFields.current.clear();
    setDraft(createDraft(decisionPrefill, draftDefaults));
    appliedPrefillKey.current = nextKey;
    draftToolId.current = toolId;
    if (hasToolChanged) setIsDraftDirty(false);
  }, [decisionPrefill, decisionPrefillKey, draftDefaults, isDraftDirty, toolId]);

  const updateDraft = (key, value) => {
    if (typeof key==="string") userFields.current.add(key);
    if (!isDraftDirty) setDraftBasis({ signature: evidenceSignature, data: csvData?.canonicalData });
    setIsDraftDirty(true);
    setDraft((current) => ({ ...current, ...(typeof key === "object" ? key : { [key]: value }) }));
  };
  const addRecord = () => {
    if (hasChangedBasis) return;
    const planError = decisionPlanError(draft.reviewPlan, locale);
    if (planError) { setMessage(planError); return; }
    if (!draft.action.trim()) {
      setMessage(t.error);
      return;
    }
    const selectedGoal = findToolGoal(toolId, draft.goalMetric, locale);
    const savedGuardrails = guardrailOptions
      .map((option) => ({ metric: option.key, op: option.op, value: String(draft.guardrailValues?.[option.key] ?? "").replace(/,/g, "").trim() }))
      .filter((item) => item.value !== "");
    if (savedGuardrails.some((item) => !Number.isFinite(Number(item.value)))) {
      setMessage(t.guardrailError);
      return;
    }
    const savedRecord = {
      toolId,
      dataOrigin: decisionDataOrigin(csvData),
      sourcePath: resolvedSourcePath,
      locale,
      createdAt: new Date().toISOString(),
      reviewPlan: serializeDecisionPlan(draft.reviewPlan) ? serializeDecisionPlan({ ...JSON.parse(serializeDecisionPlan(draft.reviewPlan)), metric: draft.metric }) : "",
      evidence: serializeReviewEvidence(analysisEvidence ? { ...analysisEvidence, capturedAt: new Date().toISOString() } : null),
      conclusion: draft.conclusion.trim(),
      action: draft.action.trim(),
      hypothesis: draft.hypothesis.trim(),
      metric: draft.metric.trim(),
      // 방향은 도구 선언(레지스트리) → 사용자 선택 → 정규식 추측 순으로 정한다.
      // 정규식이 마지막인 이유: 그게 "강한 잠식 후보"·"최대 VIF"를 못 읽던 자리다.
      targetDirection: selectedGoal?.targetDirection || draft.targetDirection || decisionMetricDirection(draft.metric),
      actionKind: draft.actionKind,
      actionTarget: draft.actionTarget.trim(),
      actionAmount: draft.actionAmount.trim(),
      goalMetric: draft.goalMetric,
      goalDirection: draft.goalDirection,
      // 단수 필드는 목록의 첫 항목이다(v9 호환). 값이 없으면 셋 다 비워 둔다 —
      // 반쪽 가드레일은 스코어러에서 "측정 불가"가 되어 판정 전체를 막는다.
      guardrailMetric: savedGuardrails[0]?.metric || "",
      guardrailOp: savedGuardrails[0]?.op || "",
      guardrailValue: savedGuardrails[0]?.value || "",
      guardrails: serializeDecisionGuardrails(savedGuardrails.slice(1)),
      comparisonKind: draft.comparisonKind,
      forecastPeriod: draft.forecastPeriod,
      forecastTarget: draft.forecastTarget,
      forecastPlatform: draft.forecastPlatform,
      forecastValue: draft.forecastValue,
      forecastLower: draft.forecastLower,
      forecastUpper: draft.forecastUpper,
      forecastSourceThrough: draft.forecastSourceThrough,
      allocationPlan: draft.allocationPlan,
      baseline: draft.baseline.trim(),
      baselineDate: draft.baselineDate,
      comparisonWindowDays: draft.comparisonWindowDays,
      comparisonScope: automatic ? createDecisionComparisonScope({ dataGroup: activeDataGroup, filter: dashboardFilter,
        weeklyReview: activeDataGroup === "efficiency" ? { basis: useAppStore.getState().denomBasis, currency: csvData?.currency } : null }) : null,
      datasetSnapshot: serializeDatasetContinuitySnapshot(buildDatasetContinuitySnapshot(csvData?.canonicalData, {
        dataGroup: activeDataGroup,
        mapping: csvData?.mapping,
      })),
      reviewQuestion: draft.reviewQuestion.trim(),
      reviewDate: draft.reviewDate,
      sourcePeriod: draft.sourcePeriod.trim(),
      actual: "",
      learning: "",
    };
    setPendingSave(savedRecord);
  };
  const finishSave = ({ record: savedRecord, project }) => {
    setSavedProjectId(project.id);
    setSavedDecision(savedRecord);
    if (!isPersistenceEnabled && !isPersistencePromptSeen) {
      markPersistencePromptSeen();
      setIsPersistencePromptOpen(true);
    }
    userFields.current.clear();
    setDraft(createDraft(decisionPrefill, draftDefaults));
    setIsDraftDirty(false);
    appliedPrefillKey.current = `${toolId}:${decisionPrefillKey}`;
    draftToolId.current = toolId;
    setMessage("");
    trackProductEvent("decision_record_added", { tool_id: toolId, source: "decision_review", placement: analyticsPlacement, locale });
  };

  const updateRecord = (id, key, value) => setRecordDrafts(current => ({ ...current, [id]: { ...current[id], [key]: value } }));

  const exportRecords = () => {
    if (!records.length) return;
    downloadCsv(serializeDecisionReviewCsv(records), `decision_review_${toolId || "tool"}`);
    trackProductEvent("decision_record_exported", { tool_id: toolId, source: "decision_review", placement: "result_action_card", locale });
  };

  const enablePersistenceFromPrompt = () => {
    const didUpdate = setDecisionPersistenceEnabled(true);
    if (didUpdate === false) {
      setMessage(t.persistenceError);
      return;
    }
    setIsPersistencePromptOpen(false);
    trackProductEvent("decision_persistence_changed", { state: "enabled", source: "post_save_prompt", locale });
  };

  const exportCalendar = (record = savedDecision || records[0]) => {
    const calendar = serializeDecisionReviewIcs(record, locale);
    if (!calendar) return;
    downloadCalendar(calendar, `decision_review_${toolId || "tool"}`);
    trackProductEvent("decision_review_reminder_exported", {
      tool_id: toolId,
      source: "post_save_prompt",
      placement: "result_action_card",
      download_type: "ics",
      locale,
    });
  };

  const importRecords = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const text = await file.text();
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: "greedy" });
    const imported = normalizeDecisionReviewRows(parsed.data, toolId);
    if (!imported.length) {
      setMessage(t.importError);
      return;
    }
    setPendingAction(() => async () => {
      await importDecisionRecords(imported, toolId);
      setMessage(t.imported(imported.length));
      trackProductEvent("decision_record_imported", { tool_id: toolId, source: "decision_review", placement: "result_action_card", locale });
    });
  };

  return (
    <section
      ref={detailsRef}
      id={detailsId}
      className="decision-review"
      data-decision-review-tool={toolId}
    >
      <button type="button" className="decision-review-launch" aria-haspopup="dialog"
        onClick={() => {
          setIsOpen(true);
          if (!isOpen) trackProductEvent("decision_review_opened", { tool_id: toolId, source: "result_tape", placement: analyticsPlacement, locale });
        }}
      >
        <span className="decision-review__tape-main">
          <small>{t.suggestedAction}</small>
          <strong>{draft.action || t.emptyAction}</strong>
          <span className="decision-review__purpose">{locale === "en" ? "Save the basis now. Return with the next results to record what changed." : "지금의 근거를 남기고, 다음 결과에서 무엇이 달라졌는지 검토하세요."}</span>
        </span>
        <span className="decision-review__tape-date">
          <small>{reviewDateCue(draft.reviewDate, locale)}</small>
          <strong>{formatReviewDate(draft.reviewDate, locale)}</strong>
        </span>
        <span className="decision-review__tape-cta">{t.summary}<b aria-hidden="true">→</b></span>
        {records.length > 0 && <em>{records.length}</em>}
      </button>
      <ModalDialog open={isOpen} onClose={() => setIsOpen(false)} hasVisibleTitle initialFocusRef={actionInputRef} overlayClassName="tutorial-overlay" panelClassName="decision-editor-panel">
      <header className="decision-editor-header"><ModalTitle>{t.editorTitle}</ModalTitle><button type="button" className="btn" onClick={() => setIsOpen(false)}>{locale === "en" ? "Close" : "닫기"}</button></header>
      <div className="decision-review__body">
        <p className="decision-review__helper">{t.helper}</p>
        {!allowAutomaticComparison && <p className="decision-review__helper">{locale === "en" ? "This summary is saved for manual review. Bring the next results to My projects and record what changed; no automatic outcome match is promised." : "이 요약은 직접 검토할 결정으로 저장됩니다. 다음 결과를 내 프로젝트에서 확인하고 변화를 기록하세요. 자동 실제값 대조는 제공하지 않습니다."}</p>}
        <DecisionStorageConsentNotice locale={locale} source="decision_review_reconsent" />
        <div className={`decision-review__persistence ${isPersistenceEnabled ? "is-enabled" : ""}`}>
          <label>
            <input
              type="checkbox"
              role="switch"
              checked={isPersistenceEnabled}
              onChange={(event) => {
                const enabled = event.target.checked;
                const didUpdate = setDecisionPersistenceEnabled(enabled);
                setMessage(enabled && didUpdate === false ? t.persistenceError : "");
                trackProductEvent("decision_persistence_changed", {
                  state: enabled && didUpdate !== false ? "enabled" : "disabled",
                  source: "decision_review",
                  locale,
                });
              }}
            />
            <span>{t.persistence}</span>
          </label>
          <small>{storagePolicy[locale] || storagePolicy.ko}</small>
        </div>
        <p className="decision-review__privacy" aria-live="polite">{fileStatusMessage(fileStatus,locale)}</p>

        {draft.conclusion && (
          <div className="decision-review__prefill">
            <span>{t.sourceConclusion}</span>
            <strong>{draft.conclusion}</strong>
            {draft.sourcePeriod && <small>{t.sourcePeriod} · {draft.sourcePeriod}</small>}
          </div>
        )}

        {draft.comparisonKind === "allocation_plan" && planTicket && (
          <div className="decision-review__forecast-ticket">
            <span>{t.planSnapshot}</span>
            <strong>{t.planPeriod(planTicket.start, planTicket.days, planTicket.targets.length)} · {draft.metric} {draft.baseline}</strong>
            {draft.forecastSourceThrough && <small>{t.forecastSourceThrough} · {draft.forecastSourceThrough}</small>}
          </div>
        )}

        {draft.comparisonKind === "forecast_actual" && draft.forecastPeriod && (
          <div className="decision-review__forecast-ticket">
            <span>{t.forecastSnapshot}</span>
            <strong>{draft.forecastPeriod} · {draft.metric || draft.forecastTarget} {draft.baseline}</strong>
            {(draft.forecastLower || draft.forecastUpper) && <small>{t.forecastRange} · {draft.forecastLower || "—"}–{draft.forecastUpper || "—"}</small>}
            {draft.forecastSourceThrough && <small>{t.forecastSourceThrough} · {draft.forecastSourceThrough}</small>}
          </div>
        )}

        <div className="decision-review__form">
          <label className="decision-review__field decision-review__field--wide">
            <span>{t.action}</span>
            <input ref={actionInputRef} value={draft.action} onChange={(event) => updateDraft("action", event.target.value)} placeholder={t.actionPlaceholder} />
          </label>
          <label className="decision-review__field decision-review__field--wide">
            <span>{t.hypothesis}</span>
            <input value={draft.hypothesis} onChange={(event) => updateDraft("hypothesis", event.target.value)} placeholder={t.hypothesisPlaceholder} />
          </label>
          <label className="decision-review__field">
            <span>{t.actionKind}</span>
            <select aria-label={t.actionKind} value={draft.actionKind} onChange={(event) => updateDraft("actionKind", event.target.value)}>
              <option value="">{t.actionKindUnset}</option>
              <option value="increase_budget">{t.actionKindIncrease}</option>
              <option value="decrease_budget">{t.actionKindDecrease}</option>
              <option value="hold">{t.actionKindHold}</option>
              <option value="replace">{t.actionKindReplace}</option>
              <option value="investigate">{t.actionKindInvestigate}</option>
            </select>
          </label>
          <label className="decision-review__field">
            <span>{t.actionTarget}</span>
            <input value={draft.actionTarget} onChange={(event) => updateDraft("actionTarget", event.target.value)} placeholder={t.actionTargetPlaceholder} />
          </label>
          <label className="decision-review__field">
            <span>{t.actionAmount}</span>
            <input value={draft.actionAmount} onChange={(event) => updateDraft("actionAmount", event.target.value)} placeholder={t.actionAmountPlaceholder} />
          </label>
          {goalOptions.length > 0 ? (
            <label className="decision-review__field">
              <span>{t.goal}</span>
              <select
                aria-label={t.goal}
                value={draft.goalMetric}
                onChange={(event) => {
                  const option = goalOptions.find((goal) => goal.key === event.target.value);
                  const original = holdoutDraft && option?.key===decisionPrefill.goalMetric;
                  const generated = holdoutDraft ? holdoutReviewPrompts(
                    isRerunGoalMetric(option?.key) ? option.label : "",locale
                  ) : {};
                  const prompts = Object.fromEntries(Object.entries(generated).filter(([field])=>!userFields.current.has(field)));
                  updateDraft({
                    reviewPlan: "",
                    baseline: original ? decisionPrefill.baseline : "",
                    baselineDate: original ? decisionPrefill.baselineDate : "",
                    ...prompts,
                    goalMetric: event.target.value,
                    goalDirection: option?.direction || "",
                    // 원장(ledger)은 `metric`·`targetDirection`을 읽는다. 목표를 바꿀 때
                    // 둘을 같이 옮기지 않으면 화면과 판정이 서로 다른 지표를 말한다.
                    metric: option ? option.label : holdoutDraft ? "" : draft.metric,
                    targetDirection: option?.targetDirection || (holdoutDraft ? "" : draft.targetDirection),
                  });
                }}
              >
                {goalOptions.map((goal) => (
                  <option key={goal.key} value={goal.key}>{goal.label}{goal.direction === "up" ? " ↑" : " ↓"}</option>
                ))}
                <option value="">{t.goalCustom}</option>
              </select>
            </label>
          ) : (
            <label className="decision-review__field">
              <span>{t.metric}</span>
              <input value={draft.metric} onChange={(event) => updateDraft("metric", event.target.value)} placeholder={t.metricPlaceholder} />
            </label>
          )}
          {goalOptions.length > 0 && !draft.goalMetric && (
            <label className="decision-review__field">
              <span>{t.metric}</span>
              <input value={draft.metric} onChange={(event) => updateDraft("metric", event.target.value)} placeholder={t.metricPlaceholder} />
            </label>
          )}
          {rerun && (
            <p className="decision-review__hint decision-review__field--wide" role="status">{rerunHint}</p>
          )}
          {guardrailOptions.length > 0 && (
            <fieldset className="decision-review__field decision-review__field--wide decision-review__guardrails">
              <legend>{t.guardrails}</legend>
              {guardrailOptions.map((rail) => (
                <label key={rail.key} className="decision-review__guardrail">
                  <span>{rail.label}{rail.op === "lte" ? " ≤" : " ≥"}</span>
                  <input
                    inputMode="decimal"
                    value={draft.guardrailValues?.[rail.key] ?? ""}
                    placeholder={t.guardrailPlaceholder}
                    onChange={(event) => {
                      const { value } = event.target;
                      setIsDraftDirty(true);
                      setDraft((current) => ({ ...current, guardrailValues: { ...current.guardrailValues, [rail.key]: value } }));
                    }}
                  />
                </label>
              ))}
              <small>{t.guardrailsHint}</small>
            </fieldset>
          )}
          {/* 레지스트리 목표를 고르면 방향은 그 선언이 정한다 — 같은 값을 두 컨트롤이
              들고 있으면 사용자가 둘을 어긋나게 만들 수 있고, 그때 화면과 판정이 갈린다. */}
          {!draft.goalMetric && (
          <label className="decision-review__field">
            <span>{t.targetDirection}</span>
            <select aria-label={t.targetDirection} value={draft.targetDirection || decisionMetricDirection(draft.metric)} onChange={(event) => updateDraft("targetDirection", event.target.value)}>
              <option value="">{t.directionUnset}</option>
              <option value="higher">{t.directionHigher}</option>
              <option value="lower">{t.directionLower}</option>
              <option value="neutral">{t.directionNeutral}</option>
            </select>
            <small>{t.directionHint}</small>
          </label>
          )}
          <label className="decision-review__field">
            <span>{t.baseline}</span>
            <input value={draft.baseline} onChange={(event) => updateDraft("baseline", event.target.value)} placeholder="—" />
          </label>
          <label className="decision-review__field">
            <span>{t.baselineDate}</span>
            <input type="date" value={draft.baselineDate} onChange={(event) => updateDraft("baselineDate", event.target.value)} />
          </label>
          {!rerun && <label className="decision-review__field">
            <span>{t.comparisonWindow}</span>
            <input type="number" min="1" max="60" value={draft.comparisonWindowDays} onChange={(event) => updateDraft("comparisonWindowDays", event.target.value)} />
            {automatic && <small>{t.comparisonHint}</small>}
          </label>}
          <label className="decision-review__field">
            <span>{t.reviewDate}</span>
            <input type="date" value={draft.reviewDate} onChange={(event) => updateDraft("reviewDate", event.target.value)} />
          </label>
          <label className="decision-review__field decision-review__field--wide">
            <span>{t.reviewQuestion}</span>
            <input value={draft.reviewQuestion} onChange={(event) => updateDraft("reviewQuestion", event.target.value)} placeholder={t.reviewQuestionPlaceholder} />
          </label>
          <section data-information-section="" className="decision-review__field--wide"><header data-information-heading="">{locale === "en" ? "Set a numeric target or experiment design" : "수치 목표·실험 설계 설정"}</header><DecisionPlanFields locale={locale} value={draft.reviewPlan} onChange={value => updateDraft("reviewPlan", value)} /></section>
          {hasChangedBasis && <div role="alert"><p>{locale === "en" ? "Analysis changed while you were editing. Review the current result before saving; your draft is still here." : "작성 중 분석 근거가 바뀌었습니다. 초안은 유지되어 있으니 현재 결과를 확인한 뒤 저장해 주세요."}</p><button type="button" className="btn" onClick={() => { userFields.current.clear(); setDraft(createDraft(decisionPrefill, draftDefaults)); setIsDraftDirty(false); setDraftBasis(null); }}>{locale === "en" ? "Start a new draft from this result" : "현재 결과로 초안 다시 만들기"}</button></div>}
          <button type="button" className="btn primary decision-review__add" disabled={Boolean(hasChangedBasis)} onClick={addRecord}>{t.add}</button>
        </div>

        {pendingSave && <ReviewSaveDialog locale={locale} record={pendingSave} onSaved={finishSave} onClose={() => setPendingSave(null)} />}
        {pendingAction && <ReviewSaveDialog locale={locale} onConfirm={pendingAction} onClose={() => setPendingAction(null)} />}
        {savedDecision && <AccountArchive record={savedDecision} locale={locale} />}
        {savedDecision && !isPersistencePromptOpen && <div className="decision-review__saved" role="status">
          <strong>{t.saved(formatReviewDate(savedDecision.reviewDate, locale))}</strong>
          <p>{locale === "en" ? "Your decision is saved in the selected project. Return with the next period’s data to review its outcome." : "선택한 프로젝트에 결정을 저장했습니다. 다음 기간 데이터로 돌아와 결과를 검토하세요."}</p>
          <button className="btn primary" type="button" disabled={!savedDecision.reviewDate} onClick={() => exportCalendar(savedDecision)}>{locale === "en" ? "Add review to calendar" : "검토일을 캘린더에 추가"}</button>
          <Link className="btn" href={locale === "en" ? "/en/projects" : "/projects"}>{locale === "en" ? "My projects" : "내 프로젝트"}</Link>
          <ProjectReviewLink projectId={savedProjectId} locale={locale} onNavigate={() => trackProductEvent("review_entry_clicked", { tool_id: toolId, source: "decision_saved", placement: analyticsPlacement, locale })} />
        </div>}
        {isPersistencePromptOpen && savedDecision && (
          <section className="decision-review__save-prompt" aria-labelledby={`${detailsId}-save-title`}>
            <div>
              <small>{t.saved(formatReviewDate(savedDecision.reviewDate, locale))}</small>
              <strong id={`${detailsId}-save-title`}>{t.persistencePrompt}</strong>
              <p>{t.persistencePromptHint}</p>
            </div>
            <div className="decision-review__save-prompt-actions">
              <button type="button" className="btn primary small" onClick={enablePersistenceFromPrompt}>{t.keepOnDevice}</button>
              <button type="button" className="btn small" onClick={() => { exportRecords(); setIsPersistencePromptOpen(false); }}>{t.exportNow}</button>
              <button type="button" className="btn small" onClick={() => exportCalendar()}>{t.addCalendar}</button>
              <button type="button" className="btn ghost small" onClick={() => { setDecisionPersistenceEnabled(false); setIsPersistencePromptOpen(false); }}>{t.keepSession}</button>
            </div>
            <p className="decision-review__save-prompt-privacy">{t.promptPrivacy}</p>
          </section>
        )}

        <div className="decision-review__actions">
          <button type="button" className="btn small" onClick={exportRecords} disabled={!records.length}>{t.export}</button>
          <button type="button" className="btn small" onClick={() => importRef.current?.click()}>{t.import}</button>
          <input ref={importRef} className="decision-review__file" type="file" accept=".csv,text/csv" onChange={importRecords} />
          {message && <span className="decision-review__message" role="status">{message}</span>}
          <Link className="btn decision-review__weekly-link" onClick={() => trackProductEvent("review_entry_clicked", { tool_id: toolId, source: "decision_saved", placement: analyticsPlacement, locale })} href={locale === "en" ? "/en/weekly-review#wr-history" : "/weekly-review#wr-history"}>{t.openWeeklyReview}</Link>
        </div>

        {records.length === 0 ? (
          <p className="decision-review__empty">{t.empty}</p>
        ) : (
          <div className="decision-review__ledger">
            <div className="decision-review__ledger-label">{t.ledger}</div>
            {records.map((record) => {
              const bucket = getDecisionReviewBucket(record);
              const statusLabel = bucket === "reviewed" ? t.reviewed : t[bucket] || t.pending;
              const outcome = assessDecisionOutcome(record);
              const comparison = outcome.comparison;
              const targetDirection = record.targetDirection || decisionMetricDirection(record.metric);
              const outcomeHint = outcome.direction === "lower" ? t.lowerHint : outcome.direction === "higher" ? t.higherHint : t.unscoredHint;
              return (
              <article className="decision-review__record" key={record.id}>
                <div className="decision-review__record-head">
                  <div>
                    <strong>{record.action}</strong>
                    {record.hypothesis && <p>{record.hypothesis}</p>}
                    {record.reviewQuestion && <p className="decision-review__question">Q. {record.reviewQuestion}</p>}
                  </div>
                  <span className={`decision-review__status ${bucket}`}>{statusLabel}</span>
                </div>
                <div className="decision-review__comparison">
                  <span><small>{record.metric || "—"}</small>{record.baseline || "—"}</span>
                  <b>→</b>
                  <label>
                    <span className="sr-only">{t.actual} — {record.action}</span>
                    <input value={record.actual} onChange={(event) => updateRecord(record.id, "actual", event.target.value)} placeholder={t.actualPlaceholder} />
                  </label>
                </div>
                <div className="decision-review__direction-row">
                  <label>
                    <span>{t.targetDirection}</span>
                    <select aria-label={`${t.targetDirection} — ${record.action}`} value={targetDirection} onChange={(event) => updateRecord(record.id, "targetDirection", event.target.value)}>
                      <option value="">{t.directionUnset}</option>
                      <option value="higher">{t.directionHigher}</option>
                      <option value="lower">{t.directionLower}</option>
                      <option value="neutral">{t.directionNeutral}</option>
                    </select>
                  </label>
                  {comparison && <div className={`decision-review__outcome ${outcome.state}`}>
                    <span>{t[outcome.state]}</span>
                    <strong>{comparison.delta > 0 ? "+" : ""}{comparison.delta.toLocaleString(locale === "en" ? "en-US" : "ko-KR", { maximumFractionDigits: 2 })}{comparison.isPercentPoint ? (locale === "en" ? " pp" : "%p") : ""}</strong>
                    <small>{outcomeHint}</small>
                  </div>}
                </div>
                <div className="decision-review__record-footer">
                  {recordDrafts[record.id] && <button type="button" className="btn primary" onClick={() => setPendingAction(() => async () => {
                    await updateDecisionRecord(record.id, recordDrafts[record.id]);
                    setRecordDrafts(current => { const next = { ...current }; delete next[record.id]; return next; });
                  })}>{locale === "en" ? "Save review changes" : "검토 내용 저장"}</button>}
                  <span>{record.reviewDate || "—"}</span>
                  <label>
                    <span className="sr-only">{t.learning} — {record.action}</span>
                    <input value={record.learning} onChange={(event) => updateRecord(record.id, "learning", event.target.value)} placeholder={t.learningPlaceholder} />
                  </label>
                  <button type="button" aria-label={`${record.action} — ${t.addCalendar}`} className="btn text" disabled={!record.reviewDate} onClick={() => exportCalendar(record)}>{t.calendarShort}</button>
                  <button type="button" aria-label={`${record.action} — ${t.remove}`} className="btn text decision-review__remove" onClick={() => removeDecisionRecord(record.id)}>{t.remove}</button>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </div>
      </ModalDialog>
    </section>
  );
}
