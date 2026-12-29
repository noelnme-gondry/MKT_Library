import { describe, expect, it } from "vitest";
import { parseDiagnosisCsv } from "../diagnosisImport";
import { fromSheet, initialMapping } from "../learning";
import { investigate } from "./analysis";
import { caseExtra, caseFiles, caseReport, matchesExample } from "./example";
import { attachKeys, parseExtra, readPackage } from "./files";

const data = caseReport();
const history = caseExtra("history");
const crm = caseExtra("crm");
const extra = (csv) => parseExtra(parseDiagnosisCsv(csv), "check.csv");
const dateTotals = (column, value) =>
  extra(
    ["날짜," + column, ...Array.from(new Set(data.rows.map((r) => r.date)), (day) => day + "," + value)].join("\n"),
  );

describe("progressive ad investigation", () => {
  it("labels the downloaded practice sheet as an example only while its contents match", () => {
    const parsed = parseDiagnosisCsv(caseFiles().report.textData);
    expect(matchesExample(parsed)).toBe(true);
    parsed.records[0][5] = "7";
    expect(matchesExample(parsed)).toBe(false);
  });
  it("ranks review questions based only on the data received", () => {
    const plain = investigate(data);
    expect(plain.order).toEqual(["ad", "traffic"]);
    expect(plain.driver.name).toBe("후기영상");
    expect(plain.lead.id).toBe("CTR");
    expect(plain.whole.delta).toBe(25);
    const changed = investigate(data, { history });
    expect(changed.order[0]).toBe("history");
    expect(changed.synced.days).toBe(7);
    expect(changed.synced.a.cpa).toBe(7500);
    expect(changed.synced.b.cpa).toBe(12500);
    expect(changed.changes[1].days).toBe(4);
    const result = investigate(data, { history, crm });
    expect(result.order[0]).toBe("crm");
    expect(result.value.a.customers).toBe(35);
    expect(result.value.b.customers).toBe(56);
    expect(result.value.delta).toBeCloseTo(-37.5);
    expect(result.value.b.roas).toBeCloseTo(5.76);
    expect(investigate(data, { crm: { ...crm, rows: crm.rows.map((r) => ({ ...r, customers: 3 })) } }).conflict).toBe(
      false,
    );
  });
  it.each(["ko", "en"])(
    "accepts all inputs out of order and produces the same outcome for %s reports",
    async (lang) => {
      const t = (ko, en) => (lang === "ko" ? ko : en);
      const files = caseFiles(t);
      const pack = await readPackage([files.crm, files.report, files.history], t, true);
      const { parsed } = pack.report;
      const opts = initialMapping(parsed);
      const d = attachKeys(fromSheet(parsed, opts, t), parsed, opts);
      expect(investigate(d, pack, t).value).toEqual(investigate(data, { crm }).value);
      expect(investigate(d, pack, t).history.matched).toBe(2);
      await expect(readPackage([files.crm, files.crm], t)).rejects.toThrow();
    },
  );
  it("requires confirmation for date-only CRM, totals once and keeps absent metrics unknown", () => {
    const f = dateTotals("신규 고객 수", 3);
    expect(investigate(data, { crm: f }).crm.confirm).toBe(true);
    const incomplete = { ...f, rows: f.rows.slice(0, -1) };
    expect(investigate(data, { crm: incomplete, confirmed: true }).crm.error).toContain("2026-11-15");
    const result = investigate(data, { crm: f, confirmed: true });
    expect(result.value.b.customers).toBe(21);
    expect(result.value.b.sales).toBeNull();
    const sales = investigate(data, { crm: dateTotals("매출 (KRW)", 90000), confirmed: true });
    expect(sales.value.b.sales).toBe(630000);
    expect(sales.value.b.cac).toBeNull();
    expect(sales.conflict).toBe(false);
  });
  it("blocks missing, duplicated, currency-mismatched and unmatched CRM rows", () => {
    for (const f of [
      { ...crm, rows: crm.rows.slice(1) },
      { ...crm, rows: [...crm.rows, crm.rows[0]] },
      { ...crm, unit: "USD" },
      { ...crm, rows: crm.rows.map((r) => ({ ...r, creative: "X" })) },
    ]) {
      const result = investigate(data, { crm: f, confirmed: true });
      expect(result.crm.error).toBeTruthy();
      expect(result.value).toBeNull();
    }
  });
  it("checks unique orders and keeps unrelated customer details out of analysis", () => {
    const head = "주문일,주문 ID,첫 구매 여부,이메일\n";
    const line = "2026-11-09,123,1,private@example.com";
    expect(extra(head + line).rows).toEqual([{ date: "2026-11-09", orders: 1, customers: 1 }]);
    expect(() => extra(head + line + "\n" + line)).toThrow(/중복/);
    expect(() => extra("날짜,신규 고객 수,통화\n2026-11-09,,KRW")).toThrow(/빈칸/);
    expect(() => extra("날짜,신규 고객 수,D7 재방문\n2026-11-09,3,4")).toThrow(/D7/);
  });
  it("does not connect a shared name to multiple IDs or treat a generic edit as an ad edit", () => {
    const same = { ...data, identifiers: data.identifiers.map((r) => ({ ...r, creative: "공통" })) };
    const ambiguous = extra("변경일,광고명,변경 사항\n2026-11-09,공통,교체");
    expect(investigate(same, { history: ambiguous }).history.ambiguous).toBe(1);
    const generic = extra("변경일,변경 사항\n2026-11-09,가격 수정");
    expect(investigate(data, { history: generic }).synced).toBeUndefined();
  });
  it("leaves unit costs unknown for zero results and avoids showing factors without clicks", () => {
    const sparse = {
      ...data,
      rows: data.rows.map((r) => ({ ...r, result: r.date >= "2026-11-09" ? 0 : r.result, clicks: null })),
    };
    const result = investigate(sparse, { history, crm });
    expect(result.whole.delta).toBeNull();
    expect(result.factors).toEqual([]);
    expect(result.conflict).toBe(false);
  });
});
