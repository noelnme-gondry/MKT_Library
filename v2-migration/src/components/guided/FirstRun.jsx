"use client";
import VisualExplorer from "./VisualExplorer";
import { ArrowRight, ArrowDown, ChartNoAxesColumn, ChevronDown, MousePointerClick, Files } from "lucide-react";
import { change, ratio } from "@/lib/guidedComparison";
import { costTarget } from "@/lib/discovery";
import { delivery, reductionOptions, targetPrice } from "@/lib/weeklyLoop";
import { number, percent } from "./context";
import { rate } from "./labState";
import ReportDesk, { ScopeComparison } from "./ReportDesk";
import {reviewMode} from "./MessageReview";
import {jump} from "./labState";
import {ActionPath} from "./ActionPath";
import { WeekResult, SaveWeek } from "./WeekCheck";
import { MonitorEntry } from "./MonitorEntry";
import { useJourney } from "./LibraryPlus";
import s from "./Learning.module.css";
import c from "./FirstRun.module.css";

const named = (g, t) => g.name || t("파일 전체", "All rows");
function Metric({ title, value, sub }) {
  return (
    <div>
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{sub}</small>
    </div>
  );
}
function headline(ctx) {
  const { g, view, t, title, fmt, priority } = ctx;
  const name = named(g, t);
  if (!g.b.cost) return t("집행 금액이 있는 대상부터 확인하세요", "Start with an item that has spend");
  if (g.partial) return t("‘" + name + "’에 빠진 날짜가 있어요", "Missing dates for " + name);
  if (g.b.result === 0)
    return t(
      "‘" + name + "’ 지출은 " + fmt(g.b.cost) + ", "+view.source.label+" 0건이 기록됐어요",
      name + " spent " + fmt(g.b.cost) + " with no results",
    );
  if (view.pair) return title;
  const share = ratio(g.b.cost, priority.total.cost);
  if (priority.all.length > 1 && share >= 0.7)
    return t(
      "‘" + name + "’에 광고비의 " + rate(share) + "가 집중됐어요",
      name + " accounts for " + rate(share) + " of spend",
    );
  if (!g.a || g.a.result === 0)
    return t(
      view.source.label + " 한 건당 비용은 " + fmt(g.b.cpa) + "입니다",
      fmt(g.b.cpa) + " per " + view.source.label,
    );
  if (g.b.cost > g.a.cost && g.b.result < g.a.result) return title;
  if (g.gap > 0)
    return t(
      "‘" + name + "’의 " + view.source.label + "당 비용이 다른 대상보다 " + number(g.delta, 1) + "% 높아요",
      name + " costs " + percent(g.delta) + " more per result than the rest",
    );
  return title;
}

