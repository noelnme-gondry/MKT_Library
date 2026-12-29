import { activePro } from "@/test/proEntitlement";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { useAppStore, persistPartialize, persistMigrate, TOOL_GROUP, groupForRoute } from "./useDataStore.js";
import { buildGroupMap } from "@/lib/toolGroups";

describe("useDataStore · viewConfig 액션", () => {
  beforeEach(() => useAppStore.setState({ viewConfig: {}, entitlement: activePro() }));

  it("setViewConfig가 scope별로 patch 병합(기본 hidden/order 채움)", () => {
    useAppStore.getState().setViewConfig("5-2:scorecard", { hidden: ["ctr"] });
    const cfg = useAppStore.getState().viewConfig["5-2:scorecard"];
    expect(cfg).toEqual({ hidden: ["ctr"], order: [] });
  });

  it("연속 patch는 기존 값 유지하며 병합", () => {
    const { setViewConfig } = useAppStore.getState();
    setViewConfig("s1", { hidden: ["a"] });
    setViewConfig("s1", { order: ["b", "a"] });
    expect(useAppStore.getState().viewConfig.s1).toEqual({ hidden: ["a"], order: ["b", "a"] });
  });

  it("scope는 서로 독립", () => {
    const { setViewConfig } = useAppStore.getState();
    setViewConfig("s1", { hidden: ["a"] });
    setViewConfig("s2", { hidden: ["z"] });
    expect(useAppStore.getState().viewConfig.s1.hidden).toEqual(["a"]);
    expect(useAppStore.getState().viewConfig.s2.hidden).toEqual(["z"]);
  });

  it("resetViewConfig가 해당 scope만 제거", () => {
    const { setViewConfig, resetViewConfig } = useAppStore.getState();
    setViewConfig("s1", { hidden: ["a"] });
    setViewConfig("s2", { hidden: ["z"] });
    resetViewConfig("s1");
    expect(useAppStore.getState().viewConfig.s1).toBeUndefined();
    expect(useAppStore.getState().viewConfig.s2).toBeDefined();
  });
});

