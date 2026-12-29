import { afterEach, expect, it, vi } from "vitest";
import { render, fireEvent, screen, waitFor } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { useAppStore } from "@/store/useDataStore";
import { rememberPaymentReturn } from "@/lib/subscription/paymentReturnPath";
import { practice } from "@/lib/metaFirst";
import SubscriptionCheckout from "../SubscriptionCheckout";
import { GuidedContext } from "./context";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("preserves the selected review across a mocked checkout redirect without sending it to checkout", async () => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  const requestPay = vi.fn();
  vi.stubGlobal("AUTHNICE", { requestPay });
  const fetcher = vi.fn(async (path) => ({
    ok: true,
    json: async () =>
      path.endsWith("config")
        ? { enabled: true, provider: "nicepay", mode: "test", clientKey: "fixture", methods: ["card"] }
        : { orderId: "gop_fixture", amount: 5900 },
  }));
  vi.stubGlobal("fetch", fetcher);
  useAppStore.setState({ ...useAppStore.getInitialState(), entitlement: null });
  const pending = practice("daily");
  pending.exploration = { page: "brief", id: "chosen", note: "agenda-private" };
  const update = vi.fn();
  const page = (state) => (
    <GuidedContext.Provider value={{ plus: true, state, update }}>
      <SubscriptionCheckout locale="ko" />
    </GuidedContext.Provider>
  );
  rememberPaymentReturn("home", "ko");
  const app = render(page({ pending }));
  await screen.findByText(/24시간 안에 이 탭/);
  expect(sessionStorage.getItem("gop:checkout-snapshot")).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "5,900원 결제하기" }));
  await waitFor(() => expect(requestPay).toHaveBeenCalledOnce());
  expect(JSON.stringify([fetcher.mock.calls, requestPay.mock.calls])).not.toContain("agenda-private");
  app.unmount();
  render(page({}));
  // The return button mounts before the checkout SDK finishes preparing and enables it.
  await screen.findByRole("button", { name: "5,900원 결제하기" });
  const resume = await screen.findByRole("button", { name: "진행하던 분석으로 돌아가기" });
  expect(resume.disabled).toBe(false);
  fireEvent.click(resume);
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        screen: "input",
        pending: expect.objectContaining({ exploration: pending.exploration }),
      }),
    ),
  );
  expect(useAppStore.getState().entitlement).toBeNull();
});
