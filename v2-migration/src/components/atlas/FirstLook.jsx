"use client";
import {useMemo,useRef,useState} from "react";
import {ArrowRight,ArrowLeft,ChevronRight,Search,Clapperboard,PanelsTopLeft} from "lucide-react";
import {useGuided} from "../guided/context";
import {firstLook} from "./firstLookModel";
import {date,num,format} from "./Plots";
import RideStill from "./RideStill";
import "./firstLook.css";

const period=p=>date(p.start)+"–"+date(p.end);
const amount=(n,t)=>t(n>=10000&&n%1000===0?num(n/10000)+"만 원":num(n)+"원","₩"+num(n));
function Key({periods,t}){
 return <div className="flKey">{[periods.previous,periods.current].map((p,i)=>
  <span key={p.start}><i/><span>{i?t("이번 주","This week"):t("지난주","Last week")}</span>{period(p)}</span>)}</div>
}
function Bars({row,max}){
 return <span className="flBars">{[row.a,row.b].map(({result},i)=><span key={i}>
  <span className="flTrack"><i style={{width:(max?result/max*100:0)+"%"}}/></span><b>{num(result)}</b>
 </span>)}</span>
}
function Clips({data,selected,change,open,t}){
 const ad=data.ads[selected],rows=ad?ad.parts:data.ads.map(x=>x.g);
 const max=Math.max(...rows.flatMap(x=>[x.a.result,x.b.result]));
 return <div className="flFigure">
  <div className="flHead"><b>{ad?ad.g.name:t("영상별 구매 수","Purchases")}</b><Key periods={data.view.periods} t={t}/></div>
  {!ad?<div className="flClips">{rows.map((g,i)=>
   <button type="button" key={g.id} data-clip={g.code} onClick={()=>change(i)}
    aria-label={g.name+t(" 구매 "," purchases ")+num(g.a.result)+" → "+num(g.b.result)+t(" · 지면별 비교"," · compare placements")}>
    <RideStill packed={i===1}/>
    <span className="flName">{g.name}<ChevronRight size={18}/></span>
    <Bars row={g} max={max}/>
   </button>)}</div>:
  <div className="flParts">
   <div className="flImage" data-packed={selected===1}><RideStill packed={selected===1}/></div>
   <div><small>{t("지면별 구매 수","Purchases by placement")}</small>
   {rows.map(row=>{
    const reel=row.segment===data.top.segment;
    const Icon=reel?Clapperboard:PanelsTopLeft;
    return <button type="button" key={row.segment} data-placement-detail={row.segment} onClick={()=>open(row)}
     aria-label={row.segment+t(" 구매 "," purchases ")+num(row.a.result)+" → "+num(row.b.result)+t(" · 분석 열기"," · open analysis")}>
     <span className="flName"><Icon size={17}/>{reel?t("릴스","Reels"):t("피드","Feed")}<ChevronRight size={17}/></span>
     <Bars row={row} max={max}/>
    </button>})}</div>
  </div>}
 </div>
}
function Terms({data,selected,change,open,t}){
 const {queries,stage,view,groupName}=data;
 const compare=selected!==null;
 const max=Math.max(...queries.flatMap(({term:x})=>compare?[x.a.result,x.b.result]:[x.b.cost]));
 return <div className="flFigure flTerms">
  <div className="flHead"><b>{t("모바일 검색어","Mobile queries")}</b>
   {compare?<Key periods={view.periods} t={t}/>:<small>{t("이번 주","This week")} {period(view.periods.current)}</small>}
  </div>
  <div className="flQueryHead"><span>{t("광고그룹","Ad group")} · {groupName}</span><span>{compare?t("전환 수","Conversions"):t("광고비 / 전환 수","Spend / conversions")}</span></div>
  {queries.map(({term:x,i})=><button type="button" key={i} data-query={i} data-point={i===(compare?selected:data.zero.i)} onClick={()=>compare?open(data.top,i):change(i)}
   aria-label={x.term+" · "+(compare?num(x.a.result)+" → "+num(x.b.result)+t(" 전환 · 분석 열기"," conversions · open analysis"):amount(x.b.cost,t)+t(" · 전환 "," · conversions ")+num(x.b.result)+t(" · 지난주와 비교"," · compare weeks"))}>
   <span className="flName"><Search size={16}/>{x.term}<ChevronRight size={17}/></span>
   {compare?<Bars row={x} max={max}/>:<span className="flSpend"><span className="flTrack"><i style={{width:x.b.cost/max*100+"%"}}/></span>
    <span>{amount(x.b.cost,t)}</span><b>{num(x.b.result)}{t("건","")}</b></span>}
  </button>)}
  <small>{t("검색어 "+num(queries.length)+"개",num(queries.length)+" queries")}{stage.terms.byAd?"":t(" · 광고그룹 기준"," · ad group only")}</small>
 </div>
}
function copy(data,google,selected,t){
 if(google){
  const z=data.zero.term,loser=data.loss.term;
  if(selected===null)return {
   title:t(<>클릭 {num(z.b.clicks)}번, 전환 0건.<br/>이 검색어부터 뺄까요?</>,<>{num(z.b.clicks)} clicks. 0 conversions.<br/>Exclude this search?</>),
   text:t("‘"+z.term+"’에 "+amount(z.b.cost,t)+"을 썼어요. 이번 주 전환 감소와도 관련이 있을까요?",
    "“"+z.term+"” cost "+amount(z.b.cost,t)+". Did it account for the drop?"),
   cta:t("전환이 줄어든 검색어 찾기","Find the lost conversions")
  };
  const chosen=data.stage.terms.terms[selected];
  return {
   title:t(<>‘{loser.term}’<br/>전환 {num(data.loss.score)}건 감소</>,<>“{loser.term}” lost {num(data.loss.score)} conversions.</>),
   text:selected===data.zero.i||selected===data.loss.i?
    t("‘"+z.term+"’은 지난주에도 0건. 중고를 팔지 않는다면 제외를 검토하세요.","“"+z.term+"” also had zero last week. Consider excluding it if you sell only new bags."):
    t("‘"+chosen.term+"’은 "+num(chosen.b.result)+"건 그대로예요. 어떤 검색어와 제목이 맞지 않을까요?","“"+chosen.term+"” held at "+num(chosen.b.result)+". Which query might need a headline test?"),
   cta:t("검색어와 광고 제목 비교","Compare query and ad")
  };
 }
 const {top,lost,ads,feed}=data;
 if(selected===null)return {
  title:t(<>구매가 {num(lost)}건 줄었어요.<br/>이 광고, 끌까요?</>,<>Down {num(lost)} purchases.<br/>Turn off this ad?</>),
  text:t("두 영상에 매주 "+amount(top.group.b.cost,t)+"씩 썼어요. 구매가 줄어든 곳은 딱 한 곳이에요.",
    "Each video cost "+amount(top.group.b.cost,t)+" a week. Only one placement lost purchases."),
  cta:t("릴스와 피드 비교하기","Compare Reels and Feed")
 };
 if(selected===1)return {
  title:t(<>수납 영상은 두 곳 다<br/>구매가 그대로예요.</>,<>The trunk test held steady in both placements.</>),
  text:t("같은 주에 같은 지면에서 집행했어요. 구매가 줄어든 ‘"+top.group.name+"’도 나눠 볼까요?",
    "Same week, same placements. Check where “"+top.group.name+"” lost purchases."),
  cta:t(ads[0].g.name+" 비교하기","Inspect "+top.group.name)
 };
 const rate=format("perClick");
 return {
  title:t(<>릴스만 반토막,<br/>피드는 그대로예요.</>,<>Only Reels lost half its purchases.</>),
  text:t("릴스도 클릭 후 구매율은 "+rate(top.b.perClick)+" 그대로예요. 영상 전체를 내리기 전에 첫 장면부터 확인해 보세요.",
   "Feed held at "+num(feed.b.result)+". On Reels, "+rate(top.b.perClick)+" of clicks still led to purchases. Check the opening before pausing the ad."),
  cta:t("릴스 첫 3초 분석하기","Inspect the first 3 seconds")
 };
}
export default function FirstLook({begin,initialNetwork="meta"}){
 const {t}=useGuided();
 const [network,pick]=useState(initialNetwork),[selected,setSelected]=useState(null);
 const title=useRef(null);
 const data=useMemo(()=>firstLook(network,t),[network,t]);
 const google=network==="google";
 function change(next){
  setSelected(next);
  requestAnimationFrame(()=>{
   const node=title.current;
   if(!node)return;
   node.focus({preventScroll:true});
   const rect=node.getBoundingClientRect();
   const actions=node.closest(".flScene")?.querySelector(".flActions");
   const hidden=(actions?.getBoundingClientRect().bottom??0)+10-window.innerHeight;
   if(rect.top<8||rect.bottom>window.innerHeight)node.scrollIntoView({block:"start"});
   else if(hidden>0)window.scrollBy({top:Math.min(hidden,rect.top-8),behavior:"instant"});
  });
 }
 if(!data)return <div role="status"><h1 tabIndex={-1} data-atlas-head="">{t("내 광고 리포트 분석","Analyze an ad report")}</h1>
  <p>{t("이 예시를 비교할 자료가 부족해요.","Insufficient sample data for this comparison.")}</p>
  <button type="button" className="textBtn" onClick={()=>{pick(google?"meta":"google");setSelected(null)}}>{google?"Meta":"Google Ads"}</button></div>;
 const open=(row,i)=>begin(data.p,row,i);
 const {title:question,text,cta}=copy(data,google,selected,t);
 const intro=selected===null,advance=intro||(!google&&selected===1);
 const Chart=google?Terms:Clips;
 return <section className="flScene" data-quiz={network} data-compare={!intro} aria-labelledby="firstQuestion">
  <div className="flTabs">
   <div role="group" aria-label={t("예시 매체","Sample platform")}>
    {["meta","google"].map((k,i)=><button key={k} type="button" data-switch={k} aria-pressed={network===k}
     onClick={()=>{if(k!==network){pick(k);setSelected(null)}}}>{i?"Google Ads":"Meta"}</button>)}
   </div>
   <span>{t("가상 실습","Simulation")}</span>
  </div>
  <div className="flCopy" aria-live="polite" aria-atomic="true">
   <h1 tabIndex={-1} ref={title} data-atlas-head="" id="firstQuestion">{question}</h1>
   <p>{text}</p>
  </div>
  <Chart {...{data,selected,change,open,t}}/>
  <div className="flActions">
   <button type="button" className="primary" data-open-case="" data-placement="guided-scout" onClick={()=>
    advance?change(google?data.loss.i:0):open(data.top,google?data.loss.i:undefined)}>{cta}<ArrowRight size={19}/></button>
   {!intro&&<button type="button" className="textBtn" onClick={()=>change(null)}><ArrowLeft size={15}/>{t("처음으로","Restart")}</button>}
  </div>
 </section>
}