function Insight({ ctx }) {
  const { t, g, view, fmt, priority, lead, names } = ctx;
  const source = view.source;
  const concentration = !view.pair && priority.all.length > 1 && g.b.cost >= 0.7 * priority.total.cost;
  const other = priority.exception;
  if (g.partial)
    return t(
      "집행한 날짜와 누락된 행을 먼저 확인하세요. 한쪽에만 있는 날짜가 섞이면 단가가 달라 보일 수 있어요.",
      "Check missing rows and delivery dates before comparing rates.",
    );
  if (!g.b.cost) return t("집행이 0인 기간의 단가는 비교에 쓰지 않아요.", "No spend in this window.");
  if (!g.b.result)
    return t(
      "예산을 바꾸기 전에 광고 관리자에서 성과 열과 집계 지연부터 확인하세요. 0건이면 건당 비용은 계산할 수 없어요.",
      "Check event tracking and reporting lag first. Unit cost is undefined with zero results.",
    );
  if (priority.stoppedOnly || delivery(g) === "stopped")
    return t(
      "파일의 게재 상태가 비활성이에요. 재집행을 검토할 때 쓸 수 있는 과거 기록이에요.",
      "Delivery is inactive in this report. Treat this as historical context.",
    );
  if (concentration && other && other.g.gap / priority.total.cost < 0.01)
    return t(
      "‘" +
        named(other.g, t) +
        "’의 단가는 나머지 평균보다 " +
        number(other.g.delta, 2) +
        "% 더 높지만, 지출은 전체의 " +
        rate(other.share) +
        "예요. " +
        (other.delivery === "stopped" ? "게재 상태도 비활성이에요. " : "") +
        "같은 건수에 나머지 평균 단가를 적용해 보면 차이는 " +
        fmt(other.g.gap) +
        ", 전체 지출의 " +
        rate(other.g.gap / priority.total.cost) +
        "예요.",
      named(other.g, t) +
        " costs " +
        percent(other.g.delta) +
        " more per result, but uses " +
        rate(other.share) +
        " of spend. " +
        (other.delivery === "stopped" ? "Delivery is inactive. " : "") +
        "At the other items’ average cost, the difference would be " +
        fmt(other.g.gap) +
        " or " +
        rate(other.g.gap / priority.total.cost) +
        " of total spend.",
    );
  if (view.pair && g.delta > 0 && lead?.amount > 0)
    return t(
      "단가 상승에 가장 크게 작용한 지표는 " +
        names[lead.id] +
        "입니다. " +
        (lead.id === "CTR"
          ? "노출 위치별로도 클릭률이 내려갔는지 보세요."
          : lead.id === "CVR"
            ? "클릭한 사람이 실제로 페이지에 도착했는지 확인하세요."
            : lead.id === "CPM"
              ? "더 비싼 위치에 노출이 몰렸는지 보세요."
              : "어느 단계부터 달라졌는지 확인하세요."),
      names[lead.id] +
        " accounts for the largest part of the price increase. Inspect its breakdown before changing spend.",
    );
  if (view.pair && g.delta != null && g.delta <= 0)
    return t(
      "건당 비용은 오르지 않았어요. 성과 건수가 줄었다면 예산이나 노출도 줄었는지 먼저 보세요.",
      "Unit cost did not rise. Compare volume with changes in spend and impressions.",
    );
  if (!view.pair && g.a && g.gap > 0)
    return t(
      "같은 건수를 다른 대상의 평균 단가로 계산했을 때의 차이는 " +
        fmt(g.gap) +
        "예요. 타깃이나 게재 위치가 달라서 생긴 차이일 수도 있어요.",
      "The gap at peer unit cost is " + fmt(g.gap) + ". Audience and placement differences may matter.",
    );
  if (source.isLink)
    return t(
      "이 파일로는 클릭까지 확인할 수 있어요. 구매 효율을 보려면 구매 건수도 필요해요.",
      "This measures clicks. Include purchases to see cost per order.",
    );
  return t(
    "지금 단가로 목표를 맞출 수 있는지 계산해 보세요. 추세를 보려면 일별 자료가 필요해요.",
    "Check the cost against your target. Daily data is needed for trends.",
  );
}

function EvidenceBars({ ctx }) {
  const { view, g, t, fmt, priority } = ctx;
  const week = !!view.pair && !g.partial;
  const rows = week
    ? [
        [t("직전 7일", "Prior week"), g.a.cpa],
        [t("최근 7일", "Latest week"), g.b.cpa],
      ]
    : [
        [named(g, t), g.b.cost],
        [
          t("나머지 합계", "Other spend"),
          g.b.cost == null || priority.total.cost == null ? null : priority.total.cost - g.b.cost,
        ],
      ];
  const max = Math.max(0, ...rows.map((x) => x[1] || 0));
  if (!max || (!week && priority.all.length < 2) || rows.some((x) => x[1] == null)) return null;
  return (
    <figure className={c.chart}>
      <figcaption>
        {week ? t("건당 비용 비교", "Cost per result") : t("광고비가 쓰인 곳", "Where spend went")}
      </figcaption>
      {rows.map(([label, v], i) => (
        <div className={c.line} key={i}>
          <div className={c.row}>
            <span>{label}</span>
            <b>{fmt(v)}</b>
          </div>
          <div className={c.rail}>
            <i data-main={week ? i === 1 : i === 0} style={{ width: (100 * v) / max + "%" }} />
          </div>
        </div>
      ))}
    </figure>
  );
}

