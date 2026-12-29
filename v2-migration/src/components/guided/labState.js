"use client";
import { useRouter } from "next/navigation";
import { useGuided, money } from "./context";
import { trackProductEvent } from "@/lib/analytics";
import { lesson } from "@/lib/learning";
import { practicePosition, rememberPractice } from "@/lib/blogPracticeReturn";

export const steps = (t) => [
  t("성과 진단", "Diagnosis"),
  t("예산 배분", "Budget mix"),
  t("클릭과 소재", "Clicks & ads"),
  t("고객 가치", "Customer quality"),
  t("결정과 검증", "Review"),
];
export const questions = (t) => [
  t("어디서 달라졌을까?", "What changed?"),
  t("예산을 되돌렸다면?", "What if we restored the mix?"),
  t("어떤 지표가 움직였을까?", "Which metric moved?"),
  t("어떤 매체가 좋은 고객을 데려왔을까?", "Which source brought better customers?"),
  t("무엇을 바꾸고 확인할까?", "What will you test?"),
];
export const rate = (v) => (v == null ? "—" : (v * 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + "%");
// A keyboard user can already have moved on by the time the new DOM is painted.
function afterTransition(focus) {
  const previous = document.activeElement;
  return requestAnimationFrame(() => {
    if (document.activeElement === previous || document.activeElement === document.body) focus();
  });
}
export const focusNotice = (node) => {
  if (node) afterTransition(() => {
    if (node.isConnected) node.focus();
  });
};
export const jump = (selector) =>
  afterTransition(() => {
    const box = (typeof selector === "string" && document.querySelector(selector)) || document.getElementById("lab-start");
    if (box) {
      box.focus({ preventScroll: true });
      box.scrollIntoView?.({ block: "start" });
    }
  });
export function useLab() {
  const guided = useGuided();
  const { t, state, update, path, href } = guided;
  const { run } = state;
  const router = useRouter();
  const data = run?.data;
  const report = data?.report;
  const item = report?.channels.find((c) => c.name === run?.channel) || report?.channels[0] || report;
  const fmt = (v) => money(v, data?.meta.currency);
  function show(values, exampleButton) {
    // Capture the button before moving to the top of the analysis. Only a new
    // article launch can replace the return point during a multi-step analysis.
    if (guided.article && path !== "/") {
      const { slug } = guided.article;
      const position = practicePosition(exampleButton);
      rememberPractice(slug, guided.locale, position);
      values = { ...values, articleOrigin: position ? { slug, locale: guided.locale, practicePosition: position } : null };
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    update(values);
    if (path !== "/") router.push(href("/"), { scroll: false });
    // The restored editor focuses its heading when it mounts, including after navigation.
    else if (values.screen !== "draft") jump(values.pending?.requestedReview ? "[data-comparison-heading]" :
      values.pending?.exploration?.visualSegment!=null ? "[data-review-heading]" : undefined);
  }
  function start(source, topic = 0, extras = {}) {
    const d = source === "demo" ? lesson(t) : source;
    const main = [...(d.report.pvm?.contributions || [])].sort(
      (a, b) => Math.abs(b.contribution) - Math.abs(a.contribution),
    )[0];
    show({
      screen: "analysis",
      run: { data: d, step: topic, channel: main?.name, traffic: {}, customers: {}, notes: {}, seen: [topic],extras },
      ...(d.demo?{pending:null,tab:"file"}:{}),
      origin: path === "/" ? state.origin : path,
      reviewId: undefined,
    });
  }
  function patch(p) {
    const sync = p.extras && state.pending && !data.demo;
    const attached = sync ? Object.fromEntries(["history","crm"].filter(k=>p.extras[k]).map(k=>[k,p.extras[k]])) : {};
    update({ run: { ...run, ...p }, ...(sync?{pending:{...state.pending,extras:attached}}:{}) });
  }
  function move(n, overrides = {}) {
    show({ screen: "analysis", run: { ...run, ...overrides, step: n, seen: Array.from(new Set([...run.seen, n])) } });
  }
  const input = (tab = "file", intent = 0) =>
    show({ screen: "input", tab, intent, origin: path === "/" ? state.origin : path });
  const screen = (name) => show({ screen: name });
  return { ...guided, run, data, report, item, fmt, show, patch, move, start, input, screen };
}

export function useJourney() {
  const { locale, state, article } = useLab();
  return (name, step, mode, tool) => {
    const slug = article?.slug || state.origin?.split("/blog/")[1];
    const source = mode || (state.pending?.sampleUpload ? "demo" : state.pending ? "upload" : "entry");
    trackProductEvent(name, {
      locale,
      ...(tool && { tool_id: tool }),
      source,
      placement: "guided_review",
      state: step,
      ...(slug && /^[a-z0-9-]+$/.test(slug) ? { content_type: "blog", content_slug: slug } : {}),
    });
  };
}
