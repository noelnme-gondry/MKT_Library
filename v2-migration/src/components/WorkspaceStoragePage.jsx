"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { findMeta, useAppStore } from "@/store/useDataStore";
import { TOOL_GROUP } from "@/lib/toolGroups";
import { hasEnVersion, idToPath } from "@/lib/routeMap";
import { workspaceResumeRouteId } from "@/lib/workspaceResume";
import { trackProductEvent } from "@/lib/analytics";
import DecisionStorageConsentNotice from "@/components/DecisionStorageConsentNotice";

const COPY = {
  ko: {
    title: "이 기기에 저장된 것",
    intro: "이 브라우저에 보관을 마친 파일과 기록을 확인할 수 있어요. 원본 파일은 서버로 보내지 않습니다.",
    enabled: "이 기기에 저장하기",
    enabledHint: "설정이 켜져 있어도 목록에 없는 파일은 다음 접속 때 다시 올려야 합니다. 저장본은 마지막 사용 후 90일까지 보관하며 끄면 삭제됩니다.",
    disabledHint: "저장이 꺼져 있습니다. 현재 세션의 분석은 계속 쓸 수 있지만, 새로고침 뒤에는 남지 않습니다.",
    empty: "저장된 업로드 파일이 없습니다.",
    remove: "지우기",
    removeAll: "전부 지우기",
    resume: "이어 분석하기",
    resuming: "불러오는 중…",
    removeOneConfirm: "이 그룹의 저장 파일을 지울까요? 현재 화면의 데이터도 함께 비워집니다.",
    removeAllConfirm: "모든 프로젝트의 저장 파일·결정·집계·보고서·로고를 지울까요? 현재 화면의 데이터도 함께 비워집니다. 필요한 프로젝트는 먼저 백업해 주세요.",
    rows: (count) => `${count.toLocaleString()}행`,
    lastUsed: "마지막 사용",
    remaining: (days) => `남은 기간 ${days}일`,
    expired: (count) => `90일 넘게 안 쓴 데이터 ${count}건을 삭제했습니다.`,
    remapped: (count) => `저장된 데이터 ${count}건은 저장 당시와 컬럼 인식 규칙이 달라져, 파일은 그대로 두고 매핑만 현재 규칙으로 다시 설정했습니다. 분석 전에 매핑을 확인해 주세요.`,
    unreadable: (count) => `저장된 데이터 ${count}건을 열지 못했습니다. 파일이 손상됐거나 이 버전이 읽을 수 없는 형식입니다. 해당 항목을 지우고 다시 올려주세요.`,
    unavailable: "이 브라우저에서는 저장할 수 없습니다. 현재 분석은 계속 사용할 수 있습니다.",
    quota: "기기 공간이 부족해 저장하지 못했습니다. 불필요한 데이터를 지운 뒤 다시 시도하세요.",
    privacy: "저장 방식과 삭제 범위는 개인정보 처리방침에서 확인할 수 있습니다.",
  },
  en: {
    title: "Stored on this device",
    intro: "Review files and records saved in this browser. Source files are not sent to a server.",
    enabled: "Store on this device",
    enabledHint: "Even with storage on, files missing from the list need to be uploaded again next time. Saved copies stay for up to 90 days after last use. Turning storage off removes them.",
    disabledHint: "Storage is off. You can keep working in this session, but it will not remain after a refresh.",
    empty: "There are no saved upload files.",
    remove: "Remove",
    removeAll: "Remove all",
    resume: "Continue analysis",
    resuming: "Restoring…",
    removeOneConfirm: "Remove this saved dataset? The data currently open for this group will also be cleared.",
    removeAllConfirm: "Delete stored files, decisions, aggregates, reports and logos for all projects? The current data will also be cleared. Export any needed project backups first.",
    rows: (count) => `${count.toLocaleString()} rows`,
    lastUsed: "Last used",
    remaining: (days) => `${days} days left`,
    expired: (count) => `We removed ${count} dataset${count === 1 ? "" : "s"} unused for over 90 days.`,
    remapped: (count) => `${count} stored dataset${count === 1 ? "" : "s"} were saved under older column-recognition rules, so the file was kept and only the mapping was re-detected with the current rules. Check the mapping before analyzing.`,
    unreadable: (count) => `${count} stored dataset${count === 1 ? "" : "s"} could not be opened — the file is damaged or in a format this version cannot read. Remove those entries and upload again.`,
    unavailable: "Storage is unavailable in this browser. Analysis still works.",
    quota: "Your device is out of space, so we could not save this file. Remove old data and try again.",
    privacy: "Read the Privacy Policy for storage and deletion details.",
  },
};

function groupLabel(group, locale) {
  const routeId = Object.keys(TOOL_GROUP).find((id) => TOOL_GROUP[id] === group);
  const meta = routeId ? findMeta(routeId) : null;
  return locale === "en" ? meta?.titleEn || meta?.title || group : meta?.title || group;
}

