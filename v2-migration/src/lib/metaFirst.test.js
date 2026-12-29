import { it, describe, expect } from "vitest";
import { firstRead, practice, practiceCsv, nextExport, pendingMeta, available } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { parseDiagnosisCsv } from "./diagnosisImport";
const en = (a, b) => b;
const ko = (a) => a;
const report = (s, t = ko) => {
  const p = pendingMeta(parseDiagnosisCsv(s), "file.csv", t);
  return inspectMeta(p.parsed, p, t);
};
describe("Meta CSV as the first analysis", () => {
  it.each([
    ["ko", ko],
    ["en", en],
  ])("derives the report stages from the same %s ad totals", (_, t) => {
    const [quick, daily, full] = ["basic", "daily", "full"].map((level) => {
      const p = practice(level, t);
      return firstRead(inspectMeta(p.parsed, p, t));
    });
    for (const v of [quick, daily, full])
      expect(v.total).toMatchObject({ cost: 1750000, result: 252, impressions: 112000 });
    expect(quick.pair).toBeNull();
    expect(quick.groups[0].gap).toBeCloseTo(0.155556);
    expect(quick.groups[0].rest.cpa).toBe(5000);
    expect(quick.total.roas).toBeNull();
    expect(nextExport(quick.source, quick, t)[0].id).toBe("time");
    expect(daily.pair.lead.id).toBe("CTR");
    expect(daily.comparable.length).toBe(7);
    expect(daily.pair.delta).toBeCloseTo(25);
    expect(nextExport(daily.source, daily, t)[0].id).toBe("landing");
    expect(full.pair.a).toMatchObject({ roas: 4.8, average: 30000, arrival: 0.9 });
    expect(full.pair.b).toMatchObject({ roas: 5.76, average: 45000, arrival: 0.7 });
    expect(available(full.source)).toContain("landing");
    expect(nextExport(full.source, full, t)[0].id).toBe("repeat");
  });
  it("keeps a raw single campaign useful without clicks or another file", () => {
    const csv =
      "Reporting starts,Reporting ends,Ad name,Results,Result indicator,Amount spent (INR),Impressions,Reach,Clicks (all)\n2026-07-02,2026-07-31,A,10,actions:leadgen.other,382.99,6143,4677,653";
    const v = firstRead(report(csv));
    expect(v.total).toMatchObject({ ctr: null, clicks: null, reach: 4677 });
    expect(v.total.frequency).toBeCloseTo(1.31);
    expect(v.total.cpm).toBeCloseTo(62.35);
    expect(v.total.cpa).toBeCloseTo(38.299);
    expect(v.days).toEqual([]);
    expect(nextExport(v.source, v)[0].columns).toContain("링크 클릭");
  });
  it("does not merge same-name ad IDs, sum reach, or average row-level ratios", () => {
    const v = firstRead(
      report(
        "보고 시작,보고 종료,광고 ID,광고 이름,구매,지출 금액 (KRW),노출,도달,링크 클릭\n2026-01-01,2026-01-30,1,A,5,500,120,70,60\n2026-01-01,2026-01-30,2,A,0,100,10,9,5",
      ),
    );
    expect(v.groups.length).toBe(2);
    expect(v.total).toMatchObject({ cpa: 120, reach: null, frequency: null, ctr: 0.5 });
    expect(v.zeroSpend).toBe(100);
    expect(v.groups[0].metrics.cpa).toBeNull();
  });
  it("excludes older data from the complete two-week analysis and from spend shares", () => {
    const p = practice("daily");
    const row = [...p.parsed.records[0]];
    row[0] = row[1] = "2026-10-31";
    row[7] = "9000000";
    p.parsed.records.unshift(row);
    const v = firstRead(inspectMeta(p.parsed, p));
    expect(v.total.cost).toBe(1750000);
    expect(v.groups[0].spend).toBeCloseTo(0.6);
  });
  it("does not invent zeros for missing metrics, week pairs for gaps or ROAS across currencies", () => {
    const p = practice("full");
    p.parsed.records[0][5] = "";
    p.parsed.records[0][10] = "";
    const v = firstRead(inspectMeta(p.parsed, p));
    expect(v.pair).toBeNull();
    expect(v.total.arrival).toBeNull();
    expect(v.total.cpa).toBeNull();
    expect(nextExport(v.source, v)[0].id).toBe("result");
    p.parsed.records.splice(0, 2);
    expect(firstRead(inspectMeta(p.parsed, p)).days).toEqual([]);
    expect(firstRead(report(practiceCsv("full").replace("구매 전환값 (KRW)", "구매 전환값 (USD)")))).toBeNull();
  });
  it("identifies only unchanged sample data", () => {
    const p = practice("basic");
    expect(pendingMeta(p.parsed, "other.csv").practice).toBe("basic");
    p.parsed.records[0][3] = "5";
    expect(pendingMeta(p.parsed, "meta-basic.csv").sampleUpload).toBe(false);
  });
});
