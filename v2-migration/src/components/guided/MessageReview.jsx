"use client";
import { ComparisonInk } from "./VisualEvidence";
import { useMemo, useRef, useState } from "react";
import { ChevronRight, FilePlus2, ArrowRight } from "lucide-react";
import { readAdFile, parseAdTable } from "@/lib/adTable";
import { queryExample } from "@/lib/messageExamples";
import { missingDates } from "@/lib/reportDays";
import { queryEvidence, filmEvidence, observedDays } from "@/lib/messageEvidence";
import { number, signed } from "./context";
import { rate, useLab, focusNotice, jump } from "./labState";
import CopyWorkshop from "./CopyWorkshop";
import s from "./Learning.module.css";
import m from "./MessageReview.module.css";

function Sensitivity({ days, t }) {
  const [open, toggle] = useState(false);
  if (!days) return null;
  const worst = days.checks.reduce((a, b) => (a.delta > b.delta ? a : b));
  return (
    <div>
      <button className={s.link} aria-expanded={open} onClick={() => toggle(!open)}>
        {t("특정 하루 때문일까?", "Was it just one day?")} <ChevronRight size={16} />
      </button>
      {open && (
        <div className={m.method}>
          <b>
            {t("같은 요일 7쌍 중 " + days.down + "쌍에서 비율이 낮아졌어요.", days.down + " of 7 weekday pairs fell.")}
          </b>
          <p>
            {days.robust
              ? t(
                  "어느 하루와 전주 같은 요일을 빼도 하락이에요. 가장 작은 하락은 ",
                  "The drop persists after dropping each weekday pair. Smallest decline: ",
                )
              : t(
                  "일부 요일을 빼면 하락이 사라져요. 가장 크게 달라지는 쌍을 확인하세요. ",
                  "The drop disappears without some pairs. Inspect ",
                )}
            {worst.date.slice(5)} · {signed(worst.delta * 100, 2)}%p
          </p>
          <div className={m.strip}>
            {days.checks.map((x) => (
              <span key={x.date}>
                {x.date.slice(5)}
                <strong>{signed(x.delta * 100, 2)}</strong>
              </span>
            ))}
          </div>
          <small>
            {t(
              "각 날짜와 7일 전을 함께 뺀 뒤 나머지 6일씩 합쳐 다시 계산한 차이(%p)예요. 통계적 유의성을 뜻하지 않아요.",
              "Rate difference in percentage points after removing each weekday pair. Not a significance test.",
            )}
          </small>
        </div>
      )}
    </div>
  );
}
const reset = {
  autoDraft:undefined,
  brief: "",
  weekDraft: undefined,
  dirtyPlan: false,
  confirmed: false,
  fact: undefined,
  draft: null,
  fit: "",
  original: undefined,
};
function QueryJoin({ ctx }) {
  const { t, state, patch, pending, g, view, plan, fmt } = ctx;
  const demo = pending.practice === "google";
  const direct = view.source.level === "term";
  const file = useRef(null);
  const { locale } = useLab();
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  const report = useMemo(() => (direct ? queryEvidence({ view, g, t, plan }) : null), [direct, g, view, t, plan]);
  const result = direct ? report : state.query;
  const scope = view.periods
    ? view.periods.previous.start + " – " + view.periods.current.end
    : [view.source.start, view.source.end].filter(Boolean).join(" – ");
  async function attach(input) {
    fail("");
    setBusy(true);
    try {
      const parsed = input ? await readAdFile(input, locale) : parseAdTable(queryExample(t), locale);
      const check = queryEvidence(ctx, parsed);
      if (check.error) fail(check.error);
      else {
        setFilter("");
        ctx.move("query", { ...reset, query: check, pick: 0, matched: demo });
      }
    } catch (e) {
      fail(e.message || t("파일을 읽지 못했어요.", "Could not read the file."));
    } finally {
      setBusy(false);
    }
  }
  const item = result?.terms?.[state.pick || 0];
  const decisions = t(
    {
      exposure:
        "노출이 줄어든 몫이 더 커요. 제목을 유지하고 이 키워드의 노출 점유율과 예산·순위로 놓친 노출부터 확인하세요.",
      after: "클릭 대비 전환 하락이 더 커요. 제목보다 검색한 조건이 도착 화면의 가격·재고·선택지와 맞는지 점검하세요.",
      missing: "검색어 필터를 풀고 일별로 다시 받으세요. 빠진 날은 0으로 계산하지 않아요.",
      unexposed: "노출이 0인 기간이 있어 클릭률을 비교할 수 없어요. 게재 상태를 먼저 확인하세요.",
      stable: "뚜렷한 클릭률 하락이 없어요. 현재 문구를 비교 기준으로 두세요.",
      fragile: "하루를 빼면 하락이 사라지거나 표본이 작아요. 지금은 제목을 유지하고 기간을 더 확보하세요.",
      zero: "전환이 기록되지 않았어요. 집계 지연과 상품 적합성을 먼저 확인하세요. 0건만으로 검색어를 제외하지 마세요.",
      total: "기간 합계예요. 어떤 표현을 쓰는지는 볼 수 있지만 최근에 나빠졌는지는 알 수 없어요.",
      copy: "노출 변화보다 클릭률 하락이 더 큰 신호예요. 검색 조건이 현재 제목에서 보이는지 확인해 보세요.",
    },
    {
      exposure: "Exposure fell more. Hold copy and check lost impression share from budget or rank.",
      after: "Outcomes per click weakened more. Check the actual offer, price and availability.",
      missing: "Clear query filters and export by day. Missing dates are unknown.",
      unexposed: "A period has zero impressions. Check delivery before comparing CTR.",
      stable: "No clear CTR decline. Keep this as a reference.",
      fragile: "A single weekday or a small sample could explain the difference. Gather more data.",
      zero: "No attributed conversions. Verify the offer and attribution lag before considering exclusions.",
      total: "Totals only. You can inspect wording, but cannot infer a decline.",
      copy: "CTR fell more than exposure. Check for missing terms in the current title.",
    },
  );
  const confirmed = direct || !!state.matched;
  const cautious = ["mix", "shared", "fragile", "stopped", "arrival", "missing"].includes(plan.kind);
  const a = item?.a,
    b = item?.b;
  const segment = result?.segment;
  const button = (
    <>
      <input
        hidden
        type="file"
        accept=".csv,.tsv,.txt"
        aria-label={t("검색어 파일", "Query file")}
        ref={file}
        onChange={(e) => {
          const input = e.target.files?.[0];
          e.target.value = "";
          if (input) attach(input);
        }}
      />
      {demo ? (
        !result && (
          <button className={s.primary} onClick={() => attach()}>
            {t("같은 기간 검색어 예시 연결", "Connect sample queries")} <ArrowRight size={16} />
          </button>
        )
      ) : (
        <button className={result ? s.link : s.primary} onClick={() => file.current?.click()} disabled={busy}>
          <FilePlus2 size={17} />
          {busy
            ? t("대조 중", "Checking")
            : result
              ? t("검색어 파일 바꾸기", "Replace queries")
              : t("검색어 CSV 연결", "Connect search terms CSV")}
        </button>
      )}
    </>
  );
  const notice = error && (
    <p role="alert" ref={focusNotice} tabIndex={-1}>
      {error} {t("기존 분석은 그대로예요.", "Original analysis retained.")}
    </p>
  );
  if (!direct && ctx.panel === "read") {
    const siblings = plan.siblings;

    return (
      <section className={m.columns}>
        <div className={m.stack}>
          <h3>
            {view.pair && !g.partial
              ? t("어디서 반응이 달라졌을까?", "Where did response change?")
              : t("지금 확인할 수 있는 범위", "What we can tell")}
          </h3>
          {view.pair && !g.partial && plan.split ? (
            <RateBars
              ctx={ctx}
              names={plan.split.items.map((x) => [x.name, x.v0, x.v1])}
              metric={plan.split.metric === "ctr" ? t("클릭률", "CTR") : t("클릭 대비 성과", "Outcomes per click")}
            />
          ) : (
            <p>{ctx.advice.why}</p>
          )}
          {siblings && (
            <small>
              {siblings.name || t("그룹 내 다른 광고", "Peers")} · {siblings.segment} {t("클릭률", "CTR")}{" "}
              {rate(siblings.peers.a)} → {rate(siblings.peers.b)}
            </small>
          )}
          {plan.kind !== "creative" && <b>{ctx.advice.title}</b>}
        </div>
        <div className={m.aside}>
          <h3>{t("어떤 검색어가 달라졌을까?", "Which searches changed?")}</h3>
          <p>
            {result
              ? t("앞서 연결한 검색어 표로 돌아가세요.", "Continue with the matched queries.")
              : demo
                ? t("같은 광고그룹의 검색어 3개를 대조해요.", "Compare three queries in the group.")
                : t(
                    "Google Ads → 캠페인 → 통계 및 보고서 → 검색어",
                    "Google Ads → Campaigns → Insights and reports → Search terms",
                  )}
          </p>
          {!demo && !result && (
            <>
              <b>{scope || t("날짜를 포함하세요", "Include dates")}</b>
              <small>
                {t(
                  "일별로 분류하고 캠페인·광고그룹·검색어·비용·통화 코드·노출수·클릭수·전환수를 선택하세요. 기기를 넣으면 같은 기기끼리 비교해요.",
                  "Export by day with campaign, ad group, query, cost, currency, impressions, clicks and conversions. Include device for a matched comparison.",
                )}
              </small>
            </>
          )}
          {result ? (
            <button className={s.primary} onClick={() => ctx.move("query")}>
              {t("검색어 분석 이어보기", "Continue query review")} <ArrowRight size={16} />
            </button>
          ) : (
            button
          )}
          {notice}
          {!demo && !result && (
            <a
              className={s.link}
              target="_blank"
              rel="noopener noreferrer"
              href={t(
                "https://support.google.com/google-ads/answer/13738234?hl=ko",
                "https://support.google.com/google-ads/answer/13738234?hl=en",
              )}
            >
              {t("검색어 찾는 법", "Find search terms")}
            </a>
          )}
        </div>
      </section>
    );
  }
  if (!item) return <p role="alert">{result?.error || t("검색어 표를 확인하세요.", "Check your query report.")}</p>;
  if (ctx.panel === "write") return <CopyWorkshop ctx={ctx} query={item} explore={cautious || item.kind !== "copy"} />;
  const list = result.terms
    .map((item, i) => ({ item, i }))
    .filter(({ item }) => item.term.toLowerCase().includes(filter.trim().toLowerCase()));
  const inView = direct || list.slice(0, 100).some(({ i }) => i === (state.pick || 0));
  return (
    <section className={m.work}>
      {!direct && (
        <div className={m.scope}>
          <div>
            <b>
              {result.byAd ? t("광고 ID 일치", "Matching ad ID") : t("광고그룹 전체", "Entire ad group")} ·{" "}
              {result.group} · {segment || t("전체 기기", "All devices")}
            </b>
            <small>
              {!result.byAd && t("개별 광고로는 연결되지 않아요. ", "Not specific to this ad. ")}
              {t("검색어가 보이는 노출 ", "Visible share ")}
              {result.daily && result.coverage[0] !== result.coverage[1] && rate(result.coverage[0]) + " → "}
              {rate(result.coverage[1])}
            </small>
          </div>
          {button}
        </div>
      )}
      {notice}
      {!confirmed ? (
        <div className={m.stack}>
          <p>
            {t(
              "같은 계정에서 같은 필터와 전환 기준으로 받았는지 확인하세요. 파일에 없는 조건은 자동으로 확인할 수 없어요.",
              "Check the account, filters and conversion settings omitted from exports.",
            )}
          </p>
          <div className={m.controls}>
            <button
              className={s.primary}
              onClick={() => {
                patch({ matched: true });
                jump("[data-review-heading]");
              }}
            >
              {t("조건이 같아요. 검색어 비교", "Same scope, compare queries")}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className={m.columns}>
            <div className={m.stack}>
              {!direct && <QueryList ctx={ctx} result={result} list={list} filter={filter} setFilter={setFilter} />}
              {inView && (
                <>
                  {direct && <h3>{item.term}</h3>}
                  <div className={m.scope}>
                    <b>
                      {item.keyword ? t("키워드 ", "Keyword ") + item.keyword : t("선택한 검색어", "Selected query")}
                    </b>
                    <span>
                      {item.gap && t("확인분 · ", "Observed · ")}
                      {fmt(b.cost)} · {t("클릭 ", "Clicks ")}
                      {number(b.clicks)}
                      {!result.clicksOnly && (
                        <>
                          {" "}
                          · {t("전환 ", "Conversions ")}
                          {number(b.result, 2)}
                        </>
                      )}
                    </span>
                  </div>
                  {item.response != null && (
                    <div className={m.split}>
                      <span>
                        {t("노출수 변화 몫", "Exposure")}
                        <b>{signed(item.exposure, 1)}</b>
                        <small>
                          {number(a.impressions)} → {number(b.impressions)}
                        </small>
                      </span>
                      <span>
                        {t("클릭률 변화 몫", "CTR")}
                        <b>{signed(item.response, 1)}</b>
                        <small>
                          {rate(a.ctr)} → {rate(b.ctr)}
                        </small>
                      </span>
                    </div>
                  )}
                  {item.response != null && (
                    <small>
                      {t(
                        "클릭 차이를 두 지표의 평균으로 나눠 계산했어요. 예상 손실은 아니에요.",
                        "Click change split using both period averages, not lost sales.",
                      )}
                    </small>
                  )}
                  {item.kind === "copy" && <Sensitivity days={item.days} t={t} />}
                </>
              )}
            </div>
            {!inView ? (
              <p role="status">
                {list.length
                  ? t("검색어를 선택하면 근거를 보여드려요.", "Select a query to see its evidence.")
                  : t("일치하는 검색어가 없어요. 다른 표현을 입력하세요.", "No matching query. Try another phrase.")}
              </p>
            ) : (
              <div className={m.aside}>
                <h3>{item.term}</h3>
                {item.gap && <b>{observedDays(item.gap,t)}</b>}
                <p>{item.gap && missingDates(item.gap.missing,t,item.gap.expected ? item.gap.expected-item.gap.observed[0] : undefined) + t(" 누락. "," missing. ")}{decisions[item.kind]}</p>
                {!result.clicksOnly && (
                  <b>
                    {item.gap && t("확인분 · ", "Observed · ")}{t("클릭 대비 전환 ", "Conversions per click ")}
                    {item.response != null && rate(a.perClick) + " → "}
                    {rate(b.perClick)}
                  </b>
                )}
                {cautious && !direct && (
                  <small>{t("원래 광고는 변경 보류 · 문구 검토만 가능", "Keep the original on hold.")}</small>
                )}
                <h4>{t("실제로 이 조건을 제공하나요?", "Do you offer what this query asks for?")}</h4>
                <div className={m.controls}>
                  {[
                    ["yes", t("판매해요", "Offered")],
                    ["no", t("판매하지 않아요", "Not offered")],
                  ].map(([key, name]) => (
                    <button
                      key={key}
                      aria-pressed={state.fit === key}
                      className={key === "yes" ? s.primary : s.outline}
                      onClick={() => (key === "yes" ? ctx.move("write", { fit: key }) : patch({ ...reset, fit: key }))}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                {state.fit === "no" && (
                  <p role="status">
                    {item.gap
                      ? t("제외를 보류하세요. 전체 기간의 전환을 확인할 수 없어요.",
                          "Hold exclusions. The full conversion count is unknown.")
                      : item.kind === "zero"
                      ? t(
                          "광고그룹에서 [" +
                            item.term +
                            "] 제외 일치검색을 검토하세요. 전환 집계 완료와 다른 상품 수요를 확인하고, 전체 키워드는 유지하세요.",
                          "Review [" +
                            item.term +
                            "] as an exact negative after checking attribution and other products. Keep the broader keyword.",
                        )
                      : t(
                          "제외를 보류하세요. 전환 내역과 다른 상품이 같은 수요를 충족하는지 확인하세요.",
                          "Hold exclusions. Check recorded conversions and alternative offers.",
                        )}
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function QueryList({ ctx, result, list, filter, setFilter }) {
  const { t, state, patch } = ctx;
  const max=list.reduce((n,{item:x})=>Math.max(n,x.a?.ctr||0,x.b.ctr||0),0);
  return (
    <>
      <div className={m.legend}>
        <b>{t("검색어", "Query")}</b>
        <span>{t("클릭률", "CTR")}</span>
        <span>{t("변화 / 상태", "Change")}</span>
      </div>
      {result.terms.length > 6 && (
        <input
          aria-label={t("검색어 찾기", "Find query")}
          placeholder={t("검색어 찾기", "Find query")}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      )}
      <div className={m.queries} role="radiogroup" aria-label={t("검색어 선택", "Select query")}>
        {list.slice(0, 100).map(({ item: x, i }) => (
          <label key={x.term} className={m.queryOption}>
            <input
              type="radio"
              name="focus-query"
              checked={(state.pick || 0) === i}
              onChange={() => patch({ ...reset, pick: i })}
            />
            <strong>{x.term}</strong>
            <span>{x.response != null ? rate(x.a.ctr) + " → " + rate(x.b.ctr) : rate(x.b.ctr)}<ComparisonInk x={x.response!=null?x.a.ctr:null} y={x.b.ctr} max={max}/></span>
            <b>
              {x.gap ? t("일부 누락", "Missing days")
                : x.kind === "zero" ? t("전환 0건", "Zero conv.")
                : x.response != null
                  ? t("클릭 ", "Clicks ") + signed(x.b.clicks - x.a.clicks, 0)
                  : t("클릭 ", "Clicks ") + number(x.b.clicks)}
            </b>
          </label>
        ))}
      </div>
      {list.length > 100 && (
        <small>{t("상위 100개만 표시해요. 검색어로 좁혀주세요.", "First 100 results. Refine your search.")}</small>
      )}
    </>
  );
}

function RateBars({ ctx, names, metric }) {
  const { t } = ctx;
  const high = Math.max(0.001, ...names.flatMap(([, a, b]) => [a || 0, b || 0]));
  return (
    <div className={m.bars}>
      <div className={m.keys}>
        <b>{metric || t("지표", "Metric")}</b>
        <span>{t("직전 7일", "Prior week")}</span>
        <span>{t("최근 7일", "Last week")}</span>
      </div>
      {names.map(([name, a, b]) => (
        <div className={m.bar} key={name}>
          <span>{name}</span>
          <span aria-hidden="true">
            {[a, b].map((x, i) => (
              <i key={i} style={{ width: (x == null ? 0 : x / high) * 100 + "%" }} />
            ))}
          </span>
          <span>{rate(a)}</span>
          <b>{rate(b)}</b>
        </div>
      ))}
    </div>
  );
}

function MetaStory({ ctx }) {
  const { t, g, view } = ctx;
  const film = filmEvidence(ctx);
  if (!film) return null;
  const { kind, a, b, peerDelta, segment } = film;
  const diagnosis = t(
    {
      hook: "첫 3초부터 반응이 약해졌어요",
      middle: "초반보다 다음 장면을 먼저 검토하세요",
      click: "시청은 유지됐어요. 클릭 직전 문구를 보세요",
      shared: "다른 광고도 초반 시청이 함께 줄었어요",
      fragile: "하루를 빼면 초반 하락이 불분명해요",
      unknown: "첫 장면이 문제인지 아직 몰라요",
    },
    {
      hook: "The early view rate dropped",
      middle: "Check the demonstration after the opener",
      click: "Viewing held. Inspect the call to action.",
      shared: "Other ads slipped too",
      fragile: "One day may drive the change",
      unknown: "The opening is unverified",
    },
  );
  if (!diagnosis[kind]) return null;
  if (ctx.panel === "write") return <CopyWorkshop ctx={ctx} film={film} explore={kind === "unknown"} />;
  return (
    <section className={m.columns}>
      <div className={m.stack}>
        <h3>
          {segment || g.name} · {t("반응 비교", "Response")}
        </h3>
        <RateBars
          ctx={ctx}
          names={[
            [t("노출당 3초 조회", "3-second plays"), a.hook, b.hook],
            [t("3초 대비 ThruPlay", "ThruPlay / 3s"), a.hold, b.hold],
            [t("링크 클릭률", "Link CTR"), a.ctr, b.ctr],
            ...(!view.source.isLink ? [[t("클릭 대비 성과", "Results per click"), a.perClick, b.perClick]] : []),
          ]}
        />
        {kind !== "unknown" && (
          <small>
            {peerDelta != null
              ? t("같은 세트의 다른 영상 · 노출당 3초 조회 ", "Peer early-view change ") +
                signed(peerDelta * 100, 2) +
                "%p"
              : t("같은 광고 세트에 비교할 영상이 없어요.", "No matched peer.")}
          </small>
        )}
        {film.days && kind === "hook" && <Sensitivity days={film.days} t={t} />}
      </div>
      <div className={m.aside}>
        <h3>{diagnosis[kind]}</h3>
        <p>
          {kind === "unknown"
            ? t(
                "메타 광고 → 열 맞춤 설정에서 3초 동영상 조회와 ThruPlay를 추가하세요. 광고 ID·게재 위치별로 일별 14일치를 받아주세요.",
                "Add 3-second video plays and ThruPlay. Include 14 days by ad ID and placement.",
              )
            : kind === "hook"
              ? t(
                  "첫 컷에서 상품을 쓰는 모습을 먼저 보여주는 안을 시험해 보세요.",
                  "Test a product demonstration in the first shot.",
                )
              : kind === "middle"
                ? t("첫 컷은 유지하고 중간에 상품을 시연하세요.", "Keep the opening, then demonstrate the product.")
                : kind === "click"
                  ? t(
                      "첫 장면은 유지하고 클릭 전에 보이는 조건을 점검하세요.",
                      "Hold the opening. Review the promise before the click.",
                    )
                  : t("변경을 보류하고 같은 날의 집행 내역을 확인하세요.", "Hold changes and check delivery.")}
        </p>
        {kind !== "unknown" && (
          <small>
            {t(
              "집계 비율이라 실제로 이탈한 장면과 원인은 알 수 없어요.",
              "Aggregate rates cannot identify a specific exit scene or cause.",
            )}
          </small>
        )}
        {!["shared", "fragile"].includes(kind) && (
          <button className={s.primary} onClick={() => ctx.move("write")}>
            {kind === "unknown"
              ? t("이미지·문구로 가설 만들기", "Draft a photo hypothesis")
              : t("소재 시험안 만들기", "Draft a creative test")}{" "}
            <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  );
}

export function reviewMode({ view, g, plan }) {
  const r = view.source;
  if (r.google) {
    if (r.level === "term") return "query";
    if (
      ["ad", "group", "keyword"].includes(r.level) &&
      (!g.rows[0]?.campaignType || /검색|search/i.test(g.rows[0].campaignType))
    )
      return "query";
  } else if (r.groupBy === "creative" && plan.kind === "creative") return "film";
  return null;
}
export default function MessageReview({ ctx, mode }) {
  return mode === "query" ? <QueryJoin ctx={ctx} /> : <MetaStory ctx={ctx} />;
}
