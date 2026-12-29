import { STANDARD_FIELDS, TOOL_REQUIRED_FIELDS } from "@/utils/csvConstants";
import { mapRowsToStandard } from "@/utils/mappedRows";
import { isSummaryRow } from "./data-import/buildCanonicalDataset";
import { normalizeNumericValue, parseDateValue } from "./data-import/normalizeValues";

const required = TOOL_REQUIRED_FIELDS["5-6"];
const templateId = "EXAMPLE_creative_01";
const example = Array.from({length:8}, (_,i) => ({
  creative_id:templateId, date:"2026-01-0"+(i+1), channel:"Meta", impressions:1000,
  clicks:50-i, installs:4, spend:10000, message_angle:"Benefit", format:"Video",
}));

export function creativeExampleCsv(fields = required) {
  return [fields.join(","), ...example.map(row => fields.map(key => row[key] ?? "").join(","))].join("\n");
}

// Validate the original cells, before the legacy projection drops invalid dates
// or strips percentage markers. Quick CTR summaries also support 4-field imports.
export function reviewCreativeDaily({raw=[], mapping={}}, locale="ko", quick=false) {
  const en = locale==="en";
  const columns = new Map(Object.entries(mapping).map(([header,key]) => [key,header]));
  if (quick && columns.has("cost") && !columns.has("spend")) columns.set("spend",columns.get("cost"));
  const fields = quick ? required.filter(k=>!["channel","installs","spend"].includes(k) || columns.has(k)) : required;
  const missing = fields.filter(k=>!columns.has(k));
  if (missing.length) return {missing,error:en ? "Map the missing column(s) or export again with "+missing.join(", ")+"."
    : "누락된 열을 연결하거나 포함해서 다시 받으세요. "+missing.map(key=>STANDARD_FIELDS[key].label+" ("+key+")").join(", ")};
  const measures = fields.filter(k=>!["date","creative_id","channel"].includes(k));
  const dates = new Map(), seen = new Map(), rows = [];
  let examples=0;
  for (const [i,row] of raw.entries()) {
    const cell = key => row[columns.get(key)];
    const n = i+2;
    const fail = (field, ko, english) => ({error:en ? "Row "+n+" · "+field+" — "+english : n+"행 · "+field+" — "+ko});
    const day = parseDateValue(cell("date"));
    if (!day && isSummaryRow(row,{mapping})) continue;
    if (day?.grain!=="day") return fail("date","유효한 일별 날짜로 다시 받으세요 (YYYY-MM-DD).","Export a valid daily date (YYYY-MM-DD).");
    const id = String(cell("creative_id")??"").trim();
    const channel = String(cell("channel")??"").trim();
    if (!id || (columns.has("channel")&&!channel)) return fail(!id?"creative_id":"channel","빈칸을 확인하세요.","Fill the missing value.");
    const values = {};
    for (const key of measures) {
      const value = normalizeNumericValue(cell(key));
      if (!value || value.isPercent || value.value<0 || (["clicks","impressions"].includes(key)&&!Number.isSafeInteger(value.value))) {
        return fail(key, "빈칸이나 잘못된 값입니다. 원본 수치를 확인하고 실제 0건만 0으로 입력하세요.",
          "Missing or invalid value. Check the source and enter 0 only for an observed zero.");
      }
      values[key]=value.value;
    }
    if (values.clicks>values.impressions) return fail("clicks > impressions","클릭 수가 노출 수보다 많아요. 두 열과 수치를 확인하세요.","Clicks exceed impressions. Check both columns and counts.");
    const key=JSON.stringify([id,day.isoDate,channel.toLowerCase()]);
    if (seen.has(key)) {
      const first=seen.get(key);
      return {error:en
        ? "Rows "+first+" and "+n+" duplicate the same creative, date and channel ("+day.isoDate+"). Check duplicates. Aggregate only non-overlapping splits to one row per channel."
        : first+"행과 "+n+"행의 소재·날짜("+day.isoDate+")·채널이 중복됩니다. 중복을 확인하고, 겹치지 않는 분할 데이터만 채널별 한 행으로 합쳐 주세요."};
    }
    seen.set(key,n);
    if (!dates.has(id)) dates.set(id,new Map());
    dates.get(id).set(day.isoDate,n);
    if (id===templateId) examples++;
    rows.push({...mapRowsToStandard([row],mapping)[0], ...values, creative_id:id, date:day.isoDate, channel});
  }
  if (!rows.length) return {error:en?"No daily rows to analyze.":"분석할 일별 행이 없어요."};
  if (examples && examples!==rows.length) return {error:en?"Remove the EXAMPLE rows before adding your data.":"내 데이터를 넣기 전에 EXAMPLE 예시 행을 모두 지우세요."};
  // Both slope engines use consecutive day indices. Never compress a gap or fill it with zero.
  for (const observed of dates.values()) {
    const days=[...observed.keys()].sort();
    for (let i=1;i<days.length;i++) {
      const prev=days[i-1], next=days[i];
      if (Date.parse(next)-Date.parse(prev)===86400000) continue;
      const span=prev+" → "+next;
      return {error:en
        ? "Row "+observed.get(next)+" · "+days.length+" observed dates, gap "+span+". Daily trend and alerts on hold. Export consecutive daily rows for this creative. Do not fill gaps with zeros."
        : observed.get(next)+"행 · 관측일 "+days.length+"개 중 날짜 공백 "+span+". 일별 추세와 교체 판단을 보류합니다. 이 소재의 연속된 일별 자료를 다시 받고 빈 날을 0으로 채우지 마세요."};
    }
  }
  return {rows, demo:examples>0};
}
