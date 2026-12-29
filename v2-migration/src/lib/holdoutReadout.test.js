import { it, expect } from "vitest";
import { auditHoldout, holdoutCoverage, iRoasLabel, spendComparison } from "./holdoutReadout";
import { getToolGuide } from "@/utils/toolGuide";

const exp = {date:"2026-12-10",holdout_group:"exposed",numerator:"200",denominator:"1,000"};
const hold = {...exp,holdout_group:"holdout",numerator:"100"};
const audit = (raw,lang="ko")=>auditHoldout({raw,headers:Object.keys(raw[0])},lang);

it.each([[1,"1.00×","같습니다","equals"],[1.00001,">1.00×","큽니다","exceeds"],
  [0.99999,"<1.00×","작습니다","below"],[0,"0.00×","작습니다","below"]])("shows the unrounded direction for iROAS %s",(ratio,label,ko,en)=>{
  expect(iRoasLabel(ratio)).toBe(label);
  expect(spendComparison(ratio,"ko")).toContain(ko);
  expect(spendComparison(ratio,"en")).toContain(en);
});

it("keeps conversions independent of missing or malformed money and respects zero",()=>{
  const row = (spend,revenue_d7) => audit([{...exp,spend,revenue_d7},hold],"en").series.byDate.get(exp.date).exp;
  expect(row("100,000",0)).toEqual({n:200,d:1000,s:100000,rev:0});
  const bad=row("1,00,00","");
  expect(bad.n).toBe(200);
  expect(bad.s).toBeNaN();
  expect(bad.rev).toBeNaN();
  expect(bad.issues[0]).toContain("Data row 1 · spend — Invalid amount");
  expect(bad.issues[1]).toContain("Data row 1 · revenue_d7 — Missing amount");
});

it.each(["ko","en"])("derives the same four required columns as the guide %s",lang=>{
  const cols=getToolGuide("5-23:suppression",lang).needs.filter(x=>x.required).map(x=>x.col);
  expect(cols.sort()).toEqual(Object.keys(exp).sort());
  for(const key of cols){
    const row={...exp};
    delete row[key];
    const result=audit([row,hold],lang);
    expect(result.state).toBe("missing_columns");
    expect(result.error).toContain(key);
  }
});

it.each([["date",""],["date","2026-02-30"],["date","2026-12"],["holdout_group","missing"],
  ["numerator","200.9"],["numerator",""],["numerator","1001"],["denominator","1000.5"],["denominator",""],
  ["denominator","-1"],["denominator","0"],["numerator","100.0000000000000001"]])("identifies invalid %s %s",(key,value)=>{
  const result=audit([exp,{...hold,[key]:value}],"en");
  expect(result.state).toBe("invalid_data");
  expect(result.error).toContain("Data row 2 · "+key);
});

it("preserves one-day paired observations and detects missing calendar dates without imputation",()=>{
  const same=audit([exp,hold]);
  expect(same.coverage).toEqual({paired:1,gaps:[]});
  expect(same.series.expRate).toEqual([20]);
  const data=audit([exp,{...hold,date:"2026-12-13"}]);
  expect(data.coverage).toEqual({paired:0,gaps:[
    {date:"2026-12-10",group:"holdout"},{date:"2026-12-11 – 2026-12-12",group:"exposed + holdout"},
    {date:"2026-12-13",group:"exposed"}]});
  expect(data.series.expRate).toEqual([20,null]);
  expect(holdoutCoverage(data.series,"2026-12-10","2026-12-10").paired).toBe(0);
});

it.each(["미노출", "미노출군", "노출 안 됨", "unexposed", "not exposed", "none", "someone", "on-call", "offsite", "uncontrolled", "holdout/exposed", "test control", "노출/대조군", ""])("never infers assignment from part of %j", label => {
  for (const lang of ["ko","en"]) {
    const result = audit([{...exp, holdout_group:label}, hold], lang);
    expect(result.state).toBe("invalid_data");
    expect(result.error).toContain(label || (lang==="ko" ? "빈칸" : "blank"));
    expect(result.error).toContain(lang==="ko" ? "데이터 1행" : "Data row 1");
    expect(result.series).toBeUndefined();
  }
});
it.each([[1,0], ["test","control"], [" TREATMENT ","Holdout"], ["on","off"], ["노출","대조군"], ["노출군","홀드아웃"], ["Exposed group","control_group"]])("keeps exact %s and %s assignments", (test,control) => {
  const result = audit([{...exp,holdout_group:test}, {...hold,holdout_group:control}]);
  expect(result.series?.expRate).toEqual([20]);
  expect(result.series?.holdRate).toEqual([10]);
});
it.each([["exposed",1],["1",1],["TREAT",1],["대조군",2],["0",2],["holdout",2]])("rejects repeated date and role %s even when counts or labels differ", (label,first) => {
  const rows = [exp,hold,{...exp,date:"2026/12/10",holdout_group:label,numerator:25}];
  const result = audit(rows,"en");
  expect(result.state).toBe("invalid_data");
  expect(result.error).toContain("2026-12-10");
  expect(result.error).toContain("Data row 3");
  expect(result.error).toContain("row "+first);
  expect(result.series).toBeUndefined();
  expect(rows).toHaveLength(3);
});
