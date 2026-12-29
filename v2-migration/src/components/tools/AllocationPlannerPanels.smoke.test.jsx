// @vitest-environment jsdom
// 5-3 결과에 붙은 플래너 근거(예측·대상별 상태·단가 변화 분해·소재 상태)가 실제 진입 경로에서
// 그려지는지 본다. 문구와 행 수를 단언한다 — 렌더만 확인하면 빈 표도 통과한다(§7).
import { describe, it, expect, beforeEach } from "vitest";
import { render, fireEvent, screen, within } from "@testing-library/react";
import { useAppStore } from "@/store/useDataStore";
import BudgetAllocation, { allocationMetricText } from "@/components/tools/BudgetAllocation";
import { buildSampleJourney } from "@/lib/sampleJourney";
import { AllocationActionSummary, allocationActionPoints, PlannerCreativeStatus, PlannerForecast, PlannerPlanReview, PlannerTargetStatus } from "@/components/tools/AllocationPlannerPanels";
import { assessConformity } from "@/lib/budgetPlanner/conformity";
import { PLANNER_CONFIG } from "@/lib/budgetPlanner/plannerConfig";
import { addDays } from "@/lib/budgetPlanner/plannerStats";
import { allocationMoves } from "@/lib/budgetPlanner/allocationActions";
import { allocationAt, loserOffScenarioAt, prepareAllocationPlanner } from "@/lib/budgetPlanner/allocationAdapter";
import { reviewAllocationPlan } from "@/lib/budgetPlanner/planReview";
import { serializeAllocationPlan } from "@/lib/budgetPlanner/planSnapshot";
import { vi } from "vitest";

describe("allocation evidence and units", () => {
  it.each([
    ["installs", "설치", "installs", "CPI"],
    ["actions", "액션", "actions", "CPA"],
    ["pu_d7", "결제", "purchases", "CPA"],
    ["revenue_d7", "매출", "revenue", "ROAS"],
  ])("labels %s without changing the goal", (metric, ko, en, metricLabel) => {
    expect(allocationMetricText(metric, "ko")).toMatchObject({ projected: "예상 " + ko, metricLabel });
    expect(allocationMetricText(metric, "en")).toMatchObject({ projected: "Projected " + en, metricLabel });
  });

  it.each([
    [4000, "below", "과거 최저 미만", "below past range"],
    [22000, "above", "과거 최고 초과", "above past range"],
    [4000, null, "관측 범위 밖", "outside the observed range"],
  ])("separates observed %i (%s) from a proposed cut", (recent, direction, ko, en) => {
    const asOf = "2024-03-30";
    const days = new Map();
    for (let i = 0; i < 90; i++) {
      const cost = i < PLANNER_CONFIG.conformity.recentDays ? recent : 10000 + (i * 391) % 3600;
      days.set(addDays(asOf, -i), { cost, result: Math.round(cost / 100 * (1 - 0.012 * Math.sin(i))) });
    }
    const diagnosis = assessConformity({ days }, PLANNER_CONFIG, { asOf });
    expect(diagnosis).toMatchObject({ state: "EXTRAPOLATING", xMin: 10053, xMax: 13586, recentMedianCost: recent });
    if (direction) expect(diagnosis.direction).toBe(direction);
    const item = { channel: "KR · Test · OS", state: diagnosis.state, current: recent, cost: recent * 0.7 };
    const unit = { unit: item.channel, path: { channel: "Test" }, state: item.state, conformity: direction ? diagnosis : undefined };
    const moves = allocationMoves([item], [unit]);
    expect(moves[0]).toMatchObject({ direction: "down", reason: { code: "down_outside_history", historyDirection: direction } });
    for (const locale of ["ko", "en"]) {
      const text = locale === "ko" ? ko : en;
      const props = { locale, moves, issues: [{ code: "unallocated", params: { amount: 42 } }], metricLabel: "CPI", fmtMoney: String, fmtResult: String };
      const view = render(<>
        <AllocationActionSummary {...props} />
        <PlannerTargetStatus planner={{ ok: true, units: [unit], windows: { R: { from: addDays(asOf, -6), to: asOf }, B: { from: addDays(asOf, -13), to: addDays(asOf, -7) } } }} allocation={{ items: [item] }} locale={locale} metricLabel="CPI" />
      </>);
      expect(view.container.querySelector(".alloc-plan__why").textContent).toContain(text);
      expect(view.container.textContent.split(text)).toHaveLength(3);
      const points = allocationActionPoints(props);
      expect(points[0].text).toContain(text);
      expect(points[1].text).toContain(locale === "ko" ? "배분 한도" : "allocation limits");
      view.unmount();
    }
  });
});

