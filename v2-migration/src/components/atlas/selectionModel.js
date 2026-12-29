import {objectiveName} from "@/lib/metaReport";
import {stats} from "@/lib/metaFirst";
import {chartDays} from "@/lib/visualComparison";
import {buildCreativeQuickSummary} from "@/lib/analysis-results/creativeQuickSummary";
import {prepareDatasetForTool} from "@/lib/data-import/prepareDatasetForTool";
import {executionPreflight} from "@/lib/analysis-router/executionPreflight";
import {collect,inspect} from "./model";

const finite=Number.isFinite;
export const directTools=["5-2","5-21","5-31"];
export const transferTools=[...directTools,"5-3","5-25"];
export const driverKey=key=>({result:"act",perClick:"perClick",CTR:"ctr",CVR:"cvr",CPM:"cpm",CPC:"cpc"})[key]||key;

// Bind the selection to the parsed table, never to the filename or a display label.
export function reportSlice(p,stage,t){
 if(!p?.parsed)return null;
 const view=inspect(p,t)?.view;
 if(!view)return null;
 const current=stage?.input===p.parsed?stage:{};
 const selected=["deep","edit"].includes(current.page);
 const row=selected?collect(view).groups.find(x=>x.id===current.id):null;
 const segment=selected?current.segment||"":"";
 const rows=selected?(row?.rows||[]).filter(x=>!segment||x.segment===segment):view.rows;
 const r=view.source,start=view.periods?.previous.start||r.start,end=view.periods?.current.end||r.end;
 const channel=r.google?"Google Ads":"Meta";
 const ads=new Map();
 for(const g of view.groups){
  const code=g.code;
  if(!code||!g.rows.every(x=>x.adId===code))continue;
  ads.set(code,ads.has(code)?null:g.id);
 }
 const base={rows,channel,r,ads,sample:!!p.sampleUpload,start,end,selected,name:row?.name||t("전체","All"),code:row?.code,segment,
  days:chartDays(view,{rows}),table:p.parsed};
 if(!rows.length)return {...base,reason:t("선택한 광고·구간을 다시 선택하세요.","Select the ad and segment again.")};
 if(!view.periods||r.grain!=="daily"||new Set(rows.map(x=>x.date)).size!==14||base.days.length!==7)
  return {...base,reason:t("같은 대상의 일별 14일이 필요해요. 누락일은 제외하지 않습니다.","Export 14 complete days for the same selection. Gaps cannot be skipped.")};
 const pivot=view.periods.current.start;
 const a=stats(rows.filter(x=>x.date<pivot)),b=stats(rows.filter(x=>x.date>=pivot));
 return prepareScope({...base,a,b,pivot},t);
}

function prepareScope(scope,t){
 const {r,channel,rows}=scope;
 if(!r.currency||r.isLink||!rows.every(x=>finite(x.result)&&finite(x.cost)&&x.cost>=0&&x.result>=0))
  return {...scope,reason:t("통화·지출과 같은 기준의 전환 수가 필요해요.","Include currency, spend and one consistent conversion metric.")};
 if(rows.some(x=>finite(x.clicks)&&finite(x.impressions)&&x.clicks>x.impressions))
  return {...scope,reason:t("클릭 수가 노출보다 많은 행을 확인하세요.","Check rows where clicks exceed impressions.")};
 if(!scope.query&&r.level!=="term"&&r.level!=="keyword"&&rows.every(x=>x.adId)){
  const keys=new Set(rows.map(x=>JSON.stringify([x.date,x.adId,x.segment||"",x.groupId||x.group,x.campaignId||x.campaign])));
  if(keys.size!==rows.length)return {...scope,reason:t("같은 날·광고·구간이 중복돼요. 원본 분류를 확인하세요.","Repeated day, ad and segment. Check the original breakdown.")};
 }
 // Do not invent installs, revenue windows or missing optional values.
 const metrics=["impressions","clicks"].filter(k=>rows.every(x=>finite(x[k])&&x[k]>=0));
 const fields=["campaign","adId"].filter(k=>rows.every(x=>x[k]));
 const installs=!r.google&&objectiveName(r.key||r.mapping?.result,(ko)=>ko)==="앱 설치";
 const raw=rows.map(x=>{
  const y={date:x.date,channel,cost:x.cost,[installs?"installs":"actions"]:x.result};
  for(const k of metrics)y[k]=x[k];
  for(const k of fields)y[k==="campaign"?"campaign_name":"creative_id"]=x[k];
  return y;
 });
 return {...scope,raw,installs};
}

export function termSlice(scope,report,term,t){
 if(!scope?.a||!report?.daily||report.clicksOnly||!term||term.gap||(report.requiresCheck&&!report.verified))return null;
 const rows=report.series?.get(term.term);
 if(!rows||new Set(rows.map(x=>x.date)).size!==14)return null;
 const days=chartDays(scope,{rows});
 if(days.some(d=>!finite(d.a.cost)||!finite(d.b.cost)))return null;
 return prepareScope({...scope,rows,days,query:true,name:term.term,segment:report.segment||"",
   code:report.byAd?scope.code:t("광고그룹 기준","Group only"),a:term.a,b:term.b,raw:null},t);
}

