"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { templatePageForTool } from "@/lib/templateCatalog";
import Papa from "papaparse";
import { useAppStore } from "@/store/useDataStore";
import { groupForRoute } from "@/lib/toolGroups";
import { idToSlug } from "@/lib/routeMap";
import { dashboardPeriods } from "@/lib/analysis-results/dashboardPeriods";
import { blogDashboardTab } from "@/lib/blogInsightRegistry";
import { blogMapping, blogMappingToolId, descriptiveBlogResult, runBlogAdapter, strictMetric } from "@/lib/blogInsightRunner";
import { STANDARD_FIELDS, TOOL_REQUIRED_FIELDS, TOOL_OPTIONAL_FIELDS } from "@/utils/csvConstants";
import { FUNNEL_MATH } from "@/utils/funnelMath";
import { trackProductEvent } from "@/lib/analytics";
import BlogInsightChart from "./BlogInsightChart";
import { BlogSampleButton, useBlogCtaView, useBlogJourneyBusy } from "./BlogConversionEntry";
import { blogConversionFor, blogExampleFormId } from "@/lib/blogConversion";
import { practicePosition, rememberPractice, restorePractice } from "@/lib/blogPracticeReturn";
import BlogExampleChart from "./BlogExampleChart";
import { tutorialDuration } from "@/lib/videoTutorials";
import { VideoHelpButton } from "@/components/VideoTutorialHelp";
import { defaultSourceCurrency } from "@/lib/sourceCurrencyPreference";
import { rememberSourceCurrency } from "@/lib/account/accountClient";
import { inlineCalculatorForBlog } from "@/lib/contentToolRegistry";
import CalculatorWorkbench from "@/components/calculators/CalculatorWorkbench";

function BlogCalculatorAnalysis({ slug, locale }) {
  const calculator = inlineCalculatorForBlog(slug);
  const copy = blogConversionFor(slug, locale);
  const ref = useBlogCtaView(slug, locale, "article_inline", "calculator");
  return <aside ref={ref} className="blog-inline-insight blog-practice blog-example" id="blog-practice" tabIndex={-1} aria-labelledby="blog-calculator-title">
    <h2 id="blog-calculator-title">{copy.action}</h2><p>{copy.preview}</p>
    <CalculatorWorkbench slug={calculator} locale={locale} />
    <p><Link href={`${locale === "en" ? "/en" : ""}/calculator/break-even-roas`}>{locale === "en" ? "Check the break-even ROAS for my margin" : "내 이익률로 손익분기 ROAS 확인하기"}</Link></p>
  </aside>;
}

export default function BlogCsvAnalysis(props) {
  if (inlineCalculatorForBlog(props.slug)) return <BlogCalculatorAnalysis slug={props.slug} locale={props.locale || "ko"} />;
  return <BlogCsvWorkbench {...props} />;
}

