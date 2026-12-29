import {factorsFor,mainFactor} from "@/lib/discovery";
import {chartDays} from "@/lib/visualComparison";
import {stats} from "@/lib/metaFirst";


const finite=Number.isFinite;
const lensKey={CTR:"ctr",CVR:"perClick",CPC:"cpc",CPM:"cpm"};
const present=(a,b,k)=>finite(a?.[k])&&finite(b?.[k]);
export const costMeasure=k=>["cpa","cost","cpm","cpc"].includes(k);

export function isSearchScope(ctx){
 const {view:{source:r},g}=ctx;
 if(!r.google)return false;
 if(r.level==="term")return true;
 const types=g.rows.map(x=>x.campaignType?.trim()).filter(Boolean);
 return !types.length||types.every(x=>/^(검색(광고)?|search( network)?)$/i.test(x));
}

// A day is a diagnostic slice, not a replacement for the weekly baseline.
// Aggregate the other six pairs before computing ratios (never average daily CPAs).
export function dayEvidence(days,key,day){
 const flip=costMeasure(key)?1:-1;
 const usable=days.filter(d=>present(d.a,d.b,key));
 const worse=usable.filter(d=>(d.b[key]-d.a[key])*flip>0).length;
 const current=days[day];
 if(!current||days.length!==7)return {worse,count:usable.length};
 const rest=days.filter(x=>x!==current);
 const [a,b]=["a","b"].map(k=>stats(rest.map(x=>x[k])));
 return {worse,count:usable.length,current,a,b};
}

export function nextLook(ctx,stage={}){
 const {g,view,lead,plan,proof,film}=ctx;
 const {a,b}=g,r=view.source;
 const days=view.periods&&!g.partial?chartDays(view,g):[];
 const selected=stage.lens||stage.metric||"result";
 const key=present(a,b,selected)?selected:"result";
 const evidence=dayEvidence(days,key,stage.day);
 const selectedPair=evidence.current;
 const dayLead=selectedPair?mainFactor(factorsFor(selectedPair,r.isLink)):null;
 const field=lensKey[lead?.id];
 const base={key,days,evidence,lead,dayLead,field,selected};
 const pick=(kind,extra={})=>({...base,kind,...extra});
 if(!view.pair||!a||g.partial||r.grain!=="daily"||days.length!==7)return pick("coverage");
 if(plan.kind==="stopped"||!(b.cost>0))return pick("delivery");
 if(!finite(b.result)||!finite(a.result)||b.result===0||a.result===0)return pick("zero");
 if(proof.one||proof.flips?.length||plan.kind==="fragile"||Math.min(a.result,b.result)<10)return pick("fragile");
 if(selectedPair&&!present(selectedPair.a,selectedPair.b,key))return pick("dayGap");
 if(selectedPair&&present(selectedPair.a,selectedPair.b,key)&&present(evidence.a,evidence.b,key)){
  const one=selectedPair.b[key]-selectedPair.a[key],rest=evidence.b[key]-evidence.a[key];
  if(one!==0&&one*rest<=0)return pick("isolated");
 }
 if(key==="cpa"&&dayLead&&lead&&dayLead.id!==lead.id)return pick("differentDriver");
 if((plan.kind==="mix"||plan.kind==="shared")&&["ctr","perClick","result","cpa"].includes(key))return pick("mix");
 if(["cost","impressions","cpm","cpc"].includes(key))return pick("deliveryCost");
 if(key==="result"&&b.result<a.result&&b.cost<a.cost&&b.cpa<=a.cpa)return pick("volume");
 if(key==="cpa"&&field&&lead.amount>0&&b.cpa>a.cpa)return pick("driver");
 if((key==="result"||key==="cpa")&&b.cpa<=a.cpa)return pick("steady");
 if(key==="result"&&field&&["cpm","cpc"].includes(field))return pick("deliveryCost");
 if(key==="result"&&!field)return pick("variance");
 const signal=key==="result"?field:key;
 if(signal==="perClick"||signal==="arrival"){
  if(r.isLink)return pick("deliveryCost");
  if(present(a,b,"arrival"))return pick("arrival");
  if(b.perClick>=a.perClick&&present(a,b,"perClick")&&b.ctr<a.ctr)return pick("upstream");
  const web=/offsite|website|웹사이트|pixel/i.test(r.key||"");
  if(!r.google&&web&&r.groupBy==="creative"&&g.rows.every(x=>x.adId))return pick("landingFile");
  if(isSearchScope(ctx)&&b.perClick<a.perClick)return pick("queries");
  return pick("events");
 }
 if(r.google){
  if(["ctr","clicks"].includes(signal)&&b.clicks>=a.clicks&&b.perClick<a.perClick)return pick("events");
  if(isSearchScope(ctx)&&!(key==="ctr"&&b.ctr>=a.ctr&&r.level!=="term"))return pick("queries");
  return pick("peers");
 }
 if(r.groupBy!=="creative"||!g.rows.every(x=>x.adId))return pick("variance");
 if(["hook","hold"].includes(signal)||present(a,b,"hook")){
  if(!present(a,b,"hold")&&g.rows.every(x=>x.adId))return pick("videoFile");
  return pick("video",{focus:signal==="hold"||film?.kind==="middle"?"hold":"hook"});
 }
 if(present(a,b,"ctr")&&b.ctr>=a.ctr)return pick("peers");

 const videoHint=g.rows.some(x=>x.plays>0||x.thru>0||/reels|릴스|video|동영상/i.test(x.segment||""));
 return pick(videoHint||stage.videoRequested?"videoFile":"peers",{canVideo:true});
}

// Prefer a term with a measured loss on the clicked metric. Never rank
// unavailable dates, mixed attribution or unobserved conversions as zero.
export function termPriority(report,metric){
 const key=["perClick","arrival","result"].includes(metric)&&!report?.clicksOnly?"result":"clicks";
 const score=x=>!x.gap&&present(x.a,x.b,key)?x.a[key]-x.b[key]:-Infinity;
 const rows=(report?.terms||[]).map((term,i)=>({term,i,score:score(term)})).sort((a,b)=>b.score-a.score);
 const top=rows.find(x=>x.score>0);
 return {key,top,rows};
}
