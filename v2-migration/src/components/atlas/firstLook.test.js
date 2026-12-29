import {describe,it,expect} from "vitest";
import {firstLook} from "./firstLookModel";
import {caseSelection} from "./scoutModel";
import {inspect,probe} from "./model";
import {nextLook} from "./nextLook";

for(const locale of ["ko","en"]){
 const t=(a,b)=>locale==="en"?b:a;
 describe("Homepage evidence "+locale,()=>{
  it("reconciles both creatives, the drop and each selectable placement with the actual analysis",()=>{
   const {p,view,ads,top,feed,lost}=firstLook("meta",t);
   expect([view.pair.a.result,view.pair.b.result,lost]).toEqual([224,182,42]);
   expect(ads.map(({g})=>[g.b.cost,g.a.result,g.b.result])).toEqual([[560000,112,70],[560000,112,112]]);
   for(const {parts,g} of ads){
    for(const w of ["a","b"])expect(parts.reduce((n,x)=>n+x[w].result,0)).toBe(g[w].result);
    for(const row of parts){
     const stage=caseSelection(p,row,t);
     expect(stage.input).toBe(p.parsed);
     const ctx=probe(inspect(p,t).view,row.group,stage.segment,t);
     expect([ctx.g.a.result,ctx.g.b.result]).toEqual([row.a.result,row.b.result]);
    }
   }
   expect([top.segment,top.a.result,top.b.result,top.a.hook,top.b.hook]).toEqual(["Instagram Reels",84,42,0.4,0.2]);
   expect([feed.a.result,feed.b.result,top.b.perClick]).toEqual([28,28,0.1]);
  });
  it("separates spend without conversions from lost conversions in a group-level report",()=>{
   const {stage,zero,loss,p,ctx,queries}=firstLook("google",t);
   expect(stage.input).toBe(p.parsed);
   expect(stage.terms.byAd).toBeFalsy();
   expect(nextLook(ctx,stage).kind).toBe("queries");
   expect(queries).toHaveLength(3);
   for(const row of queries)expect(stage.terms.terms[row.i]).toBe(row.term);
   expect([zero.term.b.clicks,zero.term.b.cost,zero.term.a.result,zero.term.b.result]).toEqual([280,140000,0,0]);
   expect([loss.term.a.result,loss.term.b.result,loss.score]).toEqual([63,21,42]);
   expect(loss.i).not.toBe(zero.i);
   expect(stage.terms.terms[loss.i].term).toBe(t("15인치 노트북 가방","15 inch laptop bag"));
  });
 });
}
