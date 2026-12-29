"use client";
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Bookmark, Check, Trash2 } from "lucide-react";
import { trial, reviewDecision } from "@/lib/learning";
import { reviewMoney, number, percent, signed } from "./context";
import { nextWindow } from "@/lib/weeklyLoop";
import { AttemptEditor, AttemptHistory } from "./AttemptPanel";
import { validAttempt, historyFor, attemptScope } from "@/lib/adAttempts";
import { isIsoDate } from "@/lib/budgetPlanner/plannerStats";
import { useLab, rate } from "./labState";
import s from "./Learning.module.css";

const key = "gop:learning:decisions:1";
function subscribe(fn) {
  window.addEventListener("storage", fn);
  window.addEventListener("decision-change", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("decision-change", fn);
  };
}
function snapshot() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function readable(record) {
  if (!record || typeof record.id !== "string" || typeof record.metric !== "string" ||
    !Number.isFinite(record.cost) || !Number.isFinite(record.result)) return false;
  if (["note", "scope", "action", "currency", "saved", "proposal", "testCopy"].some(k => record[k] != null && typeof record[k] !== "string")) return false;
  if (!record.week) return true;
  const {period, week} = record;
  return isIsoDate(period?.start) && isIsoDate(period?.end) && period.start <= period.end &&
    typeof week.field === "string" && typeof week.key === "string" &&
    (week.segment == null || typeof week.segment === "string");
}
function parse(raw) {
  try {
    const rows = JSON.parse(raw);
    return Array.isArray(rows) ? rows.filter(readable) : [];
  } catch {
    return [];
  }
}
export function useRecordWarning() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  if (raw === null) return false;
  try {
    const source = JSON.parse(raw);
    return !Array.isArray(source) || source.some(item => !readable(item));
  } catch { return true; }
}
export function useRecords() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  return parse(raw);
}
function write(fn) {
  // Reading errors must never turn into permission to overwrite the previous journal.
  const raw = localStorage.getItem(key);
  const rows = raw == null ? [] : JSON.parse(raw);
  if (!Array.isArray(rows)) throw Error("Invalid decision journal");
  const valid = rows.filter(readable);
  const preserved = rows.filter(item => !readable(item));
  localStorage.setItem(key, JSON.stringify([...fn(valid), ...preserved]));
  window.dispatchEvent(new Event("decision-change"));
}
export function saveDiscovery(record) {
  const id=crypto.randomUUID();
  write(all=>[{ ...record,id },...all]);
  return id;
}

export function saveAttempt(id, expected, attempt) {
  write((records) => {
    const found = records.find(r => r.id === id);
    if (!found || found.demo || !found.week || (found.attempt?.version || "") !== expected)
      throw Error("stale");
    if (attempt && !validAttempt(found, attempt)) throw Error("invalid");
    return records.map(r => r === found ? { ...r, attempt: attempt || undefined } : r);
  });
}

function Experiment() {
  const { t, href, run, patch } = useLab();
  const values = run.trial || ["", "", "", ""];
  const stats = trial(values);
  return (
    <details className={s.experiment}>
      <summary>{t("한 단계 더 · 광고가 없어도 구매했을까요?", "Go further · Would they have bought anyway?")}</summary>
      <p>
        {t(
          "실험 전에 사용자를 무작위로 나눕니다. 광고를 허용한 집단과 의도적으로 제외한 집단의 구매율을 같은 기간에 비교하세요.",
          "Randomly assign eligible users to advertising or holdout before the test. Compare both groups over the same period.",
        )}
      </p>
      <div className={s.manualGrid}>
        {[
          t("광고군 인원", "Test users"),
          t("광고군 구매자", "Test buyers"),
          t("대조군 인원", "Control users"),
          t("대조군 구매자", "Control buyers"),
        ].map((l, i) => (
          <label key={l}>
            {l}
            <input
              inputMode="numeric"
              value={values[i]}
              onChange={(e) =>
                patch({ trial: values.map((x, j) => (i === j ? e.target.value : x)), trialExample: false })
              }
            />
          </label>
        ))}
      </div>
      <button className={s.link} onClick={() => patch({ trial: ["1000", "150", "500", "50"], trialExample: true })}>
        {t("가상 실험 숫자 넣기", "Fill sample test")}
      </button>
      {stats ? (
        <div className={s.explain}>
          <b>
            {run.trialExample ? t("가상 실험 · ", "Practice · ") : ""}
            {rate(stats.a)} − {rate(stats.b)} = {signed(stats.difference * 100, 2)}%p
          </b>
          <p>
            {t(
              "광고군 크기에 이 차이를 적용하면 " +
                signed(stats.added, 1) +
                "명입니다. 무작위 배정, 오염 여부, 표본 불확실성을 확인하기 전에는 순증 효과로 단정할 수 없어요.",
              "Applied to the test group this is " +
                signed(stats.added, 1) +
                " buyers. Check randomization, contamination and sampling uncertainty before claiming incremental lift.",
            )}
          </p>
        </div>
      ) : (
        <small>
          {t("각 집단의 인원과 그중 구매한 사람 수를 입력하세요.", "Enter each group’s size and buyer count.")}
        </small>
      )}
      <Link className={s.link} href={href("/tools/incrementality")}>
        {t("증분 효과 분석 열기", "Open incrementality analysis")}
        <ArrowUpRight size={15} />
      </Link>
    </details>
  );
}

