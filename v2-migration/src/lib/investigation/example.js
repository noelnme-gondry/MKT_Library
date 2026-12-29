import Papa from "papaparse";
import { addDays } from "../budgetPlanner/plannerStats";
import { parseDiagnosisCsv } from "../diagnosisImport";
import { fromSheet, initialMapping } from "../learning";
import { attachKeys, parseExtra } from "./files";

export function caseFiles(t = (k) => k) {
  const report = [
    [
      ...t(
        [
          "보고 시작",
          "보고 종료",
          "캠페인 이름",
          "광고 이름",
          "광고 ID",
          "결과",
          "결과 지표",
          "지출 금액 (KRW)",
          "노출",
          "링크 클릭",
        ],
        [
          "Reporting starts",
          "Reporting ends",
          "Campaign name",
          "Ad name",
          "Ad ID",
          "Results",
          "Result indicator",
          "Amount spent (KRW)",
          "Impressions",
          "Link clicks",
        ],
      ),
    ],
  ];
  const crm = [
    t(
      ["날짜", "캠페인 이름", "광고 이름", "신규 고객 수", "매출", "통화"],
      ["Date", "Campaign name", "Ad name", "New customers", "Revenue", "Currency"],
    ),
  ];
  const history = [
    t(
      ["변경 일시", "캠페인 이름", "광고 이름", "변경 사항", "변경 전", "변경 후"],
      ["Changed at", "Campaign name", "Ad name", "Change", "Before", "After"],
    ),
  ];
  const campaign = t("신규 구매", "Acquisition");
  const names = [t("기본컷", "Product photo"), t("후기영상", "Review video")];
  const sales = [
    [10, 11, 9, 10, 10, 12, 8, 10, 9, 11, 10, 12, 8, 10],
    [10, 9, 12, 8, 11, 9, 11, 7, 6, 5, 7, 4, 7, 6],
  ];
  for (let i = 0; i < 14; i++) {
    const day = addDays("2026-11-02", i);
    names.forEach((name, j) => {
      const n = sales[j][i];
      report.push([
        day,
        day,
        campaign,
        name,
        "880" + j,
        n,
        "actions:offsite_conversion.fb_pixel_purchase",
        j === 0 ? 50000 : 75000,
        4000,
        n * 10,
      ]);
      crm.push([day, campaign, name, i < 7 ? (j ? 3 : 2) : 4, n * (i < 7 ? 30000 : 45000), "KRW"]);
    });
  }
  history.push([
    "2026-11-09 09:00",
    campaign,
    names[1],
    t("첫 장면 교체", "Opening frame"),
    t("고객 인터뷰", "Interview"),
    t("제품 소개", "Product shot"),
  ]);
  history.push([
    "2026-11-12 14:00",
    campaign,
    names[0],
    t("문구 수정", "Copy edit"),
    t("무료 배송", "Free shipping"),
    t("첫 구매 할인", "First order offer"),
  ]);
  return Object.fromEntries(
    Object.entries({ report, history, crm }).map(([key, rows], i) => [
      key,
      { name: ["01-meta.csv", "02-changes.csv", "03-crm.csv"][i], textData: Papa.unparse(rows) },
    ]),
  );
}
export function matchesExample(parsed, t) {
  // Check the contents, never the filename. A user may reuse the CSV as a template.
  if (parsed.records.length !== 28) return false;
  const sample = parseDiagnosisCsv(caseFiles(t).report.textData);
  return (
    JSON.stringify(parsed.headers) === JSON.stringify(sample.headers) &&
    JSON.stringify(parsed.records) === JSON.stringify(sample.records)
  );
}

export function caseReport(t = (k) => k) {
  const { report } = caseFiles(t);
  const parsed = parseDiagnosisCsv(report.textData);
  const options = { ...initialMapping(parsed), demo: true };
  const d = attachKeys(fromSheet(parsed, options, t), parsed, options);
  return { ...d, basename: report.name, walkthrough: true };
}
export function caseExtra(key, t) {
  const f = caseFiles(t)[key];
  return parseExtra(parseDiagnosisCsv(f.textData), f.name, t);
}
