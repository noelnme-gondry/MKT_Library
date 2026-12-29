"use client";
import {useMemo,useRef,useState} from "react";
import {ArrowRight,ArrowLeft,ChevronRight,FileUp} from "lucide-react";
import {useGuided} from "../guided/context";
import {discoverReport,pairMeasures} from "./reportDiscovery";
import {publicCase} from "./publicCases";
import "./discoveryPanel.css";

const finite=Number.isFinite;
const number=v=>finite(v)?v.toLocaleString("en-US",{maximumFractionDigits:v!==0&&Math.abs(v)<.1?6:2}):"—";
const percent=v=>finite(v)?v!==0&&Math.abs(v)<.0005?"<0.05%":number(Math.round(1000*v)/10)+"%":"—";
const gap=(a,b)=>percent((a-b)/b);
const money=(v,currency)=>finite(v)?(currency?currency+" ":"")+number(v):"—";

function question(s,d,t,detail){
 const {kind,left:a,right:b,group,item:x}=d;
 const label=group?.label||x.label,unit=s.currency;
 const share=percent((a?.cost??x.cost)/s.totals.cost);
 if(kind==="zero"){
  const different=b&&x.channel!==b.anchor.channel;
  return detail?{
   title:different?t("두 캠페인의 목표부터 확인하세요","Check what each campaign optimizes for"):t(label+" 0건, 집계는 끝났나요?","Has reporting caught up?"),
   note:different?t("캠페인 유형이 달라요. 조회가 목표라면 전환만으로 중단을 결정하기 어려워요.","These are different campaign types. A campaign meant for views needs its own success metric."):
   t("광고를 끄기 전에 전환 이벤트와 집계 지연을 확인하세요. 기간 합계로는 언제부터 0건인지 알 수 없어요.","Check the conversion action and reporting lag. Totals do not show when results stopped.")
  }:{
   title:t(<>광고비의 {share}를 쓰고<br/>{label} 0건, 꺼야 할까요?</>,<>{share} of spend. Zero {label.toLowerCase()}.<br/>Pause it?</>),
   note:t(a.name+"에 "+money(a.cost,unit)+" 지출. "+(different?"비교할 캠페인의 유형이 다릅니다.":"파일에 기록된 값은 0건이에요."),
    a.name+" spent "+money(a.cost,unit)+". "+(different?"Campaign types differ.":"The reported count is zero.")),
   action:t("중단 전에 확인할 것","Check before pausing")
  };
 }
 if(detail&&d.linkOnly)return {
  title:t(<>링크 클릭 한 번에<br/>{number(a.cpa/b.cpa)}배를 썼어요.</>,<>Link clicks cost {number(a.cpa/b.cpa)}× as much.</>),
  note:t("노출 1,000회당 비용과 링크 클릭률을 비교하세요. 클릭 이후 구매 여부는 알 수 없어요.","Compare cost per thousand impressions with link click rate. Purchases are unknown.")
 };
 if(detail){
  const traffic=!!(a.clicks&&b.clicks);
  const highClick=a.cpc>b.cpc*1.001,lowRate=a.perClick<b.perClick*.999;
  return {
   title:t(<>{label} 단가가<br/>{number(a.cpa/b.cpa)}배예요.</>,<>Cost per result is {number(a.cpa/b.cpa)}× as high.</>),
   note:!traffic?t("클릭 수가 없어 유입과 클릭 후 성과를 나눌 수 없어요. 광고별 일일 클릭을 추가하세요.","Add daily ad clicks to separate traffic costs from post-click performance."):
    highClick&&lowRate?t("클릭 단가는 "+gap(a.cpc,b.cpc)+" 높고, 클릭 100회당 성과는 "+percent(1-a.perClick/b.perClick)+" 적어요.", "Clicks cost "+gap(a.cpc,b.cpc)+" more, with "+percent(1-a.perClick/b.perClick)+" fewer results per 100 clicks."):
    lowRate?t("클릭 100회당 성과가 적어요. 광고에서 기대한 내용을 도착 페이지에서 찾을 수 있는지 확인하세요.","Fewer results per 100 clicks. Check the ad promise against its landing page."):
    t("클릭 단가 차이가 커요. 지면별 노출 단가와 클릭률을 나눠 보세요.","Check impression costs and click rates by placement.")
  };
 }
 const different=a.cost!==b.cost;
 const particle=/[가-힣]$/.test(label)&&(label.charCodeAt(label.length-1)-44032)%28?"은":"는";
 const title=kind==="reversal"?
  t(<>{gap(a.cost,b.cost)} 더 썼는데<br/>{label}{particle} {number(b.result-a.result)}건 적어요.</>,<>{gap(a.cost,b.cost)} more spend.<br/>{number(b.result-a.result)} fewer {label.toLowerCase()}.</>):
  kind==="cheap"?t(<>클릭은 {percent(1-a.cpc/b.cpc)} 싼데<br/>건당 비용은 {number(a.cpa/b.cpa)}배?</>,<>Cheaper clicks, but {number(a.cpa/b.cpa)}× the cost per result?</>):
  t(<>같은 {label} 목표인데<br/>건당 비용이 {number(a.cpa/b.cpa)}배?</>,<>Same metric, {number(a.cpa/b.cpa)}× the cost per result?</>);
 return {title,note:d.linkOnly?t("노출 단가와 클릭률 중 어디서 차이가 났을까요?","Both campaigns count link clicks. Compare their CPM and link CTR."):t((different?"지출 상위 두 캠페인":"지출이 같은 두 캠페인")+"을 비교했어요. "+(a.clicks&&b.clicks?"클릭 단가와 클릭 100회당 성과, 어디서 갈렸을까요?":"한 건에 얼마씩 썼을까요?"),
  "Compare the two highest spenders. "+(a.clicks&&b.clicks?"What changed between clicks and outcomes?":"How much did each result cost?")),
  action:t("단가 차이 뜯어보기","Break down the gap")};
}

