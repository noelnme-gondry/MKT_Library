// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ProjectCreateGate from "./ProjectCreateGate";
import { useAppStore } from "@/store/useDataStore";
import { refreshAccount, accountRequest } from "@/lib/account/accountClient";
import { activePro } from "@/test/proEntitlement";

vi.mock("@/lib/account/accountClient", () => ({ refreshAccount: vi.fn(), accountRequest: vi.fn() }));

beforeEach(() => {
  useAppStore.setState(useAppStore.getInitialState(), true);
  vi.clearAllMocks();
  refreshAccount.mockResolvedValue({ enabled: true, account: null, entitlement: null });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const signedOut = () => refreshAccount.mockResolvedValue({ enabled: true, account: null, entitlement: null });
const signedIn = (account = {}, entitlement = null) => ({ enabled: true, account: { id: "a", email: "t@example.com", starterAvailable: true, ...account }, entitlement });
const ready = () => window.dispatchEvent(new MessageEvent("message", { data: { type: "gop-account-ready" }, origin: window.location.origin }));

it("admits once when duplicate login messages arrive during a pending session read", async () => {
  let resolveSession;
  signedOut();
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="ko" open starter onReady={onReady} />);
  await waitFor(() => expect(refreshAccount).toHaveBeenCalledTimes(1));
  refreshAccount.mockReturnValue(new Promise(resolve => { resolveSession = resolve; }));
  ready(); ready();
  expect(refreshAccount).toHaveBeenCalledTimes(2);
  resolveSession(signedIn());
  await waitFor(() => expect(onReady).toHaveBeenCalledTimes(1));
  ready();
  expect(refreshAccount).toHaveBeenCalledTimes(2);
});

it.each([
  ["ko", "프로젝트는 로그인 후 이용합니다", /첫 리뷰를 저장하면 첫 프로젝트가 무료로/, "Google로 로그인하고 시작", "취소"],
  ["en", "Sign in to use projects", /Saving your first review creates your first project for free/, "Sign in with Google and start", "Cancel"],
])("로그인과 첫 무료 저장을 한 문장으로 말한다 (%s)", async (locale, title, body, login, cancel) => {
  signedOut();
  render(<ProjectCreateGate locale={locale} open starter onClose={() => {}} onReady={() => {}} />);
  await waitFor(() => expect(screen.getByText(title)).toBeTruthy());
  expect(screen.getByText(body)).toBeTruthy();
  expect(screen.getByRole("button", { name: login })).toBeTruthy();
  expect(screen.getByRole("button", { name: cancel })).toBeTruthy();
});

it("로그인 완료 신호를 받으면 첫 무료 저장으로 통과시키되 아무것도 소진하지 않는다", async () => {
  signedOut();
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="ko" open starter onClose={() => {}} onReady={onReady} />);
  await waitFor(() => expect(screen.getByText("프로젝트는 로그인 후 이용합니다")).toBeTruthy());
  refreshAccount.mockResolvedValue(signedIn());
  ready();
  await waitFor(() => expect(onReady).toHaveBeenCalledWith(expect.objectContaining({ starter: true })));
  // 소진은 기기 저장이 끝난 뒤 저장 창이 한다 — 관문은 서버에 쓰지 않고 권한도 만들지 않는다.
  expect(accountRequest).not.toHaveBeenCalled();
  expect(useAppStore.getState().entitlement).toBeNull();
});

it("다른 출처의 메시지는 무시한다", async () => {
  signedOut();
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="ko" open starter onClose={() => {}} onReady={onReady} />);
  await waitFor(() => expect(screen.getByText("프로젝트는 로그인 후 이용합니다")).toBeTruthy());
  window.dispatchEvent(new MessageEvent("message", { data: { type: "gop-account-ready" }, origin: "https://attacker.example" }));
  expect(refreshAccount).toHaveBeenCalledTimes(1);
  expect(onReady).not.toHaveBeenCalled();
});

it("이미 로그인된 Pro 계정은 로그인 버튼을 다시 누르게 하지 않는다", async () => {
  refreshAccount.mockResolvedValue(signedIn({ starterAvailable: false }, activePro()));
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="ko" open onClose={() => {}} onReady={onReady} />);
  await waitFor(() => expect(onReady).toHaveBeenCalledWith(expect.objectContaining({ starter: false })));
});

it("첫 무료 저장을 쓴 계정에는 Pro를 권하고 통과시키지 않는다", async () => {
  refreshAccount.mockResolvedValue(signedIn({ starterAvailable: false }));
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="ko" open starter onClose={() => {}} onReady={onReady} />);
  await waitFor(() => expect(screen.getByText(/첫 무료 저장을 사용했습니다/)).toBeTruthy());
  expect(onReady).not.toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Pro 이용권 보기" })).toBeTruthy();
});

it("저장 하나로 끝나지 않는 진입은 첫 무료 저장으로 통과시키지 않는다", async () => {
  refreshAccount.mockResolvedValue(signedIn());
  const onReady = vi.fn();
  render(<ProjectCreateGate locale="en" open onClose={() => {}} onReady={onReady} />);
  await waitFor(() => expect(screen.getByText(/Your one free first save is available from the save button/)).toBeTruthy());
  expect(onReady).not.toHaveBeenCalled();
});

it("취소하면 아무것도 시작하지 않는다", async () => {
  signedOut();
  const onClose = vi.fn();
  render(<ProjectCreateGate locale="ko" open starter onClose={onClose} onReady={() => {}} />);
  await waitFor(() => expect(screen.getByText("프로젝트는 로그인 후 이용합니다")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(onClose).toHaveBeenCalled();
  expect(accountRequest).not.toHaveBeenCalled();
});

it("팝업이 막히면 사유를 말한다", async () => {
  signedOut();
  vi.stubGlobal("open", () => null);
  render(<ProjectCreateGate locale="ko" open starter onClose={() => {}} onReady={() => {}} />);
  await waitFor(() => expect(screen.getByText("프로젝트는 로그인 후 이용합니다")).toBeTruthy());
  fireEvent.click(screen.getByRole("button", { name: "Google로 로그인하고 시작" }));
  await waitFor(() => expect(screen.getByText(/팝업을 허용/)).toBeTruthy());
});
