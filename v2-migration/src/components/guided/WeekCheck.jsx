"use client";
import { cloneElement, useEffect, useState } from "react";
import { Check, CircleHelp, CalendarPlus, Bookmark, ArrowRight } from "lucide-react";
import VariantCheck from "./VariantCheck";
import { planBaseline, persistPlan, removeDraft } from "@/lib/planDraft";
import DraftStatus from "./DraftStatus";
import { missingDates } from "@/lib/reportDays";
import { addDays } from "@/lib/budgetPlanner/plannerStats";
import { queryForNote, queryKeys } from "@/lib/weeklyDecision";
import { nextWindow, matchWeek, calendarEvent } from "@/lib/weeklyLoop";
import { PlanText, WeeklyOutcome } from "./WeeklyReview";
import w from "./WeeklyReview.module.css";
import { useLab, rate, jump, focusNotice } from "./labState";
import { useJourney, useReportEvent } from "./LibraryPlus";
import { AttemptEditor, watchLabel } from "./AttemptPanel";
import { historyFor } from "@/lib/adAttempts";
import { useRecords, saveDiscovery, saveAttempt, useRecordWarning } from "./Journal";
import s from "./Learning.module.css";
import c from "./FirstRun.module.css";

const dates = ({ start, end }) => start + " – " + end;
const label = (v, t) => v || t("파일 전체", "All rows");

const reviewLabel = (x) =>
  [x.week.network === "google" ? "Google" : "Meta", x.period.end, x.scope, x.testCopy, x.note].filter(Boolean).join(" · ");

export function Returning({ record, records, children }) {
  const { t, show, update } = useLab();
  const window = nextWindow(record.period);
  return (
    <div className={c.returning}>
      <div>
        {records.length > 1 && (
          <label>
            {t("이어서 확인할 시행안", "Saved plan")}
            <select value={record.id} onChange={(e) => update({ reviewId: e.target.value })}>
              {records.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {reviewLabel(entry)}
                </option>
              ))}
            </select>
          </label>
        )}
        <PlanText record={record} fallback />
        <AttemptEditor key={record.id} row={record} save={saveAttempt}
          item={historyFor(records,record).items.find(i=>i.row.id===record.id)} />
        <p>
          {dates(window)} ·{" "}
          {t(
            record.week.segment
              ? (record.week.network === "google" ? "구글 광고 · 기기별 " : "메타 광고 · 게재 위치별 ") +
                  record.week.segment +
                  " 포함. 같은 계정에서 원본과 새 광고 ID를 함께 받으세요."
              : "같은 계정·같은 성과 기준으로 이 기간을 내보내세요.",
            record.week.segment
              ? "Include " + record.week.segment + " and both ad IDs in the same export."
              : "Use the same account and outcome for these dates.",
          )}
        </p>
        <button className={s.link} onClick={() => show({screen:"journal",reviewId:record.id})}>
          {t("시도 기록 · 기준 관리", "Attempts and saved reviews")}
        </button>
      </div>
      {children}
    </div>
  );
}

