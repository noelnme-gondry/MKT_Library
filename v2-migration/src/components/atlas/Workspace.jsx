"use client";
import {useState,useMemo,useRef,useLayoutEffect} from "react";
import Link from "next/link";
import {ArrowLeft,ArrowRight,FileUp,ClipboardPaste,BookOpen,ChartNoAxesCombined,History,ChartSpline,ChevronRight,FileQuestion,X,FolderOpen,ShieldCheck,CalendarClock,SlidersHorizontal} from "lucide-react";
import {useLab} from "../guided/labState";
import {useGuided} from "../guided/context";
import {OriginLink} from "../guided/Intake";
import {DraftShelf} from "../guided/PlanDraft";
import {useRecords,useRecordWarning} from "../guided/Journal";
import {inspect,example,exampleWeek,collect,probe,reviews} from "./model";
import {monitorVisit} from "@/lib/monitorExploration";
import {AD_ACCEPT,parseAdTable,readAdFile} from "@/lib/adTable";
import {pendingMeta} from "@/lib/metaFirst";
import {nextWindow,matchWeek} from "@/lib/weeklyLoop";
import {Overview,span,num,format,labels} from "./Plots";
import {Deep,Plan} from "./Deep";
import {RecordList,ReturnView} from "./Weeks";
import {ToolFrame} from "./Explorer";
import "./atlas.css";
import {caseSelection} from "./scoutModel";
import {readOrders,isLedger} from "./returnCohorts";
import {Launch,Finding} from "./Scout";
import {isSearchScope,termPriority,nextLook} from "./nextLook";
import {queryEvidence} from "@/lib/messageEvidence";
import {extraFields,matchSupplement} from "./metricExtras";
import {ReportProvider,MoreWithReport} from "./ReportFlow";
import "./scout.css";
import {exportSnapshot,dailyRoute} from "./exportModel";
import {ExportView} from "./ExportView";
import "./export.css";

