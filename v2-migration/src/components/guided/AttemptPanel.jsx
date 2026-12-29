"use client";
import { useState } from "react";
import { attemptScope, historyFor, kinds, planKind, sameObservation, timings, validAttempt } from "@/lib/adAttempts";
import { nextWindow } from "@/lib/weeklyLoop";
import { useLab, focusNotice, rate } from "./labState";
import { number, percent, reviewMoney } from "./context";
import { usePlanWarning } from "./DraftStatus";
import s from "./Learning.module.css";
import c from "./AttemptPanel.module.css";

const kindLabel = (key, t) => ({
  headline: t("광고 제목", "Headline"), opening: t("첫 장면", "Opening shot"),
  creative: t("소재·본문", "Creative"), landing: t("도착 페이지", "Landing page"),
  audience: t("타깃", "Audience"), bid: t("입찰·예산", "Bids or budget"), other: t("기타", "Other"),
})[key];

const statusLabel = (key, t) => ({
  planned: t("계획대로 변경", "Changed as planned"),
  changed: t("다르게 변경", "Changed differently"),
  skipped: t("안 바꿈", "No change"),
})[key] || t("실행 미확인", "Not confirmed");

const timingLabel = (key, t) => ({
  whole: t("첫날부터 이 한 가지만 변경", "Only this change, from the start"),
  partial: t("기간 중간에 변경", "Changed mid-period"),
  mixed: t("다른 조건도 함께 변경", "Multiple changes"),
  unknown: t("시점이나 다른 변경은 모름", "Timing or other changes unknown"),
})[key];

function reasonLabel(key, t) {
  return ({
    unconfirmed: t("실행 미확인", "Not confirmed"), skipped: t("안 바꿈", "No change"),
    tradeoff: t("보조 지표나 건수도 확인", "Check volume and supporting metrics"),
    damaged: t("실행 기록 확인 필요", "Invalid entry"),
    unknown: t("변경 조건 미확인", "Unclear timing"),
    mixed: t("여러 조건 변경", "Multiple changes"),
    partial: t("적용 전후가 섞임", "Mixed dates"),
    waiting: t("결과 대기", "Awaiting results"),
    overlap: t("겹치는 기간", "Overlapping windows"),
    noSpend: t("집행 없음", "No spend"), length: t("기간 길이 다름", "Unequal periods"),
    sparse: t("한쪽 성과 10건 미만", "Fewer than ten results"),
    missing: t("관찰 지표 누락", "Missing metric"), unavailable: t("단가 계산 불가", "Unit cost unavailable"),
    fragile: t("한 건으로 순위 변동 가능", "Sensitive to one result"),
    revised: t("지난주 수치 변경", "Prior week totals changed"),
    weekday: t("요일에 따라 단가 방향 변동", "Unit cost trend depends on one weekday"),
  })[key];
}

const modeLabel = (item, t) => item.mode === "peer"
  ? t("같은 주 대조", "Same week") + " · " + item.row.week.adId + " / " + item.target
  : t("전주 대비", "Prior week") + (item.row.week.adId ? " · " + item.row.week.adId : "");

function oneTest(kind, t) {
  return ({
    headline: t("같은 검색어와 기기에서 제목의 조건 한 줄만 바꿔 클릭 대비 전환을 비교하세요.", "Test one headline detail on the same queries and device. Check conversions per click."),
    opening: t("같은 지면에서 첫 3초만 바꾸고 3초 조회와 건당 비용을 함께 보세요.", "Change only the first three seconds. Compare 3-second rate and unit cost in the same placement."),
    creative: t("도입부는 유지하고 시연 문구 한 줄만 바꿔 같은 지면에서 비교하세요.", "Keep the opener fixed and change one demonstration line."),
    landing: t("광고는 고정하고 첫 화면의 상품 조건 한 줄만 바꿔 클릭 대비 성과를 보세요.", "Hold the ad fixed. Change one offer detail above the fold and check results per click."),
    audience: t("소재와 입찰을 고정하고 타깃 조건 하나만 바꿔 비교하세요.", "Keep creative and bids fixed and vary one audience condition."),
    bid: t("타깃과 소재를 고정하고 입찰 조건 하나만 바꿔 단가와 건수를 보세요.", "Hold audience and creative fixed. Vary one bid condition and track unit cost and volume."),
  })[kind] || t("한 가지 조건만 정해 같은 기간에 원본과 대조하세요.", "Vary one condition and compare with a concurrent control.");
}

