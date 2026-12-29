import { expect, it } from "vitest";
import { attemptScope, historyFor, observation, sameObservation, validAttempt } from "./adAttempts";
import { nextReviewBase } from "./weeklyDecision";

const row = {
  id: "first", demo: false, period: { start: "2026-11-09", end: "2026-11-15" },
  note: "Original idea", currency: "KRW", metric: "Orders",
  week: { network: "google", key: "orders", adId: "101", segment: "Mobile", watch: "ctr", baseline: .02 },
  attempt: {
    version: "1", status: "changed", actual: "Add delivery fee", kind: "landing", when: "whole", day: "",
    seen: { peer: "", before: [2000,20], after: [2000,25], signal: [.02,.03], guard: "" },
  },
};
const result = {
  equalLength: true, window: { start: "2026-11-16", end: "2026-11-22" },
  before: { cost: 2000, result: 20, cpa: 100, ctr: .02, rows: ["do not store"] },
  after: { cost: 2000, result: 25, cpa: 80, ctr: .03, raw: "secret" },
};
const update = (attempt) => ({ ...row, attempt:{ ...row.attempt, ...attempt } });
const observed = (fields) => update({ seen: { ...row.attempt.seen, ...fields } });
const later = { ...row, id: "second", ...nextReviewBase(row,result) };
const read = (...rows) => historyFor(rows, row);
const reason = (record) => read(record).items[0].reason;