function Rank({s,d,onClick,t}){
 const {left:a,right:b}=d;
 const left=[a,b].sort((x,y)=>y.cost-x.cost),right=[a,b].sort((x,y)=>y.result-x.result);
 const swap=left[0]!==right[0];
 const cell=(x,price)=><span className="rdEnd" key={x.anchor.row} data-a={x===a} title={x.name}>
  <span>{x.name}</span><b>{number(price?x.cost:x.result)}</b></span>;
 return <button className="rdRank" type="button" onClick={onClick}>
  <span className="rdAxis"><span>{t("광고비","Spend")} {s.currency}</span><span>{d.group.label} {t("건수","")}</span></span>
  <span className="rdSlopes">
   <span>{left.map(x=>cell(x,true))}</span>
   <svg aria-hidden="true" viewBox="0 0 200 160" preserveAspectRatio="none">
    {left.map((x,i)=>{
     const start=i?132:28,stop=swap?160-start:start;
     const path="M10 "+start+" C90 "+start+" 110 "+stop+" 190 "+stop;
     return <g key={x.anchor.row} data-a={x===a}>
      <path d={path} stroke="white" strokeWidth="14"/><path d={path} stroke="currentColor" strokeWidth="6"/>
      <circle cx="10" cy={start} r="6"/><circle cx="190" cy={stop} r="6"/>
     </g>
    })}
   </svg>
   <span>{right.map(x=>cell(x,false))}</span>
  </span>
  <span className="rdFoot">{t("두 캠페인의 순위","Rank within this pair")}<ChevronRight size={16}/></span>
 </button>
}
function Evidence({s,d,t,select}){
 const zero=d.kind==="zero",entries=[d.left,d.right].filter(Boolean);
 const traffic=entries.every(x=>x.clicks>0);
 const keys=d.linkOnly&&entries.every(x=>x.impressions>0)?["cpm","linkRate","cpa"]:zero?["cost","impressions","result"]:traffic?["cpc","per100","cpa"]:["cost","result","cpa"];
 const labels={cpm:"CPM",linkRate:t("링크 클릭률 %","Link CTR %"),cost:t("지출","Spend"),impressions:t("노출","Impressions"),result:d.group.label,cpa:t("건당 비용","Cost / result"),per100:t("클릭 100회당 성과","Results / 100 clicks"),cpc:t("클릭당 비용","Cost / click")};
 const values=entries.map(pairMeasures);
 const Entry=select?"button":"div";
 return <div className="rdDetails">
 <div className="rdNames">{entries.map((x,i)=><span data-a={i===0} key={x.anchor.row}>{x.name}{x.anchor.channel&&x.name!==x.anchor.channel?" · "+x.anchor.channel:""}</span>)}</div>
 {keys.map(k=>{
  const max=Math.max(...values.map(v=>v[k]??0));
  return <div className="rdMeasure" key={k}><span>{labels[k]} {["cost","cpa","cpc","cpm"].includes(k)&&s.currency}</span>
   {entries.map((x,i)=><Entry className="rdValue" data-a={i===0} key={x.anchor.row} {...(select?{type:"button","aria-label":x.name+" · "+labels[k]+" "+number(values[i][k]),onClick:()=>select(x)}:{})}>
    <i><i style={{width:(max&&finite(values[i][k])?values[i][k]*100/max:0)+"%"}}/></i><b>{number(values[i][k])}</b>
   </Entry>)}
  </div>
 })}
 <small>{!zero&&!d.linkOnly&&traffic?t("클릭 100회당 성과는 성과 ÷ 클릭 × 100입니다. 조회 후 성과도 포함될 수 있어요.","Results ÷ clicks × 100. May include view-through outcomes."):t("표시된 기간 합계 · 날짜별 변화 미확인","Period totals only · no daily trend")}</small>
 </div>
}

