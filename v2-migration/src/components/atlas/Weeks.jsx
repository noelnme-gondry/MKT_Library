"use client";
import {useState} from "react";
import {ArrowRight,Check,FileUp,History} from "lucide-react";
import {useGuided,percent} from "../guided/context";
import {saveAttempt,saveDiscovery} from "../guided/Journal";
import {recommendation} from "../guided/AttemptPanel";
import {observation,historyFor,sameObservation,planKind,kinds} from "@/lib/adAttempts";
import {weeklyReading,nextReviewBase} from "@/lib/weeklyDecision";
import {nextWindow,calendarEvent} from "@/lib/weeklyLoop";
import {format,Legend,Measures,num,span,Pair} from "./Plots";

const reasons=(t)=>t({skipped:"미실행",waiting:"결과 대기",mixed:"동시 변경",partial:"주중 변경",unknown:"시점 미확인",unconfirmed:"실행 미확인",fragile:"한 건에 방향 바뀜",overlap:"비교 기간 중복",sparse:"성과 10건 미만",missing:"항목 누락",weekday:"요일 영향",revised:"이전 집계 수정",noSpend:"지출 없음",length:"기간 다름",unavailable:"단가 미확인",damaged:"기록 확인 필요"},
 {skipped:"Not run",waiting:"Pending",mixed:"Other changes",partial:"Midweek",unknown:"Timing unknown",unconfirmed:"Unconfirmed",fragile:"One-result swing",overlap:"Overlapping weeks",sparse:"Under 10 outcomes",missing:"Missing metrics",weekday:"Day-sensitive",revised:"Baseline revised",noSpend:"No spend",length:"Unequal windows",unavailable:"No unit cost",damaged:"Check record"});
