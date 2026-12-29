import { STANDARD_FIELDS } from "@/utils/csvConstants";
import { stripCurrencySuffix } from "./headerUnits";
import { getWidePeriodColumns } from "./wideToLong";

// 표시 전용 추정값이다. 열 연결이나 분석 도구 선택에 사용하지 않는다.
const key = value => String(value ?? "").normalize("NFKC").trim().toLowerCase().replace(/[\s_-]+/g, " ");
const fieldHeaders = (name, ...extra) => {
  const field = STANDARD_FIELDS[name];
  return new Set([name, field.label, field.labelEn, ...field.aliases, ...extra].filter(Boolean).map(key));
};
const channelHeaders = fieldHeaders("channel");
const dayHeaders = fieldHeaders("date", "report date", "보고일");
const creativeHeaders = fieldHeaders("creative_id", "ad id", "광고 소재", "광고 이름", "광고 ID");
const campaignHeaders = fieldHeaders("campaign_name", "campaign ID", "캠페인 ID", "캠페인ID");
const lookup = groups => new Map(Object.entries(groups).flatMap(([source, terms]) => terms.map(term => [key(term), source])));
const channels = lookup({
  meta_ads: ["Meta", "Meta Ads", "MetaAds", "Facebook", "Facebook Ads", "Instagram", "Instagram Ads", "메타", "메타 광고", "메타광고", "페이스북", "인스타그램"],
  google_ads: ["Google", "Google Ads", "GoogleAds", "Google AdWords", "AdWords", "구글", "구글 광고", "구글광고", "구글 애즈", "구글애즈"],
  ga4: ["GA4", "Google Analytics 4", "구글 애널리틱스 4"],
});
// 클릭·비용·도달·캠페인은 여러 매체가 공유한다. 헤더의 일부분만 일치해도 추정하지 않는다.
const distinctHeaders = lookup({
  meta_ads: ["Amount spent", "Link clicks", "Ad set", "Ad set ID", "Ad set name", "Result indicator", "지출 금액", "링크 클릭", "광고 세트", "광고 세트 ID", "광고 세트 이름", "결과 지표"],
  google_ads: ["Google Ads customer ID", "Search impr. share", "Search impression share", "Search lost IS (budget)", "검색 노출 점유율", "구글 광고 고객 ID"],
  ga4: ["Event name", "Event count", "Active users", "Screen class", "이벤트 이름", "이벤트 수", "활성 사용자", "화면 클래스"],
});

function estimateSource(headers, rows) {
  const candidates = new Set();
  for (const header of headers) {
    const hint = distinctHeaders.get(key(stripCurrencySuffix(header)));
    if (hint) candidates.add(hint);
    if (!channelHeaders.has(key(header))) continue;
    // 혼합 매체는 파일 끝에만 등장할 수 있어 채움률용 10행 표본과 분리한다.
    for (const row of rows) {
      const source = channels.get(key(row?.[header]));
      if (!source) return "generic";
      candidates.add(source);
      if (candidates.size > 1) return "generic";
    }
  }
  return candidates.size === 1 ? [...candidates][0] : "generic";
}

const sourceLabels = {
  meta_ads: { ko: "메타 광고", en: "Meta Ads" },
  google_ads: { ko: "구글 광고", en: "Google Ads" },
  ga4: { ko: "Google 애널리틱스 4 (GA4)", en: "Google Analytics 4 (GA4)" },
};
const grainLabels = {
  creative_daily: { ko: "일별 · 소재별", en: "Daily by creative" },
  creative_summary: { ko: "소재별", en: "By creative" },
  campaign_daily: { ko: "일별 · 캠페인별", en: "Daily by campaign" },
  campaign_summary: { ko: "캠페인별", en: "By campaign" },
  daily: { ko: "일별", en: "Daily" },
  unknown: { ko: "집계 단위 미확인", en: "Unknown breakdown" },
};

export function describeDatasetSignature({ source, grain }, locale) {
  const lang = locale === "en" ? "en" : "ko";
  const name = sourceLabels[source]?.[lang];
  const label = lang === "en"
    ? (name ? "Estimated source · " + name : "Unknown source")
    : (name ? "출처 추정 · " + name : "출처 미확인");
  return label + " · " + (grainLabels[grain] || grainLabels.unknown)[lang];
}

export function detectDatasetSignature(headers = [], rows = []) {
  const normalized = headers.map(key);
  const hasDate = normalized.some(header => dayHeaders.has(header));
  const hasCampaign = normalized.some(header => campaignHeaders.has(header));
  const hasCreative = normalized.some(header => creativeHeaders.has(header));
  const source = estimateSource(headers, rows);
  const periodColumns = getWidePeriodColumns(headers).length;
  const firstRowsFilled = rows.slice(0, 10).map((row) => Object.values(row || {}).filter((value) => String(value || "").trim()).length);
  const avgFilled = firstRowsFilled.length ? firstRowsFilled.reduce((sum, value) => sum + value, 0) / firstRowsFilled.length : 0;

  // 가로형 변환 제안은 기존 조건을 유지한다. update 등은 일별 집계의 근거로 쓰지 않는다.
  const shape = periodColumns >= 2 && !normalized.some(header => /date|날짜|일자|day/.test(header)) ? "wide" : "long";
  const dimension = hasCreative ? "creative" : hasCampaign ? "campaign" : null;
  const grain = dimension ? dimension + (hasDate ? "_daily" : "_summary") : hasDate ? "daily" : "unknown";
  const confidence = Math.min(0.95, Math.max(0.35, (hasDate ? 0.2 : 0) + (hasCampaign ? 0.2 : 0) + (hasCreative ? 0.2 : 0) + (source !== "generic" ? 0.25 : 0) + (avgFilled >= 3 ? 0.1 : 0)));

  return { source, shape, grain, confidence, needsWideToLong: shape === "wide", evidence: { hasDate, hasCampaign, hasCreative, periodColumns } };
}
