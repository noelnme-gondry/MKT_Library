import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { reportBlockFromResultCard, serializeReportDraft } from "@/lib/reports/reportSchema";
import { createWeeklyReportWorkbook } from "@/lib/reports/reportWorkbook";
import { renderReportMarkdown } from "@/lib/reports/renderMarkdown";
import { buildCollectedReviewExport } from "@/lib/analysis-export/collectedReviewExport";
import { createAnalysisDocument } from "@/lib/analysis-export/analysisDocument";
import { installGoalSummary, parseInstallGoal } from "./installGoal";

describe("Atlas daily install goal", () => {
  it("compares both daily estimates with the same goal", () => {
    const goal = installGoalSummary([26429, 26220], "26,300", "ko");
    expect(goal).toMatchObject({ target: 26300, before: "약 129건 여유", after: "약 80건 부족" });
    expect(goal.stat.detail).toContain("현재안 약 129건 여유 → 변경안 약 80건 부족");
    expect(parseInstallGoal(" 26300 ")).toBe(goal.target);
  });

  it("keeps actual zeros, rounded ties and unavailable estimates distinct", () => {
    expect(installGoalSummary([0, 19.7], "20", "en")).toMatchObject({
      before: "About 20 short", after: "At goal after rounding", proposedShort: false,
    });
    for (const missing of [undefined, null, -1, Infinity, NaN]) {
      expect(installGoalSummary([missing, 20], "20", "ko")).toBeNull();
    }
    expect(installGoalSummary([19, 20], " ", "ko")).toEqual({ projections: "19 → 20" });
  });

  it.each(["0", "3.5", "-1", "1e3", "1,60", "1,500원", "9007199254740992"])("rejects %s without a report stat", input => {
    const invalid = installGoalSummary([20, 25], input, "ko");
    expect(invalid.error).toBeTruthy();
    expect(invalid.stat).toBeUndefined();
  });

  it.each(["ko", "en"])("retains the target, gaps and next check in %s report exports", async locale => {
    const goal = installGoalSummary([1703, 1704], "1600", locale);
    const block = reportBlockFromResultCard({
      toolId: "5-3", headline: "CPI", inputOrigin: "user", inputSignature: "test", locale,
      stats: [goal.stat], points: [{ text: goal.review }],
    });
    const draft = serializeReportDraft({ blocks: [block] });
    const word = await createAnalysisDocument(buildCollectedReviewExport(draft, { locale }));
    const xml = strFromU8(unzipSync(new Uint8Array(await word.arrayBuffer()))["word/document.xml"]);
    const xlsx = await import("xlsx");
    const sheet = xlsx.read(await createWeeklyReportWorkbook(draft, locale), { type: "array" }).Sheets["01_RESULTS"];
    for (const text of [xml, sheet.E2.v + sheet.F2.v, renderReportMarkdown(draft, locale)]) {
      expect(text).toContain("1,600");
      expect(text).toContain(goal.before);
      expect(text).toContain(goal.after);
      expect(text).toContain(goal.review);
    }
  });
});