function Lens({ ctx, pct, set }) {
  const { view, g, t, fmt } = ctx;
  const track = useJourney();
  const goal = targetPrice(g.b.cpa, pct),
    target = costTarget(g.b, goal);
  if (!target || g.partial || !g.b.cost) return null;
  const clicks = view.source.isLink,
    base = clicks ? g.b.impressions : g.b.clicks;
  const rateTitle = clicks ? t("클릭률", "CTR") : t("클릭 대비 성과", "Results per click");
  return (
    <section className={c.lens}>
      <div className={c.row}>
        <b>{t("건당 비용을 얼마나 낮추고 싶나요?", "Try a lower unit cost")}</b>
        <div className={c.segments}>
          {reductionOptions.map((x) => (
            <button
              key={x}
              aria-pressed={pct === x}
              onClick={() => {
                set(x);
                track("first_target_tested", "cost");
              }}
            >
              −{x}%
            </button>
          ))}
        </div>
      </div>
      <p>
        {t(
          "지출을 " + fmt(g.b.cost) + "로 유지하면 " + view.source.label + " " + number(g.b.result,2) + "건에서 ",
          "Keeping spend at " + fmt(g.b.cost) + ", move from " + number(g.b.result,2) + " to ",
        )}
        <strong>{t("최소 " + number(target.target) + "건", "at least " + number(target.target))}</strong>
        {t(
          "이 필요해요. 지금보다 " + number(target.gap) + "건 더 필요합니다. ",
          " results (" + number(target.gap) + " more). ",
        )}
        {base > 0 && (
          <>
            {rateTitle} {rate(g.b.result / base)} → {rate(target.target / base)}.
          </>
        )}
      </p>
      <small>
        {t(
          "건당 목표 " +
            fmt(goal) +
            " · " +
            (base > 0 ? (clicks ? "노출 수" : "클릭 수") + "도 같다고 가정한 계산이에요. " : "") +
            "실제 성과 예측은 아니에요.",
          "Target " + fmt(goal) + ". Assumes fixed volume of the input. This is a scenario.",
        )}
      </small>
    </section>
  );
}

