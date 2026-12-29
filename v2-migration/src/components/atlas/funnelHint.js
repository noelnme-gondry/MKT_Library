import {projectAdvancedRows} from "@/lib/advanced-marketing/input";
import {advancedDefaults} from "@/lib/advanced-marketing/registry";
import {isoDay,timestamp,DAY} from "@/utils/advanced-marketing/commonMath";

// Suggest an observed order only. It is not an assertion of the business funnel
// or that collection was complete on the final event date.
export function funnelHint(data,t){
 const users=new Map(),events=new Set(),ids=new Set(),orders=new Map();
 let latest=-Infinity;
 for(const [index,row] of projectAdvancedRows(data,"5-33").entries()){
  let time;
  try{time=timestamp(row.event_time,"event_time",index+2,{exactTime:true})}
  catch{return {error:t((index+2)+"행 · 시간대를 포함한 발생 시각이 필요해요.","Row "+(index+2)+" · include a timestamp with timezone.")}}
  const key=row.user_id?.trim(),name=row.event_name?.trim(),id=row.event_id?.trim();
  if(!key||!id||!name||ids.has(id))return {error:t((index+2)+"행 · 빈 값이나 중복 이벤트 ID를 확인하세요.","Row "+(index+2)+" · missing value or duplicate event ID.")};
  ids.add(id);events.add(name);latest=Math.max(latest,time);
  if(!users.has(key))users.set(key,[]);
  users.get(key).push({time,name});
 }
 if(events.size<2)return {error:t("퍼널에는 서로 다른 이벤트가 두 개 이상 필요해요.","Include at least two distinct events.")};
 for(const list of users.values()){
  list.sort((a,b)=>a.time-b.time);
  const seen=new Set();
  for(let i=0;i<list.length&&seen.size<8;i++){
   if(list[i].time===list[i+1]?.time||list[i].time===list[i-1]?.time)continue;
   const name=list[i].name;
   if(!/[,\n]/.test(name))seen.add(name);
  }
  if(seen.size<2)continue;
  const path=[...seen].join("\n");
  orders.set(path,(orders.get(path)||0)+1);
 }
 const [path=""]=[...orders].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))[0]||[];
 return {events,users,options:{...advancedDefaults("5-33"),steps:path,observationEnd:isoDay(latest),returnEvent:path.split("\n")[0]}};
}
export function verifyFunnel(hint,options,t){
 if(hint.error)return hint.error;
 const steps=options.steps.split(/[,\n]/).map(x=>x.trim()).filter(Boolean);
 if(steps.length<2||steps.length>8||steps.some(x=>!hint.events.has(x))||new Set(steps).size!==steps.length)
  return t("파일에 있는 이벤트명 2~8개를 중복 없이 순서대로 넣으세요.","Enter 2–8 distinct event names found in the file.");
 const end=Date.parse(options.observationEnd+"T00:00:00Z")+DAY-1;
 if(!Number.isFinite(end))return t("관측 완료일을 확인하세요.","Check the last complete day.");
 for(const list of hint.users.values()){
  const first=list.find(x=>x.name===steps[0]);
  if(first&&first.time+options.windowDays*DAY<=end)return "";
 }
 return t("시작 이벤트 이후 7일을 채운 사용자가 없어요. 더 긴 로그를 받으세요.","No user had 7 days of follow-up. Export a longer window.");
}
