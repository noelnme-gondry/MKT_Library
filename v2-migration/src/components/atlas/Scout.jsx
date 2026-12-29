"use client";
import {useMemo,useState} from "react";
import {ArrowRight,ArrowUpRight,ChevronRight,ChevronDown,FileUp,ClipboardPaste,CalendarClock,LockKeyhole,MousePointer2,BookOpen,ChartNoAxesCombined} from "lucide-react";
import Link from "next/link";
import DecisionLab from "./DecisionLab";
import {weeklyDiscovery} from "./reportDiscovery";
import {useGuided,percent} from "../guided/context";
import {historyFor} from "@/lib/adAttempts";
import {nextWindow} from "@/lib/weeklyLoop";
import {exampleStory,mainFinding,stages,topicMetric} from "./scoutModel";
import {labels,format,span,num} from "./Plots";

// The line tracks relative change at each distinct step, not raw counts or
// a user-level funnel. Each point compares the same segment across both weeks.
export function PathChart({ctx,go,active,compact=false}){
 const {view,g,t}=ctx;
 const vals=stages(g),names=labels(view.source,t);
 if(vals.length!==3)return null;
 const peak=Math.max(0,...vals.map(v=>v.delta));
 const low=Math.min(-0.01,...vals.map(v=>v.delta));
 const y=v=>20+100*(peak-v)/(peak-low);
 const nodes=vals.map(({delta},i)=>[64+i*156,y(delta)]);
 const curve=nodes.slice(1).reduce((d,[x,v],i)=>d+" C"+(x-78)+" "+nodes[i][1]+" "+(x-78)+" "+v+" "+x+" "+v,"M64 "+nodes[0][1]);
 return <div className="scPath" data-compact={compact}>
 <div className="scAxis"><span>{t("전주 대비","vs prior week")}</span><span>{g.segment}</span></div>
 <svg viewBox="0 0 440 143" aria-hidden="true">
 {nodes.map(([x])=><line key={x} x1={x} x2={x} y1="8" y2="140" stroke="currentColor" opacity=".10"/>)}
 <path d={curve+" L376 "+y(0)+" L64 "+y(0)+" Z"} fill="currentColor" opacity=".11"/>
 <path d={"M20 "+y(0)+"H420"} stroke="currentColor" strokeDasharray="4 5" opacity=".47"/>
 <path d={curve} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
 {nodes.map(([x,v],i)=><g key={x}><circle cx={x} cy={v} r={i===active?17:0} fill="currentColor" opacity=".19"/><circle cx={x} cy={v} r={i===active?8:6} stroke="currentColor" strokeWidth="4" fill="white"/></g>)}
 </svg>
 <div className="scPoints">{vals.map(({key,a,b,delta},i)=><button key={key} type="button" data-stage={key} aria-pressed={active===i} onClick={e=>go(i,e.currentTarget)} title={num(a)+" → "+num(b)}>
 <span>{names[key]}</span><b>{percent(delta)}</b><small>{num(a)} → {num(b)}</small></button>)}</div></div>
}
function Challenge({network,select,begin,article}){
 const {t}=useGuided(),[choice,choose]=useState(null);
 const ex=useMemo(()=>exampleStory(network,t),[network,t]);
 if(!ex)return null;
 const {ctx,p,top}=ex,{g,view}=ctx;
 const fmt=format("cpa",view.source.currency);

 const open=(node)=>begin(p,top,node);
 return <section className="scPlay" data-quiz={network}>
 <div className="scDemoBar"><span>{t("예시","Sample")}</span>
 <div>{["meta","google"].map((k,i)=><button data-switch={k} key={k} aria-pressed={network===k} onClick={()=>{select(k);choose(null)}}>{i?"Google Ads":"Meta"}</button>)}</div></div>
 <div className="scPlayTitle"><b>{g.name}</b><span>{t("건당 비용","Unit cost")} {fmt(g.a.cpa)} → {fmt(g.b.cpa)}</span></div>
 <h2>{t("어디서부터 줄었을까요?","Where does the drop start?")}</h2>
 <PathChart ctx={ctx} active={choice} compact={article} go={i=>choose(i)}/>
 <div className="scReply" aria-live="polite">
 {choice==null?<span><MousePointer2 size={16}/>{t("그래프에서 한 곳을 눌러보세요.","Pick a step on the chart.")}</span>:
 <strong>{choice===0?t("노출은 그대로예요. 클릭은 어떨까요?","Impressions were flat. What about clicks?"):
 choice===2?t("클릭 후 전환율은 그대로예요. 클릭 수를 보세요.","Post-click conversion held. Check clicks."):
 t("클릭부터 줄었어요. 클릭률 ","Clicks fell first. CTR ")+format("ctr")(g.a.ctr)+" → "+format("ctr")(g.b.ctr)}</strong>}
 </div>
 <button type="button" data-open-case="" data-placement="guided-scout" onClick={e=>open(e.currentTarget)}>
 {network==="meta"?t("영상 첫 3초 확인하기","Inspect the first 3 seconds"):t("클릭을 잃은 검색어 찾기","Find the queries losing clicks")}<ArrowRight size={17}/></button>
 </section>
}
export function ArticleCase({lab,topic,upload,open,links,guides}){
 const {t}=lab;
 const [net,pick]=useState(/google|search|keyword/.test(topic)?"google":"meta");
 const metric=topicMetric(topic);
 return <aside data-post-chart="" className="scArticle">
 <Challenge network={net} select={pick} article begin={open}/>
 <div className="scTry"><h2>{metric==="cpa"?t("내 광고는 어디서 단가가 올랐을까?","Where did my costs rise?"):t("내 광고에서는 뭐가 달라졌을까?","What changed in my ads?")}</h2>
 <p>{t("캠페인 합계로 시작해도 돼요. 날짜별 자료가 있으면 전주와 비교합니다.","Start with campaign totals. Daily data unlocks week-over-week changes.")}</p>
 {upload}
 <small><LockKeyhole size={14}/>{t("CSV · Excel · 이 기기에서만 분석","CSV · Excel · on-device only")}</small>
 <details><summary>{t("광고 관리자에서 CSV 받는 법","How to export a CSV")}</summary>{guides}</details>
 <details><summary>{t("다른 실습","More examples")}</summary>{links}</details>
 </div></aside>
}
function NextWatch({record,records,choose,upload}){
 const {t}=useGuided(),win=nextWindow(record.period),w=record.week;
 const item=historyFor(records,record).items.find(x=>x.row.id===record.id);
 const reviewed=item?.seen;
 const fmt=format("cpa",record.currency);
 const peer=reviewed&&item.mode==="peer";
 return <section className="scWatch">
 <div><small><CalendarClock size={16}/>{reviewed?item.entry.status==="skipped"?t("실행하지 않음","Not run"):t("지난번에 바꾼 일","Last change"):t("지난번에 정한 일","Your last plan")}</small><h2>{reviewed&&item.entry.actual||record.note}</h2>
 <p>{w.network==="google"?"Google Ads":"Meta"} · {w.name} {w.adId} · {w.segment}</p>
 <button type="button" className="resume" onClick={()=>choose(record)}>{reviewed?t("검토 결과 다시 보기","See my last review"):t("기준과 시행 기록","View saved baseline")}<ChevronRight size={16}/></button></div>
 <div><div className="scWindows"><span>{peer?"ID "+w.adId:span(record.period)}<b>{fmt(reviewed?item.before:record.cpa)}</b></span>
 <ArrowRight size={21}/><span>{peer?"ID "+item.target:span(win)}<b>{reviewed?fmt(item.after):t("결과 확인","Check results")}</b></span></div>
 {reviewed&&<small>{peer?span(win)+" · "+t("동일 기간 두 광고","Same week, two ads"):t("건당 비용 비교","Unit cost comparison")}</small>}
 <button type="button" className="primary" data-revisit="" onClick={()=>upload(record)}><FileUp size={18}/>{reviewed?t("같은 기간 CSV로 다시 확인","Recheck this period"):t("다음 주 일별 파일로 비교","Compare next week’s daily file")}</button></div></section>
}
export function Launch({records,choose,upload,openWatch,popup,begin,orders,onClear,openOrders}){
 const {t,href}=useGuided();
 return <>
 {records[0]&&<NextWatch records={records} record={records.find(x=>!x.attempt?.seen)||records[0]} choose={choose} upload={openWatch}/>}
 <DecisionLab {...{begin,orders,onClear}} upload={openOrders}/>
 <section className="flImport">
 <div>
 <h2>{t("내 데이터로 확인하기","Use my own data")}</h2>
 <small><LockKeyhole size={14}/>{t("주문 · Meta · Google Ads  /  이 기기에서 분석","Orders · Meta · Google Ads  /  On this device")}</small>
 </div>
 <div className="scDrop">
 <button className="primary" data-upload="" onClick={upload}><FileUp size={19}/>{t("CSV · Excel 열기","Open CSV · Excel")}</button>
 <button className="textBtn" onClick={()=>popup("paste")}><ClipboardPaste size={17}/>{t("표 붙여넣기","Paste table")}</button>
 <button className="scGuide" onClick={()=>popup("help")}>{t("리포트 받는 법","Get a report")}<ChevronDown size={15}/></button>
 </div>
 </section>
 <nav className="scBrowse">
 <Link href={href("/blog")}><BookOpen size={17}/>{t("분석 가이드","Read the guides")}<ArrowUpRight size={15}/></Link>
 <Link href={href("/start")}><ChartNoAxesCombined size={17}/>{t("분석 도구 찾기","Browse analysis tools")}<ArrowUpRight size={15}/></Link></nav>
 </>
}
export function Finding({view,rows,stage,open,upload,guide}){
 const {t}=useGuided();
 const key=stage.metric||"result",unit=view.source.currency;
 const {top,all,loss,selected,narrow,compared}=mainFinding(view,rows,key,stage.day);
 const names=labels(view.source,t),fmt=format(key,unit);
 if(!view.pair){
  const x=rows.filter(x=>x.b.cost>0).sort((a,b)=>b.b.cost-a.b.cost)[0],price=format("cpa",unit);
  return <section className="scTotal"><div>
  <b>{t("기간 합계 · 전주 대비 미확인","Totals · no prior week")}</b>
  {x&&<><h2>{t("지출이 가장 큰 대상","Largest spend")}</h2>
  <button onClick={()=>open(x)}><span>{x.group.name} {x.segment}</span>
   <b>{price(x.b.cost)} · {names.result} {num(x.b.result)}</b><ChevronRight size={15}/></button></>}
  </div><div><strong>{t("지난주와 달라진 날은?","What changed this week?")}</strong>
  <p>{view.source.google?t("Google Ads → 분류 → 시간 → 일","Google Ads → Segment → Time → Day"):t("Meta 광고 관리자 → 분석 데이터 → 시간 → 일","Ads Manager → Breakdown → Time → Day")} · {t("완료된 14일","14 complete days")}</p>
  <button data-refresh-period="" className="primary" onClick={upload}>{t("일별 CSV로 이어보기","Continue with a daily CSV")}<FileUp size={16}/></button>
  <button className="textBtn" onClick={guide}>{t("필요한 열 보기","Check columns")}</button>
  </div></section>
 }
 const signal=key==="result"&&!selected?weeklyDiscovery(view,rows):null;
 if(signal){
  const {row:x,kind}=signal;
  const cost=format("cost",unit);
  const caption=kind==="lost"?t("지출이 있는데 성과가 0건이 됐어요","Still spending, now zero results"):
   kind==="clicks"?t("클릭은 늘었는데 성과는 줄었어요","More clicks, fewer results"):
   kind==="cheap"?t("클릭은 싸졌는데 성과 한 건은 비싸졌어요","Cheaper clicks, costlier outcomes"):
   kind==="flat"?t("같은 지출에 성과가 줄었어요","Same spend, fewer results"):
   t("더 썼는데 성과가 줄었어요","More spend, fewer results");
  const price=kind==="cheap",traffic=kind==="clicks";
  const fields=[price?"cpc":traffic?"clicks":"cost",price?"cpa":"result"];
  return <button data-week-finding={kind} data-recommend-ad="" className="scFinding quickLook" onClick={()=>open(x)}>
   <span><small>{x.group.name||x.group.code} {x.segment}</small><strong>{caption}</strong></span>
   <span className="rdWeek">{fields.map(k=>{
     const n=k==="clicks"||k==="result"?num:cost;
     return <span key={k}>{k==="cpc"?"CPC":names[k]}　{n(x.a[k])} → {n(x.b[k])}</span>;
   })}</span><b>{t("변화 살펴보기","Explore change")}<ArrowRight size={16}/></b></button>;
 }
 if(!top)return <div className="scEmpty">{compared?t("비교 가능한 대상에서 이 지표의 악화가 보이지 않아요.","No adverse change on this metric for comparable items."):t("두 기간 모두 집행한 광고인지 확인하세요. 값이 없는 구간은 비교를 보류합니다.","Check coverage across both weeks. Missing values prevent comparison.")}</div>;
 const txt=all?t("감소한 "+num(loss)+"건이 모두 여기서 나왔어요","All "+num(loss)+" lost outcomes came from here"):
 narrow?t("성과가 적어 순위 해석은 보류해요","Low volume · verify before acting"):
 ((key==="cpa"||key==="cost")?t("가장 많이 오른 곳","Largest rise"):t("가장 많이 줄어든 곳","Largest drop"));
 return <button className="scFinding quickLook" data-recommend-ad="" onClick={()=>open(top)}>
 <span><small>{selected?selected.date+" · ":""}{txt}</small><strong>{top.group.name||top.group.code} {top.segment&&<em>{top.segment}</em>}</strong></span>
 <span className="scLevels"><span>{names[key]}　{fmt(top.a[key])} → {fmt(top.b[key])}</span>
 {[top.a[key],top.b[key]].map((n,i)=><i key={i} style={{width:(100*n/Math.max(top.a[key],top.b[key]))+"%"}}/>)}</span>
 <b>{t("이 광고 살펴보기","Inspect ad")}<ArrowRight size={16}/></b></button>
}
