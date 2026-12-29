"use client";
import {ArrowRight,ArrowUp,ChartNoAxesCombined} from "lucide-react";
import {useGuided} from "../guided/context";
import {VideoImport,Signal} from "./ReportEvidence";
import {ReportLink,useReport} from "./ReportFlow";
import {labels,format,date,Pair,Stability} from "./Plots";
import {costMeasure,dayEvidence} from "./nextLook";

function WeekStrip({idea,ctx,inspect}){
 const {key,days,evidence:e}=idea,{t,view}=ctx;
 if(e.count<1)return null;
 const fmt=format(key,view.source.currency);
 const max=Math.max(0,...days.flatMap(p=>[p.a?.[key]||0,p.b?.[key]||0]));
 return <div className="lensStrip">
 <div className="between"><b>{labels(view.source,t)[key]}</b>
 <small>{t("전주 대비 ","vs prior · ")}{e.worse}/{e.count}{costMeasure(key)?t("일 상승"," days up"):t("일 하락"," days down")}</small></div>
 <div>{days.map((d,i)=>{
 const a=d.a?.[key],b=d.b?.[key],ok=Number.isFinite(a)&&Number.isFinite(b);
 const text=date(d.date)+" · "+fmt(a)+" → "+fmt(b);
 return <button key={i} data-insight-day={i} aria-pressed={d===e.current} aria-label={text} title={text} onClick={()=>inspect(key,e.current===d?null:i)}>
 <span>{ok?<><i style={{height:(max?100*a/max:0)+"%"}}/><i style={{height:(max?100*b/max:0)+"%"}}/></>:"—"}</span>{date(d.date)}</button>
 })}</div>
 <div className="between"><small>{e.current?date(e.current.before)+" → "+date(e.current.date):t("7일 전체","Full week")}</small><b>{fmt((e.current||ctx.g).a?.[key])} → {fmt((e.current||ctx.g).b?.[key])}</b></div>
 </div>
}