function seed(locale) {
  const csv = buildSampleJourney(locale);
  useAppStore.setState({
    currentRouteId: "5-3",
    csvGroups: { ...useAppStore.getState().csvGroups, efficiency: csv },
    csvData: csv,
  });
  useAppStore.getState().setGroupAnalyzed("5-3");
}

describe("5-3 플래너 근거 구역", () => {
  beforeEach(() => useAppStore.setState({ analyzedByGroup: {} }));

  it.each([
    ["ko", "이 배분안으로 앞으로 14일", "확인", "대상별 소진 상태와 변화 원인", "소재 상태"],
    ["en", "Next 14 days with this plan", "Checks", "Spend state and change cause by target", "Creative status"],
  ])("%s: 배분안 탭에 기간 예측, 확인 탭에 상태·분해·소재 표가 숫자와 함께 나온다", (locale, forecastTitle, checksTab, statusTitle, creativeTitle) => {
    seed(locale);
    render(<BudgetAllocation locale={locale} />);
    const forecast = document.querySelector(".planner-forecast");
    expect(forecast, "예측 구역이 없다").toBeTruthy();
    expect(forecast.textContent).toContain(forecastTitle);
    const values = [...forecast.querySelectorAll(".planner-forecast__stats dd")].map((node) => node.textContent);
    expect(values.length).toBeGreaterThanOrEqual(4);
    for (const value of values) expect(value).toMatch(/\d/);
    // 예측 오차를 확인한 경우와 못 한 경우 중 하나는 반드시 말한다.
    expect(forecast.querySelector(".planner-forecast__notes").textContent.length).toBeGreaterThan(20);

    fireEvent.click(screen.getByRole("tab", { name: checksTab, exact: true }));
    const status = screen.getByRole("table", { name: statusTitle });
    const statusRows = within(status).getAllByRole("row").slice(1);
    expect(statusRows.length).toBeGreaterThan(2);
    for (const row of statusRows) expect(row.querySelectorAll("td").length).toBeGreaterThanOrEqual(4);
    expect(document.querySelector(".planner-breakdown")).toBeTruthy();
    // 예시 데이터에는 소재 열이 있다 — 구역이 없으면 소재 매핑이 5-3에 닿지 않은 것이다.
    // 예시 소재는 모두 첫날부터 쓰던 소재라 표 대신 무엇을 확인했는지 한 줄로 말한다.
    const creatives = document.querySelector(".planner-creatives");
    expect(creatives, "소재 구역이 없다").toBeTruthy();
    expect(creatives.textContent).toContain(creativeTitle);
    expect(creatives.textContent).toMatch(/24/);
  });

  it("분해 표는 전체 행이 먼저 오고 대상별 행이 이어진다", () => {
    seed("ko");
    render(<BudgetAllocation locale="ko" />);
    fireEvent.click(screen.getByRole("tab", { name: "확인", exact: true }));
    const table = document.querySelector(".planner-breakdown table");
    expect(table, "분해 표가 없다").toBeTruthy();
    const rows = [...table.querySelectorAll("tbody tr")];
    expect(rows[0].textContent).toContain("전체");
    expect(rows.length).toBeGreaterThan(2);
  });

  it("신규 소재가 있으면 행동이 필요한 상태부터 표로 보인다", () => {
    const start = Date.parse("2026-06-01T00:00:00Z");
    const day = (t) => new Date(start + t * 86400000).toISOString().slice(0, 10);
    const rows = [];
    for (let t = 0; t <= 40; t += 1) {
      rows.push({ date: day(t), country: "KR", channel: "Meta", platform: "", creative_id: "old", cost: 20000 + (t % 5) * 1000, installs: (20000 + (t % 5) * 1000) / 1000 });
      if (t >= 36) rows.push({ date: day(t), country: "KR", channel: "Meta", platform: "", creative_id: "fresh", cost: 8000, installs: 4 });
    }
    const planner = prepareAllocationPlanner(rows, { unitField: "channel", metric: "installs", adv: { trendType: "auto", outlierMethod: "none" } });
    expect(planner.ok).toBe(true);
    render(<PlannerCreativeStatus planner={planner} locale="ko" metricLabel="CPI" />);
    const table = screen.getByRole("table", { name: "소재 상태" });
    const first = within(table).getAllByRole("row")[1];
    expect(first.textContent).toContain("fresh");
    expect(first.textContent).toContain("학습 중");
  });

  it.each(["ko", "en"])("%s: 소재 투입 효과를 수치로 제시하는 컨트롤을 노출하지 않는다", locale => {
    render(<PlannerForecast forecast={{ startDate: "2026-09-01", horizonDays: 14, total: { cost: 100, results: 10 }, nodes: [], flags: {} }} locale={locale}
      fmtMoney={String} fmtCount={String} fmtUnitCost={String} resultLabel="installs" metricLabel="CPI"
      newCreativeScenario={{ base: { results: 100 }, scenario: { results: 80 } }} />);
    expect(screen.queryByLabelText(/새 소재를 넣는다면|Launch a new creative/)).toBeNull();
    expect(document.querySelector(".planner-forecast-scenarios")).toBeNull();
    expect(screen.queryByText(/새 소재를 넣으면|launching a new creative/i)).toBeNull();
  });

  it("지난 배분안 대조: 검토일 전에는 기록 버튼을 막고, 지나면 문장과 함께 넘긴다", () => {
    const plan = serializeAllocationPlan({ start: "2026-09-01", days: 7, metric: "installs", unitField: "channel", byPlatform: false, scope: { currency: "KRW" }, targets: [{ unit: "KR · Meta", cost: 7000, results: 70 }, { unit: "KR · TikTok", cost: 7000, results: 35 }] });
    const rows = [];
    for (let d = 1; d <= 9; d += 1) {
      const date = `2026-09-0${d}`;
      rows.push({ date, country: "KR", channel: "Meta", cost: 1000, installs: 10 }, { date, country: "KR", channel: "TikTok", cost: 1000, installs: 4 });
    }
    const match = reviewAllocationPlan({ id: "p", toolId: "5-3", action: "배분안 적용", comparisonKind: "allocation_plan", allocationPlan: plan, reviewDate: "2026-09-08" }, rows, undefined, { currency: "KRW" });
    const onApply = vi.fn();
    const props = { matches: [match], locale: "ko", fmtCpr: () => (v) => `₩${Math.round(v)}`, fmtCount: (v) => String(Math.round(v)), onApply };
    const { rerender } = render(<PlannerPlanReview {...props} today="2026-09-07" />);
    expect(screen.getByRole("heading", { name: "지난 배분안 대조 1건" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "이 대조 결과 기록" }).disabled).toBe(true);
    rerender(<PlannerPlanReview {...props} today="2026-09-08" />);
    fireEvent.click(screen.getByRole("button", { name: "이 대조 결과 기록" }));
    expect(onApply.mock.calls[0][1].actual).toContain("실제 CPI ₩143 · 계획 ₩133");
  });

  it("학습 예산 부족은 보이되 소재를 끄면 성과가 늘어난다는 수치는 없다", () => {
    const start = Date.parse("2026-06-01T00:00:00Z");
    const day = (t) => new Date(start + t * 86400000).toISOString().slice(0, 10);
    const rows = [];
    for (let t = 0; t <= 60; t += 1) {
      const cost = 70000 * (1 + 0.45 * Math.sin(t / 4.3));
      rows.push({ date: day(t), country: "KR", channel: "Meta", platform: "", creative_id: "old", cost, installs: cost / (40 * Math.pow(cost, 0.3)) });
      if (t >= 30) rows.push({ date: day(t), country: "KR", channel: "Meta", platform: "", creative_id: "bad", cost: 30000, installs: 30000 / (80 * Math.pow(30000, 0.3)) });
      if (t >= 58) rows.push({ date: day(t), country: "KR", channel: "Meta", platform: "", creative_id: "fresh", cost: 2000, installs: 1 });
    }
    const planner = prepareAllocationPlanner(rows, { unitField: "channel", metric: "installs", adv: { trendType: "auto", outlierMethod: "none" } });
    const budget = planner.allocationNodes.reduce((acc, node) => acc + node.current, 0);
    const { allocation } = allocationAt(planner, budget);
    expect(allocation.learningWarnings.map((w) => [w.creativeId, w.status])).toEqual([["fresh", "short"]]);
    const loser = loserOffScenarioAt(planner, budget);
    render(<PlannerCreativeStatus planner={planner} locale="ko" metricLabel="CPI" learningWarnings={allocation.learningWarnings} loserScenario={loser} resultLabel="설치" fmtMoney={(v) => `₩${Math.round(v)}`} fmtCount={(v) => String(Math.round(v))} />);
    const table = screen.getByRole("table", { name: "소재 상태" });
    expect(within(table).getByText(/이 배분으로는 학습 완료가 어려움: 하루 약 ₩\d+ 필요/)).toBeTruthy();
    expect(screen.queryByText(/를 끄면 같은 예산으로/)).toBeNull();
    expect(within(table).getByText("bad")).toBeTruthy();
  });
});