export function DiscoveryPanel({snapshot:s,finding:d,select,controls,heading,upload}){
 const {t}=useGuided();
 const [detail,show]=useState(false);
 const localTitle=useRef(null);
 const title=heading||localTitle;
 const copy=question(s,d,t,detail);
 const switchView=next=>{
  show(next);
  requestAnimationFrame(()=>{
   const el=title.current;if(!el)return;
   el.focus({preventScroll:true});
   if(el.getBoundingClientRect().top<4)el.scrollIntoView({block:"start",behavior:"instant"});
  });
 };
 const scope=[d.left.anchor.segment,d.left.anchor.channel].filter(Boolean).join(" · ");
 const notes=d.kind==="zero"?t("전체 지출 기준","Share of total spend"):[d.group.label+t(" 기준",""),scope,t("지출 상위 2개","top 2 by spend")].filter(Boolean).join(" · ");
 return <section className="flScene rdPanel" data-discovery={d.kind} data-detail={detail}>
  {controls}
  <div className="flCopy" aria-live="polite" aria-atomic="true">
   <h1 ref={title} tabIndex={-1} data-atlas-head="">{copy.title}</h1>
   <p>{copy.note}</p>
   {[d.left,d.right].filter(x=>x?.unknownCost>0).map(x=><small className="rdScope" key={x.anchor.row}>
    {t(x.name+" · 목표 미기재 "+money(x.unknownCost,s.currency)+" 제외",x.name+" · "+money(x.unknownCost,s.currency)+" excluded (unspecified goal)")}
   </small>)}
  </div>
  <div className="flFigure">
   <div className="rdCap"><b>{notes}</b>{s.range?.start&&<small>{s.range.start} – {s.range.end}</small>}</div>
   {!detail&&d.right&&d.left.cost!==d.right.cost&&d.left.result!==d.right.result?<Rank {...{s,d,t}} onClick={()=>switchView(true)}/>:<Evidence {...{s,d,t}} select={select}/>}
  </div>
  <div className="flActions">
   {!detail?<button type="button" className="primary" data-breakdown="" onClick={()=>switchView(true)}>{copy.action}<ArrowRight size={18}/></button>:
   <><button type="button" className="textBtn" onClick={()=>switchView(false)}><ArrowLeft size={16}/>{t("처음 비교","Overview")}</button></>}
   {detail&&upload&&<button type="button" className="primary" onClick={upload}><FileUp size={16}/>{t("내 파일로 찾기","Check my file")}</button>}
   {select&&<button type="button" className={detail?"primary":"textBtn"} data-inspect-source="" onClick={()=>select(d.left)}>{t("원본 행 확인","Inspect source rows")}<ChevronRight size={16}/></button>}
  </div>
 </section>
}

export default function PublicReports({practice,upload}){
 const {t}=useGuided(),[network,pick]=useState("meta");
 const s=useMemo(()=>publicCase(network,t),[network,t]);
 const d=useMemo(()=>discoverReport(s),[s]);
 const controls=<div className="flTabs">
  <div role="group" aria-label={t("공개 예시","Public examples")}>
  {["meta","google"].map(k=><button type="button" key={k} data-switch={k} aria-pressed={network===k} onClick={()=>pick(k)}>{k==="meta"?"Meta":"Google Ads"}</button>)}
  </div>
  <span>{t("공개 예시 · 이름 축약","Public sample · short names")}</span>
 </div>;
 return <div className="rdHome">
  <DiscoveryPanel key={network} snapshot={s} finding={d} controls={controls} upload={upload}/>
  <div className="rdOrigin"><small>{network==="meta"?t("구매 캠페인 "+d.matched+"개 중 지출 상위 2개","Top spenders among "+d.matched+" purchase campaigns"):t("캠페인 "+s.items.length+"개 · 유형별 목표 확인 필요",""+s.items.length+" campaigns with different campaign types")}</small>
  <button type="button" className="textBtn" data-practice="" onClick={()=>practice(network)}>{t("14일 가상 실습","14-day simulation")}<ArrowRight size={15}/></button></div>
 </div>
}

