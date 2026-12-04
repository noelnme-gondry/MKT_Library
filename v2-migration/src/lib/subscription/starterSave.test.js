// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAppStore } from "@/store/useDataStore";
import { accountRequest } from "@/lib/account/accountClient";
import { activePro } from "@/test/proEntitlement";
import { canCreateProject, hasPaidAccess, hasPurchasedAccess } from "./entitlement";
import { consumeStarterSave, grantStarterWrite, retryPendingStarterSave, starterSaveOffered } from "./starterSave";

vi.mock("@/lib/account/accountClient", () => ({ accountRequest: vi.fn() }));
beforeEach(() => { useAppStore.setState(useAppStore.getInitialState(), true); vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => localStorage.clear());

const session = (account = {}, entitlement = null) => ({ account: { id: "a", starterAvailable: true, ...account }, entitlement });

it("offers the first free save only for the first project of an unused, unpaid account", () => {
  expect(starterSaveOffered(session(), [])).toBe(true);
  expect(starterSaveOffered(session({ starterAvailable: false }), [])).toBe(false);
  expect(starterSaveOffered(session(), [{ id: "default" }])).toBe(false);
  expect(starterSaveOffered(session({}, activePro()), [])).toBe(false);
  expect(starterSaveOffered({ account: null }, [])).toBe(false);
  localStorage.setItem("gop:starter-pending:a", "1");
  expect(starterSaveOffered(session(), [])).toBe(false);
});

it("grants a write for one save that never counts as a purchase and is released afterwards", () => {
  const starter = grantStarterWrite();
  const access = useAppStore.getState().entitlement;
  expect(hasPaidAccess(access)).toBe(true);
  expect(hasPurchasedAccess(access)).toBe(false);
  expect(canCreateProject(0, access)).toBe(true);
  expect(canCreateProject(1, access)).toBe(false);
  starter.release();
  expect(useAppStore.getState().entitlement).toBeNull();
});

it("keeps a real pass when releasing", () => {
  const pro = activePro();
  useAppStore.setState({ entitlement: pro });
  grantStarterWrite().release();
  expect(useAppStore.getState().entitlement).toBe(pro);
});

it("records the use on the server and retries from this browser when that fails", async () => {
  accountRequest.mockRejectedValueOnce(new Error("NETWORK"));
  expect(await consumeStarterSave("a")).toBe(false);
  expect(localStorage.getItem("gop:starter-pending:a")).toBe("1");
  accountRequest.mockResolvedValueOnce({ consumed: true });
  expect(await retryPendingStarterSave(session())).toBe(true);
  expect(accountRequest).toHaveBeenLastCalledWith("starter", { method: "POST" });
  expect(localStorage.getItem("gop:starter-pending:a")).toBeNull();
  // 서버가 이미 사용으로 알면 다시 보내지 않고 표시만 지운다.
  localStorage.setItem("gop:starter-pending:a", "1");
  expect(await retryPendingStarterSave(session({ starterAvailable: false }))).toBe(false);
  expect(localStorage.getItem("gop:starter-pending:a")).toBeNull();
  expect(accountRequest).toHaveBeenCalledTimes(2);
});