describe("useDataStore · persist 불변식(동의한 요약만 저장, 원본 CSV 제외 §2.2)", () => {
  beforeEach(() => useAppStore.setState({ entitlement: activePro() }));
  it("partialize는 설정과 opt-in 상태만 남기고 원본 데이터·필터 제외", () => {
    const fakeState = {
      viewConfig: { "5-2:scorecard": { hidden: ["ctr"], order: [] } },
      customMetrics: { "5-2:viz-kpi": [{ id: "cm_1", name: "이익", op: "sub", a: "revenue", b: "cost" }] },
      csvGroups: { efficiency: { raw: [{ secret: 1 }] } },
      csvData: { raw: [{ secret: 2 }], mapping: { x: "cost" } },
      dashboardFilter: { platforms: new Set(["iOS"]) },
      eventMarkers: [{ id: "m1", date: "2026-01-05", label: "브랜드 캠페인 시작" }],
      isDarkMode: true,
    };
    const persisted = persistPartialize({ ...fakeState, customCharts: { s: [{ id: "ch_1" }] } });
    // eventMarkers는 사용자가 직접 입력한 날짜 + 짧은 라벨이라 원본 CSV가 아니다(§2.2 비대상).
    // 저장하지 않으면 새로고침마다 사라져 "왜 이랬는지" 기록 장치가 매번 증발했다.
    expect(Object.keys(persisted).sort()).toEqual(["activeProjectId", "analystMode", "customCharts", "customMetrics", "decisionPersistenceEnabled", "decisionPersistencePreferenceSet", "eventMarkers", "preferredSourceCurrency", "viewConfig"]);
    expect(persisted.eventMarkers).toEqual([{ id: "m1", date: "2026-01-05", label: "브랜드 캠페인 시작", type: "other" }]);
    expect(persisted.analystMode).toBe(false);
    expect(persisted.decisionPersistenceEnabled).toBe(false);
    expect(persisted.decisionRecords).toBeUndefined();
    expect(persisted.viewConfig).toBe(fakeState.viewConfig);
    expect(persisted.customMetrics).toBe(fakeState.customMetrics);
    // 원본 데이터 키가 저장 payload에 절대 없어야 함
    expect(persisted.csvGroups).toBeUndefined();
    expect(persisted.csvData).toBeUndefined();
    expect(persisted.dashboardFilter).toBeUndefined();
    // JSON 직렬화해도 민감 원본 문자열이 새어나가지 않음
    const json = JSON.stringify(persisted);
    expect(json).not.toContain("secret");
    expect(json).not.toContain("iOS");
  });

  it("persistMigrate — 현재 스키마는 안전한 결정 요약만 통과", () => {
    const persisted = { viewConfig: { s1: { hidden: ["a"], order: [] } }, customMetrics: {}, customCharts: {} };
    expect(persistMigrate(persisted, 2)).toEqual({ ...persisted, analystMode: false, decisionPersistenceEnabled: false, decisionPersistencePreferenceSet: false });
  });

  it("구 스키마와 opt-out 상태에서는 결정 기록을 영속 payload에서 제거", () => {
    const persisted = { decisionPersistenceEnabled: true, decisionRecords: [{ action: "A", raw: [{ secret: 1 }] }] };
    expect(persistMigrate(persisted, 1)).toEqual({ analystMode: false, decisionPersistenceEnabled: false, decisionPersistencePreferenceSet: false });
  });

  it("analystMode는 설정으로만 영속되고 구 payload는 기본 off", () => {
    expect(persistPartialize({ viewConfig: {}, customMetrics: {}, customCharts: {}, analystMode: true })).toMatchObject({ analystMode: true });
    expect(persistMigrate({ analystMode: true }, 2).analystMode).toBe(false);
    expect(persistMigrate({ analystMode: true }, 3).analystMode).toBe(true);
  });

  it("새 설치는 기본 ON이고, 구 결정-요약 동의는 원본 파일 동의로 확대하지 않는다", () => {
    expect(useAppStore.getState().decisionPersistenceEnabled).toBe(true);
    expect(persistMigrate({ decisionPersistenceEnabled: false }, 3).decisionPersistenceEnabled).toBe(false);
    expect(persistMigrate({ decisionPersistenceEnabled: true, decisionRecords: [{ id: "d1", action: "A" }] }, 4)).toMatchObject({
      decisionPersistenceEnabled: false,
      decisionPersistencePreferenceSet: false,
      decisionRecords: [{ id: "d1", action: "A" }],
    });
    expect(persistMigrate({ decisionPersistenceEnabled: true, decisionRecords: [{ id: "d1", action: "A" }] }, 5)).toMatchObject({
      decisionPersistenceEnabled: true,
      decisionRecords: [{ id: "d1", action: "A" }],
    });
  });

  it("구 동의 결정 기록은 새 저장 범위를 선택할 때까지 보존하고 거절 뒤 제거한다", () => {
    const migrated = persistMigrate({
      viewConfig: {}, customMetrics: {}, customCharts: {},
      decisionPersistenceEnabled: true,
      decisionRecords: [{ id: "d1", toolId: "5-2", action: "기존 결정" }],
    }, 4);
    const pendingChoice = persistPartialize(migrated);
    expect(pendingChoice.decisionPersistenceEnabled).toBe(false);
    expect(pendingChoice.decisionPersistencePreferenceSet).toBe(false);
    expect(pendingChoice.decisionRecords).toEqual([expect.objectContaining({ id: "d1", action: "기존 결정" })]);

    const declined = persistPartialize({ ...migrated, decisionPersistencePreferenceSet: true });
    expect(declined.decisionRecords).toBeUndefined();
  });

  it("명시적 opt-in 때도 allowlist 결정 요약만 저장", () => {
    const fakeState = {
      viewConfig: {}, customMetrics: {}, customCharts: {}, decisionPersistenceEnabled: true,
      decisionRecords: [{
        id: "decision_1", toolId: "5-2", action: "예산 조정", reviewDate: "2026-08-08",
        raw: [{ secret: "row-value" }], csvData: { fileName: "private.csv" }, inputSignature: "private.csv|10",
      }],
    };
    const persisted = persistPartialize(fakeState);
    expect(persisted.decisionRecords).toHaveLength(1);
    expect(persisted.decisionRecords[0]).toMatchObject({ id: "decision_1", toolId: "5-2", action: "예산 조정" });
    const json = JSON.stringify(persisted);
    expect(json).not.toContain("row-value");
    expect(json).not.toContain("private.csv");
  });

  it("addCustomMetric/removeCustomMetric — scope별 정의 추가·삭제", () => {
    useAppStore.setState({ customMetrics: {} });
    useAppStore.getState().addCustomMetric("5-2:viz-kpi", { name: "이익", op: "sub", a: "revenue", b: "cost" });
    const list = useAppStore.getState().customMetrics["5-2:viz-kpi"];
    expect(list).toHaveLength(1);
    expect(list[0].id).toMatch(/^cm_/);
    expect(list[0].name).toBe("이익");
    useAppStore.getState().removeCustomMetric("5-2:viz-kpi", list[0].id);
    expect(useAppStore.getState().customMetrics["5-2:viz-kpi"]).toHaveLength(0);
  });

  it("requestAd는 전면 광고 없이 분석 콜백을 즉시 실행", () => {
    let executed = false;
    useAppStore.getState().requestAd(() => { executed = true; });
    expect(executed).toBe(true);
  });

  it("결정 기록은 도구 간 세션에서 공유하고 opt-out해도 현재 세션 기록은 유지", () => {
    useAppStore.setState({ decisionRecords: [], decisionPersistenceEnabled: false });
    useAppStore.getState().addDecisionRecord({ toolId: "5-2", action: "Meta 예산 감액", raw: [{ secret: 1 }] });
    const record = useAppStore.getState().decisionRecords[0];
    expect(record).toMatchObject({ toolId: "5-2", action: "Meta 예산 감액", status: "pending" });
    expect(record.id).toMatch(/^decision_/);
    expect(record.id).not.toMatch(/^decision_\d+$/);
    expect(record.raw).toBeUndefined();
    useAppStore.getState().updateDecisionRecord(record.id, { actual: "CPA 4,980", csvData: { raw: [1] } });
    expect(useAppStore.getState().decisionRecords[0].status).toBe("pending");
    expect(useAppStore.getState().decisionRecords[0].csvData).toBeUndefined();
    useAppStore.getState().setDecisionPersistenceEnabled(true);
    useAppStore.getState().setDecisionPersistenceEnabled(false);
    expect(useAppStore.getState().decisionRecords).toHaveLength(1);
  });

  it("record_id가 있는 CSV를 반복 import하면 같은 결정을 갱신하고 중복하지 않음", () => {
    useAppStore.setState({ decisionRecords: [] });
    useAppStore.getState().importDecisionRecords([{ record_id: "decision_9", tool_id: "5-3", action: "예산 유지", actual: "" }]);
    useAppStore.getState().importDecisionRecords([{ record_id: "decision_9", tool_id: "5-3", action: "예산 유지", actual: "CPA 4,900", status: "reviewed" }]);
    expect(useAppStore.getState().decisionRecords).toHaveLength(1);
    expect(useAppStore.getState().decisionRecords[0]).toMatchObject({ id: "decision_9", actual: "CPA 4,900", status: "reviewed" });
  });

  it("다른 브라우저의 동일 legacy record_id가 기존 결정을 덮어쓰지 않음", () => {
    useAppStore.setState({
      decisionRecords: [{
        id: "decision_1", toolId: "5-2", locale: "ko", conclusion: "", action: "기존 예산 결정",
        hypothesis: "", metric: "CPA", baseline: "", reviewQuestion: "", reviewDate: "", sourcePeriod: "",
        actual: "", learning: "", status: "pending", createdAt: "", updatedAt: "",
      }],
    });
    useAppStore.getState().importDecisionRecords([{ record_id: "decision_1", tool_id: "9-6", action: "다른 기기의 소재 교체" }]);
    const records = useAppStore.getState().decisionRecords;
    expect(records).toHaveLength(2);
    expect(records.find((record) => record.id === "decision_1")).toMatchObject({ toolId: "5-2", action: "기존 예산 결정" });
    expect(records.find((record) => record.action === "다른 기기의 소재 교체").id).not.toBe("decision_1");
  });
});

