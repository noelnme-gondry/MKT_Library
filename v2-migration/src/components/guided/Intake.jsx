"use client";
import { useState, useRef, useMemo } from "react";
import Link from "next/link";
import { requestPracticeReturn } from "@/lib/blogPracticeReturn";
import { ArrowLeft, FileUp, Table2, Keyboard, FileDown, LockKeyhole, ArrowRight, Plus, X } from "lucide-react";
import {readAdFile,parseAdTable,googleSource} from "@/lib/adTable";
import { DIAGNOSIS_FIELDS, parseDiagnosisCsv } from "@/lib/diagnosisImport";
import { fromSheet, initialMapping, lessonCsv, summaryInput } from "@/lib/learning";
import { inspectMeta, metaHeaders } from "@/lib/metaReport";
import { MetaReadout } from "./MetaReadout";
import {attachKeys,readPackage} from "@/lib/investigation/files";
import {canInvestigate} from "@/lib/investigation/analysis";
import {pendingMeta} from "@/lib/metaFirst";
import {ExportGuide,SingleReadout,GoogleReadout} from "./MetaFirst";
import {FileHelp} from "./Investigation";
import { useLab } from "./labState";
import { setShelfReturn } from "./useShelfVisit";
import { metricNames, number } from "./context";
import s from "./Learning.module.css";

