import { it,expect } from "vitest";
import { prePostColumns, didReadout } from "./prePostReadout";

const main={date:"2026-12-10",group:"1",conversions:"200"};
function read(row,locale="en"){
  return prePostColumns({raw:[row],headers:Object.keys(row)},locale);
}
it.each(["en","ko"])("recognizes roles by header and validates before accepting the file %s",locale=>{
  const valid=read(main,locale);
  expect(valid.numericCols).toEqual(["conversions"]);
  expect(valid.defaultGroup).toBe("group");
  for(const [key,value] of [["date","2026-02-30"],["date",""],["conversions","bad"],["conversions",""],["group",""]]){
    expect(read({...main,[key]:value},locale).error).toContain(key);
  }
  expect(read({other:"a",wrong:"b"},locale).error).toContain("date");
  expect(read({date:main.date,group:"1"},locale).error).toContain("conversions");
});
it("preserves the sign of treatment minus control on an inverted intervention",()=>{
  const did=didReadout({treatPreMean:101,treatPostMean:81,ctrlPreMean:101,ctrlPostMean:121,ctrlDelta:20,
    didDelta:-40,pairedPostN:12,incrementalTotal:-480},"ko");
  expect(did.stats.map(s=>s.value)).toEqual(["-20.0","+20.0","-40.0","-480.0"]);
});
