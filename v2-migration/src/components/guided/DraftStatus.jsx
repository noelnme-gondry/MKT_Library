"use client";
import { useEffect } from "react";
import { draftDays } from "@/lib/planDraft";
import m from "./PlanDraft.module.css";

export default function DraftStatus({ ctx }) {
  const { t, state, pending } = ctx;
  if (pending.sampleUpload) return null;
  if (state.dirtyPlan)
    return (
      <p role="alert" className={m.problem}>
        {state.draftIssue === "quota" ? t(
          "브라우저 저장 공간이 부족해요. 시행안을 복사해 두고 공간을 확보한 뒤 다시 입력해 주세요.",
          "Not enough browser storage space. Copy your plan, free up space and edit again.",
        ) : state.draftIssue === "blocked" ? t(
          "브라우저가 저장을 차단했어요. 시행안을 복사해 두고 사이트 저장 권한을 확인해 주세요.",
          "Browser storage is blocked. Copy your plan and check site permissions.",
        ) : t(
          "자동 저장에 실패했어요. 새로고침하기 전에 문구와 메모를 복사해 두세요.",
          "Autosave failed. Copy your work before leaving.",
        )}
      </p>
    );
  return (
    <small role="status" className={m.status}>
      {state.autoDraft ? t("임시 저장됨", "Draft saved") : t("입력하면 자동 저장", "Autosave on edit")}
      {t(
        " · 이 브라우저 " + draftDays + "일 · 시행안과 비교 요약만 보관해요.",
        " · " + draftDays + " days on this browser · Plan and summary only.",
      )}
    </small>
  );
}

export function usePlanWarning(unsaved) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = event => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
}
