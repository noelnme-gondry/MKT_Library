"use client";
import { ComparisonInk } from "./VisualEvidence";
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  FileSpreadsheet,
  ChevronRight,
  ChevronDown,
  BarChart3,
  FileDown,
  CalendarRange,
  ArrowLeft,
} from "lucide-react";
import { useAppStore } from "@/store/useDataStore";
import { hasPurchasedAccess, SUBSCRIPTION } from "@/lib/subscription/entitlement";
import { runGatedDownload } from "@/lib/subscription/downloadTelemetry";
import { rememberPaymentReturn } from "@/lib/subscription/paymentReturnPath";
import { firstRead, practice } from "@/lib/metaFirst";
import { inspectMeta } from "@/lib/metaReport";
import { candidates } from "@/lib/discovery";
import {
  evidence,
  exclusion,
  meetingLabels,
  meetingMetrics,
  meetingPeriods,
  reviewLabels,
  scenarios,
  supplement,
  weeklyHistory,
  reviewExceptions,
} from "@/lib/weeklyReviewPlus";
import { number, percent } from "./context";
import { useLab } from "./labState";
import { useJourney } from "./LibraryPlus";
import s from "./Learning.module.css";
import d from "./Plus.module.css";
import { MonitorEntry } from "./MonitorEntry";

export function ReviewMenu({ ctx, steps, go, page, replaceFile }) {
  const { t, pending, mix, view, groups } = ctx;
  const choices = [...steps];
  if (!view.source.google&&groups.length > 1) choices.splice(1, 0, ["compare", t("전체 비교", "Compare")]);
  if (mix) choices.splice(-1, 0, ["mix", t("예산 실험", "Budget")]);
  if (!view.source.google&&view.days.length) choices.splice(-1, 0, ["history", t("추이", "History")]);
  return (
    <>
      {replaceFile&&<div className={d.shortcuts}>
        {pending.sampleUpload ? (
          <b>{t("같은 질문을 내 광고에도 해보세요.", "Check your own ads too.")}</b>
        ) : (
          <span>{t("같은 파일로 바로 열기", "Explore this file")}</span>
        )}
        {replaceFile}
      </div>}
      <div className={d.menu} role="group" aria-label={t("원하는 분석 바로 열기", "Jump to any analysis")}>
        {choices.map(([id, label]) => (
          <button key={id} aria-current={page === id ? "step" : undefined} onClick={() => go(id)}>
            {label}
          </button>
        ))}
        {!view.source.google&&(!ctx.coach||view.days.length>0&&view.source.ready)&&<MonitorEntry/>}
        {!view.source.google&&<button
          className={d.reportLink}
          aria-current={page === "brief" ? "step" : undefined}
          onClick={() => go("brief")}
        >
          <FileSpreadsheet size={16} />
          {t("회의 보고서", "Report")}
        </button>}
      </div>
      {!ctx.coach&&page==="find"&&<MonitorEntry view={view}/>}
    </>
  );
}

export function Guard({ ctx }) {
  const { g, t, view, fmt, proof } = ctx;
  const without = exclusion(view, g);
  const high = proof.status === "higher",
    low = proof.status === "lower";
  const warning = proof.one || proof.flips?.length || g.partial || proof.status === "zero";
  const message = proof.one
    ? t(
        "성과가 한 건 더 잡히면 단가 차이가 사라지거나 방향이 바뀌어요. 집계가 끝난 뒤에 비교하세요.",
        "One additional reported outcome can reverse or erase the gap. Recheck after attribution settles.",
      )
    : proof.flips?.length
      ? t(
          proof.flips[0].date +
            "와 직전 주 같은 요일을 빼면 결론이 달라져요. 예산을 바꾸기 전에 해당 날짜를 확인하세요.",
          "Removing " + proof.flips[0].date + " and the prior weekday changes the conclusion. Check that date first.",
        )
      : g.partial
        ? t(
            "빠진 날짜는 0으로 채우지 않았어요. 게재 기간을 확인하세요.",
            "Missing dates were not filled with zero. Check delivery.",
          )
        : proof.status === "zero"
          ? t("성과 0건은 단가를 계산할 수 없어요. 결과 기준과 전환 집계 지연을 확인하세요.", "Unit cost is undefined with zero outcomes. Check the goal and reporting delay.")
          : without && (high || low)
            ? t(
                "이 대상을 양쪽에서 빼면 나머지 전체 단가는 " +
                  fmt(without.a) +
                  " → " +
                  fmt(without.b) +
                  " (" +
                  percent(without.delta) +
                  ")예요.",
                "Without this group the rest moves from " +
                  fmt(without.a) +
                  " to " +
                  fmt(without.b) +
                  " (" +
                  percent(without.delta) +
                  ").",
              )
            : null;
  if (!message) return null;
  return (
    <p className={d.guard} data-warning={warning ? "yes" : "no"}>
      {message}
    </p>
  );
}