const focus=()=>requestAnimationFrame(()=>{
 const node=document.querySelector("[data-atlas-head]");
 if(!node)return;
 node.focus({preventScroll:true});
 const heading=node.closest('[data-page="deep"] .heading');
 if(heading&&window.matchMedia("(max-width: 820px)").matches)heading.scrollIntoView({block:"start",behavior:"instant"});
 else window.scrollTo({top:0,behavior:"instant"});
});
function Logo(){
 return <svg width="31" height="31" viewBox="0 0 34 32" aria-hidden="true"><path fill="#00836a" d="M1 14 13 2h8L1 22zM1 26 25 2h8L5 30H1zM9 30 33 6v8L17 30z"/><circle fill="#e67a40" cx="29" cy="26" r="4"/></svg>
}
function InputHelp({mode,close,openPaste,classic}){
 const {t}=useGuided(),modal=useRef(null),[text,set]=useState("");
 useLayoutEffect(()=>{const n=modal.current;n.showModal();return ()=>n.close()},[]);
 return <dialog ref={modal} className="atlasModal" aria-labelledby="fileTitle" onCancel={close}>
 <div className="between"><h2 id="fileTitle">{mode==="paste"?t("열 제목과 표 붙여넣기","Paste with headers"):t("리포트 받는 법","Get your export")}</h2><button onClick={close} aria-label={t("닫기","Close")}><X size={20}/></button></div>
 {mode==="paste"?<><textarea rows={7} aria-label={t("광고 표","Report rows")} value={text} onChange={e=>set(e.target.value)}/><button className="primary" disabled={!text.trim()} onClick={()=>openPaste(text)}>{t("표 분석","Analyze table")}</button></>:<>
 <h3>{t("리텐션 · 주문 내역","Retention · order history")}</h3>
 <p>{t("쇼핑몰 주문 관리에서 결제 완료 주문을 한 건당 한 행으로 받으세요. 취소·테스트 주문은 빼세요.","Export paid orders, one per row, without canceled or test transactions.")}</p>
 <small>{t("주문번호, 익명 고객 ID, 주문일시(시간대 포함) · 선택 열은 고객군입니다. 월말 후 30일까지 집계가 끝난 두 달 이상을 넣어 주세요.","order_id, anonymous customer_id, ordered_at (with time zone), optional segment. Include two full months with 30 days of follow-up.")}</small>
 <h3>Meta</h3><p>{t("광고 관리자 → 광고 → 분석 데이터 → 시간 → 일 → CSV","Ads Manager → Ads → Breakdown → Time → Day → CSV")}</p>
 <small>{t("보고 시작·종료, 계정·광고 ID, 결과·결과 지표, 지출, 노출, 링크 클릭. 영상은 3초 조회와 ThruPlay, 위치 비교는 게재 위치를 추가하세요.","Include reporting dates, account and ad IDs, results and indicator, spend, impressions and link clicks. Add 3s plays, ThruPlay and placement.")}</small>
 <h3>Google Ads</h3><p>{t("광고 또는 검색어 → 분류 → 시간 → 일 → 다운로드 → CSV","Ads or Search terms → Segment → Time → Day → Download → CSV")}</p>
 <small>{t("캠페인·광고그룹, 광고 ID 또는 검색어, 비용, 클릭수, 노출수, 전환수, 통화 코드. 기기를 넣으면 모바일을 따로 봅니다.","Campaign, ad group, ad ID or search term, cost, clicks, impressions, conversions and currency. Add Device for mobile.")}</small>
 <p>{t("비교는 집계가 끝난 14일, 다음 점검은 이후 7일입니다.","Use 14 complete days, then the next 7 for review.")}</p></>}
 <button className="textBtn" onClick={classic}>{t("직접 입력·열 연결·추가 파일","Manual input, mapping & more files")}<ArrowRight size={15}/></button>
 </dialog>
}
function heading(view,stage,t){
 const b=view.pair?.b||view.total,a=view.pair?.a,r=view.source;
 const x=stage.day!=null?view.days[stage.day]:null;
 const old=x?x.a:a,current=x?x.b:b;
 const k=stage.metric||"result";
 if(k!=="result"){
   const fmt=format(k,r.currency),label=labels(r,t)[k];
   if(!Number.isFinite(current[k]))return label+t(" · 계산 보류"," · unavailable");
   return label+" "+(Number.isFinite(old?.[k])?fmt(old[k])+" → ":"")+fmt(current[k]);
 }
 if(!old)return r.label+" "+num(current.result)+t("건","") ;
 const diff=current.result-old.result;
 if(!Number.isFinite(current.result)||!Number.isFinite(old.result))return t("관측값 부족","Incomplete observations");
 return t(r.label+" "+(diff?num(Math.abs(diff))+"건 "+(diff<0?"감소":"증가"):"변화 없음"),r.label+" "+(diff?(diff<0?"down ":"up ")+num(Math.abs(diff)):"unchanged"));
}
function practiceResult(record,r,t){
 const rows=exampleWeek(r.google,t);
 return matchWeek(record,{source:{...r,start:rows[0].date,end:rows.at(-1).date},historyRows:rows});
}
function Desk({legacy}){
 const [orders,setOrders]=useState(null);
 const {t,locale,state,update,href}=useLab();
 const {pending:incoming}=state;
 const demo=useMemo(()=>example("meta",t),[t]);
 const pending=incoming||demo;
 const parsed=useMemo(()=>inspect(pending,t),[pending,t]);
 const view=parsed?.view;
 const snapshot=useMemo(()=>{
   try{return incoming?exportSnapshot(incoming,t):null}catch{return null}
 },[incoming,t]);
 const inventory=useMemo(()=>view?collect(view):null,[view]);
 const records=useRecords().filter(r=>r.week&&!r.demo);
 const warning=useRecordWarning();
 const orderPicker=useRef(null);
 const waiting=useRef(null),pick=useRef(null),ticket=useRef(0);
 const [error,fail]=useState(""),[help,popup]=useState(""),[over,drag]=useState(false),[busy,loading]=useState(false);
 const stage=state.atlas&&(state.atlas.input===pending.parsed||(!incoming&&!state.atlas.input))?state.atlas:{input:pending.parsed};
 const page=stage.page||"list";
 const group=inventory?.groups.find(x=>x.id===stage.id)||inventory?.focus;
 const ctx=useMemo(()=>group&&["deep","edit"].includes(page)?{...probe(view,group,stage.segment,t),pending}:null,[group,view,stage.segment,pending,t,page]);
 const record=page==="week"&&(stage.demo||records.find(r=>r.id===stage.record));
 const week=record&&(stage.demo?practiceResult(record,view.source,t):stage.wait?null:matchWeek(record,view));
 const [loadCount,renew]=useState(0);
 const [failedRead,reportFailure]=useState(0);
 // A fast parse can finish before React has committed the alert. A new
 // failure must also be announced when the previous message was identical.
 useLayoutEffect(()=>{
   if(error&&failedRead)document.getElementById("atlasError")?.focus();
 },[error,failedRead]);
 const live=useRef(true);
 useLayoutEffect(()=>{live.current=true;return ()=>{live.current=false}},[]);
 const patch=changes=>update({atlas:{...stage,...changes}});
 function go(page,extra={}){
   ticket.current++;loading(false);fail("");patch({page,browse:false,...extra});focus();
 }
 function load(p,extra={}){
   setOrders(null);
   renew(x=>x+1);
   ticket.current++;loading(false);fail("");
   update({pending:p,atlas:{input:p.parsed,...extra},tab:"file",screen:"input",classic:null,run:null,undo:incoming?{...incoming,before:null}:null});
   focus();
 }
 function choose(r){go("week",{record:r.id,demo:null,wait:true,retained:false})}
 function advanced(){
  update({pending,classic:pending.parsed,tab:"file",screen:"input"});window.scrollTo(0,0);
 }
 function manual(){
  popup("");update({screen:"input",tab:"manual",pending:null,classic:null,undo:incoming});window.scrollTo(0,0);
 }
 async function read(files,text,orderOnly=false){
   if(!text&&!files?.length)return;
   const expected=waiting.current;waiting.current=null;
   const n=++ticket.current;
   loading(true);fail("");popup("");
   try{
    if(files&&files.length>1)throw Error(t("CSV를 하나씩 열어 주세요.","Choose one CSV at a time."));
    const data=text?parseAdTable(text,locale):await readAdFile(files[0],locale);
    if(!live.current||ticket.current!==n)return;
    if(launch&&!expected&&(orderOnly||isLedger(data))){
      const months=readOrders(data,t);
      setOrders(months);renew(x=>x+1);focus();return;
    }
    // Secondary exports also work via drag-and-drop and the shared file picker.
    // Keep the ad report as the source of spend, outcomes and review identity.
    if((deep||edit)&&pending.sampleUpload&&data.google?.fields?.term&&r.level!=="term"){
      throw Error(t("먼저 내 Google 광고 리포트를 열고 검색어를 연결하세요.","Open your own Google ad report before linking search terms."));
    }
    if(deep&&!pending.sampleUpload&&ctx){
      const showProof=()=>requestAnimationFrame(()=>{
       const title=document.getElementById("lensTitle");
       title?.focus({preventScroll:true});title?.scrollIntoView({block:"center"});
      });
      if(data.google?.fields?.term&&r.level!=="term"){
        if(!isSearchScope(ctx))throw Error(t("이 광고와 검색어를 연결할 수 없어요. 전체 그래프에서 새 보고서를 여세요.","This ad cannot be matched to queries. Open a new export from Overview."));
        const series=new Map();
        const next=queryEvidence(ctx,data,null,(term,rows)=>series.set(term,rows));
        if(next.error)throw Error(next.error);
        const lens=nextLook(ctx,stage).key==="perClick"?"perClick":"ctr";
        patch({lens,terms:{...next,series,verified:false},pick:termPriority(next,lens).top?.i??0,day:null,form:null});
        showProof();return;
      }
      if(!r.google&&!data.google&&view.pair){
        const headers=extraFields(data.headers);
        if(!headers?.cost&&!headers?.result&&(headers?.plays||headers?.thru||headers?.landing)){
          const type=headers.landing&&!headers.plays&&!headers.thru?"landing":"video";
          const proof=matchSupplement(ctx,data,type,t);
          update({atlas:{...stage,day:null,lens:type==="landing"?"perClick":"ctr",videoRequested:type==="video",
            extraCheck:{type,proof,id:group.id,segment:stage.segment}}});
          showProof();return;
        }
      }
    }
    const p=pendingMeta(data,files?.[0]?.name||"",t),v=inspect(p,t);
    const target=expected||(page==="week"&&!record?.demo?record:null);
    if(exportSnapshot(p,t)){
      if(target){
        const window=nextWindow(target.period),week=target.week;
        throw Error(t("기간 합계로는 이전 광고를 확인할 수 없어요. ","Campaign totals cannot verify your saved ad. ")+
          dailyRoute(week.network==="google",t)+" · "+window.start+" – "+window.end+" · "+
          t("광고 ID 포함","Include Ad ID")+(week.segment?" · "+week.segment:""));
      }
      load(p);return;
    }
    if(!v.view){
      if(v.src?.goals?.length>1&&!v.src?.key&&!record&&!expected){load(p);return}
      throw Error(v.src?.reason||t("광고 리포트의 날짜·지출·성과 열을 확인하세요.","Check dates, spend and outcomes in the export."));
    }
    if(target&&p.sampleUpload)throw Error(t("실습 자료는 개인 기록에 연결할 수 없어요.","Sample data cannot be linked to personal records."));
    const options=p.sampleUpload?[]:reviews(v.view,records,false);
    const matched=target?options.find(x=>x.record.id===target.id):options.find(x=>x.result.after&&!x.result.reason);
    if(target&&matched?.result.reason){
       const m=matched.result;
       throw Error(t("기준과 맞지 않아요. ","Does not match. ")+span(nextWindow(target.period))+" · "+(m.missing?.join(", ")||mismatch(t,m.reason)));
    }
    load(p,matched?{page:"week",record:matched.record.id}:{});
   }catch(e){if(live.current&&ticket.current===n){fail(e.message||t("파일을 읽을 수 없습니다.","Could not read this file."));reportFailure(n=>n+1)}}
   finally{if(live.current&&ticket.current===n)loading(false)}
 }
 const r=view?.source||{google:!!snapshot?.g};
 const deep=page==="deep",edit=page==="edit",home=page==="list",book=page==="book";
 const launch=home&&(!incoming||stage.browse);
 if(snapshot&&home&&!launch)return <ExportView key={loadCount} {...{snapshot,pending,read,busy,error,load,advanced}}/>;
 if(!view&&!launch)return legacy;
 const step=deep||edit;
 const upload=()=>{waiting.current=null;pick.current?.click()};
 const open=({group,segment})=>{
   const extra={extraCheck:null,lens:null,id:group.id,segment,terms:null,videoRequested:false,pick:0,form:null};
   if(!incoming){
    update({pending,atlas:{...stage,...extra,page:"deep",input:pending.parsed},screen:"atlas"});focus();
   }else go("deep",extra);
 };
 const review=page==="week"&&record;
 const back=()=>go(edit?"deep":"list",{demo:null,wait:false,record:null});
 const action=deep&&pending.sampleUpload?t("내 광고로 비교","Use my report"):deep&&!pending.sampleUpload?t("CSV 추가·교체","Add or replace CSV"):t("내 리포트 열기","Open report");
 const examples=<div className="switch networks">{["meta","google"].map((n,i)=><button key={n} data-example={n} aria-pressed={!launch&&!!pending.sampleUpload&&(i?!!r.google:!r.google)} onClick={()=>load(example(n,t))}>{i?"Google":"Meta"} {launch?t("실습 그래프","simulation"):t("예시","sample")}</button>)}</div>;
 return <main id="main-content" className="atlasDesk" tabIndex={-1} data-page={page} data-over={over} onDragOver={e=>{e.preventDefault();drag(true)}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))drag(false)}} onDrop={e=>{e.preventDefault();drag(false);waiting.current=null;read(e.dataTransfer.files)}}>
 <input type="file" hidden ref={pick} accept={AD_ACCEPT} aria-label={t("광고 보고서 파일","Ad report file")} onCancel={()=>{waiting.current=null}} onChange={e=>{read(Array.from(e.target.files));e.target.value=""}}/>
 {help&&<InputHelp mode={help} openPaste={text=>read(null,text)} classic={manual} close={()=>popup("")}/>}
 {!launch&&<div className="toolbar">
 {home?(pending.sampleUpload?examples:<button className="textBtn" onClick={()=>popup("help")}><FileQuestion size={17}/>{t("파일 안내","File guide")}</button>):
 <button className="textBtn" onClick={back}><ArrowLeft size={17}/>{edit?t("분석 근거","Evidence"):t("전체 그래프","Overview")}</button>}
 <div className="actions">
 {home&&<><button className="iconBtn" aria-label={t("표 붙여넣기","Paste")} title={t("표 붙여넣기","Paste")} onClick={()=>popup("paste")}><ClipboardPaste size={19}/></button>{pending.sampleUpload&&<button className="iconBtn" aria-label={t("리포트 받는 법","Export help")} title={t("리포트 받는 법","Export help")} onClick={()=>popup("help")}><FileQuestion size={19}/></button>}</>}
 <button className="primary" data-upload="" onClick={upload}><FileUp size={18}/>{busy?t("읽는 중","Reading"):review&&!record.demo?t("다음 주 CSV 열기","Open next week’s CSV"):action}</button>
 </div></div>}
 {over&&<div className="drop" aria-hidden="true">CSV</div>}
 {error&&<div className="attention" role="alert" id="atlasError" tabIndex={-1}>{error}　{t("기존 화면을 유지했어요.","Previous view retained.")} <button onClick={()=>popup("help")}>{t("필요한 열","Required columns")}</button></div>}
 {warning&&<p role="alert">{t("일부 저장 기록을 읽지 못했습니다.","Some saved records are unavailable.")}</p>}
 {home&&<><DraftShelf/>{!launch&&records.length>0&&<button className="resume" onClick={()=>choose(records[0])}><CalendarClock size={19}/><b>{t("다음 주 비교","Next check")}</b><span>{records[0].week.name} · {span(nextWindow(records[0].period))}</span><ArrowRight size={18}/></button>}</>}
 {launch&&incoming&&<button type="button" className="resume" data-reopen-input="" onClick={()=>go("list")}>
  <ArrowLeft size={17}/><b>{t("열어둔 리포트로 돌아가기","Return to open report")}</b>
  <span>{pending.sampleUpload?t("예시","Example"):t("내 파일","My file")} · {snapshot?.g||r?.google?"Google Ads":"Meta"}</span>
 </button>}
 {launch&&<input hidden ref={orderPicker} type="file" accept={AD_ACCEPT} onChange={e=>{read(Array.from(e.target.files),null,true);e.target.value=""}}/>}
 {launch?<Launch openOrders={()=>orderPicker.current?.click()} key={loadCount} orders={orders} onClear={()=>{setOrders(null);focus()}} records={records} choose={choose} upload={upload} popup={popup} openWatch={r=>{waiting.current=r;pick.current?.click()}}
 begin={(p,row,query,form)=>{
  const target=caseSelection(p,row,t);
  if(target.terms?.terms[query]){target.pick=query;target.compareTitle=true;}
  if(form){target.page="edit";target.form=form;}
  load(p,target);
 }}/>:<>
 {(!book&&(!review||record.demo))&&<ol className="scSteps" aria-label={t("진행 단계","Progress")}>{[t("발견","Find"),t("이유 확인","Explore"),t("시행안","Plan"),t("7일 뒤","Review")].map((item,i)=><li key={item} aria-current={i===(home?0:deep?1:edit?2:3)?"step":undefined}>{item}</li>)}</ol>}
 <div className="heading">
 <div>
 <div className="source">{book?t("이 브라우저에만 보관","Stored in this browser"):review&&!record.demo?t("저장한 기준","Saved baseline"):pending.sampleUpload?t("예시 데이터","Sample data"):t("내 리포트","My report")}
 {(!book&&!review||review&&!stage.wait)&&<span>{r.google?"Google Ads":"Meta"}　{num(r.total)}{t("행"," rows")}　{step?span(view.periods?{start:view.periods.previous.start,end:view.periods.current.end}:r):!pending.sampleUpload&&pending.basename}</span>}</div>
 <h1 data-atlas-head="" tabIndex={-1}>{book?t("시행 기록","Test history"):review?(stage.wait?t("다음 주 비교","Next check"):t("지난 시도, 그 후 7일","Seven days later")):edit?t("시행안 작성","Plan a test"):deep?group.name||t("전체","All"):heading(view,stage,t)}</h1>
 </div>
 {home&&<div className="quiet"><OriginLink short/><span className="private"><ShieldCheck size={16}/>{t("내 기기에서만 분석","On-device only")}</span></div>}
 {deep&&<span className="quiet">{stage.day!=null&&view.days[stage.day]?.date+t(" 선택 · 아래는 전체 기간"," selected · full window below")}</span>}
 </div>
 {!r.currency&&!book&&!review&&<label className="currency">{t("비교할 통화를 지정하세요.","Set currency to enable review.")}<select value="" onChange={e=>load({...pending,currency:e.target.value})}><option value="">—</option>{["KRW","USD","JPY","EUR","INR","GBP"].map(v=><option key={v}>{v}</option>)}</select></label>}
 {home&&<Finding view={view} rows={inventory.rows} {...{open,stage,upload}} guide={()=>popup("help")}/>}
 {home&&<Overview key={stage.metric} view={view} rows={inventory.rows} open={open} stage={stage} patch={patch}/>}
 {home&&<MoreWithReport/>}
 {deep&&<Deep upload={upload} key={group.id+stage.segment} ctx={ctx} stage={stage} patch={patch} go={go} selectSegment={segment=>patch({segment,extraCheck:null,form:null,terms:null,videoRequested:false,pick:0})}/>}
 {edit&&<Plan ctx={ctx} stage={stage} patch={patch} done={(saved,retained)=>go("week",{retained,record:saved.id,demo:saved.demo?saved:null,wait:!saved.demo,form:null})}/>}
 {(book||page==="week"&&!record)&&<>
 <DraftShelf/>
 {!records.length&&<p>{t("아직 저장한 시행안이 없어요. 그래프에서 광고를 선택하세요.","Select an ad on the chart to make your first plan.")}</p>}
 <RecordList records={records} select={choose} open={()=>update({screen:"journal"})}/></>}
 {review&&<ReturnView key={record.id+"-"+(stage.wait?"wait":"show")} again={id=>choose({id})} retained={stage.retained} record={record} result={week} records={records} upload={upload} next={id=>{
 const found=inventory.rows.find(x=>x.group.code===id&&x.segment===(record.week.segment||""));
 if(found)open(found);else go("list");
 }}/>}
 </>}
 <div className="atlasFoot">
 {home&&!launch&&!pending.sampleUpload&&examples}
 {!launch&&<button className="textBtn" onClick={advanced}><SlidersHorizontal size={16}/>{t("심층 도구·보고서","Advanced & reports")}</button>}
 {!r.google&&<button className="textBtn" onClick={()=>{update({screen:"monitor",watchDemo:incoming?null:"first",watchBase:null,watchSelection:null});window.scrollTo(0,0)}}><ChartSpline size={17}/>{t("지출 이상 감지","Spend alerts")}</button>}
 <button className="textBtn" onClick={()=>popup("help")}>{t("직접 입력·파일 안내","Input options")}</button>
 {state.undo&&<button className="textBtn" onClick={()=>load(state.undo)}>{t("이전 파일","Previous file")}</button>}
 {step&&<OriginLink short/>}
 <Link href={href("/weekly-report")}>{t("주간 보고서","Weekly report")}</Link>
 </div>
 </main>
}
function mismatch(t,reason){
 const map=t({network:"매체",level:"광고 단위",currency:"통화",account:"계정",attribution:"기여 설정",goal:"성과 지표",early:"다음 주 필요",dates:"날짜",segment:"기기·지면",entity:"광고 ID·이름",campaignId:"캠페인 ID",campaignName:"캠페인 이름",adSet:"광고 그룹",identityConflict:"같은 날짜의 ID 충돌",gaps:"날짜 누락",ambiguous:"중복 행"},
 {network:"Network",level:"Report level",currency:"Currency",account:"Account",attribution:"Attribution",goal:"Outcome",early:"Too early",dates:"Dates",segment:"Device / placement",entity:"Previous ID or name",campaignId:"Campaign ID",campaignName:"Campaign name",adSet:"Ad group",identityConflict:"Conflicting IDs",gaps:"Date gaps",ambiguous:"Duplicate rows"});
 return map[reason]||t("날짜·지출·성과 확인","Check dates, spend and results");
}
export default function Workspace({children,switchLanguage,localePath,legacy}){
 const {path,state,locale,href,t,update,board}=useGuided();
 const {pending:p,screen}=state;
 const classic=p&&(p.parsed===state.classic||monitorVisit(p)||p.requestedReview||p.exploration?.page||Object.keys(p.extras||{}).length);
 const main=path==="/"&&!board;
 const show=main&&(!screen||screen==="home"||screen==="atlas"||(screen==="input"&&p&&!classic));
 const jump=page=>{
  update({screen:"atlas",classic:null,atlas:{...(state.atlas?.input===p?.parsed?state.atlas:{}),input:p?.parsed,page,browse:page==="list"&&!!p}});
  if(main)focus();
 };
 const header=<header className="atlasNav">
 <Link className="atlasBrand" href={href("/")} onClick={()=>jump("list")}><Logo/><b>Growth<span> Playbook</span></b></Link>
 <nav>
 <Link href={href("/")} aria-current={main&&state.atlas?.page!=="book"?"page":undefined} onClick={()=>jump("list")}><ChartNoAxesCombined size={17}/>{t("분석","Analyze")}</Link>
 <Link href={href("/")} data-history="" aria-current={main&&state.atlas?.page==="book"?"page":undefined} onClick={()=>jump("book")}><History size={17}/>{t("시행 기록","History")}</Link>
 <Link href={href("/start")} aria-current={path==="/start"?"page":undefined}><FolderOpen size={17}/>{t("도구","Tools")}</Link>
 <Link href={href("/blog")} aria-current={path.startsWith("/blog")?"page":undefined}><BookOpen size={17}/>{t("블로그","Blog")}</Link>
 </nav>
 <Link className="locale" href={localePath} onNavigate={switchLanguage}>{locale==="en"?"KO":"EN"}</Link>
 </header>;
 return <div className="atlasApp" data-route={main?"analysis":path==="/blog"?"posts":path==="/start"?"catalog":path.startsWith("/blog/")?"article":"tools"}><ReportProvider>
 {header}
 {show?<Desk legacy={legacy}/>:main?<><div className="auxNav"><button className="textBtn" onClick={()=>jump("list")}><ArrowLeft size={16}/>{t("분석 그래프","Analysis charts")}</button></div>{legacy}</>:<ToolFrame path={path} lang={locale}>{children}</ToolFrame>}
 </ReportProvider></div>
}