function formatBytes(bytes, locale) {
  const value = Number(bytes) || 0;
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))}KB`;
  return `${(value / (1024 * 1024)).toLocaleString(locale === "en" ? "en-US" : "ko-KR", { maximumFractionDigits: 1 })}MB`;
}

function formatDate(value, locale) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ko-KR", { year: "numeric", month: "short", day: "numeric" }).format(new Date(value));
}

export default function WorkspaceStoragePage({ locale = "ko" }) {
  const T = COPY[locale] || COPY.ko;
  const router = useRouter();
  const [openingGroup, setOpeningGroup] = useState(null);
  const enabled = useAppStore((state) => state.decisionPersistenceEnabled);
  const datasets = useAppStore((state) => state.workspaceDatasetSummaries);
  const expiredCount = useAppStore((state) => state.workspaceExpiredCount);
  const unreadableGroups = useAppStore((state) => state.workspaceUnreadableGroups);
  const remappedGroups = useAppStore((state) => state.workspaceRemappedGroups);
  const error = useAppStore((state) => state.workspaceStorageError);
  const refresh = useAppStore((state) => state.refreshWorkspaceDatasets);
  const restore = useAppStore((state) => state.restoreWorkspaceDatasets);
  const remove = useAppStore((state) => state.removeWorkspaceDataset);
  const clear = useAppStore((state) => state.clearWorkspaceDatasets);
  const setEnabled = useAppStore((state) => state.setDecisionPersistenceEnabled);

  useEffect(() => { refresh(); }, [refresh]);

  const removeOne = async (group) => {
    if (window.confirm(T.removeOneConfirm)) await remove(group);
  };
  const removeAll = async () => {
    if (window.confirm(T.removeAllConfirm)) await clear();
  };
  const resumeDataset = async (dataset) => {
    const routeId = workspaceResumeRouteId(dataset.group);
    if (!routeId || openingGroup) return;
    setOpeningGroup(dataset.group);
    trackProductEvent("workspace_resume_clicked", { source: "workspace_storage", placement: "storage_list", state: "available", locale });
    await restore();
    const didRestoreGroup = Boolean(useAppStore.getState().csvGroups[dataset.group]?.raw?.length);
    if (!didRestoreGroup) {
      trackProductEvent("workspace_restore_completed", { source: "workspace_storage", placement: "storage_list", state: "failed", locale });
      setOpeningGroup(null);
      return;
    }
    trackProductEvent("workspace_restore_completed", { source: "workspace_storage", placement: "storage_list", state: "success", locale });
    const path = idToPath(routeId);
    router.push(locale === "en" && hasEnVersion(routeId) ? `/en${path}` : path);
  };
  const errorCopy = error === "WORKSPACE_STORAGE_QUOTA" ? T.quota : error ? T.unavailable : null;

  return <div className="workspace-storage-page">
    <header className="workspace-storage-page__header">
      <h1>{T.title}</h1>
      <p>{T.intro}</p>
      <p>{locale === "en" ? "Save with Pro or an eligible first free save. Existing records remain readable and exportable after Pro expires." : "Pro 또는 첫 무료 저장 대상일 때 보관할 수 있습니다. Pro 만료 후에도 기존 기록은 읽고 내보낼 수 있습니다."}</p>
      <p>{locale === "en" ? "Turning storage on does not use your free save or start a purchase." : "저장을 켜도 첫 무료 저장이 쓰이거나 결제가 시작되지는 않습니다."}</p>
    </header>
    {expiredCount > 0 && <p className="workspace-storage-page__notice" role="status">{T.expired(expiredCount)}</p>}
    {unreadableGroups.length > 0 && <p className="workspace-storage-page__notice" role="status">{T.unreadable(unreadableGroups.length)}</p>}
    {remappedGroups.length > 0 && <p className="workspace-storage-page__notice" role="status">{T.remapped(remappedGroups.length)}</p>}
    {errorCopy && <p className="workspace-storage-page__error" role="alert">{errorCopy}</p>}
    <DecisionStorageConsentNotice locale={locale} source="storage_page_reconsent" />
    <section className="workspace-storage-page__toggle" aria-label={T.enabled}>
      <div><strong>{T.enabled}</strong><p>{enabled ? T.enabledHint : T.disabledHint}</p></div>
      <label>
        <input type="checkbox" aria-label={T.enabled} checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <span aria-hidden="true" />
      </label>
    </section>
    <section className="workspace-storage-page__list" aria-label={T.title}>
      {datasets.length === 0 ? <p className="workspace-storage-page__empty">{T.empty}</p> : datasets.map((dataset) => <article key={dataset.group} className="workspace-storage-page__dataset">
        <div>
          <strong>{groupLabel(dataset.group, locale)}</strong>
          <span>{dataset.fileName}</span>
          <small>{T.rows(dataset.rowCount)} · {formatBytes(dataset.byteSize, locale)} · {T.lastUsed} {formatDate(dataset.lastUsedAt, locale)} · {T.remaining(dataset.remainingDays)}</small>
        </div>
        <span className="workspace-storage-page__dataset-actions">
          {workspaceResumeRouteId(dataset.group) && <button type="button" className="btn" disabled={Boolean(openingGroup)} onClick={() => resumeDataset(dataset)}>{openingGroup === dataset.group ? T.resuming : T.resume}</button>}
          <button type="button" className="btn ghost" disabled={Boolean(openingGroup)} onClick={() => removeOne(dataset.group)}>{T.remove}</button>
        </span>
      </article>)}
    </section>
    {datasets.length > 0 && <button type="button" className="btn ghost workspace-storage-page__clear" onClick={removeAll}>{T.removeAll}</button>}
    <div className="workspace-storage-page__privacy">
      <p>{T.privacy}</p>
      <nav aria-label={locale === "en" ? "Storage policies" : "저장 관련 안내"}>
        <Link href={locale === "en" ? "/en/subscription" : "/subscription"}>{locale === "en" ? "Storage limits and subscription guide" : "저장 한도·구독 안내"}</Link>
        <Link href={locale === "en" ? "/en/privacy" : "/privacy"}>{locale === "en" ? "Privacy Policy" : "개인정보 처리방침"}</Link>
      </nav>
    </div>
  </div>;
}
