"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useGuided,modeFor } from "@/components/guided/context";
import { useAppStore } from "@/store/useDataStore";
import { blogConversionFor, blogExampleFormId } from "@/lib/blogConversion";
import { blogSelfCheckFor } from "@/lib/blogSelfCheck";
import { blogSelfCheckNext } from "@/lib/blogSelfCheckNext";
import { productEventKey, trackProductEvent, trackProductEventOnce } from "@/lib/analytics";
import { inlineCalculatorForBlog } from "@/lib/contentToolRegistry";
import {topicOf} from "@/components/atlas/topicRoutes";
import BlogPracticeLink from "./BlogPracticeLink";

export function useBlogCtaView(slug, locale, placement, toolId) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== "function") return undefined;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      trackProductEventOnce("blog_cta_viewed", productEventKey(slug, placement, locale), { content_slug: slug, content_type: "blog", tool_id: toolId, placement, locale });
      observer.disconnect();
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [slug, locale, placement, toolId]);
  return ref;
}

const JourneyContext = createContext(null);
export function BlogJourneyProvider({ children }) {
  const [busy, setBusy] = useState(false);
  const value = useMemo(() => [busy, setBusy], [busy]);
  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
}
export function useBlogJourneyBusy() {
  const local = useState(false);
  return useContext(JourneyContext) || local;
}
// Native form association keeps every entry on the same sample loader and guard.
export function BlogSampleButton({ slug, locale = "ko", placement = "article_entry", disabled = false }) {
  const [busy] = useBlogJourneyBusy();
  const preparing = useAppStore(s => s.projectSwitching || (s.decisionPersistenceEnabled && !s.projectsReady && !s.projectError));
  const copy = blogConversionFor(slug, locale);
  if (inlineCalculatorForBlog(slug)) return <BlogPracticeLink className="btn primary" onClick={() => trackProductEvent("blog_section_opened", { content_slug: slug, content_type: "blog", locale, placement, state: "calculator" })}>{copy.action}</BlogPracticeLink>;
  return <button type="submit" form={blogExampleFormId(slug)} className="btn primary" data-placement={placement} disabled={disabled || busy || preparing}>
    {busy ? (locale === "en" ? "Loading…" : "불러오는 중…") : copy?.action || (locale === "en" ? "Open example results" : "예시 결과 보기")}
  </button>;
}
export default function BlogConversionEntry(props) {
  const lab = useGuided();
  // The native article form already checks for open files and restores reading position.
  if (process.env.NEXT_PUBLIC_PLAYBOOK_ATLAS === "1" && props.sample && topicOf(props.toolId)) {
    return <OriginalEntry {...props} />;
  }
  if (lab && modeFor(props.slug)) return lab.entry;
  return <><OriginalEntry {...props}/>{lab?.entry}</>;
}

function OriginalEntry({ slug, locale = "ko", sample, toolId }) {
  const en = locale === "en";
  const copy = blogConversionFor(slug, locale);
  const check = sample ? null : blogSelfCheckFor(slug, locale);
  const next = sample ? null : blogSelfCheckNext(slug, locale);
  const ref = useBlogCtaView(slug, locale, "article_entry", inlineCalculatorForBlog(slug) ? "calculator" : toolId);
  return <div ref={ref} className="blog-conversion-entry">
    {sample ? <>
      <p className="blog-conversion-entry__preview">{copy?.preview}</p>
      {copy?.note && <p>{copy.note}</p>}
      <BlogSampleButton slug={slug} locale={locale} />
      {!inlineCalculatorForBlog(slug) && <BlogPracticeLink className="blog-conversion-entry__own-data" onClick={() => trackProductEvent("blog_section_opened", { content_slug: slug, content_type: "blog", tool_id: toolId, locale, placement: "article_entry", state: "own_csv" })}>{en ? "Run this analysis with my CSV" : "내 CSV로 같은 분석하기"}</BlogPracticeLink>}
      <p>{inlineCalculatorForBlog(slug) ? (en ? "Enter your totals in the article. No signup or file required." : "본문에서 합계 숫자만 입력하세요. 가입이나 파일은 필요 없습니다.") : (en ? "Try the example or choose your CSV in the article. Free, without signing in." : "샘플을 열거나 본문에서 내 CSV를 선택하세요. 가입 없이 무료로 분석합니다.")}</p>
    </> : <>
      <p className="blog-conversion-entry__preview">{check?.title}</p>
      <a className="btn primary" href="#blog-self-check" onClick={() => trackProductEvent("blog_section_opened", { content_slug: slug, content_type: "blog", placement: "article_entry", state: "self_check", locale })}>{en ? "Check with two questions" : "두 질문으로 점검하기"}</a>
      <p>{en ? `Answer two questions, then continue to: ${next?.label}.` : `두 질문에 답하면 점검 결과와 ‘${next?.label}’ 경로를 보여드립니다.`}</p>
    </>}
  </div>;
}
