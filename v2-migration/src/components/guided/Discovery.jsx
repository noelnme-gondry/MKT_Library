"use client";
import { useMemo, useState } from "react";
import { ArrowRight, Bookmark, Check, ChevronRight, ArrowLeft, ChartNoAxesColumn } from "lucide-react";
import { firstRead, practice } from "@/lib/metaFirst";
import { monitorVisit } from "@/lib/monitorExploration";
import { inspectMeta } from "@/lib/metaReport";
import { fromSheet } from "@/lib/learning";
import { change as delta, readNumber } from "@/lib/guidedComparison";
import {
  allocation,
  spendMix,
  candidates,
  factorsFor,
  followUp,
  mainFactor,
  replaceFactor,
  weekdays,
  costTarget,
} from "@/lib/discovery";
import { useLab, rate, jump } from "./labState";
import { fmtChange, money, reviewMoney, number, percent, signed } from "./context";
import { saveDiscovery, useRecords } from "./Journal";
import { OpenPlanner } from "./Lessons";
import s from "./Learning.module.css";
import d from "./Discovery.module.css";
import { investigateAd } from "@/lib/adAction";
import {advice} from "./actionAdvice";
import FirstRun from "./FirstRun";
import { prioritize,targetPrice } from "@/lib/weeklyLoop";
import { SaveWeek } from "./WeekCheck";
import { ReviewMenu, Brief, CompareAll, Further, Guard, Trend, WhereNext, ExceptionNotice } from "./ReviewPlus";
import { ToolShelf, useJourney, useReportEvent } from "./LibraryPlus";
import { evidence, landingBreakdown, landingLabels } from "@/lib/weeklyReviewPlus";

const day = (date) => date.slice(5).replace("-", "/");
const targetName = (g, t) => [g.parent, g.name, g.code].filter(Boolean).join(" / ") || t("파일 전체", "All rows");
const factorTitles = (t, goal) => ({
  CPM: t("노출 1천 회 비용", "Cost per 1k impressions"),
  CPC: t("클릭당 비용", "Cost per click"),
  CTR: t("클릭률", "Click rate"),
  CVR: t("클릭 대비 " + goal, goal + " per click"),
  response: t("노출 대비 " + goal, goal + " per impression"),
});
const valueText = (f, fmt) => (["CPC", "CPM"].includes(f.id) ? fmt : rate);

export function Teaser({stage = "daily"}) {
  const { t } = useLab();
  const v = useMemo(() => {
    const demo = practice(stage, t);
    return firstRead(inspectMeta(demo.parsed, demo, t));
  }, [stage,t]);
  const { a, b } = v.pair;
  const max = Math.max(...v.days.flatMap((x) => [x.a.result, x.b.result]));
  return (
    <figure className={d.teaser}>
      <figcaption>
        <span>{stage === "reel" ? t("메타 영상 예시", "Meta video example") : t("메타 예시", "Meta example")}</span>
        <span>{t("광고 "+v.groups.length+"개 · 전체 구매",v.groups.length+" ads · Total purchases")}</span>
      </figcaption>
      <div className={d.teaserNumber}>
        {number(a.result,2)} → {number(b.result,2)} <span>{percent(delta(a.result, b.result))}</span>
      </div>
      <div className={d.previewChart}>
        {v.days.map((x) => (
          <div key={x.date} title={x.a.result + " → " + x.b.result}>
            <span style={{ height: (100 * x.a.result) / max + "%" }} />
            <span style={{ height: (100 * x.b.result) / max + "%" }} />
          </div>
        ))}
      </div>
      <div className={d.key}>
        {[v.periods.previous,v.periods.current].map(period => (
          <span key={period.start}>{day(period.start)} – {day(period.end)}</span>
        ))}
      </div>
      <strong>{t("광고비는 같은데, 어느 광고에서 구매가 줄었을까요?", "Same spend. Which ad lost orders?")}</strong>
    </figure>
  );
}

function titleFor({ g, view, t, fmt }) {
  const { a, b } = g,
    goal = view.source.label,
    name = g.name ? "‘" + g.name + "’" : t("전체", "Total");
  if(g.partial)return t(name+"의 두 기간에 빠진 날짜가 있어 단가 비교를 보류했어요.",name+" has missing dates. Unit costs are not comparable.");
  if (b.result === 0)
    return t(
      name + "의 지출은 " + fmt(b.cost) + ", " + goal + " 기록은 0건이에요.",
      name + " · " + fmt(b.cost) + " spent with zero " + goal + ".",
    );
  if (!a && b.impressions > 0 && b.result > 0 && b.impressions >= b.result)
    return t(
      name + "에서 노출 약 " + number(b.impressions / b.result) + "회당 " + goal + " 1건이 기록됐어요.",
      name + " · about " + number(b.impressions / b.result) + " impressions per outcome.",
    );
  if (!a || !a.cost || !a.result || !b.cost)
    return t(
      name + "의 지출은 " + fmt(b.cost) + ", " + goal + " 기록은 " + number(b.result,2) + "건이에요.",
      name + " · " + fmt(b.cost) + " for " + number(b.result,2) + " " + goal + ".",
    );
  const diff = b.result - a.result,
    all = view.pair,
    rest = all ? all.b.result - all.a.result - diff : 0;
  const complete = !view.groups.some((x) => x.partial);
  if (all && complete && view.groups.length > 1 && diff < 0 && rest >= 0 && b.cost >= a.cost) {
    if (rest > 0)
      return t(
        name + "에서 " + goal + " " + number(-diff,2) + "건이 줄고, 나머지에서 " + number(rest,2) + "건이 늘었어요.",
        name + " lost " + number(-diff,2) + " " + goal + " while the rest gained " + number(rest,2) + ".",
      );
    return t(
      goal + " " + number(-diff,2) + "건 감소가 " + name + "에 집중됐어요.",
      name + " accounts for the drop of " + number(-diff,2) + " " + goal + ".",
    );
  }
  if (g.delta > 0 && a.ctr != null && b.ctr > a.ctr && !view.source.isLink)
    return t(
      name + "의 클릭률은 높은데 " + goal + " 한 건은 " + percent(g.delta).slice(1) + " 더 비싸요.",
      name + " has higher CTR but costs " + percent(g.delta) + " per outcome.",
    );
  if (!all && b.cost > a.cost && diff < 0)
    return t(
      name + "에 " + fmt(b.cost - a.cost) + " 더 쓰고 " + goal + " 건수는 " + number(-diff,2) + "건 적었어요.",
      name + " spent " + fmt(b.cost - a.cost) + " more for " + number(-diff,2) + " fewer " + goal + ".",
    );
  if (all && complete && g.delta > 0 && all.delta != null && all.delta <= 0 && view.groups.length > 1)
    return t(
      "전체 단가는 오르지 않았는데 " + name + "의 단가는 " + percent(g.delta).slice(1) + " 올랐어요.",
      "Overall unit cost did not rise. " + name + " rose " + percent(g.delta) + ".",
    );
  if (!all && g.delta > 0 && g.spend != null && g.b.result > 0)
    return t(
      name + "의 건당 비용은 나머지보다 " + percent(g.delta).slice(1) + " 높고, 지출 비중은 " + rate(g.spend) + "예요.",
      name + " costs " + percent(g.delta) + " per outcome vs peers and accounts for " + rate(g.spend) + " of spend.",
    );
  if (!all && g.spend != null && g.result != null)
    return t(
      name + "의 지출 비중은 " + rate(g.spend) + ", " + goal + " 비중은 " + rate(g.result) + "예요.",
      name + " accounts for " + rate(g.spend) + " of spend and " + rate(g.result) + " of " + goal + ".",
    );
  return t(
    name + "의 " + goal + " 한 건당 비용은 " + fmt(a.cpa) + " → " + fmt(b.cpa) + "입니다.",
    name + " · cost per outcome moved from " + fmt(a.cpa) + " to " + fmt(b.cpa) + ".",
  );
}

