import {chromium} from "@playwright/test";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";

const host="http://127.0.0.1:4284",before=!!process.env.BASELINE;
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch(),checks=[];
const file=n=>monitorFile("normal",n,n+55);
for(const [lang,width] of [["ko",320],["en",1440],["en",320],["ko",1440]]){
  const en=lang==="en",mobile=width===320,t=(ko,eng)=>en?eng:ko;
  if(before&&mobile===en)continue;
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  p.setDefaultTimeout(12000);
  const check=(step,pass,actual)=>{
    checks.push({lang,width,step,pass:!!pass,actual});
    if(!pass)console.log("FAIL",lang,width,step,JSON.stringify(actual)?.slice(0,175));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const region=p.getByRole("region",{name:t("광고비 점검","Spend check")});
  const btn=(ko,eng)=>region.getByRole("button",{name:t(ko,eng),exact:true}).first();
  const input=(ko,eng)=>region.getByLabel(t(ko,eng)).first();
  const limit=input("기준보다","Alert above"),lag=input("집계 지연","Reporting lag"),target=input("목표 단가","Target cost");
  const cap=input("이 파일에 포함된 대상의 지출 한도","Spending cap for this report");
  const save=btn("이번 기준과 결정 저장","Save review"),notice=region.locator("#watch-rules-change");
  const end=()=>region.locator("time").nth(1).innerText();
  const settings=async()=>[await limit.inputValue(),await lag.inputValue(),await target.inputValue(),await cap.inputValue()].join("/");
  const retained="30/3/31317/800000";
  const baseline=()=>p.evaluate(()=>localStorage.getItem("gop:spend-monitor:1"));
  async function setControls(){
    await limit.selectOption("30");await lag.selectOption("3");
    await target.fill("31317");await cap.fill("800000");await cap.press("Tab");
  }
  async function open(f,initial=false){
    await p.evaluate(()=>{window.received=false;});
    const picker=p.waitForEvent("filechooser");
    await (initial?btn("내 CSV로 점검","Check my CSV"):btn("최신 CSV 열기","Open latest CSV")).press("Enter");
    await (await picker).setFiles(f);
    await p.waitForFunction(()=>window.received);
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  }
  async function announced(term){
    return await notice.isVisible()&&await notice.getAttribute("role")==="status"&&(await notice.innerText()).includes(term);
  }
  try{
    await p.goto(host+(en?"/en":"")+"/blog/campaign-anomaly-detection",{waitUntil:"networkidle"});
    await p.evaluate(csv=>{
      window.gtag=(type,event)=>{if(type==="event"&&event.startsWith("monitor_file_"))window.received=true;};
      window.showOpenFilePicker=async()=>[{getFile:async()=>new File([csv],"earlier.csv",{type:"text/csv"})}];
    },file(0).buffer.toString());
    await p.locator('aside button[data-placement="guided-spend"]').first().press("Enter");
    await open(file(7),true);await setControls();await open(file(0));
    check("earlier same scope",await settings()===retained,await settings());
    check("adjusted end",await end()==="2026-10-29",await end());
    const title=await region.locator("#watch-current").innerText();
    check("verdict",/3일 연속 초과한 대상이 없어요|No three-day alerts/.test(title)&&!(await region.innerText()).includes("180,000"),title);
    check("retention announced",await announced("2026-10-29")&&await announced("31,317")&&await announced("30%"));
    if(before)continue;
    await open(file(7));await open(file(7));
    check("newer then same",await settings()===retained&&await end()==="2026-11-05"&&!await notice.isVisible());
    await btn("CSV 연결","Link CSV").press("Enter");
    await region.getByRole("alert").first().waitFor();
    check("linked earlier blocked",await end()==="2026-11-05"&&await settings()===retained);
    for(const [field,from,to,label] of [
      ["currency","KRW","USD",t("통화","currency")],["account","91887","99001",t("계정","account")],
      ["objective","actions:offsite_conversion.fb_pixel_purchase","actions:lead",t("성과 종류","objective")],
      ["attribution","7d_click","1d_click",t("기여 설정","attribution")],
    ]){
      await setControls();
      const f=file(0);f.buffer=Buffer.from(f.buffer.toString().replaceAll(from,to));
      await open(f);
      check(field+" reset",await settings()==="20/0//"&&await announced(label),await notice.count()?await notice.innerText():await settings());
      await open(file(7));
    }
    await setControls();await save.press("Enter");const saved=await baseline();
    await open(file(0));
    check("older than saved",!!saved&&await baseline()===saved&&await settings()===retained&&
      !await save.isVisible()&&await region.getByRole("alert").first().isVisible()&&!await p.locator("#watch-follow").count());
    await open(file(14));
    check("follow-up restored",await baseline()===saved&&await settings()===retained&&await p.locator("#watch-follow").isVisible());
    check("width",await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
  }catch(e){check("journey",false,e.message.slice(0,280));}
  finally{await p.context().close();}
}
await browser.close();
writeFileSync(dir+"/monitor-period"+(before?"-before":"")+".json",JSON.stringify(checks,null,2),{flag:"wx"});
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
