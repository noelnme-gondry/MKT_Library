import {describe,expect,it} from "vitest";
import {example,inspect,collect} from "./model";
import {reportSlice} from "./selectionModel";
import {pairedDays,joinSelection,readTable,templateKeys} from "./joinModel";
import {publishedToolIds} from "@/lib/routeMap";
import {directTools} from "./selectionModel";

const t=(kr,en)=>en;
function source(type){
 const p=example(type,t),{view}=inspect(p,t);
 const {group,segment}=collect(view).rows[0];
 return {...reportSlice(p,{input:p.parsed,page:"deep",id:group.id,segment},t),sample:false};
}
const join=(s,id,rows,lookup)=>joinSelection(s,id,rows,lookup,"en");
const creative=s=>s.rows.map((r,i)=>({date:r.date,ad_id:r.adId,creative_id:"clip",installs:String(5+i)}));
const arms=[{is_control:"1",numerator:"100",denominator:"1000"},{is_control:"0",numerator:"120",denominator:"1000"}];

describe("Supplementary exports",()=>{
 it("recognises only whole headers, handles BOM, tab, semicolon and quoted commas",()=>{
  expect(readTable("\uFEFF광고 ID;campaign\r\n00021;\"a,b\"",t)).toEqual([{ad_id:"00021",campaign:"a,b"}]);
  expect(readTable("date\tclicks\r2026-01-01\t0",t)[0].clicks).toBe("0");
  for(const text of ["a,b","\n","a,b\n1","광고 ID,ad_id\n1,2","a,a\n5,4","a,,b\n1,2,3","a,b\n1,2,3"])expect(()=>readTable(text,t)).toThrow();
 });
 it("builds non-duplicate headers for every published supplementary input",()=>{
  for(const id of publishedToolIds().filter(k=>!directTools.includes(k))){
   const keys=templateKeys(id);
   expect(keys.length,id).toBeGreaterThan(2);
   expect(new Set(keys).size).toBe(keys.length);
  }
 });
 for(const type of ["google","meta"]){
  const s=source(type);
  const rows=creative(s);
  const ad_id=s.code;
  it(type+" selects the ad before joining the original spend, not the row order",()=>{
   const before=JSON.stringify(s.rows);
   const res=join(s,"9-6",[...rows].reverse().concat([{...rows[0],ad_id:"other",creative_id:"other"}]));
   expect(res.proof).toMatchObject({matched:14,total:15,filled:14});
   expect(res.raw[0].spend).toBe(s.rows[13].cost);
   expect(res.raw[0].installs).toBe("18");
   expect(res.raw[0].clicks).toBe(s.rows[13].clicks);
   expect(res.raw.reduce((n,v)=>n+v.spend,0)).toBe(s.a.cost+s.b.cost);
   expect(JSON.stringify(s.rows)).toBe(before);
   expect(res.importSource).toBe("csv");expect(res.reportSubset).toBe(true);
  });
  it(type+" rejects the wrong unit, duplicate/missing days, unverifiable account, conflicting totals and invalid installs",()=>{
   for(const patch of [{currency_code:"XXX"},{account_id:"wrong"},{campaign_id:"wrong"},{placement:"wrong"},{date:"2026-02-30"},{installs:""},{installs:"2.1"},{spend:1},{channel:"none"},{clicks:1}]){
    expect(()=>join(s,"9-6",rows.map(x=>({...x,...patch})))).toThrow();
   }
   for(const bad of [rows.slice(1),[...rows,rows[0]],rows.map(x=>({...x,ad_id:"bad"}))])expect(()=>join(s,"9-6",bad)).toThrow();
   for(const guard of [{sample:true},{query:true},{raw:null}])expect(()=>join({...s,...guard},"9-6",rows)).toThrow();
  });
  it(type+" projects observed traffic, keeping a literal zero distinct from missing",()=>{
   const quality=rows.map(x=>({ad_id,date:x.date,invalid_clicks:"0"}));
   const res=join(s,"5-43",quality);
   expect(res.raw[0]).toMatchObject({invalid_clicks:"0",cost:s.rows[0].cost,conversions:s.rows[0].result});
   for(const val of ["","-1","1000000"])expect(()=>join(s,"5-43",quality.map(x=>({...x,invalid_clicks:val})))).toThrow();
  });
  it(type+" supports an ID lookup without multiplying units or inventing assignments",()=>{
   const file=arms.map((r,i)=>({...r,unit_id:"unit"+i}));
   const lookup=file.map(r=>({unit_id:r.unit_id,ad_id}));
   const res=join(s,"5-4",file,[...lookup,lookup[0]]);
   expect(res.proof.keys).toEqual(["unit_id","ad_id"]);
   expect(res.raw).toHaveLength(2);expect(res.raw[0]).not.toHaveProperty("cost");
   expect(join(s,"5-4",arms).proof).toMatchObject({reference:true,confirm:true});
   expect(()=>join(s,"5-4",file,lookup.slice(1))).toThrow();
   expect(()=>join(s,"5-4",file,[...lookup,{...lookup[0],ad_id:"other"}])).toThrow();
   expect(()=>join(s,"5-4",[...file,...file])).toThrow();
   expect(()=>join(s,"5-4",[...file,{is_control:"unknown",numerator:"12",denominator:"1000"}])).toThrow();
  });
  it(type+" only reconciles full weekly windows and never fills zero for absent dates",()=>{
   const key=type==="google"?"google_spend":"meta_spend";
   const file=[s.start,s.pivot].map((week,i)=>({week,signups:100+i,paid_signups:50,[key]:""}));
   const res=join(s,"5-18-paid-organic",file);
   expect(res.raw.map(x=>x[key])).toEqual([s.a.cost,s.b.cost]);
   expect(()=>join(s,"5-18-paid-organic",file.map(x=>({...x,[key]:1000})))).toThrow();
   expect(()=>join(s,"5-18-paid-organic",[...file,file[0]])).toThrow();
  });
 }
 it("routes a valid on/off brand calendar without treating flags as monetary outcomes",()=>{
  const s=source("meta");
  const rows=Array.from({length:50},(_,i)=>({date:new Date(Date.parse(s.end)-(49-i)*86400000).toISOString().slice(0,10),brand_search:100+i,campaign_on:i<30?"off":"on"}));
  expect(join(s,"5-24",rows).raw).toHaveLength(50);
  expect(()=>join(s,"5-24",rows.map(x=>({...x,campaign_on:"?"})))).toThrow();
 });
});

