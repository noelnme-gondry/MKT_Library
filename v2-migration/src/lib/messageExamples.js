import Papa from "papaparse";
import { addDays } from "./budgetPlanner/plannerStats";

const ko = (s) => s;
export function queryExample(t = ko) {
  const rows = [
    t(
      ["일", "캠페인", "광고그룹", "검색어", "키워드", "기기", "통화 코드", "비용", "노출수", "클릭수", "전환수"],
      [
        "Day",
        "Campaign",
        "Ad group",
        "Search term",
        "Keyword",
        "Device",
        "Currency code",
        "Cost",
        "Impr.",
        "Clicks",
        "Conversions",
      ],
    ),
  ];
  for (let i = 0; i < 14; i++) {
    const last = i >= 7;
    for (const [q, cost, impressions, clicks, conversions] of [
      [t("15인치 노트북 가방", "15 inch laptop bag"), 55000, 2500, last ? 50 : 150, last ? 3 : 9],
      [t("직장인 노트북 가방", "office laptop bag"), 40000, 1500, 90, 4.5],
      [t("중고 노트북 가방", "used laptop bag"), 20000, 1000, 40, 0],
    ])
      rows.push([
        addDays("2026-11-02", i),
        t("가방 검색", "Bag search"),
        t("노트북 가방", "Laptop bags"),
        q,
        t("노트북 가방", "laptop bag"),
        t("휴대전화", "Mobile"),
        "KRW",
        cost,
        impressions,
        clicks,
        conversions,
      ]);
  }
  return Papa.unparse(rows);
}

export function reelExample(t = ko, creative) {
  const rows = [
    t(
      [
        "보고 시작",
        "보고 종료",
        "캠페인 이름",
        "광고 세트 이름",
        "광고 이름",
        "광고 ID",
        "게재 위치",
        "결과",
        "결과 지표",
        "지출 금액 (KRW)",
        "노출",
        "링크 클릭",
        "3초 동영상 조회",
        "ThruPlay",
        "기본 문구",
      ],
      [
        "Reporting starts",
        "Reporting ends",
        "Campaign name",
        "Ad set name",
        "Ad name",
        "Ad ID",
        "Placement",
        "Results",
        "Result indicator",
        "Amount spent (KRW)",
        "Impressions",
        "Link clicks",
        "3-second video plays",
        "ThruPlay",
        "Primary text",
      ],
    ),
  ];
  for (let i = 0; i < 14; i++) {
    const date = addDays("2026-11-02", i);
    for (const original of [true, false])
      for (const reel of [true, false]) {
        const drop = original && reel && i >= 7;
        const clicks = reel ? (drop ? 60 : 120) : 40;
        const plays = reel ? (drop ? 800 : 1600) : 400;
        rows.push([
          date,
          date,
          creative?.campaign ?? t("밀폐용기", "Food storage"),
          t("직장인", "Office workers"),
          original ? creative?.name ?? t("도시락 언박싱", "Lunchbox unboxing") : creative?.peer ?? t("세척 시연", "Cleaning demo"),
          original ? "91101" : "91102",
          reel ? "Instagram Reels" : "Instagram Feed",
          clicks / 10,
          "actions:offsite_conversion.fb_pixel_purchase",
          reel ? 60000 : 20000,
          reel ? 4000 : 1000,
          clicks,
          plays,
          plays / 4,
          original
            ? creative?.text ?? t("점심시간이 달라지는 도시락통", "A new lunch break")
            : creative?.peerText ?? t("칸막이 분리 세척", "Removable divider"),
        ]);
      }
  }
  return Papa.unparse(rows);
}

// Fixed teaching dataset. No text or measurements from the visitor are used to predict lift.
export function practiceWeek(google, t = ko, creative) {
  const rows = [];
  for (let d = 0; d < 7; d++) {
    const date = addDays("2026-11-16", d);
    for (const variant of [false, true]) {
      const clicks = google ? (variant ? 240 : 160) : variant ? 100 : 60;
      rows.push({
        date,
        adId: google ? (variant ? "870003" : "870001") : variant ? "91103" : "91101",
        campaign: google ? t("가방 검색", "Bag search") : creative?.campaign ?? t("밀폐용기", "Food storage"),
        group: google ? t("노트북 가방", "Laptop bags") : t("직장인", "Office workers"),
        creative: google
          ? variant
            ? t("15인치 노트북 가방", "15 inch laptop bag")
            : t("출근용 가방", "Work bags")
          : variant
            ? creative?.variant ?? t("손으로 열기", "One-hand demo")
            : creative?.name ?? t("도시락 언박싱", "Lunchbox unboxing"),
        segment: google ? t("휴대전화", "Mobile") : "Instagram Reels",
        cost: google ? 80000 : 60000,
        impressions: 4000,
        clicks,
        result: google ? (variant ? 6 : 8) : variant ? 10 : 6,
        plays: google ? null : variant ? 1400 : 800,
        thru: google ? null : variant ? 350 : 200,
      });
    }
  }
  return rows;
}
