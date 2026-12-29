import {describe,it,expect} from "vitest";
import {getToolGuide} from "@/utils/toolGuide";
import {TOOL_REQUIRED_FIELDS} from "@/utils/csvConstants";
import {buildToolTemplateCsv} from "@/components/ds/csvTemplate";
import {buildCreativeQuickSummary} from "./analysis-results/creativeQuickSummary";
import {reviewCreativeDaily} from "./creativeDailyInput";
const keys=TOOL_REQUIRED_FIELDS["5-6"];
const mapping=Object.fromEntries(keys.map(key=>[key,key]));
const row={date:"2026-01-01",creative_id:"test",channel:"meta",impressions:1000,clicks:50,spend:"10,000",installs:1};
const check=(...raw)=>reviewCreativeDaily({raw,mapping});
describe("daily creative CSV",()=>{
  it.each(["5-6","9-6"])("shares the actual contract and supplies a runnable example for %s",id=>{
    for(const locale of ["ko","en"]){
      const guide=getToolGuide(id,locale);
      expect(guide.needs.filter(item=>item.required).map(item=>item.col)).toEqual(keys);
      expect(buildToolTemplateCsv(id).trim().split("\r\n")).toHaveLength(1);
      for(const csv of [guide.example,buildToolTemplateCsv(id,"practice")]){
        const [head,...lines]=csv.trim().split(/\r?\n/);
        const raw=lines.map(line=>Object.fromEntries(line.split(",").map((val,i)=>[head.split(",")[i],val])));
        expect(check(...raw)).toMatchObject({demo:true});
        expect(check(...raw,row).error).toContain("EXAMPLE");
      }
    }
  });
  it.each([["clicks"," "],["clicks","abc"],["clicks","10%"],["clicks",1001],["clicks",4.5],["impressions",-1],
    ["date","2026-02-30"],["date","2026-01"],["channel"," "],["creative_id",""],["spend","1,00"],["installs",""]])("rejects %s = '%s' before computing", (key,value)=>{
    const data={raw:[{...row,[key]:value}],mapping};
    for(const lang of ["ko","en"]) expect(reviewCreativeDaily(data,lang).error).toContain(key);
    expect(buildCreativeQuickSummary(data).available).toBe(false);
  });
  it("keeps real zeros, normalized dates and distinct channels",()=>{
    expect(check({...row,clicks:"0"}).rows[0]).toMatchObject({clicks:0,spend:10000});
    expect(check(row,{...row,date:"2026/1/1",channel:" META "}).error).toContain("2행과 3행");
    expect(check(row,{...row,channel:"google"}).rows).toHaveLength(2);
    expect(check(row,{...row,date:"2026-01-03"}).error).toContain("2026-01-01 → 2026-01-03");
    expect(check({...row,date:"2026-01-02"},row).rows).toHaveLength(2);
  });
  it("does not count six days as seven in the quick summary",()=>{
    const raw=Array.from({length:7},(_,i)=>({...row,date:"2026-01-0"+(i+1)}));
    expect(buildCreativeQuickSummary({raw:raw.slice(0,6),mapping}).alertCount).toBe(0);
    expect(buildCreativeQuickSummary({raw,mapping}).alertCount).toBe(1);
  });
});
