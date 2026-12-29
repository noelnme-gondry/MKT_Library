import { describe, expect, it } from "vitest";
import { EMPTY_DESIGN, assessCausalDesign, designEvidenceTable, designGuidance } from "./causalDesignEvidence";

const declared = { unit: "person", assignment: "randomized", plannedWindow: "planned", concurrentChanges: "none", independentCounts: "unique" };
describe("declared causal design", () => {
  it.each(["ko","en"])("keeps unanswered questions separate from known limitations (%s)",locale=>{
    const reasons=designGuidance({...declared,unit:"region",assignment:"observational",
      independentCounts:"repeated",plannedWindow:"changed",concurrentChanges:"present"},true,locale);
    expect(reasons.pending).toEqual([]);
    expect(reasons.blocked).toBe(true);
    expect(reasons.reasons).toHaveLength(5);
    expect(reasons.reasons[0]).toMatch(/집단별|cluster-level/);
    const partial=designGuidance({...declared,unit:"time",assignment:""},true,locale);
    expect(partial.pending).toHaveLength(1);
    expect(partial.reasons[0]).toMatch(/시계열|time-series/);
    expect(partial.blocked).toBe(false);
    expect(designGuidance(EMPTY_DESIGN,false,locale).pending).toHaveLength(4);
    expect(designGuidance(declared,true,locale)).toEqual({pending:[],blocked:false,reasons:[]});
    expect(designGuidance({...declared,unit:"device"},true,locale).reasons).toEqual([]);
  });
  it("does not infer randomization or independent units from aggregate counts", () => {
    expect(assessCausalDesign(EMPTY_DESIGN, true).ready).toBe(false);
    expect(assessCausalDesign(declared, true).ready).toBe(true);
    for (const patch of [{ unit: "region" }, { independentCounts: "repeated" }, { assignment: "comparison" }, { plannedWindow: "changed" }, { concurrentChanges: "present" }]) {
      expect(assessCausalDesign({ ...declared, ...patch }, true).ready).toBe(false);
    }
  });
  it("records observational conditions without claiming randomized validity", () => {
    const values = { ...declared, unit: "time", assignment: "observational" };
    expect(assessCausalDesign(values).ready).toBe(true);
    expect(assessCausalDesign(values, true).ready).toBe(false);
    expect(designEvidenceTable(values, true).rows).toContainEqual(["assignment", "observational"]);
    expect(designEvidenceTable(values, true).title).toContain("not independently verified");
  });
});
