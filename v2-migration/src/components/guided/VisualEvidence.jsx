"use client";
import { useState } from "react";
import { number } from "./context";
import { Slope } from "./VisualExplorer";
import c from "./VisualEvidence.module.css";

export function MetricPlot({rows,t,gap,variant,comparable}) {
  const [selection,select]=useState("");
  const options=[...rows].filter(([,r])=>[r.x,r.y].every(Number.isFinite)&&(comparable||r.kind!=="total"));
  if(!options.length)return null;
  const [key,row]=options.find(([k])=>k===selection)||options[0];
  return <div className={c.metrics}>
    <div className={c.chart} aria-live="polite">
      <span>{variant?t("원본","Original"):t("이전","Prior")} <b>{row.render(row.x)}</b></span>
      <strong>{row.title} {gap(key,row)}</strong>
      <span>{variant?t("새 광고","Variant"):t("이번","Current")} <b>{row.render(row.y)}</b></span>
      <Slope x={row.x} y={row.y}/>
    </div>
    <div className={c.row} role="group" aria-label={t("비교 지표","Comparison metric")}>
      {options.map(([k,r])=><button type="button" key={k} aria-pressed={key===k} onClick={()=>select(k)}>{r.title}</button>)}
    </div>
  </div>;
}

export function TrendStrip({trend}){
  const max=Math.max(0,...trend.map(x=>x?.cpa||0));
  if(!max)return null;
  return <span aria-hidden="true" className={c.strip}>{trend.map((x,i)=>
    <i key={i} style={{height:(x?.cpa||0)*100/max+"%"}}/>)}</span>;
}

export function ComparisonInk({x,y,max}) {
  if(!Number.isFinite(y)||!(max>0))return null;
  return <span aria-hidden="true" className={c.ink}>
    {Number.isFinite(x)&&<i style={{width:x*100/max+"%"}}/>}
    <i style={{width:y*100/max+"%"}}/>
  </span>;
}

export function CountFilter({name,count,total,active,children,...props}){
  return <button {...props} className={c.filter} aria-label={name} aria-pressed={active}>
    {children}{name} <b aria-hidden="true">{number(count)}</b>
    <span aria-hidden="true"><i style={{width:(total>0?count*100/total:0)+"%"}}/></span>
  </button>;
}
