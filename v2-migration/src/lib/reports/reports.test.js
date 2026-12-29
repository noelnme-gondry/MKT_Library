import { describe, expect, it } from "vitest";
import { REPORT_SUPPORTED_TOOL_IDS, reportBlockFromResultCard, serializeReportDraft } from "./reportSchema";
import { ROUTES, isRoutePublished } from "@/lib/routeMap";
import { buildCollectedReviewExport } from "@/lib/analysis-export/collectedReviewExport";
import { createWeeklyReportWorkbook } from "./reportWorkbook";
import { renderReportMarkdown } from "./renderMarkdown";
import { reportInputStamp, withReportInputStatus, reportInputLabel } from "./reportInput";
import { createAnalysisDocument } from "@/lib/analysis-export/analysisDocument";
import { strFromU8, unzipSync } from "fflate";

describe("weekly report contract", () => {
  const block = reportBlockFromResultCard({
    toolId: "5-21",
    toolTitle: "성과 변동 탐지",
    headline: "CPA 상승은 Google이 주도했습니다",
    points: [{ text: "Google 소재를 점검하세요" }],
    stats: [{ label: "CPA 변화", value: "+₩2,000" }],
    inputSignature: "sig",
    locale: "ko",
  });

  it("표시 결과를 구조화 블록으로 만든다", () => {
    expect(block.blockKind).toBe("summary");
    expect(block.dataGroup).toBe("");
    expect(block.stats[0].displayValue).toBe("+₩2,000");
  });

  it("구조화된 화면 근거의 라벨·대상·수치를 함께 보존한다", () => {
    const structured = reportBlockFromResultCard({
      toolId: "5-21",
      toolTitle: "성과 변동 탐지",
      headline: "Meta가 변화를 주도했습니다",
      points: [{ label: "효율 최대 영향", text: "Meta", detail: "CPI +₩22.6" }],
      stats: [],
      inputSignature: "structured",
      locale: "ko",
    });
    expect(structured.points[0]).toBe("효율 최대 영향 · Meta · CPI +₩22.6");
  });

  it("preserves the exact plan amount in a report even when compact labels match", () => {
    const make = amount => reportBlockFromResultCard({ ...block, stats: [{
      label: "Total daily budget", value: "₩35M", reportValue: amount,
    }] });
    expect(make("₩35,000,001").stats[0].displayValue).toBe("₩35,000,001");
    expect(make("$35,000,000.25").stats[0].displayValue).toBe("$35,000,000.25");
  });

  it("공개 분석 도구 전체를 보고서 대상으로 파생한다", () => {
    const published = ROUTES.filter((route) => isRoutePublished(route) && (route.id.startsWith("5-") || route.id.startsWith("9-")));
    expect(published.length).toBeGreaterThan(4);
    for (const route of published) expect(REPORT_SUPPORTED_TOOL_IDS.has(route.id), route.id).toBe(true);
    // 미공개(preview)·비도구 라우트는 들어오지 않는다.
    expect(REPORT_SUPPORTED_TOOL_IDS.has("9-2")).toBe(false);
    expect(REPORT_SUPPORTED_TOOL_IDS.has("home")).toBe(false);
  });

  it("분석 서명이 없으면 블록을 만들지 않는다", () => {
    expect(reportBlockFromResultCard({ toolId: "5-4", headline: "판정 불가", inputSignature: "", locale: "ko" })).toBeNull();
  });

  it("keeps repeated imports separate, and leaves unknown origin and missing inputs unverified", () => {
    const gate = "private.csv|8|private_header";
    const csv = { importSource: "csv", raw: [{ value: "private-row" }] };
    const a = reportBlockFromResultCard({ ...block, ...reportInputStamp(csv, gate) });
    const b = reportBlockFromResultCard({ ...block, ...reportInputStamp({ ...csv, raw: [...csv.raw] }, gate) });
    expect(a.id).not.toBe(b.id);
    expect(withReportInputStatus(a, { ...csv }, gate).inputStatus).toBe("current");
    expect(withReportInputStatus(b, csv, gate).inputStatus).toBe("earlier");
    expect(withReportInputStatus(a, csv, gate + "|changed").inputStatus).toBe("earlier");
    expect(withReportInputStatus(a, undefined, "").inputStatus).toBe("unknown");
    const legacy = { inputSignature: gate };
    expect(reportInputLabel(withReportInputStatus(legacy, csv, gate), "ko")).toBe("출처 미확인 · 최신 여부 미확인");
    expect(reportInputLabel(withReportInputStatus(legacy, csv, gate + "|changed"), "en")).toBe("Source unverified · Earlier input");
    expect(JSON.stringify(serializeReportDraft({ blocks: [a, b] }))).not.toContain("private");
    expect(a.inputStatus).toBeUndefined();
  });

  it.each(["ko", "en"])("marks sample and replacement per item in %s Word, XLSX and text", async locale => {
    const sample = { importSource: "demo", raw: [{ id: "private-row" }] };
    const upload = { importSource: "csv", raw: [{ id: "private-row-b" }] };
    const gate = "private.csv|8|private_header";
    const make = csv => withReportInputStatus(reportBlockFromResultCard({
      ...block, locale, ...reportInputStamp(csv, gate),
    }), upload, gate);
    const period = { start: "2026-12-08", end: "2026-12-15" };
    const scope = { dateStart: "2026-11-01", dateEnd: "2026-11-07" };
    const draft = serializeReportDraft({ title: "Weekly", period, blocks: [{ ...make(sample), scope }, make(upload)] });
    const labels = locale === "en" ? ["Sample data · Earlier input", "User input · Current input"] : ["예시 데이터 · 이전 입력 결과", "사용자 입력 · 현재 입력 결과"];
    const word = await createAnalysisDocument(buildCollectedReviewExport(draft, { locale }));
    const xml = strFromU8(unzipSync(new Uint8Array(await word.arrayBuffer()))["word/document.xml"]);
    const XLSX = await import("xlsx");
    const book = XLSX.read(await createWeeklyReportWorkbook(draft, locale), { type: "array" });
    const periodTitle = locale === "en" ? "Reporting period" : "보고 기간";
    expect(xml).toContain(periodTitle);
    expect(xml).toContain("2026-12-08 ~ 2026-12-15");
    expect(xml).toContain("2026-11-01");
    expect(book.Sheets["00_OVERVIEW"].A2.v).toBe(periodTitle);
    expect(book.Sheets["00_OVERVIEW"].B2.v).toBe("2026-12-08 ~ 2026-12-15");
    expect(book.Sheets["01_RESULTS"].C2.v).toBe("2026-11-01 ~ 2026-11-07");
    labels.forEach((label, i) => {
      expect(xml).toContain(label);
      expect(book.Sheets["01_RESULTS"]["G" + (i + 2)].v).toBe(label);
      expect(renderReportMarkdown(draft, locale)).toContain(label);
    });
    expect(xml + JSON.stringify(book.Sheets)).not.toContain("private");
  });

  it.each([
    { start: "2026-12-08", end: "" }, { start: "", end: "2026-12-01" },
    { start: "2026-12-08", end: "2026-12-01" }, { start: "2026-02-30", end: "2026-03-01" },
  ])("rejects invalid reporting periods before generating files %j", async period => {
    const draft = { period, blocks: [block] };
    expect(() => serializeReportDraft(draft)).toThrow("REPORT_INVALID_PERIOD");
    expect(() => buildCollectedReviewExport(draft)).toThrow("REPORT_INVALID_PERIOD");
    expect(() => renderReportMarkdown(draft)).toThrow("REPORT_INVALID_PERIOD");
    await expect(createWeeklyReportWorkbook(draft)).rejects.toThrow("REPORT_INVALID_PERIOD");
  });

  it.each(["ko", "en"])("matches the full title and note in actual Word and Excel output (%s)", async locale => {
    const XLSX = await import("xlsx");
    const fill = locale === "ko" ? "가" : "a";
    for (const [size, tail] of [[159, "Z"], [160, "끝"], [160, "🚀"], [160, "👩🏽‍💻"]]) {
      const title = fill.repeat(size - 1) + tail;
      const note = fill.repeat(size + 1839) + tail;
      const draft = serializeReportDraft({ title, notes: [{ id: "note", text: note }], blocks: [block] });
      const doc = await createAnalysisDocument(buildCollectedReviewExport(draft, { locale }));
      const xml = strFromU8(unzipSync(new Uint8Array(await doc.arrayBuffer()))["word/document.xml"]);
      const workbook = XLSX.read(await createWeeklyReportWorkbook(draft, locale), { type: "array" });
      expect(xml.includes(title) && xml.includes(note)).toBe(true);
      expect(workbook.Sheets["00_OVERVIEW"].B1.v).toBe(title);
      expect(workbook.Sheets["02_NOTES"].A2.v).toBe(note);
    }
  });

  it.each([[161, 0], [0, 2001], [175, 2013]])("rejects excess text before any file generation (%i, %i)", async (a, b) => {
    const draft = { title: "가".repeat(a), notes: [{ id: "a", text: "" }, { id: "b", text: "🚀".repeat(b) }], blocks: [block] };
    expect(() => serializeReportDraft(draft)).toThrow("REPORT_TEXT_LIMIT");
    expect(() => buildCollectedReviewExport(draft)).toThrow("REPORT_TEXT_LIMIT");
    expect(() => renderReportMarkdown(draft)).toThrow("REPORT_TEXT_LIMIT");
    await expect(createWeeklyReportWorkbook(draft)).rejects.toThrow("REPORT_TEXT_LIMIT");
    expect(draft.title).toBe("가".repeat(a));
    expect(draft.notes[1].text).toBe("🚀".repeat(b));
  });

  it("allows no reporting period or a single reporting day", () => {
    expect(serializeReportDraft({ period: { start: "", end: "" } }).period).toBeUndefined();
    const period = { start: "2026-12-08", end: "2026-12-08" };
    expect(serializeReportDraft({ period }).period).toEqual(period);
  });

  it("금지된 원본 키가 있으면 내보내기를 중단한다", () => {
    expect(() => serializeReportDraft({ title: "x", blocks: [block], notes: [], raw: [{ secret: 1 }] })).toThrow("REPORT_FORBIDDEN_DATA");
  });

  it("Markdown 표 셀을 escape하고 같은 입력에서 동일 결과를 낸다", () => {
    const draft = serializeReportDraft({ title: "주간 | 보고", blocks: [{ ...block, stats: [{ label: "A\\|B", displayValue: "1" }] }], notes: [] });
    const first = renderReportMarkdown(draft, "ko");
    expect(first).toContain(String.raw`A\\\|B`);
    expect(renderReportMarkdown(draft, "ko")).toBe(first);
  });
});

