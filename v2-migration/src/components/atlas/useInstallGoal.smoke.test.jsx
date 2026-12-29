// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useAppStore } from "@/store/useDataStore";
import { useInstallGoal } from "./useInstallGoal";

it("keeps the target through a report visit and isolates files, scope, project and remapping", () => {
  const input = { fileName: "same.csv", raw: [{ cost: 100 }], importSource: "csv" };
  const setup = { csv: input, signature: "same.csv|1|cost", scope: { channels: ["Search"] } };
  const useTestGoal = ({ csv, signature, scope }) => useInstallGoal([1703, 1704], csv, signature, scope, "ko");
  const original = useAppStore.getState().activeProjectId;
  const first = renderHook(useTestGoal, { initialProps: setup });
  act(() => first.result.current.change("1600"));
  first.unmount();
  const next = renderHook(useTestGoal, { initialProps: setup });
  try {
    expect(next.result.current.target).toBe(1600);
    act(() => useAppStore.setState({ activeProjectId: "different-project" }));
    expect(next.result.current.input).toBe("");
    act(() => useAppStore.setState({ activeProjectId: original }));
    next.rerender({ ...setup, signature: "same.csv|1|revenue" });
    expect(next.result.current.input).toBe("");
    next.rerender({ ...setup, scope: { channels: ["Social"] } });
    expect(next.result.current.input).toBe("");
    next.rerender({ ...setup, csv: { ...input, raw: [{ cost: 101 }] } });
    expect(next.result.current.input).toBe("");
    next.rerender({ ...setup, csv: { ...input, importSource: "demo" } });
    expect(next.result.current.target).not.toBe(1600);
    act(() => next.result.current.change("1900"));
    next.rerender({ ...setup, csv: { ...input, raw: [...input.raw] } });
    expect(next.result.current.input).toBe("");
  } finally {
    next.unmount();
    useAppStore.setState({ activeProjectId: original });
  }
});
