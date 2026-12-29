"use client";
import { useMemo, useState } from "react";
import { ArrowRight, ChevronRight, ChevronDown, MousePointer2 } from "lucide-react";
import { firstRead, pendingMeta, practice } from "@/lib/metaFirst";
import { inspectMeta } from "@/lib/metaReport";
import { parseAdTable, googleSource } from "@/lib/adTable";
import { googleExample } from "@/lib/googleExample";
import { segmentBridge } from "@/lib/adAction";
import { candidates } from "@/lib/discovery";
import { useLab } from "./labState";
import { filmEvidence, queryEvidence } from "@/lib/messageEvidence";
import { queryExample } from "@/lib/messageExamples";
import { chartDays, chartRows, rankRows } from "@/lib/visualComparison";
import { jump } from "./labState";
import { number, signed, percent } from "./context";
import v from "./VisualExplorer.module.css";

const short = date => date?.slice(5).replace("-", "/");
const label = (row,t) => [row.group.name || t("전체", "All rows"),row.duplicate && (row.group.code || row.group.parent),row.segment].filter(Boolean).join(" · ");
const fmt = value => !Number.isFinite(value) ? "—" : value !== 0 && Math.abs(value)<0.01 ? Number(value.toPrecision(3)).toString() : number(value,2);
const size = (n,max) => Number.isFinite(n) && max>0 ? 100*n/max+"%" : "0%";

function Dates({view,t}) {
  if (!view.periods) return <span>{t("기간 합계", "Period total")}</span>;
  const {previous:a,current:b} = view.periods;
  return <span>{short(a.start)}–{short(a.end)} → {short(b.start)}–{short(b.end)}</span>;
}

function Bars({rows,metric="result",selected,format=fmt,open,t,placement}) {
  const max = rows.reduce((m,r)=>Math.max(m,r.a?.[metric]||0,r.b[metric]||0),0);
  return <div className={v.bars}>
    {rows.map((row,i)=>{
      const x = row.a?.[metric], y = row.b[metric];
      const pair = row.a && !row.partial && [x,y].every(Number.isFinite);
      const loss = pair && x>y;
      const active=selected===row;
      return <button key={JSON.stringify([row.group.id,row.segment])} type="button" className={v.bar}
        aria-pressed={placement?undefined:active} data-placement={placement?placement+"-"+i:undefined}
        disabled={row.group.pair?.b.cost===null} onClick={e=>open(row,e.currentTarget)}>
        <span>{label(row,t)}</span>
        <span className={v.rail} aria-hidden="true">
          <span className={v.ink} style={{width:size(y,max)}}/>
          {pair&&x!==y&&<span className={loss?v.hatch:v.gain} style={{left:size(Math.min(x,y),max),width:size(Math.abs(y-x),max)}}>
            {metric==="result"&&Math.abs(x-y)>max*.33&&<b>{signed(y-x,2)}</b>}
          </span>}
        </span>
        <span className={v.value}>{row.partial ? t("일부 누락 · ","Gaps · ") : row.a && <>{format(x)} → </>}<b>{format(y)}</b></span>
        {active?<ChevronDown size={16}/>:<ChevronRight size={16}/>}
      </button>;
    })}
  </div>;
}

export function PreviewMark({pair}){
  const {a,b}=pair;
  const max=Math.max(a.result,b.result);
  return <span className={v.preview} aria-hidden="true">{[a,b].map((item,i)=><i key={i} style={{width:size(item.result,max)}}/>)}</span>;
}

