"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ModalDialog from "@/components/ds/ModalDialog";
import { accountRequest, refreshAccount } from "@/lib/account/accountClient";
import { useAppStore } from "@/store/useDataStore";
import { hasPaidAccess } from "@/lib/subscription/entitlement";
import { starterSaveOffered } from "@/lib/subscription/starterSave";
import { trackLoginCompleted, trackLoginStarted } from "@/lib/account/loginTelemetry";

/**
 * 프로젝트 관문.
 *
 * 프로젝트는 로그인 뒤에 열린다. 첫 프로젝트는 **첫 리뷰를 저장할 때** 무료로
 * 만들어지고(계정당 1회, product-ssot §5.1.3), 그 다음 프로젝트·저장은 Pro다.
 * 이 관문은 아무것도 소진하지 않는다 — 소진은 기기 저장이 끝난 뒤 저장 창이 한다.
 * `starter`를 넘긴 진입(첫 리뷰를 쓰러 가는 길)만 첫 무료 저장으로 통과시킨다.
 * 빈 프로젝트 만들기·성과 알림처럼 저장 하나로 끝나지 않는 진입은 Pro만 통과한다.
 *
 * 로그인은 팝업이라 이 모달이 살아 있는 채로 끝난다(`gop-account-ready` 수신).
 */
const COPY = {
  ko: {
    title: "프로젝트는 로그인 후 이용합니다",
    body: "Google로 로그인하세요. 첫 리뷰를 저장하면 첫 프로젝트가 무료로 만들어지며(계정당 1회), 다음 CSV로 이어 보거나 기록을 추가하려면 그때 Pro가 필요합니다.",
    proBody: "Pro 이용권이 있는 계정으로 로그인하세요. 첫 리뷰 저장 1회는 분석 결과 화면의 저장에서 무료로 쓸 수 있습니다.",
    login: "Google로 로그인하고 시작",
    cancel: "취소",
    popupBlocked: "로그인 창을 열지 못했습니다. 팝업을 허용하고 다시 시도해 주세요.",
    failed: "로그인을 완료하지 못했습니다. 이 창에서 다시 시도해 주세요.",
    restricted: "계정 기능은 현재 초대된 계정만 이용할 수 있습니다. 분석은 로그인 없이 계속 이용할 수 있습니다.",
    unavailable: "지금은 계정 로그인을 이용할 수 없습니다. 분석은 로그인 없이 계속 이용할 수 있습니다.",
    proNeeded: "이어서 쓰려면 Pro 이용권이 필요합니다",
    proNeededUsed: "이 계정은 첫 무료 저장을 사용했습니다. 새 프로젝트를 만들거나 이어 쓰려면 Pro 이용권이 필요합니다. 기존 기록은 계속 읽고 내보낼 수 있습니다.",
    proNeededStarter: "이 기능은 Pro 전용입니다. 첫 리뷰 저장 1회는 분석 결과 화면의 저장에서 무료로 쓸 수 있습니다.",
    viewPro: "Pro 이용권 보기",
    starting: "준비하고 있습니다…",
  },
  en: {
    title: "Sign in to use projects",
    body: "Sign in with Google. Saving your first review creates your first project for free (once per account); adding the next CSV or more records later requires Pro.",
    proBody: "Sign in with an account that has Pro. Your one free first save is available from the save button on an analysis result.",
    login: "Sign in with Google and start",
    cancel: "Cancel",
    popupBlocked: "The sign-in window did not open. Allow popups and try again.",
    failed: "Sign-in did not complete. Retry from this window.",
    restricted: "Account features are limited to invited accounts right now. Analysis stays available without signing in.",
    unavailable: "Account sign-in is unavailable right now. Analysis stays available without signing in.",
    proNeeded: "Continuing requires Pro",
    proNeededUsed: "This account has used its first free save. Creating or continuing projects requires Pro. Existing records remain readable and exportable.",
    proNeededStarter: "This is a Pro feature. Your one free first save is available from the save button on an analysis result.",
    viewPro: "View Pro plans",
    starting: "Getting things ready…",
  },
};