export function LimitedInsight({s,d,heading,select,t}){
 const x=d.item,weight=s.totals.cost,leading=s.groups[0];
 const clicks=x.clicks,click=s.g?t("클릭","clicks"):t("링크 클릭","link clicks");
 const unit=money(x.cpa,s.currency);
 let title,note,action=t("원본 행과 필요한 열 보기","See row and required fields");
 switch(d.kind){
  case "noCostZero":
   title=t(number(clicks)+"회 클릭, 기록된 전환은 0건",number(clicks)+" clicks, zero recorded conversions");
   note=t("지출은 알 수 없어요. 전환 액션과 집계 지연을 확인하고 비용 열을 추가하세요.","Check conversion actions and reporting lag. Add Cost to measure spend.");break;
  case "noConversions":
   title=finite(x.cpa)?t("클릭 한 번에 "+unit+". 전환은 몇 건일까요?",unit+" per click. How many converted?"):t("이 캠페인에서 전환이 발생했을까요?","Did this campaign generate conversions?");
   note=t("전환수 열이 없습니다. 전환을 0건으로 보지 않아요.","Conversions were not exported. The count is unknown.");break;
  case "unlinked":
   title=t("링크 클릭 "+number(x.result)+"회, 몇 번이나 도착했을까요?",number(x.result)+" link clicks. How many reached the page?");
   note=t("랜딩 페이지 조회 "+number(d.visit.result)+"건은 다른 캠페인 기록이에요. 같은 캠페인에서 두 열을 함께 받아야 비교할 수 있어요.",number(d.visit.result)+" landing page views belong to a different campaign. Export both metrics for the same campaign.");break;
  case "unknown":
   title=t("지출의 "+percent(d.cost/weight)+", 성과를 확인할 수 없어요","Outcomes are missing for "+percent(d.cost/weight)+" of spend");
   note=t("목표나 결과가 빠진 행 중 "+number(d.count)+"행에서 "+money(d.cost,s.currency)+" 지출이 있었어요. 성과 0건과 구분했어요.",number(d.count)+" paid rows with missing goals or results total "+money(d.cost,s.currency)+". Blank cells are unknown.");break;
  case "goals":
   title=leading.goal&&weight>0?t(leading.label+" 목표에 지출의 "+percent(leading.summary.cost/weight)+"를 썼어요",percent(leading.summary.cost/weight)+" of spend went to "+leading.label):t("한 가지 목표로 비교할 수 있을까요?","Can these goals be compared?");
   note=t("목표나 기여 설정이 달라요. 같은 성과를 기록한 행만 비교하세요.","Different goals or attribution settings. Compare rows with the same outcome definition.");break;
  case "noCost":
   title=t("전환당 얼마를 썼을까요?","What did each conversion cost?");
   note=t("비용 열이 없어요. 평균 금액으로 지출을 역산하지 않았어요.","Cost is missing. Rounded averages do not give an exact spend total.");break;
  case "duplicate":
   title=t("이름이 같은 캠페인, 정말 하나일까요?","Are these repeated names one campaign?");
   note=t("동일 이름을 합치지 않았어요. 캠페인 ID를 추가하세요.","Rows were kept separate. Include Campaign ID to identify them.");break;
  case "noSpend":
   title=t("지출이 0인 기간입니다.","No spend in this period.");
   note=t("집행 기간과 필터를 확인하세요.","Check the dates and filters.");break;
  case "missing":
   title=t("무엇을 성과로 셌을까요?","What was counted as a result?");
   note=t("결과와 결과 지표를 함께 받아 주세요.","Include Results and Result indicator.");break;
  case "empty":
   title=t("가장 많이 쓴 행에서 "+x.label+" 0건","Highest spend row shows zero results");
   note=t("목표 설정과 집계 기간부터 확인하세요.","Check the objective and reporting window.");break;
  default:{
   const single=d.kind==="single";
   title=single?t(x.label+" 한 건에 "+unit+". 단가가 올랐을까요?",unit+" per result. Did unit cost rise?"):
    t("지출의 "+percent(x.cost/weight)+", 이 행에 쓴 만큼 성과가 났을까요?",percent(x.cost/weight)+" of spend. How did this row perform?");
   note=single?t("기간 합계 한 행으로는 변화를 알 수 없어요. 일별 자료로 두 주를 비교하세요.","A single total has no trend. Use daily data to compare two weeks."):
    t("기간 합계만으로 성과가 떨어졌다고 판단할 수 없어요. 같은 광고의 두 주를 비교하세요.","Totals cannot show a decline. Compare the same ad across two weeks.");
   action=t("일별 자료로 확인하기","Check daily data");
  }
 }
 return <section className="rdLimit" data-discovery={d.kind}>
  <h1 ref={heading} tabIndex={-1} data-atlas-head="">{title}</h1>
  <p>{note}</p>
  <button type="button" className="textBtn" data-inspect-source="" onClick={()=>select({anchor:x,rows:[x]})}>{action}<ChevronRight size={16}/></button>
  {finite(x.ctr)&&finite(clicks)&&<small>{number(clicks)} {click} · CTR {number(Math.round(100000*x.ctr)/1000)}%</small>}
 </section>
}