export function Lens({ctx,idea,stage,patch,upload,inspect,children,comparison}){
 const {view,g,t,film,pending}=ctx,{source:r}=view;
 const {update}=useGuided(),flow=useReport();
 const {kind,key,field,lead,evidence}=idea;
 const name=labels(r,t);
 const cue=key==="result"&&field==="ctr"&&["queries","videoFile","video"].includes(kind);
 const trend=cue?{...idea,key:"ctr",evidence:dayEvidence(idea.days,"ctr",stage.day)}:idea;
 const cmp=(metric,a=g.a,b=g.b)=>{
  const fmt=format(metric,r.currency);
  if(!Number.isFinite(a?.[metric])||!Number.isFinite(b?.[metric]))return null;
  return <div className="lensCompare" key={metric}><span>{name[metric]}</span><Pair x={a[metric]} y={b[metric]} show={fmt}/></div>
 };
 const action=(label,fn)=><button className="primary" data-follow={kind} onClick={fn}>{label}<ArrowRight size={16}/></button>;
 const entry=(id,label)=>pending.sampleUpload?null:flow?.entries[id]?<ReportLink id={id}/>:flow&&<button className="primary" data-direct-file={id} onClick={()=>flow.show({id})}>{label}<ArrowRight size={16}/></button>;
 const uploadAgain=action(t("보완한 CSV 열기","Open revised CSV"),upload);
 const inspectCTR=action(t("클릭률 더 보기","Explore CTR"),()=>inspect("ctr",null));
 const variance=flow?.entries["5-21"]?<ReportLink id="5-21"/>:flow?.entries["5-2"]?<ReportLink id="5-2"/>:null;
 let title,content;
 switch(kind){
 case "driver":
  title=t(name[field]+"의 기여가 가장 컸어요",name[field]+" contributed most");
  content=<>{cmp(field)}<small>{t("주간 단가 변화 중 산술 기여 ","Weekly cost contribution · ")}<b>+{format("cpa",r.currency)(lead.amount)}</b></small>
  {action(name[field]+t("부터 파보기"," · inspect"),()=>inspect(field,stage.day))}</>;break;
 case "queries":
  title=key==="perClick"||key==="result"&&field==="perClick"?t("클릭 후 전환이 줄어든 검색어는?","Which queries lost conversions?"):t("어떤 검색어에서 클릭이 줄었을까?","Which queries lost clicks?");
  content=children;break;
 case "upstream":
  title=t("클릭 후보다 클릭 전을 볼 차례예요","Check the drop before the click");
  content=<>{cmp("ctr")}{inspectCTR}</>;break;
 case "videoFile":
  title=t("영상 첫 3초에 이탈했을까?","Are viewers leaving in the first 3s?");
  content=pending.sampleUpload?cmp("clicks"):<VideoImport key="video" ctx={ctx}/>;break;
 case "landingFile":
  title=t("클릭한 사람이 페이지까지 왔을까?","Did the click reach the landing page?");
  content=pending.sampleUpload?cmp("clicks"):<VideoImport key="landing" type="landing" ctx={ctx}/>;break;
 case "video":
  title=film?.kind==="hook"?t("첫 3초에서 차이가 났어요","The opening stands out"):film?.kind==="middle"?t("3초 이후 유지율이 떨어졌어요","Fewer made it past the opening"):t("어느 구간에서 줄었을까?","Where did viewing drop?");
  content=<div className="film lensPairs">{cmp("hook")}{cmp("hold")}{film?.days&&<small>{t("7일 중 "+film.days.down+"일은 3초 시청률 하락","3s view rate fell on "+film.days.down+" of 7 days")}</small>}
  {flow&&g.b.ctr<g.a.ctr&&<Signal scope={flow.scope} metric="ctr"/>}</div>;break;
 case "arrival":
  title=t("랜딩 도달과 전환을 나눠 보세요","Separate arrivals from conversions");
  content=<>{cmp("arrival")}{cmp("perClick")}{g.b.arrival<g.a.arrival?null:entry("5-33",t("이탈 단계 확인","Trace funnel exits"))}</>;break;
 case "events":
  title=t("유입 후 어디서 멈췄을까?","Where did people drop off?");
  content=<>{cmp("clicks")}{cmp("result")}{entry("5-33",t("단계별 자료 연결","Connect funnel data"))}</>;break;
 case "dayGap":
  title=t("이날의 지표는 비교할 수 없어요","No comparable reading for this day");
  content=<>{cmp("result",evidence.current.a,evidence.current.b)}
  {action(t("7일 기준으로 다시 보기","Review the full week"),()=>inspect(key,null))}</>;break;
 case "differentDriver":
  title=t("이날과 한 주의 기여 요인이 달라요","This day has a different leading factor");
  content=<>{[idea.dayLead,lead].map((factor,i)=><div key={i} className="between">
   <small>{i?t("7일 전체","Whole week"):date(evidence.current.date)} · {factor.id}</small>
   <b>{factor.amount>0?"+":""}{format("cpa",r.currency)(factor.amount)}</b></div>)}
  {action(t("주간 단가 분해 보기","Review weekly drivers"),()=>inspect(key,null))}</>;break;
 case "isolated":
  title=t("이날과 나머지 6일의 흐름이 달라요","That day differs from the other six");
  content=<><small>{t("해당 요일을 뺀 6일 합산","Other six days combined")}</small>{cmp(key,evidence.a,evidence.b)}{action(t("7일 기준으로 다시 보기","Review the full week"),()=>inspect(key,null))}</>;break;
 case "coverage":
  title=t("비교할 날짜부터 맞춰 주세요","Align the dates first");
  content=<><small>{t("같은 광고와 지면의 연속 14일을 일별로 받으세요. 빠진 날은 0으로 채우지 않아요.","Export 14 consecutive days for the same ad and placement. Gaps are unknown.")}</small>{uploadAgain}</>;break;
 case "delivery":
  title=t("최근 집행 내역을 확인하세요","Check recent delivery");
  content=<>{cmp("impressions")}{cmp("cost")}{uploadAgain}</>;break;
 case "zero":
  title=t("성과 0건인 주는 단가 비교를 보류해요","Zero outcomes prevent a cost comparison");
  content=<>{cmp("clicks")}{cmp("result")}<small>{t("클릭이 있다면 전환 집계 지연과 추적 설정을 확인하세요.","If clicks are present, check reporting lag and conversion tracking.")}</small></>;break;
 case "fragile":
  title=t("하루씩 빼도 방향이 같을까?","Does the pattern survive a missing day?");
  content=<>{cmp("result")}<Stability ctx={ctx}/></>;break;
 case "mix":case "peers":
  title=kind==="mix"?t("다른 광고도 함께 변했을까?","Did the other ads change too?"):t("노출과 클릭을 나눠 볼까요?","Compare exposure and clicks");
  content=<>{cmp("impressions")}{cmp("clicks")}{variance}{idea.canVideo&&<button className="textBtn" onClick={()=>patch({videoRequested:true})}>{t("영상이라면 3초 시청 확인","Video ad? Check 3s views")}</button>}</>;break;
 case "volume":case "steady":
  title=kind==="volume"?t("지출이 줄고 단가는 오르지 않았어요","Spend fell without higher unit cost"):t("단가와 성과가 함께 좋아졌을까?","Did both volume and efficiency improve?");
  content=<>{cmp("cost")}{cmp("cpa")}{cmp("result")}{variance}</>;break;
 default:
  title=t("집행량과 단가 중 어디가 바뀌었을까?","Delivery or cost per impression?");
  content=<>{cmp("cost")}{cmp("impressions")}{cmp("cpm")}{variance}</>;
 }
 return <div className="lens" data-next={kind}>
 <div className="between"><strong className="lensTag"><ChartNoAxesCombined size={16}/>{t("다음 질문","Next question")}</strong>
 <button className="textBtn lensBack" onClick={()=>{const node=document.querySelector('[data-meter="'+key+'"]')||document.querySelector('[data-meter]');node?.focus();node?.scrollIntoView({block:"center"})}}>{t("그래프","Chart")}<ArrowUp size={14}/></button></div>
 <h2 id="lensTitle" tabIndex={-1} aria-live="polite">{comparison?t("검색어와 광고 제목 비교","Query vs. headline"):title}</h2>
 {comparison}
 <WeekStrip idea={trend} ctx={ctx} inspect={inspect}/>
 {content}
 {["video","landing"].map(k=>pending[k]?.input===pending.parsed&&pending[k]&&<div key={k} className="between"><small role="status">{k==="video"?t("영상 지표 연결","Video linked"):t("랜딩 조회 연결","Views linked")} · {t("지출 유지","Spend unchanged")}</small>
 <button className="textBtn" onClick={()=>update({pending:{...pending,[k]:null}})}>{t("연결 해제","Unlink")}</button></div>)}
 </div>
}
