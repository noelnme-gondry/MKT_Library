import {describe,it,expect} from "vitest";
import {parseAdTable} from "@/lib/adTable";
import {stats} from "@/lib/metaFirst";
import {exportSnapshot} from "./exportModel";
import {publicCase} from "./publicCases";
import {discoverReport,pairMeasures,weeklyDiscovery,adDiscovery} from "./reportDiscovery";

const t=(a)=>a;
const snapshot=txt=>exportSnapshot({parsed:parseAdTable(txt)},t);
const meta=(...rows)=>snapshot([
 "보고 시작,보고 종료,캠페인 이름,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭,기여 설정",
 ...rows.map(r=>"2026-04-01,2026-04-30,"+r)
].join("\n"));
const a="봄,25,actions:offsite_conversion.fb_pixel_purchase,700000,50000,1400,7d_click";
const b="가을,51,actions:offsite_conversion.fb_pixel_purchase,550000,50000,900,7d_click";
const ga=(...rows)=>snapshot(["Campaign status,Campaign,Campaign type,Currency code,Impr.,Clicks,Cost,Conversions",...rows].join("\n"));
const c="Enabled,X,Search,USD,11000,350,100,15";
const d="Enabled,Y,Search,USD,10000,140,100,32";
describe("Period exports · result selection",()=>{
 for(const translate of [t,(_,en)=>en]){
  it("uses identical metrics for both public examples in either language",()=>{
   const m=discoverReport(publicCase("meta",translate));
   expect(m.kind).toBe("reversal");expect(m.right.unknownCost).toBe(1.8);
   expect([m.matched,m.left.cost,m.right.cost,m.right.result-m.left.result]).toEqual([9,740.69,603.04,108]);
   expect(m.left.cpa/m.right.cpa).toBeCloseTo(2.18,2);
   expect(pairMeasures(m.right).per100).toBeCloseTo(1.27,2);
   const s=publicCase("google",translate),g=discoverReport(s);
   expect(g.kind).toBe("zero");
   expect(g.left.cost/s.totals.cost).toBeCloseTo(.648,3);
   expect(g.right.result).toBe(15);
   expect(pairMeasures(g.left).per100).toBeNull();
  });
 }
 it("finds a different reversal, preserving the real row after a reorder",()=>{
  for(const rows of [[a,b],[b,a]]){
   const s=meta(...rows),r=discoverReport(s);
   expect(r.kind).toBe("reversal");
   expect(r.item).toBe(s.items[rows.indexOf(a)]);
   expect(r.left.impressions).toBe(50000);
   expect(r.right.result-r.left.result).toBe(26);
  }
 });
 it("compares cheap traffic with expensive outcomes, including fractional Google conversions",()=>{
  const r=discoverReport(ga(c.replace(",15",",15.5"),d));
  expect(r.kind).toBe("cheap");
  expect(r.left.name).toBe("X");
  expect(r.left.result).toBe(15.5);
  expect(r.left.cpa).toBeGreaterThan(r.right.cpa);
  expect(r.left.cpc).toBeLessThan(r.right.cpc);
 });
 it("does not imply equivalence across objective, campaign type, attribution or segments",()=>{
  expect(discoverReport(meta(a,b.replace("7d_click","1d_click"))).left).toBeUndefined();
  expect(discoverReport(meta(a,b.replace("fb_pixel_purchase","fb_pixel_lead"))).left).toBeUndefined();
  expect(discoverReport(ga(c,d.replace("Search","Video"))).left).toBeUndefined();
  const s=meta(a,b);s.items[0].segment="Feed";
  expect(discoverReport(s).left).toBeUndefined();
 });
 it("does not add unique reach or rank sparse or near-tie pairs",()=>{
  expect(discoverReport(meta(...[a,b].map(x=>x.replace(/actions:[^,]+/,"reach")))).left).toBeUndefined();
  expect(discoverReport(meta(a.replace(",25,",",9,"),b)).left).toBeUndefined();
  expect(discoverReport(meta(a,a.replace("봄,25","다른,26"))).left).toBeUndefined();
 });
 it("keeps an explicit zero distinct from blank and missing conversions",()=>{
  expect(discoverReport(ga(c.replace(/15$/,"0"),d)).kind).toBe("zero");
  expect(discoverReport(ga(c.replace(/15$/,""),d)).kind).toBe("unknown");
  expect(discoverReport(snapshot("Campaign status,Campaign,Impr.,Clicks,Cost\nEnabled,A,100,24,12")).kind).toBe("noConversions");
  expect(discoverReport(snapshot("Campaign status,Campaign,Impr.,Clicks,Conversions\nEnabled,A,100,24,0")).kind).toBe("noCostZero");
 });
 it("does not build a click-to-page funnel across campaigns",()=>{
  const r=discoverReport(meta("가,123,actions:link_click,450,5000,,1d_click","나,77,actions:omni_landing_page_view,800,9000,,1d_click"));
  expect(r.kind).toBe("unlinked");expect(r.visit.result).toBe(77);
  expect(r.left).toBeUndefined();
 });
 it("compares only rows tagged with the objective and flags excluded spend",()=>{
  const file=amount=>snapshot(["Reporting starts,Reporting ends,Campaign name,Ad name,Results,Result type,Amount spent (USD)",
   "2026-06-01,2026-06-30,A,A1,25,Website purchases,700000",
   "2026-06-01,2026-06-30,B,B1,51,Website purchases,550000",
   "2026-06-01,2026-06-30,B,B2,,,"+amount].join("\n"));
  const x=discoverReport(file(500));
  expect(x.right.cost).toBe(550000);
  expect(x.right.unknownCost).toBe(500);
  expect(discoverReport(file(180000)).left).toBeUndefined();
 });
 it("keeps repeated names separate and ignores ambiguous children",()=>{
  expect(discoverReport(meta(a,b.replace("가을","봄"))).kind).toBe("duplicate");
  const s=meta(a,b);
  const dup={...s.items[0],cost:900};
  for(const r of [s.items[0],dup])r.ad="same";
  s.groups[0].rows.push(dup);
  expect(discoverReport(s).left).toBeUndefined();
 });
});
describe("Ad report · actual drill targets",()=>{
 const point=(cost,result,clicks)=>stats([{cost,result,clicks}]);
 const x={a:point(100,20,50),b:point(100,10,100),rows:[{campaign:"A"}]};
 const y={a:point(200,40,60),b:point(90,60,120),rows:[{campaign:"A"}]};
 const view={pair:{},source:{}};
 it("screens same-campaign ad totals without turning them into trends",()=>{
  const ad={source:{groupBy:"creative",key:"Website purchases"}};
  expect(adDiscovery(ad,[y,x])).toMatchObject({kind:"reversal",first:x,second:y});
  expect(adDiscovery(ad,[y,{...x,rows:[{campaign:"B"}]}])).toBeNull();
  expect(adDiscovery(ad,[x,{...y,b:point(90,0,120)}]).kind).toBe("zero");
 });
 it("keeps the selected weekly row and requires a comparable window",()=>{
  expect(weeklyDiscovery(view,[y,x])).toMatchObject({kind:"clicks",row:x});
  expect(weeklyDiscovery(view,[{...x,partial:true}])).toBeNull();
  expect(weeklyDiscovery({...view,pair:null},[x])).toBeNull();
  expect(weeklyDiscovery(view,[{...x,b:point(40,0,30)}]).kind).toBe("lost");
  expect(weeklyDiscovery(view,[{...x,b:point(40,null,30)}])).toBeNull();
  expect(weeklyDiscovery(view,[{...x,b:point(120,12,40)}]).kind).toBe("reversal");
 });
});
