import { it, describe, expect } from "vitest";
import { firstRead, practice, practiceCsv, pendingMeta } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { parseDiagnosisCsv } from "./diagnosisImport";
import {
  allocation,
  spendMix,
  candidates,
  factorsFor,
  replaceFactor,
  mainFactor,
  weekdays,
  costTarget,
  followUp,
} from "./discovery";
const read = (d) => firstRead(inspectMeta(d.parsed, d));
const csv = (text) => read(pendingMeta(parseDiagnosisCsv(text), "export.csv"));
describe("one report investigation", () => {
  it("uses a leave-one-out peer instead of the blended average", () => {
    const view = read(practice("basic")),
      g = candidates(view)[0];
    expect(g.b.cpa).toBe(9375);
    expect(g.a.cpa).toBe(5000);
    const factors = factorsFor(g, false);
    expect(mainFactor(factors).id).toBe("CPM");
    expect(replaceFactor(g.b, factors[0])).toBeCloseTo(6250);
    expect(costTarget(g.b, 5000)).toMatchObject({ target: 210, gap: 98 });
    expect(costTarget(g.b, 0)).toBeNull();
  });
  it("reconciles planner and factor contributions, isolates the selected ad", () => {
    const v = read(practice("daily")),
      parts = allocation(v),
      g = candidates(v, parts)[0];
    expect(parts.delta).toBeCloseTo(1562.5);
    expect(parts.mix).not.toBe(0);
    const mix = spendMix(v, g);
    expect(mix.moved).toBe(false);
    expect(mix.shift).toBeCloseTo(0);
    expect(mix.within).toBeCloseTo(1562.5);
    expect(spendMix(v, g, 0.5).modeled).toBeCloseTo(122.5);
    expect(parts.mix + parts.rate).toBeCloseTo(parts.delta);
    expect(g.code).toBe("8801");
    expect(g.gap).toBe(210000);
    const f = factorsFor(g, false);
    expect(mainFactor(f).id).toBe("CTR");
    expect(replaceFactor(g.b, f[1])).toBeCloseTo(7500);
    expect(f.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(5000);
    expect(weekdays(v, g).filter((d) => d.delta > 0 && d.without > 0)).toHaveLength(7);
  });
  it("surfaces deterioration masked by offsetting gains even with rising CTR", () => {
    const data = parseDiagnosisCsv(practiceCsv("daily"));
    for (const r of data.records) {
      const bad = r[4] === "8800",
        recent = r[0] >= "2026-11-09";
      r[3] = "same";
      r[5] = recent ? (bad ? "5" : "15") : "10";
      r[7] = "40000";
      r[9] = recent && bad ? "200" : "100";
    }
    const v = read(pendingMeta(data, "test")),
      g = candidates(v)[0];
    expect(v.pair.delta).toBe(0);
    expect(g.code).toBe("8800");
    expect(g.delta).toBe(100);
    expect(mainFactor(factorsFor(g, false)).id).toBe("CVR");
    expect(g.contribution).toBeGreaterThan(0);
  });
  it("does not treat a missing date or zero results as a zero unit cost", () => {
    const d = parseDiagnosisCsv(practiceCsv("daily"));
    d.records.pop();
    for (const r of d.records) if (r[4] === "8801" && r[0] >= "2026-11-09") r[5] = "0";
    const v = read(pendingMeta(d, "test")),
      g = candidates(v).find((x) => x.code === "8801");
    expect(g.b.cpa).toBeNull();
    expect(g.delta).toBeNull();
    expect(weekdays(v, g).at(-1).b.cost).toBeNull();
    expect(factorsFor(g, false)).toHaveLength(0);
  });
  it("matches only the same ID, goal, currency and exact next week", () => {
    const v = read(practice("daily")),
      rec = { check: { ad: "8801", key: v.source.key }, period: { end: "2026-11-08" }, currency: "KRW" };
    expect(followUp(v, rec)).toMatchObject({ result: 42, cost: 525000 });
    for (const patch of [
      { check: { ad: "8801", key: "click" } },
      { currency: "USD" },
      { period: { end: "2026-11-09" } },
      { check: { ad: "bogus", key: v.source.key } },
    ])
      expect(followUp(v, { ...rec, ...patch })).toBeNull();
  });
  it("does not imply purchase CVR for link objectives", () => {
    const v = csv(
      practiceCsv("basic").replaceAll("actions:offsite_conversion.fb_pixel_purchase", "actions:link_click"),
    );
    expect(factorsFor(candidates(v)[0], v.source.isLink).map((x) => x.id)).toEqual(["CPM", "CTR"]);
  });
});