describe("useDataStore · CSV grain별 필터 승계", () => {
  beforeEach(() => {
    const empty = {
      dateStart: null,
      dateEnd: null,
      platforms: new Set(),
      countries: new Set(),
      channels: new Set(),
      sources: new Set(),
    };
    useAppStore.setState({
      currentRouteId: "5-2",
      dashboardFilter: empty,
      dashboardFilterGroups: { efficiency: empty },
    });
  });

  it("같은 efficiency grain에서는 채널·기간 필터를 승계", () => {
    useAppStore.getState().setDashboardFilter({
      dateStart: "2026-07-01",
      channels: new Set(["Google"]),
    });
    useAppStore.getState().setCurrentRouteId("5-21");
    const filter = useAppStore.getState().dashboardFilter;
    expect(filter.dateStart).toBe("2026-07-01");
    expect([...filter.channels]).toEqual(["Google"]);
  });

  it("다른 grain으로 이동하면 efficiency 필터를 전달하지 않음", () => {
    useAppStore.getState().setDashboardFilter({ channels: new Set(["Google"]) });
    useAppStore.getState().setCurrentRouteId("5-18");
    expect([...useAppStore.getState().dashboardFilter.channels]).toEqual([]);
    useAppStore.getState().setCurrentRouteId("5-2");
    expect([...useAppStore.getState().dashboardFilter.channels]).toEqual(["Google"]);
  });

  it("주간 리뷰는 다른 도구의 이질 데이터 대신 효율 CSV를 읽는다", () => {
    const responseSlice = { raw: [{ week: "2026-08-03" }], headers: ["week"], mapping: {}, fileName: "response.csv" };
    useAppStore.setState({
      activeDataGroup: "response",
      csvGroups: { ...useAppStore.getState().csvGroups, response: responseSlice },
    });
    useAppStore.getState().setCurrentRouteId("weekly-review");
    expect(useAppStore.getState().activeDataGroup).toBe("efficiency");
    expect(useAppStore.getState().csvData).toBe(useAppStore.getState().csvGroups.efficiency);
    expect(useAppStore.getState().csvGroups.response).toBe(responseSlice);
  });

  // TOOL_GROUP에 있는데 csvGroups에 슬라이스가 없으면 미러가 undefined가 되고,
  // csvData.headers 같은 직접 접근이 렌더 throw로 도구를 통째로 죽인다(5-24 사고).
  it("슬라이스 없는 그룹으로 이동해도 csvData 미러는 빈 객체", () => {
    const restore = useAppStore.getState().csvGroups;
    try {
      useAppStore.setState({ csvGroups: { ...restore, aha: undefined } });
      useAppStore.getState().setCurrentRouteId("5-20");
      expect(useAppStore.getState().csvData).toMatchObject({ raw: [], headers: [], mapping: {} });
    } finally {
      // 스토어는 파일 내 테스트가 공유하는 싱글턴 — 지운 슬라이스를 되돌리지 않으면
      // 뒤 테스트가 실행 순서에 따라 깨진다(flaky).
      useAppStore.setState({ csvGroups: restore });
    }
  });

  // /start는 도구가 아니지만 efficiency 슬라이스에 쓴다. 읽는 그룹(activeDataGroup)과
  // 쓰는 그룹(groupForRoute)이 갈리면 업로드 직후 재진입에서 미러가 비어 보인다.
  it("시작 화면 업로드는 효율 슬라이스에 저장되고 재진입해도 유지", () => {
    const uploaded = { raw: [{ date: "2026-08-01" }], headers: ["date"], mapping: { date: "date" }, fileName: "mine.csv" };
    useAppStore.getState().setCurrentRouteId("5-20");
    useAppStore.getState().setCurrentRouteId("start-gate");
    useAppStore.getState().setCsvData(uploaded);

    // 효율 업로드는 통화 선언을 묻지 않고 기본값(한국어 화면 → 원)으로 채운다.
    const stored = { ...uploaded, currency: "KRW" };
    expect(useAppStore.getState().csvGroups.efficiency).toEqual(stored);
    useAppStore.getState().setCurrentRouteId("weekly-review");
    useAppStore.getState().setCurrentRouteId("start-gate");
    expect(useAppStore.getState()).toMatchObject({ activeDataGroup: "efficiency", csvData: stored });
  });

  it("도치 결과 업로드도 읽기·쓰기 모두 효율 슬라이스를 사용", () => {
    const uploaded = { raw: [{ week: "2026-08-03" }], headers: ["week"], mapping: { week: "date" }, fileName: "dochi.csv" };
    useAppStore.getState().setCurrentRouteId("5-28");
    useAppStore.getState().setCurrentRouteId("dochi-result");
    useAppStore.getState().setCsvData(uploaded);

    expect(groupForRoute("dochi-result")).toBe("efficiency");
    const stored = { ...uploaded, currency: "KRW" };
    expect(useAppStore.getState().csvGroups.efficiency).toEqual(stored);
    useAppStore.getState().setCurrentRouteId("weekly-review");
    useAppStore.getState().setCurrentRouteId("dochi-result");
    expect(useAppStore.getState()).toMatchObject({ activeDataGroup: "efficiency", csvData: stored });
  });
});