export function PracticeChart({lab,open,compact=false}) {
  const {t,locale}=lab;
  const [google,switchSource]=useState(false);
  const {pending,view,rows}=useMemo(()=>{
    const p=google?pendingMeta(parseAdTable(queryExample(t),locale),"google-terms-example.csv",t,"google"):practice("reel",t);
    const data=firstRead(google?googleSource(p.parsed,p,t):inspectMeta(p.parsed,p,t));
    return {pending:p,view:data,rows:rankRows(chartRows(data,data.groups),"result")};
  },[google,locale,t]);
  const {a,b}=view.pair;
  const select=(row,button)=>open({...pending,exploration:{id:row.group.id,visualSegment:row.segment}},button);
  const source=google?"google":"meta";
  const name=google?t("구글 검색어","Google terms"):t("메타 영상","Meta video");
  if(compact) return <div className={v.visual}>
    <button className={v.article} data-placement="guided-plot" onClick={e=>select(rows[0],e.currentTarget)}>
      <span>{name} · {t("구매 예시","Sample purchases")} <b>{fmt(a.result)} → {fmt(b.result)}</b></span>
      <span className={v.strip} aria-hidden="true"><i style={{width:size(b.result,a.result)}}/></span>
      <span>{t("어느 광고에서 줄었을까?","Which ad lost orders?")} <ArrowRight size={16}/></span>
    </button>
  </div>;
  return <figure className={v.visual}>
    <figcaption className={v.line}>
      <span className={v.switch}>{[false,true].map(flag=><button key={String(flag)} type="button" aria-pressed={flag===google}
        onClick={()=>switchSource(flag)}>{flag?t("구글 검색어","Google terms"):t("메타 영상","Meta video")}</button>)}</span>
      <span>{t("예시","Demo")} · <Dates view={view} t={t}/></span>
    </figcaption>
    <div className={v.total} aria-live="polite">
      <span>{google?t("전체 전환","Conversions"):t("전체 구매","Purchases")}</span>
      <strong>{fmt(a.result)} → {fmt(b.result)}</strong>
      <b>{percent((b.result/a.result-1)*100)}</b>
    </div>
    <div className={v.line}><span>{t("막대를 눌러 원인 살펴보기","Select a bar to investigate")} <MousePointer2 size={14}/></span>
      <span><i className={v.sample}/>{t("감소분","Loss")}</span></div>
    <Bars rows={rows} t={t} placement={"guided-chart-"+source} open={select}/>
  </figure>;
}

function signals(src,t){
  return [
    ["hook",t("3초 조회율","3s view rate"),"plays","impressions",t("3초 조회 ÷ 노출","3s views ÷ impressions")],
    ["hold",t("시청 유지","View retention"),"thru","plays","ThruPlay ÷ "+t("3초 조회","3s views")],
    ["ctr",t("클릭률","CTR"),"clicks","impressions",t("클릭 ÷ 노출","Clicks ÷ impressions")],
    ...(!src.isLink?[["perClick",src.label+t(" / 클릭"," / click"),"result","clicks",src.label+t(" ÷ 클릭"," ÷ clicks")]]:[]),
    ["cpm","CPM","cost","impressions",t("지출 × 1,000 ÷ 노출","Spend × 1,000 ÷ impressions")],
    ["cpa",src.isLink?"CPC":t("건당 비용","Unit cost"),"cost","result",t("지출 ÷ ","Spend ÷ ")+src.label],
    ["cost",t("지출","Spend")],["result",src.label],
  ];
}

const unit = (key,money) => ["cpa","cpm","cost"].includes(key)?money:key==="result"?fmt:
  x=>Number.isFinite(x)?fmt(x*100)+"%":"—";

export function Slope({x,y}) {
  const max = Math.max(x,y)||1;
  const a=58-x*48/max,b=58-y*48/max;
  return <svg className={v.slope} aria-hidden="true" viewBox="0 0 180 60" preserveAspectRatio="none">
    <path d={'M8 58 L8 '+a+' L172 '+b+' V58 Z'} opacity=".09" fill="currentColor"/>
    <path d="M0 58H180" stroke="currentColor" opacity=".25"/>
    <path d={'M8 '+a+' L172 '+b} stroke="currentColor" strokeWidth="3"/>
    <circle cx="8" cy={a} r="4" fill="white" stroke="currentColor" strokeWidth="2"/>
    <circle cx="172" cy={b} r="5" fill="currentColor"/>
  </svg>;
}

