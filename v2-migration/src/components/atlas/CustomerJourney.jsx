"use client";
import {useState,useMemo,useRef} from "react";
import {ArrowLeft,ArrowRight,ChevronRight,Download} from "lucide-react";
import Papa from "papaparse";
import {useGuided} from "../guided/context";
import {num} from "./Plots";
import {demoOrders,compareOrders,readOrders} from "./returnCohorts";

const pct=v=>v==null?"—":num(100*v)+"%";
const pt=v=>v==null?"—":(v>1e-8?"+":"")+num(Math.abs(v)<1e-8?0:v*100)+"%p";
const titleMonth=(month,t)=>t(Number(month.slice(5))+"월",new Date(month+"-01").toLocaleString("en-US",{month:"short",timeZone:"UTC"}));
const label=(v,sample,t)=>!v?t("미분류","Unspecified"):sample?(v==="regular"?t("정가 구매","Full price"):t("쿠폰 사용","Coupon")):v;
const days="2026-03-31";
export function moveQuestion(){
 requestAnimationFrame(()=>{
  const h=document.querySelector(".dcStage h1");
  if(h){
   h.focus({preventScroll:true});
   if(h.getBoundingClientRect().top<0||h.getBoundingClientRect().top>window.innerHeight/2)h.closest(".dcStage").scrollIntoView({behavior:"instant",block:"start"});
  }
 });
}
function PairColumns({rows,metric,title,t,action}){
 const diff=rows[1][metric]-rows[0][metric];
 const max=Math.max(1,...rows.map(x=>x[metric]));
 return <button type="button" data-cohort-chart={metric} className="dcColumns" onClick={action}>
  <span>{title}</span><strong className={diff<0?"loss":diff===0?"neutral":"gain"}>{diff>0?"+":""}{num(diff)}{t("명","")}<ChevronRight size={17}/></strong>
  <span className="dcHist">{rows.map((r,i)=><span key={r.month} data-recent={!!i}>
   <b>{num(r[metric])}</b><i style={{height:r[metric]*75/max+"%"}}/>
   <small>{titleMonth(r.month,t)}</small>
  </span>)}</span>
 </button>
}
function Shares({d,t,sample,action}){
 const {a,b,groups}=d;
 const visible=groups.slice(0,6);
 return <div className="dcShares">
  <div className="dcSplitLegend"><b>{t("첫 구매 고객 구성","First-order mix")}</b><small>{t("색상별 고객군","By segment")}</small></div>
  {[a,b].map((r,i)=><button key={r.month} onClick={action} aria-label={r.month+" · "+t("비중 분석","Review mix")}>
   <strong>{titleMonth(r.month,t)}</strong><span>{groups.slice(0,6).map((g,j)=>{
    const share=(g[i?"b":"a"]?.n||0)/r.n;
    return <i key={j} data-tone={j} style={{width:share*100+"%"}}>{share>.18?pct(share):""}</i>
   })}</span>
  </button>)}
  <div className="dcGroups"><div><small>{t("30일 내 재구매","30-day repeat")}</small><small>{a.month}</small><small>{b.month}</small></div>
   {visible.map((g,i)=><div key={g.name}><b><i data-tone={i}/>{label(g.name,sample,t)}</b>
    {[g.a,g.b].map((x,j)=><span key={j}>{x?<><strong>{pct(x.rate)}</strong><small>{num(x.again)} / {num(x.n)}</small></>:"—"}</span>)}
   </div>)}
  </div>
 </div>
}
export function CustomerJourney({own,close,direct}){
 const {t}=useGuided();
 const [step,set]=useState(0),[issue,error]=useState(""),[current,adopt]=useState(null);
 const [end,date]=useState("");
 const input=useRef(null);
 const sample=!own;
 const d=useMemo(()=>own?current:compareOrders(readOrders(demoOrders(),t),days,t),[own,current,t]);
 const advance=i=>{set(i);moveQuestion()};
 if(!d)return <div className="dcSetup">
  <h1 tabIndex={-1} data-atlas-head="">{t("언제까지 주문 집계가 끝났나요?","When did order reporting close?")}</h1>
  <p>{t("파일에서 처음 관측한 구매를 기준으로 합니다. 월말부터 30일이 지난 최근 두 달을 비교해요. 취소·테스트 주문은 제외해 주세요.","First order observed in this file. We compare the last two months with 30 days of follow-up. Exclude canceled and test orders.")}</p>
  <form onSubmit={e=>{e.preventDefault();try{adopt(compareOrders(own,end,t));error("");advance(0)}catch(e){error(e.message);input.current?.focus()}}}>
   <label>{t("관측 완료일 (UTC)","Last complete day (UTC)")}<input ref={input} aria-invalid={!!issue} type="date" value={end} max={new Date().toISOString().slice(0,10)} required onChange={e=>{date(e.target.value);error("")}}/></label>
   <button type="submit" className="primary">{t("두 달 비교","Compare months")}<ArrowRight size={16}/></button>
  </form>
  {issue&&<p role="alert">{issue}</p>}
  <button className="textBtn" type="button" onClick={close}>{t("예시로 돌아가기","Back to example")}</button>
 </div>;
 const {a,b,groups,paired,fixed,mix,within,sparse}=d;
 const canSplit=paired&&groups.length<=6;
 const same=canSplit&&groups.every(g=>g.a.rate===g.b.rate);
 const firstDelta=b.n-a.n,secondDelta=b.again-a.again;
 const headline=step===0?(firstDelta>0&&secondDelta<0?
  t(<>첫 구매는 {num(firstDelta)}명 늘고<br/>재구매는 {num(-secondDelta)}명 줄었어요.</>,<>{num(firstDelta)} more first-time buyers.<br/>{num(-secondDelta)} fewer came back.</>):
  t(<>30일 내 재구매율<br/>{pct(a.rate)} → {pct(b.rate)}</>,<>30-day repeat rate<br/>{pct(a.rate)} → {pct(b.rate)}</>)):
 step===1?(same?t(<>고객군별 재구매율은<br/>그대로예요.</>,<>Each group’s repeat rate<br/>stayed the same.</>):t("어느 고객군에서 달라졌을까요?","Which group changed?")):
 canSplit?t(<>같은 구성이라면<br/>재구매율은 {pct(fixed)}예요.</>,<>With the prior mix,<br/>the rate is {pct(fixed)}.</>):
 t("누가 다시 구매했나요?","Who came back?");
 const description=step===0?t("30일 내 재구매율이 "+pct(a.rate)+"에서 "+pct(b.rate)+"로 바뀌었어요. "+(canSplit?sample?"쿠폰 고객이 늘어난 영향은 얼마나 될까요?":"고객 구성이 달라졌을까요?":"월별 모수를 확인하세요."),
 "The share buying again within 30 days went from "+pct(a.rate)+" to "+pct(b.rate)+". "+(canSplit?"Did the customer mix shift?":"Check both cohort sizes.")):
 step===1&&sample?t("정가 구매 고객은 100명에서 50명으로 줄고, 쿠폰 고객은 100명에서 250명으로 늘었어요.","Full-price buyers fell from 100 to 50. Coupon buyers grew from 100 to 250."):
 step===1?t("한 사람당 첫 주문의 고객군을 적용했습니다. 첫 달의 비중을 유지해 비교해 보세요.","Each buyer belongs to their first-order group. Hold the first month’s mix constant."):
 canSplit?sample?t("쿠폰을 끊기엔 근거가 부족해요. 다음 쿠폰 고객을 무작위로 나눠 안내 발송 여부에 따른 30일 재구매율을 비교해 보세요.","This doesn't establish coupon harm. Randomize a follow-up reminder for the next coupon cohort and compare 30-day repeat rates."):
 t("두 번째 달의 고객군별 재구매율에 첫 달 비중을 적용했어요. 집단 차이는 원인을 입증하지 않아요.","Second-month group rates weighted by the first month’s mix. This is descriptive."):
 t("같은 고객군이 두 달 모두 있어야 구성 변화를 분리할 수 있어요. 첫 구매 유형을 segment 열로 넣어 주세요.","Include shared first-order groups in the segment column to compare mix.");
 return <div className="dcStage" data-story="repeat" data-step={step}>
  <div className="dcStory">
   <h1 data-atlas-head="" tabIndex={-1}>{headline}</h1><p>{description}</p>
   <div className="dcActions">
    {direct}
    {step>0&&<button className="textBtn" onClick={()=>advance(step===2&&canSplit?1:0)}><ArrowLeft size={15}/>{t("이전","Back")}</button>}
    {step<2&&<button className={sample?"textBtn":"primary"} data-step-next="" onClick={()=>advance(step===0&&canSplit?1:2)}>{step===1?t("고객 비중을 같게 맞춰보기","Hold the mix constant"):canSplit?t("고객군별로 나눠보기","Break down by group"):t("월별 근거 보기","Check cohorts")}<ArrowRight size={18}/></button>}
    {step===2&&<button className="textBtn" data-cohort-reset="" onClick={()=>advance(0)}>{t("처음 그래프","Reset view")}</button>}
   </div>
   {sample&&<details className="dcHelp"><summary>{t("어떤 주문 파일이 필요한가요?","Which order file do I need?")}</summary>
    {t("주문번호, 익명 고객 ID, 주문일시(시간대 포함). 고객군별로 보려면 첫 주문의 고객군도 넣어 주세요. 월말부터 30일이 지난 두 달을 비교합니다.","Use order_id, anonymous customer_id and ordered_at with time zone. Add segment to split groups. Two months need 30 days of follow-up.")}</details>}
  </div>
  <section className="dcCanvas" aria-label={t("재구매 분석","Repeat purchases")}>
   <div className="dcCap"><b>{t("첫 구매월별 고객 수","Buyers by first purchase month")}</b><small>{a.month} → {b.month}</small></div>
   {step===0?<div className="dcTwin">
    <PairColumns t={t} rows={[a,b]} metric="n" title={t("첫 구매","First order")} action={()=>advance(canSplit?1:2)}/>
    <PairColumns t={t} rows={[a,b]} metric="again" title={t("30일 내 재구매","Repeat in 30 days")} action={()=>advance(canSplit?1:2)}/>
   </div>:step===1?<Shares {...{d,t,sample}} action={()=>advance(2)}/>:canSplit?
   <div className="dcMix">
    {[[a.month,a.rate],[t("첫 달 비중으로 환산","Prior mix"),fixed],[b.month,b.rate]].map(([label,value])=>
     <div key={label}><span>{label}</span><i><i style={{width:value/Math.max(a.rate,fixed,b.rate,.001)*100+"%"}}/></i><b>{pct(value)}</b></div>)}
    <footer><span>{t("그룹 내 변화","Within groups")} <b>{pt(within)}</b></span><span>{t("구성 변화","Mix shift")} <b>{pt(mix)}</b></span></footer>
    <small>{t("첫 달의 고객 비중 × 다음 달의 고객군별 재구매율 합계","Sum of first-month weights × second-month group rates")}</small>
   </div>:<div className="dcGroups">{[a,b].map(r=><div key={r.month}><b>{r.month}</b><span>{r.again} / {r.n}</span><b>{pct(r.rate)}</b></div>)}</div>}
   <div className="dcLegend">{step===0?<><span data-tone="old">{a.month}</span><span data-tone="new">{b.month}</span><small>{t("그래프별 눈금 다름","Separate scales")}</small></>:<small>{t("각 달의 첫 구매자 중 30일 내 재구매한 사람","First-time buyers who repurchased within 30 days")}</small>}</div>
  </section>
  <div className="dcBottom">
   <small>{sample?t("가상 주문 · 첫 구매자 ","Simulated orders · first buyers ")+num(a.n+b.n):t("파일 내 첫 구매 기준 · 미성숙 구매월 ","First order in file · immature months ")+d.excluded} · {d.end} UTC</small>
   {sample?<a download="example-orders.csv" href={"data:text/csv;charset=utf-8,"+encodeURIComponent("\uFEFF"+Papa.unparse([demoOrders().headers,...demoOrders().records]))}><Download size={15}/>{t("예시 주문 CSV","Example CSV")}</a>:
    <button className="textBtn" onClick={()=>{adopt(null);set(0);moveQuestion()}}>{t("관측 완료일 변경","Change cutoff")}</button>}
   {!sample&&sparse&&<small>{t("일부 고객군 30명 미만 또는 미관측 · 해석 주의","Missing or small groups under 30. Interpret cautiously.")}</small>}
  </div>
 </div>
}
