import { describe, it, expect } from "vitest";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { fromSheet, initialMapping } from "./learning";
import { inspectMeta, objectiveName } from "./metaReport";

const koHeader = "보고 시작,보고 종료,캠페인 이름,광고 이름,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭,클릭(전체)";
const enHeader =
  "Reporting starts,Reporting ends,Campaign name,Ad name,Results,Result indicator,Amount spent (KRW),Impressions,Link clicks,Clicks (all)";
const sample = (header = koHeader, mixed = false) =>
  parseDiagnosisCsv(
    [
      header,
      ...Array.from({ length: 14 }, (_, i) => {
        const d = "2026-11-" + String(i + 3).padStart(2, "0");
        const x = i < 7 ? 10 : 6;
        return [
          d + "," + d + ",Acquisition,A,10,actions:offsite_conversion.fb_pixel_purchase,50000,4000,100,150",
          d +
            "," +
            d +
            ",Acquisition,B," +
            x +
            "," +
            (mixed ? "actions:leadgen.other" : "actions:offsite_conversion.fb_pixel_purchase") +
            ",75000,4000," +
            x * 10 +
            ",155",
        ].join("\n");
      }),
    ].join("\n"),
  );

describe("Meta report handoff", () => {
  it("locates absent dates without inventing zero rows or overriding missing outcomes",()=>{
    const file=sample();
    file.records=file.records.filter(r=>r[0]!=="2026-11-15");
    const source=inspectMeta(file, initialMapping(file));
    expect(source.reason).toMatch(/2026-11-03.*2026-11-16.*1일.*2026-11-15/);
    expect(source.readRows).toHaveLength(26);
    expect(source.ready).toBeFalsy();
    expect(inspectMeta(file,initialMapping(file),(_,en)=>en).reason).toContain("Missing 1 day (2026-11-15)");
    file.records[0][4]="";
    const ambiguous=inspectMeta(file,initialMapping(file));
    expect(ambiguous.incompletePeriod).toBeUndefined();
    expect(ambiguous.reason).toMatch(/비어/);
  });
  it("keeps a single complete week usable as a return report",()=>{
    const file=sample();
    file.records=file.records.slice(-14);
    const source=inspectMeta(file, initialMapping(file));
    expect(source.singleWeek).toBe(true);
    expect(source.reason).toContain("2026-11-03 – 2026-11-09");
  });
  it("shows unclassified spend rows before and after selecting a goal", () => {
    const file = sample(enHeader, true);
    const unknown = [...file.records[0]];
    unknown[4] = "";
    unknown[5] = "";
    file.records.push(unknown);
    expect(inspectMeta(file, initialMapping(file)).unknown).toBe(1);
    const data = fromSheet(file, { ...initialMapping(file), objective: "actions:leadgen.other" });
    expect(data.meta.metaExport).toMatchObject({ selected: 14, total: 29, unknown: 1 });
    expect(data.report.previous.cost).toBe(525000);
    expect(objectiveName("actions:video_view", (k) => k)).toBe("동영상 조회");
  });
  it("keeps a single range useful without inventing a trend, including INR", () => {
    const f = parseDiagnosisCsv(
      "Reporting starts,Reporting ends,Ad name,Results,Result indicator,Amount spent (INR),Impressions\n2026-07-02,2026-07-31,Lead A,10,actions:leadgen.other,382.99,6143",
    );
    const r = inspectMeta(f, initialMapping(f));
    expect(r).toMatchObject({
      range: true,
      label: "잠재 고객",
      currency: "INR",
      overview: { cost: 382.99, result: 10, ctr: null },
    });
    expect(r.overview.unit).toBeCloseTo(38.299);
    expect(r.ready).toBeFalsy();
  });
  it("retains spend and clicks but holds missing or ambiguous outcomes", () => {
    const f = sample();
    f.records[0][5] = "";
    expect(inspectMeta(f, initialMapping(f)).overview).toMatchObject({
      cost: 1750000,
      clicks: 2520,
      result: null,
      unit: null,
    });
    const missing = parseDiagnosisCsv(
      "Reporting starts,Reporting ends,Ad name,Amount spent (USD),Impressions,Link clicks\n2026-01-01,2026-01-30,Example,200,2000,20",
    );
    const r = inspectMeta(missing, initialMapping(missing));
    expect(r.overview).toMatchObject({ result: null, cpc: 10, ctr: 0.01 });
    expect(r.ready).toBeFalsy();
  });
  it("respects a specific day column and accepts two complete weekly totals", () => {
    const weeks = parseDiagnosisCsv(
      "보고 시작일,보고 종료일,캠페인 이름,구매,지출 금액 (KRW)\n2026-10-05,2026-10-11,A,10,1000\n2026-10-12,2026-10-18,A,20,1000",
    );
    const r = fromSheet(weeks, initialMapping(weeks));
    expect(r.report.current).toMatchObject({ result: 20, cost: 1000 });
    expect(r.meta.grain).toBe("weekly");
    const f = sample(enHeader);
    f.headers.push("Day");
    for (const row of f.records) {
      row.push(row[0]);
      row[0] = "2026-11-03";
      row[1] = "2026-11-16";
    }
    expect(fromSheet(f, initialMapping(f)).report.current.result).toBe(112);
  });
  it("rejects an overlapping date range or inconsistent attribution", () => {
    const f = sample();
    f.headers.push("기여 설정");
    f.records.forEach((row, i) => row.push(i ? "7-day click" : "1-day click"));
    expect(() => fromSheet(f, initialMapping(f))).toThrow(/기여 설정/);
  });
  it.each([koHeader, enHeader])("matches link clicks, actual goal and two seven-day windows for %s", (header) => {
    const file = sample(header);
    const data = fromSheet(file, initialMapping(file));
    expect(data.meta.resultLabel).toBe("구매");
    expect(data.rows[0].clicks).toBe(100);
    expect(data.report.previous.cpa).toBe(6250);
    expect(data.report.current.cpa).toBe(7812.5);
    expect(data.report.current.result).toBe(112);
    expect(data.report.periods.current.start).toBe("2026-11-10");
  });
  it("does not pool spend or counts across objectives", () => {
    const file = sample(enHeader, true);
    expect(() => fromSheet(file, initialMapping(file))).toThrow(/목표/);
    const data = fromSheet(file, {
      ...initialMapping(file),
      objective: "actions:offsite_conversion.fb_pixel_purchase",
    });
    expect(data.rows.length).toBe(14);
    expect(data.report.current.cost).toBe(350000);
    expect(data.report.current.result).toBe(70);
  });
  it("never calls a range a day, or a missing result a zero", () => {
    const file = sample(enHeader);
    file.records[0][1] = "2026-11-09";
    expect(() => fromSheet(file, initialMapping(file))).toThrow();
    file.records[0][1] = file.records[0][0];
    file.records[0][4] = "";
    expect(() => fromSheet(file, initialMapping(file))).toThrow(/비어/);
    file.records[0][4] = "0";
    expect(fromSheet(file, initialMapping(file)).report.previous.result).toBe(130);
  });
});
