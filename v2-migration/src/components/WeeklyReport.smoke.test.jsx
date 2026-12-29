import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WeeklyReport from "./WeeklyReport";
import { useAppStore } from "@/store/useDataStore";

const reportWorkbookMock = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/analysis-export/analysisDocument", () => ({ createAnalysisDocument: vi.fn().mockRejectedValue(new Error("docx failed")) }));
vi.mock("@/lib/reports/reportWorkbook", () => ({ createWeeklyReportWorkbook: reportWorkbookMock.create }));

describe("WeeklyReport", () => {
  beforeEach(() => {
    reportWorkbookMock.create.mockReset();
    reportWorkbookMock.create.mockResolvedValue(new Uint8Array([1, 2, 3]));
    useAppStore.setState({
      entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 },
      reportDraft: { schemaVersion: 1, title: "", period: null, blocks: [], notes: [] },
    });
  });

  it("KR 빈 상태와 원본 비저장 안내를 렌더한다", () => {
    render(<WeeklyReport />);
    expect(screen.getByRole("heading", { name: "분석 결론을 한 장의 주간 보고서로" })).toBeTruthy();
    expect(screen.getByText(/원본 CSV 행은 보고서에 포함되지 않습니다/)).toBeTruthy();
    expect(screen.getByText(/새로고침.*사라집니다/)).toBeTruthy();
    expect(screen.getByLabelText("시작일")).toBeTruthy();
    expect(screen.getByLabelText("종료일")).toBeTruthy();
    expect(screen.getByRole("button", { name: "XLSX 받기" })).toBeTruthy();
  });

  it.each(["ko", "en"])("keeps the draft note editable after the last removal in %s", locale => {
    const period = { start: "2026-12-08", end: "2026-12-15" };
    const block = { id: "only", schemaVersion: 1, toolId: "9-6", headline: "A", toolTitle: "Creative", points: [], stats: [] };
    useAppStore.setState({ reportDraft: { title: "My title", notes: [{ id: "weekly-note", text: "Previous" }], period, blocks: [block] } });
    render(<WeeklyReport locale={locale} />);
    fireEvent.click(screen.getByRole("button", { name: /^(제거|Remove)/ }));
    expect(document.activeElement).toBe(screen.getByRole("link", { name: /운영 대시보드 열기|Open dashboard/ }));
    expect(screen.getByRole("link", { name: /다른 분석 찾기|Find other analyses/ }).getAttribute("href")).toBe(locale === "en" ? "/en/start" : "/start");
    const note = screen.getByLabelText(/공유 메모|Sharing note/);
    expect(note.value).toBe("Previous");
    const descriptions = note.getAttribute("aria-describedby").split(" ").map(id => document.getElementById(id).textContent);
    expect(descriptions.join(" ")).toMatch(/보고 기간|reporting period/);
    expect(descriptions.join(" ")).toContain("2000");
    expect(document.querySelector("blockquote")).toBeNull();
    fireEvent.change(note, { target: { value: "Edited" } });
    expect(useAppStore.getState().reportDraft.notes[0].text).toBe("Edited");
    fireEvent.click(screen.getByRole("button", { name: /메모 비우기|Clear note/ }));
    expect(document.activeElement).toBe(note);
    expect(useAppStore.getState().reportDraft).toMatchObject({ title: "My title", period, notes: [], blocks: [] });
  });

  it.each(["ko", "en"])("keeps pasted text editable and restores outputs after correction (%s)", locale => {
    const en = locale === "en";
    useAppStore.getState().addReportBlock({ id: "a", schemaVersion: 1, toolTitle: "Demo", headline: "A", stats: [], points: [] });
    render(<WeeklyReport locale={locale} />);
    const title = screen.getByRole("textbox", { name: en ? "Report title" : "보고서 제목" });
    const note = screen.getByRole("textbox", { name: en ? "Sharing note" : "공유 메모" });
    const set = (el, value) => fireEvent.change(el, { target: { value } });
    const fields = [[title, 160], [note, 2000]];
    const outputs = [...document.querySelectorAll(".weekly-review-page__toolbar > button")];
    expect(outputs).toHaveLength(3);
    for (const [field, limit] of fields) {
      const counter = document.getElementById(field.getAttribute("aria-describedby").split(" ")[0]);
      const valid = (en ? "A" : "한").repeat(limit - 1) + "👩🏽‍💻";
      expect(counter.textContent).toContain(String(limit));
      set(field, valid + "🚀");
      expect(field.value).toBe(valid + "🚀");
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(counter.getAttribute("aria-live")).toBe("polite");
      expect(counter.textContent).toMatch(/1자 줄여|Remove 1 character\./);
      expect(outputs.every(item => item.disabled)).toBe(true);
      if (field === note) {
        fireEvent.click(screen.getByRole("button", { name: /공유 메모를 줄여|Shorten the sharing note/ }));
        expect(document.activeElement).toBe(note);
      }
      set(field, valid);
      expect(field.hasAttribute("aria-invalid")).toBe(false);
      expect(outputs.every(item => !item.disabled)).toBe(true);
    }
    expect(reportWorkbookMock.create).not.toHaveBeenCalled();
  });

  it.each(["ko", "en"])("distinguishes otherwise equal proposals by period and other analyses by metric (%s)", locale => {
    const make = (id, toolId, dateStart, stats) => ({
      id, toolId, toolTitle: toolId === "5-3" ? "Budget" : "Creative", scope: { dateStart, dateEnd: "2024-03-30" },
      schemaVersion: 1, headline: "Same rounded estimate", points: [], stats,
    });
    const proposal = [{ label: "Daily", displayValue: "₩41,644,748 → ₩35,000,001", targetValue: "₩35,000,001" }];
    const alerts = value => [{ label: "Checked", displayValue: "63" }, { label: "Alerts", displayValue: value }];
    useAppStore.setState({ reportDraft: { title: "Draft", notes: [], blocks: [
      make("a", "5-3", "2024-01-01", proposal), make("b", "5-3", "2024-01-02", proposal),
      make("c", "9-6", "2024-01-01", alerts("1")), make("d", "9-6", "2024-01-01", alerts("2")),
    ] } });
    render(<WeeklyReport locale={locale} />);
    const items = screen.getAllByRole("article");
    expect(items[0].getAttribute("aria-label")).toMatch(/35,000,001.*2024-01-01/);
    expect(items[1].getAttribute("aria-label")).toMatch(/35,000,001.*2024-01-02/);
    expect(items[2].getAttribute("aria-label")).toContain("Alerts 1");
    expect(items[3].getAttribute("aria-label")).toContain("Alerts 2");
    fireEvent.click(items[0].querySelector(".weekly-report-page__order button:last-child"));
    expect(document.activeElement).toBe(items[1]);
    expect(document.querySelector(".weekly-report-page__announcement").textContent).toMatch(/35,000,001.*2024-01-01/);
    expect(items[1].getAttribute("aria-label")).not.toContain("2024-01-02");
  });

  it("EN 수집 블록을 렌더한다", () => {
    const varianceCsv = {
      raw: [{ Date: "2026-08-01", Cost: "100", Installs: "10" }],
      headers: ["Date", "Cost", "Installs"],
      mapping: { Date: "date", Cost: "cost", Installs: "installs" },
      fileName: "variance.csv",
    };
    const activeCsv = { raw: [{ Date: "2026-08-01" }], headers: ["Date"], mapping: { Date: "date" }, fileName: "other.csv" };
    const signature = "variance.csv|1|cost:Cost|date:Date|installs:Installs";
    useAppStore.setState({
      entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 },
      csvData: activeCsv,
      csvGroups: { ...useAppStore.getState().csvGroups, efficiency: varianceCsv },
      reportDraft: {
        schemaVersion: 1,
        title: "Weekly",
        period: null,
        notes: [],
        blocks: [{
          schemaVersion: 1,
          id: "b1",
          toolId: "5-21",
          toolTitle: "Campaign Variance",
          dataGroup: "efficiency",
          blockKind: "summary",
          headline: "CPA increased",
          points: [],
          stats: [],
          scope: {},
          inputSignature: signature,
          locale: "en",
        }],
      },
    });
    render(<WeeklyReport locale="en" />);
    expect(screen.getByText("CPA increased")).toBeTruthy();
    expect(screen.getByText("Source unverified · Freshness unverified")).toBeTruthy();
    expect(screen.queryByText("This result was created from an earlier data input.")).toBeNull();
    expect(document.querySelectorAll("main h1")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Download XLSX" })).toBeTruthy();
    expect(document.querySelector('input[name="tag"][value="product-en-weekly_report"]')).toBeTruthy();
  });

  it("서로 다른 분석 기간을 수집하면 공유 전 경고한다", () => {
    useAppStore.setState({
      entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 },
      reportDraft: {
        schemaVersion: 1,
        title: "",
        period: null,
        notes: [],
        blocks: [
          { schemaVersion: 1, id: "a", toolId: "5-2", toolTitle: "Dashboard", headline: "A", points: [], stats: [], scope: { dateStart: "2026-08-01", dateEnd: "2026-08-07" }, inputSignature: "a" },
          { schemaVersion: 1, id: "b", toolId: "5-21", toolTitle: "PVM", headline: "B", points: [], stats: [], scope: { dateStart: "2026-08-08", dateEnd: "2026-08-14" }, inputSignature: "b" },
        ],
      },
    });
    render(<WeeklyReport />);
    expect(screen.getByRole("status").textContent).toContain("수집한 결과의 분석 기간이 서로 다릅니다");
  });

  it.each(["ko", "en"])("shows a Word-specific failure in %s", async locale => {
    useAppStore.setState({
      entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 },
      reportDraft: { title: "Report", notes: [], blocks: [{ id: "w1", schemaVersion: 1, toolId: "5-2",
        headline: "A", toolTitle: "Dashboard", points: [], stats: [] }] },
    });
    render(<WeeklyReport locale={locale} />);
    fireEvent.click(screen.getByRole("button", { name: /Word/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Word 문서를 만들지|Could not create the Word/);
    expect(reportWorkbookMock.create).not.toHaveBeenCalled();
  });

  it("XLSX 생성 실패를 삼키지 않고 다시 시도할 수 있게 알린다", async () => {
    reportWorkbookMock.create.mockRejectedValueOnce(new Error("worker failed"));
    useAppStore.setState({
      entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 },
      reportDraft: {
        schemaVersion: 1,
        title: "",
        period: null,
        notes: [],
        blocks: [{
          schemaVersion: 1,
          id: "failed-export",
          toolId: "5-2",
          toolTitle: "Dashboard",
          dataGroup: "efficiency",
          blockKind: "summary",
          headline: "CPA increased",
          points: [],
          stats: [],
          scope: {},
          inputSignature: "input",
          locale: "ko",
        }],
      },
    });

    render(<WeeklyReport />);
    fireEvent.click(screen.getByRole("button", { name: "XLSX 받기" }));

    expect((await screen.findByRole("alert")).textContent).toContain("XLSX를 만들지 못했습니다");
    await waitFor(() => expect(screen.getByRole("button", { name: "XLSX 받기" }).disabled).toBe(false));
  });
});
