import { it, expect } from "vitest";
import { copyCandidate, nextReviewBase, weeklyReading } from "./weeklyDecision";
import { matchWeek } from "./weeklyLoop";
import { observation, validAttempt } from "./adAttempts";
import { stats } from "./metaFirst";

const record = {
  week: {
    network: "google", attribution: "", key: "conversions", field: "creative", level: "ad", watch: "ctr",
    name: "Old", adId: "100", campaign: "A", adSet: "work", segment: "Mobile",
    baseline: .025, impressions: 28000, clicks: 700, target: 12800, reduction: 20,
  },
  cost: 560000, result: 35, cpa: 16000, metric: "Conversions", currency: "KRW",
  period: { start: "2026-11-09", end: "2026-11-15" }, testCopy: "title",
};
const rows = (id, copy, clicks, result) => Array.from({ length: 7 }, (_, d) => ({
  date: "2026-11-" + (16 + d), adId: id, copy: [copy], campaign: "A", group: "work",
  segment: "Mobile", entity: id, creative: "Ad " + id, clicks, result, impressions: 4000, cost: 80000,
}));
const control = rows("100", "old", 160, 8);
const alternative = rows("200", "title", 240, 6);
const read = (historyRows) => matchWeek(record, {
  source: { google: true, key: "conversions", groupBy: "creative", level: "ad", currency: "KRW",
    start: "2026-11-16", end: "2026-11-22", grain: "daily" },
  historyRows,
});
const match = read([...control, ...alternative]);

const prior = rows("100", "old", 100, 5).map((r,i)=>({...r,date:"2026-11-"+String(9+i).padStart(2,"0")}));
const fortnight = (past, current = control) => matchWeek(record, {
  source: { google: true, key: "conversions", groupBy: "creative", level: "ad", currency: "KRW",
    start: "2026-11-09", end: "2026-11-22", grain: "daily" },
  historyRows:[...past,...current,...alternative],
});
function checkObservation(result, guard) {
  const seen = observation(record,result);
  expect(seen.guard).toBe(guard);
  expect(validAttempt(record,{version:"1",status:"changed",actual:"edit",kind:"headline",when:"whole",day:"",seen})).toBe(true);
  expect(JSON.stringify(seen)).not.toMatch(/2026-|matches|rows|dates/);
}

it("surfaces revised conversions without overwriting the saved week or affecting peers", () => {
  const m = fortnight(prior.map(r=>({...r,result:10, clicks:120})));
  expect(m.revision).toEqual({cost:560000,result:35});
  expect(m.before).toMatchObject({result:70,cpa:8000,ctr:.03});
  expect(weeklyReading(record,m)).toMatchObject({decision:"revised",delta:25,signal:{before:.03}});
  expect(record.result).toBe(35);
  expect(nextReviewBase(record,m).result).toBe(56);
  checkObservation(m,"revised");
  expect(weeklyReading(record,m,m.variants[0]).decision).toBe("tradeoff");
  expect(weeklyReading(record,fortnight(prior.map(r=>({...r,cost:65000})))).decision).toBe("revised");
});

it("excludes a price drop driven by just one weekday even with 35+ results", () => {
  const m = fortnight(prior,control.map((r,i)=>({...r,result:i===2?26:5})));
  expect(m.weekday).toEqual({dates:["2026-11-11","2026-11-18"],prices:[16000,16000]});
  expect(weeklyReading(record,m)).toMatchObject({decision:"weekday",delta:-37.5});
  checkObservation(m,"weekday");
  const concentrated = fortnight(prior,control.map((r,i)=>({...r,result:i===2?56:0})));
  expect(concentrated.weekday.prices).toEqual([16000,null]);
  checkObservation(concentrated,"weekday");
});

it("does not invent daily evidence from an incomplete prior or flag a consistent trend", () => {
  for (const earlier of [prior, prior.slice(1).map(r=>({...r,result:15})), [], [...prior,prior[1]]]) {
    const m = fortnight(earlier);
    expect(m.revision).toBeUndefined();
    expect(m.weekday).toBeUndefined();
    expect(weeklyReading(record,m).decision).toBe("candidate");
    expect(m.before.result).toBe(record.result);
  }
});