function ideaFor(group, row, t) {
  if (!group) return "";
  const name = kindLabel(group.kind, t);
  const latest = group.trials[0];
  const last = latest.entry.status === "planned" && latest.row.testCopy || group.change;
  const label = last.length > 72 ? last.slice(0, 48) + "…" + last.slice(-20) : last;
  if (latest.direction === "mixed") {
    const post = latest.seen.perClick || (row.week.watch === "perClick" && latest.seen.signal);
    if (post && post[1] < post[0]) {
      const metric = watchLabel("perClick",t,row.metric);
      const data = metric + " " + rate(post[0]) + " → " + rate(post[1]) + ". ";
      return data + (row.week.network === "google"
        ? t("같은 기간·기기의 검색어 보고서에서 클릭이 늘고 전환이 줄어든 검색어가 있는지 확인하세요.",
          "Check the same dates and device for queries with more clicks but fewer conversions.")
        : t("같은 지면의 랜딩 페이지 조회와 성과 건수를 대조해 클릭 후 어디에서 줄었는지 확인하세요.",
          "Compare landing page views and results on the same placement to locate post-click loss."));
    }
    return t("단가와 다른 지표가 엇갈려요. 성과 건수와 관찰 지표를 함께 확인하세요.",
      "The metrics disagree. Check volume and the tracked metric first.");
  }
  if (group.pattern === "repeat" || (group.pattern === "once" && latest.direction === "lower")) {
    const watch = row.week.watch;
    const signal = group.signalFlat && watch && watchLabel(watch,t,row.metric);
    const compare = signal ? t(signal + " 변화는 없었어요. ", signal + " held steady. ") : "";
    const metric = group.kind === "landing" ? t("클릭 대비 성과를", "results per click")
      : group.kind === "opening" ? t("3초 조회율을", "3-second rate") : t("건당 비용을", "unit cost");
    const single = group.pattern === "once";
    const lead = single ? t("한 번 관찰했어요. ", "One observation. ") : compare;
    return lead + t("‘" + label + "’만 바꾼 버전과 원본을 같은 기간에 대조해 " + metric +
      (single ? " 확인하세요." : " 재검증하세요."),
      (single ? "Test “" : "Retest “") + label + "” against the original over the same dates. Compare " + metric + ".");
  }
  if (group.pattern === "rethink") {
    const next = row.week.network === "google" ? (group.kind === "landing" ? "headline" : "landing")
      : group.kind === "opening" ? "creative" : "opening";
    return t(name + " 변경은 보류하세요. ", "Pause changes to " + name + ". ") + oneTest(next, t);
  }
  return t(group.pattern === "once" ? "한 번의 관측이에요. " : "결과가 엇갈렸어요. ",
    group.pattern === "once" ? "Only one observation. " : "Results varied. ") + oneTest(group.kind, t);
}

export function recommendation(record, history, seen, t) {
  const item = history.items.find(i => i.row.id === record.id);
  if (!item || !item.entry || (item.seen && !sameObservation(item.seen,seen))) return "";
  if (item.reason === "skipped") {
    const retry = record.testCopy
      ? t("‘" + record.testCopy + "’만 바꾼 광고를 원본과 같은 기간에 비교하세요.", "Test “" + record.testCopy + "” against the original over the same dates.")
      : oneTest(planKind(record),t);
    return t("변경하지 않은 주예요. ", "No change this week. ") + retry;
  }
  if (["mixed", "partial", "unknown", "overlap"].includes(item.reason))
    return t("이번 주는 따로 보세요. ", "Keep this observation separate. ") + oneTest(item.entry.kind, t);
  if (item.reason) return "";
  const group = history.groups.find(g => g.trials.includes(item));
  if (item.seen?.guard === "tradeoff") return "";
  if (group?.total >= 2) return ideaFor(group, record, t);
  if (item.entry.status === "changed") return ideaFor(group, record, t);
  return "";
}

