import Papa from "papaparse";
import {decodeCsvBuffer} from "@/lib/data-import/decodeCsv";
import {assertCsvFileSize,csvImportErrorMessage} from "@/lib/data-import/csvImportPolicy";
import {prepareDatasetForTool} from "@/lib/data-import/prepareDatasetForTool";
import {executionPreflight} from "@/lib/analysis-router/executionPreflight";
import {STANDARD_FIELDS,TOOL_REQUIRED_FIELDS} from "@/utils/csvConstants";
import {groupForRoute} from "@/lib/toolGroups";

const norm=x=>String(x??"").trim().toLowerCase().replace(/[ _-]+/g,"");
const alias={
 anchor_query:["기준 검색어"],account_id:["계정 ID","광고 계정 ID","ad account id","customer account id"],
 ad_id:["광고 ID","광고 식별자","ad id","af_ad_id"],
 campaign_id:["캠페인 ID"],date:["일","날짜","보고 시작","day"],week:["주 시작일","주차"],
 placement:["게재 위치","지면","기기","device"],currency_code:["통화 코드","통화","currency"],
 creative_id:["소재 ID"],invalid_clicks:["무효 클릭","무효 클릭수"],installs:["설치","설치 수"],
 cost:["비용","광고비"],impressions:["노출","노출수"],clicks:["클릭","클릭수","링크 클릭"],
 order_id:["주문 ID","주문번호"],customer_id:["고객 ID"],user_id:["사용자 ID","유저 ID"]
};
const names=new Map(Object.entries(alias).flatMap(([k,labels])=>[k,...labels].map(l=>[norm(l),k])));
export function readTable(text,t){
 const {data,errors}=Papa.parse(text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n"),{skipEmptyLines:"greedy",delimitersToGuess:[",","\t",";","|"]});
 const keys=(data.shift()||[]).map(h=>names.get(norm(h))||h.trim());
 if(!data.length)throw Error(t("제목 아래에 자료가 없어요.","No data rows below the header."));
 if(errors.some(e=>e.code!=="UndetectableDelimiter")||keys.some(k=>!k||["__proto__","constructor","prototype"].includes(k))||new Set(keys.map(norm)).size!==keys.length)
  throw Error(t("빈 열 이름, 중복 열, 따옴표를 확인하세요.","Check empty or duplicate column names and quotes."));
 return data.map((cells,i)=>{
  if(cells.length!==keys.length)throw Error(t("열 수가 다른 행 ","Inconsistent columns at row ")+(i+2));
  return Object.fromEntries(keys.map((k,j)=>[k,cells[j].trim()]));
 });
}
export async function readSupplement(file,t){
 try{assertCsvFileSize(file.size)}catch(e){throw Error(csvImportErrorMessage(e.code,t("ko","en")))}
 return readTable(decodeCsvBuffer(await file.arrayBuffer()).text,t);
}
export const bridgeKeys=["user_id","customer_id","order_id","transaction_id","deal_id","unit_id","respondent_id","af_id","AppsFlyer ID","post_id","creative_id","product_id"];
const own=(obj,k)=>Object.hasOwn(obj,k);
export function commonId(a,b){
 return bridgeKeys.find(key=>own(a[0],key)&&own(b[0],key));
}
function through(a,b,t){
 const key=commonId(a,b);
 if(!key||!own(b[0],"ad_id"))throw Error(t("연결표에는 공통 ID와 ad_id가 필요해요.","Include a shared ID and ad_id in the lookup."));
 const refs=new Map();
 for(const row of b){
  const id=row[key];
  if(!id||!row.ad_id||(refs.has(id)&&refs.get(id)!==row.ad_id))throw Error(t("광고가 여러 개이거나 비어 있는 키가 있어요. ","Ambiguous or empty link for ")+key);
  refs.set(id,row.ad_id);
 }
 return {key,rows:a.map(row=>{
  const ad=refs.get(row[key]);
  if(!ad||row.ad_id&&row.ad_id!==ad)throw Error(t("연결 누락 또는 충돌 · ","Missing or conflicting link · ")+key);
  return {...row,ad_id:ad};
 })};
}
const exposure=["9-6","5-43"];
const panel=["5-3","5-25"];
const store=["5-26","5-27"];
const templates={
 "9-6":["date","ad_id","creative_id","installs"],"5-43":["date","ad_id","invalid_clicks"],
 "5-20":["user_id","converted","action_count"],"9-1":["post_id","title_has_number","title_len","ctr"],
 "5-23":["date","holdout_group","numerator","denominator"],
 "5-29":["date","gender","signups"],"5-25":["date","channel","cost"],
 "5-3":["date","channel","campaign_name","cost","actions"],
 "5-30":["AppsFlyer ID","Install Time","Media Source","Attributed Touch Type","Contributor 1 Media source","Contributor 1 Touch type"]
};
export function templateKeys(id){
 const cols=groupForRoute(id)==="response"?["week","signups","paid_signups","google_spend","meta_spend"]:templates[id]||(TOOL_REQUIRED_FIELDS[id]||[]).map(x=>x.oneOf?.[0]||x);
 return [...new Set([...(!store.includes(id)&&groupForRoute(id)!=="response"?["ad_id"]:[]),...cols])];
}
const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const daysFrom=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
const byDay=(rows,split)=>{
 const map=new Map();
 for(const r of rows){
  const key=split?r.date+"|"+r.adId:r.date;
  const target=map.get(key)||{cost:0,impressions:0,clicks:0,result:0};
  for(const k of Object.keys(target))target[k]+=Number.isFinite(r[k])?r[k]:NaN;
  map.set(key,target);
 }
 return map;
};
const same=(x,y)=>Math.abs(x-y)<=1e-7;
const platform=v=>({facebook:"meta",instagram:"meta",metaads:"meta",googleads:"google",adwords:"google"})[norm(v)]||norm(v);
function enrichDays(id,s,rows,t){
 const creative=id==="9-6", split=own(rows[0],"ad_id"),daily=byDay(s.rows,split);
 const seen=new Set();
 const raw=rows.map(x=>{
  const key=split?x.date+"|"+x.ad_id:x.date;
  if(seen.has(key))throw Error(t("같은 날짜·광고가 중복돼요. 합산 후 한 행만 남겨주세요. ","Duplicate day/ad. Aggregate to one row first. ")+x.date);
  seen.add(key);
  const v=daily.get(key);
  if(!v)throw Error(t("해당 날짜와 광고가 원본에 없어요. ","No matching ad and day. ")+x.date);
  if(!Number.isFinite(v.clicks)||creative&&!Number.isFinite(v.impressions))throw Error(t("원본에 노출·클릭이 필요해요.","Include impressions and clicks in the report."));
  const out={...x,channel:s.channel,clicks:v.clicks,...(creative?
   {creative_id:x.creative_id??x.ad_id,impressions:v.impressions,spend:v.cost,...(s.installs?{installs:v.result}:{})}:
   {conversions:v.result,cost:v.cost,currency_code:s.r.currency})};
  for(const k of ["clicks","impressions","spend","cost","conversions","installs"]){
   if(own(x,k)&&x[k]!==""&&typeof out[k]==="number"&&!same(Number(x[k]),out[k]))throw Error(t("원본과 값이 달라요 · ","Conflicting report values · ")+x.date+" · "+k);
  }
  const metric=creative?"installs":"invalid_clicks";
  if(!/^\d+$/.test(String(out[metric]))||!Number.isSafeInteger(+out[metric])||(!creative&&+out[metric]>v.clicks)||creative&&!out.creative_id)
    throw Error(x.date+" · "+metric+t("와 ID를 확인하세요. 공란은 0이 아닙니다."," or ID invalid. Blank is unknown."));
  return out;
 });
 if(seen.size!==daily.size)throw Error(t("원본과 맞는 날짜·광고가 더 필요해요. ","Missing day/ad pairs. ")+seen.size+" / "+daily.size);
 return raw;
}
// Preserve the time series and the peer population. Only reconcile matching
// observations. Never copy an ad's spend into every independent participant.
function reconcileSeries(s,rows,id,t){
 const weekly=own(rows[0],"week"),key=weekly?"week":"date";
 const daily=byDay(s.rows,false);
 const response=groupForRoute(id)==="response";
 const costKey=s.r.google?"google_spend":"meta_spend";
 const peer=panel.includes(id),used=new Set();
 let linked=0;
 const raw=rows.map(row=>{
  const when=row[key];
  if(!validDate(when))throw Error(key+t(" · 날짜 형식 YYYY-MM-DD를 확인하세요."," · Use YYYY-MM-DD dates."));
  const data=Array.from({length:weekly?7:1},(_,i)=>daily.get(daysFrom(when,i)));
  if(!data.every(Boolean))return row;
  if(peer&&row.ad_id&&!s.rows.some(v=>v.adId===row.ad_id))return row;
  const amount=data.reduce((n,v)=>n+v.cost,0);
  if((response&&own(row,costKey))||(peer&&row.ad_id&&s.selected)){
   const field=response?costKey:"cost";
   if(used.has(when))throw Error(t("지출 중복을 피하려면 한 기간에 한 행만 사용하세요.","Use one row per period to avoid counting spend twice."));
   used.add(when);
   if(row[field]&&!same(+row[field],amount))throw Error(t("원본과 지출이 달라요. 선택 범위와 통화를 확인하세요. ","Spend differs. Check the scope and currency. ")+when);
   const merged={...row,[field]:amount};
   const outcome=s.installs?"installs":"actions";
   if(peer&&id==="5-3"&&own(row,outcome)){
    const observed=data.reduce((n,v)=>n+v.result,0);
    if(row[outcome]&&!same(+row[outcome],observed))throw Error(t("원본과 성과 수가 달라요. ","Outcome count differs. ")+when);
    merged[outcome]=observed;
   }
   linked++;
   return merged;
  }
  return row;
 });
 return {raw,linked};
}
// Use report-day boundaries; a missing supplement is never displayed as zero.
// Count source records only. This timeline is independent of statistical units.
function alignment(s,rows,t){
 const dateKey=["date","week","recorded_at","event_time","Install Time","Action Start Date"].find(k=>own(rows[0],k));
 if(!dateKey)return null;
 const counts=new Map();
 let start="",end="";
 for(const row of rows){
  const d=String(row[dateKey]||"").slice(0,10);
  if(!validDate(d))continue;
  const until=dateKey==="week"?daysFrom(d,6):d;
  if(!start||start>d)start=d;
  if(until>end)end=until;
  if(until<s.start||d>s.end)continue;
  counts.set(d,(counts.get(d)||0)+1);
 }
 if(!start)return null;
 const weekly=dateKey==="week";
 const series=[...byDay(s.rows,false)].sort(([a],[b])=>a.localeCompare(b));
 const points=series.map(([day,metrics])=>({day,cost:metrics.cost,count:counts.get(day)}));
 return {start,end,dates:counts.size,points:weekly?[]:points,key:dateKey,label:weekly?t("주",counts.size===1?" week":" weeks"):t("일",counts.size===1?" day":" days")};
}
function guardScope(s,file,t){
 if(own(file[0],"account_id")){
  if(!s.r.account)throw Error(t("원본에 계정 ID를 포함해 다시 열어주세요.","Reopen the original with its account ID."));
  if(file.some(x=>!x.account_id||x.account_id!==String(s.r.account)))throw Error(t("다른 계정 또는 빈 계정 ID가 있어요.","Account mismatch or missing account ID."));
 }
 if(own(file[0],"currency_code")&&file.some(x=>x.currency_code?.toUpperCase()!==s.r.currency))
  throw Error(t("원본과 통화가 달라요. ","Currency mismatch. ")+s.r.currency);
}
export function joinSelection(s,id,file,lookup,locale){
 const t=(kr,en)=>locale==="en"?en:kr;
 if(s.sample||!s.raw)throw Error(t("내 일별 광고 리포트에서 광고를 선택하세요.","Select an ad in your own daily ads report."));
 if(!file?.length)throw Error(t("CSV를 확인하세요.","Check the CSV."));
 guardScope(s,file,t);
 if(lookup)guardScope(s,lookup,t);
 const match=lookup?through(file,lookup,t):{rows:file};
 const header=match.rows[0],ad=own(header,"ad_id"),campaign=own(header,"campaign_id");
 const placement=own(header,"placement");
 const queryKey=s.query&&(own(header,"anchor_query")?"anchor_query":!store.includes(id)&&own(header,"search_term")?"search_term":null);
 if(s.query&&!queryKey)throw Error(t("기준 검색어 열이 필요해요. ","Include the anchor_query column. ")+s.name);
 if(s.query&&match.rows.some(r=>!r[queryKey]))throw Error(t("빈 검색어가 있어요.","Missing search term."));
 const isStore=store.includes(id),peer=panel.includes(id),series=groupForRoute(id)==="response";
 const split=exposure.includes(id);
 if(peer&&placement)throw Error(t("비교 패널은 지면별로 먼저 분리해 주세요.","Use a separate panel per placement."));
 if(ad&&peer&&!s.selected)throw Error(t("비교할 광고를 먼저 선택하세요.","Select a single anchor ad first."));
 if(ad&&s.selected&&s.rows.some(x=>!x.adId))throw Error(t("선택 범위에 광고 ID가 빠져 있어요.","Missing ad ID in the selected report."));
 const adKeys=new Set(s.rows.map(x=>x.adId).filter(Boolean));
 const campaignKeys=new Set(s.rows.map(x=>x.campaignId).filter(Boolean));
 if((ad&&!adKeys.size)||(campaign&&!campaignKeys.size))throw Error(t("원본에 같은 ID 열을 포함해 주세요.","Include the same ID column in the base report."));
 if(isStore&&ad)throw Error(t("Apple의 광고 ID와 현재 광고 ID는 비교할 수 없어요.","Apple ad IDs cannot be matched to this platform."));
 const segments=new Set(s.rows.map(x=>norm(x.segment)).filter(Boolean));

 if(match.rows.some(x=>ad&&!x.ad_id||campaign&&!x.campaign_id||placement&&!x.placement))
  throw Error(t("연결 키에 빈칸이 있어요.","A join key is blank."));
 const population=s.query?match.rows.filter(x=>x[queryKey]===s.name):match.rows;
 if(!population.length)throw Error(t("선택한 검색어가 파일에 없어요.","The selected query is missing."));
 let rows=population.filter(x=>(!ad||adKeys.has(x.ad_id))&&(!campaign||campaignKeys.has(x.campaign_id))&&(!placement||segments.has(norm(x.placement))));
 if(!rows.length)throw Error(t("선택한 광고와 일치하는 ID·지면이 없어요.","No matching ID or placement in this selection."));
 if(ad&&campaign){
  const pairs=new Set(s.rows.map(x=>JSON.stringify([x.adId,x.campaignId])));
  if(rows.some(x=>!pairs.has(JSON.stringify([x.ad_id,x.campaign_id]))))throw Error(t("캠페인과 광고 조합이 달라요.","Campaign and ad IDs conflict."));
 }
 if(ad&&rows.length!==population.length){
  // Don't keep half of an order, experiment unit or event sequence.
  for(const key of bridgeKeys.filter(k=>k!=="product_id"&&own(header,k))){
   const units=new Set(rows.map(x=>x[key]).filter(Boolean));
   if(population.some(x=>!adKeys.has(x.ad_id)&&units.has(x[key])))throw Error(t("여러 광고에 걸친 관측 단위 · ","Unit spans several ads · ")+key);
  }
 }
 if(split&&own(header,"channel")&&rows.some(x=>platform(x.channel)!==platform(s.channel)))throw Error(t("광고 매체가 달라요.","Channel mismatch."));
 const keys=[match.key,queryKey,ad&&"ad_id",campaign&&"campaign_id",placement&&"placement"].filter(Boolean);
 const day=own(header,"date"),week=own(header,"week");
 const overlap=new Set();
 if(day||week){
  for(const row of rows){
   const date=row[week?"week":"date"];
   if(!validDate(date))throw Error(t("날짜를 확인하세요 · ","Check date · ")+date);
   if(date<=s.end&&(week?daysFrom(date,6):date)>=s.start)overlap.add(date);
  }
  if(!overlap.size)throw Error(t("원본과 겹치는 기간이 없어요. ","No shared period. ")+s.start+" – "+s.end);
 }
 const matched=rows.length;
 let filled=0;
 if(split){
  if(!ad&&(!s.selected||!s.code))throw Error(t("광고를 먼저 선택하거나 ad_id를 넣으세요.","Select one ad first or include ad_id."));
  rows=enrichDays(id,s,rows,t);
  filled=rows.length;
 }else if(peer||series){
  if(peer&&campaign)throw Error(t("비교 패널은 ad_id 한 가지로 연결하세요.","Use ad_id alone for the comparison panel."));
  const v=reconcileSeries(s,peer?population:rows,id,t);
  rows=v.raw;
  filled=v.linked;
 }else if(id==="5-24"){
  if(rows.some(x=>!STANDARD_FIELDS.campaign_on.valueVocabulary.includes(norm(x.campaign_on))))throw Error("campaign_on · on / off");
  rows=rows.map(x=>({...x,campaign_on:({"1":"on","0":"off"})[norm(x.campaign_on)]??x.campaign_on}));
 }
 if(overlap.size)keys.push(week?"week":"date");
 // Never offer join identifiers as numeric explanatory variables.
 const raw=rows.map(x=>Object.fromEntries(Object.entries(x).filter(([k])=>!["ad_id","placement","account_id","campaign_id",queryKey].includes(k))));
 if(new Set(raw.map(x=>JSON.stringify(x))).size!==raw.length)throw Error(t("같은 행이 반복돼요. 고유 ID와 중복을 확인하세요.","Repeated rows. Check unique IDs and duplicates."));
 if(id==="5-23"){
  const missing=templateKeys(id).slice(1).filter(key=>!own(raw[0],key));
  if(missing.length)throw Error(t("필요한 열 · ","Missing columns · ")+missing.join(", "));
 }
 if((id==="9-1"||id==="5-20")&&Object.keys(raw[0]).length<2)throw Error(t("결과와 설명 변수를 넣으세요.","Include outcomes and predictors."));
 const data=prepareDatasetForTool({raw,headers:Object.keys(raw[0]),toolId:id,source:"report"});
 const issue=executionPreflight(data,id,locale);
 if(issue.status==="blocked"&&issue.scope!=="tool_design")throw Error(issue.message||t("필수 열을 확인하세요.","Check required fields."));
 const reference=!ad&&!campaign&&!filled;
 const timeline=alignment(s,rows,t);
 const confirm=timeline?.dates===0||reference||(!ad&&split)||!!s.segment&&!placement||series||peer||isStore;
 const proof={store:isStore?(id==="5-26"?"Apple Ads":"App Store"):null,singleAd:split&&!ad,alignment:timeline,keys,filled,matched,total:file.length,reference,confirm,overlap:overlap.size,peer,split,series,segment:!!s.segment&&!placement};
 return {...data,proof,reportSubset:true,currency:s.r.currency,importSource:"csv",fileName:s.channel+" · "+t("연결 자료","Linked data")};
}

// Two independent scales, one calendar. No conversion ratio is derived across
// platforms. A missing or malformed install count invalidates that day only.
export function pairedDays(data){
 if(!data?.proof?.store)return [];
 const field=Object.keys(data.mapping||{}).find(key=>data.mapping[key]==="installs");
 const day=Object.keys(data.mapping||{}).find(key=>data.mapping[key]==="date");
 if(!field||!day)return [];
 const sum=new Map();
 for(const row of data.raw){
  const key=row[day],value=String(row[field]??"").trim();
  const installs=/^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Number(value):NaN;
  sum.set(key,(sum.get(key)??0)+installs);
 }
 return data.proof.alignment.points.map(({day,cost})=>({day,cost,installs:sum.get(day)}));
}
