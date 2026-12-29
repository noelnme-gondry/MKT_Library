// Run against an isolated local preview with synthetic files and an in-page analytics spy.
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[], browser=await chromium.launch();
const head="date,holdout_group,numerator,denominator,spend,revenue_d7";
const a="2026-12-10,exposed,200,1000,100000,500000";
const b="2026-12-10,holdout,100,1000,0,0";
const c=a.replace("12-10","12-11"),d=b.replace("12-10","12-11");
const valid=[head,a,b,c,d];
const six=[head,"2026-12-09,exposed,100,1000,0,0","2026-12-09,holdout,100,1000,0,0", ...valid.slice(1).map(s=>s.replace("500000","200000"))];
const roles=(exposed,holdout)=>six.map(s=>s.replace(",exposed,",","+exposed+",").replace(",holdout,",","+holdout+","));
for(const [en,width] of [[false,320],[true,320],[false,390],[true,390],[false,1440],[true,1440]]){
  const lang=en?"en":"ko",base=root+(en?"/en":""),url=base+"/tools/incrementality";
  const page=await browser.newPage({viewport:{width,height:width===320?568:890},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
  page.setDefaultTimeout(5200);
  await page.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const check=(test,pass,actual)=>{
    checks.push({lang,width,test,pass:Boolean(pass),actual});
    if(!pass)console.log("FAIL",lang,width,test,JSON.stringify(actual)?.slice(0,165));
  };
  page.on("pageerror",e=>check("browser exception",false,e.message.slice(0,150)));
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const snap=async(el,name)=>{
    if(width!==320)return;
    await el.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));
    await settle();await page.screenshot({path:dir+"/"+lang+"-holdout-"+name+".png",animations:"disabled"});
  };
  const start=async()=>{
    await page.goto(url,{waitUntil:"networkidle"});
    await page.locator("#tab-incr[data-hydrated=true]").waitFor();
    await page.evaluate(()=>{window.testLog=[];window.gtag=(...args)=>window.testLog.push(args);});
  };
  const file=page.locator("#tab-incr input[type=file]").first();
  const result=page.locator("#s-incr-result");
  const stats=result.locator(".result-action-card__stats");
  const settings=page.locator("#tab-incr .report-context__edit");
  const dialog=page.getByRole("dialog").last();
  const notify=page.locator("[data-incr-feedback]:focus");
  const select=async(first,last)=>{
    const from=page.getByLabel(en?"Holdout start date":"홀드아웃 시작일").first();
    const to=page.getByLabel(en?"Holdout end date":"홀드아웃 종료일").first();
    await from.focus();await from.selectOption(first);
    await to.focus();await to.selectOption(last);
    await page.keyboard.press("Tab");await settle();
  };
  const send=async(name,rows,chooser)=>{
    const csv={name:"qa-sensitive-"+name+".csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+rows.join("\r\n"))};
    if(chooser)await chooser.setFiles(csv);else await file.setInputFiles(csv);
    await notify.filter({hasText:csv.name}).first().waitFor();await settle();
    return notify.innerText();
  };
  const events=()=>page.evaluate(()=>window.testLog.filter(e=>e[0]==="event"&&e[1].startsWith("data_import_")).map(a=>a.slice(1)));
  const pick=async button=>{
    await button.waitFor();
    const response=page.waitForEvent("filechooser");
    await button.press("Enter");
    return response;
  };
  const close=async()=>{
    await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();
  };
  const noOutput=async()=>!await result.locator(".result-action-card, .decision-review-launch, #incr-suppression-chart, .figure-png-button").count();
  try{
    await start();
    const bad=[
      ["missing",["holdout_group,numerator,denominator","exposed,200,1000","holdout,100,1000"],/필수 열 누락|Missing required columns/],
      ["fraction",[head,a.replace(",200,",",200.9,"),b],/numerator/],
      ["people",[head,a,b.replace(",1000,",",1000.5,")],/denominator/],
      ["blank",[head,a.replace(",200,",",,"),b],/numerator/],
      ["date",[head,a.replace("12-10","02-30"),b],/date —/],
      ["unknown",[head,a,b.replace("holdout","private_group")],/holdout_group/],
      ["non-exposure",roles("미노출","대조군"),/holdout_group.*미노출/],
      ["unexposed",roles("unexposed","control"),/holdout_group.*unexposed/],
      ["none",roles("none","holdout"),/holdout_group.*none/],
      ["combined",roles("exposed/control","holdout"),/holdout_group.*exposed\/control/],
      ["blank-role",roles(" ","0"),/holdout_group.*(빈칸|blank)/],
      ["duplicate",[...six,six[3]],/2026-12-10.*exposed.*(?:3행|row 3).*?(?:집계|aggregate)/i],
      ["duplicate-period",[...six,...six.slice(3)],/2026-12-10.*exposed.*(?:3행|row 3)/i],
      ["alias",[...six,six[4].replace("2026-12-10,holdout","2026/12/10, CONTROL ")],/2026-12-10.*holdout.*(?:4행|row 4)/i],
      ["extra",[head,a+",PRIVATE",b],/열 개수|column count/],
      ["empty",[head],/헤더|header/],
      ["disjoint",[head,a,d],/겹치는 날짜가 없|No dates overlap/]
    ];
    for (const [tag,rows,reason] of bad){
      const message=await send(tag,rows);
      const coords=["missing","empty","disjoint"].includes(tag)||(/duplicate|alias/.test(tag)?/데이터 7행|Data row 7/:/데이터 [12]행|Data row [12]/).test(message);
      check("first "+tag,coords&&reason.test(message)&&await notify.getAttribute("role")==="alert"&&await noOutput()&&await fits(),message);
      if(tag==="disjoint")await snap(notify,"none");
      if(tag==="alias")await snap(notify,"duplicate");
    }
    const rejected=await page.evaluate(()=>window.testLog.filter(e=>e[0]==="event").map(e=>e[1]));
    check("rejected before any analysis",rejected.filter(name=>name==="data_import_failed").length===bad.length&&
      !rejected.some(name=>/^(data_import_success|analysis_completed|analysis_result_viewed|real_result_viewed)$/.test(name)),rejected);
    const success=await send("good",valid);
    check("corrected",await notify.getAttribute("role")==="status"&&await fits(),success);
    await select("2026-12-10","2026-12-11");
    const snapshot=await stats.innerText();
    check("paired rates",snapshot.includes("200")&&snapshot.includes("2.50×")&&/7\.8%p ~ 12\.2%p/.test(snapshot)&&await fits(),snapshot);
    const preview=result.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first();
    await preview.press("Enter");
    const summary=await dialog.innerText();
    check("report matches",summary.includes("2.50×")&&summary.includes("7.8%p ~ 12.2%p"),summary.slice(0,620));
    await close();
    await settings.press("Enter");
    const replace=dialog.getByRole("button",{name:/CSV 변경|Change CSV/}).first();
    const cancel=await pick(replace);
    await cancel.setFiles([]);await settle();
    const dates=()=>dialog.locator("select.map-select").evaluateAll(els=>els.map(el=>el.value).join(","));
    const original=async()=>await dates()==="2026-12-10,2026-12-11"&&(await stats.innerText())===snapshot&&(await page.locator("#tab-incr .report-context__line").textContent()).includes("good.csv");
    check("cancel preserves file, dates, focus",await original()&&await replace.evaluate(el=>document.activeElement===el),await dates());
    for(const [tag,rows,reason] of [...bad,["partial",[head,a,c,d],/2026-12-10 \(holdout\)/]]){
      const msg=await send("swap-"+tag,rows,await pick(replace));
      check("swap "+tag,reason.test(msg)&&/기존 파일|Previous file/.test(msg)&&await original()&&
        await dialog.locator("[data-incr-feedback]:focus").count()===1&&await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),msg);
      if(tag==="extra")await snap(notify,"replace");
    }
    await send("fixed",valid.map(s=>s.replace(",200,",",180,")),await pick(replace));
    await dialog.waitFor({state:"hidden"});
    await select("2026-12-10","2026-12-11");
    check("replacement applied", (await stats.innerText()).includes("160")&&!await page.locator("[data-incr-feedback][role=alert]").count(),await stats.innerText());
    const log=await events();
    const tags=log.map(row=>row[0]);
    check("analytics only aggregate success and failure",tags.filter(x=>x==="data_import_failed").length===bad.length*2+1&&
      tags.filter(x=>x==="data_import_success").length===2&&!/qa-sensitive|private_group|2026-12-|PRIVATE|500000|unexposed|미노출/.test(JSON.stringify(log)),log);
    for(const [tag,rows] of [["numeric",roles("1","0")],["korean",roles("노출군","대조군")],["original",six]]){
      await start();await send(tag,rows);await select("2026-12-10","2026-12-11");
      const observed=await stats.innerText();
      check(tag+" corrected six rows",observed.includes("200")&&observed.includes("1.00×")&&observed.includes("7.8%p ~ 12.2%p")&&await fits(),observed);
    }
    await page.locator("#tab-incr .declared-conditions__open").press("Enter");
    for(const [i,v] of ["person","randomized","planned","none","unique"].entries())await dialog.locator("select").nth(i).selectOption(v);
    await close();
    const plan=result.getByRole("button",{name:/액션·검토일 정하기|Plan action & review/}).first();
    await plan.waitFor();
    await preview.press("Enter");
    const sixReport=await dialog.innerText();
    check("corrected six-row preview",sixReport.includes("1.00×")&&sixReport.includes("7.8%p ~ 12.2%p")&&sixReport.includes("200"),sixReport.slice(0,620));
    await close();
    await plan.press("Enter");
    const baseline=await dialog.getByLabel(/현재 기준값 \(선택\)|Current baseline \(optional\)/).inputValue();
    check("draft only for corrected import",baseline==="1.00×",baseline);
    await close();
    const privateLog=await page.evaluate(()=>JSON.stringify(window.testLog));
    check("no file details in local event log",!/qa-sensitive|holdout_group|2026-12-10|200000/.test(privateLog));
    await start();
    await send("partial",[head,a,c,d]);
    await select("2026-12-10","2026-12-11");
    const msg=await result.locator("[role=alert]").first().innerText();
    check("no silent intersection",msg.includes("2026-12-10 (holdout)")&&await noOutput()&&await fits(),msg);
    await select("2026-12-11","2026-12-11");
    const pre=await result.locator(".result-action-card__headline").innerText();
    check("prior incomplete",/사전 균형|Pre-period/.test(pre)&&!await result.locator(".decision-review-launch").count(),pre);
    await preview.press("Enter");
    const review=await dialog.innerText();
    check("prior warning in report",review.includes("2026-12-10 (holdout)")&&/사전 균형|Pre-period/.test(review),review.slice(0,665));
    await close();
    await start();await send("one",[head,a,b]);await select("2026-12-10","2026-12-10");
    check("single day", (await stats.innerText()).includes("100")&&!await result.locator("#incr-suppression-chart").count(),await stats.innerText());
    await page.goto(base+"/blog/incrementality-measurement",{waitUntil:"networkidle"});
    await page.locator('#blog-practice button[type="submit"]').press("Enter");
    await page.waitForURL(/\/tools\/incrementality/);
    await stats.waitFor();
    const initial=await stats.innerText();
    await page.locator("#incrementality-tab-suppression").press("ArrowRight");
    await page.locator("#incrementality-tab-on").press("Home");await settle();
    check("article example and keyboard return",initial.includes("3,415")&&initial===await stats.innerText()&&
      (await page.locator("#tab-incr .report-context__line").innerText()).includes("90")&&await fits(),initial);
  }catch(e){
    check("exception",false,e.message.slice(0,380));
    console.log((await page.locator("body").innerText()).slice(-790));
  }finally{await page.close();}
  writeFileSync(dir+"/holdout.json",JSON.stringify(checks,null,2));
  if(process.env.INCR_FIRST==="1")break;
}
await browser.close();
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
