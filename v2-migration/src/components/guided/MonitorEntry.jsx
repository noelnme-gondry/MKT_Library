"use client";
import { useMemo, useSyncExternalStore } from "react";
import { Activity, ChevronRight } from "lucide-react";
import { validRules, scan, defaults, minResults, mismatch, watchWindow } from "@/lib/spendMonitor";
import { isIsoDate } from "@/lib/budgetPlanner/plannerStats";
import { canResumeMonitorWeek, isGoogleReport, monitorVisit } from "@/lib/monitorExploration";
import { percent } from "./context";
import { useLab, useJourney } from "./labState";
import { shelfVisitKey } from "./useShelfVisit";
import s from "./Learning.module.css";
import d from "./Monitor.module.css";

export const watchKey = "gop:spend-monitor:1";
export const subscribeWatch = (fn) => {
  const changed = (event) => {
    if (event.key == null || event.key === watchKey) fn();
  };
  window.addEventListener("storage", changed);
  window.addEventListener(watchKey, fn);
  return () => {
    window.removeEventListener("storage", changed);
    window.removeEventListener(watchKey, fn);
  };
};
const stored = () => {
  try {
    return localStorage.getItem(watchKey);
  } catch {
    return null;
  }
};
export function useWatch() {
  const json = useSyncExternalStore(subscribeWatch, stored, () => null);
  try {
    const value = JSON.parse(json);
    if (
      value?.scope &&
      validRules(value.rules) &&
      isIsoDate(value.date) &&
      Array.isArray(value.items) &&
      value.items.every((i) => typeof i?.id === "string" && typeof i.name === "string")
    )
      return value;
  } catch {}
  return null;
}

export function exportHint(date,lag,t) {
  const {start,through}=watchWindow(date,lag);
  const range=start+" – "+through;
  return t("일별 자료 최소 14일 · "+range+" · "+(lag?"끝 "+lag+"일 제외":"전부 포함"),
    "Minimum 14 days · daily export · "+range+" · "+(lag?"skip the last "+lag+(lag===1?" day":" days"):"include all days"));
}

const alertTitle = (t) => t("지출 이상 감지", "Spend alert");
const checkTitle = (t) => t("광고비 점검", "Spend check");
const exampleTitle = (t) => alertTitle(t) + t(" 예시", " example");
const normalize = (text) => text.toLowerCase().replace(/\s+/g, "");
const monitorTerms = [
  ...[alertTitle, checkTitle, exampleTitle].flatMap((title) => [title((ko) => ko), title((_, en) => en)]),
  "경보", "알람", "알림", "광고비 이상", "결과당 비용", "메타", "CPRR", "Meta Ads", "cost per result",
].map(normalize);
export function matchesMonitor(query, filter) {
  const term = normalize(query);
  return ["", "performance", "budget"].includes(filter) && monitorTerms.some((word) => word.includes(term));
}

export const googleMonitorNotice = t => t(
  "Google Ads 리포트가 열려 있어요. 지출 이상 감지는 메타 광고만 지원해요.",
  "Your Google Ads report is open. Spend alerts support Meta ads only.",
);

