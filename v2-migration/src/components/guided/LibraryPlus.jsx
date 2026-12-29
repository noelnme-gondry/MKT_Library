"use client";
import {Activity,Wallet,FlaskConical,Blend,Film,Users,ShoppingCart} from "lucide-react";
const visual=process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS==="1";
const goals={
 performance:[Activity,"성과","Performance"],budget:[Wallet,"예산","Budget"],proof:[FlaskConical,"실험","Tests"],
 overlap:[Blend,"중복","Overlap"],creative:[Film,"소재","Creative"],users:[Users,"리텐션","Retention"],commerce:[ShoppingCart,"매출","Sales"]
};
import { ReportLink } from "../atlas/ReportFlow";
import { JumpToGraph } from "../atlas/Explorer";
import { CountFilter } from "./VisualEvidence";
import { useState, useSyncExternalStore, useEffect, useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Bookmark, Check, ChevronRight } from "lucide-react";
import { useLab, useJourney } from "./labState";
import { useShelfVisit } from "./useShelfVisit";
import { TOOL_JOURNEY } from "@/lib/toolConnections";
import { MonitorEntry, matchesMonitor } from "./MonitorEntry";
import { useRecords } from "./Journal";
import s from "./Learning.module.css";
import d from "./Plus.module.css";

export { useJourney };

const key = "gop:playbook:pins:1";
function subscribe(fn) {
  window.addEventListener("storage", fn);
  window.addEventListener("playbook:pin", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("playbook:pin", fn);
  };
}
function read() {
  try {
    return localStorage.getItem(key) || "[]";
  } catch {
    return "[]";
  }
}
function usePins() {
  const value = useSyncExternalStore(subscribe, read, () => "[]");
  let pins = [];
  try {
    const ids = JSON.parse(value);
    if (Array.isArray(ids)) pins = ids.filter((id) => typeof id === "string");
  } catch {}
  const [error, setError] = useState(false);
  function toggle(id) {
    try {
      localStorage.setItem(key, JSON.stringify(pins.includes(id) ? pins.filter((x) => x !== id) : [id, ...pins]));
      window.dispatchEvent(new Event("playbook:pin"));
      setError(false);
      return true;
    } catch {
      setError(true);
      return false;
    }
  }
  return { pins, toggle, error };
}

// An in-memory file may be reopened through several routes or after preview changes.
// Count each milestone only once per input. The content and filename stay local.
const milestones = new WeakMap();
export function useReportEvent(parsed, name, phase, source) {
  const track = useJourney();
  useEffect(() => {
    if (!phase || !parsed) return;
    const sent = milestones.get(parsed) || new Set();
    if (sent.has(name)) return;
    sent.add(name);
    milestones.set(parsed, sent);
    track(name, phase, source);
  }, [name, phase, track, parsed, source]);
}

