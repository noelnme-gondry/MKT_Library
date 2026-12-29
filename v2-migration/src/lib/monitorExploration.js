import { addDays } from "./budgetPlanner/plannerStats";

// A report opened from the monitor uses its effective end date. The return
// context is scoped to this specific parsed object, never a filename or URL.
const visits = new WeakMap();
// A Google report is a return destination only. Associate it with the exact
// monitor input, outside persisted baselines, CSV data and navigation state.
const googleOrigins = new WeakMap();
export const isGoogleReport = pending => !!pending?.parsed?.google;
export function monitorSource(pending, source) {
  if (pending?.sampleUpload || source?.accountKind === "demo") return "demo";
  return source?.accountKind === "upload" ? "upload" : "unverified";
}

// A breakdown is a slice of the week it was opened from. It can outlive that
// week in the lab, so only resume the active exercise from its own article.
export function canResumeMonitorWeek(state, path, locale) {
  const {articleOrigin: origin, pending} = state;
  return state.screen === "monitor" && state.watchDemo === "later" && !!state.watchBase &&
    origin?.practicePosition?.placement === "guided-spend" && origin.locale === locale &&
    path === "/blog/" + origin.slug && state.origin === path &&
    (!pending || (!!pending.sampleUpload && !!pending.monitorDay && !isGoogleReport(pending)));
}

export function monitorGoogleOrigin(pending) {
  return isGoogleReport(pending) ? pending : googleOrigins.get(pending?.parsed);
}
export function rememberMonitorOrigin(next, current) {
  if (next?.parsed && !isGoogleReport(next) && isGoogleReport(current))
    googleOrigins.set(next.parsed, current);
}

export function drillWindow(report, id) {
  const item = report.byId.get(id);
  const start = addDays(report.date,-13);
  const days = Array.from({length:14},(_,i)=>addDays(start,i));
  const available = new Set(Array.from(item?.series.values() || [], day=>day.invalid ? null : day.date));
  return {start, end:report.date, through:addDays(report.date,report.rules.lag), missing:days.filter(date=>!available.has(date))};
}

export function prepareMonitorDrill(pending, source, report, id, actions, active) {
  const range = drillWindow(report,id);
  if (range.missing.length) return null;
  const records = source.readRecords.filter((_,index)=>source.readRows[index].date<=range.end);
  const parsed = {...pending.parsed,records};
  // Re-entering a drill creates a fresh parsed slice. Only carry the drafts
  // if both the original input object and its effective window still match.
  const prior = monitorVisit(active);
  const meetingNotes = prior?.pending === pending && prior.range.end === range.end
    ? active.meetingNotes : source.end === range.end ? pending.meetingNotes : undefined;
  const next = {...pending,parsed,meetingNotes,exploration:{...pending.exploration,note:undefined,id,page:"why"}};
  visits.set(parsed,{pending,rules:report.rules,chosen:id,actions,range});
  return next;
}

export function monitorVisit(pending) {
  const visit = visits.get(pending?.parsed);
  if (!visit || ["mapping","objective","currency"].some(k=>pending[k]!==visit.pending[k])) return null;
  return visit;
}

// Keep the existing 10^15 ceiling. Use whole won and hundredths for USD,
// matching the units used to allocate reductions in the spend planner.
export function monitorAmount(currency, value, t) {
  const whole = currency==="KRW" || currency==="JPY";
  const step = whole ? 1 : 0.01;
  const max = 1e15;
  if (value === null) return {valid:false, step, max, hint:t(
    "숫자를 끝까지 입력하거나 모두 지워 주세요.",
    "Finish entering the number or clear the field.",
  )};
  const valid = value==="" || (Number(value)>=step && Number(value)<=max &&
    (whole ? Number.isInteger(Number(value)) : Number(Number(value).toFixed(2))===Number(value)));
  const hint = whole
    ? t("1 이상의 정수로 입력하거나 비워 주세요.", "Use whole amounts of 1 or more, or leave blank.")
    : t("0.01 이상, 소수 둘째 자리까지 입력하거나 비워 주세요.", "Use at least 0.01 with up to two decimal places, or leave blank.");
  return {valid,step,max,hint:Number(value)>max ? t("최대 1,000,000,000,000,000까지 입력하세요.", "Maximum 1,000,000,000,000,000.") : hint};
}
