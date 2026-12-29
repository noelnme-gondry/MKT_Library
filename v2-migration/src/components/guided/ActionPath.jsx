"use client";
import { ArrowRight, ChevronDown, ArrowUpRight, FlaskConical, ChartNoAxesColumn } from "lucide-react";
import { fmtChange, number, percent, signed } from "./context";
import { rate } from "./labState";
import { useJourney } from "./LibraryPlus";
import { SaveWeek } from "./WeekCheck";
import s from "./Learning.module.css";
import a from "./ActionPath.module.css";

const pp = (x) => signed(x * 100, 2) + "%p";
function Factors({ ctx }) {
  const { t, factors, fmt, names, g, view, go } = ctx;
  if (!factors.length) return null;
  const max = Math.max(1e-12, ...factors.map((f) => Math.abs(f.amount)));
  return (
    <section className={a.chart}>
      <h3>{t("건당 비용을 올린 지표와 낮춘 지표", "What pushed unit cost up or down?")}</h3>
      <p>
        {view.pair
          ? t("직전 7일 → 최근 7일", "Prior → latest week")
          : t("같은 기간 나머지 평균 → 선택한 대상", "Same period, other items → selection")}{" "}
        · {fmt(g.a.cpa)} → {fmt(g.b.cpa)}
      </p>
      {factors.map((f) => {
        const display = ["CPC", "CPM"].includes(f.id) ? fmt : rate;
        return (
          <div className={a.factor} key={f.id}>
            <div>
              <b>{names[f.id]}</b>
              <small>
                {display(f.first)} → {display(f.second)}
              </small>
            </div>
            <div aria-hidden="true" className={a.track}>
              <i data-up={f.amount > 0} style={{ width: (Math.abs(f.amount) / max) * 50 + "%" }} />
            </div>
            <strong data-up={f.amount > 0}>
              {fmtChange(f.amount, fmt)}
            </strong>
          </div>
        );
      })}
      <small>
        {t(
          "각 금액을 합치면 반올림 전 단가 차이가 돼요. 각 지표를 따로 바꿨을 때의 절감액은 아니에요.",
          "Contributions add up before rounding. They do not forecast savings.",
        )}
      </small>
      <button className={s.link} onClick={() => go("why")}>
        {t("지표 하나만 원래 값으로 돌려보기", "Restore a single metric")}
        <ArrowRight size={15} />
      </button>
    </section>
  );
}
function Siblings({ ctx }) {
  const { t, plan, g } = ctx;
  const x = plan.siblings;
  if (!x) return null;
  return (
    <section className={a.chart}>
      <h3>{t("같은 그룹의 다른 광고도 클릭률이 떨어졌을까?", "Did the other ads in this group slip too?")}</h3>
      <p>
        {[x.group, x.segment].filter(Boolean).join(" · ")} ·{" "}
        {t("두 기간 내내 보고된 광고만 비교", "Only ads present throughout both windows")}
      </p>
      {[
        [g.name, x.current],
        [x.name || t("다른 광고 " + x.count + "개", "Other ads (" + x.count + ")"), x.peers],
      ].map(([label, r], i) => (
        <div className={a.segment} key={i}>
          <b>{label}</b>
          <span>
            {rate(r.a)} → {rate(r.b)}
          </span>
          <strong>{pp(r.change)}</strong>
        </div>
      ))}
      <p>
        {t(
          "다른 광고의 변화폭을 뺀 차이는 " +
            pp(x.gap) +
            "예요. 노출 대상이 다를 수 있어 소재 효과로 단정할 수는 없어요.",
          "Difference in CTR changes: " + pp(x.gap) + ". Different audiences can explain part of this gap.",
        )}
      </p>
    </section>
  );
}
function Segments({ ctx }) {
  const { t, plan, view } = ctx;
  const x = plan.split;
  if (!x) return null;
  const slot = view.source.dimension || view.source.fields.placement;
  return (
    <section className={a.chart}>
      <h3>
        {slot} · {x.metric === "ctr" ? t("클릭률 차이", "CTR change") : t("클릭 대비 성과 차이", "Outcomes per click")}{" "}
        {pp(x.delta)}
      </h3>
      <div className={a.duo}>
        <span>
          {t("비중이 달라진 영향", "Mix shift")} <strong>{pp(x.mix)}</strong>
        </span>
        <span>
          {t("같은 구간 안의 변화", "Within segments")} <strong>{pp(x.within)}</strong>
        </span>
      </div>
      <p>
        {t(
          "구간 비중과 반응률을 한 번씩 바꿔 계산하고, 순서를 뒤집은 값과 평균을 냈어요.",
          "The two effects average both possible orders of changing weights and rates.",
        )}
      </p>
      {x.items.map((row) => (
        <div className={a.segment} key={row.name}>
          <b>{row.name}</b>
          <span>
            {x.metric === "ctr" ? t("노출 비중", "Impression share") : t("클릭 비중", "Click share")} {rate(row.w0)} →{" "}
            {rate(row.w1)}
          </span>
          <span>
            {x.metric === "ctr" ? t("클릭률", "CTR") : t("성과 비율", "Outcome rate")} {rate(row.v0)} → {rate(row.v1)}
          </span>
        </div>
      ))}
    </section>
  );
}
function Query({ ctx }) {
  const { t, g, state, patch } = ctx;
  return (
    <div className={a.chart}>
      <h3>
        {t(
          "‘" + g.name + "’을 검색한 사람이 우리 고객일까요?",
          "Could someone searching for " + g.name + " be a customer?",
        )}
      </h3>
      <p>
        {g.parent} · {t("클릭", "Clicks")} {number(g.b.clicks)} · {ctx.view.source.label} {number(g.b.result, 2)}
      </p>
      <div className={a.row}>
        {[
          ["yes", t("관련 있어요", "Relevant")],
          ["no", t("판매하지 않는 상품이에요", "Not offered")],
          ["unknown", t("아직 모르겠어요", "Unsure")],
        ].map(([key, v]) => (
          <button
            key={key}
            aria-pressed={state.intent === key}
            className={s.outline}
            onClick={() => patch({ intent: key })}
          >
            {v}
          </button>
        ))}
      </div>
      {state.intent && (
        <p role="status">
          {state.intent === "no"
            ? t(
                "해당 광고그룹에서 [" +
                  g.name +
                  "]을 제외 일치검색 후보로 검토하세요. 다른 상품 수요나 이미 발생한 전환이 있는지 확인한 뒤 적용하세요.",
                "Review [" +
                  g.name +
                  "] as an exact negative in this group. Check conversions and demand for other offers first.",
              )
            : state.intent === "yes"
              ? t(
                  "제외하지 말고 검색어에 있는 조건이 제목과 도착 페이지에도 보이는지 확인하세요. 하나만 바꿔 비교하세요.",
                  "Keep this term. Test one change to the headline or landing page against the query.",
                )
              : t(
                  "제외를 보류하고 연결된 키워드와 검색 유형을 추가해 다시 확인하세요.",
                  "Hold off and add matched keyword and match type.",
                )}
        </p>
      )}
    </div>
  );
}
function otherItems(ctx) {
  const { priority, g } = ctx;
  return priority.all.filter((x) => x.g.id !== g.id && x.delivery !== "stopped");
}
export function ActionPath({ ctx, children,detailsOnly=false }) {
  const { t, view, plan, advice: gist, g, go, patch, state, fmt, pending } = ctx;
  const open = detailsOnly||!!state.openCase;
  const track = useJourney();
  const rows = otherItems(ctx);
  const moreDays = view.days.length > 0 && !g.partial && g.delta != null;
  const terms = view.source.level === "term";
  const checked = ctx.proof.checked;
  const current = g.b;
  const detailId = "ad-evidence";
  const watch = state.brief && state.videoSignal || plan.watch;
  const guard =
    watch === "ctr" && !view.source.isLink
      ? t(
          "클릭률이 회복돼도 클릭 대비 성과가 떨어지면 채택을 보류하세요.",
          "Do not adopt if outcomes per click fall as CTR recovers.",
        )
      : view.source.isLink
        ? t(
            "클릭만으로 구매 효과는 확인할 수 없어요. 구매를 늘리려면 구매 수 열을 함께 받으세요.",
            "Clicks alone cannot establish sales impact. Include purchases.",
          )
        : t(
            "건당 비용과 성과 건수를 함께 보고, 전환 집계가 끝난 뒤 판단하세요.",
            "Check unit cost and volume together after attribution settles.",
          );
  const compareNote =
    state.brief ? state.brief : terms && (state.intent === "no"||state.fit==="no") && g.b.result===0
      ? t(
          "[" + g.name + "] 제외 후보 검토 · 광고그룹 전체 전환도 확인",
          "Review negative [" + g.name + "] and group conversions",
        )
      : gist.test;
  return (
    <div className={a.path}>
      {!detailsOnly&&<section className={a.next}>
        <div className={a.step}>
          <FlaskConical size={18} />
          {t("지금 해볼 일", "What to try")}
        </div>
        <h3>{gist.title}</h3>
        <p>{gist.test}</p>
        <button
          className={s.primary}
          aria-expanded={open}
          aria-controls={detailId}
          onClick={() => {
            patch({ openCase: !open });
            track("ad_evidence_opened", plan.kind);
          }}
        >
          {open ? t("분석 근거 접기", "Hide evidence") : gist.question}
          <ChevronDown size={16} />
        </button>
      </section>}
      <div id={detailId} hidden={!open}>
        {open && (
          <div className={a.proof}>
            {terms && !detailsOnly && <Query ctx={ctx} />}
            <Segments ctx={ctx} />
            <Siblings ctx={ctx} />
            <Factors ctx={ctx} />
            {view.pair && g.a && (
              <div className={a.chart}>
                <h3>{t("지출이 변했을까, 같은 돈으로 얻는 성과가 변했을까?", "Did spend or efficiency change?")}</h3>
                <p>
                  {t("지출", "Spend")} {fmt(g.a.cost)} → {fmt(current.cost)} · {view.source.label}{" "}
                  {number(g.a.result, 2)} → {number(current.result, 2)}
                </p>
                {g.a.cpa > 0 && current.cost > 0 && !g.partial && (
                  <p>
                    {t(
                      "이전 단가를 고정하면 지출 변화로 " +
                        signed((current.cost - g.a.cost) / g.a.cpa, 2) +
                        "건, 남은 효율 차이로 " +
                        signed(current.result - current.cost / g.a.cpa, 2) +
                        "건에 해당해요.",
                      "At the prior unit cost, the volume change splits into " +
                        signed((current.cost - g.a.cost) / g.a.cpa, 2) +
                        " from spend and " +
                        signed(current.result - current.cost / g.a.cpa, 2) +
                        " from efficiency.",
                    )}
                  </p>
                )}
                {moreDays && checked > 0 && (
                  <p>
                    {t(
                      "같은 요일 " +
                        checked +
                        "쌍 중 " +
                        ctx.proof.same +
                        "쌍에서 주간 단가와 같은 방향으로 움직였어요.",
                      "Same direction in " + ctx.proof.same + " of " + checked + " weekday pairs.",
                    )}
                  </p>
                )}
                <div className={a.row}>
                  {moreDays && (
                    <button className={s.link} onClick={() => go("days")}>
                      {t("특정 하루를 빼고 검증하기", "Test without one day")} <ArrowRight size={15} />
                    </button>
                  )}
                  {ctx.mix && (
                    <button className={s.link} onClick={() => go("mix")}>
                      {t("예산 비중을 되돌려 보기", "Restore spend shares")} <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            )}
            {rows.length > 0 && (
              <div className={a.chart}>
                <h3>{t("다른 대상은 어땠을까?", "How do other items compare?")}</h3>
                {rows.slice(0, 5).map(({ g: x }) => (
                  <button className={a.peer} key={x.id} onClick={() => ctx.choose(x)}>
                    <span>{x.name}</span>
                    <small>
                      {fmt(x.b.cost)} · {view.source.label} {number(x.b.result, 2)} ·{" "}
                      {x.delta == null ? fmt(x.b.cpa) : percent(x.delta)}
                    </small>
                    <ArrowUpRight size={16} />
                  </button>
                ))}
              </div>
            )}
            {(!view.pair ||
              (!plan.split && plan.driver === "CTR") ||
              plan.kind === "landing" ||
              plan.kind === "missing") && (
              <div className={a.chart}>
                <h3>{t("이 판단을 더 좁히려면", "To narrow this down")}</h3>
                <p>
                  {!view.pair
                    ? t(
                        "같은 대상의 일별 14일치를 열면 다른 광고와의 차이 대신 지난주와 직접 비교해요.",
                        "Open 14 daily rows per item to compare with its own prior week.",
                      )
                    : plan.driver === "CTR"
                      ? t(
                          "일별 파일에 " +
                            (view.source.google ? "기기" : "게재 위치") +
                            " 분류를 더하면, 비중이 바뀐 영향과 같은 구간에서 반응이 바뀐 영향을 따로 계산해요.",
                          "Add daily device or placement rows to separate mix and within-segment effects.",
                        )
                      : gist.test}
                </p>
                {children}
              </div>
            )}
            <p className={a.guard}>
              {guard}{" "}
              {t(
                "두 기간의 차이만으로 변경 효과를 단정할 수 없어요.",
                "Observational changes do not establish causality.",
              )}
            </p>
          </div>
        )}
      </div>
      {detailsOnly?null:pending.sampleUpload ? (
        <div className={a.row}>
          <ChartNoAxesColumn size={18} />
          {t(
            "가상 실습이에요. 아래에서 내 파일로 같은 분석을 할 수 있어요.",
            "Practice data. Open your own file to run this check.",
          )}
        </div>
      ) : (
        view.source.end &&
        view.source.currency &&
        g.b.cost > 0 &&
        !g.partial && <div id="message-save"><SaveWeek key={plan.kind + (state.brief||state.fit||state.intent)} ctx={ctx} defaultNote={compareNote} watch={watch} /></div>
      )}
    </div>
  );
}
