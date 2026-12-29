"use client";
import { useState } from "react";
import { ArrowDownRight, ChevronDown } from "lucide-react";
import styles from "./PlotRows.module.css";

// Use typed values from the active result, never numbers parsed from copy.
export default function PlotRows({title,rows,locale,format,signed=false,compare=false,open,limit=5}) {
  const [selection,select]=useState(null);
  const [expanded,expand]=useState(false);
  const en=locale==="en";
  const data=rows.filter(row=>Number.isFinite(row.value)||(compare&&Number.isFinite(row.before)));
  if(!data.length)return null;
  const max=data.reduce((m,row)=>Math.max(m,Math.abs(row.value||0),Math.abs(row.before||0)),0);
  function bar(n){
    if(!Number.isFinite(n))return null;
    const width=max?Math.abs(n)/max*(signed?50:100):0;
    return <i data-negative={n<0} style={{width:width+"%",left:(signed?(n<0?50-width:50):0)+"%"}}/>;
  }
  const show=n=>Number.isFinite(n)?format(n):"—";
  return <figure className={styles.plot} data-result-plot="">
    <figcaption><strong>{title}</strong><small>{open?(en?"Select a bar to inspect":"막대에서 상세 보기"):(en?"Select a bar for evidence":"막대를 눌러 근거 보기")}</small></figcaption>
    {data.slice(0,expanded?data.length:limit).map(row=>{
      const active=selection===row.id;
      return <div key={row.id}>
        <button type="button" className={styles.bar} aria-expanded={open?undefined:active} onClick={()=>open?open(row):select(active?null:row.id)}>
          <span>{row.label}</span>
          <span className={styles.track} data-signed={signed} aria-hidden="true">{compare&&bar(row.before)}{bar(row.value)}</span>
          <b>{compare&&<>{show(row.before)} → </>}{show(row.value)}</b>
          {open?<ArrowDownRight size={16}/>:<ChevronDown size={16}/>}
        </button>
        {!open&&active&&<div className={styles.evidence} role="status">{row.detail}</div>}
      </div>;
    })}
    {data.length>limit&&<button type="button" className={styles.more} aria-expanded={expanded} onClick={()=>expand(!expanded)}>
      {expanded?(en?"Show less":"접기"):(en?"Show all "+data.length:"전체 "+data.length+"개 보기")}
    </button>}
  </figure>;
}
