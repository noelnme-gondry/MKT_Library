import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const b=await chromium.launch(),checks=[];
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",base=root+(en?"/en":""),url=base+"/tools/experiment-analysis";
  const p=await b.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(4300);
  await p.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,136));
  };
  p.on("pageerror",e=>check("browser error",false,e.message));
  const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))));
  const panel=p.locator("#ab-primary-panel"),card=panel.locator(".result-action-card");
  const link=card.locator('a[href$="/weekly-review#wr-history"]').first(),controls=panel.locator(".report-context__edit");
  const dialog=p.getByRole("dialog").last(),form=dialog.locator(".experiment-design-check");
  const inputs=form.locator("input[type=number]"),box=form.getByRole("checkbox");
  const close=async()=>{await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await tick();};
  const edit=async()=>{await controls.press("Enter");await form.waitFor();await tick();};
  const cta=card.getByRole("button",{name:/액션·검토일 정하기|Plan action & review/});
  const fields=async()=>[await inputs.first().inputValue(),await inputs.last().inputValue(),await box.isChecked()];
  const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  const selected=async()=>p.evaluate(()=>[document.activeElement.tagName,document.activeElement.innerText?.slice(0,44)]);
  const go=async()=>{
    await p.goto(url,{waitUntil:"networkidle"});
    await p.evaluate(()=>{window.traces=[];window.gtag=(...args)=>window.traces.push(args);});
    await p.locator("#ab-primary-tab-readout").press("Enter");
  };
  const file=rows=>({name:"synthetic-ab-private.csv",mimeType:"text/csv",buffer:Buffer.from("\ufeffis_control,numerator,denominator\r\n"+rows.join("\r\n"))});
  const fresh=async rows=>{
    await p.locator("input[type=file]").first().setInputFiles(file(rows));await card.waitFor();await tick();
  };
  const enter=async()=>{
    await link.press("Enter");await p.waitForURL(base+"/weekly-review#wr-history");
    await p.locator('#wr-history').waitFor();await tick();
    check("single start link in review",await p.locator('.project-review-workspace a[href$="/start"]:visible').count()===1);
    return p.locator("#wr-history").innerText();
  };
  const back=async(name,action=false)=>{
    const btn=p.locator("#wr-history button").first();
    if(action&&await btn.count())await btn.press("Enter");else await p.goBack();
    await p.waitForURL(url);await card.waitFor();await tick();
    const focus=action&&name==="unconfirmed"?controls:link;
    check(name+(action?" return button":" back focus"),await focus.evaluate(el=>document.activeElement===el)&&await fits(),await selected());
  };
  try{
    for(const [tag,rows] of [
      ["reversed",["0,120,1000","1,200,1000"]],
      ["words",["true,200,1000","false,120,1000"]],
      ["zero",["1,0,1000","0,0,1000"]],
      ["binary",["1,200,1000","0,120,1000"]],
    ]){
      await go();await fresh(rows);
      const result=await card.innerText();
      await edit();const hint=await dialog.innerText();
      check(tag+" eligible",!/현재 데이터로는 이 분석을 시작할 수 없|This analysis cannot start|0 초과 값을|greater than (?:0|zero)/i.test(hint)&&
        (tag==="zero"?result.includes("0.00%"):result.includes("20.00%")&&result.includes("12.00%"))&&await fits(),
        {block:hint.split("\n").filter(x=>/시작할 수 없|cannot start|0 초과|greater than/i.test(x)),result:result.slice(0,162)});
      await close();
    }
    const advice=await enter();
    check("unconfirmed weekly",/Control/.test(advice)&&/사전|advance|pre-planned/i.test(advice)&&/A\/B/.test(advice)&&
      !/다음 마케팅 프로젝트로 만들기|Make it my next marketing project/.test(advice),advice);
    await back("unconfirmed",true);
    await edit();
    await inputs.first().fill("50");await inputs.last().fill("1.375");await box.check();await tick();
    check("SRM initial",(await form.innerText()).includes("p=1.000"));
    await close();
    const ready=await card.innerText();
    check("ready before navigation",await cta.count()===1);
    const guidance=await enter();
    check("ready weekly",/액션·검토일 정하기|Plan action & review/.test(guidance)&&/A\/B/.test(guidance)&&await fits(),guidance);
    await p.screenshot({path:dir+"/"+lang+"-"+width+"-ab-history.png"});
    await back("ready");
    check("ready result preserved",await cta.count()===1&&await card.innerText()===ready,await panel.locator(".report-context__line").textContent());
    await edit();
    const restored=await fields();
    check("design and SRM",JSON.stringify(restored)===JSON.stringify(["50","1.375",true])&&(await form.innerText()).includes("p=1.000"),restored);
    await close();
    await enter();await back("ready",true);
    await p.goForward();await p.waitForURL(base+"/weekly-review#wr-history");await p.locator("#wr-history").waitFor();await tick();
    await p.keyboard.press("Tab");await tick();
    check("forward then Tab",await p.locator("#wr-history button:focus").count()===1,await selected());
    await back("ready");
    check("no data in URL or analytics",await p.evaluate(()=>!(/synthetic-ab-private|1\.375|plannedShare|confirmedDesign|equivalenceMargin|is_control,numerator/.test(JSON.stringify([location.href,history.state,window.traces])))));
    await edit();
    await inputs.first().fill("50");await inputs.last().fill("1.375");await box.check();
    await dialog.locator("input[type=file]").first().setInputFiles(file(["1,140,1000","0,150,1000"]));
    await p.waitForFunction(()=>document.querySelector(".result-action-card")?.innerText.includes("14.00%"));
    await tick();
    if(!await dialog.count())await edit();
    const next=await fields();
    check("new source identical name and row count",JSON.stringify(next)===JSON.stringify(["","",false])&&!await card.locator(".decision-review-launch").count(),next);
    await close();
    await p.goto(base+"/weekly-review#wr-history",{waitUntil:"networkidle"});
    check("direct weekly visit",await p.locator('#wr-history a[href$="/start"]').count()===1&&!await p.locator("#wr-history button").count());
  }catch(e){check("exception",false,e.message.slice(0,390));}
  await p.close();writeFileSync(dir+"/ab-return.json",JSON.stringify(checks,null,2));
  if(process.env.FIRST_CASE)break;
}
await b.close();console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
