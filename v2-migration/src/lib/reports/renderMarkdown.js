import { reviewScopeRows } from "@/lib/reviewEvidence";
import { reportInputLabel } from "./reportInput";
import { assertReportText, reportPeriodText, reportPeriodTitle } from "./reportSchema";
function escapeCell(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function renderReportMarkdown(draft, locale = "ko") {
  assertReportText(draft);
  const lines = [`# ${draft.title || (locale === "en" ? "Weekly performance report" : "주간 성과 보고서")}`, ""];
  if (draft.period?.start || draft.period?.end) {
    lines.push(`${reportPeriodTitle(locale)} · ${reportPeriodText(draft.period, locale)}`, "");
  }
  draft.blocks.forEach((block) => {
    lines.push(`## ${block.toolTitle}`, "", reportInputLabel(block, locale), "", block.headline, "");
    for (const [label, value] of reviewScopeRows(block.scope, locale)) lines.push(`${label}: ${value}`);
    if (block.stats?.length) {
      lines.push(`| ${locale === "en" ? "Metric" : "지표"} | ${locale === "en" ? "Value" : "값"} | ${locale === "en" ? "Context" : "설명"} |`, "|---|---:|---|");
      block.stats.forEach((stat) => lines.push(`| ${escapeCell(stat.label)} | ${escapeCell(stat.displayValue)} | ${escapeCell(stat.detail)} |`));
      lines.push("");
    }
    block.points?.forEach((point) => lines.push(`- ${point}`));
    if (block.points?.length) lines.push("");
  });
  draft.notes?.forEach((note) => {
    if (note.text) lines.push(`> ${String(note.text).replace(/\r?\n/g, "\n> ")}`, "");
  });
  return lines.join("\n").trimEnd() + "\n";
}
