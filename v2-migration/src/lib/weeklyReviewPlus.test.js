import { it, expect, describe } from "vitest";
import { firstRead, practice, pendingMeta } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { monitorCase } from "./monitorCase";
import { scan } from "./spendMonitor";
import { candidates, followUp, spendMix } from "./discovery";
import { landingBreakdown, landingFollowUp } from "./weeklyReviewPlus";

function review(p) {
  const data = pendingMeta(p.parsed, "upload.csv");
  return inspectMeta(p.parsed, data);
}
describe("weekly review integrity", () => {
  it("splits the post-click term without double counting, only refocuses a matching ad", () => {
    const a = firstRead(review(practice("daily"))),
      b = firstRead(review(practice("full")));
    const g = candidates(b)[0];
    const split = landingBreakdown(g, b);
    expect(split.terms[0].amount).toBeGreaterThan(0);
    expect(split.terms[1].amount).toBeLessThan(0);
    expect(split.terms.reduce((s, x) => s + x.amount, 0)).toBeCloseTo(split.total);
    expect(landingFollowUp(a, b, g.id)).toEqual({ id: g.id, page: "why" });
    expect(landingFollowUp(a, b, "missing")).toBeNull();
    expect(landingFollowUp(a, { ...b, source: { ...b.source, account: "different" } }, g.id)).toBeNull();
    expect(landingBreakdown({ ...g, b: { ...g.b, landing: 0 } }, b)).toBeNull();
    expect(landingBreakdown({ ...g, partial: true }, b)).toBeNull();
    const book = weeklyBook({ view: b, groups: candidates(b), g, t: ko, labels: {}, headline: "", note: "" });
    expect(book.Sheets["클릭 이후"].E2.v).toBeCloseTo(split.terms[0].amount);
  });
  it("holds a pasted duplicate instead of doubling spend", () => {
    const p = practice("daily");
    p.parsed.records.push([...p.parsed.records[0]]);
    expect(review(p).reason).toMatch(/중복/);
  });
  it("does not compare a partial week with seven days or model that mix", () => {
    const p = practice("daily");
    p.parsed.records.pop();
    const v = firstRead(review(p)),
      g = candidates(v).find((x) => x.code === "8801");
    expect(g.delta).toBeNull();
    expect(g.score).toBeNull();
    expect(spendMix(v, g)).toBeNull();
  });
  it("refuses a followup if attribution is different", () => {
    const p = practice("daily");
    p.parsed.headers.push("기여 설정");
    p.parsed.records.forEach((r) => r.push("7일 클릭"));
    const v = firstRead(review(p));
    expect(
      followUp(v, {
        check: { key: v.source.key, ad: "8801", attribution: "1일 클릭" },
        period: { end: "2026-11-08" },
        currency: "KRW",
      }),
    ).toBeNull();
  });
  it("holds campaigns from different accounts", () => {
    const p = practice("daily");
    p.parsed.headers.push("계정 ID");
    p.parsed.records.forEach((r, i) => r.push(String((i % 2) + 1)));
    expect(review(p).reason).toMatch(/계정/);
  });
  it("keeps 0 outcomes separate from no observations", () => {
    const p = practice("daily");
    for (const row of p.parsed.records.slice(14)) if (row[4] === "8801") row[5] = "0";
    const g = candidates(firstRead(review(p))).find((x) => x.code === "8801");
    expect(g.b.cpa).toBeNull();
    expect(g.gap).toBeNull();
  });
});

import { read, write } from "xlsx";
import { weeklyBook, scenarioBook } from "./weeklyWorkbook";
import { modelCases, scenarioText } from "./mmmScenarios";
import {
  evidence,
  meetingPeriods,
  weeklyHistory,
  exclusion,
  scenarios,
  missingOutcomeSpend,
  reviewExceptions,
} from "./weeklyReviewPlus";
const ko = (x) => x;
const roundTrip = (book) =>
  read(write(book, { type: "buffer", bookType: "xlsx" }), { type: "buffer", cellFormula: true });