function Detail({row,signal,ctx,close}) {
  const {view,t}=ctx;
  const [key,title,num,den,description]=signal;
  const days=useMemo(()=>chartDays(view,row),[view,row]);
  const [idx,set]=useState(null);
  const max=Math.max(0,...days.flatMap(d=>[d.a[key]||0,d.b[key]||0]));
  const pair=days[idx]||row;
  const format = unit(key,ctx.fmt);
  function value(o){
    const amount=num==="cost"?ctx.fmt(o[num]):fmt(o[num]);
    return <span><b>{format(o[key])}</b>{den&&<small>{amount}{key==="cpm"?" × 1,000":""} ÷ {fmt(o[den])}</small>}</span>;
  }
  return <section className={v.detail}>
    <div className={v.line}>
      <h4 data-plot-detail="" tabIndex={-1}>{title} · {days.length?t("같은 요일 비교","Matched days"):t("계산 근거","Inputs")}</h4>
      <button className={v.text} onClick={close}>{t("접기","Close")}</button>
    </div>
    {!!days.length&&<div className={v.days}>
      {days.map((day,i)=><button key={day.date} className={v.day} aria-pressed={idx===i} onClick={()=>set(idx===i?null:i)}
        aria-label={day.before+" "+format(day.a[key])+" → "+day.date+" "+format(day.b[key])}>
        <span className={v.pair}>{[day.a,day.b].map((p,j)=><i key={j} style={{height:size(p[key],max)}}>{p[key]==null?"–":p[key]===0?"0":""}</i>)}</span>
        {short(day.date)}
      </button>)}
    </div>}
    <div className={v.inputs} aria-live="polite">
      {pair.a&&<div><small>{pair.before||t("직전 7일","Prior week")}</small>{value(pair.a)}</div>}
      <div><small>{pair.date||(pair.a?t("최근 7일","Latest week"):t("합계","Total"))}</small>{value(pair.b)}</div>
      <small>{description} {days.length>0&&t("· 날짜를 눌러 수치 확인","· Pick a day for values")}</small>
    </div>
  </section>;
}

// This explicit bridge is available only for the two built-in practice
// exports. Query evidence remains group-level; a headline is never inferred.
function ConnectSample({ctx}){
  const {t,locale,update}=useLab();
  const [problem,fail]=useState("");
  function connect(){
    const p=pendingMeta(parseAdTable(googleExample(t),locale),"google-ads-example.csv",t,"google");
    const view=firstRead(googleSource(p.parsed,p,t));
    const g=candidates(view).find(group=>group.rows[0].adId==="870001");
    const query=g&&queryEvidence({view,g,plan:{split:segmentBridge(view,g)},t},ctx.pending.parsed);
    const pick=query?.terms?.findIndex(x=>x.term===ctx.g.name);
    if(!(pick>=0))return fail(query?.error||t("일치하는 실습 검색어가 없어요.","No matching sample query."));
    update({pending:{...p,exploration:{id:g.id,matched:true,panel:"query",pick,query}},undo:ctx.pending});
    jump("[data-review-heading]");
  }
  return <>
    <button type="button" data-connect-practice="" onClick={connect}>{t("광고 예시 연결 · 제목 시험","Connect sample ad · test headline")} <ArrowRight size={16}/></button>
    {problem&&<span role="alert">{problem}</span>}
  </>;
}