export function AttemptEditor({ row, seen = null, save, item }) {
  const { t } = useLab();
  const prior = row.attempt;
  const old = prior && validAttempt(row, prior) ? prior : null;
  const [form, set] = useState(null);
  const [warning, warn] = useState("");
  const [done, notify] = useState(false);
  usePlanWarning(!!form?.dirty);
  const current = seen || old?.seen || null;
  const replacing = !!(seen && old?.seen && !sameObservation(old.seen,seen));
  const link = !old ? t("실제로 한 일 기록", "Record actual change")
    : seen && !old.seen ? t("이번 결과 연결", "Attach results")
    : replacing ? t("비교 결과 교체", "Replace comparison")
    : t("실행 기록 수정", "Edit actual change");
  const plan = row.proposal || row.note;
  const period = nextWindow(row.period);
  const start = () => {
    warn(""); notify(false);
    set({ status: old?.status || "", kind: old?.kind || "", actual: old?.status === "changed" ? old.actual : "",
      when: old?.when || "", day: old?.day || "", version: prior?.version || "", dirty: false });
  };
  const patch = (values) => { set({ ...form, ...values, dirty: true }); warn(""); };
  function submit(e) {
    e.preventDefault();
    const { status, kind, when, day, version } = form;
    const skip = status === "skipped";
    const actual = status === "planned" ? plan?.trim() : form.actual.trim();
    if (!status || (!skip && (!kind || !actual || !when || (when === "partial" && !day)))) {
      warn(t("실제로 바꾼 항목과 내용, 적용 조건을 확인하세요.", "Check the actual change, details and timing."));
      return;
    }
    try {
      save(row.id, version, {
        version: crypto.randomUUID(), status, kind: skip ? "" : kind, actual: skip ? "" : actual,
        when: skip ? "" : when, day: !skip && when === "partial" ? day : "", seen: current,
      });
      set(null); notify(true);
    } catch (error) {
      warn(error.message === "stale"
        ? t("다른 탭에서 바뀌었어요. 입력을 복사한 뒤 다시 열어주세요.", "Changed in another tab. Copy your input and reopen.")
        : t("저장하지 못했어요. 입력과 저장 공간을 확인하세요. 이전 기록은 유지했어요.", "Could not save. Check inputs and storage. Previous data is intact."));
    }
  }
  if (row.demo) return null;
  if (!form) return (
    <div className={c.bar}>
      <div role="status">
        <b>{statusLabel(old?.status,t)}</b>
        {old && old.kind && " · " + kindLabel(old.kind,t)}
        {old?.status === "changed" && " · " + old.actual}
        {old?.day && " · " + old.day}
        <small>
          {prior && !old ? reasonLabel("damaged",t)
            : replacing ? t("다른 비교가 저장돼 있어요. 현재 화면은 집계 제외", "Another comparison is saved. This view is excluded.")
            : !old || old.status === "skipped" ? t("시도 집계 제외", "Excluded from attempts")
            : !old.seen ? reasonLabel("waiting",t)
            : item?.reason ? t("집계 제외 · ", "Excluded · ") + reasonLabel(item.reason,t)
            : t("결과 기록됨", "Result saved")}
        </small>
      </div>
      <button className={s.link} ref={done ? focusNotice : undefined} onClick={start}>{link}</button>
    </div>
  );

  return (
    <form className={c.editor} onSubmit={submit} aria-label={t("실행 기록", "Actual change")}>
      <div>
        <b tabIndex={-1} ref={focusNotice}>{t("실제로 무엇을 바꿨나요?", "What did you actually change?")}</b>
        <small>{period.start} – {period.end} · {current?.peer
          ? t("새 광고 ", "Variant ") + current.peer + t(" / 원본 ", " / Original ") + row.week.adId
          : row.week.adId || row.week.name}</small>
      </div>
      <small>{t("지난 변경을 그대로 유지했다면 ‘안 바꿈’을 선택하세요.", "If you just kept last week’s change, choose No change.")}</small>
      <div className={c.choices} role="group" aria-label={t("실행 여부", "Execution")}>
        {["planned","changed","skipped"].map(status => (
          <button type="button" key={status} disabled={status === "planned" && !plan?.trim()}
            aria-pressed={form.status === status}
            onClick={() => patch({ status, kind: status === "planned" ? planKind(row) : "", when: "", day: "" })}>
            {statusLabel(status,t)}
          </button>
        ))}
      </div>
      {form.status && form.status !== "skipped" && (
        <>
          <label>{t("변경 항목", "Changed element")}
            <select value={form.kind} required onChange={e=>patch({ kind:e.target.value })}>
              <option value="">{t("선택하세요", "Select")}</option>
              {kinds.map(k=><option key={k} value={k}>{kindLabel(k,t)}</option>)}
            </select>
          </label>
          {form.status === "changed" && <label>{t("실제 변경 내용", "What changed")}
            <input value={form.actual} maxLength={160} required onChange={e=>patch({actual:e.target.value})}
              placeholder={t("예) 첫 화면에 배송비 조건 추가", "e.g. Show shipping fees above the fold")} />
          </label>}
          <label>{t("적용 조건", "Timing and other changes")}
            <select required value={form.when} onChange={e=>patch({when:e.target.value})}>
              <option value="">{t("선택하세요", "Select")}</option>
              {timings.map(k=><option key={k} value={k}>{timingLabel(k,t)}</option>)}
            </select>
          </label>
          {form.when === "partial" && <label>{t("변경일", "Change date")}
            <input type="date" required min={period.start} max={period.end} value={form.day}
              onChange={e=>patch({day:e.target.value})}/>
          </label>}
        </>
      )}
      {replacing && <small>{t("저장하면 이 계획에 연결한 이전 대조 결과를 교체해요.", "Saving replaces the comparison attached to this plan.")}</small>}
      {form.status && <small>{form.status === "skipped" || (form.when && form.when !== "whole")
        ? t("기록은 남고 시도 집계에서는 제외돼요.", "Kept in history, excluded from patterns.")
        : current ? t("이 비교의 집계값만 함께 보관해요.", "Only aggregates for this comparison are retained.")
          : t("다음 주 리포트를 열고 결과를 연결하세요.", "Attach the results when you open the next report.")}</small>}
      {warning && <p role="alert" tabIndex={-1} ref={focusNotice}>{warning}</p>}
      <div className={c.buttons}>
        <button type="submit" className={s.primary} disabled={!form.status}>{t("실행 기록 저장", "Save change record")}</button>
        <button type="button" className={s.link} onClick={()=>{set(null);notify(true);}}>{t("취소","Cancel")}</button>
      </div>
    </form>
  );
}

