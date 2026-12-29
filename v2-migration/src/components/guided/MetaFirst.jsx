"use client";
import { useEffect, useMemo, useState, useRef } from "react";
import {ArticleCase} from "../atlas/Scout";
import {caseSelection,originTarget} from "../atlas/scoutModel";
import BlogPracticeLink from "@/components/blog/BlogPracticeLink";
import { restorePracticeButtons } from "@/lib/blogPracticeReturn";
import { ArrowRight, ArrowUpRight, ChevronRight, FileUp, FileSpreadsheet, Download, Play, Check } from "lucide-react";
import {exportSnapshot} from "../atlas/exportModel";
import {AD_ACCEPT,readAdFile,parseAdTable,googleSource} from "@/lib/adTable";
import { GoogleGuide,GoogleDemo } from "./GoogleGuide";
import { inspectMeta, objectiveName } from "@/lib/metaReport";
import { available, describeFile, firstRead, nextExport, pendingMeta, practice, practiceCsv } from "@/lib/metaFirst";
import { useLab, rate, jump, focusNotice } from "./labState";
import { money, number, percent } from "./context";
import s from "./Learning.module.css";
import c from "./MetaFirst.module.css";
import x from "./Investigation.module.css";
import { PracticeChart,PreviewMark } from "./VisualExplorer";
import Discovery, { Teaser } from "./Discovery";
import { useEntryView, useJourney, useReportEvent } from "./LibraryPlus";
import { missingOutcomeSpend, landingFollowUp } from "@/lib/weeklyReviewPlus";
import plusStyle from "./Plus.module.css";
import { DraftShelf } from "./PlanDraft";
import { Returning } from "./WeekCheck";
import { useRecords, useRecordWarning } from "./Journal";
import fresh from "./FirstRun.module.css";
import { MonitorEntry,useWatch } from "./MonitorEntry";
import { BlogSampleButton, useBlogCtaView } from "@/components/blog/BlogConversionEntry";
import { BLOG_INSIGHT_PLACEMENTS } from "@/lib/blogInsightRegistry";

const day = (d) => d?.slice(5).replace("-", "/");
const f = (n) => number(n, 2);
const between = (a, b) => a + " → " + b;
const metaUrl = "https://adsmanager.facebook.com/adsmanager/manage/campaigns";
const dataText = (t) =>
  t(
    {
      days: "같은 요일 비교",
      groups: "집행 대상별 비중",
      click: "노출 단가와 클릭률",
      landing: "클릭 대비 랜딩 조회",
      sales: "광고비 대비 매출",
      results: "성과 건수",
      purchase: "구매 분석",
    },
    {
      days: "Matched weekdays",
      groups: "Group shares",
      click: "CPM and CTR",
      landing: "Landing views per click",
      sales: "Return on spend",
      results: "Results",
      purchase: "Purchases",
    },
  );