export default function VisualExplorer({ctx}) {
  const {view,g,t,state,groups}=ctx;
  const [expanded,toggle]=useState(false);
  const metric=state.visualMetric||"result";
  const rows=useMemo(()=>rankRows(chartRows(view,groups),metric),[view,groups,metric]);
  const selected=rows.find(x=>x.group.id===g.id&&x.segment===state.visualSegment)||rows.find(x=>x.group.id===g.id);
  if(!selected)return null;
  const shown=expanded?rows:rows.slice(0,5);
  if(!shown.includes(selected))shown.push(selected);
  const {a,b,partial}=selected;
  const film=ctx.move&&!view.source.google?filmEvidence(ctx):null;
  const canDraft=film&&!partial&&["hook","middle","click"].includes(film.kind)&&(film.segment||"")===selected.segment;
  const labelNext=canDraft?t("이 소재로 시험안 작성","Draft a creative test"):
    view.source.level==="term"?t("검색어와 제목 대조","Check query and headline"):
    view.source.google&&ctx.move?t("검색어 분석으로","Explore queries"):
    film?.segment?t(film.segment+" 진단 보기","Inspect "+film.segment):t("대상 전체 진단","Inspect full item");
  const options=signals(view.source,t).filter(([key])=>Number.isFinite(b[key])||Number.isFinite(a?.[key]));
  const stages=options.filter(([key])=>key!=="hold").slice(0,3);
  const chosen=options.find(([key])=>key===state.visualSignal);
  const headers=[["result",view.source.label],["cost",t("지출","Spend")],["cpa",view.source.isLink?"CPC":t("건당 비용","Unit cost")]];
  const total=view.pair?.b||view.total;
  const format=unit(metric,ctx.fmt);
  const show=(row)=>{
    const visual={visualSegment:row.segment,visualSignal:view.days.length?metric:null,visualMetric:metric};
    if(row.group.id===g.id) {ctx.patch(visual);jump("[data-plot-selected]");}
    else ctx.choose(row.group,visual);
  };
  return <section className={v.visual} data-explorer="" aria-label={t("그래프로 탐색","Explore the chart")}>
    <div className={v.line}>
      <span className={v.switch}>{headers.map(([key,title])=><button type="button" key={key} aria-pressed={metric===key}
        onClick={()=>ctx.patch({visualMetric:key,visualSegment:selected.segment,visualSignal:view.days.length?key:null})}>{title}</button>)}</span>
      <span><Dates view={view} t={t}/></span>
    </div>
    <div className={v.line}>
      <strong>{t("전체","Total")} {view.pair&&format(view.pair.a[metric])+" → "}{format(total[metric])}</strong>
      <span>{view.pair?<><i className={v.sample}/>{t("감소","Decrease")} <i className={v.add}/>{t("증가","Increase")}</>:t("기간 비교 없음","One period")}</span>
    </div>
    <Bars rows={shown} selected={selected} metric={metric} format={format} open={show} t={t}/>
    {rows.length>5&&<button className={v.text} aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
      {expanded?t("접기","Show less"):t("전체 "+rows.length+"개","Show all "+rows.length)}
    </button>}
    <div className={v.line}>
      <h3 tabIndex={-1} data-plot-selected="">{label(selected,t)}</h3>
      <span>{a&&t("전주 → 최근 · ","Prior → latest · ")}{t("지표를 눌러 근거 보기","Select a metric for details")} <MousePointer2 size={14}/></span>
    </div>
    {partial&&<p role="status">{t("관측일이 빠져 있어요. 보고된 합계만 표시하며 추세 판단은 보류해요.","Missing dates. Only reported values are shown. Trend withheld.")}</p>}
    <div className={v.signals}>
      {stages.map(([key,title])=>{
        const x=a?.[key],y=b[key],valid=!partial&&[x,y].every(Number.isFinite);
        const print=unit(key,ctx.fmt);
        return <button key={key} className={v.signal} data-signal={key} data-fall={valid&&y<x}
          aria-expanded={key===chosen?.[0]} onClick={()=>{
            ctx.patch({visualSignal:key===chosen?.[0]?null:key,visualSegment:selected.segment});
            if(!chosen||chosen[0]!==key)jump("[data-plot-detail]");
          }}>
          <span>{title} <ChevronDown size={14}/></span>
          <b>{a&&<span>{print(x)}</span>}{print(y)}</b>
          {valid?<Slope x={x} y={y}/>:!a&&<small>{t("기간 전체","Full period")}</small>}
        </button>;
      })}
    </div>
    {chosen&&<Detail key={JSON.stringify([selected.segment,chosen[0]])} row={selected} ctx={ctx} signal={chosen}
      close={()=>{ctx.patch({visualSignal:null});jump(stages.includes(chosen)?'[data-signal="'+chosen[0]+'"]':"[data-plot-selected]");}}/>}
    <div className={v.actions} data-draft={!!canDraft}>
      {film?.segment&&selected.segment&&film.segment!==selected.segment&&<span className={v.proposal}>
        {t("이 위치의 지표만 표시했어요. 시험 후보는 "+film.segment+"입니다.","This view is scoped to the placement. The test candidate is "+film.segment+".")}
      </span>}
      {canDraft&&<span className={v.proposal}>{t("시험 가설","Test idea")} · {film.kind==="hook"?t("첫 3초만 바꿔 비교","Change only the first 3 seconds"):film.kind==="middle"?t("시연 장면만 변경","Change the demo scene"):t("클릭 전 문구 비교","Compare calls to action")}</span>}
      {view.source.level==="term"&&ctx.pending.practice==="google"&&ctx.pending.sampleUpload?<ConnectSample ctx={ctx}/>:<button onClick={()=>canDraft?ctx.move("write"):jump("[data-plot-next]")}>{labelNext} <ArrowRight size={17}/></button>}
      {ctx.factors.length>0&&<button onClick={()=>ctx.go("why")}>{t("대상 전체 단가 분해","Item cost drivers")} <ArrowRight size={16}/></button>}
    </div>
  </section>;
}