export function SaveWeek({ ctx, defaultNote = "", draftBase = defaultNote, watch = null }) {
  const { t, fmt, pending } = ctx;
  const base = planBaseline(ctx, ctx.state.brief ? ctx.state.reviewSegment : "", watch);
  const unreadable = useRecordWarning();
  const { screen, href } = useLab(),
    track = useJourney();
  const [note, edit] = useState(ctx.state.weekDraft?.base === draftBase ? ctx.state.weekDraft.value : defaultNote),
    [error, fail] = useState(false);
  const records = useRecords();
  if (!base)
    return (
      <p className={c.caution} role="alert">
        {t(
          "날짜별로 대상 하나의 지출과 성과가 한 줄씩 필요해요. 캠페인·광고 세트 ID와 같은 날의 이름이 일치하는지 확인하고, 추가 분류를 풀어 ID와 통화를 포함해 주세요.",
          "Use one row per item and period with spend, results, IDs and currency. Check campaign and ad set IDs and same-day names. Remove extra breakdowns.",
        )}
      </p>
    );
  const { period, metric, week } = base;
  const window = nextWindow(period);
  const reduction = week.reduction;
  const custom = reduction ? null : week.target;
  const goal = reduction ? week.target : null;
  watch = week.watch;
  const watched = watch && [week.segment, watchLabel(watch, t, metric)].filter(Boolean).join(" · ");
  const display = watch === "cpm" || watch === "cpc" ? fmt : rate;
  const question =
    watched && week.baseline != null && !goal && !(custom > 0)
      ? t(
          "‘" +
            label(week.name, t) +
            "’의 " +
            watched +
            "(" +
            display(week.baseline) +
            ")과 건당 비용이 함께 개선됐을까요?",
          "Did " +
            watched +
            " (" +
            display(week.baseline) +
            ") and cost per result improve for " +
            label(week.name, t) +
            "?",
        )
      : custom > 0
        ? t(
            "‘" + label(week.name, t) + "’의 " + metric + "당 비용이 목표인 " + fmt(custom) + " 이하인가요?",
            "Did " + label(week.name, t) + " meet the target cost of " + fmt(custom) + " per " + metric + "?",
          )
        : goal
          ? t(
              "‘" +
                label(week.name, t) +
                "’의 " +
                metric +
                "당 비용을 " +
                reduction +
                "% 낮췄을까요? 목표는 " +
                fmt(goal) +
                " 이하예요.",
              "Did " +
                label(week.name, t) +
                " cut cost per " +
                metric +
                " by " +
                reduction +
                "%? Target " +
                fmt(goal) +
                " or less.",
            )
          : base.cpa > 0
            ? t(
                "‘" + label(week.name, t) + "’의 " + metric + "당 비용이 " + fmt(base.cpa) + "보다 낮아질까요?",
                "Will " + label(week.name, t) + " fall below " + fmt(base.cpa) + " per " + metric + "?",
              )
            : t(
                "‘" + label(week.name, t) + "’에서 다음 7일에는 " + metric + " 성과가 잡힐까요?",
                "Will " + label(week.name, t) + " record " + metric + " over the next seven days?",
              );
  const record = {
    ...base, week: queryForNote(week, note), action: question, note,
    ...(ctx.state.brief && {
      proposal: ctx.state.brief,
      testCopy: ctx.state.draft?.trim() || "",
    }),
  };
  const sameScope = records.filter(
    (x) =>
      x.week &&
      x.period?.end === period.end &&
      x.period.start === period.start &&
      x.demo === record.demo &&
      x.week.account === record.week.account &&
      x.week.network === record.week.network &&
      x.week.adId === record.week.adId &&
      (x.week.segment || "") === (record.week.segment || "") &&
      x.week.group === record.week.group &&
      x.week.key === record.week.key &&
      x.currency === record.currency &&
      x.week.attribution === record.week.attribution,
  );
  const old = sameScope.find(
    (x) =>
      x.note === record.note &&
      (x.week.campaignId || "") === (week.campaignId || "") &&
      (week.campaignId || (x.week.campaign || "") === (week.campaign || "")) &&
      (x.week.adSet || "") === (week.adSet || "") &&
      (x.proposal || "") === (record.proposal || "") &&
      x.action === record.action &&
      x.cost === record.cost &&
      x.result === record.result &&
      ["clicks", "impressions", "landing", ...queryKeys].every(k => (x.week[k] ?? null) === (record.week[k] ?? null)) &&
      x.week.baseline === record.week.baseline &&
      x.week.watch === record.week.watch &&
      x.week.target === record.week.target,
  );
  function save() {
    try {
      saveDiscovery({ ...record, saved: new Date().toLocaleDateString(t("ko-KR", "en-US")) });
      fail(false);
      if (ctx.state.autoDraft || ctx.state.dirtyPlan) {
        const cleared = removeDraft(ctx.state.autoDraft);
        ctx.patch({ dirtyPlan: false, autoDraft: undefined, retainedDraft: !cleared });
      }
      jump("[data-week-saved]");
      track("week_check_saved", record.week.adId ? "ad_id" : "review");
    } catch {
      fail(true);
    }
  }
  const reminder = addDays(period.end, 8);
  const today = new Date().toLocaleDateString("sv-SE");
  return (
    <section className={c.save}>
      <div className={c.row}>
        <b className={c.eyebrow} role="status">
          {old ? <Check size={17} /> : <Bookmark size={17} />}
          {old
            ? t("이 브라우저에 기준 저장됨", "Saved in this browser")
            : t("다음 7일에 확인할 질문", "A question for next week")}
        </b>
        <small>{dates(window)}</small>
      </div>
      <h3 tabIndex={-1} data-week-saved={old ? "" : undefined}>
        {old?.action || question}
      </h3>
      {old ? (
        <>
          <PlanText record={old} saved />
          {ctx.state.retainedDraft && (
            <p role="status">
              {t(
                "기준은 저장했어요. 다른 탭의 변경 또는 저장소 문제로 임시본도 남아 있어요.",
                "Review saved. Another edit or a storage error left a draft.",
              )}
            </p>
          )}
          <p>
            {t(
              "광고 관리자에서 위 7일을 선택해 같은 열로 내보내세요. 다시 방문해 CSV를 열면 지난 단가와 비교해요.",
              "Export these seven days with the same columns. Open the CSV here to compare.",
            )}
          </p>
          {record.week.query && <p>{t("같은 7일의 검색어 CSV도 받으세요. 지난 검색어의 전환을 다시 확인할 수 있어요.",
            "Also export search terms for the same seven days to check the selected query.")}</p>}
          {watch && record.week.adId && (
            <p>
              {t(
                "새 버전을 시험하면 원본과 새 광고의 ID, 광고그룹 또는 광고 세트, 캠페인을 모두 포함해 주세요. 같은 7일의 두 광고를 직접 대조할 수 있어요.",
                "For a variant test, include both ad IDs, campaign and ad group or set for the same week.",
              )}
            </p>
          )}
          <div className={c.actions}>
            {reminder >= today && (
              <a className={s.link} download="check-meta.ics" href={calendarEvent(old, location.origin + href("/"), t)}>
                <CalendarPlus size={16} />
                {reminder} {t("캘린더 일정 받기", "Download calendar event")}
              </a>
            )}
            <button className={s.link} onClick={() => screen("journal")}>
              {t("기준 확인·삭제", "View or delete")}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            {t(
              "비교 기준을 저장하면 대상 이름·ID, 기간, 집계값과 메모가 이 브라우저에 남아요.",
              "Open your next CSV to compare. Names, IDs, dates, aggregates and note stay in this browser.",
            )}
          </p>
          {record.week.query && <small>
            {t("‘" + record.week.query + "’의 클릭·전환 합계도 저장해요. 메모에서 이 검색어를 지우면 제외돼요.",
              "Also saving click and conversion totals for “" + record.week.query + "”. Remove it from the note to exclude it.")}
          </small>}
          <DraftStatus ctx={ctx} />
          <div className={c.actions}>
            <textarea
              rows={3}
              aria-label={t("이번에 해볼 일", "What you will try")}
              value={note}
              placeholder={t("메모 선택 · 예) 노출 위치 확인", "Optional note, e.g. check placements")}
              onChange={(e) => {
                const value = e.target.value;
                edit(value);
                ctx.patch(
                  persistPlan(
                    ctx,
                    { weekDraft: { base: draftBase, value } },
                    {
                      ...ctx.state.autoDraft,
                      base,
                      network: week.network,
                      name: week.name,
                      defaultNote: draftBase,
                    },
                    "save",
                  ),
                );
              }}
            />
            {sameScope.length > 0 && (
              <small>
                {t(
                  "이전 기준은 유지하고 이번 시행안을 별도로 저장해요.",
                  "This plan will be saved separately. Earlier entries stay intact.",
                )}
              </small>
            )}
            <button className={s.primary} onClick={save}>
              {pending.sampleUpload
                ? t("실습 기준 저장", "Save practice baseline")
                : t("다음 주 비교 저장", "Save for next week")}
              <ArrowRight size={16} />
            </button>
          </div>
          {error && (
            <p role="alert" ref={focusNotice} tabIndex={-1}>
              {unreadable
                ? t(
                    "기존 기록을 읽지 못해 저장할 수 없어요. 이전 기록은 덮어쓰지 않았어요. 지금 메모를 복사해 두세요.",
                    "The journal is unreadable. Existing data is intact. Copy your note before leaving.",
                  )
                : t(
                    "저장할 수 없어요. 브라우저 저장 설정과 남은 공간을 확인하세요. 메모는 그대로예요.",
                    "Check browser storage permissions and space. Your note is intact.",
                  )}
            </p>
          )}
        </>
      )}
    </section>
  );
}

