import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { monitorFile } from "./playbook-monitor-fixture.mjs";

const origin = "http://127.0.0.1:4284";
const folder = "build/v2-qa/" + readFileSync(".next/BUILD_ID", "utf8").trim();
mkdirSync(folder, { recursive: true });
const checks = [];
const browser = await chromium.launch();
for (const [en, width] of [[false,390], [true,320], [false,1440], [true,1440]]) {
  const lang = en ? "en" : "ko";
  const page = await browser.newPage({viewport:{width, height:width === 320 ? 568 : 880},
    hasTouch:width<600, isMobile:width<600, serviceWorkers:"block"});
  page.setDefaultTimeout(13000);
  await page.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  const check = (test,pass,actual) => {
    checks.push({lang,width,test,pass:!!pass,actual});
    if (!pass) console.log("FAIL",lang,width,test);
  };
  page.on("pageerror",e=>check("page error",false,e.message.slice(0,120)));
  const main=page.locator("main");
  const button=name=>main.getByRole("button",{name,exact:true});
  const warning=main.getByRole("alert");
  const see=main.getByRole("heading",{name:en?"Seven days after the review":"지난 결정, 그 후 7일"}).locator("xpath=ancestor::section[1]");
  const decision=main.getByLabel(en?"Decision":"이번 결정").first();
  const threshold=main.getByLabel(en?"Alert above":"기준보다");
  const save=button(en?"Save review":"이번 기준과 결정 저장");
  const remove=button(en?"Delete baseline":"저장 기준 삭제");
  const snapshot=()=>page.evaluate(()=>localStorage.getItem("gop:spend-monitor:1"));
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))));
  const sample=button(en?"Spend alert example":"지출 이상 감지 예시");
  const metrics=() => page.evaluate(()=> (window.dataLayer||[]).filter(e=>/^monitor_file_(read|failed)$/.test(e[1])).map(e=>e[1]));
  async function open(mode,first=0,last=62) {
    const size=(await metrics()).length;
    const f=monitorFile(mode,first,last);
    if(mode==="empty") f.buffer=Buffer.from("");
    await page.getByLabel(en?"Watch CSV":"모니터 CSV").setInputFiles(f);
    if(mode==="seven")await warning.filter({hasText:/2026-10-26/}).waitFor();
    else if(mode==="empty")await warning.filter({hasText:/구분자|헤더|CSV delimiters|column headers|비어|empty/i}).waitFor();
    else await page.waitForFunction(n=>window.dataLayer.filter(e=>/^monitor_file_(read|failed)$/.test(e[1])).length>n,size);
    await settle();
  }
  async function confirm(action,accept) {
    page.once("dialog",d=>accept ? d.accept() : d.dismiss());
    await action.press("Enter");
    await settle();
  }
  const kept=/새 CSV를 적용하지.*기존 파일|New CSV not applied.*previous file/i;
  const review=async()=>await see.count() ? await see.innerText() : "";
  const complete=s=>s.includes("₩10,000 → ₩5,000")&&s.includes("₩6,000")&&s.includes(en?"Change creative":"소재 교체");
  const altered=async()=>await threshold.count()&&await threshold.inputValue()==="30"&&await decision.inputValue()==="budget";
  const small=width<600;
  try {
    await page.goto(origin+(en?"/en":"/"),{waitUntil:"networkidle"});
    await sample.press("Enter");
    await open("mixed");
    check("first entry gives reason without fabricated result",/기여 설정|attribution/.test(await warning.innerText())&&!await threshold.count());
    await open("base",0,55);
    await decision.selectOption("creative");
    await open("accounts");
    check("unsaved decision survives",(await decision.count())&&await decision.inputValue()==="creative"&&!await snapshot()&&kept.test(await warning.innerText()));
    if (!await decision.count()) {await open("base",0,55); await decision.selectOption("creative");}
    await save.press("Enter");
    await remove.waitFor();
    const base=await snapshot();
    check("save clears rejected upload",base.includes("creative")&&!await warning.count());
    await page.reload({waitUntil:"networkidle"});
    await main.getByRole("button",{name:en?/saved ·/:/기준 저장됨/}).press("Enter");
    await open("full");
    check("saved baseline applied",complete(await review()));
    const modes=[
      ["mixed",/기여 설정|attribution/],["accounts",/서로 다른 계정|Multiple accounts/],
      ["invalid",/53행|row 53/],["empty",/구분자|헤더|CSV delimiters|column headers|비어|empty/i],["seven",/2026-10-26/],
    ];
    await threshold.selectOption("30");
    await decision.selectOption("budget");
    for (const [mode,reason] of modes) {
      await open(mode,mode==="seven"?56:0);
      const text=(await warning.allInnerTexts()).join(" ");
      const follow=await review();
      check(mode+" retains comparison, settings, decision",reason.test(text)&&!text.includes("csv_empty_file")&&kept.test(text)&&complete(follow)
        &&await altered()&&await snapshot()===base&&(await metrics()).at(-1)==="monitor_file_failed",
        {text,follow:follow.slice(0,350)});
      if (mode==="invalid" && small) {
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:folder+"/"+lang+"-rejected.png"});
      }
      if (!await threshold.count()) {
        await open("full"); await threshold.selectOption("30"); await decision.selectOption("budget");
      }
    }
    await confirm(remove,false);
    check("cancel delete",kept.test(await warning.innerText())&&await snapshot()===base&&complete(await review()));
    await confirm(remove,true);
    const text=await main.innerText();
    check("delete clears stale notice and retains open report",!await warning.count()&&!await snapshot()&&!await see.count()&&!kept.test(text)
      &&/저장 기준을 삭제했어요.*열어 둔 파일|Baseline deleted.*open file/.test(text)&&await altered(),text.slice(-350));
    await page.reload({waitUntil:"networkidle"});
    check("deleted baseline absent on return",!await snapshot()&&await sample.isVisible());
    await sample.press("Enter");
    await open("base",0,55);
    await decision.selectOption("creative");
    await save.press("Enter");
    await remove.waitFor();
    check("demo to real CSV and re-save",await snapshot()===base);
    await open("full");
    await open("seven",56);
    await confirm(save,false);
    check("cancel replace",kept.test(await warning.innerText())&&await snapshot()===base);
    await confirm(save,true);
    const newer=await snapshot();
    check("replace clears warning",!await warning.count()&&!await see.count()&&JSON.parse(newer).date==="2026-11-08");
    await page.reload({waitUntil:"networkidle"});
    await main.getByRole("button",{name:en?/saved ·/:/기준 저장됨/}).press("Enter");
    check("new baseline on return",await snapshot()===newer&&(await main.innerText()).includes("2026-11-15"));
    await open("other",0,69);
    check("valid different account blocked",!await see.count()&&/계정|account/i.test(await warning.innerText())&&!kept.test(await warning.innerText()));
    await open("restored",0,69);
    check("retry recovers",!await warning.count()&&await see.count()===1);
    check("no data in events, no raw storage",await page.evaluate(()=>!/private-|76541|91887|Original|1d_click/.test(JSON.stringify(window.dataLayer))
      && !/private-|records|actions:offsite_conversion.fb_pixel_purchase,|120000,12000/.test(JSON.stringify(localStorage))));
    check("fits width",await page.evaluate(()=>innerWidth===document.documentElement.scrollWidth));
    await open("seven",56);
    const other=button(en?"Switch to the new file for other analyses":"새 파일로 전환해 가능한 분석 보기");
    if (await other.count()){
      await other.press("Enter"); await settle();
      const switched=await main.innerText();
      check("explicit switch only",!await see.count()&&!await threshold.count()&&await snapshot()===newer
        &&switched.includes("private-seven.csv")&&switched.includes("2026-11-02"),switched.slice(0,180));
    } else check("explicit alternate analysis",false);
  } catch(e) {check("exception",false,e.message.slice(0,280));console.log(lang,width,e.message.slice(0,155));}
  finally {await page.close();}
}
await browser.close();
writeFileSync(folder+"/replacement.json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
