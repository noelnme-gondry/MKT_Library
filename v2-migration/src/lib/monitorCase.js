import Papa from "papaparse";
import { addDays } from "./budgetPlanner/plannerStats";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { pendingMeta } from "./metaFirst";
import { MONITOR_SAMPLE_ACCOUNT } from "./metaReport";

export function monitorCsv(later = false, t = (k) => k) {
  const headers = t(
    [
      "보고 시작",
      "보고 종료",
      "계정 ID",
      "캠페인 이름",
      "광고 이름",
      "광고 ID",
      "결과",
      "결과 지표",
      "지출 금액 (KRW)",
      "노출",
      "링크 클릭",
      "기여 설정",
    ],
    [
      "Reporting starts",
      "Reporting ends",
      "Account ID",
      "Campaign name",
      "Ad name",
      "Ad ID",
      "Results",
      "Result indicator",
      "Amount spent (KRW)",
      "Impressions",
      "Link clicks",
      "Attribution setting",
    ],
  );
  const ads = t(
    ["재킷 착용 영상", "구매 후기 모음", "첫 구매 쿠폰", "사이즈 가이드"],
    ["Jacket video", "Customer reviews", "Welcome coupon", "Sizing guide"],
  );
  const data = [headers];
  for (let i = 0; i < (later ? 63 : 56); i++) {
    const date = addDays("2026-09-07", i);
    const counts = [
      (i >= 9 && i <= 18) || (i >= 53 && i < 56) ? 15 : 24,
      i >= 56 ? 10 : i >= 53 ? 29 : i >= 26 && i <= 28 ? 11 : 16,
      i >= 53 ? 10 : i >= 13 && i <= 22 ? 10 : 14,
      i === 55 ? 2 : i === 53 ? 10 : 6,
    ];
    ads.forEach((ad, j) => {
      const cost = [120000, 80000, 70000, 30000][j];
      const clicks = j === 0 && i >= 53 && i < 56 ? 156 : cost / 500;
      data.push([
        date,
        date,
        MONITOR_SAMPLE_ACCOUNT,
        t("가을 신상", "Autumn"),
        ad,
        String(91071 + j),
        counts[j],
        "actions:offsite_conversion.fb_pixel_purchase",
        cost,
        cost / 10,
        clicks,
        "7d_click",
      ]);
    });
  }
  return Papa.unparse(data);
}
export function monitorCase(later = false, t = (k) => k) {
  const parsed = parseDiagnosisCsv(monitorCsv(later, t));
  return {
    ...pendingMeta(parsed, "week-" + (later ? 9 : 8) + ".csv", t),
    monitorDay: later ? "later" : "first",
    sampleUpload: true,
  };
}