it("keeps captured charts and safe table cells in the combined report", async () => {
  const charts = [{title:"KR cost",image:"data:image/png;base64,AAAA",width:640,height:320}];
  const draft = serializeReportDraft({title:"Board",blocks:[{schemaVersion:1,toolId:"5-2",id:"viz",toolTitle:"Board",headline:"Cost",points:["KR · 2024-01-01 – 2024-01-07"],stats:[],scope:{countries:["KR"]},charts,tables:[{title:"Cost",cells:[["Channel","Cost"],["=PRIVATE()","123"]]}]}]});
  const payload=buildCollectedReviewExport(draft);
  expect(payload.charts).toEqual(charts);
  expect(payload.calculationTables.some(t=>t.rows.some(r=>r.includes("123")))).toBe(true);
  const XLSX=await import("xlsx");
  const book=XLSX.read(await createWeeklyReportWorkbook(draft),{type:"array"});
  expect(book.Sheets.BOARD_1.A4.v).toBe("=PRIVATE()");
  expect(book.Sheets.BOARD_1.A4.f).toBeUndefined();
  expect(()=>serializeReportDraft({...draft,blocks:[{...draft.blocks[0],charts:[{...charts[0],image:"https://external/image.png"}]}]})).toThrow("REPORT_INVALID_IMAGE");
});
