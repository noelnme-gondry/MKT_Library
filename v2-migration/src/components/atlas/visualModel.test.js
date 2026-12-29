import {describe,it,expect} from "vitest";
import {shown,visualModel} from "./visualModel";
import {getNextTools} from "@/lib/toolConnections";
import {publishedToolIds} from "@/lib/routeMap";

function analyze(id,name,rows,params={}){
 return visualModel({id,workbook:{calculationTables:[{name,rows:[[],...rows]}]},...params});
}
describe("Visual projections of V2 results",()=>{
 it("links each public tool to another available analysis",()=>{
  const tools=publishedToolIds();
  expect(tools).toHaveLength(33);
  for(const lang of ["ko","en"])for(const id of tools){
   expect(getNextTools(id,lang).some(n=>tools.includes(n.id)&&n.id!==id&&!!n.href)).toBe(true);
  }
 });
 it("keeps observed zero separate from an empty cell or uncomputed formula",()=>{
  expect(shown(0,"money")).toBe("₩0");
  expect(shown(0.0015,"money","USD")).toBe("$0.0015");
  expect(shown(null)).toBe("—");
  expect(shown(0.000003,"p")).toBe("<0.001");
  const [view]=analyze("5-30","PATHS",[["A",""],["B",0],["C",{formula:"=NA()"}]]);
  expect(view.missing).toBe(2);
  expect(view.rows.map(r=>r.label)).toEqual(["B"]);
 });
 it("uses signed engine change, including a negative prior value",()=>{
  const [v]=visualModel({id:"5-2",visual:{metrics:[{key:"profit",label:"Profit",wow:1.2,prev:-100,recent:20}]}});
  expect(v.rows[0].value).toBe(1.2);
  expect(v.rows[0].details[0][2]).toBe("money");
 });
 it("keeps unequal channel IDs separate even for identical campaign names",()=>{
  const a={key:"X",contribution:-3,mix:1,rate:-4,chKey:"A",cmpKey:"X"};
  const b={...a,contribution:4,chKey:"B"};
  const [top]=visualModel({id:"5-21",visual:{channel:[{...a,key:"A"}],campaigns:[b,a],creatives:[{...b,key:"wrong"},{...a,key:"right"}]}});
  const campaigns=top.rows[0].expand();
  expect(campaigns.rows).toHaveLength(1);
  expect(campaigns.rows[0].expand().rows.map(r=>[r.label,r.value])).toEqual([["right",-3]]);
 });
 it("shows observed daily creative CTR, without drawing a line over missing dates",()=>{
  const dailyInput=[1,1,3].map(day=>({date:"2026-11-0"+day,creative_id:"Q",clicks:day,impressions:20}));
  const [v]=analyze("9-6","CREATIVE_FATIGUE",[["Q",2,0],["R",1,""]],{visual:{dailyInput}});
  const d=v.rows[0].expand();
  expect(d.mode).toBe("bar");
  expect(d.rows.map(r=>r.value)).toEqual([.05,.15]);
  expect(v.missing).toBe(1);
 });
 it("keeps bounds in input units and applies percentage points only in the example",()=>{
  const rows=[["element",-.5,.02,.004,.02,-.7,-.3]];
  const [raw]=analyze("9-1","CONTENT_ELEMENT_EFFECTS",rows);
  expect(raw.unit).toBe("");
  expect(raw.rows[0]).toMatchObject({lo:-.7,hi:-.3,value:-.5});
  expect(analyze("9-1","CONTENT_ELEMENT_EFFECTS",rows,{sample:true})[0].unit).toBe("pp");
 });
 it("does not pool treatment arms",()=>{
  const [view]=analyze("5-4","AB_ARM_OUTPUT",[["A",1,10,0],["B",0,10,.4],["C",0,10,.1]]);
  expect(view.rows.map(r=>r.value)).toEqual([0,.4,.1]);
 });
 it("omits unidentifiable and zero-denominator shares",()=>{
  const views=analyze("5-18-paid-organic","PAID_ORGANIC_WOW",[["w1",10,30],["w2",0,0],["w3",15,null]]);
  expect(views[1].rows.map(r=>r.value)).toEqual([.25]);
 });
 it("keeps the scatter x coordinate next to its selected prediction",()=>{
  const columns=["id","purchases","forecast","actual"].map(key=>({key,label:key,type:key==="id"?"text":"number"}));
  const report={figure:{kind:"scatter",tableId:"customers",label:"actual",value:"forecast"},tables:[{id:"customers",columns,rows:[{id:"item",purchases:3,forecast:2.1,actual:0}]}]};
  const [v]=visualModel({id:"5-35",report});
  expect(v.rows[0].details[0]).toEqual(["actual",0,"number"]);
 });
 it("separates the observed and modeled series from the model components",()=>{
  const rows=[["week","actual","fit","lo","hi","resid","base","paid","trend","sum","fit","gap"],[1,50,48,40,52,2,0,10,38,"","",""]];
  const [view]=visualModel({id:"5-18-mmm",workbook:{calculationTables:[{name:"MMM_WEEKLY_CONTRIBUTION",rows}]}});
  expect(view.rows[0]).toMatchObject({prior:50,value:48,lo:40,hi:52});
  expect(view.rows[0].expand().rows.map(r=>r.value)).toEqual([10,38]);
 });
});
