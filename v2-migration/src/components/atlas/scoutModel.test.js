import {describe,it,expect} from "vitest";
import {exampleStory,stages,mainFinding,summaryGap,caseSelection,originTarget} from "./scoutModel";
import {collect} from "./model";

for(const lang of ["ko","en"]){
 const t=(k,e)=>lang==="ko"?k:e;
 describe("From article to evidence "+lang,()=>{
  for(const network of ["meta","google"]){
   it("uses the actual segment for "+network,()=>{
    const {p,ctx,top,view}=exampleStory(network,t);
    const google=network==="google";
    expect(originTarget(p,"/blog/ad-performance-diagnosis").atlas.metric).toBe("cpa");
    expect(originTarget(p,"/blog/ad-creative-testing").atlas.metric).toBe("ctr");
    expect(originTarget(p,"/blog/budget-allocation-tool-guide").atlas.metric).toBe("cost");
    expect(stages(ctx.g).map(v=>v.delta)).toEqual([0,-50,-50]);
    expect(ctx.g.b.cpa).toBe(google?16000:10000);
    expect(top.group.code).toBe(google?"870001":"91101");
    const stage=caseSelection(p,top,t);
    expect(stage.input).toBe(p.parsed);
    expect(stage.segment).toBe(ctx.g.segment);
    expect(!!stage.terms?.terms?.length).toBe(google);
    expect(caseSelection({...p,sampleUpload:false},top,t).terms).toBeUndefined();
    const rows=collect(view).rows;
    const ranked=mainFinding(view,rows,"result");
    if(!google)expect([ranked.all,ranked.loss]).toEqual([true,42]);
    expect(mainFinding(view,[ranked.top],"result").all).toBe(false);
    expect(mainFinding(view,rows.map(row=>({...row,partial:true})),"cpa").top).toBeUndefined();
    expect(mainFinding(view,rows.map(row=>({...row,a:row.b})),"ctr").top).toBeUndefined();
   })
  }
 })
}
it("compares observed totals only and keeps unknown cost out",()=>{
 const rows=[{b:{result:4,cost:4,cpa:1}},{b:{result:1,cost:4,cpa:4}},{b:{result:0,cost:3,cpa:null}}];
 expect(summaryGap(rows)).toMatchObject({equalSpend:true,gap:3});
 expect(summaryGap(rows.slice(1))).toBeNull();
 expect(stages({a:{clicks:0},b:{clicks:4}})).toEqual([]);
});

it("recognizes a measurement-only file without adding columns to it",async()=>{
 const {extraFields}=await import("./metricExtras");
 const headers=["날짜","광고 ID","게재 위치","3초 동영상 조회"];
 const fields=extraFields(headers);
 expect(fields.plays).toBe(headers[3]);
 expect(headers).toHaveLength(4);
 expect(extraFields(["Date","Ad ID","Landing page views"]).landing).toBe("Landing page views");
});