function BlogCsvWorkbench({ config, slug, locale = "ko", practice = null, example = null, postTitle = "" }) {
  const en = locale === "en", id = useId(), router = useRouter();
  const [csv, setCsv] = useState(null), [result, setResult] = useState(null), [error, setError] = useState("");
  const [busy, setBusy] = useBlogJourneyBusy();
  const [selection, setSelection] = useState({ category: "", value: "", denominator: "" });
  const ref = useBlogCtaView(slug, locale, "article_inline", config.toolId);
  const conversion = blogConversionFor(slug, locale);
  const eventParams = { content_slug: slug, content_type: "blog", tool_id: config.toolId, locale };
  const showError = message => {
    setError(message);
    ref.current?.scrollIntoView?.({ block: "center", behavior: "auto" });
    ref.current?.focus?.({ preventScroll: true });
  };
  const [replacementTarget, setReplacementTarget] = useState(null);
  const task = useRef(0);
  const pendingSample = useRef(null);
  useEffect(() => () => { task.current += 1; }, []);
  const projectId = useAppStore(state => state.activeProjectId);
  // Initial device restoration can change the destination while a demo is loading.
  // Storage-disabled and storage-unavailable sessions can still analyze in memory.
  const projectPreparing = useAppStore(state => state.projectSwitching || (state.decisionPersistenceEnabled && !state.projectsReady && !state.projectError));
  const inputDisabled = busy || projectPreparing;
  const attemptedRestore = useRef(false);
  useEffect(() => {
    if (inputDisabled || attemptedRestore.current) return;
    const cancel = restorePractice(slug, locale, blogExampleFormId(slug));
    const frame = requestAnimationFrame(() => { attemptedRestore.current = true; });
    return () => { cancelAnimationFrame(frame); cancel?.(); };
  }, [slug, locale, inputDisabled]);
  const existing = useAppStore(state => state.csvGroups[groupForRoute(config.toolId)]);
  const needsReplace = Boolean(existing?.raw?.length && csv && existing.raw !== csv.raw);
  const custom = config.type !== "adapter" && config.type !== "funnel";
  const mappingToolId = blogMappingToolId(config.toolId);
  const allowedFields = new Set([...(TOOL_REQUIRED_FIELDS[mappingToolId] || []).flatMap(field => typeof field === "string" ? [field] : field.oneOf || []), ...(TOOL_OPTIONAL_FIELDS[mappingToolId] || []).map(field => field.key)]);
  const hasMoney = csv && Object.values(csv.mapping).some(field => /^(cost|spend|revenue|budget)/.test(field));
  const message = en ? "Check columns and units. Empty, negative, non-numeric and percentage cells cannot be used as counts. For larger or more complex files, open the full analysis." : "열과 단위를 확인해 주세요. 빈칸·음수·문자·백분율 셀은 건수로 계산하지 않습니다. 크거나 복잡한 파일은 상세 분석에서 확인하세요.";
  const parseCsv = text => {
    if (new Blob([text]).size > 5 * 1024 * 1024) throw new Error("size");
    const parsed = Papa.parse(text, { header: true, skipEmptyLines: "greedy" });
    if (parsed.errors.length || !parsed.data.length || parsed.data.length > 20000 || !parsed.meta.fields?.length || parsed.meta.renamedHeaders && Object.keys(parsed.meta.renamedHeaders).length) throw new Error("csv");
    return parsed;
  };
  const upload = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    pendingSample.current = null;
    trackProductEvent("blog_upload_started", eventParams);
    const request = ++task.current;
    setCsv(null); setResult(null); setError(""); setBusy(true); setReplacementTarget(null);
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("size");
      const parsed = parseCsv(await file.text());
      if (request !== task.current) return;
      const contract = blogMapping(parsed.data, parsed.meta.fields, config.toolId);
      let sample = null;
      if (practice?.demoGroup) {
        const { buildBlogPracticeDownload, matchesBlogPracticeDemo } = await import("@/lib/blogPracticeData");
        const { demo } = buildBlogPracticeDownload(practice);
        if (matchesBlogPracticeDemo(parsed, demo)) sample = demo;
      }
      if (request !== task.current) return;
      setCsv({ raw: parsed.data, headers: parsed.meta.fields, mapping: contract.mapping, fileName: file.name, projectId, importSource: sample ? "demo" : "upload", currency: sample?.currency || defaultSourceCurrency({ remembered: useAppStore.getState().preferredSourceCurrency, locale }) });
      setSelection({ category: "", value: "", denominator: "" });
      trackProductEvent("blog_upload_completed", eventParams);
    } catch { trackProductEvent("blog_upload_failed", eventParams); if (request === task.current) setError(en ? "Use a CSV up to 5 MB / 20,000 rows with unique headers, or open the full analysis." : "중복 없는 헤더의 CSV(5MB·2만 행 이하)를 선택하거나 상세 분석을 이용하세요."); }
    finally { if (request === task.current) setBusy(false); }
    event.target.value = "";
  };
  const analyze = async () => {
    const request = ++task.current;
    setBusy(true); setResult(null); setError("");
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      let next;
      if (!custom) {
        const keys = Object.values(csv.mapping).filter(key => key !== "__ignore__");
        if (new Set(keys).size !== keys.length) throw new Error("duplicate");
      }
      if (custom) next = descriptiveBlogResult(csv, selection, locale);
      else if (config.type === "funnel") {
        const labels = en ? ["Impressions", "Clicks", "Installs", "Actions"] : ["노출", "클릭", "설치", "액션"];
        const fields = ["impressions", "clicks", "installs", "actions"];
        const definitions = fields.flatMap((field, index) => Object.entries(csv.mapping).filter(([, key]) => key === field).map(([header]) => ({ key: header, label: labels[index] })));
        if (definitions.length < 2) throw new Error("columns");
        const sums = {};
        for (const def of definitions) {
          const values = csv.raw.map(row => strictMetric(row[def.key]));
          if (values.some(value => value === null)) throw new Error("values");
          sums[def.key] = values.reduce((sum, value) => sum + value, 0);
          if (!Number.isFinite(sums[def.key])) throw new Error("values");
        }
        const steps = FUNNEL_MATH.stepsOf(sums, definitions);
        next = { status: "success", verdict: { headline: en ? "Stage totals in your uploaded file" : "업로드한 파일의 단계별 합계", caveats: [en ? "Aggregate counts are not linked-user dropout rates. Check event definitions, repeat events and observation windows before interpreting transitions." : "집계 건수는 동일 사용자의 이탈률이 아닙니다. 단계 간 해석 전에 이벤트 정의·중복 이벤트·관찰 기간을 확인하세요."] }, visualizations: [{ kind: "bar", question: en ? "Stage totals" : "단계별 합계", data: steps, options: { x: "label", y: "count" } }] };
      } else {
        if (hasMoney && !csv.currency) throw new Error("currency");
        next = await runBlogAdapter(config.toolId, csv, locale);
      }
      if (request === task.current) { setResult(next); trackProductEvent("blog_inline_csv_checked", { content_slug: slug, content_type: "blog", tool_id: config.toolId, locale, result_state: next.status }); }
    } catch { if (request === task.current) setError(message); }
    finally { if (request === task.current) setBusy(false); }
  };
  const openDetail = (candidate = csv, confirmedTarget = replacementTarget) => {
    const state = useAppStore.getState();
    // Confirmation is a second click, but the return point and event placement
    // still belong to the sample button that loaded this exact candidate.
    const sample = !!candidate && candidate === pendingSample.current?.candidate;
    const { placement = "article_inline", position = null } = sample ? pendingSample.current : {};
    if (candidate) {
      if (state.activeProjectId !== candidate.projectId || state.projectSwitching) { showError(en ? "The active project changed. Select the CSV again in this project." : "활성 프로젝트가 바뀌었습니다. 이 프로젝트에서 CSV를 다시 선택해 주세요."); return; }
      const currentRows = state.csvGroups[groupForRoute(config.toolId)]?.raw;
      if (currentRows?.length && confirmedTarget !== currentRows) { showError(en ? "Confirm replacing this tool's current dataset below." : "아래에서 상세 도구의 기존 데이터 교체를 확인해 주세요."); return; }
      state.setCurrentRouteId(config.toolId);
      state.setCsvData(candidate, candidate.projectId);
      if (sample) {
        // Match the tool's explicit sample action. Its own validation still decides
        // whether to show an estimate or withhold it; real uploads retain their gate.
        state.setGroupAnalyzed(config.toolId);
        if (candidate.currency) state.setDisplayCurrency(practice?.displayCurrency || candidate.currency);
      }
      // The preview used every uploaded row; stale detail filters must not hide them.
      state.setDashboardFilter(useAppStore.getInitialState().dashboardFilter);
      const comparison = sample ? practice?.comparison || example?.comparison : result?.manifest?.comparison;
      if (config.toolId === "5-21" && comparison) {
        state.handoffCsvToRoute(config.toolId, candidate, { markAnalyzed: sample, comparison: { ...comparison, source: "blog" } });
      }
      if (config.toolId === "5-2") {
        const tab = blogDashboardTab(slug);
        state.setDashboardTab(tab);
        if (sample && (tab === "viz" || ["scorecard", "segment"].includes(tab) || slug === "dashboard-ltv-guide")) {
          const { current, previous } = dashboardPeriods(candidate);
          if (previous.start && current.end) state.setDashboardFilter({
            dateStart: current.start, dateEnd: current.end, compareEnabled: true,
            comparisonStart: previous.start, comparisonEnd: previous.end, comparisonPreset: "custom",
          });
        }
        if (sample && tab !== "funnel") state.setDenomBasis("installs");
        if (sample && tab === "cohort") state.setMatureCohortOnly(true);
      }
    }
    // 도착 화면(시안 E)이 출처를 한 줄로 말하도록 공개 글 식별자·제목·파일명만 남긴다.
    rememberPractice(slug, locale, position);
    state.setBlogArrival({ slug, title: postTitle, toolId: config.toolId, fileName: candidate?.fileName || null, source: candidate ? (candidate.importSource === "demo" ? "demo" : "csv") : "none", ...(position && { practicePosition: position }) });
    trackProductEvent("blog_tool_cta_clicked", { ...eventParams, placement, source: candidate?.importSource === "demo" ? "demo" : "csv", state: candidate ? (candidate.importSource === "demo" ? "sample" : "file") : "empty" });
    setBusy(true);
    router.push(`${en ? "/en" : ""}${idToSlug[config.toolId]}`);
    return true;
  };
  const openDemo = async (placement = "article_inline", position = null) => {
    if (inputDisabled) return;
    trackProductEvent("blog_example_started", { ...eventParams, placement, source: "demo" });
    let navigating = false;
    const request = ++task.current;
    setBusy(true); setCsv(null); setResult(null); setError(""); setReplacementTarget(null);
    try {
      const { loadBlogPracticeDemo } = await import("@/lib/blogPracticeData");
      const sample = await loadBlogPracticeDemo(practice);
      if (request !== task.current) return;
      const parsed = parseCsv(sample.text);
      const contract = blogMapping(parsed.data, parsed.meta.fields, config.toolId);
      // Preserve the registered fixture's planned window/cutoff and units.
      // These describe the sample; they do not confirm the user's causal design.
      const candidate = { ...sample.demo, raw: parsed.data, headers: parsed.meta.fields, mapping: practice.sampleToolId ? sample.demo.mapping : contract.mapping, fileName: sample.file, projectId, importSource: "demo" };
      pendingSample.current = { candidate, placement, position };
      setCsv(candidate);
      // Loading a sample never grants permission to replace existing project data.
      navigating = openDetail(candidate, null);
    } catch { if (request === task.current) { showError(en ? "The demo could not be loaded. Try again or choose a CSV." : "데모를 불러오지 못했습니다. 다시 시도하거나 CSV를 선택해 주세요."); trackProductEvent("blog_example_failed", { ...eventParams, placement, state: "load" }); } }
    finally { if (request === task.current && !navigating) setBusy(false); }
  };
  const ex = example?.[en ? "en" : "ko"];
  const template = templatePageForTool(config.toolId);
  // 글이 자기 예제 파일을 가진 경우만 단계 안내를 접어 둔다 — 공용 데모 글의 단계 문구는 도구 사용법 반복이었다.
  const customSteps = Boolean(practice && !practice.demoGroup && practice.steps?.length);
  return <aside ref={ref} className={`blog-inline-insight${practice ? " blog-practice" : ""}${ex ? " blog-example" : ""}`} id={practice ? "blog-practice" : undefined} tabIndex={practice ? -1 : undefined} aria-labelledby={id}>
    {ex ? <>
      <h2 id={id} className="blog-example__headline">{conversion?.action || ex.headline}</h2>
      {conversion?.preview && <p>{conversion.preview}</p>}
      {conversion?.note && <p>{conversion.note}</p>}
      <p className="blog-example__finding">{ex.headline}</p>
      <BlogExampleChart example={example} locale={locale} />
      <p className="blog-example__caption">{ex.caption}</p>
    </> : <>
      <h2 id={id}>{practice ? practice.title : custom ? (en ? "Inspect the data behind this section" : "이 문단의 데이터 먼저 살펴보기") : (en ? "Check this with your CSV" : "이 내용을 내 CSV로 확인")}</h2>
      <p>{practice ? practice.introduction : en ? "One chart and the result. CSV processing stays in this browser." : "차트 하나와 결과만 확인하세요. CSV는 이 브라우저에서 처리합니다."}</p>
    </>}
    {slug === "weekly-marketing-report-template" && <VideoHelpButton topic="decisions" locale={locale}>{en ? `Save and revisit · ${tutorialDuration("decisions")}-second guide` : `저장·재검토 ${tutorialDuration("decisions")}초 가이드`}</VideoHelpButton>}
    {custom && practice?.mode !== "detail" && !ex && <p>{en ? "This quick view shows totals or a ratio of sums. Choose additive counts or amounts with matching units and periods, not pre-calculated averages, CPA, LTV or retention rates. The full tool handles the model and its assumptions." : "이 빠른 뷰는 합계 또는 합계의 비율을 보여 줍니다. 같은 단위·기간의 합산 가능한 건수·금액을 선택하세요. 이미 계산된 평균·CPA·LTV·리텐션율은 합산하지 마세요. 모형과 적용 조건은 상세 도구에서 확인합니다."}</p>}
    <div className="blog-practice__actions">
      {practice && <form id={blogExampleFormId(slug)} className="blog-sample-form" onSubmit={event => {
        event.preventDefault();
        const button = event.nativeEvent.submitter;
        openDemo(button?.dataset.placement || "article_inline", practicePosition(button));
      }}>
        <BlogSampleButton slug={slug} locale={locale} placement="article_inline" disabled={inputDisabled} />
      </form>}
      <label className="btn blog-example__upload">{ex ? (en ? "Use my CSV" : "내 CSV로 분석하기") : (en ? "Choose CSV" : "CSV 선택")}<input type="file" accept=".csv,text/csv" disabled={inputDisabled} onChange={upload} /></label>
      {ex && template && <Link className="blog-example__demo" href={`${en ? "/en" : ""}/templates/${template.slug}`}>{en ? "See the CSV columns" : "필요한 CSV 열 보기"}</Link>}
    </div>
    {customSteps && <details className="blog-practice__instructions">
      <summary>{en ? "Follow this example step by step" : "이 예제 따라 하기"}</summary>
      <ol>{practice.steps.map(step => <li key={step}>{step}</li>)}</ol>
      <p className="blog-practice__limit">{practice.limit}</p>
      <a className="blog-practice__download" href={practice.href} download={practice.file}>{practice.download}</a>
    </details>}
    {projectPreparing && <p role="status">{en ? "Checking device storage…" : "기기 저장 상태를 확인하고 있습니다…"}</p>}
    {csv && <>
      {practice?.demoGroup ? <p className="blog-practice__file" role="status">{csv.fileName} · {csv.raw.length.toLocaleString(locale)}{en ? " rows" : "행"}</p> : <section data-information-section="" ><header data-information-heading="">{en ? "Check columns" : "열 확인"}</header>
        {custom ? ["category", "value", "denominator"].map((key, index) => <label key={key}>{(en ? ["Group / date", "Value column (counts or amounts)", "Denominator (optional)"] : ["그룹 / 날짜", "값 열 (건수·금액)", "분모 열 (선택)"])[index]}<select disabled={busy} value={selection[key]} onChange={event => { setSelection(value => ({ ...value, [key]: event.target.value })); setResult(null); }}><option value="">—</option>{csv.headers.map(header => <option key={header}>{header}</option>)}</select></label>) : csv.headers.map(header => <label key={header}>{header}<select disabled={busy} value={csv.mapping[header] || "__ignore__"} onChange={event => { setCsv(value => ({ ...value, mapping: { ...value.mapping, [header]: event.target.value } })); setResult(null); }}><option value="__ignore__">{en ? "Ignore" : "사용 안 함"}</option>{Object.entries(STANDARD_FIELDS).filter(([key]) => allowedFields.has(key)).map(([key, field]) => <option key={key} value={key}>{en ? key : field.label}</option>)}</select></label>)}
        {hasMoney && config.type === "adapter" && <label data-currency-scope="declare">{en ? "Source currency (no conversion)" : "원본 통화 (환산 없음)"}<select disabled={busy} value={csv.currency || ""} onChange={event => { const currency = event.target.value; setCsv(value => ({ ...value, currency })); if (currency) rememberSourceCurrency(currency); setResult(null); }}><option value="">—</option><option value="KRW">KRW</option><option value="USD">USD</option></select></label>}
      </section>}
      {practice?.mode !== "detail" && <button className="btn primary" disabled={busy} onClick={analyze}>{busy ? (en ? "Calculating…" : "계산 중…") : (en ? "Show result" : "결과 보기")}</button>}
    </>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="blog-inline-insight__result"><p className="blog-inline-insight__finding">{result.verdict.headline}</p>{result.status === "success" && <BlogInsightChart visual={result.visualizations[0]} locale={locale} />}{result.verdict.caveats.map((note, index) => <p key={index}>{note}</p>)}</div>}
    {needsReplace && <label><input type="checkbox" checked={replacementTarget === existing.raw} onChange={event => setReplacementTarget(event.target.checked ? existing.raw : null)} />{en ? "Replace the current dataset in the detailed tool with this CSV." : "상세 도구의 기존 데이터를 이 CSV로 교체합니다."}</label>}
    {csv && practice?.detailNote && <p>{practice.detailNote}</p>}
    {(csv || !practice) && <button className="btn" disabled={inputDisabled} onClick={() => openDetail()}>{en ? "Open detailed analysis" : "더 자세한 분석 보기"}</button>}
  </aside>;
}