describe("결론 카드의 조정안·확인할 점 표", () => {
  const moves = [
    { unit: "KR · TikTok · iOS", channel: "TikTok", current: 2000000, proposed: 1400000, delta: -600000, changePct: -0.3, direction: "down", currentCpr: 1000, plannedCpr: 900, reason: { code: "down_worse", verdict: "AUCTION_COST", change: 0.2 } },
    { unit: "KR · Meta · iOS", channel: "Meta", current: 1000000, proposed: 1200000, delta: 200000, changePct: 0.2, direction: "up", currentCpr: 800, plannedCpr: 850, reason: { code: "up_daily_limit" } },
    { unit: "KR · ASA · iOS", channel: "ASA", current: 500000, proposed: 600000, delta: 100000, changePct: 0.2, direction: "up", currentCpr: null, plannedCpr: null, reason: { code: "up_high_marginal" } },
    { unit: "KR · Google · iOS", channel: "Google", current: 1000000, proposed: 1000000, delta: 0, changePct: 0, direction: "keep", reason: { code: "keep" } },
  ];
  const issues = [
    { code: "fatigue_soon", params: { unit: "KR · Meta · iOS", creative: "c1", date: "2026-10-06" } },
    { code: "unallocated", params: { amount: 250000 } },
  ];
  const fmt = { fmtMoney: (value) => `₩${Math.round(value / 10000)}만`, fmtResult: (value) => String(Math.round(value)), fmtMetric: (value) => `₩${value}` };

  for (const locale of ["ko", "en"]) it(`대상·일예산·증감 막대·지표·근거를 한 행에, 나머지는 버튼 하나로 (${locale})`, () => {
    const en = locale === "en";
    const onShowAll = vi.fn();
    render(<AllocationActionSummary moves={moves} issues={issues} locale={locale} metricLabel="CPI" resultLabel={en ? "install" : "설치"} limit={2} onShowAll={onShowAll} {...fmt} />);
    const table = screen.getByRole("table", { name: en ? "Changes by target" : "채널별 조정안" });
    const rows = [...table.querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.querySelector(".alloc-plan__unit").textContent)).toEqual(["KR · TikTok · iOS", "KR · Meta · iOS"]);
    expect(rows[0].querySelector(".alloc-plan__delta strong").textContent).toBe("−₩60만");
    expect(rows[0].querySelector(".alloc-plan__delta").textContent).toContain("−30%");
    expect(rows[0].querySelector(".alloc-plan__bar i").className).toBe("is-down");
    expect(rows[0].querySelector(".alloc-plan__bar i").style.width).toBe("50%");
    expect(rows[1].querySelector(".alloc-plan__bar i").style.width).toBe(`${(200000 / 600000) * 50}%`);
    expect(rows[0].querySelector(".alloc-plan__budget").textContent).toContain("₩200만 → ₩140만");
    expect(rows[0].querySelector(".alloc-plan__cpr").textContent).toContain("₩1000 → ₩900");
    expect(rows[0].querySelector(".alloc-plan__why").textContent).toMatch(en ? /CPI \+20% \(7d\)/ : /최근 7일 CPI \+20%/);
    // 유지 대상은 조정안이 아니다 — 변경 대상은 3개.
    fireEvent.click(screen.getByRole("button", { name: en ? "Show all 3 targets" : "전체 3개 대상 보기" }));
    expect(onShowAll).toHaveBeenCalledTimes(1);
    const issueTable = screen.getByRole("table", { name: en ? "Check these" : "확인할 점" });
    const issueRows = [...issueTable.querySelectorAll("tbody tr")].map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent));
    expect(issueRows).toHaveLength(2);
    expect(issueRows[0][1]).toBe("KR · Meta · iOS · c1");
    expect(issueRows[0][2]).toContain("2026-10-06");
    expect(issueRows[1][2]).toContain("₩25만");
    const points = allocationActionPoints({ moves, issues, locale, metricLabel: "CPI", resultLabel: "설치", ...fmt });
    expect(points).toHaveLength(5);
    expect(points.every((point) => point.text && !point.text.includes("undefined"))).toBe(true);
  });

  it("조정도 확인할 점도 없으면 표를 그리지 않는다", () => {
    render(<AllocationActionSummary moves={[moves[3]]} issues={[]} {...fmt} />);
    expect(document.querySelector(".alloc-actions table")).toBeNull();
  });
});
