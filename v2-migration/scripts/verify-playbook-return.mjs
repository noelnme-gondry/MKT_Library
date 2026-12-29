import { monitorFile } from "./playbook-monitor-fixture.mjs";
import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const origin="http://127.0.0.1:4284";
const folder="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(folder,{recursive:true});
const results=[];
const browser=await chromium.launch();
for(const en of [false,true]){
  const lang=en?"en":"ko";
  const width=en?1440:390;
  const page=await browser.newPage({viewport:{width,height:844},isMobile:!en,hasTouch:!en,locale:"ko-KR"});
  await page.route("**/*",r=>new URL(r.request().url()).origin===origin&&r.request().method()==="GET"?r.continue():r.abort());
  page.setDefaultTimeout(25000);
  const check=(test,pass,actual)=>{
    results.push({lang,test,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,test);
  };
  page.on("pageerror",e=>check("page error",false,e.message.slice(0,160)));
  const report=page.locator("main");
  const section=page.getByRole("heading",{name:en?"Seven days after the review":"지난 결정, 그 후 7일"}).locator("xpath=ancestor::section[1]");
  const btn=name=>page.getByRole("button",{name});
  const lag=page.getByLabel(en?"Reporting lag":"집계 지연");
  const saved=()=>page.evaluate(()=>JSON.stringify(localStorage));
  const tick=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
  async function open(mode,first=0,last=62){
    const counter=()=>page.evaluate(()=>window.dataLayer.filter(e=>e[1]==="monitor_file_read"||e[1]==="monitor_file_failed").length);
    const n=await counter();
    await page.getByLabel(en?"Watch CSV":"모니터 CSV").setInputFiles(monitorFile(mode,first,last));
    await page.waitForFunction(n=>window.dataLayer.filter(e=>e[1]==="monitor_file_read"||e[1]==="monitor_file_failed").length>n,n);
    await tick();
  }
  try{
    await page.goto(origin+(en?"/en":"/"),{waitUntil:"networkidle"});
    await btn(en?"Spend alert example":"지출 이상 감지 예시").click();
    await open("initial",0,55);
    await page.getByLabel(en?"Decision":"이번 결정").first().selectOption("creative");
    await btn(en?"Save review":"이번 기준과 결정 저장").click();
    await tick();
    const base=await saved();
    const range=text=>text.includes("2026-10-26")&&text.includes("2026-11-08")&&text.includes("14");
    check("saved export range",range(await report.innerText()),(await report.innerText()).slice(-440));
    await page.reload({waitUntil:"networkidle"});
    const resume=btn(en?/saved ·/ :/기준 저장됨/);
    check("home return range",range(await resume.innerText()),await resume.innerText());
    await resume.press("Enter");
    check("monitor return range",range(await report.innerText()),(await report.innerText()).slice(0,450));
    await open("seven",56);
    check("only next seven",await page.getByRole("alert").count()>0&&range(await report.innerText()),(await report.innerText()).slice(0,380));
    const completed=s=>s.includes("₩10,000 → ₩5,000")&&s.includes("₩6,000")&&s.includes(en?"Change creative":"소재 교체");
    await open("two",49);
    check("two weeks and frozen line",completed(await section.innerText()),await section.innerText());
    for (const [delta,sign] of [[-1,"<"],[0,"="],[1,">"]]) {
      await open("border"+delta);
      const text=await section.innerText();
      const kind=await section.locator("b[data-kind]").first().getAttribute("data-kind");
      const actual=["₩5,999.993","₩6,000","₩6,000.007"][delta+1];
      check("before rounding "+delta, text.includes(actual+" "+sign+" "+(en?"Frozen limit ":"고정 경보선 ")+"₩6,000") && text.includes("10/30–11/01") && text.includes("2026-11-02") &&
        text.includes("2026-11-08") && text.includes("76541") && text.includes(en?"Change creative":"소재 교체") &&
        kind===(delta<0?"inside":"high") && (delta!==0||/같음|at limit/i.test(text)) &&
        !/₩6,000 [<>] (고정 경보선|Frozen limit) ₩6,000/.test(text),text);
      check("border width "+delta,await page.evaluate(()=>innerWidth===document.documentElement.scrollWidth));
      const now=await page.getByRole("heading",{name:"Original",exact:true}).locator("xpath=ancestor::section[1]").innerText();
      check("current vs saved "+delta,["11/06","11/07","11/08"].every(x=>now.includes(x))&&now.includes(en?"Last 3 days":"최근 3일 단가")&&text.includes("140"),now.slice(0,220));
    }
    for(const [count,status] of [[29,"low"],[30,"high"],[0,"zero"]]){
      await open("sample"+count);
      const text=await section.innerText();
      check("sample "+count,await section.locator("b[data-kind]").first().getAttribute("data-kind")===status &&
        text.includes("76541") && !/₩[\d,]+ [=<>] /.test(text),text);
    }
    await open("rename");
    const renamed=await section.innerText();
    check("renamed same ID",completed(renamed)&&["Original","Renamed","76541"].every(x=>renamed.includes(x)),renamed);
    for(const mode of ["new","partial","absent"]){
      await open(mode,mode==="absent"?56:0,mode==="absent"?69:62);
      const text=await section.innerText();
      check(mode+" identity",text.includes("76541")&&!completed(text)&&/대조 불가|Unmatched/.test(text)&&
        (mode==="partial"?text.includes("6/7"):text.includes("76542"))&&!/새로 잡힌 경보\s*없음|New alerts under current rule\s*None/i.test(text),text);
      if(mode==="new"){
        check("new ID on hold",/보류|on hold/i.test(text),text);
        await section.screenshot({path:folder+"/"+lang+"-new-id.png"});
      }
    }
    await open("other");
    check("other account blocked",!await section.count()&&/계정|account/i.test(await page.getByRole("alert").first().innerText()));
    await open("prefix",0,58);
    const incomplete=await section.innerText();
    check("four days left",incomplete.includes("2026-11-04")&&/4일|4 days/.test(incomplete),incomplete);
    await open("full");
    await lag.selectOption("2");
    const delayed=await section.innerText();
    check("two days left",delayed.includes("2026-11-06")&&/2일|2 days/.test(delayed)&&delayed.includes("2026-11-10"),delayed);
    await section.screenshot({path:folder+"/"+lang+"-lag.png"});
    await lag.selectOption("0");
    check("restored",completed(await section.innerText()),await section.innerText());
    await open("retry",56);
    check("short file preserves prior valid comparison",/새 CSV를 적용하지|New CSV not applied/.test(await report.getByRole("alert").innerText())&&completed(await section.innerText()),await section.innerText());
    await open("fixed",49);
    const warnings=await page.getByRole("alert").evaluateAll(items=>items.map(el=>[el.id,el.innerText.slice(0,150)]));
    check("retry clears alert",await report.getByRole("alert").count()===0&&completed(await section.innerText()),warnings);
    check("no overflow",await page.evaluate(()=>innerWidth===document.documentElement.scrollWidth));
    check("stored baseline intact",base===await saved()&&!base.includes("private-"));
  }catch(e){check("exception",false,e.message.slice(0,310));console.log(e.message.slice(0,180))}
  finally{await page.close()}
}
await browser.close();
writeFileSync(folder+"/return.json",JSON.stringify(results,null,2));
console.log(results.length,"checked",results.filter(x=>!x.pass).length,"failed");
if(results.some(x=>!x.pass))process.exitCode=1;
