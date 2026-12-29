"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Download, Activity, MessagesSquare } from "lucide-react";
import { monitorCase, monitorCsv } from "@/lib/monitorCase";
import { firstRead } from "@/lib/metaFirst";
import { inspectMeta } from "@/lib/metaReport";
import { addDays } from "@/lib/budgetPlanner/plannerStats";
import { defaults, scan, freeze, followUp, mismatch, validRules, canTrack, minResults, spendVerdict } from "@/lib/spendMonitor";
import { focusNotice, jump, useLab } from "./labState";
import { useJourney, useReportEvent } from "./LibraryPlus";
import { useWatch, watchKey, exportHint, googleMonitorNotice } from "./MonitorEntry";
import { MonitorData, monitorIssue, scopeLabel, whyBlocked } from "./MonitorData";
import { WatchList, Verification, Plan, Follow, holdReason, RuleAmount } from "./MonitorPanels";
import { percent, money, unitMoney } from "./context";
import { monitorVisit, prepareMonitorDrill, monitorAmount, isGoogleReport, monitorGoogleOrigin, rememberMonitorOrigin, monitorSource } from "@/lib/monitorExploration";
import s from "./Learning.module.css";
import d from "./Monitor.module.css";

// A date reversal blocks follow-up and linked updates, but does not change
// the meaning of a threshold, cap or target on a manually opened file.
const changedScope = reason => !!reason && reason !== "older";

function RuleNotice({ change, report, t, fmt }) {
  if (!change) return null;
  const {rules, date} = report;
  const reason = change === "older" ? t("이전 기간을 열어 현재 설정을 유지했어요.", "Earlier report opened with the current settings.")
    : change === "saved" ? t("이 계정에 저장한 설정을 적용했어요.", "Applied the saved settings for this account.")
    : t(scopeLabel(change,t)+" 변경으로 기본 설정을 적용했어요.",
      "Applied default settings after a change in "+scopeLabel(change,t)+".");
  return <small id="watch-rules-change" role="status">
    {reason} {date}{t("까지"," cutoff")} · {rules.target
      ? t("목표 단가 ","Target ")+fmt(Number(rules.target))
      : t("같은 요일 기준","Weekday benchmark")} +{rules.threshold}%
    {rules.lag > 0 && t(" · 끝 "+rules.lag+"일 제외"," · Last "+rules.lag+(rules.lag===1?" day":" days")+" excluded")}
  </small>;
}

