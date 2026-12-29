import { buildAnalysisExportPayload } from "./exportContract";
import { reviewScopeRows } from "@/lib/reviewEvidence";
import { reportInputLabel } from "@/lib/reports/reportInput";
import { assertReportText, reportPeriodText, reportPeriodTitle } from "@/lib/reports/reportSchema";

export function buildCollectedReviewExport(draft, { locale = "ko", projectName = "", reviewRecords = [] } = {}) {
  assertReportText(draft);
  const en = locale === "en";
  const blocks = draft.blocks || [];
  const sourceTitle = (block, title) => [title, reportInputLabel(block, locale)].filter(Boolean).join(" · ");
  const samples = blocks.filter(block => block.inputOrigin === "demo").length;
  const toolIds = new Set(blocks.map(block => block.toolId));
  const payload = buildAnalysisExportPayload({
    toolId: "weekly-report", toolTitle: draft.title, locale, projectName,
    headline: (en ? `${blocks.length} selected analysis conclusions` : `선택한 분석 결론 ${blocks.length}건`)
      + (samples ? (en ? ` · Sample data in ${samples}` : ` · 예시 데이터 ${samples}건 포함`) : ""),
    points: blocks.map(block => ({ label: sourceTitle(block, block.toolTitle), text: block.headline, detail: block.points.join(" · ") })),
    reviewRecords: reviewRecords.filter(record => toolIds.has(record.toolId)),
    source: { rows: [], importSource: "project_records" },
    scope: { [reportPeriodTitle(locale)]: reportPeriodText(draft.period, locale) },
    addon: {
      calculationTables: blocks.map((block, index) => ({ name: `RESULT_${index + 1}`, title: sourceTitle(block, block.toolTitle),
        note: reviewScopeRows(block.scope, locale).map(([key, value]) => `${key}: ${value}`).join(" · "),
        rows: [[en ? "Metric" : "지표", en ? "Result" : "결과", en ? "Context" : "설명"], ...block.stats.map(stat => [stat.label, stat.displayValue, stat.detail || ""])],
      })).concat(blocks.flatMap((block, position) => (block.tables || []).map((table, index) => ({
        name: `BOARD_${position + 1}_${index + 1}`, title: sourceTitle(block, table.title), note: (block.points || [])[0] || "", rows: table.cells,
      })))),
      method: { name: en ? "Collected analysis and decision review" : "분석 결론·결정 검토 모음",
        assumptions: (draft.notes || []).filter(note => note.text).map(note => note.text),
        limitations: [en ? "Saved conclusions may use different periods and inputs. Check each section’s scope; rerun the source tool for updated results. No source rows or new calculations are included." : "결론마다 기간과 입력이 다를 수 있습니다. 각 항목의 분석 범위를 확인하고 최신 결과는 원본 도구에서 다시 분석하세요. 원본 행과 새로운 계산은 포함하지 않습니다."],
      },
    },
  });
  return { ...payload, charts: blocks.flatMap(block => (block.charts || []).map(chart =>
    block.inputStatus || block.inputOrigin ? { ...chart, title: sourceTitle(block, chart.title) } : chart)) };
}