function checkLabel(t,decision){
 return t({tradeoff:"클릭률은 높지만 건당 비용도 높아요",quality:"단가는 낮지만 클릭 후 전환율 하락",weaker:"추적 지표 악화",volume:"단가와 성과 수 모두 감소",candidate:"건당 비용 하락 · 재확인 후보",goal:"목표 단가 미달",steady:"단가 변화 0.5% 미만",hold:"판단 보류"},
 {tradeoff:"Higher CTR, higher unit cost",quality:"Lower cost, weaker conversion",weaker:"Weaker tracked metric",volume:"Lower cost and volume",candidate:"Lower unit cost · check again",goal:"Target missed",steady:"Under 0.5% movement",hold:"Hold"})[decision]||reasons(t)[decision]||t("지표별 변화 확인","Review the drivers");
}
function Past({item,record,compact=false}){
 const {t}=useGuided();
 const money=format("cpa",record.currency);
 if(!item?.seen)return <span>{reasons(t)[item?.reason]||t("결과 대기","Pending")}</span>;
 const paired=item.mode==="peer";
 const name=paired?t("같은 주 · ID ","Same week · ID ")+item.target:t("같은 광고 · 전주 대비","Same ad · prior week");
 const scope=paired?record.week.adId+" → "+item.target:span(record.period)+" → "+span(item.period);
 return <span className="past">
 <span>{compact?name:scope}</span>
 <Pair x={item.before} y={item.after} show={money}/>
 <b>{item.reason?reasons(t)[item.reason]:percent(item.delta)+(item.direction==="mixed"?t(" · 지표 엇갈림"," · mixed"):"")}</b>
 </span>
}
function SavedWeek({record,records}){
 const {t}=useGuided();
 const item=historyFor(records,record).items.find(i=>i.row.id===record.id);
 if(!item?.seen)return null;
 return <div className="matrix lastWeek"><section>
 <h2>{t("기록한 건당 비용","Recorded unit cost")}</h2>
 <Past record={record} item={item}/>
 <small>{item.mode==="peer"?t("같은 기간의 두 광고","Two ads over the same week"):t("같은 광고의 전주 대비","Same ad against prior week")}</small>
 </section><section>
 <h2>{t("실제 시행","Actual change")}</h2>
 <p>{item.entry.status==="skipped"?t("실행하지 않음","Not run"):item.entry.actual}</p>
 {item.reason&&<small>{t("반복 집계 제외 · ","Excluded · ")+reasons(t)[item.reason]}</small>}
 </section></div>
}
export function RecordList({records,select,open}){
 const {t}=useGuided();
 return <div className="book">
 <div className="between"><h2>{t("저장한 시행안","Saved plans")}</h2><button className="textBtn" onClick={open}><History size={16}/>{t("전체 기록·삭제","Manage history")}</button></div>
 {records.map(record=>{
 const when=nextWindow(record.period);
 const item=historyFor(records,record).items.find(x=>x.row.id===record.id);
 return <button className="weekLine" key={record.id} onClick={()=>select(record)}>
 <span>{record.week.network==="meta"?"Meta":"Google"}　{record.week.name} {record.week.segment}<b>{record.note}</b></span>
 <span>{span(when)}<Past compact record={record} item={item}/></span><ArrowRight size={17}/></button>})}
 </div>
}
function Attempts({records,record,result,variant,again}){
 const {t}=useGuided();
 const old=record.attempt;
 const [status,set]=useState(old?.status||""),[when,time]=useState(old?.when||""),[actual,edit]=useState(old?.actual||""),[day,date]=useState(old?.day||"");
 const [kind,type]=useState(old?.kind||planKind(record)||"other"),[message,notify]=useState(""),[error,fail]=useState("");
 const seen=observation(record,result,variant);
 const history=historyFor(records,record),item=history.items.find(i=>i.row.id===record.id);
 const saved=old&&sameObservation(old.seen,seen);
 const skip=status==="skipped",changed=status==="changed",what=skip?"":changed?actual.trim():(record.proposal||record.note||"").trim();
 const suggestion=recommendation(record,history,seen,t);
 const repeat=saved&&item?.direction&&nextReviewBase(record,result,variant);
 function extend(){
  const note=item.entry.actual;
  const row={...repeat,action:record.action,note,proposal:note,saved:new Date().toLocaleDateString()};
  const prior=records.find(x=>x.week&&JSON.stringify(x.week)===JSON.stringify(row.week)&&x.period.end===row.period.end&&x.cost===row.cost&&x.result===row.result&&x.note===note&&x.currency===row.currency);
  try{again(prior?.id||saveDiscovery(row))}
  catch{fail(t("새 기준 저장 실패 · 저장 공간을 확인하세요.","Could not save a new baseline. Check storage."))}
 }
 const active=history.groups.find(group=>group.trials.includes(item));
 const copy=t(["제목","첫 장면","소재","랜딩","타깃","입찰","기타"],["Headline","Opening","Creative","Landing","Audience","Bid","Other"]);
 function choose(value){
  set(value);edit(value==="changed"&&old?.status==="changed"?old.actual:"");time("");type(planKind(record)||"other");date("");notify("");fail("");
 }
 function submit(){
  try{
   saveAttempt(record.id,old?.version||"",{version:crypto.randomUUID(),status,actual:what,kind:skip?"":kind,when:skip?"":when,day:!skip&&when==="partial"?day:"",seen});
   notify(t("검토 결과 저장됨","Review saved"));fail("");
  }catch{fail(t("저장하지 못했습니다. 다른 탭의 변경과 저장 공간을 확인하세요.","Check storage and edits in another tab."));notify("")}
 }
 return <div className="reviewFlow">
 <h2>{t("실제로 바꿨나요?","What actually changed?")}</h2>
 <div className="switch">{["planned","changed","skipped"].map((v,i)=><button key={v} data-status={v} aria-pressed={v===status} onClick={()=>choose(v)}>{t(["계획대로","다르게 변경","안 바꿈"],["As planned","Different","Not run"])[i]}</button>)}</div>
 {changed&&<label>{t("실제 변경","Actual change")}<input value={actual} maxLength={500} onChange={e=>{edit(e.target.value);notify("")}}/></label>}
 {status&&!skip&&<>
 <label>{t("변경한 항목","Change type")}<select value={kind} onChange={e=>{type(e.target.value);notify("")}}>{kinds.map((k,i)=><option key={k} value={k}>{copy[i]}</option>)}</select></label>
 <label>{t("적용 기간","Timing")}<select data-when="" value={when} onChange={e=>{time(e.target.value);notify("")}}>
 {["","whole","partial","mixed","unknown"].map((k,i)=><option key={k} value={k}>{t(["선택하세요","7일 내내 이 항목만","주중에 변경","다른 조건도 함께 변경","시점 모름"],["Choose","All week, this change only","Midweek","Other changes too","Unknown"])[i]}</option>)}</select></label>
 {when==="partial"&&<input type="date" aria-label={t("변경일","Change date")} min={result.window.start} max={result.window.end} value={day} onChange={e=>{date(e.target.value);notify("")}}/>}
 </>}
 {status&&<button className="primary" disabled={!skip&&(!what||what.length>500||!kind||!when||(when==="partial"&&(!day||day<result.window.start||day>result.window.end)))} onClick={submit}><Check size={16}/>{old&&!saved?t("이 비교로 기존 결과 교체","Replace prior comparison"):t("실행 결과 기록","Record outcome")}</button>}
 {error&&<p role="alert">{error}</p>}
 <div role="status">{message&&<b>{message}</b>}{saved&&<><p className="gain">{item?.reason?t("반복 집계 제외 · ","Excluded · ")+reasons(t)[item.reason]:item.direction==="mixed"?t("지표가 엇갈린 주","Mixed evidence"):t("같은 시도 "+active?.total+"회 중 단가 하락 "+active?.lower+"회","Lower cost without a trade-off · "+active?.lower+" / "+active?.total)}</p>
 <p>{suggestion||t("같은 조건으로 한 주 더 비교하세요. 관측만으로 효과를 확정할 수 없어요.","Repeat under the same conditions. This is observational.")}</p></>}</div>
 {repeat&&old.status===status&&old.actual===what&&old.when===when&&old.kind===kind&&(when!=="partial"||old.day===day)&&
 <button className="soft" data-repeat="" onClick={extend}>{t("이 광고로 한 주 더 비교","Track this ad for another week")}<ArrowRight size={16}/></button>}
 </div>
}
function PeerPlot({result,week,formatPrice,choice,select}){
 const {t}=useGuided();
 const [expanded,more]=useState(false);
 const ads=result.variants;
 if(!ads.length)return null;
 const candidates=[{adId:"",name:week.name,summary:result.after},...ads];
 const high=Math.max(0,...candidates.map(x=>x.summary.cpa||0));
 const list=expanded?candidates:candidates.filter((ad,i)=>i<4||ad.adId===choice);
 return <div className="peers">
  <small>{t("같은 주의 건당 비용","Unit cost in the same week")} · {span(result.window)}</small>
  {list.map(ad=>{
   const price=ad.summary.cpa;
   return <button key={ad.adId} data-peer-bar={ad.adId} aria-pressed={choice===ad.adId} onClick={()=>select(ad.adId)}>
    <span>{ad.name||ad.adId} <small>{ad.adId||week.adId} {ad.sameCopy&&t("· 문구 일치","· copy matches")}</small></span>
    <i><i style={{width:(high>0&&Number.isFinite(price)?100*price/high:0)+"%"}}/></i>
    <b>{formatPrice(price)}</b>
   </button>;
  })}
  {candidates.length>4&&<button className="textBtn" onClick={()=>more(!expanded)}>{expanded?t("접기","Less"):t("전체 광고","All ads")}</button>}
 </div>
}
export function ReturnView({record,records,result,upload,next,retained,again}){
 const {t}=useGuided(),[choice,set]=useState(record.demo?result?.variants?.[0]?.adId||"":""),[confirmed,confirm]=useState(false);
 const target=nextWindow(record.period);
 const variant=result?.variants?.find(item=>item.adId===choice);
 const usable=result?.after&&!result.reason;
 const needs=usable&&result.needsConfirmation&&!record.demo;
 const read=usable?weeklyReading(record,result,variant):null;
 const fmt=format("cpa",record.currency);
 const {week}=record;
 const reason=result?.reason;
 const code=t({missing:"성과·비용",network:"광고 매체",level:"광고 집계 단위",currency:"통화",account:"계정",attribution:"기여 설정",goal:"성과 기준",early:"다음 7일",dates:"필요 기간",segment:"지면·기기",entity:"기존 광고 ID 또는 이름",campaignId:"캠페인 ID",campaignName:"캠페인 이름",adSet:"광고 세트",identityConflict:"동일 날짜 소속",gaps:"관측 누락",ambiguous:"중복된 행"},
 {missing:"Outcome or cost",network:"Network",level:"Level",currency:"Currency",account:"Account",attribution:"Attribution",goal:"Outcome",early:"Next seven days",dates:"Dates",segment:"Device or placement",entity:"Previous ID or name",campaignId:"Campaign ID",campaignName:"Campaign name",adSet:"Ad group",identityConflict:"Conflicting names",gaps:"Missing days",ambiguous:"Duplicate rows"})[reason];
 return <>
 <div className="savedStrip"><span>{week.network==="google"?"Google Ads":"Meta"}　{week.name}　{week.adId}　{week.segment}</span><strong>{record.note}</strong></div>
 {retained&&<p role="alert">{t("다른 탭에 남은 초안은 별도 확인하세요.","A draft remains in another tab.")}</p>}
 {reason&&<p role="alert">{t("비교 보류 · ","Cannot compare · ")}{code} {result.missing?.join(", ")}　{span(target)}</p>}
 {!usable&&<SavedWeek record={record} records={records}/>}
 {!usable?<div className="matrix"><section><h2>{t("저장한 기준","Baseline")}　{span(record.period)}</h2><div className="moneyline"><b>{fmt(record.cpa)}</b>{record.metric} {num(record.result)}</div></section>
 <section className="scope"><h2>{span(target)}</h2><p>{t("같은 계정·기준으로 원본과 새 광고 ID를 함께 받으세요.","Export the original and variant together using the same scope.")}</p>
 <div className="scDays" aria-hidden="true">{Array.from({length:7},(_,i)=><i key={i}/>)}</div>
 <button className="primary" onClick={upload}><FileUp size={16}/>{t("다음 주 CSV 열기","Open next week’s CSV")}</button>
 {!record.demo&&<a className="scCalendar" data-calendar="" download="review.ics" href={calendarEvent(record,"",t).replace(/URL%3A%0D%0A/,"")}>{t("집계 다음 날 달력에 표시","Add a review reminder")} ↓</a>}
 </section></div>:
 <div className="matrix">
 <section>
 {result.variants.length>0&&<label>{t("새 ID로 시험했다면 비교할 광고 선택","Select the test ad if it has a new ID")}<select data-peer="" value={choice} onChange={e=>set(e.target.value)}>
 <option value="">{t("원본의 전주 대비","Same ad vs prior week")}</option>{result.variants.map(v=><option key={v.adId} value={v.adId}>{v.name} · {v.adId}</option>)}</select></label>}
 {needs&&<label className="check"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/>{t("일부 ID·기여 정보가 없어 같은 계정과 집계 기준임을 확인합니다.","Some IDs or attribution settings are missing. I verified the account and attribution.")}</label>}
 {(!needs||confirmed)&&<>
 <PeerPlot result={result} week={week} formatPrice={fmt} choice={choice} select={set}/>
 <h2>{checkLabel(t,read.decision)}</h2>
 {read.missingFields.length>0&&<p role="alert">{t("다시 받을 열","Columns to add")} · {read.missingFields.map(k=>t({link:"링크 클릭",clicks:"클릭",impressions:"노출",landing:"랜딩 페이지 조회",plays:"3초 동영상 조회",thru:"ThruPlay"},{link:"Link clicks",clicks:"Clicks",impressions:"Impressions",landing:"Landing page views",plays:"3s video plays",thru:"ThruPlay"})[k]||k).join(" · ")}</p>}
 <div className="moneyline"><b>{fmt(read.a.cpa)} → {fmt(read.b.cpa)}</b>{percent(read.delta)}</div>
 <Legend a={variant?week.name:span(record.period)} b={variant?variant.name:span(target)}/>
 <Measures key={choice} a={read.a} b={read.b} r={{currency:record.currency,label:record.metric,isLink:week.clickGoal}} initial="cpa"/>
 <small>{variant?t("동일 기간의 다른 ID","Different IDs for the same dates")+" · "+span(target):t("같은 광고의 두 기간","Two windows of the same ad")}{!read.comparable&&t(" · 기간 길이 다름"," · unequal lengths")}</small>
 </>}</section><section className="scope">
 {record.demo?<><p>{t("가상 7일 · 작성한 내용의 성과 예측이 아닙니다.","Simulated week, not a forecast.")}</p><button className="primary" data-start-own="" onClick={upload}><FileUp size={16}/>{t("내 리포트로 시작","Start with my report")}</button></>:(!needs||confirmed)&&<Attempts again={again} key={choice} records={records} record={record} result={result} variant={variant}/>}
 {!record.demo&&<button className="soft" onClick={()=>next(variant?.adId||week.adId)}>{t("이번 파일에서 다음 시도 찾기","Explore this week")}<ArrowRight size={16}/></button>}
 </section></div>}
 </>
}
