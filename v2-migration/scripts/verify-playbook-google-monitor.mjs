import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { monitorFile } from "./playbook-monitor-fixture.mjs";

const host="http://127.0.0.1:4284", before=!!process.env.BASELINE;
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(), checks=[];
const weekly=monitorFile("weekly",42,55);
const [header,...rows]=weekly.buffer.toString().split("\r\n");
weekly.buffer=Buffer.from([header,...[0,7].map(i=>{
  const cells=rows[i].split(",");
  cells[1]=rows[i+6].split(",")[0];
  return cells.join(",");
})].join("\r\n"));
const googleFile={name:"private-google-106.csv",mimeType:"text/csv",buffer:Buffer.from(
  ["Day,Campaign,Ad group,Ad ID,Headline 1,Currency code,Cost,Impressions,Clicks,Conversions",
    ...Array.from({length:14},(_,i)=>"2026-11-"+String(i+2).padStart(2,"0")+",Test,Group,771067,Review106,USD,20,1000,30,2")].join("\n"))};

for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  if(before && (width===320)===(lang==="en"))continue;
  const en=lang==="en",t=(a,b)=>en?b:a,base=host+(en?"/en":""),home=en?base:base+"/";
  const article=base+"/blog/ad-performance-diagnosis";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(25000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,180));
  };
  p.on("pageerror",err=>check("runtime",false,err.message.slice(0,120)));
  const btn=(ko,eng)=>p.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const entry=p.getByRole("button",{name:/구글 검색광고 예시|Google Ads example/}).first();
  const articleLink=p.getByRole("link",{name:t("읽던 글로","Back to article"),exact:true}).first();
  const desk=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const spend=btn("지출 이상 감지","Spend alert");
  const upload=p.getByLabel(t("모니터 CSV","Watch CSV"));
  const goBack=btn("구글 분석으로 돌아가기","Back to Google Ads");
  const trial=btn("8주 예시로 해보기","Try 8 weeks");
  const uploadButton=btn("내 메타 CSV로 점검","Check my Meta CSV");
  const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))));
  const focused=el=>el.evaluate(n=>document.activeElement===n);
  const visible=el=>el.evaluate(n=>{
    const b=n.getBoundingClientRect();
    return b.top>=0&&b.bottom<=innerHeight&&n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  });
  const googleIntact=async step=>{
    await p.getByRole("heading",{name:t("구글 광고 진단","Google Ads review")}).first().waitFor();
    const text=await p.locator("main").innerText();
    check(step,["870001","52.5","2026-11-02","2026-11-15"].every(s=>text.includes(s))&&!text.includes("91073"));
  };
  const returnToDesk=async (explicit,first=false)=>{
    if(explicit)await articleLink.press("Enter");
    else await p.goBack();
    await p.waitForURL(article);await entry.waitFor();await tick();
    // The second visit began on the spend button. Returning to Google inside
    // the tool doesn't change which article control was used for this visit.
    if(!first){
      check("returned to spend button",await focused(spend)&&await visible(spend),await p.evaluate(()=>document.activeElement.innerText?.slice(0,65)));
      await p.keyboard.press("Shift+Tab");
    }
    check(first?"returned to Google button":"previous Tab Google",await focused(entry));
    await p.keyboard.press("Tab");
    check("next Tab spend",await focused(spend));
    await spend.press("Enter");
    await p.waitForURL(home);await desk.waitFor();await tick();
  };
  try{
    await p.goto(article,{waitUntil:"networkidle"});
    await entry.press("Enter");await p.waitForURL(home);await googleIntact("source");
    await returnToDesk(before||width===320,true);
    const intro=await desk.innerText();
    check("source not duration",intro.includes("Google Ads")&&intro.includes(t("메타","Meta"))&&
      !intro.includes(t("같은 성과를 기준으로 일별 데이터가 최소","Use at least 14 days of daily data for one objective")),intro.slice(0,245));
    check("available choices",await uploadButton.isVisible()&&await trial.isVisible()&&await goBack.isVisible());
    if(before)continue;
    if((lang==="ko") === (width===320))await p.screenshot({path:dir+"/monitor-source-"+lang+".png",animations:"disabled"});
    check("choices fit",await visible(uploadButton)&&await visible(trial)&&await visible(goBack)&&
      await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
    check("no false verdict",!await btn("이번 기준과 결정 저장","Save review").count()&&
      !await btn("7일 뒤 결과 보기","See the next week").count()&&!intro.includes("91073"));
    check("focus inside",await focused(desk));
    await p.keyboard.press("Tab");
    check("first Tab opens Meta",await focused(uploadButton));
    const chooser=p.waitForEvent("filechooser");
    await uploadButton.press("Enter");await (await chooser).setFiles([]);
    check("cancel intact",await goBack.isVisible());
    for(const [name,source,word] of [
      ["google upload",googleFile,"Google Ads"],
      ["short",monitorFile("short",49,55),"2026-10-19"],
      ["weekly",weekly,t("주별 합계","Weekly totals")],
      ["empty",{...weekly,buffer:Buffer.alloc(0)},t("파일이 비어","empty")],
    ]) {
      await upload.setInputFiles(source);
      const error=desk.locator('[role="alert"]').filter({hasText:word}).first();
      await error.waitFor();check(name,await goBack.isVisible()&&await trial.isVisible(),await error.innerText());
    }
    check("no false events",await p.evaluate(()=>!(window.dataLayer||[]).some(e=>["monitor_reviewed","monitor_file_read"].includes(e[1]))));
    await goBack.press("Enter");await googleIntact("after invalid imports");
    await returnToDesk(false);
    await trial.press("Enter");
    await btn("7일 뒤 결과 보기","See the next week").waitFor();
    check("separate sample",(await desk.innerText()).includes("91073")&&await goBack.isVisible());
    await goBack.press("Enter");await googleIntact("after 8 weeks");
    await returnToDesk(true);
    await upload.setInputFiles(monitorFile("normal",0,55));
    await desk.getByRole("button",{name:/76541/}).first().waitFor();
    check("real Meta",await goBack.isVisible()&&!(await desk.innerText()).includes("870001"));
    await goBack.press("Enter");await googleIntact("after a valid Meta check");
    await p.goto(article,{waitUntil:"networkidle"});
    await p.locator('aside input[type="file"]').first().setInputFiles(googleFile);
    await p.waitForURL(home);
    const main=p.locator("main");
    check("user Google input",(await main.innerText()).includes("771067"));
    await articleLink.press("Enter");
    await p.waitForURL(article);
    await spend.press("Enter");
    await desk.waitFor();
    check("Google CSV held",(await desk.innerText()).includes("Google Ads")&&await goBack.isVisible());
    await upload.setInputFiles(monitorFile("normal",0,55));
    await desk.getByRole("button",{name:/76541/}).first().waitFor();
    await goBack.press("Enter");
    await p.getByRole("heading",{name:t("구글 광고 진단","Google Ads review")}).first().waitFor();
    check("restore actual Google input",(await main.innerText()).includes("771067")&&!(await main.innerText()).includes("76541"));
    check("privacy",await p.evaluate(()=>![location.href,JSON.stringify(history.state),JSON.stringify(window.dataLayer),
      ...Object.values(localStorage),...Object.values(sessionStorage)].some(s=>s&&/private-google-106|private-normal|76541|91887|771067|Review106/.test(s))));
    await p.goto(base+"/start",{waitUntil:"networkidle"});
    await p.getByLabel(t("분석 검색","Search analyses")).fill("CPRR");
    await btn("메타 CSV로 시작","Start with a Meta CSV").press("Enter");
    await desk.waitFor();
    const blank=await desk.innerText();
    check("no input",!blank.includes("Google Ads")&&!await desk.locator('[role="alert"]').count()&&blank.includes(t("메타","Meta")),blank.slice(0,135));
    await p.goto(article,{waitUntil:"networkidle"});
    await btn("지출 이상 감지 예시","Spend alert example").press("Enter");
    await btn("7일 뒤 결과 보기","See the next week").waitFor();
    check("direct trial",(await desk.innerText()).includes("91073")&&!await goBack.isVisible());
  }catch(err){check("journey",false,err.message.slice(0,210));console.log((await p.locator("body").innerText()).slice(0,355));}
  finally{await p.close();}
}
await browser.close();
writeFileSync(dir+"/google-monitor"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
