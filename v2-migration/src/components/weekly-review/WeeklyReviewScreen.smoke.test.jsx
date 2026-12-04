// @vitest-environment jsdom
import { confirmReviewSave } from "@/test/reviewSaveBoundary";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import WeeklyReviewScreen from "@/components/weekly-review/WeeklyReviewScreen";
import { HANDOVER_DISMISS_KEY, HANDOVER_SESSION_KEY, resetHandoverSnapshot } from "@/lib/weeklyReviewHandover";
import { useAppStore } from "@/store/useDataStore";
const sheetRefresh = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/components/CsvUploader", async () => {
  const { useEffect } = await import("react");
  return { default: function Uploader({ refreshRef }) {
    useEffect(() => {
      if (!refreshRef) return;
      refreshRef.current = { refreshSheet: sheetRefresh };
      return () => { refreshRef.current = null; };
    }, [refreshRef]);
    return <div data-testid="weekly-uploader" />;
  } };
});

/** 이번 주(08-31~09-06)와 지난주(08-24~08-30)를 담은 매핑 완료 행. */
function rowsFor({ worsen = true } = {}) {
  const week = (start, rows) =>
    rows.flatMap((row) =>
      Array.from({ length: 7 }, (_, day) => ({
        date: new Date(Date.UTC(2026, 7, start + day)).toISOString().slice(0, 10),
        campaign: row.campaign,
        channel: row.channel,
        cost: row.cost / 7,
        actions: row.actions / 7,
        clicks: row.clicks / 7,
        impressions: row.impressions / 7,
      })),
    );

  const previous = week(24, [
    { channel: "Google", campaign: "UAC A", cost: 30_000, actions: 3_600, clicks: 60_000, impressions: 3_000_000 },
    { channel: "Meta", campaign: "AAP", cost: 36_000, actions: 5_000, clicks: 70_000, impressions: 3_500_000 },
  ]);
  const current = week(31, worsen
    ? [
      { channel: "Google", campaign: "UAC A", cost: 44_000, actions: 3_650, clicks: 58_000, impressions: 3_100_000 },
      { channel: "Meta", campaign: "AAP", cost: 37_000, actions: 5_050, clicks: 69_000, impressions: 3_500_000 },
    ]
    : [
      { channel: "Google", campaign: "UAC A", cost: 30_200, actions: 3_610, clicks: 60_100, impressions: 3_000_000 },
      { channel: "Meta", campaign: "AAP", cost: 36_200, actions: 5_010, clicks: 70_100, impressions: 3_500_000 },
    ]);
  return [...previous, ...current];
}

function setData(rows) {
  useAppStore.getState().setCurrentRouteId("weekly-review");
  useAppStore.getState().setCsvData({ raw: rows, mapping: {}, mappedRows: rows, headers: [] });
  useAppStore.getState().setGroupAnalyzed("5-2");
}

