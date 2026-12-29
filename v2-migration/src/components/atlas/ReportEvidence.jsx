"use client";
import {useMemo,useRef,useState,useLayoutEffect} from "react";
import {FilePlus2} from "lucide-react";
import {stats} from "@/lib/metaFirst";
import {AD_ACCEPT,readAdFile} from "@/lib/adTable";
import {change} from "@/lib/guidedComparison";
import {useGuided,percent} from "../guided/context";
import {labels,date,format,DayPlot,Legend} from "./Plots";
import {useReport} from "./ReportFlow";
import {adTrend} from "./selectionModel";
import {matchSupplement,supplementColumns} from "./metricExtras";

export function VideoImport({ctx,type="video"}){
 const {update,t,locale}=useGuided(),{pending,view,g}=ctx;
 const picker=useRef(null),ticket=useRef(0);
 const [error,warn]=useState(""),[buffer,hold]=useState(null);
 useLayoutEffect(()=>()=>{ticket.current++},[pending]);
 const video=type==="video";
 function apply(data){
  ticket.current++;
  update({pending:{...pending,[type]:data?{input:pending.parsed,values:data.values}:null}});
  hold(null);warn("");
  requestAnimationFrame(()=>document.getElementById("lensTitle")?.focus({preventScroll:true}));
 }
 async function check(file){
  if(!file)return;
  const key=++ticket.current;
  warn("");hold(null);
  try{
   const parsed=await readAdFile(file,locale);
   if(ticket.current!==key)return;
   const result=matchSupplement(ctx,parsed,type,t);
   if(!result.checked)hold(result);
   else apply(result);
  }catch(e){if(ticket.current===key)warn(e.message)}
 }
 if(pending.sampleUpload)return null;
 const cols=supplementColumns(ctx,type,t);
 const template=[cols,...g.rows.map(x=>[x.date,x.adId,...(g.rows.some(y=>y.segment)?[x.segment]:[])]).map(row=>[...row,...Array(cols.length-row.length).fill("")])];
 const csv=template.map(row=>row.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(",")).join("\r\n");
 const link=video?t("영상 지표","Video metrics"):t("랜딩 조회","Page views");
 const canDownload=!g.rows.some(x=>[x.adId,x.segment].some(y=>/^[=+@-]/.test(y)));
 return <div className="rfExtra" data-missing={type}>
 <strong>{t("Meta 광고 관리자 → 광고 → 열 맞춤 설정","Meta Ads Manager → Ads → Customize columns")}</strong>
 <small>{view.periods.previous.start} – {view.periods.current.end} · {g.segment} · {t("일별 CSV","Daily CSV")}</small>
 <div className="lensChips">{cols.map(name=><span key={name}>{name}</span>)}</div>
 <input data-video-file="" type="file" hidden ref={picker} accept={AD_ACCEPT} onChange={e=>{check(e.target.files[0]);e.target.value=""}}/>
 {buffer?<div><small>{buffer.matched}{t("행 일치 · 계정 또는 기여 기준 미확인"," rows matched · check account & attribution")}</small>
 <button className="primary" data-video-confirm="" onClick={()=>apply(buffer)}>{t("같은 계정·기여 기준 확인","I verified account and attribution")}</button>
 <button className="textBtn" onClick={()=>hold(null)}>{t("취소","Cancel")}</button></div>:
 <div className="between"><button className="primary" data-video-open="" onClick={()=>picker.current.click()}><FilePlus2 size={16}/>{link+t(" CSV 연결"," CSV")}</button>
 {canDownload&&<a className="textBtn" data-fill-template="" download={type+".csv"} href={"data:text/csv;charset=utf-8,%EF%BB%BF"+encodeURIComponent(csv)}>{t("빈칸만 채울 양식","Prefilled template")}</a>}</div>}
 {error&&<p role="alert">{error}</p>}
 </div>
}

export function WeekdayEvidence({days,day,metric,r}){
 const {t}=useGuided();
 const d=days?.[day];
 if(!d||!d.a||!d.b||days.length!==7)return null;
 const fmt=format(metric,r.currency),show=format("cpa",r.currency);
 const others=days.filter(x=>x!==d);
 const [prior,recent]=["a","b"].map(k=>stats(others.map(x=>x[k])));
 const factors=["cost","result","cpa"].filter(k=>k!==metric);
 const names=labels(r,t);
 return <div className="rfEvidence" data-day-pair={d.date} aria-live="polite">
 <div><span>{names[metric]}</span><b>{date(d.before)}　{fmt(d.a[metric])}</b><b>{date(d.date)}　{fmt(d.b[metric])}</b></div>
 {factors.map(k=><div key={k}><span>{names[k]}</span><span>{format(k,r.currency)(d.a[k])}</span><span>{format(k,r.currency)(d.b[k])}</span></div>)}
 <div><span>{t("두 날 제외 시 단가","Cost excl. pair")}</span><span>{show(prior.cpa)}</span><span>{show(recent.cpa)}　{percent(change(prior.cpa,recent.cpa))}</span></div>
 </div>
}
export function Signal({metric,scope}){
 const {t}=useGuided();
 const result=useMemo(()=>metric==="ctr"?adTrend(scope):null,[metric,scope]);
 if(!result)return null;
 const alert=result.alerts[0],valid=Number.isFinite(alert?.score);
 return <div className="rfSignal" data-ad-signal="">
 <strong>{t("광고별 CTR","Ad CTR")} · {!valid?t("판단 보류","Inconclusive"):alert.alert?t("하락 점검","Review decline"):t("경고 없음","No alert")}</strong>
 <span>{valid&&Number.isFinite(alert.ctrTrendPctPerDay)?percent(100*alert.ctrTrendPctPerDay)+t(" / 일"," / day"):t("노출·기간 확인","Check volume and dates")}</span>
 <small>{t("광고 ID 기준 추세 · 소재 원인은 실험으로 확인","Trend by ad ID · test the creative separately")}</small></div>
}

export function DriverDays({scope,driver,day,onPick}){
 const {t}=useGuided();
 const metric=({CTR:"ctr",CPC:"cpc",CPM:"cpm",CVR:"perClick",response:"perClick"})[driver];
 if(!scope?.a||!metric||driver==="response")return null;
 return <div className="dailyDetail"><DayPlot days={scope.days} metric={metric} unit={scope.r.currency} active={day} choose={onPick}/>
 <WeekdayEvidence days={scope.days} day={day} metric={metric} r={scope.r}/>
 <Signal metric={metric} scope={scope}/>
 <small>{t("같은 요일끼리 비교","Matched weekdays")}</small></div>
}

export function LinkedChart({driver}){
 const flow=useReport(),{t,state,update}=useGuided();
 const {scope:s,stage}=flow;
 const metric=({act:"result",inst:"result",cpi:"cpa",impr:"impressions",imp:"impressions",click:"clicks",cvr:"perClick"})[driver]||driver;
 if(!s?.a||!Number.isFinite(s.b[metric]))return null;
 return <div className="atlasDesk rfInline">
 <div className="dailyDetail">
 <div className="between"><h3>{labels(s.r,t)[metric]} · {t("같은 요일","Weekday pairs")}</h3>
 <Legend a={t("전주","Prior")} b={t("최근","Latest")}/></div>
 <DayPlot days={s.days} metric={metric} unit={s.r.currency} active={stage.day} choose={day=>update({atlas:{...state.atlas,input:s.table,day,lens:metric}})}/>
 <WeekdayEvidence days={s.days} day={stage.day} metric={metric} r={s.r}/>
 <Signal metric={metric} scope={s}/>
 </div></div>
}
