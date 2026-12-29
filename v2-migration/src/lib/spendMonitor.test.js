import { describe, it, expect } from "vitest";
import { firstRead, practice } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { monitorCase } from "./monitorCase";
import { scan, defaults, freeze, followUp, budgetPlan, mismatch, canTrack, spendVerdict, watchWindow } from "./spendMonitor";
function view(p = monitorCase()) {
  return firstRead(inspectMeta(p.parsed, p));
}
describe("spend watch", () => {
  it("keeps names observed after the seven-day cutoff out of the follow-up",()=>{
    const p=monitorCase(true), saved=freeze(scan(view()));
    const code=saved.items[0].code;
    for (const row of p.parsed.records) {
      if (row[5]===code && row[0]>saved.date) row[4]="During";
    }
    const next=p.parsed.records.slice(-4).map(row=>{
      const copy=row.slice();
      copy[0]=copy[1]="2026-11-09";
      copy[4]="After";
      return copy;
    });
    p.parsed.records.push(...next);
    const report=scan(view(p));
    expect(report.byId.get(saved.items[0].id).name).toBe("After");
    expect(followUp(saved,report).items[0]).toMatchObject({renamed:"During",outcome:"inside"});
  });
  it("uses effective dates for follow-up without moving the frozen limit",()=>{
    const saved=freeze(scan(view()));
    expect(watchWindow("2026-11-01",0)).toEqual({start:"2026-10-26",due:"2026-11-08",through:"2026-11-08"});
    expect(watchWindow("2026-12-27",2)).toEqual({start:"2026-12-23",due:"2027-01-03",through:"2027-01-05"});
    const later=view(monitorCase(true));
    const delayed=followUp(saved,scan(later,{...defaults,lag:2}));
    expect(delayed).toMatchObject({remaining:2,due:"2026-11-08",through:"2026-11-10"});
    expect(delayed.items[0].outcome).toBe("pending");
    const result=followUp(saved,scan(later,{...defaults,threshold:50}));
    expect(result.items[0]).toMatchObject({outcome:"inside",unit:5000,week:{cpa:5000}});
    expect(saved.rules.threshold).toBe(20);
  });
  it("distinguishes a renamed ID from an absent ID and an incomplete follow-up",()=>{
    const saved=freeze(scan(view())), report=scan(view(monitorCase(true)));
    const original=saved.items[0],current=report.byId.get(original.id);
    current.name="Different label";
    expect(followUp(saved,report).items[0]).toMatchObject({renamed:"Different label",outcome:"inside"});
    current.series.delete(current.latest-1);
    expect(followUp(saved,report).items[0]).toMatchObject({missing:"incomplete",observed:6});
    for(let d=0;d<7;d++)current.series.delete(current.latest-d);
    expect(followUp(saved,report).items[0]).toMatchObject({missing:"absent",observed:0});
    report.byId.delete(original.id);
    expect(followUp(saved,report).items[0]).toMatchObject({missing:"identity",outcome:"missing"});
    expect(followUp(saved,{...report,scope:{...report.scope,account:"wrong"}})).toBeNull();
  });
  it.each([
    [["low","hold"],"hold",0], [["low","clear"],"partial",1], [["spike","clear"],"checked",2],
    [["zero","hold"],"zero",0], [["alert","low","zero"],"warning",1], [[],"hold",0],
  ])("distinguishes reviewable items and holds for %j",(statuses,state,reviewed)=>{
    const groups=statuses.map(status=>({status}));
    expect(spendVerdict({groups,alerts:groups.filter(g=>g.status==="alert")})).toMatchObject({state,reviewed});
  });
  it("exposes two issues even when portfolio CPA is flat", () => {
    const result = scan(view());
    expect(result.delta).toBe(0);
    expect(result.offset).toMatchObject({ lost: 39, gained: 39, leader: { name: "구매 후기 모음", volumeChange: 39 } });
    expect(result.alerts.map((g) => g.name)).toEqual(["재킷 착용 영상", "첫 구매 쿠폰"]);
    expect(result.gap).toBeCloseTo(195000);
    expect(result.groups[0]).toMatchObject({ unit: 5000, count: 3, recent: { result: 45, cpa: 8000 } });
    expect(result.events.map((e) => e.outcome).sort()).toEqual(["high", "high", "inside"]);
    expect(scan(view(), { ...defaults, threshold: 50 }).alerts).toHaveLength(1);
    expect(scan(view(), { ...defaults, lag: 1 }).alerts).toHaveLength(0);
  });
  it("freezes the initial unit and matches strictly subsequent days", () => {
    const a = scan(view()),
      b = scan(view(monitorCase(true)));
    const saved = freeze(a, { [a.groups[0].id]: "creative" });
    expect(followUp(saved, a).items[0].outcome).toBe("pending");
    const next = followUp(saved, b);
    expect(next.items[0]).toMatchObject({ action: "creative", week: { cpa: 5000 }, outcome: "inside" });
    expect(next.items[1].outcome).toBe("high");
    expect(next.fresh[0].name).toBe("구매 후기 모음");
    expect(b.events.filter((e) => e.date <= a.events[0].date)).toEqual(a.events);
    expect(JSON.stringify(saved)).not.toContain("series");
    for (const key of Object.keys(a.scope))
      expect(mismatch(saved, { ...b, scope: { ...b.scope, [key]: "other" } })).toBe(key);
    const g = b.byId.get(saved.items[0].id);
    g.series.delete(g.latest - 4);
    expect(followUp(saved, b).items[0].outcome).toBe("missing");
  });
  it("constrains the 7-day adjustment, leaves uncovered amounts explicit", () => {
    const plan = budgetPlan(scan(view(), { ...defaults, cap: "1800000" }));
    expect(plan.cuts.map((x) => x.amount)).toEqual([168000, 98000]);
    expect(plan.rest).toBe(34000);
    expect(budgetPlan(scan(view(), { ...defaults, cap: "2000000" })).cuts[0].amount).toBe(100000);
  });
  it("holds out unopened time ranges, blanks, zero and spend shifts", () => {
    expect(scan(view(practice("basic")))).toBeNull();
    const v = view();
    const rows = v.historyRows.filter((row) => row.adId === "91071").slice(-3);
    for (const row of rows) row.result = 0;
    expect(scan(v).groups.find((g) => g.code === "91071").status).toBe("zero");
    for (const row of rows) row.result = 2;
    expect(scan(v).groups.find((g) => g.code === "91071").status).toBe("low");
    for (const row of rows) {
      row.result = 15;
      row.cost = 300000;
    }
    expect(scan(v).groups.find((g) => g.code === "91071").status).toBe("hold");
    expect(scan(v, { ...defaults, target: "8500" }).groups[0].status).toBe("alert");
    rows[0].result = null;
    expect(scan(v, { ...defaults, target: "8500" }).groups.find((g) => g.code === "91071").status).toBe("hold");
  });
  it("does not match by ad name alone across unknown accounts", () => {
    const v = view();
    v.source.account = "";
    const a = scan(v);
    expect(canTrack(a)).toBe(true);
    for (const row of v.historyRows) row.adId = "";
    const b = scan(v);
    expect(canTrack(b)).toBe(false);
    expect(mismatch(freeze(a), b)).toBe("account");
  });
});
