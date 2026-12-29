import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";

const before=!!process.env.BASELINE, host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const empty={name:"empty.csv",mimeType:"text/csv",buffer:Buffer.alloc(0)};
const first=monitorFile("normal",0,55),next=monitorFile("normal",7,62);
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320;
  if(before && en===mobile)continue;
  const t=(a,b)=>en?b:a;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  p.setDefaultTimeout(15000);
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  function check(step,pass,actual){
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,175));
  }
  p.on("pageerror",e=>check("runtime",false,e.message));
  const desk=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const btn=(ko,eng)=>desk.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const sample=btn("내 CSV로 점검","Check my CSV"),latest=btn("최신 CSV 열기","Open latest CSV");
  const link=btn("CSV 연결","Link CSV"),alert=desk.getByRole("alert").first();
  const start=desk.locator("time").first(),end=desk.locator("time").nth(1);
  const wait=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))));
  async function focus(tag,el){
    await wait();
    const actual=await el.evaluate(node=>{
      const b=node.getBoundingClientRect(),a=document.activeElement;
      return {focused:a===node,active:a.tagName,y:Math.round(b.top),visible:b.top>=0&&b.bottom<=innerHeight&&
        node.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))};
    });
    check(tag,actual.focused&&actual.visible,actual);
  }
  async function pick(el,file){
    const opened=p.waitForEvent("filechooser");
    await el.press("Enter");
    await (await opened).setFiles(file);
    if(file===empty)await alert.waitFor();
    else await p.waitForFunction(expected=>document.querySelector("main time")?.textContent===expected,
      file===first?"2026-09-07":"2026-09-14");
    await p.waitForTimeout(550);
  }
  async function tabs(tag){
    await p.keyboard.press("Tab");await focus(tag+" Tab",link);
    await p.keyboard.press("Shift+Tab");await focus(tag+" Shift+Tab",latest);
  }
  try{
    await p.goto(host+(en?"/en":"")+"/blog/ad-performance-diagnosis",{waitUntil:"networkidle"});
    await p.evaluate(csv=>{
      // Trigger the normal one-minute callback deterministically on this page.
      const schedule=window.setInterval.bind(window);
      window.setInterval=(fn,ms,...args)=>{
        if(ms===60000)window.tickWatch=fn;
        return schedule(fn,ms,...args);
      };
      window.showOpenFilePicker=async()=>[{getFile:async()=>new File([window.csvUpdate||csv],"local.csv",
        {type:"text/csv",lastModified:window.csvUpdate?124:123})}];
    },next.buffer.toString());
    await p.locator('aside button[data-placement="guided-spend"]').first().press("Enter");
    await desk.getByRole("button",{name:/91073/}).first().press("Enter");
    await desk.getByLabel(t("이번 결정","Decision")).first().selectOption("budget");
    await btn("7일 뒤 결과 보기","See the next week").press("Enter");
    await p.locator("#watch-follow").waitFor();
    await pick(sample,empty);await focus("sample error",sample);
    check("sample retained",!!await alert.innerText()&&await p.locator("#watch-follow").isVisible());
    await pick(sample,first);await focus("from sample",latest);
    check("new period",await end.innerText()==="2026-11-01"&&(await desk.innerText()).includes("76541")&&
      !await p.locator("#watch-follow").count()&&!await alert.isVisible());
    await tabs("from sample");
    if(before)continue;
    await pick(latest,empty);await focus("empty",latest);
    check("file retained",!!await alert.innerText()&&await end.innerText()==="2026-11-01"&&(await desk.innerText()).includes("76541"));
    await tabs("empty");
    await pick(latest,next);await focus("replacement",latest);
    check("replacement period",await start.innerText()==="2026-09-14"&&await end.innerText()==="2026-11-08"&&!await alert.isVisible());
    await tabs("replacement");
    await link.press("Enter");await btn("연결 끊기","Disconnect").waitFor();
    check("linked first period",await end.innerText()==="2026-11-08");
    const amount=desk.getByLabel(t("목표 단가","Target cost")).first();
    await amount.focus();await wait();
    await p.evaluate(async csv=>{
      // Update the selected handle in place, as a file watcher would.
      window.csvUpdate=csv;
      await window.tickWatch();
    },monitorFile("normal",14,69).buffer.toString());
    await focus("automatic poll",amount);
    check("linked period updated",await start.innerText()==="2026-09-21"&&await end.innerText()==="2026-11-15");
    check("no overflow",await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
  }catch(e){check("journey",false,e.message.slice(0,325));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/monitor-picker"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