export function ExceptionNotice({ ctx }) {
  const { groups, t, fmt, choose, view } = ctx;
  const { zero, partial, spend } = reviewExceptions(groups);
  if (groups.length < 2 || (!zero.length && !partial.length)) return null;
  return (
    <details className={d.guard} data-warning="yes">
      <summary>
        {zero.length > 0 &&
          t(
            "성과 0건인 대상 " + zero.length + "개에 " + fmt(spend) + " 지출",
            fmt(spend) + " spent across " + zero.length + " groups with zero results",
          )}
        {!!zero.length && !!partial.length && " · "}
        {partial.length > 0 &&
          t("날짜가 빠진 대상 " + partial.length + "개", partial.length + " groups with missing dates")}
      </summary>
      <p>
        {t(
          "건당 비용의 변화율을 계산하기 어려워요. 집행한 날짜와 집계 지연을 먼저 확인하세요.",
          "Check delivery dates and conversion lag before comparing cost per result.",
        )}
      </p>
      {partial.length > 0 && (
        <small>
          {t(
            "전체 합계는 파일에 있는 행만 더했어요. 일부 광고의 게재 기간이 다를 수 있어요.",
            "Totals use reported rows only. Delivery periods can differ.",
          )}
        </small>
      )}
      {[...zero, ...partial].slice(0, 8).map((x) => (
        <div key={x.id}>
          <button className={s.link} disabled={x.b.cost == null} onClick={() => choose(x)}>
            {x.name || x.code} · {x.partial ? t("일부 기간", "Partial period") : t("성과 0건", "Zero results")} ·{" "}
            {view.pair ? t("최근 7일 ", "Latest week ") : ""}
            {fmt(x.b.cost)}
          </button>
        </div>
      ))}
      {zero.length + partial.length > 8 && (
        <button className={s.link} onClick={() => ctx.go("compare")}>
          {t("전체 비교에서 확인하기", "See all groups")}
        </button>
      )}
    </details>
  );
}

function ReportRange({ period }) {
  return <>{period.currentLabel} · <span className={d.reportDates}>{period.current}</span></>;
}

