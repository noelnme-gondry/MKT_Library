// @vitest-environment jsdom
//
// Render-smoke for ContentFreshness (9-6, creative group). It's a thin wrapper
// that renders <CreativeAnalyzer domain="performance" /> — the surviving 소재 분석
// tool (구 5-6 통합). Same engine (CREATIVE_STATS / CREATIVE_FATIGUE, golden-
// covered) with performance-domain labels (소재/피로도/교체). Asserts the wrapper
// mounts without throwing in the no-data and with-data states, including the
// fatigue + forest-plot chart effects and the WLS decompose path (attributes +
// >=30 clean rows). Deterministic — NO Math.random (§8).
import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { useAppStore } from "@/store/useDataStore";
import ContentFreshness from "@/components/tools/ContentFreshness";

const EMPTY_CSV = { raw: [], headers: [], mapping: {}, fileName: "" };

function seedNoData() {
  useAppStore.setState({
    currentRouteId: "9-6",
    csvGroups: { ...useAppStore.getState().csvGroups, creative: EMPTY_CSV },
    csvData: EMPTY_CSV,
  });
}

// A minimal VALID creative CSV: creative_id (소재) + date + impressions + clicks
// (deriveMetrics/fatigue inputs) + installs (CVR) + two attribute columns
// (hook_type, format) with >=30 clean rows so the WLS decompose branch runs.
// mapping = { origHeader: standardKey } — the engine contract.
function seedWithData() {
  const headers = ["Date", "Channel", "CreativeID", "Hook", "Format", "Impr", "Clicks", "Inst", "Spend"];
  const mapping = {
    Date: "date",
    Channel: "channel",
    CreativeID: "creative_id",
    Hook: "hook_type",
    Format: "format",
    Impr: "impressions",
    Clicks: "clicks",
    Inst: "installs",
    Spend: "spend",
  };
  const raw = [];
  const creatives = [
    { id: "cr_A", hook: "질문형", format: "영상" },
    { id: "cr_B", hook: "숫자형", format: "글" },
    { id: "cr_C", hook: "질문형", format: "글" },
    { id: "cr_D", hook: "숫자형", format: "영상" },
  ];
  // 10 days × 4 creatives = 40 rows. Deterministic decaying CTR (§8, no Math.random)
  // so at least one creative registers fatigue and the decompose has signal.
  for (let d = 1; d <= 10; d++) {
    const date = `2026-01-${String(d).padStart(2, "0")}`;
    creatives.forEach((c, ci) => {
      const impressions = 5000 + ci * 400 + d * 50;
      const baseCtr = 0.05 + ci * 0.004;
      const ctr = Math.max(0.005, baseCtr - d * 0.002);
      const clicks = Math.round(impressions * ctr);
      const installs = Math.round(clicks * (0.2 + ci * 0.01));
      raw.push({
        Date: date,
        Channel: ci % 2 === 0 ? "Meta AAP" : "TikTok",
        CreativeID: c.id,
        Hook: c.hook,
        Format: c.format,
        Impr: impressions,
        Clicks: clicks,
        Inst: installs,
        Spend: 10000,
      });
    });
  }
  const slice = { raw, headers, mapping, fileName: "creative.csv" };
  useAppStore.setState({
    currentRouteId: "9-6",
    csvGroups: { ...useAppStore.getState().csvGroups, creative: slice },
    csvData: slice,
  });
  useAppStore.getState().setGroupAnalyzed("9-6");
}

describe("ContentFreshness (9-6 소재 분석) render smoke", () => {
  beforeEach(() => seedNoData());

  it("mounts without throwing in the no-data state (upload screen)", () => {
    // 데모 자동로드를 없앴으므로 no-data는 업로드/데이터 준비 화면이 정상이다.
    expect(() => render(<ContentFreshness />)).not.toThrow();
    expect(screen.queryByRole("region", { name: "데이터 준비" })).toBeTruthy();
  });

  it("keeps an incomplete stored CSV in mapping when spend is missing", () => {
    seedWithData();
    const previous = useAppStore.getState().csvData;
    const mapping = {...previous.mapping};
    delete mapping.Spend;
    const slice = {...previous, mapping};
    useAppStore.setState({csvData:slice,csvGroups:{...useAppStore.getState().csvGroups, creative:slice}});
    useAppStore.getState().setGroupAnalyzed("9-6");
    const {container} = render(<ContentFreshness />);
    expect(container.querySelector(".required-banner").textContent).toContain("spend");
    expect(container.querySelector(".result-action-card")).toBeNull();
  });

  it("mounts without throwing with a valid seeded creative CSV", () => {
    seedWithData();
    expect(() => render(<ContentFreshness />)).not.toThrow();
    expect(screen.getByText(/어떤 소재가 성과를 만들었나/)).toBeTruthy();
    expect(screen.getAllByText(/어떤 소재가 지치기 시작했나/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/다음에 무엇을 만들까/).length).toBeGreaterThan(0);
  });
});