export function transfer(scope,id,locale){
 if(!scope?.raw||!transferTools.includes(id))return null;
 const vif=id==="5-25",multi=vif||id==="5-3";
 let raw=scope.raw;
 if(multi){
  if(raw.some(x=>!x.campaign_name)||new Set(raw.map(x=>x.campaign_name)).size<2)return null;
  // Native campaign mode accepts campaign_name alone. A constant platform name
  // would collapse all campaigns into one entity.
  const byCampaign=new Map();
  for(const row of raw){
   if(!byCampaign.has(row.campaign_name))byCampaign.set(row.campaign_name,new Map());
   const daily=byCampaign.get(row.campaign_name);
   const item=daily.get(row.date)||{date:row.date,campaign_name:row.campaign_name};
   for(const key of ["cost","installs","actions","clicks","impressions"]){
    if(finite(row[key]))item[key]=(item[key]??0)+row[key];
   }
   daily.set(row.date,item);
  }
  // Missing campaign days must not become zero-spend days in the panel.
  if([...byCampaign.values()].some(d=>d.size!==14))return null;
  raw=[...byCampaign.values()].flatMap(d=>[...d.values()]);
 }
 const data=prepareDatasetForTool({raw,headers:Object.keys(raw[0]),toolId:id,source:"report"});
 const check=executionPreflight(data,id,locale);
 if(check.status==="blocked"||vif&&check.status!=="ready"||
   !vif&&data.mapping.actions!=="actions"&&data.mapping.installs!=="installs")return null;
 return {...data,reportSubset:true,currency:scope.r.currency,importSource:scope.sample?"demo":"csv",fileName:scope.channel+" · 14d"};
}

// Only one stable ad ID. Pool disjoint placements by day, never fabricate installs.
export function adTrend(scope){
 if(scope?.query||!scope?.selected||!scope.a||!scope.code||!scope.rows.every(x=>x.adId===scope.code))return null;
 const keys=new Set();
 for(const x of scope.rows){
  const key=JSON.stringify([x.date,x.segment]);
  if(keys.has(key)||![x.impressions,x.clicks].every(Number.isSafeInteger)||x.clicks<0||x.clicks>x.impressions)return null;
  keys.add(key);
 }
 const raw=scope.days.flatMap(d=>[[d.before,d.a],[d.date,d.b]]).sort(([a],[b])=>a.localeCompare(b))
   .map(([date,x])=>({date,creative_id:scope.code,impressions:x.impressions,clicks:x.clicks}));
 const mapping=Object.fromEntries(Object.keys(raw[0]).map(k=>[k,k]));
 const evidence=buildCreativeQuickSummary({raw,mapping},true);
 return evidence.available?{...evidence,raw}:null;
}

// Supplementary exports supply video measurements only. They never add spend or outcomes.
export function matchVideo(base,extra,t,type="video"){
 const a=base?.source,b=extra?.source;
 if(!a||!b||a.google||b.google||a.key!==b.key||a.currency!==b.currency||a.account!==b.account||
    (a.attribution||"")!==(b.attribution||"")||a.grain!=="daily"||b.grain!=="daily"||
    a.start!==b.start||a.end!==b.end||base.historyRows.length!==extra.historyRows.length)
   throw Error(t("같은 계정·통화·성과·기간과 일별 분류로 받으세요.","Match the account, currency, outcome, dates and daily breakdown."));
 const key=x=>JSON.stringify([x.date,x.campaignId||x.campaign,x.groupId||x.group,x.adId,x.segment||""]);
 const index=new Map(),values=[];
 for(const x of extra.historyRows){
   if(!x.adId||index.has(key(x)))throw Error(t("광고 ID와 날짜·지면별 한 행이 필요해요.","Include ad ID and one row per day and placement."));
   index.set(key(x),x);
 }
 for(const x of base.historyRows){
  const y=index.get(key(x));
  if(!y||["cost","result","impressions","clicks","landing","purchases","revenue","plays","thru"].some(k=>x[k]!=null&&x[k]!==y[k]))
   throw Error(t("광고·지면 또는 일별 실적이 달라요. 기존 파일을 유지합니다.","Ad, placement or daily totals differ. Original data kept."));
  index.delete(key(x));
  if(type==="landing"){
    if(!Number.isSafeInteger(y.landing)||y.landing<0)throw Error(t("랜딩 페이지 조회 수를 확인하세요.","Check landing page views."));
    values.push([String(y.landing)]);
    continue;
   }
   values.push([String(y.plays),String(y.thru)]);
  if(![y.plays,y.thru].every(n=>Number.isSafeInteger(n)&&n>=0))
   throw Error(t("3초 동영상 조회와 ThruPlay 열의 빈칸을 확인하세요.","Check 3-second plays and ThruPlay for missing values."));
 }
 return values;
}
