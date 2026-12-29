import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const origin="http://127.0.0.1:4284";
const folder="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(folder,{recursive:true});
const checks=[];
const browser=await chromium.launch();
for(const [en,width] of [[false,390],[true,320],[false,1440],[true,1440]]){
  const lang=en?"en":"ko",pre=en?"/en":"";
  const page=await browser.newPage({viewport:{width,height:width===320?568:860},hasTouch:width<600,isMobile:width<600,serviceWorkers:"block"});
  const calls=[];
  page.setDefaultTimeout(20000);
  await page.route("**/*",r=>{
    calls.push(r.request().url());
    return new URL(r.request().url()).origin===origin?r.continue():r.abort();
  });
  const check=(test,pass,actual)=>{
    checks.push({lang,width,test,pass:!!pass,actual});
    if(!pass) console.log("FAIL",lang,width,test);
  };
  page.on("pageerror",e=>check("page error",false,e.message.slice(0,180)));
  const main=page.locator("main");
  const search=main.getByLabel(en?"Search":"검색",{exact:true});
  const topic=main.getByRole("combobox",{name:en?"Topic":"주제"});
  const entries=main.locator('a[href*="/blog/"]');
  const status=main.getByRole("status").first();
  const count=async()=>parseInt(await status.innerText());
  const button=name=>main.getByRole("button",{name,exact:true});
  const query=en?"anomaly":"이상탐지";
  const clear=button(en?"Clear filters only":"필터만 해제");
  const csv=button("CSV");
  const tick=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1)))))});
  const activate=async el=>{await el.press("Enter");await tick()};
  const focused=el=>el.evaluate(node=>node===document.activeElement);
  const fits=()=>page.evaluate(()=>innerWidth===document.documentElement.scrollWidth);
  async function roundTrip(link,label,touch=false){
    await link.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await tick();
    const href=await link.getAttribute("href"), before=await link.boundingBox();
    const q=await search.inputValue(),n=await count();
    const chosen=await main.locator("button[aria-pressed=true]").first().innerText();
    const tag=await topic.count()?await topic.inputValue():"";
    if(touch)await link.tap();else await link.press("Enter");
    await page.waitForURL(origin+href);
    await search.waitFor({state:"detached"});
    await page.goBack();
    await search.waitFor();await tick();
    const restored=main.locator('a[href="'+href+'"]');
    const after=await restored.boundingBox();
    const actual=await page.evaluate(()=>({active:document.activeElement.tagName,href:document.activeElement.getAttribute("href")}));
    check(label+" state",await search.inputValue()===q&&await count()===n&&await button(chosen).getAttribute("aria-pressed")==="true"
      &&(!tag||await topic.inputValue()===tag),{n,q,after:await count(),chosen,tag});
    check(label+" focus and position",actual.href===href&&Math.abs(after.y-before.y)<10&&await fits(),{actual,before:before.y,after:after.y});
    if(actual.href===href){
      await page.keyboard.press("Tab");
      check(label+" next tab",await page.evaluate(()=>document.activeElement!==document.body));
    }
  }
  try{
    await page.goto(origin+pre+"/blog",{waitUntil:"networkidle"});
    const all=await entries.evaluateAll(nodes=>nodes.map(el=>el.pathname));
    check("initial",all.length===65&&await count()===65&&await fits(),all.length);
    await activate(csv);
    await search.fill(query); await tick();
    await roundTrip(main.locator('a[href$="/dashboard-anomaly-guide"]'),"csv");
    await activate(button(en?"Install rate":"설치율"));
    await search.fill(query);await tick();
    check("empty action",await count()===0&&await clear.isVisible()&&await fits());
    if(!await clear.count()) continue;
    await activate(clear);
    check("filter cleared, query retained",await search.inputValue()===query&&await focused(search)
      &&await count()===(en?2:1)&&await button(en?"All":"전체").getAttribute("aria-pressed")==="true");
    await search.fill("private-q-927461");
    await activate(button(en?"Clear search":"검색어 지우기"));
    check("clear text",await focused(search)&&await count()===65);
    const tags=await topic.locator("option").evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean));
    const seen=new Set();
    let consistent=true;
    for (const tag of tags){
      await topic.selectOption({value:tag});
      const rows=await entries.evaluateAll(nodes=>nodes.map(el=>el.pathname));
      for (const key of rows) seen.add(key);
      if (!rows.length||rows.length!==await count()||!await fits())consistent=false;
    }
    check("topic coverage",consistent&&seen.size===all.length&&all.every(href=>seen.has(href)),{tags:tags.length,unique:seen.size});
    const subject=en?"Measurement & analysis":"측정·분석";
    await topic.selectOption({value:subject});await tick();
    check("measurement",await count()===(en?31:51),await count());
    const widths=await topic.evaluate(el=>{
      const canvas=document.createElement("canvas").getContext("2d");
      const style=getComputedStyle(el);
      canvas.font=style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
      return {
        text:Math.ceil(canvas.measureText(el.selectedOptions[0].textContent).width),
        space:el.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-20,
      };
    });
    check("selected topic fits",widths.space>=widths.text,widths);
    if(width<600){
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:folder+"/"+lang+"-directory.png"});
    }
    await roundTrip(entries.nth(13),"deep link",width<600);
    await activate(csv);
    await search.fill("private-q-927461");
    await activate(clear);
    check("both filters clear",await topic.inputValue()===""&&await search.inputValue()==="private-q-927461"&&await focused(search));
    check("no query in storage, URL, requests or analytics",!calls.some(url=>url.includes("private-q-927461"))
      &&await page.evaluate(()=>!JSON.stringify([location.href,localStorage,sessionStorage,window.dataLayer]).includes("private-q-927461")));
  }catch(e){check("exception",false,e.message.slice(0,270));console.log(lang,width,e.message.slice(0,140));}
  finally {await page.close();}
}
await browser.close();
writeFileSync(folder+"/directory.json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
