import { getToolGuide } from "@/utils/toolGuide";
import { conflictingHoldoutGroup, parseHoldoutGroup } from "@/utils/incrMath";
import { normalizeIncrDate } from "@/utils/incrPrePostMath";
import { readCount } from "./experimentReadout";

const required = getToolGuide("5-23:suppression").needs.filter(item => item.required).map(item => item.col);
const day = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0,10);

export function iRoasLabel(value) {
  if (!Number.isFinite(value)) return "—";
  if (value !== 1 && value.toFixed(2)==="1.00") return value > 1 ? ">1.00×" : "<1.00×";
  if (value !== 0 && Math.abs(value)<0.005) return value > 0 ? "<0.01×" : ">−0.01×";
  return (value===0 ? 0 : value).toFixed(2)+"×";
}

export function spendComparison(value,locale) {
  if (!Number.isFinite(value)) return "";
  if (locale==="en") return value===1 ? "Estimated incremental revenue equals ad spend." :
    value>1 ? "Estimated incremental revenue exceeds ad spend." : "Estimated incremental revenue is below ad spend.";
  return value===1 ? "추정 증분 매출과 광고비가 같습니다." :
    value>1 ? "추정 증분 매출이 광고비보다 큽니다." : "추정 증분 매출이 광고비보다 작습니다.";
}

// Work on source cells before generic metric normalization can round counts or infer a date.
export function auditHoldout({ raw, headers, mapping = {} }, locale) {
  const en = locale === "en";
  const fields = new Map((headers || Object.keys(raw[0] || {})).map(h => [mapping[h] || h, h]));
  const missing = required.filter(key => !fields.has(key));
  if (missing.length) return { error: (en ? "Missing required columns — " : "필수 열 누락 — ") + missing.join(", "), state:"missing_columns" };
  const byDate = new Map();
  const firstRow = new Map();
  let total = 0;
  for (let i=0; i<raw.length; i++) {
    const cell = field => fields.has(field) ? raw[i][fields.get(field)] : undefined;
    const fail = (field, message) => ({ error:(en ? "Data row "+(i+1) : "데이터 "+(i+1)+"행")+" · "+field+" — "+message, state:"invalid_data" });
    const dateText = String(cell("date") ?? "").trim();
    const date = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(dateText) && normalizeIncrDate(dateText);
    if (!date) return fail("date",en ? "Enter a valid calendar day (YYYY-MM-DD)." : "실제 날짜를 YYYY-MM-DD로 입력하세요.");
    const label = String(cell("holdout_group") ?? "").trim();
    const group = parseHoldoutGroup(label);
    if (!group) {
      const shown = label ? "“" + label + "”" : en ? "(blank)" : "(빈칸)";
      const reason = conflictingHoldoutGroup(label)
        ? (en ? "Conflicting roles." : "두 그룹의 표기가 섞여 있어요.")
        : (en ? "Unknown assignment." : "배정 그룹을 알 수 없어요.");
      return fail("holdout_group", shown + " · " + reason + (en
        ? " Check the assignment record. Use exposed (1) or holdout (0). A missing impression alone does not establish holdout assignment."
        : " 배정 기록에서 노출군은 exposed(1), 광고 차단군은 holdout(0)으로 확인하세요. 미노출만으로 차단군을 판단할 수 없어요."));
    }
    const role = group === "test" ? "exposed" : "holdout";
    const key = date + " · " + role;
    if (firstRow.has(key)) {
      const first = firstRow.get(key);
      return fail("holdout_group", key + (en
        ? " repeats data row " + first + ". Check for duplicates. For disjoint segments, aggregate counts and amounts to one row per date and group after checking participant overlap."
        : " · 데이터 " + first + "행과 같은 날짜·그룹입니다. 중복을 확인하세요. 나눠 받은 자료라면 참여자가 겹치지 않는지 확인한 뒤 인원·전환 수·금액을 날짜와 그룹별 한 행으로 집계해 주세요."));
    }
    firstRow.set(key, i + 1);
    const n = readCount(cell("numerator"),0,true);
    const d = readCount(cell("denominator"),1,true);
    if (n.error) return fail("numerator", en ? "Enter a whole number ≥ 0." : "0 이상의 정수를 입력하세요.");
    if (d.error) return fail("denominator", en ? "Enter a whole number ≥ 1." : "1 이상의 정수를 입력하세요.");
    if (n.value > d.value) return fail("numerator", en ? "Conversions exceed group size." : "전환 수가 그룹 인원보다 많아요.");
    total += d.value;
    if (!Number.isSafeInteger(total)) return fail("denominator",en ? "Total exceeds safe integer range." : "총인원이 안전한 정수 범위를 넘었어요.");
    if (!byDate.has(date)) byDate.set(date,{exp:{n:0,d:0,s:0,rev:0},hold:{n:0,d:0,s:0,rev:0}});
    const slot = byDate.get(date)[group==="test"?"exp":"hold"];
    slot.n = n.value;
    slot.d = d.value;
    for (const [key,field] of [["s","spend"],["rev",fields.has("revenue_d7")?"revenue_d7":"revenue"]]) {
      const text = String(cell(field) ?? "").trim();
      const value = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(text) ? Number(text.replaceAll(",","")) : NaN;
      if (Number.isFinite(value) && value <= Number.MAX_SAFE_INTEGER) slot[key] = value;
      else if (group==="test") {
        slot[key] = NaN;
        if (!fields.has(field)) continue;
        const reason = text ? (en ? "Invalid amount. Use 100000 or 100,000." : "금액 형식 오류. 100000 또는 100,000처럼 입력하세요.")
          : en ? "Missing amount." : "금액 누락.";
        slot.issues ??= [];
        if (slot.issues.length<2) slot.issues.push(fail(field,reason).error);
      }
    }
  }
  const labels = [...byDate.keys()].sort();
  const rates = key => labels.map(date=>{
    const slot=byDate.get(date)[key];
    return slot.d ? slot.n / slot.d * 100 : null;
  });
  const series = {labels,byDate,expRate:rates("exp"),holdRate:rates("hold")};
  return { series, coverage: holdoutCoverage(series,labels[0],labels.at(-1)) };
}

