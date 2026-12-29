import {chromium} from "@playwright/test";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const root="http://127.0.0.1:4284";
const folder="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(folder,{recursive:true});
const checks=[], browser=await chromium.launch();
for (const [en,width] of [[false,390],[true,320],[true,1440],[false,1440]]) {
  const lang=en?"en":"ko",pre=en?"/en":"";
  const check=(test,pass,actual)=>{
    checks.push({lang,width,test,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,test);
  };
  for (const creative of [false,true]){
    const page=await browser.newPage({viewport:{width,height:width===320?568:880},isMobile:width<600,hasTouch:width<600,serviceWorkers:"block"});
    page.setDefaultTimeout(18000);
    page.on("pageerror",e=>check("page error",false,e.message.slice(0,180)));
    await page.route("**/*",route=>new URL(route.request().url()).origin===root?route.continue():route.abort());
    const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1)))))});
    const key=async k=>{await page.keyboard.press(k);await tick();};
    const enter=async el=>{await el.press("Enter");await tick();};
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth===innerWidth);
    const position=el=>el.evaluate(node=>{
      const r=node.getBoundingClientRect();
      return {focus:node===document.activeElement,visible:r.top>=0&&r.top<innerHeight&&r.bottom>0,left:r.x,top:r.top,height:r.height};
    });
    const focused=async(el,test)=>{
      const info=await position(el);
      check(test,info.focus&&info.visible,info);
    };
    const capture=async name=>{if(width<600)await page.screenshot({path:folder+"/"+lang+"-"+name+".png",animations:"disabled"});};
    try{
      await page.goto(root+pre+"/blog/"+(creative?"ad-creative-testing":"dashboard-anomaly-guide"),{waitUntil:"networkidle"});
      await page.locator('#blog-practice button[type="submit"]').press("Enter");
      await page.waitForURL(url=>url.pathname===pre+(creative?"/content/freshness":"/dashboard"));
      if(!creative){
        const container=page.locator("#s-anom");
        const rows=container.locator("table tbody tr");
        await rows.first().waitFor(); await tick();
        const names=en?["Sensitivity (z)","Baseline window","Day-of-week adjustment"]:["민감도(z)","기준 윈도우","요일 보정"];
        const unit=en?"d":"일";
        const groups=names.map(name=>container.getByRole("radiogroup",{name,exact:true}));
        const values=()=>container.evaluate(el=>Array.from(el.querySelectorAll('[role=radiogroup]')).map(g=>{
          const radios=[...g.querySelectorAll('[role=radio]')], checked=radios.filter(r=>r.getAttribute("aria-checked")==="true");
          return {name:document.getElementById(g.getAttribute("aria-labelledby"))?.textContent,selected:checked[0]?.innerText,
            valid:checked.length===1&&radios.every(r=>r.classList.contains("active")===checked.includes(r)&&r.tabIndex===(checked.includes(r)?0:-1))};
        }).slice(1));
        const baseline=async()=>{
          const text=await rows.allInnerTexts();
          check("2.5σ 14 OFF",text.length===2&&text.some(t=>t.includes("03-24")&&t.includes("+3.08"))&&text.some(t=>t.includes("03-25")&&t.includes("+2.63")),text);
        };
        await baseline();
        const start=await values();
        check("three named groups",start.length===3&&start.every((g,i)=>g.name===names[i]&&g.valid),start);
        if(start.length!==3)continue;
        const verify=async(test,z,w,d,active)=>{
          const v=await values();
          check(test,v.every((g,i)=>g.valid&&g.selected===[z+"σ",w+unit,d][i])&&v.length===3
            &&await groups[active].evaluate(g=>g.contains(document.activeElement)&&document.activeElement.tabIndex===0),v);
        };
        await groups[0].getByRole("radio",{checked:true}).focus();await key("End");
        await verify("End sigma",3,14,"OFF",0);
        const high=await rows.allInnerTexts();
        check("3σ only March 24",high.length===1&&high[0].includes("03-24")&&high[0].includes("+3.08"),high);
        await key("ArrowRight");await verify("wrap sigma",2,14,"OFF",0);
        await key("ArrowRight");await key("Tab");await verify("tab to baseline",2.5,14,"OFF",1);
        await key("End");await verify("End window",2.5,28,"OFF",1);
        await key("Home");await verify("Home window",2.5,7,"OFF",1);
        await key("ArrowRight");await key("Tab");await verify("tab to weekday",2.5,14,"OFF",2);
        await key("ArrowRight");await verify("change weekday",2.5,14,"ON",2);
        await key("Home");await verify("Home weekday",2.5,14,"OFF",2);
        await baseline();
        check("controls fit",await fits());
        await container.locator(".dashboard-analysis-controls").scrollIntoViewIfNeeded();
        await capture("sigma");
        continue;
      }
      const room=page.locator(".creative-control-room");
      const queue=room.locator(".creative-control-room__queue li code");
      await queue.first().waitFor(); await tick();
      const stats=await page.locator("#tab-creative .result-action-card__stats").first().innerText();
      check("30 signals and 0 alerts",/즉시 교체\s*0|Replace now\s*0/i.test(stats)&&/피로 신호\s*30|Fatigue signals\s*30/i.test(stats),stats);
      const ids=await queue.allTextContents();
      check("queue order unchanged",ids.map(id=>id.slice(3,6)).join()==="018,034,023,064,008",ids);
      const source=page.locator("#creative-review");
      check("separate evidence",await source.count()&&/CTR/.test(await source.innerText())&&/CPM/.test(await room.innerText()));
      if(!await source.count())continue;
      const evidence=source.getByRole("button",{name:/권고 근거|View evidence/});
      await enter(evidence);
      const row=page.locator("#creative-evidence-row");
      await focused(row,"evidence focus");
      const name=await row.locator("code").innerText();
      const actual=await row.innerText();
      check("full identifier and period",name.startsWith("cr_044_")&&(!en||name.length>24)&&
        (await source.locator("h3").innerText()).includes(name)&&/\d{4}-\d\d-\d\d ~ \d{4}-\d\d-\d\d/.test(actual),actual);
      check("evidence fits",await fits()&&await row.locator("code").evaluate(node=>node.getBoundingClientRect().right<=innerWidth));
      await capture("creative-row");
      await key("Tab");
      await focused(row.getByRole("button",{name:/다음 실험 후보로|Test candidates/}),"next keyboard action");
      await key("Enter");
      const tab=page.locator("#creative-problem-tab-production");
      await focused(tab,"production tab focus");
      check("3 of 6",await tab.getAttribute("aria-selected")==="true"&&await room.locator(".creative-control-room__briefs article").count()===3
        &&/6개 중 3개|3 of 6/.test(await room.innerText()));
      const all=page.locator("#creative-show-tests");
      await enter(all);
      await focused(page.locator("#creative-test-list"),"all candidates heading");
      check("6 details",await page.locator("#s-next tbody tr:visible").count()===6&&await fits());
      const first=await position(page.locator("#s-next tbody tr").first());
      check("first candidate visible after jump",first.visible&&first.top+30<page.viewportSize().height,first);
      await capture("creative-tests");
      await key("Tab");await key("Enter");
      await focused(all,"back to summary");
      await key("Tab");await key("Enter");
      await focused(source,"review focus");
      const decision=await source.innerText();
      check("next 7 days question, no saved claim",/다음 7일|next seven days/i.test(decision)&&/저장되지 않음|not saved/.test(decision),decision);
      await key("Tab");await key("Enter");
      await focused(row,"evidence reopens across tabs");
    } catch(e){check(creative?"creative exception":"anomaly exception",false,e.message.slice(0,295));console.log(lang,width,e.message.slice(0,180));}
    finally{await page.close();}
  }
}
await browser.close();
writeFileSync(folder+"/practice.json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
