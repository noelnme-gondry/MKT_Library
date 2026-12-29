"use client";
import {createContext,useContext,useId,useLayoutEffect,useMemo,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowUpRight,ChartNoAxesCombined,FilePlus2,X} from "lucide-react";
import {useAppStore} from "@/store/useDataStore";
import {localizedTool} from "@/lib/toolConnections";
import {groupForRoute} from "@/lib/toolGroups";
import {publishedToolIds,resolvePathToId} from "@/lib/routeMap";
import {getToolGuide} from "@/utils/toolGuide";
import {useGuided,number,reviewMoney} from "../guided/context";
import {directTools,transferTools,reportSlice,transfer} from "./selectionModel";
import {pairedDays,bridgeKeys,commonId,joinSelection,readSupplement,templateKeys} from "./joinModel";
import {funnelHint,verifyFunnel} from "./funnelHint";
import "./reportFlow.css";

const Flow=createContext(null);
export const useReport=()=>useContext(Flow);

// Borrow the efficiency workspace for this visit. Never replace another project's
// files, or restore an old slice over a newer manual upload.
function lend(project,id,data){
 const s=useAppStore.getState();
 if(s.activeProjectId!==project)return;
 const group=groupForRoute(id),keys=["csvGroups","dashboardFilterGroups","analyzedByGroup","csvClearedByGroup"];
 const previous=Object.fromEntries(keys.map(k=>[k,s[k][group]]));
 const {dashWindowDays,dashboardTab,analysisHandoff}=s;
 s.handoffCsvToRoute(id,data,{scope:{filterState:{},windowDays:7,dashboardTab:"viz"}});
 s.setCurrentRouteId(id);
 return ()=>{
  const state=useAppStore.getState();
  if(state.activeProjectId!==project||state.csvGroups[group]?.raw!==data.raw)return;
  const restore=Object.fromEntries(keys.map(k=>[k,{...state[k],[group]:previous[k]}]));
  if(state.activeDataGroup===group)Object.assign(restore,{csvData:previous.csvGroups,dashboardFilter:previous.dashboardFilterGroups});
  useAppStore.setState({...restore,dashWindowDays,dashboardTab,analysisHandoff});
 };
}
// The tool must mount after both its group and the active mirror have switched.
// Stop listening once mounted, so an explicit replacement in the tool still works.
function BoundVisit({project,target,data,children}){
 const {t}=useGuided();
 const [ready,flag]=useState(null);
 useLayoutEffect(()=>{
  const stop=useAppStore.subscribe(s=>{
   if(s.currentRouteId===target&&s.csvData?.raw===data.raw)flag(data);
  });
  const release=lend(project,target,data);
  stop();
  return release;
 },[data,target,project]);
 return ready===data?children:<div role="status">{t("선택 범위 계산 중","Computing selection")}</div>;
}
export function ReportProvider({children}){
 const {state,t,locale,path,update}=useGuided();
 const {pending:p,atlas}=state;
 const project=useAppStore(s=>s.activeProjectId);
 const [session,set]=useState(null);
 const [guide,show]=useState(null);
 const page=atlas?.page,id=atlas?.id,segment=atlas?.segment,input=atlas?.input;
 const base=useMemo(()=>reportSlice(p,{page,id,segment,input},t),[p,page,id,segment,input,t]);
 const target=resolvePathToId(path);
 const requested=!!base&&session?.project===project&&session?.base===base&&session.ids.includes(target);
 const scope=requested?session.scope:base;
 const [bundle,save]=useState(null);
 const token=scope&&JSON.stringify([scope.code,scope.name,scope.segment,scope.start,scope.end,scope.query]);
 const current=scope&&bundle?.project===project&&bundle.table===scope.table;
 const stored=current?bundle.slices.get(token):null;
 const book=stored&&(!scope.query||stored.query===scope.rows)?stored.items:{};
 const storeBook=items=>{
  const slices=new Map(current?bundle.slices:[]);
  slices.set(token,{items,query:scope.query?scope.rows:null});
  save({project,table:scope.table,slices});
 };
 const native=useMemo(()=>scope?Object.fromEntries(transferTools.map(k=>[k,transfer(scope,k,locale)])):{},[scope,locale]);
 const entries={...native,...Object.fromEntries(Object.entries(book).map(([k,v])=>[k,v.result]))};
 const active=useAppStore(s=>s.csvGroups[groupForRoute(target)]?.raw);
 const data=requested?entries[target]:null;
 const linked=data&&data.raw===active;
 const navigate=(k,next=scope)=>set(old=>({scope:next,base,project,ids:[...(old?.scope===next&&old.project===project?old.ids:[]),k]}));
 const attach=(k,item)=>{
  if(item)storeBook({...book,[k]:item});
  navigate(k);
 };
 const detach=k=>{
  const remaining={...book};delete remaining[k];
  storeBook(remaining);
  if(k===target)set(null);
 };
 const focusMetric=key=>{
  if(scope.query||!key)return;
  const lens=({act:"result",inst:"result",imp:"impressions",impr:"impressions",click:"clicks",cvr:"perClick",cpi:"cpa"})[key]||key;
  if(!Number.isFinite(scope.b?.[lens]))return;
  update({atlas:{...state.atlas,input:scope.table,lens,...(!scope.selected&&["result","cpa","cost","ctr"].includes(lens)?{metric:lens}:{})}});
 };
 const returnToAd=code=>{
  const match=scope.ads?.get(code);
  if(!match)return;
  update({screen:"atlas",atlas:{input:scope.table,id:match,page:"deep",segment:scope.segment||"",day:atlas?.day,lens:"cpa"}});
 };
 const value=scope?{scope,book,attach,detach,returnToAd,focusMetric,active,entries,navigate,linked,show,stage:atlas?.input===p.parsed?atlas:{}}:null;
 return <Flow.Provider value={value}>
 {data?<BoundVisit key={target} {...{project,target,data}}>{children}</BoundVisit>:children}
 {guide&&scope&&<Requirements key={token} id={guide} close={()=>show(null)}/>}
 </Flow.Provider>
}

