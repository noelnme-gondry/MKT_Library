import { expect, it } from "vitest";
import { buildDemoCsv } from "@/utils/demoData";
import { contentExampleContrast, contentExampleGap, elementP } from "./contentElementReadout";

const rows = buildDemoCsv("content_attr","ko").raw;
const fit = { outcome:"ctr", k:5, validationRows:rows, rows:[{name:"title_has_number", binary:true, coef:1.347, sig:true}] };
it("derives the same sample gap and preserves unknown upload units", () => {
  expect(contentExampleGap(rows,"title_has_number").toFixed(2)).toBe("1.47");
  expect(contentExampleContrast(fit,true,"ko").headline).toMatch(/제목에 숫자.*1\.47%p.*1\.35%p/);
  expect(contentExampleContrast(fit,true,"en").headline).toMatch(/1\.47 pp.*1\.35 pp/);
  expect(contentExampleContrast(fit,false,"ko")).toBeNull();
  expect(contentExampleContrast({...fit,outcome:"revenue"},true,"en")).toBeNull();
});
it("reports a bound for tiny p-values without rounding up from below .001", () => {
  for(const p of [0, 1e-12, 0.00099]) expect(elementP(p,true)).toBe("BH p<0.001");
  expect(elementP(.001)).toBe("0.001");
  expect(elementP(.025,true)).toBe("BH p=0.025");
  expect(elementP(NaN)).toBe("—");
});
