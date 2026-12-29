// Local preview only. Each case starts with an empty browser profile.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const home = "http://127.0.0.1:4284";
const folder = "build/v2-qa/" + readFileSync(".next/BUILD_ID","utf8").trim();
const key = "gop:learning:decisions:1";
mkdirSync(folder,{recursive:true});
const checks = [];
const controls=process.env.CONTROLS==="1";
const browser = await chromium.launch();

function file(mode, follow) {
  const withId = mode === "id";
  const head = "Reporting starts,Reporting ends,Account ID,Campaign name,Ad name,Ad ID,Results,Result indicator,Amount spent (USD),Impressions,Link clicks,Attribution setting";
  const rows = [];
  for (let i=follow?14:0;i<(follow?21:14);i++) {
    const day=new Date(Date.UTC(2026,11,6+i)).toISOString().slice(0,10);
    for (const id of ["8801","8800"]) {
    const campaign=i<7?"Prior":follow&&withId?"Renamed":"Current";
      rows.push([day,day,76091,campaign,i<7?"Creative old":"Creative A",id,id==="8801"&&i>=11&&i<14?1200:2400,
        "actions:offsite_conversion.fb_pixel_purchase","3.60",1200000,24000,"7d_click",...(withId?["77112"]:[])].join(","));
    }
  }
  if(!follow&&mode==="reverse")rows.reverse();
  return {name:"weekly.csv",mimeType:"text/csv",buffer:Buffer.from([head+(withId?",Campaign ID":""),...rows].join("\r\n"))};
}

async function journalControls(page,check,t) {
  const records=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  await page.evaluate(k=>{
    const [initial]=JSON.parse(localStorage.getItem(k));
    const manual=action=>({...initial,action,id:action,week:undefined});
    localStorage.setItem(k,JSON.stringify([manual("A-51"),initial,manual("B-51"),manual("C-51")]));
    window.dispatchEvent(new Event("decision-change"));
  },key);
  const original=await records();
  const row=name=>page.locator("main article").filter({has:page.getByRole("heading",{name,exact:true})});
  const action=(name,ko,en)=>row(name).getByRole("button",{name:t(ko,en),exact:true});
  const remove=name=>action(name,"기록 삭제","Delete record");
  const confirm=name=>action(name,"이 기록 삭제 확인","Confirm deletion");
  const middle=row("B-51"), fields=middle.locator("input");
  const cancel=action("B-51","취소","Cancel");
  const save=action("B-51","검토 결과 저장","Save review");
  const failOnce=()=>page.evaluate(k=>{
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value) {
      if(name===k){
        Storage.prototype.setItem=set;
        throw new DOMException("QA","QuotaExceededError");
      }
      return set.call(this,name,value);
    };
  },key);
  const focus=async (step,el)=>{
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
    const actual=await el.evaluate(n=>{
      const b=n.getBoundingClientRect(),top=b.top,height=b.height;
      const hit=document.elementFromPoint(b.x+b.width/2,top+height/2);
      return {active:document.activeElement===n,tag:document.activeElement.tagName,top,bottom:b.bottom,
        visible:top>=0&&b.bottom<=innerHeight&&n.contains(hit),overflow:document.documentElement.scrollWidth>innerWidth};
    });
    check(step,actual.active&&actual.visible&&!actual.overflow,actual);
  };
  const errors=()=>middle.getByRole("alert").allTextContents();
  const same=async expected=>JSON.stringify(await records())===JSON.stringify(expected);
  await fields.first().fill("25.2");
  await fields.last().fill("16800");
  await fields.last().press("Tab");
  await failOnce();
  await save.press("Enter");
  check("save error only",(await errors()).join("").includes(t("검토 결과","review"))&&await page.locator("main article [role=alert]").count()===1);
  check("failed save unchanged",await same(original)&&await fields.first().inputValue()==="25.2"&&await fields.last().inputValue()==="16800");
  await save.press("Enter");
  const saved=await records();
  check("saved one",saved.length===4&&saved[2].next.cpa===0.0015&&saved[2].next.result===16800&&saved[2].next.cost===25.2);
  check("save success alone",!(await errors()).length&&await middle.getByRole("status").count()===1);
  await focus("review status",middle.getByRole("status"));
  await page.keyboard.press("Tab");
  await focus("tab to delete",remove("B-51"));
  await page.reload({waitUntil:"networkidle"});
  await page.getByRole("button",{name:t("시도 기록 · 기준 관리","Attempts and saved reviews"),exact:true}).first().press("Enter");
  check("reload",await same(saved)&&await fields.first().inputValue()==="25.2"&&await fields.last().inputValue()==="16800");
  for(const retry of [false,true]) {
    await remove("B-51").press("Enter");
    await focus("cancel first",cancel);
    await page.keyboard.press("Tab");
    await focus("tab to confirm",confirm("B-51"));
    await failOnce();
    await confirm("B-51").press("Enter");
    check("delete error only",await same(saved)&&(await errors()).join("").includes(t("삭제","delete"))&&
      await page.locator("main article [role=alert]").count()===1&&!(await middle.getByRole("status").count()));
    await focus("retry target",confirm("B-51"));
    if(!retry) {
      await page.keyboard.press("Shift+Tab");
      await focus("previous cancel",cancel);
      await cancel.press("Enter");
      await focus("delete restored",remove("B-51"));
      check("cancel unchanged",await same(saved)&&!(await errors()).length);
    }
  }
  const primary=original[1].action;
  for(const [index,[name,destination]] of [["B-51","C-51"],["C-51",primary],["A-51",primary],[primary,t("결정 기록","Decisions")]].entries()){
    if(index)await remove(name).press("Enter");
    await confirm(name).press("Enter");
    await focus("after deletion "+index,page.getByRole("heading",{name:destination,exact:true}).first());
    const left=await records();
    check("count "+index,left.length===3-index&&!left.some(x=>x.action===name)&&(!left.length||left.some(x=>x.id===original[1].id)));
    await page.keyboard.press("Tab");
    check("next tab "+index,index===3
      ? await page.getByRole("button",{name:t("새 리포트 분석하기","Start another analysis")}).evaluate(n=>document.activeElement===n)
      : await row(destination).evaluate(n=>n.contains(document.activeElement)));
  }
}

