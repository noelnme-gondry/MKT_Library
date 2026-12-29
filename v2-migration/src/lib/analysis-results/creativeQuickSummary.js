import { CREATIVE_FATIGUE, CREATIVE_STATS } from "@/utils/creativeMath";
import { CREATIVE_CONFIG } from "@/utils/creativeConfig";
import { reviewCreativeDaily } from "@/lib/creativeDailyInput";
import { qualifyCreativeAlerts, qualifyCreativeFatigue } from "@/utils/creativeFatigueQuality";

// 대시보드에서 보여 줄 최소·결론용 소재 결과. CreativeAnalyzer와 같은 피로도 엔진을
// 사용하되, WLS·차트 같은 무거운 상세 렌더는 상세 화면에서만 수행한다.
export function buildCreativeQuickSummary(csvData, includeEvidence=false) {
  const {rows,missing} = reviewCreativeDaily(csvData || {}, "ko", true);
  if (!rows) return {available:false, missing:missing || ["유효 행"]};
  const fatigue = qualifyCreativeFatigue(CREATIVE_STATS.fatigueDetect(rows,"ctr",CREATIVE_CONFIG),
    CREATIVE_STATS.deriveMetrics(rows), CREATIVE_CONFIG.minImpressions);
  const alerts = qualifyCreativeAlerts(CREATIVE_FATIGUE.buildAlerts(rows,CREATIVE_CONFIG.fatigueAlert),fatigue);
  const alertCount = alerts.filter(item=>Number.isFinite(item.score)).length;
  return {
    available: true,
    creativeCount: new Set(rows.map((row) => row.creative_id)).size,
    fatiguedCount: fatigue.filter((item) => item.fatigued).length,
    alertNowCount: alerts.filter((item) => item.alert).length,
    alertCount,
    ...(includeEvidence ? {alerts,fatigue} : {}),
  };
}
