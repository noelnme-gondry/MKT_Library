// Native badInput needs real keystrokes. Only isolated synthetic browser storage.
import {chromium} from "@playwright/test";
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {monitorFile} from "./playbook-monitor-fixture.mjs";
const host="http://127.0.0.1:4284";
const dir="build/v2-qa/"+readFileSync(".next/BUILD_ID","utf8").trim();
mkdirSync(dir,{recursive:true});
const before=!!process.env.BASELINE;
const browser=await chromium.launch(), checks=[];
for(const [en,width] of [[false,320],[true,1440],[true,320],[false,1440]]){
  const lang=en?"en":"ko", mobile=width===320, currency=en?"USD":"KRW";
  const p=await browser.newPage({viewport:{width,height:mobile?568:900},isMobile:mobile,hasTouch:mobile,serviceWorkers:"block"});
  await p.route("**/*",r=>new URL(r.request().url()).origin===host&&r.request().method()==="GET"?r.continue():r.abort());
  p.setDefaultTimeout(3500);
  const check=(key,condition,actual)=>{
    checks.push({lang,width,key,pass:!!condition,actual});
    if(!condition)console.log("FAIL",lang,width,key,JSON.stringify(actual)?.slice(0,183));
  };
  p.on("pageerror",e=>check("runtime",false,e.message));
  const tr=(ko,eng)=>en?eng:ko;
  const btn=(ko,eng)=>p.getByRole("button",{name:tr(ko,eng),exact:true}).first();
  const input=(ko,eng)=>p.getByLabel(tr(ko,eng),{exact:true}).first();
  const main=p.locator("main"),txt=()=>main.innerText();
  const target=input("목표 단가","Target cost"),cap=input("이 파일에 포함된 대상의 지출 한도","Spending cap for this report");
  const reset=btn("초기화","Reset"),next=btn("7일 뒤 결과 보기","See the next week");
  const save=btn("이번 기준과 결정 저장","Save review"),drill=btn("이 대상의 2주 지표 분해","Break down two weeks");
  const again=btn("처음부터 다시 해보기","Restart"),decision=p.getByLabel(tr("이번 결정","Decision")).first();
  const follow=main.getByRole("heading",{name:tr("지난 결정, 그 후 7일","Seven days after the review")});
  const current=btn("현재 3일 분석 보기","View current 3 days");
  const choose=async id=>main.getByRole("button",{name:new RegExp(id)}).first().press("Enter");
  const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1)))));
  const storage=()=>p.evaluate(()=>localStorage.getItem("gop:spend-monitor:1"));
  const snapshot=el=>el.evaluate(n=>{
    const help=document.getElementById(n.getAttribute("aria-describedby"));
    return {value:n.value,bad:n.validity.badInput,valid:n.validity.valid,aria:n.getAttribute("aria-invalid"),help:help?.innerText,alert:help?.role==="alert",focused:document.activeElement===n};
  });
  const okay=async el=>{const a=await snapshot(el);return a.valid&&!a.bad&&a.aria!=="true"&&!a.help;};
  const type=async(el,text)=>{
    await el.focus();await el.press("ControlOrMeta+a");
    if(text)await el.pressSequentially(text,{delay:15});else await el.press("Backspace");
    await tick();
  };
  const blocked=async (tag,el,badText)=>{
    await type(el,badText);
    for(const stage of ["input","tab"]){
      if(stage==="tab"){await el.press("Tab");await tick();}
      const raw=await snapshot(el);
      check(tag+" "+stage+" error",raw.bad&&!raw.valid&&raw.alert&&raw.help&&raw.aria==="true"&&(stage!=="input"||raw.focused),raw);
      const isTarget=el===target;
      const state={save:await save.isVisible(),next:await next.isVisible(),drill:await drill.isVisible(),fallback:(await txt()).includes("195,000"),
        budget:(await txt()).includes(tr("같은 속도라면 초과","Over cap at this pace"))};
      check(tag+" "+stage+" gates",!state.save&&!state.next&&!state.budget&&state.drill!==isTarget&&(!isTarget||!state.fallback),state);
    }
  };
  const point=async locator=>locator.evaluate(n=>{
    const a=n.getBoundingClientRect(), x=a.left+a.width/2,y=a.top+a.height/2;
    return {focused:document.activeElement===n,top:a.top,bottom:a.bottom,visible:a.top>=0&&a.bottom<=innerHeight&&a.left>=0&&a.right<=innerWidth&&n.contains(document.elementFromPoint(x,y))};
  });
  const upload=async days=>{
    const f=monitorFile("border0",0,days-1);
    await input("모니터 CSV","Watch CSV").setInputFiles({...f,buffer:Buffer.from(f.buffer.toString().replace("KRW",currency))});
    await main.getByRole("button",{name:/76541/}).first().waitFor();
    await main.locator("time").filter({hasText:days===56?"2026-11-01":"2026-11-08"}).first().waitFor();await tick();
  };
  try{
    await p.goto(host+tr("","/en")+"/blog/ad-performance-diagnosis",{waitUntil:"networkidle"});
    const start=btn("지출 이상 감지 예시","Spend alert example");
    if(mobile)await start.tap();else await start.press("Enter");
    await target.waitFor();await tick();
    await blocked("empty minus",target,"-");
    await target.press("Backspace");await tick();
    check("last deletion",await okay(target)&&await next.isVisible()&&(await txt()).includes("195,000"),await snapshot(target));
    await target.fill("7000");await blocked("exponent",target,"7e");
    await target.press("3");await tick();
    check("finish exponent",await okay(target)&&await next.isVisible()&&Number(await target.inputValue())===7000,await snapshot(target));
    await blocked("cap exponent",cap,"3e");
    await blocked("two invalid",target,"-");
    check("both errors",await main.getByRole("alert").count()===2&&await cap.isVisible());
    await reset.press("Enter");await tick();
    check("reset both",await okay(target)&&await okay(cap)&&await target.inputValue()===""&&await cap.inputValue()===""&&await next.isVisible(),[await snapshot(target),await snapshot(cap)]);
    await blocked("empty cap minus",cap,"-");
    await type(cap,"");check("delete cap",await okay(cap)&&await next.isVisible(),await snapshot(cap));
    for(const [value,expected] of [["2099999","₩1"],["1931999","₩168,001"],["1833999","₩266,001"]]){
      await cap.fill(value);
      const over=main.getByText(new RegExp(tr("같은 속도라면 초과","Over cap at this pace"))).first();
      check("gap "+value,(await over.innerText()).endsWith(expected),await over.innerText());
    }
    await choose("91073");await decision.selectOption("budget");await next.press("Enter");await follow.waitFor();await p.waitForTimeout(400);
    const section=follow.locator("xpath=ancestor::section[1]");
    const row=section.getByText(/91073/).first().locator("xpath=../..");
    const pos=await point(follow), outcome=await point(row.locator("b[data-kind]")), ad=await point(row.locator("strong").first());
    check("follow focus",pos.focused&&pos.visible,pos);
    check("selected action visible",ad.visible&&outcome.visible&&(await row.innerText()).includes(tr("예산 조정","Adjust budget"))&&
      (await row.innerText()).includes(tr("계속 초과","Still high")),{ad,outcome});
    const period=await point(section.getByText(/2026-11-02.*2026-11-08/).first());
    check("period visible",period.visible,period);
    if(mobile)await p.screenshot({path:dir+"/"+lang+"-watch-next.png"});
    await p.keyboard.press("Tab");await tick();
    const back=await current.count()?await point(current):null;
    check("next tab to current",back?.focused&&back.visible,back);
    if(back){await current.press("Enter");await tick();}
    const head=await point(main.locator("h1").first());
    check("current focus",head.visible&&head.focused,head);
    await again.press("Enter");await tick();await choose("91073");
    check("restart",await decision.inputValue()==="watch"&&!await follow.count());
    await target.fill("999999");await next.press("Enter");await tick();
    check("no prior flags",await follow.evaluate(x=>document.activeElement===x)&&(await txt()).includes(tr("지난 점검에 따로","No flagged")));
    await again.press("Enter");await tick();await choose("91074");await next.press("Enter");await tick();
    check("untracked selection",await follow.evaluate(x=>document.activeElement===x)&&(await section.innerText()).includes("91074")
      &&(await section.innerText()).includes(tr("판단 보류","on hold")));
    await again.press("Enter");await tick();
    await upload(56);await save.waitFor();
    await target.fill("9000");await cap.fill("800000");
    check("valid file",await save.isVisible()&&(await txt()).includes(tr("3일 연속 초과한 대상이 없어요","No three-day alerts")));
    await blocked("file cap",cap,"8e");
    if(!before) {
      await drill.press("Enter");await btn("뒤로","Back").press("Enter");
      await btn("광고비 점검","Spend check").press("Enter");await target.waitFor();await tick();
      const resumed=await snapshot(cap);
      check("invalid cap after drill",!await save.isVisible()&&!resumed.valid&&resumed.aria==="true"&&await target.inputValue()==="9000",resumed);
      await btn("한도 비우기","Clear cap").press("Enter");await tick();
      check("clear only cap",await okay(cap)&&(await snapshot(cap)).focused&&await save.isVisible()
        &&await target.inputValue()==="9000"&&await cap.inputValue()==="",await snapshot(cap));
      await cap.fill("800000");await type(cap,"8e");
    }
    await blocked("file target",target,"-");
    if(await save.isVisible())await save.press("Enter");
    check("bad rules never written",await storage()===null);
    if(mobile)await p.screenshot({path:dir+"/"+lang+"-watch-errors.png"});
    await type(target,"9e3");check("cap still invalid",await okay(target)&&!await save.isVisible()&&await drill.isVisible(),await snapshot(cap));
    await type(cap,"8e5");check("valid scientific pair",await okay(target)&&await okay(cap)&&await save.isVisible());
    // At 9,000 there is no alert. Track an explicit decision.
    await decision.selectOption("budget");
    if(await storage())p.once("dialog",dialog=>dialog.accept());
    await save.press("Enter");await tick();
    const frozen=await storage(),rules=JSON.parse(frozen)?.rules;
    check("stored amounts",Number(rules?.target)===9000&&Number(rules?.cap)===800000,rules);
    await blocked("edited cap",cap,"8e");await type(cap,"");
    await blocked("edited target",target,"9e");await type(target,"");
    check("empty both",await okay(target)&&await okay(cap)&&await save.isVisible(),[await snapshot(target),await snapshot(cap)]);
    await upload(63);await follow.waitFor();await tick();
    check("frozen observed",await storage()===frozen&&(await section.innerText()).includes("10,800")&&(await section.innerText()).includes("140"),(await section.innerText()).slice(0,230));
    check("no auto focus after import",!((await point(follow)).focused));
    await target.fill("9000");await tick();
    check("no auto focus on edit",(await snapshot(target)).focused);
    check("width",await p.evaluate(w=>document.documentElement.scrollWidth<=w,width));
  }catch(e){check("route",false,e.message.slice(0,570));}
  await p.close();
}
await browser.close();
writeFileSync(dir+"/monitor-input"+(before?"-before":"")+".json",JSON.stringify(checks,null,2));
console.log(checks.length,"checks",checks.filter(c=>!c.pass).length,"failures");
if(checks.some(c=>!c.pass))process.exitCode=1;