function GroupTable({ ctx, period }) {
  const { t, view, groups, g, fmt, choose } = ctx;
  const compact = !!period;
  const names = reviewLabels(t);
  const [query, setQuery] = useState("");
  const [limit, more] = useState(12);
  const [sort, setSort] = useState("priority");
  const filtered = groups.filter((x) =>
    [x.parent, x.name, x.code].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const max = filtered.reduce((value,x)=>Math.max(value,x.b.cost||0,view.pair&&!x.partial?x.a.cost||0:0),0);
  if (sort === "cost") filtered.sort((x, y) => (y.b.cost ?? -1) - (x.b.cost ?? -1));
  if (sort === "drop") filtered.sort((x, y) => (y.delta ?? -Infinity) - (x.delta ?? -Infinity));
  return (
    <>
      {!compact && (
        <div className={d.tableTools}>
          <input
            aria-label={t("광고 검색", "Find ads")}
            placeholder={t("이름이나 ID 검색", "Filter by name or ID")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label={t("정렬", "Sort")} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="priority">{t("우선순위", "Review order")}</option>
            <option value="cost">{t("지출 큰 순", "Highest spend")}</option>
            <option value="drop">{t("단가 상승률 순", "Cost increase")}</option>
          </select>
        </div>
      )}
      {compact && <b className={d.scope}><ReportRange period={period} /></b>}
      <div className={d.rank}>
        <div className={d.row}>
          <span>{t("대상", "Group")}</span>
          <span>{t("지출", "Spend")}{view.pair&&<small>{t("전주 / 최근","Prior / latest")}</small>}</span>
          <span>{t("건당 비용", "Unit cost")}</span>
          <span>{period?.changeLabel ?? (view.pair ? t("전주 대비", "vs prior") : t("나머지 대비", "vs peers"))}</span>
        </div>
        {filtered.slice(0, compact ? 5 : limit).map((x) => {
          const status = evidence(view, x).status;
          const name = [x.parent, x.name, x.code].filter(Boolean).join(" / ") || t("전체", "All");
          return (
            <button
              key={x.id}
              disabled={x.b.cost == null}
              className={d.row}
              aria-pressed={g.id === x.id}
              onClick={() => choose(x)}
            >
              <span>
                <b>{name}</b>
                <small>{compact && view.source.label + " " + number(x.b.result, 2) + " · "}{names[status]}</small>
              </span>
              <span>{fmt(x.b.cost)}<ComparisonInk x={view.pair&&!x.partial?x.a.cost:null} y={x.b.cost} max={max}/></span>
              <span>{fmt(x.b.cpa)}</span>
              <b data-risk={x.delta > 0 ? "yes" : "no"}>{percent(x.delta)}</b>
            </button>
          );
        })}
        {!filtered.length && <p>{t("일치하는 대상이 없어요.", "No matching groups.")}</p>}
      </div>
      {!compact && filtered.length > limit && (
        <button className={s.link} onClick={() => more(limit + 20)}>
          {t("더 보기", "Show more")}
          <ChevronDown size={14} />
        </button>
      )}
    </>
  );
}

export function CompareAll({ ctx }) {
  const { groups, t, view, parts } = ctx;
  return (
    <div className={d.panel}>
      <h2>{t("어떤 광고부터 확인할까요?", "Which group needs a closer look?")}</h2>
      <p>
        {number(groups.length)}
        {t("개 대상 · 행을 선택하면 해당 대상의 분석으로 이동해요.", " groups · Select a row to open its evidence.")}
      </p>
      <GroupTable ctx={ctx} />
      <small>
        {parts
          ? t(
              "전체 건당 비용 변화에 기여한 금액 순서예요. 한 건이나 하루를 더 확인해야 하는 경우를 표시했어요.",
              "Ordered by contribution to the blended change. Sensitivity flags identify fragile estimates.",
            )
          : view.pair
            ? t(
                "이전 단가로 이번 성과를 냈을 때와의 지출 차이 순서예요. 비교가 어려운 대상은 따로 표시해요.",
                "Ranked by spend difference at the previous price. Incomplete comparisons are flagged.",
              )
            : t(
                "지출 비중과 성과 비중의 차이 순서예요. 기간 내 다른 대상과 비교합니다.",
                "Ranked by spend share less outcome share within the period.",
              )}
      </small>
    </div>
  );
}

export function Trend({ ctx }) {
  const { g, t, view, fmt, days } = ctx;
  const weeks = useMemo(() => weeklyHistory(view, g), [view, g]);
  const max = Math.max(1, ...weeks.map((x) => x.metrics?.cpa || 0));
  const first = days.find((x) => x.delta > 0);
  return (
    <div className={d.panel}>
      <h2>
        {g.partial || !days.some((x) => x.delta != null)
          ? t("같은 요일끼리 비교할 자료가 부족해요.", "Not enough matched days to compare unit costs.")
          : first
            ? t(
                "최근 7일 중 " + first.date + "에 처음으로 직전 같은 요일보다 비쌌어요.",
                "First higher matched day in the latest week: " + first.date,
              )
            : t("최근 7일의 비교 가능한 날에는 단가 상승이 없어요.", "No matched day shows higher unit cost.")}
      </h2>
      <p>
        {t(
          "파일의 마지막 날부터 7일씩 묶었어요. 지난주보다 높아진 첫날과 실제 변화가 시작된 날은 다를 수 있어요.",
          "Seven-day periods end on the last reported date. A first higher day does not identify the change date.",
        )}
      </p>
      <div className={d.weekly}>
        {weeks.map(({ start, end, metrics: m }) => (
          <div key={start}>
            <span>
              {start.slice(5)} – {end.slice(5)}
            </span>
            <div>
              <i style={{ width: ((m?.cpa || 0) * 100) / max + "%" }} />
            </div>
            <b>{m ? fmt(m.cpa) : t("누락", "Missing")}</b>
          </div>
        ))}
      </div>
      {days.map((x) => (
        <div className={d.history} key={x.date}>
          <span>{x.date}</span>
          <span>
            {fmt(x.a.cpa)} → {fmt(x.b.cpa)}
          </span>
          <b>{percent(x.delta)}</b>
        </div>
      ))}
      <small>
        {t(
          "최근 최대 12주입니다. 보고되지 않은 날은 누락으로 두고, 성과가 0건인 날의 단가는 —로 표시해요.",
          "Up to twelve weeks. Missing dates are flagged and undefined costs display a dash.",
        )}
      </small>
    </div>
  );
}

function MeetingMetrics({ ctx, period }) {
  const { t, view, g, fmt } = ctx;
  const compared = period.paired || period.peers;
  const labels = meetingLabels(g);
  const format = (row, key) => key === "result" ? number(row?.result, 2) : fmt(row?.[key]);
  return (
    <table className={d.meeting}>
      <caption>{period.paired ? t("주별 실적", "Weekly results") : <ReportRange period={period} />}</caption>
      <thead>
        <tr>
          <th scope="col">{t("지표", "Metric")}</th>
          {compared && <th scope="col">
            {period.referenceLabel}
            {period.previous && <span>{period.previous}</span>}
          </th>}
          <th scope="col">
            {period.paired ? period.currentLabel : t("선택 대상", "Selected group")}
            {period.paired && <span>{period.current}</span>}
          </th>
        </tr>
      </thead>
      <tbody>
        {labels && <tr>
          <th scope="row">{t("명칭", "Name")}</th>
          <td>{labels.prior}</td>
          <td>{labels.latest}</td>
        </tr>}
        {meetingMetrics(view.source,t).map(([label,key])=>(
          <tr key={key}>
            <th scope="row">{label}</th>
            {compared && <td>{format(g.a,key)}</td>}
            <td>{format(g.b,key)}</td>
          </tr>
        ))}
      </tbody>
      {compared && <tfoot>
        <tr>
          <th scope="row" colSpan={2}>{period.changeLabel}</th>
          <td>{percent(g.delta)}</td>
        </tr>
      </tfoot>}
    </table>
  );
}

export function Brief({ ctx }) {
  const { t, pending, g, groups, view, fmt, names, title, note, editNote, proof, go } = ctx;
  const { locale, href } = useLab(),
    track = useJourney();
  const [status, setStatus] = useState("");
  const entitlement = useAppStore((x) => x.entitlement);
  const paid = hasPurchasedAccess(entitlement);
  const price = SUBSCRIPTION.monthlyKrw.toLocaleString("en-US");
  const plans = scenarios(view, groups);
  const period = meetingPeriods(view, t);
  async function download(sample) {
    if (!paid && !sample) track("guided_pro_opened", "report");
    setStatus("busy");
    const result = await runGatedDownload({
      toolId: "home",
      locale,
      format: "xlsx",
      source: "guided_brief",
      free: sample,
      run: async () => {
        const { saveWeeklyBook } = await import("@/lib/weeklyWorkbook");
        if (sample) {
          const p = practice("daily", t),
            v = firstRead(inspectMeta(p.parsed, p, t)),
            list = candidates(v);
          saveWeeklyBook({
            view: v,
            groups: list,
            g: list[0],
            example: true,
            t,
            note: t("집계 지연을 확인하고 클릭률을 비교하세요.", "Check reporting lag and click rate."),
            headline: t("후기영상의 구매 건수가 줄었어요.", "Review video purchases fell."),
            labels: { ...names, CVR: t("클릭 대비 구매", "Purchases per click") },
          });
        } else {
          if (!hasPurchasedAccess(useAppStore.getState().entitlement)) return false;
          saveWeeklyBook({ view, groups, g, t, note, headline: title, labels: names, example: !!pending.sampleUpload });
        }
      },
    }).catch(() => "failed");
    setStatus(result);
  }
  const r = view.source;
  return (
    <div className={d.panel}>
      <div className={d.brief}>
        <header>
          <b>
            {pending.sampleUpload ? t("예시 보고서", "Practice report") : t("광고 성과 보고서", "Performance review")}
          </b>
        </header>
        <h2>{title}</h2>
        <p>
          {[g.parent, g.name, g.code].filter(Boolean).join(" / ") || t("전체", "All")} · {period.currentLabel} · {r.label} {number(g.b.result, 2)} ·{" "}
          {t("건당", "Unit cost")} {fmt(g.b.cpa)}
        </p>
        <MeetingMetrics ctx={ctx} period={period} />
        {proof.lead && (
          <p>
            {t("단가 차이를 가장 많이 설명하는 지표", "Largest factor")} · {names[proof.lead.id]}
          </p>
        )}
        <Guard ctx={ctx} />
        {groups.length > 1 && <GroupTable ctx={ctx} period={period} />}
        {groups.length > 5 && (
          <small>
            {t("상위 5개만 표시해요. 엑셀에는 전체가 포함돼요.", "Showing five. Workbook includes every group.")}
          </small>
        )}
        <label>
          {t("다음 회의에서 확인할 일", "Next meeting note")}
          <textarea rows={3} value={note} onChange={(e) => editNote(e.target.value)} />
        </label>
        <small>
          {t(
            "관측값을 비교한 결과입니다. 집계 지연과 기여 설정을 확인하세요.",
            "Observed differences only. Check lag and attribution.",
          )}
        </small>
      </div>
      <div className={d.offer}>
        <strong>
          {t(
            "광고 " + number(groups.length) + "개를 한 번에 정리한 엑셀",
            "Workbook covering " + number(groups.length) + (groups.length === 1 ? " group" : " groups"),
          )}
        </strong>
        <p>
          {t("회의 요약과 전체 비교표", "Meeting brief and comparisons")}
          {groups.some(
            (x) =>
              x.a?.cpa && x.b.cpa && !x.partial && ((x.a.clicks && x.b.clicks) || (x.a.impressions && x.b.impressions)),
          )
            ? t(", 지표별 분해", ", factor breakdown")
            : ""}
          {view.days.length && groups.some((x) => x.a?.cpa && x.b.cpa && !x.partial)
            ? t(", 요일별 검증", ", weekday checks")
            : ""}
          {plans.length ? t(", 금액을 바꾸면 예상 건수가 다시 계산되는 예산표", ", editable budget scenarios") : ""}
        </p>
        {!paid && (
          <p>
            {t("Pro 1개월 " + price + "원 · 자동 갱신 없음", "Pro · KRW " + price + " for one month · No auto-renewal")}
          </p>
        )}
        <div className={s.controls}>
          <button disabled={status === "busy"} className={s.primary} onClick={() => download(false)}>
            <FileDown size={16} />
            {paid ? t("엑셀로 받기", "Download workbook") : t("엑셀로 받기 · Pro", "Download workbook · Pro")}
          </button>
          <button disabled={status === "busy"} className={s.link} onClick={() => download(true)}>
            {t("무료 예시 엑셀 받기", "Free sample workbook")}
          </button>
        </div>
        <small>
          {t(
            "예시 파일은 고정된 연습 데이터로만 만들어요. 내 분석과 화면 검토는 계속 무료예요.",
            "The sample uses fixed practice data. On-screen review stays free.",
          )}
        </small>
        {status === "succeeded" && <p role="status">{t("다운로드를 요청했어요.", "Download requested.")}</p>}
        {["declined", "failed"].includes(status) && (
          <p role="alert">
            {t(
              "파일을 만들 수 없어요. 이용권과 브라우저 다운로드 설정을 확인하세요.",
              "Check your pass and browser download settings.",
            )}
          </p>
        )}
        {!paid && (
          <Link
            className={s.link}
            href={href("/subscription#purchase")}
            onClick={() => {
              rememberPaymentReturn("home",locale);
              track("guided_pro_opened", "pricing");
            }}
          >
            {t("이용권과 구매 조건 보기", "View pass details")}
            <ChevronRight size={16} />
          </Link>
        )}
      </div>
      <button className={s.link} onClick={() => go("find")}>
        <ArrowLeft size={16} />
        {t("분석으로 돌아가기", "Back to analysis")}
      </button>
    </div>
  );
}

export function Further({ ctx }) {
  const { go, t, view, g } = ctx;
  const {desk}=useLab();
  return (
    <div className={d.further}>
      {desk?!view.source.google&&(!ctx.coach||view.days.length>0&&view.source.ready)&&<MonitorEntry wide/>:<button onClick={() => go("brief")}>
        <FileSpreadsheet size={20} />
        <span>
          {t("이 결과로 회의 보고서 만들기", "Prepare a meeting report")}
          <small>{t("무료로 미리 보고 메모 수정하기", "Preview and edit notes for free")}</small>
        </span>
        <ChevronRight size={16} />
      </button>}
      <button onClick={() => go("tools")}>
        <BarChart3 size={20} />
        <span>
          {t("다음 분석 찾아보기", "Explore deeper analyses")}
          <small>{t("소재, 실험, 채널 기여도와 MMM", "Creative, experiments, MMM")}</small>
        </span>
        <ChevronRight size={16} />
      </button>
      {desk&&<a href="#qna" className={s.link}>{t("운영자에게 질문하기","Ask the operator")} <ChevronRight size={16}/></a>}
      {view.days.length > 0 && !g.partial && (
        <button onClick={() => go("history")}>
          <CalendarRange size={20} />
          <span>
            {t("언제 달라졌을까?", "When did it move?")}
            <small>{t("같은 요일과 주간 추이", "Daily and weekly trends")}</small>
          </span>
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}

export function WhereNext({ ctx, children }) {
  const { view, g, t } = ctx;
  return (
    <>
      <p>{supplement(g, view, t)}</p>
      {children}
    </>
  );
}