export function MonitorEntry({ home = false, wide = false, view = null, compact = false, shelf = false }) {
  const { t, desk, show, state, path, locale } = useLab();
  const track = useJourney();
  const saved = useWatch();
  const visit = monitorVisit(state.pending);
  const quick = useMemo(() => (view && desk && !visit ? scan(view, defaults, { quick: true }) : null), [view, desk, visit]);
  if (!desk) return null;
  const resume = compact && canResumeMonitorWeek(state, path, locale);
  const demo = !resume && home && !saved && !state.pending;
  function enter(sample, button) {
    track("monitor_opened", sample ? "walkthrough" : resume || saved ? "return" : "scan", sample || resume ? "demo" : undefined);
    const day = resume ? "later" : sample ? "first" : state.pending?.monitorDay || null;
    show({
      screen: "monitor",
      watchDemo: day,
      watchResume: resume,
      watchBase: day === "later" ? state.watchBase : null,
      watchSelection: day === "later" ? state.watchSelection : null,
      origin: path === "/" ? state.origin : path,
      ...(shelf && path === "/start" ? { shelfOrigin: shelfVisitKey() } : {}),
    }, button);
  }
  const open = () => enter(demo);
  if (shelf) {
    const google = isGoogleReport(state.pending);
    return (
      <section data-monitor-index="" className={d.shelf} aria-label={alertTitle(t)}>
        <h2><Activity size={18} aria-hidden="true" />{alertTitle(t)} · Meta</h2>
        {process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"?<span>{t("일별 CSV · 14일 이상 · 결과당 비용","Daily CSV · 14+ days · cost per result")}</span>:<p>{t(
          "구매 등 한 가지 결과로 메타 일별 CSV를 14일 이상 준비하세요. 결과당 비용은 지출 ÷ 결과 건수예요.",
          "Use at least 14 days of daily Meta data for one outcome, such as purchases. Cost per result is spend divided by results.",
        )}</p>}
        <small>{t(
          "기본 경보 조건은 최근 3일 모두 같은 요일 기준보다 " + defaults.threshold + "% 이상 높고, 최근·기준 구간 각각 " + minResults + "건 이상이에요.",
          "Default alert requires all 3 days at least " + defaults.threshold + "% above their weekday benchmarks and " + minResults + "+ results in each period.",
        )}</small>
        {saved && <small>{saved.date + t(" 기준 저장됨 · ", " saved · ") + exportHint(saved.date, saved.rules.lag, t)}</small>}
        {google && <small>{googleMonitorNotice(t)}</small>}
        <div className={d.wrap}>
          <button className={s.primary} data-shelf-entry="monitor" onClick={open}>
            {saved ? t("저장한 점검 이어가기", "Resume saved review")
              : state.pending && !google ? t("열어둔 파일로 점검", "Check open report")
              : t("메타 CSV로 시작", "Start with a Meta CSV")}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
          {!state.pending && !saved && <button className={s.link} data-shelf-entry="monitor-demo" onClick={() => enter(true)}>{exampleTitle(t)}</button>}
        </div>
      </section>
    );
  }
  if (view) {
    const compare =
      saved && !state.pending?.sampleUpload && view.source?.accountKind === "upload" &&
      quick && !mismatch(saved, quick) && quick.date > saved.date;
    const alert = quick?.alerts[0];
    if (!compare && (!alert || (saved && !state.pending?.sampleUpload))) return null;
    return (
      <button className={d.discover} onClick={open}>
        <Activity size={18} />
        <span>
          {compare
            ? t("지난번 점검 기준으로 다시 비교할 수 있어요", "Compare to your last saved review")
            : t(
                (alert.name || "전체") +
                  " · 최근 3일 단가 " +
                  percent(alert.delta) +
                  " · 매일 같은 요일 기준보다 " +
                  defaults.threshold +
                  "% 이상 비쌌어요",
                (alert.name || "All rows") +
                  " · 3-day cost " +
                  percent(alert.delta) +
                  " · at least " +
                  defaults.threshold +
                  "% above each weekday reference",
              )}
        </span>
        <b>{compare ? t("결과 확인", "Review") : t("예산까지 점검", "Check budget")}</b>
        <ChevronRight size={16} />
      </button>
    );
  }
  if (compact) return <button type="button" data-placement="guided-spend" onClick={event=>enter(demo,event.currentTarget)}>
    <Activity size={16} />
    {demo ? exampleTitle(t) : alertTitle(t)}
    {resume && t(" · 7일 뒤 결과", " · 7-day results")}
  </button>;
  return (
    <button className={home ? d.entry : undefined} onClick={open}>
      <Activity size={wide || home ? 20 : 16} />
      <span>
        {demo ? t("평균이 가린 광고 찾기", "Find hidden spikes") : checkTitle(t)}
        {home && (
          <small>
            {saved
              ? saved.date + t(" 기준 저장됨 · ", " saved · ") + exportHint(saved.date,saved.rules.lag,t)
              : state.pending
                ? t("열어둔 파일로 계속", "Continue with your file")
                : t("8주 예시 · 예산과 일주일 뒤 결과", "8 weeks · Budget and follow-up")}
          </small>
        )}
        {wide && (
          <small>{t("3일 연속 비싸진 광고와 조정할 예산 확인", "Check persistent spikes and spending limits")}</small>
        )}
      </span>
      {(wide || home) && <ChevronRight size={16} />}
    </button>
  );
}