describe("useDataStore · 원본 데이터 통화 기본값", () => {
  const upload = (extra = {}) => ({ raw: [{ cost: "100" }], headers: ["cost"], mapping: { cost: "cost" }, fileName: "mine.csv", ...extra });
  // 스토어는 <html lang>에서 로케일을 읽는다. 이 스위트는 node 환경이라 문서를 흉내 낸다.
  const setLang = (lang) => { globalThis.document = { documentElement: { lang } }; };
  afterEach(() => { delete globalThis.document; useAppStore.setState({ preferredSourceCurrency: null }); });

  it("처음 쓰는 사람은 한국어 화면이면 원, 영어 화면이면 달러", () => {
    useAppStore.getState().setCurrentRouteId("5-2");
    useAppStore.getState().setCsvData(upload());
    expect(useAppStore.getState().csvData.currency).toBe("KRW");
    setLang("en");
    useAppStore.getState().setCsvData(upload());
    expect(useAppStore.getState().csvData).toMatchObject({ currency: "USD" });
    expect(useAppStore.getState().displayCurrency).toBe("USD");
  });

  it("마지막으로 고른 통화가 언어 기본값보다 우선하고, 이미 선언된 값·다른 그룹·데모는 건드리지 않는다", () => {
    useAppStore.getState().setPreferredSourceCurrency("USD");
    useAppStore.getState().setCurrentRouteId("5-3");
    useAppStore.getState().setCsvData(upload());
    expect(useAppStore.getState().csvData.currency).toBe("USD");
    useAppStore.getState().setCsvData(upload({ currency: "KRW" }));
    expect(useAppStore.getState().csvData.currency).toBe("KRW");
    useAppStore.getState().setCurrentRouteId("5-20");
    useAppStore.getState().setCsvData(upload());
    expect(useAppStore.getState().csvData.currency).toBeUndefined();
    useAppStore.getState().setCurrentRouteId("5-2");
    useAppStore.getState().setCsvData(upload({ importSource: "demo", fileName: "demo_efficiency.csv" }));
    expect(useAppStore.getState().csvData.currency).toBeUndefined();
  });

  it("모르는 값은 기억하지 않는다", () => {
    useAppStore.getState().setPreferredSourceCurrency("EUR");
    expect(useAppStore.getState().preferredSourceCurrency).toBeNull();
  });
});

