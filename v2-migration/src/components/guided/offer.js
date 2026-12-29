import { STEPS } from "@/lib/mmmScenarios";

// The price, term and checkout still belong to the existing pass.
export function guidedOffer(en) {
  const steps = STEPS.map(step => "+" + step + "%").join(" / ");
  return en ? {
    free: "Review ads, save a baseline locally, compare next week and inspect MMM estimates for free.",
    brief: ["Weekly review workbook", "Your findings, meeting notes and comparisons. When the data supports it, change budgets in Excel to recalculate estimated outcomes."],
    model: ["MMM budget workbook", steps + " by eligible channel. Includes 90% intervals, observed range checks and validation against the last observed value."],
    account: ["Project history", "Add CSVs and edit reviews within a saved project"],
  } : {
    free: "광고 진단, 이 브라우저에 남긴 결정과 다음 주 비교, MMM 결과 확인까지 무료예요.",
    brief: ["주간 회의용 엑셀", "내 광고 전체 비교표에 발견한 문제와 회의 메모를 담아요. 두 주의 단가를 비교할 수 있으면 예산을 바꿔 가정 건수도 다시 계산해요."],
    model: ["MMM 증액안 엑셀", "검증을 통과한 채널별로 " + steps + " 증액안과 90% 추정 범위, 관측 범위 초과 여부, 기준선과의 오차 비교를 담아요."],
    account: ["프로젝트 안의 리뷰 기록", "저장한 프로젝트에 다음 CSV를 추가하고 리뷰와 결정을 수정"],
  };
}