function Evidence({ ctx }) {
  const { g, t, fmt, view } = ctx;
  const groups = ctx.groups;
  const { a, b } = g,
    all = view.pair,
    r = view.source;
  const label = all ? t("직전 7일", "Previous 7 days") : t("나머지 합계", "Other groups");
  const current = all ? t("최근 7일", "Latest 7 days") : t("선택 대상", "Selected");
  const other = groups.length === 2 ? groups.find((x) => x.id !== g.id) : null;
  const rows = [
    [t("광고비", "Spend"), "cost", fmt],
    [r.label, "result", number],
    [t("건당 비용", "Unit cost"), "cpa", fmt],
  ];
  const reversal = !g.partial && g.delta > 0 && b.roas > a?.roas && a.roas != null;
  const diverges =
    all &&
    a.roas != null &&
    b.roas != null &&
    all.a.roas != null &&
    all.b.roas != null &&
    (b.roas - a.roas) * (all.b.roas - all.a.roas) < 0;
  if (g.partial) rows.pop();
  if (a?.roas != null && b.roas != null && !g.partial) rows.push([t("광고비 대비 매출", "ROAS"), "roas", rate]);
  return (
    <>
      {!ctx.coach&&<h2>{titleFor(ctx)}</h2>}
      {all ? (
        <p>
          {t(
            "전체 " +
              r.label +
              " " +
              number(all.a.result) +
              " → " +
              number(all.b.result) +
              "건 · 전체 건당 비용 " +
              fmt(all.a.cpa) +
              " → " +
              fmt(all.b.cpa) +
              " (" +
              percent(all.delta) +
              ")",
            "All " +
              r.label +
              " " +
              number(all.a.result) +
              " → " +
              number(all.b.result) +
              " · Unit cost " +
              fmt(all.a.cpa) +
              " → " +
              fmt(all.b.cpa) +
              " (" +
              percent(all.delta) +
              ")",
          )}
        </p>
      ) : a ? (
        <p>
          {t("같은 기간에 ", "Same period · ")}
          {other ? targetName(other, t) : t("선택 대상을 뺀 나머지 전체", "all other groups together")}
          {t(
            " 기준으로 비교했어요. 타깃과 집행 목적이 다를 수 있어요.",
            " compared with this selection. Audiences can differ.",
          )}
        </p>
      ) : (
        <p>
          {t(
            "비교할 다른 대상이나 두 주의 수치가 없어요. 목표 단가로 필요한 건수를 계산해 보세요.",
            "No comparable group or prior week. Try your own target unit cost.",
          )}
        </p>
      )}
      <div className={d.sheet}>
        <div className={d.caption}>
          <b>{g.name || t("파일 전체", "All rows")}</b>
          {a && <span>{label}</span>}
          <span>{current}</span>
        </div>
        {rows.map(([text, k, f]) => (
          <div key={k} className={d.line}>
            <span>{text}</span>
            {a && <span>{f(a[k])}</span>}
            <b>{f(b[k])}</b>
          </div>
        ))}
      </div>
      {ctx.plus&&<Guard ctx={ctx}/>}
      {ctx.plus&&<ExceptionNotice ctx={ctx}/>}
      {!g.partial && diverges && (
        <p className={d.notice}>
          {t("전체 광고비 대비 매출은 ", "Overall return on spend went ")}
          <b>
            {rate(all.a.roas)} → {rate(all.b.roas)}
          </b>
          {t(
            "로 움직였어요. 이 광고와 전체의 방향이 반대예요. 다른 광고의 주문당 금액도 비교해 보세요.",
            " in the opposite direction. Check order values across ads.",
          )}
        </p>
      )}
      {reversal && (
        <p className={d.notice}>
          {t(
            "건당 비용은 올랐지만 광고비 대비 매출도 올랐어요. 주문당 금액과 마진을 함께 확인하세요.",
            "Unit cost and ROAS both rose. Check order value and margin together.",
          )}
        </p>
      )}
      {!a && b.result > 0 && b.cost > 0 && (
        <p className={d.notice}>
          {t(
            "같은 지출에서 " +
              r.label +
              " 1건을 더 집계하면 건당 비용은 " +
              fmt(b.cpa) +
              "에서 " +
              fmt(b.cost / (b.result + 1)) +
              "까지 낮아져요. 지연 전환을 확인하세요.",
            "One more outcome would move unit cost from " +
              fmt(b.cpa) +
              " to " +
              fmt(b.cost / (b.result + 1)) +
              ". Check for late conversions.",
          )}
        </p>
      )}
      {g.a && g.gap > 0 && b.result > 0 && (
        <p className={d.notice}>
          {t(
            "같은 " + number(b.result,2) + "건을 " + (all ? "직전 7일" : "나머지") + " 단가로 계산한 값보다 ",
            "At the reference unit cost for the same " + number(b.result,2) + " outcomes, the spend difference is ",
          )}
          <b>{fmt(g.gap)}</b>
          {t(" 더 썼어요. ", ". ")}
          {!all &&
            view.total.cost > 0 &&
            t(
              "전체 지출의 " + rate(g.gap / view.total.cost) + "에 해당해요. ",
              "This equals " + rate(g.gap / view.total.cost) + " of total spend. ",
            )}
          {t("실제 절감 가능액은 알 수 없어요.", "Actual savings are unknown.")}
        </p>
      )}
      {b.result === 0 && !ctx.plus && (
        <p>
          {t(
            "건당 비용은 계산할 수 없어요. 광고 관리자에서 결과 기준과 지연 전환을 확인하세요.",
            "Unit cost is undefined. Check the outcome definition and reporting lag.",
          )}
        </p>
      )}
      {r.isLink && (
        <p>
          {t(
            "이 파일의 성과는 링크 클릭이에요. 구매 효율은 구매 건수가 있어야 판단할 수 있어요.",
            "The outcome is link clicks. Purchase efficiency needs purchase counts.",
          )}
        </p>
      )}
    </>
  );
}

