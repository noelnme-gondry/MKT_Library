import {advancedDemoRows,advancedDemoOptions} from "@/lib/advanced-marketing/demo";
import {runUserFunnel} from "@/utils/advanced-marketing/eventMath";

import {DAY,observationEnd,timestamp} from "@/utils/advanced-marketing/commonMath";

// Slice first, then pass the same rows to the existing analyzer. The slice
// is valid only when both edges reconcile to its authoritative funnel.
export function returnAfterEntry(events,report,at){
 const rows=report.tables.find(r=>r.id==="funnel")?.rows;
 if(!rows?.[at]||at<1||report.diagnostics.ambiguousUsers)return null;
 const {windowDays,returnEvent,observationEnd:cutoff}=report.diagnostics;
 const n=rows[at-1].count-rows[at].count;
 if(!n||!windowDays||!returnEvent||!cutoff)return null;
 const steps=rows.map(r=>r.step),end=observationEnd(cutoff),byUser=new Map();
 for(const [i,event] of events.entries()){
  const id=String(event.user_id).trim(),name=String(event.event_name).trim();
  const ms=timestamp(event.event_time,"event_time",i+2,{exactTime:true});
  if(ms>end)continue;
  if(!byUser.has(id))byUser.set(id,[]);
  byUser.get(id).push({name,ms,event});
 }
 const missed=[];
 for(const actions of byUser.values()){
  actions.sort((a,b)=>a.ms-b.ms);
  const start=actions.find(x=>x.name===steps[0]);
  if(!start||start.ms+windowDays*DAY>end)continue;
  let next=1,last=start.ms;
  for(const action of actions){
   if(action.ms>start.ms+windowDays*DAY||next>at)break;
   if(action.ms>last&&action.name===steps[next]){last=action.ms;next++}
  }
  if(next===at)for(const entry of actions)missed.push(entry.event);
 }
 if(!missed.length)return null;
 const sub=runUserFunnel(missed,{steps:steps.join("\n"),windowDays,returnEvent,observationEnd:cutoff});
 const funnel=sub.tables.find(t=>t.id==="funnel").rows;
 if(funnel[0].count!==n||funnel[at-1].count!==n||funnel[at].count||sub.diagnostics.ambiguousUsers)return null;
 return sub.tables.find(t=>t.id==="retention").rows;
}
export function funnelCase(){
 const id="5-33",events=advancedDemoRows(id);
 const report=runUserFunnel(events,advancedDemoOptions(id));
 const rows=report.tables.find(x=>x.id==="funnel").rows;
 return {rows,groups:rows.map((_,at)=>returnAfterEntry(events,report,at))};
}
