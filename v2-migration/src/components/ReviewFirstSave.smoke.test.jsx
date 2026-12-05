// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ReviewSaveDialog from "./ReviewSaveDialog";
import { useAppStore } from "@/store/useDataStore";
import { refreshAccount, accountRequest } from "@/lib/account/accountClient";
import { listProjects, readProject } from "@/lib/project/repository";
import { listWorkspaceDatasets } from "@/lib/workspace-storage/datasets";
vi.mock("@/lib/account/accountClient", () => ({ refreshAccount: vi.fn(), accountRequest: vi.fn() }));
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("Blob", NodeBlob);
  useAppStore.setState(useAppStore.getInitialState(), true);
  vi.clearAllMocks();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it.each(["ko", "en"])("saves the first review free and records the use only after the device save (%s)", async locale => {
  const en = locale === "en";
  const session = { enabled: true, account: { id: "account", email: "test@example.com", starterAvailable: true }, entitlement: null };
  refreshAccount.mockImplementation(async () => session);
  accountRequest.mockResolvedValue({ starterAvailable: false, consumed: true, entitlement: null });
  const state = useAppStore.getState();
  state.setCurrentRouteId("5-2");
  state.setCsvData({ raw: [{ date: "2026-09-01", cost: "50", secret: "private-row" }], headers: ["date", "cost"], mapping: { date: "date", cost: "cost" }, fileName: "private-file.csv", workspaceSource: { blob: new Blob(["date,cost\r\n2026-09-01,50"]), kind: "csv" } });
  const onSaved = vi.fn();
  render(<ReviewSaveDialog locale={locale} record={{ toolId: "5-2", action: "Review budget", raw: [{ secret: "private-row" }] }} onSaved={onSaved} onClose={vi.fn()} />);
  await screen.findByText(en ? "This first save is free" : "이번 첫 저장은 무료입니다");
  fireEvent.change(screen.getByRole("textbox", { name: en ? "Project name" : "프로젝트 이름" }), { target: { value: "Client A" } });
  const save = screen.getByRole("button", { name: en ? "Create project and save free" : "프로젝트 만들고 무료로 저장" });
  expect(save.disabled).toBe(false);
  expect(accountRequest).not.toHaveBeenCalled();
  expect(await listProjects()).toEqual([]);
  fireEvent.click(save);
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  await waitFor(() => expect(accountRequest).toHaveBeenCalledWith("starter", { method: "POST" }));
  expect(accountRequest).toHaveBeenCalledOnce();
  expect((await readProject("default")).decisions[0].action).toBe("Review budget");
  expect((await listWorkspaceDatasets())[0].fileName).toBe("private-file.csv");
  // 쓰기 권한은 그 저장 하나뿐 — 저장이 끝나면 Pro가 남지 않는다.
  expect(useAppStore.getState().entitlement).toBeNull();
  expect(localStorage.getItem("gop:starter-pending:account")).toBeNull();
});

it("keeps the first save pending in this browser when the server cannot record it", async () => {
  const session = { enabled: true, account: { id: "account", email: "test@example.com", starterAvailable: true }, entitlement: null };
  refreshAccount.mockImplementation(async () => session);
  accountRequest.mockRejectedValue(new Error("NETWORK"));
  useAppStore.getState().setCurrentRouteId("5-2");
  const onSaved = vi.fn();
  render(<ReviewSaveDialog record={{ toolId: "5-2", action: "Review budget" }} onSaved={onSaved} onClose={vi.fn()} />);
  await screen.findByText("이번 첫 저장은 무료입니다");
  fireEvent.change(screen.getByRole("textbox", { name: "프로젝트 이름" }), { target: { value: "Client A" } });
  fireEvent.click(screen.getByRole("button", { name: "프로젝트 만들고 무료로 저장" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  await waitFor(() => expect(localStorage.getItem("gop:starter-pending:account")).toBe("1"));
  localStorage.removeItem("gop:starter-pending:account");
});

it("asks for Pro once the first save is used and never invokes an update callback", async () => {
  refreshAccount.mockResolvedValue({ enabled: true, account: { id: "account", email: "test@example.com", starterAvailable: false }, entitlement: null });
  const onConfirm = vi.fn();
  render(<ReviewSaveDialog onConfirm={onConfirm} onClose={vi.fn()} />);
  await screen.findByText(/첫 무료 저장을 사용했습니다/);
  expect(screen.getByRole("button", { name: "내 프로젝트에 저장" }).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "결정 메모 계정에 저장" })).toBeNull();
  expect(onConfirm).not.toHaveBeenCalled();
  expect(accountRequest).not.toHaveBeenCalled();
  expect(await listProjects()).toEqual([]);
});
