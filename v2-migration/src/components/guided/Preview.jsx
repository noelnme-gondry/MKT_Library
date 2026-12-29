"use client";
import Workspace from "../atlas/Workspace";
import { CountFilter } from "./VisualEvidence";

import { usePlanWarning } from "./DraftStatus";
import { useState, useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import QuestionBoard from "./QuestionBoard";
import { investigate } from "@/lib/investigation/analysis";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  ArrowRight,
  Search,
  BookOpen,
  ChartNoAxesCombined,
  PanelsTopLeft,
  Layers3,
  MoveLeft,
} from "lucide-react";
import ProjectContinuationGate from "@/components/ProjectContinuationGate";
import ConsentBanner from "@/components/ConsentBanner";
import Footer from "@/components/Footer";
import VideoTutorialHelp from "@/components/VideoTutorialHelp";
import { features, GuidedContext, modeFor, useGuided } from "./context";
import Lab, { ArticleEntry } from "./Lab";
import s from "./Guided.module.css";
import {CompanyLibrary} from "./LibraryPlus";
import { setShelfReturn } from "./useShelfVisit";
import SubscriptionPurchasePrompt from "@/components/SubscriptionPurchasePrompt";

function ReadingList() {
  const { t, href } = useGuided();
  const headings = [
    [
      ChartNoAxesCombined,
      t("광고 성과가 왜 떨어졌을까?", "Why did performance slip?"),
      t("비용과 전환 수로 시작", "Start with spend and outcomes"),
    ],
    [
      Layers3,
      t("어느 매체부터 살펴볼까?", "Which channel needs attention?"),
      t("매체별 표 붙여넣기", "Paste a channel breakdown"),
    ],
    [
      PanelsTopLeft,
      t("소재를 바꾼 뒤 달라졌을까?", "What changed after the creative swap?"),
      t("광고 리포트로 시점 비교", "Compare dates in a CSV"),
    ],
  ];
  return (
    <section className={s.reading}>
      <div className={s.row}>
        <h2>{t("지금 궁금한 것부터", "Explore by question")}</h2>
        <Link href={href("/blog")}>
          {t("블로그 전체", "All posts")} <ArrowRight size={16} />
        </Link>
      </div>
      <div className={s.features}>
        {headings.map(([Icon, title, caption], i) => (
          <Link key={title} href={href("/blog/" + features[i])}>
            <Icon size={24} />
            <strong>{title}</strong>
            <span>
              {caption} <ArrowUpRight size={16} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Directory({ posts, previous, remember }) {
  const { t, href, tools } = useGuided();
  const [resume] = useState(posts ? previous : null);
  const [query, setQuery] = useState(resume?.query || "");
  const [group, setGroup] = useState(resume?.group || "");
  const [topic, setTopic] = useState(resume?.topic || "");
  const search = useRef(null);
  const lastLink = useRef(null);
  const modes = {
    manual: t("성과 진단", "Diagnosis"),
    table: t("매체 비교", "Compare channels"),
    csv: "CSV",
    funnel: t("전환율", "Conversion"),
    store: t("설치율", "Install rate"),
  };
  const topics = useMemo(() => {
    const counts = new Map();
    for (const post of posts || []) {
      for (const tag of post.tags || []) counts.set(tag, 1 + (counts.get(tag) || 0));
    }
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [posts]);
  useLayoutEffect(() => {
    if (!resume) return;
    const frame = requestAnimationFrame(() => {
      const link = lastLink.current;
      if (!link) return;
      if (document.activeElement !== document.body && document.activeElement !== document.getElementById("main-content")
        && document.activeElement !== link) return;
      link.focus({ preventScroll: true });
      const rect = link.getBoundingClientRect();
      const top = Math.max(8, Math.min(resume.top, window.innerHeight - rect.height - 8));
      window.scrollBy({top: rect.top - top, behavior: "instant"});
    });
    return () => cancelAnimationFrame(frame);
  }, [resume]);
  const rank = (id) => (features.includes(id) ? features.indexOf(id) : features.length);
  const entries = posts
    ? posts
        .map((post) => ({
          name: post.h1,
          href: "/blog/" + post.slug,
          id: post.slug,
          tags: post.tags,
          label: modes[modeFor(post.slug)] || post.tags?.[0] || t("가이드", "Guide"),
          question: tools.find((x) => x.id === post.primaryTool)?.name,
        }))
        .sort((a, b) => rank(a.id) - rank(b.id))
    : tools;
  const matching = entries.filter(
    (e) =>
      (!topic || e.tags?.includes(topic)) &&
      [e.name, e.tags, e.label, e.question, e.dataNeed].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const visible = matching.filter(e=>!group||group===modeFor(e.id));
  return (
    <main id="main-content" className={s.page} tabIndex={-1}>
      <div className={s.directory}>
        <p className={s.overline}>
          {posts ? "PLAYBOOK" : "TOOLKIT"} / {entries.length}
        </p>
        <h1>
          {posts&&process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"?t("마케팅 분석 가이드","Marketing guides"):posts
            ? t("읽으면서 내 숫자로 확인하기", "Read and try it with your data")
            : t("어떤 분석이 필요한가요?", "Find your next analysis")}
        </h1>
        {posts&&process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"&&!query&&!group&&!topic&&<nav className="scReads">
          {[["ad-performance-diagnosis",t("단가가 올랐다면","When acquisition gets expensive")],["ad-creative-testing",t("소재를 바꿀 때","When to refresh an ad")],["budget-allocation-tool-guide",t("예산을 옮기기 전","Before shifting spend")]].map(([slug,text])=>
           <Link key={slug} href={href("/blog/"+slug)}>{text}<span aria-hidden="true">↗</span></Link>)}
        </nav>}
        <div className={s.findPosts}>
        <label className={s.search}>
          <Search size={20} />
          <input
            ref={search}
            aria-label={t("검색", "Search")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("소재, 예산, 리텐션 등으로 검색", "Try creative or budget")}
          />
        </label>
        {posts && <label className={s.topic}>
          {t("주제", "Topic")}
          <select value={topic} onChange={(event) => setTopic(event.target.value)}>
            <option value="">{t("전체 주제", "All topics")}</option>
            {topics.map(([tag, count]) => <option key={tag} value={tag}>{tag} ({count})</option>)}
          </select>
        </label>}
        </div>
        {posts && (
          <div className={s.options} role="group" aria-labelledby="blog-inputs">
            <span id="blog-inputs">{t("실습 입력 방식", "Practice input")}</span>
            {[["", t("전체", "All")], ...Object.entries(modes)].map(([id, l]) => (
              <CountFilter key={id} name={l} active={group===id} onClick={()=>setGroup(id)}
                count={matching.filter(e=>!id||id===modeFor(e.id)).length} total={matching.length}/>
            ))}
          </div>
        )}
        <p className={s.small} role="status" aria-atomic="true">
          {visible.length}
          {t("개", visible.length === 1 ? " result" : " results")}
          {!visible.length && t(" · 조건에 맞는 글이 없어요.", " · No matching entries.")}
        </p>
        {!visible.length && (
          <button className={s.recover} onClick={() => {
            if (group || topic) {
              setGroup("");
              setTopic("");
            } else setQuery("");
            search.current?.focus();
          }}>
            {group || topic ? t("필터만 해제", "Clear filters only") : t("검색어 지우기", "Clear search")}
          </button>
        )}
        {visible.map((e) => (
          <Link prefetch={false} key={e.id} className={s.item} data-atlas-post="" href={href(e.href)}
            ref={resume?.id === e.id ? lastLink : null}
            onClick={posts ? (event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              remember({query, group, topic, id: e.id, top: event.currentTarget.getBoundingClientRect().top});
            } : undefined}>
            <span>{e.label || e.name}</span>
            <div>
              <b>{posts ? e.name : e.question || e.name}</b>
              {(posts ? e.question : e.dataNeed) && <p>{posts ? e.question : e.dataNeed}</p>}
            </div>
            <ArrowUpRight size={20} />
          </Link>
        ))}
      </div>
    </main>
  );
}

function listenFragment(notify){
  window.addEventListener("hashchange",notify);
  window.addEventListener("popstate",notify);
  return ()=>{window.removeEventListener("hashchange",notify);window.removeEventListener("popstate",notify);};
}
export default function Preview({ children, locale, posts, tools }) {
  const pathname = usePathname() || "/";
  const path = pathname.replace(/^\/en(?=\/|$)/, "") || "/";
  const [guided, setGuided] = useState(true);
  const [single, setSingle] = useState(true);
  const [discovery, setDiscovery] = useState(true);
  const [action,setAction]=useState(true);
  const coach=true;
  const desk=true;
  const [state, setState] = useState({});
  useLayoutEffect(() => { setShelfReturn(null); }, [pathname]);
  // Only keep a blog return point in this layout, never in the URL, analytics or storage.
  const [blogReturn, rememberBlog] = useState(null);
  const unsaved = state.screen==="draft" ? state.resumeEdit?.dirtyPlan : !state.pending?.sampleUpload && state.pending?.exploration?.dirtyPlan;
  usePlanWarning(unsaved);
  const fragment=useSyncExternalStore(listenFragment,()=>window.location.hash,()=>"");
  const board=desk&&fragment==="#qna";
  useLayoutEffect(()=>{
    if(board)window.scrollTo(0,0);
    if(fragment==="#spend-check"&&path==="/"){
      const frame=requestAnimationFrame(()=>{
        if(window.location.hash!=="#spend-check")return;
        setState(old=>({...old,screen:"monitor",watchDemo:"first",watchBase:null}));
        window.history.replaceState(window.history.state,"",window.location.pathname+window.location.search);
        window.scrollTo(0,0);
      });
      return ()=>cancelAnimationFrame(frame);
    }
  },[board,fragment,path]);
  const update = (patch) => setState((old) => ({ ...old, ...patch }));
  const en = locale === "en";
  const t = useCallback((ko, english) => (en ? english : ko), [en]);
  const localePath = (en ? path : "/en" + (path === "/" ? "" : path)) + (board ? "#qna" : "");
  function switchLanguage(event) {
    if (!(state.pending || state.pasted || state.run || state.screen === "draft" || board)) return;
    const message = t(
      "언어를 바꾸면 열어둔 분석과 저장하지 않은 입력이 닫혀요. 이 화면을 유지하려면 취소하세요. 언어를 바꿀까요?",
      "Switching languages closes the open analysis and discards unsaved input. Cancel to keep this screen. Switch languages?",
    );
    if (!window.confirm(message)) event.preventDefault();
  }
  const result=useMemo(()=>investigate(state.run?.data,state.run?.extras,t),[state.run?.data,state.run?.extras,t]);
  const href = (url) => (en ? "/en" + (url === "/" ? "" : url) : url);
  const article = posts.find((p) => path === "/blog/" + p.slug);
  const full = guided && (path === "/" || path === "/blog" || path === "/start" || article);
  const mode = modeFor(article?.slug);
  const reading = Boolean(guided && article);
  useLayoutEffect(() => {
    if (!reading || document.body.classList.contains("light-mode")) return;
    document.body.classList.add("light-mode");
    return () => document.body.classList.remove("light-mode");
  }, [reading]);
  const value = {
    next: true,
    single,
    discovery,
    plus:single && discovery,
    desk:desk && single && discovery,
    coach:coach && single && discovery,
    action:action && single && discovery,
    board,
    result,
    path,
    t,
    href,
    locale,
    state,
    update,
    tools,
    entry: <ArticleEntry mode={mode} slug={article?.slug} />,
    article,
  };
  if(process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1"){
    const legacy=<main id="main-content" className={s.page} tabIndex={-1}>{board?<QuestionBoard/>:<Lab reading={<ReadingList/>}/>}</main>;
    return <GuidedContext.Provider value={value}>
      <Workspace localePath={localePath} switchLanguage={switchLanguage} legacy={legacy}>
       {board?<QuestionBoard/>:article?<div className={s.reader} data-mode={mode} data-case={article.slug==="ad-performance-diagnosis"?"yes":undefined}>{children}</div>
       :path==="/start"?<CompanyLibrary key={locale}/>:path==="/blog"?<Directory key={path} posts={posts} previous={blogReturn} remember={rememberBlog}/>
       :<>{children}<VideoTutorialHelp locale={locale}/><ConsentBanner locale={locale}/><Footer/></>}
      </Workspace>
      {full&&!article&&<><ProjectContinuationGate locale={locale}/><SubscriptionPurchasePrompt/></>}
    </GuidedContext.Provider>
  }
  const toggle = (
    <div className={s.toggle} role="group" aria-label={t("화면 비교", "Compare versions")}>
      {[false, true].map((v) => (
        <button
          key={String(v)}
          aria-pressed={guided && single && discovery && v === action}
          onClick={() => {
            setGuided(true);
            setSingle(true);
            setDiscovery(true);
            setAction(v);
            window.scrollTo(0, 0);
          }}
        >
          {v ? "TO-BE" : t("지금","Current")}
        </button>
      ))}
    </div>
  );
  return (
    <GuidedContext.Provider value={guided ? value : null}>
      {full ? (
        <header className={s.mast}>
          <div className={s.nav}>
            <Link className={s.brand} href={href("/")} onClick={() => update({ screen: "home" })}>
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <rect width="30" height="30" rx="8" fill="currentColor" />
                <path d="M6 21L13 14l4 4 7-9M16 9h8v8" stroke="#c8f79a" strokeWidth="2.7" fill="none" />
              </svg>
              Growth Opt Playbook
            </Link>
            <nav>
              {[
                ["/", state.run || state.pending ? t("내 분석", "My analysis") : t("분석 시작", "Analyze")],
                ["/blog", t("블로그", "Blog")],
                ["/start", t("전체 도구", "Tools")],
              ].map(([url, text]) => (
                <Link
                  key={url}
                  onClick={() => {
                    if (url === "/") update({ screen: state.run ? "analysis" : state.pending ? "input" : "home" });
                  }}
                  aria-current={!board && (path === url || (url === "/blog" && article)) ? "page" : undefined}
                  href={href(url)}
                >
                  {text}
                </Link>
              ))}
              {value.desk&&<a href="#qna" aria-current={board?"page":undefined}>Q&amp;A</a>}
            </nav>
            <Link className={s.lang} href={localePath} onNavigate={switchLanguage}
              hrefLang={en ? "ko" : "en"} aria-label={en ? "KO · 한국어" : "EN · English"}>
              {en ? "KO" : "EN"}
            </Link>
            {toggle}
          </div>
        </header>
      ) : (
        <div className={s.mini}>
          <Link href={href("/")} onClick={() => {
            setGuided(true);
            update(state.pending ? {screen:"input",tab:"file"} : {screen:state.run?"analysis":"home"});
          }}>
            <MoveLeft size={16} /> {t("내 분석", "My analysis")}
          </Link>
          <Link href={href("/blog")}>
            <BookOpen size={15} /> {t("블로그", "Blog")}
          </Link>
          {toggle}
        </div>
      )}
      {!full ? (
        <>
          {children}
          <VideoTutorialHelp locale={locale} />
          <ConsentBanner locale={locale} />
          <Footer />
        </>
      ) : board && path!=="/" ? (
        <main id="main-content" className={s.page} tabIndex={-1}><QuestionBoard/></main>
      ) : article ? (
        <div
          className={s.reader}
          data-mode={mode}
          data-case={article.slug === "ad-performance-diagnosis" ? "yes" : undefined}
        >
          {children}
        </div>
      ) : path==="/start"&&value.plus ? <CompanyLibrary key={locale}/> : path !== "/" ? (
        <Directory key={path} posts={path === "/blog" ? posts : null} previous={blogReturn} remember={rememberBlog} />
      ) : (
        <main id="main-content" className={s.page} tabIndex={-1}>
          <div hidden={board}><Lab reading={<ReadingList />} /></div>
          {board&&<QuestionBoard/>}
        </main>
      )}
      {full && !article && <ProjectContinuationGate locale={locale} />}
      {full && !article && <SubscriptionPurchasePrompt/>}
      {full && (
        <footer className={s.foot}>
          <span>Growth Opt Playbook</span>
          <button onClick={()=>{setSingle(true);setDiscovery(false);window.scrollTo(0,0)}}>{t("지표 목록 버전","Metrics version")}</button>
          <button onClick={()=>{setSingle(false);window.scrollTo(0,0)}}>{t("파일 연결 버전","Multi-file version")}</button>
          <button onClick={()=>{setGuided(false);window.scrollTo(0,0)}}>{t("운영 원본","Original site")}</button>
          <Link href={href("/weekly-review")}>{t("주간 리뷰", "Weekly review")}</Link>
          <Link href={href("/dashboard")}>{t("대시보드", "Dashboard")}</Link>
          <Link href={href("/privacy")}>{t("개인정보처리방침", "Privacy")}</Link>
        </footer>
      )}
    </GuidedContext.Provider>
  );
}
