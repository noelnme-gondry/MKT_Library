import {describe,it,expect} from "vitest";
import {funnelHint,verifyFunnel} from "./funnelHint";
const t=(_,en)=>en;
const rows=[["item",1],["cart",2],["buy",4],["item",11]].map(([name,day],i)=>({event_id:"e"+i,user_id:"u",event_name:name,event_time:"2026-06-"+String(day).padStart(2,"0")+"T00:00:00Z"}));
const data=raw=>({raw,mapping:Object.fromEntries(Object.keys(rows[0]).map(k=>[k,k]))});
describe("Observe first, confirm the event path before handing off",()=>{
 it("uses observed event order even for an unsorted file",()=>{
  const hint=funnelHint(data([...rows].reverse()),t);
  expect(hint.options).toMatchObject({steps:"item\ncart\nbuy",observationEnd:"2026-06-11",returnEvent:"item"});
  expect(verifyFunnel(hint,hint.options,t)).toBe("");
  for(const patch of [{observationEnd:"2026-06-07"},{steps:"item,item"},{steps:"item,other"}])
   expect(verifyFunnel(hint,{...hint.options,...patch},t)).toBeTruthy();
 });
 it("does not guess ties, timezone or missing IDs",()=>{
  const same=rows.map(r=>({...r,event_time:rows[0].event_time}));
  expect(funnelHint(data(same),t).options.steps).toBe("");
  for(const patch of [{event_id:""},{event_id:"e1"},{event_time:"2026-01-01"}])
   expect(funnelHint(data([{...rows[0],...patch},...rows.slice(1)]),t).error).toBeTruthy();
 });
});
