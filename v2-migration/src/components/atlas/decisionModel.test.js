import {describe,it,expect} from "vitest";
import {parseAdTable} from "@/lib/adTable";
import {allowance,priceInput,economics,hookCheck,placementEvidence,queryTest,rental} from "./decisionModel";
import {readOrders,demoOrders,compareOrders,isLedger} from "./returnCohorts";
import {firstLook} from "./firstLookModel";
import {runUserFunnel} from "@/utils/advanced-marketing/eventMath";
import {returnAfterEntry,funnelCase} from "./funnelCase";

const t=a=>a;
describe("Questions from actual demo observations",()=>{
 it("counts returns on exact days among the 7-day drop-offs only",()=>{
  const {rows,groups}=funnelCase();
  expect(rows.map(r=>r.count)).toEqual([100,80,53]);
  expect(groups[2].map(r=>[r.day,r.eligible,r.returned])).toEqual([[1,27,20],[7,27,20],[30,27,21]]);
  expect(groups[1][1].eligible).toBe(20);
 });
 it("replays a different funnel with repeat starts, partial days, and one immature visitor",()=>{
  const mk=(user_id,day,event_name)=>({user_id,event_id:user_id+day+event_name,event_time:"2026-01-"+String(day).padStart(2,"0")+"T08:00:00Z",event_name});
  const events=[mk("a",1,"view"),mk("a",2,"add"),mk("a",3,"view"),mk("a",8,"view"),mk("b",7,"view"),mk("b",8,"add"),mk("c",2,"view"),mk("c",3,"add"),mk("c",4,"pay"),mk("d",10,"view")].reverse();
  const opts={steps:"view,add,pay",windowDays:3,returnEvent:"view",observationEnd:"2026-01-10"};
  const r=runUserFunnel(events,opts);
  const days=returnAfterEntry(events,r,2);
  expect(days.map(d=>[d.returned,d.eligible])).toEqual([[0,2],[1,1],[0,0]]);
  expect(returnAfterEntry(events,r,1)).toBeNull();
  expect(returnAfterEntry(events,{...r,diagnostics:{...r.diagnostics,ambiguousUsers:1}},2)).toBeNull();
 });
 it("keeps the value per outcome explicit and typed by currency",()=>{
  expect(allowance({net:"23000"},"KRW",true).amount).toBeNull();
  expect(allowance({net:"23000",variable:"0"},"KRW",true).amount).toBe(23000);
  expect(allowance({net:"23000",variable:"25,000"},"KRW",true).amount).toBe(-2000);
  expect(allowance({target:"0.99"},"USD",false).amount).toBe(.99);
  expect(allowance({target:"0"},"USD",false).amount).toBeNull();
  for(const x of ["-2","0.001","1e4","1,00,000","abc","30 00"])expect(priceInput(x,"USD")).toBeNaN();
  expect(priceInput("1.20","KRW")).toBeNaN();
 });
 it("does not assume free spend or mix products when a value is missing",()=>{
  expect(economics({result:null,cost:95},2)).toBeNull();
  expect(economics({result:1,cost:95},null)).toMatchObject({status:"unpriced",gap:null});
  expect(economics({result:0,cost:95},2)).toMatchObject({cpa:null,gap:-95});
 });
 for(const [lang,translate] of [["ko",t],["en",(_,b)=>b]]){
  it("uses same-ad margin on Reels and Feed, not another product "+lang,()=>{
   const {top,feed}=firstLook("meta",translate);
   const {items,overall}=placementEvidence([top,feed],allowance(rental,"KRW",true).amount);
   expect(overall).toMatchObject({gap:0,cost:560000,result:70});
   expect(items.map(x=>x.now.gap)).toEqual([-84000,84000]);
   expect(hookCheck(top)).toMatchObject({previous:.4,current:.2,stable:true});
   expect(hookCheck(feed)).toBeNull();
   expect(hookCheck({...top,partial:true})).toBeNull();
   expect(hookCheck({...top,b:{...top.b,result:2}})).toBeNull();
  });
  it("does not turn a zero-conversion search term into the headline test "+lang,()=>{
   const {top,zero,loss}=firstLook("google",translate),original=top.group.rows[0].copy[0];
   const fact=translate("15인치 노트북 수납 가능","Fits a 15 inch laptop");
   expect(queryTest(zero.term,original,fact)).toBeNull();
   expect(queryTest(loss.term,original,fact)).toContain("15");
   expect(queryTest({...loss.term,gap:true},original,fact)).toBeNull();
  });
 }
});
describe("First purchase cohorts",()=>{
 const data=demoOrders(),end="2026-03-31";
 it("keeps all 500 first buyers and attributes mix with fixed rates",()=>{
  const byMonth=readOrders({...data,records:data.records.slice().reverse()},t);
  const {a,b,within,mix,fixed}=compareOrders(byMonth,end,t);
  expect(byMonth.isSample).toBe(true);
  expect([a.n,a.again,b.n,b.again]).toEqual([200,50,300,45]);
  expect([within,fixed]).toEqual([0,.25]);expect(mix).toBeCloseTo(-.1);
  expect(JSON.stringify([...byMonth.values()].flatMap(m=>[...m.values()]))).not.toContain("CASE-");
  expect(()=>compareOrders(byMonth,"2026-03-29",t)).toThrow();
  expect(compareOrders(byMonth,"2026-03-30",t).b.n).toBe(300);
 });
 it("handles UTF8, mixed row order, alternate delimiters, first two orders and 30-day boundary",()=>{
  const input=parseAdTable("\uFEFF회원 ID;주문번호;결제일시\na;1;2026-01-04T08:00:00+09:00\na;3;2026-02-04T08:00:00+09:00\na;2;2026-02-03T08:00:00+09:00\nb;4;2026-02-01T00:00:00Z\nb;5;2026-03-03T00:00:01Z");
  expect(isLedger(input)).toBe(true);
  const {a,b,paired,fixed,sparse}=compareOrders(readOrders(input,t),end,t);
  expect([a.again,b.again,paired,fixed,sparse]).toEqual([1,0,false,null,true]);
 });
 it("requires timestamps and rejects duplicate orders, ambiguous columns, missing ids and ties",()=>{
  const x=data.records[0];
  for(const records of [[],[x,x],[[x[0],"",x[2]]],[[x[0],x[1],"2026-02-30T00:00:00Z"]],[[x[0],x[1],"2026-02-12"]],[x,["another",...x.slice(1)]]])
    expect(()=>readOrders({...data,records},t)).toThrow();
  expect(()=>readOrders({...data,headers:[...data.headers,"회원 ID"]},t)).toThrow();
 });
});