function origin(id,t,r){
 if(directTools.includes(id))return r.google?t("Google Ads → 광고 → 분류 기준 ‘일’ → CSV","Google Ads → Ads → Segment by day → CSV"):t("Meta 광고 관리자 → 광고 → 분석 기준 ‘일’ → CSV","Meta Ads Manager → Ads → Breakdown by day → CSV");
 if(id.startsWith("5-18-"))return t("주문 관리 또는 앱 분석 → 주별 전체 성과. 각 매체에서 같은 주의 지출을 받아 채널별 열로 합치세요.","Export weekly total outcomes from store or app analytics. Join weekly ad spend by channel.");
 if(["5-32","5-35","5-41"].includes(id))return t("쇼핑몰 주문 관리 → 주문·환불 내역 → 품목별 CSV. ID는 가명으로 바꾸세요.","Store admin → Orders and refunds → Line items CSV. Pseudonymize IDs.");
 if(id==="5-33")return t("GA4·앱 이벤트 내보내기 → 선택한 광고 유입만 필터 → 익명 사용자 ID, 이벤트명, 발생 시각을 CSV로 저장하세요.","Export GA4 or app events for this ad with anonymous user IDs, event names and timestamps.");
 if(["5-20","5-28"].includes(id))return t("앱·웹 이벤트 로그 또는 구독 관리 → 사용자별 이벤트·해지 시각 내보내기. 익명 ID 사용.","Export timestamped events or cancellations from app, web or subscription logs with anonymous IDs.");
 if(["5-34","5-37","5-40","5-4","5-23"].includes(id))return t("실험 도구 → 배정 내역과 결과 CSV. 실제 대조군이 필요해요. 광고 두 개를 임의로 나누지 마세요.","Experiment platform → allocation and outcomes CSV. Use an actual control group, not two arbitrary ads.");
 const where={
 "9-6":t("앱 측정 도구에서 일별 소재 설치 수를 받으세요. 노출·클릭·지출은 원본에서 가져옵니다.","Export installs per creative and day. We bring impressions, clicks and spend from the report."),
 "9-1":t("광고별 성과 CSV에 소재 제작표의 속성 열을 연결하세요. 예를 들어 첫 장면에 상품이 보이면 1, 아니면 0.","Join ad results to creative tags, e.g. product shown in the opening frame (1 or 0)."),
 "5-3":t("광고 관리자 → 캠페인 → 일별 지출·전환 CSV. 여러 채널의 장기 이력을 같은 통화로 맞추세요.","Ads manager → Campaigns → daily cost and conversions. Use longer histories across channels in one currency."),
 "5-25":t("광고 관리자 → 캠페인별 일 지출. 비교할 캠페인을 두 개 이상 포함하세요.","Ads manager → daily spend for two or more campaigns."),
 "5-24":t("브랜드 캠페인 집행 일정과 일별 전체 성과를 날짜로 연결하세요.","Join the brand campaign calendar to daily business outcomes."),
 "5-26":t("Apple Ads → 검색어 보고서. Google 검색어와 구분하세요.","Apple Ads → Search terms report, separate from Google Ads."),
 "5-27":t("App Store Connect → 앱 분석 → 유입 소스별 일일 내보내기","App Store Connect → App Analytics → daily export by acquisition source"),
 "5-29":t("분석 도구 → 기간별 세그먼트 인원. 중복 없는 모수를 확인하세요.","Analytics → unique audience counts by period and segment."),
 "5-30":t("AppsFlyer → 원시 데이터 → 설치와 기여 접점 CSV. ID는 가명 처리하세요.","AppsFlyer → Raw data → installs and contributing touches. Pseudonymize IDs."),
 "5-36":t("주문·앱 분석 → 지역별 일일 성과. 실험 지역과 비교 지역을 함께 받으세요.","Store or app → daily results by region for both test and comparison areas."),
 "5-38":t("CRM → 영업 기회 → 단계 변경 이력 내보내기","CRM → Opportunities → stage history export"),
 "5-39":t("설문 도구 → 선택형 가격 조사 원본 → 선택지별 CSV","Survey platform → choice survey → one row per alternative"),
 "5-42":t("미디어 리포트 → 빈도별 순도달 분포. 평균 빈도만으로는 알 수 없어요.","Media reporting → unique reach by exact frequency. Average frequency is insufficient."),
 "5-43":t("광고 보고서 → 무효 클릭 열을 추가해 일별 CSV. 제공하지 않으면 별도 검증 자료가 필요해요.","Export daily invalid clicks with ad metrics or use a verified traffic-quality log.")
 };
 return where[id];
}

