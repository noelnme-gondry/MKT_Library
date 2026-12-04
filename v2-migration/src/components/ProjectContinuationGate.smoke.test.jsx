// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useAppStore } from "@/store/useDataStore";
import { trackProductEvent } from "@/lib/analytics";
import ProjectContinuationGate from "./ProjectContinuationGate";

vi.mock("@/lib/analytics", async importOriginal => ({ ...await importOriginal(), trackProductEvent: vi.fn() }));
beforeEach(() => { useAppStore.setState(useAppStore.getInitialState(), true); vi.clearAllMocks(); });
afterEach(cleanup);

const openGate = apply => useAppStore.setState({ projects: [{ id: "default", name: "Client A" }], activeProjectId: "default", continuationGate: { apply } });

it.each([
  ["ko", "이 프로젝트에 이어 보려면 Pro가 필요합니다", "Pro 이용권 보기", "프로젝트와 연결하지 않고 분석만 하기", /‘Client A’ 프로젝트를/],
  ["en", "Continuing this project requires Pro", "View Pro plans", "Analyze without this project", /the project “Client A”/],
])("offers Pro or an unlinked analysis, never a dead end (%s)", (locale, title, pro, unlinked, name) => {
  const apply = vi.fn();
  openGate(apply);
  render(<ProjectContinuationGate locale={locale} />);
  expect(screen.getByRole("heading", { name: title })).toBeTruthy();
  expect(screen.getByText(name)).toBeTruthy();
  expect(screen.getByRole("link", { name: pro }).getAttribute("href")).toBe(`${locale === "en" ? "/en" : ""}/subscription#purchase`);
  expect(trackProductEvent).toHaveBeenCalledWith("project_continuation_gate_viewed", { locale });
  fireEvent.click(screen.getByRole("button", { name: unlinked }));
  expect(apply).toHaveBeenCalledOnce();
  expect(trackProductEvent).toHaveBeenCalledWith("project_continuation_gate_choice", { locale, state: "unlinked" });
  expect(useAppStore.getState().continuationGate).toBeNull();
});

it("cancel closes the gate without applying the file", () => {
  const apply = vi.fn();
  openGate(apply);
  render(<ProjectContinuationGate />);
  fireEvent.click(screen.getByRole("button", { name: "취소" }));
  expect(apply).not.toHaveBeenCalled();
  expect(useAppStore.getState().activeProjectId).toBe("default");
  expect(screen.queryByRole("heading")).toBeNull();
});
