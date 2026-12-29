"use client";
import {useMemo,useState,useLayoutEffect,useRef,useSyncExternalStore} from "react";
import {Filter,RefreshCw,FlaskConical,ChartPie} from "lucide-react";
import {previousTopic,topicTools} from "./topicRoutes";
import {TopicCases,OpenAnalysis} from "./TopicCases";
import Image from "next/image";
import {ArrowRight,ArrowLeft,ChevronRight,Search,SlidersHorizontal} from "lucide-react";
import {useGuided} from "../guided/context";
import {num,date} from "./Plots";
import {CustomerJourney,moveQuestion} from "./CustomerJourney";
import {placementEvidence,allowance,rental,queryTest,hookCheck} from "./decisionModel";
import {PriceFields} from "./OrderCheck";
import {firstLook} from "./firstLookModel";
import "./firstLook.css";
import "./decisionLab.css";

const rate=x=>Number.isFinite(x)?num(x*100)+"%":"—";
const money=(n,t)=>t(n>=10000&&n%1000===0?num(n/10000)+"만 원":num(n)+"원","₩"+num(n));
const signed=(n,t)=>n==null?"—":(n<0?"−":n>0?"+":"")+money(Math.abs(n),t);
const period=p=>date(p.start)+"–"+date(p.end);
function Actions({back,next,children,inspect,t}){
 return <div className="dcActions">{back&&<button type="button" className="textBtn" onClick={back}><ArrowLeft size={16}/>{t("이전","Back")}</button>}
 <button type="button" className="primary" data-step-next="" onClick={next}>{children}<ArrowRight size={17}/></button>
 {inspect&&<button type="button" className="textBtn" data-inspect-ad="" onClick={inspect}>{t("원본 분석","Full analysis")}</button>}</div>
}
function Frame({test=false}){
 return <span className="dcFrame" data-fold={test} aria-hidden="true"><Image unoptimized src="/images/atlas-folding-ad.webp" width={1152} height={768} alt=""/></span>;
}
function Trend({a,b,children}){
 return <div className="dcTrend"><span>{children}</span><b>{rate(a)}</b><ArrowRight size={15}/><strong>{rate(b)}</strong></div>
}
function Video({data,begin,t}){
 const {top,feed,p,view}=data;
 const [step,set]=useState("both"),[values,change]=useState(rental),[editing,edit]=useState(false);
 const {amount}=allowance(values,"KRW",true);
 const {items,overall}=placementEvidence([top,feed],amount);
 const max=Math.max(...items.map(x=>Math.abs(x.now.gap||0)),1);
 const both=step==="both",isFeed=step==="feed",row=isFeed?feed:top;
 const advance=s=>{edit(false);set(s);moveQuestion()};
 const check=hookCheck(row);
 const inspect=()=>begin(p,row);
 const keep=t("첫 3초만 주행 장면에서 프레임이 접히는 클로즈업으로 바꿔요. 피드·입찰·나머지 컷은 유지하고 7일 뒤 시청률과 구매 단가를 확인하세요.","Test the folding hinge instead of riding for the first three seconds. Keep Feed, bids and later shots fixed. Check plays and purchase cost in 7 days.");
 const plan=()=>begin(p,row,null,{brief:keep});
 const current=overall.status==="even"?t("광고비를 딱 건졌어요.","The ad breaks even."):overall.status==="unpriced"?t("마진을 확인하세요.","Check the margin."):t("광고비 차감 후 ","After ads ")+signed(overall.gap,t);
 return <div className="dcStage" data-story="meta" data-step={step}>
  <div className="dcStory"><h1 tabIndex={-1} data-atlas-head="">{both?<>{current}<br/>{t("릴스도 그럴까요?","What about Reels?")}</>:isFeed?t("피드 구매는 그대로예요.","Feed purchases held steady."):check?t("첫 3초만 바꿔볼까요?","Test a new opening?"):t("릴스 지표 확인","Check the Reel")}</h1>
  <p>{both?t("같은 자전거 대여 영상에 쓴 "+money(overall.cost,t)+". 피드와 릴스에서 각각 얼마가 남았을까요?","One rental ad, "+money(overall.cost,t)+" in spend. What did each placement contribute?"):
  isFeed?t("피드는 두 주 모두 "+num(feed.b.result)+"건. 같은 영상의 릴스에서만 구매가 "+num(data.lost)+"건 줄었어요.","Feed held at "+num(feed.b.result)+" purchases. Reels alone lost "+num(data.lost)+"."):
  t("노출은 그대로인데 3초 시청률이 반 토막 났어요. 클릭당 구매 비율은 같아요. 주행 대신 접히는 순간을 먼저 보여주는 실험입니다.","Exposure held steady. Three-second plays per impression halved, purchases per click held. Try opening with the fold.")}</p>
  <Actions t={t} back={!both?()=>advance("both"):null} next={both||isFeed?()=>advance("reels"):check?plan:inspect} inspect={!both?inspect:null}>
  {both||isFeed?t("릴스에서 달라진 지표","Investigate Reels"):t("첫 장면 실험 설계","Plan the opening test")}</Actions>
  </div>
  <section className="dcCanvas dcVideo">
   <div className="dcCap"><b>{both?t("출근길 주행 · 광고비 차감 후","City ride · after ad spend"):row.segment}</b><small>{!both&&period(view.periods.previous)+" → "}{period(view.periods.current)}</small></div>
   {both?<div className="dcBreakdown"><Frame/>
    <div>{items.map((x,i)=><button key={x.segment} type="button" data-pick-placement={x.segment} onClick={()=>advance(i?"feed":"reels")}>
     <span className="dcSplitLegend"><b>{i?"Feed":"Reels"}</b><strong className={x.now.gap<0?"loss":"gain"}>{signed(x.now.gap,t)}<ChevronRight size={15}/></strong></span>
     <span className="dcDiverge"><i data-negative={x.now.gap<0} style={{width:Math.abs(x.now.gap||0)*50/max+"%"}}/></span>
     <small>{t("구매 ","Orders ")+num(x.b.result)+t("건 · 지출 "," · Spend ")+money(x.b.cost,t)}</small>
    </button>)}
    <button className="dcEdit" aria-expanded={editing} onClick={()=>edit(!editing)}><SlidersHorizontal size={15}/>{amount==null?t("금액 수정","Check amounts"):t("건당 마진 ","Unit contribution ")+money(amount,t)+t(" 가정"," assumption")}</button>
    </div></div>:<>
    {!isFeed&&<div className="dcFrames"><div><Frame/><b>{t("현재 · 주행","Now · riding")}</b></div><div><Frame test/><b>{t("실험안 · 접기","Test · folding")}</b></div></div>}
    <Trend a={row.a.hook} b={row.b.hook}>{t("3초 조회 / 노출","3s plays / impr.")}</Trend>
    <Trend a={row.a.ctr} b={row.b.ctr}>{t("링크 클릭률","Link CTR")}</Trend>
    <Trend a={row.a.perClick} b={row.b.perClick}>{t("구매 / 링크 클릭","Orders / clicks")}</Trend>
    <small>{t("같은 광고 · 구매 ","Same ad · orders ")+row.a.result+" → "+row.b.result+t("건 · 원인은 미확인"," · cause unknown")}</small>
   </>}
   {both&&editing&&<div className="dcEditBox"><PriceFields values={values} set={change} unit="KRW" orders t={t}/><small>{t("(순매출 − 변동비) × 구매 수 − 광고비 · 고정비 제외","(Net sales − variable costs) × purchases − spend · before overhead")}</small></div>}
  </section>
  <div className="dcBottom"><small>{t("가상 대여 서비스 · 합성 이미지 · 주문 1건당 같은 마진 가정","Simulated rentals · generated images · same margin per order")}</small></div>
 </div>
}
function SearchDecision({data,t,begin}){
 const {p,top,queries,zero,loss,view}=data;
 const [selected,set]=useState(null);
 const active=queries.find(x=>x.i===selected);
 const query=active?.term;
 const current=top.group.rows[0].copy[0];
 const next=queryTest(query,current,t("15인치 노트북 수납 가능","Fits a 15 inch laptop"));
 const move=i=>{set(i);moveQuestion()};
 const inspect=()=>begin(p,top,selected);
 const plan=()=>begin(p,top,selected,{brief:t("‘"+query.term+"’의 "+current+" 제목을 ‘"+next+"’로 바꾼 실험군만 분리. 입찰과 도착 페이지는 유지. 7일 뒤 클릭률과 전환 단가를 함께 확인.","Test “"+next+"” against “"+current+"”. Keep the page and bids fixed. Check CTR and CPA in 7 days."),draft:next});
 const peak=Math.max(...queries.map(x=>x.term.a.result));
 const empty=selected===zero.i;
 return <div className="dcStage" data-story="google">
 <div className="dcStory"><h1 data-atlas-head="" tabIndex={-1}>{!active?t(<>전환 {num(loss.score)}건 감소.<br/>‘중고’를 빼면 될까요?</>,<>{num(loss.score)} fewer conversions.<br/>Exclude “used”?</>):empty?t("지난주에도 전환은 0건이었어요.","Zero last week, too."):next?t("‘15인치’를 제목에 넣어볼까요?","Try “15 inch” in the headline?"):t("이 검색어는 변화가 없어요.","This query held steady.")}</h1>
 <p>{!active?t("‘"+zero.term.term+"’에 "+money(zero.term.b.cost,t)+"을 썼어요. 정작 전환이 줄어든 검색어는 따로 있어요.","“"+zero.term.term+"” cost "+money(zero.term.b.cost,t)+", but a different query lost conversions."):
 empty?t("새 제품만 판매한다면 집계가 끝난 뒤 [중고 노트북 가방]만 일치 제외 후보로 검토하세요. 전환 감소는 설명하지 못해요.","If you only sell new bags, review [used laptop bag] as an exact negative after reporting closes. It doesn't explain the decline."):
 next?t("노출은 같고 클릭률은 하락했어요. 실제 수납 가능한 크기를 제목에서 확인시키는 실험입니다.","Impressions stayed flat and CTR fell. Try stating the verified laptop size up front."):
 t("같은 광고그룹에서 전환이 줄어든 검색어를 확인하세요.","Look for the query that lost conversions in this group.")}</p>
 <Actions t={t} back={active?()=>move(null):null} inspect={active?inspect:null} next={next?plan:()=>move(loss.i)}>{next?t("제목 실험 설계","Plan a headline test"):t("전환이 줄어든 검색어 보기","Find the lost conversions")}</Actions></div>
 <section className="dcCanvas dcSearch">
 <div className="dcCap"><b>{active?query.term:data.groupName+t(" · 모바일"," · mobile")}</b><small>{period(view.periods.previous)} → {period(view.periods.current)}</small></div>
 {!active?<><div className="dcSearchHead"><span>{t("검색어 · 최근 지출","Query · latest spend")}</span><span>{t("전환 수","Conversions")}</span></div>
 {queries.map(({term:x,i})=><button type="button" key={i} data-decide-term={i} className="dcTerm" onClick={()=>move(i)}>
   <span><b><Search size={15}/>{x.term}</b><small>{money(x.b.cost,t)}</small></span>
   <span className="dcTwinBar">{[x.a,x.b].map((y,j)=><span key={j}><i style={{width:y.result*100/peak+"%"}}/><b>{num(y.result)}</b></span>)}</span><ChevronRight size={17}/>
  </button>)}
  <div className="dcLegend"><span data-tone="old">{t("전주","Prior")}</span><span data-tone="new">{t("최근","Latest")}</span></div></>:<>
  <Trend a={query.a.ctr} b={query.b.ctr}>{t("클릭률","CTR")}</Trend>
  <div className="dcTrend"><span>{t("전환 수","Conversions")}</span><b>{num(query.a.result)}</b><ArrowRight size={15}/><strong>{num(query.b.result)}</strong></div>
  {next&&<div className="dcHeadline"><small>{t("광고그룹 내 제목 예시","One group headline")}</small><p>{current}</p><small>{t("실험안 · 실제 15인치 수납 가능 가정","Test · assumes 15-inch fit")}</small><b>{next}</b></div>}
  <small>{t("검색어는 광고그룹 기준 · 실제 노출 제목은 알 수 없어요.","Query totals are for the group. Served headline unknown.")}</small></>}
 </section>
 <div className="dcBottom"><small>{t("가상 검색어 보고서 · 위 검색어 3개 · 기여 전환 포함","Simulated search report · three queries · attributed conversions")}</small></div>
 </div>
}