export function Upload({ previous, children, style = s.primary, quick=false, reviewId }) {
  const { t, locale, state, path, show, plus } = useLab();
  const track = useJourney();
  const pick = useRef(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging,drag]=useState(false);
  function paste(event){
    const text=event.clipboardData?.getData("text/plain");
    if(!text||busy)return;
    event.preventDefault();
    try{
      const parsed=parseAdTable(text,locale);
      const p=pendingMeta(parsed,"",t);
      if(!parsed.google&&!inspectMeta(parsed,p,t)) {
        show({screen:"input",tab:"paste",pasted:text,pending:null,run:null,origin:path});
        return;
      }
      track("guided_file_selected","selected","paste");
      openReport(p,previous,{state,path,show,t,plus});
    }catch{
      show({screen:"input",tab:"paste",pasted:text,pending:null,run:null,origin:path});
    }
  }
  async function load(list) {
    if (!list?.length || busy) return;
    if (list.length !== 1) {
      setError(t("CSV 한 개씩 열어 주세요.", "Choose one CSV at a time."));
      return;
    }
    const file = list[0];
    track("guided_file_selected","selected","file");
    setBusy(true);
    setError("");
    try {
      const parsed = await readAdFile(file, locale);
      const pending = pendingMeta(parsed, file.name, t);
      if(!reviewId&&process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1")exportSnapshot(pending,t);
      if (reviewId) {
        const source = parsed.google ? googleSource(parsed,pending,t) : inspectMeta(parsed,pending,t);
        if (!source?.readRows?.length) throw Error(source?.reason || t("비교할 광고 데이터를 찾지 못했어요. 원본의 열 제목과 비용·성과 열을 확인하세요.","No comparable rows. Check the original headers, spend and outcome."));
        pending.requestedReview = reviewId;
      }
      if (previous && !parsed.google && !inspectMeta(parsed, pending, t))
        throw Error(
          t(
            "메타 또는 구글 광고 보고서인지 확인하세요. 기존 분석은 유지했어요.",
            "Choose a Meta or Google Ads CSV. Your previous results are intact.",
          ),
        );
      openReport(pending, previous, { state, path, show, t, plus });
    } catch (e) {
      track("guided_file_failed","invalid","file");
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className={quick?plusStyle.drop:c.upload}
      data-drag={dragging}
      onDragOver={(e) => {e.preventDefault();if(quick)drag(true);}}
      onDragLeave={()=>drag(false)}
      onDrop={(e) => {
        drag(false);
        e.preventDefault();
        load(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        type="file"
        ref={pick}
        accept={AD_ACCEPT}
        aria-label={t("광고 보고서 파일", "Ad report file")}
        onChange={(e) => {
          load(e.target.files);
          e.target.value = "";
        }}
      />
      <button className={style} disabled={busy} onClick={() => pick.current?.click()}>
        <FileUp size={18} />
        {busy ? t("읽는 중…", "Reading…") : children}
      </button>
      {quick&&<textarea rows={2} aria-label={t("광고 표 바로 붙여넣기","Paste an ad table")} onPaste={paste}
        placeholder={t("여기에 파일을 놓거나\n열 제목을 포함해 표를 붙여넣으세요","Drop a CSV here or paste rows with headers")} onChange={e=>{if(e.target.value)show({screen:"input",tab:"paste",pending:null,pasted:e.target.value,run:null});}}/>}
      {error && (
        <p className={s.error} role="alert" ref={focusNotice} tabIndex={-1}>
          {error}
        </p>
      )}
    </div>
  );
}
function openReport(pending, previous, { state, path, show, t, plus }, exampleButton, selection) {
  if (previous?.sampleUpload && !pending.sampleUpload) pending.fromExample = true;
  if (previous && !pending.parsed.google && !previous.parsed.google) {
    pending.before = describeFile(previous, t);
    if (plus && previous.sampleUpload===pending.sampleUpload && ["tools","why"].includes(previous.exploration?.page)) {
      const read = p => firstRead(inspectMeta(p.parsed,p,t));
      const focus = landingFollowUp(read(previous),read(pending),previous.exploration.id);
      if (focus) pending.exploration=focus;
    }
  }
  show({
    ...(process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1" ? (selection ? {atlas:selection} : originTarget(pending,path)) : {}),
    screen: "input",
    pending,
    tab: "file",
    intent: 0,
    origin: path === "/" ? state.origin : path,
    undo: previous ? { ...previous, before: null } : null,
    run: null,
  }, exampleButton);
}
function Demo({ stage = "basic", previous, children }) {
  const lab = useLab();
  const track = useJourney();
  const { t } = lab;
  const label =
    stage === "basic"
      ? t("기본 리포트로 실습", "Try a basic report")
      : stage === "daily"
        ? t("일별 예시로 이어보기", "Try daily rows")
        : t("랜딩·매출 예시로 이어보기", "Try landing views and revenue");
  return (
    <button className={s.outline} data-placement={"guided-" + stage} onClick={event => {
      track("guided_example_started",stage,"demo");
      openReport(practice(stage, t), previous, lab, event.currentTarget);
    }}>
      <Play size={15} />
      {children || label}
    </button>
  );
}
function GuideSteps({ item, t }) {
  const [copied, copy] = useState(false);
  const cols = item.columns.join(" · ");
  const parts = [
    [
      t("광고 탭에서 기간 선택", "Open Ads and set the dates"),
      t(
        "메타 광고 관리자에서 ‘캠페인’ 옆 ‘광고’를 열고 집계가 끝난 연속 14일을 선택하세요. 같은 계정과 필터를 유지하세요.",
        "Choose Ads in Ads Manager and 14 complete days. Keep the same account and filters.",
      ),
    ],
    [
      t("분석 데이터 → 시간 → 일", "Breakdown → Time → Day"),
      t(
        "‘인기’에 ‘일’이 보이면 바로 눌러도 돼요. 한 광고가 날짜별로 여러 줄에 나오는지 확인하세요. 연령이나 노출 위치 같은 다른 분류는 해제하세요.",
        "Day may also appear under Popular. Each ad should have a row per day. Remove other breakdowns.",
      ),
    ],
    [
      t("열: 성과 → 열 맞춤 설정", "Columns: Performance → Customize columns"),
      t(
        "‘성과 및 클릭’에서 시작해도 돼요. ‘열 검색’으로 아래 항목을 확인하세요. 결과당 비용 대신 건수를 고르고, 가능하면 광고 이름과 광고 ID도 포함하세요.",
        "You can start with Performance and clicks. Search for counts, not costs. Include Ad name and Ad ID if possible.",
      ),
    ],
    [
      t("내보내기 옆 화살표 → .csv로 내보내기", "Arrow next to Export → Export as .csv"),
      t(
        "‘내보내기 맞춤 설정’이 보이면 ‘요약 합계 포함’은 끄세요. 받은 CSV를 편집하지 않고 아래에서 바로 열면 돼요.",
        "If you see Customize export, turn off summary totals. Open the new file here without editing it.",
      ),
    ],
  ];
  return (
    <ol className={c.steps}>
      {parts.map(([title, desc], i) => (
        <li key={title}>
          <b>{title}</b>
          <p>{desc}</p>
          {i === 2 && (
            <div className={c.fields}>
              <span>{cols}</span>
              <button
                className={s.link}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(cols);
                    copy(true);
                  } catch {
                    copy("fail");
                  }
                }}
              >
                {copied === true ? <Check size={15} /> : null}
                {copied === true
                  ? t("복사했어요", "Copied")
                  : copied === "fail"
                    ? t("열 이름을 직접 선택해 복사하세요", "Select and copy names above")
                    : t("열 이름 복사", "Copy column names")}
              </button>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
export function ExportGuide({ r, view, previous, compact = false }) {
  const { t } = useLab();
  const options = nextExport(r, view, t);
  const [selected, setSelected] = useState("");
  const item = options.find((o) => o.id === selected) || options[0];
  const trial =
    previous?.practice === "basic" && !["landing", "sales"].includes(item.id)
      ? "daily"
      : ["basic", "daily"].includes(previous?.practice)
        ? "full"
        : null;
  const content = (
    <div className={c.guide} id={r ? "meta-guide" : undefined} tabIndex={r ? -1 : undefined}>
      {r && <h3>{t("메타에서 다음으로 확인할 것", "Your next question in Meta")}</h3>}
      {r && (
        <div role="group" aria-label={t("더 알아볼 질문", "Follow-up questions")} className={c.choices}>
          {options.map((o) => (
            <button key={o.id} aria-pressed={item.id === o.id} onClick={() => setSelected(o.id)}>
              {o.title}
            </button>
          ))}
        </div>
      )}
      <p>{item.reason}</p>
      <details open className={c.recipe} key={item.id}>
        <summary>{t("광고 관리자에서 받는 순서", "How to export from Ads Manager")}</summary>
        <a className={s.link} href={metaUrl} target="_blank" rel="noopener noreferrer">
          {t("메타 광고 관리자 열기", "Open Ads Manager")} <ArrowUpRight size={16} />
        </a>
        <GuideSteps item={item} t={t} />
      </details>
      <div className={s.controls}>
        {trial && <Demo stage={trial} previous={previous} />}
        <Upload previous={previous}>
          {r ? t("다시 받은 CSV 열기", "Open new CSV") : t("받은 CSV 열기", "Open downloaded CSV")}
        </Upload>
      </div>
      {r && (
        <small>
          {t(
            "새 파일만 다시 계산해요. 이전 표와 합치지 않아요.",
            "The new file replaces the current one. Totals are never stacked.",
          )}
        </small>
      )}
    </div>
  );
  return compact ? (
    <details className={c.firstHelp}>
      <summary>{t("메타 CSV 받는 법", "Get Meta CSV")}</summary>
      {content}
    </details>
  ) : (
    content
  );
}
function AssetPractice({slug, locale, t, children}) {
  const ref = useBlogCtaView(slug, locale, "article_entry", BLOG_INSIGHT_PLACEMENTS[slug].toolId);
  return <aside ref={ref} className={fresh.inline} aria-label={t("소재 피로 실습","Creative fatigue example")}>
    <div className={fresh.inlineIntro}>
      <strong>{t("클릭률이 떨어진 소재는 무엇일까요?", "Which creatives are losing clicks?")}</strong>
      <p>{t("일별 클릭률로 소재 피로 신호를 살펴봐요. UAC 학습 상태, 입찰, 전환 설정은 진단하지 않아요.",
        "Explore creative fatigue using daily click-through rates. This example cannot assess UAC learning, bidding or conversion settings.")}</p>
    </div>
    <div className={fresh.assetPractice}>
      <BlogSampleButton slug={slug} locale={locale} />
      <BlogPracticeLink>
        {t("본문에서 내 소재 CSV로 확인하기","Check my creative CSV in the article")}
      </BlogPracticeLink>
    </div>
    <div className={fresh.inlineLinks}>
      <small>{t("다른 광고 분석 예시","Other ad examples")}</small>
      {children}
    </div>
  </aside>;
}

export function MetaStart({ home }) {
  const lab=useLab();
  const { t, start, input, discovery,plus,article,desk,coach,action } = lab;
  const loadLabel=process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"&&action?t("메타·구글 CSV · Excel 열기","Open Meta or Google CSV · Excel"):action?t("메타·구글 CSV 열기","Open Meta or Google CSV"):t("메타 CSV 바로 열기","Open a Meta CSV");
  const track=useJourney();
  const stage=action?"reel":"daily";
  const mark=useMemo(()=>{
    if(!action||!home)return null;
    const p=practice("reel",t);
    return <PreviewMark pair={firstRead(inspectMeta(p.parsed,p,t)).pair}/>;
  },[home,action,t]);
  const metaDemo=<Demo stage={stage}>{action?t("메타 영상 예시","Meta video example"):t("14일 예시로 해보기","Try a 14-day report")}{mark}</Demo>;
  const googleDemo=action&&<GoogleDemo plot={home} onOpen={(text,button)=>{
    track("guided_example_started","google","demo");
    openReport(pendingMeta(parseAdTable(text,lab.locale),"google-ads-example.csv",t,"google"),null,lab,button);
  }}/>;
  const chart=(compact)=><PracticeChart compact={compact} lab={lab} open={(pending,button)=>{
    track("guided_example_started",pending.parsed.google?"google":"reel","demo");
    openReport(pending,null,lab,button);
  }}/>;
  const guides=<><ExportGuide compact/>{action&&<GoogleGuide compact/>}</>;
  const watch=useWatch();
  const hasRecordError=useRecordWarning();
  const reviews=useRecords().filter(record=>record.week&&!record.demo);
  const saved=reviews.find(record=>record.id===lab.state.reviewId)||reviews[0];
  const entry = useEntryView(home);
  useEffect(() => {
    if (home || !article?.slug || !entry.current) return;
    // The article's native sample form restores its own entry and inline buttons.
    const buttons = entry.current.querySelectorAll('button[data-placement^="guided-"]');
    return restorePracticeButtons(article.slug, lab.locale, buttons);
  }, [article?.slug, lab.locale, home, entry]);
  const example = useMemo(() => {
    const d = practice("basic", t);
    return firstRead(inspectMeta(d.parsed, d, t));
  }, [t]);
  const Title = home ? "h1" : "h2";
  const target = example.groups[0];
  if(plus) {
    const topic=article?.slug||"";
    const heading=/creative|hook/.test(topic)?t("클릭이 줄어든 광고, 하루만 그런 걸까요?","Did this ad lose clicks for just one day?"):
      /budget/.test(topic)?t("예산을 옮긴 뒤 건당 비용이 올랐나요?","Did shifting your budget raise unit cost?"):
      action?t("어떤 광고를 왜 바꿔야 할까요?","Which ad should I change, and why?"):coach?t("광고비를 바꾸기 전에 어디부터 볼까요?","What should I check before changing my budget?"):
      home?t("이번 주, 어떤 광고부터 볼까요?","Which ad needs a closer look?"):t("구매가 줄었다면 어떤 광고부터 봐야 할까요?","Where did your orders go?");
    const returning=<><DraftShelf/>{hasRecordError&&<p className={s.error} role="alert">{t("읽을 수 없는 저장 기록이 있어요. 원본 기록은 유지했어요. 새 CSV로 분석할 수 있어요.","Unreadable saved data was preserved. You can still analyze a CSV.")}</p>}{coach&&saved&&<Returning records={reviews} record={saved}><Upload key={saved.id} reviewId={saved.id}>{t("지난 질문에 새 CSV 넣기","Check my next CSV")}</Upload></Returning>}</>;
    const examples=<details><summary>{t("다른 분석 예시","More examples")}</summary><div className={s.controls}>{action&&<Demo stage="daily">{t("14일 예시로 해보기","Try a 14-day report")}</Demo>}<Demo/><button className={s.link} onClick={()=>start("demo")}>{t("예시 따라 하기","Try the case")}</button></div></details>;
    const practiceLinks=<div className={fresh.practice}>
      {metaDemo}
      {googleDemo}
      {!watch && <MonitorEntry home compact/>}
    </div>;
    if(coach&&!home && topic==="google-uac-optimization") return <div ref={entry}>
      {returning}
      <AssetPractice slug={topic} locale={lab.locale} t={t}>
        {practiceLinks}
        <details>
          <summary>{t("메타·구글 광고 리포트 열기","Open a Meta or Google Ads report")}</summary>
          <Upload quick>{loadLabel}</Upload>
          {guides}
          {examples}
        </details>
      </AssetPractice>
    </div>;
    if(coach&&!home&&process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1")return <div ref={entry}>{returning}
      <ArticleCase lab={lab} topic={topic} guides={guides} links={<>{practiceLinks}{examples}</>}
        upload={<Upload quick>{loadLabel}</Upload>} open={(p,row,node)=>{
          track("guided_example_started",p.parsed.google?"google":"reel","demo");
          openReport(p,null,lab,node,caseSelection(p,row,t));
        }}/>
    </div>;
    if(coach&&!home) return <div ref={entry}>
      {returning}
      <aside data-post-chart="" className={fresh.inline} aria-label={t("이 글을 내 광고에 적용하기","Apply this article")}>
        <div className={fresh.inlineIntro}>
          <strong>{topic==="ad-performance-diagnosis"?t("내 광고에선 어디서부터 단가가 올랐을까?","Where did my costs rise?"):heading}</strong>
          {action ? chart(true) : <p>{t("메타 CSV 한 장으로 광고별 차이를 보세요.","Compare ads from one Meta CSV.")}</p>}
        </div>
        <Upload quick>{loadLabel}</Upload>
        <div className={fresh.inlineLinks}>
          {process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"?<>
            {practiceLinks}
            <details><summary>{t("추가 예시·CSV 받는 법","More samples & export help")}</summary>{guides}{examples}</details>
          </>:<>
            <small>{t("로그인 없이 이 브라우저에서만 분석해요.","No sign-in. Your file stays in this browser.")}</small>
            {practiceLinks}{guides}{examples}
          </>}
        </div>
      </aside>
    </div>;
    return <>
     {coach&&watch&&<MonitorEntry home/>}
     {returning}
     <div className={plusStyle.opening} ref={entry}>
      <div>
        <span className={plusStyle.topic}>{home?t("주간 광고 분석","Weekly ad review"):t("이 글을 내 광고에 적용하기","Apply this article")}</span>
        <Title>{heading}</Title>
        <p>{action?t("메타·구글 CSV에서 달라진 광고를 찾고, 그래프를 눌러 날짜별로 확인하세요.","Use one Meta or Google Ads CSV to find rising costs and what to check first."):coach?t("메타 광고 관리자에서 받은 CSV 한 장을 열어보세요. 기간 합계로는 광고별 차이를, 일별 자료로는 언제부터 달라졌는지 살펴볼 수 있어요.","Open one Ads Manager CSV. Compare ads with period totals or track changes with daily data."):t("메타 광고 관리자에서 받은 CSV를 그대로 열어보세요. 계정 평균에 가려진 광고를 찾고, 어디서 차이가 났는지 짚어드려요.","Open your Ads Manager CSV to spot changes the account average hides. See where the gap starts.")}</p>
        {desk?<><Upload quick>{loadLabel}</Upload>
        {!coach&&<div className={plusStyle.try}><Demo stage="daily">{t("14일 예시로 해보기","Try a 14-day report")}</Demo><MonitorEntry home/></div>}</>:<div className={s.controls}><Upload>{t("메타 CSV 바로 열기","Open a Meta CSV")}</Upload>
        <Demo stage="daily">{t("14일 예시로 해보기","Try a 14-day report")}</Demo></div>}
        <small>{t("로그인 없이 무료 · 원본은 이 브라우저에서만 읽어요.","Free without sign-in. Your file stays in this browser.")}</small>
        {coach&&practiceLinks}
        {coach&&<div className={plusStyle.exportLinks}>{guides}</div>}
      </div>
      {action ? chart(false) : <Teaser stage={stage}/>}
     </div>
     {!coach&&<ExportGuide compact/>}
     <div className={plusStyle.minor}>
       <button className={s.link} onClick={()=>input("file")}>{t("다른 CSV와 표 붙여넣기","Other files and pasted tables")} <ChevronRight size={16}/></button>
       {examples}
     </div>
    </>;
  }
  if(discovery)return <>
    <div className={x.opening}>
      <div className={x.pitch}>
        <span className={s.topic}>{t("메타 광고 분석","Meta ad analysis")}</span>
        <Title>{t("평균에 가려진 광고를 찾아보세요.","What’s hiding behind your average?")}</Title>
        <p>{t("광고 관리자에서 받은 CSV 하나를 열어보세요. 어느 광고부터 봐야 할지 짚고, 노출부터 성과까지 차이가 벌어진 곳을 함께 찾아요.","Open a single Ads Manager CSV to find the ad worth checking and trace the gap from impressions to outcomes.")}</p>
        <div className={s.controls}>
          <Upload>{t("메타 CSV 바로 열기","Open a Meta CSV")}</Upload>
          <Demo stage="daily">{t("14일 예시로 해보기","Try a 14-day report")}</Demo>
        </div>
        <small>{t("캠페인 합계도 가능해요. 파일은 이 브라우저에서만 읽어요.","Campaign totals work too. Your file stays in this browser.")}</small>
      </div>
      <Teaser/>
    </div>
    <ExportGuide compact/>
    <div className={s.controls}>
      <button className={s.link} onClick={()=>input("file")}>{t("다른 CSV와 표 붙여넣기","Other files and pasted tables")} <ChevronRight size={16}/></button>
      <Demo/>
      <button className={s.link} onClick={()=>start("demo")}>{t("예시 따라 하기","Try the case")}</button>
    </div>
  </>;
  return (
    <>
      <div className={x.opening}>
        <div className={x.pitch}>
          <span className={s.topic}>{t("메타 광고 분석", "Meta ad analysis")}</span>
          <Title>
            {t(
              "광고비를 가장 많이 쓴 곳에서 성과도 그만큼 나왔을까요?",
              "Did your biggest spend bring its share of results?",
            )}
          </Title>
          <p>
            {t(
              "광고 관리자에서 받은 CSV 한 개를 열어보세요. 캠페인 합계만 있어도 어디부터 살펴볼지 짚어드려요.",
              "Open one CSV from Ads Manager. Even campaign totals can show where to look first.",
            )}
          </p>
          <div className={s.controls}>
            <Upload>{t("메타 CSV 바로 열기", "Open a Meta CSV")}</Upload>
            <Demo />
          </div>
          <small>{t("파일은 이 브라우저에서만 읽어요.", "Your data stays in this browser.")}</small>
        </div>
        <div className={x.sample}>
          <div className={x.topline}>
            <span>{t("가상 쇼핑몰 · 기본 리포트", "Example store · Basic report")}</span>
            <FileSpreadsheet size={20} />
          </div>
          <h3 className={c.demoTitle}>{target.name}</h3>
          <ShareBars group={target} title={example.source.label} dark />
          <div className={x.exampleLink}>
            <span>{t("다른 실습 · 예산 배분", "Budget mix practice")}</span>
            <button onClick={() => start("demo")}>
              {t("예시 따라 하기", "Try the case")} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <ExportGuide compact />
      <button className={s.link} onClick={() => input("file")}>
        {t("내 데이터로 분석하기", "Use my data")} · {t("다른 CSV와 표 붙여넣기", "Other files and pasted tables")}{" "}
        <ChevronRight size={16} />
      </button>
    </>
  );
}
function ShareBars({ group, title, dark }) {
  const { t } = useLab();
  return (
    <div className={c.bars} data-dark={!!dark}>
      {[
        [t("지출 비중", "Spend share"), group.spend],
        [title + t(" 비중", " share"), group.result],
      ].map(([label, v], i) => (
        <div key={label}>
          <span>{label}</span>
          <div className={c.track}>
            <i data-kind={i} style={{ width: (v ?? 0) * 100 + "%" }} />
          </div>
          <b>{rate(v)}</b>
        </div>
      ))}
    </div>
  );
}
function Benchmark({ g, r, fmt }) {
  const { t } = useLab();
  if (g.rest.cost == null || !g.rest.cost) return null;
  const metrics = [
    ["cpa", t("건당 비용", "Unit cost"), fmt],
    ["cpm", t("노출 1천 회 비용", "CPM"), fmt],
    ["perMille", t("노출 1천 회당 성과", "Results per 1,000 impressions"), f],
    ["ctr", t("클릭률", "CTR"), rate],
    ...(!r.isLink ? [["perClick", t("클릭 대비 성과", "Results per click"), rate]] : []),
  ].filter(([key]) => g.metrics[key] != null && g.rest[key] != null);
  if (!metrics.length) return null;
  return (
    <>
      <table className={c.metrics}>
        <thead>
          <tr>
            <th scope="col">{t("같은 목표", "Same goal")}</th>
            <th scope="col">{t("선택한 대상", "Selected")}</th>
            <th scope="col">{t("나머지 전체", "All others")}</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([key, label, display]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>{display(g.metrics[key])}</td>
              <td>{display(g.rest[key])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {g.metrics.cpa > g.rest.cpa && g.rest.cpa > 0 && (
        <p>
          {g.metrics.cpm != null && g.rest.cpm != null && g.metrics.cpm > g.rest.cpm
            ? t(
                "같은 횟수만큼 노출하는 데 돈이 더 들었어요. 노출 위치와 타깃이 같은지 먼저 확인하세요.",
                "Impressions were more expensive. Check placement and audience mix.",
              )
            : g.metrics.perMille != null && g.rest.perMille != null && g.metrics.perMille < g.rest.perMille
              ? t(
                  "같은 노출 수에서 성과가 더 적었어요. 클릭률이 낮은지, 클릭 이후에 차이가 나는지 확인하세요.",
                  "Fewer outcomes per impression. Check engagement and post-click performance.",
                )
              : null}
        </p>
      )}
    </>
  );
}
function Groups({ v, fmt }) {
  const { t } = useLab();
  const [picked, pick] = useState("");
  const { groups, source: r } = v;
  const g = groups.find((row) => row.id === picked) || groups[0];
  const [more, expand] = useState(false);
  if (groups.length < 2) return null;
  const meaningful = g.gap != null;
  return (
    <section className={c.part}>
      <h3>
        {r.groupBy === "creative"
          ? t("광고별로 비교하기", "Compare ads")
          : t("캠페인별로 비교하기", "Compare campaigns")}
      </h3>
      <div className={c.which}>
        <label>
          {t("보고 싶은 대상", "Inspect")}
          <select value={g.id} onChange={(e) => pick(e.target.value)}>
            {groups.map((row) => (
              <option value={row.id} key={row.id}>
                {[row.parent, row.name, row.code].filter(Boolean).join(" / ")}
              </option>
            ))}
          </select>
        </label>
        <small>{t("총 " + groups.length + "개", "Of " + groups.length)}</small>
      </div>
      {meaningful && <ShareBars group={g} title={r.label} />}
      <p>
        {t("광고비 ", "Spend ")}
        {fmt(g.metrics.cost)}
        {g.metrics.result != null && (
          <>
            {" "}
            · {r.label} {number(g.metrics.result)} · {t("건당 ", "Unit cost ")}
            {fmt(g.metrics.cpa)}
          </>
        )}
        {g.metrics.ctr != null && (
          <>
            {" "}
            · {t("클릭률 ", "CTR ")}
            {rate(g.metrics.ctr)}
          </>
        )}
      </p>
      {!v.pair && <Benchmark g={g} r={r} fmt={fmt} />}
      {g.pair && (
        <p>
          {t("이 대상의 건당 비용", "This group's unit cost")}　{between(fmt(g.pair.a.cpa), fmt(g.pair.b.cpa))}　
          {percent(g.pair.delta)}
        </p>
      )}
      <small>
        {meaningful
          ? t(
              "지출 비중에서 성과 비중을 뺀 값이 큰 순서예요. 차이가 커도 고객층과 집행 시기가 다를 수 있어요.",
              "Sorted by spend share minus result share. Audience and delivery dates may differ.",
            )
          : t(
              "지출이 큰 순서예요. 성과가 불분명해 비중 비교는 보류했어요.",
              "Ordered by spend. Outcome shares unavailable.",
            )}{" "}
        {t("ID가 없으면 같은 이름을 묶어요.", "Without IDs identical names are grouped.")}
      </small>
      <details onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>{t("대상별 수치 보기", "View breakdown")}</summary>
        {more && (
          <div className={s.tableWrap}>
            <table className={s.compare}>
              <thead>
                <tr>
                  {[
                    t("대상", "Group"),
                    t("지출", "Spend"),
                    r.label || t("성과", "Results"),
                    t("건당 비용", "Unit cost"),
                    "CTR",
                  ].map((n, i) => (
                    <th key={i} scope="col">
                      {n}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.slice(0, 100).map((row) => (
                  <tr key={row.id}>
                    <th scope="row">
                      {row.name} {row.code}
                    </th>
                    <td>{fmt(row.metrics.cost)}</td>
                    <td>{number(row.metrics.result)}</td>
                    <td>{fmt(row.metrics.cpa)}</td>
                    <td>{rate(row.metrics.ctr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {groups.length > 100 && (
              <small>
                {t(
                  "첫 100개입니다. 위 목록에서 모든 대상을 선택할 수 있어요.",
                  "First 100 shown. All groups are available in the selector.",
                )}
              </small>
            )}
          </div>
        )}
      </details>
    </section>
  );
}
function Weekdays({ v, fmt }) {
  const { t } = useLab();
  const [date, select] = useState(null);
  if (!v.days.length) return null;
  const max = Math.max(0, ...v.days.flatMap((d) => [d.a.cpa || 0, d.b.cpa || 0]));
  const picked =
    v.days.find((d) => d.date === date) ||
    v.days.reduce((a, b) => (Math.abs(a.delta ?? 0) >= Math.abs(b.delta ?? 0) ? a : b));
  return (
    <section className={c.part}>
      <h3>{t("하루만 튄 걸까요?", "Was this a one-day swing?")}</h3>
      <p>
        {v.comparable.length
          ? t(
              "같은 요일 " + v.comparable.length + "쌍 중 " + v.costly.length + "일은 건당 비용이 올랐어요.",
              v.costly.length + " of " + v.comparable.length + " comparable weekdays cost more.",
            )
          : t("비교할 수 있는 요일이 없어요.", "No comparable weekdays.")}{" "}
        {v.comparable.length < 7 &&
          t("단가나 증감률을 계산할 수 없는 날은 제외했어요.", "Undefined changes are excluded.")}
      </p>
      <div className={c.legend}>
        <i />
        {t("직전 7일", "Previous 7 days")} <i />
        {t("최근 7일", "Latest 7 days")}
      </div>
      <div className={c.week}>
        {v.days.map((d) => (
          <button
            key={d.date}
            aria-pressed={picked === d}
            aria-label={day(d.date) + " " + t("건당 비용", "Unit cost") + " " + between(fmt(d.a.cpa), fmt(d.b.cpa))}
            onClick={() => select(d.date)}
          >
            <span>
              {[d.a, d.b].map((x, i) => (
                <i key={i} style={{ height: max && x.cpa != null ? (x.cpa / max) * 100 + "%" : "0%" }} />
              ))}
            </span>
            <small>{day(d.date)}</small>
          </button>
        ))}
      </div>
      <div aria-live="polite" className={c.selected}>
        <b>
          {day(picked.before)} → {day(picked.date)}
        </b>
        　{between(fmt(picked.a.cpa), fmt(picked.b.cpa))}　{percent(picked.delta)}
        <br />
        {t("성과 ", "Results ")}
        {between(number(picked.a.result), number(picked.b.result))} · {t("광고비 ", "Spend ")}
        {between(fmt(picked.a.cost), fmt(picked.b.cost))}
      </div>
    </section>
  );
}
function Metrics({ v, fmt }) {
  const { t } = useLab();
  const { pair, total, source: r } = v;
  const cols = [
    ["cost", t("지출 금액", "Spend"), fmt],
    ["result", r.label, number],
    ["cpa", t("건당 비용", "Unit cost"), fmt],
    ["impressions", t("노출", "Impressions"), number],
    ["cpm", t("노출 1천 회 비용", "CPM"), fmt],
    ["reach", t("도달", "Reach"), number],
    ["frequency", t("1인당 평균 노출", "Average frequency"), f],
    ...(!r.isLink ? [["clicks", v.link ? t("링크 클릭", "Link clicks") : t("클릭", "Clicks"), number]] : []),
    ["ctr", t("클릭률", "CTR"), rate],
    ...(!r.isLink
      ? [
          ["cpc", t("클릭당 비용", "CPC"), fmt],
          ["perClick", t("클릭 대비 성과", "Results per click"), rate],
        ]
      : []),
    ["landing", t("랜딩 페이지 조회", "Landing page views"), number],
    ...(v.link ? [["arrival", t("클릭 대비 랜딩 조회", "Views per click"), rate]] : []),
    ...(r.label !== t("구매", "Purchases")
      ? [
          ["purchases", t("구매", "Purchases"), number],
          ["purchaseCost", t("구매당 비용", "Cost per purchase"), fmt],
        ]
      : []),
    ["revenue", t("구매 전환값", "Purchase value"), fmt],
    ["average", t("구매 한 건당 금액", "Value per purchase"), fmt],
    ["roas", t("광고비 대비 매출", "ROAS"), rate],
  ].filter(([k]) => (pair ? pair.a[k] != null || pair.b[k] != null : total[k] != null));
  const a = pair?.a,
    b = pair?.b;
  return (
    <section className={c.part}>
      <h3>
        {pair ? t("두 주 사이에 달라진 지표", "Changes between weeks") : t("이 기간의 성과", "Period performance")}
      </h3>
      <table className={c.metrics}>
        <thead>
          <tr>
            <th scope="col">{t("지표", "Metric")}</th>
            {pair && (
              <th scope="col">
                {day(v.periods.previous.start)} – {day(v.periods.previous.end)}
              </th>
            )}
            <th scope="col">
              {pair
                ? day(v.periods.current.start) + " – " + day(v.periods.current.end)
                : t("파일 전체", "Whole period")}
            </th>
          </tr>
        </thead>
        <tbody>
          {cols.map(([k, name, display]) => (
            <tr key={k}>
              <th scope="row">{name}</th>
              {pair && <td>{display(a[k])}</td>}
              <td>{display(pair ? b[k] : total[k])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {v.link && total.arrival != null && (
        <p>
          {t("링크 클릭 100회당 랜딩 페이지 조회는 ", "Landing views per 100 clicks ")}
          {pair
            ? between(f(a.arrival == null ? null : a.arrival * 100), f(b.arrival == null ? null : b.arrival * 100))
            : f(total.arrival * 100)}
          {t(
            "회예요. 차이가 크면 모바일에서 광고 링크가 잘 열리는지, 조회 이벤트가 기록되는지 확인하세요.",
            " · Check mobile page loads and event tracking.",
          )}
        </p>
      )}
      {total.roas != null && (
        <p>
          {t(
            "광고비 대비 매출(ROAS)은 구매 전환값을 지출로 나눈 값이에요. 원가나 마진은 포함하지 않아요.",
            "ROAS divides purchase value by spend. It does not account for margin.",
          )}
        </p>
      )}
      {total.clicks != null && (
        <small>
          {t(
            "클릭과 전환은 집계 시점과 기여 기준이 달라요. 비율은 같은 사람을 추적한 전환율로 볼 수 없어요.",
            "Clicks and conversions can have different windows. Ratios are not tracked individual journeys.",
          )}
        </small>
      )}
    </section>
  );
}
function Finding({ v, fmt }) {
  const { t } = useLab();
  const missing = missingOutcomeSpend(v);
  const { pair, total, groups, source: r } = v;
  const g = groups[0];
  const action = pair?.lead;
  const labels = t(
    { CTR: "클릭률", CPM: "노출 1천 회 비용", CPC: "클릭당 비용", CVR: "클릭 대비 성과" },
    { CTR: "CTR", CPM: "CPM", CPC: "CPC", CVR: "Results per click" },
  );
  const show = action && ["CTR", "CVR"].includes(action.id) ? rate : fmt;
  const gap = groups.length > 1 && g.gap > 0.00005;
  let title, detail;
  if (pair && pair.delta != null) {
    title = t(
      r.label +
        " 한 건당 비용이 " +
        (Math.abs(pair.delta) < 0.00001
          ? "같아요."
          : f(Math.abs(pair.delta)) + "% " + (pair.delta > 0 ? "올랐어요." : "내렸어요.")),
      "Cost per " + r.label + " · " + percent(pair.delta),
    );
    detail =
      between(fmt(pair.a.cpa), fmt(pair.b.cpa)) +
      " · " +
      t("성과 ", "Results ") +
      between(number(pair.a.result), number(pair.b.result));
  } else if (total.result == null) {
    title = t("성과 건수는 아직 확인할 수 없어요.", "Outcome totals are unavailable.");
    detail =
      t("확인된 지출은 ", "Reported spend ") +
      fmt(total.cost) +
      (total.ctr != null ? t(" · 클릭률 ", " · CTR ") + rate(total.ctr) : "");
  } else if (pair || !total.result) {
    title = t("건당 비용을 비교할 수 없어요.", "Unit cost cannot be compared.");
    detail = pair
      ? t("두 주의 성과 건수 ", "Results by week ") + between(number(pair.a.result), number(pair.b.result))
      : t("지출 ", "Spend ") +
        fmt(total.cost) +
        t(
          "에 기록된 성과가 0건이에요. 집계와 이벤트를 확인하세요.",
          " with zero results. Check reporting and tracking.",
        );
  } else if (gap) {
    title = t(
      "‘" + g.name + "’에 광고비의 " + rate(g.spend) + "를 쓰고 " + r.label + "의 " + rate(g.result) + "를 얻었어요.",
      g.name + " took " + f(g.gap * 100) + " pp more spend share than result share.",
    );
    detail = t(
      "전체 " +
        r.label +
        " " +
        number(total.result) +
        "건 중 " +
        number(g.metrics.result) +
        "건이 이곳에서 나왔어요. 두 비중의 차이는 " +
        f(g.gap * 100) +
        "%p예요. 집행 규모와 단가를 함께 보세요.",
      number(g.metrics.result) +
        " of " +
        number(total.result) +
        " results. Compare similar audiences before taking action.",
    );
  } else {
    title = t(
      r.label + " " + number(total.result) + "건, 건당 비용은 " + fmt(total.cpa) + "입니다.",
      number(total.result) + " " + r.label + " · " + fmt(total.cpa) + " each",
    );
    detail =
      total.frequency != null
        ? t(
            "도달한 사람 한 명당 평균 " +
              f(total.frequency) +
              "회 노출됐어요. 빈도만으로 광고 피로를 판단할 수 없어요.",
            "Average impressions per person: " + f(total.frequency) + ". Frequency alone does not establish fatigue.",
          )
        : t(
            "지출을 성과 건수로 나눠 계산했어요. 목표 단가나 이전 기록이 있어야 높고 낮음을 판단할 수 있어요.",
            "Spend divided by results. Compare with a target or prior period before judging.",
          );
  }
  return (
    <div className={c.finding}>
      <h2>{title}</h2>
      <p>{detail}</p>
      {missing && <div className={c.insight}>
        <strong>{t("성과가 비어 있는 "+number(missing.count)+"행에 쓴 광고비는 "+fmt(missing.cost)+"입니다.",fmt(missing.cost)+" spent on "+number(missing.count)+" rows with blank outcomes.")}</strong>
        <p>{t("건수가 확인된 행에서만 "+number(missing.known)+"건이 기록됐어요.","Rows with known counts report "+number(missing.known)+" outcomes.")}</p>
        {missing.ifZero != null && <p>{t(
          "빈 행을 빼면 건당 "+fmt(missing.without)+"이에요. 그 행의 성과가 실제로 모두 0건이라면 전체 단가는 "+fmt(missing.ifZero)+"이 됩니다. 집계가 끝났는지 먼저 확인하세요.",
          "Omitting those rows gives "+fmt(missing.without)+" per outcome. If all blanks mean zero, the total would be "+fmt(missing.ifZero)+". Verify reporting first."
        )}</p>}
      </div>}
      {pair && pair.a.roas != null && pair.b.roas != null && (
        <div className={c.insight}>
          <strong>
            {t("광고비 대비 매출 ", "Return on ad spend ")}
            {between(rate(pair.a.roas), rate(pair.b.roas))}
          </strong>
          {pair.a.average != null && pair.b.average != null && (
            <p>
              {t("구매 한 건당 금액은 ", "Value per purchase ")}
              {between(fmt(pair.a.average), fmt(pair.b.average))}
              {t("입니다.", "")}
            </p>
          )}
          {r.isPurchase && pair.delta * (pair.b.roas - pair.a.roas) > 0 && (
            <p>
              {pair.delta > 0
                ? t(
                    "구매를 한 건 얻는 비용은 올랐지만 광고비 대비 매출도 늘었어요. 매출이 목표라면 구매 단가만 보고 감액하기 전에 마진을 확인하세요.",
                    "Cost per order rose, yet ROAS improved. Check margin before cutting spend.",
                  )
                : t(
                    "구매 단가와 광고비 대비 매출이 함께 내려갔어요. 증액하기 전에 구매 금액과 마진도 확인하세요.",
                    "Both cost per order and ROAS fell. Check order values and margin before increasing spend.",
                  )}
            </p>
          )}
        </div>
      )}
      {action && (
        <p>
          <strong>
            {labels[action.id]}　{between(show(action.first), show(action.second))}
          </strong>
          <br />
          {t(
            "건당 비용 변화에서 이 지표가 차지한 부분이 가장 컸어요. ",
            "Largest absolute contribution to the unit-cost change. ",
          )}
          {
            {
              CTR: t("같은 노출 위치에서 광고별 클릭률을 비교해 보세요.", "Compare ads within the same placement."),
              CPM: t("노출 위치별로 지출이 옮겨갔는지 확인하세요.", "Check how delivery shifted across placements."),
              CPC: t(
                "노출 열을 더하면 클릭률과 노출 비용을 분리할 수 있어요.",
                "Include impressions to split CPM and CTR.",
              ),
              CVR: t(
                "전환 집계가 끝났는지, 클릭 후 페이지가 열리는지 확인하세요.",
                "Check reporting lag and page loads.",
              ),
            }[action.id]
          }
        </p>
      )}
      {v.zeroSpend > 0 && (
        <small>
          {t(
            "성과 0건으로 기록된 " + v.zeroRows + "행의 지출은 " + fmt(v.zeroSpend) + "입니다. 빈칸은 제외했어요.",
            fmt(v.zeroSpend) + " spent on rows with explicit zero outcomes.",
          )}
        </small>
      )}
    </div>
  );
}
export function SingleReadout({ r, pending, run, change, cancel, children }) {
  const { t, state, update, discovery, plus } = useLab();
  const v = useMemo(() => firstRead(r), [r]);
  const investigate=discovery && v?.total.result!=null && v.total.cost!=null;
  useReportEvent(pending.parsed,"guided_review_blocked",plus&&!investigate ?
    (r.goals.length>1&&!r.key?"objective":r.missingResult?"missing_count":"mapping"):null);
  const fmt = (n) => money(n, r.currency);
  const prior = pending.before;
  const added = prior ? available(r, v).filter((k) => !prior.available.includes(k)) : [];
  const names = dataText(t);
  const choices = [
    r.fields.result,
    r.fields.purchase,
    r.fields.lead,
    (v?.total.result == null || r.mapping.result === r.fields.clicks) && r.fields.clicks,
  ].filter(Boolean);
  const kind = pending.practice;
  const csv = kind ? practiceCsv(kind, t) : "";
  return (
    <section className={c.report} data-discovery={investigate?"yes":undefined} aria-label={t("메타 리포트 확인", "Meta report check")}>
      <div className={c.file}>
        <span>
          <FileSpreadsheet size={17} />{" "}
          {pending.sampleUpload ? t("실습 데이터", "Sample data") : pending.basename || t("붙여넣은 표", "Pasted table")} · {number(r.total)}
          {t("행", " rows")}
          {investigate && <span> · {v.periods?.previous.start||r.start} – {r.end} · {r.range?t("기간 합계","Total"):r.grain==="weekly"?t("주별","Weekly"):t("일별","Daily")} · {r.label}</span>}
        </span>
        <button className={s.link} onClick={cancel}>
          {t("다른 표 선택", "Choose another table")}
        </button>
      </div>
      {kind && !investigate && (
        <a
          className={s.link}
          download={"meta-" + kind + ".csv"}
          href={"data:text/csv;charset=utf-8,%EF%BB%BF" + encodeURIComponent(csv)}
        >
          <Download size={15} />
          {t("이 실습 CSV 받기", "Download practice CSV")}
        </a>
      )}
      {prior && (
        <div className={c.notice} role="status">
          {pending.fromExample?t("실습을 마치고 내 파일만 분석했어요.","Now reviewing your own file only."):added.length
            ? t("새로 볼 수 있어요 · ", "Now available · ") + added.map((k) => names[k]).join(", ")
            : t("새 파일만으로 다시 확인했어요.", "Rechecked the new file only.")}
          {!pending.fromExample && prior.start &&
            r.start &&
            (prior.start !== r.start ||
              prior.end !== r.end ||
              prior.currency !== r.currency ||
              prior.label !== r.label) && (
              <p>
                {t(
                  "기간·통화·성과 기준 중 달라진 항목이 있어 이전 파일과 직접 비교하지 않아요.",
                  "Date range, currency or outcome changed. No cross-file comparison.",
                )}
              </p>
            )}
          {state.undo && (
            <button
              className={s.link}
              onClick={() => {
                update({ pending: state.undo, undo: null });
                jump();
              }}
            >
              {t("이전 파일로 돌아가기", "Restore previous file")}
            </button>
          )}
        </div>
      )}
      {r.goals.length > 1 && (
        <>
          <h2>{t("어떤 성과를 비교할까요?", "Which outcome should we compare?")}</h2>
          <div className={s.options} role="group" aria-label={t("결과 지표", "Result indicator")}>
            {r.goals.map((code) => (
              <button key={code} aria-pressed={r.key === code} onClick={() => change({ objective: code })}>
                {objectiveName(code, t)}
                {r.goals.filter((k) => objectiveName(k, t) === objectiveName(code, t)).length > 1 ? " · " + code : ""}
              </button>
            ))}
          </div>
          <small>
            {r.key &&
              t("선택한 목표 " + r.selected + "행만 계산해요. ", "Only " + r.selected + " matching rows included. ")}
            {r.unknown > 0 &&
              t(
                r.unknown + "행은 결과 지표가 비어 있어요. 이 지출도 같은 목표라면 단가가 더 높을 수 있어요.",
                r.unknown + " unclassified rows excluded. Unit cost may be understated.",
              )}
          </small>
        </>
      )}
      {(choices.length > 1 || (choices.length === 1 && choices[0] !== r.mapping.result)) && (
        <>
          <p>{t("이 파일에서 성과 기준 바꾸기", "Switch outcome using existing columns")}</p>
          <div className={c.choices}>
            {choices.map((key) => (
              <button
                key={key}
                aria-pressed={r.mapping.result === key}
                onClick={() =>
                  change({
                    mapping: {
                      ...r.mapping,
                      result: key,
                      clicks: key === r.fields.clicks ? "" : r.fields.clicks || r.mapping.clicks,
                    },
                    objective: "",
                  })
                }
              >
                {key}
              </button>
            ))}
          </div>
        </>
      )}
      {v && !investigate && (
        <>
          <div className={c.scope}>
            {v.periods ? t("최근 두 주 ", "Last two weeks ") : ""}
            {v.periods?.previous.start || r.start} – {r.end}　·　
            {r.range ? t("기간 합계", "Range total") : r.grain === "weekly" ? t("주별", "Weekly") : t("일별", "Daily")}
            　·　{r.label}
          </div>
          {!investigate && <Finding v={v} fmt={fmt} />}
        </>
      )}
      {investigate && <Discovery view={v} pending={pending} change={change} run={run} replaceFile={<Upload previous={pending} style={pending.sampleUpload?s.primary:s.link}>{pending.sampleUpload?t("내 CSV로 같은 분석하기","Try with my CSV"):t("다음 리포트 열기","Open next report")}</Upload>}>
        <ExportGuide key={[pending.basename,r.key,r.mapping.result].join("/")} r={r} view={v} previous={pending}/>
      </Discovery>}
      {r.reason && !investigate && (
        <p role="status" className={r.range && v?.total.result != null ? c.hold : s.warning}>
          {r.reason}
        </p>
      )}
      {v && !investigate && (
        <div className={c.jump}>
          <button
            className={s.link}
            onClick={() => {
              const box = document.getElementById("meta-guide");
              box?.focus({ preventScroll: true });
              box?.scrollIntoView({ block: "start" });
            }}
          >
            {v.pair
              ? t("메타에서 더 받을 수 있는 지표", "Explore more Meta metrics")
              : t("메타에서 일별 리포트 받는 법", "How to get daily data")}{" "}
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {v && !investigate && (
        <>
          {r.ready && (
            <button className={s.primary} onClick={run}>
              {t("두 주의 변화 분석하기", "Compare the two weeks")}
              <ArrowRight size={16} />
            </button>
          )}
          {v.days.length > 0 && <Weekdays v={v} fmt={fmt} />}
          <Groups v={v} fmt={fmt} />
          <Metrics v={v} fmt={fmt} />
        </>
      )}
      {investigate && <details className={c.firstHelp}>
        <summary>{t("전체 지표와 대상별 수치 보기","All metrics and breakdowns")}</summary>
        {kind && <a className={s.link} download={"meta-"+kind+".csv"} href={"data:text/csv;charset=utf-8,%EF%BB%BF"+encodeURIComponent(csv)}><Download size={15}/>{t("이 실습 CSV 받기","Download practice CSV")}</a>}
        {v.days.length>0 && <Weekdays v={v} fmt={fmt}/>}
        <Groups v={v} fmt={fmt}/><Metrics v={v} fmt={fmt}/>
      </details>}
      {!investigate && (!r.goals.length || r.key || r.goals.length === 1) && (
        <ExportGuide key={[pending.basename, r.key, r.mapping.result].join("/")} r={r} view={v} previous={pending} />
      )}
      <details className={c.firstHelp}>
        <summary>{t("자동으로 연결한 열 확인·수정", "Review and edit column matches")}</summary>
        {children}
      </details>
    </section>
  );
}

export function GoogleReadout({r,pending,change,cancel}){
 const {t}=useLab();
 const view=useMemo(()=>firstRead(r),[r]);
 const levels=t({term:"검색어",keyword:"키워드",campaign:"캠페인",group:"광고그룹",ad:"광고"},{term:"Search terms",keyword:"Keywords",campaign:"Campaigns",group:"Ad groups",ad:"Ads"});
 const next=<Upload previous={pending} style={s.link}>{pending.sampleUpload?t("내 CSV로 같은 분석하기","Try with my CSV"):t("다음 리포트 열기","Open next report")}</Upload>;
 const guide=<GoogleGuide><Upload previous={pending}>{t("다시 받은 CSV 열기","Open new CSV")}</Upload></GoogleGuide>;
 return <section className={c.report} data-discovery="yes" aria-label={t("구글 리포트 확인","Google Ads report")}>
 <div className={c.file}><span><FileSpreadsheet size={16}/> {pending.sampleUpload?t("가상 실습","Example"):pending.basename||t("붙여넣은 표","Pasted table")} · Google Ads · {levels[r.level]} · {number(r.total)}{t("행"," rows")} · {r.start?r.start+" – "+r.end:t("기간 미표기","Dates missing")} · {r.label}
 {r.excluded>0&&t(" · 합계 "+r.excluded+"행 제외"," · "+r.excluded+" totals excluded")}</span>
 <button className={s.link} onClick={cancel}>{t("다른 표 선택","Choose another table")}</button></div>
 {view&&!r.currency&&<label>{t("통화 열이 없어요. 계정 통화를 선택하면 다음 주와 비교할 수 있어요.","Choose the account currency to enable follow-up.")}
 <select value={pending.currency} onChange={e=>change({currency:e.target.value})}><option value="">{t("통화 미확인","Unknown currency")}</option>{["KRW","USD","JPY","EUR","INR","GBP"].map(x=><option key={x}>{x}</option>)}</select></label>}
 {view?<Discovery view={view} change={change} pending={pending} replaceFile={next}>{guide}</Discovery>:<><p role="alert" className={s.warning}>{r.reason}</p>{guide}</>}
 </section>
}
