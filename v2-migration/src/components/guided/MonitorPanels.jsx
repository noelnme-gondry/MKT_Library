"use client";
import { TrendStrip } from "./VisualEvidence";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, ScanLine, ChartNoAxesCombined } from "lucide-react";
import { budgetPlan, minResults, cutLimit, recentDrivers, spendVerdict } from "@/lib/spendMonitor";
import { addDays } from "@/lib/budgetPlanner/plannerStats";
import { drillWindow } from "@/lib/monitorExploration";
import { jump } from "./labState";
import { fmtChange, fmtDriverChange, number, percent } from "./context";
import s from "./Learning.module.css";
import d from "./Monitor.module.css";

const names = (t) =>
  t(
    {
      alert: "3일 연속",
      spike: "일시 초과",
      low: "표본 주의",
      clear: "연속 초과 없음",
      zero: "성과 0건",
      hold: "판단 보류",
    },
    {
      alert: "3-day alert",
      spike: "Brief spike",
      low: "Low volume",
      clear: "No streak",
      zero: "No results",
      hold: "On hold",
    },
  );
const outcomes = (t) =>
  t(
    {
      high: "계속 초과",
      inside: "경보선 아래",
      missing: "대조 불가",
      pending: "집계 대기",
      low: "판단 보류",
      zero: "성과 0건",
    },
    {
      high: "Still high",
      inside: "Below alert",
      missing: "Unmatched",
      pending: "Pending",
      low: "On hold",
      zero: "No results",
    },
  );
// The engine's inclusive decision is unchanged. Compare before formatting,
// tolerating only arithmetic noise from the weighted reference and multiplier.
function weeklyReadout(item, threshold, fmt, t) {
  const limit = item.unit ? item.unit * (1 + threshold / 100) : null;
  const actual = item.week?.cpa;
  const available = ["inside","high"].includes(item.outcome) && Number.isFinite(actual) && Number.isFinite(limit) && limit > 0;
  const equal = available && Math.abs(actual-limit) <= 4 * Number.EPSILON * Math.max(actual,limit);
  const sign = equal ? "=" : actual < limit ? "<" : ">";
  const collision = available && fmt(actual) === fmt(limit);
  // Show enough decimals to distinguish the costs, without changing the
  // underlying comparison or turning a positive sub-cent cost into zero.
  const digits = collision && !equal
    ? Math.min(12, Math.max(3, -Math.floor(Math.log10(Math.abs(actual - limit)))))
    : undefined;
  const cost = (value, places) => {
    if (value > 0 && fmt(value) === fmt(0)) {
      const minimum = Math.min(12, 1 - Math.floor(Math.log10(value)));
      return fmt(value, Math.max(places ?? 0, minimum));
    }
    return fmt(value, places);
  };
  const line = cost(limit, digits);
  const current = equal ? line : cost(actual, digits);
  const showSign = collision && (equal || current !== line);
  const status = equal ? t("경보선과 같음","At limit")
    : available && sign==="<" && item.outcome==="high" ? t("경보선 근처 · 허용 오차 내","Near limit · within tolerance")
    : outcomes(t)[item.outcome];
  return {status, line, current, prior:cost(item.cpa), separator:showSign ? " "+sign+" " : " · "};
}
const actions = (t) =>
  t(
    { watch: "유지하고 관찰", creative: "소재 교체", landing: "랜딩 점검", budget: "예산 조정" },
    { watch: "Keep watching", creative: "Change creative", landing: "Check landing", budget: "Adjust budget" },
  );
const label = (g, t) => g.name || t("리포트 전체", "All rows");
const short = (day) => day.slice(5).replace("-", "/");