export function Decision() {
  const { t, run, patch, report, data, fmt, show, item } = useLab();
  const [error, setError] = useState("");
  const options = [
    t("집계 확인 후 유지", "Monitor after checking tracking"),
    t("예산 배분 조정", "Adjust budget shares"),
    t("신규 소재 테스트", "Test a new creative"),
    t("랜딩 페이지 점검", "Check landing page"),
    t("직접 작성", "My own action"),
  ];
  const note = run.decision ?? run.notes[item.name] ?? "";
  const action = run.action || options[0];
  function save() {
    if (action === options[4] && !note.trim()) {
      setError(t("실행할 내용을 적어주세요.", "Describe your action."));
      return;
    }
    try {
      const record = {
        id: crypto.randomUUID(),
        saved: new Date().toLocaleDateString(t("ko-KR", "en-US")),
        demo: data.demo || !!data.sampleUpload,
        metric: data.meta.resultLabel,
        currency: data.meta.currency,
        action,
        note,
        period: report.periods?.current,
        scope: run.scope || t("계정 전체", "All channels"),
        cost: report.current.cost,
        result: report.current.result,
        cpa: report.current.cpa,
      };
      write((all) => [record, ...all]);
      show({ screen: "journal", reviewId: record.id });
    } catch {
      setError(
        t(
          "저장 공간을 사용할 수 없어요. 브라우저 설정을 확인하세요.",
          "Storage is unavailable. Check browser settings.",
        ),
      );
    }
  }
  return (
    <>
      <h1>{t("다음 주에 무엇을 확인할까요?", "What will you check next week?")}</h1>
      <p>
        {t(
          "이번 주 전체 수치를 기준으로 남기고 다음에 같은 범위의 결과를 비교해 보세요.",
          "Keep this week’s totals as your baseline. Compare the same scope next week.",
        )}
      </p>
      <div className={s.explain}>
        <div className={s.numbers}>
          {[
            [t("전체 비용", "Total spend"), fmt(report.current.cost)],
            [data.meta.resultLabel, number(report.current.result)],
            [t("건당 비용", "Unit cost"), reviewMoney(report.current.cpa, data.meta.currency)],
          ].map(([k, v], i) => (
            <div key={i}>
              <small>{k}</small>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      </div>
      {!run.mature && (
        <p className={s.warning}>
          {t(
            "집계가 끝났는지 아직 확인하지 않았어요. 먼저 성과 누락과 지연 전환을 점검하는 방법도 있습니다.",
            "Reporting is unconfirmed. Consider checking event collection before changing budgets.",
          )}
        </p>
      )}
      <label className={s.block}>
        {t("어떤 계정의 합계인가요?", "Which account is this?")}
        <input
          placeholder={t("계정 전체", "All channels")}
          value={run.scope || ""}
          onChange={(e) => patch({ scope: e.target.value })}
        />
      </label>
      <label className={s.block}>
        {t("이번 결정", "Action")}
        <select value={action} onChange={(e) => patch({ action: e.target.value })}>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </label>
      <label className={s.block}>
        {t("어떤 근거로 무엇을 확인할 건가요?", "What do you expect, and why?")}
        <textarea
          rows={3}
          placeholder={t(
            "예: 소셜 피드의 후기 영상 클릭률이 낮아졌다. 새 영상을 시험한 뒤 구매 단가와 신규 고객 수를 확인한다.",
            "e.g. Test a new video and compare cost per order and new customers.",
          )}
          value={note}
          onChange={(e) => patch({ decision: e.target.value })}
        />
      </label>
      <button className={s.primary} onClick={save}>
        <Bookmark size={17} />
        {data.demo || data.sampleUpload
          ? t("연습 기록 저장하고 다음 주 보기", "Save practice and try next week")
          : t("이 브라우저에 결정 저장", "Save decision on this device")}
      </button>
      <p className={s.hint}>
        {t(
          "원본 파일은 저장하지 않습니다. 기준 합계와 기간, 계정명, 결정과 메모는 이 브라우저에 저장되며 기록에서 삭제할 수 있습니다.",
          "Only the baseline summary, period, account label, action and note are saved locally. Delete any entry in Decisions.",
        )}
      </p>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <Experiment />
    </>
  );
}
function focusJournal(node) {
  if (!node?.isConnected) return;
  node.focus({ preventScroll: true });
  const box = node.getBoundingClientRect();
  if (box.top < 88 || box.bottom > window.innerHeight - 24) {
    node.scrollIntoView?.({ block: "center", behavior: "instant" });
  }
}

function Record({ record, attempt, remove }) {
  const { t,show } = useLab();
  const scopeId = useId();
  const nextFocus = useRef(null);
  const reviewStatus = useRef(null);
  const cancelButton = useRef(null);
  const deleteButton = useRef(null);
  const [values, setValues] = useState(record.next ? [String(record.next.cost), String(record.next.result)] : ["", ""]);
  const [confirmed, setConfirmed] = useState(false);
  const [failed, setFailed] = useState(null);
  const [saved, setSaved] = useState(!!record.next);
  const result = reviewDecision(record, values);
  const fmt = (x) => reviewMoney(x, record.currency);
  useLayoutEffect(() => {
    const target = nextFocus.current;
    nextFocus.current = null;
    if (target) focusJournal(target.current);
  });
  function edit(next) {
    setSaved(false);
    setFailed(null);
    setConfirmed(false);
    setValues(next);
  }
  function saveReview() {
    try {
      write(all => all.map(r => r.id === record.id ? { ...r, next: result.current } : r));
      nextFocus.current = reviewStatus;
      setConfirmed(false);
      setFailed(null);
      setSaved(true);
    } catch {
      setFailed("review");
    }
  }
  function confirmDeletion(open) {
    nextFocus.current = open ? cancelButton : deleteButton;
    setFailed(null);
    setConfirmed(open);
  }
  return (
    <article className={s.record}>
      <small id={scopeId}>
        {record.demo ? t("가상 실습", "Practice") : t("내 기록", "Personal")} · {record.scope} ·{" "}
        {record.period ? record.period.start + " – " + record.period.end : record.saved}
      </small>
      <h2 data-journal-entry="" aria-describedby={scopeId} tabIndex={-1}>{record.action}</h2>
      {record.proposal && <p>{record.proposal}</p>}
      {record.note && record.note !== record.proposal && <p>{record.note}</p>}
      <p>
        {t("저장한 기준", "Baseline")} · {fmt(record.cost)} / {record.metric} {number(record.result,2)} · {t("건당 비용","Unit cost")}{" "}
        {fmt(record.cpa)}
      </p>
      {record.week ? <div>
        <AttemptEditor row={record} save={saveAttempt} item={attempt}/>
        <p>{nextWindow(record.period).start} – {nextWindow(record.period).end} · {t("같은 계정과 성과 기준으로 내보낸 CSV를 열어주세요.","Use the same account and outcome.")}</p>
        <button className={s.primary} onClick={()=>show({screen:"home",reviewId:record.id})}>{t("리포트 열러 가기","Open a report")}</button>
      </div> : <>
      <div className={s.pair}>
        {[
          (record.check?t("같은 대상의 다음 기간 광고비","Same scope, next period spend"):t("다음 주 전체 광고비", "Next week’s spend")) + " " + (record.currency || ""),
          (record.check?t("다음 기간 ","Next period "):t("다음 주 ", "Next week’s ")) + record.metric,
        ].map((name, i) => (
          <label key={i}>
            {name}
            <input
              inputMode={i ? "numeric" : "decimal"}
              value={values[i]}
              onChange={(e) => edit(values.map((v, k) => (k === i ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>
      {record.demo && !record.check && (
        <button
          className={s.link}
          onClick={() => edit(["1400000", "100"])}
        >
          {t("다음 주 가상 결과 넣기", "Use sample follow-up")}
        </button>
      )}
      {result ? (
        <div className={s.explain}>
          <b>
            {t("건당 비용", "Unit cost")} {fmt(record.cpa)} → {fmt(result.current.cpa)}　{percent(result.cpa)}
          </b>
          <p>
            {t("비용 변화", "Spend change")} {percent(result.cost)} · {t("성과 변화", "Outcome change")}{" "}
            {percent(result.count)}
          </p>
          <p>
            {t(
              "변경 뒤 관측한 차이입니다. 같은 기간의 예산, 유입 구성, 집계 지연도 확인하세요.",
              "This is an observed change. Check budgets, source mix and reporting delay.",
            )}
          </p>
          {saved ? (
            <b ref={reviewStatus} tabIndex={-1} role={confirmed ? undefined : "status"}>
              <Check size={16} />
              {t(" 검토 결과 저장됨", " Review saved")}
            </b>
          ) : (
            <button className={s.primary} onClick={saveReview}>
              {t("검토 결과 저장", "Save review")}
            </button>
          )}
          {failed === "review" && <p role="alert" className={s.error}>
            {t("검토 결과를 저장하지 못했어요. 입력값은 그대로예요. 다시 저장해 주세요.",
              "Could not save the review. Your inputs are still here. Try saving again.")}
          </p>}
        </div>
      ) : (
        values.every(Boolean) && (
          <p className={s.error}>
            {t("비용과 건수는 0 이상, 건수는 정수로 입력하세요.", "Use nonnegative spend and whole counts.")}
          </p>
        )
      )}
      </>}
      {confirmed ? (
        <div className={s.controls}>
          <button ref={cancelButton} className={s.link} onClick={() => confirmDeletion(false)}>
            {t("취소", "Cancel")}
          </button>
          <button className={s.outline} onClick={() => {
            if (!remove(record.id)) setFailed("delete");
          }}>
            {t("이 기록 삭제 확인", "Confirm deletion")}
          </button>
        </div>
      ) : (
        <button ref={deleteButton} className={s.link} onClick={() => confirmDeletion(true)}>
          <Trash2 size={15} />
          {t("기록 삭제", "Delete record")}
        </button>
      )}
      {failed === "delete" && <p role="alert" className={s.error}>
        {t("이 기록을 삭제하지 못했어요. 취소하거나 다시 삭제해 주세요.",
          "Could not delete this record. Cancel or try deleting again.")}
      </p>}
    </article>
  );
}
export function Journal() {
  const { state, t, screen, input, discovery, single } = useLab();
  const list = useRecords();
  const journal = useRef(null);
  const title = useRef(null);
  const emptyId = useId();
  const removedIndex = useRef(null);
  function remove(id) {
    try {
      write(all => {
        removedIndex.current = all.findIndex(r => r.id === id);
        return all.filter(r => r.id !== id);
      });
      return true;
    } catch {
      removedIndex.current = null;
      return false;
    }
  }
  useLayoutEffect(() => {
    const index = removedIndex.current;
    if (index === null) return;
    removedIndex.current = null;
    const entries = journal.current.querySelectorAll("[data-journal-entry]");
    focusJournal(entries[index] || entries[index - 1] || title.current);
  }, [list]);
  const attempts = new Map();
  const scopes = new Map();
  for (const row of list) {
    if (!row.week || row.demo) continue;
    const key = attemptScope(row);
    if (!scopes.has(key)) scopes.set(key, []);
    scopes.get(key).push(row);
  }
  for (const rows of scopes.values()) {
    for (const item of historyFor(rows,rows[0]).items) attempts.set(item.row.id,item);
  }
  return (
    <div ref={journal} className={s.intake}>
      <button className={s.link} onClick={() => screen(state.run ? "analysis" : state.pending ? "input" : "home")}>
        <ArrowLeft size={16} />
        {t("돌아가기", "Back")}
      </button>
      <h1 ref={title} tabIndex={-1} aria-describedby={list.length ? undefined : emptyId}>{t("결정 기록", "Decisions")}</h1>
      <AttemptHistory records={list} selected={state.reviewId}/>
      {list.some(x=>x.week && !x.demo) && <h2>{t("저장한 계획 관리", "Manage saved plans")}</h2>}
      <p id={emptyId}>
        {list.some(x=>x.week)
          ? t("저장한 질문에 표시된 다음 7일의 CSV를 열어보세요. ID가 없으면 같은 광고인지 직접 확인한 뒤 비교해요.","Open a CSV for the seven dates shown. Confirm the same scope if IDs are missing.")
          : list.length
          ? t(
              "같은 대상과 같은 길이의 다음 기간을 비교해 보세요. 광고 ID와 일별 기준을 남겼다면 홈에서 다음 주 메타 CSV를 열어 결과를 확인할 수 있어요.",
              "Use the same scope and window length. For daily records with an ad ID, open your next week’s Meta CSV on the home page.",
            )
          : t("아직 저장한 결정이 없습니다.", "No saved decisions yet.")}
      </p>
      {list.map((r) => (
        <Record key={r.id} record={r} attempt={attempts.get(r.id)} remove={remove} />
      ))}
      <button className={s.outline} onClick={() => discovery && single ? screen("home") : input("file")}>
        {t("새 리포트 분석하기", "Start another analysis")}
      </button>
    </div>
  );
}