export function useEntryView(home) {
  const ref = useRef(null);
  const seen = useRef(null);
  const track = useJourney();
  const { path } = useLab();
  useEffect(() => {
    if (!ref.current || seen.current === path || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting && seen.current !== path) {
        seen.current = path;
        track("guided_entry_viewed", home ? "home" : "article", "entry");
        observer.disconnect();
      }
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [home, path, track]);
  return ref;
}

export function OnReturn() {
  const { t, screen, href, tools, state, coach } = useLab();
  const records = useRecords(),
    { pins } = usePins();
  const saved = tools.filter((x) => pins.includes(x.id));
  const previous=coach ? records.filter(x=>!x.week) : records;
  const last = previous.find((x) => !x.demo) || previous[0];
  if (!last && !saved.length && !state.pending) return null;
  return (
    <section className={d.recent}>
      {last && (
        <div>
          <b>
            {last.demo ? t("연습 기록", "Practice") : t("지난번에 확인한 대상", "Last reviewed")} · {last.scope}
          </b>
          <p>{last.note || last.action}</p>
          <button className={s.link} onClick={() => screen("journal")}>
            {t("지난번 결정과 이번 주 결과 비교하기", "Compare your last decision with new results")}
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {state.pending && (
        <button className={s.link} onClick={() => screen("input")}>
          {t("열어둔 분석 이어보기", "Resume current review")}
        </button>
      )}
      {saved.length > 0 && (
        <div className={d.links}>
          <b>{t("즐겨찾기", "Saved tools")}</b>
          {saved.map((x) => (
            <Link key={x.id} className={s.link} href={href(x.href)}>
              {x.name} <ArrowUpRight size={15} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function ToolEntry({ tool, onRemoved }) {
  const { t, href } = useLab();
  const { pins, toggle, error } = usePins();
  const track = useJourney();
  const pinned = pins.includes(tool.id);
  return (
    <div className={d.toolRow} data-index-tool={visual?"":undefined}>
      <details data-shelf-question={tool.id}>
        <summary>
          <span>{visual&&tool.question?tool.question:tool.name}</span>
          {!visual&&<strong>{tool.question || tool.dataNeed || tool.name}</strong>}
        </summary>
        <div className={d.require}>
          {visual&&tool.question&&<strong>{tool.name}</strong>}
          {tool.dataNeed && <p>{tool.dataNeed}</p>}
          {tool.source?.prep && <p>{tool.source.prep}</p>}
          {tool.needs?.length > 0 && <small>{tool.needs.join(" · ")}</small>}
          {tool.id === "5-33" && (
            <p>
              {t(
                "쇼핑몰이나 앱의 이벤트 내역에서 상품 보기, 장바구니, 구매를 시간순으로 받으세요. 같은 익명 사용자 ID로 이어지는 이벤트가 있어야 실제 이탈 단계를 구분할 수 있어요.",
                "Export product views, cart additions and purchases from your shop or app in time order. Use a stable anonymous user ID to trace actual drop-off.",
              )}
            </p>
          )}
          {tool.id === "5-18-mmm" && (
            <p>
              {t(
                "메타에 잡힌 구매는 전체 구매와 범위가 달라요. 주문 관리에서 주별 전체 구매 수를 받고, 매체별 지출을 같은 주로 맞춰 주세요. 기여도와 검증 결과는 무료로 확인할 수 있어요.",
                "Use total weekly orders from your store alongside spend from each platform. Meta-attributed orders are a different measure. Contribution and validation are free to inspect.",
              )}
            </p>
          )}
          <ReportLink id={tool.id} entry onOpen={() => track("guided_tool_opened", "library", undefined, tool.id)}>
          <Link
            href={href(tool.href)}
            data-shelf-entry={tool.id}
            className={s.link}
            onClick={() => track("guided_tool_opened", "library", undefined, tool.id)}
          >
            {t("도구에서 분석하기", "Open tool")}
            <ArrowUpRight size={16} />
          </Link></ReportLink>
        </div>
      </details>
      {visual&&<JumpToGraph {...{tool,href,t}}/>}
      <button
        onClick={() => {
          if (toggle(tool.id) && pinned) onRemoved?.();
        }}
        aria-label={tool.name + t(" 즐겨찾기", " bookmark")}
        aria-pressed={pinned}
      >
        <Bookmark size={18} fill={pinned ? "currentColor" : "none"} />
      </button>
      {error && <small role="alert">{t("브라우저 저장 설정을 확인하세요.", "Check browser storage settings.")}</small>}
    </div>
  );
}

export function ToolShelf({ related, focus }) {
  const { t, locale, tools, href, state, update, desk } = useLab();
  const { pins } = usePins();
  const { shelf, searchInput, query, setQuery, filter, setFilter } = useShelfVisit(locale, !related);
  const savedFilter = useRef(null);
  const accepts=(id,tool)=>!id || (id==="saved" ? pins.includes(tool.id) : TOOL_JOURNEY.find(x=>x.id===id)?.tools.includes(tool.id));
  const term = query.trim().toLowerCase();
  const matching = related ? [] : tools.filter(tool =>
    [tool.name, tool.question, tool.dataNeed, tool.source?.file, tool.keywords, ...(tool.needs || [])]
      .join(" ").toLowerCase().includes(term));
  const showMonitor = !related && desk && matchesMonitor(query, filter);
  const chosen = related
    ? (focus === "CTR"
        ? ["9-6", "5-4", "5-18-mmm"]
        : focus === "CVR"
          ? ["5-33", "5-4", "5-18-mmm"]
          : ["5-3", "5-23", "5-18-mmm"]
      )
        .map((id) => tools.find((x) => x.id === id))
        .filter(Boolean)
    : matching.filter(x=>accepts(filter,x));
  const count = chosen.length + (showMonitor ? 1 : 0);
  const empty = !related && !count;
  const noSaved = empty && filter === "saved" && !tools.some(tool => pins.includes(tool.id));
  const elsewhere = empty && filter && term
    ? matching.length + (desk && matchesMonitor(query, "") ? 1 : 0) : 0;
  const clearQueryOnly = filter && term && !elsewhere && !noSaved;
  const recoveryPending = useRef(false);
  const recover = (nextQuery, nextFilter) => {
    recoveryPending.current = true;
    setQuery(nextQuery);
    setFilter(nextFilter);
  };
  useLayoutEffect(() => {
    const input = searchInput.current;
    if (!input) return;
    const recovering = recoveryPending.current;
    recoveryPending.current = false;
    if (recovering) input.focus({ preventScroll: true });
    else if (!empty || !filter) return;
    // On small screens the last goal can leave the search field above the
    // viewport. Keep both visible without moving keyboard focus off the goal.
    const { top, bottom } = input.getBoundingClientRect();
    if (top < 16 || bottom > window.innerHeight) window.scrollBy({ top: top - 16, behavior: "instant" });
  }, [empty, filter, query, searchInput]);
  return (
    <section className={d.library} ref={shelf}>
      {related ? (
        <>
          <h3>{t("다른 데이터로 더 알아보기", "Go further with another source")}</h3>
          <small>
            {t(
              "질문을 열면 준비할 자료와 받는 곳을 볼 수 있어요. 이 파일은 그대로 열어둘게요.",
              "Open a question to see its source and requirements. Your current review stays open.",
            )}
          </small>
        </>
      ) : (
        <>
          <h1 tabIndex={-1}>{visual?t("무엇을 확인하고 싶나요?","What do you want to learn?"):t("어떤 결정을 앞두고 있나요?", "What decision are you making?")}</h1>
          {state.pending && (
            <Link href={href("/")} className={s.link} onClick={() => update({ screen: "input", tab: "file" })}>
              {t("열어둔 리포트로 돌아가기", "Back to your report")}
              <ChevronRight size={16} />
            </Link>
          )}
          <label className={d.search}>
            <Search size={20} />
            <input
              ref={searchInput}
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t("분석 검색", "Search analyses")}
              placeholder={t("질문, 분석 이름, 필요한 데이터 검색", "Find a question, tool or data source")}
            />
          </label>
          <div className={d.filters} role="group" aria-label={t("분석 목적", "Filter by goal")}>
            {[
              ["", t("전체", "All")],
              ["saved", t("즐겨찾기", "Saved")],
              ...TOOL_JOURNEY.filter((x) => tools.some((y) => x.tools.includes(y.id))).map((x) => [
                x.id,
                visual&&goals[x.id]?t(goals[x.id][1],goals[x.id][2]):x.title[locale],
              ]),
            ].map(([id, name]) => (
              <CountFilter key={id} data-shelf-filter={id} ref={id === "saved" ? savedFilter : null} active={filter===id} name={name}
                count={matching.filter(x=>accepts(id,x)).length+Number(desk&&matchesMonitor(query,id)||false)}
                total={matching.length+Number(desk&&matchesMonitor(query,"")||false)} onClick={()=>setFilter(id)}>
                {filter===id&&<Check size={14}/>}
              </CountFilter>
            ))}
          </div>
          <p role="status" aria-atomic="true">
            {count}{t("개 결과", count === 1 ? " result" : " results")}
            {noSaved && t(" · 저장한 분석이 없어요. 도구 옆 북마크를 눌러 추가하세요.",
              " · No saved tools yet. Use the bookmark next to a tool to save it.")}
            {elsewhere > 0 && t(" · 전체에서 " + elsewhere + "개를 찾았어요.",
              " · " + elsewhere + (elsewhere === 1 ? " matching result" : " matching results") + " across all tools.")}
            {empty && !noSaved && !elsewhere && t(" · 검색어와 일치하는 분석이 없어요.", " · No tools match your search.")}
            {count === 1 && showMonitor && t(" · 지출 이상 감지", " · Spend alert")}
            {showMonitor && chosen.length > 0 && t(
              " · 지출 점검 1개와 분석 도구 " + chosen.length + "개",
              " · 1 spend check and " + chosen.length + (chosen.length === 1 ? " tool" : " tools"),
            )}
            {!showMonitor && count > 0 && t(" · 질문을 열어 준비할 파일을 확인하세요.",
              " · Open a question for input requirements.")}
          </p>
        </>
      )}
      {showMonitor && (visual&&!term&&!filter?<details className="scAlerts"><summary>{t("단가가 사흘 연속 기준을 넘었을까?","Did cost per result exceed the threshold for three days?")}<span>Meta</span></summary><MonitorEntry shelf /></details>:<MonitorEntry shelf />)}
      {visual&&!related&&!filter&&!term?<div className="atlasIndex">
        {TOOL_JOURNEY.map(group=>{
          const Icon=goals[group.id]?.[0]||Activity;
          const list=group.tools.map(id=>chosen.find(tool=>tool.id===id)).filter(Boolean);
          if(!list.length)return null;
          return <section key={group.id}><h2><Icon size={21}/>{group.title[locale]}</h2>
            {list.map(tool=><ToolEntry key={tool.id} tool={tool}/>)}
          </section>
        })}
        {chosen.filter(tool=>!TOOL_JOURNEY.some(group=>group.tools.includes(tool.id))).map(tool=><ToolEntry key={tool.id} tool={tool}/>)}
      </div>:<>
      {chosen.map((tool) => (
        <ToolEntry key={tool.id} tool={tool}
          onRemoved={filter === "saved" ? () => savedFilter.current?.focus() : undefined} />
      ))}
      </>}
      {!count && (
        <div className={d.recovery}>
          {elsewhere > 0 && <button type="button" onClick={() => recover(query, "")}>
            {t("필터만 해제", "Clear filter")}
          </button>}
          {clearQueryOnly && <button type="button" onClick={() => recover("", filter)}>
            {t("검색어 지우기", "Clear search")}
          </button>}
          <button type="button" className={s.link} onClick={() => recover("", "")}>
            {t("모든 분석 보기", "Show all tools")}
          </button>
        </div>
      )}
      {related && (
        <Link href={href("/start")} className={s.link}>
          {t("분석 도구 전체 보기", "All analysis tools")}
          <ChevronRight size={16} />
        </Link>
      )}
    </section>
  );
}

export function CompanyLibrary() {
  return (
    <main id="main-content" className={s.lab} tabIndex={-1}>
      <ToolShelf />
    </main>
  );
}
