import { afterEach, describe, expect, it, vi } from "vitest";
import { analysisResultEventKey, productAnalysisType, productElapsedBucket, productEventKey, sanitizeProductEventParams, trackProductEvent, trackProductEventOnce } from "./analytics";

afterEach(() => {
  delete globalThis.window;
});

describe("privacy-safe product analytics", () => {
  it("separates same-name imports but dedupes a mounted file across consumers and remounts", () => {
    const key = (input, type = "creative") => analysisResultEventKey("9-6", type, "private-file.csv|8|private-header", "", "ko", input);
    const file = { raw: [{ id: "private-id" }], fileModifiedAt: 123, importSource: "csv" };
    const first = key(file);
    expect(key({ ...file })).toBe(first);
    expect(key({ ...file, raw: [...file.raw] })).not.toBe(first);
    expect(key({ ...file, importSource: "demo" })).not.toBe(first);
    expect(key(file, "additional_model")).not.toBe(first);
    expect(first).not.toContain("private");
    const sample = { raw: [{}], importSource: "demo" };
    expect(key(sample)).toBe(key({ ...sample, raw: [{}] }));
    expect(key(file)).toBe(first);
  });

  it("keeps aggregate batch/history counts and only known tool identifiers", () => {
    expect(sanitizeProductEventParams({ count: 2, tool_ids: "5-2,5-3" })).toEqual({ count: 2, tool_ids: "5-2,5-3" });
    expect(sanitizeProductEventParams({ count: "client name", tool_ids: "private.csv" })).toEqual({});
    expect(sanitizeProductEventParams({ count: NaN, tool_ids: "5-2,private" })).toEqual({});
  });
  it.each(["blog", "route", "subscription_page", "csv"])("keeps internal %s out of GA acquisition source", source => {
    globalThis.window = { gtag: vi.fn() };
    trackProductEvent("tool_view", { source });
    expect(window.gtag).toHaveBeenCalledWith("event", "tool_view", { interaction_source: source });
    expect(window.gtag.mock.lastCall[2]).not.toHaveProperty("source");
  });
  it("only allows categorical gate reasons, not free text", () => {
    expect(sanitizeProductEventParams({ gate_reason: "price", email: "private@example.com" })).toEqual({ gate_reason: "price" });
    // 7일 체험 폐지(2026-12-04)와 함께 남은 기간 구간 파라미터도 더는 싣지 않는다.
    expect(sanitizeProductEventParams({ gate_reason: "private company", trial_remaining_bucket: "under_3d" })).toEqual({});
  });
  it("queues early production events with an explicit destination and no private fields", () => {
    globalThis.window = { location: { hostname: "growthoptplaybook.com", pathname: "/" } };
    expect(trackProductEvent("data_import_start", { source: "csv", fileName: "private.csv" })).toBe(true);
    expect(Array.from(window.dataLayer[0])).toEqual(["event", "data_import_start", { interaction_source: "csv", send_to: "G-DK12TNR0GW" }]);
  });
  it("does not initialize tracking on preview or localhost", () => {
    for (const hostname of ["localhost", "preview.up.railway.app"]) {
      globalThis.window = { location: { hostname } };
      expect(trackProductEvent("data_import_start")).toBe(false);
      expect(window.dataLayer).toBeUndefined();
    }
  });
  it("routes early events when the consent bootstrap already installed the queue", () => {
    const gtag = vi.fn();
    globalThis.window = { gtag, location: { hostname: "growthoptplaybook.com", pathname: "/" } };
    trackProductEvent("weekly_review_viewed", { tool_id: "weekly-review" });
    expect(gtag).toHaveBeenCalledWith("event", "weekly_review_viewed", { tool_id: "weekly-review", send_to: "G-DK12TNR0GW" });
  });
  it.each(["ko", "en"])("connects %s weekly imports, results and exports without attributing demos", (locale) => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), sessionStorage: {
      getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
    } };
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const params = { locale, tool_id: "weekly-review", source: "csv" };
    trackProductEvent("blog_tool_cta_clicked", { ...params, content_slug: "ad-performance-diagnosis", content_type: "blog" });
    trackProductEvent("data_import_start", params);
    clock.mockReturnValue(121000);
    trackProductEvent("weekly_review_completed", params);
    expect(window.gtag.mock.lastCall[2]).toMatchObject({ content_slug: "ad-performance-diagnosis", elapsed_bucket: "1_3m" });
    trackProductEvent("weekly_review_completed", params);
    expect(window.gtag.mock.lastCall[2].elapsed_bucket).toBeUndefined();
    trackProductEvent("weekly_review_export", { ...params, state: "requested", download_type: "print" });
    expect(window.gtag.mock.lastCall[2]).toMatchObject({ content_slug: "ad-performance-diagnosis", state: "requested" });
    trackProductEvent("weekly_review_export", { ...params, source: "demo" });
    expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
    clock.mockRestore();
  });
  it("attributes upload and results only to the clicked tool and locale within 30 minutes", () => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), sessionStorage: {
      getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    } };
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const route = { tool_id: "5-26", locale: "ko", source: "csv" };
    trackProductEvent("blog_tool_cta_clicked", {
      ...route, content_slug: "apple-search-ads-guide", content_type: "blog",
      file_name: "secret.csv", raw_value: "private",
    });
    expect(JSON.stringify([...values.values()])).not.toMatch(/secret|private|file_name/);
    for (const name of ["tool_view", "data_import_success", "analysis_completed", "analysis_result_viewed", "decision_record_added", "decision_review_completed", "result_download_attempted", "result_downloaded", "result_download_failed", "project_review_saved", "decision_review_opened", "report_brief_copied", "decision_follow_up_saved"]) {
      trackProductEvent(name, route);
      expect(window.gtag.mock.lastCall[2].content_slug).toBe("apple-search-ads-guide");
    }
    for (const params of [{ ...route, tool_id: "5-27" }, { ...route, locale: "en" }, { ...route, source: "demo" }]) {
      for (const name of ["tool_view", "analysis_completed", "result_downloaded", "project_review_saved"]) {
        trackProductEvent(name, params);
        expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
      }
    }
    clock.mockReturnValue(1_802_000);
    trackProductEvent("analysis_completed", route);
    expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
    trackProductEvent("result_downloaded", route);
    expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
    expect(values.size).toBe(0);
    clock.mockRestore();
  });

  it.each(["calculator", "compare"])("attributes a %s CSV hand-off to its entry, not to an unrelated content type", (contentType) => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), sessionStorage: {
      getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key),
    } };
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const route = { tool_id: "5-3", locale: "ko", source: "csv" };
    trackProductEvent("blog_tool_cta_clicked", { ...route, content_slug: "cpa-roas-converter", content_type: contentType, placement: "calculator_result" });
    trackProductEvent("analysis_completed", route);
    expect(window.gtag.mock.lastCall[2]).toMatchObject({ content_slug: "cpa-roas-converter", content_type: contentType });
    trackProductEvent("blog_tool_cta_clicked", { ...route, content_slug: "cpa-roas-converter", content_type: "tool" });
    trackProductEvent("analysis_completed", route);
    expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
    clock.mockRestore();
  });

  // 활성화는 "샘플이 아닌 데이터로 판정 가능한 결과를 실제로 봤다"다. 실패·보류·샘플을
  // 섞지 않고, 같은 도구·언어는 자리(도치 작업대·도구 카드)가 달라도 한 번만 센다.
  it("derives one real-data activation from a visible ready result and never from samples or holds", () => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), location: { hostname: "localhost" }, sessionStorage: {
      getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
    } };
    const names = () => window.gtag.mock.calls.map(call => call[1]);
    const base = { tool_id: "5-27", analysis_type: "aso_store", locale: "ko", placement: "result_action_card" };
    trackProductEvent("analysis_result_viewed", { ...base, source: "demo", result_state: "ready" });
    trackProductEvent("analysis_result_viewed", { ...base, source: "csv", result_state: "insufficient" });
    expect(names()).not.toContain("real_result_viewed");
    trackProductEvent("analysis_result_viewed", { ...base, source: "csv", result_state: "ready", file_name: "secret.csv" });
    trackProductEvent("analysis_result_viewed", { ...base, source: "csv", result_state: "ready", placement: "dochi_workspace" });
    const real = window.gtag.mock.calls.filter(call => call[1] === "real_result_viewed");
    expect(real).toHaveLength(1);
    expect(real[0][2]).toMatchObject({ tool_id: "5-27", interaction_source: "csv", result_state: "ready", locale: "ko" });
    expect(JSON.stringify(real[0][2])).not.toContain("secret");
    trackProductEvent("analysis_result_viewed", { ...base, source: "csv", result_state: "ready", locale: "en" });
    expect(window.gtag.mock.calls.filter(call => call[1] === "real_result_viewed")).toHaveLength(2);
  });

  it("buckets time to first result without sending an exact timestamp", () => {
    expect(productElapsedBucket(30_000)).toBe("under_1m");
    expect(productElapsedBucket(120_000)).toBe("1_3m");
    expect(productElapsedBucket(300_000)).toBe("3_10m");
    expect(productElapsedBucket(900_000)).toBe("10m_plus");
  });
  it("counts a rendered blog sample separately from real activation and mere navigation", () => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), sessionStorage: {
      getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
    } };
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const params = { tool_id: "5-18-mmm", locale: "ko", source: "demo", result_state: "ready" };
    const sampleEvents = () => window.gtag.mock.calls.filter(call => call[1] === "blog_sample_result_viewed");
    trackProductEvent("blog_section_opened", { ...params, content_slug: "marketing-mix-modeling", content_type: "blog" });
    trackProductEvent("analysis_result_viewed", params);
    expect(sampleEvents()).toHaveLength(0);
    trackProductEvent("blog_tool_cta_clicked", { ...params, content_slug: "marketing-mix-modeling", content_type: "blog" });
    trackProductEvent("analysis_completed", params);
    expect(sampleEvents()).toHaveLength(0);
    expect(window.gtag.mock.lastCall[2].content_slug).toBeUndefined();
    trackProductEvent("analysis_result_viewed", { ...params, tool_id: "5-18-trend" });
    trackProductEvent("analysis_result_viewed", { ...params, locale: "en" });
    expect(sampleEvents()).toHaveLength(0);
    trackProductEvent("analysis_result_viewed", params);
    expect(sampleEvents()).toHaveLength(1);
    expect(sampleEvents()[0][2]).toMatchObject({ content_slug: "marketing-mix-modeling", interaction_source: "demo", result_state: "ready" });
    clock.mockReturnValue(1_802_000);
    trackProductEvent("analysis_result_viewed", params);
    expect(sampleEvents()).toHaveLength(1);
    clock.mockRestore();
  });
  it("counts the same sample viewed from two articles once per article without inflating generic result views", () => {
    const values = new Map();
    globalThis.window = { gtag: vi.fn(), sessionStorage: {
      getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key),
    } };
    const params = { tool_id: "5-3", locale: "ko", source: "demo", result_state: "ready" };
    for (const content_slug of ["roas-improvement", "budget-marginal-efficiency"]) {
      trackProductEvent("blog_tool_cta_clicked", { ...params, content_slug, content_type: "blog" });
      expect(trackProductEventOnce("analysis_result_viewed", "shared-blog-fixture", params)).toBe(true);
      expect(trackProductEventOnce("analysis_result_viewed", "shared-blog-fixture", params)).toBe(false);
    }
    const calls = window.gtag.mock.calls;
    expect(calls.filter(call => call[1] === "analysis_result_viewed")).toHaveLength(1);
    expect(calls.filter(call => call[1] === "blog_sample_result_viewed").map(call => call[2].content_slug)).toEqual(["roas-improvement", "budget-marginal-efficiency"]);
  });
  it("keeps only the aggregate allowlist", () => {
    expect(sanitizeProductEventParams({
      tool_id: "5-3",
      row_count: 42,
      state: "parse_error",
      days_since_decision: "4-9d",
      created_at: "2026-08-01T00:00:00.000Z",
      file_name: "private-client.csv",
      raw_value: "sensitive campaign",
    })).toEqual({ tool_id: "5-3", row_count: 42, state: "parse_error", days_since_decision: "4-9d" });
  });

  it("preserves the family funnel and adds a derived subroute dimension", () => {
    expect(sanitizeProductEventParams({ tool_id: "5-18-mmm", source: "route" })).toEqual({
      tool_id: "5-18",
      tool_route_id: "5-18-mmm",
      source: "route",
    });
    expect(sanitizeProductEventParams({ tool_id: "5-18-paid-organic", source: "route" }).tool_id).toBe("5-18");
    expect(sanitizeProductEventParams({ tool_id: "5-18-paid-organic" }).tool_route_id).toBe("5-18-paid-organic");
    expect(sanitizeProductEventParams({ tool_id: "5-2", tool_route_id: "private-campaign" })).toEqual({ tool_id: "5-2" });
  });

  it("uses the same PVM analysis type for performance and content routes", () => {
    expect(productAnalysisType("5-21")).toBe("pvm");
    expect(productAnalysisType("9-3")).toBe("pvm");
    expect(productAnalysisType("5-24")).toBe("brand_incrementality");
    expect(productAnalysisType("5-25")).toBe("multicollinearity");
    expect(productAnalysisType("5-26")).toBe("asa_keyword");
  });

  it("sends an event once per local hash without exposing the key", () => {
    const gtag = vi.fn();
    globalThis.window = { gtag };
    const key = productEventKey("private-client.csv", "Campaign A", 42);

    expect(trackProductEventOnce("analysis_completed", key, {
      tool_id: "5-3",
      source: "csv",
      row_count: 42,
      file_name: "private-client.csv",
    })).toBe(true);
    expect(trackProductEventOnce("analysis_completed", key, { tool_id: "5-3" })).toBe(false);
    expect(gtag).toHaveBeenCalledTimes(1);
    expect(gtag).toHaveBeenCalledWith("event", "analysis_completed", {
      tool_id: "5-3",
      interaction_source: "csv",
      row_count: 42,
    });
    expect(JSON.stringify(gtag.mock.calls)).not.toContain("private-client.csv");
    expect(JSON.stringify(gtag.mock.calls)).not.toContain(key);
  });

  it("reports whether GA is available", () => {
    expect(trackProductEvent("analysis_started", { tool_id: "5-2" })).toBe(false);
  });

  it("adds elapsed time only to the first non-demo ready completion", () => {
    const gtag = vi.fn();
    globalThis.window = { gtag };
    const clock = vi.spyOn(Date, "now")
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(31_000);

    trackProductEvent("tool_view", { tool_id: "5-2", source: "route" });
    trackProductEvent("analysis_completed", { tool_id: "5-2", source: "demo", result_state: "ready" });
    trackProductEvent("analysis_completed", { tool_id: "5-2", source: "csv", result_state: "insufficient" });
    trackProductEvent("analysis_completed", { tool_id: "5-2", source: "csv", result_state: "ready" });
    trackProductEvent("analysis_completed", { tool_id: "5-3", source: "csv", result_state: "ready" });

    const completions = gtag.mock.calls.filter((call) => call[1] === "analysis_completed");
    expect(completions.map((call) => call[2].elapsed_bucket)).toEqual([undefined, undefined, "under_1m", undefined]);
    clock.mockRestore();
  });
});
