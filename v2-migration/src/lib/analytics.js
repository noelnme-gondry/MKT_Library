import { advancedMap } from "@/lib/advanced-marketing/registry";
// 분석 이벤트에는 CSV 값·파일명·채널명 등 사용자 데이터를 절대 싣지 않는다.
// GA4 탐색에서 미리 정의된 범주형/집계형 파라미터만 쓴다.
import { PAYMENT_PRODUCT } from "./subscription/paymentProduct";
import { journeySurface, withSiteJourney } from "./siteJourney";
import { GA_MEASUREMENT_ID, isAnalyticsHost } from "./analyticsHost";
import { inputBatchNumber, isDemoData } from "./dataOrigin";

const ALLOWED_PARAMS = new Set([
  "tool_id", "source", "column_count", "row_count", "mapped_count", "confidence_bucket",
  "conflict_count", "missing_required_count", "tab_name", "download_type", "analysis_type",
  "result_state", "locale", "placement", "content_slug", "content_type",
  "source_tool_id", "data_continuity", "rank",
  "section_id", "state", "days_since_decision", "elapsed_bucket",
  // 크래시 계측 — 오류 메시지·스택은 원자료가 섞일 수 있어 절대 싣지 않고,
  // 범주형(scope=site|analysis, state=오류 타입, section_id=digest)만 보낸다.
  "scope",
  "journey_entry", "visit_type",
  "gate_reason",
  "count", "tool_ids",
  // 로그인 방식 — 열거형만 통과시킨다(loginTelemetry.LOGIN_METHODS).
  "method",
]);

let weeklyImportStartedAt = null;
let firstToolViewAt = null;
let hasRecordedFirstActivation = false;

const EDITORIAL_JOURNEY_KEY = "gop:editorial-journey";
const EDITORIAL_JOURNEY_TTL = 30 * 60 * 1000;
const EDITORIAL_FUNNEL_EVENTS = new Set([
  "tool_view",
  "data_import_start", "data_import_success", "data_import_failed",
  "data_profile_completed", "mapping_confirmed", "analysis_started", "analysis_completed", "analysis_blocked",
  "analysis_result_viewed", "dochi_mapping_confirmed", "decision_record_added", "decision_review_completed",
  "weekly_review_viewed", "weekly_review_completed", "weekly_review_blocked",
  "weekly_decision_saved", "weekly_review_export",
  "weekly_review_result_viewed", "real_result_viewed",
  // 결과 활용도 글→도구 연결을 잇는다. 시도·실패를 성공으로 집계하지 않는다.
  "result_download_attempted", "result_downloaded", "result_download_failed",
  "project_review_saved", "decision_review_opened",
  "report_brief_copied", "decision_follow_up_saved",
]);