function Priority({ ctx }) {
  const { groups, g, t, fmt, choose, parts, view } = ctx;
  const all = view.pair;
  return (
    <>
      {groups.length > 1 && (
        <details className={d.more}>
          <summary>
            {t("왜 이 대상을 먼저 봤나요?", "Why start here?")} · {number(groups.length)}
            {t("개 비교", " compared")}
          </summary>
          <p>
            {parts
              ? t(
                  "전체 건당 비용의 증감을 대상별로 나눴어요. 전체 단가를 올린 쪽부터 보여줘요.",
                  "Ranked by signed contribution to the blended unit cost change.",
                )
              : all
                ? t(
                    "최근 성과 건수를 직전 단가로 계산한 금액과 실제 지출의 차이가 큰 순서예요. 비교할 수 없는 대상은 뒤에 표시해요.",
                    "Sorted by current spend minus current outcomes at the prior price. Unavailable comparisons follow.",
                  )
                : t("지출 비중에서 성과 비중을 뺀 값이 큰 순서예요.", "Ranked by spend share minus outcome share.")}
          </p>
          <small>
            {t(
              "광고 ID가 없으면 같은 캠페인의 같은 이름을 묶어요. 건수가 적으면 한 건에도 차이가 커져요.",
              "Without IDs, identical names within a campaign are grouped. Small counts amplify differences.",
            )}
          </small>
          <div className={d.list}>
            {groups.map((x) => (
              <button key={x.id} disabled={x.b.cost == null} onClick={() => choose(x)} aria-pressed={g.id === x.id}>
                <span>{targetName(x, t)}</span>
                <b>
                  {parts
                    ? fmtChange(x.contribution, fmt)
                    : all
                      ? fmtChange(x.gap, fmt)
                      : x.gapShare != null
                        ? signed(x.gapShare * 100, 2) + "%p"
                        : "—"}
                </b>
              </button>
            ))}
          </div>
        </details>
      )}
    </>
  );
}

function LandingDetail({ctx}) {
  const {t,view,g,fmt,go}=ctx;
  const split=landingBreakdown(g,view);
  if (!split) return <button className={s.link} onClick={()=>go("tools")}>
    {t("클릭 뒤 페이지가 열렸을까? 랜딩 조회 확인하기","Did the page load? Check landing views")} <ChevronRight size={16}/>
  </button>;
  const labels=landingLabels(view.source.label,t);
  const [arrival,post]=split.terms;
  return <div className={d.sheet}>
    <b>{t("클릭 대비 성과가 설명하는 단가 차이 · "+fmtChange(split.total,fmt),"Two components of the post-click gap of "+fmtChange(split.total,fmt))}</b>
    {split.terms.map((term,i)=><div key={labels[i]} className={d.line}>
      <span>{labels[i]}</span>
      <span>{rate(term.first)} → {rate(term.second)}</span>
      <b>{fmtChange(term.amount,fmt)}</b>
    </div>)}
    <p>{arrival.amount>0 && arrival.amount>post.amount
      ? t("랜딩 조회 비율의 하락이 단가를 더 많이 끌어올렸어요. 모바일 링크가 열리는지, 조회 이벤트가 기록되는지 확인하세요.","The drop in views per click adds more to unit cost. Check mobile links and tracking.")
      : post.amount>0 && post.amount>arrival.amount
        ?t("랜딩 조회 대비 성과 비율의 하락이 단가를 더 많이 끌어올렸어요. 상품 페이지와 결제 과정의 기록을 확인하세요.","The drop in results per view adds more to unit cost. Check product and checkout events.")
        :t("두 비율이 단가에 반영된 방향과 크기를 함께 보세요.","Compare the direction and size of both contributions.")}</p>
  </div>;
}