// Missing observations never contribute zeroes. Keep contiguous empty days as ranges.
export function holdoutCoverage(series,start,end) {
  let next = Date.parse(start), paired = 0;
  const gaps = [];
  function bothMissing(until) {
    if (next <= until) gaps.push({date:iso(next)+(until>next?" – "+iso(until):""),group:"exposed + holdout"});
  }
  for (const date of series.labels) {
    if (date < start || date > end) continue;
    const current = Date.parse(date);
    bothMissing(current-day);
    next = current+day;
    const {exp,hold} = series.byDate.get(date);
    if (!exp.d || !hold.d) gaps.push({date,group:exp.d?"holdout":"exposed"});
    else paired++;
  }
  bothMissing(Date.parse(end));
  return {paired,gaps};
}

export function coverageNotice({paired,gaps},locale,pre=false) {
  const en = locale==="en";
  const title = pre ? (en ? "Pre-period balance unavailable." : "사전 균형 판단 보류.")
    : !paired ? (en ? "Comparison on hold. No dates overlap." : "비교 보류. 두 그룹이 겹치는 날짜가 없어요.")
    : (en ? "Comparison on hold. Some dates are incomplete." : "비교 보류. 일부 날짜의 관측값이 빠졌어요.");
  return [title, en ? "Missing" : "누락", gaps.map(({date,group})=>date+" ("+group+")").join(", "),
    en ? "Export both groups for each planned day and upload again." : "계획한 기간의 날짜별로 두 그룹을 모두 받아 다시 올려 주세요."].join(" ");
}
