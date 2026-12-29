import {it,describe,expect} from "vitest";
import {chartDays,chartRows,rankRows} from "./visualComparison";
import {inspectMeta} from "./metaReport";
import {firstRead,pendingMeta,practice} from "./metaFirst";
import {queryExample} from "./messageExamples";
import {parseAdTable,googleSource} from "./adTable";
import {candidates} from "./discovery";

for(const lang of ["ko","en"])describe("plot scopes "+lang,()=>{
  const t=(ko,en)=>lang==="ko"?ko:en;
  const load=stage=>{
    const p=practice(stage,t);
    return firstRead(inspectMeta(p.parsed,p,t));
  };
  it("splits the selected item without changing its comparison scope",()=>{
    const data=load("reel");
    const rows=rankRows(chartRows(data,candidates(data)),"result");
    expect(rows).toHaveLength(4);
    const first=rows[0];
    expect([data.pair.a.result,data.pair.b.result,first.group.a.result,first.group.b.result,first.a.result,first.b.result]).toEqual([224,182,112,70,84,42]);
    expect(first.a.hook).toBe(.4);
    expect(first.b.hook).toBe(.2);
    expect(first.a.perClick).toBe(first.b.perClick);
    expect(chartDays(data,first).map(d=>[d.a.result,d.b.result])).toEqual(Array(7).fill([12,6]));
    expect(rows.reduce((n,r)=>n+r.b.result,0)).toBe(data.pair.b.result);
  });
  it("uses query credit, preserves zero, never invents a price",()=>{
    const p=pendingMeta(parseAdTable(queryExample(t),lang),"terms.csv",t,"google");
    const data=firstRead(googleSource(p.parsed,p,t));
    const rows=rankRows(chartRows(data,candidates(data)),"result");
    expect(rows.map(r=>r.b.result)).toEqual([21,31.5,0]);
    expect(rows.at(-1).b.cpa).toBeNull();
    expect(rows[0].a.ctr).toBe(.06);
    expect(rows[0].b.ctr).toBe(.02);
  });
  it("does not present peers as the past",()=>{
    const v=load("basic");
    for(const row of chartRows(v,candidates(v))){
      expect(row.a).toBeNull();
      expect(chartDays(v,row)).toHaveLength(0);
    }
  });
  it("keeps missing placement days unknown",()=>{
    const v=load("reel");
    const groups=candidates(v);
    const date=v.days.at(-1).date;
    groups[0].rows=groups[0].rows.filter(x=>x.date!==date||x.segment!=="Instagram Reels");
    const row=chartRows(v,groups).find(x=>x.segment==="Instagram Reels");
    expect(row.partial).toBe(true);
    expect(chartDays(v,row).at(-1).b.result).toBeNull();
  });
});