function PaidDecision({mode,begin,t}){
 const data=useMemo(()=>firstLook(mode,t),[mode,t]);
 if(!data)return <p role="alert">{t("예시의 기간과 근거를 확인할 수 없습니다.","Sample evidence unavailable.")}</p>;
 return mode==="meta"?<Video {...{data,begin,t}}/>:<SearchDecision {...{data,begin,t}}/>;
}
// History belongs to the document. Direct visits and the server have no previous selection.
function listenToVisits(change){
 window.addEventListener("popstate",change);
 return ()=>window.removeEventListener("popstate",change);
}
export default function DecisionLab({begin,orders,onClear,upload}){
 const {t}=useGuided();
 const topics=[
  ["budget",ChartPie,t("예산","Budget"),t("어디서 줄일까?","Where to cut?")],
  ["funnel",Filter,t("퍼널","Funnel"),t("어디서 이탈할까?","Where do users leave?")],
  ["repeat",RefreshCw,t("리텐션","Retention"),t("다시 구매할까?","Who comes back?")],
  ["experiment",FlaskConical,t("실험","Experiments"),t("어느 안을 쓸까?","Which variant wins?")]
 ];
 const prev=useSyncExternalStore(listenToVisits,previousTopic,()=>undefined);
 const [choice=prev,setChoice]=useState();
 const mode=orders?"repeat":choice?.mode||topics[0][0];
 const select=id=>setChoice({mode:id});
 const lab=useRef(null);
 useLayoutEffect(()=>{
   if(orders)return;
   if(!prev||!Object.hasOwn(topicTools,prev.mode))return;
   const task=requestAnimationFrame(()=>{
    const host=lab.current;
    if(!host||!host.querySelector('[data-story="'+prev.mode+'"]')||
     (document.activeElement!==document.body&&!document.activeElement.matches('[data-atlas-head]')))return;
    const control=(prev.example&&host.querySelector('[data-direct="example"]'))||host.querySelector('[data-direct="'+prev.mode+'"]');
    if(!control)return;
    control.focus({preventScroll:true});
    const r=control.getBoundingClientRect();
    if(r.top<70||r.bottom>window.innerHeight-12)control.scrollIntoView({block:"center",behavior:"instant"});
   });
   return ()=>cancelAnimationFrame(task);
 },[orders,prev]);
 const ads=mode==="meta"||mode==="google";
 const open=id=>{select(id);moveQuestion()};
 return <section className="dcLab" ref={lab}>
  {!orders?<div className="dcTop" role="group" aria-label={t("어떤 고민이 있나요?","Choose a question")}>
   {topics.map(([id,Icon,title,q])=><button type="button" data-switch={id} key={id} aria-pressed={mode===id} onClick={()=>select(id)}><Icon size={22} strokeWidth={1.9}/><span><b>{title}</b><small>{q}</small></span></button>)}
  </div>:<button type="button" className="textBtn" onClick={onClear}><ArrowLeft size={15}/>{t("사례로 돌아가기","Back to examples")}</button>}
  <div className="dcLabel">{orders?orders.isSample?t("예시 주문 파일 · 이 탭에서만 분석","Example order file · this tab only"):t("내 주문 · 이 탭에서만 분석","My orders · this tab only"):t("가상 데이터로 보는 예시","Interactive example · simulated data")}</div>
  {mode==="repeat"?<CustomerJourney own={orders} close={onClear} direct={!orders&&<OpenAnalysis mode={mode} upload={upload}/>}/>:ads?<PaidDecision key={mode} {...{mode,begin,t}}/>:<TopicCases mode={mode} t={t} point={choice?.point} goal={choice?.goal} key={choice?.goal??mode}/>}
  {!orders&&<div className="dcAds"><span>{t("광고 운영 사례","Ad decisions")}</span>
   {[["meta",t("Meta · 릴스 손익","Meta · Reels margin")],["google",t("Google · 검색어별 전환","Google · search terms")]].map(([id,title])=>
    <button type="button" data-switch={id} key={id} aria-pressed={mode===id} onClick={()=>open(id)}>{title}<ChevronRight size={16}/></button>)}
   </div>}
 </section>
}
