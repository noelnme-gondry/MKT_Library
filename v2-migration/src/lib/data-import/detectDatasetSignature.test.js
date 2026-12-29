import { describe, expect, it } from "vitest";
import { describeDatasetSignature, detectDatasetSignature } from "./detectDatasetSignature";
import { prepareImportedData } from "./dataPreparationWorkerClient";

describe("detectDatasetSignature", () => {
  const headers = ["date", "channel", "creative_id", "impressions", "clicks", "installs", "spend"];
  const rows = (...channels) => channels.map((channel, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, "0")}`, channel, creative_id: "A",
    impressions: "1000", clicks: "30", installs: "4", spend: "10000",
  }));

  it.each([
    ["Meta", "메타 광고", "meta_ads"],
    ["Facebook Ads", " META_ADS ", "meta_ads"],
    ["구글 애즈", "Google Ads", "google_ads"],
    ["Google Analytics 4", "GA4", "ga4"],
    ["Other", "Other", "generic"],
    ["Meta", "Google Ads", "generic"],
    ["Meta", "Meta + Google", "generic"],
    ["Meta", "", "generic"],
    ["Meta", null, "generic"],
  ])("uses the whole channel value and all rows (%s, %s)", (first, last, expected) => {
    const result = detectDatasetSignature(headers, rows(...Array(11).fill(first), last));
    expect(result).toMatchObject({ source: expected, grain: "creative_daily", shape: "long" });
  });

  it.each(["채널", "매체", "채널/매체", "Media Source", "Channel"])("reads the mapped alias %s", key => {
    expect(detectDatasetSignature([key, "clicks"], [{ [key]: "메타" }]).source).toBe("meta_ads");
  });

  it.each([
    [["campaign", "cost", "clicks", "reach", "impressions", "impr."], "generic"],
    [["outreach", "event namespace", "ad settings", "active users target"], "generic"],
    [["Google Ads customer ID", "clicks"], "google_ads"],
    [["검색 노출 점유율", "비용"], "google_ads"],
    [["지출 금액 (KRW)", "캠페인"], "meta_ads"],
    [["Ad set name", "cost"], "meta_ads"],
    [["Event name", "event_count", "clicks"], "ga4"],
    [["이벤트 수", "활성 사용자"], "ga4"],
    [["Active users", "Screen class"], "ga4"],
    [["Amount spent (USD)", "Search impr. share"], "generic"],
  ])("only uses distinctive, non-conflicting headers %j", (fields, expected) => {
    expect(detectDatasetSignature(fields).source).toBe(expected);
  });

  it("does not override mixed, missing or contradictory channel evidence", () => {
    for (const values of [["Google Ads"], ["Other"], ["Meta", ""], ["Meta", "Google Ads"]]) {
      expect(detectDatasetSignature([...headers, "link clicks"], rows(...values)).source).toBe("generic");
    }
    expect(detectDatasetSignature(["channel", "매체"], [{ channel: "Meta", 매체: "Google Ads" }]).source).toBe("generic");
  });

  it("does not alter mapping or submitted channel values based on the estimate", async () => {
    const run = (...channels) => prepareImportedData({ headers, raw: rows(...channels), toolId: "5-6" });
    const known = await run("Meta", "Meta");
    const mixed = await run("Meta", "Google Ads");
    expect(known.insights.signature.source).toBe("meta_ads");
    expect(mixed.insights.signature.source).toBe("generic");
    expect(mixed.insights.mapping).toEqual(known.insights.mapping);
    expect(mixed.mappedRows.map(row => row.channel)).toEqual(["Meta", "Google Ads"]);
  });

  it("describes grain without inventing dates or exposing internal codes", () => {
    const undated = detectDatasetSignature(["creative_id", "cost", "last_updated"]);
    expect(describeDatasetSignature(undated, "en")).toMatch(/unknown.*by creative/i);
    expect(describeDatasetSignature(undated, "ko")).not.toMatch(/일별|generic|creative/);
    const campaign = detectDatasetSignature(["campaign", "date", "event_count"]);
    expect(describeDatasetSignature(campaign, "ko")).toMatch(/GA4.*일별.*캠페인별/);
    expect(describeDatasetSignature(campaign, "en")).toMatch(/GA4.*Daily by campaign/);
  });

  it("uses exact date and creative aliases for the displayed breakdown", () => {
    expect(detectDatasetSignature(["일", "광고 이름", "링크 클릭"]).grain).toBe("creative_daily");
    expect(detectDatasetSignature(["dt", "ad_id", "clicks"]).grain).toBe("creative_daily");
    expect(detectDatasetSignature(["creative_count", "campaign_cost", "holiday"]).grain).toBe("unknown");
  });

  it("identifies a Meta campaign daily export conservatively", () => {
    const signature = detectDatasetSignature(["Date", "Campaign name", "Ad name", "Amount spent", "Link clicks"], [{ Date: "2026-07-01", "Campaign name": "A", "Ad name": "B", "Amount spent": "100", "Link clicks": "4" }]);
    expect(signature).toMatchObject({ source: "meta_ads", shape: "long", grain: "creative_daily", needsWideToLong: false });
  });

  it("flags a date-column report that can be transformed after confirmation", () => {
    const signature = detectDatasetSignature(["Campaign", "2026-07-01", "2026-07-08"], [{ Campaign: "A", "2026-07-01": "10", "2026-07-08": "12" }]);
    expect(signature).toMatchObject({ shape: "wide", needsWideToLong: true, grain: "campaign_summary" });
  });
});
