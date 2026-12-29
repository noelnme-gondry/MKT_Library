// @vitest-environment jsdom
//
// Render-smoke for CsvUploader. Regression net for a render throw. CsvUploader
// takes a `toolId` prop (Dashboard mounts it with "5-2") and reads csvData +
// TOOL_REQUIRED/OPTIONAL_FIELDS to render the dropzone (no data) or the mapping
// grid + required-columns table (data present). Both branches must mount.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Papa from "papaparse";
import { useAppStore } from "@/store/useDataStore";
import CsvUploader from "@/components/CsvUploader";

vi.mock("papaparse", () => ({ default: { parse: vi.fn() } }));

const EMPTY_CSV = { raw: [], headers: [], mapping: {}, fileName: "" };

function seedNoData() {
  useAppStore.setState({
    currentRouteId: "5-2",
    csvGroups: { ...useAppStore.getState().csvGroups, efficiency: EMPTY_CSV },
    csvData: EMPTY_CSV,
    analyzedByGroup: {
      ...useAppStore.getState().analyzedByGroup,
      efficiency: null,
    },
    demoDisabled: false,
    csvClearedByGroup: {},
  });
}

// Valid efficiency CSV for 5-2: needs date + one of installs/actions/cost.
// mapping = { originalHeader: standardKey }.
function seedWithData() {
  const headers = ["Date", "Country", "Platform", "Channel", "Spend", "Installs"];
  const mapping = { Date: "date", Country: "country", Platform: "platform", Channel: "channel", Spend: "cost", Installs: "installs" };
  const raw = [];
  for (let d = 1; d <= 10; d++) for (const ch of ["Google", "Meta"]) {
    const cost = ch === "Google" ? 100000 + d * 3000 : 80000 + d * 2500;
    raw.push({ Date: `2026-01-${String(d).padStart(2, "0")}`, Country: "KR", Platform: "iOS", Channel: ch, Spend: cost, Installs: Math.round(cost / (ch === "Google" ? 5000 : 4200)) });
  }
  const slice = { raw, headers, mapping, fileName: "x.csv", currency: "KRW" };
  useAppStore.setState({ currentRouteId: "5-2", csvGroups: { ...useAppStore.getState().csvGroups, efficiency: slice }, csvData: slice });
}

