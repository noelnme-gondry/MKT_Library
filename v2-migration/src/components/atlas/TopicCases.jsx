"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {ArrowRight,ChevronRight,ArrowUpRight,FileUp} from "lucide-react";
import {isDemoData} from "@/lib/dataOrigin";
import {topicTools as tools,topicPath,rememberTopic,defaultExampleGoal} from "./topicRoutes";
import {groupForRoute} from "@/lib/toolGroups";
import {useAppStore} from "@/store/useDataStore";
import guides from "@/lib/blogExamples/data.json";
import {funnelCase} from "./funnelCase";

import {useGuided} from "../guided/context";
import {num} from "./Plots";

const pct=x=>num(x*100)+"%";
export function OpenAnalysis({mode,upload,example=false}){
 const {href,t}=useGuided(),id=tools[mode];
 const csv=useAppStore(s=>id?s.csvGroups?.[groupForRoute(id)]:null);
 const loaded=!!csv?.raw?.length;
 if(!id)return <button className="primary" data-direct={mode} onClick={upload}><FileUp size={17}/>{t("내 주문 파일 분석","Analyze my orders")}</button>;
 if(loaded&&example)return null;
 const label=loaded?(isDemoData(csv)?t("예시 열림 · 내 파일로 교체","Sample open · replace file"):t("내 분석 이어보기","Resume my analysis")):null;
 const name={funnel:t("내 퍼널 분석","Analyze my funnel"),experiment:t("실험 결과 판독","Test my results"),budget:t("내 파일로 예산 분석","Analyze my budget")}[mode];
 return <Link className={example?"textBtn":"primary"} data-direct={example?"example":mode} href={href(topicPath(id,example))} onNavigate={()=>rememberTopic(mode,example)}>
  {example?t("이 예시 전체 분석","Explore this example"):(label||name)}
  {example?<ArrowUpRight size={17}/>:<ArrowRight size={17}/>}</Link>
}
function Journey({t,point:initialStep}){
 const [at,select]=useState(initialStep===1?1:2);
 const {rows,groups}=useMemo(()=>funnelCase(),[]);
 const [detail,show]=useState(false),[day,choose]=useState(7);
 const names=[t("방문","Visit"),t("가입","Signup"),t("첫 구매","Purchase")];
 const r=rows[at],prior=rows[at-1],lost=prior.count-r.count;
 const max=rows[0].count;
 const heights=rows.map(x=>x.count/max*172);
 const subset=groups[at],point=subset?.find(x=>x.day===day);
 const focus=i=>{
  if(i!==at||!point){select(i);show(false);return}
  const from=document.activeElement;
  show(true);
  requestAnimationFrame(()=>{
   const link=document.querySelector("[data-funnel-return]");
   if(document.activeElement===from||document.activeElement===document.body)link?.focus({preventScroll:true});
  });
 };
 const returning=detail&&point;
 const original=at===2?t(<>가입만 한 {lost}명,<br/>다시 왔을까요?</>,<>{lost} signed up but didn’t buy.<br/>Did they return?</>):t(<>가입하지 않은 {lost}명,<br/>다시 왔을까요?</>,<>{lost} visitors didn’t sign up.<br/>Did they return?</>);
 const note=at===2?t("첫 방문 후 7일 안에 가입자 "+prior.count+"명 중 "+r.count+"명이 구매했어요. 구매하지 않은 고객의 재방문을 확인해 보세요.",r.count+" of "+prior.count+" signups bought within 7 days of visiting. Check the other "+lost+" visitors."):t("첫 방문자 "+max+"명 중 "+r.count+"명이 가입했어요. 나머지 "+lost+"명의 방문 기록을 볼까요?",r.count+" of "+max+" visitors signed up. Check the remaining "+lost+".");
 return <Scene mode="funnel" t={t} title={returning?t(<>{lost}명 중 {point.returned}명이<br/>{day}일째 다시 왔어요.</>,<>{point.returned} of {lost} came back<br/>on day {day}.</>):original}
 note={returning?(at===2?t("재방문이 있어도 첫 주 구매로 이어지지 않았어요. 재유입 비용을 늘리기 전에 장바구니와 결제 시작 기록을 확인하세요.","These visitors didn’t buy in week one. Check cart and checkout events before spending more on return visits."):t("첫 주 미가입자의 재방문입니다. 가입 시작과 완료를 나눠 어느 단계에서 멈췄는지 확인하세요.","These visitors didn’t sign up in week one. Separate signup starts from completions.")):note}
 caption={returning?t("첫 방문 후 다시 온 사람","Return visits by day"):t("방문 후 7일 내 도달한 사람","Unique users within 7 days")} meta={returning?t("각 날짜 당일 · UTC","Exact days · UTC"):t("전환율은 직전 단계 기준","Rates from prior step")}>
  {returning?<div className="dcArms">{subset.map(d=><button type="button" key={d.day} aria-pressed={day===d.day} onClick={()=>choose(d.day)}>
   <span>D+{d.day}</span><i><i style={{width:d.estimate*100+"%"}}/></i><b>{d.returned}/{d.eligible}</b><ChevronRight size={16}/></button>)}</div>:<>
  <div className="dcFlow">
   <svg viewBox="0 0 600 190" preserveAspectRatio="none" aria-hidden="true">
    {heights.slice(0,-1).map((h,i)=>{const x=100+i*200,j=heights[i+1];
     return <path key={i} d={`M${x},${182-h} h32 c72,0 64,${h-j} 136,${h-j} h32 V182 H${x}Z`} fill={i===at-1?"#96b5ff":"#dbe6fc"}/>})}
   </svg>
   {rows.map((x,i)=><button type="button" data-point={i} key={x.step} onClick={()=>focus(i||1)} aria-pressed={at===i} aria-label={names[i]+" "+x.count+" · "+(at===i?t("재방문 보기","Show returns"):t("이탈 구간 선택","Select drop-off"))}>
    <span>{names[i]}</span><b>{x.count}{t("명","")}</b>
    <span className="dcStem"><i style={{height:x.count/max*90.52+"%"}}/></span>
    <span>{i?pct(x.stepRate):t("시작","Start")}{i>0&&<ChevronRight size={15}/>}</span>
   </button>)}
  </div>
  </>}
  <div className="dcRead" role="status"><span>{returning?"D+"+day+" · "+pct(point.estimate):t("이탈률 ","Drop-off ")+pct(lost/prior.count)}</span>
   {point&&<button className="textBtn" data-funnel-return="" onClick={()=>show(!detail)}>{detail?t("퍼널로 돌아가기","Back to funnel"):t(lost+"명 재방문 보기","Check "+lost+" visitors")}<ArrowRight size={16}/></button>}</div>
 </Scene>
}
function Scene({mode,t,title,note,caption,meta,children}){
 return <div className="dcStage" data-story={mode}>
  <div className="dcStory"><h1 data-atlas-head="" tabIndex={-1}>{title}</h1><p>{note}</p>
   <div className="dcActions"><OpenAnalysis mode={mode}/><OpenAnalysis mode={mode} example/></div>
  </div>
  <section className="dcCanvas"><div className="dcCap"><b>{caption}</b><small>{meta}</small></div>{children}</section>
 </div>
}
function Experiment({t,point}){
 const [at,select]=useState(point??1),arms=guides["ab-testing"].bars;
 const control=arms[0].value,chosen=arms[at].value;
 const name=i=>i?String.fromCharCode(64+i):t("대조군","Control");
 return <Scene mode="experiment" t={t} title={at?<>{name(at)}{t("안 전환율이 "," converts ")}{num((chosen/control-1)*100)}%<br/>{t("높아요. 채택할까요?","higher. Ship it?")}</>:t("비교의 기준은 대조군이에요.","Use the control as baseline.")}
 note={at?t("100명당 전환 차이는 "+num(100*(chosen-control))+"건입니다. 각 안을 대조군과 비교하고, 여러 번 검정한 영향을 보정한 결과도 확인하세요.","That’s "+num(100*(chosen-control))+" more conversions per 100. Review each arm against control with multiple comparisons accounted for."):t("실험안을 눌러 상대 증가율과 실제 전환율 차이를 비교하세요.","Select a variant to compare relative lift with the absolute difference.")}
 caption={t("실험안별 전환율","Conversion by variant")} meta={t("대조군 1개 · 실험군 3개","1 control · 3 variants")}>
 <div className="dcArms">{arms.map(({value},i)=><button key={i} data-point={i} aria-pressed={i===at} onClick={()=>select(i)}>
  <span>{name(i)}</span><i><i style={{width:value/Math.max(...arms.map(x=>x.value))*100+"%"}}/></i><b>{pct(value)}</b><ChevronRight size={16}/></button>)}</div>
 <div className="dcRead" role="status">{t("대조군과 차이","Difference vs control")}<b>{name(at)}　{chosen>control?"+":""}{num((chosen-control)*100)}{t("%p"," pp")}</b></div>
 </Scene>
}
// Default 90-day example, checked against the live 5-3 results on both locales.
const model={cpi:[1576,1541],installs:[26429,26220]};
function Allocation({t,point,goal}){
 const [at,set]=useState(point===0?0:1);
 const [min,target]=useState(goal??defaultExampleGoal);
 const unit=model.cpi[0]-model.cpi[1];
 const diff=model.installs[0]-model.installs[1];
 const gap=model.installs[at]-min;
 const name=i=>i?t("변경안","Proposed"):t("현재안","Current");
 const compare=gap===0?t("목표와 같아요","Meets target"):gap<0?t(num(-gap)+"건 부족",num(-gap)+" short"):t(num(gap)+"건 여유",num(gap)+" above target");
 const note=min>model.installs[0]?t("두 안 모두 목표에 못 미쳐요. 일예산과 채널별 증액 여력을 확인하세요.","Both plans fall short. Check daily spend and room to scale by channel."):
  min>model.installs[1]?t("변경하면 하루 설치가 "+num(diff)+"건 줄어들 전망입니다. 어느 채널을 덜 줄여야 할까요?","The proposal projects "+num(diff)+" fewer installs a day. Which channel could take a smaller cut?"):
  t("두 안 모두 목표를 넘거나 충족해요. 변경안에서 어떤 채널의 지출을 줄였을까요?","Both projections meet the goal. See which channels take the cut.");
 return <Scene mode="budget" t={t} title={t(<>설치당 {unit}원 아끼면<br/>하루 목표도 지킬까요?</>,<>Save ₩{unit} per install.<br/>Still on target?</>)} note={note}
 caption={t("하루 설치 예상","Projected daily installs")} meta={t("90일 자료 · 목표 대비","90 days · vs goal")}>
 <div className="dcBudget" data-goal-chart="">
  {model.installs.map((value,i)=>{
    const delta=value-min;
    return <button type="button" key={i} onClick={()=>set(i)} data-point={i} aria-pressed={at===i}>
     <span><b>{name(i)}</b><small>{t("설치당 ","₩")}{num(model.cpi[i])}{t("원"," / install")}</small></span>
     <span className="dcDeviation"><span aria-hidden="true"><i style={{width:Math.abs(delta)/10+"%"}} data-down={delta<0}/></span><b>{num(value)}</b></span>
     <span className="dcDiff" data-down={delta<0}>{delta>0?"+":""}{num(delta)}{t("건","")}</span>
    </button>;
  })}
 </div>
 <label className="dcGoal">
  <span>{t("하루 설치 목표","Daily install goal")}<b>{num(min)}{t("건","")}</b></span>
  <input type="range" min="26000" max="26500" step="10" value={min} aria-valuetext={num(min)+t("건"," installs")} onChange={e=>target(e.target.valueAsNumber)}/>
 </label>
 <div role="status" className="dcVerdict" data-down={gap<0}><span>{name(at)} · {t("목표 대비","vs goal")}</span><b>{compare}</b></div>
 </Scene>
}
export function TopicCases({mode,t,point,goal}){
 const Case={funnel:Journey,budget:Allocation,experiment:Experiment}[mode];
 return <Case t={t} point={point} goal={goal}/>;
}