// 공개 글 식별자만 저장한다. 도구 ID는 정규화 전에 비교하여 MMM과 추세를
// 같은 방문으로 오인하지 않는다. 저장소 차단은 분석 실행에 영향을 주지 않는다.
function withEditorialJourney(name, params) {
  try {
    const storage = window.sessionStorage;
    if (!storage) return params;
    if (name === "diagnosis_entry_view" && params.source === "blog" && !storage.getItem(EDITORIAL_JOURNEY_KEY) && document.referrer) {
      // A reader can follow the server-rendered link before the click handler hydrates.
      const referrer = new URL(document.referrer);
      const match = /^\/(en\/)?blog\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(referrer.pathname);
      if (referrer.origin === window.location.origin && match && params.locale === (match[1] ? "en" : "ko")) {
        storage.setItem(EDITORIAL_JOURNEY_KEY, JSON.stringify({ content_slug: match[2], content_type: "blog", locale: params.locale, tool_id: params.tool_id, createdAt: Date.now() }));
      }
    }
    if (name === "diagnosis_entry_view" && params.source !== "blog") {
      const previous = JSON.parse(storage.getItem(EDITORIAL_JOURNEY_KEY) || "null");
      if (previous?.tool_id === "campaign-diagnosis") storage.removeItem(EDITORIAL_JOURNEY_KEY);
      return params;
    }
    if (name === "blog_tool_cta_clicked") {
      storage.removeItem(EDITORIAL_JOURNEY_KEY);
      if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(params.content_slug || "")
        && ["blog", "glossary", "calculator", "compare"].includes(params.content_type)
        && ["ko", "en"].includes(params.locale)
        && (params.tool_id === "weekly-review" || params.tool_id === "campaign-diagnosis" || /^[59]-\d+(?:-[a-z-]+)?$/.test(params.tool_id || ""))) {
        storage.setItem(EDITORIAL_JOURNEY_KEY, JSON.stringify({
          content_slug: params.content_slug, content_type: params.content_type,
          locale: params.locale, tool_id: params.tool_id, createdAt: Date.now(),
          ...(typeof params.placement === "string" && /^[a-z_]{1,64}$/.test(params.placement) ? { placement: params.placement } : {}),
        }));
      }
    } else if (name === "blog_sample_result_viewed" || (params.tool_id === "campaign-diagnosis" && name.startsWith("diagnosis_")) || (EDITORIAL_FUNNEL_EVENTS.has(name) && params.source !== "demo")) {
      const stored = storage.getItem(EDITORIAL_JOURNEY_KEY);
      if (!stored) return params;
      const journey = JSON.parse(stored);
      const age = Date.now() - journey.createdAt;
      if (!Number.isFinite(age) || age < 0 || age > EDITORIAL_JOURNEY_TTL) {
        storage.removeItem(EDITORIAL_JOURNEY_KEY);
      } else if (journey.tool_id === params.tool_id && journey.locale === params.locale
        && (!params.content_slug || params.content_slug === journey.content_slug)) {
        return {
          ...params, content_slug: journey.content_slug, content_type: journey.content_type,
          // 도착 이벤트에서만 클릭 위치를 잇는다. 결과 카드의 placement는 보존한다.
          ...(name === "tool_view" && journey.placement ? { placement: journey.placement } : {}),
        };
      }
    }
  } catch { /* 저장소 없이도 기존 집계 이벤트는 유지한다. */ }
  return params;
}

export function productElapsedBucket(elapsedMs) {
  const seconds = Math.max(0, Number(elapsedMs) || 0) / 1000;
  if (seconds < 60) return "under_1m";
  if (seconds < 180) return "1_3m";
  if (seconds < 600) return "3_10m";
  return "10m_plus";
}

// 한 화면에서 Strict Mode 재실행·도구 재마운트가 일어나도 같은 퍼널 사건을
// 중복 전송하지 않는다. 키 입력은 즉시 비식별 해시로 바꾸고 해시만 보관한다.
// CSV 값·파일명·헤더는 이벤트 payload로 보내지 않는다. 새로고침하면 비워지는
// 세션 메모리라 사용자 데이터도 브라우저 저장소에 남지 않는다.
const SENT_ONCE_KEYS = new Set();

const ANALYSIS_TYPE_BY_TOOL = {
  ...advancedMap((tool) => tool.key),
  "5-31": "operations_planner",
  "5-2": "dashboard",
  "5-3": "budget_allocation",
  "5-4": "experiment",
  "5-6": "creative",
  "5-18": "marketing_response",
  "5-20": "aha",
  "5-21": "pvm",
  "5-22": "saturation",
  "5-23": "incrementality",
  "5-24": "brand_incrementality",
  "5-25": "multicollinearity",
  "5-26": "asa_keyword",
  "5-27": "aso_store",
  "5-28": "subscription_survival",
  "5-29": "segment_composition",
  "5-30": "multitouch",
  "5-18-cannibal-detail": "cannibal_detail",
  "9-1": "content_elements",
  "9-2": "content_aha",
  "9-3": "pvm",
  "9-6": "creative",
  "9-7": "content_dashboard",
};

export function normalizeProductToolId(toolId) {
  const id = String(toolId || "");
  return /^5-18-(paid-organic|trend|cannibal|mmm|forecast)$/.test(id) ? "5-18" : id;
}

export function productAnalysisType(toolId) {
  return ANALYSIS_TYPE_BY_TOOL[normalizeProductToolId(toolId)] || "analysis";
}