function mismatchText(result, t) {
  const {reason, missing, absent} = result;
  if (reason === "gaps" && missing?.length) {
    const scope = result.filtered ? t("선택한 성과 범위","Selected outcome") : t("파일 전체","Whole report");
    const n = 7-missing.length;
    const whole = absent.length===missing.length;
    return (whole ? scope : t("해당 대상","Saved item")) + " " +
      t(n + "/7일 · 빠진 날짜 ", n + "/7 days · missing ") + missingDates(missing,t) +
      (absent.length && !whole ? " (" + scope + " " + missingDates(absent,t) + ")" : "") +
      t(whole ? ". 일별로 7일을 다시 받으세요." : ". 광고와 분류 필터를 확인하세요.",
        whole ? ". Export all seven days by date." : ". Check ad and segment filters.");
  }
  const reasons = t(
    {
      segment: "저장한 기기 또는 게재 위치가 빠졌어요.",
      network: "메타와 구글은 따로 비교해요.",
      currency: "통화가 달라요.",
      account: "계정이 다르거나 계정 열이 빠졌어요.",
      attribution: "기여 설정이 달라요.",
      goal: "성과 종류가 달라요.",
      level: "지난번과 같은 보고서 단위로 받아주세요.",
      dates: "대조할 날짜가 달라요.",
      gaps: "해당 대상에 빠진 날짜가 있어요.",
      entity: "지난번 광고의 ID나 이름을 찾지 못했어요.",
      campaignName: "광고 ID는 같지만 저장한 캠페인 ID가 없고 캠페인명이 일치하지 않아요. 기준 주와 다음 주에 캠페인 ID를 포함해 다시 비교하세요.",
      campaignId: "광고 ID는 같지만 캠페인 ID가 다르거나 빠져 있어요.",
      adSet: "광고 ID는 같지만 광고 세트 ID나 이름이 다르거나 빠져 있어요.",
      identityConflict: "같은 광고의 캠페인·광고 세트 ID 또는 같은 날의 이름이 충돌해요. 원본에서 확인하세요.",
      ambiguous: "같은 이름이 여러 행에 있어요. 광고 ID를 포함해 주세요.",
      missing: "지출 또는 성과가 비어 있어요.",
      early: "아직 다음 기간의 자료가 없어요.",
    },
    {
      segment: "The saved device or placement is missing.",
      network: "Meta and Google Ads are compared separately.",
      currency: "Currency changed.",
      account: "Account missing or changed.",
      attribution: "Attribution changed.",
      goal: "Outcome changed.",
      level: "Use the previous reporting level.",
      dates: "Dates do not match.",
      gaps: "Dates are missing for this item.",
      entity: "Previous ID or name not found.",
      campaignName: "The ad ID matches, but no campaign ID was saved and the campaign name does not match. Include campaign IDs for both weeks and compare again.",
      campaignId: "The ad ID matches, but the campaign ID changed or is missing.",
      adSet: "The ad ID matches, but the ad set ID or name changed or is missing.",
      identityConflict: "Check the source for conflicting campaign or ad set IDs or different names on the same day for this ad.",
      ambiguous: "Duplicate names. Include IDs.",
      missing: "Missing cost or results.",
      early: "The next week is not included yet.",
    },
  );
  return reasons[reason];
}

