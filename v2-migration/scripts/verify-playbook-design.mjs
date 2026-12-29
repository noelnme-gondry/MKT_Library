import { chromium } from "@playwright/test";
import { mkdirSync,readFileSync,writeFileSync } from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch();
const data=["date,holdout_group,numerator,denominator,spend,revenue_d7",...[9,10,11].flatMap(d=>{
  const date="2026-12-"+String(d).padStart(2,"0");
  return [date+",exposed,"+(d===9?100:200)+",1000,100000,200000",date+",holdout,100,1000,0,0"];
})];
const numeric=["date,group,conversions",...Array.from({length:24},(_,i)=>["1","0"].map((g,k)=>
  ["2026-12-"+String(i+1).padStart(2,"0"),g,100+i%3+(i>=12?(k?-20:20):0)].join(","))).flat()];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=root+(en?"/en":""),url=base+"/tools/incrementality";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(4000);
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,120));
  };
  await p.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  p.on("pageerror",e=>check("browser error",false,e.message.slice(0,150)));
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const ready=async(rows,method)=>{
    await p.goto(url,{waitUntil:"networkidle"});
    if(method)await p.locator("#incrementality-tab-"+method).press("Enter");
    await p.locator("#tab-incr input[type=file]").first().setInputFiles({name:"local-design.csv",mimeType:"text/csv",buffer:Buffer.from(rows.join("\n"))});
    await p.locator("[data-incr-feedback]:focus").first().waitFor();await settle();
  };
  const rootCard=p.locator("#tab-incr .result-action-card"),dialog=p.getByRole("dialog").last();
  const trigger=p.locator("#tab-incr .declared-conditions__open");
  const enter=async()=>{
    await rootCard.locator("[data-project-return]").press("Enter");
    await p.waitForURL(base+"/weekly-review#wr-history");
    await p.locator("#wr-history button").first().waitFor();await settle();
  };
  const close=async()=>{await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();};
  const title=async()=>dialog.evaluate(el=>{
    const all=el.querySelectorAll("h2"),h=all[0];
    return {count:all.length,text:h?.textContent,linked:!!h?.id&&el.getAttribute("aria-labelledby")===h.id&&!h.classList.contains("sr-only")};
  });
  try{
    await ready(data);
    const dates=p.locator("select.map-select:visible");
    await dates.first().selectOption("2026-12-10");await dates.last().selectOption("2026-12-11");await settle();
    const baseline=await rootCard.locator(".result-action-card__stats").innerText();
    const settings=p.locator("#tab-incr .report-context__edit");
    await settings.press("Enter");
    const other=await title();check("settings name",other.count===1&&other.linked,other);await close();
    const region=/집단 배정|cluster assignment/i,again=/중복 집계|repeated counts/i,split=/비무작위|nonrandom assignment/i;
    const action=/집단별|cluster-level/i;
    for(const [key,answers,required] of [
      ["cluster",["region","randomized","planned","none","unique"],[region,action,/p값|p-value/i]],
      ["duplicates",["person","randomized","planned","none","repeated"],[again]],
      ["selection",["person","comparison","planned","none","unique"],[split]],
      ["combined",["region","comparison","changed","present","repeated"],[region,action,again,split,/기간 변경|changed window/i,/동시 변경|concurrent changes/i]],
      ["people",["person","randomized","planned","none","unique"],[]],
    ]){
      await trigger.press("Enter");await dialog.waitFor();
      const selects=dialog.locator("select");
      for(const [i,value] of answers.entries())await selects.nth(i).selectOption(value);
      const matches=text=>required.every(r=>r.test(text));
      const ct=await title();
      check(key+" title",ct.linked&&ct.count===1&&ct.text===(en?"Test design":"실험 설계 확인"),ct);
      const note=await dialog.locator(".declared-conditions-dialog__status").innerText();
      check(key+" note",matches(note),note);
      await close();
      const text=await rootCard.innerText(),status=await p.locator(".declared-conditions__status").first().innerText();
      check(key+" result",matches(text)&&!/설계를 확인하기 전에는|until the test design is confirmed|확인 전에는|until confirmed/.test(text+status)&&
        (await rootCard.locator(".decision-review-launch").count()>0)===(key==="people")&&
        await rootCard.locator(".result-action-card__stats").innerText()===baseline&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),{status,text:text.slice(0,740)});
      await rootCard.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first().press("Enter");
      const preview=await dialog.innerText();
      check(key+" preview",matches(preview)&&preview.includes("1.00×"),preview.slice(0,724));await close();
      if(key==="people")continue;
      await enter();const guide=await p.locator("#wr-history").innerText();
      check(key+" weekly",matches(guide),guide);
      if(key==="cluster")await p.screenshot({path:dir+"/"+lang+"-"+width+"-cluster.png"});
      await p.locator("#wr-history button").first().press("Enter");
      await p.waitForURL(url);await trigger.waitFor();await settle();
      check(key+" return",await trigger.evaluate(el=>document.activeElement===el)&&matches(await rootCard.innerText()));
    }
  }catch(e){check("holdout exception",false,e.message.slice(0,350));}
  for(const method of ["on","off"]){
    try{
      await ready(numeric,method);
      const controls=p.locator(".incr-prepost-setup select");
      for(const [i,value] of [[1,"2026-12-13"],[3,"0"],[4,"1"]])await controls.nth(i).selectOption(value);
      await p.locator("#incrementality-tab-"+method).focus();await settle();
      await enter();
      for(const phase of ["initial","forward 1","forward 2","forward 3","forward 4"]){
        if(phase!=="initial"){
          await p.goForward();await p.waitForURL(base+"/weekly-review#wr-history");await p.locator("#wr-history button").first().waitFor();await settle();
        }
        const tabState=()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.id,document.activeElement.innerText?.slice(0,36),Math.round(scrollY)]);
        const before=await tabState();
        await p.keyboard.press("Tab");await settle();const after=await tabState();
        check(method+" "+phase+" tab",await p.locator("#wr-history button:focus").count()===1,{before,after});
        await p.goBack();await p.waitForURL(url);await rootCard.waitFor();await settle();
        check(method+" "+phase+" back",await rootCard.locator("[data-project-return]:focus").count()===1&&(await rootCard.innerText()).includes("+40.0"),await tabState());
      }
    }catch(e){check(method+" exception",false,e.message.slice(0,350));}
  }
  await p.close();
  writeFileSync(dir+"/design.json",JSON.stringify(checks,null,2));
}
await browser.close();
console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