function PairedChart({data}){
 const {scope:s}=useReport();
 const {t}=useGuided();
 const [day,choose]=useState("");
 const rows=useMemo(()=>pairedDays(data),[data]);
 if(!rows.length)return null;
 const point=rows.find(x=>x.day===day)||rows.at(-1);
 const max=k=>Math.max(...rows.map(x=>Number.isFinite(x[k])?x[k]:0),1);
 const cash=max("cost"),peak=max("installs");
 const value=x=>x.day+" · "+reviewMoney(x.cost,s.r.currency)+" / "+(Number.isFinite(x.installs)?number(x.installs):"—");
 return <section className="rfTwin" aria-label={t("같은 날짜로 비교","Compare on the same date")}>
 <div><b>{s.channel} {t("광고비","spend")}</b><b>{data.proof.store} {t("설치","installs")}</b></div>
 <div role="group" aria-label={t("날짜 선택","Select a day")}>{rows.map((x,i)=><button key={x.day} type="button" title={value(x)} aria-label={value(x)} tabIndex={point===x?0:-1}
 aria-pressed={point===x} onClick={()=>choose(x.day)} onFocus={()=>choose(x.day)} onKeyDown={e=>stepDay(e,i,rows.length)}>
 <i style={{height:x.cost?Math.max(3,100*x.cost/cash)+"%":1}}/>
 <i data-gap={!Number.isFinite(x.installs)} style={{height:x.installs?Math.max(3,100*x.installs/peak)+"%":1}}/>
 </button>)}</div>
 <div><output>{value(point)}</output><small>{t("각 지표별 눈금 · 귀속 미확인","Separate scales · attribution unknown")}</small></div>
 </section>
}
function stepDay(e,i,n){
 const next={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:n-1}[e.key];
 if(next==null)return;
 e.preventDefault();
 e.currentTarget.parentNode.children[Math.max(0,Math.min(next,n-1))].focus();
}
function MatchChart({proof:p}){
 const {scope:s}=useReport();
 const {t}=useGuided();
 const [focus,select]=useState(null);
 const a=p.alignment;
 if(!a)return null;
 const peak=Math.max(...a.points.map(x=>x.count||0),1);
 const point=a.points.find(x=>x.day===focus)||a.points.filter(x=>x.count).at(-1);
 const summary=x=>x.day+" · "+reviewMoney(x.cost,s.r.currency)+" / "+(x.count?number(x.count)+t("행"," rows"):t("자료 없음","Missing"));
 return <div className="rfChart">
 <div>{a.start} – {a.end}　{t("겹침 ","Overlap ")}{a.dates}{a.label}</div>
 {point&&<><div className="rfBars" role="group" aria-label={t("원본 지출과 추가 CSV의 일별 행 수","Daily ad spend and additional CSV rows")}>
 {a.points.map((x,i)=><button key={x.day} type="button" tabIndex={x===point?0:-1}
 title={summary(x)} aria-label={summary(x)} onKeyDown={e=>stepDay(e,i,a.points.length)} aria-pressed={x===point}
 onClick={()=>select(x.day)} onFocus={()=>select(x.day)}><i style={{height:x.count?Math.max(8,x.count/peak*100)+"%":3}} data-gap={!x.count}/></button>)}
 </div>
 <div aria-live="polite">{t("광고비 / 추가 자료　","Spend / file　")}{summary(point)}</div></>}
 </div>
}
function ConnectionBadge({data,edit}){
 const {t}=useGuided(),p=data.proof;
 return <div className="rfBadge" data-join-evidence="">
 <strong>{p.reference?t("기간·맥락 비교","Context only"):p.filled?t("지출 대조","Spend reconciled"):t("ID 연결","ID match")}</strong>
 <span>{p.keys.join(" × ")}　{number(p.matched)} / {number(p.total)}{t("행"," rows")}{p.peer&&p.total!==p.matched?t(" · 비교군 포함"," · peers retained"):""}</span>
 {p.filled>0&&<span>{p.filled}{t("개 시점 · 원본 지출 사용",p.filled===1?" period · report spend":" periods · report spend")}</span>}
 {p.alignment&&edit&&<span>{p.alignment.start} – {p.alignment.end} · {t("겹침 ","Overlap ")}{p.alignment.dates}{p.alignment.label}</span>}
 {p.reference&&<span>{t("개별 광고에 귀속하지 않음","No ad attribution")}</span>}
 {p.segment&&<span>{t("지면 미구분","No placement split")}</span>}
 {edit&&<button type="button" onClick={edit}>{t("자료 변경","Change file")}</button>}
 </div>
}