export function watchLabel(key, t, metric) {
  return {
    hook: t("노출당 3초 조회", "3-second rate"),
    hold: t("3초 조회 대비 ThruPlay", "ThruPlay per 3-second play"),
    ctr: t("클릭률", "CTR"),
    perClick: t("클릭 대비 " + metric, metric + " per click"),
    arrival: t("클릭 대비 랜딩 조회", "Landing views per click"),
    cpm: t("노출 1천 회 비용", "CPM"),
    cpc: t("클릭당 비용", "CPC"),
  }[key];
}

function summary(group, t, compact = false) {
  const { total, observedLower:lower, observedHigher:higher, mixed } = group;
  const other = total - lower - higher;
  return [
    kindLabel(group.kind,t), !compact && modeLabel(group.trials[0],t),
    t(total + "회 중 " + lower + "회 단가 하락", "Lower unit cost in " + lower + " of " + total),
    higher ? t("상승 " + higher + "회", higher + " higher") : "",
    other ? t("보합 " + other + "회", other + " flat") : "",
    mixed ? t("지표 엇갈림 " + mixed + "회", mixed + " with conflicting signals") : "",
  ].filter(Boolean).join(" · ");
}

function ContextLine({ group, unchanged, t }) {
  if (group.mode !== "week" || !unchanged || unchanged.period.end >= group.trials[0].period.start) return null;
  const period = unchanged.period.start.slice(5).replace("-", "/");
  return <span className={c.unchanged}>
    {t("안 바꾼 주(" + period + " 시작) 단가 ", "Unchanged week from " + period + " · ")}{percent(unchanged.delta)}
  </span>;
}

export function AttemptLink({ history, row, seen }) {
  const { t, show } = useLab();
  const group = history.groups.find(g => g.trials.some(i => i.row.id === row.id &&
    sameObservation(i.seen,seen)));
  return (
    <div className={c.summary}>
      {group && <small>{summary(group,t,true)}<ContextLine group={group} unchanged={history.unchanged} t={t}/></small>}
      <button className={s.link} onClick={()=>show({screen:"journal",reviewId:row.id})}>
        {t("시도 기록 보기", "Review attempts")}
      </button>
    </div>
  );
}