export default function FirstRun({
  ctx,
  questions,
  children,
  chooser,
  menu,
  advanced,
  practiceUpload,
  evidence,
  warning,
}) {
  const { view, priority, t, g, go, fmt, pending, factors } = ctx;
  const r = view.source;
  const lens = !!ctx.state.lens;
  const pct = ctx.state.reduction ?? 10;
  const set = (value) => ctx.patch({ reduction: value, price: undefined });
  const track = useJourney();
  const reference = g.a && g.a.cpa > 0 && !g.partial ? g.a : null;
  const basis = view.pair ? t("직전 7일", "Prior week") : t("나머지", "Other items");
  const relative = reference && g.b.cpa > 0 ? change(reference.cpa, g.b.cpa) : null;
  const verb = view.source.isLink ? t("클릭당 비용", "Cost per click") : t("건당 비용", "Cost per result");
  const showDrivers = factors.length > 0 && (!priority.exception || view.pair || g.b.cost < priority.total.cost * 0.7);
  const daily = !r.google&&r.ready && r.grain === "daily";
  const secondary=<>
    <div className={c.actions}>
        {showDrivers ? (
          <button className={s.primary} onClick={() => go("why")}>
            {questions.why}
            <ArrowRight size={16} />
          </button>
        ) : g.b.cpa > 0 && !g.partial ? (
          <button
            className={s.primary}
            aria-expanded={lens}
            onClick={() => {
              ctx.patch({ lens: !lens, reduction: lens ? null : pct, price: undefined });
              track("first_target_opened", "cost");
            }}
          >
            {t("단가를 낮추려면 몇 건 더 필요할까?", "How many more results would it take?")}
            <ArrowDown size={16} />
          </button>
        ) : (
          <button className={s.primary} onClick={() => go("tools")}>
            {t("집계에 필요한 항목 확인", "Check required fields")}
          </button>
        )}
        {showDrivers && ctx.mix && (
          <button className={s.link} onClick={() => go("mix")}>
            <ChartNoAxesColumn size={16} />
            {t("예산이 옮겨간 영향도 있을까?", "Did the budget mix matter?")}
          </button>
        )}
        {!showDrivers && factors.length > 0 && (
          <button className={s.link} onClick={() => go("why")}>
            {questions.why}
            <ArrowRight size={15} />
          </button>
        )}
      </div>
      {lens && !showDrivers && <Lens ctx={ctx} pct={pct} set={set} />}
  </>;
  const embeddedGuide = ctx.plan&&ctx.state.openCase&&(!view.pair||(!ctx.plan.split&&ctx.plan.driver==="CTR")||ctx.plan.kind==="landing"||ctx.plan.kind==="missing");
  const mode=ctx.plan&&pending.practice!=="daily"&&reviewMode(ctx);
  if(mode&&!ctx.state.library)return <WeekResult ctx={ctx}><ReportDesk mode={mode} ctx={ctx} chooser={chooser} title={headline(ctx)} warning={warning} practiceUpload={practiceUpload}>{children}</ReportDesk></WeekResult>;
  return (
    <WeekResult ctx={ctx}><div className={c.wrap}>
      {mode&&<button className={s.link} onClick={()=>{ctx.patch({library:false});jump()}}>{t("진단으로 돌아가기","Back to diagnosis")}</button>}
      <section className={c.focus}>
        <div className={c.row}>
          <b className={c.eyebrow}>
            <MousePointerClick size={16} />
            {t("먼저 볼 곳", "Start here")} · {r.label}
          </b>
          {chooser}
        </div>
        <h2 data-review-heading="" tabIndex={-1}>{headline(ctx)}</h2>
        <VisualExplorer ctx={ctx}/>
        {ctx.plan && <ScopeComparison ctx={ctx} />}
        <p tabIndex={-1} data-plot-next="" style={{scrollMarginTop:90}}>
          {ctx.plan&&!(ctx.plan.kind==="offset"&&!r.google&&priority.exception)?ctx.advice.why:<Insight ctx={ctx} />}
          {ctx.plan?.kind==="offset"&&!r.google&&priority.exception&&<> {ctx.advice.why}</>}
        </p>
        <div className={c.metrics}>
          <Metric
            title={t("지출", "Spend")}
            value={fmt(g.b.cost)}
            sub={view.pair ? t("최근 7일", "Latest week") : t("보고 기간 합계", "Report total")}
          />
          <Metric
            title={r.label}
            value={number(g.b.result,2)}
            sub={g.b.ctr != null ? t("클릭률 ", "CTR ") + rate(g.b.ctr) : t("기록된 건수", "Recorded results")}
          />
          <Metric
            title={verb}
            value={fmt(g.b.cpa)}
            sub={
              !view.pair && priority.all.length > 1
                ? t("전체 평균 ", "All items ") + fmt(priority.total.cpa)
                : relative != null
                  ? basis + t(" 대비 ", " ") + percent(relative)
                  : t("지출 ÷ 성과", "Spend ÷ results")
            }
          />
        </div>
        {!ctx.plan&&view.pair && <EvidenceBars ctx={ctx} />}
        {(priority.all.length > 1||ctx.plan&&view.pair) && (
          <details className={c.rule}>
            <summary>
              {view.pair
                ? t("두 주의 단가와 판단 기준 보기", "Compare unit costs and criteria")
                : t("광고비 분포와 판단 기준 보기", "See spend and ranking criteria")}{" "}
              <ChevronDown size={15} />
            </summary>
            {(!view.pair||ctx.plan) && <EvidenceBars ctx={ctx} />}
            <small>
              {t(
                "비활성으로 표시된 광고는 뒤로 보냅니다. 비교 단가와의 차액이나 성과 0건 지출이 전체 지출의 1% 이상이면 금액이 큰 순서로, 그 밖에는 지출이 큰 순서로 먼저 보여줘요. 1%는 화면 정렬 기준입니다.",
                "Inactive items come last. Prioritize cost gaps or spend with zero results of at least 1% of total spend, otherwise rank by spend. The threshold only orders the display.",
              )}
            </small>
          </details>
        )}
        <small>
          {!view.pair
            ? !r.range && r.grain === "daily"
              ? t(
                  "파일 전체를 합산했어요. 직전 주와 비교하려면 최근 14일을 빠짐없이 넣어주세요. ",
                  "Totals shown. Include 14 consecutive days for weekly trends. ",
                )
              : t("기간 합계에서는 언제부터 나빠졌는지 알 수 없어요. ", "Totals cannot show when a change began. ")
            : t("최근 7일과 그 직전 7일을 비교했어요. ", "Latest week versus the prior week. ")}
          {r.google?r.isLink?t("클릭 기준입니다. 구매 효과는 판단할 수 없어요.","Clicks only. Purchase outcomes are unknown."):t("전환수는 구글의 기여도 배분에 따라 소수일 수 있어요.","Google Ads may assign fractional conversion credit."):r.isLink
            ? t(
                "현재 성과는 링크 클릭입니다. 이 값으로 구매 비용을 판단할 수 없어요.",
                "This measures link clicks, not purchases.",
              )
            : t("단가 차이만으로 원인을 단정할 수 없어요.", "A gap alone cannot prove a cause.")}
        </small>
      </section>
      {warning}
      {priority.zero.length > 0 && g.b.result !== 0 && (
        <div className={c.caution}>
          <b>
            {t(
              "성과 0건으로 기록된 대상 " + priority.zero.length + "개",
              "Zero results for " + priority.zero.length + " items",
            )}
          </b>
          <p>
            {t(
              "지출이 가장 큰 ‘" +
                named(priority.zero[0].g, t) +
                "’(" +
                fmt(priority.zero[0].g.b.cost) +
                ")의 집계부터 확인하세요.",
              "Check reporting for " + named(priority.zero[0].g, t) + " first.",
            )}
          </p>
        </div>
      )}
      {ctx.plan&&<ActionPath ctx={ctx}>{children}</ActionPath>}
      {practiceUpload}
      {!ctx.plan?secondary:null}
      {daily && <MonitorEntry view={view} />}
      {!ctx.plan&&!pending.sampleUpload && <SaveWeek ctx={ctx} />}
      {!embeddedGuide&&<details className={c.guide}>
        <summary>
          <Files size={17} />
          {r.google?t("구글에서 일별·검색어 CSV 받기","Get daily or search term data from Google"):!view.pair
            ? t("언제부터 달라졌을까? 메타에서 일별로 받는 법", "When did it change? Export by day")
            : t("클릭 이후 성과와 매출까지 확인하려면", "Check post-click results and revenue")}
          <ChevronDown size={16} />
        </summary>
        {children}
      </details>}
      <div className={c.more}>
        <h3>{t("같은 파일로 더 알아보기", "Explore this file")}</h3>
        <details className={c.guide}>
          <summary>
            {t("근거 수치와 해석할 때 주의할 점", "Review the figures and caveats")} <ChevronDown size={16} />
          </summary>
          {evidence}
        </details>
        {ctx.plan&&!r.google&&<details className={c.guide}>
          <summary>{t("목표 단가 계산과 다른 분석 질문","Target calculator and additional questions")} <ChevronDown size={16}/></summary>
          {secondary}
        </details>}
        {menu}
        <div className={c.actions}>
          <button className={s.link} onClick={() => go("tools")}>
            {t("다음 분석 찾아보기", "Explore deeper analyses")}
            <ArrowRight size={15} />
          </button>
          <a className={s.link} href="#qna">
            {t("운영자에게 질문하기", "Ask the operator")}
          </a>
        </div>
        {advanced}
      </div>
      {pending.sampleUpload && (
        <small>{t("실습 기록은 내 데이터와 분리해요.", "Practice stays separate from your reports.")}</small>
      )}
    </div></WeekResult>
  );
}