it("distinguishes cheaper original over time from a costlier peer with higher CTR in the same week", () => {
  expect(match.reason).toBeUndefined();
  const original = weeklyReading(record, match);
  expect(original.delta).toBeCloseTo(-37.5);
  expect(original.decision).toBe("candidate");
  const peer = copyCandidate(match);
  expect(peer.adId).toBe("200");
  const test = weeklyReading(record, match, peer);
  expect(test.delta).toBeCloseTo(33.33333);
  expect(test.decision).toBe("tradeoff");
  expect(test.signal).toEqual({ key: "ctr", before: .04, after: .06 });
});

it("suggests no copy shortcut for incomplete, shared or inconsistent evidence", () => {
  for (const data of [
    [...control, ...alternative.slice(1)],
    [...control, ...alternative, ...rows("300", "title", 200, 6)],
    [...rows("100", "title", 160, 8), ...alternative],
    [...control, ...alternative.slice(1), { ...alternative[0], copy: [] }],
    [...control, ...alternative.map((r) => ({ ...r, group: "other" }))],
  ]) expect(copyCandidate(read(data))).toBeNull();
});

it("rolls only the selected ad and reporting window forward with a fixed target", () => {
  const base = nextReviewBase(record, match, match.variants[0]);
  expect(base.week).toMatchObject({ adId: "200", group: "200", target: 12800, reduction: null, baseline: .06 });
  expect(base.period).toEqual({ start: "2026-11-16", end: "2026-11-22" });
  expect(base.cost).toBe(560000);
  expect(base.result).toBe(42);
  expect(JSON.stringify(base)).not.toMatch(/title|copy|rows|Old/);
  expect(nextReviewBase({ ...record, demo: true }, match)).toBeNull();
  expect(nextReviewBase(record, { ...match, after: { cost: 0, result: 1 } })).toBeNull();
});

it.each([
  [0, 40, "noSpend"], [560000, 0, "unavailable"], [5000, 1, "sparse"],
  [560000, 36, "fragile"], [400000, 35, "quality"], [560000, 35, "steady"],
])("holds conclusions for cost %i, outcomes %i (%s)", (cost, result, reason) => {
  const after = stats([{ cost, result, clicks: 800, impressions: 28000 }]);
  expect(weeklyReading(record, { ...match, after }).decision).toBe(reason);
});

it("names the missing inputs of a saved check without treating a real zero as absent", () => {
  const stored={...record,week:{...record.week,query:"bag",queryByAd:true,queryClicks:350,queryResults:21}};
  const readFields=(saved,metrics,linkClicks=false)=>weeklyReading(saved,{...match,linkClicks,after:{...match.after,...metrics}});
  expect(readFields(stored,{clicks:null,ctr:null,perClick:null})).toMatchObject({decision:"missing",missingFields:["clicks"]});
  expect(readFields(stored,{clicks:0,ctr:0,perClick:null}).missingFields).toEqual([]);
  expect(readFields(stored,{impressions:null,ctr:null}).missingFields).toEqual(["impressions"]);
  const previous={...record,week:{...record.week,network:"meta",watch:"hook",landing:500,baseline:.2}};
  const meta=readFields(previous,{plays:5600,hook:.2,clicks:null,ctr:null,perClick:null});
  expect(meta).toMatchObject({decision:"missing",missingFields:["link"]});
  expect(readFields(previous,{hook:null,plays:null},true)).toMatchObject({decision:"missing",missingFields:["plays"]});
  expect(readFields(previous,{hook:.2,plays:5600,landing:null},true).missingFields).toEqual([]);
});
it("keeps missing watch metrics distinct from a zero rate and does not compare totals for unequal dates", () => {
  const after = stats([{ cost: 200000, result: 20, impressions: 2000, clicks: null }]);
  expect(weeklyReading(record, { ...match, after }).decision).toBe("missing");
  const next = { ...match, after: { ...after, ctr: .04 }, equalLength: false };
  expect(weeklyReading(record, next)).toMatchObject({ comparable: false, decision: "candidate" });
});
