"use client";
import {useMemo,useState} from "react";
import {projectAdvancedRows} from "@/lib/advanced-marketing/input";
import {returnAfterEntry} from "./funnelCase";

export default function EntryReturns({report,csvData,step,t}){
 const rows=report.tables.find(r=>r.id==="funnel")?.rows;
 const index=rows?.findIndex(r=>r.step===step);
 const [target,change]=useState(null);
 const at=index>0?index:1;
 const expanded=target?.at===at&&target.report===report&&target.raw===csvData?.raw;
 const days=useMemo(()=>{
  if(!expanded)return null;
  try{return returnAfterEntry(projectAdvancedRows(csvData,"5-33"),report,at)}
  catch{return null}
 },[report,at,csvData,expanded]);
 if(!(index>=0)||!rows[at]||!csvData?.raw?.length)return null;
 const diff=rows[at-1].count-rows[at].count;
 if(!diff)return null;
 const {returnEvent,windowDays,ambiguousUsers}=report.diagnostics;
 return <div className="dcDrop">
  <button className="vaDive" type="button" aria-expanded={expanded} data-stage-return="" onClick={()=>change(expanded?null:{at,report,raw:csvData.raw})}>
    {rows[at-1].step} → {rows[at].step} · {t("미도달 "+diff+"명 재방문",diff+" drop-offs · returns")}
  </button>
  {expanded&&<div role="status">{!days?<small>{ambiguousUsers?t("단계 시각이 겹쳐 순서를 확인할 수 없습니다.","Tied step timestamps. Check event order."):t("기존 퍼널과 같은 대상을 확인하지 못했어요.","The subgroup could not be reconciled.")}</small>:<>
  <small>{t(windowDays+"일 내 미도달자 중 첫 진입일 기준 당일 ‘"+returnEvent+"’ · UTC","No progression within "+windowDays+" days · “"+returnEvent+"” on each UTC day from entry")}</small>
  {days.map(d=><div key={d.day} className="dcReturnLine"><span>D+{d.day}</span>
   <i>{d.eligible>0&&<i style={{width:d.estimate*100+"%"}}/>}</i>
   <b>{d.eligible?d.returned+" / "+d.eligible:t("관측 전","Pending")}</b>
  </div>)}
  <small>{t("해당 날짜까지 관측된 사람만 분모에 포함합니다.","Only people observed through each date are included.")}</small>
  </>}</div>}
 </div>
}
