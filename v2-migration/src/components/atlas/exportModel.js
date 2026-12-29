import {metaHeaders,metaAccountIdentity,objectiveName} from "@/lib/metaReport";
import {parseDateValue} from "@/lib/data-import/normalizeValues";
import {readNumber,ratio} from "@/lib/guidedComparison";
import {addDays} from "@/lib/budgetPlanner/plannerStats";
import {pendingMeta,stats} from "@/lib/metaFirst";
import {inspect} from "./model";

const none=v=>!v||/^(-|—|–|n\/a|없음)$/i.test(v);
const iso=v=>{const d=parseDateValue(v);return d?.grain==="day"&&!d.ambiguous?d.isoDate:null};
const unique=values=>[...new Set(values)];
const rawUnit=field=>field?.match(/\(([a-z]{3})\)$/i)?.[1]?.toUpperCase()||"";
const norm=s=>s.normalize("NFKC").toLowerCase().replace(/[\s_.-]/g,"");
const keyOf=r=>JSON.stringify([r.goal,r.attr]);
const total=row=>row.some((v,i)=>i<4&&/^(total|총계|합계|전체)\s*[:：]/i.test(v.trim()));
function fieldMap(data){
 const f=data.google?.fields||metaHeaders(data.headers);
 if(!f)return null;
 const impressionHeaders=data.headers.filter(h=>/^(impressions?|노출수?)$/.test(norm(h)));
 const names={...f,impressions:f.impressions||(!data.google&&impressionHeaders.length===1?impressionHeaders[0]:""),campaign:f.campaign||f.campaignName,ad:f.ad||f.adName,accountId:f.accountId||f.account,accountName:f.accountName||(!data.google&&f.account)};
 const indices=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,data.headers.indexOf(v)]));
 return {f:names,get:(row,k)=>row[indices[k]]?.trim()||""};
}
function amount(raw,count,at,t){
 if(none(raw))return null;
 const n=readNumber(raw,count);
 if(n===null)throw Error(at+" · "+t("숫자 형식을 확인하세요.","Check numeric formatting."));
 return n;
}
function single(values,t){
 const keys=unique(values);
 if(keys.length>1)throw Error(t("계정 또는 통화가 섞였습니다. 하나씩 내려받으세요.","Export one account and one currency at a time."));
 return keys[0]||"";
}
function summary(rows){
 const x=stats(rows);
 return {...x,count:rows.length,missing:rows.filter(r=>r.result==null).length};
}