describe("CsvUploader render smoke", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete window.gtag;
    seedNoData();
  });
  it("no-data는 업로드 화면 — 데모를 자동으로 켜지 않는다", () => {
    // 예전에는 진입 즉시 샘플 분석이 떠서 "내 데이터를 올리는 곳"이 가려졌다.
    expect(() => render(<CsvUploader toolId="5-2" />)).not.toThrow();
    expect(document.querySelector(".csv-dropzone")).toBeTruthy();
    expect(document.querySelector(".mapping-grid")).toBeFalsy();
    expect(useAppStore.getState().csvGroups.efficiency.fileName).toBe("");
  });

  it("예시 버튼은 화면에 하나만 있고 누르면 그때 로드된다", () => {
    render(<CsvUploader toolId="5-2" />);
    // 가이드가 있는 도구는 가이드가 예시 버튼을 소유한다. 두 곳에서 그리면 같은 동작의
    // 버튼이 나란히 둘 놓여 "무엇이 다른가"를 먼저 묻게 만든다.
    const demoButtons = document.querySelectorAll(".csv-entry-actions__demo, .csv-guide-example-btn");
    expect(demoButtons).toHaveLength(1);
    fireEvent.click(demoButtons[0]);
    expect(useAppStore.getState().csvGroups.efficiency.fileName).toMatch(/^demo_/);
  });

  it("/start 업로드 화면에는 도구용 예시 버튼을 두지 않는다", () => {
    // 여긴 "내 파일로 시작"이 목적이라 예시 버튼이 목적과 충돌한다.
    render(<CsvUploader toolId="start-gate" />);
    expect(document.querySelector(".csv-entry-actions__demo")).toBeFalsy();
  });
  it("with-data mounts (mapping grid)", () => {
    seedWithData();
    expect(() => render(<CsvUploader toolId="5-2" />)).not.toThrow();
    expect(document.querySelector(".mapping-grid")).toBeTruthy();
    expect(document.querySelector('[data-analysis-status="READY"]')).toBeTruthy();
    expect(document.querySelectorAll("[data-mapping-source]")).toHaveLength(6);
    expect(document.querySelectorAll("[data-mapping-target]")).toHaveLength(6);
    expect(document.querySelectorAll("[data-mapping-status]")).toHaveLength(6);
    expect(document.querySelector("[data-mapping-target]")?.getAttribute("aria-label")).toContain("이렇게 읽음");
    expect(document.querySelector(".csv-preview-table")).toBeTruthy();
    expect(document.querySelector(".csv-guide")).toBeNull();
    expect(document.querySelector(".data-journey")).toBeNull();
    expect(screen.getByText("x.csv")).toBeTruthy();
    expect(screen.getByRole("group", { name: "원본 데이터 통화" })).toBeTruthy();
  });

  // 분석이 끝났으면 결과가 먼저 보여야 한다 — 매핑표·미리보기는 한 줄 요약 뒤로 접힌다.
  // 진입 경로(사이드바·/start 목록·하단 추천)와 무관하게 분석 게이트 하나로 판단한다.
  it("분석이 끝나면 매핑을 한 줄로 접고, 편집 창에서 고친다", () => {
    seedWithData();
    act(() => { useAppStore.getState().setGroupAnalyzed("5-2"); });
    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(true);
    render(<CsvUploader toolId="5-2" />);
    const collapsed = document.querySelector(".csv-uploader--collapsed");
    expect(collapsed).toBeTruthy();
    expect(document.querySelector(".mapping-grid")).toBeNull();
    expect(document.querySelector(".csv-preview-table")).toBeNull();
    expect(collapsed.textContent).toContain("x.csv");
    // 고치는 곳은 접기가 아니라 이름 있는 편집 창(제품 SSOT §4).
    fireEvent.click(screen.getByRole("button", { name: "데이터·매핑 바꾸기" }));
    const dialog = screen.getByRole("dialog", { name: "데이터·매핑 편집" });
    expect(dialog.querySelector(".mapping-grid")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "닫기" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector(".csv-uploader--collapsed")).toBeTruthy();
  });

  it("편집 창 안에서 쓰는 업로더는 분석 후에도 펼친 채 둔다", () => {
    seedWithData();
    act(() => { useAppStore.getState().setGroupAnalyzed("5-2"); });
    render(<CsvUploader toolId="5-2" collapseWhenAnalyzed={false} />);
    expect(document.querySelector(".csv-uploader--collapsed")).toBeNull();
    expect(document.querySelector(".mapping-grid")).toBeTruthy();
  });

  // 실제 매체 export는 컬럼이 40~100개다. 고칠 두세 개가 그 안에 섞이면 매핑 화면이
  // 폼이 된다(§9). 새 판정을 만들지 않고 이미 있는 assessment 상태로 정렬·필터만 한다.
  it("확인이 필요한 컬럼을 위로 올리고 그것만 보게 걸러준다", () => {
    seedWithData();
    // 자동 매핑 신뢰도를 명시적으로 심는다 — 조건부 if 안에 단언을 두면 후보가
    // 하나도 안 잡히는 순간 검사가 조용히 사라진다(§7).
    const slice = useAppStore.getState().csvData;
    const candidates = {
      Date: [{ field: "date", confidence: 0.98, isExactFieldName: true, reasons: [] }],
      Country: [{ field: "country", confidence: 0.97, isExactFieldName: true, reasons: [] }],
      Platform: [{ field: "platform", confidence: 0.96, isExactFieldName: true, reasons: [] }],
      Channel: [{ field: "channel", confidence: 0.95, isExactFieldName: true, reasons: [] }],
      // 확신이 낮아 확인이 필요한 둘.
      Spend: [{ field: "cost", confidence: 0.4, reasons: ["별칭 근접"] }],
      Installs: [{ field: "installs", confidence: 0.72, reasons: ["별칭 근접"] }],
    };
    const withInsights = {
      ...slice,
      importInsights: { candidates, selections: slice.mapping },
    };
    useAppStore.setState({
      csvGroups: { ...useAppStore.getState().csvGroups, efficiency: withInsights },
      csvData: withInsights,
    });
    render(<CsvUploader toolId="5-2" />);

    const stateOf = (row) => row.getAttribute("class") || "";
    const statuses = [...document.querySelectorAll("[data-mapping-status]")].map(stateOf);
    const attentionIndexes = statuses
      .map((cls, index) => (/(conflict|must_confirm|review)/.test(cls) ? index : -1))
      .filter((index) => index >= 0);
    const settledIndexes = statuses
      .map((cls, index) => (/(confirmed|ignored|manual)/.test(cls) ? index : -1))
      .filter((index) => index >= 0);
    // 셋업이 실제로 "확인 필요"를 만들었는지부터 단언한다.
    expect(attentionIndexes).toHaveLength(2);
    expect(settledIndexes.length).toBeGreaterThan(0);
    // 확인 필요 항목은 정리된 항목보다 항상 앞에 온다.
    expect(Math.max(...attentionIndexes)).toBeLessThan(Math.min(...settledIndexes));

    // 켜면 그 컬럼만 남는다.
    const filter = document.querySelector(".mapping-filter button");
    expect(filter).toBeTruthy();
    expect(filter.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(filter);
    expect(filter.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelectorAll("[data-mapping-status]")).toHaveLength(attentionIndexes.length);
    // 다시 누르면 전체로 돌아온다 — 숨긴 컬럼을 영영 못 찾게 두지 않는다.
    fireEvent.click(filter);
    expect(document.querySelectorAll("[data-mapping-status]")).toHaveLength(statuses.length);
  });

  it("금액 데이터는 원본 통화를 고르기 전 분석을 열지 않는다", () => {
    seedWithData();
    const withoutCurrency = { ...useAppStore.getState().csvData };
    delete withoutCurrency.currency;
    useAppStore.setState({
      csvGroups: { ...useAppStore.getState().csvGroups, efficiency: withoutCurrency },
      csvData: withoutCurrency,
    });
    render(<CsvUploader toolId="5-2" />);

    expect(screen.queryByRole("button", { name: "데이터 분석하기" })).toBeNull();
    expect(screen.getByText(/숫자만으로 통화를 알 수 없습니다/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "달러 $" }));

    expect(useAppStore.getState().csvData.currency).toBe("USD");
    expect(useAppStore.getState().displayCurrency).toBe("USD");
    expect(screen.getByRole("button", { name: "데이터 분석하기" })).toBeTruthy();
  });

  it("uses semantic mapping only as a second stage, projected back into the same CSV mapping UI", () => {
    const headers = ["week", "ad_cost", "registrations"];
    const raw = [{ week: "2026-01-05", ad_cost: "100", registrations: "10" }];
    const bindings = [
      { sourceColumn: "week", canonicalKey: "date", role: "TIME", decision: "SUGGEST" },
      { sourceColumn: "ad_cost", canonicalKey: "media_spend", role: "MEDIA", decision: "SUGGEST" },
      { sourceColumn: "registrations", canonicalKey: "outcome_installs", role: "OUTCOME", decision: "SUGGEST" },
    ];
    const slice = {
      raw,
      headers,
      mapping: Object.fromEntries(headers.map((header) => [header, "__ignore__"])),
      mappingBindingsV2: bindings,
      semanticMapping: { bindings, candidatesByHeader: {} },
      fileName: "fallback.csv",
      currency: "KRW",
    };
    useAppStore.setState({
      currentRouteId: "start-gate",
      csvGroups: { ...useAppStore.getState().csvGroups, efficiency: slice },
      csvData: slice,
    });
    const needsSemantic = vi.fn();
    const view = render(<CsvUploader
      toolId="start-gate"
      showMappingReview
      mappingReviewStage="legacy"
      mappingReviewActionLabel="결과 열기"
      mappingReviewFallbackLabel="의미 매핑으로 계속"
      onMappingReviewNeedsSemanticFallback={needsSemantic}
      onMappingReviewConfirmed={vi.fn()}
    />);

    expect(document.querySelector(".mapping-grid")).toBeTruthy();
    expect(screen.queryByText("Semantic Mapper V2 미리보기")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "의미 매핑으로 계속" }));
    expect(needsSemantic).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().csvData.mapping).toMatchObject({ week: "date", ad_cost: "cost", registrations: "installs" });

    const semanticConfirmed = vi.fn();
    view.rerender(<CsvUploader
      toolId="start-gate"
      showMappingReview
      mappingReviewStage="semantic"
      mappingReviewActionLabel="의미 매핑 확정"
      onMappingReviewConfirmed={semanticConfirmed}
    />);
    expect(document.querySelector(".mapping-grid")).toBeTruthy();
    expect(screen.queryByText("Semantic Mapper V2 미리보기")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "의미 매핑 확정" }));
    expect(semanticConfirmed).toHaveBeenCalledTimes(1);
  });

  it("does not confirm the previous mapping during replacement and restores it on rejection", async () => {
    seedWithData();
    let parser;
    Papa.parse.mockImplementationOnce((_file, options) => { parser = options; });
    window.gtag = vi.fn();
    const { container } = render(<CsvUploader toolId="5-2" validateImport={() => null} />);
    const run = () => container.querySelector(".csv-analysis-action");
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(["invalid"], "x.csv", { type: "text/csv" })] },
    });
    await waitFor(() => expect(parser).toBeTruthy());
    expect(run().disabled).toBe(true);
    fireEvent.click(run());
    await act(async () => parser.complete({ data: [] }));
    expect(run().disabled).toBe(false);
    expect(useAppStore.getState().csvData.raw).toHaveLength(20);
    expect(window.gtag.mock.calls.some(([, event]) => ["mapping_confirmed", "analysis_started"].includes(event))).toBe(false);
  });

  it("tracks one typed analysis start for repeated confirmation of the same input", () => {
    seedWithData();
    window.gtag = vi.fn();
    render(<CsvUploader toolId="5-2" />);
    const analyze = screen.getByRole("button", { name: "데이터 분석하기" });

    fireEvent.click(analyze);
    fireEvent.click(analyze);

    const starts = window.gtag.mock.calls.filter((call) => call[1] === "analysis_started");
    expect(starts).toEqual([["event", "analysis_started", expect.objectContaining({
      tool_id: "5-2",
      analysis_type: "dashboard",
      row_count: 20,
      locale: "ko",
    })]]);
  });
  it("shows analysis feedback before opening the shared analysis gate", () => {
    seedWithData();
    const frames = [];
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(<CsvUploader toolId="5-2" />);

    fireEvent.click(screen.getByRole("button", { name: "데이터 분석하기" }));
    expect(screen.getByText("분석 중…")).toBeTruthy();
    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(false);

    act(() => frames.shift()());
    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(false);
    act(() => frames.shift()());
    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(true);
    expect(screen.queryByText("분석 중…")).toBeNull();

    requestFrame.mockRestore();
    scrollTo.mockRestore();
  });
  it("keeps one live status node across upload branch transition", () => {
    useAppStore.setState({ demoDisabled: true, csvClearedByGroup: { efficiency: true } });
    const { container } = render(<CsvUploader toolId="5-2" />);
    const statusBefore = container.querySelector('[role="status"]');
    expect(statusBefore).toBeTruthy();
    act(() => seedWithData());
    expect(container.querySelector('[role="status"]')).toBe(statusBefore);
  });

  it("lets Atlas restore focus only after the failed import releases the picker", async () => {
    seedWithData();
    let finish;
    Papa.parse.mockImplementation((_file, options) => { finish = options.complete; });
    const observed = [];
    const { container } = render(<CsvUploader toolId="5-3" entryVariant="atlas-quick" showToolGuide={false}
      onImportFailed={({ state }) => observed.push([state, container.querySelector("[data-own-picker]").disabled])} />);
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File([" "], "retry.csv", { type: "text/csv" })] },
    });
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    expect(container.querySelector("[data-own-picker]").disabled).toBe(true);
    await act(async () => finish({ data: [] }));
    expect(observed).toEqual([["empty_file", false]]);
  });

  it("tracks an empty import failure without sending the filename or values", async () => {
    useAppStore.setState({ demoDisabled: true, csvClearedByGroup: { efficiency: true } });
    window.gtag = vi.fn();
    Papa.parse.mockImplementation((_file, options) => options.complete({ data: [], meta: { fields: [] } }));
    const { container } = render(<CsvUploader toolId="5-2" />);
    const file = new File(["secret-value"], "private-client.csv", { type: "text/csv" });

    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });

    await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "data_import_failed", {
      placement: "uploader",
      tool_id: "5-2",
      interaction_source: "csv",
      state: "empty_file",
      locale: "ko",
    }));
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("private-client.csv");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("secret-value");
  });

  it("ignores a cancelled worker callback instead of reporting a late failure", async () => {
    useAppStore.setState({ demoDisabled: true, csvClearedByGroup: { efficiency: true } });
    window.gtag = vi.fn();
    let parseOptions;
    Papa.parse.mockImplementation((_file, options) => { parseOptions = options; });
    const { container } = render(<CsvUploader toolId="5-2" />);

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(["late-secret"], "cancelled-private.csv", { type: "text/csv" })] },
    });
    // 워커가 시작된 뒤 취소하는 경로와 파일을 읽는 중 취소하는 경로를 따로 확인한다.
    await waitFor(() => expect(Papa.parse).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "가져오기 취소" }));
    await act(async () => parseOptions.complete({ data: [], meta: { fields: [] } }));

    expect(window.gtag.mock.calls.filter((call) => call[1] === "data_import_failed")).toHaveLength(0);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("does not start a CSV worker after cancelling during file decoding", async () => {
    useAppStore.setState({ demoDisabled: true, csvClearedByGroup: { efficiency: true } });
    let finishRead;
    const file = new File(["date,cost\n2026-01-01,100"], "cancelled.csv");
    file.arrayBuffer = () => new Promise(resolve => { finishRead = resolve; });
    const { container } = render(<CsvUploader toolId="5-2" />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole("button", { name: "가져오기 취소" }));
    await act(async () => finishRead(new TextEncoder().encode("date,cost\n2026-01-01,100").buffer));
    expect(Papa.parse).not.toHaveBeenCalled();
    expect(useAppStore.getState().csvData.raw).toEqual([]);
  });

  it("aborts the active CSV parser and does not apply its buffered rows", async () => {
    useAppStore.setState({ demoDisabled: true, csvClearedByGroup: { efficiency: true } });
    const parser = { abort: vi.fn() };
    let parseOptions;
    Papa.parse.mockImplementation((_file, options) => {
      parseOptions = options;
      options.chunk({ data: [["date", "cost"], ["2026-01-01", "100"]] }, parser);
    });
    const { container } = render(<CsvUploader toolId="5-2" />);
    fireEvent.change(container.querySelector('input[type="file"]'), { target: { files: [new File(["data"], "cancelled.csv")] } });
    await waitFor(() => expect(Papa.parse).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "가져오기 취소" }));
    expect(parser.abort).toHaveBeenCalledOnce();
    await act(async () => parseOptions.complete());
    expect(useAppStore.getState().csvData.raw).toEqual([]);
  });

  it("tracks a required-field blocker once with aggregate counts only", async () => {
    const slice = {
      raw: [{ SecretColumn: "private-value" }],
      headers: ["SecretColumn"],
      mapping: { SecretColumn: "__ignore__" },
      fileName: "blocked-private.csv",
      importSource: "csv",
    };
    useAppStore.setState({
      currentRouteId: "5-2",
      csvGroups: { ...useAppStore.getState().csvGroups, efficiency: slice },
      csvData: slice,
      demoDisabled: true,
    });
    window.gtag = vi.fn();
    render(<CsvUploader toolId="5-2" />);

    await waitFor(() => expect(window.gtag).toHaveBeenCalledWith("event", "analysis_blocked", expect.objectContaining({
      tool_id: "5-2",
      interaction_source: "csv",
      row_count: 1,
      state: "missing_required",
      locale: "ko",
    })));
    expect(window.gtag.mock.calls.filter((call) => call[1] === "analysis_blocked")).toHaveLength(1);
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("blocked-private.csv");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("SecretColumn");
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("private-value");
  });
});
