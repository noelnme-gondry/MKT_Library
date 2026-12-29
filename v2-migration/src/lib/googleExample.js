import Papa from "papaparse";
import { addDays } from "./budgetPlanner/plannerStats";
export function googleExample(t = (ko) => ko) {
  const headings = t(
    [
      "일",
      "캠페인",
      "광고그룹",
      "광고 ID",
      "광고 제목 1",
      "광고 상태",
      "캠페인 유형",
      "기기",
      "통화 코드",
      "비용",
      "노출수",
      "클릭수",
      "전환수",
    ],
    [
      "Day",
      "Campaign",
      "Ad group",
      "Ad ID",
      "Headline 1",
      "Ad status",
      "Campaign type",
      "Device",
      "Currency code",
      "Cost",
      "Impr.",
      "Clicks",
      "Conversions",
    ],
  );
  const rows = [];
  for (let d = 0; d < 14; d++) {
    for (const control of [false, true]) {
      for (const mobile of [true, false]) {
        const date = addDays("2026-11-02", d);
        const clicks = control ? 100 : mobile ? (d < 7 ? 200 : 100) : 50;
        rows.push([
          date,
          t("가방 검색", "Bag search"),
          t("노트북 가방", "Laptop bags"),
          control ? "870002" : "870001",
          control ? t("무료 배송", "Free delivery") : t("출근용 가방", "Work bags"),
          t("사용 설정됨", "Enabled"),
          t("검색", "Search"),
          mobile ? t("휴대전화", "Mobile") : t("컴퓨터", "Computers"),
          "KRW",
          control ? 50000 : mobile ? 80000 : 20000,
          control ? 2000 : mobile ? 4000 : 1000,
          clicks,
          (clicks * 0.05).toFixed(2),
        ]);
      }
    }
  }
  return (
    t("광고 보고서", "Ad report") +
    "\r\n2026-11-02 - 2026-11-15\r\n" +
    Papa.unparse([headings, ...rows, ["Total: Ads", "", "", "", "", "", "", "", "KRW", 2800000, 126000, 5600, 280]])
  );
}
