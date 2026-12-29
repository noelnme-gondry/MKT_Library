"use client";
import { useMemo, useState, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Download,
  FileUp,
  Paperclip,
  Play,
  Plus,
  X,
  History,
  ChevronDown,
} from "lucide-react";
import { caseReport, caseFiles, caseExtra } from "@/lib/investigation/example";
import { readPackage } from "@/lib/investigation/files";
import { investigate } from "@/lib/investigation/analysis";
import { change } from "@/lib/guidedComparison";
import { useLab, rate } from "./labState";
import { fmtChange, money, number, percent } from "./context";
import s from "./Learning.module.css";
import c from "./Investigation.module.css";

const short = (d) => d?.slice(5).replace("-", "/");
const period = (a, b) => short(a) + " – " + short(b);
const arrow = (a, b) => a + " → " + b;
const moneyKRW = (x) => money(x, "KRW");
const outcome = (t, key) =>
  key === "history" ? t("변경 이력", "Changes") : key === "crm" ? "CRM" : t("광고 리포트", "Ad report");
function download(f) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + f.textData], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function FileHelp() {
  const { t } = useLab();
  return (
    <details className={c.help}>
      <summary>{t("어떤 파일이 필요한가요? · 예제 CSV 3개", "Which files do I need? · Three example CSVs")}</summary>
      {Object.entries(caseFiles(t)).map(([key, f], i) => (
        <div key={key}>
          <p>
            <b>{outcome(t, key)}</b>
            <br />
            {
              [
                t(
                  "연속 14일의 일별 지출, 결과, 결과 지표, 광고 이름을 준비하세요. 노출과 링크 클릭을 더하면 차이가 어디서 났는지 나눠 봅니다.",
                  "Use 14 daily dates with spend, results, result indicator and ad name. Add impressions and link clicks for a breakdown.",
                ),
                t(
                  "변경일, 광고 ID 또는 이름, 변경 내용. 시간은 광고 리포트와 같은 시간대로 맞춰 주세요.",
                  "Change date, ad ID or name, and change description. Use the ad report’s timezone.",
                ),
                t(
                  "날짜별 신규 고객 수 또는 매출. 주문별이면 주문 ID와 첫 구매 여부(1·0)를 넣으세요. 이름이나 연락처는 필요 없어요.",
                  "Daily new customers or revenue. For orders use Order ID and First purchase (1 or 0). No personal contact details needed.",
                ),
              ][i]
            }
          </p>
          <button className={s.link} onClick={() => download(f)}>
            <Download size={16} />
            {f.name}
          </button>
        </div>
      ))}
      <small>
        {t(
          "파일마다 같은 광고 ID 또는 캠페인·광고 이름을 사용하세요. 예제는 가상 쇼핑몰의 자료입니다.",
          "Use the same ad ID or campaign and ad names in each file. Examples are simulated.",
        )}
      </small>
    </details>
  );
}
export function StartCase({ home }) {
  const { t, input, start } = useLab();
  const d = useMemo(() => caseReport(t), [t]);
  const r = useMemo(() => investigate(d), [d]);
  const Title = home ? "h1" : "h2";
  return (
    <div className={c.opening}>
      <div className={c.pitch}>
        <span className={s.topic}>{t("광고 리포트 분석", "Ad report analysis")}</span>
        <Title>
          {t("구매 단가가 올랐어요.", "Cost per order is up.")}
          <br />
          {t("광고를 줄여야 할까요?", "Time to cut spend?")}
        </Title>
        <p>
          {t(
            "광고 리포트로 먼저 확인하세요. 변경 이력을 붙이면 시점을, 고객 자료를 더하면 신규 고객을 데려온 비용을 비교할 수 있어요.",
            "Start with your ad report. Add changes to check timing and customer data to compare the cost of a new buyer.",
          )}
        </p>
        <div className={s.controls}>
          <button className={s.primary} onClick={() => input("file")}>
            <FileUp size={18} />
            {t("내 데이터로 분석하기", "Use my data")}
          </button>
          <button className={s.outline} onClick={() => start(d)}>
            <Play size={16} />
            {t("파일 연결 실습", "Try linking files")}
          </button>
        </div>
        <small>{t("CSV · 표 붙여넣기 · 직접 입력", "CSV, pasted table or manual input")}</small>
      </div>
      <div className={c.sample}>
        <div className={c.topline}>
          <span>{t("가상 쇼핑몰 · 14일", "Practice shop · 14 days")}</span>
          <strong>Meta Ads</strong>
        </div>
        <div className={c.big}>
          {moneyKRW(r.whole.b.cpa)} <span>{percent(r.whole.delta)}</span>
        </div>
        <div>{t("최근 7일 구매당 비용", "Cost per order · latest 7 days")}</div>
        <Bars view={r} simple />
        <div className={c.exampleLink}>
          {t("두 매체의 예산 배분", "Budget mix exercise")}
          <button onClick={() => start("demo")}>
            {t("예시 따라 하기", "Try the case")} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Bars({ view, simple = false }) {
  const { t, fmt } = useLab();
  const { days, whole } = view;
  const [metric, setMetric] = useState("cpa");
  const [selected, select] = useState(null);
  const keys = { cpa: t("건당 비용", "Unit cost"), result: t("성과 건수", "Results"), ctr: t("클릭률", "CTR") };
  const show = metric === "cpa" ? (simple ? moneyKRW : fmt) : metric === "ctr" ? rate : number;
  const max = Math.max(...days.map((d) => d[metric] ?? 0), 0);
  const active =
    days.find((d) => d.date === selected) ||
    days.find((d) => d.date === view.synced?.event.date) ||
    days.find((d) => d.events.length) ||
    days.at(-1);
  return (
    <div className={c.chart}>
      {!simple && (
        <div className={c.topline}>
          <strong>{t("일별 추이", "Daily trend")}</strong>
          <div className={c.metric} role="group" aria-label={t("차트 지표", "Chart metric")}>
            {Object.entries(keys)
              .filter(([k]) => days.some((d) => d[k] != null))
              .map(([k, v]) => (
                <button key={k} aria-pressed={k === metric} onClick={() => setMetric(k)}>
                  {v}
                </button>
              ))}
          </div>
        </div>
      )}
      <div
        className={c.bars}
        role={simple ? "img" : "group"}
        aria-label={
          t("14일 추이", "14-day trend") +
          " · " +
          keys[metric] +
          " " +
          arrow(show(whole.a[metric]), show(whole.b[metric]))
        }
      >
        {days.map((d) => {
          const val = d[metric];
          const label =
            short(d.date) + " " + keys[metric] + " " + show(val) + " " + d.events.map((x) => x.event.event).join(", ");
          const fill = (
            <>
              <i
                style={{ height: (val != null && max > 0 ? (100 * val) / max : 0) + "%" }}
                data-missing={val == null || undefined}
              />
              {!simple && d.events.length > 0 && (
                <span className={c.pin}>
                  <History size={14} />
                </span>
              )}
            </>
          );
          return simple ? (
            <span key={d.date}>{fill}</span>
          ) : (
            <button
              key={d.date}
              aria-label={label}
              title={label}
              aria-pressed={d === active}
              onClick={() => select(d.date)}
            >
              {fill}
            </button>
          );
        })}
      </div>
      <div className={c.dates}>
        {[0, 7].map((index, i) => (
          <div key={index}>
            <span>{period(days[index].date, days[index + 6].date)}</span>
            <b>{show((i ? whole.b : whole.a)[metric])}</b>
          </div>
        ))}
      </div>
      {!simple && (
        <div className={c.focusDay} aria-live="polite">
          <strong>{short(active.date)}</strong> {keys[metric]} {show(active[metric])}{" "}
          {active.events.map((x, i) => (
            <span key={i}>
              {" "}
              · {x.event.creative || x.event.campaign} {x.event.event}
            </span>
          ))}
          {!active.events.length && (
            <span>
              {" "}
              · {t("광고비", "Spend")} {fmt(active.cost)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Sources() {
  const { run, patch, data, t, result, input } = useLab();
  const picker = useRef(null);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const { extras = {} } = run;
  function update(diff) {
    const files = { ...extras, ...diff };
    if ("crm" in diff) files.confirmed = false;
    patch({ extras: files, decision: undefined, action: undefined, crmMature: false });
    fail("");
  }
  async function load(items) {
    if (!items.length || busy) return;
    wait(true);
    try {
      update(await readPackage(Array.from(items), t));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  const demo = data.walkthrough;
  const files = ["history", "crm"];
  const add = (k) => (demo ? update({ [k]: caseExtra(k, t) }) : picker.current?.click());
  return (
    <div
      className={c.sources}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!demo) load(e.dataTransfer.files);
      }}
    >
      <input
        type="file"
        hidden
        ref={picker}
        multiple
        accept=".csv,.tsv"
        aria-label={t("연결할 CSV", "Attach CSVs")}
        onChange={(e) => {
          load(e.target.files);
          e.target.value = "";
        }}
      />
      <div className={c.fileline}>
        <span title={data.basename}>
          <Check size={16} />
          {t("광고 리포트", "Ad report")} · {data.rows.length}
          {t("행", " rows")}
        </span>
        {files.map((key) => {
          const report = result[key],
            label = outcome(t, key);
          if (!report)
            return (
              <button disabled={busy} className={c.add} onClick={() => add(key)} key={key}>
                <Plus size={15} />
                {label}
                {demo ? t(" 실습", " example") : t(" 추가", " file")}
              </button>
            );
          return (
            <span key={key} data-warn={!!report.error} title={report.file.name}>
              {report.error ? <Paperclip size={15} /> : <Check size={16} />}
              {label} ·{" "}
              {report.error ? t("확인 필요", "Check") : report.matched + "/" + report.total + t("행", " rows")}
              <button
                disabled={busy}
                onClick={() => update({ [key]: undefined })}
                aria-label={label + t(" 연결 해제", " remove")}
              >
                <X size={15} />
              </button>
            </span>
          );
        })}
        {files.every((k) => result[k]) && !demo && (
          <button className={c.add} onClick={() => add()} disabled={busy}>
            {t("파일 교체", "Replace file")}
          </button>
        )}
      </div>
      {busy && <small role="status">{t("날짜와 대상을 대조하고 있어요.", "Checking dates and scope…")}</small>}
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {files.map(
        (k) =>
          result[k]?.error && (
            <div className={s.warning} key={k} role="alert">
              <b>{result[k].file.name}</b> · {result[k].error}
              {result[k].confirm && (
                <div>
                  <button className={s.link} onClick={() => update({ confirmed: true })}>
                    {t("같은 범위와 통화입니다. 연결하기", "Scope and currency match. Connect")}
                  </button>
                </div>
              )}
            </div>
          ),
      )}
      <small>
        {!extras.history
          ? t(
              "변경 이력을 추가하면 광고를 바꾼 날과 단가가 움직인 시점을 비교해요.",
              "Add a change log to compare edit dates with shifts in cost.",
            )
          : !extras.crm
            ? t(
                "CRM의 신규 고객 수와 매출을 더하면 구매 단가와 고객 확보 비용을 비교해요.",
                "Add CRM buyer counts and revenue to compare order and acquisition costs.",
              )
            : t(
                "추가 자료를 ×로 빼면 확인 순서가 다시 계산됩니다.",
                "Remove a source to recalculate the review order.",
              )}
      </small>
      {files.some((k) => result[k]?.rows) && (
        <details>
          <summary>{t("연결 기준과 빠진 행 보기", "Matching rules and excluded rows")}</summary>
          {files.map(
            (k) =>
              result[k]?.rows && (
                <p key={k}>
                  {result[k].file.name} · {t("날짜", "Date")}
                  {result[k].file.keys.map((s) => " + " + s).join("")} · {t("기간 밖", "Outside dates")}{" "}
                  {result[k].outside}
                  {t("행", " rows")}
                </p>
              ),
          )}
          <small>
            {t(
              "각 자료를 같은 기간으로 따로 집계합니다. 한 캠페인의 매출을 여러 광고에 나눠 붙이지 않습니다.",
              "Each file is totaled once. Campaign revenue is never duplicated across ads.",
            )}
          </small>
        </details>
      )}
      {demo && (
        <button className={c.myFile} onClick={() => input("file")}>
          {t("내 파일로 시작", "Use my files")} <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

function reviewText(v, t, fmt) {
  const { lead, whole, driver, synced, value, conflict, changes } = v;
  const e = synced || changes[0];
  const target =
    e &&
    (e.event.creative || e.event.adId || e.event.setName || e.event.setId || e.event.campaign || e.event.campaignId);
  const dir = whole.delta == null ? t("계산 보류", "Unavailable") : percent(whole.delta);
  const account = lead
    ? {
        CTR: t("클릭률", "CTR"),
        CVR: t("클릭 대비 성과율", "Outcomes per click"),
        CPM: t("노출 1천 회 비용", "CPM"),
        CPC: t("클릭당 비용", "CPC"),
      }[lead.id]
    : null;
  const display = lead && ["CTR", "CVR"].includes(lead.id) ? rate : fmt;
  const title = {
    crm: conflict
      ? t(
          "건당 비용과 신규 고객당 비용이 반대로 움직였어요.",
          "Unit cost and new customer cost moved in opposite directions.",
        )
      : value?.a.customers == null
        ? t("매출과 광고비를 비교하세요.", "Compare sales with spend.")
        : t("신규 고객당 비용도 확인하세요.", "Review new customer cost."),
    history: synced
      ? t(
          short(e.event.date) + "에 바뀐 ‘" + target + "’부터 확인하세요.",
          "Start with the change on " + short(e.event.date) + ".",
        )
      : t("변경일과 단가 추이를 대조하세요.", "Compare the edit with daily costs."),
    ad: driver && t("‘" + driver.name + "’의 단가부터 확인하세요.", "Check " + driver.name + " first."),
    traffic: account
      ? t("단가 변화에 가장 크게 기여한 지표는 " + account + "입니다.", account + " contributed the most.")
      : t("노출과 클릭 이후를 나눠 보세요.", "Separate reach from post-click behavior."),
  };
  const intro = {
    crm:
      value &&
      (value.a.customers == null
        ? t(
            "매출은 " +
              arrow(fmt(value.a.sales), fmt(value.b.sales)) +
              "입니다. CRM에 신규 고객 수를 추가하면 첫 구매 고객 한 명당 비용도 비교할 수 있어요.",
            "Add new customer counts to compare acquisition costs.",
          )
        : value.delta == null
          ? t(
              "신규 고객 수와 광고비를 확인하세요. 한쪽 기간의 고객이 0명이면 비용 변화를 계산할 수 없어요.",
              "Check new customer counts and spend before comparing acquisition costs.",
            )
          : t(
              "전체 건당 비용 " +
                dir +
                " · 신규 고객당 비용 " +
                percent(value.delta) +
                ". 같은 기간 신규 고객은 " + arrow(number(value.a.customers), number(value.b.customers)) +
                "명입니다. 광고를 통해 처음 구매한 고객만 집계했는지 확인하세요.",
              "Unit cost " +
                dir +
                ", new customer cost " +
                percent(value.delta) +
                ". New customers " + arrow(number(value.a.customers), number(value.b.customers)) +
                ". Check that only ad-attributed first-time buyers are counted.",
            )),
    history:
      synced &&
      t(
        short(e.event.date) +
          " · " +
          target +
          " " +
          e.event.event +
          " 전후로 같은 요일 " +
          e.days +
          "쌍의 건당 비용이 " +
          arrow(fmt(e.a.cpa), fmt(e.b.cpa)) +
          "으로 변했어요. 변경 효과인지는 아직 알 수 없어요.",
        e.event.event +
          " · " +
          e.days +
          " weekday pairs, " +
          arrow(fmt(e.a.cpa), fmt(e.b.cpa)) +
          ". Timing alone cannot establish cause.",
      ),
    ad:
      driver &&
      t(
        "‘" +
          driver.name +
          "’ 성과는 " +
          arrow(number(driver.a.result), number(driver.b.result)) +
          "건, 건당 비용은 " +
          arrow(fmt(driver.a.cpa), fmt(driver.b.cpa)) +
          "입니다." +
          (driver.a.ctr != null && driver.b.ctr != null
            ? " 클릭률은 " + arrow(rate(driver.a.ctr), rate(driver.b.ctr)) + "입니다."
            : ""),
        driver.name +
          " · " +
          arrow(number(driver.a.result), number(driver.b.result)) +
          " outcomes. Cost per result " +
          arrow(fmt(driver.a.cpa), fmt(driver.b.cpa)) +
          ".",
      ),
    traffic:
      lead &&
      t(
        "전체 건당 비용 변화에 가장 크게 기여한 지표는 " +
          account +
          "입니다. " +
          arrow(display(lead.first), display(lead.second)),
        account + " contributed most. " + arrow(display(lead.first), display(lead.second)),
      ),
  };
  return { title, intro };
}

export function HistoryList() {
  const { t, result, fmt } = useLab();
  return (
    <div className={c.history}>
      <b>{t("변경 전후 · 같은 요일 비교", "Changes · matched weekdays")}</b>
      {result.changes.map(({ event: e, a, b, days, before, after }, i) => (
        <div key={i} className={c.event}>
          <span>{short(e.date)}</span>
          <div>
            <strong>
              {e.creative || e.adId || e.campaign || e.campaignId || t("날짜 기준", "Date only")} · {e.event}
            </strong>
            {days > 0 ? (
              <>
                <p>
                  {t("건당 비용", "Unit cost")} {arrow(fmt(a.cpa), fmt(b.cpa))}　·　{t("클릭률", "CTR")}{" "}
                  {arrow(rate(a.ctr), rate(b.ctr))}
                </p>
                <small>
                  {period(before[0], before.at(-1))} / {period(after[0], after.at(-1))} · {days}
                  {t("쌍", " pairs")}
                </small>
              </>
            ) : (
              <p>
                {t("일주일 전 같은 요일 자료가 부족해 비교를 보류했어요.", "No matched weekday before the change.")}
              </p>
            )}
          </div>
        </div>
      ))}
      <small>
        {t(
          "변경 당일부터 최대 7일을 일주일 전과 대조합니다. 당일에는 변경 전 노출도 포함될 수 있고, 다른 변경이나 타깃 차이도 영향을 줄 수 있어요.",
          "Up to 7 days starting on the edit date versus one week earlier. Same-day exposure, targeting and concurrent edits can confound this comparison.",
        )}
      </small>
    </div>
  );
}

function CustomerTable() {
  const { result, t, fmt, run, patch } = useLab();
  const { a, b } = result.value;
  const rows = [
    [t("신규 고객", "New customers"), a.customers, b.customers, number],
    [t("신규 고객당 비용", "New customer cost"), a.cac, b.cac, fmt],
    [t("매출", "Revenue"), a.sales, b.sales, fmt],
    ["ROAS", a.roas, b.roas, rate],
    ...(run.crmMature
      ? [
          [t("7일 재방문", "D7 returns"), a.d7, b.d7, number],
          [t("재방문당 비용", "Cost per D7"), a.d7cost, b.d7cost, fmt],
        ]
      : []),
  ].filter(([, x, y]) => x != null || y != null);
  return (
    <>
      <div className={s.tableWrap}>
        <table className={s.compare}>
          <thead>
            <tr>
              {[
                t("고객 지표", "Customer metric"),
                t("이전 7일", "Prior 7d"),
                t("최근 7일", "Latest 7d"),
                t("변화", "Change"),
              ].map((x) => (
                <th key={x} scope="col">
                  {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, x, y, display]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{display(x)}</td>
                <td>{display(y)}</td>
                <td>{percent(change(x, y))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {a.d7 != null && (
        <label className={s.checkline}>
          <input type="checkbox" checked={!!run.crmMature} onChange={(e) => patch({ crmMature: e.target.checked })} />
          {t("두 기간 모두 7일 관찰을 마쳤어요.", "Both cohorts have had seven days to return.")}
        </label>
      )}
      <small>
        {t(
          "신규 고객당 비용은 광고비를 신규 고객 수로 나눈 값이고, ROAS는 매출을 광고비로 나눈 비율입니다. 주문일과 광고 전환 집계일은 다를 수 있어요. CRM에 자연 유입이 섞였다면 광고만의 성과로 해석할 수 없어요.",
          "New customer cost is spend per new customer. ROAS is revenue divided by spend. Order and attribution dates may differ. Check for organic activity in the CRM before interpreting the result.",
        )}
      </small>
    </>
  );
}
export function CustomerSummary() {
  const { t, href, move, result } = useLab();
  return (
    <>
      <h1>
        {result.value.a.customers == null
          ? t("광고비 대비 매출은 어땠을까요?", "How did sales compare to spend?")
          : t("신규 고객을 데려온 비용은 어땠을까요?", "What did each new customer cost?")}
      </h1>
      <CustomerTable />
      <div className={s.controls}>
        <button className={s.outline} onClick={() => move(0)}>
          {t("연결 자료 관리", "Manage sources")}
        </button>
        <Link className={s.link} href={href("/tools/user-funnel-retention")}>
          {t("사용자별 퍼널 살펴보기", "Explore user funnels")} <ArrowUpRight size={16} />
        </Link>
      </div>
    </>
  );
}

function Evidence({ kind, copy }) {
  const { result: r, t, fmt, move } = useLab();
  const { driver } = r;
  return (
    <>
      {copy.intro[kind] && <p>{copy.intro[kind]}</p>}
      {kind === "history" ? (
        <HistoryList />
      ) : kind === "crm" ? (
        <CustomerTable />
      ) : kind === "traffic" ? (
        <>
          <div className={c.factors}>
            {r.factors.map((f) => {
              const display = ["CVR", "CTR"].includes(f.id) ? rate : fmt;
              return (
                <div key={f.id}>
                  <small>
                    {f.id} ·{" "}
                    {
                      {
                        CTR: t("클릭률", "Click rate"),
                        CPM: t("노출 단가", "Impression cost"),
                        CVR: t("성과율", "Conversion"),
                        CPC: t("클릭 단가", "Click cost"),
                      }[f.id]
                    }
                  </small>
                  <b>{arrow(display(f.first), display(f.second))}</b>
                  <small>
                    {t("단가 기여", "Impact")}{" "}
                    {fmtChange(f.amount, fmt)}
                  </small>
                </div>
              );
            })}
          </div>
          <small>
            {t(
              "건당 비용의 변화를 지표별로 나눈 값이에요. 양수는 단가를 높이고 음수는 낮춘 부분입니다.",
              "Positive contributions raise unit cost, negative ones lower it.",
            )}
          </small>
        </>
      ) : (
        <>
          <div className={s.tableWrap}>
            <table className={s.compare}>
              <thead>
                <tr>
                  {[
                    t("광고 대상", "Ad"),
                    t("성과 건수", "Results"),
                    t("클릭률", "CTR"),
                    t("건당 비용", "Unit cost"),
                  ].map((x) => (
                    <th scope="col" key={x}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.ads.slice(0, 5).map((ad, i) => (
                  <tr key={i}>
                    <th scope="row">
                      {ad.name}
                      {ad.id && <small>{ad.id}</small>}
                    </th>
                    <td>{arrow(number(ad.a.result), number(ad.b.result))}</td>
                    <td>{arrow(rate(ad.a.ctr), rate(ad.b.ctr))}</td>
                    <td>{arrow(fmt(ad.a.cpa), fmt(ad.b.cpa))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <small>
            {t(
              "비교 가능한 " +
                r.ads.length +
                "개 중 최대 5개입니다. 이전 단가를 유지한다고 가정해 계산한 건수와 실제 성과의 차이 순서입니다.",
              "Up to 5 of " + r.ads.length + " comparable groups, ordered by the shortfall versus prior unit costs.",
            )}
          </small>
        </>
      )}
      <button
        className={s.link}
        onClick={() => move(kind === "crm" ? 3 : 2, kind === "ad" ? { channel: driver.channel } : {})}
      >
        {kind === "crm" ? t("고객 가치로 이동", "Customer quality") : t("클릭과 소재 더 보기", "Clicks and ads")}
        <ChevronRight size={16} />
      </button>
    </>
  );
}

export function ConnectedDiagnosis({ children }) {
  const { result: r, data, t, fmt, move, report, single, state, input } = useLab();
  const metaOnly = single && data.meta.metaExport && !data.walkthrough && !r.crm && !r.history;
  const { whole, order, changes, driver, value } = r;
  const copy = reviewText(r, t, fmt);
  const top = order[0];
  const { a, b } = whole;
  const zero = whole.delta == null;
  const labels = {
    ad: driver && (driver.delta == null ? t("성과 0건", "Zero results") : percent(driver.delta)),
    traffic: r.lead?.id || t("클릭과 전환", "Traffic"),
    history: changes.length + t("건", " edits"),
    crm: value && (value.a.customers != null ? percent(value.delta) : fmt(value.b.sales)),
  };
  const names = {
    ad: t("광고별 차이", "Ad performance"),
    history: t("변경 시점", "Edit dates"),
    traffic: t("단가 분해", "Unit cost drivers"),
    crm: t("신규 고객과 매출", "Customers and revenue"),
  };
  const msg = zero
    ? t("건당 비용을 비교할 수 없어요.", "Check outcome counts first.")
    : whole.delta === 0
      ? t("한 건당 비용이 그대로예요.", "Unit cost held steady.")
      : t(
          data.meta.resultLabel +
            " 한 건당 비용이 " +
            number(Math.abs(whole.delta), 1) +
            "% " +
            (whole.delta > 0 ? "올랐어요." : "내렸어요."),
          "Cost per " + data.meta.resultLabel + " · " + percent(whole.delta),
        );
  const suggestion = r.conflict
    ? t(
        (whole.delta > 0 ? "예산을 줄이기 전에 " : "예산을 늘리기 전에 ") +
          "CRM의 첫 구매 고객과 재구매 고객을 나눠 보세요. 신규 고객 확보가 목표라면 첫 구매 고객당 비용을 기준으로 판단하세요.",
        (whole.delta > 0 ? "Before cutting spend, " : "Before increasing spend, ") +
          "check first-time versus returning buyers in your CRM. For acquisition, track cost per new buyer.",
      )
    : r.synced
      ? t(
          "같은 타깃과 지면에서 변경 전후 소재를 나눠 테스트하세요.",
          "Test both ad versions under matched targeting and placement.",
        )
      : metaOnly && driver
        ? t("‘"+driver.name+"’의 노출 단가와 링크 클릭률을 같은 요일끼리 비교해 보세요.","Compare CPM and link click rate on matching weekdays for "+driver.name+".")
      : driver
        ? t(
            "변경 이력에서 " + driver.name + "의 수정일을 확인하세요.",
            "Check the edit history for " + driver.name + ".",
          )
        : whole.delta < 0
          ? t("건당 비용이 낮아졌어요. 예산을 늘리기 전에 새 고객을 확보하는 비용도 줄었는지 확인하세요.", "Before increasing spend, check whether new customer cost also fell.")
          : t("전환 집계 지연과 누락부터 확인하세요.", "Check for delayed or missing conversions.");
  return (
    <div className={c.diagnosis}>
      {metaOnly ? state.pending && <button className={s.link} onClick={()=>input("file")}>{t("파일 진단과 메타 다운로드 안내로 돌아가기","Back to the report and export steps")}</button> : <Sources />}
      <div className={c.period}>
        {period(report.periods.previous.start, report.periods.previous.end)}　→　
        {period(report.periods.current.start, report.periods.current.end)}
      </div>
      <h1>{msg}</h1>
      <div aria-live="polite" className={c.lede}>
        {r.conflict ? (
          <>
            <strong>
              {t(
                "신규 고객당 비용은 " +
                  number(Math.abs(value.delta), 1) +
                  "% " +
                  (value.delta < 0 ? "내렸어요." : "올랐어요."),
                "New customer cost " + percent(value.delta),
              )}
            </strong>{" "}
            · {arrow(fmt(value.a.cac), fmt(value.b.cac))}
          </>
        ) : (
          <>{copy.intro[top] || suggestion}</>
        )}
      </div>
      {data.meta.metaExport?.selected < data.meta.metaExport?.total && (
        <p className={s.warning}>
          {t(
            "선택한 목표의 " +
              data.meta.metaExport.selected +
              "행만 사용했어요. 다른 목표와 미분류 지출은 빠져 있어요.",
            "The analysis includes only rows for the selected objective. Unclassified spend is excluded.",
          )}
        </p>
      )}
      <div className={c.stats}>
        {[
          [t("광고비", "Spend"), a.cost, b.cost, fmt],
          [data.meta.resultLabel, a.result, b.result, number],
          [t("건당 비용", "Unit cost"), a.cpa, b.cpa, fmt],
        ].map(([k, x, y, show]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{show(y)}</b>
            <span>
              <em>
                {t("이전 ", "Prior ")}
                {show(x)}
              </em>
              <i className={c.dot}> · </i>
              <em>{percent(change(x, y))}</em>
            </span>
          </div>
        ))}
      </div>
      <Bars view={r} />
      {(a.clicks == null || b.clicks == null || a.impressions == null || b.impressions == null) && (
        <p className={s.warning}>
          {t(
            "일별 광고 리포트에 ‘노출’과 ‘링크 클릭’을 넣어 다시 내려받으면, 노출 단가와 클릭률 중 어느 쪽이 달라졌는지 나눠 볼 수 있어요.",
            "Export daily impressions and link clicks to separate CPM from CTR changes.",
          )}
        </p>
      )}
      {order.length > 0 && (
        <div className={c.priorities}>
          <h2>{t("무엇부터 확인할까요?", "Where should I look first?")}</h2>
          <small>
            {t(
              "목표에 따라 판단이 달라지는 경우, 변경 시점이 겹친 경우, 단가 차이가 큰 광고 순으로 보여줘요. 원인일 확률을 뜻하지 않습니다.",
              "We review conflicting goals, coinciding edits and ad shortfalls in order. This is not a causal ranking.",
            )}
          </small>
          {order.map((k, i) => (
            <details className={c.item} key={order.join("-") + k} open={i === 0}>
              <summary>
                <span>{String(i + 1).padStart(2, "0")}</span>
                <strong>{copy.title[k] || names[k]}</strong>
                <b>{labels[k]}</b>
                <ChevronDown size={17} />
              </summary>
              <div>
                <Evidence kind={k} copy={copy} />
              </div>
            </details>
          ))}
        </div>
      )}
      <div className={c.decision}>
        <b>{t("다음 행동", "Next action")}</b>
        <p>{suggestion}</p>
        <button
          className={s.primary}
          onClick={() => move(4, { decision: suggestion, action: t("직접 작성", "My own action") })}
        >
          {t("결정 초안 검토", "Review decision")} <ArrowRight size={16} />
        </button>
      </div>
      <details>
        <summary>{t("기본 진단과 운영 플래너 보기", "View baseline diagnosis and planner")}</summary>
        {children}
      </details>
      {metaOnly?<details><summary>{t("별도로 정리한 자료가 있는 경우","Optional external data")}</summary><Sources/><FileHelp/></details>:<FileHelp/>}
    </div>
  );
}