function Comparison({ record, result, pending, titles, view, retry }) {
  useReportEvent(pending.parsed, "week_check_compared", result.needsConfirmation ? "confirmed" : "matched");
  return <WeeklyComparison record={record} result={result} titles={titles} view={view} source={pending.parsed} retry={retry} />;
}

export function WeeklyComparison({ record, result, titles, view, source, retry }) {
  return (
    <div className={w.review}>
      {!record.demo && <PlanText record={record} heading />}
      <VariantCheck key={record.id} record={record} result={result} initialId={record.demo ? result.variants[0]?.adId :
        result.variants.find(v => v.adId === record.attempt?.seen?.peer)?.adId || ""}>
        {(variant) => (
          <WeeklyOutcome
            key={variant?.adId || "original"}
            record={record}
            result={result}
            variant={variant}
            view={view}
            source={source}
            retry={retry}
            titles={titles}
            watchLabel={watchLabel}
            SaveWeek={SaveWeek}
          />
        )}
      </VariantCheck>
    </div>
  );
}
export function WeekResult({ ctx, children = null }) {
  const { t, pending, view } = ctx;
  const records = useRecords().filter((x) => x.week && x.demo === !!pending.sampleUpload);
  const [selected, select] = useState(pending.requestedReview || "");
  const [accepted, confirm] = useState(null);
  const [dismissed, hide] = useState(null);
  useEffect(() => {
    if (pending.requestedReview) jump("[data-comparison-heading]");
  }, [pending.parsed, pending.requestedReview]);
  const list = records
    .filter((x) => pending.requestedReview || x.period.end !== view.source.end)
    .map((record) => ({ record, result: matchWeek(record, view) }));
  const chosen = list.find((x) => x.record.id === selected) || list.find((x) => !x.result.reason) || list[0];
  if (!chosen) return children;
  if (dismissed === pending.parsed)
    return (
      <>
        <button
          className={s.link}
          onClick={() => {
            hide(null);
            jump("[data-comparison-heading]");
          }}
        >
          {t("지난 질문 대조로 돌아가기", "Return to comparison")}
        </button>
        {children}
      </>
    );
  const { record, result } = chosen;
  const retry = ctx.replaceFile && cloneElement(ctx.replaceFile, { reviewId: record.id, style: result.reason ? s.link : s.primary },
    t("비교 파일 다시 열기", "Retry comparison file"));
  const ok =
    !result.needsConfirmation ||
    (accepted?.id === record.id &&
      accepted.file === pending.parsed &&
      accepted.metric === view.source.key &&
      accepted.mapping === view.source.mapping);
  return (
    <>
      <section className={c.follow}>
        {list.length > 1 && (
          <label>
            {t("저장한 질문", "Saved check")}{" "}
            <select
              value={record.id}
              onChange={(e) => {
                select(e.target.value);
                confirm(null);
              }}
            >
              {list.map(({ record: x }) => (
                <option key={x.id} value={x.id}>
                  {reviewLabel(x)}
                </option>
              ))}
            </select>
          </label>
        )}
        {result.reason ? (
          <div className={c.caution}>
            <b role="alert" tabIndex={-1} data-comparison-heading="">
              {t("지난 질문과 바로 비교할 수 없어요", "Previous check unavailable")} · {mismatchText(result, t)}
            </b>
            <p>
              {record.scope} · {dates(nextWindow(record.period))} · {record.metric}.{" "}
              {t("아래는 지금 파일만 분석한 결과예요.", "Current file only below.")}
            </p>
            {retry}
          </div>
        ) : ok ? (
          <Comparison key={record.id} view={view} titles={ctx.names} result={result} record={record} pending={pending} retry={retry} />
        ) : (
          <div className={c.caution}>
            <b className={c.eyebrow}>
              <CircleHelp size={16} />
              {t("지난번에 저장한 질문이 있어요", "Saved question")}
            </b>
            <h3 tabIndex={-1} data-comparison-heading="">
              {record.action}
            </h3>
            <PlanText record={record} />
            <p>
              {record.scope} · {dates(result.window)}
            </p>
            <p>
              {t(
                "파일만으로 동일 대상을 확정할 수 없어요. 같은 광고 계정, 대상, 필터로 받은 파일일 때만 비교하세요.",
                "Identity cannot be verified. Compare only if the account, item and filters match.",
              )}
            </p>
            <div className={c.actions}>
              <button
                className={s.primary}
                onClick={() => {
                  confirm({
                    id: record.id,
                    file: pending.parsed,
                    metric: view.source.key,
                    mapping: view.source.mapping,
                  });
                  jump("[data-comparison-heading]");
                }}
              >
                {t("같은 대상이에요. 비교하기", "Same scope, compare")}
              </button>
              <button
                className={s.link}
                onClick={() => {
                  hide(pending.parsed);
                  jump("[data-review-heading]");
                }}
              >
                {t("이번 파일만 보기", "Use this file only")}
              </button>
            </div>
          </div>
        )}
        {ok && !result.reason && children && (
          <button
            className={s.link}
            onClick={() => {
              hide(pending.parsed);
              jump("[data-review-heading]");
            }}
          >
            {t("이번 파일 새로 분석하기", "Analyze new report separately")}
          </button>
        )}
      </section>
      {result.reason && children}
    </>
  );
}
