import {googleSource,parseAdTable} from "@/lib/adTable";
import {inspectMeta} from "@/lib/metaReport";
import {pendingMeta, firstRead} from "@/lib/metaFirst";
import {reelExample,practiceWeek} from "@/lib/messageExamples";
import {googleExample} from "@/lib/googleExample";
import {candidates, factorsFor, mainFactor, spendMix} from "@/lib/discovery";
import {prioritize, matchWeek, scopedGroup} from "@/lib/weeklyLoop";
import {evidence} from "@/lib/weeklyReviewPlus";
import {investigateAd} from "@/lib/adAction";
import {filmEvidence, queryEvidence} from "@/lib/messageEvidence";
import {chartRows} from "@/lib/visualComparison";
import {change} from "@/lib/guidedComparison";

function ride(t){
 return {
  campaign:t("접이식 자전거","Folding bike"),name:t("출근길 주행","City ride"),
  peer:t("트렁크 수납","Trunk test"),variant:t("한 컷 접기","One-shot fold"),
  text:t("두 정거장, 자전거로 출근하기","My two-stop bike commute"),
  peerText:t("접어서 트렁크에 쏙","Fold it into the trunk"),
  fact:t("반으로 접히는 프레임","Frame folds in half")
 };
}
export function exampleWeek(google,t){
 return practiceWeek(google,t,google?undefined:ride(t));
}
export function example(network,t){
  if(network==="google")return pendingMeta(parseAdTable(googleExample(t),t("ko","en")),"Google Ads",t,"google");
  const creative=ride(t);
  return {...pendingMeta(parseAdTable(reelExample(t,creative),t("ko","en")),"Meta",t,"reel"),creative};
}
export function inspect(p,t){
 if(!p?.parsed)return null;
 const src=p.parsed.google?googleSource(p.parsed,p,t):inspectMeta(p.parsed,p,t);
 let source=src;
 for(const [slot,keys] of [["video",["plays","thru"]],["landing",["landing"]]]){
  const extra=p[slot];
  if(!extra||extra.input!==p.parsed||extra.values.length!==source.readRecords?.length)continue;
  const names=keys.map(k=>"__atlas_"+k);
  if(names.some(k=>source.headers.includes(k)))continue;
  source={...source,headers:[...source.headers,...names],
    fields:{...source.fields,...Object.fromEntries(keys.map((k,i)=>[k,names[i]]))},
    readRecords:source.readRecords.map((row,i)=>[...row,...extra.values[i]])};
 }
 const v=firstRead(source);
 return {src,view:v?.total.cost!=null&&v.total.result!=null?v:null};
}
export function collect(view){
 const groups=candidates(view);
 const rows=chartRows(view,groups);
 return {groups,rows,focus:prioritize(view,groups).focus};
}
export function probe(view,group,segment,t){
 const factors=factorsFor(group,view.source.isLink);
 const base={view,g:group,lead:mainFactor(factors),factors,proof:evidence(view,group),mix:spendMix(view,group),t};
 const plan=investigateAd(base);
 const parts=chartRows(view,[group]);
 const part=parts.find(d=>d.segment===segment);
 const seg=part?.segment||"";
 const g=seg?{...scopedGroup(view,group,seg),a:part.a,partial:part.partial||scopedGroup(view,group,seg).partial,delta:part.partial?null:change(part.a?.cpa,part.b.cpa)}:group;
 const sub=factorsFor(g,view.source.isLink);
 const lens={...base,g,factors:sub,lead:mainFactor(sub),proof:evidence(view,g)};
 const scoped=seg?investigateAd(lens):plan;
 const split=seg?{items:[{name:seg}],shifted:false}:null;
 const safe={...scoped,split};
 if(seg&&["shared","mix","fragile","stopped","missing"].includes(plan.kind))safe.kind=plan.kind;
 const ctx={...lens,plan:safe};
 const film=filmEvidence(ctx);
 return {...ctx,parts,film,direct:view.source.level==="term"?queryEvidence(ctx):null};
}
export function reviews(view,records,sample){
 return records.filter(r=>r.week&&!!r.demo===!!sample).map(record=>({record,result:matchWeek(record,view)}));
}
