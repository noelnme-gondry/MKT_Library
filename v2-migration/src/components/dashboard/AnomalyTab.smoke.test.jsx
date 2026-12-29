// @vitest-environment jsdom
//
// Render-smoke for AnomalyTab (5-2 운영 대시보드 · 이상 감지 탭). No-data (and
// data with no mappable metric) returns the "데이터 없음" pane; with-data runs
// the golden ANOMALY_MATH detector and renders a flagged time-series chart.
// Mounts cover render + the chart effect; mocks live in vitest.smoke.setup.js.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useAppStore } from "@/store/useDataStore";
import AnomalyTab from "@/components/dashboard/AnomalyTab";

const { downloadChartSpy } = vi.hoisted(() => ({ downloadChartSpy: vi.fn() }));
vi.mock("@/utils/chartUtils", async (importOriginal) => ({
  ...(await importOriginal()),
  downloadChartAsPNG: downloadChartSpy,
}));

const EMPTY_CSV = { raw: [], headers: [], mapping: {}, fileName: "" };

// metricOpts gate on mapped keys (cost/installs/actions/clicks/impressions/
// revenue_d7); seed all so every metric branch is selectable and the detector
// has enough points (>win=14) to flag. An injected spike exercises the flag
// path deterministically. mapping = { originalHeader: standardKey }.
function seedWithData() {
  const headers = ["Date", "Country", "Platform", "Channel", "Spend", "Installs", "Actions", "Clicks", "Impr", "RevD7"];
  const mapping = {
    Date: "date", Country: "country", Platform: "platform", Channel: "channel",
    Spend: "cost", Installs: "installs", Actions: "actions", Clicks: "clicks", Impr: "impressions", RevD7: "revenue_d7",
  };
  const raw = [];
  for (let d = 1; d <= 25; d++) {
    const date = `2026-01-${String(d).padStart(2, "0")}`;
    for (const ch of ["Google", "Meta"]) {
      // deterministic — NO Math.random (harness §8). Day 22 = injected spike.
      const spike = d === 22 ? 5 : 1;
      const cost = (ch === "Google" ? 100000 + d * 3000 : 80000 + d * 2500) * spike;
      const installs = Math.round(cost / (ch === "Google" ? 5000 : 4200));
      raw.push({
        Date: date, Country: "KR", Platform: "iOS", Channel: ch,
        Spend: cost, Installs: installs, Actions: Math.round(installs * 0.3),
        Clicks: installs * 8, Impr: installs * 120, RevD7: installs * 900,
      });
    }
  }
  const slice = { raw, headers, mapping, fileName: "anomaly.csv" };
  useAppStore.setState({
    currentRouteId: "5-2",
    csvGroups: { ...useAppStore.getState().csvGroups, efficiency: slice },
    csvData: slice,
  });
}

function seedNoData() {
  useAppStore.setState({
    currentRouteId: "5-2",
    csvGroups: { ...useAppStore.getState().csvGroups, efficiency: EMPTY_CSV },
    csvData: EMPTY_CSV,
  });
}

describe("AnomalyTab render smoke", () => {
  beforeEach(() => {
    downloadChartSpy.mockClear();
    seedNoData();
  });

  it("mounts without throwing in the no-data state", () => {
    expect(() => render(<AnomalyTab />)).not.toThrow();
    expect(document.getElementById("tab-anomaly")).toBeTruthy();
  });

  it("mounts without throwing with a valid seeded CSV", () => {
    seedWithData();
    expect(() => render(<AnomalyTab />)).not.toThrow();
    // With mappable metrics, the anomaly chart canvas is present.
    expect(document.getElementById("anomaly-chart")).toBeTruthy();
  });

  it("keeps the sensitivity, window and weekday radio selections independent", () => {
    seedWithData();
    render(<AnomalyTab />);
    const selected = (name) => {
      const group = screen.getByRole("radiogroup", { name });
      const checked = group.querySelectorAll('[role="radio"][aria-checked="true"]');
      expect(checked).toHaveLength(1);
      expect([...group.querySelectorAll('[tabindex="0"]')]).toEqual([...checked]);
      return checked[0];
    };
    fireEvent.keyDown(selected("민감도(z)"), {key: "End"});
    expect(selected("민감도(z)").textContent).toBe("3σ");
    fireEvent.keyDown(selected("민감도(z)"), {key: "ArrowRight"});
    expect(selected("민감도(z)").textContent).toBe("2σ");
    expect(selected("기준 윈도우").textContent).toBe("14일");
    expect(selected("요일 보정").textContent).toBe("OFF");
  });

  it("exports the mounted chart from the visible PNG action", async () => {
    seedWithData();
    render(<AnomalyTab />);
    useAppStore.setState({ entitlement: { plan: "paid", payment: true, expiresAt: Date.now() + 3600000, offlineUntil: Date.now() + 3600000 } });
    fireEvent.click(screen.getByRole("button", { name: "PNG 받기" }));
    await waitFor(() => expect(downloadChartSpy).toHaveBeenCalledWith(document.getElementById("anomaly-chart"), "anomaly", { context: { title: "시계열과 이상 표기", details: [] } }));
  });
});
