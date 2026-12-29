import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const checks=[],browser=await chromium.launch();
const report=numeric=>["date,group,conversions",...Array.from({length:24},(_,i)=>["treatment","control"].map((name,k)=>
  ["2026-12-"+String(i+1).padStart(2,"0"),numeric?String(1-k):name,100+i%3+(i>=12?(k?-20:20):0)].join(","))).flat()];
for(const [en,width] of [[false,320],[true,320],[false,1440],[true,1440]])for(const method of ["on","off"]){
  const lang=en?"en":"ko",url=root+(en?"/en":"")+"/tools/incrementality";
  const page=await browser.newPage({viewport:{width,height:width===320?568:890},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
  page.setDefaultTimeout(4600);
  await page.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const check=(test,pass,actual)=>{
    checks.push({lang,width,method,test,pass:Boolean(pass),actual});
    if(!pass)console.log("FAIL",lang,width,method,test,JSON.stringify(actual)?.slice(0,143));
  };
  page.on("pageerror",e=>check("browser exception",false,e.message.slice(0,144)));
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const tab=page.locator("#incrementality-tab-"+method);
  const panel=page.locator("#incrementality-method-panel");
  const result=panel.locator(".result-action-card");
  const metrics=result.locator(".result-action-card__stats");
  const inputs=page.locator(".incr-prepost-setup select:visible");
  const settings=panel.locator(".report-context__edit");
  const dialog=page.getByRole("dialog").last();
  const choose=async(index,value)=>{
    await inputs.nth(index).focus();
    await inputs.nth(index).selectOption(value);
  };
  const send=async(name,rows,replace=false)=>{
    const data={name:"synthetic-"+name+".csv",mimeType:"text/csv",buffer:Buffer.from("\ufeff"+rows.join("\r\n"))};
    if(!replace)await panel.locator('input[type=file]').first().setInputFiles(data);
    else{
      const pending=page.waitForEvent("filechooser");
      await dialog.getByRole("button",{name:/CSV 변경|Change CSV/}).press("Enter");
      await (await pending).setFiles(data);
    }
    const notice=page.locator("[data-incr-feedback]:focus").filter({hasText:data.name});
    await notice.first().waitFor();await settle();
    return notice.innerText();
  };
  const events=()=>page.evaluate(()=>window.calls.splice(0).filter(a=>a[0]==="event"&&/data_import_(failed|success)/.test(a[1])).map(a=>a.slice(1)));
  try{
    await page.goto(url,{waitUntil:"networkidle"});
    await page.evaluate(()=>{window.calls=[];window.gtag=(...args)=>window.calls.push(args);});
    await tab.press("Enter");await settle();
    const bad=[
      ["headers",["other,wrong","foo,bar","baz,qux"],/date/],
      ["date",report(false).map((row,i)=>i===3?row.replace("2026-12-02","2026-02-30"):row),/데이터 3행|Data row 3/],
      ["metric",["date,group,conversions","2026-12-01,1,foo","2026-12-01,0,bar"],/conversions/],
      ["badnumber",report(false).map((row,i)=>i===4?row.replace(/,\d+$/,",bad"):row),/데이터 4행|Data row 4/],
      ["extra",["date,group,conversions","2026-12-01,1,101,extra","2026-12-01,0,101"],/열 개수|column count/],
    ];
    const oneEvent=(log,ok)=>log.length===1&&log[0][0]===(ok?"data_import_success":"data_import_failed")&&!/synthetic-|2026-|foo|bar|baz|qux/.test(JSON.stringify(log));
    const msg=await send("invalid",bad[0][1]);
    check("first invalid",msg.includes("date")&&oneEvent(await events(),false)&&!await result.count(),msg);
    await send("words",report(false));
    await choose(1,"2026-12-13");await tab.focus();await settle();
    const text=await metrics.innerText();
    const headline=await result.locator(".result-action-card__headline").innerText();
    const expected=["+20.0","-20.0","+40.0","DiD"];
    check("observed vs adjusted",expected.every(k=>headline.includes(k))&&[...expected,"101.0 → 121.0","101.0 → 81.0","+480.0"].every(k=>text.includes(k))&&
        oneEvent(await events(),true)&&await fits(),{headline,text});
    const preview=result.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first();
    await preview.press("Enter");
    const brief=await dialog.innerText();
    check("report",expected.every(k=>brief.includes(k))&&/탐색용|exploratory/.test(brief),brief.slice(0,646));
    await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();
    check("focus restored",await preview.evaluate(el=>el===document.activeElement));
    await settings.press("Enter");
    for (const [tag,rows,reason] of bad){
      const error=await send(tag,rows,true);
      const log=await events();
      check("preserve "+tag,reason.test(error)&&oneEvent(log,false)&&await inputs.nth(1).inputValue()==="2026-12-13"&&
        (await panel.locator(".report-context__line").textContent()).includes("words.csv")&&text===await metrics.innerText(),{error,log});
    }
    await send("numbers",report(true),true);
    const defaults=await inputs.evaluateAll(els=>els.map(el=>el.value));
    check("no role guessing",JSON.stringify(defaults)===JSON.stringify(["conversions","","group","",""])&&oneEvent(await events(),true),defaults);
    await choose(1,"2026-12-13");
    await choose(3,"0");
    check("control alone",!await result.count()&&!await panel.locator("#incr-prepost-chart").count()&&await inputs.nth(4).inputValue()==="");
    await choose(4,"1");await tab.focus();await settle();
    check("numbers match names",text===await metrics.innerText()&&headline===await result.locator(".result-action-card__headline").innerText()&&await fits(),await metrics.innerText());
    if(width===320&&method==="on"){
      await metrics.evaluate(node=>node.scrollIntoView({block:"center",behavior:"instant"}));await settle();
      await page.screenshot({path:dir+"/"+lang+"-did.png",animations:"disabled"});
    }
    await settings.press("Enter");await choose(3,"1");await choose(4,"0");
    await page.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();
    const reversed=await metrics.innerText();
    check("swapped IDs invert DiD",reversed.includes("-40.0")&&reversed.includes("-480.0")&&await fits(),reversed);
  }catch(e){
    check("exception",false,e.message.slice(0,350));
    console.log((await page.locator("body").innerText()).slice(-560));
  }finally{await page.close();}
  writeFileSync(dir+"/prepost.json",JSON.stringify(checks,null,2));
}
await browser.close();
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