function Drivers({ ctx }) {
  const { t, g, fmt, view, factors, lead, names, patch, state } = ctx;
  const f = factors.find((x) => x.id === state.factor) || lead || factors[0];
  const sim = replaceFactor(g.b, f),
    r = view.source;
  const base = view.pair ? t("직전 7일", "Previous week") : t("나머지", "Others");
  const max = Math.max(...factors.map((x) => Math.abs(x.amount)), 1e-9);
  return (
    <>
      <h2>
        {lead
          ? t(
              "건당 비용 차이를 가장 많이 설명하는 지표는 ‘" + names[lead.id] + "’입니다.",
              names[lead.id] + " contributed the most to the unit cost gap.",
            )
          : t("지표별로 움직인 방향을 보세요.", "See how the factors moved.")}
      </h2>
      {ctx.coach && !view.pair && <p>{t("화살표는 나머지 대상 평균에서 선택한 대상으로 읽으세요. 같은 기간의 차이이고 시간에 따른 변화는 알 수 없어요.","Read each arrow as other items to selected item, within the same reporting period.")}</p>}
      {factors.length === 3 && (
        <p>
          {t(
            "클릭 " +
              number(g.a.clicks) +
              " → " +
              number(g.b.clicks) +
              "건 · 클릭 100건당 " +
              r.label +
              " " +
              number(g.a.perClick * 100, 2) +
              " → " +
              number(g.b.perClick * 100, 2) +
              "건",
            "Clicks " +
              number(g.a.clicks) +
              " → " +
              number(g.b.clicks) +
              " · " +
              r.label +
              " per 100 clicks " +
              number(g.a.perClick * 100, 2) +
              " → " +
              number(g.b.perClick * 100, 2),
          )}
        </p>
      )}
      <p>
        {base} {fmt(g.a.cpa)} → {t("선택한 값", "Selected")} {fmt(g.b.cpa)}　{t("차이", "Gap")}{" "}
        <b>{fmtChange(g.b.cpa - g.a.cpa, fmt)}</b>
      </p>
      <div className={d.ladder} role="group" aria-label={t("하나만 바꿀 지표", "Change one factor")}>
        {factors.map((x) => {
          const format = valueText(x, fmt);
          return (
            <button key={x.id} aria-pressed={x.id === f.id} onClick={() => patch({ factor: x.id })}>
              <span>
                <b>{names[x.id]}</b>
                <small>
                  {format(x.first)} → {format(x.second)}
                </small>
              </span>
              <span className={d.track}>
                <i
                  style={{
                    width: (50 * Math.abs(x.amount)) / max + "%",
                    [x.amount < 0 ? "right" : "left"]: "50%",
                    background: x.amount > 0 ? "#b54d2e" : "#16826c",
                  }}
                />
              </span>
              <b>{fmtChange(x.amount, fmt)}</b>
            </button>
          );
        })}
      </div>
      <small>
        {t(
          "왼쪽은 단가를 낮춘 몫, 오른쪽은 높인 몫이에요. 행을 눌러 하나씩 바꿔보세요.",
          "Left lowers cost, right raises it. Select a row to change one factor.",
        )}
      </small>
      <div className={d.experiment} aria-live="polite">
        <span>
          {t(
            "‘" + names[f.id] + "’만 " + base + " 수준이라면?",
            "What if only " + names[f.id] + " matched the reference?",
          )}
        </span>
        <strong>
          {fmt(g.b.cpa)} → {fmt(sim)}
        </strong>
        <span>
          {t(
            "다른 지표는 그대로 둔 계산이에요. 실제 개선 효과는 실험으로 확인해야 해요.",
            "Other factors held fixed. Test the actual effect separately.",
          )}
        </span>
      </div>
      {ctx.plus && !r.google && view.link && factors.some(x=>x.id==="CVR") && <LandingDetail ctx={ctx}/>}
      {factors.some((x) => x.id === "CVR") && (
        <small>
          {t(
            "클릭 대비 성과는 두 집계값의 비율이에요. 조회 후 전환 등이 섞여 같은 사용자의 이동을 뜻하지 않아요.",
            "Outcomes per click is an aggregate ratio. It can include view-through conversions.",
          )}
        </small>
      )}
      {r.isPurchase && g.a.average != null && g.b.average != null && (
        <p>
          {t("구매 한 건의 매출", "Revenue per purchase")} {fmt(g.a.average)} → {fmt(g.b.average)} · ROAS{" "}
          {rate(g.a.roas)} → {rate(g.b.roas)}
        </p>
      )}
      <details className={d.more}>
        <summary>{t("어떻게 나눴나요?", "How is this calculated?")}</summary>
        <p>
          {factors.length === 3
            ? t(
                "건당 비용 = 노출 1천 회 비용 ÷ 1,000 ÷ 클릭률 ÷ 클릭 대비 성과",
                "Unit cost = CPM ÷ 1,000 ÷ CTR ÷ outcomes per click",
              )
            : factors[0].id === "CPC"
              ? t("건당 비용 = 클릭당 비용 ÷ 클릭 대비 성과", "Unit cost = CPC ÷ outcomes per click")
              : t(
                  "건당 비용 = 노출 1천 회 비용 ÷ 1,000 ÷ 노출 대비 성과",
                  "Unit cost = CPM ÷ 1,000 ÷ outcomes per impression",
                )}
        </p>
        <p>
          {t(
            "각 지표의 로그 변화에 두 단가의 로그평균을 곱했어요. 반올림 전 합계는 단가 차이와 같아요. 아래 가정 계산은 한 지표만 바꿔서 값이 다를 수 있어요.",
            "Log changes times the logarithmic mean reconcile to the unit cost gap before rounding. The what-if calculation changes only one input.",
          )}
        </p>
      </details>
    </>
  );
}

function StressTest({ ctx }) {
  const { days, t, g, fmt, state, patch } = ctx;
  const usable = days.filter((x) => x.delta != null);
  const worst = [...days].filter((x) => x.swing != null).sort((x, y) => y.swing - x.swing)[0];
  const pair = days.find((x) => x.date === state.date) || worst || days[0];
  const up = usable.filter((x) => x.delta > 0).length;
  const peak = Math.max(...days.flatMap((x) => [x.a.cpa, x.b.cpa]), 1);
  return (
    <>
      <h2>
        {t(
          "비교 가능한 " + usable.length + "쌍 중 " + up + "쌍에서 건당 비용이 올랐어요.",
          "Cost rose in " + up + " of " + usable.length + " comparable weekday pairs.",
        )}
      </h2>
      <p>
        {t(
          "날짜를 누르면 두 주에서 같은 요일을 한 번씩 빼고 다시 계산해요.",
          "Select a day to remove the same weekday from both weeks.",
        )}
      </p>
      <div className={d.days}>
        {days.map((x) => (
          <button
            key={x.date}
            aria-pressed={x === pair}
            onClick={() => patch({ date: x.date })}
            aria-label={day(x.date) + t(" 요일 쌍 제외", " omit weekday pair")}
          >
            <span>
              {[x.a, x.b].map((v, i) => (
                <i key={i} style={{ height: (v.cpa == null ? 0 : (v.cpa / peak) * 100) + "%" }} />
              ))}
            </span>
            {day(x.date)}
          </button>
        ))}
      </div>
      <div className={d.key}>
        <span>{t("직전 7일", "Previous")}</span>
        <span>{t("최근 7일", "Recent")}</span>
      </div>
      <div aria-live="polite" className={d.experiment}>
        <span>
          {day(pair.before)} · {day(pair.date)} {t("제외 전 → 제외 후", "Before → after exclusion")}
        </span>
        <strong>
          {percent(g.delta)} → {percent(pair.without)}
        </strong>
        <span>
          {t("제외 후 건당 비용", "Recomputed unit cost")}　{fmt(pair.adjusted[0].cpa)} → {fmt(pair.adjusted[1].cpa)}
        </span>
        <span>
          {pair.without == null
            ? t("남은 성과로는 비교할 수 없어요.", "Insufficient remaining results.")
            : pair.without > 0
              ? t("이 요일을 빼도 최근 단가가 더 높아요.", "Recent cost still runs higher without this pair.")
              : t("이 요일을 빼면 최근 단가가 더 높지는 않아요.", "Recent cost is no higher after exclusion.")}
        </span>
      </div>
      <small>
        {day(pair.before)} · {day(pair.date)}　{fmt(pair.a.cpa)} → {fmt(pair.b.cpa)}　
        {t(
          "누락되거나 성과가 0건인 날은 단가를 비교할 수 없어요. 7일 합계에는 보고된 지출을 포함해요.",
          "Missing or zero-result days have no unit cost. Weekly totals retain reported spend.",
        )}
      </small>
    </>
  );
}

