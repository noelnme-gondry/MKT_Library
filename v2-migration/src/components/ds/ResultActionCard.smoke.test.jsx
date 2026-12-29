// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ResultActionCard from "./ResultActionCard";
import { useAppStore } from "@/store/useDataStore";

describe("ResultActionCard decision-first hierarchy", () => {
  beforeEach(() => {
    delete window.gtag;
    delete window.IntersectionObserver;
    useAppStore.setState({
      csvData: { raw: [], headers: [], mapping: {}, fileName: "" },
      decisionRecords: [],
      decisionPersistenceEnabled: false,
      reportDraft: { schemaVersion: 1, blocks: [], notes: [] },
    });
  });

  it("keeps signs, currency, decimals and each comparison value in one numeric span", () => {
    const values = ["₩38,571,268", "₩-12,345,678", "−$12,345.67", "$-12,345.67 → $9,876.54", "-12.5%", "1,234 건"];
    const { container } = render(<ResultActionCard headline="Numeric wrapping" analysisBasis={false} decisionReview={false} stats={values.map(value => ({ label: "Value", value }))} />);
    expect([...container.querySelectorAll(".result-action-card__stats strong")].map(node => node.textContent)).toEqual(values);
    expect([...container.querySelectorAll(".metric-value-atom")].map(node => node.textContent)).toEqual(["₩38,571,268", "₩-12,345,678", "−$12,345.67", "$-12,345.67", "$9,876.54", "-12.5%", "1,234 건"]);
  });

  // 결과 아래에 늘 펼쳐 두던 '실제 분석 범위·분모 확인' 블록은 없앴다(2026-09-24 사용자 결정).
  // 문제가 없으면 아무것도 그리지 않고, 결측·비정상 칸이 있으면 결론 옆 "!" 하나가 어느 기간의 몇 칸인지 말한다.
  it.each(["ko", "en"])("shows scope only as a red mark when a period has missing input (%s)", (locale) => {
    const periods = [{ id: "after", start: "2026-08-08", end: "2026-08-14", observations: 7, denominator: 140 }];
    const { container, rerender } = render(<ResultActionCard headline="Scope result" locale={locale} analysisBasis={false} decisionReview={false}
      scopeEvidence={{ denominatorKey: "installs", currency: "KRW", observationUnit: "cells", periods }} />);
    expect(container.querySelector(".analysis-scope-evidence")).toBeNull();
    expect(container.querySelector(".issue-mark")).toBeNull();
    rerender(<ResultActionCard headline="Scope result" locale={locale} analysisBasis={false} decisionReview={false}
      scopeEvidence={{ denominatorKey: "installs", periods: [{ ...periods[0], quality: { missing: 3, checked: 84, ratio: 3 / 84 } }] }} />);
    const mark = container.querySelector(".result-action-card__evidence .issue-mark");
    expect(mark).toBeTruthy();
    fireEvent.click(mark);
    expect(document.body.textContent).toContain("2026-08-08 ~ 2026-08-14");
    expect(document.body.textContent).toContain(locale === "en" ? "3 of 84 input cells" : "84칸 중 3칸");
  });

  it("publishes the actual result period instead of the broader upload filter", () => {
    useAppStore.setState({ dashboardFilter: { dateStart: "2026-01-01", channels: new Set(["Wrong"]) }, findingsByGroup: {} });
    render(<ResultActionCard toolId="5-2" headline="Scope result" analysisBasis={false} decisionReview={false}
      scopeEvidence={{ filters: { channels: ["Actual"] }, periods: [{ id: "after", start: "2026-08-08", end: "2026-08-14" }] }} />);
    expect(useAppStore.getState().findingsByGroup.efficiency[0].scope).toMatchObject({ dateStart: "2026-08-08", dateEnd: "2026-08-14", channels: ["Actual"] });
  });

  it.each(["ko", "en"])("merges supplied and scope notes into one counted entry (%s)", locale => {
    const { container } = render(<ResultActionCard headline="Result" locale={locale} analysisBasis={false} decisionReview={false}
      issues={["Observed-cost ceiling", "No spend pins", "Observed-cost ceiling"]}
      scopeEvidence={{ periods: [{ id: "after", start: "2026-08-08", end: "2026-08-14", quality: { missing: 3, checked: 84, ratio: 3 / 84 } }] }} />);
    const marks = container.querySelectorAll(".result-action-card__evidence .issue-mark");
    expect(marks).toHaveLength(1);
    expect(marks[0].getAttribute("aria-label")).toBe(locale === "en" ? "3 things to check" : "확인할 점 3개");
    fireEvent.click(marks[0]);
    expect(document.querySelectorAll(".issue-mark__list li")).toHaveLength(3);
    expect(document.body.textContent).toContain("Observed-cost ceiling");
    expect(document.body.textContent).toContain("2026-08-08 ~ 2026-08-14");
  });

  it("places the analysis workspace before decision and share actions", () => {
    const { container } = render(<ResultActionCard toolId="5-3" headline="Result" analysisBasis={false}
      analysisContent={<section data-testid="analysis-workspace">Analysis and checks</section>} />);
    const workspace = screen.getByTestId("analysis-workspace");
    for (const selector of [".decision-review", ".result-action-card__utilities"]) {
      const action = container.querySelector(selector);
      expect(action).toBeTruthy();
      expect(workspace.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("renders key figures before supporting prose", () => {
    const { container } = render(
      <ResultActionCard
        headline="결론"
        stats={[{ label: "즉시 교체", value: "3", emphasis: "primary" }]}
        points={[{ label: "최대 영향", text: "Meta", detail: "CPI +₩22.6" }]}
        analysisBasis={false}
        decisionReview={false}
      />,
    );

    const card = container.querySelector(".result-action-card");
    const stats = container.querySelector(".result-action-card__stats");
    const points = container.querySelector(".result-action-card__points");
    expect(card).toBeTruthy();
    expect(stats.compareDocumentPosition(points) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stats.getAttribute("aria-label")).toBe("핵심 수치");
    expect(stats.querySelector(".is-primary")).toBeTruthy();
    expect(points.querySelector(".is-structured")).toBeTruthy();
    expect(points.textContent).toContain("CPI +₩22.6");
  });

  it.each(["ko", "en"])("puts the core chart before the metrics and calculated action and opens its real editor (%s)", locale => {
    const { container } = render(<ResultActionCard toolId="5-3" locale={locale} headline="Result" analysisBasis={false}
      stats={[{ label: "Outcome", value: "12", emphasis: "primary" }]}
      decisionPrefill={{ action: "Review campaign A", reviewQuestion: "Check spend next week" }}
      points={[{ text: "Review campaign A" }, { text: "Observed evidence" }]}
      coreFigure={<figure data-testid="core-figure">Actual figure</figure>} />);
    const action = container.querySelector(".result-next-action");
    const stats = container.querySelector(".result-action-card__stats");
    expect(screen.getByTestId("core-figure").compareDocumentPosition(stats) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(stats.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector(".result-action-card__points").textContent).toBe("Observed evidence");
    fireEvent.click(within(action).getByRole("button"));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("keeps evidence in downstream findings when its screen presentation changes", () => {
    useAppStore.setState({ findingsByGroup: {} });
    render(<ResultActionCard toolId="5-2" headline="Evidence result" analysisBasis={false} decisionReview={false}
      points={[{ text: "Full supporting evidence" }]}
      pointsContent={<button type="button">Open evidence</button>} />);
    expect(screen.queryByText("Full supporting evidence")).toBeNull();
    expect(screen.getByRole("button", { name: "Open evidence" })).toBeTruthy();
    expect(useAppStore.getState().findingsByGroup.efficiency[0].detail).toBe("Full supporting evidence");
  });

  // 카드 머리에는 결과 산출물(다운로드)과 도구별 컨트롤만 둔다. 공유·상세문서·보고서·
  // 검토는 결론·수치·행동보다 뒤의 보조 줄로 내려간다 — 근거는 §5.3(동급 CTA 여럿 금지)와
  // §5.5(다음 행동 1개)이고, 값이 아니라 그 근거를 고정한다.
  it("keeps secondary actions out of the head and below the decision layer", () => {
    const { container } = render(
      <ResultActionCard
        toolId="5-3"
        headline="결론"
        stats={[{ label: "즉시 교체", value: "3" }]}
        analysisBasis={false}
      />,
    );

    const head = container.querySelector(".result-action-card__head");
    const utilities = container.querySelector(".result-action-card__utilities");
    expect(utilities).toBeTruthy();
    // 보조 동선은 머리 안에 있으면 안 된다.
    expect(head.querySelector(".result-action-card__utilities")).toBeNull();
    for (const label of ["결론 공유", "보고서에 추가", "내 프로젝트 열기"]) {
      const node = screen.getByText(label);
      expect(utilities.contains(node)).toBe(true);
      expect(head.contains(node)).toBe(false);
    }
    // 머리에 남는 것은 다운로드(그리고 도구별 controls)뿐이다.
    const headControls = head.querySelector(".result-action-card__controls");
    // 현재 결과 미리보기와 다운로드만 허용한다. 공유·저장 동선은 아래에 둔다.
    if (headControls) expect(headControls.querySelectorAll("button, a").length).toBeLessThanOrEqual(2);
    // 보조 줄은 수치·근거 뒤에 온다.
    const stats = container.querySelector(".result-action-card__stats");
    expect(stats.compareDocumentPosition(utilities) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("requires adding changed results again and restores the actual draft state on remount", () => {
    const props = { toolId: "5-3", analysisBasis: false, decisionReview: false };
    const view = render(<ResultActionCard {...props} headline="Original conclusion" />);
    fireEvent.click(screen.getByRole("button", { name: "보고서에 추가" }));
    expect(screen.getByRole("link", { name: /보고서 열기/ })).toBeTruthy();
    view.rerender(<ResultActionCard {...props} headline="Changed conclusion" />);
    expect(screen.getByRole("button", { name: "보고서에 추가" })).toBeTruthy();
    expect(useAppStore.getState().reportDraft.blocks[0].headline).toBe("Original conclusion");
    fireEvent.click(screen.getByRole("button", { name: "보고서에 추가" }));
    view.unmount();
    render(<ResultActionCard {...props} headline="Changed conclusion" />);
    expect(screen.getByRole("link", { name: /보고서 열기/ })).toBeTruthy();
    const saved = useAppStore.getState().reportDraft.blocks;
    expect(saved.map(item => item.headline)).toEqual(["Original conclusion", "Changed conclusion"]);
    expect(saved[0].id).not.toBe(saved[1].id);
  });

  it("localizes the key-figure landmark for English", () => {
    const { container } = render(
      <ResultActionCard
        locale="en"
        headline="Conclusion"
        stats={[{ label: "Headroom", value: "4" }]}
        analysisBasis={false}
        decisionReview={false}
      />,
    );
    expect(container.querySelector(".result-action-card__stats").getAttribute("aria-label")).toBe("Key figures");
  });

  it("opens the purchase gate for unpaid report exports", () => {
    render(
      <ResultActionCard
        toolId="5-3"
        headline="결론"
        analysisBasis={false}
        decisionReview={false}
      />,
    );
    fireEvent.pointerDown(screen.getByRole("button", { name: "결과 받기" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("menuitem", { name: /분석 보고서 \(Word\)/ }));
    expect(useAppStore.getState().purchasePrompt.toolId).toBe("5-3");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("does not offer an insufficient result as a report conclusion", () => {
    render(
      <ResultActionCard
        toolId="5-3"
        headline="Not enough data"
        resultState="insufficient"
        analysisBasis={false}
        decisionReview={false}
      />,
    );
    expect(screen.queryByRole("button", { name: "보고서에 추가" })).toBeNull();
  });

  it("passes an explicit decision prefill without inferring from generic points or stats", () => {
    const { container } = render(
      <ResultActionCard
        toolId="5-3"
        headline="Generic result headline"
        points={[{ text: "Do not infer this point" }]}
        stats={[{ label: "Rows", value: "120" }]}
        analysisBasis={false}
        decisionPrefill={{ action: "Explicit action", metric: "CPA", baseline: "5,240" }}
      />,
    );
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toBe("Explicit action");
    // 목표는 도구 선언(`lib/decisionGoals`)에서 오고, 원장 라벨은 프리필을 남긴다.
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("목표 (성공의 정의)").value).toBe("cpa");
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toBe("5,240");
    expect(container.querySelector(".decision-review__tape-main").textContent).toContain("Explicit action");
    expect(useAppStore.getState().decisionRecords).toHaveLength(0);
  });

  it("shows the review tape only for a real actionable result", () => {
    const card = (props = {}) => (
      <ResultActionCard
        toolId="5-3"
        headline="Result"
        analysisBasis={false}
        decisionPrefill={{ action: "Move 10% budget", metric: "CPA" }}
        {...props}
      />
    );
    const view = render(card());
    expect(view.container.querySelector(".decision-review")).toBeTruthy();

    view.rerender(card({ decisionReview: false }));
    expect(view.container.querySelector(".decision-review")).toBeFalsy();

    view.rerender(card({ tone: "bad" }));
    expect(view.container.querySelector(".decision-review")).toBeTruthy();

    view.rerender(card({ decisionPrefill: { conclusion: "No safe action" } }));
    expect(view.container.querySelector(".decision-review")).toBeFalsy();

    view.rerender(card({ decisionPrefill: { action: "   " } }));
    expect(view.container.querySelector(".decision-review")).toBeFalsy();

    useAppStore.setState({ csvData: { raw: [{ Date: "2026-01-01" }], headers: ["Date"], mapping: {}, fileName: "demo_efficiency.csv" } });
    view.rerender(card());
    expect(view.container.querySelector(".decision-review")).toBeFalsy();
    expect(useAppStore.getState().decisionRecords).toHaveLength(0);
    // 예시 데이터에서도 저장 단계가 있다는 사실과 조건은 보인다(B안) — 저장은 하지 않는다.
    const preview = view.container.querySelector(".decision-review-preview");
    expect(preview).toBeTruthy();
    expect(preview.textContent).toContain("예시 결과는 저장되지 않습니다");
    expect(preview.textContent).toContain("첫 리뷰 저장 1회는 무료이고 그 다음부터는 Pro입니다");
    expect(preview.querySelector('a[href="/start"]')).toBeTruthy();
    expect(preview.querySelector("form, input, textarea")).toBeNull();
  });

  it("keeps a real result connected to weekly decision review even without a prefilled action", () => {
    useAppStore.setState({ csvData: { raw: [{ Date: "2026-01-01" }], headers: ["Date"], mapping: {}, fileName: "uploaded.csv" } });
    const { rerender } = render(<ResultActionCard toolId="5-3" headline="Result" analysisBasis={false} decisionReview={false} />);
    expect(screen.getByRole("link", { name: "내 프로젝트 열기" }).getAttribute("href")).toBe("/weekly-review#wr-history");

    useAppStore.setState({ csvData: { raw: [{ Date: "2026-01-01" }], headers: ["Date"], mapping: {}, fileName: "demo_efficiency.csv" } });
    rerender(<ResultActionCard toolId="5-3" headline="Result" analysisBasis={false} decisionReview={false} />);
    expect(screen.queryByRole("link", { name: "내 프로젝트 열기" })).toBeNull();
  });

  it("moves the folded data basis into the result header", () => {
    const mappedRows = [{ date: "2026-07-01", cost: "100", installs: "10" }];
    useAppStore.setState({ csvData: {
      raw: [{ Date: "2026-07-01", Cost: "100", Installs: "10" }],
      headers: ["Date", "Cost", "Installs"],
      mapping: { Date: "date", Cost: "cost", Installs: "installs" },
      fileName: "allocation.csv",
      mappedRows,
      canonicalData: {
        summary: {},
        records: [{ date: "2026-07-01", dimensions: { channel: "Search" }, metrics: { cost: 100, installs: 10 } }],
      },
    } });
    const { container } = render(
      <ResultActionCard
        toolId="5-3"
        headline="Result"
        decisionPrefill={{ action: "Move 10% budget", metric: "CPA" }}
      />,
    );
    expect(container.querySelector(".decision-review")).toBeTruthy();
    expect(container.querySelector(".analysis-basis-bar")).toBeFalsy();
    // 문제가 없는 데이터면 머리에 아무 표시도 없다(예전의 빈 ⓘ 제거).
    expect(container.querySelector(".result-action-card__evidence .data-confidence-hint")).toBeNull();
    // 표시가 있다면 그것은 확인할 점("!")뿐이다.
    expect(container.querySelector(".result-action-card__evidence .info-popover-trigger:not(.issue-mark)")).toBeNull();
  });

  it("refreshes an untouched seed but never discards an in-progress draft", () => {
    const card = (action) => (
      <ResultActionCard
        toolId="5-3"
        headline="Result"
        analysisBasis={false}
        decisionPrefill={{ action, metric: "CPA" }}
      />
    );
    const view = render(card("Initial suggestion"));
    view.rerender(card("Fresh suggestion"));
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toBe("Fresh suggestion");

    fireEvent.change(screen.getByLabelText("무엇을 바꿀까요?"), { target: { value: "My edited action" } });
    view.rerender(card("Newest result suggestion"));
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toBe("My edited action");

    view.rerender(
      <ResultActionCard
        toolId="5-22"
        headline="Another tool"
        analysisBasis={false}
        decisionPrefill={{ action: "Different tool suggestion", metric: "ROAS" }}
      />,
    );
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toBe("Different tool suggestion");
  });

  it("tracks completion once and result viewing only after real visibility", async () => {
    const observers = [];
    class VisibilityObserver {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe(target) { this.target = target; }
      disconnect() {}
    }
    window.IntersectionObserver = VisibilityObserver;
    window.gtag = vi.fn();
    useAppStore.setState({ csvData: {
      raw: [{ SecretCampaign: "never-send-this" }],
      headers: ["SecretCampaign"],
      mapping: {},
      fileName: "private-client.csv",
      importSource: "csv",
    } });

    const card = (props = {}) => (
      <ResultActionCard
        toolId="5-3"
        analysisKey="telemetry-result-unique-20260804"
        analysisType="budget_allocation"
        resultState="ready"
        headline="Result"
        analysisBasis={false}
        decisionReview={false}
        {...props}
      />
    );
    const view = render(card());

    expect(window.gtag).toHaveBeenCalledWith("event", "analysis_completed", {
      tool_id: "5-3",
      interaction_source: "csv",
      row_count: 1,
      analysis_type: "budget_allocation",
      result_state: "ready",
      placement: "result_action_card",
      locale: "ko",
    });
    expect(window.gtag.mock.calls.filter((call) => call[1] === "analysis_result_viewed")).toHaveLength(0);

    await waitFor(() => expect(observers.length).toBeGreaterThan(0));
    const target = observers[0].target;
    target.tabIndex=-1;
    target.focus();
    observers[0].callback([{ target: observers[0].target, isIntersecting: true, intersectionRatio: 0.2 }]);
    expect(window.gtag.mock.calls.filter((call) => call[1] === "analysis_result_viewed")).toHaveLength(1);

    view.unmount();
    const secondView = render(card());
    const completionCalls = window.gtag.mock.calls.filter((call) => call[1] === "analysis_completed");
    expect(completionCalls).toHaveLength(1);

    secondView.unmount();
    useAppStore.setState({ csvData: {
      raw: [{ SecretCampaign: "another-private-value" }],
      headers: ["SecretCampaign"],
      mapping: {},
      fileName: "different-private-client.csv",
      importSource: "csv",
    } });
    render(card());
    expect(window.gtag.mock.calls.filter((call) => call[1] === "analysis_completed")).toHaveLength(2);
    render(card({ locale: "en" }));
    expect(window.gtag.mock.calls.filter((call) => call[1] === "analysis_completed")).toHaveLength(3);
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("private-client.csv");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("different-private-client.csv");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("never-send-this");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("another-private-value");
  });
});

it("places the core figure before actions and the sample save invitation", () => {
  useAppStore.setState({ csvData: { raw: [{}], headers: [], mapping: {}, importSource: "demo" } });
  const { container } = render(<ResultActionCard toolId="5-21" headline="Conclusion" analysisBasis={false}
    points={[{ text: "Review the change" }]} coreFigure={<figure aria-label="Core evidence">Measured values</figure>} />);
  const figure = container.querySelector("figure");
  const points = container.querySelector(".result-action-card__points");
  const preview = container.querySelector(".decision-review-preview");
  expect(preview).toBeTruthy();
  expect(figure.compareDocumentPosition(points) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(points.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
