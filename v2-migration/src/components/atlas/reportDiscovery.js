import {stats} from "@/lib/metaFirst";
import {objectiveName} from "@/lib/metaReport";
import {ratio} from "@/lib/guidedComparison";

// Deliberately do not rank reach, engagement, unknown results and sales
// against each other. Prefer a decision metric, then the largest spend.
// This is a descriptive screening rule, not a significance test.
const business=new Set(["구매","잠재 고객","앱 설치","웹사이트 가입 완료"]);
const paid=(row)=>row.cost>0;
const finite=Number.isFinite;
const byCost=(a,b)=>b.cost-a.cost||key(a.anchor).localeCompare(key(b.anchor));
const key=x=>JSON.stringify([x.campaignId||x.campaign,x.channel,x.segment]);

function campaignRows(rows){
 const sets=new Map();
 for(const r of rows){
  const id=key(r);
  if(!sets.has(id))sets.set(id,[]);
  sets.get(id).push(r);
 }
 const units=[];
 for(const parts of sets.values()){
  if(parts.some(x=>x.ambiguous||!finite(x.result)||!finite(x.cost)))continue;
  if(parts.length>1){
   // Only roll up distinct child rows in a single reporting breakdown.
   if(parts.some(x=>!x.ad&&!x.adSet)||parts.some(x=>!!x.ad!==!!parts[0].ad))continue;
   if(new Set(parts.map(x=>x.adId||JSON.stringify([x.adSet,x.ad]))).size!==parts.length)continue;
  }
  const anchor=parts.reduce((a,b)=>a.cost>=b.cost?a:b);
  units.push({...stats(parts),name:anchor.campaign,rows:parts,anchor});
 }
 return units.filter(paid).sort(byCost);
}
function comparePair(a,b){
 if(!a||!b||Math.min(a.result,b.result)<10||Math.min(a.cost,b.cost)<=0)return null;
 // Avoid headlines driven by a single outcome or a rounding tie.
 const robust=(x,y)=>x.cost/(x.result+1)>y.cost/(y.result-1)&&x.cpa>y.cpa*1.01;
 if(a.cost>b.cost*1.001&&a.result+1<b.result&&robust(a,b))return "reversal";
 if(a.cpc>0&&b.cpc>0&&Math.min(a.clicks,b.clicks)>=10){
  if(a.cpc<b.cpc*.99&&robust(a,b))return "cheap";
  if(b.cpc<a.cpc*.99&&robust(b,a))return "cheapPeer";
 }
 if(robust(a,b)||robust(b,a))return "unit";
 return null;
}

export function discoverReport(s){
 const {groups,g,items,leading,missingConversion,missingCost}=s;
 const candidates=[];
 const incomplete=new Map();
 for(const x of items)if(!x.goal&&x.cost>0){
  const k=key(x);
  incomplete.set(k,(incomplete.get(k)||0)+x.cost);
 }
 for(const group of groups){
  if(!group.goal||missingConversion)continue;
  const objective=g?"전환":objectiveName(group.goal,x=>x);
  const linkOnly=objective==="링크 클릭";
  if(!g&&!business.has(objective)&&!linkOnly)continue;
  // Only the explicitly labelled rows belong to this cohort. A material
  // unidentified spend or a potentially reversed ordering blocks the claim.
  const units=campaignRows(group.rows);
  for(const x of units){
   x.unknownCost=incomplete.get(key(x.anchor))||0;
   if(units.some(y=>y!==x&&y.name===x.name))
    x.name+=" · "+[x.anchor.campaignId,x.anchor.segment].filter(Boolean).join(" / ");
  }
  const empty=units.find(x=>x.result===0&&!x.unknownCost);
  if(empty&&!linkOnly){
   const alt=units.find(x=>x.result>0);
   candidates.push({kind:"zero",left:empty,right:alt,group,matched:units.length});
   continue;
  }
  // Match like with like before comparing efficiency. When campaign type
  // or placement differs we can still show spend and explicit zero counts.
  const buckets=new Map();
  for(const u of units){
   const k=JSON.stringify([u.anchor.segment,u.anchor.channel]);
   if(!buckets.has(k))buckets.set(k,[]);
   buckets.get(k).push(u);
  }
  for(const peers of buckets.values()){
   const [a,b]=peers,kind=comparePair(a,b);
   if(!kind)continue;
   if([a,b].some(x=>x.unknownCost>x.cost*.01)||b.unknownCost>0&&b.cost+b.unknownCost>=a.cost)continue;
   const reverse=kind==="cheapPeer"||kind==="unit"&&b.cpa>a.cpa;
   candidates.push({linkOnly,kind:kind==="cheapPeer"?"cheap":kind,left:reverse?b:a,right:reverse?a:b,group,matched:peers.length});
  }
 }
 const top=candidates.sort((a,b)=>Number(!!a.linkOnly)-Number(!!b.linkOnly)||b.left.cost-a.left.cost)[0];
 if(top)return {...top,item:top.left.anchor};
 const zero=items.find(x=>x.result===0&&x.clicks>0&&x.goal&&!missingConversion&&!x.ambiguous);
 if(!g){
  const is=(row,name)=>row.goal&&objectiveName(row.goal,k=>k)===name&&row.result>0;
  const links=items.filter(x=>is(x,"링크 클릭"));
  const visits=items.filter(x=>is(x,"랜딩 페이지 조회"));
  if(links.length===1&&visits.length===1){
   const [link]=links,[visit]=visits;
   const distinct=link.campaignId&&visit.campaignId?link.campaignId!==visit.campaignId:link.campaign!==visit.campaign;
   if(distinct&&!link.ambiguous&&!visit.ambiguous)return {kind:"unlinked",item:link,visit};
  }
 }
 if(missingCost&&zero)return {kind:"noCostZero",item:zero};
 if(missingConversion)return {kind:"noConversions",item:leading};
 const unknown=items.filter(x=>x.result==null&&x.cost>0);
 if(unknown.length&&(unknown.length>=items.length/2||unknown.reduce((sum,x)=>sum+x.cost,0)>=s.totals.cost/10)){
  return {kind:"unknown",count:unknown.length,cost:unknown.reduce((sum,x)=>sum+x.cost,0),item:unknown.reduce((a,b)=>a.cost>=b.cost?a:b)};
 }
 if(missingCost)return {kind:"noCost",item:leading};
 if(groups.length>1)return {kind:"goals",item:leading};
 if(items.some(x=>x.ambiguous))return {kind:"duplicate",item:items.find(x=>x.ambiguous)};
 if(!leading.goal||leading.result==null)return {kind:"missing",item:leading};
 if(!s.totals.cost)return {kind:"noSpend",item:leading};
 if(leading.result===0)return {kind:"empty",item:leading};
 return {kind:items.length>1?"scope":"single",item:leading};
}