function Target({ ctx }) {
  const { t, g, view, fmt, state, patch } = ctx;
  const suggest=ctx.coach && g.b.cpa>0 && (state.reduction||!g.a?.cpa||g.a.cpa>=g.b.cpa||g.partial);
  const reduction=state.reduction||10;
  const initial = suggest?targetPrice(g.b.cpa,reduction):(!g.partial && g.a?.cpa) || g.b.cpa;
  const value = state.price ?? (initial ? String(Number(initial.toFixed(6))) : "");
  const price = state.price == null ? initial : readNumber(value);
  const calc = costTarget(g.b, price);
  return (
    <>
      <h2>{t("같은 광고비로 몇 건이 더 필요할까요?", "How many results would this budget need?")}</h2>
      <p>
        {t("지출", "Spend")} {fmt(g.b.cost)} · {view.source.label} {number(g.b.result,2)} · {t("건당", "Unit cost")}{" "}
        {fmt(g.b.cpa)}
      </p>
      <label>
        {t("목표 건당 비용", "Target unit cost")} {view.source.currency}
        <input
          inputMode="decimal"
          placeholder={t("목표 금액 입력", "Enter a target")}
          value={value}
          onChange={(e) => patch({ price: e.target.value,reduction:null,lens:false })}
        />
      </label>
      <small>
        {suggest ? t("처음 값은 현재 단가를 "+reduction+"% 낮춰 보는 가정이에요. 실제 목표를 직접 입력해도 돼요.","The starting scenario is "+reduction+"% below current cost. Enter your target to change it.") : g.a?.cpa
          ? t(
              "처음 값은 비교 기준의 단가예요. 실제 목표에 맞게 바꿔보세요.",
              "Start with the comparison price, then try your own.",
            )
          : t(
              "정해둔 목표가 있다면 입력하세요. 현재 단가만으로 좋고 나쁨을 판단할 수 없어요.",
              "Use your own benchmark. One value alone cannot establish performance.",
            )}
      </small>
      <div className={d.experiment} aria-live="polite">
        {calc ? (
          <>
            <span>
              {fmt(g.b.cost)} ÷ {fmt(price)} · {t("올림", "rounded up")}
            </span>
            <strong>{t("최소 " + number(calc.target) + "건", "At least " + number(calc.target))}</strong>
            <span>
              {calc.gap > 0
                ? t(
                    "지금보다 " + number(calc.gap) + "건 더 필요해요.",
                    "Needs " + number(calc.gap) + " additional results.",
                  )
                : t("현재 건수로 이 목표를 충족해요.", "Current results meet this threshold.")}
            </span>
            {!view.source.isLink && calc.requiredRate != null && (
              <span>
                {t("클릭 수도 같다면 필요한 클릭 대비 성과 비율", "Required outcomes per click at fixed clicks")}{" "}
                {rate(calc.requiredRate)}
              </span>
            )}
          </>
        ) : (
          t(
            "지출이 있을 때 0보다 큰 목표를 입력하면 계산할 수 있어요.",
            "Enter a positive target for a report with spend.",
          )
        )}
      </div>
      {g.b.impressions > 0 && (
        <p>
          {t("노출 1천 회 비용", "CPM")} {fmt(g.b.cpm)} · {t("노출", "Impressions")} {number(g.b.impressions)}{" "}
          {g.b.clicks != null && " · " + t("클릭", "Clicks") + " " + number(g.b.clicks)}
        </p>
      )}
    </>
  );
}

function Allocation({ ctx }) {
  const { t, fmt, g, view, mix, patch } = ctx;
  const rows = [
    [t("지출 비중 변화", "Spend mix"), mix.shift],
    [t("대상별 효율 변화", "Within-group efficiency"), mix.within],
  ];
  return (
    <>
      <h2>
        {t(
          !mix.moved
            ? Math.abs(mix.within) < 1e-8
              ? "지출 비중과 전체 단가가 모두 같아요."
              : "지출 비중은 그대로예요. 전체 단가 차이는 대상별 효율에서 왔어요."
            : mix.paradox
              ? "각 대상의 단가는 낮아졌는데 전체 단가는 올랐어요."
              : "지난주처럼 나눠 썼다면 전체 단가는 " + fmt(mix.price) + "이에요.",
          !mix.moved
            ? Math.abs(mix.within) < 1e-8
              ? "Spend shares and blended unit cost are unchanged."
              : "Unchanged spend shares. The blended gap comes from within-group changes."
            : mix.paradox
              ? "Every group improved but the blended cost rose."
              : "Last week’s spend shares would give a unit cost of " + fmt(mix.price) + ".",
        )}
      </h2>
      <p>
        {t(
          "전체 단가 차이 " +
            fmtChange(view.pair.b.cpa - view.pair.a.cpa, fmt) +
            " · 최근 단가와 총지출을 고정하고 지출 비중만 직전 7일로 돌려 비교했어요.",
          "Total gap " +
            fmtChange(view.pair.b.cpa - view.pair.a.cpa, fmt) +
            " · Holding recent prices and total spend fixed, restore prior spend shares.",
        )}
      </p>
      <div className={d.sheet}>
        {rows.map(([label, value]) => (
          <div key={label} className={d.line}>
            <span>{label}</span>
            <b>{fmtChange(value, fmt)}</b>
          </div>
        ))}
      </div>
      <label>
        {targetName(g, t)} · {t("지출 비중 가정", "Simulated spend share")} {rate(mix.fraction)}
        <input
          type="range"
          min="0"
          max="100"
          step="0.1"
          value={mix.fraction * 100}
          onChange={(e) => patch({ share: Number(e.target.value) / 100 })}
        />
      </label>
      <button className={s.link} onClick={() => patch({ share: undefined })}>
        {t("최근 비중으로 복원", "Reset share")} ({rate(mix.currentShare)})
      </button>
      <div className={d.experiment} aria-live="polite">
        <span>
          {t("선택한 대상에 ", "Spend on selection ")}
          {fmt(mix.spend)} · {t("나머지에 ", "Remaining ")}
          {fmt(mix.rest)}
        </span>
        <strong>
          {view.source.label} {number(view.pair.b.result,2)} → {number(mix.modeled, 1)}
        </strong>
      </div>
      <small>
        {t(
          "선택한 비중 외의 예산은 나머지 대상에 최근 비율로 배분해요. 실제로 예산이 바뀌면 단가도 달라질 수 있어요.",
          "The remaining budget follows current proportions. Actual unit costs can change with spend.",
        )}
      </small>
    </>
  );
}