function MiniChart({ g, t, fmt }) {
  const points = g.trend;
  const [index,setIndex] = useState(null);
  const point = points[index];
  const max = Math.max(0, ...points.flatMap((p) => [p?.cpa || 0, p?.unit || 0])) || 1;
  const y = (v) => 110 - (v / max) * 90;
  return (
    <figure className={d.chart}>
      <figcaption>
        <span>{t("일별 건당 비용", "Daily unit cost")}</span>
        <span>{t("점선은 기준 단가", "Dashed line = reference")}</span>
      </figcaption>
      <div className={d.plot}>
      <svg
        viewBox="0 0 420 128"
        role="img"
        aria-label={t(
          "최근 14일 건당 비용과 기준 단가. 빈 칸은 비교 불가.",
          "14-day costs vs. reference. Gaps represent unavailable values.",
        )}
      >
        {[20, 65, 110].map((y) => (
          <path key={y} d={"M0 " + y + "H420"} stroke="#dbe5de" strokeWidth="1" />
        ))}
        {points.map((p, i) => (
          <g key={i}>
            <title>{p ? p.date + " · " + fmt(p.cpa) + " / " + fmt(p.unit) : "—"}</title>
            {p?.cpa != null && (
              <rect
                x={i * 30 + 5}
                y={y(p.cpa)}
                width="20"
                height={110 - y(p.cpa)}
                rx="3"
                fill={i < 11 ? "#b1d2bf" : g.status === "alert" ? "#e0763e" : "#117354"}
              />
            )}
            {p?.unit > 0 && (
              <path
                d={"M" + i * 30 + " " + y(p.unit) + "h30"}
                stroke="#153f31"
                strokeWidth="2.2"
                strokeDasharray="5 3"
              />
            )}
          </g>
        ))}
      </svg>
      <div className={d.pickDay}>
        {points.map((p,i)=><button type="button" key={i} disabled={!p}
          aria-label={p?p.date+" · "+fmt(p.cpa):t("자료 없음","Missing day")}
          aria-pressed={index===i} onClick={()=>setIndex(i===index?null:i)}/>)}
      </div>
      </div>
      <div className={d.selectedDay} aria-live="polite">
        {point?<><b>{point.date} · {fmt(point.cpa)}</b> {fmt(point.cost)} ÷ {number(point.result,2)} · {t("기준 ","Ref. ")}{fmt(point.unit)}</>:t("막대를 누르면 그날의 지출과 성과를 볼 수 있어요.","Select a bar for daily spend and results.")}
      </div>
    </figure>
  );
}
export function holdReason(g,t) {
  if (g.status === "hold") {
    if (!g.recent) return t("최근 3일의 행이나 값이 빠졌어요. 일별 지출과 성과를 다시 받아 주세요.",
      "Recent days or values are missing. Export all three days with spend and results.");
    if (!g.recent.cost || g.days?.some(day=>!day)) return t("최근 3일 중 지출이 없는 날이 있어요. 게재 상태를 확인하세요.",
      "A recent day has no spend. Check delivery for all three days.");
    return t("비슷한 지출의 같은 요일 기준을 계산할 수 없어요. 이전 4주를 포함하거나 목표 단가를 입력하세요.",
      "No usable weekday benchmark at similar spend. Include four prior weeks or enter a target cost.");
  }
  const dates = g.days.filter(day=>day.result===0).map(day=>day.date.slice(5).replace("-","/")).join(", ");
  if (dates) return t(dates+"에 성과가 0건이에요. 해당 날짜의 전환 집계와 링크를 확인하세요.",
    "Zero results on "+dates+". Check tracking and links for those dates.");
  if (g.recent.result < minResults) {
    const count=number(g.recent.result,2);
    return t("최근 3일 성과가 "+count+"건으로 기준 "+minResults+"건보다 적어요. 전환 집계가 끝난 뒤 다시 확인하세요.",
      "Only "+count+" results in three days. At least "+minResults+" are needed. Recheck after attribution settles.");
  }
  return t("기준 요일의 성과가 "+minResults+"건 미만이에요. 이전 4주를 포함해 다시 받으세요.",
    "Fewer than "+minResults+" reference results. Include the four prior weeks.");
}
function advice(g, t) {
  if (g.status === "zero")
    return t(
      "3일간 지출이 있고 성과는 0건이에요. 전환 집계와 링크를 먼저 확인하세요. 단가를 계산할 수 없어요.",
      "Spend with zero results. Check tracking and links first. Unit cost is undefined.",
    );
  if (g.status === "hold" || g.status === "low") return holdReason(g,t);
  if (g.status === "clear")
    return t(
      "지금 기준에선 3일 연속 오른 신호가 없어요. 낮은 수익성까지 배제할 수는 없어요.",
      "No persistent spike. Profitability still needs a separate check.",
    );
  if (g.status === "spike")
    return t(
      "일부 날짜만 경보선 이상이에요. 같은 현상이 이어지는지 확인하세요.",
      "Only some dates reached or exceeded the limit. Check for persistence.",
    );
  return t(
    "비용이 오른 구간을 확인하세요. 노출 단가가 올랐는지, 클릭이 줄었는지, 클릭 뒤 성과가 줄었는지 나눠볼 수 있어요.",
    "Check CPM, click rate and results per click to locate the change.",
  );
}

