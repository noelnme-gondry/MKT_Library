"use client";
import {useRef} from "react";
import {FileSpreadsheet} from "lucide-react";
import CsvUploader from "@/components/CsvUploader";
import {useAppStore} from "@/store/useDataStore";
import {isDemoData} from "@/lib/dataOrigin";
import {validateExperimentImport} from "@/lib/experimentReadout";
import {topicOf} from "./topicRoutes";

function bringIntoView(node){
 if(!node)return;
 if(node.tabIndex<0)node.tabIndex=-1;
 node.focus({preventScroll:true});
 node.scrollIntoView({block:"center",behavior:"instant"});
}
function originalForm(){
 return [...document.querySelectorAll(".csv-uploader")].find(el=>!el.closest(".apIntake")&&el.getClientRects().length);
}
export function TopicIntake({id,lang,t,inResult=false}){
 const mode=topicOf(id);
 const csv=useAppStore(s=>s.csvData);
 const ready=useAppStore(s=>s.currentRouteId===id&&!s.projectSwitching);
 const project=useAppStore(s=>s.activeProjectId);
 const ref=useRef(null);
 if(!mode||!ready)return null;
 const active=csv?.raw?.length>0;
 const sample=active&&isDemoData(csv);
 const replacing=inResult&&mode==="budget"&&active&&!sample;
 if(inResult&&!sample&&!replacing)return null;
 if(active&&!sample&&!replacing)return <button className="vaLaunch" type="button" data-map-check="" onClick={()=>bringIntoView(originalForm()||document.querySelector("[data-viz-original]"))}>
  {csv.raw.length.toLocaleString("en-US")}{t("행 · 연결한 열 확인"," rows · Check columns")}
 </button>;
 const columns={
   budget:t("일별 지출 · 채널 또는 캠페인 · 설치 또는 전환","Daily spend · channel or campaign · installs or conversions"),
   experiment:t("그룹별 한 행 · 대조군 여부 · 전환 수 · 참여자 수","One row per group · control flag · conversions · participants"),
   funnel:t("사용자 ID · 이벤트 이름 · 발생 시각","User ID · event name · timestamp")
 }[mode];
 const validate=data=>{
   const store=useAppStore.getState();
   if(store.currentRouteId!==id||store.activeProjectId!==project||store.csvData?.raw!==csv?.raw)
     return t("열린 자료가 바뀌었습니다. 파일을 다시 선택하세요.","The active data changed. Choose the file again.");
   if(mode==="experiment")return validateExperimentImport(data,lang,!!sample);
 };
 function prepared(failed=false){
  const owner=ref.current;
  const raw=useAppStore.getState().csvData?.raw;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(useAppStore.getState().csvData?.raw!==raw||useAppStore.getState().currentRouteId!==id)return;
    if([...document.querySelectorAll('[aria-modal="true"],dialog[open]')].some(el=>el.getClientRects().length))return;
    if(document.activeElement!==document.body&&!owner?.contains(document.activeElement))return;
    if(failed){
     const retry=owner?.querySelector("[data-own-picker]");
     if(retry?.getClientRects().length)retry.focus({preventScroll:true});
     return;
    }
    const form=originalForm();
    if(document.querySelector("[data-analysis][data-source=input]"))return;
    const next=document.querySelector("[data-quick-confirm]")||document.querySelector("[data-map-check]");
    if(next?.getClientRects().length){
     const rect=next.getBoundingClientRect();
     if(rect.top>=0&&rect.bottom<window.innerHeight)next.focus({preventScroll:true});
     else bringIntoView(next);
    }else if(form)bringIntoView(form);
  }));
 }
 return <div ref={ref} className="apIntake" data-topic={mode} data-replace={replacing||undefined}>
   <span><FileSpreadsheet size={18}/>{replacing?t("새 파일을 열면 하루 설치 목표가 초기화됩니다.","Opening a new file clears the daily install goal."):columns}</span>
   <CsvUploader key={project} toolId={id} locale={lang} showToolGuide={false} entryVariant="atlas-quick"
    validateImport={validate} onPrepared={()=>prepared()} onImportFailed={()=>prepared(true)}/>
 </div>
}
