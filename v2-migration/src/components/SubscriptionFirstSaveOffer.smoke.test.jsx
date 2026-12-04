// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { useAppStore } from "@/store/useDataStore";
import SubscriptionFirstSaveOffer from "./SubscriptionFirstSaveOffer";
import SubscriptionPlanComparison from "./SubscriptionPlanComparison";
import { activePro } from "@/test/proEntitlement";
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/lib/account/accountClient", () => ({ refreshAccount: refresh }));
afterEach(() => { cleanup(); useAppStore.setState({ entitlement: null }); refresh.mockReset(); });
it.each(["ko", "en"])("offers the first free save to a signed-out visitor (%s)", async locale => {
  refresh.mockResolvedValue({ enabled: true, account: null });
  render(<SubscriptionFirstSaveOffer locale={locale} />);
  const link = await screen.findByRole("link", { name: locale === "en" ? "Analyze and save your first review free" : "분석하고 첫 리뷰 무료로 저장하기" });
  expect(link.getAttribute("href")).toBe(`${locale === "en" ? "/en" : ""}/weekly-review#wr-upload`);
  expect(refresh).toHaveBeenCalledOnce();
});
it("offers it to a signed-in account that still has the first save", async () => {
  refresh.mockResolvedValue({ enabled: true, account: { id: "a", starterAvailable: true } });
  render(<SubscriptionFirstSaveOffer />);
  expect(await screen.findByText("첫 리뷰 저장은 무료입니다")).toBeTruthy();
});
it("does not offer a second free save to an account that used it (or a former trial)", async () => {
  refresh.mockResolvedValue({ enabled: true, account: { id: "a", starterAvailable: false } });
  const { container } = render(<SubscriptionFirstSaveOffer />);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
});
it("stays quiet for an active Pro pass", async () => {
  useAppStore.setState({ entitlement: activePro() });
  refresh.mockResolvedValue({ enabled: true, account: null });
  const { container } = render(<SubscriptionFirstSaveOffer />);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
});
it("does not promise public signup during the restricted pilot", async () => {
  refresh.mockResolvedValue({ enabled: true, signupRestricted: true, account: null });
  const { container } = render(<SubscriptionFirstSaveOffer />);
  await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(container.textContent).toBe("");
});
it.each(["ko", "en"])("plan comparison names the paid step as continuing with the next CSV (%s)", locale => {
  const en = locale === "en";
  render(<SubscriptionPlanComparison locale={locale} paid={false} />);
  expect(screen.getByText(en ? "Continue with the next CSV, add and update records" : "다음 CSV로 이어 보기·기록 추가·수정")).toBeTruthy();
  expect(screen.getByText(en ? "Analysis without signup · first review save free" : "가입 없이 분석 · 첫 리뷰 저장 1회 무료")).toBeTruthy();
  expect(screen.queryByText(en ? /trial/i : /체험/)).toBeNull();
  expect(screen.getByRole("link", { name: en ? "Choose Pro" : "Pro 이용권 선택" }).getAttribute("href")).toBe("#purchase");
});
