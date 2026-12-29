import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { monitorFile } from "./playbook-monitor-fixture.mjs";

const origin="http://127.0.0.1:4284";
const folder="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(folder,{recursive:true});
const checks=[];
const browser=await chromium.launch();
for (const [en,width] of [[false,390],[true,320],[false,1440],[true,1440]]) {
  const lang=en?"en":"ko", pre=en?"/en":"";
  const page=await browser.newPage({viewport:{width,height:width===320?568:884},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block"});
  page.setDefaultTimeout(12000);
  await page.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const check=(test,pass,info)=>{
    checks.push({lang,width,test,pass:!!pass,info});
    if(!pass)console.log("FAIL",lang,width,test);
  };
  page.on("pageerror",e=>check("page error",false,e.message.slice(0,135)));
  const main=page.locator("main");
  const status=main.getByRole("status").first();
  const search=main.getByLabel(en?"Search analyses":"분석 검색",{exact:true});
  const shelf=main.getByRole("region",{name:en?"Spend alert":"지출 이상 감지",exact:true});
  const button=name=>main.getByRole("button",{name,exact:true});
  const reset=button(en?"Show all tools":"모든 분석 보기");
  const header=page.locator("header a[href='"+pre+"/start']").first();
  const monitor=main.getByRole("region",{name:en?"Spend check":"광고비 점검",exact:true});
  const enter=async el=>{await el.press("Enter");await settle()};
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth===innerWidth);
  async function tools() {
    await enter(header); await search.waitFor(); await settle();
  }
  async function results(text,expected,hasMonitor) {
    await search.fill(text); await settle();
    const result=await status.innerText();
    const actual=await main.locator("details").count()+await shelf.count();
    check(text||"all",parseInt(result)===expected&&actual===expected&&await shelf.isVisible()===hasMonitor&&await fits(),{result,actual});
  }
  try {
    await page.goto(origin+pre+"/blog",{waitUntil:"networkidle"});
    await tools();
    await results("",34,true);
    for(const name of (en?["Spend alert","Spend check","alert","CPRR"]:["지출 이상 감지","경보","알람","CPRR"])) await results(name,1,true);
    if(!await shelf.isVisible())continue;
    const scope=await shelf.innerText();
    check("scope and conditions",["Meta","14","20%","30"].every(x=>scope.includes(x))&&/결과당 비용|cost per result/i.test(scope),scope);
    await shelf.screenshot({path:folder+"/"+lang+"-"+width+"-search.png"});
    for(const name of (en?["Performance moved. Why?","Where the budget should go"]:["성과가 흔들렸다, 왜?","예산을 어디에 얼마나"])){
      await enter(button(name));
      check(name,parseInt(await status.innerText())===1&&await shelf.isVisible());
    }
    await enter(button(en?"Saved":"즐겨찾기"));
    check("saved filter excludes check",!await shelf.count()&&parseInt(await status.innerText())===0);
    await enter(reset);
    await results("CPA",1,false);
    const bookmark=main.getByRole("button",{name:en?/ bookmark$/:/ 즐겨찾기$/}).first();
    const id=await bookmark.getAttribute("aria-label");
    await enter(bookmark);
    await page.reload({waitUntil:"networkidle"});
    await enter(button(en?"Saved":"즐겨찾기"));
    check("favorite restored",await button(id).getAttribute("aria-pressed")==="true"&&parseInt(await status.innerText())===1);
    await enter(button(id));
    check("favorite removed",!await button(id).count()&&parseInt(await status.innerText())===0
      &&await button(en?"Saved":"즐겨찾기").evaluate(el=>el===document.activeElement));
    await page.keyboard.press("Tab");
    check("next goal reachable",await main.getByRole("group",{name:en?"Filter by goal":"분석 목적"})
      .evaluate(el=>el.contains(document.activeElement)),await page.evaluate(()=>document.activeElement.tagName));
    await enter(reset);
    check("reset after last favorite",await search.evaluate(input=>input===document.activeElement)
      &&await status.getAttribute("aria-atomic")==="true");
    await results("zz-missing",0,false);
    await enter(reset);
    check("empty search reset",(await search.inputValue())===""&&parseInt(await status.innerText())===34
      &&await search.evaluate(input=>input===document.activeElement));
    await results("cprr",1,true);
    await enter(button(en?"Spend alert example":"지출 이상 감지 예시"));
    await monitor.waitFor();await settle();
    check("example keyboard",await button(en?"See the next week":"7일 뒤 결과 보기").isVisible()&&await fits());
    await tools(); await results("CPRR",1,true);
    await enter(button(en?"Start with a Meta CSV":"메타 CSV로 시작"));
    await monitor.waitFor();await settle();
    check("keyboard focus in spend check",await monitor.evaluate(el=>el.contains(document.activeElement)),await page.evaluate(()=>document.activeElement.tagName));
    const picker=page.waitForEvent("filechooser");
    await button(en?"Check my CSV":"내 CSV로 점검").press("Enter");
    await (await picker).setFiles(monitorFile("base",0,55));
    const save=button(en?"Save review":"이번 기준과 결정 저장");
    await save.waitFor();
    check("report opened",(await main.innerText()).includes("Original")&&await fits());
    await tools();
    await results("CPRR",1,true);
    await enter(button(en?"Check open report":"열어둔 파일로 점검"));
    await save.waitFor();
    check("report kept",/Original/.test(await main.innerText())&&(await main.innerText()).includes("2026-11-01"));
    await enter(save);
    await page.goto(origin+pre+"/start",{waitUntil:"networkidle"});
    await results("CPRR",1,true);
    check("saved dates in result",(await shelf.innerText()).includes("2026-11-08")&&await fits());
    await enter(button(en?"Resume saved review":"저장한 점검 이어가기"));
    await monitor.waitFor();
    await page.getByLabel(en?"Watch CSV":"모니터 CSV").setInputFiles(monitorFile("full"));
    const follow=main.getByRole("heading",{name:en?"Seven days after the review":"지난 결정, 그 후 7일"});
    await follow.waitFor();
    check("return via search",(await main.innerText()).includes("₩10,000 → ₩5,000")&&await fits());
  } catch(e){check("exception",false,e.message.slice(0,340));console.log(lang,width,e.message.slice(0,180));}
  finally {await page.close();}
}
await browser.close();
writeFileSync(folder+"/shelf.json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