describe("WeeklyReviewScreen", () => {
  it.each(["ko", "en"])("can refresh a connected sheet before opening the hidden uploader (%s)", async locale => {
    sheetRefresh.mockClear();
    useAppStore.setState({ decisionPersistenceEnabled: false });
    setData(rowsFor());
    useAppStore.getState().setCsvData({ ...useAppStore.getState().csvData, sheetUrl: "https://docs.google.com/spreadsheets/d/fixture" });
    useAppStore.getState().setGroupAnalyzed("5-2");
    render(<WeeklyReviewScreen locale={locale} />);
    fireEvent.click(await screen.findByRole("button", { name: locale === "en" ? "Refresh connected sheet" : "연결한 시트로 이번 주 갱신" }));
    await waitFor(() => expect(sheetRefresh).toHaveBeenCalledOnce());
  });
  beforeEach(() => {
    useAppStore.setState({ csvData: {}, decisionRecords: [], findingsByGroup: {} });
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetHandoverSnapshot(); // 스냅샷은 모듈에 굳으므로 저장소를 비운 뒤 캐시도 비운다
    window.gtag = vi.fn();
  });

  it("records an unavailable comparison after snapshot restoration without sending the input", async () => {
    const persistence = useAppStore.getState().decisionPersistenceEnabled;
    useAppStore.setState({ decisionPersistenceEnabled: false });
    setData(rowsFor().filter(row => row.date >= "2026-08-31"));
    render(<WeeklyReviewScreen />);
    await waitFor(() => expect(window.gtag.mock.calls.find(call => call[1] === "weekly_review_blocked")?.[2]).toMatchObject({
      tool_id: "weekly-review", state: "no_previous_data", locale: "ko", interaction_source: "csv",
    }));
    expect(window.gtag.mock.calls.some(call => call[1] === "weekly_review_completed")).toBe(false);
    expect(JSON.stringify(window.gtag.mock.calls)).not.toContain("UAC A");
    useAppStore.setState({ decisionPersistenceEnabled: persistence });
  });

  it("프로젝트가 없으면 업로드가 아니라 새로 만들기를 먼저 준다", () => {
    // 프로젝트를 만들러 온 사람에게 먼저 보여야 하는 것은 CSV 매핑이 아니다.
    render(<WeeklyReviewScreen />);
    expect(screen.getByRole("heading", { name: "아직 프로젝트가 없습니다." })).toBeTruthy();
    expect(screen.getByRole("button", { name: "새 프로젝트 만들기" })).toBeTruthy();
    expect(screen.queryByText(/이번 주 결론/)).toBeNull();
  });

  it("새 프로젝트 만들기는 로그인 관문을 먼저 연다", () => {
    // 관문을 지나야 업로드가 시작된다. 첫 프로젝트는 첫 리뷰 저장에서 무료로 만들어진다(§5.1.3).
    render(<WeeklyReviewScreen />);
    fireEvent.click(screen.getByRole("button", { name: "새 프로젝트 만들기" }));
    expect(screen.getByText("프로젝트는 로그인 후 이용합니다")).toBeTruthy();
  });

  it("프로젝트 목표를 다른 KPI 단위로 재사용하지 않는다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    const target = screen.getByLabelText("KPI 목표 (선택)");
    fireEvent.change(target, { target: { value: "25,000" } });
    expect(screen.getByText("목표 범위 충족")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("핵심 지표", { exact: true }), { target: { value: "roas" } });
    expect(target.value).toBe("");
    expect(screen.queryByText("목표 범위 충족")).toBeNull();
  });

  it("비교표의 캠페인을 결정 기록으로 연결한다", () => {
    setData(rowsFor({ worsen: false }));
    render(<WeeklyReviewScreen />);
    fireEvent.click(screen.getByRole("button", { name: "결정 기록: Google / UAC A" }));
    expect(document.getElementById("wr-decision-target").value).toBe("Google / UAC A");
    expect(document.getElementById("wr-decision-target").closest("[data-information-section]").tagName).toBe("SECTION");
  });

  it("유지 목표를 고를 때 판정 제한을 즉시 알린다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    fireEvent.change(screen.getByLabelText("목표 방향"), { target: { value: "hold" } });
    expect(screen.getByText(/유지 목표는 기록할 수 있지만/).getAttribute("role")).toBe("status");
    expect(screen.getByRole("navigation", { name: "주간 검토 흐름" })).toBeTruthy();
  });

  it("비교 기간을 화면에 명시한다 — 자동 판정이 틀리면 전체를 못 믿는다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.getByText("2026-08-31 ~ 2026-09-06")).toBeTruthy();
    expect(screen.getByText("2026-08-24 ~ 2026-08-30")).toBeTruthy();
  });

  it("신호가 있으면 결론·원인·행동 카드를 편다", () => {
    setData(rowsFor({ worsen: true }));
    render(<WeeklyReviewScreen />);
    expect(screen.getByRole("heading", { name: "이번 주 결론" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "왜 그랬나" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "이번 주에 할 것" })).toBeTruthy();
    // 원인은 캠페인 수준까지 좁혀야 한다(추천 블록과 표에 각각 나온다).
    expect(screen.getAllByText("Google / UAC A").length).toBeGreaterThan(0);
  });

  it("변화가 평소 범위면 원인·행동 카드를 접는다 — 그게 정상 경로다", () => {
    setData(rowsFor({ worsen: false }));
    render(<WeeklyReviewScreen />);
    expect(screen.getByText("설정한 확인 기준을 넘는 변화가 없습니다.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "왜 그랬나" })).toBeNull();
    expect(screen.getByText("내 다음 결정 기록").closest("[data-information-section]").tagName).toBe("SECTION");
  });

  it("결과 비중이 비용 비중으로 오독되지 않게 라벨을 단다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.getByText(/“결과 비중”은 비용이 아니라 전환 건수의 비중입니다/)).toBeTruthy();
  });

  it("추천과 내 결정을 나눠 그리고, 저장되는 것은 사용자가 고른 값이다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.getByText("Growth Opt 추천")).toBeTruthy();
    expect(screen.getByText("내 결정")).toBeTruthy();

    const decrease = screen.getByRole("button", { name: "감액" });
    fireEvent.click(decrease);
    expect(decrease.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "이 결정 저장" }));
    confirmReviewSave();
    expect(screen.getByText(/다음 주에 이 결정의 결과를 확인/).getAttribute("role")).toBe("status");
  });

  it("보고서에 기간과 성과가 자동으로 들어간다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    const report = document.querySelector(".wr-report").textContent;
    expect(report).toMatch(/Weekly Performance Review/);
    expect(report).toMatch(/2026-08-31 ~ 2026-09-06/);
    expect(report).toMatch(/■ 성과/);
  });

  it("지난 결정은 접기가 아니라 목록이고, 계정 저장과 한 자리다", () => {
    // 접기는 열기 전까지 몇 건인지·무엇인지 보이지 않아 "무엇을 검토해야 하나"에
    // 답하지 못한다. 그리고 "지난 결정"과 "계정에 저장한 결정"을 따로 두면 한
    // 기기에서는 거의 같아 보여 차이를 아무도 설명할 수 없다.
    setData(rowsFor());
    useAppStore.setState({ decisionRecords: [] });
    render(<WeeklyReviewScreen />);
    expect(screen.queryByText(/지난 결정 전체 보기/)).toBeNull();
    expect(screen.getByRole("heading", { name: "저장한 마케팅 프로젝트" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "계정에 저장한 결정" })).toBeNull();
    expect(document.querySelectorAll("h1")).toHaveLength(1);
  });

  it("다음 주 CSV 접기를 결과 화면에 두지 않는다", () => {
    // 이번 분석을 보러 온 사람에게 다음 기간 파일을 지금 묻는 이유를 설명할 수 없다.
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.queryByText(/다음 주 CSV 올리기/)).toBeNull();
  });

  it("기준·기간을 사용자가 바꿀 수 있다 — 자동 판정이 틀리면 고칠 방법이 있어야 한다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    const kpi = screen.getByLabelText("핵심 지표");
    expect(kpi.value).toBe("cpa");
    fireEvent.change(kpi, { target: { value: "roas" } });
    expect(kpi.value).toBe("roas");

    const period = screen.getByLabelText("비교 기간");
    fireEvent.change(period, { target: { value: "custom" } });
    expect(screen.getByLabelText("이번 시작").value).toBe("2026-08-31");
  });

  it("저장된 주간 기록이 없으면 평소 범위를 모른다고 말한다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.getByText(/비교 가능한 주간 기록이 없어 평소 변동 범위는 아직 모릅니다/)).toBeTruthy();
  });

  it("결정을 저장하면 목표·가드레일이 함께 기록된다 — 그래야 다음 주에 판정된다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    fireEvent.click(screen.getByRole("button", { name: "감액" }));
    fireEvent.change(screen.getByLabelText("크기"), { target: { value: "-10%" } });
    fireEvent.change(screen.getByLabelText("검토일"), { target: { value: "2026-09-16" } });
    fireEvent.click(screen.getByText("재검토 기준 · 선택"));
    fireEvent.change(screen.getByPlaceholderText("8.00"), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "이 결정 저장" }));
    confirmReviewSave();

    const saved = useAppStore.getState().decisionRecords[0];
    expect(saved.actionKind).toBe("decrease_budget");
    expect(saved.actionAmount).toBe("-10%");
    expect(saved.guardrailMetric).toBe("cpa");
    expect(saved.guardrailValue).toBe("9");
    expect(saved.reviewDate).toBe("2026-09-16");
    expect(saved.actionTarget).toBeTruthy(); // 추천 대상이 기본값으로 들어간다
  });

  it("가드레일이 비면 판정할 수 없다고 미리 알린다 — 강제하지는 않는다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen />);
    expect(screen.getByText(/가드레일을 비우면 다음 주에 자동으로 판정할 수 없습니다/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "이 결정 저장" }).disabled).toBe(false);
  });

  it("지난 결정이 있으면 판정이 화면에 붙는다", () => {
    setData(rowsFor());
    useAppStore.setState({
      decisionRecords: [{
        id: "d1", createdAt: "2026-08-25T00:00:00.000Z",
        actionKind: "increase_budget", actionTarget: "Google / UAC A", actionAmount: "+15%",
        goalMetric: "conversions", goalDirection: "up",
        guardrailMetric: "cpa", guardrailOp: "lte", guardrailValue: 20,
      }],
    });
    render(<WeeklyReviewScreen />);
    expect(screen.getByRole("heading", { name: "지난 결정 이후의 관측" })).toBeTruthy();
    // 대상을 못 찾으면 "확인 불가"가 뜬다 — 합성 라벨이 실제로 매칭되는지 본다.
    expect(screen.queryByText("대상 데이터가 없어 확인 불가")).toBeNull();
  });

  it("v8 옛 결정은 판정 불가로 두고 추측하지 않는다", () => {
    setData(rowsFor());
    useAppStore.setState({
      decisionRecords: [{ id: "d0", createdAt: "2026-08-25T00:00:00.000Z", action: "Meta 예산 증액" }],
    });
    render(<WeeklyReviewScreen />);
    expect(screen.getByText("판정 불가")).toBeTruthy();
    expect(screen.getByText(/목표·가드레일 또는 관측 근거가 부족/)).toBeTruthy();
  });

  it("EN도 같은 구조로 렌더된다", () => {
    setData(rowsFor());
    render(<WeeklyReviewScreen locale="en" />);
    expect(screen.getByRole("heading", { name: "My projects" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Why" })).toBeTruthy();
    expect(screen.getByText(/“Result share” is the share of conversions/)).toBeTruthy();
  });
});

describe("도치 인수인계 안내", () => {
  beforeEach(() => {
    useAppStore.setState({ csvData: {}, decisionRecords: [], findingsByGroup: {} });
    window.localStorage.clear();
    window.sessionStorage.clear();
    resetHandoverSnapshot(); // 스냅샷은 모듈에 굳으므로 저장소를 비운 뒤 캐시도 비운다
    window.gtag = vi.fn();
  });

  it("결정이 없는 새 사용자에게는 뜨지 않는다 — 없어진 화면을 설명하는 건 소음이다", () => {
    render(<WeeklyReviewScreen />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("결정이 있으면 한 번 뜨고, 몇 건이 남아 있는지 말한다", () => {
    useAppStore.setState({ decisionRecords: [{ id: "a" }, { id: "b" }] });
    render(<WeeklyReviewScreen />);
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toMatch(/지난 결정은 이제 내 프로젝트에 있어요/);
    expect(dialog.textContent).toMatch(/결정 2건은 그대로 있습니다/);
  });

  it("같은 방문 중에는 다시 뜨지 않는다", () => {
    useAppStore.setState({ decisionRecords: [{ id: "a" }] });
    const first = render(<WeeklyReviewScreen />);
    expect(screen.getByRole("dialog")).toBeTruthy();
    first.unmount();
    resetHandoverSnapshot(); // 새 마운트는 저장소를 다시 읽는다
    render(<WeeklyReviewScreen />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("‘알겠어요’는 영구적으로 끈다", () => {
    useAppStore.setState({ decisionRecords: [{ id: "a" }] });
    const first = render(<WeeklyReviewScreen />);
    fireEvent.click(screen.getByRole("button", { name: "알겠어요" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(HANDOVER_DISMISS_KEY)).toBe("1");

    first.unmount();
    window.sessionStorage.removeItem(HANDOVER_SESSION_KEY); // 새 방문
    resetHandoverSnapshot();
    render(<WeeklyReviewScreen />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ESC로 닫히고, 세션 표식만 남아 영구 끄기와 구분된다", () => {
    useAppStore.setState({ decisionRecords: [{ id: "a" }] });
    render(<WeeklyReviewScreen />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(window.localStorage.getItem(HANDOVER_DISMISS_KEY)).toBeNull();
    expect(window.sessionStorage.getItem(HANDOVER_SESSION_KEY)).toBe("1");
  });
});


it("주간 리뷰에서 새로 저장한 결정은 재방문해도 이전 화면 안내를 열지 않는다", () => {
  window.localStorage.clear(); window.sessionStorage.clear(); resetHandoverSnapshot();
  useAppStore.setState({ decisionRecords: [{ id: "weekly", toolId: "weekly-review" }], decisionSessionRecordIds: new Set() });
  render(<WeeklyReviewScreen />);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("이전 화면 안내는 포커스를 내부로 옮기고 순환한 뒤 원래 위치로 돌린다", () => {
  window.localStorage.clear(); window.sessionStorage.clear(); resetHandoverSnapshot();
  useAppStore.setState({ decisionRecords: [{ id: "old", toolId: "5-2" }], decisionSessionRecordIds: new Set() });
  const trigger = document.createElement("button"); document.body.appendChild(trigger); trigger.focus();
  render(<WeeklyReviewScreen />);
  const dialog = screen.getByRole("dialog");
  expect(dialog.contains(document.activeElement)).toBe(true);
  const first = document.activeElement;
  fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "알겠어요" }));
  fireEvent.keyDown(document, { key: "Tab" });
  expect(document.activeElement).toBe(first);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(document.activeElement).toBe(trigger);
  trigger.remove();
});


it("프로젝트 CPA 목표를 적용하면 낮을수록 좋음과 상한 가드레일을 함께 채운다", () => {
  useAppStore.setState({ decisionRecords: [] }); setData(rowsFor());
  render(<WeeklyReviewScreen />);
  fireEvent.change(screen.getByLabelText("KPI 목표 (선택)"), { target: { value: "12" } });
  fireEvent.click(screen.getByRole("button", { name: "프로젝트 KPI·목표 적용" }));
  expect(screen.getByLabelText("목표 방향").value).toBe("down");
  expect(screen.getByLabelText("가드레일 비교").value).toBe("lte");
  expect(screen.getByLabelText("가드레일 값").value).toBe("12");
});