function Connector({id,close,origin,reuse,fixed}){
 const {locale,t,href}=useGuided();
 const {scope:s,book,attach,entries,detach}=useReport();
 const tool=localizedTool(id,locale);
 const [data,set]=useState(reuse?.file||null),[lookup,map]=useState(reuse?.lookup||null),[agreed,agree]=useState(false);
 const [error,fail]=useState(""),[loading,load]=useState(false),job=useRef(0);
 const notice=useRef(null);
 useLayoutEffect(()=>{
  if(!loading&&(data||error))notice.current?.scrollIntoView({block:"nearest",behavior:"instant"});
 },[data,error,loading,agreed,lookup]);
 const previous=book[id];
 const initial=Object.entries(book).find(([k])=>groupForRoute(k)===groupForRoute(id));
 const calc=useMemo(()=>{
  if(!data)return {};
  try{return {result:joinSelection(s,id,data,lookup,locale)}}catch(e){return {issue:e.message}}
 },[s,id,data,lookup,locale]);
 const {result,issue}=calc;
 const hint=useMemo(()=>fixed&&id==="5-33"&&result?funnelHint(result,t):null,[fixed,id,result,t]);
 const [edits,edit]=useState(null);
 const options=edits?.source===result&&result?edits.options:hint?.options;
 const block=hint?verifyFunnel(hint,options,t):"";
 const revise=patch=>{agree(false);edit({source:result,options:{...options,...patch}})};
 const verified=result&&!loading&&!error&&!block&&(!(result.proof.confirm||hint)||agreed);
 const accepted=hint&&verified?{...result,atlasFunnel:options}:result;
 function apply(rows,via=null){set(rows);map(via);fail("");agree(false)}
 const read=async (event,bridge=false)=>{
  const file=event.target.files?.[0];if(!file)return;
  event.target.value="";
  const key=++job.current;load(true);fail("");agree(false);
  try{
   const rows=await readSupplement(file,t);
   if(key===job.current)apply(bridge?data:rows,bridge?rows:null);
  }catch(e){if(key===job.current)fail(e.message||t("파일을 읽지 못했어요.","Cannot read this file."))}
  finally{if(key===job.current)load(false)}
 };
 const keys=[...(s.query?["anchor_query"]:[]),...templateKeys(id)].filter(k=>!s.query||k!=="ad_id"||s.rows.every(x=>x.adId)),code=keys.join(",");
 const bridge=data&&!Object.hasOwn(data[0],"ad_id")&&bridgeKeys.find(k=>Object.hasOwn(data[0],k));
 const saved=bridge&&Object.values(book).find(v=>v.file[0].ad_id&&commonId(data,v.file));
 const guide=getToolGuide(id==="9-6"?"5-6":id,locale);
 const header=keys.length<=5?keys.join(" · "):keys.slice(0,4).join(" · ")+" +"+(keys.length-4);
 const needsMarket=id==="5-26"||id==="5-27";
 return <>
 <div className="rfTrail">{[s.channel,s.name,s.code,s.segment,s.start+" – "+s.end].filter(Boolean).join(" · ")}</div>
 {s.sample||!s.raw?<><p>{s.reason||t("내 광고 파일에서 연결할 대상을 선택하세요.","Select your own ad to connect a file.")}</p><Link href={href("/")} onNavigate={close}>{t("원본 열기","Open report")}<ArrowLeft size={16}/></Link></>:
 <>{entries[id]&&!previous&&<Link data-use-report={id} href={tool.href} onNavigate={()=>{attach(id);close()}}>{t("기존 자료로 바로 분석","Run on selection")}<ArrowUpRight size={17}/></Link>}
 {(!directTools.includes(id))&&<>
 {!data?<p>{origin(id,t,s.r)}</p>:<small className="rfSelectHint">{t("원본과 비교","Match to report")}</small>}
 <label className="rfPicker"><FilePlus2 size={20}/>{data||previous?t("다른 CSV 열기","Replace CSV"):t("추가 CSV 열기","Add CSV")}
 <input type="file" data-attach={id} accept=".csv,.tsv,.txt" disabled={loading} onChange={e=>read(e)}/></label>
 {initial&&!data&&<button className="rfReuse" disabled={loading} onClick={()=>apply(initial[1].file,initial[1].lookup)}>{t("다시 쓰기","Reuse")} · {localizedTool(initial[0],locale).title} · {initial[1].file.length}{t("행"," rows")}</button>}
 <div className="rfGuide">
 <details><summary>{t("필요한 열","Columns")}</summary><section>{guide?.needs?.filter(x=>x.required).map((x,i)=><span key={i}>{x.label}</span>)}</section><code>{code}</code></details>
 <a download={"link-"+id+".csv"} href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\ufeff"+code+"\r\n")}>{t("빈 양식 ↓","Template ↓")}</a>
 </div>
 {!data&&<small>{header}</small>}
 {bridge&&!needsMarket&&<div className="rfBridge">
 <small>{lookup?t("연결표","Lookup"):t("광고별로 좁히려면 연결표 추가","For ad matching, add a lookup")} · {bridge} + ad_id</small>
 {saved&&!lookup&&<button className="rfReuse" disabled={loading} onClick={()=>apply(data,saved.file)}>{t("이미 연결한 ID 사용","Use linked IDs")}</button>}
 <label className="rfPicker">{t("연결표 CSV 열기","Open lookup CSV")}<input type="file" data-lookup="" accept=".csv,.tsv" disabled={loading} onChange={e=>read(e,true)}/></label>
 {lookup&&<button className="rfReuse" disabled={loading} onClick={()=>apply(data)}>{t("연결표 빼기","Remove lookup")}</button>}
 </div>}
 <div ref={notice} className="rfNotice"><div aria-live="polite">
 {loading?<p>{t("대조 중…","Checking…")}</p>:error||issue?<p className="rfWarn" role="alert">{error||issue}</p>:result?<><ConnectionBadge data={result}/><MatchChart proof={result.proof}/></>:null}
 </div>
 {hint&&!loading&&!error&&<>
 {options&&<div className="lensSetup">
 <label>{t("관측한 순서 · 한 줄에 한 단계","Observed order · one event per line")}<textarea data-steps="" rows="3" value={options.steps} onChange={e=>revise({steps:e.target.value,returnEvent:e.target.value.split(/[,\n]/)[0].trim()})}/></label>
 <label>{t("관측 완료일 (UTC)","Last complete day (UTC)")}<input data-end="" type="date" value={options.observationEnd} onChange={e=>revise({observationEnd:e.target.value})}/></label>
 <small>{t("마지막 이벤트 날짜를 제안했어요. 시작 후 7일 · 재방문 기준 ","Suggested last event date. 7-day window · return event ")}{options.returnEvent}</small>
 </div>}
 {block&&<p role="alert" className="rfWarn">{block}</p>}
 </>}
 {result&&!loading&&!error&&!block&&(result.proof.confirm||hint)&&<label className="rfAgree"><input type="checkbox" checked={agreed} onChange={e=>agree(e.target.checked)}/>
 <span>{hint&&t("단계와 관측 완료일을 확인했어요. ","I verified the steps and last complete date. ")}{result.proof.singleAd?t("이 파일은 선택한 광고와 지면만 포함합니다.","This file covers only the selected ad and placement."):result.proof.alignment?.dates===0?t("시점이 달라요. 같은 기간의 성과로 해석하지 않겠습니다.","Periods differ. Compare as separate time windows."):result.proof.reference?t("광고별 귀속 없이 별도 집단의 결과로 비교합니다.","Compare separately without ad attribution."):result.proof.segment?t("지면 열이 없습니다. 선택한 지면에 해당하는 자료입니다.","No placement column. This export covers the selected placement."):t("원본과 같은 집계 범위입니다.","I checked that the scopes agree.")}</span></label>}
 {verified&&<Link data-apply={id} href={tool.href} onNavigate={()=>{attach(id,{result:accepted,file:data,lookup});close()}}>{t("연결하고 분석하기","Connect and analyze")}<ArrowUpRight size={17}/></Link>}
 </div>
 {previous&&<button type="button" className="rfReuse" onClick={()=>{detach(id);close()}}>{t("이 도구 연결 해제","Disconnect here")}</button>}
 <small className="rfPrivacy">{t("이 탭에서만 사용 · 새로고침하면 해제","This tab only · cleared on reload")}</small>
 </>}
 </>}
 </>
}

