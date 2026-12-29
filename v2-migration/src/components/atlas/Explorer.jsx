"use client";
import {createContext,useContext,useEffect,useId,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import Link from "next/link";
import {ArrowDown,ArrowLeft,ArrowUpRight,ChartNoAxesCombined,ChevronRight,ChevronLeft,FolderOpen,Pin,SlidersHorizontal} from "lucide-react";
import {publishedToolIds,resolvePathToId} from "@/lib/routeMap";
import {groupForRoute} from "@/lib/toolGroups";
import {getNextTools,localizedTool} from "@/lib/toolConnections";
import {IntakeSlot} from "./IntakeSlot";
import {topicOf} from "./topicRoutes";
import {TopicIntake} from "./TopicIntake";
import EntryReturns from "./EntryReturns";
import {useAppStore} from "@/store/useDataStore";
import {getToolGuide} from "@/utils/toolGuide";
import {visualModel,shown} from "./visualModel";
import ChartSurface from "./ChartSurface";
import "./explorer.css";
import {useReport,SelectionBanner,MoreWithReport,ReportLink,GuidedNext} from "./ReportFlow";
import {LinkedChart} from "./ReportEvidence";
import {labels} from "./Plots";
import {change} from "@/lib/guidedComparison";
import {driverKey} from "./selectionModel";

const all=new Set(publishedToolIds());
const N=Number.isFinite;
const Frame=createContext(null);
const local=lang=>(ko,en)=>lang==="en"?en:ko;
const findRaw=(s,id)=>s.csvGroups?.[groupForRoute(id)]?.raw;
function reveal(node,pos="start"){
 if(!node)return;
 if(!node.hasAttribute("tabindex")&&node.tabIndex<0)node.tabIndex=-1;
 node.focus({preventScroll:true});node.scrollIntoView({block:pos,behavior:"instant"});
}
function revealAfterUpdate(ref,pos){
 const trigger=document.activeElement;
 requestAnimationFrame(()=>{
  if(document.activeElement===trigger||(!trigger?.isConnected&&document.activeElement===document.body))reveal(ref.current,pos);
 });
}
function lower(){
 const n=document.querySelector("[data-viz-original]");
 reveal(n);
}
export function JumpToGraph({tool,href,t}){
 const loaded=useAppStore(s=>!!findRaw(s,tool.id)?.length);
 const report=useReport();
 if(report)return <ReportLink id={tool.id} compact/>;
 return <Link className="vaJump" data-viz-entry={tool.id} aria-label={tool.name+" · "+(loaded?t("분석 열기","Open analysis"):t("예시 그래프","Example chart"))} href={href(tool.href)+(loaded?"":"?example=1")}><ChartNoAxesCombined size={18}/>{loaded?t("열기","Open"):t("예시","Try")}</Link>
}
export function ToolFrame({path,lang,children}){
 const id=resolvePathToId(path);
 const report=useReport();
 const [mount,assign]=useState(null);
 const [slot,bind]=useState(null);
 const [trip,send]=useState(null);
 const key=all.has(id)?id:null;
 const t=local(lang);
 const tool=key?localizedTool(key,lang):null;
 const project=useAppStore(s=>s.activeProjectId);
 const old=trip?.project===project?trip:null;
 const origin=useAppStore(s=>old?findRaw(s,old.from):null);
 const fresh=old&&old.raw===origin;
 const trail=fresh&&old.to===key?old:null;
 const hasRows=useAppStore(s=>!!(key&&findRaw(s,key)?.length));
 // Observe deliberate imports only. A background reanalysis should not move focus.
 const pending=useRef(null);
 useEffect(()=>{
  if(!key)return;
  function mark(e){
   if(!e.target?.matches?.('input[type="file"]')||!e.target.files?.length)return;
   pending.current={key,previous:findRaw(useAppStore.getState(),key)};
  }
  function run(e){
   const runButton=e.target?.closest?.("button");
   const connected=document.querySelector("[data-join-evidence]");
   if(e.target?.closest?.(".csv-analysis-action,.csv-guide-example-btn,.vaLaunch")||
     (connected&&runButton&&/▶|분석하기|설정 적용 후 분석|증분 추정|^Analyze|Apply settings and analyze|Estimate increment/i.test(runButton.innerText)))
    pending.current={key,runButton};
  }
  function cancel(){pending.current=null}
  document.addEventListener("change",mark,true);
  document.addEventListener("click",run,true);
  window.addEventListener("wheel",cancel,{passive:true});
  return ()=>{
   cancel();document.removeEventListener("change",mark,true);
   document.removeEventListener("click",run,true);window.removeEventListener("wheel",cancel);
  };
 },[key]);
 const ctx={id:key,mount,send,project,pending,back:fresh&&old.from===key?old:null};
 return <Frame.Provider value={ctx}>
 {report&&(path==="/start"||report.linked)&&<SelectionBanner/>}
 {tool&&<div className="vaWrap" data-viz-route={key}>
 {trail&&<div className="vaTrail">
 <Link href={localizedTool(trail.from,lang).href}><ArrowLeft size={15}/>{localizedTool(trail.from,lang).title}</Link>
 <span>{trail.label} · {trail.value}</span>
 <b>{trail.spendCheck?t("주별 채널 지출 열 확인","Check weekly channel spend"):trail.same?t("같은 자료 · 분석 조건 확인","Shared data · check filters"):t("별도 자료 · 대상을 직접 확인","Separate input · check the match")}</b>
 </div>}
 <div ref={assign} className="vaHost" data-host={key}/>
 <div className="vaStart"><div><h2>{tool.title}</h2><p>{tool.question}</p></div>
 {!hasRows&&<button type="button" className="vaLaunch" onClick={()=>{
    const ev=new CustomEvent("atlas:example",{detail:key,cancelable:true});window.dispatchEvent(ev);
    if(!ev.defaultPrevented)lower();
 }}><ChartNoAxesCombined size={19}/>{t("예시 그래프 열기","Try an example")}</button>}
 <TopicIntake id={key} lang={lang} t={t}/>
 {topicOf(key)&&<div ref={bind} className="apConfirm" data-ready-for={key}/>}</div>
 </div>}
 {tool&&<div data-viz-original="" className="vaAnchor" tabIndex={-1} aria-label={t("분석 조건과 원본 결과","Analysis settings and full results")}/>}
 <IntakeSlot.Provider value={slot}>{children}</IntakeSlot.Provider>
 </Frame.Provider>
}
export function VisualResult({id,installGoal,reportControl,lang,csvData,source,headline,workbookExport,visual,report,state,scope,stats}){
 const frame=useContext(Frame);
 const reportFlow=useReport();
 const slice=id==="5-2"&&reportFlow?.linked&&csvData?.raw===reportFlow.active?reportFlow.scope:null;
 const sample=source==="demo";
 const match=frame?.id===id&&frame.mount?.dataset.host===id;
 const views=useMemo(()=>{
  if(!match)return [];
  const workbook=report?.figure||visual&&!visual.dailyInput?null:typeof workbookExport==="function"?workbookExport():workbookExport;
  let observed=visual;
  if(slice?.a&&visual?.metrics){
   const names=labels(slice.r,local(lang));
   const more=["hook","hold","arrival","cpm","cpc","perClick"].flatMap(key=>{
    if(visual.metrics.some(r=>r.key===key))return [];
    const prev=slice.a[key],recent=slice.b[key],delta=change(prev,recent);
    return N(delta)?[{key,label:names[key],prev,recent,wow:delta/100}]:[];
   });
   observed={...visual,metrics:[...visual.metrics,...more]};
  }
  return visualModel({id,workbook,visual:observed,report,lang,sample});
 },[match,id,workbookExport,visual,report,lang,sample,slice]);
 if(!match||!views.length)return null;
 return createPortal(<PlotRoom {...{frame,id,lang,views,csvData,sample,headline,state,scope,stats,report,installGoal,reportControl}}/>,frame.mount);
}
// The two points always come from one view, so their unit and scope agree.
// Anchor both horizontal bars to the same zero, including signed contributions.
function ComparedPoints({reference,item,fmt,unit,t}){
 const lo=Math.min(0,item.value,reference.value);
 const hi=Math.max(0,item.value,reference.value);
 const at=n=>100*(n-lo)/(hi-lo||1);
 const origin=at(0);
 return <div role="status" className="scCompare" aria-live="polite">
 {[reference,item].map((r,i)=><div key={i}>
 <span>{i?t("선택","Selected"):t("기준","Pinned")} · {r.label}</span><b>{fmt(r.value,unit)}</b>
 <i aria-hidden="true"><i style={{left:Math.min(origin,at(r.value))+"%",width:Math.abs(origin-at(r.value))+"%"}}/><em style={{left:origin+"%"}}/></i>
 </div>)}</div>
}

function InstallGoal({goal,t}){
 const statusId=useId();
 return <div className="apGoal">
  <div>{t("전체 하루 설치 예상","Total projected daily installs")}<b>{goal.projections}</b></div>
  <label>{t("하루 설치 목표","Daily install goal")}
    <input data-install-target="" type="text" inputMode="numeric" placeholder={t("선택","Optional")} value={goal.input}
     aria-invalid={!!goal.error} aria-describedby={statusId} onChange={event=>goal.change(event.target.value)}/></label>
  <div role="status" id={statusId} aria-atomic="true">
   {goal.error && <span data-down="true">{goal.error}</span>}
   {goal.stat && <>
    <span data-down={goal.currentShort}>{t("현재안","Current")}<b>{goal.before}</b></span>
    <span data-down={goal.proposedShort}>{t("변경안","Proposed")}<b>{goal.after}</b></span>
   </>}
  </div>
 </div>;
}

function PlotRoom({frame,id,lang,views,csvData,sample,headline,state,scope,stats,report,installGoal,reportControl}){
 const t=local(lang);
 const tool=localizedTool(id,lang);
 const chart=useRef(null),info=useRef(null),drillRef=useRef(null);
 const group=useId();
 const raw=csvData?.raw;
 const pending=frame.pending;
 const target=useRef(null);
 useEffect(()=>{
  const ticket=pending.current;
  const el=target.current;
  if(!el||ticket?.key!==id||ticket.previous===raw)return;
  const timer=setTimeout(()=>{
   if(pending.current!==ticket||!el.isConnected)return;
   pending.current=null;
   if(ticket.runButton&&document.activeElement!==document.body&&document.activeElement!==ticket.runButton&&document.activeElement!==el)return;
   if([...document.querySelectorAll('[aria-modal="true"],dialog[open]')].some(d=>d.getClientRects().length&&!d.contains(el)))return;
   if(el.getBoundingClientRect().top<0||el.getBoundingClientRect().top>innerHeight*.5)reveal(el);
   else if(ticket.runButton||ticket.previous!==undefined)el.focus({preventScroll:true});
  },90);
  return ()=>clearTimeout(timer);
 },[pending,id,raw]);

 const flow=useReport();
 const linked=flow?.linked&&flow.active===raw;
 const driver=linked&&id==="5-2"&&driverKey(flow.scope.query?"ctr":flow.stage.lens||flow.stage.metric||"result");
 const index=driver?views[0].rows.findIndex(r=>r.driver===driver||(flow.scope.installs&&r.driver===({act:"inst",cpa:"cpi"})[driver])):-1;
 const saved=frame.back?.raw===raw&&frame.back?frame.back:index>=0?{index,leaf:views[0].rows[index].label}:null;
 const [pick,set]=useState(()=>({raw,metric:saved?.metric??0,index:saved?.index,label:saved?.leaf}));
 const metric=pick.raw===raw&&views[pick.metric]?pick.metric:0;
 const [levels,step]=useState(saved?.levels||[]);
 const trail=pick.raw===raw?levels:[];
 let view=views[metric];
 for(const part of trail){
  const pt=view.rows[part.index];
  if(!pt?.expand||pt.label!==part.label)break;
  view=pt.expand();
 }
 function dive(open){
  step(open?[...trail,{index:current,label:item.label}]:trail.slice(0,-1));
  const last=trail.at(-1);
  set({raw,metric,index:open?undefined:last.index,label:open?undefined:last.label});
  pin(null);revealAfterUpdate(chart);
 }
 const {rows,unit}=view;
 const isTrend=["line","step"].includes(view.mode);
 const current=pick.raw===raw&&rows[pick.index]&&rows[pick.index].label===pick.label?pick.index:isTrend?rows.length-1:0;
 const item=rows[current];
 const [pinned,pin]=useState(null);
 const reference=pinned&&pinned.raw===raw&&pinned.metric===metric&&rows[pinned.index]?.label===pinned.label?rows[pinned.index]:null;
 const currency=report?.diagnostics?.currency||csvData?.currency||"KRW";
 const fmt=(x,u="",compact=false)=>{
  if(compact&&Math.abs(x)>=10000){
   const f=new Intl.NumberFormat(lang==="en"?"en-US":"ko-KR",{notation:"compact",maximumFractionDigits:2});
   return (u==="money"?shown(0,u,currency).slice(0,-1):"")+f.format(x);
  }
  return shown(x,u,currency);
 };
 const choose=(index,inspect=false)=>{
  set({raw,index,metric,label:rows[index].label});
  if(linked&&id==="5-2")flow.focusMetric(rows[index].driver);
  if(inspect&&window.matchMedia("(max-width: 800px)").matches)revealAfterUpdate(linked&&id==="5-2"?drillRef:info,"nearest");
 };
 const array=getNextTools(id,lang).filter(x=>all.has(x.id));
 const organic=id==="5-18-paid-organic";
 const links=organic?[...array].reverse().filter(n=>n.id!=="5-18-trend"):array.slice(0,2);
 const targets=useAppStore(s=>s.csvGroups);
 const preferOther=organic?false:id==="5-25"&&item.value>=item.details[0]?.[1]?true:id==="5-2"?["cpi","cpa","ctr","cvr"].includes(item.driver):id==="9-6"?metric!==1:metric!==0;
 const candidates=preferOther&&links.length===2?[links[1],links[0]]:links;
 const featured=typeof headline==="string"?headline:"";
 const details=[
  ...(N(item.prior)?[[view.prior,item.prior,unit]]:[]),
  ...(N(item.lo)&&N(item.hi)?[[t("구간 하한","Lower limit"),item.lo,unit],[t("구간 상한","Upper limit"),item.hi,unit]]:[]),
  ...item.details.filter(([,v])=>N(v))
 ];
 const s=stats?.find?.(x=>typeof x?.label==="string"&&["string","number"].includes(typeof x.value));
 const end=scope?.dateEnd,start=scope?.dateStart;
 return <section ref={target} tabIndex={-1} className="vaRoom" aria-labelledby={group} data-analysis={id} data-mode={view.mode} data-source={sample?"demo":"input"}>
 <div className="vaHead"><div>
 <div className="vaKicker"><Link href={lang==="en"?"/en/start":"/start"}><FolderOpen size={15}/>{t("도구","Tools")}</Link>
 <ChevronRight size={13}/><b>{sample?t("예시 데이터","Example data"):raw?.length?t("내 데이터","Your data"):t("입력값","Inputs")}</b>
 {!linked&&start&&end&&["5-2","5-21","5-3","5-31"].includes(id)?<span>{start} – {end}</span>:raw?.length?<span>{raw.length.toLocaleString("en-US")}{t("행"," rows")}</span>:null}</div>
 <h2 id={group}>{tool.title}</h2>
 </div><button type="button" className="vaControl" onClick={lower}><SlidersHorizontal size={16}/>{t("자료 · 조건","Data & settings")}</button></div>
 {sample&&<TopicIntake id={id} lang={lang} t={t} inResult/>}
 <div className="vaBoard">
 <div className="vaGraph" tabIndex={-1} ref={chart} role="group" aria-label={view.title}>
 {trail.length>0&&<button type="button" className="vaCrumb" onClick={()=>dive(false)}><ArrowLeft size={15}/>{trail.map(p=>p.label).join("  /  ")}</button>}
 {trail.length===0&&views.length>1&&<div className="vaTabs">{views.map((v,i)=><button type="button" key={i} aria-pressed={i===metric} onClick={()=>{
  const index=v.rows.findIndex(r=>r.label===item.label);
  pin(null);set({raw,metric:i,index:index>=0?index:undefined,label:item.label});
 }}>{v.title}</button>)}</div>}
 <ChartSurface key={metric+"-"+trail.length+"-"+rows.length} {...{view,selected:current,choose,fmt,t}}/>
 {linked&&id==="5-2"&&<div ref={drillRef}><LinkedChart driver={item.driver}/></div>}
 {featured&&<div className="vaSummary" data-check={state!=="ready"}>{state!=="ready"&&<b>{t("판단 보류","Check limits")}</b>}{featured}</div>}
 </div>
 <div className="vaInfo" tabIndex={-1} ref={info} role="group" aria-label={t("선택한 값과 근거","Selection details")}>
 <div className="vaControlRow">
 <button className="vaUp" type="button" onClick={()=>reveal(chart.current)}><ArrowLeft size={16}/>{t("그래프","Chart")}</button>
 <span>{current+1} / {rows.length}</span>
 <button type="button" aria-label={t("이전 값","Previous point")} onClick={()=>choose((current+rows.length-1)%rows.length)} disabled={rows.length<2}><ChevronLeft size={17}/></button>
 <button type="button" aria-label={t("다음 값","Next point")} onClick={()=>choose((current+1)%rows.length)} disabled={rows.length<2}><ChevronRight size={17}/></button>
 </div>
 <div className="vaNumber" aria-live="polite" aria-atomic="true">
 <h3>{item.label}</h3>
 <strong>{fmt(item.value,unit)}</strong> <span>{view.measured||view.title}</span>
 </div>
 {rows.length>1&&<div className="vaCompare"><button type="button" aria-pressed={!!reference} onClick={()=>pin(reference?null:{raw,metric,index:current,label:item.label})}><Pin size={14}/>{reference?t("비교 해제","Unpin"):t("이 값과 비교","Pin to compare")}</button>
 {reference===item&&<span role="status">{t("다른 지점을 선택하세요","Pick another point")}</span>}</div>}
 {reference&&reference!==item&&<ComparedPoints {...{reference,item,fmt,unit,t}}/>}
 <dl>
 {details.slice(0,id==="5-41"?7:5).map(([label,v,u],k)=><div key={k}><dt>{label}</dt><dd>{fmt(v,u)}</dd></div>)}
 {!details.length&&rows.length>1&&<div><dt>{t("표시 범위","Displayed range")}</dt><dd>{fmt(rows.reduce((a,r)=>Math.min(a,r.value),Infinity),unit)} – {fmt(rows.reduce((a,r)=>Math.max(a,r.value),-Infinity),unit)}</dd></div>}
 {!details.length&&s&&<div><dt>{s.label}</dt><dd>{s.value}</dd></div>}
 </dl>
 {installGoal&&<InstallGoal goal={installGoal} t={t}/>}
 {!sample&&reportControl&&topicOf(id)&&<button className="vaDive" type="button" data-review-jump="" onClick={()=>reveal(reportControl.current,"center")}>
  {t("주간 보고서에 담을 결론 보기","Review for weekly report")}<ArrowDown size={16}/></button>}
 {!sample&&installGoal&&<TopicIntake id={id} lang={lang} t={t} inResult/>}
 {id==="5-33"&&report&&<EntryReturns {...{report,csvData,t}} step={item.label}/>}
 {item.expand&&<button type="button" className="vaDive" onClick={()=>dive(true)}>{item.action}<ChevronRight size={16}/></button>}
 {linked&&id==="5-21"&&trail.length===2&&!flow.scope.query&&flow.scope.ads?.get(item.label)&&<Link className="vaDive" data-return-ad="" href={lang==="en"?"/en":"/"} onNavigate={()=>flow.returnToAd(item.label)}>{t("이 광고의 세부 지표","Explore this ad")}<ChevronRight size={16}/></Link>}
 {linked?<>{!(id==="5-21"&&trail.length===2&&flow.scope.ads?.get(item.label))&&<GuidedNext id={id} item={item} value={fmt(item.value,unit)} candidates={[...candidates,...array.filter(a=>!candidates.includes(a)&&!organic)]}/> }<MoreWithReport except={id}/></>:<div className="vaLinks">
 {candidates.map((next,i)=>{
  const data=targets[groupForRoute(next.id)]?.raw;
  const same=!!raw?.length&&data===raw&&next.isSameData;
  const demo=!data?.length&&sample;
  const spendCheck=organic&&next.id==="5-18-cannibal";
  const why=spendCheck?t("채널별 지출 필요","Channel spend needed"):same?t("같은 자료","Same data"):demo?t("별도 예시","New example"):data?.length?t("열어둔 자료","Existing input"):t("다른 자료 필요","New input");
  const guide=getToolGuide(next.id==="9-6"?"5-6":next.id,lang);
  const needed=guide?.needs?.filter(r=>r.required).map(r=>r.label).slice(0,4).join(" · ");
  return <div key={next.id}>
  {!i&&<div className="vaPrompt">{next.question}</div>}
  <Link data-viz-next={next.id} href={next.href+(demo?"?example=1":"")} onNavigate={()=>frame.send({from:id,to:next.id,metric,index:current,levels:trail,raw,project:frame.project,label:[...trail.map(x=>x.label),item.label].join(" / "),leaf:item.label,value:fmt(item.value,unit),same,spendCheck})}>
  <span>{next.title}<small>{why}</small></span><ArrowUpRight size={17}/></Link>
  {!i&&!same&&!data?.length&&!demo&&(needed||typeof guide?.grain==="string")&&<small>{needed||guide.grain}</small>}
  </div>;
 })}
 </div>}
 </div></div>
 <button type="button" className="vaMore" onClick={()=>reveal(document.querySelector(".result-action-card,.operations-plan-board")||document.querySelector("[data-viz-original]"))}>{t("세부 분석과 근거","Full analysis & evidence")}<ArrowDown size={16}/></button>
 </section>;
}
