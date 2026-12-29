"use client";
import { useEffect, useId } from "react";
import { useAppStore } from "@/store/useDataStore";
import { hasReportDraft } from "@/lib/reports/draftBlocks";

const drafts = new Map();
export function hasReviewDraft(projectId) {
  return [...drafts.values()].some(id => id === projectId);
}
export function confirmProjectExit(state) {
  if (typeof window === "undefined") return true;
  const data = state.csvData;
  const unsavedFile = data.raw?.length && data.importSource !== "demo"
    && (!data.workspaceSource?.blob || data.workspacePersistedSource !== data.workspaceSource.blob);
  const report = hasReportDraft(state.reportDraft);
  if (!hasReviewDraft(state.activeProjectId) && !unsavedFile && !report) return true;
  const en = window.location.pathname.startsWith("/en/");
  if (report) return window.confirm(en
    ? "Switch projects? The weekly report draft, including notes, will be cleared. Unsaved reviews and the current analysis will close."
    : "프로젝트를 바꾸면 주간 보고서 초안과 메모가 사라지고, 저장하지 않은 리뷰와 현재 분석이 닫힙니다. 전환할까요?");
  return window.confirm(en
    ? "Switch projects? Unsaved review input and the current analysis will close. Saved records remain available."
    : "프로젝트를 바꿀까요? 저장하지 않은 리뷰 입력과 현재 분석 화면이 닫힙니다. 저장한 기록은 남습니다.");
}

function useUnloadWarning(dirty) {
  useEffect(() => {
    if (!dirty) return;
    // A review and a report can both be open. Each owns its own listener.
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

// The report survives client-side navigation. Guard the document, without
// marking individual decision editors dirty or persisting any draft content.
export function useReportDraftGuard() {
  const dirty = useAppStore(state => hasReportDraft(state.reportDraft));
  useUnloadWarning(dirty);
}

export function useReviewDraftGuard(dirty) {
  const id = useId();
  const projectId = useAppStore(state => state.activeProjectId);
  useUnloadWarning(dirty);
  useEffect(() => {
    if (!dirty) return undefined;
    drafts.set(id, projectId);
    return () => { drafts.delete(id); };
  }, [dirty, id, projectId]);
}

export function confirmReviewExit(projectId, locale = "ko") {
  return !hasReviewDraft(projectId) || window.confirm(locale === "en"
    ? "Leave this decision? Unsaved review input will be lost."
    : "다른 검토로 이동할까요? 저장하지 않은 리뷰 입력이 사라집니다.");
}
