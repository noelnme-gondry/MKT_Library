import {chromium} from "@playwright/test";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";

const before=!!process.env.BASELINE, host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch();
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en", mobile=width===320;
  if(before && en===mobile) continue;
  const t=(ko,eng)=>en?eng:ko;
  const home=host+(en?"/en":"/"),article=host+(en?"/en":"")+"/blog/ad-performance-diagnosis";
  const context=await browser.newContext({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  await context.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  context.setDefaultTimeout(23000);
  const page=await context.newPage();
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,130));
  };
  page.on("pageerror",err=>check("runtime",false,err.message));
  const btn=(ko,eng)=>page.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const entry=page.locator('aside button[data-placement="guided-spend"]').first();
  const report=page.getByRole("region",{name:t("광고비 점검","Spend check")});
  const chosen=page.getByRole("button",{name:/91073/}).first();
  const decision=page.getByLabel(t("이번 결정","Decision")).first();
  const follow=btn("7일 뒤 결과 보기","See the next week");
  const prior=btn("기준 주로 돌아가기","Back to baseline week");
  const restart=btn("처음부터 다시 해보기","Restart");
  const link=page.getByRole("link",{name:t("읽던 글로","Back to article"),exact:true}).first();
  const heading=page.locator("#watch-follow");
  const section=page.locator('section[aria-labelledby="watch-follow"]');
  const tick=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
  const focus=el=>el.evaluate(n=>document.activeElement===n);
  const visible=el=>el.evaluate(n=>{
    const b=n.getBoundingClientRect();
    return b.top>=0&&b.bottom<=innerHeight&&n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
  });
  async function enter(){
    await entry.press("Enter");await page.waitForURL(home);await report.waitFor();await tick();
  }
  async function revisit(explicit){
    if(explicit)await link.press("Enter");else await page.goBack();
    await page.waitForURL(article);await entry.waitFor();await tick();
    check("article focus",await focus(entry)&&await visible(entry));
    await enter();
    await page.waitForTimeout(420);
  }
  async function result(tag){
    const found=await heading.isVisible();
    check(tag+" week",found&&(await report.innerText()).includes("2026-11-08"));
    check(tag+" focus",found&&await focus(heading)&&await visible(heading),await page.evaluate(()=>document.activeElement.tagName));
    if(!found)return;
    const details=await section.innerText();
    const row=section.getByText(/91073/).first().locator("xpath=../..");
    check(tag+" exact decision",details.includes("2026-11-02 — 2026-11-08")&&details.indexOf("91073")<details.indexOf("91071")&&
      [t("예산 조정","Adjust budget"),"10/30–11/01","₩6,000",t("계속 초과","Still high")].every(v=>details.includes(v)),details.slice(0,220));
    check(tag+" visible",await visible(row.locator("strong").first())&&await visible(row.locator("b[data-kind]")));
    await page.keyboard.press("Tab");await tick();
    check(tag+" Tab",await focus(btn("현재 3일 분석 보기","View current 3 days")));
  }
  try{
    await page.goto(article,{waitUntil:"networkidle"});await enter();
    await chosen.press("Enter");await decision.selectOption("budget");
    await btn("이 대상의 2주 지표 분해","Break down two weeks").press("Enter");
    await btn("다음 행동","Next check").press("Enter");
    await btn("광고비 점검","Spend check").press("Enter");
    check("drill keeps budget",await decision.inputValue()==="budget");
    await follow.press("Enter");await heading.waitFor();await tick();await result("first");
    await revisit(true);await result("resume");
    if(before)continue;
    await revisit(false);await result("again");
    const fresh=await context.newPage();
    await fresh.goto(article,{waitUntil:"networkidle"});
    await fresh.locator('aside button[data-placement="guided-spend"]').press("Enter");
    await fresh.waitForURL(home);
    await fresh.getByRole("button",{name:t("7일 뒤 결과 보기","See the next week")}).waitFor();
    check("fresh tab",!(await fresh.locator("#watch-follow").count()));
    await fresh.close();await page.bringToFront();
    await prior.press("Enter");await tick();
    check("prior week",(await report.innerText()).includes("2026-11-01")&&!await heading.count()&&await decision.inputValue()==="budget");
    check("prior focus",await focus(page.locator("#watch-current")));
    await follow.press("Enter");await tick();await result("replay");
    await restart.press("Enter");await chosen.press("Enter");await tick();
    check("restart",await decision.inputValue()==="watch"&&!await heading.count());
    await revisit(true);
    await chosen.press("Enter");
    check("restart stays reset",await decision.inputValue()==="watch"&&!await heading.count());
    await decision.selectOption("budget");await follow.press("Enter");await heading.waitFor();
    await revisit(true);await result("without drill");
    check("no practice storage",await page.evaluate(()=>![location.href,JSON.stringify(history.state),JSON.stringify(window.dataLayer),
      ...Object.values(localStorage),...Object.values(sessionStorage)].some(v=>v&&/91073|DEMO-6723|2026-11-08/.test(v))));
    await page.getByLabel(t("모니터 CSV","Watch CSV")).setInputFiles(monitorFile("normal",0,55));
    await page.getByRole("button",{name:/76541/}).first().waitFor();
    await revisit(true);
    check("other file",!await heading.count()&&!(await report.innerText()).includes("91073")&&(await report.innerText()).includes("76541"));
    await link.press("Enter");await page.waitForURL(article);
    await page.getByRole("button",{name:/Google Ads example|구글 검색광고 예시/}).first().press("Enter");
    await page.waitForURL(home);await link.press("Enter");await page.waitForURL(article);await enter();
    check("Google separate",!await heading.count()&&(await report.innerText()).includes("Google Ads"));
  }catch(err){check("journey",false,err.message.slice(0,260));console.log((await page.locator("body").innerText()).slice(0,195));}
  finally{await context.close();}
}
await browser.close();
writeFileSync(dir+"/watch-resume"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
