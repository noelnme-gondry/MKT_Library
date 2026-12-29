import {describe,it,expect} from "vitest";
import {example,inspect,collect,probe} from "./model";
import {reportSlice,transfer,termSlice,adTrend,matchVideo} from "./selectionModel";
import {parseAdTable} from "@/lib/adTable";
import {queryExample} from "@/lib/messageExamples";
import {queryEvidence} from "@/lib/messageEvidence";

for(const lang of ["ko","en"]){
 const t=(ko,en)=>lang==="ko"?ko:en;
 function sample(type){
  const p=example(type,t),{view}=inspect(p,t);
  const {group,segment}=collect(view).rows[0];
  const stage={input:p.parsed,page:"deep",id:group.id,segment};
  return {p,stage,view,ctx:probe(view,group,segment,t),s:reportSlice(p,stage,t)};
 }
 describe(lang+" • scope from the current report",()=>{
  for(const type of ["meta","google"]){
   it(type+" keeps selected rows, dates and outcome units",()=>{
    const {p,s,stage}=sample(type);
    expect(s.raw).toHaveLength(14);
    expect(s.raw.every(r=>r.creative_id===s.code&&!Object.hasOwn(r,"installs"))).toBe(true);
    expect(s.raw.filter(x=>x.date>=s.pivot).reduce((a,x)=>a+x.actions,0)).toBe(type==="meta"?42:35);
    expect(s.days[0].date).toBe(s.pivot);
    expect(s.b.cpa).toBe(type==="meta"?10000:16000);
    expect(adTrend(s).alertCount).toBe(1);
    expect(transfer(s,"5-2",lang).importSource).toBe("demo");
    expect(transfer({...s,sample:false},"5-21",lang).importSource).toBe("csv");
    expect(transfer(s,"5-23",lang)).toBeNull();
    expect(transfer(s,"5-3",lang)).toBeNull();
    expect(transfer(s,"5-25",lang)).toBeNull();
    expect(reportSlice(p,{...stage,segment:"unknown"},t).raw).toBeUndefined();
    expect(reportSlice(p,{...stage,id:"gone"},t).raw).toBeUndefined();
    expect(reportSlice(p,{...stage,segment:""},t).b.result).toBeGreaterThan(s.b.result);
   });
  }
  it("validates scope and protects observed totals for supplemental video",()=>{
   const {view,p}=sample("meta");
   const rows=[...view.historyRows].reverse();
   const values=matchVideo(view,{...view,historyRows:rows},t);
   expect(values[0][0]).toBe(String(view.historyRows[0].plays));
   const v=inspect({...p,video:{input:p.parsed,values}},t).view;
   expect(v.pair.b).toEqual(view.pair.b);
   for(const patch of [{cost:-1},{adId:"different"},{plays:null},{segment:"invalid"}]){
    expect(()=>matchVideo(view,{...view,historyRows:[{...rows[0],...patch},...rows.slice(1)]},t)).toThrow();
   }
   expect(()=>matchVideo(view,{...view,source:{...view.source,account:"other"}},t)).toThrow();
  });
  it("keeps terms separate from ads, confirmation and missing days block transfer",()=>{
   const {s,ctx}=sample("google"),series=new Map();
   const report={...queryEvidence(ctx,parseAdTable(queryExample(t),lang),null,(key,rows)=>series.set(key,rows)),series};
   const x=report.terms[0];
   expect(termSlice(s,{...report,requiresCheck:true},x,t)).toBeNull();
   const slice=termSlice(s,{...report,verified:true},x,t);
   expect(slice.b.clicks).toBe(x.b.clicks);
   expect(slice.raw).toHaveLength(14);
   expect(slice.days[0].date).toEqual(s.days[0].date);
   expect(slice.code).not.toEqual(s.code);
   expect(termSlice(s,{...report,verified:true},{...x,gap:true},t)).toBeNull();
  });
 });
}

it("parses mixed CRLF and LF without joining records or splitting quoted titles",()=>{
 const csv='Day,Campaign,Ad group,Ad ID,Headline 1,Currency code,Cost,Impressions,Clicks,Conversions\r\n2026-11-02,A,G,870001,"Blue, bag",KRW,1000,50,5,1\r\n2026-11-03,A,G,870001,Blue,KRW,1000,50,6,2\n2026-11-04,A,G,870001,Blue,KRW,2000,50,5,0\r\n';
 const {records}=parseAdTable(csv,"en");
 expect(records).toHaveLength(3);
 expect(records.map(x=>x.at(-1))).toEqual(["1","2","0"]);
 expect(records[0][4]).toBe("Blue, bag");
});
