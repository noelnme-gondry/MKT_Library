import { designGuidance } from "./analysis-results/causalDesignEvidence";
import { planActionLabel } from "./decisionReviewUi";

// Only the open tab can resolve these snapshots. Never serialize settings, role
// values or file identity. A fresh upload has a different raw array, even if
// the filename, headers and number of rows happen to be unchanged.
const visits = new WeakMap();
let serial = 0;

function entry(mark = false) {
  if (typeof window === "undefined") return null;
  const key = window.navigation?.currentEntry?.key;
  if (key) return key;
  const state = window.history.state;
  if (!mark) return state?.incrementalityVisit;
  const token = ++serial;
  window.history.replaceState({...state,incrementalityVisit:token},"");
  return token;
}

function rememberVisit(raw,project,locale,details) {
  if (!raw?.length) return;
  visits.set(raw,{project,locale,...details,origin:entry(true),history:null});
}

export function rememberIncrementality(raw,project,locale,inputs,design,canReview) {
  rememberVisit(raw,project,locale,{toolId:"5-23",inputs,design:design.values,ready:design.ready,canReview});
}

export function rememberExperiment(raw,project,locale,inputs,status,canReview,destination="projects") {
  const {plannedShare,equivalenceMargin,confirmed}=inputs;
  rememberVisit(raw,project,locale,{toolId:"5-4",destination,inputs:{plannedShare,equivalenceMargin,confirmed},status,ready:canReview,canReview});
}

export function rememberCreative(raw,project,locale,canReview,hasAlerts) {
  rememberVisit(raw,project,locale,{toolId:"9-6",ready:true,canReview,hasAlerts});
}

export function returningAnalysis(raw,project,locale,toolId="5-23") {
  const visit = visits.get(raw);
  return visit?.origin && visit.toolId===toolId && visit.origin===entry() && visit.project===project && visit.locale===locale ? visit : null;
}

export function projectArrival(raw,project,locale) {
  const visit = visits.get(raw);
  if (!visit || visit.destination==="incrementality" || visit.project!==project || visit.locale!==locale || typeof window==="undefined" ||
    window.location.hash!=="#wr-history" || !/\/weekly-review\/?$/.test(window.location.pathname)) return null;
  if (visit.history && visit.history!==entry()) return null;
  return visit;
}

export function markProjectVisit(visit) {
  if (visit && !visit.history) visit.history=entry(true);
}

export function returnToAnalysis(visit) {
  if (!visit || visit.history!==entry()) return;
  visit.focusDesign=!visit.ready;
  window.history.back();
}

export function nextDesignStep(visit,locale) {
  const en = locale==="en";
  if (visit.toolId==="9-6") {
    if (visit.canReview) return [en
      ? "Review the creative and dates in the evidence row. Choose “"+planActionLabel(locale)+"” to plan the next 7-day check."
      : "소재 분석에서 권고 근거와 관찰 기간을 확인하고 ‘"+planActionLabel(locale)+"’로 다음 7일 검토를 계획하세요."];
    return [visit.hasAlerts
      ? en ? "No action candidate yet. Recheck the same creatives in 7 days." : "아직 실행 후보가 없어요. 7일 뒤 같은 소재의 추세를 확인하세요."
      : en ? "Alerts are on hold. Check consecutive daily data and impressions before planning a swap." : "교체 경고가 보류됐어요. 먼저 연속된 일별 자료와 노출 수를 확인하세요."];
  }
  if (visit.toolId==="5-4") {
    if (visit.canReview) return [en
      ? "Return to your A/B results and choose “"+planActionLabel(locale)+"” to start a project."
      : "A/B 결과에서 ‘"+planActionLabel(locale)+"’를 눌러 후속 계획을 작성하세요."];
    if (visit.status==="multiple") return [en
      ? "Compare each A/B variant against Control using the Holm-adjusted p-values. The pooled result cannot identify a winning variant."
      : "A/B 결과에서 각 그룹과 Control의 차이와 Holm 보정 p값을 확인하세요. 실험군 합계만으로는 어떤 그룹에 조치할지 정할 수 없어요."];
    if (visit.status==="mismatch") return [en
      ? "The A/B split differs from the plan. Check the Control allocation and missing observations before planning an action."
      : "A/B 배정 비율이 계획과 달라요. 계획한 Control 비율과 집계 누락을 먼저 점검하세요."];
    if (visit.status==="insufficient") return [en
      ? "The A/B allocation check needs more observations. Check the planned sample size."
      : "A/B 배정 비율을 점검할 표본이 부족해요. 사전 계획한 표본 수를 확인하세요."];
    if (visit.status==="no_alarm") return [en
      ? "An A/B action cannot be proposed from these results. Check the Control rate and whether relative lift is defined."
      : "이 A/B 결과로 실행안을 제안하기 어려워요. Control 전환율과 상대 변화율을 계산할 수 있는지 확인하세요."];
    return [en
      ? "In A/B results, check the planned Control share and whether distinct units were assigned under a design specified in advance. Leave unverified conditions unconfirmed."
      : "A/B 결과에서 계획한 Control 배정 비율과 사전 설계·중복 없는 배정 여부를 확인하세요. 확인할 수 없다면 미확인으로 두세요."];
  }
  if (visit.ready) {
    if (!visit.canReview) return [en ? "Check pre-period balance before creating a follow-up." : "후속 계획을 만들려면 실험 시작 전 두 그룹의 균형을 확인하세요."];
    return [en ? "Reopen your result to create a follow-up." : "방금 본 결과에서 후속 계획을 만들 수 있어요."];
  }
  const {pending,reasons}=designGuidance(visit.design,visit.inputs.method==="suppression",locale);
  const note=pending.length
    ? en ? "Before creating a follow-up, check "+pending.join(", ")+" in Test design." :
      "후속 계획을 만들기 전에 ‘실험 설계 확인’에서 "+pending.join(" · ")+" 항목을 확인하세요."
    : en ? "Follow-up on hold." : "후속 계획은 보류했습니다.";
  return [note,...reasons];
}
