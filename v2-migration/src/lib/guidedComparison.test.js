import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseDiagnosisCsv, mapDiagnosisData } from "./diagnosisImport";
import {
  creativeChanges,
  funnelReport,
  comparison,
  manualReport,
  tableReport,
  datedReport,
  detailsFor,
  returnCosts,
  sameSpendPath,
} from "./guidedComparison";
describe("guided path", () => {
  it("rejects partial rows, fractions, negative counts and malformed thousands", () => {
    for (const x of ["", "1.3", "-1", "2,10", "클릭"]) expect(manualReport(["100", x, "150", "3"])).toBeNull();
    expect(manualReport(["₩1,000", 2, 0, 0]).current.cpa).toBeNull();
    expect(comparison({ cpa: null }, { cost: 30, result: 0, cpa: null }).target).toBeNull();
    expect(comparison({ cpa: 100 / 11 }, { cost: 100, result: 11, cpa: 100 / 11 }).gap).toBe(0);
  });
  it("separates the effects of volume and conversion rate without requiring spend", () => {
    const r = funnelReport([1000, 100, 1500, 120]);
    expect(r.volume).toBe(50);
    expect(r.conversion).toBe(-30);
    expect(r.points).toBeCloseTo(-2);
    expect(r.volume + r.conversion).toBe(r.y - r.x);
    expect(funnelReport([0, 0, 1500, 120])).toBeNull();
    expect(funnelReport([100, 101, 1500, 120])).toBeNull();
    expect(funnelReport([100, "", 1500, 120])).toBeNull();
  });
  it("uses weighted totals and reconciles contributions", () => {
    const r = tableReport(
      "매체\t비용1\t성과1\t비용2\t성과2\nMeta\t1,000,000\t100\t1300000\t120\nGoogle\t400000\t80\t300000\t75",
    );
    expect(r.current.cpa).toBeCloseTo(1600000 / 195);
    expect(r.pvm.contributions[0].name).toBe("Meta");
    expect(r.pvm.delta).toBeCloseTo(r.current.cpa - r.previous.cpa);
    expect(() => tableReport("Meta,5,4,3,2\nmeta,5,4,3,2")).toThrow();
    expect(() => tableReport("Meta,5,4,3,")).toThrow();
  });
  it("distinguishes demo observations from D7 scenarios", () => {
    const data = parseDiagnosisCsv(readFileSync("public/examples/campaign-diagnosis.csv", "utf8"));
    const { rows, meta } = mapDiagnosisData(data, data.mapping, { source: "example" });
    const report = datedReport(rows, meta);
    const channel = report.channels.find((c) => c.name === "Meta");
    const { previous: a, current: b } = channel;
    expect(creativeChanges(report, "Meta")[0].delta).toBeCloseTo(29.63);
    const other = { campaign: "Unrelated", date: "2026-11-19" };
    const different = { ...report, channels: [{ ...channel, changeReviews: [other, ...channel.changeReviews] }] };
    expect(creativeChanges(different, "Meta")[0].reviewDate).toBe("2026-11-16");
    const unmatched = { ...report, channels: [{ ...channel, changeReviews: [other] }] };
    expect(creativeChanges(unmatched, "Meta")[0].reviewDate).toBeNull();
    expect(sameSpendPath(channel).at(-1)).toMatchObject({ actual: 120, baseline: 130 });
    expect(comparison(a, b).gap).toBe(10);
    expect(detailsFor(rows, report.periods, "Meta").map((p) => p.clicks)).toEqual([2857, 3713]);
    expect(detailsFor(rows, report.periods, "Meta", "Acquisition", "Story").map((p) => p.clicks)).toEqual([840, 840]);
    expect(returnCosts(a, b, [20, 30]).delta).toBeCloseTo(-13.33);
    expect(returnCosts(a, b, [20, 25]).target).toBe(26);
    expect(returnCosts(a, b, [20, 25]).delta).toBeCloseTo(4);
    expect(returnCosts(a, b, [20, 121])).toBeNull();
    expect(() => datedReport(rows.slice(-3), meta)).toThrow();
  });
});