// Totals have no daily trajectory. Keep each row's objective and attribution
// separate, never use blended unit costs, and never sum unique reach.
export function exportSnapshot(p,t){
 const data=p?.parsed;
 if(!data||p.sampleUpload)return null;
 const fields=fieldMap(data);
 if(!fields)return null;
 const {f,get}=fields,g=!!data.google;
 if(g&&(f.term||f.keyword||f.group||f.adId||f.ad||f.headline||f.day||!f.campaign))return null;
 if(!g&&(!f.start||!f.end||!f.cost||(!f.campaignName&&!f.campaignId)||f.day))return null;
 const rows=data.records.filter(r=>!total(r));
 if(!rows.length)return null;
 const range=g?data.google.range:{start:iso(get(rows[0],"start")),end:iso(get(rows[0],"end"))};
 if(!g&&(!range.start||!range.end||range.start>=range.end||rows.some(r=>iso(get(r,"start"))!==range.start||iso(get(r,"end"))!==range.end)))return null;
 if(!g&&(f.adId||f.adName)&&!data.headers.some(h=>/^(resulttype|结果类型|결과유형)$/i.test(norm(h)))&&f.result&&f.indicator&&unique(rows.map(r=>get(r,"indicator"))).length===1)return null;
 if(g&&(f.action||f.network&&f.device))return null;
 if(!g&&!["missing","upload"].includes(metaAccountIdentity(data).kind))
  throw Error(t("계정 ID의 중복·누락·혼합을 확인하세요.","Check for duplicate, missing or mixed account IDs."));
 if(!g&&data.headers.filter(h=>/^(resultindicator|resulttype|결과지표|결과표시기|결과유형)$/.test(norm(h))).length>1)
  throw Error(t("성과 기준 열을 한 개만 포함하세요.","Use a single result indicator column."));
 const unit=rawUnit(f.cost);
 const currency=single(rows.map(row=>get(row,"currency").toUpperCase()||unit),t);
 if((unit&&unit!==currency)||currency&&!/^[A-Z]{3}$/.test(currency))throw Error(t("통화 코드를 확인하세요.","Check currency codes."));
 const account=single(rows.map(row=>get(row,"accountId")||get(row,"accountName")),t);
 const keys=new Set();
 const items=rows.map((row,i)=>{
   const getAt=k=>get(row,k);
   const campaign=getAt("campaign")||getAt("campaignId");
   const ad=getAt("ad")||getAt("adId");
   const campaignId=getAt("campaignId"),segment=getAt("device")||getAt("network")||getAt("placement");
   const id=JSON.stringify([campaignId||campaign,segment]);
   if(!campaign||f.campaignId&&!campaignId)throw Error(t("캠페인 이름 또는 ID 누락","Missing campaign name or ID")+" · "+(i+1));
   const key=campaignId&&!ad&&!f.adSet?id:JSON.stringify(row.map(v=>v.trim()));
   if(keys.has(key))throw Error(t("중복 데이터 행","Duplicate data row")+" "+(i+1)+" · "+t("캠페인 ID와 분류를 확인하세요.","Check IDs and breakdowns."));
   keys.add(key);
   const number=(k,count=false)=>amount(getAt(k),count,(i+1)+" · "+f[k],t);
   const cost=number("cost"),impressions=number("impressions",true),clicks=number("clicks",true);
   if(f.cost&&cost==null||impressions===0&&clicks>0)throw Error(t("지출 또는 노출 확인","Check spend and impressions")+" · "+(i+1));
   let goal=g?(f.result?"conversions":f.clicks?"clicks":""):getAt("indicator");
   if(none(goal))goal="";
   const result=goal?(g&&!f.result?clicks:number("result",!g)):null;
   const label=!goal?t("목표 미기재","Unspecified goal"):g?f.result?t("전환","Conversions"):t("클릭","Clicks"):objectiveName(goal,t);
   return {row:i+1,campaign,campaignId,ad,adId:getAt("adId"),adSet:getAt("adSetId")||getAt("adSet"),segment,label,goal,attr:getAt("attribution"),channel:getAt("type"),cost,impressions,clicks,result,cpa:ratio(cost,result),ctr:ratio(clicks,impressions)};
 });
 if(!items.length||items.every(x=>x.cost==null&&x.clicks==null&&x.impressions==null))return null;
 const names=new Map();
 for(const x of items)names.set(x.campaign,(names.get(x.campaign)||0)+1);
 for(const x of items)x.ambiguous=!x.campaignId&&!x.ad&&!f.adSet&&names.get(x.campaign)>1&&!x.segment;
 const grouped=new Map();
 for(const x of items){
   const k=keyOf(x);
   if(!grouped.has(k))grouped.set(k,[]);
   grouped.get(k).push(x);
 }
 const groups=[...grouped.values()].map(set=>{
   const first=set[0];
   const same=!(set.length>1&&/^(reach|도달|adrecalllift)$/i.test(norm(first.goal)));
   const aggregate=summary(set);
   if(!same){aggregate.result=null;aggregate.cpa=null}
   return {goal:first.goal,label:first.label,attr:first.attr,rows:set,summary:aggregate};
 }).sort((a,b)=>(b.summary.cost||0)-(a.summary.cost||0));
 const common=stats(items);
 const {cost,clicks,impressions,ctr,cpm}=common;
 const totals={cost,clicks,impressions,ctr,cpm};
 const basis=cost>0?"cost":impressions>0?"impressions":"clicks";
 const sorted=[...items].sort((a,b)=>((b[basis]??-1)-(a[basis]??-1)));
 const zero=items.filter(x=>x.result===0&&x.cost>0&&x.goal);
 const leading=zero.length&&groups.length===1&&f.result?sorted.find(x=>zero.includes(x)):sorted[0];
 return {g,items,groups,sorted,totals,leading,basis,range,account,currency,missingCost:!f.cost,missingConversion:g&&!f.result,missingClicks:g&&!f.clicks,
  excluded:(data.google?.excluded||0)+data.records.length-items.length};
}

