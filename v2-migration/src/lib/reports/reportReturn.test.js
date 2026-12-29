// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { rememberReportOrigin, restoreReportControl, watchReportReturn } from "./reportReturn";

const block = { toolId: "5-3", inputSignature: "private-input", headline: "private-summary" };
let action;

beforeEach(() => {
  vi.stubGlobal("navigation", undefined);
  vi.stubGlobal("requestAnimationFrame", fn => { fn(); return 1; });
  vi.spyOn(window, "scrollBy").mockImplementation(() => {});
  history.replaceState({ existing: true }, "", "/tools/budget-allocation");
  action = document.createElement("button");
  action.dataset.reportAction = "";
  action.getClientRects = () => [{}];
  document.body.append(action);
});

afterEach(() => {
  window.dispatchEvent(new Event("pointerdown"));
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function travel() {
  rememberReportOrigin(action, block, "ko");
  const origin = history.state;
  expect(origin).toEqual({ existing: true, reportVisit: expect.any(String) });
  expect(JSON.stringify(origin)).not.toMatch(/private|5-3/);
  history.replaceState({}, "", "/weekly-report");
  const leave = watchReportReturn("ko");
  const report = history.state;
  expect(report.reportVisit).not.toBe(origin.reportVisit);
  history.replaceState(origin, "", "/tools/budget-allocation");
  leave();
  return { origin, report };
}

it("does not mark direct report visits, including ordinary links to the same analysis", () => {
  history.replaceState({}, "", "/weekly-report");
  expect(watchReportReturn("ko")).toBeUndefined();
  expect(history.state).toEqual({});
  history.replaceState({}, "", "/tools/budget-allocation");
  restoreReportControl(action, block, "ko");
  expect(document.activeElement).toBe(document.body);
});

it("matches only the same input, tool, language, visible position and history entry", () => {
  const { origin, report } = travel();
  restoreReportControl(action, { ...block, toolId: "9-6" }, "ko");
  restoreReportControl(action, { ...block, inputSignature: "replacement" }, "ko");
  restoreReportControl(action, block, "en");
  const other = action.cloneNode();
  other.getClientRects = () => [{}];
  document.body.append(other);
  restoreReportControl(other, block, "ko");
  expect(document.activeElement).toBe(document.body);
  restoreReportControl(action, block, "ko");
  expect(document.activeElement).toBe(action);
  action.blur();
  history.replaceState(report, "", "/weekly-report");
  const leave = watchReportReturn("ko");
  history.replaceState({ ...origin, reportVisit: "unrelated" }, "", "/tools/budget-allocation");
  leave();
  restoreReportControl(action, block, "ko");
  expect(document.activeElement).toBe(document.body);
});

it.each(["focusin", "pointerdown", "keydown", "wheel", "popstate"])("yields to %s even before the card mounts", type => {
  travel();
  window.dispatchEvent(new Event(type));
  restoreReportControl(action, block, "ko");
  expect(document.activeElement).toBe(document.body);
  expect(window.scrollBy).not.toHaveBeenCalled();
});
