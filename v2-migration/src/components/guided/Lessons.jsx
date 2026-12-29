"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ArrowRight, Check, SlidersHorizontal } from "lucide-react";
import { useAppStore } from "@/store/useDataStore";
import { comparison, change, detailsFor, ratio } from "@/lib/guidedComparison";
import {
  firstChecks,
  strongestFactors,
  byWeek,
  counterfactual,
  customerRows,
  historySignal,
  trafficBreakdown,
} from "@/lib/learning";
import { fmtChange, number, signed, percent } from "./context";
import { useLab, rate } from "./labState";
import { Flow } from "./Flow";
import { MetaFindings, MetaNext } from "./MetaReadout";
import s from "./Learning.module.css";

function Channel({ choose }) {
  const { t, item, report, patch } = useLab();
  if (!report.channels.length) return null;
  return (
    <div className={s.options} role="group" aria-label={t("매체 선택", "Select channel")}>
      {report.channels.map((c) => (
        <button
          key={c.name}
          aria-pressed={c.name === item.name}
          onClick={() => {
            patch({ channel: c.name, share: null, restore: false });
            choose?.();
          }}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

function Compare({ rows, labels }) {
  const { t } = useLab();
  return (
    <div className={s.tableWrap}>
      <table className={s.compare}>
        <thead>
          <tr>
            {(
              labels || [t("지표", "Metric"), t("지난주", "Previous"), t("이번 주", "Current"), t("변화율", "Change")]
            ).map((l, i) => (
              <th scope="col" key={i}>
                {l}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) =>
                j ? (
                  <td key={j}>{v}</td>
                ) : (
                  <th scope="row" key={j}>
                    {v}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OpenPlanner({ dataset, children }) {
  const { t, href, data: current } = useLab();
  const data = dataset || current;
  const router = useRouter();
  if (!data?.rows) return null;
  function open() {
    const apply = () => {
      useAppStore.setState((old) => ({
        plannerSession: { ...data, revision: (old.plannerSession?.revision || 0) + 1 },
      }));
      router.push(href("/tools/operations-planner"));
    };
    if (data.demo) apply();
    else useAppStore.getState().admitProjectImport(apply);
  }
  return (
    <button className={s.link} onClick={open}>
      {children || t("같은 리포트로 운영 플래너 열기", "Continue in Operations planner")} <ArrowUpRight size={16} />
    </button>
  );
}

export function Diagnosis({embedded=false}) {
  const { t, report, data, fmt, input, run, patch, move } = useLab();
  const { previous: a, current: b, pvm, channels, periods } = report;
  const { gap, delta, added } = comparison(a, b);
  const mix = counterfactual(report);
  const weeks = byWeek(data);
  const hist = historySignal(weeks);
  const driver = pvm?.contributions?.slice().sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))[0];
  const base = data.meta.resultLabel;
  const checks = firstChecks(data, run.customers);
  const signedUnit = (n) => fmtChange(n, fmt);
  const title =
    delta == null
      ? t("두 주의 단가를 비교하기 어려워요.", "No comparable unit cost yet.")
      : Math.abs(delta) < 1e-8
        ? t("한 건당 비용이 그대로예요.", "Unit cost held steady.")
        : t(
            base + " 한 건당 비용이 " + number(Math.abs(delta), 1) + "% " + (delta > 0 ? "올랐어요." : "내렸어요."),
            "Cost per outcome " + (delta > 0 ? "rose " : "fell ") + number(Math.abs(delta), 1) + "%.",
          );
  const main =
    delta == null
      ? t(
          "전환 집계가 끝났는지 확인하세요. 성과가 0건이면 비용을 건수로 나눌 수 없고, 기준 단가가 0이면 변화율을 구할 수 없어요.",
          "Check reporting delays. Zero outcomes give no unit cost and a zero baseline gives no percentage change.",
        )
      : mix?.paradox
        ? t(
            "매체별 단가는 모두 낮아졌어요. 더 비싼 매체에 예산이 얼마나 옮겨갔는지 먼저 살펴보세요.",
            "Unit cost fell in every channel. Check where spend moved first.",
          )
        : channels.length > 1 && driver && driver.contribution !== 0
          ? t(
              driver.name +
                "의 영향이 가장 컸어요. 전체 건당 비용 변동액 " +
                signedUnit(b.cpa - a.cpa) +
                " 중 이 매체의 기여액은 " +
                signedUnit(driver.contribution) +
                "입니다.",
              driver.name + " had the largest contribution to the change, " + signedUnit(driver.contribution) + ".",
            )
          : t(
              "지출과 성과가 같은 비율로 바뀌었는지 비교한 뒤 클릭과 매체 구성을 확인하세요.",
              "Compare spend and outcome growth, then inspect clicks and channel mix.",
            );
  return (
    <>
      {periods && (
        <small>
          {periods.previous.start} – {periods.previous.end}　→　{periods.current.start} – {periods.current.end}
        </small>
      )}
      {embedded ? <h2>{title}</h2> : <h1>{title}</h1>}
      {data.meta.metaExport ? <>
        {delta == null && <p className={s.lede}>{main}</p>}
        <MetaFindings spot={checks.find(c=>c.step===2)}/>
      </> : <p className={s.lede}>{main}</p>}
      {checks.length > 0 && (
        <div className={s.insights}>
          {checks.map((c) => (
            <button
              key={c.step}
              onClick={() => move(c.step, c.step === 2 ? { channel: c.name, share: null, restore: false } : {})}
            >
              <b>
                {
                  [null, t("예산 비중", "Budget share"), t("소재 단가", "Ad cost"), t("최저 단가 매체", "Cost leader")][
                    c.step
                  ]
                }
              </b>
              <span>
                {c.step === 1
                  ? c.name + "　" + rate(c.from) + " → " + rate(c.to)
                  : c.step === 2
                    ? c.name + " / " + c.ad + "　" + fmt(c.from) + " → " + fmt(c.to)
                    : t(
                        "첫 기준은 " + c.from + ", 후속 전환은 " + c.to,
                        c.from + " initially, " + c.to + " downstream",
                      )}
              </span>
              <ArrowRight size={17} />
            </button>
          ))}
        </div>
      )}
      <Compare
        rows={[
          [t("광고비", "Spend"), fmt(a.cost), fmt(b.cost), percent(change(a.cost, b.cost))],
          [base, number(a.result), number(b.result), percent(change(a.result, b.result))],
          [t("건당 비용", "Unit cost"), fmt(a.cpa), fmt(b.cpa), percent(delta)],
        ]}
      />
      {gap != null && (
        <p>
          {gap > 0
            ? t(
                "이전 단가를 유지하려면 이번 주 " +
                  number(b.result + gap) +
                  "건이 필요했습니다. 실제보다 " +
                  number(gap) +
                  "건 많아요.",
                number(b.result + gap) + " outcomes needed at the prior cost, " + number(gap) + " more than observed.",
              )
            : t(
                "이전 단가 기준 " + number(b.result + gap) + "건, 실제 " + number(b.result) + "건입니다.",
                number(b.result + gap) + " at prior cost, " + number(b.result) + " actual.",
              )}
        </p>
      )}
      <div className={s.check}>
        <b>{t("먼저 확인할 것", "Check the data first")}</b>
        <p>
          {hist
            ? t(
                "직전 " +
                  hist.count +
                  "주 단가는 " +
                  fmt(hist.min) +
                  " ~ " +
                  fmt(hist.max) +
                  "입니다. 이번 주는 그 범위" +
                  (hist.outside === 1 ? "보다 높아요." : hist.outside === -1 ? "보다 낮아요." : " 안에 있어요.") +
                  " 통계적 이상 판정은 아닙니다.",
                "The previous " +
                  hist.count +
                  " weeks ranged from " +
                  fmt(hist.min) +
                  " to " +
                  fmt(hist.max) +
                  ". This is an observed range, not a significance test.",
              )
            : t(
                "평소 변동 폭을 보려면 연속된 과거 주차가 더 필요합니다. 지금은 두 기간의 차이만 읽어주세요.",
                "More history is needed to judge the usual range. Compare the two observed periods for now.",
              )}
        </p>
        {data.meta.supplementalScopeHeld && (
          <p>
            {t(
              "시장이나 플랫폼이 섞여 있습니다. 같은 범위로 나눠 다시 확인하세요.",
              "Markets or platforms are mixed. Compare a matched subset.",
            )}
          </p>
        )}
        <label>
          <input type="checkbox" checked={!!run.mature} onChange={(e) => patch({ mature: e.target.checked })} />
          {t(
            "두 기간의 전환 정의가 같고, 지연 전환까지 집계됐어요.",
            "Both periods use the same conversion definition and reporting is complete.",
          )}
        </label>
        {!run.mature && (
          <small>
            {t(
              "확인 전에는 예산 조정보다 집계 지연과 전환 이벤트 누락을 먼저 점검하세요.",
              "Check for delayed or missing events before changing spend.",
            )}
          </small>
        )}
      </div>
      {channels.length > 1 ? (
        <section>
          <h2>{t("어느 매체부터 볼까요?", "Which channel matters most?")}</h2>
          <Compare
            labels={[
              t("매체", "Channel"),
              t("지난주 단가", "Prior CPA"),
              t("이번 주 단가", "Current CPA"),
              t("전체 단가 기여", "Contribution"),
            ]}
            rows={channels.map((c) => [
              c.name,
              fmt(c.previous.cpa),
              fmt(c.current.cpa),
              signedUnit(pvm?.contributions.find((x) => x.name === c.name)?.contribution),
            ])}
          />
          {pvm?.status === "ready" ? (
            <div className={s.explain}>
              <b>
                {t(
                  "전체 단가 차이 " + signedUnit(pvm.delta) + "를 나누면",
                  "Change in unit cost " + signedUnit(pvm.delta),
                )}
              </b>
              <div className={s.numbers}>
                {[
                  [t("성과 비중 변화", "Outcome mix"), pvm.mix],
                  [t("내부 단가 변화", "Unit costs"), pvm.rate],
                  ...(pvm.entry || pvm.exit ? [[t("진입·이탈", "Entry / exit"), pvm.entry + pvm.exit]] : []),
                ].map(([k, v]) => (
                  <div key={k}>
                    <small>{k}</small>
                    <strong>{signedUnit(v)}</strong>
                  </div>
                ))}
              </div>
              <p>
                {mix?.paradox
                  ? t(
                      "이렇게 각 집단의 추세와 전체 추세가 반대로 나타나는 현상을 ‘심슨의 역설’이라고 합니다. 비싼 매체에서 나온 성과의 비중이 커지면 전체 평균은 올라갈 수 있어요.",
                      "This is Simpson’s paradox. A larger share of outcomes from expensive channels can push the overall average up.",
                    )
                  : t(
                      "전체 평균은 매체·캠페인별 단가를 성과 건수로 가중한 값입니다. 기여액은 각 그룹이 전체 단가를 얼마나 올리거나 내렸는지 보여줍니다.",
                      "Group costs are weighted by outcome counts. Contributions show how much each group moved the total.",
                    )}
              </p>
            </div>
          ) : (
            <p>
              {t(
                "비교 가능한 매체가 부족해 기여액을 나누지 않았어요.",
                "Insufficient comparable channels to attribute the change.",
              )}
            </p>
          )}
        </section>
      ) : data.meta.metaExport ? null : (
        <div className={s.explain}>
          <b>{t("이 합계로는 원인이 한 가지로 정해지지 않아요.", "Totals leave several possible explanations.")}</b>
          <p>
            {t(
              "같은 기간의 매체별 비용과 건수를 붙이면 효율이 떨어진 매체와 비중이 바뀐 매체를 구분할 수 있어요. 클릭 수만 있다면 클릭 단가부터 볼 수 있습니다.",
              "Add spend and outcomes by channel to separate unit cost and mix. With clicks alone, check cost per click first.",
            )}
          </p>
          <div className={s.controls}>
            <button className={s.outline} onClick={() => input("paste")}>
              {t("매체 표 추가", "Add channels")}
            </button>
            <button className={s.outline} onClick={() => move(2)}>
              {t("클릭 수로 분석", "Analyze clicks")}
            </button>
          </div>
        </div>
      )}
      {!embedded && data.meta.metaExport && <MetaNext/>}
      {added != null && (
        <p>
          {t("이번 주에 더 쓴 비용을 늘어난 건수로 나누면 ", "Extra spend per additional outcome was ")}
          <b>{fmt(added)}</b>
          {t("입니다. 예산만의 효과로 해석할 수는 없습니다.", ". Other conditions may also have changed.")}
        </p>
      )}
      <OpenPlanner />
    </>
  );
}

function SpendHistory() {
  const { t, data, item, fmt, input } = useLab();
  const weeks = byWeek(data, item?.name).slice(-12);
  const [index, setIndex] = useState(weeks.length - 1);
  const b = weeks[index],
    a = weeks[index - 1];
  const dc = a && b ? b.cost - a.cost : 0,
    dn = a && b ? b.result - a.result : 0;
  const max = Math.max(...weeks.map((r) => r.cost), 1);
  return (
    <section>
      <h2>{t("예산을 더 썼을 때도 같은 단가였을까요?", "Did cost stay flat when spending rose?")}</h2>
      {weeks.length >= 2 && a && b ? (
        <>
          <p>
            {item?.name || t("전체", "Overall")} ·{" "}
            {t(
              "막대를 선택하면 바로 앞 관측 주와 비교합니다.",
              "Choose a bar to compare it with the preceding observed week.",
            )}
          </p>
          <div className={s.bars}>
            {weeks.map((week, i) => (
              <button
                key={week.date}
                title={fmt(week.cost)}
                disabled={i === 0}
                aria-pressed={index === i}
                onClick={() => setIndex(i)}
              >
                <i style={{ height: Math.max(1, (week.cost / max) * 92) }} />
                <span>{week.date.slice(5).replace("-", "/")}</span>
              </button>
            ))}
          </div>
          <Compare
            labels={[t("주 시작", "Start"), t("광고비", "Spend"), t("건수", "Count"), t("단가", "Cost")]}
            rows={[a, b].map((w) => [w.date.slice(5), fmt(w.cost), number(w.result), fmt(w.cpa)])}
          />
          <p>
            {dc > 0
              ? dn > 0
                ? t(
                    "지출이 " +
                      fmt(dc) +
                      " 늘고 성과는 " +
                      number(dn) +
                      "건 늘었습니다. 늘어난 비용을 늘어난 성과로 나누면 건당 " +
                      fmt(dc / dn) +
                      "입니다.",
                    "Spend increased by " +
                      fmt(dc) +
                      " and outcomes by " +
                      number(dn) +
                      ". Observed cost per additional outcome was " +
                      fmt(dc / dn) +
                      ".",
                  )
                : t(
                    "돈은 더 썼지만 성과 건수가 늘지 않아 추가 한 건당 비용을 계산하지 않았어요.",
                    "Spend rose without more outcomes. No cost per additional outcome can be calculated.",
                  )
              : t(
                  "이 구간은 증액 구간이 아닙니다. 지출이 늘어난 주의 막대를 선택하세요.",
                  "Spend did not rise. Choose a week when spend increased.",
                )}
          </p>
          <small>
            {t(
              "두 시점의 관측 차이입니다. 다른 조건도 달라질 수 있어 예산의 순효과나 최적 예산을 뜻하지 않습니다.",
              "These are observed differences. They do not isolate spend or predict an optimal budget.",
            )}
          </small>
        </>
      ) : (
        <p>
          {t(
            "날짜가 있는 리포트가 필요해요. 지출 수준이 달랐던 주를 포함하면 증액 전후를 비교할 수 있습니다.",
            "Include dates and weeks at different spend levels to compare increases.",
          )}
        </p>
      )}
      <div className={s.controls}>
        <button className={s.link} onClick={() => input("file", 1)}>
          {t("집행 이력 추가", "Add spend history")} <ArrowRight size={15} />
        </button>
        <OpenPlanner />
      </div>
    </section>
  );
}
export function Budget() {
  const { t, report, run, patch, item, fmt, input, move } = useLab();
  const sim = counterfactual(report, item?.name, run.share);
  const value = run.restore ? sim?.restored : sim?.modeled;
  const total = report.current.cost;
  const portion = run.restore ? sim?.previousShare : sim?.fraction;
  const amount = portion * total;
  const other =
    report.channels.length === 2 ? report.channels.find((c) => c !== item)?.name : t("나머지 매체", "Other channels");
  return (
    <>
      <h1>{t("예산 비중을 직접 바꿔보세요.", "Experiment with the budget mix.")}</h1>
      {sim ? (
        <>
          <p>
            {t(
              "총비용과 이번 주 매체별 단가를 고정하고, 돈을 나누는 비율만 바꾸면 어떻게 될까요?",
              "Hold total spend and per-channel costs fixed. What changes when only the mix shifts?",
            )}
          </p>
          <Channel />
          <div className={s.explain}>
            <div className={s.numbers} aria-live="polite">
              <div>
                <small>{t("실제 성과", "Observed outcomes")}</small>
                <strong>
                  {number(report.current.result)}
                  {t("건", "")}
                </strong>
              </div>
              <div>
                <small>{t("가정한 성과", "Modeled outcomes")}</small>
                <strong>
                  {number(value, 1)}
                  {t("건", "")}
                </strong>
              </div>
              <div>
                <small>{t("차이", "Difference")}</small>
                <strong>{signed(value - report.current.result, 1)}</strong>
              </div>
            </div>
            <Flow
              reverse={report.channels.length === 2 && item.previous.cost < report.previous.cost / 2}
              left={[item.current.cost, total - item.current.cost]}
              right={[amount, total - amount]}
              unit={report.currency || run.data.meta.currency}
              first={item.name}
              last={other}
              labels={[t("실제 배분", "Actual"), t("가정한 배분", "Modeled")]}
            />
            <label className={s.slider}>
              {item.name}　{rate(portion)} · {fmt(amount)}　→　{t("가정 ", "Modeled ")}
              {number(value, 1)}
              {t("건", "")}
              <input
                type="range"
                min="0"
                max="1000"
                value={Math.round(portion * 1000)}
                onChange={(e) => patch({ share: Number(e.target.value) / 1000, restore: false })}
              />
            </label>
            <div className={s.controls}>
              <button className={s.primary} onClick={() => patch({ restore: true })}>
                {run.restore ? <Check size={17} /> : <SlidersHorizontal size={17} />}
                {t("지난주 비중 적용", "Apply last week’s mix")}
              </button>
              <button className={s.link} onClick={() => patch({ share: null, restore: false })}>
                {t("실제 배분으로", "Reset to actual")}
              </button>
            </div>
            {report.channels.length > 2 && (
              <small>
                {t(
                  "슬라이더는 나머지 매체의 이번 주 예산 비율을 유지합니다. ‘지난주 비중 적용’은 모든 매체를 지난주 비율로 되돌려요.",
                  "The slider preserves other channels’ current split. Restore applies all prior shares.",
                )}
              </small>
            )}
          </div>
          <p className={s.hint}>
            {t(
              "계산은 매체별 가정 예산을 이번 주 단가로 나눠 더한 값입니다. 지출을 늘려도 단가가 유지된다는 보장은 없어요.",
              "Sum each simulated budget divided by its current unit cost. Actual unit costs can change with spend.",
            )}
          </p>
        </>
      ) : (
        <div className={s.explain}>
          <p>
            {t(
              "같은 두 주에 비용과 성과가 모두 양수인 매체가 2개 이상 필요합니다. 누락된 기간이 있는 매체도 확인하세요.",
              "Use at least two matched channels with positive spend and results in both weeks.",
            )}
          </p>
          <div className={s.controls}>
            <button className={s.primary} onClick={() => input("paste", 1)}>
              {t("매체별 표 넣기", "Add channels")}
            </button>
            <button className={s.link} onClick={() => move(2)}>
              {t("클릭부터 살펴보기", "Inspect clicks")}
            </button>
          </div>
        </div>
      )}
      {sim && (
        <div className={s.check}>
          <b>{t("이 숫자만 보고 예산을 옮겨도 될까요?", "Is the simulated number enough to reallocate?")}</b>
          <div className={s.options}>
            {[
              t("단가가 싼 매체로 옮긴다", "Move to the cheaper channel"),
              t("증액한 주의 성과부터 본다", "Check prior increases"),
            ].map((n, i) => (
              <button key={n} aria-pressed={run.quiz === i} onClick={() => patch({ quiz: i })}>
                {n}
              </button>
            ))}
          </div>
          {run.quiz != null && (
            <p role="status">
              {run.quiz === 0
                ? t(
                    "한 가지 빠졌어요. 구매 의향이 높은 사람부터 먼저 광고를 볼 수 있어요. 실제로 증액했을 때 추가 구매 한 건이 얼마였는지 아래에서 확인하세요.",
                    "Costs can rise once high-intent audiences are exhausted. Inspect spend increases below.",
                  )
                : t(
                    "좋은 순서예요. 기존 구매의 평균 비용과 새로 늘어난 구매의 비용은 다를 수 있어요. 아래에서 두 값을 대조하세요.",
                    "Good next step. Average costs and the observed cost of additional orders may differ.",
                  )}
            </p>
          )}
        </div>
      )}
      <SpendHistory key={item?.name} />
    </>
  );
}

export function Creative() {
  const { t, report, item, run, data, fmt, patch, input, href } = useLab();
  const a = item.previous,
    b = item.current;
  const pair = data.rows ? detailsFor(data.rows, report.periods, item.name) : [{}, {}];
  const saved = run.traffic[item.name];
  const values =
    saved || [pair[0].clicks, pair[1].clicks, pair[0].impressions, pair[1].impressions].map((x) => String(x ?? ""));
  const clickGoal = data.meta.metaExport?.isLink;
  const factors = trafficBreakdown(a, b, values)?.filter(f=>!clickGoal || f.id!=="CVR");
  const impact = strongestFactors(factors);
  const list = (key) => report.creative?.[key]?.filter((c) => c.channel === item.name) || [];
  const continuing = list("continuing");
  const co = (c) => [c.campaign, c.name].filter(Boolean).join(" / ");
  const changes = item.changes || [];
  const budget = item.budgetChanges || [];
  const match = (c) =>
    detailsFor(data.rows, report.periods, c.channel, c.campaign, c.name).map((p) => ratio(p.clicks, p.impressions));
  const text = {
    CPM: t("노출 1천 회 비용", "Cost per 1,000 impressions"),
    CTR: t("노출 대비 클릭률", "Click-through rate"),
    CVR: t("클릭 대비 성과율", "Outcomes per click"),
    CPC: t("클릭 한 번의 비용", "Cost per click"),
  };
  return (
    <>
      <h1>{t("단가를 움직인 지표를 찾아요.", "Trace unit cost back to its drivers.")}</h1>
      <Channel />
      <p>
        {t(
          "클릭 수로 유입 단가와 전환을 구분하고, 노출 수까지 넣으면 광고 경매 비용과 클릭률을 나눠 볼 수 있어요.",
          "Clicks separate traffic cost and conversion. Add impressions to separate CPM from click-through rate.",
        )}
      </p>
      <div className={s.manualGrid}>
        {[
          t("지난주 클릭", "Prior clicks"),
          t("이번 주 클릭", "Current clicks"),
          t("지난주 노출", "Prior impressions"),
          t("이번 주 노출", "Current impressions"),
        ].map((label, i) => (
          <label key={i}>
            {label}
            <input
              inputMode="numeric"
              value={values[i]}
              onChange={(e) =>
                patch({
                  traffic: { ...run.traffic, [item.name]: values.map((v, j) => (i === j ? e.target.value : v)) },
                })
              }
            />
          </label>
        ))}
      </div>
      {saved && (
        <button className={s.link} onClick={() => patch({ traffic: { ...run.traffic, [item.name]: null } })}>
          {t("추가 입력 초기화", "Reset inputs")}
        </button>
      )}
      {item.comparable === false ? (
        <p className={s.warning}>
          {t("이 매체는 두 기간이 모두 채워져 있지 않아 분해를 보류했어요.", "This channel lacks full periods.")}
        </p>
      ) : factors ? (
        <>
          <div className={s.explain}>
            <b>
              {impact.length === 0
                ? t("비교한 지표가 같습니다.", "These metrics were unchanged.")
                : impact.length === 1
                  ? t(
                      "단가 변화에 가장 크게 기여한 지표는 " + impact[0].id + "입니다.",
                      impact[0].id + " moved unit cost the most.",
                    )
                  : t(
                      impact.map((c) => c.id).join("·") + "의 기여액은 절댓값이 같습니다. 부호로 방향을 구분하세요.",
                      "The largest contributions are tied in magnitude. Check the signs.",
                    )}
            </b>
            <Compare
              labels={[t("지표", "Metric"), t("지난주", "Prior"), t("이번 주", "Current"), t("단가 기여", "Impact")]}
              rows={factors.map((f) => {
                const display = ["CTR", "CVR"].includes(f.id) ? rate : fmt;
                return [
                  f.id,
                  display(f.first),
                  display(f.second),
                  fmtChange(f.amount, fmt),
                ];
              })}
            />
            <p>{factors.map((f) => f.id + " · " + text[f.id]).join("　")}</p>
            <p>
              {t(
                "양수는 건당 비용을 높인 부분, 음수는 낮춘 부분입니다. 합치면 건당 비용이 " +
                  fmt(a.cpa) +
                  "에서 " +
                  fmt(b.cpa) +
                  "까지 움직인 차이와 같아요.",
                "Positive amounts raised cost. Negative amounts lowered it. Together they reconcile the change in cost.",
              )}
            </p>
            <details>
              <summary>{t("어떻게 계산했나요?", "How does this work?")}</summary>
              <p>{clickGoal ? factors.length === 2 ? "CPC = CPM ÷ (1,000 × CTR)" : "CPC" : factors.length === 3 ? "CPA = CPM ÷ (1,000 × CTR × CVR)" : "CPA = CPC ÷ CVR"}</p>
              <p>
                {t(
                  "지표별 로그 변화에 두 단가의 로그 평균을 곱합니다. 분모에 있는 지표는 부호가 반대입니다. 기여액의 합은 반올림 전 전체 단가 차이와 같아요. 조회 후 전환이나 중복 구매가 있으면 CVR은 사용자 전환 확률과 다릅니다.",
                  "Multiply each log change by the log mean of unit costs. Denominators have the opposite sign. Contributions sum to the unit cost difference before rounding. View-through and repeat conversions affect interpretation.",
                )}
              </p>
            </details>
          </div>
          {!factors.some(f=>f.id==="CTR") && (
            <small>
              {t(
                "노출이 양쪽 모두 양수일 때 CPM과 CTR을 계산합니다.",
                "Add positive impression counts for both periods to see CPM and CTR.",
              )}
            </small>
          )}
        </>
      ) : (
        <p className={s.hint}>
          {t(
            "클릭 수 두 개가 필요합니다. 한쪽이라도 클릭·비용·성과가 0이면 기여액을 계산하지 않습니다.",
            "Enter both click counts. Contributions need positive clicks, spend and outcomes.",
          )}
        </p>
      )}
      <section>
        <h2>{t("그때 함께 바뀐 게 있나요?", "What changed at the same time?")}</h2>
        {budget.map((x, i) => (
          <p key={i}>
            <b>{x.date}</b> · {x.campaign} · {t("예산", "Budget")} {fmt(x.from)} → {fmt(x.to)}
          </p>
        ))}
        {changes.map((v) => (
          <p key={v}>{v}</p>
        ))}
        {item.changeReviews?.map((rev, i) => (
          <details key={i}>
            <summary>
              {rev.date} · {t("같은 요일 전후 비교", "Compare matched weekdays")}
            </summary>
            <p>
              {rev.deltaResult == null
                ? t("비교할 날짜 부족", "Insufficient coverage")
                : rev.before.start +
                  " – " +
                  rev.before.end +
                  " / " +
                  rev.after.start +
                  " – " +
                  rev.after.end +
                  " · CPA " +
                  fmt(rev.before.cpa) +
                  " → " +
                  fmt(rev.after.cpa)}
            </p>
          </details>
        ))}
        <label className={s.block}>
          {t("직접 추가할 변경 메모", "Note another change")}
          <input
            value={run.notes[item.name] || ""}
            onChange={(e) => patch({ notes: { ...run.notes, [item.name]: e.target.value } })}
            placeholder={t("예: 11월 16일 랜딩 페이지 교체", "e.g. Landing page change on Nov 16")}
          />
        </label>
        {["entered", "exited"].map(
          (k, i) =>
            list(k).length > 0 && (
              <p key={k}>
                <b>
                  {i ? t("이번 주에 사라진 소재", "Absent this week") : t("이번 주 처음 보인 소재", "New this week")}
                </b>
                　{list(k).map(co).join(", ")}
              </p>
            ),
        )}
        {continuing.map((c, i) => {
          const [x, y] = match(c);
          const delta = change(c.previous.cpa, c.current.cpa);
          return (
            <div className={s.explain} key={i}>
              <b>
                {co(c)} · {t("두 주 모두 집행", "Present both weeks")}
              </b>
              <Compare
                rows={[
                  [
                    t("광고비", "Spend"),
                    fmt(c.previous.cost),
                    fmt(c.current.cost),
                    percent(change(c.previous.cost, c.current.cost)),
                  ],
                  [
                    t("성과", "Outcomes"),
                    number(c.previous.result),
                    number(c.current.result),
                    percent(change(c.previous.result, c.current.result)),
                  ],
                  [clickGoal ? "CPC" : "CPA", fmt(c.previous.cpa), fmt(c.current.cpa), percent(delta)],
                  ["CTR", rate(x), rate(y), percent(change(x, y))],
                ]}
              />
              {delta > 0 && x != null && y != null && x > y && (
                <p>
                  {t(
                    "클릭률과 단가가 함께 나빠졌습니다. 같은 지면과 타깃에서 반복 노출도 늘었는지 확인한 뒤 새 소재를 시험하세요.",
                    "CTR fell and cost rose. Check audience, placement and repeat exposure before testing a replacement.",
                  )}
                </p>
              )}
            </div>
          );
        })}
        {(!continuing.length || (!changes.length && !budget.length)) && (
          <>
            <p>
              {t(
                "날짜와 소재명이 있으면 신규·기존 소재를 구분합니다. 변경 이력과 예산 열을 넣으면 시점도 맞춰 볼 수 있어요.",
                "Dates and creative names identify new ads. Add change logs and budgets for timing.",
              )}
            </p>
            <button className={s.outline} onClick={() => input("file", 2)}>
              {t("소재별 리포트 추가", "Load a creative report")}
            </button>
          </>
        )}
        <p className={s.hint}>
          {t(
            "변경일과 성과가 겹쳐도 원인이 확인된 것은 아닙니다. 추적 방식이나 노출 대상의 변화도 확인하세요.",
            "Timing alone cannot establish cause. Check tracking and audience changes too.",
          )}
        </p>
        <Link className={s.link} href={href("/content/freshness")}>
          {t("소재별 피로 신호 더 살펴보기", "Explore creative fatigue")} <ArrowUpRight size={16} />
        </Link>
      </section>
    </>
  );
}

export function Customers() {
  const { t, data, run, patch, fmt, href } = useLab();
  const customers = customerRows(data, run.customers);
  const key =
    data.qualityLabel ||
    run.qualityLabel ||
    (/구매|purchase|order/i.test(data.meta.resultLabel) ? t("신규 고객", "New customers") : t("구매자", "Buyers"));
  const complete = customers.every((c) => !c.invalid && c.count !== null);
  const ranks = (field) => customers.filter((c) => c[field] != null).sort((a, b) => a[field] - b[field]);
  const first = customers.filter((c) => c.current.cpa != null).sort((a, b) => a.current.cpa - b.current.cpa)[0],
    best = ranks("downstream")[0];
  const bestD7 = ranks("retainedCost")[0];
  const example = data.demo;
  const editable = Object.keys(run.customers).length > 0;
  return (
    <>
      <h1>{t("단가가 싼 매체가 고객도 잘 데려올까요?", "Does cheaper traffic bring better customers?")}</h1>
      <p>
        {t(
          "이번 주 " +
            data.meta.resultLabel +
            " 중 다음 행동까지 한 고유 인원과 이들 중 7일째 돌아온 사람을 비교합니다. 한 사람은 한 매체에 한 번만 세세요.",
          "Compare unique customers who took the next action and returned on day seven. Count each customer once, in one channel.",
        )}
      </p>
      {!data.qualityLabel && (
        <label className={s.block}>
          {t("비교할 다음 행동", "Next action")}
          <select value={key} onChange={(e) => patch({ qualityLabel: e.target.value, customers: {} })}>
            {[
              t("신규 고객", "New customers"),
              t("구매자", "Buyers"),
              t("가입자", "Signups"),
              t("상담 완료", "Qualified leads"),
            ].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      )}
      {customers.map((c, i) => (
        <fieldset key={i} className={s.manual}>
          <legend>
            {c.name || t("전체", "All")} · {data.meta.resultLabel} {number(c.current.result)} · {fmt(c.current.cost)}
          </legend>
          <div className={s.trio}>
            {[key, t("그중 D7 재방문", "Of those, D7"), t("전체 매출", "Total revenue")].map((label, j) => (
              <label key={j}>
                {label}
                <input
                  inputMode={j === 2 ? "decimal" : "numeric"}
                  value={c.fields[j]}
                  placeholder={j === 0 ? t("인원", "People") : t("선택", "Optional")}
                  onChange={(e) =>
                    patch({
                      customers: { ...run.customers, [i]: c.fields.map((v, k) => (k === j ? e.target.value : v)) },
                    })
                  }
                />
              </label>
            ))}
          </div>
          {c.invalid && (
            <p role="alert" className={s.error}>
              {t(
                "0 이상의 숫자를 넣고 성과 건수 ≥ 후속 전환자 ≥ D7 재방문자 순서를 확인하세요.",
                "Use nonnegative values. Outcomes ≥ downstream customers ≥ D7 returners.",
              )}
            </p>
          )}
        </fieldset>
      ))}
      {editable && (
        <button className={s.link} onClick={() => patch({ customers: {} })}>
          {t("입력 전 수치로", "Restore source values")}
        </button>
      )}
      <label className={s.checkline}>
        <input
          type="checkbox"
          checked={run.d7Ready ?? example}
          onChange={(e) => patch({ d7Ready: e.target.checked })}
        />
        {t("모든 고객의 7일 관찰 기간이 끝났어요.", "All customers have a full seven days of observation.")}
      </label>
      <div className={s.explain}>
        <b>
          {complete && best && first && first.name !== best.name
            ? t("가장 저렴한 매체가 바뀌었어요.", "The lowest-cost channel changed.")
            : t("같은 광고비, 다른 기준", "One spend, different outcomes")}
        </b>
        <Compare
          labels={[
            t("매체", "Channel"),
            t("기존 단가", "Original"),
            key + t("당 비용", " cost"),
            t("D7당 비용", "D7 cost"),
            "ROAS",
          ]}
          rows={customers.map((c) => [
            c.name || t("전체", "All"),
            fmt(c.current.cpa),
            fmt(c.downstream),
            (run.d7Ready ?? example) ? fmt(c.retainedCost) : "—",
            rate(c.roas),
          ])}
        />
        {complete && best && first && customers.length > 1 ? (
          <p>
            {t(
              "처음 성과 기준 최저 단가는 " +
                first.name +
                "(" +
                fmt(first.current.cpa) +
                "), " +
                key +
                " 기준은 " +
                best.name +
                "(" +
                fmt(best.downstream) +
                ")입니다.",
              "Lowest original cost was " +
                first.name +
                " (" +
                fmt(first.current.cpa) +
                "). Lowest downstream cost was " +
                best.name +
                " (" +
                fmt(best.downstream) +
                ").",
            )}
          </p>
        ) : (
          <p>
            {t(
              "후속 전환자 수를 넣으면 한 사람을 확보한 비용이 계산됩니다. 빈칸이나 0명은 단가로 표시하지 않습니다.",
              "Enter customer counts to calculate cost per customer. Empty or zero counts have no unit cost.",
            )}
          </p>
        )}
        {(run.d7Ready ?? example) && bestD7 && customers.every((c) => c.retained != null && !c.invalid) && (
          <p>
            {t("7일째 돌아온 고객 한 명당 최저 비용", "Lowest cost per day-seven returner")} · {bestD7.name}{" "}
            {fmt(bestD7.retainedCost)}
          </p>
        )}
      </div>
      <p>
        {t(
          "전체 매출은 광고비와 같은 통화로 넣으세요. ROAS는 광고비 대비 매출 비율이고, 이익을 판단하려면 원가와 수수료도 필요합니다.",
          "Use the same currency as spend. ROAS compares sales with spend, while profitability also depends on costs.",
        )}
      </p>
      <p className={s.hint}>
        {t(
          "더 깊게 보려면 사용자 ID와 이벤트 이름, 발생 시각이 있는 파일로 실제 이탈 단계를 살펴보세요.",
          "To locate drop-off, use a file with user IDs, event names and timestamps.",
        )}
      </p>
      <Link className={s.link} href={href("/tools/user-funnel-retention")}>
        {t("사용자별 퍼널과 리텐션 분석", "Explore user funnels and retention")}
        <ArrowUpRight size={16} />
      </Link>
    </>
  );
}
