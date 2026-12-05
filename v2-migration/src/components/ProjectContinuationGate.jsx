"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import ModalDialog from "@/components/ds/ModalDialog";
import { useAppStore } from "@/store/useDataStore";
import { trackProductEvent } from "@/lib/analytics";
import { SUBSCRIPTION } from "@/lib/subscription/entitlement";

/**
 * 첫 무료 저장 뒤 "그 다음 행동"의 관문(product-ssot §5.1.3, 2026-12-04).
 *
 * 저장된 프로젝트가 열린 채 Pro 없이 새 CSV가 들어올 때만 뜬다(`admitProjectImport`).
 * 분석은 무료라는 약속을 지키려고 막지 않고 길을 둘로 나눈다 — Pro로 프로젝트에
 * 이어 보기, 또는 프로젝트와 떼어 낸 채 같은 파일을 분석하기. 떼어 내도 기록은
 * 지우지 않으며 그 사실을 화면이 말한다.
 */
export default function ProjectContinuationGate({ locale = "ko" }) {
  const en = locale === "en";
  const gate = useAppStore(state => state.continuationGate);
  const projectName = useAppStore(state => state.projects.find(project => project.id === state.activeProjectId)?.name || "");
  const shown = useRef(null);
  useEffect(() => {
    if (!gate || shown.current === gate) return;
    shown.current = gate;
    trackProductEvent("project_continuation_gate_viewed", { locale });
  }, [gate, locale]);
  if (!gate) return null;
  const choose = choice => {
    trackProductEvent("project_continuation_gate_choice", { locale, state: choice });
    useAppStore.getState().resolveContinuationGate(choice);
  };
  return <ModalDialog open onClose={() => choose("cancel")} ariaLabelledBy="continuation-gate-title" overlayClassName="review-save-overlay" panelClassName="project-gate">
    <h2 id="continuation-gate-title">{en ? "Continuing this project requires Pro" : "이 프로젝트에 이어 보려면 Pro가 필요합니다"}</h2>
    <p>{en
      ? `Your first free save created ${projectName ? `the project “${projectName}”` : "this project"}. Adding the next file to compare against its saved decisions and periods is a Pro feature.`
      : `첫 무료 저장으로 ${projectName ? `‘${projectName}’ 프로젝트` : "이 프로젝트"}를 만들었습니다. 다음 파일을 넣어 저장한 결정·기간과 이어 비교하는 것은 Pro 기능입니다.`}</p>
    <p>{en
      ? `Pro is KRW ${SUBSCRIPTION.monthlyKrw.toLocaleString("en-US")} for one month, with no automatic renewal. Or analyze this file on its own for free; the project and its records stay as they are.`
      : `Pro는 1개월 ${SUBSCRIPTION.monthlyKrw.toLocaleString("ko-KR")}원이며 자동 갱신되지 않습니다. 이 파일만 따로 분석하는 것은 무료이고, 프로젝트와 기록은 그대로 남습니다.`}</p>
    <div className="project-gate__actions project-gate__actions--stack">
      <Link className="btn primary" href={en ? "/en/subscription#purchase" : "/subscription#purchase"} onClick={() => choose("pro")}>{en ? "View Pro plans" : "Pro 이용권 보기"}</Link>
      <button type="button" className="btn" onClick={() => choose("unlinked")}>{en ? "Analyze without this project" : "프로젝트와 연결하지 않고 분석만 하기"}</button>
      <button type="button" className="btn ghost" onClick={() => choose("cancel")}>{en ? "Cancel" : "취소"}</button>
    </div>
  </ModalDialog>;
}