const blank = ["", "", "", "", ""];
const printable = (s) => s.replace(/[\t\r\n]/g, " ");
function ColumnMatch({ pending, change, run, cancel }) {
  const { t, locale, single } = useLab();
  const { parsed, mapping, grain, currency, objective } = pending;
  const review = useMemo(() => parsed.google?googleSource(parsed,{currency},t):inspectMeta(parsed, {mapping,currency,objective}, t), [parsed, mapping, currency, objective, t]);
  const fields = [
    ...DIAGNOSIS_FIELDS.filter((f) => !["organic", "reach", "frequency"].includes(f.key)),
    { key: "quality", ko: "후속 전환자", en: "Downstream customers" },
    { key: "returns", ko: "D7 재방문", en: "D7 returners" },
    { key: "revenue", ko: "매출", en: "Revenue" },
  ];
  const main = ["date", "cost", "result", "channel", "campaign"];
  const control = (f) => (
    <label key={f.key}>
      {f[locale]}
      {["date", "cost", "result"].includes(f.key) ? " *" : ""}
      <select
        value={mapping[f.key] || ""}
        onChange={(e) => {
          const next = { ...mapping, [f.key]: e.target.value };
          if (review && f.key === "result" && next.result === next.clicks) next.clicks = "";
          change({ mapping: next, objective: "" });
        }}
      >
        <option value="">{t("선택 안 함", "Not mapped")}</option>
        {parsed.headers.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
    </label>
  );
  const required=fields.filter(f=>["date","cost","result"].includes(f.key));
  const unmapped=required.filter(f=>!mapping[f.key]).map(f=>f[locale]);
  const found = fields.filter((f) => !main.includes(f.key) && mapping[f.key]).map((f) => f[locale]);
  if(parsed.google)return <GoogleReadout r={review} pending={pending} change={change} cancel={cancel}/>;
  if (review) {
    const View=single?SingleReadout:MetaReadout;
    return (
    <View review={review} r={review} pending={pending} change={change} run={run} cancel={cancel}>
      <div className={s.mapping}>
        {fields.map(control)}
        <label>{t("통화 표시", "Display currency")}
          <select value={currency} onChange={(e) => change({currency:e.target.value})}>
            <option value="">{t("원본 기준", "From file")}</option>
            {["KRW", "USD", "JPY", "EUR", "INR"].map(c=><option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
    </View>
  );
  }
  return (
    <div className={s.match}>
      {unmapped.length>0&&<p role="alert" className={s.error}>{t("자동 연결하지 못한 열","Unmapped columns")} · {unmapped.join(", ")}. {t("아래에서 직접 선택하거나 열 제목이 있는 원본을 다시 열어주세요.","Map below or reopen the original export with headers.")}</p>}
      <h2>
        {t(
          number(parsed.records.length) + "행을 읽었습니다. 어떤 성과를 볼까요?",
          number(parsed.records.length) + " rows read. Choose your outcome.",
        )}
      </h2>
      <p>
        {t(
          "광고비와 함께 집계할 건수 한 가지를 고르세요. 매체가 없으면 전체 합계로 확인할 수 있습니다.",
          "Pick one count to compare with spend. Without a channel column, we’ll use totals.",
        )}
      </p>
      <div className={s.mapping}>
        {fields.filter((f) => main.includes(f.key)).map(control)}
        <label>
          {t("한 행의 기간", "Period per row")}
          <select value={grain} onChange={(e) => change({ grain: e.target.value })}>
            <option value="daily">{t("일별", "Day")}</option>
            <option value="weekly">{t("주별", "Week")}</option>
          </select>
        </label>
      </div>
      <p className={s.hint}>
        {found.length
          ? t("함께 읽은 항목", "Also found") + " · " + found.join(", ")
          : t("클릭이나 소재 열이 있으면 아래에서 추가할 수 있어요.", "Map click and ad fields below when available.")}
      </p>
      <details>
        <summary>{t("추가 열과 통화 확인", "More columns and currency")}</summary>
        <div className={s.mapping}>
          {fields.filter((f) => !main.includes(f.key)).map(control)}
          <label>
            {t("통화 표시", "Display currency")}
            <select value={currency} onChange={(e) => change({ currency: e.target.value })}>
              <option value="">{t("원본 기준", "From file")}</option>
              {["KRW", "USD", "JPY", "EUR"].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {t(
            "매출은 광고비와 같은 통화여야 합니다. 신규 고객, D7 재방문은 중복되지 않은 인원으로만 연결하세요.",
            "Revenue and spend must use the same currency. Use de-duplicated counts for customers and D7.",
          )}
        </p>
      </details>
      <div className={s.controls}>
        <button className={s.primary} disabled={!!unmapped.length} onClick={run}>
          {t("이 열로 분석하기", "Analyze these columns")}
          <ArrowRight size={16} />
        </button>
        <button className={s.link} onClick={cancel}>
          {t("다른 표 선택", "Choose another table")}
        </button>
      </div>
    </div>
  );
}

export function OriginLink({ short = false }) {
  const { state, href, t, locale } = useLab();
  const { origin, shelfOrigin, articleOrigin } = state;
  const shelf = origin === "/start";
  const article = typeof origin === "string" && /^\/blog\/[a-z0-9-]+$/.test(origin);
  if (!shelf && !article && origin !== "/blog") return null;
  return (
    <Link className={s.link} href={href(origin)}
      onNavigate={() => {
        if (shelf && shelfOrigin) setShelfReturn(shelfOrigin);
        if (article && articleOrigin?.locale === locale && origin === "/blog/" + articleOrigin?.slug)
          requestPracticeReturn(articleOrigin, locale);
      }}>
      {shelf ? t("분석 찾기로 돌아가기", "Back to analysis finder")
        : article ? t(short ? "읽던 글로" : "읽던 글로 돌아가기", "Back to article")
        : t("글 목록으로 돌아가기", "Back to blog")}
    </Link>
  );
}

export default function Intake() {
  const { t, locale, state, update, start, screen, next, single, discovery } = useLab();
  const { tab = "file", values = [blank], pasted = "", metric = t("구매", "Orders"), unit = "KRW", pending } = state;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [candidate, setCandidate] = useState(null);
  const picker = useRef(null);
  const ticket = useRef(0);
  function startReport(d,extras={}) {
    const prior = state.run?.data;
    if (
      prior &&
      !prior.demo &&
      !d.demo &&
      !prior.report.channels.length &&
      d.report.channels.length &&
      (["previous", "current"].some(
        (k) => prior.report[k].cost !== d.report[k].cost || prior.report[k].result !== d.report[k].result,
      ) ||
        prior.meta.currency !== d.meta.currency)
    ) {
      setCandidate(d);
      return;
    }
    start(d, next && (extras.history||extras.crm)?0:state.intent || 0,extras);
  }
  function selectTab(id) {
    ticket.current++;
    setBusy(false);
    setError("");
    setCandidate(null);
    update({ tab: id, pending: null, undo:null });
  }
  function edit(patch) {
    setCandidate(null);
    setError("");
    update(patch);
  }
  function prepare(parsed,basename,extras={}) {
    const initial = pendingMeta(parsed,basename,t);
    const example =
      parsed.records.length === 168 &&
      JSON.stringify(parsed.records) === JSON.stringify(parseDiagnosisCsv(lessonCsv(t), locale).records);
    edit({pending:{...initial,demo:example,extras},undo:null});
  }
  function parsePaste() {
    try {
      if (!pasted.trim()) throw Error(t("복사한 표를 먼저 붙여넣어 주세요.", "Paste your table first."));
      if(/(?:clicks|클릭수|전환수|conversions)/i.test(pasted)&&/(?:cost|비용)/i.test(pasted)){
        const table=parseAdTable(pasted,locale);
        if(table.google)return prepare(table,"");
      }
      const first = pasted.split(/\r?\n/)[0];
      if (
        metaHeaders(first.split(/[,\t;]/).map(h=>h.replaceAll('"',''))) ||
        (!/^(매체|채널|매체명|channel|source|media)[,\t]/i.test(first) &&
          /날짜|일자|주차|날짜별|date|week|day|reporting starts|기간 시작|^일[\t,]/i.test(first)) ||
        /(?:^|[,\t])(?:날짜|일자|주차|date|week|day)(?:$|[,\t])/i.test(first)
      )
        prepare(parseDiagnosisCsv(pasted, locale));
      else startReport(summaryInput(pasted, metric, unit, t));
    } catch (e) {
      setError(e.message);
    }
  }
  async function file(list) {
    const files=Array.from(list||[]);
    const f=files[0];
    if (!f) return;
    setError("");
    setBusy(true);
    const id = ++ticket.current;
    try {
      const {report,...extras}=next && files.length>1 ? await readPackage(files,t,true):{report:{parsed:await readAdFile(f,locale),name:f.name}};
      const {parsed}=report;
      if (ticket.current !== id) return;
      const initial = initialMapping(parsed);
      if (
        !initial.mapping.date &&
        !initial.mapping.cost &&
        parsed.headers.length === 5 &&
        parsed.records.every((row) => row.slice(1).every((v) => v.trim() !== ""))
      ) {
        edit({ tab: "paste", pasted: [parsed.headers, ...parsed.records].map((row) => row.join("\t")).join("\n") });
      } else prepare(parsed,report.name,extras);
    } catch (e) {
      if (id === ticket.current) setError(e.message);
    } finally {
      if (id === ticket.current) setBusy(false);
    }
  }
  const changeCell = (i, k, value) =>
    edit({ values: values.map((row, j) => (i !== j ? row : row.map((v, n) => (n === k ? printable(value) : v)))) });
  function submit() {
    try {
      const named = values.length > 1 || values[0][0].trim();
      const text = values.map((row) => (named ? row : row.slice(1)).join("\t")).join("\n");
      startReport(summaryInput(text, metric, unit, t));
    } catch {
      setError(
        t(
          "각 주의 비용과 건수 네 칸을 채우세요. 여러 매체는 서로 다른 이름을 쓰고, 건수에는 0 이상의 정수를 입력하세요.",
          "Enter all four values. Use unique channel names and nonnegative whole counts.",
        ),
      );
    }
  }
  const sampleLink = "data:text/csv;charset=utf-8,%EF%BB%BF" + encodeURIComponent(lessonCsv(t));
  return (
    <div className={s.intake} data-discovery={discovery && single && pending && (pending.parsed.google||metaHeaders(pending.parsed.headers))?"yes":undefined}>
      <div className={s.bar}>
        <button className={s.link} onClick={() => screen(state.run ? "analysis" : "home")}>
          <ArrowLeft size={16} />
          {state.run ? t("분석으로 돌아가기", "Back to analysis") : t("처음으로", "Home")}
        </button>
        <OriginLink short />
      </div>
      {single && pending && (pending.parsed.google||metaHeaders(pending.parsed.headers)) ? <h1 className={discovery?s.compactTitle:undefined}>{pending.parsed.google?t("구글 광고 진단","Google Ads review"):t("메타 광고 진단","Meta ad review")}</h1> : <>
      <h1>{single && tab==="file"?t("메타 또는 구글 광고 CSV를 열어보세요.","Open your Meta or Google Ads CSV."):t("가지고 있는 데이터부터 시작해요.", "Start with the data you have.")}</h1>
      <p>
        {!single && next && tab==="file"? t("광고 CSV를 선택하세요. 변경 이력과 CRM 파일은 한꺼번에 넣거나 나중에 추가할 수 있어요.","Select an ad CSV, with optional changes and CRM. You can add the other files later."):t(
          "메타 또는 Google Ads에서 받은 CSV는 그대로 넣어 보세요. 기간 합계로는 현재 단가를, 일별 데이터로는 최근 두 주의 변화를 볼 수 있어요.",
          "Try your Meta or Google Ads CSV as exported. Range totals show unit costs. Daily data lets you compare two weeks.",
        )}
      </p>
      <div className={s.tabs} role="group" aria-label={t("입력 방식", "Input method")}>
        {[
          ["file", FileUp, t("CSV 파일", "CSV file")],
          ["paste", Table2, t("표 붙여넣기", "Paste table")],
          ["manual", Keyboard, t("직접 입력", "Enter totals")],
        ].map(([id, Icon, text]) => (
          <button key={id} aria-pressed={id === tab} onClick={() => selectTab(id)}>
            <Icon size={17} />
            {text}
          </button>
        ))}
      </div>
      </>}
      {next && pending && Object.keys(pending.extras).length>0 && <div className={s.explain}>
        <b>{t("함께 선택한 자료","Attached files")}</b>
        {Object.entries(pending.extras).map(([key,file])=><p key={key}>{key==="history"?t("변경 이력","Changes"):"CRM"} · {file.name} · {file.rows.length}{t("행"," rows")}</p>)}
        <small>{t("광고 성과 기준을 고르면 최근 14일의 날짜와 광고 대상을 대조합니다.","Once you choose an outcome, dates and ad identifiers will be checked for the last 14 days.")}</small>
        <button className={s.link} onClick={() => edit({ pending: { ...pending, extras: {} } })}>
          {t("추가 자료 빼고 광고 리포트만 보기", "Remove attachments and keep the ad report")}
        </button>
      </div>}
      {pending ? (
        <ColumnMatch
          pending={pending}
          change={(p) => edit({ pending: { ...pending, exploration:undefined,
            meetingNotes: p.exploration ? pending.meetingNotes : undefined, ...p } })}
          run={() => {
            try {
              const base=fromSheet(pending.parsed,{...pending,rolling:next},t);
              const data=attachKeys({...base,basename:pending.basename,sampleUpload:pending.sampleUpload},pending.parsed,pending);
              if(next && Object.keys(pending.extras).length && !canInvestigate(data)) throw Error(t("추가 파일을 연결하려면 광고 리포트를 연속 14일의 일별 자료로 다시 선택하세요.","Choose 14 consecutive daily rows to connect more sources."));
              startReport(data,pending.extras);
            } catch (e) {
              setError(e.message);
            }
          }}
          cancel={() => selectTab(tab)}
        />
      ) : tab === "file" ? (
        <>
          <input
            type="file"
            ref={picker}
            multiple={next}
            accept=".csv,.tsv,text/csv,text/tab-separated-values"
            hidden
            aria-label={t("광고 리포트", "Ad report")}
            onChange={(e) => {
              file(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            className={s.drop}
            data-over={over}
            disabled={busy}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              file(e.dataTransfer.files);
            }}
            onClick={() => picker.current?.click()}
          >
            <FileUp size={34} />
            <b>
              {busy
                ? t("데이터 읽는 중…", "Reading…")
                : t("광고 리포트를 놓거나 파일 선택", "Drop an ad report or choose a file")}
            </b>
            <span>
              {t(
                "메타·구글 기간 합계도 가능 · 변화 비교는 연속 14일 또는 주별 2주 이상",
                "Meta and Google totals accepted · For changes use 14 consecutive days or two weekly totals",
              )}
            </span>
          </button>
          {single&&<ExportGuide compact/>}
          {single?<details><summary>{t("그 외 자료와 실습 파일","Other sources and practice files")}</summary><FileHelp/></details>:next && <FileHelp/>}
          <a className={s.link} href={sampleLink} download="playbook-case.csv">
            <FileDown size={17} />
            {t("실습에 쓰인 8주 CSV 받기", "Download the eight-week case CSV")}
          </a>
        </>
      ) : (
        <>
          <div className={s.controls}>
            <label>
              {t("성과 기준", "Outcome")}{" "}
              <select value={metric} onChange={(e) => edit({ metric: e.target.value })}>
                {metricNames(t).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              {t("비용 단위", "Currency")}{" "}
              <select value={unit} onChange={(e) => edit({ unit: e.target.value })}>
                {["KRW", "USD", "EUR", "JPY"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          {tab === "paste" ? (
            <>
              <label className={s.block}>
                {t(
                  "매체 / 지난주 비용 / 지난주 건수 / 이번 주 비용 / 이번 주 건수",
                  "Channel / previous spend / count / current spend / count",
                )}
                <textarea
                  rows={6}
                  value={pasted}
                  onChange={(e) => edit({ pasted: e.target.value })}
                  placeholder={"Meta\t800000\t80\t200000\t25\nGoogle\t600000\t20\t1200000\t50"}
                />
              </label>
              <p>
                {t(
                  "날짜별 리포트라면 열 제목까지 복사하세요. 위의 성과·통화 대신 리포트에 연결한 열을 사용합니다.",
                  "Include headers for a dated report. Its mapped fields take precedence over the summary settings.",
                )}
              </p>
              <button className={s.primary} onClick={parsePaste}>
                {t("표 분석하기", "Analyze table")}
                <ArrowRight size={16} />
              </button>
            </>
          ) : (
            <>
              <p>
                {t(
                  "합계만 알면 매체 이름은 비워도 됩니다. 매체를 나눠 넣으면 어떤 매체의 영향이 컸는지 확인할 수 있어요.",
                  "Channel names are optional for totals. Add channels to compare contributions.",
                )}
              </p>
              {values.map((row, i) => (
                <fieldset className={s.manual} key={i}>
                  <legend>
                    {t("비교 대상 ", "Entry ")}
                    {i + 1}
                  </legend>
                  <label>
                    {t("매체명", "Channel")}
                    <input
                      value={row[0]}
                      placeholder={values.length === 1 ? t("전체", "Total") : t("매체 이름", "Name")}
                      onChange={(e) => changeCell(i, 0, e.target.value)}
                    />
                  </label>
                  <div className={s.manualGrid}>
                    {[
                      t("지난주 비용", "Prior spend"),
                      t("지난주 건수", "Prior count"),
                      t("이번 주 비용", "Current spend"),
                      t("이번 주 건수", "Current count"),
                    ].map((label, k) => (
                      <label key={k}>
                        {label}
                        <input
                          inputMode={k % 2 ? "numeric" : "decimal"}
                          value={row[k + 1]}
                          placeholder={["500,000", "50", "600,000", "55"][k]}
                          onChange={(e) => changeCell(i, k + 1, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                  {values.length > 1 && (
                    <button className={s.link} onClick={() => edit({ values: values.filter((r, j) => i !== j) })}>
                      <X size={14} />
                      {t("삭제", "Remove")}
                    </button>
                  )}
                </fieldset>
              ))}
              <div className={s.controls}>
                <button className={s.outline} onClick={() => edit({ values: [...values, blank] })}>
                  <Plus size={16} />
                  {t("매체 추가", "Add channel")}
                </button>
                <button className={s.primary} onClick={submit}>
                  {t("원인 살펴보기", "See what changed")}
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {candidate && (
        <div className={s.warning} role="alert">
          <b>
            {t("기존 합계와 기간별 수치 또는 통화가 달라요.", "Totals or currency differ from your previous entry.")}
          </b>
          <p>
            {t(
              "기존 입력과 합치지 않고 새 표로 처음부터 계산할 수 있습니다.",
              "You can start over using the new table separately.",
            )}
          </p>
          <button className={s.outline} onClick={() => start(candidate, state.intent || 0,pending?.extras)}>
            {t("새 표만 분석하기", "Use new table only")}
          </button>
        </div>
      )}
      <div className={s.bar}>
        <small>
          <LockKeyhole size={14} />
          {t("원본은 이 브라우저에서만 읽습니다.", "Source data stays in this browser.")}
        </small>
        <button className={s.link} onClick={() => start("demo", state.intent || 0)}>
          {t("예시로 연습하기", "Try the case")}
        </button>
      </div>
    </div>
  );
}