export default function ProjectCreateGate({ locale = "ko", open, onClose, onReady, starter = false }) {
  const t = COPY[locale === "en" ? "en" : "ko"];
  const en = locale === "en";
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  // null = 아직 판정 전, "used" = 첫 무료 저장 사용함, "starter_only" = 쓸 수 있지만 이 진입은 Pro 전용.
  const [blocked, setBlocked] = useState(null);
  // onReady는 호출부가 매 렌더 새로 만들 수 있으므로 effect 의존성에서 뺀다.
  const onReadyRef = useRef(onReady);
  useEffect(() => { onReadyRef.current = onReady; }, [onReady]);

  // 로그인 성공 → 권한 판정 → 호출부에 통과를 알린다. 끊기면 로그인만 하고
  // 아무 일도 안 일어난 화면이 되므로 한 흐름으로 둔다.
  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    let admitting = false;
    let admitted = false;
    const admit = async (known) => {
      if (!active || admitting || admitted) return;
      admitting = true;
      setBusy(true);
      setMessage("");
      try {
        const session = known || await refreshAccount();
        if (!active || !session?.account) return;
        const paid = hasPaidAccess(session.entitlement) || hasPaidAccess(useAppStore.getState().entitlement);
        const firstSave = starterSaveOffered(session, useAppStore.getState().projects);
        if (!paid && !(starter && firstSave)) { setBlocked(firstSave ? "starter_only" : "used"); return; }
        admitted = true;
        onReadyRef.current?.({ ...session, starter: !paid });
      } catch (error) {
        if (!active) return;
        setMessage(error?.message === "ACCOUNT_RESTRICTED" ? t.restricted : error?.message === "LOGIN_REQUIRED" ? "" : t.unavailable);
      } finally { admitting = false; if (active) setBusy(false); }
    };
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "gop-account-ready") { trackLoginCompleted(event, { locale, source: "project_create" }); admit(); }
      if (event.data?.type === "gop-account-failed") setMessage(event.data.code === "ACCOUNT_RESTRICTED" ? t.restricted : t.failed);
    };
    window.addEventListener("message", onMessage);
    // 이미 로그인된 채로 열렸으면 바로 판정한다 — 로그인 버튼을 또 누르게 하지 않는다.
    refreshAccount().then((session) => { if (active && session?.account) admit(session); }).catch(() => {});
    return () => { active = false; window.removeEventListener("message", onMessage); };
  }, [open, locale, starter, t.restricted, t.failed, t.unavailable]);

  if (!open) return null;
  return (
    // `overlayClassName`이 없으면 Radix 오버레이에 클래스가 안 붙어 위치·배경·z-index가
    // 통째로 없어진다 — 모달이 body 끝에 그냥 쌓여 화면에서는 "아무 일도 안 일어난" 것으로
    // 보인다. jsdom은 레이아웃을 재지 않아 스모크가 이걸 통과시킨다(§7).
    <ModalDialog open onClose={() => { if (!busy) onClose?.(); }} ariaLabelledBy="project-gate-title" overlayClassName="review-save-overlay" panelClassName="project-gate" closeOnBackdrop={!busy} closeOnEscape={!busy}>
      <h2 id="project-gate-title">{blocked ? t.proNeeded : t.title}</h2>
      <p>{blocked === "used" ? t.proNeededUsed : blocked ? t.proNeededStarter : starter ? t.body : t.proBody}</p>
      {message && <p role="status">{message}</p>}
      {busy && <p role="status">{t.starting}</p>}
      <div className="project-gate__actions">
        {blocked
          ? <Link className="btn primary" href={en ? "/en/subscription" : "/subscription"}>{t.viewPro}</Link>
          : <button type="button" className="btn primary" disabled={busy} onClick={() => {
            const popup = window.open("about:blank", "gop-account-login", "popup,width=520,height=700");
            if (!popup) { setMessage(t.popupBlocked); return; }
            setBusy(true);
            accountRequest("login", { method: "POST" })
              .then((result) => { popup.location.replace(result.url); trackLoginStarted("google", { locale, source: "project_create" }); })
              .catch(() => { popup.close(); setMessage(t.unavailable); })
              .finally(() => setBusy(false));
          }}>{t.login}</button>}
        <button type="button" className="btn" disabled={busy} onClick={() => onClose?.()}>{t.cancel}</button>
      </div>
    </ModalDialog>
  );
}
