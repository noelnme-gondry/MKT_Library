import {describe,it,expect} from "vitest";
import {example,inspect,collect,probe,reviews} from "./model";
import {planBaseline} from "@/lib/planDraft";
import {practiceWeek} from "@/lib/messageExamples";
import {weeklyReading} from "@/lib/weeklyDecision";

function analyze(network,t) {
  const pending=example(network,t);
  const {view}=inspect(pending,t);
  const {group,segment}=collect(view).rows[0];
  const ctx={...probe(view,group,segment,t),pending,state:{}};
  return {pending,view,ctx,segment};
}

describe("Atlas · V2 report and weekly contracts",()=>{
 for (const lang of ["ko","en"]){
  const t=(ko,en)=>lang==="ko"?ko:en;
  it(lang+" · Meta totals, segments and hook",()=>{
   const {view,ctx}=analyze("meta",t);
   expect([view.pair.a.result,view.pair.b.result]).toEqual([224,182]);
   expect([ctx.g.a.result,ctx.g.b.result]).toEqual([84,42]);
   expect(ctx.film.kind).toBe("hook");
   expect(ctx.factors.reduce((sum,f)=>sum+f.amount,0)).toBeCloseTo(5000);
  });
  for (const network of ["meta","google"]){
   it(lang+" · "+network+" · a peer is not a before/after comparison",()=>{
    const {ctx,segment,view}=analyze(network,t);
    expect(ctx.pending.sampleUpload).toBeTruthy();
    const record=planBaseline(ctx,segment,network==="google"?"ctr":"hook");
    const rows=practiceWeek(view.source.google,t);
    const after={source:{...view.source,start:rows[0].date,end:rows.at(-1).date},historyRows:rows};
    expect(reviews(after,[record],false)).toHaveLength(0);
    const [{result}]=reviews(after,[record],true);
    const variant=result.variants.find(v=>v.adId===(network==="google"?"870003":"91103"));
    expect(variant).toBeDefined();
    const pair=weeklyReading(record,result,variant);
    expect(pair.a.cpa).toBeCloseTo(10000);
    expect(pair.b.cpa).toBeCloseTo(network==="google"?560000/42:6000);
   });
  }
 }
});
