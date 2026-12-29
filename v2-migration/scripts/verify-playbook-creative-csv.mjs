// Local-only browser regression. Fixtures are synthetic. No account or download API calls.
import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const host="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const header="date,creative_id,channel,impressions,clicks,installs,spend";
const daily=(id,n,imp,clicks,monthly=false)=>Array.from({length:n},(_,i)=>{
  const day=String(i+1).padStart(2,"0");
  return [monthly?"2026-"+day+"-01":"2026-12-"+day,id,"meta",imp,typeof clicks==="function"?clicks(i):clicks,1,10000].join(",");
});
const controls=daily("refB",8,1000,40);
const good=[...daily("demoA",8,1000,i=>80-10*i),...controls,...daily("demoC",2,600,20),...daily("demoD",3,333,3),...daily("demoE",3,334,4)];
const file=rows=>[header,...rows].join("\r\n");
const fixtures={
  channel:file(good).replace(",channel,",",").replaceAll(",meta,",","),
  blank:file([...daily("blankA",8,1000,i=>i<4?60:""),...controls]),
  over:file([...daily("badA",8,1000,i=>i?12:1400),...controls]),
  text:file([...daily("badA",8,1000,i=>i?12:"foo"),...controls]),
  duplicate:file([...daily("sameA",4,190,i=>30-7*i),...daily("sameB",4,223,4)].flatMap(r=>[r,r])),
  gaps:file([...daily("gapA",8,1000,i=>80-10*i,true),...daily("gapB",8,1000,42,true)]),
  short:file([...daily("sixA",6,500,i=>50-8*i),...daily("sixB",6,500,20)]),
  zero:file([...daily("blankA",8,1000,i=>i<4?60:0),...controls]),
  full:file([...daily("blankA",8,1000,60),...controls]),
  split:file([...daily("splitA",4,190,i=>30-7*i),...daily("splitB",4,223,4)].flatMap(r=>[r,r.replace(",meta,",",google,")])),
  good:file(good)
};
const browser=await chromium.launch(),checks=[],before=!!process.env.BASELINE;
for(const [locale,width] of [["ko",320],["en",1440],["ko",1440],["en",320]]){
 const en=locale==="en",url=host+(en?"/en":"")+"/content/freshness";
 const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
 p.setDefaultTimeout(4000);
 await p.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
 await p.addInitScript(()=>{window.qa=[];window.gtag=(...args)=>window.qa.push(args);});
 const check=(key,pass,value)=>{checks.push({locale,width,key,pass:!!pass,value});if(!pass)console.log("FAIL",key,String(value).slice(0,155));};
 p.on("pageerror",e=>check("page error",false,e.message));
 const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))));
 const upload=async text=>{
   const input=p.locator('#tab-creative input[type=file]').first();
   await p.waitForFunction(()=>document.querySelector('#tab-creative input[type=file]:enabled'));
   await input.setInputFiles({name:"synthetic-test.csv",mimeType:"text/csv",buffer:Buffer.from("\uFEFF"+text.replace(/^\uFEFF/,""))});
   await p.locator("#tab-creative .required-banner, #tab-creative .csv-upload-error").first().waitFor();
   await tick();
   const run=p.locator("#tab-creative button.csv-analysis-action").first();
   if(await run.isVisible()&&await run.isEnabled()){await run.press("Enter"); await tick();}
 };
 const card=p.locator("#tab-creative .result-action-card").first();
 const inspect=async()=>p.locator("#tab-creative").innerText();
 try{
   for(const [name,text] of Object.entries(fixtures)){
     if(process.env.CASES&&!process.env.CASES.split(",").includes(name))continue;
     await p.goto(url);await p.waitForFunction(()=>document.querySelector('#tab-creative input[type=file]:enabled'));
     await p.evaluate(()=>{window.qa=[];window.gtag=(...args)=>window.qa.push(args);});
     await upload(text);
     if(before){const result=(await inspect()).slice(0,1050);console.log(name,result.slice(0,175).replaceAll("\n"," "));checks.push({locale,width,key:name,value:result});continue;}
     const issues={channel:/channel/i,blank:/6.*clicks/,over:/clicks > impressions/,text:/clicks/,duplicate:/2.+3.+(중복|duplicate)/i,gaps:/8.+2026-01-01 → 2026-02-01/};
     const events=()=>p.evaluate(()=>window.qa.map(e=>e[1]));
     const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
     if(issues[name]){
       const s=await p.locator(name==="channel" ? "#tab-creative .required-banner" : "#tab-creative .csv-upload-error").first().innerText(),log=await events();
       const uploadText=await inspect();
       check(name+" gate",issues[name].test(s)&&!await card.count()&&!await p.locator("#tab-creative button.csv-analysis-action:enabled").count()&&!/기본 조건 충족|No data quality|Basic conditions met/.test(uploadText),s);
       check(name+" events",!log.some(x=>/analysis_completed|result_viewed|analysis_started/.test(x))&&(name==="channel"||log.filter(x=>x==="data_import_failed").length===1),log);
       check(name+" fits",await fits());
       if(name!=="blank")continue;
       await upload(fixtures.full);
       await card.waitFor();
       check("corrected",!await p.locator(".csv-upload-error").count()&&/경고 없음|no immediate alerts/i.test(await card.innerText()));
       continue;
     }
     await card.waitFor();
     const txt=await card.innerText(),head=await card.locator(".result-action-card__headline").innerText();
     check(name+" fits",await fits(),head);
     if(name==="short"||name==="split"){
       check(name+" denominators",head.includes("2/2")&&head.includes("0/2")&&/보류|on hold/i.test(head)&&!/경고 없음|no immediate|0개\/주|0\/wk/i.test(txt),txt.slice(0,300));
       if(name==="short"&&width===320)await card.locator(".result-action-card__headline").screenshot({path:dir+"/"+locale+"-six-day.png"});
       check(name+" no action",!await card.locator("#creative-review").count()&&!await p.locator(".creative-control-room__queue li").count());
       if(name==="short"){
         await card.getByRole("button",{name:/보고서 미리보기|preview my report|preview report|report preview/i}).first().press("Enter");
         const modal=p.getByRole("dialog").last();await modal.waitFor();const report=await modal.innerText();
         check("short report",report.includes("2/2")&&report.includes("0/2")&&!/경고 없음|no immediate|0개\/주|0\/wk/i.test(report),report.slice(0,350));
         await p.keyboard.press("Escape");await modal.waitFor({state:"hidden"});
       }
     }
     if(name==="zero")check(name,/즉시 교체 경고 1|1 immediate replacement/i.test(head)&&txt.includes("blankA"),head);
     if(name==="full")check(name,/경고 없음|no immediate alerts/i.test(head)&&head.includes("2/2"),head);
     if(name==="good"){
       check("distinct ranges",head.includes("3/5")&&head.includes("2/5")&&txt.includes("demoA"),head);
       const evidence=card.getByRole("button",{name:/권고 근거|evidence and/i}).first();
       await evidence.press("Enter");const row=p.locator("#creative-evidence-row");
       await row.waitFor();await tick();const proof=await row.innerText();
       check("candidate",["demoA","2026-12-01","2026-12-08"].every(t=>proof.includes(t)),proof.slice(0,210));
       await card.locator("#creative-review button.primary").press("Enter");
       const modal=p.getByRole("dialog").last();await modal.waitFor();
       const draft=await modal.locator("textarea,input").evaluateAll(els=>els.map(x=>x.value).join(" "));
       check("unsaved action",draft.includes("demoA"),draft.slice(0,130));
       await p.keyboard.press("Escape");await modal.waitFor({state:"hidden"});
     }
     if(["short","good","full"].includes(name)){
       const link=card.locator("a[data-project-return]").first();
       for(const method of ["back","button"]){
         await link.press("Enter");await p.waitForURL("**/weekly-review#wr-history");
         const weekly=p.locator("#wr-history");
         const back=weekly.getByRole("button",{name:/소재 분석으로 돌아가기|Return to creative results/i});
         await back.waitFor();await tick();
         const instructions=await weekly.innerText();
         const plan=/액션·검토일 정하기|Plan action & review/i.test(instructions);
         check(name+" step "+method,(name==="good"?plan:!plan)&&/소재 분석으로 돌아가기|Return to creative results/i.test(instructions)&&await fits(),instructions.slice(-250));
         if(method==="back")await p.goBack();else await back.press("Enter");
         await p.waitForURL(url);await link.waitFor();await tick();
         const active=await p.evaluate(()=>document.activeElement.outerHTML.slice(0,160));
         check(name+" restore "+method,await link.evaluate(el=>el===document.activeElement)&&await card.locator(".result-action-card__headline").innerText()===head,active);
         await p.keyboard.press("Tab");await tick();
         check(name+" next tab "+method,await p.locator("#creative-problem-tab-swaps:focus").count()===1,await p.evaluate(()=>document.activeElement.outerHTML.slice(0,140)));
       }
     }
     if(name==="good"){
       const edit=p.locator("#tab-creative .csv-collapsed-edit").first();
       if(await edit.isVisible())await edit.press("Enter");
       const uploadBox=p.locator('#tab-creative input[type=file], [role=dialog] input[type=file]').first();
       await uploadBox.setInputFiles({name:"rejected.csv",mimeType:"text/csv",buffer:Buffer.from(fixtures.blank)});
       const error=p.locator(".csv-upload-error").first();await error.waitFor();
       check("preserve prior",/기존 결과|Previous results/.test(await error.innerText())&&await card.locator(".result-action-card__headline").innerText()===head,await error.innerText());
       const analytics=await p.evaluate(()=>JSON.stringify(window.qa));
       check("private",!/synthetic-test|demoA|rejected.csv|blankA/.test(analytics));
     }
   }
   await p.goto(url);await p.waitForFunction(()=>document.querySelector('#tab-creative input[type=file]:enabled'));
   if(before)break;
   const guide=await p.locator(".csv-guide-line").first().innerText();
   check("seven fields",guide.includes("7")&&/채널|channel/i.test(guide),guide.slice(0,260));
   await p.locator(".csv-guide-btn").first().press("Enter");
   const example=p.locator(".csv-guide-example-table");await example.waitFor();
   const fromGuide=await example.evaluate(table=>[...table.rows].map(r=>[...r.cells].map(c=>c.textContent).join(",")).join("\n"));
   await p.keyboard.press("Escape");await tick();await upload(fromGuide);await card.waitFor();
   check("guide upload",fromGuide.split("\n")[0].split(",").length===7&&!await card.locator("a[data-project-return]").count(),(await card.innerText()).slice(0,160));
   await p.goto(url);await p.waitForFunction(()=>document.querySelector('#tab-creative input[type=file]:enabled'));
   const dl=p.waitForEvent("download");
   await p.locator(".tool-template-action button").first().press("Enter");
   const sample=readFileSync(await (await dl).path(),"utf8");
   await upload(sample);await card.waitFor();
   check("template",sample.includes("creative_id")&&sample.includes("channel")&&!(await card.locator('a[href$="/weekly-review#wr-history"]').count()),(await card.innerText()).slice(0,190));
 }catch(e){check("journey",false,e.message);console.log((await p.locator("body").innerText()).slice(0,400));}
 await p.close();
 if(before||process.env.FIRST_CASE)break;
}
await browser.close();
writeFileSync(dir+(before?"/creative-input-before.json":"/creative-input.json"),JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(r=>!r.pass).length,"failures");
if(checks.some(r=>!r.pass))process.exitCode=1;
