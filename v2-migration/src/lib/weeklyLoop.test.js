import { it, expect } from "vitest";
import { parseDiagnosisCsv } from "./diagnosisImport";
import { pendingMeta, firstRead } from "./metaFirst";
import { inspectMeta } from "./metaReport";
import { candidates } from "./discovery";
import { matchWeek, snapshotWeek, prioritize, calendarEvent } from "./weeklyLoop";
const header =
  "Reporting starts,Reporting ends,Ad name,Ad delivery,Attribution setting,Results,Result indicator,Amount spent (USD),Impressions,Link clicks";
const prior = "2025-01-01,2025-07-31,Main,active,7-day click,43238,actions:link_click,6576.46,686130,43238";
const tiny = "2025-01-01,2025-07-31,Other,inactive,7-day click,70,actions:link_click,24.21,6323,70";
const next = "2025-08-01,2025-08-07,Main,active,7-day click,500,actions:link_click,100,10000,500";
function read(rows, h = header) {
  const parsed = parseDiagnosisCsv([h, ...rows].join("\n"));
  return firstRead(inspectMeta(parsed, pendingMeta(parsed, "export.csv")));
}
const choose = (v) => prioritize(v, candidates(v));
const save = (v) => snapshotWeek(v, choose(v).focus, "Saved question", "secret", "Main");
const record = save(read([prior, tiny]));
const dailyHeader = header + ",Account ID,Ad ID,Campaign name";
function dailyRows(start, end, campaignId="") {
  return Array.from({length:end-start},(_,n)=>{
    const i=start+n;
    const date=new Date(Date.UTC(2026,11,6+i)).toISOString().slice(0,10);
    return [date,date,i<7?"Original":"Current ad","active","7d_click",i>=11&&i<14?1200:2400,
      "actions:offsite_conversion.fb_pixel_purchase",3.6,1200000,24000,76091,8801,i<7?"Prior":"Current",
      ...(campaignId?[campaignId]:[])].join(",");
  });
}
it.each([false,true])("saves the observed week's identity independent of file order (reverse %s)",reverse=>{
  const source=dailyRows(0,14);
  const base=save(read(reverse?source.reverse():source,dailyHeader));
  expect(base.week).toMatchObject({name:"Current ad",campaign:"Current",campaignId:"",adId:"8801"});
  const after=read(dailyRows(14,21),dailyHeader);
  const comparison=matchWeek(base,after);
  expect(comparison.delta).toBeCloseTo(-21.42857,4);
  expect(comparison.after.result-base.result).toBe(3600);
  const legacy={...base,week:{...base.week,campaign:"Prior"}};
  expect(matchWeek(legacy,after).reason).toBe("campaignName");
  expect(legacy.week.campaign).toBe("Prior");
  for(const [before,value,reason] of [[",Current",",Other","campaignName"],["76091","76092","account"],["8801","8800","entity"]]) {
    const changed=dailyRows(14,21).map(x=>x.replaceAll(before,value));
    expect(matchWeek(base,read(changed,dailyHeader)).reason).toBe(reason);
  }
});
it("only uses a matching campaign ID for renamed parents, and holds ambiguous dates and inconsistent IDs",()=>{
  const h=dailyHeader+",Campaign ID";
  const baseView=read(dailyRows(0,14,"801"),h);
  const base=save(baseView);
  const rows=dailyRows(14,21,"801");
  expect(matchWeek(base,read(rows.map(x=>x.replace(/Current/g,"Renamed")),h)).after.result).toBe(16800);
  expect(matchWeek(base,read(dailyRows(14,21),dailyHeader)).reason).toBe("campaignId");
  expect(matchWeek(base,read(dailyRows(14,21,"802"),h)).reason).toBe("campaignId");
  const view=read(rows,h);
  view.historyRows.push({...view.historyRows[0],creative:"Different name",segment:"Other"});
  expect(matchWeek(base,view).reason).toBe("identityConflict");
  view.historyRows.pop();
  view.historyRows.push({...view.historyRows[0],campaignId:"802"});
  expect(matchWeek(base,view).reason).toBe("campaignId");
  const group=choose(baseView).focus;
  const saveRows=rows=>snapshotWeek(baseView,{...group,rows},"Check","","Creative");
  expect(saveRows([...group.rows,{...group.rows.at(-1),campaign:"Conflicting"}])).toBeNull();
  expect(saveRows(group.rows.map((x,i)=>i===10?{...x,campaignId:"802"}:x))).toBeNull();
});
it("prioritizes currency at stake and delivery status rather than an outlier percentage", () => {
  const p = choose(read([prior, tiny]));
  expect(p.focus.name).toBe("Main");
  expect(p.exception.delivery).toBe("stopped");
  expect(p.exception.share).toBeCloseTo(0.00367, 5);
  expect(p.exception.g.delta).toBeCloseTo(127.39, 2);
  expect(p.exception.g.gap).toBeCloseTo(13.56, 2);
  expect(choose(read([prior, tiny.replace("inactive", "active")])).focus.name).toBe("Main");
  const large = tiny.replace("24.21", "600");
  expect(choose(read([prior, large])).focus.name).toBe("Main");
  expect(choose(read([prior, large.replace("inactive", "active")])).focus.name).toBe("Other");
});
it("compares an adjacent full week with range totals, requires identity review, and reconciles unit costs", () => {
  const result = matchWeek(record, read([next]));
  expect(result.needsConfirmation).toBe(true);
  expect(result.equalLength).toBe(false);
  expect(result.delta).toBeCloseTo(31.49, 2);
  expect(result.lead.id).toBe("CTR");
  expect(result.factors.reduce((sum, f) => sum + f.amount, 0)).toBeCloseTo(0.2 - record.cpa, 8);
  expect(record.week).not.toHaveProperty("rows");
  const target = { ...record, week: { ...record.week, target: 0.2 } };
  expect(matchWeek(target, read([next])).met).toBe(true);
  expect(matchWeek(target, read([next.replaceAll("500", "0")])).met).toBeNull();
  const ics = decodeURIComponent(calendarEvent({ ...record, id: "abc" }, "http://localhost/", (k) => k));
  expect(ics).toContain("DTSTART;VALUE=DATE:20250808");
  expect(ics).not.toMatch(/Main|secret|6576/);
});
it("rejects wrong period, entity, currency, attribution, outcome or ambiguous matches", () => {
  for (const [row, reason] of [
    [prior, "early"],
    [next.replace("08-07", "08-06"), "dates"],
    [next.replace("Main", "Other"), "entity"],
    [next.replace("7-day", "1-day"), "attribution"],
    [next.replace("link_click", "purchase"), "goal"],
  ]) {
    expect(matchWeek(record, read([row])).reason).toBe(reason);
  }
  expect(matchWeek(record, read([next], header.replace("USD", "KRW"))).reason).toBe("currency");
  expect(matchWeek(record, read([next, next.replace(",100,", ",120,")])).reason).toBe("ambiguous");
});
it("matches an ID after renaming but never mixes accounts or IDs", () => {
  const ids = header + ",Account ID,Ad ID";
  const base = save(read([prior + ",45,12"], ids));
  expect(matchWeek(base, read([next.replace("Main", "Changed") + ",45,12"], ids)).needsConfirmation).toBe(false);
  expect(matchWeek(base, read([next + ",46,12"], ids)).reason).toBe("account");
  expect(matchWeek(base, read([next + ",45,11"], ids)).reason).toBe("entity");
});
it("uses only the seven adjacent dates and does not compare missing days or zero events as a gain", () => {
  const days = Array.from({ length: 8 }, (_, i) =>
    next.replace("08-01", "08-0" + (i + 1)).replace("08-07", "08-0" + (i + 1)),
  );
  expect(matchWeek(record, read(days)).after.cost).toBe(700);
  const hole=days.filter((_,i)=>i!==3);
  expect(matchWeek(record,read(hole))).toMatchObject({reason:"gaps",missing:["2025-08-04"],absent:["2025-08-04"]});
  expect(matchWeek(record,read([...hole,days[3].replace("Main","Other")]))).toMatchObject({reason:"gaps",missing:["2025-08-04"],absent:[]});
  expect(matchWeek(record,read(days.slice(1)))).toMatchObject({reason:"gaps",missing:["2025-08-01"],absent:["2025-08-01"]});
  expect(matchWeek(record,read(days.slice(0,6)))).toMatchObject({reason:"gaps",missing:["2025-08-07"],absent:["2025-08-07"]});
  expect(matchWeek(record, read([next.replaceAll("500", "0")])).delta).toBeNull();
  expect(matchWeek(record, read([next.replace(",100,", ",0,")])).delta).toBeNull();
});
