// @vitest-environment jsdom
import { confirmReviewSave } from "@/test/reviewSaveBoundary";
import { withDeclared, withSettings } from "@/test/declaredConditions";
//
// Render-smoke for Incrementality (5-23). Asserts the component MOUNTS without
// throwing in the no-data state and with each method's demo data loaded
// (suppression + pre/post on/off), across method tab switches. Golden covers the
// pure math (incrPrePostMath / incrMath); this catches render-throw (§7).
import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import Papa from "papaparse";
import { useAppStore } from "@/store/useDataStore";
import Incrementality from "@/components/tools/Incrementality";
import { buildIncrSuppressionDemo, buildIncrPrepostDemo } from "@/utils/demoData";

function declareDesign(locale = "ko") {
  withDeclared(() => declareDesignFields(locale));
}

function declareDesignFields(locale = "ko") {
  const en = locale === "en";
  for (const [label, value] of [
    [en ? "What did you compare?" : "비교한 대상은 무엇인가요?", "person"],
    [en ? "How were the two groups split?" : "두 그룹은 어떻게 나눴나요?", "randomized"],
    [en ? "Did you fix the dates before seeing results?" : "결과를 보기 전에 기간을 정했나요?", "planned"],
    [en ? "Did a promotion, season or tracking change happen in the same period?" : "같은 기간에 프로모션·시즌·추적 방식이 바뀐 적이 있나요?", "none"],
  ]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const counts = screen.queryByLabelText(en ? "Is each person counted once over the whole period?" : "기간 전체에서 한 대상을 한 번씩만 셌나요?");
  if (counts) fireEvent.change(counts, { target: { value: "unique" } });
}

const EMPTY = { raw: [], headers: [], mapping: {}, fileName: "" };

function seed(slice) {
  useAppStore.setState({
    currentRouteId: "5-23",
    csvGroups: { ...useAppStore.getState().csvGroups, incrementality: slice },
    csvData: slice,
    decisionRecords: [],
    projectsReady: true,
    projectSwitching: false,
  });
}

function asRealResult(slice, fileName = "incrementality-real.csv") {
  return { ...slice, fileName };
}

describe("Incrementality render smoke", () => {
  beforeEach(() => seed(EMPTY));

  it("mounts in no-data state", () => {
    expect(() => render(<Incrementality />)).not.toThrow();
  });

  it("waits for project restoration before accepting an upload", () => {
    useAppStore.setState({ projectsReady: false, projectSwitching: true, decisionPersistenceEnabled: true });
    const view = render(<Incrementality />);
    const input = view.container.querySelector('input[type="file"]');
    expect(input.disabled).toBe(true);
    act(() => useAppStore.setState({ projectsReady: true, projectSwitching: false }));
    expect(input.disabled).toBe(false);
  });

  it("tracks only aggregate CSV import outcomes", async () => {
    useAppStore.setState({ demoDisabled: true });
    window.gtag = vi.fn();
    const queued = [];
    vi.spyOn(Papa, "parse").mockImplementation((file, options) => {
      queued.push({ file, options });
      return undefined;
    });
    let view = render(<Incrementality />);
    const upload = () => view.container.querySelector('input[type="file"]');

    fireEvent.change(upload(), { target: { files: [new File(["private_group,secret_metric"], "confidential-holdout.csv", { type: "text/csv" })] } });
    await waitFor(() => expect(queued).toHaveLength(1));
    await act(async () => queued[0].options.complete({
      data: ["exposed", "holdout"].map(holdout_group => ({ date:"2026-12-10", holdout_group, numerator:"10",
        denominator:"100", private_group: "classified", secret_metric: "777" })),
      errors: [],
      meta: { fields: ["date", "holdout_group", "numerator", "denominator", "private_group", "secret_metric"] },
    }));

    view.unmount();
    seed(EMPTY);
    useAppStore.setState({ demoDisabled: true });
    view = render(<Incrementality />);
    fireEvent.change(upload(), { target: { files: [new File(["broken"], "broken-secret.csv", { type: "text/csv" })] } });
    await waitFor(() => expect(queued).toHaveLength(2));
    await act(async () => queued[1].options.complete({
      data: [{ private_group: "classified", secret_metric: "777" }],
      errors: [{ type: "Quotes", code: "MissingQuotes", row: 0 }],
      meta: { fields: ["private_group", "secret_metric"] },
    }));

    const eventCalls = window.gtag.mock.calls.filter(([kind]) => kind === "event");
    expect(eventCalls).toContainEqual(["event", "data_import_success", expect.objectContaining({ tool_id: "5-23", interaction_source: "csv", row_count: 2, column_count: 6 })]);
    expect(eventCalls).toContainEqual(["event", "data_import_failed", expect.objectContaining({ tool_id: "5-23", state: "parse_error" })]);
    expect(JSON.stringify(eventCalls)).not.toMatch(/confidential-holdout|private_group|classified|secret_metric|777/);
    delete window.gtag;
  });

  it("exposes keyboard-operable method tabs", () => {
    render(<Incrementality />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tabs[1].id);
  });

  it.each(["ko", "en"])("withholds undeclared and contaminated designs, and resets declarations when the window changes (%s)", (locale) => {
    seed(asRealResult(buildIncrSuppressionDemo(), "design-result.csv"));
    render(<Incrementality locale={locale} />);
    const en = locale === "en";
    fireEvent.change(screen.getByLabelText(en ? "Holdout start date" : "홀드아웃 시작일"), { target: { value: "2024-05-12" } });
    fireEvent.change(screen.getByLabelText(en ? "Holdout end date" : "홀드아웃 종료일"), { target: { value: "2024-06-05" } });
    expect(document.querySelector(".result-action-card__headline").textContent).toMatch(en ? /exploratory until the test design is confirmed/ : /실험 설계를 확인하기 전에는 탐색용 수치입니다/);
    expect(screen.queryByLabelText(en ? "What will change?" : "무엇을 바꿀까요?")).toBeNull();
    const figure = document.querySelector(".result-action-card .tool-core-figure .result-effect");
    expect(figure).toBeTruthy();
    expect(figure.querySelector("li").dataset.tone).toBe("flat");
    declareDesign(locale);
    expect(figure.querySelector("li").dataset.tone).toBe("better");
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText(en ? "What will change?" : "무엇을 바꿀까요?")).toBeTruthy();
    withDeclared(() => fireEvent.change(screen.getByLabelText(en ? "Did you fix the dates before seeing results?" : "결과를 보기 전에 기간을 정했나요?"), { target: { value: "changed" } }));
    expect(screen.queryByLabelText(en ? "What will change?" : "무엇을 바꿀까요?")).toBeNull();
    declareDesign(locale);
    withSettings(() => fireEvent.change(screen.getByLabelText(en ? "Holdout end date" : "홀드아웃 종료일"), { target: { value: "2024-06-04" } }));
    withDeclared(() => expect(screen.getByLabelText(en ? "How were the two groups split?" : "두 그룹은 어떻게 나눴나요?").value).toBe(""));
    expect(screen.queryByLabelText(en ? "What will change?" : "무엇을 바꿀까요?")).toBeNull();
  });

  it("mounts with a suppression fixture → 결론 카드 + 다운로드", () => {
    seed(asRealResult(buildIncrSuppressionDemo(), "suppression-result.csv"));
    const { container } = render(<Incrementality />);
    expect(screen.queryByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeNull();
    expect(screen.getByText("홀드아웃 기간을 먼저 지정하세요")).toBeTruthy();
    const selects = container.querySelectorAll("select.map-select");
    fireEvent.change(selects[0], { target: { value: "2024-05-12" } });
    fireEvent.change(selects[1], { target: { value: "2024-06-05" } });
    expect(screen.getByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeTruthy();
    expect(screen.getAllByText(/결과 받기/).length).toBeGreaterThan(0);
    // 핵심 그림: 전환율 차이(%p)와 95% 구간 — 결론 카드의 CI와 같은 값이다.
    const effect = container.querySelector(".tool-core-figure .result-effect");
    expect(effect).toBeTruthy();
    expect(effect.textContent).toMatch(/%p · 95% 구간 [+−][\d.]+%p ~ [+−][\d.]+%p/);
    // 데이터가 들어오면 방법 소개는 접는다 — 결론이 첫 화면을 차지한다(§1.1c 4단계).
    expect(container.querySelector("#s-incr-method")).toBeNull();
    // 결과가 나오면 데이터 줄·기간은 맥락 한 줄로 접힌다.
    expect(container.querySelector(".report-context").textContent).toMatch(/suppression-result\.csv · .*행 · 홀드아웃 2024-05-12 ~ 2024-06-05/);
    expect(container.querySelector("#s-incr-result")).toBeTruthy();
    declareDesign();
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toMatch(/무작위 홀드아웃.*재검증/);
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toMatch(/×$/);

    fireEvent.click(screen.getByRole("button", { name: "이대로 만들기" }));
    confirmReviewSave();
    const saved = useAppStore.getState().decisionRecords.at(-1);
    expect(saved.toolId).toBe("5-23");
    expect(saved.sourcePeriod).toBe("2024-05-12 ~ 2024-06-05");
    expect(saved.action).toMatch(/제한적으로 반복.*재검증/);
    expect(saved.conclusion).toMatch(/관측.*인과효과로 확정하지 않습니다/);
    expect(saved.baseline).toMatch(/×$/);
    expect(saved.raw).toBeUndefined();
    expect(saved.fileName).toBeUndefined();
    expect(JSON.stringify(saved)).not.toContain("demo_incr_suppression.csv");
  });

  it.each([
    ["100,000","200000","1.00×"],["100000","200100","1.0005×"],["100000","199900","0.9995×"],
    ["100000","0","0.00×"],["1,00,00","200000","200"],["100000","","200"],
  ])("keeps the weekly baseline consistent with holdout spend %s and revenue %s", (spend,revenue_d7,expected) => {
    const raw = ["09","10","11"].flatMap(day => ["exposed","holdout"].map(holdout_group=>({
      date:"2026-12-"+day,holdout_group,denominator:"1000",
      numerator:day==="09" || holdout_group==="holdout" ? "100" : "200",spend,revenue_d7,
    })));
    seed(asRealResult({raw,headers:Object.keys(raw[0]),mapping:{}}));
    const {container}=render(<Incrementality />);
    const selects=container.querySelectorAll("select.map-select");
    fireEvent.change(selects[0],{target:{value:"2026-12-10"}});
    fireEvent.change(selects[1],{target:{value:"2026-12-11"}});
    expect(container.querySelector(".decision-review-launch")).toBeNull();
    declareDesign();
    fireEvent.click(container.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toBe(expected);
    const goal=screen.getByLabelText("목표 (성공의 정의)");
    expect(goal.value).toBe(expected==="200" ? "rerun:incremental_conversions" : "rerun:iroas");
    expect(screen.getByLabelText("검토일에 답할 질문").value).toContain(expected==="200" ? "증분 전환 (건)" : "iROAS (배)");
    expect(screen.queryByText(/실제값 후보를 만듭니다/)).toBeNull();
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toContain(expected==="200" ? "증분 전환" : "iROAS");
    fireEvent.change(goal,{target:{value:"cpa"}});
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toBe("");
    expect(screen.getByLabelText("검토일에 답할 질문").value).toBe("");
    fireEvent.change(goal,{target:{value:expected==="200" ? "rerun:incremental_conversions" : "rerun:iroas"}});
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toBe(expected);
  });

  it("shows a demo result without offering to save a review promise", () => {
    seed(buildIncrSuppressionDemo());
    const view = render(<Incrementality />);
    // 예시는 계획된 차단 기간을 함께 싣는다 — 기간을 고르기 전에 이미 결론이다.
    expect(screen.getByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeTruthy();
    withSettings(() => {
      const selects = document.querySelectorAll("select.map-select");
      fireEvent.change(selects[0], { target: { value: "2024-05-12" } });
      fireEvent.change(selects[1], { target: { value: "2024-06-05" } });
    });

    expect(screen.getByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeTruthy();
    expect(view.container.querySelector(".decision-review")).toBeNull();
    expect(useAppStore.getState().decisionRecords).toHaveLength(0);
  });

  it.each(["ko", "en"])("keeps supporting holdout explanations conditional (%s)", (locale) => {
    seed(buildIncrSuppressionDemo());
    const { container } = render(<Incrementality locale={locale} />);
    const text = container.textContent;
    expect(text).not.toMatch(/\(이득\)|\(profitable\)|균형\)했다는 증거|evidence the two groups were comparable/);
    expect(text).toContain(locale === "en" ? "does not establish profitability" : "이익 여부를 뜻하지 않습니다");
    expect(text).toContain(locale === "en" ? "does not establish comparability" : "비교 가능성을 입증하지는 않습니다");
  });

  it("preserves article sample data and provenance on entry", () => {
    const articleSample = { ...buildIncrSuppressionDemo(), fileName: "article-holdout.csv", importSource: "demo" };
    seed(articleSample);
    render(<Incrementality />);
    expect(useAppStore.getState().csvData).toBe(articleSample);
    fireEvent.click(screen.getByRole("tab", { name: /통제군/ }));
    expect(useAppStore.getState().csvData).toBe(articleSample);
    expect(screen.getByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeTruthy();
  });

  it("mounts with pre/post demos (on & off) → 탭 전환 후 결론 카드", () => {
    // method 기본값이 suppression이라 prepost 카드를 보려면 탭을 눌러 전환한다.
    seed(buildIncrPrepostDemo("on"));
    const on = render(<Incrementality />);
    fireEvent.click(on.getByText(/신규 켜기 \(전후\)/));
    // 예시 데이터는 켠 시점을 함께 싣는다 — 누르자마자 결론이다(2026-09-24).
    expect(on.queryByText("전환 시점을 먼저 지정하세요")).toBeNull();
    expect(on.getByText(/결론 — 신규/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "분석 근거 보기" }));
    expect(screen.getByRole("dialog").querySelector(".tool-core-figure .result-effect")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "닫기", exact: true }));
    on.unmount();
    seed(buildIncrPrepostDemo("off"));
    const off = render(<Incrementality />);
    fireEvent.click(off.getByText(/종료 \(전후\)/));
    withSettings(() => fireEvent.change(document.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-16" } }));
    expect(off.getByText(/결론 — 종료/)).toBeTruthy();
  });

  it.each(["ko", "en"])("keeps pre/post figures once and opens detailed evidence on demand (%s)", async (locale) => {
    seed(buildIncrPrepostDemo("off"));
    const view = render(<Incrementality locale={locale} />);
    const en = locale === "en";
    fireEvent.click(screen.getByRole("tab", { name: en ? /Shutdown/ : /종료/ }));
    // Tab navigation restores focus on the next animation frame. Settle that
    // transition before testing the separate dialog's focus restoration.
    await act(async () => new Promise(resolve => requestAnimationFrame(resolve)));
    const result = view.container.querySelector(".incr-prepost-result");
    expect(within(result).getAllByText(en ? "Treatment change / day" : "처리군 변화 / 일")).toHaveLength(1);
    expect(within(result).getAllByText(en ? "Control change / day" : "대조군 변화 / 일")).toHaveLength(1);
    expect(result.querySelectorAll(".result-action-card__stats")).toHaveLength(1);
    expect(result.querySelector(".alloc-card")).toBeNull();
    expect(within(result).getByLabelText(en ? "Estimated change interval" : "변화 추정 범위").textContent).not.toContain(en ? "Not estimable" : "추정 불가");
    expect(within(result).getByText(en ? /exploratory until the comparison is confirmed/ : /비교 조건을 확인하기 전에는 탐색용 수치입니다/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(result).queryByText(en ? /No pretrend violation was detected/ : /사전추세 위반은 발견되지/)).toBeNull();
    const chart = result.querySelector("#incr-prepost-chart");
    const actions = result.querySelector(".result-action-card__utilities");
    expect(chart.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const trigger = screen.getByRole("button", { name: en ? "View analysis evidence" : "분석 근거 보기" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: en ? "Analysis evidence" : "분석 근거" });
    expect(within(dialog).getByText(en ? /No pretrend violation was detected/ : /사전추세 위반은 발견되지/)).toBeTruthy();
    expect(dialog.querySelector(".result-effect")).toBeTruthy();
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("clears the explicit cutoff when switching launch → shutdown framing", () => {
    // 내 데이터는 전환 시점을 직접 지정해야 한다(예시만 시점을 함께 싣는다).
    seed(asRealResult(buildIncrPrepostDemo("on"), "prepost-real.csv"));
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-16" } });
    expect(view.getByText(/결론 — 신규/)).toBeTruthy();
    fireEvent.click(view.getByText(/종료 \(전후\)/));
    expect(view.getByText("전환 시점을 먼저 지정하세요")).toBeTruthy();
    expect(view.queryByText(/결론 — 종료/)).toBeNull();
  });

  it("stores an identified DiD as a limited English follow-up, not a causal scale action", () => {
    seed(asRealResult(buildIncrPrepostDemo("on"), "did-result.csv"));
    const view = render(<Incrementality locale="en" />);
    fireEvent.click(view.getByText(/New launch \(pre\/post\)/));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-16" } });

    declareDesign("en");
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("What will change?").value).toMatch(/limited follow-up window/);
    expect(screen.getByLabelText("Current baseline (optional)").value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Create it" }));
    confirmReviewSave();

    const saved = useAppStore.getState().decisionRecords.at(-1);
    expect(saved.toolId).toBe("5-23");
    expect(saved.locale).toBe("en");
    expect(saved.sourcePeriod).toBe("2024-04-01 ~ 2024-06-29 · cutoff 2024-05-16");
    expect(saved.conclusion).toMatch(/observed.*not a confirmed causal effect/i);
    expect(saved.action).toMatch(/revalidate DiD/i);
    expect(saved.action).not.toMatch(/scale|increase budget/i);
    expect(saved.baseline).toBe("");
  });

  it("turns a simple pre/post result only into a control-group DiD revalidation", () => {
    seed(asRealResult(buildIncrPrepostDemo("on"), "prepost-result.csv"));
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    fireEvent.click(screen.getByRole("checkbox", { name: /DiD/ }));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-16" } });

    declareDesign();
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toMatch(/대조군.*DiD.*재검증/);
    fireEvent.click(screen.getByRole("button", { name: "이대로 만들기" }));
    confirmReviewSave();
    const saved = useAppStore.getState().decisionRecords.at(-1);
    expect(saved.toolId).toBe("5-23");
    expect(saved.sourcePeriod).toBe("2024-04-01 ~ 2024-06-29 · 전환 시점 2024-05-16");
    expect(saved.conclusion).toMatch(/대조군이 없어 인과효과로 해석할 수 없습니다/);
    expect(saved.action).toBe("변경하지 않은 대조군을 추가하고 같은 전환 시점으로 DiD를 재검증한다");
    expect(saved.baseline).toBe("");
  });

  it("prefills experiment redesign instead of scaling when holdout balance fails", () => {
    seed({
      raw: [
        { date: "2024-01-01", holdout_group: "exposed", numerator: 80, denominator: 1000 },
        { date: "2024-01-01", holdout_group: "holdout", numerator: 20, denominator: 1000 },
        { date: "2024-01-02", holdout_group: "exposed", numerator: 70, denominator: 1000 },
        { date: "2024-01-02", holdout_group: "holdout", numerator: 40, denominator: 1000 },
        { date: "2024-01-03", holdout_group: "exposed", numerator: 72, denominator: 1000 },
        { date: "2024-01-03", holdout_group: "holdout", numerator: 42, denominator: 1000 },
      ],
      headers: ["date", "holdout_group", "numerator", "denominator"],
      mapping: { date: "date", holdout_group: "holdout_group", numerator: "numerator", denominator: "denominator" },
      fileName: "imbalanced-holdout.csv",
    });
    const view = render(<Incrementality />);
    fireEvent.change(view.container.querySelectorAll("select.map-select")[0], { target: { value: "2024-01-02" } });
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-01-03" } });

    declareDesign();
    fireEvent.click(document.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("무엇을 바꿀까요?").value).toMatch(/확대하지 않고.*재설계/);
    expect(screen.getByLabelText("현재 기준값 (선택)").value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "이대로 만들기" }));
    confirmReviewSave();
    const saved = useAppStore.getState().decisionRecords.at(-1);
    expect(saved.toolId).toBe("5-23");
    expect(saved.sourcePeriod).toBe("2024-01-02 ~ 2024-01-03");
    expect(saved.conclusion).toMatch(/불균형.*확대 근거로 사용할 수 없습니다/);
    expect(saved.action).toMatch(/재설계/);
  });

  it("does not infer a review action when pre-holdout balance is unavailable", () => {
    seed(buildIncrSuppressionDemo());
    const view = render(<Incrementality />);
    withSettings(() => {
      // 시작일만 바꾸면 결과가 잠시 비지만 창은 닫히지 않는다 — 같은 창에서 종료일까지 고친다.
      fireEvent.change(document.querySelectorAll("select.map-select")[0], { target: { value: "2024-05-01" } });
      expect(document.querySelector(".report-context-dialog")).toBeTruthy();
      fireEvent.change(document.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-02" } });
    });
    expect(view.container.querySelector(".report-context").textContent).toContain("홀드아웃 2024-05-01 ~ 2024-05-02");
    expect(screen.getByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeTruthy();
    expect(screen.queryByText("다음 마케팅 프로젝트로 만들기")).toBeNull();
  });

  it("replaces an incompatible demo dataset when the method changes", () => {
    seed(buildIncrSuppressionDemo());
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    expect(useAppStore.getState().csvData.fileName).toBe("demo_incr_prepost_on.csv");
    expect(view.getByText(/결론 — 신규/)).toBeTruthy();
  });

  it("blocks DiD when treatment and control have no common pre-period date", () => {
    seed({
      raw: [
        { date: "2024-01-01", group: "treatment", conversions: 10 },
        { date: "2024-01-02", group: "control", conversions: 9 },
        { date: "2024-01-03", group: "treatment", conversions: 20 },
        { date: "2024-01-03", group: "control", conversions: 11 },
      ],
      headers: ["date", "group", "conversions"],
      mapping: {},
      fileName: "missing-common-date.csv",
    });
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-01-03" } });
    expect(view.getByText(/DiD를 추정할 수 없습니다/)).toBeTruthy();
    expect(view.queryByText(/결론 — 신규/)).toBeNull();
  });

  it("marks a continuing pretrend NOT_IDENTIFIED and withholds every output", () => {
    const raw = [];
    for (let day = 1; day <= 20; day += 1) {
      const date = `2024-01-${String(day).padStart(2, "0")}`;
      const gap = (day - 1) * 10;
      raw.push({ date, group: "treatment", conversions: 100 + gap });
      raw.push({ date, group: "control", conversions: 100 });
    }
    seed({ raw, headers: ["date", "group", "conversions"], mapping: {}, fileName: "continuing-pretrend.csv" });
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-01-11" } });
    expect(view.getByText(/NOT_IDENTIFIED/)).toBeTruthy();
    expect(view.getByText(/평행추세 가정이 깨져/)).toBeTruthy();
    expect(view.queryByText(/결론 — 신규/)).toBeNull();
    expect(view.queryByText(/결과 받기/)).toBeNull();
    expect(view.container.querySelector("#incr-prepost-chart")).toBeNull();
  });

  it.each(["on","off"])("does not guess group IDs, carries daily DiD into the weekly action (%s)",direction=>{
    const raw=Array.from({length:24},(_,i)=>["0","1"].map((group,k)=>({
      date:"2026-12-"+String(i+1).padStart(2,"0"),group,conversions:100+i%3+(i>=12?(k?20:-20):0),
    }))).flat();
    seed({raw,headers:Object.keys(raw[0]),mapping:{},fileName:"test.csv"});
    const {container}=render(<Incrementality initialMethod={direction} locale="en" />);
    const fields=container.querySelectorAll(".incr-prepost-setup select");
    expect(Array.from(fields).map(x=>x.value)).toEqual(["conversions","","group","",""]);
    fireEvent.change(fields[1],{target:{value:"2026-12-13"}});
    fireEvent.change(fields[3],{target:{value:"0"}});
    expect(container.querySelector(".result-action-card")).toBeNull();
    fireEvent.change(fields[4],{target:{value:"1"}});
    const result=container.querySelector(".result-action-card__headline");
    expect(result.textContent).toMatch(/\+20.0 in treatment and -20.0 in control.*\+40.0 per day/);
    declareDesign("en");
    expect(result.textContent).toContain("does not establish causation");
    fireEvent.click(container.querySelector(".decision-review-launch"));
    expect(screen.getByLabelText("What will change?").value).toContain("+40.0 per day");
    fireEvent.click(screen.getByRole("button", { name: "Create it" }));
    confirmReviewSave();
    const saved=useAppStore.getState().decisionRecords.at(-1);
    expect(saved.conclusion).toMatch(/\+20.0 in treatment and -20.0 in control.*\+40.0 per day.*not a confirmed causal effect/);
    expect(saved.reviewQuestion).toContain("+40.0 per day");
  });

  it("reports invalid selected dates and metrics instead of silently skipping them", () => {
    const base = buildIncrPrepostDemo("on");
    seed({
      ...base,
      raw: [
        ...base.raw,
        { date: "2024-02-30", group: "treatment", conversions: 100 },
        { date: "2024-04-03", group: "control", conversions: "not-a-number" },
      ],
      fileName: "invalid-selected-rows.csv",
    });
    const view = render(<Incrementality />);
    fireEvent.click(view.getByText(/신규 켜기 \(전후\)/));
    fireEvent.change(view.container.querySelectorAll("select.map-select")[1], { target: { value: "2024-05-16" } });
    expect(view.getByText("선택한 데이터에 사용할 수 없는 행이 있어 분석을 중단했습니다")).toBeTruthy();
    expect(view.getByText(/잘못된 날짜 1행 · 비어 있거나 숫자가 아닌 지표 1행/)).toBeTruthy();
    expect(view.queryByText(/결론 — 신규/)).toBeNull();
    expect(view.queryByText(/결과 받기/)).toBeNull();
    expect(view.container.querySelector("#incr-prepost-chart")).toBeNull();
  });

  it("withholds a suppression conclusion for impossible rows", () => {
    seed({
      raw: [{ date: "2026-02-30", holdout_group: "exposed", numerator: 101, denominator: 100 }],
      headers: ["date", "holdout_group", "numerator", "denominator"],
      mapping: { date: "date", holdout_group: "holdout_group", numerator: "numerator", denominator: "denominator" },
      fileName: "invalid-holdout.csv",
    });
    render(<Incrementality />);
    expect(screen.getByText("증분을 계산할 수 없는 행이 있습니다")).toBeTruthy();
    expect(screen.queryByText(/결론 — 홀드아웃 대비 추정 차이/)).toBeNull();
  });

  it.each(["ko","en"])("holds disjoint, incomplete and incomplete pre-period comparisons (%s)", locale=>{
    const raw = [[10,"exposed"],[11,"holdout"],[12,"holdout"],[12,"exposed"]].map(([d,holdout_group])=>({
      date:"2026-12-"+d,holdout_group,numerator:holdout_group==="exposed"?200:100,denominator:1000,spend:100000,revenue_d7:500000,
    }));
    seed({raw,headers:Object.keys(raw[0]),mapping:{},fileName:"test.csv"});
    const { container }=render(<Incrementality locale={locale} />);
    const select = (index,d) => fireEvent.change(container.querySelectorAll("select.map-select")[index],{target:{value:"2026-12-"+d}});
    select(0,10);
    for(const end of [11,12]){
      select(1,end);
      const message = container.querySelector("#s-incr-result [role=alert]").textContent;
      expect(message).toContain("2026-12-10 (holdout)");
      expect(message).toContain("2026-12-11 (exposed)");
      expect(container.querySelector(".result-action-card, .decision-review-launch, #incr-suppression-chart")).toBeNull();
    }
    select(0,12);
    declareDesign(locale);
    expect(container.querySelector(".result-action-card__headline").textContent).toMatch(/사전 균형|Pre-period/);
    expect(container.querySelector(".result-action-card__stats").textContent).toContain("%p");
    expect(container.querySelector(".decision-review-launch")).toBeNull();
  });
});
