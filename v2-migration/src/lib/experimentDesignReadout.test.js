import { it, expect } from "vitest";
import { designSummary, experimentDesignReadout } from "./experimentDesignReadout";

const read = (options = {}, counts = {}) => experimentDesignReadout(
  { nA: 1000, nB: 1000, xA: 200, xB: 120, ...counts },
  { plannedShare: "50", equivalenceMargin: "2.5", isDesignConfirmed: true, hasTwoArms: true, ...options },
);

it.each([["", "missing"], ["0", "invalid"], ["-1", "invalid"], ["100", "invalid"], ["Infinity", "invalid"]])("separates invalid and missing values (%s)", (value, status) => {
  const { srm, equivalence } = read({ plannedShare: value, equivalenceMargin: value });
  expect(srm).toEqual({ status });
  expect(equivalence).toEqual({ status });
  for (const locale of ["ko", "en"]) expect(designSummary(status, locale)).toMatch(/미실시|not run/);
});
it("reports the actual interval only for an eligible test", () => {
  const { srm, equivalence } = read();
  expect(srm).toMatchObject({ status: "no_alarm", share: .5 });
  expect(srm.pValue).toBeCloseTo(1, 6);
  expect(equivalence).toMatchObject({ status: "not_established", margin: 2.5 });
  expect(equivalence.lowerPp.toFixed(3)).toBe("-10.681");
  expect(equivalence.upperPp.toFixed(3)).toBe("-5.319");
  expect(read({ equivalenceMargin:"12" }).equivalence.status).toBe("within_margin");
  expect(read({}, { xA: 0 }).equivalence.status).toBe("insufficient");
  expect(read({ plannedShare:"90" }).equivalence.status).toBe("unconfirmed");
  expect(read({ isDesignConfirmed:false }).srm.status).toBe("unconfirmed");
  expect(read({ plannedShare:"50.25" }).srm.share).toBe(.5025);
});
it("omits even stale design answers for a pooled multi-arm comparison", () => {
  expect(read({ hasTwoArms:false })).toEqual({ srm:{status:"not_applicable"}, equivalence:{status:"not_applicable"} });
});
