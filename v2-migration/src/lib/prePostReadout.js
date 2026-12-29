import { normalizeIncrDate } from "@/utils/incrPrePostMath";
import { fmtNum } from "@/utils/format";

const dateField = /^(date|day|날짜|일자|일시|기간)$/i;
const groupField = /^(group|arm|cohort|variant|holdout[_ ]?group|그룹|실험군|집단|구분)([_ ]?(id|code|번호|코드))?$/i;
const idField = /(^id$|[_ ](id|identifier)$|아이디$)/i;
const metricField = /^(conversions?|전환수?|전환 건수|성과|revenue|매출)$/i;

export function prePostNumber(value) {
  const text = String(value ?? "").trim();
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text)) return NaN;
  return Number(text.replaceAll(",",""));
}

export function prePostColumns({raw,headers},locale) {
  const en=locale==="en";
  const dateCol = headers.find(key=>dateField.test(key)) ||
    headers.find(key=>raw.some(row=>normalizeIncrDate(row[key])));
  const others = headers.filter(key=>key!==dateCol);
  const numericCols = others.filter(key=>!groupField.test(key)&&!idField.test(key)&&
    raw.some(row=>Number.isFinite(prePostNumber(row[key]))));
  const defaultGroup = others.find(key=>groupField.test(key)) ||
    others.find(key=>!numericCols.includes(key)&&!metricField.test(key)&&!idField.test(key)) || "";
  const groupCols = others.filter(key=>!metricField.test(key));
  const defaultMetric = numericCols.find(key=>metricField.test(key)) || numericCols[0] || "";
  const columns = {dateCol,groupCols,numericCols,defaultGroup,defaultMetric};
  const issue = (key,message,index) => ({...columns,error:
    (index<0 ? "" : (en ? "Data row "+(index+1) : "데이터 "+(index+1)+"행")+" · ")+key+" — "+message});
  if (!dateCol) return issue("date",en?"Add a date column (YYYY-MM-DD).":"날짜 열을 추가하세요 (YYYY-MM-DD).",-1);
  const badDate = raw.findIndex(row=>!normalizeIncrDate(row[dateCol]));
  if (badDate>=0) return issue(dateCol,en?"Invalid date. Check YYYY-MM-DD.":"날짜를 확인하세요 (YYYY-MM-DD).",badDate);
  if (!defaultMetric) return issue(others.find(key=>metricField.test(key)) || "conversions",
    en?"Provide a numeric metric separate from group IDs.":"그룹 ID와 별도로 숫자 성과 지표 열이 필요합니다.",-1);
  const badMetric=raw.findIndex(row=>!Number.isFinite(prePostNumber(row[defaultMetric])));
  if (badMetric>=0) return issue(defaultMetric,en?"Enter a finite number.":"빈칸 없이 숫자를 입력하세요.",badMetric);
  if (defaultGroup && groupField.test(defaultGroup)) {
    const badGroup=raw.findIndex(row=>!String(row[defaultGroup]??"").trim());
    if (badGroup>=0) return issue(defaultGroup,en?"Enter a group ID.":"그룹 ID를 입력하세요.",badGroup);
  }
  return columns;
}

export function didReadout(did,locale) {
  const en=locale==="en";
  const signed = value => (value>0?"+":"")+fmtNum(value,1);
  const treatment = signed(did.treatPostMean-did.treatPreMean);
  const control = signed(did.ctrlDelta);
  const gap = signed(did.didDelta);
  const means = (a,b) => fmtNum(a,1)+" → "+fmtNum(b,1);
  const label = en ? "Daily DiD" : "두 변화의 차이 / 일 (DiD)";
  const text = en
    ? "Daily changes were "+treatment+" in treatment and "+control+" in control. DiD (treatment − control) was "+gap+" per day."
    : "처리군 일평균은 "+treatment+", 대조군은 "+control+" 변했습니다. 두 변화의 차이(DiD)는 "+gap+"/일입니다.";
  return {text,stats:[
    {label:en?"Treatment change / day":"처리군 변화 / 일",value:treatment,detail:means(did.treatPreMean,did.treatPostMean)},
    {label:en?"Control change / day":"대조군 변화 / 일",value:control,detail:means(did.ctrlPreMean,did.ctrlPostMean)},
    {label,value:gap,detail:en?"Treatment − control":"처리군 변화 − 대조군 변화"},
    {label:en?"DiD total":"기간 합계(DiD)",value:signed(did.incrementalTotal),detail:en?did.pairedPostN+" matched days": "전환 후 공통 "+did.pairedPostN+"일"},
  ]};
}
