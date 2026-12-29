"use client";
import {Fragment,useState} from "react";
import {ChevronRight,MousePointerClick} from "lucide-react";
import {number,percent,reviewMoney,fmtDriverChange} from "../guided/context";
import {Signal,WeekdayEvidence,DriverDays} from "./ReportEvidence";
import {useReport} from "./ReportFlow";
import {rate} from "../guided/labState";
import {change} from "@/lib/guidedComparison";
import {mainFinding} from "./scoutModel";
import {weekdays} from "@/lib/discovery";
import {useGuided} from "../guided/context";

export const num=n=>number(n,2);
export const date=s=>s?.slice(5).replace("-","/")||"—";
export const span=p=>p?.start&&p?.end?p.start+" – "+date(p.end):"—";
const percents=["ctr","hold","hook","arrival","perClick"];
const prices=["cpa","cost","cpm","cpc"];
export const format=(k,unit)=>prices.includes(k)?n=>reviewMoney(n,unit):percents.includes(k)?rate:num;
export function labels(r,t){
 return {cost:t("지출","Spend"),result:r.label,cpa:r.isLink?"CPC":t("건당 비용","Unit cost"),clicks:t("클릭","Clicks"),impressions:t("노출","Impressions"),ctr:t("클릭률","CTR"),perClick:t("클릭 후 "+r.label,r.label+" / click"),arrival:t("랜딩 도달률","Arrival rate"),hook:t("3초 시청률","3s view rate"),hold:t("3초 후 유지","ThruPlay / 3s"),cpm:"CPM",cpc:"CPC",plays:t("3초 조회","3s views"),thru:"ThruPlay",landing:t("랜딩 조회","Page views")};
}
export function Delta({a,b,price=false}){
 const v=change(a,b);
 if(!Number.isFinite(v))return <span className="neutral">—</span>;
 return <span className={!v?"neutral":(price?v>0:v<0)?"loss":"gain"}>{percent(v)}</span>;
}
export function Pair({x,y,range,show=num,mute=false}){
 const max=range||Math.max(x||0,y||0,0);
 return <span className="dual">{[x,y].map((n,i)=>n!==undefined&&<span className={i?"now":"then"} key={i}>
  <i style={{width:(max&&Number.isFinite(n)?100*n/max:0)+"%"}}/>{!mute&&<b>{show(n)}</b>}</span>)}</span>
}
export function Legend({a,b}){return <div className="legend">{a&&<span>{a}</span>}<span>{b}</span></div>}
const ratios={ctr:["clicks","impressions"],perClick:["result","clicks"],hook:["plays","impressions"],hold:["thru","plays"],arrival:["landing","clicks"],cpa:["cost","result"],cpm:["cost","impressions"],cpc:["cost","clicks"]};
export function Measures({a,b,r,initial,partial,compact=false,days,day,onInspect,openDay}){
 const flow=useReport();
 const {t}=useGuided();
 const keys=(r.isLink?["impressions","ctr","clicks","cost","cpa"]:["hook","hold","ctr","arrival","perClick","result","cpa"]).filter(k=>Number.isFinite(a?.[k])||Number.isFinite(b[k]));
 const names=labels(r,t);
 const [focus,set]=useState(initial);
 const [drill,show]=useState(openDay?initial:null);
 const [localDay,choose]=useState(day??null);
 const active=onInspect?day:localDay;
 const current=onInspect&&Number.isFinite(b?.[initial])?initial:keys.includes(focus)||days&&Number.isFinite(b?.[focus])?focus:keys[0];
 const ratio=ratios[current];
 const formula=p=>!p?"":ratio?format(ratio[0],r.currency)(p[ratio[0]])+" ÷ "+num(p[ratio[1]])+" = "+format(current,r.currency)(p[current]):format(current,r.currency)(p[current]);
 return <><div className="measure">
 {keys.map(k=><button data-meter={k} aria-pressed={current===k} key={k} aria-expanded={days?.length?drill===k:undefined} onClick={()=>{set(k);onInspect?.(k,active);show(drill===k?null:k)}}>
 <span>{names[k]}</span><Pair x={a?.[k]} y={b[k]??null} show={format(k,r.currency)}/>
 {a&&!partial?<Delta a={a[k]} b={b[k]} price={k==="cpa"}/>:<ChevronRight size={16}/>}</button>)}
 {current&&!compact&&<div className="math" role="status"><strong>{ratio?names[ratio[0]]+" ÷ "+names[ratio[1]]:names[current]}</strong>
 {a&&<span>{formula(a)}</span>}<span>{formula(b)}</span></div>}
 </div>
 {!!days?.length&&drill&&<div className="dailyDetail">
 <div className="between"><h3>{names[current]} · {t("요일별 비교","Weekday pairs")}</h3>
 <button className="textBtn" onClick={()=>show(null)}>{t("접기","Close")}</button></div>
 <DayPlot days={days} metric={current} active={active} choose={i=>{choose(i);onInspect?.(current,i)}} unit={r.currency}/>
 {flow&&<><WeekdayEvidence days={days} day={active} metric={current} r={r}/><Signal scope={flow.scope} metric={current}/></>}
 </div>}</>
}
export function Drivers({ctx,day,inspect}){
 const flow=useReport();
 const {g,factors,t,view}=ctx,fmt=format("cpa",view.source.currency);
 const [opened,set]=useState(null);
 const max=Math.max(0,...factors.map(f=>Math.abs(f.amount)));
 const names={CPM:t("노출 단가","CPM"),CPC:t("클릭 단가","CPC"),CTR:t("클릭률","CTR"),CVR:t("클릭 후 전환","Post-click"),response:t("노출당 성과","Response")};
 if(!factors.length||g.partial)return null;
 return <div className="bridge"><div className="between"><h3>{t("건당 비용 분해","Unit cost drivers")}</h3><b>{fmt(g.a.cpa)} → {fmt(g.b.cpa)}</b></div>
 {factors.map(f=>{
 const value=["CPC","CPM"].includes(f.id)?fmt:rate;
 const lens=({CTR:"ctr",CVR:"perClick",CPC:"cpc",CPM:"cpm"})[f.id]||"cpa";
 return <Fragment key={f.id}><button data-fact={f.id} aria-expanded={opened===f.id} onClick={()=>{set(opened===f.id?null:f.id);inspect?.(lens,day)}}>
 <span>{names[f.id]}</span><i><i style={{width:(max?50*Math.abs(f.amount)/max:0)+"%",[f.amount>0?"left":"right"]:"50%"}} className={f.amount>0?"rise":"fall"}/></i>
 <b>{fmtDriverChange(f,fmt)}</b>{opened===f.id&&<small>{value(f.first)} → {value(f.second)} · {t("지표별 산술 기여","Arithmetic contribution")}</small>}</button>
 {opened===f.id&&flow&&<DriverDays scope={flow.scope} driver={f.id} day={day} onPick={d=>inspect(lens,d)}/>}</Fragment>
 })}</div>
}
export function DayPlot({days,metric,active,choose,unit}){
 const {t}=useGuided();
 const ymax=Math.max(0,...days.flatMap(d=>[d.a?.[metric]||0,d.b?.[metric]||0]));
 const fmt=format(metric,unit),current=days[active];
 return <div className="plot">
 <div className="plotLines" aria-hidden="true">{[1,.5,0].map(x=><span key={x}>{fmt(ymax*x)}</span>)}</div>
 <div className="columns">{days.map(({a,b,date:d,before},i)=><button key={d} data-day={i} aria-label={(a?before+" "+fmt(a[metric])+", ":"")+d+" "+fmt(b[metric])} aria-pressed={active===i} onClick={()=>choose(i===active?null:i)}>
 <span className="sticks">{[a,b].map((p,j)=>p&&<i key={j} className={Number.isFinite(p[metric])?j?"new":"old":"missing"} style={{height:(ymax&&p[metric]>0?p[metric]/ymax*100:0)+"%"}}>{!Number.isFinite(p[metric])?"—":""}</i>)}</span>
 <span>{date(d)}</span></button>)}</div>
 <div className="plotNote" role="status">{current?<><span>{date(current.before)}　{fmt(current.a[metric])}</span><b>{date(current.date)}　{fmt(current.b[metric])}</b>
 <button onClick={()=>choose(null)}>{t("전체 기간","Full period")}</button></>:<><MousePointerClick size={16}/>{t("날짜를 누르면 같은 요일끼리 비교해요.","Pick a date to compare matching weekdays.")}</>}</div></div>
}
export function Overview({view,rows,open,stage,patch}){
 const {t}=useGuided();
 const {source:r,pair,periods}=view;
 const a=pair?.a,b=pair?.b||view.total;
 const names=labels(r,t),metric=stage.metric||"result",day=stage.day;
 const fmt=format(metric,r.currency);
 const active=view.days[day];
 const [all,expand]=useState(false);
 const {list}=mainFinding(view,rows,metric,day);
 const shown=all?list:list.slice(0,6);
 const range=Math.max(0,...list.flatMap(x=>[x.a?.[metric]||0,x.b[metric]||0]));
 const before=periods?.previous,after=periods?.current||r;
 const metricButtons=["result","cpa","cost",...(b.clicks!=null&&!r.isLink?["ctr"]:[])];
 const old=active?.a||a,recent=active?.b||b;
 return <>
 {!pair&&r.reason&&<p className="hint" role="status">{r.reason||t("기간 합계 · 전주 비교는 일별 14일이 필요해요.","Totals only · include 14 days for a prior week comparison.")}</p>}
 <div className="matrix">
 <section className="overview">
 <div className="atlasMetrics">{metricButtons.map(k=><button key={k} data-kpi={k} aria-pressed={metric===k} onClick={()=>patch({metric:k})}><span>{names[k]}</span>
 <b>{format(k,r.currency)(recent[k])}</b>{old&&<Delta a={old[k]} b={recent[k]} price={k==="cpa"}/>}</button>)}</div>
 <Legend a={before&&span(before)} b={span(after)}/>
 {view.days.length?<DayPlot days={view.days} metric={metric} active={day} choose={day=>patch({day})} unit={r.currency}/>:
 <div className="wideTotals"><Measures a={a} b={b} r={r} initial={metric} key={metric}/></div>}

 </section>
 <section className="breakdown"><div className="between"><h2>{r.level==="term"?t("검색어","Search terms"):r.groupBy==="creative"?t("광고별","By ad"):t("대상별","Breakdown")} · {names[metric]}</h2>
 <small>{active?date(active.date):t("기간 전체","All dates")}</small></div>
 {shown.map(row=>{
 const {group:g,segment,a:x,b:y,partial}=row;
 return <button className="rank" data-item={g.code||g.name||g.id} key={JSON.stringify([g.id,segment])} onClick={()=>open(row)}>
 <span className="between"><strong>{g.name||t("전체","All")}{row.duplicate&&" · "+(g.code||g.parent)}</strong><ChevronRight size={17}/></span>
 <span className="subline">{segment||g.parent||g.code||r.label}
 {partial?<b className="loss">{t("일부 누락","Gaps")}</b>:x?<b>{fmt(x[metric])} → {fmt(y[metric])}</b>:<b>{fmt(y[metric])}</b>}</span>
 <Pair x={x?.[metric]} y={y[metric]??null} range={range} mute={!partial} show={fmt}/></button>
 })}
 {list.length>6&&<button className="textBtn" onClick={()=>expand(!all)}>{all?t("접기","Less"):t("전체 "+list.length+"개","All "+list.length)}</button>}
 </section></div>

 </>;
}
export function Stability({ctx}){
 const {g,t,proof}=ctx;
 const [i,set]=useState(null);
 const pairs=proof.pairs||weekdays(ctx.view,g);
 if(!pairs.length||g.partial||g.delta==null)return null;
 const check=pairs[i];
 return <section className="stability"><div className="between"><h3>{t("하루를 빼도 같을까?","Exclude a weekday")}</h3><small>{t("건당 비용 변화","Unit cost change")}</small></div>
 <div>{pairs.map((x,j)=><button key={x.date} onClick={()=>set(j)} aria-pressed={i===j}><span>{date(x.date)}</span><b className={x.without>0?"loss":x.without<0?"gain":""}>{percent(x.without)}</b></button>)}</div>
 <small role="status">{check?date(check.before)+" + "+date(check.date)+t(" 제외 시 "," excluded · ")+percent(check.without):t("전주와 같은 요일을 한 쌍씩 제외한 값","Excludes each pair of matching days")}</small></section>
}
