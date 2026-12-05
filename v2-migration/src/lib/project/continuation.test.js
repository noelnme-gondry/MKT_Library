// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activePro } from "@/test/proEntitlement";
import { useAppStore } from "@/store/useDataStore";
import { isNewProjectImport, projectContinuationLocked, UNLINKED_PROJECT_ID } from "./continuation";

// 첫 무료 저장 뒤 "그 다음 행동"(다음 CSV를 프로젝트에 넣기)만 유료다(product-ssot §5.1.3).
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("Blob", NodeBlob);
  useAppStore.setState(useAppStore.getInitialState(), true);
});
afterEach(() => { vi.unstubAllGlobals(); });

const saved = { id: "default", name: "Client A", decisions: [{ id: "d1", action: "Cut Meta" }] };
const openSavedProject = (entitlement = null) => useAppStore.setState({
  decisionPersistenceEnabled: true, projectsReady: true, projectSwitching: false,
  projects: [saved], activeProjectId: saved.id, decisionRecords: saved.decisions, entitlement,
});
const csv = (rows = [{ date: "2026-09-08", cost: "70" }], extra = {}) => ({ raw: rows, headers: ["date", "cost"], mapping: { date: "date", cost: "cost" }, fileName: "week2.csv", ...extra });

it("locks only a saved project without Pro", () => {
  const base = { decisionPersistenceEnabled: true, projectsReady: true, projects: [saved], activeProjectId: saved.id, entitlement: null };
  expect(projectContinuationLocked(base)).toBe(true);
  expect(projectContinuationLocked({ ...base, entitlement: activePro() })).toBe(false);
  expect(projectContinuationLocked({ ...base, projects: [] })).toBe(false);
  expect(projectContinuationLocked({ ...base, activeProjectId: UNLINKED_PROJECT_ID })).toBe(false);
  expect(projectContinuationLocked({ ...base, projectsReady: false })).toBe(false);
  expect(projectContinuationLocked({ ...base, projectSwitching: true })).toBe(false);
  expect(projectContinuationLocked({ ...base, decisionPersistenceEnabled: false })).toBe(false);
});

it("treats only a new user file as a new import", () => {
  const raw = [{ date: "2026-09-01" }];
  const state = { csvGroups: { efficiency: { raw } } };
  expect(isNewProjectImport(state, { raw: [{ date: "2026-09-08" }] })).toBe(true);
  // 매핑 편집·통화 선언은 같은 원본 배열을 다시 쓴다.
  expect(isNewProjectImport(state, { raw })).toBe(false);
  expect(isNewProjectImport(state, { raw: [{ a: 1 }], importSource: "demo" })).toBe(false);
  expect(isNewProjectImport(state, { raw: [{ a: 1 }], fileName: "demo_efficiency.csv" })).toBe(false);
  expect(isNewProjectImport(state, { raw: [{ a: 1 }], importSource: "device_storage" })).toBe(false);
  expect(isNewProjectImport(state, { raw: [] })).toBe(false);
});

it("holds the next CSV behind the gate and analyzes it unlinked without deleting records", () => {
  useAppStore.getState().setCurrentRouteId("5-2");
  openSavedProject();
  const next = csv();
  useAppStore.getState().setCsvData(next);
  expect(useAppStore.getState().continuationGate).toBeTruthy();
  expect(useAppStore.getState().csvData.raw).not.toBe(next.raw);

  expect(useAppStore.getState().resolveContinuationGate("unlinked")).toBe(true);
  const state = useAppStore.getState();
  expect(state.continuationGate).toBeNull();
  expect(state.activeProjectId).toBe(UNLINKED_PROJECT_ID);
  expect(state.decisionRecords).toEqual([]);
  expect(state.csvData.raw).toBe(next.raw);
  // 프로젝트 목록(기록 포함)은 그대로다 — 떼어 냈을 뿐 지우지 않는다.
  expect(state.projects).toEqual([saved]);
  // 떼어 낸 뒤에는 더 묻지 않는다.
  useAppStore.getState().setCsvData(csv([{ date: "2026-09-15", cost: "90" }]));
  expect(useAppStore.getState().continuationGate).toBeNull();
});

it("cancel and Pro leave the project and its data as they were", () => {
  useAppStore.getState().setCurrentRouteId("5-2");
  openSavedProject();
  const before = useAppStore.getState().csvData;
  for (const choice of ["cancel", "pro"]) {
    useAppStore.getState().setCsvData(csv());
    expect(useAppStore.getState().resolveContinuationGate(choice)).toBe(false);
    expect(useAppStore.getState().activeProjectId).toBe(saved.id);
    expect(useAppStore.getState().decisionRecords).toEqual(saved.decisions);
    expect(useAppStore.getState().csvData).toBe(before);
  }
});

it("lets Pro, the example data and mapping edits through without a gate", () => {
  useAppStore.getState().setCurrentRouteId("5-2");
  openSavedProject(activePro());
  const paid = csv();
  useAppStore.getState().setCsvData(paid);
  expect(useAppStore.getState().csvData.raw).toBe(paid.raw);

  useAppStore.setState({ entitlement: null });
  useAppStore.getState().setCsvData({ ...useAppStore.getState().csvData, mapping: { date: "date" } });
  expect(useAppStore.getState().continuationGate).toBeNull();
  expect(useAppStore.getState().csvData.mapping).toEqual({ date: "date" });

  const example = csv([{ date: "2026-01-01", cost: "1" }], { importSource: "demo" });
  useAppStore.getState().setCsvData(example);
  expect(useAppStore.getState().continuationGate).toBeNull();
  expect(useAppStore.getState().csvData.raw).toBe(example.raw);
});

it("opens the gate before 'Change CSV' removes the saved project file", async () => {
  useAppStore.getState().setCurrentRouteId("5-2");
  useAppStore.getState().setCsvData(csv());
  const before = useAppStore.getState().csvData;
  openSavedProject();
  expect(await useAppStore.getState().clearCsvGroup()).toBe(false);
  expect(useAppStore.getState().continuationGate).toBeTruthy();
  expect(useAppStore.getState().csvData).toBe(before);
  useAppStore.getState().resolveContinuationGate("cancel");
  expect(useAppStore.getState().csvData).toBe(before);
  // 떼어 내면 같은 동작이 이어진다 — 프로젝트 밖의 빈 업로더가 된다.
  await useAppStore.getState().clearCsvGroup();
  useAppStore.getState().resolveContinuationGate("unlinked");
  await vi.waitFor(() => expect(useAppStore.getState().csvData.raw || []).toEqual([]));
  expect(useAppStore.getState().activeProjectId).toBe(UNLINKED_PROJECT_ID);
  expect(useAppStore.getState().projects).toEqual([saved]);
});
