import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it } from "vitest";
import { localizedTool } from "@/lib/toolConnections";
import { GuidedContext } from "../guided/context";
import { example } from "./model";
import { MoreWithReport, ReportProvider } from "./ReportFlow";

// jsdom does not yet open native modal dialogs.
beforeEach(() => {
  const proto = HTMLDialogElement.prototype;
  if (proto.showModal) return;
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; };
  return () => {
    cleanup();
    delete proto.showModal;
    delete proto.close;
  };
});

it.each(["ko", "en"])("keeps the published report link when the selection is lost (%s)", locale => {
  const t = (ko, en) => locale === "en" ? en : ko;
  const pending = { ...example("meta", t), sampleUpload: false };
  render(
    <GuidedContext.Provider value={{ locale, t, state: { pending }, path: "/" }}>
      <ReportProvider><MoreWithReport /></ReportProvider>
    </GuidedContext.Provider>,
  );
  fireEvent.click(screen.getByText(/다른 분석 보기|Other analyses/));
  fireEvent.click(screen.getByRole("button", { name: t("도구 직접 선택", "Choose a tool") }));
  const dialog = within(screen.getByRole("dialog"));
  const picker = dialog.getByRole("combobox", { name: t("분석 선택", "Choose analysis") });
  const label = t("기존 자료로 바로 분석", "Run on selection");
  const link = () => dialog.getByRole("link", { name: label }).getAttribute("href");
  fireEvent.change(picker, { target: { value: "5-2" } });
  expect(link()).toBe(localizedTool("5-2", locale).href);
  fireEvent.change(picker, { target: { selectedIndex: -1 } });
  expect(picker.value).toBe("5-2");
  expect(link()).toBe(localizedTool("5-2", locale).href);
});