export function sanitizeProductEventParams(params = {}, name) {
  const safe = Object.fromEntries(Object.entries(params)
    .filter(([key, value]) => ALLOWED_PARAMS.has(key) && value != null)
    .map(([key, value]) => [key, key === "tool_id" ? normalizeProductToolId(value) : value]));
  // 기존 5-18 family 시계열은 유지하고, 정규화로 사라지던 공개 하위 도구만 구분한다.
  // 호출자가 보내는 임의 문자열은 받지 않고 위 정규화가 인정한 ID에서만 파생한다.
  if (safe.tool_id === "5-18" && typeof params.tool_id === "string" && params.tool_id !== safe.tool_id) {
    safe.tool_route_id = params.tool_id;
  }
  if (safe.gate_reason && !["price", "identity", "trust", "refund", "later"].includes(safe.gate_reason)) delete safe.gate_reason;
  if (safe.method && !["google", "email_link", "password", "unknown"].includes(safe.method)) delete safe.method;
  // 다운로드 결과·실패 사유는 열거형만 통과시킨다(downloadTelemetry).
  if (["result_download_attempted", "result_downloaded", "result_download_failed"].includes(name)
    && safe.state && !["free", "paid", "storage_full", "aborted", "too_large", "build_failed", "unknown"].includes(safe.state)) delete safe.state;
  if (Object.hasOwn(safe, "count") && (!Number.isSafeInteger(safe.count) || safe.count < 0)) delete safe.count;
  if (Object.hasOwn(safe, "tool_ids") && (typeof safe.tool_ids !== "string" || safe.tool_ids.length > 100
    || !safe.tool_ids.split(",").every(id => Object.hasOwn(ANALYSIS_TYPE_BY_TOOL, id)))) delete safe.tool_ids;
  if (["begin_checkout", "purchase", "test_begin_checkout", "test_purchase"].includes(name)
    && params.currency === "KRW" && Number.isSafeInteger(params.value) && params.value > 0
    && params.items?.length === 1 && params.items[0].item_id === PAYMENT_PRODUCT.id) {
    Object.assign(safe, { currency: "KRW", value: params.value, items: [{ item_id: params.items[0].item_id, price: params.value, quantity: 1 }] });
    if (/^gop_[a-f0-9-]{36}$/.test(params.transaction_id || "")) safe.transaction_id = params.transaction_id;
  }
  return safe;
}

// 운영 호스트가 아니어도 홈의 주 행동은 여정 시작으로 센다(테스트·미리보기에서 여정 계측을 확인하는 경로).
// 홈 주 행동이 상황 고르기·전체 보기로 바뀌었으므로 그 이벤트도 함께 연다(product-ssot §5.1.1).
const HOME_ENTRY_EVENTS = new Set(["landing_data_start_clicked", "landing_situation_clicked", "landing_finder_opened"]);

export function trackProductEvent(name, params = {}) {
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && name === "analysis_result_viewed") window.dispatchEvent(new Event("gop:analysis-result-ready"));
  if (typeof window === "undefined") return false;
  if (name === "ad_slot_view") return false;
  // 운영 호스트에서 GA 스크립트보다 먼저 마운트된 화면의 이벤트도 표준 큐에 넣는다.
  // 로컬·미리보기는 여전히 no-op. 광고 차단기를 우회하는 별도 전송은 하지 않는다.
  if (typeof window.gtag !== "function" && isAnalyticsHost(window.location?.hostname)) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
  }
  if (typeof window.gtag !== "function") return false;
  try {
    if (window.sessionStorage) {
      if (isAnalyticsHost(window.location?.hostname) || HOME_ENTRY_EVENTS.has(name)) withSiteJourney("journey_page_viewed", { scope: journeySurface(window.location?.pathname) }, window.sessionStorage);
      params = withSiteJourney(name, params, window.sessionStorage);
    }
  } catch { /* 저장소 차단 시 기본 계측만 */ }
  params = withEditorialJourney(name, params);
  if (name === "data_import_start" && params.source !== "demo") weeklyImportStartedAt = Date.now();
  if (params.tool_id === "weekly-review") {
    if (name === "weekly_review_completed" && params.source !== "demo" && weeklyImportStartedAt != null) {
      params = { ...params, elapsed_bucket: productElapsedBucket(Date.now() - weeklyImportStartedAt) };
      weeklyImportStartedAt = null;
    }
  }
  if (["tool_view", "dochi_mapping_confirmed"].includes(name) && firstToolViewAt == null) firstToolViewAt = Date.now();
  const isFirstReadyActivation = name === "analysis_completed"
    && firstToolViewAt != null
    && !hasRecordedFirstActivation
    && params.source !== "demo"
    && params.result_state === "ready";
  const enriched = isFirstReadyActivation
    ? { ...params, elapsed_bucket: productElapsedBucket(Date.now() - firstToolViewAt) }
    : params;
  // 동의 기본값 스크립트가 큐만 먼저 만든 경우에도 config 이전 목적지를 명시한다.
  const safeParams = sanitizeProductEventParams(enriched, name);
  // `source` is acquisition metadata in GA. Internal UI/data origins must not
  // overwrite it (observed session sources: blog / (not set), route / (not set)).
  if (Object.hasOwn(safeParams, "source")) {
    safeParams.interaction_source = safeParams.source;
    delete safeParams.source;
  }
  if (isAnalyticsHost(window.location?.hostname)) safeParams.send_to = GA_MEASUREMENT_ID;
  window.gtag("event", name, safeParams);
  if (name === "analysis_result_viewed") {
    trackBlogSampleResult(params);
    trackRealResult(params);
  }
  if (isFirstReadyActivation) hasRecordedFirstActivation = true;
  return true;
}

