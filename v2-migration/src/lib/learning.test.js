import { describe, it, expect } from "vitest";
import {
  firstChecks,
  strongestFactors,
  lesson,
  counterfactual,
  customerRows,
  historySignal,
  byWeek,
  trafficBreakdown,
  summaryInput,
  trial,
  reviewDecision,
  fromSheet,
  initialMapping,
} from "./learning";
import { parseDiagnosisCsv } from "./diagnosisImport";
describe("learning through a real report", () => {
  it("keeps the case consistent from ad spend to retained customers", () => {
    const data = lesson(),
      r = data.report;
    expect(r.previous).toMatchObject({ cost: 1400000, result: 100 });
    expect(r.current).toMatchObject({ cost: 1400000, result: 75 });
    expect(r.channels).toHaveLength(2);
    expect(r.channels.map((c) => c.current.cpa)).toEqual([24000, 8000]);
    const mix = counterfactual(r, "브랜드 검색");
    expect(mix.modeled).toBeCloseTo(75);
    expect(mix.paradox).toBe(true);
    expect(mix.restored).toBeCloseTo(125);
    expect(counterfactual(r, "브랜드 검색", 0.5).modeled).toBeCloseTo(116.66667);
    expect(historySignal(byWeek(data)).count).toBe(7);
    expect(byWeek(data, "소셜 피드")).toHaveLength(8);
    expect(customerRows(data, {}).map((c) => c.downstream)).toEqual([30000, 50000]);
    expect(customerRows(data, { 0: ["25", "26"] })[0].invalid).toBe(true);
    const b = r.channels[0];
    const traffic = trafficBreakdown(b.previous, b.current, [1200, 2400, 60000, 150000]);
    expect(traffic.reduce((sum, x) => sum + x.amount, 0)).toBeCloseTo(-6000);
    expect(traffic[1].amount).toBeGreaterThan(0);
    expect(strongestFactors(traffic)).toHaveLength(3);
    expect(strongestFactors([{ amount: 0 }])).toHaveLength(0);
    expect(firstChecks(data).map((x) => x.step)).toEqual([1, 2, 3]);
    expect(firstChecks(data)[1].ad).toEqual("후기 영상");
    expect(trafficBreakdown(b.previous, b.current, ["", 25])).toBeNull();
    expect(r.creative.continuing.find((c) => c.name === "후기 영상").current.result).toBe(8);
    expect(lesson((k, e) => e).report.current.cpa).toBe(r.current.cpa);
  });
  it("accepts pasted summaries with no costs for individual days, holds unavailable outputs", () => {
    const r = summaryInput(
      "매체\t비용1\t성과1\t비용2\t성과2\nA\t800,000\t80\t200000\t25\nB\t600000\t20\t1200000\t50",
      "구매",
      "KRW",
    ).report;
    expect(counterfactual(r).restored).toBeCloseTo(125);
    const simple = summaryInput("500000\t50\n600000\t0", "구매", "KRW");
    expect(simple.report.current.cpa).toBeNull();
    expect(counterfactual(simple.report)).toBeNull();
    expect(historySignal(byWeek(simple))).toBeNull();
    expect(() => summaryInput("A\t23\t4\t\t0")).toThrow();
  });
  it("reads a weekly file without media and rejects a gap", () => {
    const valid = parseDiagnosisCsv("주차,광고비,설치\n2026-11-02,50000,10\n2026-11-09,70000,12");
    expect(fromSheet(valid, initialMapping(valid)).report.current.cost).toBe(70000);
    const invalid = parseDiagnosisCsv("주차,광고비,설치\n2026-11-02,50000,10\n2026-11-16,70000,12");
    expect(() => fromSheet(invalid, initialMapping(invalid))).toThrow();
  });
  it("does not conflate observed review and randomized comparison", () => {
    expect(trial([1000, 150, 500, 50]).added).toBeCloseTo(50);
    expect(trial([50, 60, 200, 45])).toBeNull();
    expect(reviewDecision({ cost: 1400000, result: 75, cpa: 1400000 / 75 }, [1400000, 100]).cpa).toBeCloseTo(-25);
    expect(reviewDecision({ cost: 1400000, result: 75, cpa: 1400000 / 75 }, [1400000, 0]).cpa).toBeNull();
  });
});