function Requirements({id,close}){
 const {t,locale}=useGuided();
 const fixed=typeof id==="object";
 const [tool,choose]=useState(fixed?id.id:id);
 const dialog=useRef(null),title=useId();
 useLayoutEffect(()=>{const node=dialog.current;node.showModal();return ()=>node.close()},[]);
 const tools=publishedToolIds();
 function selectTool(event){
  const next=tools.find(id=>id===event.currentTarget.value);
  if(next)choose(next);
 }
 return <dialog ref={dialog} className="rfDialog" aria-labelledby={title} onCancel={close}>
 <button type="button" onClick={close} aria-label={t("닫기","Close")}><X size={20}/></button>
 <h2 id={title}>{fixed?localizedTool(tool,locale).title:<>{t("분석 연결","Connect data")} <small>{tools.length}</small></>}</h2>
 {!fixed&&<select value={tool} aria-label={t("분석 선택","Choose analysis")} onChange={selectTool}>
 {tools.map(k=><option value={k} key={k}>{localizedTool(k,locale).title}</option>)}</select>}
 <Connector key={tool} id={tool} close={close} origin={origin} fixed={fixed} reuse={fixed?id.reuse:null}/>
 </dialog>
}
export function ReportLink({id,compact,entry,onOpen,children,slice,short}){
 const {locale,t}=useGuided();
 const flow=useReport();
 if(!flow)return children;
 const tool=localizedTool(id,locale),ok=!!flow.entries[id];
 const shortName={"5-2":t("지표별","Metrics"),"5-21":t("단가 분해","Drivers"),"5-31":t("운영안","Planner"),"5-25":t("지출 중복","Overlap"),"5-3":t("배분안","Budget")}[id];
 const label=short&&shortName?shortName:compact?(ok?flow.scope.sample?t("예시 유지","Sample"):t("내 자료","Use CSV"):t("CSV 연결","Add CSV")):slice?t("이 검색어만 분석","Explore this term"):tool.title;
 const common={className:compact?"vaJump rfCompact":"rfAction","data-viz-entry":compact?id:undefined,"data-shelf-entry":entry?id:undefined,
  "aria-label":(slice?label:short?label+" · "+tool.title:tool.title)+" · "+(ok?flow.scope.sample?t("같은 예시","Same example"):t("내 자료로 분석","Analyze selection"):t("CSV 연결","Connect data"))};
 return ok?<Link {...common} data-use-report={id} data-query-link={slice?"":undefined} href={tool.href} onNavigate={()=>{onOpen?.();flow.navigate(id,slice)}}><ChartNoAxesCombined size={16}/>{label}{!compact&&<ArrowUpRight size={15}/>}</Link>:
 <button {...common} type="button" data-needs={id} aria-haspopup="dialog" onClick={()=>flow.show(id)}><FilePlus2 size={16}/>{label}</button>;
}
export function SelectionBanner(){
 const {t,href}=useGuided(),flow=useReport();
 if(!flow)return null;
 const {scope:s}=flow;
 const current=Object.entries(flow.book).find(([,entry])=>entry.result.raw===flow.active);
 return <div className="rfScope" data-report-selection="">
 <Link href={href("/")}><ArrowLeft size={16}/>{t("원본 그래프","Back to chart")}</Link>
 <div><strong>{[s.sample?t("예시","Sample"):t("내 자료","My data"),s.channel,s.name,s.code,s.segment].filter(Boolean).join(" · ")}</strong>
 <small>{s.start} – {s.end}{s.a?" · "+t("전주 → 최근 7일","Prior → latest week"):""}</small></div>
 {s.a&&<div className="rfTotals"><strong>{s.r.label}　{number(s.a.result,3)} → {number(s.b.result,3)}</strong>
 <small>{reviewMoney(s.a.cpa,s.r.currency)} → {reviewMoney(s.b.cpa,s.r.currency)}</small></div>}
 {current&&flow.linked&&current[1].result.proof.store&&<PairedChart data={current[1].result}/>}
 {current&&flow.linked&&<ConnectionBadge data={current[1].result} edit={()=>flow.show(current[0])}/>}
 </div>
}
export function MoreWithReport({except}){
 const {t,locale}=useGuided(),flow=useReport();
 if(!flow)return null;
 const links=transferTools.filter(k=>k!==except&&(directTools.includes(k)||flow.entries[k]));
 const extra=Object.keys(flow.book).filter(k=>k!==except&&!links.includes(k));
 const seed=except==="9-6"||flow.scope.r.google||flow.stage.lens==="clicks"?"5-43":"9-6";
 return <details className="lensLibrary"><summary>{t("다른 분석 보기","Other analyses")} · {publishedToolIds().length}</summary><div className={"rfMore"+(!except?" rfTop":"")}>
 <strong>{flow.scope.reason||t("이 선택에서 더 보기","Explore selection")}</strong>
 {links.map(id=><ReportLink key={id} id={id} short={!except}/>)}
 <button type="button" className="rfAction rfJoin" data-connect="" aria-haspopup="dialog" onClick={()=>flow.show(seed)}><FilePlus2 size={17}/>{t("도구 직접 선택","Choose a tool")}</button>
 {extra.length>0&&<div className="rfResume"><small>{t("연결됨","Linked")}</small>{extra.slice(-3).map(k=><Link key={k} data-resume-tool={k} href={localizedTool(k,locale).href} onNavigate={()=>flow.navigate(k)}><ChartNoAxesCombined size={16}/>{localizedTool(k,locale).title}</Link>)}</div>}
 </div></details>
}