export function productEventKey(...parts) {
  const input = parts.map((part) => String(part ?? "")).join("|");
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

// 저장·분석 승인 서명은 같은 파일명과 열 구성을 가진 두 업로드를 구별하지 않는다.
// 교체 시에만 바뀌는 행 배열 참조에 페이지 안에서만 쓰이는 순번을 부여한다.
// 원문을 읽거나 복사하지 않고, 순번은 이벤트 인자나 저장 데이터에 넣지 않는다.
export function analysisResultEventKey(toolId, analysisType, inputSignature = "", analysisKey = "", locale = "ko", csvData) {
  const key = productEventKey(normalizeProductToolId(toolId), analysisType, inputSignature, analysisKey, locale);
  const rows = csvData?.raw;
  if (!Array.isArray(rows) || !rows.length) return key;
  const demo = isDemoData(csvData);
  // 글마다 재생성하는 내장 예시는 기존 집계 방식을 유지한다. 올린 예제 파일은 별도 실행이다.
  if (demo && !csvData.workspaceSource && csvData.fileModifiedAt == null) return key;
  return `${key}:${demo ? "demo" : "user"}:${inputBatchNumber(rows)}`;
}

function trackBlogSampleResult(params) {
  if (params.source !== "demo") return false;
  const sample = withEditorialJourney("blog_sample_result_viewed", params);
  if (sample.content_type !== "blog" || !sample.content_slug) return false;
  return trackProductEventOnce("blog_sample_result_viewed", productEventKey(sample.content_slug, sample.tool_id, sample.locale, sample.result_state), sample);
}

// 활성화 = 샘플이 아닌 데이터로 판정 가능한 결과(ready)가 실제 화면에 보인 순간.
// analysis_completed는 실패·보류·샘플·추가 모형이 섞이고, GA 주요 이벤트는 이름 단위라
// 파라미터로 거를 수 없다 — 그래서 조건을 통과한 경우만 별도 이름으로 한 번 더 보낸다.
// 같은 도구·언어는 페이지 세션당 1회(도치 작업대와 도구 카드가 같은 계산을 두 번 보여도 1회).
function trackRealResult(params) {
  if (params.source === "demo" || params.result_state !== "ready" || !params.tool_id) return false;
  return trackProductEventOnce("real_result_viewed", productEventKey(normalizeProductToolId(params.tool_id), params.locale), params);
}

export function trackProductEventOnce(name, dedupeKey, params = {}) {
  const key = `${name}:${String(dedupeKey || "default")}`;
  // A second article may open the same fixture. Keep the generic result deduped,
  // but count the new article's visible sample once in its own funnel.
  if (SENT_ONCE_KEYS.has(key)) return name === "analysis_result_viewed" ? trackBlogSampleResult(params) : false;
  const sent = trackProductEvent(name, params);
  if (sent) SENT_ONCE_KEYS.add(key);
  return sent;
}