// For an already parsed ad report, keep the actual row as the drill target.
// Do not infer a before/after relationship from an unsegmented export.
export function adDiscovery(view,rows){
 const source=view.source;
 if(view.pair||source.isLink||source.groupBy!=="creative"||source.google&&source.level!=="ad")return null;
 if(!source.google&&!business.has(objectiveName(source.key||source.mapping?.result||"",x=>x)))return null;
 const buckets=new Map();
 for(const x of rows){
  if(x.partial||!paid(x.b)||!finite(x.b.result))continue;
  const first=x.rows[0],campaign=first.campaignId||first.campaign;
  if(!campaign||x.rows.some(r=>(r.campaignId||r.campaign)!==campaign))continue;
  const bucket=JSON.stringify([campaign,x.segment]);
  if(!buckets.has(bucket))buckets.set(bucket,[]);
  buckets.get(bucket).push(x);
 }
 const candidates=[];
 for(const list of buckets.values()){
  list.sort((a,b)=>b.b.cost-a.b.cost);
  const [a,b]=list;
  const empty=list.find(x=>x.b.result===0);
  if(empty){candidates.push({kind:"zero",first:empty});continue}
  if(!b)continue;
  const kind=comparePair(a.b,b.b);
  if(!kind)continue;
  const reverse=kind==="cheapPeer"||kind==="unit"&&b.b.cpa>a.b.cpa;
  candidates.push({kind:kind==="cheapPeer"?"cheap":kind,first:reverse?b:a,second:reverse?a:b});
 }
 return candidates.sort((a,b)=>b.first.b.cost-a.first.b.cost)[0]||null;
}

// Weekly reports have real before/after periods. Use those measurements,
// never the two highest-spend campaigns as a proxy for a time series.
export function weeklyDiscovery(view,rows){
 if(!view.pair||view.source.isLink)return null;
 const choices=[];
 for(const row of rows){
  const {a,b}=row;
  if(row.partial||!a||!b||!paid(a)||!paid(b)||!finite(a.result)||!finite(b.result))continue;
  let kind=null;
  if(a.result>=10&&b.result===0)kind="lost";
  else if(a.result>=10&&b.result>=10){
   if(b.cost>a.cost*1.001&&b.result+1<a.result)kind="reversal";
   else if(b.clicks>a.clicks&&a.clicks>0&&b.result+1<a.result)kind="clicks";
   else if(comparePair(b,a)==="cheap")kind="cheap";
   else if(a.result>b.result+1&&b.cost===a.cost&&b.cpa>a.cpa)kind="flat";
  }
  if(kind)choices.push({kind,row,weight:b.cost-b.result*a.cpa});
 }
 return choices.sort((a,b)=>b.weight-a.weight)[0]||null;
}
export function pairMeasures(x){
 return {cost:x.cost,result:x.result,cpm:x.cpm,linkRate:ratio(100*x.result,x.impressions),cpc:x.cpc,cpa:x.cpa,per100:ratio(100*x.result,x.clicks),clicks:x.clicks,impressions:x.impressions};
}