function recommendation(ctx) {
  if(ctx.g.partial)return ctx.t("광고를 켜고 끈 날짜와 누락된 행을 확인하고 같은 기간으로 다시 받으세요.","Check delivery dates and missing rows, then export matching windows.");
  const { g, t, lead, view, days } = ctx;
  if(ctx.proof?.one)return t("한 건만 더 집계돼도 결론이 달라져요. 기여 기간이 끝난 뒤 광고 관리자에서 같은 날짜를 다시 확인하세요.","One more outcome can change this comparison. Recheck after the attribution window closes.");
  if(!view.pair && g.a?.cpa>0)return t("같은 기간의 다른 대상과 비교한 값입니다. 타깃과 게재 위치를 맞춘 뒤 같은 광고의 직전 7일을 비교하세요.","This is a peer comparison. Match targeting and placement before checking the same ad against last week.");
  if (!g.b.result || !g.b.cost)
    return t(
      "광고 관리자에서 지출과 성과 집계를 대조하고 기여 기간이 지난 뒤 다시 확인하세요.",
      "Verify spend and outcomes when reporting settles.",
    );
  if (!g.a?.cpa)
    return t(
      "같은 광고의 직전 7일을 추가해 이번 단가가 평소와 다른지 확인하세요.",
      "Compare the same ad to the preceding week.",
    );
  if (g.b.roas != null && g.a.roas != null && g.b.roas > g.a.roas && g.delta > 0)
    return t(
      "구매당 비용과 매출 효율이 함께 올랐어요. 감액을 결정하기 전에 주문당 금액과 상품 마진을 확인하세요.",
      "Check order value and margins because cost per order and ROAS rose together.",
    );
  if (days.some((x) => x.without != null && x.without <= 0) && g.delta > 0)
    return t(
      "하루를 빼면 결론이 달라져요. 해당 날짜의 집계 지연과 프로모션부터 확인하세요.",
      "One weekday reverses the result. Check reporting lag and promotions on that date.",
    );
  if (g.delta <= 0 && g.delta != null)
    return t(
      "단가 상승은 보이지 않아요. 지출과 성과 건수가 함께 유지되는지 다음 기간에 대조하세요.",
      "Unit cost did not rise. Recheck volume and spend next period.",
    );
  if (!lead)
    return t(
      "같은 목표와 집행 조건에서 한 번 더 비교하세요. 이 값만으로 어느 단계가 달라졌는지 가리기 어려워요.",
      "Compare again under matched delivery and goal conditions. No single stage stands out.",
    );
  if (lead.id === "CTR")
    return t(
      "노출 위치가 달라졌는지 먼저 보세요. 비슷하다면 타깃과 예산을 유지하고 첫 장면만 바꿔 클릭률과 건당 비용을 함께 비교하세요.",
      "Check placements first. If comparable, test the opening alone under matched targeting and budget. Track click rate and unit cost.",
    );
  if (lead.id === "CVR")
    return view.link && g.b.arrival != null && g.a.arrival != null && g.b.arrival < g.a.arrival
      ? t(
          "클릭 대비 랜딩 조회도 낮아요. 모바일에서 광고 링크와 첫 화면이 열리는지 점검하고 조회 비율을 다시 보세요.",
          "Landing views per click also fell. Test the mobile link and page load, then recheck arrivals.",
        )
      : t(
          "클릭 후 어디에서 차이가 벌어졌는지 보세요. 링크 클릭과 랜딩 페이지 조회를 대조하고 성과 집계가 끝났는지 확인하세요.",
          "Check link clicks against landing page views and allow for reporting lag.",
        );
  if (lead.id === "response")
    return t(
      "노출 대비 성과를 클릭률과 클릭 대비 성과로 나누려면 링크 클릭 열을 추가하세요.",
      "Add link clicks to split response into click rate and outcomes per click.",
    );
  return t(
    "같은 타깃과 노출 위치끼리 단가를 비교해 보세요. 집행 대상이 달라졌다면 같은 조건으로 다시 확인하세요.",
    "Compare prices within matched audiences and placements before adjusting delivery.",
  );
}

function Decision({ ctx, children }) {
  const { g, view, t, fmt, lead, names, pending, note, editNote } = ctx;
  const { show } = useLab();
  const track=useJourney();
  const [error, setError] = useState("");
  const r = view.source;
  const scope = targetName(g, t);
  const ad = g.rows[0]?.adId;
  const identifiable =
    ad &&
    g.rows.every((x) => x.adId === ad) &&
    view.rows.filter((x) => x.adId === ad).length === g.rows.length &&
    view.days.length > 0;
  const period = view.periods?.current || { start: r.start, end: r.end };
  function save() {
    try {
      const id = saveDiscovery({
        saved: new Date().toLocaleDateString(t("ko-KR", "en-US")),
        demo: !!pending.sampleUpload,
        action: t("다음 기간에 확인할 내용", "Next period review"),
        note,
        scope,
        metric: r.label,
        currency: r.currency,
        period,
        check: { ad: identifiable && !g.partial ? ad : null, key: r.key || r.mapping.result,account:r.account||"",attribution:r.attribution||"" },
        cost: g.b.cost,
        result: g.b.result,
        cpa: g.b.cpa,
      });
      track("guided_decision_saved","baseline");
      show({ screen: "journal", reviewId: id });
    } catch {
      setError(t("저장하지 못했어요. 브라우저 저장 공간을 확인하세요.", "Local storage unavailable."));
    }
  }
  return (
    <>
      <h2>{t("다음에 같은 광고를 볼 때 확인할 것", "What to check when you return")}</h2>
      <div className={d.sheet}>
        <b>{scope}</b>
        <p>
          {period.start} – {period.end} · {r.label} {number(g.b.result,2)} · {t("건당", "Unit cost")} {fmt(g.b.cpa)}
        </p>
        {lead && (
          <p>
            {names[lead.id]} {valueText(lead, fmt)(lead.first)} → {valueText(lead, fmt)(lead.second)}
          </p>
        )}
      </div>
      {view.source.google&&(!view.source.end||!view.source.currency||pending.sampleUpload)?<p>{ctx.action}</p>:ctx.coach && !pending.sampleUpload&&view.source.end&&view.source.currency ? <>
        <p>{note}</p>
      <SaveWeek ctx={ctx} defaultNote={note} draftBase={ctx.action} watch={ctx.plan?.watch}/>
      </> : <>
      <label>
        {t("검증할 가설과 행동", "Your next check")}
        <textarea rows={3} value={note} onChange={(e) => editNote(e.target.value)} />
      </label>
      <button className={s.primary} disabled={g.partial||!note.trim()} onClick={save}>
        <Bookmark size={17} />
        {pending.sampleUpload ? t("실습 결정 기록하기", "Save practice decision")
          : t("이 기준으로 결정 기록하기", "Save this baseline")}
      </button>
      {error && <p role="alert">{error}</p>}
      <small>
        {pending.sampleUpload && t("내 광고와 구분해 실습으로 기록해요. ", "Practice records stay separate from your own ads. ")}
        {t(
          "대상과 계정 식별값, 기여 설정, 기간, 기준 수치, 메모를 이 브라우저에 저장해요. 기록에서 삭제할 수 있어요.",
          "This browser saves scope and account identifiers, attribution, dates, baseline and note. Delete them in Decisions.",
        )}
      </small>
      <p>
        {g.partial?t("기록 전 빠진 날짜를 확인하세요.","Check missing dates before saving."):identifiable
          ? t(
              "다음 주 일별 CSV를 여기서 열면 같은 광고 ID와 목표로 다시 비교해요.",
              "Open the next daily CSV here to recheck the same ad ID and outcome.",
            )
          : t(
              "다음 기간의 같은 대상과 기간 길이로 결정 기록에 광고비와 건수를 입력해 비교하세요.",
              "Enter the same scope and window length in Decisions to compare.",
            )}
      </p>
      </>}
      {children}
    </>
  );
}

