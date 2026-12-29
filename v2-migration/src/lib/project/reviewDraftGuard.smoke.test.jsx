import { afterEach, it, expect, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { confirmReviewExit, useReportDraftGuard, useReviewDraftGuard } from "./reviewDraftGuard";
import { activePro } from "@/test/proEntitlement";
import { IDBFactory } from "fake-indexeddb";
import { createProjectRecord, listProjects } from "./repository";
import { useAppStore } from "@/store/useDataStore";

function Draft({ dirty }) { useReviewDraftGuard(dirty); return null; }
function Report() { useReportDraftGuard(); return null; }
const guarded = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));

it("protects a tab draft separately from a decision and releases only the cleared guard", () => {
  useAppStore.setState(useAppStore.getInitialState(), true);
  const report = render(<Report />);
  expect(guarded()).toBe(false);
  act(() => useAppStore.getState().setReportMeta({ title: "draft" }));
  expect(guarded()).toBe(true);
  expect(confirmReviewExit(useAppStore.getState().activeProjectId)).toBe(true);
  const editor = render(<Draft dirty />);
  editor.unmount();
  expect(guarded()).toBe(true);
  act(() => useAppStore.getState().setReportMeta({ title: "", period: { end: "2024-03-30" } }));
  expect(guarded()).toBe(true);
  act(() => useAppStore.getState().setReportMeta({ period: null }));
  expect(guarded()).toBe(false);
  const decision = render(<Draft dirty />);
  act(() => useAppStore.getState().setReportNote("local"));
  report.unmount();
  expect(guarded()).toBe(true);
  decision.unmount();
  expect(guarded()).toBe(false);
});

it.each(["/weekly-report", "/en/weekly-report"])("protects a note-only switch and does not transfer notes (%s)", async path => {
  window.history.replaceState(null, "", path);
  vi.stubGlobal("indexedDB", new IDBFactory());
  useAppStore.setState(useAppStore.getInitialState(), true);
  await createProjectRecord("b", "Target", activePro());
  useAppStore.setState({ activeProjectId: "a", projectsReady: true });
  const store = useAppStore.getState;
  store().setReportNote("unpublished");
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  expect(await store().switchProject("b")).toBe(false);
  expect(confirm.mock.calls[0][0]).toContain(path.startsWith("/en/") ? "weekly report" : "주간 보고서");
  expect(store().reportDraft.notes[0].text).toBe("unpublished");
  expect(await store().switchProject("b")).toBe(true);
  expect(store().activeProjectId).toBe("b");
  expect(store().reportDraft.notes).toEqual([]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
it.each(["/weekly-review", "/en/weekly-review"])("protects a draft-only switch through the shared store (%s)", async path => {
  window.history.replaceState(null, "", path);
  useAppStore.setState(useAppStore.getInitialState(), true);
  useAppStore.setState({ activeProjectId: "a", projectsReady: true });
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<Draft dirty />);
  expect(await useAppStore.getState().switchProject("b")).toBe(false);
  expect(confirm).toHaveBeenCalledOnce();
  expect(useAppStore.getState().activeProjectId).toBe("a");
});

it("does not create an empty project when the draft owner cancels", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  useAppStore.setState(useAppStore.getInitialState(), true);
  await createProjectRecord("default", "Original", activePro());
  useAppStore.setState({ projectsReady: true, decisionPersistenceEnabled: true, entitlement: activePro() });
  vi.spyOn(window, "confirm").mockReturnValue(false);
  render(<Draft dirty />);
  expect(await useAppStore.getState().createProject("Cancelled")).toEqual({ ok: false, reason: "cancelled" });
  expect((await listProjects()).map(project => project.name)).toEqual(["Original"]);
});