export function dailyRoute(google,t){
 return google?t("Google Ads → 광고 → 분류 → 시간 → 일","Google Ads → Ads → Segment → Time → Day"):t("메타 광고 관리자 → 광고 → 분석 데이터 → 시간 → 일","Meta Ads Manager → Ads → Breakdown → Time → Day");
}
export function nextExportPeriod(snapshot){
 const end=snapshot.range?.end;
 return end?{start:addDays(end,-13),end}:null;
}

// A new daily download replaces a period summary; it is never appended to it.
// A name-only match requires an explicit check, even with matching dates.
export function dailyCandidate(snapshot,item,p,t){
 const data=p.parsed,fields=fieldMap(data);
 const fail=(ko,en)=>{throw Error(t(ko,en))};
 if(item.ambiguous)fail("같은 이름의 캠페인입니다. 첫 파일에 캠페인 ID를 넣어 다시 열어주세요.","Duplicate name. Reopen the first report with campaign IDs.");
 if(!fields||!!data.google!==snapshot.g||p.sampleUpload)fail("같은 매체에서 받은 일별 리포트를 선택하세요.","Choose a daily export from the same network.");
 const {get,f}=fields;
 if(snapshot.account&&data.records.some(r=>(get(r,"accountId")||get(r,"accountName"))&&snapshot.account!==(get(r,"accountId")||get(r,"accountName"))))
  fail("계정이 다릅니다. 원래 계정에서 다시 받으세요.","Different account. Re-export the original account.");
 if(item.campaignId&&!f.campaignId)fail("캠페인 ID 열을 포함하세요.","Add Campaign ID to this export.");
 const scoped=data.records.filter(r=>item.campaignId?get(r,"campaignId")===item.campaignId:get(r,"campaign")===item.campaign);
 if(!scoped.length)fail("선택한 캠페인이 없어요. 캠페인 필터를 확인하세요.","Selected campaign not found. Check campaign filters.");
 if(unique(scoped.map(r=>get(r,"campaignId"))).length>1)fail("같은 이름의 캠페인이 여러 개입니다. 한 캠페인만 받으세요.","More than one campaign shares this name. Export just one.");
 if(!snapshot.g&&item.goal&&scoped.some(r=>get(r,"indicator")!==item.goal))fail("결과 지표가 달라요. 같은 성과 기준을 사용하세요.","Result indicator differs. Export the same objective.");
 if(item.attr&&scoped.some(r=>get(r,"attribution")&&get(r,"attribution")!==item.attr))fail("기여 설정이 다릅니다.","Attribution settings differ.");
 const missingAttr=!!item.attr&&scoped.some(r=>!get(r,"attribution"));
 if(snapshot.g&&!snapshot.missingConversion&&!f.result)fail("전환수 열을 추가하세요.","Include the Conversions column.");
 if(snapshot.account&&scoped.some(r=>!(get(r,"accountId")||get(r,"accountName"))))fail("기존 파일과 동일한 계정 열을 포함하세요.","Include the same account column.");
 const next=pendingMeta({...data,records:scoped},p.basename,t);
 const {view,src}=inspect(next,t);
 if(!view?.pair||src.grain!=="daily"||!view.periods)fail(src?.reason||"같은 캠페인의 일별 14일이 필요합니다.",src?.reason||"Export 14 daily rows for the same campaign.");
 if(snapshot.currency&&src.currency!==snapshot.currency)fail("통화 불일치 · 통화 코드를 포함하세요.","Currency mismatch. Include the currency code.");
 const expected=nextExportPeriod(snapshot);
 if(expected&&expected.end!==view.periods.current.end)fail("마지막 날짜를 "+expected.end+"로 맞춰주세요.","The export must end on "+expected.end+".");
 if(src.groupBy!=="creative"||snapshot.g&&src.level!=="ad")fail("광고 단위로 다시 받으세요. 캠페인 합계로는 광고를 구분할 수 없어요.","Export at ad level. Campaign totals cannot identify individual ads.");
 return {next,count:scoped.length,excluded:data.records.length-scoped.length,period:view.periods,missingAttr,needsName:!item.campaignId||!snapshot.account};
}
