import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";

const host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
const results=[],before=!!process.env.BASELINE;
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch();
const keys="date,channel,creative_id,impressions,clicks,installs,spend";
function data(channel,headers=keys) {
  const names=headers.split(",");
  const rows=Array.from({length:8},(_,i)=>{
    const row={date:"2026-01-0"+(i+1),channel:typeof channel==="function"?channel(i):channel,
      creative_id:"private_ad_42",creative_name:"private_ad_42",impressions:1000,clicks:50-i,installs:4,spend:10000,reach:800,event_count:10,"Search impr. share":0.2};
    return names.map(h=>row[h]??"").join(",");
  });
  return Buffer.from("\uFEFF"+[headers,...rows].join("\r\n"));
}
const cases=[
  ["template","meta"],["library","meta"],["Meta","meta"],["Google Ads","google"],["Other","unknown"],
  ["mixed","unknown",i=>i===7?"Google Ads":"Meta"],["reach","meta","Meta",keys+",reach"],
  ["no channel","unknown","",keys.replace("channel,","")],
  ...(before?[]:[
    ["GA4","ga4","GA4",keys+",event_count"],
    ["GA4 header","ga4","",keys.replace("channel,","")+",event_count"],
    ["Google alias","google","구글 애즈"],
    ["mixed header","unknown","Meta",keys+",Search impr. share"],
  ]),
];
for(const [en,width] of [[false,320],[true,1440],[true,320],[false,1440]]){
  const lang=en?"en":"ko",base=host+(en?"/en":"");
  const p=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  if(!before&&width===1440)await p.addInitScript(()=>localStorage.setItem("mkt-library-theme","light"));
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  p.setDefaultTimeout(5000);
  const check=(name,pass,actual)=>{results.push({lang,width,name,pass:!!pass,actual});if(!pass)console.log("FAIL",lang,width,name,String(actual).slice(0,115));};
  const download=async el=>{const wait=p.waitForEvent("download");await el.press("Enter");return readFileSync(await (await wait).path());};
  const tool=base+"/content/freshness";
  const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  p.on("pageerror",e=>check("browser error",false,e.message));
  try{
    await p.goto(base+"/blog/ad-creative-testing",{waitUntil:"networkidle"});
    await p.locator('main a[href$="/templates/freshness"]:visible').first().press("Enter");
    await p.waitForURL(base+"/templates/freshness");
    const blank=(await download(p.getByRole("button",{name:/CSV \/ Google Sheets/}).first())).toString().trim();
    check("blank library header",blank.split(/\r?\n/).length===1&&blank.includes("channel"),blank.slice(0,100));
    await p.locator('main a[href$="/content/freshness"]:visible').first().press("Enter");
    await p.waitForURL(tool);
    await p.waitForFunction(()=>document.querySelector("#tab-creative input[type=file]:enabled"));
    const template=await download(p.locator("#tab-creative .tool-template-action button").first());
    check("practice 8",template.toString().trim().split(/\r?\n/).length===9,template.toString().slice(0,112));
    let prior;
    for(const [id,expected,channel=id,header] of cases){
      if(id!=="template")await p.goto(tool);
      await p.waitForFunction(()=>document.querySelector("#tab-creative input[type=file]:enabled"));
      await p.evaluate(()=>{window.qa=[];window.gtag=(...args)=>window.qa.push(args);});
      const buffer=id==="template"?template:id==="library"?data("Meta",blank):data(channel,header);
      await p.locator("#tab-creative input[type=file]").first().setInputFiles({name:"private-upload.csv",mimeType:"text/csv",buffer});
      const summary=p.locator(".csv-recognition-signature").first();
      await summary.waitFor();await tick();
      const actual=await summary.innerText();
      const match={meta:/메타 광고|Meta Ads/i,google:/구글 광고|Google Ads/i,ga4:/GA4/,unknown:/미확인|unknown/i}[expected];
      check(id+" origin",match.test(actual)&&/소재별|by creative/i.test(actual)&&/일별|daily/i.test(actual)&&!/creative_daily|generic|meta_ads|google_ads/.test(actual),actual);
      check(id+" fits",await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(!before&&id==="template"){
        check("theme",await p.evaluate(()=>document.body.classList.contains("light-mode"))===(width===1440));
        await summary.screenshot({path:dir+"/"+lang+"-"+width+"-signature.png"});
      }
      const start=p.locator("#tab-creative button.csv-analysis-action").first();
      if(id==="no channel"||id==="GA4 header"){
        check("unmapped still blocked",!await start.isVisible()&&/channel/i.test(await p.locator(".required-banner").first().innerText()));continue;
      }
      await start.press("Enter");
      const card=p.locator("#tab-creative .result-action-card").first();
      await card.waitFor();await tick();
      const text=await card.locator(".result-action-card__headline").innerText();
      check(id+" equal result",text.includes("1/1")&&(!prior||prior===text),text);prior=text;
      const events=await p.evaluate(()=>window.qa.filter(a=>a[1]==="analysis_started"||a[1]==="analysis_completed").map(a=>[a[1],a[2]?.tool_id,a[2]?.source]));
      check(id+" tool ID",events.some(([,toolId])=>toolId==="9-6")&&events.every(([,toolId])=>toolId==="9-6"),events);
      check(id+" sample or user",await card.locator("a[data-project-return]").count()===(id==="template"?0:1));
      check(id+" privacy",await p.evaluate(()=>!JSON.stringify(window.qa).match(/private_ad_42|private-upload/)));
    }
  }catch(e){check("flow",false,e.message);console.log((await p.locator("main").innerText()).slice(0,365));}
  await p.close();
  if(before&&en)break;
}
await browser.close();
writeFileSync(dir+"/signature"+(before?"-before":"")+".json",JSON.stringify(results,null,2));
console.log(results.length,"checks",results.filter(x=>!x.pass).length,"failures");
if(results.some(r=>!r.pass))process.exitCode=1;
