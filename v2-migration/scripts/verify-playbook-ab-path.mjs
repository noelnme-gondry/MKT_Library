// Synthetic uploads only. The second tool receives no A/B file.
import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const host="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=host+(en?"/en":""),url=base+"/tools/experiment-analysis";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(5000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,124));
  };
  p.on("pageerror",e=>check("browser error",false,e.message));
  const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))));
  const a=p.locator("#ab-primary-panel"),card=a.locator(".result-action-card"),line=a.locator(".report-context__line");
  const link=a.locator('a.ab-pill[href$="/tools/incrementality"]');
  const dialog=p.getByRole("dialog").last(),form=dialog.locator(".experiment-design-check");
  const inputs=form.locator("input[type=number]"),box=form.getByRole("checkbox");
  const fields=form.locator(".experiment-design-check__field");
  const close=async()=>{await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await tick();};
  const edit=async()=>{await a.locator(".report-context__edit").press("Enter");await form.waitFor();await tick();};
  const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const focused=el=>el.evaluate(x=>document.activeElement===x&&x.getBoundingClientRect().bottom>0&&x.getBoundingClientRect().top<innerHeight);
  const data=multi=>({name:"test-private.csv",mimeType:"text/csv",buffer:Buffer.from("arm_id,is_control,numerator,denominator\n"+(multi?"Control,1,100,1000\nTestA,0,300,1000\nTestB,0,3,1000":"Control,1,200,1000\nTestA,0,120,1000"))});
  const guide=p.locator("#incrementality-method-panel");
  const trip=async tag=>{
    await link.press("Enter");await p.waitForURL(base+"/tools/incrementality");
    await guide.locator(".csv-guide-example-btn").waitFor();await tick();
    const text=await p.locator("#tab-incr").innerText();
    check(tag+" isolated",!/test-private|TestA|TestB/.test(text)&&!await p.locator("#s-incr-result").count());
    if(tag==="two"){
      check("one measured introduction",(text.match(/A\/B/g)||[]).length===1&&!/가장 (신뢰|강)|true incremental|most reliable|strongest design|highest causal/i.test(text)&&/무작위|random/i.test(text)&&/중복|overlap/i.test(text)&&/동시|simultaneous|other changes/i.test(text)&&/필수 컬럼 4개|4 required columns/.test(text)&&await fits(),text.slice(0,620));
      await p.screenshot({path:dir+"/"+lang+"-"+width+"-incr-intro.png"});
    }
    await p.goBack();await p.waitForURL(url);await card.waitFor();await tick();
    check(tag+" back to link",await focused(link)&&await fits(),await p.evaluate(()=>document.activeElement.tagName));
  };
  const isBad=el=>el.evaluate(x=>x.getAttribute("aria-invalid")==="true"&&!!document.getElementById(x.getAttribute("aria-describedby"))?.textContent);
  try{
    await p.goto(url,{waitUntil:"networkidle"});
    await p.locator("#ab-primary-tab-readout").press("Enter");
    await a.locator("input[type=file]").first().setInputFiles(data(false));await card.waitFor();await edit();
    await box.check();await inputs.first().fill("50");
    for(const value of ["","-1","100","2.5"]){
      await inputs.last().fill(value);await tick();
      const note=await fields.last().innerText();
      check("margin "+(value||"empty"),value==="2.5"?/-10\.681.*-5\.319/.test(note)&&/확립되지|not established/i.test(note):value===""?/미실시|not tested|not run/i.test(note):await isBad(inputs.last())&&note.includes("100")&&!note.includes("90%"),note);
    }
    for(const value of ["","100","50"]){
      await inputs.first().fill(value);await tick();
      const msg=await fields.first().innerText(),context=await line.textContent();
      check("share "+(value||"empty"),value==="50"?msg.includes("p=1.000")&&context.includes("SRM"):!msg.includes("p=")&&context.includes("SRM")&&(value===""?/미실시|not run|not tested/i.test(msg):await isBad(inputs.first())&&msg.includes("100")),[msg,context]);
    }
    await close();await trip("two");await edit();
    check("two restored",await inputs.first().inputValue()==="50"&&await inputs.last().inputValue()==="2.5"&&await box.isChecked()&&(await form.innerText()).includes("p=1.000"),await form.innerText());
    await dialog.locator("input[type=file]").first().setInputFiles(data(true));await a.getByText("TestB",{exact:true}).first().waitFor({state:"attached"});await tick();
    if(!await dialog.count())await edit();
    const status=await form.innerText(),summary=await line.textContent();
    check("multi unsupported",!await form.locator("input:enabled").count()&&/SRM/.test(summary)&&!/설계 확인함|Design confirmed/.test(summary)&&/미실시|not run|not tested/i.test(status),[summary,status]);
    await close();await trip("multi");
    await card.locator('a[href$="/weekly-review#wr-history"]').first().press("Enter");
    const back=p.locator("#wr-history button").first();await back.waitFor();await tick();await back.press("Enter");
    await p.waitForURL(url);const table=a.locator("#s-readout-mass .table-wrap");await table.waitFor();await tick();
    check("return to Holm",await focused(table)&&/Holm/.test(await table.getAttribute("aria-label"))&&await fits(),await p.evaluate(()=>document.activeElement.outerHTML.slice(0,148)));
    if(width===320){
      await p.keyboard.press("ArrowRight");await p.waitForFunction(()=>document.querySelector("#s-readout-mass .table-wrap")?.scrollLeft>0,null,{timeout:850}).catch(()=>{});
      check("keyboard scroll",await table.evaluate(el=>el.scrollLeft>0)&&await fits());
    }
    await p.screenshot({path:dir+"/"+lang+"-"+width+"-holm.png"});
    await edit();await dialog.locator("input[type=file]").first().setInputFiles(data(false));await a.locator("#s-readout-mass").getByText("TestB",{exact:true}).waitFor({state:"detached"});await tick();
    if(!await dialog.count())await edit();
    check("fresh file",await inputs.first().inputValue()===""&&await inputs.last().inputValue()===""&&!await box.isChecked());
    await close();await link.press("Enter");
    await guide.locator(".csv-guide-btn").press("Enter");await dialog.waitFor();
    const detail=await dialog.innerText();
    check("four headers",["date","holdout_group","numerator","denominator"].every(x=>detail.includes(x)));await close();
    await guide.locator(".csv-guide-example-btn").press("Enter");await p.locator("#s-incr-result").waitFor();await tick();
    const result=await p.locator("#tab-incr").innerText();
    check("holdout demo",/3,415/.test(result)&&await fits(),result.slice(0,295));
  }catch(e){check("exception",false,e.message.slice(0,450));}
  await p.close();writeFileSync(dir+"/ab-path.json",JSON.stringify(checks,null,2));
  if(process.env.FIRST_CASE)break;
}
await browser.close();console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