describe("meeting pack", () => {
  it.each([["ko",ko],["en",(_,en)=>en]])("uses dated names for the alert, selected group and workbook (%s)",(_,t)=>{
    const p=monitorCase(true);
    const original=p.parsed.records.filter(row=>row[5]==="91071").map(row=>{
      const copy=[...row], prior=copy[0]<="2026-11-01";
      copy[3]=prior?"Autumn":"Winter";
      copy[4]=prior?"Original":"New";
      return copy;
    });
    function inspect(rows) {
      const view=firstRead(inspectMeta({...p.parsed,records:rows},p,t));
      const groups=candidates(view), g=groups[0];
      const report=scan(view);
      const event=report.events.find(e=>e.date==="2026-11-01");
      const book=roundTrip(weeklyBook({view,groups,g,t,note:"",headline:"",labels:{}}));
      const [brief,comparison]=book.SheetNames.map(name=>book.Sheets[name]);
      expect(brief.B5.v).toBe(comparison.A2.v);
      return {event:event?.name,display:brief.B5.v,prior:brief.C15?.v,current:brief.B15?.v,
        count:comparison.C2.v, name:report.groups[0].name};
    }
    const normal=inspect(original);
    expect(normal).toEqual({event:"Original",display:"Autumn → Winter / Original → New / 91071",
      prior:"Autumn / Original",current:"Winter / New",count:168,name:"New"});
    expect(inspect([...original].reverse())).toEqual(normal);
    const conflict=t("같은 날 이름 불일치","Conflicting names on one day");
    for (const date of ["2026-11-01","2026-11-08"]) {
      const split=original.flatMap(row=>{
        if(row[0]!==date)return [row];
        const half=[...row];
        for (const k of [6,8,9,10]) half[k]=String(Math.floor(Number(row[k])/2));
        const other=[...half];
        other[6]=String(Number(row[6])-Number(half[6]));
        other[4]="Other";
        return [half,other];
      });
      const out=inspect(split);
      expect(inspect([...split].reverse())).toEqual(out);
      expect(out.display).toContain(conflict);
      expect(out.display).toContain("91071");
      expect(out.event).toBe(date==="2026-11-01"?conflict:"Original");
    }
  });
  it.each([["ko",ko],["en",(_,en)=>en]])("labels each week of a long daily file in the saved workbook (%s)", (_,t) => {
    const rows=["Reporting starts,Reporting ends,Ad name,Ad ID,Results,Result indicator,Amount spent (USD),Impressions,Link clicks"];
    for(let i=0;i<56;i++) {
      const day = new Date(Date.UTC(2025,10,3+i)).toISOString().slice(0,10);
      rows.push([day,day,"Original",76541,i<53?2400:1200,"actions:offsite_conversion.fb_pixel_purchase","3.60",1200000,24000].join(","));
    }
    const p = pendingMeta(parseDiagnosisCsv(rows.join("\r\n")), "ad.csv", t);
    const view = firstRead(inspectMeta(p.parsed,p,t));
    const groups = candidates(view);
    const current = "2025-12-22 – 2025-12-28", previous = "2025-12-15 – 2025-12-21";
    const book = roundTrip(weeklyBook({view,groups,g:groups[0],t,note:"memo",headline:"headline",labels:{}}));
    const [brief,comparison,drivers]=book.SheetNames.map(name=>book.Sheets[name]);
    expect(brief.B1.v).toContain(current);
    expect(brief.B9.v).toContain(previous);
    expect(brief.B11.v).toBe(brief.B1.v);
    expect(brief.C11.v).toBe(brief.B9.v);
    expect(brief.B7.v).toBe("memo");
    expect(brief.B12.v).toBeCloseTo(25.2);
    expect(brief.B13.v).toBe(13200);
    expect(brief.C13.v).toBe(16800);
    expect(brief.B14.v).toBeCloseTo(25.2/13200,10);
    expect(brief.C14.v).toBeCloseTo(0.0015,10);
    for(const col of "BCDIJK") expect(comparison[col+"1"].v).toContain(current);
    expect(comparison.E1.v).toContain(previous);
    expect(comparison.B2.v).toBeCloseTo(25.2);
    expect(comparison.C2.v).toBe(13200);
    expect(comparison.D2.v).toBeCloseTo(brief.B14.v,10);
    expect(comparison.E2.v).toBeCloseTo(brief.C14.v,10);
    expect(comparison.F2.v).toBeCloseTo(27.27);
    expect(comparison.F2.f).toContain("D2/E2");
    expect(drivers.C1.v).toContain(previous);
    expect(drivers.D1.v).toContain(current);
    const endedEarly = {...view, source:{...view.source,end:"2025-12-31"}};
    expect(meetingPeriods(endedEarly,t)).toMatchObject({current,previous});
    expect(meetingPeriods({...view,periods:undefined},t).current).toBe(t("기간 미확인","Dates unavailable"));
  });
  it.each([["ko",ko],["en",(_,en)=>en]])("keeps peer totals distinct from prior weeks, including missing dates (%s)",(_,t)=>{
    const base=firstRead(review(practice("basic")));
    for(const [start,end,label] of [
      ["2026-11-02","2026-11-15","2026-11-02 – 2026-11-15"],
      ["2026-11-02","2026-11-02","2026-11-02"],
      [null,"2026-11-15",t("종료일 ","Through ")+"2026-11-15"],
      ["2026-11-02",null,t("시작일 ","From ")+"2026-11-02"],
      [undefined,undefined,t("기간 미확인","Dates unavailable")],
    ]){
      const view={...base,source:{...base.source,start,end}};
      const groups=candidates(view);
      const book=roundTrip(weeklyBook({view,groups,g:groups[0],t,note:"",headline:"",labels:{}}));
      const [brief,comparison]=book.SheetNames.map(name=>book.Sheets[name]);
      expect(brief.B1.v).toBe(t("집계 기간","Reporting period")+" · "+label);
      expect(brief.B9.v).toBe(t("나머지 대상 합계","Other groups combined"));
      expect(brief.B13.v).toBe(groups[0].b.result);
      expect(brief.C13.v).toBe(groups[0].a.result);
      expect(comparison.B1.v).toContain(label);
      expect(comparison.F1.v).not.toMatch(/직전|previous/i);
    }
    expect(meetingPeriods({...base,groups:[]},t).reference).toBe(t("비교 기준 없음","No baseline"));
  });
  it("accounts for unclassified spend without turning blank outcomes into zeros", () => {
    const p = practice("daily");
    p.parsed.records.at(-1)[5] = "";
    const v = firstRead(review(p));
    expect(v.total.result).toBeNull();
    expect(missingOutcomeSpend(v)).toMatchObject({ count: 1, cost: 75000, known: 246 });
    expect(missingOutcomeSpend(v).without).toBeCloseTo(1675000 / 246);
    expect(missingOutcomeSpend(v).ifZero).toBeCloseTo(1750000 / 246);
  });
  it("flags spend with zero results separately from missing delivery days", () => {
    const p = practice("daily");
    for (const row of p.parsed.records.slice(14)) if (row[4] === "8801") row[5] = "0";
    p.parsed.records.splice(2, 1);
    const v = firstRead(review(p)),
      groups = candidates(v);
    const hold = reviewExceptions(groups);
    expect(hold.spend).toBe(525000);
    expect(hold.zero.map((g) => g.code)).toEqual(["8801"]);
    expect(hold.partial.map((g) => g.code)).toEqual(["8800"]);
    expect(exclusion(v, hold.zero[0])).toBeNull();
  });
  it("uses the saved week, even if the export includes newer weeks", () => {
    const p = practice("daily");
    const extra = p.parsed.records.slice(-14).map((row) => {
      const copy = [...row],
        day = Number(row[0].slice(-2)) + 7;
      copy[0] = copy[1] = "2026-11-" + day;
      copy[5] = "9";
      return copy;
    });
    p.parsed.records.push(...extra);
    const view = firstRead(review(p)),
      g = candidates(view).find((x) => x.code === "8801");
    expect(weeklyHistory(view, g).map((x) => x.metrics.result)).toEqual([70, 42, 63]);
    expect(
      followUp(view, { check: { ad: "8801", key: view.source.key }, period: { end: "2026-11-01" }, currency: "KRW" }),
    ).toMatchObject({ result: 70 });
  });
  it("keeps zero outcomes and an undefined cost separate in the book", () => {
    const p = practice("daily");
    for (const row of p.parsed.records.slice(14)) if (row[4] === "8801") row[5] = "0";
    const view = firstRead(review(p)),
      groups = candidates(view);
    const index = groups.findIndex((x) => x.code === "8801");
    const book = weeklyBook({ view, groups, g: groups[index], t: ko, note: "", headline: "", labels: {} });
    expect(book.Sheets["전체 비교"]["D" + (2 + index)]?.v).toBeUndefined();
    expect(book.Sheets["전체 비교"]["C" + (2 + index)].v).toBe(0);
    expect(book.Sheets["예산 시나리오"]).toBeUndefined();
  });
  it("reconciles prior weeks, a leave-one-out benchmark and formula cells", () => {
    const view = firstRead(review(practice("daily"))),
      groups = candidates(view),
      g = groups[0];
    expect(exclusion(view, g).delta).toBeCloseTo(0);
    expect(weeklyHistory(view, g).map((w) => w.metrics.cpa)).toEqual([7500, 12500]);
    expect(scenarios(view, groups).reduce((s, x) => s + x.restored, 0)).toBeCloseTo(view.pair.b.result);
    expect(evidence(view, g)).toMatchObject({ status: "higher", checked: 7, same: 7 });
    const book = roundTrip(weeklyBook({ view, groups, g, t: ko, note: "=1+2", headline: "hello", labels: {} }));
    expect(book.SheetNames).toHaveLength(5);
    expect(book.Sheets["회의 요약"].B7).toMatchObject({ t: "s", v: "=1+2" });
    expect(book.Sheets["회의 요약"].B7.f).toBeUndefined();
    expect(book.Sheets["전체 비교"].D2).toMatchObject({ v: 12500 });
    expect(book.Sheets["예산 시나리오"].E2.f).toContain("D2/C2");
    expect(book.Sheets["예산 시나리오"].E4.v).toBe(112);
  });
  it("does not give a robust interpretation to a one-result change or one-day swing", () => {
    const p = practice("daily");
    for (const row of p.parsed.records) row[5] = "10";
    for (const n of [9, 1]) {
      p.parsed.records.at(-1)[5] = String(n);
      const v = firstRead(review(p)),
        g = candidates(v).find((x) => x.code === "8801");
      expect(evidence(v, g).status).toBe(n === 9 ? "one" : "day");
    }
  });
  it("uses nonlinear increments only inside observed support and masks failed fits", () => {
    const channels = {
      A: {
        key: "A",
        label: "A",
        budgetEligible: true,
        recentMean: 100,
        isIncrementInObservedRange: (base, step) => base + step <= 110,
        incrementalAt: (base, step) => ({ mean: step * step, ci: [step === 5 ? -1 : 1, 105] }),
      },
    };
    const quality = {
      budgetEligible: true,
      baseline: {
        beatsBaseline: true,
        folds: [{ cut: 20, horizon: 3, modelWmape: 10, baselineWmape: 15 }],
        modelWmape: 10,
        baselineWmape: 15,
      },
    };
    expect(modelCases(channels, { ...quality, budgetEligible: false })).toEqual([]);
    const cases = modelCases(channels, quality);
    expect(cases.map((x) => x.status)).toEqual(["uncertain", "candidate", "outside"]);
    expect(cases.map((x) => x.mean)).toEqual([25, 100, undefined]);
    const book = roundTrip(
      scenarioBook({
        cases,
        quality,
        target: "구매",
        currency: "KRW",
        period: "주간",
        t: ko,
        status: scenarioText(ko),
      }),
    );
    expect(book.Sheets["증액안"].E3.v).toBe(100);
    expect(book.Sheets["증액안"].E4).toBeUndefined();
    expect(book.Sheets["시간순 검증"].D2.v).toBe(15);
  });
});