it("compares Apple installs by day without reassigning them to the selected ad",()=>{
 const s=source("meta");
 const panel=s.rows.flatMap((r,i)=>["App Store Search","App Store Browse"].map(store_source=>({store_source,date:r.date,product_page_views:500,installs:i})));
 const data=join(s,"5-27",panel);
 expect(data.proof).toMatchObject({reference:true,confirm:true,filled:0});
 const paired=pairedDays(data);
 expect(paired[0].installs).toBe(0);
 expect(paired.at(-1).installs).toBe(26);
 expect(paired.reduce((a,x)=>a+x.cost,0)).toBe(s.a.cost+s.b.cost);
 expect(pairedDays({...data,raw:panel.slice(2)})[0].installs).toBeUndefined();
 expect(()=>join(s,"5-27",panel.map(r=>({...r,ad_id:s.code})))).toThrow();
});

it("never silently enlarges a selected Google query to all queries",()=>{
 const s={...source("google"),query:true,name:"alpha"};
 expect(()=>join(s,"5-4",arms)).toThrow(/anchor_query/);
 const named=arms.map(r=>({...r,anchor_query:"alpha"}));
 const data=join(s,"5-4",[...named,{...arms[1],anchor_query:"beta"}]);
 expect(data.raw).toEqual(arms);
 expect(data.proof).toMatchObject({matched:2,total:3,keys:["anchor_query"]});
});
