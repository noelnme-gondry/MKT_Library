import {test,expect} from "vitest";
import {parseAdTable} from "@/lib/adTable";
import {pendingMeta} from "@/lib/metaFirst";
import {exportSnapshot,nextExportPeriod,dailyCandidate} from "./exportModel";
const t=k=>k;
const read=txt=>pendingMeta(parseAdTable(txt),"같은 이름.csv",t);
const snap=txt=>exportSnapshot(read(txt),t);
const mh="Reporting starts,Reporting ends,Campaign name,Results,Result indicator,Amount spent (EUR),Impressions\n";
const m1="2026-03-11,2026-04-09,A,3904,actions:link_click,30.42,50000";
const m2="2026-03-11,2026-04-09,B,4,actions:omni_landing_page_view,3.23,3000";
const gh='Campaign report\n"July 8, 2025 - July 31, 2025"\nCampaign status,Campaign,Campaign type,Currency code,Impr.,Interactions,Cost,Conversions\n';
const ga="Enabled,V,Video,INR,40000,22061,1661.67,0";
const gb="Enabled,B,Demand Gen,INR,30000,5000,904.26,15";
test("campaign objectives stay separate with no blended outcomes",()=>{
 const s=snap(mh+m1+'\n'+m2);
 expect(s.groups.map(g=>g.label)).toEqual(["링크 클릭","랜딩 페이지 조회"]);
 expect(s.totals.cost).toBeCloseTo(33.65);
 expect(s.totals).not.toHaveProperty('result');
 expect(nextExportPeriod(s)).toEqual({start:"2026-03-27",end:"2026-04-09"});
});
test("do not invent results for a blank or assume missing goals",()=>{
 const s=snap(mh+m1.replace("3904,actions:link_click",","));
 expect(s.leading.result).toBeNull();expect(s.leading.cpa).toBeNull();
});
test("duplicate names stay separate but never authorize a name-only join",()=>{
 const s=snap(mh+m1+'\n'+m2.replace(',B,',',A,'));
 expect(s.items.length).toBe(2);
 expect(()=>dailyCandidate(s,s.leading,read(mh+m1),t)).toThrow(/같은 이름/);
 expect(()=>snap(mh+m1+'\n'+m1)).toThrow(/중복/);
});
test("google total and interactions are not billable campaigns and clicks",()=>{
 const s=snap(gh+gb+'\n'+ga+'\nTotal: Account,,,,70000,27061,2565.92,15');
 expect(s.excluded).toBe(1);expect(s.totals.cost).toBeCloseTo(2565.93);
 expect(s.leading).toMatchObject({result:0,clicks:null,cpa:null,cost:1661.67});
 expect(s.totals.ctr).toBeNull();
});
test("Google missing cost and missing conversions have different meanings",()=>{
 const s=snap("Campaign status\tCampaign\tImpr.\tClicks\tConversions\nEnabled\tA\t2097553\t1841\t0");
 expect(s.totals.ctr).toBeCloseTo(.0008777,6);expect(s.leading.cost).toBeNull();
 expect(s.leading.result).toBe(0);
 const v=snap("Campaign status,Campaign,Impr.,Clicks,Cost\nEnabled,V,3706934,1768,242195.29");
 expect(v.missingConversion).toBe(true);expect(v.leading.label).toBe('클릭');expect(v.leading.cpa).toBeCloseTo(136.99);
});
test("mixed currency and malformed amounts block replacement",()=>{
 expect(()=>snap(gh+ga+"\n"+gb.replace("INR","USD"))).toThrow(/통화/);
 expect(()=>snap(gh+ga.replace("1661.67","오류"))).toThrow(/숫자/);
});