function Recheck({ ctx }) {
  const records = useRecords();
  const { view, fmt, t, pending, groups, g, choose } = ctx;
  const { screen } = useLab();
  const [selected,setSelected] = useState("");
  const eligible = records.filter((record) => record.check?.ad && !!record.demo === !!pending.sampleUpload);
  const matches = eligible
    .map((record) => ({ record, current: followUp(view, record) }))
    .filter((x) => x.current);
  const match = matches.find(x => x.record.id === selected) || matches[0];
  useReportEvent(pending.parsed, "guided_review_matched", ctx.plus && eligible.length ? (match?"matched":"unmatched") : null);
  if (!match) return ctx.plus && eligible.length ? (
    <details className={d.more}>
      <summary>{t("지난번 광고와 바로 비교하지 못했어요.", "No matching follow-up yet.")}</summary>
      <p>{t("같은 광고 ID, 성과 기준, 통화와 저장한 기간 직후 7일의 일별 자료가 필요해요. 계정과 기여 설정 열도 같은 조건으로 맞춰 주세요.", "Use the same ad ID, goal, currency, account and attribution, with daily rows for the next seven days.")}</p>
      <button className={s.link} onClick={()=>screen("journal")}>{t("결정 기록 보기","Review decisions")}</button>
    </details>
  ) : null;
  const { record, current } = match;
  const matched = groups.filter((x) => x.rows.every((row) => row.adId === record.check.ad));
  const target = matched.length === 1 && matched[0].b.cost != null && current.end === view.source.end ? matched[0] : null;
  return (
    <div className={d.notice}>
      {matches.length > 1 && <label>{t("다시 볼 기록","Saved decision")}
        <select value={record.id} onChange={e=>setSelected(e.target.value)}>
          {matches.map(({record:x})=><option key={x.id} value={x.id}>{x.scope} · {x.period.end} · {x.note?.slice(0,30)}</option>)}
        </select>
      </label>}
      <b>
        {t("지난번에 기록한 광고를 찾았어요.", "Found your saved ad.")} · {record.scope}
      </b>
      <p>{record.note}</p>
      <p>
        {record.period.start} – {record.period.end} → {current.start} – {current.end}
      </p>
      <p>
        {record.metric} {number(record.result)} → {number(current.result)} · {t("건당", "Unit cost")} {fmt(record.cpa)}{" "}
        → {fmt(current.cpa)} ({percent(delta(record.cpa, current.cpa))})
      </p>
      <small>
        {t(
          "같은 기여 설정과 필터인지 확인하세요. 변화만으로 조치의 효과를 확정할 수 없어요.",
          "Check attribution and filters. Changes alone do not prove causation.",
        )}
      </small>
      {target && target.id !== g.id && (
        <button className={s.primary} onClick={() => choose(target)}>
          {t("이 광고로 이어서 분석하기", "Explore this ad")} <ChevronRight size={16} />
        </button>
      )}{" "}
      <button className={s.link} onClick={() => screen("journal")}>
        {t("결정 기록 보기", "Review decisions")} <ChevronRight size={16} />
      </button>
    </div>
  );
}

function Planner({ ctx }) {
  const { view, pending, t } = ctx;
  const { parsed, mapping, currency, objective, grain, sampleUpload } = pending;
  const report = useMemo(() => {
    if (!view.source.ready) return null;
    try {
      return fromSheet(parsed, { mapping, currency, objective, grain, demo: !!sampleUpload }, t);
    } catch {
      return null;
    }
  }, [view.source.ready, parsed, mapping, currency, objective, grain, sampleUpload, t]);
  return report ? (
    <OpenPlanner dataset={report}>
      {t("전체 리포트로 운영 플래너 열기", "Open full report in Operations planner")}
    </OpenPlanner>
  ) : null;
}