function WeekLine({ item }) {
  const { t } = useLab();
  const { row, entry, period, reason, seen, before, after, delta, direction } = item;
  const money = v => reviewMoney(v,row.currency);
  const watch = row.week.watch;
  const fmt = ["cpm","cpc"].includes(watch) ? money : rate;
  return (
    <li>
      <div>
        <small>{period.start} – {period.end}{seen && " · " + modeLabel(item,t)}</small>
        <b>{statusLabel(entry?.status,t)}{entry?.kind && " · " + kindLabel(entry.kind,t)}</b>
        <span>{entry?.status === "skipped" && t("미실행 계획 · ", "Unapplied · ")}{entry?.status === "changed" ? entry.actual : row.testCopy || row.proposal || row.note || row.action}</span>
        {entry?.status === "changed" && <small>{t("원래 계획 · ","Plan · ")}{row.testCopy || row.proposal || row.note || row.action}</small>}
      </div>
      <div>
        {seen && <>
          <b>{money(before)} → {money(after)}　{percent(delta)}</b>
          <span>{row.metric} {number(seen.before[1],2)} → {number(seen.after[1],2)} · {t("지출 ", "Spend ")}{money(seen.before[0])} → {money(seen.after[0])}</span>
          {seen.signal && <span>{watchLabel(watch,t,row.metric)} {fmt(seen.signal[0])} → {fmt(seen.signal[1])}</span>}
          {seen.perClick && (direction === "mixed" || entry.kind === "landing") && (
            <span>{watchLabel("perClick",t,row.metric)} {rate(seen.perClick[0])} → {rate(seen.perClick[1])}</span>
          )}
        </>}
        {reason && <small>{t("집계 제외 · ","Excluded · ")}{reasonLabel(reason,t)} {entry?.day}</small>}
        {direction === "mixed" && <small>{reasonLabel("tradeoff",t)}</small>}
      </div>
    </li>
  );
}

export function AttemptHistory({ records, selected }) {
  const { t } = useLab();
  const [choice, select] = useState("");
  const rows = records.filter(r => r.week && !r.demo);
  if (!rows.length) return null;
  const options = new Map(rows.map(r=>[attemptScope(r),r]));
  const current = options.get(choice) || rows.find(r=>r.id === selected) || rows.find(r=>r.attempt) || rows[0];
  const { items, groups, eligible, unchanged } = historyFor(rows,current);
  const title = row => [row.week.network === "google" ? "Google" : "Meta", row.scope, row.metric,
    row.week.account, row.currency, watchLabel(row.week.watch,t,row.metric)].filter(Boolean).join(" · ");
  return (
    <section className={c.history} aria-label={t("내 광고의 시도 기록","My ad history")}>
      {options.size > 1 ? <label>{t("시도 기록 대상","Ad history")}
        <select value={attemptScope(current)} onChange={e=>select(e.target.value)}>
          {[...options].map(([scope,r])=><option key={scope} value={scope}>{title(r)} · {r.period.start}</option>)}
        </select>
      </label> : <b>{title(current)}</b>}
      <h2>{t("시도 기록 " + items.length + "건 · 집계 가능 " + eligible + "건",
        items.length + " records · " + eligible + " comparable")}</h2>
      <div aria-live="polite">
        {groups.length > 0 && (
          <div className={c.insight}>
            <b>{summary(groups[0],t)}</b>
            {(groups[0].trials[0].direction === "mixed" || groups[0].lower !== groups[0].total) &&
              <span>{groups[0].change}</span>}
            <ContextLine group={groups[0]} unchanged={unchanged} t={t}/>
            <span>{ideaFor(groups[0],current,t)}</span>
          </div>
        )}
        {groups.length > 1 && (
          <dl className={c.prior}>
            {groups.slice(1).map(group=>(
              <div key={group.key}>
                <dt>{group.change}</dt>
                <dd>{summary(group,t)}</dd>
              </div>
            ))}
          </dl>
        )}
        {!eligible && <span>{t("한 가지만 바꾼 주에 리포트를 연결하면 단가 변화를 모아 볼 수 있어요.",
          "Attach results for a week with just one change to start comparing.")}</span>}
      </div>
      <small>{t("같은 광고에서 변경 항목·내용과 비교 방식이 일치할 때만 모아요. 단가 하락 중 다른 지표가 나빠진 경우도 있어요. 변경 효과는 미확인이에요.",
        "Grouped by ad, change type, exact change and comparison. Unit cost can fall while other metrics worsen. These observations cannot prove causality.")}</small>
      <ol>{items.map(item=><WeekLine key={item.row.id} item={item}/>)}</ol>
    </section>
  );
}
