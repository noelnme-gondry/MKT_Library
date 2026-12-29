import { analysisToolIds } from "@/lib/routeMap";
import { parseUtcDate } from "@/lib/weekly-review/period";

const FORBIDDEN_KEYS = new Set(["raw", "rows", "csvData", "csvGroups", "canonicalData", "mappedRows", "fileName", "url"]);

// 공개 분석 도구는 모두 같은 `ResultActionCard` 계약(결론·근거·수치)을 쓰므로
// 보고서 블록 대상도 라우트에서 **파생**한다(도구 추가 시 목록 갱신을 잊는 구조 제거).
// CSV 서명이 없는 도구는 아래 inputSignature 게이트에서 자연히 걸러진다.
// 발행 도구 + 다른 도구의 보기로 흡수된 분석(5-22 증액 여력). 그 화면의 결과도 보고서에 모은다(product-ssot §4.2a).
export const REPORT_SUPPORTED_TOOL_IDS = new Set(analysisToolIds());

function plain(value) {
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

function plainPoint(item) {
  return [plain(item?.label), plain(item?.text), plain(item?.detail)].filter(Boolean).join(" · ") || null;
}

function containsForbidden(value, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return false;
  seen.add(value);
  return Object.entries(value).some(([key, child]) => FORBIDDEN_KEYS.has(key) || containsForbidden(child, seen));
}

export function reportBlockFromResultCard({ toolId, toolTitle, headline, points, stats, inputSignature, inputOrigin, locale, dataGroup = "", scope = {} }) {
  const title = plain(headline);
  if (!REPORT_SUPPORTED_TOOL_IDS.has(toolId) || !title || !inputSignature) return null;
  const block = {
    schemaVersion: 1,
    id: `${toolId}:${inputSignature}:summary`,
    toolId,
    toolTitle: plain(toolTitle) || toolId,
    dataGroup: plain(dataGroup) || "",
    blockKind: "summary",
    headline: title.slice(0, 240),
    points: (points || []).map(plainPoint).filter(Boolean).slice(0, 8),
    stats: (stats || []).map((item) => ({
      label: plain(item.label) || "",
      displayValue: plain(item.reportValue) || plain(item.value) || "",
      ...(toolId === "5-3" && plain(item.reportTarget) ? { targetValue: plain(item.reportTarget) } : {}),
      detail: plain(item.detail) || "",
    })).filter((item) => item.label && item.displayValue).slice(0, 8),
    scope,
    inputSignature,
    inputOrigin: ["user", "demo"].includes(inputOrigin) ? inputOrigin : "unknown",
    locale: locale === "en" ? "en" : "ko",
  };
  return containsForbidden(block) ? null : block;
}

export const reportPeriodTitle = locale => locale === "en" ? "Reporting period" : "보고 기간";

const textLimits = { title: 160, note: 2000 };
const letters = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

// Count what the user can edit as a character, including joined emoji.
// A pathological sequence of combining marks can exceed the Excel cell limit.
export function reportTextStatus(field, value) {
  const text = String(value ?? "");
  const limit = textLimits[field];
  if (text.length > 32767) return { limit, invalid: true, cellOverflow: true };
  let used = 0;
  for (const part of letters ? letters.segment(text) : text) if (part) used++;
  return { limit, remaining: limit - used, invalid: used > limit };
}

export function assertReportText(draft) {
  if (reportTextStatus("title", draft?.title).invalid ||
    draft?.notes?.some(note => reportTextStatus("note", note.text).invalid)) {
    throw new Error("REPORT_TEXT_LIMIT");
  }
}

export function reportPeriodIssue(period) {
  const { start, end } = period || {};
  if (!start && !end) return null;
  if (!start) return "missingStart";
  if (!end) return "missingEnd";
  const valid = value => typeof value === "string" && value.trim() === value && parseUtcDate(value);
  if (!valid(start) || !valid(end)) return "invalidDate";
  return start > end ? "reversed" : null;
}

function checkedPeriod(period) {
  if (reportPeriodIssue(period)) throw new Error("REPORT_INVALID_PERIOD");
  return period?.start ? { start: period.start, end: period.end } : undefined;
}

export function reportPeriodText(period, locale) {
  const range = checkedPeriod(period);
  return range ? `${range.start} ~ ${range.end}` : locale === "en" ? "Not set" : "미지정";
}

export function serializeReportDraft(draft) {
  if (containsForbidden(draft)) throw new Error("REPORT_FORBIDDEN_DATA");
  assertReportText(draft);
  for (const block of draft?.blocks || []) {
    if ((block.charts || []).some(chart => typeof chart.image !== "string" || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(chart.image) || chart.image.length > 6000000 || !(chart.width > 0 && chart.height > 0))) throw new Error("REPORT_INVALID_IMAGE");
    if ((block.tables || []).some(table => !Array.isArray(table.cells) || table.cells.length > 1000 || table.cells.some(row => !Array.isArray(row) || row.some(cell => typeof cell !== "string")))) throw new Error("REPORT_INVALID_TABLE");
  }
  return {
    schemaVersion: 1,
    title: String(draft?.title ?? ""),
    period: checkedPeriod(draft?.period),
    blocks: (draft?.blocks || []).filter((block) => block?.schemaVersion === 1),
    notes: (draft?.notes || []).map((note) => ({ id: String(note.id), text: String(note.text ?? "") })),
  };
}
