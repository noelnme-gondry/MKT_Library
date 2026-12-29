import {chartDays,rankRows} from "@/lib/visualComparison";
import {change} from "@/lib/guidedComparison";
import {parseAdTable} from "@/lib/adTable";
import {queryExample} from "@/lib/messageExamples";
import {queryEvidence} from "@/lib/messageEvidence";
import {termPriority} from "./nextLook";
import {collect,inspect,example,probe} from "./model";

const finite=Number.isFinite;
export function topicMetric(slug){
 if(/ad-performance-diagnosis|cpa|cpi/.test(slug||""))return "cpa";
 if(/creative|hook|click-through/.test(slug||""))return "ctr";
 if(/budget/.test(slug||""))return "cost";
 return "result";
}
export function mainFinding(view,rows,metric,day){
 const selected=day!=null&&view.days[day];
 const segments=selected?rows.map(row=>({...row,...chartDays(view,row)[day]})):rows;
 const cost=["cpa","cost"].includes(metric);
 const score=row=>!row.partial&&finite(row.a?.[metric])&&finite(row.b[metric])?(row.b[metric]-row.a[metric])*(cost?1:-1):-Infinity;
 const list=rankRows(segments,metric);
 if(metric==="ctr")list.sort((l,r)=>score(r)-score(l));
 const base=selected||view.pair;
 const total=base?.a&&finite(base.a.result)&&finite(base.b.result)?base.a.result-base.b.result:null;
 const down=list.filter(x=>score(x)>0);
 const top=down[0];
 const equal=(x,y)=>finite(x)&&finite(y)&&Math.abs(x-y)<1e-7;
 const complete=list.length>0&&list.every(x=>!x.partial&&finite(x.a?.result)&&finite(x.b.result))&&
  ["a","b"].every(key=>equal(list.reduce((sum,g)=>sum+g[key].result,0),base?.[key]?.result));
 const all=metric==="result"&&down.length===1&&complete&&total>0&&equal(score(top),total);
 const narrow=metric==="cpa"&&top&&Math.min(top.a.result,top.b.result)<10;
 const peers=list.filter(x=>x!==top&&finite(score(x)));
 return {list,top,all,narrow,peers,compared:peers.length+(top?1:0),loss:top?score(top):null,selected};
}
export function summaryGap(rows){
 const valid=rows.filter(x=>finite(x.b.cpa)&&x.b.cost>0&&x.b.result>0).sort((x,y)=>y.b.cpa-x.b.cpa);
 const top=valid[0],low=valid.at(-1);
 if(!top||!low||top.b.cpa===low.b.cpa)return null;
 return {top,low,equalSpend:top.b.cost===low.b.cost,gap:low.b.result-top.b.result};
}
export function exampleStory(network,t){
 const p=example(network,t),{view}=inspect(p,t),{rows}=collect(view);
 const top=mainFinding(view,rows,"cpa").top;
 if(!top)return null;
 const ctx=probe(view,top.group,top.segment,t);
 return {ctx,p,top,view};
}
export function stages(g){
 if(!g?.a)return [];
 const fields=["impressions","clicks","result"];
 return fields.map(key=>({key,a:g.a[key],b:g.b[key],delta:change(g.a[key],g.b[key])})).filter(x=>finite(x.delta));
}
export function originTarget(p,origin){
 const k=topicMetric(origin);
 return p?.parsed&&k!=="result"?{atlas:{input:p.parsed,page:"list",metric:k}}:{};
}

// Only the in-product walkthrough can supply practice search rows.
export function caseSelection(p,row,t){
 const stage={input:p.parsed,page:"deep",metric:"cpa",lens:"ctr",id:row.group.id,segment:row.segment};
 if(!p.sampleUpload||p.practice!=="google")return stage;
 const {view}=inspect(p,t);
 const ctx={...probe(view,row.group,row.segment,t),pending:p};
 const series=new Map();
 const report=queryEvidence(ctx,parseAdTable(queryExample(t),t("ko","en")),null,(term,items)=>series.set(term,items));
 if(report.error)return stage;
 return {...stage,terms:{...report,series,verified:true},pick:termPriority(report,"ctr").top?.i??0};
}
