// @vitest-environment jsdom
import { it, expect, vi } from "vitest";
import { rememberIncrementality, rememberExperiment, returningAnalysis, projectArrival, markProjectVisit, returnToAnalysis, nextDesignStep } from "./incrementalityReturn";

it("scopes an analysis to its actual upload, project, language and browser history entry",()=>{
  history.replaceState({preserved:true},"","/tools/incrementality");
  const raw=[{group:"private-id"}];
  rememberIncrementality(raw,"a","en",{method:"off",selectedControl:"private-id"},{values:{unit:"geo"},ready:false},false);
  const visit=returningAnalysis(raw,"a","en");
  expect(visit.inputs.method).toBe("off");
  expect(history.state.preserved).toBe(true);
  expect(JSON.stringify(history.state)).not.toContain("private-id");
  expect(returningAnalysis([...raw],"a","en")).toBeNull();
  expect(returningAnalysis(raw,"b","en")).toBeNull();
  expect(returningAnalysis(raw,"a","ko")).toBeNull();
  expect(projectArrival(raw,"a","en")).toBeNull();
  history.pushState({},"","/en/weekly-review#wr-history");
  expect(projectArrival(raw,"b","en")).toBeNull();
  expect(projectArrival(raw,"a","en")).toBe(visit);
  markProjectVisit(visit);
  expect(nextDesignStep(visit,"en")[0]).toContain("assignment");
  expect(nextDesignStep(visit,"en")[0]).not.toContain("comparison unit");
  const back=vi.spyOn(history,"back").mockImplementation(()=>{});
  try {
    returnToAnalysis(visit);
    expect(visit.focusDesign).toBe(true);
    history.pushState({},"","/en/weekly-review#wr-history");
    expect(projectArrival(raw,"a","en")).toBeNull();
    returnToAnalysis(visit);
    expect(back).toHaveBeenCalledTimes(1);
    history.pushState({},"","/tools/incrementality");
    expect(returningAnalysis(raw,"a","en")).toBeNull();
  } finally { back.mockRestore(); }
});

it("limits the CSV design to the original A/B entry, even if another file has the same contents", () => {
  history.replaceState({ retained:true }, "", "/tools/experiment-analysis");
  const raw = [{ arm_id:"private-arm" }];
  const answers = { plannedShare:"50", equivalenceMargin:"1.375", confirmed:true };
  rememberExperiment(raw, "p", "ko", { ...answers, unrelated:"private" }, "no_alarm", true);
  const visit = returningAnalysis(raw, "p", "ko", "5-4");
  expect(visit.inputs).toEqual(answers);
  expect(returningAnalysis([...raw], "p", "ko", "5-4")).toBeNull();
  expect(returningAnalysis(raw, "p2", "ko", "5-4")).toBeNull();
  expect(returningAnalysis(raw, "p", "en", "5-4")).toBeNull();
  expect(returningAnalysis(raw, "p", "ko")).toBeNull();
  expect(JSON.stringify(history.state)).not.toMatch(/plannedShare|1\.375|confirmed|private/);
  expect(nextDesignStep(visit, "ko")[0]).toContain("액션·검토일 정하기");
  history.pushState({}, "", "/weekly-review#wr-history");
  expect(projectArrival(raw, "p2", "ko")).toBeNull();
  expect(projectArrival(raw, "p", "ko")).toBe(visit);
  markProjectVisit(visit);
  history.pushState({}, "", "/tools/experiment-analysis");
  expect(returningAnalysis(raw, "p", "ko", "5-4")).toBeNull();
});

it("distinguishes a recommendation link from a weekly-project visit", () => {
  history.replaceState({}, "", "/en/tools/experiment-analysis");
  const raw = [{ arm_id:"hidden" }];
  rememberExperiment(raw, "p", "en", { plannedShare:"50", equivalenceMargin:"2.5", confirmed:true }, "no_alarm", false, "incrementality");
  expect(returningAnalysis(raw, "p", "en", "5-4").destination).toBe("incrementality");
  expect(returningAnalysis(raw, "other", "en", "5-4")).toBeNull();
  expect(returningAnalysis([...raw], "p", "en", "5-4")).toBeNull();
  history.pushState({}, "", "/en/weekly-review#wr-history");
  expect(projectArrival(raw, "p", "en")).toBeNull();
});
