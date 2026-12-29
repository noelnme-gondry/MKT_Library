"use client";
import {decisionRow,unitKind} from "./decisionModel";
import {CostReview,OrderCheck} from "./OrderCheck";
import {useLayoutEffect,useRef,useState,useMemo} from "react";
import {FileUp,ChevronRight,ArrowRight,ArrowDown,CalendarDays} from "lucide-react";
import {DiscoveryPanel,LimitedInsight} from "./DiscoveryPanel";
import {discoverReport} from "./reportDiscovery";
import {useLab} from "../guided/labState";
import {OriginLink} from "../guided/Intake";
import {AD_ACCEPT,readAdFile} from "@/lib/adTable";
import {pendingMeta} from "@/lib/metaFirst";
import {dailyCandidate,nextExportPeriod,dailyRoute} from "./exportModel";

const n=(v,places=2)=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:v!==0&&Math.abs(v)<.01?8:places}):"—";
const pct=(v,k=1)=>Number.isFinite(v)?n(v*100,k)+"%":"—";
const dates=r=>r?.start&&r.end?r.start+" – "+r.end:"";
function jump(ref,origin=document.activeElement){
 requestAnimationFrame(()=>{
  const current=document.activeElement;
  if(current!==origin&&current!==document.body)return;
  ref.current?.focus({preventScroll:true});
  ref.current?.scrollIntoView({block:"nearest",behavior:"instant"});
 });
}
export function ExportView({snapshot:s,load,busy,error,read,advanced}){
 const {t,locale}=useLab();
 const {groups,totals,basis,g,range,currency}=s;
 const finding=useMemo(()=>discoverReport(s),[s]);
 const choice=decisionRow(s,finding);
 const [confirmed,confirm]=useState(false);
 const [item,select]=useState(choice||finding.item),[more,expand]=useState(false);
 const [evidence,setEvidence]=useState(null);
 const [preview,previewOf]=useState(null),[issue,warn]=useState(""),[checking,check]=useState(false);
 const heading=useRef(null);
 const ticket=useRef(0),detail=useRef(null),list=useRef(null),top=useRef(null),daily=useRef(null),decision=useRef(null);
 useLayoutEffect(()=>{
   // On an article handoff the upload trigger has unmounted. Preserve
   // any focus already placed by the user or the history navigator.
   if(document.activeElement===document.body)heading.current?.focus({preventScroll:true});
   const pendingReads=ticket;
   return ()=>{pendingReads.current++};
 },[]);
 const area=groups.find(x=>x.rows.includes(item));
 const full=groups.length>1;
 const members=s.sorted.filter(x=>x.attr===area.attr&&x.goal===area.goal);
 const bySpend=basis==="cost",low=finding.kind==="zero";
 const value=v=>v==null?"—":(currency?currency+" ":"")+n(v);
 const metric=v=>bySpend?value(v):n(v);
 const weight=totals[basis];
 const title=bySpend?t("지출","Spend"):basis==="impressions"?t("노출","Impressions"):t("클릭","Clicks");

 const period=nextExportPeriod(s);
 const asset=s.items.some(x=>x.ad);
 const missing=s.items.filter(x=>x.result===null).length;
 const click=(x,group,source=null)=>{
  setEvidence(source);
  ticket.current++;warn("");check(false);previewOf(null);if(area.goal!==x.goal||area.attr!==x.attr)expand(false);
  select(x);jump(group&&group.rows.length>1?list:detail);
 };
 const replace=files=>{if(!files?.length)return;ticket.current++;check(false);previewOf(null);warn("");read(Array.from(files))};
 async function link(file){
   if(!file)return;
   const current=++ticket.current,origin=document.activeElement;
   previewOf(null);warn("");check(true);
   try{
    const p=pendingMeta(await readAdFile(file,locale),file.name,t);
    if(current!==ticket.current)return;
    const candidate=dailyCandidate(s,item,p,t);
    previewOf(candidate);
   }catch(e){if(current===ticket.current)warn(e.message)}
   finally{if(current===ticket.current){check(false);jump(decision,origin)}}
 }
 function bar(x,amount,group){
   const selected=group?area===group:item===x;
   const w=weight>0&&amount!=null?amount/weight:0;
   return <button key={x.row} data-goal={group?x.row:undefined} data-export-row={!group?x.row:undefined} aria-pressed={selected} className="xpBar" onClick={()=>click(x,group)}>
    <span><b>{group?x.label:x.ad||x.campaign}</b><strong>{amount!=null&&weight>0?pct(w):"—"}</strong></span>
    <i aria-hidden="true"><i style={{width:(100*w)+"%"}}/></i>
    <span><small>{group?(group.rows.length===1?x.campaign:group.rows.length+t("행"," rows"))+(groups.some(y=>y!==group&&y.label===x.label)?" · "+x.attr:""):x.ambiguous?"#"+x.row:x.segment||x.channel||x.label}</small>
    <small>{metric(amount)}</small></span>
   </button>
 }
 return <main className="atlasDesk xp" id="main-content" data-intake-kind={g?"google":"meta"} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();replace(e.dataTransfer.files)}}>
 <div className="toolbar"><OriginLink short/><input hidden type="file" ref={top} accept={AD_ACCEPT} onChange={e=>{replace(e.target.files);e.target.value=""}}/>
 <button className="textBtn" data-upload="" onClick={()=>top.current.click()}><FileUp size={17}/>{busy?t("읽는 중","Reading"):t("파일 바꾸기","Replace file")}</button></div>
 {error&&<div tabIndex={-1} role="alert" id="atlasError" className="attention">{error} {t("이전 파일 유지","File retained")}</div>}
 <div className="source"><b>{g?"Google Ads":"Meta"}</b><span>{dates(range)||t("날짜 미기재","Undated")} · {t("기간 합계","Period totals")}</span></div>
 {confirmed&&<button type="button" className="textBtn" onClick={()=>{confirm(false);jump(heading)}}>{t("개별 목표로 돌아가기","Return to individual target")}</button>}
 {choice&&!confirmed?<CostReview {...{s,row:choice,t,heading}} select={x=>click(x.anchor,null,x)}
 spread={finding.left&&finding.right&&finding.kind!=="zero"?finding:null} compare={()=>{confirm(true);jump(heading)}}/>:
 finding.left&&confirmed?<DiscoveryPanel snapshot={s} finding={finding} heading={heading} select={x=>click(x.anchor,null,x)}/>:
 <LimitedInsight s={s} d={finding} t={t} heading={heading} select={x=>click(x.anchor,null,x)}/>}
 <div className="xpLine"><span>{n(s.items.length)}{t("행"," rows")}{s.excluded?" · "+t("합계 "+s.excluded+"행 제외",s.excluded+" total rows excluded"):""}</span>
 {low?<span>{t("전환 집계 지연과 캠페인 목표를 먼저 확인하세요.","Check reporting delay and campaign objectives first.")}</span>:
 full?<span>{t("목표·기여 설정이 다르면 단가도 따로 봅니다.","Unit costs are split by objective and attribution.")}</span>:null}
 {s.missingCost&&<span>{t("비용 열 없음 · 단가 계산 보류","Cost missing · no unit cost")}</span>}
 {s.missingClicks&&<span>{t("클릭수 열 없음 · 상호작용과 구분","Clicks missing · interactions are a separate metric")}</span>}
 {s.missingConversion&&<span>{t("전환수 열 없음 · 클릭 기준","Conversions missing · showing clicks")}</span>}
 {s.items.some(x=>x.ambiguous)&&<span>{t("이름 중복 · 행별 표시","Repeated names · rows kept separate")}</span>}
 {missing>0&&<span>{t("목표·결과 미상 "+n(missing)+"행 · 0건과 구분",n(missing)+" rows lack a goal or result · excluded from outcome totals")}</span>}</div>
 <div className="xpGrid">
 <section>
 <div className="xpCap"><h2>{full?t("목표별","By goal"):asset?t("광고 행별","Ad rows"):t("캠페인별","By campaign")} · {title}</h2><b>{metric(weight)}</b></div>
 {full?groups.map(y=>bar(s.sorted.find(x=>x.attr===y.attr&&x.goal===y.goal),y.summary[basis],y)):null}
 {full&&members.length>1&&<div tabIndex={-1} ref={list} className="xpCap xpSub"><h3>{area.label}</h3><small>{t("전체 대비","% of total")}</small></div>}
 {(!full||members.length>1)&&members.slice(0,more?undefined:full?3:6).map(x=>bar(x,x[basis]))}
 {members.length>(full?3:6)&&<button className="textBtn" onClick={()=>expand(!more)}>{more?t("접기","Collapse"):t(members.length+"행 전부 보기","All "+members.length+" rows")} <ArrowDown size={14}/></button>}
 </section>
 <section className="xpEvidence" ref={detail} tabIndex={-1} aria-label={t("선택한 행의 근거","Selected row details")}>
 {evidence?.rows.length>1&&<div className="rdRaw">
 <b>{evidence.name} · {evidence.rows.length}{t("행 합계"," rows")}</b>
 <span>{value(evidence.cost)} · {item.label} {n(evidence.result)}</span>
 <small>{t("지출이 큰 행부터 보기","Rows by spend")}</small>
 <div>{[...evidence.rows].sort((a,b)=>b.cost-a.cost).map(r=><button type="button" className="textBtn" key={r.row} aria-pressed={item===r} onClick={()=>click(r,null,evidence)}>#{r.row} · {n(r.cost)}</button>)}</div>
 </div>}
 <div className="xpMeta"><span>{item.channel||item.label}</span><span>#{item.row}</span></div>
 <h2>{item.campaign}</h2>
 {item.ad&&<p>{item.ad}</p>}
 {item.segment&&<small>{item.segment}</small>}
 <dl className="xpNumbers" data-kpi="">
 {[[t("지출","Spend"),value(item.cost)],[item.label,n(item.result)],[t("건당 비용","Unit cost"),value(item.cpa)],[t("노출","Impressions"),n(item.impressions)],[g?t("클릭","Clicks"):t("링크 클릭","Link clicks"),n(item.clicks)],[g?"CTR":t("링크 CTR","Link CTR"),pct(item.ctr,3)]].map(([a,b],i)=><div key={i}><dt>{a}</dt><dd>{b}</dd></div>)}
 </dl>
 {item!==choice&&unitKind(s,item)&&!item.ambiguous&&<OrderCheck key={item.row} compact row={item} orders={unitKind(s,item)==="orders"} unit={currency} t={t}/>}
 {item.result===0&&<small>{t("성과 0건 · 건당 비용을 구할 수 없어요.","Zero outcomes · unit cost cannot be calculated.")}</small>}
 <div className="xpGuide" onDrop={e=>{
   e.preventDefault();e.stopPropagation();
   if(e.dataTransfer.files.length!==1||item.ambiguous||busy){warn(t("일별 자료를 한 개씩 선택하세요.","Select one daily file."));return}
   link(e.dataTransfer.files[0]);
 }}>
 {item.ambiguous?<p role="status">{t("같은 이름의 캠페인을 합치지 않았어요. 캠페인 ID 열을 추가해 첫 파일을 다시 열어 주세요.","Names repeat. These rows are separate. Reopen this file with campaign IDs.")}</p>:<>
 <h3><CalendarDays size={18}/>{t("이 캠페인에서 달라진 광고는?","Which ad changed in this campaign?")}</h3>
 {finding.kind==="unlinked"&&<small>{t("메타 광고 관리자 → 열 맞춤 설정 → 링크 클릭 + 랜딩 페이지 조회","Meta Ads Manager → Customize columns → Link clicks + Landing page views")}</small>}
 {finding.kind==="noConversions"&&<small>{t("Google Ads 캠페인 → 열 수정 → 전환수","Campaigns → Modify columns → Conversions")}</small>}
 {s.missingCost&&<small>{t("Google Ads 캠페인 → 열 수정 → 비용","Campaigns → Modify columns → Cost")}</small>}
 <strong>{dates(period)||t("집계가 끝난 14일","14 complete days")} · {t("일별","Daily")}</strong>
 <p>{dailyRoute(g,t)}</p>
 <small>{g?t("캠페인, 광고그룹, 광고 ID, 통화 코드, 비용, 전환수, 노출수, 클릭수","Campaign, Ad group, Ad ID, Currency code, Cost, Conversions, Impressions, Clicks"):t("캠페인 이름, 광고 ID·이름, 보고 시작·종료, 지출 금액, 결과·결과 지표, 노출, 링크 클릭","Campaign name, Ad ID and name, Reporting starts/ends, Amount spent, Results, Result indicator, Impressions, Link clicks")}{item.campaignId?t(", 캠페인 ID",", Campaign ID"):""}{s.account?t(" · 기존 계정 열"," · same account field"):""}</small>
 <input type="file" hidden accept={AD_ACCEPT} ref={daily} data-daily-file="" onChange={e=>{link(e.target.files[0]);e.target.value=""}}/>
 <button className="primary" disabled={checking||busy} data-daily="" onClick={()=>daily.current.click()}><FileUp size={17}/>{checking?t("확인 중","Checking"):t("이 캠페인에 일별 파일 연결","Link a daily file")}</button>
 <div ref={decision} tabIndex={-1}>
 {issue&&<p role="alert">{issue} {t("기존 파일 유지","File retained")}</p>}
 {preview&&<div className="xpConfirm"><b>{item.campaign} · {preview.count}{t("행 연결"," rows matched")}</b><p>{preview.excluded?t("다른 행 "+preview.excluded+"개 제외. ",preview.excluded+" other rows excluded. "):""}{t("일별 값만 사용합니다.","Only daily values will be used.")}</p>
 {preview.missingAttr&&<small>{t("기여 설정 열 없음 · 같은 설정인지 확인하세요.","Attribution missing. Verify the same settings.")} {item.attr}</small>}
 <button className="primary" data-continue="" onClick={()=>load(preview.next)}>{preview.missingAttr?t("같은 계정·캠페인·기여 설정 확인","Confirm account, campaign & attribution"):preview.needsName?t("같은 계정·캠페인 확인하고 비교","Confirm account & campaign"):t("두 주 비교","Compare weeks")}<ArrowRight size={16}/></button>
 <button className="textBtn" onClick={()=>{previewOf(null);daily.current.nextElementSibling?.focus()}}>{t("취소","Cancel")}</button></div>}</div>
 </>}
 </div></section></div>
 <button onClick={advanced} className="textBtn">{t("원본 열 직접 연결","Map original columns")} <ChevronRight size={16}/></button>
 </main>
}