function Drivers({ view, g, report, t, fmt }) {
  const drivers = recentDrivers(view, g.id, report.date);
  const driver = drivers[0];
  if (g.status !== "alert" || !(driver?.amount > 0)) return <p>{advice(g, t)}</p>;
  const names = t(
    { CPM: "노출 1천 회 비용", CTR: "클릭률", CPC: "클릭 단가", CVR: "클릭 대비 성과 비율" },
    { CPM: "CPM", CTR: "CTR", CPC: "CPC", CVR: "Results per click" },
  );
  const first =
    driver.id === "CTR"
      ? t("소재와 노출 위치", "creative and placements")
      : driver.id === "CVR"
        ? t("랜딩과 전환 집계", "landing and conversion reporting")
        : t("노출 위치와 입찰", "placements and bids");
  return (
    <div className={d.driver}>
      <strong>{t(first + "부터 확인하세요.", "Check " + first + " first.")}</strong>
      <p>
        {t(
          "지난주 같은 3일과 비교한 단가 차이예요. 변화를 수치로 나눈 결과로 원인은 더 확인해야 해요.",
          "Unit cost breakdown vs. the same three days last week. Causes need investigation.",
        )}
      </p>
      {drivers.map((x) => {
        const format = ["CVR", "CTR"].includes(x.id) ? (v) => number(v * 100, 2) + "%" : fmt;
        return (
          <div key={x.id} className={d.row}>
            <span>
              {names[x.id]} · {format(x.first)} → {format(x.second)}
            </span>
            <b>{fmtDriverChange(x, fmt)}</b>
          </div>
        );
      })}
    </div>
  );
}
export function WatchList({ view, report, t, fmt, unitFmt, chosen, choose, actionsById, mark, open }) {
  const [query, search] = useState("");
  const [count, more] = useState(8);
  const rows = report.groups.filter((g) =>
    (label(g, t) + " " + g.code + " " + g.parent).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const g = rows.find((g) => g.id === chosen) || rows[0];
  const range = g && drillWindow(report,g.id);
  return (
    <div className={d.workspace}>
      <section className={d.queue}>
        <div className={d.row}>
          <h2>{t("먼저 볼 순서", "Review queue")}</h2>
          <small>
            {t("최근 7일 집행", "Active in last 7 days")} · {number(report.groups.length)}
          </small>
        </div>
        {report.groups.length > 6 && (
          <input
            type="search"
            aria-label={t("이름이나 ID 검색", "Filter by name or ID")}
            placeholder={t("이름이나 ID 검색", "Name or ID")}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              more(8);
            }}
          />
        )}
        {!rows.length && <p>{t("일치하는 대상이 없어요.", "No matching items.")}</p>}
        {rows.slice(0, count).map((item) => (
          <button key={item.id} className={d.item} aria-pressed={g === item} onClick={() => choose(item.id)}>
            <span>
              <strong>{label(item, t)}</strong>
              <small>
                {item.code && item.code + " · "}
                {t("3일 지출 ", "3d spend ")}
                {fmt(item.recent?.cost)}
              </small>
              {item.trend&&<TrendStrip trend={item.trend}/>}
            </span>
            <span className={d.end}>
              <b data-kind={item.status}>
                {item.delta != null && item.status === "alert" ? percent(item.delta) : names(t)[item.status]}
              </b>
              <small>
                {item.status === "alert"
                  ? t("차액 ", "Gap ") + fmt(item.gap)
                  : t("건당 ", "Unit ") + unitFmt(item.recent?.cpa)}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
        {rows.length > count && (
          <button className={s.link} onClick={() => more(count + 20)}>
            {t("더 보기", "More")}
          </button>
        )}
        <small>
          {t(
            "3일 연속 경보선 이상인 대상을 차액순으로 표시해요. 0건과 표본 부족은 따로 분류해요.",
            "Persistent alerts first, ordered by gap. Zero and low volumes are separate.",
          )}
        </small>
      </section>
      {g && (
        <section className={d.detail}>
          <div className={d.row}>
            <h2>{label(g, t)}</h2>
            <b data-kind={g.status}>{names(t)[g.status]}</b>
          </div>
          <div className={d.stats}>
            <span>
              {t("기준 단가", "Reference")}
              <strong>{unitFmt(g.unit)}</strong>
            </span>
            <span>
              {t("최근 3일 단가", "Last 3 days")}
              <strong>{unitFmt(g.recent?.cpa)}</strong>
            </span>
            <span>
              {t("성과 건수", "Results")}
              <strong>{number(g.recent?.result)}</strong>
            </span>
          </div>
          <MiniChart key={JSON.stringify([g.id,report.date])} g={g} t={t} fmt={unitFmt} />
          <div className={d.dates}>
            {g.trend.slice(-3).map((p, i) => (
              <span key={i}>
                {short(addDays(report.date, i - 2))} <b>{unitFmt(p?.cpa)}</b>
              </span>
            ))}
          </div>
          <Drivers view={view} report={report} g={g} t={t} fmt={unitFmt} />
          <div className={d.wrap}>
            {range.missing.length > 0 ? <p role="status">
              {t("이 대상의 2주 분해만 보류 · 빠진 날 ", "Two-week breakdown on hold for this item · missing ")}
              {range.missing.join(", ")}.{" "}
              {t("같은 ID로 "+range.start+" – "+range.through+" 기간을 일별로 다시 받으세요.",
                "Export daily rows for the same ID, "+range.start+" – "+range.through+".")}
            </p> : <button className={s.link} onClick={() => open(g.id)}>
              {t("이 대상의 2주 지표 분해", "Break down two weeks")}
              <ArrowRight size={16} />
            </button>}
            <label>
              {t("이번 결정", "Decision")}{" "}
              <select value={actionsById[g.id] || "watch"} onChange={(e) => mark(g.id, e.target.value)}>
                {Object.entries(actions(t)).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>
      )}
    </div>
  );
}

export function Verification({ report, t, fmt }) {
  const events = report.events;
  const high = events.filter((e) => e.outcome === "high").length;
  const inside = events.filter((e) => e.outcome === "inside").length;
  return (
    <section className={d.panel}>
      <b className={d.kicker}>
        <ScanLine size={18} />
        {t("과거 경보 검증", "Historical check")}
      </b>
      <h2>
        {high + inside
          ? t(
              "지난 경보 " + (high + inside) + "건 중 " + high + "건은 이후 7일 단가가 경보선 이상이었어요",
              high + " of " + (high + inside) + " were at or above the limit over the next 7 days",
            )
          : t("아직 검증할 경보가 없어요", "No eligible past alerts")}
      </h2>
      <p>
        {high + inside
          ? t(
              "나머지 " + inside + "건은 7일 평균이 당시 경보선 아래였어요. 위의 경보선을 바꿔 비교해 보세요.",
              "The remaining " + inside + " dropped below their original thresholds. Try changing the threshold.",
            )
          : t(
              "일별 자료를 6~8주로 늘려보세요. 경보 뒤 7일이 모두 있어야 검증할 수 있어요.",
              "Try 6–8 weeks of daily rows. Each alert needs seven subsequent days.",
            )}
      </p>
      <details>
        <summary>
          {t("날짜별 근거와 보류 건", "Evidence and exclusions")} · {events.length}
        </summary>
        <p>
          {t(
            "당시까지의 자료에 같은 규칙을 적용해요. 같은 대상은 7일 동안 중복 경보를 빼요. 미래 적중률이나 조치의 효과를 뜻하지 않아요.",
            "Same rule, only prior data, seven-day cooldown per item. This does not measure predictive accuracy or intervention effects.",
          )}
        </p>
        <small>
          {t("보류·대조 불가·0건 ", "Excluded cases ")}
          {events.length - high - inside}
        </small>
        <div className={d.log}>
          {events.map((e) => {
            const readout = weeklyReadout(e, report.rules.threshold, fmt, t);
            return (
            <div key={e.id + e.date} className={d.row}>
              <span>
                {e.date} · {label(e, t)}{e.code && " · ID " + e.code}
                <small>
                  {t("이후 7일 ", "Next 7 days ")}{readout.current}
                  {readout.separator}{t("경보선 ", "Limit ")}{readout.line}
                </small>
              </span>
              <b data-kind={e.outcome}>{readout.status}</b>
            </div>
          );})}
        </div>
      </details>
    </section>
  );
}

// Native number fields expose "" for both empty and unfinished text. onInput
// fires even when that string stays empty (e.g. "-" followed by Backspace).
export function RuleAmount({ field, amount, value, setRule, placeholder, inputRef }) {
  const edit = ({ currentTarget: input }) =>
    setRule(field, input.validity.badInput ? null : input.value);
  return (
    <input ref={inputRef} type="number" min={amount.step} step={amount.step} max={amount.max}
      aria-invalid={!amount.valid}
      aria-describedby={amount.valid ? undefined : "watch-" + field + "-error"}
      placeholder={placeholder} value={value ?? ""} onInput={edit} onChange={edit} />
  );
}

export function Plan({ report, t, fmt, setRule, cap, amount, revision }) {
  const plan = report && amount.valid ? budgetPlan(report) : null;
  const capInput = useRef(null);
  // A remounted number input cannot recover an incomplete token such as "8e".
  // Keep the failed edit invalid until the user explicitly corrects or clears it.
  const unfinished = t("한도를 다시 입력하거나 ‘한도 비우기’를 선택하세요.",
    "Re-enter the amount or choose Clear cap.");
  useLayoutEffect(() => {
    capInput.current.setCustomValidity(cap === null ? unfinished : "");
  }, [cap, unfinished, revision]);
  function clearCap() {
    capInput.current.value = "";
    setRule("cap", "");
    capInput.current.focus();
  }
  return (
    <section className={d.panel}>
      {report && <b className={d.kicker}>
        <ChartNoAxesCombined size={18} />
        {t("다음 7일 예산", "Next 7 days")}
      </b>}
      {report && <h2>{t("얼마를 어디서 조정할까요?", "How much should you review?")}</h2>}
      <label>
        {t("이 파일에 포함된 대상의 지출 한도", "Spending cap for this report")}{" "}
        <RuleAmount key={revision} field="cap" inputRef={capInput} value={cap} amount={amount} setRule={setRule}
          placeholder={t("한도 입력", "Enter cap")} />
      </label>
      {!amount.valid && (
        <p role="alert" id="watch-cap-error">
          {t("지출 한도 · ", "Spending cap · ")}{cap === null ? unfinished : amount.hint}{" "}
          {t("수정 전에는 예산 계산과 저장, 다음 주 비교를 할 수 없어요.",
            "Budget estimates, saving and next-week review are paused.")}
        </p>
      )}
      {cap === null && <button type="button" className={s.link} onClick={clearCap}>
        {t("한도 비우기", "Clear cap")}
      </button>}
      {report && <>
      <p>
        {t("지난 7일 지출 ", "Last 7 days ")}
        <strong>{fmt(report.recent?.cost)}</strong>
        {plan && (
          <>
            {" "}
            · {t("같은 속도라면 초과 ", "Over cap at this pace ")}
            <strong>{fmt(plan.over)}</strong>
          </>
        )}
      </p>
      {plan && plan.over > 0 && (
        <>
          {plan.cuts.map((cut) => (
            <div className={d.row} key={cut.id}>
              <span>
                {label(cut, t)}
                <small>
                  {fmt(cut.cost)} → {fmt(cut.cost - cut.amount)}
                </small>
              </span>
              <b>{fmtChange(-cut.amount, fmt)}</b>
            </div>
          ))}
          {plan.rest > 0 && (
            <b>
              {t("아직 배분하지 않은 감액 ", "Unallocated reduction ")}
              {fmt(plan.rest)}
            </b>
          )}
        </>
      )}
      {plan && !plan.over && <p>{t("같은 속도라면 한도 안이에요.", "At the same pace you stay within the cap.")}</p>}

      <small>
        {t(
          "3일 연속 경보선 이상인 대상만 최근 7일 지출의 최대 " +
            cutLimit +
            "%씩 줄여보는 가정이에요. 실제 광고 설정은 바뀌지 않아요.",
          "A scenario cutting up to " + cutLimit + "% of weekly spend for each persistent alert. No ads are changed.",
        )}
      </small>
      </>}
    </section>
  );
}

function missingExplanation(item,t) {
  if (item.missing==="noSpend") return t("후속 7일 지출이 없어 단가를 계산할 수 없어요.","No spend in the next seven days. Unit cost is unavailable.");
  if (item.missing==="incomplete") return t("후속 실적 "+item.observed+"/7일. 빠진 날짜와 집계 열을 확인하세요.",
    "Follow-up data for "+item.observed+"/7 days. Check dates and reporting columns.");
  if (item.missing==="identity") return t("이번 파일에서 저장한 대상을 찾지 못했어요. ID와 필터를 확인하세요.",
    "Saved item not found in this file. Check the ID and filters.");
  return t("이전 기간에만 있어요. 후속 7일의 실적 행을 확인하세요.",
    "Only present in the earlier period. Check the seven follow-up days.");
}

export function Follow({ previous, feedback, report, t, fmt, selection }) {
  const {remaining,through}=feedback;
  const selected = selection && previous.items.find(item => item.id === selection);
  const tracked = selected && feedback.items.find(item => item.id === selection);
  const items = tracked ? [tracked, ...feedback.items.filter(item => item !== tracked)] : feedback.items;
  const {held,reviewed,zero}=spendVerdict(report);
  const unmatched=feedback.items.some(item=>item.outcome==="missing");
  const uncertain=held.length>0 || zero>0 || unmatched || remaining>0;
  const other=feedback.otherCodes.join(", ");
  return (
    <section className={d.follow} aria-labelledby="watch-follow">
      <div className={d.row}>
        <h2 id="watch-follow" tabIndex={-1}>{t("지난 결정, 그 후 7일", "Seven days after the review")}</h2>
        <b>
          {addDays(previous.date, 1)} — {feedback.due}
        </b>
        {selection && <button type="button" className={s.link} onClick={() => jump("#watch-current")}>
          {t("현재 3일 분석 보기", "View current 3 days")}
        </button>}
      </div>
      {selected && !tracked && <p>
        <strong>{label(selected,t)}{selected.code && " · "+selected.code}</strong>{" · "}
        {names(t)[selected.status]}{" · "}{actions(t)[selected.action]}<br />
        {["hold", "low"].includes(selected.status)
          ? t("지난 점검은 판단 보류였고 변경 결정도 없어 이번 비교에서 제외했어요.",
            "The previous check was on hold. No change was recorded, so this item was excluded.")
          : t("지난 점검에서 경보나 변경 결정이 없어 따로 추적하지 않았어요.",
            "There was no alert or decision to change this item, so it wasn’t tracked separately.")}
      </p>}
      {remaining>0 && <p role="status">
        <b>{t(report.date+"까지 반영 · "+remaining+"일 남음", "Through "+report.date+" · "+remaining+(remaining===1?" day":" days")+" left")}</b>{" "}
        {report.rules.lag>0 && t("끝 "+report.rules.lag+"일을 제외했어요. ","Skipped the last "+report.rules.lag+(report.rules.lag===1?" day. ":" days. "))}
        {t(feedback.start+" – "+through+" 기간을 일별로 다시 받으세요.",
          "Export daily rows for "+feedback.start+" – "+through+".")}
      </p>}
      {items.map((item) => {
        const readout = weeklyReadout(item, previous.rules.threshold, fmt, t);
        return (
        <div key={item.id} className={d.row}>
          <span>
            <strong>{label(item,t)}{item.renamed && " → "+item.renamed}</strong> · {actions(t)[item.action]}
            {item.code && <small>{item.renamed ? t("같은 ID · 이름 변경 ","Same ID · renamed ") : "ID "}{item.code}</small>}
            {item.nameConflict && <small>{t("같은 날 이름 불일치 · ID로 대조했어요.","Conflicting names on one day · matched by ID.")}</small>}
            {item.missing && <small>{missingExplanation(item,t)}</small>}
            <small>
              {t("당시 3일 ", "Prior 3d ")}{short(addDays(previous.date,-2))}–{short(previous.date)}{item.week ? t(" → 이후 7일 단가 ", " → next 7d cost ") : t(" 단가 ", " cost ")}
              {readout.prior}{item.week && " → "+readout.current}
              {readout.separator}{t("고정 경보선 ", "Frozen limit ")}{readout.line}
            </small>
            {item.week && <small>{t("후속 7일 성과 ", "Results over 7 days ")}{number(item.week.result,2)}
              {item.outcome==="low" && item.week.result<minResults && t("건 · "+minResults+"건 미만"," · fewer than "+minResults)}
            </small>}
          </span>
          <b data-kind={item.outcome}>{readout.status}</b>
        </div>
      );})}
      {!feedback.items.length && (
        <p>{t("지난 점검에 따로 추적할 경보나 결정이 없었어요.", "No flagged or edited items last time.")}</p>
      )}
      {unmatched && other && <p>{t("다른 ID("+other+")는 별도로 봤어요. 광고 교체 여부는 알 수 없어요.",
        "Other IDs ("+other+") are separate. A replacement cannot be verified.")}</p>}
      {feedback.fresh.length>0 || !uncertain ? <p>
        {t("현재 기준에서 새로 잡힌 경보 ", "New alerts under current rule ")}
        <b>{feedback.fresh.map((g) => label(g, t)).join(", ") || t("없음", "None")}</b>
      </p> : null}
      {(held.length>0 || zero>0 || unmatched) && <p>
        {t("현재 경보 판단 가능 "+reviewed+"/"+report.groups.length+"개. ","Current alerts assessed for "+reviewed+"/"+report.groups.length+". ")}
        {held.length>0 && t("판단 보류 "+held.length+"개. ",held.length+" on hold. ")}
        {zero>0 && t("성과 0건 "+zero+"개. ",zero+" with zero results. ")}
        {unmatched && t("대조 불가 대상은 지난 결정의 성과를 판단할 수 없어요.","Unmatched decisions cannot be assessed.")}
      </p>}
      <small>
        {t(
          "후속 7일 단가는 당시 경보선과 반올림 전에 비교해요. 경보선과 같아도 경보 기준에 해당해요. 현재 3일 경보와 별개이며 변경 효과는 확인할 수 없어요.",
          "The 7-day cost is compared before rounding. Meeting the frozen limit counts. The current 3-day alert is separate. The effect of the change is unknown.",
        )}
      </small>
    </section>
  );
}
