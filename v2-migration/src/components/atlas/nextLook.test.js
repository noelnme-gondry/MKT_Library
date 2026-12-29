import {describe,it,expect} from "vitest";
import {example,collect,inspect,probe} from "./model";
import {nextLook,dayEvidence,termPriority,isSearchScope} from "./nextLook";
import {matchSupplement,supplementColumns} from "./metricExtras";
import {parseAdTable} from "@/lib/adTable";
import {pendingMeta} from "@/lib/metaFirst";

function selected(pending,t){
 const {view}=inspect(pending,t);
 const {group,segment}=collect(view).rows[0];
 return {...probe(view,group,segment,t),pending};
}
for(const lang of ["ko","en"]){
 const t=(a,b)=>lang==="ko"?a:b;
 describe("Contextual drill-down · "+lang,()=>{
  for(const network of ["meta","google"]){
   it(network+" follows the actual selected measurement",()=>{
    const ctx=selected(example(network,t),t);
    const driver=nextLook(ctx,{lens:"cpa"});
    expect(driver.kind).toBe("driver");
    expect(driver.field).toBe("ctr");
    expect(driver.lead.amount).toBe(network==="meta"?5000:8000);
    const follow=nextLook(ctx,{lens:driver.field});
    expect(follow.kind).toBe(network==="meta"?"video":"queries");
    expect(follow.evidence.worse).toBe(7);
    expect(nextLook(ctx,{lens:"perClick"}).kind).toBe("upstream");
    expect(nextLook(ctx,{lens:"cost"}).kind).toBe("deliveryCost");
   });
   it(network+" does not recommend a creative or query for weak comparisons",()=>{
    const ctx=selected(example(network,t),t);
    const check=patch=>nextLook({...ctx,g:{...ctx.g,...patch}},{lens:"ctr"}).kind;
    expect(check({partial:true})).toBe("coverage");
    expect(check({b:{...ctx.g.b,result:0}})).toBe("zero");
    expect(check({b:{...ctx.g.b,cost:0}})).toBe("delivery");
    expect(check({b:{...ctx.g.b,result:3}})).toBe("fragile");
    expect(nextLook({...ctx,proof:{flips:["2026-11-10"]}}).kind).toBe("fragile");
   });
  }
  it("keeps significantly different campaign types separate",()=>{
   const base=selected(example("google",t),t);
   const ctx={...base,g:{...base.g,rows:base.g.rows.map(x=>({...x,campaignType:"Performance Max"}))}};
   expect(isSearchScope(ctx)).toBe(false);
   expect(nextLook(ctx,{lens:"ctr"}).kind).not.toBe("queries");
  });
  it("weights the other days by observed exposure and ignores unknown comparisons",()=>{
   const days=Array.from({length:7},(_,i)=>({a:{clicks:i,impressions:100+i},b:{clicks:0,impressions:60,ctr:0}}));
   const full=dayEvidence(days,"ctr",1);
   expect(full.a.ctr).toBeCloseTo(20/620);
   expect(full.count).toBe(0);
  });
  it("ranks the missing clicks or missing conversions according to the question",()=>{
   const input={terms:[{a:{clicks:90,result:8},b:{clicks:10,result:7}},{a:{clicks:50,result:17},b:{clicks:34,result:3}},{gap:true,a:{clicks:900,result:800},b:{clicks:0,result:0}}]};
   expect(termPriority(input,"ctr").top.i).toBe(0);
   expect(termPriority(input,"perClick").top.i).toBe(1);
   expect(termPriority({...input,clicksOnly:true},"perClick").top.i).toBe(0);
   expect(termPriority({terms:[]},"result").top).toBeUndefined();
  });
  function fixture(){
   const rows=[["Day","Reporting starts","Reporting ends","Account ID","Ad ID","Ad name","Placement","Results","Result indicator","Amount spent (KRW)","Impressions","Link clicks","ThruPlay"]];
   for(let i=0;i<14;i++){
    const day="2026-11-"+String(2+i).padStart(2,"0");
    rows.push([day,day,day,"40001","781","A","Instagram Reels",i<7?12:6,"actions:offsite_conversion.fb_pixel_purchase",60000,4000,i<7?120:60,i<7?400:200]);
   }
   const p=pendingMeta(parseAdTable(rows.map(x=>x.join(",")).join("\n"),lang),"report.csv",t);
   const ctx=selected(p,t);
   const supplement=type=>[supplementColumns(ctx,type,t),...ctx.g.rows.map(x=>[x.date,x.adId,x.segment,type==="video"?x.thru*4:x.clicks*.8])];
   const link=(rows,type="video")=>matchSupplement(ctx,parseAdTable(rows.map(r=>r.join(",")).join("\n"),lang),type,t);
   return {ctx,p,supplement,link};
  }
  it("uses the uploaded metric only, matches by keys, preserves totals, and never reuses a different file",()=>{
   const {p,ctx,supplement,link}=fixture();
   expect(nextLook(ctx,{lens:"ctr"}).kind).toBe("videoFile");
   const [header,...rows]=supplement("video");
   expect(header).toHaveLength(4);
   const add=link([header,...rows.reverse()]);
   expect(add.matched).toBe(14);
   expect(add.checked).toBe(false);
   const loaded={...p,video:{input:p.parsed,values:add.values}};
   const second=selected(loaded,t);
   expect(second.g.a.hook).toBe(.4);
   expect(second.g.b.hook).toBe(.2);
   expect(second.g.a.hold).toBe(.25);
   expect(second.g.b.result).toBe(ctx.g.b.result);
   expect(second.g.b.cost).toBe(ctx.g.b.cost);
   expect(selected({...loaded,parsed:{...p.parsed}},t).g.b.hook).toBeNull();
   const addPage=link(supplement("landing"),"landing");
   const third=selected({...loaded,landing:{input:p.parsed,values:addPage.values}},t);
   expect(third.g.b.arrival).toBe(.8);
   expect(third.g.b.hook).toBe(.2);
  });
  it("rejects incomplete, duplicate, blank, decimal, unknown and foreign data",()=>{
   const {supplement,link}=fixture();
   const rows=supplement("video");
   expect(()=>link(rows.slice(0,-1))).toThrow();
   expect(()=>link([...rows,rows[1]])).toThrow();
   for(const [idx,bad] of [[0,"2026-10-07"],[1,"782"],[2,"Facebook"],[3,""],[3,"7.2"],[3,"–"]]){
    const wrong=rows.map(r=>r.slice());wrong[4][idx]=bad;
    expect(()=>link(wrong)).toThrow();
   }
   expect(()=>link(rows.map((x,i)=>x.concat(i?"40002":"Account ID")))).toThrow();
   expect(()=>link(rows.map((x,i)=>x.concat(i?"DEMO-6723":"Account ID")))).toThrow();
  });
 });
}
