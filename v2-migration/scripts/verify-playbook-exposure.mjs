import { chromium } from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const root="http://127.0.0.1:4284",dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const fixture=rev=>["date,holdout_group,numerator,denominator,spend,revenue_d7",
  "2026-12-09,exposed,100,1000,0,0","2026-12-09,holdout,100,1000,0,0",
  ...[10,11].flatMap(d=>["2026-12-"+d+",exposed,200,1000,100000,"+rev,"2026-12-"+d+",holdout,100,1000,0,0"])];
for(const [lang,width] of [["ko",320],["en",1440],["ko",1440],["en",320]]){
  const en=lang==="en",url=root+(en?"/en":"")+"/tools/incrementality";
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  p.setDefaultTimeout(3800);
  const check=(key,ok,actual)=>{
    checks.push({lang,width,key,pass:!!ok,actual});
    if(!ok)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,135));
  };
  p.on("pageerror",e=>check("browser exception",false,e.message.slice(0,118)));
  await p.route("**/*",r=>new URL(r.request().url()).origin===root?r.continue():r.abort());
  const card=p.locator("#tab-incr .result-action-card");
  const trigger=p.locator("#tab-incr .declared-conditions__open"),dialog=p.getByRole("dialog").last();
  const settle=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))));
  const load=async rev=>{
    await p.locator("#tab-incr input[type=file]").first().setInputFiles({name:"private-holdout.csv",mimeType:"text/csv",buffer:Buffer.from(fixture(rev).join("\n"))});
    await p.locator("[data-incr-feedback]:focus").first().waitFor();await settle();
    const fields=p.locator("select.map-select:visible");
    await fields.first().selectOption("2026-12-10");await fields.last().selectOption("2026-12-11");
    await card.waitFor();await settle();
  };
  const open=async()=>{
    await p.goto(url,{waitUntil:"networkidle"});
    await p.evaluate(()=>{
      window.exposureLog=[];window.journeyEvents=0;window.badPayload=false;
      window.addEventListener("gop:analysis-result-ready",()=>window.journeyEvents++);
      window.gtag=(kind,name,params)=>{
        if(kind!=="event"||!["analysis_completed","analysis_result_viewed","real_result_viewed"].includes(name))return;
        const target=document.querySelector(".result-action-card");
        if(/private-holdout|2026-12|randomized|200000|revenue_d7|exposed|holdout_group/.test(JSON.stringify(params)))window.badPayload=true;
        window.exposureLog.push({name,state:params.result_state,modal:[...document.querySelectorAll('[role="dialog"], dialog[open]')].some(el=>el.getClientRects().length>0),hidden:!!target?.closest('[aria-hidden="true"],[inert]')||document.hidden});
      };
    });
  };
  const visibility=hidden=>p.evaluate(h=>{
    Object.defineProperty(document,"visibilityState",{configurable:true,value:h?"hidden":"visible"});
    Object.defineProperty(document,"hidden",{configurable:true,value:h});
    document.dispatchEvent(new Event("visibilitychange"));
  },hidden);
  const events=async()=>{
    await settle();
    return p.evaluate(()=>({
      completed:window.exposureLog.filter(e=>e.name==="analysis_completed"&&e.state==="ready").length,
      views:window.exposureLog.filter(e=>e.name==="analysis_result_viewed").map(e=>e.state),
      real:window.exposureLog.filter(e=>e.name==="real_result_viewed").length,
      blocked:window.exposureLog.filter(e=>e.name!=="analysis_completed"&&(e.modal||e.hidden)).length,
      journey:window.journeyEvents,private:window.badPayload
    }));
  };
  const close=async()=>{await p.keyboard.press("Escape");await dialog.waitFor({state:"hidden"});await settle();};
  const show=async()=>{await card.evaluate(el=>el.scrollIntoView({block:"start",behavior:"instant"}));await settle();};
  const design=async(detail=false)=>{
    await trigger.press("Enter");await dialog.waitFor();
    const fields=dialog.locator("select");
    const initial=await events();
    for(const [i,v] of ["person","randomized","planned","none","unique"].entries()){
      await fields.nth(i).selectOption(v);await settle();
      if(detail){
        const log=await events();
        check("covered answer "+i,!log.real&&!log.blocked&&log.journey===initial.journey&&log.views.length===initial.views.length,log);
      }
    }
  };
  try{
    await open();await load("200000");await show();
    const initial=await events();
    await design(true);
    await dialog.locator("select").first().selectOption("region");await settle();
    const retracted=await events();
    check("retracted before close",retracted.completed===1&&!retracted.real&&!retracted.blocked&&retracted.journey===initial.journey,retracted);
    await close();await show();
    const hold=await events();
    check("visible hold",!hold.real&&hold.views.length===initial.views.length+1&&hold.views.at(-1)==="inconclusive"&&!hold.blocked,hold);
    await trigger.press("Enter");await dialog.locator("select").first().selectOption("person");
    const again=await events();check("ready behind design",!again.real&&again.journey===hold.journey,again);
    await close();const focus=await trigger.evaluate(el=>el===document.activeElement);await show();
    const ready=await events();check("visible ready once",focus&&ready.real===1&&!ready.blocked&&ready.views.filter(x=>x==="ready").length===1&&ready.journey===hold.journey+1,ready);
    await trigger.press("Enter");await close();await show();
    const repeated=await events();check("reopen",!repeated.private&&JSON.stringify(ready)===JSON.stringify(repeated),repeated);
    for(const mode of ["settings","report","outside"]){
      await open();await visibility(true);await load("200000");await design();await close();await show();
      const inactive=await events();check(mode+" inactive",!inactive.views.length&&!inactive.real&&!inactive.journey&&inactive.completed===1,inactive);
      if(mode==="outside"){
        await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));await settle();
        if(await card.evaluate(el=>el.getBoundingClientRect().top<=innerHeight)){
          await p.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:"instant"}));await settle();
        }
      }else{
        const button=mode==="settings"?p.locator(".report-context__edit").first():card.getByRole("button",{name:/보고서 미리보기|Preview my report/}).first();
        await button.press("Enter");await dialog.waitFor();
      }
      await visibility(false);
      const hidden=await events();
      const outside=await card.evaluate(el=>{const b=el.getBoundingClientRect();return b.bottom<=0||b.top>=innerHeight;});
      check(mode+" covered or outside",!hidden.views.length&&!hidden.real&&!hidden.journey&&(mode!=="outside"||outside),{hidden,outside});
      if(mode!=="outside")await close();
      await show();const visible=await events();
      check(mode+" revealed",visible.views.length===1&&visible.real===1&&visible.journey===1&&!visible.private&&!visible.blocked,visible);
    }
  }catch(e){check("exposure exception",false,e.message.slice(0,310));}
  try{
    await open();
    for(const [rev,base] of [["200000","1.00×"],["0","0.00×"],["","200"],["200100","1.0005×"],["199900","0.9995×"]]){
      await load(rev);await design();await close();
      const launch=card.locator(".decision-review-launch");
      await launch.press("Enter");await dialog.waitFor();
      const goal=dialog.getByLabel(/목표 \(성공의 정의\)|Goal \(what counts as success\)/);
      const item=await goal.inputValue(),label=await goal.locator("option:checked").innerText();
      const value=await dialog.getByLabel(/현재 기준값 \(선택\)|Current baseline \(optional\)/).inputValue();
      const question=await dialog.getByLabel(/검토일에 답할 질문|Question to answer on review day/).inputValue();
      const form=await dialog.innerText(),pattern=rev?/iROAS/:/증분 전환|incremental conversions/i;
      const name=await dialog.evaluate(el=>{const h=el.querySelector("h2");return el.querySelectorAll("h2").length===1&&!!h?.id&&el.getAttribute("aria-labelledby")===h.id;});
      check("draft "+base,item===(rev?"rerun:iroas":"rerun:incremental_conversions")&&pattern.test(label)&&pattern.test(question)&&value===base,{item,label,value,question});
      check("draft hint "+base,/다시 분석|rerun/i.test(form)&&!/실제값 후보|actual candidate/i.test(form)&&name&&await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),{name,hint:form.split("\n").filter(x=>/CSV|후보|candidate/i.test(x)).slice(0,3)});
      if(rev==="200000")await p.screenshot({path:dir+"/"+lang+"-"+width+"-draft.png"});
      await close();check("draft escape "+base,await launch.evaluate(el=>el===document.activeElement));
    }
  }catch(e){check("draft exception",false,e.message.slice(0,350));}
  await p.close();writeFileSync(dir+"/exposure.json",JSON.stringify(checks,null,2));
  if(process.env.FIRST_CASE)break;
}
await browser.close();
console.log(checks.filter(c=>c.pass).length+"/"+checks.length);
if(checks.some(c=>!c.pass))process.exitCode=1;