describe("useDataStore · 구조화 세션 상태", () => {
  it("finding은 같은 도구의 최신 결과로 교체되고 persist되지 않는다", () => {
    useAppStore.setState({ findingsByGroup: {} });
    const finding = {
      schemaVersion: 1,
      id: "5-2:sig:primary",
      toolId: "5-2",
      dataGroup: "efficiency",
      kind: "anomaly",
      severity: "watch",
      score: 70,
      headline: "변동 확인",
      detail: "근거 확인",
      evidence: [],
      scope: {},
      suggestedTargets: [],
      inputSignature: "sig",
      locale: "ko",
    };
    useAppStore.getState().publishFinding(finding);
    useAppStore.getState().publishFinding({ ...finding, id: "5-2:sig2:primary", inputSignature: "sig2" });
    expect(useAppStore.getState().findingsByGroup.efficiency).toHaveLength(1);
    const persisted = persistPartialize(useAppStore.getState());
    expect(persisted.findingsByGroup).toBeUndefined();
    expect(persisted.reportDraft).toBeUndefined();
    expect(persisted.analysisHandoff).toBeUndefined();
  });

  it("같은 원본의 다른 안은 모두 보존하고 정렬·삭제 뒤 같은 결론을 중복 추가하지 않는다", () => {
    const state = useAppStore.getState;
    useAppStore.setState({ reportDraft: { schemaVersion: 1, title: "Week", period: null, blocks: [], notes: [] } });
    const first = { id: "5-3:example:summary", toolId: "5-3", inputSignature: "example", blockKind: "summary",
      headline: "Plan", scope: { dateStart: "2024-01-01" }, stats: [{ displayValue: "₩35,000,000" }] };
    const later = { ...first, scope: { dateStart: "2024-01-15" } };
    const extra = { ...later, stats: [{ displayValue: "₩35,000,001" }] };
    state().setReportNote("private draft");
    for (const item of [first, later, extra, later]) state().addReportBlock(item);
    const ids = state().reportDraft.blocks.map(item => item.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    state().moveReportBlock(ids[2], -1);
    state().removeReportBlock(ids[0]);
    for (const item of [extra, later, first]) state().addReportBlock(item);
    expect(state().reportDraft.blocks.map(item => item.id)).toEqual([ids[2], ids[1], ids[0]]);
    expect(state().reportDraft.notes[0].text).toBe("private draft");
    expect(persistPartialize(state()).reportDraft).toBeUndefined();
  });

  it("보고서 블록 순서를 바꾸고 같은 id를 갱신한다", () => {
    useAppStore.setState({ reportDraft: { schemaVersion: 1, title: "", period: null, blocks: [], notes: [] } });
    const a = { schemaVersion: 1, id: "a", headline: "A" };
    const b = { schemaVersion: 1, id: "b", headline: "B" };
    useAppStore.getState().addReportBlock(a);
    useAppStore.getState().addReportBlock(b);
    useAppStore.getState().moveReportBlock("b", -1);
    expect(useAppStore.getState().reportDraft.blocks.map((item) => item.id)).toEqual(["b", "a"]);
    useAppStore.getState().addReportBlock({ ...a, headline: "A2" });
    expect(useAppStore.getState().reportDraft.blocks.find((item) => item.id === "a").headline).toBe("A2");
    useAppStore.getState().addReportBlock({ ...b, headline: "B2" });
    expect(useAppStore.getState().reportDraft.blocks.map(item => item.headline)).toEqual(["B2", "A2"]);
  });

  it("프로젝트 복원은 호환 group만 적용하고 분석 gate를 열지 않는다", () => {
    const emptyFilter = {
      dateStart: null, dateEnd: null,
      platforms: new Set(), countries: new Set(), channels: new Set(), sources: new Set(),
    };
    useAppStore.setState({
      currentRouteId: "5-2",
      csvGroups: {
        ...useAppStore.getState().csvGroups,
        efficiency: { raw: [{ 날짜: "2026-07-01", 비용: "100" }], headers: ["날짜", "비용"], mapping: {}, fileName: "x.csv" },
      },
      dashboardFilterGroups: { ...useAppStore.getState().dashboardFilterGroups, efficiency: emptyFilter },
      analyzedByGroup: { ...useAppStore.getState().analyzedByGroup, efficiency: "old" },
    });
    useAppStore.getState().applyProjectConfig({
      groups: {
        efficiency: {
          mapping: { 날짜: "date", 비용: "cost", 악성: "not_a_field" },
          filters: { channels: ["Google"] },
        },
      },
      viewConfig: { scope: { hidden: ["ctr"], order: [] } },
      customMetrics: {},
      customCharts: {},
    }, ["efficiency"]);
    const state = useAppStore.getState();
    expect(state.csvGroups.efficiency.mapping).toEqual({ 날짜: "date", 비용: "cost" });
    expect([...state.dashboardFilterGroups.efficiency.channels]).toEqual(["Google"]);
    expect(state.analyzedByGroup.efficiency).toBeNull();
  });

  it("입력 시그니처가 바뀌면 이전 결과를 stale로 보존한다", () => {
    const initial = useAppStore.getInitialState();
    useAppStore.setState({ ...initial, currentRouteId: "5-2" });
    useAppStore.getState().setCsvData({ raw: [{ date: "2026-08-01", cost: "100", installs: "10" }], headers: ["date", "cost", "installs"], mapping: { date: "date", cost: "cost", installs: "installs" }, fileName: "a.csv" });
    useAppStore.getState().setGroupAnalyzed("5-2");
    useAppStore.getState().setCsvData({ raw: [{ date: "2026-08-01", cost: "100", installs: "10" }], headers: ["date", "cost", "installs"], mapping: { date: "date", cost: "cost", installs: "actions" }, fileName: "a.csv" });
    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(false);
    expect(useAppStore.getState().isGroupStale("5-2")).toBe(true);
  });

  it("원본 통화 선언이 바뀌면 이전 분석을 stale로 돌린다", () => {
    const initial = useAppStore.getInitialState();
    useAppStore.setState(initial, true);
    const base = { raw: [{ date: "2026-08-01", cost: "1400", installs: "1" }], headers: ["date", "cost", "installs"], mapping: { date: "date", cost: "cost", installs: "installs" }, fileName: "currency.csv", currency: "KRW" };
    useAppStore.getState().setCsvData(base);
    useAppStore.getState().setGroupAnalyzed("5-2");

    useAppStore.getState().setCsvData({ ...base, currency: "USD" });

    expect(useAppStore.getState().isGroupAnalyzed("5-2")).toBe(false);
    expect(useAppStore.getState().isGroupStale("5-2")).toBe(true);
  });
});

// 그룹별 맵은 TOOL_GROUP에서 파생된다(buildGroupMap). 손으로 나열하면 어긋나고,
// 누락 시 미러가 undefined가 되어 도구가 렌더 throw로 죽는다(5-24 사고, PR #608).
// 다른 describe의 beforeEach가 맵을 덮어쓰므로 초기 상태는 여기서만 검사한다.
describe("useDataStore · 그룹별 맵 파생 불변식", () => {
  const expected = [...new Set([...Object.values(TOOL_GROUP), "efficiency"])].sort();

  it("csvGroups·analyzedByGroup·dashboardFilterGroups 키가 TOOL_GROUP과 정확히 일치", () => {
    for (const map of [buildGroupMap(() => ({})), useAppStore.getInitialState().csvGroups,
      useAppStore.getInitialState().analyzedByGroup, useAppStore.getInitialState().dashboardFilterGroups]) {
      expect(Object.keys(map).sort()).toEqual(expected);
    }
  });

  it("값은 그룹마다 독립 객체 — 한 그룹 수정이 다른 그룹에 새지 않는다", () => {
    const map = buildGroupMap(() => ({ channels: new Set() }));
    expect(map.efficiency).not.toBe(map.creative);
    map.efficiency.channels.add("Google");
    expect([...map.creative.channels]).toEqual([]);
  });

  it("groupForRoute는 미등록 라우트를 efficiency로 폴백하고 그 그룹은 항상 존재한다", () => {
    expect(groupForRoute("weekly-review")).toBe("efficiency");
    expect(useAppStore.getInitialState().csvGroups.efficiency).toBeTruthy();
  });
});
