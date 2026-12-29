import { describe, expect, it, vi } from "vitest";
import { validateExperimentImport, readExperimentCounts, posteriorDirection, participantBudget, reviewExperimentRows, describeExperimentIssues, binaryReadout, formatExperimentP } from "./experimentReadout";
import { cleanToolInputs } from "./analysis-settings/toolInputs";
import { FOLLOWUP_INPUTS } from "./recipe/followupInputs";
import { STATS } from "@/utils/abTestMath";

const normal = {nA:"1000",xA:"100",nB:"1000",xB:"120"};
describe("CSV and manual cross-check", () => {
  it("does not imply an exact zero below the display precision",()=>{
    expect(formatExperimentP(0)).toBe("<0.0001");
    expect(formatExperimentP(1e-6,true)).toBe("p <0.0001");
    expect(formatExperimentP(0.0001)).toBe("0.0001");
    expect(formatExperimentP(0.086686,true)).toBe("p = 0.0867");
    expect(formatExperimentP(null)).toBe("—");
  });
  const first = { is_control:"1", numerator:"100", denominator:"1,000" };
  const second = { is_control:"0", numerator:"120", denominator:"1000" };
  it.each(["ko","en"])("uses one import check for samples and the column editor (%s)", locale => {
    const read = (mappedRows, replacing) => validateExperimentImport({mappedRows}, locale, replacing);
    expect(read([first, second], true)).toBeNull();
    expect(read([{ cost:"10" }], false)).toBeNull();
    expect(read([{ cost:"10" }], true)).toMatch(/기존 결과|Previous results/);
    expect(read([first, {...second, is_control:"unknown"}], true)).toMatch(/기존 결과|Previous results/);
  });
  it.each([["1","0"], [true,false], ["y","N"], ["yes"," no "], [1,0]])("recognizes explicit flags %s / %s", (a,b) => {
    const csv = reviewExperimentRows([{...first,is_control:a}, {...second,is_control:b}]);
    expect(csv.counts).toEqual(readExperimentCounts(normal).counts);
    const result = binaryReadout(csv.counts, STATS);
    expect(result.testMethod).toBe("normal");
    expect(result.pValue.toFixed(4)).toBe("0.1529");
  });
  it.each([["is_control","unknown"],["is_control",""],["is_control","test"],["numerator","100.9"],
    ["denominator","1000.5"],["denominator","0"],["numerator","1001"],["numerator","-1"],["numerator",""],
    ["denominator","9007199254740991"],["denominator","10,00"],["numerator","1%"]])("blocks row two %s=%s", (field,value) => {
    const result = reviewExperimentRows([first,{...second,[field]:value}]);
    expect(result.counts).toBeUndefined();
    expect(result.issues[0]).toMatchObject({ row:2,field });
    expect(describeExperimentIssues(result,"ko")).toContain("데이터 2행 · " + field);
    expect(describeExperimentIssues(result,"en")).toContain("Data row 2 · " + field);
  });
  it("rejects a fraction even if generic normalization rounded it", () => {
    const csv = reviewExperimentRows([first,second], {raw:[{x:"100.000000000000001"},{x:"120"}],mapping:{x:"numerator"}});
    expect(csv.issues[0].field).toBe("numerator");
  });
  it("does not infer a missing arm or merge contradictory flags",()=>{
    expect(reviewExperimentRows([first]).issues[0].code).toBe("missingArm");
    expect(reviewExperimentRows([{...first,arm_id:"A"},{...second,arm_id:"A"}]).issues[0].field).toBe("arm_id");
  });
  it.each([true, false])("requires a single observation bucket per group (IDs %s)", named=>{
    const a = named ? {...first,arm_id:"A"} : first;
    const b = {...second,numerator:125,...(named ? {arm_id:"B"} : {})};
    const valid = reviewExperimentRows([a,b]);
    expect(binaryReadout(valid.counts,STATS).pValue.toFixed(4)).toBe("0.0769");
    const repeated = reviewExperimentRows([a,b,a,b]);
    expect(repeated.counts).toBeUndefined();
    expect(repeated.issues[0]).toMatchObject({row:3,code:"repeat",repeat:{first:1,group:named?"A":"Control"}});
    expect(repeated.issues[1]).toMatchObject({row:4,code:"repeat",repeat:{first:2,group:named?"B":"Test"}});
    expect(reviewExperimentRows([a,b,{...b,numerator:"112",date:"2027-01-02"}]).issues[0].code).toBe("repeat");
  });
  it("uses the same exact p and undefined relative lift in both routes",()=>{
    const csv = reviewExperimentRows([{is_control:"1",numerator:0,denominator:10},{is_control:"0",numerator:4,denominator:10}]);
    const result = binaryReadout(csv.counts, STATS);
    expect(result).toEqual(binaryReadout(readExperimentCounts({nA:10,xA:0,nB:10,xB:4}).counts, STATS));
    expect(result).toMatchObject({testMethod:"fisher",liftRel:null,liftAbs:0.4});
    expect(result.pValue.toFixed(4)).toBe("0.0867");
    expect(binaryReadout({...csv.counts,xB:0},STATS).liftRel).toBeNull();
    expect(binaryReadout({...csv.counts,xA:4,xB:0},STATS).liftRel).toBe(-1);
  });
});
describe("manual experiment inputs", () => {
  it("converts integer exponents without truncation", () => {
    expect(readExperimentCounts({...normal, xA:"1e2", nB:"1e3"}).counts).toEqual({nA:1000,xA:100,nB:1000,xB:120});
  });
  it.each(["", "100.9", "1000.5", "-1", "0.00000000000000001", "1001", "1e309", "100.000000000000000001"])("rejects %s", xA => {
    expect(readExperimentCounts({...normal,xA}).errors.xA).toBeTruthy();
  });
  it.each(["", "0", "1", "-1", "100.9", "9007199254740992"])("rejects bad Welch sample size %s", nA => {
    expect(readExperimentCounts({...normal,nA}, true).errors.nA).toBeTruthy();
  });
  it("guards the combined integer total",()=>{
    expect(readExperimentCounts({...normal,nA:String(Number.MAX_SAFE_INTEGER)}).invalid).toBe(true);
  });
  it.each([0,100,1000])("avoids a direction at identical counts %i",x=>{
    const result=STATS.bayesianAB({nA:1000,nB:1000,xA:x,xB:x});
    expect(posteriorDirection(result.probBWins).arm).toBeNull();
  });
  it.each([[0.6,"weak"],[0.8,"moderate"],[0.9232,"moderate"],[0.95,"strong"],[1,"strong"]])("mirrors %f",(p,strength)=>{
    expect(posteriorDirection(p)).toEqual({arm:"B",strength});
    expect(posteriorDirection(1-p)).toEqual({arm:"A",strength});
  });
  it("preserves the legacy cost keys without treating them as per-participant values",()=>{
    const old={planCprA:"1000",planCprB:"1500"};
    expect(cleanToolInputs("5-4",old)).toEqual(old);
    const next={participantCostA:"12",participantCostB:"0"};
    expect(cleanToolInputs("5-4",next)).toEqual(next);
    for (const key of Object.keys(next)) expect(FOLLOWUP_INPUTS["5-4"][key].private).toBe(true);
  });
  it("prevents invalid inputs from reaching the calculator",()=>{
    const fn=vi.fn();
    for(const costs of [{A:""},{A:"-1"},{A:"1000",B:"-2000"},{A:"1000",B:"Infinity"}]){
      expect(participantBudget({n:31235},costs,{},fn).issue).toBeTruthy();
    }
    expect(participantBudget({n:31235},{A:"10",B:""},{B:true},fn).issue).toBe("cost");
    expect(participantBudget({invalid:true},{A:"10"},{},fn).issue).toBe("design");
    expect(fn).not.toHaveBeenCalled();
  });
  it("distinguishes zero from blank and guards overflow",()=>{
    const calc=B=>participantBudget({n:31235},{A:"1000",B},{},STATS.budgetForTest);
    expect(calc("").result.total).toBe(62470000);
    expect(calc("0").result.total).toBe(31235000);
    expect(calc("1e306").issue).toBe("range");
  });
});
