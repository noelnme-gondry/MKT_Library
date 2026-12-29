import { afterEach,beforeEach,it,vi,expect } from "vitest";
import {IDBFactory} from "fake-indexeddb";
import {activePro} from "@/test/proEntitlement";
import {useAppStore,persistPartialize} from "./useDataStore";
import {workspaceFileStatus,fileStatusMessage} from "@/lib/workspace-storage/fileStatus";
import {listWorkspaceDatasets} from "@/lib/workspace-storage/datasets";

const state=()=>useAppStore.getState();
const status=()=>workspaceFileStatus(state());
const data=(count="200")=>{
  const headers=["date","holdout_group","numerator","denominator"];
  const rows=[["2026-12-10","exposed",count,"1000"],["2026-12-10","holdout","100","1000"]];
  const text=[headers,...rows].map(row=>row.join(",")).join("\r\n");
  return {headers,raw:rows.map(row=>Object.fromEntries(headers.map((key,i)=>[key,row[i]]))),
    fileName:"private-holdout.csv",mapping:Object.fromEntries(headers.map(h=>[h,h])),
    importSource:"csv",workspaceSource:{kind:"csv",blob:new Blob([text],{type:"text/csv"})}};
};
function resetTab(){
  useAppStore.setState(useAppStore.getInitialState(),true);
  useAppStore.setState({projectsReady:true,projectSwitching:false,decisionPersistenceEnabled:true});
  state().setCurrentRouteId("5-23");
}
beforeEach(()=>{
  vi.stubGlobal("indexedDB",new IDBFactory());
  resetTab();
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});

it("does not infer storage from a switch or from enabling it after an upload",async()=>{
  state().setCsvData(data());
  expect(status()).toBe("session");
  state().setDecisionPersistenceEnabled(false);
  expect(status()).toBe("off");
  expect(state().csvData.raw).toHaveLength(2);
  state().setDecisionPersistenceEnabled(true);
  expect(status()).toBe("session");
  expect(await listWorkspaceDatasets()).toEqual([]);
  expect(JSON.stringify(persistPartialize(state()))).not.toContain("private-holdout");
});

it("matches acknowledged writes, restores without an active plan, and clears both copies on opt out",async()=>{
  useAppStore.setState({entitlement:activePro()});
  state().setCsvData(data());
  expect(status()).toBe("pending");
  await vi.waitFor(()=>expect(status()).toBe("saved"));
  expect(await listWorkspaceDatasets()).toHaveLength(1);
  expect(state().workspaceDatasetSummaries[0]).not.toHaveProperty("sourceBlob");
  resetTab();
  await state().restoreWorkspaceDatasets();
  expect(status()).toBe("saved");
  expect(state().csvData.raw[0].numerator).toBe("200");
  state().setDecisionPersistenceEnabled(false);
  expect(status()).toBe("off");
  expect(state().csvData.workspacePersistedSource).toBeNull();
  await vi.waitFor(async()=>expect(await listWorkspaceDatasets()).toHaveLength(0));
  resetTab();
  await state().restoreWorkspaceDatasets();
  expect(status()).toBe("noFile");
  expect(state().csvData.raw).toHaveLength(0);
});

it("does not promote another file with the same name and row count after a write failure",async()=>{
  useAppStore.setState({entitlement:activePro()});
  state().setCsvData(data());
  await vi.waitFor(()=>expect(status()).toBe("saved"));
  const db=globalThis.indexedDB;
  vi.stubGlobal("indexedDB",undefined);
  state().setCsvData(data("300"));
  expect(status()).toBe("pending");
  await vi.waitFor(()=>expect(status()).toBe("failed"));
  expect(state().csvData.raw[0].numerator).toBe("300");
  vi.stubGlobal("indexedDB",db);
  await state().refreshWorkspaceDatasets();
  expect(status()).toBe("failed");
  expect(await state().persistWorkspaceGroup("incrementality")).toBe(true);
  expect(status()).toBe("saved");
  expect(workspaceFileStatus({...state(),activeProjectId:"another"})).toBe("session");
  resetTab();await state().restoreWorkspaceDatasets();
  expect(state().csvData.raw[0].numerator).toBe("300");
});

it("ignores pending writes invalidated by opt-out and immediate re-enabling",async()=>{
  state().setCsvData(data());
  useAppStore.setState({entitlement:activePro()});
  const writing=state().persistWorkspaceGroup("incrementality");
  expect(status()).toBe("pending");
  state().setDecisionPersistenceEnabled(false);
  state().setDecisionPersistenceEnabled(true);
  expect(await writing).toBe(false);
  expect(status()).toBe("session");
  expect(await listWorkspaceDatasets()).toEqual([]);
});

it.each(["ko","en"])("distinguishes each visible storage state in %s",locale=>{
  const messages=["off","session","failed","saved","pending","clearUnknown","noFile","disabled"].map(k=>fileStatusMessage(k,locale));
  expect(new Set(messages).size).toBe(messages.length);
  expect(messages.every(Boolean)).toBe(true);
  for(const msg of messages.slice(0,3))expect(msg).toMatch(/다시 올려|again/);
});