function Rules({ t, rules, setRule, reset, amount, revision }) {
  return (
    <div className={d.criteria}>
      <label>
        {t("기준보다", "Alert above")}{" "}
        <select value={rules.threshold} onChange={(e) => setRule("threshold", +e.target.value)}>
          {[10, 15, 20, 30, 50].map((v) => (
            <option key={v} value={v}>
              +{v}%
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("집계 지연", "Reporting lag")}{" "}
        <select value={rules.lag} onChange={(e) => setRule("lag", +e.target.value)}>
          {[0, 1, 2, 3].map((v) => (
            <option key={v} value={v}>
              {v ? t("끝 " + v + "일 제외", "Skip last " + v + "d") : t("전부 포함", "All days")}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("목표 단가", "Target cost")}{" "}
        <RuleAmount key={revision} field="target" value={rules.target} amount={amount} setRule={setRule}
          placeholder={t("같은 요일 기준", "Weekday avg.")} />
      </label>
      <button className={s.link} onClick={reset}>
        <RotateCcw size={14} />
        {t("초기화", "Reset")}
      </button>
    </div>
  );
}
export default function MonitorDesk() {
  const { state, t, show, update } = useLab(),
    track = useJourney();
  const { watchDemo, watchBase } = state;
  const saved = useWatch();
  const later = watchDemo === "later";
  const example = useMemo(() => (watchDemo ? monitorCase(later, t) : null), [watchDemo, later, t]);
  const drill = monitorVisit(state.pending);
  const visit = !watchDemo || drill?.pending.monitorDay === watchDemo ? drill : null;
  const p = example || visit?.pending || state.pending;
  const google = isGoogleReport(p);
  const googleOrigin = monitorGoogleOrigin(state.pending);
  const source = useMemo(() => (p && !google ? inspectMeta(p.parsed, p, t) : null), [p, google, t]);
  const view = useMemo(() => firstRead(source), [source]);
  const origin = monitorSource(p, source);
  const demo = origin === "demo";
  const previewOnly = !!source && origin === "unverified";
  const previous = watchDemo ? watchBase : demo || previewOnly ? null : saved;
  const [rules, setRules] = useState(() => {
    if (visit) return visit.rules;
    if (watchDemo) return watchBase?.rules || { ...defaults, cap: "1800000" };
    if (previous && view && changedScope(mismatch(previous, scan(view, previous.rules, { quick: true })))) return defaults;
    return previous?.rules || defaults;
  });
  const [chosen, choose] = useState(visit?.chosen || "");
  const [actions, mark] = useState(visit?.actions || {});
  const [message, notify] = useState("");
  const [ruleChange, setRuleChange] = useState("");
  const [revision, setRevision] = useState(0);
  // Only switching exercises should tear down an active file watcher.
  // An upload updates the existing picker in place, keeping keyboard focus.
  const [pickerSession, setPickerSession] = useState(0);
  function replaceRules(next) {
    setRuleChange("");
    // Reset native edit buffers too, even when their exposed values are "".
    setRules(next);
    setRevision(n => n + 1);
    notify("");
  }
  const currency = source?.currency || previous?.scope.currency;
  const amount = monitorAmount(currency,rules.target,t);
  const valid = amount.valid && validRules({ ...rules, cap: "" });
  const capAmount = monitorAmount(currency,rules.cap,t);
  const { target, threshold, lag } = rules;
  const base = useMemo(
    () => valid ? scan(view, { target, threshold, lag, cap: "" }) : null,
    [view, valid, target, threshold, lag],
  );
  const report = base ? { ...base, rules } : null;
  // CSV identity checks remain available while editing. Never use these for a verdict.
  const fileRules = { target: valid ? target : "", threshold, lag, cap: "" };
  const fileReport = report || (!valid ? scan(view, fileRules, {quick:true}) : null);
  const ready = !!report && valid && capAmount.valid;
  const feedback = previous && ready ? followUp(previous, report) : null;
  const conflict = previous && fileReport ? mismatch(previous, fileReport) : "";
  const fmt = (v, digits) => money(v, source?.currency, digits);
  const unitFmt = v => unitMoney(v, source?.currency);
  const setRule = (field, value) => {
    setRuleChange("");
    setRules((r) => r[field] === value ? r : { ...r, [field]: value });
    notify("");
  };
  const verdict = report && valid ? spendVerdict(report) : null;
  useReportEvent(p?.parsed, "monitor_reviewed", verdict?.state, origin);
  useEffect(() => {
    if (!state.watchResume || !later || !watchBase) return;
    const frame = jump("#watch-follow");
    return () => cancelAnimationFrame(frame);
  }, [state.watchResume, later, watchBase]);

  function baselineWeek(restore) {
    setPickerSession(n => n + 1);
    const snapshot = restore ? watchBase : null;
    // A restart must not rehydrate a drill's prior actions on the next visit.
    // Leave any underlying user report or Google return destination intact.
    const clearDrill = state.pending?.sampleUpload && state.pending.monitorDay &&
      (!restore || state.pending.monitorDay !== "first");
    update({
      watchDemo: "first", watchResume: false, watchBase: null, watchSelection: null,
      ...(clearDrill ? {pending: googleOrigin || null} : {}),
    });
    replaceRules(snapshot?.rules || { ...defaults, cap: "1800000" });
    choose(snapshot ? state.watchSelection || "" : "");
    mark(snapshot ? Object.fromEntries(snapshot.items.map(item => [item.id, item.action])) : {});
    jump("#watch-current");
  }
  function changeCase(next) {
    if (next && !ready) return;
    track("monitor_example", next ? "follow_up" : "start", "demo");
    if (!next) return baselineWeek(false);
    setPickerSession(n => n + 1);
    update({watchDemo:"later", watchResume:false, watchBase:freeze(report, actions), watchSelection:chosen || report.groups[0]?.id});
    jump("#watch-follow");
    choose("");
    mark({});
    notify("");
  }
  function persist(remove) {
    if (!remove && (!ready || origin !== "upload" || conflict || !canTrack(report))) return;
    if (
      saved &&
      !window.confirm(
        remove
          ? t("저장한 점검 기준을 삭제할까요?", "Delete the saved review?")
          : t("지난 기준을 지금 결과로 교체할까요?", "Replace the saved baseline?"),
      )
    )
      return;
    try {
      if (remove) localStorage.removeItem(watchKey);
      else localStorage.setItem(watchKey, JSON.stringify(freeze(report, actions)));
      window.dispatchEvent(new Event(watchKey));
      notify(
        remove
          ? p
            ? t("저장 기준을 삭제했어요. 열어 둔 파일은 이 화면에 남아 있어요.",
                "Baseline deleted. The open file remains in this view.")
            : t("저장 기준을 삭제했어요.", "Baseline deleted.")
          : t(
              "저장했어요. 위 기간을 일별 CSV로 받아 다시 여세요.",
              "Saved. Return with a daily CSV for the dates above.",
            ),
      );
      track("monitor_baseline", remove ? "removed" : "saved");
    } catch {
      notify(t("저장 공간과 브라우저 권한을 확인하세요.", "Check storage and browser permissions."));
    }
  }
  function open(id) {
    if (id && (!report || !valid)) return;
    const pending = id ? prepareMonitorDrill(p,source,report,id,actions,state.pending) : p;
    if (!pending) return;
    rememberMonitorOrigin(pending, googleOrigin);
    show({
      screen: "input",
      tab: "file",
      pending,
      watchResume: false,
      run: null,
    });
  }
  function onRead(next, parsedReport) {
    const current = !demo && fileReport && parsedReport ? mismatch(freeze(fileReport), parsedReport) : null;
    const stored = saved && parsedReport ? mismatch(saved, parsedReport) : null;
    if (next.sampleUpload || !parsedReport) {
      replaceRules(defaults);
    } else if (current !== null && !changedScope(current)) {
      setRuleChange(current);
    } else if (stored !== null && !changedScope(stored)) {
      replaceRules(saved.rules);
      setRuleChange("saved");
    } else {
      replaceRules(defaults);
      setRuleChange(current || stored || "");
    }
    rememberMonitorOrigin(next, state.pending);
    update({ pending: next, watchDemo: null, watchResume: false, watchBase: null, watchSelection: null, run: null, tab: "file", undo: null });
    choose("");
    mark({});
    notify("");
  }
  const name = report?.alerts[0]?.name || t("전체", "All rows");
  const count = report?.alerts.length;
  const {state:outcome,held=[],zero,reviewed}=verdict||{};
  const firstHeld=held[0];
  const title = {
    warning: t(name + "부터 확인해 보세요", "Check " + name + " first"),
    zero: t("지출이 있는데 성과가 0건인 대상이 있어요", "Spend with no results"),
    hold: t("전체 판단 보류", "All comparisons on hold"),
    partial: t("일부 판단 보류 · "+held.length+"개", "Some comparisons on hold ("+held.length+")"),
    checked: t("3일 연속 초과한 대상이 없어요", "No three-day alerts"),
  }[outcome];
  const hasFile = !!state.pending;
  const options = { report, t, fmt };
  const backToGoogle = googleOrigin && (
    <button className={s.link} onClick={() => show({
      screen:"input", tab:"file", pending:googleOrigin, watchDemo:null, watchBase:null, watchSelection:null,
    })}>
      <ArrowLeft size={15} />{t("구글 분석으로 돌아가기","Back to Google Ads")}
    </button>
  );
  const files = <MonitorData key={pickerSession} report={fileReport} rules={fileRules} saved={saved}
    demo={demo} previewOnly={previewOnly} onRead={onRead} googleOpen={isGoogleReport(state.pending)} />;
  if (google) return (
    <section className={d.desk} role="region" aria-label={t("광고비 점검", "Spend check")}
      aria-describedby="watch-source" tabIndex={-1} ref={focusNotice}>
      <div>
        <h1>{t("광고비 점검", "Spend check")}</h1>
        <p id="watch-source">{googleMonitorNotice(t)}</p>
        <small>{t("구매 등 한 가지 성과를 기준으로 14일 이상 일별로 내보낸 메타 CSV를 열어주세요.",
          "Use a daily Meta CSV covering at least 14 days for one outcome, such as purchases.")}</small>
      </div>
      <div className={d.wrap}>
        {files}
        <button className={s.link} onClick={() => changeCase(false)}>
          {t("8주 예시로 해보기", "Try 8 weeks")}
        </button>
      </div>
      <div>{backToGoogle}</div>
    </section>
  );
  return (
    <div className={d.desk} role="region" aria-label={t("광고비 점검", "Spend check")} tabIndex={-1}
      ref={state.origin === "/start" ? focusNotice : null}>
      <div className={d.row}>
        {backToGoogle}
        {!isGoogleReport(state.pending) && <button className={s.link} onClick={() => show({ screen: hasFile ? "input" : "home", tab: "file" })}>
          <ArrowLeft size={15} />
          {later && state.pending?.monitorDay === "first" ? t("기준 주 지표 분해", "Baseline breakdown")
            : hasFile ? t("리포트로", "Report") : t("분석 홈", "Analyze")}
        </button>}
        {files}
      </div>
      {report && valid ? (
        <>
          <section className={d.hero}>
            <div className={d.row}>
              <b className={d.kicker}>
                <Activity size={17} />
                {t("광고비 점검", "Spend check")} · {source.label}
              </b>
              <span>
                {demo ? t("실습 데이터", "Sample data") : previewOnly ? t("계정 ID 미확인", "Account ID unverified")
                  : t("내 CSV", "My CSV")} · <time>{source.start}</time> —{" "}
                <time>{report.date}</time>
              </span>
            </div>
            <RuleNotice change={ruleChange} report={report} t={t} fmt={fmt} />
            <div className={d.head}>
              <div>
                <h1 aria-live="polite" id="watch-current" tabIndex={-1}>{title}</h1>
                {reviewed > 0 && <p>
                  {!held.length && !zero && report.delta != null &&
                    t(
                      report.delta === 0
                        ? "전체 단가는 지난주 같은 3일과 같아요. "
                        : "지난주 같은 3일 대비 전체 단가 " + percent(report.delta) + ". ",
                      "Overall unit cost " + percent(report.delta) + " vs. the same three days last week. ",
                    )}
                  {count
                    ? t(
                        (source.groupBy === "creative"
                          ? "광고 " + count + "개"
                          : source.groupBy === "campaign"
                            ? "캠페인 " + count + "개"
                            : "리포트 전체") +
                          "에서 건당 비용이 3일 내내 기준보다 " +
                          rules.threshold +
                          "% 이상 높았어요.",
                        count + (count===1 ? " item was" : " items were") + " at least " + rules.threshold + "% above reference for three days.",
                      )
                    : outcome !== "checked"
                    ? t("판단 가능한 "+reviewed+"개에서는 3일 연속 경보가 없어요.",
                      "No three-day alerts among the "+reviewed+" assessed.")
                    : t(
                        "단가가 기준보다 " + rules.threshold + "% 이상 높은 날이 이어지는지 살펴봤어요.",
                        "Checked for persistent increases of at least " + rules.threshold + "%.",
                      )}
                </p>}
                {zero>0 && <p>{t("3일간 성과 0건인 대상 "+zero+"개는 단가를 계산할 수 없어요. 전환 집계와 링크를 먼저 확인하세요.",
                  "Unit cost unavailable for "+zero+" with zero results in three days. Check tracking and links first.")}</p>}
                {firstHeld && <p>
                  {report.groups.length>1 && <b>{t("보류 "+held.length+"개 · ",held.length+" on hold · ")}{firstHeld.name}{" "}</b>}
                  {holdReason(firstHeld,t)}
                </p>}
                {report.offset && (
                  <p className={d.offset}>
                    {t(
                      "같은 기간 성과가 줄어든 곳은 총 " +
                        report.offset.lost +
                        "건 감소했고, 늘어난 곳은 총 " +
                        report.offset.gained +
                        "건 증가했어요. 가장 많이 늘어난 건 ‘" +
                        report.offset.leader.name +
                        "’(+" +
                        report.offset.leader.volumeChange +
                        "건)이에요.",
                      "Over those days, " +
                        report.offset.lost +
                        " fewer results in declining groups and " +
                        report.offset.gained +
                        " more elsewhere. Biggest increase: " +
                        report.offset.leader.name +
                        " (+" +
                        report.offset.leader.volumeChange +
                        ").",
                    )}
                  </p>
                )}
              </div>
              <div className={d.total}>
                {count ? (
                  <>
                    <span>{t("초과 대상의 3일 차액", "3-day gap on alerts")}</span>
                    <strong>{fmt(report.gap)}</strong>
                    <small>{t("실제 지출 − 성과 건수 × 기준 단가", "Spend − results × reference")}</small>
                    {count > 1 && <small>{t(
                      "총액은 합산한 뒤 반올림해요. 항목별 표시 금액의 합과 다를 수 있어요.",
                      "The total is rounded after summing. Rounded items may add up differently.",
                    )}</small>}
                  </>
                ) : report.groups.length===1 && firstHeld?.unit>0 && firstHeld.recent?.cpa>0 ? (
                  <>
                    <span>{t("기준 → 최근 3일 단가","Reference → three-day cost")}</span>
                    <b>{unitFmt(firstHeld.unit)} → {unitFmt(firstHeld.recent.cpa)}</b>
                    <small>{percent(firstHeld.delta)} · {t("표본 주의","Limited evidence")}</small>
                  </>
                ) : (
                  <>
                    <span>{t("단가 판단 가능 / 전체", "Assessed / total")}</span>
                    <strong>
                      {reviewed} / {report.groups.length}
                    </strong>
                  </>
                )}
              </div>
            </div>
          </section>
          {feedback && report.date > previous.date && <Follow previous={previous} feedback={feedback}
            selection={later ? state.watchSelection : null} {...options} />}
        </>
      ) : (
        <section>
          <h1>{t("광고비 점검", "Spend check")}</h1>
          {!valid ? (
            <p role="alert" id="watch-target-error">
              {t("목표 단가 · ", "Target cost · ")}{amount.hint}{" "}
              {t("수정 전에는 경보 판단과 저장, 다음 주 비교를 할 수 없어요.",
                "Alerts, saving and next-week review are paused.")}
            </p>
          ) : (
            <>
              {!p ? <p>{saved ? exportHint(saved.date,saved.rules.lag,t)
                : t("메타 광고의 지출을 점검하려면 같은 성과 기준으로 14일 이상의 일별 CSV를 열어주세요.",
                  "Open a daily Meta CSV with at least 14 days for one outcome to check spend.")}</p>
                : <p role="alert">{monitorIssue(source,t)}</p>}
              <p>
                {(!p && saved) || source?.incompletePeriod || (source?.ready && source.grain==="weekly")
                  ? t("메타 광고 관리자 → 광고 → 분석 데이터에서 ‘일별’을 선택하세요. 같은 열로 CSV를 받아 위에서 다시 여세요.",
                    "Ads Manager → Ads → Breakdown → Day. Keep the columns, export a CSV and open it above.")
                  : t(
                  "메타 광고 관리자 → 광고 탭 → 최근 8주 → 분석 데이터에서 일별 선택 → 열 맞춤 설정에서 광고 ID, 광고 이름, 결과, 결과 지표, 지출 금액, 노출, 링크 클릭 선택 → 표를 CSV로 내보내기.",
                  "Ads Manager → Ads → last 8 weeks → daily breakdown. Include ad ID, name, results, result indicator, spend, impressions and link clicks. Export the table as CSV.",
                )}
              </p>
              {p && (
                <button className={s.link} onClick={() => open()}>
                  {t("지금 파일로 가능한 분석", "Available analyses")}
                </button>
              )}
            </>
          )}
        </section>
      )}
      {(report || !valid) && <Rules t={t} rules={rules} setRule={setRule} reset={() => replaceRules(defaults)}
        amount={amount} revision={revision} />}
      {report && valid && (
        <>
          <p className={d.explain}>
            {rules.target
              ? t("입력한 목표 단가를 모든 대상에 적용했어요.", "Target applied to all items.")
              : t(
                  "앞선 4주 중 지출이 ⅔~1.5배인 같은 요일의 합산 단가가 기준이에요.",
                  "Benchmark uses matching weekdays in the prior four weeks at ⅔–1.5× spend.",
                )}{" "}
            {t(
              "각 구간 성과 " + minResults + "건부터 점검해요. 차액이 실제로 아낄 수 있는 금액을 뜻하진 않아요.",
              "Minimum " + minResults + " results per period. The gap does not measure savings.",
            )}
          </p>
          <WatchList
            {...options}
            unitFmt={unitFmt}
            view={view}
            chosen={chosen}
            choose={choose}
            actionsById={actions}
            mark={(id, v) => mark({ ...actions, [id]: v })}
            open={open}
          />
        </>
      )}
      {(report || !valid) && <div className={d.bottom} id="spend-plan">
        <Plan {...options} setRule={setRule} cap={rules.cap} amount={capAmount} revision={revision} />
        {report && <Verification {...options} />}
      </div>}
      {conflict && <p role="alert">{conflict === "older"
        ? t("저장한 기준일("+previous.date+")보다 이전 자료예요. 기준은 유지하고 다음 주 비교는 보류했어요.",
          "This report predates the saved baseline ("+previous.date+"). The baseline is unchanged and follow-up is on hold.")
        : whyBlocked(conflict, t)}</p>}
      <section className={d.keep}>
        <div>
          <h2>
            {previewOnly ? t("계정 ID를 포함해 다시 받으세요", "Include Account ID in the export") : demo
              ? t("손본 광고는 일주일 뒤 어땠을까요?", "What happened a week later?")
              : t("다음 주, 같은 기준으로 다시 확인", "Review next week with the same baseline")}
          </h2>
          <p>
            {previewOnly ? t("한 계정의 ID가 확인돼야 파일을 연결하고 기준을 저장하거나 지난 결정과 비교할 수 있어요.",
              "One verified account ID is required to link the file, save a baseline or compare previous decisions.") : demo
              ? t(
                  "선택한 결정을 기록하고 다음 7일이 추가된 예시로 비교해 보세요. 내 기록과 따로 관리해요.",
                  "Check one more week of sample data, separate from your records.",
                )
              : t(
                  "이 브라우저에 대상 이름·ID·기준·결정만 저장해요. 다음에도 같은 계정과 지표를 선택하세요.",
                  "Names, IDs, rules and decisions stay here. Use the same account and metric next time.",
                )}
          </p>
          {saved && !demo && !previewOnly && (
            <>
              <b>{t("점검 기준일 ", "Review date ")}{saved.date} · {t("확인일 ", "Due ")}{addDays(saved.date, 7)}</b>
              {p && <p>{exportHint(saved.date,conflict ? saved.rules.lag : rules.lag,t)}</p>}
            </>
          )}
          {report && origin === "upload" && !canTrack(report) && (
            <p>{t("저장하려면 계정 또는 광고 ID 열을 추가하세요.", "Include an account or ad ID to save.")}</p>
          )}
          <div className={d.wrap}>
            {watchDemo === "first" && ready && (
              <button className={s.primary} onClick={() => changeCase(true)}>
                {t("7일 뒤 결과 보기", "See the next week")}
                <ArrowRight size={16} />
              </button>
            )}
            {watchDemo && (
              <a
                className={s.link}
                download={p.basename}
                href={"data:text/csv;charset=utf-8,%EF%BB%BF" + encodeURIComponent(monitorCsv(later, t))}
              >
                <Download size={16} />
                {t("실습 CSV 받기", "Sample CSV")}
              </a>
            )}
            {origin === "upload" && ready && canTrack(report) && !conflict && (
              <button className={s.primary} onClick={() => persist(false)}>
                {t("이번 기준과 결정 저장", "Save review")}
              </button>
            )}
            {!demo && !previewOnly && saved && (
              <button className={s.link} onClick={() => persist(true)}>
                {t("저장 기준 삭제", "Delete baseline")}
              </button>
            )}
            {later && watchBase && (
              <button className={s.link} onClick={() => baselineWeek(true)}>
                {t("기준 주로 돌아가기", "Back to baseline week")}
              </button>
            )}
            {watchDemo !== "first" && (
              <button className={s.link} onClick={() => changeCase(false)}>
                {later ? t("처음부터 다시 해보기", "Restart") : t("8주 예시로 해보기", "Try 8 weeks")}
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
        </div>
        <a href="#qna" className={s.link}>
          <MessagesSquare size={17} />
          {t("운영자에게 질문하기", "Ask the operator")}
        </a>
      </section>
    </div>
  );
}