it("projects only aggregates and uses a concurrent control for the peer", () => {
  expect(observation(row,result)).toEqual(row.attempt.seen);
  const peer = { adId:"102", summary:{ ...result.after, result:30, cpa: 2000/30 } };
  expect(observation(row,result,peer)).toEqual({
    peer:"102", signal:[.03,.03], guard:"", before:[2000,25], after:[2000,30],
  });
  expect(observation(row,{reason:"early"})).toBeNull();
  expect(observation({...row,demo:true},result)).toBeNull();
});
it("keeps the plan, unknown execution, and no edits apart from credited changes", () => {
  expect(reason({...row,attempt:undefined})).toBe("unconfirmed");
  expect(reason(update({status:"skipped",when:"",actual:"",kind:""}))).toBe("skipped");
  expect(reason(update({seen:null}))).toBe("waiting");
  expect(reason(update({status:"planned"}))).toBe("damaged");
  expect(reason(update({status:"planned",actual:row.note}))).toBe("");
  expect(reason(update({actual:"   "}))).toBe("damaged");
  expect(reason(observed({before:[null,30]}))).toBe("damaged");
  expect(reason(update({when:"partial",day:"2026-11-18"}))).toBe("partial");
  expect(reason(update({when:"partial",day:"2026-11-23"}))).toBe("damaged");
  for (const when of ["mixed","unknown"]) expect(reason(update({when}))).toBe(when);
  expect(validAttempt(row, { ...row.attempt, seen:{...row.attempt.seen,peer:row.week.adId} })).toBe(false);
});
it("does not combine unrelated accounts, scopes, networks, ads or goals", () => {
  expect(attemptScope(row)).toBe(attemptScope(later));
  for (const key of ["network","account","segment","field","campaign","adSet","key","watch","attribution","adId"]) {
    expect(read({...later,week:{...later.week,[key]:"other"}}).items, key).toHaveLength(0);
  }
  expect(read({...later,currency:"USD"},{...later,demo:true},{...row,id:"other"}).items).toHaveLength(0);
  const known = {...row, week:{...row.week,account:"account"}};
  expect(attemptScope(known)).toBe(attemptScope({...known,id:"new"}));
});
it("counts each observed window once and keeps peer, original and change categories separate", () => {
  const result = read(row,later);
  expect(result.groups[0]).toMatchObject({pattern:"repeat",lower:2,total:2});
  expect(result.groups[0].trials[0].row.id).toBe("second");
  expect(read(row, {...later,period:row.period}).items.map(r=>r.reason)).toEqual(["overlap","overlap"]);
  expect(read(row, {...later,attempt:observed({peer:"102"}).attempt}).groups).toHaveLength(2);
  expect(read(row, {...later,attempt:update({kind:"bid"}).attempt}).groups).toHaveLength(2);
  expect(read(row, {...later,attempt:observed({after:[2000,15]}).attempt}).groups[0].pattern).toBe("inconsistent");
  const higher = observed({after:[2000,15]});
  expect(read(higher, {...later,attempt:higher.attempt}).groups[0].pattern).toBe("rethink");
});
it("keeps unreliable or conflicting readings from suggesting repeated improvement", () => {
  for (const guard of ["noSpend","fragile","length","missing","sparse","unavailable"]) {
    expect(reason(observed({guard}))).toBe(guard);
  }
  expect(reason(observed({after:[2000,0]}))).toBe("unavailable");
  expect(reason(observed({after:[2000,9]}))).toBe("sparse");
  expect(reason(observed({signal:[.01,null]}))).toBe("missing");
  expect(reason(observed({signal:null}))).toBe("missing");
  expect(read(row,{ ...later, attempt:observed({guard:"tradeoff"}).attempt }).groups[0])
    .toMatchObject({lower:1, total:2,pattern:"inconsistent"});
  expect(read(row, { ...later, attempt:observed({after:[2000,20]}).attempt }).groups[0].pattern).toBe("inconsistent");
});
it("surfaces the last unmodified week as context, never as a control or a win", () => {
  const skip = update({status:"skipped",when:"",kind:"",actual:""});
  expect(read(skip,later)).toMatchObject({eligible:1, unchanged:{row:{id:"first"},delta:expect.closeTo(-20)}});
  expect(read({...skip,attempt:{...skip.attempt,seen:null}},later).unchanged).toBeUndefined();
  expect(read({...skip,attempt:{...skip.attempt,seen:{...skip.attempt.seen,peer:"333"}}},later).unchanged).toBeUndefined();
});
it("does not pool different changes merely because they affect the same part of an ad", () => {
  const amend = actual => ({ ...later, attempt:{ ...later.attempt, actual } });
  for (const actual of ["Add delivery date", "Add delivery fee 2", "add delivery fee"]) {
    const review = read(row,amend(actual));
    expect(review.eligible).toBe(2);
    expect(review.groups.map(g=>[g.change,g.total,g.pattern])).toEqual([
      [actual,1,"once"],["Add delivery fee",1,"once"],
    ]);
  }
  expect(read(row,amend("  Add   delivery  fee  ")).groups[0]).toMatchObject({
    change: "Add delivery fee", total:2, pattern:"repeat",
  });
  const plan = {...later,note:"Add delivery fee",attempt:{...later.attempt,status:"planned"}};
  expect(read(row,plan).groups[0].total).toBe(2);
  const long = "Detail ".repeat(12);
  expect(read(update({actual:long+"1"}),amend(long+"2")).groups).toHaveLength(2);
});
it("keeps earlier recommendations independent of later results", () => {
  const history = historyFor([later,row],row,{throughCurrent:true});
  expect(history.groups[0]).toMatchObject({total:1, pattern:"once"});
  expect(historyFor([later,row],later,{throughCurrent:true}).eligible).toBe(2);
  expect(read(row,later).groups[0].pattern).toBe("repeat");
});
it("distinguishes observed cost changes from consistent supporting evidence", () => {
  const view = { ...result, before:{ ...result.before, perClick:.10 }, after:{ ...result.after, perClick:.08 } };
  const seen = observation(row,view);
  expect(seen).toMatchObject({ guard:"tradeoff", perClick:[.10,.08] });
  const review = read(row,{...later,attempt:{...later.attempt,seen}});
  expect(review.groups[0]).toMatchObject({ observedLower:2, observedHigher:0, lower:1, mixed:1, pattern:"inconsistent" });
  const peer = observation(row,view,{adId:"102",summary:{ ...view.after,ctr:.06,result:20,cpa:100,perClick:.05 }});
  expect(peer).toMatchObject({before:[2000,25],guard:"tradeoff",perClick:[.08,.05]});
  expect(read(observed(peer)).groups[0]).toMatchObject({observedLower:0,observedHigher:1,mixed:1});
  for(const week of [{clickGoal:true},{watch:"perClick"}])
    expect(observation({...row,week:{...row.week,...week}},view).perClick).toBeUndefined();
  expect(observation(row,{ ...view,before:result.before }).perClick).toBeUndefined();
  expect(reason(observed({perClick:[null,.03]}))).toBe("damaged");
  expect(reason(observed({perClick:[.02,-.03]}))).toBe("damaged");
});
it("preserves older aggregate-only comparisons while checking newer per-click evidence", () => {
  const older = row.attempt.seen;
  const current = {...older,perClick:[.03,.08]};
  expect(sameObservation(older,current)).toBe(true);
  expect(sameObservation(current,older)).toBe(false);
  expect(sameObservation(current,{...current,perClick:[.03,.06]})).toBe(false);
  for(const fields of [{peer:"700"},{guard:"sparse"},{after:[2001,25]},{signal:null}])
    expect(sameObservation(older,{...current,...fields})).toBe(false);
});