for (const width of [320,1440]) for (const en of [false,true]) for (const mode of controls?["id"]:["forward","reverse","id"]) {
  if (process.env.BASELINE && ((width===320)===en || (!controls&&mode==="id"))) continue;
  const t=(ko,eng)=>en?eng:ko;
  const page=await browser.newPage({viewport:{width,height:width===320?568:900},isMobile:width===320,hasTouch:width===320,serviceWorkers:"block"});
  await page.route("**/*",r=>new URL(r.request().url()).origin===home && r.request().method()==="GET"?r.continue():r.abort());
  page.setDefaultTimeout(25000);
  const check=(step,pass,actual)=>{
    checks.push({width,en,mode,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",width,en,mode,step,actual);
  };
  page.on("pageerror",e=>check("runtime",false,e.message));
  const btn=(ko,eng)=>page.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const note=page.getByRole("textbox",{name:t("다음 회의에서 확인할 일","Next meeting note")});
  const input=page.locator("main input[type=file]").first();
  const report=async()=>{
    const all=btn("전체 분석 도구","All analyses");
    if(await all.isVisible())await all.press("Enter");
    await btn("회의 보고서","Report").press("Enter");
    await note.waitFor();
  };
  try {
    await page.goto(home+(en?"/en":"/"),{waitUntil:"networkidle"});
    await page.getByText(t("다른 분석 예시","More examples"),{exact:true}).first().press("Enter");
    await btn("14일 예시로 해보기","Try a 14-day report").press("Enter");
    await report();
    await input.setInputFiles(file(mode,false));
    await note.waitFor({state:"hidden"});
    await report();
    await btn("전체 비교","Compare").press("Enter");
    await page.locator("main button[aria-pressed]").filter({hasText:"8801"}).first().press("Enter");
    await report();
    check("meeting",(await page.locator("main").innerText()).includes("Prior → Current"));
    await note.fill("QA-control-8801 🗓️");
    await note.press("Tab");
    await btn("다음 행동","Next check").press("Enter");
    await btn("다음 주 비교 저장","Save for next week").press("Enter");
    await btn("기준 확인·삭제","View or delete").press("Enter");
    const [saved]=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    check("identity",saved.week.campaign==="Current"&&saved.week.adId==="8801"&&saved.week.name==="Creative A"&&saved.week.campaignId===(mode==="id"?"77112":""),saved.week.campaign);
    check("baseline",saved.period.start==="2026-12-13"&&saved.period.end==="2026-12-19"&&saved.result===13200&&Math.abs(saved.cpa-25.2/13200)<1e-10);
    const journal=await page.locator("main").innerText();
    check("journal",journal.includes("USD 0.001909"),journal.match(/USD 25.2[^\n]*/)?.[0]);
    if(controls){
      await journalControls(page,check,t);
      continue;
    }
    if(mode==="reverse"){
      await page.evaluate(k=>{
        const [prior]=JSON.parse(localStorage.getItem(k));
        const copy={...prior,id:"manual",action:"QA manual",week:undefined};
        localStorage.setItem(k,JSON.stringify([prior,copy]));
        window.dispatchEvent(new Event("decision-change"));
      },key);
      const manual=page.locator("article").filter({hasText:"QA manual"});
      const inputs=manual.locator("input");
      await inputs.first().fill("25.2");
      await inputs.nth(1).fill("16800");
      check("manual", (await manual.innerText()).includes("USD 0.001909 → USD 0.0015"));
      await inputs.first().fill("0");
      check("zero", (await manual.innerText()).includes("→ USD 0　"));
      await inputs.nth(1).fill("0");
      check("undefined", (await manual.innerText()).includes("→ —"));
      await page.evaluate(k=>localStorage.setItem(k,JSON.stringify(JSON.parse(localStorage.getItem(k)).slice(0,1))),key);
    }
    await page.reload({waitUntil:"networkidle"});
    await input.setInputFiles(file(mode,true));
    await page.locator("main [data-comparison-heading]").first().waitFor();
    const body=await page.locator("main").innerText();
    check("compared",body.includes("21.43%")&&body.includes("+3,600")&&body.includes("USD 0.0015"),body.match(/[^\n]*(?:21\.43%|not found|찾지 못)[^\n]*/)?.[0]);
    check("fits",await page.evaluate(w=>document.documentElement.scrollWidth<=w,width));
    check("no leaks",await page.evaluate(()=>![location.href,JSON.stringify(history.state),JSON.stringify(window.dataLayer)].some(s=>s?.includes("QA-control-8801"))));
    if(mode==="forward") {
      // Simulate an older saved key without persisting outside this profile.
      await page.evaluate(k=>{
        const [prior]=JSON.parse(localStorage.getItem(k));
        prior.week.campaign="Prior";
        localStorage.setItem(k,JSON.stringify([prior]));
      },key);
      await page.reload({waitUntil:"networkidle"});
      await input.setInputFiles(file(mode,true));
      const reason=await page.locator("main [data-comparison-heading]").first().innerText();
      check("old mismatch",reason.includes(t("캠페인 ID","campaign ID")),reason);
      check("no rewrite",await page.evaluate(k=>JSON.parse(localStorage.getItem(k))[0].week.campaign==="Prior",key));
    }
  } catch (err) {check("journey",false,err.message.slice(0,230));}
  finally {await page.close();}
}
await browser.close();
writeFileSync(folder+(controls?"/journal-controls":"/journal")+(process.env.BASELINE?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(x=>!x.pass).length,"failures");
if(checks.some(x=>!x.pass))process.exitCode=1;