// Use the existing connection graph. A shared storage group is only a hint:
// re-run the target tool’s field checks, then ask for any required attestation.
export function GuidedNext({id,candidates,item,value}){
 const flow=useReport(),{t,locale,href}=useGuided();
 const {scope:s,book,entries}=flow;
 const choices=candidates.filter(x=>x.id!==id);
 const current=book[id];
 const reuse=(()=>{
  if(!current)return null;
  for(const next of choices){
   if(!next.isSameData||entries[next.id])continue;
   try{
    const result=joinSelection(s,next.id,current.file,current.lookup,locale);
    return {id:next.id,result,file:current.file,lookup:current.lookup};
   }catch{/* A different schema still needs its own export. */}
  }
  return null;
 })();
 if(id==="5-2"&&s.selected&&!s.query&&item.driver){
  const label=item.driver==="ctr"?(s.r.google?t("클릭률 점검","Explore CTR"):t("소재 반응 확인","Check ad response")):
   ["perClick","cvr"].includes(item.driver)?t("클릭 이후 확인","Trace post-click behavior"):t("이 지표 더 보기","Explore this metric");
  return <div className="lensNext"><small>{item.label} · {value}</small>
  <Link className="vaDive" data-explore-metric={item.driver} href={href("/")} onNavigate={()=>flow.focusMetric(item.driver)}>{label}<ArrowUpRight size={15}/></Link></div>
 }
 const next=choices.find(x=>x.id===reuse?.id)||choices.find(x=>x.isSameData&&book[x.id])||choices[0];
 if(!next||s.sample&&!entries[next.id])return null;
 const target=next.id,ready=entries[target],same=target===reuse?.id;
 const tool=localizedTool(target,locale);
 const action=ready?t("연결된 자료로 보기","Use linked data"):same?t("같은 파일로 확인","Reuse this file"):t("필요한 CSV 연결","Connect required CSV");
 return <div className="lensNext" data-recommended={target}>
 <small>{item.label} · {value}</small>
 <b>{tool.question}</b>
 {ready?<ReportLink id={target}/>:same&&!reuse.result.proof.confirm?
 <Link href={tool.href} className="vaDive" onNavigate={()=>flow.attach(target,reuse)}>{action}<ArrowUpRight size={15}/></Link>:
 <button type="button" data-recommend-file={target} className="vaDive" aria-haspopup="dialog" onClick={()=>flow.show({id:target,reuse:same?reuse:null})}>{action}<ArrowUpRight size={15}/></button>}
 </div>
}
