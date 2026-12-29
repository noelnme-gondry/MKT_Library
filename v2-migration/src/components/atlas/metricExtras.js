import {metaHeaders,metaAccountIdentity} from "@/lib/metaReport";
import {readNumber} from "@/lib/guidedComparison";
import {inspect} from "./model";
import {matchVideo} from "./selectionModel";
import {pendingMeta} from "@/lib/metaFirst";

const key=(date,id,placement)=>JSON.stringify([date,id,placement||""]);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clean=v=>v.toLowerCase().replace(/[ _-]+/g,"");
export function missingMeasures(ctx,type){
 const candidates=type==="video"?["plays","thru"]:["landing"];
 return candidates.filter(k=>ctx.g.rows.some(x=>!count(x[k])));
}
export function supplementColumns(ctx,type,t){
 return [t("날짜","Date"),t("광고 ID","Ad ID"),...(ctx.g.rows.some(r=>r.segment)?[t("게재 위치","Placement")]:[]),...missingMeasures(ctx,type).map(k=>({
  plays:t("3초 동영상 조회","3-second video plays"),thru:"ThruPlay",landing:t("랜딩 페이지 조회","Landing page views")
 })[k])];
}

// Metric-only files omit the reporting interval headers. Use the same
// field aliases as the full parser without mutating the uploaded table.
export function extraFields(headers){
 return metaHeaders(headers)||metaHeaders([...headers,"Reporting starts","Reporting ends"]);
}

// A full export has to pass the original, stricter report checks. A metric-only
// export cannot replace attribution, outcomes, spend or any observed measure.
export function matchSupplement(ctx,parsed,type,t){
 const {view,g}=ctx,r=view.source;
 if(r.google||ctx.pending?.sampleUpload||parsed.google||!r.readRecords||!g.rows.length)
  throw Error(t("현재 광고와 같은 Meta 파일을 사용하세요.","Use a Meta file for this report."));
 const {headers,records}=parsed;
 const fail=(ko,en)=>{throw Error(t(ko,en))};
 const account=metaAccountIdentity(parsed);
 if(!["upload","missing"].includes(account.kind))fail("계정 ID가 혼합·누락됐거나 실습 자료입니다.","Mixed, incomplete or sample account.");
 const h=metaHeaders(headers);
 if(h?.cost||h?.result||parsed.mapping?.cost||parsed.mapping?.result){
  const p=pendingMeta(parsed,"supplement",t);
  if(p.sampleUpload)fail("실습 파일은 연결할 수 없어요.","Use your own file.");
  const other=inspect(p,t)?.view;
  const values=matchVideo(view,other,t,type);
  return {values,checked:!!(r.account&&r.attribution),matched:values.length};
 }
 const f=h||extraFields(headers);
 const date=f?.day||(headers.includes(f?.start)&&f.start);
 if(!date||!f.adId||g.rows.some(x=>!x.adId)||g.rows.some(x=>x.segment)&&!f.placement)
  fail("날짜, 광고 ID와 원본의 게재 위치를 포함하세요.","Include date, ad ID and the original placement.");
 const allowed=["start","end","day","adId","accountId","placement","attribution","plays","thru","landing"];
 if(new Set(headers.map(clean)).size!==headers.length||headers.some(name=>!allowed.some(k=>f[k]===name)))
  fail("양식에 있는 열만 넣거나, 지출과 성과가 포함된 원본 전체로 받으세요.","Use the template columns or a complete original export with spend and outcomes.");
 if(missingMeasures(ctx,type).some(k=>!f[k]))fail("필요한 지표를 빠짐없이 넣으세요.","Include every requested metric.");
 const pick=(row,k)=>row[headers.indexOf(f[k])]?.trim();
 const accountCol=r.headers.indexOf(r.fields.accountId),known=accountCol>=0?r.readRecords[0]?.[accountCol]?.trim():null;
 if(account.id&&known&&account.id!==known)fail("계정이 달라요.","Different account.");
 const incoming=new Map();
 for(const row of records){
  const d=row[headers.indexOf(date)].trim(),id=pick(row,"adId"),place=pick(row,"placement");
  if(!d||!id||f.placement&&!place||pick(row,"end")&&pick(row,"end")!==d||pick(row,"start")&&pick(row,"start")!==d)
   fail("빈 ID·지면 또는 일별 집계가 아닌 행을 확인하세요.","Check missing IDs, placements and daily dates.");
  if(f.attribution&&(!pick(row,"attribution")||r.attribution&&pick(row,"attribution")!==r.attribution))
   fail("기여 기준이 달라요.","Attribution mismatch.");
  const k=key(d,id,place);
  if(incoming.has(k))fail(d+" · 광고와 지면이 중복돼요.",d+" · Duplicate ad and placement.");
  incoming.set(k,row);
 }
 const target=new Set(g.rows.map(x=>key(x.date,x.adId,x.segment)));
 if(target.size!==g.rows.length)fail("원본에서 같은 키가 반복됩니다.","Repeated key in the original.");
 const matched=new Set();
 const values=view.historyRows.map(x=>{
  const k=key(x.date,x.adId,x.segment),row=incoming.get(k);
  const fields=type==="video"?["plays","thru"]:["landing"];
  if(!target.has(k))return fields.map(k=>String(x[k]??""));
  if(!row||matched.has(k))fail(x.date+" · 선택한 광고·지면의 행이 없거나 중복됐어요.",x.date+" · Missing or duplicate ad/placement.");
  matched.add(k);
  return fields.map(field=>{
   if(!f[field]&&count(x[field]))return String(x[field]);
   const n=readNumber(pick(row,field),true);
   if(!count(n)||count(x[field])&&n!==x[field])fail(x.date+" · 빈칸, 정수 또는 기존 값과의 차이를 확인하세요.",x.date+" · Check blanks, counts and conflicting values.");
   return String(n);
  });
 });
 if(matched.size!==target.size||incoming.size!==matched.size)
  fail("양식에는 선택한 날짜·광고·지면만 남겨 주세요.","Limit this file to the selected dates, ad and placement.");
 return {values,matched:matched.size,checked:!!(known&&account.id&&f.attribution&&r.attribution)};
}
