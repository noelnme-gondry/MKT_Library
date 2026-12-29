import {googleSource,parseAdTable} from "@/lib/adTable";
import {inspectMeta} from "@/lib/metaReport";
import {pendingMeta, firstRead, practice} from "@/lib/metaFirst";
import {googleExample} from "@/lib/googleExample";
import {candidates, factorsFor, mainFactor, spendMix} from "@/lib/discovery";
import {prioritize, matchWeek, scopedGroup} from "@/lib/weeklyLoop";
import {evidence} from "@/lib/weeklyReviewPlus";
import {investigateAd} from "@/lib/adAction";
import {filmEvidence, queryEvidence} from "@/lib/messageEvidence";
import {chartRows} from "@/lib/visualComparison";
import {change} from "@/lib/guidedComparison";

export function example(network,t){
  if(network==="google")return pendingMeta(parseAdTable(googleExample(t),t("ko","en")),"Google Ads",t,"google");
  return practice("reel",t);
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