export default function Discovery({ view, pending, change, run, children,replaceFile }) {
  const track=useJourney();
  const { t,plus,coach,action } = useLab(),
    r = view.source;
  useReportEvent(pending.parsed, "guided_result_viewed",
    plus && !pending.requestedReview && (pending.fromExample ? "after_demo" : view.pair ? "weeks" : "period"));
  const state = pending.exploration || {};
  const patch = (values) => change({ exploration: { ...state, ...values } });
  const parts = useMemo(() => allocation(view), [view]);
  const visit = monitorVisit(pending);
  const groups = useMemo(() => candidates(view, parts), [view, parts]);
  const priority = useMemo(()=>coach ? prioritize(view,groups) : null,[coach,view,groups]);
  const g = groups.find((x) => x.id === state.id) || priority?.focus || groups[0];
  const factors = factorsFor(g, r.isLink),
    lead = mainFactor(factors),
    names = factorTitles(t, r.label);
  const days = useMemo(() => weekdays(view, g), [view, g]);
  const mix = useMemo(() => spendMix(view, g, state.share), [view, g, state.share]);
  const test = days.length === 7 && days.every((x) => x.b.cost != null && x.a.cost != null) && g.delta != null;
  const fmt = (x) => (coach?reviewMoney:money)(x, r.currency);
  // Keep draft text on this input only, outside checkout and plan snapshots.
  const drafts = pending.meetingNotes ?? new Map();
  const restored = state.note != null && (!state.id || state.id === g.id);
  const choose = (x,visual) => {
    track("guided_step_opened","select_group");
    change({ exploration: { id: x.id, ...visual }, meetingNotes: restored ? new Map(drafts).set(g.id,state.note) : drafts });
    jump(visual ? "[data-plot-selected]" : undefined);
  };
  const page = !plus && ["compare","brief","history","tools"].includes(state.page)?"find":state.page || "find";
  const go = (next) => {
    track(next==="brief"?"guided_report_previewed":"guided_step_opened",next);
    patch({ page: next });
    jump();
  };
  const proof=useMemo(()=>evidence(view,g),[view,g]);
  const ctx = { g, t, fmt, view, groups, parts, mix, choose, patch, state, factors, lead, names, days, pending,plus,go,proof,priority,coach,replaceFile };
  if(action||r.google){
    ctx.plan=investigateAd(ctx);
    ctx.advice=advice(ctx);
  }
  ctx.action=ctx.advice?.test||recommendation(ctx);
  ctx.note = drafts.get(g.id) ?? (restored ? state.note : ctx.action);
  ctx.editNote = value => change({
    exploration: { ...state, note: undefined },
    meetingNotes: new Map(drafts).set(g.id, value),
  });
  ctx.title=titleFor(ctx);
  const steps = [
    ["find", t("발견", "Find"), Evidence],
    ...(factors.length ? [["why", t("지표 분해", "Drivers"), Drivers]] : []),
    ...(!r.google||test?[[
      test ? "days" : "target",
      test ? t("요일 검증", "Weekdays") : t("목표 역산", "Target"),
      test ? StressTest : Target,
    ]]:[]),
    ["decision", t("다음 행동", "Next check"), Decision],
  ];
  const current = Math.max(
    0,
    steps.findIndex((x) => x[0] === page),
  );
  const View = ({compare:CompareAll,brief:Brief,history:Trend,tools:WhereNext})[page] || (page === "mix" && mix ? Allocation : steps[current][2]);
  const next = ["brief","compare","tools"].includes(page)?null:steps[current + 1]?.[0];
  const questions = {
    why:
      factors.length === 3
        ? g.a.ctr < g.b.ctr && g.delta > 0
          ? t("클릭률은 높은데 왜 더 비쌀까?", "Why is higher CTR costing more per result?")
          : t(
              "클릭이 달랐을까, 클릭 후 " + r.label + " 비율이 달랐을까?",
              "Did click rate or outcomes per click differ?",
            )
        : factors[0]?.id === "CPC"
          ? t("클릭 비용과 클릭 대비 성과로 나눠보기", "Separate click cost and outcomes per click")
          : t("노출 비용과 반응률로 나눠보기", "Separate impression cost and response"),
    days: t("하루를 빼도 같은 결론일까?", "Does it hold without one day?"),
    target: t("같은 광고비로 몇 건이 더 필요할까?", "How many outcomes would meet my target?"),
    decision: t("그래서 다음에 뭘 확인할까?", "What should I check next?"),
  };
  const chooser = groups.length > 1 ? (
          <label>
            {t("분석 대상", "Focus")}
            <select value={g.id} onChange={(e) => choose(groups.find((x) => x.id === e.target.value))}>
              {groups.map((x) => (
                <option key={x.id} value={x.id} disabled={x.b.cost == null}>
                  {targetName(x, t)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <b>{targetName(g, t)}</b>
        );
  if (coach && page==="find") return (
    <section className={d.flow} aria-label={t("내 리포트 탐색","Explore this report")}>
      {!r.google&&<Recheck ctx={ctx} />}
      <FirstRun key={JSON.stringify([g.id,r.key,r.mapping.result,r.start,r.end,pending.basename])} ctx={ctx} questions={questions} chooser={chooser}
        evidence={<Evidence ctx={ctx}/>}
        warning={!g.partial&&g.b.result>0&&(proof.one||!!proof.flips?.length)?<Guard ctx={ctx}/>:null}
        practiceUpload={pending.sampleUpload?replaceFile:null}
        menu={<ReviewMenu ctx={ctx} steps={steps} go={go} page={page} replaceFile={pending.sampleUpload?null:replaceFile}/>}
        advanced={!r.google&&r.ready && <div className={d.tools}>
          <button className={s.link} onClick={run}>{t("두 주의 변화 분석하기","Compare the two weeks")} <ChevronRight size={15}/></button>
          <Planner ctx={ctx}/>
        </div>}>
        {children}
      </FirstRun>
    </section>
  );
  return (
    <section className={d.flow} aria-label={t("내 리포트 탐색", "Explore this report")}>
      {page === "find" && <Recheck ctx={ctx} />}
      {plus?<ReviewMenu ctx={ctx} steps={steps} go={go} page={page} replaceFile={replaceFile}/>:<div className={d.progress}>
        {steps.map(([id, label], i) => (
          <button
            key={id}
            aria-current={id === page ? "step" : undefined}
            disabled={i > current}
            onClick={() => go(id)}
          >
            {i < current ? <Check size={15} /> : i + 1} {label}
          </button>
        ))}
      </div>}
      <div className={d.focus}>
        {page !== "find" && (
          <button className={s.link} onClick={() => go(steps[Math.max(current - 1, 0)][0])}>
            <ArrowLeft size={15} />
            {t("뒤로", "Back")}
          </button>
        )}
        {chooser}
      </div>
      {visit?.rules.lag>0 && <small>{t("광고비 점검과 동일하게 끝 "+visit.rules.lag+"일 제외 · "+visit.range.end+"까지",
        "Spend check cutoff "+visit.range.end+" · excluded the last "+visit.rules.lag+(visit.rules.lag===1?" day":" days"))}</small>}
      {r.reason && <small>{r.reason}</small>}
      {view.days.length > 0 && days.some((x) => x.a.cost == null || x.b.cost == null) && (
        <small>
          {t(
            "이 대상에 빠진 날짜가 있어요. 보고된 행만 합산했고 같은 요일 검증은 보류했어요.",
            "Some dates are missing. Totals use available rows. The weekday test is unavailable.",
          )}
        </small>
      )}
      <View ctx={ctx}>{page === "decision" ? children : page==="tools"?<>{children}<ToolShelf related focus={lead?.id}/></>:null}</View>
      {ctx.plan&&page!=="decision"&&<p className={d.notice}>{ctx.advice.test}</p>}
      {next && (
        <div className={d.actions}>
          <button className={s.primary} onClick={() => go(next)}>
            {questions[next]}
            <ArrowRight size={18} />
          </button>
          {page === "find" && mix && (
            <button className={s.link} onClick={() => go("mix")}>
              <ChartNoAxesColumn size={18} />
              {t("예산이 옮겨간 영향도 있을까?", "Did the budget mix matter?")}
            </button>
          )}
        </div>
      )}
      {plus&&!r.google&&!["tools","brief"].includes(page)&&<Further ctx={ctx}/>}
      {page === "find" && <Priority ctx={ctx} />}
      {!["decision","tools","brief"].includes(page) && (
        <details className={d.more} key={pending.basename}>
          <summary>
            {r.google?t("구글에서 다음 CSV 받기","Get another Google Ads report"):!view.pair
              ? t("언제부터 달라졌을까? 일별 CSV 받기", "When did it change? Get daily data")
              : t("랜딩 조회·매출 등 다른 지표 확인하기", "Check more metrics from Meta")}
          </summary>
          {children}
        </details>
      )}
      {!r.google&&r.ready && (
        <div className={d.tools}>
          <button className={s.link} onClick={run}>
            {t("두 주의 변화 분석하기", "Compare the two weeks")} <ChevronRight size={15} />
          </button>
          <Planner ctx={ctx} />
        </div>
      )}
    </section>
  );
}
